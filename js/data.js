// === CANONICAL DATA LOADER (game_data.json v1.1.0) ===
let GAME_DATA = null;
let ANTE_TARGETS = [];
let COIN_POOL = [];
let COIN_MODIFIERS = [];
let ENHANCEMENTS = [];
let PIP_TYPES = [];
let CENTER_BARS = [];
let VOUCHERS = [];
let STAMP_CARD_CONFIG = { stampsRequired: 6 };
let SHOP_GAMBLES = [];
let BOSS_BLINDS = [];
let SHOP_RULES = {
  allowDuplicateCoinsDefault: false,
  maxCoinCopiesDefault: 1,
  maxCoinCopiesWithDoubleMint: 2,
  preventDuplicatesWithinSameShopRoll: true,
  preventDuplicatesWithinSamePack: true
};

const COIN_ICONS = {
  copper_penny: '¢',
  merchants_florin: 'ƒ',
  masons_token: '▲',
  split_pip_shilling: '❖',
  oddity_half_penny: '½',
  even_keel_farthing: '⚖\uFE0E',
  cornerstone_cent: '┗',
  foundry_bit: '⬡',
  tinkers_washer: '◎',
  scrappy_slug: '⊘',
  blanket_ducat: '○',
  nickel_of_fives: '5',
  first_step_penny: '①',
  midway_groat: '◐',
  tails_up_mark: '↺',
  sprawlers_compass: '✦',
  alchemists_seal: '⚗\uFE0E',
  ledger_token: '$',
  high_rollers_doubloon: '6',
  prism_crown: '♛',
  ouroboros_medallion: '∞',
  titans_crown: 'Ω',
  minters_stamp: '★',
  forge_medallion: '⚒\uFE0E',
  unicorn_coin: '♞\uFE0E',
  tuning_tuppence: '♫',
  keepers_koin: '⚿',
  acidic_austral: '☣\uFE0E',
  marathon: '»',
  devils_penny: 'Ψ',
  copycat_coin: '⧉',
  sevenpence: '7',
  maths_mite: '±',
  ringmasters_token: '◎',
  fates_farthing: '✶',
  lantern_loonie: '☀\uFE0E',
  hoarders_crown: '♜',
  reserve_shilling: '⛨',
  tin_foil_penny: '✦',
  counterfeit_sovereign: '⚐',
  true_sovereign: '♔',
  twin_bell_shilling: '⍾'
};

// Distinct flat minted coin palettes per coin (independent of rarity, modeled after the Coin Mint Grab Bag gold coin!)
// rim = bright outer rim & raised center symbol; face = deeper flat recessed center; edge = crisp inner bevel/shadow
const COIN_PALETTES = {
  copper_penny:          { rim: '#ffa96b', face: '#d96b27', edge: '#963f0e' }, // Warm Copper
  merchants_florin:      { rim: '#ffd147', face: '#e59a1a', edge: '#a16207' }, // Mint Gold
  masons_token:          { rim: '#e9c8a6', face: '#b58454', edge: '#78502c' }, // Sandstone Bronze
  split_pip_shilling:    { rim: '#7ce8ff', face: '#0ea5e9', edge: '#0369a1' }, // Electric Cyan
  oddity_half_penny:     { rim: '#ff94a8', face: '#e11d48', edge: '#960f2e' }, // Coral Rose
  even_keel_farthing:    { rim: '#6cf2dc', face: '#0d9488', edge: '#0f5e56' }, // Seafoam Mint
  cornerstone_cent:      { rim: '#93c5fd', face: '#2563eb', edge: '#1d4ed8' }, // Cobalt Blue
  foundry_bit:           { rim: '#ffba52', face: '#ea580c', edge: '#9a3412' }, // Molten Tangerine
  tinkers_washer:        { rim: '#e2e8f0', face: '#8b9bb4', edge: '#475569' }, // Brushed Steel
  scrappy_slug:          { rim: '#d9f99d', face: '#7cc416', edge: '#487a08' }, // Acid Lime
  blanket_ducat:         { rim: '#fef3c7', face: '#cbb788', edge: '#87754e' }, // Pearl Ivory
  nickel_of_fives:       { rim: '#6ee7b7', face: '#10b981', edge: '#047857' }, // Emerald Green
  first_step_penny:      { rim: '#d8b4fe', face: '#9333ea', edge: '#641ea3' }, // Royal Violet
  midway_groat:          { rim: '#a5b4fc', face: '#4f46e5', edge: '#342ca6' }, // Periwinkle Indigo
  tails_up_mark:         { rim: '#67e8f9', face: '#0891b2', edge: '#125c73' }, // Cerulean Teal
  sprawlers_compass:     { rim: '#bef264', face: '#5ca30d', edge: '#396905' }, // Chartreuse Moss
  alchemists_seal:       { rim: '#f9a8d4', face: '#db2777', edge: '#94144d' }, // Neon Magenta
  ledger_token:          { rim: '#86efac', face: '#16a34a', edge: '#146632' }, // Dollar Jade
  high_rollers_doubloon: { rim: '#fca5a5', face: '#dc2626', edge: '#911616' }, // Crimson Ruby
  prism_crown:           { rim: '#f0abfc', face: '#c026d3', edge: '#7d168a' }, // Orchid Fuchsia
  ouroboros_medallion:   { rim: '#7dd3fc', face: '#0284c7', edge: '#065580' }, // Deep Turquoise
  titans_crown:          { rim: '#fcd34d', face: '#b45309', edge: '#78350f' }, // Imperial Bronze
  minters_stamp:         { rim: '#fef08a', face: '#eab308', edge: '#a16207' }, // Lemon Sunburst
  forge_medallion:       { rim: '#fdba74', face: '#c2410c', edge: '#7c2d12' }, // Ember Scarlet
  unicorn_coin:          { rim: '#fbcfe8', face: '#ec4899', edge: '#9d174d' }, // Bubblegum Pink
  tuning_tuppence:       { rim: '#a5f3fc', face: '#06b6d4', edge: '#155e75' }, // Resonant Aqua
  keepers_koin:          { rim: '#fde68a', face: '#d97706', edge: '#92400e' }, // Vault Brass
  acidic_austral:        { rim: '#d9f99d', face: '#65a30d', edge: '#365314' }, // Acidic Lime
  marathon:              { rim: '#93c5fd', face: '#0284c7', edge: '#0c4a6e' }, // Sprint Cobalt
  devils_penny:          { rim: '#fda4af', face: '#be123c', edge: '#881337' }, // Brimstone Crimson
  copycat_coin:          { rim: '#e0e7ff', face: '#6366f1', edge: '#3730a3' }, // Mirror Indigo
  sevenpence:            { rim: '#f5d0fe', face: '#a21caf', edge: '#701a75' }, // Lucky Orchid
  maths_mite:            { rim: '#99f6e4', face: '#0f766e', edge: '#134e4a' }, // Chalkboard Teal
  ringmasters_token:     { rim: '#fecaca', face: '#dc2626', edge: '#7f1d1d' }, // Circus Scarlet
  fates_farthing:        { rim: '#ddd6fe', face: '#7c3aed', edge: '#4c1d95' }, // Astral Violet
  lantern_loonie:        { rim: '#fef08a', face: '#f59e0b', edge: '#b45309' }, // Lantern Amber
  hoarders_crown:        { rim: '#fde047', face: '#ca8a04', edge: '#713f12' }, // Hoard Gold
  reserve_shilling:      { rim: '#cbd5e1', face: '#64748b', edge: '#334155' }, // Reserve Pewter
  tin_foil_penny:        { rim: '#f1f5f9', face: '#94a3b8', edge: '#475569' }, // Crinkled Tin
  counterfeit_sovereign: { rim: '#fed7aa', face: '#d97706', edge: '#78350f' }, // Brass Counterfeit
  true_sovereign:        { rim: '#fef9c3', face: '#eab308', edge: '#854d0e' }, // Pure Sovereign Gold
  twin_bell_shilling:    { rim: '#fbcfe8', face: '#db2777', edge: '#831843' }  // Bell Magenta
};

function getCoinPalette(coinOrId) {
  const id = typeof coinOrId === 'string' ? coinOrId : coinOrId?.id;
  return COIN_PALETTES[id] || { rim: '#ffd147', face: '#e59a1a', edge: '#a16207' };
}

function getCoinStyleAttr(coin) {
  const p = coin?.palette || getCoinPalette(coin);
  return `--coin-rim:${p.rim};--coin-face:${p.face};--coin-edge:${p.edge};`;
}

const MOD_BADGES = {
  weighted:       { badge: '75% H',  badgeCls: '' },
  weighted_tails: { badge: '75% T',  badgeCls: 'mag' },
  double_headed:  { badge: '100% H', badgeCls: '' },
  double_tailed:  { badge: '100% T', badgeCls: 'mag' },
  magnetic:       { badge: 'MAG',    badgeCls: 'mag' },
  polarized:      { badge: 'POL',    badgeCls: 'crk' },
  cracked:        { badge: 'BOTH',   badgeCls: 'crk' }
};

function formatCoinTrigger(trig) {
  if (!trig || !trig.type) return 'Special';
  switch (trig.type) {
    case 'PIP_MATCH': return trig.pips.length === 1 && trig.pips[0] === 0 ? 'Blank (0)' : `${trig.pips.join(' or ')} pip`;
    case 'PIP_OR_PIP_TYPE': {
      const pipPart = Array.isArray(trig.pips) && trig.pips.length > 0
        ? (trig.pips.length === 1 && trig.pips[0] === 0 ? 'Blank (0)' : `${trig.pips.join('/')} pip`)
        : '';
      const typePart = trig.pipType ? `${trig.pipType.charAt(0).toUpperCase()}${trig.pipType.slice(1)}` : '';
      return pipPart && typePart ? `${pipPart} or ${typePart}` : (pipPart || typePart || 'Special');
    }
    case 'ARM_END': return 'Arm End';
    case 'RING_MIN': return `Step ${trig.minRing}+`;
    case 'RING_RANGE': return `Step ${trig.minRing}–${trig.maxRing}`;
    case 'DOUBLE': return 'Double';
    case 'PIP_PARITY': return trig.parity === 'odd' ? 'Odd pip' : 'Even pip (2–8)';
    case 'BENT_TILE': return '90° Bent Tile';
    case 'FULL_HAND_PLAYED': return `All ${trig.minPlacements || 5} Placed (1/W)`;
    case 'ON_WAVE_FIRE_PER_UNUSED_DISCARD': return 'Go! / Unused Discard';
    case 'ALL_FIVES': return 'All-Fives';
    case 'FIRST_STEP_RETRIGGER': return 'Step 1 Tile';
    case 'DOUBLE_RETRIGGER': return 'Double Tile';
    case 'ON_WAVE_FIRE_PER_HELD_DOUBLE': return 'Go! / Double in Hand';
    case 'ON_WAVE_FIRE_HELD_HAND': return 'Go! (Lowest Hand Tile)';
    case 'DECAYING_WAVE_FIRE': return 'Go! (Melts Each Node)';
    case 'OTHER_COIN_TAILS': return 'Other Coin Tails';
    case 'MIN_ARM_ENDS': return `${trig.minArmEnds || 4}+ Arm Ends (1/W)`;
    case 'ENHANCED_TILE': return 'Enhanced Tile';
    case 'ON_WAVE_FIRE': return 'Go! (1/W)';
    case 'TURN_3_OR_LOOP': return 'Loop / Wave 3';
    case 'TILE_PIP_SUM_MIN': return `Pip Sum ≥ ${trig.minSum || 10}`;
    case 'ON_WAVE_FIRE_PER_MODIFIED_COIN': return 'Go! / Mod Coin';
    case 'SCALING_LOOP_OR_TURN_3':
    case 'SCALING_LOOP':
    case 'SCALING_ALL_FIVES_OR_LOOP': return 'Loop +2 / Wave 3';
    case 'SCALING_SHATTER': return 'Go! (Grows on Shatter/Chisel)';
    case 'SCALING_NO_DISCARD': return 'Go! (No-Discard Streak)';
    case 'SCALING_DISSOLVE_ENH': return 'Go! (Dissolve Enhancement)';
    case 'SCALING_STEP_MIN': return `Go! (Grows on Step ${trig.minRing || 4}+)`;
    case 'ON_WAVE_FIRE_PER_CURSE': return 'Go! / Curse Carried';
    case 'COPY_RIGHT_COIN': return 'Copies Coin to Right';
    case 'PIP_SUM_EQ': return `Pip Sum = ${trig.sum || 7} (Doubles!)`;
    case 'OFF_PIP_BRIDGE': return '±1 Bridge Tile';
    case 'LOOP': return 'Closed Loop';
    default: return trig.type;
  }
}

function getCoinSideLabel(coin, side) {
  if (!coin) return '';
  if (coin.triggerDef?.type === 'COPY_RIGHT_COIN' && typeof state !== 'undefined' && Array.isArray(state?.coins)) {
    const idx = state.coins.indexOf(coin);
    if (idx >= 0) {
      let cur = idx + 1;
      const seen = new Set([idx]);
      while (cur < state.coins.length && !seen.has(cur) && state.coins[cur]?.triggerDef?.type === 'COPY_RIGHT_COIN') {
        seen.add(cur);
        cur++;
      }
      const target = cur < state.coins.length ? state.coins[cur] : null;
      if (target) {
        return `[${target.name}] ${getCoinSideLabel(target, side)}`;
      }
    }
  }
  const eff = coin[side];
  if (eff && eff.applyStoredMult) {
    const raw = typeof coin.storedMult === 'number' && coin.storedMult > 0 ? coin.storedMult : (coin.triggerDef?.baseStoredMult || 200);
    const n = Math.round(raw / 100);
    if (coin.triggerDef?.type === 'DECAYING_WAVE_FIRE') {
      return `+${n} Multi (-1 Multi/node until melted)`;
    }
    if (coin.triggerDef?.type === 'SCALING_NO_DISCARD') {
      return `+${n} Multi (+2/wave w/o Discard; resets on Discard)`;
    }
    return side === 'heads' ? `+${n} Multi & double growth this wave` : `+${n} & x1.25 Multi`;
  }
  if (eff && eff.applyStoredMultAsPips) {
    const raw = typeof coin.storedMult === 'number' && coin.storedMult > 0 ? coin.storedMult : (coin.triggerDef?.baseStoredMult || 200);
    const n = Math.round(raw / 100) * eff.applyStoredMultAsPips;
    return `+${n} Pips (10x stored Multi)`;
  }
  if (eff && (eff.applyStoredXMult || eff.applyHalfStoredXMult)) {
    const raw = typeof coin.storedXMult === 'number' && coin.storedXMult > 0 ? coin.storedXMult : (coin.triggerDef?.baseStoredXMult || 125);
    if (eff.applyHalfStoredXMult) {
      const half = Math.max(110, 100 + Math.floor((raw - 100) / 2));
      return `x${(half / 100).toFixed(2)} Multi & +$3`;
    }
    const xStr = `x${(raw / 100).toFixed(2)}`;
    if (eff.dissolveEnhancement) return `Permanently dissolve 1 tile enhancement, add +0.25x & apply ${xStr} Multi`;
    if (coin.triggerDef?.type === 'SCALING_SHATTER') return `${xStr} Multi (+0.25x per shatter/chisel)`;
    return `Apply ${xStr} Multi safely`;
  }
  if (eff && eff.applyStoredPips) {
    const p = typeof coin.storedPips === 'number' && coin.storedPips > 0 ? coin.storedPips : (coin.triggerDef?.baseStoredPips || 12);
    if (coin.triggerDef?.type === 'DECAYING_WAVE_FIRE') {
      return `+${p} Pips (-8 Pips/node until melted)`;
    }
    return `+${p} Pips (+4 perm on Step ${coin.triggerDef?.minRing || 4}+)`;
  }
  if (eff && (eff.addXMultPerCurse || eff.addMultPerCurse)) {
    const curses = typeof state !== 'undefined' && Array.isArray(state?.curses) ? state.curses.length : 0;
    if (eff.addXMultPerCurse) {
      const curX = (eff.baseXMult || 110) + curses * eff.addXMultPerCurse;
      return `x${(curX / 100).toFixed(2)} Multi (x1.10 + x0.35/Curse)`;
    }
    const curM = Math.max(eff.minMult || 200, curses * eff.addMultPerCurse);
    return `+${Math.round(curM / 100)} Multi (+6M/Curse) & +$2`;
  }
  return side === 'heads' ? (coin.headsText || '') : (coin.tailsText || '');
}

async function loadGameData() {
  const res = await fetch('game_data.json');
  if (!res.ok) throw new Error(`Failed to load game_data.json (HTTP ${res.status})`);
  GAME_DATA = await res.json();

  ANTE_TARGETS = GAME_DATA.anteTargets || [];
  SHOP_RULES = { ...SHOP_RULES, ...(GAME_DATA.meta?.economy?.shopRules || {}) };

  COIN_POOL = (GAME_DATA.coins || []).map(c => ({
    ...c,
    icon: c.icon || COIN_ICONS[c.id] || '●',
    palette: getCoinPalette(c.id),
    trigger: formatCoinTrigger(c.trigger),
    triggerDef: c.trigger,
    headsText: c.heads?.label || '',
    tailsText: c.tails?.label || ''
  }));

  COIN_MODIFIERS = (GAME_DATA.coinModifiers || []).map(m => ({
    ...m,
    desc: m.description || m.desc || '',
    badge: MOD_BADGES[m.id]?.badge || m.id.toUpperCase(),
    badgeCls: MOD_BADGES[m.id]?.badgeCls || ''
  }));

  ENHANCEMENTS = (GAME_DATA.tileEnhancements || []).map(e => ({
    ...e,
    kind: 'enhancement',
    name: e.name.endsWith('Kit') ? e.name : `${e.name} Kit`,
    desc: e.description || e.desc || ''
  }));

  PIP_TYPES = (GAME_DATA.pipTypes || []).map(p => ({
    ...p,
    kind: 'pipType',
    name: p.name.endsWith('Kit') ? p.name : `${p.name} Kit`,
    desc: p.description || p.desc || ''
  }));

  CENTER_BARS = (GAME_DATA.centerBars || []).map(b => ({
    ...b,
    kind: 'centerBar',
    name: b.name.endsWith('Kit') ? b.name : `${b.name} Kit`,
    desc: b.description || b.desc || ''
  }));

  VOUCHERS = (GAME_DATA.vouchers || []).map(v => ({
    ...v,
    desc: v.effect || v.description || v.desc || ''
  }));

  STAMP_CARD_CONFIG = {
    stampsRequired: 6,
    ...(GAME_DATA.stampCard || {})
  };

  SHOP_GAMBLES = (GAME_DATA.shopGambles || []).map(g => ({
    ...g,
    desc: g.desc || g.description || ''
  }));

  // Keep Boss Blinds supported by current runtime rules
  const supportedBosses = new Set(['bottleneck', 'sand', 'sledge', 'tarnish', 'hollow', 'anchor', 'dampener']);
  BOSS_BLINDS = (GAME_DATA.bossBlinds || [])
    .filter(b => supportedBosses.has(b.id))
    .map(b => ({ ...b, desc: b.description || b.desc || '' }));

  return GAME_DATA;
}
