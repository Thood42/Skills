// Measures what the proof has to show, in a real Chrome around the running studio.
//   npm run studio (leave it running, window closed is fine), then: npm run measure
// Numbers for time are honest only on the computer they were taken on; a computer without a graphics card says nothing about smoothness.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = need('playwright')); } catch { ({ chromium } = createRequire(`${process.env.PLAYWRIGHT_HOME ?? '/opt/node22/lib/node_modules'}/`)('playwright')); }
const server = JSON.parse(readFileSync('.studio/server.json', 'utf8'));
const browser = await chromium.launch({ headless: !process.argv.includes('--show') }), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${server.url.replace('127.0.0.1', 'localhost')}/__studio/`);
let game = null;
for (let i = 0; i < 100 && !game; i++) { await page.waitForTimeout(200); for (const f of page.frames()) if (f !== page.mainFrame() && await f.evaluate(() => Boolean(window.PLAYER?.state)).catch(() => false)) game = f; }
if (!game) throw new Error('The deck did not start in the studio.');
const src = game.url();

// Talks to the deck as the studio does: a command in, a reply out, timed inside the page.
await page.evaluate((src) => {
  const frame = [...document.querySelectorAll('iframe')].find((f) => f.src === src) ?? document.querySelector('iframe'), waiting = new Map(); let n = 9e6;
  addEventListener('message', (e) => { const m = e.data; if (m?.studio === 'reply' && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
  window.ask = (studioDo, more = {}) => new Promise((done) => { const id = n++, t = performance.now(); waiting.set(id, (m) => done({ ms: performance.now() - t, value: m.value, error: m.error })); frame.contentWindow.postMessage({ studioDo, id, ...more }, '*'); });
}, src);
const ask = (studioDo, more) => page.evaluate(([a, b]) => window.ask(a, b), [studioDo, more]);
const stats = (list) => { const s = [...list].sort((a, b) => a - b); return { mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s.at(-1).toFixed(2) }; };
const out = {};

// 1. The whole talk on the tape.
const RUN = [[[], 245], [['next'], 1], [[], 170], [['next'], 1], [[], 90], [['next'], 1], [[], 90], [['next'], 1], [[], 90], [['next'], 1], [[], 90], [['next'], 1], [[], 120]];
await ask('start', { part: 'deck', paused: true });
await ask('feed', { runs: RUN.map(([actions, steps]) => ({ actions, steps })) });
const length = RUN.reduce((n, [, k]) => n + k, 0);

// 2. No residue: a moment looks the same reached fresh from the start as after scrubbing about.
const styles = () => game.evaluate(() => window.PLAYER.styles());
const moments = [1, 30, 75, 140, 200, 246, 250, 256, 262, 275, 300, 418, 430, 520, 600, 700, 790, length], wrong = [];
let rnd = 7; const chance = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
for (const at of moments) {
  await ask('seek', { step: 0 }); await ask('seek', { step: at }); const fresh = await styles();
  for (let i = 0; i < 6; i++) await ask('seek', { step: Math.floor(chance() * length) });
  for (let s = Math.min(length, at + 12); s >= at; s--) await ask('seek', { step: s }); // backwards onto it, a step at a time
  const now = await styles();
  if (now !== fresh) { const A = fresh.split(/[;\n|]/), B = now.split(/[;\n|]/), i = A.findIndex((x, k) => x !== B[k]); wrong.push({ at, fresh: A[i], scrubbed: B[i], lengths: [A.length, B.length] }); }
}
out.residue = { moments: moments.length, different: wrong };
// The same check by the picture itself, at moments in mid-motion. Two fresh visits to one moment already differ by up to two colour levels of 255 here, from blending; more is a fault.
const frame = await game.frameElement(), picture = async () => (await frame.screenshot()).toString('base64'), unlike = [];
const apart = ([x, y]) => page.evaluate(async ([x, y]) => {
  const load = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const A = await load(x), B = await load(y); let most = 0; for (let i = 0; i < A.length; i++) most = Math.max(most, Math.abs(A[i] - B[i])); return most;
}, [x, y]);
let worst = 0;
for (const at of [30, 120, 256, 262, 300, 520]) {
  await ask('seek', { step: 0 }); await ask('seek', { step: at }); await page.waitForTimeout(350); const fresh = await picture();
  await ask('seek', { step: length }); for (let s = at + 8; s >= at; s--) await ask('seek', { step: s });
  await page.waitForTimeout(350); const levels = await apart([fresh, await picture()]); worst = Math.max(worst, levels); if (levels > 2) unlike.push({ at, levels });
}
out.residue.pictures = { moments: 6, different: unlike, mostColourLevelsApart: worst };

// 3. Scrubbing backwards through the stagger of 100 and through the morph, one step at a time.
const scrub = async (from, to) => {
  const seek = [], show = [];
  for (let s = from; s >= to; s--) {
    seek.push((await ask('seek', { step: s })).ms);
    show.push(await game.evaluate(() => { const P = window.PLAYER, deck = document.getElementById('deck'), t = performance.now(); P.draw(); getComputedStyle(deck.querySelector('[data-el]')).opacity; deck.getBoundingClientRect(); return performance.now() - t; }));
  }
  return { steps: from - to + 1, seekMs: stats(seek), poseStyleLayoutMs: stats(show) };
};
out.backwardsThroughStagger = await scrub(210, 15);
out.backwardsThroughMorph = await scrub(300, 246);
// The same pose written from nothing each time, which is the worst the show layer can be asked for.
out.poseFromBlank = stats(await game.evaluate(() => { const P = window.PLAYER, list = []; for (let i = 0; i < 200; i++) { P.measure(); const t = performance.now(); P.draw(); document.getElementById('deck').getBoundingClientRect(); list.push(performance.now() - t); } return list; }));

// 4. How smooth it plays here. Worth reading only on a computer with a graphics card.
await ask('seek', { step: 0 });
out.playingFrames = await (async () => {
  const gaps = game.evaluate(() => new Promise((done) => { const list = []; let last = 0, n = 0; const f = (t) => { if (last) list.push(t - last); last = t; if (++n < 330) requestAnimationFrame(f); else done(list); }; requestAnimationFrame(f); }));
  await ask('play'); const list = await gaps; await ask('pause');
  return { ...stats(list), over20ms: list.filter((g) => g > 20).length, of: list.length, gpu: await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'), i = gl?.getExtension('WEBGL_debug_renderer_info'); return i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'unknown'; }) };
})();

// 5. Half an hour of rehearsal: 108,000 steps, moving back and forth through every beat and both travels.
await ask('start', { part: 'deck', paused: true });
const long = []; for (let i = 0; i < 120; i++) long.push({ actions: [i % 12 < 6 ? 'next' : 'prev'], steps: 1 }, { actions: [], steps: 899 });
out.rehearsal = { steps: 108000, feedMs: Math.round((await ask('feed', { runs: long })).ms) };
await ask('seek', { step: 108000 });
const back = []; for (const step of [107999, 107990, 90000, 54000, 107999]) back.push([step, Math.round((await ask('seek', { step })).ms)]);
out.rehearsal.seekBackMs = Object.fromEntries(back.map(([s, ms], i) => [`${i}: to step ${s}`, ms]));
await ask('seek', { step: 107999 }); const a = await styles(); await ask('seek', { step: 3 }); await ask('seek', { step: 107999 });
out.rehearsal.sameAfterRewind = (await styles()) === a;

console.log(JSON.stringify(out, null, 2));
await browser.close();
