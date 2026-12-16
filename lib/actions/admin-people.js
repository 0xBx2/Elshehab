'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { hashPassword } from '@/lib/auth';
import { DEFAULT_SETTINGS, saveSettings } from '@/lib/settings';
import { bool, isValidPhone, normalizePhone, randomCode, safeInt } from '@/lib/format';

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
  await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/students');

  const phone = normalizePhone(formData.get('phone'));
  if (!isValidPhone(phone)) {
    redirect('/admin/students?err=' + encodeURIComponent('رقم الموبايل مش صحيح'));
  }

  const email = text(formData, 'email').toLowerCase();

  try {
    await prisma.user.update({
      where: { id },
      data: {
        name: text(formData, 'name'),
        phone,
        email: email || null,
        grade: text(formData, 'grade') || null,
        isActive: bool(formData.get('isActive')),
      },
    });
  } catch {
    redirect('/admin/students?err=' + encodeURIComponent('الرقم أو البريد مستخدم في حساب تاني'));
  }

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent('تم حفظ بيانات الطالب'));
}

export async function studentResetPassword(formData) {
  await requireAdmin();
  const id = text(formData, 'id');
  const password = text(formData, 'password');

  if (!id) redirect('/admin/students');
  if (password.length < 8) {
    redirect('/admin/students?err=' + encodeURIComponent('كلمة السر لازم 8 حروف على الأقل'));
  }

  await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  await prisma.session.deleteMany({ where: { userId: id } });

  revalidatePath('/admin/students');
  redirect('/admin/students?ok=' + encodeURIComponent('تم تغيير كلمة السر'));
}

export async function studentEnroll(formData) {
  await requireAdmin();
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

  revalidatePath('/admin/students');
  revalidatePath('/dashboard');
  redirect('/admin/students?ok=' + encodeURIComponent('تم فتح الكورس للطالب'));
}

export async function enrollmentDelete(formData) {
  await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/students');

  await prisma.enrollment.delete({ where: { id } });

  revalidatePath('/admin/students');
  revalidatePath('/dashboard');
  redirect('/admin/students?ok=' + encodeURIComponent('تم إلغاء الاشتراك'));
}

/* ============================ الأكواد ============================ */

export async function codeCreate(formData) {
  await requireAdmin();
  const courseId = text(formData, 'courseId');
  const count = Math.min(50, Math.max(1, int(formData, 'count', 1)));
  const maxUses = Math.max(1, int(formData, 'maxUses', 1));
  const durationDays = int(formData, 'durationDays');
  const note = text(formData, 'note') || null;
  const expiresRaw = text(formData, 'expiresAt');
  const expiresAt = expiresRaw ? new Date(`${expiresRaw}T23:59:59`) : null;

  if (!courseId) redirect('/admin/codes?err=' + encodeURIComponent('اختار الكورس'));

  const created = [];
  for (let i = 0; i < count; i += 1) {
    let saved = null;
    for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
      const code = randomCode('ELS');
      try {
        saved = await prisma.code.create({
          data: {
            code,
            courseId,
            maxUses,
            durationDays: durationDays || null,
            note,
            expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
          },
        });
      } catch {
        saved = null; // الكود اتصادف موجود: بنجرّب واحد تاني
      }
    }
    if (saved) created.push(saved.code);
  }

  revalidatePath('/admin/codes');
  redirect(
    `/admin/codes?ok=${encodeURIComponent(`تم توليد ${created.length} كود`)}&new=${encodeURIComponent(created.join(' '))}`
  );
}

export async function codeToggle(formData) {
  await requireAdmin();
  const id = text(formData, 'id');
  const next = bool(formData.get('activate'));

  if (!id) redirect('/admin/codes');
  await prisma.code.update({ where: { id }, data: { isActive: next } });

  revalidatePath('/admin/codes');
  redirect('/admin/codes?ok=' + encodeURIComponent(next ? 'تم تفعيل الكود' : 'تم إيقاف الكود'));
}

export async function codeDelete(formData) {
  await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/codes');

  await prisma.code.delete({ where: { id } });

  revalidatePath('/admin/codes');
  redirect('/admin/codes?ok=' + encodeURIComponent('تم حذف الكود'));
}

/* ============================ الإعدادات ============================ */

export async function settingsSave(formData) {
  await requireAdmin();

  const values = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (formData.has(key)) values[key] = String(formData.get(key) || '').trim();
  }
  // الشيك بوكس مش بيتبعت لو مش متحدد
  values.logoShowName = formData.has('logoShowName') ? '1' : '0';

  await saveSettings(values);

  revalidatePath('/', 'layout');
  redirect('/admin/settings?ok=' + encodeURIComponent('تم حفظ الإعدادات'));
}
