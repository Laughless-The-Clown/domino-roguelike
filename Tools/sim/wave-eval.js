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

  const coinExpHeads = st.coins.map(c => {
    if (st.activeBoss?.id === 'counterfeit') return 0;
    if (c.modifier === 'cracked') return 1;
    let chance = c.headsChance;
    if (c.modifier !== 'double_headed' && c.modifier !== 'double_tailed') {
      if (st.activeAnomaly?.id === 'tails_tide') chance = 0.25;
      else if (st.activeAnomaly?.id === 'heads_rush') chance = 0.75;
    }
    return chance;
  });
  const lastProbH = st.coins.map(() => null);
  const coinStored = st.coins.map(c =>
    (typeof c.storedMult === 'number' && c.storedMult > 0) ? c.storedMult : (c.triggerDef?.baseStoredMult || 0)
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

    if (node?.pipType === 'clover' && !(pH === 1 && pT === 1)) {
      pH = pH + 0.5 * (1 - pH);
      pT = pT + 0.5 * (1 - pT);
    }

    applySideEV(coin.heads, coin, coinIdx, node, pH, opts);
    applySideEV(coin.tails, coin, coinIdx, node, pT, opts);

    if (pT > 0 && !opts.fromTailsUpChain && coin.id !== 'tails_up_mark') {
      for (let j = 0; j < st.coins.length; j++) {
        const other = st.coins[j];
        if (j === coinIdx || other.triggerDef?.type !== 'OTHER_COIN_TAILS') continue;
        if (isCoinDisabledForState(st, other)) continue;
        const prevPips = livePips, prevMult = liveMult, prevMoney = expMoney;
        flipCoinEV(j, node, { fromTailsUpChain: true });
        livePips = prevPips + (livePips - prevPips) * pT;
        liveMult = prevMult + (liveMult - prevMult) * pT;
        expMoney = prevMoney + (expMoney - prevMoney) * pT;
      }
    }
  }

  function scoreTileEV(node, parentNode = null) {
    const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    livePips += p;
    if (node.pipType === 'gilded' || node.enhancement === 'gold_inlaid') {
      expMoney += 2;
    } else if (node.pipType === 'rainbow') {
      const connectedRainbow = node.neighbors.some(nbId => st.boardNodes[nbId]?.pipType === 'rainbow');
      if (connectedRainbow) {
        waveRainbowChain++;
        liveMult += 300 * waveRainbowChain;
      } else {
        liveMult += 100;
      }
    } else if (node.pipType === 'vampire' && parentNode) {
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
        flipCoinEV(ci, node);
        dP += (livePips - basePips) * w;
        dM += (liveMult - baseMult) * w;
        dMoney += (expMoney - baseMoney) * w;
      }
      livePips = basePips + dP;
      liveMult = baseMult + dM;
      expMoney = baseMoney + dMoney;
    }
  }

  function triggerTileCoinsEV(node, ring) {
    const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    for (let i = 0; i < st.coins.length; i++) {
      const coin = st.coins[i];
      if (isCoinDisabledForState(st, coin)) continue;
      const trig = coin.triggerDef || {};
      let match = false;
      if (trig.type === 'PIP_MATCH' && Array.isArray(trig.pips)) {
        match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
      } else if (trig.type === 'PIP_OR_PIP_TYPE') {
        const pipHit = Array.isArray(trig.pips) && (trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB));
        const typeHit = !!trig.pipType && node.pipType === trig.pipType;
        match = pipHit || typeHit;
      } else if (trig.type === 'PIP_PARITY' && Array.isArray(trig.pips)) {
        match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
      } else if (trig.type === 'RING_MIN') {
        match = ring >= (trig.minRing || 3);
      } else if (trig.type === 'RING_RANGE') {
        match = ring >= (trig.minRing || 1) && ring <= (trig.maxRing || 2);
      } else if (trig.type === 'DOUBLE') {
        match = !!node.isDouble;
      } else if (trig.type === 'BENT_TILE') {
        match = !!node.isBent;
      } else if (trig.type === 'ENHANCED_TILE') {
        match = (!!node.enhancement && node.enhancement !== 'none') || (!!node.pipType && node.pipType !== 'none');
      } else if (trig.type === 'TILE_PIP_SUM_MIN') {
        match = pipSum >= (trig.minSum || 10);
      }
      if (match) flipCoinEV(i, node);
    }
  }

  function triggerEventCoinsEV(evt, node, ring, evCtx = {}) {
    for (let i = 0; i < st.coins.length; i++) {
      const coin = st.coins[i];
      if (isCoinDisabledForState(st, coin)) continue;
      const trig = coin.triggerDef || {};
      let match = false;
      let unitCount = 1;
      let coinForgeTriggers = 0;

      if (evt === 'ARM_END' && trig.type === 'ARM_END') match = true;
      else if (evt === 'ALL_FIVES' && trig.type === 'ALL_FIVES') match = true;
      else if (evt === 'LONGEST_ARM_END' && trig.type === 'LONGEST_ARM_END') match = true;
      else if ((evt === 'LOOP' || evt === 'TURN_3') && trig.type === 'TURN_3_OR_LOOP') match = true;
      else if ((evt === 'LOOP' || evt === 'TURN_3') && (trig.type === 'SCALING_LOOP_OR_TURN_3' || trig.type === 'SCALING_LOOP' || trig.type === 'SCALING_ALL_FIVES_OR_LOOP')) {
        if (evt === 'LOOP') {
          coinForgeTriggers = 1;
          forgeLoops++;
          coinStored[i] += (trig.permanentAddMultPerTrigger || 200);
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
        } else if (trig.type === 'ON_WAVE_FIRE') {
          match = true;
        } else if (trig.type === 'ON_WAVE_FIRE_PER_MODIFIED_COIN') {
          unitCount = st.coins.filter(c => c.modifier && c.modifier !== 'none').length;
          match = unitCount > 0;
        }
      }
      if (match) flipCoinEV(i, node, { unitCount, forgeGrowthTriggers: coinForgeTriggers });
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
      liveMult = Math.max(100, liveMult - 100);
    }

    const nextFrontier = [];
    for (const id of frontier) {
      const node = st.boardNodes[id];
      const pNode = parent.get(id) >= 0 ? st.boardNodes[parent.get(id)] : null;
      nodeRings.set(id, ring);
      scoreTileEV(node, pNode);

      if (node.isDouble && st.activeBoss?.id !== 'monolith') {
        liveMult += (st.activeAnomaly?.id === 'heavy_gravity' ? 400 : 200);
      }

      triggerTileCoinsEV(node, ring);

      if (node.enhancement === 'obsidian') {
        armEndNodes.push(node);
        continue;
      }

      let children = 0;
      for (const nb of node.neighbors) {
        if (nb === parent.get(id)) continue;
        if (visited.has(nb)) {
          const edgeKey = id < nb ? `${id}:${nb}` : `${nb}:${id}`;
          if (!seenLoopEdges.has(edgeKey)) {
            seenLoopEdges.add(edgeKey);
            liveMult *= 2;
            triggerEventCoinsEV('LOOP', node, ring);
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
        if (node.pipType === 'iron') liveMult *= 1.35;
        if (node.cells[1].pip === 8) liveMult += 300;
        triggerEventCoinsEV('ARM_END', node, ring);
        if (node.enhancement === 'bounce' && parent.get(id) >= 0) {
          const prev = st.boardNodes[parent.get(id)];
          const prevParent = parent.get(prev.id) >= 0 ? st.boardNodes[parent.get(prev.id)] : null;
          scoreTileEV(prev, prevParent);
          triggerTileCoinsEV(prev, nodeRings.get(prev.id));
        }
      }
    }
    frontier = nextFrontier;
    ring++;
  }

  const base0 = st.boardNodes[0];
  if (armEndNodes.length > 0) {
    const longestEnd = armEndNodes.reduce((a, b) => (nodeRings.get(b.id) > nodeRings.get(a.id) ? b : a), armEndNodes[0]);
    triggerEventCoinsEV('LONGEST_ARM_END', longestEnd, nodeRings.get(longestEnd.id));
  }
  if (maxRing > 0) liveMult += maxRing * 100;

  const fivesSum = sim.getExposedArmEndSum();
  const allFivesHit = fivesSum > 0 && fivesSum % 5 === 0;
  if (allFivesHit) {
    liveMult += 500;
    triggerEventCoinsEV('ALL_FIVES', base0, maxRing);
  }

  triggerEventCoinsEV('WAVE_END', base0, maxRing, { armEndCount: armEndNodes.length });
  if (st.turn === (st.maxTurns || 3)) {
    triggerEventCoinsEV('TURN_3', base0, maxRing);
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
      const enhs = ['none', 'obsidian', 'crystal', 'bounce', 'charged', 'phantom'];
      const pips = ['none', 'gilded', 'rainbow', 'iron', 'vampire', 'clover', 'math'];
      for (let i = 0; i < st.hand.length; i++) {
        st.hand[i].enhancement = enhs[(t + i) % enhs.length];
        st.hand[i].pipType = pips[(t + i * 2) % pips.length];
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
