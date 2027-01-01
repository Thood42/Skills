// The deck's page. With the studio around it, the studio's bridge steps it; alone, it steps itself from the screen's clock.
import '../deck/deck.js';
import { createPlayer } from './player.js';
import { STEP } from './score.js';

const P = (window.PLAYER = createPlayer(document.getElementById('deck')));
P.load(globalThis.DECK);

let last = 0, acc = 0;
function frame(now) {
  if (!P.driven) {
    acc += Math.min((last ? now - last : 0) / 1000, 0.1); last = now;
    while (acc >= STEP) { acc -= STEP; P.step(P.sample()); }
  }
  P.draw();
  requestAnimationFrame(frame);
}
// The bridge, if there is one, is part of the same file and has said so by now.
setTimeout(() => requestAnimationFrame(frame), 0);
