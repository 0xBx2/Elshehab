import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { adminCreate } from '@/lib/actions/admin-people';
import { fmtDate, fmtDateTime, fmtPhone } from '@/lib/format';
import Flash from '@/components/Flash';
import { Plus, Shield } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminAdminsPage({ searchParams }) {
  const params = await searchParams;
  const me = await getCurrentUser();

  const admins = await prisma.user.findMany({
    where: { role: { not: 'student' } },
    orderBy: { createdAt: 'asc' },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>حسابات الإدارة</h1>
          <p>أي حساب هنا بيقدر يدخل لوحة التحكم. الأدوار دلوقتي: أدمن وطالب.</p>
        </div>
      </div>

      <Flash ok={params?.ok} err={params?.err} />

      <div className="admin-split">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الاسم</th>
                <th>الموبايل</th>
                <th>البريد</th>
                <th>الدور</th>
                <th>آخر دخول</th>
                <th>تاريخ الإنشاء</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => (
                <tr key={admin.id}>
                  <td style={{ fontWeight: 600 }}>
                    {admin.name}
                    {me?.id === admin.id ? <span className="chip chip-ember" style={{ marginInlineStart: 8 }}>أنت</span> : null}
                  </td>
                  <td className="mono">{fmtPhone(admin.phone)}</td>
                  <td className="small mono">{admin.email || '—'}</td>
                  <td>
                    <span className="chip chip-teal">
                      <Shield width={13} height={13} />
                      {admin.role === 'admin' ? 'أدمن' : admin.role}
                    </span>
                  </td>
                  <td className="small">{admin.lastLoginAt ? fmtDateTime(admin.lastLoginAt) : '—'}</td>
                  <td className="small">{fmtDate(admin.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="form-card">
          <h2>إضافة حساب إداري</h2>
          <p>الحساب بيدخل على /admin بنفس الرقم وكلمة السر.</p>

          <form action={adminCreate}>
            <div className="form-grid">
              <label className="field full">
                <span className="label">
                  الاسم <span className="req">*</span>
                </span>
                <input className="input" name="name" required />
              </label>

              <label className="field">
                <span className="label">
                  الموبايل <span className="req">*</span>
                </span>
                <input className="input" name="phone" dir="ltr" placeholder="01xxxxxxxxx" required />
              </label>

              <label className="field">
                <span className="label">البريد (اختياري)</span>
                <input className="input" name="email" dir="ltr" />
              </label>

              <label className="field full">
                <span className="label">
                  كلمة السر <span className="req">*</span>
                </span>
                <input className="input" name="password" dir="ltr" placeholder="8 حروف على الأقل" required />
              </label>

              <label className="field full">
                <span className="label">الدور</span>
                <select className="select" name="role" defaultValue="admin">
                  <option value="admin">أدمن — كل الصلاحيات</option>
                </select>
              </label>
            </div>

            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                <Plus width={16} height={16} />
                إنشاء الحساب
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
