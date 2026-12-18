import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isExamLive } from '@/lib/exam-window';
import { courseAccess } from '@/lib/access';
import { startAttempt } from '@/lib/actions/exams';
import { fmtDateTime, num } from '@/lib/format';
import { Alert, Check, Clipboard, Clock, Play, Target } from '@/components/icons';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const exam = await prisma.exam.findUnique({ where: { id }, select: { title: true } });
  return { title: exam?.title || 'امتحان' };
}

export default async function ExamPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(`/exams/${id}`);

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      course: { select: { id: true, title: true } },
      _count: { select: { questions: true } },
    },
  });

  if (!exam || !isExamLive(exam)) notFound();

  const access = await courseAccess(user, exam.courseId);
  if (!access.allowed) redirect(`/courses/${exam.courseId}`);

  const attempts = await prisma.attempt.findMany({
    where: { examId: id, userId: user.id, status: 'submitted' },
    orderBy: { submittedAt: 'desc' },
  });

  const best = attempts.reduce((max, row) => Math.max(max, row.score), 0);
  const left = Math.max(0, exam.maxAttempts - attempts.length);

  return (
    <div className="exam-shell">
      <div className="breadcrumb small muted" style={{ marginBottom: 14 }}>
        <a href={`/courses/${exam.courseId}`}>{exam.course.title}</a> / امتحان
      </div>

      <div className="card card-pad">
        <span className="eyebrow">امتحان</span>
        <h1 style={{ fontSize: 'clamp(22px, 3vw, 30px)', marginBottom: 10 }}>{exam.title}</h1>
        {exam.description ? <p className="lead">{exam.description}</p> : null}

        {query?.limit ? (
          <div className="alert alert-error row" style={{ marginTop: 18 }}>
            <Alert width={18} height={18} />
            <span>وصلت للحد الأقصى من المحاولات ({exam.maxAttempts}). كلّم الأستاذ لو محتاج محاولة زيادة.</span>
          </div>
        ) : null}

        <div className="exam-intro-grid" style={{ marginTop: 24 }}>
          <div className="facts">
            <div className="fact">
              <span>عدد الأسئلة</span>
              <b>{num(exam._count.questions)} سؤال</b>
            </div>
            <div className="fact">
              <span>وقت الامتحان</span>
              <b>{exam.durationMinutes} دقيقة</b>
            </div>
            <div className="fact">
              <span>درجة النجاح</span>
              <b>{exam.passScore}%</b>
            </div>
            <div className="fact">
              <span>المحاولات</span>
              <b>
                {attempts.length} من {exam.maxAttempts}
              </b>
            </div>
            {attempts.length ? (
              <div className="fact">
                <span>أفضل درجة</span>
                <b style={{ color: best >= exam.passScore ? 'var(--ok)' : 'var(--danger)' }}>{best}%</b>
              </div>
            ) : null}
          </div>

          <div>
            {left > 0 ? (
              <form action={startAttempt}>
                <input type="hidden" name="examId" value={exam.id} />
                <button className="btn btn-primary btn-block" type="submit" disabled={!exam._count.questions}>
                  <Play width={16} height={16} />
                  {attempts.length ? 'محاولة جديدة' : 'ابدأ الامتحان'}
                </button>
              </form>
            ) : (
              <div className="alert alert-info">
                خلصت محاولاتك في الامتحان ده. راجع درجاتك تحت.
              </div>
            )}

            <ul className="side-list" style={{ marginTop: 18 }}>
              <li>
                <Clock /> المؤقت بيبدأ أول ما تدوس ابدأ.
              </li>
              <li>
                <Target /> الإجابة الصح بتظهرلك بعد التسليم.
              </li>
              <li>
                <Check /> تقدر تشوف كل محاولاتك ودرجاتك.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {attempts.length ? (
        <div className="panel" style={{ marginTop: 22 }}>
          <div className="panel-head">
            <h2>محاولاتك</h2>
            <span className="mono">{num(attempts.length)} محاولات</span>
          </div>
          <div className="panel-body">
            {attempts.map((attempt) => (
              <div className="result-row" key={attempt.id}>
                <span className="name">
                  <b>{fmtDateTime(attempt.submittedAt)}</b>
                  <span>{attempt.status === 'submitted' ? 'مسلّم' : 'مفتوح'}</span>
                </span>
                <span className={`score-pill ${attempt.score >= exam.passScore ? 'pass' : 'fail'}`}>
                  {attempt.score}%
                </span>
                <a className="btn btn-quiet" href={`/exams/${exam.id}/result/${attempt.id}`}>
                  مراجعة
                </a>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
