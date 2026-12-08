// === CANONICAL DATA LOADER (game_data.json v1.1.0) ===
let GAME_DATA = null;
let ANTE_TARGETS = [];
let COIN_POOL = [];
let COIN_MODIFIERS = [];
let ENHANCEMENTS = [];
let PIP_TYPES = [];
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
  echo_sovereign: '◈',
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
  unicorn_coin: '♞\uFE0E'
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
  echo_sovereign:        { rim: '#d8b4fe', face: '#9333ea', edge: '#641ea3' }, // Royal Violet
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
  unicorn_coin:          { rim: '#fbcfe8', face: '#ec4899', edge: '#9d174d' }  // Bubblegum Pink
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
    case 'LONGEST_ARM_END': return 'Last Tile (1/W)';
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
    default: return trig.type;
  }
}

function getCoinSideLabel(coin, side) {
  if (!coin) return '';
  const eff = coin[side];
  if (eff && eff.applyStoredMult) {
    const raw = typeof coin.storedMult === 'number' ? coin.storedMult : (coin.triggerDef?.baseStoredMult || 200);
    const n = Math.round(raw / 100);
    return side === 'heads' ? `+${n} Multi & double growth this wave` : `+${n} & x1.25 Multi`;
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
  const supportedBosses = new Set(['bottleneck', 'monolith', 'counterfeit', 'tarnish', 'anchor', 'dampener']);
  BOSS_BLINDS = (GAME_DATA.bossBlinds || [])
    .filter(b => supportedBosses.has(b.id))
    .map(b => ({ ...b, desc: b.description || b.desc || '' }));

  return GAME_DATA;
}
