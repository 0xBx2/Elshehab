'use client';

import { useActionState } from 'react';
import { Alert, CheckCircle } from '@/components/icons';
import { resendConfirmation } from '@/lib/actions/email';

export default function VerifyBanner({ email }) {
  const [state, formAction, pending] = useActionState(resendConfirmation, {});

  return (
    <div className="alert alert-info" style={{ marginBottom: 18 }}>
      <div className="spread" style={{ alignItems: 'center' }}>
        <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <Alert width={18} height={18} style={{ marginTop: 3, flex: 'none' }} />
          <div>
            <strong>بريدك لسه مش متأكد ({email}).</strong>
            <div className="small" style={{ marginTop: 4 }}>
              {state?.error || state?.ok || 'اضغط ليبعتلك رابط التأكيد على بريدك.'}
            </div>
          </div>
        </div>
        <form action={formAction}>
          <button className="btn btn-dark btn-sm" type="submit" disabled={pending}>
            {pending ? 'بيبعت…' : 'ابعت رابط التأكيد'}
          </button>
        </form>
      </div>
    </div>
  );
}
