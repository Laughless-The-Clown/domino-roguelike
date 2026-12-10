'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { evaluateExpectedWave: evaluateExpectedWaveForSim, verifyScoringParity: runParityCheck } = require('./wave-eval');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

function createMulberry32(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStubElement() {
  return {
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    value: '',
    width: 1280,
    height: 720,
    clientWidth: 1280,
    clientHeight: 720,
    offsetWidth: 100,
    offsetHeight: 100,
    appendChild() {},
    prepend() {},
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 50, height: 50, bottom: 50, right: 50 }; },
    getContext() { return null; }
  };
}

function createHeadlessEngine(opts = {}) {
  const gameDataText = fs.readFileSync(path.join(ROOT_DIR, 'game_data.json'), 'utf8');
  const gameDataRaw = JSON.parse(gameDataText);

  let rng = opts.seed != null ? createMulberry32(opts.seed) : Math.random;
  const mathProxy = Object.create(Math);
  mathProxy.random = () => rng();

  const noop = () => {};
  const stubEl = makeStubElement();
  const bodyEl = makeStubElement();
  const docStub = {
    body: bodyEl,
    getElementById() { return stubEl; },
    createElement() { return makeStubElement(); },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };

  const audioStub = {
    unlock: noop, clack: noop, ring: noop, comboHit: noop, coin: noop,
    loop: noop, scoreSlam: noop, bagOpen: noop, cashTick: noop, popUp: noop,
    coinToss: noop, coinLand: noop, coinSpinTick: noop, stampSlam: noop
  };

  const sandbox = {
    console,
    Math: mathProxy,
    Map, Set, Array, Object, Number, String, Boolean, JSON, Date, RegExp, Error, Promise,
    parseInt, parseFloat, isNaN, isFinite,
    setTimeout: opts.instantTimers ? (fn) => { fn(); return 0; } : setTimeout,
    clearTimeout: opts.instantTimers ? noop : clearTimeout,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: noop,
    document: docStub,
    innerWidth: 1280,
    innerHeight: 720,
    localStorage: { getItem: () => null, setItem: noop },
    performance: { now: () => 0 },
    fetch: async () => ({ ok: true, status: 200, json: async () => JSON.parse(gameDataText) }),
    AudioFX: audioStub,
    GameSettings: { volume: 0, reduceMotion: true, apply: noop },
    THEME_PALETTES: {
      blue: { ring1: '#00e5ff', star: '#b8f4ff' },
      boss: { ring1: '#ff4778', star: '#ffd400' }
    },
    pickRandomNodeTheme: () => 'blue',
    getActiveThemeKey: () => 'blue',
    syncTheme: noop,
    showBanner: noop,
    triggerShake: noop,
    spawnPopup: noop,
    spawnTargetRipple: noop,
    spawnVectorBurst: noop,
    spawnBeamToElement: noop,
    spawnEffectStamp: noop,
    spawnCollageShape: noop,
    spawnVictoryConfetti: noop,
    hideCoinTooltip: noop,
    renderAll: noop,
    renderCoins: noop,
    renderHand: noop,
    updateScoreUI: noop,
    drawBoard: noop,
    drawMapCanvas: noop,
    centerCamera: noop,
    clearLog: noop,
    addLog: noop,
    resetTileCollectionState: noop,
    createHandTileDOM: () => makeStubElement(),
    openTileCollection: noop,
    mapWorldToScreen: () => ({ x: 0, y: 0 }),
    getMapMinZoom: () => 0.35
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);

  const files = [
    'js/data.js',
    'js/map-pieces.js',
    'js/map-macros.js',
    'js/map-generator.js',
    'js/state.js',
    'js/shop.js',
    'js/gamble.js',
    'js/map.js'
  ];
  if (opts.loadLiveScoring) {
    files.push('js/scoring.js');
  }

  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  // Expose getters for top-level `let`/`const` bindings inside VM context
  vm.runInContext(`
    globalThis.__sim = {
      get state() { return state; },
      set state(v) { state = v; },
      get animState() { return animState; },
      get rotateOffset() { return rotateOffset; },
      set rotateOffset(v) { rotateOffset = v; },
      get nextTileUid() { return nextTileUid; },
      set nextTileUid(v) { nextTileUid = v; },
      get GAME_DATA() { return GAME_DATA; },
      get COIN_POOL() { return COIN_POOL; },
      get COIN_MODIFIERS() { return COIN_MODIFIERS; },
      get ENHANCEMENTS() { return ENHANCEMENTS; },
      get PIP_TYPES() { return PIP_TYPES; },
      get VOUCHERS() { return VOUCHERS; },
      get SHOP_GAMBLES() { return SHOP_GAMBLES; },
      get BOSS_BLINDS() { return BOSS_BLINDS; },
      get CENTER_BARS() { return CENTER_BARS; },
      get CURSE_DEFS() { return CURSE_DEFS; },
      get DIRS() { return DIRS; },
      getTilePipTypes,
      setTilePipTypes,
      tileHasPipType,
      tileHasAnyPipType,
      applyCenterBarToTile,
      removeBoardArmEnds,
      createMasterForgeSession,
      loadGameData,
      startNewRun,
      startNodeEncounter,
      drawToHand,
      getLegalPlacements,
      isTilePlayable,
      findSideTouchBonds,
      subCellsOfHalf,
      isHalfFree,
      occupyHalf,
      getTilePips,
      pipsMatch,
      pipsMatchWithMath,
      getExposedArmEndSum,
      placeTileOnSocket,
      cloneCoin,
      getHeadsChanceForModifier,
      getMaxCoinCopies,
      countOwnedCoinCopies,
      pickEligibleCoins,
      refreshShopStock,
      rollMainStock,
      rollGrabBags,
      generateGrabBagTiles,
      getEligibleEnhTiles,
      rollShopGamble,
      isGambleEligible,
      buildShowdownSpec,
      awardStamp,
      rollSectorStampCard,
      generateSectorMap,
      computeNodeTarget,
      computeNodeVisibility,
      resolveNodeVictory,
      getEffectiveHandSize,
      getEffectiveDiscards,
      getEffectivePlacements,
      getEffectiveRerollBase,
      pickTarnishedCoinId,
      pipsMatch,
      hasActiveCoin,
      notifyTileOrCoinBroken,
      notifyDiscardUsed,
      shuffle,
      fireWave: typeof fireWave === 'function' ? fireWave : null
    };
  `, ctx);

  // Synchronously initialize data tables from game_data.json
  const readyPromise = ctx.__sim.loadGameData();

  function setSeed(seed) {
    rng = seed != null ? createMulberry32(seed) : Math.random;
  }

  function isCoinDisabled(st, coin) {
    return !!coin && (st.activeBoss?.id === 'tarnish' || st.activeAnomaly?.id === 'dead_slot')
      && st.tarnishedCoinId === coin.instanceId;
  }

  // Temporarily apply a legal placement (zero deep-clone) and roll back after fn()
  function withTempPlacement(tile, socketIdx, oriIdx, fn) {
    const st = ctx.__sim.state;
    const DIRS = ctx.__sim.DIRS;
    const socket = st.openSockets[socketIdx];
    const legal = ctx.__sim.getLegalPlacements(tile, socket);
    if (!legal || oriIdx >= legal.length) return null;

    const chosen = legal[oriIdx];
    const newId = st.boardNodes.length;
    const countsAsDouble = chosen.isDouble || chosen.c1.pip === 9 || chosen.c2.pip === 9;
    const isBent = !chosen.isCenteredT && chosen.dir !== socket.dir;
    const isOffPipBridge = !ctx.__sim.pipsMatch(chosen.c1.pip, socket.reqPip);
    const node = {
      id: newId, uid: tile.uid, pipA: chosen.c1.pip, pipB: chosen.c2.pip,
      isDouble: countsAsDouble, physicalDouble: chosen.isDouble, isBent, isOffPipBridge,
      enhancement: tile.enhancement || 'none',
      pipType: tile.pipType || 'none',
      pipTypeA: tile.pipTypeA || tile.pipType || 'none',
      pipTypeB: tile.pipTypeB || tile.pipType || 'none',
      centerBar: tile.centerBar || 'none',
      cells: [chosen.c1, chosen.c2], neighbors: [socket.parentId], ring: 0
    };

    const parentNode = st.boardNodes[socket.parentId];
    parentNode.neighbors.push(newId);
    const bonds = ctx.__sim.findSideTouchBonds(node.cells, socket.parentId);
    const addedBonds = [];
    for (const bId of bonds) {
      if (!node.neighbors.includes(bId)) {
        node.neighbors.push(bId);
        st.boardNodes[bId].neighbors.push(newId);
        addedBonds.push(bId);
      }
    }

    st.boardNodes.push(node);
    const addedKeys = [];
    for (const c of [chosen.c1, chosen.c2]) {
      for (const sc of ctx.__sim.subCellsOfHalf(c.x, c.y)) {
        const key = `${sc.x},${sc.y}`;
        st.subGrid.set(key, { nodeId: newId, pip: c.pip });
        addedKeys.push(key);
      }
    }

    const prevSockets = st.openSockets;
    const nextSockets = prevSockets.filter((s, idx) =>
      idx !== socketIdx && ctx.__sim.isHalfFree(s.x, s.y)
    );
    const addSock = (x, y, dir, reqPip, reqMath = null) => {
      if (ctx.__sim.isHalfFree(x, y) && !nextSockets.some(s => s.x === x && s.y === y)) {
        nextSockets.push({ parentId: newId, x, y, dir, reqPip, reqMath });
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
    st.openSockets = nextSockets;
    const prevPlacementsThisTurn = st.placementsThisTurn;
    st.placementsThisTurn = prevPlacementsThisTurn + 1;

    let result;
    try {
      result = fn({ node, bonds: addedBonds, isBent, chosen, nextSockets });
    } finally {
      st.placementsThisTurn = prevPlacementsThisTurn;
      st.openSockets = prevSockets;
      for (const k of addedKeys) st.subGrid.delete(k);
      st.boardNodes.pop();
      for (const bId of addedBonds) st.boardNodes[bId].neighbors.pop();
      parentNode.neighbors.pop();
    }
    return result;
  }

  function evaluateExpectedWave() {
    return evaluateExpectedWaveForSim(ctx.__sim);
  }

  // Exact synchronous implementation of js/scoring.js fireWave() with full telemetry hooks!
  function executeWaveSync(telemetry = null) {
    const st = ctx.__sim.state;
    st.discardMode = false;
    st.selectedDiscardUids = [];
    st.livePips = 0;
    st.liveMult = st.activeAnomaly?.id === 'short_fuse' ? 175 : 100;
    st.waveRainbowChain = 0;

    const visited = new Set([0]);
    const parent = new Map([[0, -1]]);
    let frontier = [0];
    let ring = 0;
    let maxRing = 0;
    const seenLoopEdges = new Set();
    const coinsUsedThisTurn = new Set();
    const armEndNodes = [];

    // Per-wave telemetry accumulators
    const coinWave = new Map(); // instanceId -> { coin, flips, heads, tails, both, pips, mult, xMultProd, money, immScore }
    const tileWave = new Map(); // node.id -> { node, basePips, enhPips, enhMult, enhXMult, pipPips, pipMult, pipXMult, pipMoney, doubleMult, loopCount, isArmEnd, coinTriggers }

    function getCoinAcc(coin) {
      let acc = coinWave.get(coin.instanceId);
      if (!acc) {
        acc = { coin, flips: 0, heads: 0, tails: 0, both: 0, pips: 0, mult: 0, xMultProd: 1, money: 0, immScore: 0 };
        coinWave.set(coin.instanceId, acc);
      }
      return acc;
    }

    function getTileAcc(node) {
      let acc = tileWave.get(node.id);
      if (!acc) {
        acc = {
          node, basePips: 0, enhPips: 0, enhMult: 0, enhXMult: 1,
          pipPips: 0, pipMult: 0, pipXMult: 1, pipMoney: 0,
          cloverProcs: 0,
          doubleMult: 0, heavy8Mult: 0, loopCount: 0, isArmEnd: false,
          coinTriggers: 0, ring: 0
        };
        tileWave.set(node.id, acc);
      }
      return acc;
    }

    function applyCoinSideEffectSync(effect, coin, node, opts = {}, acc = null) {
      if (!effect) return;
      const units = opts.unitCount || 1;
      if (effect.addPips) {
        st.livePips += effect.addPips;
        if (acc) acc.pips += effect.addPips;
      }
      if (effect.addMult) {
        st.liveMult += effect.addMult;
        if (acc) acc.mult += effect.addMult;
      }
      if (effect.addMoney) {
        st.money += effect.addMoney;
        if (acc) acc.money += effect.addMoney;
      }
      if (effect.xMult) {
        const before = st.liveMult;
        st.liveMult = Math.floor((st.liveMult * effect.xMult) / 100);
        if (acc && before > 0) acc.xMultProd *= (st.liveMult / before);
      }

      if (effect.addPipsPerUnit) {
        const dp = effect.addPipsPerUnit * units;
        st.livePips += dp;
        if (acc) acc.pips += dp;
      }
      if (effect.addMultPerUnit) {
        const dm = effect.addMultPerUnit * units;
        st.liveMult += dm;
        if (acc) acc.mult += dm;
      }
      if (effect.xMultPerUnit) {
        const before = st.liveMult;
        for (let u = 0; u < units; u++) {
          st.liveMult = Math.floor((st.liveMult * effect.xMultPerUnit) / 100);
        }
        if (acc && before > 0) acc.xMultProd *= (st.liveMult / before);
      }

      if (effect.addMultPerFiveBanked) {
        const fives = Math.floor(st.money / 5);
        const dm = fives * effect.addMultPerFiveBanked;
        st.liveMult += dm;
        if (acc) acc.mult += dm;
      }

      if (effect.rescoreTile && node) {
        const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
        st.livePips += p;
        if (acc) acc.pips += p;
      }

      if (effect.retriggerTarget === 'TERMINAL' && node) {
        const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
        const dp = p * (effect.count || 2);
        st.livePips += dp;
        if (acc) acc.pips += dp;
      } else if (effect.retriggerTarget === 'BASE') {
        const base = st.boardNodes[0];
        if (base) {
          const p = (base.pipA > 0 ? base.pipA : 0) + (base.pipB > 0 ? base.pipB : 0);
          const dp = p * (effect.count || 2);
          st.livePips += dp;
          if (acc) acc.pips += dp;
        }
      }

      if (effect.doubleGrowthThisTurn && (opts.forgeGrowthTriggers || 0) > 0) {
        const extra = opts.forgeGrowthTriggers * (coin.triggerDef?.permanentAddMultPerTrigger || 200);
        coin.storedMult = (coin.storedMult || 0) + extra;
      }
      if (effect.applyStoredMult && (coin.storedMult || 0) > 0) {
        st.liveMult += coin.storedMult;
        if (acc) acc.mult += coin.storedMult;
      }

      if (effect.paintPipType && node) {
        const targetType = effect.paintPipType;
        let paintedNode = null;
        if (effect.spreadAdjacent) {
          if (node.pipType !== targetType && (effect.overwritePipType || !node.pipType || node.pipType === 'none')) {
            paintedNode = node;
          } else {
            const candidates = (node.neighbors || [])
              .map(nbId => st.boardNodes[nbId])
              .filter(nb => nb && nb.pipType !== targetType && (effect.overwritePipType || !nb.pipType || nb.pipType === 'none'));
            if (candidates.length > 0) {
              paintedNode = candidates[Math.floor(mathProxy.random() * candidates.length)];
            }
          }
        } else if (!node.pipType || node.pipType === 'none') {
          paintedNode = node;
        }

        if (paintedNode) {
          ctx.__sim.setTilePipTypes(paintedNode, targetType, targetType);
          if (paintedNode.cells?.[0]) paintedNode.cells[0].pipType = targetType;
          if (paintedNode.cells?.[1]) paintedNode.cells[1].pipType = targetType;
        } else {
          st.livePips += 15;
          if (acc) acc.pips += 15;
        }
      }

      if (effect.applyStoredMultAsPips) {
        const rawM = (coin.storedMult || coin.triggerDef?.baseStoredMult || 200);
        const addP = Math.round(rawM / 100) * effect.applyStoredMultAsPips;
        st.livePips += addP;
        if (acc) acc.pips += addP;
      }

      if (effect.dissolveEnhancement) {
        if (typeof coin.storedXMult !== 'number' || coin.storedXMult <= 0) {
          coin.storedXMult = coin.triggerDef?.baseStoredXMult || 115;
        }
        const enhancedNodes = st.boardNodes.filter(n => n.enhancement && n.enhancement !== 'none');
        if (enhancedNodes.length > 0) {
          const victim = enhancedNodes[Math.floor(mathProxy.random() * enhancedNodes.length)];
          victim.enhancement = 'none';
          const bagTile = st.masterBag.find(t => t.uid === victim.uid);
          if (bagTile) bagTile.enhancement = 'none';
          coin.storedXMult += (coin.triggerDef?.permanentAddXMultPerDissolve || 25);
        }
      }
      if (effect.applyStoredXMult) {
        const xm = (typeof coin.storedXMult === 'number' && coin.storedXMult > 0)
          ? coin.storedXMult
          : (coin.triggerDef?.baseStoredXMult || 125);
        const before = st.liveMult;
        st.liveMult = Math.floor((st.liveMult * xm) / 100);
        if (acc && before > 0) acc.xMultProd *= (st.liveMult / before);
      }
      if (effect.applyHalfStoredXMult) {
        const xm = (typeof coin.storedXMult === 'number' && coin.storedXMult > 0)
          ? coin.storedXMult
          : (coin.triggerDef?.baseStoredXMult || 125);
        const half = Math.max(110, 100 + Math.floor((xm - 100) / 2));
        const before = st.liveMult;
        st.liveMult = Math.floor((st.liveMult * half) / 100);
        if (acc && before > 0) acc.xMultProd *= (st.liveMult / before);
      }
      if (effect.doublePipGrowthThisTurn && opts.stepGrowthTriggered) {
        const extra = coin.triggerDef?.permanentAddPipsPerTrigger || 4;
        coin.storedPips = (coin.storedPips || coin.triggerDef?.baseStoredPips || 12) + extra;
      }
      if (effect.applyStoredPips) {
        const sp = (typeof coin.storedPips === 'number' && coin.storedPips > 0)
          ? coin.storedPips
          : (coin.triggerDef?.baseStoredPips || 12);
        st.livePips += sp;
        if (acc) acc.pips += sp;
      }
      if (effect.addXMultPerCurse) {
        const curses = Array.isArray(st.curses) ? st.curses.length : 0;
        const totalX = (effect.baseXMult || 110) + curses * effect.addXMultPerCurse;
        const before = st.liveMult;
        st.liveMult = Math.floor((st.liveMult * totalX) / 100);
        if (acc && before > 0) acc.xMultProd *= (st.liveMult / before);
      }
      if (effect.addMultPerCurse) {
        const curses = Array.isArray(st.curses) ? st.curses.length : 0;
        const totalM = Math.max(effect.minMult || 200, curses * effect.addMultPerCurse);
        st.liveMult += totalM;
        if (acc) acc.mult += totalM;
      }
      if ((effect.addMultPerLowestHeldPip || effect.addPipsPerLowestHeldPip) && Array.isArray(st.hand) && st.hand.length > 0) {
        let minSum = Infinity;
        for (const t of st.hand) {
          const s = (t.pipA > 0 ? t.pipA : 0) + (t.pipB > 0 ? t.pipB : 0);
          if (s < minSum) minSum = s;
        }
        if (minSum < Infinity && minSum > 0) {
          if (effect.addMultPerLowestHeldPip) {
            const addM = minSum * effect.addMultPerLowestHeldPip;
            st.liveMult += addM;
            if (acc) acc.mult += addM;
          }
          if (effect.addPipsPerLowestHeldPip) {
            const addP = minSum * effect.addPipsPerLowestHeldPip;
            st.livePips += addP;
            if (acc) acc.pips += addP;
          }
        }
      }
      if (effect.fallbackAddPips) {
        st.livePips += effect.fallbackAddPips;
        if (acc) acc.pips += effect.fallbackAddPips;
      }
      if (effect.fallbackAddMult) {
        st.liveMult += effect.fallbackAddMult;
        if (acc) acc.mult += effect.fallbackAddMult;
      }
    }

    function hasActiveCoinSync(coinId) {
      return st.coins.some(c => c.id === coinId && !isCoinDisabled(st, c));
    }

    function isEffectiveDoubleSync(node) {
      if (!node) return false;
      if (node.isDouble) return true;
      if (node.pipA === node.pipB && node.pipA >= 0) return true;
      if (node.pipA === 9 || node.pipB === 9) return true;
      if (hasActiveCoinSync('sevenpence')) {
        const sum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
        if (sum === 7) return true;
      }
      return false;
    }

    function getOddsMultiplierSync() {
      return hasActiveCoinSync('fates_farthing') ? 2 : 1;
    }

    function resolveEffectiveCoinSync(coinIdx) {
      const own = st.coins[coinIdx];
      if (!own) return null;
      if (own.triggerDef?.type !== 'COPY_RIGHT_COIN') return { own, target: own, isCopy: false };
      let cur = coinIdx + 1;
      const seen = new Set([coinIdx]);
      while (cur < st.coins.length && !seen.has(cur) && st.coins[cur]?.triggerDef?.type === 'COPY_RIGHT_COIN') {
        seen.add(cur);
        cur++;
      }
      const target = cur < st.coins.length ? st.coins[cur] : null;
      if (!target || isCoinDisabled(st, target)) return { own, target: null, isCopy: true };
      return { own, target, isCopy: true };
    }

    function flipCoinSync(coinIdx, node, usedSet, opts = {}) {
      const coin = st.coins[coinIdx];
      if (!coin) return;
      usedSet.add(coin.instanceId);
      const forceHeads = st.activeAnomaly?.id === 'headwind';
      const forceTails = st.activeAnomaly?.id === 'tailwind';

      let triggerH = false, triggerT = false;
      if (coin.modifier === 'cracked') {
        triggerH = true; triggerT = true;
        coin.lastFace = 'B';
      } else if (coin.modifier === 'magnetic' && coinIdx > 0 && st.coins[coinIdx - 1].lastFace) {
        const leftFace = st.coins[coinIdx - 1].lastFace;
        triggerH = leftFace === 'H' || leftFace === 'B';
        triggerT = leftFace === 'T';
        coin.lastFace = triggerH ? 'H' : 'T';
      } else if (coin.modifier === 'polarized' && coinIdx > 0 && st.coins[coinIdx - 1].lastFace) {
        const leftFace = st.coins[coinIdx - 1].lastFace;
        triggerH = leftFace === 'T';
        triggerT = leftFace === 'H' || leftFace === 'B';
        coin.lastFace = triggerH ? 'H' : 'T';
      } else {
        let chance = coin.headsChance;
        if (getOddsMultiplierSync() > 1) {
          if (coin.modifier === 'weighted') chance = 1.0;
          else if (coin.modifier === 'weighted_tails') chance = 0.0;
        }
        if (coin.modifier !== 'double_headed' && coin.modifier !== 'double_tailed' && chance > 0 && chance < 1) {
          if (st.activeAnomaly?.id === 'tails_tide') chance = 0.25;
          else if (st.activeAnomaly?.id === 'heads_rush') chance = 0.75;
        }
        const isHeads = forceHeads ? true : (forceTails ? false : (mathProxy.random() < chance));
        triggerH = isHeads; triggerT = !isHeads;
        coin.lastFace = isHeads ? 'H' : 'T';
      }

      let cloverBonusSide = null;
      const cloverOdds = Math.min(1, 0.5 * getOddsMultiplierSync());
      if (ctx.__sim.tileHasPipType(node, 'clover') && !(triggerH && triggerT) && mathProxy.random() < cloverOdds) {
        cloverBonusSide = triggerH ? 'tails' : 'heads';
        triggerH = true;
        triggerT = true;
        coin.lastFace = 'B';
        getTileAcc(node).cloverProcs++;
      }

      const acc = getCoinAcc(coin);
      acc.flips++;
      if (triggerH && triggerT) acc.both++;
      else if (triggerH) acc.heads++;
      else acc.tails++;

      if (node) getTileAcc(node).coinTriggers++;

      const effRes = resolveEffectiveCoinSync(coinIdx);
      const effCoin = effRes?.target || coin;
      const preScore = Math.floor((st.livePips * st.liveMult) / 100);
      if (triggerH) {
        const p0 = st.livePips, m0 = st.liveMult, mon0 = st.money;
        applyCoinSideEffectSync(effCoin.heads, effCoin, node, opts, acc);
        if (cloverBonusSide === 'heads' && node) {
          const tAcc = getTileAcc(node);
          tAcc.pipPips += Math.max(0, st.livePips - p0);
          if (st.liveMult > m0) {
            if (effCoin.heads?.xMult || effCoin.heads?.xMultPerUnit || effCoin.heads?.applyStoredXMult || effCoin.heads?.addXMultPerCurse) tAcc.pipXMult *= (st.liveMult / Math.max(1, m0));
            else tAcc.pipMult += (st.liveMult - m0);
          }
          tAcc.pipMoney += Math.max(0, st.money - mon0);
        }
      }
      if (triggerT) {
        const p0 = st.livePips, m0 = st.liveMult, mon0 = st.money;
        applyCoinSideEffectSync(effCoin.tails, effCoin, node, opts, acc);
        if (cloverBonusSide === 'tails' && node) {
          const tAcc = getTileAcc(node);
          tAcc.pipPips += Math.max(0, st.livePips - p0);
          if (st.liveMult > m0) {
            if (effCoin.tails?.xMult || effCoin.tails?.xMultPerUnit || effCoin.tails?.applyStoredXMult || effCoin.tails?.applyHalfStoredXMult) tAcc.pipXMult *= (st.liveMult / Math.max(1, m0));
            else tAcc.pipMult += (st.liveMult - m0);
          }
          tAcc.pipMoney += Math.max(0, st.money - mon0);
        }
      }
      const postScore = Math.floor((st.livePips * st.liveMult) / 100);
      acc.immScore += Math.max(0, postScore - preScore);

      if (triggerT && !opts.fromTailsUpChain && effCoin.id !== 'tails_up_mark') {
        for (let j = 0; j < st.coins.length; j++) {
          const other = st.coins[j];
          const otherEff = resolveEffectiveCoinSync(j)?.target;
          if (j === coinIdx || otherEff?.triggerDef?.type !== 'OTHER_COIN_TAILS') continue;
          if (isCoinDisabled(st, other)) continue;
          flipCoinSync(j, node, usedSet, { fromTailsUpChain: true });
        }
      }

      const wantsRetrigger = !opts.fromRetrigger && node && (
        (triggerH && effCoin.heads?.retriggerTileFull) ||
        (triggerT && effCoin.tails?.retriggerTileFull)
      );
      if (wantsRetrigger) {
        scoreTileSync(node, usedSet, opts.parentNode || null);
        triggerCoinsForTileSync(node, node.ring, usedSet, { fromRetrigger: true, parentNode: opts.parentNode || null });
      }
    }

    function scoreTileSync(node, usedSet, parentNode = null) {
      const tAcc = getTileAcc(node);
      const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
      st.livePips += p;
      tAcc.basePips += p;

      if (ctx.__sim.tileHasPipType(node, 'gilded') || node.enhancement === 'gold_inlaid') {
        st.money += 2;
        tAcc.pipMoney += 2;
      }
      if (ctx.__sim.tileHasPipType(node, 'rainbow')) {
        const connectedRainbow = node.neighbors.some(nbId => ctx.__sim.tileHasPipType(st.boardNodes[nbId], 'rainbow'));
        if (connectedRainbow) {
          st.waveRainbowChain = (st.waveRainbowChain || 0) + 1;
          const bonus = 300 * st.waveRainbowChain;
          st.liveMult += bonus;
          tAcc.pipMult += bonus;
        } else {
          st.liveMult += 100;
          tAcc.pipMult += 100;
        }
      }
      if (ctx.__sim.tileHasPipType(node, 'vampire') && parentNode) {
        const vp = (parentNode.pipA > 0 ? parentNode.pipA : 0) + (parentNode.pipB > 0 ? parentNode.pipB : 0);
        if (vp > 0) {
          st.livePips += vp;
          tAcc.pipPips += vp;
        }
      }

      if (node.enhancement === 'obsidian') {
        st.livePips += 40;
        st.liveMult += 400;
        tAcc.enhPips += 40;
        tAcc.enhMult += 400;
      } else if (node.enhancement === 'crystal') {
        const before = st.liveMult;
        st.liveMult = Math.floor((st.liveMult * 150) / 100);
        if (before > 0) tAcc.enhXMult *= (st.liveMult / before);
      } else if (node.enhancement === 'charged' && st.coins.length > 0) {
        const randIdx = Math.floor(mathProxy.random() * st.coins.length);
        const p0 = st.livePips, m0 = st.liveMult;
        flipCoinSync(randIdx, node, usedSet, { fromRetrigger: true });
        tAcc.enhPips += Math.max(0, st.livePips - p0);
        if (st.liveMult > m0) {
          const c = st.coins[randIdx];
          if (c?.heads?.xMult || c?.tails?.xMult || c?.heads?.xMultPerUnit) tAcc.enhXMult *= (st.liveMult / Math.max(1, m0));
          else tAcc.enhMult += (st.liveMult - m0);
        }
      }
    }

    function triggerCoinsForTileSync(node, curRing, usedSet, opts = {}) {
      const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
      for (let i = 0; i < st.coins.length; i++) {
        const coin = st.coins[i];
        if (isCoinDisabled(st, coin)) continue;
        const res = resolveEffectiveCoinSync(i);
        const effCoin = res?.target;
        if (!effCoin) continue;
        const trig = effCoin.triggerDef || {};
        let match = false;

        if (trig.type === 'PIP_MATCH' && Array.isArray(trig.pips)) {
          match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
        } else if (trig.type === 'PIP_OR_PIP_TYPE') {
          const pipHit = Array.isArray(trig.pips) && (trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB));
          const typeHit = !!trig.pipType && ctx.__sim.tileHasPipType(node, trig.pipType);
          match = pipHit || typeHit;
        } else if (trig.type === 'PIP_PARITY' && Array.isArray(trig.pips)) {
          match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
        } else if (trig.type === 'RING_MIN') {
          match = curRing >= (trig.minRing || 3);
        } else if (trig.type === 'RING_RANGE') {
          match = curRing >= (trig.minRing || 1) && curRing <= (trig.maxRing || 2);
        } else if (trig.type === 'DOUBLE') {
          match = isEffectiveDoubleSync(node);
        } else if (trig.type === 'BENT_TILE') {
          match = !!node.isBent;
        } else if (trig.type === 'ENHANCED_TILE') {
          match = (!!node.enhancement && node.enhancement !== 'none')
            || ctx.__sim.tileHasAnyPipType(node)
            || (!!node.centerBar && node.centerBar !== 'none');
        } else if (trig.type === 'TILE_PIP_SUM_MIN') {
          match = pipSum >= (trig.minSum || 10);
        } else if (trig.type === 'PIP_SUM_EQ') {
          match = pipSum === (trig.sum || 7);
        } else if (trig.type === 'OFF_PIP_BRIDGE') {
          match = !!node.isOffPipBridge;
        } else if (trig.type === 'FIRST_STEP_RETRIGGER') {
          match = !opts.fromRetrigger && curRing === (trig.ring || 1);
        } else if (trig.type === 'DOUBLE_RETRIGGER') {
          match = !opts.fromRetrigger && isEffectiveDoubleSync(node);
        }

        if (match) flipCoinSync(i, node, usedSet, { parentNode: opts.parentNode || null, fromRetrigger: !!opts.fromRetrigger });
      }
    }

    function triggerCoinsForEventSync(evt, node, curRing, usedSet, evCtx = {}) {
      for (let i = 0; i < st.coins.length; i++) {
        const coin = st.coins[i];
        if (isCoinDisabled(st, coin)) continue;
        const res = resolveEffectiveCoinSync(i);
        const effCoin = res?.target;
        const isCopyFallback = res?.isCopy && !effCoin;
        const trig = effCoin ? (effCoin.triggerDef || {}) : {};
        let match = false;
        let unitCount = 1;
        let coinForgeTriggers = 0;
        let stepGrowthTriggered = false;

        if (isCopyFallback) {
          if (evt === 'WAVE_END') match = true;
        } else if (evt === 'ARM_END' && trig.type === 'ARM_END') match = true;
        else if (evt === 'ALL_FIVES' && trig.type === 'ALL_FIVES') match = true;
        else if (evt === 'LONGEST_ARM_END' && trig.type === 'LONGEST_ARM_END') match = true;
        else if (evt === 'LOOP' && trig.type === 'LOOP') match = true;
        else if ((evt === 'LOOP' || evt === 'TURN_3') && trig.type === 'TURN_3_OR_LOOP') match = true;
        else if ((evt === 'LOOP' || evt === 'TURN_3') && (trig.type === 'SCALING_LOOP_OR_TURN_3' || trig.type === 'SCALING_LOOP' || trig.type === 'SCALING_ALL_FIVES_OR_LOOP')) {
          const storeCoin = effCoin;
          if (typeof storeCoin.storedMult !== 'number' || storeCoin.storedMult === 0) {
            storeCoin.storedMult = trig.baseStoredMult || 200;
          }
          if (evt === 'LOOP') {
            coinForgeTriggers = 1;
            if (!res.isCopy) storeCoin.storedMult += (trig.permanentAddMultPerTrigger || 200);
          }
          match = true;
        } else if (evt === 'WAVE_END') {
          if (trig.type === 'FULL_HAND_PLAYED') {
            match = (st.placementsThisTurn || 0) >= (trig.minPlacements || 5);
          } else if (trig.type === 'ON_WAVE_FIRE_PER_UNUSED_DISCARD') {
            unitCount = st.discardsLeft || 0;
            match = unitCount > 0;
          } else if (trig.type === 'MIN_ARM_ENDS') {
            match = (evCtx.armEndCount || 0) >= (trig.minArmEnds || 4);
          } else if (trig.type === 'ON_WAVE_FIRE' || trig.type === 'ON_WAVE_FIRE_PER_CURSE' || trig.type === 'SCALING_SHATTER' || trig.type === 'SCALING_DISSOLVE_ENH' || trig.type === 'DECAYING_WAVE_FIRE') {
            match = true;
          } else if (trig.type === 'ON_WAVE_FIRE_PER_HELD_DOUBLE') {
            unitCount = (st.hand || []).filter(t => isEffectiveDoubleSync(t)).length;
            match = unitCount > 0;
          } else if (trig.type === 'ON_WAVE_FIRE_HELD_HAND') {
            match = (st.hand || []).length > 0;
          } else if (trig.type === 'SCALING_NO_DISCARD') {
            const storeCoin = effCoin;
            if (typeof storeCoin.storedMult !== 'number' || storeCoin.storedMult <= 0) {
              storeCoin.storedMult = trig.baseStoredMult || 200;
            }
            if (!res.isCopy && !st.discardedThisWave) {
              storeCoin.storedMult += (trig.permanentAddMultPerWave || 200);
            }
            match = true;
          } else if (trig.type === 'SCALING_STEP_MIN') {
            const storeCoin = effCoin;
            if (typeof storeCoin.storedPips !== 'number' || storeCoin.storedPips <= 0) {
              storeCoin.storedPips = trig.baseStoredPips || 12;
            }
            const waveMaxRing = evCtx.maxRing ?? curRing ?? 0;
            if (waveMaxRing >= (trig.minRing || 4)) {
              stepGrowthTriggered = true;
              if (!res.isCopy) storeCoin.storedPips += (trig.permanentAddPipsPerTrigger || 4);
            }
            match = true;
          } else if (trig.type === 'ON_WAVE_FIRE_PER_MODIFIED_COIN') {
            unitCount = st.coins.filter(c => c.modifier && c.modifier !== 'none').length;
            match = unitCount > 0;
          }
        }

        if (match) {
          flipCoinSync(i, node, usedSet, { unitCount, forgeGrowthTriggers: coinForgeTriggers, stepGrowthTriggered });
        }
      }
    }

    while (frontier.length > 0) {
      if (st.activeBoss?.id === 'bottleneck' && ring > 3) break;
      maxRing = ring;

      if (st.activeBoss?.id === 'dampener' && ring > 1) {
        st.liveMult = Math.max(100, st.liveMult - ring * 100);
      }

      const nextFrontier = [];
      for (const id of frontier) {
        const node = st.boardNodes[id];
        const pNode = parent.get(id) >= 0 ? st.boardNodes[parent.get(id)] : null;
        node.ring = ring;
        const tAcc = getTileAcc(node);
        tAcc.ring = ring;

        scoreTileSync(node, coinsUsedThisTurn, pNode);

        if (isEffectiveDoubleSync(node) && st.activeAnomaly?.id !== 'monolith') {
          const dblAdd = st.activeAnomaly?.id === 'heavy_gravity' ? 400 : 200;
          st.liveMult += dblAdd;
          tAcc.doubleMult += dblAdd;
        }

        triggerCoinsForTileSync(node, ring, coinsUsedThisTurn, { parentNode: pNode });

        if (node.enhancement === 'obsidian') {
          armEndNodes.push(node);
          tAcc.isArmEnd = true;
          continue;
        }

        let children = 0;
        const triggerLoopEdgeSync = (fromNode, toId) => {
          const fromId = fromNode.id;
          const edgeKey = fromId < toId ? `${fromId}:${toId}` : `${toId}:${fromId}`;
          if (!seenLoopEdges.has(edgeKey)) {
            seenLoopEdges.add(edgeKey);
            st.liveMult = Math.floor((st.liveMult * 200) / 100);
            getTileAcc(fromNode).loopCount++;
            triggerCoinsForEventSync('LOOP', fromNode, ring, coinsUsedThisTurn);
          }
        };

        for (const nb of node.neighbors) {
          if (nb === parent.get(id)) continue;
          if (visited.has(nb)) {
            triggerLoopEdgeSync(node, nb);
          } else if (node.enhancement === 'rubber') {
            // Mid-chain Rubber tile: bounces OVER the next tile (skipping it, even if Obsidian!)
            visited.add(nb);
            parent.set(nb, id);
            children++;
            const skipped = st.boardNodes[nb];
            skipped.ring = ring + 1;
            for (const grandNb of skipped.neighbors) {
              if (grandNb === id) continue;
              if (visited.has(grandNb)) {
                triggerLoopEdgeSync(skipped, grandNb);
              } else {
                visited.add(grandNb);
                parent.set(grandNb, nb);
                nextFrontier.push(grandNb);
              }
            }
          } else {
            visited.add(nb);
            parent.set(nb, id);
            nextFrontier.push(nb);
            children++;
          }
        }

        if (children === 0 && id !== 0) {
          armEndNodes.push(node);
          tAcc.isArmEnd = true;
          if (ctx.__sim.tileHasPipType(node, 'iron')) {
            const before = st.liveMult;
            st.liveMult = Math.floor((st.liveMult * 135) / 100);
            if (before > 0) tAcc.pipXMult *= (st.liveMult / before);
          }
          if (node.cells[1].pip === 8) {
            st.liveMult += 300;
            tAcc.heavy8Mult += 300;
          }
          triggerCoinsForEventSync('ARM_END', node, ring, coinsUsedThisTurn);
          if (node.enhancement === 'rubber' && parent.get(id) >= 0) {
            // Arm-End Rubber tile: reflects the wave back up to 2 tiles!
            let currNode = node;
            for (let step = 1; step <= 2; step++) {
              const prevId = parent.get(currNode.id);
              if (prevId === undefined || prevId < 0) break;
              const prev = st.boardNodes[prevId];
              const prevParent = parent.get(prev.id) >= 0 ? st.boardNodes[parent.get(prev.id)] : null;
              const p0 = st.livePips, m0 = st.liveMult;
              scoreTileSync(prev, coinsUsedThisTurn, prevParent);
              tAcc.enhPips += Math.max(0, st.livePips - p0);
              if (st.liveMult > m0) {
                if (prev.enhancement === 'crystal') tAcc.enhXMult *= (st.liveMult / Math.max(1, m0));
                else tAcc.enhMult += (st.liveMult - m0);
              }
              triggerCoinsForTileSync(prev, prev.ring, coinsUsedThisTurn, { parentNode: prevParent });
              currNode = prev;
            }
          }
        }
      }

      frontier = nextFrontier;
      ring++;
    }

    const base0 = st.boardNodes[0];

    if (maxRing > 0) {
      st.liveMult += maxRing * 100;
    }

    const fivesSum = ctx.__sim.getExposedArmEndSum();
    const allFivesHit = fivesSum > 0 && fivesSum % 5 === 0;
    if (allFivesHit) {
      st.liveMult += 500;
      triggerCoinsForEventSync('ALL_FIVES', base0, maxRing, coinsUsedThisTurn);
    }

    triggerCoinsForEventSync('WAVE_END', base0, maxRing, coinsUsedThisTurn, { armEndCount: armEndNodes.length, maxRing });

    if (st.turn === (st.maxTurns || 3)) {
      triggerCoinsForEventSync('TURN_3', base0, maxRing, coinsUsedThisTurn);
    }

    // End-of-wave In-Hand Center Bar triggers (mirrors js/scoring.js triggerHeldCenterBars)
    if (Array.isArray(st.hand) && st.hand.length > 0) {
      for (const tile of st.hand) {
        const bar = tile.centerBar || 'none';
        if (bar === 'none' || bar === 'crowbar') continue;
        const master = Array.isArray(st.masterBag) ? st.masterBag.find(m => m.uid === tile.uid) : null;
        if (bar === 'gold_bar') {
          st.money += 1;
        } else if (bar === 'progress_bar') {
          const ch = typeof tile.barCharge === 'number' ? tile.barCharge : 0;
          if (ch < 3) {
            tile.barCharge = ch + 1;
            if (master) master.barCharge = tile.barCharge;
          } else {
            const cands = [];
            if (tile.pipA >= 0 && tile.pipA < 9) cands.push('pipA');
            if (tile.pipB >= 0 && tile.pipB < 9) cands.push('pipB');
            if (cands.length === 0) {
              st.liveMult = Math.floor((st.liveMult * 150) / 100);
              tile.centerBar = 'none';
              delete tile.barCharge;
              if (master) { master.centerBar = 'none'; delete master.barCharge; }
            } else {
              const pick = cands[Math.floor(mathProxy.random() * cands.length)];
              const realNext = Math.min(9, (master ? master[pick] : tile[pick]) + 1);
              if (master) { master[pick] = realNext; master.barCharge = 0; }
              if (st.activeBoss?.id === 'hollow' && (realNext === 5 || realNext === 6)) {
                tile[pick === 'pipA' ? 'hollowOrigA' : 'hollowOrigB'] = realNext;
                tile[pick] = 0;
              } else {
                tile[pick] = realNext;
                delete tile[pick === 'pipA' ? 'hollowOrigA' : 'hollowOrigB'];
              }
              tile.barCharge = 0;
            }
          }
        } else if (bar === 'chocolate_bar') {
          const segs = typeof tile.barSegments === 'number' ? tile.barSegments : 5;
          st.liveMult = Math.floor((st.liveMult * 130) / 100);
          const left = segs - 1;
          if (left <= 0) {
            tile.centerBar = 'none';
            delete tile.barSegments;
            if (master) { master.centerBar = 'none'; delete master.barSegments; }
          } else {
            tile.barSegments = left;
            if (master) master.barSegments = left;
          }
        } else if (bar === 'rebar') {
          st.livePips = Math.floor((st.livePips * 110) / 100);
        }
      }
    }

    const turnScore = Math.floor((st.livePips * st.liveMult) / 100);
    st.roundScore += turnScore;

    if (telemetry) {
      telemetry.recordWave({
        sector: st.sector,
        turn: st.turn,
        turnScore,
        livePips: st.livePips,
        liveMult: st.liveMult,
        targetScore: st.targetScore,
        maxRing,
        loopsTriggered: seenLoopEdges.size,
        allFivesHit,
        armEndCount: armEndNodes.length,
        ownedCoins: st.coins,
        coinWave,
        tileWave
      });
    }

    let outcome = 'next_turn';
    let shatters = { crystal: 0, cracked: [] };

    const handleShatters = () => {
      const oddsMult = getOddsMultiplierSync();
      const shatterOdds = Math.min(1, 0.25 * oddsMult);
      for (const node of st.boardNodes) {
        if (node.enhancement === 'crystal' && mathProxy.random() < shatterOdds) {
          if (node.centerBar === 'rebar') continue;
          st.masterBag = st.masterBag.filter(t => t.uid !== node.uid);
          ctx.__sim.notifyTileOrCoinBroken(1);
          shatters.crystal++;
        }
      }
      st.coins = st.coins.filter(c => {
        if (c.modifier === 'cracked' && mathProxy.random() < shatterOdds) {
          ctx.__sim.notifyTileOrCoinBroken(1);
          shatters.cracked.push(c.id);
          return false;
        }
        if (c.triggerDef?.type === 'DECAYING_WAVE_FIRE') {
          c.storedMult = (c.storedMult || c.triggerDef.baseStoredMult || 600) - (c.triggerDef.decayMultPerNode || 100);
          c.storedPips = Math.max(0, (c.storedPips || c.triggerDef.baseStoredPips || 40) - (c.triggerDef.decayPipsPerNode || 8));
          if (c.storedMult <= 0) {
            ctx.__sim.notifyTileOrCoinBroken(1);
            return false;
          }
        }
        if (c.triggerDef?.tarnishChance && mathProxy.random() < Math.min(1, c.triggerDef.tarnishChance * oddsMult)) {
          ctx.__sim.notifyTileOrCoinBroken(1);
          if (c.triggerDef.unlocksFlag) st[c.triggerDef.unlocksFlag] = true;
          return false;
        }
        return true;
      });
      if (telemetry && (shatters.crystal > 0 || shatters.cracked.length > 0)) {
        telemetry.recordShatters(shatters);
      }
    };

    // Hammer Anomaly (1 random held tile) & The Sledge Boss (ALL held tiles) — permanently shatter after Go!
    if (st.activeBoss?.id === 'sledge' && Array.isArray(st.hand) && st.hand.length > 0) {
      const survivors = [];
      for (const tile of st.hand) {
        if (tile.centerBar === 'rebar') {
          survivors.push(tile);
        } else {
          st.masterBag = st.masterBag.filter(t => t.uid !== tile.uid);
          ctx.__sim.notifyTileOrCoinBroken(1);
        }
      }
      st.hand = survivors;
    } else if (st.activeAnomaly?.id === 'hammer' && Array.isArray(st.hand) && st.hand.length > 0) {
      const hIdx = Math.floor(mathProxy.random() * st.hand.length);
      const victim = st.hand[hIdx];
      if (victim.centerBar !== 'rebar') {
        st.hand.splice(hIdx, 1);
        st.masterBag = st.masterBag.filter(t => t.uid !== victim.uid);
        ctx.__sim.notifyTileOrCoinBroken(1);
      }
    }

    if (st.roundScore >= st.targetScore) {
      handleShatters();
      ctx.__sim.resolveNodeVictory();
      outcome = 'victory';
    } else if (st.turn >= (st.maxTurns || 3)) {
      handleShatters();
      outcome = 'defeat';
    } else {
      st.turn++;
      if (st.activeBoss?.id === 'sand' && armEndNodes.length > 0) {
        ctx.__sim.removeBoardArmEnds(armEndNodes);
      }
      if (st.activeBoss?.id === 'tarnish') {
        st.tarnishedCoinId = ctx.__sim.pickTarnishedCoinId(st.tarnishedCoinId);
      }
      st.placementsLeft = st.maxPlacements;
      st.placementsThisTurn = 0;
      st.discardedThisWave = false;
      ctx.__sim.drawToHand(ctx.__sim.getEffectiveHandSize());
      outcome = 'next_turn';
    }

    return {
      turnScore,
      livePips: st.livePips,
      liveMult: st.liveMult,
      maxRing,
      loopsTriggered: seenLoopEdges.size,
      allFivesHit,
      armEndCount: armEndNodes.length,
      outcome,
      shatters
    };
  }

  // Execute a legal placement on a specific tile + socketIdx + oriIdx
  function commitPlacement(tileUid, socketIdx, oriIdx) {
    const st = ctx.__sim.state;
    st.selectedHandUid = tileUid;
    ctx.__sim.rotateOffset = oriIdx;
    ctx.__sim.placeTileOnSocket(socketIdx);
  }

  // Execute a discard of up to 3 tile UIDs (exact mirror of js/main.js btn-confirm-discard)
  function commitDiscard(uids) {
    const st = ctx.__sim.state;
    if (!uids || uids.length === 0 || st.discardsLeft <= 0) return 0;
    let removed = 0;
    let crowbarBonus = 0;
    for (const uid of uids.slice(0, 3)) {
      const idx = st.hand.findIndex(t => t.uid === uid);
      if (idx >= 0) {
        const discarded = st.hand.splice(idx, 1)[0];
        if (discarded.centerBar === 'crowbar') crowbarBonus += 1;
        st.discardPile.push(discarded);
        removed++;
      }
    }
    if (removed > 0) {
      st.discardsLeft--;
      ctx.__sim.notifyDiscardUsed();
      const baseTarget = Math.min(ctx.__sim.getEffectiveHandSize(), st.hand.length + removed);
      ctx.__sim.drawToHand(baseTarget + crowbarBonus);
    }
    return removed;
  }

  return {
    ready: readyPromise,
    ctx,
    sim: ctx.__sim,
    gameDataRaw,
    setSeed,
    random: () => mathProxy.random(),
    isCoinDisabled: (coin) => isCoinDisabled(ctx.__sim.state, coin),
    withTempPlacement,
    evaluateExpectedWave,
    executeWaveSync,
    commitPlacement,
    commitDiscard
  };
}

function verifyScoringParity(trials = 40) {
  return runParityCheck(createHeadlessEngine, trials);
}

module.exports = { createHeadlessEngine, verifyScoringParity };
