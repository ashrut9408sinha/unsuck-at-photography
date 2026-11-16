import { chromium } from '/Users/ashrutsinha/elevate/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const out = `${process.cwd()}/reports/welcome/`; fs.mkdirSync(out, { recursive: true });
const exe = ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await (async c => { await c.addInitScript(() => { try { localStorage.setItem('unsuck_internal', '1'); } catch {} }); return c; })(await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, recordVideo: { dir: out, size: { width: 390, height: 844 } } }));
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.goto('http://localhost:3000/'); await pg.waitForURL(/welcome/, { timeout: 15000 }); console.log('first visit redirected to', pg.url());
await pg.waitForTimeout(1200); await pg.screenshot({ path: out + '1-hero.png' });
for (let i = 2; i <= 6; i++) { await pg.mouse.wheel(0, 700); await pg.waitForTimeout(1600); await pg.screenshot({ path: out + `${i}-scroll.png` }); }
await pg.click('text=Add your first shot'); await pg.waitForURL('http://localhost:3000/'); await pg.waitForTimeout(800);
await pg.goto('http://localhost:3000/'); await pg.waitForTimeout(1500); console.log('second visit stays on', pg.url());
console.log('errors', errs); const v = pg.video(); await ctx.close(); await v.saveAs(out + 'welcome.webm'); await b.close();
