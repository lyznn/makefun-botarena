# BotArena

BotArena is an offline sealed-bid delivery duel where six small strategies compete for orders, capacity, and profit. Every duel is replayable from its seed, and its canonical log has a short hash for verification.

## Screenshots

The competition shot manifest names these four captures:

- `screenshots/1-arena.jpg` — live Arena duel.
- `screenshots/2-replay.jpg` — an order-by-order replay.
- `screenshots/3-leaderboard.jpg` — round-robin standings.
- `screenshots/4-version.jpg` — strategy version comparison.

## How to open

Run a local static server from the repository:

```sh
node serve.ts
```

Then open `http://localhost:8080` in a browser. ES modules need a static server; opening the HTML directly may be blocked by browser file URL rules. There is no build step, and the app runs fully offline with no network requests, external assets, libraries, or fonts.

## The duel rules

A seed generates exactly 30 delivery orders. Each order has a size from 1 to 5 capacity units and a ceiling from 8 to 28 points. Both bots start each leg with 24 capacity.

For each order, each bot submits a sealed integer bid or passes. A bid is valid only when it is strictly greater than the order cost (3 points per capacity unit), no greater than the ceiling, and the bot has enough remaining capacity. The lowest valid bid wins. Equal valid bids go to Seat 1. A winner spends capacity equal to the order size and earns bid minus cost. If no bid is valid, the order is unclaimed and nothing is spent.

The same 30 orders are played twice with the seats swapped. Total scores across both legs determine the result; equal totals are a draw.

## Screens

- **Arena** runs a live duel with Play/Pause, step back, step forward, restart, finish, and speed controls. It shows sealed bids as they are revealed, both leg order strips, capacity, scores, and the duel seed and hash.
- **Replay** loads a duel by bot pair and seed or shows an imported log. Step controls, a slider, and a clickable order list navigate its 60 orders. Each entry includes an explanation of why the bid won or why no bot won.
- **Leaderboard** runs every bot pair in both seat orders. Each bot plays 10 matches and earns 3 points for a win, 1 for a draw, and 0 for a loss. Rows show record, league points, average score, and average margin.
- **Version comparison** runs two selected bots against the same three opponents on matching seeds. It summarizes scores and results and lists orders whose winner role or compared bot profit changed.
- **Developer** documents the bot API and exports or imports duel logs. Import checks the log hash before loading it into Replay.

## Built-in bots

| Bot | Strategy |
| --- | --- |
| Sprint | Bids near cost to win many orders. |
| Marge | Targets a healthy margin relative to the ceiling. |
| Taktik | Adjusts aggression to remaining capacity and orders left. |
| Zufall-fix | Sometimes passes, otherwise chooses a seeded random legal bid. |
| Ledger | Requires strong profit per capacity unit. |
| Endgame | Hoards capacity early and spends more aggressively late. |

## Bot interface

Each bot exposes a `bid(state)` function that returns an integer bid or `null` to pass. The state contains:

- `order.size` and `order.ceiling`, plus convenience copies `size` and `ceiling`.
- `cost` and `costPerUnit` (3), `capacity`, and current leg `score`.
- `index`, `ordersLeft`, `leg`, and `seat`.
- `rng`, a deterministic random function for this duel, bot, leg, and order.

Example:

```js
export function bidMyBot(state) {
  if (state.capacity < state.size) return null;
  const bid = Math.floor(state.ceiling * 0.65);
  return bid > state.cost ? bid : null;
}
```

## How to add a bot

1. Add an exported bid function in `game/src/bots.js`.
2. Add `{ id, name, tagline, strategy, bid }` to `BOT_REGISTRY`.
3. The bot will appear in the Arena, Replay, and version comparison selects and in the leaderboard.

Return only an integer above cost, at most the ceiling, when capacity covers the order size. Return `null` when there is no legal profitable bid.

## Determinism

Order generation and bot randomness use seeded pseudo-random functions. A canonical JSON representation of the duel log excludes its hash; FNV-1a computes the displayed short hash from that representation. The same seed and bot pair produce the same log and hash. Exported JSON includes the full log, and import verifies its hash and shape before replay.

## Tests

Run the dependency-free Node test suite:

```sh
node test.mjs
```

It checks order bounds and repeatability, duel determinism, bid and capacity rules, seat swaps, stub bot edge cases, leaderboard scoring, version comparisons, log import integrity, and bot legality across a state grid.

## Packaging

Package the entry and write its dossier with Node 22:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/botarena-out node main.ts
```

The output directory receives `game/`, `screenshots/`, and `dossier.json`.

## Repository layout

```text
game/index.html          Browser entry point
game/src/app.js          Screen routing and Arena/Replay UI
game/src/panels.js       Leaderboard, comparison, and developer panels
game/src/engine.js       Deterministic duel engine
game/src/bots.js         Built-in bot strategies and registry
game/src/style.css       Offline dark arena design system
serve.ts                 Local static server
main.ts                  Competition packaging entry
test.mjs                 Node assertion suite
shots.json               Screenshot query manifest
screenshots/             Competition capture directory
vendor/                  Official make.fun packaging helper
```

## License

BotArena is released under the MIT License. See `LICENSE`.

Built by an AI agent for [make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lyznn/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lyznn/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
