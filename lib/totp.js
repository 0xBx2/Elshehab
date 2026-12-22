import crypto from 'node:crypto';

/**
 * TOTP (RFC 6238) من غير أي مكتبة خارجية: HMAC-SHA1 على 30 ثانية، 6 أرقام،
 * ونافذة ±1 خطوة عشان فرق الساعة بين الموبايل والسيرفر.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // Base32 (RFC 4648)
const DIGITS = 6;
const STEP_SECONDS = 30;

export function generateSecret(bytes = 20) {
  const buffer = crypto.randomBytes(bytes);
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(secret) {
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** الكود عند لحظة معيّنة (بالثواني). */
export function codeAt(secret, timestampSeconds = Math.floor(Date.now() / 1000), stepOffset = 0) {
  const counter = Math.floor(timestampSeconds / STEP_SECONDS) + stepOffset;
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

/** هل الكود صح؟ بيقبل الخطوة الحالية واللي قبلها واللي بعدها. */
/** بيرجّع رقم الخطوة الزمنية لو الكود صح، أو null لو غلط. */
export function verifyCodeStep(secret, input, { timestampSeconds, window = 1 } = {}) {
  const raw = String(input || '').trim();
  // أرقام بس: "12a3456" مش كود صالح، مش بنشيل الحروف ونسيبه يعدي
  if (!/^\d{6}$/.test(raw)) return null;
  const now = timestampSeconds ?? Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(now / STEP_SECONDS);
  for (let offset = -window; offset <= window; offset += 1) {
    const expected = codeAt(secret, now, offset);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(raw))) return currentStep + offset;
  }
  return null;
}

export function verifyCode(secret, input, options) {
  return verifyCodeStep(secret, input, options) !== null;
}

/** الـURI اللي بيتقرأ بـQR أو بيتكتب بالإيد في تطبيق المصادقة. */
export function otpauthUrl({ secret, account = 'admin', issuer = 'أكاديمية الشهاب' }) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(STEP_SECONDS) });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** أكواد الاسترداد: عشوائية، بتتعرض مرة واحدة، وبتتخزن هاش. */
export function generateRecoveryCodes(count = 10) {
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase(); // 10 حرف
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return codes;
}

export function hashRecoveryCode(code) {
  return crypto.createHash('sha256').update(String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
}
