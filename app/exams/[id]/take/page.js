import { notFound, redirect } from 'next/navigation';
import { requireVerified } from '@/lib/auth';
import { prisma } from '@/lib/db';
import ExamRunner from '@/components/ExamRunner';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'الامتحان' };

/** ترتيب ثابت لكل محاولة، عشان الريفريش ما يلخبطش ترتيب الأسئلة. */
function seededShuffle(items, seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export default async function TakeExamPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const attemptId = String(query?.attempt || '');

  const user = await requireVerified(`/exams/${id}`);
  if (!attemptId) redirect(`/exams/${id}`);

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: {
        include: { questions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      },
    },
  });

  if (!attempt || attempt.examId !== id || attempt.userId !== user.id) notFound();
  if (attempt.status !== 'open') redirect(`/exams/${id}/result/${attempt.id}`);

  const endsAt = attempt.startedAt.getTime() + attempt.exam.durationMinutes * 60 * 1000;

  if (Date.now() > endsAt + 60 * 1000) {
    // الوقت خلص وهو مفتوح: بنقفل المحاولة بدرجة صفر
    await prisma.attempt.update({
      where: { id: attempt.id },
      data: { status: 'submitted', submittedAt: new Date(), score: 0, answers: '{}' },
    });
    redirect(`/exams/${id}/result/${attempt.id}`);
  }

  const ordered = attempt.exam.shuffleQuestions
    ? seededShuffle(attempt.exam.questions, attempt.id)
    : attempt.exam.questions;

  const questions = ordered.map((question) => {
    let options = [];
    try {
      options = JSON.parse(question.options);
    } catch {
      options = [];
    }
    return {
      id: question.id,
      text: question.text,
      points: question.points,
      options: Array.isArray(options) ? options : [],
    };
  });

  return (
    <div className="exam-shell">
      <h1 style={{ fontSize: 22, marginBottom: 6 }}>{attempt.exam.title}</h1>
      <p className="small muted" style={{ marginBottom: 20 }}>
        {attempt.exam.courseId ? 'الدرس مفتوح في حسابك — بالتوفيق.' : ''} جاوب كل الأسئلة وبعدها سلّم.
      </p>

      <ExamRunner attemptId={attempt.id} questions={questions} endsAt={endsAt} />
    </div>
  );
}
