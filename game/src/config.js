// Lantern Market Tycoon — tuning, building catalogue, weather and events.
// Every number the economy runs on lives here, so the balance can be read
// (and re-tuned) in one place. All money is in dollars, all times in seconds.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export const START_MONEY = 600;
export const GOAL_MONEY = 5000;
export const LAST_DAY = 30;
export const DAY_LENGTH = 42; // seconds of street time in one trading day
export const PLOT_COUNT = 6;
export const MAX_LEVEL = 3;
export const MAX_STAFF_PER_BUILDING = 2;
export const DAILY_WAGE = 45;
export const HIRE_FEE = 20;

// A building type: what it costs, what one served customer pays, how long a
// visit takes, how many visitors it can hold at once, and its daily upkeep.
// Stock: every sale consumes one unit from the shelf. unitCost is what one
// unit costs to order; perishable stock (food and drink) spoils overnight,
// the rest keeps. A new shop opens with capacity x 5 units on its shelves.
export const BUILDINGS = {
  snack: {
    key: 'snack', name: 'Snack Stall', short: 'SNACK', chinese: '小吃摊',
    cost: 150, price: 7, serveTime: 3.0, capacity: 2, upkeep: 8,
    appeal: 2, color: '#e4572e', roof: '#c1440e', sign: '#ffd166',
    unitCost: 1, perishable: true,
    blurb: 'Cheap, fast, always busy.',
  },
  tea: {
    key: 'tea', name: 'Tea House', short: 'TEA', chinese: '茶馆',
    cost: 300, price: 12, serveTime: 4.0, capacity: 3, upkeep: 16,
    appeal: 3, color: '#2e933c', roof: '#1d6b28', sign: '#d8f3dc',
    unitCost: 2, perishable: true,
    blurb: 'Slow sips, steady coins.',
  },
  toy: {
    key: 'toy', name: 'Toy Shop', short: 'TOY', chinese: '玩具店',
    cost: 450, price: 20, serveTime: 4.5, capacity: 3, upkeep: 26,
    appeal: 4, color: '#7b2fbe', roof: '#5a1f8f', sign: '#e0aaff',
    unitCost: 3, perishable: false,
    blurb: 'Kids drag parents in.',
  },
  cinema: {
    key: 'cinema', name: 'Cinema', short: 'CINEMA', chinese: '影院',
    cost: 750, price: 26, serveTime: 14.0, capacity: 6, upkeep: 48,
    appeal: 6, color: '#274690', roof: '#16294f', sign: '#8ecae6',
    unitCost: 4, perishable: false,
    blurb: 'Big crowds, big tickets.',
  },
  hotel: {
    key: 'hotel', name: 'Lantern Hotel', short: 'HOTEL', chinese: '旅馆',
    cost: 1200, price: 48, serveTime: 7.0, capacity: 4, upkeep: 85,
    appeal: 7, color: '#b7791f', roof: '#7f5612', sign: '#ffe8a3',
    unitCost: 7, perishable: false,
    blurb: 'Guests pay, then stay.',
  },
};

// Price tiers a manager sets per shop, between days: a discount fills the
// queue, a premium price thins it. The tradeoff is the forecast in action —
// premium on a festival day, discount before rain.
export const PRICE_TIERS = [
  { key: 'low', label: 'Low', priceMult: 0.8, appealMult: 1.3 },
  { key: 'normal', label: 'Normal', priceMult: 1, appealMult: 1 },
  { key: 'high', label: 'High', priceMult: 1.25, appealMult: 0.75 },
];
export const STOCK_PACK = 5; // units in one stock order
export const STARTER_STOCK = 6; // opening stock, times a shop's capacity
// A supplier deal: one payment up front buys three mornings of deliveries
// (5 units a day) at 20% off the spot price. Cheap for a busy shop — but
// cash is tied up, and perishable deliveries can spoil before they sell.
export const CONTRACT_DAYS = 3;
export const CONTRACT_PER_DAY = 5;
export const CONTRACT_DISCOUNT = 0.8;
// A bulk pack: when a toy craze is coming, the supplier offers one day
// only a big toy delivery at a third off spot. It is the cash the
// financing decision competes with — a hotel on credit can leave the
// shelf empty on the one day toys would have flown off it.
export const BULK_PACK_SHOP = 'toy';
export const BULK_PACK_UNITS = 15;
export const BULK_PACK_UNIT_PRICE = 2; // spot is 3, so the pack saves $15
export function bulkPackPrice() { return BULK_PACK_UNITS * BULK_PACK_UNIT_PRICE; }
export function bulkPackSaving(world) { return BULK_PACK_UNITS * (spotToyPrice(world) - BULK_PACK_UNIT_PRICE); }
// A cinema booking: when a tour bus is the day about to open, the
// player may pay a deposit to reserve the cinema for the bus, before the
// market opens. A cinema that was not booked cannot serve that bus —
// the bus is a pre-booked group, and its guests only go to a cinema
// that was reserved. The deposit is the binding part: once paid it is
// spent, whether the bus fills the seats or not.
export const BOOKING_SHOP = 'cinema';
export const BOOKING_DEPOSIT = 150;
// A pinned upgrade: the player may pin one shop's next upgrade (V),
// and the upgrade's cost is held aside — other spending cannot touch
// it. The pin is the player's choice of which investment the month's
// offers put at risk, and it binds until the upgrade is bought or the
// pin is moved.
export const PIN_KEY = 'v';
// locked price, while the spot price for toy units rises with the
// player's own spot orders. A street that sells a lot of toys makes its
// next restock expensive — so locking supply is worth more the busier
// the toy counter is, and the same cash could staff or upgrade another
// shop instead. The offer renews every 7 days (Days 1, 8, 15, 22, 29)
// and lasts until the day opens.
export const ALLOTMENT_SHOP = 'toy';
export const ALLOTMENT_UNITS = 20;
export const ALLOTMENT_UNIT_PRICE = 2.5; // locked, whatever spot does
export const ALLOTMENT_DAYS = 7;
export function allotmentPrice() { return ALLOTMENT_UNITS * ALLOTMENT_UNIT_PRICE; }
// The spot price for toy units: $3 base, +$0.05 per toy unit ordered on
// the spot market in the trailing 7 days ($1 per 20 units), rounded to
// the nearest dollar, capped at $10. So 30 units ordered gives $5 and 10
// units gives $4. Spot orders are what raise it — the bulk pack and the
// allotment are locked-price purchases and do not. Whole dollars, so
// every receipt still adds up.
export const SPOT_TOY_BASE = 3;
export const SPOT_TOY_PER_UNIT = 0.05;
export const SPOT_TOY_CAP = 10;
export function spotToyPrice(world) {
  const since = world.day - ALLOTMENT_DAYS;
  const units = (world.toySpotOrders || []).filter((o) => o.day > since).reduce((s, o) => s + o.units, 0);
  return Math.min(SPOT_TOY_CAP, Math.round(SPOT_TOY_BASE + SPOT_TOY_PER_UNIT * units));
}
// Building on credit: 40% down, then ten equal daily installments; the
// credit price is the cash price plus 25%, rounded to the nearest $10 so
// the installments come out even. A hotel now can mean an empty shelf
// tomorrow — the financing decision.
export const CREDIT_DEPOSIT = 0.4;
export const CREDIT_MARKUP = 1.25;
export const CREDIT_DAYS = 10;
// Cash kept on hand before an upgrade, by the sensible-play policy
// (and by the banner's next-investment estimate): the game lets the
// player upgrade whenever they hold the cost, but a plan that spends
// down to the last dollar cannot restock tomorrow.
export const UPGRADE_BUFFER = 600;

export const BUILD_ORDER = ['snack', 'tea', 'toy', 'cinema', 'hotel'];

// Price and capacity growth per upgrade level, and what an upgrade costs.
export function upgradeCost(def, level) {
  return Math.round(def.cost * 0.8);
}
export function priceAt(def, level) {
  return Math.round(def.price * (1 + 0.35 * (level - 1)));
}
export function capacityAt(def, level) {
  return def.capacity + (level - 1);
}
export function appealAt(def, level) {
  return def.appeal + (level - 1);
}

// Weather: how it moves footfall, and the line the HUD shows.
export const WEATHERS = {
  sunny: { label: 'Sunny', mult: 1.2, icon: '☀', blurb: 'Clear skies, busy streets.' },
  cloudy: { label: 'Cloudy', mult: 1.0, icon: '☁', blurb: 'An ordinary market day.' },
  rainy: { label: 'Rainy', mult: 0.65, icon: '☂', blurb: 'Rain keeps shoppers home.' },
  festival: { label: 'Festival', mult: 1.6, icon: '✦', blurb: 'Lantern festival! Crowds pour in.' },
};
export const WEATHER_KEYS = ['sunny', 'cloudy', 'rainy', 'festival'];

// One-day events. Each names the buildings it touches and the multiplier it
// applies to their prices or to footfall for that day.
export const EVENTS = [
  { key: 'none', label: 'Quiet day', blurb: 'Nothing special on the street.', footfall: 1, priceMult: 1, types: null },
  { key: 'critic', label: 'Food critic in town!', blurb: 'Snack stalls and tea houses charge double today.', footfall: 1.15, priceMult: 2, types: ['snack', 'tea'] },
  { key: 'tourbus', label: 'Tour bus arrives', blurb: 'A busload of visitors floods the market.', footfall: 1.5, priceMult: 1, types: null },
  { key: 'blackout', label: 'Power cut', blurb: 'The cinema and hotel run at half speed today.', footfall: 0.9, priceMult: 1, types: ['cinema', 'hotel'], slowMult: 2 },
  { key: 'toycraze', label: 'Toy craze', blurb: 'Every child wants a toy today.', footfall: 1.1, priceMult: 1.8, types: ['toy'] },
  { key: 'heatwave', label: 'Heatwave', blurb: 'Everyone wants cold tea.', footfall: 1.1, priceMult: 1.6, types: ['tea'] },
];

// Customer look: palette of coats and a few first names for the ledger.
export const CUSTOMER_COATS = ['#e63946', '#4361ee', '#f4a261', '#2a9d8f', '#e07a5f', '#8338ec', '#ffbe0b', '#06d6a0'];
export const CUSTOMER_NAMES = ['Mia', 'Leo', 'Nina', 'Omar', 'Ivy', 'Kai', 'Rosa', 'Ben', 'Ada', 'Tom', 'Lulu', 'Max'];
export const STAFF_NAMES = ['Pip', 'June', 'Ash', 'Bo', 'Wren', 'Kit', 'Sol', 'May'];

// Plot positions on the street: one row of six, doors facing the walkway
// below. The walkway (queues + strollers) sits between the shop fronts and
// the road, so a queue is always read against its own shop.
export const PLOTS = [
  { x: 14, y: 200, w: 196, h: 160 },
  { x: 224, y: 200, w: 196, h: 160 },
  { x: 434, y: 200, w: 196, h: 160 },
  { x: 644, y: 200, w: 196, h: 160 },
  { x: 854, y: 200, w: 196, h: 160 },
  { x: 1064, y: 200, w: 196, h: 160 },
];
export const SIDEWALK_Y = 478;
export const STREET_Y = 520;
