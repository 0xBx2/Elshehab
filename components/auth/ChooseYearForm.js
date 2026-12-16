'use client';

import { useActionState } from 'react';
import { chooseYearAction } from '@/lib/actions/year';
import { GradeMark } from '@/components/chem/Illustrations';

/** خطوة إجبارية صغيرة: اختيار الصف. */
export default function ChooseYearForm({ grades }) {
  const [state, action, pending] = useActionState(chooseYearAction, null);

  return (
    <form action={action} className="stack-14">
      <div className="grade-choice">
        {grades.map((grade) => (
          <label className="grade-option" key={grade.value}>
            <input type="radio" name="grade" value={grade.value} required defaultChecked={state?.values?.grade === grade.value} />
            <span className="grade-option-body">
              <GradeMark grade={grade.value} />
              <b>{grade.label}</b>
            </span>
          </label>
        ))}
      </div>

      {state?.error ? <div className="alert alert-error">{state.error}</div> : null}

      <button className="btn btn-primary btn-block" type="submit" disabled={pending}>
        {pending ? 'بنحفظ…' : 'احفظ صفي وابدأ'}
      </button>
    </form>
  );
}
