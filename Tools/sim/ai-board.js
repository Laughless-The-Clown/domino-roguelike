'use strict';

// === SYNERGY-AWARE TACTICAL BOARD AI ===
// Uses exact deterministic Expected-Value BFS scoring + multi-step lookahead
// so the bot naturally adapts to every Coin, Tile Enhancement, Pip Type, Boss & Anomaly.

function analyzeLoadout(st, isCoinDisabled, strategy = 'default') {
  const activeCoins = (st.coins || []).filter(c => !isCoinDisabled(c));
  const has = (id) => activeCoins.some(c => c.id === id);
  const rainbowStrategy = strategy === 'rainbow';

  const pipWeight = new Array(10).fill(0);
  for (const c of activeCoins) {
    const trig = c.triggerDef || {};
    const multBonus = (c.heads?.xMult || c.tails?.xMult || c.heads?.xMultPerUnit) ? 2.2 : 1.0;
    if ((trig.type === 'PIP_MATCH' || trig.type === 'PIP_PARITY' || trig.type === 'PIP_OR_PIP_TYPE') && Array.isArray(trig.pips)) {
      for (const p of trig.pips) {
        if (p >= 0 && p <= 9) pipWeight[p] += multBonus;
      }
    }
    if (trig.type === 'TILE_PIP_SUM_MIN') {
      for (let p = 5; p <= 9; p++) pipWeight[p] += 1.4;
    }
  }

  return {
    activeCoins,
    wantsBend: has('cornerstone_cent'),
    wantsFullHand: has('tinkers_washer'),
    wantsSaveDiscards: has('scrappy_slug'),
    wantsSprawl: has('sprawlers_compass') || has('merchants_florin'),
    hasSprawler: has('sprawlers_compass'),
    wantsDeep: (has('masons_token') || has('marathon')) && st.activeBoss?.id !== 'bottleneck' && st.activeBoss?.id !== 'dampener',
    wantsShallow: has('foundry_bit') || st.activeBoss?.id === 'bottleneck' || st.activeBoss?.id === 'dampener',
    wantsDoubles: (has('split_pip_shilling') || has('prism_crown') || st.activeAnomaly?.id === 'heavy_gravity') && st.activeAnomaly?.id !== 'monolith',
    wantsLoops: has('ouroboros_medallion') || has('forge_medallion'),
    hasForge: has('forge_medallion'),
    wantsSum5: has('nickel_of_fives'),
    wantsSum7: has('sevenpence'),
    wantsUnicorn: has('unicorn_coin'),
    wantsRainbow: rainbowStrategy || has('unicorn_coin') || (st.masterBag || []).filter(t => t.pipType === 'rainbow').length >= 3,
    wantsEnhanced: has('alchemists_seal'),
    wantsMoney: has('ledger_token') || st.money < (st.interestCap || 5) * (st.interestStep || 10),
    pipWeight
  };
}

function tileHandSynergyScore(tile, profile, st) {
  const pA = tile.pipA;
  const pB = tile.enhancement === 'wild_pip' ? -1 : tile.pipB;
  let score = 0;

  if (pA === -1 || pB === -1) score += 14;
  if (pA >= 0) score += pA * 0.9 + (profile.pipWeight[pA] || 0) * 5;
  if (pB >= 0) score += pB * 0.9 + (profile.pipWeight[pB] || 0) * 5;

  const pipSum = (pA > 0 ? pA : 0) + (pB > 0 ? pB : 0);
  if (pipSum >= 10 && profile.activeCoins.some(c => c.id === 'titans_crown')) score += 12;
  if (pipSum === 5 && profile.wantsSum5) score += 14;
  if (pipSum === 7 && profile.wantsSum7) score += 14;

  const isDouble = (pA === pB && pA >= 0) || pA === 9 || pB === 9;
  if (isDouble && st.activeAnomaly?.id !== 'monolith') {
    score += profile.wantsDoubles ? 16 : 7;
  }

  if (tile.enhancement && tile.enhancement !== 'none') {
    const enhVal = { crystal: 18, phantom: 14, charged: 11, rubber: 12, obsidian: 11 }[tile.enhancement] || 6;
    score += enhVal + (profile.wantsEnhanced ? 9 : 0);
  }
  if (tile.pipType && tile.pipType !== 'none') {
    const pipVal = { rainbow: profile.wantsRainbow ? 26 : 12, iron: 13, clover: 13, gilded: 10, vampire: 10, math: 9 }[tile.pipType] || 6;
    score += pipVal + (profile.wantsEnhanced ? 9 : 0);
  }
  if (profile.wantsRainbow && profile.wantsUnicorn && (pA === 1 || pB === 1)) {
    score += 10;
  }
  return score;
}

// Check if any newly opened socket from this placement is positioned to close a side-touch loop on the next play
function measureLoopSetupPotential(engine, node, nextSockets, remainingHand) {
  const st = engine.sim.state;
  const DIRS = engine.sim.DIRS;
  let setupScore = 0;

  // Check sockets belonging to the newly placed node
  for (const s of nextSockets) {
    if (s.parentId !== node.id) continue;
    // Look 1 placement ahead from this socket: does placing a generic tile from this socket touch another existing board node?
    const dirList = [s.dir, (s.dir + 1) % 4, (s.dir + 3) % 4];
    for (const d of dirList) {
      const c2x = s.x + 2 * DIRS[d].dx;
      const c2y = s.y + 2 * DIRS[d].dy;
      if (!engine.sim.isHalfFree(s.x, s.y) || !engine.sim.isHalfFree(c2x, c2y)) continue;

      // Check adjacent sub-cells of c2 (and c1) for non-parent existing board halves
      let matchedAny = false;
      for (const sc of engine.sim.subCellsOfHalf(c2x, c2y)) {
        for (const dd of DIRS) {
          const hit = st.subGrid.get(`${sc.x + dd.dx},${sc.y + dd.dy}`);
          if (!hit || hit.nodeId === node.id) continue;
          // Does remaining hand contain a tile connecting s.reqPip -> hit.pip?
          const exactInHand = remainingHand.some(t => {
            const [a, b] = engine.sim.getTilePips(t);
            return (engine.sim.pipsMatch(a, s.reqPip) && engine.sim.pipsMatch(b, hit.pip)) ||
                   (engine.sim.pipsMatch(b, s.reqPip) && engine.sim.pipsMatch(a, hit.pip));
          });
          if (exactInHand) {
            setupScore += 2.2;
            matchedAny = true;
            break;
          } else {
            setupScore += 0.45;
          }
        }
        if (matchedAny) break;
      }
    }
  }
  return Math.min(setupScore, 3.5);
}

// Decide whether to discard tiles before placing (or when stuck)
function maybeDiscard(engine, profile, telemetry, mode) {
  const st = engine.sim.state;
  if (st.discardsLeft <= 0 || st.bag.length === 0 || st.hand.length === 0) return 0;

  if (mode === 'random') {
    const playable = st.hand.filter(t => engine.sim.isTilePlayable(t));
    if (playable.length === 0) {
      const uids = st.hand.slice(0, Math.min(3, st.hand.length)).map(t => t.uid);
      if (telemetry) telemetry.recordDiscards(st.hand.filter(t => uids.includes(t.uid)));
      return engine.commitDiscard(uids);
    }
    return 0;
  }

  const playable = st.hand.filter(t => engine.sim.isTilePlayable(t));
  const unplayable = st.hand.filter(t => !engine.sim.isTilePlayable(t));

  // Case 1: Completely bricked hand -> must discard up to 3 lowest-synergy tiles
  if (playable.length === 0) {
    const ranked = [...st.hand].sort((a, b) => tileHandSynergyScore(a, profile, st) - tileHandSynergyScore(b, profile, st));
    const pick = ranked.slice(0, Math.min(3, ranked.length));
    if (telemetry) telemetry.recordDiscards(pick);
    return engine.commitDiscard(pick.map(t => t.uid));
  }

  // Case 2: Owning Scrappy Slug -> hoard discards unless hand is nearly dead (<=1 playable and far from target)
  if (profile.wantsSaveDiscards) {
    if (playable.length <= 1 && st.placementsLeft >= 3 && st.roundScore < st.targetScore * 0.65 && unplayable.length >= 2) {
      const ranked = [...unplayable].sort((a, b) => tileHandSynergyScore(a, profile, st) - tileHandSynergyScore(b, profile, st));
      const pick = ranked.slice(0, Math.min(3, ranked.length));
      if (telemetry) telemetry.recordDiscards(pick);
      return engine.commitDiscard(pick.map(t => t.uid));
    }
    return 0;
  }

  // Case 3: Too few playable tiles to fill our placements, or digging for synergy on final wave
  const needMorePlayable = playable.length < Math.min(st.placementsLeft, 3) && unplayable.length >= 2;
  const finalWaveDig = st.turn === (st.maxTurns || 3) && st.placementsThisTurn === 0 && unplayable.length >= 2;

  if (needMorePlayable || finalWaveDig) {
    const ranked = [...unplayable].sort((a, b) => tileHandSynergyScore(a, profile, st) - tileHandSynergyScore(b, profile, st));
    const pick = ranked.slice(0, Math.min(3, ranked.length));
    if (pick.length > 0) {
      if (telemetry) telemetry.recordDiscards(pick);
      return engine.commitDiscard(pick.map(t => t.uid));
    }
  }
  return 0;
}

// Evaluate all legal placements and pick the best one (or decide to fire wave early)
function chooseBestPlacement(engine, profile, mode) {
  const st = engine.sim.state;
  const candidates = [];

  for (const tile of st.hand) {
    if (st.placementsLeft <= 0 && tile.enhancement !== 'phantom') continue;
    for (let sIdx = 0; sIdx < st.openSockets.length; sIdx++) {
      const legal = engine.sim.getLegalPlacements(tile, st.openSockets[sIdx]);
      for (let oIdx = 0; oIdx < legal.length; oIdx++) {
        candidates.push({ tile, socketIdx: sIdx, oriIdx: oIdx, legal: legal[oIdx] });
      }
    }
  }

  if (candidates.length === 0) return null;

  if (mode === 'random') {
    const pick = candidates[Math.floor(engine.random() * candidates.length)];
    return { action: 'place', ...pick };
  }

  const baseEV = engine.evaluateExpectedWave();
  const remainingTarget = Math.max(1, st.targetScore - st.roundScore);
  const alreadyLethal = baseEV.expectedScore >= remainingTarget * 1.18;
  const wavesLeftAfterThis = Math.max(0, (st.maxTurns || 3) - st.turn);
  const isLastPlacement = st.placementsLeft <= 1 && !st.hand.some(t => t.enhancement === 'phantom');

  // Value of $1 expressed in score units (higher when safely clearing, lower when desperate)
  const moneyWeight = alreadyLethal
    ? remainingTarget * 0.14
    : (baseEV.expectedScore >= remainingTarget * 0.7 ? remainingTarget * 0.05 : remainingTarget * 0.015);

  let bestMove = null;
  let bestUtility = -Infinity;

  // Baseline utility of firing the wave right now (so we don't make a placement that actively hurts All-Fives / Iron / Crystal!)
  const fireNowUtility = baseEV.expectedScore + baseEV.expMoney * moneyWeight;

  for (const cand of candidates) {
    const { tile, socketIdx, oriIdx } = cand;
    const remainingHand = st.hand.filter(t => t.uid !== tile.uid);
    const placementsAfter = tile.enhancement === 'phantom' ? st.placementsLeft : (st.placementsLeft - 1);

    const utility = engine.withTempPlacement(tile, socketIdx, oriIdx, ({ node, bonds, isBent, nextSockets }) => {
      const ev = engine.evaluateExpectedWave();
      let u = ev.expectedScore;

      // 1. Expected money generated this wave
      u += ev.expMoney * moneyWeight;

      // 2. Permanent Forge Medallion loop scaling (+2/+4 Mult forever!)
      if (profile.hasForge && ev.forgeLoops > baseEV.forgeLoops) {
        u += remainingTarget * 0.42 * (ev.forgeLoops - baseEV.forgeLoops);
      }

      // 3. Unicorn Coin future-wave Rainbow painting (pays off massively on Waves 2 & 3!)
      if (profile.wantsUnicorn && wavesLeftAfterThis > 0 && ev.unicornPaints > baseEV.unicornPaints) {
        u += remainingTarget * 0.09 * wavesLeftAfterThis * (ev.unicornPaints - baseEV.unicornPaints);
      }

      // 4. Loop setup lookahead (actively bends tiles around corners to close x2 Loops!)
      if ((placementsAfter > 0 || wavesLeftAfterThis > 0) && bonds.length === 0) {
        const setupPot = measureLoopSetupPotential(engine, node, nextSockets, remainingHand);
        if (setupPot > 0) {
          const loopMult = profile.wantsLoops ? 0.14 : 0.065;
          u += Math.max(ev.expectedScore, remainingTarget * 0.35) * loopMult * setupPot;
        }
      }

      // 5. Hand connectivity lookahead (avoid bricking remaining placements this turn!)
      if (placementsAfter > 0 && remainingHand.length > 0) {
        let nextPlayable = 0;
        for (const rt of remainingHand) {
          if (nextSockets.some(s => engine.sim.getLegalPlacements(rt, s).length > 0)) {
            nextPlayable++;
          }
        }
        const needed = Math.min(placementsAfter, remainingHand.length);
        if (nextPlayable === 0) {
          u -= remainingTarget * (profile.wantsFullHand ? 0.35 : 0.18);
        } else if (nextPlayable < needed) {
          u -= remainingTarget * 0.04 * (needed - nextPlayable);
        } else if (profile.wantsFullHand) {
          u += remainingTarget * 0.03;
        }
      }

      // 6. Explicitly reward bending when owning Cornerstone Cent (even on non-final moves where mult hasn't exploded yet)
      if (profile.wantsBend && isBent) {
        u += Math.max(40, remainingTarget * 0.025);
      }

      // 7. Ring-depth & sprawl shaping for Mason's Token / Echo Sovereign / Sprawler's Compass
      if (profile.wantsDeep && ev.maxRing > baseEV.maxRing) {
        u += remainingTarget * 0.045;
      }
      if (profile.hasSprawler && baseEV.armEndCount < 4 && ev.armEndCount > baseEV.armEndCount) {
        // Bridge the step threshold to 4+ Arm Ends (play Doubles & branch off open base sockets!)
        u += Math.max(ev.expectedScore, remainingTarget * 0.4) * 0.22 * (ev.armEndCount - baseEV.armEndCount);
      } else if (profile.wantsSprawl && ev.armEndCount > baseEV.armEndCount) {
        u += remainingTarget * 0.035 * (ev.armEndCount - baseEV.armEndCount);
      }
      if (profile.hasEcho && ev.maxRing > baseEV.maxRing) {
        const pipSum = (node.pipA > 0 ? node.pipA : 0) + (node.pipB > 0 ? node.pipB : 0);
        u += pipSum * 4;
      }
      if (profile.wantsUnicorn && wavesLeftAfterThis > 0 && (node.pipA === 1 || node.pipB === 1)) {
        // Cluster 1-pip tiles next to other 1-pip or Rainbow tiles for chained Rainbow scoring!
        const adj1orRain = node.neighbors.some(nbId => {
          const nb = st.boardNodes[nbId];
          return nb && (nb.pipType === 'rainbow' || nb.pipA === 1 || nb.pipB === 1);
        });
        if (adj1orRain) u += remainingTarget * 0.05;
      }

      // 8. Obsidian restraint: avoid choking the board early on Wave 1/2 if very few open sockets remain
      if (tile.enhancement === 'obsidian' && wavesLeftAfterThis > 0 && nextSockets.length <= 2) {
        u -= remainingTarget * 0.12;
      }

      // 9. Crystal preservation: if we ALREADY clear target comfortably, don't risk shattering an extra Crystal tile!
      if (tile.enhancement === 'crystal' && alreadyLethal) {
        u -= remainingTarget * 0.45;
      }

      // 10. Phantom urgency: free placement is pure upside unless it breaks lethal All-Fives!
      if (tile.enhancement === 'phantom' && !alreadyLethal) {
        u += remainingTarget * 0.035;
      }

      // 11. Rainbow adjacency & chain-building priority (cluster Rainbow & Unicorn-1 tiles together!)
      if (tile.pipType === 'rainbow') {
        const adjRainbow = node.neighbors.some(nbId => st.boardNodes[nbId]?.pipType === 'rainbow');
        if (adjRainbow) {
          u += remainingTarget * (profile.wantsRainbow ? 0.14 : 0.04);
        } else if (profile.wantsRainbow && (placementsAfter > 0 || wavesLeftAfterThis > 0)) {
          // Check if our remaining hand has another Rainbow tile that can connect to this tile's new socket!
          const handHasConnectableRainbow = remainingHand.some(rt =>
            rt.pipType === 'rainbow' && nextSockets.some(s => s.parentId === node.id && engine.sim.getLegalPlacements(rt, s).length > 0)
          );
          if (handHasConnectableRainbow) u += remainingTarget * 0.10;
        }
      } else if (profile.wantsRainbow && tile.enhancement === 'rubber') {
        // Bouncing onto a Rainbow parent re-scores the Rainbow chain!
        const parentIsRainbow = st.boardNodes[st.openSockets[socketIdx]?.parentId]?.pipType === 'rainbow';
        if (parentIsRainbow) u += remainingTarget * 0.08;
      }

      return u;
    });

    if (utility > bestUtility) {
      bestUtility = utility;
      bestMove = { action: 'place', ...cand, utility };
    }
  }

  // If we're on the last placement (or already safely lethal) and EVERY legal placement makes our wave WORSE
  // (e.g., breaks All-Fives, covers Iron/Heavy-8, or risks Crystal shatter with zero upside), fire the wave now!
  if (st.placementsThisTurn > 0 && bestMove) {
    if (alreadyLethal && bestUtility <= fireNowUtility * 1.005) {
      return { action: 'fire_now' };
    }
    if (isLastPlacement && bestUtility < fireNowUtility * 0.995 && !profile.wantsFullHand) {
      return { action: 'fire_now' };
    }
  }

  return bestMove;
}

// Play a complete node encounter (Turns 1..maxTurns)
function playNodeEncounter(engine, telemetry, mode = 'smart', strategy = 'default') {
  const st = engine.sim.state;
  const maxTurns = st.maxTurns || 3;

  // Record opening hand draw
  if (telemetry) telemetry.recordHandDrawn(st.hand);

  for (let safety = 0; safety < maxTurns + 2; safety++) {
    const profile = analyzeLoadout(st, engine.isCoinDisabled, strategy);

    // Pre-placement discard check
    const disc1 = maybeDiscard(engine, profile, telemetry, mode);
    if (disc1 > 0 && telemetry) {
      // Newly drawn tiles after discard
      telemetry.recordHandDrawn(st.hand.slice(-disc1));
    }

    // Place tiles up to placementsLeft (+ any Phantom free placements!)
    let placeGuard = 0;
    while (placeGuard < 14) {
      placeGuard++;
      const move = chooseBestPlacement(engine, profile, mode);
      if (!move || move.action === 'fire_now') {
        // If we have placements left and got bricked mid-turn, try discarding once
        if (!move && st.placementsLeft > 0 && st.discardsLeft > 0 && st.bag.length > 0) {
          const discMid = maybeDiscard(engine, profile, telemetry, mode);
          if (discMid > 0) {
            if (telemetry) telemetry.recordHandDrawn(st.hand.slice(-discMid));
            continue;
          }
        }
        break;
      }

      const prevNodeCount = st.boardNodes.length;
      engine.commitPlacement(move.tile.uid, move.socketIdx, move.oriIdx);
      if (telemetry && st.boardNodes.length > prevNodeCount) {
        const placedNode = st.boardNodes[st.boardNodes.length - 1];
        telemetry.recordTilePlaced(move.tile, placedNode, st.coins);
      }
    }

    // Fire the scoring wave!
    const waveRes = engine.executeWaveSync(telemetry);

    if (waveRes.outcome === 'victory') {
      return { won: true, turnsUsed: st.turn, finalScore: st.roundScore, targetScore: st.targetScore };
    }
    if (waveRes.outcome === 'defeat') {
      return { won: false, turnsUsed: st.turn, finalScore: st.roundScore, targetScore: st.targetScore };
    }

    // Next turn started -> record newly drawn tiles
    if (telemetry) telemetry.recordHandDrawn(st.hand);
  }

  return { won: false, turnsUsed: maxTurns, finalScore: st.roundScore, targetScore: st.targetScore };
}

module.exports = { analyzeLoadout, playNodeEncounter, tileHandSynergyScore };
