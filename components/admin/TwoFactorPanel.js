'use client';

import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Check } from '@/components/icons';
import { activateTwoFactorAction, disableTwoFactorAction } from '@/lib/actions/two-factor';

function RecoveryCodes({ codes }) {
  return (
    <div className="alert alert-ok" style={{ display: 'block' }}>
      <strong>أكواد الاسترداد — بتتعرض مرة واحدة بس.</strong>
      <p className="small">صوّرها أو اكتبها في مكان آمن. كل كود بيدخل بيه مرة واحدة لو الموبايل ضاع.</p>
      <div
        dir="ltr"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8, marginTop: 10, fontFamily: 'monospace' }}
      >
        {codes.map((code) => (
          <span key={code}>{code}</span>
        ))}
      </div>
    </div>
  );
}

export function TwoFactorPanel({ mode, secret, otpauth }) {
  const [activateState, activate, activating] = useActionState(activateTwoFactorAction, {});
  const [disableState, disable, disabling] = useActionState(disableTwoFactorAction, {});
  const router = useRouter();

  if (mode === 'enrolling') {
    return (
      <section className="panel">
        <h2>خطوة 1: ضيف السر في التطبيق</h2>
        <p className="small">افتح تطبيق المصادقة واختار «إضافة حساب» ثم «إدخال مفتاح يدوي»، وحط الاسم والمفتاح ده:</p>
        <p dir="ltr" style={{ fontFamily: 'monospace', fontSize: 18, letterSpacing: 2, wordBreak: 'break-all' }}>
          {secret}
        </p>
        <p className="small">
          لو فتحت الصفحة دي من موبايلك، الرابط ده بيضيف الحساب للتطبيق على طول:{' '}
          <a href={otpauth}>افتح رابط الإضافة</a>
        </p>
        <p className="small">اكتب المفتاح فوق بحروفه الكبيرة — المسافات مش مهمة في معظم التطبيقات.</p>

        <h2 style={{ marginTop: 24 }}>خطوة 2: أكّد بكود واحد</h2>
        {activateState?.ok && activateState.recoveryCodes ? (
          <>
            <div className="alert alert-ok row">
              <Check /> التحقق بخطوتين اتفعّل.
            </div>
            <RecoveryCodes codes={activateState.recoveryCodes} />
            <button className="btn btn-primary" type="button" style={{ marginTop: 14 }} onClick={() => router.refresh()}>
              حفظت الأكواد — كمّل
            </button>
          </>
        ) : (
          <form action={activate} noValidate>
            {activateState?.error ? (
              <div className="alert alert-error row" style={{ alignItems: 'flex-start' }}>
                <Alert width={18} height={18} />
                <span>{activateState.error}</span>
              </div>
            ) : null}
            <label className="field">
              <span className="label">الكود اللي ظاهر في التطبيق</span>
              <input
                className="input"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                dir="ltr"
                style={{ textAlign: 'center', letterSpacing: 4, fontSize: 20 }}
                required
              />
            </label>
            <button className="btn btn-primary" type="submit" disabled={activating} style={{ marginTop: 12 }}>
              {activating ? 'لحظة…' : 'فعّل التحقق بخطوتين'}
            </button>
          </form>
        )}
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>إيقاف التحقق بخطوتين</h2>
      <p className="small">لازم كود صحيح أو كود استرداد قبل الإيقاف — عشان حد مش معاه موبايلك مايقدرش يوقفها.</p>
      {disableState?.error ? (
        <div className="alert alert-error row" style={{ alignItems: 'flex-start' }}>
          <Alert width={18} height={18} />
          <span>{disableState.error}</span>
        </div>
      ) : null}
      <form action={disable} noValidate>
        <label className="field">
          <span className="label">كود التطبيق أو كود استرداد</span>
          <input
            className="input"
            name="code"
            type="text"
            autoComplete="one-time-code"
            placeholder="123456"
            dir="ltr"
            style={{ textAlign: 'center', letterSpacing: 2, fontSize: 18 }}
            required
          />
        </label>
        <button className="btn btn-ghost" type="submit" disabled={disabling} style={{ marginTop: 12 }}>
          {disabling ? 'لحظة…' : 'أوقف التحقق بخطوتين'}
        </button>
      </form>
    </section>
  );
}
