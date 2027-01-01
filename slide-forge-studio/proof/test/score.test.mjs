import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, start, advance, pose, digest, canonical, spring, NEXT, PREV } from '../src/score.js';
import '../deck/deck.js';

const score = compile(globalThis.DECK);
const play = (runs, s = start(score)) => { const prints = []; for (const [bits, steps] of runs) for (let i = 0; i < steps; i++) { advance(score, s, bits); prints.push(JSON.stringify(digest(score, s))); } return { s, prints }; };

test('compile needs no DOM and expands a stagger', () => {
  assert.equal(score.slides.length, 3);
  assert.equal(score.slides[0].beats[0].cues.length, 102);
  assert.equal(score.slides[1].beats[0].cues.length, 3); // stats.* skipping the one that morphs
  assert.equal(score.slides[2].beats.length, 5);
});

test('the spring is exact: asking for a moment directly equals getting there in two hops', () => {
  const [x1, v1] = spring(0, 0, 1.6, 0.82, 0.2), [x2, v2] = spring(x1, v1, 1.6, 0.82, 0.3), [x, v] = spring(0, 0, 1.6, 0.82, 0.5);
  assert.ok(Math.abs(x - x2) < 1e-9 && Math.abs(v - v2) < 1e-9);
  const [xc, vc] = spring(0.2, -1, 2, 1, 0.1), [xd, vd] = spring(xc, vc, 2, 1, 0.15), [xe, ve] = spring(0.2, -1, 2, 1, 0.25);
  assert.ok(Math.abs(xe - xd) < 1e-9 && Math.abs(ve - vd) < 1e-9);
});

test('the same presses give the same run', () => {
  const runs = [[0, 40], [NEXT, 1], [0, 25], [PREV, 1], [0, 10], [NEXT, 1], [0, 200], [NEXT, 2], [0, 30], [NEXT, 1], [0, 5], [PREV, 1], [0, 90]];
  assert.deepEqual(play(runs).prints, play(runs).prints);
});

test('a pose is a function of the state alone: rebuilt from step 0 it equals the one reached by playing', () => {
  const runs = canonical(score), whole = play(runs), total = runs.reduce((n, [, k]) => n + k, 0);
  for (const stop of [1, 37, 150, 241, 400, total - 1]) {
    let left = stop; const s = start(score);
    outer: for (const [bits, steps] of runs) for (let i = 0; i < steps; i++) { if (!left--) break outer; advance(score, s, bits); }
    assert.equal(JSON.stringify(digest(score, s)), whole.prints[stop - 1]);
  }
  assert.equal(whole.s.slide, 2); assert.equal(whole.s.beat, 4);
});

test('turning round in mid-travel keeps position and speed', () => {
  const s = start(score); for (let i = 0; i < 200; i++) advance(score, s, 0);
  advance(score, s, NEXT); for (let i = 0; i < 12; i++) advance(score, s, 0);
  const before = pose(score, s).links[0].x;
  advance(score, s, PREV);
  const after = pose(score, s);
  assert.equal(s.slide, 0);
  assert.ok(Math.abs((1 - after.links[0].x) - before) < 0.08, 'no jump'); // one step of travel apart
  for (let i = 0; i < 400; i++) advance(score, s, 0);
  assert.equal(s.trans, null);
});

test('one beat back runs its cue in reverse and ends hidden', () => {
  const s = start(score, 2); advance(score, s, NEXT); for (let i = 0; i < 60; i++) advance(score, s, 0);
  const shown = pose(score, s).els.find((e) => e[1] === 'items.0'); assert.equal(shown[2], 1);
  advance(score, s, PREV); for (let i = 0; i < 6; i++) advance(score, s, 0);
  const mid = pose(score, s).els.find((e) => e[1] === 'items.0'); assert.ok(mid[2] > 0 && mid[2] < 1);
  for (let i = 0; i < 30; i++) advance(score, s, 0);
  assert.equal(pose(score, s).els.find((e) => e[1] === 'items.0')[2], 0); assert.equal(s.back, null);
});

test('a retime changes the digest, a recolour does not', () => {
  const runs = canonical(score), base = play(runs).prints;
  const deck = structuredClone(globalThis.DECK); deck.slides[0].beats[0].cues[2].stagger = 0.03;
  const retimed = compile(deck), a = start(retimed), changed = [];
  for (const [bits, steps] of runs) for (let i = 0; i < steps; i++) { advance(retimed, a, bits); changed.push(JSON.stringify(digest(retimed, a))); }
  assert.ok(changed.findIndex((p, i) => p !== base[i]) >= 0);
  const recolour = structuredClone(globalThis.DECK); recolour.theme = 'paper'; recolour.slides[1].content.title = 'Other words';
  const same = compile(recolour), b = start(same), kept = [];
  for (const [bits, steps] of runs) for (let i = 0; i < steps; i++) { advance(same, b, bits); kept.push(JSON.stringify(digest(same, b))); }
  assert.deepEqual(kept, base);
});

test('108,000 steps replay fast in the engine alone', () => {
  const s = start(score), t = performance.now(); let press = 0;
  for (let i = 0; i < 108000; i++) { advance(score, s, i % 900 === 0 ? (press++ % 7 === 6 ? PREV : NEXT) : 0); digest(score, s); }
  const ms = performance.now() - t; console.log(`engine + digest, 108,000 steps: ${ms.toFixed(0)} ms`);
  assert.ok(ms < 1000);
});
