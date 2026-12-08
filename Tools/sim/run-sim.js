#!/usr/bin/env node
'use strict';

const path = require('path');
const { createHeadlessEngine, verifyScoringParity } = require('./engine');
const { playNodeEncounter } = require('./ai-board');
const { resolvePendingForge, runShopPhase, chooseNextMapNode, optimizeCoinOrder } = require('./ai-macro');
const { BalanceTelemetry, formatConsoleReport, writeReportFiles, formatTable } = require('./stats');

function parseArgs(argv) {
  const args = {
    runs: 300,
    maxSector: 8,
    mode: 'smart',
    strategy: 'default',
    rainbowStart: 0,
    seed: 42,
    sweepCoins: 0,
    forceCoin: null,
    verifyParity: false,
    outDir: path.resolve(__dirname, 'reports'),
    quiet: false
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--runs' && argv[i + 1]) args.runs = Math.max(1, parseInt(argv[++i], 10) || 300);
    else if (a === '--max-sector' && argv[i + 1]) args.maxSector = Math.max(1, parseInt(argv[++i], 10) || 8);
    else if (a === '--mode' && argv[i + 1]) args.mode = argv[++i];
    else if (a === '--strategy' && argv[i + 1]) args.strategy = argv[++i];
    else if (a === '--rainbow-start' && argv[i + 1]) args.rainbowStart = Math.max(0, parseInt(argv[++i], 10) || 0);
    else if (a === '--seed' && argv[i + 1]) args.seed = parseInt(argv[++i], 10);
    else if (a === '--sweep-coins' && argv[i + 1]) args.sweepCoins = Math.max(0, parseInt(argv[++i], 10) || 0);
    else if (a === '--force-coin' && argv[i + 1]) args.forceCoin = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
    else if (a === '--verify-parity') args.verifyParity = true;
    else if (a === '--quiet') args.quiet = true;
    else if (a === '--help' || a === '-h') {
      console.log(`
Domino Roguelike Headless Balance Simulator

Usage:
  node Tools/sim/run-sim.js [options]

Options:
  --runs <N>            Full runs to simulate (default: 300)
  --max-sector <S>      Target sector boss to win a run (default: 8)
  --mode <M>            AI mode: smart | explore | random (default: smart)
  --strategy <S>        Build focus: default | rainbow (default: default)
  --rainbow-start <N>   Pre-paint N tiles Rainbow at run start (starting with 3-3 & 3-x)
  --sweep-coins <K>     Controlled Coin Spotlight Sweep: K runs starting with EACH coin
  --force-coin <id>     Start every run with 1 copy of coin <id>
  --seed <N>            Deterministic PRNG seed (default: 42)
  --verify-parity       Verify 100% scoring parity with js/scoring.js before simulating
  --out <dir>           Output directory for JSON/TXT/CSV reports (default: Tools/sim/reports)
  --quiet               Suppress progress output
`);
      process.exit(0);
    }
  }
  return args;
}

function makeRunCoinBias(engine, mode) {
  if (mode === 'random') return null;
  const spread = mode === 'explore' ? 0.55 : 0.22;
  const bias = {};
  for (const c of engine.sim.COIN_POOL) {
    bias[c.id] = (1 - spread) + engine.random() * (spread * 2);
  }
  return bias;
}

function simulateOneRun(engine, telemetry, opts) {
  telemetry.beginRun();
  engine.sim.startNewRun();
  const st = engine.sim.state;

  // Optional starter coin for controlled Spotlight Sweep or --force-coin
  if (opts.starterCoinId) {
    const tpl = engine.sim.COIN_POOL.find(c => c.id === opts.starterCoinId);
    if (tpl) {
      const cloned = engine.sim.cloneCoin(tpl);
      st.coins.push(cloned);
      telemetry.recordCoinBought(cloned, 0);
    }
  }

  // Optional starter Rainbow tiles (starting with 3-3 anchor + 3-x connectors!)
  if (opts.rainbowStart > 0) {
    const sortedBag = [...st.masterBag].sort((a, b) => {
      const score = (t) => (t.pipA === 3 && t.pipB === 3 ? 100 : (t.pipA === 3 || t.pipB === 3 ? 50 : 0) + t.pipA + t.pipB);
      return score(b) - score(a);
    });
    for (let k = 0; k < Math.min(opts.rainbowStart, sortedBag.length); k++) {
      sortedBag[k].pipType = 'rainbow';
      telemetry.recordUpgradeAcquired('pipType', 'rainbow');
    }
    // Re-start node 0 so the base tile & opening hand reflect pre-painted Rainbow tiles!
    engine.sim.startNodeEncounter(st.map.nodes[0]);
  }

  const coinBias = makeRunCoinBias(engine, opts.mode);
  const shopOpts = { mode: opts.mode, strategy: opts.strategy || 'default', coinBias, forceCoinId: opts.starterCoinId || null };
  const maxNodesGuard = opts.maxSector * 30;

  for (let step = 0; step < maxNodesGuard; step++) {
    optimizeCoinOrder(st);
    const res = playNodeEncounter(engine, telemetry, opts.mode, opts.strategy || 'default');
    telemetry.recordNodeComplete(st, res.won);

    if (!res.won) {
      telemetry.endRun({
        won: false,
        sectorReached: st.sector,
        nodesCleared: st.nodesCleared,
        finalMoney: st.money,
        deathNode: st.activeNode
      });
      return { won: false, sectorReached: st.sector, nodesCleared: st.nodesCleared };
    }

    // Resolve any pending Master Forge loop treasure
    resolvePendingForge(engine, telemetry, opts.mode, shopOpts);

    // Check if Sector Boss was defeated
    if (st.map.bossCleared) {
      if (st.sector >= opts.maxSector) {
        telemetry.endRun({
          won: true,
          sectorReached: st.sector,
          nodesCleared: st.nodesCleared,
          finalMoney: st.money,
          deathNode: null
        });
        return { won: true, sectorReached: st.sector, nodesCleared: st.nodesCleared };
      }

      // Visit Boutique Shop before entering next sector
      runShopPhase(engine, telemetry, shopOpts);

      // Advance to next sector
      st.sector++;
      st.sectorNodesCleared = 0;
      st.map = engine.sim.generateSectorMap(st.sector);
      engine.sim.rollSectorStampCard();
      engine.sim.startNodeEncounter(st.map.nodes[0]);
      continue;
    }

    // Visit Boutique Shop after standard/surge/anomaly/curse node clear
    runShopPhase(engine, telemetry, shopOpts);

    // Navigate Metro Web to next unlocked node
    const nextNode = chooseNextMapNode(engine, opts.mode);
    if (!nextNode) {
      // Fallback: if all nodes somehow cleared without boss flag, treat as sector clear
      telemetry.endRun({
        won: st.sector >= opts.maxSector,
        sectorReached: st.sector,
        nodesCleared: st.nodesCleared,
        finalMoney: st.money,
        deathNode: null
      });
      return { won: st.sector >= opts.maxSector, sectorReached: st.sector, nodesCleared: st.nodesCleared };
    }
    engine.sim.startNodeEncounter(nextNode);
  }

  telemetry.endRun({
    won: false,
    sectorReached: st.sector,
    nodesCleared: st.nodesCleared,
    finalMoney: st.money,
    deathNode: st.activeNode
  });
  return { won: false, sectorReached: st.sector, nodesCleared: st.nodesCleared };
}

async function runCoinSpotlightSweep(engine, runsPerCoin, maxSector, mode, baseSeed, quiet) {
  const results = [];
  const allCoins = engine.sim.COIN_POOL;
  if (!quiet) {
    console.log(`\nRunning Controlled Coin Spotlight Sweep (${runsPerCoin} runs × ${allCoins.length} coins = ${runsPerCoin * allCoins.length} runs)...`);
  }

  for (let ci = 0; ci < allCoins.length; ci++) {
    const coin = allCoins[ci];
    const tel = new BalanceTelemetry(engine.gameDataRaw);
    for (let r = 0; r < runsPerCoin; r++) {
      engine.setSeed(baseSeed + 500000 + ci * 10000 + r * 31);
      simulateOneRun(engine, tel, { maxSector, mode, starterCoinId: coin.id });
    }
    const sum = tel.buildSummary();
    const coinRow = sum.coinRows.find(c => c.id === coin.id);
    results.push({
      id: coin.id,
      name: coin.name,
      rarity: coin.rarity,
      cost: coin.cost,
      runs: runsPerCoin,
      winRatePct: sum.overall.winRatePct,
      avgSector: sum.overall.avgSector,
      avgNodesCleared: sum.overall.avgNodesCleared,
      avgPeakWaveScore: sum.overall.avgPeakWaveScore,
      triggersPerWave: coinRow ? coinRow.triggersPerWave : 0,
      scoreSharePct: coinRow ? coinRow.scoreSharePct : 0,
      moneyPerWave: coinRow ? coinRow.moneyPerWave : 0
    });
    if (!quiet && ((ci + 1) % 5 === 0 || ci === allCoins.length - 1)) {
      process.stdout.write(`  Swept ${ci + 1}/${allCoins.length} coins...\r`);
    }
  }
  if (!quiet) console.log('');
  return results;
}

function formatSweepTable(sweepRows) {
  const rarOrder = { Common: 0, Uncommon: 1, Rare: 2 };
  const sorted = [...sweepRows].sort((a, b) =>
    (rarOrder[a.rarity] - rarOrder[b.rarity]) || (b.avgNodesCleared - a.avgNodesCleared)
  );
  const lines = [];
  lines.push('\n==============================================================================');
  lines.push(' CONTROLLED COIN SPOTLIGHT SWEEP (Equal Start: 1 Free Copy of Each Coin)');
  lines.push('==============================================================================');

  // Rarity tier averages in controlled sweep
  const rarBench = [];
  for (const rar of ['Common', 'Uncommon', 'Rare']) {
    const grp = sorted.filter(r => r.rarity === rar);
    const n = Math.max(1, grp.length);
    rarBench.push([
      rar, grp.length,
      (grp.reduce((s, x) => s + x.avgSector, 0) / n).toFixed(2),
      (grp.reduce((s, x) => s + x.avgNodesCleared, 0) / n).toFixed(2),
      `${(grp.reduce((s, x) => s + x.winRatePct, 0) / n).toFixed(1)}%`,
      `${(grp.reduce((s, x) => s + x.scoreSharePct, 0) / n).toFixed(1)}%`
    ]);
  }
  lines.push(formatTable(['Rarity', 'Coins', 'AvgSec', 'AvgNodes', 'Win%', 'AvgShare%'], rarBench, ['l', 'r', 'r', 'r', 'r', 'r']));
  lines.push('');

  lines.push(formatTable(
    ['Coin', 'Rar', '$', 'AvgSec', 'AvgNodes', 'Win%', 'PeakWave', 'Trig/W', 'Share%', '$/W'],
    sorted.map(r => [
      r.name, r.rarity[0], r.cost,
      r.avgSector.toFixed(2),
      r.avgNodesCleared.toFixed(2),
      `${r.winRatePct.toFixed(1)}%`,
      Math.round(r.avgPeakWaveScore).toLocaleString(),
      r.triggersPerWave.toFixed(2),
      `${r.scoreSharePct.toFixed(1)}%`,
      `$${r.moneyPerWave.toFixed(2)}`
    ]),
    ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']
  ));

  // Overall Top 8 across all rarities (highlights Commons/Uncommons beating Rares!)
  lines.push('\n--- OVERALL TOP 10 STARTER COINS (ALL RARITIES RANKED BY AVG NODES CLEARED) ---');
  const overallTop = [...sweepRows].sort((a, b) => b.avgNodesCleared - a.avgNodesCleared).slice(0, 10);
  lines.push(formatTable(
    ['#', 'Coin', 'Rarity', '$', 'AvgNodes', 'AvgSec', 'Win%', 'Share%', '$/W'],
    overallTop.map((r, i) => [
      i + 1, r.name, r.rarity, r.cost,
      r.avgNodesCleared.toFixed(2), r.avgSector.toFixed(2),
      `${r.winRatePct.toFixed(1)}%`, `${r.scoreSharePct.toFixed(1)}%`, `$${r.moneyPerWave.toFixed(2)}`
    ]),
    ['r', 'l', 'l', 'r', 'r', 'r', 'r', 'r', 'r']
  ));

  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.verifyParity) {
    console.log('Verifying exact scoring parity against js/scoring.js (40 seeded boards)...');
    const parity = await verifyScoringParity(40);
    if (!parity.passed) {
      console.error('PARITY FAILED:', JSON.stringify(parity.mismatches.slice(0, 3), null, 2));
      process.exit(1);
    }
    console.log(`Parity PASSED: ${parity.trials}/${parity.trials} boards matched js/scoring.js bit-for-bit!`);
  }

  const engine = createHeadlessEngine({ seed: args.seed });
  await engine.ready;

  const telemetry = new BalanceTelemetry(engine.gameDataRaw);
  const t0 = Date.now();

  if (!args.quiet) {
    console.log(`Simulating ${args.runs} runs (mode=${args.mode}, maxSector=${args.maxSector}, seed=${args.seed}${args.forceCoin ? `, forceCoin=${args.forceCoin}` : ''})...`);
  }

  for (let i = 0; i < args.runs; i++) {
    engine.setSeed(args.seed + i * 9973);
    simulateOneRun(engine, telemetry, {
      maxSector: args.maxSector,
      mode: args.mode,
      strategy: args.strategy,
      rainbowStart: args.rainbowStart,
      starterCoinId: args.forceCoin
    });
    if (!args.quiet && ((i + 1) % 50 === 0 || i === args.runs - 1)) {
      const pct = (((i + 1) / args.runs) * 100).toFixed(0);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(`  Progress: ${i + 1}/${args.runs} (${pct}%) — ${sec}s\r`);
    }
  }
  if (!args.quiet) console.log('');

  const elapsedMs = Date.now() - t0;
  const summary = telemetry.buildSummary();
  let reportText = formatConsoleReport(summary, elapsedMs);

  let sweepRows = null;
  if (args.sweepCoins > 0) {
    sweepRows = await runCoinSpotlightSweep(engine, args.sweepCoins, args.maxSector, args.mode, args.seed, args.quiet);
    reportText += '\n' + formatSweepTable(sweepRows);
  }

  console.log('\n' + reportText);
  writeReportFiles(args.outDir, summary, reportText, sweepRows);
  if (!args.quiet) {
    console.log(`\nSaved detailed reports to: ${args.outDir} (report.txt, report.json, coins.csv, tiles.csv${sweepRows ? ', coin_sweep.csv' : ''})`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
