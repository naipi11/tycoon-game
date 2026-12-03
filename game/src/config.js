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
export const BUILDINGS = {
  snack: {
    key: 'snack', name: 'Snack Stall', short: 'SNACK', chinese: '小吃摊',
    cost: 150, price: 6, serveTime: 3.0, capacity: 2, upkeep: 8,
    appeal: 2, color: '#e4572e', roof: '#c1440e', sign: '#ffd166',
    blurb: 'Cheap, fast, always busy.',
  },
  tea: {
    key: 'tea', name: 'Tea House', short: 'TEA', chinese: '茶馆',
    cost: 300, price: 10, serveTime: 4.0, capacity: 3, upkeep: 16,
    appeal: 3, color: '#2e933c', roof: '#1d6b28', sign: '#d8f3dc',
    blurb: 'Slow sips, steady coins.',
  },
  toy: {
    key: 'toy', name: 'Toy Shop', short: 'TOY', chinese: '玩具店',
    cost: 500, price: 16, serveTime: 4.5, capacity: 3, upkeep: 26,
    appeal: 4, color: '#7b2fbe', roof: '#5a1f8f', sign: '#e0aaff',
    blurb: 'Kids drag parents in.',
  },
  cinema: {
    key: 'cinema', name: 'Cinema', short: 'CINEMA', chinese: '影院',
    cost: 950, price: 22, serveTime: 6.0, capacity: 6, upkeep: 48,
    appeal: 6, color: '#274690', roof: '#16294f', sign: '#8ecae6',
    blurb: 'Big crowds, big tickets.',
  },
  hotel: {
    key: 'hotel', name: 'Lantern Hotel', short: 'HOTEL', chinese: '旅馆',
    cost: 1600, price: 40, serveTime: 7.0, capacity: 4, upkeep: 85,
    appeal: 7, color: '#b7791f', roof: '#7f5612', sign: '#ffe8a3',
    blurb: 'Guests pay, then stay.',
  },
};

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

// Plot positions on the street: two rows of three, doors facing the sidewalk.
export const PLOTS = [
  { x: 120, y: 150, w: 200, h: 150 },
  { x: 540, y: 150, w: 200, h: 150 },
  { x: 960, y: 150, w: 200, h: 150 },
  { x: 120, y: 360, w: 200, h: 150 },
  { x: 540, y: 360, w: 200, h: 150 },
  { x: 960, y: 360, w: 200, h: 150 },
];
export const SIDEWALK_Y = 548;
export const STREET_Y = 560;
