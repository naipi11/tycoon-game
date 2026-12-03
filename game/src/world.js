// Lantern Market Tycoon — the world: money, plots, customers, staff, days.
// Pure simulation: no DOM, no canvas, no clock. The renderer draws this
// state; the input layer calls its actions. Deterministic under one seed.

import {
  BUILDINGS, BUILD_ORDER, CUSTOMER_COATS, CUSTOMER_NAMES, DAILY_WAGE,
  DAY_LENGTH, EVENTS, GOAL_MONEY, HIRE_FEE, LAST_DAY, MAX_LEVEL,
  MAX_STAFF_PER_BUILDING, PLOTS, PLOT_COUNT, SIDEWALK_Y, STAFF_NAMES,
  START_MONEY, WEATHERS, WEATHER_KEYS, appealAt, capacityAt, priceAt,
  upgradeCost, VIEW_WIDTH,
} from './config.js';
import { intRange, makeRng, pick, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PROFIT = 'profit';
export const SCREEN_OVER = 'over';

export const PHASE_BUILD = 'build'; // between days: build, hire, upgrade
export const PHASE_DAY = 'day'; // the street is open, customers walk in
export const PHASE_PROFIT = 'profit'; // day settled, ledger shown
export const PHASE_OVER = 'over'; // won or bankrupt

const WALK_SPEED = 95; // px per second along the sidewalk
const QUEUE_SPACING = 26;
const PATIENCE = 14; // seconds a customer waits before storming off

let customerId = 0;
let staffId = 0;

export function createWorld(seed) {
  const rng = makeRng(seed || 1);
  const world = {
    rng,
    seed: seed || 1,
    screen: SCREEN_TITLE,
    phase: PHASE_BUILD,
    money: START_MONEY,
    day: 1,
    goal: GOAL_MONEY,
    lastDay: LAST_DAY,
    dayTime: 0, // seconds into the current trading day
    dayLength: DAY_LENGTH,
    speed: 1,
    weather: 'cloudy',
    event: EVENTS[0],
    plots: [],
    customers: [],
    coins: [],
    staff: [],
    ledger: [], // one row per settled day
    today: freshToday(),
    selectedPlot: -1,
    selectedBuild: 'snack',
    showLedger: false,
    showStaff: false,
    message: '',
    messageTime: 0,
    animTime: 0,
    spawned: 0,
    toSpawn: 0,
    spawnTimer: 0,
    reputation: 0, // happy minus angry customers, nudges footfall
    won: false,
    lost: false,
    endReason: '',
    bestDay: 0,
    totalEarned: 0,
    totalCustomers: 0,
    muted: false,
    sfx: [], // sound requests the audio layer drains: 'coin' | 'build' | 'pop' | 'bad' | 'jingle'
  };
  for (let i = 0; i < PLOT_COUNT; i += 1) {
    world.plots.push({ index: i, x: PLOTS[i].x, y: PLOTS[i].y, w: PLOTS[i].w, h: PLOTS[i].h, building: null });
  }
  rollDayForecast(world);
  return world;
}

function freshToday() {
  return { revenue: 0, upkeep: 0, wages: 0, served: 0, angry: 0, happy: 0, byBuilding: {} };
}

/** Pick tomorrow's weather and event from the seeded rng. */
export function rollDayForecast(world) {
  const w = pick(world.rng, WEATHER_KEYS);
  // Festival is rarer than the rest.
  world.weather = w === 'festival' && world.rng() < 0.5 ? 'cloudy' : w;
  world.event = pick(world.rng, EVENTS);
}

export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

export function startGame(world) {
  world.screen = SCREEN_PLAY;
  world.phase = PHASE_BUILD;
  world.message = 'Build your first shop, then open the market!';
  world.messageTime = 4;
}

export function totalAppeal(world) {
  let sum = 0;
  for (const plot of world.plots) {
    if (plot.building) sum += appealAt(BUILDINGS[plot.building.type], plot.building.level);
  }
  return sum;
}

export function buildingCount(world) {
  return world.plots.reduce((n, p) => n + (p.building ? 1 : 0), 0);
}

export function staffCount(world) {
  return world.staff.length;
}

export function upkeepToday(world) {
  let sum = 0;
  for (const plot of world.plots) {
    if (plot.building) sum += BUILDINGS[plot.building.type].upkeep;
  }
  return sum;
}

export function wagesToday(world) {
  return world.staff.length * DAILY_WAGE;
}

function eventPriceMult(world, type) {
  const ev = world.event;
  if (!ev.types || !ev.types.includes(type)) return 1;
  return ev.priceMult;
}

function eventSlowMult(world, type) {
  const ev = world.event;
  if (!ev.types || !ev.types.includes(type) || !ev.slowMult) return 1;
  return ev.slowMult;
}

/** How many customers today, from appeal, weather, event and reputation. */
export function customersToday(world) {
  const base = 4 + 1.6 * totalAppeal(world);
  const mult = WEATHERS[world.weather].mult * world.event.footfall * (1 + world.reputation * 0.01);
  return Math.max(0, Math.round(base * mult));
}

export function canAfford(world, cost) {
  return world.money >= cost;
}

// ---- actions (called by input, shots, and the balance test) ----

export function buildOn(world, plotIndex, type) {
  const plot = world.plots[plotIndex];
  if (!plot || plot.building) return { ok: false, why: 'Plot is taken' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Build between days' };
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'Unknown shop' };
  if (!canAfford(world, def.cost)) return { ok: false, why: 'Not enough money' };
  world.money -= def.cost;
  plot.building = { type, level: 1, staff: 0, served: 0, earned: 0, queue: [] };
  world.sfx.push('build');
  world.message = `${def.name} built on plot ${plotIndex + 1}!`;
  world.messageTime = 3;
  return { ok: true };
}

export function upgradePlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Nothing here to upgrade' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Upgrade between days' };
  const b = plot.building;
  if (b.level >= MAX_LEVEL) return { ok: false, why: 'Already max level' };
  const def = BUILDINGS[b.type];
  const cost = upgradeCost(def, b.level);
  if (!canAfford(world, cost)) return { ok: false, why: 'Not enough money' };
  world.money -= cost;
  b.level += 1;
  world.sfx.push('build');
  world.message = `${def.name} upgraded to Lv${b.level}!`;
  world.messageTime = 3;
  return { ok: true };
}

export function hireStaff(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Hire between days' };
  const b = plot.building;
  if (b.staff >= MAX_STAFF_PER_BUILDING) return { ok: false, why: 'Fully staffed' };
  if (!canAfford(world, HIRE_FEE)) return { ok: false, why: 'Not enough money' };
  world.money -= HIRE_FEE;
  b.staff += 1;
  const name = pick(world.rng, STAFF_NAMES);
  world.staff.push({ id: staffId += 1, name, plot: plotIndex, wage: DAILY_WAGE });
  world.sfx.push('pop');
  world.message = `${name} hired at the ${BUILDINGS[b.type].name} ($${DAILY_WAGE}/day)`;
  world.messageTime = 3;
  return { ok: true };
}

export function demolishPlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Nothing here' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Demolish between days' };
  const refund = Math.floor(BUILDINGS[plot.building.type].cost * 0.4);
  world.money += refund;
  world.staff = world.staff.filter((s) => s.plot !== plotIndex);
  plot.building = null;
  world.message = `Demolished, refunded $${refund}`;
  world.messageTime = 3;
  return { ok: true };
}

export function startDay(world) {
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'The market is already open' };
  if (buildingCount(world) === 0) return { ok: false, why: 'Build a shop first!' };
  world.phase = PHASE_DAY;
  world.dayTime = 0;
  world.today = freshToday();
  world.spawned = 0;
  world.toSpawn = customersToday(world);
  world.spawnTimer = 0;
  world.customers = [];
  world.message = `${WEATHERS[world.weather].label} · ${world.event.label} — Day ${world.day} is open!`;
  world.messageTime = 4;
  world.sfx.push('jingle');
  return { ok: true };
}

/** Settle the day: pay upkeep and wages, bank the revenue, write the ledger. */
export function endDay(world) {
  const upkeep = upkeepToday(world);
  const wages = wagesToday(world);
  const net = world.today.revenue - upkeep - wages;
  world.money += net;
  world.totalEarned += world.today.revenue;
  world.bestDay = Math.max(world.bestDay, net);
  world.ledger.push({
    day: world.day,
    weather: WEATHERS[world.weather].label,
    event: world.event.label,
    revenue: world.today.revenue,
    upkeep,
    wages,
    net,
    served: world.today.served,
    angry: world.today.angry,
    cash: world.money,
  });
  world.customers = [];
  world.coins = [];
  if (world.money >= world.goal) {
    world.won = true;
    world.endReason = `You reached $${world.goal.toLocaleString()} — the market is yours!`;
    world.phase = PHASE_OVER;
    world.screen = SCREEN_OVER;
    world.sfx.push('jingle');
    return { ok: true, net };
  }
  if (world.money < 0) {
    world.lost = true;
    world.endReason = 'Bankrupt! The lanterns go dark on day ' + world.day + '.';
    world.phase = PHASE_OVER;
    world.screen = SCREEN_OVER;
    world.sfx.push('bad');
    return { ok: true, net };
  }
  if (world.day >= world.lastDay) {
    world.lost = true;
    world.endReason = `Day ${world.lastDay} is over with $${world.money.toLocaleString()} — short of the $${world.goal.toLocaleString()} goal.`;
    world.phase = PHASE_OVER;
    world.screen = SCREEN_OVER;
    world.sfx.push('bad');
    return { ok: true, net };
  }
  world.day += 1;
  world.phase = PHASE_PROFIT;
  world.screen = SCREEN_PROFIT;
  rollDayForecast(world);
  world.sfx.push('jingle');
  return { ok: true, net };
}

export function nextDay(world) {
  if (world.phase !== PHASE_PROFIT) return { ok: false, why: 'Not at the profit screen' };
  world.phase = PHASE_BUILD;
  world.screen = SCREEN_PLAY;
  return { ok: true };
}

export function restart(world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  world.phase = PHASE_BUILD;
}

// ---- customers ----

function doorOf(plot) {
  return { x: plot.x + plot.w / 2, y: SIDEWALK_Y };
}

function pickTarget(world, customer) {
  // Weight by appeal; a customer will not join a full queue.
  const open = world.plots.filter((p) => p.building);
  if (open.length === 0) return null;
  let total = 0;
  const weights = open.map((p) => {
    const w = appealAt(BUILDINGS[p.building.type], p.building.level);
    total += w;
    return w;
  });
  let roll = world.rng() * total;
  for (let i = 0; i < open.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return open[i];
  }
  return open[open.length - 1];
}

function spawnCustomer(world) {
  const target = pickTarget(world);
  if (!target) return;
  const c = {
    id: customerId += 1,
    name: pick(world.rng, CUSTOMER_NAMES),
    coat: pick(world.rng, CUSTOMER_COATS),
    x: -30,
    y: SIDEWALK_Y + range(world.rng, -6, 14),
    speed: range(world.rng, 80, 115),
    state: 'walk', // walk | queue | served | leave
    plot: target.index,
    wait: 0,
    patience: PATIENCE + range(world.rng, -3, 5),
    serveLeft: 0,
    paid: 0,
    mood: 'ok', // ok | happy | angry
    bob: world.rng() * Math.PI * 2,
  };
  world.customers.push(c);
  world.spawned += 1;
}

function serveRate(world, plot) {
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const staffBoost = 1 + 0.6 * b.staff;
  const slow = eventSlowMult(world, b.type);
  return def.serveTime / staffBoost * slow;
}

function finishService(world, plot, customer) {
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const price = Math.round(priceAt(def, b.level) * eventPriceMult(world, b.type));
  const tip = world.rng() < 0.18 ? Math.round(price * 0.25) : 0;
  const paid = price + tip;
  customer.paid = paid;
  customer.mood = 'happy';
  customer.state = 'leave';
  b.served += 1;
  b.earned += paid;
  world.today.revenue += paid;
  world.today.served += 1;
  world.today.happy += 1;
  world.totalCustomers += 1;
  world.today.byBuilding[b.type] = (world.today.byBuilding[b.type] || 0) + paid;
  world.reputation = Math.min(20, world.reputation + 1);
  world.coins.push({
    x: plot.x + plot.w / 2, y: plot.y + 30,
    tx: 1180, ty: 34, t: 0, amount: paid,
  });
  world.sfx.push('coin');
}

function leaveAngry(world, customer) {
  customer.mood = 'angry';
  customer.state = 'leave';
  world.today.angry += 1;
  world.reputation = Math.max(-10, world.reputation - 1);
  world.sfx.push('bad');
}

// ---- the tick ----

export function step(world, dt) {
  world.animTime += dt;
  if (world.messageTime > 0) world.messageTime -= dt;
  // Coins always fly, even between days.
  for (let i = world.coins.length - 1; i >= 0; i -= 1) {
    const coin = world.coins[i];
    coin.t += dt * 2.2;
    if (coin.t >= 1) world.coins.splice(i, 1);
  }
  if (world.phase !== PHASE_DAY) return;

  world.dayTime += dt;
  // Spawn customers across the day.
  if (world.spawned < world.toSpawn) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnCustomer(world);
      const gap = world.dayLength / Math.max(1, world.toSpawn);
      world.spawnTimer = gap * range(world.rng, 0.5, 1.4);
    }
  }

  for (const c of world.customers) {
    if (c.state === 'walk') {
      const door = doorOf(world.plots[c.plot]);
      const dx = door.x - c.x;
      const stepLen = c.speed * dt;
      if (Math.abs(dx) <= stepLen) {
        c.x = door.x;
        c.state = 'queue';
        c.wait = 0;
      } else {
        c.x += Math.sign(dx) * stepLen;
      }
    } else if (c.state === 'queue') {
      const plot = world.plots[c.plot];
      const b = plot.building;
      if (!b) { leaveAngry(world, c); continue; }
      // Queue position: index among customers queued at this plot.
      const queued = world.customers.filter((o) => o.plot === c.plot && o.state === 'queue');
      const pos = queued.indexOf(c);
      const serving = world.customers.filter((o) => o.plot === c.plot && o.state === 'served').length;
      const freeSeats = capacityAt(BUILDINGS[b.type], b.level) - serving;
      c.wait += dt;
      if (pos < freeSeats) {
        c.state = 'served';
        c.serveLeft = serveRate(world, plot);
      } else if (c.wait > c.patience) {
        leaveAngry(world, c);
      }
    } else if (c.state === 'served') {
      c.serveLeft -= dt;
      if (c.serveLeft <= 0) finishService(world, world.plots[c.plot], c);
    } else if (c.state === 'leave') {
      c.x += (c.mood === 'happy' ? 120 : 150) * dt;
      if (c.x > VIEW_WIDTH + 40) c.done = true;
    }
  }
  world.customers = world.customers.filter((c) => !c.done);

  if (world.dayTime >= world.dayLength && world.customers.length === 0) {
    endDay(world);
  } else if (world.dayTime >= world.dayLength) {
    // Day is over: stragglers finish quickly, nobody new spawns.
    world.toSpawn = world.spawned;
  }
}

// Queue slot position for drawing a waiting customer.
export function queueSlot(world, customer) {
  const plot = world.plots[customer.plot];
  const queued = world.customers.filter((o) => o.plot === customer.plot && o.state === 'queue');
  const pos = Math.max(0, queued.indexOf(customer));
  return {
    x: plot.x + 14 + (pos % 4) * QUEUE_SPACING,
    y: SIDEWALK_Y + 4 + Math.floor(pos / 4) * 22,
  };
}

export function servedSlot(world, customer) {
  const plot = world.plots[customer.plot];
  const served = world.customers.filter((o) => o.plot === customer.plot && o.state === 'served');
  const pos = Math.max(0, served.indexOf(customer));
  return {
    x: plot.x + 30 + (pos % 3) * 56,
    y: plot.y + plot.h - 42,
  };
}

export { BUILD_ORDER, BUILDINGS };
