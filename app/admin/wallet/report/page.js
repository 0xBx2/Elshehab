import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { fmtDate, fmtDateTime, fmtPhone, money, num } from '@/lib/format';
import { refundPurchase } from '@/lib/actions/wallet';
import { WALLET_KINDS, cairoStart, periodFromQuery } from '@/lib/wallet-report';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تقرير المحفظة — لوحة الإدارة' };

export default async function WalletReportPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const period = periodFromQuery(params);

  const [entries, refunds] = await Promise.all([
    prisma.walletEntry.findMany({
      where: { createdAt: { gte: period.start, lt: period.end } },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, phone: true } } },
    }),
    prisma.walletEntry.findMany({ where: { refType: 'refund_of' }, select: { refId: true } }),
  ]);
  const refunded = new Set(refunds.map((row) => row.refId));

  const byKind = {};
  for (const entry of entries) {
    const row = byKind[entry.kind] || { kind: entry.kind, count: 0, total: 0 };
    row.count += 1;
    row.total += entry.amount;
    byKind[entry.kind] = row;
  }
  const net = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const students = new Set(entries.map((entry) => entry.userId)).size;

  // إجمالي اليوم: بنجمع كل حركات اليوم في سطر واحد
  const byDay = new Map();
  for (const entry of entries) {
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(entry.createdAt);
    const row = byDay.get(key) || { day: key, count: 0, in: 0, out: 0 };
    row.count += 1;
    if (entry.amount > 0) row.in += entry.amount;
    else row.out += entry.amount;
    byDay.set(key, row);
  }
  const days = [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1));

  const csvHref = `/api/admin/wallet-report?from=${period.from}&to=${period.to}`;

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>تقرير المحفظة</h1>
          <p>
            كل حركة في فترة محددة: الشحن، الإيداع والخصم اليدوي، الشراء، والاسترداد. الفترة بتحسب بتوقيت القاهرة.
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href={csvHref}>تصدير CSV</a>
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-body">
          <form className="report-range" action="/admin/wallet/report">
            <label className="field">
              <span className="label">من</span>
              <input className="input" type="date" name="from" defaultValue={period.from} dir="ltr" />
            </label>
            <label className="field">
              <span className="label">إلى</span>
              <input className="input" type="date" name="to" defaultValue={period.to} dir="ltr" />
            </label>
            <button className="btn btn-sm" type="submit">اعرض الفترة</button>
          </form>
          <div className="report-range-quick">
            <Link className="chip" href="/admin/wallet/report">الشهر الحالي</Link>
            <Link className="chip" href={`/admin/wallet/report?from=${period.lastMonthFrom}&to=${period.lastMonthTo}`}>الشهر اللي فات</Link>
            <Link className="chip" href={`/admin/wallet/report?from=${period.monthStart}&to=${period.to}`}>من أول الشهر</Link>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            الفترة: {fmtDate(period.start)} — {fmtDate(new Date(period.end.getTime() - 1))} · {num(entries.length)} حركة ·{' '}
            {num(students)} طالب
          </p>
        </div>
      </section>

      <div className="report-stats" style={{ marginBottom: 18 }}>
        {Object.keys(WALLET_KINDS).map((kind) => {
          const row = byKind[kind] || { count: 0, total: 0 };
          return (
            <div className="report-stat" key={kind}>
              <b>{money(row.total)}</b>
              <span>{WALLET_KINDS[kind]} ({num(row.count)})</span>
            </div>
          );
        })}
        <div className="report-stat">
          <b>{money(net)}</b>
          <span>الصافي ({net >= 0 ? 'زيادة' : 'نقص'})</span>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><h2>يوم بيوم</h2></div>
        <div className="panel-body">
          {days.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>اليوم</th><th>حركات</th><th>داخل</th><th>خارج</th><th>الصافي</th></tr>
                </thead>
                <tbody>
                  {days.map((row) => (
                    <tr key={row.day}>
                      <td className="num">{row.day}</td>
                      <td className="num">{num(row.count)}</td>
                      <td className="num">{money(row.in)}</td>
                      <td className="num">{money(row.out)}</td>
                      <td className="num">{money(row.in + row.out)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="small muted">مفيش حركات في الفترة دي.</p>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>الحركات</h2>
          <span className="mono">{num(entries.length)}</span>
        </div>
        <div className="panel-body">
          {entries.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>الطالب</th><th>النوع</th><th>المبلغ</th><th>السبب</th><th>التاريخ</th><th>استرداد</th></tr>
                </thead>
                <tbody>
                  {entries.slice(0, 300).map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <b>{entry.user.name}</b>
                        <div className="small muted mono">{fmtPhone(entry.user.phone)}</div>
                      </td>
                      <td className="small">{WALLET_KINDS[entry.kind] || entry.kind}</td>
                      <td className="num">{money(entry.amount)}</td>
                      <td className="small muted">{entry.reason || '—'}</td>
                      <td className="small muted">{fmtDateTime(entry.createdAt)}</td>
                      <td>
                        {entry.kind === 'purchase' && !refunded.has(entry.id) ? (
                          <form action={refundPurchase} className="refund-form">
                            <input type="hidden" name="entryId" value={entry.id} />
                            <input type="hidden" name="back" value={`/admin/wallet/report?from=${period.from}&to=${period.to}`} />
                            <input className="input" name="reason" placeholder="سبب الاسترداد" />
                            <button className="btn btn-sm btn-ghost" type="submit">استرداد</button>
                          </form>
                        ) : entry.kind === 'refund' ? (
                          <span className="chip chip-teal">مسترد</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="small muted">مفيش حركات في الفترة دي.</p>
          )}
          {entries.length > 300 ? <p className="small muted">بعتزل أول 300 حركة — استخدم تصدير CSV للفترة كاملة.</p> : null}
        </div>
      </section>
    </>
  );
}
