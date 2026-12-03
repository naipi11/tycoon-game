// Lantern Market Tycoon — screenshot scenes behind ?shot=title|build|play|profit.
// Each scene drives the real game forward from a fresh world with a fixed
// seed, so the frame is what a short game really looks like and the same
// seed always gives the same frame. No scene is faked or composited.

import { SCREEN_OVER, SCREEN_PLAY, SCREEN_PROFIT, SCREEN_TITLE, buildOn, hireStaff, resetWorld, startDay, startGame, step } from './world.js';

const STEP = 1 / 30;

function buildStarterStreet(world) {
  world.money = 3000;
  buildOn(world, 0, 'snack');
  buildOn(world, 1, 'tea');
  buildOn(world, 2, 'toy');
  buildOn(world, 3, 'cinema');
}

function runSim(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) step(world, STEP);
}

/**
 * Set `world` to the named scene and return the screen to show.
 * Unknown names stage the title.
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'build') {
    startGame(world);
    world.money = 2000;
    buildOn(world, 0, 'snack');
    buildOn(world, 1, 'tea');
    buildOn(world, 2, 'toy');
    world.selectedPlot = 3;
    world.selectedBuild = 'cinema';
    runSim(world, 1.5);
    return SCREEN_PLAY;
  }
  if (name === 'play') {
    startGame(world);
    buildStarterStreet(world);
    hireStaff(world, 0);
    hireStaff(world, 3);
    world.selectedPlot = -1;
    startDay(world);
    runSim(world, 21);
    return SCREEN_PLAY;
  }
  if (name === 'profit') {
    startGame(world);
    buildStarterStreet(world);
    hireStaff(world, 1);
    startDay(world);
    // Run the whole day until the ledger settles (or a generous cap).
    for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
    return SCREEN_PROFIT;
  }
  if (name === 'over') {
    // A lost run, for checking the game-over screen: broke on day 1.
    startGame(world);
    buildStarterStreet(world);
    world.money = -1500;
    startDay(world);
    for (let i = 0; i < 9000 && world.phase !== 'over'; i += 1) step(world, STEP);
    return SCREEN_OVER;
  }
  // Title: a fresh street behind the title card.
  world.screen = SCREEN_TITLE;
  runSim(world, 2);
  return SCREEN_TITLE;
}
