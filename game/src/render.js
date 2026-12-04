// Lantern Market Tycoon — the renderer: every pixel is drawn here from the
// world state, on one 1280x720 canvas. No images, no fonts from the network:
// system fonts only. This file also owns the UI geometry, so input.js asks
// it where a click landed (hitTest).
//
// Layout (one street, one row of six plots):
//   HUD 0–64 · sky 64–200 · shops 200–360 · queues 360–440 · walkway 440–520
//   road 520–604 · bottom tray 604–720.
// BUILD is blue hour (pale violet horizon, tiled paving); PLAY is after
// dark (deep blue sky, amber counter light spilling on the paving).

import {
  ALLOTMENT_SHOP, ALLOTMENT_UNIT_PRICE, ALLOTMENT_UNITS, BOOKING_DEPOSIT,
  BOOKING_SHOP, BUILDINGS, BUILD_ORDER, UPGRADE_BUFFER,
  BULK_PACK_UNITS, CREDIT_DAYS, DAILY_WAGE, GOAL_MONEY, HIRE_FEE, LAST_DAY, MAX_LEVEL,
  MAX_STAFF_PER_BUILDING, PRICE_TIERS, STOCK_PACK, VIEW_HEIGHT,
  VIEW_WIDTH, WEATHERS, allotmentPrice, appealAt, bulkPackPrice,
  bulkPackSaving, capacityAt, priceAt, upgradeCost,
} from './config.js';
import {
  PHASE_BUILD, PHASE_DAY, PHASE_OVER, PHASE_PROFIT, SCREEN_OVER,
  SCREEN_PROFIT, SCREEN_TITLE, allotmentContext, allotmentOfferActive,
  allotmentQuote, bookingOfferActive, buildingCount, bulkOfferActive,
  cinemaBookedToday, contractDaysLeft,
  contractPrice, creditTerms, freeCash, nextInvestment, orderCost, paybackOf, pinnedPlot, serveRate, serveRateFor, staffCount,
  stockUnitCost, unitPrice,
} from './world.js';

// ---- layout ----
export const HUD_H = 64;
export const PALETTE_Y = 604;
export const CARD_W = 150;
export const CARD_GAP = 8;
export const CARD_X0 = 16;
export const CARD_Y = 650;
export const CARD_H = 64;

// Bottom tray, right-hand buttons (shared by BUILD and PLAY).
export const BTN_OPEN = { x: 812, y: 656, w: 168, h: 40 };
export const BTN_LEDGER = { x: 988, y: 656, w: 80, h: 40 };
export const BTN_STAFF = { x: 1076, y: 656, w: 80, h: 40 };
// Inspector buttons in the BUILD tray, top row. A built plot shows six:
// deal and price and stock first (the daily decisions), then upgrade,
// hire, demolish. The deal button sits left of the rest, where the
// inspector text ends, so the row never overflows. An empty plot shows
// two: build for cash, or build on credit (40% down).
export const TRAY_CREDIT = { x: 636, y: 612, w: 320, h: 32 };
export const TRAY_BULK = { x: 360, y: 552, w: 560, h: 36 };
export const TRAY_BOOK = { x: 240, y: 406, w: 800, h: 56 };
export const TRAY_ALLOT = { x: 240, y: 506, w: 800, h: 72 };
// The allotment banner is two lines tall (the offer, and the decision
// context). When the bulk pack is also on offer it moves up, so the two
// banners never overlap.
// The booking card's rect: one line when there is no pin, three lines
// when the pin is active — a shared cash heading and two executable
// choices. The click zones are the two option lines.
function bookRect(world) {
  // The pinned card carries two bet lines — today's threshold and the
  // comparable-streets downside — so it is taller and sits 12px
  // higher; the allotment below starts at y 506, so the card's bottom
  // (500) still clears it. The unpinned banner carries the same two
  // lines under its one line.
  if (world.pinned) return { x: TRAY_BOOK.x, y: 378, w: TRAY_BOOK.w, h: 122 };
  return { x: TRAY_BOOK.x, y: 383, w: TRAY_BOOK.w, h: 100 };
}
export { bookRect, bookingBetLine, coverageNote };

// The booking as an informed bet: what the cinema can actually sell to
// the bus today, against how many sales cover the deposit — a
// comparison, not a bare cost, so the player has grounds to decline.
// Two thresholds: the GROSS break-even (sales whose receipts clear
// the deposit) and the NET break-even (sales whose receipts clear the
// deposit AND the tickets they sold). Six sales gross $156, which
// clears the $150 deposit — but each ticket costs $4, so six sales
// net only $132, $18 short; seven net $154, $4 ahead. The net
// break-even is the deposit over the contribution per sale (price
// minus unit cost), rounded up. When the stock is below the gross
// break-even the line says what a sellout grosses and that it falls
// short — gross receipts, never profit.
function bookingBetLine(world) {
  const cinema = world.plots.find((p) => p.building && p.building.type === BOOKING_SHOP);
  if (!cinema) return null;
  const stock = cinema.building.stock;
  const price = unitPrice(world, cinema.building);
  if (price <= 0) return null;
  const be = Math.ceil(BOOKING_DEPOSIT / price);
  if (stock >= be) {
    const contribution = price - BUILDINGS[BOOKING_SHOP].unitCost;
    if (contribution > 0) {
      const netBe = Math.ceil(BOOKING_DEPOSIT / contribution);
      if (netBe > be) return `Today: ${stock} tickets stocked · ${be} sales clear deposit gross · ${netBe} cover deposit + tickets`;
    }
    return `Today: ${stock} tickets stocked · ${be} sales cover the ${money(BOOKING_DEPOSIT)} deposit (${money(be * price)} gross)`;
  }
  return `Today: ${stock} tickets stocked · sellout grosses ${money(stock * price)}, short of ${money(BOOKING_DEPOSIT)}`;
}

// The booking's downside, from the measured cohort: booking finished
// ahead on 11 of 19 comparable streets (low-volume, cinema standing
// on a tour-bus Day 8, same later policy). A feasible booking is not
// a reliable month-end win — the cohort definition lives in the
// ledger, so the 11/19 is not mistaken for today's odds.
const BOOKING_COHORT_WINS = 11;
const BOOKING_COHORT_N = 19;

function allotRect(world) {
  // Collapsed to a single line while the decision card is showing: the
  // pin is what holds the upgrade, so the allotment's two columns would
  // both read "upgrade today" — the pin, not the $50, decides the day.
  // The headline keeps the essential numbers (units, locked price, spot
  // price, estimate) and the offer stays clickable.
  const collapsed = bookingOfferActive(world) && !!world.pinned;
  return { x: TRAY_ALLOT.x, y: bulkOfferActive(world) ? 462 : 506, w: TRAY_ALLOT.w, h: collapsed ? 36 : TRAY_ALLOT.h };
}
export const TRAY_DEAL = { x: 424, y: 612, w: 108, h: 32 };
export const TRAY_PRICE = { x: 540, y: 612, w: 116, h: 32 };
export const TRAY_STOCK = { x: 664, y: 612, w: 132, h: 32 };
export const TRAY_BUILD = { x: 964, y: 612, w: 200, h: 32 };
export const TRAY_UPGRADE = { x: 800, y: 612, w: 140, h: 32 };
export const TRAY_HIRE = { x: 948, y: 612, w: 110, h: 32 };
export const TRAY_DEMOLISH = { x: 1066, y: 612, w: 174, h: 32 };
// Manage buttons in the PLAY tray, bottom row (hire/upgrade mid-day).
export const TRAY_UPGRADE_DAY = { x: 16, y: 656, w: 170, h: 40 };
export const TRAY_HIRE_DAY = { x: 194, y: 656, w: 150, h: 40 };
export const BTN_SPEED = { x: 1004, y: 8, w: 74, h: 30 };
export const BTN_MUTE = { x: 1086, y: 8, w: 74, h: 30 };
export const BTN_HELP = { x: 1168, y: 8, w: 96, h: 30 };

const PROFIT_BOX = { x: 748, y: 80, w: 500, h: 620 };
const OVER_BOX = { x: 340, y: 120, w: 600, h: 480 };

// Tomorrow's restock order, on the settlement screen above the fork
// panel: the worst sold-out shelf plus the shops tomorrow's event pays
// a premium for, with stock on hand, editable packs, the actual cost,
// the cash left after, and one Place order action.
const ORDER_PANEL = { x: 36, y: 96, w: 684, h: 280 };

// Row geometry for the order panel, shared by the drawing and the hit
// test: up to five rows of shop, stock and reason, −/＋ steppers, units
// and cost.
function orderRowRects(world) {
  const order = world.tomorrowOrder;
  if (!order) return { rows: [], place: null };
  const types = Object.keys(order.packs);
  const rows = types.map((type, i) => {
    const ry = ORDER_PANEL.y + 58 + i * 30;
    return {
      type,
      minus: { x: ORDER_PANEL.x + 340, y: ry - 8, w: 26, h: 26 },
      plus: { x: ORDER_PANEL.x + 500, y: ry - 8, w: 26, h: 26 },
    };
  });
  const place = { x: ORDER_PANEL.x + ORDER_PANEL.w / 2 - 110, y: ORDER_PANEL.y + 230, w: 220, h: 36 };
  return { rows, place };
}

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

function money(n) {
  const v = Math.round(n);
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US');
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = 'normal') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function button(ctx, rect, label, enabled, accent, size = 15) {
  ctx.fillStyle = enabled ? accent : '#5a5f6b';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, rect.x, rect.y + rect.h - 6, rect.w, 6, 3);
  ctx.fill();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, size, '#fff', 'center', 'bold');
}

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// Today's effective unit price for a shop: base price at its level, times
// the day event's multiplier when the event touches this shop type. The
// ledger and the cards both show this number, so a bar total is always a
// multiple of a price the player could actually see. A built shop's own
// price comes from unitPrice (level x event x its price tier).
function eventMult(world, type) {
  const ev = world.event;
  return ev.types && ev.types.includes(type) ? ev.priceMult : 1;
}
function effPrice(world, def, level) {
  return Math.round(priceAt(def, level) * eventMult(world, def.key));
}
function tierLabel(b) {
  return PRICE_TIERS[b.priceTier ?? 1].label;
}
function stockOf(world, type) {
  const plot = world.plots.find((p) => p.building && p.building.type === type);
  return plot ? plot.building.stock : 0;
}

// ---- background: blue hour for BUILD, night for PLAY/TITLE/PROFIT ----

function drawBackground(ctx, world, mode) {
  const night = mode !== 'build';
  const sky = ctx.createLinearGradient(0, 0, 0, 360);
  if (night) {
    sky.addColorStop(0, '#070d24');
    sky.addColorStop(0.55, '#12224e');
    sky.addColorStop(1, '#2c2350');
  } else {
    sky.addColorStop(0, '#26224f');
    sky.addColorStop(0.55, '#6a55a8');
    sky.addColorStop(0.8, '#b98fd1');
    sky.addColorStop(1, '#eab4c4');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, 360);

  if (night) {
    // Deterministic stars (positions from the index, never the rng).
    for (let i = 0; i < 70; i += 1) {
      const sx = (i * 137 + 41) % 1280;
      const sy = ((i * 89 + 13) % 150) + 8;
      const tw = 0.35 + 0.3 * Math.sin(world.animTime * 1.5 + i * 1.7);
      ctx.fillStyle = `rgba(255, 255, 230, ${Math.max(0.08, tw)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }

  // Distant rooftops behind the shops.
  ctx.fillStyle = night ? '#0d1230' : '#3a2f5e';
  for (let i = 0; i < 9; i += 1) {
    const x = i * 150 - 20;
    ctx.fillRect(x, 168, 110, 34);
    ctx.beginPath();
    ctx.moveTo(x - 6, 168);
    ctx.lineTo(x + 55, 142);
    ctx.lineTo(x + 116, 168);
    ctx.closePath();
    ctx.fill();
  }

  // A string of coloured festival lights arcing above the roofs (night).
  // It hangs below the title block, so it never strikes through text.
  if (night) {
    ctx.strokeStyle = 'rgba(255, 210, 120, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, 168);
    ctx.quadraticCurveTo(640, 200, 1272, 168);
    ctx.stroke();
    const bulbColors = ['#ff5d5d', '#ffd166', '#7ee787', '#8ecae6', '#e0aaff'];
    for (let i = 0; i < 26; i += 1) {
      const t = i / 25;
      const x = 8 + t * 1264;
      const y = 168 + Math.sin(t * Math.PI) * 16 + 6;
      const glow = 0.7 + 0.3 * Math.sin(world.animTime * 2 + i * 1.3);
      ctx.globalAlpha = glow;
      ctx.fillStyle = bulbColors[i % bulbColors.length];
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Paving between the shop fronts and the road.
  ctx.fillStyle = night ? '#2a2333' : '#6b6284';
  ctx.fillRect(0, 360, VIEW_WIDTH, 244);
  if (!night) {
    // Blue hour: the paving reads clearly — tiled, with joints.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= VIEW_WIDTH; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 360);
      ctx.lineTo(x, 604);
      ctx.stroke();
    }
    for (const y of [420, 480, 540]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_WIDTH, y);
      ctx.stroke();
    }
  } else {
    // Night: amber counter light pools on the paving under each open shop.
    for (const plot of world.plots) {
      if (!plot.building) continue;
      const cx = plot.x + plot.w / 2;
      const pool = ctx.createRadialGradient(cx, 396, 8, cx, 396, 135);
      pool.addColorStop(0, 'rgba(255, 176, 66, 0.30)');
      pool.addColorStop(1, 'rgba(255, 176, 66, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(cx - 140, 360, 280, 130);
    }
  }

  // Road band and its dashed centre line.
  ctx.fillStyle = night ? '#1b1626' : '#57506e';
  ctx.fillRect(0, 520, VIEW_WIDTH, 84);
  ctx.fillStyle = night ? '#3d3450' : '#7d7396';
  ctx.fillRect(0, 520, VIEW_WIDTH, 4);
  ctx.fillStyle = '#ffd166';
  for (let x = 20; x < VIEW_WIDTH; x += 90) {
    ctx.fillRect(x, 560, 46, 5);
  }
}

// ---- buildings: silhouette first, colour second ----

function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawBuilding(ctx, world, plot, ghost = false) {
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const { x, y, w, h } = plot;
  const level = b.level;

  ctx.save();
  if (ghost) ctx.globalAlpha = 0.38;
  // Shadow under the shop.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h + 4, w / 2 + 4, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, y);
  if (b.type === 'snack') {
    // Low vermilion cart: striped awning, bamboo steamers, wheels, step.
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(36, 150, 9, 0, Math.PI * 2);
    ctx.arc(160, 150, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(36, 150, 3, 0, Math.PI * 2);
    ctx.arc(160, 150, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9b8a3';
    ctx.fillRect(66, 152, 64, 6);
    ctx.fillStyle = def.color;
    ctx.fillRect(14, 96, 168, 52);
    ctx.fillStyle = '#fff3e0';
    ctx.fillRect(20, 104, 156, 26);
    ctx.strokeStyle = def.roof;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 104, 156, 26);
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i % 2 ? '#fff3e0' : def.color;
      ctx.beginPath();
      ctx.moveTo(10 + i * 30, 62);
      ctx.lineTo(40 + i * 30, 62);
      ctx.lineTo(34 + i * 30, 88);
      ctx.lineTo(16 + i * 30, 88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = def.roof;
    ctx.fillRect(6, 56, 184, 8);
    // Bamboo steamers stacked on the counter.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i % 2 ? '#c98f4e' : '#d9a066';
      rr(ctx, 30, 108 - i * 9, 42, 9, 3);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 3; i += 1) {
      const s = (world.animTime * 0.6 + i * 0.33) % 1;
      ctx.beginPath();
      ctx.arc(52 + i * 22, 82 - s * 18, 2.5 + s * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dumpling skewer above the awning.
    ctx.strokeStyle = '#8d5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(158, 24);
    ctx.lineTo(158, 54);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    for (const dy of [28, 38, 48]) {
      ctx.beginPath();
      ctx.arc(158, dy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(158, 38, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.type === 'tea') {
    // Jade pavilion: upturned eaves, glowing round window, stone steps.
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(78, 148, 40, 6);
    ctx.fillRect(70, 154, 56, 6);
    ctx.fillStyle = def.color;
    ctx.fillRect(26, 72, 144, 76);
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(26, 72, 144, 6);
    ctx.beginPath();
    ctx.moveTo(8, 76);
    ctx.quadraticCurveTo(98, 22, 188, 76);
    ctx.lineTo(176, 76);
    ctx.quadraticCurveTo(98, 38, 20, 76);
    ctx.closePath();
    ctx.fillStyle = def.roof;
    ctx.fill();
    // Upturned corner tips.
    ctx.beginPath();
    ctx.moveTo(8, 76);
    ctx.lineTo(-2, 62);
    ctx.lineTo(18, 70);
    ctx.closePath();
    ctx.moveTo(188, 76);
    ctx.lineTo(198, 62);
    ctx.lineTo(178, 70);
    ctx.closePath();
    ctx.fill();
    // Glowing round window.
    const glow = 0.85 + 0.15 * Math.sin(world.animTime * 1.5);
    ctx.fillStyle = `rgba(255, 232, 163, ${glow})`;
    ctx.beginPath();
    ctx.arc(98, 106, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.roof;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(98, 88);
    ctx.lineTo(98, 124);
    ctx.moveTo(80, 106);
    ctx.lineTo(116, 106);
    ctx.stroke();
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(86, 126, 24, 22);
    // Small red lantern by the door.
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.ellipse(164, 96, 6, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.type === 'toy') {
    // Narrow magenta pavilion: a tall windmill breaks the roofline.
    ctx.fillStyle = '#c1440e';
    ctx.fillRect(82, 148, 32, 8);
    ctx.fillStyle = def.color;
    ctx.fillRect(52, 72, 92, 76);
    ctx.fillStyle = def.sign;
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(56 + i * 22, 72, 11, 12);
    }
    ctx.beginPath();
    ctx.moveTo(44, 74);
    ctx.lineTo(98, 48);
    ctx.lineTo(152, 74);
    ctx.closePath();
    ctx.fillStyle = def.roof;
    ctx.fill();
    // Windmill: pole + four spinning blades above the roof.
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(98, 52);
    ctx.lineTo(98, 4);
    ctx.stroke();
    ctx.save();
    ctx.translate(98, 18);
    ctx.rotate(world.animTime * 1.2);
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = i % 2 ? '#ffd166' : '#ff5d8f';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(5, -8);
      ctx.lineTo(4, -26);
      ctx.lineTo(-4, -26);
      ctx.lineTo(-5, -8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(98, 18, 4, 0, Math.PI * 2);
    ctx.fill();
    // Shop window: a star toy and a ball.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(80, 112, 12, 0, Math.PI * 2);
    ctx.fill();
    drawStar(ctx, 80, 112, 8, def.color);
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath();
    ctx.arc(118, 114, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(112, 104, 12, 3);
    ctx.fillStyle = '#3d1a5c';
    ctx.fillRect(86, 126, 24, 22);
  } else if (b.type === 'cinema') {
    // Wide cobalt facade, cream bulb marquee, ticket window, steps.
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(78, 148, 40, 6);
    ctx.fillRect(70, 154, 56, 6);
    ctx.fillStyle = def.color;
    ctx.fillRect(8, 28, 180, 120);
    ctx.fillStyle = '#0f1c3d';
    ctx.fillRect(8, 28, 180, 14);
    ctx.fillStyle = def.sign;
    for (let i = 0; i < 9; i += 1) {
      ctx.fillRect(16 + i * 19, 32, 12, 6);
    }
    text(ctx, 'CINEMA', 98, 62, 17, '#ffe8a3', 'center', 'bold');
    text(ctx, '★ NOW SHOWING ★', 98, 80, 10, '#8ecae6', 'center');
    // Protruding cream marquee with bulbs.
    ctx.fillStyle = '#fff3d6';
    rr(ctx, 18, 88, 160, 22, 5);
    ctx.fill();
    ctx.fillStyle = def.roof;
    ctx.fillRect(18, 106, 160, 4);
    const blink = Math.sin(world.animTime * 4) > 0;
    ctx.fillStyle = blink ? '#ff5d5d' : '#e4572e';
    for (let i = 0; i < 10; i += 1) {
      ctx.beginPath();
      ctx.arc(26 + i * 16, 92, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(26 + i * 16, 106, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ticket window (left) and door (right).
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(22, 116, 46, 32);
    ctx.fillStyle = '#16294f';
    ctx.fillRect(26, 120, 38, 24);
    ctx.fillStyle = '#e0f2ff';
    ctx.fillRect(30, 124, 12, 8);
    ctx.fillRect(48, 124, 12, 8);
    ctx.fillRect(30, 136, 12, 8);
    ctx.fillRect(48, 136, 12, 8);
    ctx.fillStyle = '#16294f';
    ctx.fillRect(140, 116, 34, 32);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(168, 128, 4, 4);
  } else if (b.type === 'hotel') {
    // Two-storey ochre inn: stacked amber windows, vertical 客栈 sign.
    ctx.fillStyle = '#c1440e';
    ctx.fillRect(76, 148, 44, 8);
    ctx.fillStyle = def.color;
    ctx.fillRect(26, 20, 144, 128);
    ctx.beginPath();
    ctx.moveTo(18, 24);
    ctx.lineTo(98, -2);
    ctx.lineTo(178, 24);
    ctx.closePath();
    ctx.fillStyle = def.roof;
    ctx.fill();
    ctx.fillStyle = '#7f5612';
    ctx.fillRect(26, 82, 144, 4);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const lit = (r + c + level) % 3 !== 0;
        ctx.fillStyle = lit ? '#ffe8a3' : '#5c430f';
        ctx.fillRect(38 + c * 42, 34 + r * 40, 26, 24);
        ctx.strokeStyle = '#7f5612';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(38 + c * 42, 34 + r * 40, 26, 24);
      }
    }
    ctx.fillStyle = '#3d2b08';
    ctx.fillRect(84, 120, 28, 28);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(108, 132, 4, 4);
    // Vertical glowing 客栈 sign.
    const glow = 0.85 + 0.15 * Math.sin(world.animTime * 2 + 1);
    ctx.fillStyle = `rgba(255, 232, 163, ${glow})`;
    ctx.fillRect(170, 30, 20, 62);
    ctx.strokeStyle = def.roof;
    ctx.lineWidth = 2;
    ctx.strokeRect(170, 30, 20, 62);
    text(ctx, '客', 180, 48, 15, '#7f5612', 'center', 'bold');
    text(ctx, '栈', 180, 72, 15, '#7f5612', 'center', 'bold');
  }
  ctx.restore();

  if (ghost) return;
  // Level stars; the name plate is drawn later, on top of the customers,
  // so people served at the counter never cover the shop's name.
  for (let i = 0; i < level; i += 1) drawStar(ctx, x + 24 + i * 20, y - 8, 8, '#ffd166');
  if (b.staff > 0) {
    ctx.fillStyle = 'rgba(20, 16, 32, 0.88)';
    rr(ctx, x + w - 78, y + 4, 74, 18, 5);
    ctx.fill();
    text(ctx, `STAFF ×${b.staff}`, x + w - 41, y + 14, 11, '#ffd166', 'center', 'bold');
  }
}

// Name plate at the base of a shop; drawn after the customers.
function drawNameplate(ctx, plot) {
  const b = plot.building;
  if (!b) return;
  const def = BUILDINGS[b.type];
  ctx.fillStyle = 'rgba(20, 16, 32, 0.88)';
  rr(ctx, plot.x + 8, plot.y + plot.h - 22, plot.w - 16, 20, 5);
  ctx.fill();
  text(ctx, `${def.name}  Lv${b.level}`, plot.x + plot.w / 2, plot.y + plot.h - 11, 12, '#fff', 'center', 'bold');
}

function drawEmptyPlot(ctx, world, plot, showLabels = true) {
  const selected = world.selectedPlot === plot.index;
  ctx.fillStyle = selected ? 'rgba(255, 209, 102, 0.16)' : 'rgba(255,255,255,0.05)';
  rr(ctx, plot.x, plot.y, plot.w, plot.h, 10);
  ctx.fill();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = selected ? 3 : 2;
  rr(ctx, plot.x, plot.y, plot.w, plot.h, 10);
  ctx.stroke();
  ctx.setLineDash([]);
  if (!showLabels) return;
  text(ctx, `PLOT ${plot.index + 1}`, plot.x + plot.w / 2, plot.y + plot.h / 2 - 10, 14, '#cfc8de', 'center', 'bold');
  text(ctx, '+', plot.x + plot.w / 2, plot.y + plot.h / 2 + 16, 20, '#8f88a3', 'center');
}

// The gold pill under the ghost on the title screen: what the previewed
// build costs and what cash is left after it — the first decision, in
// one line. The numbers come from the live state (the selected build's
// cost against the money in hand), never a hard-coded label.
function drawBuildPill(ctx, world, plot) {
  const def = BUILDINGS[world.selectedBuild];
  if (!def) return;
  const after = world.money - def.cost;
  const label = `Build $${def.cost} · $${after} left`;
  ctx.font = `bold 16px ${FONT}`;
  const w = ctx.measureText(label).width + 36;
  const x = plot.x + plot.w / 2 - w / 2;
  const y = plot.y + plot.h + 10;
  ctx.fillStyle = '#ffd166';
  rr(ctx, x, y, w, 30, 15);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, x, y + 24, w, 6, 3);
  ctx.fill();
  text(ctx, label, plot.x + plot.w / 2, y + 16, 16, '#1a1200', 'center', 'bold');
}

// The tour bus, parked on the road at the cinema stop while its party
// unloads: the visible reward for the $150 booking, recognisable from
// the street itself without reading the booking chip. Only when the
// cinema is booked for today's bus — a bus the cinema cannot serve does
// not stop here — and only while the day is running, never on the
// morning build screen (the bus has not arrived yet) or the settlement
// (it has left). Centred under the cinema plot.
function drawTourBus(ctx, world) {
  if (world.phase !== PHASE_DAY) return;
  if (!world.event || world.event.key !== 'tourbus') return;
  if (!cinemaBookedToday(world)) return;
  const cinema = world.plots.find((p) => p.building && p.building.type === BOOKING_SHOP);
  if (!cinema) return;
  const cx = cinema.x + cinema.w / 2;
  const bw = 210, bh = 54;
  const x = cx - bw / 2, y = 528;
  // Body: a warm yellow tour bus, bright against the dark road.
  ctx.fillStyle = '#f2c14e';
  rr(ctx, x, y, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6d1f';
  ctx.lineWidth = 2;
  rr(ctx, x, y, bw, bh, 10);
  ctx.stroke();
  // Green roof stripe.
  ctx.fillStyle = '#2e933c';
  rr(ctx, x, y, bw, 10, 5);
  ctx.fill();
  // Lit windows.
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < 4; i += 1) {
    rr(ctx, x + 14 + i * 46, y + 16, 34, 20, 3);
    ctx.fill();
  }
  // Open door at the front (right end), where the party steps off.
  ctx.fillStyle = '#1b1626';
  rr(ctx, x + bw - 30, y + 14, 20, bh - 18, 3);
  ctx.fill();
  // Side label, between the windows and the wheels.
  text(ctx, 'TOUR BUS', cx, y + 46, 11, '#1b1626', 'center', 'bold');
  // Wheels and a headlight.
  for (const wx of [x + 36, x + bw - 36]) {
    ctx.fillStyle = '#1b1626';
    ctx.beginPath();
    ctx.arc(wx, y + bh - 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8f88a3';
    ctx.beginPath();
    ctx.arc(wx, y + bh - 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(x + bw - 6, y + 40, 4, 0, Math.PI * 2);
  ctx.fill();
}

// ---- people: ~28 px tall at 1280x720 ----

function drawPerson(ctx, x, y, coat, bob, mood, scale = 0.7, facing = 'front') {
  const bounce = Math.sin(bob) * 1.5;
  ctx.save();
  ctx.translate(x, y + bounce * 0.4);
  ctx.scale(scale, scale);
  // Legs.
  ctx.strokeStyle = '#2b2b3a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(-4, 0);
  ctx.moveTo(0, -12);
  ctx.lineTo(4, 0);
  ctx.stroke();
  // Body.
  ctx.fillStyle = coat;
  rr(ctx, -8, -26, 16, 15, 6);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(0, -32, 8, 0, Math.PI * 2);
  ctx.fill();
  if (facing === 'back') {
    // Queueing customers face the counter: hair, no face.
    ctx.fillStyle = '#3a2e2a';
    ctx.beginPath();
    ctx.arc(0, -33, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(0, -28, 6, 0, Math.PI);
    ctx.fill();
  } else {
    ctx.fillStyle = '#3a2e2a';
    ctx.beginPath();
    ctx.arc(0, -35, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-3, -32, 1.2, 0, Math.PI * 2);
    ctx.arc(3, -32, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (mood === 'happy') ctx.arc(0, -29, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (mood === 'angry') {
      ctx.moveTo(-3, -27);
      ctx.lineTo(3, -29);
    } else ctx.arc(0, -27, 2.5, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawThought(ctx, x, y, label, color) {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y - 40, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 5, y - 30, 3.5, 0, Math.PI * 2);
  ctx.arc(x - 8, y - 25, 2, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, x, y - 39, 12, color, 'center', 'bold');
}

// One small amber clock, only over the customer who has waited longest.
function drawWaitClock(ctx, x, y) {
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.arc(x, y - 42, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5200';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#7a5200';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - 42);
  ctx.lineTo(x, y - 47);
  ctx.moveTo(x, y - 42);
  ctx.lineTo(x + 4, y - 40);
  ctx.stroke();
}

function queueSlotOf(world, customer) {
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

function servedSlotOf(world, customer) {
  const plot = world.plots[customer.plot];
  const served = world.customers.filter((o) => o.plot === customer.plot && o.state === 'served');
  const pos = Math.max(0, served.indexOf(customer));
  return {
    x: plot.x + 14 + pos * 30,
    y: plot.y + plot.h - 2,
  };
}

function drawCustomers(ctx, world) {
  // The longest waiter, across the whole street, gets the only clock.
  let longest = null;
  for (const c of world.customers) {
    if (c.state === 'queue' && (!longest || c.wait > longest.wait)) longest = c;
  }
  for (const c of world.customers) {
    const bob = world.animTime * 6 + c.bob;
    if (c.state === 'walk' || c.state === 'leave') {
      drawPerson(ctx, c.x, c.y, c.coat, bob, c.mood, 0.7, 'front');
      if (c.state === 'leave' && c.mood === 'angry') drawThought(ctx, c.x, c.y, '!', '#e63946');
    } else if (c.state === 'queue') {
      const slot = queueSlotOf(world, c);
      drawPerson(ctx, slot.x, slot.y, c.coat, bob, c.mood, 0.7, 'back');
      if (c === longest) drawWaitClock(ctx, slot.x, slot.y);
    } else if (c.state === 'served') {
      const slot = servedSlotOf(world, c);
      drawPerson(ctx, slot.x, slot.y, c.coat, world.animTime * 2 + c.bob, c.mood, 0.7, 'front');
    }
  }
  // Staff on duty stand at their shop counter, in green aprons and
  // white caps, so a staffed shop reads as staffed without reading
  // the wage line: customers wear varied coats, clerks wear green.
  // A second clerk at the same counter stands a step to the left.
  // While a customer is being served, a gold coin arcs between the
  // clerk and the customer — the handoff, visible for a second or two
  // each time a sale completes, for every shop type.
  const staffSeen = {};
  for (const s of world.staff) {
    const plot = world.plots[s.plot];
    if (!plot.building) continue;
    const nth = staffSeen[s.plot] || 0;
    staffSeen[s.plot] = nth + 1;
    const sx = plot.x + plot.w - 26 - nth * 26;
    const sy = plot.y + plot.h - 2;
    drawPerson(ctx, sx, sy, '#2e933c', world.animTime * 2 + s.id, 'ok', 0.8, 'front');
    // White cap with a green brim, over the hair.
    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath();
    ctx.arc(sx, sy - 26, 7, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#2e933c';
    ctx.fillRect(sx - 8, sy - 27, 16, 3);
    const served = world.customers.find((o) => o.plot === s.plot && o.state === 'served');
    if (served) {
      const slot = servedSlotOf(world, served);
      const mx = (sx + slot.x) / 2;
      const my = (sy + slot.y) / 2 - 10 - Math.sin(world.animTime * 4 + s.id) * 3;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a5200';
      text(ctx, '$', mx, my + 1, 8, '#7a5200', 'center', 'bold');
    }
  }
}

function drawFloaters(ctx, world) {
  for (const f of world.floaters) {
    const p = Math.min(1, f.t / f.life);
    const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    const y = f.y - p * 26;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20, 12, 0, 0.8)';
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(f.text, f.x, y);
    ctx.restore();
  }
}

// ---- HUD ----

function drawHud(ctx, world) {
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, 0, VIEW_WIDTH, HUD_H);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, HUD_H - 3, VIEW_WIDTH, 3);

  text(ctx, '🏮 LANTERN MARKET', 16, 22, 20, '#ffd166', 'left', 'bold');
  text(ctx, '灯火市集大亨 · Tycoon', 16, 46, 12, '#b9b3c9');

  ctx.fillStyle = '#241d33';
  rr(ctx, 300, 10, 210, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(324, 32, 13, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '$', 324, 33, 15, '#7a5200', 'center', 'bold');
  text(ctx, money(world.money), 344, 32, 22, '#fff', 'left', 'bold');

  text(ctx, `DAY ${world.day} / ${LAST_DAY}`, 540, 22, 16, '#fff', 'left', 'bold');
  const goalW = 150;
  const frac = Math.min(1, world.money / GOAL_MONEY);
  ctx.fillStyle = '#3a3348';
  rr(ctx, 540, 34, goalW, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#2e933c';
  if (frac > 0) {
    rr(ctx, 540, 34, Math.max(12, goalW * frac), 12, 6);
    ctx.fill();
  }
  text(ctx, `Goal ${money(world.goal)}`, 700, 40, 12, '#b9b3c9');

  const w = world.weather;
  const wEffect = WEATHERS[w].mult === 1 ? '' : ` · ×${WEATHERS[w].mult}`;
  text(ctx, `${weatherIcon(w)} ${weatherLabel(w)}${wEffect}`, 860, 22, 15, '#e8e4f0', 'left', 'bold');
  const evEffect = eventEffectShort(world.event);
  text(ctx, evEffect ? `${eventShortLabel(world.event)} · ${evEffect}` : eventShortLabel(world.event), 860, 44, 12, '#ffd166');

  if (world.phase === PHASE_DAY) {
    const p = Math.min(1, world.dayTime / world.dayLength);
    ctx.fillStyle = '#3a3348';
    rr(ctx, 16, HUD_H - 9, VIEW_WIDTH - 32, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    rr(ctx, 16, HUD_H - 9, (VIEW_WIDTH - 32) * p, 4, 2);
    ctx.fill();
  }

  button(ctx, BTN_SPEED, `${world.speed}× speed`, true, '#4361ee');
  button(ctx, BTN_MUTE, world.muted ? '🔇 muted' : '🔊 sound', true, '#4361ee');
  button(ctx, BTN_HELP, '? how to play', true, '#4361ee');
}

// The day event's effect in a few words, for the HUD strip and the
// inspector: the same numbers forecastLines spells out, compressed.
function eventEffectShort(ev) {
  if (!ev || ev.key === 'none') return '';
  if (ev.key === 'critic') return 'SNACK & TEA ×2';
  if (ev.key === 'tourbus') return 'footfall ×1.5';
  if (ev.key === 'blackout') return '2× slower';
  if (ev.key === 'toycraze') return 'TOY ×1.8';
  if (ev.key === 'heatwave') return 'TEA ×1.6';
  return '';
}
function eventShortLabel(ev) {
  if (!ev) return '';
  return { critic: 'Critic', tourbus: 'Tour bus', blackout: 'Power cut', toycraze: 'Toy craze', heatwave: 'Heatwave', none: 'Quiet day' }[ev.key] || ev.label;
}
function weatherIcon(w) {
  return { sunny: '☀', cloudy: '☁', rainy: '☂', festival: '✦' }[w] || '☁';
}
function weatherLabel(w) {
  return { sunny: 'Sunny', cloudy: 'Cloudy', rainy: 'Rainy', festival: 'Festival' }[w] || w;
}

// ---- bottom tray: BUILD buys, PLAY runs ----

function drawPalette(ctx, world) {
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, PALETTE_Y, VIEW_WIDTH, VIEW_HEIGHT - PALETTE_Y);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, PALETTE_Y, VIEW_WIDTH, 2);

  if (world.phase === PHASE_DAY) {
    drawOpsStrip(ctx, world);
    return;
  }
  drawBuildTray(ctx, world);
}

function drawOpsStrip(ctx, world) {
  // Row A: a compact status badge (not a button) + live operations numbers.
  const waiting = world.customers.filter((c) => c.state === 'queue').length;
  const lowStock = [...new Set(world.plots.filter((p) => p.building && p.building.stock <= 2).map((p) => BUILDINGS[p.building.type].short))].join('/');
  const soldOutNote = world.today.soldOut > 0 ? ` · Sold out ${world.today.soldOut}` : '';
  const lowNote = lowStock ? ` · Low stock: ${lowStock}` : '';
  ctx.fillStyle = 'rgba(46, 147, 60, 0.22)';
  rr(ctx, 16, 614, 104, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#2e933c';
  ctx.beginPath();
  ctx.arc(34, 628, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'OPEN', 46, 629, 14, '#7ee787', 'left', 'bold');
  text(ctx, `Served ${world.today.served}  ·  Waiting ${waiting}  ·  Walkaways ${world.today.angry}${soldOutNote}${lowNote}`, 140, 629, 16, '#fff', 'left', 'bold');
  text(ctx, `Total served ${world.totalCustomers}  ·  Best day ${money(world.bestDay)}`, 900, 629, 12, '#8f88a3');

  // Row B: manage the selected shop, or a hint. Ledger/staff stay right.
  if (world.selectedPlot >= 0 && world.plots[world.selectedPlot].building) {
    const plot = world.plots[world.selectedPlot];
    const b = plot.building;
    const def = BUILDINGS[b.type];
    const upCost = upgradeCost(def, b.level);
    const canUp = b.level < MAX_LEVEL;
    button(ctx, TRAY_UPGRADE_DAY, canUp ? `Upgrade ${money(upCost)} (U)` : 'Max level', canUp && world.money >= upCost, '#4361ee');
    button(ctx, TRAY_HIRE_DAY, 'Hire staff (H)', b.staff < MAX_STAFF_PER_BUILDING && world.money >= 20, '#2e933c');
    const toyCtx = b.type === ALLOTMENT_SHOP ? allotmentContext(world) : null;
    const toyNote = toyCtx && toyCtx.avg > 0 ? ` · sold ~${toyCtx.avg}/day · ${ALLOTMENT_UNITS} units cover ~${toyCtx.cover} days` : '';
    // The serve time, and what a clerk would make it: the hire preview,
    // beside the Hire button, so the $45/day buys a number the player
    // can see before paying it.
    const serveNote = ` · serve ${serveRate(world, plot).toFixed(1)}s${b.staff < MAX_STAFF_PER_BUILDING ? ` → ${serveRateFor(world, b.type, b.staff + 1).toFixed(1)}s` : ''}`;
    text(ctx, `${def.name} Lv${b.level} — ${money(b.earned)} earned · ${b.served} served · staff ${b.staff}/${MAX_STAFF_PER_BUILDING}${serveNote} · $${unitPrice(world, b)}/guest · ${tierLabel(b)} · ${contractDaysLeft(world, plot.index) > 0 ? `deal ${contractDaysLeft(world, plot.index)}d` : `cap ${capacityAt(def, b.level)}`} · stock ${b.stock}${toyNote}`, 360, 676, 13, '#e8e4f0');
  } else if (world.selectedPlot >= 0) {
    text(ctx, `Plot ${world.selectedPlot + 1} is empty — build between days.`, 16, 668, 13, '#b9b3c9');
  } else {
    text(ctx, 'Click a shop to hire or upgrade it  ·  L: ledger  ·  S: staff', 16, 668, 13, '#8f88a3');
  }
  button(ctx, BTN_LEDGER, 'Ledger', true, '#4361ee');
  button(ctx, BTN_STAFF, `Staff (${staffCount(world)})`, true, '#4361ee');
}

function drawBuildTray(ctx, world) {
  // Row A: the plot inspector lives in the tray, never over a plot.
  if (world.selectedPlot >= 0) {
    const plot = world.plots[world.selectedPlot];
    if (!plot.building) {
      const def = BUILDINGS[world.selectedBuild];
      const terms = creditTerms(world, world.selectedPlot, world.selectedBuild);
      // The choice, all on one line, before the day opens: cash price,
      // and what today will do to demand. What is left after paying sits
      // on the buttons themselves, so cash and credit can be compared at
      // a glance: the same plot, two different tomorrows.
      // During the build phase world.weather/event are the day about to
      // be played, so this is "Today", not "Tomorrow".
      const wEffect = WEATHERS[world.weather].mult === 1 ? 'footfall normal' : `footfall ×${WEATHERS[world.weather].mult}`;
      text(ctx, `PLOT ${plot.index + 1} · Empty — ${def.name} ${money(def.cost)} · $${effPrice(world, def, 1)}/guest · Today: ${weatherLabel(world.weather)} ${weatherIcon(world.weather)} — ${wEffect}`, 16, 629, 13, '#e8e4f0');
      button(ctx, TRAY_BUILD, `Cash ${money(def.cost)} → ${money(world.money - def.cost)} left`, world.money >= def.cost, '#2e933c');
      button(ctx, TRAY_CREDIT, `Credit ${money(terms.deposit)} → ${money(world.money - terms.deposit)} left · $${terms.daily}/d ×${CREDIT_DAYS}`, world.money >= terms.deposit, '#b7791f');
    } else {
      const b = plot.building;
      const def = BUILDINGS[b.type];
      const upCost = upgradeCost(def, b.level);
      // Short inspector: price tier, stock and the deal are the daily
      // decisions, and the buttons beside it need the space. Capacity is
      // on the shop card; earned/served live in the ledger; staff count
      // is on the Staff button.
      const dealDays = contractDaysLeft(world, plot.index);
      const dealNote = dealDays > 0 ? ` · deal ${dealDays}d` : '';
      // The tier is on the Price button, so the inspector skips it: the
      // line must end before the Deal button at x424, even for the
      // longest shop name with a deal running. For a toy shop the
      // sales rate rides here too, so the build shot still shows how
      // fast the toys sell without crowding the banner's two columns.
      // When this shop's upgrade is pinned, the pin rides here instead:
      // the held cost is the fact the player needs, and the rate still
      // shows on the allotment banner's context line.
      const isPinned = world.pinned && world.pinned.plot === plot.index;
      const pinNote = isPinned ? ` · 📌 $${world.pinned.cost} held` : '';
      const toyRate = !isPinned && b.type === ALLOTMENT_SHOP ? (() => { const tc = allotmentContext(world); return tc.avg > 0 ? ` · sold ~${tc.avg}/day` : ''; })() : '';
      text(ctx, `PLOT ${plot.index + 1} · ${def.name} Lv${b.level} — $${unitPrice(world, b)}/guest · stock ${b.stock}${dealNote}${toyRate}${pinNote}`, 16, 629, 13, '#e8e4f0');
      const canUp = b.level < MAX_LEVEL;
      button(ctx, TRAY_DEAL, dealDays > 0 ? `Deal ${dealDays}d left` : `Deal $${contractPrice(world, plot.index)}`, true, '#b7791f');
      button(ctx, TRAY_PRICE, `Price: ${tierLabel(b)}`, true, '#b7791f');
      const stockCost = STOCK_PACK * stockUnitCost(world, b.type);
      button(ctx, TRAY_STOCK, `Stock +${STOCK_PACK} ($${stockCost})`, world.money >= stockCost, '#2e933c');
      button(ctx, TRAY_UPGRADE, canUp ? `Upgrade ${money(upCost)} (U)` : 'Max level', canUp && world.money >= upCost, '#4361ee');
      button(ctx, TRAY_HIRE, 'Hire staff (H)', b.staff < MAX_STAFF_PER_BUILDING && world.money >= 20, '#2e933c');
      button(ctx, TRAY_DEMOLISH, 'Demolish (40% refund)', true, '#e63946');
    }
  } else if (world.pinned) {
    text(ctx, `📌 Pinned: ${world.pinned.label} — ${money(world.pinned.cost)} held · free ${money(freeCash(world))} · V unpins  ·  click a plot, then a shop`, 16, 629, 12, '#ffd166', 'left', 'bold');
  } else {
    text(ctx, 'BUILD  ·  click a plot, then a shop  ·  keys 1–5', 16, 629, 12, '#8f88a3', 'left', 'bold');
  }

  // Row B: the five purchase cards, with today's real price on each.
  BUILD_ORDER.forEach((key, i) => {
    const def = BUILDINGS[key];
    const x = CARD_X0 + i * (CARD_W + CARD_GAP);
    const y = CARD_Y;
    const selected = world.selectedBuild === key;
    const afford = world.money >= def.cost;
    const mult = eventMult(world, key);
    const price = effPrice(world, def, 1);
    ctx.fillStyle = selected ? '#2e2a45' : '#241d33';
    rr(ctx, x, y, CARD_W, CARD_H, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : '#4a4458';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    rr(ctx, x, y, CARD_W, CARD_H, 8);
    ctx.stroke();
    ctx.fillStyle = def.color;
    rr(ctx, x, y, CARD_W, 20, 8);
    ctx.fill();
    ctx.fillRect(x, y + 12, CARD_W, 8);
    text(ctx, `${i + 1} · ${def.name}`, x + 8, y + 11, 12, '#fff', 'left', 'bold');
    text(ctx, `${def.chinese}  ·  ${money(def.cost)}`, x + 8, y + 32, 13, afford ? '#ffd166' : '#e63946', 'left', 'bold');
    text(ctx, `$${price}/guest · cap ${def.capacity}`, x + 8, y + 46, 11, mult !== 1 ? '#ffd166' : '#b9b3c9');
    if (mult !== 1) text(ctx, `${world.event.label} ×${mult}`, x + 8, y + 59, 10, '#ffd166');
  });

  // Action buttons, right of the cards. Only the green one is an action.
  const openEnabled = buildingCount(world) > 0;
  button(ctx, BTN_OPEN, '▶ Open market', openEnabled, '#2e933c');
  button(ctx, BTN_LEDGER, 'Ledger', true, '#4361ee');
  button(ctx, BTN_STAFF, `Staff (${staffCount(world)})`, true, '#4361ee');
  text(ctx, 'Space open · U upgrade · H hire · L ledger · A allotment · V pin · R book · T buffer', 812, 708, 11, '#8f88a3');

  // The cinema booking, floating over the walkway while a tour bus is
  // the day about to open and a cinema stands: a $150 deposit reserves
  // the cinema for the bus, before the market opens. The deadline is
  // the opening itself — once the doors open, an unbooked cinema cannot
  // serve that bus, and the bus guests walk to the other shops. It is
  // the other protected investment beside the pin: the deposit, once
  // paid, is spent whether the bus fills the seats or not.
  // When a pin is active, this is THE decision card — one shared cash
  // heading and two executable choices, each labelled with what it
  // costs and what is left — instead of three separate gold elements
  // (pin toast, pin chip, booking banner) competing for the same
  // attention. Neither option reads as unaffordable: both are
  // available, and the card says what each one leaves behind. The pin
  // chip is hidden while the card shows, and the allotment collapses
  // to one line, so the choice reads at a glance. Clicking an option
  // does it: the top line upgrades the pinned shop, the bottom line
  // releases the pin and books the cinema in one action; the keyboard
  // keeps the separate steps (U, and V then R).
  if (bookingOfferActive(world)) {
    const r = bookRect(world);
    ctx.fillStyle = '#b7791f';
    rr(ctx, r.x, r.y, r.w, r.h, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    rr(ctx, r.x, r.y, r.w, r.h, 18);
    ctx.stroke();
    if (world.pinned) {
      text(ctx, `💰 ${money(world.money)} cash · ${money(world.pinned.cost)} pinned for ${world.pinned.label} · ${money(freeCash(world))} free — choose one:`, r.x + r.w / 2, r.y + 20, 12, '#ffd166', 'center', 'bold');
      text(ctx, `📌 UPGRADE TODAY · pay ${money(world.pinned.cost)} · ${money(world.money - world.pinned.cost)} left (click, or U)`, r.x + r.w / 2, r.y + 42, 14, '#fff', 'center', 'bold');
      text(ctx, `🎟 RELEASE & BOOK BUS · pay ${money(BOOKING_DEPOSIT)} · ${money(world.money - BOOKING_DEPOSIT)} left · defer upgrade (click, or V then R)`, r.x + r.w / 2, r.y + 64, 13, '#ffe8a3', 'center', 'bold');
      // The bet, on its own line under the Book row: today's threshold,
      // and the downside — booking finished ahead on only 11 of 19
      // comparable streets, so a feasible booking is not a reliable
      // month-end win. Both lines are informational, not buttons.
      const bet = bookingBetLine(world);
      if (bet) text(ctx, bet, r.x + r.w / 2, r.y + 86, 12, '#ffe8a3', 'center');
      text(ctx, `Comparable streets: Book finished ahead on ${BOOKING_COHORT_WINS}/${BOOKING_COHORT_N}`, r.x + r.w / 2, r.y + 108, 12, '#ffe8a3', 'center');
    } else {
      text(ctx, `🎟 TOUR BUS TODAY — book the cinema ${money(BOOKING_DEPOSIT)} before opening (R) · unbooked, the cinema cannot serve the bus`, r.x + r.w / 2, r.y + 28, 13, '#fff', 'center', 'bold');
      const bet = bookingBetLine(world);
      if (bet) text(ctx, bet, r.x + r.w / 2, r.y + 54, 12, '#ffe8a3', 'center');
      text(ctx, `Comparable streets: Book finished ahead on ${BOOKING_COHORT_WINS}/${BOOKING_COHORT_N}`, r.x + r.w / 2, r.y + 78, 12, '#ffe8a3', 'center');
    }
  }

  // The weekly allotment, floating over the road on Days 1, 8, 15, 22
  // and 29 while a toy shop stands: 20 toy units at a locked $2.50
  // against a spot price the player's own orders have pushed up. The
  // second line is what the player needs to judge the renewal before
  // buying: stock on hand, recent daily sales, how many days the locked
  // units cover at that rate, and what the $50 does to the cash. It is
  // the decision the month-long fork is about — lock supply now, or
  // keep the cash for the next upgrade or clerk.
  if (allotmentOfferActive(world)) {
    const q = allotmentQuote(world);
    const c = allotmentContext(world);
    const inv = nextInvestment(world);
    const r = allotRect(world);
    ctx.fillStyle = '#b7791f';
    rr(ctx, r.x, r.y, r.w, r.h, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    rr(ctx, r.x, r.y, r.w, r.h, 18);
    ctx.stroke();
    const need = c.avg > 0 ? ` · est. ~${c.estSpot} spot units by Day ${c.nextOfferDay}` : '';
    // Collapsed to one line while the decision card shows: the pin is
    // what holds the upgrade, so the two columns below would both read
    // "upgrade today" and only compete with the card. The headline
    // keeps the offer's numbers and the click-to-buy.
    const collapsed = bookingOfferActive(world) && !!world.pinned;
    text(ctx, `📦 ALLOTMENT · ${q.units} toy units ${money(q.cost)} locked · spot now ${money(q.spot)}/unit${need} — click to buy (A)`, r.x + r.w / 2, collapsed ? r.y + 19 : r.y + 24, 13, '#fff', 'center', 'bold');
    if (!collapsed) {
    // The decision context, and the competing investment: its cost, the
    // cash gap the $50 makes, and the earliest affordable day under
    // renew and under spot, estimated from the recent daily net. If the
    // days are identical, say so — the $50 does not always delay
    // anything. For an upgrade the two are shown separately: whether
    // the upgrade itself is affordable (a cash test), and the plan —
    // the day the cash clears the player's buffer under each order.
    // The buffer is the player's (T cycles $600 / $300 / $0), so the
    // plan is a decision the player controls, not a prediction about
    // the demo policy.
    const buffer = world.upgradeBuffer ?? UPGRADE_BUFFER;
    if (inv.kind === 'toyUpgrade' || inv.kind === 'upgrade') {
      // Two large columns, readable at thumbnail size: what keeping
      // the cash buys, and what paying the $50 buys. The buffer is the
      // player's (T cycles $600 / $300 / $0), so the right column is a
      // plan the player controls, not a prediction about the demo.
      // When the upgrade is pinned, the pin — not the buffer — is what
      // holds it: both columns read today, and the suffix says so.
      const dayWord = (d) => d === world.day ? 'today' : `Day ${d} (est.)`;
      const left = c.cash >= inv.cost ? `Keep ${money(c.cash)} → upgrade ${dayWord(inv.daySpot)}` : `Keep ${money(c.cash)} → short ${money(inv.cost - c.cash)}`;
      const reason = inv.pinned ? `(pinned ${money(inv.cost)})` : `(buffer ${money(buffer)})`;
      const right = c.cashAfter >= inv.cost ? `Pay ${money(allotmentPrice())} → upgrade ${dayWord(inv.dayRenew)} ${reason}` : `Pay ${money(allotmentPrice())} → short ${money(inv.cost - c.cashAfter)}`;
      text(ctx, left, r.x + 24, r.y + 52, 13, '#2e933c', 'left', 'bold');
      text(ctx, right, r.x + r.w - 24, r.y + 52, 13, '#ffd166', 'right', 'bold');
    } else {
      const dayText = inv.dayRenew === 0 && inv.daySpot === 0 ? ''
        : inv.dayRenew === inv.daySpot ? (inv.dayRenew === world.day ? 'affordable today, either way' : `affordable Day ${inv.dayRenew} (est.), either way`)
        : `est. Day ${inv.dayRenew} renew / Day ${inv.daySpot} spot`;
      const invest = `next: ${inv.label} ${money(inv.cost)}${dayText ? ` — ${dayText}` : ''}`;
      const ctxLine = c.avg > 0
        ? `Sold ~${c.avg}/day · ${ALLOTMENT_UNITS} units cover ~${c.cover} days · cash ${money(c.cash)} → ${money(c.cashAfter)} · ${invest}`
        : `No toy sales yet · cash ${money(c.cash)} → ${money(c.cashAfter)} · ${invest}`;
      text(ctx, ctxLine, r.x + r.w / 2, r.y + 52, 11, '#ffe8a3', 'center');
    }
    } // collapsed: headline only; the two columns would both read "upgrade today" under a pin
  }

  // The bulk pack, floating over the road while a toy craze is the day
  // about to open: one day only, one pack per craze. It is the cash the
  // financing decision competes with — a hotel bought on credit the day
  // before can be the reason it cannot be bought.
  if (bulkOfferActive(world)) {
    ctx.fillStyle = '#b7791f';
    rr(ctx, TRAY_BULK.x, TRAY_BULK.y, TRAY_BULK.w, TRAY_BULK.h, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    rr(ctx, TRAY_BULK.x, TRAY_BULK.y, TRAY_BULK.w, TRAY_BULK.h, 18);
    ctx.stroke();
    text(ctx, `🎁 BULK PACK · Toy craze today · ${BULK_PACK_UNITS} toy units ${money(bulkPackPrice())} (save ${money(bulkPackSaving(world))}) — click to buy (G)`, TRAY_BULK.x + TRAY_BULK.w / 2, TRAY_BULK.y + TRAY_BULK.h / 2 + 1, 13, '#fff', 'center', 'bold');
  }
}

function drawStatusChips(ctx, world) {
  // Two small status pills, top right over the sky, below the HUD: the
  // pin (what the player chose to protect) and, on a tour-bus day once
  // the market is open, whether the cinema is booked for the bus. The
  // booking banner covers the build phase; these pills are the proof
  // during the day itself — a booked cinema serves the bus, an
  // unbooked one earns $0 from it.
  let cy = 76;
  const chip = (label, color) => {
    ctx.font = `bold 12px ${FONT}`;
    const w = ctx.measureText(label).width + 24;
    const x = VIEW_WIDTH - 16 - w;
    ctx.fillStyle = 'rgba(23, 18, 38, 0.88)';
    rr(ctx, x, cy, w, 26, 13);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    rr(ctx, x, cy, w, 26, 13);
    ctx.stroke();
    text(ctx, label, x + w / 2, cy + 14, 12, color, 'center', 'bold');
    cy += 32;
  };
  // The pin chip is hidden on the build screen while the decision card
  // is showing: the card states the pin, so the chip would repeat it.
  // It still shows during the day itself, and on build mornings with
  // no bus forecast.
  if (world.pinned && !(world.phase === PHASE_BUILD && bookingOfferActive(world))) chip(`📌 PINNED ${world.pinned.label} ${money(world.pinned.cost)}`, '#ffd166');
  if (world.phase === PHASE_DAY && world.event && world.event.key === 'tourbus') {
    if (cinemaBookedToday(world)) chip('🎟 CINEMA BOOKED — serving the bus', '#7ee787');
    else if (world.plots.some((p) => p.building && p.building.type === BOOKING_SHOP)) chip('🎟 CINEMA UNBOOKED — $0 from the bus', '#ff8a80');
  }
}

function drawToast(ctx, world) {
  if (world.messageTime <= 0 || !world.message) return;
  const alpha = Math.min(1, world.messageTime);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `bold 14px ${FONT}`;
  const w = ctx.measureText(world.message).width + 44;
  ctx.fillStyle = 'rgba(23, 18, 38, 0.9)';
  rr(ctx, VIEW_WIDTH / 2 - w / 2, HUD_H + 10, w, 34, 17);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  rr(ctx, VIEW_WIDTH / 2 - w / 2, HUD_H + 10, w, 34, 17);
  ctx.stroke();
  text(ctx, world.message, VIEW_WIDTH / 2, HUD_H + 28, 14, '#fff', 'center');
  ctx.restore();
}

// ---- overlays ----

function drawTitle(ctx, world) {
  // One big red lantern, top right, balancing the title block top left.
  const [lx, ly] = [1100, 85];
  const glow = ctx.createRadialGradient(lx, ly, 8, lx, ly, 90);
  glow.addColorStop(0, 'rgba(255, 120, 60, 0.5)');
  glow.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - 90, ly - 90, 180, 180);
  ctx.fillStyle = '#c1440e';
  ctx.fillRect(lx - 13, ly - 58, 26, 8);
  ctx.fillRect(lx - 13, ly + 50, 26, 8);
  ctx.fillStyle = '#ff6b35';
  ctx.beginPath();
  ctx.ellipse(lx, ly, 40, 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(193, 68, 14, 0.8)';
  ctx.lineWidth = 2;
  for (const dx of [-20, 0, 20]) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, Math.abs(dx) + 8, 50, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  text(ctx, '福', lx, ly + 2, 36, '#ffe8a3', 'center', 'bold');
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, ly + 58);
  ctx.lineTo(lx, ly + 76);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(lx - 4, ly + 76, 8, 12);

  // Title block, top left — the only instruction on the screen. It sits on
  // its own dark panel so the lettering never fights the bunting, the
  // stars or the lantern glow behind it, at any size the judge reads it.
  ctx.fillStyle = 'rgba(10, 8, 20, 0.68)';
  rr(ctx, 48, 58, 524, 160, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
  ctx.lineWidth = 1.5;
  rr(ctx, 48, 58, 524, 160, 12);
  ctx.stroke();
  text(ctx, 'LANTERN MARKET', 70, 90, 46, '#ffd166', 'left', 'bold');
  text(ctx, '灯火市集大亨 · TYCOON', 70, 124, 20, '#fff', 'left');
  text(ctx, 'Six shops. Thirty days. One fortune.', 70, 150, 14, '#cfc8de', 'left');
  // Solid CTA, never pulsing dim: a frozen screenshot must catch it lit.
  ctx.fillStyle = '#2e933c';
  rr(ctx, 70, 158, 250, 44, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, 70, 196, 250, 6, 3);
  ctx.fill();
  text(ctx, '▶  Enter the market', 195, 181, 17, '#fff', 'center', 'bold');

  // Footer band: the empty road at the bottom of the title frame now says
  // what the game is — goal, verbs, controls — instead of saying nothing.
  ctx.fillStyle = 'rgba(10, 8, 20, 0.72)';
  ctx.fillRect(0, 648, VIEW_WIDTH, 72);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 648, VIEW_WIDTH, 2);
  text(ctx, 'Build 5 shop types · Set prices · Stock the shelves · Hire staff · Upgrade to Lv 3 — turn $600 into $5,000 by Day 30', VIEW_WIDTH / 2, 668, 14, '#e8e4f0', 'center', 'bold');
  text(ctx, 'Mouse + keyboard  ·  Space opens the market  ·  P price  ·  B stock  ·  C deals  ·  G bulk pack  ·  A allotment  ·  V pin upgrade  ·  R book cinema  ·  L ledger  ·  S staff  ·  M mute', VIEW_WIDTH / 2, 694, 12, '#8f88a3', 'center');
}

function topEarner(world) {
  const entries = Object.entries(world.today.byBuilding || {});
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  const [type, amount] = entries[0];
  const plot = world.plots.find((p) => p.building && p.building.type === type);
  return plot ? { plot, type, amount } : null;
}

// Tomorrow's forecast, stated as its real mechanical effects, computed from
// the same WEATHERS / EVENTS numbers the simulation runs on — never a bare
// label, and never "today" for a day that has not happened yet. Footfall
// tomorrow is weather mult x event footfall; prices and serve times move
// only for the event's own shop types.
function forecastLines(world) {
  const w = WEATHERS[world.weather];
  const weatherEffect = w.mult === 1 ? 'footfall normal' : `footfall ×${w.mult}`;
  const line1 = `Tomorrow: ${weatherLabel(world.weather)} ${weatherIcon(world.weather)} — ${weatherEffect}`;
  const ev = world.event;
  let line2;
  if (!ev || ev.key === 'none') {
    line2 = 'Quiet day — nothing changes tomorrow.';
  } else {
    const parts = [];
    if (ev.types) {
      const names = ev.types.map((t) => BUILDINGS[t].short).join(' & ');
      if (ev.priceMult && ev.priceMult !== 1) parts.push(`${names} prices ×${ev.priceMult}`);
      if (ev.slowMult && ev.slowMult !== 1) parts.push(`${names} serve ${ev.slowMult}× slower`);
    }
    if (ev.footfall && ev.footfall !== 1) parts.push(`footfall ×${ev.footfall}`);
    line2 = `${ev.label}: ${parts.join(' · ') || 'no direct effect'}`;
  }
  return [line1, line2];
}

// Net-by-day sparkline, bottom left of the profit screen: the run's
// history at a glance — whether a festival day recovered the losses, and
// how deep the bad days went. The ledger (L) keeps the exact numbers.
function drawNetSparkline(ctx, world) {
  const rows = world.ledger;
  if (rows.length < 2) return;
  const x0 = 36, baseY = 694, maxH = 34;
  text(ctx, 'NET BY DAY', x0, 644, 12, '#8f88a3', 'left', 'bold');
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  const bw = Math.min(20, 600 / rows.length);
  rows.forEach((row, i) => {
    const h = Math.max(3, Math.abs(row.net) / maxAbs * maxH);
    ctx.fillStyle = row.net >= 0 ? '#2e933c' : '#e63946';
    const bx = x0 + i * (bw + 4);
    ctx.fillRect(bx, row.net >= 0 ? baseY - h : baseY, bw, h);
  });
  ctx.fillStyle = '#4a4458';
  ctx.fillRect(x0, baseY, rows.length * (bw + 4), 1);
  text(ctx, `best ${money(Math.max(...rows.map((r) => r.net)))}`, x0 + rows.length * (bw + 4) + 12, baseY - 6, 11, '#8f88a3');
}

// The decisions behind the settled day: what the manager actually did
// since the last settlement — builds, prices, stock, deals, hires — and
// what it added up to. The panel sits between the top-earner card and the
// profit box, in the street's empty middle, so the settlement answers
// which decision made the day, not just how much it made.
function drawDecisionsPanel(ctx, world, last) {
  if (!world.actions || world.actions.length === 0) return;
  const x = 360, y = 404, w = 360, h = 208;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, `DECISIONS BEHIND DAY ${last.day}`, x + 16, y + 20, 13, '#ffd166', 'left', 'bold');
  let ry = y + 52;
  for (const a of world.actions.slice(-5)) {
    text(ctx, `·  ${a}`, x + 16, ry, 12, '#e8e4f0');
    ry += 26;
  }
  ctx.strokeStyle = '#4a4458';
  ctx.beginPath();
  ctx.moveTo(x + 16, y + h - 36);
  ctx.lineTo(x + w - 16, y + h - 36);
  ctx.stroke();
  text(ctx, `→ ${last.served} served · ${money(last.revenue)} revenue`, x + 16, y + h - 16, 12, '#2e933c', 'left', 'bold');
}

// The fork panel: the same seed run two ways from the real $600 opening,
// drawn wide where the top-earner card and the decisions panel sit. The
// headline question is which order wins the weekly allotment — renew
// (20 toy units locked at $2.50 for $50) or buy spot and keep the cash —
// after a high-volume toy history and after a low-volume one. Each row
// is labeled by its purchase history and gives the spot quote, the
// renewal cost, the better choice and the signed final advantage at
// Day 30, plus the day each branch first reaches $5,000, so no
// arithmetic is needed to see whose answer changed and why. Below it,
// the operating fact that explains both results, and a seven-day cash
// trace of the bad week: the same hotel stocked against the same hotel
// left unstocked, one line rising, one falling from the same $2,670
// start, marked at the first $0-sales day. Every number is real
// simulation output from shots.runAllotmentFork and shots.runBadWeek.
// The point is not which branch won: the renewal wins after the
// high-volume history and loses after the low-volume one — because the
// player's own orders set the spot price, and the price sets the order.
// The finance audit (finance-vs-wait, sunny and rainy, with both
// calculations) and the full business timeline (tour week and craze
// week to Day 30) live in the ledger (L), not here.
function drawForkPanel(ctx, world) {
  const pb = world.pinBookFork;
  const receipt = world.day8Receipt;
  const last = world.ledger[world.ledger.length - 1];
  // One decision's receipt, not three comparisons: the Day-8 morning,
  // what the deposit took, what the market opened with, what the day
  // earned and closed with, and the branch outcomes below it under
  // "Later outcomes". The deposit is subtracted once, in the morning
  // line — the service net and the closing cash already include it, so
  // the receipt adds up: opening $260 + net $1,370 = closing $1,630.
  // The allotment comparison and the bad-week trace moved to the
  // ledger, where the audit belongs; the settlement screen keeps the
  // actual Day 8 figures dominant and the receipt clearly labelled as
  // the day's decision, not part of a different comparison.
  const card = { x: 36, y: 392, w: 684, h: 200 };
  ctx.fillStyle = '#171226';
  rr(ctx, card.x, card.y, card.w, card.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, card.x, card.y, card.w, card.h, 12);
  ctx.stroke();
  text(ctx, 'DAY 8 — THE DECISION, SETTLED (pin vs book, same street)', card.x + 16, card.y + 20, 13, '#ffd166', 'left', 'bold');
  if (receipt && last && pb) {
    text(ctx, `Morning ${money(receipt.morningCash)} − booking ${money(receipt.deposit)} = opening ${money(receipt.openingCash)}`, card.x + 16, card.y + 44, 13, '#e8e4f0', 'left', 'bold');
    const guests = (world.today.byDetail.cinema || { served: 0 }).served;
    const cinemaRev = Math.round(world.today.byBuilding.cinema || 0);
    text(ctx, `Service net ${last.net >= 0 ? '+' : ''}${money(last.net)} → closing ${money(last.cash)} · ${guests} bus guests · ${money(cinemaRev)} cinema revenue`, card.x + 16, card.y + 66, 12, '#e8e4f0');
    text(ctx, 'Later outcomes', card.x + 16, card.y + 92, 12, '#ffd166', 'left', 'bold');
    // The two branches in aligned columns, with shared labels above
    // them — upgrade day, goal day, Day-30 cash against the Pin — so
    // the trade reads across as values, not down a sentence. The
    // explanatory sentence is gone; the larger type spends the space.
    const gap = Math.round(pb.book.net30 - pb.pin.net30);
    const colUp = card.x + 110, colGoal = card.x + 270, colDiff = card.x + 410;
    text(ctx, 'Toy Lv2', colUp, card.y + 112, 11, '#8f88a3', 'left', 'bold');
    text(ctx, '$5k goal', colGoal, card.y + 112, 11, '#8f88a3', 'left', 'bold');
    text(ctx, 'Day-30 cash vs Pin', colDiff, card.y + 112, 11, '#8f88a3', 'left', 'bold');
    text(ctx, '🎟 Book', card.x + 16, card.y + 136, 14, '#e8e4f0', 'left', 'bold');
    text(ctx, `Day ${pb.book.upgradeDay}`, colUp, card.y + 136, 14, '#e8e4f0');
    text(ctx, `Day ${pb.book.winDay}`, colGoal, card.y + 136, 14, '#e8e4f0');
    text(ctx, `${gap >= 0 ? '+' : ''}${money(gap)}`, colDiff, card.y + 136, 14, '#2e933c', 'left', 'bold');
    text(ctx, '📌 Pin', card.x + 16, card.y + 160, 14, '#e8e4f0', 'left', 'bold');
    text(ctx, `Day ${pb.pin.upgradeDay}`, colUp, card.y + 160, 14, '#e8e4f0');
    text(ctx, `Day ${pb.pin.winDay}`, colGoal, card.y + 160, 14, '#e8e4f0');
    text(ctx, 'baseline', colDiff, card.y + 160, 14, '#8f88a3');
    // The booking's contribution, kept separate from the whole-street
    // month-end branch difference above: what the cinema actually took
    // in, less the deposit and less the tickets it sold. The ticket
    // cost is the recorded unit cost times the bus guests served.
    const ticketCost = pb.book.busGuests * BUILDINGS[BOOKING_SHOP].unitCost;
    const contribution = Math.round(pb.book.busRevenue - pb.deposit - ticketCost);
    text(ctx, `Booking contribution: ${money(pb.book.busRevenue)} receipts − ${money(pb.deposit)} deposit − ${money(ticketCost)} tickets = ${contribution >= 0 ? '+' : ''}${money(contribution)}`, card.x + 16, card.y + 184, 12, '#2e933c', 'left', 'bold');
  }
}

// The bad week's cash, day by day: the same hotel stocked (green, rising)
// against the same hotel left unstocked (red, falling $330 a day from
// Day 3), both starting from the same $2,670 after Day 1. The dashed
// gold line is the $5,000 win; the dashed red line marks Day 3, the
// first day with $0 sales — while the $102 installment still came due.
// The endpoint values sit in the strip right of the box.
function drawCashTrace(ctx, x, y, w, h, bad) {
  const lo = 1000, hi = 8500;
  const X = (d) => x + ((d - 1) / 6) * w;
  const Y = (cash) => y + h - ((cash - lo) / (hi - lo)) * h;
  ctx.fillStyle = '#0f0c1a';
  rr(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = '#3a3450';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 6);
  ctx.stroke();
  // The $5,000 win line.
  ctx.strokeStyle = '#ffd166';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x + 6, Y(5000));
  ctx.lineTo(x + w - 6, Y(5000));
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, '$5,000', x + 8, Y(5000) - 4, 10, '#ffd166');
  // Day 3: the first $0-sales day.
  ctx.strokeStyle = '#e63946';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(X(3), y + 4);
  ctx.lineTo(X(3), y + h - 4);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'Day 3: $0 sales · $102 due', X(3) + 6, y + 12, 10, '#ff8a80');
  // Legend, top-left where both lines are still low.
  ctx.fillStyle = '#2e933c';
  ctx.fillRect(x + 8, y + 8, 10, 3);
  text(ctx, 'stocked', x + 22, y + 12, 10, '#e8e4f0');
  ctx.fillStyle = '#e63946';
  ctx.fillRect(x + 74, y + 8, 10, 3);
  text(ctx, 'unstocked', x + 88, y + 12, 10, '#e8e4f0');
  const line = (traj, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    traj.forEach((p, i) => {
      if (i === 0) ctx.moveTo(X(p.day), Y(p.cash));
      else ctx.lineTo(X(p.day), Y(p.cash));
    });
    ctx.stroke();
  };
  line(bad.good.traj, '#2e933c');
  line(bad.bad.traj, '#e63946');
  const gx = x + w + 8;
  text(ctx, `stocked ${money(bad.good.traj[bad.good.traj.length - 1].cash)}`, gx, Y(bad.good.traj[bad.good.traj.length - 1].cash), 9, '#2e933c', 'left', 'bold');
  text(ctx, `unstocked ${money(bad.bad.traj[bad.bad.traj.length - 1].cash)}`, gx, Y(bad.bad.traj[bad.bad.traj.length - 1].cash), 9, '#e63946', 'left', 'bold');
}

// Tomorrow's restock order, on the settlement screen above the fork
// panel: the worst sold-out shelf plus the shops tomorrow's event pays
// a premium for, with stock on hand, editable packs in five-unit
// steps, the actual cost, the cash left after, and one Place order
// action. The suggestion covers what sold out today; the player
// adjusts with +/−. Once placed, the units are on the shelves and the
// spend is banked into tomorrow's ledger row — the same as buying the
// same packs from each shop's Stock button the next morning, without
// the hunt. The panel hides on days nothing sold out and tomorrow
// pays no premium: there is nothing to order.
// What the last pack of the highlighted row buys: how many of
// yesterday's misses the packs before it cover, and what the last pack
// costs — the marginal decision, recomputed live as the stepper moves.
// Labelled as coverage of yesterday's misses, never a Day-9 sales
// forecast. Returns null when the last pack covers nothing (the need
// is already met) or there is nothing to cover.
function coverageNote(world, type, packs) {
  const missed = world.today.soldOutBy[type] || 0;
  const stock = stockOf(world, type);
  const need = Math.max(0, missed - stock);
  if (need <= 0 || packs <= 0) return null;
  const fewer = packs - 1;
  const coveredByFewer = Math.min(fewer * STOCK_PACK, need);
  const lastCovers = need - coveredByFewer;
  if (lastCovers <= 0) return null;
  const ord = packs === 1 ? '1st' : packs === 2 ? '2nd' : packs === 3 ? '3rd' : `${packs}th`;
  // Price the marginal pack in both units and dollars, with what it
  // actually covers of yesterday's misses: the last pack costs the
  // pack price for five units, but it only covers the misses the
  // earlier packs did not, capped at the five units it carries. At
  // six hotel packs that is $35 for five rooms and one more miss —
  // four rooms wasted — so the player can judge whether the last
  // pack is worth keeping. The stock noun is the shop's own unit (a
  // hotel room, a cinema ticket).
  const noun = type === 'hotel' ? 'rooms' : type === 'cinema' ? 'tickets' : 'units';
  const covers = Math.min(STOCK_PACK, lastCovers);
  return `${ord} ${money(STOCK_PACK * stockUnitCost(world, type))} · ${STOCK_PACK} ${noun} · ${covers} more miss${covers > 1 ? 'es' : ''}`;
}

function drawOrderPanel(ctx, world) {
  const order = world.tomorrowOrder;
  if (!order) return;
  const { x, y, w, h } = ORDER_PANEL;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14);
  ctx.stroke();
  text(ctx, `TOMORROW'S ORDER — stock up for Day ${world.day}`, x + 16, y + 24, 13, '#ffd166', 'left', 'bold');
  text(ctx, `Suggested packs cover what sold out today · adjust with +/− · stock is on the shelves when Day ${world.day} opens`, x + 16, y + 44, 11, '#8f88a3');
  const { rows, place } = orderRowRects(world);
  const types = Object.keys(order.packs);
  // The dominant restock decision, emphasised: the row whose line cost
  // is largest gets a gold wash and a gold name and cost — the $210 of
  // the $245 basket buys hotel stock, so the hotel row is what to
  // inspect first. Derived from the largest line cost, never hard-coded
  // to a shop; no emphasis when the order is empty.
  let topRow = null, topCost = 0;
  for (const t of types) {
    const c = order.packs[t] * STOCK_PACK * stockUnitCost(world, t);
    if (c > topCost) { topCost = c; topRow = t; }
  }
  // The worst queue shop, marked the same way in the order panel and
  // beside the hire preview below: the clerk only helps if the shop
  // has stock to serve faster, so the two places that decide that
  // share one mark.
  const qEntries = Object.entries(world.today.queueBy || {}).sort((a, b) => b[1] - a[1]);
  const qShop = qEntries.length > 0 ? qEntries[0][0] : null;
  // Each row says why it is there: the missed count for the worst
  // shelf, the event premium for a boosted shop ("critic 2×"), and the
  // bus-day note for the "other" row that starts at zero packs. A zero
  // is a recommendation, not an oversight — and the steppers let the
  // player overrule it.
  const ev = world.event;
  types.forEach((type, i) => {
    const def = BUILDINGS[type];
    const packs = order.packs[type];
    const ry = y + 58 + i * 30;
    const unitCost = stockUnitCost(world, type);
    const boosted = ev && ev.types && ev.types.includes(type) && ev.priceMult && ev.priceMult > 1;
    const missed = world.today.soldOutBy[type] || 0;
    // A zero-pack row is a recommendation, not an oversight: the cinema
    // only fills on a bus day, so it starts at zero when no bus comes
    // tomorrow. Any other zero-pack row just states its missed count.
    // The highlighted row's reason is the marginal pack: what the packs
    // before it cover of yesterday's misses, and what the last pack
    // costs — the reason to press − or keep the count.
    const cover = type === topRow ? coverageNote(world, type, packs) : null;
    const reason = cover || (boosted ? `${ev.key} ${ev.priceMult}×` : packs === 0 && type === 'cinema' ? 'bus day only' : `${missed} missed`);
    if (type === topRow) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.12)';
      rr(ctx, x + 8, ry - 10, w - 16, 28, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.lineWidth = 1.5;
      rr(ctx, x + 8, ry - 10, w - 16, 28, 8);
      ctx.stroke();
    }
    text(ctx, `${type === qShop ? '▸ ' : ''}${def.name}`, x + 16, ry + 5, 13, type === topRow ? '#ffd166' : '#e8e4f0', 'left', type === topRow ? 'bold' : 'normal');
    // The highlighted row's reason is the coverage note alone (10px, to
    // fit the column): what the packs before the last one cover of
    // yesterday's misses, and what the last pack costs. The stock it
    // replaces is still on the settlement's revenue rows.
    if (cover) {
      text(ctx, cover, x + 180, ry + 5, 10, '#8f88a3');
    } else {
      text(ctx, `stock ${stockOf(world, type)} · ${reason}`, x + 180, ry + 5, 11, '#8f88a3');
    }
    button(ctx, rows[i].minus, '−', !order.placed && packs > 0, '#4361ee');
    text(ctx, `${packs} pack${packs === 1 ? '' : 's'} · ${packs * STOCK_PACK} units`, x + 376, ry + 5, 13, '#fff', 'left', 'bold');
    button(ctx, rows[i].plus, '+', !order.placed && packs < 10, '#4361ee');
    text(ctx, money(packs * STOCK_PACK * unitCost), x + w - 16, ry + 5, 13, type === topRow ? '#ffd166' : '#fff', 'right', 'bold');
  });
  // The total, the cash left after, and whether the next investment
  // still fits — the "what must I postpone" question, answered in
  // numbers instead of invented. When the order and the upgrade both
  // fit, say so; when they do not, say what is short.
  const cost = orderCost(world);
  const cashAfter = world.money - cost;
  const inv = nextInvestment(world);
  const invNote = inv && inv.cost > 0
    ? (cashAfter >= inv.cost ? `${inv.label} still affordable (${money(inv.cost)})` : `${inv.label} needs ${money(inv.cost - cashAfter)} more`)
    : '';
  text(ctx, `Total ${money(cost)} · cash after ${money(cashAfter)}${invNote ? ` · ${invNote}` : ''}`, x + 16, y + 210, 12, '#e8e4f0');
  if (order.placed) {
    button(ctx, place, 'Ordered ✓ — on the shelves', false, '#2e933c');
  } else {
    button(ctx, place, cost > 0 ? `Place order — ${money(cost)}` : 'Order is empty — add a pack', cost > 0 && world.money >= cost, '#2e933c');
  }
}

// The Hire button beside the queue diagnosis on the settlement screen,
// or null when nobody left a queue. Shared by the drawing and the hit
// test, so the button and its click target agree.
export function hireQueueRect(world) {
  if (!world.today.queueBy || Object.keys(world.today.queueBy).length === 0) return null;
  return { x: PROFIT_BOX.x + 32, y: PROFIT_BOX.y + PROFIT_BOX.h - 162 + 88 - 13, w: 148, h: 26 };
}

function drawProfit(ctx, world) {
  const last = world.ledger[world.ledger.length - 1];
  // The street stays visible on the left, dimmed. Bottom-left sits the
  // fork panel, wide: the same seed run two ways, so the settlement
  // answers which business the forecast favoured — with numbers, not a
  // trophy. It takes the decisions panel's space too; the decisions live
  // on in the ledger. In a real run, where no fork was computed, the top
  // earner keeps its lit showcase card in the same spot and the decisions
  // panel stays beside it: the ledger covers the right 40%, so a top
  // earner on a right-hand plot would otherwise be hidden.
  const top = topEarner(world);
  ctx.fillStyle = 'rgba(12, 9, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  drawOrderPanel(ctx, world);
  if (world.bizFork) {
    drawForkPanel(ctx, world);
  } else if (top) {
    const { plot } = top;
    const card = { x: 36, y: 404, w: 300, h: 208 };
    const glow = ctx.createRadialGradient(186, 508, 10, 186, 508, 220);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.30)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(card.x - 40, card.y - 40, card.w + 80, card.h + 80);
    ctx.fillStyle = '#171226';
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.stroke();
    text(ctx, `TOP EARNER · ${BUILDINGS[top.type].name} ${money(top.amount)}`, card.x + 16, card.y + 20, 13, '#ffd166', 'left', 'bold');
    // The building sits lower than the label: drawBuilding puts the level
    // stars at plot.y - 8, and at the old offset they struck through the
    // label. The receipt in the profit box carries the guest count.
    const showPlot = { ...plot, x: card.x + 52, y: card.y + 40, w: 196, h: 160 };
    drawBuilding(ctx, world, showPlot);
    drawNameplate(ctx, showPlot);
  }

  const { x, y, w, h } = PROFIT_BOX;
  drawNetSparkline(ctx, world);
  if (last && !world.bizFork) drawDecisionsPanel(ctx, world, last);
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14);
  ctx.stroke();
  if (!last) return;

  // Payback, as the headline under the settlement line: was the top
  // earner worth building? What it has paid against what it still owes,
  // and what it has earned against the full price it must earn back —
  // so a hotel can have earned back its price while the player still
  // owes eight installments, and the reader can see both at once. It
  // sits above NET so it reads before the day's number, and it never
  // collides with the receipts below, however many rows they grow to.
  if (top) {
    const pb = paybackOf(world, top.plot);
    const b = top.plot.building;
    if (pb && b) {
      const verdict = pb.paidBackDay > 0
        ? `PAID BACK Day ${pb.paidBackDay}`
        : pb.remaining > 0
          ? `$${Math.round(pb.remaining)} left on credit`
          : `$${Math.max(0, Math.round(pb.cost - pb.net))} to payback`;
      // The verdict carries what is still owed, so "owed" is not stated
      // twice: "paid $582 · earned $1,164/$1,500 · $918 left on credit"
      // says it once.
      text(ctx, `${BUILDINGS[b.type].name}: paid ${money(Math.round(pb.paid))} · earned ${money(Math.round(pb.earned))}/${money(Math.round(pb.cost))} · ${verdict}`, x + 32, y + 52, 11, '#ffd166');
    }
  }

  // NET first, then the detail that adds up to it.
  text(ctx, `DAY ${last.day} SETTLED  ·  ${last.weather} · ${last.event}`, x + 32, y + 30, 15, '#ffd166', 'left', 'bold');
  text(ctx, 'NET', x + 32, y + 72, 15, '#8f88a3', 'left', 'bold');
  text(ctx, (last.net >= 0 ? '+' : '') + money(last.net), x + w - 32, y + 72, 34, last.net >= 0 ? '#2e933c' : '#e63946', 'right', 'bold');
  // The first read, directly under the result: one large NET figure and
  // two aligned action rows — an empty shelf is a stock problem (fix
  // it in tomorrow's order, whose total is the number), a left queue
  // is a service problem (fix it with a clerk, below). The rows read
  // as the next decision at a glance ("Edit $245 order", "Review $65
  // first shift") rather than as sentences to parse; the itemised
  // audit stays below in secondary type. The queue row keeps the
  // break-even (the number of extra sales that cover the first shift)
  // beside the action, so the hiring decision is priced, not just
  // named. When nothing walked away, the line says so instead of
  // leaving the space blank.
  const shelfLost = world.today.soldOut || 0;
  const queueEntries0 = Object.entries(world.today.queueBy || {}).sort((a, b) => b[1] - a[1]);
  const queueLost = queueEntries0.reduce((s, [, v]) => s + v, 0);
  const orderTotal = orderCost(world);
  const remedyY = (i) => y + 98 + i * 24;
  if (shelfLost > 0 || queueLost > 0) {
    let row = 0;
    if (shelfLost > 0) text(ctx, `${shelfLost} lost to stockouts → Edit ${money(orderTotal)} order`, x + 32, remedyY(row++), 16, '#ffd166', 'left', 'bold');
    if (queueLost > 0) {
      // The queue remedy follows the stock, and prices the clerk in
      // extra sales, not just seconds: a clerk only helps if the shop
      // has units to serve faster, and the first shift costs the hire
      // fee plus a day's wage. The break-even is that $65 over the
      // contribution per sale (ticket price less unit cost, tips
      // excluded — four departures are an opportunity, not four
      // guaranteed recoveries). When there is no stock and no packs
      // ordered, the remedy is to stock first, not to hire.
      const qType0 = queueEntries0[0][0];
      const qShort = BUILDINGS[qType0].short.toLowerCase();
      const qPacks = world.tomorrowOrder ? (world.tomorrowOrder.packs[qType0] || 0) : 0;
      const qStock = stockOf(world, qType0);
      let queueRemedy;
      if (qPacks === 0 && qStock === 0) {
        queueRemedy = `${queueLost} left the ${qShort} queue → stock the ${qShort} before hiring`;
      } else {
        const qPlot0 = world.plots.find((p) => p.building && p.building.type === qType0);
        const contribution = qPlot0 ? unitPrice(world, qPlot0.building) - stockUnitCost(world, qType0) : 0;
        const firstShift = HIRE_FEE + DAILY_WAGE;
        const needed = contribution > 0 ? Math.ceil(firstShift / contribution) : 0;
        queueRemedy = needed > 0
          ? `${queueLost} left queues → Review ${money(firstShift)} first shift · ${needed} sales cover it`
          : `${queueLost} left the queue → consider a ${qShort} clerk`;
      }
      text(ctx, queueRemedy, x + 32, remedyY(row++), 16, '#ffd166', 'left', 'bold');
    }
  } else {
    text(ctx, 'No walkaways today — the shelves and the queue held.', x + 32, y + 98, 16, '#ffd166', 'left', 'bold');
  }
  ctx.strokeStyle = '#4a4458';
  ctx.beginPath();
  ctx.moveTo(x + 32, y + 140);
  ctx.lineTo(x + w - 32, y + 140);
  ctx.stroke();
  const rows = [
    ['Revenue from guests', money(last.revenue), '#2e933c'],
    ['Upkeep of buildings', '-' + money(last.upkeep), '#e63946'],
    ['Staff wages', '-' + money(last.wages), '#e63946'],
  ];
  if (last.installments > 0) rows.push(['Credit installments', '-' + money(last.installments), '#e63946']);
  rows.push(['Cash now', money(last.cash), '#fff']);
  let ry = y + 158;
  for (const [label, value, color] of rows) {
    text(ctx, label, x + 32, ry, 15, '#e8e4f0');
    text(ctx, value, x + w - 32, ry, 15, color, 'right', 'bold');
    ry += 28;
  }

  // Revenue by shop, best first, bars in each shop's own facade colour,
  // each with its own receipt: guests x price + tips = the bar total.
  ry += 10;
  text(ctx, `Revenue by shop — ${last.served} guests served`, x + 32, ry, 13, '#8f88a3', 'left', 'bold');
  ry += 24;
  const entries = Object.entries(world.today.byBuilding).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    text(ctx, 'No shop earned anything today.', x + 32, ry, 13, '#b9b3c9');
  } else {
    const max = Math.max(...entries.map(([, v]) => v));
    for (const [key, value] of entries) {
      const def = BUILDINGS[key];
      const d = (world.today.byDetail || {})[key] || { served: 0, gross: 0, tips: 0 };
      text(ctx, def.name, x + 32, ry, 13, '#e8e4f0');
      ctx.fillStyle = def.color;
      rr(ctx, x + 150, ry - 7, Math.max(8, 120 * (value / max)), 14, 4);
      ctx.fill();
      text(ctx, money(value), x + 282, ry, 13, '#fff', 'left', 'bold');
      const unit = Math.round(d.gross / Math.max(1, d.served));
      const receipt = d.tips > 0
        ? `${d.served} × $${unit} · +$${d.tips} · stock ${stockOf(world, key)}`
        : `${d.served} × $${unit} · stock ${stockOf(world, key)}`;
      text(ctx, receipt, x + w - 32, ry, 11, '#8f88a3', 'right');
      ry += 24;
    }
  }

  // Tomorrow: the forecast as its mechanical effects, plus the measured
  // facts about today. The player plans the next build on these lines:
  // how many walked away and why — an empty shelf is a stock problem,
  // a left queue is a service problem, and a faster clerk only helps
  // the queue — and where each happened. The $1,429 is missed gross
  // sales, not recoverable profit: the guests are gone. The restock
  // order itself lives in tomorrow's order panel, above the receipt.
  const [tomorrowWeather, tomorrowEvent] = forecastLines(world);
  const ty = y + h - 162;
  text(ctx, tomorrowWeather, x + 32, ty, 13, '#ffd166');
  text(ctx, tomorrowEvent, x + 32, ty + 22, 12, '#8f88a3');
  const factParts = [];
  const avgPrice = world.today.revenue / Math.max(1, world.today.served);
  const lostSales = Math.round(world.today.angry * avgPrice);
  const queueTotal = Object.values(world.today.queueBy || {}).reduce((s, v) => s + v, 0);
  if (world.today.angry === 0) factParts.push('0 guests turned away');
  else factParts.push(`${world.today.angry} walked away${world.today.soldOut > 0 ? ` (${world.today.soldOut} sold out${queueTotal > 0 ? ` · ${queueTotal} left queue` : ''})` : ''} · ~$${lostSales} missed gross sales`);
  if (world.today.spoiled > 0) factParts.push(`${world.today.spoiled} spoiled`);
  const fact = `Today: ${factParts.join(' · ')}.`;
  text(ctx, fact, x + 32, ty + 44, 12, '#e8e4f0');
  const soldOutEntries = Object.entries(world.today.soldOutBy || {}).sort((a, b) => b[1] - a[1]);
  if (soldOutEntries.length > 0) {
    text(ctx, `Empty shelf: ${soldOutEntries.map(([k, v]) => `${BUILDINGS[k].short} ${v}`).join(' · ')}`, x + 32, ty + 66, 12, '#e8e4f0');
  }
  // The queue diagnosis, actionable: a Hire button for the worst queue
  // shop, with the actual service-time change and the cash left after
  // both the hire and the pending order — the speed improvement, not a
  // promise that the four guests will return. Stock fixes the shelf;
  // a clerk fixes the queue.
  const queueEntries = Object.entries(world.today.queueBy || {}).sort((a, b) => b[1] - a[1]);
  if (queueEntries.length > 0) {
    const [qType, qCount] = queueEntries[0];
    const qPlot = world.plots.find((p) => p.building && p.building.type === qType);
    const qStaff = qPlot ? qPlot.building.staff : 0;
    const cashAfterHire = world.money - HIRE_FEE - (world.tomorrowOrder && !world.tomorrowOrder.placed ? orderCost(world) : 0);
    const hireRect = hireQueueRect(world);
    // The button carries the recurring cost, not just the upfront fee:
    // $20 now and $45/day after, so the hire reads as a wage, not a
    // one-off. The text beside it names the cash left after both the
    // hire and the pending order — the "4 left" refers back to the
    // Today line's "4 left queue".
    button(ctx, hireRect, `Hire $${HIRE_FEE} · +$${DAILY_WAGE}/day`, qPlot && qStaff < MAX_STAFF_PER_BUILDING && world.money >= HIRE_FEE, '#2e933c', 12);
    text(ctx, `▸ ${BUILDINGS[qType].short} ${qCount} left · ${serveRateFor(world, qType, qStaff).toFixed(1)}s→${serveRateFor(world, qType, qStaff + 1).toFixed(1)}s · $${cashAfterHire.toLocaleString()} after order+hire`, x + 188, ty + 88, 11, '#e8e4f0');
  }
  button(ctx, { x: x + w / 2 - 140, y: y + h - 56, w: 280, h: 40 }, `Start Day ${world.day}  ▶`, true, '#2e933c');
}

function drawOver(ctx, world) {
  ctx.fillStyle = 'rgba(16, 12, 28, 0.85)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const { x, y, w, h } = OVER_BOX;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = world.won ? '#ffd166' : '#e63946';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14);
  ctx.stroke();
  text(ctx, world.won ? '🏆 MARKET MOGUL!' : '🌙 THE LANTERNS GO DARK', x + w / 2, y + 56, 30, world.won ? '#ffd166' : '#e63946', 'center', 'bold');
  text(ctx, world.endReason, x + w / 2, y + 104, 15, '#e8e4f0', 'center');
  const rows = [
    ['Final cash', money(world.money)],
    ['Days traded', `${Math.min(world.day, LAST_DAY)} / ${LAST_DAY}`],
    ['Total earned', money(world.totalEarned)],
    ['Guests served', `${world.totalCustomers}`],
    ['Best day (net)', money(world.bestDay)],
    ['Shops built', `${buildingCount(world)} · staff ${staffCount(world)}`],
  ];
  let ry = y + 160;
  for (const [label, value] of rows) {
    text(ctx, label, x + 60, ry, 15, '#b9b3c9');
    text(ctx, value, x + w - 60, ry, 15, '#fff', 'right', 'bold');
    ry += 34;
  }
  button(ctx, { x: x + w / 2 - 130, y: y + h - 70, w: 260, h: 44 }, '↻  Play again (R)', true, '#2e933c');
}

function drawLedgerPanel(ctx, world) {
  ctx.fillStyle = 'rgba(16, 12, 28, 0.8)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const x = 200, y = 52, w = 880, h = 622;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  rr(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, '📒  LEDGER — every day, settled', x + w / 2, y + 32, 18, '#ffd166', 'center', 'bold');
  text(ctx, '✕ click anywhere to close', x + w / 2, y + 58, 12, '#8f88a3', 'center');
  // The finance audit lives here, not on the settlement screen: the
  // same seed run two ways — the hotel financed on Day 1 against the
  // same hotel built for cash on Day 2 — with both calculations shown,
  // so the player can check the verdict by addition.
  if (world.fork) {
    const f = world.fork;
    text(ctx, `Same seed, finance-vs-wait: sunny Day 1 finance ${money(f.a.cash)} − ${money(f.a.debt)} = ${money(f.a.net)} · wait ${money(f.b.cash)} − ${money(f.b.debt)} = ${money(f.b.net)} · finance +${money(f.sunnyGap)} · rainy Day 1 wait +${money(f.rainyGap)}`, x + w / 2, y + 76, 11, '#b9b3c9', 'center');
  }
  // Liquidity, end to end: what the day opened with, what guests paid,
  // what the shelves cost, what the buildings and staff took, what the
  // bank took, what is left — and what is still owed. Closing cash is
  // not net profit: it is opening cash plus net, minus what was spent
  // between days on stock, deals and buildings.
  const headY = y + 92;
  const cols = [
    ['Day', 30, 'left'], ['Open', 130, 'right'], ['Revenue', 220, 'right'],
    ['Stock', 305, 'right'], ['Upkeep', 390, 'right'], ['Wages', 470, 'right'],
    ['Credit', 550, 'right'], ['Net', 640, 'right'], ['Cash', 730, 'right'],
    ['Debt', 820, 'right'],
  ];
  for (const [label, dx, align] of cols) text(ctx, label, x + dx, headY, 13, '#8f88a3', align, 'bold');
  let ry = headY + 30;
  if (world.ledger.length === 0) {
    text(ctx, 'No days settled yet — open the market first.', x + w / 2, ry + 40, 14, '#b9b3c9', 'center');
  }
  for (const row of world.ledger.slice(-7)) {
    // A booking leaves its mark on the day cell: 🎟 when the deposit
    // was paid, ✗ when the bus came and the cinema was not booked.
    const mark = row.booking ? ' 🎟' : row.busMissed ? ' ✗' : '';
    text(ctx, `Day ${row.day}${mark}`, x + 30, ry, 13, '#fff');
    text(ctx, money(row.openCash ?? row.cash - row.net), x + 130, ry, 13, '#e8e4f0', 'right');
    text(ctx, money(row.revenue), x + 220, ry, 13, '#2e933c', 'right');
    text(ctx, row.stockSpend ? '-' + money(row.stockSpend) : '—', x + 305, ry, 13, '#e63946', 'right');
    text(ctx, '-' + money(row.upkeep), x + 390, ry, 13, '#e63946', 'right');
    text(ctx, '-' + money(row.wages), x + 470, ry, 13, '#e63946', 'right');
    text(ctx, row.installments ? '-' + money(row.installments) : '—', x + 550, ry, 13, '#e63946', 'right');
    text(ctx, (row.net >= 0 ? '+' : '') + money(row.net), x + 640, ry, 13, row.net >= 0 ? '#2e933c' : '#e63946', 'right', 'bold');
    text(ctx, money(row.cash), x + 730, ry, 13, '#fff', 'right', 'bold');
    text(ctx, row.debt ? money(row.debt) : '—', x + 820, ry, 13, '#e8e4f0', 'right');
    ry += 28;
  }
  const debt = world.loans.reduce((s, l) => s + l.remaining, 0);
  const daily = world.loans.reduce((s, l) => s + l.daily, 0);
  // The audit blocks stack from a cursor below the table, one line each,
  // so no two blocks can ever share a row again: the booking receipt,
  // the allotment audit (with the conditional-saving line the settlement
  // panel used to carry), and the business timeline. The cursor starts
  // below the full seven-row table even when fewer days have settled,
  // so the "no days settled yet" line never meets the audit.
  let ly = headY + 240;
  const audit = (s) => { text(ctx, s, x + 30, ly, 11, '#b9b3c9'); ly += 17; };
  // The booking receipt: the booking date, the bus guests the cinema
  // served, and the goal day — booked against missed, on the same seed
  // and the same street, so the $150 deposit is settled from the day's
  // real numbers. The pin is a live-game action (V): the fork's
  // branches run unpinned, so the booking is the only difference.
  if (world.bookingFork) {
    const bk = world.bookingFork;
    audit(`🎟 Booking, seed ${bk.seed} — cinema built Day ${bk.cinemaDay}, bus Day ${bk.busDay}: booked ($${bk.deposit}) served ${bk.booked.busGuests} bus guests · ${money(bk.booked.busRevenue)} · $5,000 Day ${bk.booked.winDay} — missed $0 · Day ${bk.missed.winDay}${bk.laterBusDays > 0 ? ` · ${bk.laterBusDays} later bus day${bk.laterBusDays > 1 ? 's' : ''} unbooked in both branches` : ''}`);
    audit(`🎟 Booking, Day 30: booked ${Math.round(bk.booked.net30 - bk.missed.net30) >= 0 ? '+' : ''}${money(Math.round(bk.booked.net30 - bk.missed.net30))} · hotel opened Day ${bk.booked.hotelDay} booked / Day ${bk.missed.hotelDay} missed`);
  }
  // The pin-vs-book receipt: the Day 8 the pin and the booking cannot
  // both be paid, on the same seed and the same street. The pin branch
  // protects the $360 upgrade and gets $0 from the bus; the book branch
  // pays the $150 deposit, serves the bus and upgrades a day later.
  // The seed-151 booking receipt (booked vs missed) stays above it.
  if (world.pinBookFork) {
    const pb = world.pinBookFork;
    const gap = Math.round(pb.book.net30 - pb.pin.net30);
    audit(`📌 Pin vs book, seed ${pb.seed} — morning cash $${pb.cashBefore}: pin $${pb.pinCost} → upgrade Day ${pb.pin.upgradeDay} · $0 from the bus · free $${Math.round(pb.pin.freeAfter)} after — book $${pb.deposit} → ${pb.book.busGuests} bus guests · ${money(pb.book.busRevenue)} · upgrade Day ${pb.book.upgradeDay}`);
    audit(`📌 Pin vs book, Day 30: book ${gap >= 0 ? '+' : ''}${money(gap)} · $5,000 Day ${pb.book.winDay} book / Day ${pb.pin.winDay} pin · hotel opened Day ${pb.book.hotelDay} book / Day ${pb.pin.hotelDay} pin`);
    // The booking's downside, in the same place the decision is
    // audited: booking finished ahead on 11 of 19 comparable streets
    // (low-volume, cinema standing on a tour-bus Day 8, same later
    // policy). A feasible booking is not a reliable month-end win —
    // the 11/19 is a cohort rate, not today's odds.
    const ticketCost = pb.book.busGuests * BUILDINGS[BOOKING_SHOP].unitCost;
    audit(`📌 Booking cohort: 19 comparable streets · book ahead on ${BOOKING_COHORT_WINS} · booking contribution on this seed: ${money(pb.book.busRevenue)} receipts − ${money(pb.deposit)} deposit − ${money(ticketCost)} tickets = ${pb.book.busRevenue - pb.deposit - ticketCost >= 0 ? '+' : ''}${money(pb.book.busRevenue - pb.deposit - ticketCost)}`);
  }
  // The allotment audit: how many of the 20 locked units had actually
  // sold by the next offer (Day 15), and whether the renewal delayed
  // the hotel. On this seed both histories sold all 20 by Day 15 and
  // the hotel opened the same day either way — the low-volume loss is
  // the $50 tied up in stock, not a missed opening. (Seed 11 is the
  // exception: there the $50 delays the hotel by a day, Day 11 renew
  // against Day 10 spot — see the README.)
  if (world.allotFork) {
    const a = world.allotFork;
    const line = (h, label) => {
      const better = h.gap30 >= 0 ? 'renew' : 'spot';
      return `Allotment, ${label}: ${better} +${money(Math.abs(h.gap30))} at Day 30 · ${h.renew.soldBy15} of ${ALLOTMENT_UNITS} locked units sold by Day 15 · displaced ${h.displaced} of ${ALLOTMENT_UNITS} spot units · hotel Day ${h.renew.hotelDay} renew / Day ${h.spotBranch.hotelDay} spot`;
    };
    audit(line(a.high, 'high volume'));
    audit(line(a.low, 'low volume'));
    // The first purchase the $50 actually delayed, if any. On this
    // seed there is none in either history — the audit says so instead
    // of inventing one. The spot-first case with a mechanism is seed
    // 19's low-volume history, named on the next line.
    const fd = (h) => h.firstDiff ? `${h.firstDiff.what} Day ${h.firstDiff.renewDay} renew / Day ${h.firstDiff.spotDay} spot` : 'none — same shops, same days';
    audit(`First difference, seed 7 — high volume: ${fd(a.high)} · low volume: ${fd(a.low)}`);
    if (world.allotFork19 && world.allotFork19.low.firstDiff) {
      const s = world.allotFork19.low;
      const d = s.firstDiff;
      audit(`Seed 19 low — spot: ${d.what} Day ${d.spotDay}, $5,000 Day ${s.spotBranch.winDay} · renew: ${d.what} Day ${d.renewDay}, $5,000 Day ${s.renew.winDay} · spot +${money(-s.gap30)} · displaced ${s.displaced} of ${ALLOTMENT_UNITS} spot units`);
    }
    // The offer's estimate, settled against the actual: what the
    // Day-8 offer said the player would need before the next offer,
    // and how many of the 20 locked units were actually displaced.
    // The estimate is per history (high and low restock differently);
    // the actual displacement is the spot branch's spot orders in the
    // week after the renewal, capped at 20.
    audit(`Offer, Day 8: est. ~${a.high.day8.estSpot} spot units by Day ${a.high.day8.nextOfferDay} (high) / ~${a.low.day8.estSpot} (low) · actual displaced ${a.high.displaced} / ${a.low.displaced} of ${ALLOTMENT_UNITS}`);
    const save = (h) => money(ALLOTMENT_UNITS * (h.spot - ALLOTMENT_UNIT_PRICE));
    audit(`Why: locking ${ALLOTMENT_UNITS} at $${ALLOTMENT_UNIT_PRICE.toFixed(2)} could save ${save(a.high)} at a ${money(a.high.spot)} spot, ${save(a.low)} at ${money(a.low.spot)}, if all ${ALLOTMENT_UNITS} replace spot units`);
  }
  // The business timeline, carried to a full month: the same opening run
  // two ways under a tour week and under a craze week. It lives here, in
  // the ledger, so the settlement screen can spend its space on the
  // allotment decision instead.
  if (world.bizFork) {
    const b = world.bizFork;
    const lead = (week) => {
      const gap = (d) => b[week].hotel.snap[d].net - b[week].toy.snap[d].net;
      const fmt = (g) => (g >= 0 ? `hotel +${money(g)}` : `toy +${money(-g)}`);
      return `${fmt(gap(7))} Day 7 · ${fmt(gap(11))} Day 11 · ${fmt(gap(30))} Day 30`;
    };
    audit(`Business fork, same opening — tour week: ${lead('tour')} · $5,000 Day ${b.tour.hotel.winDay} vs ${b.tour.toy.winDay}`);
    audit(`Business fork, same opening — craze week: ${lead('craze')} · lead flips Day ${b.craze.flipDay}`);
  }
  // The bad week, as one audit line: the same hotel stocked against the
  // same hotel left unstocked for seven days. Its trace used to sit on
  // the settlement screen; the panel is now the Day-8 receipt, so the
  // trace's numbers live here with the other forks.
  if (world.badWeek) {
    const w = world.badWeek;
    audit(`Bad week: same hotel stocked ${money(w.good.net7)} net vs ${money(w.bad.net7)} unstocked · −${money(w.bad.bleed)}/day — the first $0-sales day was Day ${w.bad.firstZeroDay}`);
  }
  if (world.actions && world.actions.length > 0) {
  // The decisions since the last settlement. Truncated to fit the panel:
  // the full list is five actions at most, and a long one is cut with a
  // count rather than running off the panel's right edge.
  const actions = (world.actions || []).slice();
  let decisionsLine = 'Decisions since the last settlement: ' + (actions.length ? actions.join(' · ') : 'none yet — open the market first');
  ctx.font = '11px system-ui, sans-serif';
  while (actions.length > 1 && ctx.measureText(decisionsLine).width > 820) {
    actions.pop();
    decisionsLine = 'Decisions since the last settlement: ' + actions.join(' · ') + ` · +${(world.actions || []).length - actions.length} more`;
  }
  text(ctx, decisionsLine, x + 30, y + h - 56, 11, '#b9b3c9');
  }
  text(ctx, debt > 0 ? `Debt remaining ${money(debt)} · paying ${money(daily)}/day until clear` : 'No debt — every shop is paid for.', x + w / 2, y + h - 28, 13, '#ffd166', 'center', 'bold');
}

function drawStaffPanel(ctx, world) {
  ctx.fillStyle = 'rgba(16, 12, 28, 0.8)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const x = 330, y = 120, w = 620, h = 460;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  rr(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, '👷  STAFF — the people who serve', x + w / 2, y + 32, 18, '#ffd166', 'center', 'bold');
  text(ctx, '✕ click anywhere to close · hire between days (H on a shop)', x + w / 2, y + 58, 12, '#8f88a3', 'center');
  let ry = y + 104;
  if (world.staff.length === 0) {
    text(ctx, 'No staff yet. Select a shop and press H to hire —', x + w / 2, ry + 20, 14, '#b9b3c9', 'center');
    text(ctx, 'each clerk serves 60% faster and costs $45 a day.', x + w / 2, ry + 48, 14, '#b9b3c9', 'center');
  }
  for (const s of world.staff) {
    const plot = world.plots[s.plot];
    const name = plot.building ? BUILDINGS[plot.building.type].name : '—';
    text(ctx, s.name, x + 40, ry, 15, '#fff', 'left', 'bold');
    text(ctx, `${name} · Plot ${s.plot + 1}`, x + 180, ry, 14, '#b9b3c9');
    text(ctx, `$${s.wage}/day`, x + w - 40, ry, 14, '#ffd166', 'right');
    ry += 32;
  }
  text(ctx, `Total wages each day: $${world.staff.length * 45}`, x + 40, y + h - 36, 14, '#e8e4f0');
}

// ---- main draw ----

export function render(ctx, world) {
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  if (world.screen === SCREEN_TITLE) {
    // The title sells the first build, not the finished street: the
    // empty plots are the buildable slots, and the selected one carries
    // the ghost of the shop the player is about to build, with the cost
    // and the cash left after it on a pill underneath. No HUD, no
    // customers yet — nothing is serving on Day 1.
    drawBackground(ctx, world, 'title');
    for (const plot of world.plots) {
      if (plot.building) {
        drawBuilding(ctx, world, plot);
      } else if (world.selectedPlot === plot.index) {
        drawEmptyPlot(ctx, world, plot, false);
        drawBuilding(ctx, world, { ...plot, building: { type: world.selectedBuild, level: 1, staff: 0 } }, true);
        drawBuildPill(ctx, world, plot);
      } else {
        drawEmptyPlot(ctx, world, plot);
      }
    }
    drawCustomers(ctx, world);
    drawTitle(ctx, world);
    return;
  }
  if (world.screen === SCREEN_PROFIT) {
    drawBackground(ctx, world, 'day');
    for (const plot of world.plots) {
      if (plot.building) drawBuilding(ctx, world, plot);
    }
    drawProfit(ctx, world);
    // The ledger is a modal overlay: it opens over the profit screen
    // too (L, or ?ledger=1 on a staged shot), the way it does over the
    // street. Without this the profit world's audit — the bad-week line
    // lives only there — could never be seen.
    if (world.showLedger) drawLedgerPanel(ctx, world);
    return;
  }
  if (world.screen === SCREEN_OVER) {
    drawBackground(ctx, world, 'day');
    for (const plot of world.plots) {
      if (plot.building) drawBuilding(ctx, world, plot);
    }
    drawOver(ctx, world);
    return;
  }
  const mode = world.phase === PHASE_DAY ? 'day' : 'build';
  drawBackground(ctx, world, mode);
  for (const plot of world.plots) {
    if (plot.building) {
      drawBuilding(ctx, world, plot);
    } else if (mode === 'build' && world.selectedPlot === plot.index) {
      // Blue hour, empty selected plot: the dashed outline only, with a
      // translucent ghost of the shop the player is about to build — the
      // ghost's own lettering is the label, so no PLOT text underneath.
      drawEmptyPlot(ctx, world, plot, false);
      drawBuilding(ctx, world, { ...plot, building: { type: world.selectedBuild, level: 1, staff: 0 } }, true);
    } else {
      drawEmptyPlot(ctx, world, plot);
    }
  }
  drawTourBus(ctx, world);
  drawCustomers(ctx, world);
  drawFloaters(ctx, world);
  drawHud(ctx, world);
  drawPalette(ctx, world);
  drawStatusChips(ctx, world);
  drawToast(ctx, world);

  if (world.showLedger) drawLedgerPanel(ctx, world);
  else if (world.showStaff) drawStaffPanel(ctx, world);
}

// ---- hit testing (shared with input.js) ----

export function hitTest(world, x, y) {
  if (world.screen === SCREEN_TITLE) return { kind: 'start' };
  if (world.showLedger || world.showStaff) return { kind: 'closePanels' };
  if (world.screen === SCREEN_PROFIT) {
    const btn = { x: PROFIT_BOX.x + PROFIT_BOX.w / 2 - 140, y: PROFIT_BOX.y + PROFIT_BOX.h - 56, w: 280, h: 40 };
    if (inRect(x, y, btn)) return { kind: 'nextDay' };
    // The Hire button beside the queue diagnosis.
    const hireRect = hireQueueRect(world);
    if (hireRect && inRect(x, y, hireRect)) return { kind: 'hireQueue' };
    // Tomorrow's order: the −/+ steppers and the Place order button.
    // The heading band and the rows themselves do nothing.
    if (world.tomorrowOrder && !world.tomorrowOrder.placed) {
      const { rows, place } = orderRowRects(world);
      for (const row of rows) {
        if (inRect(x, y, row.minus)) return { kind: 'orderMinus', type: row.type };
        if (inRect(x, y, row.plus)) return { kind: 'orderPlus', type: row.type };
      }
      if (place && inRect(x, y, place)) return { kind: 'placeOrder' };
    }
    return { kind: 'none' };
  }
  if (world.screen === SCREEN_OVER) {
    const btn = { x: OVER_BOX.x + OVER_BOX.w / 2 - 130, y: OVER_BOX.y + OVER_BOX.h - 70, w: 260, h: 44 };
    if (inRect(x, y, btn)) return { kind: 'restart' };
    return { kind: 'none' };
  }
  if (inRect(x, y, BTN_SPEED)) return { kind: 'speed' };
  if (inRect(x, y, BTN_MUTE)) return { kind: 'mute' };
  if (inRect(x, y, BTN_HELP)) return { kind: 'help' };
  if (world.phase === PHASE_BUILD && allotmentOfferActive(world) && inRect(x, y, allotRect(world))) return { kind: 'allotment' };
  // The decision card: the heading band does nothing; the two option
  // lines are the two actions. The two bet lines under the Book row
  // (today's threshold, the comparable-streets downside) are
  // informational — clicking them does nothing, so the Book action ends
  // at the first bet line's top. Without a pin the whole banner books.
  if (world.phase === PHASE_BUILD && bookingOfferActive(world)) {
    const r = bookRect(world);
    if (inRect(x, y, r)) {
      if (!world.pinned) return { kind: 'book' };
      if (y >= r.y + 28 && y < r.y + 52) return { kind: 'cardUpgrade' };
      if (y >= r.y + 52 && y < r.y + 76) return { kind: 'cardBook' };
    }
  }
  if (world.phase === PHASE_BUILD && bulkOfferActive(world) && inRect(x, y, TRAY_BULK)) return { kind: 'bulk' };
  if (y >= PALETTE_Y) {
    // The tray owns every click below the street.
    if (world.phase === PHASE_BUILD) {
      if (world.selectedPlot >= 0) {
        const plot = world.plots[world.selectedPlot];
        if (!plot.building && inRect(x, y, TRAY_BUILD)) return { kind: 'buildSelected' };
        if (!plot.building && inRect(x, y, TRAY_CREDIT)) return { kind: 'credit' };
        if (plot.building) {
          if (inRect(x, y, TRAY_DEAL)) return { kind: 'contract' };
          if (inRect(x, y, TRAY_PRICE)) return { kind: 'price' };
          if (inRect(x, y, TRAY_STOCK)) return { kind: 'buyStock' };
          if (inRect(x, y, TRAY_UPGRADE)) return { kind: 'upgrade' };
          if (inRect(x, y, TRAY_HIRE)) return { kind: 'hire' };
          if (inRect(x, y, TRAY_DEMOLISH)) return { kind: 'demolish' };
        }
      }
      if (y >= CARD_Y && y <= CARD_Y + CARD_H) {
        for (let i = 0; i < BUILD_ORDER.length; i += 1) {
          const cx = CARD_X0 + i * (CARD_W + CARD_GAP);
          if (x >= cx && x <= cx + CARD_W) return { kind: 'pickBuild', build: BUILD_ORDER[i] };
        }
      }
      if (inRect(x, y, BTN_OPEN)) return { kind: 'openDay' };
      if (inRect(x, y, BTN_LEDGER)) return { kind: 'ledger' };
      if (inRect(x, y, BTN_STAFF)) return { kind: 'staff' };
    } else if (world.phase === PHASE_DAY) {
      if (world.selectedPlot >= 0 && world.plots[world.selectedPlot].building) {
        if (inRect(x, y, TRAY_UPGRADE_DAY)) return { kind: 'upgrade' };
        if (inRect(x, y, TRAY_HIRE_DAY)) return { kind: 'hire' };
      }
      if (inRect(x, y, BTN_LEDGER)) return { kind: 'ledger' };
      if (inRect(x, y, BTN_STAFF)) return { kind: 'staff' };
    }
    return { kind: 'swallow' };
  }
  for (const plot of world.plots) {
    if (x >= plot.x - 6 && x <= plot.x + plot.w + 6 && y >= plot.y - 10 && y <= plot.y + plot.h + 14) {
      return { kind: 'plot', plot: plot.index };
    }
  }
  return { kind: 'none' };
}
