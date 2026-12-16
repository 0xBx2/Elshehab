import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { ParentSignupForm } from '@/components/auth/ParentForms';
import { Check } from '@/components/icons';

export const metadata = { title: 'حساب ولي أمر' };

export default async function ParentSignupPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === 'parent' ? '/parent' : user.role === 'admin' ? '/admin' : '/dashboard');

  const settings = await getSettings();

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div>
          <span className="eyebrow">حساب ولي أمر</span>
          <h2>تابع مستوى ابنك أول بأول.</h2>
          <p>
            حساب ولي الأمر بيربطك بحساب ابنك بالكود اللي هو بس شايفه في لوحته — مش برقم الموبايل لوحده.
          </p>

          <div className="auth-points">
            <div className="auth-point">
              <Check /> تشوف الدروس اللي خلّصها في كل كورس.
            </div>
            <div className="auth-point">
              <Check /> تشوف درجاته في كل امتحان ومحاولاته.
            </div>
            <div className="auth-point">
              <Check /> مفيش حد تاني بيقدر يشوف بيانات ابنك — لا طالب ولا ولي أمر تاني.
            </div>
          </div>
        </div>

        <p className="small" style={{ color: 'rgba(247,243,234,.4)' }}>
          {settings.siteName} · {settings.teacherName}
        </p>
      </aside>

      <div className="auth-form-wrap">
        <div className="auth-card">
          <h1>حساب ولي أمر</h1>
          <p>هات رقم ابنك وكود ولي الأمر من حسابه، وبعدها بتشوف مستواه ودرجاته.</p>
          <ParentSignupForm />
          <div className="auth-foot">
            عندك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a>
            <br />
            <span className="small">
              طالب؟ <a href="/signup">اعمل حساب طالب</a>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
