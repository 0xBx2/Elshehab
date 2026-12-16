'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

/** صيغة بأرقام صغيرة من القطع اللي طلعت من المحلّل. */
function Formula({ segments }) {
  return (
    <span className="formula" dir="ltr">
      {segments.map((part, index) => {
        if (part.sub) return <sub key={index}>{part.text}</sub>;
        if (part.sup) return <sup key={index}>{part.text}</sup>;
        return <span key={index}>{part.text}</span>;
      })}
    </span>
  );
}

function Equation({ reaction }) {
  return (
    <div className="rx-eq" dir="ltr">
      {reaction.left.map((item, index) => (
        <span className="eq-term" key={`l-${item.formula}-${index}`}>
          {index > 0 ? ' + ' : null}
          {item.coefficient === 1 ? null : <span className="eq-coef">{item.coefficient}</span>}
          <Formula segments={item.segments} />
        </span>
      ))}
      <span className="eq-arrow" aria-label="يعطي">{' → '}</span>
      {reaction.right.map((item, index) => (
        <span className="eq-term" key={`r-${item.formula}-${index}`}>
          {index > 0 ? ' + ' : null}
          {item.coefficient === 1 ? null : <span className="eq-coef">{item.coefficient}</span>}
          <Formula segments={item.segments} />
        </span>
      ))}
    </div>
  );
}

export default function ReactionsBrowser({ reactions, types }) {
  const [type, setType] = useState('all');
  const [grade, setGrade] = useState('all');
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const text = query.trim();
    return reactions.filter((reaction) => {
      if (type !== 'all' && reaction.type !== type) return false;
      if (grade !== 'all' && reaction.grade !== grade) return false;
      if (!text) return true;
      return (
        reaction.title.includes(text) ||
        reaction.eq.toLowerCase().includes(text.toLowerCase()) ||
        reaction.observation.includes(text)
      );
    });
  }, [reactions, type, grade, query]);

  return (
    <div className="rx-browser">
      <div className="rx-filters">
        <label className="field">
          <span className="label">دوّر</span>
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="اسم التفاعل أو الصيغة"
          />
        </label>
        <label className="field">
          <span className="label">الصف</span>
          <select className="input" value={grade} onChange={(event) => setGrade(event.target.value)}>
            <option value="all">كل الصفوف</option>
            <option value="1">أولى ثانوي</option>
            <option value="2">تانية ثانوي</option>
            <option value="3">تالتة ثانوي</option>
          </select>
        </label>
      </div>

      <div className="rx-types">
        <button type="button" className={`chip${type === 'all' ? ' is-on' : ''}`} onClick={() => setType('all')}>
          كل الأنواع
        </button>
        {Object.entries(types).map(([key, label]) => (
          <button type="button" key={key} className={`chip${type === key ? ' is-on' : ''}`} onClick={() => setType(key)}>
            {label}
          </button>
        ))}
      </div>

      <p className="small muted" style={{ marginBottom: 14 }}>
        {shown.length} تفاعل من {reactions.length}
      </p>

      <div className="rx-list">
        {shown.map((reaction) => (
          <article className="rx-card" key={reaction.id}>
            <div className="rx-head">
              <b>{reaction.title}</b>
              <span className="chip chip-teal">{types[reaction.type]}</span>
            </div>
            <Equation reaction={reaction} />
            {reaction.conditions ? (
              <p className="rx-meta">
                <span className="rx-key">الشروط</span> {reaction.conditions}
              </p>
            ) : null}
            <p className="rx-meta">
              <span className="rx-key">الملاحظة</span> {reaction.observation}
            </p>
            <Link className="link-arrow small" href={`/lab/balancer?eq=${encodeURIComponent(reaction.eq)}`}>
              وازنها بنفسك في المعمل
            </Link>
          </article>
        ))}
      </div>

      {shown.length === 0 ? <p className="small muted">مفيش تفاعل مطابق — جرّب كلمة تانية.</p> : null}
    </div>
  );
}
