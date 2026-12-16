import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, gradeLabel, money, num } from '@/lib/format';
import { ArrowLeft, BookOpen, Clipboard, Plus, Ticket, Users } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminHomePage() {
  const [students, courses, lessons, exams, submissions, redemptions, recentStudents, recentCodes] =
    await Promise.all([
      prisma.user.count({ where: { role: 'student' } }),
      prisma.course.count(),
      prisma.lesson.count(),
      prisma.exam.count(),
      prisma.attempt.count({ where: { status: 'submitted' } }),
      prisma.redemption.count(),
      prisma.user.findMany({ where: { role: 'student' }, orderBy: { createdAt: 'desc' }, take: 6 }),
      prisma.code.findMany({ orderBy: { createdAt: 'desc' }, take: 6, include: { course: { select: { title: true } } } }),
    ]);

  const courseRows = await prisma.course.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: { _count: { select: { lessons: true, exams: true, enrollments: true } } },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>نظرة عامة</h1>
          <p>كل حاجة في المنصة من مكان واحد.</p>
        </div>
        <div className="row">
          <a className="btn btn-ghost btn-sm" href="/admin/codes">
            <Ticket width={16} height={16} />
            توليد كود
          </a>
          <a className="btn btn-primary btn-sm" href="/admin/courses">
            <Plus width={16} height={16} />
            كورس جديد
          </a>
        </div>
      </div>

      <div className="stat-cards">
        <div className="stat-card">
          <div className="k">الطلاب</div>
          <div className="v">{num(students)}</div>
          <div className="d">حساب مسجل</div>
        </div>
        <div className="stat-card">
          <div className="k">الكورسات</div>
          <div className="v">{num(courses)}</div>
          <div className="d">{num(lessons)} درس</div>
        </div>
        <div className="stat-card">
          <div className="k">الامتحانات</div>
          <div className="v">{num(exams)}</div>
          <div className="d">{num(submissions)} محاولة مسلّمة</div>
        </div>
        <div className="stat-card">
          <div className="k">أكواد اتفعّلت</div>
          <div className="v">{num(redemptions)}</div>
          <div className="d">من إجمالي الأكواد المولّدة</div>
        </div>
      </div>

      <div className="admin-split">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h2>الكورسات</h2>
              <a className="link-arrow" href="/admin/courses">
                إدارة
                <ArrowLeft width={14} height={14} />
              </a>
            </div>
            <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>الكورس</th>
                    <th>الصف</th>
                    <th>دروس</th>
                    <th>طلاب</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {courseRows.length ? (
                    courseRows.map((course) => (
                      <tr key={course.id}>
                        <td>
                          <a href={`/admin/courses/${course.id}`} style={{ fontWeight: 600 }}>
                            {course.title}
                          </a>
                        </td>
                        <td className="small">{course.grade ? gradeLabel(course.grade) : '—'}</td>
                        <td className="num">{course._count.lessons}</td>
                        <td className="num">{course._count.enrollments}</td>
                        <td>
                          <span className={`chip ${course.isPublished ? 'chip-teal' : ''}`}>
                            {course.isPublished ? 'منشور' : 'مسودّة'}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="small muted">
                        مفيش كورسات لسه. ابدأ بإنشاء كورس.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-head">
              <h2>أحدث الطلاب</h2>
              <a className="link-arrow" href="/admin/students">
                الكل
                <ArrowLeft width={14} height={14} />
              </a>
            </div>
            <div className="panel-body">
              {recentStudents.length ? (
                recentStudents.map((student) => (
                  <div className="result-row" key={student.id}>
                    <span className="name">
                      <b>{student.name}</b>
                      <span className="mono">{student.phone}</span>
                    </span>
                    <span className="small muted">{student.grade ? gradeLabel(student.grade) : '—'}</span>
                    <span className="small muted">{fmtDate(student.createdAt)}</span>
                  </div>
                ))
              ) : (
                <p className="small muted">مفيش طلاب مسجلين لسه.</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head">
              <h2>آخر الأكواد</h2>
              <a className="link-arrow" href="/admin/codes">
                الكل
                <ArrowLeft width={14} height={14} />
              </a>
            </div>
            <div className="panel-body">
              {recentCodes.length ? (
                recentCodes.map((code) => (
                  <div className="result-row" key={code.id}>
                    <span className="name">
                      <b className="mono">{code.code}</b>
                      <span>{code.course.title}</span>
                    </span>
                    <span className={`chip ${code.uses >= code.maxUses ? 'chip-danger' : 'chip-teal'}`}>
                      {code.uses}/{code.maxUses}
                    </span>
                  </div>
                ))
              ) : (
                <p className="small muted">مفيش أكواد لسه.</p>
              )}
            </div>
          </div>

          <div className="card card-pad" style={{ marginTop: 18 }}>
            <div className="mono small muted" style={{ marginBottom: 10 }}>
              اختصارات
            </div>
            <div className="stack-8">
              <a className="side-link" style={{ color: 'var(--ink-2)' }} href="/admin/courses">
                <BookOpen width={16} height={16} /> إضافة درس أو مذكرة
              </a>
              <a className="side-link" style={{ color: 'var(--ink-2)' }} href="/admin/exams">
                <Clipboard width={16} height={16} /> بناء امتحان جديد
              </a>
              <a className="side-link" style={{ color: 'var(--ink-2)' }} href="/admin/students">
                <Users width={16} height={16} /> فتح كورس لطالب
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
