import { confirmEmail } from '@/lib/email-tokens';
import { CheckCircle, Alert } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تأكيد البريد', robots: { index: false, follow: false } };

export default async function ConfirmEmailPage({ searchParams }) {
  const params = await searchParams;
  const token = String(params?.token || '');

  const result = token ? await confirmEmail(token) : { ok: false, code: 'INVALID' };

  const messages = {
    INVALID: 'الرابط مش صالح أو اتستخدم قبل كده. تقدر تطلب رابط جديد من صفحة حسابك.',
    EXPIRED: 'الرابط انتهت صلاحيته (24 ساعة). ادخل حسابك واطلب رابط تأكيد جديد.',
  };

  return (
    <div className="wrap wrap-narrow" style={{ paddingBlock: '70px 100px' }}>
      <div className="card card-pad center">
        {result.ok ? (
          <>
            <div className="feature-ico teal" style={{ margin: '0 auto 16px' }}>
              <CheckCircle />
            </div>
            <h1 style={{ fontSize: 24, marginBottom: 8 }}>تم تأكيد بريدك</h1>
            <p className="muted" style={{ marginBottom: 20 }}>
              حسابك جاهز. تقدر تكمل من صفحة حسابك.
            </p>
            <a className="btn btn-primary" href="/dashboard">
              حسابي
            </a>
          </>
        ) : (
          <>
            <div className="feature-ico" style={{ margin: '0 auto 16px', background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              <Alert />
            </div>
            <h1 style={{ fontSize: 22, marginBottom: 8 }}>مش قادرين نأكد بريدك</h1>
            <p className="muted" style={{ marginBottom: 20 }}>
              {messages[result.code] || messages.INVALID}
            </p>
            <a className="btn btn-primary" href="/dashboard">
              حسابي
            </a>
          </>
        )}
      </div>
    </div>
  );
}
