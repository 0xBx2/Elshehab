import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { sendOtp } from './provider.js';

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;

function hashCode(phone, code) {
  return crypto.createHash('sha256').update(`${phone}:${code}`).digest('hex');
}

/** توليد وإرسال كود تحقق لرقم المستخدم. */
export async function startPhoneVerification(user) {
  if (user.phoneVerified) return { ok: false, error: 'رقمك متأكد بالفعل.' };

  const code = String(crypto.randomInt(100000, 1000000));
  const sent = await sendOtp(user.phone, code);
  if (!sent.ok) return { ok: false, error: sent.error };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      otpHash: hashCode(user.phone, code),
      otpExpires: new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000),
      otpAttempts: 0,
      otpSentAt: new Date(),
    },
  });

  return { ok: true, expiresInMinutes: CODE_TTL_MINUTES };
}

/** التحقق من الكود: صح، مش منتهي، ومحاولات محدودة. */
export async function verifyPhoneCode(user, rawCode) {
  const code = String(rawCode || '').trim();
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'الكود 6 أرقام.' };
  if (!user.otpHash || !user.otpExpires) return { ok: false, error: 'مفيش كود شغال. اطلب كود جديد.' };
  if (user.otpExpires.getTime() < Date.now()) return { ok: false, error: 'الكود انتهت صلاحيته. اطلب كود جديد.' };
  if (user.otpAttempts >= MAX_ATTEMPTS) return { ok: false, error: 'محاولات كتير. اطلب كود جديد.' };

  if (hashCode(user.phone, code) !== user.otpHash) {
    await prisma.user.update({ where: { id: user.id }, data: { otpAttempts: { increment: 1 } } });
    return { ok: false, error: 'الكود غلط.' };
  }

  const updated = await prisma.user.updateMany({
    where: { id: user.id, otpHash: user.otpHash },
    data: { phoneVerified: true, otpHash: null, otpExpires: null, otpAttempts: 0 },
  });

  if (updated.count === 0) return { ok: false, error: 'الكود اتستخدم بالفعل.' };
  return { ok: true };
}
