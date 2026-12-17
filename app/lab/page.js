import Link from 'next/link';
import { TERMS } from '@/lib/labels';
import { Search } from '@/components/icons';

export const metadata = {
  title: 'معمل الشهاب — أدوات الكيمياء التفاعلية',
  description: 'الجدول الدوري، موازنة المعادلات، التفاعلات الكيميائية، الكروت التعليمية ومراجعة القوانين — كلها مجانًا داخل المنصة.',
};

const TOOLS = [
  {
    href: '/lab/periodic-table',
    title: 'الجدول الدوري',
    text: '118 عنصر بالعربي والإنجليزي، بالكتلة والتوزيع الإلكتروني والاستخدامات.',
    tag: '118 عنصر',
    feature: true,
  },
  {
    href: '/lab/balancer',
    title: 'موازنة المعادلات',
    text: 'اكتب المعادلة، والموقع يوازنها ويوريك الخطوات أو يقولك ليه مستحيلة.',
    tag: 'خطوة بخطوة',
  },
  { href: '/lab/reactions', title: 'التفاعلات الكيميائية', text: 'مكتبة تفاعلات المنهج موزونة، بالشروط والملاحظة.', tag: '37 تفاعل' },
  { href: '/lab/flashcards', title: 'الكروت التعليمية', text: 'راجع الرموز والتكافؤ والغازات كارت ورا كارت.', tag: '56 كارت' },
  { href: '/lab/dictionary', title: 'قاموس الكيمياء', text: 'كل مصطلح بالعربي والإنجليزي، بتعريف ومثال.', tag: '51 مصطلح' },
  { href: '/lab/structures', title: 'بنية الجزيئات', text: 'شكل الجزيئات والأيونات: الذرات والزوايا والقطبية.', tag: '17 شكل' },
  { href: '/lab/diagrams', title: 'الرسومات التوضيحية', text: 'التقطير والترشيح والتحليل الكهربي، خطوة على الرسم.', tag: '4 عمليات' },
  { href: '/lab/properties', title: 'مستكشف الخواص', text: 'خواص المواد: اللون والانصهار والغليان والكثافة.', tag: '56 مادة' },
  { href: '/lab/laws', title: 'مراجعة القوانين', text: 'قوانين المنهج بصيغتها ورموزها، وامتى تستخدمها، ومثال محلول — مقسومة على السنوات.', tag: '20 قانون' },
];

/** رسم المعمل في الهيرو: كيمياء، مش أيقونة عامة. */
function BenchArt() {
  return (
    <svg viewBox="0 0 320 240" role="img" aria-label="رسم توضيحي: دورق ومجموعة ذرات">
      <defs>
        <linearGradient id="labx-liquid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f2c14e" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="labx-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.03" />
        </linearGradient>
      </defs>

      <circle cx="246" cy="58" r="4" fill="#f2c14e" />
      <circle cx="268" cy="86" r="2.5" fill="#22d3ee" opacity="0.8" />
      <circle cx="226" cy="96" r="2" fill="#f2c14e" opacity="0.6" />

      <path d="M128 40h34v42l34 62a26 26 0 0 1-23 38h-56a26 26 0 0 1-23-38l34-62z" fill="url(#labx-glass)" stroke="#f2c14e" strokeOpacity="0.55" strokeWidth="1.5" />
      <path d="M110 158h70a26 26 0 0 1-23 24h-24a26 26 0 0 1-23-24z" fill="url(#labx-liquid)" />
      <line x1="122" y1="60" x2="168" y2="60" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />

      <g opacity="0.95">
        <line x1="226" y1="150" x2="258" y2="126" stroke="#22d3ee" strokeOpacity="0.5" strokeWidth="1.5" />
        <line x1="226" y1="150" x2="252" y2="176" stroke="#22d3ee" strokeOpacity="0.5" strokeWidth="1.5" />
        <line x1="258" y1="126" x2="252" y2="176" stroke="#f2c14e" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx="226" cy="150" r="9" fill="#0f1a2e" stroke="#f2c14e" strokeWidth="1.5" />
        <circle cx="258" cy="126" r="6" fill="#0f1a2e" stroke="#22d3ee" strokeWidth="1.5" />
        <circle cx="252" cy="176" r="5" fill="#0f1a2e" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.2" />
      </g>

      <g stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1">
        <line x1="40" y1="196" x2="290" y2="196" />
        <line x1="60" y1="204" x2="270" y2="204" strokeOpacity="0.08" />
      </g>
    </svg>
  );
}

export default function LabPage() {
  const [feature, ...rest] = TOOLS;

  return (
    <>
      <header className="labx-hero">
        <div className="wrap">
          <div className="labx-hero-inner">
            <div>
              <span className="labx-eyebrow">معمل الشهاب</span>
              <h1>
                كل الكيمياء اللي محتاجها
                <br />
                <em>تشتغل قدامك</em>، مش تتقرا بس.
              </h1>
              <p>
                أدوات حقيقية جوه المنصة: توازن معادلة، تدوّر على عنصر، تشوف شكل جزيء، أو تراجع قوانين
                المنهج. مجانًا لأي طالب، من غير أي تطبيق تاني.
              </p>
              <div className="labx-stats">
                <span className="labx-stat"><b>9</b><span>أدوات</span></span>
                <span className="labx-stat"><b>118</b><span>عنصر</span></span>
                <span className="labx-stat"><b>37</b><span>تفاعل موزون</span></span>
                <span className="labx-stat"><b>20</b><span>قانون</span></span>
              </div>
            </div>
            <div className="labx-bench"><BenchArt /></div>
          </div>
        </div>
      </header>

      <div className="wrap">
        <form className="labx-searchbar" action="/lab/search" method="get">
          <Search width={18} height={18} />
          <input
            type="search"
            name="q"
            placeholder="دوّر في المعمل كله: عنصر، تفاعل، كارت، قانون، مصطلح"
            aria-label="بحث في المعمل"
          />
          <button className="btn btn-primary" type="submit">دوّر</button>
        </form>
      </div>

      <section className="wrap labx-section">
        <div className="labx-section-head">
          <h2>أدوات المعمل</h2>
          <span>اضغط أي أداة وابدأ — مفيش تسجيل مطلوب</span>
        </div>

        <div className="labx-tools">
          <Link className="labx-tool is-feature" href={feature.href}>
            <span className="labx-tool-index">01 — {feature.tag}</span>
            <b>{feature.title}</b>
            <p>{feature.text}</p>
            <span className="labx-tool-go">افتح الأداة</span>
            <svg className="labx-feature-art" viewBox="0 0 200 120" aria-hidden="true">
              <g stroke="#f2c14e" strokeOpacity="0.55" strokeWidth="1.2" fill="none">
                <rect x="6" y="6" width="34" height="34" rx="6" />
                <rect x="46" y="6" width="34" height="34" rx="6" />
                <rect x="86" y="6" width="34" height="34" rx="6" />
                <rect x="126" y="6" width="34" height="34" rx="6" />
                <rect x="166" y="6" width="28" height="34" rx="6" />
                <rect x="6" y="46" width="34" height="34" rx="6" />
                <rect x="46" y="46" width="34" height="34" rx="6" />
                <rect x="86" y="46" width="34" height="34" rx="6" />
                <rect x="126" y="46" width="34" height="34" rx="6" />
                <rect x="166" y="46" width="28" height="34" rx="6" />
                <rect x="6" y="86" width="34" height="28" rx="6" />
                <rect x="46" y="86" width="34" height="28" rx="6" />
                <rect x="86" y="86" width="34" height="28" rx="6" />
                <rect x="126" y="86" width="34" height="28" rx="6" />
                <rect x="166" y="86" width="28" height="28" rx="6" />
              </g>
              <rect x="46" y="46" width="34" height="34" rx="6" fill="#f2c14e" fillOpacity="0.28" stroke="#f2c14e" />
              <rect x="126" y="46" width="34" height="34" rx="6" fill="#22d3ee" fillOpacity="0.16" stroke="#22d3ee" strokeOpacity="0.7" />
            </svg>
          </Link>

          {rest.map((tool, index) => (
            <Link className="labx-tool" href={tool.href} key={tool.title}>
              <span className="labx-tool-index">{String(index + 2).padStart(2, '0')} — {tool.tag}</span>
              <b>{tool.title}</b>
              <p>{tool.text}</p>
              <span className="labx-tool-go">افتح الأداة</span>
            </Link>
          ))}
        </div>

        <p className="labx-note">
          كل أدوات المعمل مجانية ومفتوحة لأي طالب، حتى لو مش مشترك في {TERMS.course.theMany}. الامتحانات
          والمذكرات بتاعتك هي اللي محتاجة اشتراك.
        </p>
      </section>
    </>
  );
}
