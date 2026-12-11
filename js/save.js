// === AUTOMATIC RUN PERSISTENCE (LOCALSTORAGE) ===
const RunSave = (() => {
  const STORAGE_KEY = 'domino_roguelike_run_save_v1';
  const SAVE_VERSION = 1;

  function detectCurrentScreen() {
    if (document.getElementById('title-screen')?.classList.contains('open')) return null;
    if (!state || state.runEnded) return null;
    if (document.body.classList.contains('in-map')) return 'map';
    if (document.body.classList.contains('victory-ready')) return 'victory_dock';
    const overlayOpen = document.getElementById('overlay')?.classList.contains('show');
    if (document.body.classList.contains('in-shop') && overlayOpen) {
      if (document.querySelector('#modal-body .payout-modal-card')) return 'payout';
      return 'shop';
    }
    return 'board';
  }

  function buildSanitizedState() {
    const out = {};
    for (const [k, v] of Object.entries(state)) {
      if (k === 'subGrid') continue; // Rebuilt deterministically from boardNodes
      out[k] = v;
    }

    // Clone via JSON to guarantee clean snapshot before adjusting transient shop modals
    const cloned = JSON.parse(JSON.stringify(out));

    // Gamble showdown specs contain closure callbacks that cannot be serialized.
    // If left before flipping ('ready'), refund the gamble fee so the player can re-enter cleanly.
    const view = cloned.shop?.activeModalView;
    if (view && view.type === 'gamble_showdown') {
      if (view.phase === 'ready' && cloned.shop.gamble) {
        const refund = Number(cloned.shop.gamble.cost) || 0;
        cloned.money = (Number(cloned.money) || 0) + refund;
        cloned.shop.gamble.sold = false;
      }
      cloned.shop.activeModalView = null;
    }

    // Never persist transient discard-selection UI mode
    cloned.discardMode = false;
    cloned.selectedDiscardUids = [];

    return cloned;
  }

  function buildSummary(screen) {
    const screenLabel =
      screen === 'map' ? 'Metro Web' :
      screen === 'shop' ? 'Shop' :
      screen === 'payout' || screen === 'victory_dock' ? 'Payout' :
      `Wave ${state.turn || 1}/${state.maxTurns || 3}`;
    return {
      sector: state.sector || 1,
      nodesCleared: state.nodesCleared || 0,
      money: state.money || 0,
      coinCount: Array.isArray(state.coins) ? state.coins.length : 0,
      nodeName: state.activeNode?.name || 'Origin',
      screen,
      screenLabel
    };
  }

  function save(explicitScreen = null) {
    try {
      if (typeof state === 'undefined' || !state || !state.map || !Array.isArray(state.masterBag)) return false;
      if (state.runEnded) return false;
      if (typeof animState !== 'undefined' && animState.running) return false;
      if (window.location.search.includes('mapPreview=') || window.location.search.includes('forgePreview=')) return false;

      const screen = explicitScreen || detectCurrentScreen();
      if (!screen) return false;

      const payload = {
        version: SAVE_VERSION,
        savedAt: Date.now(),
        screen,
        activeNodeId: state.activeNode ? state.activeNode.id : null,
        nextTileUid: typeof nextTileUid === 'number' ? nextTileUid : 100,
        summary: buildSummary(screen),
        state: buildSanitizedState()
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn('RunSave.save failed:', err);
      return false;
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== SAVE_VERSION) return null;
      if (!data.state || !data.state.map || !Array.isArray(data.state.map.nodes)) return null;
      if (!Array.isArray(data.state.masterBag)) return null;
      return data;
    } catch {
      return null;
    }
  }

  function hasSave() {
    return !!load();
  }

  function getSummary() {
    const data = load();
    return data ? (data.summary || null) : null;
  }

  function clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  function restore() {
    const payload = load();
    if (!payload) {
      clear();
      return false;
    }

    try {
      state = payload.state;
      state.runEnded = false;
      if (!Array.isArray(state.stampCardQueue)) state.stampCardQueue = [];

      // Re-link state.activeNode to the actual node object in state.map.nodes
      if (payload.activeNodeId != null && state.map && Array.isArray(state.map.nodes)) {
        const linked = state.map.nodes.find(n => n.id === payload.activeNodeId);
        if (linked) state.activeNode = linked;
      }

      // Refresh loop treasure metadata from live TREASURE_DEFS (so updated names/icons/descriptions apply to saved runs)
      if (state.map && Array.isArray(state.map.loops) && typeof TREASURE_DEFS !== 'undefined') {
        for (const lp of state.map.loops) {
          if (lp?.treasure?.id && TREASURE_DEFS[lp.treasure.id]) {
            lp.treasure = TREASURE_DEFS[lp.treasure.id];
          }
        }
      }

      // Rebuild state.subGrid Map deterministically from state.boardNodes
      const migrateEnh = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          if (item && item.enhancement === 'bounce') item.enhancement = 'rubber';
        }
      };
      migrateEnh(state.masterBag);
      migrateEnh(state.bag);
      migrateEnh(state.hand);
      migrateEnh(state.discardPile);
      migrateEnh(state.boardNodes);

      state.subGrid = new Map();
      if (Array.isArray(state.boardNodes)) {
        for (const bn of state.boardNodes) {
          bn.spawnAnim = 0;
          bn.hitAnim = 0;
          if (Array.isArray(bn.cells)) {
            for (const c of bn.cells) {
              occupyHalf(c.x, c.y, bn.id, c.pip);
            }
          }
        }
      }

      // Ensure nextTileUid never collides with any existing tile UID
      let maxUid = Math.max(99, Number(payload.nextTileUid) || 99);
      const scanUids = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          if (item && typeof item.uid === 'number' && item.uid > maxUid) maxUid = item.uid;
        }
      };
      scanUids(state.masterBag);
      scanUids(state.bag);
      scanUids(state.hand);
      scanUids(state.discardPile);
      scanUids(state.boardNodes);
      nextTileUid = maxUid + 1;

      // Reset transient animation & UI state
      animState.running = false;
      animState.activeRing = -1;
      animState.scoreBanked = false;
      animState.collage = [];
      animState.popups = [];
      animState.particles = [];
      animState.ripples = [];
      animState.beams = [];
      animState.stamps = [];
      animState.equationWave = state.turn || 1;
      hoveredSocketIdx = -1;
      rotateOffset = 0;
      state.discardMode = false;
      state.selectedDiscardUids = [];

      const speedBtn = document.getElementById('btn-speed');
      if (speedBtn) speedBtn.textContent = `${state.speed || 1}x`;

      const ts = document.getElementById('title-screen');
      if (ts) ts.classList.remove('open');
      if (typeof resetTileCollectionState === 'function') resetTileCollectionState();
      if (typeof hideCoinTooltip === 'function') hideCoinTooltip();
      document.getElementById('log-drawer')?.classList.remove('open');
      resizeCanvas();

      const screen = payload.screen || 'board';

      if (screen === 'map') {
        openMapScreen();
        setTimeout(() => {
          if (typeof fitMapToDiscovered === 'function') fitMapToDiscovered();
        }, 60);
      } else if (screen === 'shop') {
        if (!state.shop) refreshShopStock();
        openShopFromMap(true);
      } else if (screen === 'payout') {
        document.body.classList.remove('in-map', 'wave-active', 'victory-ready');
        centerCamera();
        renderAll();
        openPayoutScreen(true);
      } else if (screen === 'victory_dock') {
        document.getElementById('overlay')?.classList.remove('show');
        document.body.classList.remove('in-shop', 'in-map', 'wave-active');
        centerCamera();
        renderAll();
        showVictoryDock();
      } else {
        document.getElementById('overlay')?.classList.remove('show');
        document.body.classList.remove('in-shop', 'in-map', 'wave-active', 'victory-ready');
        hideVictoryDock();
        clearLog();
        addLog(`Resumed run — Sector ${state.sector} · ${state.activeNode?.name || 'Node'} (Wave ${state.turn}/${state.maxTurns || 3})`);
        autoSelectPlayable();
        centerCamera();
        renderAll();
        if (typeof MobilePlatform !== 'undefined') MobilePlatform.syncTouchPlaceBar();
      }

      return true;
    } catch (err) {
      console.error('RunSave.restore failed:', err);
      clear();
      return false;
    }
  }

  // Save on browser tab hide / swipe-away / close (critical for mobile Safari & Chrome)
  window.addEventListener('pagehide', () => save());
  window.addEventListener('beforeunload', () => save());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });

  return { save, load, hasSave, getSummary, clear, restore };
})();
