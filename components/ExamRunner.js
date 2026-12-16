'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Clock } from '@/components/icons';
import { submitAttempt } from '@/lib/actions/exams';

function formatClock(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const KEYS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

export default function ExamRunner({ attemptId, questions, endsAt }) {
  const [state, formAction, pending] = useActionState(submitAttempt, {});
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.round((endsAt - Date.now()) / 1000)));
  const [picked, setPicked] = useState({});
  const formRef = useRef(null);
  const submittedRef = useRef(false);

  const answered = useMemo(() => Object.keys(picked).length, [picked]);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !submittedRef.current) {
        submittedRef.current = true;
        formRef.current?.requestSubmit();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [endsAt]);

  function handleSubmit(event) {
    const missing = questions.length - answered;
    if (missing > 0 && !submittedRef.current) {
      const ok = window.confirm(`فاضل ${missing} سؤال من غير إجابة. تسلّم برضه؟`);
      if (!ok) {
        event.preventDefault();
        return;
      }
    }
    submittedRef.current = true;
  }

  const warn = remaining <= 60;

  return (
    <form action={formAction} ref={formRef} onSubmit={handleSubmit}>
      <input type="hidden" name="attemptId" value={attemptId} />

      <div className="exam-bar">
        <div>
          <div className="name">الامتحان شغال</div>
          <div className="count">
            جاوبت {answered} من {questions.length} سؤال
          </div>
        </div>
        <div className={`timer${warn ? ' is-warn' : ''}`} aria-live="polite">
          <Clock />
          {formatClock(remaining)}
        </div>
      </div>

      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 16 }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}

      {questions.map((question, index) => (
        <div className="q-block" key={question.id}>
          <div className="q-head">
            <span className="q-num">سؤال {String(index + 1).padStart(2, '0')}</span>
            <span className="q-points">{question.points} درجة</span>
          </div>
          <div className="q-text">{question.text}</div>

          <div className="opts">
            {question.options.map((option, optionIndex) => {
              const id = `q-${question.id}-${optionIndex}`;
              const isPicked = picked[question.id] === optionIndex;
              return (
                <label className={`opt${isPicked ? ' is-picked' : ''}`} key={id} htmlFor={id}>
                  <input
                    id={id}
                    type="radio"
                    name={`q_${question.id}`}
                    value={optionIndex}
                    checked={isPicked}
                    onChange={() => setPicked((prev) => ({ ...prev, [question.id]: optionIndex }))}
                  />
                  <span className="opt-key">{KEYS[optionIndex] || optionIndex + 1}</span>
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <div className="exam-submit">
        <div className="small muted">
          جاوبت {answered} من {questions.length}. التسليم نهائي ومش هتقدر تعدّل بعدها.
        </div>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? 'بيتصحح…' : 'تسليم الامتحان'}
        </button>
      </div>
    </form>
  );
}
