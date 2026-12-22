import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { examCreate, lessonDelete, lessonUpdate, materialCreateLink, materialDelete, materialDownloadPolicy } from '@/lib/actions/admin-content';
import { chapterCreate, chapterDelete, lessonQuestionCreate, lessonQuestionDelete } from '@/lib/actions/lesson-interactive';
import { fmtMinutes, fileSize, videoEmbed } from '@/lib/format';
import { ArrowLeft, Clipboard, FileText, Plus, Trash, Upload, Video } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminLessonPage({ params, searchParams }) {
  const { id, lessonId } = await params;
  const query = await searchParams;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      course: { select: { id: true, title: true } },
      materials: { orderBy: { sortOrder: 'asc' } },
      exams: {
        where: { lessonId },
        orderBy: { createdAt: 'asc' },
        include: { _count: { select: { questions: true, attempts: true } } },
      },
    },
  });

  if (!lesson || lesson.courseId !== id) notFound();

  const back = `/admin/courses/${lesson.courseId}/lessons/${lesson.id}`;
  const siblings = await prisma.lesson.count({ where: { courseId: lesson.courseId } });

  const [chapters, questions] = await Promise.all([
    prisma.lessonChapter.findMany({ where: { lessonId: lesson.id }, orderBy: [{ startSeconds: 'asc' }, { sortOrder: 'asc' }] }),
    prisma.lessonQuestion.findMany({ where: { lessonId: lesson.id }, orderBy: { atSeconds: 'asc' } }),
  ]);

  return (
    <>
      <div className="admin-head">
        <div>
          <a className="small muted row" href={`/admin/courses/${lesson.courseId}`} style={{ marginBottom: 6 }}>
            <ArrowLeft width={14} height={14} />
            {lesson.course.title}
          </a>
          <h1>{lesson.title}</h1>
          <p>
            {siblings} حصة في الدرس · {lesson.duration ? fmtMinutes(lesson.duration) : 'بدون مدة'}
          </p>
        </div>
        <form action={lessonDelete}>
          <input type="hidden" name="id" value={lesson.id} />
          <input type="hidden" name="courseId" value={lesson.courseId} />
          <button className="btn btn-danger btn-sm" type="submit">
            <Trash width={15} height={15} />
            حذف الحصة
          </button>
        </form>
      </div>

      <div className="admin-split">
        <div>
          <div className="form-card">
            <h2>بيانات الحصة</h2>
            <form action={lessonUpdate}>
              <input type="hidden" name="id" value={lesson.id} />
              <input type="hidden" name="courseId" value={lesson.courseId} />
              <div className="form-grid">
                <label className="field full">
                  <span className="label">العنوان</span>
                  <input className="input" name="title" defaultValue={lesson.title} required />
                </label>

                <label className="field full">
                  <span className="label">ملخص الحصة</span>
                  <textarea className="textarea" name="summary" defaultValue={lesson.summary || ''} />
                </label>

                <label className="field full">
                  <span className="label">لينك فيديو خارجي (يوتيوب / Vimeo / mp4)</span>
                  <input className="input" name="videoUrl" defaultValue={lesson.videoUrl || ''} dir="ltr" placeholder="https://youtu.be/..." />
                  <span className="hint">لو رفعت فيديو من هنا، الملف المرفوع هو اللي بيشتغل.</span>
                </label>

                <label className="field">
                  <span className="label">المدة (دقايق)</span>
                  <input className="input" name="duration" type="number" min="0" defaultValue={lesson.duration || ''} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">الترتيب</span>
                  <input className="input" name="sortOrder" type="number" defaultValue={lesson.sortOrder} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">سعر الحصة من الرصيد (ج.م)</span>
                  <input className="input" name="price" type="number" min="0" defaultValue={lesson.price || 0} dir="ltr" />
                  <span className="hint">0 = مش متاح للشراء لوحده. الحصة المجاني بيتحدد من الشيك بوكس فوق.</span>
                </label>

                <label className="check">
                  <input type="checkbox" name="isFree" defaultChecked={lesson.isFree} />
                  <span>حصة مجاني — مفتوح للجميع بدون اشتراك (معاينة)</span>
                </label>

                <label className="field">
                  <span className="label">نشر مجدول (اختياري)</span>
                  <input
                    className="input"
                    type="datetime-local"
                    name="publishAt"
                    dir="ltr"
                    defaultValue={lesson.publishAt ? new Date(lesson.publishAt).toISOString().slice(0, 16) : ''}
                  />
                  <span className="small muted">الحصة مش هتظهر للطلاب قبل الوقت ده.</span>
                </label>

                {lesson.videoFile ? (
                  <label className="check">
                    <input type="checkbox" name="removeVideo" />
                    <span>حذف الفيديو المرفوع</span>
                  </label>
                ) : null}
              </div>

              <div className="form-actions">
                <button className="btn btn-primary" type="submit">
                  حفظ
                </button>
              </div>
            </form>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-head">
              <h2>امتحان الحصة</h2>
              <span className="mono">{lesson.exams.length} امتحانات</span>
            </div>
            <div className="panel-body">
              {lesson.exams.length ? (
                lesson.exams.map((exam) => (
                  <div className="file-row" key={exam.id}>
                    <Clipboard width={18} height={18} />
                    <span className="meta">
                      <b>{exam.title}</b>
                      <span>
                        {exam._count.questions} سؤال · {exam._count.attempts} محاولة · {exam.durationMinutes} دقيقة
                      </span>
                    </span>
                    <a className="btn btn-quiet" href={`/admin/exams/${exam.id}`}>
                      تعديل الأسئلة
                    </a>
                  </div>
                ))
              ) : (
                <p className="small muted">مفيش امتحان على الحصة ده.</p>
              )}

              <hr className="divider" />

              <form action={examCreate}>
                <input type="hidden" name="courseId" value={lesson.courseId} />
                <input type="hidden" name="lessonId" value={lesson.id} />
                <div className="form-grid">
                  <label className="field full">
                    <span className="label">اسم الامتحان</span>
                    <input className="input" name="title" placeholder={`امتحان: ${lesson.title}`} required />
                  </label>
                  <label className="field">
                    <span className="label">المدة (دقايق)</span>
                    <input className="input" name="durationMinutes" type="number" min="1" defaultValue="20" dir="ltr" />
                  </label>
                  <label className="field">
                    <span className="label">درجة النجاح ٪</span>
                    <input className="input" name="passScore" type="number" min="1" max="100" defaultValue="50" dir="ltr" />
                  </label>
                  <label className="field">
                    <span className="label">عدد المحاولات</span>
                    <input className="input" name="maxAttempts" type="number" min="1" defaultValue="3" dir="ltr" />
                  </label>
                  <label className="check" style={{ marginTop: 26 }}>
                    <input type="checkbox" name="isPublished" defaultChecked />
                    <span>منشور</span>
                  </label>
                </div>
                <div className="form-actions">
                  <button className="btn btn-dark btn-sm" type="submit">
                    <Plus width={15} height={15} />
                    إنشاء الامتحان وإضافة الأسئلة
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="form-card" style={{ marginTop: 18 }}>
            <h2>فيديو الحصة</h2>
            <p>
              {lesson.videoFile
                ? 'فيه فيديو مرفوع على السيرفر. رفع فيديو جديد بيستبدل القديم.'
                : 'ارفع ملف فيديو (mp4/webm) أو استخدم لينك يوتيوب من فوق.'}
            </p>

            {lesson.videoFile ? (
              <div className="file-row" style={{ marginBottom: 14 }}>
                <Video width={18} height={18} />
                <span className="meta">
                  <b>الفيديو الحالي</b>
                  <span className="mono">{lesson.videoFile}</span>
                </span>
                <a className="btn btn-quiet" href={`/api/media/video/${lesson.id}`} target="_blank" rel="noopener noreferrer">
                  معاينة
                </a>
              </div>
            ) : null}

            <form
              action={`/api/admin/upload?kind=video&lessonId=${lesson.id}&courseId=${lesson.courseId}&back=${encodeURIComponent(back)}`}
              method="post"
              encType="multipart/form-data"
            >
              <div className="form-grid">
                <label className="field">
                  <span className="label">ملف الفيديو</span>
                  <input className="input" type="file" name="file" accept=".mp4,.m4v,.webm,.mov" required />
                </label>
                <div className="field" style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button className="btn btn-dark btn-block" type="submit">
                    <Upload width={16} height={16} />
                    رفع الفيديو
                  </button>
                </div>
              </div>
            </form>

            {lesson.videoUrl ? (
              <p className="small muted" style={{ marginTop: 12 }}>
                لينك خارجي محفوظ: <span className="mono">{videoEmbed(lesson.videoUrl)}</span>
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head">
              <h2>مذكرات الحصة</h2>
              <span className="mono">{lesson.materials.length} مذكرة</span>
            </div>
            <div className="panel-body">
              {lesson.materials.length ? (
                lesson.materials.map((material) => (
                  <div className="file-row" key={material.id}>
                    <FileText width={18} height={18} />
                    <span className="meta">
                      <b>{material.title}</b>
                      <span>
                        {material.fileName ? `PDF · ${fileSize(material.fileSize)}` : material.externalUrl}
                        {' · '}
                        {material.downloadPolicy === 'download' ? 'التحميل مسموح' : 'قراءة بس'}
                      </span>
                    </span>
                    <form action={materialDownloadPolicy}>
                      <input type="hidden" name="id" value={material.id} />
                      <input type="hidden" name="back" value={back} />
                      <input type="hidden" name="policy" value={material.downloadPolicy === 'download' ? 'view' : 'download'} />
                      <button className="btn btn-quiet btn-sm" type="submit">
                        {material.downloadPolicy === 'download' ? 'اقفل التحميل' : 'اسمح بالتحميل'}
                      </button>
                    </form>
                    <form action={materialDelete}>
                      <input type="hidden" name="id" value={material.id} />
                      <input type="hidden" name="back" value={back} />
                      <button className="btn btn-quiet" type="submit" aria-label="حذف">
                        <Trash width={14} height={14} />
                      </button>
                    </form>
                  </div>
                ))
              ) : (
                <p className="small muted">مفيش مذكرات على الحصة.</p>
              )}

              <hr className="divider" />

              <form
                action={`/api/admin/upload?kind=material&courseId=${lesson.courseId}&lessonId=${lesson.id}&back=${encodeURIComponent(back)}`}
                method="post"
                encType="multipart/form-data"
              >
                <label className="field">
                  <span className="label">رفع PDF</span>
                  <input className="input" type="file" name="file" accept=".pdf,.doc,.docx,.zip" required />
                </label>
                <button className="btn btn-dark btn-block" type="submit" style={{ marginTop: 10 }}>
                  <Upload width={16} height={16} />
                  رفع المذكرة
                </button>
              </form>

              <hr className="divider" />

              <form action={materialCreateLink}>
                <input type="hidden" name="courseId" value={lesson.courseId} />
                <input type="hidden" name="lessonId" value={lesson.id} />
                <input type="hidden" name="back" value={back} />
                <label className="field">
                  <span className="label">أو لينك خارجي</span>
                  <input className="input" name="title" placeholder="اسم المذكرة" required />
                </label>
                <label className="field">
                  <span className="label">اللينك</span>
                  <input className="input" name="externalUrl" placeholder="https://..." dir="ltr" required />
                </label>
                <button className="btn btn-ghost btn-block" type="submit" style={{ marginTop: 10 }}>
                  <Plus width={15} height={15} />
                  إضافة لينك
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="form-card">
          <h2>فصول الحصة</h2>
          <p className="small muted">الفصول بتظهر تحت الفيديو، والطالب بيضغط عليها يروح للوقت بتاعها.</p>
          {chapters.length ? (
            <div className="stack-8" style={{ marginBottom: 12 }}>
              {chapters.map((chapter) => (
                <div className="row" key={chapter.id} style={{ justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    <span className="mono small">{fmtMinutes(chapter.startSeconds / 60)}</span> — {chapter.title}
                  </span>
                  <form action={chapterDelete}>
                    <input type="hidden" name="id" value={chapter.id} />
                    <input type="hidden" name="back" value={`/admin/courses/${id}/lessons/${lesson.id}`} />
                    <button className="btn btn-quiet btn-sm" type="submit">شيل</button>
                  </form>
                </div>
              ))}
            </div>
          ) : <p className="small muted">مفيش فصول لسه.</p>}
          <form action={chapterCreate} className="stack-8">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="courseId" value={id} />
            <label className="field">
              <span className="label">عنوان الفصل</span>
              <input className="input" name="title" required placeholder="مثال: مقدمة وقوانين" />
            </label>
            <label className="field">
              <span className="label">وقت البداية بالثواني</span>
              <input className="input" name="startSeconds" type="number" min="0" defaultValue="0" dir="ltr" required />
            </label>
            <button className="btn btn-ghost btn-block" type="submit">
              <Plus width={15} height={15} />
              ضيف فصل
            </button>
          </form>
        </div>

        <div className="form-card">
          <h2>أسئلة داخل الفيديو</h2>
          <p className="small muted">السؤال بيوقف الفيديو عند الثانية دي، وبيظهر للطالب مرة واحدة — بعد ما يجاوب مابيشوفهوش تاني.</p>
          {questions.length ? (
            <div className="stack-8" style={{ marginBottom: 12 }}>
              {questions.map((question) => (
                <div className="row" key={question.id} style={{ justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    <span className="mono small">{fmtMinutes(question.atSeconds / 60)}</span> — {question.text}
                  </span>
                  <form action={lessonQuestionDelete}>
                    <input type="hidden" name="id" value={question.id} />
                    <input type="hidden" name="back" value={`/admin/courses/${id}/lessons/${lesson.id}`} />
                    <button className="btn btn-quiet btn-sm" type="submit">شيل</button>
                  </form>
                </div>
              ))}
            </div>
          ) : <p className="small muted">مفيش أسئلة لسه.</p>}
          <form action={lessonQuestionCreate} className="stack-8">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="courseId" value={id} />
            <label className="field">
              <span className="label">نص السؤال</span>
              <input className="input" name="text" required />
            </label>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {[1, 2, 3, 4].map((n) => (
                <label className="field" key={n} style={{ flex: '1 1 120px' }}>
                  <span className="label">اختيار {n}</span>
                  <input className="input" name={`opt${n}`} required={n <= 2} />
                </label>
              ))}
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label className="field" style={{ flex: '0 1 140px' }}>
                <span className="label">الإجابة الصح</span>
                <select className="select" name="correctIndex" defaultValue="0">
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n - 1}>اختيار {n}</option>
                  ))}
                </select>
              </label>
              <label className="field" style={{ flex: '0 1 160px' }}>
                <span className="label">تظهر عند ثانية</span>
                <input className="input" name="atSeconds" type="number" min="0" defaultValue="30" dir="ltr" required />
              </label>
            </div>
            <label className="field">
              <span className="label">شرح الإجابة (اختياري)</span>
              <input className="input" name="explanation" />
            </label>
            <button className="btn btn-ghost btn-block" type="submit">
              <Plus width={15} height={15} />
              ضيف سؤال
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
