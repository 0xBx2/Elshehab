'use strict';

/**
 * أرشيف مجلد الرفع (فيديوهات الحصص + مذكرات PDF + صور إثبات التحويل).
 *
 * النسخة الاحتياطية بتاعة قاعدة البيانات لوحدها مش كفاية: لو القرص ضاع،
 * أسماء الملفات هتفضل في القاعدة والملفات نفسها لأ. الأمر ده بيعمل أرشيف
 * واحد مضغوط (tar.gz) فيه كل ملفات الرفع + بيان بأسماء الملفات وأحجامها
 * وبصمة SHA-256 لكل ملف، بيتحط جنب نسخة قاعدة البيانات بنفس الطابع الزمني.
 *
 *   node scripts/uploads-archive.js create [--out DIR] [--keep N]
 *   node scripts/uploads-archive.js list FILE
 *   node scripts/uploads-archive.js verify FILE
 *   node scripts/uploads-archive.js extract FILE --to DIR --yes
 *   node scripts/uploads-archive.js pair [--out DIR] [--keep N]      # القاعدة + الرفع مع بعض
 *
 * مفيش أي رفع لأي مكان خارج السيرفر من هنا. النسخ لبرة مسؤولية صاحب الموقع
 * (docs/backup.md بيشرح الخيارات)، والأمر ده بس بيجهّز الملفين اللي بيتنقلوا.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const FORMAT = 'elshehab-uploads';
const VERSION = 1;
const MANIFEST = '_manifest.json';
const BLOCK = 512;

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

function flag(name) {
  return process.argv.includes(`--${name}`);
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || path.join('..', 'elshehab-data', 'uploads'));
}

/* ------------------------------- كتابة tar ------------------------------- */

function octal(value, length) {
  return value.toString(8).padStart(length - 1, '0') + '\0';
}

function header(name, size, mtimeMs, type = '0') {
  const buf = Buffer.alloc(BLOCK, 0);
  let prefix = '';
  let short = name;
  if (Buffer.byteLength(name) > 100) {
    // ustar: نقسم الاسم على prefix + name
    const cut = name.lastIndexOf('/', name.length - 100);
    if (cut === -1) throw new Error(`اسم ملف طويل جدًا: ${name}`);
    prefix = name.slice(0, cut);
    short = name.slice(cut + 1);
    if (Buffer.byteLength(prefix) > 155 || Buffer.byteLength(short) > 100) {
      throw new Error(`اسم ملف طويل جدًا: ${name}`);
    }
  }
  buf.write(short, 0, 100, 'utf8');
  buf.write(octal(0o644, 8), 100, 8);
  buf.write(octal(0, 8), 108, 8);
  buf.write(octal(0, 8), 116, 8);
  buf.write(octal(size, 12), 124, 12);
  buf.write(octal(Math.floor(mtimeMs / 1000), 12), 136, 12);
  buf.write('        ', 148, 8);
  buf.write(type, 156, 1);
  buf.write('ustar', 257, 6);
  buf.write('00', 263, 2);
  if (prefix) buf.write(prefix, 345, 155, 'utf8');
  let sum = 0;
  for (const byte of buf) sum += byte;
  buf.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8);
  return buf;
}

function pad(size) {
  const rest = size % BLOCK;
  return rest === 0 ? 0 : BLOCK - rest;
}

/* ------------------------------ قراءة tar ------------------------------- */

function parseTar(buffer) {
  const entries = [];
  let offset = 0;
  while (offset + BLOCK <= buffer.length) {
    const block = buffer.subarray(offset, offset + BLOCK);
    if (block.every((byte) => byte === 0)) break;

    const stored = parseInt(block.subarray(148, 156).toString('ascii').replace(/[^0-7]/g, ''), 8);
    let sum = 0;
    for (let i = 0; i < BLOCK; i += 1) sum += i >= 148 && i < 156 ? 32 : block[i];
    if (Number.isFinite(stored) && stored !== sum) throw new Error('الأرشيف تالف: بصمة الهيدر مش مطابقة');

    const short = block.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = block.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const name = prefix ? `${prefix}/${short}` : short;
    const size = parseInt(block.subarray(124, 136).toString('ascii').replace(/[^0-7]/g, ''), 8) || 0;
    const type = String.fromCharCode(block[156] || 48);
    const mtimeMs = (parseInt(block.subarray(136, 148).toString('ascii').replace(/[^0-7]/g, ''), 8) || 0) * 1000;
    offset += BLOCK;
    const body = buffer.subarray(offset, offset + size);
    offset += size + pad(size);
    if (type === '0' || type === '') entries.push({ name, size, mtimeMs, body });
  }
  return entries;
}

/* -------------------------------- الأوامر -------------------------------- */

function buildArchive(dir) {
  const files = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (!stat.isFile()) continue;
    const body = fs.readFileSync(full);
    files.push({ name, size: body.length, mtimeMs: stat.mtimeMs, body, sha256: sha256(body) });
  }

  const manifest = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    source: dir,
    count: files.length,
    bytes: files.reduce((sum, file) => sum + file.size, 0),
    files: files.map((file) => ({ name: file.name, size: file.size, sha256: file.sha256 })),
  };
  const manifestBody = Buffer.from(JSON.stringify(manifest), 'utf8');

  const chunks = [header(MANIFEST, manifestBody.length, Date.now()), manifestBody, Buffer.alloc(pad(manifestBody.length))];
  for (const file of files) {
    chunks.push(header(file.name, file.size, file.mtimeMs));
    chunks.push(file.body);
    const padding = pad(file.size);
    if (padding) chunks.push(Buffer.alloc(padding));
  }
  chunks.push(Buffer.alloc(BLOCK * 2));
  const raw = Buffer.concat(chunks);
  return { gz: zlib.gzipSync(raw, { level: 6 }), manifest };
}

/** تصدير قاعدة البيانات بيطبع JSON (ممكن يكون منسّق على كذا سطر). */
function parseBackupOutput(stdout) {
  const text = String(stdout || '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('مش قادر أقرأ ناتج تصدير قاعدة البيانات');
    return JSON.parse(text.slice(start, end + 1));
  }
}

function create({ outDir, keep = 14 } = {}) {
  const dir = uploadDir();
  const out = path.resolve(outDir || process.env.BACKUP_DIR || path.join(process.cwd(), 'backups'));
  fs.mkdirSync(out, { recursive: true });
  if (!fs.existsSync(dir)) {
    const file = path.join(out, `elshehab-uploads-${stamp()}.tar.gz`);
    const empty = zlib.gzipSync(Buffer.concat([Buffer.alloc(BLOCK * 2)]));
    fs.writeFileSync(file, empty);
    return { file, count: 0, bytes: 0, manifest: { count: 0, files: [] } };
  }
  const { gz, manifest } = buildArchive(dir);
  const file = path.join(out, `elshehab-uploads-${stamp()}.tar.gz`);
  fs.writeFileSync(file, gz);

  const files = fs.readdirSync(out).filter((name) => name.startsWith('elshehab-uploads-') && name.endsWith('.tar.gz')).sort();
  const removed = [];
  while (files.length > keep) removed.push(files.shift());
  for (const name of removed) fs.unlinkSync(path.join(out, name));

  return { file, count: manifest.count, bytes: manifest.bytes, manifest, removed };
}

function read(file) {
  const raw = zlib.gunzipSync(fs.readFileSync(file));
  const entries = parseTar(raw);
  const manifestEntry = entries.find((entry) => entry.name === MANIFEST);
  if (!manifestEntry) throw new Error('الأرشيف مفيهوش بيان — مش أرشيف من المنصة');
  const manifest = JSON.parse(manifestEntry.body.toString('utf8'));
  if (manifest.format !== FORMAT) throw new Error(`مش أرشيف رفع من المنصة: ${manifest.format}`);
  if (manifest.version !== VERSION) throw new Error(`نسخة الأرشيف ${manifest.version} مش مدعومة (المتوقع ${VERSION})`);
  return { manifest, entries: entries.filter((entry) => entry.name !== MANIFEST) };
}

function verify(file) {
  const { manifest, entries } = read(file);
  const problems = [];
  if (entries.length !== manifest.count) problems.push(`عدد الملفات في الأرشيف ${entries.length} والبيان بيقول ${manifest.count}`);
  for (const item of manifest.files) {
    const entry = entries.find((e) => e.name === item.name);
    if (!entry) { problems.push(`${item.name}: مش موجود في الأرشيف`); continue; }
    if (entry.size !== item.size) problems.push(`${item.name}: الحجم مختلف`);
    if (sha256(entry.body) !== item.sha256) problems.push(`${item.name}: البصمة مختلفة`);
  }
  return { ok: problems.length === 0, problems, manifest, entries };
}

function extract(file, toDir) {
  const { manifest, entries } = read(file);
  fs.mkdirSync(toDir, { recursive: true });
  const written = [];
  for (const entry of entries) {
    const name = path.basename(entry.name);
    if (!name || name !== entry.name) throw new Error(`اسم ملف غير آمن في الأرشيف: ${entry.name}`);
    const target = path.join(toDir, name);
    fs.writeFileSync(target, entry.body, { mode: 0o600 });
    written.push({ name, size: entry.body.length, sha256: sha256(entry.body) });
  }
  const missing = manifest.files.filter((item) => !written.some((w) => w.name === item.name && w.sha256 === item.sha256));
  if (missing.length) throw new Error(`ملفات ناقصة أو مختلفة بعد الفك: ${missing.map((m) => m.name).join(', ')}`);
  return { count: written.length, bytes: written.reduce((sum, w) => sum + w.size, 0), files: written };
}

/** نسخة قاعدة البيانات + أرشيف الرفع بنفس الطابع الزمني، مع ملف يربطهم. */
function pair({ outDir, keep = 14 } = {}) {
  const out = path.resolve(outDir || process.env.BACKUP_DIR || path.join(process.cwd(), 'backups'));
  fs.mkdirSync(out, { recursive: true });
  const db = spawnSync(process.execPath, [path.join(__dirname, 'backup.js'), 'export', '--out', out, '--keep', String(keep)], {
    cwd: process.cwd(),
    env: process.env,
    encoding: 'utf8',
  });
  if (db.status !== 0) throw new Error(`تصدير قاعدة البيانات فشل: ${(db.stderr || db.stdout || '').slice(-400)}`);
  const dbInfo = parseBackupOutput(db.stdout);
  const uploads = create({ outDir: out, keep });

  const link = {
    format: 'elshehab-backup-pair',
    version: 1,
    createdAt: new Date().toISOString(),
    database: path.basename(dbInfo.file),
    databaseChecksum: dbInfo.checksum,
    databaseRows: dbInfo.rows,
    uploads: path.basename(uploads.file),
    uploadsCount: uploads.count,
    uploadsBytes: uploads.bytes,
  };
  const linkFile = path.join(out, `elshehab-pair-${stamp()}.json`);
  fs.writeFileSync(linkFile, `${JSON.stringify(link, null, 2)}\n`);
  return { ...link, linkFile, databaseFile: dbInfo.file, uploadsFile: uploads.file };
}

function main() {
  const command = process.argv[2] || 'create';
  const outDir = arg('out', undefined);
  const keep = Number(arg('keep', 14));

  if (command === 'create') {
    const result = create({ outDir, keep });
    console.log(`الأرشيف: ${result.file}`);
    console.log(`ملفات: ${result.count} · الحجم قبل الضغط: ${(result.bytes / 1024 / 1024).toFixed(1)} م.ب · بعد الضغط: ${(fs.statSync(result.file).size / 1024 / 1024).toFixed(1)} م.ب`);
    if (result.removed?.length) console.log(`اتمسح (احتفاظ بآخر ${keep}): ${result.removed.join(', ')}`);
    return;
  }
  if (command === 'list') {
    const file = process.argv[3];
    const { manifest } = read(file);
    console.log(`أرشيف ${manifest.createdAt} · ${manifest.count} ملف · ${(manifest.bytes / 1024 / 1024).toFixed(1)} م.ب`);
    for (const item of manifest.files.slice(0, 50)) console.log(`  - ${item.name} (${(item.size / 1024).toFixed(0)} ك.ب)`);
    return;
  }
  if (command === 'verify') {
    const file = process.argv[3];
    const result = verify(file);
    if (!result.ok) {
      console.error(`✘ الأرشيف فيه مشاكل:\n  ${result.problems.join('\n  ')}`);
      process.exitCode = 1;
      return;
    }
    console.log(`✔ الأرشيف سليم: ${result.manifest.count} ملف · ${(result.manifest.bytes / 1024 / 1024).toFixed(1)} م.ب`);
    return;
  }
  if (command === 'extract') {
    const file = process.argv[3];
    const to = arg('to');
    if (!to) throw new Error('حدد مكان الفك: --to DIR');
    if (!flag('yes')) throw new Error(`الفك بيكتب ملفات في ${path.resolve(to)}. راجع الأمر وشغّله بـ --yes.`);
    const result = extract(file, path.resolve(to));
    console.log(`✔ اتفك: ${result.count} ملف · ${(result.bytes / 1024 / 1024).toFixed(1)} م.ب في ${path.resolve(to)}`);
    return;
  }
  if (command === 'pair') {
    const result = pair({ outDir, keep });
    console.log(`قاعدة البيانات: ${result.databaseFile}`);
    console.log(`أرشيف الرفع: ${result.uploadsFile} (${result.uploadsCount} ملف)`);
    console.log(`ملف الربط: ${result.linkFile}`);
    return;
  }
  throw new Error(`أمر مش معروف: ${command}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`✘ ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { create, read, verify, extract, pair, parseTar, buildArchive };
