import { prisma } from '@/lib/db';
import { liveAssignmentWhere } from '@/lib/publish-window';
import { requireUser } from '@/lib/auth';
import { activeEnrollments } from '@/lib/access';
import { submissionCreate } from '@/lib/actions/homework';

export const metadata = { title: 'واجباتي — أكاديمية الشهاب' };

function when(date) {
  if (!date) return 'من غير ميعاد';
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(date);
}

export default async function HomeworkPage({ searchParams }) {
  const user = await requireUser('/homework');
  const params = await searchParams;

  const enrollments = await activeEnrollments(user.id);
  const courseIds = enrollments.map((row) => row.courseId);

  const assignments = await prisma.assignment.findMany({
    where: { ...liveAssignmentWhere(), courseId: { in: courseIds } },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
    include: {
      course: { select: { title: true } },
      lesson: { select: { id: true, title: true } },
      submissions: { where: { userId: user.id } },
    },
  });

  return (
    <div className="wrap section-tight" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <h1>واجباتي</h1>
      <p className="muted">كل واجب بيوصلك من حصصك المشترك فيها، ودرجته وملاحظة الأستاذ بتظهر هنا بعد التصحيح.</p>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      {!assignments.length ? (
        <div className="empty-state" style={{ marginTop: 18 }}>
          <b>مفيش واجبات مطلوبة منك دلوقتي</b>
          <p>لما الأستاذ ينزّل واجب في حصة من حصصك هيظهر هنا.</p>
        </div>
      ) : null}

      {assignments.map((assignment) => {
        const mine = assignment.submissions[0];
        const late = assignment.dueAt && !mine && assignment.dueAt.getTime() < Date.now();
        return (
          <article className="hw-card" key={assignment.id}>
            <div className="hw-card-head">
              <b>{assignment.title}</b>
              <span className="muted">{assignment.course.title}{assignment.lesson ? ` — ${assignment.lesson.title}` : ''}</span>
            </div>
            <p className="small muted">
              آخر ميعاد: {when(assignment.dueAt)} · الدرجة من {assignment.maxScore}
              {late ? ' · فات الميعاد' : ''}
            </p>
            {assignment.description ? <p>{assignment.description}</p> : null}

            {mine?.gradedAt ? (
              <div className="hw-result">
                <span className="hw-score">{mine.score} / {assignment.maxScore}</span>
                {mine.feedback ? <p>{mine.feedback}</p> : <p className="muted">من غير ملاحظة.</p>}
                <p className="small muted">إجابتك: {mine.text}</p>
              </div>
            ) : (
              <form action={submissionCreate} className="hw-form">
                <input type="hidden" name="assignmentId" value={assignment.id} />
                <textarea name="text" rows={4} maxLength={5000} defaultValue={mine?.text ?? ''} placeholder="اكتب إجابتك هنا" required />
                <div className="hw-form-foot">
                  {mine ? <span className="muted">سلّمت قبل كده — التعديل مسموح لحد التصحيح.</span> : <span className="muted">التسليم بيتبعت للأستاذ على طول.</span>}
                  <button className="btn btn-primary" type="submit">{mine ? 'حدّث التسليم' : 'سلّم'}</button>
                </div>
              </form>
            )}
          </article>
        );
      })}
    </div>
  );
}
