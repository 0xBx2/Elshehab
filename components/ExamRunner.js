'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Clock } from '@/components/icons';
import { submitAttempt } from '@/lib/actions/exams';
import FormulaText from '@/components/lab/FormulaText';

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
  const [confirming, setConfirming] = useState(false);
  const [current, setCurrent] = useState(0);
  const formRef = useRef(null);
  const submittedRef = useRef(false);
  const questionRefs = useRef([]);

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

  const missingList = questions
    .map((question, index) => (picked[question.id] === undefined ? index + 1 : null))
    .filter(Boolean);

  function handleSubmit(event) {
    if (submittedRef.current) return;
    event.preventDefault();
    setConfirming(true);
  }

  function goTo(index) {
    const target = Math.max(0, Math.min(questions.length - 1, index));
    setCurrent(target);
    const node = questionRefs.current[target];
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function confirmSubmit() {
    submittedRef.current = true;
    setConfirming(false);
    formRef.current?.requestSubmit();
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

        <div className="exam-nav" aria-label="تنقل بين الأسئلة">
          <span className="exam-nav-label small muted">جاوبت {answered}/{questions.length}</span>
          <div className="exam-nav-chips">
            {questions.map((question, index) => {
              const isAnswered = picked[question.id] !== undefined;
              return (
                <button
                  key={question.id}
                  type="button"
                  className={`exam-nav-chip${isAnswered ? ' is-answered' : ''}${index === current ? ' is-current' : ''}`}
                  onClick={() => goTo(index)}
                  aria-label={`سؤال ${index + 1}${isAnswered ? ' (متجاوب)' : ' (فاضي)'}`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {state?.error ? (
        <div className="alert alert-error row" style={{ marginBottom: 16 }}>
          <Alert width={18} height={18} />
          <span>{state.error}</span>
        </div>
      ) : null}

      {questions.map((question, index) => (
        <div className="q-block" key={question.id} ref={(node) => { questionRefs.current[index] = node; }} id={`q-${index + 1}`}>
          <div className="q-head">
            <span className="q-num">سؤال {String(index + 1).padStart(2, '0')}</span>
            <span className="q-points">{question.points} درجة</span>
          </div>
          <div className="q-text"><FormulaText text={question.text} /></div>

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
                  <span><FormulaText text={option} /></span>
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
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-ghost" type="button" onClick={() => goTo(current - 1)} disabled={current === 0}>
            السؤال السابق
          </button>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => goTo(current + 1)}
            disabled={current === questions.length - 1}
          >
            السؤال التالي
          </button>
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? 'بيتصحح…' : 'تسليم الامتحان'}
          </button>
        </div>
      </div>

      {confirming ? (
        <div className="confirm-overlay" role="dialog" aria-modal="true" aria-label="تأكيد التسليم">
          <div className="confirm-card">
            <b>{missingList.length ? `فاضل ${missingList.length} سؤال من غير إجابة` : 'كل الأسئلة متجاوبة'}</b>
            <p className="small muted">
              {missingList.length
                ? `الأسئلة الفاضية: ${missingList.join('، ')}. تقدر ترجع تجاوبها قبل التسليم.`
                : 'راجع إجاباتك قبل ما تسلّم — مفيش تعديل بعد التسليم.'}
            </p>
            <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-ghost" type="button" onClick={() => setConfirming(false)}>
                رجع أكمل
              </button>
              {missingList.length ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setConfirming(false);
                    goTo(missingList[0] - 1);
                  }}
                >
                  ودّيني لأول سؤال فاضي
                </button>
              ) : null}
              <button className="btn btn-primary" type="button" onClick={confirmSubmit} disabled={pending}>
                سلّم الامتحان
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
