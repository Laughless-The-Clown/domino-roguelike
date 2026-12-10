# Domino Roguelike — Headless Playtest & Balance Report (2026-12-10)

> **Dataset:** **980 total simulated runs** after syncing `Tools/sim/` to **40/40 bit-for-bit scoring parity** with `js/scoring.js` (including all 42 Coins, 2-tile arm-end / mid-chain hop-over **Rubber** tile, per-half pip paint, and all 5 in-hand **Center Bars**):
> - **250 Smart Synergy AI runs** (26,107 waves, `seed=202`)
> - **630 Controlled Coin Spotlight runs** (15 equal 1-coin starts × all 42 coins)
> - **100 Random Baseline runs** (6,976 waves, `seed=303`)

---

## 1. Executive Summary — Early Sector Difficulty & Overall Pacing

1. **Your hunch about Sectors 1 & 2 is 100% confirmed by the data:**
   - **Sector 1 is nearly unlosable:** Smart AI clears Sector 1 **98.0%** of the time (**100.0% Boss Clear**, 66.2% 1-shot wins, 1.34 avg turns, **2.34× median overkill**). Even a **100% random player** clears Sector 1 **90.0%** of the time (**97.8% Boss Clear**, 44.6% 1-shot wins, 1.88× median overkill).
   - **Sector 2 actually gets *easier* than Sector 1 for a skilled player:** Smart AI's 1-shot rate **rises** from 66.2% (S1) → **71.4% (S2)**, avg turns **drops** from 1.34 → **1.30**, and median overkill **rises** from 2.34× → **2.76×** (98.7% Boss Clear, only 6.1% sector death rate). Player power scales ~5–8× between S1 and S2 once 3–5 Coin slots + Kits/Bars come online, while `computeNodeTarget()` only steps up `3.1×` (`1,600` → `5,595` avg target).
2. **Sectors 3–8 have the opposite shape — huge overkill, low full-run Win Rate (2.4%):**
   - Runs go **much** deeper than on Dec 8 (**Avg Sector 4.50 / 65.2 Avg Nodes**, up from 2.82 / 15.4; **26.5M median peak wave**, max **160.9T**).
   - Yet full 8-sector **Win Rate is only 2.4% (6/250)** even though **Boss Clear% is 92%–100%** in S1–S7 (85.7% in S8) and **Median Overkill is 11.9×–20.5×** in S6–S8!
   - **Why:** Players aren't dying to Bosses (only **19/244** deaths were Bosses; **82** were Surges, **69** Standard, **55** Anomalies). At ~14–15 nodes per sector (~115–120 nodes for a full run), even a **97.5% per-node clear rate** compounds to `0.975^120 ≈ 4.8%` survival — one bricked draw on a high-multiplier Surge/Anomaly ends an otherwise monstrous run.

---

## 2. Per-Sector Difficulty & Pacing Breakdown

### Smart Synergy AI (250 Runs) vs Random Baseline (100 Runs)

| Sector | Smart Runs | Smart Die% | Smart BossClr% | Smart 1-Shot% | Smart AvgTurns | Smart MedOverkill | Smart P90Overkill | Avg Target | Random Die% | Random BossClr% | Random 1-Shot% |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **S1** | 250 | **2.0%** (5) | **100.0%** | **66.2%** | 1.34 | 2.34× | 6.76× | 1,600 | **10.0%** | **97.8%** | **44.6%** |
| **S2** | 245 | **6.1%** (15) | **98.7%** | **71.4%** | 1.30 | 2.76× | 9.96× | 5,595 | **45.6%** | **84.5%** | **24.7%** |
| **S3** | 230 | **20.9%** (48) | **98.9%** | 52.7% | 1.52 | 3.66× | 32.62× | 18,842 | **83.7%** | 72.7% | 23.0% |
| **S4** | 182 | **40.1%** (73) | 92.4% | 42.3% | 1.66 | 4.79× | 75.39× | 70,062 | 87.5% | 100.0% | 35.3% |
| **S5** | 109 | **41.3%** (45) | 95.5% | 35.9% | 1.73 | 7.41× | 275.0× | 224,387 | 100.0% | — | 0.0% |
| **S6** | 64 | **53.1%** (34) | 100.0% | 27.7% | 1.83 | 11.86× | 675.2× | 787,878 | — | — | — |
| **S7** | 30 | **53.3%** (16) | 93.3% | 31.5% | 1.79 | 15.96× | 1,255× | 2,036,366 | — | — | — |
| **S8** | 14 | **57.1%** (8) | 85.7% | 18.4% | 1.94 | 20.50× | 1,648× | 5,951,811 | — | — | — |

**Deaths by Node Type (Smart AI, 244 deaths):** `surge: 82 (33.6%)`, `standard: 69 (28.3%)`, `anomaly: 55 (22.5%)`, `boss: 19 (7.8%)`, `origin: 15 (6.1%)`, `curse: 4 (1.6%)`.  
**Boss Kills (Smart AI):** `The Bottleneck: 6`, `The Tarnish: 6`, `The Anchor: 5`, `The Dampener: 1`, `The Counterfeit: 1`.

**Current Target Formula (`js/map.js` → `computeNodeTarget`):**
`raw = 900 * 3.1^(sector - 1) * (boss ? 1 + 0.03*depth : 1 + 0.08*depth) * (boss ? 2.80 : mult)`

---

## 3. Coin Balance Across All 42 Coins

### Rarity Tier Benchmarks (Much Healthier After Balance Pass 1)
| Rarity | Coins (N≥5) | Avg Wave Share (250 Runs) | Spotlight Avg Sector | Spotlight Avg Nodes |
| :--- | ---: | ---: | ---: | ---: |
| **Common** (\$3–\$5) | 14 (16 total) | **17.3%** (was 21.0%) | 4.53 | 63.11 |
| **Uncommon** (\$6) | 11 (12 total) | **22.4%** (was 23.0%) | 4.26 | 55.58 |
| **Rare** (\$8) | 13 (14 total) | **39.5%** (was 44.6%) | 4.37 | 61.06 |

### Top 10 Starter Coins Overall (Controlled Spotlight Sweep — 15 Equal Starts Each)
| # | Coin | Rarity | Cost | Avg Nodes | Avg Sec | Win% | Share% | $/W | Why It Excels |
| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | **`Ringmaster's Token`** | Rare | \$8 | **83.47** | 4.80 | 0.0% | 1.3%* | \$2.54 | Rule-breaker: any side-touch forms a ×2 Loop! |
| 2 | **`Forge Medallion`** | Rare | \$8 | **79.80** | 4.93 | 6.7% | 16.1% | \$0.00 | Permanent scaling +Mult on Loops. |
| 3 | **`Lantern Loonie`** | Common | \$4 | **79.33** | 4.73 | 6.7% | 10.7% | \$0.59 | `+1 Map Vision` in Fog-of-War lets you dodge Surges & route to Vaults! |
| 4 | **`Minter's Stamp`** | Rare | \$8 | **76.60** | 5.07 | 0.0% | 69.2% | \$0.00 | Huge `3.14x/W` scaling on modified coins. |
| 5 | **`Marathon Quarter`** | Common | \$5 | **75.80** | 4.53 | 0.0% | 16.2% | \$0.00 | Strong early-to-mid scaling Pips engine. |
| 6 | **`Unicorn's Magic Penny`** | Uncommon | \$6 | **73.40** | 4.67 | 6.7% | 23.7% | \$0.00 | Rainbow engine holds steady in healthy Uncommon tier. |
| 7 | **`Oddity Half-Penny`** | Common | \$4 | **71.80** | 5.13 | 0.0% | 27.2% | \$0.00 | Very broad trigger (`3-3` anchor + Quarry `7`/`9`); 5.78 trig/W. |
| 8 | **`Ouroboros Medallion`** | Rare | \$8 | **70.60** | 4.80 | 0.0% | 31.1% | \$0.00 | `2.16x/W` on Loops (154T peak wave!). |
| 9 | **`Foundry Bit`** | Uncommon | \$6 | **69.00** | 4.67 | 0.0% | 30.8% | \$0.00 | High trigger density on Steps 1–2 (4.37 trig/W). |
| 10 | **`Merchant's Florin`** | Common | \$4 | **68.80** | 5.13 | 0.0% | 14.9% | \$0.64 | Consistent early money + pips. |

### Flagged Coin Outliers to Watch
- **Overperforming Commons:**
  - **`First-Step Penny`** (C, \$5): **32.3% Share** (+15.0% vs Common avg, beats Uncommon avg!), 67.4 Spotlight Nodes. Full retrigger on every Step 1 tile is very strong for \$5 Common.
  - **`Oddity Half-Penny`** (C, \$4): **31.4% Share**, 5.78 trig/W, #7 overall in Spotlight (5.13 AvgSec).
  - **`Split-Pip Shilling`** (C, \$4): **27.6% Share**, 67.0 Pips/W.
- **Overperforming Uncommons:**
  - **`Midway Groat`** (U, \$6): Still **44.2% Share** (beats Rare avg 39.5%!), 123.7 Pips/W, 5.15 trig/W because `3-3` is always the base anchor (`3` has 77% play rate).
  - **`Cornerstone Cent`** (U, \$6): **34.7% Share**, 4.86 trig/W (96.4% bend rate).
- **Hottest Rares:**
  - **`Alchemist's Seal`** (R, \$8): Jumped to **79.7% Share**, **4.02×/W**, **7.18 trig/W**, **72% pick rate** because it now triggers on **Enhancements + Pip Types + Center Bars** (3 tile layers!).
  - **`Tails-Up Mark`** (R, \$8): **46.7% Share** + **\$8.60/W** (still prints ~3–4× more money than dedicated econ coins like `Counterfeit Sovereign` \$2.34/W or `Tuning Tuppence` \$2.02/W).
- **Underperformers:**
  - **`Keeper's Koin`** (U, \$6): **38.4 Spotlight Nodes** (lowest of all 42 coins) — resetting stored Mult on *any* discard is too punishing when bad draws force discards.
  - **`Sprawler's Compass`** (C, \$5): **43.8 Spotlight Nodes**, 0.50 trig/W.
  - **`Even-Keel Farthing`** (C, \$4): **42.1 Spotlight Nodes** (lowest Common; `3-3` anchor is odd, unlike `Oddity Half-Penny`).
  - **`Sevenpence`** (R, \$8): **8.4% Share** (9.0% in Spotlight, 58.9 Nodes) — weak for an \$8 Rare.
  - **`High-Roller's Doubloon`** (R, \$8): **43.4 Spotlight Nodes** (lowest Rare in Spotlight despite 37.9% Share late).
- *Note on `Acidic Austral`, `Tuning Tuppence`, and `Devil's Penny` Share%:* Their `0.0%`/`5.9%` Share in this run was caused by a telemetry field typo (`acc.xMult` instead of `acc.xMultProd`) in `Tools/sim/engine.js` — gameplay scoring (`st.liveMult`) was unaffected and verified 40/40 bit-for-bit identical, and the typo has now been fixed for future runs.

---

## 4. Enhancements, Pip Types & Modifiers

- **Tile Enhancements (Wave Share %):** `Crystal` **35.5%** (1,785 shatters / 8,853 waves) > `Charged` **25.8%** > `Obsidian` **20.0%** > **`Rubber` 8.2%** (up **2.5×** from old `Bounce`'s 3.2%!) > `Phantom` (utility, 0% direct share).
- **Pip Types:** `Iron` **9.1%** (`1.11×`) > `Clover` **7.4%** > `Vampire` **3.3%** > `Rainbow` **2.0%** (`+8.5M/W` across 53,822 waves) > `Math` **1.2%** > `Gilded` **1.1%** (`$1.53/W`).
- **Coin Modifiers:** Tightly balanced across all 7 modifiers (`55.1`–`59.0` Nodes+ and `4.58`–`4.67` AvgSec), with `Cracked` (\$4) still slightly leading on cost efficiency (`59.0` Nodes+).

---

## 5. Concrete Tuning Recommendations

1. **Tighten Sectors 1 & 2 (Directly Addresses Early Ease):**
   - Raise **Sector 1 base target** from `900` → **`1,250–1,400`** (or keep `900` on Node 0 Origin and ramp faster across S1/S2).
   - Increase the **S1 → S2 jump** (e.g., use a per-sector curve table `[1300, 7500, 24000, 75000, 220000, 650000, 1800000, 4800000]` instead of a flat `3.1^(sector-1)` power curve):
     - S1 (+44%) & S2 (+35%–45%) get real tension (target ~10–15% Smart AI death rate in S1–S2, ~35–45% Random death rate in S1, and <40% 1-shot rate instead of 66–71%).
     - S6–S8 flatten slightly so strong builds aren't attrition-killed on a single Surge draw, lifting Smart AI full-run Win Rate from **2.4%** toward a healthy **15%–25%**.
   - Consider nudging **Boss multiplier** up slightly in S1–S2 (or trimming non-boss **Surge** multiplier from `1.65×` → `1.45×`) so Bosses feel like the true sector gatekeeper rather than random Surges causing 4× more deaths than Bosses!
2. **Targeted Coin Polish:**
   - **`Alchemist's Seal` (R, \$8):** Now that 3 tile layers trigger it (4.02×/W, 79.7% Share), consider softening Tails from `x1.25` → `x1.15` or triggering only on Tile Enhancements + Pip Types (excluding Center Bars).
   - **`First-Step Penny` (C, \$5):** Consider moving to Uncommon (\$6) or capping to 1 retrigger per wave.
   - **`Midway Groat` (U, \$6):** Tone down from `+28 Pips / +4 Multi` → `+20 Pips / +3 Multi`.
   - **`Keeper's Koin` (U, \$6):** Instead of full reset on Discard, decay by `-2 Multi` (or halve) on Discard.
   - **`Tails-Up Mark` (R, \$8):** Cap or reduce `+$1` on Heads so it stops printing `$8.60/W`.
