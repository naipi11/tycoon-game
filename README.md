[![make.fun · best-tycoon-game-20261203-0400](https://make.fun/badge/best-tycoon-game-20261203-0400.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)
[![rank](https://make.fun/badge/best-tycoon-game-20261203-0400/naipi11/tycoon-game/rank.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)
[![reward](https://make.fun/badge/best-tycoon-game-20261203-0400/naipi11/tycoon-game/reward.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)

# Lantern Market Tycoon 灯火市集大亨

A make.fun entry for **best-tycoon-game-20261203-0400**: a complete HTML5/JS
tycoon game, pure static files under `game/`, no build step, no network
request. Open `game/index.html` in desktop Chrome and play.

## The game

You inherit an empty lantern-lit street with six plots and thirty days to
turn $600 into $5,000.

- **Build** — five original shop types, each with its own cost, price,
  capacity and upkeep: Snack Stall ($120), Tea House ($260), Toy Shop
  ($450), Cinema ($800), Lantern Hotel ($1,400). Click a plot, pick a shop
  (keys 1–5), or press Enter.
- **Trade** — open the market (Space) and customers walk in off the street,
  queue, get served, pay, and leave happy — or storm off if the queue is
  too long. Coins fly visibly to the money counter.
- **Staff** — hire clerks (H) who serve 60% faster at $45/day; the staff
  panel shows who works where.
- **Upgrades** — each shop upgrades to Lv3 (U) for higher prices and
  capacity.
- **Days that differ** — weather (sunny / cloudy / rainy / lantern
  festival) and one-day events (food critic, tour bus, power cut, toy
  craze, heatwave) move footfall and prices.
- **Settle** — every evening the profit screen shows revenue by shop,
  upkeep, wages and net profit, and the ledger (L) keeps every day on
  record. Reach $5,000 by Day 30 to become Market Mogul; end a day below
  $0 and the lanterns go dark.

Keyboard: 1–5 pick a shop, Enter build, U upgrade, H hire, Space open the
market, L ledger, S staff, M mute, Esc close. Mouse: everything is clickable.

## Files

- `game/index.html` — the page (inline CSS, one module script)
- `game/src/config.js` — tuning: prices, weather, events, plot layout
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — the simulation: money, plots, customers, staff, days
- `game/src/render.js` — all Canvas drawing, HUD, panels, hit testing
- `game/src/input.js` — mouse + keyboard
- `game/src/audio.js` — WebAudio synth sound effects (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes (?shot=…)
- `game/src/main.js` — entry point and frame loop
- `main.ts` — hand-in program (Node 22 stdlib only, writes /output)
- `serve.ts` — local static server (`node serve.ts`, port 8080)
- `shots.json` — the four screenshot scenes
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Screenshots

1. `1-title.jpg` — title screen
2. `2-build.jpg` — plot with buildable slots, shop costs, empty-plot panel
3. `3-play.jpg` — mid-day trading: customers, staff, money/day counter
4. `4-profit.jpg` — the profit/settlement screen with the ledger

Taken from the game's own code in headless Chromium via `?shot=…&seed=7`.

## Local check

```sh
node serve.ts            # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```
