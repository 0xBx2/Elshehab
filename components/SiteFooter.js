import { Brand } from './Logo';
import { WhatsApp } from './icons';
import { fmtPhone, intlPhone } from '@/lib/format';

export default function SiteFooter({ settings }) {
  const year = new Date().getFullYear();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً أستاذ ${settings.teacherName}، عايز أسأل عن الكورسات`)}`
    : '';

  return (
    <footer className="site-foot">
      <div className="wrap foot-grid">
        <div className="foot-brand">
          <Brand settings={settings} />
          <p className="foot-note">{settings.tagline}</p>
          {settings.phone ? (
            <p className="foot-note mono" style={{ marginTop: 10, direction: 'ltr', textAlign: 'right' }}>
              {fmtPhone(settings.phone)}
            </p>
          ) : null}
        </div>

        <div className="foot-col">
          <h4 className="foot-title">المنصة</h4>
          <a href="/courses">الكورسات</a>
          <a href="/about">عن الأستاذ</a>
          <a href="/contact">تواصل معانا</a>
        </div>

        <div className="foot-col">
          <h4 className="foot-title">حسابك</h4>
          <a href="/login">تسجيل الدخول</a>
          <a href="/signup">إنشاء حساب</a>
          <a href="/redeem">تفعيل كود اشتراك</a>
        </div>

        <div className="foot-col">
          <h4 className="foot-title">الدفع</h4>
          <span className="small" style={{ color: 'rgba(247,243,234,.55)' }}>
            فودافون كاش
            <br />
            إنستاباي
          </span>
          {waLink ? (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="row" style={{ marginTop: 6 }}>
              <WhatsApp width={16} height={16} />
              واتساب
            </a>
          ) : null}
        </div>
      </div>

      <div className="wrap rights">
        <p>
          <span className="mono">© {year}</span> {settings.siteName} — جميع الحقوق محفوظة.
        </p>
        <p className="mono" style={{ fontSize: 11.5 }}>
          BUILT BY 0xBx2
        </p>
      </div>
    </footer>
  );
}
