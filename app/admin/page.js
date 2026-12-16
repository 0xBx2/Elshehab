import { prisma } from '@/lib/db';
import { fmtDate, num } from '@/lib/format';
import { Plus, Ticket } from '@/components/icons';
import BarChart from '@/components/admin/BarChart';

export const dynamic = 'force-dynamic';

const DAY = 24 * 60 * 60 * 1000;

/** الفلوس في التقارير: الصفر يظهر ٠ ج.م مش «مجاني». */
function egp(amount) {
  return `${num(Number(amount) || 0)} ج.م`;
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function lastDays(count) {
  const days = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(today.getTime() - i * DAY);
    days.push({ key: dayKey(date), label: fmtDate(date), short: `${date.getDate()}/${date.getMonth() + 1}` });
  }
  return days;
}

/** لوحة التحكم: نظرة الأستاذ على شغله — أرقامه هو، من قاعدة بياناته. */
export default async function AdminHomePage() {
  const since = new Date(Date.now() - 30 * DAY);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [
    students,
    newThisMonth,
    pendingTopups,
    topups,
    purchases,
    courses,
    enrollments,
    attempts,
    views,
    expiring,
    recentStudents,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'student' } }),
    prisma.user.count({ where: { role: 'student', createdAt: { gte: monthStart } } }),
    prisma.topupRequest.count({ where: { status: 'pending' } }),
    prisma.topupRequest.findMany({
      where: { status: 'approved', reviewedAt: { gte: since } },
      select: { amount: true, reviewedAt: true, createdAt: true },
    }),
    prisma.lessonPurchase.findMany({ where: { createdAt: { gte: since } }, select: { amount: true, createdAt: true } }),
    prisma.course.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, title: true, grade: true, isPublished: true, price: true, _count: { select: { lessons: true, enrollments: true } } },
    }),
    prisma.enrollment.findMany({ select: { courseId: true, createdAt: true, expiresAt: true, userId: true } }),
    prisma.attempt.findMany({
      where: { status: 'submitted', submittedAt: { gte: since } },
      select: { examId: true, userId: true, score: true, total: true, submittedAt: true, exam: { select: { title: true, courseId: true } }, user: { select: { name: true } } },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.lessonView.findMany({ select: { userId: true, lastAt: true } }),
    prisma.enrollment.findMany({
      where: { expiresAt: { gte: new Date(), lte: new Date(Date.now() + 14 * DAY) } },
      select: { expiresAt: true, user: { select: { name: true, phone: true } }, course: { select: { title: true } } },
      orderBy: { expiresAt: 'asc' },
      take: 8,
    }),
    prisma.user.findMany({ where: { role: 'student' }, orderBy: { createdAt: 'desc' }, take: 5, select: { name: true, phone: true, createdAt: true } }),
  ]);

  const days = lastDays(14);
  const revenueByDay = new Map(days.map((day) => [day.key, 0]));
  const signupsByDay = new Map(days.map((day) => [day.key, 0]));

  let revenueMonth = 0;
  for (const topup of topups) {
    const key = dayKey(topup.reviewedAt || topup.createdAt);
    if (revenueByDay.has(key)) revenueByDay.set(key, revenueByDay.get(key) + topup.amount);
    if ((topup.reviewedAt || topup.createdAt) >= monthStart) revenueMonth += topup.amount;
  }
  let lessonSalesMonth = 0;
  for (const purchase of purchases) {
    if (purchase.createdAt >= monthStart) lessonSalesMonth += purchase.amount;
  }
  for (const student of recentStudents) {
    const key = dayKey(student.createdAt);
    if (signupsByDay.has(key)) signupsByDay.set(key, signupsByDay.get(key) + 1);
  }
  const signupsAll = await prisma.user.findMany({ where: { role: 'student', createdAt: { gte: days[0] ? new Date(days[0].key) : since } }, select: { createdAt: true } });
  for (const student of signupsAll) {
    const key = dayKey(student.createdAt);
    if (signupsByDay.has(key)) signupsByDay.set(key, signupsByDay.get(key) + 1);
  }

  const lastSeen = new Map();
  for (const view of views) {
    const current = lastSeen.get(view.userId);
    if (!current || view.lastAt > current) lastSeen.set(view.userId, view.lastAt);
  }
  const allStudents = await prisma.user.findMany({ where: { role: 'student' }, select: { id: true, name: true, phone: true, createdAt: true } });
  const activeCount = allStudents.filter((student) => {
    const seen = lastSeen.get(student.id);
    return seen && Date.now() - seen.getTime() < 7 * DAY;
  }).length;
  const stopped = allStudents
    .filter((student) => {
      const seen = lastSeen.get(student.id);
      return !seen || Date.now() - seen.getTime() > 30 * DAY;
    })
    .slice(0, 8);

  const enrollmentsByCourse = new Map();
  for (const enrollment of enrollments) {
    enrollmentsByCourse.set(enrollment.courseId, (enrollmentsByCourse.get(enrollment.courseId) || 0) + 1);
  }

  const examStats = new Map();
  for (const attempt of attempts) {
    const entry = examStats.get(attempt.examId) || { title: attempt.exam?.title || 'امتحان', count: 0, sum: 0, max: 0 };
    const percent = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
    entry.count += 1;
    entry.sum += percent;
    entry.max = Math.max(entry.max, percent);
    examStats.set(attempt.examId, entry);
  }
  const examRows = [...examStats.values()]
    .map((entry) => ({ title: entry.title, count: entry.count, average: Math.round(entry.sum / entry.count), max: entry.max }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const courseRows = courses
    .map((course) => ({ ...course, students: enrollmentsByCourse.get(course.id) || 0 }))
    .sort((a, b) => b.students - a.students);
  const topCourse = Math.max(1, ...courseRows.map((course) => course.students));

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>لوحة التحكم</h1>
          <p>شغلك كله في شاشة واحدة: الطلاب، الفلوس، والامتحانات.</p>
        </div>
        <div className="row">
          <a className="btn btn-ghost btn-sm" href="/admin/wallet">
            <Ticket width={16} height={16} />
            طلبات الشحن {pendingTopups ? `(${num(pendingTopups)})` : ''}
          </a>
          <a className="btn btn-primary btn-sm" href="/admin/courses">
            <Plus width={16} height={16} />
            درس جديد
          </a>
        </div>
      </div>

      <div className="stat-cards">
        <div className="stat-card">
          <div className="k">الطلاب</div>
          <div className="v">{num(students)}</div>
          <div className="d">{num(newThisMonth)} انضموا الشهر ده</div>
        </div>
        <div className="stat-card">
          <div className="k">نشطين آخر ٧ أيام</div>
          <div className="v">{num(activeCount)}</div>
          <div className="d">{num(students - activeCount)} مش نشطين</div>
        </div>
        <div className="stat-card">
          <div className="k">دخل الشهر</div>
          <div className="v">{egp(revenueMonth + lessonSalesMonth)}</div>
          <div className="d">{egp(revenueMonth)} شحن · {egp(lessonSalesMonth)} حصص</div>
        </div>
        <div className="stat-card">
          <div className="k">طلبات شحن مستنية</div>
          <div className="v">{num(pendingTopups)}</div>
          <div className="d">
            <a href="/admin/wallet">راجعها</a>
          </div>
        </div>
      </div>

      <div className="report-grid" style={{ marginTop: 18 }}>
        <div className="card card-pad">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <b>الشحن المعتمد آخر ١٤ يوم</b>
            <span className="small muted">{egp([...revenueByDay.values()].reduce((a, b) => a + b, 0))}</span>
          </div>
          <BarChart data={days.map((day) => ({ label: day.label, short: day.short, value: revenueByDay.get(day.key) || 0 }))} format={(value) => num(value)} />
        </div>

        <div className="card card-pad">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <b>تسجيلات جديدة آخر ١٤ يوم</b>
            <span className="small muted">{num([...signupsByDay.values()].reduce((a, b) => a + b, 0))} طالب</span>
          </div>
          <BarChart data={days.map((day) => ({ label: day.label, short: day.short, value: signupsByDay.get(day.key) || 0 }))} format={(value) => num(value)} />
        </div>

        <div className="card card-pad">
          <b>الاشتراكات حسب الدرس</b>
          <div className="report-list" style={{ marginTop: 12 }}>
            {courseRows.length ? (
              courseRows.map((course) => (
                <div key={course.id}>
                  <div className="report-row">
                    <span>
                      {course.title}
                      {course.isPublished ? '' : ' (مسودة)'}
                    </span>
                    <span className="muted">{num(course.students)} طالب</span>
                  </div>
                  <div className="progress" style={{ marginTop: 4 }}>
                    <span style={{ width: `${(course.students / topCourse) * 100}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="small muted">مفيش دروس لسه.</p>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <b>نتايج الامتحانات (آخر ٣٠ يوم)</b>
          <div className="report-list" style={{ marginTop: 12 }}>
            {examRows.length ? (
              examRows.map((exam) => (
                <div className="report-row" key={exam.title}>
                  <span>{exam.title}</span>
                  <span className="muted">
                    متوسط {num(exam.average)}٪ · أعلى {num(exam.max)}٪ · {num(exam.count)} محاولة
                  </span>
                </div>
              ))
            ) : (
              <p className="small muted">مفيش محاولات مسلّمة في الفترة دي.</p>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <b>اشتراكات بتخلص في ١٤ يوم</b>
          <div className="report-list" style={{ marginTop: 12 }}>
            {expiring.length ? (
              expiring.map((row, index) => (
                <div className="report-row" key={`${row.user?.phone}-${index}`}>
                  <span>{row.user?.name}</span>
                  <span className="muted">
                    {row.course?.title} · لحد {fmtDate(row.expiresAt)}
                  </span>
                </div>
              ))
            ) : (
              <p className="small muted">مفيش اشتراكات بتخلص قريب.</p>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <b>طلاب وقفوا (أكتر من ٣٠ يوم)</b>
          <div className="report-list" style={{ marginTop: 12 }}>
            {stopped.length ? (
              stopped.map((student) => (
                <div className="report-row" key={student.id}>
                  <span>{student.name}</span>
                  <span className="muted">{student.phone}</span>
                </div>
              ))
            ) : (
              <p className="small muted">كل الطلاب نشطين.</p>
            )}
          </div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>تصدير البيانات</b>
          <span className="small muted">ملفات CSV تفتح في Excel</span>
        </div>
        <div className="row" style={{ marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
          <a className="btn btn-ghost btn-sm" href="/admin/reports/students">الطلاب والاشتراكات</a>
          <a className="btn btn-ghost btn-sm" href="/admin/reports/revenue">الشحن والمدفوعات</a>
          <a className="btn btn-ghost btn-sm" href="/admin/reports/exams">نتايج الامتحانات</a>
        </div>
      </div>
    </>
  );
}
