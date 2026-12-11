// === FRUTIGER METRO RUN WEB — GAMEPLAY FLOW, FOG OF WAR, BRIEFING & INPUTS ===
// Works with modular js/map-pieces.js, js/map-generator.js, and js/map-renderer.js.

let mapCam = {
  x: 0, y: 0, zoom: 1,
  dragging: false, minimapDrag: false,
  lastX: 0, lastY: 0, moved: false,
  tween: null
};
let selectedMapNodeId = null;
let selectedMapLoopId = null;
let hoveredMapNodeId = null;
let mapAnimId = null;

function getEffectiveHandSize() {
  const pen = (state.curses || []).filter(c => c.id === 'minus_hand').length;
  return Math.max(4, (state.handSize || 7) - pen);
}

function getEffectiveDiscards() {
  const pen = (state.curses || []).filter(c => c.id === 'minus_discard').length;
  return Math.max(0, (state.maxDiscards || 2) - pen);
}

function getEffectivePlacements(baseMax = 5) {
  const pen = (state.curses || []).filter(c => c.id === 'minus_placement').length;
  return Math.max(2, baseMax - pen);
}

function getEffectiveRerollBase() {
  const pen = (state.curses || []).filter(c => c.id === 'tax_reroll').length * 2;
  return (state.rerollBaseCost || 4) + pen;
}

// Front-loaded per-sector base target curve (tuned for ~2.1-2.4 avg turns) + 3.60x Boss gatekeeper
// Sector 1 uses a gentler 2,000 base with a smooth ramp from 1,450 Origin so early nodes aren't a wall for new players
const SECTOR_BASE_TARGETS = [2000, 12500, 38000, 95000, 225000, 520000, 1150000, 2500000];

function computeNodeTarget(sector, sectorDepthIdx, mult = 1.0, isBoss = false) {
  const sIdx = Math.max(1, sector || 1);
  const baseTarget = sIdx <= SECTOR_BASE_TARGETS.length
    ? SECTOR_BASE_TARGETS[sIdx - 1]
    : SECTOR_BASE_TARGETS[SECTOR_BASE_TARGETS.length - 1] * Math.pow(2.4, sIdx - SECTOR_BASE_TARGETS.length);
  const bossFlag = isBoss || Math.abs(mult - 1.72) < 0.001;
  const stepScale = bossFlag
    ? (1 + 0.04 * sectorDepthIdx)
    : (sIdx === 1 ? (0.72 + 0.12 * sectorDepthIdx) : (1 + 0.08 * sectorDepthIdx));
  const effectiveMult = bossFlag ? 3.60 : mult;
  const raw = baseTarget * stepScale * effectiveMult;
  return Math.round(raw / 50) * 50;
}

// === MAP VISION BONUS (Lantern Loonie + reusable for Stamp Cards / 50-50 Gambles) ===
function getMapVisionBonus() {
  const baseBonus = state?.mapVisionBonus || 0;
  const coinBonus = Array.isArray(state?.coins)
    ? state.coins.filter(c => c.id === 'lantern_loonie').length
    : 0;
  return baseBonus + coinBonus;
}

// === STELLARIS-STYLE FOG OF WAR (1-HOP UNLOCKED, 2+BONUS SCOUTED, BEYOND HIDDEN) ===
function computeNodeVisibility(map) {
  const vis = new Map();
  if (map._revealAllDebug) {
    for (const n of map.nodes) {
      vis.set(n.id, { state: n.conquered ? 'conquered' : 'unlocked', dist: n.conquered ? 0 : 1 });
    }
    return vis;
  }

  const scoutDepth = 2 + getMapVisionBonus();
  const adj = new Map();
  for (const n of map.nodes) adj.set(n.id, []);
  for (const [a, b] of map.edges) {
    if (adj.has(a) && adj.has(b)) {
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
  }

  const conquered = map.nodes.filter(n => n.conquered);
  if (conquered.length === 0) {
    const dist = new Map([[0, 0]]);
    const q = [0];
    while (q.length > 0) {
      const cur = q.shift();
      const d = dist.get(cur);
      for (const nb of (adj.get(cur) || [])) {
        if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
      }
    }
    for (const n of map.nodes) {
      const d = dist.has(n.id) ? dist.get(n.id) : 99;
      if (d === 0) vis.set(n.id, { state: 'unlocked', dist: 0 });
      else if (d <= scoutDepth - 1) vis.set(n.id, { state: 'scouted', dist: d });
      else vis.set(n.id, { state: 'hidden', dist: d });
    }
    return vis;
  }

  const dist = new Map();
  const q = [];
  for (const c of conquered) { dist.set(c.id, 0); q.push(c.id); }
  while (q.length > 0) {
    const cur = q.shift();
    const d = dist.get(cur);
    for (const nb of (adj.get(cur) || [])) {
      if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
    }
  }

  for (const n of map.nodes) {
    const d = dist.has(n.id) ? dist.get(n.id) : 99;
    if (d === 0) vis.set(n.id, { state: 'conquered', dist: 0 });
    else if (d === 1) vis.set(n.id, { state: 'unlocked', dist: 1 });
    else if (d <= scoutDepth) vis.set(n.id, { state: 'scouted', dist: d });
    else vis.set(n.id, { state: 'hidden', dist: d });
  }
  return vis;
}

// === CAMERA NAVIGATION HELPERS (ORIGIN, FIT WEB, ZOOM) ===
function panMapTo(wx, wy, targetZoom = null) {
  const minZ = typeof getMapMinZoom === 'function' ? getMapMinZoom() : 0.35;
  const z = targetZoom === null ? mapCam.zoom : Math.max(minZ, Math.min(1.85, targetZoom));
  mapCam.tween = { x: -wx * z, y: -wy * z, zoom: z };
}

window.centerMapOrigin = () => {
  const z = (typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && MobilePlatform.isCompactLayout())
    ? MobilePlatform.getMapInitialZoom()
    : 0.95;
  panMapTo(0, 0, z);
};

window.fitMapToDiscovered = () => {
  if (!state.map) return;
  const mc = document.getElementById('map-canvas');
  if (!mc) return;
  const vis = computeNodeVisibility(state.map);
  const visibleNodes = state.map.nodes.filter(n => vis.get(n.id)?.state !== 'hidden');
  const pool = visibleNodes.length > 1 ? visibleNodes : state.map.nodes;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of pool) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }
  const spanX = Math.max(280, (maxX - minX) + 190);
  const spanY = Math.max(240, (maxY - minY) + 220);
  const availW = Math.max(280, mc.width - 90);
  const availH = Math.max(220, mc.height - 210);
  const minZ = typeof getMapMinZoom === 'function' ? getMapMinZoom() : 0.22;
  const z = Math.max(minZ, Math.min(1.12, Math.min(availW / spanX, availH / spanY)));
  // Offset slightly below the floating top Sector bar so top stations never tuck behind it
  mapCam.tween = {
    x: -((minX + maxX) / 2) * z,
    y: -((minY + maxY) / 2) * z + 26,
    zoom: z
  };
};

window.zoomMapBy = (factor) => {
  const minZ = typeof getMapMinZoom === 'function' ? getMapMinZoom() : 0.25;
  const nextZ = Math.max(minZ, Math.min(1.85, mapCam.zoom * factor));
  const ratio = nextZ / mapCam.zoom;
  mapCam.tween = null;
  mapCam.x *= ratio;
  mapCam.y *= ratio;
  mapCam.zoom = nextZ;
};

// === TREASURE & REWARD APPLICATION ===
function applyTreasureReward(treasure) {
  if (treasure.id === 'sanctuary') {
    if (state.curses.length > 0) {
      const removed = state.curses.shift();
      return `Cleansed Curse: ${removed.name} (${removed.short})!`;
    }
    state.money += 12;
    return 'Uncursed Blessing: +$12!';
  }
  if (treasure.id === 'stamp_vault') {
    const res = awardStamp(1);
    if (res.awarded > 0) {
      state.money += 6;
      if (res.completedNow && res.reward) {
        const nextCard = promoteQueuedStampCard();
        return {
          text: nextCard
            ? `+1 Free Stamp (${res.newStamps}/${res.needed}) & +$6! Queued card now active: ${nextCard.reward.name}.`
            : `+1 Free Stamp (${res.newStamps}/${res.needed}) & +$6!`,
          stampCompletedReward: res.reward
        };
      }
      return `+1 Free Stamp (${res.newStamps}/${res.needed} toward ${res.reward?.name || 'Prize'}) & +$6!`;
    }
    state.money += 12;
    return 'Stamp Card Full Bonus: +$12!';
  }
  if (treasure.id === 'extra_stamp_card') {
    const res = addBonusStampCard();
    if (!res.ok) {
      state.money += 14;
      return 'All Stamp Card Prizes Owned/Queued: +$14!';
    }
    if (res.mode === 'replaced') {
      return `New Stamp Card active: ${res.card.reward.name} (${res.card.reward.desc})!`;
    }
    return `Bonus Stamp Card queued behind active card: ${res.card.reward.name} (${res.queueLength} waiting · persists across sectors)!`;
  }
  if (treasure.id === 'anchor_boost') {
    const bp = state.baseTilePip ?? 3;
    if (bp < 7) {
      const next = Math.min(7, bp + 1);
      state.baseTilePip = next;
      return next === 7
        ? `Starting Tile upgraded: ${bp}-${bp} → 7-7! Lucky 7-7 Anchor active (bridges to 6, 7, or ★)!`
        : `Starting Tile upgraded: ${bp}-${bp} → ${next}-${next}! All future nodes open on a ${next}-${next} Double.`;
    }
    state.money += 18;
    return 'Starting Tile already maxed at 7-7! Rare Vault Bonus: +$18!';
  }
  if (treasure.id === 'vault_coin') {
    if (state.coins.length < state.maxCoinSlots) {
      const rares = pickEligibleCoins(1);
      const preMods = ['weighted', 'weighted_tails', 'magnetic', 'polarized'];
      const mod = preMods[Math.floor(Math.random() * preMods.length)];
      if (rares.length > 0) {
        state.coins.push(cloneCoin(rares[0], mod));
        return `Found Modified Coin: ${rares[0].name} (${mod.replace('_', ' ').toUpperCase()})!`;
      }
    }
    state.money += 12;
    return 'Vault Gold: +$12!';
  }
  if (treasure.id === 'forge') {
    if (!state.pendingForge) state.pendingForge = { sessions: [] };
    if (!Array.isArray(state.pendingForge.sessions)) state.pendingForge.sessions = [];
    const sess = typeof createMasterForgeSession === 'function' ? createMasterForgeSession() : null;
    if (sess) state.pendingForge.sessions.push(sess);
    state.money += 6;
    return `Tile Forge unlocked! +$6 & 2 random tiles ready to swap parts on the anvil.`;
  }
  return '+$10!';
}

// === PLAYER-CONTROLLED VICTORY & PAYOUT FLOW ===
function showVictoryDock() {
  document.body.classList.add('victory-ready');
  const dock = document.getElementById('victory-dock');
  if (dock) dock.classList.add('show');
}

function hideVictoryDock() {
  document.body.classList.remove('victory-ready');
  const dock = document.getElementById('victory-dock');
  if (dock) dock.classList.remove('show');
}

function resolveNodeVictory() {
  const node = state.activeNode;
  if (!node) return;
  node.conquered = true;
  state.nodesCleared = (state.nodesCleared || 0) + 1;
  state.sectorNodesCleared = (state.sectorNodesCleared || 0) + 1;

  // Payout breakdown
  const clearPay = node.payout || 4;
  const maxTurns = node.anomaly?.id === 'short_fuse' ? 2 : 3;
  const unusedTurns = Math.max(0, maxTurns - state.turn);
  const earlyPay = unusedTurns * 2;
  const preNodeBank = typeof state.nodeStartMoney === 'number' ? state.nodeStartMoney : state.money;
  const interestStep = state.interestStep || 10;
  const interest = Math.min(state.interestCap, Math.floor(preNodeBank / interestStep));
  const totalPay = clearPay + earlyPay + interest;
  state.money += totalPay;

  // Attach Curse if Curse Gate
  let gainedCurse = null;
  if (node.curse) {
    state.curses.push({ ...node.curse });
    gainedCurse = node.curse;
  }

  // Check Loop-Pocket Treasures
  state.pendingForge = null;
  const unlockedRewards = [];
  for (const lp of state.map.loops) {
    if (!lp.claimed && lp.nodeIds.every(id => state.map.nodes[id].conquered)) {
      lp.claimed = true;
      const tr = typeof getTreasureDef === 'function' ? getTreasureDef(lp.treasure) : lp.treasure;
      const trIconHtml = typeof getTreasureIconHtml === 'function' ? getTreasureIconHtml(tr, 16) : (tr?.icon || '');
      const result = applyTreasureReward(tr);
      const msg = typeof result === 'string' ? result : result.text;
      unlockedRewards.push({
        title: `${trIconHtml} LOOP TREASURE: ${tr.name.toUpperCase()}`,
        detail: msg,
        isForge: tr.id === 'forge'
      });
      if (result && typeof result === 'object' && result.stampCompletedReward) {
        const sr = result.stampCompletedReward;
        unlockedRewards.push({
          title: `★ STAMP CARD COMPLETE: ${sr.name.toUpperCase()}! ★`,
          detail: sr.desc
        });
      }
    }
  }

  // Check Multi-Loop Districts
  for (const dist of state.map.districts) {
    if (!dist.claimed && dist.loopIds.every(lid => state.map.loops.find(l => l.id === lid)?.claimed)) {
      dist.claimed = true;
      state.money += 18;
      let cleanseTxt = '';
      if (state.curses.length > 0) {
        const rem = state.curses.shift();
        cleanseTxt = ` Cleansed ${rem.name}!`;
      }
      unlockedRewards.push({
        title: `★ DISTRICT COMPLETE: ${dist.name.toUpperCase()} ★`,
        detail: `+$18 Grand Jackpot!${cleanseTxt}`
      });
    }
  }

  // Check Sector Boss Clear
  const bossCleared = node.type === 'boss';
  if (bossCleared) state.map.bossCleared = true;

  // Refresh Shop stock after every node clear
  refreshShopStock();
  state.shopFresh = true;

  state.lastPayout = {
    nodeName: node.name,
    clearPay, earlyPay, interest, totalPay,
    gainedCurse, unlockedRewards, bossCleared
  };

  showVictoryDock();
  if (typeof RunSave !== 'undefined') RunSave.save('victory_dock');
}

let payoutTallyToken = 0;

window.openPayoutScreen = (skipTally = false) => {
  hideVictoryDock();
  const p = state.lastPayout;
  if (!p) { openMapScreen(); return; }
  const myToken = ++payoutTallyToken;
  const startBank = Math.max(0, state.money - p.totalPay);
  const forgeSessions = state.pendingForge?.sessions || [];
  const forgeRemaining = forgeSessions.filter(s => s.status === 'pending').length;
  const forgeForged = forgeSessions.filter(s => s.status === 'forged');
  const forgeSkipped = forgeSessions.filter(s => s.status === 'skipped').length;
  document.body.classList.add('in-shop');
  const modal = document.getElementById('modal-body');
  modal.innerHTML = `
    <div class="payout-modal-card">
      <div class="shop-title" style="font-size:26px;text-align:center;">
        ${p.bossCleared ? `★ SECTOR ${state.sector} BOSS DEFEATED! ★` : `★ NODE CLEARED: ${p.nodeName.toUpperCase()} ★`}
      </div>
      <div class="payout-lines">
        <div id="pl-clear" class="payout-line ${skipTally ? 'shown' : ''}"><span>Node Clear Reward</span><strong id="pv-clear">+$${skipTally ? p.clearPay : 0}</strong></div>
        <div id="pl-early" class="payout-line ${skipTally ? 'shown' : ''}"><span>Early Clear Bonus</span><strong id="pv-early">+$${skipTally ? p.earlyPay : 0}</strong></div>
        <div id="pl-int" class="payout-line ${skipTally ? 'shown' : ''}"><span>Bank Interest (+$1/$${state.interestStep || 10}, cap $${state.interestCap})</span><strong id="pv-int">+$${skipTally ? p.interest : 0}</strong></div>
        <div id="pl-total" class="payout-line total ${skipTally ? 'shown' : ''}">
          <span>TOTAL EARNED (Bank: $<span id="pv-bank">${skipTally ? state.money : startBank}</span>)</span>
          <strong id="pv-total">+$${skipTally ? p.totalPay : 0}</strong>
        </div>
      </div>

      ${p.gainedCurse ? `
        <div class="reward-banner-box curse-box payout-extra ${skipTally ? 'shown' : ''}">
          <div style="font-size:13px;font-weight:900;color:#ff8aa6;">☠ CURSE ATTACHED: ${p.gainedCurse.name.toUpperCase()} (${p.gainedCurse.short})</div>
          <div style="font-size:12px;color:#ffd9e2;">${p.gainedCurse.desc}</div>
        </div>
      ` : ''}

      ${p.unlockedRewards.map(r => {
        if (r.isForge) {
          const detailText = forgeRemaining > 0
            ? `+$6 earned! Swap pips, paint, materials & bars between 2 random tiles.`
            : forgeForged.length > 0
              ? `+$6 earned! Forged: ${forgeForged.map(s => s.resultLabel).filter(Boolean).join(' · ')}.`
              : `+$6 earned! Tile Forge skipped${forgeSkipped > 1 ? ` (${forgeSkipped})` : ''}.`;
          return `
            <div class="reward-banner-box payout-extra ${skipTally ? 'shown' : ''}">
              <div style="font-size:14px;font-weight:900;color:#ffe24a;">${r.title}</div>
              <div style="font-size:13px;font-weight:800;color:#fff;">${detailText}</div>
              ${forgeRemaining > 0
                ? `<button class="gold" style="margin-top:8px;padding:10px 18px;font-size:13px;" onclick="openMasterForgeScreen()">${typeof getTreasureIconHtml === 'function' ? getTreasureIconHtml({ id: 'forge' }, 16) : '💿'} OPEN TILE REMIX${forgeRemaining > 1 ? ` (${forgeRemaining})` : ''}</button>`
                : `<div style="margin-top:6px;font-size:11.5px;font-weight:900;color:#c6ff00;letter-spacing:0.05em;">✓ TILE REMIX COMPLETE</div>`
              }
            </div>
          `;
        }
        return `
          <div class="reward-banner-box payout-extra ${skipTally ? 'shown' : ''}">
            <div style="font-size:14px;font-weight:900;color:#ffe24a;">${r.title}</div>
            <div style="font-size:13px;font-weight:800;color:#fff;">${r.detail}</div>
          </div>
        `;
      }).join('')}

      <div class="payout-actions">
        <button class="purple" style="padding:14px;font-size:14px;" onclick="openShopFromMap()">★ BOUTIQUE SHOP (NEW STOCK!)</button>
        ${p.bossCleared
          ? `<button class="primary" style="padding:14px;font-size:14px;" onclick="enterNextSector()">★ ENTER SECTOR ${state.sector + 1} →</button>`
          : `<button class="primary" style="padding:14px;font-size:14px;" onclick="openMapScreen()">✦ RETURN TO METRO WEB →</button>`
        }
      </div>
    </div>
  `;
  document.getElementById('overlay').classList.add('show');
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
  renderCoins();
  if (typeof RunSave !== 'undefined') RunSave.save('payout');
  if (skipTally) return;

  (async function runPayoutTally() {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const popEl = (el) => {
      if (!el) return;
      el.classList.remove('tick-pop');
      void el.offsetWidth;
      el.classList.add('tick-pop');
    };
    const totalEl = document.getElementById('pv-total');
    const bankEl = document.getElementById('pv-bank');
    const totalRow = document.getElementById('pl-total');
    let runningTotal = 0;
    let tickStep = 0;

    const rows = [
      { rowId: 'pl-clear', valId: 'pv-clear', amount: p.clearPay },
      { rowId: 'pl-early', valId: 'pv-early', amount: p.earlyPay },
      { rowId: 'pl-int',   valId: 'pv-int',   amount: p.interest }
    ];

    if (totalRow) totalRow.classList.add('shown');
    await wait(160);

    for (const r of rows) {
      if (myToken !== payoutTallyToken) return;
      const rowEl = document.getElementById(r.rowId);
      const valEl = document.getElementById(r.valId);
      if (rowEl) rowEl.classList.add('shown');
      if (r.amount <= 0) {
        await wait(150);
        continue;
      }
      const stepDelay = Math.max(38, Math.min(95, Math.floor(320 / r.amount)));
      for (let k = 1; k <= r.amount; k++) {
        if (myToken !== payoutTallyToken) return;
        runningTotal++;
        if (valEl) { valEl.textContent = `+$${k}`; popEl(valEl); }
        if (totalEl) { totalEl.textContent = `+$${runningTotal}`; popEl(totalEl); }
        if (bankEl) bankEl.textContent = `${startBank + runningTotal}`;
        AudioFX.cashTick(tickStep++);
        await wait(stepDelay);
      }
      await wait(130);
    }

    if (myToken !== payoutTallyToken) return;
    if (totalEl) {
      totalEl.textContent = `+$${p.totalPay}`;
      totalEl.classList.add('slam');
    }
    if (bankEl) bankEl.textContent = `${state.money}`;
    AudioFX.scoreSlam();

    const extras = document.querySelectorAll('.payout-extra');
    for (const ex of extras) {
      if (myToken !== payoutTallyToken) return;
      await wait(160);
      ex.classList.add('shown');
      AudioFX.bagOpen();
    }
  })();
};

window.enterNextSector = () => {
  state.sector++;
  state.sectorNodesCleared = 0;
  state.map = generateSectorMap(state.sector);
  rollSectorStampCard();
  selectedMapNodeId = null;
  selectedMapLoopId = null;
  mapCam = {
    x: 0, y: 0, zoom: 1,
    dragging: false, minimapDrag: false,
    lastX: 0, lastY: 0, moved: false,
    tween: null
  };
  openMapScreen();
};

// === OPEN / CLOSE METRO WEB MAP SCREEN ===
window.openMapScreen = () => {
  payoutTallyToken++;
  hideVictoryDock();
  hideCoinTooltip();
  document.getElementById('overlay').classList.remove('show');
  document.body.classList.remove('in-shop', 'wave-active');
  document.body.classList.add('in-map');
  document.getElementById('map-screen').classList.add('show');
  syncTheme();

  selectedMapNodeId = null;
  selectedMapLoopId = null;
  hoveredMapNodeId = null;
  closeNodeBubble(true);

  updateMapHUD();
  resizeMapCanvas();
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && MobilePlatform.isCompactLayout() && mapCam.zoom === 1 && mapCam.x === 0 && mapCam.y === 0) {
    mapCam.zoom = MobilePlatform.getMapInitialZoom();
  }
  startMapLoop();
  if (typeof RunSave !== 'undefined') RunSave.save('map');
};

function closeMapScreen() {
  document.body.classList.remove('in-map');
  document.getElementById('map-screen').classList.remove('show');
  if (mapAnimId) { cancelAnimationFrame(mapAnimId); mapAnimId = null; }
}

function updateMapHUD() {
  const archName = state.map?.architecture?.name || 'Metro Web';
  const sectorEl = document.getElementById('map-sector-title');
  if (sectorEl) sectorEl.textContent = `★ SECTOR ${state.sector} · ${archName.toUpperCase()} ★`;

  const bankEl = document.getElementById('map-bank-pill');
  if (bankEl) bankEl.textContent = `$${state.money}`;

  const bagCountEl = document.getElementById('map-bag-count');
  if (bagCountEl) bagCountEl.textContent = String(state.masterBag.length);

  const shopBtn = document.getElementById('btn-map-shop');
  if (shopBtn) shopBtn.classList.toggle('has-fresh', !!state.shopFresh);

  const statsEl = document.getElementById('map-stats-row');
  if (statsEl) {
    const cleared = state.map.nodes.filter(n => n.conquered).length;
    const total = state.map.nodes.length;
    const scaleMult = state.map.scaleMultiplier || state.sector;
    const distDone = (state.map.districts || []).filter(d => d.claimed).length;
    const distTotal = (state.map.districts || []).length;
    const curseHtml = state.curses.map(c =>
      `<span class="map-chip curse" title="${c.desc}">☠ ${c.short}</span>`
    ).join('');
    promoteQueuedStampCard();
    const sc = state.stampCard;
    const queuedCards = Array.isArray(state.stampCardQueue) ? state.stampCardQueue : [];
    const queueSuffix = queuedCards.length > 0 ? ` (+${queuedCards.length} queued)` : '';
    const queueTip = queuedCards.length > 0
      ? ` | Waiting behind: ${queuedCards.map(q => q.reward?.name).filter(Boolean).join(', ')}`
      : '';
    const stampChipHtml = sc && sc.reward
      ? `<span class="map-chip" style="border-color:${sc.completed ? '#c6ff00' : '#ffd400'};color:${sc.completed ? '#c6ff00' : '#ffe24a'};" title="${sc.reward.name}: ${sc.reward.desc}${queueTip}">★ STAMPS ${sc.stamps}/${sc.needed}${sc.completed ? ' ✓' : ` · ${sc.reward.name}`}${queueSuffix}</span>`
      : '';
    const bp = state.baseTilePip ?? 3;
    const baseChipHtml = bp !== 3
      ? `<span class="map-chip" style="border-color:#00e5ff;color:#6ae2ff;">BASE: ${bp}-${bp}</span>`
      : '';
    const distChipHtml = distTotal > 0
      ? `<span class="map-chip line-chip" title="Clear all Loop Vaults on a colored Transit Line to claim its District Jackpot (+$18 & Cleanse 1 Curse)!">★ DISTRICTS: ${distDone}/${distTotal}</span>`
      : '';
    statsEl.innerHTML = `
      <span class="map-chip">NODES: ${cleared}/${total} (${scaleMult}×)</span>
      ${distChipHtml}
      <span class="map-chip">BAG: ${state.masterBag.length}</span>
      <span class="map-chip">HAND: ${getEffectiveHandSize()} · DISCARD: ${getEffectiveDiscards()}</span>
      ${baseChipHtml}
      ${stampChipHtml}
      ${curseHtml}
    `;
  }

  renderCoins();
  updateNodeBriefing();
}

let bubbleCloseTimer = null;

function positionNodeBubbleAt(wx, wy, radius = 36) {
  const card = document.getElementById('node-briefing');
  if (!card) return;
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && window.innerWidth <= 768) {
    card.classList.remove('side-left');
    card.style.left = '';
    card.style.top = '';
    return;
  }
  const p = mapWorldToScreen(wx, wy);
  const cardW = 312;
  const cardH = card.offsetHeight || 200;
  const gap = Math.max(22, radius * mapCam.zoom);

  let placeLeft = false;
  let left = p.x + gap;
  if (left + cardW > window.innerWidth - 16) {
    placeLeft = true;
    left = p.x - gap - cardW;
  }
  left = Math.max(14, Math.min(window.innerWidth - cardW - 14, left));
  let top = p.y - cardH / 2;
  top = Math.max(96, Math.min(window.innerHeight - cardH - 58, top));

  card.classList.toggle('side-left', placeLeft);
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function positionNodeBubble(node) {
  if (!node) return;
  positionNodeBubbleAt(node.x, node.y, node.type === 'boss' ? 44 : 36);
}

function closeNodeBubble(instant = false) {
  const card = document.getElementById('node-briefing');
  if (!card) return;
  if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
  if (instant || !card.classList.contains('pop-open')) {
    card.classList.remove('pop-open', 'pop-close');
    card.style.display = 'none';
    return;
  }
  AudioFX.popUp(false);
  card.classList.remove('pop-open');
  card.classList.add('pop-close');
  bubbleCloseTimer = setTimeout(() => {
    card.classList.remove('pop-close');
    card.style.display = 'none';
  }, 180);
}

function updateNodeBriefing(animatePop = false) {
  const card = document.getElementById('node-briefing');
  if (!card || !state.map) return;

  // Treasure Loop Pop-Up Bubble
  if (selectedMapLoopId !== null) {
    const lp = state.map.loops.find(l => l.id === selectedMapLoopId);
    if (!lp) { closeNodeBubble(true); return; }
    const doneCount = lp.nodeIds.filter(id => state.map.nodes[id].conquered).length;
    const lineDef = MapPieceRegistry.getLine(lp.lineId);
    const parentDist = (state.map.districts || []).find(d => d.loopIds.includes(lp.id));
    let distHtml = '';
    if (parentDist) {
      const distDone = parentDist.loopIds.filter(lid => state.map.loops.find(l => l.id === lid)?.claimed).length;
      distHtml = `
        <div class="nb-line-box" style="border-left-color:${parentDist.color || lineDef.color};">
          <div class="nb-line-title" style="color:${parentDist.color || lineDef.color};">★ ${parentDist.name} (${distDone}/${parentDist.loopIds.length} LOOPS)</div>
          <div class="nb-line-desc">${parentDist.claimed ? 'District Jackpot claimed ✓' : `Finish every loop in this district for ${parentDist.rewardText}`}</div>
        </div>
      `;
    }
    const tr = typeof getTreasureDef === 'function' ? getTreasureDef(lp.treasure) : lp.treasure;
    const trIconHtml = typeof getTreasureIconHtml === 'function' ? getTreasureIconHtml(tr, 20) : (tr?.icon || '');
    const rarity = tr?.rarity || 'common';
    const pillCls = rarity === 'rare' ? 'treasure-rare' : rarity === 'uncommon' ? 'treasure-uncommon' : 'boss';
    const pillLabel = rarity === 'rare' ? 'RARE VAULT' : rarity === 'uncommon' ? 'UNCOMMON VAULT' : 'LOOP VAULT';
    card.innerHTML = `
      <div class="nb-header">
        <span class="nb-type-pill ${pillCls}">${pillLabel}</span>
        <span style="font-size:10.5px;font-weight:900;color:${lp.claimed ? '#c6ff00' : '#ffd400'};">${lp.claimed ? 'CLAIMED ✓' : `${doneCount}/${lp.nodeIds.length} STOPS`}</span>
      </div>
      <div class="nb-name">${trIconHtml} ${tr.name}</div>
      <div class="nb-rule boss">${tr.desc}</div>
      ${distHtml}
      <div style="font-size:11px;font-weight:800;color:var(--muted);">
        ${lp.claimed ? 'Reward already collected.' : `Clear all ${lp.nodeIds.length} stations around this loop to claim.`}
      </div>
    `;
    if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
    card.style.display = 'flex';
    positionNodeBubbleAt(lp.cx, lp.cy, 40);
    if (animatePop) {
      card.classList.remove('pop-open', 'pop-close');
      void card.offsetWidth;
      card.classList.add('pop-open');
      AudioFX.popUp(true);
    }
    return;
  }

  if (selectedMapNodeId === null) {
    closeNodeBubble(!animatePop);
    return;
  }
  const vis = computeNodeVisibility(state.map);
  const node = state.map.nodes.find(n => n.id === selectedMapNodeId);
  if (!node || vis.get(node.id)?.state === 'hidden') {
    closeNodeBubble(true);
    return;
  }
  const st = vis.get(node.id).state;
  const target = computeNodeTarget(state.sector, state.sectorNodesCleared || 0, node.targetMult, node.type === 'boss');
  let ruleHtml = '';
  if (node.curse) ruleHtml = `<div class="nb-rule curse">☠ On clear: ${node.curse.desc}</div>`;
  else if (node.anomaly) ruleHtml = `<div class="nb-rule anomaly">✦ ${node.anomaly.desc}</div>`;
  else if (node.boss) ruleHtml = `<div class="nb-rule boss">♛ ${node.boss.desc}</div>`;
  else if (node.type === 'surge') ruleHtml = `<div class="nb-rule">⚡ ${Math.round(node.targetMult * 100)}% target score · bigger payout.</div>`;

  // Colored District / Boss Line badges on Station Briefing (skip generic white when colored lines exist)
  let linesHtml = '';
  if (node.lines && node.lines.length > 0) {
    const specialLines = node.lines.filter(l => l !== 'white');
    const displayLines = specialLines.length > 0 ? specialLines : ['white'];
    linesHtml = `
      <div class="nb-line-pills">
        ${displayLines.map(lid => {
          const ld = MapPieceRegistry.getLine(lid);
          return `<span class="nb-line-pill" style="border-color:${ld.color};color:${ld.color};"><i class="nb-line-swatch" style="background:${ld.color};"></i>${ld.name}</span>`;
        }).join('')}
      </div>
    `;
  }

  const btnHtml = st === 'unlocked'
    ? `<button class="primary" style="width:100%;padding:11px;font-size:13px;" onclick="launchMapNode(${node.id})">LAUNCH NODE →</button>`
    : st === 'conquered'
    ? `<button disabled style="width:100%;">CONQUERED ✓</button>`
    : `<button disabled style="width:100%;">SCOUTED · CONQUER ADJACENT NODE FIRST</button>`;

  const tags = [];
  if (node.isTransfer) tags.push('TRANSFER HUB');
  else if (node.isHub && node.type !== 'origin' && node.type !== 'boss') tags.push('JUNCTION');

  card.innerHTML = `
    <div class="nb-header">
      <span class="nb-type-pill ${node.type}">${node.type}</span>
      <span class="nb-status-tag">${tags.length ? `${tags[0]} · ` : ''}${st}</span>
    </div>
    <div class="nb-name">${node.name}</div>
    ${linesHtml}
    <div class="nb-stats">
      <div class="nb-stat"><span>TARGET SCORE</span><strong>${target.toLocaleString()}</strong></div>
      <div class="nb-stat pay"><span>PAYOUT</span><strong>+$${node.payout}</strong></div>
    </div>
    ${ruleHtml}
    ${btnHtml}
  `;

  if (bubbleCloseTimer) { clearTimeout(bubbleCloseTimer); bubbleCloseTimer = null; }
  card.style.display = 'flex';
  positionNodeBubble(node);
  if (animatePop) {
    card.classList.remove('pop-open', 'pop-close');
    void card.offsetWidth;
    card.classList.add('pop-open');
    AudioFX.popUp(true);
  }
}

window.launchMapNode = (nodeId) => {
  const node = state.map.nodes.find(n => n.id === nodeId);
  if (!node) return;
  const vis = computeNodeVisibility(state.map);
  if (vis.get(node.id)?.state !== 'unlocked') return;
  closeMapScreen();
  startNodeEncounter(node);
};

// === MAP CANVAS LIFECYCLE & INPUT BINDINGS ===
function resizeMapCanvas() {
  const mc = document.getElementById('map-canvas');
  if (!mc) return;
  mc.width = mc.clientWidth;
  mc.height = mc.clientHeight;
}

function startMapLoop() {
  if (mapAnimId) cancelAnimationFrame(mapAnimId);
  const tick = () => {
    if (!document.body.classList.contains('in-map')) return;
    drawMapCanvas();
    mapAnimId = requestAnimationFrame(tick);
  };
  mapAnimId = requestAnimationFrame(tick);
}

function bindMapInputs() {
  const mc = document.getElementById('map-canvas');
  if (!mc) return;

  const findNodeAt = (sx, sy) => {
    if (!state.map) return null;
    const vis = computeNodeVisibility(state.map);
    let best = null, bestD = Infinity;
    for (const n of state.map.nodes) {
      if (vis.get(n.id).state === 'hidden') continue;
      const p = mapWorldToScreen(n.x, n.y);
      const hitR = Math.max(18, (n.type === 'boss' ? 32 : 25) * mapCam.zoom);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d <= hitR && d < bestD) { bestD = d; best = n; }
    }
    return best;
  };

  const findLoopAt = (sx, sy) => {
    if (!state.map) return null;
    const vis = computeNodeVisibility(state.map);
    for (const lp of state.map.loops) {
      if (!lp.nodeIds.some(id => vis.get(id).state !== 'hidden')) continue;
      const p = mapWorldToScreen(lp.cx, lp.cy);
      const hitR = Math.max(18, 30 * mapCam.zoom);
      if (Math.hypot(p.x - sx, p.y - sy) <= hitR) return lp;
    }
    return null;
  };

  mc.addEventListener('mousedown', (e) => {
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    mapCam.tween = null;
    if (typeof hitTestMapMinimap === 'function' && hitTestMapMinimap(sx, sy)) {
      mapCam.minimapDrag = true;
      mapCam.moved = true;
      panMapFromMinimap(sx, sy);
      return;
    }
    mapCam.dragging = true;
    mapCam.moved = false;
    mapCam.lastX = e.clientX;
    mapCam.lastY = e.clientY;
  });

  window.addEventListener('mouseup', () => {
    mapCam.dragging = false;
    mapCam.minimapDrag = false;
  });

  mc.addEventListener('mousemove', (e) => {
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (mapCam.minimapDrag) {
      panMapFromMinimap(sx, sy);
      return;
    }
    if (mapCam.dragging) {
      const dx = e.clientX - mapCam.lastX, dy = e.clientY - mapCam.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) mapCam.moved = true;
      mapCam.x += dx; mapCam.y += dy;
      mapCam.lastX = e.clientX; mapCam.lastY = e.clientY;
      return;
    }
    if (typeof hitTestMapMinimap === 'function' && hitTestMapMinimap(sx, sy)) {
      hoveredMapNodeId = null;
      mc.style.cursor = 'crosshair';
      return;
    }
    const hit = findNodeAt(sx, sy);
    const hitLoop = hit ? null : findLoopAt(sx, sy);
    const newHov = hit ? hit.id : null;
    if (newHov !== hoveredMapNodeId) hoveredMapNodeId = newHov;
    mc.style.cursor = (hit || hitLoop) ? 'pointer' : 'grab';
  });

  mc.addEventListener('click', (e) => {
    if (mapCam.moved) return;
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (typeof hitTestMapMinimap === 'function' && hitTestMapMinimap(sx, sy)) return;

    const hit = findNodeAt(sx, sy);
    if (hit) {
      selectedMapLoopId = null;
      selectedMapNodeId = hit.id;
      updateNodeBriefing(true);
      return;
    }
    const hitLoop = findLoopAt(sx, sy);
    if (hitLoop) {
      selectedMapNodeId = null;
      selectedMapLoopId = hitLoop.id;
      updateNodeBriefing(true);
      return;
    }
    if (selectedMapNodeId !== null || selectedMapLoopId !== null) {
      selectedMapNodeId = null;
      selectedMapLoopId = null;
      closeNodeBubble(false);
    }
  });

  mc.addEventListener('dblclick', (e) => {
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (typeof hitTestMapMinimap === 'function' && hitTestMapMinimap(sx, sy)) return;
    const hit = findNodeAt(sx, sy);
    if (hit) window.launchMapNode(hit.id);
  });

  mc.addEventListener('wheel', (e) => {
    e.preventDefault();
    mapCam.tween = null;
    const rect = mc.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const before = mapScreenToWorld(sx, sy);
    const minZ = typeof getMapMinZoom === 'function' ? getMapMinZoom() : 0.25;
    const nextZ = Math.max(minZ, Math.min(1.85, mapCam.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
    mapCam.zoom = nextZ;
    mapCam.x = sx - mc.width / 2 - before.x * nextZ;
    mapCam.y = sy - mc.height / 2 - before.y * nextZ;
  }, { passive: false });

  window.addEventListener('resize', resizeMapCanvas);
}
