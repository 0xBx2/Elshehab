'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { hashPassword } from '@/lib/auth';
import { DEFAULT_SETTINGS, saveSettings } from '@/lib/settings';
import { bool, isValidPhone, normalizePhone, safeInt } from '@/lib/format';
import { generateCode } from '@/lib/codes';
import { audit } from '@/lib/audit';

function text(formData, key, fallback = '') {
  const value = formData.get(key);
  return value === null ? fallback : String(value).trim();
}

function int(formData, key, fallback = 0) {
  return safeInt(formData.get(key), fallback);
}

function back(formData, fallback) {
  const raw = String(formData.get('back') || '').trim();
  if (!raw.startsWith('/admin')) return fallback;
  if (raw.startsWith('//') || raw.includes('://') || raw.includes('\\')) return fallback;
  return raw;
}

/* ============================ الطلاب ============================ */

export async function studentUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/students');

  const phone = normalizePhone(formData.get('phone'));
  if (!isValidPhone(phone)) {
    redirect('/admin/students?err=' + encodeURIComponent('رقم الموبايل مش صحيح'));
  }

  const email = text(formData, 'email').toLowerCase();

  // لو البريد اتغيّر، التأكيد القديم مابقاش ينفع: الحساب بيرجع «مش متأكد»
  const current = await prisma.user.findUnique({ where: { id }, select: { email: true, emailVerified: true, role: true } });
  if (!current || current.role !== 'student') redirect('/admin/students?err=' + encodeURIComponent('الحساب ده مش طالب'));
  const emailChanged = (current?.email || '') !== (email || '');

  try {
    await prisma.user.update({
      where: { id },
      data: {
        name: text(formData, 'name'),
        phone,
        email: email || null,
        ...(emailChanged && current?.emailVerified ? { emailVerified: false, verifyMethod: null, verifiedBy: null, verifiedAt: null } : {}),
        grade: text(formData, 'grade') || null,
        guardianPhone: normalizePhone(formData.get('guardianPhone')) || null,
        isActive: bool(formData.get('isActive')),
      },
    });
  } catch {
    redirect('/admin/students?err=' + encodeURIComponent('الرقم أو البريد مستخدم في حساب تاني'));
  }

  // طالب اتوقف: جلساته بتتقفل في نفس اللحظة
  const deactivated = !bool(formData.get('isActive'));
  if (deactivated) await prisma.session.deleteMany({ where: { userId: id } });

  await audit({
    actor,
    action: 'student.update',
    targetType: 'user',
    targetId: id,
    meta: [emailChanged ? 'تغيير البريد' : null, deactivated ? 'إيقاف الحساب' : null].filter(Boolean).join(' | ') || 'تعديل بيانات',
  });

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent('تم حفظ بيانات الطالب'));
}

export async function studentResetPassword(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const target = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (!target || target.role !== 'student') redirect('/admin/students?err=' + encodeURIComponent('الحساب ده مش طالب'));
  const password = text(formData, 'password');

  if (!id) redirect('/admin/students');
  if (password.length < 8) {
    redirect('/admin/students?err=' + encodeURIComponent('كلمة السر لازم 8 حروف على الأقل'));
  }

  await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  await prisma.session.deleteMany({ where: { userId: id } });
  await audit({ actor, action: 'student.reset_password', targetType: 'user', targetId: id });

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent('تم تغيير كلمة السر'));
}

export async function studentVerify(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const clear = text(formData, 'mode') === 'clear';
  if (!id) redirect('/admin/students');

  const student = await prisma.user.findUnique({ where: { id }, select: { name: true, phone: true } });
  if (!student) redirect('/admin/students?err=' + encodeURIComponent('الطالب مش موجود'));

  if (clear) {
    await prisma.user.update({
      where: { id },
      data: { emailVerified: false, verifyMethod: null, verifiedBy: null, verifiedAt: null },
    });
    await audit({
      actor,
      action: 'student.verify_cleared',
      targetType: 'user',
      targetId: id,
      meta: `${student.name} (${student.phone}) — الحساب رجع «مش متأكد»`,
    });
    revalidatePath('/admin/students');
    redirect('/admin/students?ok=' + encodeURIComponent('تم إلغاء تأكيد الحساب'));
  }

  await prisma.user.update({
    where: { id },
    data: { emailVerified: true, verifyMethod: 'admin', verifiedBy: actor.id, verifiedAt: new Date() },
  });
  await audit({
    actor,
    action: 'student.verify_admin',
    targetType: 'user',
    targetId: id,
    meta: `${student.name} (${student.phone}) — تأكيد يدوي من الأدمن بدون بريد`,
  });

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent('تم تأكيد الحساب يدويًا'));
}

export async function studentEnroll(formData) {
  const actor = await requireAdmin();
  const userId = text(formData, 'userId');
  const courseId = text(formData, 'courseId');
  const days = int(formData, 'durationDays');

  if (!userId || !courseId) redirect('/admin/students');

  await prisma.enrollment.upsert({
    where: { userId_courseId: { userId, courseId } },
    update: { source: 'admin', expiresAt: days ? new Date(Date.now() + days * 86400000) : null },
    create: {
      userId,
      courseId,
      source: 'admin',
      expiresAt: days ? new Date(Date.now() + days * 86400000) : null,
    },
  });

  await audit({ actor, action: 'enrollment.create', targetType: 'course', targetId: courseId, meta: `طالب ${userId}${days ? ` — ${days} يوم` : ' — مفتوح'}` });

  revalidatePath('/admin/students');
  revalidatePath('/dashboard');
  redirect('/admin/students?ok=' + encodeURIComponent('تم فتح الدرس للطالب'));
}

export async function enrollmentDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/students');

  const enrollment = await prisma.enrollment.findUnique({ where: { id }, select: { userId: true, courseId: true } });
  await prisma.enrollment.delete({ where: { id } });
  await audit({
    actor,
    action: 'enrollment.delete',
    targetType: 'course',
    targetId: enrollment?.courseId || id,
    meta: enrollment ? `طالب ${enrollment.userId}` : 'اشتراك اتلغى',
  });

  revalidatePath('/admin/students');
  revalidatePath('/dashboard');
  redirect('/admin/students?ok=' + encodeURIComponent('تم إلغاء الاشتراك'));
}

/* ============================ حسابات الإدارة ============================ */

// الأدوار المتاحة حاليًا. لما نحتاج دور جديد (مشرف مثلًا) بيتضاف هنا وبس.
const ROLES = ['student', 'admin'];

export async function adminCreate(formData) {
  const actor = await requireAdmin();

  const name = text(formData, 'name');
  const phone = normalizePhone(formData.get('phone'));
  const email = text(formData, 'email').toLowerCase();
  const password = text(formData, 'password');
  const role = text(formData, 'role', 'admin') || 'admin';

  if (!name) redirect('/admin/admins?err=' + encodeURIComponent('الاسم مطلوب'));
  if (!isValidPhone(phone)) redirect('/admin/admins?err=' + encodeURIComponent('رقم الموبايل مش صحيح'));
  if (password.length < 8) redirect('/admin/admins?err=' + encodeURIComponent('كلمة السر لازم 8 حروف على الأقل'));
  if (!ROLES.includes(role)) redirect('/admin/admins?err=' + encodeURIComponent('الدور غير معروف'));

  const exists = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
    select: { id: true },
  });
  if (exists) redirect('/admin/admins?err=' + encodeURIComponent('الرقم أو البريد مستخدم في حساب تاني'));

  await prisma.user.create({
    data: {
      name,
      phone,
      email: email || null,
      role,
      passwordHash: await hashPassword(password),
      isActive: true,
    },
  });

  await audit({ actor, action: 'admin.create', targetType: 'user', targetId: phone, meta: `${name} — ${role}` });
  revalidatePath('/admin/admins');
  redirect('/admin/admins?ok=' + encodeURIComponent(`تم إنشاء حساب ${name} بدور ${role}`));
}

/* ============================ الأكواد ============================ */

export async function codeCreate(formData) {
  const actor = await requireAdmin();
  const year = text(formData, 'year');
  const count = Math.min(50, Math.max(1, int(formData, 'count', 1)));
  // عدد الحصص اللي الكود بيفتحها: 1 = كود حصة واحدة زي الأول، أكتر = كود كوتة
  const lessons = Math.min(20, Math.max(1, int(formData, 'lessons', 1)));
  const output = text(formData, 'output', 'browser') === 'pdf' ? 'pdf' : 'browser';
  const note = text(formData, 'note') || null;
  const expiresRaw = text(formData, 'expiresAt');
  const expiresAt = expiresRaw ? new Date(`${expiresRaw}T23:59:59`) : null;

  if (!['1', '2', '3'].includes(year)) {
    redirect('/admin/codes?err=' + encodeURIComponent('اختار السنة الدراسية الأول'));
  }

  // رقم الدفعة من مصدر تشفيري: عشوائية Math.random مش كفاية لمعرّف بيتشارك بين أكواد
  const batch = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
  const created = [];
  for (let i = 0; i < count; i += 1) {
    let saved = null;
    for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
      const code = generateCode(12);
      try {
        saved = await prisma.code.create({
          data: {
            code,
            scope: lessons > 1 ? 'quota' : 'year',
            year,
            courseId: null,
            lessonQuota: lessons > 1 ? lessons : null,
            maxUses: 1, // الكود بيتصرف على حساب واحد
            note,
            batch,
            expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
          },
        });
      } catch {
        saved = null; // الكود اتصادف موجود: بنجرّب واحد تاني
      }
    }
    if (saved) created.push(saved.code);
  }

  await audit({
    actor,
    action: 'code.create',
    targetType: 'course',
    targetId: `year:${year}`,
    meta: `سنة ${year} — ${lessons > 1 ? `كوتة ${lessons} حصص` : 'حصة واحدة'} — عدد ${created.length} — ${output === 'pdf' ? 'ورقة PDF' : 'عرض في المتصفح'}`,
  });
  revalidatePath('/admin/codes');

  if (output === 'pdf') {
    redirect(`/admin/codes/sheet?batch=${encodeURIComponent(batch)}&print=1`);
  }

  // الأكواد نفسها مش بتروح في الـURL: بتتعرض في ورقة الطباعة أو في الصفحة بعد reload
  redirect(`/admin/codes/sheet?batch=${encodeURIComponent(batch)}`);
}

export async function codeToggle(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const next = bool(formData.get('activate'));

  if (!id) redirect('/admin/codes');
  await prisma.code.update({ where: { id }, data: { isActive: next } });
  await audit({ actor, action: next ? 'code.activate' : 'code.deactivate', targetType: 'code', targetId: id });

  revalidatePath('/admin/codes');
  redirect('/admin/codes?ok=' + encodeURIComponent(next ? 'تم تفعيل الكود' : 'تم إيقاف الكود'));
}

export async function codeDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/codes');

  await prisma.code.delete({ where: { id } });
  await audit({ actor, action: 'code.delete', targetType: 'code', targetId: id });

  revalidatePath('/admin/codes');
  redirect('/admin/codes?ok=' + encodeURIComponent('تم حذف الكود'));
}

/* ============================ الإعدادات ============================ */

export async function settingsSave(formData) {
  const actor = await requireAdmin();

  const values = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (formData.has(key)) values[key] = String(formData.get(key) || '').trim();
  }
  // الشيك بوكس مش بيتبعت لو مش متحدد
  values.logoShowName = formData.has('logoShowName') ? '1' : '0';

  await saveSettings(values);
  await audit({ actor, action: 'settings.save', targetType: 'settings', meta: Object.keys(values).join(',') });

  revalidatePath('/', 'layout');
  redirect('/admin/settings?ok=' + encodeURIComponent('تم حفظ الإعدادات'));
}

/**
 * عمليات جماعية على الطلاب: تفعيل/إيقاف، تغيير الصف، فتح كورس، أو تأكيد الحساب.
 * كلها على المختار بس، وكلها بتتسجل في سجل التدقيق.
 */
export async function studentsBulk(formData) {
  const actor = await requireAdmin();
  const ids = [...new Set(formData.getAll('ids').map((value) => String(value)).filter(Boolean))];
  const action = String(formData.get('action') || '');

  if (!ids.length) redirect('/admin/students?err=' + encodeURIComponent('اختار طالب واحد على الأقل'));

  const students = await prisma.user.findMany({ where: { id: { in: ids }, role: 'student' }, select: { id: true } });
  const targets = students.map((row) => row.id);
  if (!targets.length) redirect('/admin/students?err=' + encodeURIComponent('مفيش طلاب مطابقين للاختيار'));

  let message = '';
  if (action === 'activate' || action === 'deactivate') {
    await prisma.user.updateMany({ where: { id: { in: targets } }, data: { isActive: action === 'activate' } });
    if (action === 'deactivate') await prisma.session.deleteMany({ where: { userId: { in: targets } } });
    message = `${action === 'activate' ? 'اتفعّل' : 'اتوقف'} ${targets.length} حساب`;
  } else if (action === 'grade') {
    const grade = String(formData.get('grade') || '');
    if (!['1', '2', '3'].includes(grade)) redirect('/admin/students?err=' + encodeURIComponent('اختار الصف'));
    await prisma.user.updateMany({ where: { id: { in: targets } }, data: { grade } });
    message = `اتغير صف ${targets.length} طالب`;
  } else if (action === 'verify') {
    await prisma.user.updateMany({
      where: { id: { in: targets } },
      data: { emailVerified: true, phoneVerified: true, verifyMethod: 'admin', verifiedBy: actor.id, verifiedAt: new Date() },
    });
    message = `اتأكد ${targets.length} حساب`;
  } else if (action === 'enroll') {
    const courseId = String(formData.get('courseId') || '');
    const days = Math.max(0, Number(formData.get('days') || 0) || 0);
    if (!courseId) redirect('/admin/students?err=' + encodeURIComponent('اختار الكورس'));
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } });
    if (!course) redirect('/admin/students?err=' + encodeURIComponent('الكورس مش موجود'));

    const expiresAt = days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
    let opened = 0;
    for (const userId of targets) {
      const existing = await prisma.enrollment.findFirst({ where: { userId, courseId }, select: { id: true } });
      if (existing) {
        await prisma.enrollment.update({ where: { id: existing.id }, data: { expiresAt, source: 'admin' } });
      } else {
        await prisma.enrollment.create({ data: { userId, courseId, source: 'admin', expiresAt } });
        opened += 1;
      }
    }
    message = `اتفتح «${course.title}» لـ ${targets.length} طالب (${opened} جديد)`;
  } else {
    redirect('/admin/students?err=' + encodeURIComponent('عملية غير معروفة'));
  }

  await audit({
    actor,
    action: `students.bulk_${action}`,
    targetType: 'student_list',
    meta: `${targets.length} طالب · ${message}`,
  });

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent(message));
}
