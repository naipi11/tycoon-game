// Lantern Market Tycoon — input: mouse clicks and keyboard, translated into
// world actions through the renderer's hit test. Coordinates are converted
// from the page into the 1280x720 logical space.

import { BUILD_ORDER } from './config.js';
import { hitTest } from './render.js';
import {
  PHASE_BUILD, SCREEN_OVER, SCREEN_PROFIT, SCREEN_TITLE,
  buildOn, demolishPlot, endDay, hireStaff, nextDay, restart, startDay,
  startGame, upgradePlot,
} from './world.js';
import { playSfx } from './audio.js';

function toLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

function fail(world, result) {
  if (result && !result.ok) {
    world.message = result.why || 'Cannot do that now';
    world.messageTime = 2.5;
    playSfx('bad');
  }
}

export function attachInput(canvas, world) {
  canvas.addEventListener('click', (event) => {
    const { x, y } = toLogical(canvas, event.clientX, event.clientY);
    handleClick(world, x, y);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    handleKey(world, event);
  });
}

export function handleClick(world, x, y) {
  const hit = hitTest(world, x, y);
  if (hit.kind === 'swallow') return; // panel background: no action, keep selection
  if (hit.kind === 'none') {
    if (world.screen !== SCREEN_TITLE) world.selectedPlot = -1;
    return;
  }
  playSfx('click');
  if (hit.kind === 'start') {
    startGame(world);
    return;
  }
  if (hit.kind === 'closePanels') {
    world.showLedger = false;
    world.showStaff = false;
    return;
  }
  if (hit.kind === 'nextDay') {
    nextDay(world);
    return;
  }
  if (hit.kind === 'restart') {
    restart(world);
    return;
  }
  if (hit.kind === 'speed') {
    world.speed = world.speed === 1 ? 2 : world.speed === 2 ? 4 : 1;
    return;
  }
  if (hit.kind === 'mute') {
    world.muted = !world.muted;
    return;
  }
  if (hit.kind === 'help') {
    world.message = 'Build shops, open the market, settle each day. Goal: $5,000 by Day 30.';
    world.messageTime = 5;
    return;
  }
  if (hit.kind === 'pickBuild') {
    world.selectedBuild = hit.build;
    if (world.selectedPlot >= 0 && !world.plots[world.selectedPlot].building) {
      fail(world, buildOn(world, world.selectedPlot, hit.build));
    }
    return;
  }
  if (hit.kind === 'buildSelected') {
    fail(world, buildOn(world, world.selectedPlot, world.selectedBuild));
    return;
  }
  if (hit.kind === 'upgrade') {
    fail(world, upgradePlot(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'hire') {
    fail(world, hireStaff(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'demolish') {
    fail(world, demolishPlot(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'deselect') {
    world.selectedPlot = -1;
    return;
  }
  if (hit.kind === 'openDay') {
    fail(world, startDay(world));
    return;
  }
  if (hit.kind === 'ledger') {
    world.showLedger = !world.showLedger;
    world.showStaff = false;
    return;
  }
  if (hit.kind === 'staff') {
    world.showStaff = !world.showStaff;
    world.showLedger = false;
    return;
  }
  if (hit.kind === 'plot') {
    world.selectedPlot = hit.plot;
    world.showLedger = false;
    world.showStaff = false;
  }
}

export function handleKey(world, event) {
  const key = event.key;
  if (world.screen === SCREEN_TITLE) {
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      startGame(world);
    }
    return;
  }
  if (world.screen === SCREEN_OVER) {
    if (key === 'r' || key === 'R' || key === 'Enter') restart(world);
    return;
  }
  if (world.screen === SCREEN_PROFIT) {
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      nextDay(world);
    }
    return;
  }
  if (key === 'Escape') {
    world.selectedPlot = -1;
    world.showLedger = false;
    world.showStaff = false;
    return;
  }
  if (world.showLedger || world.showStaff) {
    if (key === 'l' || key === 'L') world.showLedger = false;
    if (key === 's' || key === 'S') world.showStaff = false;
    return;
  }
  if (key >= '1' && key <= '5') {
    const build = BUILD_ORDER[Number(key) - 1];
    world.selectedBuild = build;
    if (world.selectedPlot >= 0 && !world.plots[world.selectedPlot].building) {
      fail(world, buildOn(world, world.selectedPlot, build));
    }
    return;
  }
  if (key === 'Enter' && world.selectedPlot >= 0 && !world.plots[world.selectedPlot].building) {
    fail(world, buildOn(world, world.selectedPlot, world.selectedBuild));
    return;
  }
  if ((key === 'u' || key === 'U') && world.selectedPlot >= 0) {
    fail(world, upgradePlot(world, world.selectedPlot));
    return;
  }
  if ((key === 'h' || key === 'H') && world.selectedPlot >= 0) {
    fail(world, hireStaff(world, world.selectedPlot));
    return;
  }
  if (key === ' ') {
    event.preventDefault();
    if (world.phase === PHASE_BUILD) fail(world, startDay(world));
    return;
  }
  if (key === 'l' || key === 'L') {
    world.showLedger = true;
    return;
  }
  if (key === 's' || key === 'S') {
    world.showStaff = true;
    return;
  }
  if (key === 'm' || key === 'M') {
    world.muted = !world.muted;
    return;
  }
  if (key === '+' || key === '=') {
    world.speed = world.speed === 1 ? 2 : 4;
    return;
  }
  if (key === '-') {
    world.speed = world.speed === 4 ? 2 : 1;
  }
}
