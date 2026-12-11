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
    const tile = { uid: nextTileUid++, pipA, pipB, enhancement: enh, pipType, pipTypeA: pipType, pipTypeB: pipType, centerBar: 'none' };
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
          if (view.enh.kind === 'pipType') setTilePipTypes(real, view.enh.id, view.enh.id);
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
    return state.masterBag.filter(t => {
      const [a, b] = getTilePipTypes(t);
      return a !== enh.id || b !== enh.id;
    });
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

// === MASTER FORGE TREASURE — 2-TILE CRAFTING WORKBENCH ===
function cloneForgeTile(t) {
  const [ptA, ptB] = getTilePipTypes(t);
  return {
    ...t,
    enhancement: t.enhancement || 'none',
    pipTypeA: ptA,
    pipTypeB: ptB,
    pipType: (ptA === ptB) ? ptA : (ptA !== 'none' ? ptA : ptB),
    centerBar: t.centerBar || 'none'
  };
}

window.createMasterForgeSession = () => {
  const pool = shuffle([...(state.masterBag || [])]);
  if (pool.length < 2) return null;
  const a = cloneForgeTile(pool[0]);
  const b = cloneForgeTile(pool[1]);
  return {
    status: 'pending',
    mode: 'pips',
    origA: cloneForgeTile(a),
    origB: cloneForgeTile(b),
    tileA: a,
    tileB: b,
    resultLabel: null
  };
};

// Backward-compatible alias
window.createMasterForgeUpgrades = () => {
  const s = window.createMasterForgeSession();
  return s ? [s] : [];
};

function getPendingForgeSessions() {
  if (!state.pendingForge) return [];
  if (Array.isArray(state.pendingForge.sessions)) return state.pendingForge.sessions;
  return [];
}

function getActiveForgeSession() {
  return getPendingForgeSessions().find(s => s.status === 'pending') || null;
}

window.setForgeMode = (mode) => {
  const s = getActiveForgeSession();
  if (!s) return;
  s.mode = mode;
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  openMasterForgeScreen();
};

window.flipForgeTile = (which) => {
  const s = getActiveForgeSession();
  if (!s) return;
  const t = which === 'A' ? s.tileA : s.tileB;
  const tmpP = t.pipA; t.pipA = t.pipB; t.pipB = tmpP;
  const [ptA, ptB] = getTilePipTypes(t);
  setTilePipTypes(t, ptB, ptA);
  if (typeof AudioFX !== 'undefined') AudioFX.clack(3);
  openMasterForgeScreen();
};

window.swapForgePart = (part) => {
  const s = getActiveForgeSession();
  if (!s) return;
  const a = s.tileA;
  const b = s.tileB;
  if (part === 'pipA') {
    const tmp = a.pipA; a.pipA = b.pipA; b.pipA = tmp;
  } else if (part === 'pipB') {
    const tmp = a.pipB; a.pipB = b.pipB; b.pipB = tmp;
  } else if (part === 'paintA') {
    const [aA, aB] = getTilePipTypes(a);
    const [bA, bB] = getTilePipTypes(b);
    setTilePipTypes(a, bA, aB);
    setTilePipTypes(b, aA, bB);
  } else if (part === 'paintB') {
    const [aA, aB] = getTilePipTypes(a);
    const [bA, bB] = getTilePipTypes(b);
    setTilePipTypes(a, aA, bB);
    setTilePipTypes(b, bA, aB);
  } else if (part === 'material') {
    const tmp = a.enhancement || 'none';
    a.enhancement = b.enhancement || 'none';
    b.enhancement = tmp;
  } else if (part === 'bar') {
    const tmpBar = a.centerBar || 'none';
    const tmpCh = a.barCharge;
    const tmpSeg = a.barSegments;
    a.centerBar = b.centerBar || 'none';
    if (b.barCharge !== undefined) a.barCharge = b.barCharge; else delete a.barCharge;
    if (b.barSegments !== undefined) a.barSegments = b.barSegments; else delete a.barSegments;
    b.centerBar = tmpBar;
    if (tmpCh !== undefined) b.barCharge = tmpCh; else delete b.barCharge;
    if (tmpSeg !== undefined) b.barSegments = tmpSeg; else delete b.barSegments;
  }
  if (typeof AudioFX !== 'undefined') AudioFX.clack(4);
  openMasterForgeScreen();
};

window.resetForgeSession = () => {
  const s = getActiveForgeSession();
  if (!s) return;
  s.tileA = cloneForgeTile(s.origA);
  s.tileB = cloneForgeTile(s.origB);
  if (typeof AudioFX !== 'undefined') AudioFX.clack(1);
  openMasterForgeScreen();
};

window.commitForgeSession = () => {
  hideCoinTooltip();
  const s = getActiveForgeSession();
  if (!s) { openPayoutScreen(true); return; }
  const applyToMaster = (crafted) => {
    const real = state.masterBag.find(m => m.uid === crafted.uid);
    if (!real) return;
    real.pipA = crafted.pipA;
    real.pipB = crafted.pipB;
    real.enhancement = crafted.enhancement || 'none';
    const [ptA, ptB] = getTilePipTypes(crafted);
    setTilePipTypes(real, ptA, ptB);
    real.centerBar = crafted.centerBar || 'none';
    if (crafted.barCharge !== undefined) real.barCharge = crafted.barCharge; else delete real.barCharge;
    if (crafted.barSegments !== undefined) real.barSegments = crafted.barSegments; else delete real.barSegments;
  };
  applyToMaster(s.tileA);
  applyToMaster(s.tileB);
  s.status = 'forged';
  s.resultLabel = `${formatTileFace(s.tileA)} & ${formatTileFace(s.tileB)}`;
  if (typeof AudioFX !== 'undefined') AudioFX.bagOpen();
  if (typeof RunSave !== 'undefined') RunSave.save('payout');
  openMasterForgeScreen();
};

window.skipCurrentForgeUpgrade = () => {
  hideCoinTooltip();
  const s = getActiveForgeSession();
  if (s) s.status = 'skipped';
  openMasterForgeScreen();
};

window.skipAllForgeUpgrades = () => {
  hideCoinTooltip();
  for (const s of getPendingForgeSessions()) {
    if (s.status === 'pending') s.status = 'skipped';
  }
  openPayoutScreen(true);
};

function shortPaintName(id) {
  if (!id || id === 'none') return 'Plain';
  const map = { gilded: 'Gold', rainbow: 'Rainbow', iron: 'Iron', vampire: 'Vamp', clover: 'Clover', math: 'Math' };
  return map[id] || id;
}

function shortBarName(t) {
  const b = t?.centerBar || 'none';
  if (b === 'none') return 'None';
  if (b === 'gold_bar') return 'Gold Bar';
  if (b === 'crowbar') return 'Crowbar';
  if (b === 'progress_bar') return `Prog ${typeof t.barCharge === 'number' ? t.barCharge : 0}/3`;
  if (b === 'chocolate_bar') return `Choco ${typeof t.barSegments === 'number' ? t.barSegments : 5}/5`;
  if (b === 'rebar') return 'Rebar';
  return b.replace('_', ' ');
}

function shortMatName(id) {
  if (!id || id === 'none') return 'Standard';
  return id.charAt(0).toUpperCase() + id.slice(1).replace('_', ' ');
}

function formatForgeTileSummary(t) {
  const [ptA, ptB] = getTilePipTypes(t);
  const paintStr = (ptA === ptB)
    ? (ptA === 'none' ? '' : `${shortPaintName(ptA)} Pips`)
    : `${shortPaintName(ptA)} / ${shortPaintName(ptB)}`;
  const parts = [];
  if (t.enhancement && t.enhancement !== 'none') parts.push(shortMatName(t.enhancement));
  if (paintStr) parts.push(paintStr);
  if (t.centerBar && t.centerBar !== 'none') parts.push(shortBarName(t));
  return parts.length ? parts.join(' · ') : 'Standard Tile';
}

window.openMasterForgeScreen = () => {
  hideCoinTooltip();
  const sessions = getPendingForgeSessions();
  const idx = sessions.findIndex(s => s.status === 'pending');
  if (idx === -1) {
    openPayoutScreen(true);
    return;
  }
  const s = sessions[idx];
  const total = sessions.length;
  const remaining = sessions.filter(x => x.status === 'pending').length;
  const a = s.tileA;
  const b = s.tileB;
  const [aPtA, aPtB] = getTilePipTypes(a);
  const [bPtA, bPtB] = getTilePipTypes(b);
  const mode = s.mode || 'pips';

  let centerControlsHtml = '';
  if (mode === 'pips') {
    centerControlsHtml = `
      <button class="forge-swap-btn" onclick="swapForgePart('pipA')">
        <span class="fsb-label">TOP PIP</span>
        <span class="fsb-val">${a.pipA === -1 ? '★' : a.pipA} ⇄ ${b.pipA === -1 ? '★' : b.pipA}</span>
      </button>
      <button class="forge-swap-btn" onclick="swapForgePart('pipB')">
        <span class="fsb-label">BOTTOM PIP</span>
        <span class="fsb-val">${a.pipB === -1 ? '★' : a.pipB} ⇄ ${b.pipB === -1 ? '★' : b.pipB}</span>
      </button>
    `;
  } else if (mode === 'paint') {
    centerControlsHtml = `
      <button class="forge-swap-btn" onclick="swapForgePart('paintA')">
        <span class="fsb-label">TOP PAINT</span>
        <span class="fsb-val">${shortPaintName(aPtA)} ⇄ ${shortPaintName(bPtA)}</span>
      </button>
      <button class="forge-swap-btn" onclick="swapForgePart('paintB')">
        <span class="fsb-label">BOT PAINT</span>
        <span class="fsb-val">${shortPaintName(aPtB)} ⇄ ${shortPaintName(bPtB)}</span>
      </button>
    `;
  } else if (mode === 'material') {
    centerControlsHtml = `
      <button class="forge-swap-btn single" onclick="swapForgePart('material')">
        <span class="fsb-label">SWAP MATERIAL</span>
        <span class="fsb-val">${shortMatName(a.enhancement)} ⇄ ${shortMatName(b.enhancement)}</span>
      </button>
    `;
  } else if (mode === 'bar') {
    centerControlsHtml = `
      <button class="forge-swap-btn single" onclick="swapForgePart('bar')">
        <span class="fsb-label">SWAP CENTER BAR</span>
        <span class="fsb-val">${shortBarName(a)} ⇄ ${shortBarName(b)}</span>
      </button>
    `;
  }

  document.body.classList.add('in-shop');
  const modal = document.getElementById('modal-body');
  modal.innerHTML = `
    <div class="shop-top-header">
      <div class="shop-title">${typeof getTreasureIconHtml === 'function' ? getTreasureIconHtml({ id: 'forge' }, 22) : '💿'} TILE REMIX${total > 1 ? ` (${idx + 1}/${total})` : ''}</div>
      <div class="shop-right-bar">
        <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        <button onclick="skipCurrentForgeUpgrade()">${remaining > 1 ? 'Skip' : 'Skip & Return'}</button>
      </div>
    </div>

    <div class="forge-workbench">
      <div class="forge-subtitle">Swap any parts between these 2 tiles — you keep both crafted tiles!</div>

      <div class="forge-mode-row" role="tablist">
        <button class="forge-mode-btn ${mode === 'pips' ? 'active' : ''}" onclick="setForgeMode('pips')">⚅ PIPS</button>
        <button class="forge-mode-btn ${mode === 'paint' ? 'active' : ''}" onclick="setForgeMode('paint')">🎨 PAINT</button>
        <button class="forge-mode-btn ${mode === 'material' ? 'active' : ''}" onclick="setForgeMode('material')">🧱 MATERIAL</button>
        <button class="forge-mode-btn ${mode === 'bar' ? 'active' : ''}" onclick="setForgeMode('bar')">▬ BAR</button>
      </div>

      <div class="forge-stage">
        <div class="forge-tile-col">
          <div class="forge-tile-slot" id="forge-slot-a"></div>
          <button class="forge-flip-btn" onclick="flipForgeTile('A')">↕ FLIP TILE</button>
          <div class="forge-tile-meta"><strong>${formatTileFace(a)}</strong><span>${formatForgeTileSummary(a)}</span></div>
        </div>

        <div class="forge-swap-col">
          ${centerControlsHtml}
        </div>

        <div class="forge-tile-col">
          <div class="forge-tile-slot" id="forge-slot-b"></div>
          <button class="forge-flip-btn" onclick="flipForgeTile('B')">↕ FLIP TILE</button>
          <div class="forge-tile-meta"><strong>${formatTileFace(b)}</strong><span>${formatForgeTileSummary(b)}</span></div>
        </div>
      </div>

      <div class="forge-actions">
        <button class="forge-reset-btn" onclick="resetForgeSession()">↺ Reset</button>
        <button class="gold forge-commit-btn" onclick="commitForgeSession()">⚒ FORGE BOTH TILES</button>
      </div>
    </div>
  `;

  const slotA = document.getElementById('forge-slot-a');
  const slotB = document.getElementById('forge-slot-b');
  if (slotA) {
    slotA.appendChild(createHandTileDOM(a, false));
    slotA.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(a, slotA); });
    slotA.addEventListener('mouseleave', hideCoinTooltip);
  }
  if (slotB) {
    slotB.appendChild(createHandTileDOM(b, false));
    slotB.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(b, slotB); });
    slotB.addEventListener('mouseleave', hideCoinTooltip);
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
