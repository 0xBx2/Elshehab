'use client';

import { useState } from 'react';
import { balanceEquation } from '@/lib/lab/balance';

const SAMPLES = [
  'C3H8 + O2 -> CO2 + H2O',
  'Fe + O2 -> Fe2O3',
  'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O',
  'Cu + HNO3 -> Cu(NO3)2 + NO2 + H2O',
];

/** موازنة المعادلات: الطالب بيكتب، والموقع بيوازن ويوري الخطوات. */
export default function Balancer() {
  const [value, setValue] = useState('C3H8 + O2 -> CO2 + H2O');
  const [result, setResult] = useState(null);

  const run = (equation) => {
    setResult(balanceEquation(equation));
  };

  return (
    <div className="balancer">
      <form
        className="balancer-form"
        onSubmit={(event) => {
          event.preventDefault();
          run(value);
        }}
      >
        <label className="field full">
          <span className="label">اكتب المعادلة</span>
          <input
            className="input mono"
            dir="ltr"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="C3H8 + O2 -> CO2 + H2O"
            spellCheck="false"
          />
          <span className="hint">اكتب المركّبات وبينهم + والسهم -&gt; أو →. المعاملات اللي تكتبها بتتجاهل.</span>
        </label>

        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" type="submit">وازن المعادلة</button>
          {SAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip balancer-sample"
              dir="ltr"
              onClick={() => {
                setValue(sample);
                run(sample);
              }}
            >
              {sample.replace(' -> ', ' → ')}
            </button>
          ))}
        </div>
      </form>

      {result ? (
        result.error ? (
          <div className="alert alert-error" style={{ marginTop: 18 }}>{result.error}</div>
        ) : (
          <div className="balancer-result" style={{ marginTop: 18 }}>
            <div className="balancer-eq" dir="ltr">{result.balanced}</div>

            <table className="table balancer-table">
              <thead>
                <tr>
                  <th>العنصر</th>
                  <th>في المتفاعلات</th>
                  <th>في النواتج</th>
                </tr>
              </thead>
              <tbody>
                {result.steps.map((step) => (
                  <tr key={step.element}>
                    <td className="mono" dir="ltr">{step.element}</td>
                    <td className="num">{step.left}</td>
                    <td className="num">{step.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="small muted" style={{ marginTop: 10 }}>
              كل عنصر متساوي على الطرفين — دي معادلة موزونة.
            </p>
          </div>
        )
      ) : null}
    </div>
  );
}
