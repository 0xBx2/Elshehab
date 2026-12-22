import crypto from 'node:crypto';
import { prisma } from './db.js';

export function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

/** توكن عشوائي جديد: بيرجع القيمة الخام (للينك) والهاش (للتخزين). */
export function newToken() {
  const raw = crypto.randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
}

export function expiry(minutes = 60) {
  return new Date(Date.now() + minutes * 60 * 1000);
}

/** تأكيد البريد: توكن صالح، مش مستخدم، ومش منتهي. */
export async function confirmEmail(rawToken) {
  const hash = hashToken(rawToken);
  if (!String(rawToken || '').trim()) return { ok: false, code: 'INVALID' };

  const user = await prisma.user.findFirst({
    where: { emailTokenHash: hash },
    select: { id: true, email: true, name: true, emailTokenExpires: true },
  });

  if (!user) return { ok: false, code: 'INVALID' };
  if (!user.emailTokenExpires || user.emailTokenExpires.getTime() < Date.now()) {
    return { ok: false, code: 'EXPIRED' };
  }

  // الاستخدام مرة واحدة + الصلاحية جوّه التحديث نفسه (مفيش TOCTOU بين الفحص والتحديث)
  const updated = await prisma.user.updateMany({
    where: { id: user.id, emailTokenHash: hash, emailTokenExpires: { gt: new Date() } },
    data: {
      emailVerified: true,
      verifyMethod: 'email',
      verifiedAt: new Date(),
      emailTokenHash: null,
      emailTokenExpires: null,
    },
  });

  if (updated.count === 0) return { ok: false, code: 'INVALID' };
  return { ok: true, user };
}

/** استعادة كلمة السر: التحقق من التوكن بس (تغيير الباسورد بيتم في الأكشن). */
export async function verifyResetToken(rawToken) {
  if (!String(rawToken || '').trim()) return { ok: false, code: 'INVALID' };
  const hash = hashToken(rawToken);
  const user = await prisma.user.findFirst({
    where: { resetTokenHash: hash },
    select: { id: true, email: true, resetTokenHash: true, resetExpires: true, isActive: true },
  });

  if (!user) return { ok: false, code: 'INVALID' };
  if (!user.resetExpires || user.resetExpires.getTime() < Date.now()) return { ok: false, code: 'EXPIRED' };
  return { ok: true, user };
}
