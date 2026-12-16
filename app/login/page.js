import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { LoginForm } from '@/components/auth/Forms';
import { Check } from '@/components/icons';

export const metadata = { title: 'تسجيل الدخول' };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const user = await getCurrentUser();
  if (user) redirect(next || (user.role === 'admin' ? '/admin' : '/dashboard'));

  const settings = await getSettings();

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div>
          <span className="eyebrow">دخول الطلاب</span>
          <h2>كمّل من المكان اللي وقفت فيه.</h2>
          <p>دروسك، مذكراتك، وامتحاناتك كلها محفوظة في حسابك — ونتايجك بتفضل معاك.</p>

          <div className="auth-points">
            <div className="auth-point">
              <Check /> تقدمك في كل كورس محفوظ.
            </div>
            <div className="auth-point">
              <Check /> محاولات الامتحانات ودرجاتك في مكان واحد.
            </div>
            <div className="auth-point">
              <Check /> مذكرات PDF لكل درس طول ما اشتراكك ساري.
            </div>
          </div>
        </div>

        <p className="small" style={{ color: 'rgba(247,243,234,.4)' }}>
          {settings.siteName} · {settings.teacherName}
        </p>
      </aside>

      <div className="auth-form-wrap">
        <div className="auth-card">
          <h1>تسجيل الدخول</h1>
          <p>ادخل برقم الموبايل أو البريد الإلكتروني.</p>
          <LoginForm next={next} />
          <div className="auth-foot">
            لسه معندكش حساب؟ <a href="/signup">اعمل حساب جديد</a>
            <br />
            <span className="small">ولي أمر؟ <a href="/signup/parent">اعمل حساب ولي أمر</a></span>
          </div>
        </div>
      </div>
    </div>
  );
}
