'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { logError } from '@/lib/error-log';
import { migrateLabContent } from '@/lib/lab/migrate';
import { LAB_CONTENT_SECTIONS } from '@/lib/lab/content';

/** زر اللوحة: استيراد محتوى المعمل من الكود مرة واحدة. */
export async function runLabMigration() {
  const admin = await requireAdmin();
  try {
    const result = await migrateLabContent({ actorId: admin.id });
    await audit({
      actor: admin,
      action: 'lab.content_migrated',
      targetType: 'lab',
      meta: result.report.map((row) => `${row.section}: ${row.inserted}`).join(' · '),
    });
    revalidatePath('/admin/lab');
    revalidatePath('/lab');
    const inserted = result.report.reduce((sum, row) => sum + row.inserted, 0);
    redirect('/admin/lab?ok=' + encodeURIComponent(
      inserted ? `اتنقل ${inserted} عنصر للقاعدة، وكل الأقسام مطابقة للكود.` : 'مفيش جديد — القاعدة مطابقة للكود.',
    ));
  } catch (error) {
    if (String(error?.message || '').includes('NEXT_REDIRECT')) throw error;
    logError({ scope: 'lab.migrate', message: error.message, detail: error.stack, userId: admin.id });
    redirect('/admin/lab?err=' + encodeURIComponent('الترحيل وقع. التفاصيل في سجل الأخطاء.'));
  }
}

/** تعديل عنصر واحد: بيانات الحقول البسيطة + JSON للحقول المتداخلة. */
export async function saveLabItem(formData) {
  const admin = await requireAdmin();
  const section = String(formData.get('section') || '');
  const itemId = String(formData.get('itemId') || '');
  if (!LAB_CONTENT_SECTIONS[section] || !itemId) redirect('/admin/lab?err=' + encodeURIComponent('قسم أو عنصر مش معروف.'));

  const row = await prisma.labItem.findUnique({ where: { section_itemId: { section, itemId } } });
  if (!row) redirect('/admin/lab?err=' + encodeURIComponent('العنصر مش موجود في القاعدة — رحّل المحتوى الأول.'));

  const back = `/admin/lab/${section}?q=${encodeURIComponent(itemId)}`;
  let data;
  try {
    data = JSON.parse(row.data);
  } catch {
    redirect(`${back}&err=` + encodeURIComponent('بيانات العنصر في القاعدة مش JSON صحيح.'));
  }

  // الحقول البسيطة بتيجي بالاسم، والحقول المتداخلة بتيجي في extra كـ JSON
  const SAFE_KEY = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
  const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('field__')) continue;
    const field = key.slice('field__'.length);
    // مفتاح لازم يكون حرف/أرقام بس، ومش موجود في العنصر، ومش من مفاتيح البروتوتايب
    if (!SAFE_KEY.test(field) || BLOCKED.has(field) || !(field in data)) continue;
    const original = data[field];
    data[field] = typeof original === 'number' ? Number(value) : typeof original === 'boolean' ? value === 'on' : String(value);
  }
  const extra = String(formData.get('extra') || '').trim();
  if (extra) {
    try {
      const parsed = JSON.parse(extra);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('لازم يكون كائن JSON');
      // بناخد المفاتيح الآمنة بس، ومش بنلمس مفاتيح البروتوتايب
      for (const [key, value] of Object.entries(parsed)) {
        if (!SAFE_KEY.test(key) || BLOCKED.has(key)) continue;
        data[key] = value;
      }
    } catch (error) {
      redirect(`${back}&err=` + encodeURIComponent(`حقول JSON مش صحيحة: ${error.message}`));
    }
  }

  await prisma.labItem.update({
    where: { section_itemId: { section, itemId } },
    data: { data: JSON.stringify(data), updatedBy: admin.id },
  });
  await audit({ actor: admin, action: 'lab.item_updated', targetType: 'lab', targetId: `${section}:${itemId}` });

  revalidatePath('/admin/lab');
  revalidatePath(`/admin/lab/${section}`);
  revalidatePath('/lab');
  redirect(`${back}&ok=` + encodeURIComponent('العنصر اتحفظ.'));
}

/** إظهار/إخفاء عنصر من المعمل من غير ما يتمسح. */
export async function toggleLabItem(formData) {
  const admin = await requireAdmin();
  const section = String(formData.get('section') || '');
  const itemId = String(formData.get('itemId') || '');
  const hide = String(formData.get('hide') || '') === '1';
  if (!LAB_CONTENT_SECTIONS[section] || !itemId) redirect('/admin/lab?err=' + encodeURIComponent('قسم أو عنصر مش معروف.'));

  await prisma.labItem.update({
    where: { section_itemId: { section, itemId } },
    data: { isHidden: hide, updatedBy: admin.id },
  });
  await audit({ actor: admin, action: hide ? 'lab.item_hidden' : 'lab.item_shown', targetType: 'lab', targetId: `${section}:${itemId}` });

  revalidatePath('/admin/lab');
  revalidatePath(`/admin/lab/${section}`);
  revalidatePath('/lab');
  redirect(`/admin/lab/${section}?ok=` + encodeURIComponent(hide ? 'العنصر اتخفى من المعمل.' : 'العنصر رجع يظهر.'));
}
