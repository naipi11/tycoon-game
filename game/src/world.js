// Lantern Market Tycoon — the world: money, plots, customers, staff, days.
// Pure simulation: no DOM, no canvas, no clock. The renderer draws this
// state; the input layer calls its actions. Deterministic under one seed.

import {
  ALLOTMENT_DAYS, ALLOTMENT_SHOP, ALLOTMENT_UNIT_PRICE, ALLOTMENT_UNITS,
  BOOKING_DEPOSIT, BOOKING_SHOP,
  BUILDINGS, BUILD_ORDER, BULK_PACK_SHOP, BULK_PACK_UNIT_PRICE,
  BULK_PACK_UNITS, allotmentPrice, bulkPackPrice, bulkPackSaving,
  CONTRACT_DAYS, CONTRACT_DISCOUNT, CONTRACT_PER_DAY, CREDIT_DAYS,
  CREDIT_DEPOSIT, CREDIT_MARKUP, CUSTOMER_COATS, CUSTOMER_NAMES,
  DAILY_WAGE, DAY_LENGTH, EVENTS, GOAL_MONEY, HIRE_FEE, LAST_DAY,
  MAX_LEVEL, MAX_STAFF_PER_BUILDING, PLOTS, PLOT_COUNT, PRICE_TIERS,
  SIDEWALK_Y, STAFF_NAMES, START_MONEY, STARTER_STOCK, STOCK_PACK,
  UPGRADE_BUFFER,
  WEATHERS, WEATHER_KEYS, appealAt, capacityAt, priceAt, spotToyPrice,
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
    floaters: [], // rising "+$n" labels over counters; a payment, seen once
    staff: [],
    contracts: [], // supplier deals: { plot, type, daysLeft } — see buyContract
    loans: [], // credit builds: { plot, type, daily, remaining } — see buildOnCredit
    upgradeBuffer: UPGRADE_BUFFER, // cash kept on hand before an upgrade: the player's plan, set with T ($600 / $300 / $0). The game lets the player upgrade whenever they hold the cost; the buffer is the plan that keeps tomorrow's restock affordable. See nextInvestment.
    toySpotOrders: [], // spot toy orders: { day, units } — see spotToyPrice
    toySalesLog: [], // toy units sold per settled day: { day, sold } — see allotmentContext
    allotmentTakenDay: 0, // the day the weekly allotment was last taken
    pendingStockSpend: 0, // stock, deals and packs bought between days, banked into the next day's ledger row
    pendingBooking: 0, // cinema booking deposits paid between days, banked the same way
    cinemaBookedDay: 0, // the day the cinema was booked for (0 = not booked)
    pinned: null, // the protected investment: { plot, type, label, cost } — its cost is held aside (see freeCash)
    tomorrowOrder: null, // tomorrow's restock, set at settlement: { packs: { type: packs }, placed: false } — see suggestedOrder
    bulkBoughtDay: 0, // the day the bulk toy pack was bought, one pack per craze
    actions: [], // decisions since the last settlement, shown on the profit screen
    fork: null, // the same-seed finance-vs-wait comparison, set by the screenshot staging
    bizFork: null, // the same-seed hotel-vs-second-toy-shop comparison, set by the screenshot staging
    badWeek: null, // the same hotel stocked vs unstocked for a week, set by the screenshot staging
    allotFork: null, // the same-seed allotment renewal vs spot, set by the screenshot staging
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
  return { revenue: 0, upkeep: 0, wages: 0, installments: 0, served: 0, angry: 0, happy: 0, soldOut: 0, soldOutBy: {}, queueBy: {}, spoiled: 0, spoiledCost: 0, stockSpend: 0, booking: 0, busMissed: false, openCash: 0, byBuilding: {}, byDetail: {} };
}

// Record a manager's decision for the profit screen's review: what was
// decided since the last settlement, in the order it was decided.
function noteAction(world, s) {
  world.actions.push(s);
  if (world.actions.length > 5) world.actions.shift();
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
    if (plot.building) sum += effAppeal(plot.building);
  }
  return sum;
}

// A shop's pull on the street, after its price tier: a discount fills the
// queue, a premium price thins it. Stock does not change appeal — an empty
// shelf simply turns its customers away (see pickTarget and the queue).
export function effAppeal(building) {
  const def = BUILDINGS[building.type];
  return appealAt(def, building.level) * PRICE_TIERS[building.priceTier ?? 1].appealMult;
}

// One guest's price at this shop today: level price, times the day event's
// multiplier when the event touches the type, times the manager's tier.
export function unitPrice(world, building) {
  const def = BUILDINGS[building.type];
  return Math.round(priceAt(def, building.level) * eventPriceMult(world, building.type) * PRICE_TIERS[building.priceTier ?? 1].priceMult);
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
  const base = 6 + 2.4 * totalAppeal(world);
  const mult = WEATHERS[world.weather].mult * world.event.footfall * (1 + world.reputation * 0.01);
  return Math.max(0, Math.round(base * mult));
}

export function canAfford(world, cost, usePin = false) {
  // The pinned cost is held aside: other spending cannot touch it. The
  // pinned upgrade itself may spend it (usePin), and only it may.
  return world.money - (world.pinned && !usePin ? world.pinned.cost : 0) >= cost;
}

// Cash free to spend after the pin: what the tray and the banner quote.
export function freeCash(world) {
  return world.money - (world.pinned ? world.pinned.cost : 0);
}

// Why a purchase the player can afford on the cash alone is refused:
// the pin holds the money. Null when the pin is not the reason.
export function pinBlockedWhy(world, cost) {
  if (world.pinned && world.money >= cost && !canAfford(world, cost)) {
    return `📌 $${world.pinned.cost} held for ${world.pinned.label} — unpin (V) to spend it`;
  }
  return null;
}

function affordOrPin(world, cost, usePin = false) {
  if (canAfford(world, cost, usePin)) return null;
  return { ok: false, why: pinBlockedWhy(world, cost) || 'Not enough money' };
}

// ---- actions (called by input, shots, and the balance test) ----

export function buildOn(world, plotIndex, type) {
  const plot = world.plots[plotIndex];
  if (!plot || plot.building) return { ok: false, why: 'Plot is taken' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Build between days' };
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'Unknown shop' };
  const blocked = affordOrPin(world, def.cost);
  if (blocked) return blocked;
  world.money -= def.cost;
  plot.building = { type, level: 1, staff: 0, served: 0, earned: 0, queue: [], stock: def.capacity * STARTER_STOCK, priceTier: 1, stockSpend: 0, builtDay: world.day, paidBackDay: 0 };
  world.sfx.push('build');
  world.message = `${def.name} built on plot ${plotIndex + 1}!`;
  world.messageTime = 3;
  noteAction(world, `Built ${def.name} ($${def.cost})`);
  return { ok: true };
}

// Build on credit: 40% down now, the rest plus 25% markup as a fixed daily
// installment for ten days, charged even on slow days. The shop opens
// exactly like a cash build; the loan is what differs, and it is paid from
// the day's settlement before the win/loss check (see endDay).
export function creditTerms(world, plotIndex, type) {
  const def = BUILDINGS[type ?? world.selectedBuild];
  if (!def) return null;
  // The credit price is the cash price plus 25%, rounded to the nearest
  // $10, so the ten daily installments come out even: deposit plus ten
  // times the daily payment is exactly the credit price, for every shop.
  // (Without the rounding the cinema would quote $64/day against a
  // $938 total — $2 the player could never verify by addition.)
  const total = Math.round(def.cost * CREDIT_MARKUP / 10) * 10;
  const deposit = Math.round(def.cost * CREDIT_DEPOSIT);
  const daily = (total - deposit) / CREDIT_DAYS;
  return { total, deposit, daily };
}

export function buildOnCredit(world, plotIndex, type) {
  const plot = world.plots[plotIndex];
  if (!plot || plot.building) return { ok: false, why: 'Plot is taken' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Build between days' };
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'Unknown shop' };
  const terms = creditTerms(world, plotIndex, type);
  const blocked = affordOrPin(world, terms.deposit);
  if (blocked) return blocked;
  world.money -= terms.deposit;
  plot.building = { type, level: 1, staff: 0, served: 0, earned: 0, queue: [], stock: def.capacity * STARTER_STOCK, priceTier: 1, stockSpend: 0, builtDay: world.day, paidBackDay: 0, credit: { total: terms.total, paid: terms.deposit, daily: terms.daily, remaining: terms.total - terms.deposit } };
  world.loans.push({ plot: plotIndex, type, daily: terms.daily, remaining: terms.total - terms.deposit });
  world.sfx.push('build');
  world.message = `${def.name} built on credit — $${terms.deposit} down, $${terms.daily}/day for ${CREDIT_DAYS} days`;
  world.messageTime = 3;
  noteAction(world, `Built ${def.name} on credit ($${terms.deposit} down)`);
  return { ok: true };
}

export function upgradePlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Nothing here to upgrade' };
  // Upgrades (and hiring) are allowed while the market trades: a good day
  // is exactly when a manager would add a counter hand. Not after close.
  if (world.phase !== PHASE_BUILD && world.phase !== PHASE_DAY) return { ok: false, why: 'Upgrade between days' };
  const b = plot.building;
  if (b.level >= MAX_LEVEL) return { ok: false, why: 'Already max level' };
  const def = BUILDINGS[b.type];
  const cost = upgradeCost(def, b.level);
  // The pinned upgrade may spend the held money; every other upgrade
  // cannot touch it.
  const usePin = !!(world.pinned && world.pinned.plot === plotIndex && world.pinned.cost === cost);
  const blocked = affordOrPin(world, cost, usePin);
  if (blocked) return blocked;
  world.money -= cost;
  b.level += 1;
  // The protected investment is complete: the pin is spent with it.
  if (usePin) world.pinned = null;
  world.sfx.push('build');
  world.message = `${def.name} upgraded to Lv${b.level}!`;
  world.messageTime = 3;
  noteAction(world, `${def.name} → Lv${b.level} ($${cost})`);
  return { ok: true };
}

export function hireStaff(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  if (world.phase !== PHASE_BUILD && world.phase !== PHASE_DAY && world.phase !== PHASE_PROFIT) return { ok: false, why: 'Hire between days' };
  const b = plot.building;
  if (b.staff >= MAX_STAFF_PER_BUILDING) return { ok: false, why: 'Fully staffed' };
  const blocked = affordOrPin(world, HIRE_FEE);
  if (blocked) return blocked;
  world.money -= HIRE_FEE;
  b.staff += 1;
  const name = pick(world.rng, STAFF_NAMES);
  world.staff.push({ id: staffId += 1, name, plot: plotIndex, wage: DAILY_WAGE });
  world.sfx.push('pop');
  world.message = `${name} hired at the ${BUILDINGS[b.type].name} ($${DAILY_WAGE}/day)`;
  world.messageTime = 3;
  noteAction(world, `Hired ${name} at ${BUILDINGS[b.type].name}`);
  return { ok: true };
}

// Hire a clerk at the worst queue shop — the settlement's answer to
// "left queue": the shop where the most guests gave up waiting. The
// $20 fee is paid now, the $45/day wage starts tomorrow, and the clerk
// is on the counter when tomorrow opens. Allowed at the settlement
// (PHASE_PROFIT) as well as between days: the settlement is planning
// tomorrow, and the hire is tomorrow's staffing.
export function hireForQueue(world) {
  const queueEntries = Object.entries(world.today.queueBy || {}).sort((a, b) => b[1] - a[1]);
  if (queueEntries.length === 0) return { ok: false, why: 'Nobody left a queue today' };
  const type = queueEntries[0][0];
  const plot = world.plots.find((p) => p.building && p.building.type === type);
  if (!plot) return { ok: false, why: 'No such shop' };
  return hireStaff(world, plot.index);
}

export function demolishPlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Nothing here' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Demolish between days' };
  const refund = Math.floor(BUILDINGS[plot.building.type].cost * 0.4);
  const name = BUILDINGS[plot.building.type].name;
  // Demolishing the pinned shop releases its hold.
  if (world.pinned && world.pinned.plot === plotIndex) world.pinned = null;
  world.money += refund;
  world.staff = world.staff.filter((s) => s.plot !== plotIndex);
  plot.building = null;
  world.message = `Demolished, refunded $${refund}`;
  world.messageTime = 3;
  noteAction(world, `Demolished ${name} ($${refund} back)`);
  return { ok: true };
}

// Set the shop's price tier for tomorrow: Low / Normal / High, cycling.
// Prices are set between days, when the forecast is known — premium before
// a festival, discount before rain. A tier moves both the price and the
// shop's pull on the street (see effAppeal).
export function cyclePrice(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Set prices between days' };
  const b = plot.building;
  b.priceTier = ((b.priceTier ?? 1) + 1) % PRICE_TIERS.length;
  const tier = PRICE_TIERS[b.priceTier];
  world.message = `${BUILDINGS[b.type].name} price: ${tier.label} ($${unitPrice(world, b)}/guest)`;
  world.messageTime = 3;
  world.sfx.push('pop');
  noteAction(world, `${BUILDINGS[b.type].name} price → ${tier.label}`);
  return { ok: true };
}

// Order one pack of stock for a shop, between days. A sale consumes one
// unit; an empty shelf turns customers away. Order heavy before a tour bus,
// light before rain — perishable stock spoils overnight (see endDay).
// What one unit of stock costs to order right now. Every shop pays its
// flat unit cost — except toys, whose spot price rises with the player's
// own spot orders over the trailing 7 days. The supplier deal and the
// weekly allotment are priced off this same spot, so a busy toy counter
// makes locking supply worth more.
export function stockUnitCost(world, type) {
  return type === 'toy' ? spotToyPrice(world) : BUILDINGS[type].unitCost;
}
export function buyStock(world, plotIndex, n = STOCK_PACK) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Order stock between days' };
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const cost = n * stockUnitCost(world, b.type);
  const blocked = affordOrPin(world, cost);
  if (blocked) return blocked;
  world.money -= cost;
  world.pendingStockSpend += cost;
  b.stock += n;
  b.stockSpend += cost;
  if (b.type === 'toy') world.toySpotOrders.push({ day: world.day, units: n });
  world.sfx.push('pop');
  world.message = `Bought ${n} ${def.name} stock ($${cost}) — ${b.stock} on the shelf`;
  world.messageTime = 3;
  noteAction(world, `+${n} ${def.name} stock ($${cost})`);
  return { ok: true };
}

// One payment up front buys a three-day supplier deal for a shop: 5 units
// delivered every morning for three days, at 20% off the spot price. The
// cash is committed whether the stock sells or spoils — a deal ahead of a
// food-critic visit can beat spot buying; the same deal before rain can
// leave cash tied up in tea that spoils.
export function contractPrice(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return 0;
  return Math.round(CONTRACT_DAYS * CONTRACT_PER_DAY * stockUnitCost(world, plot.building.type) * CONTRACT_DISCOUNT);
}

export function contractDaysLeft(world, plotIndex) {
  const c = world.contracts.find((o) => o.plot === plotIndex);
  return c ? c.daysLeft : 0;
}

export function buyContract(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'Sign deals between days' };
  if (world.contracts.some((o) => o.plot === plotIndex)) return { ok: false, why: 'A deal is already running here' };
  const cost = contractPrice(world, plotIndex);
  const blocked = affordOrPin(world, cost);
  if (blocked) return blocked;
  const b = plot.building;
  world.money -= cost;
  world.pendingStockSpend += cost;
  b.stockSpend += cost;
  world.contracts.push({ plot: plotIndex, type: b.type, daysLeft: CONTRACT_DAYS });
  world.sfx.push('pop');
  world.message = `${CONTRACT_DAYS}-day ${BUILDINGS[b.type].name} deal ($${cost}): +${CONTRACT_PER_DAY} stock every morning`;
  world.messageTime = 3;
  noteAction(world, `${BUILDINGS[b.type].name} deal ($${cost})`);
  return { ok: true };
}

// The bulk pack is offered only while a toy craze is the day about to
// open, and only once per craze: 15 toy units at $2 instead of $3, a
// $15 saving — but only if the cash is still there. Financing a hotel
// the day before can be the reason it is not.
export function bulkOfferActive(world) {
  return world.phase === PHASE_BUILD && world.event && world.event.key === 'toycraze' && world.bulkBoughtDay !== world.day;
}
export function buyBulkPack(world) {
  if (!bulkOfferActive(world)) return { ok: false, why: 'No bulk pack on offer today' };
  const plot = world.plots.find((p) => p.building && p.building.type === BULK_PACK_SHOP);
  if (!plot) return { ok: false, why: 'Build a Toy Shop first' };
  const cost = bulkPackPrice();
  const blocked = affordOrPin(world, cost);
  if (blocked) return blocked;
  world.money -= cost;
  world.pendingStockSpend += cost;
  plot.building.stock += BULK_PACK_UNITS;
  plot.building.stockSpend += cost;
  world.bulkBoughtDay = world.day;
  world.sfx.push('pop');
  world.message = `Bulk toy pack ×${BULK_PACK_UNITS} ($${cost}, saved $${bulkPackSaving(world)}) — ${plot.building.stock} on the shelf`;
  world.messageTime = 3;
  noteAction(world, `Bulk toy pack ×${BULK_PACK_UNITS} ($${cost}, saved $${bulkPackSaving(world)})`);
  return { ok: true };
}

// The weekly allotment: on Days 1, 8, 15, 22 and 29, while a toy shop
// stands and this week's offer has not been taken, the supplier offers
// 20 toy units at a locked $2.50 — whatever the spot price has risen
// to. The units are split across the toy shops. It is a locked-price
// purchase, so taking it does not raise the spot price; only spot
// orders do. The offer is the decision the month-long fork is about:
// lock supply now, or keep the cash for the next upgrade or clerk.
export function allotmentOfferActive(world) {
  if (world.phase !== PHASE_BUILD) return false;
  if ((world.day - 1) % ALLOTMENT_DAYS !== 0) return false;
  if (world.allotmentTakenDay === world.day) return false;
  return world.plots.some((p) => p.building && p.building.type === ALLOTMENT_SHOP);
}
export function allotmentQuote(world) {
  return { units: ALLOTMENT_UNITS, unitPrice: ALLOTMENT_UNIT_PRICE, cost: allotmentPrice(), spot: spotToyPrice(world) };
}
// What the player needs to judge the renewal before buying: how many
// toy units are on the shelves, how fast they have been selling, how
// many days the locked units cover at that rate, and what the renewal
// does to the cash. The recent rate is the average of the last three
// settled days (fewer before Day 4, none on Day 1). A street selling
// 7 a day burns through 20 locked units in 3 days; a street selling 2
// a day sits on them for 10 — and the $50 tied up in stock is the
// reason to favour spot on the slow street, available at the time, not
// only in hindsight at Day 30.
export function allotmentContext(world) {
  const stock = world.plots.filter((p) => p.building && p.building.type === ALLOTMENT_SHOP).reduce((s, p) => s + p.building.stock, 0);
  const recent = world.toySalesLog.slice(-3);
  const avg = recent.length > 0 ? recent.reduce((s, r) => s + r.sold, 0) / recent.length : 0;
  const cover = avg > 0 ? Math.max(1, Math.round(ALLOTMENT_UNITS / avg)) : 0;
  // How many spot units the player would otherwise need before the
  // next offer: the recent daily sales rate over the days until it,
  // less the stock on hand and the deal deliveries already scheduled.
  // An estimate, labelled as one — the actual displacement is
  // recorded in the ledger after the week. If the estimate exceeds
  // the 20 locked units, the renewal displaces all 20; if it is
  // below 20, part of the renewal sits on the shelf.
  const nextOfferDay = Math.min(LAST_DAY, world.day + (ALLOTMENT_DAYS - (world.day - 1) % ALLOTMENT_DAYS));
  const scheduled = world.contracts.filter((c) => c.type === ALLOTMENT_SHOP).reduce((s, c) => s + Math.min(c.daysLeft, nextOfferDay - world.day) * STOCK_PACK, 0);
  const estSpot = avg > 0 ? Math.max(0, Math.round(avg * (nextOfferDay - world.day) - stock - scheduled)) : 0;
  return { stock, avg: Math.round(avg), cover, cash: world.money, cashAfter: world.money - allotmentPrice(), nextOfferDay, estSpot, scheduled };
}
// The next purchase the street is saving for, and when it becomes
// affordable with and without the renewal: the most expensive shop not
// yet built (the hotel, while it stands empty), else the cheapest
// available upgrade, else a clerk. The affordable day is an estimate
// from the recent daily net (the average of the last three settled
// days); it is labelled as an estimate, and identical days are shown
// as identical — the $50 does not always delay anything. This is what
// the renewal competes with: a projected opening, not an unspecified
// future build.
export function nextInvestment(world) {
  // The pinned investment is the next purchase: the player chose it,
  // and the cash is held for it, so it is affordable today under either
  // order — the $50 renewal cannot delay it. The banner's two columns
  // then show the pin, not the buffer, as the reason.
  if (world.pinned) {
    const p = world.pinned;
    return { label: p.label, cost: p.cost, kind: p.kind, pinned: true, cash: world.money, cashAfter: world.money - allotmentPrice(), dayRenew: world.day, daySpot: world.day };
  }
  // The next purchase the street is saving for: the candidate with the
  // earliest affordable day — the most expensive shop not yet built,
  // the cheapest available upgrade, or a clerk hire. A shop that is
  // affordable today wins over an upgrade that is also affordable
  // today (ties prefer the shop), but an upgrade that is affordable
  // today wins over a shop that is only affordable in three days:
  // that is the purchase the $50 competes with on a street whose
  // hotel is still two days of saving away. The affordable day is an
  // estimate from the recent daily net; it is labelled as an estimate,
  // and identical days are shown as identical — the $50 does not
  // always delay anything.
  const built = new Set(world.plots.filter((p) => p.building).map((p) => p.building.type));
  const unbuilt = BUILD_ORDER.filter((t) => !built.has(t));
  const candidates = [];
  if (unbuilt.length > 0) {
    const type = unbuilt.reduce((a, b) => (BUILDINGS[b].cost > BUILDINGS[a].cost ? b : a));
    candidates.push({ label: BUILDINGS[type].name, cost: BUILDINGS[type].cost, kind: 'shop' });
  }
  const up = world.plots.filter((p) => p.building && p.building.level < MAX_LEVEL).map((p) => ({ label: `${BUILDINGS[p.building.type].name} Lv${p.building.level + 1}`, cost: upgradeCost(BUILDINGS[p.building.type], p.building.level), kind: p.building.type === 'toy' && p.building.level === 1 ? 'toyUpgrade' : 'upgrade' }));
  // Every upgrade is a candidate, not just the cheapest: a Lv1 toy
  // shop's Lv2 upgrade is the purchase the allotment competes with,
  // and it must be able to win over a cheaper snack upgrade when both
  // are affordable today.
  candidates.push(...up);
  candidates.push({ label: 'Hire a clerk', cost: HIRE_FEE, kind: 'hire' });
  const recent = world.ledger.slice(-3);
  const dailyNet = recent.length > 0 ? recent.reduce((s, r) => s + r.net, 0) / recent.length : 0;
  // The day number the investment becomes affordable (today's number if
  // already affordable, 0 if no daily net exists to project from). For
  // an upgrade the affordable day is the day the cash clears the
  // $600 buffer, not just the upgrade's cost: the upgrade itself is
  // $360, but a plan that spends down to $360 cannot restock
  // tomorrow, so the day the $50 puts at risk is the day the buffer
  // clears. That is the day the banner shows for the toy upgrade.
  const dayFor = (cash, cost, kind) => {
    const need = kind === 'toyUpgrade' || kind === 'upgrade' ? Math.max(cost, world.upgradeBuffer ?? UPGRADE_BUFFER) : cost;
    if (cash >= need) return world.day;
    if (dailyNet <= 0) return 0;
    return world.day + Math.ceil((need - cash) / dailyNet);
  };
  // The soonest candidate; a shop wins a tie with an upgrade.
  const rank = { toyUpgrade: 0, shop: 1, upgrade: 2, hire: 3 };
  candidates.sort((a, b) => {
    const da = dayFor(world.money, a.cost, a.kind);
    const db = dayFor(world.money, b.cost, b.kind);
    const ea = da === 0 ? 999 : da;
    const eb = db === 0 ? 999 : db;
    if (ea !== eb) return ea - eb;
    return rank[a.kind] - rank[b.kind];
  });
  const { label, cost, kind } = candidates[0];
  return { label, cost, kind, cash: world.money, cashAfter: world.money - allotmentPrice(), dayRenew: dayFor(world.money - allotmentPrice(), cost, kind), daySpot: dayFor(world.money, cost, kind) };
}
export function buyAllotment(world) {
  if (!allotmentOfferActive(world)) return { ok: false, why: 'No allotment on offer today' };
  const cost = allotmentPrice();
  const blocked = affordOrPin(world, cost);
  if (blocked) return blocked;
  const shops = world.plots.filter((p) => p.building && p.building.type === ALLOTMENT_SHOP);
  const per = Math.floor(ALLOTMENT_UNITS / shops.length);
  const rem = ALLOTMENT_UNITS - per * shops.length;
  world.money -= cost;
  world.pendingStockSpend += cost;
  shops.forEach((p, i) => {
    const n = per + (i < rem ? 1 : 0);
    p.building.stock += n;
    p.building.stockSpend += (cost * n) / ALLOTMENT_UNITS;
  });
  world.allotmentTakenDay = world.day;
  world.sfx.push('pop');
  world.message = `Weekly allotment ×${ALLOTMENT_UNITS} toy units ($${cost} locked, spot $${spotToyPrice(world)})`;
  world.messageTime = 3;
  noteAction(world, `Toy allotment ×${ALLOTMENT_UNITS} ($${cost} locked)`);
  return { ok: true };
}

// Pin the selected shop's next upgrade (V): its cost is held aside and
// other spending cannot touch it (see freeCash), until the upgrade is
// bought or the pin is moved. Pinning the same shop again unpins it;
// pinning another shop moves the hold. The pin is the player's answer
// to the month's offers: which investment is worth protecting — the
// upgrade, or the cinema opening below. A pin is a plan, not a purchase:
// it spends nothing until the upgrade itself is bought.
export function pinUpgrade(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot || !plot.building) return { ok: false, why: 'Build a shop first' };
  const b = plot.building;
  if (b.level >= MAX_LEVEL) return { ok: false, why: 'Already max level' };
  const def = BUILDINGS[b.type];
  const cost = upgradeCost(def, b.level);
  const label = `${def.name} Lv${b.level + 1}`;
  if (world.pinned && world.pinned.plot === plotIndex) {
    world.pinned = null;
    world.message = `Unpinned ${label} — $${cost} free to spend again`;
    world.messageTime = 3;
    noteAction(world, `Unpinned ${label}`);
    return { ok: true, pinned: false };
  }
  if (!canAfford(world, cost, true)) return { ok: false, why: `Pin needs $${cost} on hand` };
  world.pinned = { plot: plotIndex, type: b.type, label, cost, kind: b.type === 'toy' && b.level === 1 ? 'toyUpgrade' : 'upgrade' };
  world.sfx.push('pop');
  world.message = `📌 Pinned ${label} — $${cost} held · $${freeCash(world)} free, other spending cannot touch it`;
  world.messageTime = 3;
  noteAction(world, `📌 Pinned ${label} ($${cost} held)`);
  return { ok: true, pinned: true };
}
export function unpinUpgrade(world) {
  if (!world.pinned) return { ok: false, why: 'Nothing pinned' };
  const label = world.pinned.label;
  world.pinned = null;
  noteAction(world, `Unpinned ${label}`);
  return { ok: true };
}

// Release the pin and book the cinema in one action: the deposit is
// affordable once the held cash is free again, so the two steps are
// one choice on the decision card — keep the upgrade, or take the bus.
// The keyboard keeps the separate steps (V then R).
export function releasePinAndBook(world) {
  if (!world.pinned) return bookCinema(world);
  const label = world.pinned.label;
  world.pinned = null;
  const booked = bookCinema(world);
  if (!booked.ok) {
    world.message = booked.why;
    world.messageTime = 3;
    return booked;
  }
  noteAction(world, `Released ${label} pin · booked the cinema ($${BOOKING_DEPOSIT})`);
  return booked;
}
export function pinnedPlot(world) {
  return world.pinned ? world.pinned.plot : -1;
}

// The cinema booking: while a tour bus is the day about to open and a
// cinema stands, the player may pay a $150 deposit to reserve the cinema
// for the bus, before the market opens. The deadline is the opening
// itself — once the doors open, an unbooked cinema cannot serve that
// bus (see pickTarget). The deposit is spent when paid; a booking for a
// cinema that is demolished before opening is simply lost.
export function bookingOfferActive(world) {
  if (world.phase !== PHASE_BUILD) return false;
  if (!world.event || world.event.key !== 'tourbus') return false;
  if (world.cinemaBookedDay === world.day) return false;
  return world.plots.some((p) => p.building && p.building.type === BOOKING_SHOP);
}
export function cinemaBookedToday(world) {
  return world.cinemaBookedDay === world.day;
}
export function bookCinema(world) {
  if (!bookingOfferActive(world)) return { ok: false, why: 'No tour bus to book for today' };
  const blocked = affordOrPin(world, BOOKING_DEPOSIT);
  if (blocked) return blocked;
  world.money -= BOOKING_DEPOSIT;
  world.pendingBooking += BOOKING_DEPOSIT;
  world.cinemaBookedDay = world.day;
  world.sfx.push('pop');
  world.message = `🎟 Cinema booked for today's tour bus ($${BOOKING_DEPOSIT}) — the bus guests are yours`;
  world.messageTime = 3;
  noteAction(world, `🎟 Booked the cinema for the tour bus ($${BOOKING_DEPOSIT})`);
  return { ok: true };
}

// Was this shop worth building? Cumulative receipts minus everything the
// shop itself cost since it opened (stock, deals, upkeep) against its build
// price — the payback question, answered from real transactions.
export function paybackOf(world, plot) {
  const b = plot.building;
  if (!b) return null;
  const def = BUILDINGS[b.type];
  // Days of upkeep paid so far: on the profit screen world.day is already
  // the next day, so day minus built day is exactly the settled days held.
  const daysHeld = Math.max(1, world.day - b.builtDay);
  const upkeep = def.upkeep * daysHeld;
  const net = b.earned - b.stockSpend - upkeep;
  // A shop bought on credit answers against its full price (deposit plus
  // every installment), and what it has actually paid so far is the
  // deposit plus the installments already charged.
  const cost = b.credit ? b.credit.total : def.cost;
  const paid = b.credit ? b.credit.paid : def.cost;
  const remaining = b.credit ? b.credit.remaining : 0;
  return {
    cost, paid, remaining, earned: b.earned, stockSpend: b.stockSpend, upkeep,
    net, recovered: net / cost, paidBackDay: b.paidBackDay,
  };
}

export function startDay(world) {
  if (world.phase !== PHASE_BUILD) return { ok: false, why: 'The market is already open' };
  if (buildingCount(world) === 0) return { ok: false, why: 'Build a shop first!' };
  world.phase = PHASE_DAY;
  world.dayTime = 0;
  world.today = freshToday();
  world.today.openCash = world.money;
  // Stock, deals and packs bought since the last settlement belong to
  // the day about to open, not the day just settled — and so does a
  // cinema booking deposit paid this morning.
  world.today.stockSpend = world.pendingStockSpend;
  world.pendingStockSpend = 0;
  world.today.booking = world.pendingBooking;
  world.pendingBooking = 0;
  world.spawned = 0;
  world.toSpawn = customersToday(world);
  world.spawnTimer = 0;
  world.customers = [];
  // Supplier deals deliver first, before the first customer walks in.
  const deliveries = [];
  for (let i = world.contracts.length - 1; i >= 0; i -= 1) {
    const c = world.contracts[i];
    const plot = world.plots[c.plot];
    if (plot.building) {
      plot.building.stock += CONTRACT_PER_DAY;
      deliveries.push(`+${CONTRACT_PER_DAY} ${BUILDINGS[c.type].name}`);
    }
    c.daysLeft -= 1;
    if (c.daysLeft <= 0) world.contracts.splice(i, 1);
  }
  world.message = `${WEATHERS[world.weather].label} · ${world.event.label} — Day ${world.day} is open!${deliveries.length > 0 ? ` Deliveries: ${deliveries.join(', ')}.` : ''}`;
  world.messageTime = 4;
  world.sfx.push('jingle');
  return { ok: true };
}

/** Settle the day: pay upkeep and wages, spoil perishable stock, bank the
 * revenue, write the ledger. Perishable stock (snack, tea) halves overnight:
 * order it for the day you will sell it, not the week. */
export function endDay(world) {
  const upkeep = upkeepToday(world);
  const wages = wagesToday(world);
  let spoiled = 0;
  let spoiledCost = 0;
  for (const plot of world.plots) {
    const b = plot.building;
    if (!b) continue;
    if (BUILDINGS[b.type].perishable && b.stock > 0) {
      const gone = Math.floor(b.stock / 2);
      b.stock -= gone;
      spoiled += gone;
      spoiledCost += gone * BUILDINGS[b.type].unitCost;
    }
  }
  world.today.spoiled = spoiled;
  world.today.spoiledCost = spoiledCost;
  // Credit installments are charged every day, slow day or not, before
  // the day's net is banked. A hotel bought on credit can be the reason
  // a slow day still pays — or the reason it does not.
  let installments = 0;
  for (let i = world.loans.length - 1; i >= 0; i -= 1) {
    const loan = world.loans[i];
    const pay = Math.min(loan.daily, loan.remaining);
    loan.remaining -= pay;
    installments += pay;
    const plot = world.plots[loan.plot];
    if (plot.building && plot.building.credit) {
      plot.building.credit.paid += pay;
      plot.building.credit.remaining -= pay;
    }
    if (loan.remaining <= 0) world.loans.splice(i, 1);
  }
  world.today.installments = installments;
  // The booking settles here: on a tour-bus day, how many bus guests
  // the cinema served (zero when it was not booked — the missed
  // booking), and what they paid. The ledger row carries the deposit,
  // the miss, and the cinema's own receipts, so the reservation is
  // settled from the day's real numbers, not from the offer.
  world.today.busMissed = !!(world.event && world.event.key === 'tourbus'
    && world.plots.some((p) => p.building && p.building.type === BOOKING_SHOP)
    && world.cinemaBookedDay !== world.day);
  const cinemaDetail = world.today.byDetail[BOOKING_SHOP] || { served: 0 };
  const net = world.today.revenue - upkeep - wages - installments;
  // Mark the day a shop pays itself back: cumulative receipts minus its
  // own stock and upkeep since it opened, against its build price — the
  // full credit total for a shop bought on credit, not just the deposit.
  // During endDay world.day is still the day settling, so days held
  // count today.
  for (const plot of world.plots) {
    const b = plot.building;
    if (!b || b.paidBackDay) continue;
    const def = BUILDINGS[b.type];
    const daysHeld = Math.max(1, world.day - b.builtDay + 1);
    const costBasis = b.credit ? b.credit.total : def.cost;
    if (b.earned - b.stockSpend - def.upkeep * daysHeld >= costBasis) b.paidBackDay = world.day;
  }
  world.money += net;
  world.totalEarned += world.today.revenue;
  world.bestDay = Math.max(world.bestDay, net);
  world.ledger.push({
    day: world.day,
    weather: WEATHERS[world.weather].label,
    event: world.event.label,
    openCash: world.today.openCash,
    revenue: world.today.revenue,
    stockSpend: world.today.stockSpend,
    booking: world.today.booking,
    busMissed: world.today.busMissed,
    cinemaServed: cinemaDetail.served,
    cinemaRevenue: world.today.byBuilding[BOOKING_SHOP] || 0,
    upkeep,
    wages,
    installments,
    net,
    served: world.today.served,
    angry: world.today.angry,
    spoiled,
    cash: world.money,
    debt: world.loans.reduce((s, l) => s + l.remaining, 0),
  });
  // Toy sales, day by day, so the allotment offer can say how fast the
  // locked units will sell — the number the renewal decision turns on.
  world.toySalesLog.push({ day: world.day, sold: world.today.byDetail.toy ? world.today.byDetail.toy.served : 0 });
  world.customers = [];
  world.coins = [];
  world.floaters = [];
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
  // Tomorrow's restock, suggested from what sold out and what tomorrow
  // boosts: the worst sold-out shelf, plus the shops tomorrow's event
  // pays double for. The player adjusts the packs and places the order
  // from the settlement screen, instead of hunting each shop's Stock
  // button the next morning.
  world.tomorrowOrder = suggestedOrder(world);
  world.sfx.push('jingle');
  return { ok: true, net };
}

// ---- tomorrow's restock order (placed from the settlement screen) ----

// The shops worth ordering for tomorrow: the worst sold-out shelf, plus
// the shops tomorrow's event pays a premium for (critic: snack & tea;
// toy craze: toy; heatwave: tea). A shop must be standing to order for
// it, and a slowed shop (blackout) is not a premium shop. Capped at
// three suggested rows. The next sold-out shop rides along as an
// "other" row with zero packs suggested — the player can add it, but
// the suggestion does not pretend it is tomorrow's priority: a bus-day
// cinema, for instance, is not worth stocking when no bus comes
// tomorrow.
export function orderShops(world) {
  const soldOut = Object.entries(world.today.soldOutBy || {}).sort((a, b) => b[1] - a[1]);
  const standing = new Set(world.plots.filter((p) => p.building).map((p) => p.building.type));
  const shops = [];
  if (soldOut.length > 0 && standing.has(soldOut[0][0])) shops.push(soldOut[0][0]);
  const ev = world.event;
  if (ev && ev.types && ev.priceMult && ev.priceMult > 1) {
    for (const t of ev.types) {
      if (standing.has(t) && !shops.includes(t)) shops.push(t);
    }
  }
  return shops.slice(0, 3);
}

// Suggested packs cover what sold out today, at least one pack per
// listed shop — the player adjusts with +/−, so the suggestion is a
// starting point, not a prescription. Every other sold-out shop gets
// a row too, so no empty shelf is left unexplained: the cinema starts
// at zero packs when no bus comes tomorrow, because its demand is
// bus-driven, but every other sold-out shop is suggested its missed
// count in packs. Capped at five rows, so the panel stays readable.
export function suggestedOrder(world) {
  const shops = orderShops(world);
  if (shops.length === 0) return null;
  const packs = {};
  for (const t of shops) {
    packs[t] = Math.max(1, Math.ceil((world.today.soldOutBy[t] || 0) / STOCK_PACK));
  }
  const soldOut = Object.entries(world.today.soldOutBy || {}).sort((a, b) => b[1] - a[1]);
  const standing = new Set(world.plots.filter((p) => p.building).map((p) => p.building.type));
  const busTomorrow = world.event && world.event.key === 'tourbus';
  for (const [t, missed] of soldOut) {
    if (Object.keys(packs).length >= 5) break;
    if (packs.hasOwnProperty(t) || !standing.has(t)) continue;
    packs[t] = (t === 'cinema' && !busTomorrow) ? 0 : Math.max(1, Math.ceil(missed / STOCK_PACK));
  }
  return { packs, placed: false };
}

export function orderCost(world) {
  const order = world.tomorrowOrder;
  if (!order) return 0;
  return Object.entries(order.packs).reduce((s, [t, packs]) => s + packs * STOCK_PACK * stockUnitCost(world, t), 0);
}

export function adjustOrder(world, type, delta) {
  const order = world.tomorrowOrder;
  if (!order || order.placed) return { ok: false, why: 'No order to adjust' };
  if (!(type in order.packs)) return { ok: false, why: 'Not on the order' };
  order.packs[type] = Math.max(0, Math.min(10, order.packs[type] + delta));
  return { ok: true };
}

// Place tomorrow's restock now, at the settlement: the cash leaves, the
// units go on the shelves, and the spend is banked into tomorrow's
// ledger row — the same as buying the same packs from each shop's Stock
// button the next morning, without the hunt. Snack and tea bought here
// do not spoil before tomorrow opens: spoilage already ran at this
// settlement, and the next spoilage is the end of tomorrow.
export function placeOrder(world) {
  if (world.phase !== PHASE_PROFIT) return { ok: false, why: 'Order at the settlement' };
  const order = world.tomorrowOrder;
  if (!order) return { ok: false, why: 'Nothing to order' };
  if (order.placed) return { ok: false, why: 'Order already placed' };
  const cost = orderCost(world);
  if (cost === 0) return { ok: false, why: 'Order is empty — add a pack first' };
  if (world.money < cost) return { ok: false, why: `Need $${cost}, have $${world.money}` };
  for (const [t, packs] of Object.entries(order.packs)) {
    const plot = world.plots.find((p) => p.building && p.building.type === t);
    if (plot) plot.building.stock += packs * STOCK_PACK;
  }
  world.money -= cost;
  world.pendingStockSpend += cost;
  order.placed = true;
  const parts = Object.entries(order.packs).filter(([, p]) => p > 0).map(([t, p]) => `${BUILDINGS[t].short} ${p * STOCK_PACK}u`);
  noteAction(world, `Ordered for tomorrow: ${parts.join(' · ')} ($${cost})`);
  return { ok: true, cost };
}

export function nextDay(world) {
  if (world.phase !== PHASE_PROFIT) return { ok: false, why: 'Not at the profit screen' };
  world.phase = PHASE_BUILD;
  world.screen = SCREEN_PLAY;
  world.actions = []; // the decisions just reviewed start fresh tomorrow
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
  // Weight by effective appeal (price tier included); a customer will not
  // join a full queue — and will not walk to a shop with an empty shelf.
  // On a tour-bus day the bus guests only go to a cinema that was
  // booked before opening: an unbooked cinema cannot serve that bus, so
  // its guests walk to the other shops instead.
  const busDay = world.event && world.event.key === 'tourbus' && world.cinemaBookedDay !== world.day;
  const open = world.plots.filter((p) => p.building && p.building.stock > 0
    && !(busDay && p.building.type === BOOKING_SHOP));
  if (open.length === 0) return null;
  let total = 0;
  const weights = open.map((p) => {
    const w = effAppeal(p.building);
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

export function serveRateFor(world, type, staff) {
  const def = BUILDINGS[type];
  const staffBoost = 1 + 0.6 * staff;
  const slow = eventSlowMult(world, type);
  return def.serveTime / staffBoost * slow;
}

export function serveRate(world, plot) {
  const b = plot.building;
  return serveRateFor(world, b.type, b.staff);
}

function finishService(world, plot, customer) {
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const price = unitPrice(world, b);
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
  // Per-shop receipt, so the evening ledger can show its own arithmetic:
  // guests x unit price + tips = the bar total. No invented numbers.
  const d = world.today.byDetail[b.type] || (world.today.byDetail[b.type] = { served: 0, gross: 0, tips: 0 });
  d.served += 1;
  d.gross += price;
  d.tips += tip;
  world.reputation = Math.min(20, world.reputation + 1);
  world.coins.push({
    x: plot.x + plot.w / 2, y: plot.y + 30,
    tx: 1180, ty: 34, t: 0, amount: paid,
  });
  // One rising golden receipt over the counter where the sale happened.
  // Only the freshest is drawn; older ones fade within ~2.5 s.
  world.floaters.push({ x: plot.x + plot.w / 2, y: plot.y + plot.h - 30, text: `+$${paid}`, t: 0, life: 2.6 });
  if (world.floaters.length > 3) world.floaters.shift();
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
  // Coins and receipts always fly, even between days.
  for (let i = world.coins.length - 1; i >= 0; i -= 1) {
    const coin = world.coins[i];
    coin.t += dt * 2.2;
    if (coin.t >= 1) world.coins.splice(i, 1);
  }
  for (let i = world.floaters.length - 1; i >= 0; i -= 1) {
    world.floaters[i].t += dt;
    if (world.floaters[i].t >= world.floaters[i].life) world.floaters.splice(i, 1);
  }
  if (world.phase !== PHASE_DAY) return;

  world.dayTime += dt;
  // Spawn customers across the day.
  if (world.spawned < world.toSpawn) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnCustomer(world);
      const gap = world.dayLength / Math.max(1, world.toSpawn);
      // Arrivals come in waves, not a metronome: a burst can fill a queue
      // faster than the counter clears it, which is where the tycoon
      // tension lives. Mean gap is unchanged, so daily footfall is not.
      world.spawnTimer = gap * range(world.rng, 0.15, 1.85);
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
        // The sale is reserved now: one unit leaves the shelf when service
        // starts, so two customers can never buy the last unit twice.
        if (b.stock <= 0) {
          world.today.soldOut += 1;
          // Per shop, so the settlement can say where the shelves were
          // empty — the answer to "what do I restock for tomorrow".
          world.today.soldOutBy[b.type] = (world.today.soldOutBy[b.type] || 0) + 1;
          leaveAngry(world, c);
        } else {
          b.stock -= 1;
          c.state = 'served';
          c.serveLeft = serveRate(world, plot);
        }
      } else if (c.wait > c.patience) {
        // Left the queue: the counter was too slow, not the shelf too
        // empty. Per shop, so the settlement can say whether the fix is
        // more stock or a faster clerk — a clerk only helps the queue.
        world.today.queueBy[b.type] = (world.today.queueBy[b.type] || 0) + 1;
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

// Queue slot position for drawing a waiting customer: two staggered rows
// facing the counter, directly below their own shop front.
export function queueSlot(world, customer) {
  const plot = world.plots[customer.plot];
  const queued = world.customers.filter((o) => o.plot === customer.plot && o.state === 'queue');
  const pos = Math.max(0, queued.indexOf(customer));
  const row = Math.floor(pos / 5);
  const col = pos % 5;
  return {
    x: plot.x + 22 + col * 36 + (row % 2) * 18,
    y: 388 + row * 28,
  };
}

export function servedSlot(world, customer) {
  const plot = world.plots[customer.plot];
  const served = world.customers.filter((o) => o.plot === customer.plot && o.state === 'served');
  const pos = Math.max(0, served.indexOf(customer));
  return {
    x: plot.x + 14 + pos * 30,
    y: plot.y + plot.h - 2,
  };
}

export { BUILD_ORDER, BUILDINGS };
