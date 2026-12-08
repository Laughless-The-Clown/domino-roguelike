// === MODULAR SUBWAY x POE MAP REGISTRY & BUILDING-BLOCK PIECES ===
// Plug-and-play architecture: future game updates can call MapPieceRegistry.registerPiece(),
// registerMacro(), registerNodeType(), registerLine(), or registerTreasure()
// without modifying or breaking any existing pieces or sectors.
// All pieces use crisp octilinear (45/90-degree) mid-edge bends, S-curves,
// and parallel multi-track trunk corridors with zero edge crossings.

const CURSE_DEFS = [
  { id: 'minus_discard',   name: 'Rusty Discards',   short: '-1 Discard',   desc: '-1 Discard per node.' },
  { id: 'minus_hand',      name: 'Cramped Hand',     short: '-1 Hand',      desc: '-1 Hand Size.' },
  { id: 'minus_placement', name: 'Heavy Fingers',    short: '-1 Place',     desc: '-1 Tile Placement per wave.' },
  { id: 'tax_reroll',      name: 'Shop Tariff',      short: '+$2 Roll',     desc: '+$2 Shop Reroll cost.' }
];

const ANOMALY_DEFS = [
  { id: 'tails_tide',    name: 'Tails Tide',    desc: '75% Tails odds for all coins.' },
  { id: 'heads_rush',    name: 'Heads Rush',    desc: '75% Heads odds for all coins.' },
  { id: 'short_fuse',    name: 'Short Fuse',    desc: '2 Waves · starts at ×1.75 Base Multi.' },
  { id: 'heavy_gravity', name: 'Heavy Gravity', desc: '1.35× Target · Doubles give +4 Multi.' },
  { id: 'dead_slot',     name: 'Dead Slot',     desc: 'Disables 1 random Coin for the entire node.' }
];

const TREASURE_DEFS = {
  sanctuary:   { id: 'sanctuary',   icon: '✦', name: 'Sanctuary Decurse', desc: 'Cleanse 1 active Curse (or +$12 if uncursed)!' },
  stamp_vault: { id: 'stamp_vault', icon: '★', name: 'Stamp Vault',       desc: '+1 Free Stamp on your Sector Stamp Card + $6 (or +$12 if card is full)!' },
  vault_coin:  { id: 'vault_coin',  icon: '🪙', name: 'Mint Vault',        desc: 'Free Rare Pre-Modified Coin (or +$12 if full)!' },
  forge:       { id: 'forge',       icon: '⚒', name: 'Master Forge',      desc: 'Choose up to 2 tiles to forge in your bag + $6!' }
};

// === SUBWAY LINE PALETTE (COLORED AREAS = DISTRICTS, NO LETTERED LABELS) ===
const METRO_LINE_DEFS = {
  cyan:   { id: 'cyan',   name: 'Cyan Line',     color: '#00e5ff', fill: 'rgba(0, 229, 255, 0.11)',   glow: 'rgba(0, 229, 255, 0.42)' },
  pink:   { id: 'pink',   name: 'Magenta Line',  color: '#ff3ca6', fill: 'rgba(255, 60, 166, 0.11)',  glow: 'rgba(255, 60, 166, 0.42)' },
  lime:   { id: 'lime',   name: 'Lime Line',     color: '#b8ff1a', fill: 'rgba(184, 255, 26, 0.10)',  glow: 'rgba(184, 255, 26, 0.42)' },
  violet: { id: 'violet', name: 'Violet Line',   color: '#b87aff', fill: 'rgba(184, 122, 255, 0.11)', glow: 'rgba(184, 122, 255, 0.42)' },
  coral:  { id: 'coral',  name: 'Coral Line',    color: '#ff6438', fill: 'rgba(255, 100, 56, 0.11)',  glow: 'rgba(255, 100, 56, 0.42)' },
  amber:  { id: 'amber',  name: 'Crown Express', color: '#ffb800', fill: 'rgba(255, 184, 0, 0.12)',   glow: 'rgba(255, 184, 0, 0.48)' }
};

const METRO_BRANCH_LINES = ['cyan', 'pink', 'lime', 'violet', 'coral'];

// === OCTILINEAR COMPASS & MID-EDGE ROUTING HELPERS ===
// 8 crisp subway directions (multiples of 45 degrees)
const OCT_DIRS = [
  { x: 1, y: 0 },
  { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: 0, y: 1 },
  { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: -1, y: 0 },
  { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
  { x: 0, y: -1 },
  { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
];

function snapOctDir(angle) {
  const idx = Math.round(angle / (Math.PI / 4));
  return ((idx % 8) + 8) % 8;
}

function octAngle(dir) {
  return (((dir % 8) + 8) % 8) * (Math.PI / 4);
}

// Compute crisp mid-edge 45°/90° bends (chamfers, L-elbows, S-curves) between any two points
function computeMetroBends(ax, ay, bx, by, mode = 'chamfer', flip = 1) {
  const dx = bx - ax;
  const dy = by - ay;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  const f = flip < 0 ? -1 : 1;

  if (mode === 'straight') return [];

  // Already axis-aligned or pure 45° diagonal
  const aligned = adx < 6 || ady < 6 || Math.abs(adx - ady) < 6;
  if (aligned) {
    // Allow intentional subtle S-curve jog along a straight corridor when requested
    if (mode === 's_jog') {
      const dist = Math.hypot(dx, dy);
      if (dist < 105) return [];
      const ux = dx / dist, uy = dy / dist;
      const px = -uy * f, py = ux * f;
      const jog = Math.min(28, dist * 0.22);
      return [
        { x: ax + ux * (dist * 0.28) + px * jog, y: ay + uy * (dist * 0.28) + py * jog },
        { x: ax + ux * (dist * 0.72) + px * jog, y: ay + uy * (dist * 0.72) + py * jog }
      ];
    }
    if (mode === 'u_hug') {
      const dist = Math.hypot(dx, dy);
      if (dist < 76) return [];
      const ux = dx / dist, uy = dy / dist;
      const px = -uy * f, py = ux * f;
      const out = Math.min(34, dist * 0.30);
      return [
        { x: ax + ux * (dist * 0.22) + px * out, y: ay + uy * (dist * 0.22) + py * out },
        { x: ax + ux * (dist * 0.78) + px * out, y: ay + uy * (dist * 0.78) + py * out }
      ];
    }
    return [];
  }

  // 90-degree L-elbow (single crisp corner mid-edge)
  if (mode === 'elbow_90') {
    return f > 0 ? [{ x: bx, y: ay }] : [{ x: ax, y: by }];
  }

  // Symmetric S-curve: straight -> 45° diagonal -> straight!
  if (mode === 's_curve') {
    if (adx > ady) {
      const straightRun = (adx - ady) * 0.5;
      if (straightRun < 12) return [{ x: ax + sx * (adx - ady), y: ay }];
      return [
        { x: ax + sx * straightRun, y: ay },
        { x: bx - sx * straightRun, y: by }
      ];
    } else {
      const straightRun = (ady - adx) * 0.5;
      if (straightRun < 12) return [{ x: ax, y: ay + sy * (ady - adx) }];
      return [
        { x: ax, y: ay + sy * straightRun },
        { x: bx, y: by - sy * straightRun }
      ];
    }
  }

  // Default: classic Beck 45° chamfer elbow (straight then 45°, or 45° then straight)
  if (adx > ady) {
    const straightRun = adx - ady;
    return f > 0
      ? [{ x: ax + sx * straightRun, y: ay }]
      : [{ x: ax + sx * ady, y: by }];
  } else {
    const straightRun = ady - adx;
    return f > 0
      ? [{ x: ax, y: ay + sy * straightRun }]
      : [{ x: bx, y: ay + sy * adx }];
  }
}

// === EXTENSIBLE MAP PIECE REGISTRY ===
const MapPieceRegistry = (() => {
  const pieces = new Map();
  const macros = new Map();
  const nodeTypes = new Map();

  function registerPiece(def) {
    if (!def || !def.id || typeof def.build !== 'function') {
      throw new Error('MapPieceRegistry.registerPiece requires { id, build }');
    }
    pieces.set(def.id, {
      category: 'cluster',
      minSector: 1,
      maxSector: Infinity,
      weight: 1,
      nodeCost: 3,
      tags: [],
      allowMirror: true,
      ...def
    });
    return def;
  }

  function registerMacro(def) {
    if (!def || !def.id || typeof def.buildSkeleton !== 'function') {
      throw new Error('MapPieceRegistry.registerMacro requires { id, buildSkeleton }');
    }
    macros.set(def.id, {
      minSector: 1,
      maxSector: Infinity,
      weight: 1,
      subtitle: 'Metro Transit Grid',
      ...def
    });
    return def;
  }

  function registerNodeType(def) {
    if (!def || !def.id) throw new Error('MapPieceRegistry.registerNodeType requires { id }');
    nodeTypes.set(def.id, {
      label: def.id,
      color: '#67d8ff',
      icon: '●',
      shape: 'circle',
      radius: 19,
      legend: false,
      ...def
    });
    return def;
  }

  function registerLine(def) {
    if (!def || !def.id) throw new Error('MapPieceRegistry.registerLine requires { id }');
    METRO_LINE_DEFS[def.id] = def;
    if (def.id !== 'amber' && !METRO_BRANCH_LINES.includes(def.id)) {
      METRO_BRANCH_LINES.push(def.id);
    }
    return def;
  }

  function registerTreasure(def) {
    if (!def || !def.id) throw new Error('MapPieceRegistry.registerTreasure requires { id }');
    TREASURE_DEFS[def.id] = def;
    return def;
  }

  function getPieces(filter = {}) {
    const out = [];
    for (const p of pieces.values()) {
      if (filter.category && p.category !== filter.category) continue;
      if (typeof filter.sector === 'number') {
        if (filter.sector < p.minSector || filter.sector > p.maxSector) continue;
      }
      if (typeof filter.maxCost === 'number' && p.nodeCost > filter.maxCost) continue;
      if (typeof filter.minCost === 'number' && p.nodeCost < filter.minCost) continue;
      if (filter.tag && !(p.tags || []).includes(filter.tag)) continue;
      out.push(p);
    }
    return out;
  }

  function getMacros(sector = 1) {
    const out = [];
    for (const m of macros.values()) {
      if (sector >= m.minSector && sector <= m.maxSector) out.push(m);
    }
    return out;
  }

  function getNodeType(id) {
    return nodeTypes.get(id) || nodeTypes.get('standard');
  }

  function getAllNodeTypes() {
    return [...nodeTypes.values()];
  }

  function getLine(id) {
    return METRO_LINE_DEFS[id] || METRO_LINE_DEFS.cyan;
  }

  function getPiece(id) {
    return pieces.get(id) || null;
  }

  return {
    registerPiece,
    registerMacro,
    registerNodeType,
    registerLine,
    registerTreasure,
    getPieces,
    getPiece,
    getMacros,
    getNodeType,
    getAllNodeTypes,
    getLine
  };
})();
if (typeof globalThis !== 'undefined') globalThis.MapPieceRegistry = MapPieceRegistry;

// === DEFAULT NODE TYPES ===
MapPieceRegistry.registerNodeType({
  id: 'origin',   label: 'Origin',   color: '#00e5ff', icon: '◎', shape: 'reticle', radius: 23, legend: false
});
MapPieceRegistry.registerNodeType({
  id: 'standard', label: 'Standard', color: '#67d8ff', icon: '●', shape: 'circle',  radius: 19, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'surge',    label: 'Surge',    color: '#b8ff1a', icon: '⚡', shape: 'diamond', radius: 20, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'anomaly',  label: 'Twist',    color: '#c078ff', icon: '✦', shape: 'hex',     radius: 20, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'curse',    label: 'Curse',    color: '#ff245b', icon: '☠', shape: 'hazard',  radius: 20, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'boss',     label: 'Boss',     color: '#ffd400', icon: '♛', shape: 'crown',   radius: 27, legend: true
});

// =========================================================================
// BUILT-IN MODULAR SUBWAY x POE PIECES (15 CLEAN PLANAR PIECES)
// Every piece uses octilinear local coordinates & mid-edge bends:
//   ctx.placeOct(anchor, dir, fwd, perp, kindHint, ring, extra)
//   ctx.connect(aId, bId, { lines, mode, flip, bends })
//   ctx.addLoop(nodeIds, lineId, treasureOverride)
//   opts.line   -> primary colored transit line ID
//   opts.coLine -> optional secondary line for parallel multi-track trunks!
//   opts.dir    -> 0..7 snapped octilinear compass heading
//   opts.mirror -> +1 or -1 lateral flip for natural asymmetry
//   opts.scale  -> compact spacing multiplier (default 1.0)
// =========================================================================

// 1. METRO LOOP POCKET (Cost 2 · Sector 1+) — Tight 3-station subway loop with outer chamfer hug
MapPieceRegistry.registerPiece({
  id: 'metro_loop_pocket',
  name: 'Loop Pocket',
  category: 'cluster',
  minSector: 1,
  nodeCost: 2,
  weight: 1.15,
  tags: ['loop', 'compact'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    const nL = ctx.placeOct(anchor, dir, 96 * s,  56 * s * m, 'any', r + 1);
    const nR = ctx.placeOct(anchor, dir, 96 * s, -56 * s * m, 'any', r + 1);
    ctx.connect(anchor.id, nL.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, nR.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(nL.id, nR.id, { lines: [line], mode: 'u_hug', flip: -m });
    const lp = ctx.addLoop([anchor.id, nL.id, nR.id], line);
    return {
      loops: [lp],
      exits: [
        { node: nL, dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: nR, dir: (dir - m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 2. CHAMFER DIAMOND BAY (Cost 3 · Sector 1+) — Classic PoE-style 4-station subway diamond
MapPieceRegistry.registerPiece({
  id: 'chamfer_diamond',
  name: 'Chamfer Bay',
  category: 'cluster',
  minSector: 1,
  nodeCost: 3,
  weight: 1.3,
  tags: ['loop', 'classic'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    const nL  = ctx.placeOct(anchor, dir,  88 * s,  68 * s * m, 'surge', r + 1);
    const nR  = ctx.placeOct(anchor, dir,  88 * s, -68 * s * m, 'anomaly', r + 1);
    const tip = ctx.placeOct(anchor, dir, 176 * s,   0,         'any', r + 2);
    ctx.connect(anchor.id, nL.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, nR.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(nL.id, tip.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(nR.id, tip.id, { lines: [line], mode: 'chamfer', flip: m });
    const lp = ctx.addLoop([anchor.id, nL.id, tip.id, nR.id], line);
    return {
      loops: [lp],
      exits: [
        { node: tip, dir, line, tierBump: 1 },
        { node: nL,  dir: (dir + 2 * m + 8) % 8, line, tierBump: 1 },
        { node: nR,  dir: (dir - 2 * m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 3. S-CURVE VAULT (Cost 3 · Sector 1+) — Asymmetric shifted subway pocket with clean S-curve bends!
MapPieceRegistry.registerPiece({
  id: 's_curve_vault',
  name: 'S-Curve Vault',
  category: 'cluster',
  minSector: 1,
  nodeCost: 3,
  weight: 1.35,
  tags: ['loop', 's_curve', 'asymmetric'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'pink';
    const side  = ctx.placeOct(anchor, dir,  46 * s,  94 * s * m, 'standard', r + 1);
    const mid   = ctx.placeOct(anchor, dir, 128 * s, -22 * s * m, 'anomaly', r + 1);
    const crest = ctx.placeOct(anchor, dir, 158 * s,  78 * s * m, 'surge', r + 2);
    ctx.connect(anchor.id, side.id,  { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, mid.id,   { lines: [line], mode: 's_curve', flip: -m });
    ctx.connect(side.id,   crest.id, { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(mid.id,    crest.id, { lines: [line], mode: 'chamfer', flip: -m });
    const lp = ctx.addLoop([anchor.id, side.id, crest.id, mid.id], line);
    return {
      loops: [lp],
      exits: [
        { node: crest, dir, line, tierBump: 1 },
        { node: mid,   dir: (dir - m + 8) % 8, line, tierBump: 1 },
        { node: side,  dir: (dir + 2 * m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 4. PARALLEL SPLIT TRUNK (Cost 4 · Sector 1+) — Two colored lines share a trunk & Capsule Hub, then peel apart!
MapPieceRegistry.registerPiece({
  id: 'parallel_split_fork',
  name: 'Parallel Split',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.5,
  tags: ['parallel', 'loop', 'interchange'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const lineA = opts.line || 'cyan';
    const lineB = opts.coLine || ctx.pickSiblingLine(lineA);
    const hub = ctx.placeOct(anchor, dir, 96 * s, 0, 'standard', r + 1, { isHub: true });
    const wingA = ctx.placeOct(hub, dir, 86 * s,  74 * s * m, 'surge', r + 2);
    const wingB = ctx.placeOct(hub, dir, 86 * s, -74 * s * m, 'anomaly', r + 2);
    const tieA  = ctx.placeOct(anchor, dir, 66 * s, 96 * s * m, 'any', r + 1);

    // Parallel dual-track corridor into Capsule Interchange Hub!
    ctx.connect(anchor.id, hub.id, { lines: [lineA, lineB], mode: 'straight' });
    // Line A peels off into its own crisp loop
    ctx.connect(hub.id,    wingA.id, { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, tieA.id,  { lines: [lineA], mode: 'elbow_90', flip: m });
    ctx.connect(tieA.id,   wingA.id, { lines: [lineA], mode: 's_curve', flip: m });
    // Line B peels cleanly to the opposite side to seed a neighboring colored area!
    ctx.connect(hub.id,    wingB.id, { lines: [lineB], mode: 'chamfer', flip: -m });

    const lp = ctx.addLoop([anchor.id, hub.id, wingA.id, tieA.id], lineA);
    return {
      loops: [lp],
      exits: [
        { node: wingA, dir: (dir + m + 8) % 8, line: lineA, tierBump: 1 },
        { node: wingB, dir: (dir - m + 8) % 8, line: lineB, tierBump: 1 },
        { node: hub,   dir, line: lineB, tierBump: 1 }
      ]
    };
  }
});

// 5. METRO CONCOURSE BOX (Cost 4 · Sector 1+) — Compact 5-node stepped transit loop with crisp 90°/45° corners
MapPieceRegistry.registerPiece({
  id: 'metro_concourse_box',
  name: 'Concourse Box',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.25,
  tags: ['loop', 'compact'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'lime';
    const a1 = ctx.placeOct(anchor, dir,  72 * s,  76 * s * m, 'standard', r + 1);
    const b1 = ctx.placeOct(anchor, dir,  72 * s, -76 * s * m, 'anomaly', r + 1);
    const a2 = ctx.placeOct(anchor, dir, 166 * s,  54 * s * m, 'surge', r + 2);
    const b2 = ctx.placeOct(anchor, dir, 166 * s, -54 * s * m, 'any', r + 2);
    ctx.connect(anchor.id, a1.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, b1.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(a1.id, a2.id, { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(b1.id, b2.id, { lines: [line], mode: 's_curve', flip: -m });
    ctx.connect(a2.id, b2.id, { lines: [line], mode: 'straight' });
    const lp = ctx.addLoop([anchor.id, a1.id, a2.id, b2.id, b1.id], line);
    return {
      loops: [lp],
      exits: [
        { node: a2, dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: b2, dir: (dir - m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 6. PARALLEL S-BYPASS LOOP (Cost 4 · Sector 2+) — Dual-track corridor with a crisp S-curve bend into twin flanking stops
MapPieceRegistry.registerPiece({
  id: 'parallel_s_bypass',
  name: 'Express Bypass',
  category: 'cluster',
  minSector: 2,
  nodeCost: 4,
  weight: 1.45,
  tags: ['parallel', 'loop', 's_curve'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const lineA = opts.line || 'cyan';
    const lineB = opts.coLine || ctx.pickSiblingLine(lineA);
    const mid   = ctx.placeOct(anchor, dir,  98 * s,  24 * s * m, 'standard', r + 1, { isHub: true });
    const end   = ctx.placeOct(anchor, dir, 192 * s,  24 * s * m, 'surge', r + 2, { isHub: true });
    const flankA = ctx.placeOct(anchor, dir, 108 * s, 114 * s * m, 'anomaly', r + 2);
    const flankB = ctx.placeOct(anchor, dir, 122 * s, -72 * s * m, 'curse', r + 2);

    // Parallel S-curve trunk from anchor -> mid -> end
    ctx.connect(anchor.id, mid.id, { lines: [lineA, lineB], mode: 's_curve', flip: m });
    ctx.connect(mid.id,    end.id, { lines: [lineA, lineB], mode: 'straight' });
    // Flanking bypass arcs (lineA upper loop, lineB lower loop)
    ctx.connect(anchor.id, flankA.id, { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(flankA.id, end.id,    { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(mid.id,    flankB.id, { lines: [lineB], mode: 'chamfer', flip: -m });
    ctx.connect(flankB.id, end.id,    { lines: [lineB], mode: 'chamfer', flip: -m });

    const lpA = ctx.addLoop([anchor.id, flankA.id, end.id, mid.id], lineA);
    const lpB = ctx.addLoop([mid.id, end.id, flankB.id], lineB);
    return {
      loops: [lpA, lpB],
      exits: [
        { node: end,    dir, line: lineA, tierBump: 1 },
        { node: flankA, dir: (dir + 2 * m + 8) % 8, line: lineA, tierBump: 1 },
        { node: flankB, dir: (dir - 2 * m + 8) % 8, line: lineB, tierBump: 1 }
      ]
    };
  }
});

// 7. POE METRO WHEEL (Cost 5 · Sector 2+) — Compact hexagonal PoE notable wheel with central spoke hub!
MapPieceRegistry.registerPiece({
  id: 'poe_metro_wheel',
  name: 'Notable Wheel',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.5,
  tags: ['loop', 'wheel', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'violet';
    const n1 = ctx.placeOct(anchor, dir,  68 * s,  82 * s * m, 'standard', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 156 * s,  82 * s * m, 'anomaly', r + 2);
    const n3 = ctx.placeOct(anchor, dir, 212 * s,   0,         'curse', r + 3, { isHub: true });
    const n4 = ctx.placeOct(anchor, dir, 156 * s, -82 * s * m, 'surge', r + 2);
    const n5 = ctx.placeOct(anchor, dir,  68 * s, -82 * s * m, 'any', r + 1);

    ctx.connect(anchor.id, n1.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(n1.id,     n2.id, { lines: [line], mode: 'straight' });
    ctx.connect(n2.id,     n3.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(n3.id,     n4.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(n4.id,     n5.id, { lines: [line], mode: 'straight' });
    ctx.connect(n5.id, anchor.id, { lines: [line], mode: 'chamfer', flip: -m });

    const lp = ctx.addLoop([anchor.id, n1.id, n2.id, n3.id, n4.id, n5.id], line);
    return {
      loops: [lp],
      exits: [
        { node: n3, dir, line, tierBump: 1 },
        { node: n2, dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: n4, dir: (dir - m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 8. TWIN BAY DISTRICT (Cost 5 · Sector 2+) — Side-by-side double loop bay sharing a central subway divider!
MapPieceRegistry.registerPiece({
  id: 'twin_bay_district',
  name: 'Twin Loop Bay',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.45,
  tags: ['loop', 'district', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    const mid  = ctx.placeOct(anchor, dir, 102 * s,   0,         'standard', r + 1, { isHub: true });
    const far  = ctx.placeOct(anchor, dir, 200 * s,   0,         'surge', r + 2);
    const l1   = ctx.placeOct(anchor, dir,  98 * s,  86 * s * m, 'anomaly', r + 2);
    const r1   = ctx.placeOct(anchor, dir,  98 * s, -86 * s * m, 'curse', r + 2);
    const l2   = ctx.placeOct(anchor, dir, 196 * s,  86 * s * m, 'any', r + 3);

    ctx.connect(anchor.id, mid.id, { lines: [line], mode: 'straight' });
    ctx.connect(mid.id,    far.id, { lines: [line], mode: 'straight' });
    ctx.connect(anchor.id, l1.id,  { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(l1.id,     l2.id,  { lines: [line], mode: 'straight' });
    ctx.connect(l2.id,     far.id, { lines: [line], mode: 'straight' });
    ctx.connect(mid.id,    l1.id,  { lines: [line], mode: 'straight' });
    ctx.connect(anchor.id, r1.id,  { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(r1.id,     far.id, { lines: [line], mode: 'chamfer', flip: -m });

    const lp1 = ctx.addLoop([anchor.id, l1.id, mid.id], line);
    const lp2 = ctx.addLoop([mid.id, l1.id, l2.id, far.id], line);
    const lp3 = ctx.addLoop([anchor.id, mid.id, far.id, r1.id], line);
    return {
      loops: [lp1, lp2, lp3],
      exits: [
        { node: far, dir, line, tierBump: 1 },
        { node: l2,  dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: r1,  dir: (dir - 2 * m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 9. CLOVER INTERCHANGE (Cost 5 · Sector 3+) — PoE cluster hub splitting into two distinct colored metro lines!
MapPieceRegistry.registerPiece({
  id: 'clover_interchange',
  name: 'Clover Interchange',
  category: 'cluster',
  minSector: 3,
  nodeCost: 5,
  weight: 1.4,
  tags: ['parallel', 'loop', 'interchange', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const lineA = opts.line || 'pink';
    const lineB = opts.coLine || ctx.pickSiblingLine(lineA);
    const hub = ctx.placeOct(anchor, dir, 94 * s, 0, 'surge', r + 1, { isHub: true });
    const a1  = ctx.placeOct(hub, dir,  72 * s,  82 * s * m, 'standard', r + 2);
    const a2  = ctx.placeOct(hub, dir, 152 * s,  38 * s * m, 'anomaly', r + 3);
    const b1  = ctx.placeOct(hub, dir,  72 * s, -82 * s * m, 'curse', r + 2);
    const b2  = ctx.placeOct(hub, dir, 152 * s, -38 * s * m, 'surge', r + 3);

    // Parallel dual trunk into clover hub
    ctx.connect(anchor.id, hub.id, { lines: [lineA, lineB], mode: 'straight' });
    // Upper petal (Line A)
    ctx.connect(hub.id, a1.id, { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(a1.id,  a2.id, { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(hub.id, a2.id, { lines: [lineA], mode: 's_curve', flip: -m });
    // Lower petal (Line B)
    ctx.connect(hub.id, b1.id, { lines: [lineB], mode: 'chamfer', flip: -m });
    ctx.connect(b1.id,  b2.id, { lines: [lineB], mode: 'chamfer', flip: -m });
    ctx.connect(hub.id, b2.id, { lines: [lineB], mode: 's_curve', flip: m });

    const lpA = ctx.addLoop([hub.id, a1.id, a2.id], lineA);
    const lpB = ctx.addLoop([hub.id, b1.id, b2.id], lineB);
    return {
      loops: [lpA, lpB],
      exits: [
        { node: a2, dir: (dir + m + 8) % 8, line: lineA, tierBump: 1 },
        { node: b2, dir: (dir - m + 8) % 8, line: lineB, tierBump: 1 },
        { node: a1, dir: (dir + 2 * m + 8) % 8, line: lineA, tierBump: 1 },
        { node: b1, dir: (dir - 2 * m + 8) % 8, line: lineB, tierBump: 1 }
      ]
    };
  }
});

// 10. STEPPED ARCADE (Cost 4 · Sector 2+) — Asymmetric stair-stepped subway loop (classic Tokyo Metro feel)
MapPieceRegistry.registerPiece({
  id: 'stepped_arcade',
  name: 'Stepped Arcade',
  category: 'cluster',
  minSector: 2,
  nodeCost: 4,
  weight: 1.3,
  tags: ['loop', 'asymmetric', 's_curve'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'coral';
    const n1 = ctx.placeOct(anchor, dir,  88 * s,  18 * s * m, 'standard', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 174 * s,  54 * s * m, 'surge', r + 2);
    const n3 = ctx.placeOct(anchor, dir, 134 * s, 128 * s * m, 'anomaly', r + 2);
    const n4 = ctx.placeOct(anchor, dir,  42 * s, 102 * s * m, 'any', r + 1);

    ctx.connect(anchor.id, n1.id, { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(n1.id,     n2.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(n2.id,     n3.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(n3.id,     n4.id, { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(n4.id, anchor.id, { lines: [line], mode: 'chamfer', flip: -m });

    const lp = ctx.addLoop([anchor.id, n1.id, n2.id, n3.id, n4.id], line);
    return {
      loops: [lp],
      exits: [
        { node: n2, dir, line, tierBump: 1 },
        { node: n3, dir: (dir + m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 11 & 12. BUDGET CAP PIECES (Cost 1 & Cost 2) — Exact linear scaling without long loose spurs!
MapPieceRegistry.registerPiece({
  id: 'station_spur',
  name: 'Local Stop',
  category: 'cap',
  minSector: 1,
  nodeCost: 1,
  weight: 1.0,
  tags: ['cap'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const line = opts.line || 'cyan';
    const n = ctx.placeOct(anchor, dir, 92 * s, 20 * s * m, 'any', r + 1);
    ctx.connect(anchor.id, n.id, { lines: [line], mode: 'chamfer', flip: m });
    return { loops: [], exits: [{ node: n, dir, line, tierBump: 1 }] };
  }
});

MapPieceRegistry.registerPiece({
  id: 'elbow_duo',
  name: 'Corner Branch',
  category: 'cap',
  minSector: 1,
  nodeCost: 2,
  weight: 1.0,
  tags: ['cap'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const line = opts.line || 'cyan';
    const n1 = ctx.placeOct(anchor, dir,  88 * s,  28 * s * m, 'any', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 152 * s, -36 * s * m, 'surge', r + 2);
    ctx.connect(anchor.id, n1.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(n1.id,     n2.id, { lines: [line], mode: 'chamfer', flip: -m });
    return { loops: [], exits: [{ node: n2, dir, line, tierBump: 1 }] };
  }
});

// =========================================================================
// BOSS TERMINUS MODULES (category: 'boss') — Dedicated Crown Express (Amber)!
// =========================================================================

// 13. BOSS GRAND TERMINAL (Cost 4 · Sector 1+) — Crisp chamfered diamond approach into Crown Boss
MapPieceRegistry.registerPiece({
  id: 'boss_grand_terminal',
  name: 'Grand Terminal',
  category: 'boss',
  minSector: 1,
  nodeCost: 4,
  weight: 1.2,
  tags: ['boss'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const line = 'amber';
    const laneA = ctx.placeOct(anchor, dir,  90 * s,  68 * s * m, 'curse', r + 1);
    const laneB = ctx.placeOct(anchor, dir,  90 * s, -68 * s * m, 'surge', r + 1);
    const gate  = ctx.placeOct(anchor, dir, 178 * s,   0,         'anomaly', r + 2, { isHub: true });
    const boss  = ctx.placeBossOct(gate, dir, 102 * s, 0, r + 3);

    ctx.connect(anchor.id, laneA.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, laneB.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(laneA.id,  gate.id,  { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(laneB.id,  gate.id,  { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(gate.id,   boss.id,  { lines: [line], mode: 'straight' });

    const lp = ctx.addLoop([anchor.id, laneA.id, gate.id, laneB.id], line, TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], bossNode: boss };
  }
});

// 14. BOSS SPLIT CONCOURSE (Cost 5 · Sector 1+) — S-curve sanctuary pocket + express Boss spur
MapPieceRegistry.registerPiece({
  id: 'boss_split_concourse',
  name: 'Sanctuary Concourse',
  category: 'boss',
  minSector: 1,
  nodeCost: 5,
  weight: 1.15,
  tags: ['boss'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const line = 'amber';
    const step1 = ctx.placeOct(anchor, dir,  92 * s, -12 * s * m, 'anomaly', r + 1, { isHub: true });
    const step2 = ctx.placeOct(anchor, dir, 182 * s,  12 * s * m, 'surge', r + 2);
    const sideA = ctx.placeOct(anchor, dir,  84 * s,  88 * s * m, 'standard', r + 2);
    const sideB = ctx.placeOct(anchor, dir, 174 * s,  94 * s * m, 'curse', r + 2);
    const boss  = ctx.placeBossOct(step2, dir, 104 * s, 0, r + 3);

    ctx.connect(anchor.id, step1.id, { lines: [line], mode: 's_curve', flip: -m });
    ctx.connect(step1.id,  step2.id, { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(step1.id,  sideA.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(sideA.id,  sideB.id, { lines: [line], mode: 'straight' });
    ctx.connect(sideB.id,  step2.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(step2.id,  boss.id,  { lines: [line], mode: 'straight' });

    const lp = ctx.addLoop([step1.id, sideA.id, sideB.id, step2.id], line, TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], bossNode: boss };
  }
});

// 15. BOSS CROWN LOOP (Cost 6 · Sector 2+) — Grand dual-bay Crown Terminal with twin approach loops!
MapPieceRegistry.registerPiece({
  id: 'boss_crown_loop',
  name: 'Crown Concourse',
  category: 'boss',
  minSector: 2,
  nodeCost: 6,
  weight: 1.4,
  tags: ['boss', 'district'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 3;
    const line = 'amber';
    const mid   = ctx.placeOct(anchor, dir,  96 * s,   0,         'standard', r + 1, { isHub: true });
    const gL    = ctx.placeOct(anchor, dir,  92 * s,  82 * s * m, 'surge', r + 2);
    const gR    = ctx.placeOct(anchor, dir,  92 * s, -82 * s * m, 'curse', r + 2);
    const fL    = ctx.placeOct(anchor, dir, 184 * s,  68 * s * m, 'anomaly', r + 2);
    const fR    = ctx.placeOct(anchor, dir, 184 * s, -68 * s * m, 'any', r + 2);
    const boss  = ctx.placeBossOct(anchor, dir, 268 * s, 0, r + 4);

    ctx.connect(anchor.id, mid.id,  { lines: [line], mode: 'straight' });
    ctx.connect(anchor.id, gL.id,   { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, gR.id,   { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(mid.id,    fL.id,   { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(mid.id,    fR.id,   { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(gL.id,     fL.id,   { lines: [line], mode: 's_curve', flip: m });
    ctx.connect(gR.id,     fR.id,   { lines: [line], mode: 's_curve', flip: -m });
    ctx.connect(fL.id,     boss.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(fR.id,     boss.id, { lines: [line], mode: 'chamfer', flip: m });

    const lp1 = ctx.addLoop([anchor.id, gL.id, fL.id, mid.id], line, TREASURE_DEFS.sanctuary);
    const lp2 = ctx.addLoop([anchor.id, mid.id, fR.id, gR.id], line);
    return { loops: [lp1, lp2], exits: [], bossNode: boss };
  }
});
