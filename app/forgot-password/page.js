import { ForgotPasswordForm } from '@/components/auth/EmailForms';

export const metadata = { title: 'استعادة كلمة السر', robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="wrap wrap-narrow" style={{ paddingBlock: '70px 100px' }}>
      <div className="auth-card" style={{ marginInline: 'auto' }}>
        <h1>نسيت كلمة السر؟</h1>
        <p>اكتب بريدك المسجل عندنا، وهنبعتلك رابط تغيير كلمة السر.</p>
        <ForgotPasswordForm />
        <div className="auth-foot">
          <a href="/login">رجوع لتسجيل الدخول</a>
        </div>
      </div>
    </div>
  );
}
