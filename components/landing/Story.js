import { ArrowLeft, Check, WhatsApp } from '@/components/icons';
import { fmtPhone } from '@/lib/format';

export function About({ settings, waLink }) {
  const initials = String(settings.teacherName || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join(' ');

  return (
    <section className="section" id="about">
      <div className="wrap about-grid">
        <div className="portrait">
          {(settings.teacherPhoto || '/img/teacher.png') ? (
            // eslint-disable-next-line @next/next/no-img-element
            settings.teacherPhoto ? (
              <img src={settings.teacherPhoto} alt={settings.teacherName} width={451} height={888} loading="lazy" decoding="async" />
            ) : (
              <picture>
                <source srcSet="/img/teacher.webp" type="image/webp" />
                <img src="/img/teacher.png" alt={settings.teacherName} width={451} height={888} loading="lazy" decoding="async" />
              </picture>
            )
          ) : (
            <>
              <svg className="portrait-orbit" viewBox="0 0 400 500" fill="none" aria-hidden="true">
                <ellipse cx="200" cy="250" rx="170" ry="80" stroke="#f7f3ea" strokeOpacity=".18" />
                <ellipse cx="200" cy="250" rx="170" ry="80" stroke="#f7f3ea" strokeOpacity=".12" transform="rotate(55 200 250)" />
                <ellipse cx="200" cy="250" rx="170" ry="80" stroke="#f7f3ea" strokeOpacity=".12" transform="rotate(-55 200 250)" />
              </svg>
              <span className="portrait-mono">{initials}</span>
            </>
          )}
          <div className="portrait-label">
            <b>{settings.teacherName}</b>
            <span>{settings.teacherTitle}</span>
          </div>
        </div>

        <div>
          <span className="eyebrow">عن الأستاذ</span>
          <h2 className="section-title">{settings.teacherName}</h2>
          <p className="section-sub" style={{ whiteSpace: 'pre-line' }}>
            {settings.aboutText}
          </p>

          <blockquote className="about-quote">{settings.quote}</blockquote>

          <div className="cred-list">
            <div className="cred">
              <Check /> شرح مبني على الفهم، مش حفظ معادلات.
            </div>
            <div className="cred">
              <Check /> مذكرة PDF مع كل حصة، مرتبة بنفس ترتيب الشرح.
            </div>
            <div className="cred">
              <Check /> امتحانات بتصحح فورًا وتوريك الإجابة الصح وسببها.
            </div>
          </div>

          {waLink ? (
            <div className="row" style={{ marginTop: 26 }}>
              <a className="btn btn-dark" href={waLink} target="_blank" rel="noopener noreferrer">
                <WhatsApp width={18} height={18} />
                كلّم الأستاذ على واتساب
              </a>
              {settings.phone ? <span className="mono small muted">{fmtPhone(settings.phone)}</span> : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: 'إزاي أفعّل كود الاشتراك؟',
    a: 'سجّل حساب جديد أو ادخل على حسابك، افتح صفحة «تفعيل الكود»، اكتب الكود اللي وصلك من الأستاذ، والدرس بيفتح على طول في لوحة حسابك.',
  },
  {
    q: 'الكود بيشتغل على أكتر من حساب؟',
    a: 'الكود بيتفعّل على حساب واحد. لو عندك أكتر من طالب في البيت، كل واحد محتاج كود وحساب لوحده.',
  },
  {
    q: 'الدرس بيفضل مفتوح لحد امتى؟',
    a: 'على حسب مدة الاشتراك اللي الأستاذ محدّدها مع الكود. لو الكود من غير مدة، الدرس بيفضل مفتوح في حسابك.',
  },
  {
    q: 'أقدر أحمّل المذكرات؟',
    a: 'أيوه، كل مذكرة PDF في الدرس بتفتح وتتحمّل من صفحة الحصة طول ما اشتراكك ساري.',
  },
  {
    q: 'نسيت كلمة السر، أعمل إيه؟',
    a: 'كلّم الأستاذ على واتساب وهو بيظبطلك الدخول لحسابك.',
  },
  {
    q: 'في دفع بالفيزا أو الكارت؟',
    a: 'حاليًا الدفع بفودافون كاش أو إنستاباي، وبعدها بتستلم كود الاشتراك. مفيش دفع بكارت على الموقع.',
  },
];

export function Faq() {
  return (
    <section className="section section-tight">
      <div className="wrap wrap-narrow">
        <div className="section-head" style={{ marginBottom: 18 }}>
          <div>
            <span className="eyebrow">أسئلة شائعة</span>
            <h2 className="section-title">قبل ما تبدأ</h2>
          </div>
        </div>

        <div className="faq">
          {FAQ_ITEMS.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CtaBand({ settings, waLink }) {
  return (
    <section className="cta-band">
      <div className="wrap cta-inner">
        <div>
          <h2 className="cta-title">جاهز تبدأ الكيمياء صح؟</h2>
          <p className="cta-sub">
            اعمل حساب، اختار الدرس، وفعّل كودك. ولو محتاج تسأل الأول، الأستاذ موجود على واتساب.
          </p>
        </div>
        <div className="row">
          <a className="btn btn-primary" href="/signup">
            اعمل حساب
            <ArrowLeft />
          </a>
          {waLink ? (
            <a className="btn btn-on-dark" href={waLink} target="_blank" rel="noopener noreferrer">
              <WhatsApp width={18} height={18} />
              واتساب
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
