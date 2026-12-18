import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import DateTimeField from '@/components/admin/DateTimeField';
import { assignmentCreate, assignmentDelete, assignmentToggle, submissionGrade } from '@/lib/actions/homework';

export const metadata = { title: 'الواجبات — لوحة الإدارة' };

function when(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(date);
}

export default async function AdminHomeworkPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;

  const [assignments, courses] = await Promise.all([
    prisma.assignment.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true } },
        lesson: { select: { id: true, title: true } },
        submissions: { include: { user: { select: { id: true, name: true, phone: true } } }, orderBy: { submittedAt: 'desc' } },
      },
    }),
    prisma.course.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, title: true, lessons: { select: { id: true, title: true }, orderBy: { sortOrder: 'asc' } } } }),
  ]);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الواجبات</h1>
          <p>كل واجب تابع لكورس أو حصة. الطالب بيسلّم من صفحة «واجباتي» والأستاذ بيصحح من هنا.</p>
        </div>
      </div>
      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><h2>واجب جديد</h2></div>
        <div className="panel-body">
        <form action={assignmentCreate} className="hw-create">
          <label>
            الكورس
            <select name="courseId" required defaultValue="">
              <option value="" disabled>اختار الكورس</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>{course.title}</option>
              ))}
            </select>
          </label>
          <label>
            الحصة (اختياري)
            <select name="lessonId" defaultValue="">
              <option value="">بدون حصة</option>
              {courses.flatMap((course) => course.lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>{course.title} — {lesson.title}</option>
              )))}
            </select>
          </label>
          <label>
            عنوان الواجب
            <input name="title" required maxLength={120} />
          </label>
          <label>
            الدرجة من
            <input name="maxScore" type="number" min="1" max="100" defaultValue="10" />
          </label>
          <DateTimeField name="dueAt" label="آخر ميعاد للتسليم" />
          <DateTimeField name="publishAt" label="نشر مجدول (اختياري)" />
          <label className="span-2">
            المطلوب
            <textarea name="description" rows={3} maxLength={2000} />
          </label>
          <button className="btn btn-primary" type="submit">أضف الواجب</button>
        </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>الواجبات ({assignments.length})</h2></div>
        <div className="panel-body">
        {!assignments.length ? <p className="muted">مفيش واجبات لسه.</p> : null}
        {assignments.map((assignment) => {
          const graded = assignment.submissions.filter((row) => row.gradedAt).length;
          return (
            <details className="hw-admin" key={assignment.id}>
              <summary>
                <b>{assignment.title}</b>
                <span className="muted">
                  {assignment.course.title}
                  {assignment.lesson ? ` — ${assignment.lesson.title}` : ''} · التسليم {when(assignment.dueAt)} ·
                  تسليمات {assignment.submissions.length} (مصحح {graded}) · من {assignment.maxScore}
                  {assignment.isPublished ? '' : ' · مخفي'}
                </span>
              </summary>

              <div className="hw-actions">
                <form action={assignmentToggle}>
                  <input type="hidden" name="id" value={assignment.id} />
                  <button className="btn btn-ghost" type="submit">{assignment.isPublished ? 'اخفي الواجب' : 'انشر الواجب'}</button>
                </form>
                <form action={assignmentDelete}>
                  <input type="hidden" name="id" value={assignment.id} />
                  <button className="btn btn-ghost" type="submit">احذف الواجب</button>
                </form>
              </div>

              {assignment.description ? <p className="hw-desc">{assignment.description}</p> : null}

              {!assignment.submissions.length ? <p className="muted">مفيش تسليمات لسه.</p> : null}
              {assignment.submissions.map((submission) => (
                <div className="hw-sub" key={submission.id}>
                  <div className="hw-sub-head">
                    <b>{submission.user.name}</b>
                    <span className="muted">{submission.user.phone} · سلّم {when(submission.submittedAt)}</span>
                    {submission.gradedAt ? <span className="hw-score">{submission.score} / {assignment.maxScore}</span> : <span className="hw-pending">مستني تصحيح</span>}
                  </div>
                  <p className="hw-answer">{submission.text}</p>
                  <form action={submissionGrade} className="hw-grade">
                    <input type="hidden" name="id" value={submission.id} />
                    <input name="score" type="number" min="0" max={assignment.maxScore} defaultValue={submission.score ?? ''} placeholder="الدرجة" />
                    <input name="feedback" defaultValue={submission.feedback ?? ''} placeholder="ملاحظة للطالب" maxLength={500} />
                    <button className="btn btn-primary" type="submit">احفظ</button>
                  </form>
                </div>
              ))}
            </details>
          );
        })}
        </div>
      </section>
    </>
  );
}
