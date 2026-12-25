import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate, num } from '@/lib/format';
import { startTwoFactorAction } from '@/lib/actions/two-factor';
import { TwoFactorPanel } from '@/components/admin/TwoFactorPanel';
import { otpauthUrl } from '@/lib/totp';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'أمان الحساب', robots: { index: false, follow: false } };

export default async function AdminSecurityPage({ searchParams }) {
  const params = await searchParams;
  // الصفحة دي بتترندر بالتوازي مع الـlayout، فمش مسموح تفترض وجود مستخدم
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({
    where: { id: me.id },
    select: { name: true, phone: true, email: true, totpEnabledAt: true, totpPendingSecret: true, totpPendingAt: true, totpRecovery: true, lastLoginAt: true },
  });

  const enabled = Boolean(user.totpEnabledAt);
  const pending = !enabled && Boolean(user.totpPendingSecret);
  const recoveryLeft = user.totpRecovery ? JSON.parse(user.totpRecovery).length : 0;
  const enrol = params?.enrol === '1' || pending;

  return (
    <div className="page-head">
      <div className="page-title">
        <h1>أمان الحساب</h1>
        <p>التحقق بخطوتين لحساب الإدارة: كلمة السر لوحدها مش كفاية لو حد شافها.</p>
      </div>

      {params?.ok ? <div className="alert alert-ok">{params.ok}</div> : null}
      {params?.err ? <div className="alert alert-error">{params.err}</div> : null}

      <section className="panel">
        <h2>الحالة</h2>
        <table className="table">
          <tbody>
            <tr>
              <th>التحقق بخطوتين</th>
              <td>{enabled ? `مفعّل من ${fmtDate(user.totpEnabledAt)}` : 'متوقف'}</td>
            </tr>
            {enabled ? (
              <tr>
                <th>أكواد الاسترداد الباقية</th>
                <td>
                  {num(recoveryLeft)} من 10
                  {recoveryLeft <= 3 ? <span className="small"> — قلّالين، اعمل أكواد جديدة من الإيقاف والتفعيل</span> : null}
                </td>
              </tr>
            ) : null}
            <tr>
              <th>آخر دخول</th>
              <td>{user.lastLoginAt ? fmtDate(user.lastLoginAt) : '—'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {enabled ? (
        <TwoFactorPanel mode="enabled" />
      ) : enrol && user.totpPendingSecret ? (
        <TwoFactorPanel
          mode="enrolling"
          secret={user.totpPendingSecret}
          otpauth={otpauthUrl({ secret: user.totpPendingSecret, account: user.email || user.phone })}
        />
      ) : (
        <section className="panel">
          <h2>تفعيل التحقق بخطوتين</h2>
          <p className="small">
            هنجيب سر جديد، تضيفه في تطبيق المصادقة على موبايلك، وبعدين تأكد بكود واحد. مفيش تغيير قبل التأكيد.
          </p>
          <form action={startTwoFactorAction}>
            <button className="btn btn-primary" type="submit">
              ابدأ التفعيل
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
