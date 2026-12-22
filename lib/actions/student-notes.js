'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser, requireVerified } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { safeInternalPath } from '@/lib/url';

/** تبديل المفضلة لدرس: بيضيف لو مش موجود، وبيشيل لو موجود. */
export async function toggleBookmark(formData) {
  const user = await requireVerified('/dashboard');
  const limit = rateLimit(`bookmark:${user.id}`, 200, 60 * 60 * 1000);
  if (!limit.ok) redirect('/dashboard?err=' + encodeURIComponent('ضغطت كتير على المفضلة. استنى شوية.'));
  const lessonId = String(formData.get('lessonId') || '');
  const back = safeInternalPath(formData.get('back'), '/dashboard');
  if (!lessonId) redirect(back);

  const existing = await prisma.lessonBookmark.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { id: true },
  });

  if (existing) {
    await prisma.lessonBookmark.delete({ where: { id: existing.id } });
  } else {
    await prisma.lessonBookmark.create({ data: { userId: user.id, lessonId } });
  }

  revalidatePath('/dashboard');
  revalidatePath('/favorites');
  revalidatePath(back.split('?')[0]);
  redirect(`${back}${back.includes('?') ? '&' : '?'}ok=` + encodeURIComponent(existing ? 'اتشالت من المفضلة' : 'اتضافت للمفضلة'));
}

/** حفظ ملاحظة الطالب على الدرس (فاضية = مسح). */
export async function saveLessonNote(formData) {
  const user = await requireVerified('/dashboard');
  const limit = rateLimit(`note:${user.id}`, 120, 60 * 60 * 1000);
  if (!limit.ok) redirect('/dashboard?err=' + encodeURIComponent('حفظت ملاحظات كتير. استنى شوية.'));
  const lessonId = String(formData.get('lessonId') || '');
  const body = String(formData.get('body') || '').trim();
  const back = safeInternalPath(formData.get('back'), '/dashboard');
  if (!lessonId) redirect(back);

  if (!body) {
    await prisma.lessonNote.deleteMany({ where: { userId: user.id, lessonId } });
    revalidatePath(back.split('?')[0]);
    redirect(`${back}${back.includes('?') ? '&' : '?'}ok=` + encodeURIComponent('الملاحظة اتمسحت'));
  }

  if (body.length > 5000) {
    redirect(`${back}${back.includes('?') ? '&' : '?'}err=` + encodeURIComponent('الملاحظة طويلة — الحد 5000 حرف'));
  }

  await prisma.lessonNote.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: { userId: user.id, lessonId, body },
    update: { body },
  });

  revalidatePath(back.split('?')[0]);
  revalidatePath('/favorites');
  redirect(`${back}${back.includes('?') ? '&' : '?'}ok=` + encodeURIComponent('الملاحظة اتحفظت'));
}
