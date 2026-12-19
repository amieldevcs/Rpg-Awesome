// One-time migration: split the legacy IcoMoon SVG font into one SVG per icon.
// Icons are named after their CSS class (from scss/_variables.scss) and matched
// to glyphs by codepoint, so glyph-name typos in the old font don't carry over.
//
// Usage: node scripts/extract-glyphs.mjs <legacy-font.svg> <variables.scss>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import svgpath from 'svgpath';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [fontFile, varsFile] = process.argv.slice(2);
if (!fontFile || !varsFile) {
  console.error('Usage: node scripts/extract-glyphs.mjs <font.svg> <_variables.scss>');
  process.exit(1);
}

const font = readFileSync(fontFile, 'utf8');
const ascent = Number(font.match(/ascent="(-?\d+)"/)[1]);
const unitsPerEm = Number(font.match(/units-per-em="(\d+)"/)[1]);

const nameByCodepoint = new Map();
for (const [, name, hex] of readFileSync(varsFile, 'utf8').matchAll(
  /^\$ra-var-icon-([a-z0-9-]+):\s*'\\([0-9a-f]+)';/gm,
)) {
  nameByCodepoint.set(parseInt(hex, 16), name);
}

const svgDir = join(root, 'svg');
mkdirSync(svgDir, { recursive: true });
const codepoints = {};

for (const [tag] of font.matchAll(/<glyph\b[^>]*>/g)) {
  const unicode = tag.match(/unicode="&#x([0-9a-f]+);"/i);
  const d = tag.match(/\sd="([^"]*)"/);
  if (!unicode || !d || !d[1]) continue; // skip the space glyph
  const cp = parseInt(unicode[1], 16);
  const name = nameByCodepoint.get(cp);
  if (!name) throw new Error(`No SCSS variable for glyph U+${cp.toString(16)}`);
  const width = Number(tag.match(/horiz-adv-x="(\d+)"/)?.[1] ?? unitsPerEm);
  // Font coordinates are y-up from the baseline; SVG is y-down from the top.
  const path = svgpath(d[1]).scale(1, -1).translate(0, ascent).round(3).toString();
  writeFileSync(
    join(svgDir, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${unitsPerEm}"><path d="${path}"/></svg>\n`,
  );
  codepoints[name] = cp;
}

const sorted = Object.fromEntries(Object.entries(codepoints).sort(([, a], [, b]) => a - b));
writeFileSync(join(root, 'codepoints.json'), JSON.stringify(sorted, null, 2) + '\n');
console.log(`Extracted ${Object.keys(sorted).length} glyphs to svg/`);
