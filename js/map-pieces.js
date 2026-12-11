// === MODULAR SUBWAY x POE MAP REGISTRY & BUILDING-BLOCK PIECES ===
// Plug-and-play architecture: future game updates can call MapPieceRegistry.registerPiece(),
// registerMacro(), registerNodeType(), registerLine(), or registerTreasure()
// without modifying or breaking any existing pieces or sectors.
// Design rules:
//   - Generous straight runway on either side of tight 45°/90° bends
//   - Minimum-displacement threshold prevents tiny unnecessary S-curves
//   - Colored lines reserved for Multi-Loop Districts; White for connectors/offshoots
//   - Red line reserved exclusively for the final approach to the Boss node!

const CURSE_DEFS = [
  { id: 'minus_discard',   name: 'Rusty Discards',   short: '-1 Discard',   desc: '-1 Discard per node.' },
  { id: 'minus_hand',      name: 'Cramped Hand',     short: '-1 Hand',      desc: '-1 Hand Size.' },
  { id: 'minus_placement', name: 'Heavy Fingers',    short: '-1 Place',     desc: '-1 Tile Placement per wave.' },
  { id: 'tax_reroll',      name: 'Shop Tariff',      short: '+$2 Roll',     desc: '+$2 Shop Reroll cost.' }
];

const ANOMALY_DEFS = [
  { id: 'tails_tide',    name: 'Tails Tide',    desc: '75% Tails odds for all coins.' },
  { id: 'heads_rush',    name: 'Heads Rush',    desc: '75% Heads odds for all coins.' },
  { id: 'headwind',      name: 'Headwind',      desc: 'All Coins are forced to land on Heads this node.' },
  { id: 'tailwind',      name: 'Tailwind',      desc: 'All Coins are forced to land on Tails this node.' },
  { id: 'monolith',      name: 'Monolith',      desc: 'Doubles do not split into new arms and grant +0 Multi.' },
  { id: 'short_fuse',    name: 'Short Fuse',    desc: '2 Waves · starts at ×1.75 Base Multi.' },
  { id: 'heavy_gravity', name: 'Heavy Gravity', desc: '1.35× Target · Doubles give +4 Multi.' },
  { id: 'dead_slot',     name: 'Dead Slot',     desc: 'Disables 1 random Coin for the entire node.' },
  { id: 'hammer',        name: 'Hammer',        desc: 'Permanently shatters 1 random tile held in your hand after Go!.' }
];

const TREASURE_DEFS = {
  sanctuary:        { id: 'sanctuary',        rarity: 'common',   icon: '✦', name: 'Sanctuary Decurse', desc: 'Cleanse 1 active Curse (or +$12 if uncursed)!' },
  stamp_vault:      { id: 'stamp_vault',      rarity: 'common',   icon: '★', name: 'Stamp Vault',       desc: '+1 Free Stamp on your Sector Stamp Card + $6 (or +$12 if card is full)!' },
  vault_coin:       { id: 'vault_coin',       rarity: 'common',   icon: '🪙', name: 'Mint Vault',        desc: 'Free Rare Pre-Modified Coin (or +$12 if full)!' },
  forge:            { id: 'forge',            rarity: 'common',   icon: '💿', name: 'Tile Remix',        desc: 'Remix 2 tiles together into something new!' },
  extra_stamp_card: { id: 'extra_stamp_card', rarity: 'uncommon', icon: '🎫', name: 'Bonus Stamp Card',  desc: 'Gain a new Stamp Card! Replaces a filled card, or sits waiting behind an unfinished card (persists across sectors).' },
  anchor_boost:     { id: 'anchor_boost',     rarity: 'rare',     icon: '💎', name: 'Anchor Upgrade',    desc: 'Permanently upgrade your starting center tile by +1/+1 (up to 7-7 Lucky Anchor; +$18 if already maxed)!' }
};

function getTreasureDef(tr) {
  if (!tr) return null;
  return (tr.id && TREASURE_DEFS[tr.id]) ? TREASURE_DEFS[tr.id] : tr;
}

function getTreasureIconHtml(tr, size = 18) {
  const def = getTreasureDef(tr);
  if (!def) return '';
  if (def.id === 'forge') {
    return `<svg class="treasure-svg-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;vertical-align:-0.2em;flex-shrink:0;">` +
      `<circle cx="12" cy="12" r="6.2" fill="#101728" stroke="#ffd400" stroke-width="1.3"/>` +
      `<circle cx="12" cy="12" r="4.1" fill="none" stroke="rgba(255,212,0,0.45)" stroke-width="0.8"/>` +
      `<circle cx="12" cy="12" r="2.3" fill="#ffd400"/>` +
      `<circle cx="12" cy="12" r="0.85" fill="#101728"/>` +
      `<path d="M5.4 6.8 A9.1 9.1 0 0 1 18.8 6.4" fill="none" stroke="#ffd400" stroke-width="1.9" stroke-linecap="round"/>` +
      `<polygon points="20.6,8.2 16.5,7.3 19.3,4.2" fill="#ffd400"/>` +
      `<path d="M18.6 17.2 A9.1 9.1 0 0 1 5.2 17.6" fill="none" stroke="#ffd400" stroke-width="1.9" stroke-linecap="round"/>` +
      `<polygon points="3.4,15.8 7.5,16.7 4.7,19.8" fill="#ffd400"/>` +
      `</svg>`;
  }
  return def.icon || '';
}

// === SUBWAY LINE PALETTE ===
// Colored lines = Multi-Loop Districts; White = non-district connectors & offshoots;
// Red = reserved exclusively for the Boss node approach!
const METRO_LINE_DEFS = {
  white:  { id: 'white',  name: 'Transit Line',   color: '#ffffff', fill: 'rgba(255, 255, 255, 0.06)', glow: 'rgba(255, 255, 255, 0.32)', isDistrictColor: false },
  cyan:   { id: 'cyan',   name: 'Cyan District',  color: '#00eeff', fill: 'rgba(0, 238, 255, 0.13)',   glow: 'rgba(0, 238, 255, 0.44)',   isDistrictColor: true  },
  lime:   { id: 'lime',   name: 'Lime District',  color: '#b8ff1a', fill: 'rgba(184, 255, 26, 0.12)',  glow: 'rgba(184, 255, 26, 0.44)',  isDistrictColor: true  },
  amber:  { id: 'amber',  name: 'Gold District',  color: '#ffd000', fill: 'rgba(255, 208, 0, 0.13)',   glow: 'rgba(255, 208, 0, 0.46)',   isDistrictColor: true  },
  violet: { id: 'violet', name: 'Violet District',color: '#b678ff', fill: 'rgba(182, 120, 255, 0.13)', glow: 'rgba(182, 120, 255, 0.44)', isDistrictColor: true  },
  mint:   { id: 'mint',   name: 'Mint District',  color: '#2dffb3', fill: 'rgba(45, 255, 179, 0.12)',  glow: 'rgba(45, 255, 179, 0.44)',  isDistrictColor: true  },
  red:    { id: 'red',    name: 'Boss Line',      color: '#ff1e42', fill: 'rgba(255, 30, 66, 0.15)',   glow: 'rgba(255, 30, 66, 0.50)',   isDistrictColor: false }
};

const METRO_DISTRICT_LINES = ['cyan', 'lime', 'amber', 'violet', 'mint'];

// === OCTILINEAR COMPASS & MINIMUM-DISPLACEMENT METRO ROUTING ===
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

// Minimum-displacement rule: never generate tiny unnecessary bends or micro S-curves!
// Only bend when both straight runway and lateral displacement are genuinely substantial.
const MIN_BEND_DISPLACEMENT = 34;
const MIN_RUNWAY_LEG = 30;

function computeMetroBends(ax, ay, bx, by, mode = 'chamfer', flip = 1) {
  const dx = bx - ax;
  const dy = by - ay;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  const f = flip < 0 ? -1 : 1;

  if (mode === 'straight') return [];

  // Minimum-displacement guard: if nearly horizontal, vertical, or pure 45°, stay cleanly straight!
  const minAxis = Math.min(adx, ady);
  const diagDiff = Math.abs(adx - ady);

  if (minAxis < MIN_BEND_DISPLACEMENT) {
    // Allow intentional clean U-hug only around wide pockets (never micro-jogs)
    if (mode === 'u_hug') {
      const dist = Math.hypot(dx, dy);
      if (dist >= 115) {
        const ux = dx / dist, uy = dy / dist;
        const px = -uy * f, py = ux * f;
        const out = Math.min(44, dist * 0.28);
        return [
          { x: ax + ux * (dist * 0.24) + px * out, y: ay + uy * (dist * 0.24) + py * out },
          { x: ax + ux * (dist * 0.76) + px * out, y: ay + uy * (dist * 0.76) + py * out }
        ];
      }
    }
    return [];
  }

  // Already very close to a clean 45° diagonal -> keep pure straight diagonal!
  if (diagDiff < MIN_RUNWAY_LEG) {
    return [];
  }

  // 90-degree L-elbow (single crisp corner with generous runway on both sides)
  if (mode === 'elbow_90') {
    return f > 0 ? [{ x: bx, y: ay }] : [{ x: ax, y: by }];
  }

  // Symmetric S-curve: straight runway -> 45° diagonal -> straight runway!
  // Only emit 2-bend S-curve if BOTH straight runways are >= MIN_RUNWAY_LEG!
  if (mode === 's_curve') {
    const straightTotal = diagDiff;
    const halfRun = straightTotal * 0.5;
    if (halfRun >= MIN_RUNWAY_LEG) {
      if (adx > ady) {
        return [
          { x: ax + sx * halfRun, y: ay },
          { x: bx - sx * halfRun, y: by }
        ];
      } else {
        return [
          { x: ax, y: ay + sy * halfRun },
          { x: bx, y: by - sy * halfRun }
        ];
      }
    }
    // Fall through to single crisp 45° chamfer if split runways would be too short!
  }

  // Classic Beck 45° chamfer elbow (generous straight runway + crisp 45° diagonal)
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
      radius: 20,
      legend: false,
      ...def
    });
    return def;
  }

  function registerLine(def) {
    if (!def || !def.id) throw new Error('MapPieceRegistry.registerLine requires { id }');
    METRO_LINE_DEFS[def.id] = def;
    if (def.isDistrictColor && !METRO_DISTRICT_LINES.includes(def.id)) {
      METRO_DISTRICT_LINES.push(def.id);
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
    return METRO_LINE_DEFS[id] || METRO_LINE_DEFS.white;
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

// === DEFAULT NODE TYPES (SLIGHTLY THICKER FOR BORDERLESS ART STYLE) ===
MapPieceRegistry.registerNodeType({
  id: 'origin',   label: 'Origin',   color: '#00eeff', icon: '◎', shape: 'reticle', radius: 24, legend: false
});
MapPieceRegistry.registerNodeType({
  id: 'standard', label: 'Standard', color: '#67d8ff', icon: '●', shape: 'circle',  radius: 20, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'surge',    label: 'Surge',    color: '#b8ff1a', icon: '⚡', shape: 'diamond', radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'anomaly',  label: 'Twist',    color: '#c078ff', icon: '✦', shape: 'hex',     radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'curse',    label: 'Curse',    color: '#ff245b', icon: '☠', shape: 'hazard',  radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'boss',     label: 'Boss',     color: '#ffd400', icon: '♛', shape: 'crown',   radius: 28, legend: true
});

// =========================================================================
// BUILT-IN MODULAR SUBWAY x POE PIECES (GENEROUS RUNWAY SPACING!)
// Every dividing edge between two adjacent loops is STRICTLY STRAIGHT so
// each loop pocket has exactly ONE cleanly centered Loop Vault medallion.
// =========================================================================

// 1. METRO LOOP POCKET (Cost 2 · Sector 1+) — Spacious 3-station subway loop with outer U-hug runway
MapPieceRegistry.registerPiece({
  id: 'metro_loop_pocket',
  name: 'Loop Pocket',
  category: 'cluster',
  minSector: 1,
  nodeCost: 2,
  weight: 1.0,
  tags: ['loop', 'compact'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    const nL = ctx.placeOct(anchor, dir, 122 * s,  74 * s * m, 'any', r + 1);
    const nR = ctx.placeOct(anchor, dir, 122 * s, -74 * s * m, 'any', r + 1);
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

// 2. CHAMFER DIAMOND BAY (Cost 3 · Sector 1+) — Clean PoE-style 4-station diamond with generous runway
MapPieceRegistry.registerPiece({
  id: 'chamfer_diamond',
  name: 'Chamfer Bay',
  category: 'cluster',
  minSector: 1,
  nodeCost: 3,
  weight: 1.25,
  tags: ['loop', 'classic'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    const nL  = ctx.placeOct(anchor, dir, 114 * s,  86 * s * m, 'surge', r + 1);
    const nR  = ctx.placeOct(anchor, dir, 114 * s, -86 * s * m, 'anomaly', r + 1);
    const tip = ctx.placeOct(anchor, dir, 224 * s,   0,         'any', r + 2);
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

// 3. S-CURVE VAULT (Cost 3 · Sector 1+) — Asymmetric shifted subway pocket with bold S-curve bends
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
    const line = opts.line || 'lime';
    const side  = ctx.placeOct(anchor, dir,  54 * s, 118 * s * m, 'standard', r + 1);
    const mid   = ctx.placeOct(anchor, dir, 162 * s, -42 * s * m, 'anomaly', r + 1);
    const crest = ctx.placeOct(anchor, dir, 196 * s,  98 * s * m, 'surge', r + 2);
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

// 4. PARALLEL SPLIT TRUNK (Cost 4 · Sector 1+) — Two lines share a spacious trunk & Capsule Hub, then peel apart!
MapPieceRegistry.registerPiece({
  id: 'parallel_split_fork',
  name: 'Parallel Split',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.45,
  tags: ['parallel', 'loop', 'interchange'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const lineA = opts.line || 'cyan';
    const lineB = opts.coLine || ctx.pickSiblingLine(lineA);
    const hub   = ctx.placeOct(anchor, dir, 126 * s,   0,          'standard', r + 1, { isHub: true });
    const wingA = ctx.placeOct(hub,    dir, 108 * s,  96 * s * m,  'surge', r + 2);
    const wingB = ctx.placeOct(hub,    dir, 108 * s, -96 * s * m,  'anomaly', r + 2);
    const tieA  = ctx.placeOct(anchor, dir,  80 * s, 122 * s * m,  'any', r + 1);

    // Parallel dual-track corridor into Capsule Interchange Hub!
    ctx.connect(anchor.id, hub.id, { lines: [lineA, lineB], mode: 'straight' });
    // Line A peels off into its own spacious loop
    ctx.connect(hub.id,    wingA.id, { lines: [lineA], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, tieA.id,  { lines: [lineA], mode: 'elbow_90', flip: m });
    ctx.connect(tieA.id,   wingA.id, { lines: [lineA], mode: 'chamfer', flip: m });
    // Line B peels cleanly to the opposite flank!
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

// 5. METRO CONCOURSE BOX (Cost 4 · Sector 1+) — Spacious 5-node stepped transit loop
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
    const line = opts.line || 'mint';
    const a1 = ctx.placeOct(anchor, dir,  92 * s,  98 * s * m, 'standard', r + 1);
    const b1 = ctx.placeOct(anchor, dir,  92 * s, -98 * s * m, 'anomaly', r + 1);
    const a2 = ctx.placeOct(anchor, dir, 214 * s,  74 * s * m, 'surge', r + 2);
    const b2 = ctx.placeOct(anchor, dir, 214 * s, -74 * s * m, 'any', r + 2);
    ctx.connect(anchor.id, a1.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, b1.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(a1.id, a2.id, { lines: [line], mode: 'straight' });
    ctx.connect(b1.id, b2.id, { lines: [line], mode: 'straight' });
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

// 6. TWIN BAY DISTRICT (Cost 5 · Sector 1+) — Self-contained 2-Loop District with STRICTLY STRAIGHT center divider!
MapPieceRegistry.registerPiece({
  id: 'twin_bay_district',
  name: 'Twin Loop Bay',
  category: 'cluster',
  minSector: 1,
  nodeCost: 5,
  weight: 1.65,
  tags: ['loop', 'district', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'cyan';
    // Two roomy rectangular/chamfered side-by-side bays sharing a straight spine (1 Vault in each bay!)
    const mid = ctx.placeOct(anchor, dir, 128 * s,    0,         'standard', r + 1, { isHub: true });
    const far = ctx.placeOct(anchor, dir, 252 * s,    0,         'surge', r + 2);
    const u1  = ctx.placeOct(anchor, dir, 128 * s,  112 * s * m, 'anomaly', r + 2);
    const u2  = ctx.placeOct(anchor, dir, 252 * s,  112 * s * m, 'any', r + 3);
    const d1  = ctx.placeOct(anchor, dir, 128 * s, -112 * s * m, 'curse', r + 2);

    // Strictly straight central divider so each bay holds exactly 1 clean Loop Vault!
    ctx.connect(anchor.id, mid.id, { lines: [line], mode: 'straight', autoRoute: false });
    ctx.connect(mid.id,    far.id, { lines: [line], mode: 'straight', autoRoute: false });
    ctx.connect(mid.id,    u1.id,  { lines: [line], mode: 'straight', autoRoute: false });
    // Outer upper bay (4-node square/chamfer)
    ctx.connect(anchor.id, u1.id,  { lines: [line], mode: 'elbow_90', flip: -m });
    ctx.connect(u1.id,     u2.id,  { lines: [line], mode: 'straight' });
    ctx.connect(u2.id,     far.id, { lines: [line], mode: 'straight' });
    // Outer lower bay (spacious 4-node triangle/chamfer)
    ctx.connect(anchor.id, d1.id,  { lines: [line], mode: 'elbow_90', flip: m });
    ctx.connect(d1.id,     far.id, { lines: [line], mode: 'elbow_90', flip: -m });

    const lpUpper = ctx.addLoop([mid.id, u1.id, u2.id, far.id], line);
    const lpLower = ctx.addLoop([anchor.id, mid.id, far.id, d1.id], line);
    return {
      loops: [lpUpper, lpLower],
      exits: [
        { node: far, dir, line, tierBump: 1 },
        { node: u2,  dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: d1,  dir: (dir - 2 * m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 7. PARALLEL S-BYPASS DISTRICT (Cost 5 · Sector 2+) — Dual-track S-corridor splitting two distinct clean loop pockets!
MapPieceRegistry.registerPiece({
  id: 'parallel_s_bypass',
  name: 'Express Bypass',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.5,
  tags: ['parallel', 'loop', 'district', 's_curve'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const lineA = opts.line || 'violet';
    const lineB = opts.coLine || ctx.pickSiblingLine(lineA);
    const mid    = ctx.placeOct(anchor, dir, 134 * s,   0,          'standard', r + 1, { isHub: true });
    const end    = ctx.placeOct(anchor, dir, 260 * s,   0,          'surge', r + 2, { isHub: true });
    const flankA = ctx.placeOct(anchor, dir, 134 * s,  118 * s * m, 'anomaly', r + 2);
    const flankB = ctx.placeOct(anchor, dir, 134 * s, -118 * s * m, 'curse', r + 2);
    const farB   = ctx.placeOct(anchor, dir, 260 * s, -114 * s * m, 'any', r + 3);

    // Straight parallel dual-track spine so upper and lower loops stay cleanly separated!
    ctx.connect(anchor.id, mid.id, { lines: [lineA, lineB], mode: 'straight', autoRoute: false });
    ctx.connect(mid.id,    end.id, { lines: [lineA, lineB], mode: 'straight', autoRoute: false });
    // Upper Line A loop
    ctx.connect(anchor.id, flankA.id, { lines: [lineA], mode: 'elbow_90', flip: -m });
    ctx.connect(flankA.id, end.id,    { lines: [lineA], mode: 'elbow_90', flip: m });
    // Lower Line B loop (clean 4-node rectangle!)
    ctx.connect(mid.id,    flankB.id, { lines: [lineB], mode: 'straight', autoRoute: false });
    ctx.connect(flankB.id, farB.id,   { lines: [lineB], mode: 'straight' });
    ctx.connect(farB.id,   end.id,    { lines: [lineB], mode: 'straight' });

    const lpA = ctx.addLoop([anchor.id, flankA.id, end.id, mid.id], lineA);
    const lpB = ctx.addLoop([mid.id, end.id, farB.id, flankB.id], lineB);
    return {
      loops: [lpA, lpB],
      exits: [
        { node: end,    dir, line: lineA, tierBump: 1 },
        { node: flankA, dir: (dir + 2 * m + 8) % 8, line: lineA, tierBump: 1 },
        { node: farB,   dir: (dir - m + 8) % 8, line: lineB, tierBump: 1 }
      ]
    };
  }
});

// 8. POE METRO WHEEL (Cost 5 · Sector 2+) — Roomy hexagonal PoE notable wheel!
MapPieceRegistry.registerPiece({
  id: 'poe_metro_wheel',
  name: 'Notable Wheel',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.45,
  tags: ['loop', 'wheel', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'violet';
    const n1 = ctx.placeOct(anchor, dir,  88 * s, 108 * s * m, 'standard', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 204 * s, 108 * s * m, 'anomaly', r + 2);
    const n3 = ctx.placeOct(anchor, dir, 276 * s,   0,         'curse', r + 3, { isHub: true });
    const n4 = ctx.placeOct(anchor, dir, 204 * s, -108 * s * m, 'surge', r + 2);
    const n5 = ctx.placeOct(anchor, dir,  88 * s, -108 * s * m, 'any', r + 1);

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

// 9. CLOVER INTERCHANGE (Cost 5 · Sector 2+) — Twin opposite loop petals off a Capsule Hub (zero crowded triangles!)
MapPieceRegistry.registerPiece({
  id: 'clover_interchange',
  name: 'Clover Interchange',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.45,
  tags: ['parallel', 'loop', 'district', 'interchange', 'poe'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const line = opts.line || 'amber';
    const coLine = opts.coLine || 'white';
    const hub = ctx.placeOct(anchor, dir, 122 * s,   0,          'surge', r + 1, { isHub: true });
    const a1  = ctx.placeOct(hub,    dir,  92 * s,  106 * s * m, 'standard', r + 2);
    const a2  = ctx.placeOct(hub,    dir, 206 * s,   58 * s * m, 'anomaly', r + 3);
    const b1  = ctx.placeOct(hub,    dir,  92 * s, -106 * s * m, 'curse', r + 2);
    const b2  = ctx.placeOct(hub,    dir, 206 * s,  -58 * s * m, 'surge', r + 3);

    // Parallel dual trunk into clover hub
    ctx.connect(anchor.id, hub.id, { lines: [line, coLine], mode: 'straight' });
    // Upper petal (strictly clean runway bends, 1 Loop Vault inside!)
    ctx.connect(hub.id, a1.id, { lines: [line], mode: 'elbow_90', flip: -m });
    ctx.connect(a1.id,  a2.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(hub.id, a2.id, { lines: [line], mode: 'straight', autoRoute: false });
    // Lower petal (same District color so this piece naturally seeds a 2-loop District!)
    ctx.connect(hub.id, b1.id, { lines: [line], mode: 'elbow_90', flip: m });
    ctx.connect(b1.id,  b2.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(hub.id, b2.id, { lines: [line], mode: 'straight', autoRoute: false });

    const lpA = ctx.addLoop([hub.id, a1.id, a2.id], line);
    const lpB = ctx.addLoop([hub.id, b1.id, b2.id], line);
    return {
      loops: [lpA, lpB],
      exits: [
        { node: a2, dir: (dir + m + 8) % 8, line, tierBump: 1 },
        { node: b2, dir: (dir - m + 8) % 8, line, tierBump: 1 },
        { node: a1, dir: (dir + 2 * m + 8) % 8, line, tierBump: 1 },
        { node: b1, dir: (dir - 2 * m + 8) % 8, line, tierBump: 1 }
      ]
    };
  }
});

// 10. STEPPED ARCADE (Cost 4 · Sector 2+) — Asymmetric stair-stepped subway loop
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
    const line = opts.line || 'mint';
    const n1 = ctx.placeOct(anchor, dir, 120 * s,   0,         'standard', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 224 * s,  68 * s * m, 'surge', r + 2);
    const n3 = ctx.placeOct(anchor, dir, 168 * s, 162 * s * m, 'anomaly', r + 2);
    const n4 = ctx.placeOct(anchor, dir,  48 * s, 134 * s * m, 'any', r + 1);

    ctx.connect(anchor.id, n1.id, { lines: [line], mode: 'straight' });
    ctx.connect(n1.id,     n2.id, { lines: [line], mode: 'chamfer', flip: -m });
    ctx.connect(n2.id,     n3.id, { lines: [line], mode: 'chamfer', flip: m });
    ctx.connect(n3.id,     n4.id, { lines: [line], mode: 'straight' });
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

// 11 & 12. WHITE OFFSHOOT / BUDGET CAP PIECES (Cost 1 & Cost 2) — Clean non-district spurs!
MapPieceRegistry.registerPiece({
  id: 'station_spur',
  name: 'Local Offshoot',
  category: 'cap',
  minSector: 1,
  nodeCost: 1,
  weight: 1.0,
  tags: ['cap', 'offshoot'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const n = ctx.placeOct(anchor, dir, 122 * s, 44 * s * m, 'any', r + 1);
    ctx.connect(anchor.id, n.id, { lines: ['white'], mode: 'chamfer', flip: m });
    return { loops: [], exits: [{ node: n, dir, line: opts.line || 'white', tierBump: 1 }] };
  }
});

MapPieceRegistry.registerPiece({
  id: 'elbow_duo',
  name: 'Branch Offshoot',
  category: 'cap',
  minSector: 1,
  nodeCost: 2,
  weight: 1.0,
  tags: ['cap', 'offshoot'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const n1 = ctx.placeOct(anchor, dir, 118 * s,  48 * s * m, 'any', r + 1);
    const n2 = ctx.placeOct(anchor, dir, 212 * s, -44 * s * m, 'surge', r + 2);
    ctx.connect(anchor.id, n1.id, { lines: ['white'], mode: 'chamfer', flip: m });
    ctx.connect(n1.id,     n2.id, { lines: ['white'], mode: 'chamfer', flip: -m });
    return { loops: [], exits: [{ node: n2, dir, line: opts.line || 'white', tierBump: 1 }] };
  }
});

// =========================================================================
// BOSS TERMINUS MODULES (category: 'boss')
// Final edge(s) entering the Boss node are ALWAYS reserved RED ('red')!
// Approach tracks are neutral WHITE (or a distinct District if 2-loop),
// so the Boss stands apart cleanly at the end of its own Red Line!
// =========================================================================

// 13. BOSS GRAND TERMINAL (Cost 4 · Sector 1+) — Clean approach chamber + dedicated RED Boss Line
MapPieceRegistry.registerPiece({
  id: 'boss_grand_terminal',
  name: 'Grand Terminal',
  category: 'boss',
  minSector: 1,
  nodeCost: 4,
  weight: 1.25,
  tags: ['boss'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const laneA = ctx.placeOct(anchor, dir, 118 * s,  88 * s * m, 'curse', r + 1);
    const laneB = ctx.placeOct(anchor, dir, 118 * s, -88 * s * m, 'surge', r + 1);
    const gate  = ctx.placeOct(anchor, dir, 232 * s,   0,         'anomaly', r + 2, { isHub: true });
    const boss  = ctx.placeBossOct(gate, dir, 134 * s, 0, r + 3);

    ctx.connect(anchor.id, laneA.id, { lines: ['white'], mode: 'chamfer', flip: m });
    ctx.connect(anchor.id, laneB.id, { lines: ['white'], mode: 'chamfer', flip: -m });
    ctx.connect(laneA.id,  gate.id,  { lines: ['white'], mode: 'chamfer', flip: -m });
    ctx.connect(laneB.id,  gate.id,  { lines: ['white'], mode: 'chamfer', flip: m });
    // Dedicated RED line exclusively to Boss!
    ctx.connect(gate.id,   boss.id,  { lines: ['red'], mode: 'straight', autoRoute: false });

    const lp = ctx.addLoop([anchor.id, laneA.id, gate.id, laneB.id], 'white', TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], bossNode: boss };
  }
});

// 14. BOSS SPLIT CONCOURSE (Cost 5 · Sector 1+) — Sanctuary approach + dedicated RED Boss Line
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
    const step1 = ctx.placeOct(anchor, dir, 122 * s,   0,          'anomaly', r + 1, { isHub: true });
    const step2 = ctx.placeOct(anchor, dir, 244 * s,   0,          'surge', r + 2);
    const sideA = ctx.placeOct(anchor, dir, 122 * s, 112 * s * m,  'standard', r + 2);
    const sideB = ctx.placeOct(anchor, dir, 244 * s, 112 * s * m,  'curse', r + 2);
    const boss  = ctx.placeBossOct(step2, dir, 136 * s, 0, r + 3);

    ctx.connect(anchor.id, step1.id, { lines: ['white'], mode: 'straight' });
    ctx.connect(step1.id,  step2.id, { lines: ['white'], mode: 'straight' });
    ctx.connect(step1.id,  sideA.id, { lines: ['white'], mode: 'straight' });
    ctx.connect(sideA.id,  sideB.id, { lines: ['white'], mode: 'straight' });
    ctx.connect(sideB.id,  step2.id, { lines: ['white'], mode: 'straight' });
    // Dedicated RED line exclusively to Boss!
    ctx.connect(step2.id,  boss.id,  { lines: ['red'], mode: 'straight', autoRoute: false });

    const lp = ctx.addLoop([step1.id, sideA.id, sideB.id, step2.id], 'white', TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], bossNode: boss };
  }
});

// 15. BOSS CROWN CONCOURSE (Cost 6 · Sector 2+) — Twin-bay approach + dedicated RED Boss Line!
MapPieceRegistry.registerPiece({
  id: 'boss_crown_loop',
  name: 'Crown Concourse',
  category: 'boss',
  minSector: 2,
  nodeCost: 6,
  weight: 1.35,
  tags: ['boss', 'district'],
  build(ctx, anchor, dir, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 3;
    const approachLine = opts.line && opts.line !== 'red' ? opts.line : 'amber';
    const mid   = ctx.placeOct(anchor, dir, 126 * s,    0,         'standard', r + 1, { isHub: true });
    const gL    = ctx.placeOct(anchor, dir, 126 * s,  108 * s * m, 'surge', r + 2);
    const gR    = ctx.placeOct(anchor, dir, 126 * s, -108 * s * m, 'curse', r + 2);
    const fL    = ctx.placeOct(anchor, dir, 246 * s,   92 * s * m, 'anomaly', r + 2);
    const fR    = ctx.placeOct(anchor, dir, 246 * s,  -92 * s * m, 'any', r + 2);
    const boss  = ctx.placeBossOct(anchor, dir, 360 * s, 0, r + 4);

    // Strictly straight center spine separating the two bays cleanly
    ctx.connect(anchor.id, mid.id,  { lines: [approachLine], mode: 'straight', autoRoute: false });
    ctx.connect(anchor.id, gL.id,   { lines: [approachLine], mode: 'elbow_90', flip: -m });
    ctx.connect(anchor.id, gR.id,   { lines: [approachLine], mode: 'elbow_90', flip: m });
    ctx.connect(mid.id,    fL.id,   { lines: [approachLine], mode: 'chamfer', flip: m });
    ctx.connect(mid.id,    fR.id,   { lines: [approachLine], mode: 'chamfer', flip: -m });
    ctx.connect(gL.id,     fL.id,   { lines: [approachLine], mode: 'straight' });
    ctx.connect(gR.id,     fR.id,   { lines: [approachLine], mode: 'straight' });
    // Dedicated RED lines exclusively entering the Boss!
    ctx.connect(fL.id,     boss.id, { lines: ['red'], mode: 'chamfer', flip: -m });
    ctx.connect(fR.id,     boss.id, { lines: ['red'], mode: 'chamfer', flip: m });

    const lp1 = ctx.addLoop([anchor.id, gL.id, fL.id, mid.id], approachLine, TREASURE_DEFS.sanctuary);
    const lp2 = ctx.addLoop([anchor.id, mid.id, fR.id, gR.id], approachLine);
    return { loops: [lp1, lp2], exits: [], bossNode: boss };
  }
});
