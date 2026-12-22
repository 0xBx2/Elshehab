'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { audit } from '@/lib/audit';
import { activateEnrolment, disableTwoFactor, startEnrolment } from '@/lib/two-factor';

/** الخطوة 1: توليد سر جديد وعرضه للأدمن. */
export async function startTwoFactorAction() {
  const admin = await requireAdmin();
  const existing = await prisma.user.findUnique({ where: { id: admin.id }, select: { totpEnabledAt: true } });
  if (existing?.totpEnabledAt) redirect('/admin/security?err=' + encodeURIComponent('التحقق بخطوتين مفعّل بالفعل.'));

  await startEnrolment(admin);
  revalidatePath('/admin/security');
  redirect('/admin/security?enrol=1');
}

/** الخطوة 2: تأكيد السر بكود واحد. بيرجّع أكواد الاسترداد مرة واحدة بس. */
export async function activateTwoFactorAction(prevState, formData) {
  const admin = await requireAdmin();
  const code = String(formData.get('code') || '').trim();
  if (!code) return { error: 'اكتب الكود اللي ظهر في التطبيق.' };

  const result = await activateEnrolment(admin, code);
  if (!result.ok) return { error: result.error };

  await audit({ actor: admin, action: '2fa.enabled', targetType: 'user', targetId: admin.id });
  // مفيش revalidate هنا بقصد: لو الصفحة اتعملها render تاني، الأكواد اللي في
  // حالة الفورم بتضيع واللي عنده مايشوفهاش أبدًا. الصفحة بتتحدّث بزر «حفظت الأكواد».
  return { ok: true, recoveryCodes: result.recoveryCodes };
}

/** إيقاف التحقق بخطوتين: بيتطلب كود صحيح أو كود استرداد. */
export async function disableTwoFactorAction(prevState, formData) {
  const admin = await requireAdmin();
  const code = String(formData.get('code') || '').trim();
  if (!code) return { error: 'اكتب الكود أو كود استرداد قبل الإيقاف.' };

  const result = await disableTwoFactor(admin.id, code);
  if (!result.ok) return { error: result.error };

  await audit({ actor: admin, action: '2fa.disabled', targetType: 'user', targetId: admin.id });
  revalidatePath('/admin/security');
  redirect('/admin/security?ok=' + encodeURIComponent('التحقق بخطوتين اتوقف. الحساب بقى محمي بكلمة السر بس.'));
}
