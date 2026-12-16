import Link from 'next/link';
import { TERMS } from '@/lib/labels';
import { FlaskMark, MoleculeMark, BeakerMark, TubeMark } from '@/components/chem/Illustrations';

export const metadata = {
  title: 'معمل الشهاب — أدوات الكيمياء التفاعلية',
  description: 'الجدول الدوري، موازنة المعادلات، التفاعلات الكيميائية، الكروت التعليمية ومراجعة القوانين — كلها مجانًا داخل المنصة.',
};

const TOOLS = [
  {
    href: '/lab/periodic-table',
    title: 'الجدول الدوري',
    text: '118 عنصر بالعربي والإنجليزي، بالكتلة والتوزيع الإلكتروني والاستخدامات.',
    icon: MoleculeMark,
    ready: true,
  },
  {
    href: '/lab/balancer',
    title: 'موازنة المعادلات',
    text: 'اكتب المعادلة والموقع يوازنها ويوريك الخطوات، أو يقولك ليه مش ممكن تتوازن.',
    icon: BeakerMark,
    ready: true,
  },
  { href: '/lab/reactions', title: 'التفاعلات الكيميائية', text: 'مكتبة تفاعلات المنهج موزونة، بالشروط والملاحظة اللي بتشوفها.', icon: FlaskMark, ready: true },
  { href: '/lab/flashcards', title: 'الكروت التعليمية', text: 'راجع الرموز والتكافؤ واختبارات الغازات والقوانين كارت ورا كارت.', icon: TubeMark, ready: true },
  { href: '/lab/dictionary', title: 'قاموس الكيمياء', text: 'كل مصطلح بالعربي والإنجليزي، بتعريف ومثال.', icon: MoleculeMark, ready: true },
  { href: '/lab/structures', title: 'بنية الجزيئات', text: 'شكل 17 جزيء وأيون: الذرات والروابط وزواياها والقطبية، مع الأزواج غير الرابطة.', icon: MoleculeMark, ready: true },
  { href: '/lab/diagrams', title: 'الرسومات التوضيحية', text: 'التقطير والترشيح والتحليل الكهربي وحالات المادة، خطوة بخطوة على الرسم نفسه.', icon: FlaskMark, ready: true },
  { href: '/lab/properties', title: 'مستكشف الخواص', text: 'خواص 56 مادة: اللون والحالة والانصهار والغليان والكثافة والذوبان، مع الكتلة المولية.', icon: BeakerMark, ready: true },
  { href: '/lab/laws', title: 'مراجعة القوانين', text: 'القوانين المهمة في المنهج في صفحة واحدة، بمعنى الرموز ومثال محلول.', icon: MoleculeMark, ready: true },
];

export default function LabPage() {
  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>معمل الكيمياء التفاعلي</h1>
          <p>
            أدوات كيمياء حقيقية تشتغل جوه المنصة، مجانًا، من غير أي تطبيق تاني. ابدأ بالجدول الدوري أو موازنة
            المعادلات، وكل أداة جديدة بتنزل هنا.
          </p>
        </div>
      </div>

      <section className="section">
        <div className="wrap">
          <form className="lab-search" action="/lab/search" method="get" style={{ marginBottom: 22 }}>
            <input
              className="input"
              type="search"
              name="q"
              placeholder="دوّر في المعمل: عنصر، تفاعل، كارت، قانون"
              aria-label="بحث في المعمل"
            />
            <button className="btn btn-primary" type="submit">دوّر</button>
          </form>

          <div className="lab-grid">
            {TOOLS.map((tool) => {
              const Icon = tool.icon;
              const body = (
                <>
                  <span className="lab-ico">
                    <Icon />
                  </span>
                  <b>{tool.title}</b>
                  <p>{tool.text}</p>
                  <span className="lab-state">{tool.ready ? 'افتح الأداة' : 'قريبًا'}</span>
                </>
              );
              return tool.ready ? (
                <Link className="lab-card" href={tool.href} key={tool.title}>
                  {body}
                </Link>
              ) : (
                <div className="lab-card is-soon" key={tool.title}>
                  {body}
                </div>
              );
            })}
          </div>

          <p className="small muted" style={{ marginTop: 22 }}>
            كل أدوات المعمل مجانية ومفتوحة لأي طالب، حتى لو مش مشترك في {TERMS.course.theMany}. الامتحانات
            والمذكرات بتاعتك هي اللي محتاجة اشتراك.
          </p>
        </div>
      </section>
    </>
  );
}
