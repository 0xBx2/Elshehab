import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { LAWS, LAW_GROUPS } from '@/lib/lab/laws';
import { LAW_YEARS, lawsForYear, overridesFromRows, resolveYears, yearLabel } from '@/lib/lab/law-years';

export const metadata = {
  title: 'مراجعة القوانين — معمل الشهاب',
  description: 'قوانين الكيمياء المهمة مقسومة على سنوات دراسية: القانون، رموزه، امتى تستخدمه، ومثال محلول.',
};

export default async function LawsPage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentUser();

  // الطالب اللي داخل بيفتح على سنته لوحده، وأي حد تاني (أو طالب من غير صف) بيشوف الكل
  const ownYear = user && user.role === 'student' ? String(user.grade || '') : '';
  const known = LAW_YEARS.some((row) => row.value === ownYear);
  const requested = params?.year === undefined ? (known ? ownYear : 'all') : String(params.year);
  const year = requested === 'all' || LAW_YEARS.some((row) => row.value === requested) ? requested : 'all';

  const rows = await prisma.lawYear.findMany({ select: { lawId: true, years: true } });
  const overrides = overridesFromRows(rows);

  const visible = lawsForYear(LAWS, year, overrides);
  const groups = Object.entries(LAW_GROUPS)
    .map(([key, label]) => ({ key, label, laws: visible.filter((law) => law.group === key) }))
    .filter((group) => group.laws.length > 0);

  const tabs = [{ value: 'all', label: 'كل القوانين' }, ...LAW_YEARS];
  const countFor = (value) => lawsForYear(LAWS, value, overrides).length;

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>مراجعة القوانين</h1>
          <p>
            كل قانون في المنهج: القانون نفسه، معنى رموزه، امتى تستخدمه، ومثال محلول تشوف بيه الطريقة.
            اختار سنتك عشان تشوف قوانين منهجك بس.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <div className="rx-types" style={{ marginBottom: 16 }}>
            {tabs.map((tab) => (
              <Link
                key={tab.value}
                href={tab.value === 'all' ? '/lab/laws?year=all' : `/lab/laws?year=${tab.value}`}
                className={`chip${year === tab.value ? ' is-on' : ''}`}
              >
                {tab.label} ({countFor(tab.value)})
              </Link>
            ))}
          </div>

          {year !== 'all' ? (
            <p className="small muted" style={{ marginBottom: 18 }}>
              بتشوف قوانين {yearLabel(year)} بس. <Link href="/lab/laws?year=all">شوف كل القوانين</Link>
            </p>
          ) : null}

          {!groups.length ? (
            <p className="small muted">مفيش قوانين متسجلة على السنة دي لسه.</p>
          ) : null}

          {groups.map((group) => (
            <div key={group.key} style={{ marginBottom: 26 }}>
              <h2 style={{ fontSize: 19, marginBottom: 12 }}>{group.label}</h2>
              <div className="law-grid">
                {group.laws.map((law) => (
                  <article className="law-card" key={law.id}>
                    <b>{law.name}</b>
                    <div className="law-formula" dir="ltr">{law.formula}</div>
                    <p className="law-line"><span className="rx-key">الرموز</span> {law.vars}</p>
                    <p className="law-line"><span className="rx-key">امتى</span> {law.use}</p>
                    <p className="law-line"><span className="rx-key">مثال</span> {law.example}</p>
                    <p className="law-line">
                      <span className="rx-key">السنة</span>{' '}
                      {resolveYears(law, overrides).map((value) => yearLabel(value)).join(' · ')}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
