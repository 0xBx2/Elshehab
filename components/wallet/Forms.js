'use client';

import { useActionState } from 'react';
import { Alert, CheckCircle, Ticket } from '@/components/icons';
import { createTopupRequest, purchaseLesson } from '@/lib/actions/wallet';

export function TopupForm() {
  const [state, formAction, pending] = useActionState(createTopupRequest, {});

  return (
    <form action={formAction}>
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

      <label className="field">
        <span className="label">المبلغ (ج.م)</span>
        <input className="input" name="amount" type="number" min="10" max="20000" step="10" required dir="ltr" />
      </label>

      <label className="field">
        <span className="label">رقم عملية التحويل</span>
        <input className="input" name="reference" placeholder="رقم العملية من فودافون كاش" required dir="ltr" />
      </label>

      <label className="field">
        <span className="label">صورة إثبات التحويل</span>
        <input className="input" name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required />
        <span className="hint">JPG أو PNG، بحد أقصى 4 ميجا.</span>
      </label>

      <button className="btn btn-primary btn-block" type="submit" disabled={pending} style={{ marginTop: 16 }}>
        <Ticket width={16} height={16} />
        {pending ? 'بيرفع…' : 'ارفع طلب الشحن'}
      </button>
    </form>
  );
}

export function BuyLessonButton({ lessonId, price, balance }) {
  const [state, formAction, pending] = useActionState(purchaseLesson, {});
  const enough = balance >= price;

  return (
    <form action={formAction}>
      <input type="hidden" name="lessonId" value={lessonId} />

      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 12 }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}

      <button className="btn btn-primary btn-block" type="submit" disabled={pending || !enough}>
        {pending ? 'بيتم الشراء…' : `اشترِ الدرس من رصيدك — ${price} ج.م`}
      </button>

      {!enough ? (
        <p className="small muted center" style={{ marginTop: 8 }}>
          رصيدك {balance} ج.م. <a href="/wallet" style={{ color: 'var(--accent-deep)' }}>اشحن رصيدك</a>
        </p>
      ) : null}
    </form>
  );
}
