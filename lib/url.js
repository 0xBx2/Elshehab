/** إضافة بارامتر لمسار داخلي من غير ما نكسر استعلام موجود (?a=1&b=2). */
export function withQuery(url, key, value) {
  const raw = String(url || '/');
  const [pathPart, queryPart] = raw.split('?');
  const search = new URLSearchParams(queryPart || '');
  search.set(key, String(value));
  return `${pathPart}?${search.toString()}`;
}

/**
 * مسار داخلي آمن أو البديل: بيرفض أي حاجة مش مسار نسبي داخلي
 * (روابط خارجية، //host، backslashes، أو سكيم زي javascript:).
 */
export function safeInternalPath(value, fallback = '/dashboard') {
  const raw = String(value || '').trim();
  if (!raw.startsWith('/')) return fallback;
  if (raw.startsWith('//') || raw.includes('\\') || raw.includes('://')) return fallback;
  if (/[\r\n]/.test(raw)) return fallback;
  return raw;
}
