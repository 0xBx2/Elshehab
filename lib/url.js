/** إضافة بارامتر لمسار داخلي من غير ما نكسر استعلام موجود (?a=1&b=2). */
export function withQuery(url, key, value) {
  const raw = String(url || '/');
  const [pathPart, queryPart] = raw.split('?');
  const search = new URLSearchParams(queryPart || '');
  search.set(key, String(value));
  return `${pathPart}?${search.toString()}`;
}
