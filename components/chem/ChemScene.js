/**
 * مشهد كيمياء حي في خلفية الهيرو — SVG/CSS بس، من غير أي صور.
 * فكرة التصميم: شبكة سداسية + حلقة بنزين بتلف ببطء + ذرات بتدور في مدارات + جزيئات بتعوم.
 * كل حاجة aria-hidden، وبتقف تمامًا مع prefers-reduced-motion.
 */
export default function ChemScene() {
  return (
    <div className="chem-scene" aria-hidden="true">
      {/* طبقة بعيدة: شبكة سداسية خفيفة */}
      <svg className="chem-layer chem-lattice" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="hexgrid" width="56" height="48" patternUnits="userSpaceOnUse" patternTransform="translate(0 0)">
            <path
              d="M14 0 42 0 56 24 42 48 14 48 0 24Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.7"
              opacity="0.5"
            />
          </pattern>
        </defs>
        <rect width="600" height="600" fill="url(#hexgrid)" />
      </svg>

      {/* حلقة بنزين بتلف ببطء */}
      <svg className="chem-layer chem-ring" viewBox="0 0 400 400" fill="none">
        <g className="chem-spin-slow">
          <path
            d="M200 60 321 130v140L200 340 79 270V130Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="200" cy="200" r="58" stroke="currentColor" strokeWidth="1.2" opacity="0.55" />
          <g fill="currentColor">
            <circle cx="200" cy="60" r="5" />
            <circle cx="321" cy="130" r="5" />
            <circle cx="321" cy="270" r="5" />
            <circle cx="200" cy="340" r="5" />
            <circle cx="79" cy="270" r="5" />
            <circle cx="79" cy="130" r="5" />
          </g>
        </g>
      </svg>

      {/* مدارات وذرات */}
      <div className="chem-orbit chem-orbit-a">
        <span className="chem-atom" />
      </div>
      <div className="chem-orbit chem-orbit-b">
        <span className="chem-atom chem-atom-gold" />
      </div>
      <div className="chem-orbit chem-orbit-c">
        <span className="chem-atom chem-atom-cyan" />
      </div>

      {/* جزيئات بتعوم */}
      <div className="chem-motes">
        {Array.from({ length: 9 }).map((_, i) => (
          <span key={i} className={`chem-mote chem-mote-${i + 1}`} />
        ))}
      </div>

      {/* توهج سفلي بيدي عمق */}
      <div className="chem-glow" />
    </div>
  );
}
