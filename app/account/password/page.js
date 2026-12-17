import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { changeOwnPassword } from '@/lib/actions/account';
import { fmtPhone, gradeLabel } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'كلمة السر — حسابي', robots: { index: false, follow: false } };

/** أي حساب داخل: يغيّر كلمة السر بتاعته بنفسه، من غير ما يستنى حد. */
export default async function AccountPasswordPage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Faccount%2Fpassword');

  return (
    <div className="wrap section-tight" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 620 }}>
      <div className="admin-head" style={{ marginBottom: 14 }}>
        <div>
          <h1>كلمة السر</h1>
          <p>
            غيّر كلمة السر بتاعتك في أي وقت. محتاجين كلمة السر الحالية الأول، وبعد التغيير أي جهاز تاني
            داخل بحسابك بيخرج لوحده.
          </p>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>حسابك</h2></div>
        <div className="panel-body stack-8">
          <p className="small">
            <b>{user.name}</b> · <span dir="ltr">{fmtPhone(user.phone)}</span>
            {user.role === 'student' && user.grade ? ` · ${gradeLabel(user.grade)}` : ''}
          </p>
          <p className="small muted">
            لو نسيت كلمة السر ومش عارف تدخل، كلّم الأستاذ وهو بيعيّنلك واحدة جديدة من صفحة الطلاب.
          </p>
        </div>
      </section>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel">
        <div className="panel-head"><h2>كلمة سر جديدة</h2></div>
        <div className="panel-body">
          <form action={changeOwnPassword} className="stack-12">
            <label className="field">
              <span className="label">كلمة السر الحالية <span className="req">*</span></span>
              <input className="input" type="password" name="current" required autoComplete="current-password" dir="ltr" />
            </label>
            <label className="field">
              <span className="label">كلمة السر الجديدة <span className="req">*</span></span>
              <input className="input" type="password" name="password" required minLength={8} autoComplete="new-password" dir="ltr" />
              <span className="small muted">8 حروف على الأقل، ومختلفة عن الحالية.</span>
            </label>
            <label className="field">
              <span className="label">تأكيد كلمة السر الجديدة <span className="req">*</span></span>
              <input className="input" type="password" name="confirm" required minLength={8} autoComplete="new-password" dir="ltr" />
            </label>
            <div className="form-actions">
              <button className="btn" type="submit">احفظ كلمة السر</button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
