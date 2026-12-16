'use client';

import { useEffect, useState } from 'react';
import { balanceEquation } from '@/lib/lab/balance';

const SAMPLES = [
  'C3H8 + O2 -> CO2 + H2O',
  'Fe + O2 -> Fe2O3',
  'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O',
  'Cu + HNO3 -> Cu(NO3)2 + NO2 + H2O',
  'MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O',
  'CuSO4.5H2O -> CuSO4 + H2O',
];

/** صيغة مركّب بأرقام صغيرة حقيقية (sub) زي الكتاب — القطع جاية من المحلّل. */
function Formula({ segments, text }) {
  const parts = segments && segments.length ? segments : [{ text: text || '' }];
  return (
    <span className="formula" dir="ltr">
      {parts.map((part, index) => {
        if (part.sub) return <sub key={index}>{part.text}</sub>;
        if (part.sup) return <sup key={index}>{part.text}</sup>;
        return <span key={index}>{part.text}</span>;
      })}
    </span>
  );
}

function EquationSide({ species, startIndex, coefficients }) {
  return (
    <span className="eq-side">
      {species.map((item, index) => {
        const coefficient = coefficients[startIndex + index];
        return (
          <span className="eq-term" key={item.formula + index}>
            {index > 0 ? ' + ' : null}
            {coefficient === 1 ? null : <span className="eq-coef">{coefficient}</span>}
            <Formula segments={item.segments} text={item.formula} />
          </span>
        );
      })}
    </span>
  );
}

/** موازنة المعادلات: الطالب بيكتب، والموقع بيوازن ويوري الخطوات. */
export default function Balancer() {
  const [value, setValue] = useState('C3H8 + O2 -> CO2 + H2O');
  const [result, setResult] = useState(null);

  const run = (equation) => {
    setResult(balanceEquation(equation));
  };

  // لو جاي من مكتبة التفاعلات (?eq=) بنفتح المعادلة جاهزة
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('eq');
    if (!fromUrl) return;
    setValue(fromUrl);
    setResult(balanceEquation(fromUrl));
  }, []);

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
          <span className="hint">
            اكتب المركّبات وبينهم + والسهم -&gt; أو →. بتفهم الحالة{' '}
            <bdi dir="ltr">(s) (l) (g) (aq)</bdi>، والشحنة <bdi dir="ltr">Fe3+</bdi> أو{' '}
            <bdi dir="ltr">SO4^2-</bdi>، والهيدرات <bdi dir="ltr">CuSO4.5H2O</bdi>. المعاملات اللي
            تكتبها بتتجاهل.
          </span>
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
          <div className="alert alert-error balancer-error" style={{ marginTop: 18 }}>
            <b>{result.error}</b>
            {typeof result.errorIndex === 'number' && result.errorFormula ? (
              <div className="formula-caret" dir="ltr">
                <div className="mono">{result.errorFormula}</div>
                <div className="mono caret-line">{' '.repeat(Math.max(0, result.errorIndex))}^</div>
              </div>
            ) : null}
            {result.diagnosis ? <p className="small" style={{ margin: '8px 0 0' }}>{result.diagnosis}</p> : null}
            {result.imbalance ? (
              <p className="small" style={{ margin: '6px 0 0' }}>
                {result.imbalance.element}: {result.imbalance.left} في المتفاعلات، {result.imbalance.right} في النواتج.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="balancer-result" style={{ marginTop: 18 }}>
            <div className="balancer-eq" dir="ltr" title={result.balanced}>
              <EquationSide
                species={result.species.slice(0, result.leftCount)}
                startIndex={0}
                coefficients={result.coefficients}
              />
              <span className="eq-arrow" aria-label="يعطي">{' \u2192 '}</span>
              <EquationSide
                species={result.species.slice(result.leftCount)}
                startIndex={result.leftCount}
                coefficients={result.coefficients}
              />
            </div>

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
              {result.hasCharge ? ' والشحنة الكلية متساوية كمان.' : ''}
            </p>
          </div>
        )
      ) : null}
    </div>
  );
}
