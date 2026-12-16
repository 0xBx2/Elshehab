'use client';

import { useActionState } from 'react';
import { Alert, CheckCircle, Shield } from '@/components/icons';
import { confirmPhoneOtp, sendPhoneOtp } from '@/lib/actions/otp';

export default function PhoneVerifyPanel({ phone, ready, status }) {
  const [sendState, sendAction, sending] = useActionState(sendPhoneOtp, {});
  const [confirmState, confirmAction, confirming] = useActionState(confirmPhoneOtp, {});

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>تأكيد رقم الموبايل</h2>
        <span className="mono">تحقق</span>
      </div>
      <div className="panel-body">
        {confirmState?.ok ? (
          <div className="alert alert-ok row">
            <CheckCircle width={18} height={18} />
            <span>{confirmState.ok}</span>
          </div>
        ) : (
          <>
            <p className="small muted" style={{ marginBottom: 12, lineHeight: 1.9 }}>
              {ready
                ? 'هنبعتلك كود 6 أرقام على واتساب رقمك ده.'
                : status}
            </p>

            {sendState?.error ? <div className="alert alert-error" style={{ marginBottom: 10 }}>{sendState.error}</div> : null}
            {sendState?.ok ? <div className="alert alert-ok" style={{ marginBottom: 10 }}>{sendState.ok}</div> : null}
            {confirmState?.error ? <div className="alert alert-error" style={{ marginBottom: 10 }}>{confirmState.error}</div> : null}

            <form action={sendAction}>
              <button className="btn btn-ghost btn-block" type="submit" disabled={sending || !ready}>
                <Shield width={16} height={16} />
                {sending ? 'بيبعت…' : 'ابعت كود على واتساب'}
              </button>
            </form>

            <form action={confirmAction} style={{ marginTop: 10 }}>
              <label className="field">
                <span className="label">الكود</span>
                <input className="input code-input" name="code" inputMode="numeric" maxLength={6} placeholder="123456" dir="ltr" />
              </label>
              <button className="btn btn-dark btn-block" type="submit" disabled={confirming} style={{ marginTop: 10 }}>
                {confirming ? 'بيتأكد…' : 'تأكيد الكود'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
