import { prisma } from '@/lib/db';
import { codeCreate, codeDelete, codeToggle } from '@/lib/actions/admin-people';
import { MAX_PER_PAGE } from '@/lib/code-sheet';
import { GRADES, fmtDate, fmtPhone, formatCode, gradeLabel, num } from '@/lib/format';
import { Plus, Ticket, Trash } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminCodesPage({ searchParams }) {
  const params = await searchParams;
  const newCodes = params?.new ? String(params.new).split(' ').filter(Boolean) : [];

  const [codes] = await Promise.all([
    prisma.code.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        course: { select: { id: true, title: true, grade: true } },
        _count: { select: { redemptions: true } },
      },
    }),
  ]);

  // أسماء الطلاب والحصص اللي الأكواد اتصرفت عليها (بدون علاقات في المخطط)
  const usedByIds = [...new Set(codes.map((code) => code.usedByUserId).filter(Boolean))];
  const usedLessonIds = [...new Set(codes.map((code) => code.usedOnLessonId).filter(Boolean))];
  const [usedUsers, usedLessons] = await Promise.all([
    usedByIds.length
      ? prisma.user.findMany({ where: { id: { in: usedByIds } }, select: { id: true, name: true, phone: true } })
      : Promise.resolve([]),
    usedLessonIds.length
      ? prisma.lesson.findMany({ where: { id: { in: usedLessonIds } }, select: { id: true, title: true } })
      : Promise.resolve([]),
  ]);
  const userById = new Map(usedUsers.map((row) => [row.id, row]));
  const lessonById = new Map(usedLessons.map((row) => [row.id, row]));

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>أكواد الاشتراك</h1>
          <p>الكود مربوط بسنة دراسية، والطالب بيختار الحصة اللي يفتحها بيه. الكود بيتصرف مرة واحدة.</p>
        </div>
      </div>

      {newCodes.length ? (
        <div className="alert alert-ok" style={{ marginBottom: 18 }}>
          <strong>الأكواد الجديدة:</strong>
          <div className="mono" style={{ marginTop: 8, lineHeight: 2, letterSpacing: '0.08em' }}>
            {newCodes.join('  ·  ')}
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            انسخهم وسجّلهم برة المنصة قبل ما تقفل الصفحة.
          </div>
        </div>
      ) : null}

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الكود</th>
                <th>السنة</th>
                <th>الاستخدام</th>
                <th>انتهاء</th>
                <th>الحالة</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {codes.length ? (
                codes.map((code) => {
                  const quota = Number(code.lessonQuota || 0);
                  const exhausted = quota ? code.quotaUsed >= quota : code.uses >= code.maxUses;
                  const expired = code.expiresAt && code.expiresAt.getTime() < Date.now();
                  return (
                    <tr key={code.id}>
                      <td className="mono" style={{ fontWeight: 600, letterSpacing: '0.04em' }} dir="ltr">
                        {formatCode(code.code)}
                        {code.note ? <div className="small muted" dir="rtl">{code.note}</div> : null}
                      </td>
                      <td className="small">
                        {code.year ? gradeLabel(code.year) : code.course?.grade ? gradeLabel(code.course.grade) : '—'}
                        <div className="muted">
                          {code.scope === 'quota'
                            ? `كوتة ${num(quota)} حصص — اتصرف ${num(code.quotaUsed)}`
                            : code.scope === 'year'
                              ? 'حصة من اختيار الطالب'
                              : `درس كامل: ${code.course?.title || '—'}`}
                        </div>
                      </td>
                      <td className="small">
                        {userById.get(code.usedByUserId) ? (
                          <>
                            <b>{userById.get(code.usedByUserId).name}</b>
                            <div className="muted mono" dir="ltr">{fmtPhone(userById.get(code.usedByUserId).phone)}</div>
                            {lessonById.get(code.usedOnLessonId) ? <div className="muted">{lessonById.get(code.usedOnLessonId).title}</div> : null}
                            {code.usedAt ? <div className="muted">{fmtDate(code.usedAt)}</div> : null}
                          </>
                        ) : (
                          <span className="muted">لسه ما استخدمش</span>
                        )}
                      </td>
                      <td className="small">{code.expiresAt ? fmtDate(code.expiresAt) : '—'}</td>
                      <td>
                        {!code.isActive ? (
                          <span className="chip chip-danger">موقوف</span>
                        ) : exhausted ? (
                          <span className="chip">خلص</span>
                        ) : expired ? (
                          <span className="chip chip-danger">منتهي</span>
                        ) : (
                          <span className="chip chip-teal">شغال</span>
                        )}
                      </td>
                      <td>
                        <div className="actions">
                          <form action={codeToggle}>
                            <input type="hidden" name="id" value={code.id} />
                            <input type="hidden" name="activate" value={code.isActive ? '' : '1'} />
                            <button className="btn btn-quiet" type="submit">
                              {code.isActive ? 'إيقاف' : 'تفعيل'}
                            </button>
                          </form>
                          <form action={codeDelete}>
                            <input type="hidden" name="id" value={code.id} />
                            <button className="btn btn-quiet" type="submit" aria-label="حذف">
                              <Trash width={14} height={14} />
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="small muted">
                    مفيش أكواد لسه.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>توليد أكواد</h2>
          <p>اختار الدرس وعدد الأكواد، وحدد تحب تشوفهم في المتصفح ولا تطبعهم ورقة PDF.</p>

          <form action={codeCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">
                  السنة الدراسية <span className="req">*</span>
                </span>
                <select className="select" name="year" required defaultValue="">
                  <option value="" disabled>
                    اختار السنة
                  </option>
                  {GRADES.map((grade) => (
                    <option key={grade.value} value={grade.value}>
                      {grade.label}
                    </option>
                  ))}
                </select>
                <span className="hint">الكود بيفتح حصص من اختيار الطالب في السنة دي، ومحدش من سنة تانية يقدر يستخدمه.</span>
              </label>

              <label className="field">
                <span className="label">عدد الحصص لكل كود</span>
                <input className="input" name="lessons" type="number" min="1" max="20" defaultValue="1" dir="ltr" />
                <span className="hint">1 = كود حصة واحدة. 4 = كود بيفتح 4 حصص للطالب، كل مرة يختار حصة لحد ما الكوتة تخلص.</span>
              </label>

              <label className="field">
                <span className="label">عدد الأكواد</span>
                <input className="input" name="count" type="number" min="1" max="50" defaultValue="1" dir="ltr" />
                <span className="hint">في ورقة PDF: {MAX_PER_PAGE} كود في الصفحة كحد أقصى — الزيادة بتكمل في صفحة تانية.</span>
              </label>

              <div className="field full">
                <span className="label">شكل الناتج</span>
                <div className="output-choice">
                  <label className="output-option">
                    <input type="radio" name="output" value="browser" defaultChecked />
                    <span>
                      <b>في المتصفح</b>
                      <small>الأكواد بتظهر هنا على الشاشة وتنسخها</small>
                    </span>
                  </label>
                  <label className="output-option">
                    <input type="radio" name="output" value="pdf" />
                    <span>
                      <b>ورقة PDF للطباعة</b>
                      <small>كروت صغيرة جاهزة للقص، الكود واللوجو بس</small>
                    </span>
                  </label>
                </div>
              </div>

              <label className="field">
                <span className="label">ينتهي الكود في</span>
                <input className="input" name="expiresAt" type="date" dir="ltr" />
              </label>

              <label className="field full">
                <span className="label">ملاحظة</span>
                <input className="input" name="note" placeholder="مثلاً: دفعة أولى — أحمد" />
              </label>
            </div>

            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                توليد
              </button>
              <span className="small muted">
                <Ticket width={14} height={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {num(codes.length)} كود
              </span>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
