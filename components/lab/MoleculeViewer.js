/**
 * رسم جزيء من إحداثيات ثنائية الأبعاد: روابط بترتيبها، ذرات بألوان العنصر،
 * وأزواج غير رابطة اختيارية. كل الألوان من متغيّرات الثيم (--atom-*).
 */

const RADIUS = { H: 5.2, C: 7, N: 6.8, O: 6.6, S: 8, Cl: 8.4, Na: 8.4 };

function radiusFor(el) {
  return RADIUS[el] || 7.4;
}

function colorFor(el) {
  const key = String(el).toLowerCase();
  return `var(--atom-${key}, var(--atom-other))`;
}

function bondLines(a, b, order) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  const offsets = order === 3 ? [-3.4, 0, 3.4] : order === 2 ? [-2.6, 2.6] : [0];
  return offsets.map((offset) => ({
    x1: a.x + px * offset,
    y1: a.y + py * offset,
    x2: b.x + px * offset,
    y2: b.y + py * offset,
  }));
}

export default function MoleculeViewer({ molecule, showLone = false, size = 420 }) {
  const { atoms = [], bonds = [], lone = [] } = molecule;

  return (
    <svg
      className="mol-svg"
      viewBox="-8 -8 116 116"
      width={size}
      height={size}
      role="img"
      aria-label={`رسم ${molecule.ar}`}
    >
      {bonds.map(([from, to, order], index) => {
        const a = atoms[from];
        const b = atoms[to];
        if (!a || !b) return null;
        return (
          <g key={`b-${index}`}>
            {bondLines(a, b, order).map((line, lineIndex) => (
              <line
                key={`l-${lineIndex}`}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                className="mol-bond"
              />
            ))}
          </g>
        );
      })}

      {molecule.geometry === 'ionic' && atoms.length === 2 ? (
        <line
          x1={atoms[0].x}
          y1={atoms[0].y}
          x2={atoms[1].x}
          y2={atoms[1].y}
          className="mol-bond mol-bond-ionic"
        />
      ) : null}

      {showLone
        ? lone.map((pair, index) => {
            const atom = atoms[pair.atom];
            if (!atom) return null;
            const r = radiusFor(atom.el) + 5.5;
            // كل زوج غير رابط = إلكترونين، يعني نقطتين
            const dots = [];
            for (let pairIndex = 0; pairIndex < pair.count; pairIndex += 1) {
              const base = -Math.PI / 2 + (pairIndex - (pair.count - 1) / 2) * 0.85;
              for (const side of [-0.22, 0.22]) {
                dots.push({ x: atom.x + Math.cos(base + side) * r, y: atom.y + Math.sin(base + side) * r });
              }
            }
            return (
              <g key={`lp-${index}`}>
                {dots.map((dot, dotIndex) => (
                  <circle key={`d-${dotIndex}`} cx={dot.x} cy={dot.y} r={1.5} className="mol-lone" />
                ))}
              </g>
            );
          })
        : null}

      {atoms.map((atom, index) => {
        const r = radiusFor(atom.el);
        return (
          <g key={`a-${index}`}>
            <circle cx={atom.x} cy={atom.y} r={r} className="mol-atom" style={{ fill: colorFor(atom.el) }} />
            <text x={atom.x} y={atom.y + 0.4} className="mol-label" textAnchor="middle" dominantBaseline="middle">
              {atom.el}
            </text>
            {atom.charge ? (
              <text x={atom.x + r + 2} y={atom.y - r + 1} className="mol-charge" textAnchor="middle">
                {atom.charge}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
