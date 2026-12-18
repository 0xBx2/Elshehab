import FormulaText from '@/components/lab/FormulaText';
import { PROPERTY_CATEGORIES, molarMass } from '@/lib/lab/properties';
import { loadLabSection } from '@/lib/lab/content';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'مستكشف الخواص — معمل الشهاب',
  description: 'خواص مواد المنهج: الحالة واللون والانصهار والغليان والكثافة والذوبان، مع الكتلة المولية والاستخدامات.',
};

const SORTS = {
  name: 'الاسم',
  mass: 'الكتلة المولية',
  melting: 'درجة الانصهار',
  boiling: 'درجة الغليان',
  density: 'الكثافة',
};


function densityText(item) {
  if (item.density === null || item.density === undefined) return '—';
  return `${item.density} ${item.state === 'غاز' ? 'جم/لتر' : 'جم/سم³'}`;
}

function fmt(value, unit) {
  if (value === null || value === undefined) return '—';
  return `${value} ${unit}`.trim();
}

export default async function PropertiesPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params?.q || '').trim().toLowerCase();
  const category = String(params?.category || 'all');
  const sort = SORTS[params?.sort] ? String(params.sort) : 'name';
  const view = params?.view === 'table' ? 'table' : 'cards';

  const SUBSTANCES = await loadLabSection('properties');
  const rows = SUBSTANCES.map((item) => ({ ...item, mass: molarMass(item.formula) })).filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!query) return true;
    return (
      item.ar.toLowerCase().includes(query) ||
      item.en.toLowerCase().includes(query) ||
      item.formula.toLowerCase().includes(query) ||
      item.uses.toLowerCase().includes(query)
    );
  });

  const sorted = [...rows].sort((a, b) => {
    if (sort === 'name') return a.ar.localeCompare(b.ar, 'ar');
    if (sort === 'melting') return (a.melting ?? 99999) - (b.melting ?? 99999);
    if (sort === 'boiling') return (a.boiling ?? 99999) - (b.boiling ?? 99999);
    if (sort === 'density') return (a.density ?? 99999) - (b.density ?? 99999);
    return (a.mass ?? 0) - (b.mass ?? 0);
  });

  const hrefFor = (next) => {
    const search = new URLSearchParams();
    const q = params?.q ? String(params.q) : '';
    if (q) search.set('q', q);
    if (category !== 'all') search.set('category', category);
    if (sort !== 'name') search.set('sort', sort);
    if (view !== 'cards') search.set('view', view);
    for (const [key, value] of Object.entries(next)) {
      if (!value || value === 'all' || (key === 'sort' && value === 'name') || (key === 'view' && value === 'cards')) search.delete(key);
      else search.set(key, value);
    }
    const qs = search.toString();
    return `/lab/properties${qs ? `?${qs}` : ''}`;
  };

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>مستكشف الخواص</h1>
          <p>
            {SUBSTANCES.length} مادة من المنهج: الحالة واللون والانصهار والغليان والكثافة والذوبان، مع الكتلة المولية
            محسوبة من الصيغة نفسها. رتّب الجدول بالمادة أو بالخاصية وشوف الاتجاه بنفسك.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <form className="lab-search" action="/lab/properties" method="get" style={{ marginBottom: 14 }}>
            <input
              className="input"
              type="search"
              name="q"
              defaultValue={params?.q || ''}
              placeholder="مثال: نحاس، NaCl، حمض"
              aria-label="بحث في الخواص"
            />
            {category !== 'all' ? <input type="hidden" name="category" value={category} /> : null}
            {sort !== 'name' ? <input type="hidden" name="sort" value={sort} /> : null}
            {view !== 'cards' ? <input type="hidden" name="view" value={view} /> : null}
            <button className="btn btn-primary" type="submit">دوّر</button>
          </form>

          <div className="rx-types">
            <a className={`chip${category === 'all' ? ' is-on' : ''}`} href={hrefFor({ category: 'all' })}>كل المواد</a>
            {Object.entries(PROPERTY_CATEGORIES).map(([key, label]) => (
              <a className={`chip${category === key ? ' is-on' : ''}`} key={key} href={hrefFor({ category: key })}>
                {label}
              </a>
            ))}
          </div>

          <div className="prop-bar">
            <span className="small muted">{sorted.length} مادة</span>
            <span className="prop-sort">
              <span className="small muted">ترتيب:</span>
              {Object.entries(SORTS).map(([key, label]) => (
                <a className={`chip${sort === key ? ' is-on' : ''}`} key={key} href={hrefFor({ sort: key })}>{label}</a>
              ))}
            </span>
            <span className="prop-sort">
              <a className={`chip${view === 'cards' ? ' is-on' : ''}`} href={hrefFor({ view: 'cards' })}>كروت</a>
              <a className={`chip${view === 'table' ? ' is-on' : ''}`} href={hrefFor({ view: 'table' })}>جدول</a>
            </span>
          </div>

          {!sorted.length ? <p className="small muted">مفيش مادة مطابقة — جرّب اسم أو صيغة تانية.</p> : null}

          {sorted.length && view === 'cards' ? (
            <div className="prop-grid">
              {sorted.map((item) => (
                <article className="prop-card" key={item.id}>
                  <div className="prop-head">
                    <b>{item.ar}</b>
                    <span className="prop-formula"><FormulaText text={item.formula} /></span>
                  </div>
                  <span className="dict-en" dir="ltr">{item.en}</span>
                  <dl className="prop-rows">
                    <div><dt>الحالة</dt><dd>{item.state}</dd></div>
                    <div><dt>اللون</dt><dd>{item.color}</dd></div>
                    {item.smell ? <div><dt>الرائحة</dt><dd>{item.smell}</dd></div> : null}
                    <div><dt>الانصهار</dt><dd>{fmt(item.melting, '°م')}</dd></div>
                    <div><dt>الغليان</dt><dd>{fmt(item.boiling, '°م')}</dd></div>
                    <div><dt>الكثافة</dt><dd>{densityText(item)}</dd></div>
                    <div><dt>الذوبان في الماء</dt><dd>{item.solubility}</dd></div>
                    <div><dt>الكتلة المولية</dt><dd>{item.mass === null ? '—' : `${item.mass} جم/مول`}</dd></div>
                  </dl>
                  <p className="prop-use"><span className="rx-key">الاستخدام</span> {item.uses}</p>
                  <p className="prop-note">{item.note}</p>
                </article>
              ))}
            </div>
          ) : null}

          {sorted.length && view === 'table' ? (
            <div className="prop-table-wrap">
              <table className="prop-table">
                <thead>
                  <tr>
                    <th>المادة</th>
                    <th>الصيغة</th>
                    <th>الحالة</th>
                    <th>الانصهار °م</th>
                    <th>الغليان °م</th>
                    <th>الكثافة</th>
                    <th>الكتلة المولية</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((item) => (
                    <tr key={item.id}>
                      <td>{item.ar}</td>
                      <td><FormulaText text={item.formula} /></td>
                      <td>{item.state}</td>
                      <td>{item.melting === null ? '—' : item.melting}</td>
                      <td>{item.boiling === null ? '—' : item.boiling}</td>
                      <td>{densityText(item)}</td>
                      <td>{item.mass === null ? '—' : item.mass}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <p className="small muted" style={{ marginTop: 16 }}>
            القيم عند الضغط الجوي العادي. الشرطة «—» معناها إن المادة بتتحلل أو بتتسامى قبل ما توصل للرقم ده،
            والتفصيل في ملاحظة كل مادة. كثافة الغازات بالجرام/لتر وكثافة الصلب والسائل بالجرام/سم³،
            فمينفعش تقارن الرقمين على طول بعض.
          </p>
        </div>
      </section>
    </>
  );
}
