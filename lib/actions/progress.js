'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { lessonAccess } from '@/lib/access';
import { safeInternalPath } from '@/lib/url';

/** تعليم الحصة كإنه اتشاف. */
export async function markLessonComplete(formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const lessonId = String(formData.get('lessonId') || '');
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { course: { select: { id: true, title: true } } },
  });
  if (!lesson) return;

  const access = await lessonAccess(user, lesson);
  if (!access.allowed) return;

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    update: {},
    create: { userId: user.id, lessonId, courseId: lesson.courseId },
  });

  revalidatePath(`/courses/${lesson.courseId}`);
  revalidatePath(`/courses/${lesson.courseId}/lessons/${lessonId}`);
  revalidatePath('/dashboard');

  const next = safeInternalPath(formData.get('next'), '');
  if (next) redirect(next);
}
