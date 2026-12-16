'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { createSession, getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { isValidPhone, normalizePhone } from '@/lib/format';
import { rateLimit } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';
import { headers } from 'next/headers';

async function clientIp() {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return h.get('x-real-ip') || 'local';
}

/**
 * بيتحقق إن رقم الطالب + كود ولي الأمر متطابقين، وبيرجّع الطالب.
 * مفيش أي كتابة في قاعدة البيانات هنا — الربط بيتم في الأكشن نفسه.
 */
async function verifyStudentCode({ studentPhone, parentCode }) {
  const student = await prisma.user.findFirst({
    where: { phone: studentPhone, role: 'student' },
    select: { id: true, name: true, parentCode: true },
  });

  if (!student) return { error: 'مفيش طالب مسجل بالرقم ده.' };
  if (!student.parentCode || student.parentCode !== parentCode) {
    return { error: 'الكود مش مطابق لرقم الطالب. خلي ابنك يفتح حسابه ويبعتلك كود ولي الأمر.' };
  }
  return { student };
}

/** تسجيل حساب ولي أمر جديد + ربطه بالطالب. */
export async function signupParentAction(prevState, formData) {
  const name = String(formData.get('name') || '').trim();
  const phone = normalizePhone(formData.get('phone'));
  const password = String(formData.get('password') || '');
  const studentPhone = normalizePhone(formData.get('studentPhone'));
  const parentCode = String(formData.get('parentCode') || '').trim().toUpperCase();

  // القيم اللي المستخدم كتبها بترجع مع الخطأ عشان الفورم ما يتفضاش
  const values = { name, phone, studentPhone, parentCode };

  const ip = await clientIp();
  const limit = rateLimit(`parent-signup:${ip}`, 15, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير من الشبكة دي. جرّب بعد شوية.', values };

  if (name.length < 3) return { error: 'اكتب اسمك بالكامل.', values };
  if (!isValidPhone(phone)) return { error: 'رقم موبايلك مش صحيح (01xxxxxxxxx).', values };
  if (password.length < 8) return { error: 'كلمة السر لازم 8 حروف أو أرقام على الأقل.', values };
  if (!isValidPhone(studentPhone)) return { error: 'رقم الطالب مش صحيح (01xxxxxxxxx).', values };
  if (parentCode.length < 6) return { error: 'اكتب كود ولي الأمر اللي في حساب ابنك.', values };

  const existing = await prisma.user.findUnique({ where: { phone } });
  if (existing) {
    return { error: 'الرقم ده مسجل بالفعل. جرّب تسجيل الدخول، وبعدها اربط ابنك من صفحتك.', values };
  }

  const verified = await verifyStudentCode({ studentPhone, parentCode });
  if (verified.error) return { error: verified.error, values };

  // الحساب والربط في معاملة واحدة: مفيش ولي أمر من غير ربط، ولا ربط من غير حساب
  const parent = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        phone,
        role: 'parent',
        passwordHash: await hashPassword(password),
        lastLoginAt: new Date(),
      },
    });

    await tx.parentLink.create({ data: { parentId: created.id, studentId: verified.student.id } });
    return created;
  });
  await createSession(parent.id, ip);
  await audit({
    actor: parent,
    action: 'parent.signup_link',
    targetType: 'student',
    targetId: verified.student.id,
    meta: `ربط ولي أمر جديد بالطالب ${verified.student.name}`,
  });

  redirect('/parent');
}

/** ولي أمر داخل بالفعل وعايز يربط طالب تاني. */
export async function linkChildAction(prevState, formData) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') redirect('/login?next=%2Fparent');

  const studentPhone = normalizePhone(formData.get('studentPhone'));
  const parentCode = String(formData.get('parentCode') || '').trim().toUpperCase();

  const limit = rateLimit(`parent-link:${user.id}`, 10, 15 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى ربع ساعة وجرّب تاني.' };

  if (!isValidPhone(studentPhone)) return { error: 'رقم الطالب مش صحيح (01xxxxxxxxx).' };
  if (parentCode.length < 6) return { error: 'اكتب كود ولي الأمر اللي في حساب ابنك.' };

  const verified = await verifyStudentCode({ studentPhone, parentCode });
  if (verified.error) return { error: verified.error };

  const existing = await prisma.parentLink.findUnique({
    where: { parentId_studentId: { parentId: user.id, studentId: verified.student.id } },
  });
  if (existing) return { error: 'الطالب ده مربوط بحسابك بالفعل.' };

  await prisma.parentLink.create({ data: { parentId: user.id, studentId: verified.student.id } });

  await audit({
    actor: user,
    action: 'parent.link_child',
    targetType: 'student',
    targetId: verified.student.id,
    meta: `ربط الطالب ${verified.student.name}`,
  });

  return { ok: `تم ربط حساب ${verified.student.name}.` };
}

/** ولي أمر بيشيل ربط طالب من حسابه. */
export async function unlinkChildAction(formData) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') redirect('/login');

  const studentId = String(formData.get('studentId') || '');
  if (!studentId) return;

  await prisma.parentLink.deleteMany({ where: { parentId: user.id, studentId } });
  await audit({ actor: user, action: 'parent.unlink_child', targetType: 'student', targetId: studentId });
}
