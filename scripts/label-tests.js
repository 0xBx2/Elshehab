'use strict';

// فحص تسميات إنجليزية سايبة في الواجهة: أي نص لاتيني بحروف كابيتال جوه JSX
// لازم يكون في القائمة المسموحة، وغير كده الاختبار بيفشل ويقول الملف والسطر.
const fs = require('node:fs');
const path = require('node:path');

const ROOTS = ['app', 'components'];
const ALLOWED = new Set(['PDF', 'ID', 'LAB', 'QR', 'OTP', 'CSV', 'SVG', 'URL', 'PNG', 'JPG', 'MP4', 'API', 'AI']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const findings = [];

const lineAt = (source, index) => source.slice(0, index).split('\n').length;

for (const file of ROOTS.flatMap((root) => walk(path.join(process.cwd(), root)))) {
  const source = fs.readFileSync(file, 'utf8');
  const relative = path.relative(process.cwd(), file);

  // النص ممكن يكون في سطر لوحده بين > و <، فبنقرا الملف كله مش سطر سطر
  for (const match of source.matchAll(/>\s*([A-Za-z][A-Za-z0-9 &/'’.-]{1,40})\s*</g)) {
    const text = match[1].trim();
    if (!/[A-Za-z]{2,}/.test(text)) continue;
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.every((word) => /^[A-Z0-9][A-Z0-9 &/'’.-]*$/.test(word))) continue;
    if (words.every((word) => ALLOWED.has(word))) continue;
    if (/^\s*(\/\/|\*)/.test(source.split('\n')[lineAt(source, match.index) - 1] || '')) continue;
    findings.push({ file: relative, line: lineAt(source, match.index), text });
  }

  // نص إنجليزي ملزوق في تعبير JSX: {num(x)} RESULTS
  for (const match of source.matchAll(/[}>]\s*([A-Z][A-Za-z0-9 &/'’.-]{1,40}?)\s*[<{]/g)) {
    const text = match[1].trim();
    if (!/[A-Za-z]{2,}/.test(text)) continue;
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.every((word) => /^[A-Z0-9][A-Z0-9 &/'’.-]*$/.test(word))) continue;
    if (words.every((word) => ALLOWED.has(word))) continue;
    findings.push({ file: relative, line: lineAt(source, match.index), text });
  }

  for (const match of source.matchAll(/\{\s*['"]([A-Za-z][A-Za-z0-9 &/'’.-]{2,40})['"]\s*\}/g)) {
    const text = match[1].trim();
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.every((word) => /^[A-Z0-9][A-Z0-9 &/'’.-]*$/.test(word))) continue;
    if (words.every((word) => ALLOWED.has(word))) continue;
    findings.push({ file: relative, line: lineAt(source, match.index), text });
  }
}

if (findings.length) {
  console.log(`✘ ${findings.length} تسمية إنجليزية سايبة في الواجهة:`);
  for (const finding of findings) console.log(`  ${finding.file}:${finding.line} — «${finding.text}»`);
  process.exit(1);
}
console.log('✔ مفيش تسميات إنجليزية سايبة في الواجهة');
