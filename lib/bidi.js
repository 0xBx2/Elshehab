/**
 * عزل الأجزاء الحسابية داخل نص عربي.
 * الأرقام والرموز جوه جملة عربية بتتقلب (10²³ × 3.01 تظهر 3.01 × 10²³)،
 * فبنلف كل مقطع فيه رقم أو معادلة بعلامات عزل LTR (U+2066 … U+2069).
 */
const MATH_RUN = /[0-9\u00B2\u00B3\u00B9\u2070-\u209F+\-−×÷=≈<>±%()/^·.\s]*[0-9\u00B2\u00B3\u00B9\u2070-\u209F][0-9\u00B2\u00B3\u00B9\u2070-\u209F+\-−×÷=≈<>±%()/^·.\s]*/g;

export function isolateMath(text) {
  return String(text || '').replace(MATH_RUN, (match) => {
    const trimmed = match.trim();
    if (!trimmed) return match;
    // المسافات حوالين المقطع تفضل بره العزل عشان الكلام يلف طبيعي
    const leading = match.slice(0, match.indexOf(trimmed));
    const trailing = match.slice(match.indexOf(trimmed) + trimmed.length);
    return `${leading}\u2066${trimmed}\u2069${trailing}`;
  });
}
