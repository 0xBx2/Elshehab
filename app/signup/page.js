import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { SignupForm } from '@/components/auth/Forms';
import { Check } from '@/components/icons';

export const metadata = { title: 'إنشاء حساب' };

export default async function SignupPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const user = await getCurrentUser();
  if (user) redirect(next || '/dashboard');

  const settings = await getSettings();

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div>
          <span className="eyebrow">حساب جديد</span>
          <h2>ابدأ الكيمياء بطريقة مرتبة.</h2>
          <p>حساب واحد بيفتحلك كل كورساتك، دروسك، مذكراتك، وامتحاناتك بدرجاتها.</p>

          <div className="auth-points">
            <div className="auth-point">
              <Check /> الدروس مرتبة بترتيب المنهج، مش مقاطع مبعترة.
            </div>
            <div className="auth-point">
              <Check /> امتحان بعد كل جزء، ودرجتك بتظهر على طول.
            </div>
            <div className="auth-point">
              <Check /> مذكرة PDF مع كل درس تقدر تحمّلها.
            </div>
          </div>
        </div>

        <p className="small" style={{ color: 'rgba(247,243,234,.4)' }}>
          {settings.siteName} · {settings.teacherName}
        </p>
      </aside>

      <div className="auth-form-wrap">
        <div className="auth-card">
          <h1>إنشاء حساب</h1>
          <p>دقيقة واحدة وتقدر تبدأ.</p>
          <SignupForm next={next} />
          <div className="auth-foot">
            عندك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a>
          </div>
        </div>
      </div>
    </div>
  );
}
