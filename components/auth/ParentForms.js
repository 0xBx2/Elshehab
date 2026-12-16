'use client';

import { useActionState } from 'react';
import { Alert, ArrowLeft, CheckCircle, Link as LinkIcon } from '@/components/icons';
import { linkChildAction, signupParentAction } from '@/lib/actions/parent';

function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="alert alert-error row" style={{ marginBottom: 18, alignItems: 'flex-start' }}>
      <Alert width={18} height={18} />
      <span>{message}</span>
    </div>
  );
}

export function ParentSignupForm() {
  const [state, formAction, pending] = useActionState(signupParentAction, {});

  return (
    <form action={formAction} noValidate>
      <ErrorBox message={state?.error} />

      <label className="field">
        <span className="label">
          اسمك <span className="req">*</span>
        </span>
        <input className="input" name="name" autoComplete="name" defaultValue={state?.values?.name || ''} required />
      </label>

      <label className="field">
        <span className="label">
          رقم موبايلك <span className="req">*</span>
        </span>
        <input className="input" name="phone" type="tel" inputMode="numeric" dir="ltr" placeholder="01xxxxxxxxx" defaultValue={state?.values?.phone || ''} required />
      </label>

      <label className="field">
        <span className="label">
          كلمة السر <span className="req">*</span>
        </span>
        <input className="input" name="password" type="password" dir="ltr" placeholder="8 حروف أو أرقام على الأقل" required />
      </label>

      <hr className="divider" />

      <label className="field">
        <span className="label">
          رقم موبايل ابنك <span className="req">*</span>
        </span>
        <input className="input" name="studentPhone" type="tel" inputMode="numeric" dir="ltr" placeholder="01xxxxxxxxx" defaultValue={state?.values?.studentPhone || ''} required />
      </label>

      <label className="field">
        <span className="label">
          كود ولي الأمر <span className="req">*</span>
        </span>
        <input
          className="input code-input"
          name="parentCode"
          dir="ltr"
          defaultValue={state?.values?.parentCode || ''}
          placeholder="ABCD2345"
          autoComplete="off"
          spellCheck="false"
          required
        />
        <span className="hint">الكود موجود في لوحة حساب ابنك تحت «كود ولي الأمر».</span>
      </label>

      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 20 }}>
        {pending ? 'لحظة…' : 'إنشاء الحساب والربط'}
        {!pending && <ArrowLeft />}
      </button>
    </form>
  );
}

export function LinkChildForm() {
  const [state, formAction, pending] = useActionState(linkChildAction, {});

  return (
    <form action={formAction}>
      {state?.error ? <ErrorBox message={state.error} /> : null}
      {state?.ok ? (
        <div className="alert alert-ok row" style={{ marginBottom: 14 }}>
          <CheckCircle width={18} height={18} />
          <span>{state.ok}</span>
        </div>
      ) : null}

      <label className="field">
        <span className="label">رقم موبايل الطالب</span>
        <input className="input" name="studentPhone" type="tel" inputMode="numeric" dir="ltr" placeholder="01xxxxxxxxx" defaultValue={state?.values?.studentPhone || ''} required />
      </label>

      <label className="field">
        <span className="label">كود ولي الأمر</span>
        <input className="input code-input" name="parentCode" dir="ltr" placeholder="ABCD2345" required />
      </label>

      <button className="btn btn-dark btn-block" type="submit" disabled={pending} style={{ marginTop: 14 }}>
        <LinkIcon width={16} height={16} />
        {pending ? 'بيربط…' : 'ربط الطالب'}
      </button>
    </form>
  );
}
