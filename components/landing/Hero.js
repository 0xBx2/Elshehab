import { ArrowLeft, Check, Clipboard, Play } from '@/components/icons';
import ChemScene from '@/components/chem/ChemScene';

function splitTitle(title) {
  const raw = String(title || '').trim();
  const idx = raw.search(/[،,.]/);
  if (idx === -1 || idx >= raw.length - 1) return { first: raw, highlight: '' };
  return { first: raw.slice(0, idx + 1), highlight: raw.slice(idx + 1).trim() };
}

/** رسم معملي خفيف في خلفية الهيرو */
function LabDecor() {
  return (
    <svg className="lab-decor" viewBox="0 0 600 600" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.2" opacity="0.5">
        <path d="M300 120l52 30v60l-52 30-52-30v-60z" />
        <path d="M248 150l-40-23M352 150l40-23M300 240v46M300 286l-52 30M300 286l52 30" />
        <circle cx="196" cy="120" r="10" />
        <circle cx="404" cy="120" r="10" />
        <circle cx="248" cy="324" r="10" />
        <circle cx="352" cy="324" r="10" />
      </g>
      <g stroke="currentColor" strokeWidth="1.2" opacity="0.35">
        <path d="M430 400h44l-22 44z" />
        <path d="M452 400v-26M440 444h24" />
        <rect x="120" y="380" width="26" height="52" rx="4" />
        <path d="M133 380v-16" />
      </g>
    </svg>
  );
}

export default function Hero({ settings }) {
  const { first, highlight } = splitTitle(settings.heroTitle);
  const photo = settings.teacherPhoto || '/img/teacher.png';

  return (
    <section className="hero">
      <ChemScene />
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <span className="eyebrow">
            {settings.teacherTitle} · {settings.teacherName}
          </span>
          <h1 className="hero-title">
            {first} {highlight ? <span className="hl">{highlight}</span> : null}
          </h1>
          <p className="hero-lead">{settings.heroLead}</p>

          <div className="hero-cta">
            <a className="btn btn-primary" href="/courses">
              تصفح الدروس
              <ArrowLeft />
            </a>
            <a className="btn btn-on-dark" href="/redeem">
              عندي كود اشتراك
            </a>
          </div>

          <div className="hero-meta">
            <span>حصص فيديو مرتبة على المنهج</span>
            <span className="sep" />
            <span>مذكرة PDF مع كل حصة</span>
            <span className="sep" />
            <span>امتحانات بتصحيح فوري</span>
          </div>
        </div>

        <div className="hero-visual">
          <LabDecor />
          <div className="hero-portrait">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo === '/img/teacher.png' ? (
              // الصورة الافتراضية: نسخة WebP أخف بكتير، والـPNG احتياطي للمتصفحات القديمة.
              // دي أكبر حاجة بتظهر في أول شاشة، فأولوية تحميلها عالية.
              <picture>
                <source srcSet="/img/teacher.webp" type="image/webp" />
                <img src={photo} alt={settings.teacherName} width={451} height={888} fetchPriority="high" decoding="async" />
              </picture>
            ) : (
              <img src={photo} alt={settings.teacherName} width={451} height={888} fetchPriority="high" decoding="async" />
            )}
          </div>

          <div className="hero-chip">
            <span className="hero-chip-ico">
              <Clipboard width={16} height={16} />
            </span>
            <div>
              <b>تصحيح فوري</b>
              <span>الدرجة بتظهر بعد التسليم</span>
            </div>
          </div>

          <div className="hero-chip alt">
            <span className="hero-chip-ico play">
              <Play width={14} height={14} />
            </span>
            <div>
              <b>فيديو + مذكرة</b>
              <span>مع كل حصة</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
