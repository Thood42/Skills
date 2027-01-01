// Teaches the studio to start, step, rewind and read this deck. Only the studio loads this file.
// The presenter's presses are the only input: two held bits, NEXT and PREV, whose rising edges move the cursor.
import { connect } from './studio/link.js';

const P = window.PLAYER;
P.driven = true; // the studio decides when a step happens
const bindings = { next: ['ArrowRight', 'Space', 'PageDown'], prev: ['ArrowLeft', 'PageUp'] };
const parts = () => [
  { id: 'deck', title: 'Whole deck', about: 'From the first slide' },
  ...P.score.slides.map((s, i) => ({ id: `slide-${i + 1}`, title: `Slide ${i + 1}`, about: `${P.deck.slides[i].layout}, ${s.beats.length} beat${s.beats.length > 1 ? 's' : ''}`, group: 'Slides' })),
];
let applied = 0, marked = null;

const ids = () => P.sections.flatMap((sec, i) => [...sec.querySelectorAll('[data-el]')].map((el) => ({ el, slide: i, key: el.getAttribute('data-el') })));
const byId = (id) => { const [slide, key] = String(id).split('/'); return P.find(Number(slide), key); };
const about = (el, slide, key) => {
  const r = el.getBoundingClientRect(), cues = P.score.slides[slide].beats.flatMap((b, i) => b.cues.filter((c) => c.el === key).map((c) => `beat ${i}, at ${(c.at / 60).toFixed(2)} s for ${(c.dur / 60).toFixed(2)} s`));
  const link = P.score.links.find((l) => (l.a.slide === slide && l.a.el === key) || (l.b.slide === slide && l.b.el === key));
  return { id: `${slide}/${key}`, name: key, at: [r.left + r.width / 2, r.top + r.height / 2], facts: [['Slide', String(slide + 1)], ['Cues', cues.join('; ') || 'none'], ['Travels', link ? `slide ${link.a.slide + 1} ${link.a.el} to slide ${link.b.slide + 1} ${link.b.el}` : 'no']] };
};

const bridge = {
  get parts() { return parts(); }, bindings, verbs: {},
  start(id) { const m = /^slide-(\d+)$/.exec(id ?? ''); P.start(m ? Number(m[1]) - 1 : 0); applied = 0; },
  async settle() { await document.fonts?.ready; P.draw(); },
  sample: () => P.sample(),
  apply(bits) { applied = bits; },
  step() { P.step(applied); },
  state: () => P.describe(),
  digest: () => P.digest(),
  set(path, value) { if (path === 'slide') P.jump(Number(value) - 1); else if (path === 'beat') P.jump(P.state.slide, Number(value)); else return false; },
  keep: () => globalThis.DECK,
  restore(deck) { globalThis.DECK = deck; P.load(deck); },
  scene: () => ids().filter(({ key }) => !/\.(num|label|text|body|title|desc)$/.test(key)).map(({ slide, key }) => ({ id: `${slide}/${key}`, name: key, about: `Slide ${slide + 1}`, group: `Slide ${slide + 1}` })),
  mark(id) { this.unmark(); const el = byId(id); if (!el) return null; marked = el; el.classList.add('studio-mark'); const [slide, key] = String(id).split('/'); return about(el, Number(slide), key); },
  unmark() { marked?.classList.remove('studio-mark'); marked = null; },
  pick(x, y) {
    const hit = document.elementFromPoint(x * innerWidth, y * innerHeight)?.closest('[data-el]'), sec = hit?.closest('.slide');
    return hit && sec ? about(hit, P.sections.indexOf(sec), hit.getAttribute('data-el')) : null;
  },
  details(id) { const el = byId(id), [slide, key] = String(id).split('/'); return el ? about(el, Number(slide), key) : null; },
  /** A picture of the slide as it stands. The page's own styles go along; fonts from elsewhere do not. */
  async shot(width) {
    P.draw();
    // The page's styles speak of html and body; in the picture a box stands in for both.
    const styles = [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n').replace(/(^|[\s,}])(?:html\s*,\s*)?body(?=[\s.{,])/g, '$1.shot-body').replaceAll('<', '&lt;'), k = Math.min(1, width / 1280);
    const clone = document.getElementById('deck').cloneNode(true); clone.style.transform = 'none';
    for (const e of clone.querySelectorAll('.doc-panel')) e.remove();
    const html = `<div xmlns="http://www.w3.org/1999/xhtml" class="shot-body hide-docs" style="width:1280px;height:720px;display:block"><style>${styles}</style>${new XMLSerializer().serializeToString(clone)}</div>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><foreignObject width="1280" height="720">${html}</foreignObject></svg>`;
    const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    try { await img.decode(); } catch { return null; }
    const out = document.createElement('canvas'); out.width = 1280 * k; out.height = 720 * k;
    out.getContext('2d').drawImage(img, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.85);
  },
  sound: { wake() {}, quiet() {}, level: () => 0, on: () => false },
};

const link = connect((l) => {
  // A changed deck slides under the same run: the new one replaces the global, and the link replays the tape on it.
  l.evaluate = (code) => { (0, eval)(code); P.load(globalThis.DECK); };
  return bridge;
});

link.begin().then(() => {
  window.STUDIO_LIVE.on = async (m) => {
    if (m.type === 'style') await link.changedAsset(() => { document.getElementById('studio-css').textContent = m.css; P.measure(); P.draw(); });
    else if (m.type === 'rules') link.swap(() => link.evaluate(m.code));
    else if (m.type === 'error') link.buildError(m);
    else location.reload(); // the studio brings the run back to the same moment
  };
});
