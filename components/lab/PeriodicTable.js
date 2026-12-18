'use client';

import { useMemo, useState } from 'react';
import { ELEMENTS, CATEGORY_LABELS } from '@/lib/lab/elements';
import { Search } from '@/components/icons';

const ORDER = ['alkali', 'alkaline', 'transition', 'post', 'metalloid', 'nonmetal', 'halogen', 'noble', 'lanthanide', 'actinide'];

/** الجدول الدوري: شبكة كاملة على الديسكتوب، وبحث وقائمة مقروءة على الموبايل. */
export default function PeriodicTable({ elements = ELEMENTS }) {
  const [selected, setSelected] = useState(() => elements[0]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');

  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    return elements.filter((el) => {
      if (filter && el.category !== filter) return false;
      if (!term) return true;
      return (
        el.ar.includes(term) ||
        el.en.toLowerCase().includes(term) ||
        el.symbol.toLowerCase() === term ||
        String(el.z) === term
      );
    });
  }, [query, filter]);

  return (
    <div className="pt-wrap">
      <div className="pt-controls">
        <label className="pt-search">
          <Search width={16} height={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث بالاسم أو الرمز أو العدد الذري"
            aria-label="بحث في العناصر"
          />
        </label>
        <div className="pt-filters">
          <button type="button" className={`chip${filter ? '' : ' chip-ember'}`} onClick={() => setFilter('')}>
            كل الفئات
          </button>
          {ORDER.map((key) => (
            <button
              key={key}
              type="button"
              className={`chip cat-${key}${filter === key ? ' is-on' : ''}`}
              onClick={() => setFilter(filter === key ? '' : key)}
            >
              {CATEGORY_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-body">
        <div className="pt-grid" role="grid" aria-label="الجدول الدوري">
          {elements.map((el) => (
            <button
              key={el.z}
              type="button"
              className={`pt-cell cat-${el.category}${selected.z === el.z ? ' is-active' : ''}${list.some((row) => row.z === el.z) ? '' : ' is-dim'}`}
              style={{ gridColumn: el.x, gridRow: el.y }}
              onClick={() => setSelected(el)}
              aria-label={`${el.ar} — ${el.symbol} — ${el.z}`}
            >
              <span className="pt-z">{el.z}</span>
              <span className="pt-symbol">{el.symbol}</span>
              <span className="pt-name">{el.ar}</span>
            </button>
          ))}
        </div>

        <ul className="pt-list">
          {list.map((el) => (
            <li key={el.z}>
              <button type="button" className={`pt-row cat-${el.category}`} onClick={() => setSelected(el)}>
                <span className="pt-row-z">{el.z}</span>
                <span className="pt-row-symbol">{el.symbol}</span>
                <span className="pt-row-name">{el.ar}</span>
                <span className="pt-row-mass">{el.mass}</span>
              </button>
            </li>
          ))}
          {!list.length ? <li className="pt-empty">مفيش عنصر بالاسم ده.</li> : null}
        </ul>

        <aside className="pt-detail" aria-live="polite">
          <div className={`pt-detail-head cat-${selected.category}`}>
            <span className="pt-detail-z">{selected.z}</span>
            <span className="pt-detail-symbol">{selected.symbol}</span>
            <span className="pt-detail-names">
              <b>{selected.ar}</b>
              <span dir="ltr">{selected.en}</span>
            </span>
          </div>

          <dl className="pt-facts">
            <div>
              <dt>الكتلة الذرية</dt>
              <dd>{selected.mass}</dd>
            </div>
            <div>
              <dt>الفئة</dt>
              <dd>{CATEGORY_LABELS[selected.category]}</dd>
            </div>
            <div>
              <dt>التوزيع الإلكتروني</dt>
              <dd dir="ltr">{selected.config}</dd>
            </div>
            <div>
              <dt>المجموعة / الدورة</dt>
              <dd>
                {selected.group ? `المجموعة ${selected.group}` : '—'} · الدورة {selected.period}
              </dd>
            </div>
            <div>
              <dt>الحالة</dt>
              <dd>{selected.phase === 'Gas' ? 'غاز' : selected.phase === 'Liquid' ? 'سائل' : 'صلب'}</dd>
            </div>
          </dl>

          <div className="pt-use">
            <b>استخدامات شائعة</b>
            <p>{selected.use}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
