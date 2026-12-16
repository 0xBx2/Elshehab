'use server';

import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { isWhatsAppOtpReady, whatsAppOtpStatus } from '@/lib/otp/provider';
import { startPhoneVerification, verifyPhoneCode } from '@/lib/otp/service';

/** إرسال كود تحقق على واتساب. */
export async function sendPhoneOtp(prevState) {
  const user = await getCurrentUser();
  if (!user) return { error: 'لازم تسجل دخول.' };
  if (!isWhatsAppOtpReady()) return { error: whatsAppOtpStatus() };

  const limit = rateLimit(`otp:${user.id}`, 3, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'طلبت كود كتير. استنى شوية وجرّب تاني.' };

  const result = await startPhoneVerification(user);
  if (!result.ok) return { error: result.error };

  return { ok: `بعتنالك كود على واتساب. صالح ${result.expiresInMinutes} دقايق.` };
}

/** تأكيد الكود. */
export async function confirmPhoneOtp(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) return { error: 'لازم تسجل دخول.' };

  const limit = rateLimit(`otp-verify:${user.id}`, 10, 15 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى ربع ساعة.' };

  const result = await verifyPhoneCode(user, formData.get('code'));
  if (!result.ok) return { error: result.error };

  await prisma.user.update({ where: { id: user.id }, data: { phoneVerified: true } });
  return { ok: 'تم تأكيد رقمك.' };
}
