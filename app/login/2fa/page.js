import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/auth';
import { TwoFactorForm } from '@/components/auth/TwoFactorForm';

export const metadata = { title: 'كود التحقق', robots: { index: false, follow: false } };

export default async function TwoFactorPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next, '');
  const jar = await cookies();
  // مفيش تذكرة = مفيش خطوة تانية مفتوحة، نرجع للدخول
  if (!jar.get('elshehab_2fa')?.value) redirect('/login');

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div>
          <span className="eyebrow">خطوة زيادة للأمان</span>
          <h2>الحساب ده محمي بكود.</h2>
          <p>بعد كلمة السر، بنطلب الكود اللي في تطبيق المصادقة على موبايلك. الكود بيتغير كل 30 ثانية.</p>
          <div className="auth-points">
            <div className="auth-point">الكود من تطبيق زي Google Authenticator أو Authy.</div>
            <div className="auth-point">معاك أكواد استرداد؟ اكتب واحد منهم مكان الكود.</div>
            <div className="auth-point">كل كود بيتستخدم مرة واحدة بس.</div>
          </div>
        </div>
      </aside>

      <div className="auth-form-wrap">
        <div className="auth-card">
          <h1>كود التحقق</h1>
          <p>افتح تطبيق المصادقة واكتب الكود اللي ظاهر دلوقتي.</p>
          <TwoFactorForm next={next} />
        </div>
      </div>
    </div>
  );
}
