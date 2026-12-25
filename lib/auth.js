import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { TWO_FA_COOKIE } from './two-factor';

const COOKIE = 'elshehab_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 يوم

export async function hashPassword(plain) {
  return bcrypt.hash(String(plain), 10);
}

export async function verifyPassword(plain, hash) {
  if (!hash) return false;
  return bcrypt.compare(String(plain || ''), hash);
}

/** التوكن نفسه مش بيتحفظ في القاعدة — بنحفظ الهاش بتاعه بس. */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieSecure() {
  const base = String(process.env.BASE_URL || '').trim();
  // لو BASE_URL متظبط، هو المصدر؛ لو مش متظبط في الإنتاج بنفترض https (أأمن)
  if (base) return base.startsWith('https://');
  return process.env.NODE_ENV === 'production';
}

/** ينشئ جلسة جديدة ويكتب الكوكي. لازم يتنادى من أكشن أو راوت هاندلر. */
export async function createSession(userId, ip = null) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + MAX_AGE_SECONDS * 1000);

  await prisma.session.create({
    data: { token: hashToken(token), userId, ip: ip || null, expiresAt },
  });

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(),
    path: '/',
    expires: expiresAt,
  });

  return token;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token: hashToken(token) } });
  }
  jar.delete(COOKIE);
}

/**
 * المستخدم الحالي أو null.
 * cache() بتخلي القراءة مرة واحدة في كل طلب مهما نادينا عليها.
 */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { token: hashToken(token) },
    include: { user: true },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  if (!session.user.isActive) return null;

  // جهاز واحد في نفس الوقت: لو الحساب مربوط بجهاز، الكوكي لازم تكون موجودة ومطابقة
  const deviceCookie = jar.get('elshehab-device')?.value || null;
  if (session.user.deviceKey && deviceCookie !== session.user.deviceKey) {
    return null;
  }

  return session.user;
});

export function isAdmin(user) {
  return Boolean(user && user.role === 'admin');
}

/** لازم يكون داخل بحساب، وإلا بيروح لصفحة الدخول وبعدها يرجع لنفس الصفحة. */
/**
 * نص الطريق: كلمة السر عدّت والكود لسه. لو فيه تذكرة، بنبعته لصفحة الكود
 * بدل صفحة الدخول عشان مايلفّش في حلقة.
 */
async function twoFactorPending() {
  try {
    const jar = await cookies();
    return Boolean(jar.get(TWO_FA_COOKIE)?.value);
  } catch {
    return false;
  }
}

async function loginRedirect(nextPath, fallback) {
  if (await twoFactorPending()) redirect('/login/2fa');
  redirect(`/login?next=${encodeURIComponent(nextPath)}`);
}

export async function requireUser(nextPath = '/dashboard') {
  const user = await getCurrentUser();
  if (!user) {
    await loginRedirect(nextPath);
  }
  // طالب قديم من غير صف: بنوقفّه خطوة واحدة يختار صفه
  if (user.role === 'student' && !user.grade) {
    redirect('/choose-year');
  }
  return user;
}

/** الأدمن لسه على الباسورد المؤقت اللي جه من الإعداد الأولي؟ */
export function needsPasswordChange(user) {
  return Boolean(user && user.role === 'admin' && user.mustChangePassword);
}

/** صفحات لوحة التحكم: أدمن بس. */
/** زي requireUser، وكمان لازم البريد متأكد. بيرجّع المستخدم. */
export async function requireVerified(nextPath = '/dashboard') {
  const user = await requireUser(nextPath);
  const { emailGate } = await import('./verify-gate');
  const blocked = await emailGate(user);
  if (blocked) redirect('/dashboard?verify=1');
  return user;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) await loginRedirect('/admin');
  if (user.role !== 'admin') redirect('/dashboard');
  // أول دخول بالباسورد المؤقت: مفيش أي صفحة إدارية قبل ما يختار باسورد بنفسه
  if (user.mustChangePassword) redirect('/account/change-password?first=1');
  return user;
}

/** صفحات ولي الأمر: دور parent بس. */
export async function requireParent() {
  const user = await getCurrentUser();
  if (!user) await loginRedirect('/parent');
  if (user.role === 'admin') redirect('/admin');
  if (user.role !== 'parent') redirect('/dashboard');
  return user;
}

/** مسار داخلي آمن للرجوع بعد الدخول. */
export function safeNext(value, fallback = '/dashboard') {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw.startsWith('/')) return fallback;
  if (raw.startsWith('//') || raw.includes('\\') || raw.includes('://')) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
