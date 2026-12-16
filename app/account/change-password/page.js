import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { changeInitialPassword } from '@/lib/actions/account';
import { logoutAction } from '@/lib/actions/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'تغيير كلمة السر — لوحة التحكم', robots: { index: false, follow: false } };

export default async function ChangePasswordPage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fadmin');
  if (user.role !== 'admin') redirect('/dashboard');
  if (!user.mustChangePassword) redirect('/admin');

  return (
    <div className="wrap section-tight" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 620 }}>
      <div className="admin-head" style={{ marginBottom: 14 }}>
        <div>
          <h1>اختار كلمة سر خاصة بيك</h1>
          <p>
            دي أول مرة تدخل لوحة التحكم. كلمة السر اللي دخلت بيها مؤقتة ومربوطة بإعدادات السيرفر،
            فلازم تستبدلها بواحدة تعرفها إنت بس — وبعد كده المؤقتة مابتبقاش شغالة.
          </p>
        </div>
      </div>

      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel">
        <div className="panel-head"><h2>كلمة السر</h2></div>
        <div className="panel-body">
          <form action={changeInitialPassword} className="stack-12">
            <label className="field">
              <span className="label">كلمة السر الحالية (المؤقتة) <span className="req">*</span></span>
              <input className="input" type="password" name="current" required autoComplete="current-password" dir="ltr" />
            </label>
            <label className="field">
              <span className="label">كلمة السر الجديدة <span className="req">*</span></span>
              <input className="input" type="password" name="password" required minLength={8} autoComplete="new-password" dir="ltr" />
              <span className="small muted">8 حروف على الأقل.</span>
            </label>
            <label className="field">
              <span className="label">تأكيد كلمة السر الجديدة <span className="req">*</span></span>
              <input className="input" type="password" name="confirm" required minLength={8} autoComplete="new-password" dir="ltr" />
            </label>
            <div className="form-actions">
              <button className="btn" type="submit">احفظ كلمة السر وكمّل</button>
            </div>
          </form>

          <form action={logoutAction} style={{ marginTop: 14 }}>
            <button className="btn btn-quiet btn-sm" type="submit">تسجيل الخروج</button>
          </form>
        </div>
      </section>
    </div>
  );
}
