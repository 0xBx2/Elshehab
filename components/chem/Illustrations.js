/**
 * مجموعة رسومات المنصة — كلها SVG بخط واحد (stroke 1.5 للرموز، 1.6 للمشاهد)،
 * وبتاخد لونها من currentColor عشان تشتغل في الثيمين.
 * القواعد كاملة في docs/design-notes.md.
 */

const markProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

const artProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

/* ---------- رموز 24px ---------- */

/** دورق مخروطي — الدرس */
export function FlaskMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M9.5 3h5M10.5 3v5.4L5.8 17a2.6 2.6 0 0 0 2.3 4h7.8a2.6 2.6 0 0 0 2.3-4l-4.7-8.6V3" />
      <path d="M7.6 14.6h8.8" />
      <circle cx="11" cy="17.2" r="0.9" />
      <circle cx="14" cy="18.6" r="0.7" />
    </svg>
  );
}

/** كأس مدرج — المذكرة */
export function BeakerMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M6 3.5h12v13.2a3.3 3.3 0 0 1-3.3 3.3H9.3A3.3 3.3 0 0 1 6 16.7Z" />
      <path d="M6 11.5h12" />
      <path d="M9 7.5h1.6M9 14.5h1.6M13.4 14.5h1.6" />
    </svg>
  );
}

/** أنبوبة اختبار — الامتحان */
export function TubeMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M9 3h6M10.5 3v14.2a2.5 2.5 0 0 0 5 0V3" />
      <path d="M10.5 12.4h5" />
      <circle cx="13" cy="15.6" r="0.8" />
    </svg>
  );
}

/** سحّاحة معايرة — المحفظة */
export function BuretteMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M9.5 3h5v13.6l-2.5 2.6-2.5-2.6Z" />
      <path d="M9.5 8.5h5M9.5 13h5" />
      <path d="M12 19.6v1.6" />
      <path d="M10.4 4.6h3.2" />
    </svg>
  );
}

/** حلقة جزيء — قسم فاضي / تجميع */
export function MoleculeMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M12 4.6 18.4 8v7.6L12 19.4 5.6 15.6V8Z" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 4.6V9.6M18.4 8l-4.2 2.4M18.4 15.6l-4.2-2.4M12 19.4v-4.8M5.6 15.6l4.2-2.4M5.6 8l4.2 2.4" />
    </svg>
  );
}

/** علامة الصف: دورق بمستوى سائل بيزيد مع الصف */
export function GradeMark({ grade = '1', className = 'mark', ...rest }) {
  const level = grade === '3' ? 10.4 : grade === '2' ? 12.4 : 14.2;
  return (
    <svg className={className} viewBox="0 0 24 24" {...markProps} {...rest}>
      <path d="M9.5 3h5M10.5 3v5.4L5.8 17a2.6 2.6 0 0 0 2.3 4h7.8a2.6 2.6 0 0 0 2.3-4l-4.7-8.6V3" />
      <path d={`M7.1 ${level + 2.6}c1.6-1.4 3.2 1.2 4.9 0s3.2 1.2 4.9 0`} />
      <path d={`M7.6 ${level}h8.8`} />
    </svg>
  );
}

/* ---------- مشاهد للحالات الفاضية (200×140) ---------- */

function Art({ children, className = 'art', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 200 140" {...artProps} {...rest}>
      {children}
    </svg>
  );
}

/** مفيش كورسات: رف فاضي ودورق */
export function EmptyCoursesArt(props) {
  return (
    <Art {...props}>
      <path d="M36 108h128M48 108V64h104v44" opacity="0.5" />
      <path d="M64 108V88h20v20M96 108V88h20v20" opacity="0.35" />
      <path d="M128 70V52h16v18" opacity="0.35" />
      <g>
        <path d="M72 46h16M76 46v7.6l-6.4 11.8a3 3 0 0 0 2.6 4.6h8.6a3 3 0 0 0 2.6-4.6L78 53.6V46" />
        <path d="M68.6 60.4h12.8" />
        <circle cx="74" cy="63.6" r="1.1" />
        <circle cx="78" cy="65.6" r="0.8" />
      </g>
      <g opacity="0.6">
        <path d="M124 34l8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
        <circle cx="124" cy="43.2" r="2.6" />
      </g>
      <circle cx="150" cy="62" r="1.4" opacity="0.5" />
      <circle cx="58" cy="40" r="1" opacity="0.4" />
    </Art>
  );
}

/** مفيش حركات في المحفظة: سحّاحة وكوب */
export function EmptyWalletArt(props) {
  return (
    <Art {...props}>
      <path d="M84 22h14v34l-7 8-7-8Z" />
      <path d="M84 34h14M84 46h14M91 64v8" />
      <path d="M62 96h70a8 8 0 0 0 8-8V82H54v6a8 8 0 0 0 8 8Z" opacity="0.55" />
      <path d="M54 82h86" opacity="0.55" />
      <circle cx="120" cy="90" r="1.6" opacity="0.5" />
      <circle cx="70" cy="30" r="1.4" opacity="0.45" />
      <circle cx="126" cy="44" r="1" opacity="0.4" />
    </Art>
  );
}

/** مفيش أبناء مربوطين: حلقتين جزيء متوصلين */
export function EmptyParentArt(props) {
  return (
    <Art {...props}>
      <circle cx="70" cy="62" r="20" />
      <circle cx="130" cy="62" r="20" opacity="0.65" />
      <path d="M90 62h20" />
      <circle cx="70" cy="62" r="4" />
      <circle cx="130" cy="62" r="4" opacity="0.65" />
      <path d="M70 42v-8M70 90v-8M130 42v-8M130 90v-8" opacity="0.4" />
      <path d="M56 100c8-6 20-6 28 0" opacity="0.35" />
      <circle cx="100" cy="28" r="1.6" opacity="0.5" />
    </Art>
  );
}

/** مفيش دروس: أنبوبة وكأس على حامل */
export function EmptyLessonsArt(props) {
  return (
    <Art {...props}>
      <path d="M40 108h120" opacity="0.45" />
      <path d="M62 108V74h28v34" opacity="0.5" />
      <path d="M62 92h28" opacity="0.5" />
      <path d="M118 108V66a6 6 0 0 1 12 0v42" opacity="0.6" />
      <path d="M118 92h12" opacity="0.6" />
      <circle cx="124" cy="98" r="1.2" opacity="0.55" />
      <circle cx="80" cy="52" r="1.6" opacity="0.5" />
      <path d="M96 40l10 5.8v11.6L96 63.2l-10-5.8V45.8Z" opacity="0.35" />
    </Art>
  );
}
