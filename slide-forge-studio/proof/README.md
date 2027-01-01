# Three slides on the tape

A throwaway proof for the Slide Forge Studio redesign, slice 1. It asks one question: can a deck be a client of the game
studio (game-forge 0.17.1) without changing the studio, so that a presentation can be recorded, rewound, scrubbed backwards
and changed while it runs?

The answer so far is yes, with one check left that needs a real graphics card and a person's eyes (see "Not shown yet").

## What is here

| File | What it is |
| --- | --- |
| `src/score.js` | The score engine, about 190 lines. Pure: no DOM, no clock, no chance. Beats, cues, a staggered list, exact springs, travel between slides, a digest |
| `src/player.js` | The show layer. Mounts the slides with slide-forge's own engine, unchanged, then writes each pose onto them |
| `src/main.js` | The deck's page. Steps itself when alone; the studio steps it otherwise |
| `deck/deck.js` | Three slides: 100 tiles that arrive one by one, one tile that grows into a card on the next slide, a list revealed press by press |
| `tools/studio.bridge.js`, `tools/studio.config.mjs` | What ties the deck to the studio. Nothing inside `tools/studio/` is changed |
| `tools/page.mjs` | Builds the page from `../../slide-forge/src/*` as they are, without the editor |
| `tools/build.mjs` | One HTML file that presents without the studio (`dist/index.html`, 200 KB) |
| `tools/measure.mjs` | The measurements below, taken in Chrome around the running studio |
| `test/score.test.mjs` | Eight tests of the engine alone, run by Node |

## Run it

The studio is not in this repository. Put it in from the game-forge skill or the studio's own repository:

    npm install
    node <game-forge or game-studio folder>/studio.mjs add .      keeps the bridge and the config that are here
    npm run studio                                                opens the studio
    npm test                                                      the engine's tests
    npm run measure                                               the numbers, while the studio runs (needs Playwright)
    node tools/build.mjs                                          dist/index.html, then open it and press the arrow keys

In the studio: press Play and use the arrow keys, or let Claude lay the whole talk on the tape:

    npm run -s studio:do -- press none:245 next:1 none:170 next:1 none:90 next:1 none:90 next:1 none:90 next:1 none:90 next:1 none:120

Then drag the tape backwards through the tiles and through the morph, and try the sliders under Tuning.

## What it showed

Measured on 2027-01-01 in headless Chrome on a cloud machine without a graphics card (SwiftShader). Full output in
`measured-2027-01-01.json`.

| Question | Result |
| --- | --- |
| Does the contract fit? | Yes. The bridge gives `start`, `step`, `sample`/`apply`, `state`, `digest`, `settle`, `keep`/`restore`, `scene`, `pick`, `mark`, `details` and `shot`. The studio's files are untouched |
| Residue after scrubbing? | None. At 18 moments the styles the player wrote are the same, value for value, whether the moment was reached fresh from step 0 or after jumping about and stepping backwards onto it. Pictures of 6 moments in mid-motion differ by at most 2 colour levels of 255, which two fresh visits to one moment also do |
| Cost of one backward step through the 100-tile stagger | Rebuild from step 0, replay, pose: 1.3 ms on average, 6.5 ms at worst. Pose, style and layout alone: 1.1 ms on average, 2.5 ms at worst |
| Cost of one backward step through the morph | 3.0 ms on average, 10.7 ms at worst. Pose, style and layout alone: 1.5 ms on average, 4.3 ms at worst |
| Retime a cue, Apply | "Code swapped at 0:15.01 in 9 ms: plays differently from 0:00.36". The first tile starts at 0.35 s, so that is the first step at which the stagger differs |
| Change words and the theme name, Apply | "Code swapped at 0:15.01 in 8 ms: plays exactly the same" |
| Change the travel spring, Apply | "plays differently from 0:04.08", the step of the first press that leaves slide one |
| Rewind of a 108,000-step rehearsal (30 minutes, 120 presses back and forth) | Stepping back one step at the very end, which replays 107,999 steps: 120 to 290 ms. Writing the tape: 300 ms. The engine with its digest alone in Node: 16 ms |
| Hot swap of the deck | Works in 8 to 10 ms, but for `deck/deck.js`, not `deck.json` (see below) |

Neither stop condition of the plan was met: scrubbing backwards left nothing behind with the first way of writing poses
(plain inline styles, cached), and the rewind is well under a second. The second way of writing poses (paused Web
Animations) was therefore not built.

## What was learned that the plan did not say

1. **Presses are better as held bits than as `link.act`.** NEXT and PREV are two bits on the tape and the engine acts on
   their rising edges. `press next:1 none:90` then works as it is, a tap shorter than a step is latched, and a held jog
   key later needs nothing new. `link.act` wrappers are skipped while the studio feeds a run, so verbs would not have worked.
2. **The deck cannot be `deck.json` for a hot swap.** `tools/studio/serve.mjs` takes up changed code only in `.js`, `.mjs`
   and `.html` files. A deck that is a `.js` file putting itself on `globalThis.DECK`, named in `rules`, swaps under the run.
   For a JSON deck the studio would need a small change, or the deck a generated `.js` twin.
3. **slide-forge's "motion off" fights a player.** `engine.css` pins every role element with
   `opacity:1 !important; transform:none !important`. The player writes its poses as important inline styles to win. It
   works, but the real player should get a render mode of its own in the vendored engine.
4. **Count-up numbers stay at 0.** They run on the browser's clock when a slide becomes `.active`, which the player never
   sets. They have to become cues. The proof uses `value` in their place.
5. **A picture of a DOM slide needs its own way.** `shot` draws the slide through an SVG `foreignObject`. It works for
   `studio:do shot` and for notes, but fonts loaded from elsewhere are not in the picture.
6. **A box morph stretches what is inside it.** Mid-flight the card's text is scaled unevenly. That is the `box` mode doing
   what it says; `glyphs` and `cross` are slice 2.
7. **The digest should not hold a beat's length.** With it, every retime read "plays differently from 0:00.00". Without
   it the report names the first step at which something really moves differently.

## Not shown yet

- **Smoothness.** This machine has no graphics card, so frame times here mean nothing: 14 of 329 frames took over 20 ms
  while playing, on a software rasteriser. The pose, style and layout work is 1 to 4 ms a frame, which leaves room in a
  16.7 ms frame, but painting was not measured. Someone has to drag the tape backwards on a real computer and look.
- Fonts. The page leaves out slide-forge's Google Fonts links, so it shows fallback fonts.
- Firefox and Safari. Only Chrome was used.
- Everything past slice 1: glyph and cross morphs, the GPU stage, the compile from roles and the motion dial, the
  beat-marker lane on the tape.
