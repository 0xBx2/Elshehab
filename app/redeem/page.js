import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';
import RedeemForm from '@/components/RedeemForm';
import { Check, Ticket, WhatsApp } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تفعيل كود اشتراك', robots: { index: false, follow: false } };

export default async function RedeemPage() {
  const user = await requireUser('/redeem');
  const settings = await getSettings();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent('أهلاً، محتاج كود اشتراك في المنصة')}`
    : '';

  return (
    <div className="wrap" style={{ paddingBlock: '48px 80px' }}>
      <div className="dash-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>تفعيل كود اشتراك</h2>
            <span className="mono">REDEEM</span>
          </div>
          <div className="panel-body">
            <p className="small muted" style={{ marginBottom: 18 }}>
              اكتب الكود اللي وصلك من الأستاذ بعد التحويل. الكورس بيفتح على طول في حسابك.
            </p>

            <RedeemForm />

            <hr className="divider" />

            <div className="stack-12">
              <div className="cred">
                <Check /> الكود بيتفعّل مرة واحدة على حساب واحد.
              </div>
              <div className="cred">
                <Check /> لو الكود مش شغال، كلّم الأستاذ على واتساب وهو بيظبطه.
              </div>
              <div className="cred">
                <Check /> بعد التفعيل هتلاقي الكورس في لوحة حسابك.
              </div>
            </div>
          </div>
        </div>

        <aside>
          <div className="card card-pad">
            <span className="eyebrow">محتاج كود؟</span>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>الدفع بفودافون كاش أو إنستاباي</h3>
            <p className="small muted" style={{ lineHeight: 1.9 }}>
              حوّل قيمة الكورس، ابعت صورة التحويل على واتساب، والأستاذ بيبعتلك كود اشتراك.
            </p>

            <div className="pay-chips">
              <span className="pay-chip vodafone">
                <span className="mark-dot" />
                فودافون كاش
              </span>
              <span className="pay-chip instapay">
                <span className="mark-dot" />
                إنستاباي
              </span>
            </div>

            {waLink ? (
              <a className="btn btn-dark btn-block" href={waLink} target="_blank" rel="noopener noreferrer" style={{ marginTop: 16 }}>
                <WhatsApp width={17} height={17} />
                كلّم الأستاذ
              </a>
            ) : null}

            <a className="btn btn-ghost btn-block" href="/courses" style={{ marginTop: 8 }}>
              <Ticket width={16} height={16} />
              تصفح الكورسات
            </a>
          </div>

          <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
            داخل بحساب {user.name}
          </p>
        </aside>
      </div>
    </div>
  );
}
