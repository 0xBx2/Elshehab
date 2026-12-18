/**
 * تحليل أداء طالب: أرقامه العامة، دقته في كل موضوع، ومحاولاته وسجله.
 * كل حاجة بتتحسب من بيانات موجودة (Attempt.answers + Question.topic)،
 * مفيش أي تقدير أو خدمة خارجية.
 */

import { prisma } from '@/lib/db';
import { QUESTION_TOPICS } from '@/lib/lab/question-bank';

const WEAK_THRESHOLD = 60; // أقل من كده موضوع ضعيف
const MIN_ASKED = 3; // أقل من ٣ أسئلة مش كفاية للحكم

export async function studentAnalytics(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      phone: true,
      grade: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
      enrollments: { select: { courseId: true, expiresAt: true, course: { select: { title: true } } } },
    },
  });
  if (!user) return null;

  const [attempts, views, wallet, submissions, walletSum] = await Promise.all([
    prisma.attempt.findMany({
      where: { userId, status: 'submitted' },
      orderBy: { submittedAt: 'desc' },
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            course: { select: { title: true } },
            questions: { select: { id: true, topic: true, correctIndex: true } },
          },
        },
      },
    }),
    prisma.lessonView.findMany({
      where: { userId },
      orderBy: { lastAt: 'desc' },
      take: 40,
      include: { lesson: { select: { title: true, course: { select: { title: true } } } } },
    }),
    prisma.walletEntry.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.submission.findMany({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
      take: 20,
      include: { assignment: { select: { title: true } } },
    }),
    prisma.walletEntry.aggregate({ where: { userId }, _sum: { amount: true } }),
  ]);

  // ── دقة كل موضوع
  const topics = new Map();
  for (const attempt of attempts) {
    let answers = {};
    try {
      answers = JSON.parse(attempt.answers || '{}');
    } catch {
      answers = {};
    }
    for (const question of attempt.exam.questions) {
      const key = question.topic || 'unknown';
      const row = topics.get(key) || {
        key,
        label: QUESTION_TOPICS[key] || 'من غير موضوع',
        asked: 0,
        correct: 0,
      };
      row.asked += 1;
      if (Number(answers[question.id]) === question.correctIndex) row.correct += 1;
      topics.set(key, row);
    }
  }

  const topicRows = [...topics.values()]
    .map((row) => ({ ...row, percent: row.asked ? Math.round((row.correct / row.asked) * 100) : 0 }))
    .sort((a, b) => b.asked - a.asked);

  const graded = topicRows.filter((row) => row.asked >= MIN_ASKED);
  const weak = graded.filter((row) => row.percent < WEAK_THRESHOLD).sort((a, b) => a.percent - b.percent);
  const strong = graded.filter((row) => row.percent >= 80).sort((a, b) => b.percent - a.percent);

  // ── أرقام عامة
  const percents = attempts
    .filter((attempt) => attempt.total > 0)
    .map((attempt) => Math.round((attempt.score / attempt.total) * 100));
  const average = percents.length ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length) : null;
  const best = percents.length ? Math.max(...percents) : null;
  const watchMinutes = Math.round(views.reduce((sum, view) => sum + (view.watchSeconds || 0), 0) / 60);
  const finished = views.filter((view) => view.finished).length;

  // ── سجل مختصر: محاولات + مشاهدات + محفظة + تسليمات
  const timeline = [
    ...attempts.slice(0, 12).map((attempt) => ({
      at: attempt.submittedAt,
      kind: 'امتحان',
      text: `${attempt.exam.title} — ${attempt.score}/${attempt.total}`,
      href: `/exams/${attempt.exam.id}/result/${attempt.id}`,
    })),
    ...views.slice(0, 12).map((view) => ({
      at: view.lastAt,
      kind: 'حصة',
      text: `${view.lesson.title} — ${view.finished ? 'خلّصها' : 'لسه'}`,
      href: null,
    })),
    ...submissions.slice(0, 8).map((row) => ({
      at: row.submittedAt,
      kind: 'واجب',
      text: `${row.assignment.title}${row.score === null ? ' — مستني تصحيح' : ` — ${row.score}`}`,
      href: '/homework',
    })),
    ...wallet.slice(0, 8).map((row) => ({
      at: row.createdAt,
      kind: 'محفظة',
      text: `${row.amount > 0 ? '+' : ''}${row.amount} ج${row.reason ? ` — ${row.reason}` : ''}`,
      href: null,
    })),
  ]
    .filter((row) => row.at)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 20);

  return {
    user,
    kpis: {
      attempts: attempts.length,
      average,
      best,
      watchMinutes,
      finishedLessons: finished,
      submissions: submissions.length,
      wallet: walletSum._sum.amount || 0,
    },
    topics: topicRows,
    weak,
    strong,
    attempts,
    timeline,
    hasTopicData: topicRows.some((row) => row.key !== 'unknown'),
  };
}
