import { prisma } from '@/lib/db';
import { addBankQuestions } from '@/lib/actions/exams';
import { QUESTION_BANK, QUESTION_TOPICS } from '@/lib/lab/question-bank';
import { num } from '@/lib/format';
import FormulaText from '@/components/lab/FormulaText';

export const dynamic = 'force-dynamic';

export default async function QuestionBankPage({ searchParams }) {
  const params = await searchParams;
  const topic = String(params?.topic || 'all');
  const query = String(params?.q || '').trim();

  const exams = await prisma.exam.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, title: true, course: { select: { title: true } }, _count: { select: { questions: true } } },
  });

  const questions = QUESTION_BANK.filter((question) => {
    if (topic !== 'all' && question.topic !== topic) return false;
    if (!query) return true;
    return question.text.includes(query) || question.options.some((option) => option.includes(query));
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>بنك الأسئلة</h1>
          <p>أسئلة جاهزة من المنهج — اختار اللي يعجبك وضيفه لأي امتحان بضغطة.</p>
        </div>
      </div>

      <div className="rx-types" style={{ marginBottom: 14 }}>
        <a className={`chip${topic === 'all' ? ' is-on' : ''}`} href="/admin/question-bank">
          كل المواضيع
        </a>
        {Object.entries(QUESTION_TOPICS).map(([key, label]) => (
          <a className={`chip${topic === key ? ' is-on' : ''}`} key={key} href={`/admin/question-bank?topic=${key}`}>
            {label}
          </a>
        ))}
      </div>

      <form method="get" className="lab-search" style={{ marginBottom: 16 }}>
        <input className="input" type="search" name="q" defaultValue={query} placeholder="دوّر في نص السؤال أو الاختيارات" />
        {topic !== 'all' ? <input type="hidden" name="topic" value={topic} /> : null}
        <button className="btn btn-ghost" type="submit">دوّر</button>
      </form>

      {exams.length ? (
        <form action={addBankQuestions}>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="field" style={{ flex: '1 1 280px' }}>
                <span className="label">ضيف المختار لامتحان</span>
                <select className="input" name="examId" required defaultValue="">
                  <option value="" disabled>اختار الامتحان</option>
                  {exams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.title} — {exam.course?.title} ({exam._count.questions} سؤال)
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn-primary" type="submit">ضيف المختار</button>
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>
              {num(questions.length)} سؤال معروض من {num(QUESTION_BANK.length)}. الأسئلة بتتضاف في آخر الامتحان بترتيبها.
            </p>
          </div>

          <div className="bank-list">
            {questions.map((question) => (
              <label className="bank-card" key={question.id}>
                <input type="checkbox" name="bankIds" value={question.id} />
                <span className="bank-body">
                  <b><FormulaText text={question.text} /></b>
                  <span className="bank-opts">
                    {question.options.map((option, index) => (
                      <span key={index} className={index === question.correctIndex ? 'is-correct' : ''}>
                        <FormulaText text={option} />
                      </span>
                    ))}
                  </span>
                  <span className="bank-meta">
                    <span className="chip chip-teal">{QUESTION_TOPICS[question.topic]}</span>
                    <span className="small muted"><FormulaText text={question.explanation} /></span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </form>
      ) : (
        <p className="small muted">مفيش امتحانات لسه — اعمل امتحان الأول من صفحة الامتحانات.</p>
      )}
    </>
  );
}
