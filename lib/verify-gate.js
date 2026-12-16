import { getSettings } from './settings';

/**
 * بوابة تأكيد البريد — شغالة بس لو الإعداد requireEmailVerification = 1.
 * بترجع رسالة عربية لو الحساب ليه بريد ولسه مش متأكد، أو null لو مفيش مشكلة.
 */
export async function emailGate(user) {
  if (!user) return null;

  const settings = await getSettings();
  if (settings.requireEmailVerification !== '1') return null;
  if (!user.email || user.emailVerified) return null;

  return 'لازم تأكد بريدك الأول. من صفحة حسابك اضغط «ابعت رابط التأكيد» وافتح اللينك اللي هيوصلك.';
}
