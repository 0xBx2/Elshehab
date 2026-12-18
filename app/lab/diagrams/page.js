import DiagramScene from '@/components/lab/DiagramScene';
import { loadLabSection } from '@/lib/lab/content';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'الرسومات التوضيحية — معمل الشهاب',
  description: 'أجهزة وعمليات كيميائية برسم توضيحي تفاعلي: التقطير، الترشيح، التحليل الكهربي، وحالات المادة.',
};

export default async function DiagramsPage({ searchParams }) {
  const params = await searchParams;
  const DIAGRAMS = await loadLabSection('diagrams');
  const diagram = DIAGRAMS.find((item) => item.id === params?.d) || DIAGRAMS[0];
  const stepIndex = Math.min(Math.max(Number(params?.step) || 0, 0), diagram.steps.length - 1);
  const step = diagram.steps[stepIndex];

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>الرسومات التوضيحية</h1>
          <p>
            كل رسم بيشرح عملية أو جهاز خطوة بخطوة: اختار الرسم، وبعدين امشي على الخطوات والجزء المسؤول بينوّر في
            الرسم نفسه.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <div className="rx-types" style={{ marginBottom: 16 }}>
            {DIAGRAMS.map((item) => (
              <a className={`chip${item.id === diagram.id ? ' is-on' : ''}`} key={item.id} href={`/lab/diagrams?d=${item.id}`}>
                {item.ar}
              </a>
            ))}
          </div>

          <div className="dg-layout">
            <div className="dg-stage">
              <DiagramScene diagramId={diagram.id} active={step.part} />
            </div>

            <div className="dg-info">
              <h2 style={{ fontSize: 20, margin: '0 0 2px' }}>{diagram.ar}</h2>
              <p className="small muted" dir="ltr" style={{ margin: '0 0 8px' }}>{diagram.en}</p>
              <p className="dg-summary">{diagram.summary}</p>

              <ol className="dg-steps">
                {diagram.steps.map((item, index) => (
                  <li key={item.title} className={index === stepIndex ? 'is-on' : ''}>
                    <a href={`/lab/diagrams?d=${diagram.id}&step=${index}`}>
                      <b>{item.title}</b>
                      <span>{item.text}</span>
                    </a>
                  </li>
                ))}
              </ol>

              <div className="dg-nav">
                {stepIndex > 0 ? (
                  <a className="btn btn-ghost" href={`/lab/diagrams?d=${diagram.id}&step=${stepIndex - 1}`}>الخطوة السابقة</a>
                ) : null}
                {stepIndex < diagram.steps.length - 1 ? (
                  <a className="btn btn-primary" href={`/lab/diagrams?d=${diagram.id}&step=${stepIndex + 1}`}>الخطوة اللي بعدها</a>
                ) : (
                  <a className="btn btn-ghost" href={`/lab/diagrams?d=${diagram.id}&step=0`}>من الأول</a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
