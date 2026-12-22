'use server';

import { headers, cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { DEVICE_COOKIE, newDeviceKey } from '@/lib/devices';
import { clientIpFrom } from '@/lib/ip';
import { prisma } from '@/lib/db';
import {
  createSession,
  destroySession,
  getCurrentUser,
  hashPassword,
  safeNext,
  verifyPassword,
} from '@/lib/auth';
import { isValidPhone, normalizePhone } from '@/lib/format';
import { rateLimit, resetLimit } from '@/lib/ratelimit';
import { generateParentCode } from '@/lib/parent';
import { expiry, newToken } from '@/lib/email-tokens';
import { sendConfirmationEmail } from '@/lib/emails';

async function clientIp() {
  const h = await headers();
  return clientIpFrom((name) => h.get(name));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** إنشاء حساب طالب جديد. */
export async function signupAction(prevState, formData) {
  const name = String(formData.get('name') || '').trim();
  const phone = normalizePhone(formData.get('phone'));
  const guardianPhone = normalizePhone(formData.get('guardianPhone'));
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  if (password.length > 200) return { error: 'كلمة السر طويلة جدًا (الحد 200 حرف).' };
  const grade = String(formData.get('grade') || '').trim();
  const next = safeNext(formData.get('next'), '/dashboard');

  const values = { name, phone, guardianPhone, email, grade };

  const ip = await clientIp();
  const limit = rateLimit(`signup:${ip}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return { error: 'محاولات كتير من الشبكة دي. جرّب تاني بعد شوية.', values };
  }

  if (name.length < 3) return { error: 'اكتب اسمك بالكامل (3 حروف على الأقل).', values };
  if (!isValidPhone(phone)) return { error: 'رقم الموبايل مش صحيح. اكتبه بالشكل ده: 01xxxxxxxxx', values };
  if (!isValidPhone(guardianPhone)) return { error: 'رقم ولي الأمر مش صحيح. اكتبه بالشكل ده: 01xxxxxxxxx', values };
  if (email && !EMAIL_RE.test(email)) return { error: 'البريد الإلكتروني مش صحيح.', values };
  if (!['1', '2', '3'].includes(grade)) return { error: 'اختار صفك الدراسي الأول.', values };
  if (password.length < 8) return { error: 'كلمة السر لازم تكون 8 حروف أو أرقام على الأقل.', values };

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
    select: { phone: true, email: true },
  });

  if (existing) {
    if (existing.phone === phone) return { error: 'الرقم ده مسجل عندنا بالفعل. جرّب تسجيل الدخول.', values };
    return { error: 'البريد الإلكتروني ده مسجل بالفعل.', values };
  }

  const token = email ? newToken() : null;

  const user = await prisma.user.create({
    data: {
      name,
      phone,
      guardianPhone,
      email: email || null,
      emailVerified: false,
      emailTokenHash: token ? token.hash : null,
      emailTokenExpires: token ? expiry(60 * 24) : null,
      grade,
      passwordHash: await hashPassword(password),
      role: 'student',
      parentCode: await generateParentCode(),
      lastLoginAt: new Date(),
    },
  });

  if (email && token) {
    await sendConfirmationEmail(user, token.raw);
  }

  await createSession(user.id, ip);
  redirect(next);
}

/** تسجيل الدخول بالرقم أو البريد. */
export async function loginAction(prevState, formData) {
  const identifier = String(formData.get('identifier') || '').trim();
  const password = String(formData.get('password') || '');
  const next = safeNext(formData.get('next'), '');

  const ip = await clientIp();
  const ipLimit = rateLimit(`login-ip:${ip}`, 60, 15 * 60 * 1000);
  if (!ipLimit.ok) {
    return { error: 'محاولات دخول كتير من الشبكة دي. استنى شوية وجرّب تاني.' };
  }

  if (!identifier || !password) {
    return { error: 'اكتب رقمك أو بريدك وكلمة السر.' };
  }

  const phone = normalizePhone(identifier);
  const isEmail = identifier.includes('@');

  const accountLimit = rateLimit(`login-account:${isEmail ? identifier.toLowerCase() : phone}`, 10, 15 * 60 * 1000);
  if (!accountLimit.ok) {
    return { error: 'محاولات كتير على الحساب ده. استنى ربع ساعة وجرّب تاني.' };
  }

  const user = await prisma.user.findFirst({
    where: isEmail ? { email: identifier.toLowerCase() } : { phone },
  });

  // حتى لو الحساب مش موجود بنقارن على هاش وهمي: زمن الرد مايفرقش بين «مفيش حساب» و«باسورد غلط»
  const DUMMY_HASH = '$2a$10$.WpJU.fGh9./LuQvdyka4ulhpRU0a2c3PXONrWA2Q/Q9gLRQaEq/G';
  const valid = await verifyPassword(password, user ? user.passwordHash : DUMMY_HASH);

  if (!user || !valid) {
    return { error: 'البيانات مش مطابقة. راجع الرقم وكلمة السر.' };
  }

  if (!user.isActive) {
    return { error: 'الحساب ده موقوف. كلّم الأستاذ عشان يفعّله تاني.' };
  }

  resetLimit(`login-account:${isEmail ? identifier.toLowerCase() : phone}`);

  // جهاز واحد في نفس الوقت: مفتاح جهاز جديد + إبطال الجلسات القديمة
  const deviceKey = newDeviceKey();
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), deviceKey, deviceSeenAt: new Date() },
  });
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id, ip);

  const jar = await cookies();
  jar.set(DEVICE_COOKIE, deviceKey, {
    httpOnly: true,
    sameSite: 'lax',
    secure: String(process.env.BASE_URL || '').startsWith('https://'),
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });

  if (user.role === 'admin' && user.mustChangePassword) {
    redirect('/account/change-password?first=1');
  }

  redirect(next || (user.role === 'admin' ? '/admin' : user.role === 'parent' ? '/parent' : '/dashboard'));
}

/** خروج من الجهاز الحالي. */
export async function logoutAction() {
  await destroySession();
  redirect('/');
}

/** تغيير كلمة السر من صفحة الحساب. */
export async function changePasswordAction(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const current = String(formData.get('current') || '');
  const next = String(formData.get('password') || '');
  const confirm = String(formData.get('confirm') || '');

  if (!(await verifyPassword(current, user.passwordHash))) {
    return { error: 'كلمة السر الحالية مش صح.' };
  }
  if (next.length < 8) return { error: 'كلمة السر الجديدة لازم تكون 8 حروف على الأقل.' };
  if (next !== confirm) return { error: 'كلمة السر الجديدة وتأكيدها مش متطابقين.' };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next) },
  });

  // بنقفل كل الجلسات القديمة ونفتح جلسة جديدة للجهاز الحالي
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id, await clientIp());

  return { ok: 'تم تغيير كلمة السر.' };
}
