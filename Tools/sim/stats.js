'use strict';

const fs = require('fs');
const path = require('path');

function canonicalTileKey(tile) {
  const a = tile.pipA;
  const b = tile.enhancement === 'wild_pip' ? -1 : tile.pipB;
  const fmt = (p) => (p === -1 ? '★' : String(p));
  if (a === -1 || b === -1) {
    const other = a === -1 ? b : a;
    return `★-${fmt(other)}`;
  }
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `${lo}-${hi}`;
}

class BalanceTelemetry {
  constructor(gameData) {
    this.gameData = gameData;
    this.coinMeta = new Map();
    for (const c of (gameData.coins || [])) {
      this.coinMeta.set(c.id, c);
    }

    this.totalRuns = 0;
    this.totalWins = 0;
    this.totalNodesCleared = 0;
    this.totalWaves = 0;
    this.sumSectorReached = 0;
    this.sumPeakWaveScore = 0;
    this.peakWaveScores = [];
    this.sumFinalMoney = 0;

    this.deathsBySector = new Map();
    this.deathsByNodeType = new Map();
    this.deathsByBoss = new Map();

    // Behavioral synergy proof trackers (with coin vs without coin)
    this.behavior = {
      bendWithCornerstone: { bent: 0, total: 0 },
      bendWithoutCornerstone: { bent: 0, total: 0 },
      loopsWithLoopCoin: { loops: 0, waves: 0 },
      loopsWithoutLoopCoin: { loops: 0, waves: 0 },
      fivesWithNickel: { hits: 0, waves: 0 },
      fivesWithoutNickel: { hits: 0, waves: 0 },
      armEndsWithSprawler: { sum: 0, waves: 0 },
      armEndsWithoutSprawler: { sum: 0, waves: 0 },
      discardsWithScrappy: { disc: 0, nodes: 0 },
      discardsWithoutScrappy: { disc: 0, nodes: 0 }
    };

    // Per-coin aggregates
    this.coins = new Map();
    for (const c of (gameData.coins || [])) {
      this.coins.set(c.id, {
        id: c.id, name: c.name, rarity: c.rarity, cost: c.cost,
        offered: 0, bought: 0,
        runsOwned: 0, runsWon: 0,
        sumSector: 0, sumNodesCleared: 0, sumNodesAfterAcquire: 0,
        sumPeakWave: 0,
        wavesOwned: 0, wavesTriggered: 0,
        flips: 0, heads: 0, tails: 0, both: 0,
        sumPips: 0, sumMult: 0, sumLogXMult: 0, sumMoney: 0,
        sumImmScore: 0, sumEffScore: 0, sumScoreSharePct: 0,
        shatters: 0
      });
    }

    // Per-tile face aggregates
    this.tiles = new Map();
    // Per-pip aggregates (0..9 + -1 Wild)
    this.pips = new Map();
    // Per-enhancement aggregates
    this.enhancements = new Map();
    for (const id of ['none', 'obsidian', 'crystal', 'rubber', 'charged', 'phantom']) {
      this.enhancements.set(id, {
        id, acquired: 0, placed: 0, wavesScored: 0, shatters: 0,
        sumEffScore: 0, sumScoreSharePct: 0, runsOwned: 0, runsWon: 0, sumSector: 0
      });
    }
    // Per-sector difficulty telemetry
    this.sectors = new Map();
    // Per-boss encounter telemetry
    this.bosses = new Map();
    // Per-node-type & per-anomaly encounter telemetry
    this.nodeTypes = new Map();
    this.anomalies = new Map();
    // Per-pipType aggregates
    this.pipTypes = new Map();
    for (const id of ['none', 'gilded', 'rainbow', 'iron', 'vampire', 'clover', 'math']) {
      this.pipTypes.set(id, {
        id, acquired: 0, placed: 0, wavesScored: 0,
        sumEffScore: 0, sumScoreSharePct: 0, sumMoney: 0, sumMult: 0, sumPips: 0, sumLogXMult: 0,
        runsOwned: 0, runsWon: 0, sumSector: 0
      });
    }
    // Per-coin-modifier aggregates
    this.modifiers = new Map();
    for (const m of (gameData.coinModifiers || [])) {
      this.modifiers.set(m.id, {
        id: m.id, name: m.name, cost: m.cost,
        applied: 0, shatters: 0, runsUsed: 0, runsWon: 0, sumSector: 0, sumNodesAfterAcquire: 0
      });
    }

    this._run = null;
  }

  _getTileRec(key) {
    let r = this.tiles.get(key);
    if (!r) {
      r = {
        key, drawn: 0, placed: 0, discarded: 0,
        bentCount: 0, armEndCount: 0, loopCount: 0,
        wavesScored: 0, sumRing: 0, sumCoinTriggers: 0,
        sumEffScore: 0, sumScoreSharePct: 0
      };
      this.tiles.set(key, r);
    }
    return r;
  }

  _getPipRec(pip) {
    const key = pip === -1 ? '★' : String(pip);
    let r = this.pips.get(key);
    if (!r) {
      r = { key, pip, drawn: 0, placed: 0, discarded: 0, wavesScored: 0, sumCoinTriggers: 0 };
      this.pips.set(key, r);
    }
    return r;
  }

  _getNodeTypeRec(type) {
    const k = type || 'standard';
    let r = this.nodeTypes.get(k);
    if (!r) {
      r = { type: k, fights: 0, wins: 0, deaths: 0, oneShotWins: 0, sumTurnsOnWin: 0, overkillRatios: [] };
      this.nodeTypes.set(k, r);
    }
    return r;
  }

  _getAnomalyRec(anom) {
    const id = anom?.id || 'unknown';
    let r = this.anomalies.get(id);
    if (!r) {
      r = { id, name: anom?.name || id, fights: 0, wins: 0, deaths: 0, oneShotWins: 0, sumTurnsOnWin: 0, overkillRatios: [] };
      this.anomalies.set(id, r);
    }
    return r;
  }

  _getBossRec(boss) {
    const id = boss?.id || 'unknown';
    let r = this.bosses.get(id);
    if (!r) {
      r = {
        id,
        name: boss?.name || id,
        fights: 0, wins: 0, deaths: 0,
        oneShotWins: 0, sumTurnsOnWin: 0, sumSector: 0,
        overkillRatios: []
      };
      this.bosses.set(id, r);
    }
    return r;
  }

  _getSectorRec(sec) {
    let r = this.sectors.get(sec);
    if (!r) {
      r = {
        sector: sec, runsReached: 0, nodesEntered: 0, nodesWon: 0,
        bossEntered: 0, bossWon: 0, oneShotWins: 0, sumTurnsOnWin: 0,
        overkillRatios: [], sumTarget: 0, sumWinScore: 0
      };
      this.sectors.set(sec, r);
    }
    return r;
  }

  beginRun() {
    this._run = {
      coinsOwned: new Map(),      // coinId -> { acquiredAtNode }
      modsUsed: new Map(),        // modId -> { acquiredAtNode }
      enhsOwned: new Set(),
      pipTypesOwned: new Set(),
      sectorsVisited: new Set(),
      peakWaveScore: 0,
      nodesCleared: 0,
      discardsThisNode: 0
    };
  }

  recordCoinOffered(coinId) {
    const rec = this.coins.get(coinId);
    if (rec) rec.offered++;
  }

  recordCoinBought(coin, currentNodesCleared = null) {
    const rec = this.coins.get(coin.id);
    if (rec) rec.bought++;
    if (this._run && !this._run.coinsOwned.has(coin.id)) {
      this._run.coinsOwned.set(coin.id, {
        acquiredAtNode: currentNodesCleared != null ? currentNodesCleared : this._run.nodesCleared
      });
    }
  }

  recordModifierApplied(modId) {
    const rec = this.modifiers.get(modId);
    if (rec) rec.applied++;
    if (this._run && !this._run.modsUsed.has(modId)) {
      this._run.modsUsed.set(modId, { acquiredAtNode: this._run.nodesCleared });
    }
  }

  recordUpgradeAcquired(kind, id) {
    if (kind === 'pipType') {
      const rec = this.pipTypes.get(id);
      if (rec) rec.acquired++;
      if (this._run) this._run.pipTypesOwned.add(id);
    } else {
      const rec = this.enhancements.get(id);
      if (rec) rec.acquired++;
      if (this._run) this._run.enhsOwned.add(id);
    }
  }

  recordDraftTileAdded(tile) {
    if (tile.enhancement && tile.enhancement !== 'none') {
      this.recordUpgradeAcquired('enhancement', tile.enhancement);
    }
    if (tile.pipType && tile.pipType !== 'none') {
      this.recordUpgradeAcquired('pipType', tile.pipType);
    }
  }

  recordHandDrawn(tiles) {
    for (const t of tiles) {
      const key = canonicalTileKey(t);
      this._getTileRec(key).drawn++;
      const a = t.pipA;
      const b = t.enhancement === 'wild_pip' ? -1 : t.pipB;
      this._getPipRec(a).drawn++;
      if (b !== a) this._getPipRec(b).drawn++;
    }
  }

  recordDiscards(tiles) {
    if (this._run) this._run.discardsThisNode += tiles.length;
    for (const t of tiles) {
      const key = canonicalTileKey(t);
      this._getTileRec(key).discarded++;
      const a = t.pipA;
      const b = t.enhancement === 'wild_pip' ? -1 : t.pipB;
      this._getPipRec(a).discarded++;
      if (b !== a) this._getPipRec(b).discarded++;
    }
  }

  recordTilePlaced(tile, boardNode, stateCoins = null) {
    const key = canonicalTileKey(tile);
    const rec = this._getTileRec(key);
    rec.placed++;
    if (boardNode.isBent) rec.bentCount++;

    const a = tile.pipA;
    const b = tile.enhancement === 'wild_pip' ? -1 : tile.pipB;
    this._getPipRec(a).placed++;
    if (b !== a) this._getPipRec(b).placed++;

    const eRec = this.enhancements.get(tile.enhancement || 'none');
    if (eRec) eRec.placed++;
    const pRec = this.pipTypes.get(tile.pipType || 'none');
    if (pRec) pRec.placed++;

    // Track bending behavior when owning vs not owning Cornerstone Cent (non-doubles only!)
    if (!boardNode.physicalDouble) {
      const hasCornerstone = stateCoins ? stateCoins.some(c => c.id === 'cornerstone_cent') : (this._run && this._run.coinsOwned.has('cornerstone_cent'));
      const bBucket = hasCornerstone ? this.behavior.bendWithCornerstone : this.behavior.bendWithoutCornerstone;
      bBucket.total++;
      if (boardNode.isBent) bBucket.bent++;
    }
  }

  recordNodeComplete(st, won) {
    if (!this._run) return;
    const secRec = this._getSectorRec(st.sector || 1);
    if (!this._run.sectorsVisited.has(st.sector || 1)) {
      this._run.sectorsVisited.add(st.sector || 1);
      secRec.runsReached++;
    }
    secRec.nodesEntered++;
    secRec.sumTarget += (st.targetScore || 0);
    const ntRec = this._getNodeTypeRec(st.activeNode?.type || 'standard');
    ntRec.fights++;
    if (won) {
      ntRec.wins++;
      ntRec.sumTurnsOnWin += (st.turn || 1);
      if ((st.turn || 1) === 1) ntRec.oneShotWins++;
      if (st.targetScore > 0) ntRec.overkillRatios.push((st.roundScore || 0) / st.targetScore);
    } else {
      ntRec.deaths++;
    }
    if (st.activeAnomaly) {
      const aRec = this._getAnomalyRec(st.activeAnomaly);
      aRec.fights++;
      if (won) {
        aRec.wins++;
        aRec.sumTurnsOnWin += (st.turn || 1);
        if ((st.turn || 1) === 1) aRec.oneShotWins++;
        if (st.targetScore > 0) aRec.overkillRatios.push((st.roundScore || 0) / st.targetScore);
      } else {
        aRec.deaths++;
      }
    }

    const isBoss = st.activeNode?.type === 'boss';
    if (isBoss) {
      secRec.bossEntered++;
      const bRec = this._getBossRec(st.activeBoss);
      bRec.fights++;
      bRec.sumSector += (st.sector || 1);
      if (won) {
        bRec.wins++;
        const turnsUsed = st.turn || 1;
        bRec.sumTurnsOnWin += turnsUsed;
        if (turnsUsed === 1) bRec.oneShotWins++;
        if (st.targetScore > 0) bRec.overkillRatios.push((st.roundScore || 0) / st.targetScore);
      } else {
        bRec.deaths++;
      }
    }
    if (won) {
      secRec.nodesWon++;
      if (isBoss) secRec.bossWon++;
      const turnsUsed = st.turn || 1;
      secRec.sumTurnsOnWin += turnsUsed;
      if (turnsUsed === 1) secRec.oneShotWins++;
      secRec.sumWinScore += (st.roundScore || 0);
      if (st.targetScore > 0) {
        secRec.overkillRatios.push((st.roundScore || 0) / st.targetScore);
      }
    }

    const hasScrappy = (st.coins || []).some(c => c.id === 'scrappy_slug');
    const sBucket = hasScrappy ? this.behavior.discardsWithScrappy : this.behavior.discardsWithoutScrappy;
    sBucket.nodes++;
    sBucket.disc += this._run.discardsThisNode;
    this._run.discardsThisNode = 0;

    if (won) {
      this._run.nodesCleared++;
      // Also capture any free Vault Coins gained from Loop Treasures!
      for (const c of (st.coins || [])) {
        if (!this._run.coinsOwned.has(c.id)) {
          this._run.coinsOwned.set(c.id, { acquiredAtNode: this._run.nodesCleared });
        }
        if (c.modifier && c.modifier !== 'none' && !this._run.modsUsed.has(c.modifier)) {
          this._run.modsUsed.set(c.modifier, { acquiredAtNode: this._run.nodesCleared });
        }
      }
    }
  }

  recordWave({ turnScore, livePips, liveMult, loopsTriggered, allFivesHit, armEndCount, ownedCoins, coinWave, tileWave }) {
    this.totalWaves++;
    if (this._run && turnScore > this._run.peakWaveScore) {
      this._run.peakWaveScore = turnScore;
    }

    const safeScore = Math.max(1, turnScore);
    const ownedIds = new Set((ownedCoins || []).map(c => c.id));

    // Behavioral synergy proof trackers
    const hasLoopCoin = ownedIds.has('ouroboros_medallion') || ownedIds.has('forge_medallion');
    const lb = hasLoopCoin ? this.behavior.loopsWithLoopCoin : this.behavior.loopsWithoutLoopCoin;
    lb.waves++; lb.loops += loopsTriggered;

    const fb = ownedIds.has('nickel_of_fives') ? this.behavior.fivesWithNickel : this.behavior.fivesWithoutNickel;
    fb.waves++; if (allFivesHit) fb.hits++;

    const ab = ownedIds.has('sprawlers_compass') ? this.behavior.armEndsWithSprawler : this.behavior.armEndsWithoutSprawler;
    ab.waves++; ab.sum += armEndCount;

    // Coin wave attribution (every owned coin gets wavesOwned++ even if it triggered 0 times!)
    for (const c of (ownedCoins || [])) {
      const rec = this.coins.get(c.id);
      if (!rec) continue;
      rec.wavesOwned++;
      if (this._run && !this._run.coinsOwned.has(c.id)) {
        this._run.coinsOwned.set(c.id, { acquiredAtNode: this._run.nodesCleared });
      }
      const acc = coinWave.get(c.instanceId);
      if (!acc || acc.flips === 0) continue;

      rec.wavesTriggered++;
      rec.flips += acc.flips;
      rec.heads += acc.heads;
      rec.tails += acc.tails;
      rec.both += acc.both;
      rec.sumPips += acc.pips;
      rec.sumMult += acc.mult;
      if (acc.xMultProd > 0) rec.sumLogXMult += Math.log(acc.xMultProd);
      rec.sumMoney += acc.money;
      rec.sumImmScore += acc.immScore;

      // Order-independent effective score contribution:
      const pipsContrib = acc.pips * (liveMult / 100);
      const multContrib = (acc.mult / 100) * livePips;
      const xMultContrib = acc.xMultProd > 1.0001 ? turnScore * (1 - 1 / acc.xMultProd) : 0;
      const effScore = pipsContrib + multContrib + xMultContrib;
      rec.sumEffScore += effScore;
      rec.sumScoreSharePct += Math.min(100, (effScore / safeScore) * 100);
    }

    // Tile / Enhancement / PipType wave attribution
    for (const acc of tileWave.values()) {
      const node = acc.node;
      if (node.id === 0) continue; // skip fixed base anchor tile from deck tile stats
      const key = canonicalTileKey(node);
      const tRec = this._getTileRec(key);
      tRec.wavesScored++;
      tRec.sumRing += acc.ring;
      tRec.sumCoinTriggers += acc.coinTriggers;
      if (acc.isArmEnd) tRec.armEndCount++;
      tRec.loopCount += acc.loopCount;

      const baseEff = (acc.basePips + acc.enhPips + acc.pipPips) * (liveMult / 100)
        + ((acc.doubleMult + acc.heavy8Mult + acc.enhMult + acc.pipMult) / 100) * livePips
        + (acc.enhXMult > 1.0001 ? turnScore * (1 - 1 / acc.enhXMult) : 0)
        + (acc.pipXMult > 1.0001 ? turnScore * (1 - 1 / acc.pipXMult) : 0);
      tRec.sumEffScore += baseEff;
      tRec.sumScoreSharePct += Math.min(100, (baseEff / safeScore) * 100);

      const a = node.pipA, b = node.pipB;
      this._getPipRec(a).wavesScored++;
      this._getPipRec(a).sumCoinTriggers += acc.coinTriggers;
      if (b !== a) {
        this._getPipRec(b).wavesScored++;
        this._getPipRec(b).sumCoinTriggers += acc.coinTriggers;
      }

      const enhId = node.enhancement || 'none';
      const eRec = this.enhancements.get(enhId);
      if (eRec) {
        eRec.wavesScored++;
        const enhEff = acc.enhPips * (liveMult / 100)
          + (acc.enhMult / 100) * livePips
          + (acc.enhXMult > 1.0001 ? turnScore * (1 - 1 / acc.enhXMult) : 0);
        eRec.sumEffScore += enhEff;
        eRec.sumScoreSharePct += Math.min(100, (enhEff / safeScore) * 100);
      }

      const pipId = node.pipType || 'none';
      const pRec = this.pipTypes.get(pipId);
      if (pRec) {
        pRec.wavesScored++;
        pRec.sumMoney += acc.pipMoney;
        pRec.sumMult += acc.pipMult;
        pRec.sumPips += acc.pipPips;
        if (acc.pipXMult > 0) pRec.sumLogXMult += Math.log(acc.pipXMult);
        const pipEff = acc.pipPips * (liveMult / 100)
          + (acc.pipMult / 100) * livePips
          + (acc.pipXMult > 1.0001 ? turnScore * (1 - 1 / acc.pipXMult) : 0);
        pRec.sumEffScore += pipEff;
        pRec.sumScoreSharePct += Math.min(100, (pipEff / safeScore) * 100);
      }
    }
  }

  recordShatters(shatters) {
    if (shatters.crystal > 0) {
      const cRec = this.enhancements.get('crystal');
      if (cRec) cRec.shatters += shatters.crystal;
    }
    for (const coinId of (shatters.cracked || [])) {
      const mRec = this.modifiers.get('cracked');
      if (mRec) mRec.shatters++;
      const cRec = this.coins.get(coinId);
      if (cRec) cRec.shatters++;
    }
  }

  endRun({ won, sectorReached, nodesCleared, finalMoney, deathNode }) {
    this.totalRuns++;
    if (won) this.totalWins++;
    this.totalNodesCleared += nodesCleared;
    this.sumSectorReached += sectorReached;
    this.sumPeakWaveScore += this._run.peakWaveScore;
    this.peakWaveScores.push(this._run.peakWaveScore);
    this.sumFinalMoney += finalMoney;

    if (!won) {
      this.deathsBySector.set(sectorReached, (this.deathsBySector.get(sectorReached) || 0) + 1);
      const nType = deathNode?.type || 'unknown';
      this.deathsByNodeType.set(nType, (this.deathsByNodeType.get(nType) || 0) + 1);
      if (deathNode?.boss?.id) {
        this.deathsByBoss.set(deathNode.boss.name, (this.deathsByBoss.get(deathNode.boss.name) || 0) + 1);
      }
    }

    for (const [coinId, info] of this._run.coinsOwned.entries()) {
      const rec = this.coins.get(coinId);
      if (!rec) continue;
      rec.runsOwned++;
      if (won) rec.runsWon++;
      rec.sumSector += sectorReached;
      rec.sumNodesCleared += nodesCleared;
      rec.sumNodesAfterAcquire += Math.max(0, nodesCleared - info.acquiredAtNode);
      rec.sumPeakWave += this._run.peakWaveScore;
    }

    for (const [modId, info] of this._run.modsUsed.entries()) {
      const rec = this.modifiers.get(modId);
      if (!rec) continue;
      rec.runsUsed++;
      if (won) rec.runsWon++;
      rec.sumSector += sectorReached;
      rec.sumNodesAfterAcquire += Math.max(0, nodesCleared - info.acquiredAtNode);
    }

    for (const eId of this._run.enhsOwned) {
      const rec = this.enhancements.get(eId);
      if (!rec) continue;
      rec.runsOwned++;
      if (won) rec.runsWon++;
      rec.sumSector += sectorReached;
    }

    for (const pId of this._run.pipTypesOwned) {
      const rec = this.pipTypes.get(pId);
      if (!rec) continue;
      rec.runsOwned++;
      if (won) rec.runsWon++;
      rec.sumSector += sectorReached;
    }
  }

  buildSummary() {
    const runs = Math.max(1, this.totalRuns);
    const sortedPeaks = [...this.peakWaveScores].sort((a, b) => a - b);
    const medianPeakWaveScore = sortedPeaks.length > 0 ? sortedPeaks[Math.floor(sortedPeaks.length / 2)] : 0;
    const maxPeakWaveScore = sortedPeaks.length > 0 ? sortedPeaks[sortedPeaks.length - 1] : 0;
    const overall = {
      totalRuns: this.totalRuns,
      winRatePct: (this.totalWins / runs) * 100,
      avgSector: this.sumSectorReached / runs,
      avgNodesCleared: this.totalNodesCleared / runs,
      avgPeakWaveScore: this.sumPeakWaveScore / runs,
      medianPeakWaveScore,
      maxPeakWaveScore,
      avgFinalMoney: this.sumFinalMoney / runs,
      totalWaves: this.totalWaves
    };

    // Compute per-coin rows
    const coinRows = [...this.coins.values()].map(c => {
      const w = Math.max(1, c.wavesOwned);
      const r = Math.max(1, c.runsOwned);
      const fl = Math.max(1, c.flips);
      return {
        id: c.id,
        name: c.name,
        rarity: c.rarity,
        cost: c.cost,
        offered: c.offered,
        bought: c.bought,
        pickRatePct: c.offered > 0 ? (c.bought / c.offered) * 100 : 0,
        runsOwned: c.runsOwned,
        winRatePct: c.runsOwned > 0 ? (c.runsWon / r) * 100 : 0,
        avgSector: c.runsOwned > 0 ? c.sumSector / r : 0,
        avgNodesAfter: c.runsOwned > 0 ? c.sumNodesAfterAcquire / r : 0,
        wavesOwned: c.wavesOwned,
        triggersPerWave: c.wavesOwned > 0 ? c.flips / w : 0,
        headsPct: c.flips > 0 ? (c.heads / fl) * 100 : 0,
        tailsPct: c.flips > 0 ? (c.tails / fl) * 100 : 0,
        bothPct: c.flips > 0 ? (c.both / fl) * 100 : 0,
        pipsPerWave: c.wavesOwned > 0 ? c.sumPips / w : 0,
        multPerWave: c.wavesOwned > 0 ? (c.sumMult / 100) / w : 0,
        geoXMultPerWave: c.wavesOwned > 0 ? Math.exp(c.sumLogXMult / w) : 1,
        moneyPerWave: c.wavesOwned > 0 ? c.sumMoney / w : 0,
        effScorePerWave: c.wavesOwned > 0 ? c.sumEffScore / w : 0,
        scoreSharePct: c.wavesOwned > 0 ? c.sumScoreSharePct / w : 0,
        shatters: c.shatters
      };
    });

    // Rarity averages (weighted by sample presence for coins with runsOwned >= 5)
    const rarityStats = {};
    for (const rar of ['Common', 'Uncommon', 'Rare']) {
      const grp = coinRows.filter(c => c.rarity === rar && c.runsOwned >= 3);
      const n = Math.max(1, grp.length);
      rarityStats[rar] = {
        count: grp.length,
        avgScoreSharePct: grp.reduce((s, c) => s + c.scoreSharePct, 0) / n,
        avgNodesAfter: grp.reduce((s, c) => s + c.avgNodesAfter, 0) / n,
        avgWinRatePct: grp.reduce((s, c) => s + c.winRatePct, 0) / n,
        avgSector: grp.reduce((s, c) => s + c.avgSector, 0) / n,
        avgEffScore: grp.reduce((s, c) => s + c.effScorePerWave, 0) / n
      };
    }

    // Annotate coins with outlier flags vs rarity tier!
    for (const c of coinRows) {
      const rs = rarityStats[c.rarity];
      c.shareVsRarity = rs ? (c.scoreSharePct - rs.avgScoreSharePct) : 0;
      c.nodesVsRarity = rs ? (c.avgNodesAfter - rs.avgNodesAfter) : 0;
      c.flag = '';
      if (c.runsOwned < 5) {
        c.flag = 'LOW_N';
      } else if (c.rarity === 'Common' && (c.scoreSharePct > rarityStats.Uncommon.avgScoreSharePct * 1.15 || (c.shareVsRarity > 8 && c.nodesVsRarity > 0.6))) {
        c.flag = 'STRONG_FOR_COMMON';
      } else if (c.rarity === 'Uncommon' && (c.scoreSharePct > rarityStats.Rare.avgScoreSharePct * 1.1 || (c.shareVsRarity > 9 && c.nodesVsRarity > 0.6))) {
        c.flag = 'STRONG_FOR_UNCOMMON';
      } else if (c.rarity === 'Rare' && c.scoreSharePct < rarityStats.Common.avgScoreSharePct * 0.9 && c.moneyPerWave < 0.5) {
        c.flag = 'WEAK_FOR_RARE';
      } else if (c.shareVsRarity < -8 && c.moneyPerWave < 0.8 && c.id !== 'unicorn_coin') {
        c.flag = 'UNDERPERFORMING';
      } else if (c.shareVsRarity > 10) {
        c.flag = 'HIGH_IMPACT';
      }
    }

    const tileRows = [...this.tiles.values()]
      .filter(t => t.drawn > 0 || t.placed > 0)
      .map(t => ({
        key: t.key,
        drawn: t.drawn,
        placed: t.placed,
        playRatePct: t.drawn > 0 ? (t.placed / t.drawn) * 100 : 0,
        discarded: t.discarded,
        bentPct: t.placed > 0 ? (t.bentCount / t.placed) * 100 : 0,
        armEndPct: t.wavesScored > 0 ? (t.armEndCount / t.wavesScored) * 100 : 0,
        loopPct: t.wavesScored > 0 ? (t.loopCount / t.wavesScored) * 100 : 0,
        avgRing: t.wavesScored > 0 ? t.sumRing / t.wavesScored : 0,
        triggersPerWave: t.wavesScored > 0 ? t.sumCoinTriggers / t.wavesScored : 0,
        scoreSharePct: t.wavesScored > 0 ? t.sumScoreSharePct / t.wavesScored : 0
      }))
      .sort((a, b) => b.scoreSharePct - a.scoreSharePct);

    const pipRows = [...this.pips.values()]
      .sort((a, b) => a.pip - b.pip)
      .map(p => ({
        key: p.key,
        drawn: p.drawn,
        placed: p.placed,
        playRatePct: p.drawn > 0 ? (p.placed / p.drawn) * 100 : 0,
        discarded: p.discarded,
        triggersPerWave: p.wavesScored > 0 ? p.sumCoinTriggers / p.wavesScored : 0
      }));

    const enhRows = [...this.enhancements.values()].map(e => ({
      id: e.id,
      acquired: e.acquired,
      placed: e.placed,
      wavesScored: e.wavesScored,
      shatters: e.shatters,
      effScorePerWave: e.wavesScored > 0 ? e.sumEffScore / e.wavesScored : 0,
      scoreSharePct: e.wavesScored > 0 ? e.sumScoreSharePct / e.wavesScored : 0,
      runsOwned: e.runsOwned,
      winRatePct: e.runsOwned > 0 ? (e.runsWon / e.runsOwned) * 100 : 0,
      avgSector: e.runsOwned > 0 ? e.sumSector / e.runsOwned : 0
    }));

    const pipTypeRows = [...this.pipTypes.values()].map(p => ({
      id: p.id,
      acquired: p.acquired,
      placed: p.placed,
      wavesScored: p.wavesScored,
      moneyPerWave: p.wavesScored > 0 ? p.sumMoney / p.wavesScored : 0,
      multPerWave: p.wavesScored > 0 ? (p.sumMult / 100) / p.wavesScored : 0,
      pipsPerWave: p.wavesScored > 0 ? p.sumPips / p.wavesScored : 0,
      geoXMultPerWave: p.wavesScored > 0 ? Math.exp(p.sumLogXMult / p.wavesScored) : 1,
      scoreSharePct: p.wavesScored > 0 ? p.sumScoreSharePct / p.wavesScored : 0,
      runsOwned: p.runsOwned,
      winRatePct: p.runsOwned > 0 ? (p.runsWon / p.runsOwned) * 100 : 0,
      avgSector: p.runsOwned > 0 ? p.sumSector / p.runsOwned : 0
    }));

    const modRows = [...this.modifiers.values()].map(m => ({
      id: m.id,
      name: m.name,
      cost: m.cost,
      applied: m.applied,
      shatters: m.shatters,
      runsUsed: m.runsUsed,
      winRatePct: m.runsUsed > 0 ? (m.runsWon / m.runsUsed) * 100 : 0,
      avgSector: m.runsUsed > 0 ? m.sumSector / m.runsUsed : 0,
      avgNodesAfter: m.runsUsed > 0 ? m.sumNodesAfterAcquire / m.runsUsed : 0
    }));

    const b = this.behavior;
    const synergyProof = {
      bendRateWithCornerstonePct: b.bendWithCornerstone.total > 0 ? (b.bendWithCornerstone.bent / b.bendWithCornerstone.total) * 100 : 0,
      bendRateWithoutCornerstonePct: b.bendWithoutCornerstone.total > 0 ? (b.bendWithoutCornerstone.bent / b.bendWithoutCornerstone.total) * 100 : 0,
      loopsPerWaveWithLoopCoin: b.loopsWithLoopCoin.waves > 0 ? b.loopsWithLoopCoin.loops / b.loopsWithLoopCoin.waves : 0,
      loopsPerWaveWithoutLoopCoin: b.loopsWithoutLoopCoin.waves > 0 ? b.loopsWithoutLoopCoin.loops / b.loopsWithoutLoopCoin.waves : 0,
      allFivesRateWithNickelPct: b.fivesWithNickel.waves > 0 ? (b.fivesWithNickel.hits / b.fivesWithNickel.waves) * 100 : 0,
      allFivesRateWithoutNickelPct: b.fivesWithoutNickel.waves > 0 ? (b.fivesWithoutNickel.hits / b.fivesWithoutNickel.waves) * 100 : 0,
      armEndsWithSprawler: b.armEndsWithSprawler.waves > 0 ? b.armEndsWithSprawler.sum / b.armEndsWithSprawler.waves : 0,
      armEndsWithoutSprawler: b.armEndsWithoutSprawler.waves > 0 ? b.armEndsWithoutSprawler.sum / b.armEndsWithoutSprawler.waves : 0,
      discardsPerNodeWithScrappy: b.discardsWithScrappy.nodes > 0 ? b.discardsWithScrappy.disc / b.discardsWithScrappy.nodes : 0,
      discardsPerNodeWithoutScrappy: b.discardsWithoutScrappy.nodes > 0 ? b.discardsWithoutScrappy.disc / b.discardsWithoutScrappy.nodes : 0
    };

    const sectorRows = [...this.sectors.values()]
      .sort((a, b) => a.sector - b.sector)
      .map(s => {
        const sortedRatios = [...s.overkillRatios].sort((a, b) => a - b);
        const medOverkill = sortedRatios.length ? sortedRatios[Math.floor(sortedRatios.length / 2)] : 0;
        const p90Overkill = sortedRatios.length ? sortedRatios[Math.floor(sortedRatios.length * 0.9)] : 0;
        return {
          sector: s.sector,
          runsReached: s.runsReached,
          deaths: this.deathsBySector.get(s.sector) || 0,
          deathRatePct: s.runsReached > 0 ? ((this.deathsBySector.get(s.sector) || 0) / s.runsReached) * 100 : 0,
          nodesEntered: s.nodesEntered,
          nodeClearPct: s.nodesEntered > 0 ? (s.nodesWon / s.nodesEntered) * 100 : 0,
          bossEntered: s.bossEntered,
          bossClearPct: s.bossEntered > 0 ? (s.bossWon / s.bossEntered) * 100 : 0,
          oneShotPct: s.nodesWon > 0 ? (s.oneShotWins / s.nodesWon) * 100 : 0,
          avgTurns: s.nodesWon > 0 ? s.sumTurnsOnWin / s.nodesWon : 0,
          avgTarget: s.nodesEntered > 0 ? s.sumTarget / s.nodesEntered : 0,
          medOverkill,
          p90Overkill
        };
      });

    const bossRows = [...this.bosses.values()]
      .map(b => {
        const sortedRatios = [...b.overkillRatios].sort((a, b2) => a - b2);
        const medOverkill = sortedRatios.length ? sortedRatios[Math.floor(sortedRatios.length / 2)] : 0;
        const p90Overkill = sortedRatios.length ? sortedRatios[Math.floor(sortedRatios.length * 0.9)] : 0;
        return {
          id: b.id,
          name: b.name,
          fights: b.fights,
          wins: b.wins,
          deaths: b.deaths,
          clearPct: b.fights > 0 ? (b.wins / b.fights) * 100 : 0,
          diePct: b.fights > 0 ? (b.deaths / b.fights) * 100 : 0,
          oneShotPct: b.wins > 0 ? (b.oneShotWins / b.wins) * 100 : 0,
          avgTurns: b.wins > 0 ? b.sumTurnsOnWin / b.wins : 0,
          avgSector: b.fights > 0 ? b.sumSector / b.fights : 0,
          medOverkill,
          p90Overkill
        };
      })
      .sort((a, b) => b.diePct - a.diePct || b.avgTurns - a.avgTurns);

    const mapEncounterRows = (iter, nameKey) => [...iter].map(e => {
      const sorted = [...e.overkillRatios].sort((a, b) => a - b);
      const medOverkill = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
      const p90Overkill = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : 0;
      return {
        key: e[nameKey],
        fights: e.fights,
        wins: e.wins,
        deaths: e.deaths,
        diePct: e.fights > 0 ? (e.deaths / e.fights) * 100 : 0,
        clearPct: e.fights > 0 ? (e.wins / e.fights) * 100 : 0,
        oneShotPct: e.wins > 0 ? (e.oneShotWins / e.wins) * 100 : 0,
        avgTurns: e.wins > 0 ? e.sumTurnsOnWin / e.wins : 0,
        medOverkill,
        p90Overkill
      };
    }).sort((a, b) => b.diePct - a.diePct || b.avgTurns - a.avgTurns);

    const nodeTypeRows = mapEncounterRows(this.nodeTypes.values(), 'type');
    const anomalyRows = mapEncounterRows(this.anomalies.values(), 'name');

    return {
      overall,
      sectorRows,
      bossRows,
      nodeTypeRows,
      anomalyRows,
      rarityStats,
      synergyProof,
      deathsBySector: Object.fromEntries([...this.deathsBySector.entries()].sort((a, b) => a[0] - b[0])),
      deathsByNodeType: Object.fromEntries(this.deathsByNodeType.entries()),
      deathsByBoss: Object.fromEntries([...this.deathsByBoss.entries()].sort((a, b) => b[1] - a[1])),
      coinRows,
      tileRows,
      pipRows,
      enhRows,
      pipTypeRows,
      modRows
    };
  }
}

function pad(s, w, right = false) {
  const str = String(s);
  if (str.length >= w) return str.slice(0, w);
  return right ? ' '.repeat(w - str.length) + str : str + ' '.repeat(w - str.length);
}

function formatTable(headers, rows, aligns = []) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => pad(c, widths[i], aligns[i] === 'r')).join('  ');
  const sep = widths.map(w => '-'.repeat(w)).join('  ');
  return [line(headers), sep, ...rows.map(line)].join('\n');
}

function formatConsoleReport(summary, elapsedMs) {
  const o = summary.overall;
  const sp = summary.synergyProof;
  const out = [];
  out.push('==============================================================================');
  out.push(` DOMINO ROGUELIKE HEADLESS BALANCE REPORT (${o.totalRuns} runs in ${(elapsedMs / 1000).toFixed(2)}s)`);
  out.push('==============================================================================');
  out.push(
    `Win Rate: ${o.winRatePct.toFixed(1)}% | Avg Sector: ${o.avgSector.toFixed(2)} | ` +
    `Avg Nodes: ${o.avgNodesCleared.toFixed(1)} | Med Peak Wave: ${Math.round(o.medianPeakWaveScore).toLocaleString()} ` +
    `(Max: ${Math.round(o.maxPeakWaveScore).toLocaleString()}) | Waves Sim'd: ${o.totalWaves.toLocaleString()}`
  );
  out.push(`Deaths by Sector: ${JSON.stringify(summary.deathsBySector)} | By Node: ${JSON.stringify(summary.deathsByNodeType)}`);
  if (Object.keys(summary.deathsByBoss).length > 0) {
    out.push(`Boss Kills (Player Deaths): ${JSON.stringify(summary.deathsByBoss)}`);
  }

  if (summary.sectorRows && summary.sectorRows.length > 0) {
    out.push('\n--- PER-SECTOR DIFFICULTY & PACING BREAKDOWN ---');
    out.push(formatTable(
      ['Sec', 'Runs', 'Deaths', 'Die%', 'NodeClr%', 'BossClr%', '1-Shot%', 'AvgTurns', 'AvgTarget', 'MedOverkill', 'P90Overkill'],
      summary.sectorRows.map(s => [
        `S${s.sector}`,
        s.runsReached,
        s.deaths,
        `${s.deathRatePct.toFixed(1)}%`,
        `${s.nodeClearPct.toFixed(1)}%`,
        s.bossEntered > 0 ? `${s.bossClearPct.toFixed(1)}%` : '-',
        `${s.oneShotPct.toFixed(1)}%`,
        s.avgTurns.toFixed(2),
        Math.round(s.avgTarget).toLocaleString(),
        `${s.medOverkill.toFixed(2)}x`,
        `${s.p90Overkill.toFixed(2)}x`
      ]),
      ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
    ));
  }

  if (summary.nodeTypeRows && summary.nodeTypeRows.length > 0) {
    out.push('\n--- PER-NODE-TYPE BREAKDOWN ---');
    out.push(formatTable(
      ['Node Type', 'Fights', 'Deaths', 'Die%', 'Clr%', '1-Shot%', 'AvgTurns', 'MedOverkill', 'P90Overkill'],
      summary.nodeTypeRows.map(n => [
        n.key, n.fights, n.deaths, `${n.diePct.toFixed(1)}%`, `${n.clearPct.toFixed(1)}%`,
        `${n.oneShotPct.toFixed(1)}%`, n.avgTurns.toFixed(2), `${n.medOverkill.toFixed(2)}x`, `${n.p90Overkill.toFixed(2)}x`
      ]),
      ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
    ));
  }

  if (summary.anomalyRows && summary.anomalyRows.length > 0) {
    out.push('\n--- PER-ANOMALY BREAKDOWN ---');
    out.push(formatTable(
      ['Anomaly', 'Fights', 'Deaths', 'Die%', 'Clr%', '1-Shot%', 'AvgTurns', 'MedOverkill', 'P90Overkill'],
      summary.anomalyRows.map(a => [
        a.key, a.fights, a.deaths, `${a.diePct.toFixed(1)}%`, `${a.clearPct.toFixed(1)}%`,
        `${a.oneShotPct.toFixed(1)}%`, a.avgTurns.toFixed(2), `${a.medOverkill.toFixed(2)}x`, `${a.p90Overkill.toFixed(2)}x`
      ]),
      ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
    ));
  }

  if (summary.bossRows && summary.bossRows.length > 0) {
    out.push('\n--- PER-BOSS DIFFICULTY BREAKDOWN (Sorted by Player Death %) ---');
    out.push(formatTable(
      ['Boss', 'Fights', 'Deaths', 'Die%', 'Clr%', '1-Shot%', 'AvgTurns', 'AvgSec', 'MedOverkill', 'P90Overkill'],
      summary.bossRows.map(b => [
        b.name,
        b.fights,
        b.deaths,
        `${b.diePct.toFixed(1)}%`,
        `${b.clearPct.toFixed(1)}%`,
        `${b.oneShotPct.toFixed(1)}%`,
        b.avgTurns.toFixed(2),
        b.avgSector.toFixed(2),
        `${b.medOverkill.toFixed(2)}x`,
        `${b.p90Overkill.toFixed(2)}x`
      ]),
      ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
    ));
  }

  out.push('\n--- AI SYNERGY PROOF (Does the bot play to its Coins?) ---');
  out.push(`  90° Bend Rate:       ${sp.bendRateWithCornerstonePct.toFixed(1)}% WITH Cornerstone Cent  vs  ${sp.bendRateWithoutCornerstonePct.toFixed(1)}% without`);
  out.push(`  All-Fives Hit Rate:  ${sp.allFivesRateWithNickelPct.toFixed(1)}% WITH Nickel of Fives   vs  ${sp.allFivesRateWithoutNickelPct.toFixed(1)}% without`);
  out.push(`  Closed Loops / Wave: ${sp.loopsPerWaveWithLoopCoin.toFixed(2)} WITH Loop Coins       vs  ${sp.loopsPerWaveWithoutLoopCoin.toFixed(2)} without`);
  out.push(`  Arm Ends / Wave:     ${sp.armEndsWithSprawler.toFixed(2)} WITH Sprawler Compass vs  ${sp.armEndsWithoutSprawler.toFixed(2)} without`);
  out.push(`  Discards / Node:     ${sp.discardsPerNodeWithScrappy.toFixed(2)} WITH Scrappy Slug     vs  ${sp.discardsPerNodeWithoutScrappy.toFixed(2)} without`);

  out.push('\n--- RARITY TIER BENCHMARKS ---');
  out.push(formatTable(
    ['Rarity', 'Coins', 'AvgShare%', 'AvgNodesAfter', 'AvgWin%', 'AvgSector'],
    ['Common', 'Uncommon', 'Rare'].map(r => {
      const s = summary.rarityStats[r];
      return [r, s.count, `${s.avgScoreSharePct.toFixed(1)}%`, s.avgNodesAfter.toFixed(2), `${s.avgWinRatePct.toFixed(1)}%`, s.avgSector.toFixed(2)];
    }),
    ['l', 'r', 'r', 'r', 'r', 'r']
  ));

  out.push('\n--- COIN BALANCE TABLE (Sorted by Rarity, then Wave Score Share %) ---');
  const rarOrder = { Common: 0, Uncommon: 1, Rare: 2 };
  const sortedCoins = [...summary.coinRows].sort((a, b) =>
    (rarOrder[a.rarity] - rarOrder[b.rarity]) || (b.scoreSharePct - a.scoreSharePct)
  );
  out.push(formatTable(
    ['Coin', 'Rar', '$', 'Runs', 'Pick%', 'Trig/W', 'Pips/W', '+M/W', 'xM/W', '$/W', 'Share%', 'Nodes+', 'Win%', 'Flag'],
    sortedCoins.map(c => [
      c.name,
      c.rarity[0],
      c.cost,
      c.runsOwned,
      `${c.pickRatePct.toFixed(0)}%`,
      c.triggersPerWave.toFixed(2),
      c.pipsPerWave.toFixed(1),
      c.multPerWave.toFixed(1),
      `${c.geoXMultPerWave.toFixed(2)}x`,
      `$${c.moneyPerWave.toFixed(2)}`,
      `${c.scoreSharePct.toFixed(1)}%`,
      c.avgNodesAfter.toFixed(1),
      `${c.winRatePct.toFixed(0)}%`,
      c.flag
    ]),
    ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'l']
  ));

  const flagged = sortedCoins.filter(c => c.flag && c.flag !== 'LOW_N');
  if (flagged.length > 0) {
    out.push('\n--- FLAGGED COIN OUTLIERS ---');
    for (const c of flagged) {
      out.push(`  [${c.flag}] ${c.name} (${c.rarity}, $${c.cost}): Share ${c.scoreSharePct.toFixed(1)}% (${c.shareVsRarity >= 0 ? '+' : ''}${c.shareVsRarity.toFixed(1)}% vs ${c.rarity} avg), Nodes+ ${c.avgNodesAfter.toFixed(2)} (${c.nodesVsRarity >= 0 ? '+' : ''}${c.nodesVsRarity.toFixed(2)}), $/W $${c.moneyPerWave.toFixed(2)}, Win ${c.winRatePct.toFixed(1)}%`);
    }
  }

  out.push('\n--- TILE ENHANCEMENTS & PIP TYPES ---');
  out.push(formatTable(
    ['Enhancement', 'Acq', 'Placed', 'Waves', 'Shatter', 'Share%', 'AvgSec', 'Win%'],
    summary.enhRows.filter(e => e.id !== 'none').sort((a, b) => b.scoreSharePct - a.scoreSharePct).map(e => [
      e.id, e.acquired, e.placed, e.wavesScored, e.shatters,
      `${e.scoreSharePct.toFixed(1)}%`, e.avgSector.toFixed(2), `${e.winRatePct.toFixed(1)}%`
    ]),
    ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
  ));
  out.push('');
  out.push(formatTable(
    ['Pip Type', 'Acq', 'Placed', 'Waves', '$/W', '+M/W', 'xM/W', 'Share%', 'AvgSec', 'Win%'],
    summary.pipTypeRows.filter(p => p.id !== 'none').sort((a, b) => b.scoreSharePct - a.scoreSharePct).map(p => [
      p.id, p.acquired, p.placed, p.wavesScored, `$${p.moneyPerWave.toFixed(2)}`,
      p.multPerWave.toFixed(1), `${p.geoXMultPerWave.toFixed(2)}x`,
      `${p.scoreSharePct.toFixed(1)}%`, p.avgSector.toFixed(2), `${p.winRatePct.toFixed(1)}%`
    ]),
    ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
  ));

  out.push('\n--- COIN MODIFIERS ---');
  out.push(formatTable(
    ['Modifier', '$', 'Applied', 'Shatter', 'Runs', 'Nodes+', 'AvgSec', 'Win%'],
    summary.modRows.sort((a, b) => b.avgNodesAfter - a.avgNodesAfter).map(m => [
      m.name, m.cost, m.applied, m.shatters, m.runsUsed,
      m.avgNodesAfter.toFixed(2), m.avgSector.toFixed(2), `${m.winRatePct.toFixed(1)}%`
    ]),
    ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
  ));

  out.push('\n--- PIP VALUE PERFORMANCE (0..9 & Wild ★) ---');
  out.push(formatTable(
    ['Pip', 'Drawn', 'Placed', 'Play%', 'Discarded', 'CoinTrigs/W'],
    summary.pipRows.map(p => [
      p.key, p.drawn, p.placed, `${p.playRatePct.toFixed(1)}%`, p.discarded, p.triggersPerWave.toFixed(2)
    ]),
    ['l', 'r', 'r', 'r', 'r', 'r']
  ));

  out.push('\n--- TOP 12 & BOTTOM 8 TILE FACES (by Wave Score Share %) ---');
  const topTiles = summary.tileRows.filter(t => t.placed >= 20).slice(0, 12);
  const botTiles = summary.tileRows.filter(t => t.placed >= 20).slice(-8);
  const showTiles = [...topTiles, ...botTiles.filter(b => !topTiles.includes(b))];
  out.push(formatTable(
    ['Tile', 'Drawn', 'Placed', 'Play%', 'Bend%', 'End%', 'Loop%', 'Trigs/W', 'Share%'],
    showTiles.map(t => [
      t.key, t.drawn, t.placed, `${t.playRatePct.toFixed(0)}%`, `${t.bentPct.toFixed(0)}%`,
      `${t.armEndPct.toFixed(0)}%`, `${t.loopPct.toFixed(1)}%`, t.triggersPerWave.toFixed(2), `${t.scoreSharePct.toFixed(1)}%`
    ]),
    ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
  ));

  return out.join('\n');
}

function toCSV(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
}

function writeReportFiles(outDir, summary, consoleText, sweepRows = null) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ summary, sweepRows }, null, 2), 'utf8');
  fs.writeFileSync(path.join(outDir, 'report.txt'), consoleText + '\n', 'utf8');

  // Coins CSV
  const coinHeaders = ['id', 'name', 'rarity', 'cost', 'offered', 'bought', 'pickRatePct', 'runsOwned', 'winRatePct', 'avgSector', 'avgNodesAfter', 'triggersPerWave', 'headsPct', 'tailsPct', 'bothPct', 'pipsPerWave', 'multPerWave', 'geoXMultPerWave', 'moneyPerWave', 'effScorePerWave', 'scoreSharePct', 'shareVsRarity', 'nodesVsRarity', 'flag'];
  const coinCsv = toCSV(coinHeaders, summary.coinRows.map(c => coinHeaders.map(h => typeof c[h] === 'number' ? Number(c[h].toFixed(3)) : c[h])));
  fs.writeFileSync(path.join(outDir, 'coins.csv'), coinCsv, 'utf8');

  // Tiles CSV
  const tileHeaders = ['key', 'drawn', 'placed', 'playRatePct', 'discarded', 'bentPct', 'armEndPct', 'loopPct', 'avgRing', 'triggersPerWave', 'scoreSharePct'];
  const tileCsv = toCSV(tileHeaders, summary.tileRows.map(t => tileHeaders.map(h => typeof t[h] === 'number' ? Number(t[h].toFixed(3)) : t[h])));
  fs.writeFileSync(path.join(outDir, 'tiles.csv'), tileCsv, 'utf8');

  // Sweep CSV if present
  if (sweepRows && sweepRows.length > 0) {
    const swHeaders = ['id', 'name', 'rarity', 'cost', 'runs', 'winRatePct', 'avgSector', 'avgNodesCleared', 'avgPeakWaveScore', 'triggersPerWave', 'scoreSharePct', 'moneyPerWave'];
    const swCsv = toCSV(swHeaders, sweepRows.map(r => swHeaders.map(h => typeof r[h] === 'number' ? Number(r[h].toFixed(3)) : r[h])));
    fs.writeFileSync(path.join(outDir, 'coin_sweep.csv'), swCsv, 'utf8');
  }
}

module.exports = { BalanceTelemetry, formatConsoleReport, writeReportFiles, formatTable };
