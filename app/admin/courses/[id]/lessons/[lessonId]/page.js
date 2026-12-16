import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { examCreate, lessonDelete, lessonUpdate, materialCreateLink, materialDelete } from '@/lib/actions/admin-content';
import { fmtMinutes, fileSize, videoEmbed } from '@/lib/format';
import Flash from '@/components/Flash';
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

      <Flash ok={query?.ok} err={query?.err} />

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
                      <span>{material.fileName ? `PDF · ${fileSize(material.fileSize)}` : material.externalUrl}</span>
                    </span>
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
    </>
  );
}
