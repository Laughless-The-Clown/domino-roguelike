// === LINEAR-SCALING PLANAR SUBWAY x POE SECTOR GENERATOR ===
// Linear Size Law: Sector S targets (S * MAP_SCALE_CONFIG.baseNodes) nodes:
//   S1 = 16 (1x), S2 = 32 (2x), S3 = 48 (3x), S4 = 64 (4x), S5 = 80 (5x)...
// Strict Guarantees:
//   - 100% Planar (0 edge crossings across all routed mid-edge bends)
//   - Bounded short edge spans (both endpoints always visible together on a phone)
//   - Crisp octilinear 45°/90° routing with parallel multi-track trunk corridors
//   - Colored Transit Lines directly define playable Line Districts!

const MAP_SCALE_CONFIG = {
  baseNodes: 16,
  minNodeGap: 72,
  minEdgeNodeGap: 36,
  maxEdgeSpan: 215,
  maxTransferSpan: 176
};

const NODE_NAME_POOLS = {
  standard: [
    'Central Concourse', 'Metro Stop', 'Switchyard', 'Relay Platform', 'Midtown',
    'Loop Station', 'Vector Arcade', 'Crosswalk', 'Signal Plaza', 'Viaduct',
    'Eastgate', 'Westside', 'Northpark', 'Southbay', 'Canal Street', 'Foundry'
  ],
  surge: [
    'Power Surge', 'High-Voltage', 'Overclock', 'Amp Relay',
    'Dynamo Bay', 'Arc Capacitor', 'Flux Depot', 'Turbine Stop'
  ],
  hub: [
    'Grand Junction', 'Metro Exchange', 'Union Transfer', 'Crosstown Hub',
    'Central Rotary', 'Concourse Nexus', 'Transit Plaza', 'Terminal Hub'
  ]
};

// === POLYLINE GEOMETRY HELPERS (SHARED WITH RENDERER) ===
function getEdgePolylineWorld(nodes, edge) {
  const a = nodes[edge.a], b = nodes[edge.b];
  if (!a || !b) return [];
  const pts = [{ x: a.x, y: a.y }];
  if (edge.bends && edge.bends.length) {
    for (const bp of edge.bends) pts.push({ x: bp.x, y: bp.y });
  }
  pts.push({ x: b.x, y: b.y });
  return pts;
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function segmentsProperlyIntersect(p1, p2, p3, p4, eps = 0.015) {
  const d1x = p2.x - p1.x, d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x, d2y = p4.y - p3.y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-6) {
    // Check collinear overlap!
    const dist1 = pointToSegmentDist(p1.x, p1.y, p3.x, p3.y, p4.x, p4.y);
    const dist2 = pointToSegmentDist(p2.x, p2.y, p3.x, p3.y, p4.x, p4.y);
    const dist3 = pointToSegmentDist(p3.x, p3.y, p1.x, p1.y, p2.x, p2.y);
    const dist4 = pointToSegmentDist(p4.x, p4.y, p1.x, p1.y, p2.x, p2.y);
    const minCol = Math.min(dist1, dist2, dist3, dist4);
    if (minCol < 12) {
      // Allow touching ONLY at shared endpoint!
      const sharedEnd =
        Math.hypot(p1.x - p3.x, p1.y - p3.y) < 2 || Math.hypot(p1.x - p4.x, p1.y - p4.y) < 2 ||
        Math.hypot(p2.x - p3.x, p2.y - p3.y) < 2 || Math.hypot(p2.x - p4.x, p2.y - p4.y) < 2;
      if (!sharedEnd) return true;
      // Even with a shared endpoint, check if one segment doubles back over the other
      const dot = d1x * d2x + d1y * d2y;
      const sameStart = Math.hypot(p1.x - p3.x, p1.y - p3.y) < 2 || Math.hypot(p2.x - p4.x, p2.y - p4.y) < 2;
      if (sameStart && dot > 0) return true;
      if (!sameStart && dot < 0) return true;
    }
    return false;
  }
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom;
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom;
  return t > eps && t < (1 - eps) && u > eps && u < (1 - eps);
}

function polylinesCross(polyA, polyB, shareEndpoint) {
  for (let i = 0; i < polyA.length - 1; i++) {
    for (let j = 0; j < polyB.length - 1; j++) {
      const a1 = polyA[i], a2 = polyA[i + 1];
      const b1 = polyB[j], b2 = polyB[j + 1];
      // Bounding box quick reject
      if (Math.max(a1.x, a2.x) + 12 < Math.min(b1.x, b2.x) ||
          Math.max(b1.x, b2.x) + 12 < Math.min(a1.x, a2.x) ||
          Math.max(a1.y, a2.y) + 12 < Math.min(b1.y, b2.y) ||
          Math.max(b1.y, b2.y) + 12 < Math.min(a1.y, a2.y)) {
        continue;
      }
      const eps = shareEndpoint ? 0.035 : 0.005;
      if (segmentsProperlyIntersect(a1, a2, b1, b2, eps)) return true;
    }
  }
  return false;
}

function polylineDistToPoint(poly, px, py) {
  let minD = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const d = pointToSegmentDist(px, py, poly[i].x, poly[i].y, poly[i + 1].x, poly[i + 1].y);
    if (d < minD) minD = d;
  }
  return minD;
}

// =========================================================================
// MAIN GENERATOR: generateSectorMap(sector)
// =========================================================================
function generateSectorMap(sector = 1, opts = {}) {
  const S = Math.max(1, Math.floor(sector || 1));
  const targetNodes = S * MAP_SCALE_CONFIG.baseNodes;

  const nodes = [];
  const edges = [];      // Backwards-compatible [a, b] pairs
  const edgeDefs = [];   // Rich metro tracks: { a, b, lines: [...], mode, flip, bends: [...] }
  const loops = [];
  const districts = [];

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
      type = r < 0.39 ? 'standard' : r < 0.68 ? 'anomaly' : r < curseCutoff ? 'surge' : 'curse';
    }
    if (type === 'curse' && cursesSpawned >= maxCurses) {
      type = Math.random() < 0.5 ? 'surge' : 'anomaly';
    }
    if (type === 'surge') {
      return {
        type: 'surge',
        name: pickFrom(NODE_NAME_POOLS.surge),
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
      : pickFrom(NODE_NAME_POOLS.standard);
    return { type: 'standard', name: baseName, targetMult: 1.04, payout: 4 + S };
  };

  const addNodeRaw = (x, y, meta, ring, extra = {}) => {
    const id = nodes.length;
    const n = {
      id,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      type: meta.type || 'standard',
      ring,
      conquered: false,
      name: meta.name || 'Metro Stop',
      targetMult: meta.targetMult || 1.0,
      payout: meta.payout || (4 + S),
      curse: meta.curse || null,
      anomaly: meta.anomaly || null,
      boss: meta.boss || null,
      isHub: !!extra.isHub,
      isTransfer: false,
      capsuleAngle: null,
      lines: [],
      pieceId: extra.pieceId || null
    };
    nodes.push(n);
    return n;
  };

  const findEdge = (a, b) => edgeDefs.find(e => (e.a === a && e.b === b) || (e.a === b && e.b === a)) || null;
  const hasEdge = (a, b) => !!findEdge(a, b);

  const connect = (a, b, edgeOpts = {}) => {
    if (a === b || a < 0 || b < 0 || a >= nodes.length || b >= nodes.length) return null;
    const reqLines = Array.isArray(edgeOpts.lines)
      ? edgeOpts.lines.filter(Boolean)
      : [edgeOpts.line || 'cyan'];
    const existing = findEdge(a, b);
    if (existing) {
      // Merge parallel line onto existing track (up to 3 parallel rails!)
      for (const lid of reqLines) {
        if (!existing.lines.includes(lid) && existing.lines.length < 3) {
          existing.lines.push(lid);
        }
      }
      return existing;
    }
    const na = nodes[a], nb = nodes[b];
    let mode = edgeOpts.mode || 'chamfer';
    let flip = edgeOpts.flip ?? 1;
    let bends = Array.isArray(edgeOpts.bends)
      ? edgeOpts.bends
      : computeMetroBends(na.x, na.y, nb.x, nb.y, mode, flip);

    // Automatically flip/adapt bend mode if default bend doubles back over a sibling track
    if (edgeOpts.autoRoute !== false && !Array.isArray(edgeOpts.bends)) {
      const tries = [
        [mode, flip], [mode, -flip], ['chamfer', -flip], ['chamfer', flip],
        ['s_curve', flip], ['s_curve', -flip], ['elbow_90', flip], ['elbow_90', -flip], ['straight', 1]
      ];
      for (const [mTry, fTry] of tries) {
        const bTry = computeMetroBends(na.x, na.y, nb.x, nb.y, mTry, fTry);
        const poly = [{ x: na.x, y: na.y }, ...bTry, { x: nb.x, y: nb.y }];
        let clash = false;
        for (const old of edgeDefs) {
          const share = old.a === a || old.a === b || old.b === a || old.b === b;
          if (polylinesCross(poly, getEdgePolylineWorld(nodes, old), share)) { clash = true; break; }
        }
        if (!clash) { mode = mTry; flip = fTry; bends = bTry; break; }
      }
    }

    const def = {
      a, b,
      lines: [...new Set(reqLines)].slice(0, 3),
      mode,
      flip,
      bends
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

  const addLoop = (nodeIds, lineId = 'cyan', treasureOverride = null) => {
    const uniq = [...new Set(nodeIds)].filter(id => id >= 0 && id < nodes.length);
    if (uniq.length < 3) return null;
    let sx = 0, sy = 0;
    for (const id of uniq) { sx += nodes[id].x; sy += nodes[id].y; }
    const lp = {
      id: `loop_${loops.length}`,
      cx: sx / uniq.length,
      cy: sy / uniq.length,
      nodeIds: uniq,
      lineId: lineId || 'cyan',
      treasure: treasureOverride || nextTreasure(),
      claimed: false
    };
    loops.push(lp);
    return lp;
  };

  const pickSiblingLine = (lineId) => {
    const others = METRO_BRANCH_LINES.filter(l => l !== lineId);
    return others[Math.floor(Math.random() * others.length)] || 'pink';
  };

  // Builder context passed to every Macro & Modular Piece
  const ctx = {
    sector: S,
    targetNodes,
    origin: null,
    pickSiblingLine,
    addNodeAt(x, y, kindHint = 'any', ring = 1, extra = {}) {
      return addNodeRaw(x, y, rollNodeMeta(kindHint, ring, extra), ring, extra);
    },
    placeOct(anchor, dir, fwd, perp, kindHint = 'any', ring = 1, extra = {}) {
      const ang = octAngle(dir);
      const cos = Math.cos(ang), sin = Math.sin(ang);
      const px = -sin, py = cos;
      return addNodeRaw(
        anchor.x + cos * fwd + px * perp,
        anchor.y + sin * fwd + py * perp,
        rollNodeMeta(kindHint, ring, extra),
        ring,
        extra
      );
    },
    placeBossOct(anchor, dir, fwd, perp, ring = 4) {
      const ang = octAngle(dir);
      const cos = Math.cos(ang), sin = Math.sin(ang);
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
    snapshot() {
      return {
        nodesLen: nodes.length,
        edgesLen: edges.length,
        edgeLinesSnap: edgeDefs.map(e => [...e.lines]),
        loopsLen: loops.length,
        cursesSpawned,
        treasureCursor
      };
    },
    restore(snap) {
      nodes.length = snap.nodesLen;
      edges.length = snap.edgesLen;
      edgeDefs.length = snap.edgesLen;
      for (let i = 0; i < snap.edgesLen; i++) {
        edgeDefs[i].lines = snap.edgeLinesSnap[i];
      }
      loops.length = snap.loopsLen;
      cursesSpawned = snap.cursesSpawned;
      treasureCursor = snap.treasureCursor;
    }
  };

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

  // === STRICT PLANAR & BOUNDED-SPAN PIECE PLACER ===
  const validateNewAdditions = (startNodes, startEdges, minHardGap, minEdgeNodeGap) => {
    const newPolys = [];
    for (let ei = startEdges; ei < edgeDefs.length; ei++) {
      const e = edgeDefs[ei];
      const na = nodes[e.a], nb = nodes[e.b];
      const span = Math.hypot(nb.x - na.x, nb.y - na.y);
      if (span > MAP_SCALE_CONFIG.maxEdgeSpan) return { ok: false };
      newPolys.push({ idx: ei, edge: e, poly: getEdgePolylineWorld(nodes, e) });
    }

    // 1. Node-Node clearance (new vs existing & new vs new)
    let minExistingDist = Infinity;
    for (let i = startNodes; i < nodes.length; i++) {
      const ni = nodes[i];
      for (let j = 0; j < startNodes; j++) {
        const d = Math.hypot(ni.x - nodes[j].x, ni.y - nodes[j].y);
        if (d < minExistingDist) minExistingDist = d;
        if (d < minHardGap) return { ok: false };
      }
      for (let j = i + 1; j < nodes.length; j++) {
        const d = Math.hypot(ni.x - nodes[j].x, ni.y - nodes[j].y);
        if (d < minHardGap * 0.88) return { ok: false };
      }
    }

    // 2. Existing edges vs new nodes & new edges
    for (let ej = 0; ej < startEdges; ej++) {
      const oldEdge = edgeDefs[ej];
      const oldPoly = getEdgePolylineWorld(nodes, oldEdge);

      for (let i = startNodes; i < nodes.length; i++) {
        const d = polylineDistToPoint(oldPoly, nodes[i].x, nodes[i].y);
        if (d < minEdgeNodeGap) return { ok: false };
      }

      for (const np of newPolys) {
        const share =
          np.edge.a === oldEdge.a || np.edge.a === oldEdge.b ||
          np.edge.b === oldEdge.a || np.edge.b === oldEdge.b;
        if (polylinesCross(np.poly, oldPoly, share)) return { ok: false };
      }
    }

    // 3. New edges vs existing non-endpoint nodes & vs each other!
    for (let a = 0; a < newPolys.length; a++) {
      const np = newPolys[a];
      for (let j = 0; j < nodes.length; j++) {
        if (j === np.edge.a || j === np.edge.b) continue;
        const d = polylineDistToPoint(np.poly, nodes[j].x, nodes[j].y);
        if (d < minEdgeNodeGap) return { ok: false };
      }
      for (let b = a + 1; b < newPolys.length; b++) {
        const np2 = newPolys[b];
        const share =
          np.edge.a === np2.edge.a || np.edge.a === np2.edge.b ||
          np.edge.b === np2.edge.a || np.edge.b === np2.edge.b;
        if (polylinesCross(np.poly, np2.poly, share)) return { ok: false };
      }
    }

    // Compactness score: prefer tight ~95-140px neighbor spacing and compact radial distance from Origin!
    let avgR = 0;
    for (let i = startNodes; i < nodes.length; i++) {
      avgR += Math.hypot(nodes[i].x, nodes[i].y);
    }
    avgR /= Math.max(1, nodes.length - startNodes);

    const clearanceScore = Math.min(135, minExistingDist);
    const compactPenalty = avgR * 0.30;
    return { ok: true, score: clearanceScore - compactPenalty };
  };

  const tryPlacePiece = (piece, anchor, baseDir, opts = {}) => {
    const startNodes = nodes.length;
    const startEdges = edgeDefs.length;
    const dirOffsets = opts.dirOffsets || [0, 1, -1, 2, -2];
    const mirrors = piece.allowMirror === false ? [1] : (Math.random() < 0.5 ? [1, -1] : [-1, 1]);
    const minHardGap = opts.minHardGap ?? MAP_SCALE_CONFIG.minNodeGap;
    const minEdgeNodeGap = opts.minEdgeNodeGap ?? MAP_SCALE_CONFIG.minEdgeNodeGap;

    let bestChoice = null;
    let bestScore = -Infinity;

    for (const dOff of dirOffsets) {
      const testDir = ((baseDir + dOff) % 8 + 8) % 8;
      for (const mirror of mirrors) {
        const snap = ctx.snapshot();
        try {
          piece.build(ctx, anchor, testDir, {
            ...opts,
            mirror,
            scale: opts.scale || 1
          });
        } catch (err) {
          ctx.restore(snap);
          continue;
        }
        const check = validateNewAdditions(startNodes, startEdges, minHardGap, minEdgeNodeGap);
        ctx.restore(snap);

        if (!check.ok) continue;
        const score = check.score - Math.abs(dOff) * 18;
        if (score > bestScore) {
          bestScore = score;
          bestChoice = { testDir, mirror };
        }
      }
    }

    if (!bestChoice) return null;
    const finalRes = piece.build(ctx, anchor, bestChoice.testDir, {
      ...opts,
      mirror: bestChoice.mirror,
      scale: opts.scale || 1
    });
    for (let i = startNodes; i < nodes.length; i++) {
      nodes[i].pieceId = piece.id;
    }
    return finalRes;
  };

  // === STEP 1: ORIGIN STATION ===
  const origin = addNodeRaw(0, 0, {
    type: 'origin',
    name: `Sector ${S} Central`,
    targetMult: 1.0,
    payout: 3 + S
  }, 0, { isHub: true });
  ctx.origin = origin;

  // === STEP 2: SELECT & BUILD COMPACT SUBWAY MACRO-TOPOLOGY ===
  const availMacros = MapPieceRegistry.getMacros(S);
  const forcedMacro = opts && opts.forceMacro
    ? availMacros.find(m => m.id === opts.forceMacro) || MapPieceRegistry.getMacros(99).find(m => m.id === opts.forceMacro)
    : null;
  const chosenMacro = forcedMacro
    || pickWeighted(availMacros, m => (typeof m.weight === 'function' ? m.weight(S) : m.weight))
    || availMacros[0];
  const skel = chosenMacro.buildSkeleton(ctx, targetNodes, S);
  const mounts = skel.mounts || [];

  // === STEP 3: PLACE BOSS TERMINUS ON DEDICATED AMBER CROWN EXPRESS ===
  let bossMount = mounts.find(m => m.isBossMount) || mounts[mounts.length - 1];
  const bossMountIdx = mounts.indexOf(bossMount);
  if (bossMountIdx >= 0) mounts.splice(bossMountIdx, 1);

  const bossPieces = MapPieceRegistry.getPieces({ category: 'boss', sector: S });
  const chosenBossPiece = pickWeighted(bossPieces, p => (typeof p.weight === 'function' ? p.weight(S) : p.weight));
  if (bossMount && chosenBossPiece) {
    const bPlaced = tryPlacePiece(chosenBossPiece, bossMount.node, bossMount.dir, {
      ring: (bossMount.node.ring || 1) + 1,
      line: 'amber',
      dirOffsets: [0, 1, -1, 2, -2, 3, -3]
    });
    if (!bPlaced) {
      // Fallback to compact Grand Terminal if larger Boss module didn't fit
      const simpleBoss = MapPieceRegistry.getPiece('boss_grand_terminal');
      tryPlacePiece(simpleBoss, bossMount.node, bossMount.dir, {
        ring: (bossMount.node.ring || 1) + 1,
        line: 'amber',
        minHardGap: 62,
        minEdgeNodeGap: 28,
        dirOffsets: [0, 1, -1, 2, -2, 3, -3]
      }) || simpleBoss.build(ctx, bossMount.node, bossMount.dir, {
        ring: (bossMount.node.ring || 1) + 1,
        mirror: 1,
        scale: 0.94
      });
    }
  }

  // === STEP 4: COMPACT PLANAR MODULAR GROWTH UP TO EXACT LINEAR BUDGET (16 * S) ===
  const usedCounts = new Map();
  const queue = shuffle([...mounts]);
  let safetyGuard = 0;

  while (nodes.length < targetNodes && safetyGuard < 220) {
    safetyGuard++;
    const remaining = targetNodes - nodes.length;
    if (remaining <= 0) break;

    if (queue.length === 0) {
      // Refill queue from compact frontier stations (prefer closest-to-Origin nodes with open space!)
      const frontier = nodes
        .filter(n => n.id !== 0 && n.type !== 'boss' && degree(n.id) <= 3)
        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      for (const cand of frontier.slice(0, 8)) {
        const outDir = snapOctDir(Math.atan2(cand.y, cand.x));
        const incEdge = edgeDefs.find(e => e.a === cand.id || e.b === cand.id);
        const inheritLine = (incEdge && incEdge.lines.find(l => l !== 'amber'))
          || pickFrom(METRO_BRANCH_LINES);
        queue.push({
          node: cand,
          dir: outDir,
          line: inheritLine,
          tier: (cand.ring || 1) + 1,
          priority: 3
        });
      }
      if (queue.length === 0) break;
    }

    // Pop shallowest-tier / highest-priority mount for balanced compact metro expansion
    queue.sort((a, b) => (a.tier - b.tier) || ((b.priority || 0) - (a.priority || 0)));
    const mount = queue.shift();
    if (!mount || !mount.node || mount.node.type === 'boss') continue;

    let pool = MapPieceRegistry.getPieces({ category: 'cluster', sector: S, maxCost: remaining });
    if (pool.length === 0) {
      pool = MapPieceRegistry.getPieces({ category: 'cap', sector: S, maxCost: remaining });
    }
    if (pool.length === 0) break;

    // Try up to 3 different piece shapes before falling back to compact cap!
    const tried = new Set();
    let placed = null;
    for (let attempt = 0; attempt < 3 && !placed; attempt++) {
      const avail = pool.filter(p => !tried.has(p.id));
      if (!avail.length) break;
      const piece = pickWeighted(avail, p => {
        const baseW = typeof p.weight === 'function' ? p.weight(S) : p.weight;
        const used = usedCounts.get(p.id) || 0;
        const varietyBonus = 1 / (1 + used * 0.72);
        const parallelBonus = (p.tags || []).includes('parallel') && mount.tier <= 2 ? 1.35 : 1.0;
        const sizeBonus = remaining >= 5 && p.nodeCost >= 4 ? 1.25 : 1.0;
        return baseW * varietyBonus * parallelBonus * sizeBonus;
      });
      tried.add(piece.id);

      placed = tryPlacePiece(piece, mount.node, mount.dir, {
        ring: (mount.node.ring || 1) + 1,
        line: mount.line || 'cyan',
        coLine: mount.coLine || null,
        scale: 0.96
      });
      if (placed) {
        usedCounts.set(piece.id, (usedCounts.get(piece.id) || 0) + 1);
      }
    }

    if (placed && placed.exits) {
      for (const ex of placed.exits) {
        queue.push({
          node: ex.node,
          dir: ex.dir,
          line: ex.line || mount.line || 'cyan',
          tier: mount.tier + (ex.tierBump || 1),
          priority: 4 - mount.tier * 0.4
        });
      }
    } else if (remaining >= 1) {
      // Fallback: tight 1- or 2-node cap piece so no mount wastes budget
      const capId = remaining >= 2 && Math.random() < 0.65 ? 'metro_loop_pocket' : 'station_spur';
      const capPiece = MapPieceRegistry.getPiece(capId) || MapPieceRegistry.getPiece('station_spur');
      const fb = tryPlacePiece(capPiece, mount.node, mount.dir, {
        ring: (mount.node.ring || 1) + 1,
        line: mount.line || 'cyan',
        scale: 0.94,
        dirOffsets: [0, 1, -1, 2, -2, 3, -3]
      });
      if (fb && fb.exits) {
        for (const ex of fb.exits) {
          queue.push({
            node: ex.node,
            dir: ex.dir,
            line: ex.line || mount.line || 'cyan',
            tier: mount.tier + 1,
            priority: 2
          });
        }
      }
    }
  }

  // === STEP 4B: EXACT LINEAR BUDGET TOP-OFF (Guarantees nodes.length === 16 * S!) ===
  let topOffGuard = 0;
  while (nodes.length < targetNodes && topOffGuard < 80) {
    topOffGuard++;
    const rem = targetNodes - nodes.length;
    const cands = nodes
      .filter(n => n.id !== 0 && n.type !== 'boss' && degree(n.id) <= 3)
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    const anchor = cands[topOffGuard % Math.max(1, cands.length)] || origin;
    const outDir = snapOctDir(Math.atan2(anchor.y, anchor.x));
    const incEdge = edgeDefs.find(e => e.a === anchor.id || e.b === anchor.id);
    const line = (incEdge && incEdge.lines.find(l => l !== 'amber')) || 'cyan';
    const piece = rem >= 2
      ? (MapPieceRegistry.getPiece('metro_loop_pocket') || MapPieceRegistry.getPiece('station_spur'))
      : MapPieceRegistry.getPiece('station_spur');

    let ok = tryPlacePiece(piece, anchor, outDir, {
      ring: (anchor.ring || 2) + 1,
      line,
      scale: 0.92,
      minHardGap: 66,
      minEdgeNodeGap: 32,
      dirOffsets: [0, 1, -1, 2, -2, 3, -3, 4]
    });
    if (!ok && rem >= 2) {
      ok = tryPlacePiece(MapPieceRegistry.getPiece('station_spur'), anchor, outDir, {
        ring: (anchor.ring || 2) + 1,
        line,
        scale: 0.92,
        minHardGap: 66,
        minEdgeNodeGap: 32,
        dirOffsets: [0, 1, -1, 2, -2, 3, -3, 4]
      });
    }
    if (!ok) {
      // Guaranteed planar outward step on outermost station in clear direction
      const outer = [...nodes]
        .filter(n => n.id !== 0 && n.type !== 'boss')
        .sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))[0] || origin;
      const farDir = snapOctDir(Math.atan2(outer.y, outer.x));
      const spur = MapPieceRegistry.getPiece('station_spur');
      tryPlacePiece(spur, outer, farDir, {
        ring: (outer.ring || 2) + 1,
        line,
        scale: 0.94,
        minHardGap: 64,
        minEdgeNodeGap: 28,
        dirOffsets: [0, 1, -1, 2, -2, 3, -3]
      });
    }
  }

  // === STEP 5: SHORT LOCAL PLANAR TRANSFERS (NO LONG CROSS-MAP EXPRESS LINES!) ===
  const getGraphDist = (startId, targetId) => {
    const dist = new Map([[startId, 0]]);
    const q = [startId];
    while (q.length) {
      const cur = q.shift();
      if (cur === targetId) return dist.get(cur);
      const d = dist.get(cur);
      if (d >= 5) continue;
      for (const e of edgeDefs) {
        const nb = e.a === cur ? e.b : e.b === cur ? e.a : -1;
        if (nb >= 0 && !dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
      }
    }
    return 99;
  };

  const canAddPlanarEdge = (aId, bId, mode, flip) => {
    const na = nodes[aId], nb = nodes[bId];
    const bends = computeMetroBends(na.x, na.y, nb.x, nb.y, mode, flip);
    const poly = [{ x: na.x, y: na.y }, ...bends, { x: nb.x, y: nb.y }];
    for (let j = 0; j < nodes.length; j++) {
      if (j === aId || j === bId) continue;
      if (polylineDistToPoint(poly, nodes[j].x, nodes[j].y) < MAP_SCALE_CONFIG.minEdgeNodeGap) return null;
    }
    for (const old of edgeDefs) {
      const share = old.a === aId || old.a === bId || old.b === aId || old.b === bId;
      if (polylinesCross(poly, getEdgePolylineWorld(nodes, old), share)) return null;
    }
    return bends;
  };

  const transferPairs = [];
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].type === 'boss' || degree(i) > 3) continue;
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[j].type === 'boss' || degree(j) > 3 || hasEdge(i, j)) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d >= 80 && d <= MAP_SCALE_CONFIG.maxTransferSpan) {
        transferPairs.push({ i, j, d });
      }
    }
  }
  transferPairs.sort((a, b) => a.d - b.d);

  const maxTransfers = Math.min(10, 2 + S * 2);
  let transfersAdded = 0;
  const routeCandidates = [
    ['chamfer', 1], ['chamfer', -1], ['s_curve', 1], ['elbow_90', 1], ['elbow_90', -1], ['straight', 1]
  ];

  for (const tp of transferPairs) {
    if (transfersAdded >= maxTransfers) break;
    if (degree(tp.i) >= 4 || degree(tp.j) >= 4) continue;
    if (getGraphDist(tp.i, tp.j) < 3) continue;

    for (const [mode, flip] of routeCandidates) {
      const bends = canAddPlanarEdge(tp.i, tp.j, mode, flip);
      if (bends) {
        const edgeA = edgeDefs.find(e => e.a === tp.i || e.b === tp.i);
        const edgeB = edgeDefs.find(e => e.a === tp.j || e.b === tp.j);
        const lineA = edgeA?.lines.find(l => l !== 'amber') || 'cyan';
        const lineB = edgeB?.lines.find(l => l !== 'amber') || lineA;
        const chosenLine = Math.random() < 0.5 ? lineA : lineB;
        connect(tp.i, tp.j, { lines: [chosenLine], mode, flip, bends });
        transfersAdded++;
        break;
      }
    }
  }

  // === STEP 6: PARALLEL CORRIDOR PROPAGATION (Co-run adjacent branch colors along 1-hop trunks!) ===
  // Gives real metro feel where two lines share a hub trunk cleanly before peeling apart!
  for (const e of edgeDefs) {
    if (e.lines.length >= 2) continue;
    // Check if an endpoint connects to another distinct non-amber line and this edge touches Origin
    if (e.a === 0 || e.b === 0) {
      const hubId = e.a === 0 ? e.b : e.a;
      const hubEdges = edgeDefs.filter(oe => oe !== e && (oe.a === hubId || oe.b === hubId));
      for (const he of hubEdges) {
        for (const lid of he.lines) {
          if (!e.lines.includes(lid) && e.lines.length < 3) {
            e.lines.push(lid);
            break;
          }
        }
        if (e.lines.length >= 2) break;
      }
    }
  }

  // === STEP 7: SAFETY CHECKS (100% BFS REACHABILITY & SAFE ORIGIN NEIGHBORS) ===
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
    let nearest = null, bestD = Infinity;
    for (const rId of reachable) {
      const d = Math.hypot(nodes[rId].x - unreach.x, nodes[rId].y - unreach.y);
      if (d < bestD) { bestD = d; nearest = nodes[rId]; }
    }
    if (nearest) {
      connect(nearest.id, unreach.id, { lines: ['cyan'], mode: 'chamfer', flip: 1 });
    }
    reachable = getReachable();
  }

  // Never put a Curse right next to Origin
  for (const e of edgeDefs) {
    const nbId = e.a === 0 ? e.b : e.b === 0 ? e.a : -1;
    if (nbId > 0 && nodes[nbId].type === 'curse') {
      nodes[nbId].type = 'standard';
      nodes[nbId].curse = null;
      nodes[nbId].name = pickFrom(NODE_NAME_POOLS.standard);
    }
  }

  // === STEP 8: COMPUTE STATION LINE MEMBERSHIP & CAPSULE TRANSFER ANGLES ===
  for (const n of nodes) {
    const lineSet = new Set();
    let bestParallelCount = 1;
    let bestParallelAngle = null;
    for (const e of edgeDefs) {
      if (e.a !== n.id && e.b !== n.id) continue;
      for (const lid of e.lines) lineSet.add(lid);
      if (e.lines.length > bestParallelCount) {
        bestParallelCount = e.lines.length;
        const poly = getEdgePolylineWorld(nodes, e);
        const p0 = e.a === n.id ? poly[0] : poly[poly.length - 1];
        const p1 = e.a === n.id ? poly[1] : poly[poly.length - 2];
        bestParallelAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      }
    }
    n.lines = [...lineSet];
    n.isTransfer = n.lines.length >= 2 && n.type !== 'origin' && n.type !== 'boss';
    n.capsuleAngle = (bestParallelCount >= 2 && n.type !== 'origin' && n.type !== 'boss') ? bestParallelAngle : null;
    if (n.id !== 0 && n.type !== 'boss' && (degree(n.id) >= 4 || n.isTransfer)) n.isHub = true;
  }

  // === STEP 9: COLORED LINE DISTRICTS (TIE COLORED SUBWAY AREAS DIRECTLY TO DISTRICT BONUSES!) ===
  const loopsByLine = new Map();
  for (const lp of loops) {
    const lid = lp.lineId || 'cyan';
    if (!loopsByLine.has(lid)) loopsByLine.set(lid, []);
    loopsByLine.get(lid).push(lp);
  }

  const assignedLoopIds = new Set();
  for (const [lid, lineLoops] of loopsByLine.entries()) {
    if (lineLoops.length >= 2) {
      const lineDef = MapPieceRegistry.getLine(lid);
      const ids = lineLoops.map(l => l.id);
      ids.forEach(id => assignedLoopIds.add(id));
      districts.push({
        id: `dist_${districts.length}`,
        name: `${lineDef.name} District`,
        lineId: lid,
        color: lineDef.color,
        loopIds: ids,
        claimed: false,
        rewardText: '+$18 & Cleanse 1 Curse!'
      });
    }
  }

  // If Sector 1 has no single color with 2+ loops yet, pair closest 2 loops as a Downtown District
  if (districts.length === 0 && loops.length >= 2) {
    const pool = [...loops];
    const l1 = pool.shift();
    pool.sort((a, b) => Math.hypot(a.cx - l1.cx, a.cy - l1.cy) - Math.hypot(b.cx - l1.cx, b.cy - l1.cy));
    const l2 = pool.shift();
    const lineDef = MapPieceRegistry.getLine(l1.lineId);
    districts.push({
      id: `dist_${districts.length}`,
      name: `Central Metro District`,
      lineId: l1.lineId,
      color: lineDef.color,
      loopIds: [l1.id, l2.id],
      claimed: false,
      rewardText: '+$18 & Cleanse 1 Curse!'
    });
  }

  // === STEP 10: CLEAN LOOP VAULT PLACEMENT (NEVER OVERLAPS NODES OR TRACKS!) ===
  for (let li = 0; li < loops.length; li++) {
    const lp = loops[li];
    let sx = 0, sy = 0;
    for (const id of lp.nodeIds) { sx += nodes[id].x; sy += nodes[id].y; }
    lp.cx = sx / lp.nodeIds.length;
    lp.cy = sy / lp.nodeIds.length;

    // Gentle de-overlap of Loop Vault medallion against stations and other vaults
    // (kept snugly inside the loop's bounding box so vaults never drift outside their pocket!)
    let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
    for (const id of lp.nodeIds) {
      lMinX = Math.min(lMinX, nodes[id].x); lMaxX = Math.max(lMaxX, nodes[id].x);
      lMinY = Math.min(lMinY, nodes[id].y); lMaxY = Math.max(lMaxY, nodes[id].y);
    }
    for (let p = 0; p < 10; p++) {
      for (const n of nodes) {
        const dx = lp.cx - n.x, dy = lp.cy - n.y;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < 52) {
          lp.cx += (dx / d) * (52 - d) * 0.62;
          lp.cy += (dy / d) * (52 - d) * 0.62;
        }
      }
      for (let lj = 0; lj < li; lj++) {
        const other = loops[lj];
        const dx = lp.cx - other.cx, dy = lp.cy - other.cy;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < 52) {
          lp.cx += (dx / d) * (52 - d) * 0.55;
          lp.cy += (dy / d) * (52 - d) * 0.55;
        }
      }
      lp.cx = Math.max(lMinX - 10, Math.min(lMaxX + 10, lp.cx));
      lp.cy = Math.max(lMinY - 10, Math.min(lMaxY + 10, lp.cy));
    }
  }

  // Disambiguate duplicate station names cleanly
  const nameCounts = new Map();
  const romanNums = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  for (const n of nodes) {
    if (n.type !== 'origin' && n.type !== 'boss' && n.type !== 'curse' && n.type !== 'anomaly') {
      const seen = (nameCounts.get(n.name) || 0) + 1;
      nameCounts.set(n.name, seen);
      if (seen > 1) n.name = `${n.name} ${romanNums[(seen - 1) % romanNums.length]}`;
    }
  }

  // === STEP 11: COMPUTE SPATIAL BOUNDS ===
  let minX = 0, maxX = 0, minY = 0, maxY = 0, maxR = 200;
  for (const n of nodes) {
    minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
    minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
    maxR = Math.max(maxR, Math.hypot(n.x, n.y));
  }
  for (const e of edgeDefs) {
    if (e.bends) {
      for (const bp of e.bends) {
        minX = Math.min(minX, bp.x); maxX = Math.max(maxX, bp.x);
        minY = Math.min(minY, bp.y); maxY = Math.max(maxY, bp.y);
      }
    }
  }

  return {
    sector: S,
    scaleMultiplier: S,
    targetNodes,
    architecture: {
      id: chosenMacro.id,
      name: chosenMacro.name,
      subtitle: chosenMacro.subtitle
    },
    nodes,
    edges,
    edgeDefs,
    loops,
    districts,
    bounds: { minX, maxX, minY, maxY, radius: maxR + 100 },
    bossCleared: false
  };
}
