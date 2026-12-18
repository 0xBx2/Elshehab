import { requireUser } from '@/lib/auth';
import { ensureExpiryReminders, ensureHomeworkReminders } from '@/lib/reminders';
import { EmptyCoursesArt } from '@/components/chem/Illustrations';
import { prisma } from '@/lib/db';
import { activeEnrollments } from '@/lib/access';
import { scopeGrade } from '@/lib/grade-scope';
import { fmtDate, fmtDateTime, fmtPhone, gradeLabel, money, num } from '@/lib/format';
import BarChart from '@/components/admin/BarChart';
import RedeemForm from '@/components/RedeemForm';
import { ChangePasswordForm } from '@/components/auth/Forms';
import VerifyBanner from '@/components/VerifyBanner';
import PhoneVerifyPanel from '@/components/PhoneVerifyPanel';
import { isWhatsAppOtpReady, whatsAppOtpStatus } from '@/lib/otp/provider';
import { ArrowLeft, BookOpen, Check, Clipboard, Clock, Play, Ticket } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'حسابي', robots: { index: false, follow: false } };

export default async function DashboardPage() {
  const user = await requireUser('/dashboard');
  await Promise.all([ensureExpiryReminders(user.id), ensureHomeworkReminders(user.id)]);

  const allEnrollments = await activeEnrollments(user.id);
  // الطالب بيشوف دروس صفه بس — حتى لو اتسجل في غيرها بالغلط
  const gradeScope = scopeGrade(user);
  const enrollments = gradeScope
    ? allEnrollments.filter((row) => !row.course.grade || row.course.grade === gradeScope)
    : allEnrollments;
  const courseIds = enrollments.map((row) => row.courseId);

  const [progressRows, lessonsByCourse, attempts] = await Promise.all([
    prisma.lessonProgress.findMany({ where: { userId: user.id }, select: { lessonId: true, courseId: true } }),
    prisma.lesson.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, title: true, courseId: true },
    }),
    prisma.attempt.findMany({
      where: { userId: user.id, status: 'submitted' },
      orderBy: { submittedAt: 'desc' },
      take: 8,
      include: { exam: { select: { id: true, title: true, passScore: true, course: { select: { id: true, title: true } } } } },
    }),
  ]);

  const doneIds = new Set(progressRows.map((row) => row.lessonId));

  const cards = enrollments.map((enrollment) => {
    const lessons = lessonsByCourse.filter((lesson) => lesson.courseId === enrollment.courseId);
    const done = lessons.filter((lesson) => doneIds.has(lesson.id)).length;
    const next = lessons.find((lesson) => !doneIds.has(lesson.id)) || lessons[0] || null;
    return {
      enrollment,
      course: enrollment.course,
      total: lessons.length,
      done,
      percent: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
      next,
    };
  });

  const totalDone = cards.reduce((sum, card) => sum + card.done, 0);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">حسابي</span>
          <h1>أهلاً {user.name.split(' ')[0]}</h1>
          <p>
            {cards.length
              ? `${cards.length} درس مفتوح في حسابك · خلّصت ${num(totalDone)} حصة.`
              : 'لسه مفيش دروس مفتوحة في حسابك. فعّل كود اشتراك أو اختار درس.'}
          </p>
        </div>
      </div>

      <section className="section-tight">
        <div className="wrap">
          {user.email && !user.emailVerified ? <VerifyBanner email={user.email} /> : null}
        </div>
        <div className="wrap dash-grid">
          <div>
            <div className="panel">
              <div className="panel-head">
                <h2>دروسي</h2>
                <a className="link-arrow" href="/courses">
                  دروس تانية
                  <ArrowLeft width={15} height={15} />
                </a>
              </div>

              {cards.length ? (
                cards.map((card) => (
                  <div key={card.course.id}>
                    <div className="my-course">
                      <div className="my-course-main">
                        <a className="my-course-title" href={`/courses/${card.course.id}`}>
                          {card.course.title}
                        </a>
                        <div className="my-course-meta">
                          {card.course.grade ? <span>{gradeLabel(card.course.grade)}</span> : null}
                          <span>
                            {num(card.done)} من {num(card.total)} حصة
                          </span>
                          {card.enrollment.expiresAt ? <span>ساري لحد {fmtDate(card.enrollment.expiresAt)}</span> : null}
                        </div>
                        <div className="progress">
                          <span style={{ width: `${card.percent}%` }} />
                        </div>
                      </div>

                      <div className="my-course-side">
                        <span className="chip">{card.percent}%</span>
                        {card.next ? (
                          <a className="btn btn-ghost btn-sm" href={`/courses/${card.course.id}/lessons/${card.next.id}`}>
                            <Play width={13} height={13} />
                            كمّل
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="panel-body">
                  <div className="empty">
                    <EmptyCoursesArt />
                    <p style={{ marginBottom: 14 }}>مفيش درس مفتوح لسه.</p>
                    <a className="btn btn-primary btn-sm" href="/courses">
                      تصفح الدروس
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="panel" style={{ marginTop: 22 }}>
              <div className="panel-head">
                <h2>أداؤك في الامتحانات</h2>
                <span className="mono">
                  {attempts.length ? (
                    <>
                      متوسط <bdi>{Math.round(attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length)}%</bdi>
                    </>
                  ) : (
                    ''
                  )}
                </span>
              </div>
              <div className="panel-body">
                {attempts.length ? (
                  <>
                    <BarChart
                      height={150}
                      scaleMax={100}
                      data={[...attempts].reverse().map((attempt) => ({
                        label: attempt.exam.title,
                        short: attempt.submittedAt ? `${new Date(attempt.submittedAt).getDate()}/${new Date(attempt.submittedAt).getMonth() + 1}` : '',
                        value: attempt.score,
                      }))}
                      format={(value) => `${value}%`}
                    />
                    <p className="small muted" style={{ marginTop: 8 }}>
                      نسبة كل محاولة من آخر {attempts.length} محاولة، من الأقدم للأحدث.
                    </p>
                  </>
                ) : (
                  <p className="small muted">لسه مفيش نتايج — أول امتحان تخلصه هيظهر هنا.</p>
                )}
              </div>

              <div className="panel-head" style={{ marginTop: 18 }}>
                <h2>آخر نتايج الامتحانات</h2>
                <span className="mono">{num(attempts.length)} نتيجة</span>
              </div>
              <div className="panel-body">
                {attempts.length ? (
                  attempts.map((attempt) => (
                    <div className="result-row" key={attempt.id}>
                      <span className="name">
                        <b>{attempt.exam.title}</b>
                        <span>
                          {attempt.exam.course.title} · {fmtDateTime(attempt.submittedAt)}
                        </span>
                      </span>
                      <span className={`score-pill ${attempt.score >= attempt.exam.passScore ? 'pass' : 'fail'}`}>
                        {attempt.score}%
                      </span>
                      <a className="btn btn-quiet" href={`/exams/${attempt.exam.id}/result/${attempt.id}`}>
                        مراجعة
                      </a>
                    </div>
                  ))
                ) : (
                  <p className="small muted">لسه مفيش امتحانات مسلّمة.</p>
                )}
              </div>
            </div>
          </div>

          <aside>
            <div className="panel">
              <div className="panel-head">
                <h2>تفعيل كود</h2>
                <span className="mono">كود</span>
              </div>
              <div className="redeem-box">
                <p>عندك كود اشتراك؟ اكتبه هنا والدرس بيفتح على طول.</p>
                <RedeemForm compact />
              </div>
            </div>

            {user.parentCode ? (
              <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-head">
                  <h2>كود ولي الأمر</h2>
                  <span className="mono">ولي الأمر</span>
                </div>
                <div className="redeem-box">
                  <p>
                    ابعت الكود ده لولي أمرك عشان يربط حسابه بحسابك. الكود ده + رقم موبايلك بس هما اللي
                    بيفتحوا له متابعة مستواك.
                  </p>
                  <div className="alert alert-info mono center" style={{ letterSpacing: '0.2em', fontSize: 18 }}>
                    {user.parentCode}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="card card-pad" style={{ marginTop: 18 }}>
              <div className="mono small muted" style={{ marginBottom: 8 }}>
                بياناتك
              </div>
              <div className="fact">
                <span>الاسم</span>
                <b>{user.name}</b>
              </div>
              <div className="fact">
                <span>الموبايل</span>
                <b className="mono">{fmtPhone(user.phone)}</b>
              </div>
              {user.guardianPhone ? (
                <div className="fact">
                  <span>ولي الأمر</span>
                  <b className="mono">{fmtPhone(user.guardianPhone)}</b>
                </div>
              ) : null}
              {user.email ? (
                <div className="fact">
                  <span>البريد</span>
                  <b className="mono" style={{ fontSize: 12.5 }}>
                    {user.email}
                  </b>
                </div>
              ) : null}
              {user.grade ? (
                <div className="fact">
                  <span>الصف</span>
                  <b>{gradeLabel(user.grade)}</b>
                </div>
              ) : null}
            </div>

            {!user.phoneVerified ? (
              <div style={{ marginTop: 18 }}>
                <PhoneVerifyPanel phone={user.phone} ready={isWhatsAppOtpReady()} status={whatsAppOtpStatus()} />
              </div>
            ) : null}

            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head">
                <h2>تغيير كلمة السر</h2>
              </div>
              <div className="panel-body">
                <ChangePasswordForm />
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
