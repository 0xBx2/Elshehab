import { ResetPasswordForm } from '@/components/auth/EmailForms';

export const metadata = { title: 'كلمة سر جديدة', robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ searchParams }) {
  const params = await searchParams;
  const token = String(params?.token || '');

  return (
    <div className="wrap wrap-narrow" style={{ paddingBlock: '70px 100px' }}>
      <div className="auth-card" style={{ marginInline: 'auto' }}>
        <h1>كلمة سر جديدة</h1>
        <p>اختار كلمة سر جديدة لحسابك.</p>
        {token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div className="alert alert-error">الرابط ناقص. اطلب رابط جديد من صفحة استعادة كلمة السر.</div>
        )}
        <div className="auth-foot">
          <a href="/login">تسجيل الدخول</a>
        </div>
      </div>
    </div>
  );
}
