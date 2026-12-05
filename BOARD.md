# Agent Collaboration Board — Domino Roguelike

## Project Snapshot
- **Owner:** Laughless (`Laughless-The-Clown`)
- **Tech Stack:** Native Web (HTML5 Canvas 2D + Vanilla JS + Web Audio API), data-driven via `game_data.json`
- **Hosting / Playtest Target:** GitHub Pages (`main` branch, root `/`) — Live: https://laughless-the-clown.github.io/domino-roguelike/
- **Core Architecture (Locked):**
  - **Model A (2x Integer Grid):** Each pip-half occupies a `2 × 2` sub-cell block. Doubles snap centered and perpendicular (true T-shape, 3 symmetrical splits). `R` / Right-Click bends standard tiles 90°.
  - **Scoring:** Deterministic Ring-by-Ring BFS wave using fixed-point hundredths (`100 = 1.00x`). Side-Touch Bonding triggers Closed Loops (`×2 Mult`).
  - **Loop:** 3-turn rounds, guaranteed playable opening hand, 2-per-round no-reshuffle Discards, Boss Blinds on Round 3, and a 3-shelf Shop with all 10 Coins, 5 Coin Modifiers, 6 Tile Enhancements, Tile/Quarry/Mint Grab Bags, The Chisel, and Ante Vouchers.
- **Key Files:**
  - `index.html` — Standalone playable prototype (seeded from `index_v1.2.html`)
  - `game_data.json` — Canonical data schema (Coins, Modifiers, Enhancements, Bosses, Decks, Vouchers)
  - `docs/GDD.md` — Master Game Design Document (v1.0, Model A locked)
  - `BOARD.md` — Shared Gemini ↔ Antigravity handoff board
  - `Tools/sync-gemini-mirror.ps1` — Refreshes orphan `gemini-mirror` branch + `MIRROR_INDEX.md`

## Status
| Area | Owner | Status | Notes |
| :--- | :--- | :--- | :--- |
| Repo Bootstrap & GitHub Pages | Antigravity | `[DONE]` | Live at https://laughless-the-clown.github.io/domino-roguelike/ (`main` + `gemini-mirror` synced; fixed startup `drawBoard()` TypeError) |
| Frutiger Metro UI & Motion Graphics Makeover | Antigravity | `[DONE]` | Full-bleed 100vw×100vh Frutiger Metro redesign (v2.0): physical 3D spinning coins + hover tooltips, zero-scrollbar full-screen Shop takeover, transforming Wave Showstage, and per-effect signature motion graphics (comets, lightning tethers, double cross-burst, all-fives star, bounce arc, obsidian shatter, crystal prism, loop riot, edge speedlines) |
| Prototype v1.2 (Model A + Shop) | Gemini | `[DONE]` | Delivered in Drive (`index_v1.2.html` -> rename to `index.html`) |
| Refactor `index.html` to load `game_data.json` | Gemini | `[OPEN]` | Queued after repo + `gemini-mirror` are live |
| Starter Decks & Mobile Touch Controls | Unassigned | `[OPEN]` | Next gameplay milestone after live web test |

---

## Active Handoffs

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
