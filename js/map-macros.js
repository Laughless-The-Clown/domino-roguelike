// === SUBWAY x POE MACRO-TOPOLOGIES (ASYMMETRIC NON-SPOKE TRANSIT BACKBONES) ===
// Registered via MapPieceRegistry.registerMacro().
// Designed specifically to avoid bicycle-wheel spoke symmetry:
// uses staggered corridors, dogleg arteries, twin exchanges, and spacious runways
// (~132-154px) with White non-district connectors linking colored Districts.

function pickMacroDistrictPalette(count = 4) {
  const pool = shuffle([...METRO_DISTRICT_LINES]);
  return pool.slice(0, Math.min(count, pool.length));
}

// MACRO 1: CROSSTOWN SPINE (Sector 1+)
// Asymmetric main line through Origin with staggered side hubs (no wheel spokes!)
MapPieceRegistry.registerMacro({
  id: 'crosstown_corridor',
  name: 'Crosstown Spine',
  subtitle: 'Multi-Track Trunk Corridor',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.5 : s <= 3 ? 1.3 : 1.0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const axis = Math.random() < 0.7 ? 0 : 2; // Prefer horizontal subway spine
    const opp = (axis + 4) % 8;
    const up = (axis + 6) % 8;
    const down = (axis + 2) % 8;
    const flip = Math.random() < 0.5 ? 1 : -1;
    const [lineA, lineB, lineC, lineD] = pickMacroDistrictPalette(4);
    const mounts = [];

    // Spacious East-West white transit trunk with parallel district entry
    const hubE = ctx.placeOct(origin, axis, 144, 0, 'surge', 1, { isHub: true });
    const hubW = ctx.placeOct(origin, opp,  144, 0, 'standard', 1, { isHub: true });
    ctx.connect(origin.id, hubE.id, { lines: ['white', lineA], mode: 'straight' });
    ctx.connect(origin.id, hubW.id, { lines: ['white', lineB], mode: 'straight' });

    // Staggered off-center side station (shifts asymmetrically off hubW, NOT centered on Origin!)
    const sideW = ctx.placeOct(hubW, up, 134, 48 * flip, 'anomaly', 1, { isHub: sector >= 2 });
    ctx.connect(hubW.id, sideW.id, { lines: [lineB], mode: 'chamfer', flip });

    // Boss Terminus branches cleanly off East Hub
    mounts.push({ node: hubE, dir: axis, line: lineD, tier: 1, isBossMount: true, priority: 10 });
    // Colored Districts grow off staggered stations along the spine
    mounts.push({ node: sideW, dir: up, line: lineB, tier: 1, priority: 7 });
    mounts.push({ node: hubW, dir: (opp + 1 * flip + 8) % 8, line: lineC, tier: 1, priority: 6 });
    mounts.push({ node: hubE, dir: down, line: lineA, tier: 1, priority: 6 });

    if (sector >= 2) {
      const sideE = ctx.placeOct(hubE, up, 136, -36 * flip, 'standard', 1, { isHub: true });
      ctx.connect(hubE.id, sideE.id, { lines: ['white'], mode: 'chamfer', flip: -flip });
      mounts.push({ node: sideE, dir: up, line: lineA, tier: 1, priority: 5 });
      mounts.push({ node: hubW, dir: down, line: lineC, tier: 1, priority: 5 });
    }

    return { mounts };
  }
});

// MACRO 2: MIDTOWN DOGLEG (Sector 1+)
// Iconic asymmetric L-shaped / stepped city metro line — breaks radial symmetry completely!
MapPieceRegistry.registerMacro({
  id: 'downtown_trunk',
  name: 'Midtown Dogleg',
  subtitle: 'Stepped City Artery',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.55 : s <= 3 ? 1.25 : 0.95),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const baseDir = Math.floor(Math.random() * 4) * 2;
    const flip = Math.random() < 0.5 ? 1 : -1;
    const turnDir = (baseDir + 2 * flip + 8) % 8;
    const oppDir = (baseDir + 4) % 8;
    const [lineA, lineB, lineC, lineD] = pickMacroDistrictPalette(4);
    const mounts = [];

    // Stepped 2-hop main artery: Origin -> Midtown -> Uptown (clean 90° metro corner!)
    const mid = ctx.placeOct(origin, baseDir, 140, 0, 'standard', 1, { isHub: true });
    const up  = ctx.placeOct(mid, turnDir, 138, 46 * flip, 'surge', 2, { isHub: true });
    const west = ctx.placeOct(origin, oppDir, 146, -42 * flip, 'anomaly', 1, { isHub: true });

    ctx.connect(origin.id, mid.id,  { lines: ['white', lineA], mode: 'straight' });
    ctx.connect(mid.id,    up.id,   { lines: ['white', lineA], mode: 'chamfer', flip });
    ctx.connect(origin.id, west.id, { lines: ['white', lineB], mode: 'chamfer', flip: -flip });

    // Boss Terminus extends cleanly off Uptown (so Boss is NOT right next to Origin!)
    mounts.push({ node: up, dir: baseDir, line: lineD, tier: 2, isBossMount: true, priority: 10 });
    // Colored Districts peel off Midtown, Uptown, and Westside asymmetrically
    mounts.push({ node: mid,  dir: (baseDir - 2 * flip + 8) % 8, line: lineA, tier: 1, priority: 7 });
    mounts.push({ node: west, dir: oppDir, line: lineB, tier: 1, priority: 7 });
    mounts.push({ node: up,   dir: turnDir, line: lineC, tier: 2, priority: 6 });

    if (sector >= 2) {
      mounts.push({ node: west, dir: turnDir, line: lineB, tier: 1, priority: 5 });
      mounts.push({ node: west, dir: (baseDir - 2 * flip + 8) % 8, line: lineC, tier: 1, priority: 5 });
    }

    return { mounts };
  }
});

// MACRO 3: TWIN EXCHANGE (Sector 2+)
// Two offset multi-track metro hubs connected by a spacious white crosstown bridge!
MapPieceRegistry.registerMacro({
  id: 'twin_concourse',
  name: 'Twin Exchange',
  subtitle: 'Dual-Hub Metro Network',
  minSector: 2,
  weight: (s) => (s >= 2 ? 1.5 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const axis = Math.random() < 0.7 ? 0 : 2;
    const flip = Math.random() < 0.5 ? 1 : -1;
    const perp = (axis + 2 * flip + 8) % 8;
    const opp = (axis + 4) % 8;
    const [lineA, lineB, lineC, lineD, lineE] = pickMacroDistrictPalette(5);
    const mounts = [];

    // Offset twin hubs linked to Origin in a crisp stepped trapezoid (zero wheel spokes, all spans <= 220px!)
    const hub1 = ctx.placeOct(origin, axis, 146,   0,        'standard', 1, { isHub: true });
    const hub2 = ctx.placeOct(origin, opp,  140,  52 * flip, 'surge',    1, { isHub: true });
    const hub3 = ctx.placeOct(origin, perp, 138,  28 * flip, 'anomaly',  1, { isHub: true });
    const hub4 = ctx.placeOct(origin, (axis - 2 * flip + 8) % 8, 138, 42 * flip, 'standard', 1, { isHub: true });

    ctx.connect(origin.id, hub1.id, { lines: ['white', lineA], mode: 'straight' });
    ctx.connect(origin.id, hub2.id, { lines: ['white', lineB], mode: 'chamfer', flip });
    ctx.connect(hub1.id,   hub3.id, { lines: ['white', lineC], mode: 'chamfer', flip: -flip });
    ctx.connect(origin.id, hub4.id, { lines: ['white', lineD], mode: 'chamfer', flip });
    ctx.connect(hub2.id,   hub3.id, { lines: ['white'], mode: 'chamfer', flip });

    mounts.push({ node: hub1, dir: axis, line: lineE, tier: 1, isBossMount: true, priority: 10 });
    mounts.push({ node: hub3, dir: perp, line: lineC, tier: 2, priority: 7 });
    mounts.push({ node: hub2, dir: opp,  line: lineB, tier: 1, priority: 7 });
    mounts.push({ node: hub4, dir: (axis - 2 * flip + 8) % 8, line: lineD, tier: 1, priority: 6 });
    mounts.push({ node: hub1, dir: (axis - 2 * flip + 8) % 8, line: lineA, tier: 1, priority: 5 });
    mounts.push({ node: hub2, dir: perp, line: lineB, tier: 1, priority: 5 });

    return { mounts };
  }
});

// MACRO 4: REGIONAL BACKBONE (Sector 3+)
// Asymmetric Z-shaped 4-station regional transit line feeding distinct outer districts!
MapPieceRegistry.registerMacro({
  id: 'regional_network',
  name: 'Regional Backbone',
  subtitle: 'Z-Corridor Regional Metro',
  minSector: 3,
  weight: (s) => (s >= 3 ? 1.6 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const axis = 0; // Horizontal backbone reads best on wide & mobile screens
    const flip = Math.random() < 0.5 ? 1 : -1;
    const up = flip > 0 ? 6 : 2;
    const down = flip > 0 ? 2 : 6;
    const [lineA, lineB, lineC, lineD, lineE] = pickMacroDistrictPalette(5);
    const mounts = [];

    // Z-shaped stepped backbone: West-South -> West -> Origin -> East -> East-North
    const hW  = ctx.placeOct(origin, 4, 146, 0, 'standard', 1, { isHub: true });
    const hE  = ctx.placeOct(origin, 0, 146, 0, 'surge',    1, { isHub: true });
    const hWN = ctx.placeOct(hW, down, 144, 0, 'anomaly',  2, { isHub: true });
    const hEN = ctx.placeOct(hE, up,   144, 0, 'standard', 2, { isHub: true });

    ctx.connect(origin.id, hW.id,  { lines: ['white', lineB], mode: 'straight' });
    ctx.connect(origin.id, hE.id,  { lines: ['white', lineA], mode: 'straight' });
    ctx.connect(hW.id,     hWN.id, { lines: ['white', lineC], mode: 'straight' });
    ctx.connect(hE.id,     hEN.id, { lines: ['white', lineD], mode: 'straight' });

    // Boss Terminus extends off East-North corner on its own dedicated Red approach
    mounts.push({ node: hEN, dir: 0,    line: lineE, tier: 2, isBossMount: true, priority: 10 });
    mounts.push({ node: hEN, dir: up,   line: lineD, tier: 2, priority: 6 });
    mounts.push({ node: hE,  dir: down, line: lineA, tier: 1, priority: 7 });
    mounts.push({ node: hW,  dir: up,   line: lineB, tier: 1, priority: 7 });
    mounts.push({ node: hW,  dir: 4,    line: lineB, tier: 1, priority: 6 });
    mounts.push({ node: hWN, dir: 4,    line: lineC, tier: 2, priority: 6 });
    mounts.push({ node: hWN, dir: down, line: lineC, tier: 2, priority: 5 });

    return { mounts };
  }
});
