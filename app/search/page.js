import Link from 'next/link';
import { searchPlatform } from '@/lib/platform-search';
import { getCurrentUser } from '@/lib/auth';

export const metadata = {
  title: 'البحث — أكاديمية الشهاب',
  description: 'بحث واحد في الكورسات والحصص والامتحانات وأدوات معمل الكيمياء.',
};

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params?.q || '').trim();
  const user = await getCurrentUser();
  const results = query ? await searchPlatform(query, user) : null;

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">البحث</span>
          <h1>دوّر في المنصة</h1>
          <p>اكتب اسم درس أو كورس أو امتحان أو عنصر أو قانون، والبحث بيرجّع من كل حاجة في مكان واحد.</p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <form className="lab-search" action="/search" method="get" style={{ marginBottom: 18 }}>
            <input
              className="input"
              type="search"
              name="q"
              defaultValue={query}
              placeholder="مثال: الاتزان، حصة 3، ميثان، قانون بويل"
              aria-label="بحث في المنصة"
            />
            <button className="btn btn-primary" type="submit">دوّر</button>
          </form>

          {!query ? (
            <p className="small muted">اكتب كلمة في الخانة فوق وابدأ البحث.</p>
          ) : null}

          {results && !results.total ? (
            <div className="empty-state">
              <b>مفيش نتيجة لـ «{results.query}»</b>
              <p>جرّب كلمة أقصر، أو اسم الدرس زي ما هو مكتوب في صفحة الكورسات.</p>
            </div>
          ) : null}

          {results && results.total ? (
            <>
              <p className="small muted" style={{ marginBottom: 14 }}>
                {results.total} نتيجة لـ «{results.query}»
              </p>
              {results.groups.map((group) => (
                <div key={group.key} style={{ marginBottom: 22 }}>
                  <h2 style={{ fontSize: 17, marginBottom: 8 }}>{group.label}</h2>
                  <div className="search-list">
                    {group.items.map((item) => (
                      <Link className="search-item" href={item.href} key={item.id}>
                        <b>{item.title}</b>
                        {item.subtitle ? <span>{item.subtitle}</span> : null}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : null}
        </div>
      </section>
    </>
  );
}
