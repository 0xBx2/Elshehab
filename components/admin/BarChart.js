/**
 * رسم أعمدة بالـ CSS — من غير أي مكتبة خارجية.
 * الارتفاع بالبكسل محسوب من القيمة، مش نسبة مئوية، عشان كل عمود يبان
 * بفرق حقيقي عن التاني مهما كانت الحاوية.
 */
export default function BarChart({
  data,
  height = 120,
  scaleMax = 0, // لو اتحط، المقياس ثابت (مثلاً 100 للدرجات) بدل أعلى قيمة
  format = (value) => String(value),
  emptyText = 'مفيش بيانات في الفترة دي',
}) {
  if (!data.length) return <p className="small muted">{emptyText}</p>;

  const top = Math.max(1, scaleMax || 0, ...data.map((item) => Number(item.value) || 0));
  const barArea = Math.max(24, height - 34); // نسيب مكان للرقم فوق والاسم تحت

  return (
    <div className="bar-chart" style={{ height }} dir="ltr">
      {data.map((item) => {
        const value = Number(item.value) || 0;
        const pixels = value > 0 ? Math.max(4, Math.round((value / top) * barArea)) : 3;
        return (
          <div className="bar-col" key={item.label} title={`${item.label}: ${format(value)}`}>
            <span className="bar-value">{value ? format(value) : ''}</span>
            <span
              className="bar-fill"
              style={{ height: `${pixels}px` }}
              data-value={value}
              data-height={pixels}
            />
            <span className="bar-label">{item.short || item.label}</span>
          </div>
        );
      })}
    </div>
  );
}
