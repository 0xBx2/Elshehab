/**
 * حسابات تقرير المحفظة: الفترة بتوقيت القاهرة، وأنواع الحركات بأسمائها العربية.
 */

export const WALLET_KINDS = {
  topup: 'شحن رصيد',
  admin_credit: 'إيداع يدوي من الأستاذ',
  admin_debit: 'خصم يدوي من الأستاذ',
  purchase: 'شراء حصة',
  refund: 'استرداد',
};

const CAIRO = 'Africa/Cairo';

/** تاريخ بصيغة YYYY-MM-DD بتوقيت القاهرة. */
export function cairoDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** اللحظة اللي بيبدأ فيها اليوم (بتوقيت القاهرة) كوقت UTC. */
export function cairoStart(dateString) {
  const [year, month, day] = String(dateString).split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0);
  // الفرق بين اللي الساعة في القاهرة بتقوله واللي الـ UTC بيقوله = إزاحة التوقيت (بتتغير مع التوقيت الصيفي)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(guess));
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  const asCairo = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), Number(map.hour) % 24, Number(map.minute), Number(map.second));
  return new Date(guess - (asCairo - guess));
}

function addDays(dateString, days) {
  const [year, month, day] = String(dateString).split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(cairoStart(value).getTime());
}

/** الفترة من اللينك: من/إلى، والافتراضي الشهر الحالي كله لحد النهاردة. */
export function periodFromQuery(params = {}) {
  const today = cairoDateString();
  const monthStart = `${today.slice(0, 7)}-01`;
  const from = isDate(params.from) ? params.from : monthStart;
  const to = isDate(params.to) ? params.to : today;

  // الشهر اللي فات = آخر يوم قبل أول الشهر الحالي (مش قبل الشهر اللي قبله)
  const fromMonthStart = `${from.slice(0, 7)}-01`;
  const prevMonthEnd = addDays(fromMonthStart, -1);
  const prevMonthStart = `${prevMonthEnd.slice(0, 7)}-01`;

  return {
    from,
    to,
    start: cairoStart(from),
    end: cairoStart(addDays(to, 1)),
    monthStart,
    lastMonthFrom: prevMonthStart,
    lastMonthTo: prevMonthEnd,
  };
}

/** مبلغ في تقرير مالي: الصفر بيتكتب «0 ج.م» مش «مجاني» (دي مش أسعار دروس). */
export function moneyAmount(value) {
  return `${(Number(value) || 0).toLocaleString('en-US')} ج.م`;
}
