// === LINEAR-SCALING NON-EUCLIDEAN SECTOR WEB GENERATOR ===
// Linear Size Law: Sector S targets (S * MAP_BASE_NODES) nodes:
//   S1 = 16 (1x), S2 = 32 (2x), S3 = 48 (3x), S4 = 64 (4x), S5 = 80 (5x)...
// Modularity: Reads all Pieces, Macros, Node Types & Treasures from MapPieceRegistry.

const MAP_SCALE_CONFIG = {
  baseNodes: 16,
  minNodeGap: 86,
  hardPlacementGap: 66,
  islandClearance: 156
};

const NODE_NAME_POOLS = {
  standard: [
    'Transit Hub', 'Metro Node', 'Switchboard', 'Relay Station', 'Concourse',
    'Loop Platform', 'Vector Arcade', 'Crosswalk Vault', 'Signal Landing', 'Viaduct Stop'
  ],
  surge: [
    'Power Surge', 'High-Voltage Surge', 'Overclock Hub', 'Amp Relay',
    'Phase Dynamo', 'Arc Capacitor', 'Flux Conduit', 'Hyper-Coil'
  ],
  hub: [
    'Mobius Nexus', 'Escher Interchange', 'Klein Crossroads', 'Astrolabe Pivot',
    'Paradox Rotary', 'Tesseract Junction', 'Non-Euclidean Hub'
  ],
  island: [
    'Void Shard', 'Detached Platform', 'Phantom Station', 'Fold Sanctum',
    'Unmoored Vault', 'Liminal Anchor'
  ]
};

// Macro-Topologies are registered separately in js/map-macros.js via MapPieceRegistry.registerMacro().
// =========================================================================
// MAIN GENERATOR: generateSectorMap(sector)
// =========================================================================
function generateSectorMap(sector = 1, opts = {}) {
  const S = Math.max(1, Math.floor(sector || 1));
  const targetNodes = S * MAP_SCALE_CONFIG.baseNodes;

  const nodes = [];
  const edges = [];      // Backwards-compatible [a, b] pairs
  const edgeDefs = [];   // Rich metadata: { a, b, style, curve, foldId, glyph, color, glow }
  const loops = [];
  const districts = [];
  const folds = [];
  const priorityFoldSockets = [];
  const allFoldSockets = [];

  const pickCurse = () => ({ ...CURSE_DEFS[Math.floor(Math.random() * CURSE_DEFS.length)] });
  const pickAnomaly = () => ({ ...ANOMALY_DEFS[Math.floor(Math.random() * ANOMALY_DEFS.length)] });
  const pickFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const treasureKeys = Object.keys(TREASURE_DEFS);
  const treasureBag = shuffle([...treasureKeys, 'stamp_vault', 'sanctuary', 'vault_coin', 'forge']);
  let treasureCursor = 0;
  const nextTreasure = () => TREASURE_DEFS[treasureBag[treasureCursor++ % treasureBag.length]];

  const maxCurses = Math.max(2, Math.round(targetNodes * 0.14));
  let cursesSpawned = 0;

  const rollNodeMeta = (kindHint = 'any', ring = 1, extra = {}) => {
    let type = kindHint;
    if (type === 'any') {
      const r = Math.random();
      const curseCutoff = S === 1 ? 0.90 : 0.84;
      type = r < 0.38 ? 'standard' : r < 0.67 ? 'anomaly' : r < curseCutoff ? 'surge' : 'curse';
    }
    if (type === 'curse' && cursesSpawned >= maxCurses) {
      type = Math.random() < 0.5 ? 'surge' : 'anomaly';
    }
    if (type === 'surge') {
      return {
        type: 'surge',
        name: extra.isIsland ? `Void ${pickFrom(NODE_NAME_POOLS.surge)}` : pickFrom(NODE_NAME_POOLS.surge),
        targetMult: 1.30 + Math.min(0.18, ring * 0.03),
        payout: 6 + S
      };
    }
    if (type === 'curse') {
      cursesSpawned++;
      const c = pickCurse();
      return { type: 'curse', name: `Curse: ${c.name}`, targetMult: 1.12, payout: 7 + S, curse: c };
    }
    if (type === 'anomaly') {
      const a = pickAnomaly();
      return {
        type: 'anomaly',
        name: a.name,
        targetMult: a.id === 'heavy_gravity' ? 1.35 : 1.06,
        payout: 5 + S,
        anomaly: a
      };
    }
    const baseName = extra.isHub
      ? pickFrom(NODE_NAME_POOLS.hub)
      : extra.isIsland
      ? pickFrom(NODE_NAME_POOLS.island)
      : pickFrom(NODE_NAME_POOLS.standard);
    return { type: 'standard', name: baseName, targetMult: 1.04, payout: 4 + S };
  };

  const addNodeRaw = (x, y, meta, ring, extra = {}) => {
    const id = nodes.length;
    const n = {
      id, x, y,
      type: meta.type || 'standard',
      ring,
      conquered: false,
      name: meta.name || 'Metro Node',
      targetMult: meta.targetMult || 1.0,
      payout: meta.payout || (4 + S),
      curse: meta.curse || null,
      anomaly: meta.anomaly || null,
      boss: meta.boss || null,
      isHub: !!extra.isHub,
      isIsland: !!extra.isIsland,
      pieceId: extra.pieceId || null,
      foldLinks: []
    };
    nodes.push(n);
    return n;
  };

  const hasEdge = (a, b) => edgeDefs.some(e => (e.a === a && e.b === b) || (e.a === b && e.b === a));

  const connect = (a, b, opts = {}) => {
    if (a === b || a < 0 || b < 0 || a >= nodes.length || b >= nodes.length) return null;
    if (hasEdge(a, b)) return null;
    const def = {
      a, b,
      style: opts.style || 'normal',
      curve: typeof opts.curve === 'number' ? opts.curve : 0,
      foldId: opts.foldId || null,
      glyph: opts.glyph || null,
      color: opts.color || null,
      glow: opts.glow || null
    };
    edges.push([a, b]);
    edgeDefs.push(def);
    return def;
  };

  const degree = (id) => {
    let d = 0;
    for (const e of edgeDefs) if (e.a === id || e.b === id) d++;
    return d;
  };

  const addLoop = (nodeIds, treasureOverride = null) => {
    const uniq = [...new Set(nodeIds)].filter(id => id >= 0 && id < nodes.length);
    if (uniq.length < 3) return null;
    let sx = 0, sy = 0;
    for (const id of uniq) { sx += nodes[id].x; sy += nodes[id].y; }
    const lp = {
      id: `loop_${loops.length}`,
      cx: sx / uniq.length,
      cy: sy / uniq.length,
      nodeIds: uniq,
      treasure: treasureOverride || nextTreasure(),
      claimed: false
    };
    loops.push(lp);
    return lp;
  };

  const addDistrict = (loopIds, name) => {
    const valid = loopIds.filter(Boolean);
    if (valid.length < 2) return null;
    const dist = {
      id: `dist_${districts.length}`,
      name: name || `Sector ${S} Wing District`,
      loopIds: valid,
      claimed: false,
      rewardText: '+$18 & Cleanse 1 Curse!'
    };
    districts.push(dist);
    return dist;
  };

  // Builder context passed to every Macro & Modular Piece
  const ctx = {
    sector: S,
    targetNodes,
    origin: null,
    priorityFoldSockets,
    addNodeAt(x, y, kindHint = 'any', ring = 1, extra = {}) {
      return addNodeRaw(x, y, rollNodeMeta(kindHint, ring, extra), ring, extra);
    },
    placeRel(anchor, angle, fwd, perp, kindHint = 'any', ring = 1, extra = {}) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const px = -sin, py = cos;
      return addNodeRaw(
        anchor.x + cos * fwd + px * perp,
        anchor.y + sin * fwd + py * perp,
        rollNodeMeta(kindHint, ring, extra),
        ring,
        extra
      );
    },
    placeBossRel(anchor, angle, fwd, perp, ring = 4) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const px = -sin, py = cos;
      const bossPool = (typeof BOSS_BLINDS !== 'undefined' && BOSS_BLINDS.length)
        ? BOSS_BLINDS
        : [{ id: 'bottleneck', name: 'The Bottleneck', desc: 'Wave stops after Step 3.' }];
      const bossDef = pickFrom(bossPool);
      return addNodeRaw(
        anchor.x + cos * fwd + px * perp,
        anchor.y + sin * fwd + py * perp,
        {
          type: 'boss',
          name: `BOSS: ${bossDef.name}`,
          targetMult: 1.72,
          payout: 10 + S * 2,
          boss: bossDef
        },
        ring,
        { isHub: true }
      );
    },
    connect,
    degree,
    addLoop,
    addDistrict,
    snapshot() {
      return {
        nodesLen: nodes.length,
        edgesLen: edges.length,
        loopsLen: loops.length,
        districtsLen: districts.length,
        cursesSpawned,
        treasureCursor
      };
    },
    restore(snap) {
      nodes.length = snap.nodesLen;
      edges.length = snap.edgesLen;
      edgeDefs.length = snap.edgesLen;
      loops.length = snap.loopsLen;
      districts.length = snap.districtsLen;
      cursesSpawned = snap.cursesSpawned;
      treasureCursor = snap.treasureCursor;
    }
  };

  // Weighted random picker helper
  const pickWeighted = (list, weightFn) => {
    if (!list.length) return null;
    const weights = list.map(item => Math.max(0.05, weightFn(item)));
    let total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  };

  // Collision-checked transactional Piece placer (works for ANY registered Piece!)
  const tryPlacePiece = (piece, anchor, baseAngle, opts = {}) => {
    const startNodes = nodes.length;
    const angleOffsets = opts.angleOffsets || [0, 0.28, -0.28, 0.56, -0.56, 0.88, -0.88];
    const mirrors = piece.allowMirror === false ? [1] : (Math.random() < 0.5 ? [1, -1] : [-1, 1]);
    const minHardGap = opts.minHardGap ?? MAP_SCALE_CONFIG.hardPlacementGap;
    const isSatellite = piece.category === 'satellite';

    let bestChoice = null;
    let bestScore = -Infinity;

    for (const angOff of angleOffsets) {
      for (const mirror of mirrors) {
        const snap = ctx.snapshot();
        const testAngle = baseAngle + angOff;
        let res;
        try {
          res = piece.build(ctx, anchor, testAngle, {
            ...opts,
            mirror,
            scale: opts.scale || 1
          });
        } catch (err) {
          ctx.restore(snap);
          continue;
        }

        // Score placement against all previously existing nodes
        let minExistingDist = Infinity;
        let overlapFail = false;
        for (let i = startNodes; i < nodes.length; i++) {
          const ni = nodes[i];
          for (let j = 0; j < startNodes; j++) {
            if (!isSatellite && anchor && j === anchor.id) continue;
            const d = Math.hypot(ni.x - nodes[j].x, ni.y - nodes[j].y);
            if (d < minExistingDist) minExistingDist = d;
            if (d < minHardGap) { overlapFail = true; break; }
          }
          if (overlapFail) break;
        }
        ctx.restore(snap);

        if (overlapFail) continue;
        // Prefer outward openness and smaller angular deviation from ideal heading
        const score = Math.min(220, minExistingDist) - Math.abs(angOff) * 42;
        if (score > bestScore) {
          bestScore = score;
          bestChoice = { testAngle, mirror };
        }
      }
    }

    if (!bestChoice) return null;
    const finalRes = piece.build(ctx, anchor, bestChoice.testAngle, {
      ...opts,
      mirror: bestChoice.mirror,
      scale: opts.scale || 1
    });
    for (let i = startNodes; i < nodes.length; i++) {
      nodes[i].pieceId = piece.id;
    }
    return finalRes;
  };

  // === STEP 1: ORIGIN NODE ===
  const origin = addNodeRaw(0, 0, {
    type: 'origin',
    name: `Sector ${S} Origin`,
    targetMult: 1.0,
    payout: 3 + S
  }, 0, { isHub: true });
  ctx.origin = origin;

  // === STEP 2: SELECT & BUILD MACRO-TOPOLOGY ===
  const availMacros = MapPieceRegistry.getMacros(S);
  const forcedMacro = opts && opts.forceMacro
    ? availMacros.find(m => m.id === opts.forceMacro) || MapPieceRegistry.getMacros(99).find(m => m.id === opts.forceMacro)
    : null;
  const chosenMacro = forcedMacro
    || pickWeighted(availMacros, m => (typeof m.weight === 'function' ? m.weight(S) : m.weight))
    || availMacros[0];
  const skel = chosenMacro.buildSkeleton(ctx, targetNodes, S);
  const mounts = skel.mounts || [];
  const blueprintRings = skel.blueprintRings || [];
  const blueprintAxes = skel.blueprintAxes || [];

  // === STEP 3: PLACE BOSS SANCTUM ON DESIGNATED BOSS MOUNT ===
  let bossMount = mounts.find(m => m.isBossMount) || mounts[mounts.length - 1];
  const bossMountIdx = mounts.indexOf(bossMount);
  if (bossMountIdx >= 0) mounts.splice(bossMountIdx, 1);

  const bossPieces = MapPieceRegistry.getPieces({ category: 'boss', sector: S });
  const chosenBossPiece = pickWeighted(bossPieces, p => (typeof p.weight === 'function' ? p.weight(S) : p.weight));
  let bossNode = null;
  if (bossMount && chosenBossPiece) {
    const bRes = tryPlacePiece(chosenBossPiece, bossMount.node, bossMount.angle, {
      ring: (bossMount.node.ring || 1) + 1,
      minHardGap: 48
    }) || chosenBossPiece.build(ctx, bossMount.node, bossMount.angle, {
      ring: (bossMount.node.ring || 1) + 1,
      mirror: 1,
      scale: 1
    });
    bossNode = bRes?.bossNode || nodes.find(n => n.type === 'boss') || null;
    if (bRes?.foldSockets) allFoldSockets.push(...bRes.foldSockets);
  }

  // Reserve budget for Void Islands (Sector 2+: floating detached anomalies!)
  const desiredIslands = S === 1 ? 0 : Math.min(4, Math.floor(S / 2));
  const satellitePieces = MapPieceRegistry.getPieces({ category: 'satellite', sector: S });
  const islandReserve = desiredIslands > 0 && satellitePieces.length > 0
    ? desiredIslands * (S >= 3 ? 5 : 4)
    : 0;

  // === STEP 4: TIERED MODULAR PIECE GROWTH UP TO EXACT LINEAR BUDGET ===
  const usedCounts = new Map();
  const mainTarget = Math.max(nodes.length, targetNodes - islandReserve);

  // Shuffle non-boss mounts for fresh asymmetry while respecting tier breadth
  const queue = shuffle([...mounts]);
  let safetyGuard = 0;

  while (nodes.length < mainTarget && safetyGuard < 140) {
    safetyGuard++;
    const remaining = mainTarget - nodes.length;
    if (remaining <= 0) break;

    if (queue.length === 0) {
      // Spawn new outward mounts from farthest non-boss frontier nodes!
      const outerCandidates = nodes
        .filter(n => n.id !== 0 && n.type !== 'boss' && !n.isIsland && degree(n.id) <= 3)
        .sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y));
      for (const cand of outerCandidates.slice(0, 6)) {
        const ang = Math.atan2(cand.y, cand.x) + (Math.random() - 0.5) * 0.45;
        queue.push({ node: cand, angle: ang, tier: (cand.ring || 1) + 1, priority: 3 });
      }
      if (queue.length === 0) break;
    }

    // Pop highest-priority / shallowest-tier mount for balanced radial skill-tree growth
    queue.sort((a, b) => (a.tier - b.tier) || ((b.priority || 0) - (a.priority || 0)));
    const mount = queue.shift();
    if (!mount || !mount.node || mount.node.type === 'boss') continue;

    // Pick fitting registered Pieces (respecting minSector + remaining budget!)
    let pool = MapPieceRegistry.getPieces({ category: 'cluster', sector: S, maxCost: remaining });
    if (remaining <= 2 && pool.length === 0) {
      pool = MapPieceRegistry.getPieces({ category: 'cap', sector: S, maxCost: remaining });
    }
    if (pool.length === 0) {
      pool = MapPieceRegistry.getPieces({ category: 'cap', sector: S, maxCost: remaining });
    }
    if (pool.length === 0) break;

    // Favor variety + newly unlocked higher-sector non-Euclidean pieces!
    const piece = pickWeighted(pool, p => {
      const baseW = typeof p.weight === 'function' ? p.weight(S) : p.weight;
      const used = usedCounts.get(p.id) || 0;
      const varietyBonus = 1 / (1 + used * 0.75);
      const complexityBonus = p.minSector >= 2 && S >= 2 ? 1.35 : 1.0;
      const sizeBonus = remaining >= 5 && p.nodeCost >= 4 ? 1.3 : 1.0;
      return baseW * varietyBonus * complexityBonus * sizeBonus;
    });

    const placed = tryPlacePiece(piece, mount.node, mount.angle, {
      ring: (mount.node.ring || 1) + 1,
      scale: S >= 4 ? 1.05 : 1.0
    });

    if (placed) {
      usedCounts.set(piece.id, (usedCounts.get(piece.id) || 0) + 1);
      if (placed.foldSockets) allFoldSockets.push(...placed.foldSockets);
      if (placed.exits) {
        for (const ex of placed.exits) {
          queue.push({
            node: ex.node,
            angle: ex.angle,
            tier: mount.tier + (ex.tierBump || 1),
            priority: 4 - mount.tier * 0.4
          });
        }
      }
    } else if (remaining >= 1) {
      // Fallback: try compact piece or spur cap if large piece couldn't fit cleanly
      const compact = MapPieceRegistry.getPieces({ category: 'cap', sector: S, maxCost: Math.min(2, remaining) });
      const fallbackPiece = compact[0];
      if (fallbackPiece) {
        const fb = tryPlacePiece(fallbackPiece, mount.node, mount.angle, {
          ring: (mount.node.ring || 1) + 1,
          minHardGap: 48
        });
        if (fb && fb.exits) {
          for (const ex of fb.exits) {
            queue.push({ node: ex.node, angle: ex.angle, tier: mount.tier + 1, priority: 2 });
          }
        }
      }
    }
  }

  // === STEP 5: PLACE FLOATING VOID ISLANDS (DETACHED NON-EUCLIDEAN SATELLITES, S2+) ===
  const islands = [];
  if (desiredIslands > 0 && satellitePieces.length > 0) {
    // Compute current bounding radius so islands float dramatically in open outer alcoves!
    let curMaxR = 260;
    for (const n of nodes) curMaxR = Math.max(curMaxR, Math.hypot(n.x, n.y));

    for (let k = 0; k < desiredIslands; k++) {
      const rem = targetNodes - nodes.length;
      const availSat = satellitePieces.filter(p => p.nodeCost <= rem);
      if (availSat.length === 0) break;
      const satPiece = pickWeighted(availSat, p => (typeof p.weight === 'function' ? p.weight(S) : p.weight));

      // Scan 18 candidate orbital positions to pick the cleanest isolated open void!
      let bestSpot = null;
      let bestClear = -1;
      for (let t = 0; t < 18; t++) {
        const ang = (t * Math.PI * 2) / 18 + Math.random() * 0.18;
        const rad = curMaxR + 135 + (t % 2) * 55;
        const cx = Math.cos(ang) * rad;
        const cy = Math.sin(ang) * rad;
        let minD = Infinity;
        for (const n of nodes) minD = Math.min(minD, Math.hypot(cx - n.x, cy - n.y));
        if (minD > bestClear) {
          bestClear = minD;
          bestSpot = { x: cx, y: cy, angle: ang };
        }
      }

      if (bestSpot && bestClear >= 145) {
        const res = tryPlacePiece(satPiece, { x: bestSpot.x, y: bestSpot.y }, bestSpot.angle, {
          ring: Math.max(3, S + 1),
          minHardGap: 92,
          angleOffsets: [0]
        });
        if (res && res.entryNode) {
          islands.push(res);
        }
      }
    }
  }

  // === STEP 5B: EXACT LINEAR BUDGET TOP-OFF (Guarantees Sector S === 16 * S nodes!) ===
  let topOffGuard = 0;
  while (nodes.length < targetNodes && topOffGuard < 40) {
    topOffGuard++;
    const rem = targetNodes - nodes.length;
    const outerNodes = nodes
      .filter(n => n.id !== 0 && n.type !== 'boss' && !n.isIsland && degree(n.id) <= 3)
      .sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y));
    const anchor = outerNodes[topOffGuard % Math.max(1, outerNodes.length)] || origin;
    const outAngle = Math.atan2(anchor.y, anchor.x) + ((topOffGuard % 2 === 0 ? 1 : -1) * 0.28);
    const capId = rem >= 2 ? 'triangle_pocket' : 'spur_outpost';
    const capPiece = MapPieceRegistry.getPiece(capId) || MapPieceRegistry.getPiece('spur_outpost');
    const placed = tryPlacePiece(capPiece, anchor, outAngle, {
      ring: (anchor.ring || 2) + 1,
      minHardGap: 44,
      angleOffsets: [0, 0.4, -0.4, 0.85, -0.85, 1.35, -1.35]
    });
    if (!placed) {
      // Push straight outward into guaranteed open outer space
      const farR = Math.hypot(anchor.x, anchor.y) + 115;
      const a = Math.atan2(anchor.y, anchor.x) + (Math.random() - 0.5) * 0.25;
      const n = ctx.addNodeAt(Math.cos(a) * farR, Math.sin(a) * farR, 'any', (anchor.ring || 2) + 1);
      connect(anchor.id, n.id);
    }
  }

  // === STEP 6: CIRCUMFERENTIAL TRANSIT BRIDGES (High-Level Skill-Tree Rim Arcs!) ===
  // Connect neighboring outer wings so Sector 2+ develops sweeping orbital highways!
  const outerRim = nodes
    .filter(n => n.id !== 0 && !n.isIsland && n.type !== 'boss' && degree(n.id) <= 3 && Math.hypot(n.x, n.y) >= 180)
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));

  const desiredRimBridges = Math.min(12, Math.max(2, S + 2));
  let rimAdded = 0;
  for (let i = 0; i < outerRim.length && rimAdded < desiredRimBridges; i++) {
    const a = outerRim[i];
    const b = outerRim[(i + 1) % outerRim.length];
    if (!a || !b || a.id === b.id || hasEdge(a.id, b.id)) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d >= 115 && d <= 345) {
      connect(a.id, b.id, { style: 'arc', curve: 0.22 });
      rimAdded++;
    }
  }

  // === STEP 7: NON-EUCLIDEAN SPATIAL FOLD WEAVER (WORMHOLE RIFT SEAMS!) ===
  const getGraphDist = (startId, targetId) => {
    const dist = new Map([[startId, 0]]);
    const q = [startId];
    while (q.length) {
      const cur = q.shift();
      if (cur === targetId) return dist.get(cur);
      const d = dist.get(cur);
      for (const e of edgeDefs) {
        const nb = e.a === cur ? e.b : e.b === cur ? e.a : -1;
        if (nb >= 0 && !dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
      }
    }
    return Infinity;
  };

  const addSpatialFold = (nodeA, nodeB, kind = 'antipodal') => {
    if (!nodeA || !nodeB || nodeA.id === nodeB.id || hasEdge(nodeA.id, nodeB.id)) return null;
    const pal = FOLD_PALETTE[folds.length % FOLD_PALETTE.length];
    const foldId = `fold_${folds.length}`;
    const curveSign = folds.length % 2 === 0 ? 1 : -1;
    const foldObj = {
      id: foldId,
      a: nodeA.id,
      b: nodeB.id,
      glyph: pal.glyph,
      color: pal.color,
      glow: pal.glow,
      kind
    };
    folds.push(foldObj);
    connect(nodeA.id, nodeB.id, {
      style: 'fold',
      curve: 0.28 * curveSign,
      foldId,
      glyph: pal.glyph,
      color: pal.color,
      glow: pal.glow
    });
    nodeA.foldLinks.push({ foldId, partnerId: nodeB.id, glyph: pal.glyph, color: pal.color, kind });
    nodeB.foldLinks.push({ foldId, partnerId: nodeA.id, glyph: pal.glyph, color: pal.color, kind });
    return foldObj;
  };

  // 7A: Wire every Floating Void Island via Spatial Fold to a distant main-web frontier node!
  const usedFoldEndpoints = new Set();
  for (const isl of islands) {
    const entry = isl.entryNode;
    if (!entry) continue;
    // Choose a main-web node on the OPPOSITE hemisphere so stepping through the portal warps across space!
    const candidates = nodes
      .filter(n => n.id !== 0 && !n.isIsland && n.type !== 'boss' && !usedFoldEndpoints.has(n.id))
      .sort((a, b) => Math.hypot(b.x - entry.x, b.y - entry.y) - Math.hypot(a.x - entry.x, a.y - entry.y));
    const partner = candidates[Math.floor(Math.random() * Math.min(4, candidates.length))];
    if (partner) {
      addSpatialFold(partner, entry, 'island');
      usedFoldEndpoints.add(partner.id);
      usedFoldEndpoints.add(entry.id);
    }
  }

  // 7B: Wire Antipodal / Paradox Cross-Map Spatial Folds!
  // S1: 1 clean Rift shortcut; S2: 2 total; S3: 3; S4: 4; S5+: up to 8!
  const desiredTotalFolds = Math.min(8, Math.max(1, S));
  const socketPool = [
    ...priorityFoldSockets,
    ...allFoldSockets,
    ...nodes.filter(n => n.id !== 0 && n.type !== 'boss' && degree(n.id) <= 3)
  ].filter((n, idx, arr) => n && n.id !== 0 && n.type !== 'boss' && arr.indexOf(n) === idx);

  let foldAttempts = 0;
  while (folds.length < desiredTotalFolds && foldAttempts < 30) {
    foldAttempts++;
    const avail = socketPool.filter(n => !usedFoldEndpoints.has(n.id));
    if (avail.length < 2) break;
    const a = avail[Math.floor(Math.random() * avail.length)];
    // Find best geometrically distant & graph-distant partner
    let bestB = null;
    let bestVal = -1;
    for (const cand of avail) {
      if (cand.id === a.id || hasEdge(a.id, cand.id)) continue;
      const gDist = getGraphDist(a.id, cand.id);
      if (gDist < (S === 1 ? 3 : 4)) continue;
      const eDist = Math.hypot(a.x - cand.x, a.y - cand.y);
      const val = eDist + gDist * 45;
      if (val > bestVal) { bestVal = val; bestB = cand; }
    }
    if (bestB) {
      addSpatialFold(a, bestB, 'antipodal');
      usedFoldEndpoints.add(a.id);
      usedFoldEndpoints.add(bestB.id);
    }
  }

  // === STEP 8: GUARANTEE 100% BFS REACHABILITY FROM ORIGIN ===
  const getReachable = () => {
    const seen = new Set([0]);
    const q = [0];
    while (q.length) {
      const cur = q.shift();
      for (const e of edgeDefs) {
        const nb = e.a === cur ? e.b : e.b === cur ? e.a : -1;
        if (nb >= 0 && !seen.has(nb)) { seen.add(nb); q.push(nb); }
      }
    }
    return seen;
  };

  let reachable = getReachable();
  let repairGuard = 0;
  while (reachable.size < nodes.length && repairGuard < 20) {
    repairGuard++;
    const unreach = nodes.find(n => !reachable.has(n.id));
    if (!unreach) break;
    // Connect via Spatial Fold if island, or nearest normal edge otherwise
    let nearest = null, bestD = Infinity;
    for (const rId of reachable) {
      const d = Math.hypot(nodes[rId].x - unreach.x, nodes[rId].y - unreach.y);
      if (d < bestD) { bestD = d; nearest = nodes[rId]; }
    }
    if (nearest) {
      if (unreach.isIsland) addSpatialFold(nearest, unreach, 'island');
      else connect(nearest.id, unreach.id, { style: 'arc', curve: 0.18 });
    }
    reachable = getReachable();
  }

  // Safety: never put a Curse on Origin's immediate neighbor if it's a chokepoint
  for (const e of edgeDefs) {
    const nbId = e.a === 0 ? e.b : e.b === 0 ? e.a : -1;
    if (nbId > 0 && nodes[nbId].type === 'curse') {
      nodes[nbId].type = 'standard';
      nodes[nbId].curse = null;
      nodes[nbId].name = pickFrom(NODE_NAME_POOLS.standard);
    }
  }

  // Ensure every Sector has meaningful Multi-Loop Districts (scaling with sector!)
  const claimedInDistrict = new Set(districts.flatMap(d => d.loopIds));
  const freeLoops = loops.filter(l => !claimedInDistrict.has(l.id));
  while (freeLoops.length >= 2) {
    const l1 = freeLoops.shift();
    // Pair with nearest free loop for spatial coherence
    freeLoops.sort((a, b) => Math.hypot(a.cx - l1.cx, a.cy - l1.cy) - Math.hypot(b.cx - l1.cx, b.cy - l1.cy));
    const l2 = freeLoops.shift();
    addDistrict([l1.id, l2.id], `Sector ${S} Convergence District`);
  }

  // === STEP 9: GENTLE SHAPE-PRESERVING RELAXATION (Origin pinned at 0,0) ===
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const ni = nodes[i], nj = nodes[j];
        const dx = nj.x - ni.x;
        const dy = nj.y - ni.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const oneIsland = ni.isIsland !== nj.isIsland;
        const minGap = oneIsland ? MAP_SCALE_CONFIG.islandClearance : MAP_SCALE_CONFIG.minNodeGap;
        if (dist < minGap) {
          const nx = dx / dist, ny = dy / dist;
          if (i === 0) {
            const push = (minGap - dist) * 0.85;
            nj.x += nx * push; nj.y += ny * push;
          } else {
            const push = (minGap - dist) * 0.48;
            ni.x -= nx * push; ni.y -= ny * push;
            nj.x += nx * push; nj.y += ny * push;
          }
        }
      }
    }
  }

  // Recenter & de-overlap Loop Treasure markers so they NEVER sit on top of a node!
  for (let li = 0; li < loops.length; li++) {
    const lp = loops[li];
    let sx = 0, sy = 0;
    for (const id of lp.nodeIds) { sx += nodes[id].x; sy += nodes[id].y; }
    lp.cx = sx / lp.nodeIds.length;
    lp.cy = sy / lp.nodeIds.length;
    for (let p = 0; p < 6; p++) {
      for (const n of nodes) {
        const dx = lp.cx - n.x, dy = lp.cy - n.y;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < 46) {
          lp.cx += (dx / d) * (46 - d) * 0.65;
          lp.cy += (dy / d) * (46 - d) * 0.65;
        }
      }
      for (let lj = 0; lj < li; lj++) {
        const other = loops[lj];
        const dx = lp.cx - other.cx, dy = lp.cy - other.cy;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < 56) {
          lp.cx += (dx / d) * (56 - d) * 0.55;
          lp.cy += (dy / d) * (56 - d) * 0.55;
        }
      }
    }
  }

  // === STEP 10: DETECT NON-PLANAR OVERPASS CROSSINGS FOR ESCHER BRIDGE RENDERING ===
  const crossings = detectEdgeCrossings(nodes, edgeDefs);

  // Mark high-degree crossroads as Hubs & disambiguate duplicate names cleanly!
  const nameCounts = new Map();
  const romanNums = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  for (const n of nodes) {
    if (n.id !== 0 && n.type !== 'boss' && degree(n.id) >= 4) n.isHub = true;
    if (n.type !== 'origin' && n.type !== 'boss' && n.type !== 'curse' && n.type !== 'anomaly') {
      const seen = (nameCounts.get(n.name) || 0) + 1;
      nameCounts.set(n.name, seen);
      if (seen > 1) n.name = `${n.name} ${romanNums[(seen - 1) % romanNums.length]}`;
    }
  }

  // === STEP 11: COMPUTE SPATIAL BOUNDS ===
  let minX = 0, maxX = 0, minY = 0, maxY = 0, maxR = 220;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
    maxR = Math.max(maxR, Math.hypot(n.x, n.y));
  }

  return {
    sector: S,
    scaleMultiplier: S,
    targetNodes,
    architecture: {
      id: chosenMacro.id,
      name: chosenMacro.name,
      subtitle: chosenMacro.subtitle,
      blueprintRings,
      blueprintAxes
    },
    nodes,
    edges,
    edgeDefs,
    loops,
    districts,
    folds,
    crossings,
    bounds: { minX, maxX, minY, maxY, radius: maxR + 120 },
    bossCleared: false
  };
}

// === GEOMETRIC OVERPASS CROSSING DETECTOR ===
function getEdgeControlPoint(nodes, edge) {
  const a = nodes[edge.a], b = nodes[edge.b];
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  return {
    cx: mx - dy * (edge.curve || 0),
    cy: my + dx * (edge.curve || 0)
  };
}

function sampleEdgePolyline(nodes, edge, steps = 4) {
  const a = nodes[edge.a], b = nodes[edge.b];
  if (!edge.curve || Math.abs(edge.curve) < 0.01) {
    return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  }
  const { cx, cy } = getEdgeControlPoint(nodes, edge);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push({
      x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
      y: u * u * a.y + 2 * u * t * cy + t * t * b.y
    });
  }
  return pts;
}

function segmentIntersection(p1, p2, p3, p4) {
  const d1x = p2.x - p1.x, d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x, d2y = p4.y - p3.y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom;
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom;
  if (t > 0.08 && t < 0.92 && u > 0.08 && u < 0.92) {
    return { x: p1.x + t * d1x, y: p1.y + t * d1y };
  }
  return null;
}

function detectEdgeCrossings(nodes, edgeDefs) {
  const crossings = [];
  const polys = edgeDefs.map(e => (e.style === 'fold' ? null : sampleEdgePolyline(nodes, e, 4)));

  for (let i = 0; i < edgeDefs.length; i++) {
    const ei = edgeDefs[i];
    if (!polys[i]) continue;
    for (let j = i + 1; j < edgeDefs.length; j++) {
      const ej = edgeDefs[j];
      if (!polys[j]) continue;
      // Skip edges sharing a node
      if (ei.a === ej.a || ei.a === ej.b || ei.b === ej.a || ei.b === ej.b) continue;

      let hit = null;
      const pi = polys[i], pj = polys[j];
      for (let si = 0; si < pi.length - 1 && !hit; si++) {
        for (let sj = 0; sj < pj.length - 1 && !hit; sj++) {
          hit = segmentIntersection(pi[si], pi[si + 1], pj[sj], pj[sj + 1]);
        }
      }
      if (hit) {
        // Assign crisp over/under order (prefer explicit 'overpass' edge on top!)
        const overIdx = (ej.style === 'overpass' && ei.style !== 'overpass') ? j : i;
        const underIdx = overIdx === i ? j : i;
        edgeDefs[overIdx].isBridgeOver = true;
        crossings.push({ x: hit.x, y: hit.y, overIdx, underIdx });
      }
    }
  }
  return crossings;
}
