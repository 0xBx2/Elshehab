/** رسم أعمدة بسيط بالـ CSS — من غير أي مكتبة خارجية. */
export default function BarChart({ data, height = 120, format = (v) => String(v), emptyText = 'مفيش بيانات في الفترة دي' }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  if (!data.length) return <p className="small muted">{emptyText}</p>;
  return (
    <div className="bar-chart" style={{ height }}>
      {data.map((item) => (
        <div className="bar-col" key={item.label} title={`${item.label}: ${format(item.value)}`}>
          <span className="bar-value">{item.value ? format(item.value) : ''}</span>
          <span className="bar-fill" style={{ height: `${Math.max(2, (item.value / max) * 100)}%` }} />
          <span className="bar-label">{item.short || item.label}</span>
        </div>
      ))}
    </div>
  );
}
