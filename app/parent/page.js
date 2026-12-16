import { requireParent } from '@/lib/auth';
import { EmptyParentArt } from '@/components/chem/Illustrations';
import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, gradeLabel, num } from '@/lib/format';
import { unlinkChildAction } from '@/lib/actions/parent';
import { LinkChildForm } from '@/components/auth/ParentForms';
import { WEEK_MS, lastActivityOf, loadStudentTimeline, summarizeWeek } from '@/lib/reports';
import { Clipboard, Shield, Unlink } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'متابعة الأبناء',
  robots: { index: false, follow: false },
};

export default async function ParentPage() {
  const parent = await requireParent();

  // كل الاستعلامات متقيّدة بحساب ولي الأمر نفسه — مفيش أي طريقة تشوف طالب مش مربوط بيه
  const links = await prisma.parentLink.findMany({
    where: { parentId: parent.id },
    orderBy: { createdAt: 'asc' },
    include: {
      student: {
        include: {
          enrollments: { include: { course: { select: { id: true, title: true, grade: true } } } },
          progress: { select: { courseId: true } },
          attempts: {
            where: { status: 'submitted' },
            orderBy: { submittedAt: 'desc' },
            take: 8,
            include: { exam: { select: { title: true, passScore: true } } },
          },
        },
      },
    },
  });

  const since = new Date(Date.now() - WEEK_MS);
  const students = [];
  for (const link of links) {
    const doneByCourse = new Map();
    for (const row of link.student.progress) {
      doneByCourse.set(row.courseId, (doneByCourse.get(row.courseId) || 0) + 1);
    }

    const timeline = await loadStudentTimeline(link.student.id, since);
    students.push({
      link,
      student: link.student,
      courses: link.student.enrollments.map((enrollment) => ({
        id: enrollment.course.id,
        title: enrollment.course.title,
        done: doneByCourse.get(enrollment.courseId) || 0,
      })),
      attempts: link.student.attempts,
      activity: summarizeWeek({
        views: timeline.views,
        completions: timeline.completions,
        attempts: timeline.attempts,
        submissions: timeline.submissions,
        lastActive: lastActivityOf(timeline),
      }),
    });
  }

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">حساب ولي أمر</span>
          <h1>أهلاً {parent.name.split(' ')[0]}</h1>
          <p>
            {students.length
              ? `متابع ${num(students.length)} طالب. بتشوف بس بيانات الطلاب المربوطين بحسابك.`
              : 'لسه مفيش طالب مربوط بحسابك. اربط ابنك بالكود اللي في حسابه.'}
          </p>
        </div>
      </div>

      <section className="section-tight">
        <div className="wrap dash-grid">
          <div>
            {students.map((row) => (
              <div className="panel" key={row.link.id} style={{ marginBottom: 20 }}>
                <div className="panel-head">
                  <div>
                    <h2>{row.student.name}</h2>
                    <span className="mono small muted">
                      {row.student.grade ? gradeLabel(row.student.grade) : 'بدون صف'} · اتضاف{' '}
                      {fmtDate(row.link.createdAt)}
                    </span>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <a className="btn btn-quiet" href="/parent/reports">تقرير الأسبوع</a>
                    <form action={unlinkChildAction}>
                      <input type="hidden" name="studentId" value={row.student.id} />
                      <button className="btn btn-quiet" type="submit">
                        <Unlink width={14} height={14} />
                        إلغاء الربط
                      </button>
                    </form>
                  </div>
                </div>

                <div className="panel-body">
                  {row.activity.active ? null : (
                    <p className="form-err" style={{ marginBottom: 12 }}>
                      مفيش نشاط على حساب الطالب في آخر 7 أيام — {row.activity.lastSeen}. الأحسن تطمن عليه
                      وتسأله لو محتاج مساعدة.
                    </p>
                  )}

                  <h3 style={{ fontSize: 14, marginBottom: 10 }}>الدروس المفتوحة</h3>
                  {row.courses.length ? (
                    row.courses.map((course) => (
                      <div className="result-row" key={course.id}>
                        <span className="name">
                          <b>{course.title}</b>
                          <span>{num(course.done)} حصة مكتمل</span>
                        </span>
                        <span className="chip">{course.done ? 'بيتابع' : 'لسه مبدأش'}</span>
                      </div>
                    ))
                  ) : (
                    <p className="small muted">مفيش دروس مفتوحة على حساب الطالب.</p>
                  )}

                  <h3 style={{ fontSize: 14, margin: '18px 0 10px' }}>نتايج الامتحانات</h3>
                  {row.attempts.length ? (
                    row.attempts.map((attempt) => (
                      <div className="result-row" key={attempt.id}>
                        <span className="name">
                          <b>{attempt.exam.title}</b>
                          <span>{fmtDateTime(attempt.submittedAt)}</span>
                        </span>
                        <span className={`score-pill ${attempt.score >= attempt.exam.passScore ? 'pass' : 'fail'}`}>
                          {attempt.score}%
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="small muted">لسه مفيش امتحانات مسلّمة.</p>
                  )}
                </div>
              </div>
            ))}

            {!students.length ? (
              <div className="panel">
                <div className="panel-body">
                  <div className="empty">
                    <EmptyParentArt />
                    <p>لسه مفيش طالب مربوط. استخدم الفورم اللي جنب.</p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <aside>
            <div className="panel">
              <div className="panel-head">
                <h2>ربط طالب تاني</h2>
                <span className="mono">ربط</span>
              </div>
              <div className="panel-body">
                <LinkChildForm />
              </div>
            </div>

            <div className="card card-pad" style={{ marginTop: 18 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <Shield width={18} height={18} style={{ color: 'var(--ok)', flex: 'none', marginTop: 3 }} />
                <p className="small muted" style={{ lineHeight: 1.9 }}>
                  الربط بيحصل بكود موجود في حساب ابنك بس. رقم الموبايل لوحده مش كفاية، ومحدش يقدر يشوف
                  بيانات طالب مش مربوط بيه.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
