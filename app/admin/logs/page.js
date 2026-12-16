import { requireAdmin } from '@/lib/auth';
import { readErrors } from '@/lib/error-log';
import { fmtDateTime, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'سجل الأخطاء — لوحة الإدارة' };

export default async function LogsPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const limit = Math.min(Math.max(Number(params?.limit) || 100, 10), 400);
  const { entries, total, file } = readErrors(limit);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>سجل الأخطاء</h1>
          <p>
            آخر {num(entries.length)} خطأ من أصل {num(total)} في السجل. الباسوردات والتوكنات بتتحجب قبل
            الكتابة، والملف بيتقفل عند نصف ميجا.
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/health">صحة النظام</a>
      </div>

      <p className="small muted" dir="ltr" style={{ textAlign: 'right' }}>{file}</p>

      {!entries.length ? (
        <div className="panel"><div className="panel-body"><p className="small muted">مفيش أخطاء مسجلة. ده خبر حلو.</p></div></div>
      ) : (
        <section className="panel">
          <div className="panel-body">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>الوقت</th><th>المكان</th><th>الخطأ</th></tr></thead>
                <tbody>
                  {entries.map((entry, index) => (
                    <tr key={`${entry.at}-${index}`}>
                      <td className="small muted">{entry.at ? fmtDateTime(new Date(entry.at)) : '—'}</td>
                      <td className="num small">{entry.scope}</td>
                      <td>
                        <b className="small">{entry.message}</b>
                        {entry.detail ? <div className="small muted" dir="ltr" style={{ textAlign: 'right' }}>{entry.detail}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
