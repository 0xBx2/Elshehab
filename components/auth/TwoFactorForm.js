'use client';

import { useActionState } from 'react';
import { Alert, ArrowLeft } from '@/components/icons';
import { cancelTwoFactorAction, verifyTwoFactorAction } from '@/lib/actions/auth';

export function TwoFactorForm({ next = '' }) {
  const [state, formAction, pending] = useActionState(verifyTwoFactorAction, {});

  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="next" value={next} />

      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 18, alignItems: 'flex-start' }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}

      <label className="field">
        <span className="label">الكود</span>
        <input
          className="input"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          dir="ltr"
          style={{ textAlign: 'center', letterSpacing: 4, fontSize: 20 }}
          autoFocus
          required
        />
        <span className="hint">6 أرقام، أو كود استرداد زي ABCDE-12345.</span>
      </label>

      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 20 }}>
        {pending ? 'لحظة…' : 'تأكيد ودخول'}
        {!pending && <ArrowLeft />}
      </button>

      {/* فورم جوه فورم بيتشال من المتصفح: الرجوع بيستخدم formAction على نفس الفورم */}
      <button className="btn btn-ghost btn-block" type="submit" formAction={cancelTwoFactorAction} style={{ marginTop: 10 }}>
        رجوع
      </button>
    </form>
  );
}
