/**
 * عنوان الطالب اللي بيتحسب عليه حدود المحاولات.
 *
 * `x-forwarded-for` بيبعته العميل، وأي حد يقدر يزوّره لو السيرفر مكشوف مباشرة.
 * عشان كده مش بنثق فيه غير لما نكون متأكدين إن فيه بروكسي (nginx) قدامنا
 * بيكتب الهيدر بنفسه: بيتفعّل بمتغيّر البيئة TRUST_PROXY=1.
 *
 * لو TRUST_PROXY مش متظبط، بيرجع null — يعني حدود المحاولات بتاعة الـIP
 * بتتقفل، والحدود المبنية على الحساب بتفضل شغالة. ده أأمن من حد ممكن يتخطاه
 * بتزوير هيدر.
 */
export function clientIpFrom(getHeader, { trustProxy = process.env.TRUST_PROXY } = {}) {
  const trusted = ['1', 'true', 'yes'].includes(String(trustProxy || '').trim().toLowerCase());
  if (!trusted) return null;

  const forwarded = getHeader('x-forwarded-for') || '';
  const first = forwarded.split(',')[0].trim();
  if (first) return first;

  const real = (getHeader('x-real-ip') || '').trim();
  return real || null;
}
