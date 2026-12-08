// === SUBWAY x POE MACRO-TOPOLOGIES (COMPACT PLANAR TRANSIT SKELETONS) ===
// Registered via MapPieceRegistry.registerMacro() so new transit networks can be
// added cleanly. Every skeleton uses snapped 45/90-degree axes, tight mid-edge
// bends, parallel multi-track trunk corridors, and short phone-friendly spans.

// Helper: pick rotated/shuffled distinct branch line colors for fresh sector palettes
function pickMacroLinePalette(count = 4) {
  const pool = shuffle([...METRO_BRANCH_LINES]);
  return pool.slice(0, Math.min(count, pool.length));
}

// MACRO 1: DOWNTOWN EXCHANGE (Sector 1+)
// Asymmetric hub with two parallel dual-track trunks peeling into distinct colored areas!
MapPieceRegistry.registerMacro({
  id: 'downtown_trunk',
  name: 'Downtown Exchange',
  subtitle: 'Parallel Trunk Metro',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.55 : s <= 3 ? 1.2 : 0.9),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const baseDir = Math.floor(Math.random() * 4) * 2; // Cardinal anchor (0, 2, 4, 6)
    const flip = Math.random() < 0.5 ? 1 : -1;
    const pal = pickMacroLinePalette(4);
    const [lineA, lineB, lineC, lineD] = pal;
    const mounts = [];

    // Primary parallel trunk heading toward Boss + Line A split!
    const trunkE = ctx.placeOct(origin, baseDir, 108, 0, 'standard', 1, { isHub: true });
    ctx.connect(origin.id, trunkE.id, { lines: [lineA, 'amber'], mode: 'straight' });

    // Counter parallel trunk heading opposite + slight lateral S-offset (Line B + Line C)
    const oppDir = (baseDir + 4) % 8;
    const trunkW = ctx.placeOct(origin, oppDir, 104, 24 * flip, 'anomaly', 1, { isHub: true });
    ctx.connect(origin.id, trunkW.id, { lines: [lineB, lineC], mode: 's_curve', flip });

    // Asymmetric North/South station forming a crisp inner starter loop with Origin & trunkE!
    const sideDir = (baseDir + 2 * flip + 8) % 8;
    const northSt = ctx.placeOct(origin, sideDir, 102, -16 * flip, 'surge', 1, { isHub: sector >= 2 });
    ctx.connect(origin.id, northSt.id, { lines: [lineA], mode: 'chamfer', flip: -flip });
    ctx.connect(trunkE.id, northSt.id, { lines: [lineA], mode: 'chamfer', flip });
    ctx.addLoop([origin.id, trunkE.id, northSt.id], lineA);

    // Boss Express peels straight out from trunkE
    mounts.push({
      node: trunkE, dir: baseDir, line: 'amber', tier: 1, isBossMount: true, priority: 10
    });
    // Line A peels outward from northSt
    mounts.push({
      node: northSt, dir: (sideDir + flip + 8) % 8, line: lineA, coLine: sector >= 2 ? lineD : null, tier: 1, priority: 6
    });
    // Line B & Line C split cleanly off trunkW!
    mounts.push({
      node: trunkW, dir: (oppDir + flip + 8) % 8, line: lineB, tier: 1, priority: 6
    });
    mounts.push({
      node: trunkW, dir: (oppDir - flip + 8) % 8, line: lineC, tier: 1, priority: 5
    });

    // South counter-branch off Origin for Sector 2+ density
    if (sector >= 2) {
      const southDir = (baseDir - 2 * flip + 8) % 8;
      const southSt = ctx.placeOct(origin, southDir, 104, 18 * flip, 'standard', 1, { isHub: true });
      ctx.connect(origin.id, southSt.id, { lines: [lineC, lineD], mode: 'chamfer', flip });
      ctx.connect(trunkW.id, southSt.id, { lines: [lineC], mode: 'chamfer', flip: -flip });
      ctx.addLoop([origin.id, trunkW.id, southSt.id], lineC);
      mounts.push({
        node: southSt, dir: southDir, line: lineD, tier: 1, priority: 5
      });
      mounts.push({
        node: trunkE, dir: (baseDir - 2 * flip + 8) % 8, line: lineD, tier: 1, priority: 4
      });
    }

    return { mounts };
  }
});

// MACRO 2: CROSSTOWN SPINE (Sector 1+)
// Iconic 3-station horizontal/vertical parallel subway corridor with Capsule Hubs!
MapPieceRegistry.registerMacro({
  id: 'crosstown_corridor',
  name: 'Crosstown Spine',
  subtitle: 'Multi-Track Trunk Corridor',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.45 : s <= 3 ? 1.3 : 1.0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const axis = Math.random() < 0.65 ? 0 : 2; // Prefer horizontal subway spine (phone/desktop friendly!)
    const opp = (axis + 4) % 8;
    const up = (axis + 6) % 8;
    const down = (axis + 2) % 8;
    const flip = Math.random() < 0.5 ? 1 : -1;
    const [lineA, lineB, lineC, lineD] = pickMacroLinePalette(4);
    const mounts = [];

    // Shared 2-to-3 track Crosstown Spine: West Hub <-> Origin <-> East Hub
    const hubE = ctx.placeOct(origin, axis, 114, 0, 'surge', 1, { isHub: true });
    const hubW = ctx.placeOct(origin, opp,  114, 0, 'standard', 1, { isHub: true });
    ctx.connect(origin.id, hubE.id, { lines: [lineA, 'amber', lineB], mode: 'straight' });
    ctx.connect(origin.id, hubW.id, { lines: [lineC, lineB], mode: 'straight' });

    // Compact North bypass loop hugging the spine (Line A)
    const nMid = ctx.placeOct(origin, up, 98, 22 * flip, 'anomaly', 1);
    ctx.connect(origin.id, nMid.id, { lines: [lineA], mode: 's_curve', flip });
    ctx.connect(hubE.id,   nMid.id, { lines: [lineA], mode: 'chamfer', flip: -flip });
    ctx.addLoop([origin.id, hubE.id, nMid.id], lineA);

    // Compact South bypass loop hugging the spine (Line B)
    const sMid = ctx.placeOct(origin, down, 98, -22 * flip, 'standard', 1);
    ctx.connect(origin.id, sMid.id, { lines: [lineB], mode: 's_curve', flip: -flip });
    ctx.connect(hubW.id,   sMid.id, { lines: [lineB], mode: 'chamfer', flip });
    ctx.addLoop([origin.id, hubW.id, sMid.id], lineB);

    // Boss Express shoots straight off East Hub
    mounts.push({ node: hubE, dir: axis, line: 'amber', tier: 1, isBossMount: true, priority: 10 });
    // Colored neighborhood mounts peel cleanly from every spine hub
    mounts.push({ node: nMid, dir: up, line: lineA, coLine: sector >= 3 ? lineD : null, tier: 1, priority: 6 });
    mounts.push({ node: sMid, dir: down, line: lineB, tier: 1, priority: 6 });
    mounts.push({ node: hubW, dir: opp, line: lineC, tier: 1, priority: 6 });

    if (sector >= 2) {
      mounts.push({ node: hubW, dir: (opp + 1) % 8, line: lineC, tier: 1, priority: 5 });
      mounts.push({ node: hubE, dir: (axis + 2) % 8, line: lineB, tier: 1, priority: 5 });
      mounts.push({ node: nMid, dir: (up + 6) % 8, line: lineD, tier: 1, priority: 4 });
    }

    return { mounts };
  }
});

// MACRO 3: CIRCLE LINE HUB (Sector 2+)
// Compact chamfered downtown subway beltway around Origin feeding outer colored lines!
MapPieceRegistry.registerMacro({
  id: 'metro_ring_hub',
  name: 'Circle Line Hub',
  subtitle: 'Central Loop Interchange',
  minSector: 2,
  weight: (s) => (s >= 2 ? 1.45 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const [ringLine, lineA, lineB, lineC, lineD] = pickMacroLinePalette(5);
    const mounts = [];

    // 4 cardinal hubs forming a tight downtown interchange loop around Origin
    const r = 108;
    const hE = ctx.placeOct(origin, 0, r, 0, 'surge',    1, { isHub: true });
    const hS = ctx.placeOct(origin, 2, r, 0, 'standard', 1, { isHub: true });
    const hW = ctx.placeOct(origin, 4, r, 0, 'anomaly',  1, { isHub: true });
    const hN = ctx.placeOct(origin, 6, r, 0, 'standard', 1, { isHub: true });

    const hubs = [
      { node: hE, dir: 0, line: lineA },
      { node: hS, dir: 2, line: lineB },
      { node: hW, dir: 4, line: lineC },
      { node: hN, dir: 6, line: lineD }
    ];
    const bossIdx = Math.floor(Math.random() * 4);
    hubs[bossIdx].line = 'amber';

    // Connect Origin to 3 hubs (keeps an intentional tactical gap like a real metro!)
    const skipSpoke = (bossIdx + 2) % 4;
    for (let i = 0; i < 4; i++) {
      if (i !== skipSpoke) {
        const lines = i === bossIdx ? ['amber', ringLine] : [hubs[i].line, ringLine];
        ctx.connect(origin.id, hubs[i].node.id, { lines, mode: 'straight' });
      }
    }

    // Crisp chamfered Circle Line beltway tying the 4 cardinal hubs!
    for (let i = 0; i < 4; i++) {
      const a = hubs[i].node;
      const b = hubs[(i + 1) % 4].node;
      ctx.connect(a.id, b.id, { lines: [ringLine], mode: 'elbow_90', flip: i % 2 === 0 ? 1 : -1 });
    }

    // Add 2 interior quadrant loops around Origin (excluding the skipped-spoke pair)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (i !== skipSpoke && j !== skipSpoke) {
        ctx.addLoop([origin.id, hubs[i].node.id, hubs[j].node.id], ringLine);
      }
    }

    // Mount outer colored zones cleanly off each hub + diagonals!
    hubs.forEach((h, i) => {
      mounts.push({
        node: h.node,
        dir: h.dir,
        line: h.line,
        coLine: i !== bossIdx && sector >= 3 ? ringLine : null,
        tier: 1,
        isBossMount: i === bossIdx,
        priority: i === bossIdx ? 10 : 6
      });
      if (i !== bossIdx) {
        mounts.push({ node: h.node, dir: (h.dir + 1) % 8, line: h.line, tier: 1, priority: 4 });
        mounts.push({ node: h.node, dir: (h.dir + 7) % 8, line: h.line, tier: 1, priority: 4 });
      }
    });

    return { mounts };
  }
});

// MACRO 4: TRI-INTERCHANGE NETWORK (Sector 3+)
// Asymmetric triangle of 3 major multi-track subway hubs with S-curve shared trunks!
MapPieceRegistry.registerMacro({
  id: 'tri_hub_network',
  name: 'Tri-Interchange',
  subtitle: 'Three-Hub Regional Metro',
  minSector: 3,
  weight: (s) => (s >= 3 ? 1.55 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const rot = Math.floor(Math.random() * 4) * 2;
    const [lineA, lineB, lineC, lineD, lineE] = pickMacroLinePalette(5);
    const mounts = [];

    // 3 primary transfer hubs positioned asymmetrically at tight octilinear spans
    const h0 = ctx.placeOct(origin, rot,            116,   0, 'surge',    1, { isHub: true });
    const h1 = ctx.placeOct(origin, (rot + 3) % 8,  124,  18, 'anomaly',  1, { isHub: true });
    const h2 = ctx.placeOct(origin, (rot + 5) % 8,  124, -18, 'standard', 1, { isHub: true });

    // Parallel multi-track trunks radiating from Origin
    ctx.connect(origin.id, h0.id, { lines: ['amber', lineA], mode: 'straight' });
    ctx.connect(origin.id, h1.id, { lines: [lineB, lineD],   mode: 's_curve', flip: 1 });
    ctx.connect(origin.id, h2.id, { lines: [lineC, lineE],   mode: 's_curve', flip: -1 });

    // Intermediate transfer stations forming clean short-span outer corridors between the 3 hubs!
    const m01 = ctx.placeOct(origin, (rot + 2) % 8, 118,  20, 'standard', 2, { isHub: true });
    const m02 = ctx.placeOct(origin, (rot + 6) % 8, 118, -20, 'surge',    2, { isHub: true });
    const m12 = ctx.placeOct(origin, (rot + 4) % 8, 134,   0, 'anomaly',  2, { isHub: true });

    ctx.connect(h0.id, m01.id, { lines: [lineA], mode: 'chamfer', flip: 1 });
    ctx.connect(m01.id, h1.id, { lines: [lineA, lineB], mode: 'chamfer', flip: 1 });
    ctx.connect(h0.id, m02.id, { lines: [lineE], mode: 'chamfer', flip: -1 });
    ctx.connect(m02.id, h2.id, { lines: [lineE, lineC], mode: 'chamfer', flip: -1 });
    ctx.connect(h1.id, m12.id, { lines: [lineD], mode: 'chamfer', flip: 1 });
    ctx.connect(m12.id, h2.id, { lines: [lineD], mode: 'chamfer', flip: -1 });

    ctx.addLoop([origin.id, h0.id, m01.id, h1.id], lineA);
    ctx.addLoop([origin.id, h0.id, m02.id, h2.id], lineE);
    ctx.addLoop([origin.id, h1.id, m12.id, h2.id], lineD);

    // Mount Boss Express off h0, and colored districts off every outer hub!
    mounts.push({ node: h0,  dir: rot,           line: 'amber', tier: 1, isBossMount: true, priority: 10 });
    mounts.push({ node: m01, dir: (rot + 2) % 8, line: lineA,   tier: 2, priority: 6 });
    mounts.push({ node: h1,  dir: (rot + 3) % 8, line: lineB,   tier: 2, priority: 6 });
    mounts.push({ node: m12, dir: (rot + 4) % 8, line: lineD,   tier: 2, priority: 5 });
    mounts.push({ node: h2,  dir: (rot + 5) % 8, line: lineC,   tier: 2, priority: 6 });
    mounts.push({ node: m02, dir: (rot + 6) % 8, line: lineE,   tier: 2, priority: 6 });

    return { mounts };
  }
});
