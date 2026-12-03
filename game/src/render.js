// Lantern Market Tycoon — the renderer: every pixel is drawn here from the
// world state, on one 1280x720 canvas. No images, no fonts from the network:
// system fonts only. This file also owns the UI geometry, so input.js asks
// it where a click landed (hitTest).

import {
  BUILDINGS, BUILD_ORDER, GOAL_MONEY, LAST_DAY, MAX_LEVEL,
  MAX_STAFF_PER_BUILDING, SIDEWALK_Y, VIEW_HEIGHT, VIEW_WIDTH,
  appealAt, capacityAt, priceAt, upgradeCost,
} from './config.js';
import {
  PHASE_BUILD, PHASE_DAY, PHASE_OVER, PHASE_PROFIT, SCREEN_OVER,
  SCREEN_PROFIT, SCREEN_TITLE, buildingCount, staffCount,
} from './world.js';

// ---- layout ----
export const HUD_H = 64;
export const PALETTE_Y = 604;
export const PALETTE_H = 104;
export const CARD_W = 150;
export const CARD_GAP = 8;
export const CARD_X0 = 16;

export const BTN_OPEN = { x: 812, y: 616, w: 168, h: 44 };
export const BTN_LEDGER = { x: 812, y: 668, w: 80, h: 36 };
export const BTN_STAFF = { x: 900, y: 668, w: 80, h: 36 };
export const BTN_SPEED = { x: 1004, y: 8, w: 74, h: 30 };
export const BTN_MUTE = { x: 1086, y: 8, w: 74, h: 30 };
export const BTN_HELP = { x: 1168, y: 8, w: 96, h: 30 };

const PANEL = { x: 872, y: 380, w: 392, h: 214 };
const PROFIT_BOX = { x: 290, y: 84, w: 700, h: 552 };
const OVER_BOX = { x: 340, y: 120, w: 600, h: 480 };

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

function button(ctx, rect, label, enabled, accent) {
  ctx.fillStyle = enabled ? accent : '#5a5f6b';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, rect.x, rect.y + rect.h - 6, rect.w, 6, 3);
  ctx.fill();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 15, '#fff', 'center', 'bold');
}

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// ---- background ----

function drawBackground(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  const dusk = world.phase === PHASE_DAY
    ? Math.min(1, world.dayTime / Math.max(1, world.dayLength))
    : 0;
  sky.addColorStop(0, dusk > 0.75 ? '#1d2b53' : '#2b3a67');
  sky.addColorStop(0.55, dusk > 0.75 ? '#3d2b52' : '#7e57c2');
  sky.addColorStop(1, '#1a1a2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // Distant rooftops and paper lanterns strung across the sky.
  ctx.fillStyle = '#241d33';
  for (let i = 0; i < 9; i += 1) {
    const x = i * 150 - 20;
    ctx.fillRect(x, 92, 110, 40);
    ctx.beginPath();
    ctx.moveTo(x - 6, 92);
    ctx.lineTo(x + 55, 66);
    ctx.lineTo(x + 116, 92);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255, 210, 120, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 96);
  ctx.quadraticCurveTo(640, 128, 1280, 96);
  ctx.stroke();
  for (let i = 0; i < 14; i += 1) {
    const t = i / 13;
    const x = t * 1280;
    const y = 96 + Math.sin(t * Math.PI) * 16;
    const glow = 0.75 + 0.25 * Math.sin(world.animTime * 2 + i);
    ctx.fillStyle = `rgba(255, 190, 80, ${glow})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c1440e';
    ctx.fillRect(x - 3, y - 2, 6, 3);
  }

  // Ground, sidewalk and street.
  ctx.fillStyle = '#3a3348';
  ctx.fillRect(0, 520, VIEW_WIDTH, 84);
  ctx.fillStyle = '#565064';
  ctx.fillRect(0, 520, VIEW_WIDTH, 6);
  ctx.fillStyle = '#2c2838';
  ctx.fillRect(0, SIDEWALK_Y + 26, VIEW_WIDTH, VIEW_HEIGHT - SIDEWALK_Y - 26);
  ctx.fillStyle = '#ffd166';
  for (let x = 20; x < VIEW_WIDTH; x += 90) {
    ctx.fillRect(x, 588, 46, 5);
  }
}

// ---- buildings ----

function drawBuilding(ctx, world, plot) {
  const b = plot.building;
  const def = BUILDINGS[b.type];
  const { x, y, w, h } = plot;
  const level = b.level;

  // Shadow and plot base.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h + 6, w / 2 + 6, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4458';
  rr(ctx, x - 6, y + h - 8, w + 12, 22, 6);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  if (b.type === 'snack') {
    // Low stall, striped awning, counter, steam.
    ctx.fillStyle = def.color;
    ctx.fillRect(18, 78, w - 36, 58);
    ctx.fillStyle = '#8d3b13';
    ctx.fillRect(18, 128, w - 36, 8);
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i % 2 ? '#fff3e0' : def.color;
      ctx.beginPath();
      ctx.moveTo(10 + i * 30, 62);
      ctx.lineTo(40 + i * 30, 62);
      ctx.lineTo(34 + i * 30, 82);
      ctx.lineTo(16 + i * 30, 82);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = def.roof;
    ctx.fillRect(6, 56, w - 12, 8);
    // A skewer of three dumplings on a stick, above the awning.
    ctx.strokeStyle = '#8d5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(100, 26);
    ctx.lineTo(100, 56);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    for (const dy of [30, 40, 50]) {
      ctx.beginPath();
      ctx.arc(100, dy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(100, 40, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i += 1) {
      const s = (world.animTime * 0.7 + i * 0.33) % 1;
      ctx.beginPath();
      ctx.arc(60 + i * 30, 52 - s * 22, 3 + s * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.type === 'tea') {
    // Green tea house with a curved pagoda roof and round window.
    ctx.fillStyle = def.color;
    ctx.fillRect(22, 66, w - 44, 70);
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath();
    ctx.arc(100, 100, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.roof;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 66);
    ctx.quadraticCurveTo(100, 22, 192, 66);
    ctx.lineTo(182, 66);
    ctx.quadraticCurveTo(100, 36, 18, 66);
    ctx.closePath();
    ctx.fillStyle = def.roof;
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(100, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(88, 112, 24, 24);
  } else if (b.type === 'toy') {
    // Purple toy shop: balloon, star, striped awning.
    ctx.fillStyle = def.color;
    ctx.fillRect(20, 70, w - 40, 66);
    ctx.fillStyle = def.sign;
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(20 + i * 32, 70, 16, 14);
    }
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath();
    ctx.arc(168, 30, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff5d8f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(168, 44);
    ctx.lineTo(168, 62);
    ctx.stroke();
    drawStar(ctx, 34, 34, 12, '#ffd166');
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(100, 104, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    text(ctx, '★', 100, 105, 16, def.color, 'center');
    ctx.fillStyle = '#3d1a5c';
    ctx.fillRect(86, 118, 28, 18);
  } else if (b.type === 'cinema') {
    // Tall dark cinema with a lit marquee.
    ctx.fillStyle = def.color;
    ctx.fillRect(16, 40, w - 32, 96);
    ctx.fillStyle = '#0f1c3d';
    ctx.fillRect(16, 40, w - 32, 14);
    ctx.fillStyle = def.sign;
    for (let i = 0; i < 8; i += 1) {
      ctx.fillRect(24 + i * 20, 44, 12, 6);
    }
    ctx.fillStyle = '#ffd166';
    rr(ctx, 26, 62, w - 52, 26, 4);
    ctx.fill();
    const blink = Math.sin(world.animTime * 4) > 0;
    ctx.fillStyle = blink ? '#ff5d5d' : '#e4572e';
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath();
      ctx.arc(34 + i * 18, 62, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(34 + i * 18, 88, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, 'CINEMA', 100, 76, 15, '#16294f', 'center', 'bold');
    ctx.fillStyle = '#8ecae6';
    ctx.fillRect(80, 96, 40, 40);
    ctx.fillStyle = '#16294f';
    ctx.fillRect(84, 100, 32, 32);
    ctx.fillStyle = '#e0f2ff';
    ctx.fillRect(88, 104, 10, 10);
    ctx.fillRect(106, 104, 10, 10);
    ctx.fillRect(88, 120, 10, 10);
    ctx.fillRect(106, 120, 10, 10);
  } else if (b.type === 'hotel') {
    // Tall amber hotel tower with lit windows.
    ctx.fillStyle = def.color;
    ctx.fillRect(30, 18, w - 60, 118);
    ctx.fillStyle = def.roof;
    ctx.beginPath();
    ctx.moveTo(22, 22);
    ctx.lineTo(100, -2);
    ctx.lineTo(178, 22);
    ctx.closePath();
    ctx.fill();
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const lit = (r + c + level) % 3 !== 0;
        ctx.fillStyle = lit ? '#ffe8a3' : '#5c430f';
        ctx.fillRect(44 + c * 32, 36 + r * 28, 20, 18);
      }
    }
    ctx.fillStyle = '#3d2b08';
    ctx.fillRect(86, 112, 28, 24);
    ctx.fillStyle = def.sign;
    ctx.fillRect(168, 30, 22, 62);
    text(ctx, '宿', 179, 62, 18, '#7f5612', 'center', 'bold');
  }
  ctx.restore();

  // Level stars and sign.
  for (let i = 0; i < level; i += 1) drawStar(ctx, x + 24 + i * 20, y - 6, 8, '#ffd166');
  ctx.fillStyle = 'rgba(20, 16, 32, 0.85)';
  rr(ctx, x + 8, y + h - 26, w - 16, 20, 5);
  ctx.fill();
  text(ctx, `${def.name}  Lv${level}`, x + w / 2, y + h - 15, 12, '#fff', 'center', 'bold');
  if (b.staff > 0) {
    ctx.fillStyle = 'rgba(20, 16, 32, 0.85)';
    rr(ctx, x + w - 78, y + 4, 74, 18, 5);
    ctx.fill();
    text(ctx, `STAFF ×${b.staff}`, x + w - 41, y + 14, 11, '#ffd166', 'center', 'bold');
  }
}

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

function drawEmptyPlot(ctx, world, plot) {
  const selected = world.selectedPlot === plot.index;
  ctx.fillStyle = selected ? 'rgba(255, 209, 102, 0.25)' : 'rgba(255,255,255,0.06)';
  rr(ctx, plot.x, plot.y, plot.w, plot.h, 10);
  ctx.fill();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = selected ? 3 : 2;
  rr(ctx, plot.x, plot.y, plot.w, plot.h, 10);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, `PLOT ${plot.index + 1}`, plot.x + plot.w / 2, plot.y + plot.h / 2 - 14, 15, '#e8e4f0', 'center', 'bold');
  text(ctx, selected ? 'Pick a shop below ↓' : 'Empty — click to build', plot.x + plot.w / 2, plot.y + plot.h / 2 + 12, 12, '#b9b3c9', 'center');
  if (selected) {
    text(ctx, '1–5 choose shop · Enter builds', plot.x + plot.w / 2, plot.y + plot.h / 2 + 32, 11, '#ffd166', 'center');
  }
}

// ---- people ----

function drawPerson(ctx, x, y, coat, bob, mood, scale = 1) {
  const bounce = Math.sin(bob) * 2;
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
  ctx.fillStyle = '#3a2e2a';
  ctx.beginPath();
  ctx.arc(0, -35, 8, Math.PI, 0);
  ctx.fill();
  // Face: eyes, and a mouth that follows the mood.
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
  ctx.restore();
}

function drawThought(ctx, x, y, label, color) {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y - 46, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 6, y - 34, 4, 0, Math.PI * 2);
  ctx.arc(x - 10, y - 28, 2.5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, x, y - 45, 13, color, 'center', 'bold');
}

function drawCustomers(ctx, world) {
  for (const c of world.customers) {
    const bob = world.animTime * 6 + c.bob;
    if (c.state === 'walk' || c.state === 'leave') {
      drawPerson(ctx, c.x, c.y, c.coat, bob, c.mood);
      if (c.state === 'leave' && c.paid > 0) drawThought(ctx, c.x, c.y, '$', '#2e933c');
      if (c.state === 'leave' && c.mood === 'angry') drawThought(ctx, c.x, c.y, '!', '#e63946');
    } else if (c.state === 'queue') {
      const slot = queueSlotOf(world, c);
      drawPerson(ctx, slot.x, slot.y, c.coat, bob, c.mood);
      if (c.wait > c.patience * 0.6) drawThought(ctx, slot.x, slot.y, '…', '#e63946');
    } else if (c.state === 'served') {
      const slot = servedSlotOf(world, c);
      drawPerson(ctx, slot.x, slot.y, c.coat, world.animTime * 2 + c.bob, c.mood);
      drawThought(ctx, slot.x, slot.y, '$', '#2e933c');
    }
  }
  // Staff on duty stand by their shop doors.
  for (const s of world.staff) {
    const plot = world.plots[s.plot];
    if (!plot.building) continue;
    const sx = plot.x + plot.w - 22;
    const sy = plot.y + plot.h - 6;
    drawPerson(ctx, sx, sy, '#f8f9fa', world.animTime * 2 + s.id, 'ok', 0.9);
    ctx.fillStyle = '#2e933c';
    ctx.fillRect(sx - 8, sy - 26, 16, 4);
  }
}

function queueSlotOf(world, customer) {
  const plot = world.plots[customer.plot];
  const queued = world.customers.filter((o) => o.plot === customer.plot && o.state === 'queue');
  const pos = Math.max(0, queued.indexOf(customer));
  return {
    x: plot.x + 16 + (pos % 4) * 26,
    y: SIDEWALK_Y + 8 + Math.floor(pos / 4) * 20,
  };
}

function servedSlotOf(world, customer) {
  const plot = world.plots[customer.plot];
  const served = world.customers.filter((o) => o.plot === customer.plot && o.state === 'served');
  const pos = Math.max(0, served.indexOf(customer));
  return {
    x: plot.x + 34 + (pos % 3) * 56,
    y: plot.y + plot.h - 44,
  };
}

// ---- HUD ----

function drawHud(ctx, world) {
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, 0, VIEW_WIDTH, HUD_H);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, HUD_H - 3, VIEW_WIDTH, 3);

  // Brand.
  text(ctx, '🏮 LANTERN MARKET', 16, 22, 20, '#ffd166', 'left', 'bold');
  text(ctx, '灯火市集大亨 · Tycoon', 16, 46, 12, '#b9b3c9');

  // Money.
  ctx.fillStyle = '#241d33';
  rr(ctx, 300, 10, 210, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(324, 32, 13, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '$', 324, 33, 15, '#7a5200', 'center', 'bold');
  text(ctx, money(world.money), 344, 32, 22, '#fff', 'left', 'bold');

  // Day and goal.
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

  // Weather + event.
  const w = world.weather;
  text(ctx, `${weatherIcon(w)} ${weatherLabel(w)}`, 860, 22, 15, '#e8e4f0', 'left', 'bold');
  text(ctx, world.event.label, 860, 44, 12, '#ffd166');

  // Day progress (only while trading).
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

function weatherIcon(w) {
  return { sunny: '☀', cloudy: '☁', rainy: '☂', festival: '✦' }[w] || '☁';
}
function weatherLabel(w) {
  return { sunny: 'Sunny', cloudy: 'Cloudy', rainy: 'Rainy', festival: 'Festival' }[w] || w;
}

// ---- bottom palette ----

function drawPalette(ctx, world) {
  ctx.fillStyle = '#171226';
  ctx.fillRect(0, PALETTE_Y, VIEW_WIDTH, VIEW_HEIGHT - PALETTE_Y);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, PALETTE_Y, VIEW_WIDTH, 2);
  text(ctx, 'BUILD  ·  click a plot, then a shop  ·  keys 1–5', 16, PALETTE_Y + 12, 11, '#8f88a3', 'left', 'bold');

  BUILD_ORDER.forEach((key, i) => {
    const def = BUILDINGS[key];
    const x = CARD_X0 + i * (CARD_W + CARD_GAP);
    const y = PALETTE_Y + 22;
    const selected = world.selectedBuild === key;
    const afford = world.money >= def.cost;
    ctx.fillStyle = selected ? '#2e2a45' : '#241d33';
    rr(ctx, x, y, CARD_W, 78, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : '#4a4458';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    rr(ctx, x, y, CARD_W, 78, 8);
    ctx.stroke();
    ctx.fillStyle = def.color;
    rr(ctx, x, y, CARD_W, 22, 8);
    ctx.fill();
    ctx.fillRect(x, y + 14, CARD_W, 8);
    text(ctx, `${i + 1} · ${def.name}`, x + 8, y + 12, 12, '#fff', 'left', 'bold');
    text(ctx, `${def.chinese}  ·  ${money(def.cost)}`, x + 8, y + 36, 13, afford ? '#ffd166' : '#e63946', 'left', 'bold');
    text(ctx, `$${priceAt(def, 1)}/guest · cap ${def.capacity}`, x + 8, y + 54, 11, '#b9b3c9');
    text(ctx, `upkeep $${def.upkeep}/day`, x + 8, y + 70, 11, '#b9b3c9');
    text(ctx, def.blurb, x + 8, y + 86, 10, '#8f88a3');
  });

  // Action buttons.
  const openEnabled = world.phase === PHASE_BUILD && buildingCount(world) > 0;
  button(ctx, BTN_OPEN, world.phase === PHASE_DAY ? 'Market open…' : '▶ Open market', openEnabled || world.phase === PHASE_DAY, '#2e933c');
  button(ctx, BTN_LEDGER, 'Ledger', true, '#4361ee');
  button(ctx, BTN_STAFF, `Staff (${staffCount(world)})`, true, '#4361ee');
  text(ctx, 'Space: open day · U: upgrade · H: hire · L: ledger', 1000, 640, 11, '#8f88a3');
  text(ctx, 'Goal: reach $5,000 by Day 30', 1000, 660, 11, '#ffd166');
  text(ctx, `Customers served: ${world.totalCustomers} · Best day: ${money(world.bestDay)}`, 1000, 680, 11, '#8f88a3');
}

// ---- selected plot panel ----

function drawPlotPanel(ctx, world) {
  if (world.selectedPlot < 0) return;
  const plot = world.plots[world.selectedPlot];
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = 'rgba(23, 18, 38, 0.96)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 10);
  ctx.stroke();
  text(ctx, `PLOT ${plot.index + 1}`, x + 16, y + 20, 13, '#8f88a3', 'left', 'bold');
  text(ctx, '✕ Esc', x + w - 16, y + 20, 13, '#8f88a3', 'right');
  if (!plot.building) {
    text(ctx, 'Empty plot', x + 16, y + 52, 18, '#fff', 'left', 'bold');
    text(ctx, 'Pick a shop in the bar below,', x + 16, y + 82, 13, '#b9b3c9');
    text(ctx, 'then click here (or press Enter).', x + 16, y + 102, 13, '#b9b3c9');
    const def = BUILDINGS[world.selectedBuild];
    text(ctx, `Selected: ${def.name} — ${money(def.cost)}`, x + 16, y + 136, 13, '#ffd166', 'left', 'bold');
    text(ctx, `$${priceAt(def, 1)} per guest · capacity ${def.capacity}`, x + 16, y + 158, 12, '#b9b3c9');
    button(ctx, { x: x + 16, y: y + 172, w: 150, h: 30 }, `Build ${money(def.cost)}`, world.money >= def.cost, '#2e933c');
    return;
  }
  const b = plot.building;
  const def = BUILDINGS[b.type];
  text(ctx, `${def.name}  ·  Lv${b.level}`, x + 16, y + 52, 18, '#fff', 'left', 'bold');
  text(ctx, `Earned ${money(b.earned)} · served ${b.served} guests`, x + 16, y + 80, 13, '#b9b3c9');
  text(ctx, `Price $${priceAt(def, b.level)}/guest · capacity ${capacityAt(def, b.level)} · upkeep $${def.upkeep}/day`, x + 16, y + 102, 12, '#b9b3c9');
  text(ctx, `Staff: ${b.staff}/${MAX_STAFF_PER_BUILDING}  (each $${45}/day, serves 60% faster)`, x + 16, y + 124, 12, '#b9b3c9');
  const canUp = b.level < MAX_LEVEL && world.phase === PHASE_BUILD;
  const upCost = upgradeCost(def, b.level);
  button(ctx, { x: x + 16, y: y + 142, w: 170, h: 32 }, canUp ? `Upgrade ${money(upCost)} (U)` : 'Max level', canUp && world.money >= upCost, '#4361ee');
  button(ctx, { x: x + 198, y: y + 142, w: 170, h: 32 }, `Hire staff (H)`, b.staff < MAX_STAFF_PER_BUILDING && world.phase === PHASE_BUILD && world.money >= 20, '#2e933c');
  button(ctx, { x: x + 16, y: y + 182, w: 170, h: 24 }, 'Demolish (40% refund)', world.phase === PHASE_BUILD, '#e63946');
}

// ---- coins, toast ----

function drawCoins(ctx) {
  // Coins are drawn by the caller from world.coins; kept as a helper here.
}

function drawCoinParticles(ctx, world) {
  for (const coin of world.coins) {
    const t = Math.min(1, coin.t);
    const x = coin.x + (coin.tx - coin.x) * t;
    const y = coin.y + (coin.ty - coin.y) * t - Math.sin(t * Math.PI) * 60;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b7791f';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '$', x, y + 1, 11, '#7a5200', 'center', 'bold');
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
  ctx.fillStyle = 'rgba(16, 12, 28, 0.82)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Big lanterns.
  for (const [lx, ly, s] of [[220, 150, 1], [1060, 150, 1], [640, 96, 1.35]]) {
    const glow = 0.8 + 0.2 * Math.sin(world.animTime * 2 + lx);
    ctx.fillStyle = `rgba(255, 120, 60, ${glow})`;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 46 * s, 58 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c1440e';
    ctx.fillRect(lx - 14 * s, ly - 66 * s, 28 * s, 8 * s);
    ctx.fillRect(lx - 14 * s, ly + 58 * s, 28 * s, 8 * s);
    text(ctx, '福', lx, ly + 2, 40 * s, '#ffe8a3', 'center', 'bold');
  }
  text(ctx, 'LANTERN MARKET', 640, 300, 64, '#ffd166', 'center', 'bold');
  text(ctx, 'TYCOON  ·  灯火市集大亨', 640, 352, 26, '#fff', 'center');
  text(ctx, 'An empty street. Six plots. Thirty days. One fortune.', 640, 396, 17, '#b9b3c9', 'center');
  const lines = [
    'Build snack stalls, tea houses, toy shops, cinemas and hotels — each with its own price.',
    'Open the market, watch customers queue, pay and leave happy. Hire staff to serve faster.',
    'Every evening the ledger settles: revenue minus upkeep and wages. Reach $5,000 by Day 30.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 436 + i * 26, 15, '#e8e4f0', 'center'));
  const pulse = 0.65 + 0.35 * Math.sin(world.animTime * 3);
  ctx.fillStyle = `rgba(46, 147, 60, ${pulse})`;
  rr(ctx, 490, 540, 300, 56, 12);
  ctx.fill();
  text(ctx, '▶  CLICK OR PRESS ENTER', 640, 569, 19, '#fff', 'center', 'bold');
  text(ctx, 'Mouse + keyboard · 1–5 pick a shop · Space opens the market · U upgrade · H hire', 640, 636, 13, '#8f88a3', 'center');
}

function drawProfit(ctx, world) {
  const last = world.ledger[world.ledger.length - 1];
  ctx.fillStyle = 'rgba(16, 12, 28, 0.78)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const { x, y, w, h } = PROFIT_BOX;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14);
  ctx.stroke();
  if (!last) return;
  text(ctx, `DAY ${last.day} SETTLED  ·  ${last.weather} · ${last.event}`, x + w / 2, y + 34, 18, '#ffd166', 'center', 'bold');
  text(ctx, 'Profit screen — the evening ledger', x + w / 2, y + 60, 13, '#8f88a3', 'center');
  const rows = [
    ['Revenue from guests', money(last.revenue), '#2e933c'],
    ['Upkeep of buildings', '-' + money(last.upkeep), '#e63946'],
    ['Staff wages', '-' + money(last.wages), '#e63946'],
  ];
  let ry = y + 104;
  for (const [label, value, color] of rows) {
    text(ctx, label, x + 40, ry, 16, '#e8e4f0');
    text(ctx, value, x + w - 40, ry, 16, color, 'right', 'bold');
    ry += 36;
  }
  ctx.strokeStyle = '#4a4458';
  ctx.beginPath();
  ctx.moveTo(x + 40, ry);
  ctx.lineTo(x + w - 40, ry);
  ctx.stroke();
  ry += 22;
  text(ctx, 'NET PROFIT', x + 40, ry, 18, '#fff', 'left', 'bold');
  text(ctx, (last.net >= 0 ? '+' : '') + money(last.net), x + w - 40, ry, 22, last.net >= 0 ? '#2e933c' : '#e63946', 'right', 'bold');
  ry += 44;
  text(ctx, `Cash now: ${money(last.cash)}  ·  Goal ${money(GOAL_MONEY)}  ·  ${last.served} guests served, ${last.angry} walked away angry`, x + 40, ry, 13, '#b9b3c9');
  ry += 30;
  text(ctx, `Tomorrow: ${weatherLabel(world.weather)} — ${world.event.label}`, x + 40, ry, 13, '#ffd166');
  ry += 26;
  text(ctx, world.event.blurb, x + 40, ry, 12, '#8f88a3');
  // Per-building revenue mini-bars.
  ry += 40;
  text(ctx, 'Revenue by shop', x + 40, ry, 13, '#8f88a3', 'left', 'bold');
  ry += 24;
  const entries = Object.entries(world.today.byBuilding);
  if (entries.length === 0) {
    text(ctx, 'No shop earned anything today.', x + 40, ry, 13, '#b9b3c9');
  } else {
    const max = Math.max(...entries.map(([, v]) => v));
    for (const [key, value] of entries) {
      const def = BUILDINGS[key];
      text(ctx, def.name, x + 40, ry, 13, '#e8e4f0');
      ctx.fillStyle = def.color;
      rr(ctx, x + 190, ry - 7, Math.max(8, 300 * (value / max)), 14, 4);
      ctx.fill();
      text(ctx, money(value), x + 500, ry, 13, '#fff', 'left', 'bold');
      ry += 24;
    }
  }
  button(ctx, { x: x + w / 2 - 140, y: y + h - 64, w: 280, h: 44 }, `Start Day ${world.day}  ▶`, true, '#2e933c');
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
  const x = 300, y = 90, w = 680, h = 520;
  ctx.fillStyle = '#171226';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  rr(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, '📒  LEDGER — every day, settled', x + w / 2, y + 32, 18, '#ffd166', 'center', 'bold');
  text(ctx, '✕ click anywhere to close', x + w / 2, y + 58, 12, '#8f88a3', 'center');
  const headY = y + 92;
  text(ctx, 'Day', x + 30, headY, 13, '#8f88a3', 'left', 'bold');
  text(ctx, 'Revenue', x + 150, headY, 13, '#8f88a3', 'right', 'bold');
  text(ctx, 'Upkeep', x + 260, headY, 13, '#8f88a3', 'right', 'bold');
  text(ctx, 'Wages', x + 360, headY, 13, '#8f88a3', 'right', 'bold');
  text(ctx, 'Net', x + 460, headY, 13, '#8f88a3', 'right', 'bold');
  text(ctx, 'Cash', x + 580, headY, 13, '#8f88a3', 'right', 'bold');
  let ry = headY + 30;
  if (world.ledger.length === 0) {
    text(ctx, 'No days settled yet — open the market first.', x + w / 2, ry + 40, 14, '#b9b3c9', 'center');
  }
  for (const row of world.ledger.slice(-12)) {
    text(ctx, `Day ${row.day}`, x + 30, ry, 14, '#fff');
    text(ctx, money(row.revenue), x + 150, ry, 14, '#2e933c', 'right');
    text(ctx, '-' + money(row.upkeep), x + 260, ry, 14, '#e63946', 'right');
    text(ctx, '-' + money(row.wages), x + 360, ry, 14, '#e63946', 'right');
    text(ctx, (row.net >= 0 ? '+' : '') + money(row.net), x + 460, ry, 14, row.net >= 0 ? '#2e933c' : '#e63946', 'right', 'bold');
    text(ctx, money(row.cash), x + 580, ry, 14, '#fff', 'right', 'bold');
    ry += 28;
  }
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
    drawBackground(ctx, world);
    for (const plot of world.plots) drawEmptyPlot(ctx, world, plot);
    drawTitle(ctx, world);
    return;
  }
  drawBackground(ctx, world);
  for (const plot of world.plots) {
    if (plot.building) drawBuilding(ctx, world, plot);
    else drawEmptyPlot(ctx, world, plot);
  }
  drawCustomers(ctx, world);
  drawCoinParticles(ctx, world);
  drawHud(ctx, world);
  drawPalette(ctx, world);
  drawPlotPanel(ctx, world);
  drawToast(ctx, world);

  if (world.showLedger) drawLedgerPanel(ctx, world);
  else if (world.showStaff) drawStaffPanel(ctx, world);
  else if (world.screen === SCREEN_PROFIT) drawProfit(ctx, world);
  else if (world.screen === SCREEN_OVER) drawOver(ctx, world);
}

// ---- hit testing (shared with input.js) ----

export function hitTest(world, x, y) {
  if (world.screen === SCREEN_TITLE) return { kind: 'start' };
  if (world.showLedger || world.showStaff) return { kind: 'closePanels' };
  if (world.screen === SCREEN_PROFIT) {
    const btn = { x: PROFIT_BOX.x + PROFIT_BOX.w / 2 - 140, y: PROFIT_BOX.y + PROFIT_BOX.h - 64, w: 280, h: 44 };
    if (inRect(x, y, btn)) return { kind: 'nextDay' };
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
  if (world.selectedPlot >= 0) {
    const p = PANEL;
    if (inRect(x, y, { x: p.x + 16, y: p.y + 172, w: 150, h: 30 }) && !world.plots[world.selectedPlot].building) return { kind: 'buildSelected' };
    if (world.plots[world.selectedPlot].building) {
      if (inRect(x, y, { x: p.x + 16, y: p.y + 142, w: 170, h: 32 })) return { kind: 'upgrade' };
      if (inRect(x, y, { x: p.x + 198, y: p.y + 142, w: 170, h: 32 })) return { kind: 'hire' };
      if (inRect(x, y, { x: p.x + 16, y: p.y + 182, w: 170, h: 24 })) return { kind: 'demolish' };
    }
    if (inRect(x, y, { x: p.x + p.w - 60, y: p.y + 4, w: 56, h: 28 })) return { kind: 'deselect' };
    // Clicks on the panel itself (not a button) go nowhere: the panel
    // overlaps plot 5, so they must not fall through to the plot.
    if (inRect(x, y, p)) return { kind: 'swallow' };
  }
  if (y >= PALETTE_Y + 22 && y <= PALETTE_Y + 100) {
    for (let i = 0; i < BUILD_ORDER.length; i += 1) {
      const cx = CARD_X0 + i * (CARD_W + CARD_GAP);
      if (x >= cx && x <= cx + CARD_W) return { kind: 'pickBuild', build: BUILD_ORDER[i] };
    }
  }
  if (inRect(x, y, BTN_OPEN)) return { kind: 'openDay' };
  if (inRect(x, y, BTN_LEDGER)) return { kind: 'ledger' };
  if (inRect(x, y, BTN_STAFF)) return { kind: 'staff' };
  for (const plot of world.plots) {
    if (x >= plot.x - 6 && x <= plot.x + plot.w + 6 && y >= plot.y - 10 && y <= plot.y + plot.h + 14) {
      return { kind: 'plot', plot: plot.index };
    }
  }
  return { kind: 'none' };
}
