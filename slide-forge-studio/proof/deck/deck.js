// The deck: slide-forge content, plus beats, cues and links. It puts itself on one global so the studio can swap it
// under a running rehearsal. Numbers are seconds, pixels of the 1280 x 720 slide, and Hz for springs.
const tiles = Array.from({ length: 100 }, (_, i) => `<div class="tile${i === 41 ? ' hot' : ''}" data-el="tiles.${i}">${i + 1}</div>`).join('');

globalThis.DECK = {
  meta: { title: 'Three slides on the tape', seed: 7 },
  theme: 'midnight-neon',
  defaults: { motion: 'off', ambient: 'none' },
  travel: { f: 1.6, z: 0.82 },
  links: [
    { a: { slide: 0, el: 'tiles.41' }, b: { slide: 1, el: 'stats.0' } },
  ],
  slides: [
    {
      layout: 'raw',
      content: { html: `<div class="kicker" data-el="kicker">Proof, slide one</div><h1 class="title" data-el="title">A hundred things, one at a time</h1><div class="tiles" data-el="tiles">${tiles}</div>` },
      beats: [
        { cues: [
          { on: 'kicker', from: { o: 0, y: 14 }, dur: 0.4 },
          { on: 'title', from: { o: 0, y: 26 }, at: 0.1, dur: 0.6 },
          { on: 'tiles.*', each: 100, from: { o: 0, y: 34, s: 0.6 }, at: 0.35, stagger: 0.02, spring: { f: 2.4, z: 0.62 } },
        ] },
      ],
    },
    {
      layout: 'stat-grid',
      content: {
        kicker: 'Proof, slide two', title: 'One of them grows',
        stats: [
          { value: '42', unit: '', label: 'the tile that travelled here' },
          { value: '100', unit: '', label: 'tiles on the slide before' },
          { value: '60', unit: ' /s', label: 'fixed steps on the tape' },
          { value: '0', unit: '', label: 'browser clocks in the score' },
        ],
      },
      beats: [
        { cues: [
          { on: 'stats.*', each: 'stats', skip: [0], from: { o: 0, y: 30 }, at: 0.25, stagger: 0.09, dur: 0.55 },
        ] },
      ],
    },
    {
      layout: 'agenda',
      content: {
        kicker: 'Proof, slide three', title: 'What this has to show',
        items: [
          { title: 'Scrub backwards through a stagger', desc: 'No residue, at any step' },
          { title: 'Morph a box across two slides', desc: 'Turn round in mid-flight' },
          { title: 'Retime a cue and be told when it differs', desc: 'Recolour and be told it plays the same' },
          { title: 'Rewind half an hour in under a second', desc: '108,000 steps from step 0' },
        ],
      },
      beats: [
        { cues: [] },
        { cues: [{ on: 'items.0', from: { o: 0, x: -40 }, dur: 0.45 }] },
        { cues: [{ on: 'items.1', from: { o: 0, x: -40 }, dur: 0.45 }] },
        { cues: [{ on: 'items.2', from: { o: 0, x: -40 }, dur: 0.45 }] },
        { cues: [{ on: 'items.3', from: { o: 0, x: -40 }, spring: { f: 2.2, z: 0.55 } }] },
      ],
    },
  ],
};
