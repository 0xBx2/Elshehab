import { getSettings } from './settings';
import { isMailConfigured } from './mailer';

/**
 * هل الحساب متأكد؟ إما بتأكيد البريد، أو لأن أدمن أكّده يدويًا.
 * الاتنين بيتسجلوا في نفس الحقل emailVerified، والفرق في verifyMethod.
 */
export function isEmailVerified(user) {
  if (!user) return false;
  return Boolean(user.emailVerified || user.verifyMethod === 'admin');
}

/** وصف عربي لحالة تأكيد الحساب. */
export function verifyState(user) {
  if (!user) return 'none';
  if (user.verifyMethod === 'admin') return 'admin';
  if (user.emailVerified) return 'email';
  return 'none';
}

/**
 * بوابة تأكيد البريد.
 * - شغالة بس لو الإعداد requireEmailVerification = 1.
 * - لو الإرسال مش متظبط أصلًا، مش بنقفل الطلاب: التأكيد اليدوي من الأدمن هو الطريق الوحيد.
 * بترجع رسالة عربية لو الحساب محتاج تأكيد، أو null لو مفيش مشكلة.
 */
export async function emailGate(user) {
  if (!user) return null;

  const settings = await getSettings();

  if (settings.requireEmailVerification === '1' && !isEmailVerified(user) && isMailConfigured()) {
    return 'لازم تأكد بريدك الأول. من صفحة حسابك اضغط «ابعت رابط التأكيد» وافتح اللينك اللي هيوصلك، أو كلّم الأستاذ يفعّل حسابك.';
  }

  if (settings.requirePhoneVerification === '1' && !user.phoneVerified) {
    return 'لازم تأكد رقم موبايلك الأول. من صفحة حسابك اطلب كود على واتساب واكتبه.';
  }

  return null;
}
