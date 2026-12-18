import { notFound } from 'next/navigation';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { BeakerMark, EmptyLessonsArt, FlaskMark } from '@/components/chem/Illustrations';
import { scopeGrade } from '@/lib/grade-scope';
import { prisma } from '@/lib/db';
import { liveExamWhere } from '@/lib/exam-window';
import { liveLessonWhere } from '@/lib/publish-window';
import { activeEnrollments, completedLessonIds, courseAccess } from '@/lib/access';
import { getSettings } from '@/lib/settings';
import { fmtDate, fmtMinutes, intlPhone, money, num, videoEmbed } from '@/lib/format';
import {
  BookOpen,
  Check,
  CheckCircle,
  Clipboard,
  Clock,
  FileText,
  Lock,
  Play,
  Unlock,
  Video,
} from '@/components/icons';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const course = await prisma.course.findUnique({ where: { id }, select: { title: true, subtitle: true } });
  if (!course) return { title: 'الدرس مش موجود' };
  return { title: course.title, description: course.subtitle || undefined };
}

export default async function CoursePage({ params }) {
  const { id } = await params;
  const user = await getCurrentUser();

  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      lessons: {
        where: liveLessonWhere(),
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: { materials: { orderBy: { sortOrder: 'asc' } } },
      },
      materials: { where: { lessonId: null }, orderBy: { sortOrder: 'asc' } },
      exams: {
        where: liveExamWhere(),
        orderBy: { createdAt: 'asc' },
        include: { _count: { select: { questions: true } } },
      },
    },
  });

  if (!course) notFound();
  if (!course.isPublished && !isAdmin(user)) notFound();

  // الطالب بيشوف دروس صفه بس
  const gradeScope = scopeGrade(user);
  if (gradeScope && course.grade && course.grade !== gradeScope) notFound();

  const [access, done, enrollments, settings] = await Promise.all([
    courseAccess(user, course.id),
    user ? completedLessonIds(user.id, course.id) : Promise.resolve(new Set()),
    user ? activeEnrollments(user.id) : Promise.resolve([]),
    getSettings(),
  ]);

  const enrollment = enrollments.find((row) => row.courseId === course.id);
  // الأعداد بتظهر لصاحب الدرس أو الأستاذ بس
  const showsCounts = access.allowed || isAdmin(user);
  const totalMinutes = course.lessons.reduce((sum, lesson) => sum + (lesson.duration || 0), 0);
  const nextLesson = course.lessons.find((lesson) => !done.has(lesson.id)) || course.lessons[0];
  const attempts = user
    ? await prisma.attempt.groupBy({
        by: ['examId'],
        where: { userId: user.id, examId: { in: course.exams.map((exam) => exam.id) }, status: 'submitted' },
        _count: { _all: true },
        _max: { score: true },
      })
    : [];
  const attemptMap = new Map(attempts.map((row) => [row.examId, row]));

  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً، عايز أشترك في درس: ${course.title}`)}`
    : '';

  return (
    <>
      <section className="course-hero">
        <div className="wrap">
          <div className="breadcrumb">
            <a href="/courses">الدروس</a>
            <span>/</span>
            <span>{course.title}</span>
          </div>

          <h1>{course.title}</h1>
          {course.subtitle ? <p className="lead">{course.subtitle}</p> : null}

          <div className="course-hero-meta">
            {course.grade ? <span className="chip chip-dark">{course.grade}</span> : null}
            {showsCounts ? (
              <>
                <span className="chip chip-dark">
                  <Video width={14} height={14} /> {num(course.lessons.length)} حصة
                </span>
                {totalMinutes ? (
                  <span className="chip chip-dark">
                    <Clock width={14} height={14} /> {fmtMinutes(totalMinutes)}
                  </span>
                ) : null}
                {course.exams.length ? (
                  <span className="chip chip-dark">
                    <Clipboard width={14} height={14} /> {num(course.exams.length)} امتحان
                  </span>
                ) : null}
              </>
            ) : null}
            {access.allowed ? (
              <span className="chip chip-dark">
                <CheckCircle width={14} height={14} /> عندك وصول
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <div className="wrap course-layout">
        <div>
          {course.description ? (
            <div className="card card-pad" style={{ marginBottom: 26 }}>
              <h2 style={{ fontSize: 17, marginBottom: 10 }}>عن الدرس</h2>
              <p style={{ color: 'var(--muted)', fontSize: 15, lineHeight: 1.95, whiteSpace: 'pre-line' }}>
                {course.description}
              </p>
            </div>
          ) : null}

          <div className="spread" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 18 }}>حصص الدرس</h2>
            {showsCounts ? <span className="small muted mono">{num(course.lessons.length)} حصة</span> : null}
          </div>

          {course.lessons.length ? (
            <div className="lesson-list">
              {course.lessons.map((lesson, index) => {
                const unlocked = access.allowed || lesson.isFree;
                const isDone = done.has(lesson.id);
                const notes = lesson.materials.length;
                return (
                  <a
                    key={lesson.id}
                    className="lesson-row"
                    href={unlocked ? `/courses/${course.id}/lessons/${lesson.id}` : '/redeem'}
                  >
                    <span className="lesson-n">{String(index + 1).padStart(2, '0')}</span>
                    <span className={`ico${isDone ? ' done' : unlocked ? '' : ' locked'}`}>
                      {isDone ? <Check /> : unlocked ? <FlaskMark /> : <Lock />}
                    </span>
                    <span className="lesson-row-main">
                      <span className="lesson-row-title">{lesson.title}</span>
                      <span className="lesson-row-sub">
                        {[
                          lesson.duration ? fmtMinutes(lesson.duration) : null,
                          notes ? `${notes} مذكرة` : null,
                          lesson.isFree ? 'حصة مفتوح' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'حصة فيديو'}
                      </span>
                    </span>
                    {!unlocked ? (
                      <span className="chip">
                        <Lock /> مقفول
                      </span>
                    ) : isDone ? (
                      <span className="chip chip-teal">خلصته</span>
                    ) : (
                      <span className="chip">شاهد</span>
                    )}
                  </a>
                );
              })}
            </div>
          ) : (
            <div className="empty">
              <EmptyLessonsArt />
              <p>الحصص هتتنزل هنا قريب.</p>
            </div>
          )}

          {course.materials.length ? (
            <div style={{ marginTop: 30 }}>
              <h2 style={{ fontSize: 18, marginBottom: 12 }}>مذكرات الدرس</h2>
              <div className="card card-pad">
                {course.materials.map((material) => (
                  <div className="note-row" key={material.id}>
                    <span className="note-ico">
                      <BeakerMark />
                    </span>
                    <span className="note-main">
                      <b>{material.title}</b>
                      <span>{material.fileName ? 'PDF' : 'لينك خارجي'}</span>
                    </span>
                    <a
                      className={`btn btn-ghost btn-sm${access.allowed ? '' : ' is-disabled'}`}
                      href={access.allowed ? `/api/media/material/${material.id}` : '/redeem'}
                      target={access.allowed ? '_blank' : undefined}
                      rel="noopener noreferrer"
                    >
                      فتح
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {course.exams.length ? (
            <div style={{ marginTop: 30 }}>
              <h2 style={{ fontSize: 18, marginBottom: 12 }}>امتحانات الدرس</h2>
              <div className="lesson-list">
                {course.exams.map((exam) => {
                  const stat = attemptMap.get(exam.id);
                  return (
                    <a
                      key={exam.id}
                      className="lesson-row"
                      href={access.allowed ? `/exams/${exam.id}` : '/redeem'}
                    >
                      <span className="ico">
                        <Clipboard />
                      </span>
                      <span className="lesson-row-main">
                        <span className="lesson-row-title">{exam.title}</span>
                        <span className="lesson-row-sub">
                          {num(exam._count.questions)} سؤال · {exam.durationMinutes} دقيقة
                          {stat ? ` · أفضل درجة ${stat._max.score}%` : ''}
                        </span>
                      </span>
                      {access.allowed ? (
                        <span className="chip chip-ember">ابدأ</span>
                      ) : (
                        <span className="chip">
                          <Lock /> مقفول
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <aside className="side-card">
          {access.allowed ? (
            <>
              <div className="enrolled-badge">
                <CheckCircle />
                {access.reason === 'admin' ? 'أنت داخل كأدمن' : 'أنت مشترك في الدرس'}
              </div>

              {enrollment?.expiresAt ? (
                <p className="small muted" style={{ marginBottom: 14 }}>
                  الاشتراك ساري لحد {fmtDate(enrollment.expiresAt)}
                </p>
              ) : null}

              {nextLesson ? (
                <a className="btn btn-primary btn-block" href={`/courses/${course.id}/lessons/${nextLesson.id}`}>
                  <Play width={16} height={16} />
                  {done.size ? 'كمّل من الحصة اللي بعده' : 'ابدأ أول حصة'}
                </a>
              ) : null}

              <div className="side-list" style={{ marginTop: 18 }}>
                <span>
                  <Check /> {num(done.size)} من {num(course.lessons.length)} حصة خلصتهم
                </span>
              </div>

              <div className="progress" style={{ marginTop: 8 }}>
                <span style={{ width: `${course.lessons.length ? (done.size / course.lessons.length) * 100 : 0}%` }} />
              </div>
            </>
          ) : (
            <>
              <div className="side-price">
                {money(course.price)}
                {course.price ? <small>دفعة واحدة · الدرس كامل</small> : <small>مفتوح للجميع</small>}
              </div>

              <ul className="side-list">
                {showsCounts ? (
                  <li>
                    <Video /> {num(course.lessons.length)} حصة فيديو
                  </li>
                ) : null}
                <li>
                  <FileText /> مذكرات PDF لكل حصة
                </li>
                {showsCounts ? (
                  <li>
                    <Clipboard /> {num(course.exams.length)} امتحان بتصحيح فوري
                  </li>
                ) : null}
                <li>
                  <Unlock /> الدرس بيفتح كامل بعد التفعيل
                </li>
              </ul>

              {user ? (
                <a className="btn btn-primary btn-block" href="/redeem">
                  عندي كود — فعّله
                </a>
              ) : (
                <>
                  <a className="btn btn-primary btn-block" href={`/signup?next=/courses/${course.id}`}>
                    اعمل حساب واشترك
                  </a>
                  <p className="small muted center" style={{ marginTop: 10 }}>
                    عندك حساب؟ <a href={`/login?next=/courses/${course.id}`} style={{ color: 'var(--accent-deep)' }}>ادخل</a>
                  </p>
                </>
              )}

              {waLink ? (
                <a className="btn btn-ghost btn-block" href={waLink} target="_blank" rel="noopener noreferrer" style={{ marginTop: 10 }}>
                  اسأل الأستاذ على واتساب
                </a>
              ) : null}

              <div className="side-note">
                الدفع بفودافون كاش أو إنستاباي، وبعدها بيوصلك كود اشتراك بتفعّله في حسابك.
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
