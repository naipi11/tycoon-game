// Lantern Market Tycoon — entry point: canvas setup, the frame loop, and the
// ?shot= staging hook the screenshots are taken through. The live game runs
// on requestAnimationFrame; a shot stages a fixed scene and renders once.

import { VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { attachInput } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, step } from './world.js';
import { drainSfx, setMuted } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : (Date.now() % 2147483647);
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;
const ctx = canvas.getContext('2d');

const world = createWorld(seed);
window.__world = world;
window.__ready = false;

if (shot) {
  // Screenshot mode: stage the scene deterministically, draw once, stop.
  setMuted(true);
  world.muted = true;
  stageShot(shot, world);
  // ?ledger=1 opens the ledger over the staged scene (the audit view).
  if (params.get('ledger')) world.showLedger = true;
  render(ctx, world);
  window.__ready = true;
  document.title = `Lantern Market Tycoon — shot ${shot}`;
} else {
  attachInput(canvas, world);
  let last = performance.now();
  function frame(now) {
    const raw = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    step(world, raw * world.speed);
    drainSfx(world);
    render(ctx, world);
    window.__ready = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
