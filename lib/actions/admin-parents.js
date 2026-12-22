'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';

/** فك ربط ولي أمر بطالب من لوحة الإدارة. */
export async function parentUnlink(formData) {
  const admin = await requireAdmin();
  const id = String(formData.get('id') || '');
  if (!id) redirect('/admin/parents');

  const link = await prisma.parentLink.findUnique({
    where: { id },
    select: { id: true, parentId: true, studentId: true, parent: { select: { name: true } }, student: { select: { name: true } } },
  });
  if (!link) redirect('/admin/parents?err=' + encodeURIComponent('الربط مش موجود'));

  await prisma.parentLink.delete({ where: { id } });
  await audit({
    actor: admin,
    action: 'parent.unlink',
    targetType: 'parent_link',
    targetId: id,
    meta: `${link.parent.name} ↔ ${link.student.name}`,
  });

  revalidatePath('/admin/parents');
  revalidatePath('/parent');
  redirect('/admin/parents?ok=' + encodeURIComponent('اتفك الربط'));
}

/** توليد كود جديد لولي الأمر لطالب معيّن (لو الكود اتنسي أو اتشارك بالغلط). */
export async function parentRegenerateCode(formData) {
  const admin = await requireAdmin();
  const studentId = String(formData.get('studentId') || '');
  if (!studentId) redirect('/admin/parents');

  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { id: true, name: true, role: true } });
  if (!student || student.role !== 'student') redirect('/admin/parents?err=' + encodeURIComponent('الطالب مش موجود'));

  const { generateCode } = await import('@/lib/codes');
  const parentCode = generateCode(8);
  await prisma.user.update({ where: { id: studentId }, data: { parentCode } });
  await audit({
    actor: admin,
    action: 'parent.code_regenerated',
    targetType: 'user',
    targetId: studentId,
    meta: `كود جديد لولي أمر ${student.name}`,
  });

  revalidatePath('/admin/parents');
  // الكود نفسه مايتبعتش في الـURL (بيتسجل في الهيستوري واللوجز) — الصفحة بتقراه من القاعدة
  redirect('/admin/parents?ok=' + encodeURIComponent(`كود جديد لولي أمر ${student.name}`) + `&show=${encodeURIComponent(studentId)}`);
}
