// How the studio finds, builds and tunes this deck. The deck itself knows nothing of it.
import { css, page } from './page.mjs';

export default {
  title: 'Three slides on the tape',
  port: 5180,
  files: ['src', 'deck'],
  assets: 'deck/assets',
  entry: 'src/main.js',
  loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.svg': 'text' },
  css,
  deploy: { build: 'node tools/build.mjs', out: 'dist' },
  /** The deck puts itself on globalThis.DECK, so it can be swapped under a running rehearsal. */
  rules: ['deck/deck.js'],
  pageIsText: true,
  page: (root) => page(root, '<script src="/game.js"></script>'),
  ui: {
    view: '1280x720',
    assetList: null,
    areas: [['The deck', 'deck/'], ['The player', 'src/']],
    sources: {},
    usedAssets: [],
    tuning: [
      { group: 'Slide 1', label: 'Tile stagger', file: 'deck/deck.js', find: "(on: 'tiles\\.\\*'.*stagger: )(-?[\\d.]+)", min: 0, max: 0.1, step: 0.005, unit: ' s' },
      { group: 'Slide 1', label: 'Title length', file: 'deck/deck.js', find: "(on: 'title'.*dur: )(-?[\\d.]+)", min: 0.1, max: 2, step: 0.05, unit: ' s' },
      { group: 'Between slides', label: 'Travel speed', file: 'deck/deck.js', find: '(travel: \\{ f: )(-?[\\d.]+)', min: 0.5, max: 4, step: 0.1, unit: ' Hz' },
      { group: 'Between slides', label: 'Travel damping', file: 'deck/deck.js', find: '(travel: \\{ f: [\\d.]+, z: )(-?[\\d.]+)', min: 0.3, max: 1, step: 0.02, unit: '' },
    ],
  },
};
