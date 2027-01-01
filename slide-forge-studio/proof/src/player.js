/**
 * The show layer: mounts the slides with the unmodified slide-forge engine (window.SG), then writes each pose onto them.
 * Every write is absolute and nothing is ever read back, so any moment looks the same however it was reached.
 */
import { compile, start, advance, pose, digest, describe, NEXT, PREV } from './score.js';

const W = 1280, H = 720;
/** slide-forge gets its own deck back: the score's keys are taken out first. */
const plain = (deck) => ({ ...deck, slides: deck.slides.map(({ beats, ...slide }) => slide), links: undefined, travel: undefined });

export function createPlayer(deckEl) {
  let deck = null, score = null, state = null;
  let sections = [], index = [], fades = [], managed = [], rects = new Map();
  let shown = new Set(), held = 0, latch = 0;
  const written = new Map(); // element -> [opacity, transform], what stands in its style now
  const acc = new Map();

  // slide-forge's "motion off" pins its elements with !important rules, so the pose is written as important too.
  const put = (el, name, value) => { if (value) el.style.setProperty(name, value, 'important'); else el.style.removeProperty(name); };
  const write = (el, opacity, transform) => {
    let w = written.get(el);
    if (!w) written.set(el, (w = ['', '']));
    if (w[0] !== opacity) { put(el, 'opacity', opacity); w[0] = opacity; }
    if (w[1] !== transform) { put(el, 'transform', transform); put(el, 'transform-origin', transform ? '0 0' : ''); w[1] = transform; }
  };
  const find = (slide, el) => index[slide]?.get(el) ?? null;

  function mount() {
    written.clear(); shown = new Set();
    SG.render(deckEl, SG.migrate(structuredClone(plain(deck))));
    sections = [...deckEl.querySelectorAll(':scope > .slide')];
    index = sections.map((sec) => new Map([...sec.querySelectorAll('[data-el]')].map((e) => [e.getAttribute('data-el'), e])));
    const ends = sections.map((_, i) => score.links.flatMap((l) => [l.a, l.b]).filter((p) => p.slide === i).map((p) => find(i, p.el)).filter(Boolean));
    // What dims while a slide is reached: everything except what travels, and what holds it.
    fades = sections.map((sec, i) => {
      const out = [], walk = (node) => { for (const c of node.children) { if (ends[i].includes(c)) continue; if (ends[i].some((e) => c.contains(e))) walk(c); else out.push(c); } };
      walk(sec); return out;
    });
    managed = sections.map((sec, i) => [...new Set([...score.slides[i].beats.flatMap((b) => b.cues.map((c) => find(i, c.el))), ...fades[i], ...ends[i]].filter(Boolean))]);
    for (const sec of sections) { sec.style.visibility = 'hidden'; sec.style.opacity = '0'; }
    measure();
  }

  /** Where each thing that travels lies at rest, in the slide's own 1280 x 720 units. Done with nothing posed. */
  function measure() {
    for (const list of managed) for (const el of list) write(el, '', '');
    const base = deckEl.getBoundingClientRect(), k = base.width / W || 1;
    rects = new Map();
    for (const l of score.links) for (const p of [l.a, l.b]) {
      const el = find(p.slide, p.el); if (!el) continue;
      const r = el.getBoundingClientRect();
      rects.set(el, [(r.left - base.left) / k, (r.top - base.top) / k, r.width / k, r.height / k]);
    }
  }

  function draw() {
    if (!state) return;
    const p = pose(score, state), now = new Set();
    acc.clear();
    const slot = (el) => { let a = acc.get(el); if (!a) acc.set(el, (a = { o: 1, x: 0, y: 0, s: 1, t: '' })); return a; };
    for (const [slide, key, o, x, y, s] of p.els) { const el = find(slide, key); if (!el) continue; const a = slot(el); a.o = o; a.x = x; a.y = y; a.s = s; }
    for (const s of p.slides) {
      now.add(s.index);
      const sec = sections[s.index];
      sec.style.visibility = 'visible'; sec.style.opacity = s.opacity === 1 ? '1' : String(Math.round(s.opacity * 1e3) / 1e3); sec.style.zIndex = s.over ? '1' : '';
      if (s.fade < 1) for (const el of fades[s.index]) slot(el).o *= s.fade;
    }
    for (const l of p.links) {
      const from = find(l.a.slide, l.a.el), to = find(l.b.slide, l.b.el), A = rects.get(from), B = rects.get(to);
      if (!from || !to || !A || !B) continue;
      slot(from).o = 0;
      const k = l.x, R = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k, A[3] + (B[3] - A[3]) * k], a = slot(to);
      a.o = 1; a.t = `translate(${(R[0] - B[0]).toFixed(2)}px,${(R[1] - B[1]).toFixed(2)}px) scale(${(R[2] / B[2]).toFixed(4)},${(R[3] / B[3]).toFixed(4)})`;
    }
    for (const i of now) for (const el of managed[i]) {
      const a = acc.get(el);
      if (!a) { write(el, '', ''); continue; }
      const o = a.o >= 0.999 ? '' : String(Math.round(a.o * 1e3) / 1e3);
      const t = a.t || (a.x || a.y || a.s !== 1 ? `translate(${a.x.toFixed(2)}px,${a.y.toFixed(2)}px) scale(${a.s.toFixed(4)})` : '');
      write(el, o, t);
    }
    for (const i of shown) if (!now.has(i)) { sections[i].style.visibility = 'hidden'; sections[i].style.opacity = '0'; sections[i].style.zIndex = ''; for (const el of managed[i]) write(el, '', ''); }
    shown = now;
  }

  const fit = () => { deckEl.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  addEventListener('resize', fit);

  const KEYS = { ArrowRight: NEXT, ArrowDown: NEXT, Space: NEXT, PageDown: NEXT, Enter: NEXT, ArrowLeft: PREV, ArrowUp: PREV, PageUp: PREV, Backspace: PREV };
  addEventListener('keydown', (e) => { const b = KEYS[e.code]; if (!b || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); held |= b; latch |= b; });
  addEventListener('keyup', (e) => { const b = KEYS[e.code]; if (b) held &= ~b; });
  addEventListener('blur', () => { held = 0; });
  deckEl.addEventListener('pointerdown', (e) => { if (e.button === 0) latch |= NEXT; });

  return {
    get deck() { return deck; }, get score() { return score; }, get state() { return state; }, get sections() { return sections; },
    /** Takes a deck, or a changed one under the same run. The state is rebuilt by whoever steers. */
    load(next) { deck = next; score = compile(deck); mount(); fit(); state = start(score, Math.min(state?.slide ?? 0, score.slides.length - 1)); draw(); },
    start(slide = 0) { state = start(score, slide); },
    /** What is held now. A tap shorter than a step still counts once. */
    sample() { const bits = held | latch; latch = 0; return bits; },
    step(bits) { advance(score, state, bits); },
    digest: () => digest(score, state), describe: () => describe(score, state),
    jump(slide, beat = 0) { const at = state.step; state = start(score, slide); state.step = at; state.beat = Math.max(0, Math.min(beat, score.slides[state.slide].beats.length - 1)); state.entered = at; },
    draw, measure, fit, find,
    /** Every style the player has written, for checking that a moment looks the same however it was reached. */
    styles: () => sections.map((sec, i) => `${i}: ${['visibility', 'opacity', 'z-index'].map((n) => sec.style.getPropertyValue(n)).join(' ')}|${managed[i].map((e) => [e.style.getPropertyValue('opacity'), e.style.getPropertyValue('transform')]).map(([o, t], k) => (o || t ? `${managed[i][k].getAttribute('data-el') ?? managed[i][k].className}=${o},${t}` : '')).filter(Boolean).join(';')}`).join('\n'),
  };
}
