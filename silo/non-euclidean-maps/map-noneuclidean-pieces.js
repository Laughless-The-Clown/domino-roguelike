// === MODULAR NON-EUCLIDEAN MAP REGISTRY & BUILDING-BLOCK PIECES ===
// Plug-and-play architecture: future game updates can call MapPieceRegistry.registerPiece(),
// registerMacro(), registerNodeType(), registerEdgeStyle(), or registerTreasure()
// without modifying or breaking any existing pieces or sectors.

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

const FOLD_PALETTE = [
  { glyph: '⟐ I',   color: '#00f5ff', glow: 'rgba(0, 245, 255, 0.55)' },
  { glyph: '⟐ II',  color: '#ff3ce0', glow: 'rgba(255, 60, 224, 0.55)' },
  { glyph: '⟐ III', color: '#ffe24a', glow: 'rgba(255, 226, 74, 0.55)' },
  { glyph: '⟐ IV',  color: '#a6ff00', glow: 'rgba(166, 255, 0, 0.55)' },
  { glyph: '⟐ V',   color: '#ff8a1f', glow: 'rgba(255, 138, 31, 0.55)' },
  { glyph: '⟐ VI',  color: '#b87aff', glow: 'rgba(184, 122, 255, 0.55)' },
  { glyph: '⟐ VII', color: '#3dffb2', glow: 'rgba(61, 255, 178, 0.55)' },
  { glyph: '⟐ VIII',color: '#ff5277', glow: 'rgba(255, 82, 119, 0.55)' }
];

// === EXTENSIBLE MAP PIECE REGISTRY ===
const MapPieceRegistry = (() => {
  const pieces = new Map();
  const macros = new Map();
  const nodeTypes = new Map();
  const edgeStyles = new Map();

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
      subtitle: 'Non-Euclidean Transit Web',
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
      radius: 21,
      legend: false,
      ...def
    });
    return def;
  }

  function registerEdgeStyle(def) {
    if (!def || !def.id) throw new Error('MapPieceRegistry.registerEdgeStyle requires { id }');
    edgeStyles.set(def.id, {
      width: 3.2,
      dash: null,
      curved: false,
      isFold: false,
      ...def
    });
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

  function getEdgeStyle(id) {
    return edgeStyles.get(id) || edgeStyles.get('normal');
  }

  function getPiece(id) {
    return pieces.get(id) || null;
  }

  return {
    registerPiece,
    registerMacro,
    registerNodeType,
    registerEdgeStyle,
    registerTreasure,
    getPieces,
    getPiece,
    getMacros,
    getNodeType,
    getAllNodeTypes,
    getEdgeStyle
  };
})();
if (typeof globalThis !== 'undefined') globalThis.MapPieceRegistry = MapPieceRegistry;

// === DEFAULT NODE TYPES (EXTENSIBLE FOR FUTURE SHOPS, SHRINES, EVENTS, ETC.) ===
MapPieceRegistry.registerNodeType({
  id: 'origin', label: 'Origin', color: '#00e5ff', icon: '◎', shape: 'reticle', radius: 24, legend: false
});
MapPieceRegistry.registerNodeType({
  id: 'standard', label: 'Standard', color: '#67d8ff', icon: '●', shape: 'circle', radius: 20, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'surge', label: 'Surge', color: '#b8ff1a', icon: '⚡', shape: 'diamond', radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'anomaly', label: 'Twist', color: '#c078ff', icon: '✦', shape: 'hex', radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'curse', label: 'Curse', color: '#ff245b', icon: '☠', shape: 'hazard', radius: 21, legend: true
});
MapPieceRegistry.registerNodeType({
  id: 'boss', label: 'Boss', color: '#ffd400', icon: '♛', shape: 'crown', radius: 28, legend: true
});

// === DEFAULT EDGE STYLES ===
MapPieceRegistry.registerEdgeStyle({ id: 'normal',   width: 3.2, curved: false, isFold: false });
MapPieceRegistry.registerEdgeStyle({ id: 'arc',      width: 3.2, curved: true,  isFold: false });
MapPieceRegistry.registerEdgeStyle({ id: 'overpass', width: 3.4, curved: false, isFold: false });
MapPieceRegistry.registerEdgeStyle({ id: 'fold',     width: 2.8, curved: true,  isFold: true  });

// =========================================================================
// BUILT-IN MODULAR MAP PIECES (18 ORIGINAL COMPOSABLE PIECES)
// Every piece receives (ctx, anchor, angle, opts):
//   ctx.placeRel(anchor, angle, fwd, perp, kindHint, ring, extra)
//   ctx.addNodeAt(x, y, kindHint, ring, extra)
//   ctx.connect(aId, bId, { style, curve })
//   ctx.addLoop(nodeIds, treasureOverride, labelHint)
//   ctx.addDistrict(loopIds, name)
//   opts.mirror -> +1 or -1 lateral flip for natural asymmetry
//   opts.scale  -> spacing multiplier (default 1.0)
//   opts.ring   -> current topological ring depth
// Must return: { exits: [{ node, angle, tierBump }], loops: [...], foldSockets: [...] }
// =========================================================================

// 1. TRIANGLE POCKET (Cost 2 · Sector 1+) — Crisp 3-node loop vault
MapPieceRegistry.registerPiece({
  id: 'triangle_pocket',
  name: 'Delta Vault',
  category: 'cluster',
  minSector: 1,
  nodeCost: 2,
  weight: 1.0,
  tags: ['loop', 'compact'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const nL = ctx.placeRel(anchor, angle, 108 * s,  66 * s * m, 'any', r + 1);
    const nR = ctx.placeRel(anchor, angle, 108 * s, -66 * s * m, 'any', r + 1);
    ctx.connect(anchor.id, nL.id);
    ctx.connect(anchor.id, nR.id);
    ctx.connect(nL.id, nR.id, { style: 'arc', curve: 0.22 * m });
    const lp = ctx.addLoop([anchor.id, nL.id, nR.id]);
    return {
      loops: [lp],
      exits: [
        { node: nL, angle: angle + 0.42 * m, tierBump: 1 },
        { node: nR, angle: angle - 0.42 * m, tierBump: 1 }
      ],
      foldSockets: [nL, nR]
    };
  }
});

// 2. DIAMOND PRISM (Cost 3 · Sector 1+) — Clean 4-node diamond chamber
MapPieceRegistry.registerPiece({
  id: 'diamond_prism',
  name: 'Prism Chamber',
  category: 'cluster',
  minSector: 1,
  nodeCost: 3,
  weight: 1.15,
  tags: ['loop', 'classic'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const nL = ctx.placeRel(anchor, angle, 102 * s,  74 * s * m, 'surge', r + 1);
    const nR = ctx.placeRel(anchor, angle, 102 * s, -74 * s * m, 'anomaly', r + 1);
    const tip = ctx.placeRel(anchor, angle, 202 * s, 0, 'any', r + 2);
    ctx.connect(anchor.id, nL.id);
    ctx.connect(anchor.id, nR.id);
    ctx.connect(nL.id, tip.id);
    ctx.connect(nR.id, tip.id);
    const lp = ctx.addLoop([anchor.id, nL.id, nR.id, tip.id]);
    return {
      loops: [lp],
      exits: [
        { node: tip, angle, tierBump: 1 },
        { node: nL, angle: angle + 1.05 * m, tierBump: 1 }
      ],
      foldSockets: [tip]
    };
  }
});

// 3. CRESCENT VAULT (Cost 4 · Sector 1+) — Sweeping hyperbolic crescent with chord bridge
MapPieceRegistry.registerPiece({
  id: 'crescent_vault',
  name: 'Crescent Arc',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.2,
  tags: ['loop', 'curved', 'non_euclidean'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const mid = ctx.placeRel(anchor, angle, 98 * s, 18 * s * m, 'standard', r + 1);
    const hornA = ctx.placeRel(mid, angle, 74 * s,  88 * s * m, 'anomaly', r + 2);
    const hornB = ctx.placeRel(mid, angle, 92 * s, -78 * s * m, 'surge', r + 2);
    const crest = ctx.placeRel(mid, angle, 168 * s, 14 * s * m, 'any', r + 3);
    ctx.connect(anchor.id, mid.id, { style: 'arc', curve: 0.16 * m });
    ctx.connect(mid.id, hornA.id, { style: 'arc', curve: -0.22 * m });
    ctx.connect(mid.id, hornB.id, { style: 'arc', curve: 0.24 * m });
    ctx.connect(hornA.id, crest.id, { style: 'arc', curve: -0.2 * m });
    ctx.connect(hornB.id, crest.id, { style: 'arc', curve: 0.28 * m });
    const lp = ctx.addLoop([mid.id, hornA.id, crest.id, hornB.id]);
    return {
      loops: [lp],
      exits: [
        { node: crest, angle: angle + 0.12 * m, tierBump: 1 },
        { node: hornA, angle: angle + 1.1 * m, tierBump: 1 },
        { node: hornB, angle: angle - 1.05 * m, tierBump: 1 }
      ],
      foldSockets: [hornA, crest]
    };
  }
});

// 4. BRAIDED RIBBON (Cost 4 · Sector 1+) — Möbius X-Crossover! Two tracks cross over/under!
MapPieceRegistry.registerPiece({
  id: 'braided_ribbon',
  name: 'Mobius Braid',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.35,
  tags: ['loop', 'non_euclidean', 'overpass'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const nearL = ctx.placeRel(anchor, angle, 92 * s,  70 * s * m, 'standard', r + 1);
    const nearR = ctx.placeRel(anchor, angle, 92 * s, -70 * s * m, 'anomaly', r + 1);
    const farL  = ctx.placeRel(anchor, angle, 206 * s,  66 * s * m, 'surge', r + 2);
    const farR  = ctx.placeRel(anchor, angle, 206 * s, -66 * s * m, 'curse', r + 2);
    ctx.connect(anchor.id, nearL.id);
    ctx.connect(anchor.id, nearR.id);
    // Intentional non-planar X-crossing (overpass/underpass!)
    ctx.connect(nearL.id, farR.id, { style: 'overpass' });
    ctx.connect(nearR.id, farL.id, { style: 'overpass' });
    ctx.connect(farL.id, farR.id, { style: 'arc', curve: 0.26 * m });
    const lp = ctx.addLoop([anchor.id, nearL.id, farR.id, farL.id, nearR.id]);
    return {
      loops: [lp],
      exits: [
        { node: farL, angle: angle + 0.35 * m, tierBump: 1 },
        { node: farR, angle: angle - 0.35 * m, tierBump: 1 }
      ],
      foldSockets: [farL, farR]
    };
  }
});

// 5. PENTAGON WHEEL (Cost 4 · Sector 1+) — 5-node celestial polygon ring
MapPieceRegistry.registerPiece({
  id: 'pentagon_wheel',
  name: 'Pentagon Ring',
  category: 'cluster',
  minSector: 1,
  nodeCost: 4,
  weight: 1.15,
  tags: ['loop', 'ring'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const nL1 = ctx.placeRel(anchor, angle,  86 * s,  82 * s * m, 'standard', r + 1);
    const nR1 = ctx.placeRel(anchor, angle,  86 * s, -82 * s * m, 'anomaly', r + 1);
    const nL2 = ctx.placeRel(anchor, angle, 188 * s,  56 * s * m, 'surge', r + 2);
    const nR2 = ctx.placeRel(anchor, angle, 188 * s, -56 * s * m, 'any', r + 2);
    ctx.connect(anchor.id, nL1.id, { style: 'arc', curve: -0.14 * m });
    ctx.connect(anchor.id, nR1.id, { style: 'arc', curve: 0.14 * m });
    ctx.connect(nL1.id, nL2.id, { style: 'arc', curve: -0.14 * m });
    ctx.connect(nR1.id, nR2.id, { style: 'arc', curve: 0.14 * m });
    ctx.connect(nL2.id, nR2.id, { style: 'arc', curve: -0.18 * m });
    const lp = ctx.addLoop([anchor.id, nL1.id, nL2.id, nR2.id, nR1.id]);
    return {
      loops: [lp],
      exits: [
        { node: nL2, angle: angle + 0.38 * m, tierBump: 1 },
        { node: nR2, angle: angle - 0.38 * m, tierBump: 1 }
      ],
      foldSockets: [nL2, nR2]
    };
  }
});

// 6. PENROSE TRIAD (Cost 5 · Sector 2+) — Impossible Penrose Triangle silhouette!
MapPieceRegistry.registerPiece({
  id: 'penrose_triad',
  name: 'Penrose Triad',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.4,
  tags: ['loop', 'non_euclidean', 'overpass', 'escher'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    // Inner triangle + shifted outer stepped bars forming an impossible prism illusion
    const c1  = ctx.placeRel(anchor, angle, 118 * s,  82 * s * m, 'anomaly', r + 1);
    const c2  = ctx.placeRel(anchor, angle, 118 * s, -82 * s * m, 'surge', r + 1);
    const top = ctx.placeRel(anchor, angle, 224 * s,   0,         'curse', r + 2, { isHub: true });
    const s1  = ctx.placeRel(anchor, angle, 178 * s,  98 * s * m, 'standard', r + 2);
    const s2  = ctx.placeRel(anchor, angle, 178 * s, -98 * s * m, 'any', r + 2);

    ctx.connect(anchor.id, c1.id);
    ctx.connect(anchor.id, c2.id);
    ctx.connect(c1.id, top.id);
    ctx.connect(c2.id, top.id);
    // Shifted Penrose outer illusion bars that cross the inner struts!
    ctx.connect(c1.id, s1.id);
    ctx.connect(s1.id, c2.id, { style: 'overpass' });
    ctx.connect(c2.id, s2.id);
    ctx.connect(s2.id, top.id);

    const lp = ctx.addLoop([anchor.id, c1.id, top.id, c2.id]);
    return {
      loops: [lp],
      exits: [
        { node: top, angle, tierBump: 1 },
        { node: s1, angle: angle + 0.72 * m, tierBump: 1 },
        { node: s2, angle: angle - 0.72 * m, tierBump: 1 }
      ],
      foldSockets: [s1, s2, top]
    };
  }
});

// 7. HOURGLASS PARADOX (Cost 5 · Sector 2+) — Twin inverted loops + cross-waist overpass!
MapPieceRegistry.registerPiece({
  id: 'hourglass_paradox',
  name: 'Hourglass Paradox',
  category: 'cluster',
  minSector: 2,
  nodeCost: 5,
  weight: 1.35,
  tags: ['loop', 'district', 'non_euclidean', 'overpass'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const aL = ctx.placeRel(anchor, angle,  88 * s,  68 * s * m, 'standard', r + 1);
    const aR = ctx.placeRel(anchor, angle,  88 * s, -68 * s * m, 'anomaly', r + 1);
    const waist = ctx.placeRel(anchor, angle, 172 * s, 0, 'any', r + 2, { isHub: true });
    const bL = ctx.placeRel(anchor, angle, 266 * s,  76 * s * m, 'surge', r + 3);
    const bR = ctx.placeRel(anchor, angle, 266 * s, -76 * s * m, 'curse', r + 3);

    ctx.connect(anchor.id, aL.id);
    ctx.connect(anchor.id, aR.id);
    ctx.connect(aL.id, waist.id);
    ctx.connect(aR.id, waist.id);
    ctx.connect(waist.id, bL.id);
    ctx.connect(waist.id, bR.id);
    ctx.connect(bL.id, bR.id, { style: 'arc', curve: 0.22 * m });
    // Paradox overpass leap straight from inner flank across the waist to opposite outer flank!
    ctx.connect(aL.id, bR.id, { style: 'overpass' });

    const lp1 = ctx.addLoop([anchor.id, aL.id, waist.id, aR.id]);
    const lp2 = ctx.addLoop([waist.id, bL.id, bR.id]);
    ctx.addDistrict([lp1.id, lp2.id], 'Hourglass Paradox District');
    return {
      loops: [lp1, lp2],
      exits: [
        { node: bL, angle: angle + 0.36 * m, tierBump: 1 },
        { node: bR, angle: angle - 0.36 * m, tierBump: 1 }
      ],
      foldSockets: [bL, bR]
    };
  }
});

// 8. CLOCKWORK GEAR WHEEL (Cost 6 · Sector 2+) — High-level skill-tree orbital cluster wheel!
MapPieceRegistry.registerPiece({
  id: 'clockwork_gear',
  name: 'Astrolabe Wheel',
  category: 'cluster',
  minSector: 2,
  nodeCost: 6,
  weight: 1.5,
  tags: ['loop', 'wheel', 'skill_tree'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    // Circular wheel of 6 total nodes (anchor + 5 rim nodes) + 1 central keystone hub!
    const wheelR = 114 * s;
    const cx = anchor.x + Math.cos(angle) * wheelR;
    const cy = anchor.y + Math.sin(angle) * wheelR;
    const hub = ctx.addNodeAt(cx, cy, 'surge', r + 2, { isHub: true });
    const rim = [anchor];
    const startAng = angle + Math.PI; // Anchor sits at the back edge of the wheel
    for (let i = 1; i < 6; i++) {
      const a = startAng + (i * Math.PI * 2) / 6 * m;
      const rx = cx + Math.cos(a) * wheelR;
      const ry = cy + Math.sin(a) * wheelR;
      const hint = i === 3 ? 'curse' : (i % 2 === 0 ? 'anomaly' : 'standard');
      rim.push(ctx.addNodeAt(rx, ry, hint, r + (i === 3 ? 3 : 2)));
    }
    // Curved orbital wheel rim
    for (let i = 0; i < 6; i++) {
      ctx.connect(rim[i].id, rim[(i + 1) % 6].id, { style: 'arc', curve: 0.16 * m });
    }
    // Asymmetric clockwork spokes into the central hub (not every spoke, creating tactical routing!)
    ctx.connect(rim[0].id, hub.id);
    ctx.connect(rim[2].id, hub.id);
    ctx.connect(rim[4].id, hub.id);

    const lpA = ctx.addLoop([rim[0].id, rim[1].id, rim[2].id, hub.id]);
    const lpB = ctx.addLoop([rim[2].id, rim[3].id, rim[4].id, hub.id]);
    ctx.addDistrict([lpA.id, lpB.id], 'Clockwork Wheel District');

    return {
      loops: [lpA, lpB],
      exits: [
        { node: rim[3], angle, tierBump: 1 },
        { node: rim[2], angle: angle + 0.95 * m, tierBump: 1 },
        { node: rim[4], angle: angle - 0.95 * m, tierBump: 1 }
      ],
      foldSockets: [hub, rim[3]]
    };
  }
});

// 9. TESSERACT FRAME (Cost 6 · Sector 3+) — 4D Hypercube shadow projected onto 2D!
MapPieceRegistry.registerPiece({
  id: 'tesseract_frame',
  name: 'Tesseract Frame',
  category: 'cluster',
  minSector: 3,
  nodeCost: 6,
  weight: 1.45,
  tags: ['loop', 'district', 'non_euclidean', 'overpass', 'hypercube'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    // Outer square frame (anchor = near corner) + suspended rotated inner core!
    const outL = ctx.placeRel(anchor, angle, 128 * s,  118 * s * m, 'standard', r + 1);
    const outR = ctx.placeRel(anchor, angle, 128 * s, -118 * s * m, 'anomaly', r + 1);
    const outF = ctx.placeRel(anchor, angle, 256 * s,    0,         'surge', r + 3, { isHub: true });
    // Inner tilted cube vertices suspended inside the outer frame
    const inN  = ctx.placeRel(anchor, angle,  92 * s,   26 * s * m, 'any', r + 2);
    const inS  = ctx.placeRel(anchor, angle, 166 * s,  -26 * s * m, 'curse', r + 2);
    const inE  = ctx.placeRel(anchor, angle, 152 * s,   58 * s * m, 'anomaly', r + 2);

    // Outer frame
    ctx.connect(anchor.id, outL.id);
    ctx.connect(anchor.id, outR.id);
    ctx.connect(outL.id, outF.id);
    ctx.connect(outR.id, outF.id);
    // Inner core loop
    ctx.connect(inN.id, inE.id);
    ctx.connect(inE.id, inS.id);
    ctx.connect(inS.id, inN.id);
    // 4D Projection struts (some cross non-planarly!)
    ctx.connect(anchor.id, inN.id);
    ctx.connect(outR.id, inS.id);
    ctx.connect(outL.id, inS.id, { style: 'overpass' });
    ctx.connect(inE.id, outF.id, { style: 'overpass' });

    const lpInner = ctx.addLoop([inN.id, inE.id, inS.id]);
    const lpOuter = ctx.addLoop([anchor.id, outL.id, outF.id, outR.id]);
    ctx.addDistrict([lpInner.id, lpOuter.id], 'Tesseract Projection District');
    return {
      loops: [lpInner, lpOuter],
      exits: [
        { node: outF, angle, tierBump: 1 },
        { node: outL, angle: angle + 1.15 * m, tierBump: 1 },
        { node: outR, angle: angle - 1.15 * m, tierBump: 1 }
      ],
      foldSockets: [inE, outF]
    };
  }
});

// 10. ESCHER STAIRCASE (Cost 6 · Sector 3+) — Ascending zig-zag that impossibly loops back!
MapPieceRegistry.registerPiece({
  id: 'escher_staircase',
  name: 'Penrose Stairs',
  category: 'cluster',
  minSector: 3,
  nodeCost: 6,
  weight: 1.4,
  tags: ['loop', 'non_euclidean', 'overpass', 'escher'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const p1 = ctx.placeRel(anchor, angle,  78 * s,  82 * s * m, 'standard', r + 1);
    const p2 = ctx.placeRel(anchor, angle, 162 * s,  94 * s * m, 'anomaly', r + 2);
    const p3 = ctx.placeRel(anchor, angle, 232 * s,  28 * s * m, 'surge', r + 3);
    const p4 = ctx.placeRel(anchor, angle, 198 * s, -68 * s * m, 'curse', r + 3);
    const p5 = ctx.placeRel(anchor, angle, 114 * s, -88 * s * m, 'any', r + 2);
    const p6 = ctx.placeRel(anchor, angle, 138 * s,   4 * s * m, 'surge', r + 2);

    // Outer continuous staircase ring
    ctx.connect(anchor.id, p1.id);
    ctx.connect(p1.id, p2.id);
    ctx.connect(p2.id, p3.id);
    ctx.connect(p3.id, p4.id);
    ctx.connect(p4.id, p5.id);
    ctx.connect(p5.id, anchor.id, { style: 'arc', curve: -0.24 * m });
    // Impossible central overpass landing stepping across the stairwell!
    ctx.connect(p1.id, p6.id, { style: 'overpass' });
    ctx.connect(p6.id, p4.id, { style: 'overpass' });
    ctx.connect(p2.id, p5.id, { style: 'overpass' });

    const lp1 = ctx.addLoop([anchor.id, p1.id, p6.id, p4.id, p5.id]);
    const lp2 = ctx.addLoop([p1.id, p2.id, p3.id, p4.id, p6.id]);
    ctx.addDistrict([lp1.id, lp2.id], 'Infinite Stairwell District');
    return {
      loops: [lp1, lp2],
      exits: [
        { node: p3, angle: angle + 0.14 * m, tierBump: 1 },
        { node: p2, angle: angle + 0.85 * m, tierBump: 1 },
        { node: p4, angle: angle - 0.85 * m, tierBump: 1 }
      ],
      foldSockets: [p6, p3]
    };
  }
});

// 11. DOUBLE-HELIX SPINE (Cost 6 · Sector 3+) — Twin twisted crossing sine strands!
MapPieceRegistry.registerPiece({
  id: 'helix_spine',
  name: 'Helix Conduit',
  category: 'cluster',
  minSector: 3,
  nodeCost: 6,
  weight: 1.35,
  tags: ['loop', 'district', 'non_euclidean', 'overpass'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const a1 = ctx.placeRel(anchor, angle,  88 * s,  66 * s * m, 'standard', r + 1);
    const b1 = ctx.placeRel(anchor, angle,  88 * s, -66 * s * m, 'anomaly', r + 1);
    const a2 = ctx.placeRel(anchor, angle, 184 * s,  68 * s * m, 'surge', r + 2);
    const b2 = ctx.placeRel(anchor, angle, 184 * s, -68 * s * m, 'any', r + 2);
    const a3 = ctx.placeRel(anchor, angle, 276 * s,  56 * s * m, 'curse', r + 3);
    const b3 = ctx.placeRel(anchor, angle, 276 * s, -56 * s * m, 'anomaly', r + 3);

    ctx.connect(anchor.id, a1.id);
    ctx.connect(anchor.id, b1.id);
    // Double X-helix crossovers!
    ctx.connect(a1.id, b2.id, { style: 'overpass' });
    ctx.connect(b1.id, a2.id, { style: 'overpass' });
    ctx.connect(a2.id, b3.id, { style: 'overpass' });
    ctx.connect(b2.id, a3.id, { style: 'overpass' });
    ctx.connect(a1.id, a2.id, { style: 'arc', curve: -0.2 * m });
    ctx.connect(b2.id, b3.id, { style: 'arc', curve: 0.2 * m });
    ctx.connect(a3.id, b3.id);

    const lp1 = ctx.addLoop([anchor.id, a1.id, a2.id, b1.id]);
    const lp2 = ctx.addLoop([a2.id, b3.id, a3.id, b2.id]);
    ctx.addDistrict([lp1.id, lp2.id], 'Helix Braiding District');
    return {
      loops: [lp1, lp2],
      exits: [
        { node: a3, angle: angle + 0.25 * m, tierBump: 1 },
        { node: b3, angle: angle - 0.25 * m, tierBump: 1 }
      ],
      foldSockets: [a3, b3]
    };
  }
});

// 12. MIRROR ECHO SHARD (Cost 6 · Sector 4+) — Phase-shifted doppelgänger wings!
MapPieceRegistry.registerPiece({
  id: 'mirror_echo',
  name: 'Doppelganger Fork',
  category: 'cluster',
  minSector: 4,
  nodeCost: 6,
  weight: 1.35,
  tags: ['loop', 'district', 'non_euclidean', 'overpass'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 1;
    const gL = ctx.placeRel(anchor, angle, 98 * s,  78 * s * m, 'standard', r + 1);
    const gR = ctx.placeRel(anchor, angle, 98 * s, -78 * s * m, 'anomaly', r + 1);
    const l1 = ctx.placeRel(gL, angle + 0.45 * m, 98 * s,  48 * s * m, 'surge', r + 2);
    const l2 = ctx.placeRel(gL, angle + 0.45 * m, 98 * s, -48 * s * m, 'any', r + 2);
    const r1 = ctx.placeRel(gR, angle - 0.45 * m, 98 * s, -48 * s * m, 'curse', r + 2);
    const r2 = ctx.placeRel(gR, angle - 0.45 * m, 98 * s,  48 * s * m, 'surge', r + 2);

    ctx.connect(anchor.id, gL.id);
    ctx.connect(anchor.id, gR.id);
    ctx.connect(gL.id, l1.id); ctx.connect(gL.id, l2.id); ctx.connect(l1.id, l2.id);
    ctx.connect(gR.id, r1.id); ctx.connect(gR.id, r2.id); ctx.connect(r1.id, r2.id);
    // Phase-inverted cross-bridge connecting inner mirror tips!
    ctx.connect(l2.id, r2.id, { style: 'overpass' });

    const lpL = ctx.addLoop([gL.id, l1.id, l2.id]);
    const lpR = ctx.addLoop([gR.id, r1.id, r2.id]);
    ctx.addDistrict([lpL.id, lpR.id], 'Doppelganger Echo District');
    return {
      loops: [lpL, lpR],
      exits: [
        { node: l1, angle: angle + 0.65 * m, tierBump: 1 },
        { node: r1, angle: angle - 0.65 * m, tierBump: 1 }
      ],
      foldSockets: [l1, r1]
    };
  }
});

// 13. FLOATING VOID ISLAND: CRYSTAL DIAMOND (Cost 4 · Sector 2+ · Satellite!)
// Completely detached from physical roads — ONLY reachable via Spatial Fold!
MapPieceRegistry.registerPiece({
  id: 'void_island_star',
  name: 'Void Shard Island',
  category: 'satellite',
  minSector: 2,
  nodeCost: 4,
  weight: 1.2,
  tags: ['satellite', 'loop', 'non_euclidean', 'fold_only'],
  build(ctx, centerPos, angle, opts) {
    const s = opts.scale || 1, r = opts.ring || 3;
    const rad = 96 * s;
    const verts = [];
    const hints = ['anomaly', 'surge', 'curse', 'standard'];
    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2;
      verts.push(ctx.addNodeAt(
        centerPos.x + Math.cos(a) * rad,
        centerPos.y + Math.sin(a) * rad,
        hints[i], r + (i === 2 ? 1 : 0), { isIsland: true }
      ));
    }
    for (let i = 0; i < 4; i++) {
      ctx.connect(verts[i].id, verts[(i + 1) % 4].id, { style: 'arc', curve: 0.14 });
    }
    const lp = ctx.addLoop(verts.map(v => v.id));
    return {
      loops: [lp],
      exits: [],
      foldSockets: [verts[0], verts[2]],
      entryNode: verts[0]
    };
  }
});

// 14. FLOATING VOID ISLAND: PARADOX RING (Cost 5 · Sector 3+ · Satellite!)
MapPieceRegistry.registerPiece({
  id: 'void_island_ring',
  name: 'Paradox Halo Island',
  category: 'satellite',
  minSector: 3,
  nodeCost: 5,
  weight: 1.25,
  tags: ['satellite', 'loop', 'non_euclidean', 'overpass', 'fold_only'],
  build(ctx, centerPos, angle, opts) {
    const s = opts.scale || 1, r = opts.ring || 4;
    const rad = 112 * s;
    const verts = [];
    const hints = ['anomaly', 'standard', 'surge', 'curse', 'surge'];
    for (let i = 0; i < 5; i++) {
      const a = angle + (i * Math.PI * 2) / 5;
      verts.push(ctx.addNodeAt(
        centerPos.x + Math.cos(a) * rad,
        centerPos.y + Math.sin(a) * rad,
        hints[i], r + 1, { isIsland: true }
      ));
    }
    for (let i = 0; i < 5; i++) {
      ctx.connect(verts[i].id, verts[(i + 1) % 5].id, { style: 'arc', curve: 0.15 });
    }
    // Star chord overpass cutting across the floating ring!
    ctx.connect(verts[0].id, verts[2].id, { style: 'overpass' });
    const lp = ctx.addLoop(verts.map(v => v.id));
    return {
      loops: [lp],
      exits: [],
      foldSockets: [verts[0], verts[3]],
      entryNode: verts[0]
    };
  }
});

// 15 & 16. BUDGET CAP PIECES (Cost 1 & Cost 2) — Guarantees clean exact linear node counts!
MapPieceRegistry.registerPiece({
  id: 'spur_outpost',
  name: 'Rim Outpost',
  category: 'cap',
  minSector: 1,
  nodeCost: 1,
  weight: 1.0,
  tags: ['cap'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, r = opts.ring || 2;
    const n = ctx.placeRel(anchor, angle, 102 * s, 0, 'any', r + 1);
    ctx.connect(anchor.id, n.id);
    return { loops: [], exits: [{ node: n, angle, tierBump: 1 }], foldSockets: [n] };
  }
});

MapPieceRegistry.registerPiece({
  id: 'twin_antennae',
  name: 'Twin Tendril',
  category: 'cap',
  minSector: 1,
  nodeCost: 2,
  weight: 1.0,
  tags: ['cap'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const n1 = ctx.placeRel(anchor, angle, 98 * s, 44 * s * m, 'any', r + 1);
    const n2 = ctx.placeRel(n1, angle, 98 * s, -36 * s * m, 'surge', r + 2);
    ctx.connect(anchor.id, n1.id, { style: 'arc', curve: 0.16 * m });
    ctx.connect(n1.id, n2.id, { style: 'arc', curve: -0.16 * m });
    return { loops: [], exits: [{ node: n2, angle, tierBump: 1 }], foldSockets: [n2] };
  }
});

// =========================================================================
// BOSS SANCTUM MODULES (category: 'boss') — Scales in Grandeur by Sector!
// =========================================================================

// 17. BOSS SPLIT GATE (Cost 4 · Sector 1+)
MapPieceRegistry.registerPiece({
  id: 'boss_split_gate',
  name: 'Split-Choice Sanctum',
  category: 'boss',
  minSector: 1,
  nodeCost: 4,
  weight: 1.0,
  tags: ['boss'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const laneA = ctx.placeRel(anchor, angle, 110 * s,  70 * s * m, 'curse', r + 1);
    const laneB = ctx.placeRel(anchor, angle, 110 * s, -70 * s * m, 'surge', r + 1);
    const gate  = ctx.placeRel(anchor, angle, 214 * s,   0,         'anomaly', r + 2);
    const boss  = ctx.placeBossRel(gate, angle, 122 * s, 0, r + 3);
    ctx.connect(anchor.id, laneA.id);
    ctx.connect(anchor.id, laneB.id);
    ctx.connect(laneA.id, gate.id);
    ctx.connect(laneB.id, gate.id);
    ctx.connect(gate.id, boss.id);
    const lp = ctx.addLoop([anchor.id, laneA.id, gate.id, laneB.id], TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], foldSockets: [gate], bossNode: boss };
  }
});

// 18. BOSS SANCTUARY FLANK (Cost 5 · Sector 1+)
MapPieceRegistry.registerPiece({
  id: 'boss_sanctuary_flank',
  name: 'Sanctuary Flank',
  category: 'boss',
  minSector: 1,
  nodeCost: 5,
  weight: 1.0,
  tags: ['boss'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 2;
    const step1 = ctx.placeRel(anchor, angle, 108 * s, -16 * s * m, 'anomaly', r + 1);
    const step2 = ctx.placeRel(step1,  angle, 112 * s,  18 * s * m, 'surge', r + 2);
    const sideA = ctx.placeRel(step1,  angle + 1.05 * m, 102 * s,  44 * s * m, 'standard', r + 2);
    const sideB = ctx.placeRel(step1,  angle + 1.05 * m, 102 * s, -44 * s * m, 'any', r + 2);
    const boss  = ctx.placeBossRel(step2, angle, 124 * s, 0, r + 3);
    ctx.connect(anchor.id, step1.id);
    ctx.connect(step1.id, step2.id);
    ctx.connect(step1.id, sideA.id);
    ctx.connect(step1.id, sideB.id);
    ctx.connect(sideA.id, sideB.id);
    ctx.connect(step2.id, boss.id);
    const lp = ctx.addLoop([step1.id, sideA.id, sideB.id], TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], foldSockets: [sideA, step2], bossNode: boss };
  }
});

// 19. BOSS LABYRINTH CROWN (Cost 6 · Sector 2+) — Curved twin-arc crown cradling Boss!
MapPieceRegistry.registerPiece({
  id: 'boss_labyrinth_crown',
  name: 'Labyrinth Crown',
  category: 'boss',
  minSector: 2,
  nodeCost: 6,
  weight: 1.4,
  tags: ['boss', 'non_euclidean', 'overpass'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 3;
    const gL = ctx.placeRel(anchor, angle, 96 * s,  82 * s * m, 'surge', r + 1);
    const gR = ctx.placeRel(anchor, angle, 96 * s, -82 * s * m, 'curse', r + 1);
    const cL = ctx.placeRel(anchor, angle, 210 * s,  94 * s * m, 'anomaly', r + 2);
    const cR = ctx.placeRel(anchor, angle, 210 * s, -94 * s * m, 'standard', r + 2);
    const apex = ctx.placeRel(anchor, angle, 294 * s, 0, 'surge', r + 3);
    // Boss suspended INSIDE the curved crown!
    const boss = ctx.placeBossRel(anchor, angle, 174 * s, 0, r + 4);

    ctx.connect(anchor.id, gL.id, { style: 'arc', curve: -0.15 * m });
    ctx.connect(anchor.id, gR.id, { style: 'arc', curve: 0.15 * m });
    ctx.connect(gL.id, cL.id, { style: 'arc', curve: -0.16 * m });
    ctx.connect(gR.id, cR.id, { style: 'arc', curve: 0.16 * m });
    ctx.connect(cL.id, apex.id, { style: 'arc', curve: -0.18 * m });
    ctx.connect(cR.id, apex.id, { style: 'arc', curve: 0.18 * m });
    // Overpass shortcut from right flank directly to left crown, plus inward Boss gates
    ctx.connect(gR.id, cL.id, { style: 'overpass' });
    ctx.connect(apex.id, boss.id);
    ctx.connect(cL.id, boss.id);

    const lp = ctx.addLoop([anchor.id, gL.id, cL.id, apex.id, cR.id, gR.id], TREASURE_DEFS.sanctuary);
    return { loops: [lp], exits: [], foldSockets: [apex, cR], bossNode: boss };
  }
});

// 20. BOSS TESSERACT VAULT (Cost 7 · Sector 3+) — Nested impossible fortress guarding the Boss!
MapPieceRegistry.registerPiece({
  id: 'boss_tesseract_vault',
  name: 'Tesseract Citadel',
  category: 'boss',
  minSector: 3,
  nodeCost: 7,
  weight: 1.6,
  tags: ['boss', 'non_euclidean', 'overpass', 'hypercube'],
  build(ctx, anchor, angle, opts) {
    const s = opts.scale || 1, m = opts.mirror || 1, r = opts.ring || 3;
    const oL = ctx.placeRel(anchor, angle, 108 * s,  104 * s * m, 'anomaly', r + 1);
    const oR = ctx.placeRel(anchor, angle, 108 * s, -104 * s * m, 'surge', r + 1);
    const fL = ctx.placeRel(anchor, angle, 248 * s,  104 * s * m, 'curse', r + 2);
    const fR = ctx.placeRel(anchor, angle, 248 * s, -104 * s * m, 'standard', r + 2);
    const keyL = ctx.placeRel(anchor, angle, 178 * s,  44 * s * m, 'surge', r + 2);
    const keyR = ctx.placeRel(anchor, angle, 178 * s, -44 * s * m, 'anomaly', r + 2);
    const boss = ctx.placeBossRel(anchor, angle, 316 * s, 0, r + 4);

    ctx.connect(anchor.id, oL.id); ctx.connect(anchor.id, oR.id);
    ctx.connect(oL.id, fL.id);     ctx.connect(oR.id, fR.id);
    ctx.connect(oL.id, keyR.id, { style: 'overpass' });
    ctx.connect(oR.id, keyL.id, { style: 'overpass' });
    ctx.connect(keyL.id, fL.id);
    ctx.connect(keyR.id, fR.id);
    ctx.connect(keyL.id, keyR.id);
    ctx.connect(fL.id, boss.id);
    ctx.connect(fR.id, boss.id);

    const lp1 = ctx.addLoop([anchor.id, oL.id, keyR.id, oR.id], TREASURE_DEFS.sanctuary);
    const lp2 = ctx.addLoop([keyL.id, fL.id, fR.id, keyR.id]);
    ctx.addDistrict([lp1.id, lp2.id], 'Citadel Approach District');
    return { loops: [lp1, lp2], exits: [], foldSockets: [fL, fR], bossNode: boss };
  }
});
