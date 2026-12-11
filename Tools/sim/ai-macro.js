'use strict';

// === SMART BOUTIQUE SHOP, COIN ORDERING, FORGE, GAMBLE & MAP AI ===

function getBagStats(st) {
  const bag = st.masterBag || [];
  const total = Math.max(1, bag.length);
  const pipTileCount = new Array(10).fill(0);
  let doubles = 0;
  let enhancedOrPainted = 0;
  let highSum10 = 0;
  let sumCounts = {};
  let rainbowCount = 0;

  for (const t of bag) {
    const a = t.pipA;
    const b = t.enhancement === 'wild_pip' ? -1 : t.pipB;
    const seen = new Set();
    if (a >= 0 && a <= 9) seen.add(a);
    if (b >= 0 && b <= 9) seen.add(b);
    for (const p of seen) pipTileCount[p]++;
    if ((a === b && a >= 0) || a === 9 || b === 9) doubles++;
    if ((t.enhancement && t.enhancement !== 'none') || (t.pipType && t.pipType !== 'none')) enhancedOrPainted++;
    const s = (a > 0 ? a : 0) + (b > 0 ? b : 0);
    if (s >= 10) highSum10++;
    sumCounts[s] = (sumCounts[s] || 0) + 1;
    if (t.pipType === 'rainbow') rainbowCount++;
  }
  return { total, pipTileCount, doubles, enhancedOrPainted, highSum10, sumCounts, rainbowCount };
}

// Evaluate one side (heads or tails) of a coin at the current sector
function scoreCoinSide(effect, coin, st, bagStats, triggersPerWave) {
  if (!effect) return 0;
  const sec = st.sector || 1;
  // Early sectors value flat pips & +mult; Sector 2+ increasingly values compounding xMult!
  const pipWeight = sec <= 2 ? 0.50 : Math.max(0.18, 0.50 - (sec - 2) * 0.08);
  const multWeight = sec <= 2 ? 2.2 : (sec <= 4 ? 1.6 : 1.1);
  const xMultWeight = sec === 1 ? 26 : (sec === 2 ? 40 : 56 + (sec - 3) * 18);
  const moneyWeight = sec <= 2 ? 4.5 : 3.0;

  let val = 0;
  if (effect.addPips) val += effect.addPips * pipWeight;
  if (effect.addMult) val += (effect.addMult / 100) * multWeight;
  if (effect.addMoney) val += effect.addMoney * moneyWeight;
  if (effect.xMult) {
    // Compound scaling across multiple triggers in a wave!
    const f = effect.xMult / 100;
    const perTrigGain = Math.log2(Math.max(1.01, f)) * xMultWeight;
    val += perTrigGain;
  }
  if (effect.addPipsPerUnit) val += effect.addPipsPerUnit * pipWeight * 2.0;
  if (effect.addMultPerUnit) val += (effect.addMultPerUnit / 100) * multWeight * 2.0;
  if (effect.xMultPerUnit) {
    const modCount = Math.max(1, (st.coins || []).filter(c => c.modifier && c.modifier !== 'none').length);
    const totalF = Math.pow(effect.xMultPerUnit / 100, modCount);
    val += Math.log2(Math.max(1.01, totalF)) * xMultWeight;
  }
  if (effect.addMultPerFiveBanked) {
    const fives = Math.max(2, Math.floor((st.money || 0) / 5));
    val += fives * (effect.addMultPerFiveBanked / 100) * multWeight;
  }
  if (effect.rescoreTile) val += 8 * pipWeight;
  if (effect.retriggerTarget === 'TERMINAL') val += 18 * pipWeight;
  if (effect.retriggerTarget === 'BASE') val += ((st.baseTilePip ?? 3) * 4) * pipWeight;
  if (effect.applyStoredMult) {
    const stored = (typeof coin.storedMult === 'number' && coin.storedMult > 0) ? coin.storedMult : 200;
    val += (stored / 100) * multWeight * 1.4;
  }
  if (effect.doubleGrowthThisTurn) {
    val += Math.max(1, 6 - sec) * 3.0;
  }
  if (effect.paintPipType) {
    // Rainbow painting pays off heavily across waves & stacks with Rainbow/Alchemist!
    val += 10 + bagStats.rainbowCount * 2.2 + (st.coins.some(c => c.id === 'alchemists_seal') ? 6 : 0);
  }
  return val * triggersPerWave;
}

function estimateCoinTriggersPerWave(coin, st, bagStats) {
  const trig = coin.triggerDef || {};
  const avgBoardTiles = 9.5; // Avg tiles scored per wave across Waves 1–3
  const frac = (n) => Math.min(1, n / bagStats.total);

  switch (trig.type) {
    case 'PIP_MATCH': {
      const pips = trig.pips || [];
      let count = 0;
      for (const p of pips) count += (bagStats.pipTileCount[p] || 0);
      // Adjust slightly for overlap when 2 pips match
      const approxUnique = Math.min(bagStats.total, pips.length > 1 ? count * 0.88 : count);
      return Math.max(0.7, avgBoardTiles * frac(approxUnique) * 1.15);
    }
    case 'PIP_OR_PIP_TYPE': {
      const pips = trig.pips || [];
      let count = 0;
      for (const p of pips) count += (bagStats.pipTileCount[p] || 0);
      const typeCount = trig.pipType === 'rainbow' ? bagStats.rainbowCount : 0;
      // Includes self-spreading board Rainbows once Unicorn's Magic Penny starts painting!
      const spreadBoost = coin.tails?.spreadAdjacent ? 1.8 : 0;
      return Math.max(1.2, avgBoardTiles * frac(Math.min(bagStats.total, count + typeCount)) * 1.15 + spreadBoost);
    }
    case 'PIP_PARITY': {
      const pips = trig.pips || [];
      // Roughly 75% of tiles in a Double-6 deck have an odd or non-zero even pip
      const ratio = trig.parity === 'odd' ? 0.72 : 0.68;
      return avgBoardTiles * ratio;
    }
    case 'ARM_END':
      return 3.4;
    case 'RING_MIN':
      return (trig.minRing || 3) <= 3 ? 4.2 : 2.5;
    case 'RING_RANGE':
      return 4.6;
    case 'DOUBLE':
      return 1.0 + avgBoardTiles * frac(bagStats.doubles) * 1.1; // +1 for base double!
    case 'BENT_TILE':
      // Smart player bends almost every non-double tile when owning Cornerstone Cent!
      return 5.8;
    case 'FULL_HAND_PLAYED':
      return 0.85;
    case 'ON_WAVE_FIRE_PER_UNUSED_DISCARD':
      return 0.95; // Saves 2 discards -> unitCount ~2 handled in side eval
    case 'PIP_SUM_EQ': {
      const targetSum = trig.sum ?? 7;
      const cnt = (bagStats.sumCounts && bagStats.sumCounts[targetSum]) || 0;
      return Math.max(0.5, avgBoardTiles * frac(cnt) * 1.35);
    }
    case 'FIRST_STEP_RETRIGGER':
      return 2.0;
    case 'DOUBLE_RETRIGGER':
      return 1.8;
    case 'OTHER_COIN_TAILS': {
      // Scales directly with how many other coins trigger per wave & land Tails!
      let otherTails = 0;
      for (const c of (st.coins || [])) {
        if (c.id === 'tails_up_mark') continue;
        const t = estimateCoinTriggersPerWave(c, st, bagStats);
        const pT = c.modifier === 'cracked' ? 1.0 : (1 - (c.headsChance ?? 0.5));
        otherTails += t * pT;
      }
      return Math.max(1.8, otherTails);
    }
    case 'MIN_ARM_ENDS':
      return 0.75;
    case 'ENHANCED_TILE':
      return Math.max(0.8, avgBoardTiles * frac(bagStats.enhancedOrPainted) * 1.3);
    case 'ON_WAVE_FIRE':
      return 1.0;
    case 'TURN_3_OR_LOOP':
      return 1.15; // Loops + Wave 3
    case 'TILE_PIP_SUM_MIN':
      return Math.max(0.6, avgBoardTiles * frac(bagStats.highSum10) * 1.25);
    case 'ON_WAVE_FIRE_PER_MODIFIED_COIN': {
      const mods = (st.coins || []).filter(c => c.modifier && c.modifier !== 'none').length;
      return mods > 0 ? 1.0 : 0.25;
    }
    case 'SCALING_LOOP_OR_TURN_3':
    case 'SCALING_LOOP':
      return 1.2;
    default:
      return 1.0;
  }
}

function estimateCoinValue(coin, st, opts = {}) {
  const bagStats = getBagStats(st);
  const trigs = estimateCoinTriggersPerWave(coin, st, bagStats);
  const preMod = coin.preMod && coin.preMod !== 'none' ? coin.preMod : (coin.modifier || 'none');
  const pH = preMod === 'cracked' ? 1.0
    : preMod === 'double_headed' ? 1.0
    : preMod === 'double_tailed' ? 0.0
    : preMod === 'weighted' ? 0.75
    : preMod === 'weighted_tails' ? 0.25
    : (typeof coin.headsChance === 'number' ? coin.headsChance : 0.5);
  const pT = preMod === 'cracked' ? 1.0 : (1 - pH);

  const valH = scoreCoinSide(coin.heads, coin, st, bagStats, trigs);
  const valT = scoreCoinSide(coin.tails, coin, st, bagStats, trigs);
  let total = valH * pH + valT * pT;

  // Bonus for pre-modified coins (synergy with Minter's Stamp & better consistency)
  if (preMod !== 'none') {
    total += 6 + (st.coins.some(c => c.id === 'minters_stamp') ? 10 : 0);
  }
  // Slight risk discount for cracked
  if (preMod === 'cracked') total *= 0.85;

  // Early Forge Medallion growth upside
  if (coin.id === 'forge_medallion' && (st.sector || 1) <= 3) {
    total += (4 - (st.sector || 1)) * 10;
  }

  // Strategy-specific coin prioritization (e.g. Rainbow Collection build)
  if (opts.strategy === 'rainbow') {
    if (coin.id === 'unicorn_coin') total = Math.max(total * 2.6, 55);
    else if (coin.id === 'alchemists_seal') total = Math.max(total * 2.2, 65);
    else if (coin.id === 'copper_penny' || coin.id === 'oddity_half_penny') total *= 1.15; // pairs with 1s
  }

  // Per-run subtle archetype exploration bias (so all 25 coins get explored & built around!)
  if (opts.coinBias && opts.coinBias[coin.id]) {
    total *= opts.coinBias[coin.id];
  }
  if (opts.forceCoinId && coin.id === opts.forceCoinId) {
    total *= 3.5;
  }

  return { total, valH, valT, trigs };
}

// Reorder coins left-to-right: additive (+Pips/+Mult) left, xMult right, magnetic/polarized aligned!
function optimizeCoinOrder(st) {
  if (!st.coins || st.coins.length <= 1) return;
  const bagStats = getBagStats(st);

  const hasXMult = (c) => !!(c.heads?.xMult || c.tails?.xMult || c.heads?.xMultPerUnit || c.tails?.xMultPerUnit);
  const wantsHeads = (c) => {
    const trigs = estimateCoinTriggersPerWave(c, st, bagStats);
    return scoreCoinSide(c.heads, c, st, bagStats, trigs) >= scoreCoinSide(c.tails, c, st, bagStats, trigs);
  };

  // Base sort: additive/economy coins first, mixed middle, xMult coins last
  const baseOrder = [...st.coins].sort((a, b) => {
    const ax = hasXMult(a) ? 1 : 0;
    const bx = hasXMult(b) ? 1 : 0;
    if (ax !== bx) return ax - bx;
    // Put locked/weighted coins slightly earlier so magnetic/polarized can follow them
    const aLock = (a.modifier === 'double_headed' || a.modifier === 'double_tailed' || a.modifier === 'weighted' || a.modifier === 'weighted_tails') ? 0 : 1;
    const bLock = (b.modifier === 'double_headed' || b.modifier === 'double_tailed' || b.modifier === 'weighted' || b.modifier === 'weighted_tails') ? 0 : 1;
    return aLock - bLock;
  });

  // Align magnetic & polarized coins right after the best anchor coin
  const linked = baseOrder.filter(c => c.modifier === 'magnetic' || c.modifier === 'polarized');
  if (linked.length > 0 && linked.length < baseOrder.length) {
    const anchors = baseOrder.filter(c => c.modifier !== 'magnetic' && c.modifier !== 'polarized');
    for (const lc of linked) {
      const prefH = wantsHeads(lc);
      const wantAnchorH = lc.modifier === 'magnetic' ? prefH : !prefH;
      let bestIdx = anchors.length - 1;
      let bestScore = -Infinity;
      for (let i = 0; i < anchors.length; i++) {
        const anc = anchors[i];
        const ancH = anc.modifier === 'cracked' ? 1.0 : (anc.headsChance ?? 0.5);
        const matchScore = wantAnchorH ? ancH : (1 - ancH);
        if (matchScore > bestScore) {
          bestScore = matchScore;
          bestIdx = i;
        }
      }
      anchors.splice(bestIdx + 1, 0, lc);
    }
    st.coins = anchors;
  } else {
    st.coins = baseOrder;
  }
}

function evaluateBestModTarget(mod, st, opts = {}) {
  if (!st.coins || st.coins.length === 0) return null;
  const bagStats = getBagStats(st);
  let best = null;
  let bestGain = -Infinity;

  for (let i = 0; i < st.coins.length; i++) {
    const c = st.coins[i];
    if (c.modifier === mod.id) continue;
    // Don't overwrite a permanent double_headed / double_tailed unless upgrading with something strictly better
    const cur = estimateCoinValue(c, st);
    let simMod = mod.id;
    let simChance = c.headsChance;
    if (typeof mod.headsChance === 'number') simChance = mod.headsChance;
    else if (mod.id === 'magnetic' || mod.id === 'polarized') {
      // Check if we have a good anchor coin
      const otherAnchors = st.coins.filter((_, idx) => idx !== i);
      if (otherAnchors.length === 0) continue;
      const bestAnc = otherAnchors.reduce((acc, a) => {
        const aH = a.modifier === 'cracked' ? 1 : (a.headsChance ?? 0.5);
        const effH = mod.id === 'magnetic' ? aH : (1 - aH);
        const prefH = cur.valH >= cur.valT;
        const sc = prefH ? effH : (1 - effH);
        return sc > acc.sc ? { sc, effH } : acc;
      }, { sc: -1, effH: 0.5 });
      simChance = bestAnc.effH;
    }

    const fake = { ...c, modifier: simMod, headsChance: simChance };
    let afterVal = estimateCoinValue(fake, st).total;

    // Extra synergy for Minter's Stamp if turning an unmodified coin into a modified one
    if ((!c.modifier || c.modifier === 'none') && st.coins.some(x => x.id === 'minters_stamp')) {
      afterVal += 16;
    }
    // Rainbow strategy strongly wants Tails-favoring mods on Unicorn Coin & Alchemist's Seal!
    if (opts.strategy === 'rainbow' && (c.id === 'unicorn_coin' || c.id === 'alchemists_seal')) {
      if (mod.id === 'double_tailed' || mod.id === 'weighted_tails' || mod.id === 'cracked') afterVal += 28;
    }
    // Don't crack a heavily scaled Forge Medallion
    if (mod.id === 'cracked' && c.id === 'forge_medallion' && (c.storedMult || 0) >= 600) {
      afterVal -= 45;
    }

    const gain = afterVal - cur.total;
    if (gain > bestGain) {
      bestGain = gain;
      best = { idx: i, coin: c, gain };
    }
  }
  return best;
}

function scoreTileForDraft(tile, st, opts = {}) {
  const bagStats = getBagStats(st);
  const a = tile.pipA;
  const b = tile.enhancement === 'wild_pip' ? -1 : tile.pipB;
  const isRainbowStrat = opts.strategy === 'rainbow';
  let val = 0;

  if (a === -1 || b === -1) val += 18;
  val += ((a > 0 ? a : 0) + (b > 0 ? b : 0)) * 1.15;
  if (a === b && a >= 0) val += 8;
  if (a === 7 || b === 7) val += 7;
  if (a === 8 || b === 8) val += 9;
  if (a === 9 || b === 9) val += 12;

  const enhScore = { crystal: 24, phantom: 18, charged: 13, rubber: isRainbowStrat ? 16 : 13, obsidian: isRainbowStrat ? 4 : 11 }[tile.enhancement] || 0;
  const pipScore = {
    iron: 16, clover: 16,
    rainbow: isRainbowStrat ? (48 + bagStats.rainbowCount * 5) : (12 + bagStats.rainbowCount * 3),
    gilded: 13, vampire: 11, math: 10
  }[tile.pipType] || 0;
  val += enhScore + pipScore;

  // Coin synergy
  for (const c of (st.coins || [])) {
    const trig = c.triggerDef || {};
    if ((trig.type === 'PIP_MATCH' || trig.type === 'PIP_PARITY' || trig.type === 'PIP_OR_PIP_TYPE') && Array.isArray(trig.pips)) {
      if (trig.pips.includes(a) || trig.pips.includes(b)) val += (c.rarity === 'Rare' ? 11 : 6);
    }
    if (trig.type === 'PIP_OR_PIP_TYPE' && trig.pipType && tile.pipType === trig.pipType) val += 11;
    if (trig.type === 'DOUBLE' && ((a === b && a >= 0) || a === 9 || b === 9)) val += 12;
    if (trig.type === 'ENHANCED_TILE' && (enhScore > 0 || pipScore > 0)) val += 11;
    if (trig.type === 'TILE_PIP_SUM_MIN' && ((a > 0 ? a : 0) + (b > 0 ? b : 0)) >= (trig.minSum || 10)) val += 12;
  }
  return val;
}

function pickBestTileForUpgrade(sample, upg, st, opts = {}) {
  let best = sample[0];
  let bestScore = -Infinity;
  const bp = st.baseTilePip ?? 3;
  // Collect pips already present on existing Rainbow tiles so new Rainbows connect easily!
  const rainbowPips = new Set();
  for (const m of (st.masterBag || [])) {
    if (m.pipType === 'rainbow') {
      if (m.pipA >= 0) rainbowPips.add(m.pipA);
      if (m.pipB >= 0) rainbowPips.add(m.pipB);
    }
  }
  for (const t of sample) {
    const after = upg.kind === 'pipType'
      ? { ...t, pipType: upg.id }
      : { ...t, enhancement: upg.id };
    let sc = scoreTileForDraft(after, st, opts);
    // Painting the Center Anchor Base Tile (e.g. 3-3) Rainbow makes it a 4-way Rainbow hub on EVERY node!
    if (upg.id === 'rainbow') {
      if (t.pipA === bp && t.pipB === bp) sc += 90;
      else if (t.pipA === bp || t.pipB === bp) sc += 22; // connects directly to base hub!
      if (rainbowPips.has(t.pipA) || rainbowPips.has(t.pipB)) sc += 14;
      if (t.pipA === t.pipB && t.pipA >= 0) sc += 12; // doubles split 3 ways for Rainbow web!
    }
    // In Rainbow strategy, avoid overwriting existing Rainbow pips with a different pipType!
    if (opts.strategy === 'rainbow' && upg.kind === 'pipType' && upg.id !== 'rainbow' && t.pipType === 'rainbow') {
      sc -= 120;
    }
    // In Rainbow strategy, love stacking Crystal/Phantom onto existing Rainbow tiles!
    if (opts.strategy === 'rainbow' && upg.kind === 'enhancement' && upg.id !== 'obsidian' && t.pipType === 'rainbow') {
      sc += 24;
    }
    // Avoid putting Obsidian on a double or Crystal/Rainbow hub
    if (upg.id === 'obsidian') {
      if (t.pipA === t.pipB) sc -= 14;
      if (t.pipType === 'rainbow') sc -= 12;
    }
    // Prefer putting Iron / Rubber on non-double high-pip tiles
    if (upg.id === 'iron' || upg.id === 'rubber') {
      if (t.pipA !== t.pipB) sc += 5;
    }
    // Prefer putting Clover on tiles that match multiple coins
    if (upg.id === 'clover') {
      let coinHits = 0;
      for (const c of (st.coins || [])) {
        const trig = c.triggerDef || {};
        if ((trig.type === 'PIP_MATCH' || trig.type === 'PIP_PARITY') && Array.isArray(trig.pips)) {
          if (trig.pips.includes(t.pipA) || trig.pips.includes(t.pipB)) coinHits++;
        }
        if (trig.type === 'DOUBLE' && t.pipA === t.pipB) coinHits++;
      }
      sc += coinHits * 9;
    }
    // Prefer putting Math on tiles with pips in 1..5 so both + and - work
    if (upg.id === 'math') {
      if (t.pipA >= 0 && t.pipA <= 5) sc += 4;
      if (t.pipB >= 2) sc += 4;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = t;
    }
  }
  return best;
}

function scoreKitValue(kit, st, opts = {}) {
  const bagStats = getBagStats(st);
  const isRainbowStrat = opts.strategy === 'rainbow';
  const base = {
    crystal: 22, phantom: 18, iron: 16, clover: 16,
    rainbow: isRainbowStrat ? 65 : (12 + bagStats.rainbowCount * 3.5),
    gilded: (st.sector || 1) <= 3 ? 16 : 9,
    charged: 12 + (st.coins?.length || 0) * 1.4,
    vampire: 11, rubber: isRainbowStrat ? 15 : 12, math: 9,
    obsidian: (st.sector || 1) <= 2 ? 13 : 6
  }[kit.id] || 8;
  // In Rainbow strategy, skip other pipType kits so we don't dilute or overwrite Rainbow paint!
  if (isRainbowStrat && kit.kind === 'pipType' && kit.id !== 'rainbow') return 3;
  const alch = (st.coins || []).some(c => c.id === 'alchemists_seal') ? 9 : 0;
  const uni = kit.id === 'rainbow' && (st.coins || []).some(c => c.id === 'unicorn_coin') ? 6 : 0;
  return base + alch + uni;
}

// Resolve any pending Master Forge upgrades earned from Loop Vaults
function resolvePendingForge(engine, telemetry, mode, opts = {}) {
  const st = engine.sim.state;
  const forge = st.pendingForge;
  if (!forge || !forge.upgrades || forge.upgrades.length === 0) return;

  for (const upg of forge.upgrades) {
    if (upg.status !== 'pending') continue;
    const eligible = engine.sim.getEligibleEnhTiles(upg);
    if (eligible.length === 0) {
      upg.status = 'skipped';
      continue;
    }
    const sample = engine.sim.shuffle([...eligible]).slice(0, 5);
    // In Rainbow strategy, never overwrite Rainbow tiles with another pipType
    if (opts.strategy === 'rainbow' && upg.kind === 'pipType' && upg.id !== 'rainbow') {
      const nonRain = sample.filter(t => t.pipType !== 'rainbow');
      if (nonRain.length === 0) { upg.status = 'skipped'; continue; }
    }
    // In smart mode, skip Obsidian late-game if all sampled tiles are key hubs
    if (mode !== 'random' && upg.id === 'obsidian' && (st.sector || 1) >= 4) {
      const nonHub = sample.filter(t => t.pipA !== t.pipB && t.enhancement === 'none');
      if (nonHub.length === 0) {
        upg.status = 'skipped';
        continue;
      }
    }
    const chosen = mode === 'random'
      ? sample[Math.floor(engine.random() * sample.length)]
      : pickBestTileForUpgrade(sample, upg, st, opts);
    const real = st.masterBag.find(m => m.uid === chosen.uid);
    if (real) {
      if (upg.kind === 'pipType') real.pipType = upg.id;
      else real.enhancement = upg.id;
      if (telemetry) telemetry.recordUpgradeAcquired(upg.kind, upg.id);
    }
    upg.status = 'applied';
  }
  st.pendingForge = null;
}

function runShopPhase(engine, telemetry, opts = {}) {
  const st = engine.sim.state;
  const mode = opts.mode || 'smart';
  if (!st.shop) engine.sim.refreshShopStock();

  // Log coins offered in initial shop stock
  if (telemetry && st.shop.coins) {
    for (const c of st.shop.coins) telemetry.recordCoinOffered(c.id);
  }

  if (mode === 'random') {
    // Simple random shop buyer for baseline comparison
    for (let i = 0; i < (st.shop.coins || []).length; i++) {
      const c = st.shop.coins[i];
      if (!c.sold && st.money >= c.cost && st.coins.length < st.maxCoinSlots && engine.random() < 0.65) {
        st.money -= c.cost;
        c.sold = true;
        const cloned = engine.sim.cloneCoin(c);
        st.coins.push(cloned);
        if (telemetry) telemetry.recordCoinBought(cloned);
      }
    }
    const mod = st.shop.mod;
    if (mod && !mod.sold && st.money >= mod.cost && st.coins.length > 0 && engine.random() < 0.45) {
      st.money -= mod.cost;
      mod.sold = true;
      const tCoin = st.coins[Math.floor(engine.random() * st.coins.length)];
      tCoin.modifier = mod.id;
      tCoin.headsChance = engine.sim.getHeadsChanceForModifier(mod.id);
      if (telemetry) telemetry.recordModifierApplied(mod.id, tCoin.id);
    }
    const enh = st.shop.enh;
    const elig = enh ? engine.sim.getEligibleEnhTiles(enh) : [];
    if (enh && !enh.sold && st.money >= enh.cost && elig.length > 0 && engine.random() < 0.45) {
      st.money -= enh.cost;
      enh.sold = true;
      const sample = engine.sim.shuffle([...elig]).slice(0, 5);
      const pick = sample[Math.floor(engine.random() * sample.length)];
      const real = st.masterBag.find(m => m.uid === pick.uid);
      if (real) {
        if (enh.kind === 'pipType') real.pipType = enh.id;
        else real.enhancement = enh.id;
        if (telemetry) telemetry.recordUpgradeAcquired(enh.kind, enh.id);
      }
    }
    return;
  }

  // Reserve floor for interest & Ledger Token (relaxed in Sector 1 when filling coin slots!)
  const hasLedger = st.coins.some(c => c.id === 'ledger_token');
  const getBankFloor = () => {
    if (st.coins.length < 3) return 0; // Fill core coin slots ASAP!
    const step = st.interestStep || 10;
    if (hasLedger) return Math.min(50, (st.interestCap || 5) * step);
    return (st.sector || 1) >= 2 ? Math.min(30, (st.interestCap || 5) * Math.round(step * 0.6)) : 0;
  };

  let rerollsDone = 0;
  const maxRerolls = st.ownedVouchers.includes('loaded_table') ? 3 : 2;

  for (let shopLoop = 0; shopLoop < 5; shopLoop++) {
    let boughtAnything = false;

    // 1. Evaluate Shop Coins (buying into open slot OR selling weakest coin to upgrade!)
    const coinOrder = (st.shop.coins || [])
      .map((c, idx) => ({ c, idx, evalRes: estimateCoinValue(c, st, opts) }))
      .filter(x => !x.c.sold)
      .sort((a, b) => (b.evalRes.total / b.c.cost) - (a.evalRes.total / a.c.cost));

    for (const item of coinOrder) {
      const { c, evalRes } = item;
      const floor = getBankFloor();
      const canSpend = st.money - c.cost >= floor || st.coins.length < st.maxCoinSlots;
      if (!canSpend) continue;

      if (st.coins.length < st.maxCoinSlots) {
        // Open slot: buy if affordable and value clears sensible bar
        const minBar = st.coins.length < 3 ? 5 : 9;
        if (st.money >= c.cost && evalRes.total >= minBar) {
          st.money -= c.cost;
          c.sold = true;
          const cloned = engine.sim.cloneCoin(c);
          st.coins.push(cloned);
          if (telemetry) telemetry.recordCoinBought(cloned);
          boughtAnything = true;
        }
      } else {
        // Slots full: consider selling weakest coin if the new coin is substantially stronger!
        let weakIdx = -1, weakVal = Infinity;
        for (let ci = 0; ci < st.coins.length; ci++) {
          const curVal = estimateCoinValue(st.coins[ci], st, opts).total;
          if (curVal < weakVal) { weakVal = curVal; weakIdx = ci; }
        }
        const refund = weakIdx >= 0 ? Math.floor(st.coins[weakIdx].cost / 2) : 0;
        if (weakIdx >= 0 && st.money + refund >= c.cost && evalRes.total > weakVal * 1.38 + 8) {
          const sold = st.coins.splice(weakIdx, 1)[0];
          st.money += Math.floor(sold.cost / 2);
          st.money -= c.cost;
          c.sold = true;
          const cloned = engine.sim.cloneCoin(c);
          st.coins.push(cloned);
          if (telemetry) telemetry.recordCoinBought(cloned);
          boughtAnything = true;
        }
      }
    }

    // 2. Evaluate Coin Modifier
    const mod = st.shop.mod;
    if (mod && !mod.sold && st.money >= mod.cost && st.coins.length > 0) {
      const target = evaluateBestModTarget(mod, st, opts);
      const minGain = st.money - mod.cost >= getBankFloor() ? 7 : 14;
      if (target && target.gain >= minGain) {
        st.money -= mod.cost;
        mod.sold = true;
        target.coin.modifier = mod.id;
        target.coin.headsChance = engine.sim.getHeadsChanceForModifier(mod.id);
        if (telemetry) telemetry.recordModifierApplied(mod.id, target.coin.id);
        boughtAnything = true;
      }
    }

    // 3. Evaluate Tile Enhancement / Pip Paint Kit
    const enh = st.shop.enh;
    if (enh && !enh.sold && st.money >= enh.cost) {
      const elig = engine.sim.getEligibleEnhTiles(enh);
      const kitVal = scoreKitValue(enh, st, opts);
      const isRainbowKitPriority = opts.strategy === 'rainbow' && enh.id === 'rainbow';
      const minKitVal = isRainbowKitPriority ? 5 : (st.money - enh.cost >= getBankFloor() ? 10 : 17);
      if (elig.length > 0 && kitVal >= minKitVal) {
        st.money -= enh.cost;
        enh.sold = true;
        const sample = engine.sim.shuffle([...elig]).slice(0, 5);
        const chosen = pickBestTileForUpgrade(sample, enh, st, opts);
        const real = st.masterBag.find(m => m.uid === chosen.uid);
        if (real) {
          if (enh.kind === 'pipType') real.pipType = enh.id;
          else real.enhancement = enh.id;
          if (telemetry) telemetry.recordUpgradeAcquired(enh.kind, enh.id);
        }
        boughtAnything = true;
      }
    }

    // 4. Evaluate Grab Bags (Mint Bag first when slots open, then Quarry/Tile bags)
    for (const bag of (st.shop.bags || [])) {
      if (bag.sold || st.money < bag.cost) continue;
      const afterBank = st.money - bag.cost;

      if (bag.kind === 'mint_bag') {
        const wantMint = st.coins.length < st.maxCoinSlots || (afterBank >= getBankFloor() && (st.sector || 1) >= 2);
        if (!wantMint) continue;
        st.money -= bag.cost;
        bag.sold = true;
        const preModPool = ['weighted', 'weighted_tails', 'magnetic', 'polarized'];
        const picks = engine.sim.pickEligibleCoins(bag.choices).map(c => {
          const preMod = engine.random() < 0.35 ? preModPool[Math.floor(engine.random() * preModPool.length)] : 'none';
          return { ...c, preMod };
        });
        for (const p of picks) if (telemetry) telemetry.recordCoinOffered(p.id);

        if (picks.length > 0) {
          const ranked = picks.map(p => ({ p, val: estimateCoinValue(p, st, opts).total })).sort((a, b) => b.val - a.val);
          const top = ranked[0];
          if (st.coins.length < st.maxCoinSlots) {
            const cloned = engine.sim.cloneCoin(top.p, top.p.preMod);
            st.coins.push(cloned);
            if (telemetry) {
              telemetry.recordCoinBought(cloned);
              if (top.p.preMod !== 'none') telemetry.recordModifierApplied(top.p.preMod, cloned.id);
            }
          } else {
            let weakIdx = -1, weakVal = Infinity;
            for (let ci = 0; ci < st.coins.length; ci++) {
              const curVal = estimateCoinValue(st.coins[ci], st, opts).total;
              if (curVal < weakVal) { weakVal = curVal; weakIdx = ci; }
            }
            if (weakIdx >= 0 && top.val > weakVal * 1.2) {
              const sold = st.coins.splice(weakIdx, 1)[0];
              st.money += Math.floor(sold.cost / 2);
              const cloned = engine.sim.cloneCoin(top.p, top.p.preMod);
              st.coins.push(cloned);
              if (telemetry) {
                telemetry.recordCoinBought(cloned);
                if (top.p.preMod !== 'none') telemetry.recordModifierApplied(top.p.preMod, cloned.id);
              }
            }
          }
        }
        boughtAnything = true;
      } else if (bag.kind === 'quarry_bag') {
        const wantQuarry = afterBank >= getBankFloor() && st.masterBag.length < 36;
        if (!wantQuarry) continue;
        st.money -= bag.cost;
        bag.sold = true;
        const options = engine.sim.generateGrabBagTiles(bag);
        options.sort((a, b) => scoreTileForDraft(b, st) - scoreTileForDraft(a, st));
        for (let k = 0; k < Math.min(bag.picks, options.length); k++) {
          const chosen = options[k];
          st.masterBag.push(chosen);
          if (telemetry) telemetry.recordDraftTileAdded(chosen);
        }
        boughtAnything = true;
      } else if (bag.kind === 'tile_bag') {
        const alchBonus = st.coins.some(c => c.id === 'alchemists_seal');
        const rainPriority = opts.strategy === 'rainbow';
        const wantTileBag = (rainPriority ? afterBank >= 0 : afterBank >= getBankFloor() + (alchBonus ? 0 : 4)) && st.masterBag.length < 38;
        if (!wantTileBag) continue;
        st.money -= bag.cost;
        bag.sold = true;
        const options = engine.sim.generateGrabBagTiles(bag);
        options.sort((a, b) => scoreTileForDraft(b, st, opts) - scoreTileForDraft(a, st, opts));
        for (let k = 0; k < Math.min(bag.picks, options.length); k++) {
          const chosen = options[k];
          if (chosen.pipType === 'rainbow' || scoreTileForDraft(chosen, st, opts) >= 16) {
            st.masterBag.push(chosen);
            if (telemetry) telemetry.recordDraftTileAdded(chosen);
          }
        }
        boughtAnything = true;
      }
    }

    // 5. Evaluate Chisel ($4) to trim weak plain tiles when bag is bloated & bank is healthy
    const chiselThresh = opts.strategy === 'rainbow' ? 18 : 22;
    if (!st.shop.chiselUsed && st.money - 4 >= getBankFloor() + (opts.strategy === 'rainbow' ? 2 : 6) && st.masterBag.length > chiselThresh) {
      st.money -= 4;
      st.shop.chiselUsed = true;
      const sample = engine.sim.shuffle([...st.masterBag]).slice(0, 5);
      sample.sort((a, b) => scoreTileForDraft(a, st, opts) - scoreTileForDraft(b, st, opts));
      const worst = sample[0];
      if (worst && worst.enhancement === 'none' && worst.pipType === 'none' && scoreTileForDraft(worst, st, opts) < 16) {
        st.masterBag = st.masterBag.filter(m => m.uid !== worst.uid);
      }
    }

    // 6. Evaluate 50/50 Shop Gamble & Stamp Card!
    const g = st.shop.gamble;
    if (g && !g.sold && st.money >= g.cost && engine.sim.isGambleEligible(g)) {
      const card = st.stampCard;
      const needsStamp = card && card.reward && !card.completed;
      const bankAfter = st.money - g.cost;
      let shouldTake = false;
      let pickCtx = {};

      if (g.id === 'wild_pip_roulette' && bankAfter >= getBankFloor() - 2) {
        // Both sides are strictly positive (turns a half Wild + 1 stamp)!
        shouldTake = true;
      } else if (g.id === 'double_or_nothing' && needsStamp && bankAfter >= Math.max(8, getBankFloor())) {
        // Low-risk 10% stake to advance Stamp Card safely!
        shouldTake = true;
        pickCtx = { pct: 10 };
      } else if (g.id === 'curse_broker' && (st.curses.length > 0 ? bankAfter >= 2 : (needsStamp && bankAfter >= getBankFloor() + 6))) {
        shouldTake = true;
      } else if ((g.id === 'high_low_double' || g.id === 'pip_surge' || g.id === 'quarry_gamble' || g.id === 'phantom_or_obsidian') && needsStamp && bankAfter >= getBankFloor() + 4) {
        shouldTake = true;
      } else if (g.id === 'mint_or_crack' && needsStamp && bankAfter >= getBankFloor() + 6 && st.coins.some(c => c.modifier === 'none')) {
        shouldTake = true;
      }

      if (shouldTake) {
        st.money -= g.cost;
        g.sold = true;
        if (g.mode === 'pick_wild') {
          const elig = st.masterBag.filter(t => t.pipA !== -1 && t.pipB !== -1);
          const sample = engine.sim.shuffle([...elig]).slice(0, 5);
          // Put Wild on a tile with a weak/low pip half so turning either half Wild is huge
          sample.sort((a, b) => Math.min(a.pipA, a.pipB) - Math.min(b.pipA, b.pipB));
          pickCtx = { tile: sample[0] };
        }
        const spec = engine.sim.buildShowdownSpec(g, pickCtx);
        const isHeads = engine.random() < 0.5;
        spec.apply(isHeads);
        engine.sim.awardStamp(1);
        boughtAnything = true;
      }
    }

    // 7. Reroll if we still have open coin slots or surplus cash and haven't hit reroll cap
    const maxRer = opts.strategy === 'rainbow' ? maxRerolls + 1 : maxRerolls;
    const wantReroll = rerollsDone < maxRer
      && st.money >= st.shop.rerollCost + 5
      && (st.coins.length < st.maxCoinSlots || opts.strategy === 'rainbow' || st.money - st.shop.rerollCost >= getBankFloor() + 8);
    if (wantReroll) {
      st.money -= st.shop.rerollCost;
      st.shop.rerollCost++;
      rerollsDone++;
      engine.sim.rollMainStock();
      if (telemetry && st.shop.coins) {
        for (const c of st.shop.coins) telemetry.recordCoinOffered(c.id);
      }
      continue;
    }

    if (!boughtAnything) break;
  }

  // Always optimize left-to-right coin ordering before leaving shop!
  optimizeCoinOrder(st);
}

// Smart Metro Web Map Node Selector
function chooseNextMapNode(engine, mode = 'smart') {
  const st = engine.sim.state;
  const map = st.map;
  if (!map) return null;

  const vis = engine.sim.computeNodeVisibility(map);
  const unlocked = map.nodes.filter(n => vis.get(n.id)?.state === 'unlocked');
  if (unlocked.length === 0) return null;

  if (mode === 'random') {
    return unlocked[Math.floor(engine.random() * unlocked.length)];
  }

  // Build adjacency list for true Fog-of-War scouting (only unlocked + scouted nodes are visible)
  const adj = new Map();
  for (const n of map.nodes) adj.set(n.id, []);
  for (const [a, b] of map.edges) {
    if (adj.has(a) && adj.has(b)) {
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
  }
  const visibleBoss = map.nodes.find(n => n.type === 'boss' && vis.get(n.id)?.state !== 'hidden');
  const conqueredInSector = map.nodes.filter(n => n.conquered).length;
  const readyForBoss = st.coins.length >= Math.min(st.maxCoinSlots, 2 + st.sector) || conqueredInSector >= 4;

  let bestNode = unlocked[0];
  let bestScore = -Infinity;

  for (const n of unlocked) {
    let sc = 0;

    if (visibleBoss) {
      // Once Boss is unlocked or scouted, head toward it if ready
      if (n.id === visibleBoss.id) {
        sc += readyForBoss ? 120 : 20;
      } else if ((adj.get(n.id) || []).includes(visibleBoss.id)) {
        sc += readyForBoss ? 65 : 15;
      }
    } else {
      // True Fog-of-War exploration: favor nodes that reveal hidden territory & follow Red Boss Line
      let reveals = 0;
      for (const nb of (adj.get(n.id) || [])) {
        if (vis.get(nb)?.state === 'hidden') reveals += 2;
        for (const nb2 of (adj.get(nb) || [])) {
          if (vis.get(nb2)?.state === 'hidden') reveals += 1;
        }
      }
      sc += reveals * 3;
      if ((n.lines || []).includes('red')) sc += 18;
    }

    // Check if conquering this node completes (or progresses) a Loop-Pocket Treasure!
    for (const lp of (map.loops || [])) {
      if (lp.claimed || !lp.nodeIds.includes(n.id)) continue;
      const remaining = lp.nodeIds.filter(id => !map.nodes[id].conquered).length;
      const trVal = lp.treasure?.id === 'vault_coin' ? 28
        : lp.treasure?.id === 'forge' ? 24
        : lp.treasure?.id === 'stamp_vault' ? 18
        : (st.curses.length > 0 ? 32 : 14);
      if (remaining === 1) sc += trVal; // Immediate loop treasure claim!
      else if (remaining === 2) sc += trVal * 0.35;
    }

    // Node type preferences
    if (n.type === 'standard') sc += 6;
    if (n.type === 'surge') sc += (st.coins.length >= 3 ? 4 : -4);
    if (n.type === 'anomaly') {
      const aId = n.anomaly?.id;
      if (aId === 'short_fuse' || aId === 'dead_slot' || aId === 'heavy_gravity') sc -= 8;
      else sc += 2;
    }
    if (n.type === 'curse') {
      sc -= 26; // Strongly avoid permanent curses unless forced!
    }

    // Slight payout preference
    sc += (n.payout || 4) * 0.5;

    if (sc > bestScore) {
      bestScore = sc;
      bestNode = n;
    }
  }
  return bestNode;
}

module.exports = {
  estimateCoinValue,
  optimizeCoinOrder,
  resolvePendingForge,
  runShopPhase,
  chooseNextMapNode
};
