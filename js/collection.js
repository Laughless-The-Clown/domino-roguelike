// === TILE COLLECTION VIEWER & BUILD PLANNER ===
const collectionUI = {
  sortBy: 'value',     // 'value' | 'face' | 'doubles' | 'enhancement' | 'pipType' | 'special' | 'added'
  sortDir: 'desc',     // 'desc' | 'asc'
  filterBy: 'all',     // 'all' | 'doubles' | 'enhanced' | 'painted' | 'high' | 'standard'
  pipFilter: null,     // null or -1..9
  scope: 'all'         // 'all' (masterBag) | 'draw' (remaining state.bag in match)
};

function isInActiveMatch() {
  return !!(
    state &&
    state.activeNode &&
    !document.body.classList.contains('in-shop') &&
    !document.body.classList.contains('in-map') &&
    !document.getElementById('title-screen')?.classList.contains('open')
  );
}

function getTileMatchLocationMap() {
  const map = new Map();
  if (!isInActiveMatch()) return map;
  if (Array.isArray(state.bag)) {
    for (const t of state.bag) map.set(t.uid, 'bag');
  }
  if (Array.isArray(state.hand)) {
    for (const t of state.hand) map.set(t.uid, 'hand');
  }
  if (Array.isArray(state.boardNodes)) {
    for (const n of state.boardNodes) map.set(n.uid, 'board');
  }
  if (Array.isArray(state.discardPile)) {
    for (const t of state.discardPile) map.set(t.uid, 'discard');
  }
  return map;
}

function getActiveCollectionSource() {
  const inMatch = isInActiveMatch();
  if (inMatch && collectionUI.scope === 'draw') {
    return Array.isArray(state.bag) ? state.bag : [];
  }
  return Array.isArray(state.masterBag) ? state.masterBag : [];
}

function resetTileCollectionState() {
  collectionUI.sortBy = 'value';
  collectionUI.sortDir = 'desc';
  collectionUI.filterBy = 'all';
  collectionUI.pipFilter = null;
  collectionUI.scope = 'all';
  const modal = document.getElementById('collection-modal');
  if (modal && modal.classList.contains('open')) {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
}

const COLLECTION_SORTS = [
  { id: 'value',       label: 'Pip Sum' },
  { id: 'face',        label: 'Pip Face' },
  { id: 'doubles',     label: 'Doubles' },
  { id: 'enhancement', label: 'Enhancement' },
  { id: 'pipType',     label: 'Pip Paint' },
  { id: 'special',     label: 'Special / Mod' },
  { id: 'added',       label: 'Added Order' }
];

const COLLECTION_FILTERS = [
  { id: 'all',      label: 'All' },
  { id: 'doubles',  label: 'Doubles' },
  { id: 'enhanced', label: 'Enhanced' },
  { id: 'painted',  label: 'Painted' },
  { id: 'bars',     label: 'Center Bars' },
  { id: 'high',     label: 'High Pips (7-9)' },
  { id: 'standard', label: 'Standard' }
];

function getCollectionTileStats(tile) {
  const [pA, pB] = getTilePips(tile);
  const valA = pA === -1 ? 10 : pA;
  const valB = pB === -1 ? 10 : pB;
  const sum = (pA === -1 ? 0 : pA) + (pB === -1 ? 0 : pB);
  const sortSum = valA + valB;
  const lo = Math.min(valA, valB);
  const hi = Math.max(valA, valB);
  const isPhysicalDouble = pA === pB && pA >= 0;
  const hasWild = pA === -1 || pB === -1;
  const hasHighPip = pA >= 7 || pB >= 7;
  const isCrown9 = pA === 9 || pB === 9;
  const countsAsDouble = isPhysicalDouble || isCrown9;
  const hasEnh = !!tile.enhancement && tile.enhancement !== 'none';
  const hasPip = typeof tileHasAnyPipType === 'function' ? tileHasAnyPipType(tile) : (!!tile.pipType && tile.pipType !== 'none');
  const hasBar = !!tile.centerBar && tile.centerBar !== 'none';
  const modScore = (hasWild ? 2.5 : 0) + (hasEnh ? 2 : 0) + (hasPip ? 2 : 0) + (hasBar ? 2 : 0) + (hasHighPip ? 1 : 0) + (countsAsDouble ? 0.5 : 0);
  return { pA, pB, valA, valB, sum, sortSum, lo, hi, isPhysicalDouble, hasWild, hasHighPip, isCrown9, countsAsDouble, hasEnh, hasPip, hasBar, modScore };
}

function getFilteredSortedCollection(sourceBag) {
  const bag = Array.isArray(sourceBag) ? sourceBag : getActiveCollectionSource();
  const filtered = bag.filter(tile => {
    const s = getCollectionTileStats(tile);
    if (collectionUI.pipFilter !== null) {
      if (s.pA !== collectionUI.pipFilter && s.pB !== collectionUI.pipFilter) return false;
    }
    switch (collectionUI.filterBy) {
      case 'doubles':  return s.countsAsDouble;
      case 'enhanced': return s.hasEnh;
      case 'painted':  return s.hasPip;
      case 'bars':     return s.hasBar;
      case 'high':     return s.hasHighPip;
      case 'standard': return !s.hasEnh && !s.hasPip && !s.hasBar && !s.hasHighPip && !s.hasWild;
      default:         return true;
    }
  });

  const dir = collectionUI.sortDir === 'asc' ? 1 : -1;
  filtered.sort((a, b) => {
    const sa = getCollectionTileStats(a);
    const sb = getCollectionTileStats(b);
    let cmp = 0;

    switch (collectionUI.sortBy) {
      case 'value':
        cmp = (sa.sortSum - sb.sortSum) || (sa.hi - sb.hi) || (sa.lo - sb.lo);
        break;
      case 'face':
        cmp = (sa.lo - sb.lo) || (sa.hi - sb.hi);
        break;
      case 'doubles': {
        const da = sa.isPhysicalDouble ? 2 : (sa.isCrown9 ? 1 : 0);
        const db = sb.isPhysicalDouble ? 2 : (sb.isCrown9 ? 1 : 0);
        cmp = (da - db) || (sa.sortSum - sb.sortSum) || (sa.hi - sb.hi);
        break;
      }
      case 'enhancement': {
        const ea = sa.hasEnh ? a.enhancement : '';
        const eb = sb.hasEnh ? b.enhancement : '';
        if (sa.hasEnh !== sb.hasEnh) cmp = sa.hasEnh ? 1 : -1;
        else if (ea !== eb) cmp = eb.localeCompare(ea);
        else cmp = (sa.sortSum - sb.sortSum) || (sa.hi - sb.hi);
        break;
      }
      case 'pipType': {
        const pa = sa.hasPip ? a.pipType : '';
        const pb = sb.hasPip ? b.pipType : '';
        if (sa.hasPip !== sb.hasPip) cmp = sa.hasPip ? 1 : -1;
        else if (pa !== pb) cmp = pb.localeCompare(pa);
        else cmp = (sa.sortSum - sb.sortSum) || (sa.hi - sb.hi);
        break;
      }
      case 'special':
        cmp = (sa.modScore - sb.modScore) || (sa.sortSum - sb.sortSum) || (sa.hi - sb.hi);
        break;
      case 'added':
        cmp = (a.uid || 0) - (b.uid || 0);
        break;
    }

    if (cmp !== 0) return cmp * dir;
    return (a.uid || 0) - (b.uid || 0);
  });

  return filtered;
}

function renderTileCollection() {
  const modal = document.getElementById('collection-modal');
  if (!modal) return;
  hideCoinTooltip();

  const inMatch = isInActiveMatch();
  if (!inMatch && collectionUI.scope !== 'all') collectionUI.scope = 'all';

  const masterCount = Array.isArray(state.masterBag) ? state.masterBag.length : 0;
  const drawCount = Array.isArray(state.bag) ? state.bag.length : 0;
  const bag = getActiveCollectionSource();
  const locMap = getTileMatchLocationMap();
  const list = getFilteredSortedCollection(bag);

  // Scope toggle (shown only during an active match)
  const scopeEl = document.getElementById('coll-scope-toggle');
  if (scopeEl) {
    if (inMatch) {
      scopeEl.style.display = 'inline-flex';
      scopeEl.innerHTML = `
        <button type="button" class="coll-scope-btn ${collectionUI.scope === 'all' ? 'active' : ''}" onclick="setCollectionScope('all')">Full Deck (${masterCount})</button>
        <button type="button" class="coll-scope-btn ${collectionUI.scope === 'draw' ? 'active' : ''}" onclick="setCollectionScope('draw')">Draw Pile (${drawCount})</button>
      `;
    } else {
      scopeEl.style.display = 'none';
      scopeEl.innerHTML = '';
    }
  }

  // Compute deck-wide build-planning stats
  let doublesCount = 0;
  let enhancedCount = 0;
  let paintedCount = 0;
  let highPipCount = 0;
  let totalPipSum = 0;
  const pipCounts = new Map();
  for (let p = 0; p <= 9; p++) pipCounts.set(p, 0);
  pipCounts.set(-1, 0);

  for (const t of bag) {
    const s = getCollectionTileStats(t);
    if (s.countsAsDouble) doublesCount++;
    if (s.hasEnh) enhancedCount++;
    if (s.hasPip) paintedCount++;
    if (s.hasHighPip) highPipCount++;
    totalPipSum += s.sum;
    pipCounts.set(s.pA, (pipCounts.get(s.pA) || 0) + 1);
    pipCounts.set(s.pB, (pipCounts.get(s.pB) || 0) + 1);
  }
  const avgPips = bag.length ? (totalPipSum / bag.length).toFixed(1) : '0.0';

  const showingEl = document.getElementById('coll-showing-pill');
  if (showingEl) {
    const scopeWord = (inMatch && collectionUI.scope === 'draw') ? 'IN DRAW PILE' : 'IN BAG';
    showingEl.textContent = list.length === bag.length
      ? `${bag.length} TILES ${scopeWord}`
      : `${list.length} / ${bag.length} SHOWN`;
  }

  // Summary strip
  const summaryEl = document.getElementById('coll-summary');
  if (summaryEl) {
    const visiblePips = [0, 1, 2, 3, 4, 5, 6];
    for (const hp of [7, 8, 9]) {
      if ((pipCounts.get(hp) || 0) > 0 || collectionUI.pipFilter === hp) visiblePips.push(hp);
    }
    if ((pipCounts.get(-1) || 0) > 0 || collectionUI.pipFilter === -1) visiblePips.push(-1);

    summaryEl.innerHTML = `
      <div class="coll-stats-row">
        <span class="coll-stat-chip">AVG SUM <strong>${avgPips}</strong></span>
        <span class="coll-stat-chip">DOUBLES <strong>${doublesCount}</strong></span>
        <span class="coll-stat-chip gold">ENHANCED <strong>${enhancedCount}</strong></span>
        <span class="coll-stat-chip gold">PAINTED <strong>${paintedCount}</strong></span>
        <span class="coll-stat-chip hi">HIGH PIPS <strong>${highPipCount}</strong></span>
      </div>
      <div class="coll-pip-bar">
        <span class="coll-pip-label">Pip Halves (click to filter):</span>
        ${visiblePips.map(p => {
          const cnt = pipCounts.get(p) || 0;
          const label = p === -1 ? '★' : String(p);
          const cls = [
            'coll-pip-chip',
            p >= 7 ? 'high-pip' : '',
            p === -1 ? 'wild-pip' : '',
            cnt === 0 ? 'zero' : '',
            collectionUI.pipFilter === p ? 'active' : ''
          ].filter(Boolean).join(' ');
          return `<button type="button" class="${cls}" onclick="toggleCollectionPipFilter(${p})"><span class="p-num">${label}</span><span class="p-cnt">×${cnt}</span></button>`;
        }).join('')}
        ${collectionUI.pipFilter !== null ? `<button type="button" class="coll-pip-chip" onclick="toggleCollectionPipFilter(null)">Clear Pip ✕</button>` : ''}
      </div>
    `;
  }

  // Controls
  const controlsEl = document.getElementById('coll-controls');
  if (controlsEl) {
    const dirLabel = collectionUI.sortDir === 'desc' ? '↓ High→Low' : '↑ Low→High';
    controlsEl.innerHTML = `
      <div class="coll-control-group">
        <span class="coll-ctrl-label">Sort:</span>
        ${COLLECTION_SORTS.map(s => `
          <button type="button" class="coll-pill-btn ${collectionUI.sortBy === s.id ? 'active' : ''}" onclick="setCollectionSort('${s.id}')">${s.label}</button>
        `).join('')}
        <button type="button" class="coll-dir-btn" onclick="toggleCollectionSortDir()" title="Toggle Sort Direction">${dirLabel}</button>
      </div>
      <div class="coll-control-group">
        <span class="coll-ctrl-label">Filter:</span>
        ${COLLECTION_FILTERS.map(f => `
          <button type="button" class="coll-pill-btn filter-btn ${collectionUI.filterBy === f.id ? 'active' : ''}" onclick="setCollectionFilter('${f.id}')">${f.label}</button>
        `).join('')}
      </div>
    `;
  }

  // Grid
  const gridEl = document.getElementById('coll-grid');
  if (!gridEl) return;
  gridEl.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'collection-empty';
    const hasFilters = collectionUI.filterBy !== 'all' || collectionUI.pipFilter !== null || (inMatch && collectionUI.scope === 'draw');
    empty.innerHTML = `
      <div>No tiles match the current filter.</div>
      ${hasFilters ? `<button type="button" class="coll-pill-btn active" style="margin-top:12px;" onclick="resetCollectionFilters()">Reset Filters</button>` : ''}
    `;
    gridEl.appendChild(empty);
    return;
  }

  const locLabels = { bag: 'BAG', hand: 'HAND', board: 'BOARD', discard: 'DISCARD' };

  for (const tile of list) {
    const s = getCollectionTileStats(tile);
    const cell = document.createElement('div');
    cell.className = 'coll-tile-cell';
    if (s.hasEnh && s.hasPip) cell.classList.add('is-stacked');
    else if (s.hasHighPip) cell.classList.add('is-high');

    const loc = inMatch && collectionUI.scope === 'all' ? locMap.get(tile.uid) : null;
    if (loc && loc !== 'bag') cell.classList.add('is-drawn', `loc-${loc}`);

    if (loc) {
      const badge = document.createElement('span');
      badge.className = `coll-loc-badge loc-${loc}`;
      badge.textContent = locLabels[loc] || loc.toUpperCase();
      cell.appendChild(badge);
    }

    const dom = createHandTileDOM(tile, false);
    cell.appendChild(dom);

    const pALbl = s.pA === -1 ? '★' : s.pA;
    const pBLbl = s.pB === -1 ? '★' : s.pB;
    const subParts = [];
    if (s.pA === 7 && s.pB === 7) subParts.push('Prism 7-7');
    else {
      if (s.isPhysicalDouble) subParts.push('Double');
      if (s.pA === 7 || s.pB === 7) subParts.push('Lucky 7');
      if (s.pA === 8 || s.pB === 8) subParts.push('Heavy 8');
      if (s.pA === 9 || s.pB === 9) subParts.push('Crown 9');
    }
    const subText = subParts.length ? subParts.join(' · ') : (s.hasEnh || s.hasPip || s.hasBar ? 'Modified' : 'Standard');
    const subCls = s.hasHighPip ? 'hi' : (s.countsAsDouble ? 'dbl' : '');

    const meta = document.createElement('div');
    meta.className = 'coll-tile-meta';
    meta.innerHTML = `
      <div class="coll-tile-label">${pALbl}-${pBLbl} · ${s.sum}p</div>
      <div class="coll-tile-sub ${subCls}">${subText}</div>
    `;
    cell.appendChild(meta);

    cell.addEventListener('mouseenter', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) showTileTooltip(tile, cell); });
    cell.addEventListener('mouseleave', () => { if (typeof MobilePlatform === 'undefined' || !MobilePlatform.isTouchInput()) hideCoinTooltip(); });
    if (typeof MobilePlatform !== 'undefined') MobilePlatform.bindCollectionTileTouch(cell, tile);
    gridEl.appendChild(cell);
  }
}

function openTileCollection() {
  hideCoinTooltip();
  renderTileCollection();
  const modal = document.getElementById('collection-modal');
  if (modal) {
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    if (typeof MobilePlatform !== 'undefined') {
      MobilePlatform.scrollContainerToTop(modal.querySelector('.collection-grid-wrap'));
    }
  }
  if (typeof AudioFX !== 'undefined') AudioFX.popUp(true);
}
window.openTileCollection = openTileCollection;

function closeTileCollection() {
  hideCoinTooltip();
  const modal = document.getElementById('collection-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
  if (typeof AudioFX !== 'undefined') AudioFX.popUp(false);
}
window.closeTileCollection = closeTileCollection;

window.setCollectionSort = (sortId) => {
  if (collectionUI.sortBy === sortId) {
    collectionUI.sortDir = collectionUI.sortDir === 'desc' ? 'asc' : 'desc';
  } else {
    collectionUI.sortBy = sortId;
    collectionUI.sortDir = (sortId === 'face') ? 'asc' : 'desc';
  }
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};

window.toggleCollectionSortDir = () => {
  collectionUI.sortDir = collectionUI.sortDir === 'desc' ? 'asc' : 'desc';
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};

window.setCollectionFilter = (filterId) => {
  collectionUI.filterBy = filterId;
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};

window.toggleCollectionPipFilter = (pip) => {
  collectionUI.pipFilter = (pip === null || collectionUI.pipFilter === pip) ? null : pip;
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};

window.setCollectionScope = (scope) => {
  collectionUI.scope = scope === 'draw' ? 'draw' : 'all';
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};

window.resetCollectionFilters = () => {
  collectionUI.filterBy = 'all';
  collectionUI.pipFilter = null;
  collectionUI.scope = 'all';
  if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
  renderTileCollection();
};
