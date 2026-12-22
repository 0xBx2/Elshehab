import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';
import { csvResponse } from '@/lib/csv';
import { WALLET_KINDS, periodFromQuery } from '@/lib/wallet-report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('غير مسموح', { status: 403 });

  const url = new URL(request.url);
  const period = periodFromQuery(Object.fromEntries(url.searchParams.entries()));

  const entries = await prisma.walletEntry.findMany({
    where: { createdAt: { gte: period.start, lt: period.end } },
    orderBy: { createdAt: 'asc' },
    take: 50000,
    include: { user: { select: { name: true, phone: true } } },
  });

  const rows = entries.map((entry) => [
    fmtDateTime(entry.createdAt),
    entry.user.name,
    entry.user.phone,
    WALLET_KINDS[entry.kind] || entry.kind,
    entry.amount,
    entry.reason || '',
    entry.refType || '',
    entry.refId || '',
  ]);

  const net = entries.reduce((sum, entry) => sum + entry.amount, 0);
  rows.push([], ['الصافي', '', '', '', net, '', '', '']);

  return csvResponse(
    `wallet-${period.from}-to-${period.to}.csv`,
    ['التاريخ', 'الطالب', 'الموبايل', 'النوع', 'المبلغ', 'السبب', 'نوع المرجع', 'المرجع'],
    rows,
  );
}
