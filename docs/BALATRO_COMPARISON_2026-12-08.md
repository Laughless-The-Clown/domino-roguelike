# Balatro & Balatro-Likes: Comparative Design Report for Domino Roguelike

> **Prepared for:** Laughless (`Laughless-The-Clown`)  
> **Date:** 2026-12-08  
> **Scope:** Deep comparison of *Balatro* and notable Balatro-likes (*Aotenjo: Infinite Hands*, *Pip My Dice*, *CloverPit*, *Dungeons & Degenerate Gamblers*, *Luck Be a Landlord*, *Ballionaire*, *Diceomancer*) against **Domino Roguelike** (`game_data.json`, `js/scoring.js`, `js/gamble.js`, `js/map.js`, `Tools/sim/`).

---

## Status Snapshot (Updated 2026-12-08)

Several P0/P1 items from this research have **already been implemented and shipped to `main`**:
- **[DONE] `Bounce` Enhancement Retriggers Coins** (`6408d1f`): Reflecting back 1 Step now re-scores the parent tile (passing grandparent for `Vampire` pips) and retriggers its Coins.
- **[DONE] 17 New / Replaced Coins Shipped (42 Coins Total)** (`f707b9a`, `149d415`, `17b2485`):
  - **Scaling (5):** `Tuning Tuppence`, `Keeper's Koin`, `Acidic Austral`, `Marathon Quarter`, `Devil's Penny`
  - **Rule-Breakers (5):** `Copycat Coin`, `Sevenpence`, `Maths Mite`, `Ringmaster's Token`, `Fate's Farthing`
  - **Map Utility (1):** `Lantern Loonie` (+1 Map Vision via reusable `getMapVisionBonus()` + `state.mapVisionBonus`)
  - **Held-in-Hand (2):** `Hoarder's Crown`, `Reserve Shilling`
  - **Food / Decay / Unlock (3):** `Tin Foil Penny`, `Counterfeit Sovereign` → unlocks `True Sovereign`
  - **Retriggers (2):** `First-Step Penny` (replaced `Echo Sovereign`), `Twin-Bell Shilling`
- **[OPEN] Remaining High-Value Opportunities:** Center-Bar Seals (3rd tile layer), Mid-Node Tabletop Gadgets, Board Pattern Leveling, Ethereal (+1 Slot) & Twin-Spin Coin Modifiers, Map Vision Stamp Card / 50-50 Gamble, Tile Placement Symmetry, Rubber Coin (extended Bounce), and wiring already-specced `specialTiles` & `starterDecks`.

---

## 1. Executive Summary

**Domino Roguelike already has a genuinely distinct identity.** Rather than being a poker reskin, its three core pillars—a **2D spatial domino board**, a **3-turn persistent radiating BFS scoring wave**, and **dual-sided physical Coin flips**—create design space that *Balatro* cannot touch. In particular, the **Per-Sector Stamp Card + 50/50 Shop Gambles** and the **Subway × PoE Sector Map with Loop Vaults** are already stronger, more interactive meta-loops than *Balatro*'s flat Vouchers and linear Blind ladder.

Comparing the baseline 25-Coin build against *Balatro* and the strongest 2024–2026 Balatro-likes surfaced **six high-leverage design gaps** (the first three are now largely addressed by the 42-Coin expansion + Bounce fix; the next three remain prime next milestones):

1. **Scaling & Rule-Breaker Coins** *(Shipped — 10 new Coins added)*: Expanded from 1 scaling Coin (`Forge Medallion`) and 0 rule-breakers to full Scaling, Rule-Breaker, and Curse-Payoff archetypes.
2. **Retrigger & Wave-Cascade Engines** *(Partially Shipped)*: `Bounce` now retriggers Coins and `First-Step Penny` + `Twin-Bell Shilling` add true tile+Coin retriggers. Still open: `Rubber Coin` (multi-step Bounce) and Loop-orbiting wave cascades.
3. **Held-in-Hand & Food/Sacrifice Archetypes** *(Shipped on Coins; open on Tiles)*: `Hoarder's Crown`, `Reserve Shilling`, `Tin Foil Penny`, `Counterfeit Sovereign` → `True Sovereign`, and `Tuning Tuppence` are live. Held-in-Hand tile materials/seals remain open.
4. **A 3rd Orthogonal Tile Layer (Center-Bar Seals)** *(Open)*: *Balatro* stacks `Enhancement + Edition + Seal`. Domino Roguelike cleanly stacks `Tile Enhancement + Pip Type`; adding **Center-Bar Seals** (Retrigger, Discard-Payoff, Wave-3 Growth, Held-in-Hand) unlocks huge combinatorics without visual clutter.
5. **Board Pattern Leveling (Planet / Yaku Equivalent) & Mid-Node Consumables (Tarot / Gadgets)** *(Open)*: Board multipliers (`Step Depth`, `Double`, `All-Fives`, `Closed Loop`) are currently static, and players have zero active tools to rescue a bad turn or force a combo mid-node.
6. **Already-Specced High-Impact Content** *(Open)*: `specialTiles` (`Crossroad`, `Overpass`, `Siphon`), `starterDecks` (5 decks), and 2 `bossBlinds` (`The Tremor`, `The Hollow`) are already defined in `game_data.json` and represent immediate variety wins once wired.

---

## 2. System-by-System Comparison Matrix

| System Layer | *Balatro* | Other Balatro-Likes | **Domino Roguelike (Current)** | Assessment & Remaining Gap |
| :--- | :--- | :--- | :--- | :--- |
| **Passive Engine Items** | 150+ **Jokers** (Chips, +Mult, ×Mult, Econ, Scaling, Retrigger, Rule-Breakers, Food/Decay) | *Aotenjo*: 144 Artifacts; *CloverPit*: Charms; *Pip My Dice*: Relics | **42 Coins** (Heads/Tails dual-sided, no dead sides, Scaling, Rule-Breakers, Held-in-Hand, Decay/Unlock, Retriggers, Map Vision) | **Unique strength:** Dual-sided flip tension + `Magnetic`/`Polarized` + `Copycat Coin` chains.<br>**Next:** Balance sweep (`--sweep-coins`), `Rubber Coin`, `Symmetry Coin`. |
| **Passive Item Modifiers** | **Editions** (Foil, Holo, Polychrome, **Negative +1 Slot**) + **Stickers** (Eternal, Perishable, Rental) | *CloverPit*: Cursed / Devil traits; *Aotenjo*: Mechanical Artifacts | 7 **Coin Modifiers** (Weighted H/T, Double H/T, Magnetic, Polarized, Cracked) | **Unique strength:** Modifiers manipulate probability & neighbor-coin alignment.<br>**Gap:** No **+1 Slot ("Ethereal/Hollow")** modifier, no **Multi-Flip ("Twin-Spin")** modifier, no **Eternal/Perishable** stickers. |
| **Piece Modifier Stack** | **3 orthogonal layers:** Enhancement (8) + Edition (3) + Seal (4) | *Pip My Dice*: per-face die mods; *Aotenjo*: Regional/Dora/Flower tiles | **2 orthogonal layers:** Tile Enhancement (5) + Pip Type (6) | **Strong foundation:** Enhancement + Pip Type stack cleanly.<br>**Gap:** Missing 3rd layer (**Center-Bar Seals** for Retrigger/Discard/Wave-End), plus Held-in-Hand & Universal-Filler materials. |
| **Scoring Pattern Scaling** | **Planet Cards** level up 12 poker hands permanently | *Aotenjo*: 100+ **Patterns (Yaku)** that level up & stack | 4 fixed Board Bonuses (`Step Depth`, `Double`, `All-Fives`, `Closed Loop`) | **Gap:** Static bonuses can't be leveled, and there are few discoverable spatial formations beyond All-Fives & Loops (e.g., Symmetry, Straight Run, Mirror Twin). |
| **Active Consumables** | **Tarot** (deck sculpting) & **Spectral** (high-volatility) held in 2 slots | *Aotenjo*: **Gadgets** (fix draws/tiles mid-hand); *Diceomancer*: **One Die** | **None in-node** (all sculpting is Shop Kits, Chisel, & 50/50 Gambles) | **Gap:** Adding 1–2 **Tabletop Gadget / Charm slots** usable mid-turn adds huge tactical agency during crisis waves. |
| **Macro Progression** | Linear 3-Blind Antes + **Skip Tags** + **Vouchers** (Tier 1/2) | *CloverPit*: Debt deadlines + ATM; *Ballionaire*: Board progression | **Subway × PoE Sector Map** (Districts, Fog of War + Vision Bonus, Loop Vaults, Curse Gates) + **Stamp Card + 50/50 Gambles** | **Ahead of Balatro:** Much richer spatial routing and gamble drama. Ready to add **Map Vision Stamp Card / 50-50 Gamble** using `state.mapVisionBonus`. |
| **Special / Weird Pieces** | Stone, Wild, Glass, Steel, Lucky | *D&DG*: Uno/Tarot/Credit cards; *Aotenjo*: 40+ regional tiles | `7/8/9` High-Pips wired; `Crossroad`, `Overpass`, `Siphon` specced in JSON | **High upside:** Wiring existing `specialTiles` + adding geometry-bending tiles leverages the 2D grid uniquely. |

---

## 3. Deep Dive: Balatro's Taxonomy & What Adapts Best

### 3.1 Joker Archetypes Adapted into Coins (Now 42 Coins)

| Category | Balatro Inspiration | Shipped Domino Roguelike Coins |
| :--- | :--- | :--- |
| **Scaling / Slot Compression** | *Glass Joker*, *Ride the Bus*, *Vampire*, *Runner*, *Madness* | `Forge Medallion`, `Tuning Tuppence`, `Keeper's Koin`, `Acidic Austral`, `Marathon Quarter`, `Devil's Penny` |
| **Rule-Breakers** | *Blueprint*, *Pareidolia*, *Shortcut*, *Four Fingers*, *Oops! All 6s* | `Copycat Coin`, `Sevenpence`, `Maths Mite`, `Ringmaster's Token`, `Fate's Farthing` |
| **Held-in-Hand** | *Baron*, *Raised Fist* | `Hoarder's Crown`, `Reserve Shilling` |
| **Food / Decay / Unlock** | *Popcorn*/*Ice Cream*, *Gros Michel* → *Cavendish* | `Tin Foil Penny`, `Counterfeit Sovereign` → `True Sovereign` |
| **Retriggers** | *Hanging Chad*, *Sock & Buskin* | `First-Step Penny` (replaced `Echo Sovereign`), `Twin-Bell Shilling` |
| **Map Utility** | *(Domino Roguelike Original)* | `Lantern Loonie` (+1 Map Vision via `getMapVisionBonus()`) |

### 3.2 Tile Modifiers: Adopting Balatro's 3-Layer Orthogonality (Open)

*Balatro* lets a single card carry `Enhancement + Edition + Seal`. Domino Roguelike already has a clean 2-layer stack:
`Domino Tile = Base Pips (A, B) + Tile Enhancement (Material) + Pip Type (Ink/Hardware)`

Adding a **3rd orthogonal layer — Center-Bar Seals** (visually stamped right on the domino's center divider bar!)—mirrors *Balatro*'s Seals cleanly without cluttering the pips:

| Proposed Center-Bar Seal | Balatro Parallel | Domino-Native Effect | Why It Fits |
| :--- | :--- | :--- | :--- |
| **Crimson Wax Seal** | *Red Seal* | **Retriggers this tile once** when the wave hits it (including Pip Type, Enhancement, and Coin triggers!) | Turns any upgraded tile into a centerpiece. |
| **Violet Discard Seal** | *Purple Seal* | When **Discarded**, grants `+$3` (or upgrades a random hand tile's Pip Type / grants +1 temp Gadget) | Makes Discards an active economy/value engine. |
| **Sapphire Anchor Seal** | *Blue Seal* | If **still on the board at Wave 3**, permanently upgrades one of its pips by `+1` (up to 6/9) or levels up a Board Pattern | Rewards placing it early and keeping it safe from `The Tremor`. |
| **Amber Pocket Seal** | *Gold/Steel* hybrid | Triggers **while held in hand** at Go! (`+$2` or `×1.25 Mult` without needing to be placed) | Directly opens the Held-in-Hand archetype on tiles themselves. |

#### High-Value Additions to Existing Tile Enhancements & Pip Types
- **Brass / Steel Enhancement (Held-in-Hand):** `×1.35 Mult` while held in your hand when you press Go!.
- **Mortar / Slate Enhancement (*Stone* parallel):** Loses its pips (`—/—`), connects to **any** open socket as a universal cap/bridge, grants `+55 Pips`, always scores.
- **Repeater / Amplifier Enhancement (Wave-Native):** Adds **+1 virtual Step Depth** to itself and every downstream tile on its branch (supercharges `Mason's Token`, `Marathon Quarter`, and `Step Depth`).
- **`Bounce` Enhancement (`[DONE]`):** Now retriggers Coins on the parent tile (`6408d1f`).

### 3.3 Coin Modifiers: Editions & Stickers (Open)

1. **Hollow / Ethereal Mint (*Negative* Edition parallel):** Grants **+1 Coin Slot** permanently while held. Extremely rare (Loop Vaults, high-stakes 50/50 Gamble, or rare Shop roll).
2. **Twin-Spin / Double-Flip (*Retrigger* Modifier):** This Coin flips **twice** every time it triggers (synergizes wildly with `Tails-Up Mark`, `Magnetic`/`Polarized`, and scaling coins).
3. **Optional Risk Stickers (Ascension / Cheap Shop Deals / Curse-Broker):**
   - **Eternal (Riveted):** Cannot be sold—**and cannot shatter** (amazing combo with `Cracked`!).
   - **Perishable (Tarnishing):** Costs `$2` less, deactivates after 3 nodes.
   - **Rental (Leased):** Costs `$1` upfront, drains `-$2` per node cleared.

---

## 4. Beyond Balatro: Cues from Top Balatro-Likes

### 4.1 *Aotenjo: Infinite Hands* (Mahjong Roguelike — Closest Structural Cousin)
- **Discoverable Spatial Board Formations (Domino Yaku):** Expand beyond `Step Depth`, `Doubles`, `All-Fives`, and `Closed Loops`:
  - **Straight Run** (`+4 Mult` base): A single arm contains 4+ consecutive pip values (e.g., `1-2-3-4`).
  - **Crossroads / Star** (`+4 Mult` base): 4+ active arms radiating from the board.
  - **Mirror Twin / Symmetry** (`×1.35 Mult` base): Opposite arms mirror each other's depth/layout/pips.
  - **Mono-Pip / Flush** (`+6 Mult` base): 4+ tiles on the board share the same pip number.
- **Pattern Manuals (Planet Card Equivalent):** Let players permanently level up `All-Fives`, `Double Prism`, `Step Depth`, `Closed Loop`, or new Formations via Shop Manuals or Metro District rewards.
- **Mid-Node Tabletop Gadgets (2 Consumable Slots):** Single-use (or per-sector rechargeable) tools usable *during* a turn before pressing Go!:
  - **Chisel Tip / Nudge:** Shift one pip half on a hand tile by `+1` or `-1` for this node.
  - **Loaded Thumb:** Force your next Coin flip (or all Coins for 1 wave) to land on **Heads** or **Tails**.
  - **Wild Chalk:** Temporarily paint one half of a hand tile **Wild (★)** for this node.
  - **Magnet Pull:** Immediately draw 2 extra tiles from the bag mid-turn.

### 4.2 *Pip My Dice* (Yahtzee Roguelike — Pip-Centric Sculpting)
- **Per-Half Pip Sculpting:** A domino has two halves (`pipA` and `pipB`). Adding a targeted Shop tool (*Pip Forge*) to upgrade one specific half by `+1` or stamp a trait onto one half leans into the physical domino fantasy.

### 4.3 *CloverPit* & *Luck Be a Landlord* (Adjacency & Probability Weighting)
- **Non-Matching Orthogonal Adjacency ("Side-Heat"):** An **Aura / Magnet Tile** that gives `+15 Pips` to every orthogonally adjacent tile regardless of pip match, or a **Cluster Coin** rewarding tight grids with many touching edges.
- **Bag Weighting / Opening-Hand Rigging:** A Shop/District perk like **"Heavy 6s"** (*6-pip tiles are more likely in your opening hand*).
- **Curse Payoffs:** Started with `Devil's Penny`; can expand with Curse-synergy Enhancements or a Curse-for-Power 50/50 Gamble.

### 4.4 *Ballionaire* (Cascading Physics / Wave Manipulation)
- **Loop Capacitor / Resonance:** Makes a wave **orbit a Closed Loop a second time** (retriggering every tile on the ring).
- **Pulse Splitter / Overclock Tile:** Sends a secondary mini-wave from itself at the end of the turn.
- **Backwash / Rubber Coin:** Extends reverse-wave Bounce travel farther back down the arm (see Section 6).

### 4.5 *Dungeons & Degenerate Gamblers* (Rule-Breaking Weird Pieces)
- **Wire & Expand `specialTiles`:** `Crossroad`, `Overpass`, and `Siphon` are already specced in `game_data.json`. Later additions could include a **Blank Check** (pays `+$5` on hit, `0` pips) or **Mimic Tile** (copies parent's pips & pip type).

---

## 5. Prioritized Adaptation Roadmap

| Priority | Feature / Adaptation | Status | Complexity | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | **Fix `Bounce` to trigger Coins** | **`[DONE]`** | Low | Shipped (`6408d1f`), 40/40 sim parity verified. |
| **P0** | **Wire `specialTiles` (`Crossroad`, `Siphon`) & `starterDecks`** | `[OPEN]` | Low–Med | Already specced in `game_data.json`. |
| **P1** | **Expand Coin Roster (Scaling, Rule-Breakers, Held-in-Hand, Decay/Unlock, Retriggers, Map Vision)** | **`[DONE]`** | Med | 17 new/replaced Coins shipped (`f707b9a`, `17b2485`; 42 Coins total). Next: run full `--sweep-coins` balance pass. |
| **P1** | **Add 3rd Tile Layer: Center-Bar Seals** (Crimson, Violet, Sapphire, Amber) | `[OPEN]` | Med | Unlocks 3-layer tile combinatorics (`Enhancement + PipType + Seal`). |
| **P2** | **2-Slot Mid-Node Gadgets / Charms** (Nudge ±1, Loaded Thumb, Wild Chalk, Magnet Pull) | `[OPEN]` | Med | Tactical agency during crisis turns and Boss Blinds. |
| **P2** | **Board Pattern Leveling + Spatial Formations (incl. Symmetry)** | `[OPEN]` | Med | Non-Coin scaling axis rewarding 2D spatial mastery. |
| **P3** | **Ethereal (+1 Slot) & Twin-Spin Coin Modifiers + Wave-Cascade Tiles + Risk Stickers** | `[OPEN]` | Med–High | Deepens late-game/endless ceilings. |

---

## 6. Laughless's Domino-Native Ideas to Revisit

- **Tile Placement Symmetry (Coin or Broad Board System):** A spatial bonus uniquely possible on a 2D domino grid—rewarding mirror/rotational symmetry across the base tile (`3-3`). Could work as a **Symmetry Coin** that triggers on every Step where the board exhibits symmetry (matching arm depths/angles/pips across opposite axes), or as a broader **Board Formation** (levelable alongside All-Fives and Closed Loops).
- **Rubber Coin (Extended Bounce Depth):** Pairs with the upgraded `Bounce` enhancement (which now retriggers Coins on the parent tile!) to let a bounced wave travel back **more than 1 Step** (e.g., Heads: bounce travels 1 extra Step further / Tails: bounce travels 2 Steps or boosts bounced tile `+Mult`), turning Arm-End Bounce chains into a true reverse-wave archetype.
- **Map Vision Stamp Card & 50/50 Gamble:** Reuse `state.mapVisionBonus` + `getMapVisionBonus()` (already built for `Lantern Loonie`) as a Stamp Card Voucher (+1 Map Vision permanently) and a conditional 50/50 Gamble (eligible if the player already has at least +1 vision from the Stamp Card: 50% +1 more vision / 50% -1 vision).

---

## 7. Design Guardrails

1. **Keep the "Single Clear Hook" Rule:** Each Coin or Seal should be readable in 1–2 seconds on a tooltip. Complexity should emerge from *combining* simple pieces, not from walls of text.
2. **Protect the Dual-Sided Coin Identity:** Give **Heads** and **Tails** genuinely different tactical flavors (*Scale vs. Cash*, *Trigger vs. Spread*, *Safe vs. Greedy*).
3. **Validate Everything in `Tools/sim/`:** Run `--verify-parity` (40/40 bit-for-bit check) and `--sweep-coins` after adding mechanics or tuning numbers.
