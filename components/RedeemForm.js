'use client';

import { useActionState } from 'react';
import { Alert, Ticket } from '@/components/icons';
import { redeemCode } from '@/lib/actions/codes';

export default function RedeemForm({ compact = false }) {
  const [state, formAction, pending] = useActionState(redeemCode, {});

  return (
    <form action={formAction}>
      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}

      <label className={`field${compact ? '' : ' full'}`}>
        <span className="label">كود الاشتراك</span>
        <input
          className="input code-input"
          name="code"
          type="text"
          placeholder="ELS-XXXX-XXXX"
          autoComplete="off"
          spellCheck="false"
          required
        />
      </label>

      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 14 }}>
        <Ticket width={16} height={16} />
        {pending ? 'بيتفعّل…' : 'تفعيل الكود'}
      </button>
    </form>
  );
}
