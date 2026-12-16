'use client';

import { useActionState } from 'react';
import { Alert, ArrowLeft, Lock } from '@/components/icons';
import { changePasswordAction, loginAction, signupAction } from '@/lib/actions/auth';
import { TERMS } from '@/lib/labels';

function Submit({ pending, label }) {
  return (
    <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 20 }}>
      {pending ? 'لحظة…' : label}
      {!pending && <ArrowLeft />}
    </button>
  );
}

export function LoginForm({ next = '' }) {
  const [state, formAction, pending] = useActionState(loginAction, {});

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
        <span className="label">رقم الموبايل أو البريد الإلكتروني</span>
        <input
          className="input"
          name="identifier"
          type="text"
          inputMode="text"
          autoComplete="username"
          placeholder="01xxxxxxxxx"
          required
          dir="ltr"
          style={{ textAlign: 'right' }}
        />
      </label>

      <label className="field">
        <span className="label">كلمة السر</span>
        <input
          className="input"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          required
          dir="ltr"
        />
      </label>

      <Submit pending={pending} label="دخول" />
    </form>
  );
}

const GRADES = [
  { value: '1', label: 'الصف الأول الثانوي' },
  { value: '2', label: 'الصف الثاني الثانوي' },
  { value: '3', label: 'الصف الثالث الثانوي' },
];

export function SignupForm({ next = '' }) {
  const [state, formAction, pending] = useActionState(signupAction, {});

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
        <span className="label">
          الاسم بالكامل <span className="req">*</span>
        </span>
        <input className="input" name="name" type="text" autoComplete="name" placeholder="محمد أحمد" defaultValue={state?.values?.name || ''} required />
      </label>

      <label className="field">
        <span className="label">
          رقم الموبايل <span className="req">*</span>
        </span>
        <input
          className="input"
          name="phone"
          defaultValue={state?.values?.phone || ''}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="01xxxxxxxxx"
          required
          dir="ltr"
          style={{ textAlign: 'right' }}
        />
        <span className="hint">بندخل بالرقم ده، وهو اللي الأستاذ بيستخدمه في التواصل.</span>
      </label>

      <label className="field">
        <span className="label">
          رقم ولي الأمر <span className="req">*</span>
        </span>
        <input
          className="input"
          name="guardianPhone"
          defaultValue={state?.values?.guardianPhone || ''}
          type="tel"
          inputMode="numeric"
          placeholder="01xxxxxxxxx"
          required
          dir="ltr"
          style={{ textAlign: 'right' }}
        />
        <span className="hint">بيستخدم للتواصل في حالة أي مشكلة في الحساب.</span>
      </label>

      <label className="field">
        <span className="label">البريد الإلكتروني (اختياري)</span>
        <input
          className="input"
          name="email"
          defaultValue={state?.values?.email || ''}
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          dir="ltr"
          style={{ textAlign: 'right' }}
        />
      </label>

      <label className="field">
        <span className="label">
          {TERMS.grade.pick} <span className="req">*</span>
        </span>
        <select className="select" name="grade" defaultValue={state?.values?.grade || ''} required>
          <option value="" disabled>
            اختار صفك الدراسي
          </option>
          {GRADES.map((grade) => (
            <option key={grade.value} value={grade.value}>
              {grade.label}
            </option>
          ))}
        </select>
        <span className="hint">بتشوف حصص صفك بس، ولو غلطت كلّم الأستاذ يعدّله.</span>
      </label>

      <label className="field">
        <span className="label">
          كلمة السر <span className="req">*</span>
        </span>
        <input
          className="input"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="8 حروف أو أرقام على الأقل"
          required
          dir="ltr"
        />
      </label>

      <Submit pending={pending} label="إنشاء الحساب" />
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changePasswordAction, {});

  return (
    <form action={formAction}>
      {state?.error ? <div className="alert alert-error" style={{ marginBottom: 14 }}>{state.error}</div> : null}
      {state?.ok ? <div className="alert alert-ok" style={{ marginBottom: 14 }}>{state.ok}</div> : null}

      <label className="field">
        <span className="label">كلمة السر الحالية</span>
        <input className="input" name="current" type="password" required dir="ltr" />
      </label>
      <label className="field">
        <span className="label">كلمة السر الجديدة</span>
        <input className="input" name="password" type="password" required dir="ltr" />
      </label>
      <label className="field">
        <span className="label">تأكيد كلمة السر</span>
        <input className="input" name="confirm" type="password" required dir="ltr" />
      </label>

      <button className="btn btn-dark" type="submit" disabled={pending} style={{ marginTop: 18 }}>
        <Lock width={16} height={16} />
        {pending ? 'لحظة…' : 'تغيير كلمة السر'}
      </button>
    </form>
  );
}
