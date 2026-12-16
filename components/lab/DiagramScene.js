/**
 * رسم SVG لكل توضيح. كل جزء ليه id، والخطوة الحالية بتضيء الجزء بتاعها.
 * الألوان كلها متغيّرات ثيم (--accent، --gold، --cyan، --line-strong، --ink).
 */

function cls(active, part) {
  return `dg-part${active === part ? ' is-on' : ''}`;
}

function Distillation({ active }) {
  return (
    <svg viewBox="0 0 320 220" className="dg-svg" role="img" aria-label="جهاز التقطير">
      <g className={cls(active, 'flask')}>
        <path d="M60 150 h44 v-42 l22 -22 h-88 l22 22 z" className="dg-glass" />
        <path d="M66 150 v-40 h32 v40 z" className="dg-liquid" />
        <rect x="76" y="70" width="12" height="16" className="dg-glass" />
        <line x1="82" y1="66" x2="82" y2="86" className="dg-thermo" />
      </g>
      <g className={cls(active, 'heat')}>
        <path d="M60 156 q10 12 0 22 q12 -4 12 -22 z" className="dg-flame" />
        <path d="M78 156 q10 12 0 22 q12 -4 12 -22 z" className="dg-flame" />
        <path d="M96 156 q10 12 0 22 q12 -4 12 -22 z" className="dg-flame" />
      </g>
      <g className={cls(active, 'condenser')}>
        <path d="M104 108 h70 l40 40" className="dg-tube" />
        <rect x="120" y="96" width="66" height="26" rx="13" className="dg-glass" />
        <line x1="128" y1="98" x2="128" y2="120" className="dg-water" />
        <line x1="178" y1="98" x2="178" y2="120" className="dg-water" />
      </g>
      <g className={cls(active, 'receiver')}>
        <path d="M214 150 h44 v-42 l22 -22 h-88 l22 22 z" className="dg-glass" transform="translate(0,0)" />
        <path d="M220 150 v-30 h32 v30 z" className="dg-liquid dg-liquid-2" />
      </g>
      <line x1="30" y1="178" x2="290" y2="178" className="dg-bench" />
      <text x="82" y="200" className="dg-cap">دورق التقطير</text>
      <text x="153" y="94" className="dg-cap">المكثف</text>
      <text x="240" y="200" className="dg-cap">الاستقبال</text>
    </svg>
  );
}

function Filtration({ active }) {
  return (
    <svg viewBox="0 0 320 220" className="dg-svg" role="img" aria-label="الترشيح">
      <g className={cls(active, 'funnel')}>
        <path d="M110 50 h100 l-50 60 z" className="dg-glass" />
        <line x1="160" y1="110" x2="160" y2="130" className="dg-tube" />
        <rect x="96" y="44" width="128" height="6" rx="3" className="dg-stand" />
        <line x1="96" y1="44" x2="96" y2="180" className="dg-stand" />
      </g>
      <g className={cls(active, 'pour')}>
        <path d="M96 24 h34 v22 l-17 8 z" className="dg-glass" />
        <path d="M130 40 q26 8 34 18" className="dg-stream" />
      </g>
      <g className={cls(active, 'residue')}>
        <path d="M124 92 h72 l-36 16 z" className="dg-residue" />
      </g>
      <g className={cls(active, 'filtrate')}>
        <path d="M120 150 h80 l-10 30 h-60 z" className="dg-glass" />
        <path d="M124 168 h72 v10 h-72 z" className="dg-liquid" />
      </g>
      <line x1="30" y1="182" x2="290" y2="182" className="dg-bench" />
      <text x="160" y="204" className="dg-cap">الرشيح</text>
      <text x="160" y="38" className="dg-cap">الخليط</text>
    </svg>
  );
}

function Electrolysis({ active }) {
  return (
    <svg viewBox="0 0 320 220" className="dg-svg" role="img" aria-label="التحليل الكهربي للماء">
      <g className={cls(active, 'battery')}>
        <rect x="130" y="14" width="60" height="22" rx="4" className="dg-battery" />
        <line x1="130" y1="25" x2="80" y2="25" className="dg-wire" />
        <line x1="190" y1="25" x2="240" y2="25" className="dg-wire" />
        <text x="160" y="30" className="dg-cap dg-cap-on">− +</text>
      </g>
      <g className={cls(active, 'cathode')}>
        <line x1="80" y1="25" x2="80" y2="150" className="dg-wire" />
        <rect x="76" y="120" width="8" height="40" className="dg-electrode" />
        <text x="52" y="112" className="dg-cap">الكاثود</text>
      </g>
      <g className={cls(active, 'anode')}>
        <line x1="240" y1="25" x2="240" y2="150" className="dg-wire" />
        <rect x="236" y="120" width="8" height="40" className="dg-electrode" />
        <text x="268" y="112" className="dg-cap">الأنود</text>
      </g>
      <g className={cls(active, 'tubes')}>
        <rect x="70" y="60" width="20" height="120" rx="10" className="dg-glass" />
        <rect x="70" y="80" width="20" height="100" rx="10" className="dg-gas-2" />
        <rect x="230" y="60" width="20" height="120" rx="10" className="dg-glass" />
        <rect x="230" y="120" width="20" height="60" rx="10" className="dg-gas-1" />
        <text x="80" y="56" className="dg-cap">H₂</text>
        <text x="240" y="56" className="dg-cap">O₂</text>
      </g>
      <rect x="60" y="150" width="200" height="30" rx="4" className="dg-glass" />
      <rect x="64" y="158" width="192" height="20" className="dg-liquid" />
      <text x="160" y="200" className="dg-cap">ماء + قليل من حمض أو قاعدة لتوصيل التيار</text>
    </svg>
  );
}

function States({ active }) {
  const dots = (list, klass) => list.map(([x, y], index) => <circle key={`${klass}-${index}`} cx={x} cy={y} r="5" className={klass} />);
  return (
    <svg viewBox="0 0 320 220" className="dg-svg" role="img" aria-label="حالات المادة">
      <g className={cls(active, 'solid')}>
        <rect x="18" y="60" width="86" height="120" rx="8" className="dg-box" />
        {dots([[36, 84], [62, 84], [88, 84], [36, 110], [62, 110], [88, 110], [36, 136], [62, 136], [88, 136], [36, 160], [62, 160], [88, 160]], 'dg-dot')}
        <text x="61" y="52" className="dg-cap">صلب</text>
      </g>
      <g className={cls(active, 'liquid')}>
        <rect x="116" y="60" width="86" height="120" rx="8" className="dg-box" />
        {dots([[132, 96], [158, 84], [186, 104], [140, 126], [170, 132], [190, 152], [130, 158], [158, 168], [182, 176]], 'dg-dot')}
        <text x="159" y="52" className="dg-cap">سائل</text>
      </g>
      <g className={cls(active, 'gas')}>
        <rect x="214" y="60" width="88" height="120" rx="8" className="dg-box" />
        {dots([[230, 78], [266, 92], [288, 74], [240, 118], [280, 130], [256, 152], [226, 168], [288, 170]], 'dg-dot')}
        <text x="258" y="52" className="dg-cap">غاز</text>
      </g>
      <g className={cls(active, 'heat')}>
        <path d="M150 196 q6 8 0 14 q8 -3 8 -14 z" className="dg-flame" />
        <path d="M170 196 q6 8 0 14 q8 -3 8 -14 z" className="dg-flame" />
      </g>
    </svg>
  );
}

const SCENES = {
  distillation: Distillation,
  filtration: Filtration,
  electrolysis: Electrolysis,
  states: States,
};

export default function DiagramScene({ diagramId, active }) {
  const Scene = SCENES[diagramId];
  if (!Scene) return null;
  return <Scene active={active} />;
}
