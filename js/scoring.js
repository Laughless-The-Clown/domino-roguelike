// === RING-BY-RING BFS SCORING WAVE & 24-COIN DATA-DRIVEN ENGINE ===

async function fireWave() {
  if (animState.running) return;
  animState.running = true;
  animState.scoreBanked = false;
  animState.equationWave = state.turn;
  document.body.classList.add('wave-active');
  hideCoinTooltip();
  state.discardMode = false;
  state.selectedDiscardUids = [];
  state.livePips = 0;
  state.liveMult = state.activeAnomaly?.id === 'short_fuse' ? 175 : 100;
  state.waveRainbowChain = 0;
  animState.comboCount = 0;
  animState.comboHeat = 0;
  animState.prevPips = 0;
  animState.prevMult = state.liveMult;
  // Turn previous wave's collage shapes into solid black silhouettes behind the new wave!
  for (const s of animState.collage) {
    s.silhouetted = true;
  }
  animState.turnCollageMinScore = Infinity;
  animState.turnCollageMaxScore = 0;
  const delay = () => new Promise(r => setTimeout(r, 350 / state.speed));

  const visited = new Set([0]);
  const parent = new Map([[0, -1]]);
  let frontier = [0];
  let ring = 0;
  let maxRing = 0;
  const seenLoopEdges = new Set();
  const coinsUsedThisTurn = new Set();
  const armEndNodes = [];

  addLog(`--- Wave ${state.turn} Go! ---`);

  while (frontier.length > 0) {
    if (state.activeBoss?.id === 'bottleneck' && ring > 3) {
      addLog('The Bottleneck stops the wave after Step 3!');
      break;
    }
    animState.activeRing = ring;
    maxRing = ring;
    animState.beatPulse = 1.0;
    AudioFX.ring(ring);
    const baseNode = state.boardNodes[0];
    if (baseNode) {
      const pal = THEME_PALETTES[getActiveThemeKey()];
      spawnTargetRipple(
        (baseNode.cells[0].x + baseNode.cells[1].x) / 2,
        (baseNode.cells[0].y + baseNode.cells[1].y) / 2,
        ring % 2 === 0 ? pal.ring1 : pal.star,
        110 + ring * 85,
        2
      );
    }

    if (state.activeBoss?.id === 'dampener' && ring > 1) {
      state.liveMult = Math.max(100, state.liveMult - 100);
    }

    const nextFrontier = [];
    for (const id of frontier) {
      const node = state.boardNodes[id];
      const pNode = parent.get(id) >= 0 ? state.boardNodes[parent.get(id)] : null;
      node.ring = ring;
      await scoreTile(node, coinsUsedThisTurn, pNode);

      if (node.isDouble && state.activeBoss?.id !== 'monolith') {
        const dblAdd = state.activeAnomaly?.id === 'heavy_gravity' ? 400 : 200;
        state.liveMult += dblAdd;
        animState.comboCount++;
        node.hitAnim = 1.0;
        const dcx = (node.cells[0].x + node.cells[1].x) / 2;
        const dcy = (node.cells[0].y + node.cells[1].y) / 2;
        spawnEffectStamp('double_cross', dcx, dcy, { color: '#ffd400', life: 32 });
        spawnBeamToElement(node, '#eq-mult', '#ffd400', 'comet');
        spawnPopup(node, `+${dblAdd / 100} MULTI!`, '#ffd400');
        spawnVectorBurst(dcx, dcy, '#ffd400', 12, false);
        spawnCollageShape('nested_star', node, { score: Math.max(24, state.livePips * (dblAdd / 100)) });
        triggerShake(6);
        updateScoreUI();
      }

      await triggerCoinsForTile(node, ring, coinsUsedThisTurn);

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
            const loopNum = seenLoopEdges.size;
            state.liveMult = Math.floor((state.liveMult * 200) / 100);
            animState.loopFlash = 42;
            animState.comboCount += 3;
            AudioFX.loop();
            const lcx = (node.cells[0].x + node.cells[1].x) / 2;
            const lcy = (node.cells[0].y + node.cells[1].y) / 2;
            spawnEffectStamp('loop_riot', lcx, lcy, { color: '#ff2ea6', life: 44 });
            spawnBeamToElement(node, '#eq-mult', '#ff2ea6', 'lightning');
            spawnTargetRipple(lcx, lcy, '#ff2ea6', 310, 4);
            spawnVectorBurst(lcx, lcy, '#ff2ea6', 32, true);
            const loopGain = Math.max(120, Math.floor((state.livePips * state.liveMult) / 200));
            spawnCollageShape('bullseye', node, { score: loopGain });
            spawnCollageShape('nested_star', node, { score: loopGain * 0.9 });
            triggerShake(18);
            spawnPopup(node, loopNum > 1 ? `LOOP #${loopNum} ×2!` : 'LOOP ×2!', '#ff2ea6');
            showBanner(
              loopNum > 1 ? `★ CLOSED LOOP #${loopNum} ×2 MULTI! ★` : '★ CLOSED LOOP ×2 MULTI! ★',
              'linear-gradient(90deg, #ff2ea6 0%, #c6ff00 100%)',
              '#080b12'
            );
            addLog(loopNum > 1 ? `Closed Loop #${loopNum} triggered! ×2 Multi` : 'Closed Loop triggered! ×2 Multi');
            updateScoreUI();
            await triggerCoinsForEvent('LOOP', node, ring, coinsUsedThisTurn);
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
        // Iron Pips Arm-End Bonus (x1.35 Mult!)
        if (node.pipType === 'iron') {
          state.liveMult = Math.floor((state.liveMult * 135) / 100);
          const icx = (node.cells[0].x + node.cells[1].x) / 2;
          const icy = (node.cells[0].y + node.cells[1].y) / 2;
          spawnEffectStamp('heavy_anvil', icx, icy, { color: '#94a3b8', life: 32 });
          spawnBeamToElement(node, '#eq-mult', '#cbd5e1', 'comet');
          spawnCollageShape('nested_star', node, { score: Math.max(55, Math.floor((state.livePips * state.liveMult) / 350)) });
          triggerShake(8);
          spawnPopup(node, '■ IRON ×1.35!', '#cbd5e1');
          updateScoreUI();
        }
        if (node.cells[1].pip === 8) {
          state.liveMult += 300;
          const hcx = (node.cells[0].x + node.cells[1].x) / 2;
          const hcy = (node.cells[0].y + node.cells[1].y) / 2;
          spawnEffectStamp('heavy_anvil', hcx, hcy, { color: '#ff245b', life: 34 });
          spawnBeamToElement(node, '#eq-mult', '#ffd400', 'comet');
          spawnCollageShape('nested_star', node, { score: Math.max(45, state.livePips * 3) });
          triggerShake(10);
          spawnPopup(node, 'HEAVY 8 +3M', '#ffd400');
        }
        await triggerCoinsForEvent('ARM_END', node, ring, coinsUsedThisTurn);
        if (node.enhancement === 'bounce' && parent.get(id) >= 0) {
          const prev = state.boardNodes[parent.get(id)];
          const prevParent = parent.get(prev.id) >= 0 ? state.boardNodes[parent.get(prev.id)] : null;
          const scx = (node.cells[0].x + node.cells[1].x) / 2;
          const scy = (node.cells[0].y + node.cells[1].y) / 2;
          const pcx = (prev.cells[0].x + prev.cells[1].x) / 2;
          const pcy = (prev.cells[0].y + prev.cells[1].y) / 2;
          spawnEffectStamp('bounce_arc', scx, scy, { tx: pcx, ty: pcy, color: '#00e699', life: 30 });
          await scoreTile(prev, coinsUsedThisTurn, prevParent);
          spawnPopup(prev, 'BOUNCE!', '#00e699');
          await triggerCoinsForTile(prev, prev.ring, coinsUsedThisTurn);
        }
      }
    }

    renderAll();
    await delay();
    frontier = nextFrontier;
    ring++;
  }

  const base0 = state.boardNodes[0];

  // Echo Sovereign: Longest Arm End (once per turn)
  if (armEndNodes.length > 0) {
    const longestEnd = armEndNodes.reduce((a, b) => (b.ring > a.ring ? b : a), armEndNodes[0]);
    await triggerCoinsForEvent('LONGEST_ARM_END', longestEnd, longestEnd.ring, coinsUsedThisTurn);
  }

  // Ring Depth Bonus
  if (maxRing > 0) {
    state.liveMult += maxRing * 100;
    addLog(`Step Depth (${maxRing}): +${maxRing} Multi`);
  }

  // All-Fives Terminal Bonus
  const fivesSum = getExposedArmEndSum();
  if (fivesSum > 0 && fivesSum % 5 === 0) {
    state.liveMult += 500;
    animState.comboCount += 2;
    triggerShake(11);
    if (base0) {
      spawnEffectStamp('all_fives_star', (base0.cells[0].x + base0.cells[1].x) / 2, (base0.cells[0].y + base0.cells[1].y) / 2, { color: '#b8ff1a', life: 40 });
      spawnBeamToElement(base0, '#eq-mult', '#b8ff1a', 'comet');
      spawnCollageShape('nested_star', base0, { score: Math.max(110, state.livePips * 5) });
    }
    showBanner(`★ ALL-FIVES (${fivesSum}) +5 MULTI! ★`, 'linear-gradient(90deg, #b8ff1a, #00e5ff)', '#080b12');
    addLog(`All-Fives Terminal (${fivesSum}): +5 Multi`);
    updateScoreUI();
    await triggerCoinsForEvent('ALL_FIVES', base0, maxRing, coinsUsedThisTurn);
  }

  // End-of-wave Coin Triggers (Tinker's Washer, Scrappy Slug, Sprawler's Compass, Ledger Token, Minter's Stamp)
  await triggerCoinsForEvent('WAVE_END', base0, maxRing, coinsUsedThisTurn, {
    armEndCount: armEndNodes.length
  });

  if (state.turn === (state.maxTurns || 3)) {
    await triggerCoinsForEvent('TURN_3', base0, maxRing, coinsUsedThisTurn);
  }

  const turnScore = Math.floor((state.livePips * state.liveMult) / 100);
  state.roundScore += turnScore;
  animState.scoreBanked = true;
  const crushed = state.roundScore >= state.targetScore;
  AudioFX.scoreSlam();
  triggerShake(crushed ? 16 : (turnScore >= state.targetScore * 0.5 ? 11 : 6));
  if (crushed) spawnVictoryConfetti();
  showBanner(
    crushed
      ? `★ NODE CLEARED! +${turnScore.toLocaleString()} ★`
      : `WAVE ${state.turn} SCORE: +${turnScore.toLocaleString()}!`,
    crushed
      ? 'linear-gradient(90deg, #ffd400, #b8ff1a, #00e5ff)'
      : 'linear-gradient(90deg, #00d0ff, #b8ff1a)',
    '#080b12'
  );
  addLog(`Wave ${state.turn} Score: ${state.livePips} × ${(state.liveMult / 100).toFixed(2)} = ${turnScore.toLocaleString()}`);
  animState.activeRing = -1;
  renderAll();
  await new Promise(r => setTimeout(r, (crushed ? 650 : 520) / state.speed));
  animState.running = false;
  document.body.classList.remove('wave-active');

  if (state.roundScore >= state.targetScore) {
    handleEndOfRoundShatters();
    resolveNodeVictory();
  } else if (state.turn >= (state.maxTurns || 3)) {
    handleEndOfRoundShatters();
    openGameOver();
  } else {
    state.turn++;
    if (state.activeBoss?.id === 'tarnish') {
      state.tarnishedCoinId = pickTarnishedCoinId(state.tarnishedCoinId);
    }
    state.placementsLeft = state.maxPlacements;
    state.placementsThisTurn = 0;
    drawToHand(getEffectiveHandSize());
    autoSelectPlayable();
    renderAll();
    if (typeof RunSave !== 'undefined') RunSave.save('board');
  }
}

async function scoreTile(node, usedSet, parentNode = null) {
  const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
  state.livePips += p;
  node.hitAnim = 1.0;
  animState.comboCount++;
  const cx = (node.cells[0].x + node.cells[1].x) / 2;
  const cy = (node.cells[0].y + node.cells[1].y) / 2;
  AudioFX.comboHit(animState.comboCount);
  spawnPopup(node, `+${p}`, '#00d0ff');
  spawnBeamToElement(node, '#eq-pips', '#00d0ff', 'comet');
  spawnVectorBurst(cx, cy, '#00d0ff', 6, false);

  const tileScoreImpact = Math.max(4, Math.floor((p * state.liveMult) / 100));
  spawnCollageShape('bullseye', node, { score: tileScoreImpact });

  // === PIP TYPE BONUSES (STACKS WITH TILE ENHANCEMENTS!) ===
  if (node.pipType === 'gilded' || node.enhancement === 'gold_inlaid') {
    state.money += 2;
    spawnBeamToElement(node, '#lbl-money', '#ffd400', 'comet');
    spawnCollageShape('nested_star', node, { score: 36 });
    spawnPopup(node, '+$2', '#ffd400');
  } else if (node.pipType === 'rainbow') {
    const connectedRainbow = node.neighbors.some(nbId => state.boardNodes[nbId]?.pipType === 'rainbow');
    if (connectedRainbow) {
      state.waveRainbowChain = (state.waveRainbowChain || 0) + 1;
      const bonus = 300 * state.waveRainbowChain;
      state.liveMult += bonus;
      triggerShake(7);
      spawnBeamToElement(node, '#eq-mult', '#ff2ea6', 'comet');
      spawnVectorBurst(cx, cy, '#ff2ea6', 14, true);
      spawnCollageShape('nested_star', node, { score: Math.max(45, state.livePips * (bonus / 100)) });
      spawnPopup(node, `🌈 +${bonus / 100}M!`, '#ff2ea6');
    } else {
      state.liveMult += 100;
      spawnBeamToElement(node, '#eq-mult', '#c6ff00', 'comet');
      spawnPopup(node, '🌈 +1M', '#c6ff00');
    }
  } else if (node.pipType === 'vampire' && parentNode) {
    const vp = (parentNode.pipA > 0 ? parentNode.pipA : 0) + (parentNode.pipB > 0 ? parentNode.pipB : 0);
    if (vp > 0) {
      state.livePips += vp;
      spawnBeamToElement(node, '#eq-pips', '#ff245b', 'comet');
      spawnVectorBurst(cx, cy, '#ff245b', 10, false);
      spawnCollageShape('bullseye', node, { score: Math.max(20, Math.floor((vp * state.liveMult) / 100)) });
      spawnPopup(node, `🩸 +${vp}P`, '#ff245b');
    }
  }

  // === TILE ENHANCEMENT BONUSES ===
  if (node.enhancement === 'obsidian') {
    state.livePips += 40;
    state.liveMult += 400;
    triggerShake(11);
    spawnEffectStamp('obsidian_crack', cx, cy, { color: '#ffffff', life: 36 });
    spawnCollageShape('bullseye', node, { score: Math.max(100, Math.floor((40 * state.liveMult) / 100)), c1: '#06080d', c2: '#ffffff' });
    spawnBeamToElement(node, '#eq-pips', '#ffffff', 'comet');
    spawnBeamToElement(node, '#eq-mult', '#ff245b', 'comet');
    spawnPopup(node, '+40P +4M', '#ffffff');
    spawnVectorBurst(cx, cy, '#ffffff', 16, true);
  } else if (node.enhancement === 'crystal') {
    state.liveMult = Math.floor((state.liveMult * 150) / 100);
    triggerShake(8);
    spawnEffectStamp('crystal_prism', cx, cy, { color: '#00e5ff', life: 34 });
    spawnCollageShape('nested_star', node, { score: Math.max(80, Math.floor((state.livePips * state.liveMult) / 300)) });
    spawnBeamToElement(node, '#eq-mult', '#00e5ff', 'lightning');
    spawnPopup(node, '×1.5 MULTI!', '#00e5ff');
    spawnVectorBurst(cx, cy, '#00e5ff', 14, true);
  } else if (node.enhancement === 'charged' && state.coins.length > 0) {
    const randIdx = Math.floor(Math.random() * state.coins.length);
    spawnCollageShape('nested_star', node, { score: 50 });
    spawnPopup(node, '⚡ CHARGED!', '#ff9f1c');
    await flipCoin(randIdx, node, usedSet);
  }
  updateScoreUI();
}

// === DATA-DRIVEN COIN TRIGGER MATCHERS (ALL 24 COINS) ===
function isCoinDisabled(coin) {
  return !!coin && (state.activeBoss?.id === 'tarnish' || state.activeAnomaly?.id === 'dead_slot')
    && state.tarnishedCoinId === coin.instanceId;
}

async function triggerCoinsForTile(node, ring, usedSet) {
  const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
  for (let i = 0; i < state.coins.length; i++) {
    const coin = state.coins[i];
    if (isCoinDisabled(coin)) continue;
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

    if (match) await flipCoin(i, node, usedSet);
  }
}

async function triggerCoinsForEvent(evt, node, ring, usedSet, ctx = {}) {
  for (let i = 0; i < state.coins.length; i++) {
    const coin = state.coins[i];
    if (isCoinDisabled(coin)) continue;
    const trig = coin.triggerDef || {};
    let match = false;
    let unitCount = 1;
    let coinForgeTriggers = 0;

    if (evt === 'ARM_END' && trig.type === 'ARM_END') match = true;
    else if (evt === 'ALL_FIVES' && trig.type === 'ALL_FIVES') match = true;
    else if (evt === 'LONGEST_ARM_END' && trig.type === 'LONGEST_ARM_END') match = true;
    else if ((evt === 'LOOP' || evt === 'TURN_3') && trig.type === 'TURN_3_OR_LOOP') match = true;
    else if ((evt === 'LOOP' || evt === 'TURN_3') && (trig.type === 'SCALING_LOOP_OR_TURN_3' || trig.type === 'SCALING_LOOP' || trig.type === 'SCALING_ALL_FIVES_OR_LOOP')) {
      if (typeof coin.storedMult !== 'number' || coin.storedMult === 0) {
        coin.storedMult = trig.baseStoredMult || 200;
      }
      if (evt === 'LOOP') {
        coinForgeTriggers = 1;
        coin.storedMult += (trig.permanentAddMultPerTrigger || 200);
      }
      match = true;
    } else if (evt === 'WAVE_END') {
      if (trig.type === 'FULL_HAND_PLAYED') {
        match = (state.placementsThisTurn || 0) >= (trig.minPlacements || 5);
      } else if (trig.type === 'ON_WAVE_FIRE_PER_UNUSED_DISCARD') {
        unitCount = state.discardsLeft || 0;
        match = unitCount > 0;
      } else if (trig.type === 'MIN_ARM_ENDS') {
        match = (ctx.armEndCount || 0) >= (trig.minArmEnds || 4);
      } else if (trig.type === 'ON_WAVE_FIRE') {
        match = true;
      } else if (trig.type === 'ON_WAVE_FIRE_PER_MODIFIED_COIN') {
        unitCount = state.coins.filter(c => c.modifier && c.modifier !== 'none').length;
        match = unitCount > 0;
      }
    }

    if (match) {
      await flipCoin(i, node, usedSet, { unitCount, forgeGrowthTriggers: coinForgeTriggers });
    }
  }
}

function applyCoinSideEffect(effect, coin, node, opts = {}) {
  if (!effect) return;
  const units = opts.unitCount || 1;
  if (effect.addPips) state.livePips += effect.addPips;
  if (effect.addMult) state.liveMult += effect.addMult;
  if (effect.addMoney) state.money += effect.addMoney;
  if (effect.xMult) state.liveMult = Math.floor((state.liveMult * effect.xMult) / 100);

  if (effect.addPipsPerUnit) state.livePips += effect.addPipsPerUnit * units;
  if (effect.addMultPerUnit) state.liveMult += effect.addMultPerUnit * units;
  if (effect.xMultPerUnit) {
    for (let u = 0; u < units; u++) {
      state.liveMult = Math.floor((state.liveMult * effect.xMultPerUnit) / 100);
    }
  }

  if (effect.addMultPerFiveBanked) {
    const fives = Math.floor(state.money / 5);
    state.liveMult += fives * effect.addMultPerFiveBanked;
  }

  if (effect.rescoreTile && node) {
    const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    state.livePips += p;
  }

  if (effect.retriggerTarget === 'TERMINAL' && node) {
    const p = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    state.livePips += p * (effect.count || 2);
    spawnPopup(node, `LAST TILE +${p * (effect.count || 2)}`, '#06d6a0');
  } else if (effect.retriggerTarget === 'BASE') {
    const base = state.boardNodes[0];
    if (base) {
      const p = (base.pipA > 0 ? base.pipA : 0) + (base.pipB > 0 ? base.pipB : 0);
      state.livePips += p * (effect.count || 2);
      spawnPopup(base, `START TILE +${p * (effect.count || 2)}`, '#00d0ff');
    }
  }

  if (effect.doubleGrowthThisTurn && (opts.forgeGrowthTriggers || 0) > 0) {
    const extra = opts.forgeGrowthTriggers * (coin.triggerDef?.permanentAddMultPerTrigger || 200);
    coin.storedMult = (coin.storedMult || 0) + extra;
  }
  if (effect.applyStoredMult && (coin.storedMult || 0) > 0) {
    state.liveMult += coin.storedMult;
  }

  // Unicorn's Magic Penny: Temporarily paint triggering tile (or random adjacent non-Rainbow tile) Rainbow for this node only
  if (effect.paintPipType && node) {
    const targetType = effect.paintPipType;
    let paintedNode = null;
    let spread = false;
    if (effect.spreadAdjacent) {
      if (node.pipType !== targetType && (effect.overwritePipType || !node.pipType || node.pipType === 'none')) {
        paintedNode = node;
      } else {
        const candidates = (node.neighbors || [])
          .map(nbId => state.boardNodes[nbId])
          .filter(nb => nb && nb.pipType !== targetType && (effect.overwritePipType || !nb.pipType || nb.pipType === 'none'));
        if (candidates.length > 0) {
          paintedNode = candidates[Math.floor(Math.random() * candidates.length)];
          spread = true;
        }
      }
    } else if (!node.pipType || node.pipType === 'none') {
      paintedNode = node;
    }

    if (paintedNode) {
      paintedNode.pipType = targetType;
      const cx = (paintedNode.cells[0].x + paintedNode.cells[1].x) / 2;
      const cy = (paintedNode.cells[0].y + paintedNode.cells[1].y) / 2;
      spawnVectorBurst(cx, cy, '#ff2ea6', 16, true);
      spawnPopup(paintedNode, spread ? '🦄 RAINBOW SPREAD!' : '🦄 RAINBOW PIPS!', '#ff2ea6');
      addLog(
        spread
          ? `${coin.name} spread Rainbow pips to ${paintedNode.pipA}-${paintedNode.pipB} for this node!`
          : `${coin.name} painted ${paintedNode.pipA}-${paintedNode.pipB}'s pips Rainbow for this node!`
      );
    } else {
      state.livePips += 15;
      spawnPopup(node, '🦄 +15 PIPS', '#00e5ff');
    }
  }
}

async function flipCoin(coinIdx, node, usedSet, opts = {}) {
  const coin = state.coins[coinIdx];
  if (!coin) return;
  usedSet.add(coin.instanceId);
  const forceTails = state.activeBoss?.id === 'counterfeit';

  let triggerH = false, triggerT = false;
  if (coin.modifier === 'cracked') {
    triggerH = true; triggerT = true;
    coin.lastFace = 'B';
  } else if (coin.modifier === 'magnetic' && coinIdx > 0 && state.coins[coinIdx - 1].lastFace) {
    const leftFace = state.coins[coinIdx - 1].lastFace;
    triggerH = leftFace === 'H' || leftFace === 'B';
    triggerT = leftFace === 'T';
    coin.lastFace = triggerH ? 'H' : 'T';
  } else if (coin.modifier === 'polarized' && coinIdx > 0 && state.coins[coinIdx - 1].lastFace) {
    const leftFace = state.coins[coinIdx - 1].lastFace;
    // Invert the face of the coin immediately to its left
    triggerH = leftFace === 'T';
    triggerT = leftFace === 'H' || leftFace === 'B';
    coin.lastFace = triggerH ? 'H' : 'T';
  } else {
    let chance = coin.headsChance;
    // Global Node Anomaly odds (Tails Tide = 75% Tails, Heads Rush = 75% Heads) unless 100% locked!
    if (coin.modifier !== 'double_headed' && coin.modifier !== 'double_tailed') {
      if (state.activeAnomaly?.id === 'tails_tide') chance = 0.25;
      else if (state.activeAnomaly?.id === 'heads_rush') chance = 0.75;
    }
    const isHeads = forceTails ? false : (Math.random() < chance);
    triggerH = isHeads; triggerT = !isHeads;
    coin.lastFace = isHeads ? 'H' : 'T';
  }

  // Clover Pips (♣): 50% safe chance to trigger BOTH Heads & Tails!
  if (node?.pipType === 'clover' && !(triggerH && triggerT) && Math.random() < 0.5) {
    triggerH = true;
    triggerT = true;
    coin.lastFace = 'B';
    spawnPopup(node, '♣ LUCKY BOTH!', '#00e699');
  }

  AudioFX.coin(triggerH);

  const preScore = Math.floor((state.livePips * state.liveMult) / 100);
  if (triggerH) applyCoinSideEffect(coin.heads, coin, node, opts);
  if (triggerT) applyCoinSideEffect(coin.tails, coin, node, opts);
  const coinScoreDelta = Math.max(18, Math.floor((state.livePips * state.liveMult) / 100) - preScore);

  animState.comboCount++;
  animState.beatPulse = Math.max(animState.beatPulse, 0.85);
  triggerShake(triggerH && triggerT ? 10 : 5);
  renderCoins(coin.instanceId);
  if (node) {
    const cx = (node.cells[0].x + node.cells[1].x) / 2;
    const cy = (node.cells[0].y + node.cells[1].y) / 2;
    const beamCol = (triggerH && triggerT) ? '#c6ff00' : triggerH ? '#ff245b' : '#00d0ff';
    spawnVectorBurst(cx, cy, beamCol, 10, false);
    const coinEl = document.querySelector(`#coin-tray .coin-slot[data-coin-idx="${coinIdx}"]`);
    if (coinEl) spawnBeamToElement(node, coinEl, beamCol, 'lightning');

    if (triggerH && triggerT) {
      spawnCollageShape('bullseye', node, { score: coinScoreDelta });
      spawnCollageShape('nested_star', node, { score: coinScoreDelta * 0.85 });
    } else if (triggerH) {
      spawnCollageShape('nested_star', node, { score: coinScoreDelta });
    } else {
      spawnCollageShape('bullseye', node, { score: coinScoreDelta });
    }
  }
  updateScoreUI();
  await new Promise(r => setTimeout(r, 240 / state.speed));

  // Tails-Up Mark (OTHER_COIN_TAILS) — guarded against infinite ping-pong with Double Mint!
  if (triggerT && !opts.fromTailsUpChain && coin.id !== 'tails_up_mark') {
    for (let j = 0; j < state.coins.length; j++) {
      const other = state.coins[j];
      if (j === coinIdx || other.triggerDef?.type !== 'OTHER_COIN_TAILS') continue;
      if (isCoinDisabled(other)) continue;
      await flipCoin(j, node, usedSet, { fromTailsUpChain: true });
    }
  }
}

function handleEndOfRoundShatters() {
  for (const node of state.boardNodes) {
    if (node.enhancement === 'crystal' && Math.random() < 0.25) {
      state.masterBag = state.masterBag.filter(t => t.uid !== node.uid);
      addLog(`Crystal tile (${node.pipA}-${node.pipB}) shattered permanently!`);
    }
  }
  state.coins = state.coins.filter(c => {
    if (c.modifier === 'cracked' && Math.random() < 0.25) {
      addLog(`Cracked Coin (${c.name}) shattered after the node!`);
      return false;
    }
    return true;
  });
}
