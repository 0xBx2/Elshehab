import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { moneyAmount } from '@/lib/wallet-report';
import { reconcileWallet } from '@/lib/reconcile';
import { num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'مطابقة المحفظة — لوحة الإدارة' };

export default async function ReconcilePage() {
  await requireAdmin();
  const report = await reconcileWallet(prisma);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>مطابقة المحفظة</h1>
          <p>
            فحص تلقائي بين أرصدة الطلاب وحركاتهم وطلبات الشحن والحصص المملوكة. أي فرق بيظهر هنا قبل
            ما يبقى مشكلة فلوس حقيقية.
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/wallet/report">تقرير المحفظة</a>
      </div>

      <div className={`panel ${report.ok ? '' : 'panel-alert'}`} style={{ marginBottom: 18 }}>
        <div className="panel-body">
          <p className={report.ok ? 'form-ok' : 'form-err'} style={{ margin: 0 }}>
            {report.ok
              ? 'كل الفحوصات سليمة — مفيش أي فرق بين الأرصدة والحركات ومصادرها.'
              : 'فيه فروق محتاجة مراجعة، التفاصيل تحت.'}
          </p>
        </div>
      </div>

      <div className="report-stats" style={{ marginBottom: 18 }}>
        <div className="report-stat"><b>{num(report.totals.students)}</b><span>طلاب</span></div>
        <div className="report-stat"><b>{num(report.totals.entries)}</b><span>حركة</span></div>
        <div className="report-stat"><b>{moneyAmount(report.totals.balance)}</b><span>مجموع الأرصدة</span></div>
        <div className="report-stat"><b>{moneyAmount(report.totals.topupApproved)}</b><span>شحن مقبول</span></div>
        <div className="report-stat"><b>{moneyAmount(report.totals.purchases)}</b><span>مشتريات</span></div>
        <div className="report-stat"><b>{moneyAmount(report.totals.refunds)}</b><span>استردادات</span></div>
      </div>

      <section className="panel">
        <div className="panel-head"><h2>الفحوصات</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>الفحص</th><th>اتفحص</th><th>الحالة</th><th>التفاصيل</th></tr>
              </thead>
              <tbody>
                {report.checks.map((check) => (
                  <tr key={check.key}>
                    <td><b>{check.label}</b>{check.hint ? <div className="small muted">{check.hint}</div> : null}</td>
                    <td className="num">{check.checked === null ? '—' : num(check.checked)}</td>
                    <td>
                      <span className={`chip ${check.ok ? 'chip-teal' : 'chip-danger'}`}>
                        {check.ok ? 'سليم' : `${num(check.count)} فرق`}
                      </span>
                    </td>
                    <td className="small muted">
                      {check.ok ? '—' : check.problems.join(' · ')}
                      {check.more ? ` … و${num(check.more)} حالة كمان` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
