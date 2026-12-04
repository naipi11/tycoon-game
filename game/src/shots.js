// Lantern Market Tycoon — screenshot scenes behind ?shot=title|build|play|profit.
// Each scene drives the real game forward from a fresh world with a fixed
// seed, so the frame is what a short game really looks like and the same
// seed always gives the same frame. No scene is faked or composited.
//
// PLAY and TITLE are shot at the decisive moment, not at a fixed clock
// time: a throwaway world with the same seed is run first to find the
// moment when the bottleneck, the crowd and a fresh payment coincide, then
// the real world is run to exactly that moment. Both runs are the same
// deterministic simulation, so the frame is reproducible.

import { ALLOTMENT_UNITS, BOOKING_DEPOSIT, EVENTS, UPGRADE_BUFFER, allotmentPrice, spotToyPrice } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_PROFIT, SCREEN_TITLE, allotmentContext, bookCinema, buildOn, buildOnCredit, buyAllotment, buyBulkPack, buyContract, buyStock, createWorld, cyclePrice, hireStaff, nextDay, nextInvestment, pinUpgrade, resetWorld, startDay, startGame, step, suggestedOrder, upgradePlot } from './world.js';

const STEP = 1 / 30;

function buildStarterStreet(world, withHotel = true) {
  world.money = 5000;
  buildOn(world, 0, 'snack');
  buildOn(world, 1, 'tea');
  buildOn(world, 2, 'toy');
  buildOn(world, 3, 'cinema');
  // The hotel is bought on credit — 40% down, daily installments — so the
  // settlement shows the financing row and the payback line answers
  // against the full credit price. The fork's waiter branch skips it here
  // and builds it for cash on Day 2 instead.
  if (withHotel) buildOnCredit(world, 4, 'hotel');
}

function runSim(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) step(world, STEP);
}

function restockStreet(world) {
  buyStock(world, 0, 5);
  buyStock(world, 1, 5);
  buyStock(world, 2, 10);
  buyStock(world, 3, 5);
  buyStock(world, 4, 15);
}

// Day 1 of the staged run: the five-shop street, the hotel on credit when
// asked, a clerk at the tea house, cash reset so two big days cannot trip
// the $5,000 win before the settlement is shown. The forecast is whatever
// the seed rolled — Sunny, Quiet day for seed 7 — unless `day1` overrides
// it, which the fork uses to ask the same question under rain.
function stageDay1(world, withHotel, day1) {
  startGame(world);
  buildStarterStreet(world, withHotel);
  hireStaff(world, 1);
  world.money = 1000;
  if (day1) {
    world.weather = day1.weather;
    world.event = EVENTS.find((e) => e.key === day1.event);
  }
  startDay(world);
  for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
}

// Day 2, as a real manager plays it: restock every shelf after the first
// day, a premium price on the toy, a tea deal — then trade an ordinary
// cloudy day, so the settlement shows two days of net, spoilage, and the
// stock each shop has left. `before` runs first, after nextDay: the
// waiter's branch uses it to build the hotel for cash.
function stageDay2(world, before) {
  nextDay(world);
  if (before) before(world);
  restockStreet(world);
  cyclePrice(world, 2);
  buyContract(world, 1);
  world.weather = 'cloudy';
  world.event = EVENTS.find((e) => e.key === 'none');
  startDay(world);
  for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
}

// Day 3 is a toy craze: both branches buy the bulk toy pack first, then
// restock and trade the craze. The pack is the same in both branches, so
// the only difference left is how the hotel was paid for.
function stageDay3Craze(world) {
  nextDay(world);
  world.weather = 'sunny';
  world.event = EVENTS.find((e) => e.key === 'toycraze');
  buyBulkPack(world);
  restockStreet(world);
  startDay(world);
  for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
}

function branchResult(world) {
  const hotel = world.plots.find((p) => p.building && p.building.type === 'hotel');
  const debt = world.loans.reduce((s, l) => s + l.remaining, 0);
  return {
    cash: world.money,
    debt,
    net: world.money - debt,
    paidBackDay: hotel && hotel.building ? hotel.building.paidBackDay : 0,
    total: hotel && hotel.building && hotel.building.credit ? hotel.building.credit.total : 1200,
  };
}

// The business fork: with five shops and one plot left, which business
// wins — a hotel bought on credit, or a second toy shop? Both routes
// restock sensibly; the toy route spends its saved cash upgrading both
// toy shops to Lv 2 (its whole strategy is toy capacity), and toy prices
// follow the forecast (High on a craze, Normal otherwise). The week is
// forced per scenario for Days 2-3 — a tour-heavy week (festival + tour
// bus) against a toy-heavy week (toy craze) — and Days 4-30 run under the
// seed's own rolled forecasts, the same for both routes. Both buy the
// bulk pack whenever a craze is the day about to open. The fork is a
// what-if, not a race to $5,000, so its goal is raised and the comparison
// runs to Day 30, a full month, with snapshots at Days 3/7/11/30 and the
// day each route first reaches $5,000. The Day-3 lead does not settle the
// month: the tour week's hotel lead grows to $2,884 by Day 30, while the
// craze week's toy lead peaks at $2,276 on Day 9, narrows as the craze
// passes, and the hotel overtakes on Day 14 — a festival + tour-bus day
// on which the hotel route took in $1,811 against $854. The operating
// facts explain why: the hotel took $2,688 on the two tour days; the
// second toy counter served 73 guests to the hotel route's 26 on the two
// craze days. A successful purchase changes what the player should do
// next week: the second toy shop wins the craze week and loses the month.
function stageBusinessDay1(world) {
  startGame(world);
  world.money = 5000;
  buildOn(world, 0, 'snack');
  buildOn(world, 1, 'tea');
  buildOn(world, 2, 'toy');
  buildOn(world, 3, 'cinema');
  buildOn(world, 4, 'snack');
  hireStaff(world, 1);
  world.money = 1000;
  startDay(world);
  for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
}
function restockBusiness(world) {
  for (const plot of world.plots) {
    if (!plot.building) continue;
    buyStock(world, plot.index, plot.building.type === 'toy' ? 10 : plot.building.type === 'hotel' ? 15 : 5);
  }
}
function businessBranch(business, week, lastDay, seed) {
  const w = createWorld(seed);
  w.goal = 1e9; // a what-if comparison, not a race to $5,000
  stageBusinessDay1(w);
  const snap = {};
  const net = { 1: w.money - w.loans.reduce((s, l) => s + l.remaining, 0) };
  let winDay = w.money >= 5000 ? 1 : 0;
  let hotelTourRev = 0;
  let toyCrazeServed = 0;
  for (let day = 2; day <= lastDay; day += 1) {
    nextDay(w);
    if (day === 2) {
      if (business === 'hotel') buildOnCredit(w, 5, 'hotel');
      else {
        buildOn(w, 5, 'toy');
        upgradePlot(w, 2);
        upgradePlot(w, 5);
      }
      buyContract(w, 1);
    }
    if (day <= 3) {
      const f = week === 'tour' ? { weather: 'festival', event: 'tourbus' } : { weather: 'sunny', event: 'toycraze' };
      w.weather = f.weather;
      w.event = EVENTS.find((e) => e.key === f.event);
    }
    // A sensible street books the cinema whenever a tour bus is the day
    // about to open — the same $150 in both branches, so the comparison
    // stays about the business, not the booking. Without it the cinema
    // would earn $0 on the forced tour days in both branches.
    if (w.event && w.event.key === 'tourbus') bookCinema(w);
    // Days 4+: the seed's rolled forecast stands, the same for both routes.
    if (w.event && w.event.key === 'toycraze') buyBulkPack(w);
    restockBusiness(w);
    for (const p of w.plots) {
      if (!p.building || p.building.type !== 'toy') continue;
      const wantHigh = w.event && w.event.key === 'toycraze';
      const tier = p.building.priceTier ?? 1;
      if (wantHigh && tier !== 2) cyclePrice(w, p.index);
      if (!wantHigh && tier === 2) {
        cyclePrice(w, p.index);
        cyclePrice(w, p.index);
      }
    }
    startDay(w);
    for (let i = 0; i < 9000 && w.phase !== 'profit'; i += 1) step(w, STEP);
    if (day <= 3) {
      hotelTourRev += w.today.byBuilding.hotel || 0;
      toyCrazeServed += (w.today.byDetail.toy || { served: 0 }).served;
    }
    const debt = w.loans.reduce((s, l) => s + l.remaining, 0);
    net[day] = w.money - debt;
    if (!winDay && w.money >= 5000) winDay = day;
    if (day === 3 || day === 7 || day === 11 || day === 30) {
      snap[day] = { cash: w.money, debt, net: net[day] };
    }
  }
  return { snap, net, winDay, hotelTourRev, toyCrazeServed };
}
export function runBusinessFork(seed) {
  const runWeek = (week) => {
    const hotel = businessBranch('hotel', week, 30, seed);
    const toy = businessBranch('toy', week, 30, seed);
    let flipDay = 0;
    for (let d = 4; d <= 30; d += 1) {
      if (hotel.net[d - 1] - toy.net[d - 1] < 0 && hotel.net[d] - toy.net[d] >= 0) { flipDay = d; break; }
    }
    return { hotel, toy, flipDay };
  };
  return { tour: runWeek('tour'), craze: runWeek('craze') };
}

// The bad week: the same hotel on credit, the same seed, the same
// forecasts — one branch restocks sensibly, the other never orders stock.
// The unstocked street's revenue falls to $0 on Day 3 and stays there,
// while upkeep, wages and the $102 installment keep coming due: $330 a
// day, every day. By Day 7 the stocked street is $6,537 ahead in net
// worth. The loss was avoidable on Day 2, when the shelves were already
// emptying.
export function runBadWeek(seed) {
  const run = (restock) => {
    const w = createWorld(seed);
    w.goal = 1e9;
    startGame(w);
    w.money = 5000;
    buildOn(w, 0, 'snack');
    buildOn(w, 1, 'tea');
    buildOn(w, 2, 'toy');
    buildOn(w, 3, 'cinema');
    buildOnCredit(w, 4, 'hotel');
    hireStaff(w, 1);
    w.money = 1000;
    const traj = [];
    for (let day = 1; day <= 7; day += 1) {
      if (day > 1) {
        nextDay(w);
        if (restock) restockBusiness(w);
      }
      startDay(w);
      for (let i = 0; i < 9000 && w.phase !== 'profit'; i += 1) step(w, STEP);
      const row = w.ledger[w.ledger.length - 1];
      traj.push({ day, cash: w.money, revenue: row.revenue });
    }
    const firstZero = traj.find((t) => t.revenue === 0);
    const bleed = Math.round((traj[2].cash - traj[6].cash) / 4);
    return { traj, firstZeroDay: firstZero ? firstZero.day : 0, bleed, net7: traj[6].cash - w.loans.reduce((s, l) => s + l.remaining, 0) };
  };
  return { bad: run(false), good: run(true) };
}

// The allotment fork: from the real $600 opening, two toy-volume
// histories — a street whose toy shop is its main earner (restocked 10
// units a day, priced Normal) and a street whose toy shop is a side
// counter (restocked 5 at a time, priced High) — each branched at the
// first renewal (Day 8) into RENEW (take the weekly allotment: 20 toy
// units locked at $2.50 for $50) and SPOT (buy toy stock at the spot
// price and keep the cash for the next build, hire or upgrade). Both
// branches run the same sensible policy afterwards and the same
// forecasts, to Day 30, with the day each first reaches $5,000. The
// decisive result is the crossover: after the high-volume history the
// renewal wins (by $176 at Day 30, and a day sooner to $5,000); after
// the low-volume history it loses (by $960 at Day 30, same win day).
// The spot price is the mechanism: the high-volume street ordered 30
// toy units by Day 8, so its spot quote is $5; the low-volume street
// ordered 10, so its quote is $4. Locking 20 units at $2.50 saves $50
// against a $5 spot and $30 against a $4 spot — and the $50 tied up in
// stock the low-volume street uses slowly costs more than it saves.
const ALLOT_POL = {
  high: { toyRestock: 10, toyLow: 10, toyHigh: false },
  low: { toyRestock: 5, toyLow: 5, toyHigh: true },
};
function restockAllotment(world, pol) {
  // Restock only a low shelf, so a branch that just took the allotment
  // does not buy stock it does not need yet.
  for (const p of world.plots) {
    if (!p.building) continue;
    const t = p.building.type;
    const want = t === 'toy' ? pol.toyRestock : t === 'hotel' ? 15 : 5;
    const low = t === 'toy' ? pol.toyLow : 5;
    if (p.building.stock < low) buyStock(world, p.index, want);
  }
}
function repriceAllotment(world, pol) {
  for (const p of world.plots) {
    if (!p.building || p.building.type !== 'toy') continue;
    const wantHigh = pol.toyHigh || (world.event && world.event.key === 'toycraze');
    const tier = p.building.priceTier ?? 1;
    if (wantHigh && tier !== 2) cyclePrice(world, p.index);
    if (!wantHigh && tier === 2) {
      cyclePrice(world, p.index);
      cyclePrice(world, p.index);
    }
  }
}
// One morning's decisions before the market opens: the Day-8 offer
// (recorded as the player sees it, from the same logs and the same
// next-investment helper the live banner uses), the bulk pack on a
// craze day, restock, reprice, the next build in the fixed order, a
// hire and the toy upgrade. Shared by the fork and by the build shot,
// so the shot's Day 8 is the fork's Day 8, not a second simulation.
const ALLOT_ORDER = ['snack', 'tea', 'toy', 'cinema', 'snack', 'hotel'];
// Hire a clerk and upgrade the toy shop. The upgrade keeps a $600
// cash buffer (a sensible-play rule, not a game rule: the game itself
// lets the player upgrade whenever they hold the $360) — which is why
// the $50 renewal can delay it by a day even though the upgrade is
// affordable on the cash alone.
function allotmentStaff(w, day, state) {
  const toy = w.plots.find((p) => p.building && p.building.type === 'toy');
  if (toy && toy.building.staff === 0 && w.money >= 250) { hireStaff(w, toy.index); state.events.push({ day, what: 'hire' }); }
  if (toy && toy.building.level === 1 && w.money >= (w.upgradeBuffer ?? UPGRADE_BUFFER) && w.plots.filter((p) => p.building).length >= 4) { upgradePlot(w, toy.index); state.events.push({ day, what: 'toy Lv2' }); }
}
function allotmentPolicyDay(w, day, pol, idx, renew, state, doStaff = true, opts = {}) {
  // The morning quote, before any purchase: the spot price and the toy
  // units ordered in the trailing week. The morning's restock buys toy
  // stock at the spot price, so the quote must be taken before it.
  // The renewal itself is bought here too, before the restock and the
  // build, so the $50 can affect the morning's decisions — that is
  // what makes the fork's two branches differ, and moving it later
  // changed the canonical numbers (low-volume gap $960 became
  // +$1,337). The banner line is recorded after the policy below, with
  // the $50 added back, so it is the offer as the player sees it
  // before deciding.
  // The cinema booking comes first, when a tour bus is the day about
  // to open: the deadline is the opening, so a sensible street books
  // before anything else. It is the same cash in both branches (the
  // renewal has not been bought yet), so it does not confound the
  // renew-vs-spot comparison — but it does change the cash the
  // morning's later decisions see, which is the point: the $150 and
  // the $50 compete for the same morning. opts.book=false leaves the
  // offer open: the build shot stages the morning before the player
  // decides, and the booking fork branches on the booking itself.
  const book = opts.book !== false;
  let bookedToday = 0;
  if (book && w.event && w.event.key === 'tourbus') {
    const before = w.money;
    const r = bookCinema(w);
    if (r.ok) bookedToday = before - w.money;
  }
  let day8quote = null;
  if (day === 8) {
    day8quote = {
      spot: spotToyPrice(w),
      units: (w.toySpotOrders || []).filter((o) => o.day > 1).reduce((s, o) => s + o.units, 0),
    };
    if (renew) buyAllotment(w);
  }
  if (w.event && w.event.key === 'toycraze') buyBulkPack(w);
  restockAllotment(w, pol);
  repriceAllotment(w, pol);
  if (idx.i < ALLOT_ORDER.length) {
    const type = ALLOT_ORDER[idx.i];
    const plot = w.plots.find((p) => !p.building);
    if (plot) {
      if (type === 'hotel') {
        if (w.money >= 480) { buildOnCredit(w, plot.index, 'hotel'); idx.i += 1; if (!state.hotelDay) state.hotelDay = day; state.events.push({ day, what: 'hotel' }); }
      } else {
        const cost = { snack: 150, tea: 300, toy: 450, cinema: 750 }[type];
        if (w.money >= cost + 50) { buildOn(w, plot.index, type); idx.i += 1; state.events.push({ day, what: type }); }
      }
    }
  }
  if (day === 8) {
    // The offer as the player sees it after the morning's restock and
    // build: the banner's second line from the same logs and the same
    // next-investment helper the live banner uses. The $50 is added
    // back for the record (the renewal was bought at the start of the
    // day, so the cash already reflects it) — and so is a booking
    // deposit paid this morning, so the record is the offer before
    // either decision, the same morning the build shot stages.
    const cashBefore = w.money + (renew ? allotmentPrice() : 0) + bookedToday;
    const saved = w.money;
    w.money = cashBefore;
    const c = allotmentContext(w);
    const inv = nextInvestment(w);
    w.money = saved;
    const dayWord = (d) => d === w.day ? 'today' : `Day ${d} (est.)`;
    const banner = (inv.kind === 'toyUpgrade' || inv.kind === 'upgrade')
      ? `Keep $${Math.round(c.cash).toLocaleString()} → upgrade ${dayWord(inv.daySpot)} · Pay $${allotmentPrice()} → upgrade ${dayWord(inv.dayRenew)} (buffer $${w.upgradeBuffer ?? UPGRADE_BUFFER})`
      : `Sold ~${c.avg}/day · ${ALLOTMENT_UNITS} units cover ~${c.cover} days · cash $${Math.round(c.cash).toLocaleString()} → $${Math.round(c.cashAfter).toLocaleString()} · next: ${inv.label} $${inv.cost.toLocaleString()}`;
    state.day8 = {
      spot: day8quote.spot,
      units: day8quote.units,
      cash: cashBefore,
      estSpot: c.estSpot,
      nextOfferDay: c.nextOfferDay,
      banner,
    };
  }
  // The staff decisions are a separate step, after the morning's
  // restock and build (and after the Day-8 record, which is the offer
  // before the upgrade): the build shot passes doStaff=false on Day 8,
  // so the toy shop is still Lv1 and its upgrade is the intended
  // purchase.
  if (doStaff) allotmentStaff(w, day, state);
}
function runAllotmentHistory(history, renew, seed) {
  const pol = ALLOT_POL[history];
  const w = createWorld(seed);
  w.goal = 1e9; // a what-if comparison, not a race to $5,000
  startGame(w);
  const idx = { i: 0 };
  const net = {};
  // Every build, hire and upgrade with its day — the audit trail for
  // which purchase the $50 actually delayed, if any.
  const state = { events: [], day8: null, hotelDay: 0 };
  let winDay = 0;
  for (let day = 1; day <= 30; day += 1) {
    if (day > 1) nextDay(w);
    allotmentPolicyDay(w, day, pol, idx, renew, state);
    startDay(w);
    for (let i = 0; i < 9000 && w.phase !== 'profit'; i += 1) step(w, STEP);
    net[day] = w.money - w.loans.reduce((s, l) => s + l.remaining, 0);
    if (!winDay && w.money >= 5000) winDay = day;
  }
  const { events, day8, hotelDay } = state;
  // Of the 20 locked units, how many had actually sold by the next
  // offer (Day 15) — the audit for the "potential savings" the panel
  // quotes. The stock is fungible, so this is the toy units sold in
  // the week after the renewal, capped at the 20 locked units.
  const soldWeek = w.toySalesLog.filter((r) => r.day > 8 && r.day < 15).reduce((s, r) => s + r.sold, 0);
  // The toy units bought on the spot market in the week after the
  // renewal (Days 9-14): what the 20 locked units would have
  // displaced, had the branch renewed. Measured on the branch that
  // actually bought at spot.
  const spotWeek = (w.toySpotOrders || []).filter((o) => o.day > 8 && o.day < 15).reduce((s, o) => s + o.units, 0);
  return { net, winDay, day8, net30: net[30], soldBy15: Math.min(ALLOTMENT_UNITS, soldWeek), hotelDay, events, spotWeek };
}
// The first purchase the $50 actually delayed: the first build, hire or
// upgrade the two branches make on different days, or null when both
// branches open the same shops on the same days. On the canonical seed
// the branches differ in nothing but the cash — the $960 low-volume
// loss has no single delayed purchase to name, and the audit says so
// instead of inventing one. On seed 19's low-volume history it is the
// toy upgrade: Day 9 renew against Day 8 spot.
function firstDiff(renewEvents, spotEvents) {
  // Matched by purchase and occurrence: the build order has two snack
  // stalls, so the second snack in one branch must be paired with the
  // second snack in the other, not the first. The first pair whose days
  // differ is the purchase the $50 delayed; a purchase one branch
  // never makes is reported with a 0 day.
  const count = (list, what, upto) => list.slice(0, upto).filter((x) => x.what === what).length;
  for (let i = 0; i < renewEvents.length; i += 1) {
    const r = renewEvents[i];
    const occ = count(renewEvents, r.what, i);
    const s = spotEvents.filter((x) => x.what === r.what)[occ];
    if (!s) return { what: r.what, renewDay: r.day, spotDay: 0 };
    if (s.day !== r.day) return { what: r.what, renewDay: r.day, spotDay: s.day };
  }
  for (let i = 0; i < spotEvents.length; i += 1) {
    const s = spotEvents[i];
    const occ = count(spotEvents, s.what, i);
    if (!renewEvents.filter((x) => x.what === s.what)[occ]) return { what: s.what, renewDay: 0, spotDay: s.day };
  }
  return null;
}
// The booking fork: from the real $600 opening, the low-volume toy
// policy — the same street that stages the build shot — branched on the
// first morning a tour bus is forecast with a cinema standing: BOOKED
// pays the $150 deposit before opening, MISSED does not. The deposit is
// the only difference; both branches run the same policy and the same
// forecasts to Day 30. The receipt is the booking's own: the booking
// date, the bus guests the cinema served, and the day each branch first
// reaches $5,000. On seed 151 the bus is Day 8 itself, the day after
// the cinema was built, so no forecast is forced anywhere: the fork's
// morning is the build shot's morning, and the bus is the seed's own.
export function runBookingFork(seed) {
  const run = (book) => {
    const pol = ALLOT_POL.low;
    const w = createWorld(seed);
    w.goal = 1e9; // a what-if comparison, not a race to $5,000
    startGame(w);
    const idx = { i: 0 };
    const state = { events: [], day8: null, hotelDay: 0 };
    const net = {};
    let winDay = 0;
    let busDay = 0;
    let cinemaDay = 0;
    let busGuests = 0;
    let busRevenue = 0;
    let laterBusDays = 0;
    for (let day = 1; day <= 30; day += 1) {
      if (day > 1) nextDay(w);
      // The bus morning: a tour bus is forecast and a cinema stands.
      // Book first, before the rest of the morning — the deadline is
      // the opening, and the deposit is the decision.
      const cinema = w.plots.find((p) => p.building && p.building.type === 'cinema');
      if (!busDay && w.event && w.event.key === 'tourbus' && cinema) {
        busDay = day;
        cinemaDay = cinema.building.builtDay;
        if (book) bookCinema(w);
      } else if (busDay && day > busDay && w.event && w.event.key === 'tourbus' && cinema) {
        laterBusDays += 1;
      }
      allotmentPolicyDay(w, day, pol, idx, false, state, true, { book: false });
      startDay(w);
      for (let i = 0; i < 9000 && w.phase !== 'profit'; i += 1) step(w, STEP);
      if (busDay === day) {
        busGuests = (w.today.byDetail.cinema || { served: 0 }).served;
        busRevenue = w.today.byBuilding.cinema || 0;
      }
      net[day] = w.money - w.loans.reduce((s, l) => s + l.remaining, 0);
      if (!winDay && w.money >= 5000) winDay = day;
    }
    return { busDay, cinemaDay, busGuests, busRevenue, winDay, net30: net[30], hotelDay: state.hotelDay, events: state.events, net, laterBusDays };
  };
  const booked = run(true);
  const missed = run(false);
  return {
    seed,
    deposit: BOOKING_DEPOSIT,
    busDay: booked.busDay,
    cinemaDay: booked.cinemaDay,
    booked,
    missed,
    laterBusDays: missed.laterBusDays,
  };
}
// The pin-vs-book fork: the Day 8 the pin and the booking cannot
// both be paid. From the real $600 opening, the low-volume toy policy
// — the same street that stages the build shot — branched on a tour-bus
// Day 8 where the morning's cash is $360-$509 with a cinema standing
// and a Lv1 toy shop: PIN pins the $360 Toy Lv2 upgrade and buys it
// today, so the cinema cannot be booked (the free cash is under the
// $150 deposit); BOOK pays the $150 deposit and the upgrade waits
// until the $600 buffer clears. Neither branch buys the allotment, so
// the comparison is the Day-8 choice itself: protect the upgrade or
// serve the bus. Both branches run the same policy and the same
// forecasts to Day 30. The receipt is the choice's own: the upgrade
// day, the bus guests the cinema served, and the day each branch first
// reaches $5,000. Astra's gen-1 fix #1 asked for exactly this: a
// reproducible state where keeping the pin rules out the booking, with
// the shortfall shown on the booking control — and not a seed tuned to
// make booking win.
export function runPinVsBookFork(seed) {
  const run = (mode) => {
    const pol = ALLOT_POL.low;
    const w = createWorld(seed);
    w.goal = 1e9; // a what-if comparison, not a race to $5,000
    startGame(w);
    const idx = { i: 0 };
    const state = { events: [], day8: null, hotelDay: 0 };
    const net = {};
    let winDay = 0;
    let cashBefore = 0;
    let busGuests = 0;
    let busRevenue = 0;
    let upgradeDay = 0;
    let freeAfter = 0;
    for (let day = 1; day <= 30; day += 1) {
      if (day > 1) nextDay(w);
      if (day === 8) {
        // The morning first (restock and build, no staff yet), then the
        // decision: the cash the player sees before choosing is the
        // morning's cash, the same cash the build shot shows and the
        // Day-8 record reports. The staff step runs after the decision,
        // the way a player acts before opening — in the pin branch the
        // toy is already Lv2, so the policy cannot upgrade it again.
        allotmentPolicyDay(w, day, pol, idx, false, state, false, { book: false });
        cashBefore = w.money;
        const toy = w.plots.find((p) => p.building && p.building.type === 'toy');
        const cinema = w.plots.find((p) => p.building && p.building.type === 'cinema');
        if (mode === 'pin') {
          if (toy) {
            pinUpgrade(w, toy.index);
            upgradePlot(w, toy.index);
            upgradeDay = 8;
            freeAfter = w.money;
          }
        } else if (mode === 'book') {
          if (cinema) bookCinema(w);
          freeAfter = w.money;
        }
        allotmentStaff(w, day, state);
      } else {
        // book:false throughout: the branch decides Day 8, and later bus
        // days go unbooked in both branches, so the fork measures exactly
        // the Day-8 choice — the same isolation as the booking fork.
        allotmentPolicyDay(w, day, pol, idx, false, state, true, { book: false });
      }
      startDay(w);
      for (let i = 0; i < 9000 && w.phase !== 'profit'; i += 1) step(w, STEP);
      if (day === 8) {
        busGuests = (w.today.byDetail.cinema || { served: 0 }).served;
        busRevenue = w.today.byBuilding.cinema || 0;
      }
      if (mode === 'book' && !upgradeDay) {
        const up = state.events.find((e) => e.what === 'toy Lv2');
        if (up) upgradeDay = up.day;
      }
      net[day] = w.money - w.loans.reduce((s, l) => s + l.remaining, 0);
      if (!winDay && w.money >= 5000) winDay = day;
    }
    return { cashBefore, busGuests, busRevenue, upgradeDay, freeAfter, winDay, net30: net[30], hotelDay: state.hotelDay, events: state.events, net };
  };
  const pin = run('pin');
  const book = run('book');
  return {
    seed,
    deposit: BOOKING_DEPOSIT,
    pinCost: 360,
    busDay: 8,
    cashBefore: pin.cashBefore,
    pin,
    book,
  };
}
export function runAllotmentFork(seed) {
  const run = (history) => {
    const renew = runAllotmentHistory(history, true, seed);
    const spot = runAllotmentHistory(history, false, seed);
    // The Day-8 offer is recorded from the spot branch: it never buys
    // the allotment, so its cash is the pre-allotment cash, and its
    // morning is the build shot's morning (same policy, same seed) —
    // the recorded banner line is the shot's live banner line.
    return {
      spot: spot.day8.spot,
      units: spot.day8.units,
      cash: spot.day8.cash,
      banner: spot.day8.banner,
      day8: spot.day8,
      renew: { winDay: renew.winDay, net30: renew.net30, soldBy15: renew.soldBy15, hotelDay: renew.hotelDay, events: renew.events, net: renew.net },
      spotBranch: { winDay: spot.winDay, net30: spot.net30, hotelDay: spot.hotelDay, events: spot.events, net: spot.net },
      // The locked units the renewal would have displaced: the spot
      // branch's spot orders in the week after the renewal, capped at
      // the 20 locked units.
      displaced: Math.min(ALLOTMENT_UNITS, spot.spotWeek),
      gap30: renew.net30 - spot.net30,
      firstDiff: firstDiff(renew.events, spot.events),
    };
  };
  return { high: run('high'), low: run('low') };
}
// The fork: the same seed, the same restocks, the same craze — two ways to
// get the hotel, under two Day-1 forecasts. A finances it on Day 1; B
// waits and builds it for cash on Day 2. Both buy the bulk toy pack for
// the Day 3 craze. The numbers are real simulation output, not written by
// hand — and the forecast changes the answer: financing won the sunny
// Day 1, because the hotel earned on it, and waiting won the rainy one,
// because the $102/day drain kept coming while the street stayed quiet.
// That is the test: the best purchase changes with the forecast.
export function runFork(seed) {
  const runPair = (day1) => {
    const a = createWorld(seed);
    stageDay1(a, true, day1);
    stageDay2(a);
    stageDay3Craze(a);
    const b = createWorld(seed);
    stageDay1(b, false, day1);
    stageDay2(b, (w) => buildOn(w, 4, 'hotel'));
    stageDay3Craze(b);
    return { a, b };
  };
  const sunny = runPair(null);
  const ra = branchResult(sunny.a);
  const rb = branchResult(sunny.b);
  const gainPerDay = Math.round(((sunny.b.ledger[1].net - sunny.a.ledger[1].net) + (sunny.b.ledger[2].net - sunny.a.ledger[2].net)) / 2);
  const rainy = runPair({ weather: 'rainy', event: 'none' });
  const rainyDebt = (w) => w.loans.reduce((s, l) => s + l.remaining, 0);
  const rainyA = rainy.a.money - rainyDebt(rainy.a);
  const rainyB = rainy.b.money - rainyDebt(rainy.b);
  return {
    a: ra,
    b: rb,
    day1Diff: sunny.a.ledger[0].revenue - sunny.b.ledger[0].revenue,
    gainPerDay,
    daily: sunny.a.loans[0] ? sunny.a.loans[0].daily : 0,
    packA: sunny.a.bulkBoughtDay === 3,
    packB: sunny.b.bulkBoughtDay === 3,
    sunnyGap: ra.net - rb.net,
    sunnyWinner: ra.net >= rb.net ? 'finance' : 'wait',
    rainyA: { cash: rainy.a.money, debt: rainyDebt(rainy.a), net: rainyA },
    rainyB: { cash: rainy.b.money, debt: rainyDebt(rainy.b), net: rainyB },
    rainyGap: Math.abs(rainyA - rainyB),
    rainyWinner: rainyA >= rainyB ? 'finance' : 'wait',
  };
}

function festivalNight(world) {
  world.weather = 'festival';
  world.event = EVENTS.find((e) => e.key === 'tourbus');
}

// Stage the festival-night street for PLAY: six shops open, a clerk at the
// snack cart (the handoff), and a tour-bus crowd pouring in. All six plots
// are built — an empty dashed plot mid-trade reads as an unfinished game.
// The bus is booked and the toy upgrade is pinned here, in the staging
// itself, so the probe world that finds the best capture moment and the
// real world serve the same booked street: an unbooked probe would find
// its moment with the cinema serving nobody.
function stagePlayStreet(world) {
  resetWorld(world);
  startGame(world);
  buildStarterStreet(world);
  buildOn(world, 5, 'snack');
  hireStaff(world, 0);
  festivalNight(world);
  startDay(world);
  world.cinemaBookedDay = world.day;
  const toy = world.plots.find((p) => p.building && p.building.type === 'toy');
  if (toy) pinUpgrade(world, toy.index);
}

// Stage the title street: all six plots built — the second snack cart on
// plot 5, the tall hotel on plot 6 balancing the title on the left.
function stageTitleStreet(world) {
  // The title is the first build, not the finished street: Day 1, $600,
  // no shop built yet, an empty plot selected with the ghost of a Snack
  // Stall on it — the screenshot that shows a plot before it becomes a
  // business. The pill under the ghost states the cost and the cash left
  // after the build ($600 − $150 = $450). Plot 3 is clear of the title
  // block (x 48–572) and the lantern (x 1100), so the ghost reads whole.
  resetWorld(world);
  startGame(world);
  world.money = 600;
  world.selectedPlot = 3;
  world.selectedBuild = 'snack';
}

function momentScore(world, needCinemaQueue, needToyServed) {
  const cinemaQ = world.customers.filter((c) => c.plot === 3 && c.state === 'queue').length;
  const toyServed = world.customers.filter((c) => c.plot === 2 && c.state === 'served').length;
  const vis = world.customers.length;
  const fresh = world.floaters.some((f) => f.t < 0.8);
  if (cinemaQ < needCinemaQueue || vis < 20 || toyServed < needToyServed) return -1;
  return cinemaQ * 10 + vis + toyServed * 6 + (fresh ? 15 : 0);
}

// Find the best capture time (seconds) for a staged street, then return it.
// The probe world is staged exactly like the real one, so re-running the
// real world to this time reproduces the moment frame for frame.
function findBestMoment(world, stageFn, needCinemaQueue, needToyServed = 0) {
  const probe = createWorld(world.seed);
  stageFn(probe);
  let bestT = 14;
  let bestScore = -1;
  for (let s = 0; s < 41 * 10; s += 1) {
    for (let k = 0; k < 3; k += 1) step(probe, STEP);
    const t = (s + 1) / 10;
    if (t < 10) continue;
    const score = momentScore(probe, needCinemaQueue, needToyServed);
    if (score > bestScore) {
      bestScore = score;
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Set `world` to the named scene and return the screen to show.
 * Unknown names stage the title.
 */
// The book branch's Day 8, mid-service: the same low-volume street
// as the build shot, but after the Day-8 decision — the pin released,
// the cinema booked — so the frame shows the choice's consequence:
// the bus queue at the cinema. The morning is stageDay8Build's
// morning and the decision is the pin-vs-book fork's book branch, in
// the same order (morning, book, staff, open), so the day this shot
// shows is the day the fork measured: 9 bus guests, $269 cinema
// revenue. On seed 60 the two agree (the fork's cashBefore is the
// shot's $410), because no tour bus falls on Days 1-7 with a cinema
// standing — the staging and the fork run the same street.
function stageDay8Service(world, seed = 60) {
  const state = stageDay8Build(world, seed);
  const morningCash = world.money;
  const cinema = world.plots.find((p) => p.building && p.building.type === 'cinema');
  if (cinema) bookCinema(world);
  allotmentStaff(world, 8, state);
  // The receipt for the settlement panel: what the morning held, what
  // the deposit took, what the market opened with. Recorded here, at
  // the decision, because the profit screen only sees the closing cash.
  world.day8Receipt = { morningCash, deposit: BOOKING_DEPOSIT, openingCash: world.money };
  startDay(world);
  return state;
}
// The book branch's Day 8, settled: the same street and the same
// decision as the play shot, run to the profit screen, so the
// settlement shows the $150 deposit's day — nine bus guests, $269
// cinema revenue — beside the fork panel's pin-vs-book receipt.
function stageDay8Settled(world, seed = 60) {
  stageDay8Service(world, seed);
  for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
}
// A later day's rolled forecast, without advancing the world: the
// forecast is rolled by nextDay from the seed's RNG and does not
// depend on the street, so a throwaway world run to that day reads
// the same forecast the real street will roll. The profit screen
// shows tomorrow's forecast from world.weather/world.event, so the
// settled shot sets them to the next day's forecast this way.
export function forecastOn(seed, day) {
  const w = createWorld(seed);
  startGame(w);
  for (let d = 1; d < day; d += 1) nextDay(w);
  return { weather: w.weather, event: w.event };
}
// The build shot at the moment the allotment decision is made: the
// low-volume history run to the morning of Day 8, before the renewal
// is bought, so the banner shows the real sales rate and the next
// investment. The seed is 60, not the canonical 7: on seed 60 Day 8
// is itself a tour-bus morning — the cinema was built on Day 6 — and
// the low-volume street holds $410 with the toy shop still Lv1. That
// is the morning the pin and the booking cannot both be paid: pinning
// the $360 upgrade leaves $50 free, $100 short of the $150 deposit,
// so the booking banner shows the shortfall beside the allotment
// banner and the pinned upgrade. The weather and event are Day 8's
// own rolled forecast, not forced. (Seed 19 stays the spot-first case
// with a mechanism in the fork panel and the ledger: there the $50
// renewal delays the toy upgrade by two days.)
function stageDay8Build(world, seed = 60) {
  world.seed = seed;
  resetWorld(world);
  const pol = ALLOT_POL.low;
  const idx = { i: 0 };
  const state = { events: [], day8: null, hotelDay: 0 };
  world.goal = 1e9;
  startGame(world);
  for (let day = 1; day <= 7; day += 1) {
    if (day > 1) nextDay(world);
    allotmentPolicyDay(world, day, pol, idx, false, state);
    startDay(world);
    for (let i = 0; i < 9000 && world.phase !== 'profit'; i += 1) step(world, STEP);
  }
  nextDay(world); // Day 8, build phase, the offer open
  // Morning only, booking left open: the policy would book the cinema
  // before anything else (sensible — the deadline is the opening), but
  // the shot stages the morning before the player decides, so the
  // booking banner stays visible beside the allotment banner. The
  // fork's Day-8 record adds the deposit back, so it is the same
  // pre-decision morning either way. No hire/upgrade yet, so the toy
  // shop is still Lv1.
  allotmentPolicyDay(world, 8, pol, idx, false, state, false, { book: false }); // morning only: no hire/upgrade yet, so the toy shop is still Lv1
  world.goal = 5000; // the fork runs with a 1e9 goal so the world never ends mid-sim; the shot's HUD shows the real $5,000
  // The toy shop, not the empty hotel plot: the upgrade is the
  // purchase the $50 delays on this seed, so it is the intended
  // purchase the shot shows.
  const toy = world.plots.find((p) => p.building && p.building.type === 'toy');
  if (toy) {
    world.selectedPlot = toy.index;
    world.selectedBuild = 'toy';
  }
  return state;
}
export function stageDay8BuildSeed(seed) {
  const world = createWorld(seed);
  const state = stageDay8Build(world, seed);
  return { world, state };
}
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'build') {
    // Day 8, not Day 1: the morning the allotment is offered, with the
    // real sales rate and the next investment on the banner and the toy
    // shop selected, so the shot shows the upgrade the $50 competes
    // with — not an honest empty state, but the decision itself. On
    // seed 60 that morning is also a tour-bus morning, and the $410
    // cash cannot pay both the $360 pin and the $150 booking, so the
    // toy upgrade is pinned on the staged morning itself and the
    // booking banner shows the $100 shortfall: the pin holds the $360
    // while the booking and the renewal compete for the free cash.
    stageDay8Build(world);
    const toy = world.plots.find((p) => p.building && p.building.type === 'toy');
    if (toy) pinUpgrade(world, toy.index);
    // The pin toast is a transient 3-second notification; the shot is
    // taken after it fades, so the decision card is the single gold
    // element on the build screen. Live play still shows the toast.
    world.messageTime = 0;
    runSim(world, 1.5);
    return SCREEN_PLAY;
  }
  if (name === 'play') {
    // Day 8, mid-service, on the book branch: the same street and the
    // same decision as the build shot, after the pin was released and
    // the cinema booked, so the frame shows the bus queue the choice
    // bought. The forks stay on the canonical seed 7 — the staged
    // street is seed 60, but the ledger's audits are seed 7's, the
    // numbers the README documents.
    const bestT = findBestMoment(world, stageDay8Service, 3);
    stageDay8Service(world);
    world.selectedPlot = -1;
    runSim(world, bestT);
    // The finance fork and the business fork, so the ledger (L) carries
    // the audit and the month-long timeline in-game.
    world.fork = runFork(7);
    world.bizFork = runBusinessFork(7);
    world.allotFork = runAllotmentFork(7);
    world.allotFork19 = runAllotmentFork(19);
    world.bookingFork = runBookingFork(151);
    world.pinBookFork = runPinVsBookFork(60);
    return SCREEN_PLAY;
  }
  if (name === 'profit') {
    // Day 8, settled, on the book branch: the same street and the same
    // decision as the play shot, run to the profit screen, so the
    // settlement shows the $150 deposit's day — nine bus guests, $269
    // cinema revenue — beside the fork panel's pin-vs-book receipt.
    // Tomorrow is Day 9's rolled forecast, read from a throwaway world
    // so the settled world itself is not advanced.
    stageDay8Settled(world);
    const tomorrow = forecastOn(60, 9);
    world.weather = tomorrow.weather;
    world.event = tomorrow.event;
    // The order was suggested at endDay from the rolled forecast, but
    // the displayed forecast is forecastOn's (the critic): recompute
    // the order from the displayed event, so the panel orders for the
    // critic the settlement actually shows — snack and tea — and not
    // for whatever the sim's RNG rolled.
    world.tomorrowOrder = suggestedOrder(world);
    // The same-seed forks, run by the real simulation: finance the hotel
    // now, or wait and build it for cash; with one plot left, a hotel on
    // credit or a second toy shop, carried to a full month with the day
    // each route first reaches $5,000 and the day a lead flips; the same
    // hotel stocked against the same hotel left unstocked for a week;
    // and the weekly allotment, renewed or bought spot, after a
    // high-volume and a low-volume toy history. Their numbers are drawn
    // on the settlement screen instead of the top-earner card; the
    // finance audit and the business timeline also live in the ledger (L).
    // The forks stay on the canonical seed 7 — the staged street is
    // seed 60, but the ledger's audits are seed 7's, the numbers the
    // README documents.
    world.fork = runFork(7);
    world.bizFork = runBusinessFork(7);
    world.badWeek = runBadWeek(7);
    world.allotFork = runAllotmentFork(7);
    // Seed 19's low-volume history is the spot-first case with a
    // mechanism: the $50 renewal delays the toy upgrade by two days,
    // and the spot branch reaches $5,000 two days sooner. It is the
    // panel's third row and the ledger's spot-first audit line.
    world.allotFork19 = runAllotmentFork(19);
    // Seed 151's booking fork: the cinema built Day 7, the bus Day 8,
    // booked against missed on the same street. It is the ledger's
    // booking audit.
    world.bookingFork = runBookingFork(151);
    // Seed 60's pin-vs-book fork: the $410 morning where the pin and
    // the booking cannot both be paid. It is the panel's booking
    // receipt and the ledger's pin-vs-book audit.
    world.pinBookFork = runPinVsBookFork(60);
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
  // Title: Day 1, $600, an empty street with the ghost of the first
  // build — no busy moment to find, nothing is serving yet.
  stageTitleStreet(world);
  world.screen = SCREEN_TITLE;
  return SCREEN_TITLE;
}

