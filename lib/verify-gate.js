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
 * بوابة تأكيد البريد — إلزامية لكل حساب طالب.
 *
 * - الأدمن مستثنى دايمًا: الأستاذ مايتقفلش بره لوحته.
 * - أي حساب تاني لازم يكون بريده متأكد (بالبريد نفسه أو بتأكيد يدوي من الأدمن).
 * - لو البريد مش متظبط على السيرفر، الطالب مايقدرش يأكد بنفسه، فالأستاذ هو اللي
 *   بيأكد يدويًا من صفحة الطلاب (نفس البوابة بتتحقق من emailVerified مش من طريقة التأكيد).
 *
 * بترجع رسالة عربية لو الحساب محتاج تأكيد، أو null لو مفيش مشكلة.
 */
export async function emailGate(user) {
  if (!user) return null;
  if (user.role === 'admin') return null;
  if (isEmailVerified(user)) return null;

  return 'لازم تأكد بريدك الأول عشان تقدر تشترك أو تذاكر أو تفتح أي حاجة. من صفحة حسابك اضغط «ابعت رابط التأكيد» وافتح اللينك اللي هيوصلك، أو كلّم الأستاذ يفعّل حسابك.';
}
