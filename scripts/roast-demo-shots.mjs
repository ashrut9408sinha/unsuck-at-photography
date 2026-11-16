// Screenshots each beat of the roast sequence. usage: node scripts/roast-demo-shots.mjs [live-photo.jpg]
import { chromium } from '/Users/ashrutsinha/elevate/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const live = process.argv[2]; const out = `${process.cwd()}/reports/roast-demo/${live ? 'live' : 'demo'}-`;
const exe = ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await (async c => { await c.addInitScript(() => { try { localStorage.setItem('unsuck_internal', '1'); } catch {} }); return c; })(await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, recordVideo: { dir: out.replace(/[^/]*$/, ''), size: { width: 390, height: 844 } } }));
const pg = await ctx.newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
const t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const shot = async n => { await pg.screenshot({ path: out + n + '.png' }); console.log(at(), n); };
if (live) { await pg.goto('http://localhost:3000/welcome'); await pg.evaluate(() => localStorage.setItem('unsuck_intro_seen', '1')); await pg.goto('http://localhost:3000/roast'); await pg.setInputFiles('input[type=file]', live); }
else await pg.goto('http://localhost:3000/roast?demo=1');
await pg.waitForTimeout(800); await shot('1-looking');
await pg.waitForFunction(() => document.body.innerText.includes(' ') && document.querySelector('[aria-live=polite]'), null, { timeout: 30000 });
await pg.waitForTimeout(900); await shot('2-typing');
await pg.waitForSelector('text=Your score', { state: 'visible', timeout: 40000 }); await pg.waitForTimeout(1200); await shot('3-lifted-question');
const opt = pg.locator('.rounded-2xl button.rounded-full').first();
if (await opt.count()) { console.log(at(), 'answering:', await opt.textContent()); await opt.click(); await pg.waitForTimeout(300); await shot('4-answered'); }
await pg.waitForSelector('text=See what went wrong', { timeout: 40000 }); await pg.waitForTimeout(500); await shot('5-score-landed');
await pg.waitForSelector('text=Challenge a friend with it', { timeout: 10000 }); await pg.waitForTimeout(500); await shot('6-card');
await pg.click('button:has-text("Judge:")'); await pg.waitForFunction(() => document.body.innerText.includes('Editor'), null, { timeout: 30000 }); await pg.waitForTimeout(300); await shot('7-editor-voice');
console.log('errors', errs); const v = pg.video(); await ctx.close(); if (v) { const f = out + 'video.webm'; await v.saveAs(f); console.log('video', f); } await b.close();
