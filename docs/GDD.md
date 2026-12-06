# Domino Roguelike — Master Game Design Document (v1.1)

## 1. Core Concept & Loop

A Balatro-inspired dominoes roguelike built around multi-directional radiating scoring waves and physical coin flips.

- 3-Turn Round Structure: Start each Blind with a Base Tile (3-3) at Ring 0. Draw up to 7 tiles, place up to 5 tiles per turn, then fire the radiating scoring wave. The board persists across all 3 turns—tiles placed on Turn 1 score three times, Turn 2 twice, and Turn 3 once.

- Opening Hand Guarantee: At the start of every Blind, verify at least 1 tile in the 7-tile opening hand can legally connect to the Base Tile (3 or Wild). If not, swap 1 hand tile with a matching tile from the bag and reshuffle.

- No-Reshuffle Discard Mechanic: Players get 2 Discards per Blind (select 1–3 tiles to discard and draw replacements from the remaining bag). Discarded tiles stay out of the pool until the next Blind—no mid-round reshuffling.

## 2. Core Scoring Math (Deterministic Fixed-Point)

Store multipliers in fixed-point hundredths (100 = 1.00x, 150 = 1.50x) to avoid floating-point drift.

- Turn Score: (Sum of Tile Pips + Bonus Pips) × (Base Mult + Sum of +Mult) × Product of xMult

- Round Score: Turn 1 Score + Turn 2 Score + Turn 3 Score

- Order of Operations: Resolve Tile Pips → +Mult → xMult as the BFS wave hits each tile. Coins trigger mid-wave in strict left-to-right order.

### Board Multipliers

| Trigger | Effect | Notes |
| :--- | :--- | :--- |
| Ring Depth | +1 Mult per Ring reached by longest arm | Rewards building long chains early |
| Doubles (Prisms) | +2 Mult + splits into 3 open sockets | Snaps perpendicular to incoming arm |
| All-Fives Terminal | +5 Mult if exposed arm-end pips sum to a multiple of 5 | Classic dominoes math puzzle |
| Closed Loop (Side-Touch) | ×2 Mult (once per turn) | Triggers when a placed tile lands orthogonally adjacent to any non-parent tile with a matching pip (or Wild) |

### Ante Target Scaling (Antes 1–8)

| Ante | Small | Big | Boss |
| :--- | :--- | :--- | :--- |
| 1 | 1,000 | 1,500 | 2,000 |
| 2 | 3,000 | 4,500 | 6,000 |
| 3 | 8,500 | 12,500 | 17,000 |
| 4 | 25,000 | 37,500 | 50,000 |
| 5 | 75,000 | 110,000 | 150,000 |
| 6 | 220,000 | 330,000 | 450,000 |
| 7 | 650,000 | 950,000 | 1,300,000 |
| 8 | 1,800,000 | 2,700,000 | 3,600,000 |

## 3. Spatial Grid, Snapping & Wave Algorithm

- 2x Integer Grid (Model A — Locked): Each pip-half occupies a 2 × 2 block of integer sub-cells (standard domino = 4 × 2, Crossroad = 2 × 2, Overpass = 6 × 2 across Layer 0 and Layer 1). Eliminates .5 offsets when Doubles snap centered across an arm.

- Double Placement (Centered T-Shape): Doubles always snap centered and perpendicular to the incoming arm (true T-shape; no rotation needed) and expose 3 symmetrical open sockets: straight through the center, plus both outer ends. (Disabled only under The Monolith Boss Blind.)

- Standard Tile Rotation (R / Right-Click): Standard tiles default to extending straight outward from the socket. Pressing R or Right-Click cycles only legal, non-colliding 90° bends (straight, left, right).

- Side-Touch Bonding (2x Sub-Cell Check): After placement, check orthogonal neighbors across all 4 sub-cells of each placed pip-half. If an adjacent sub-cell belongs to a non-parent tile with a matching pip (or Wild), add a graph edge to form a Closed Loop—automatically forgiving the 1-unit alignment shift caused by centered Doubles.

- Ring-by-Ring BFS: Traverse outward from Ring 0 (baseTileId), locking ringSize = queue.Count each step so all tiles on the same Ring resolve simultaneously. Emit a deterministic List<WaveEvent> for playback at 1x / 2x / 4x.

## 4. Coins (24) & Modifiers (8)

Every Coin has no dead sides, and the 24-Coin roster is split evenly between Heads-leaning and Tails-leaning payoffs (10 Common, 8 Uncommon, 6 Rare) so both Heads and Tails builds are viable.

| Coin | Rarity | Cost | Trigger | Heads | Tails |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Copper Penny | Common | $4 | 1 or 2 pip | +2 Mult | +12 Pips |
| Merchant's Florin | Common | $4 | Arm End | +15 Pips | +$1 |
| Mason's Token | Common | $4 | Ring 3+ | +25 Pips | +3 Mult |
| Split-Pip Shilling | Common | $4 | Double | +4 Mult | +20 Pips & re-score Double |
| Oddity Half-Penny | Common | $4 | Odd pip (1, 3, 5, 7, 9) | +2 Mult | +14 Pips |
| Even-Keel Farthing | Common | $4 | Even non-blank pip (2, 4, 6, 8) | +14 Pips | +2 Mult |
| Cornerstone Cent | Common | $4 | Tile placed at a 90° bend | +20 Pips | +3 Mult |
| Foundry Bit | Common | $4 | Ring 1 or Ring 2 tile | +3 Mult | +18 Pips |
| Tinker's Washer | Common | $5 | Placed all 5 tiles this turn (1/turn) | +$3 | +6 Mult |
| Scrappy Slug | Common | $5 | Fire Wave (per unused Discard) | +3 Mult each | +25 Pips each |
| Blanket Ducat | Uncommon | $6 | Blank (0) | +40 Pips | +6 Mult |
| Nickel of Fives | Uncommon | $6 | All-Fives | ×1.5 Mult | +5 Mult & +$3 |
| Echo Sovereign | Uncommon | $6 | Longest Arm End (1/turn) | Retrigger Terminal ×2 | Retrigger Base Tile ×2 |
| Midway Groat | Uncommon | $6 | 3 or 4 pip | +28 Pips | +4 Mult |
| Tails-Up Mark | Uncommon | $6 | Another Coin lands on Tails | +20 Pips & +$1 | +4 Mult |
| Sprawler's Compass | Uncommon | $6 | Fire Wave with 4+ open Arm Ends | ×1.5 Mult | +10 Mult & +$2 |
| Alchemist's Seal | Uncommon | $6 | Any Enhanced tile hit | +35 Pips | ×1.25 Mult |
| Ledger Token | Uncommon | $6 | Fire Wave (1/turn) | +1 Mult per $5 banked | +$2 |
| High-Roller's Doubloon | Rare | $8 | 6 pip | +18 Pips | ×1.25 Mult |
| Prism Crown | Rare | $8 | Double | +8 Mult | ×1.5 Mult |
| Ouroboros Medallion | Rare | $8 | Turn 3 or Loop | ×2.5 Mult | ×1.5 Mult & +50 Pips |
| Titan's Crown | Rare | $8 | Heavy tile (pip sum ≥ 10) | +40 Pips & +4 Mult | ×1.4 Mult |
| Minter's Stamp | Rare | $8 | Fire Wave (per Modified Coin owned) | ×1.25 Mult each | +5 Mult & +25 Pips each |
| Forge Medallion | Rare | $8 | Permanent scaler (+2 Mult per All-Fives or Loop) | Stored Mult & double growth this turn | Stored Mult & ×1.25 Mult |

### Coin Modifiers (1 per Coin)

- Weighted (Heads) ($4): Shifts odds to 75/25 in favor of Heads.

- Weighted (Tails) ($4): Shifts odds to 75/25 in favor of Tails.

- Double-Headed ($7): Copies Heads effect onto both sides (100% Heads).

- Double-Tailed ($7): Copies Tails effect onto both sides (100% Tails).

- Magnetic ($5): Automatically lands on the same face as the Coin immediately to its left.

- Polarized ($5): Automatically lands on the opposite face of the Coin immediately to its left.

- Cracked ($4): Triggers both sides at once; 1-in-4 chance to shatter after the round.

- Gilded ($5): Grants +$1 every time this Coin flips.

## 5. Tile Enhancements (6), Special Tiles (4) & High Pips (7–9)

- Gold-Inlaid ($4): +$2 whenever the wave passes through.

- Obsidian ($4): +40 Pips & +4 Mult, but stops the wave from continuing past it.

- Crystal ($5): ×1.5 Mult when hit; 1-in-4 shatter chance after Turn 3.

- Bounce ($5): At an Arm End, reflects the wave back 1 Ring to re-score the parent tile.

- Wild-Pip ($5): Converts one half into a Wild (-1, matches any pip).

- Charged ($5): Forces a random Coin to flip immediately when hit.

### Special Draftable Tiles

- Crossroad: 2 × 2 square, Wild on all 4 sides, splits 1 arm into 3 branches.

- Double-Seven (7-7): 14 Base Pips, Prism Double, connects to 6 or Wild.

- Overpass: 6 × 2 bridge tile spanning Layer 1 over an existing arm without graph collision.

- Siphon (0-0): Copies total pip value of all directly adjacent tiles.

### High-Pip Identities (7–9)

- 7 (Lucky): Connects to 7, 6, or Wild.

- 8 (Heavy): Connects to 8 or Wild; grants +3 Mult when left exposed at an Arm End.

- 9 (Crown): Counts as a Double for Coin triggers even when paired with a lower pip.

## 6. Boss Blinds (8)

- The Bottleneck: Wave stops after Ring 3.

- The Tremor: Terminal tiles shatter after Turn 1 and Turn 2 scoring.

- The Monolith: Doubles don't split and grant +0 Mult.

- The Counterfeit: All Coins forced to land on Tails.

- The Tarnish: Disables 1 random Coin for the entire round.

- The Hollow: All 5 and 6 pips debuffed to 0 (Blanks).

- The Anchor: Max 3 placements per turn instead of 5.

- The Dampener: Wave loses -1 Mult per Ring past Ring 1.

## 7. Unlockable Starter Decks (4)

- The Double-9 Set: 55-tile bag (0–9), Draw 9 / Place 6, 3 Discards; Ante targets +25%.

- The Blank Slate: All 1s and 2s become 0s; starts with Blanket Ducat; 0-0 grants +3 Mult.

- The Mint Deck: +1 Coin Slot; 50% of shop Coins pre-modified; rounds last 2 turns instead of 3.

- The Prism Deck: Starts with 2 Crossroads; Doubles +3 Mult, Loops ×3 Mult; -1 Coin Slot and Ring Depth +0 Mult.

## 8. Between-Round Shop & Economy

- Payouts: Blind Clear ($3 / $4 / $5) + Early Clear Bonus (+$2 per unused turn) + Interest (+$1 per $5 banked, max +$5).

- Shop Slots: 2 Coins, 2 Upgrades (Coin Modifiers / Tile Enhancement Kits), 2 Booster Packs (Mint, Forge, Quarry), 1 Bag-Trimming Service (The Chisel, $4), Reroll ($4, +$1 per reroll).

- No-Duplicate Coin Rule: By default, owned Coins are excluded from Shop shelves and Mint Grab Bags (and no two slots in the same Shop roll or pack can roll the same Coin). If a rolled rarity is exhausted, fall back to another rarity with eligible Coins before allowing duplicates.

- Ante Vouchers ($10): Deep Pockets (Interest cap $10), Extra Hand (Draw 8), Loaded Table (Rerolls start at $2), Coin Purse (+1 Coin Slot), Sleight of Hand (+1 Discard per Round), Double Mint (owned Coins can appear again in Shop and Mint Grab Bags, up to 2 copies per Coin).

## 9. Locked UI & Visual/Audio Spec

- Domino Visuals: Classic ivory/bone rounded tiles with crisp center divider line and standard die-face pip dots (0–6).

- Screen Frame: Top Bar (5–6 Coin Tray), Left Sidebar (Ante/Boss Banner, Target Bar, live Pips × Mult, Turn/Placements/Discards/Bag counters, $ Money, All-Fives badge), Center Canvas (70%+ viewport, auto-framing camera + pan/zoom), Bottom Tray (7-tile hand with playable-tile auto-highlight, Rotate R, Discard Mode, Fire Wave, Speed toggle).

- Wave Feedback: Ring-by-Ring expanding shockwave, pentatonic marimba/kalimba chords climbing per Ring, ivory clacks on placement, neon magenta circuit highlight on Side-Touch Loops, and 3D-style Coin flips in the Top Tray.
