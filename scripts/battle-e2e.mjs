// Two-browser battle: owner swipes to challenge, friend plays from the link, both see the verdict.
import { chromium } from '/Users/ashrutsinha/elevate/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const [shotA, shotB] = process.argv.slice(2); const out = `${process.cwd()}/reports/battle-e2e/`; fs.mkdirSync(out, { recursive: true });
const exe = ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
const mk = async () => { const c = await (async c => { await c.addInitScript(() => { try { localStorage.setItem('unsuck_internal', '1'); } catch {} }); return c; })(await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] })); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); return p; };
const me = await mk(), friend = await mk();
const shot = (p, n) => p.screenshot({ path: out + n + '.png' });

await me.goto('http://localhost:3000/'); await me.evaluate(() => { localStorage.setItem('unsuck_name', 'Ashrut'); localStorage.setItem('unsuck_intro_seen', '1'); }); await me.reload();
await shot(me, '1-home');
await me.setInputFiles('input[type=file]', shotA); await me.waitForSelector('text=Nice. Now what?'); await me.waitForTimeout(600); await shot(me, '2-now-what');

// Drag the challenge knob all the way right
const knob = me.locator('button[aria-label="Swipe to challenge"]'); const kb = await knob.boundingBox();
const track = await knob.locator('..').boundingBox();
await me.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2); await me.mouse.down();
for (let i = 1; i <= 12; i++) await me.mouse.move(kb.x + kb.width / 2 + (track.width - kb.width) * i / 12, kb.y + kb.height / 2);
await me.mouse.up();
await me.waitForURL(/\/battle\/[a-f0-9]{8,32}\?owner=true&sent=1/, { timeout: 20000 });
const url = me.url(); const id = url.match(/battle\/([a-f0-9]{8,32})/)[1];
const clip = await me.evaluate(() => navigator.clipboard.readText()).catch(e => 'clipboard: ' + e);
console.log('owner landed on', url.replace('http://localhost:3000', ''), '| clipboard:', clip);
await me.waitForSelector('text=Now send it'); await me.waitForTimeout(500); await shot(me, '3-now-send-it');

await friend.goto(`http://localhost:3000/battle/${id}`); await friend.waitForSelector('text=thinks'); 
console.log('friend sees:', (await friend.textContent('h1')).replace(/\s+/g, ' '));
await friend.fill('input[autocomplete=given-name]', 'Riya'); await shot(friend, '4-friend-view');
const t = Date.now(); await friend.setInputFiles('input[type=file]', shotB); await friend.waitForTimeout(500); await shot(friend, '4b-friend-judging');
await friend.waitForSelector('text=Share result', { timeout: 40000 }); console.log('friend verdict after', ((Date.now() - t) / 1000).toFixed(1) + 's');
await friend.waitForTimeout(500); await shot(friend, '5-friend-verdict');
console.log('friend headline:', await friend.locator('p.text-\\[26px\\]').textContent());

await me.waitForSelector('text=Share result', { timeout: 15000 }); await me.waitForTimeout(500); await shot(me, '6-owner-verdict');
console.log('owner headline:', await me.locator('p.text-\\[26px\\]').textContent(), '| verdict:', await me.locator('p.font-display').first().textContent());

const spect = await mk(); await spect.goto(`http://localhost:3000/battle/${id}`); await spect.waitForSelector('text=Start your own battle'); await shot(spect, '7-spectator');
console.log('spectator headline:', await spect.locator('p.text-\\[26px\\]').textContent());
await me.goto('http://localhost:3000/'); await me.waitForSelector('text=Your battles', { timeout: 10000 }); await me.waitForTimeout(800); await shot(me, '8-home-your-battles');
console.log('home row:', (await me.locator('a[href^="/battle/"]').first().innerText()).replace(/\s+/g, ' '));
console.log('errors', me.errs, friend.errs, spect.errs); await b.close();
