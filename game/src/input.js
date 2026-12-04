// Lantern Market Tycoon — input: mouse clicks and keyboard, translated into
// world actions through the renderer's hit test. Coordinates are converted
// from the page into the 1280x720 logical space.

import { BUILD_ORDER } from './config.js';
import { hitTest } from './render.js';
import {
  PHASE_BUILD, SCREEN_OVER, SCREEN_PROFIT, SCREEN_TITLE,
  adjustOrder, bookCinema, buildOn, buildOnCredit, buyAllotment, buyBulkPack, buyContract, buyStock, cyclePrice,
  demolishPlot, endDay, hireForQueue, hireStaff, nextDay, pinUpgrade, placeOrder, releasePinAndBook, restart, startDay, startGame,
  upgradePlot,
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
  // Tomorrow's order: adjust a shop's packs, or place the whole order.
  if (hit.kind === 'orderMinus') {
    adjustOrder(world, hit.type, -1);
    return;
  }
  if (hit.kind === 'orderPlus') {
    adjustOrder(world, hit.type, 1);
    return;
  }
  if (hit.kind === 'placeOrder') {
    fail(world, placeOrder(world));
    return;
  }
  // The queue diagnosis: hire a clerk at the worst queue shop.
  if (hit.kind === 'hireQueue') {
    fail(world, hireForQueue(world));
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
    world.message = 'Build for cash or on credit (40% down), set prices (P), order stock (B), a 3-day deal (C), a bulk pack on a toy craze (G), or the weekly toy allotment (A). Pin an upgrade to protect its cash (V); book the cinema before a tour bus opens (R). Goal: $5,000 by Day 30.';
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
  if (hit.kind === 'credit') {
    fail(world, buildOnCredit(world, world.selectedPlot, world.selectedBuild));
    return;
  }
  if (hit.kind === 'upgrade') {
    fail(world, upgradePlot(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'price') {
    fail(world, cyclePrice(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'contract') {
    fail(world, buyContract(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'buyStock') {
    fail(world, buyStock(world, world.selectedPlot));
    return;
  }
  if (hit.kind === 'bulk') {
    fail(world, buyBulkPack(world));
    return;
  }
  if (hit.kind === 'book') {
    fail(world, bookCinema(world));
    return;
  }
  // The decision card's two options: the top line buys the pinned
  // upgrade now, the bottom line releases the pin and books the bus
  // in one action. Both are labelled with what they leave behind.
  if (hit.kind === 'cardUpgrade') {
    if (!world.pinned) return;
    fail(world, upgradePlot(world, world.pinned.plot));
    return;
  }
  if (hit.kind === 'cardBook') {
    fail(world, releasePinAndBook(world));
    return;
  }
  if (hit.kind === 'allotment') {
    fail(world, buyAllotment(world));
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
  if ((key === 'p' || key === 'P') && world.selectedPlot >= 0) {
    fail(world, cyclePrice(world, world.selectedPlot));
    return;
  }
  if ((key === 'b' || key === 'B') && world.selectedPlot >= 0) {
    fail(world, buyStock(world, world.selectedPlot));
    return;
  }
  if ((key === 'c' || key === 'C') && world.selectedPlot >= 0) {
    fail(world, buyContract(world, world.selectedPlot));
    return;
  }
  if (key === 'g' || key === 'G') {
    fail(world, buyBulkPack(world));
    return;
  }
  if (key === 'a' || key === 'A') {
    fail(world, buyAllotment(world));
    return;
  }
  if ((key === 'v' || key === 'V') && world.selectedPlot >= 0) {
    fail(world, pinUpgrade(world, world.selectedPlot));
    return;
  }
  if (key === 'r' || key === 'R') {
    fail(world, bookCinema(world));
    return;
  }
  // The upgrade plan is the player's, not the demo's: T cycles the
  // cash buffer kept on hand before an upgrade ($600 / $300 / $0).
  // The banner's next-investment day is computed against this buffer,
  // so changing it changes the plan the offer shows.
  if (key === 't' || key === 'T') {
    world.upgradeBuffer = world.upgradeBuffer >= 600 ? 300 : world.upgradeBuffer >= 300 ? 0 : 600;
    world.message = world.upgradeBuffer > 0 ? `Upgrade buffer: keep $${world.upgradeBuffer} on hand before upgrading` : 'Upgrade buffer: $0 — upgrade whenever you hold the cost';
    world.messageTime = 3;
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
