/**
 * Convertit la police Fredoka (OFL) au format « typeface » lu par three.js,
 * pour l'enseigne en lettres 3D. À relancer seulement si on change de police :
 *   npm run fonts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import opentypeModule from 'opentype.js';

const opentype = ((opentypeModule as unknown as { default?: typeof opentypeModule }).default ?? opentypeModule) as typeof opentypeModule;

const src = fileURLToPath(
  new URL('../node_modules/@fontsource/fredoka/files/fredoka-latin-600-normal.woff', import.meta.url),
);
const out = fileURLToPath(new URL('../web/src/assets/fredoka-600.typeface.json', import.meta.url));

const buf = readFileSync(src);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

const chars =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  'ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸàâäçéèêëîïôöùûüÿœŒæÆ€’«»…·';

const scale = 1000 / font.unitsPerEm;
const r = (n: number) => Math.round(n * scale);

const glyphs: Record<string, { ha: number; x_min: number; x_max: number; o: string }> = {};
for (const ch of chars) {
  const glyph = font.charToGlyph(ch);
  if (!glyph || glyph.index === 0) continue;
  const path = glyph.getPath(0, 0, font.unitsPerEm);
  const parts: string[] = [];
  // getPath renvoie des y vers le bas : on les inverse.
  for (const c of path.commands) {
    switch (c.type) {
      case 'M':
        parts.push('m', String(r(c.x)), String(r(-c.y)));
        break;
      case 'L':
        parts.push('l', String(r(c.x)), String(r(-c.y)));
        break;
      case 'Q':
        parts.push('q', String(r(c.x)), String(r(-c.y)), String(r(c.x1)), String(r(-c.y1)));
        break;
      case 'C':
        parts.push(
          'b',
          String(r(c.x)),
          String(r(-c.y)),
          String(r(c.x1)),
          String(r(-c.y1)),
          String(r(c.x2)),
          String(r(-c.y2)),
        );
        break;
      case 'Z':
        break;
    }
  }
  const bb = glyph.getBoundingBox();
  glyphs[ch] = {
    ha: r(glyph.advanceWidth ?? 0),
    x_min: r(bb.x1),
    x_max: r(bb.x2),
    o: parts.join(' '),
  };
}

const head = font.tables.head as { xMin: number; yMin: number; xMax: number; yMax: number };
const post = font.tables.post as { underlinePosition: number; underlineThickness: number };

const data = {
  glyphs,
  familyName: 'Fredoka SemiBold',
  ascender: r(font.ascender),
  descender: r(font.descender),
  underlinePosition: r(post.underlinePosition),
  underlineThickness: r(post.underlineThickness),
  boundingBox: { xMin: r(head.xMin), yMin: r(head.yMin), xMax: r(head.xMax), yMax: r(head.yMax) },
  resolution: 1000,
  original_font_information: {
    format: 0,
    copyright: 'Fredoka — SIL Open Font License 1.1',
  },
};

writeFileSync(out, JSON.stringify(data));
console.log(`typeface écrit : ${out} (${Object.keys(glyphs).length} glyphes)`);
