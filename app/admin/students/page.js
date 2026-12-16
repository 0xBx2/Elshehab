import { prisma } from '@/lib/db';
import { enrollmentDelete, studentEnroll, studentResetPassword, studentUpdate } from '@/lib/actions/admin-people';
import { GRADES, fmtDate, fmtPhone, gradeLabel, num } from '@/lib/format';
import Flash from '@/components/Flash';
import { Search, Trash } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminStudentsPage({ searchParams }) {
  const params = await searchParams;
  const term = String(params?.q || '').trim();

  const students = await prisma.user.findMany({
    where: {
      role: 'student',
      ...(term
        ? {
            OR: [
              { name: { contains: term } },
              { phone: { contains: term } },
              { email: { contains: term } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      enrollments: { include: { course: { select: { id: true, title: true } } } },
      _count: { select: { attempts: true } },
    },
  });

  const courses = await prisma.course.findMany({ orderBy: { title: 'asc' }, select: { id: true, title: true } });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الطلاب</h1>
          <p>{num(students.length)} طالب{term ? ` مطابق لـ «${term}»` : ''}.</p>
        </div>
        <form action="/admin/students" method="get" className="row">
          <input className="input" name="q" defaultValue={term} placeholder="اسم أو رقم أو بريد" style={{ width: 240 }} />
          <button className="btn btn-ghost btn-sm" type="submit">
            <Search width={15} height={15} />
            بحث
          </button>
        </form>
      </div>

      <Flash ok={params?.ok} err={params?.err} />

      <div className="stack-12">
        {students.length ? (
          students.map((student) => (
            <details className="panel" key={student.id}>
              <summary
                style={{
                  cursor: 'pointer',
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <b style={{ fontSize: 14.5 }}>{student.name}</b>
                <span className="mono small muted">{fmtPhone(student.phone)}</span>
                {student.grade ? <span className="chip">{gradeLabel(student.grade)}</span> : null}
                <span className="chip chip-teal">{student.enrollments.length} كورس</span>
                {!student.isActive ? <span className="chip chip-danger">موقوف</span> : null}
                <span className="small muted" style={{ marginInlineStart: 'auto' }}>
                  {fmtDate(student.createdAt)}
                </span>
              </summary>

              <div style={{ padding: '0 18px 18px', borderTop: '1px solid var(--line)' }}>
                <div className="admin-split" style={{ marginTop: 16 }}>
                  <div>
                    <h3 style={{ fontSize: 14, marginBottom: 10 }}>بيانات الحساب</h3>
                    <form action={studentUpdate}>
                      <input type="hidden" name="id" value={student.id} />
                      <div className="form-grid">
                        <label className="field">
                          <span className="label">الاسم</span>
                          <input className="input" name="name" defaultValue={student.name} required />
                        </label>
                        <label className="field">
                          <span className="label">الموبايل</span>
                          <input className="input" name="phone" defaultValue={student.phone} dir="ltr" required />
                        </label>
                        <label className="field">
                          <span className="label">البريد</span>
                          <input className="input" name="email" defaultValue={student.email || ''} dir="ltr" />
                        </label>
                        <label className="field">
                          <span className="label">الصف</span>
                          <select className="select" name="grade" defaultValue={student.grade || '3'}>
                            <option value="">بدون</option>
                            {GRADES.map((grade) => (
                              <option key={grade.value} value={grade.value}>
                                {grade.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="check">
                          <input type="checkbox" name="isActive" defaultChecked={student.isActive} />
                          <span>الحساب شغال</span>
                        </label>
                      </div>
                      <div className="form-actions">
                        <button className="btn btn-primary btn-sm" type="submit">
                          حفظ
                        </button>
                      </div>
                    </form>

                    <h3 style={{ fontSize: 14, margin: '18px 0 10px' }}>تغيير كلمة السر</h3>
                    <form action={studentResetPassword} className="row">
                      <input type="hidden" name="id" value={student.id} />
                      <input
                        className="input"
                        name="password"
                        type="text"
                        placeholder="كلمة سر جديدة (8 حروف على الأقل)"
                        dir="ltr"
                        style={{ maxWidth: 280 }}
                        required
                      />
                      <button className="btn btn-ghost btn-sm" type="submit">
                        تعيين
                      </button>
                    </form>
                  </div>

                  <div>
                    <h3 style={{ fontSize: 14, marginBottom: 10 }}>الكورسات المفتوحة</h3>
                    {student.enrollments.length ? (
                      student.enrollments.map((enrollment) => (
                        <div className="file-row" key={enrollment.id}>
                          <span className="meta">
                            <b>{enrollment.course.title}</b>
                            <span>
                              {enrollment.source === 'admin' ? 'فتح يدوي' : 'كود'} ·{' '}
                              {enrollment.expiresAt ? `لحد ${fmtDate(enrollment.expiresAt)}` : 'مفتوح'}
                            </span>
                          </span>
                          <form action={enrollmentDelete}>
                            <input type="hidden" name="id" value={enrollment.id} />
                            <button className="btn btn-quiet" type="submit" aria-label="إلغاء">
                              <Trash width={14} height={14} />
                            </button>
                          </form>
                        </div>
                      ))
                    ) : (
                      <p className="small muted">مفيش كورسات مفتوحة.</p>
                    )}

                    <form action={studentEnroll} style={{ marginTop: 12 }}>
                      <input type="hidden" name="userId" value={student.id} />
                      <div className="form-grid">
                        <label className="field full">
                          <span className="label">فتح كورس</span>
                          <select className="select" name="courseId" required>
                            {courses.map((course) => (
                              <option key={course.id} value={course.id}>
                                {course.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span className="label">مدة (أيام)</span>
                          <input className="input" name="durationDays" type="number" min="0" placeholder="فاضي = مفتوح" dir="ltr" />
                        </label>
                      </div>
                      <button className="btn btn-dark btn-sm" type="submit" style={{ marginTop: 10 }}>
                        فتح الكورس
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </details>
          ))
        ) : (
          <div className="empty">مفيش طلاب مطابقين للبحث.</div>
        )}
      </div>
    </>
  );
}
