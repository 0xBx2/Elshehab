'use client';

import { useActionState } from 'react';
import { Alert, Ticket, Check } from '@/components/icons';
import { checkCode, redeemForLesson } from '@/lib/actions/codes';

/** كود الاشتراك: خطوة أولى يتحقق، وخطوة تانية الطالب يختار الحصة اللي يفتحها. */
export default function RedeemForm({ compact = false, initialCode = '' }) {
  const [state, checkAction, checking] = useActionState(checkCode, {});
  const [redeemState, redeemAction, redeeming] = useActionState(redeemForLesson, {});

  const lessons = state?.lessons || [];

  return (
    <div>
      <form action={checkAction}>
        {state?.error ? (
          <div className="alert alert-error row" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
            <Alert width={18} height={18} />
            <span>{state.error}</span>
          </div>
        ) : null}

        {state?.ok ? <div className="alert alert-ok" style={{ marginBottom: 14 }}>{state.ok}</div> : null}

        <label className={`field${compact ? '' : ' full'}`}>
          <span className="label">كود الاشتراك</span>
          <input
            className="input code-input"
            name="code"
            type="text"
            placeholder="XXXX-XXXX-XXXX"
            defaultValue={initialCode}
            autoComplete="off"
            spellCheck="false"
            dir="ltr"
            required
          />
        </label>

        <button className="btn btn-primary btn-block" type="submit" disabled={checking} style={{ marginTop: 14 }}>
          <Ticket width={16} height={16} />
          {checking ? 'بنتحقق…' : lessons.length ? 'تحقق من كود تاني' : 'تحقق من الكود'}
        </button>
      </form>

      {lessons.length ? (
        <form action={redeemAction} style={{ marginTop: 18 }}>
          <input type="hidden" name="codeId" value={state.codeId} />
          {redeemState?.error ? (
            <div className="alert alert-error" style={{ marginBottom: 12 }}>{redeemState.error}</div>
          ) : null}

          <p className="small muted" style={{ marginBottom: 10 }}>
            الحصة اللي تختارها هي اللي هتتفتح، والكود بيتصرف خلاص بعد التأكيد.
          </p>

          <div className="grade-choice">
            {lessons.map((lesson) => (
              <label className="grade-option" key={lesson.id}>
                <input type="radio" name="lessonId" value={lesson.id} required />
                <span className="grade-option-body">
                  <Check />
                  <span>
                    <b>{lesson.title}</b>
                    <span className="small muted" style={{ display: 'block' }}>{lesson.courseTitle}</span>
                  </span>
                </span>
              </label>
            ))}
          </div>

          <button className="btn btn-primary btn-block" type="submit" disabled={redeeming} style={{ marginTop: 14 }}>
            {redeeming ? 'بيفتح الحصة…' : 'افتح الحصة دي بالكود'}
          </button>
        </form>
      ) : null}
    </div>
  );
}
