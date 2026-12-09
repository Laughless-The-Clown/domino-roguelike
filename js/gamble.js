// === PER-SECTOR STAMP CARD & DRAMATIC 50/50 SHOWDOWN GAMBLE ENGINE ===

let gambleFlipToken = 0;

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
  if (typeof promoteQueuedStampCard === 'function') promoteQueuedStampCard();
  const card = state.stampCard;
  const g = state.shop?.gamble;
  const queued = Array.isArray(state.stampCardQueue) ? state.stampCardQueue : [];
  const queueBadgeHtml = queued.length > 0
    ? `<span class="stamp-queue-pill" title="Waiting behind: ${queued.map(q => q.reward?.name).filter(Boolean).join(', ')}">+${queued.length} WAITING</span>`
    : '';
  const cardLabel = card?.source === 'vault' ? '★ BONUS STAMP CARD' : `★ S${state.sector} STAMP CARD`;

  const stampHeaderHtml = card && card.reward
    ? `
      <div class="stamp-card-strip ${card.completed ? 'is-complete' : ''} ${queued.length > 0 ? 'has-queued' : ''}" title="${card.reward.name}: ${card.reward.desc}">
        <div class="stamp-strip-top">
          <span class="stamp-kicker">${cardLabel}</span>
          <span class="stamp-top-pills">
            ${queueBadgeHtml}
            <span class="stamp-count-pill">${card.completed ? 'CLAIMED ✓' : `${card.stamps}/${card.needed}`}</span>
          </span>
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
    : `Step Up · $${g.cost}`;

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

// === BUILD SHOWDOWN STAGE (PRE-ROLLS EXACT TARGET & PREVIEWS WITHOUT MUTATING STATE!) ===
function buildShowdownSpec(g, pickCtx = {}) {
  if (g.id === 'double_or_nothing') {
    const pct = pickCtx.pct ?? 50;
    const bank = state.money;
    const stake = bank > 0 ? (pct >= 100 ? bank : Math.min(bank, Math.max(1, Math.round((bank * pct) / 100)))) : 0;
    return {
      gamble: g,
      subjectLabel: `STAKING ${pct}% OF YOUR BANK ($${stake} ON THE TABLE)`,
      canChangePick: true,
      pickView: pickCtx.prevView || null,
      heads: {
        tag: 'HEADS · 50%',
        tone: 'win',
        title: stake > 0 ? `DOUBLE UP! +$${stake}` : 'FREE STAMP WIN!',
        desc: `Bank climbs to $${bank + stake}.`,
        hero: `+$${stake}`,
        heroStyle: 'cash-win'
      },
      tails: {
        tag: 'TAILS · 50%',
        tone: 'loss',
        title: stake > 0 ? `WIPEOUT! -$${stake}` : 'EMPTY POCKETS BUST',
        desc: `Bank drops to $${Math.max(0, bank - stake)}.`,
        hero: `-$${stake}`,
        heroStyle: 'cash-loss'
      },
      apply(isHeads) {
        if (isHeads) state.money += stake;
        else state.money = Math.max(0, state.money - stake);
        return {
          headline: isHeads
            ? (stake > 0 ? `DOUBLED UP! Won +$${stake}!` : 'HEADS! Bank stays $0 (+1 Stamp)!')
            : (stake > 0 ? `BUSTED! Lost -$${stake}!` : 'TAILS! Nothing left to lose (+1 Stamp)!'),
          detail: `Bank is now $${state.money}.`
        };
      }
    };
  }

  if (g.id === 'wild_pip_roulette') {
    const tile = pickCtx.tile;
    const before = formatTileFace(tile);
    const topPreview = { ...tile, pipA: -1 };
    const botPreview = { ...tile, pipB: -1 };
    return {
      gamble: g,
      subjectLabel: `RISKING YOUR ${before} TILE — WHICH HALF TURNS WILD?`,
      canChangePick: true,
      pickView: pickCtx.prevView || null,
      bothPositive: true,
      heads: {
        tag: 'HEADS · TOP → ★',
        tone: 'wild',
        title: `★-${tile.pipB} WILD TOP`,
        desc: `Replaces ${tile.pipA} with Wild (★); keeps ${tile.pipB}.`,
        tile: topPreview
      },
      tails: {
        tag: 'TAILS · BOT → ★',
        tone: 'wild',
        title: `${tile.pipA}-★ WILD BOTTOM`,
        desc: `Replaces ${tile.pipB} with Wild (★); keeps ${tile.pipA}.`,
        tile: botPreview
      },
      apply(isHeads) {
        const real = state.masterBag.find(m => m.uid === tile.uid);
        if (real) {
          if (isHeads) real.pipA = -1;
          else real.pipB = -1;
        }
        const after = real ? formatTileFace(real) : (isHeads ? formatTileFace(topPreview) : formatTileFace(botPreview));
        const replaced = isHeads ? tile.pipA : tile.pipB;
        return {
          headline: `${before} transformed into ${after}!`,
          detail: `Replaced the ${replaced}-pip half with Wild (★) — matches any pip on the board!`
        };
      }
    };
  }

  if (g.id === 'clone_or_shatter') {
    const tile = pickCtx.tile;
    const face = formatTileFace(tile);
    return {
      gamble: g,
      subjectLabel: `RISKING YOUR ${face} TILE ON THE ANVIL`,
      canChangePick: true,
      pickView: pickCtx.prevView || null,
      heads: {
        tag: 'HEADS · CLONE!',
        tone: 'win',
        title: `DUPLICATE ${face} (×2)`,
        desc: `Adds an exact copy of ${face} to your bag (${state.masterBag.length + 1} tiles).`,
        tile: { ...tile },
        tileMode: 'double'
      },
      tails: {
        tag: 'TAILS · SHATTER!',
        tone: 'loss',
        title: `DESTROY ${face}`,
        desc: `Permanently shatters ${face} out of your bag (${state.masterBag.length - 1} tiles).`,
        tile: { ...tile },
        tileMode: 'shatter'
      },
      apply(isHeads) {
        const real = state.masterBag.find(m => m.uid === tile.uid);
        if (isHeads && real) {
          state.masterBag.push({ ...real, uid: nextTileUid++ });
          return {
            headline: `CLONED! Gained an extra ${face}!`,
            detail: `Your bag now holds ${state.masterBag.length} tiles.`
          };
        }
        state.masterBag = state.masterBag.filter(m => m.uid !== tile.uid);
        if (typeof notifyTileOrCoinBroken === 'function') notifyTileOrCoinBroken(1);
        return {
          headline: `SHATTERED! ${face} broke into dust!`,
          detail: `Permanently removed (${state.masterBag.length} tiles left in bag).`
        };
      }
    };
  }

  if (g.id === 'anchor_shift') {
    const bp = state.baseTilePip ?? 3;
    const up = Math.min(7, bp + 1);
    const dn = Math.max(0, bp - 1);
    return {
      gamble: g,
      subjectLabel: `CURRENT CENTER ANCHOR: ${bp}-${bp} DOUBLE`,
      heads: {
        tag: 'HEADS · SHIFT UP!',
        tone: 'win',
        title: `ANCHOR ${up}-${up} (+1/+1)`,
        desc: up === 7
          ? 'Every node opens on a Lucky 7-7 Double (bridges to 6, 7, or ★)!'
          : `Every node opens on a bigger ${up}-${up} Double.`,
        tile: { uid: -1, pipA: up, pipB: up, enhancement: 'none', pipType: 'none' }
      },
      tails: {
        tag: 'TAILS · SHIFT DOWN',
        tone: 'loss',
        title: `ANCHOR ${dn}-${dn} (-1/-1)`,
        desc: `Every node opens on a smaller ${dn}-${dn} Double.`,
        tile: { uid: -1, pipA: dn, pipB: dn, enhancement: 'none', pipType: 'none' }
      },
      apply(isHeads) {
        const next = isHeads ? up : dn;
        state.baseTilePip = next;
        return {
          headline: `Starting Anchor shifted: ${bp}-${bp} → ${next}-${next}!`,
          detail: next === 7
            ? 'Lucky 7-7 Anchor active — bridges from 6, 7, or ★!'
            : `All future nodes will open on a ${next}-${next} center Double.`
        };
      }
    };
  }

  if (g.id === 'high_low_double') {
    const pool = state.masterBag.filter(t => t.pipA !== t.pipB && t.pipA !== -1 && t.pipB !== -1);
    const tile = pool[Math.floor(Math.random() * pool.length)];
    const before = formatTileFace(tile);
    const hi = Math.max(tile.pipA, tile.pipB);
    const lo = Math.min(tile.pipA, tile.pipB);
    return {
      gamble: g,
      subjectLabel: `DRAWN FROM YOUR BAG: ${before}`,
      heads: {
        tag: 'HEADS · HIGH DOUBLE',
        tone: 'win',
        title: `FORGE ${hi}-${hi} DOUBLE`,
        desc: `Promotes ${lo} up to ${hi} — higher base pips & 3-way split!`,
        tile: { ...tile, pipA: hi, pipB: hi }
      },
      tails: {
        tag: 'TAILS · LOW DOUBLE',
        tone: 'loss',
        title: `DROP TO ${lo}-${lo} DOUBLE`,
        desc: `Drops ${hi} down to ${lo} — lower pips, but still splits 3 ways!`,
        tile: { ...tile, pipA: lo, pipB: lo }
      },
      apply(isHeads) {
        const real = state.masterBag.find(m => m.uid === tile.uid);
        const target = isHeads ? hi : lo;
        if (real) {
          real.pipA = target;
          real.pipB = target;
        }
        return {
          headline: `${before} forged into a ${target}-${target} Double!`,
          detail: isHeads ? 'Matched the higher pip for maximum value!' : 'Matched the lower pip — still branches into 3 arms!'
        };
      }
    };
  }

  if (g.id === 'pip_surge') {
    const pool = state.masterBag.filter(t => t.pipA !== -1 || t.pipB !== -1);
    const tile = pool[Math.floor(Math.random() * pool.length)];
    const side = (tile.pipA !== -1 && tile.pipB !== -1)
      ? (Math.random() < 0.5 ? 'pipA' : 'pipB')
      : (tile.pipA !== -1 ? 'pipA' : 'pipB');
    const before = formatTileFace(tile);
    const upVal = Math.min(9, tile[side] + 2);
    const dnVal = Math.max(0, tile[side] - 2);
    const upTile = { ...tile, [side]: upVal };
    const dnTile = { ...tile, [side]: dnVal };
    return {
      gamble: g,
      subjectLabel: `PULLED ${before} · TARGETING ${side === 'pipA' ? 'TOP' : 'BOTTOM'} HALF (${tile[side]})`,
      heads: {
        tag: 'HEADS · +2 PIPS!',
        tone: 'win',
        title: `SURGE → ${formatTileFace(upTile)}`,
        desc: upVal >= 7
          ? `Boosts ${tile[side]} → ${upVal} (RARE HIGH-PIP TILE!)`
          : `Boosts ${tile[side]} → ${upVal} permanently.`,
        tile: upTile
      },
      tails: {
        tag: 'TAILS · -2 PIPS',
        tone: 'loss',
        title: `DRAIN → ${formatTileFace(dnTile)}`,
        desc: `Drops ${tile[side]} → ${dnVal} permanently.`,
        tile: dnTile
      },
      apply(isHeads) {
        const real = state.masterBag.find(m => m.uid === tile.uid);
        const val = isHeads ? upVal : dnVal;
        if (real) real[side] = val;
        const after = real ? formatTileFace(real) : (isHeads ? formatTileFace(upTile) : formatTileFace(dnTile));
        return {
          headline: `${before} surged into ${after}!`,
          detail: isHeads && val >= 7
            ? `Unlocked a rare High-Pip ${val} half in your bag!`
            : (isHeads ? 'Permanent +2 pip boost locked in.' : 'Lost 2 pips on that half.')
        };
      }
    };
  }

  if (g.id === 'mint_or_crack') {
    const coin = state.coins[Math.floor(Math.random() * state.coins.length)];
    const strongMods = ['weighted', 'weighted_tails', 'double_headed', 'double_tailed', 'magnetic', 'polarized'];
    const filtered = strongMods.filter(id => id !== coin.modifier);
    const modId = filtered[Math.floor(Math.random() * filtered.length)] || 'weighted';
    const modDef = COIN_MODIFIERS.find(m => m.id === modId);
    const modName = modDef ? modDef.name : modId;
    const modDesc = modDef ? modDef.desc : 'Permanent coin modifier.';
    return {
      gamble: g,
      subjectLabel: `COIN ON THE PRESS: ${coin.name.toUpperCase()}`,
      heads: {
        tag: 'HEADS · MINTED!',
        tone: 'win',
        title: `${modName.toUpperCase()}`,
        desc: modDesc,
        coin: { ...coin, previewBadge: modDef?.badge || modId.toUpperCase() }
      },
      tails: {
        tag: 'TAILS · CRACKED!',
        tone: 'loss',
        title: 'CRACKED COIN',
        desc: 'Triggers BOTH Heads & Tails — 1-in-4 chance to shatter after a node!',
        coin: { ...coin, previewBadge: 'CRACKED' }
      },
      apply(isHeads) {
        const targetMod = isHeads ? modId : 'cracked';
        coin.modifier = targetMod;
        coin.headsChance = getHeadsChanceForModifier(targetMod);
        return {
          headline: isHeads ? `${coin.name} minted as ${modName}!` : `${coin.name} CRACKED!`,
          detail: isHeads ? modDesc : 'Triggers BOTH Heads & Tails on every hit (25% shatter risk after rounds).'
        };
      }
    };
  }

  if (g.id === 'quarry_gamble') {
    let winTile;
    if (Math.random() < 0.25) {
      winTile = { uid: nextTileUid++, pipA: 7, pipB: 7, enhancement: 'none', pipType: 'none' };
    } else {
      const pipA = [3, 4, 5, 6][Math.floor(Math.random() * 4)];
      const pipB = [7, 8, 9][Math.floor(Math.random() * 3)];
      winTile = { uid: nextTileUid++, pipA, pipB, enhancement: 'none', pipType: 'none' };
    }
    const loseTile = { uid: nextTileUid++, pipA: 0, pipB: 0, enhancement: 'none', pipType: 'none' };
    const oreTag = winTile.pipA === 7 && winTile.pipB === 7
      ? 'DOUBLE-7 PRISM'
      : winTile.pipB === 9 ? 'CROWN 9' : winTile.pipB === 8 ? 'HEAVY 8' : 'LUCKY 7';
    return {
      gamble: g,
      subjectLabel: `QUARRY VAULT CRACKED OPEN — ${oreTag} ON THE LINE!`,
      heads: {
        tag: 'HEADS · RARE ORE!',
        tone: 'win',
        title: `ADD ${formatTileFace(winTile)} (${oreTag})`,
        desc: 'Adds this rare High-Pip domino straight into your bag!',
        tile: winTile
      },
      tails: {
        tag: 'TAILS · DUD ROCK',
        tone: 'loss',
        title: 'ADD 0-0 BLANK DOUBLE',
        desc: 'Adds a 0-0 Blank to your bag (still splits arms & feeds Blanket Ducat).',
        tile: loseTile
      },
      apply(isHeads) {
        const chosen = isHeads ? winTile : loseTile;
        state.masterBag.push(chosen);
        return {
          headline: `Added ${formatTileFace(chosen)} to your bag!`,
          detail: isHeads ? `Struck ${oreTag} ore — bag now has ${state.masterBag.length} tiles!` : `Pulled a 0-0 Blank Double (${state.masterBag.length} tiles in bag).`
        };
      }
    };
  }

  if (g.id === 'phantom_or_obsidian') {
    const preferred = state.masterBag.filter(t => t.enhancement !== 'phantom' && t.enhancement !== 'obsidian');
    const pool = preferred.length > 0 ? preferred : state.masterBag;
    const tile = pool[Math.floor(Math.random() * pool.length)];
    const face = formatTileFace(tile);
    return {
      gamble: g,
      subjectLabel: `DRAWN FROM YOUR BAG: ${face}`,
      heads: {
        tag: 'HEADS · PHANTOM!',
        tone: 'win',
        title: `PHANTOM ${face}`,
        desc: 'Free Placement: never costs a Placement when played!',
        tile: { ...tile, enhancement: 'phantom' }
      },
      tails: {
        tag: 'TAILS · OBSIDIAN',
        tone: 'loss',
        title: `OBSIDIAN ${face}`,
        desc: '+40 Pips & +4 Multi, but stops the scoring wave past it.',
        tile: { ...tile, enhancement: 'obsidian' }
      },
      apply(isHeads) {
        const real = state.masterBag.find(m => m.uid === tile.uid);
        if (real) real.enhancement = isHeads ? 'phantom' : 'obsidian';
        return {
          headline: `${face} infused with ${isHeads ? 'PHANTOM' : 'OBSIDIAN'}!`,
          detail: isHeads ? 'Free Placement unlocked on this tile!' : '+40 Pips & +4 Multi, stops wave past this tile.'
        };
      }
    };
  }

  // curse_broker
  const cleanseTarget = state.curses.length > 0 ? state.curses[0] : null;
  const riskCurse = { ...CURSE_DEFS[Math.floor(Math.random() * CURSE_DEFS.length)] };
  return {
    gamble: g,
    subjectLabel: 'THE CURSE BROKER LAYS OUT THE CONTRACT',
    heads: {
      tag: 'HEADS · BROKER PAYS!',
      tone: 'win',
      title: cleanseTarget ? `CLEANSE ${cleanseTarget.name.toUpperCase()}` : 'UNCURSED JACKPOT +$14',
      desc: cleanseTarget ? `Permanently removes "${cleanseTarget.desc}"` : `Clean hands pay out! Bank → $${state.money + 14}.`,
      hero: cleanseTarget ? '✦ CLEANSE' : '+$14',
      heroStyle: 'cash-win'
    },
    tails: {
      tag: 'TAILS · CURSE ATTACHED',
      tone: 'loss',
      title: `CURSE: ${riskCurse.name.toUpperCase()}`,
      desc: `${riskCurse.desc} (+$4 hush money).`,
      hero: `☠ ${riskCurse.short}`,
      heroStyle: 'curse-loss'
    },
    apply(isHeads) {
      if (isHeads) {
        if (state.curses.length > 0) {
          const rem = state.curses.shift();
          return { headline: `CLEANSED: ${rem.name}!`, detail: `Removed "${rem.desc}" permanently.` };
        }
        state.money += 14;
        return { headline: 'JACKPOT! Broker paid +$14!', detail: `Bank is now $${state.money}.` };
      }
      state.curses.push(riskCurse);
      state.money += 4;
      return {
        headline: `CURSED: ${riskCurse.name} (${riskCurse.short})!`,
        detail: `${riskCurse.desc} Pocketed +$4 hush money (Bank: $${state.money}).`
      };
    }
  };
}

function openGambleShowdown(g, pickCtx = {}) {
  const spec = buildShowdownSpec(g, pickCtx);
  state.shop.activeModalView = {
    type: 'gamble_showdown',
    phase: 'ready', // 'ready' | 'flipping' | 'resolved'
    spec,
    outcomeIsHeads: null,
    resultSummary: null,
    stampRes: null
  };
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

  // All other 7 gambles reveal their exact rolled target on the Showdown stage BEFORE flipping!
  openGambleShowdown(g);
};

window.backOutGamble = () => {
  const view = state.shop?.activeModalView;
  if (!view) return;
  if (view.phase === 'flipping' || view.phase === 'resolved') return;
  gambleFlipToken++;
  hideCoinTooltip();
  const cost = view.gamble?.cost || view.spec?.gamble?.cost || 0;
  if (state.shop?.gamble) state.shop.gamble.backedOut = true;
  state.shop.activeModalView = null;
  AudioFX.clack(1);
  if (typeof showBanner === 'function') {
    showBanner(`BACKED OUT · $${cost} FORFEITED · NO STAMP`, 'linear-gradient(90deg, #ff245b, #ff8800)', '#ffffff');
  }
  renderShop();
  updateScoreUI();
};

// Keep legacy alias for backwards compatibility
window.backOutWildRoulette = window.backOutGamble;

window.changeGamblePick = () => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_showdown' || view.phase !== 'ready' || !view.spec?.pickView) return;
  AudioFX.popUp(false);
  state.shop.activeModalView = view.spec.pickView;
  renderShop();
};

window.selectDoubleOrNothingStake = (pct) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_don') return;
  AudioFX.popUp(true);
  openGambleShowdown(view.gamble, { pct, prevView: view });
};

window.selectWildRouletteTile = (uid) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_wild') return;
  hideCoinTooltip();
  const tile = state.masterBag.find(m => m.uid === uid);
  if (!tile) return;
  AudioFX.popUp(true);
  openGambleShowdown(view.gamble, { tile, prevView: view });
};

window.selectCloneOrShatterTile = (uid) => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_clone') return;
  hideCoinTooltip();
  const tile = state.masterBag.find(m => m.uid === uid);
  if (!tile) return;
  AudioFX.popUp(true);
  openGambleShowdown(view.gamble, { tile, prevView: view });
};

// === DRAMATIC 3D COIN FLIP EXECUTION ===
window.triggerShowdownCoinFlip = () => {
  const view = state.shop?.activeModalView;
  if (!view || view.type !== 'gamble_showdown' || view.phase !== 'ready') return;

  view.phase = 'flipping';
  const myToken = ++gambleFlipToken;
  const isHeads = Math.random() < 0.5;
  view.outcomeIsHeads = isHeads;

  const coinEl = document.getElementById('sd-coin');
  const shadowEl = document.getElementById('sd-coin-shadow');
  const cardH = document.getElementById('sd-card-h');
  const cardT = document.getElementById('sd-card-t');
  const actionsEl = document.getElementById('sd-actions');
  const statusEl = document.getElementById('sd-status-line');

  if (actionsEl) {
    actionsEl.querySelectorAll('button').forEach(b => { b.disabled = true; });
  }
  if (statusEl) {
    statusEl.textContent = '★ COIN IN THE AIR... ★';
    statusEl.classList.add('is-live');
  }

  const reduceMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  if (typeof AudioFX.coinToss === 'function') AudioFX.coinToss();

  if (coinEl) {
    coinEl.classList.remove('idle', 'land-h', 'land-t');
    coinEl.classList.add(reduceMotion ? 'flip-quick' : (isHeads ? 'flip-to-h' : 'flip-to-t'));
  }
  if (shadowEl) {
    shadowEl.classList.remove('idle', 'landed');
    if (!reduceMotion) shadowEl.classList.add('flipping');
  }

  const finishFlip = () => {
    if (myToken !== gambleFlipToken) return;
    const summary = view.spec.apply(isHeads);
    const stampRes = awardStamp(1);
    view.resultSummary = summary;
    view.stampRes = stampRes;
    view.phase = 'resolved';

    const positiveLand = isHeads || !!view.spec.bothPositive;
    if (stampRes?.completedNow) {
      AudioFX.scoreSlam();
    } else if (typeof AudioFX.coinLand === 'function') {
      AudioFX.coinLand(positiveLand);
    } else {
      AudioFX.bagOpen();
    }
    if (stampRes?.awarded > 0 && !stampRes.completedNow && typeof AudioFX.stampSlam === 'function') {
      setTimeout(() => { if (myToken === gambleFlipToken) AudioFX.stampSlam(); }, 280);
    }

    renderCoins();
    renderShop();
    updateScoreUI();
  };

  if (reduceMotion) {
    setTimeout(finishFlip, 180);
    return;
  }

  // Escalating spotlight alternating between HEADS & TAILS while the 3D coin spins!
  const tickTimings = [90, 175, 265, 365, 475, 600, 745, 915];
  tickTimings.forEach((ms, i) => {
    setTimeout(() => {
      if (myToken !== gambleFlipToken) return;
      const litH = i % 2 === 0;
      if (cardH) cardH.classList.toggle('spotlight', litH);
      if (cardT) cardT.classList.toggle('spotlight', !litH);
      if (typeof AudioFX.coinSpinTick === 'function') AudioFX.coinSpinTick(i);
    }, ms);
  });

  setTimeout(finishFlip, 1140);
};

// === RENDER HELPER FOR OUTCOME SIDES ===
function buildOutcomeCardHTML(sideObj, sideKey, stateCls) {
  const isH = sideKey === 'h';
  let visualHtml = '';
  if (sideObj.tile) {
    visualHtml = `<div id="sd-visual-${sideKey}" class="sd-tile-stage ${sideObj.tileMode === 'double' ? 'is-double' : ''} ${sideObj.tileMode === 'shatter' ? 'is-shatter' : ''}"></div>`;
  } else if (sideObj.coin) {
    visualHtml = `
      <div class="sd-coin-preview">
        <div class="big-shop-coin-wrap" style="transform:scale(0.84);margin:-6px 0;">
          <div class="big-shop-coin-shadow"></div>
          <div class="big-shop-coin" style="${getCoinStyleAttr(sideObj.coin)}">
            <div class="glyph">${sideObj.coin.icon}</div>
            <div class="rar">${sideObj.coin.previewBadge}</div>
          </div>
        </div>
      </div>
    `;
  } else if (sideObj.hero) {
    visualHtml = `<div class="sd-hero-pill ${sideObj.heroStyle || ''}">${sideObj.hero}</div>`;
  }

  return `
    <div id="sd-card-${sideKey}" class="sd-outcome-card side-${sideKey} tone-${sideObj.tone || 'win'} ${stateCls}">
      <div class="sd-side-tag">${sideObj.tag}</div>
      ${visualHtml}
      <div class="sd-outcome-title">${sideObj.title}</div>
      <div class="sd-outcome-desc">${sideObj.desc}</div>
      ${stateCls.includes('is-chosen') ? `<div class="sd-winner-ribbon">★ ${isH ? 'HEADS' : 'TAILS'} LANDED! ★</div>` : ''}
    </div>
  `;
}

function hydrateShowdownVisuals(spec) {
  const mount = (sideKey, sideObj) => {
    if (!sideObj?.tile) return;
    const el = document.getElementById(`sd-visual-${sideKey}`);
    if (!el) return;
    if (sideObj.tileMode === 'double') {
      const a = createHandTileDOM(sideObj.tile, false);
      const b = createHandTileDOM(sideObj.tile, false);
      a.classList.add('clone-a');
      b.classList.add('clone-b');
      el.appendChild(a);
      el.appendChild(b);
    } else {
      el.appendChild(createHandTileDOM(sideObj.tile, false));
      if (sideObj.tileMode === 'shatter') {
        const mark = document.createElement('div');
        mark.className = 'shatter-x-mark';
        mark.textContent = '✕';
        el.appendChild(mark);
      }
    }
  };
  mount('h', spec.heads);
  mount('t', spec.tails);
}

// === MODAL ROUTER FOR ALL GAMBLE VIEWS ===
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
          <button class="danger" onclick="backOutGamble()">Back Out (Forfeit $${view.gamble.cost}, No Stamp)</button>
        </div>
      </div>
      <div class="pack-reveal">
        <div class="gamble-prompt-sub">Choose how much of your <strong>$${bank}</strong> bank to put on the coin flip — you can still back out before flipping!</div>
        <div class="don-stake-grid">
          ${stakes.map(s => `
            <div class="don-stake-card pct-${s.pct}" onclick="selectDoubleOrNothingStake(${s.pct})">
              <div class="don-pct">${s.pct}%</div>
              <div class="don-amt">$${s.amt} AT RISK</div>
              <div class="don-odds">
                <span class="fx-pill h">HEADS: +$${s.amt}</span>
                <span class="fx-pill t">TAILS: -$${s.amt}</span>
              </div>
              <button class="gold" style="width:100%;margin-top:6px;">Stage ${s.pct}% Stake →</button>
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
          <button class="danger" onclick="backOutGamble()">Back Out (Forfeit $${view.gamble.cost}, No Stamp)</button>
        </div>
      </div>
      <div class="gamble-prompt-sub">Inspect these 5 tiles &amp; pick 1 to take to the Coin Flip (<strong>50% TOP half → ★</strong>, <strong>50% BOTTOM half → ★</strong>). Back out if none are worth risking!</div>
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
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => selectWildRouletteTile(t.uid);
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
          <button class="danger" onclick="backOutGamble()">Back Out (Forfeit $${view.gamble.cost}, No Stamp)</button>
        </div>
      </div>
      <div class="gamble-prompt-sub">Pick 1 tile to take to the Coin Flip: <strong>50% exact clone</strong>, <strong>50% shattered forever</strong>. Or back out now (no stamp)!</div>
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
      wrap.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(t, wrap); });
      wrap.addEventListener('mouseleave', hideCoinTooltip);
      if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindDraftTileLongPress(wrap, t);
      wrap.onclick = () => selectCloneOrShatterTile(t.uid);
      row.appendChild(wrap);
    }
    return true;
  }

  if (view.type === 'gamble_showdown') {
    const { spec, phase, outcomeIsHeads, resultSummary, stampRes } = view;
    const g = spec.gamble;
    const card = state.stampCard;
    const resolved = phase === 'resolved';
    const punchIdx = resolved && stampRes && stampRes.awarded > 0 ? stampRes.newStamps - 1 : -1;

    const hCls = resolved ? (outcomeIsHeads ? 'is-chosen' : 'is-dimmed') : '';
    const tCls = resolved ? (!outcomeIsHeads ? 'is-chosen' : 'is-dimmed') : '';
    const coinFaceCls = resolved ? (outcomeIsHeads ? 'land-h' : 'land-t') : 'idle';

    modal.innerHTML = `
      <div class="shop-top-header">
        <div class="shop-title">${g.icon} ${g.name.toUpperCase()} — 50/50 SHOWDOWN</div>
        <div class="shop-right-bar">
          <div class="bank-pill">$${state.money}</div>
          <button class="collection-btn" onclick="openTileCollection()">▦ TILES <span class="coll-count-pill">${state.masterBag.length}</span></button>
          ${!resolved && spec.canChangePick ? `<button onclick="changeGamblePick()">← Change Pick</button>` : ''}
          ${!resolved ? `<button class="danger" onclick="backOutGamble()">Back Out (Forfeit $${g.cost}, No Stamp)</button>` : ''}
        </div>
      </div>

      <div class="sd-stage-wrap">
        <div id="sd-status-line" class="sd-subject-banner ${resolved ? (outcomeIsHeads || spec.bothPositive ? 'is-win' : 'is-loss') : ''}">
          ${resolved ? `★ ${resultSummary.headline} ★` : spec.subjectLabel}
        </div>
        ${resolved ? `<div class="sd-result-sub">${resultSummary.detail}</div>` : ''}

        <div class="sd-arena">
          ${buildOutcomeCardHTML(spec.heads, 'h', hCls)}

          <div class="sd-coin-center">
            <div class="sd-coin-perspective">
              <div id="sd-coin-shadow" class="sd-coin-shadow ${resolved ? 'landed' : 'idle'}"></div>
              <div id="sd-coin" class="sd-3d-coin ${coinFaceCls}" ${!resolved ? 'onclick="triggerShowdownCoinFlip()" title="Click to Flip!"' : ''}>
                ${Array.from({ length: 13 }, (_, idx) => `<div class="sd-edge" style="transform:translateZ(${idx - 6}px)"></div>`).join('')}
                <div class="sd-face sd-face-h">
                  <span class="sd-face-letter">H</span>
                  <span class="sd-face-sub">HEADS</span>
                </div>
                <div class="sd-face sd-face-t">
                  <span class="sd-face-letter">T</span>
                  <span class="sd-face-sub">TAILS</span>
                </div>
              </div>
            </div>
            <div class="sd-vs-pill">${resolved ? (outcomeIsHeads ? 'HEADS!' : 'TAILS!') : '50 / 50'}</div>
          </div>

          ${buildOutcomeCardHTML(spec.tails, 't', tCls)}
        </div>

        <div id="sd-actions" class="sd-actions-bar">
          ${!resolved ? `
            <button class="primary ready-pulse sd-flip-btn" onclick="triggerShowdownCoinFlip()">★ FLIP THE COIN! ★</button>
          ` : `
            <button class="primary sd-flip-btn" onclick="cancelShopView()">BACK TO SHOP →</button>
          `}
        </div>

        ${card && card.reward ? `
          <div class="sd-stamp-footer ${stampRes?.completedNow ? 'is-completed-now' : ''}">
            <div class="stamp-strip-top">
              <span class="stamp-kicker">${card.source === 'vault' ? '★ BONUS STAMP CARD' : `★ SECTOR ${state.sector} STAMP CARD`} · ${card.reward.name.toUpperCase()} (${card.reward.desc})</span>
              <span class="stamp-count-pill">${card.completed ? 'COMPLETE ✓' : `${card.stamps}/${card.needed}`}</span>
            </div>
            <div class="stamp-holes-row big">${renderStampDotsHTML(card, punchIdx)}</div>
            ${stampRes?.completedNow
              ? `<div class="stamp-unlock-banner">★ FULL CARD UNLOCKED: ${card.reward.name.toUpperCase()} — ${card.reward.desc} ★${(state.stampCardQueue && state.stampCardQueue.length > 0) ? ` · NEXT CARD READY: ${state.stampCardQueue[0].reward.name.toUpperCase()}!` : ''}</div>`
              : resolved
              ? `<div class="stamp-progress-note">${stampRes?.awarded > 0 ? `+1 Stamp punched! (${card.needed - card.stamps} more to unlock ${card.reward.name})` : 'Sector Stamp Card already claimed!'}</div>`
              : `<div class="stamp-progress-note">Flipping awards +1 ★ Stamp (Backing out forfeits $${g.cost} with no stamp).</div>`
            }
          </div>
        ` : ''}
      </div>
    `;

    hydrateShowdownVisuals(spec);
    return true;
  }

  return false;
}
