import { GRADES } from '../format.js';

/**
 * سنوات الدراسة لقوانين المعمل.
 * الليستة نفسها جاية من GRADES عشان ميبقاش فيه قاموس تاني للصفوف.
 */
export const LAW_YEARS = GRADES.map((grade) => ({
  value: grade.value,
  label: grade.short,
  full: grade.label,
}));

const VALID_YEARS = LAW_YEARS.map((year) => year.value);

/** ترتيب وتنضيف أي ليستة سنوات جاية من المستخدم أو من الداتابيز. */
export function normalizeYears(input) {
  const list = Array.isArray(input) ? input : String(input == null ? '' : input).split(',');
  const clean = list.map((year) => String(year).trim()).filter((year) => VALID_YEARS.includes(year));
  return VALID_YEARS.filter((year) => clean.includes(year));
}

/** السنوات الفعلية للقانون: تعديل الأستاذ لو موجود، وإلا الافتراضي من ملف القوانين. */
export function resolveYears(law, overrides = {}) {
  const override = overrides && law ? overrides[law.id] : null;
  return normalizeYears(override && override.length ? override : law.years);
}

/** كل القوانين في سنة معينة. year = 'all' أو فاضي معناها كل القوانين. */
export function lawsForYear(laws, year, overrides = {}) {
  const wanted = String(year || 'all');
  if (wanted === 'all') return laws;
  if (!VALID_YEARS.includes(wanted)) return laws;
  return laws.filter((law) => resolveYears(law, overrides).includes(wanted));
}

/** صفوف جدول LawYear من الداتابيز → شكل { lawId: ['1','2'] } للاستخدام في الصفحات. */
export function overridesFromRows(rows = []) {
  const map = {};
  for (const row of rows) {
    const years = normalizeYears(row && row.years);
    if (row && row.lawId && years.length) map[row.lawId] = years;
  }
  return map;
}

/** عنوان سنة واحدة للعرض. */
export function yearLabel(value) {
  const found = LAW_YEARS.find((year) => year.value === String(value || ''));
  return found ? found.label : '';
}
