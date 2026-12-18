import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { examDelete, examUpdate, questionCreate, questionDelete, questionUpdate } from '@/lib/actions/admin-content';
import { importExamQuestions } from '@/lib/actions/exams';
import { num } from '@/lib/format';
import { ArrowLeft, Plus, Trash } from '@/components/icons';
import { DIFFICULTIES, QUESTION_TOPICS } from '@/lib/lab/question-bank';

export const dynamic = 'force-dynamic';

const KEYS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

function optionsOf(question) {
  try {
    const parsed = JSON.parse(question.options);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function QuestionForm({ examId, question }) {
  const options = question ? optionsOf(question) : [];
  return (
    <form action={question ? questionUpdate : questionCreate}>
      <input type="hidden" name="examId" value={examId} />
      {question ? <input type="hidden" name="id" value={question.id} /> : null}

      <label className="field">
        <span className="label">نص السؤال</span>
        <textarea className="textarea" name="text" defaultValue={question?.text || ''} required />
      </label>

      <div className="opts-grid">
        {[0, 1, 2, 3].map((index) => (
          <label className="field" key={index}>
            <span className="label">اختيار {KEYS[index]}</span>
            <input className="input" name={`opt${index + 1}`} defaultValue={options[index] || ''} required={index < 2} />
          </label>
        ))}
      </div>

      <div className="form-grid" style={{ marginTop: 12 }}>
        <label className="field">
          <span className="label">الإجابة الصح</span>
          <select className="select" name="correctIndex" defaultValue={String(question?.correctIndex ?? 0)}>
            {[0, 1, 2, 3].map((index) => (
              <option key={index} value={index}>
                اختيار {KEYS[index]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="label">الدرجة</span>
          <input className="input" name="points" type="number" min="1" defaultValue={question?.points ?? 1} dir="ltr" />
        </label>

        <label className="field">
          <span className="label">الصعوبة</span>
          <select className="select" name="difficulty" defaultValue={question?.difficulty || ''}>
            <option value="">بدون</option>
            {Object.entries(DIFFICULTIES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="label">الموضوع</span>
          <select className="select" name="topic" defaultValue={question?.topic || ''}>
            <option value="">بدون</option>
            {Object.entries(QUESTION_TOPICS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>

        <label className="field full">
          <span className="label">شرح الإجابة (اختياري)</span>
          <input className="input" name="explanation" defaultValue={question?.explanation || ''} placeholder="بيظهر للطالب في المراجعة" />
        </label>

        <label className="field">
          <span className="label">الترتيب</span>
          <input className="input" name="sortOrder" type="number" defaultValue={question?.sortOrder ?? 0} dir="ltr" />
        </label>
      </div>

      <div className="form-actions">
        <button className="btn btn-primary btn-sm" type="submit">
          {question ? 'حفظ السؤال' : 'إضافة السؤال'}
        </button>
      </div>
    </form>
  );
}

export default async function AdminExamPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      course: { select: { id: true, title: true } },
      questions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      _count: { select: { attempts: true } },
    },
  });

  if (!exam) notFound();

  const totalPoints = exam.questions.reduce((sum, question) => sum + question.points, 0);

  return (
    <>
      {query?.ok ? <p className="form-ok">{query.ok}</p> : null}
      {query?.err ? <p className="form-err">{query.err}</p> : null}

      <div className="admin-head">
        <div>
          <a className="small muted row" href={`/admin/courses/${exam.course.id}`} style={{ marginBottom: 6 }}>
            <ArrowLeft width={14} height={14} />
            {exam.course.title}
          </a>
          <h1>{exam.title}</h1>
          <p>
            {num(exam.questions.length)} سؤال · {totalPoints} درجة · {exam.durationMinutes} دقيقة ·{' '}
            {num(exam._count.attempts)} محاولة
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <a className="btn btn-quiet btn-sm" href={`/api/admin/exam-results?examId=${exam.id}`}>تصدير النتايج CSV</a>
          <form action={examDelete}>
            <input type="hidden" name="id" value={exam.id} />
            <button className="btn btn-danger btn-sm" type="submit">
              <Trash width={15} height={15} />
              حذف الامتحان
            </button>
          </form>
        </div>
      </div>

      <div className="admin-split">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h2>الأسئلة</h2>
              <span className="mono">{num(exam.questions.length)} أسئلة</span>
            </div>
            <div className="panel-body">
              {exam.questions.length ? (
                exam.questions.map((question, index) => {
                  const options = optionsOf(question);
                  return (
                    <details className="q-editor" key={question.id}>
                      <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14.5 }}>
                        {index + 1}. {question.text.slice(0, 90)}
                        {question.text.length > 90 ? '…' : ''}
                        <span className="chip" style={{ marginInlineStart: 8 }}>
                          {question.points} درجة
                        </span>
                      </summary>

                      <div style={{ marginTop: 12 }}>
                        <div className="small muted" style={{ marginBottom: 10 }}>
                          الإجابة الصح: {KEYS[question.correctIndex] || question.correctIndex} —{' '}
                          {options[question.correctIndex] || '—'}
                        </div>

                        <QuestionForm examId={exam.id} question={question} />

                        <form action={questionDelete} style={{ marginTop: 10 }}>
                          <input type="hidden" name="id" value={question.id} />
                          <input type="hidden" name="examId" value={exam.id} />
                          <button className="btn btn-quiet" type="submit">
                            <Trash width={14} height={14} />
                            حذف السؤال
                          </button>
                        </form>
                      </div>
                    </details>
                  );
                })
              ) : (
                <p className="small muted">مفيش أسئلة لسه. ضيف أول سؤال من الفورم اللي تحت.</p>
              )}
            </div>
          </div>

          <div className="form-card" style={{ marginTop: 18 }}>
            <h2>إضافة سؤال</h2>
            <p>4 اختيارات، وحدد الإجابة الصح.</p>
            <QuestionForm examId={exam.id} />
          </div>

          <div className="form-card" style={{ marginTop: 18 }}>
            <h2>استيراد أسئلة جملة واحدة</h2>
            <p className="small muted">
              كل سطر سؤال، والخانات بينها <code>|</code>:
              <br />
              <span dir="ltr" className="mono">
                نص السؤال | اختيار1 | اختيار2 | اختيار3 | اختيار4 | رقم الصح (1-4) | الموضوع | الصعوبة | الشرح
              </span>
              <br />
              آخر ٣ خانات اختيارية. المواضيع: {Object.keys(QUESTION_TOPICS).join(' · ')} — والصعوبة: easy · medium · hard.
            </p>
            <form action={importExamQuestions}>
              <input type="hidden" name="examId" value={exam.id} />
              <textarea
                className="input mono"
                name="questions"
                rows={6}
                dir="ltr"
                placeholder="رمز الصوديوم؟ | Na | So | Sd | N | 1 | symbols | easy | من الاسم اللاتيني Natrium"
              />
              <div className="form-actions">
                <button className="btn" type="submit">استورد الأسئلة</button>
              </div>
            </form>
          </div>
        </div>

        <div>
          <div className="form-card">
            <h2>إعدادات الامتحان</h2>
            <form action={examUpdate}>
              <input type="hidden" name="id" value={exam.id} />
              <div className="form-grid">
                <label className="field full">
                  <span className="label">اسم الامتحان</span>
                  <input className="input" name="title" defaultValue={exam.title} required />
                </label>

                <label className="field full">
                  <span className="label">وصف</span>
                  <textarea className="textarea" name="description" defaultValue={exam.description || ''} />
                </label>

                <label className="field">
                  <span className="label">المدة (دقايق)</span>
                  <input className="input" name="durationMinutes" type="number" min="1" defaultValue={exam.durationMinutes} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">درجة النجاح ٪</span>
                  <input className="input" name="passScore" type="number" min="1" max="100" defaultValue={exam.passScore} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">عدد المحاولات</span>
                  <input className="input" name="maxAttempts" type="number" min="1" defaultValue={exam.maxAttempts} dir="ltr" />
                </label>

                <label className="check" style={{ marginTop: 26 }}>
                  <input type="checkbox" name="isPublished" defaultChecked={exam.isPublished} />
                  <span>منشور</span>
                </label>

                <label className="check">
                  <input type="checkbox" name="shuffleQuestions" defaultChecked={exam.shuffleQuestions} />
                  <span>ترتيب الأسئلة عشوائي</span>
                </label>

                <label className="field">
                  <span className="label">نشر مجدول (اختياري)</span>
                  <input
                    className="input"
                    type="datetime-local"
                    name="publishAt"
                    dir="ltr"
                    defaultValue={exam.publishAt ? new Date(exam.publishAt).toISOString().slice(0, 16) : ''}
                  />
                  <span className="small muted">
                    لو حددت وقت، الامتحان مش هيظهر للطلاب قبل الوقت ده حتى لو «منشور» متعلّم.
                  </span>
                </label>
              </div>

              <div className="form-actions">
                <button className="btn btn-primary" type="submit">
                  حفظ
                </button>
                <a className="btn btn-quiet" href={`/exams/${exam.id}`} target="_blank" rel="noopener noreferrer">
                  معاينة
                </a>
              </div>
            </form>
          </div>

          <div className="card card-pad" style={{ marginTop: 18 }}>
            <div className="mono small muted" style={{ marginBottom: 8 }}>
              ملاحظة
            </div>
            <p className="small muted" style={{ lineHeight: 1.9 }}>
              الطالب بيشوف الامتحان بس لو مشترك في الدرس. المؤقت بيبدأ أول ما يدوس «ابدأ»، والتسليم بيتم
              أوتوماتيك لما الوقت يخلص.
            </p>
            <a className="btn btn-ghost btn-sm" href="/admin/exams" style={{ marginTop: 12 }}>
              <Plus width={14} height={14} />
              كل الامتحانات
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
