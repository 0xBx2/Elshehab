import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';
import RedeemForm from '@/components/RedeemForm';
import { prisma } from '@/lib/db';
import { num } from '@/lib/format';
import { Check, Ticket, WhatsApp } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تفعيل كود اشتراك', robots: { index: false, follow: false } };

export default async function RedeemPage({ searchParams }) {
  const user = await requireUser('/redeem');
  const params = (await searchParams) || {};
  const initialCode = typeof params.code === 'string' ? params.code : '';

  // أكواد الكوتة اللي لسه فيها حصص: الطالب يكمّل منها من غير ما يكتب الكود تاني
  const quotaCodes = await prisma.code.findMany({
    where: { scope: 'quota', usedByUserId: user.id, isActive: true },
    select: { code: true, lessonQuota: true, quotaUsed: true },
    orderBy: { createdAt: 'desc' },
  });
  const openQuotas = quotaCodes
    .map((row) => ({ ...row, remaining: Math.max(0, Number(row.lessonQuota || 0) - row.quotaUsed) }))
    .filter((row) => row.remaining > 0);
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
            <span className="mono">تفعيل</span>
          </div>
          <div className="panel-body">
            <p className="small muted" style={{ marginBottom: 18 }}>
              اكتب الكود اللي وصلك من الأستاذ بعد التحويل. الدرس بيفتح على طول في حسابك.
            </p>

            {openQuotas.length ? (
              <div className="panel" style={{ marginBottom: 18, background: 'var(--band)' }}>
                <div className="panel-body">
                  <h3 style={{ fontSize: 15, marginBottom: 8 }}>أكوادك اللي لسه فيها حصص</h3>
                  {openQuotas.map((row) => (
                    <div className="fact" key={row.code}>
                      <span>
                        كود بيفتح <b>{num(row.lessonQuota)}</b> حصص — فاضل لك <b>{num(row.remaining)}</b>
                      </span>
                      <a className="btn btn-quiet btn-sm" href={`/redeem?code=${encodeURIComponent(row.code)}`}>
                        اختار حصة
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <RedeemForm initialCode={initialCode} />

            <hr className="divider" />

            <div className="stack-12">
              <div className="cred">
                <Check /> الكود بيتفعّل مرة واحدة على حساب واحد.
              </div>
              <div className="cred">
                <Check /> لو الكود مش شغال، كلّم الأستاذ على واتساب وهو بيظبطه.
              </div>
              <div className="cred">
                <Check /> بعد التفعيل هتلاقي الدرس في لوحة حسابك.
              </div>
            </div>
          </div>
        </div>

        <aside>
          <div className="card card-pad">
            <span className="eyebrow">محتاج كود؟</span>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>الدفع بفودافون كاش أو إنستاباي</h3>
            <p className="small muted" style={{ lineHeight: 1.9 }}>
              حوّل قيمة الدرس، ابعت صورة التحويل على واتساب، والأستاذ بيبعتلك كود اشتراك.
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
              تصفح الدروس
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
