import { prisma } from './db.js';
import { generateSecret, codeAt, verifyCodeStep, otpauthUrl, generateRecoveryCodes, hashRecoveryCode } from './totp.js';

/**
 * التحقق بخطوتين للأدمن.
 * - السر بيتحفظ في قاعدة البيانات (زي ما هي حدود الثقة أصلًا: فيها هاشات كلمات السر).
 * - كود واحد مايتستخدمش مرتين: بنخزّن آخر خطوة زمنية اتقبلت.
 * - أكواد الاسترداد بتتحفظ كـ hash بس، وبتتعرض مرة واحدة وقت التفعيل.
 */

// كوكي التذكرة بين كلمة السر وكود التحقق (بيستخدمه الدخول وحراس الصفحات)
export const TWO_FA_COOKIE = 'elshehab_2fa';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export function newRecoveryCodes(count = 10) {
  const plain = generateRecoveryCodes(count);
  return { plain, stored: JSON.stringify(plain.map(hashRecoveryCode)) };
}

/** خطوة 1: توليد سر + رابط otpauth، من غير ما نفعّله. */
export async function startEnrolment(user) {
  const secret = generateSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { totpPendingSecret: secret, totpPendingAt: new Date() },
  });
  const account = user.email || user.phone;
  return { secret, otpauth: otpauthUrl({ secret, account, issuer: 'أكاديمية الشهاب' }) };
}

/** خطوة 2: تأكيد السر بكود واحد قبل ما التفعيل يبقى شغال. */
export async function activateEnrolment(user, input) {
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { totpPendingSecret: true, totpPendingAt: true, totpEnabledAt: true },
  });
  if (!row?.totpPendingSecret) return { ok: false, error: 'ابدأ التفعيل الأول.' };
  if (row.totpPendingAt && Date.now() - row.totpPendingAt.getTime() > 30 * 60 * 1000) {
    return { ok: false, error: 'السر ده انتهت صلاحيته. ابدأ التفعيل من جديد.' };
  }

  const step = verifyCodeStep(row.totpPendingSecret, input);
  if (step === null) return { ok: false, error: 'الكود مش صح. راجع الساعة على الموبايل وجرّب تاني.' };

  const { plain, stored } = newRecoveryCodes(10);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      totpSecret: row.totpPendingSecret,
      totpEnabledAt: new Date(),
      totpPendingSecret: null,
      totpPendingAt: null,
      totpLastStep: step,
      totpRecovery: stored,
      totpFailCount: null,
      totpLockedUntil: null,
    },
  });
  return { ok: true, recoveryCodes: plain };
}

/** التحقق وقت الدخول: كود تطبيق أو كود استرداد. */
export async function verifySecondFactor(userId, input) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true, totpRecovery: true, totpFailCount: true, totpLockedUntil: true },
  });
  if (!user?.totpSecret || !user.totpEnabledAt) return { ok: false, error: 'التحقق بخطوتين مش مفعّل على الحساب ده.' };

  if (user.totpLockedUntil && user.totpLockedUntil.getTime() > Date.now()) {
    const mins = Math.ceil((user.totpLockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: `محاولات كتير. استنى ${mins} دقيقة وجرّب تاني.` };
  }

  const raw = String(input || '').trim();
  const asRecovery = hashRecoveryCode(raw);
  const stored = user.totpRecovery ? JSON.parse(user.totpRecovery) : [];

  if (stored.includes(asRecovery)) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        totpRecovery: JSON.stringify(stored.filter((hash) => hash !== asRecovery)),
        totpFailCount: null,
        totpLockedUntil: null,
      },
    });
    return { ok: true, usedRecovery: true, remaining: stored.length - 1 };
  }

  const step = verifyCodeStep(user.totpSecret, raw);
  const replay = step !== null && user.totpLastStep !== null && step <= user.totpLastStep;
  if (step === null || replay) {
    const fails = (user.totpFailCount || 0) + 1;
    await prisma.user.update({
      where: { id: userId },
      data: {
        totpFailCount: fails,
        ...(fails >= MAX_FAILS ? { totpLockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000), totpFailCount: null } : {}),
      },
    });
    return { ok: false, error: replay ? 'الكود ده اتستخدم قبل كده. استنى الكود الجديد.' : 'الكود مش صح.' };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { totpLastStep: step, totpFailCount: null, totpLockedUntil: null },
  });
  return { ok: true };
}

/** إيقاف التحقق بخطوتين — بيتطلب كود صحيح أو كود استرداد. */
export async function disableTwoFactor(userId, input) {
  const check = await verifySecondFactor(userId, input);
  if (!check.ok) return check;
  await prisma.user.update({
    where: { id: userId },
    data: {
      totpSecret: null, totpEnabledAt: null, totpPendingSecret: null, totpPendingAt: null,
      totpLastStep: null, totpRecovery: null, totpFailCount: null, totpLockedUntil: null,
    },
  });
  return { ok: true };
}

/** كود للحظة معينة — بيستخدمه الاختبار وسكربت الاستعادة. */
export function currentCode(secret, atSeconds = Math.floor(Date.now() / 1000)) {
  return codeAt(secret, atSeconds);
}
