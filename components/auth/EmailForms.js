'use client';

import { useActionState } from 'react';
import { Alert, CheckCircle, Save } from '@/components/icons';
import { requestPasswordReset, resetPassword } from '@/lib/actions/email';

function Alerts({ state }) {
  return (
    <>
      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 14 }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}
      {state?.ok ? (
        <div className="alert alert-ok row" style={{ marginBottom: 14 }}>
          <CheckCircle width={18} height={18} />
          <span>{state.ok}</span>
        </div>
      ) : null}
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, {});

  return (
    <form action={formAction}>
      <Alerts state={state} />
      <label className="field">
        <span className="label">البريد الإلكتروني</span>
        <input className="input" name="email" type="email" dir="ltr" required />
      </label>
      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 16 }}>
        {pending ? 'بيبعت…' : 'ابعت رابط الاستعادة'}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ token }) {
  const [state, formAction, pending] = useActionState(resetPassword, {});

  return (
    <form action={formAction}>
      <input type="hidden" name="token" value={token} />
      <Alerts state={state} />
      <label className="field">
        <span className="label">كلمة السر الجديدة</span>
        <input className="input" name="password" type="password" dir="ltr" required />
      </label>
      <label className="field">
        <span className="label">تأكيد كلمة السر</span>
        <input className="input" name="confirm" type="password" dir="ltr" required />
      </label>
      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 16 }}>
        <Save width={16} height={16} />
        {pending ? 'بيتحفظ…' : 'تغيير كلمة السر'}
      </button>
      {state?.ok ? (
        <a className="btn btn-ghost btn-block" href="/login" style={{ marginTop: 10 }}>
          دخول
        </a>
      ) : null}
    </form>
  );
}
