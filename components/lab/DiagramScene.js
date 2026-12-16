/**
 * رسم زجاجيات المعمل بـ SVG: دورق مستدير، مكثف ليبيج، دورق مخروطي، حامل، لهب.
 * كل جزء ليه اسم (part)، والخطوة الحالية بتضيء الجزء بتاعها وبتخفّت الباقي.
 * كل الألوان من متغيّرات الثيم في app/theme.css.
 */

const cls = (active, part) => `dg-part${active === part ? ' is-on' : ''}`;

function Bench() {
  return <line x1="14" y1="222" x2="406" y2="222" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />;
}

function Stand({ x, armTo, armY }) {
  return (
    <g>
      <line x1={x} y1="70" x2={x} y2="216" className="dg-metal-line" strokeWidth="5" />
      <ellipse cx={x} cy="220" rx="30" ry="6" fill="var(--metal)" opacity="0.6" />
      {armTo ? <line x1={x} y1={armY} x2={armTo} y2={armY} className="dg-metal-line" strokeWidth="4" /> : null}
    </g>
  );
}

function Burner({ x, y = 208 }) {
  return (
    <g>
      <rect x={x - 18} y={y} width="36" height="9" rx="3" fill="var(--metal)" />
      <path d={`M${x},${y} c -9,-10 -10,-20 0,-30 c 10,10 9,20 0,30 z`} className="dg-flame" />
    </g>
  );
}

function Distillation({ active }) {
  return (
    <svg viewBox="0 0 420 260" className="dg-svg" role="img" aria-label="جهاز التقطير البسيط">
      <defs>
        <clipPath id="dst-flask">
          <circle cx="150" cy="158" r="35" />
        </clipPath>
        <clipPath id="dst-erl">
          <path d="M346,150 L346,164 L330,198 Q356,212 382,198 L366,164 L366,150 Z" />
        </clipPath>
      </defs>

      <Bench />
      <Stand x="44" armTo="145" armY="112" />

      <g className={cls(active, 'heat')}>
        <Burner x="150" />
      </g>

      <g className={cls(active, 'flask')}>
        <line x1="141" y1="84" x2="141" y2="124" className="dg-line" />
        <line x1="159" y1="84" x2="159" y2="124" className="dg-line" />
        <ellipse cx="150" cy="84" rx="12" ry="3.4" className="dg-glass" />
        <circle cx="150" cy="158" r="36" className="dg-glass" />
        <g clipPath="url(#dst-flask)">
          <rect x="114" y="166" width="72" height="30" fill="var(--cyan)" opacity="0.45" />
          <ellipse cx="150" cy="166" rx="33" ry="2.8" fill="var(--cyan)" opacity="0.85" />
        </g>
        <line x1="150" y1="70" x2="150" y2="146" className="dg-metal-line" strokeWidth="3" />
        <circle cx="150" cy="148" r="4.5" fill="var(--metal)" />
        <text x="150" y="246" className="dg-cap">دورق التقطير</text>
      </g>

      <g className={cls(active, 'condenser')}>
        <path d="M159,92 Q196,92 202,104" className="dg-line" />
        <g transform="rotate(12 250 104)">
          <rect x="200" y="88" width="104" height="32" rx="16" className="dg-glass" />
          <rect x="208" y="95" width="88" height="18" rx="9" fill="var(--cyan)" opacity="0.28" />
          <rect x="226" y="76" width="9" height="14" rx="2" className="dg-glass" />
          <rect x="272" y="118" width="9" height="14" rx="2" className="dg-glass" />
          <line x1="196" y1="104" x2="308" y2="104" className="dg-line" strokeWidth="2.6" />
        </g>
        <text x="252" y="72" className="dg-cap">مكثف ليبيج</text>
        <text x="330" y="94" className="dg-cap">ماء بارد</text>
      </g>

      <g className={cls(active, 'receiver')}>
        <path d="M306,116 Q340,126 352,144" className="dg-line" />
        <path d="M346,150 L346,164 L330,198 Q356,212 382,198 L366,164 L366,150" className="dg-glass" />
        <ellipse cx="356" cy="150" rx="12" ry="3" className="dg-glass" />
        <g clipPath="url(#dst-erl)">
          <rect x="326" y="180" width="60" height="24" fill="var(--accent)" opacity="0.45" />
          <ellipse cx="356" cy="180" rx="20" ry="2.6" fill="var(--accent)" opacity="0.85" />
        </g>
        <text x="356" y="246" className="dg-cap">دورق الاستقبال</text>
      </g>
    </svg>
  );
}

function Filtration({ active }) {
  return (
    <svg viewBox="0 0 420 260" className="dg-svg" role="img" aria-label="الترشيح">
      <Bench />
      <Stand x="72" armTo="204" armY="126" />

      <g className={cls(active, 'funnel')}>
        <ellipse cx="204" cy="126" rx="26" ry="7" fill="none" stroke="var(--metal)" strokeWidth="4" />
        <path d="M120,58 L280,58 L216,132 L204,132 Z" className="dg-glass" />
        <path d="M128,64 L272,64 L212,126 L208,126 Z" className="dg-paper" />
        <rect x="204" y="132" width="12" height="34" rx="2" className="dg-glass" />
        <text x="200" y="46" className="dg-cap">مخروط ترشيح وورق</text>
      </g>

      <g className={cls(active, 'pour')}>
        <g transform="rotate(-26 132 52)">
          <path d="M108,28 L166,28 L166,58 L108,58 Z" className="dg-glass" />
          <rect x="111" y="38" width="52" height="18" fill="var(--cyan)" opacity="0.45" />
        </g>
        <path d="M150,62 Q176,64 196,74" fill="none" stroke="var(--cyan)" strokeWidth="3" strokeLinecap="round" />
        <text x="124" y="20" className="dg-cap">الخليط</text>
      </g>

      <g className={cls(active, 'residue')}>
        <path d="M188,106 Q210,118 232,106 L226,96 L194,96 Z" fill="var(--gold)" opacity="0.85" />
        <text x="286" y="120" className="dg-cap">الراسب</text>
      </g>

      <g className={cls(active, 'filtrate')}>
        <path d="M150,166 L150,206 Q210,214 270,206 L270,166" className="dg-glass" />
        <rect x="150" y="178" width="120" height="30" fill="var(--cyan)" opacity="0.4" />
        <ellipse cx="210" cy="178" rx="58" ry="3" fill="var(--cyan)" opacity="0.8" />
        <text x="210" y="248" className="dg-cap">الرشيح</text>
      </g>
    </svg>
  );
}

function Electrolysis({ active }) {
  return (
    <svg viewBox="0 0 420 260" className="dg-svg" role="img" aria-label="التحليل الكهربي للماء">
      <Bench />

      <g className={cls(active, 'battery')}>
        <rect x="170" y="14" width="80" height="24" rx="5" fill="var(--metal)" />

        <text x="188" y="32" fontSize="11" textAnchor="middle" fill="var(--metal-ink)">−</text>
        <text x="232" y="32" fontSize="11" textAnchor="middle" fill="var(--metal-ink)">+</text>
        <path d="M170,26 H120 V94" className="dg-metal-line" strokeWidth="3" />
        <path d="M250,26 H300 V94" className="dg-metal-line" strokeWidth="3" />
        <text x="210" y="56" className="dg-cap">مصدر تيار مستمر</text>
      </g>

      <g className={cls(active, 'cathode')}>
        <rect x="112" y="96" width="12" height="76" rx="2" fill="var(--metal)" />
        <text x="70" y="120" className="dg-cap">الكاثود (−)</text>
      </g>
      <g className={cls(active, 'anode')}>
        <rect x="296" y="96" width="12" height="76" rx="2" fill="var(--metal)" />
        <text x="352" y="120" className="dg-cap">الأنود (+)</text>
      </g>

      <g className={cls(active, 'tubes')}>
        <path d="M102,50 L102,150 Q102,170 118,170 Q134,170 134,150 L134,50" className="dg-glass" />
        <path d="M102,52 L102,110 L134,110 L134,52 Z" className="dg-gas" opacity="0.5" />
        <path d="M102,110 L102,150 Q102,170 118,170 Q134,170 134,150 L134,110" fill="var(--cyan)" opacity="0.4" />
        <path d="M286,50 L286,150 Q286,170 302,170 Q318,170 318,150 L318,50" className="dg-glass" />
        <path d="M286,52 L286,80 L318,80 L318,52 Z" className="dg-gas" opacity="0.5" />
        <path d="M286,80 L286,150 Q286,170 302,170 Q318,170 318,150 L318,80" fill="var(--cyan)" opacity="0.4" />
        <text x="118" y="70" className="dg-cap">H₂</text>
        <text x="302" y="70" className="dg-cap">O₂</text>
      </g>

      <path d="M96,148 L96,196 Q210,208 324,196 L324,148" className="dg-glass" />
      <rect x="98" y="158" width="224" height="46" fill="var(--cyan)" opacity="0.26" />
      <ellipse cx="210" cy="158" rx="110" ry="3.4" fill="var(--cyan)" opacity="0.5" />
      <text x="210" y="238" className="dg-cap">ماء + قليل من حمض أو قاعدة لتوصيل التيار</text>
    </svg>
  );
}

function States({ active }) {
  const dots = (list, klass) => list.map(([cx, cy], index) => <circle key={`${klass}-${index}`} cx={cx} cy={cy} r="5.5" className="dg-dot" />);
  return (
    <svg viewBox="0 0 420 260" className="dg-svg" role="img" aria-label="حالات المادة">
      <Bench />

      <g className={cls(active, 'heat')}>
        <path d="M210,216 c -7,-8 -8,-16 0,-24 c 8,8 7,16 0,24 z" className="dg-flame" />
      </g>

      <g className={cls(active, 'solid')}>
        <rect x="30" y="70" width="104" height="132" rx="8" className="dg-glass" />
        {dots([[52, 92], [80, 92], [108, 92], [52, 120], [80, 120], [108, 120], [52, 148], [80, 148], [108, 148], [52, 176], [80, 176], [108, 176]], 'solid')}
        <text x="82" y="60" className="dg-cap">صلب</text>
      </g>

      <g className={cls(active, 'liquid')}>
        <rect x="158" y="70" width="104" height="132" rx="8" className="dg-glass" />
        <rect x="160" y="120" width="100" height="80" fill="var(--cyan)" opacity="0.22" />
        <ellipse cx="210" cy="120" rx="50" ry="3" fill="var(--cyan)" opacity="0.5" />
        {dots([[182, 112], [212, 104], [238, 126], [190, 148], [222, 156], [244, 176], [180, 182], [210, 190]], 'liquid')}
        <text x="210" y="60" className="dg-cap">سائل</text>
      </g>

      <g className={cls(active, 'gas')}>
        <rect x="286" y="70" width="104" height="132" rx="8" className="dg-glass" />
        {dots([[308, 96], [344, 108], [370, 88], [316, 132], [356, 148], [330, 168], [302, 184], [368, 186]], 'gas')}
        <path d="M316,120 l18,-7" className="dg-arrow" strokeWidth="1.8" />
        <path d="M354,156 l-14,14" className="dg-arrow" strokeWidth="1.8" />
        <path d="M336,94 l16,11" className="dg-arrow" strokeWidth="1.8" />
        <text x="338" y="60" className="dg-cap">غاز</text>
      </g>

      <g className={cls(active, 'heat')}>
        <rect x="192" y="216" width="36" height="9" rx="3" fill="var(--metal)" />
        <text x="210" y="252" className="dg-cap">تسخين / تبريد</text>
      </g>
    </svg>
  );
}

const SCENES = { distillation: Distillation, filtration: Filtration, electrolysis: Electrolysis, states: States };

export default function DiagramScene({ diagramId, active }) {
  const Scene = SCENES[diagramId];
  if (!Scene) return null;
  return <Scene active={active} />;
}
