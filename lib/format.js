const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

/** أرقام بس. */
export function digits(value) {
  return String(value == null ? '' : value).replace(/\D/g, '');
}

/**
 * توحيد رقم الموبايل المصري:
 * 01012345678 / +201012345678 / 00201012345678 / 201012345678 → 01012345678
 */
export function normalizePhone(value) {
  let d = digits(value);
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d;
}

export function isValidPhone(value) {
  return /^01[0125]\d{8}$/.test(normalizePhone(value));
}

/** 01012345678 → 201012345678 (لروابط واتساب) */
export function intlPhone(value) {
  const d = normalizePhone(value);
  if (/^01\d{9}$/.test(d)) return `20${d.slice(1)}`;
  return d;
}

export function fmtPhone(value) {
  const d = normalizePhone(value);
  // الأرقام جوه نص عربي بتتقلب مجموعاتها لو المسافات اتسابت عريانة،
  // فبنحطها في عزل LTR (U+2066 … U+2069) عشان تتعرض زي ما اتسجلت بالظبط.
  const body = /^01\d{9}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : d;
  return body ? `\u2066${body}\u2069` : body;
}

/** 18 ديسمبر 2026 */
export function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** 18 ديسمبر 2026، 9:30 م */
export function fmtDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  let h = d.getHours();
  const suffix = h >= 12 ? 'م' : 'ص';
  h = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${fmtDate(ts)}، ${h}:${m} ${suffix}`;
}

/** 95 → ساعة و35 دقيقة */
export function fmtMinutes(total) {
  const mins = Math.max(0, Math.round(Number(total) || 0));
  if (!mins) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} دقيقة`;
  if (!m) return h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${h} ساعات`;
  return `${h} س ${m} د`;
}

/** 1200 → 1,200 ج.م — وصفر معناها مجاني */
export function money(amount) {
  const n = Number(amount) || 0;
  if (!n) return 'مجاني';
  return `${n.toLocaleString('en-US')} ج.م`;
}

export function num(value) {
  return (Number(value) || 0).toLocaleString('en-US');
}

export function pct(part, whole) {
  const w = Number(whole) || 0;
  if (!w) return 0;
  return Math.round((Number(part) / w) * 100);
}

export function truncate(text, max = 120) {
  const s = String(text == null ? '' : text).trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).trimEnd()}…`;
}

export function safeInt(value, fallback = 0) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function bool(value) {
  return value === true || value === 1 || value === '1' || value === 'on' || value === 'true';
}

/** 1536 → 1.5 م.ب */
export function fileSize(bytes) {
  const b = Number(bytes) || 0;
  if (!b) return '';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} ك.ب`;
  return `${(b / (1024 * 1024)).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} م.ب`;
}

/**
 * لينك فيديو يوتيوب → لينك embed.
 * أي لينك تاني (mp4، Vimeo، Drive) بيرجع زي ما هو.
 */
export function videoEmbed(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const yt = raw.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/i);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`;
  return raw;
}

/** فيديو مباشر (ملف) ولا صفحة/لينك خارجي؟ */
export function isDirectVideo(url) {
  return /\.(mp4|webm|ogg|m4v|mov)(\?|$)/i.test(String(url || ''));
}

/** صفوف الثانوية — الصف حقل أساسي في الدرس والحساب */
export const GRADES = [
  { value: '1', label: 'الصف الأول الثانوي', short: 'أولى ثانوي' },
  { value: '2', label: 'الصف الثاني الثانوي', short: 'تانية ثانوي' },
  { value: '3', label: 'الصف الثالث الثانوي', short: 'تالتة ثانوي' },
];

/** كود عشوائي مقروء: حروف وأرقام من غير اللي بيتلخبط (0/O, 1/I). */
export function randomCode(prefix = '', length = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return prefix ? `${prefix}-${out}` : out;
}

export function gradeLabel(grade) {
  const found = GRADES.find((row) => row.value === String(grade || ''));
  return found ? found.label : String(grade || '');
}

export function gradeShort(grade) {
  const found = GRADES.find((row) => row.value === String(grade || ''));
  return found ? found.short : String(grade || '');
}

/** عرض كود الاشتراك للقراءة: ABCD-EFGH-JKLM */
export function formatCode(code) {
  return String(code || '').replace(/(.{4})(?=.)/g, '$1-');
}

/** تنضيف مدخلات الكود: حروف كبيرة بدون شرطات أو مسافات. */
export function normalizeCodeInput(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * قراءة مبلغ فلوس بشكل صارم: رقم صحيح بس، من غير كسور ولا حروف ولا أس.
 * بترجع { value } أو { error } بالعربي.
 */
export function parseMoneyAmount(raw, { min = 1, max = 100000, allowNegative = false } = {}) {
  const text = String(raw ?? '').trim();
  if (!text) return { error: 'اكتب المبلغ.' };
  if (!/^-?\d+$/.test(text)) return { error: 'المبلغ لازم يكون رقم صحيح من غير كسور أو حروف.' };
  const value = Number(text);
  if (!Number.isSafeInteger(value)) return { error: 'المبلغ كبير أوي.' };
  if (!allowNegative && value < 0) return { error: 'المبلغ لازم يكون أكبر من صفر.' };
  if (value < min || value > max) {
    return { error: `المبلغ لازم يكون بين ${min.toLocaleString('en-US')} و${max.toLocaleString('en-US')} جنيه.` };
  }
  return { value };
}
