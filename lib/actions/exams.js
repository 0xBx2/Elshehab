'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { courseAccess } from '@/lib/access';
import { emailGate } from '@/lib/verify-gate';

/** بيبدأ محاولة جديدة، أو بيرجع لمحاولة مفتوحة موجودة. */
export async function startAttempt(formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const blocked = await emailGate(user);
  if (blocked) redirect(`/dashboard?verify=1`);

  const examId = String(formData.get('examId') || '');
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam || !exam.isPublished) redirect('/courses');

  const access = await courseAccess(user, exam.courseId);
  if (!access.allowed) redirect(`/courses/${exam.courseId}`);

  // محاولة لسه مفتوحة؟ نكمّلها بدل ما نبدأ واحدة جديدة
  const open = await prisma.attempt.findFirst({
    where: { examId, userId: user.id, status: 'open' },
    orderBy: { startedAt: 'desc' },
  });

  if (open) {
    const endsAt = open.startedAt.getTime() + exam.durationMinutes * 60 * 1000;
    if (Date.now() < endsAt + 60 * 1000) {
      redirect(`/exams/${examId}/take?attempt=${open.id}`);
    }
    // وقتها خلص: بنسجّلها كمحاولة منتهية بدرجة صفر
    await prisma.attempt.update({
      where: { id: open.id },
      data: { status: 'submitted', submittedAt: new Date(), score: 0, answers: '{}' },
    });
  }

  const submitted = await prisma.attempt.count({
    where: { examId, userId: user.id, status: 'submitted' },
  });

  if (submitted >= exam.maxAttempts) {
    redirect(`/exams/${examId}?limit=1`);
  }

  const attempt = await prisma.attempt.create({
    data: { examId, userId: user.id, status: 'open', total: 0 },
  });

  redirect(`/exams/${examId}/take?attempt=${attempt.id}`);
}

/** تسليم الامتحان وحساب الدرجة. */
export async function submitAttempt(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const attemptId = String(formData.get('attemptId') || '');

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { exam: { include: { questions: { orderBy: { sortOrder: 'asc' } } } } },
  });

  if (!attempt || attempt.userId !== user.id) return { error: 'المحاولة مش موجودة.' };
  if (attempt.status !== 'open') redirect(`/exams/${attempt.examId}/result/${attempt.id}`);

  const questions = attempt.exam.questions;
  if (!questions.length) return { error: 'الامتحان ده مفيهوش أسئلة.' };

  const answers = {};
  let earned = 0;
  let totalPoints = 0;

  for (const question of questions) {
    totalPoints += question.points;
    const raw = formData.get(`q_${question.id}`);
    const picked = raw === null ? -1 : Number(raw);
    answers[question.id] = Number.isFinite(picked) ? picked : -1;
    if (picked === question.correctIndex) earned += question.points;
  }

  const percent = totalPoints ? Math.round((earned / totalPoints) * 100) : 0;

  await prisma.attempt.update({
    where: { id: attempt.id },
    data: {
      answers: JSON.stringify(answers),
      score: percent,
      total: totalPoints,
      status: 'submitted',
      submittedAt: new Date(),
    },
  });

  redirect(`/exams/${attempt.examId}/result/${attempt.id}`);
}

/** إضافة أسئلة من بنك الأسئلة لامتحان موجود (للأدمن بس). */
export async function addBankQuestions(formData) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') redirect('/dashboard');

  const examId = String(formData.get('examId') || '');
  const ids = formData.getAll('bankIds').map(String).filter(Boolean);
  if (!examId || !ids.length) redirect('/admin/question-bank?err=' + encodeURIComponent('اختار امتحان وسؤال واحد على الأقل'));

  const exam = await prisma.exam.findUnique({ where: { id: examId }, select: { id: true } });
  if (!exam) redirect('/admin/question-bank?err=' + encodeURIComponent('الامتحان مش موجود'));

  const { QUESTION_BANK } = await import('@/lib/lab/question-bank');
  const chosen = QUESTION_BANK.filter((question) => ids.includes(question.id));
  if (!chosen.length) redirect('/admin/question-bank?err=' + encodeURIComponent('مفيش أسئلة مطابقة'));

  const last = await prisma.question.findFirst({
    where: { examId },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  });

  let order = (last?.sortOrder ?? -1) + 1;
  for (const question of chosen) {
    await prisma.question.create({
      data: {
        examId,
        topic: question.topic || null,
        text: question.text,
        options: JSON.stringify(question.options),
        correctIndex: question.correctIndex,
        points: question.points || 1,
        explanation: question.explanation || null,
        sortOrder: order,
      },
    });
    order += 1;
  }

  redirect(`/admin/exams/${examId}?ok=${encodeURIComponent(`اتضاف ${chosen.length} سؤال للامتحان`)}`);
}
