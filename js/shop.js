// === FRUTIGER METRO BOUTIQUE SHOP & NO-DUPLICATE COIN FILTERING ===

function countOwnedCoinCopies(coinId) {
  return state.coins.filter(c => c.id === coinId).length;
}

// Enforces No-Duplicate Coin rules + Double Mint voucher cap + rarity fallback!
function pickEligibleCoins(count, excludeIds = new Set()) {
  const maxCopies = getMaxCoinCopies();
  const picked = [];
  const localExcl = new Set(excludeIds);

  const isUnlocked = (c) => !c.requiresRunFlag || !!state[c.requiresRunFlag];
  const isEligible = (c) => isUnlocked(c) && countOwnedCoinCopies(c.id) < maxCopies && !localExcl.has(c.id);

  // Rarity weights: 55% Common, 30% Uncommon, 15% Rare, with automatic fallback if exhausted
  const rollRarity = () => {
    const r = Math.random();
    return r < 0.55 ? 'Common' : r < 0.85 ? 'Uncommon' : 'Rare';
  };

  for (let i = 0; i < count; i++) {
    const preferredRarity = rollRarity();
    let candidates = COIN_POOL.filter(c => c.rarity === preferredRarity && isEligible(c));
    if (candidates.length === 0) {
      candidates = COIN_POOL.filter(isEligible);
    }
    // Ultimate fallback if player owns every single coin at cap
    if (candidates.length === 0) {
      candidates = COIN_POOL.filter(c => isUnlocked(c) && !localExcl.has(c.id));
    }
    if (candidates.length === 0) break;

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    localExcl.add(chosen.id);
    picked.push(chosen);
  }
  return picked;
}

function refreshShopStock() {
  state.shop = {
    payout: state.lastPayout || { clearPay: 0, earlyPay: 0, interest: 0, totalPay: 0 },
    rerollCost: getEffectiveRerollBase(),
    chiselUsed: false,
    gamble: rollShopGamble(),
    activeModalView: null
  };
  rollMainStock();
  rollGrabBags();
}

window.openShopFromMap = (preserveView = false) => {
  if (typeof payoutTallyToken !== 'undefined') payoutTallyToken++;
  if (!state.shop) refreshShopStock();
  if (!preserveView) state.shop.activeModalView = null;
  state.shopFresh = false;
  closeMapScreen();
  hideVictoryDock();
  hideCoinTooltip();
  document.getElementById('overlay').classList.add('show');
  document.body.classList.add('in-shop');
  lastRenderedShopViewKey = null;
  renderShop();
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
  renderCoins();
  updateScoreUI();
};

function openShop() {
  window.openShopFromMap();
}

function rollMainStock() {
  const rolledCoins = pickEligibleCoins(2);
  const mod = COIN_MODIFIERS[Math.floor(Math.random() * COIN_MODIFIERS.length)];
  const kitPool = [...ENHANCEMENTS, ...PIP_TYPES, ...CENTER_BARS];
  const enh = kitPool[Math.floor(Math.random() * kitPool.length)];
  state.shop.coins = rolledCoins.map(c => ({ ...c, sold: false }));
  state.shop.mod = { ...mod, sold: false };
  state.shop.enh = { ...enh, sold: false };
}

function rollGrabBags() {
  const tierRoll = Math.random();
  const tileBag = tierRoll < 0.5
    ? { id: 'tile_std', kind: 'tile_bag', name: 'Tile Grab Bag', icon: '🎒', cost: 4, choices: 3, picks: 1, desc: 'Rip open 3 random enhanced dominoes. Pick 1 to add to your bag.' }
    : tierRoll < 0.85
    ? { id: 'tile_jmb', kind: 'tile_bag', name: 'Jumbo Tile Grab Bag', icon: '🎒', cost: 6, choices: 5, picks: 1, desc: 'Rip open 5 random enhanced dominoes. Pick 1 to add to your bag.' }
    : { id: 'tile_mga', kind: 'tile_bag', name: 'Mega Tile Grab Bag', icon: '🎒', cost: 8, choices: 5, picks: 2, desc: 'Rip open 5 random enhanced dominoes. Pick 2 to add to your bag.' };

  const quarryBag = {
    id: 'quarry_bag', kind: 'quarry_bag', name: 'Quarry High-Pip Bag', icon: '💎', cost: 6, choices: 3, picks: 1,
    desc: 'Draft rare 7 (Lucky), 8 (Heavy), or 9 (Crown) tiles & Double-Sevens.'
  };
  const mintBag = {
    id: 'mint_bag', kind: 'mint_bag', name: 'Coin Mint Grab Bag', icon: '🪙', cost: 5, choices: 3, picks: 1,
    desc: 'Pick 1 of 3 Coins (35% chance to arrive pre-modified!).'
  };

  state.shop.bags = [
    { ...tileBag, sold: false },
    { ...quarryBag, sold: false },
    { ...mintBag, sold: false }
  ];
}

function generateGrabBagTiles(bag) {
  const out = [];
  const enhIds = ['none', 'crystal', 'obsidian', 'rubber', 'charged', 'phantom'];
  const pipIds = ['gilded', 'rainbow', 'iron', 'vampire', 'clover', 'math'];
  const barIds = ['gold_bar', 'crowbar', 'progress_bar', 'chocolate_bar', 'rebar'];
  for (let i = 0; i < bag.choices; i++) {
    let pipA, pipB, enh, pipType;
    if (bag.kind === 'quarry_bag') {
      if (Math.random() < 0.25) {
        pipA = 7; pipB = 7;
      } else {
        pipA = [3, 4, 5, 6][Math.floor(Math.random() * 4)];
        pipB = [7, 8, 9][Math.floor(Math.random() * 3)];
      }
      enh = Math.random() < 0.40 ? enhIds[1 + Math.floor(Math.random() * (enhIds.length - 1))] : 'none';
      pipType = Math.random() < 0.35 ? pipIds[Math.floor(Math.random() * pipIds.length)] : 'none';
    } else {
      pipA = Math.floor(Math.random() * 7);
      pipB = Math.floor(Math.random() * 7);
      enh = Math.random() < 0.62 ? enhIds[1 + Math.floor(Math.random() * (enhIds.length - 1))] : 'none';
      pipType = Math.random() < 0.36 ? pipIds[Math.floor(Math.random() * pipIds.length)] : 'none';
    }
    const barId = Math.random() < 0.15 ? barIds[Math.floor(Math.random() * barIds.length)] : 'none';
    const tile = { uid: nextTileUid++, pipA, pipB, enhancement: enh, pipType, centerBar: 'none' };
    if (barId !== 'none') applyCenterBarToTile(tile, barId);
    out.push(tile);
  }
  return out;
}

let lastRenderedShopViewKey = null;

function renderShop() {
  if (typeof RunSave !== 'undefined') RunSave.save('shop');
  const modal = document.getElementById('modal-body');
  const p = state.shop.payout;
  const view = state.shop.activeModalView;
  const nextViewKey = view
    ? `${view.type}:${view.phase || ''}:${view.gamble?.id || view.bag?.id || view.enh?.id || ''}`
    : 'main';
  const viewChanged = nextViewKey !== lastRenderedShopViewKey;
  lastRenderedShopViewKey = nextViewKey;

  if (view && typeof renderGambleModalView === 'function' && renderGambleModalView(modal, view)) {
    if (viewChanged && typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
    return;
  }

  if (view && view.type === 'pick_enh') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">Apply ${view.enh.name}</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          <button onclick="cancelShopView()">Back</button>
        </div>
      </div>
      <div style="font-size:14px;color:var(--muted);text-align:center;">Pick 1 of these ${view.sample.length} tile${view.sample.length === 1 ? '' : 's'} from your bag to permanently ${view.enh.kind === 'pipType' ? 'paint' : view.enh.kind === 'centerBar' ? 'fit with a bar' : 'enhance'} (${view.enh.desc}):</div>
      <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
    `;
    const row = document.getElementById('pick-row');
    for (const t of view.sample) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      meta.textContent = formatTileFace(t);
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => {
        hideCoinTooltip();
        const real = state.masterBag.find(m => m.uid === t.uid);
        if (real) {
          if (view.enh.kind === 'pipType') real.pipType = view.enh.id;
          else if (view.enh.kind === 'centerBar') applyCenterBarToTile(real, view.enh.id);
          else real.enhancement = view.enh.id;
        }
        state.shop.activeModalView = null;
        renderShop();
      };
      row.appendChild(wrap);
    }
    if (viewChanged && typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
    return;
  }

  if (view && view.type === 'chisel') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">⚒ THE CHISEL — TRIM YOUR BAG (${state.masterBag.length} tiles)</div>
        <div class="shop-right-bar">
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          <button onclick="cancelShopView()">Back</button>
        </div>
      </div>
      <div style="font-size:14px;color:var(--muted);text-align:center;">Pick 1 tile to permanently shatter and remove from your bag:</div>
      <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
    `;
    const row = document.getElementById('pick-row');
    for (const t of view.sample) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      meta.textContent = `Shatter ${formatTileFace(t)}`;
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => {
        hideCoinTooltip();
        state.masterBag = state.masterBag.filter(m => m.uid !== t.uid);
        if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
        state.shop.activeModalView = null;
        renderShop();
      };
      row.appendChild(wrap);
    }
    if (viewChanged && typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
    return;
  }

  if (view && view.type === 'tile_draft') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">${view.bag.icon} ${view.bag.name}</div>
        <span style="color:var(--gold);font-weight:900;font-size:15px;">Pick ${view.picksLeft} tile(s) to add to your bag</span>
        <div class="shop-right-bar">
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          <button onclick="cancelShopView()">Skip Remaining</button>
        </div>
      </div>
      <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
    `;
    const row = document.getElementById('pick-row');
    for (const t of view.options) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      const highNote = t.pipA === 7 && t.pipB === 7 ? 'Double-7 Prism'
        : (t.pipB === 7 ? 'Lucky 7' : t.pipB === 8 ? 'Heavy 8' : t.pipB === 9 ? 'Crown 9' : 'Standard');
      const labels = [];
      if (t.enhancement && t.enhancement !== 'none') labels.push(t.enhancement.replace('_', ' '));
      if (t.pipType && t.pipType !== 'none') labels.push(`${t.pipType} pips`);
      if (t.centerBar && t.centerBar !== 'none') labels.push(t.centerBar.replace('_', ' '));
      meta.innerHTML = `<strong>${t.pipA}-${t.pipB}</strong><br>${labels.length ? labels.join(' + ') : highNote}`;
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => {
        hideCoinTooltip();
        state.masterBag.push(t);
        view.options = view.options.filter(o => o.uid !== t.uid);
        view.picksLeft--;
        if (view.picksLeft <= 0 || view.options.length === 0) state.shop.activeModalView = null;
        renderShop();
      };
      row.appendChild(wrap);
    }
    if (viewChanged && typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
    return;
  }

  if (view && view.type === 'mint_draft') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">🪙 COIN MINT GRAB BAG</div>
        <span style="color:var(--gold);font-weight:900;font-size:15px;">Pick 1 Coin (Slots: ${state.coins.length}/${state.maxCoinSlots})</span>
        <div class="shop-right-bar">
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          <button onclick="cancelShopView()">Skip Pack</button>
        </div>
      </div>
      <div class="pack-reveal">
        <div class="mint-draft-grid">
          ${view.options.map((c, idx) => `
            <div class="shop-coin-pedestal">
              <div class="big-shop-coin-wrap">
                <div class="big-shop-coin-shadow"></div>
                <div class="big-shop-coin" style="${getCoinStyleAttr(c)}">
                  <div class="glyph">${c.icon}</div>
                  <div class="rar">${c.preMod !== 'none' ? c.preMod.replace('_', ' ') : c.rarity}</div>
                </div>
              </div>
              <div class="pedestal-name">${c.name}</div>
              <div class="pedestal-trig">On ${c.trigger}</div>
              <div class="pedestal-fx">
                <span class="fx-pill h">H: ${c.headsText}</span>
                <span class="fx-pill t">T: ${c.tailsText}</span>
              </div>
              <button class="primary" style="width:100%;margin-top:4px;" ${state.coins.length >= state.maxCoinSlots ? 'disabled' : ''} onclick="pickMintCoin(${idx})">Take Coin</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    if (viewChanged && typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
    return;
  }

  const mod = state.shop.mod;
  const enh = state.shop.enh;
  const lp = state.lastPayout;
  const bp = state.baseTilePip ?? 3;
  const backBtnHtml = state.map?.bossCleared
    ? `<button class="primary" style="padding:11px 22px;font-size:14px;" onclick="enterNextSector()">★ Sector ${state.sector + 1} →</button>`
    : `<button class="primary" style="padding:11px 22px;font-size:14px;" onclick="openMapScreen()">← Metro Web</button>`;
  modal.innerHTML = `
    <div class="shop-top-header">
      <div class="shop-title-wrap">
        <div class="shop-title">★ FRUTIGER BOUTIQUE · SECTOR ${state.sector} ★</div>
        <div class="shop-payout-chips">
          ${lp ? `<span class="pay-chip total">LAST CLEAR +$${lp.totalPay}</span>` : ''}
          <span class="pay-chip">BAG: ${state.masterBag.length}</span>
          <span class="pay-chip">HAND: ${getEffectiveHandSize()} · DISCARD: ${getEffectiveDiscards()}</span>
          ${bp !== 3 ? `<span class="pay-chip" style="background:#009dff;color:#051324;">BASE: ${bp}-${bp}</span>` : ''}
          ${state.curses.length > 0 ? `<span class="pay-chip" style="border-color:#ff245b;color:#ff8aa6;">☠ ${state.curses.length} CURSE${state.curses.length > 1 ? 'S' : ''}</span>` : ''}
        </div>
      </div>
      <div id="shop-coin-tray" class="coin-rail"></div>
      <div class="shop-right-bar">
        <div class="bank-pill">$${state.money}</div>
        <button id="btn-shop-collection" class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        ${backBtnHtml}
      </div>
    </div>

    ${state.pendingModifier ? `<div class="boss-banner" style="border-color:var(--gold);color:var(--gold);background:rgba(255,212,0,0.16);margin-top:0;text-align:center;font-size:13px;">★ CLICK ANY 3D COIN IN THE TOP BAR ABOVE TO APPLY <strong>${state.pendingModifier.name.toUpperCase()}</strong> (${state.pendingModifier.desc})! ★</div>` : ''}

    <div class="shop-stage">
      <div class="shop-counter-top">
        ${state.shop.coins.map((c, i) => `
          <div class="shop-coin-pedestal ${c.sold ? 'is-sold' : ''}">
            <div class="price-sticker">${c.sold ? 'SOLD' : '$' + c.cost}</div>
            <div class="big-shop-coin-wrap">
              <div class="big-shop-coin-shadow"></div>
              <div class="big-shop-coin" style="${getCoinStyleAttr(c)}">
                <div class="glyph">${c.icon}</div>
                <div class="rar">${c.rarity}</div>
              </div>
            </div>
            <div class="pedestal-name">${c.name}</div>
            <div class="pedestal-trig">On ${c.trigger}</div>
            <div class="pedestal-fx">
              <span class="fx-pill h">H: ${c.headsText}</span>
              <span class="fx-pill t">T: ${c.tailsText}</span>
            </div>
            <button class="gold" style="width:100%;margin-top:2px;" ${c.sold || state.money < c.cost || state.coins.length >= state.maxCoinSlots ? 'disabled' : ''} onclick="buyShopCoin(${i})">${c.sold ? 'Sold' : (state.coins.length >= state.maxCoinSlots ? 'Slots Full' : 'Grab Coin · $'+c.cost)}</button>
          </div>
        `).join('')}

        <div class="shop-capsule mod-cap ${mod.sold ? 'is-sold' : ''}">
          <div class="price-sticker">${mod.sold ? 'SOLD' : '$' + mod.cost}</div>
          <div class="cap-ribbon">★ COIN MODIFIER ★</div>
          <div class="mod-emblem-big">${mod.badge}</div>
          <div class="cap-title">${mod.name}</div>
          <div class="cap-desc">${mod.desc}</div>
          <button class="purple" style="width:100%;margin-top:2px;" ${mod.sold || state.money < mod.cost || state.coins.length === 0 ? 'disabled' : ''} onclick="buyShopMod()">${mod.sold ? 'Sold' : 'Apply Mod · $'+mod.cost}</button>
        </div>

        <div class="shop-capsule enh-cap ${enh.sold ? 'is-sold' : ''}">
          <div class="price-sticker">${enh.sold ? 'SOLD' : '$' + enh.cost}</div>
          <div class="cap-ribbon">${enh.kind === 'pipType' ? '★ PIP PAINT KIT ★' : enh.kind === 'centerBar' ? '★ CENTER BAR KIT ★' : '★ TILE ENHANCE KIT ★'}</div>
          <div id="shop-enh-preview" style="transform:scale(0.86);margin:-8px 0;"></div>
          <div class="cap-title">${enh.name}</div>
          <div class="cap-desc">${enh.desc}</div>
          <button class="purple" style="width:100%;margin-top:2px;" ${enh.sold || state.money < enh.cost || getEligibleEnhTiles(enh).length === 0 ? 'disabled' : ''} onclick="buyShopEnh()">${enh.sold ? 'Sold' : getEligibleEnhTiles(enh).length === 0 ? 'All Tiles Match' : (enh.kind === 'pipType' ? 'Paint Pips' : enh.kind === 'centerBar' ? 'Install Bar' : 'Enhance Tile') + ' · $' + enh.cost}</button>
        </div>
      </div>

      <div class="shop-counter-bottom">
        ${state.shop.bags.map((b, i) => {
          const foilCls = b.kind === 'mint_bag' ? 'mint-foil' : b.kind === 'quarry_bag' ? 'quarry-foil' : 'tile-foil';
          return `
            <div class="booster-pack ${foilCls} ${b.sold ? 'is-sold' : ''}">
              <div class="price-sticker">${b.sold ? 'OPENED' : '$' + b.cost}</div>
              <div class="pack-icon-circle">${b.icon}</div>
              <div class="pack-title">${b.name}</div>
              <div class="pack-starburst">PICK ${b.picks} OF ${b.choices}</div>
              <div class="pack-desc">${b.desc}</div>
              <button class="gold" style="width:100%;margin-top:4px;" ${b.sold || state.money < b.cost ? 'disabled' : ''} onclick="buyGrabBag(${i})">${b.sold ? 'Opened' : 'Rip Open · $'+b.cost}</button>
            </div>
          `;
        }).join('')}

        <div class="shop-services-col">
          ${renderShopStampGamblePanel()}

          <div class="arcade-service-row">
            <button class="arcade-btn reroll" ${state.money < state.shop.rerollCost ? 'disabled' : ''} onclick="rerollShop()">
              <span>↻ REROLL</span>
              <span class="sub">New Stock · $${state.shop.rerollCost}</span>
            </button>
            <button class="arcade-btn chisel" ${state.shop.chiselUsed || state.money < 4 || state.masterBag.length <= 12 ? 'disabled' : ''} onclick="buyChisel()">
              <span>⚒ CHISEL</span>
              <span class="sub">${state.shop.chiselUsed ? 'Used' : 'Trim Tile · $4'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const previewEl = document.getElementById('shop-enh-preview');
  if (previewEl) {
    const sampleTile = enh.kind === 'pipType'
      ? { uid: -1, pipA: 5, pipB: 6, enhancement: 'none', pipType: enh.id, centerBar: 'none' }
      : enh.kind === 'centerBar'
      ? applyCenterBarToTile({ uid: -1, pipA: 5, pipB: 6, enhancement: 'none', pipType: 'none' }, enh.id)
      : { uid: -1, pipA: 5, pipB: 6, enhancement: enh.id, pipType: 'none', centerBar: 'none' };
    previewEl.appendChild(createHandTileDOM(sampleTile, false));
  }
  renderCoins();
  if ((viewChanged || state.pendingModifier) && typeof MobilePlatform !== 'undefined') {
    MobilePlatform.scrollOverlayToTop();
  }
}

window.cancelShopView = () => { state.shop.activeModalView = null; renderShop(); };

window.buyShopCoin = (i) => {
  const c = state.shop.coins[i];
  if (c.sold || state.money < c.cost || state.coins.length >= state.maxCoinSlots) return;
  state.money -= c.cost;
  c.sold = true;
  state.coins.push(cloneCoin(c));
  renderCoins(); renderShop(); updateScoreUI();
};

window.buyShopMod = () => {
  const m = state.shop.mod;
  if (m.sold || state.money < m.cost || state.coins.length === 0) return;
  state.money -= m.cost;
  m.sold = true;
  state.pendingModifier = m;
  renderCoins(); renderShop(); updateScoreUI();
};

function getEligibleEnhTiles(enh) {
  if (!enh) return [];
  if (enh.kind === 'pipType') {
    return state.masterBag.filter(t => (t.pipType || 'none') !== enh.id);
  }
  if (enh.kind === 'centerBar') {
    return state.masterBag.filter(t => (t.centerBar || 'none') !== enh.id);
  }
  return state.masterBag.filter(t => (t.enhancement || 'none') !== enh.id);
}

window.buyShopEnh = () => {
  const e = state.shop.enh;
  const eligible = getEligibleEnhTiles(e);
  if (e.sold || state.money < e.cost || eligible.length === 0) return;
  state.money -= e.cost;
  e.sold = true;
  state.shop.activeModalView = { type: 'pick_enh', enh: e, sample: shuffle([...eligible]).slice(0, 5) };
  renderShop(); updateScoreUI();
};

// === MASTER FORGE TREASURE — INTERACTIVE TILE FORGE SCREEN ===
window.createMasterForgeUpgrades = (count = 2) => {
  const enhPool = (ENHANCEMENTS || []).filter(e => e.id !== 'gold_inlaid');
  const pipPool = (PIP_TYPES || []);
  const upgrades = [];
  for (let i = 0; i < count; i++) {
    const usePip = pipPool.length > 0 && (enhPool.length === 0 || Math.random() < 0.45);
    const src = usePip ? pipPool : enhPool;
    const picked = src[Math.floor(Math.random() * src.length)];
    if (!picked) continue;
    upgrades.push({
      id: picked.id,
      kind: picked.kind,
      name: picked.name.replace(/\s+Kit$/i, ''),
      desc: picked.desc || '',
      status: 'pending',
      tileLabel: null,
      sample: null
    });
  }
  return upgrades;
};

window.skipCurrentForgeUpgrade = () => {
  hideCoinTooltip();
  const forge = state.pendingForge;
  if (!forge) { openPayoutScreen(true); return; }
  const cur = forge.upgrades.find(u => u.status === 'pending');
  if (cur) cur.status = 'skipped';
  openMasterForgeScreen();
};

window.skipAllForgeUpgrades = () => {
  hideCoinTooltip();
  const forge = state.pendingForge;
  if (forge) {
    for (const u of forge.upgrades) {
      if (u.status === 'pending') u.status = 'skipped';
    }
  }
  openPayoutScreen(true);
};

window.openMasterForgeScreen = () => {
  hideCoinTooltip();
  const forge = state.pendingForge;
  if (!forge || !forge.upgrades || forge.upgrades.length === 0) {
    openPayoutScreen(true);
    return;
  }
  const idx = forge.upgrades.findIndex(u => u.status === 'pending');
  if (idx === -1) {
    openPayoutScreen(true);
    return;
  }
  const upg = forge.upgrades[idx];
  const total = forge.upgrades.length;
  const remaining = forge.upgrades.filter(u => u.status === 'pending').length;

  if (!upg.sample) {
    const eligible = getEligibleEnhTiles(upg);
    upg.sample = shuffle([...eligible]).slice(0, 5);
  }

  document.body.classList.add('in-shop');
  const modal = document.getElementById('modal-body');
  const actionVerb = upg.kind === 'pipType' ? 'paint' : 'enhance';
  modal.innerHTML = `
    <div class="shop-top-header">
      <div class="shop-title">⚒ MASTER TILE FORGE (${idx + 1} / ${total})</div>
      <div class="shop-right-bar">
        <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        <button onclick="skipCurrentForgeUpgrade()">${remaining > 1 ? 'Skip This Forge' : 'Skip & Return'}</button>
        ${remaining > 1 ? `<button onclick="skipAllForgeUpgrades()">Skip All</button>` : ''}
      </div>
    </div>
    <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;">
      <div style="display:inline-block;padding:5px 14px;border-radius:999px;background:linear-gradient(180deg,#ffe24a 0%,#ff9800 100%);color:#120b00;font-weight:900;font-size:13px;box-shadow:3px 3px 0 #000;transform:skewX(-8deg);">
        ⚒ FORGE UPGRADE: ${upg.name.toUpperCase()}
      </div>
      <div style="font-size:14px;font-weight:800;color:#ffffff;text-shadow:1px 1px 0 #000;">
        ${upg.sample.length > 0
          ? `Pick 1 of these ${upg.sample.length} tile${upg.sample.length === 1 ? '' : 's'} from your bag to permanently ${actionVerb} (${upg.desc}) — or skip:`
          : `No eligible tiles left in your bag for ${upg.name}.`}
      </div>
    </div>
    <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
  `;

  const row = document.getElementById('pick-row');
  if (upg.sample.length === 0) {
    const btn = document.createElement('button');
    btn.className = 'primary';
    btn.textContent = remaining > 1 ? 'Continue to Next Forge →' : 'Return to Payout →';
    btn.onclick = () => skipCurrentForgeUpgrade();
    row.appendChild(btn);
  } else {
    for (const t of upg.sample) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      const tags = [];
      if (t.enhancement && t.enhancement !== 'none') tags.push(t.enhancement.replace('_', ' '));
      if (t.pipType && t.pipType !== 'none') tags.push(`${t.pipType} pips`);
      meta.innerHTML = `<strong>${formatTileFace(t)}</strong>${tags.length ? `<br>${tags.join(' + ')}` : ''}`;
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => {
        hideCoinTooltip();
        const real = state.masterBag.find(m => m.uid === t.uid);
        if (real) {
          if (upg.kind === 'pipType') real.pipType = upg.id;
          else real.enhancement = upg.id;
        }
        upg.status = 'applied';
        upg.tileLabel = formatTileFace(t);
        AudioFX.bagOpen();
        openMasterForgeScreen();
      };
      row.appendChild(wrap);
    }
  }
  document.getElementById('overlay').classList.add('show');
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
};

window.buyGrabBag = (i) => {
  const b = state.shop.bags[i];
  if (b.sold || state.money < b.cost) return;
  state.money -= b.cost;
  b.sold = true;
  AudioFX.bagOpen();

  if (b.kind === 'mint_bag') {
    const preModPool = ['weighted', 'weighted_tails', 'magnetic', 'polarized'];
    const picks = pickEligibleCoins(b.choices).map(c => {
      const preMod = Math.random() < 0.35 ? preModPool[Math.floor(Math.random() * preModPool.length)] : 'none';
      return { ...c, preMod };
    });
    state.shop.activeModalView = { type: 'mint_draft', bag: b, options: picks };
  } else {
    state.shop.activeModalView = {
      type: 'tile_draft', bag: b, picksLeft: b.picks, options: generateGrabBagTiles(b)
    };
  }
  renderShop(); updateScoreUI();
};

window.pickMintCoin = (idx) => {
  const view = state.shop.activeModalView;
  if (!view || state.coins.length >= state.maxCoinSlots) return;
  const c = view.options[idx];
  state.coins.push(cloneCoin(c, c.preMod));
  state.shop.activeModalView = null;
  renderCoins(); renderShop(); updateScoreUI();
};

window.buyChisel = () => {
  const shatterable = state.masterBag.filter(t => t.centerBar !== 'rebar');
  if (state.shop.chiselUsed || state.money < 4 || state.masterBag.length <= 12 || shatterable.length === 0) return;
  state.money -= 4;
  state.shop.chiselUsed = true;
  state.shop.activeModalView = { type: 'chisel', sample: shuffle([...shatterable]).slice(0, 5) };
  renderShop(); updateScoreUI();
};

window.rerollShop = () => {
  if (state.money < state.shop.rerollCost) return;
  state.money -= state.shop.rerollCost;
  state.shop.rerollCost++;
  rollMainStock();
  renderShop(); updateScoreUI();
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
};

window.advanceBlind = () => {
  state.blindIndex++;
  if (state.blindIndex > 2) {
    state.blindIndex = 0;
    state.ante++;
    rollSectorStampCard();
  }
  startBlind();
};

window.sellCoin = (idx) => {
  const c = state.coins.splice(idx, 1)[0];
  state.money += Math.floor(c.cost / 2);
  renderCoins(); renderShop(); updateScoreUI();
};

function openGameOver() {
  state.runEnded = true;
  if (typeof RunSave !== 'undefined') RunSave.clear();
  hideCoinTooltip();
  document.body.classList.add('in-shop');
  const modal = document.getElementById('modal-body');
  modal.innerHTML = `
    <div class="pack-reveal">
      <div class="shop-title" style="font-size:32px;">RUN ENDED — ANTE ${state.ante}</div>
      <div style="font-size:18px;font-weight:800;">Final Node Score: <strong style="color:var(--gold);">${state.roundScore.toLocaleString()}</strong> / ${state.targetScore.toLocaleString()}</div>
      <button class="primary" style="padding:14px 32px;font-size:16px;" onclick="startNewRun()">Start New Run</button>
    </div>
  `;
  document.getElementById('overlay').classList.add('show');
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.scrollOverlayToTop();
}
