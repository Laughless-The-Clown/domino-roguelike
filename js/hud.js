// === PHYSICAL 3D COIN TOOLTIP & RENDERING ===
function showCoinTooltip(coin, anchorEl, opts = {}) {
  const tt = document.getElementById('coin-tooltip');
  if (!tt || !coin) return;
  const modDef = COIN_MODIFIERS.find(m => m.id === coin.modifier);
  const headsUp = coin.lastFace === 'H' || coin.lastFace === 'B' || !coin.lastFace;
  const tailsUp = coin.lastFace === 'T' || coin.lastFace === 'B';
  const hCls = headsUp ? 'active' : 'dim';
  const tCls = tailsUp ? 'active' : 'dim';
  const hPill = coin.lastFace === 'B' ? '<span class="tt-face-pill">BOTH</span>' : headsUp ? '<span class="tt-face-pill">UP</span>' : '';
  const tPill = coin.lastFace === 'B' ? '<span class="tt-face-pill">BOTH</span>' : tailsUp ? '<span class="tt-face-pill">UP</span>' : '';
  const disabledByBoss = state.activeBoss?.id === 'tarnish';
  const disabledByAnomaly = state.activeAnomaly?.id === 'dead_slot';
  const isTarnished = (disabledByBoss || disabledByAnomaly)
    && state.tarnishedCoinId === coin.instanceId
    && !document.body.classList.contains('in-shop')
    && !document.body.classList.contains('in-map');
  const disabledMsg = disabledByBoss
    ? '☠ TARNISHED: Disabled by The Tarnish this wave!'
    : '✦ DEAD SLOT: Disabled for this entire node!';

  const showTouchShopActions = !!(
    opts.touchInteractive &&
    opts.inShop &&
    state.shop &&
    !state.pendingModifier &&
    typeof opts.coinIdx === 'number'
  );
  const idx = opts.coinIdx;
  const touchShopBar = showTouchShopActions ? `
    <div class="tt-touch-actions">
      <button type="button" class="tt-act-btn" ${idx <= 0 ? 'disabled' : ''} onclick="event.stopPropagation(); MobilePlatform.moveCoinSlot(${idx}, -1)">◀ Left</button>
      <button type="button" class="tt-act-btn" ${idx >= state.coins.length - 1 ? 'disabled' : ''} onclick="event.stopPropagation(); MobilePlatform.moveCoinSlot(${idx}, 1)">Right ▶</button>
      <button type="button" class="tt-act-btn danger" onclick="event.stopPropagation(); MobilePlatform.dismissTouchTooltips(); sellCoin(${idx})">Sell $${Math.floor(coin.cost / 2)}</button>
    </div>
  ` : '';

  tt.innerHTML = `
    <div class="tt-head">
      <span class="tt-name">${coin.icon} ${coin.name}</span>
      <span class="tt-rarity">${coin.rarity}</span>
    </div>
    ${isTarnished ? `<div class="tt-mod" style="color:#ff8aa6;background:rgba(255,36,91,0.22);margin-bottom:6px;">${disabledMsg}</div>` : ''}
    <div class="tt-trig">Triggers on: <strong style="color:#fff;">${coin.trigger}</strong></div>
    <div class="tt-sides">
      <div class="tt-side h ${hCls}"><span>HEADS (${Math.round(coin.headsChance * 100)}%): ${getCoinSideLabel(coin, 'heads')}</span>${hPill}</div>
      <div class="tt-side t ${tCls}"><span>TAILS (${Math.round((1 - coin.headsChance) * 100)}%): ${getCoinSideLabel(coin, 'tails')}</span>${tPill}</div>
    </div>
    ${modDef ? `<div class="tt-mod">★ ${modDef.name}: ${modDef.desc}</div>` : ''}
    ${touchShopBar}
  `;
  tt.classList.toggle('touch-pinned', !!opts.touchInteractive);
  const hasSellChip = anchorEl.querySelector && !!anchorEl.querySelector('.coin-sell-chip');
  tt.classList.add('show');
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.positionTooltipSmart) {
    MobilePlatform.positionTooltipSmart(tt, anchorEl, hasSellChip);
  } else {
    const r = anchorEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - 258, r.left + r.width / 2 - 123));
    const top = r.bottom + (hasSellChip ? 24 : 12);
    tt.style.left = `${left}px`;
    tt.style.top = `${top}px`;
  }
}
function hideCoinTooltip() {
  const tt = document.getElementById('coin-tooltip');
  if (tt) {
    tt.classList.remove('show', 'touch-pinned');
  }
}

const RAINBOW_PIP_COLORS = ['#ff2ea6', '#ff9f1c', '#ffe24a', '#9be619', '#00d0ff', '#a855f7'];

function showTileTooltip(tile, anchorEl) {
  const tt = document.getElementById('coin-tooltip');
  if (!tt || !tile) return;

  const enhDef = tile.enhancement && tile.enhancement !== 'none'
    ? ENHANCEMENTS.find(e => e.id === tile.enhancement)
    : null;
  const [ptA, ptB] = getTilePipTypes(tile);
  const uniquePipIds = [...new Set([ptA, ptB].filter(p => p && p !== 'none'))];
  const pipDefs = uniquePipIds.map(id => PIP_TYPES.find(p => p.id === id)).filter(Boolean);
  const barDef = tile.centerBar && tile.centerBar !== 'none'
    ? CENTER_BARS.find(b => b.id === tile.centerBar)
    : null;

  const highNotes = [];
  const [dispA, dispB] = getTilePips(tile);
  if (dispA === -1 || dispB === -1) {
    highNotes.push({ tag: 'WILD HALF', desc: 'Wild (★) half matches any pip on the board.' });
  }
  if (tile.pipA === 7 && tile.pipB === 7) {
    highNotes.push({ tag: 'DOUBLE-7 PRISM', desc: '14 Base Pips · Prism Double · connects to 6, 7, or ★.' });
  } else {
    if (tile.pipA === 7 || tile.pipB === 7) highNotes.push({ tag: 'LUCKY 7', desc: 'Bridges cleanly from 6, 7, or ★.' });
    if (tile.pipA === 8 || tile.pipB === 8) highNotes.push({ tag: 'HEAVY 8', desc: '+3 Multi when exposed at an Arm End.' });
    if (tile.pipA === 9 || tile.pipB === 9) highNotes.push({ tag: 'CROWN 9', desc: 'Counts as a Double for Coin triggers.' });
  }

  if (!enhDef && pipDefs.length === 0 && !barDef && highNotes.length === 0) return;

  const parts = [];
  if (enhDef) parts.push(enhDef.name.replace(/\s+Kit$/, ''));
  for (const pd of pipDefs) parts.push(pd.name.replace(/\s+Kit$/, ''));
  if (barDef) parts.push(barDef.name.replace(/\s+Kit$/, ''));
  const title = parts.length ? parts.join(' + ') : highNotes[0].tag;
  const modCount = (enhDef ? 1 : 0) + pipDefs.length + (barDef ? 1 : 0);
  const badge = modCount >= 2 ? 'STACKED' : barDef ? 'CENTER BAR' : pipDefs.length ? 'PIP TYPE' : enhDef ? 'ENHANCED' : 'SPECIAL PIP';

  let barDescText = barDef ? barDef.desc : '';
  if (barDef && barDef.id === 'progress_bar') {
    const ch = typeof tile.barCharge === 'number' ? tile.barCharge : 0;
    barDescText = `[Charge ${ch}/3${ch >= 3 ? ' — READY!' : ''}] ${barDef.desc}`;
  } else if (barDef && barDef.id === 'chocolate_bar') {
    const segs = typeof tile.barSegments === 'number' ? tile.barSegments : 5;
    barDescText = `[${segs}/5 segments left] ${barDef.desc}`;
  }

  tt.innerHTML = `
    <div class="tt-head">
      <span class="tt-name">${dispA === -1 ? '★' : dispA}-${dispB === -1 ? '★' : dispB} · ${title}</span>
      <span class="tt-rarity">${badge}</span>
    </div>
    ${enhDef ? `<div class="tt-side t" style="margin-bottom:${(pipDefs.length || barDef || highNotes.length) ? '5px' : '0'};">${enhDef.desc}</div>` : ''}
    ${pipDefs.map((pd, idx) => `<div class="tt-side h" style="margin-bottom:${(idx < pipDefs.length - 1 || barDef || highNotes.length) ? '5px' : '0'};">${pd.id === 'rainbow' ? '🌈' : '✦'} ${pd.desc}</div>`).join('')}
    ${barDef ? `<div class="tt-mod" style="margin-bottom:${highNotes.length ? '5px' : '0'};">▬ ${barDescText}</div>` : ''}
    ${highNotes.map(h => `<div class="tt-mod" style="margin-top:${(enhDef || pipDefs.length || barDef) ? '4px' : '0'};">★ ${h.tag}: ${h.desc}</div>`).join('')}
  `;

  tt.classList.remove('touch-pinned');
  tt.classList.add('show');
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.positionTooltipSmart) {
    MobilePlatform.positionTooltipSmart(tt, anchorEl, false);
  } else {
    const r = anchorEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - 258, r.left + r.width / 2 - 123));
    const ttH = tt.offsetHeight || 150;
    let top = r.bottom + 12;
    if (top + ttH > window.innerHeight - 10) {
      top = Math.max(10, r.top - ttH - 10);
    }
    tt.style.left = `${left}px`;
    tt.style.top = `${top}px`;
  }
}

function renderAll() {
  renderCoins();
  renderHand();
  updateScoreUI();
  drawBoard();
}

let draggedCoinIdx = null;

function renderCoinsToContainer(container, flippingId = null, inShop = false) {
  if (!container) return;
  container.innerHTML = '';
  const canDrag = inShop && !animState.running && !state.pendingModifier;
  for (let i = 0; i < state.maxCoinSlots; i++) {
    const c = state.coins[i];
    const slot = document.createElement('div');
    slot.dataset.coinIdx = i;
    if (!c) {
      slot.className = 'coin-slot empty';
      slot.title = 'Empty Coin Slot';
    } else {
      slot.className = 'coin-slot filled';
      if (c.lastFace === 'T') slot.classList.add('is-tails');
      const isTarnished = !inShop && !document.body.classList.contains('in-map')
        && (state.activeBoss?.id === 'tarnish' || state.activeAnomaly?.id === 'dead_slot')
        && state.tarnishedCoinId === c.instanceId;
      if (isTarnished) slot.classList.add('is-tarnished');
      slot.setAttribute('style', getCoinStyleAttr(c));
      if (canDrag) {
        slot.draggable = true;
        slot.addEventListener('dragstart', (e) => {
          draggedCoinIdx = i;
          hideCoinTooltip();
          slot.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(i));
          }
        });
        slot.addEventListener('dragover', (e) => {
          if (draggedCoinIdx === null || draggedCoinIdx === i) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => {
          slot.classList.remove('drag-over');
        });
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.classList.remove('drag-over');
          const fromIdx = draggedCoinIdx;
          draggedCoinIdx = null;
          if (fromIdx === null || fromIdx === i) return;
          if (fromIdx < 0 || fromIdx >= state.coins.length || i < 0 || i >= state.coins.length) return;
          const [moved] = state.coins.splice(fromIdx, 1);
          state.coins.splice(i, 0, moved);
          AudioFX.clack(3);
          renderCoins();
        });
        slot.addEventListener('dragend', () => {
          draggedCoinIdx = null;
          slot.classList.remove('dragging');
          container.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
        });
      }
      let popTag = '';
      if (flippingId === c.instanceId) {
        const flipCls = c.lastFace === 'B' ? 'flipping-b' : c.lastFace === 'H' ? 'flipping-h' : 'flipping-t';
        const hitCls = c.lastFace === 'B' ? 'hit-both' : c.lastFace === 'H' ? 'hit-heads' : 'hit-tails';
        slot.classList.add('flipping', flipCls, hitCls);
        const tagCls = c.lastFace === 'B' ? 'b' : c.lastFace === 'H' ? 'h' : 't';
        const hTxt = getCoinSideLabel(c, 'heads');
        const tTxt = getCoinSideLabel(c, 'tails');
        const tagTxt = c.lastFace === 'B' ? `BOTH! ${hTxt} + ${tTxt}` : c.lastFace === 'H' ? `HEADS! ${hTxt}` : `TAILS! ${tTxt}`;
        popTag = `<div class="coin-pop-tag ${tagCls}">${tagTxt}</div>`;
      }
      if (state.pendingModifier) {
        slot.classList.add('apply-target');
        slot.onclick = () => {
          c.modifier = state.pendingModifier.id;
          c.headsChance = getHeadsChanceForModifier(c.modifier);
          state.pendingModifier = null;
          hideCoinTooltip();
          renderCoins(); renderShop();
        };
      }
      const modDef = COIN_MODIFIERS.find(m => m.id === c.modifier);
      const badge = modDef ? `<div class="coin-badge ${modDef.badgeCls}">${modDef.badge}</div>` : '';
      const tarnishMark = isTarnished ? `<div class="coin-tarnish-mark" title="Disabled by The Tarnish">✕</div>` : '';
      const sellChip = inShop && state.shop && !state.pendingModifier
        ? `<button class="coin-sell-chip" onclick="event.stopPropagation(); hideCoinTooltip(); sellCoin(${i})">Sell $${Math.floor(c.cost/2)}</button>` : '';
      const coinEdgeSlices = '<div class="coin-edge e1"></div><div class="coin-edge e2"></div><div class="coin-edge e3"></div><div class="coin-edge e4"></div><div class="coin-edge e5"></div><div class="coin-edge e6"></div><div class="coin-edge e7"></div>';
      slot.innerHTML = `
        ${badge}
        <div class="coin-shadow"></div>
        <div class="coin-disc">
          ${coinEdgeSlices}
          <div class="coin-face front">
            <div class="coin-glyph">${c.icon}</div>
          </div>
          <div class="coin-face back">
            <div class="coin-glyph">${c.icon}</div>
          </div>
        </div>
        ${tarnishMark}
        ${sellChip}
        ${popTag}
      `;
      slot.addEventListener('mouseenter', () => {
        if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showCoinTooltip(c, slot);
      });
      slot.addEventListener('mouseleave', () => {
        if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) hideCoinTooltip();
      });
      if (typeof MobilePlatform !== 'undefined' && MobilePlatform.bindCoinSlotTouch) {
        MobilePlatform.bindCoinSlotTouch(slot, c, i, inShop);
      }
    }
    container.appendChild(slot);
  }
}

function renderCoins(flippingId = null) {
  renderCoinsToContainer(document.getElementById('coin-tray'), flippingId, false);
  const shopTray = document.getElementById('shop-coin-tray');
  if (shopTray) renderCoinsToContainer(shopTray, null, true);
  const mapTray = document.getElementById('map-coin-tray');
  if (mapTray) renderCoinsToContainer(mapTray, null, false);
}

window.sellCoin = (idx) => {
  const c = state.coins.splice(idx, 1)[0];
  state.money += Math.floor(c.cost / 2);
  renderCoins(); renderShop(); updateScoreUI();
};

function drawMiniPipSVG(pip, darkBg = false, pipType = 'none', offsetIdx = 0, mathMode = null, hollowOrig = 0) {
  if (hollowOrig > 0 && pip === 0) {
    const inner = drawMiniPipSVG(hollowOrig, darkBg, 'none', offsetIdx, null, 0);
    return `<div style="opacity:0.17;filter:grayscale(1);display:flex;align-items:center;justify-content:center;">${inner}</div>`;
  }
  const col = darkBg ? '#f3f4f6' : (pip >= 7 ? '#b91c1c' : '#1b2430');
  if (pip === -1) {
    const starCol = pipType === 'gilded' ? '#ffd400' : pipType === 'rainbow' ? '#ff2ea6' : pipType === 'clover' ? '#00e676' : '#c77dff';
    return `<svg width="48" height="44" viewBox="0 0 48 44"><text x="24" y="30" text-anchor="middle" font-size="24" fill="${starCol}" stroke="#080b12" stroke-width="1" font-weight="bold">★</text></svg>`;
  }
  const coords = {
    0: [],
    1: [[24,22]],
    2: [[12,11],[36,33]],
    3: [[12,11],[24,22],[36,33]],
    4: [[12,11],[36,11],[12,33],[36,33]],
    5: [[12,11],[36,11],[24,22],[12,33],[36,33]],
    6: [[12,9],[36,9],[12,22],[36,22],[12,35],[36,35]],
    7: [[12,9],[36,9],[12,22],[24,22],[36,22],[12,35],[36,35]],
    8: [[12,9],[24,9],[36,9],[12,22],[36,22],[12,35],[24,35],[36,35]],
    9: [[12,9],[24,9],[36,9],[12,22],[24,22],[36,22],[12,35],[24,35],[36,35]]
  }[pip] || [];
  const r = pip >= 7 ? 3.4 : 4.2;
  return `<svg width="48" height="44" viewBox="0 0 48 44">${coords.map(([x, y], idx) => {
    if (pipType === 'gilded') {
      return `<circle cx="${x}" cy="${y}" r="${r + 0.5}" fill="#ffd400" stroke="#784400" stroke-width="1.3"/><circle cx="${x - 1}" cy="${y - 1}" r="1.2" fill="#fff9c4"/>`;
    }
    if (pipType === 'rainbow') {
      const rc = RAINBOW_PIP_COLORS[(idx + offsetIdx) % RAINBOW_PIP_COLORS.length];
      return `<circle cx="${x}" cy="${y}" r="${r + 0.5}" fill="${rc}" stroke="#080b12" stroke-width="1.3"/>`;
    }
    if (pipType === 'iron') {
      const s = r * 1.9;
      return `<rect x="${x - s/2}" y="${y - s/2}" width="${s}" height="${s}" rx="1.2" fill="#94a3b8" stroke="#1e293b" stroke-width="1.4"/><rect x="${x - s/2 + 1.2}" y="${y - s/2 + 1.2}" width="${s * 0.35}" height="${s * 0.35}" fill="#f8fafc"/>`;
    }
    if (pipType === 'vampire') {
      return `<circle cx="${x}" cy="${y}" r="${r + 1.1}" fill="#ffffff" stroke="#080b12" stroke-width="1.1"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="#e11d48"/>`;
    }
    if (pipType === 'clover') {
      return `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${pip >= 7 ? 10 : 12.5}" fill="#00c853" stroke="#062e19" stroke-width="0.6" font-weight="900">♣</text>`;
    }
    if (pipType === 'math' && mathMode) {
      const sym = mathMode === '+' ? '+' : '−';
      const mc = mathMode === '+' ? '#009dff' : '#ff5722';
      return `<text x="${x}" y="${y + 4.2}" text-anchor="middle" font-size="${pip >= 7 ? 12 : 14}" fill="${mc}" stroke="#080b12" stroke-width="0.6" font-weight="900">${sym}</text>`;
    }
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`;
  }).join('')}</svg>`;
}

function drawCenterBarSVG(tile, dark = false) {
  const bar = tile?.centerBar || 'none';
  if (bar === 'none') {
    return `<div style="height:2px;width:100%;background:${dark ? '#525b6c' : '#c6baa2'};flex-shrink:0;"></div>`;
  }
  if (bar === 'gold_bar') {
    return `<svg viewBox="0 0 56 12" width="100%" height="12" style="display:block;flex-shrink:0;overflow:visible;">
      <rect x="2" y="2" width="52" height="8" rx="2.5" fill="#f5b800" stroke="#7c4a03" stroke-width="1.2"/>
      <rect x="4" y="3.2" width="48" height="2.4" rx="1" fill="#fff2a6" opacity="0.85"/>
      <circle cx="28" cy="6" r="5.3" fill="#ffd400" stroke="#7c4a03" stroke-width="1.2"/>
      <text x="28" y="9.1" text-anchor="middle" font-size="8.6" font-weight="900" fill="#5c3200">$</text>
    </svg>`;
  }
  if (bar === 'crowbar') {
    return `<svg viewBox="0 0 56 14" width="100%" height="14" style="display:block;flex-shrink:0;overflow:visible;">
      <path d="M13.5,1.4 C7.2,0.8 3.2,3.4 3.2,7.0 C3.2,10.2 6.2,11.6 10.4,11.4 L43.5,10.2 L43.5,6.2 L10.8,7.4 C8.4,7.5 7.2,6.9 7.2,5.8 C7.2,4.6 9.0,4.0 12.2,4.4 Z" fill="#dc2626" stroke="#0f172a" stroke-width="1.15" stroke-linejoin="round"/>
      <path d="M13.5,1.4 L16.8,2.2 L14.6,3.4 L16.2,4.8 L12.2,4.4 C10.6,4.2 9.8,4.2 9.2,4.4 L10.4,1.6 C11.4,1.3 12.4,1.3 13.5,1.4 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.0" stroke-linejoin="round"/>
      <path d="M43.0,6.2 L52.6,4.6 L53.4,7.0 L43.0,10.2 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.05" stroke-linejoin="round"/>
      <line x1="12" y1="8.1" x2="41.5" y2="7.2" stroke="#fca5a5" stroke-width="1.1" stroke-linecap="round"/>
    </svg>`;
  }
  if (bar === 'progress_bar') {
    const ch = typeof tile.barCharge === 'number' ? tile.barCharge : 0;
    const full = ch >= 3;
    const segs = [0, 1, 2].map(i => {
      const filled = i < ch;
      const fill = filled ? (full ? '#fde047' : '#22e58b') : '#1e293b';
      const stroke = filled && full ? '#f59e0b' : '#0f172a';
      return `<rect x="${4 + i * 16.5}" y="3" width="14.5" height="6" rx="1.5" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>`;
    }).join('');
    return `<svg viewBox="0 0 56 12" width="100%" height="12" style="display:block;flex-shrink:0;overflow:visible;">
      <rect x="1.5" y="1.5" width="53" height="9" rx="3" fill="#0b1220" stroke="${full ? '#fde047' : '#38bdf8'}" stroke-width="1.2"/>
      ${segs}
    </svg>`;
  }
  if (bar === 'chocolate_bar') {
    const left = Math.max(0, Math.min(5, typeof tile.barSegments === 'number' ? tile.barSegments : 5));
    const segW = 10;
    const xStart = 3;
    const barW = left * segW;
    const eatenGhost = left < 5
      ? `<rect x="${xStart + barW}" y="2.2" width="${(5 - left) * segW}" height="8.6" rx="1" fill="none" stroke="${dark ? '#475569' : '#c6baa2'}" stroke-width="0.8" stroke-dasharray="2 1.8" opacity="0.55"/>`
      : '';
    let grooves = '';
    let bevels = '';
    for (let i = 0; i < left; i++) {
      const sx = xStart + i * segW;
      if (i > 0) {
        grooves += `<line x1="${sx}" y1="2.2" x2="${sx}" y2="10.8" stroke="#261006" stroke-width="1.2"/>`;
      }
      bevels += `
        <rect x="${sx + 1.6}" y="3.5" width="6.8" height="6.0" rx="0.8" fill="#7c3f20" stroke="#3b190b" stroke-width="0.7"/>
        <line x1="${sx + 2.1}" y1="4.1" x2="${sx + 7.9}" y2="4.1" stroke="#b06a42" stroke-width="0.9" stroke-linecap="round"/>
      `;
    }
    const solidBar = left > 0 ? `
      <rect x="${xStart}" y="2" width="${barW}" height="9" rx="1.6" fill="#522612" stroke="#261006" stroke-width="1.2"/>
      ${bevels}
      ${grooves}
    ` : '';
    return `<svg viewBox="0 0 56 13" width="100%" height="13" style="display:block;flex-shrink:0;overflow:visible;">${eatenGhost}${solidBar}</svg>`;
  }
  if (bar === 'rebar') {
    const ribs = [8, 14, 20, 26, 32, 38, 44, 50].map(x =>
      `<line x1="${x - 2}" y1="2.2" x2="${x + 1.5}" y2="9.8" stroke="#334155" stroke-width="1.5" stroke-linecap="round"/>`
    ).join('');
    return `<svg viewBox="0 0 56 12" width="100%" height="12" style="display:block;flex-shrink:0;overflow:visible;">
      <rect x="2" y="2.8" width="52" height="6.4" rx="2" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2"/>
      <line x1="4" y1="4.4" x2="52" y2="4.4" stroke="#e2e8f0" stroke-width="1.1"/>
      ${ribs}
    </svg>`;
  }
  return `<div style="height:2px;width:100%;background:${dark ? '#525b6c' : '#c6baa2'};flex-shrink:0;"></div>`;
}

function createHandTileDOM(tile, interactive = true) {
  const [pA, pB] = getTilePips(tile);
  const el = document.createElement('div');
  el.className = 'hand-tile';
  if (tile.enhancement && tile.enhancement !== 'none') el.classList.add(`enh-${tile.enhancement}`);
  const [ptA, ptB] = getTilePipTypes(tile);
  const barType = tile.centerBar || 'none';
  const dark = tile.enhancement === 'obsidian';
  const pipBadges = { gilded: '✦ GOLD', rainbow: '🌈', iron: '■ IRON', vampire: '🩸 VAMP', clover: '♣ CLOVER', math: '+/−' };
  const barBadges = {
    gold_bar: '$ BAR',
    crowbar: 'CROWBAR',
    progress_bar: `PROG ${typeof tile.barCharge === 'number' ? tile.barCharge : 0}/3`,
    chocolate_bar: `CHOCO ${typeof tile.barSegments === 'number' ? tile.barSegments : 5}/5`,
    rebar: 'REBAR'
  };
  const tagParts = [];
  if (pA === -1 || pB === -1) tagParts.push('★ WILD');
  if (tile.enhancement && tile.enhancement !== 'none') tagParts.push(tile.enhancement.replace('_', ' ').toUpperCase());
  const uniqPips = [...new Set([ptA, ptB].filter(p => p && p !== 'none'))];
  if (uniqPips.length > 0) tagParts.push(uniqPips.map(p => pipBadges[p] || p.toUpperCase()).join('/'));
  if (barType !== 'none') tagParts.push(barBadges[barType] || barType.toUpperCase());
  const tag = tagParts.length ? `<div class="enh-tag">${tagParts.join(' · ')}</div>` : '';
  const mA = ptA === 'math' && pA >= 0 && pA <= 5 ? '+' : null;
  const mB = ptB === 'math' && pB >= 2 ? '-' : null;
  el.innerHTML = `
    ${tag}
    <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;">${drawMiniPipSVG(pA, dark, ptA, 0, mA, tile.hollowOrigA || 0)}</div>
    <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;">${drawMiniPipSVG(pB, dark, ptB, 3, mB, tile.hollowOrigB || 0)}</div>
    <div class="center-bar-layer" style="position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);pointer-events:none;z-index:2;display:flex;align-items:center;justify-content:center;">${drawCenterBarSVG(tile, dark)}</div>
  `;
  if (interactive) {
    el.addEventListener('mouseenter', () => {
      if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(tile, el);
    });
    el.addEventListener('mouseleave', hideCoinTooltip);
    if (state.discardMode) {
      if (state.selectedDiscardUids.includes(tile.uid)) el.classList.add('discard-sel');
      el.onclick = () => {
        const idx = state.selectedDiscardUids.indexOf(tile.uid);
        if (idx >= 0) state.selectedDiscardUids.splice(idx, 1);
        else if (state.selectedDiscardUids.length < 3) state.selectedDiscardUids.push(tile.uid);
        renderHand();
      };
    } else {
      const playable = isTilePlayable(tile);
      el.classList.add(playable ? 'playable' : 'unplayable');
      if (state.selectedHandUid === tile.uid) el.classList.add('selected');
      el.onclick = () => {
        state.selectedHandUid = tile.uid;
        rotateOffset = 0;
        hoveredSocketIdx = -1;
        if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
        renderHand();
        drawBoard();
      };
    }
  }
  return el;
}

function renderHand() {
  const tray = document.getElementById('hand-tray');
  tray.innerHTML = '';
  for (const t of state.hand) tray.appendChild(createHandTileDOM(t, true));

  const btnDisc = document.getElementById('btn-discard');
  const btnConf = document.getElementById('btn-confirm-discard');
  const btnFire = document.getElementById('btn-fire');
  btnDisc.textContent = state.discardMode ? 'Cancel' : 'Discard';
  btnDisc.disabled = animState.running || (!state.discardMode && (state.discardsLeft <= 0 || state.bag.length === 0));
  btnConf.style.display = state.discardMode ? 'block' : 'none';
  btnConf.textContent = `Confirm (${state.selectedDiscardUids.length}/3)`;
  btnConf.disabled = state.selectedDiscardUids.length === 0;
  btnFire.style.display = state.discardMode ? 'none' : 'block';
  btnFire.disabled = animState.running || state.discardMode;
  const placedAny = state.placementsLeft < state.maxPlacements;
  btnFire.classList.toggle('ready-pulse', placedAny && !animState.running && !state.discardMode);
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
}

function updateScoreUI() {
  syncTheme();
  const nodeLabel = state.activeNode ? `S${state.sector} · ${state.activeNode.name}` : `Sector ${state.sector}`;
  document.getElementById('lbl-blind').textContent = nodeLabel;
  const maxWaves = state.maxTurns || 3;
  const turnEl = document.getElementById('lbl-turn');
  if (turnEl) {
    turnEl.textContent = `WAVE ${state.turn} / ${maxWaves}`;
    turnEl.classList.toggle('final-wave', state.turn >= maxWaves);
  }
  const eqWaveLabel = document.getElementById('eq-wave-label');
  if (eqWaveLabel) {
    eqWaveLabel.textContent = `WAVE ${animState.equationWave || 1} SCORE EQUATION`;
  }

  const pipsEl = document.getElementById('eq-pips');
  const multEl = document.getElementById('eq-mult');
  const setDominoNumber = (el, val) => {
    const s = String(Math.max(0, Math.floor(val)));
    const split = s.length <= 1 ? 0 : Math.floor(s.length / 2);
    const leftTxt = split > 0 ? s.slice(0, split) : '';
    const rightTxt = s.slice(split);
    const lEl = el.querySelector('.eq-half-l');
    const rEl = el.querySelector('.eq-half-r');
    if (lEl && rEl) {
      lEl.textContent = leftTxt;
      rEl.textContent = rightTxt;
    } else {
      el.textContent = s;
    }
    el.classList.toggle('eq-compact', s.length >= 5 && s.length < 7);
    el.classList.toggle('eq-tiny', s.length >= 7);
  };
  setDominoNumber(pipsEl, state.livePips);
  setDominoNumber(multEl, Math.floor(state.liveMult / 100));

  if (state.livePips > animState.prevPips) {
    pipsEl.classList.remove('punch-pips');
    void pipsEl.offsetWidth;
    pipsEl.classList.add('punch-pips');
  }
  if (state.liveMult > animState.prevMult) {
    multEl.classList.remove('punch-mult');
    void multEl.offsetWidth;
    multEl.classList.add('punch-mult');
  }
  animState.prevPips = state.livePips;
  animState.prevMult = state.liveMult;

  const liveTotal = Math.floor((state.livePips * state.liveMult) / 100);
  const totalEl = document.getElementById('eq-total-val');
  if (totalEl) totalEl.textContent = liveTotal.toLocaleString();

  // Live Round Score & Progress Bar: watch it climb in real time while the wave scores!
  const displayedScore = (animState.running && !animState.scoreBanked) ? (state.roundScore + liveTotal) : state.roundScore;
  const scoreEl = document.getElementById('lbl-score');
  scoreEl.textContent = displayedScore.toLocaleString();
  if (displayedScore > animState.prevScore) {
    scoreEl.classList.remove('score-bump');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('score-bump');
  }
  animState.prevScore = displayedScore;

  document.getElementById('lbl-target').textContent = state.targetScore.toLocaleString();
  document.getElementById('prog-fill').style.width = `${Math.min(100, (displayedScore / state.targetScore) * 100)}%`;

  // Balatro-on-steroids Combo Heat escalation
  const ratio = state.targetScore > 0 ? liveTotal / state.targetScore : 0;
  const heat = !animState.running && liveTotal === 0 ? 0 : (ratio >= 1.0 ? 3 : ratio >= 0.45 ? 2 : (liveTotal > 0 ? 1 : 0));
  animState.comboHeat = heat;
  const stageEl = document.getElementById('wave-stage');
  if (stageEl) {
    stageEl.classList.remove('heat-1', 'heat-2', 'heat-3');
    if (heat > 0) stageEl.classList.add(`heat-${heat}`);
  }
  const comboBadge = document.getElementById('combo-badge');
  if (comboBadge) {
    if (heat >= 3 && (animState.running || liveTotal > 0)) {
      comboBadge.textContent = 'Combo Overdrive!';
      comboBadge.classList.add('show');
    } else if (animState.comboCount > 1 && (animState.running || liveTotal > 0)) {
      comboBadge.textContent = `COMBO ×${animState.comboCount}`;
      comboBadge.classList.add('show');
    } else {
      comboBadge.classList.remove('show');
    }
  }

  document.getElementById('lbl-place').textContent = `${state.placementsLeft}/${state.maxPlacements}`;
  document.getElementById('lbl-money').textContent = `$${state.money}`;
  document.getElementById('lbl-discards').textContent = `${state.discardsLeft}`;
  document.getElementById('lbl-bag').textContent = state.bag.length;

  const bb = document.getElementById('boss-banner');
  const notes = [];
  if (state.activeBoss) notes.push(`<strong>♛ ${state.activeBoss.name}:</strong> ${state.activeBoss.desc}`);
  if (state.activeAnomaly) notes.push(`<strong>✦ ${state.activeAnomaly.name}:</strong> ${state.activeAnomaly.desc}`);
  if (state.curses && state.curses.length > 0) {
    notes.push(`<strong>☠ Curses:</strong> ${state.curses.map(c => c.short).join(', ')}`);
  }
  if (notes.length > 0) {
    bb.style.display = 'block';
    bb.innerHTML = notes.join('<br>');
  } else bb.style.display = 'none';
}

function spawnPopup(node, text, color) {
  const cx = (node.cells[0].x + node.cells[1].x) / 2;
  const cy = (node.cells[0].y + node.cells[1].y) / 2;
  const nearby = animState.popups.filter(p => Math.hypot(p.gx - cx, p.gy - cy) < 1.8).length;
  animState.popups.push({
    gx: cx + (nearby % 2 === 0 ? -0.25 : 0.25),
    gy: cy - 0.45 - nearby * 0.95,
    text, color, life: 86, maxLife: 86
  });
}
