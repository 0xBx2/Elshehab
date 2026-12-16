import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime, fmtMinutes, num } from '@/lib/format';
import { ArrowLeft, Check, Clipboard, Clock, Target } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'نتيجة الامتحان' };

const KEYS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

export default async function ResultPage({ params }) {
  const { id, attemptId } = await params;
  const user = await requireUser(`/exams/${id}/result/${attemptId}`);

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: {
        include: {
          course: { select: { id: true, title: true } },
          questions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          _count: { select: { attempts: true } },
        },
      },
    },
  });

  if (!attempt || attempt.examId !== id || attempt.userId !== user.id) notFound();

  const exam = attempt.exam;
  const passed = attempt.score >= exam.passScore;

  let answers = {};
  try {
    answers = JSON.parse(attempt.answers || '{}');
  } catch {
    answers = {};
  }

  const questions = exam.questions.map((question) => {
    let options = [];
    try {
      options = JSON.parse(question.options);
    } catch {
      options = [];
    }
    const picked = Number.isFinite(answers[question.id]) ? answers[question.id] : -1;
    return {
      ...question,
      options: Array.isArray(options) ? options : [],
      picked,
      correct: picked === question.correctIndex,
    };
  });

  const correctCount = questions.filter((question) => question.correct).length;
  const spent = attempt.submittedAt
    ? Math.max(1, Math.round((attempt.submittedAt.getTime() - attempt.startedAt.getTime()) / 60000))
    : 0;

  const attemptsUsed = await prisma.attempt.count({
    where: { examId: exam.id, userId: user.id, status: 'submitted' },
  });
  const left = Math.max(0, exam.maxAttempts - attemptsUsed);

  return (
    <div className="exam-shell">
      <div className="breadcrumb small muted" style={{ marginBottom: 14 }}>
        <a href={`/courses/${exam.course.id}`}>{exam.course.title}</a> / نتيجة الامتحان
      </div>

      <div className="score-hero">
        <div className={`score-ring ${passed ? 'pass' : 'fail'}`} style={{ '--p': attempt.score }}>
          <div className="score-ring-inner">
            <b>{attempt.score}%</b>
            <span>{passed ? 'ناجح' : 'محتاج مراجعة'}</span>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ fontSize: 22, marginBottom: 4 }}>{exam.title}</h1>
          <p className="small muted" style={{ marginBottom: 14 }}>
            {fmtDateTime(attempt.submittedAt)} · درجة النجاح {exam.passScore}%
          </p>

          <div className="row" style={{ gap: 10 }}>
            <span className={`chip ${passed ? 'chip-teal' : 'chip-danger'}`}>
              <Check /> {correctCount} إجابة صح من {num(questions.length)}
            </span>
            <span className="chip">
              <Clock /> {fmtMinutes(spent)}
            </span>
            <span className="chip">
              <Target /> محاولة {attemptsUsed} من {exam.maxAttempts}
            </span>
          </div>
        </div>

        <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          {left > 0 ? (
            <a className="btn btn-primary" href={`/exams/${exam.id}`}>
              <Clipboard width={16} height={16} />
              محاولة تانية ({left})
            </a>
          ) : null}
          <a className="btn btn-ghost" href={`/courses/${exam.course.id}`}>
            <ArrowLeft width={16} height={16} />
            رجوع للكورس
          </a>
        </div>
      </div>

      <div style={{ marginTop: 30 }}>
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>مراجعة الإجابات</h2>

        {questions.map((question, index) => (
          <div className="q-block" key={question.id}>
            <div className="q-head">
              <span className="q-num">سؤال {String(index + 1).padStart(2, '0')}</span>
              <span className={`chip ${question.correct ? 'chip-teal' : 'chip-danger'}`} style={{ marginInlineStart: 'auto' }}>
                {question.correct ? 'صح' : 'غلط'}
              </span>
            </div>
            <div className="q-text">{question.text}</div>

            <div className="opts">
              {question.options.map((option, optionIndex) => {
                const isCorrect = optionIndex === question.correctIndex;
                const isPicked = optionIndex === question.picked;
                const className = [
                  'opt',
                  isCorrect ? 'is-correct' : '',
                  isPicked && !isCorrect ? 'is-wrong' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div className={className} key={`${question.id}-${optionIndex}`}>
                    <span className="opt-key">{KEYS[optionIndex] || optionIndex + 1}</span>
                    <span>{option}</span>
                    {isPicked ? <span className="chip" style={{ marginInlineStart: 'auto' }}>إجابتك</span> : null}
                  </div>
                );
              })}
            </div>

            {question.explanation ? (
              <div className="explain">
                <strong>ليه؟</strong> {question.explanation}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
