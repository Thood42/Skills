/**
 * The score engine: a deck's motion as a pure function of (score, state). No DOM, no clock, no chance.
 *
 *   compile(deck)      -> score        data only; needs nothing mounted
 *   start(score, at)   -> state        the first step of a slide
 *   advance(score, state, bits)        one fixed step; `bits` is what is held (NEXT, PREV). Presses are rising edges.
 *   pose(score, state) -> pose         what every animated thing looks like now; the show layer only reads it
 *   digest(score, state) -> number[]   what decides how the run goes on: timing and structure, never look
 *
 * Time is counted in steps of 1/60 s. A deck writes seconds; compile turns them into steps.
 */
export const STEP = 1 / 60, NEXT = 1, PREV = 2;
const SETTLED = -1e7; // "entered long ago": every cue of the beat is at its end
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const round = (v) => Math.round(v * 1e4) / 1e4;

const EASE = {
  linear: (t) => t,
  'out-cubic': (t) => 1 - (1 - t) ** 3,
  'in-out-cubic': (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  'out-back': (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
};

/**
 * A damped spring towards 1, solved exactly from any position and speed: no integration, so any moment can be asked for
 * directly. f is its frequency in Hz, z its damping (1 = no overshoot). Returns [position, speed].
 */
export function spring(x0, v0, f, z, t) {
  const w = 2 * Math.PI * f, y0 = x0 - 1;
  if (t <= 0) return [x0, v0];
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * t), c = Math.cos(wd * t), s = Math.sin(wd * t), b = (v0 + z * w * y0) / wd;
    return [1 + e * (y0 * c + b * s), e * ((b * wd - z * w * y0) * c - (y0 * wd + z * w * b) * s)];
  }
  const e = Math.exp(-w * t), b = v0 + w * y0;
  return [1 + e * (y0 + b * t), e * (b - w * (y0 + b * t))];
}
/** Seconds until a spring started at rest stays within a thousandth of its target. */
const springLength = (f, z) => Math.log(1000) / (Math.min(z, 1) * 2 * Math.PI * f);

const seconds = (s) => s / STEP;
const at = (object, path) => path.split('.').reduce((o, k) => o?.[k], object);

/** Turns a deck into a score. A cue on `tiles.*` becomes one cue per entry, each later by `stagger`. */
export function compile(deck) {
  const slides = (deck.slides ?? []).map((slide, index) => {
    const beats = (slide.beats?.length ? slide.beats : [{ cues: [] }]).map((beat) => {
      const cues = [];
      for (const c of beat.cues ?? []) {
        const star = c.on.endsWith('.*');
        const count = star ? (typeof c.each === 'number' ? c.each : at(slide.content ?? {}, c.each ?? c.on.slice(0, -2))?.length ?? 0) : 1;
        const sp = c.spring ? { f: c.spring.f ?? 2, z: c.spring.z ?? 0.7 } : null;
        const dur = seconds(sp ? springLength(sp.f, sp.z) : c.dur ?? 0.5);
        const from = { o: c.from?.o ?? 1, x: c.from?.x ?? 0, y: c.from?.y ?? 0, s: c.from?.s ?? 1 };
        let n = 0;
        for (let i = 0; i < count; i++) {
          if (c.skip?.includes(i)) continue;
          cues.push({ el: star ? `${c.on.slice(0, -1)}${i}` : c.on, at: seconds((c.at ?? 0) + n++ * (c.stagger ?? 0)), dur, ease: EASE[c.ease] ? c.ease : 'out-cubic', spring: sp, from });
        }
      }
      return { cues, len: cues.reduce((m, c) => Math.max(m, c.at + c.dur), 0), hold: beat.hold ? seconds(beat.hold) : 0 };
    });
    return { index, beats };
  });
  const links = (deck.links ?? []).map((l) => ({ a: { slide: l.a.slide, el: l.a.el }, b: { slide: l.b.slide, el: l.b.el } }));
  const travel = { f: deck.travel?.f ?? 1.6, z: deck.travel?.z ?? 0.82 };
  return { slides, links, travel };
}

export function start(score, slide = 0) {
  return { step: 0, slide: clamp(slide, 0, score.slides.length - 1), beat: 0, entered: 0, back: null, trans: null, held: 0 };
}

/** Where the travel between two slides is now: [position, speed], 0 at the slide left and 1 at the slide reached. */
const travel = (score, state) => (state.trans ? spring(state.trans.x0, state.trans.v0, score.travel.f, score.travel.z, (state.step - state.trans.t0) * STEP) : [1, 0]);

function next(score, s) {
  const slide = score.slides[s.slide];
  if (s.beat < slide.beats.length - 1) { s.back = null; s.beat++; s.entered = s.step; return; }
  if (s.slide >= score.slides.length - 1) return;
  // Leaving forwards. The slide left keeps the pose it has; the travel starts at rest.
  s.trans = { from: s.slide, to: s.slide + 1, x0: 0, v0: 0, t0: s.step, fb: s.beat, ft: Math.min(s.step - s.entered, slide.beats[s.beat].len) };
  s.back = null; s.slide++; s.beat = 0; s.entered = s.step;
}

function prev(score, s) {
  if (s.trans) {
    // In mid-travel: turn round, keeping position and speed, and pick the slide left up where it stood.
    const [x, v] = travel(score, s), t = s.trans, here = score.slides[s.slide].beats[s.beat];
    s.trans = { from: t.to, to: t.from, x0: 1 - x, v0: -v, t0: s.step, fb: s.beat, ft: Math.min(s.step - s.entered, here.len) };
    s.slide = t.from; s.beat = t.fb; s.entered = s.step - t.ft; s.back = null;
    return;
  }
  if (s.beat > 0) {
    // One beat back: its cues run backwards at twice their speed, from wherever they are.
    const len = score.slides[s.slide].beats[s.beat].len, done = Math.min(s.step - s.entered, len);
    s.back = { beat: s.beat, T: done, at: s.step }; s.beat--; s.entered = SETTLED;
    return;
  }
  if (s.slide === 0) return;
  const to = score.slides[s.slide - 1];
  s.trans = { from: s.slide, to: s.slide - 1, x0: 0, v0: 0, t0: s.step, fb: 0, ft: Math.min(s.step - s.entered, score.slides[s.slide].beats[0].len) };
  s.back = null; s.slide--; s.beat = to.beats.length - 1; s.entered = SETTLED;
}

/** One fixed step. Mutates and returns the state. */
export function advance(score, s, bits = 0) {
  const pressed = bits & ~s.held; s.held = bits;
  if (pressed & NEXT) next(score, s); else if (pressed & PREV) prev(score, s);
  s.step++;
  if (s.trans) { const [x, v] = travel(score, s); if (Math.abs(x - 1) < 1e-3 && Math.abs(v) < 1e-2) s.trans = null; }
  if (s.back && s.back.T - 2 * (s.step - s.back.at) <= 0) s.back = null;
  const beat = score.slides[s.slide].beats[s.beat];
  if (beat.hold && !s.trans && s.step - s.entered >= beat.len + beat.hold) next(score, s);
  return s;
}

/** How far a cue is at a time inside its beat: 0 at its start, 1 at its end, and beyond for a spring. */
function progress(c, t) {
  const local = t - c.at;
  if (local <= 0) return 0;
  if (c.spring) return local >= c.dur ? 1 : spring(0, 0, c.spring.f, c.spring.z, local * STEP)[0];
  return local >= c.dur ? 1 : EASE[c.ease](local / c.dur);
}

/** The time inside each beat of one slide, for a cursor on it: beats before it are done, beats after it have not begun. */
function times(slide, beat, t, back) {
  return slide.beats.map((b, i) => (back && i === back.beat ? back.t : i < beat ? Infinity : i === beat ? t : -Infinity));
}

function slidePose(slide, beatTimes, out) {
  slide.beats.forEach((b, i) => {
    const t = beatTimes[i];
    for (const c of b.cues) {
      const p = t === Infinity ? 1 : t === -Infinity ? 0 : progress(c, t), q = 1 - p;
      out.push([slide.index, c.el, clamp(c.from.o + (1 - c.from.o) * p), c.from.x * q, c.from.y * q, c.from.s + (1 - c.from.s) * p]);
    }
  });
}

/**
 * pose = { slides: [{ index, over, opacity, fade }], els: [[slide, el, opacity, x, y, scale]], links: [{ a, b, x }] }
 * `over` is the slide being left: it lies on top and fades. `fade` dims the content of the slide being reached.
 */
export function pose(score, s) {
  const out = { slides: [], els: [], links: [] };
  const back = s.back ? { beat: s.back.beat, t: Math.max(0, s.back.T - 2 * (s.step - s.back.at)) } : null;
  if (s.trans) {
    const [x] = travel(score, s), k = clamp(x), t = s.trans, left = score.slides[t.from];
    out.slides.push({ index: s.slide, over: false, opacity: 1, fade: k }, { index: t.from, over: true, opacity: 1 - k, fade: 1 });
    slidePose(left, times(left, t.fb, t.ft, null), out.els);
    for (const l of score.links) {
      if (l.a.slide === t.from && l.b.slide === t.to) out.links.push({ a: l.a, b: l.b, x });
      else if (l.b.slide === t.from && l.a.slide === t.to) out.links.push({ a: l.b, b: l.a, x });
    }
  } else out.slides.push({ index: s.slide, over: false, opacity: 1, fade: 1 });
  slidePose(score.slides[s.slide], times(score.slides[s.slide], s.beat, s.step - s.entered, back), out.els);
  return out;
}

/** Plain values for the State panel. */
export function describe(score, s) {
  const [x, v] = travel(score, s), beat = score.slides[s.slide].beats[s.beat];
  return {
    slide: s.slide + 1, beat: s.beat, beats: score.slides[s.slide].beats.length, seconds: round(s.step * STEP),
    inBeat: s.entered === SETTLED ? 'at rest' : round(Math.min(s.step - s.entered, beat.len) * STEP), playing: s.entered !== SETTLED && s.step - s.entered < beat.len,
    travel: s.trans ? { from: s.trans.from + 1, to: s.trans.to + 1, x: round(x), speed: round(v) } : null, back: s.back ? s.back.beat : null,
  };
}

/** Timing and structure only. Colours, words and sizes are not in here, so changing them "plays exactly the same". */
export function digest(score, s) {
  const slide = score.slides[s.slide], beat = slide.beats[s.beat], t = s.step - s.entered;
  let sum = 0;
  if (t < beat.len) for (let i = 0; i < beat.cues.length; i++) sum += progress(beat.cues[i], t) * (i + 1);
  else sum = beat.cues.length * (beat.cues.length + 1) / 2;
  const tr = s.trans, [x, v] = tr ? travel(score, s) : [1, 0];
  return [
    s.slide, s.beat, s.entered, slide.beats.length, beat.cues.length, round(sum), s.held,
    s.back ? s.back.beat : -1, s.back ? s.back.T : 0, s.back ? s.back.at : 0,
    tr ? tr.from : -1, tr ? tr.to : -1, tr ? tr.t0 : 0, tr ? tr.fb : 0, tr ? tr.ft : 0, round(x), round(v),
  ];
}

/** The canonical run: every beat held until it has come to rest, plus a pause to read it. [[bits, steps]] */
export function canonical(score, pause = 1) {
  const runs = [];
  score.slides.forEach((slide, i) => slide.beats.forEach((beat, b) => {
    if (i || b) runs.push([NEXT, 1]);
    const moving = b === 0 && i > 0 ? Math.max(beat.len, seconds(springLength(score.travel.f, score.travel.z))) : beat.len;
    runs.push([0, Math.ceil(moving + seconds(pause))]);
  }));
  return runs;
}
