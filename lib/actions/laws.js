'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { LAWS } from '@/lib/lab/laws';
import { normalizeYears } from '@/lib/lab/law-years';

function back(params) {
  const search = new URLSearchParams(params).toString();
  redirect(`/admin/laws${search ? `?${search}` : ''}`);
}

/** تحديد سنة القانون (أو أكتر) من لوحة الإدارة — من غير أي تعديل كود. */
export async function lawYearsSave(formData) {
  const admin = await requireAdmin();
  const lawId = String(formData.get('lawId') || '').trim();
  const law = LAWS.find((row) => row.id === lawId);
  if (!law) back({ err: 'القانون مش موجود' });

  if (String(formData.get('intent') || '') === 'reset') {
    await prisma.lawYear.deleteMany({ where: { lawId } });
    await audit({ actor: admin, action: 'law.years.reset', targetType: 'LawYear', targetId: lawId, meta: JSON.stringify({ law: law.name }) });
    revalidatePath('/lab/laws');
    revalidatePath('/admin/laws');
    back({ ok: `«${law.name}» رجع للسنوات الافتراضية` });
  }

  const years = normalizeYears(formData.getAll('years'));
  if (!years.length) back({ err: 'اختار سنة واحدة على الأقل للقانون' });

  const value = years.join(',');
  await prisma.lawYear.upsert({
    where: { lawId },
    create: { lawId, years: value, updatedBy: admin.id },
    update: { years: value, updatedBy: admin.id },
  });
  await audit({ actor: admin, action: 'law.years.update', targetType: 'LawYear', targetId: lawId, meta: JSON.stringify({ law: law.name, years: value }) });

  revalidatePath('/lab/laws');
  revalidatePath('/admin/laws');
  back({ ok: `«${law.name}» بقى في ${years.length === 1 ? 'سنة واحدة' : `${years.length} سنوات`}` });
}
