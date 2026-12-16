import { LAWS, LAW_GROUPS } from '@/lib/lab/laws';

export const metadata = {
  title: 'مراجعة القوانين — معمل الشهاب',
  description: 'قوانين الكيمياء المهمة في صفحة واحدة: القانون، رموزه، امتى تستخدمه، ومثال محلول.',
};

export default function LawsPage() {
  const groups = Object.entries(LAW_GROUPS).map(([key, label]) => ({
    key,
    label,
    laws: LAWS.filter((law) => law.group === key),
  }));

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>مراجعة القوانين</h1>
          <p>
            كل قانون في المنهج في صفحة واحدة: القانون نفسه، معنى رموزه، امتى تستخدمه، ومثال محلول تشوف
            بيه الطريقة.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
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
