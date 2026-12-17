import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { LAWS, LAW_GROUPS } from '@/lib/lab/laws';
import { LAW_YEARS, lawsForYear, overridesFromRows, resolveYears, yearLabel } from '@/lib/lab/law-years';
import { isolateMath } from '@/lib/bidi';

export const metadata = {
  title: 'مراجعة القوانين — معمل الشهاب',
  description: 'قوانين الكيمياء المهمة مقسومة على سنوات دراسية: القانون، رموزه، امتى تستخدمه، ومثال محلول.',
};

/** الرموز بتتحول لشرائح: «n عدد المولات» → شريحة فيها الرمز والمعنى. */
function varChips(vars) {
  return String(vars || '')
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [symbol, ...rest] = part.split(' ');
      return { symbol, meaning: rest.join(' ') };
    });
}

export default async function LawsPage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentUser();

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
      <header className="labx-hero">
        <div className="wrap">
          <div className="labx-hero-inner" style={{ gridTemplateColumns: '1fr', paddingBottom: 26 }}>
            <div>
              <span className="labx-eyebrow">معمل الشهاب · مراجعة</span>
              <h1>القوانين <em>مرتبة على منهجك</em></h1>
              <p>
                كل قانون بصيغته، ومعنى كل رمز فيه، وامتى تستخدمه، ومثال محلول على الطريقة. اختار
                سنتك فوق وشوف قوانينها بس — والقانون اللي بيتدرس في أكتر من سنة بيظهر في كل واحدة منها.
              </p>
            </div>
          </div>
        </div>
      </header>

      <section className="wrap labx-section" style={{ paddingTop: 26 }}>
        <div className="labx-section-head" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <nav className="labx-segment" aria-label="فلتر السنة الدراسية">
            {tabs.map((tab) => (
              <Link
                key={tab.value}
                href={tab.value === 'all' ? '/lab/laws?year=all' : `/lab/laws?year=${tab.value}`}
                className={year === tab.value ? 'is-on' : ''}
                aria-current={year === tab.value ? 'page' : undefined}
              >
                {tab.label}
                <b>{countFor(tab.value)}</b>
              </Link>
            ))}
          </nav>
          <span className="small muted">
            {year === 'all' ? 'بتشوف كل القوانين' : `بتشوف قوانين ${yearLabel(year)}`}
            {year === 'all' ? '' : ' · '}
            {year === 'all' ? null : <Link href="/lab/laws?year=all">شوف الكل</Link>}
          </span>
        </div>

        {!groups.length ? (
          <p className="small muted">مفيش قوانين متسجلة على السنة دي لسه.</p>
        ) : null}

        {groups.map((group, groupIndex) => (
          <div className="labx-group" key={group.key}>
            <div className="labx-group-head">
              <span className="count">{String(groupIndex + 1).padStart(2, '0')}</span>
              <h2>{group.label}</h2>
              <span className="rule" />
              <span className="count">{group.laws.length}</span>
            </div>

            <div className="lawx-grid">
              {group.laws.map((law) => {
                const chips = varChips(law.vars);
                const years = resolveYears(law, overrides);
                return (
                  <article className="lawx-card" key={law.id}>
                    <div className="lawx-top">
                      <div className="lawx-name">{law.name}</div>
                      <div className="lawx-formula" dir="ltr">{law.formula}</div>
                    </div>
                    <div className="lawx-body">
                      <div className="lawx-vars">
                        {chips.map((chip) => (
                          <span className="lawx-var" key={`${law.id}-${chip.symbol}`}>
                            <b>{chip.symbol}</b> {chip.meaning}
                          </span>
                        ))}
                      </div>
                      <p className="lawx-use"><span className="lawx-label">امتى تستخدمه</span>{isolateMath(law.use)}</p>
                      <p className="lawx-example"><span className="lawx-label">مثال محلول</span>{isolateMath(law.example)}</p>
                      <div className="lawx-foot">
                        <span className="lawx-years">
                          {years.map((value) => (
                            <span className="lawx-year" key={value}>{yearLabel(value)}</span>
                          ))}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
