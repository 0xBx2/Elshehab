'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار التحقق بخطوتين للأدمن على قاعدة الاختبار المؤقتة:
 * التفعيل، أكواد الاسترداد، منع إعادة استخدام نفس الكود، والقفل بعد محاولات غلط.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const tf = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'two-factor.js')).href);
  const { codeAt } = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'totp.js')).href);
  const STAMP = String(Date.now()).slice(-6);

  const admin = await prisma.user.create({
    data: {
      name: `أدمن 2FA ${STAMP}`,
      phone: `0166${STAMP}0`.slice(0, 11),
      role: 'admin',
      passwordHash: bcrypt.hashSync(`pass-${STAMP}`, 4),
      isActive: true,
      mustChangePassword: false,
    },
  });

  try {
    // التفعيل
    const start = await tf.startEnrolment(admin);
    check('السر اتولد وطوله معقول', typeof start.secret === 'string' && start.secret.length >= 16);
    check('رابط otpauth فيه السر', start.otpauth.startsWith('otpauth://totp/') && start.otpauth.includes(start.secret));

    const beforeActivate = await prisma.user.findUnique({ where: { id: admin.id } });
    check('التفعيل ما اشتغلش قبل التأكيد', beforeActivate.totpEnabledAt === null && beforeActivate.totpSecret === null);

    const wrong = await tf.activateEnrolment(admin, '000000');
    check('كود غلط مايفعّلش', wrong.ok === false);

    const now = Math.floor(Date.now() / 1000);
    const activated = await tf.activateEnrolment(admin, codeAt(start.secret, now));
    check('التفعيل بكود صح نجح', activated.ok === true);
    check('10 أكواد استرداد', Array.isArray(activated.recoveryCodes) && activated.recoveryCodes.length === 10);

    const afterActivate = await prisma.user.findUnique({ where: { id: admin.id } });
    check('السر اتحفظ والتفعيل اتسجل', Boolean(afterActivate.totpSecret) && Boolean(afterActivate.totpEnabledAt));
    check('أكواد الاسترداد متخزنة hash مش نص', !afterActivate.totpRecovery.includes(activated.recoveryCodes[0]));

    // نفس الكود تاني: مرفوض (إعادة استخدام)
    const replay = await tf.verifySecondFactor(admin.id, codeAt(start.secret, now));
    check('نفس الكود مايتقبلش مرتين', replay.ok === false && /اتستخدم/.test(replay.error || ''));

    // كود الخطوة الجاية: مقبول
    const nextStep = await tf.verifySecondFactor(admin.id, codeAt(start.secret, now + 30));
    check('كود الخطوة اللي جاية مقبول', nextStep.ok === true);

    // كود استرداد: مقبول مرة واحدة بس
    const recovery = await tf.verifySecondFactor(admin.id, activated.recoveryCodes[0]);
    check('كود استرداد بيدخل', recovery.ok === true && recovery.usedRecovery === true);
    check('فاضل 9 أكواد', recovery.remaining === 9);
    const recoveryAgain = await tf.verifySecondFactor(admin.id, activated.recoveryCodes[0]);
    check('نفس كود الاسترداد مايتقبلش تاني', recoveryAgain.ok === false);

    // قفل بعد 5 محاولات غلط
    for (let i = 0; i < 5; i += 1) await tf.verifySecondFactor(admin.id, '111111');
    const locked = await prisma.user.findUnique({ where: { id: admin.id } });
    check('الحساب اتقفل بعد 5 محاولات', Boolean(locked.totpLockedUntil));
    const whileLocked = await tf.verifySecondFactor(admin.id, codeAt(start.secret, now + 120));
    check('الكود الصح مرفوض والقفل شغال', whileLocked.ok === false && /استنى/.test(whileLocked.error || ''));

    // فك القفل يدويًا واختبار الإيقاف
    // بنفك القفل ونصفّر آخر خطوة: الكود الصحيح لازم يبقى جوّه النافذة الحالية
    await prisma.user.update({ where: { id: admin.id }, data: { totpLockedUntil: null, totpFailCount: null, totpLastStep: null } });
    const disableWrong = await tf.disableTwoFactor(admin.id, '222222');
    check('الإيقاف بكود غلط مرفوض', disableWrong.ok === false);
    const disabled = await tf.disableTwoFactor(admin.id, codeAt(start.secret, Math.floor(Date.now() / 1000)));
    check('الإيقاف بكود صح نجح', disabled.ok === true);
    const afterDisable = await prisma.user.findUnique({ where: { id: admin.id } });
    check('كل حقول 2FA اتمسحت', !afterDisable.totpSecret && !afterDisable.totpEnabledAt && !afterDisable.totpRecovery);

    // تذكرة الدخول: بتتخزن hash وبتمسح
    const crypto = require('node:crypto');
    const token = crypto.randomBytes(32).toString('hex');
    const ticket = await prisma.twoFactorTicket.create({
      data: { tokenHash: crypto.createHash('sha256').update(token).digest('hex'), userId: admin.id, expiresAt: new Date(Date.now() + 600000) },
    });
    const found = await prisma.twoFactorTicket.findUnique({ where: { tokenHash: ticket.tokenHash } });
    check('تذكرة الدخول بتتلاقى بالهاش', found && found.userId === admin.id);
    await prisma.twoFactorTicket.deleteMany({ where: { userId: admin.id } });
    check('تذاكر المستخدم بتتمسح', (await prisma.twoFactorTicket.count({ where: { userId: admin.id } })) === 0);
  } finally {
    await prisma.twoFactorTicket.deleteMany({ where: { userId: admin.id } });
    await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
