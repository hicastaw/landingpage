// Converts Inter ExtraBold (Google Fonts TTF) into a three.js typeface JSON (Latin subset).
// Usage: node scripts/make-font.mjs /path/to/Inter-ExtraBold.ttf
// (get the TTF: curl "https://fonts.googleapis.com/css2?family=Inter:wght@800" and download the .ttf url)
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Pass the path to an Inter ExtraBold .ttf');
const b = readFileSync(file);
const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const font = opentype.parse(buf);

const round = Math.round;
const scale = 100000 / ((font.unitsPerEm || 2048) * 72);
const glyphs = {};
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '—’“”…';
for (const ch of chars) {
  const g = font.charToGlyph(ch);
  if (!g) continue;
  let o = '';
  for (const c of g.path.commands) {
    const type = c.type.toLowerCase() === 'c' ? 'b' : c.type.toLowerCase();
    o += type + ' ';
    if (c.x !== undefined) o += round(c.x * scale) + ' ' + round(c.y * scale) + ' ';
    if (c.x1 !== undefined) o += round(c.x1 * scale) + ' ' + round(c.y1 * scale) + ' ';
    if (c.x2 !== undefined) o += round(c.x2 * scale) + ' ' + round(c.y2 * scale) + ' ';
  }
  glyphs[ch] = { ha: round(g.advanceWidth * scale), x_min: round((g.xMin ?? 0) * scale), x_max: round((g.xMax ?? 0) * scale), o };
}
const out = {
  glyphs,
  familyName: 'Inter ExtraBold',
  ascender: round(font.ascender * scale),
  descender: round(font.descender * scale),
  underlinePosition: font.tables.post.underlinePosition,
  underlineThickness: font.tables.post.underlineThickness,
  boundingBox: { xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax },
  resolution: 1000,
  original_font_information: { copyright: 'Inter — SIL Open Font License 1.1' },
};
writeFileSync(new URL('../src/fonts/inter-800.typeface.json', import.meta.url), JSON.stringify(out));
console.log('glyphs:', Object.keys(glyphs).length);
