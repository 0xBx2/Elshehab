'use server';

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma, uploadDir } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { rateLimit } from '@/lib/ratelimit';
import { safeInt } from '@/lib/format';
import { approveTopupTx, balanceOf as coreBalance, purchaseLessonTx } from '@/lib/wallet-core';
import { emailGate } from '@/lib/verify-gate';

const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

/** رصيد الطالب = مجموع الحركات. مفيش رقم مخزّن بيتعدّل. */
export async function balanceOf(userId) {
  return coreBalance(prisma, userId);
}

/** رفع صورة إثبات التحويل — نوع وحجم بس، واسم عشوائي برة الريبو. */
async function saveScreenshot(file) {
  if (!file || typeof file === 'string' || !file.size) return { error: 'ارفع صورة إثبات التحويل.' };
  if (file.size > MAX_SCREENSHOT_BYTES) return { error: 'الصورة أكبر من 4 ميجا.' };
  if (!IMAGE_TYPES.includes(file.type)) return { error: 'الصورة لازم تكون JPG أو PNG أو WEBP.' };

  const ext = file.type === 'image/png' ? '.png' : file.type === 'image/webp' ? '.webp' : '.jpg';
  const name = `topup-${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(path.join(uploadDir(), name), buffer, { mode: 0o600 });
  return { name };
}

/** الطالب بيرفع طلب شحن رصيد. */
export async function createTopupRequest(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fwallet');
  if (user.role !== 'student') return { error: 'طلبات الشحن للطلاب بس.' };

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  const limit = rateLimit(`topup:${user.id}`, 6, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'طلبات كتير. استنى شوية وجرّب تاني.' };

  const amount = safeInt(formData.get('amount'));
  const reference = String(formData.get('reference') || '').trim();

  if (amount < 10 || amount > 20000) return { error: 'المبلغ لازم يكون بين 10 و20,000 جنيه.' };
  if (reference.length < 4) return { error: 'اكتب رقم عملية التحويل من فودافون كاش.' };

  const pending = await prisma.topupRequest.count({ where: { userId: user.id, status: 'pending' } });
  if (pending >= 3) return { error: 'عندك 3 طلبات لسه تحت المراجعة. استنى لحد ما تتراجع.' };

  const saved = await saveScreenshot(formData.get('screenshot'));
  if (saved.error) return { error: saved.error };

  const request = await prisma.topupRequest.create({
    data: { userId: user.id, amount, reference, screenshot: saved.name },
  });

  await audit({
    actor: user,
    action: 'wallet.topup_request',
    targetType: 'topup',
    targetId: request.id,
    meta: `${amount} ج.م — ${reference}`,
  });

  revalidatePath('/wallet');
  revalidatePath('/admin/wallet');
  return { ok: 'تم رفع الطلب. هيتراجع من الأستاذ ويضاف الرصيد بعد الموافقة.' };
}

/** موافقة الأدمن على طلب شحن — idempotent: الموافقة مرتين مش بتضيف مرتين. */
export async function approveTopup(formData) {
  const actor = await requireAdmin();
  const id = String(formData.get('id') || '');
  if (!id) redirect('/admin/wallet');

  const result = await approveTopupTx(prisma, { requestId: id, actorId: actor.id });

  if (!result.ok) {
    const message = result.code === 'ALREADY_REVIEWED' ? 'الطلب ده اتراجع قبل كده' : 'الطلب مش موجود';
    redirect('/admin/wallet?err=' + encodeURIComponent(message));
  }

  await audit({
    actor,
    action: 'wallet.topup_approve',
    targetType: 'topup',
    targetId: id,
    meta: `${result.amount} ج.م للطالب ${result.userId}`,
  });

  revalidatePath('/admin/wallet');
  revalidatePath('/wallet');
  redirect('/admin/wallet?ok=' + encodeURIComponent('تمت الموافقة وإضافة الرصيد'));
}

/** رفض طلب شحن — idempotent برضه. */
export async function rejectTopup(formData) {
  const actor = await requireAdmin();
  const id = String(formData.get('id') || '');
  const note = String(formData.get('note') || '').trim();
  if (!id) redirect('/admin/wallet');

  await prisma.topupRequest.updateMany({
    where: { id, status: 'pending' },
    data: { status: 'rejected', reviewedBy: actor.id, reviewedAt: new Date(), note: note || null },
  });

  await audit({ actor, action: 'wallet.topup_reject', targetType: 'topup', targetId: id, meta: note || null });

  revalidatePath('/admin/wallet');
  revalidatePath('/wallet');
  redirect('/admin/wallet?ok=' + encodeURIComponent('تم رفض الطلب'));
}

/** إيداع/خصم مباشر من الأدمن (لطلاب بيبعتوا على واتساب بس). */
export async function adminAdjustBalance(formData) {
  const actor = await requireAdmin();

  const studentId = String(formData.get('userId') || '');
  const amount = safeInt(formData.get('amount'));
  const reason = String(formData.get('reason') || '').trim();

  if (!studentId || !amount) redirect('/admin/wallet?err=' + encodeURIComponent('اختار الطالب والمبلغ'));
  if (!reason) redirect('/admin/wallet?err=' + encodeURIComponent('اكتب سبب الحركة'));

  const student = await prisma.user.findUnique({ where: { id: studentId } });
  if (!student || student.role !== 'student') redirect('/admin/wallet?err=' + encodeURIComponent('الطالب مش موجود'));

  if (amount < 0) {
    const balance = await balanceOf(studentId);
    if (balance + amount < 0) redirect('/admin/wallet?err=' + encodeURIComponent('الرصيد مش كفاية للخصم'));
  }

  const entry = await prisma.walletEntry.create({
    data: {
      userId: studentId,
      amount,
      kind: 'admin_credit',
      reason,
      actorId: actor.id,
    },
  });

  await audit({
    actor,
    action: amount > 0 ? 'wallet.admin_credit' : 'wallet.admin_debit',
    targetType: 'user',
    targetId: studentId,
    meta: `${amount} ج.م — ${reason}`,
  });

  revalidatePath('/admin/wallet');
  revalidatePath('/wallet');
  redirect(`/admin/wallet?ok=${encodeURIComponent(`تم تسجيل حركة ${amount} ج.م`)}&entry=${entry.id}`);
}

/**
 * شراء درس من الرصيد.
 * الخصم والملكية في نفس المعاملة، وبعدها بنتحقق إن الرصيد مش بقى سالب.
 */
export async function purchaseLesson(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'student') return { error: 'الشراء للطلاب بس.' };

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  const lessonId = String(formData.get('lessonId') || '');
  const result = await purchaseLessonTx(prisma, { userId: user.id, lessonId });

  if (!result.ok) {
    const messages = {
      NOT_FOUND: 'الدرس مش موجود.',
      FREE: 'الدرس ده مجاني أصلًا.',
      NOT_FOR_SALE: 'الدرس ده مش متاح للشراء لوحده.',
      ENROLLED: 'الدرس متاح عندك بالفعل ضمن الكورس.',
      OWNED: 'الدرس ده متسجل عندك بالفعل.',
      INSUFFICIENT: 'الرصيد مش كفاية. اشحن رصيدك الأول.',
    };
    return { error: messages[result.code] || 'مش قادر أكمل الشراء دلوقتي. جرّب تاني.' };
  }

  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { courseId: true, price: true } });

  await audit({
    actor: user,
    action: 'wallet.purchase_lesson',
    targetType: 'lesson',
    targetId: lessonId,
    meta: `${lesson?.price ?? 0} ج.م`,
  });

  revalidatePath(`/courses/${lesson.courseId}`);
  revalidatePath(`/courses/${lesson.courseId}/lessons/${lessonId}`);
  revalidatePath('/wallet');
  redirect(`/courses/${lesson.courseId}/lessons/${lessonId}`);
}
