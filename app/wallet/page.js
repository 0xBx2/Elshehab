import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { fmtDateTime, fmtPhone, num } from '@/lib/format';
import { balanceOf } from '@/lib/actions/wallet';
import { TopupForm } from '@/components/wallet/Forms';
import { ArrowLeft, Ticket } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'محفظتي', robots: { index: false, follow: false } };

export default async function WalletPage() {
  const user = await requireUser('/wallet');

  const [settings, balance, entries, requests] = await Promise.all([
    getSettings(),
    balanceOf(user.id),
    prisma.walletEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 40 }),
    prisma.topupRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);

  const statusLabel = { pending: 'تحت المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض' };
  const statusChip = { pending: '', approved: 'chip-teal', rejected: 'chip-danger' };

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">محفظتي</span>
          <h1>رصيدك: {num(balance)} ج.م</h1>
          <p>كل حركة في المحفظة مسجلة: شحن، شراء حصة، أو تعديل من الأستاذ.</p>
        </div>
      </div>

      <section className="section-tight">
        <div className="wrap dash-grid">
          <div>
            <div className="panel">
              <div className="panel-head">
                <h2>حركات الرصيد</h2>
                <span className="mono">{num(entries.length)} حركة</span>
              </div>
              <div className="panel-body">
                {entries.length ? (
                  entries.map((entry) => (
                    <div className="result-row" key={entry.id}>
                      <span className="name">
                        <b>{entry.reason || entry.kind}</b>
                        <span>{fmtDateTime(entry.createdAt)}</span>
                      </span>
                      <span className={`score-pill ${entry.amount >= 0 ? 'pass' : 'fail'}`} style={{ direction: 'ltr' }}>
                        {entry.amount > 0 ? '+' : ''}{num(entry.amount)}
                      </span>
                      <a className="btn btn-quiet btn-sm" href={`/wallet/receipt/${entry.id}`}>إيصال</a>
                    </div>
                  ))
                ) : (
                  <p className="small muted">مفيش حركات لسه.</p>
                )}
              </div>
            </div>

            <div className="panel" style={{ marginTop: 22 }}>
              <div className="panel-head">
                <h2>طلبات الشحن</h2>
                <span className="mono">{num(requests.length)}</span>
              </div>
              <div className="panel-body">
                {requests.length ? (
                  requests.map((request) => (
                    <div className="result-row" key={request.id}>
                      <span className="name">
                        <b>{num(request.amount)} ج.م</b>
                        <span>{request.reference} · {fmtDateTime(request.createdAt)}</span>
                      </span>
                      <span className={`chip ${statusChip[request.status] || ''}`}>
                        {statusLabel[request.status] || request.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="small muted">مفيش طلبات شحن.</p>
                )}
              </div>
            </div>
          </div>

          <aside>
            <div className="panel">
              <div className="panel-head">
                <h2>اشحن رصيدك</h2>
                <span className="mono">شحن رصيد</span>
              </div>
              <div className="panel-body">
                <p className="small muted" style={{ marginBottom: 14, lineHeight: 1.9 }}>
                  حوّل على {settings.vodafoneCash ? fmtPhone(settings.vodafoneCash) : 'رقم فودافون كاش بتاع الأستاذ'}،
                  وبعدها ارفع الطلب هنا مع صورة التحويل.
                </p>
                <TopupForm />
              </div>
            </div>

            <a className="btn btn-ghost btn-block" href="/courses" style={{ marginTop: 14 }}>
              <ArrowLeft width={15} height={15} />
              تصفح الدروس
            </a>
          </aside>
        </div>
      </section>
    </>
  );
}
