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
      state.liveMult = Math.max(100, state.liveMult - ring * 100);
      addLog(`The Dampener drains -${ring} Multi at Step ${ring}!`);
    }

    const nextFrontier = [];
    for (const id of frontier) {
      const node = state.boardNodes[id];
      const pNode = parent.get(id) >= 0 ? state.boardNodes[parent.get(id)] : null;
      node.ring = ring;
      await scoreTile(node, coinsUsedThisTurn, pNode);

      if (isEffectiveDouble(node) && state.activeAnomaly?.id !== 'monolith') {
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

      await triggerCoinsForTile(node, ring, coinsUsedThisTurn, { parentNode: pNode });

      if (node.enhancement === 'obsidian') {
        armEndNodes.push(node);
        continue;
      }

      let children = 0;
      const triggerLoopEdge = async (fromNode, toId) => {
        const fromId = fromNode.id;
        const edgeKey = fromId < toId ? `${fromId}:${toId}` : `${toId}:${fromId}`;
        if (!seenLoopEdges.has(edgeKey)) {
          seenLoopEdges.add(edgeKey);
          const loopNum = seenLoopEdges.size;
          state.liveMult = Math.floor((state.liveMult * 200) / 100);
          animState.loopFlash = 42;
          animState.comboCount += 3;
          AudioFX.loop();
          const lcx = (fromNode.cells[0].x + fromNode.cells[1].x) / 2;
          const lcy = (fromNode.cells[0].y + fromNode.cells[1].y) / 2;
          spawnEffectStamp('loop_riot', lcx, lcy, { color: '#ff2ea6', life: 44 });
          spawnBeamToElement(fromNode, '#eq-mult', '#ff2ea6', 'lightning');
          spawnTargetRipple(lcx, lcy, '#ff2ea6', 310, 4);
          spawnVectorBurst(lcx, lcy, '#ff2ea6', 32, true);
          const loopGain = Math.max(120, Math.floor((state.livePips * state.liveMult) / 200));
          spawnCollageShape('bullseye', fromNode, { score: loopGain });
          spawnCollageShape('nested_star', fromNode, { score: loopGain * 0.9 });
          triggerShake(18);
          spawnPopup(fromNode, loopNum > 1 ? `LOOP #${loopNum} ×2!` : 'LOOP ×2!', '#ff2ea6');
          showBanner(
            loopNum > 1 ? `★ CLOSED LOOP #${loopNum} ×2 MULTI! ★` : '★ CLOSED LOOP ×2 MULTI! ★',
            'linear-gradient(90deg, #ff2ea6 0%, #c6ff00 100%)',
            '#080b12'
          );
          addLog(loopNum > 1 ? `Closed Loop #${loopNum} triggered! ×2 Multi` : 'Closed Loop triggered! ×2 Multi');
          updateScoreUI();
          await triggerCoinsForEvent('LOOP', fromNode, ring, coinsUsedThisTurn);
        }
      };

      for (const nb of node.neighbors) {
        if (nb === parent.get(id)) continue;
        if (visited.has(nb)) {
          await triggerLoopEdge(node, nb);
        } else if (node.enhancement === 'rubber') {
          // Mid-chain Rubber tile: bounces OVER the next tile (skipping it, even if Obsidian!)
          visited.add(nb);
          parent.set(nb, id);
          children++;
          const skipped = state.boardNodes[nb];
          skipped.ring = ring + 1;
          const scx = (node.cells[0].x + node.cells[1].x) / 2;
          const scy = (node.cells[0].y + node.cells[1].y) / 2;
          let hoppedAny = false;
          for (const grandNb of skipped.neighbors) {
            if (grandNb === id) continue;
            if (visited.has(grandNb)) {
              await triggerLoopEdge(skipped, grandNb);
              hoppedAny = true;
            } else {
              visited.add(grandNb);
              parent.set(grandNb, nb);
              nextFrontier.push(grandNb);
              const gNode = state.boardNodes[grandNb];
              const gcx = (gNode.cells[0].x + gNode.cells[1].x) / 2;
              const gcy = (gNode.cells[0].y + gNode.cells[1].y) / 2;
              spawnEffectStamp('bounce_arc', scx, scy, { tx: gcx, ty: gcy, color: '#ff4d8d', life: 34 });
              hoppedAny = true;
            }
          }
          if (!hoppedAny) {
            const kcx = (skipped.cells[0].x + skipped.cells[1].x) / 2;
            const kcy = (skipped.cells[0].y + skipped.cells[1].y) / 2;
            spawnEffectStamp('bounce_arc', scx, scy, { tx: kcx, ty: kcy, color: '#ff4d8d', life: 28 });
          }
          spawnPopup(skipped, skipped.enhancement === 'obsidian' ? 'VAULTED!' : 'SKIPPED!', '#ff85b3');
          addLog(`Rubber tile bounced over ${skipped.pipA}-${skipped.pipB}${skipped.enhancement === 'obsidian' ? ' (Obsidian bypassed!)' : ''}`);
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
        if (tileHasPipType(node, 'iron')) {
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
        if (node.enhancement === 'rubber' && parent.get(id) >= 0) {
          // Arm-End Rubber tile: reflects the wave back up to 2 tiles!
          let currNode = node;
          for (let step = 1; step <= 2; step++) {
            const prevId = parent.get(currNode.id);
            if (prevId === undefined || prevId < 0) break;
            const prev = state.boardNodes[prevId];
            const prevParent = parent.get(prev.id) >= 0 ? state.boardNodes[parent.get(prev.id)] : null;
            const scx = (currNode.cells[0].x + currNode.cells[1].x) / 2;
            const scy = (currNode.cells[0].y + currNode.cells[1].y) / 2;
            const pcx = (prev.cells[0].x + prev.cells[1].x) / 2;
            const pcy = (prev.cells[0].y + prev.cells[1].y) / 2;
            spawnEffectStamp('bounce_arc', scx, scy, { tx: pcx, ty: pcy, color: '#ff4d8d', life: 30 });
            await scoreTile(prev, coinsUsedThisTurn, prevParent);
            spawnPopup(prev, step === 2 ? 'BOUNCE ×2!' : 'BOUNCE!', '#ff4d8d');
            await triggerCoinsForTile(prev, prev.ring, coinsUsedThisTurn, { parentNode: prevParent });
            currNode = prev;
            if (step === 1 && parent.get(currNode.id) >= 0) {
              await new Promise(r => setTimeout(r, 150 / state.speed));
            }
          }
        }
      }
    }

    renderAll();
    await delay();
    frontier = nextFrontier;
    ring++;
  }

  const base0 = state.boardNodes[0];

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

  // End-of-wave Coin Triggers
  await triggerCoinsForEvent('WAVE_END', base0, maxRing, coinsUsedThisTurn, {
    armEndCount: armEndNodes.length,
    maxRing
  });

  if (state.turn === (state.maxTurns || 3)) {
    await triggerCoinsForEvent('TURN_3', base0, maxRing, coinsUsedThisTurn);
  }

  // End-of-wave In-Hand Center Bar Triggers
  await triggerHeldCenterBars(base0);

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

  // Hammer Anomaly (1 random held tile) & The Sledge Boss (ALL held tiles) — permanently shatter after Go!
  if (state.activeBoss?.id === 'sledge' && Array.isArray(state.hand) && state.hand.length > 0) {
    const survivors = [];
    const shatteredNames = [];
    for (const tile of state.hand) {
      if (tile.centerBar === 'rebar') {
        survivors.push(tile);
        addLog(`The Sledge struck ${tile.pipA}-${tile.pipB} in hand — Rebar prevented shatter!`);
      } else {
        state.masterBag = state.masterBag.filter(t => t.uid !== tile.uid);
        if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
        shatteredNames.push(`${tile.pipA}-${tile.pipB}`);
      }
    }
    state.hand = survivors;
    if (shatteredNames.length > 0) {
      if (AudioFX.shatter) AudioFX.shatter();
      triggerShake(15);
      showBanner(
        `🔨 THE SLEDGE SHATTERED ${shatteredNames.length} HELD TILE${shatteredNames.length > 1 ? 'S' : ''}!`,
        'linear-gradient(90deg, #ff245b, #ff9f1c)',
        '#080b12'
      );
      addLog(`The Sledge permanently shattered ${shatteredNames.length} tile(s) from your hand: ${shatteredNames.join(', ')}!`);
    }
  } else if (state.activeAnomaly?.id === 'hammer' && Array.isArray(state.hand) && state.hand.length > 0) {
    const hIdx = Math.floor(Math.random() * state.hand.length);
    const victim = state.hand[hIdx];
    if (victim.centerBar === 'rebar') {
      addLog(`Hammer struck ${victim.pipA}-${victim.pipB} in hand — Rebar prevented shatter!`);
    } else {
      state.hand.splice(hIdx, 1);
      state.masterBag = state.masterBag.filter(t => t.uid !== victim.uid);
      if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
      if (AudioFX.shatter) AudioFX.shatter();
      triggerShake(10);
      addLog(`Hammer permanently shattered ${victim.pipA}-${victim.pipB} from your hand!`);
    }
  }

  if (state.roundScore >= state.targetScore) {
    handleEndOfRoundShatters();
    resolveNodeVictory();
  } else if (state.turn >= (state.maxTurns || 3)) {
    handleEndOfRoundShatters();
    openGameOver();
  } else {
    state.turn++;
    if (state.activeBoss?.id === 'sand' && armEndNodes.length > 0) {
      for (const ae of armEndNodes) {
        if (!ae || ae.id === 0) continue;
        const sx = (ae.cells[0].x + ae.cells[1].x) / 2;
        const sy = (ae.cells[0].y + ae.cells[1].y) / 2;
        spawnVectorBurst(sx, sy, '#fbbf24', 12, false);
        spawnPopup(ae, '⌛ CRUMBLED!', '#fbbf24');
      }
      const crumbled = removeBoardArmEnds(armEndNodes);
      if (crumbled.length > 0) {
        addLog(`The Sand crumbled ${crumbled.length} Arm End tile${crumbled.length > 1 ? 's' : ''} off the board!`);
      }
    }
    if (state.activeBoss?.id === 'tarnish') {
      state.tarnishedCoinId = pickTarnishedCoinId(state.tarnishedCoinId);
    }
    state.placementsLeft = state.maxPlacements;
    state.placementsThisTurn = 0;
    state.discardedThisWave = false;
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

  // === PIP TYPE BONUSES (STACKS WITH TILE ENHANCEMENTS & MULTI-PAINT HALVES!) ===
  if (tileHasPipType(node, 'gilded') || node.enhancement === 'gold_inlaid') {
    state.money += 2;
    spawnBeamToElement(node, '#lbl-money', '#ffd400', 'comet');
    spawnCollageShape('nested_star', node, { score: 36 });
    spawnPopup(node, '+$2', '#ffd400');
  }
  if (tileHasPipType(node, 'rainbow')) {
    const connectedRainbow = node.neighbors.some(nbId => tileHasPipType(state.boardNodes[nbId], 'rainbow'));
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
  }
  if (tileHasPipType(node, 'vampire') && parentNode) {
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
    await flipCoin(randIdx, node, usedSet, { fromRetrigger: true });
  }
  updateScoreUI();
}

// === DATA-DRIVEN COIN TRIGGER MATCHERS (ALL 36 COINS) ===
function isCoinDisabled(coin) {
  return !!coin && (state.activeBoss?.id === 'tarnish' || state.activeAnomaly?.id === 'dead_slot')
    && state.tarnishedCoinId === coin.instanceId;
}

function isEffectiveDouble(node) {
  if (!node) return false;
  if (node.isDouble) return true;
  if (node.pipA === node.pipB && node.pipA >= 0) return true;
  if (node.pipA === 9 || node.pipB === 9) return true;
  if (typeof hasActiveCoin === 'function' && hasActiveCoin('sevenpence')) {
    const sum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
    if (sum === 7) return true;
  }
  return false;
}

function getOddsMultiplier() {
  return (typeof hasActiveCoin === 'function' && hasActiveCoin('fates_farthing')) ? 2 : 1;
}

function resolveEffectiveCoin(coinIdx) {
  const own = state.coins[coinIdx];
  if (!own) return null;
  if (own.triggerDef?.type !== 'COPY_RIGHT_COIN') return { own, target: own, isCopy: false };
  let cur = coinIdx + 1;
  const seen = new Set([coinIdx]);
  while (cur < state.coins.length && !seen.has(cur) && state.coins[cur]?.triggerDef?.type === 'COPY_RIGHT_COIN') {
    seen.add(cur);
    cur++;
  }
  const target = cur < state.coins.length ? state.coins[cur] : null;
  if (!target || isCoinDisabled(target)) return { own, target: null, isCopy: true };
  return { own, target, isCopy: true };
}

async function triggerCoinsForTile(node, ring, usedSet, opts = {}) {
  const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
  for (let i = 0; i < state.coins.length; i++) {
    const coin = state.coins[i];
    if (isCoinDisabled(coin)) continue;
    const res = resolveEffectiveCoin(i);
    const effCoin = res?.target;
    if (!effCoin) continue;
    const trig = effCoin.triggerDef || {};
    let match = false;

    if (trig.type === 'PIP_MATCH' && Array.isArray(trig.pips)) {
      match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
    } else if (trig.type === 'PIP_OR_PIP_TYPE') {
      const pipHit = Array.isArray(trig.pips) && (trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB));
      const typeHit = !!trig.pipType && tileHasPipType(node, trig.pipType);
      match = pipHit || typeHit;
    } else if (trig.type === 'PIP_PARITY' && Array.isArray(trig.pips)) {
      match = trig.pips.includes(node.pipA) || trig.pips.includes(node.pipB);
    } else if (trig.type === 'RING_MIN') {
      match = ring >= (trig.minRing || 3);
    } else if (trig.type === 'RING_RANGE') {
      match = ring >= (trig.minRing || 1) && ring <= (trig.maxRing || 2);
    } else if (trig.type === 'DOUBLE') {
      match = isEffectiveDouble(node);
    } else if (trig.type === 'BENT_TILE') {
      match = !!node.isBent;
    } else if (trig.type === 'ENHANCED_TILE') {
      match = (!!node.enhancement && node.enhancement !== 'none')
        || tileHasAnyPipType(node)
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
      match = !opts.fromRetrigger && isEffectiveDouble(node);
    }

    if (match) await flipCoin(i, node, usedSet, { parentNode: opts.parentNode || null, fromRetrigger: !!opts.fromRetrigger });
  }
}

async function triggerCoinsForEvent(evt, node, ring, usedSet, ctx = {}) {
  for (let i = 0; i < state.coins.length; i++) {
    const coin = state.coins[i];
    if (isCoinDisabled(coin)) continue;
    const res = resolveEffectiveCoin(i);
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
        match = (state.placementsThisTurn || 0) >= (trig.minPlacements || 5);
      } else if (trig.type === 'ON_WAVE_FIRE_PER_UNUSED_DISCARD') {
        unitCount = state.discardsLeft || 0;
        match = unitCount > 0;
      } else if (trig.type === 'MIN_ARM_ENDS') {
        match = (ctx.armEndCount || 0) >= (trig.minArmEnds || 4);
      } else if (trig.type === 'ON_WAVE_FIRE' || trig.type === 'ON_WAVE_FIRE_PER_CURSE' || trig.type === 'SCALING_SHATTER' || trig.type === 'SCALING_DISSOLVE_ENH' || trig.type === 'DECAYING_WAVE_FIRE') {
        match = true;
      } else if (trig.type === 'ON_WAVE_FIRE_PER_HELD_DOUBLE') {
        unitCount = (state.hand || []).filter(t => isEffectiveDouble(t)).length;
        match = unitCount > 0;
      } else if (trig.type === 'ON_WAVE_FIRE_HELD_HAND') {
        match = (state.hand || []).length > 0;
      } else if (trig.type === 'SCALING_NO_DISCARD') {
        const storeCoin = effCoin;
        if (typeof storeCoin.storedMult !== 'number' || storeCoin.storedMult <= 0) {
          storeCoin.storedMult = trig.baseStoredMult || 200;
        }
        if (!res.isCopy && !state.discardedThisWave) {
          storeCoin.storedMult += (trig.permanentAddMultPerWave || 200);
        }
        match = true;
      } else if (trig.type === 'SCALING_STEP_MIN') {
        const storeCoin = effCoin;
        if (typeof storeCoin.storedPips !== 'number' || storeCoin.storedPips <= 0) {
          storeCoin.storedPips = trig.baseStoredPips || 12;
        }
        const waveMaxRing = ctx.maxRing ?? ring ?? 0;
        if (waveMaxRing >= (trig.minRing || 4)) {
          stepGrowthTriggered = true;
          if (!res.isCopy) storeCoin.storedPips += (trig.permanentAddPipsPerTrigger || 4);
        }
        match = true;
      } else if (trig.type === 'ON_WAVE_FIRE_PER_MODIFIED_COIN') {
        unitCount = state.coins.filter(c => c.modifier && c.modifier !== 'none').length;
        match = unitCount > 0;
      }
    }

    if (match) {
      await flipCoin(i, node, usedSet, { unitCount, forgeGrowthTriggers: coinForgeTriggers, stepGrowthTriggered });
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
  if (effect.applyStoredMultAsPips) {
    const rawM = (coin.storedMult || coin.triggerDef?.baseStoredMult || 200);
    state.livePips += Math.round(rawM / 100) * effect.applyStoredMultAsPips;
  }

  // Acidic Austral: Dissolve 1 board tile's Enhancement permanently for +0.25x storedXMult
  if (effect.dissolveEnhancement) {
    if (typeof coin.storedXMult !== 'number' || coin.storedXMult <= 0) {
      coin.storedXMult = coin.triggerDef?.baseStoredXMult || 115;
    }
    const enhancedNodes = state.boardNodes.filter(n => n.enhancement && n.enhancement !== 'none');
    if (enhancedNodes.length > 0) {
      const victim = enhancedNodes[Math.floor(Math.random() * enhancedNodes.length)];
      const oldEnh = victim.enhancement;
      victim.enhancement = 'none';
      const bagTile = state.masterBag.find(t => t.uid === victim.uid);
      if (bagTile) bagTile.enhancement = 'none';
      const gain = coin.triggerDef?.permanentAddXMultPerDissolve || 25;
      coin.storedXMult += gain;
      spawnPopup(victim, `☣ DISSOLVED +${(gain / 100).toFixed(2)}×!`, '#a3e635');
      addLog(`${coin.name} dissolved ${oldEnh} from ${victim.pipA}-${victim.pipB} (now ×${(coin.storedXMult / 100).toFixed(2)})!`);
    }
  }
  if (effect.applyStoredXMult) {
    const xm = (typeof coin.storedXMult === 'number' && coin.storedXMult > 0)
      ? coin.storedXMult
      : (coin.triggerDef?.baseStoredXMult || 125);
    state.liveMult = Math.floor((state.liveMult * xm) / 100);
  }
  if (effect.applyHalfStoredXMult) {
    const xm = (typeof coin.storedXMult === 'number' && coin.storedXMult > 0)
      ? coin.storedXMult
      : (coin.triggerDef?.baseStoredXMult || 125);
    const half = Math.max(110, 100 + Math.floor((xm - 100) / 2));
    state.liveMult = Math.floor((state.liveMult * half) / 100);
  }

  // Marathon: Stored Pips + double Step 4+ growth
  if (effect.doublePipGrowthThisTurn && opts.stepGrowthTriggered) {
    const extra = coin.triggerDef?.permanentAddPipsPerTrigger || 4;
    coin.storedPips = (coin.storedPips || coin.triggerDef?.baseStoredPips || 12) + extra;
  }
  if (effect.applyStoredPips) {
    const sp = (typeof coin.storedPips === 'number' && coin.storedPips > 0)
      ? coin.storedPips
      : (coin.triggerDef?.baseStoredPips || 12);
    state.livePips += sp;
  }

  // Devil's Penny: Scales with carried Curses
  if (effect.addXMultPerCurse) {
    const curses = Array.isArray(state.curses) ? state.curses.length : 0;
    const totalX = (effect.baseXMult || 110) + curses * effect.addXMultPerCurse;
    state.liveMult = Math.floor((state.liveMult * totalX) / 100);
  }
  if (effect.addMultPerCurse) {
    const curses = Array.isArray(state.curses) ? state.curses.length : 0;
    const totalM = Math.max(effect.minMult || 200, curses * effect.addMultPerCurse);
    state.liveMult += totalM;
  }

  // Reserve Shilling: Lowest pip-sum tile held in hand
  if ((effect.addMultPerLowestHeldPip || effect.addPipsPerLowestHeldPip) && Array.isArray(state.hand) && state.hand.length > 0) {
    let minSum = Infinity;
    for (const t of state.hand) {
      const s = (t.pipA > 0 ? t.pipA : 0) + (t.pipB > 0 ? t.pipB : 0);
      if (s < minSum) minSum = s;
    }
    if (minSum < Infinity && minSum > 0) {
      if (effect.addMultPerLowestHeldPip) state.liveMult += minSum * effect.addMultPerLowestHeldPip;
      if (effect.addPipsPerLowestHeldPip) state.livePips += minSum * effect.addPipsPerLowestHeldPip;
    }
  }

  // Copycat Coin fallback when no coin sits to its right
  if (effect.fallbackAddPips) state.livePips += effect.fallbackAddPips;
  if (effect.fallbackAddMult) state.liveMult += effect.fallbackAddMult;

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
      setTilePipTypes(paintedNode, targetType, targetType);
      if (paintedNode.cells?.[0]) paintedNode.cells[0].pipType = targetType;
      if (paintedNode.cells?.[1]) paintedNode.cells[1].pipType = targetType;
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
  const forceHeads = state.activeAnomaly?.id === 'headwind';
  const forceTails = state.activeAnomaly?.id === 'tailwind';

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
    // Fate's Farthing doubles listed Weighted odds (75% -> 100%)
    if (getOddsMultiplier() > 1) {
      if (coin.modifier === 'weighted') chance = 1.0;
      else if (coin.modifier === 'weighted_tails') chance = 0.0;
    }
    // Global Node Anomaly odds (Tails Tide = 75% Tails, Heads Rush = 75% Heads) unless 100% locked!
    if (coin.modifier !== 'double_headed' && coin.modifier !== 'double_tailed' && chance > 0 && chance < 1) {
      if (state.activeAnomaly?.id === 'tails_tide') chance = 0.25;
      else if (state.activeAnomaly?.id === 'heads_rush') chance = 0.75;
    }
    const isHeads = forceHeads ? true : (forceTails ? false : (Math.random() < chance));
    triggerH = isHeads; triggerT = !isHeads;
    coin.lastFace = isHeads ? 'H' : 'T';
  }

  // Clover Pips (♣): 50% (100% with Fate's Farthing) safe chance to trigger BOTH Heads & Tails!
  const cloverOdds = Math.min(1, 0.5 * getOddsMultiplier());
  if (tileHasPipType(node, 'clover') && !(triggerH && triggerT) && Math.random() < cloverOdds) {
    triggerH = true;
    triggerT = true;
    coin.lastFace = 'B';
    spawnPopup(node, '♣ LUCKY BOTH!', '#00e699');
  }

  AudioFX.coin(triggerH);

  const effRes = resolveEffectiveCoin(coinIdx);
  const effCoin = effRes?.target || coin;
  const preScore = Math.floor((state.livePips * state.liveMult) / 100);
  if (triggerH) applyCoinSideEffect(effCoin.heads, effCoin, node, opts);
  if (triggerT) applyCoinSideEffect(effCoin.tails, effCoin, node, opts);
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

  // Tails-Up Mark (OTHER_COIN_TAILS) — guarded against infinite ping-pong with Double Mint & Copycat!
  if (triggerT && !opts.fromTailsUpChain && effCoin.id !== 'tails_up_mark') {
    for (let j = 0; j < state.coins.length; j++) {
      const other = state.coins[j];
      const otherEff = resolveEffectiveCoin(j)?.target;
      if (j === coinIdx || otherEff?.triggerDef?.type !== 'OTHER_COIN_TAILS') continue;
      if (isCoinDisabled(other)) continue;
      await flipCoin(j, node, usedSet, { fromTailsUpChain: true });
    }
  }

  // Full tile retrigger (First-Step Penny / Twin-Bell Shilling) — guarded against retrigger loops!
  const wantsRetrigger = !opts.fromRetrigger && node && (
    (triggerH && effCoin.heads?.retriggerTileFull) ||
    (triggerT && effCoin.tails?.retriggerTileFull)
  );
  if (wantsRetrigger) {
    spawnPopup(node, 'RETRIGGER!', '#d8b4fe');
    await scoreTile(node, usedSet, opts.parentNode || null);
    await triggerCoinsForTile(node, node.ring, usedSet, { fromRetrigger: true, parentNode: opts.parentNode || null });
  }
}

async function triggerHeldCenterBars(baseNode) {
  if (!Array.isArray(state.hand) || state.hand.length === 0) return;
  for (const tile of state.hand) {
    const bar = tile.centerBar || 'none';
    if (bar === 'none' || bar === 'crowbar') continue;
    const master = Array.isArray(state.masterBag)
      ? state.masterBag.find(m => m.uid === tile.uid)
      : null;

    if (bar === 'gold_bar') {
      state.money += 1;
      AudioFX.coin(true);
      if (baseNode) {
        spawnBeamToElement(baseNode, '#lbl-money', '#ffd400', 'comet');
        spawnPopup(baseNode, 'GOLD BAR +$1', '#ffd400');
      }
      addLog(`Gold Bar (${tile.pipA}-${tile.pipB} in hand): +$1`);
      updateScoreUI();
      await new Promise(r => setTimeout(r, 170 / state.speed));
    } else if (bar === 'progress_bar') {
      const charge = typeof tile.barCharge === 'number' ? tile.barCharge : 0;
      if (charge < 3) {
        const nextCharge = charge + 1;
        tile.barCharge = nextCharge;
        if (master) master.barCharge = nextCharge;
        if (baseNode) {
          spawnPopup(baseNode, `PROGRESS ${nextCharge}/3`, '#22e58b');
        }
        addLog(`Progress Bar (${tile.pipA}-${tile.pipB} in hand): charged ${nextCharge}/3`);
        renderHand();
        await new Promise(r => setTimeout(r, 140 / state.speed));
      } else {
        // Discharges at 3/3!
        const candidates = [];
        if (tile.pipA >= 0 && tile.pipA < 9) candidates.push('pipA');
        if (tile.pipB >= 0 && tile.pipB < 9) candidates.push('pipB');
        if (candidates.length === 0) {
          // Hidden 9/9 Overload!
          state.liveMult = Math.floor((state.liveMult * 150) / 100);
          tile.centerBar = 'none';
          delete tile.barCharge;
          if (master) {
            master.centerBar = 'none';
            delete master.barCharge;
          }
          AudioFX.loop();
          triggerShake(13);
          if (baseNode) {
            spawnBeamToElement(baseNode, '#eq-mult', '#00f5a0', 'lightning');
            spawnPopup(baseNode, 'OVERLOAD ×1.5!', '#00f5a0');
          }
          showBanner('⚡ PROGRESS BAR OVERLOAD! ×1.5 MULTI! ⚡', 'linear-gradient(90deg, #00f5a0, #ffd400)', '#080b12');
          addLog(`⚡ Progress Bar on ${tile.pipA}-${tile.pipB} overloaded and broke! ×1.5 Multi!`);
          updateScoreUI();
          renderHand();
          await new Promise(r => setTimeout(r, 260 / state.speed));
        } else {
          const pick = candidates[Math.floor(Math.random() * candidates.length)];
          const realNext = Math.min(9, (master ? master[pick] : tile[pick]) + 1);
          if (master) {
            master[pick] = realNext;
            master.barCharge = 0;
          }
          if (state.activeBoss?.id === 'hollow' && (realNext === 5 || realNext === 6)) {
            tile[pick === 'pipA' ? 'hollowOrigA' : 'hollowOrigB'] = realNext;
            tile[pick] = 0;
          } else {
            tile[pick] = realNext;
            delete tile[pick === 'pipA' ? 'hollowOrigA' : 'hollowOrigB'];
          }
          tile.barCharge = 0;
          AudioFX.coin(true);
          triggerShake(6);
          if (baseNode) {
            spawnPopup(baseNode, `UPGRADED → ${tile.pipA}-${tile.pipB}!`, '#00f5a0');
          }
          addLog(`Progress Bar discharged! Tile permanently upgraded to ${tile.pipA}-${tile.pipB} (0/3).`);
          renderHand();
          await new Promise(r => setTimeout(r, 200 / state.speed));
        }
      }
    } else if (bar === 'chocolate_bar') {
      const segs = typeof tile.barSegments === 'number' ? tile.barSegments : 5;
      state.liveMult = Math.floor((state.liveMult * 130) / 100);
      const left = segs - 1;
      if (left <= 0) {
        tile.centerBar = 'none';
        delete tile.barSegments;
        if (master) {
          master.centerBar = 'none';
          delete master.barSegments;
        }
        addLog(`Chocolate Bar (${tile.pipA}-${tile.pipB} in hand): ×1.3 Multi! (Last piece eaten)`);
      } else {
        tile.barSegments = left;
        if (master) master.barSegments = left;
        addLog(`Chocolate Bar (${tile.pipA}-${tile.pipB} in hand): ×1.3 Multi! (${left}/5 left)`);
      }
      AudioFX.coin(true);
      triggerShake(6);
      if (baseNode) {
        spawnBeamToElement(baseNode, '#eq-mult', '#d97706', 'comet');
        spawnPopup(baseNode, left <= 0 ? 'CHOCO ×1.3 (EATEN!)' : `CHOCO ×1.3 (${left}/5)`, '#f59e0b');
      }
      updateScoreUI();
      renderHand();
      await new Promise(r => setTimeout(r, 190 / state.speed));
    } else if (bar === 'rebar') {
      state.livePips = Math.floor((state.livePips * 110) / 100);
      AudioFX.coin(false);
      triggerShake(5);
      if (baseNode) {
        spawnBeamToElement(baseNode, '#eq-pips', '#94a3b8', 'comet');
        spawnPopup(baseNode, 'REBAR ×1.10 PIPS!', '#cbd5e1');
      }
      addLog(`Rebar (${tile.pipA}-${tile.pipB} in hand): ×1.10 Total Pips`);
      updateScoreUI();
      await new Promise(r => setTimeout(r, 180 / state.speed));
    }
  }
}

function handleEndOfRoundShatters() {
  const oddsMult = getOddsMultiplier();
  const shatterOdds = Math.min(1, 0.25 * oddsMult);
  for (const node of state.boardNodes) {
    if (node.enhancement === 'crystal' && Math.random() < shatterOdds) {
      if (node.centerBar === 'rebar') {
        addLog(`Rebar reinforced Crystal tile (${node.pipA}-${node.pipB}) — shatter prevented!`);
        continue;
      }
      state.masterBag = state.masterBag.filter(t => t.uid !== node.uid);
      if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
      addLog(`Crystal tile (${node.pipA}-${node.pipB}) shattered permanently!`);
    }
  }
  state.coins = state.coins.filter(c => {
    if (c.modifier === 'cracked' && Math.random() < shatterOdds) {
      if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
      addLog(`Cracked Coin (${c.name}) shattered after the node!`);
      return false;
    }
    if (c.triggerDef?.type === 'DECAYING_WAVE_FIRE') {
      const dm = c.triggerDef.decayMultPerNode || 100;
      const dp = c.triggerDef.decayPipsPerNode || 8;
      c.storedMult = (c.storedMult || c.triggerDef.baseStoredMult || 600) - dm;
      c.storedPips = Math.max(0, (c.storedPips || c.triggerDef.baseStoredPips || 40) - dp);
      if (c.storedMult <= 0) {
        if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
        addLog(`${c.name} melted away after the node!`);
        return false;
      }
    }
    if (c.triggerDef?.tarnishChance) {
      const tOdds = Math.min(1, c.triggerDef.tarnishChance * oddsMult);
      if (Math.random() < tOdds) {
        if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
        if (c.triggerDef.unlocksFlag) state[c.triggerDef.unlocksFlag] = true;
        addLog(`${c.name} tarnished & vanished! True Sovereign is now unlocked in the Shop!`);
        return false;
      }
    }
    return true;
  });
}
