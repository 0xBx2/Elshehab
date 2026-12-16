/**
 * ورقة أكواد الاشتراك للطباعة.
 * كل صفحة A4 بتشيل 24 كود (3 أعمدة × 8 صفوف) — أقل من كده بيبقى الكود صغير ومش مقروء في الطباعة.
 */
export const MAX_PER_PAGE = 24;
export const COLUMNS = 3;
export const ROWS = 8;

/** تقسيم الأكواد على صفحات بحجم ثابت. */
export function paginate(codes, perPage = MAX_PER_PAGE) {
  const pages = [];
  for (let i = 0; i < codes.length; i += perPage) {
    pages.push(codes.slice(i, i + perPage));
  }
  return pages.length ? pages : [[]];
}
