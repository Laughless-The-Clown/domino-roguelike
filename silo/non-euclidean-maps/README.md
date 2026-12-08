# Dormant Silo — Non-Euclidean Sector Maps (from commit `be75e00`)

This folder is a **completely dormant archive** ("in a box in the closet"). Nothing in `index.html` or the live game loads, imports, or references any file here.

## What's Inside
1. **`map-noneuclidean-pieces.js`** — Original `MapPieceRegistry` + 20 pieces including non-Euclidean modules:
   - Overpass / impossible-geometry pieces: `braided_ribbon`, `penrose_triad`, `hourglass_paradox`, `tesseract_frame`, `escher_staircase`, `helix_spine`, `mirror_echo`, `crescent_vault`
   - Detached Floating Void Islands: `void_island_star`, `void_island_ring`
   - Non-Euclidean Boss Sanctums: `boss_labyrinth_crown`, `boss_tesseract_vault`
   - `FOLD_PALETTE` (8 wormhole rift glyphs `⟐ I`..`⟐ VIII`)
2. **`map-noneuclidean-macros.js`** — 6 non-Euclidean radial/paradox macro-topologies:
   - `astrolabe_web` (Fractured Astrolabe)
   - `janus_spine` (Janus Spine — braided Möbius crossover)
   - `shattered_orrery` (Shattered Orrery — Escher radius-jump ring)
   - `klein_nautilus` (Klein Nautilus — self-folding logarithmic spiral)
   - `tesseract_citadel` (Tesseract Citadel — 4D hypercube projection)
   - `hyperbolic_mandala` (Poincaré Mandala — grand multi-ring hyperbolic web)
3. **`map-noneuclidean-generator.js`** — Linear-scaling non-Euclidean generator with:
   - Floating Void Island orbital placement
   - Spatial Fold wormhole weaver (island & antipodal hemisphere jumps)
   - Geometric overpass crossing detector (`detectEdgeCrossings`, `sampleEdgePolyline`)
4. **`map-noneuclidean-renderer.js`** — Renderer featuring:
   - Hyperbolic parallax Poincaré drafting arcs (`drawNonEuclideanBlueprint`)
   - Void Island containment hexagons (`drawIslandAndDistrictAuras`)
   - Escher underpass gap halos (`drawTransitTracksWithBridges`)
   - Animated Spatial Fold wormhole tethers, gliding diamond sparks, and off-screen Fold Beacons (`drawSpatialFolds`)

## Potential Future Uses
- Special **Void Sector / Anomaly Boss / Endless Nightmare Mode** variant
- Unlockable **Paradox Deck** that swaps the sector map generator to non-Euclidean rules
- Rare single-sector **Dimensional Rift** event
