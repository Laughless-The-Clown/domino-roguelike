// === MODEL A 2x INTEGER GRID & CORE GAME STATE ===
const DIRS = [
  { dx: 1, dy: 0 },  // 0: East
  { dx: 0, dy: -1 }, // 1: North
  { dx: -1, dy: 0 }, // 2: West
  { dx: 0, dy: 1 }   // 3: South
];

let nextTileUid = 100;
let state = {};
let animState = {
  running: false,
  activeRing: -1,
  popups: [],
  particles: [],
  ripples: [],
  beams: [],
  stamps: [],
  collage: [],
  loopFlash: 0,
  shake: 0,
  time: 0,
  sunAngle: 0,
  beatPulse: 0,
  comboCount: 0,
  comboHeat: 0,
  prevPips: 0,
  prevMult: 100,
  prevScore: 0
};
let camera = { x: 0, y: 0, zoom: 1, dragging: false, lastX: 0, lastY: 0 };
let hoveredSocketIdx = -1;
let rotateOffset = 0;

function subCellsOfHalf(cx, cy) {
  return [
    { x: cx - 1, y: cy - 1 }, { x: cx, y: cy - 1 },
    { x: cx - 1, y: cy     }, { x: cx, y: cy     }
  ];
}

function isHalfFree(cx, cy) {
  for (const sc of subCellsOfHalf(cx, cy)) {
    if (state.subGrid.has(`${sc.x},${sc.y}`)) return false;
  }
  return true;
}

function occupyHalf(cx, cy, nodeId, pip) {
  for (const sc of subCellsOfHalf(cx, cy)) {
    state.subGrid.set(`${sc.x},${sc.y}`, { nodeId, pip });
  }
}

function getTilePipTypes(t) {
  if (!t) return ['none', 'none'];
  const base = t.pipType || 'none';
  return [t.pipTypeA || base, t.pipTypeB || base];
}

function setTilePipTypes(t, ptA, ptB) {
  if (!t) return t;
  const a = ptA || 'none';
  const b = ptB || 'none';
  t.pipTypeA = a;
  t.pipTypeB = b;
  t.pipType = (a === b) ? a : (a !== 'none' ? a : b);
  return t;
}

function tileHasPipType(t, id) {
  if (!t || !id || id === 'none') return false;
  const [a, b] = getTilePipTypes(t);
  return a === id || b === id;
}

function tileHasAnyPipType(t) {
  const [a, b] = getTilePipTypes(t);
  return a !== 'none' || b !== 'none';
}

function applyCenterBarToTile(tile, barId) {
  if (!tile) return tile;
  tile.centerBar = barId || 'none';
  if (tile.centerBar === 'progress_bar') {
    tile.barCharge = 0;
    delete tile.barSegments;
  } else if (tile.centerBar === 'chocolate_bar') {
    tile.barSegments = 5;
    delete tile.barCharge;
  } else {
    delete tile.barCharge;
    delete tile.barSegments;
  }
  return tile;
}

function createDeck() {
  const deck = [];
  let uid = 1;
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({ uid: uid++, pipA: a, pipB: b, enhancement: 'none', pipType: 'none', centerBar: 'none' });
    }
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getHeadsChanceForModifier(modId) {
  const def = COIN_MODIFIERS.find(m => m.id === modId);
  if (def && typeof def.headsChance === 'number') return def.headsChance;
  return 0.5;
}

function cloneCoin(template, preModId = 'none') {
  return {
    ...template,
    instanceId: Math.random().toString(36).slice(2, 8),
    modifier: preModId,
    headsChance: getHeadsChanceForModifier(preModId),
    lastFace: null,
    storedMult: template.triggerDef?.baseStoredMult || 0,
    storedXMult: template.triggerDef?.baseStoredXMult || 0,
    storedPips: template.triggerDef?.baseStoredPips || 0
  };
}

function hasActiveCoin(coinId) {
  if (!state || !Array.isArray(state.coins)) return false;
  for (const c of state.coins) {
    if (c.id !== coinId) continue;
    if (typeof isCoinDisabled === 'function' && isCoinDisabled(c)) continue;
    return true;
  }
  return false;
}

function notifyTileOrCoinBroken(count = 1) {
  if (!state || !Array.isArray(state.coins) || count <= 0) return;
  for (const c of state.coins) {
    if (c.triggerDef?.type === 'SCALING_SHATTER') {
      if (typeof c.storedXMult !== 'number' || c.storedXMult <= 0) {
        c.storedXMult = c.triggerDef.baseStoredXMult || 125;
      }
      c.storedXMult += count * (c.triggerDef.permanentAddXMultPerBreak || 25);
    }
  }
}

function notifyDiscardUsed() {
  if (!state) return;
  state.discardedThisWave = true;
  if (!Array.isArray(state.coins)) return;
  for (const c of state.coins) {
    if (c.triggerDef?.type === 'SCALING_NO_DISCARD') {
      c.storedMult = c.triggerDef.baseStoredMult || 200;
    }
  }
}

function getMaxCoinCopies() {
  return state.ownedVouchers.includes('double_mint')
    ? (SHOP_RULES.maxCoinCopiesWithDoubleMint || 2)
    : (SHOP_RULES.maxCoinCopiesDefault || 1);
}

function startNewRun() {
  const econ = GAME_DATA?.meta?.economy || {};
  const rules = GAME_DATA?.meta?.roundRules || {};

  state = {
    sector: 1,
    ante: 1,
    blindIndex: 0,
    nodesCleared: 0,
    sectorNodesCleared: 0,
    activeNode: null,
    activeBoss: null,
    activeAnomaly: null,
    curses: [],
    money: econ.startingMoney ?? 4,
    nodeStartMoney: econ.startingMoney ?? 4,
    speed: 1,
    maxCoinSlots: econ.maxCoinSlots ?? 5,
    handSize: rules.handSize ?? 7,
    maxDiscards: rules.discardsPerRound ?? 2,
    interestCap: econ.interestCap ?? 5,
    interestStep: econ.interestBankedStep ?? 10,
    rerollBaseCost: econ.rerollBaseCost ?? 4,
    baseTilePip: Array.isArray(rules.baseTilePips) ? rules.baseTilePips[0] : 3,
    mapVisionBonus: 0,
    discardedThisWave: false,
    unlockedTrueSovereign: false,
    ownedVouchers: [],
    stampCard: null,
    stampCardQueue: [],
    masterBag: createDeck(),
    coins: [],
    shop: null,
    shopFresh: false,
    pendingModifier: null,
    lastPayout: null,
    map: null
  };
  rollSectorStampCard();
  if (typeof resetTileCollectionState === 'function') resetTileCollectionState();
  state.map = generateSectorMap(1);
  refreshShopStock();
  // Start with a normal opening match at the Center Origin Node!
  startNodeEncounter(state.map.nodes[0]);
}

function pruneStampCardQueue() {
  if (!Array.isArray(state.stampCardQueue)) state.stampCardQueue = [];
  state.stampCardQueue = state.stampCardQueue.filter(
    c => c && c.reward && !c.completed && !state.ownedVouchers.includes(c.reward.id)
  );
}

function getReservedStampVoucherIds() {
  const reserved = new Set(state.ownedVouchers || []);
  if (state.stampCard && state.stampCard.reward && !state.stampCard.completed) {
    reserved.add(state.stampCard.reward.id);
  }
  for (const q of (state.stampCardQueue || [])) {
    if (q && q.reward && !q.completed) reserved.add(q.reward.id);
  }
  return reserved;
}

function createStampCard(opts = {}) {
  const needed = STAMP_CARD_CONFIG?.stampsRequired || 6;
  const reserved = getReservedStampVoucherIds();
  let avail = VOUCHERS.filter(v => !reserved.has(v.id));
  if (avail.length === 0 && opts.allowDuplicateUnowned) {
    avail = VOUCHERS.filter(v => !state.ownedVouchers.includes(v.id));
  }
  if (avail.length === 0) return null;
  const reward = { ...avail[Math.floor(Math.random() * avail.length)] };
  return {
    stamps: 0,
    needed,
    reward,
    completed: false,
    source: opts.source || 'sector',
    sector: opts.sector ?? state.sector
  };
}

function promoteQueuedStampCard() {
  pruneStampCardQueue();
  if ((!state.stampCard || !state.stampCard.reward || state.stampCard.completed) && state.stampCardQueue.length > 0) {
    state.stampCard = state.stampCardQueue.shift();
    return state.stampCard;
  }
  return null;
}

function addBonusStampCard() {
  pruneStampCardQueue();
  const newCard = createStampCard({ source: 'vault', allowDuplicateUnowned: false });
  if (!newCard) {
    return { ok: false, reason: 'none_available' };
  }
  if (!state.stampCard || !state.stampCard.reward || state.stampCard.completed) {
    state.stampCard = newCard;
    return { ok: true, mode: 'replaced', card: newCard, queueLength: state.stampCardQueue.length };
  }
  state.stampCardQueue.push(newCard);
  return { ok: true, mode: 'queued', card: newCard, queueLength: state.stampCardQueue.length };
}

function rollSectorStampCard() {
  pruneStampCardQueue();
  // Extra (vault) stamp cards persist across sectors; the new sector card goes on top of them!
  if (
    state.stampCard &&
    state.stampCard.source === 'vault' &&
    !state.stampCard.completed &&
    state.stampCard.reward &&
    !state.ownedVouchers.includes(state.stampCard.reward.id)
  ) {
    state.stampCardQueue.unshift(state.stampCard);
    state.stampCard = null;
  }

  const sectorCard = createStampCard({ source: 'sector', sector: state.sector, allowDuplicateUnowned: false });
  if (sectorCard) {
    state.stampCard = sectorCard;
  } else if (state.stampCardQueue.length > 0) {
    state.stampCard = state.stampCardQueue.shift();
  } else {
    state.stampCard = {
      stamps: 0,
      needed: STAMP_CARD_CONFIG?.stampsRequired || 6,
      reward: null,
      completed: true,
      source: 'sector',
      sector: state.sector
    };
  }
}

function applyStampReward(reward) {
  if (!reward || state.ownedVouchers.includes(reward.id)) return;
  state.ownedVouchers.push(reward.id);
  if (reward.id === 'deep_pockets') state.interestCap = 10;
  if (reward.id === 'extra_hand') state.handSize = 8;
  if (reward.id === 'loaded_table') {
    state.rerollBaseCost = 2;
    if (state.shop && state.shop.rerollCost > getEffectiveRerollBase()) {
      state.shop.rerollCost = getEffectiveRerollBase();
    }
  }
  if (reward.id === 'coin_purse') state.maxCoinSlots = Math.min(6, state.maxCoinSlots + 1);
  if (reward.id === 'sleight_of_hand') state.maxDiscards += 1;
}

function awardStamp(count = 1) {
  promoteQueuedStampCard();
  const card = state.stampCard;
  if (!card || !card.reward || card.completed) {
    return {
      awarded: 0,
      prevStamps: card ? card.stamps : 0,
      newStamps: card ? card.stamps : 0,
      needed: card ? card.needed : 6,
      completedNow: false,
      alreadyComplete: true,
      reward: card?.reward || null
    };
  }
  const prevStamps = card.stamps;
  card.stamps = Math.min(card.needed, card.stamps + count);
  const awarded = card.stamps - prevStamps;
  let completedNow = false;
  if (card.stamps >= card.needed && !card.completed) {
    card.completed = true;
    completedNow = true;
    applyStampReward(card.reward);
    pruneStampCardQueue();
  }
  return {
    awarded,
    prevStamps,
    newStamps: card.stamps,
    needed: card.needed,
    completedNow,
    alreadyComplete: false,
    reward: card.reward
  };
}

function getTargetScore(ante, blindIdx) {
  const row = ANTE_TARGETS[Math.min(ante - 1, ANTE_TARGETS.length - 1)];
  return blindIdx === 0 ? row.small : blindIdx === 1 ? row.big : row.boss;
}

function pickTarnishedCoinId(avoidId = null) {
  if (!state.coins || state.coins.length === 0) return null;
  const pool = (avoidId && state.coins.length > 1)
    ? state.coins.filter(c => c.instanceId !== avoidId)
    : state.coins;
  return pool[Math.floor(Math.random() * pool.length)].instanceId;
}

function applyHollowToTile(t) {
  if (!t) return t;
  if (t.pipA === 5 || t.pipA === 6) { t.hollowOrigA = t.pipA; t.pipA = 0; }
  if (t.pipB === 5 || t.pipB === 6) { t.hollowOrigB = t.pipB; t.pipB = 0; }
  return t;
}

function removeBoardArmEnds(armEndNodes) {
  const removeIds = new Set((armEndNodes || []).filter(n => n && n.id !== 0).map(n => n.id));
  if (removeIds.size === 0) return [];
  const removed = state.boardNodes.filter(n => removeIds.has(n.id));
  const kept = state.boardNodes.filter(n => !removeIds.has(n.id));
  const idMap = new Map();
  kept.forEach((n, idx) => idMap.set(n.id, idx));
  for (const n of kept) {
    n.id = idMap.get(n.id);
    n.neighbors = (n.neighbors || [])
      .filter(nb => !removeIds.has(nb) && idMap.has(nb))
      .map(nb => idMap.get(nb));
  }
  state.boardNodes = kept;
  state.subGrid = new Map();
  for (const n of kept) {
    for (const c of (n.cells || [])) occupyHalf(c.x, c.y, n.id, c.pip);
  }
  const rebuilt = [];
  for (const n of kept) {
    for (const s of (n.outSockets || [])) {
      if (isHalfFree(s.x, s.y) && !rebuilt.some(x => x.x === s.x && x.y === s.y)) {
        rebuilt.push({ ...s, parentId: n.id });
      }
    }
  }
  state.openSockets = rebuilt;
  return removed;
}

function startNodeEncounter(node) {
  state.activeNode = node;
  state.nodeStartMoney = state.money;
  state.ante = state.sector;
  state.blindIndex = (node.type === 'boss' || node.type === 'curse') ? 2 : (node.type === 'surge' || node.type === 'anomaly') ? 1 : 0;
  if (node.type === 'boss') {
    state.activeTheme = 'boss';
  } else {
    const nextTheme = pickRandomNodeTheme(state.lastNonBossTheme);
    state.activeTheme = nextTheme;
    state.lastNonBossTheme = nextTheme;
  }
  state.activeBoss = node.boss || null;
  state.activeAnomaly = node.anomaly || null;
  state.tarnishedCoinId = (state.activeBoss?.id === 'tarnish' || state.activeAnomaly?.id === 'dead_slot')
    ? pickTarnishedCoinId()
    : null;
  state.targetScore = computeNodeTarget(state.sector, state.sectorNodesCleared || 0, node.targetMult || 1.0, node.type === 'boss');
  state.turn = 1;
  state.maxTurns = node.anomaly?.id === 'short_fuse' ? 2 : 3;
  const baseMaxPlace = state.activeBoss?.id === 'anchor' ? 3 : 5;
  state.maxPlacements = getEffectivePlacements(baseMaxPlace);
  state.placementsLeft = state.maxPlacements;
  state.placementsThisTurn = 0;
  state.discardedThisWave = false;
  state.discardsLeft = getEffectiveDiscards();
  state.discardMode = false;
  state.selectedDiscardUids = [];
  state.roundScore = 0;
  state.livePips = 0;
  state.liveMult = node.anomaly?.id === 'short_fuse' ? 175 : 100;
  state.boardNodes = [];
  state.subGrid = new Map();
  state.openSockets = [];
  state.selectedHandUid = null;
  state.pendingModifier = null;

  const bp = state.baseTilePip ?? 3;
  const pool = state.masterBag.map(t => ({ ...t }));
  const baseIdx = pool.findIndex(t => t.pipA === bp && t.pipB === bp);
  const baseTile = baseIdx >= 0 ? pool.splice(baseIdx, 1)[0] : { uid: 999, pipA: bp, pipB: bp, enhancement: 'none', pipType: 'none' };
  if (state.activeBoss?.id === 'hollow') {
    for (const t of pool) applyHollowToTile(t);
    applyHollowToTile(baseTile);
  }
  state.bag = shuffle(pool);
  state.discardPile = [];
  state.hand = [];

  const [basePtA, basePtB] = getTilePipTypes(baseTile);
  const basePipA = baseTile.pipA;
  const basePipB = baseTile.pipB;
  const baseSockets = [
    { parentId: 0, x:  2, y:  0, dir: 0, reqPip: basePipA },
    { parentId: 0, x: -2, y:  0, dir: 2, reqPip: basePipA },
    { parentId: 0, x:  0, y: -3, dir: 1, reqPip: basePipA },
    { parentId: 0, x:  0, y:  3, dir: 3, reqPip: basePipB }
  ];
  const baseNode = {
    id: 0, uid: baseTile.uid, pipA: basePipA, pipB: basePipB, isDouble: true, isBent: false,
    enhancement: baseTile.enhancement || 'none',
    pipType: baseTile.pipType || 'none',
    pipTypeA: basePtA,
    pipTypeB: basePtB,
    centerBar: baseTile.centerBar || 'none',
    barCharge: baseTile.barCharge,
    barSegments: baseTile.barSegments,
    cells: [
      { x: 0, y: -1, pip: basePipA, pipType: basePtA, hollowOrig: baseTile.hollowOrigA || 0 },
      { x: 0, y: 1, pip: basePipB, pipType: basePtB, hollowOrig: baseTile.hollowOrigB || 0 }
    ],
    outSockets: baseSockets.map(s => ({ ...s })),
    neighbors: [], ring: 0
  };
  state.boardNodes.push(baseNode);
  occupyHalf(0, -1, 0, basePipA);
  occupyHalf(0, 1, 0, basePipB);

  state.openSockets = baseSockets;

  drawToHand(getEffectiveHandSize());
  ensureOpeningHandPlayable();

  document.getElementById('overlay').classList.remove('show');
  document.body.classList.remove('in-shop', 'in-map', 'wave-active', 'victory-ready');
  hideVictoryDock();
  animState.collage = [];
  animState.equationWave = 1;
  hideCoinTooltip();
  clearLog();
  addLog(`Entered ${node.name} (Target: ${state.targetScore.toLocaleString()})`);
  if (state.activeBoss) addLog(`Boss Debuff: ${state.activeBoss.name} — ${state.activeBoss.desc}`);
  if (state.activeAnomaly) addLog(`Anomaly: ${state.activeAnomaly.name} — ${state.activeAnomaly.desc}`);

  autoSelectPlayable();
  centerCamera();
  renderAll();
  if (typeof RunSave !== 'undefined') RunSave.save('board');
}

function startBlind() {
  if (state.map && state.map.nodes[0]) startNodeEncounter(state.map.nodes[0]);
}

function drawToHand(targetSize) {
  while (state.hand.length < targetSize && state.bag.length > 0) {
    state.hand.push(state.bag.pop());
  }
}

function tileMatchesBasePip(t, bp) {
  const [pA, pB] = getTilePips(t);
  const [ptA, ptB] = getTilePipTypes(t);
  const mA = ptA === 'math' && pA >= 0 && pA <= 5 ? '+' : null;
  const mB = ptB === 'math' && pB >= 2 ? '-' : null;
  return pipsMatchWithMath(pA, bp, mA, null) || pipsMatchWithMath(pB, bp, mB, null);
}

function ensureOpeningHandPlayable() {
  const bp = state.baseTilePip ?? 3;
  const hasMatch = state.hand.some(t => tileMatchesBasePip(t, bp));
  if (hasMatch) return;
  const bagIdx = state.bag.findIndex(t => tileMatchesBasePip(t, bp));
  if (bagIdx >= 0 && state.hand.length > 0) {
    const swapOut = state.hand[0];
    state.hand[0] = state.bag[bagIdx];
    state.bag[bagIdx] = swapOut;
    shuffle(state.bag);
  }
}

function pipsMatch(incoming, required) {
  if (incoming === -1 || required === -1) return true;
  if (incoming === required) return true;
  if ((incoming === 7 && required === 6) || (incoming === 6 && required === 7)) return true;
  return false;
}

function pipsMatchWithMath(incoming, required, inMath = null, reqMath = null) {
  if (pipsMatch(incoming, required)) return true;
  if (hasActiveCoin('maths_mite') && incoming >= 0 && required >= 0 && Math.abs(incoming - required) === 1) return true;
  if (inMath === '+' && incoming >= 0 && incoming <= 5 && pipsMatch(incoming + 1, required)) return true;
  if (inMath === '-' && incoming >= 2 && pipsMatch(incoming - 1, required)) return true;
  if (reqMath === '+' && required >= 0 && required <= 5 && pipsMatch(incoming, required + 1)) return true;
  if (reqMath === '-' && required >= 2 && pipsMatch(incoming, required - 1)) return true;
  return false;
}

function getTilePips(t) {
  return [t.pipA, t.enhancement === 'wild_pip' ? -1 : t.pipB];
}

function getLegalPlacements(tile, socket) {
  const [pA, pB] = getTilePips(tile);
  const [ptA, ptB] = getTilePipTypes(tile);
  const mA = ptA === 'math' && pA >= 0 && pA <= 5 ? '+' : null;
  const mB = ptB === 'math' && pB >= 2 ? '-' : null;
  const reqM = socket.reqMath || null;

  const isDouble = (pA === pB && pA >= 0);
  const allowSplit = isDouble && state.activeAnomaly?.id !== 'monolith';

  const hA = tile.hollowOrigA || 0;
  const hB = tile.hollowOrigB || 0;
  if (allowSplit) {
    if (!pipsMatchWithMath(pA, socket.reqPip, mA, reqM) && !pipsMatchWithMath(pB, socket.reqPip, mB, reqM)) return [];
    const perpDir = (socket.dir + 1) % 4;
    const pVec = DIRS[perpDir];
    const c1 = { x: socket.x + pVec.dx, y: socket.y + pVec.dy, pip: pA, mathMode: mA, pipType: ptA, hollowOrig: hA };
    const c2 = { x: socket.x - pVec.dx, y: socket.y - pVec.dy, pip: pB, mathMode: mB, pipType: ptB, hollowOrig: hB };
    if (isHalfFree(c1.x, c1.y) && isHalfFree(c2.x, c2.y)) {
      return [{ c1, c2, dir: socket.dir, perpDir, isDouble: true, isCenteredT: true }];
    }
    return [];
  }

  const orientations = [];
  if (pipsMatchWithMath(pA, socket.reqPip, mA, reqM)) orientations.push({ near: pA, far: pB, nearM: mA, farM: mB, nearPT: ptA, farPT: ptB, nearH: hA, farH: hB });
  if ((pA !== pB || mA !== mB || ptA !== ptB || hA !== hB) && pipsMatchWithMath(pB, socket.reqPip, mB, reqM)) orientations.push({ near: pB, far: pA, nearM: mB, farM: mA, nearPT: ptB, farPT: ptA, nearH: hB, farH: hA });
  if (orientations.length === 0) return [];

  const dirList = [socket.dir, (socket.dir + 1) % 4, (socket.dir + 3) % 4];
  const results = [];
  for (const ori of orientations) {
    for (const d of dirList) {
      const c1 = { x: socket.x, y: socket.y, pip: ori.near, mathMode: ori.nearM, pipType: ori.nearPT, hollowOrig: ori.nearH };
      const c2 = { x: socket.x + 2 * DIRS[d].dx, y: socket.y + 2 * DIRS[d].dy, pip: ori.far, mathMode: ori.farM, pipType: ori.farPT, hollowOrig: ori.farH };
      if (isHalfFree(c1.x, c1.y) && isHalfFree(c2.x, c2.y)) {
        results.push({ c1, c2, dir: d, isDouble, isCenteredT: false });
      }
    }
  }
  return results;
}

function isTilePlayable(tile) {
  if (animState.running) return false;
  if (state.placementsLeft <= 0 && tile.enhancement !== 'phantom') return false;
  return state.openSockets.some(s => getLegalPlacements(tile, s).length > 0);
}

function autoSelectPlayable() {
  if (state.discardMode) return;
  const current = state.hand.find(t => t.uid === state.selectedHandUid);
  if (current && isTilePlayable(current)) return;
  const next = state.hand.find(t => isTilePlayable(t));
  state.selectedHandUid = next ? next.uid : null;
  rotateOffset = 0;
}

function findSideTouchBonds(cells, parentId) {
  const bonds = new Set();
  const anyTouchLoop = hasActiveCoin('ringmasters_token');
  for (const c of cells) {
    for (const sc of subCellsOfHalf(c.x, c.y)) {
      for (const d of DIRS) {
        const hit = state.subGrid.get(`${sc.x + d.dx},${sc.y + d.dy}`);
        if (hit && hit.nodeId !== parentId) {
          if (anyTouchLoop || pipsMatch(c.pip, hit.pip)) bonds.add(hit.nodeId);
        }
      }
    }
  }
  return [...bonds];
}

function placeTileOnSocket(socketIdx) {
  if (animState.running || state.discardMode) return;
  const tile = state.hand.find(t => t.uid === state.selectedHandUid);
  if (!tile) return;
  if (state.placementsLeft <= 0 && tile.enhancement !== 'phantom') return;
  const socket = state.openSockets[socketIdx];
  const legal = getLegalPlacements(tile, socket);
  if (legal.length === 0) return;

  const chosen = legal[rotateOffset % legal.length];
  const newId = state.boardNodes.length;
  const countsAsDouble = chosen.isDouble || chosen.c1.pip === 9 || chosen.c2.pip === 9;
  const isBent = !chosen.isCenteredT && chosen.dir !== socket.dir;
  const isOffPipBridge = !pipsMatch(chosen.c1.pip, socket.reqPip);
  const node = {
    id: newId, uid: tile.uid, pipA: chosen.c1.pip, pipB: chosen.c2.pip,
    isDouble: countsAsDouble, physicalDouble: chosen.isDouble, isBent, isOffPipBridge,
    enhancement: tile.enhancement || 'none',
    pipType: tile.pipType || 'none',
    pipTypeA: chosen.c1.pipType || 'none',
    pipTypeB: chosen.c2.pipType || 'none',
    centerBar: tile.centerBar || 'none',
    barCharge: tile.barCharge,
    barSegments: tile.barSegments,
    cells: [chosen.c1, chosen.c2], outSockets: [], neighbors: [socket.parentId], ring: 0,
    spawnAnim: 1.0, hitAnim: 0
  };

  state.boardNodes[socket.parentId].neighbors.push(newId);
  const bonds = findSideTouchBonds(node.cells, socket.parentId);
  for (const bId of bonds) {
    if (!node.neighbors.includes(bId)) {
      node.neighbors.push(bId);
      state.boardNodes[bId].neighbors.push(newId);
    }
  }

  state.boardNodes.push(node);
  occupyHalf(chosen.c1.x, chosen.c1.y, newId, chosen.c1.pip);
  occupyHalf(chosen.c2.x, chosen.c2.y, newId, chosen.c2.pip);

  state.openSockets = state.openSockets.filter((s, idx) =>
    idx !== socketIdx && isHalfFree(s.x, s.y)
  );

  const addSock = (x, y, dir, reqPip, reqMath = null) => {
    node.outSockets.push({ parentId: newId, x, y, dir, reqPip, reqMath });
    if (isHalfFree(x, y) && !state.openSockets.some(s => s.x === x && s.y === y)) {
      state.openSockets.push({ parentId: newId, x, y, dir, reqPip, reqMath });
    }
  };

  if (chosen.isCenteredT) {
    const fwd = DIRS[chosen.dir];
    const p1Dir = chosen.perpDir;
    const p2Dir = (chosen.perpDir + 2) % 4;
    addSock(socket.x + 2 * fwd.dx, socket.y + 2 * fwd.dy, chosen.dir, chosen.c1.pip, chosen.c1.mathMode);
    addSock(chosen.c1.x + 2 * DIRS[p1Dir].dx, chosen.c1.y + 2 * DIRS[p1Dir].dy, p1Dir, chosen.c1.pip, chosen.c1.mathMode);
    addSock(chosen.c2.x + 2 * DIRS[p2Dir].dx, chosen.c2.y + 2 * DIRS[p2Dir].dy, p2Dir, chosen.c2.pip, chosen.c2.mathMode);
  } else {
    const fwd = DIRS[chosen.dir];
    addSock(chosen.c2.x + 2 * fwd.dx, chosen.c2.y + 2 * fwd.dy, chosen.dir, chosen.c2.pip, chosen.c2.mathMode);
  }

  state.hand = state.hand.filter(t => t.uid !== tile.uid);
  if (tile.enhancement !== 'phantom') {
    state.placementsLeft--;
  } else {
    spawnPopup(node, '👻 FREE PLACE!', '#c078ff');
    addLog(`Phantom tile (${node.pipA}-${node.pipB}) placed for FREE!`);
  }
  state.placementsThisTurn++;
  AudioFX.clack(state.maxPlacements - state.placementsLeft);

  const cx = (node.cells[0].x + node.cells[1].x) / 2;
  const cy = (node.cells[0].y + node.cells[1].y) / 2;
  const pal = THEME_PALETTES[getActiveThemeKey()];
  spawnTargetRipple(cx, cy, bonds.length > 0 ? '#ff2ea6' : pal.ring1, bonds.length > 0 ? 150 : 95, bonds.length > 0 ? 3 : 2);
  spawnVectorBurst(cx, cy, bonds.length > 0 ? '#ff2ea6' : pal.star, bonds.length > 0 ? 16 : 9, bonds.length > 0);
  triggerShake(bonds.length > 0 ? 7 : 3);
  animState.beatPulse = 0.7;

  if (bonds.length > 0) {
    addLog('Side-Touch Bond formed! Closed Loop ready (×2 Multi).');
    showBanner('★ SIDE-TOUCH BOND READY! ×2 ★', 'linear-gradient(90deg, #ff2ea6, #c6ff00)', '#080b12');
  }
  hoveredSocketIdx = -1;
  autoSelectPlayable();
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
  renderAll();
  if (typeof RunSave !== 'undefined') RunSave.save('board');
}

function getExposedArmEndSum() {
  let sum = 0;
  for (const n of state.boardNodes) {
    if (n.id === 0) continue;
    if (n.neighbors.length <= 1) {
      const p = n.cells[1].pip;
      if (p > 0) sum += p;
    }
  }
  return sum;
}
