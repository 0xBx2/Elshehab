import { DICTIONARY_GROUPS } from '@/lib/lab/dictionary';
import { loadLabSection } from '@/lib/lab/content';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'قاموس الكيمياء — معمل الشهاب',
  description: 'مصطلحات الكيمياء بالعربي والإنجليزي مع تعريف ومثال لكل مصطلح.',
};

export default async function DictionaryPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params?.q || '').trim().toLowerCase();
  const group = String(params?.group || 'all');

  const DICTIONARY = await loadLabSection('dictionary');
  const terms = DICTIONARY.filter((term) => {
    if (group !== 'all' && term.group !== group) return false;
    if (!query) return true;
    return (
      term.ar.toLowerCase().includes(query) ||
      term.en.toLowerCase().includes(query) ||
      term.def.toLowerCase().includes(query)
    );
  });

  const groups = Object.keys(DICTIONARY_GROUPS)
    .map((key) => ({ key, label: DICTIONARY_GROUPS[key], items: terms.filter((term) => term.group === key) }))
    .filter((entry) => entry.items.length);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>قاموس الكيمياء</h1>
          <p>
            كل مصطلح في المنهج بالعربي والإنجليزي، بتعريف قصير ومثال تشوفه بعينك. دوّر بالعربي أو الإنجليزي.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <form className="lab-search" action="/lab/dictionary" method="get" style={{ marginBottom: 14 }}>
            <input
              className="input"
              type="search"
              name="q"
              defaultValue={params?.q || ''}
              placeholder="مثال: نظير، Titration، راسب"
              aria-label="كلمة البحث"
            />
            {group !== 'all' ? <input type="hidden" name="group" value={group} /> : null}
            <button className="btn btn-primary" type="submit">دوّر</button>
          </form>

          <div className="rx-types">
            <a className={`chip${group === 'all' ? ' is-on' : ''}`} href="/lab/dictionary">كل الأقسام</a>
            {Object.entries(DICTIONARY_GROUPS).map(([key, label]) => (
              <a className={`chip${group === key ? ' is-on' : ''}`} key={key} href={`/lab/dictionary?group=${key}`}>
                {label}
              </a>
            ))}
          </div>

          <p className="small muted" style={{ margin: '10px 0 16px' }}>
            {terms.length} مصطلح
          </p>

          {groups.map((entry) => (
            <div key={entry.key} style={{ marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 10 }}>{entry.label}</h2>
              <div className="dict-grid">
                {entry.items.map((term) => (
                  <article className="dict-card" key={term.id}>
                    <div className="dict-head">
                      <b>{term.ar}</b>
                      <span className="dict-en" dir="ltr">{term.en}</span>
                    </div>
                    <p className="dict-def">{term.def}</p>
                    <p className="dict-ex"><span className="rx-key">مثال</span> {term.example}</p>
                  </article>
                ))}
              </div>
            </div>
          ))}

          {!terms.length ? <p className="small muted">مفيش مصطلح مطابق — جرّب كلمة تانية.</p> : null}
        </div>
      </section>
    </>
  );
}
