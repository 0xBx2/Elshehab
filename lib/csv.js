/**
 * تصدير CSV بسيط: بيفصل بفاصلة، وبيهرب علامات التنصيص والأسطر،
 * وبيبدأ بـ BOM عشان إكسل يفتح العربي صح.
 */

export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // CSV Formula Injection: أي خانة بتبدأ بـ = + - @ أو تاب/كروم بتتنفّذ كمعادلة في إكسل.
  // بنحط علامة اقتباس قبلها عشان تتحوّل لنص عادي.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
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

/**
 * قراءة CSV: بيفهم علامات التنصيص والأسطر اللي جوه خانة، وبيتجاهل BOM،
 * وبيرجّع صفوف نصية. مفيش مكتبات خارجية.
 */
export const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 ميجا
export const MAX_CSV_ROWS = 20000;

export function parseCsv(text) {
  const source = String(text || '');
  if (source.length > MAX_CSV_BYTES) throw new Error('ملف CSV أكبر من الحد المسموح (5 ميجا).');
  const raw = source.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (quoted) {
      if (char === '"') {
        if (raw[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && raw[index + 1] === '\n') index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (cell !== '' || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }

  return rows.map((values) => values.map((value) => value.trim()));
}
