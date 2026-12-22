'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser, requireVerified } from '@/lib/auth';
import { cairoStart } from '@/lib/wallet-report';

/** بداية اليوم بتوقيت القاهرة كـ Date — كل بنود اليوم بتتخزن على نفس القيمة. */
function cairoDay(value) {
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  // الإزاحة بتتغير مع التوقيت الصيفي المصري (+02/+03)، فبنحسبها من توقيت القاهرة نفسه
  const date = cairoStart(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function planAdd(formData) {
  const user = await requireVerified('/planner');
  const title = String(formData.get('title') || '').trim();
  const day = cairoDay(formData.get('planDate'));
  const lessonId = String(formData.get('lessonId') || '') || null;
  const durationMinutes = Math.max(5, Math.min(240, Number(formData.get('durationMinutes') || 30) || 30));

  if (!title) redirect('/planner?err=' + encodeURIComponent('اكتب اسم المهمة'));
  if (!day) redirect('/planner?err=' + encodeURIComponent('اختار اليوم'));

  await prisma.studyPlanItem.create({ data: { userId: user.id, title, lessonId, planDate: day, durationMinutes } });
  revalidatePath('/planner');
  redirect('/planner?ok=' + encodeURIComponent('اتضاف للمخطط'));
}

export async function planToggle(formData) {
  const user = await requireVerified('/planner');
  const id = String(formData.get('id') || '');
  if (!id) redirect('/planner');

  const item = await prisma.studyPlanItem.findFirst({ where: { id, userId: user.id }, select: { id: true, doneAt: true } });
  if (!item) redirect('/planner?err=' + encodeURIComponent('البند مش موجود'));

  await prisma.studyPlanItem.update({ where: { id: item.id }, data: { doneAt: item.doneAt ? null : new Date() } });
  revalidatePath('/planner');
  redirect('/planner?ok=' + encodeURIComponent(item.doneAt ? 'رجع مش مكتمل' : 'اتعلّم كمكتمل'));
}

export async function planDelete(formData) {
  const user = await requireVerified('/planner');
  const id = String(formData.get('id') || '');
  if (!id) redirect('/planner');
  await prisma.studyPlanItem.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/planner');
  redirect('/planner?ok=' + encodeURIComponent('اتشال من المخطط'));
}
