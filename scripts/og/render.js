// OG 대표 이미지 생성:  node scripts/og/render.js   (Playwright 필요: npm i -D playwright)
const path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('playwright 가 필요해요: npm i --no-save playwright'); process.exit(1); }
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'og.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  const out = path.join(__dirname, '../../public/flow-issue000-boat-v2.png');
  await p.screenshot({ path: out, type: 'png' });
  await b.close(); console.log('saved', out);
})();
