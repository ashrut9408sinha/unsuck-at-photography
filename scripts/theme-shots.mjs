import { chromium } from '/Users/ashrutsinha/elevate/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const out = `${process.cwd()}/reports/theme/`; fs.mkdirSync(out, { recursive: true });
const exe = ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
for (const theme of ['light', 'dark']) {
  const pg = await (await (async c => { await c.addInitScript(() => { try { localStorage.setItem('unsuck_internal', '1'); } catch {} }); return c; })(await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }))).newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:3000/welcome'); await pg.evaluate(t => { localStorage.setItem('unsuck_theme', t); localStorage.setItem('unsuck_intro_seen', '1'); localStorage.setItem('unsuck_sessions', JSON.stringify([{ id: 'a', timestamp: 2, scores: { composition: 7, exposure: 7, color: 7, sharpness: 6, creativity: 7 }, issues: [], strengths: [] }, { id: 'b', timestamp: 1, scores: { composition: 6, exposure: 6, color: 6, sharpness: 6, creativity: 6 }, issues: [], strengths: [] }])); }, theme);
  await pg.goto('http://localhost:3000/'); await pg.waitForTimeout(1200); await pg.screenshot({ path: `${out}${theme}-home.png` });
  await pg.goto('http://localhost:3000/welcome'); await pg.waitForTimeout(1500); await pg.mouse.wheel(0, 800); await pg.waitForTimeout(1800); await pg.screenshot({ path: `${out}${theme}-welcome.png` });
  await pg.goto('http://localhost:3000/roast?demo=1'); await pg.waitForSelector('text=Challenge a friend with it', { timeout: 30000 }); await pg.waitForTimeout(1500);
  await pg.click('text=more fixes'); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}${theme}-card.png`, fullPage: true });
  console.log(theme, 'html theme =', await pg.evaluate(() => document.documentElement.dataset.theme), 'errors', errs);
}
await b.close();
