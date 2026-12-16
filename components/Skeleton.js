/** هياكل تحميل بسيطة بتاخد شكل المحتوى اللي جاي بدل شاشة فاضية. */
export function SkeletonLine({ width = '100%', height = 12 }) {
  return <span className="sk-line" style={{ width, height }} />;
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="stat-cards">
      {Array.from({ length: count }).map((_, index) => (
        <div className="stat-card" key={index}>
          <SkeletonLine width="40%" height={10} />
          <SkeletonLine width="55%" height={26} />
          <SkeletonLine width="70%" height={10} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonPanel({ rows = 4 }) {
  return (
    <div className="card card-pad">
      <SkeletonLine width="35%" height={14} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
        {Array.from({ length: rows }).map((_, index) => (
          <SkeletonLine key={index} width={`${90 - index * 8}%`} height={12} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonPage({ cards = 4, panels = 2 }) {
  return (
    <div className="wrap" style={{ paddingBlock: 24 }}>
      <SkeletonLine width="30%" height={22} />
      <div style={{ marginTop: 18 }}>
        <SkeletonCards count={cards} />
      </div>
      <div className="report-grid" style={{ marginTop: 18 }}>
        {Array.from({ length: panels }).map((_, index) => (
          <SkeletonPanel key={index} />
        ))}
      </div>
    </div>
  );
}
