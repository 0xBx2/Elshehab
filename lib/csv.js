/**
 * تصدير CSV بسيط: بيفصل بفاصلة، وبيهرب علامات التنصيص والأسطر،
 * وبيبدأ بـ BOM عشان إكسل يفتح العربي صح.
 */

export function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvText(headers, rows) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function csvResponse(filename, headers, rows) {
  // أسماء الملفات فيها عربي، وهيدر الرد لازم يبقى ASCII:
  // بنبعت نسخة ASCII للأنظمة القديمة + النسخة الحقيقية بترميز RFC 5987
  const ascii = String(filename).replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(String(filename));
  return new Response(csvText(headers, rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
      'cache-control': 'no-store',
    },
  });
}
