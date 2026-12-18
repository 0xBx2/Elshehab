import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime, fmtPhone, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'سجل النشاط — لوحة الإدارة' };

const KINDS = {
  exam: 'امتحان',
  lesson: 'حصة',
  wallet: 'محفظة',
  homework: 'واجب',
  admin: 'إدارة',
};

function when(date) {
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(date));
}

/** سجل نشاط موحّد: امتحانات، حصص، محفظة، واجبات، وأفعال الإدارة. */
export default async function AdminActivityPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const kind = KINDS[String(params?.kind || '')] ? String(params.kind) : 'all';
  const term = String(params?.q || '').trim();
  const take = 40;

  const studentWhere = term
    ? { OR: [{ name: { contains: term } }, { phone: { contains: term } }] }
    : undefined;

  const want = (value) => kind === 'all' || kind === value;

  const [attempts, views, wallet, submissions, auditRows] = await Promise.all([
    want('exam')
      ? prisma.attempt.findMany({
        where: { status: 'submitted', ...(studentWhere ? { user: studentWhere } : {}) },
        orderBy: { submittedAt: 'desc' },
        take,
        include: { user: { select: { id: true, name: true, phone: true } }, exam: { select: { title: true } } },
      })
      : [],
    want('lesson')
      ? prisma.lessonView.findMany({
        where: studentWhere ? { user: studentWhere } : {},
        orderBy: { lastAt: 'desc' },
        take,
        include: { user: { select: { id: true, name: true, phone: true } }, lesson: { select: { title: true } } },
      })
      : [],
    want('wallet')
      ? prisma.walletEntry.findMany({
        where: studentWhere ? { user: studentWhere } : {},
        orderBy: { createdAt: 'desc' },
        take,
        include: { user: { select: { id: true, name: true, phone: true } } },
      })
      : [],
    want('homework')
      ? prisma.submission.findMany({
        where: studentWhere ? { user: studentWhere } : {},
        orderBy: { submittedAt: 'desc' },
        take,
        include: { user: { select: { id: true, name: true, phone: true } }, assignment: { select: { title: true } } },
      })
      : [],
    want('admin')
      ? prisma.auditLog.findMany({
        where: term ? { actorName: { contains: term } } : {},
        orderBy: { createdAt: 'desc' },
        take,
      })
      : [],
  ]);

  const events = [
    ...attempts.map((row) => ({
      at: row.submittedAt, kind: 'exam', who: row.user, href: `/admin/students/${row.user.id}`,
      text: `سلّم «${row.exam.title}» — ${row.score}/${row.total}`,
    })),
    ...views.map((row) => ({
      at: row.lastAt, kind: 'lesson', who: row.user, href: `/admin/students/${row.user.id}`,
      text: `فتح «${row.lesson.title}»${row.finished ? ' وخلّصها' : ''} — ${Math.round((row.watchSeconds || 0) / 60)} دقيقة`,
    })),
    ...wallet.map((row) => ({
      at: row.createdAt, kind: 'wallet', who: row.user, href: `/admin/students/${row.user.id}`,
      text: `${row.amount > 0 ? '+' : ''}${row.amount} ج — ${row.reason || row.kind}`,
    })),
    ...submissions.map((row) => ({
      at: row.submittedAt, kind: 'homework', who: row.user, href: `/admin/students/${row.user.id}`,
      text: `سلّم واجب «${row.assignment.title}»${row.score === null ? ' — مستني تصحيح' : ` — ${row.score}`}`,
    })),
    ...auditRows.map((row) => ({
      at: row.createdAt, kind: 'admin', who: null, href: null,
      text: `${row.actorName || 'النظام'} · ${row.action}${row.meta ? ` — ${row.meta}` : ''}`,
    })),
  ]
    .filter((row) => row.at)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 80);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>سجل النشاط</h1>
          <p>آخر اللي حصل على المنصة: امتحانات، حصص، محفظة، واجبات، وأفعال الإدارة — في مكان واحد.</p>
        </div>
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <a className={`chip${kind === 'all' ? ' is-on' : ''}`} href="/admin/activity">الكل</a>
        {Object.entries(KINDS).map(([key, label]) => (
          <a className={`chip${kind === key ? ' is-on' : ''}`} key={key} href={`/admin/activity?kind=${key}${term ? `&q=${encodeURIComponent(term)}` : ''}`}>{label}</a>
        ))}
        <form className="row" action="/admin/activity" style={{ gap: 6, marginInlineStart: 'auto' }}>
          {kind !== 'all' ? <input type="hidden" name="kind" value={kind} /> : null}
          <input className="input" name="q" defaultValue={term} placeholder="اسم أو موبايل" style={{ maxWidth: 220 }} />
          <button className="btn btn-quiet btn-sm" type="submit">بحث</button>
        </form>
      </div>

      <section className="panel">
        <div className="panel-head"><h2>آخر {num(events.length)} حركة</h2></div>
        <div className="panel-body">
          {events.length ? (
            <ul className="timeline">
              {events.map((row, index) => (
                <li key={`${row.kind}-${index}`}>
                  <span className="chip">{KINDS[row.kind]}</span>
                  <span>
                    {row.who ? (
                      <>
                        <a href={row.href}>{row.who.name}</a>
                        <span className="small muted" dir="ltr"> {fmtPhone(row.who.phone)}</span> —{' '}
                      </>
                    ) : null}
                    {row.text}
                  </span>
                  <span className="small muted">{when(row.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">مفيش نشاط مطابق.</p>}
        </div>
      </section>
    </>
  );
}
