import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { loadLabSectionAdmin } from '@/lib/lab/content';
import { saveLabItem, toggleLabItem } from '@/lib/actions/lab-content';

export const dynamic = 'force-dynamic';

/** شاشة قسم واحد: كل عناصره، تعديل الحقول البسيطة، وJSON للحقول المتداخلة. */
export default async function AdminLabSectionPage({ params, searchParams }) {
  await requireAdmin();
  const { section } = await params;
  const query = await searchParams;
  const term = String(query?.q || '').trim();
  const selected = String(query?.item || '').trim();

  const { def, rows, missing } = await loadLabSectionAdmin(section);
  if (!def) notFound();

  const items = rows.map((row) => {
    let data = {};
    try {
      data = JSON.parse(row.data);
    } catch {
      data = { _broken: true };
    }
    return { ...row, data };
  });
  const filtered = term
    ? items.filter((row) => JSON.stringify(row.data).toLowerCase().includes(term.toLowerCase()))
    : items;

  const current = selected ? items.find((row) => row.itemId === selected) : null;
  const scalarFields = current ? Object.entries(current.data).filter(([, value]) => typeof value !== 'object' || value === null) : [];
  const nestedFields = current ? Object.entries(current.data).filter(([, value]) => value !== null && typeof value === 'object') : [];

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{def.label}</h1>
          <p>
            {items.length} عنصر في القاعدة · {items.filter((row) => row.isHidden).length} مخفي
            {missing.length ? ` · ${missing.length} في الكود لسه ماترحّلش` : ''}
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/lab">رجوع للأقسام</a>
      </div>

      {query?.ok ? <p className="form-ok">{query.ok}</p> : null}
      {query?.err ? <p className="form-err">{query.err}</p> : null}

      <form className="row" action={`/admin/lab/${section}`} style={{ marginBottom: 14 }}>
        <input className="input" name="q" defaultValue={term} placeholder="دوّر في القسم" style={{ maxWidth: 320 }} />
        <button className="btn btn-quiet btn-sm" type="submit">بحث</button>
      </form>

      {current ? (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="panel-head">
            <h2>تعديل: {def.title(current.data)}</h2>
            <a className="btn btn-quiet btn-sm" href={`/admin/lab/${section}`}>إلغاء</a>
          </div>
          <div className="panel-body">
            <form action={saveLabItem} className="stack-12">
              <input type="hidden" name="section" value={section} />
              <input type="hidden" name="itemId" value={current.itemId} />
              <div className="grid-2">
                {scalarFields.map(([key, value]) => (
                  <label className="field" key={key}>
                    <span className="label">{key}</span>
                    <input
                      className="input"
                      name={`field__${key}`}
                      defaultValue={value === null ? '' : String(value)}
                      dir={typeof value === 'number' ? 'ltr' : undefined}
                    />
                  </label>
                ))}
              </div>
              {nestedFields.length ? (
                <label className="field">
                  <span className="label">حقول متداخلة (JSON): {nestedFields.map(([key]) => key).join(' · ')}</span>
                  <textarea
                    className="input mono"
                    name="extra"
                    rows={6}
                    dir="ltr"
                    defaultValue={JSON.stringify(Object.fromEntries(nestedFields), null, 2)}
                  />
                  <span className="small muted">عدّل القيم جوه الـ JSON. لو الصيغة غلط الحفظ بيترفض برسالة.</span>
                </label>
              ) : null}
              <div className="form-actions">
                <button className="btn" type="submit">احفظ</button>
              </div>
            </form>
          </div>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-head"><h2>العناصر</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>المعرّف</th><th>العنوان</th><th>الحالة</th><th /></tr></thead>
              <tbody>
                {filtered.slice(0, 300).map((row) => (
                  <tr key={row.itemId}>
                    <td className="num" dir="ltr">{row.itemId}</td>
                    <td>{def.title(row.data)}</td>
                    <td className="small">{row.isHidden ? <span className="chip">مخفي</span> : <span className="chip chip-teal">ظاهر</span>}</td>
                    <td className="row" style={{ gap: 6 }}>
                      <a className="btn btn-quiet btn-sm" href={`/admin/lab/${section}?item=${encodeURIComponent(row.itemId)}`}>تعديل</a>
                      <form action={toggleLabItem}>
                        <input type="hidden" name="section" value={section} />
                        <input type="hidden" name="itemId" value={row.itemId} />
                        <input type="hidden" name="hide" value={row.isHidden ? '0' : '1'} />
                        <button className="btn btn-ghost btn-sm" type="submit">{row.isHidden ? 'إظهار' : 'إخفاء'}</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 300 ? <p className="small muted">بيظهر أول 300 عنصر. استخدم البحث.</p> : null}
        </div>
      </section>
    </>
  );
}
