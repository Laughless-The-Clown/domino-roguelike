// === FRUTIGER METRO RUN WEB (STELLARIS FOG-OF-WAR, LOOP TREASURES, CURSES, NG+) ===

const CURSE_DEFS = [
  { id: 'minus_discard',   name: 'Rusty Discards',   short: '-1 Discard',   desc: '-1 Discard per node.' },
  { id: 'minus_hand',      name: 'Cramped Hand',     short: '-1 Hand',   desc: '-1 Hand Size.' },
  { id: 'minus_placement', name: 'Heavy Fingers',    short: '-1 Place',  desc: '-1 Tile Placement per wave.' },
  { id: 'tax_reroll',      name: 'Shop Tariff',      short: '+$2 Roll',  desc: '+$2 Shop Reroll cost.' }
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

let mapCam = { x: 0, y: 0, zoom: 1, dragging: false, lastX: 0, lastY: 0, moved: false };
let selectedMapNodeId = null;
let selectedMapLoopId = null;
let hoveredMapNodeId = null;
let mapAnimId = null;

function getEffectiveHandSize() {
  const pen = (state.curses || []).filter(c => c.id === 'minus_hand').length;
  return Math.max(4, (state.handSize || 7) - pen);
}

function getEffectiveDiscards() {
  const pen = (state.curses || []).filter(c => c.id === 'minus_discard').length;
  return Math.max(0, (state.maxDiscards || 2) - pen);
}

function getEffectivePlacements(baseMax = 5) {
  const pen = (state.curses || []).filter(c => c.id === 'minus_placement').length;
  return Math.max(2, baseMax - pen);
}

function getEffectiveRerollBase() {
  const pen = (state.curses || []).filter(c => c.id === 'tax_reroll').length * 2;
  return (state.rerollBaseCost || 4) + pen;
}

// Compute dynamic node target score scaling with Sector + conquered depth + ring distance
function computeNodeTarget(sector, depthIdx, mult = 1.0) {
  const baseScale = Math.pow(2.45, sector - 1);
  const stepScale = Math.pow(1.26, depthIdx);
  const raw = 900 * baseScale * stepScale * mult;
  return Math.round(raw / 50) * 50;
}

// === MODULAR "TEMPLATES-WITHIN-TEMPLATES" SECTOR WEB GENERATOR ===
// Sector 1: ~20-26 nodes (4 wings: 3 modular loop wings + 1 randomized Boss wing)
// Sector 2+: Expands further with extra wings, nested twin-pockets, figure-8s & Districts!
function generateSectorMap(sector = 1) {
  const nodes = [];
  const edges = [];
  const loops = [];
  const districts = [];
  let nextId = 0;

  const pickCurse = () => ({ ...CURSE_DEFS[Math.floor(Math.random() * CURSE_DEFS.length)] });
  const pickAnomaly = () => ({ ...ANOMALY_DEFS[Math.floor(Math.random() * ANOMALY_DEFS.length)] });
  const treasurePool = shuffle(['stamp_vault', 'vault_coin', 'sanctuary', 'forge', 'stamp_vault', 'sanctuary']);
  let treasureCursor = 0;
  const nextTreasure = () => TREASURE_DEFS[treasurePool[treasureCursor++ % treasurePool.length]];

  const maxCurses = sector === 1 ? 2 : Math.min(6, 2 + sector);
  let cursesSpawned = 0;

  const rollNodeMeta = (kindHint = 'any', ring = 1) => {
    let type = kindHint;
    if (type === 'any') {
      const r = Math.random();
      const curseCutoff = sector === 1 ? 0.90 : 0.82;
      type = r < 0.38 ? 'standard' : r < 0.66 ? 'anomaly' : r < curseCutoff ? 'surge' : 'curse';
    }
    if (type === 'curse' && cursesSpawned >= maxCurses) {
      type = Math.random() < 0.5 ? 'surge' : 'anomaly';
    }
    if (type === 'surge') {
      const names = ['Power Surge', 'High-Voltage Surge', 'Overclock Hub', 'Amp Relay'];
      return { type: 'surge', name: names[Math.floor(Math.random() * names.length)], targetMult: 1.32 + Math.min(0.15, ring * 0.03), payout: 6 + sector };
    }
    if (type === 'curse') {
      cursesSpawned++;
      const c = pickCurse();
      return { type: 'curse', name: `Curse: ${c.name}`, targetMult: 1.12, payout: 7 + sector, curse: c };
    }
    if (type === 'anomaly') {
      const a = pickAnomaly();
      return { type: 'anomaly', name: a.name, targetMult: a.id === 'heavy_gravity' ? 1.35 : 1.06, payout: 5 + sector, anomaly: a };
    }
    const stdNames = ['Transit Hub', 'Metro Node', 'Switchboard', 'Relay Station', 'Concourse'];
    return { type: 'standard', name: stdNames[Math.floor(Math.random() * stdNames.length)], targetMult: 1.04, payout: 4 + sector };
  };

  const addNode = (x, y, meta, ring) => {
    const id = nextId++;
    const n = {
      id, x, y,
      type: meta.type || 'standard',
      ring,
      conquered: false,
      name: meta.name || 'Metro Node',
      targetMult: meta.targetMult || 1.0,
      payout: meta.payout || (4 + sector),
      curse: meta.curse || null,
      anomaly: meta.anomaly || null,
      boss: meta.boss || null
    };
    nodes.push(n);
    return n;
  };

  const connect = (a, b) => {
    if (a === b) return;
    if (!edges.some(e => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a))) {
      edges.push([a, b]);
    }
  };

  // Local coordinate helper relative to an anchor node + heading angle
  const placeRel = (anchor, angle, fwd, perp, kindHint, ring) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const px = -sin, py = cos;
    const x = anchor.x + cos * fwd + px * perp;
    const y = anchor.y + sin * fwd + py * perp;
    return addNode(x, y, rollNodeMeta(kindHint, ring), ring);
  };

  // --- SUB-TEMPLATES (Puzzle Pieces that nest inside Wing Templates!) ---

  // Sub-Template A: 3-Node Triangle Loop Pocket (anchor + 2 outer nodes)
  const buildTrianglePocket = (anchor, angle, ring, treasureOverride = null) => {
    const nL = placeRel(anchor, angle, 108,  66, 'any', ring + 1);
    const nR = placeRel(anchor, angle, 108, -66, 'any', ring + 1);
    connect(anchor.id, nL.id);
    connect(anchor.id, nR.id);
    connect(nL.id, nR.id);
    const lp = {
      id: `loop_${loops.length}`,
      cx: (anchor.x + nL.x + nR.x) / 3,
      cy: (anchor.y + nL.y + nR.y) / 3,
      nodeIds: [anchor.id, nL.id, nR.id],
      treasure: treasureOverride || nextTreasure(),
      claimed: false
    };
    loops.push(lp);
    return { tip: nL, altTip: nR, loop: lp };
  };

  // Sub-Template B: 4-Node Diamond Loop Pocket (anchor + L/R + apex)
  const buildDiamondPocket = (anchor, angle, ring, treasureOverride = null) => {
    const nL = placeRel(anchor, angle, 102,  76, Math.random() < 0.5 ? 'surge' : 'standard', ring + 1);
    const nR = placeRel(anchor, angle, 102, -76, 'anomaly', ring + 1);
    const apex = placeRel(anchor, angle, 204, 0, Math.random() < 0.5 ? 'curse' : 'surge', ring + 2);
    connect(anchor.id, nL.id);
    connect(anchor.id, nR.id);
    connect(nL.id, apex.id);
    connect(nR.id, apex.id);
    const lp = {
      id: `loop_${loops.length}`,
      cx: (anchor.x + apex.x) / 2,
      cy: (anchor.y + apex.y) / 2,
      nodeIds: [anchor.id, nL.id, nR.id, apex.id],
      treasure: treasureOverride || nextTreasure(),
      claimed: false
    };
    loops.push(lp);
    return { tip: apex, loop: lp };
  };

  // Sub-Template C: 5-Node Pentagon Loop Pocket (anchor + 4 rim nodes)
  const buildPentagonPocket = (anchor, angle, ring, treasureOverride = null) => {
    const nL1 = placeRel(anchor, angle,  84,  82, 'standard', ring + 1);
    const nR1 = placeRel(anchor, angle,  84, -82, 'anomaly', ring + 1);
    const nL2 = placeRel(anchor, angle, 188,  56, 'surge', ring + 2);
    const nR2 = placeRel(anchor, angle, 188, -56, 'curse', ring + 2);
    connect(anchor.id, nL1.id);
    connect(anchor.id, nR1.id);
    connect(nL1.id, nL2.id);
    connect(nR1.id, nR2.id);
    connect(nL2.id, nR2.id);
    const lp = {
      id: `loop_${loops.length}`,
      cx: (anchor.x + nL1.x + nR1.x + nL2.x + nR2.x) / 5,
      cy: (anchor.y + nL1.y + nR1.y + nL2.y + nR2.y) / 5,
      nodeIds: [anchor.id, nL1.id, nR1.id, nL2.id, nR2.id],
      treasure: treasureOverride || nextTreasure(),
      claimed: false
    };
    loops.push(lp);
    return { tip: nL2, loop: lp };
  };

  // --- WING TEMPLATES (Compose Sub-Templates into Distinct Dungeon Wings!) ---
  const buildWing = (root, angle, templateKind) => {
    const entryCurseChance = sector === 1 ? 0.18 : 0.35;
    const entry = placeRel(root, angle, 128, 0, Math.random() < entryCurseChance ? 'curse' : 'any', 1);
    connect(root.id, entry.id);

    if (templateKind === 'figure_eight') {
      // Nested Template: Inner Diamond Loop -> Shared Apex Bridge -> Outer Triangle Loop!
      const inner = buildDiamondPocket(entry, angle, 1);
      const outer = buildTrianglePocket(inner.tip, angle, 3);
      return { entry, loops: [inner.loop, outer.loop] };
    }
    if (templateKind === 'twin_pockets') {
      // Nested Template: Entry forks into TWO angled Triangle Loops side-by-side!
      const leftGate = placeRel(entry, angle + 0.42, 108, 0, 'any', 2);
      const rightGate = placeRel(entry, angle - 0.42, 108, 0, 'any', 2);
      connect(entry.id, leftGate.id);
      connect(entry.id, rightGate.id);
      const lpA = buildTrianglePocket(leftGate, angle + 0.46, 2);
      const lpB = buildTrianglePocket(rightGate, angle - 0.46, 2);
      return { entry, loops: [lpA.loop, lpB.loop] };
    }
    if (templateKind === 'pentagon_vault') {
      const mid = placeRel(entry, angle, 112, (Math.random() - 0.5) * 34, 'any', 2);
      connect(entry.id, mid.id);
      const pent = buildPentagonPocket(mid, angle, 2);
      return { entry, loops: [pent.loop] };
    }
    // Default: Corridor + Diamond Pocket + optional side-spur node
    const mid = placeRel(entry, angle, 108, (Math.random() - 0.5) * 30, 'any', 2);
    connect(entry.id, mid.id);
    const diam = buildDiamondPocket(mid, angle, 2);
    return { entry, loops: [diam.loop] };
  };

  // --- BOSS WING TEMPLATES ---
  const buildBossWing = (root, angle) => {
    const bossDef = BOSS_BLINDS[Math.floor(Math.random() * BOSS_BLINDS.length)]
      || { id: 'bottleneck', name: 'The Bottleneck', desc: 'Wave stops after Step 3.' };
    const variant = Math.random();
    const entry = placeRel(root, angle, 128, 0, 'standard', 1);
    connect(root.id, entry.id);

    let preBoss;
    if (variant < 0.5) {
      // Split-Choice Approach: Curse Shortcut vs Surge/Anomaly Detour -> Rejoin -> Boss
      const laneA = placeRel(entry, angle, 118,  72, 'curse', 2);
      const laneB = placeRel(entry, angle, 118, -72, 'surge', 2);
      const gate  = placeRel(entry, angle, 232, 0, 'anomaly', 3);
      connect(entry.id, laneA.id);
      connect(entry.id, laneB.id);
      connect(laneA.id, gate.id);
      connect(laneB.id, gate.id);
      preBoss = gate;
    } else {
      // Gauntlet + Side Sanctuary Loop right before the Boss!
      const step2 = placeRel(entry, angle, 118, -22, 'anomaly', 2);
      const step3 = placeRel(step2, angle, 118, 22, 'surge', 3);
      connect(entry.id, step2.id);
      connect(step2.id, step3.id);
      // Optional side Sanctuary pocket off step2
      buildTrianglePocket(step2, angle + 1.05, 2, TREASURE_DEFS.sanctuary);
      preBoss = step3;
    }

    const cos = Math.cos(angle), sin = Math.sin(angle);
    const bossNode = addNode(preBoss.x + cos * 128, preBoss.y + sin * 128, {
      type: 'boss',
      name: `BOSS: ${bossDef.name}`,
      targetMult: 1.72,
      payout: 10 + sector * 2,
      boss: bossDef
    }, 4);
    connect(preBoss.id, bossNode.id);
    return { entry };
  };

  // --- ASSEMBLE FULL SECTOR ---
  const origin = addNode(0, 0, {
    type: 'origin',
    name: `Sector ${sector} Origin`,
    targetMult: 1.0,
    payout: 3 + sector
  }, 0);

  // Sector 1: 3 total wings (2 Loop Wings + 1 Boss Wing -> ~14-17 nodes, max 2 Curses!)
  // Sector 2+: 4-6 total wings -> ~22-38 nodes!
  const numLoopWings = Math.min(5, 1 + sector);
  const totalWings = numLoopWings + 1;
  const bossWingIdx = Math.floor(Math.random() * totalWings);
  const baseRot = Math.random() * Math.PI * 2;
  const wingTemplates = sector === 1
    ? shuffle(['diamond_corridor', 'pentagon_vault', 'figure_eight'])
    : shuffle(['figure_eight', 'pentagon_vault', 'diamond_corridor', 'twin_pockets', 'pentagon_vault']);

  const wingEntries = [];
  let wingTplCursor = 0;

  for (let w = 0; w < totalWings; w++) {
    const jitter = (Math.random() - 0.5) * 0.16;
    const angle = baseRot + (w * Math.PI * 2) / totalWings + jitter;
    if (w === bossWingIdx) {
      const bw = buildBossWing(origin, angle);
      wingEntries.push(bw.entry);
    } else {
      const tpl = wingTemplates[wingTplCursor++ % wingTemplates.length];
      const wing = buildWing(origin, angle, tpl);
      wingEntries.push(wing.entry);
      if (wing.loops.length >= 2) {
        districts.push({
          id: `dist_${districts.length}`,
          name: `Sector ${sector} Wing District`,
          loopIds: wing.loops.map(l => l.id),
          claimed: false,
          rewardText: '+$18 & Cleanse 1 Curse!'
        });
      }
    }
  }

  // Add 1–2 cross-wing transit bridges between adjacent wing entries for PoE-style routing!
  const bridgeCount = Math.min(wingEntries.length - 1, sector);
  for (let b = 0; b < bridgeCount; b++) {
    const a = wingEntries[b];
    const next = wingEntries[(b + 1) % wingEntries.length];
    if (a && next) connect(a.id, next.id);
  }

  // Guarantee at least 1 District across any 2 loops if none formed from a nested wing
  if (districts.length === 0 && loops.length >= 2) {
    districts.push({
      id: 'dist_alpha',
      name: `Sector ${sector} Prime District`,
      loopIds: loops.slice(0, 2).map(l => l.id),
      claimed: false,
      rewardText: '+$18 & Cleanse 1 Curse!'
    });
  }

  // Gentle overlap-relaxation pass so nodes never collide on the canvas
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 1; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.hypot(dx, dy) || 1;
        const minGap = 78;
        if (dist < minGap) {
          const push = (minGap - dist) * 0.5;
          const nx = dx / dist, ny = dy / dist;
          nodes[i].x -= nx * push; nodes[i].y -= ny * push;
          nodes[j].x += nx * push; nodes[j].y += ny * push;
        }
      }
    }
  }
  // Re-center loop treasure markers to the exact centroid of their relaxed loop nodes
  for (const lp of loops) {
    let sx = 0, sy = 0;
    for (const id of lp.nodeIds) { sx += nodes[id].x; sy += nodes[id].y; }
    lp.cx = sx / lp.nodeIds.length;
    lp.cy = sy / lp.nodeIds.length;
  }

  return { sector, nodes, edges, loops, districts, bossCleared: false };
}

// === STELLARIS-STYLE FOG OF WAR (1-HOP UNLOCKED, 2-HOP SCOUTED, >2 HIDDEN) ===
function computeNodeVisibility(map) {
  const vis = new Map();
  const adj = new Map();
  for (const n of map.nodes) adj.set(n.id, []);
  for (const [a, b] of map.edges) {
    adj.get(a).push(b);
    adj.get(b).push(a);
  }

  const conquered = map.nodes.filter(n => n.conquered);
  if (conquered.length === 0) {
    // Only Origin is unlocked at start, its neighbors are scouted!
    vis.set(0, { state: 'unlocked', dist: 0 });
    for (const nb of adj.get(0)) vis.set(nb, { state: 'scouted', dist: 1 });
    for (const n of map.nodes) if (!vis.has(n.id)) vis.set(n.id, { state: 'hidden', dist: 99 });
    return vis;
  }

  const dist = new Map();
  const q = [];
  for (const c of conquered) { dist.set(c.id, 0); q.push(c.id); }
  while (q.length > 0) {
    const cur = q.shift();
    const d = dist.get(cur);
    for (const nb of adj.get(cur)) {
      if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
    }
  }

  for (const n of map.nodes) {
    const d = dist.has(n.id) ? dist.get(n.id) : 99;
    if (d === 0) vis.set(n.id, { state: 'conquered', dist: 0 });
    else if (d === 1) vis.set(n.id, { state: 'unlocked', dist: 1 });
    else if (d === 2) vis.set(n.id, { state: 'scouted', dist: 2 });
    else vis.set(n.id, { state: 'hidden', dist: d });
  }
  return vis;
}

// === TREASURE & REWARD APPLICATION ===
function applyTreasureReward(treasure) {
  if (treasure.id === 'sanctuary') {
    if (state.curses.length > 0) {
      const removed = state.curses.shift();
      return `Cleansed Curse: ${removed.name} (${removed.short})!`;
    }
    state.money += 12;
    return 'Uncursed Blessing: +$12!';
  }
  if (treasure.id === 'stamp_vault') {
    const res = awardStamp(1);
    if (res.awarded > 0) {
      state.money += 6;
      if (res.completedNow && res.reward) {
        return {
          text: `+1 Free Stamp (${res.newStamps}/${res.needed}) & +$6!`,
          stampCompletedReward: res.reward
        };
      }
      return `+1 Free Stamp (${res.newStamps}/${res.needed} toward ${res.reward?.name || 'Prize'}) & +$6!`;
    }
    state.money += 12;
    return 'Stamp Card Full Bonus: +$12!';
  }
  if (treasure.id === 'vault_coin') {
    if (state.coins.length < state.maxCoinSlots) {
      const rares = pickEligibleCoins(1);
      const preMods = ['weighted', 'weighted_tails', 'magnetic', 'polarized'];
      const mod = preMods[Math.floor(Math.random() * preMods.length)];
      if (rares.length > 0) {
        state.coins.push(cloneCoin(rares[0], mod));
        return `Found Modified Coin: ${rares[0].name} (${mod.replace('_', ' ').toUpperCase()})!`;
      }
    }
    state.money += 12;
    return 'Vault Gold: +$12!';
  }
  if (treasure.id === 'forge') {
    if (!state.pendingForge) state.pendingForge = { upgrades: [] };
    const rolled = createMasterForgeUpgrades(2);
    state.pendingForge.upgrades.push(...rolled);
    state.money += 6;
    return `Master Forge unlocked! +$6 & ${rolled.length} Tile Forge upgrades ready — pick your tiles or skip.`;
  }
  return '+$10!';
}

// === PLAYER-CONTROLLED VICTORY & PAYOUT FLOW ===
function showVictoryDock() {
  document.body.classList.add('victory-ready');
  const dock = document.getElementById('victory-dock');
  if (dock) dock.classList.add('show');
}

function hideVictoryDock() {
  document.body.classList.remove('victory-ready');
  const dock = document.getElementById('victory-dock');
  if (dock) dock.classList.remove('show');
}

function resolveNodeVictory() {
  const node = state.activeNode;
  if (!node) return;
  node.conquered = true;
  state.nodesCleared = (state.nodesCleared || 0) + 1;

  // Payout breakdown
  const clearPay = node.payout || 4;
  const maxTurns = node.anomaly?.id === 'short_fuse' ? 2 : 3;
  const unusedTurns = Math.max(0, maxTurns - state.turn);
  const earlyPay = unusedTurns * 2;
  const preNodeBank = typeof state.nodeStartMoney === 'number' ? state.nodeStartMoney : state.money;
  const interest = Math.min(state.interestCap, Math.floor(preNodeBank / 5));
  const totalPay = clearPay + earlyPay + interest;
  state.money += totalPay;

  // Attach Curse if Curse Gate
  let gainedCurse = null;
  if (node.curse) {
    state.curses.push({ ...node.curse });
    gainedCurse = node.curse;
  }

  // Check Loop-Pocket Treasures
  state.pendingForge = null;
  const unlockedRewards = [];
  for (const lp of state.map.loops) {
    if (!lp.claimed && lp.nodeIds.every(id => state.map.nodes[id].conquered)) {
      lp.claimed = true;
      const result = applyTreasureReward(lp.treasure);
      const msg = typeof result === 'string' ? result : result.text;
      unlockedRewards.push({
        title: `${lp.treasure.icon} LOOP TREASURE: ${lp.treasure.name.toUpperCase()}`,
        detail: msg,
        isForge: lp.treasure.id === 'forge'
      });
      if (result && typeof result === 'object' && result.stampCompletedReward) {
        const sr = result.stampCompletedReward;
        unlockedRewards.push({
          title: `★ STAMP CARD COMPLETE: ${sr.name.toUpperCase()}! ★`,
          detail: sr.desc
        });
      }
    }
  }

  // Check Multi-Loop Districts
  for (const dist of state.map.districts) {
    if (!dist.claimed && dist.loopIds.every(lid => state.map.loops.find(l => l.id === lid)?.claimed)) {
      dist.claimed = true;
      state.money += 18;
      let cleanseTxt = '';
      if (state.curses.length > 0) {
        const rem = state.curses.shift();
        cleanseTxt = ` Cleansed ${rem.name}!`;
      }
      unlockedRewards.push({ title: `★ DISTRICT COMPLETE: ${dist.name.toUpperCase()} ★`, detail: `+$18 Grand Jackpot!${cleanseTxt}` });
    }
  }

  // Check Sector Boss Clear (NG+!)
  const bossCleared = node.type === 'boss';
  if (bossCleared) state.map.bossCleared = true;

  // Refresh Shop stock after every node clear!
  refreshShopStock();
  state.shopFresh = true;

  state.lastPayout = {
    nodeName: node.name,
    clearPay, earlyPay, interest, totalPay,
    gainedCurse, unlockedRewards, bossCleared
  };

  // Let player admire their domino board & collage first — NO forced jump!
  showVictoryDock();
}

let payoutTallyToken = 0;

window.openPayoutScreen = (skipTally = false) => {
  hideVictoryDock();
  const p = state.lastPayout;
  if (!p) { openMapScreen(); return; }
  const myToken = ++payoutTallyToken;
  const startBank = Math.max(0, state.money - p.totalPay);
  const forgeUpgrades = state.pendingForge?.upgrades || [];
  const forgeRemaining = forgeUpgrades.filter(u => u.status === 'pending').length;
  const forgeApplied = forgeUpgrades.filter(u => u.status === 'applied').length;
  const forgeSkipped = forgeUpgrades.filter(u => u.status === 'skipped').length;
  document.body.classList.add('in-shop');
  const modal = document.getElementById('modal-body');
  modal.innerHTML = `
    <div class="payout-modal-card">
      <div class="shop-title" style="font-size:26px;text-align:center;">
        ${p.bossCleared ? `★ SECTOR ${state.sector} BOSS DEFEATED! ★` : `★ NODE CLEARED: ${p.nodeName.toUpperCase()} ★`}
      </div>
      <div class="payout-lines">
        <div id="pl-clear" class="payout-line ${skipTally ? 'shown' : ''}"><span>Node Clear Reward</span><strong id="pv-clear">+$${skipTally ? p.clearPay : 0}</strong></div>
        <div id="pl-early" class="payout-line ${skipTally ? 'shown' : ''}"><span>Early Clear Bonus</span><strong id="pv-early">+$${skipTally ? p.earlyPay : 0}</strong></div>
        <div id="pl-int" class="payout-line ${skipTally ? 'shown' : ''}"><span>Bank Interest (cap $${state.interestCap})</span><strong id="pv-int">+$${skipTally ? p.interest : 0}</strong></div>
        <div id="pl-total" class="payout-line total ${skipTally ? 'shown' : ''}">
          <span>TOTAL EARNED (Bank: $<span id="pv-bank">${skipTally ? state.money : startBank}</span>)</span>
          <strong id="pv-total">+$${skipTally ? p.totalPay : 0}</strong>
        </div>
      </div>

      ${p.gainedCurse ? `
        <div class="reward-banner-box curse-box payout-extra ${skipTally ? 'shown' : ''}">
          <div style="font-size:13px;font-weight:900;color:#ff8aa6;">☠ CURSE ATTACHED: ${p.gainedCurse.name.toUpperCase()} (${p.gainedCurse.short})</div>
          <div style="font-size:12px;color:#ffd9e2;">${p.gainedCurse.desc}</div>
        </div>
      ` : ''}

      ${p.unlockedRewards.map(r => {
        if (r.isForge) {
          const detailText = forgeRemaining > 0
            ? `+$6 earned! ${forgeRemaining} Tile Forge upgrade${forgeRemaining === 1 ? '' : 's'} ready — pick your tiles or skip.`
            : `+$6 earned! Forged ${forgeApplied} tile${forgeApplied === 1 ? '' : 's'}${forgeSkipped > 0 ? ` (${forgeSkipped} skipped)` : ''}.`;
          return `
            <div class="reward-banner-box payout-extra ${skipTally ? 'shown' : ''}">
              <div style="font-size:14px;font-weight:900;color:#ffe24a;">${r.title}</div>
              <div style="font-size:13px;font-weight:800;color:#fff;">${detailText}</div>
              ${forgeRemaining > 0
                ? `<button class="gold" style="margin-top:8px;padding:10px 18px;font-size:13px;" onclick="openMasterForgeScreen()">⚒ OPEN TILE FORGE (${forgeRemaining} LEFT)</button>`
                : `<div style="margin-top:6px;font-size:11.5px;font-weight:900;color:#c6ff00;letter-spacing:0.05em;">✓ TILE FORGE COMPLETE</div>`
              }
            </div>
          `;
        }
        return `
          <div class="reward-banner-box payout-extra ${skipTally ? 'shown' : ''}">
            <div style="font-size:14px;font-weight:900;color:#ffe24a;">${r.title}</div>
            <div style="font-size:13px;font-weight:800;color:#fff;">${r.detail}</div>
          </div>
        `;
      }).join('')}

      <div class="payout-actions">
        <button class="purple" style="padding:14px;font-size:14px;" onclick="openShopFromMap()">★ BOUTIQUE SHOP (NEW STOCK!)</button>
        ${p.bossCleared
          ? `<button class="primary" style="padding:14px;font-size:14px;" onclick="enterNextSector()">★ ENTER SECTOR ${state.sector + 1} →</button>`
          : `<button class="primary" style="padding:14px;font-size:14px;" onclick="openMapScreen()">✦ RETURN TO METRO WEB →</button>`
        }
      </div>
    </div>
  `;
  document.getElementById('overlay').classList.add('show');
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
  renderCoins();
  if (skipTally) return;

  // Animated cash-register tally sequence!
  (async function runPayoutTally() {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const popEl = (el) => {
      if (!el) return;
      el.classList.remove('tick-pop');
      void el.offsetWidth;
      el.classList.add('tick-pop');
    };
    const totalEl = document.getElementById('pv-total');
    const bankEl = document.getElementById('pv-bank');
    const totalRow = document.getElementById('pl-total');
    let runningTotal = 0;
    let tickStep = 0;

    const rows = [
      { rowId: 'pl-clear', valId: 'pv-clear', amount: p.clearPay },
      { rowId: 'pl-early', valId: 'pv-early', amount: p.earlyPay },
      { rowId: 'pl-int',   valId: 'pv-int',   amount: p.interest }
    ];

    if (totalRow) totalRow.classList.add('shown');
    await wait(160);

    for (const r of rows) {
      if (myToken !== payoutTallyToken) return;
      const rowEl = document.getElementById(r.rowId);
      const valEl = document.getElementById(r.valId);
      if (rowEl) rowEl.classList.add('shown');
      if (r.amount <= 0) {
        await wait(150);
        continue;
      }
      const stepDelay = Math.max(38, Math.min(95, Math.floor(320 / r.amount)));
      for (let k = 1; k <= r.amount; k++) {
        if (myToken !== payoutTallyToken) return;
        runningTotal++;
        if (valEl) { valEl.textContent = `+$${k}`; popEl(valEl); }
        if (totalEl) { totalEl.textContent = `+$${runningTotal}`; popEl(totalEl); }
        if (bankEl) bankEl.textContent = `${startBank + runningTotal}`;
        AudioFX.cashTick(tickStep++);
        await wait(stepDelay);
      }
      await wait(130);
    }

    if (myToken !== payoutTallyToken) return;
    if (totalEl) {
      totalEl.textContent = `+$${p.totalPay}`;
      totalEl.classList.add('slam');
    }
    if (bankEl) bankEl.textContent = `${state.money}`;
    AudioFX.scoreSlam();

    const extras = document.querySelectorAll('.payout-extra');
    for (const ex of extras) {
      if (myToken !== payoutTallyToken) return;
      await wait(160);
      ex.classList.add('shown');
      AudioFX.bagOpen();
    }
  })();
};

window.enterNextSector = () => {
  state.sector++;
  state.map = generateSectorMap(state.sector);
  rollSectorStampCard();
  selectedMapNodeId = 0;
  mapCam = { x: 0, y: 0, zoom: 1, dragging: false, lastX: 0, lastY: 0, moved: false };
  openMapScreen();
};

// === OPEN / CLOSE METRO WEB MAP SCREEN ===
window.openMapScreen = () => {
  payoutTallyToken++;
  hideVictoryDock();
  hideCoinTooltip();
  document.getElementById('overlay').classList.remove('show');
  document.body.classList.remove('in-shop', 'wave-active');
  document.body.classList.add('in-map');
  document.getElementById('map-screen').classList.add('show');
  syncTheme();

  // Start clean with no pop-up bubble until the player clicks a node or treasure!
  selectedMapNodeId = null;
  selectedMapLoopId = null;
  hoveredMapNodeId = null;
  closeNodeBubble(true);

  updateMapHUD();
  resizeMapCanvas();
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && MobilePlatform.isCompactLayout() && mapCam.zoom === 1 && mapCam.x === 0 && mapCam.y === 0) {
    mapCam.zoom = MobilePlatform.getMapInitialZoom();
  }
  startMapLoop();
};

function closeMapScreen() {
  document.body.classList.remove('in-map');
  document.getElementById('map-screen').classList.remove('show');
  if (mapAnimId) { cancelAnimationFrame(mapAnimId); mapAnimId = null; }
}

function updateMapHUD() {
  const sectorEl = document.getElementById('map-sector-title');
  if (sectorEl) sectorEl.textContent = `★ SECTOR ${state.sector} · METRO WEB ★`;
  const bankEl = document.getElementById('map-bank-pill');
  if (bankEl) bankEl.textContent = `$${state.money}`;

  const bagCountEl = document.getElementById('map-bag-count');
  if (bagCountEl) bagCountEl.textContent = String(state.masterBag.length);

  const shopBtn = document.getElementById('btn-map-shop');
  if (shopBtn) shopBtn.classList.toggle('has-fresh', !!state.shopFresh);

  const statsEl = document.getElementById('map-stats-row');
  if (statsEl) {
    const cleared = state.map.nodes.filter(n => n.conquered).length;
    const total = state.map.nodes.length;
    const curseHtml = state.curses.map(c =>
      `<span class="map-chip curse" title="${c.desc}">☠ ${c.short}</span>`
    ).join('');
    const sc = state.stampCard;
    const stampChipHtml = sc && sc.reward
      ? `<span class="map-chip" style="border-color:${sc.completed ? '#c6ff00' : '#ffd400'};color:${sc.completed ? '#c6ff00' : '#ffe24a'};" title="${sc.reward.name}: ${sc.reward.desc}">★ STAMPS ${sc.stamps}/${sc.needed}${sc.completed ? ' ✓' : ` · ${sc.reward.name}`}</span>`
      : '';
    const bp = state.baseTilePip ?? 3;
    const baseChipHtml = bp !== 3
      ? `<span class="map-chip" style="border-color:#00e5ff;color:#6ae2ff;">BASE: ${bp}-${bp}</span>`
      : '';
    statsEl.innerHTML = `
      <span class="map-chip">NODES: ${cleared}/${total}</span>
      <span class="map-chip">BAG: ${state.masterBag.length}</span>
      <span class="map-chip">HAND: ${getEffectiveHandSize()} · DISCARD: ${getEffectiveDiscards()}</span>
      ${baseChipHtml}
      ${stampChipHtml}
      ${curseHtml}
    `;
  }

  renderCoins();
  updateNodeBriefing();
}

let bubbleCloseTimer = null;

function positionNodeBubbleAt(wx, wy, radius = 36) {
  const card = document.getElementById('node-briefing');
  if (!card) return;
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && window.innerWidth <= 768) {
    card.classList.remove('side-left');
    card.style.left = '';
    card.style.top = '';
    return;
  }
  const p = mapWorldToScreen(wx, wy);
  const cardW = 304;
  const cardH = card.offsetHeight || 190;
  const gap = radius * mapCam.zoom;

  let placeLeft = false;
  let left = p.x + gap;
  if (left + cardW > window.innerWidth - 16) {
    placeLeft = true;
    left = p.x - gap - cardW;
  }
  left = Math.max(14, Math.min(window.innerWidth - cardW - 14, left));
  let top = p.y - cardH / 2;
  top = Math.max(96, Math.min(window.innerHeight - cardH - 58, top));

  card.classList.toggle('side-left', placeLeft);
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function positionNodeBubble(node) {
  if (!node) return;
  positionNodeBubbleAt(node.x, node.y, node.type === 'boss' ? 44 : 36);
}

function closeNodeBubble(instant = false) {
  const card = document.getElementById('node-briefing');
  if (!card) return;
  if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
  if (instant || !card.classList.contains('pop-open')) {
    card.classList.remove('pop-open', 'pop-close');
    card.style.display = 'none';
    return;
  }
  AudioFX.popUp(false);
  card.classList.remove('pop-open');
  card.classList.add('pop-close');
  bubbleCloseTimer = setTimeout(() => {
    card.classList.remove('pop-close');
    card.style.display = 'none';
  }, 180);
}

function updateNodeBriefing(animatePop = false) {
  const card = document.getElementById('node-briefing');
  if (!card || !state.map) return;

  // Treasure Loop Pop-Up Bubble!
  if (selectedMapLoopId !== null) {
    const lp = state.map.loops.find(l => l.id === selectedMapLoopId);
    if (!lp) { closeNodeBubble(true); return; }
    const doneCount = lp.nodeIds.filter(id => state.map.nodes[id].conquered).length;
    card.innerHTML = `
      <div class="nb-header">
        <span class="nb-type-pill boss">LOOP TREASURE</span>
        <span style="font-size:10.5px;font-weight:900;color:${lp.claimed ? '#c6ff00' : '#ffd400'};">${lp.claimed ? 'CLAIMED ✓' : `${doneCount}/${lp.nodeIds.length} NODES`}</span>
      </div>
      <div class="nb-name">${lp.treasure.icon} ${lp.treasure.name}</div>
      <div class="nb-rule boss">${lp.treasure.desc}</div>
      <div style="font-size:11px;font-weight:800;color:var(--muted);">
        ${lp.claimed ? 'Reward already collected.' : `Clear all ${lp.nodeIds.length} nodes around this loop to claim.`}
      </div>
    `;
    if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
    card.style.display = 'flex';
    positionNodeBubbleAt(lp.cx, lp.cy, 40);
    if (animatePop) {
      card.classList.remove('pop-open', 'pop-close');
      void card.offsetWidth;
      card.classList.add('pop-open');
      AudioFX.popUp(true);
    }
    return;
  }

  if (selectedMapNodeId === null) {
    closeNodeBubble(!animatePop);
    return;
  }
  const vis = computeNodeVisibility(state.map);
  const node = state.map.nodes.find(n => n.id === selectedMapNodeId);
  if (!node || vis.get(node.id)?.state === 'hidden') {
    closeNodeBubble(true);
    return;
  }
  const st = vis.get(node.id).state;
  const target = computeNodeTarget(state.sector, state.nodesCleared || 0, node.targetMult);
  let ruleHtml = '';
  if (node.curse) ruleHtml = `<div class="nb-rule curse">☠ On clear: ${node.curse.desc}</div>`;
  else if (node.anomaly) ruleHtml = `<div class="nb-rule anomaly">✦ ${node.anomaly.desc}</div>`;
  else if (node.boss) ruleHtml = `<div class="nb-rule boss">♛ ${node.boss.desc}</div>`;
  else if (node.type === 'surge') ruleHtml = `<div class="nb-rule">⚡ ${Math.round(node.targetMult * 100)}% target score · bigger payout.</div>`;

  const btnHtml = st === 'unlocked'
    ? `<button class="primary" style="width:100%;padding:11px;font-size:13px;" onclick="launchMapNode(${node.id})">LAUNCH NODE →</button>`
    : st === 'conquered'
    ? `<button disabled style="width:100%;">CONQUERED ✓</button>`
    : `<button disabled style="width:100%;">SCOUTED · CONQUER ADJACENT NODE FIRST</button>`;

  card.innerHTML = `
    <div class="nb-header">
      <span class="nb-type-pill ${node.type}">${node.type}</span>
      <span style="font-size:10.5px;font-weight:900;color:var(--muted);text-transform:uppercase;">${st}</span>
    </div>
    <div class="nb-name">${node.name}</div>
    <div class="nb-stats">
      <div class="nb-stat"><span>TARGET SCORE</span><strong>${target.toLocaleString()}</strong></div>
      <div class="nb-stat pay"><span>PAYOUT</span><strong>+$${node.payout}</strong></div>
    </div>
    ${ruleHtml}
    ${btnHtml}
  `;

  if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
  card.style.display = 'flex';
  positionNodeBubble(node);
  if (animatePop) {
    card.classList.remove('pop-open', 'pop-close');
    void card.offsetWidth;
    card.classList.add('pop-open');
    AudioFX.popUp(true);
  }
}

window.launchMapNode = (nodeId) => {
  const node = state.map.nodes.find(n => n.id === nodeId);
  if (!node) return;
  const vis = computeNodeVisibility(state.map);
  if (vis.get(node.id)?.state !== 'unlocked') return;
  closeMapScreen();
  startNodeEncounter(node);
};

// === INTERACTIVE FRUTIGER METRO STAR-MAP CANVAS ===
function resizeMapCanvas() {
  const mc = document.getElementById('map-canvas');
  if (!mc) return;
  mc.width = mc.clientWidth;
  mc.height = mc.clientHeight;
}

function mapWorldToScreen(wx, wy) {
  const mc = document.getElementById('map-canvas');
  return {
    x: mc.width / 2 + mapCam.x + wx * mapCam.zoom,
    y: mc.height / 2 + mapCam.y + wy * mapCam.zoom
  };
}

function drawMapCanvas() {
  const mc = document.getElementById('map-canvas');
  if (!mc || !state.map) return;
  const g = mc.getContext('2d');
  const w = mc.width, h = mc.height;
  g.clearRect(0, 0, w, h);

  // Subtle rotating Frutiger sunburst behind the star-map (inherits previous non-boss node's color!)
  const noMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  const t = noMotion ? 0 : performance.now() * 0.001;
  const mapPal = THEME_PALETTES[getActiveThemeKey()] || THEME_PALETTES.blue;
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(t * 0.04);
  g.fillStyle = mapPal.ray || 'rgba(0, 208, 255, 0.06)';
  const rayR = Math.hypot(w, h) * 0.75;
  for (let i = 0; i < 16; i++) {
    const a1 = (i * 2 * Math.PI) / 16;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rayR, a1, a1 + Math.PI / 16); g.closePath(); g.fill();
  }
  g.restore();

  // Playful Dynamic Halftone Motifs behind the Metro Web transit lines
  if (typeof drawCanvasHalftones === 'function') {
    drawCanvasHalftones(g, w, h, mapPal, t, noMotion, 'map');
  }

  const vis = computeNodeVisibility(state.map);

  // 1. Draw Transit Tracks & Stellaris Fog-of-War Trails
  for (const [aId, bId] of state.map.edges) {
    const a = state.map.nodes[aId], b = state.map.nodes[bId];
    const va = vis.get(aId).state, vb = vis.get(bId).state;
    if (va === 'hidden' && vb === 'hidden') continue;

    const pa = mapWorldToScreen(a.x, a.y);
    const pb = mapWorldToScreen(b.x, b.y);
    g.save();
    if (va === 'hidden' || vb === 'hidden') {
      // Stellaris-style trailing dashed line into the unknown!
      const known = va === 'hidden' ? pb : pa;
      const unk = va === 'hidden' ? pa : pb;
      const midX = known.x + (unk.x - known.x) * 0.55;
      const midY = known.y + (unk.y - known.y) * 0.55;
      g.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      g.lineWidth = 2.5;
      g.setLineDash([6, 7]);
      g.beginPath(); g.moveTo(known.x, known.y); g.lineTo(midX, midY); g.stroke();
      g.setLineDash([]);
    } else if (va === 'conquered' && vb === 'conquered') {
      g.strokeStyle = '#06080d'; g.lineWidth = 9;
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      g.strokeStyle = '#c6ff00'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
    } else if (va === 'unlocked' || vb === 'unlocked') {
      g.strokeStyle = '#06080d'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
    } else {
      g.strokeStyle = 'rgba(255, 255, 255, 0.52)'; g.lineWidth = 2.5; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      g.setLineDash([]);
    }
    g.restore();
  }

  // 2. Draw Loop-Pocket Treasure Markers in the Center of Each Loop!
  for (const lp of state.map.loops) {
    const anyVisible = lp.nodeIds.some(id => vis.get(id).state !== 'hidden');
    if (!anyVisible) continue;
    const p = mapWorldToScreen(lp.cx, lp.cy);
    const doneCount = lp.nodeIds.filter(id => state.map.nodes[id].conquered).length;
    const pulse = 1 + Math.sin(t * 3.5) * 0.08;
    g.save();
    g.translate(p.x, p.y);
    g.scale(pulse, pulse);
    g.beginPath();
    g.arc(0, 0, 26 * mapCam.zoom, 0, Math.PI * 2);
    g.fillStyle = lp.claimed ? 'rgba(18, 28, 48, 0.78)' : 'rgba(12, 18, 36, 0.52)';
    g.fill();
    g.strokeStyle = lp.claimed ? '#c6ff00' : '#ffd400';
    g.lineWidth = 3;
    g.setLineDash(lp.claimed ? [] : [5, 4]);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = lp.claimed ? '#c6ff00' : '#ffd400';
    g.font = `900 ${Math.round(18 * mapCam.zoom)}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lp.claimed ? '✓' : lp.treasure.icon, 0, -2);
    g.font = `900 ${Math.round(9.5 * mapCam.zoom)}px "Trebuchet MS", sans-serif`;
    g.fillStyle = '#ffffff';
    g.fillText(lp.claimed ? 'CLAIMED' : `${doneCount}/${lp.nodeIds.length}`, 0, 16 * mapCam.zoom);
    g.restore();
  }

  // 3. Draw Nodes (Conquered, Unlocked Frontier, Scouted, & Boss Radar Pings!)
  const typeColors = {
    origin: '#00e5ff', standard: '#67d8ff', surge: '#b8ff1a',
    curse: '#ff245b', anomaly: '#c078ff', boss: '#ffd400'
  };
  const typeIcons = {
    origin: '◎', standard: '●', surge: '⚡', curse: '☠', anomaly: '✦', boss: '♛'
  };

  for (const n of state.map.nodes) {
    const info = vis.get(n.id);
    const p = mapWorldToScreen(n.x, n.y);

    // Boss radar ping when hidden but within 3 hops!
    if (info.state === 'hidden') {
      if (n.type === 'boss' && info.dist <= 3) {
        const rad = (20 + ((t * 36) % 42)) * mapCam.zoom;
        g.save();
        g.strokeStyle = `rgba(255, 34, 78, ${1 - ((t * 36) % 42) / 42})`;
        g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255, 34, 78, 0.7)';
        g.font = '900 11px "Trebuchet MS", sans-serif';
        g.textAlign = 'center';
        g.fillText('♛ BOSS SIGNAL', p.x, p.y - 14);
        g.restore();
      }
      continue;
    }

    const col = typeColors[n.type] || '#00d0ff';
    const isSel = n.id === selectedMapNodeId || n.id === hoveredMapNodeId;
    const baseR = (n.type === 'boss' ? 28 : 21) * mapCam.zoom;

    g.save();
    g.translate(p.x, p.y);
    if (info.state === 'scouted') g.globalAlpha = 0.55;

    // Pulsing frontier ring on unlocked nodes!
    if (info.state === 'unlocked') {
      const pr = baseR + (5 + Math.sin(t * 5) * 4) * mapCam.zoom;
      g.strokeStyle = isSel ? '#ffffff' : col;
      g.lineWidth = isSel ? 4 : 2.5;
      g.setLineDash([7, 5]);
      g.beginPath(); g.arc(0, 0, pr, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }

    // Concentric Frutiger Target Node
    g.beginPath(); g.arc(0, 0, baseR, 0, Math.PI * 2);
    g.fillStyle = '#06080d'; g.fill();
    g.beginPath(); g.arc(0, 0, baseR * 0.82, 0, Math.PI * 2);
    g.fillStyle = info.state === 'conquered' ? '#1e2c42' : col; g.fill();
    g.beginPath(); g.arc(0, 0, baseR * 0.56, 0, Math.PI * 2);
    g.fillStyle = '#080b12'; g.fill();

    // Center Glyph
    g.fillStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
    g.font = `900 ${Math.round(baseR * 0.72)}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(info.state === 'conquered' ? '✓' : (typeIcons[n.type] || '●'), 0, 1);

    // Compact label below unlocked/boss nodes
    if (info.state === 'unlocked' || isSel) {
      g.fillStyle = '#ffffff';
      g.font = `900 ${Math.round(10.5 * mapCam.zoom)}px "Trebuchet MS", sans-serif`;
      g.fillText(n.name, 0, baseR + 13 * mapCam.zoom);
    }
    g.restore();
  }
  // Keep Pop-Up Video bubble pinned cleanly to the selected node or treasure during pan/zoom!
  if (selectedMapLoopId !== null) {
    const selLoop = state.map.loops.find(l => l.id === selectedMapLoopId);
    if (selLoop) positionNodeBubbleAt(selLoop.cx, selLoop.cy, 40);
  } else if (selectedMapNodeId !== null) {
    const selNode = state.map.nodes.find(n => n.id === selectedMapNodeId);
    if (selNode) positionNodeBubble(selNode);
  }
}

function startMapLoop() {
  if (mapAnimId) cancelAnimationFrame(mapAnimId);
  const tick = () => {
    if (!document.body.classList.contains('in-map')) return;
    drawMapCanvas();
    mapAnimId = requestAnimationFrame(tick);
  };
  mapAnimId = requestAnimationFrame(tick);
}

function bindMapInputs() {
  const mc = document.getElementById('map-canvas');
  if (!mc) return;

  const findNodeAt = (sx, sy) => {
    if (!state.map) return null;
    const vis = computeNodeVisibility(state.map);
    for (const n of state.map.nodes) {
      if (vis.get(n.id).state === 'hidden') continue;
      const p = mapWorldToScreen(n.x, n.y);
      const hitR = (n.type === 'boss' ? 32 : 25) * mapCam.zoom;
      if (Math.hypot(p.x - sx, p.y - sy) <= hitR) return n;
    }
    return null;
  };

  const findLoopAt = (sx, sy) => {
    if (!state.map) return null;
    const vis = computeNodeVisibility(state.map);
    for (const lp of state.map.loops) {
      if (!lp.nodeIds.some(id => vis.get(id).state !== 'hidden')) continue;
      const p = mapWorldToScreen(lp.cx, lp.cy);
      if (Math.hypot(p.x - sx, p.y - sy) <= 30 * mapCam.zoom) return lp;
    }
    return null;
  };

  mc.addEventListener('mousedown', (e) => {
    mapCam.dragging = true; mapCam.moved = false;
    mapCam.lastX = e.clientX; mapCam.lastY = e.clientY;
  });
  window.addEventListener('mouseup', () => { mapCam.dragging = false; });
  mc.addEventListener('mousemove', (e) => {
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (mapCam.dragging) {
      const dx = e.clientX - mapCam.lastX, dy = e.clientY - mapCam.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) mapCam.moved = true;
      mapCam.x += dx; mapCam.y += dy;
      mapCam.lastX = e.clientX; mapCam.lastY = e.clientY;
      return;
    }
    const hit = findNodeAt(sx, sy);
    const hitLoop = hit ? null : findLoopAt(sx, sy);
    const newHov = hit ? hit.id : null;
    if (newHov !== hoveredMapNodeId) hoveredMapNodeId = newHov;
    mc.style.cursor = (hit || hitLoop) ? 'pointer' : 'grab';
  });
  mc.addEventListener('click', (e) => {
    if (mapCam.moved) return;
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const hit = findNodeAt(sx, sy);
    if (hit) {
      selectedMapLoopId = null;
      selectedMapNodeId = hit.id;
      updateNodeBriefing(true);
      return;
    }
    const hitLoop = findLoopAt(sx, sy);
    if (hitLoop) {
      selectedMapNodeId = null;
      selectedMapLoopId = hitLoop.id;
      updateNodeBriefing(true);
      return;
    }
    if (selectedMapNodeId !== null || selectedMapLoopId !== null) {
      selectedMapNodeId = null;
      selectedMapLoopId = null;
      closeNodeBubble(false);
    }
  });
  mc.addEventListener('dblclick', (e) => {
    const rect = mc.getBoundingClientRect();
    const hit = findNodeAt(e.clientX - rect.left, e.clientY - rect.top);
    if (hit) window.launchMapNode(hit.id);
  });
  mc.addEventListener('wheel', (e) => {
    e.preventDefault();
    mapCam.zoom = Math.max(0.55, Math.min(1.65, mapCam.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
  }, { passive: false });
  window.addEventListener('resize', resizeMapCanvas);
}
