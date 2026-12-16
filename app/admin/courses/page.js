import { prisma } from '@/lib/db';
import { courseCreate } from '@/lib/actions/admin-content';
import { GRADES, gradeLabel, money, num } from '@/lib/format';
import Flash from '@/components/Flash';
import { BookOpen, Pencil, Plus } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminCoursesPage({ searchParams }) {
  const params = await searchParams;

  const courses = await prisma.course.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: { _count: { select: { lessons: true, exams: true, enrollments: true } } },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الكورسات</h1>
          <p>كل كورس بيتبني على صف، وممكن تحدد له مسار اختياري.</p>
        </div>
      </div>

      <Flash ok={params?.ok} err={params?.err} />

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الكورس</th>
                <th>الصف</th>
                <th>دروس</th>
                <th>امتحانات</th>
                <th>طلاب</th>
                <th>السعر</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {courses.length ? (
                courses.map((course) => (
                  <tr key={course.id}>
                    <td>
                      <a href={`/admin/courses/${course.id}`} style={{ fontWeight: 600 }}>
                        {course.title}
                      </a>
                      {course.track ? <div className="small muted">{course.track}</div> : null}
                    </td>
                    <td className="small">{course.grade ? gradeLabel(course.grade) : '—'}</td>
                    <td className="num">{course._count.lessons}</td>
                    <td className="num">{course._count.exams}</td>
                    <td className="num">{course._count.enrollments}</td>
                    <td className="num">{course.price ? num(course.price) : '—'}</td>
                    <td>
                      <span className={`chip ${course.isPublished ? 'chip-teal' : ''}`}>
                        {course.isPublished ? 'منشور' : 'مسودّة'}
                      </span>
                    </td>
                    <td>
                      <div className="actions">
                        <a className="btn btn-quiet" href={`/admin/courses/${course.id}`}>
                          <Pencil width={14} height={14} />
                          تعديل
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="small muted">
                    مفيش كورسات لسه.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>كورس جديد</h2>
          <p>اكتب الأساسيات، وبعدها تضيف الدروس والامتحانات من صفحة الكورس.</p>

          <form action={courseCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">
                  اسم الكورس <span className="req">*</span>
                </span>
                <input className="input" name="title" required placeholder="كيمياء تانية ثانوي — الترم الأول" />
              </label>

              <label className="field">
                <span className="label">الصف</span>
                <select className="select" name="grade" defaultValue="2">
                  {GRADES.map((grade) => (
                    <option key={grade.value} value={grade.value}>
                      {grade.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="label">المسار (اختياري)</span>
                <input className="input" name="track" placeholder="مسار الهندسة وعلوم الحاسبات" />
              </label>

              <label className="field full">
                <span className="label">وصف قصير</span>
                <input className="input" name="subtitle" placeholder="سطر واحد بيظهر تحت اسم الكورس" />
              </label>

              <label className="field full">
                <span className="label">وصف الكورس</span>
                <textarea className="textarea" name="description" placeholder="الكورس بيغطي إيه، ولمين؟" />
              </label>

              <label className="field">
                <span className="label">السعر (ج.م)</span>
                <input className="input" name="price" type="number" min="0" step="50" defaultValue="0" dir="ltr" />
                <span className="hint">0 = مجاني</span>
              </label>

              <label className="field">
                <span className="label">لون الكورس</span>
                <select className="select" name="accent" defaultValue="blue">
                  <option value="blue">أزرق</option>
                  <option value="cyan">سماوي</option>
                  <option value="gold">ذهبي</option>
                  <option value="violet">بنفسجي</option>
                </select>
              </label>

              <label className="field">
                <span className="label">الترتيب</span>
                <input className="input" name="sortOrder" type="number" defaultValue="0" dir="ltr" />
              </label>

              <label className="check" style={{ marginTop: 26 }}>
                <input type="checkbox" name="isPublished" />
                <span>نشر الكورس على الموقع</span>
              </label>
            </div>

            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                إنشاء الكورس
              </button>
              <a className="btn btn-quiet" href="/admin/courses">
                إلغاء
              </a>
            </div>
          </form>
        </div>
      </div>

      {courses.length ? (
        <p className="small muted" style={{ marginTop: 16 }}>
          <BookOpen width={14} height={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> إجمالي{' '}
          {num(courses.length)} كورس · {num(courses.reduce((sum, course) => sum + course._count.lessons, 0))} درس.
        </p>
      ) : null}
    </>
  );
}
