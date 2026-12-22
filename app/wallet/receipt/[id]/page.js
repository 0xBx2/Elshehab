import { notFound, redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { fmtDateTime, fmtPhone, money } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'إيصال حركة — المحفظة', robots: { index: false, follow: false } };

const KINDS = {
  topup: 'شحن رصيد',
  admin_credit: 'إضافة من الأستاذ',
  admin_debit: 'خصم من الأستاذ',
  purchase: 'شراء',
  refund: 'استرداد',
};

/** إيصال قابل للطباعة لحركة محفظة: صاحبه أو الأدمن بس. */
export default async function WalletReceiptPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fwallet');

  const { id } = await params;
  const entry = await prisma.walletEntry.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });
  if (!entry) notFound();
  if (user.role !== 'admin' && entry.userId !== user.id) notFound();

  // الرصيد بعد الحركة = مجموع الحركات لحد لحظة الحركة دي
  const after = await prisma.walletEntry.aggregate({
    where: { userId: entry.userId, createdAt: { lte: entry.createdAt } },
    _sum: { amount: true },
  });
  const balanceAfter = after._sum.amount || 0;

  return (
    <div className="wrap section-tight" style={{ paddingTop: 28, paddingBottom: 40, maxWidth: 620 }}>
      <div className="receipt">
        <div className="receipt-head">
          <div>
            <b>أكاديمية الشهاب</b>
            <p className="small muted">إيصال حركة على المحفظة</p>
          </div>
          <span className="chip">{KINDS[entry.kind] || entry.kind}</span>
        </div>

        <div className="receipt-amount">
          <span className="small muted">المبلغ</span>
          <b dir="rtl">{entry.amount > 0 ? '+' : ''}{money(entry.amount)}</b>
        </div>

        <table className="table">
          <tbody>
            <tr><th>الطالب</th><td>{entry.user.name}</td></tr>
            <tr><th>الموبايل</th><td dir="ltr">{fmtPhone(entry.user.phone)}</td></tr>
            <tr><th>النوع</th><td>{KINDS[entry.kind] || entry.kind}</td></tr>
            <tr><th>السبب</th><td>{entry.reason || '—'}</td></tr>
            <tr><th>المرجع</th><td className="mono" dir="ltr">{entry.refType ? `${entry.refType}:${entry.refId || ''}` : entry.id}</td></tr>
            <tr><th>التاريخ</th><td>{fmtDateTime(entry.createdAt)}</td></tr>
            <tr><th>الرصيد بعد الحركة</th><td>{money(balanceAfter)}</td></tr>
          </tbody>
        </table>

        <p className="small muted" style={{ marginTop: 14 }}>
          رقم الحركة: <span className="mono" dir="ltr">{entry.id}</span>
        </p>

        <div className="receipt-actions no-print">
          <a className="btn btn-quiet btn-sm" href="/wallet">رجوع للمحفظة</a>
        </div>
      </div>
    </div>
  );
}
