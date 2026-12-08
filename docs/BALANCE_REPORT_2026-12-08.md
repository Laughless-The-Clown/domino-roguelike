# Domino Roguelike — Headless Balance Simulator & Playtest Report (2026-12-08)

> **Purpose:** Complete technical handoff and data-backed balance report for Laughless, future Antigravity sessions, and Gemini Web collaboration (via `gemini-mirror`).

---

## 1. Executive Summary

1. **Built a fast, deterministic Headless Balance Simulator** in `Tools/sim/` (6 modular Node.js files, all `<= 36 KB`) that executes the live `game_data.json` and game modules with a synergy-aware AI player — verified **40/40 boards bit-for-bit identical** to `js/scoring.js`.
2. **Ran 1,600+ simulated runs** across a 750-run full balance benchmark (250 smart runs + 500 controlled starter-coin spotlight runs), a 400-run Rainbow collection study, and a 480-run `Unicorn's Magic Penny` A/B test.
3. **Shipped the `Unicorn's Magic Penny` rework live (`main` commit `95bfba9`)** after confirming via A/B testing that `1 pip or Rainbow` + Heads `x1.1 Multi` + Tails `Paint tile or adjacent Rainbow (this node)` lifts Rainbow builds from a 2.70-sector trap to a healthy 3.03-sector / 1.59M median peak archetype without breaking Uncommon balance.
4. **Identified clear balance outliers ready for the next tuning pass:**
   - **Too strong for rarity:** `Tails-Up Mark` (Uncommon — #1 coin in the entire game, beating all Rares), `Alchemist's Seal` (Uncommon — 51.4% wave share, above Rare average), `Cornerstone Cent` (Common — 35.7%–37.6% share due to nearly free 90° bends), `Midway Groat` (Uncommon — 40.7%–44.2% share due to `3-3` center anchor).
   - **Underperforming for rarity:** `Ledger Token` (Uncommon), `Sprawler's Compass` (Uncommon), `Echo Sovereign` (Uncommon), `Bounce` enhancement (3.2% share).
   - **Progression wall:** `computeNodeTarget()` in `js/map.js` compounds `1.26^nodesCleared` globally across sectors without resetting per sector, causing 53% of smart-AI runs to die in Sector 3 and 0% to reach Sector 8 despite 579K median / 4.2T max wave scores.

---

## 2. How the Headless Simulator Works (`Tools/sim/`)

### Architecture (All Files `< 36 KB` for `gemini-mirror`)
| File | Role |
| :--- | :--- |
| `Tools/sim/engine.js` | Loads live `game_data.json`, `js/data.js`, `js/map-pieces.js`, `js/map-macros.js`, `js/map-generator.js`, `js/state.js`, `js/shop.js`, `js/gamble.js`, `js/map.js` in a Node `vm` sandbox with no-op DOM/audio/canvas stubs and a Mulberry32 seeded PRNG. Provides O(1) rollback `withTempPlacement()` and synchronous instrumented `executeWaveSync()`. |
| `Tools/sim/wave-eval.js` | Deterministic expected-value BFS wave scorer (`evaluateExpectedWave()`) used by the tactical AI + live parity verifier (`verifyScoringParity()`). |
| `Tools/sim/ai-board.js` | Synergy-aware board tactician: evaluates every legal `(tile, socket, orientation)` placement using exact expected wave score plus lookahead (1-step Closed Loop setup, hand connectivity, `Tinker's Washer` 5-placement push, `Sprawler's Compass` 4-arm-end step, `Scrappy Slug` discard hoarding, `Crystal` shatter avoidance when lethal, `Obsidian` restraint, `Rainbow`/`Unicorn` clustering, `Forge Medallion` scaling). |
| `Tools/sim/ai-macro.js` | Boutique Shop buyer/upgrader (including selling weak early coins to upgrade late), left-to-right coin ordering optimizer (`+Pips/+Mult` left, `xMult` right, `Magnetic`/`Polarized` aligned), Modifier & Kit targeter, Master Forge resolver, Stamp Card gamble evaluator, and Metro Web Boss pathfinder. |
| `Tools/sim/stats.js` | Telemetry collector, order-independent wave score share attribution, rarity-tier benchmarks, automated outlier flagging, and TXT/JSON/CSV exporters. |
| `Tools/sim/run-sim.js` | CLI entrypoint supporting standard runs, controlled starter-coin spotlight sweeps, Rainbow strategy testing, random baselines, and parity checks. |

### Proof the AI Plays to Its Coins (Not Random)
| Metric | Random Baseline (50 runs) | Smart Synergy AI (250 runs) |
| :--- | ---: | ---: |
| **Avg Sector / Avg Nodes** | 1.36 / 11.1 | **2.82 / 15.4** |
| **Median Peak Wave Score** | 22,116 | **578,963** (max 4.23T) |
| **90° Bend Rate (with vs without `Cornerstone Cent`)** | 67.2% vs 65.1% | **95.1% vs 20.5%** |
| **All-Fives Hit Rate (with vs without `Nickel of Fives`)** | 14.1% vs 19.9% | **57.9% vs 31.9%** |
| **Closed Loops / Wave (with vs without Loop Coins)** | 0.09 vs 0.10 | **0.54 vs 0.39** |
| **Arm Ends / Wave (with vs without `Sprawler's Compass`)** | 2.71 vs 2.74 | **3.06 vs 2.90** |
| **Discards / Node (with vs without `Scrappy Slug`)** | 3.12 vs 2.77 | **2.78 vs 4.17** |

### CLI Commands (PowerShell)
```powershell
# 1. Verify bit-for-bit scoring parity against js/scoring.js + run 250 smart runs + 500-run spotlight sweep
node Tools/sim/run-sim.js --verify-parity --runs 250 --sweep-coins 20 --seed 101

# 2. Quick 150-run smart check after editing game_data.json (~25s)
node Tools/sim/run-sim.js --runs 150 --seed 42

# 3. Controlled spotlight sweep only (equal 1-coin start for all 25 coins)
node Tools/sim/run-sim.js --runs 50 --sweep-coins 20 --seed 101

# 4. Dedicated Rainbow collection test (organic or pre-painted)
node Tools/sim/run-sim.js --runs 100 --strategy rainbow --force-coin unicorn_coin
node Tools/sim/run-sim.js --runs 100 --strategy rainbow --rainbow-start 5

# 5. Wider shop exploration / random baseline
node Tools/sim/run-sim.js --runs 200 --mode explore
node Tools/sim/run-sim.js --runs 100 --mode random
```

- **Outputs** write to `Tools/sim/reports/` (gitignored): `report.txt`, `report.json`, `coins.csv`, `tiles.csv`, and `coin_sweep.csv`.
- **Maintenance Rule:** Pure numeric edits in `game_data.json` (costs, pips, mults, xMults, rarities, trigger thresholds) are automatically picked up by the simulator. If you add a **new trigger type or side effect** to `js/scoring.js`, mirror it in `Tools/sim/engine.js` and `Tools/sim/wave-eval.js`, then run `--verify-parity` to confirm 40/40 bit-for-bit parity.

---

## 3. Balance Findings (750-Run Pre-Rework Benchmark)

> **Dataset:** 250 full Smart AI runs (7,862 waves) + 500 Controlled Starter-Coin Spotlight runs (20 equal starts per coin across all 25 coins). Note: `Unicorn's Magic Penny` was reworked *after* this baseline (see Section 4).

### Rarity Tier Benchmarks
| Rarity | Coins | Avg Wave Share (250 Runs) | Spotlight Avg Sector | Spotlight Avg Nodes |
| :--- | ---: | ---: | ---: | ---: |
| **Common** (\$4–\$5) | 10 | 21.0% | 2.83 | 15.13 |
| **Uncommon** (\$6) | 9 | 23.0% | 2.99 | 15.87 |
| **Rare** (\$8) | 6 | 44.6% | 2.95 | 16.21 |

### Top Overperformers for Their Rarity
| Coin | Rarity & Cost | Key Stats | Root Cause |
| :--- | :--- | :--- | :--- |
| **`Tails-Up Mark`** | Uncommon (\$6) | **#1 of 25 in Spotlight** (3.50 Sector, 18.75 Nodes), 7.5–8.0 trig/W, 42.9% Share, **+\$6.48–\$6.99/wave** | Fires on *every* Tails flip from *every* other coin — simultaneously an S-tier score engine and a 5× stronger money printer than every dedicated economy coin. |
| **`Alchemist's Seal`** | Uncommon (\$6) | **51.4% Share** (beats 44.6% Rare avg!), 3.85 trig/W, **1.84x** geo mult/W + 70.6 Pips/W | Triggers on both Tile Enhancements *and* Pip Types (plus Unicorn paints), granting Rare-tier compounding `x1.25` at Uncommon cost. |
| **`Cornerstone Cent`** | Common (\$4) | **35.7%–37.6% Share** (beats Uncommon avg!), 5.74 trig/W, +89.7 Pips/W + 6.0M/W, 3.05 Spotlight Sector | Bending a non-double tile 90° has almost zero gameplay downside (95.1% bend rate), making it a ~6-trigger/wave \$4 powerhouse. |
| **`Midway Groat`** | Uncommon (\$6) | **40.7%–44.2% Share**, 5.47 trig/W, +126.6 Pips/W + 6.4M/W | Center Base Tile is always `3-3` (pip `3` has an **84.6%** play rate vs 41–54% for all other pips), giving `3 or 4` huge trigger density. |
| **`Foundry Bit`** & **`Oddity Half-Penny`** | Common (\$4) | **28.8%** & **28.1%–30.6%** Share (Common avg 21.0%); `Oddity` fires 6.50×/W | Very broad triggers (`Step 1–2`; `Odd` covers `3-3` base + Quarry `7`/`9`). |

### Underperformers & Nuanced Cases
- **`Ledger Token` (Uncommon, \$6):** **2.3%–7.2% Share**, \$0.80–\$1.26/W, 4% pick rate. Completely outclassed by `Tails-Up Mark` (\$6.48/W) and even Common `Merchant's Florin` (\$1.20/W, 12.9% Share).
- **`Sprawler's Compass` (Uncommon, \$6):** Triggers only **0.35–0.50×/wave** (needing 4+ simultaneous Arm Ends), yielding **8.9%–11.0% Share** and `1.06x` mult.
- **`Echo Sovereign` (Uncommon, \$6):** Only **10.1%–13.4% Share** (+14.6 Pips/W once per wave).
- **`Forge Medallion` (Rare, \$8) — Strong, NOT Actually Weak:**
  - Flagged low on average `Share%` (15.0%–16.6%) only because loops occurred on **26.2% of waves** (avg 0.45 loops/wave, ~representative of a human player; avg `+36.7M`, max `+142M` stored), giving 0% share on non-loop Waves 1–2.
  - In the Controlled Spotlight Sweep, however, `Forge Medallion` ranked **#4 overall out of all 25 coins** (**17.15 avg nodes**, beating 4 of the 5 other Rares, with an **80.8B** peak wave). Keep as-is or only minor polish.

### Tile Enhancements, Pip Types, Modifiers & Progression Scaling
- **Tile Enhancements (Wave Share %):** `Crystal` **34.3%** (even with 25% node shatter) > `Charged` **19.2%** > `Obsidian` **17.7%** > `Bounce` **3.2%** (weak because re-scoring parent skips coin triggers) | `Phantom` (free placement utility, high value).
- **Pip Types:** `Iron` **11.2% Share** (`1.14x`) and `Clover` **9.0% Share** lead scoring; `Gilded` generates **\$2.06/wave**; `Vampire` **2.0%**; `Rainbow` **1.7%** organically (jumped massively with `Unicorn's Magic Penny`).
- **Pip Values:** Pip `3` = **84.6%** play rate (`3-3` anchor); Pip `0` = **41.7%** (lowest play rate, most discarded); Quarry high-pips `7/8/9` dominate tile share (**17%–26%**; Crown `9` averages **4.09** coin triggers/wave because it counts as Double + Odd + High Sum).
- **Coin Modifiers:** `Cracked` (\$4) had the highest `Nodes+` (9.85) despite 469/556 shatters; `Weighted (Heads/Tails)` (\$4) outperformed `Double-Headed/Tailed` (\$7) on cost-efficiency.
- **Sector Target Scaling Wall (`js/map.js`):** `computeNodeTarget(sector, state.nodesCleared, mult)` computes `900 * 2.45^(sector-1) * 1.26^(totalNodesCleared) * mult`. Because `nodesCleared` never resets per sector, targets explode into tens of millions by Sector 3–4 (Deaths by Sector in 250 runs: S1=6, S2=76, **S3=132 (53%)**, S4=29, S5=7, S6–8=0).

---

## 4. Rainbow Collection Study & `Unicorn's Magic Penny` Rework (Live)

### Why Rainbow Failed Previously (400-Run Study)
- **Payoff was already strong at critical mass:** Pre-painting 5–10 Rainbows (including `3-3`) produced **89.6%–97.9% chain waves**, **+24.5M to +44.4M/wave** (max **+315M**), and **1.69M** median peak wave (nearly 3× baseline).
- **Supply was the bottleneck:** Trying to force Rainbow from a 0-Rainbow start averaged only **3.0 permanent Rainbows** in a ~32-tile bag (13.3% chain waves, +2.5M/W, 2.75 Avg Sector — worse than baseline 2.89).

### Live Rework (`Unicorn's Magic Penny`, Commit `95bfba9`)
- **Trigger:** `PIP_OR_PIP_TYPE` (`1` pip or `Rainbow` tile)
- **Heads:** `x1.1 Multi` (`xMult: 110`)
- **Tails:** Paint triggering tile Rainbow (temporarily overwriting other pip types for this node only); if already Rainbow, spread Rainbow to a random adjacent non-Rainbow tile (fallback `+15 Pips` if all neighbors are already Rainbow).
- **Verified A/B Impact (60 runs/case, same seeds):**
  - Old Unicorn Starter: `2.70` Sector | `14.2` Nodes | `368K` Med Peak | `24.6%` Chain Waves | `+4.4M/W` RainMult
  - **New `Unicorn's Magic Penny` Starter:** **`3.03` Sector** | **`15.9` Nodes** | **`1.59M` Med Peak (4.3×!)** | **`44.1%` Chain Waves** | **`+33.3M/W` (max +570M!)** | `11.8%` own Share (`1.11x/W`)
  - Built-in Heads/Tails tension keeps `x1.1` squarely in the healthy Uncommon tier (even `x1.15` stayed in check at 3.00 Sector / 17.4% Share).

---

## 5. Recommended Next-Session Handoff Agenda

When starting the next balance session, pick from these concrete tuning targets and re-run `node Tools/sim/run-sim.js --runs 200 --sweep-coins 15 --seed 101` before & after each batch:

1. **Nerf / Re-Tier the 4 Top Outliers:**
   - **`Tails-Up Mark` (Uncommon, \$6):** Strongest candidate for nerf or promotion to **Rare (\$8)** (e.g., cap money payout / remove `+$1` on Heads, or drop to `+12 Pips` / `+2–3 Mult`, or move to Rare).
   - **`Alchemist's Seal` (Uncommon, \$6):** Consider moving to **Rare (\$8)** or softening Tails from `x1.25` → `x1.15` (or triggering only on Tile Enhancements, not Pip Types).
   - **`Cornerstone Cent` (Common, \$4):** Tone down from `+20 Pips / +3 Multi` → `+12 Pips / +2 Multi` (closer to `Copper Penny` / `Oddity Half-Penny`), or promote to Uncommon.
   - **`Midway Groat` (Uncommon, \$6):** Tone down from `+28 Pips / +4 Multi` → `+20 Pips / +3 Multi` (or shift pips away from `3` if desired).
2. **Buff Underperformers:**
   - **`Ledger Token` (Uncommon, \$6):** e.g., `+2 Mult per $5 banked` on Heads / `+$4` on Tails (or add `x1.1` per \$15 banked).
   - **`Sprawler's Compass` (Uncommon, \$6):** Lower threshold from `4` → `3` Arm Ends, or boost payoff when hitting 4+.
   - **`Echo Sovereign` (Uncommon, \$6):** Have Retrigger actually re-score tile enhancements/coins (not just raw base pips ×2).
   - **`Bounce` Enhancement:** Consider allowing `Bounce` to also re-trigger tile coins on the parent tile.
3. **Review `computeNodeTarget()` Cross-Sector Scaling (`js/map.js`):**
   - Decide whether Sector 8 is meant to be beatable by strong runs (~20%–40% win rate for skilled play) — if so, reset `depthIdx` per sector (or soften `1.26^depthIdx` / `2.45^(sector-1)`), and verify target win rates in the simulator!
