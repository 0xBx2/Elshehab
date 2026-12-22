'use server';

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma, uploadDir } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { withQuery } from '@/lib/url';
import { logError } from '@/lib/error-log';
import { rateLimit } from '@/lib/ratelimit';
import { safeInternalPath } from '@/lib/url';
import { parseMoneyAmount } from '@/lib/format';
import { approveTopupTx, balanceOf as coreBalance, purchaseLessonTx, refundPurchaseTx } from '@/lib/wallet-core';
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

  // نوع المحتوى الحقيقي مش الاسم اللي المتصفح بيقوله
  const signatures = {
    '.png': [0x89, 0x50, 0x4e, 0x47],
    '.jpg': [0xff, 0xd8, 0xff],
  };
  if (ext === '.webp') {
    const ok = buffer.length > 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!ok) return { error: 'الملف مش صورة WEBP حقيقية.' };
  } else {
    const sig = signatures[ext];
    const ok = sig.every((byte, index) => buffer[index] === byte);
    if (!ok) return { error: 'الملف مش صورة حقيقية. ارفع صورة التحويل نفسها.' };
  }
  fs.writeFileSync(path.join(uploadDir(), name), buffer, { mode: 0o600 });
  return { name };
}

/** الطالب بيرفع طلب شحن رصيد. */
/** مسح صورة إيصال اتكتبت على القرص من غير طلب. */
function removeScreenshot(name) {
  try {
    fs.unlinkSync(path.join(uploadDir(), name));
  } catch {
    // الملف مش موجود أصلًا
  }
}

export async function createTopupRequest(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fwallet');
  if (user.role !== 'student') return { error: 'طلبات الشحن للطلاب بس.' };

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  const limit = rateLimit(`topup:${user.id}`, 6, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'طلبات كتير. استنى شوية وجرّب تاني.' };

  const parsedAmount = parseMoneyAmount(formData.get('amount'), { min: 10, max: 20000 });
  if (parsedAmount.error) return { error: parsedAmount.error };
  const amount = parsedAmount.value;
  const reference = String(formData.get('reference') || '').trim();
  if (reference.length < 4) return { error: 'اكتب رقم عملية التحويل من فودافون كاش.' };

  // فحص سريع قبل ما نكتب صورة على القرص (الفحص الحاسم جوّه الترنزاكشن)
  const preDuplicate = await prisma.topupRequest.findFirst({
    where: { reference, status: { not: 'rejected' } },
    select: { id: true },
  });
  if (preDuplicate) return { error: 'رقم عملية التحويل ده اتقدم قبل كده. راجع الأستاذ.' };

  const saved = await saveScreenshot(formData.get('screenshot'));
  if (saved.error) return { error: saved.error };

  // الفحص والكتابة في ترنزاكشن واحد: طلبين بنفس رقم العملية في نفس اللحظة
  // ماينفعش يعدّوا الاتنين. لو الشرط اتكسر، الصورة بتتشال من القرص.
  let request;
  let failure = null;
  try {
    request = await prisma.$transaction(async (tx) => {
      const duplicate = await tx.topupRequest.findFirst({
        where: { reference, status: { not: 'rejected' } },
        select: { id: true },
      });
      if (duplicate) {
        failure = 'رقم عملية التحويل ده اتقدم قبل كده. راجع الأستاذ.';
        return null;
      }
      const pending = await tx.topupRequest.count({ where: { userId: user.id, status: 'pending' } });
      if (pending >= 3) {
        failure = 'عندك 3 طلبات لسه تحت المراجعة. استنى لحد ما تتراجع.';
        return null;
      }
      return tx.topupRequest.create({ data: { userId: user.id, amount, reference, screenshot: saved.name } });
    });
  } catch (error) {
    removeScreenshot(saved.name);
    throw error;
  }

  if (!request) {
    removeScreenshot(saved.name);
    return { error: failure };
  }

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

  const rejected = await prisma.topupRequest.updateMany({
    where: { id, status: 'pending' },
    data: { status: 'rejected', reviewedBy: actor.id, reviewedAt: new Date(), note: note || null },
  });

  if (rejected.count === 0) {
    redirect('/admin/wallet?err=' + encodeURIComponent('الطلب ده اتراجع قبل كده أو مش موجود'));
  }

  await audit({ actor, action: 'wallet.topup_reject', targetType: 'topup', targetId: id, meta: note || null });

  revalidatePath('/admin/wallet');
  revalidatePath('/wallet');
  redirect('/admin/wallet?ok=' + encodeURIComponent('تم رفض الطلب'));
}

/** إيداع/خصم مباشر من الأدمن (لطلاب بيبعتوا على واتساب بس). */
export async function adminAdjustBalance(formData) {
  const actor = await requireAdmin();

  const studentId = String(formData.get('userId') || '');
  const parsedAmount = parseMoneyAmount(formData.get('amount'), { min: -100000, max: 100000, allowNegative: true });
  const reason = String(formData.get('reason') || '').trim();

  if (!studentId || parsedAmount.error) {
    redirect('/admin/wallet?err=' + encodeURIComponent(parsedAmount.error || 'اختار الطالب والمبلغ'));
  }
  const amount = parsedAmount.value;
  if (amount === 0) redirect('/admin/wallet?err=' + encodeURIComponent('المبلغ مينفعش يكون صفر'));
  if (!reason) redirect('/admin/wallet?err=' + encodeURIComponent('اكتب سبب الحركة'));

  const student = await prisma.user.findUnique({ where: { id: studentId } });
  if (!student || student.role !== 'student') redirect('/admin/wallet?err=' + encodeURIComponent('الطالب مش موجود'));

  if (amount < 0) {
    const balance = await balanceOf(studentId);
    if (balance + amount < 0) redirect('/admin/wallet?err=' + encodeURIComponent('الرصيد مش كفاية للخصم'));
  }

  let entry;
  try {
    entry = await prisma.walletEntry.create({
      data: {
        userId: studentId,
        amount,
        kind: amount < 0 ? 'admin_debit' : 'admin_credit',
        reason,
        actorId: actor.id,
      },
    });
  } catch (error) {
    if (String(error?.message || '').includes('NEGATIVE_BALANCE')) {
      redirect('/admin/wallet?err=' + encodeURIComponent('الرصيد مش كفاية للخصم — العملية اترفضت'));
    }
    logError({ scope: 'wallet.admin_adjust', message: error.message, detail: error.stack, userId: studentId });
    throw error;
  }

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
 * شراء حصة من الرصيد.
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
      NOT_FOUND: 'الحصة مش موجود.',
      FREE: 'الحصة ده مجاني أصلًا.',
      NOT_FOR_SALE: 'الحصة ده مش متاح للشراء لوحده.',
      ENROLLED: 'الحصة متاح عندك بالفعل ضمن الدرس.',
      OWNED: 'الحصة ده متسجل عندك بالفعل.',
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

/**
 * استرداد شراء من لوحة الإدارة: المبلغ بيرجع للرصيد وملكية الحصة بتتلغي.
 * مرفوض لو الحركة مش شراء أو لو اتعمل لها استرداد قبل كده.
 */
export async function refundPurchase(formData) {
  const actor = await requireAdmin();
  const entryId = String(formData.get('entryId') || '');
  const reason = String(formData.get('reason') || '').trim();
  const back = safeInternalPath(formData.get('back'), '/admin/wallet/report');
  const target = back.startsWith('/admin') && !back.startsWith('//') && !back.includes('://') ? back : '/admin/wallet/report';
  // اللينك الراجع ممكن يكون فيه ?from=&to= أصلًا، فبنضيف الرسالة كبارامتر بدل ما نكسر الاستعلام
  const withMsg = (key, message) => withQuery(target, key, message);

  if (!entryId) redirect(withMsg('err', 'اختار الحركة اللي هتترد'));

  const result = await refundPurchaseTx(prisma, { entryId, actorId: actor.id, reason: reason || null });

  if (!result.ok) {
    const messages = {
      NOT_FOUND: 'الحركة مش موجودة',
      NOT_PURCHASE: 'الاسترداد بيتعمل على حركة شراء بس',
      ALREADY_REFUNDED: 'الحركة دي اتعملها استرداد قبل كده',
    };
    redirect(withMsg('err', messages[result.code] || 'مش قادر أعمل الاسترداد'));
  }

  await audit({
    actor,
    action: 'wallet.refund_purchase',
    targetType: 'walletEntry',
    targetId: entryId,
    meta: `${result.amount} ج.م للطالب ${result.userId}${result.lessonId ? ` — إلغاء ملكية الحصة ${result.lessonId}` : ''}`,
  });

  revalidatePath('/admin/wallet');
  revalidatePath('/admin/wallet/report');
  revalidatePath('/wallet');
  if (result.lessonId) revalidatePath('/courses');
  redirect(withMsg('ok', `تم استرداد ${result.amount} ج.م وإلغاء ملكية الحصة`));
}
