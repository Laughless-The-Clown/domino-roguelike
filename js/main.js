// === INPUTS ===
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  if (camera.dragging) {
    camera.x += e.clientX - camera.lastX;
    camera.y += e.clientY - camera.lastY;
    camera.lastX = e.clientX; camera.lastY = e.clientY;
    drawBoard();
    return;
  }
  const selTile = !state.discardMode ? state.hand.find(t => t.uid === state.selectedHandUid) : null;
  let bestIdx = -1, bestDist = 36 * camera.zoom;
  if (selTile) {
    state.openSockets.forEach((s, idx) => {
      if (getLegalPlacements(selTile, s).length === 0) return;
      const pt = worldToScreen(s.x, s.y);
      const d = Math.hypot(pt.x - sx, pt.y - sy);
      if (d < bestDist) { bestDist = d; bestIdx = idx; }
    });
  }
  if (bestIdx !== hoveredSocketIdx) {
    hoveredSocketIdx = bestIdx;
    drawBoard();
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 1 || e.button === 2) {
    camera.dragging = true; camera.lastX = e.clientX; camera.lastY = e.clientY;
    return;
  }
  if (hoveredSocketIdx >= 0) placeTileOnSocket(hoveredSocketIdx);
  else { camera.dragging = true; camera.lastX = e.clientX; camera.lastY = e.clientY; }
});
window.addEventListener('mouseup', () => camera.dragging = false);
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); rotateOffset++; drawBoard(); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camera.zoom = Math.max(0.45, Math.min(1.8, camera.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
  drawBoard();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const sm = document.getElementById('settings-modal');
    if (sm && sm.classList.contains('open')) { closeSettings(); return; }
    const cm = document.getElementById('collection-modal');
    if (cm && cm.classList.contains('open')) { closeTileCollection(); return; }
  }
  if (
    document.getElementById('title-screen')?.classList.contains('open') ||
    document.getElementById('collection-modal')?.classList.contains('open') ||
    document.getElementById('settings-modal')?.classList.contains('open')
  ) return;
  if (e.key === 'r' || e.key === 'R') { rotateOffset++; drawBoard(); }
  if (e.code === 'Space') { e.preventDefault(); centerCamera(); }
});

document.getElementById('btn-rotate').onclick = () => {
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.isTouchInput() && hoveredSocketIdx < 0 && !state.discardMode && !animState.running) {
    const selTile = state.hand.find(t => t.uid === state.selectedHandUid);
    if (selTile) {
      const firstLegalIdx = state.openSockets.findIndex(s => getLegalPlacements(selTile, s).length > 0);
      if (firstLegalIdx >= 0) hoveredSocketIdx = firstLegalIdx;
    }
  }
  rotateOffset++;
  drawBoard();
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
};
document.getElementById('btn-fire').onclick = fireWave;
document.getElementById('btn-center').onclick = centerCamera;
document.getElementById('btn-new').onclick = startNewRun;
document.getElementById('btn-speed').onclick = () => {
  state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
  document.getElementById('btn-speed').textContent = `${state.speed}x`;
  if (typeof RunSave !== 'undefined') RunSave.save();
};
document.getElementById('btn-log').onclick = () => {
  document.getElementById('log-drawer').classList.toggle('open');
};
document.getElementById('btn-settings').onclick = () => openSettings();

// === TITLE SCREEN & SETTINGS HANDLERS ===
function syncSettingsUI() {
  const volSlider = document.getElementById('opt-volume');
  const volVal = document.getElementById('opt-volume-val');
  const motCheck = document.getElementById('opt-reduce-motion');
  const pct = Math.round((GameSettings.volume ?? 0.8) * 100);
  if (volSlider) volSlider.value = String(pct);
  if (volVal) volVal.textContent = `${pct}%`;
  if (motCheck) motCheck.checked = !!GameSettings.reduceMotion;
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.fullscreen) {
    MobilePlatform.fullscreen.syncUI();
  }
}

function openSettings() {
  syncSettingsUI();
  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    if (typeof MobilePlatform !== 'undefined') {
      MobilePlatform.scrollContainerToTop(modal.querySelector('.settings-card'));
    }
  }
  AudioFX.popUp(true);
}
window.openSettings = openSettings;

function closeSettings() {
  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
  AudioFX.popUp(false);
}
window.closeSettings = closeSettings;

let lastVolTick = 0;
document.getElementById('opt-volume').addEventListener('input', (e) => {
  const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
  GameSettings.volume = pct / 100;
  const volVal = document.getElementById('opt-volume-val');
  if (volVal) volVal.textContent = `${pct}%`;
  const now = performance.now();
  if (now - lastVolTick > 90 && pct > 0) {
    lastVolTick = now;
    AudioFX.cashTick();
  }
});

document.getElementById('opt-reduce-motion').addEventListener('change', (e) => {
  GameSettings.reduceMotion = !!e.target.checked;
  AudioFX.clack(2);
});

document.getElementById('btn-settings-close').onclick = closeSettings;
document.getElementById('btn-settings-x').onclick = closeSettings;
document.getElementById('settings-modal').addEventListener('click', (e) => {
  if (e.target.id === 'settings-modal') closeSettings();
});

document.getElementById('btn-collection-close').onclick = closeTileCollection;
document.getElementById('btn-collection-x').onclick = closeTileCollection;
document.getElementById('collection-modal').addEventListener('click', (e) => {
  if (e.target.id === 'collection-modal') closeTileCollection();
});
document.querySelector('#collection-modal .collection-grid-wrap')?.addEventListener('scroll', hideCoinTooltip);

function syncTitleResumeUI() {
  const resumeBtn = document.getElementById('btn-title-resume');
  const startBtn = document.getElementById('btn-title-start');
  const infoEl = document.getElementById('title-save-info');
  if (!resumeBtn || !startBtn || !infoEl) return;

  const summary = typeof RunSave !== 'undefined' ? RunSave.getSummary() : null;
  if (summary) {
    resumeBtn.style.display = '';
    startBtn.textContent = '↻ NEW RUN';
    startBtn.classList.remove('primary', 'title-btn-main');
    startBtn.classList.add('title-btn-sub');
    const coinsTxt = `${summary.coinCount} Coin${summary.coinCount === 1 ? '' : 's'}`;
    infoEl.textContent = `SAVED RUN · Sector ${summary.sector} · ${summary.screenLabel} · $${summary.money} · ${coinsTxt}`;
    infoEl.style.display = '';
  } else {
    resumeBtn.style.display = 'none';
    startBtn.textContent = '▶ START RUN';
    startBtn.classList.add('primary', 'title-btn-main');
    startBtn.classList.remove('title-btn-sub');
    infoEl.style.display = 'none';
  }
}

document.getElementById('btn-title-settings').onclick = openSettings;
document.getElementById('btn-title-resume').onclick = () => {
  AudioFX.bagOpen();
  if (typeof RunSave !== 'undefined' && RunSave.restore()) return;
  const ts = document.getElementById('title-screen');
  if (ts) ts.classList.remove('open');
  resizeCanvas();
  startNewRun();
};
document.getElementById('btn-title-start').onclick = () => {
  const ts = document.getElementById('title-screen');
  if (ts) ts.classList.remove('open');
  AudioFX.bagOpen();
  resizeCanvas();
  startNewRun();
};
document.getElementById('btn-discard').onclick = () => {
  state.discardMode = !state.discardMode;
  state.selectedDiscardUids = [];
  hoveredSocketIdx = -1;
  if (!state.discardMode) autoSelectPlayable();
  if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
  renderHand(); drawBoard();
};
document.getElementById('btn-confirm-discard').onclick = () => {
  const count = state.selectedDiscardUids.length;
  if (count === 0 || state.discardsLeft <= 0) return;
  let removed = 0;
  let crowbarBonus = 0;
  for (const uid of state.selectedDiscardUids) {
    const idx = state.hand.findIndex(t => t.uid === uid);
    if (idx >= 0) {
      const discarded = state.hand.splice(idx, 1)[0];
      if (discarded.centerBar === 'crowbar') crowbarBonus += 1;
      state.discardPile.push(discarded);
      removed++;
    }
  }
  state.discardsLeft--;
  if (typeof notifyDiscardUsed === 'function') notifyDiscardUsed();
  const baseTarget = Math.min(getEffectiveHandSize(), state.hand.length + removed);
  drawToHand(baseTarget + crowbarBonus);
  state.discardMode = false;
  state.selectedDiscardUids = [];
  if (crowbarBonus > 0) {
    addLog(`Crowbar pried +${crowbarBonus} extra draw! Discarded ${removed} tile(s). Bag left: ${state.bag.length}`);
  } else {
    addLog(`Discarded ${removed} tile(s) (no reshuffle). Bag left: ${state.bag.length}`);
  }
  autoSelectPlayable();
  renderAll();
  if (typeof RunSave !== 'undefined') RunSave.save('board');
};

function addLog(msg) {
  const el = document.getElementById('log');
  const d = document.createElement('div');
  d.textContent = msg;
  el.prepend(d);
}
function clearLog() { document.getElementById('log').innerHTML = ''; }

// === ASYNC BOOTSTRAP (LOAD game_data.json THEN SHOW TITLE SCREEN) ===
(async function boot() {
  try {
    GameSettings.apply();
    syncSettingsUI();
    await loadGameData();
    syncTitleResumeUI();
    bindMapInputs();
    if (typeof MobilePlatform !== 'undefined') MobilePlatform.init();
    resizeCanvas();
    animLoop();

    // Optional URL Map Preview mode (e.g. ?mapPreview=3&reveal=1&macro=crosstown_corridor)
    const params = new URLSearchParams(window.location.search);
    const previewSector = parseInt(params.get('mapPreview'), 10);
    if (previewSector >= 1) {
      const ts = document.getElementById('title-screen');
      if (ts) ts.classList.remove('open');
      startNewRun();
      state.sector = previewSector;
      const forceMacro = params.get('macro') || null;
      state.map = generateSectorMap(previewSector, forceMacro ? { forceMacro } : {});
      state.map.nodes[0].conquered = true;
      if (params.get('reveal') === '1') state.map._revealAllDebug = true;
      openMapScreen();
      setTimeout(() => { if (typeof fitMapToDiscovered === 'function') fitMapToDiscovered(); }, 60);
    }
    // Optional URL Tile Forge Preview mode (e.g. ?forgePreview=1)
    if (params.get('forgePreview') === '1') {
      const ts = document.getElementById('title-screen');
      if (ts) ts.classList.remove('open');
      startNewRun();
      const t0 = state.masterBag[0];
      const t1 = state.masterBag[1];
      if (t0 && t1) {
        t0.pipA = 1; t0.pipB = 2; t0.enhancement = 'crystal';
        setTilePipTypes(t0, 'gilded', 'gilded');
        t0.centerBar = 'progress_bar'; t0.barCharge = 2;
        t1.pipA = 5; t1.pipB = 6; t1.enhancement = 'rubber';
        setTilePipTypes(t1, 'rainbow', 'none');
        t1.centerBar = 'chocolate_bar'; t1.barSegments = 4;
        state.pendingForge = {
          sessions: [{
            status: 'pending', mode: 'pips',
            origA: { ...t0 }, origB: { ...t1 },
            tileA: { ...t0 }, tileB: { ...t1 },
            resultLabel: null
          }]
        };
        openMasterForgeScreen();
      }
    }
  } catch (err) {
    console.error('Bootstrap failed:', err);
    alert('Failed to load game_data.json: ' + err.message);
  }
})();
