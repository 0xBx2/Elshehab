import { getSettings } from '@/lib/settings';
import { fmtPhone, intlPhone } from '@/lib/format';
import { Ticket, WhatsApp } from '@/components/icons';

export const metadata = {
  title: 'تواصل',
  description: 'تواصل مع أستاذ الكيمياء محمد سامي شهاب — واتساب وموبايل وحسابات التواصل.',
};

export default async function ContactPage() {
  const settings = await getSettings();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent('أهلاً، محتاج أسأل عن كورسات الكيمياء')}`
    : '';

  const rows = [
    settings.phone ? { label: 'موبايل', value: fmtPhone(settings.phone) } : null,
    settings.vodafoneCash ? { label: 'فودافون كاش', value: fmtPhone(settings.vodafoneCash) } : null,
    settings.instapay ? { label: 'إنستاباي', value: settings.instapay } : null,
    settings.facebook ? { label: 'فيسبوك', value: settings.facebook } : null,
    settings.youtube ? { label: 'يوتيوب', value: settings.youtube } : null,
    settings.telegram ? { label: 'تيليجرام', value: settings.telegram } : null,
  ].filter(Boolean);

  return (
    <div className="wrap" style={{ paddingBlock: '52px 90px' }}>
      <div className="dash-grid">
        <div>
          <span className="eyebrow">تواصل</span>
          <h1 className="section-title" style={{ marginBottom: 12 }}>
            محتاج تسأل عن حاجة؟
          </h1>
          <p className="lead" style={{ marginBottom: 26 }}>
            للاشتراك أو تفعيل كود أو أي مشكلة في حسابك، كلّم الأستاذ على واتساب — أسرع طريقة للرد.
          </p>

          {waLink ? (
            <a className="btn btn-primary" href={waLink} target="_blank" rel="noopener noreferrer">
              <WhatsApp width={18} height={18} />
              افتح محادثة واتساب
            </a>
          ) : null}

          <div className="card card-pad" style={{ marginTop: 26 }}>
            <h2 style={{ fontSize: 16, marginBottom: 12 }}>بيانات التواصل</h2>
            {rows.length ? (
              rows.map((row) => (
                <div className="fact" key={row.label}>
                  <span>{row.label}</span>
                  <b className="mono" style={{ fontSize: 13 }}>
                    {row.value}
                  </b>
                </div>
              ))
            ) : (
              <p className="small muted">
                الأرقام لسه ما اتظبطتش. الأستاذ بيضيفها من لوحة التحكم &gt; الإعدادات.
              </p>
            )}
          </div>
        </div>

        <aside>
          <div className="card card-pad">
            <span className="eyebrow">الاشتراك</span>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>3 خطوات بس</h3>
            <div className="stack-12">
              <div className="cred">
                <span className="chip">1</span> حوّل قيمة الكورس على فودافون كاش أو إنستاباي.
              </div>
              <div className="cred">
                <span className="chip">2</span> ابعت صورة التحويل على واتساب.
              </div>
              <div className="cred">
                <span className="chip">3</span> استلم الكود وفعّله من صفحة التفعيل.
              </div>
            </div>

            <a className="btn btn-dark btn-block" href="/redeem" style={{ marginTop: 18 }}>
              <Ticket width={16} height={16} />
              تفعيل كود
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
