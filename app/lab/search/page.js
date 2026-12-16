import Link from 'next/link';
import { LAB_SECTIONS, searchLab } from '@/lib/lab/search';

export const metadata = { title: 'بحث المعمل — معمل الشهاب' };

export default async function LabSearchPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params?.q || '').trim();
  const results = query ? searchLab(query) : [];
  const groups = Object.keys(LAB_SECTIONS)
    .map((type) => ({ type, label: LAB_SECTIONS[type], items: results.filter((item) => item.type === type) }))
    .filter((group) => group.items.length);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>بحث في المعمل</h1>
          <p>دوّر بكلمة عربية أو إنجليزية أو رمز، وهتلاقي العناصر والتفاعلات والكروت والقوانين في مكان واحد.</p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <form className="lab-search" action="/lab/search" method="get">
            <input
              className="input"
              type="search"
              name="q"
              defaultValue={query}
              placeholder="مثال: نحاس، Na، تكافؤ، ترسيب"
              aria-label="كلمة البحث"
            />
            <button className="btn btn-primary" type="submit">دوّر</button>
          </form>

          {query ? (
            <p className="small muted" style={{ margin: '14px 0' }}>
              {results.length ? `${results.length} نتيجة عن «${query}»` : `مفيش نتايج عن «${query}» — جرّب كلمة أقصر.`}
            </p>
          ) : (
            <p className="small muted" style={{ margin: '14px 0' }}>
              اكتب كلمة وابدأ البحث.
            </p>
          )}

          {groups.map((group) => (
            <div key={group.type} style={{ marginBottom: 22 }}>
              <h2 style={{ fontSize: 17, marginBottom: 10 }}>{group.label}</h2>
              <div className="search-list">
                {group.items.map((item) => (
                  <Link className="search-row" href={item.href} key={item.id}>
                    <span className="search-title">{item.title}</span>
                    <span className="search-sub small muted">{item.subtitle}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
