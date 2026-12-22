'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { lessonAccess } from '@/lib/access';
import { safeInternalPath } from '@/lib/url';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import { audit } from '@/lib/audit';

/** فصل جديد جوه فيديو الحصة. */
export async function chapterCreate(formData) {
  await requireAdmin();
  const lessonId = String(formData.get('lessonId') || '');
  const title = String(formData.get('title') || '').trim();
  const startSeconds = Math.max(0, Number(formData.get('startSeconds') || 0) || 0);
  const back = `/admin/courses/${formData.get('courseId')}/lessons/${lessonId}`;
  if (!lessonId || !title) redirect(`${back}?err=` + encodeURIComponent('عنوان الفصل مطلوب'));

  await prisma.lessonChapter.create({ data: { lessonId, title, startSeconds, sortOrder: Math.round(startSeconds) } });
  revalidatePath(back);
  redirect(`${back}?ok=` + encodeURIComponent('الفصل اتضاف'));
}

export async function chapterDelete(formData) {
  await requireAdmin();
  const id = String(formData.get('id') || '');
  const back = safeInternalPath(formData.get('back'), '/admin/courses');
  if (!id) redirect(back);
  await prisma.lessonChapter.deleteMany({ where: { id } });
  revalidatePath(back);
  redirect(`${back}?ok=` + encodeURIComponent('الفصل اتشال'));
}

/** سؤال داخل الفيديو عند ثانية معيّنة. */
export async function lessonQuestionCreate(formData) {
  await requireAdmin();
  const lessonId = String(formData.get('lessonId') || '');
  const back = `/admin/courses/${formData.get('courseId')}/lessons/${lessonId}`;
  const text = String(formData.get('text') || '').trim();
  const atSeconds = Math.max(0, Number(formData.get('atSeconds') || 0) || 0);
  const options = [1, 2, 3, 4].map((n) => String(formData.get(`opt${n}`) || '').trim()).filter(Boolean);
  const correctIndex = Number(formData.get('correctIndex') || 0);

  if (!lessonId || !text) redirect(`${back}?err=` + encodeURIComponent('نص السؤال مطلوب'));
  if (options.length < 2) redirect(`${back}?err=` + encodeURIComponent('محتاج اختيارين على الأقل'));
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    redirect(`${back}?err=` + encodeURIComponent('اختار الإجابة الصح'));
  }

  await prisma.lessonQuestion.create({
    data: {
      lessonId,
      atSeconds,
      text,
      options: JSON.stringify(options),
      correctIndex,
      explanation: String(formData.get('explanation') || '').trim() || null,
      sortOrder: Math.round(atSeconds),
    },
  });
  revalidatePath(back);
  redirect(`${back}?ok=` + encodeURIComponent('السؤال اتضاف'));
}

export async function lessonQuestionDelete(formData) {
  await requireAdmin();
  const id = String(formData.get('id') || '');
  const back = safeInternalPath(formData.get('back'), '/admin/courses');
  if (!id) redirect(back);
  await prisma.lessonQuestion.deleteMany({ where: { id } });
  revalidatePath(back);
  redirect(`${back}?ok=` + encodeURIComponent('السؤال اتشال'));
}

/**
 * إجابة الطالب على سؤال داخل الفيديو.
 * إجابة واحدة لكل سؤال: لو حاول يجاوب تاني بيرجع الإجابة القديمة زي ما هي.
 */
export async function answerLessonQuestion(questionId, pickedIndex) {
  const user = await getCurrentUser();
  if (!user) return { error: 'لازم تدخل الأول' };

  const question = await prisma.lessonQuestion.findUnique({
    where: { id: String(questionId) },
    select: { id: true, correctIndex: true, explanation: true, lessonId: true, isActive: true, options: true },
  });
  if (!question || !question.isActive) return { error: 'السؤال مش متاح' };

  // الإجابة الصحيحة والشرح محتوى مدفوع: لازم يكون له وصول للحصة نفسها
  const access = await lessonAccess(user, question.lessonId);
  if (!access.allowed) return { error: 'الحصة دي مش متاحة على حسابك.' };

  const existing = await prisma.lessonQuestionAnswer.findUnique({
    where: { questionId_userId: { questionId: question.id, userId: user.id } },
  });
  if (existing) {
    return { already: true, correct: existing.isCorrect, correctIndex: question.correctIndex, explanation: question.explanation };
  }

  const picked = Number(pickedIndex);
  if (!Number.isInteger(picked) || picked < 0 || picked >= JSON.parse(question.options).length) {
    return { error: 'اختيار غير صحيح' };
  }

  const isCorrect = picked === question.correctIndex;
  try {
    await prisma.lessonQuestionAnswer.create({
      data: { questionId: question.id, userId: user.id, pickedIndex: picked, isCorrect },
    });
  } catch (error) {
    if (!String(error?.code || '').includes('P2002')) throw error;
  }

  return { correct: isCorrect, correctIndex: question.correctIndex, explanation: question.explanation };
}
