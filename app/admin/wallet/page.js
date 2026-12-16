import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { adminAdjustBalance, approveTopup, rejectTopup } from '@/lib/actions/wallet';
import { balanceOf } from '@/lib/actions/wallet';
import { audit } from '@/lib/audit';
import { fmtDateTime, fmtPhone, num } from '@/lib/format';
import { Check, Close, Plus } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminWalletPage({ searchParams }) {
  const params = await searchParams;
  const viewer = await getCurrentUser();

  const [pending, recent, students] = await Promise.all([
    prisma.topupRequest.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true, phone: true, guardianPhone: true } } },
    }),
    prisma.walletEntry.findMany({ orderBy: { createdAt: 'desc' }, take: 30, include: { user: { select: { name: true, phone: true } } } }),
    prisma.user.findMany({ where: { role: 'student' }, orderBy: { name: 'asc' }, take: 300, select: { id: true, name: true, phone: true } }),
  ]);

  const balances = await Promise.all(students.map(async (student) => ({ ...student, balance: await balanceOf(student.id) })));

  await audit({ actor: viewer, action: 'admin.view_wallet', targetType: 'wallet_queue', meta: `${pending.length} طلب معلّق` });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>المحفظة</h1>
          <p>طلبات الشحن المعلّقة، وإيداع أو خصم مباشر لحساب أي طالب.</p>
        </div>
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <a className="btn btn-quiet btn-sm" href="/admin/wallet/report">تقرير المحفظة بفترة</a>
        <a className="btn btn-quiet btn-sm" href="/api/admin/students">تصدير الطلاب CSV</a>
        <a className="btn btn-quiet btn-sm" href="/admin/wallet/reconcile">مطابقة المحفظة</a>
      </div>

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-head">
          <h2>طلبات شحن معلّقة</h2>
          <span className="mono">{num(pending.length)} مستنية</span>
        </div>
        <div className="panel-body">
          {pending.length ? (
            pending.map((request) => (
              <div className="file-row" key={request.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="meta">
                  <b>{request.user.name} — {num(request.amount)} ج.م</b>
                  <span>
                    {request.reference} · {fmtPhone(request.user.phone)} · {fmtDateTime(request.createdAt)}
                  </span>
                </span>
                {request.screenshot ? (
                  <a className="btn btn-quiet" href={`/api/media/topup/${request.id}`} target="_blank" rel="noopener noreferrer">
                    صورة التحويل
                  </a>
                ) : null}
                <form action={approveTopup}>
                  <input type="hidden" name="id" value={request.id} />
                  <button className="btn btn-primary btn-sm" type="submit">
                    <Check width={14} height={14} />
                    موافقة
                  </button>
                </form>
                <form action={rejectTopup}>
                  <input type="hidden" name="id" value={request.id} />
                  <button className="btn btn-danger btn-sm" type="submit">
                    <Close width={14} height={14} />
                    رفض
                  </button>
                </form>
              </div>
            ))
          ) : (
            <p className="small muted">مفيش طلبات معلّقة.</p>
          )}
        </div>
      </div>

      <div className="admin-split">
        <div className="panel">
          <div className="panel-head">
            <h2>آخر حركات المحفظة</h2>
            <span className="mono">{num(recent.length)}</span>
          </div>
          <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>الحركة</th>
                  <th>السبب</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {recent.length ? (
                  recent.map((entry) => (
                    <tr key={entry.id}>
                      <td className="small">{entry.user.name}</td>
                      <td className="num" style={{ color: entry.amount >= 0 ? 'var(--ok-ink)' : 'var(--danger-ink)' }}>
                        {entry.amount > 0 ? '+' : ''}{num(entry.amount)}
                      </td>
                      <td className="small muted">{entry.reason || entry.kind}</td>
                      <td className="small">{fmtDateTime(entry.createdAt)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="small muted">مفيش حركات.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="form-card">
          <h2>إيداع أو خصم مباشر</h2>
          <p>للطلاب اللي بيبعتوا على واتساب بس. الحركة بتتسجل باسمك في سجل الإدارة.</p>

          <form action={adminAdjustBalance}>
            <label className="field">
              <span className="label">الطالب</span>
              <select className="select" name="userId" required>
                {balances.map((student) => (
                  <option key={student.id} value={student.id}>
                    {`${student.name} — ${fmtPhone(student.phone)}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="label">المبلغ (سالب = خصم)</span>
              <input className="input" name="amount" type="number" step="10" required dir="ltr" placeholder="100" />
            </label>

            <label className="field">
              <span className="label">السبب</span>
              <input className="input" name="reason" placeholder="تحويل فودافون كاش — رقم العملية" required />
            </label>

            <button className="btn btn-primary btn-block" type="submit" style={{ marginTop: 14 }}>
              <Plus width={16} height={16} />
              تسجيل الحركة
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
