import fs from 'node:fs';
import path from 'node:path';

/**
 * سجل أخطاء بسيط على السيرفر: سطر JSON لكل خطأ في ملف، وبيتقفل عند حد أقصى
 * عشان ميكبرش بلا نهاية. مفيش أي بيانات سرية بتتسجل (مفيش باسوردات ولا توكنات).
 */

const MAX_BYTES = 512 * 1024;
const KEEP_LINES = 400;

export function logFile() {
  const base = path.resolve(process.cwd(), process.env.LOG_DIR || 'elshehab-data/logs');
  return path.join(base, 'errors.log');
}

function scrub(value) {
  return String(value == null ? '' : value)
    .replace(/(password|token|secret|authorization)\s*[:=]\s*\S+/gi, '$1=[محجوب]')
    .slice(0, 4000);
}

export function logError({ scope = 'app', message = '', detail = null, userId = null }) {
  const entry = {
    at: new Date().toISOString(),
    scope: scrub(scope).slice(0, 60),
    message: scrub(message).slice(0, 500),
    detail: detail ? scrub(detail) : null,
    userId: userId || null,
  };
  try {
    const file = logFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
    const stat = fs.statSync(file);
    if (stat.size > MAX_BYTES) {
      const lines = fs.readFileSync(file, 'utf8').trim().split('\n').slice(-KEEP_LINES);
      fs.writeFileSync(file, `${lines.join('\n')}\n`);
    }
  } catch {
    /* لو السجل نفسه فشل، مش هنوقف الطلب */
  }
  return entry;
}

export function readErrors(limit = 100) {
  try {
    const file = logFile();
    if (!fs.existsSync(file)) return { file, entries: [], total: 0 };
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean);
    const entries = [];
    for (const line of lines.slice(-limit).reverse()) {
      try {
        entries.push(JSON.parse(line));
      } catch {
        entries.push({ at: null, scope: 'log', message: line.slice(0, 200), detail: null });
      }
    }
    return { file, entries, total: lines.length };
  } catch (error) {
    return { file: logFile(), entries: [], total: 0, error: error.message };
  }
}
