import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { enrollmentDelete, studentEnroll, studentResetPassword, studentUpdate, studentVerify, studentsBulk } from '@/lib/actions/admin-people';
import BulkBar, { BulkCheckbox } from '@/components/admin/BulkStudents';
import { verifyState } from '@/lib/verify-gate';
import { GRADES, fmtDate, fmtDateTime, fmtPhone, gradeLabel, num } from '@/lib/format';
import { Check, Search, Trash } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminStudentsPage({ searchParams }) {
  const params = await searchParams;
  const term = String(params?.q || '').trim();
  const viewer = await getCurrentUser();

  // فلاتر إضافية على البحث: الصف، حالة الحساب، وجود اشتراك ساري، والترتيب
  const grade = GRADES.some((row) => row.value === String(params?.grade || '')) ? String(params.grade) : '';
  const status = ['active', 'inactive'].includes(String(params?.status || '')) ? String(params.status) : '';
  const enrolled = ['yes', 'no'].includes(String(params?.enrolled || '')) ? String(params.enrolled) : '';
  const sort = ['newest', 'oldest', 'name', 'lastLogin'].includes(String(params?.sort || '')) ? String(params.sort) : 'newest';
  const now = new Date();
  const activeEnrollment = { some: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } };

  const orderBy = sort === 'name'
    ? { name: 'asc' }
    : sort === 'oldest'
      ? { createdAt: 'asc' }
      : sort === 'lastLogin'
        ? { lastLoginAt: 'desc' }
        : { createdAt: 'desc' };

  const filters = [];
  if (term) {
    filters.push({ OR: [{ name: { contains: term } }, { phone: { contains: term } }, { email: { contains: term } }] });
  }
  if (grade) filters.push({ grade });
  if (status === 'active') filters.push({ isActive: true });
  if (status === 'inactive') filters.push({ isActive: false });
  if (enrolled === 'yes') filters.push({ enrollments: activeEnrollment });
  if (enrolled === 'no') filters.push({ NOT: { enrollments: activeEnrollment } });

  const students = await prisma.user.findMany({
    where: { role: 'student', ...(filters.length ? { AND: filters } : {}) },
    orderBy,
    take: 200,
    include: {
      enrollments: { include: { course: { select: { id: true, title: true } } } },
      redemptions: { orderBy: { createdAt: 'desc' }, take: 10, include: { code: { select: { code: true } } } },
      attempts: {
        where: { status: 'submitted' },
        orderBy: { submittedAt: 'desc' },
        take: 10,
        include: { exam: { select: { id: true, title: true, passScore: true } } },
      },
      _count: { select: { attempts: true } },
    },
  });

  const courses = await prisma.course.findMany({ orderBy: { title: 'asc' }, select: { id: true, title: true } });

  // تسجيل إن الأدمن شاف بيانات طلاب (مين شاف إيه وامتى)
  await audit({
    actor: viewer,
    action: 'admin.view_students',
    targetType: 'student_list',
    meta: term ? `بحث: ${term} — ${students.length} نتيجة` : `كل الطلاب — ${students.length}`,
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الطلاب</h1>
          <p>
            {num(students.length)} طالب
            {term ? ` مطابق لـ «${term}»` : ''}
            {grade ? ` · ${gradeLabel(grade)}` : ''}
            {status ? ` · ${status === 'active' ? 'حساب نشط' : 'حساب موقوف'}` : ''}
            {enrolled ? ` · ${enrolled === 'yes' ? 'عليه اشتراك ساري' : 'من غير اشتراك ساري'}` : ''}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <a className="btn btn-quiet btn-sm" href="/api/admin/students">تصدير CSV</a>
          <a className="btn btn-quiet btn-sm" href="/admin/students/import">استيراد CSV</a>
        </div>
      </div>

      <form action="/admin/students" method="get" className="students-filter">
        <input className="input" name="q" defaultValue={term} placeholder="اسم أو رقم أو بريد" />
        <select className="select" name="grade" defaultValue={grade}>
          <option value="">كل الصفوف</option>
          {GRADES.map((row) => (<option key={row.value} value={row.value}>{row.short}</option>))}
        </select>
        <select className="select" name="status" defaultValue={status}>
          <option value="">كل الحسابات</option>
          <option value="active">نشط</option>
          <option value="inactive">موقوف</option>
        </select>
        <select className="select" name="enrolled" defaultValue={enrolled}>
          <option value="">اشتراك أو بدون</option>
          <option value="yes">عليه اشتراك ساري</option>
          <option value="no">من غير اشتراك ساري</option>
        </select>
        <select className="select" name="sort" defaultValue={sort}>
          <option value="newest">الأحدث تسجيلًا</option>
          <option value="oldest">الأقدم تسجيلًا</option>
          <option value="name">بالاسم</option>
          <option value="lastLogin">آخر دخول</option>
        </select>
        <button className="btn btn-ghost btn-sm" type="submit">
          <Search width={15} height={15} />
          طبّق
        </button>
        {term || grade || status || enrolled || sort !== 'newest' ? (
          <a className="btn btn-quiet btn-sm" href="/admin/students">مسح الفلاتر</a>
        ) : null}
      </form>

      {students.length ? (
        <>
          {/* فورم العمليات الجماعية لوحده: لو غلّفنا الصفوف، كل فورم جوه الصف بيتلغي
              (form جوه form غير صالح في HTML) وأزرار الصف بتبقى بتعمل العملية الجماعية */}
          <form id="students-bulk" action={studentsBulk}>
            <BulkBar courses={courses} />
          </form>
          <div className="stack-12">
        {students.map((student) => (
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
                <BulkCheckbox id={student.id} />
                <b style={{ fontSize: 14.5 }}>{student.name}</b>
                <span className="mono small muted">{fmtPhone(student.phone)}</span>
                {student.guardianPhone ? (
                  <span className="small muted">ولي الأمر: <span className="mono">{fmtPhone(student.guardianPhone)}</span></span>
                ) : null}
                {student.grade ? <span className="chip">{gradeLabel(student.grade)}</span> : null}
                {verifyState(student) === 'email' ? <span className="chip chip-teal">متأكد بالبريد</span> : null}
                {verifyState(student) === 'admin' ? <span className="chip chip-gold">متأكد بواسطة الأدمن</span> : null}
                {verifyState(student) === 'none' ? <span className="chip chip-danger">مش متأكد</span> : null}
                <span className="chip chip-teal">{student.enrollments.length} درس</span>
                {!student.isActive ? <span className="chip chip-danger">موقوف</span> : null}
                <span className="small muted" style={{ marginInlineStart: 'auto' }}>
                  {fmtDate(student.createdAt)}
                </span>
              </summary>

              <div style={{ padding: '0 18px 18px', borderTop: '1px solid var(--line)' }}>
                <div className="verify-row">
                  <div>
                    <b style={{ fontSize: 14 }}>تأكيد الحساب</b>
                    <p className="small muted" style={{ marginTop: 4 }}>
                      {verifyState(student) === 'email'
                        ? 'الحساب متأكد إنه فتح لينك التأكيد اللي اتبعت على بريده.'
                        : verifyState(student) === 'admin'
                          ? `الحساب متأكد يدويًا من الأدمن${student.verifiedAt ? ' في ' + fmtDateTime(student.verifiedAt) : ''}. مفيش بريد اتأكد.`
                          : 'الحساب لسه مش متأكد — مش هيقدر يفعّل كود أو يشتري لحد ما يتأكد.'}
                    </p>
                  </div>
                  <form action={studentVerify}>
                    <input type="hidden" name="id" value={student.id} />
                    {verifyState(student) === 'none' ? (
                      <button className="btn btn-primary btn-sm" type="submit">
                        <Check width={15} height={15} />
                        أكّد الحساب يدويًا
                      </button>
                    ) : (
                      <>
                        <input type="hidden" name="mode" value="clear" />
                        <button className="btn btn-ghost btn-sm" type="submit">إلغاء التأكيد</button>
                      </>
                    )}
                  </form>
                </div>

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
                          <span className="label">كود ولي الأمر</span>
                          <input className="input mono" value={student.parentCode || '—'} readOnly dir="ltr" />
                        </label>
                        <label className="field">
                          <span className="label">رقم ولي الأمر</span>
                          <input className="input" name="guardianPhone" defaultValue={student.guardianPhone || ''} dir="ltr" />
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

                    <div className="row" style={{ gap: 8, marginTop: 14 }}>
                      <a className="btn btn-quiet btn-sm" href={`/admin/students/${student.id}`}>تحليل الأداء</a>
                    </div>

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
                    <h3 style={{ fontSize: 14, marginBottom: 10 }}>الدروس المفتوحة</h3>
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
                      <p className="small muted">مفيش دروس مفتوحة.</p>
                    )}

                    <h3 style={{ fontSize: 14, margin: '18px 0 10px' }}>الأكواد المفعّلة</h3>
                    {student.redemptions.length ? (
                      student.redemptions.map((redemption) => (
                        <div className="file-row" key={redemption.id}>
                          <span className="meta">
                            <b className="mono">{redemption.code.code}</b>
                            <span>{fmtDate(redemption.createdAt)}</span>
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="small muted">مفيش أكواد اتفعّلت.</p>
                    )}

                    <h3 style={{ fontSize: 14, margin: '18px 0 10px' }}>نتايج الامتحانات</h3>
                    {student.attempts.length ? (
                      student.attempts.map((attempt) => (
                        <div className="result-row" key={attempt.id}>
                          <span className="name">
                            <b>{attempt.exam.title}</b>
                            <span>{fmtDateTime(attempt.submittedAt)}</span>
                          </span>
                          <span className={`score-pill ${attempt.score >= attempt.exam.passScore ? 'pass' : 'fail'}`}>
                            {attempt.score}%
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="small muted">مفيش محاولات مسلّمة.</p>
                    )}

                    <form action={studentEnroll} style={{ marginTop: 12 }}>
                      <input type="hidden" name="userId" value={student.id} />
                      <div className="form-grid">
                        <label className="field full">
                          <span className="label">فتح درس</span>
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
                        فتح الدرس
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </details>
          ))}
          </div>
        </>
      ) : (
        <div className="empty">مفيش طلاب مطابقين للبحث.</div>
      )}
    </>
  );
}
