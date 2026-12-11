# Domino Roguelike — Headless Balance Simulator

Fast, deterministic Node.js simulator that runs the actual game code (`game_data.json`, `js/state.js`, `js/shop.js`, `js/gamble.js`, `js/map*.js`) with a synergy-aware AI player and logs per-coin, per-tile, per-enhancement, per-pip-type, and per-modifier balance metrics.

## Quick Start

```powershell
# Standard 300-run balance report (smart synergy AI)
node Tools/sim/run-sim.js --runs 300

# Verify 100% bit-for-bit scoring parity against js/scoring.js + run 250 smart runs + 500-run controlled Coin Spotlight Sweep (20 equal starts per coin)
node Tools/sim/run-sim.js --verify-parity --runs 250 --sweep-coins 20 --seed 101

# Wider exploration (forces the bot to test off-meta coins more often)
node Tools/sim/run-sim.js --runs 300 --mode explore

# Test a single coin as a guaranteed starter
node Tools/sim/run-sim.js --runs 100 --force-coin cornerstone_cent

# Test a dedicated Rainbow Tile Collection strategy (optionally pre-painting N tiles Rainbow)
node Tools/sim/run-sim.js --runs 100 --strategy rainbow
node Tools/sim/run-sim.js --runs 100 --strategy rainbow --rainbow-start 5

# Baseline comparison against a random player
node Tools/sim/run-sim.js --runs 100 --mode random
```

## Outputs (`Tools/sim/reports/`, gitignored)
- `report.txt` — Full console summary tables + AI Synergy Proof + Flagged Coin Outliers
- `coins.csv` — Per-coin metrics (pick rate, triggers/wave, pips/mult/xMult/money per wave, wave score share %, nodes survived after acquire, rarity delta, outlier flags)
- `tiles.csv` — Per-tile-face stats (drawn, placed, play %, bend %, arm-end %, loop %, triggers/wave, wave score share %)
- `coin_sweep.csv` — Equal-start spotlight sweep results across all 25 coins (when `--sweep-coins <K>` is used)
- `report.json` — Complete structured JSON payload

## Architecture (All files < 34 KB)
- `engine.js` — Headless Node VM loader for live game files, Mulberry32 seeded PRNG, O(1) rollback `withTempPlacement`, synchronous instrumented `executeWaveSync`
- `wave-eval.js` — Deterministic Expected-Value BFS wave scorer (`evaluateExpectedWave`) & live `js/scoring.js` parity verifier (`verifyScoringParity`)
- `ai-board.js` — Synergy-aware board tactician (adapts bending, All-Fives, Closed Loop setup, Arm-End sprawl, discard hoarding, Crystal/Obsidian/Iron/Rainbow/Unicorn/Forge tactics)
- `ai-macro.js` — Boutique Shop buyer/upgrader, left-to-right coin ordering optimizer, Coin Modifier & Kit targeter, Master Forge resolver, Stamp Card gamble evaluator, and Metro Web pathfinder
- `stats.js` — Telemetry collector, order-independent wave score attribution, rarity-tier benchmarking, outlier detection, and TXT/CSV/JSON exporters
- `run-sim.js` — CLI runner
