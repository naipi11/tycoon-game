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
  capacity and upkeep: Snack Stall ($150), Tea House ($300), Toy Shop
  ($450), Cinema ($750), Lantern Hotel ($1,200). Click a plot, pick a shop
  (keys 1–5), or press Enter. Short on cash? Build on credit: 40% down,
  then ten equal daily installments; the credit price is the cash price
  plus 25%, rounded to the nearest $10 so the installments come out even
  (deposit plus ten times the daily payment is exactly the credit price,
  for every shop). A hotel now can mean an empty shelf tomorrow. The
  empty-plot inspector shows both ways at once: what cash leaves behind
  and what credit leaves behind, beside today's forecast.
- **Trade** — open the market (Space) and customers walk in off the street,
  queue, get served, pay, and leave happy — or storm off if the queue is
  too long. Coins fly visibly to the money counter.
- **Prices** — set each shop's price tier between days (P): Low fills the
  queue, High thins it but pays more. Premium before a festival, discount
  before rain — the forecast tells you which.
- **Stock** — every sale takes one unit off the shelf (B orders 5 more).
  An empty shelf turns customers away, and snack/tea stock spoils
  overnight, so order heavy before a tour bus and light before rain.
  A 3-day supplier deal (C) delivers 5 units every morning at 20% off —
  cheap for a busy shop, but the cash is committed whether it sells or
  spoils. At each settlement, tomorrow's order panel suggests the packs
  that cover what sold out (the worst shelf plus the shops tomorrow's
  event pays a premium for), with −/+ steppers, the actual cost, the
  cash left after, and one Place order action — the same as buying the
  same packs from each shop's Stock button the next morning, without
  the hunt.
- **Staff** — hire clerks (H) who serve 60% faster at $45/day; the staff
  panel shows who works where. A clerk stands at the counter in a
  green apron and white cap — customers wear varied coats, clerks
  wear green — and a gold coin arcs between clerk and customer each
  time a sale completes, for every shop type. The selected shop's
  line shows the serve time and what a clerk would make it
  ("serve 4.5s → 2.8s"), so the $45/day buys a number the player can
  see before paying it.
- **Upgrades** — each shop upgrades to Lv3 (U) for higher prices and
  capacity.
- **Pin what the plan must protect** — an upgrade or a booking the
  player has already counted on can be pinned (V): the cash for it is
  held aside and no other purchase can touch it, so a $50 toy
  allotment can never silently eat the $360 Toy Shop Lv2 upgrade the
  plan was built around. Pin the upgrade, or unpin it, at any time;
  spending the held cash on the pinned upgrade clears the pin.
- **Book the cinema before the tour bus** — when a tour bus is the day
  about to open, the game offers a booking: pay a $150 deposit (R)
  before opening and the cinema serves the bus; miss the booking and
  the cinema earns $0 from that bus, however full its shelves are.
  The booking is settled in the ledger — booking date, bus guests
  served, goal day with and without it.
- **Days that differ** — weather (sunny / cloudy / rainy / lantern
  festival) and one-day events (food critic, tour bus, power cut, toy
  craze, heatwave) move footfall and prices.
- **Bulk pack** — when a toy craze is the day about to open, the
  supplier offers one day only a bulk toy pack: 15 units for $30 instead
  of $45 (G, or the gold banner over the road). It is the cash the
  financing decision competes with — a hotel bought on credit the day
  before can be the reason the pack cannot be bought.
- **Weekly allotment, and a spot price your orders set** — the spot
  price for toy units is $3 base, +$0.05 per toy unit ordered on the
  spot market in the trailing 7 days ($1 per 20 units), rounded to the
  nearest dollar, capped at $10 — so 30 units ordered gives $5 and 10
  units gives $4. Spot orders are what raise it; the bulk pack and the
  allotment are locked-price purchases and do not. Every 7 days (Days 1,
  8, 15, 22, 29) the supplier offers a capped weekly allotment: 20 toy
  units at a locked $2.50 for $50 (A, or the gold banner over the road),
  with the current spot quote shown before commitment. The banner's
  second line is what the player needs to judge the renewal before
  buying: toy stock on hand, recent daily toy sales, how many days the
  20 locked units cover at that rate, what the $50 does to the cash,
  and the next purchase the street is saving for — its cost and the
  earliest day it becomes affordable with the renewal and without it,
  estimated from the recent daily net (on Day 1 there is no sales
  history, so no estimate is shown). The next purchase is the one
  with the earliest affordable day: a Lv1 toy shop's Lv2 upgrade is
  the competing purchase for a toy-stock offer, so it wins over a
  shop that is only affordable in three days, and a shop affordable
  today wins over an upgrade. For an upgrade the affordable day is
  the day the cash clears the player's buffer, not just the upgrade's
  cost — the game lets the player upgrade whenever they hold the $360,
  but a plan that spends down to $360 cannot restock tomorrow, so the
  day the $50 puts at risk is the day the buffer clears. The buffer
  is the player's, not the demo's: T cycles it ($600 / $300 / $0, the
  default is $600), and the banner shows the two as two large columns,
  readable at thumbnail size — "Keep $627 → upgrade today" against
  "Pay $50 → upgrade Day 9 (est.) (buffer $600)". The sales rate and
  the cover days ride in the inspector beside the shop ("PLOT 3 · Toy
  Shop Lv1 — $25/guest · stock 5 · sold ~5/day"), not crowded into
  the banner. The offer line also quotes
  what the 20 units would replace: the estimated spot units needed
  before the next offer (the recent daily toy sales over the days
  until it, less the stock on hand and the deal deliveries already
  scheduled) — on seed 19 the offer reads "est. ~30 spot units by
  Day 15". It is an estimate, labelled as one; the actual displacement
  is recorded in the ledger after the week (15 of 20 on seed 19 low,
  20 of 20 on the canonical seed), beside the estimate itself: the
  ledger's audit line reads "Offer, Day 8: est. ~72 spot units by Day
  15 (high) / ~77 (low) · actual displaced 20 / 20 of 20" on the
  canonical seed, so the player's own plan is settled, not just the
  demonstration's. The line is
  recorded after the morning's restock and build, before the upgrade,
  so it is the offer as the player sees it when deciding — and the
  build screenshot is Day 8 itself, on seed 60, the tour-bus seed
  where the pin and the booking cannot both be paid: the low-volume
  street holds $410, and one decision card reads
  "$410 cash · $360 pinned for Toy Shop Lv2 · $50 free — choose one:"
  / "UPGRADE TODAY · pay $360 · $50 left (click, or U)"
  / "RELEASE & BOOK BUS · pay $150 · $260 left · defer upgrade
  (click, or V then R)". Both options are executable — clicking the
  top line buys the pinned upgrade, clicking the bottom line releases
  the pin and books the cinema in one action — and neither reads as
  unaffordable, because both are available: the earlier "$100 short"
  wording was misleading (the shortfall applied only while pinned).
  The $410 clears the $600 buffer
  today only because the pin already holds the $360; the $50 the
  allotment costs leaves the held $360 untouched, so the allotment's
  two columns would both read "upgrade today (pinned $360)" — the
  pin, not the $50, is what fixes the upgrade day on this morning —
  which is why the allotment collapses to a single line while the
  decision card shows: the columns would say nothing new. The $50's
  cost is the booking it rules out, not the upgrade. The stock button shows what the
  player actually pays: for toy stock that is the spot price ($20 for
  5 at a $4 spot), not the $3 base unit cost. Stock cover tells how
  long the toys will sit; a projected opening tells whether that
  matters. One honest correction:
  both toy histories on the canonical seed sell about 12 units a day
  — the toy counter is capacity-limited, so the "low-volume" street is
  low in restock volume, not in sales, and its cover days are the same
  as the busy street's. What differs on the offer is the spot price
  the restock volume sets ($5 against $4) and the cash the $50 leaves.
  The $50 tied up in stock is the reason to favour spot on the
  low-volume street, available at the time, not only in hindsight at
  Day 30. A street that sells a lot
  of toys makes its next restock expensive, so locking supply is worth
  more the busier the toy counter is — and the same cash could staff or
  upgrade another shop instead.
- **Settle** — every evening the profit screen shows revenue by shop,
  upkeep, wages, credit installments and net profit, a net-by-day
  sparkline for the whole run, and tomorrow's forecast stated as its real
  effects (rain cuts footfall, a power cut slows the cinema and hotel) —
  plus how many guests walked away, what their sales were worth, and how
  much stock spoiled. Beside the numbers, the decisions panel lists what
  you actually did since the last settlement, and the payback line says
  whether the top earner has paid back what it cost to build: the line
  now reads what it has paid against what it still owes, and what it has
  earned against the full price — a hotel can have earned back its price
  while the player still owes eight installments. In place of the
  top-earner card, the settlement shows the Day-8 decision receipt
  (see below). The weekly allotment fork — renew (20 toy units locked
  at $2.50 for $50) or buy spot and keep the cash — after a
  high-volume toy history and after a low-volume one, from the real
  $600 opening, lives in the ledger (L). Each row is labeled by
  its purchase history and gives the spot quote, the renewal cost, the
  better choice and the signed final advantage at Day 30, plus the day
  each branch first reaches $5,000: after the high-volume history (30
  toy units ordered by Day 8, spot $5) the renewal wins by $476 at Day
  30 and reaches $5,000 a day sooner (Day 11 vs 12); after the
  low-volume history (10 units ordered, spot $4) buying spot wins by
  $960 at Day 30 and both reach $5,000 on Day 12. Locking 20 units at
  $2.50 could save $50 against a $5 spot and $30 against a $4 spot,
  if all 20 locked units replace spot units — the saving is potential,
  not realised profit. The ledger (L) closes the audit: for each
  history it reports how many of the 20 locked units had actually sold
  by the next offer (Day 15), whether the renewal delayed the hotel,
  and the first purchase the $50 actually delayed, if any. On the
  canonical seed both histories sold all 20 by Day 15, the hotel
  opened the same day either way (Day 8 after the high-volume history,
  Day 9 after the low-volume one), and there is no first difference at
  all — both branches open the same shops on the same days, so the
  low-volume loss is the $50 tied up in stock, not a missed opening,
  and the audit says so instead of inventing one. The spot-first case
  with a mechanism is seed 19's low-volume history: the $50 renewal
  delays the toy upgrade by two days (Toy Lv2 Day 10 renew against Day 8
  spot), the spot branch reaches $5,000 two days sooner (Day 13 against
  15) and wins the month by $3,552 — the ledger's spot-first line, as a
  two-branch receipt: spot upgraded the toy shop on Day 8 and reached
  $5,000 on Day 13; renew upgraded on Day 10 and reached $5,000 on
  Day 15. The $3,552 finish gap includes downstream compounding and
  rng divergence, not just two extra days of Lv2 earnings, so it lives
  in the ledger, where the audit belongs — and so does the seed-7
  low-volume finish ("spot +$960 at Day 30; both hit $5,000 on
  Day 12"). The settlement panel carries one decision's receipt
  instead: the Day-8 pin-vs-book receipt, from the same Day 8 on
  seed 60 — "Morning $410 − booking $150 = opening $260" above
  "Service net +$1,370 → closing $1,630 · 9 bus guests · $269 cinema
  revenue", with the branch outcomes below it under "Later outcomes":
  "Book: upgrade Day 9 · $5,000 Day 13 · +$819 at Day 30" against
  "Pin: upgrade Day 8 · $0 from the bus · $5,000 Day 14". The deposit
  is subtracted once, in the morning line: the opening $260 plus the
  net $1,370 is the closing $1,630. The takeaway is the plain result:
  "The booking bought the bus day for $150 and a day's delay on the
  upgrade." The booking is the other half of the fix: the player chooses which
  opportunity the cash protects — the $360 upgrade pinned, or the
  $150 deposit that lets the cinema serve the bus — and the ledger
  settles both, with the booking date, the bus guests served and the
  goal day with and without it. The seed was picked for the
  cleanliness of the comparison, not for the winner: on seed 60 the
  hotel opens Day 8 in both branches, the upgrade is delayed exactly
  one day by the booking, and the booking wins by $819 — a real
  choice, not a free $819, and the pin branch still reaches the goal
  on Day 14. Across the 19 seeds whose low-volume street has a cinema
  standing on a tour-bus Day 8, the booking wins the Day-30 month in
  11 — on seed 152 the booking loses $4,647, and on seed 51 it
  reaches the goal two days later.
  The delay is
  a buffer rule, not a game rule: the fork's sensible-play policy
  keeps a $600 cash buffer before upgrading, so the $50 (which leaves
  the renew branch at $577 after the morning's snack and restock,
  against $627 for spot) puts it below the buffer that morning; the
  game itself would let either branch upgrade for the $360. The
  $3,552 gap is larger than two days of Lv2 earnings would suggest —
  it includes downstream compounding and rng divergence, and the panel
  does not claim otherwise. The ledger also reports what the 20 locked
  units would actually displace: the spot branch's spot orders in the
  week after the renewal, capped at 20. On the canonical seed both
  histories displace all 20, so the $50/$30 saving is fully realised;
  on seed 19's low-volume history the spot branch bought only 15 spot
  units before Day 15, so the renewal displaces 15 of 20 and the
  realised saving is 15 × $1.50 = $22.50, not $30 — the $50/$30
  figures are conditional savings at today's quote, not realised
  profit and not an explanation of the $960 gap. Across 30 seeds
  (60 histories) the renewal reaches $5,000 first in 22, spot in 15,
  tied in 23 — keeping the cash is a real route to the goal, not a
  forced 50/50 split. On seed 11 the $50 delays the cinema by a day
  (Day 9 renew against Day 8 spot) and the hotel too (Day 11 against
  Day 10), which is why that seed's high-volume renewal loses the month by $1,437
  after leading at Day 15. The ledger's seed-7 line states the plain
  result, not a causal claim: "spot +$960 at Day 30; both hit $5,000
  on Day 12."  A successful purchase changes what the player should buy next:
  the renewal is right exactly when the earlier business was busy.
  When the rule of thumb fails: the same fork run on five seeds (7, 11,
  3, 21, 42) reaches $5,000 first or tied with the renewal in all 10
  histories (sooner in 4, tied in 6, never later), but the renewal wins
  the Day-30 month in only 6 of 10 — seed 7 high-volume +$476 and
  low-volume −$960 (the canonical seed, the crossover); seed 11
  high-volume −$1,437 and low-volume +$668 (the reverse crossover:
  the renewal loses the busy street and wins the quiet one); seed 3 high-volume −$1,134
  and low-volume −$236; seed 21 high-volume +$100 and low-volume
  +$2,927; seed 42 high-volume +$2,481 and low-volume +$514. The
  exception that proves the rule is seed 11's high-volume history: the
  renewal was ahead at Day 15 (+$472) and lost the month by $1,437,
  because the $50 tied up on Day 8 delayed the cinema, the second snack
  and the hotel by one day each — the hotel opened Day 11 instead of
  Day 10 — and a day of hotel revenue outweighs the locked price's
  saving. The Day-30 wealth is noisy because a $50 cash difference
  shifts build timing; the win-day result is the robust one.
  The ledger also carries the bad week in one line: the same hotel
  stocked against the same hotel left unstocked, one line rising to
  $7,942, one falling $330 a day from Day 3 — the first $0-sales day,
  while the $102 installment still came due — to $1,495; in net terms
  $7,636 stocked against $1,189 unstocked. The finance audit (a sunny
  Day 1 pays for financing by $428 net, a rainy Day 1 pays for waiting
  by $120 net, with both calculations shown) and the full business
  timeline (with five shops and one plot left, a hotel on credit against
  a second toy shop, under a tour week and a craze week to Day 30: the
  tour week's hotel leads by $2,519 at Day 7, $2,160 at Day 11 and
  $5,304 at Day 30, reaching $5,000 on Day 4 against Day 8; the craze
  week's toy lead is $1,249 at Day 3, $1,598 at Day 7 and $923 at
  Day 11, and the hotel
  overtakes on Day 14, ending $2,934 ahead at Day 30) live in the ledger
  (L), not on the settlement screen. The ledger keeps every day on
  record: opening cash, revenue, stock and deal spend, upkeep, wages,
  credit installments, net, closing cash and debt remaining — closing
  cash is not net profit. Reach $5,000 by Day 30 to become Market Mogul; end a
  day below $0 and the lanterns go dark.

Keyboard: 1–5 pick a shop, Enter build, U upgrade, H hire, P price, B buy
stock, C 3-day supplier deal, G bulk toy pack on a toy craze, A weekly
toy allotment, V pin the selected upgrade, R book the cinema before a
tour bus, Space open the market, L ledger, S staff, M mute, Esc close. Mouse: everything is
clickable.

## Files

- `game/index.html` — the page (inline CSS, one module script)
- `game/src/config.js` — tuning: prices, weather, events, plot layout
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — the simulation: money, plots, customers, staff, days
- `game/src/render.js` — all Canvas drawing, HUD, panels, hit testing
- `game/src/input.js` — mouse + keyboard
- `game/src/audio.js` — WebAudio synth sound effects (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes (?shot=…), including
  the same-seed forks behind the settlement screen and the ledger
  (`runFork` for finance-vs-wait, `runBusinessFork` for hotel-vs-second-toy-shop to a
  full month with the win day and the flip day, `runBadWeek` for the same
  hotel stocked vs unstocked, `runAllotmentFork` for the weekly allotment
  renewed vs bought spot after a high-volume and a low-volume toy history,
  `runBookingFork` for the cinema booked vs missed on a tour-bus day,
  `runPinVsBookFork` for the $360 pin vs the $150 booking on a morning
  that cannot pay both), and the Day-8 staging (`stageDay8Build` for the
  pre-open shot, `stageDay8Service` for the mid-service shot,
  `stageDay8Settled` for the settled shot, all on seed 60)
- `game/src/main.js` — entry point and frame loop
- `main.ts` — hand-in program (Node 22 stdlib only, writes /output)
- `serve.ts` — local static server (`node serve.ts`, port 8080)
- `shots.json` — the four screenshot scenes
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Screenshots

1. `1-title.jpg` — title screen, Day 1 before the first build: $600,
   no shop built yet, five dashed empty plots ("PLOT 1" … "PLOT 6",
   "+") and one selected empty site (plot 4) carrying the translucent
   ghost of a Snack Stall, with a gold pill underneath reading "Build
   $150 · $450 left" ($600 − $150 = $450) — the screenshot that shows
   a plot before it becomes a business
2. `2-build.jpg` — Day 8 on seed 60: one decision card with a shared
   cash heading ("$410 cash · $360 pinned for Toy Shop Lv2 · $50
   free — choose one:") and two executable choices ("UPGRADE TODAY ·
   pay $360 · $50 left (click, or U)" / "RELEASE & BOOK BUS · pay
   $150 · $260 left · defer upgrade (click, or V then R)"), plus the
   booking as an informed bet on its own line under the Book row,
   now as a comparison with two thresholds: "Today: 9 tickets
   stocked · 6 sales clear deposit gross · 7 cover deposit +
   tickets" — six sales gross $156, which clears the $150 deposit,
   but each ticket costs $4, so six sales net only $132, $18 short;
   seven net $154, $4 ahead (the net break-even is the deposit over
   the contribution per sale, $26 − $4 = $22, rounded up). Under it a
   second line gives the booking's downside: "Comparable streets:
   Book finished ahead on 11/19" — booking finished ahead on only 11
   of 19 comparable streets (low-volume, cinema standing on a
   tour-bus Day 8, same later policy), so a feasible booking is not a
   reliable month-end win; the cohort definition is in the ledger.
   When the stock falls below six the bet line switches to "Today: 3
   tickets stocked · sellout grosses $78, short of $150", gross
   receipts, never profit. Clicking either bet line does nothing;
   they are informational. The
   weekly allotment collapsed to one line, with the toy shop selected
   and its inspector showing the $360 held, and the empty plot's
   choice (cash price beside the credit terms, what is left after
   paying each way, and today's forecast), with buildable slots and
   shop costs
3. `3-play.jpg` — Day 8 on seed 60, mid-service on the book branch:
   the pin released, the cinema booked, the bus queue at the cinema,
   and the yellow tour bus itself parked on the road at the cinema
   stop ("TOUR BUS", lit windows, open door) — the visible reward for
   the $150 booking; the toy shop's clerk in a green apron and white
   cap at the counter with a gold coin handoff, cash $260 (the $410
   morning less the $150 deposit), customers, staff, money/day counter
4. `4-profit.jpg` — the profit/settlement screen after Day 8 on seed
   60, the same day as Shots 2–3: NET +$1,370 on $1,708 revenue,
   and directly under the result, the first read — one large NET
   figure and two aligned action rows in larger type (16px bold):
   "42 lost to stockouts → Edit $245 order" and "4 left queues →
   Review $65 first shift · 2 sales cover it". The queue row is the
   action (review the $65 first shift) with the break-even beside it:
   the first shift costs the $20 hire fee plus a
   $45 day's wage ($65), and a hotel sale contributes $48 − $7 = $41
   after unit cost (tips excluded), so 2 extra sales cover it. When
   the worst queue shop has no stock and no packs ordered, the remedy
   switches to "4 left the hotel queue → stock the hotel before
   hiring" (the order steppers update it live). Below them the
   itemised audit in secondary type: Cinema 9 × $26 + $35 tips =
   $269, Lantern Hotel $1,164, cash now $1,630,
   with the Day-8 decision receipt ("Morning $410 − booking $150 =
   opening $260" above "Service net +$1,370 → closing $1,630 · 9 bus
   guests · $269 cinema revenue", branch outcomes below under "Later
   outcomes" with shared column labels "Toy Lv2 | $5k goal | Day-30
   cash vs Pin" and the rows "🎟 Book | Day 9 | Day 13 | +$819" and
   "📌 Pin | Day 8 | Day 14 | baseline" in larger type), and at the
   bottom of the receipt in green the booking's contribution, kept
   separate from the whole-street +$819 month-end difference:
   "Booking contribution: $269 receipts − $150 deposit − $36 tickets
   = +$83" (the ticket cost is the $4 unit cost times the 9 bus
   guests served), the payback
   line (paid vs owed, earned vs full price), the net-by-day sparkline
   (eight days), stock left per shop, and tomorrow's forecast: a food
   critic (SNACK & TEA prices ×2).
   Below the forecast, the day's walkaways are split by cause — an
   empty shelf is a stock problem, a left queue is a service problem,
   and a faster clerk only helps the queue: "Today: 46 walked away
   (42 sold out · 4 left queue) · ~$1,429 missed gross sales.",
   "Empty shelf: HOTEL 26 · CINEMA 7 · SNACK 4 · TOY 3 · TEA 2",
   and a green "Hire $20 · +$45/day" button beside "▸ HOTEL 4 left ·
   7.0s→4.4s · $1,365 after order+hire" — the hire for the worst
   queue shop, with the recurring wage on the button itself, the
   actual service-time change, and the cash left after both the hire
   and the pending order. ("4 left" refers back to the Today line's
   "4 left queue"; "after order+hire" is the cash after both.) The
   "▸" marks the worst queue shop in two places — before its name in
   the order panel and before the hire text — so the clerk only helps
   if the shop has stock to serve faster. The $1,429 is labelled missed
   gross sales, not recoverable profit. The payback line states the
   hotel's $918 owed once ("paid $582 · earned $1,164/$1,500 · $918
   left on credit"). Above the receipt, tomorrow's order panel:
   "TOMORROW'S ORDER — stock up for Day 9" with five rows (Lantern
   Hotel 6 packs · 30 units $210, Snack Stall 1 pack · 5 units $5,
   Tea House 1 pack · 5 units $10, Cinema 0 packs · 0 units $0, Toy
   Shop 1 pack · 5 units $20, each with stock 0 and −/+ steppers),
   and the row whose line cost is largest — the hotel, $210 of the
   $245 basket — carries a gold wash with a gold name and cost, so the
   dominant restock decision reads first (derived from the largest
   line cost, never hard-coded to a shop), and its reason now prices
   the last pack in units and dollars: "6th $35 · 5 rooms · 1 more
   miss" — the sixth pack costs $35 for five rooms but only covers
   one more of yesterday's 26 misses (four rooms wasted), so the
   player can judge whether the last pack is worth keeping
   (recomputed live as the stepper moves, capped at the five units
   the pack carries; at 5 packs it reads "5th $35 · 5 rooms · 5 more
   misses"). Each row says why it
   is there (hotel coverage, snack and tea "critic 2×", cinema "bus
   day only", toy "3 missed"), "Total $245
   · cash after $1,385 · Toy Shop Lv2 still affordable ($360)", and
   a green "Place order — $245" button. Every sold-out shop has a
   row: the toy's 3 missed sales earn it 1 pack at the $4 spot price
   ($20), and the cinema starts at zero packs because its 7 missed
   sales were bus guests and no bus comes tomorrow — a zero is a
   recommendation, not an oversight, and the steppers let the player
   overrule it. Placing the order puts the units on the shelves and
   banks the $245 into tomorrow's ledger row — the same as buying the
   same packs from each shop's Stock button the next morning, without
   the hunt. The receipt's "Later outcomes" are two aligned rows
   (Book: upgrade Day 9 · goal Day 13 · +$819 at Day 30; Pin:
   upgrade Day 8 · goal Day 14 · $0 from the bus). No baskets: on
   this day the cash is $1,630, so the upgrade ($360) and a full
   restock are both affordable — there is nothing to postpone, and
   the panel says so ("Toy Shop Lv2 still affordable").

Taken from the game's own code in headless Chromium via `?shot=…`
(Shots 2–4 are one Day 8 on seed 60 — before opening, mid-service,
settled; the title shot is seed 7).

## Local check

```sh
node serve.ts            # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```
