'use strict';

// === DETERMINISTIC EXPECTED-VALUE WAVE EVALUATOR & LIVE PARITY CHECKER ===

function isCoinDisabledForState(st, coin) {
  return !!coin && (st.activeBoss?.id === 'tarnish' || st.activeAnomaly?.id === 'dead_slot')
    && st.tarnishedCoinId === coin.instanceId;
}

// Deterministic Expected-Value BFS wave evaluator (zero mutation, zero RNG!)
// Used by the tactical AI so it naturally plays to every coin, tile, and board mechanic.
function evaluateExpectedWave(sim) {
  const st = sim.state;
  let livePips = 0;
  let liveMult = st.activeAnomaly?.id === 'short_fuse' ? 175 : 100;
  let waveRainbowChain = 0;
  let expMoney = 0;
  let unicornPaints = 0;
  let forgeLoops = 0;

  const hasActiveCoinEV = (coinId) => st.coins.some(c => c.id === coinId && !isCoinDisabledForState(st, c));
  const oddsMultEV = hasActiveCoinEV('fates_farthing') ? 2 : 1;
  const isEffectiveDoubleEV = (node) => {
    if (!node) return false;
    if (node.isDouble) return true;
    if (node.pipA === node.pipB && node.pipA >= 0) return true;
    if (node.pipA === 9 || node.pipB === 9) return true;
    if (hasActiveCoinEV('sevenpence')) {
      const sum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
      if (sum === 7) return true;
    }
    return false;
  };
  const resolveEffectiveCoinEV = (coinIdx) => {
    const own = st.coins[coinIdx];
    if (!own) return null;
    if (own.triggerDef?.type !== 'COPY_RIGHT_COIN') return { own, target: own, targetIdx: coinIdx, isCopy: false };
    let cur = coinIdx + 1;
    const seen = new Set([coinIdx]);
    while (cur < st.coins.length && !seen.has(cur) && st.coins[cur]?.triggerDef?.type === 'COPY_RIGHT_COIN') {
      seen.add(cur);
      cur++;
    }
    const target = cur < st.coins.length ? st.coins[cur] : null;
    if (!target || isCoinDisabledForState(st, target)) return { own, target: null, targetIdx: -1, isCopy: true };
    return { own, target, targetIdx: cur, isCopy: true };
  };

  const coinExpHeads = st.coins.map(c => {
    if (st.activeAnomaly?.id === 'headwind') return 1;
    if (st.activeAnomaly?.id === 'tailwind') return 0;
    if (c.modifier === 'cracked') return 1;
    let chance = c.headsChance;
    if (oddsMultEV > 1) {
      if (c.modifier === 'weighted') chance = 1.0;
      else if (c.modifier === 'weighted_tails') chance = 0.0;
    }
    if (c.modifier !== 'double_headed' && c.modifier !== 'double_tailed' && chance > 0 && chance < 1) {
      if (st.activeAnomaly?.id === 'tails_tide') chance = 0.25;
      else if (st.activeAnomaly?.id === 'heads_rush') chance = 0.75;
    }
    return chance;
  });
  const lastProbH = st.coins.map(() => null);
  const coinStored = st.coins.map(c =>
    (typeof c.storedMult === 'number' && c.storedMult > 0) ? c.storedMult : (c.triggerDef?.baseStoredMult || 0)
  );
  const coinStoredX = st.coins.map(c =>
    (typeof c.storedXMult === 'number' && c.storedXMult > 0) ? c.storedXMult : (c.triggerDef?.baseStoredXMult || 0)
  );
  const coinStoredPips = st.coins.map(c =>
    (typeof c.storedPips === 'number' && c.storedPips > 0) ? c.storedPips : (c.triggerDef?.baseStoredPips || 0)
  );

  function applySideEV(effect, coin, coinIdx, node, weight, opts = {}) {
    if (!effect || weight <= 0) return;
    const units = opts.unitCount || 1;
    if (effect.addPips) livePips += effect.addPips * weight;
    if (effect.addMult) liveMult += effect.addMult * weight;
    if (effect.addMoney) expMoney += effect.addMoney * weight;
    if (effect.xMult) {
      const factor = 1 + ((effect.xMult / 100) - 1) * weight;
      liveMult *= factor;
    }
    if (effect.addPipsPerUnit) livePips += effect.addPipsPerUnit * units * weight;
    if (effect.addMultPerUnit) liveMult += effect.addMultPerUnit * units * weight;
    if (effect.xMultPerUnit) {
      const single = Math.pow(effect.xMultPerUnit / 100, units);
      liveMult *= (1 + (single - 1) * weight);
    }
    if (effect.addMultPerFiveBanked) {
      const fives = Math.floor((st.money + expMoney) / 5);
      liveMult += fives * effect.addMultPerFiveBanked * weight;
    }
    if (effect.rescoreTile && node) {
      const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
      livePips += p * weight;
    }
    if (effect.retriggerTarget === 'TERMINAL' && node) {
      const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
      livePips += p * (effect.count || 2) * weight;
    } else if (effect.retriggerTarget === 'BASE') {
      const base = st.boardNodes[0];
      if (base) {
        const p = (base.pipA > 0 ? base.pipA : 0) + (base.pipB > 0 ? base.pipB : 0);
        livePips += p * (effect.count || 2) * weight;
      }
    }
    if (effect.doubleGrowthThisTurn && (opts.forgeGrowthTriggers || 0) > 0) {
      coinStored[coinIdx] += opts.forgeGrowthTriggers * (coin.triggerDef?.permanentAddMultPerTrigger || 200) * weight;
    }
    if (effect.applyStoredMult && coinStored[coinIdx] > 0) {
      liveMult += coinStored[coinIdx] * weight;
    }
    if (effect.applyStoredMultAsPips) {
      const rawM = coinStored[coinIdx] || coin.triggerDef?.baseStoredMult || 200;
      livePips += Math.round(rawM / 100) * effect.applyStoredMultAsPips * weight;
    }
    if (effect.dissolveEnhancement) {
      const hasEnh = st.boardNodes.some(n => n.enhancement && n.enhancement !== 'none');
      if (hasEnh) coinStoredX[coinIdx] += (coin.triggerDef?.permanentAddXMultPerDissolve || 25) * weight;
    }
    if (effect.applyStoredXMult) {
      const xm = coinStoredX[coinIdx] || coin.triggerDef?.baseStoredXMult || 125;
      liveMult *= (1 + ((xm / 100) - 1) * weight);
    }
    if (effect.applyHalfStoredXMult) {
      const xm = coinStoredX[coinIdx] || coin.triggerDef?.baseStoredXMult || 125;
      const half = Math.max(110, 100 + Math.floor((xm - 100) / 2));
      liveMult *= (1 + ((half / 100) - 1) * weight);
    }
    if (effect.doublePipGrowthThisTurn && opts.stepGrowthTriggered) {
      coinStoredPips[coinIdx] += (coin.triggerDef?.permanentAddPipsPerTrigger || 4) * weight;
    }
    if (effect.applyStoredPips) {
      const sp = coinStoredPips[coinIdx] || coin.triggerDef?.baseStoredPips || 12;
      livePips += sp * weight;
    }
    if (effect.addXMultPerCurse) {
      const curses = Array.isArray(st.curses) ? st.curses.length : 0;
      const totalX = (effect.baseXMult || 110) + curses * effect.addXMultPerCurse;
      liveMult *= (1 + ((totalX / 100) - 1) * weight);
    }
    if (effect.addMultPerCurse) {
      const curses = Array.isArray(st.curses) ? st.curses.length : 0;
      const totalM = Math.max(effect.minMult || 200, curses * effect.addMultPerCurse);
      liveMult += totalM * weight;
    }
    if ((effect.addMultPerLowestHeldPip || effect.addPipsPerLowestHeldPip) && Array.isArray(st.hand) && st.hand.length > 0) {
      let minSum = Infinity;
      for (const t of st.hand) {
        const s = (t.pipA > 0 ? t.pipA : 0) + (t.pipB > 0 ? t.pipB : 0);
        if (s < minSum) minSum = s;
      }
      if (minSum < Infinity && minSum > 0) {
        if (effect.addMultPerLowestHeldPip) liveMult += minSum * effect.addMultPerLowestHeldPip * weight;
        if (effect.addPipsPerLowestHeldPip) livePips += minSum * effect.addPipsPerLowestHeldPip * weight;
      }
    }
    if (effect.fallbackAddPips) livePips += effect.fallbackAddPips * weight;
    if (effect.fallbackAddMult) liveMult += effect.fallbackAddMult * weight;
    if (effect.paintPipType && node) {
      const targetType = effect.paintPipType;
      if (effect.spreadAdjacent) {
        const canPaintSelf = node.pipType !== targetType && (effect.overwritePipType || !node.pipType || node.pipType === 'none');
        const canSpread = !canPaintSelf && (node.neighbors || []).some(nbId => {
          const nb = st.boardNodes[nbId];
          return nb && nb.pipType !== targetType && (effect.overwritePipType || !nb.pipType || nb.pipType === 'none');
        });
        if (canPaintSelf || canSpread) unicornPaints += weight;
        else livePips += 15 * weight;
      } else if (!node.pipType || node.pipType === 'none') {
        unicornPaints += weight;
      } else {
        livePips += 15 * weight;
      }
    }
  }

  function flipCoinEV(coinIdx, node, opts = {}) {
    const coin = st.coins[coinIdx];
    if (!coin) return;
    let pH = 0, pT = 0;
    if (coin.modifier === 'cracked') {
      pH = 1; pT = 1;
      lastProbH[coinIdx] = 1;
    } else if (coin.modifier === 'magnetic' && coinIdx > 0 && lastProbH[coinIdx - 1] !== null) {
      pH = lastProbH[coinIdx - 1];
      pT = 1 - pH;
      lastProbH[coinIdx] = pH;
    } else if (coin.modifier === 'polarized' && coinIdx > 0 && lastProbH[coinIdx - 1] !== null) {
      pH = 1 - lastProbH[coinIdx - 1];
      pT = 1 - pH;
      lastProbH[coinIdx] = pH;
    } else {
      pH = coinExpHeads[coinIdx];
      pT = 1 - pH;
      lastProbH[coinIdx] = pH;
    }

    if (sim.tileHasPipType(node, 'clover') && !(pH === 1 && pT === 1)) {
      const cloverOdds = Math.min(1, 0.5 * oddsMultEV);
      pH = pH + cloverOdds * (1 - pH);
      pT = pT + cloverOdds * (1 - pT);
    }

    const effRes = resolveEffectiveCoinEV(coinIdx);
    const effCoin = effRes?.target || coin;
    const effIdx = effRes?.target ? effRes.targetIdx : coinIdx;
    applySideEV(effCoin.heads, effCoin, effIdx, node, pH, opts);
    applySideEV(effCoin.tails, effCoin, effIdx, node, pT, opts);

    if (pT > 0 && !opts.fromTailsUpChain && effCoin.id !== 'tails_up_mark') {
      for (let j = 0; j < st.coins.length; j++) {
        const other = st.coins[j];
        const otherEff = resolveEffectiveCoinEV(j)?.target;
        if (j === coinIdx || otherEff?.triggerDef?.type !== 'OTHER_COIN_TAILS') continue;
        if (isCoinDisabledForState(st, other)) continue;
        const prevPips = livePips, prevMult = liveMult, prevMoney = expMoney;
        flipCoinEV(j, node, { fromTailsUpChain: true });
        livePips = prevPips + (livePips - prevPips) * pT;
        liveMult = prevMult + (liveMult - prevMult) * pT;
        expMoney = prevMoney + (expMoney - prevMoney) * pT;
      }
    }

    const pRetrig = !opts.fromRetrigger && node
      ? Math.min(1, (effCoin.heads?.retriggerTileFull ? pH : 0) + (effCoin.tails?.retriggerTileFull ? pT : 0))
      : 0;
    if (pRetrig > 0) {
      const prevPips = livePips, prevMult = liveMult, prevMoney = expMoney;
      scoreTileEV(node, opts.parentNode || null);
      triggerTileCoinsEV(node, nodeRings.get(node.id) ?? 0, { fromRetrigger: true, parentNode: opts.parentNode || null });
      livePips = prevPips + (livePips - prevPips) * pRetrig;
      liveMult = prevMult + (liveMult - prevMult) * pRetrig;
      expMoney = prevMoney + (expMoney - prevMoney) * pRetrig;
    }
  }

  function scoreTileEV(node, parentNode = null) {
    const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    livePips += p;
    if (sim.tileHasPipType(node, 'gilded') || node.enhancement === 'gold_inlaid') {
      expMoney += 2;
    }
    if (sim.tileHasPipType(node, 'rainbow')) {
      const connectedRainbow = node.neighbors.some(nbId => sim.tileHasPipType(st.boardNodes[nbId], 'rainbow'));
      if (connectedRainbow) {
        waveRainbowChain++;
        liveMult += 300 * waveRainbowChain;
      } else {
        liveMult += 100;
      }
    }
    if (sim.tileHasPipType(node, 'vampire') && parentNode) {
      const vp = (parentNode.pipA > 0 ? parentNode.pipA : 0) + (parentNode.pipB > 0 ? parentNode.pipB : 0);
      if (vp > 0) livePips += vp;
    }

    if (node.enhancement === 'obsidian') {
      livePips += 40;
      liveMult += 400;
    } else if (node.enhancement === 'crystal') {
      liveMult *= 1.5;
    } else if (node.enhancement === 'charged' && st.coins.length > 0) {
      const w = 1 / st.coins.length;
      const basePips = livePips, baseMult = liveMult, baseMoney = expMoney;
      let dP = 0, dM = 0, dMoney = 0;
      for (let ci = 0; ci < st.coins.length; ci++) {
        livePips = basePips; liveMult = baseMult; expMoney = baseMoney;
        flipCoinEV(ci, node, { fromRetrigger: true });
        dP += (livePips - basePips) * w;
        dM += (liveMult - baseMult) * w;
        dMoney += (expMoney - baseMoney) * w;
      }
      livePips = basePips + dP;
      liveMult = baseMult + dM;
      expMoney = baseMoney + dMoney;
    }
  }

  function triggerTileCoinsEV(node, ring, opts = {}) {
    const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    for (let i = 0; i < st.coins.length; i++) {
      const coin = st.coins[i];
      if (isCoinDisabledForState(st, coin)) continue;
      const res = resolveEffectiveCoinEV(i);
      const effCoin = res?.target;
      if (!effCoin) continue;
      const trig = effCoin.triggerDef || {};
      let match = false;
      if (trig.type === 'PIP_MATCH' && Array.isArray(trig.pips)) {
        match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
      } else if (trig.type === 'PIP_OR_PIP_TYPE') {
        const pipHit = Array.isArray(trig.pips) && (trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB));
        const typeHit = !!trig.pipType && sim.tileHasPipType(node, trig.pipType);
        match = pipHit || typeHit;
      } else if (trig.type === 'PIP_PARITY' && Array.isArray(trig.pips)) {
        match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
      } else if (trig.type === 'RING_MIN') {
        match = ring >= (trig.minRing || 3);
      } else if (trig.type === 'RING_RANGE') {
        match = ring >= (trig.minRing || 1) && ring <= (trig.maxRing || 2);
      } else if (trig.type === 'DOUBLE') {
        match = isEffectiveDoubleEV(node);
      } else if (trig.type === 'BENT_TILE') {
        match = !!node.isBent;
      } else if (trig.type === 'ENHANCED_TILE') {
        match = (!!node.enhancement && node.enhancement !== 'none')
          || sim.tileHasAnyPipType(node)
          || (!!node.centerBar && node.centerBar !== 'none');
      } else if (trig.type === 'TILE_PIP_SUM_MIN') {
        match = pipSum >= (trig.minSum || 10);
      } else if (trig.type === 'PIP_SUM_EQ') {
        match = pipSum === (trig.sum || 7);
      } else if (trig.type === 'OFF_PIP_BRIDGE') {
        match = !!node.isOffPipBridge;
      } else if (trig.type === 'FIRST_STEP_RETRIGGER') {
        match = !opts.fromRetrigger && ring === (trig.ring || 1);
      } else if (trig.type === 'DOUBLE_RETRIGGER') {
        match = !opts.fromRetrigger && isEffectiveDoubleEV(node);
      }
      if (match) flipCoinEV(i, node, { parentNode: opts.parentNode || null, fromRetrigger: !!opts.fromRetrigger });
    }
  }

  function triggerEventCoinsEV(evt, node, ring, evCtx = {}) {
    for (let i = 0; i < st.coins.length; i++) {
      const coin = st.coins[i];
      if (isCoinDisabledForState(st, coin)) continue;
      const res = resolveEffectiveCoinEV(i);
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
        if (evt === 'LOOP') {
          coinForgeTriggers = 1;
          forgeLoops++;
          if (!res.isCopy) coinStored[res.targetIdx] += (trig.permanentAddMultPerTrigger || 200);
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
          unitCount = (st.hand || []).filter(t => isEffectiveDoubleEV(t)).length;
          match = unitCount > 0;
        } else if (trig.type === 'ON_WAVE_FIRE_HELD_HAND') {
          match = (st.hand || []).length > 0;
        } else if (trig.type === 'SCALING_NO_DISCARD') {
          if (!res.isCopy && !st.discardedThisWave) {
            coinStored[res.targetIdx] += (trig.permanentAddMultPerWave || 200);
          }
          match = true;
        } else if (trig.type === 'SCALING_STEP_MIN') {
          const waveMaxRing = evCtx.maxRing ?? ring ?? 0;
          if (waveMaxRing >= (trig.minRing || 4)) {
            stepGrowthTriggered = true;
            if (!res.isCopy) coinStoredPips[res.targetIdx] += (trig.permanentAddPipsPerTrigger || 4);
          }
          match = true;
        } else if (trig.type === 'ON_WAVE_FIRE_PER_MODIFIED_COIN') {
          unitCount = st.coins.filter(c => c.modifier && c.modifier !== 'none').length;
          match = unitCount > 0;
        }
      }
      if (match) flipCoinEV(i, node, { unitCount, forgeGrowthTriggers: coinForgeTriggers, stepGrowthTriggered });
    }
  }

  const visited = new Set([0]);
  const parent = new Map([[0, -1]]);
  const nodeRings = new Map([[0, 0]]);
  let frontier = [0];
  let ring = 0;
  let maxRing = 0;
  const seenLoopEdges = new Set();
  const armEndNodes = [];

  while (frontier.length > 0) {
    if (st.activeBoss?.id === 'bottleneck' && ring > 3) break;
    maxRing = ring;
    if (st.activeBoss?.id === 'dampener' && ring > 1) {
      liveMult = Math.max(100, liveMult - ring * 100);
    }

    const nextFrontier = [];
    for (const id of frontier) {
      const node = st.boardNodes[id];
      const pNode = parent.get(id) >= 0 ? st.boardNodes[parent.get(id)] : null;
      nodeRings.set(id, ring);
      scoreTileEV(node, pNode);

      if (isEffectiveDoubleEV(node) && st.activeAnomaly?.id !== 'monolith') {
        liveMult += (st.activeAnomaly?.id === 'heavy_gravity' ? 400 : 200);
      }

      triggerTileCoinsEV(node, ring, { parentNode: pNode });

      if (node.enhancement === 'obsidian') {
        armEndNodes.push(node);
        continue;
      }

      let children = 0;
      const triggerLoopEdgeEV = (fromNode, toId) => {
        const fromId = fromNode.id;
        const edgeKey = fromId < toId ? `${fromId}:${toId}` : `${toId}:${fromId}`;
        if (!seenLoopEdges.has(edgeKey)) {
          seenLoopEdges.add(edgeKey);
          liveMult *= 2;
          triggerEventCoinsEV('LOOP', fromNode, ring);
        }
      };

      for (const nb of node.neighbors) {
        if (nb === parent.get(id)) continue;
        if (visited.has(nb)) {
          triggerLoopEdgeEV(node, nb);
        } else if (node.enhancement === 'rubber') {
          visited.add(nb);
          parent.set(nb, id);
          children++;
          const skipped = st.boardNodes[nb];
          nodeRings.set(nb, ring + 1);
          for (const grandNb of skipped.neighbors) {
            if (grandNb === id) continue;
            if (visited.has(grandNb)) {
              triggerLoopEdgeEV(skipped, grandNb);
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
        if (sim.tileHasPipType(node, 'iron')) liveMult *= 1.35;
        if (node.cells[1].pip === 8) liveMult += 300;
        triggerEventCoinsEV('ARM_END', node, ring);
        if (node.enhancement === 'rubber' && parent.get(id) >= 0) {
          let currNode = node;
          for (let step = 1; step <= 2; step++) {
            const prevId = parent.get(currNode.id);
            if (prevId === undefined || prevId < 0) break;
            const prev = st.boardNodes[prevId];
            const prevParent = parent.get(prev.id) >= 0 ? st.boardNodes[parent.get(prev.id)] : null;
            scoreTileEV(prev, prevParent);
            triggerTileCoinsEV(prev, nodeRings.get(prev.id), { parentNode: prevParent });
            currNode = prev;
          }
        }
      }
    }
    frontier = nextFrontier;
    ring++;
  }

  const base0 = st.boardNodes[0];
  if (maxRing > 0) liveMult += maxRing * 100;

  const fivesSum = sim.getExposedArmEndSum();
  const allFivesHit = fivesSum > 0 && fivesSum % 5 === 0;
  if (allFivesHit) {
    liveMult += 500;
    triggerEventCoinsEV('ALL_FIVES', base0, maxRing);
  }

  triggerEventCoinsEV('WAVE_END', base0, maxRing, { armEndCount: armEndNodes.length, maxRing });
  if (st.turn === (st.maxTurns || 3)) {
    triggerEventCoinsEV('TURN_3', base0, maxRing);
  }

  // End-of-wave In-Hand Center Bar EV
  if (Array.isArray(st.hand) && st.hand.length > 0) {
    for (const tile of st.hand) {
      const bar = tile.centerBar || 'none';
      if (bar === 'gold_bar') expMoney += 1;
      else if (bar === 'chocolate_bar') liveMult *= 1.30;
      else if (bar === 'rebar') livePips *= 1.10;
    }
  }

  const expectedScore = (livePips * liveMult) / 100;
  return {
    expectedScore,
    livePips,
    liveMult,
    expMoney,
    maxRing,
    loopsCount: seenLoopEdges.size,
    allFivesHit,
    fivesSum,
    armEndCount: armEndNodes.length,
    unicornPaints,
    forgeLoops,
    visitedCount: visited.size
  };
}

// Parity test: verifies executeWaveSync matches js/scoring.js fireWave() bit-for-bit across diverse seeded boards!
async function verifyScoringParity(createHeadlessEngine, trials = 40) {
  const mismatches = [];
  for (let t = 0; t < trials; t++) {
    const seed = 10000 + t * 97;
    const engSync = createHeadlessEngine({ seed, loadLiveScoring: false });
    const engLive = createHeadlessEngine({ seed, loadLiveScoring: true, instantTimers: true });
    await engSync.ready;
    await engLive.ready;

    engSync.sim.startNewRun();
    engLive.sim.startNewRun();

    const setupOne = (eng) => {
      const st = eng.sim.state;
      const pool = eng.sim.COIN_POOL;
      const mods = ['none', 'weighted', 'weighted_tails', 'double_headed', 'double_tailed', 'magnetic', 'polarized', 'cracked'];
      for (let i = 0; i < 5; i++) {
        const tpl = pool[(t * 5 + i) % pool.length];
        const mod = mods[(t + i * 3) % mods.length];
        st.coins.push(eng.sim.cloneCoin(tpl, mod));
      }
      const enhs = ['none', 'obsidian', 'crystal', 'rubber', 'charged', 'phantom'];
      const pips = ['none', 'gilded', 'rainbow', 'iron', 'vampire', 'clover', 'math'];
      const bars = ['none', 'gold_bar', 'crowbar', 'progress_bar', 'chocolate_bar', 'rebar'];
      for (let i = 0; i < st.hand.length; i++) {
        st.hand[i].enhancement = enhs[(t + i) % enhs.length];
        st.hand[i].pipType = pips[(t + i * 2) % pips.length];
        st.hand[i].centerBar = bars[(t + i * 3) % bars.length];
      }
      for (let step = 0; step < 5; step++) {
        let placed = false;
        for (const tile of [...st.hand]) {
          for (let sIdx = 0; sIdx < st.openSockets.length; sIdx++) {
            const legal = eng.sim.getLegalPlacements(tile, st.openSockets[sIdx]);
            if (legal.length > 0) {
              eng.commitPlacement(tile.uid, sIdx, (t + step) % legal.length);
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
        if (!placed) break;
      }
      eng.setSeed(seed + 777);
    };

    setupOne(engSync);
    setupOne(engLive);

    engSync.executeWaveSync(null);
    await engLive.sim.fireWave();

    const s1 = engSync.sim.state;
    const s2 = engLive.sim.state;
    if (s1.roundScore !== s2.roundScore || s1.livePips !== s2.livePips || s1.liveMult !== s2.liveMult || s1.money !== s2.money) {
      mismatches.push({
        trial: t,
        sync: { score: s1.roundScore, pips: s1.livePips, mult: s1.liveMult, money: s1.money },
        live: { score: s2.roundScore, pips: s2.livePips, mult: s2.liveMult, money: s2.money }
      });
    }
  }
  return { trials, passed: mismatches.length === 0, mismatches };
}

module.exports = { evaluateExpectedWave, verifyScoringParity };
