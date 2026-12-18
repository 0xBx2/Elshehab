import FormulaText from '@/components/lab/FormulaText';
import MoleculeViewer from '@/components/lab/MoleculeViewer';
import { GEOMETRIES } from '@/lib/lab/molecules';
import { loadLabSection } from '@/lib/lab/content';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'بنية الجزيئات — معمل الشهاب',
  description: 'شكل الجزيء وزوايا الروابط والقطبية: ميثان، ماء، أمونيا، إيثيلين، بنزين وغيرها برسم تفاعلي.',
};

export default async function StructuresPage({ searchParams }) {
  const params = await searchParams;
  const MOLECULES = await loadLabSection('structures');
  const selected = MOLECULES.find((item) => item.id === params?.m) || MOLECULES.find((item) => item.id === 'h2o') || MOLECULES[0];
  const showLone = params?.lone === '1';

  const sameShape = MOLECULES.filter((item) => item.geometry === selected.geometry && item.id !== selected.id);
  const lonePairs = selected.lone.reduce((total, pair) => total + pair.count, 0);

  const loneHref = (value) => {
    const search = new URLSearchParams();
    search.set('m', selected.id);
    if (value) search.set('lone', '1');
    return `/lab/structures?${search.toString()}`;
  };

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>بنية الجزيئات</h1>
          <p>
            اختار جزيء وشوف شكله الفعلي: الذرات والروابط بترتيبها، الزاوية بين الروابط، والأزواج غير الرابطة اللي
            بتحدد الشكل. الشكل هو اللي بيفسّر القطبية ودرجة الغليان والذوبان.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <div className="rx-types" style={{ marginBottom: 16 }}>
            {MOLECULES.map((item) => (
              <a className={`chip${item.id === selected.id ? ' is-on' : ''}`} key={item.id} href={`/lab/structures?m=${item.id}`}>
                {item.ar}
              </a>
            ))}
          </div>

          <div className="mol-layout">
            <div className="mol-stage">
              <MoleculeViewer molecule={selected} showLone={showLone} />
              <div className="mol-stage-foot">
                <span className="mol-formula"><FormulaText text={selected.formula} /></span>
                <span className="small muted">{selected.en}</span>
              </div>
              <div className="prop-sort" style={{ justifyContent: 'center', marginTop: 8 }}>
                <a className={`chip${showLone ? '' : ' is-on'}`} href={loneHref(false)}>من غير الأزواج</a>
                <a className={`chip${showLone ? ' is-on' : ''}`} href={loneHref(true)}>بيّن الأزواج غير الرابطة</a>
              </div>
            </div>

            <div className="mol-info">
              <h2 style={{ fontSize: 20, margin: '0 0 4px' }}>{selected.ar}</h2>
              <dl className="prop-rows mol-rows">
                <div><dt>الشكل</dt><dd>{GEOMETRIES[selected.geometry] || selected.geometry}</dd></div>
                <div><dt>زاوية الرابطة</dt><dd>{selected.angle === null ? '—' : `${selected.angle}°`}</dd></div>
                <div><dt>القطبية</dt><dd>{selected.polarity}</dd></div>
                <div><dt>نوع الرابطة</dt><dd>{selected.bondType}</dd></div>
                <div><dt>عدد الذرات</dt><dd>{selected.atoms.length}</dd></div>
                <div><dt>عدد الروابط</dt><dd>{selected.bonds.length}</dd></div>
                <div><dt>أزواج غير رابطة</dt><dd>{lonePairs}</dd></div>
              </dl>
              <p className="mol-note">{selected.note}</p>

              {sameShape.length ? (
                <p className="small muted" style={{ marginTop: 12 }}>
                  نفس الشكل: {sameShape.map((item) => item.ar).join('، ')}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mol-table-wrap">
            <table className="prop-table">
              <thead>
                <tr>
                  <th>الجزيء</th>
                  <th>الصيغة</th>
                  <th>الشكل</th>
                  <th>الزاوية</th>
                  <th>القطبية</th>
                </tr>
              </thead>
              <tbody>
                {MOLECULES.map((item) => (
                  <tr key={item.id}>
                    <td><a href={`/lab/structures?m=${item.id}`}>{item.ar}</a></td>
                    <td><FormulaText text={item.formula} /></td>
                    <td>{GEOMETRIES[item.geometry] || item.geometry}</td>
                    <td>{item.angle === null ? '—' : `${item.angle}°`}</td>
                    <td>{item.polarity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
