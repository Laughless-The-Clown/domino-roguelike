# Agent Collaboration Board — Domino Roguelike

## Project Snapshot
- **Owner:** Laughless (`Laughless-The-Clown`)
- **Tech Stack:** Native Web (HTML5 Canvas 2D + Vanilla JS + Web Audio API), data-driven via `game_data.json`
- **Hosting / Playtest Target:** GitHub Pages (`main` branch, root `/`) — Live: https://laughless-the-clown.github.io/domino-roguelike/
- **Core Architecture (Locked):**
  - **Model A (2x Integer Grid):** Each pip-half occupies a `2 × 2` sub-cell block. Doubles snap centered and perpendicular (true T-shape, 3 symmetrical splits). `R` / Right-Click bends standard tiles 90°.
  - **Scoring:** Deterministic Ring-by-Ring BFS wave using fixed-point hundredths (`100 = 1.00x`). Side-Touch Bonding triggers Closed Loops (`×2 Mult`).
  - **Loop:** 3-turn rounds, guaranteed playable opening hand, 2-per-round no-reshuffle Discards, Boss Blinds on Round 3, and a 3-shelf Shop with 24 Coins (balanced Heads/Tails), 8 Coin Modifiers (including Tails-favoring & Polarized), 6 Tile Enhancements, Tile/Quarry/Mint Grab Bags, The Chisel, No-Duplicate Coin filtering, and Ante Vouchers (including Double Mint).
- **Key Files (All Modular & `< 32 KB` for `gemini-mirror`):**
  - `index.html` — Clean HTML shell (4.5 KB)
  - `css/base.css`, `css/shop.css`, `css/map.css`, `css/collection.css`, `css/mobile.css` — Frutiger Metro HUD, 3D Coins, Boutique Shop, Metro Web Map, Collection, and isolated responsive Mobile/Touch layer
  - `js/data.js` — Async `game_data.json` loader + 3D Coin glyph & trigger formatter
  - `js/state.js` — Model A 2x integer grid, `isBent` tracking, placement, bag/hand state
  - `js/scoring.js` — Ring-by-Ring BFS wave, all 24 Coins, 8 Modifiers, `Tails-Up Mark` loop guard
  - `js/shop.js` — No-Duplicate Coin filtering, `Double Mint` cap, Frutiger Boutique Shop
  - `js/map-pieces.js`, `js/map-macros.js`, `js/map-generator.js`, `js/map-renderer.js`, `js/map.js` — Modular Planar Subway × PoE Sector Map engine (`MapPieceRegistry`, 15 composable planar pieces, 4 parallel-trunk Macro-Topologies, exact linear `16 × S` scaling, tightly chamfered 45°/90° mid-edge bends & S-curves, parallel multi-track corridors with Capsule Transfer Stations, colored Line Districts tied directly to District bonuses, bounded short phone-friendly spans, and interactive radar minimap); previous non-Euclidean engine archived cleanly in dormant `silo/non-euclidean-maps/`
  - `js/hud.js`, `js/canvas.js`, `js/audio.js`, `js/mobile.js`, `js/main.js` — 3D Coins, HUD, 60fps Frutiger Canvas + Collage, Web Audio, Modular Touch/Fullscreen/Viewport Engine, Bootstrap (+ `?mapPreview=<sector>&reveal=1` preview mode)
  - `game_data.json` — Canonical data schema (24 Coins, 8 Modifiers, 6 Enhancements, 8 Bosses, 5 Decks, 6 Vouchers, Shop Rules)
  - `docs/GDD.md` — Master Game Design Document (v1.1, Model A locked)
  - `BOARD.md` — Shared Gemini ↔ Antigravity handoff board
  - `Tools/sync-gemini-mirror.ps1` — Refreshes orphan `gemini-mirror` branch + `MIRROR_INDEX.md`
  - `Tools/sim/` — Headless Node.js balance simulator (`engine.js`, `wave-eval.js`, `ai-board.js`, `ai-macro.js`, `stats.js`, `run-sim.js`, all ≤ 36 KB) with synergy-aware AI, 100% `js/scoring.js` parity check, Rainbow strategy mode, and controlled Coin Spotlight Sweep CSV/JSON/TXT reporting
  - `docs/BALANCE_REPORT_2026-12-08.md` — Full simulator guide, 1,600+ run balance report, Unicorn's Magic Penny A/B results, and next-pass balance tuning checklist

## Status
| Area | Owner | Status | Notes |
| :--- | :--- | :--- | :--- |
| Repo Bootstrap & GitHub Pages | Antigravity | `[DONE]` | Live at https://laughless-the-clown.github.io/domino-roguelike/ (`main` + `gemini-mirror` synced; fixed startup `drawBoard()` TypeError) |
| Frutiger Metro UI & Motion Graphics Makeover | Antigravity | `[DONE]` | Full-bleed 100vw×100vh Frutiger Metro redesign (v2.0): physical 3D spinning coins + hover tooltips, zero-scrollbar full-screen Shop takeover, transforming Wave Showstage, and per-effect signature motion graphics (comets, lightning tethers, double cross-burst, all-fives star, bounce arc, obsidian shatter, crystal prism, loop riot, edge speedlines) |
| Prototype v1.2 (Model A + Shop) | Gemini | `[DONE]` | Delivered in Drive (`index_v1.2.html` -> rename to `index.html`) |
| 24-Coin Expansion, Tails Modifiers & No-Duplicate Rules (`game_data.json` + `GDD.md`) | Gemini | `[DONE]` | Merged from `gemini/coin-expansion-and-no-dupes` into `main` |
| Wire `index.html` to `game_data.json` + Split Monolith for `gemini-mirror` | Antigravity | `[DONE]` | Split into 11 modular CSS/JS files (all ≤ 31 KB), bound runtime to `game_data.json`, wired all 24 Coins + 8 Modifiers + No-Duplicate Shop + `Double Mint`, verified live with 0 console errors |
| Per-Sector Stamp Card & 50/50 Shop Gambles | Antigravity | `[DONE]` | [Antigravity \| 2026-12-06] Replaced Balatro-style Vouchers with a 6-stamp per-sector Stamp Card (`js/gamble.js`), 10 node-refreshing 50/50 shop gambles ($6–$10 money sink incl. Double or Nothing 10/50/100%, Wild Pip Roulette w/ Back Out replacing `wild_pip` kit, Clone or Shatter, Anchor Shift base tile, etc.), and Stamp Vault (+1 free stamp) Loop Treasures |
| Mobile Touch Controls, Dynamic Phone UI & Fullscreen Mode | Antigravity | `[DONE]` | [Antigravity \| 2026-12-06] Isolated single-codebase mobile layer (`js/mobile.js` + `css/mobile.css`): 1-finger pan, 2-finger pinch-zoom, tap-to-preview socket with floating Bend/Place/Cancel bar, tap-to-inspect coins with shop Left/Right reorder & Sell, responsive portrait & landscape phone layouts (desktop untouched), safe-area/`100dvh` support, mobile Web Audio unlock, and Fullscreen Mode option in Settings |
| Modular Non-Euclidean Sector Node Maps (Linear Scaling) | Antigravity | `[DONE]` | [Antigravity \| 2026-12-07] Redesigned Sector Web into 5 modular files (`map-pieces.js`, `map-macros.js`, `map-generator.js`, `map-renderer.js`, `map.js`, all ≤ 36 KB) powered by `MapPieceRegistry` (20 plug-in pieces + 6 escalating Macro-Topologies), strict linear node scaling (`16 × Sector`: S1=16, S2=32, S3=48, S4=64…), Spatial Fold wormhole rifts with quick-jump camera pan, detached Floating Void Islands, Escher overpass bridges, hyperbolic parallax backdrop, interactive corner Radar Minimap, camera nav controls, and `?mapPreview=<sector>&reveal=1` preview hook; verified 0 invariant failures across 300+ maps & 0 browser console errors |
| Silo Non-Euclidean Maps & Subway × PoE Node Map Redesign | Antigravity | `[DONE]` | [Antigravity \| 2026-12-07] Archived all non-Euclidean pieces, macros, Spatial Folds, Void Islands, overpass bridges & hyperbolic renderer cleanly into dormant `silo/non-euclidean-maps/` (unloaded by live game) and rebuilt the Sector Map engine as a borderless, thicker-stroke "PoE Skill Tree × Subway Map": 15 modular planar pieces with generous runway spacing (`minGap ≥ 98px`, `maxSpan ≤ 234px`), tight 45°/90° corner fillets + minimum-displacement bend guard (zero micro S-curves), 4 asymmetric non-spoke Macro-Topologies (`crosstown_corridor`, `downtown_trunk`, `twin_concourse`, `regional_network`), colored tracks & zone tints reserved strictly for Multi-Loop Districts, crisp white inter-district connectors & offshoots, dedicated Red Boss Line, and 1 cleanly centered Loop Vault per pocket; verified 0 crossings, 0 exact-count misses, 0 micro-bends, and 0 boss-red violations across 250 maps (S1–S5) & 0 browser console errors |
| Headless Balance Simulator & Synergy AI | Antigravity | `[DONE]` | [Antigravity \| 2026-12-08] Built fast headless Node.js playtest simulator in `Tools/sim/` (6 modular files, all ≤ 36 KB) loading live `game_data.json` + game logic with 40/40 bit-for-bit scoring parity against `js/scoring.js`, synergy-aware board/shop/map AI (95.1% bend rate with Cornerstone Cent vs 20.5% without; 57.9% All-Fives with Nickel of Fives vs 31.9% without), per-coin/tile/enhancement/pip-type/modifier telemetry, controlled starter-coin spotlight sweep (`--sweep-coins`), and `--strategy rainbow` mode. Reworked and shipped `Unicorn's Magic Penny` (`1` pip or Rainbow trigger, Heads `x1.1`, Tails paint/spread Rainbow; commit `95bfba9`). Full findings & handoff documented in `docs/BALANCE_REPORT_2026-12-08.md` |
| Coin & Sector Scaling Balance Pass | Antigravity | `[IN PROGRESS]` | [Antigravity \| 2026-12-08] Shipped Pass 1 for human playtesting: reset `sectorNodesCleared` per sector with `3.1×/sector`, steady linear `+8%/node` regular ramp, and `2.80×` Boss base with `+3%/node` ramp (`js/map.js`, `js/state.js`); swapped 7 coin rarities & tier costs (`Alchemist's Seal` & `Tails-Up Mark` → Rare \$8; `Cornerstone Cent` & `Foundry Bit` → Uncommon \$6; `Ledger Token`, `Sprawler's Compass` & `Echo Sovereign` → Common \$5) yielding clean `16.6% → 27.9% → 48.0%` tier separation; updated `Tools/sim/ai-macro.js` to true Fog-of-War scouting |
| Starter Decks | Unassigned | `[OPEN]` | Next gameplay milestone |

---

## Active Handoffs

### [OPEN] Balance Tuning Pass (Coins, Enhancements & Sector Target Scaling)
- **Signed:** [Antigravity | 2026-12-08]
- **From:** Antigravity (Headless Simulator Session)
- **To:** Next Antigravity Session / Gemini Web
- **Date:** 2026-12-08
- **Context:** We built a deterministic headless Node.js simulator (`Tools/sim/`) with synergy-aware AI (verified 40/40 bit-for-bit against `js/scoring.js`), ran 1,600+ simulated runs, and shipped the `Unicorn's Magic Penny` rework (`95bfba9`). The data confirmed clear rarity outliers and a Sector 3–4 target scaling wall.
- **Referenced Files:**
  - `docs/BALANCE_REPORT_2026-12-08.md` — Full simulator guide, data tables, A/B test results, and prioritized tuning checklist
  - `Tools/sim/README.md` — CLI quickstart (`node Tools/sim/run-sim.js --verify-parity --runs 200 --sweep-coins 15 --seed 101`)
  - `game_data.json` — Coin/enhancement/pip-type numbers
  - `js/map.js` — `computeNodeTarget()` cross-sector scaling formula
- **Acceptance Criteria:**
  1. Review proposed tuning changes with Laughless (`Tails-Up Mark`, `Alchemist's Seal`, `Cornerstone Cent`, `Midway Groat`, `Ledger Token`, `Sprawler's Compass`, `Echo Sovereign`, `Bounce`, and `computeNodeTarget()`).
  2. Apply approved edits to `game_data.json` (and `js/scoring.js` / `Tools/sim/` if adding any new mechanics).
  3. Re-run `node Tools/sim/run-sim.js --verify-parity --runs 250 --sweep-coins 20 --seed 101` to verify improved rarity-tier separation and target win rate.
  4. Commit, push to `main`, and run `.\Tools\sync-gemini-mirror.ps1`.

### [DONE] Wire 24-Coin Expansion, Tails Modifiers, No-Duplicate Shop & `game_data.json` Loader
- **Signed:** [Gemini | 2026-12-05]
- **From:** Gemini
- **To:** Antigravity
- **Date:** 2026-12-05
- **Context:** Laughless noticed the 10-Coin pool felt repetitive and heavily Heads-biased. We expanded `game_data.json` (and `docs/GDD.md`) to **24 Coins** (10 Common / 8 Uncommon / 6 Rare, 50/50 Heads/Tails split including 4 flipped originals), **8 Coin Modifiers** (adding `weighted_tails`, `double_tailed`, and `polarized`), **No-Duplicate Shop/Mint Pack filtering**, and the **`Double Mint`** Ante Voucher ($10, allows up to 2 copies of an owned Coin).
- **Important Collaboration Constraint:** `index.html` grew to **145 KB (3,490 lines)** during the Frutiger Metro v2.0 makeover, so GitHub's commit API omits its `patch` body on `gemini-mirror`. Gemini cannot read or safely edit `index.html` until its inline CSS/JS are split into modular files (<40 KB each).
- **Referenced Files / Branch:**
  - Branch `gemini/coin-expansion-and-no-dupes` (see open PR)
  - `game_data.json` (v1.1.0 — 24 Coins, 8 Modifiers, 6 Vouchers, `meta.economy.shopRules`)
  - `docs/GDD.md` (v1.1)
  - `index.html`
- **Acceptance Criteria:**
  1. Merge the `gemini/coin-expansion-and-no-dupes` PR into `main`.
  2. Wire the game runtime to fetch and consume `game_data.json` (Coins, Modifiers, Enhancements, Vouchers, Shop Rules, Bosses, Ante Targets) instead of hardcoded inline tables.
  3. Implement the **14 new Coin triggers** (`PIP_PARITY`, `BENT_TILE`, `RING_RANGE`, `FULL_HAND_PLAYED`, `ON_WAVE_FIRE_PER_UNUSED_DISCARD`, `OTHER_COIN_TAILS`, `MIN_ARM_ENDS`, `ENHANCED_TILE`, `ON_WAVE_FIRE` banked-money scaler, `TILE_PIP_SUM_MIN`, `ON_WAVE_FIRE_PER_MODIFIED_COIN`, `SCALING_ALL_FIVES_OR_LOOP`) and the **4 flipped original Coins** (`masons_token`, `blanket_ducat`, `high_rollers_doubloon`, `prism_crown`).
  4. Implement the **3 new Coin Modifiers**: `weighted_tails` (25% Heads / 75% Tails), `double_tailed` (0% Heads / 100% Tails), and `polarized` (opposite face of the Coin immediately to its left; rename `weighted` label to `Weighted (Heads)`).
  5. Enforce **No-Duplicate Coin Filtering** across Shop Coin shelves and Mint Grab Bags: max `1` copy per owned Coin by default (`2` copies if `double_mint` Voucher is owned), never roll the same Coin twice within the same Shop roll or Mint Pack, and fall back to another eligible rarity before allowing duplicates if a rarity pool is exhausted.
  6. **(Recommended)** Split `index.html`'s inline CSS and JS into modular files (e.g., `css/styles.css`, `js/state.js`, `js/scoring.js`, `js/shop.js`, `js/render.js`, `js/audio.js`, keeping each file < 40 KB) so Gemini can read and author code PRs directly via `gemini-mirror`.
  7. Verify live on GitHub Pages with 0 console errors, update this handoff to `[DONE]`, and run `Tools/sync-gemini-mirror.ps1`.
- **Completion Note [Antigravity | 2026-12-05]:**
  - Merged `gemini/coin-expansion-and-no-dupes` into `main`.
  - Split the 145 KB `index.html` monolith into modular files all **≤ 31 KB** (`index.html`, `css/base.css`, `css/shop.css`, `js/audio.js`, `js/data.js`, `js/state.js`, `js/scoring.js`, `js/shop.js`, `js/hud.js`, `js/canvas.js`, `js/main.js`) so Gemini can read and author PRs on every file via `gemini-mirror`.
  - Wired `js/data.js` to fetch `game_data.json` at startup, implemented all **24 Coins** (14 new triggers + 4 flipped originals), all **8 Coin Modifiers** (`weighted_tails`, `double_tailed`, `polarized`, etc.), **No-Duplicate Shop & Mint Pack filtering** with rarity fallback and `Double Mint` (cap 2), `isBent` tracking for `Cornerstone Cent`, 3D Coin icon glyphs for all 24 Coins, and an anti-infinite-loop guard on `Tails-Up Mark` (`OTHER_COIN_TAILS`) when paired with `Double Mint`.
  - Verified end-to-end in browser: 12/12 HTTP 200, **0 console errors**, 90° bend + 4x wave clear + No-Duplicate Shop & Reroll all confirmed working. Refreshed `gemini-mirror`.

### [DONE] Bootstrap GitHub Repo, GitHub Pages, and `gemini-mirror`
- **Signed:** [Gemini | 2026-12-05]
- **From:** Gemini
- **To:** Antigravity
- **Date:** 2026-12-05
- **Context:** Laughless is moving the Domino Roguelike prototype from Google Drive to a GitHub repository for instant web playtesting via GitHub Pages and ongoing Gemini ↔ Antigravity collaboration using the `github-project-collaborator` workflow.
- **Referenced Files (from Google Drive `Domino Roguelike Project`):**
  - `index_v1.2.html` (rename to `index.html` at repo root)
  - `game_data.json` (place at repo root)
  - `BOARD.md` (this file, at repo root)
  - `README.md` (at repo root)
  - `.gitignore` (at repo root)
  - `Domino Roguelike - Master GDD (v1.0)` (export as `docs/GDD.md` if desired)
- **Acceptance Criteria:**
  1. Create the repository under `Laughless-The-Clown` (e.g., `domino-roguelike`) and push the initial files to `main`.
  2. Enable **GitHub Pages** on `main` (root `/`) and confirm the live playtest URL loads `index.html` cleanly with no console errors.
  3. Create and push the `gemini-mirror` branch with `MIRROR_INDEX.md` indexing `BOARD.md`, `index.html`, `game_data.json`, and `README.md` so Gemini can read files via `get_commit`.
  4. Update this handoff tag from `[OPEN]` to `[DONE]` in `BOARD.md`, post the live GitHub Pages URL, and refresh `gemini-mirror`.
- **Completion Note [Antigravity | 2026-12-05]:**
  - Created and pushed `Laughless-The-Clown/domino-roguelike` (`main` + `gemini-mirror` via `Tools/sync-gemini-mirror.ps1`).
  - Promoted `index_v1.2.html` → `index.html`, exported `docs/GDD.md`, and archived old Drive exports under `_archive/` (gitignored).
  - Enabled GitHub Pages on `main` (root `/`): **https://laughless-the-clown.github.io/domino-roguelike/**.
  - During live verification, caught and fixed a startup crash (`Uncaught TypeError: state.boardNodes is not iterable` in `drawBoard()` when `resizeCanvas()` ran before `startNewRun()`). Re-verified live Pages URL: **0 console errors**, base 3-3 domino + 7-tile opening hand + coin tray all render cleanly.
  - Ready for Gemini to pick up `Refactor index.html to load game_data.json` on a `gemini/*` PR branch.
