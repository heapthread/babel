// Draws og.png (1200x630 link preview) and apple-touch-icon.png (180x180) from HTML with the
// self-hosted fonts. Developer tool: needs Playwright with Chromium and `npm run dev` on port 8000.
//   node tools/gen-images.cjs
const { chromium } = require('playwright');
const { join } = require('node:path');

const root = join(__dirname, '..');
const tower = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 32 32"><g fill="#1c1a16"><rect x="4" y="23" width="24" height="5" rx="1"/><rect x="7" y="17" width="18" height="5" rx="1"/><rect x="10" y="11" width="12" height="5" rx="1"/></g><rect x="13" y="5" width="6" height="5" rx="1" fill="#ffcf3f" stroke="#1c1a16" stroke-width="1"/></svg>`;
const page = (body) => `<!doctype html><link rel="stylesheet" href="http://127.0.0.1:8000/fonts/fonts.css"><style>
  body{margin:0;background:#f3ecdd;color:#1c1a16;font-family:'Babel Noto',sans-serif}
  .og{width:1200px;height:630px;box-sizing:border-box;padding:96px 92px;position:relative}
  .strip span{unicode-bidi:isolate}
  .frame{position:absolute;inset:36px 48px 48px 36px;border:6px solid #1c1a16;box-shadow:12px 12px 0 #1c1a16}
  .top{display:flex;align-items:center;gap:28px;position:relative}
  h1{font:900 170px/1 'Babel Display',serif;margin:0;letter-spacing:-3px}
  .tag{position:relative;font:700 34px/1.2 'Babel Noto',sans-serif;letter-spacing:5px;text-transform:uppercase;margin:34px 0 0 8px}
  .strip{position:relative;margin:56px 0 0 8px;display:inline-block;background:#1c1a16;color:#ffcf3f;padding:14px 26px;font:44px/1.2 'Babel Noto',sans-serif;letter-spacing:6px}
</style><body>${body}</body>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.setContent(page(`<div class="og"><div class="frame"></div><div class="top">${tower(170)}<h1>Babel</h1></div>
    <p class="tag">One text, many scripts</p><p class="strip">${["Aa", "Бб", "Αα", "אב", "ب", "ᚠᚢ", "한", "あ", "中", "ქ", "ሀ"].map((x) => `<span>${x}</span>`).join(" ")}</p></div>`));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: join(root, 'og.png') });
  await p.setViewportSize({ width: 180, height: 180 });
  await p.setContent(page(`<div style="width:180px;height:180px;display:grid;place-items:center">${tower(150)}</div>`));
  await p.screenshot({ path: join(root, 'apple-touch-icon.png') });
  await b.close();
})();
