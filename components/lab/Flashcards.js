'use client';

import { useMemo, useState } from 'react';

export default function Flashcards({ cards, topics }) {
  const [topic, setTopic] = useState('all');
  const [order, setOrder] = useState(() => cards.map((_, index) => index));
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState({});

  const deck = useMemo(() => {
    const filtered = topic === 'all' ? cards : cards.filter((card) => card.topic === topic);
    return filtered;
  }, [cards, topic]);

  const card = deck[Math.min(position, deck.length - 1)];
  const knownCount = deck.filter((item) => known[item.id]).length;

  const go = (step) => {
    setFlipped(false);
    setPosition((current) => {
      const next = current + step;
      if (next < 0) return deck.length - 1;
      if (next >= deck.length) return 0;
      return next;
    });
  };

  const shuffle = () => {
    const copy = [...deck];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setOrder(copy.map((item) => cards.indexOf(item)));
    setFlipped(false);
    setPosition(0);
  };

  const chooseTopic = (value) => {
    setTopic(value);
    setPosition(0);
    setFlipped(false);
  };

  if (!deck.length) return <p className="small muted">مفيش كروت في القسم ده.</p>;

  return (
    <div className="fc-wrap">
      <div className="rx-types">
        <button type="button" className={`chip${topic === 'all' ? ' is-on' : ''}`} onClick={() => chooseTopic('all')}>
          كل الأقسام
        </button>
        {Object.entries(topics).map(([key, label]) => (
          <button type="button" key={key} className={`chip${topic === key ? ' is-on' : ''}`} onClick={() => chooseTopic(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="fc-meta small muted">
        <span>
          كارت {position + 1} من {deck.length}
        </span>
        <span>عرفت {knownCount}</span>
      </div>

      <button type="button" className={`fc-card${flipped ? ' is-flipped' : ''}`} onClick={() => setFlipped((value) => !value)}>
        <span className="fc-side small">{flipped ? 'الإجابة' : 'السؤال'}</span>
        <span className="fc-text">{flipped ? card.back : card.front}</span>
        <span className="fc-hint small">{flipped ? 'اضغط للرجوع للسؤال' : 'اضغط تشوف الإجابة'}</span>
      </button>

      <div className="fc-actions">
        <button className="btn btn-ghost" type="button" onClick={() => go(-1)}>
          السابق
        </button>
        <button
          className={`btn ${known[card.id] ? 'btn-dark' : 'btn-primary'}`}
          type="button"
          onClick={() => {
            setKnown((prev) => ({ ...prev, [card.id]: !prev[card.id] }));
            go(1);
          }}
        >
          {known[card.id] ? 'شيله من اللي عرفته' : 'عرفتها'}
        </button>
        <button className="btn btn-ghost" type="button" onClick={() => go(1)}>
          التالي
        </button>
        <button className="btn btn-quiet" type="button" onClick={shuffle}>
          اخلط الكروت
        </button>
      </div>

      <div className="progress" style={{ marginTop: 14 }}>
        <span style={{ width: `${(knownCount / deck.length) * 100}%` }} />
      </div>
    </div>
  );
}
