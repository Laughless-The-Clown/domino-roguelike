// === PER-SECTOR STAMP CARD & SHOP 50/50 GAMBLE ENGINE ===

function formatTileFace(t) {
  if (!t) return '';
  const [a, b] = getTilePips(t);
  return `${a === -1 ? '★' : a}-${b === -1 ? '★' : b}`;
}

function isGambleEligible(g) {
  if (!g) return false;
  switch (g.id) {
    case 'wild_pip_roulette':
      return state.masterBag.some(t => t.pipA !== -1 && t.pipB !== -1);
    case 'clone_or_shatter':
      return state.masterBag.length > 8;
    case 'anchor_shift': {
      const bp = state.baseTilePip ?? 3;
      return bp > 0 && bp < 7;
    }
    case 'high_low_double':
      return state.masterBag.some(t => t.pipA !== t.pipB && t.pipA !== -1 && t.pipB !== -1);
    case 'pip_surge':
      return state.masterBag.some(t => t.pipA !== -1 || t.pipB !== -1);
    case 'mint_or_crack':
      return state.coins.length > 0;
    case 'phantom_or_obsidian':
      return state.masterBag.length > 0;
    default:
      return true;
  }
}

function rollShopGamble() {
  if (!SHOP_GAMBLES || SHOP_GAMBLES.length === 0) return null;
  let eligible = SHOP_GAMBLES.filter(isGambleEligible);
  if (eligible.length === 0) eligible = SHOP_GAMBLES;
  if (eligible.length > 1 && state.lastGambleId) {
    const fresh = eligible.filter(g => g.id !== state.lastGambleId);
    if (fresh.length > 0) eligible = fresh;
  }
  const picked = eligible[Math.floor(Math.random() * eligible.length)];
  state.lastGambleId = picked.id;
  return { ...picked, sold: false, backedOut: false };
}

function renderStampDotsHTML(card, punchIdx = -1) {
  if (!card) return '';
  const dots = [];
  for (let i = 0; i < card.needed; i++) {
    const filled = i < card.stamps;
    const isNew = i === punchIdx;
    dots.push(
      `<div class="stamp-hole ${filled ? 'is-stamped' : ''} ${isNew ? 'just-punched' : ''}" title="Stamp ${i + 1}/${card.needed}">${filled ? '★' : (i + 1)}</div>`
    );
  }
  return dots.join('');
}

function renderShopStampGamblePanel() {
  const card = state.stampCard;
  const g = state.shop?.gamble;

  const stampHeaderHtml = card && card.reward
    ? `
      <div class="stamp-card-strip ${card.completed ? 'is-complete' : ''}" title="${card.reward.name}: ${card.reward.desc}">
        <div class="stamp-strip-top">
          <span class="stamp-kicker">★ S${state.sector} STAMP CARD</span>
          <span class="stamp-count-pill">${card.completed ? 'CLAIMED ✓' : `${card.stamps}/${card.needed}`}</span>
        </div>
        <div class="stamp-prize-row">
          <strong class="stamp-prize-name">${card.reward.name}</strong>
          <span class="stamp-prize-desc">${card.reward.desc}</span>
        </div>
        <div class="stamp-holes-row">${renderStampDotsHTML(card)}</div>
      </div>
    `
    : `
      <div class="stamp-card-strip is-complete">
        <div class="stamp-strip-top">
          <span class="stamp-kicker">★ STAMP CARD</span>
          <span class="stamp-count-pill">ALL OWNED ✓</span>
        </div>
        <div class="stamp-prize-row">
          <strong class="stamp-prize-name">Master Collector</strong>
          <span class="stamp-prize-desc">All permanent bonuses unlocked!</span>
        </div>
      </div>
    `;

  if (!g) {
    return `<div class="stamp-gamble-panel">${stampHeaderHtml}</div>`;
  }

  const eligible = isGambleEligible(g);
  const canAfford = state.money >= g.cost;
  const disabled = g.sold || !canAfford || !eligible;
  const stampBonusTag = (card && card.reward && !card.completed) ? ' · +1 ★' : '';
  const btnText = g.backedOut
    ? 'Backed Out (Next Node)'
    : g.sold
    ? 'Flipped · Next Node'
    : !eligible
    ? 'No Valid Targets'
    : `Flip 50/50 · $${g.cost}`;

  return `
    <div class="stamp-gamble-panel">
      ${stampHeaderHtml}
      <div class="gamble-ticket ${g.sold ? 'is-sold' : ''}">
        <div class="price-sticker">${g.sold ? (g.backedOut ? 'PASS' : 'USED') : '$' + g.cost}</div>
        <div class="gamble-kicker">50/50 GAMBLE · ${g.tag}${stampBonusTag}</div>
        <div class="gamble-title">${g.icon} ${g.name}</div>
        <div class="gamble-desc">${g.desc}</div>
        <button class="gold" style="width:100%;margin-top:2px;padding:7px 10px;font-size:12.5px;" ${disabled ? 'disabled' : ''} onclick="buyShopGamble()">${btnText}</button>
      </div>
    </div>
  `;
}

function showGambleResult(payload) {
  const stampRes = payload.skipStamp ? null : awardStamp(1);
  if (stampRes?.completedNow) {
    AudioFX.scoreSlam();
  } else if (payload.tone === 'win') {
    AudioFX.bagOpen();
  } else {
    AudioFX.clack(2);
  }
  state.shop.activeModalView = {
    type: 'gamble_result',
    ...payload,
    stampRes
  };
  renderCoins();
  renderShop();
  updateScoreUI();
}

window.buyShopGamble = () => {
  const g = state.shop?.gamble;
  if (!g || g.sold || state.money < g.cost || !isGambleEligible(g)) return;
  state.money -= g.cost;
  g.sold = true;
  AudioFX.bagOpen();

  if (g.mode === 'pick_stake') {
    state.shop.activeModalView = { type: 'gamble_don', gamble: g };
    renderShop();
    updateScoreUI();
    return;
  }

  if (g.mode === 'pick_wild') {
    const eligible = state.masterBag.filter(t => t.pipA !== -1 && t.pipB !== -1);
    state.shop.activeModalView = {
      type: 'gamble_wild',
      gamble: g,
      sample: shuffle([...eligible]).slice(0, 5)
    };
    renderShop();
    updateScoreUI();
    return;
  }

  if (g.mode === 'pick_clone') {
    state.shop.activeModalView = {
      type: 'gamble_clone',
      gamble: g,
      sample: shuffle([...state.masterBag]).slice(0, 5)
    };
    renderShop();
    updateScoreUI();
    return;
  }

  resolveInstantGamble(g);
};

window.resolveDoubleOrNothing = (pct) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_don') return;
  const bank = state.money;
  let stake = 0;
  if (bank > 0) {
    stake = pct >= 100 ? bank : Math.min(bank, Math.max(1, Math.round((bank * pct) / 100)));
  }
  const win = Math.random() < 0.5;
  if (win) {
    state.money += stake;
  } else {
    state.money = Math.max(0, state.money - stake);
  }
  showGambleResult({
    gamble: view.gamble,
    tone: win ? 'win' : 'loss',
    badge: win ? 'HEADS · DOUBLED!' : 'TAILS · BUST!',
    headline: win
      ? (stake > 0 ? `Won +$${stake} on ${pct}% stake!` : 'Won on $0 stake (Free Stamp!)')
      : (stake > 0 ? `Lost -$${stake} on ${pct}% stake!` : 'Busted on $0 stake (Still Stamped!)'),
    detail: `Bank is now $${state.money}.`,
    previewTile: null
  });
};

window.pickWildRouletteTile = (uid) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_wild') return;
  hideCoinTooltip();
  const real = state.masterBag.find(m => m.uid === uid);
  if (!real) {
    state.shop.activeModalView = null;
    renderShop();
    return;
  }
  const before = formatTileFace(real);
  const hitTop = Math.random() < 0.5;
  const replacedPip = hitTop ? real.pipA : real.pipB;
  if (hitTop) real.pipA = -1;
  else real.pipB = -1;
  const after = formatTileFace(real);

  showGambleResult({
    gamble: view.gamble,
    tone: 'wild',
    badge: hitTop ? 'TOP HALF → ★ WILD!' : 'BOTTOM HALF → ★ WILD!',
    headline: `${before} transformed into ${after}!`,
    detail: `Replaced the ${replacedPip}-pip half with Wild (★). It now matches any pip on the board!`,
    previewTile: real
  });
};

window.backOutWildRoulette = () => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_wild') return;
  hideCoinTooltip();
  if (state.shop?.gamble) state.shop.gamble.backedOut = true;
  state.shop.activeModalView = null;
  AudioFX.clack(1);
  if (typeof showBanner === 'function') {
    showBanner(`BACKED OUT · $${view.gamble.cost} FORFEITED · NO STAMP`, 'linear-gradient(90deg, #ff245b, #ff8800)', '#ffffff');
  }
  renderShop();
  updateScoreUI();
};

window.pickCloneOrShatterTile = (uid) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_clone') return;
  hideCoinTooltip();
  const real = state.masterBag.find(m => m.uid === uid);
  if (!real) {
    state.shop.activeModalView = null;
    renderShop();
    return;
  }
  const face = formatTileFace(real);
  const win = Math.random() < 0.5;
  let previewTile = { ...real };
  if (win) {
    const copy = { ...real, uid: nextTileUid++ };
    state.masterBag.push(copy);
    previewTile = copy;
  } else {
    state.masterBag = state.masterBag.filter(m => m.uid !== uid);
  }

  showGambleResult({
    gamble: view.gamble,
    tone: win ? 'win' : 'loss',
    badge: win ? 'HEADS · CLONED!' : 'TAILS · SHATTERED!',
    headline: win ? `Duplicated ${face} into your bag!` : `${face} shattered into dust!`,
    detail: win
      ? `Your bag now has ${state.masterBag.length} tiles (+1 exact copy).`
      : `Permanently removed from your bag (${state.masterBag.length} tiles left).`,
    previewTile,
    shatteredPreview: !win
  });
};

function resolveInstantGamble(g) {
  const win = Math.random() < 0.5;

  if (g.id === 'anchor_shift') {
    const prev = state.baseTilePip ?? 3;
    const next = win ? Math.min(7, prev + 1) : Math.max(0, prev - 1);
    state.baseTilePip = next;
    showGambleResult({
      gamble: g,
      tone: win ? 'win' : 'loss',
      badge: win ? 'HEADS · ANCHOR +1/+1!' : 'TAILS · ANCHOR -1/-1!',
      headline: `Starting Tile shifted: ${prev}-${prev} → ${next}-${next}!`,
      detail: next === 7
        ? 'Every node now opens on a Lucky 7-7 Double (bridges to 6, 7, or ★)!'
        : `Every node now opens with a ${next}-${next} center Double.`,
      previewTile: { uid: -1, pipA: next, pipB: next, enhancement: 'none', pipType: 'none' }
    });
    return;
  }

  if (g.id === 'high_low_double') {
    const pool = state.masterBag.filter(t => t.pipA !== t.pipB && t.pipA !== -1 && t.pipB !== -1);
    const t = pool[Math.floor(Math.random() * pool.length)];
    if (!t) {
      showGambleResult({ gamble: g, tone: 'loss', badge: 'NO TARGET', headline: 'No non-double tiles available.', detail: 'Stamp awarded anyway!', previewTile: null });
      return;
    }
    const before = formatTileFace(t);
    const hi = Math.max(t.pipA, t.pipB);
    const lo = Math.min(t.pipA, t.pipB);
    const target = win ? hi : lo;
    t.pipA = target;
    t.pipB = target;
    showGambleResult({
      gamble: g,
      tone: win ? 'win' : 'loss',
      badge: win ? 'HEADS · HIGH DOUBLE!' : 'TAILS · LOW DOUBLE!',
      headline: `${before} forged into a ${target}-${target} Double!`,
      detail: win ? 'Matched the higher pip for extra base value & branching!' : 'Matched the lower pip — still splits into 3 arms as a Double!',
      previewTile: t
    });
    return;
  }

  if (g.id === 'pip_surge') {
    const pool = state.masterBag.filter(t => t.pipA !== -1 || t.pipB !== -1);
    const t = pool[Math.floor(Math.random() * pool.length)];
    if (!t) {
      showGambleResult({ gamble: g, tone: 'loss', badge: 'NO TARGET', headline: 'No eligible tiles available.', detail: 'Stamp awarded anyway!', previewTile: null });
      return;
    }
    const before = formatTileFace(t);
    const side = (t.pipA !== -1 && t.pipB !== -1) ? (Math.random() < 0.5 ? 'pipA' : 'pipB') : (t.pipA !== -1 ? 'pipA' : 'pipB');
    t[side] = win ? Math.min(9, t[side] + 2) : Math.max(0, t[side] - 2);
    const after = formatTileFace(t);
    showGambleResult({
      gamble: g,
      tone: win ? 'win' : 'loss',
      badge: win ? 'HEADS · +2 PIPS!' : 'TAILS · -2 PIPS!',
      headline: `${before} surged to ${after}!`,
      detail: win && t[side] >= 7
        ? `Pushed into a High-Pip ${t[side]} tile!`
        : (win ? 'Permanent pip upgrade in your bag.' : 'Lost 2 pips on one half.'),
      previewTile: t
    });
    return;
  }

  if (g.id === 'mint_or_crack') {
    const coin = state.coins[Math.floor(Math.random() * state.coins.length)];
    if (!coin) {
      showGambleResult({ gamble: g, tone: 'loss', badge: 'NO COINS', headline: 'No owned Coins to modify.', detail: 'Stamp awarded anyway!', previewTile: null });
      return;
    }
    if (win) {
      const strongMods = ['weighted', 'weighted_tails', 'double_headed', 'double_tailed', 'magnetic', 'polarized'];
      const filtered = strongMods.filter(id => id !== coin.modifier);
      const modId = filtered[Math.floor(Math.random() * filtered.length)] || 'weighted';
      const modDef = COIN_MODIFIERS.find(m => m.id === modId);
      coin.modifier = modId;
      coin.headsChance = getHeadsChanceForModifier(modId);
      showGambleResult({
        gamble: g,
        tone: 'win',
        badge: 'HEADS · MINTED!',
        headline: `${coin.name} gained ${modDef ? modDef.name : modId}!`,
        detail: modDef ? modDef.desc : 'Permanent coin modifier applied.',
        previewCoin: coin
      });
    } else {
      coin.modifier = 'cracked';
      coin.headsChance = getHeadsChanceForModifier('cracked');
      showGambleResult({
        gamble: g,
        tone: 'loss',
        badge: 'TAILS · CRACKED!',
        headline: `${coin.name} turned Cracked!`,
        detail: 'Triggers BOTH Heads & Tails on every hit, with a 1-in-4 chance to shatter after a round.',
        previewCoin: coin
      });
    }
    return;
  }

  if (g.id === 'quarry_gamble') {
    let tile;
    if (win) {
      if (Math.random() < 0.25) {
        tile = { uid: nextTileUid++, pipA: 7, pipB: 7, enhancement: 'none', pipType: 'none' };
      } else {
        const pipA = [3, 4, 5, 6][Math.floor(Math.random() * 4)];
        const pipB = [7, 8, 9][Math.floor(Math.random() * 3)];
        tile = { uid: nextTileUid++, pipA, pipB, enhancement: 'none', pipType: 'none' };
      }
    } else {
      tile = { uid: nextTileUid++, pipA: 0, pipB: 0, enhancement: 'none', pipType: 'none' };
    }
    state.masterBag.push(tile);
    showGambleResult({
      gamble: g,
      tone: win ? 'win' : 'loss',
      badge: win ? 'HEADS · RARE HIGH-PIP!' : 'TAILS · 0-0 BLANK!',
      headline: `Added ${formatTileFace(tile)} to your bag!`,
      detail: win
        ? 'Struck rare Quarry ore — high-pip bonus added to your bag!'
        : 'Pulled a 0-0 Blank Double (still splits arms & triggers Blanket Ducat!).',
      previewTile: tile
    });
    return;
  }

  if (g.id === 'phantom_or_obsidian') {
    const preferred = state.masterBag.filter(t => t.enhancement !== 'phantom' && t.enhancement !== 'obsidian');
    const pool = preferred.length > 0 ? preferred : state.masterBag;
    const t = pool[Math.floor(Math.random() * pool.length)];
    if (!t) {
      showGambleResult({ gamble: g, tone: 'loss', badge: 'NO TARGET', headline: 'No tiles in bag.', detail: 'Stamp awarded!', previewTile: null });
      return;
    }
    t.enhancement = win ? 'phantom' : 'obsidian';
    showGambleResult({
      gamble: g,
      tone: win ? 'win' : 'loss',
      badge: win ? 'HEADS · PHANTOM!' : 'TAILS · OBSIDIAN!',
      headline: `${formatTileFace(t)} became ${win ? 'Phantom' : 'Obsidian'}!`,
      detail: win
        ? 'Free Placement: placing this tile never costs a Placement!'
        : '+40 Pips & +4 Mult, but stops the scoring wave past it.',
      previewTile: t
    });
    return;
  }

  if (g.id === 'curse_broker') {
    if (win) {
      if (state.curses.length > 0) {
        const removed = state.curses.shift();
        showGambleResult({
          gamble: g,
          tone: 'win',
          badge: 'HEADS · CLEANSED!',
          headline: `Cleansed Curse: ${removed.name}!`,
          detail: `Removed "${removed.desc}" permanently.`
        });
      } else {
        state.money += 14;
        showGambleResult({
          gamble: g,
          tone: 'win',
          badge: 'HEADS · JACKPOT!',
          headline: 'Uncursed Broker Bonus: +$14!',
          detail: `Bank is now $${state.money}.`
        });
      }
    } else {
      const curse = { ...CURSE_DEFS[Math.floor(Math.random() * CURSE_DEFS.length)] };
      state.curses.push(curse);
      state.money += 4;
      showGambleResult({
        gamble: g,
        tone: 'loss',
        badge: 'TAILS · CURSED!',
        headline: `Took Curse: ${curse.name} (${curse.short})!`,
        detail: `${curse.desc} Pocketed +$4 hush money (Bank: $${state.money}).`
      });
    }
    return;
  }
}

function renderGambleModalView(modal, view) {
  if (!view) return false;

  if (view.type === 'gamble_don') {
    const bank = state.money;
    const stakes = [10, 50, 100].map(pct => ({
      pct,
      amt: bank > 0 ? (pct >= 100 ? bank : Math.min(bank, Math.max(1, Math.round((bank * pct) / 100)))) : 0
    }));
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">🎲 DOUBLE OR NOTHING — CHOOSE YOUR STAKE</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        </div>
      </div>
      <div class="pack-reveal">
        <div class="gamble-prompt-sub">Entry fee paid! Pick how much of your remaining <strong>$${bank}</strong> bank to risk on a 50/50 flip (+1 ★ Stamp either way):</div>
        <div class="don-stake-grid">
          ${stakes.map(s => `
            <div class="don-stake-card pct-${s.pct}" onclick="resolveDoubleOrNothing(${s.pct})">
              <div class="don-pct">${s.pct}%</div>
              <div class="don-amt">$${s.amt} AT RISK</div>
              <div class="don-odds">
                <span class="fx-pill h">WIN: +$${s.amt}</span>
                <span class="fx-pill t">LOSE: -$${s.amt}</span>
              </div>
              <button class="gold" style="width:100%;margin-top:6px;">Flip ${s.pct}% Stake</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    return true;
  }

  if (view.type === 'gamble_wild') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">★ WILD PIP ROULETTE — PICK 1 TILE OR BACK OUT</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          <button class="danger" onclick="backOutWildRoulette()">Back Out (Forfeit $${view.gamble.cost}, No Stamp)</button>
        </div>
      </div>
      <div class="gamble-prompt-sub">Pick 1 tile below: <strong>50% TOP half</strong> turns Wild (★), <strong>50% BOTTOM half</strong> turns Wild (★). Back out if none are worth risking (no stamp).</div>
      <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
    `;
    const row = document.getElementById('pick-row');
    for (const t of view.sample) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      meta.innerHTML = `<strong>${t.pipA}-${t.pipB}</strong><br>★-${t.pipB} or ${t.pipA}-★`;
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => showTileTooltip(t, wrap));
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      wrap.onclick = () => pickWildRouletteTile(t.uid);
      row.appendChild(wrap);
    }
    return true;
  }

  if (view.type === 'gamble_clone') {
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">⚔ CLONE OR SHATTER — PICK 1 TILE TO RISK</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        </div>
      </div>
      <div class="gamble-prompt-sub">Pick 1 tile from your bag: <strong>50% gain an exact copy</strong>, <strong>50% permanently shatter it</strong> (+1 ★ Stamp either way):</div>
      <div class="pack-reveal"><div class="pick-tiles" id="pick-row"></div></div>
    `;
    const row = document.getElementById('pick-row');
    for (const t of view.sample) {
      const wrap = document.createElement('div');
      wrap.className = 'draft-tile-wrap';
      wrap.appendChild(createHandTileDOM(t, false));
      const meta = document.createElement('div');
      meta.className = 'draft-meta';
      const tags = [];
      if (t.enhancement && t.enhancement !== 'none') tags.push(t.enhancement.replace('_', ' '));
      if (t.pipType && t.pipType !== 'none') tags.push(`${t.pipType} pips`);
      meta.innerHTML = `<strong>${formatTileFace(t)}</strong>${tags.length ? `<br>${tags.join(' + ')}` : '<br>50% Dupe / Break'}`;
      wrap.appendChild(meta);
      wrap.addEventListener('mouseenter', () => showTileTooltip(t, wrap));
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      wrap.onclick = () => pickCloneOrShatterTile(t.uid);
      row.appendChild(wrap);
    }
    return true;
  }

  if (view.type === 'gamble_result') {
    const card = state.stampCard;
    const sr = view.stampRes;
    const punchIdx = sr && sr.awarded > 0 ? sr.newStamps - 1 : -1;
    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">${view.gamble.icon} ${view.gamble.name.toUpperCase()} — RESULT</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
        </div>
      </div>
      <div class="pack-reveal">
        <div class="gamble-result-card tone-${view.tone || 'win'}">
          <div class="gamble-result-badge">${view.badge}</div>
          ${view.previewTile ? `<div id="gamble-result-tile" class="gamble-result-tile ${view.shatteredPreview ? 'is-shattered' : ''}"></div>` : ''}
          ${view.previewCoin ? `
            <div class="big-shop-coin-wrap" style="margin:2px 0;">
              <div class="big-shop-coin-shadow"></div>
              <div class="big-shop-coin" style="${getCoinStyleAttr(view.previewCoin)}">
                <div class="glyph">${view.previewCoin.icon}</div>
                <div class="rar">${(view.previewCoin.modifier || 'none').replace('_', ' ')}</div>
              </div>
            </div>
          ` : ''}
          <div class="gamble-result-headline">${view.headline}</div>
          <div class="gamble-result-detail">${view.detail}</div>

          ${card && card.reward ? `
            <div class="gamble-result-stamp-box ${sr?.completedNow ? 'is-completed-now' : ''}">
              <div class="stamp-strip-top">
                <span class="stamp-kicker">★ SECTOR ${state.sector} STAMP CARD · ${card.reward.name.toUpperCase()}</span>
                <span class="stamp-count-pill">${card.completed ? 'COMPLETE ✓' : `${card.stamps}/${card.needed}`}</span>
              </div>
              <div class="stamp-holes-row big">${renderStampDotsHTML(card, punchIdx)}</div>
              ${sr?.completedNow
                ? `<div class="stamp-unlock-banner">★ FULL CARD UNLOCKED: ${card.reward.name.toUpperCase()} — ${card.reward.desc} ★</div>`
                : `<div class="stamp-progress-note">${sr?.awarded > 0 ? `+1 Stamp punched! (${card.needed - card.stamps} more for ${card.reward.name})` : (card.completed ? 'Sector Stamp Card already claimed!' : '')}</div>`
              }
            </div>
          ` : ''}

          <button class="primary" style="padding:12px 30px;font-size:15px;margin-top:4px;" onclick="cancelShopView()">BACK TO SHOP →</button>
        </div>
      </div>
    `;
    if (view.previewTile) {
      const slot = document.getElementById('gamble-result-tile');
      if (slot) slot.appendChild(createHandTileDOM(view.previewTile, false));
    }
    return true;
  }

  return false;
}
