import { notFound, redirect } from 'next/navigation';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { completedLessonIds, lessonAccess } from '@/lib/access';
import { fmtMinutes, fmtPhone, isDirectVideo, num, videoEmbed } from '@/lib/format';
import { markLessonComplete } from '@/lib/actions/progress';
import { saveLessonNote, toggleBookmark } from '@/lib/actions/student-notes';
import { isLive } from '@/lib/publish-window';
import { emailGate } from '@/lib/verify-gate';
import { ArrowLeft, Check, ChevronLeft, Download, FileText, Lock, Play } from '@/components/icons';
import VideoWatermark from '@/components/lesson/VideoWatermark';
import ResumePlayer from '@/components/lesson/ResumePlayer';
import MaterialOpen from '@/components/lesson/MaterialOpen';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { lessonId } = await params;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { title: true } });
  return { title: lesson?.title || 'حصة' };
}

export default async function LessonPage({ params }) {
  const { id, lessonId } = await params;
  const user = await getCurrentUser();
  const blocked = user ? await emailGate(user) : null;
  if (blocked) redirect('/dashboard?verify=1');

  const [chapters, questions, answers] = await Promise.all([
    prisma.lessonChapter.findMany({ where: { lessonId }, orderBy: [{ startSeconds: 'asc' }, { sortOrder: 'asc' }] }),
    prisma.lessonQuestion.findMany({ where: { lessonId, isActive: true }, orderBy: { atSeconds: 'asc' } }),
    user
      ? prisma.lessonQuestionAnswer.findMany({ where: { userId: user.id, question: { lessonId } }, select: { questionId: true } })
      : [],
  ]);
  const answeredIds = new Set(answers.map((row) => row.questionId));
  const playerQuestions = questions.map((question) => ({
    id: question.id,
    atSeconds: question.atSeconds,
    text: question.text,
    options: JSON.parse(question.options || '[]'),
    answered: answeredIds.has(question.id),
  }));

  const [bookmark, note] = user
    ? await Promise.all([
      prisma.lessonBookmark.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId } }, select: { id: true } }),
      prisma.lessonNote.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId } }, select: { body: true } }),
    ])
    : [null, null];
  const bookmarked = Boolean(bookmark);

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      course: {
        select: {
          id: true,
          title: true,
          isPublished: true,
          lessons: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: { id: true, title: true, isFree: true },
          },
        },
      },
      materials: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!lesson || lesson.courseId !== id) notFound();
  if (!lesson.course.isPublished && !isAdmin(user)) notFound();
  // حصة مجدولة للنشر: الطالب مايشوفهاش قبل وقتها
  if (!isAdmin(user) && !isLive({ isPublished: true, publishAt: lesson.publishAt })) notFound();

  const access = await lessonAccess(user, lesson);

  // حصة من صف تاني: مفيش شراء ولا صفحة، نرجّعه لقائمة الدروس
  if (!access.allowed && access.reason === 'grade') redirect('/courses');

  // الحصة مقفول: لو بيتباع لوحده ولسه مش متاح، بنعرضله الشراء من الرصيد
  if (!access.allowed) {
    if (!user) redirect(`/login?next=${encodeURIComponent(`/courses/${lesson.courseId}/lessons/${lesson.id}`)}`);
    if (user.role !== 'student' || !lesson.price) redirect(`/courses/${lesson.courseId}`);

    const { balanceOf } = await import('@/lib/actions/wallet');
    const { BuyLessonButton } = await import('@/components/wallet/Forms');
    const balance = await balanceOf(user.id);

    return (
      <div className="wrap lesson-shell">
        <div className="breadcrumb small muted" style={{ marginBottom: 14 }}>
          <a href={`/courses/${lesson.courseId}`}>{lesson.course.title}</a> / حصة مقفول
        </div>

        <div className="card card-pad" style={{ maxWidth: 620, marginInline: 'auto', textAlign: 'center' }}>
          <span className="eyebrow">حصة مقفول</span>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>{lesson.title}</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            الحصة ده مش ضمن اشتراكك في الدرس، وتقدر تشتريه لوحده من رصيدك.
          </p>

          <div className="side-price" style={{ marginBottom: 16 }}>
            {lesson.price} ج.م
            <small>رصيدك الحالي: {balance} ج.م</small>
          </div>

          <BuyLessonButton lessonId={lesson.id} price={lesson.price} balance={balance} />

          <p className="small muted" style={{ marginTop: 16 }}>
            أو <a href="/courses" style={{ color: 'var(--accent-deep)' }}>اشترك في الدرس كامل</a>
          </p>
        </div>
      </div>
    );
  }

  const done = user ? await completedLessonIds(user.id, lesson.courseId) : new Set();
  const isDone = done.has(lesson.id);

  const index = lesson.course.lessons.findIndex((row) => row.id === lesson.id);
  const next = lesson.course.lessons[index + 1];
  const prev = lesson.course.lessons[index - 1];

  const embed = lesson.videoUrl ? videoEmbed(lesson.videoUrl) : '';
  const isDirect = lesson.videoUrl ? isDirectVideo(lesson.videoUrl) : false;

  // فتحات الفيديو: كل فتحة بتتسجل، والحد من إعداد الحصة
  const admin = isAdmin(user);
  let opensBlocked = false;
  let watermarkLabel = '';
  let resumeAt = 0;
  let videoFinished = false;
  if (user && user.role === 'student' && access.allowed) {
    const view = await prisma.lessonView.findUnique({
      where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
    });
    const used = view?.opens ?? 0;
    if (!admin && used >= lesson.maxOpens) {
      opensBlocked = true;
    } else if (!admin) {
      await prisma.lessonView.upsert({
        where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
        create: { userId: user.id, lessonId: lesson.id, opens: 1 },
        update: { opens: { increment: 1 }, lastAt: new Date() },
      });
    }
    watermarkLabel = `${user.name} · ${fmtPhone(user.phone)}`;
    resumeAt = view?.lastPosition ?? 0;
    videoFinished = Boolean(view?.finished);
  }

  return (
    <div className="wrap lesson-shell">
      <div className="lesson-top">
        <div className="breadcrumb">
          <a href="/courses">الدروس</a>
          <span>/</span>
          <a href={`/courses/${lesson.courseId}`}>{lesson.course.title}</a>
          <span>/</span>
          <span>الحصة {num(index + 1)}</span>
        </div>
        <div className="row">
          <span className="chip">
            حصة {num(index + 1)} من {num(lesson.course.lessons.length)}
          </span>
          {lesson.duration ? (
            <span className="chip">
              <Play width={13} height={13} /> {fmtMinutes(lesson.duration)}
            </span>
          ) : null}
          {isDone ? (
            <span className="chip chip-teal">
              <Check /> خلصته
            </span>
          ) : null}
        </div>
      </div>

      {opensBlocked ? (
        <div className="player-blocked">
          <b>وصلت للحد الأقصى من فتح الحصة</b>
          <p>
            الحصة دي بتتفتح {num(lesson.maxOpens)} مرات لكل طالب. لو محتاج تفتحها تاني كلّم الأستاذ يزوّدلك العدد.
          </p>
        </div>
      ) : (
      <div className="player">
        <VideoWatermark label={watermarkLabel} lessonId={lesson.id} enabled={Boolean(lesson.videoFile || embed)} />
        {lesson.videoFile ? (
          // الفيديو المرفوع بيتبعت من راوت محمي بيتأكد من الاشتراك
          <ResumePlayer
            src={`/api/media/video/${lesson.id}`}
            resumeAt={resumeAt}
            finished={videoFinished}
            noteHostId="resume-note-host"
            chapters={chapters}
            questions={playerQuestions}
          />
        ) : embed && isDirect ? (
          <ResumePlayer src={embed} resumeAt={resumeAt} finished={videoFinished} noteHostId="resume-note-host" chapters={chapters} questions={playerQuestions} />
        ) : embed ? (
          <>
          <iframe
            src={embed}
            title={lesson.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
          {chapters.length ? (
            <div className="video-chapters">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <b className="small">فصول الحصة</b>
                <span className="small muted">{chapters.length}</span>
              </div>
              <div className="stack-6">
                {chapters.map((chapter) => (
                  <div className="chapter-row" key={chapter.id}>
                    <span className="mono small">{Math.floor(chapter.startSeconds / 60)}:{String(chapter.startSeconds % 60).padStart(2, '0')}</span>
                    <span>{chapter.title}</span>
                  </div>
                ))}
              </div>
              <p className="small muted" style={{ marginTop: 6 }}>
                الفيديو ده لينك خارجي، فالفصول للعرض بس — القفز والأسئلة داخل الفيديو بيشتغلوا على الفيديوهات المرفوعة على المنصة.
              </p>
            </div>
          ) : null}
          </>
        ) : (
          <div className="player-empty">
            <div>
              <Lock width={26} height={26} style={{ margin: '0 auto 10px' }} />
              فيديو الحصة هيتضاف قريب.
            </div>
          </div>
        )}
      </div>
      )}

      <div id="resume-note-host" className="resume-note-host" />

      <div className="lesson-body">
        <div>
          <h1 className="lesson-title">{lesson.title}</h1>
          {lesson.summary ? <p className="lesson-summary">{lesson.summary}</p> : null}

          <div className="lesson-actions">
            {user ? (
              <form action={markLessonComplete}>
                <input type="hidden" name="lessonId" value={lesson.id} />
                {next ? <input type="hidden" name="next" value={`/courses/${lesson.courseId}/lessons/${next.id}`} /> : null}
                <button className={`btn ${isDone ? 'btn-ghost' : 'btn-primary'}`} type="submit">
                  <Check />
                  {isDone ? 'علّمه كـ مكتمل تاني' : next ? 'خلصت الحصة — اللي بعده' : 'خلصت الحصة'}
                </button>
              </form>
            ) : null}

            <div className="row" style={{ marginInlineStart: 'auto' }}>
              {prev ? (
                <a className="btn btn-ghost btn-sm" href={`/courses/${lesson.courseId}/lessons/${prev.id}`}>
                  <ArrowLeft width={15} height={15} />
                  الحصة السابق
                </a>
              ) : null}
              {next ? (
                <a className="btn btn-dark btn-sm" href={`/courses/${lesson.courseId}/lessons/${next.id}`}>
                  الحصة اللي بعده
                  <ChevronLeft width={15} height={15} />
                </a>
              ) : (
                <a className="btn btn-dark btn-sm" href={`/courses/${lesson.courseId}`}>
                  رجوع للدرس
                </a>
              )}
            </div>
          </div>
        </div>

        <aside>
          <div className="panel">
            <div className="panel-head">
              <h2>مذكرات الحصة</h2>
              <span className="mono">{num(lesson.materials.length)} مذكرة</span>
            </div>
            <div className="panel-body">
              {lesson.materials.length ? (
                lesson.materials.map((material) => (
                  <MaterialOpen
                    key={material.id}
                    material={{
                      id: material.id,
                      title: material.title,
                      fileName: material.fileName,
                      externalUrl: material.externalUrl,
                      // الأدمن بيشوف زرار التحميل دايمًا؛ الطالب حسب سياسة المذكرة
                      allowDownload: material.downloadPolicy === 'download' || isAdmin(user),
                    }}
                  />
                ))
              ) : (
                <p className="small muted">مفيش مذكرات على الحصة ده.</p>
              )}
            </div>
          </div>

          <div className="card card-pad" style={{ marginTop: 16 }}>
            <div className="small muted" style={{ marginBottom: 6 }}>
              الدرس
            </div>
            <a href={`/courses/${lesson.courseId}`} style={{ fontWeight: 600 }}>
              {lesson.course.title}
            </a>
            <div className="progress" style={{ marginTop: 12 }}>
              <span style={{ width: `${lesson.course.lessons.length ? (done.size / lesson.course.lessons.length) * 100 : 0}%` }} />
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>
              {num(done.size)} من {num(lesson.course.lessons.length)} حصة مكتمل
            </p>
          </div>

          <div className="card card-pad" style={{ marginTop: 16 }}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <b>المفضلة</b>
              <form action={toggleBookmark}>
                <input type="hidden" name="lessonId" value={lesson.id} />
                <input type="hidden" name="back" value={`/courses/${lesson.courseId}/lessons/${lesson.id}`} />
                <button className="btn btn-quiet btn-sm" type="submit">
                  {bookmarked ? 'شيلها من المفضلة' : 'ضيفها للمفضلة'}
                </button>
              </form>
            </div>
            <a className="small muted" href="/favorites" style={{ display: 'inline-block', marginTop: 8 }}>
              كل المفضلة وملاحظاتي
            </a>
          </div>

          <div className="card card-pad note-editor" style={{ marginTop: 16 }}>
            <b>ملاحظاتي على الدرس</b>
            <form action={saveLessonNote} style={{ marginTop: 8 }}>
              <input type="hidden" name="lessonId" value={lesson.id} />
              <input type="hidden" name="back" value={`/courses/${lesson.courseId}/lessons/${lesson.id}`} />
              <textarea
                className="input"
                name="body"
                rows={5}
                defaultValue={note?.body || ''}
                placeholder="اكتب اللي عايز تفتكره من الحصة…"
              />
              <div className="form-actions" style={{ marginTop: 8 }}>
                <button className="btn btn-sm" type="submit">احفظ الملاحظة</button>
                <span className="small muted">سيبة فاضي واحفظ لو عايز تمسحها.</span>
              </div>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}
