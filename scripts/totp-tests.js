'use strict';

// مفيش قاعدة ولا سيرفر هنا: ده اختبار حسابي بحت على lib/totp.js
/**
 * اختبار TOTP نفسه (RFC 6238): أرقام معروفة من المواصفة، والنافذة الزمنية،
 * وأكواد الاسترداد. من غير أي سيرفر — ده حساب بس.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const totp = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'totp.js')).href);
  const { codeAt, verifyCode, verifyCodeStep, generateSecret, base32Decode, otpauthUrl, generateRecoveryCodes, hashRecoveryCode } = totp;

  // سر RFC 6238: "12345678901234567890" بصيغة base32
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const vectors = [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ];
  let allVectors = true;
  for (const [time, expected] of vectors) {
    if (codeAt(secret, time) !== expected) allVectors = false;
  }
  check('أرقام RFC 6238 كلها مطابقة', allVectors);

  const at = 1700000000;
  check('الكود الصح بيعدي', verifyCode(secret, codeAt(secret, at), { timestampSeconds: at }));
  check('الكود الغلط بيترفض', !verifyCode(secret, '000000', { timestampSeconds: at }));
  check('كود الخطوة اللي فاتت بيعدي (فرق ساعة)', verifyCode(secret, codeAt(secret, at, -1), { timestampSeconds: at }));
  check('كود الخطوة اللي جاية بيعدي', verifyCode(secret, codeAt(secret, at, 1), { timestampSeconds: at }));
  check('كود خطوتين بعيد بيترفض', !verifyCode(secret, codeAt(secret, at, 3), { timestampSeconds: at }));
  check('كود ناقص رقم بيترفض', !verifyCode(secret, codeAt(secret, at).slice(1), { timestampSeconds: at }));
  // حماية من إعادة الاستخدام: لازم نعرف الكود ده بتاع أنهي خطوة زمنية
  const step = verifyCodeStep(secret, codeAt(secret, at), { timestampSeconds: at });
  check('verifyCodeStep بيرجّع رقم الخطوة', step === Math.floor(at / 30));
  check('verifyCodeStep بيرجّع null للكود الغلط', verifyCodeStep(secret, '000000', { timestampSeconds: at }) === null);
  check('حروف وسط الأرقام بترفض الكود', verifyCodeStep(secret, codeAt(secret, at).slice(0, 3) + 'a' + codeAt(secret, at).slice(4), { timestampSeconds: at }) === null);
  check('مسافات حوالين الكود مش بتكسره', verifyCode(secret, ` ${codeAt(secret, at)} `, { timestampSeconds: at }));

  const fresh = generateSecret();
  check('السر الجديد 32 حرف و20 بايت', fresh.length === 32 && base32Decode(fresh).length === 20);
  const second = generateSecret();
  check('سرين ورا بعض مختلفين', fresh !== second);

  const url = otpauthUrl({ secret: fresh, account: '01000000001' });
  check('رابط otpauth صح', url.startsWith('otpauth://totp/') && url.includes('secret=') && url.includes('period=30'));

  const codes = generateRecoveryCodes(10);
  check('10 أكواد استرداد بشكل XXXX-XXXX', codes.length === 10 && codes.every((c) => /^[0-9A-F]{5}-[0-9A-F]{5}$/.test(c)));
  check('الأكواد مختلفة', new Set(codes).size === 10);
  check('الهاش ثابت لنفس الكود', hashRecoveryCode('ABCDE-12345') === hashRecoveryCode('abcde 12345'));
  check('كودين مختلفين هاش مختلف', hashRecoveryCode('ABCDE-12345') !== hashRecoveryCode('ABCDE-12346'));

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
