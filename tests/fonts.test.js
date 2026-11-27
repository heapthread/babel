import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { SCRIPTS } from '../src/scripts.js';

const root = new URL('../fonts/', import.meta.url);
const css = readFileSync(new URL('fonts.css', root), 'utf8');
const faces = css.split('\n').filter((l) => l.startsWith('@font-face'));
const ranges = faces.map((f) => f.match(/unicode-range:([^}]*)/)[1].split(',').map((p) => {
  const [a, b = a] = p.trim().replace(/^U\+/i, '').split('-');
  return [parseInt(a, 16), parseInt(b.replace(/^U\+/i, ''), 16)];
}));
const declared = (cp) => ranges.some((rs) => rs.some(([a, b]) => cp >= a && cp <= b));

test('fonts.css: every face points to an existing woff2 file, no remote URLs', () => {
  assert.ok(faces.length > 300);
  for (const f of faces) {
    const file = f.match(/url\(([^)]+)\)/)[1];
    assert.ok(!/^(https?:)?\/\//.test(file), file);
    assert.ok(existsSync(new URL(file, root)), file);
  }
  assert.ok(!/https?:\/\//.test(css));
});

test('fonts: every script has declared glyph ranges for all its code points we can expect', () => {
  // Rare, historic or format-control code points may lack a font; the common ones may not.
  // Known gaps (Han, hieroglyphs, archaic Hiragana, Tamil Supplement) have lower floors; exact numbers in docs/FONT-COVERAGE.md.
  for (const s of SCRIPTS) {
    const re = new RegExp(`^\\p{Script=${s}}$`, 'u');
    let total = 0, ok = 0;
    for (let c = 0; c <= 0x10ffff; c++) {
      if (!re.test(String.fromCodePoint(c))) continue;
      total++;
      if (declared(c)) ok++;
    }
    const min = { Han: 0.15, Egyptian_Hieroglyphs: 0.2, Hiragana: 0.2, Tamil: 0.5 }[s] ?? 0.8;
    assert.ok(ok / total >= min, `${s}: ${ok}/${total} declared`);
  }
  for (const ch of '你好世界日本語한국어') assert.ok(declared(ch.codePointAt(0)), ch);
});

test('fonts: a licence file ships for every font package, and the licence is the OFL', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  for (const m of manifest) {
    const t = readFileSync(new URL(`licenses/${m.pkg}-OFL.txt`, root), 'utf8');
    assert.match(t, /SIL Open Font License/);
  }
  assert.equal(readdirSync(new URL('licenses/', root)).length, manifest.length);
});

test('pages load the self-hosted fonts first and the editor and mirror share one font stack', () => {
  for (const p of ['index.html', 'answers.html']) {
    const h = readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
    assert.ok(h.indexOf('fonts/fonts.css') > 0 && h.indexOf('fonts/fonts.css') < h.indexOf('styles.css'));
  }
  const s = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(s, /\.editor textarea, \.editor \.mirror \{[^}]*font: 1\.35rem\/1\.5 var\(--font\)/);
});
