// === CANONICAL DATA LOADER (game_data.json v1.1.0) ===
let GAME_DATA = null;
let ANTE_TARGETS = [];
let COIN_POOL = [];
let COIN_MODIFIERS = [];
let ENHANCEMENTS = [];
let PIP_TYPES = [];
let VOUCHERS = [];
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
  even_keel_farthing: '⚖',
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
  alchemists_seal: '⚗',
  ledger_token: '$',
  high_rollers_doubloon: '6',
  prism_crown: '♛',
  ouroboros_medallion: '∞',
  titans_crown: 'Ω',
  minters_stamp: '★',
  forge_medallion: '⚒',
  unicorn_coin: '🦄'
};

const MOD_BADGES = {
  weighted:       { badge: '75% H',  badgeCls: '' },
  weighted_tails: { badge: '75% T',  badgeCls: 'mag' },
  double_headed:  { badge: '100% H', badgeCls: '' },
  double_tailed:  { badge: '100% T', badgeCls: 'mag' },
  magnetic:       { badge: 'MAG',    badgeCls: 'mag' },
  polarized:      { badge: 'POL',    badgeCls: 'crk' },
  cracked:        { badge: 'BOTH',   badgeCls: 'crk' },
  gilded:         { badge: '+$1',    badgeCls: 'gld' }
};

function formatCoinTrigger(trig) {
  if (!trig || !trig.type) return 'Special';
  switch (trig.type) {
    case 'PIP_MATCH': return trig.pips.length === 1 && trig.pips[0] === 0 ? 'Blank (0)' : `${trig.pips.join(' or ')} pip`;
    case 'ARM_END': return 'Arm End';
    case 'RING_MIN': return `Ring ${trig.minRing}+`;
    case 'RING_RANGE': return `Ring ${trig.minRing}–${trig.maxRing}`;
    case 'DOUBLE': return 'Double';
    case 'PIP_PARITY': return trig.parity === 'odd' ? 'Odd pip' : 'Even pip (2–8)';
    case 'BENT_TILE': return '90° Bent Tile';
    case 'FULL_HAND_PLAYED': return `All ${trig.minPlacements || 5} Placed (1/T)`;
    case 'ON_WAVE_FIRE_PER_UNUSED_DISCARD': return 'Wave / Unused Disc';
    case 'ALL_FIVES': return 'All-Fives';
    case 'LONGEST_ARM_END': return 'Last Tile (1/T)';
    case 'OTHER_COIN_TAILS': return 'Other Coin Tails';
    case 'MIN_ARM_ENDS': return `${trig.minArmEnds || 4}+ Arm Ends (1/T)`;
    case 'ENHANCED_TILE': return 'Enhanced Tile';
    case 'ON_WAVE_FIRE': return 'Wave Fire (1/T)';
    case 'TURN_3_OR_LOOP': return 'Turn 3 / Loop';
    case 'TILE_PIP_SUM_MIN': return `Pip Sum ≥ ${trig.minSum || 10}`;
    case 'ON_WAVE_FIRE_PER_MODIFIED_COIN': return 'Wave / Mod Coin';
    case 'SCALING_ALL_FIVES_OR_LOOP': return 'All-Fives / Loop';
    default: return trig.type;
  }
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

  // Keep Boss Blinds supported by current runtime rules
  const supportedBosses = new Set(['bottleneck', 'monolith', 'counterfeit', 'tarnish', 'anchor', 'dampener']);
  BOSS_BLINDS = (GAME_DATA.bossBlinds || [])
    .filter(b => supportedBosses.has(b.id))
    .map(b => ({ ...b, desc: b.description || b.desc || '' }));

  return GAME_DATA;
}
