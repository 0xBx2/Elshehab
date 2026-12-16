import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import {
  courseDelete,
  courseUpdate,
  examCreate,
  lessonCreate,
  lessonDelete,
  materialCreateLink,
  materialDelete,
} from '@/lib/actions/admin-content';
import { GRADES, fmtMinutes, fileSize, money, num } from '@/lib/format';
import { ArrowLeft, Clipboard, FileText, Plus, Trash, Upload, Video } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminCoursePage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;

  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      lessons: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: { _count: { select: { materials: true, progress: true } } },
      },
      materials: { where: { lessonId: null }, orderBy: { sortOrder: 'asc' } },
      exams: { orderBy: { createdAt: 'asc' }, include: { _count: { select: { questions: true, attempts: true } } } },
      _count: { select: { enrollments: true } },
    },
  });

  if (!course) notFound();

  const back = `/admin/courses/${course.id}`;
  const totalMinutes = course.lessons.reduce((sum, lesson) => sum + (lesson.duration || 0), 0);

  return (
    <>
      {query?.ok ? <p className="form-ok">{query.ok}</p> : null}
      {query?.err ? <p className="form-err">{query.err}</p> : null}

      <div className="admin-head">
        <div>
          <a className="small muted row" href="/admin/courses" style={{ marginBottom: 6 }}>
            <ArrowLeft width={14} height={14} />
            كل الدروس
          </a>
          <h1>{course.title}</h1>
          <p>
            {num(course.lessons.length)} حصة · {num(course._count.enrollments)} طالب مشترك ·{' '}
            {course.isPublished ? 'منشور' : 'مسودّة'}
          </p>
        </div>
        <div className="row">
          <a className="btn btn-ghost btn-sm" href={`/courses/${course.id}`} target="_blank" rel="noopener noreferrer">
            معاينة
          </a>
          <form action={courseDelete}>
            <input type="hidden" name="id" value={course.id} />
            <button className="btn btn-danger btn-sm" type="submit">
              <Trash width={15} height={15} />
              حذف الدرس
            </button>
          </form>
        </div>
      </div>

      <div className="admin-split">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h2>الحصص</h2>
              <span className="mono">
                {num(course.lessons.length)} حصة · {fmtMinutes(totalMinutes) || '—'}
              </span>
            </div>

            <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>الحصة</th>
                    <th>الفيديو</th>
                    <th>مذكرات</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {course.lessons.length ? (
                    course.lessons.map((lesson, index) => (
                      <tr key={lesson.id}>
                        <td className="num">{String(index + 1).padStart(2, '0')}</td>
                        <td>
                          <a href={`/admin/courses/${course.id}/lessons/${lesson.id}`} style={{ fontWeight: 600 }}>
                            {lesson.title}
                          </a>
                          <div className="small muted">
                            {lesson.duration ? fmtMinutes(lesson.duration) : 'بدون مدة'}
                            {lesson.isFree ? ' · حصة مفتوح' : ''}
                          </div>
                        </td>
                        <td>
                          {lesson.videoFile ? (
                            <span className="chip chip-teal">مرفوع</span>
                          ) : lesson.videoUrl ? (
                            <span className="chip">لينك</span>
                          ) : (
                            <span className="chip chip-danger">ناقص</span>
                          )}
                        </td>
                        <td className="num">{lesson._count.materials}</td>
                        <td>
                          <div className="actions">
                            <a className="btn btn-quiet" href={`/admin/courses/${course.id}/lessons/${lesson.id}`}>
                              تعديل
                            </a>
                            <form action={lessonDelete}>
                              <input type="hidden" name="id" value={lesson.id} />
                              <input type="hidden" name="courseId" value={course.id} />
                              <button className="btn btn-quiet" type="submit" aria-label="حذف الحصة">
                                <Trash width={14} height={14} />
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="small muted">
                        مفيش حصص لسه. ضيف أول حصة من الفورم اللي جنب.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-head">
              <h2>امتحانات الدرس</h2>
              <span className="mono">{num(course.exams.length)} امتحانات</span>
            </div>
            <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>الامتحان</th>
                    <th>أسئلة</th>
                    <th>محاولات</th>
                    <th>الحالة</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {course.exams.length ? (
                    course.exams.map((exam) => (
                      <tr key={exam.id}>
                        <td>
                          <a href={`/admin/exams/${exam.id}`} style={{ fontWeight: 600 }}>
                            {exam.title}
                          </a>
                        </td>
                        <td className="num">{exam._count.questions}</td>
                        <td className="num">{exam._count.attempts}</td>
                        <td>
                          <span className={`chip ${exam.isPublished ? 'chip-teal' : ''}`}>
                            {exam.isPublished ? 'منشور' : 'مسودّة'}
                          </span>
                        </td>
                        <td>
                          <div className="actions">
                            <a className="btn btn-quiet" href={`/admin/exams/${exam.id}`}>
                              تعديل
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="small muted">
                        مفيش امتحانات على الدرس ده.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-head">
              <h2>مذكرات الدرس (عامة)</h2>
              <span className="mono">{num(course.materials.length)} مذكرة</span>
            </div>
            <div className="panel-body">
              {course.materials.length ? (
                course.materials.map((material) => (
                  <div className="file-row" key={material.id}>
                    <FileText width={18} height={18} />
                    <span className="meta">
                      <b>{material.title}</b>
                      <span>
                        {material.fileName ? `PDF · ${fileSize(material.fileSize)}` : material.externalUrl}
                      </span>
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
                <p className="small muted">مفيش مذكرات عامة على الدرس.</p>
              )}

              <hr className="divider" />

              <form action={`/api/admin/upload?kind=material&courseId=${course.id}&back=${encodeURIComponent(back)}`} method="post" encType="multipart/form-data">
                <div className="form-grid">
                  <label className="field">
                    <span className="label">رفع ملف PDF</span>
                    <input className="input" type="file" name="file" accept=".pdf,.zip,.doc,.docx" required />
                  </label>
                  <div className="field" style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button className="btn btn-dark btn-block" type="submit">
                      <Upload width={16} height={16} />
                      رفع
                    </button>
                  </div>
                </div>
              </form>

              <hr className="divider" />

              <form action={materialCreateLink}>
                <input type="hidden" name="courseId" value={course.id} />
                <input type="hidden" name="back" value={back} />
                <div className="form-grid">
                  <label className="field">
                    <span className="label">أو لينك خارجي</span>
                    <input className="input" name="title" placeholder="اسم المذكرة" required />
                  </label>
                  <label className="field">
                    <span className="label">اللينك</span>
                    <input className="input" name="externalUrl" placeholder="https://..." dir="ltr" required />
                  </label>
                </div>
                <div className="form-actions">
                  <button className="btn btn-ghost btn-sm" type="submit">
                    <Plus width={15} height={15} />
                    إضافة لينك
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>

        <div>
          <div className="form-card">
            <h2>بيانات الدرس</h2>
            <p>أي تعديل هنا بيظهر على الموقع فورًا بعد الحفظ.</p>

            <form action={courseUpdate}>
              <input type="hidden" name="id" value={course.id} />
              <div className="form-grid">
                <label className="field full">
                  <span className="label">اسم الدرس</span>
                  <input className="input" name="title" defaultValue={course.title} required />
                </label>

                <label className="field">
                  <span className="label">الصف</span>
                  <select className="select" name="grade" defaultValue={course.grade || '2'}>
                    {GRADES.map((grade) => (
                      <option key={grade.value} value={grade.value}>
                        {grade.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="label">المسار</span>
                  <input className="input" name="track" defaultValue={course.track || ''} />
                </label>

                <label className="field full">
                  <span className="label">وصف قصير</span>
                  <input className="input" name="subtitle" defaultValue={course.subtitle || ''} />
                </label>

                <label className="field full">
                  <span className="label">الوصف</span>
                  <textarea className="textarea" name="description" defaultValue={course.description || ''} />
                </label>

                <label className="field">
                  <span className="label">السعر</span>
                  <input className="input" name="price" type="number" min="0" defaultValue={course.price} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">اللون</span>
                  <select className="select" name="accent" defaultValue={course.accent}>
                    <option value="blue">أزرق</option>
                    <option value="cyan">سماوي</option>
                    <option value="gold">ذهبي</option>
                    <option value="violet">بنفسجي</option>
                  </select>
                </label>

                <label className="field">
                  <span className="label">الترتيب</span>
                  <input className="input" name="sortOrder" type="number" defaultValue={course.sortOrder} dir="ltr" />
                </label>

                <label className="check" style={{ marginTop: 26 }}>
                  <input type="checkbox" name="isPublished" defaultChecked={course.isPublished} />
                  <span>منشور</span>
                </label>
              </div>

              <div className="form-actions">
                <button className="btn btn-primary" type="submit">
                  حفظ
                </button>
                <span className="small muted">السعر الحالي: {money(course.price)}</span>
              </div>
            </form>
          </div>

          <div className="form-card" style={{ marginTop: 18 }}>
            <h2>إضافة حصة</h2>
            <p>الحصة بيتضاف في آخر الدرس، وتقدر تعدّله بعد كده.</p>

            <form action={lessonCreate}>
              <input type="hidden" name="courseId" value={course.id} />
              <div className="form-grid">
                <label className="field full">
                  <span className="label">
                    عنوان الحصة <span className="req">*</span>
                  </span>
                  <input className="input" name="title" required placeholder="الحصة الأول: مقدمة" />
                </label>

                <label className="field full">
                  <span className="label">ملخص</span>
                  <input className="input" name="summary" placeholder="سطر عن الحصة" />
                </label>

                <label className="field full">
                  <span className="label">لينك الفيديو (يوتيوب)</span>
                  <input className="input" name="videoUrl" placeholder="https://youtu.be/..." dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">المدة (دقايق)</span>
                  <input className="input" name="duration" type="number" min="0" dir="ltr" />
                </label>

                <label className="check" style={{ marginTop: 26 }}>
                  <input type="checkbox" name="isFree" />
                  <span>حصة مفتوح للجميع</span>
                </label>
              </div>

              <div className="form-actions">
                <button className="btn btn-dark" type="submit">
                  <Video width={16} height={16} />
                  إضافة الحصة
                </button>
              </div>
            </form>
          </div>

          <div className="form-card" style={{ marginTop: 18 }}>
            <h2>إضافة امتحان</h2>
            <p>بعد الإنشاء تقدر تضيف الأسئلة والدرجات.</p>

            <form action={examCreate}>
              <input type="hidden" name="courseId" value={course.id} />
              <div className="form-grid">
                <label className="field full">
                  <span className="label">
                    اسم الامتحان <span className="req">*</span>
                  </span>
                  <input className="input" name="title" required placeholder="امتحان الحصة الأول" />
                </label>

                <label className="field">
                  <span className="label">المدة (دقايق)</span>
                  <input className="input" name="durationMinutes" type="number" min="1" defaultValue="30" dir="ltr" />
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
                <button className="btn btn-ghost" type="submit">
                  <Clipboard width={16} height={16} />
                  إنشاء الامتحان
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
