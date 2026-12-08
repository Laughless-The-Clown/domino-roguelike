// === MOBILE TOUCH CONTROLS, FULLSCREEN MANAGER & RESPONSIVE VIEWPORT ENGINE ===
// Isolated single-codebase mobile layer: desktop stays untouched while phones/tablets
// automatically get touch pan/pinch-zoom, two-step tap-to-preview placement, touch coin
// inspect/reorder/sell, dynamic viewport sizing, and Fullscreen API support.

const MobilePlatform = (() => {
  let usingTouch = false;
  let inspectedCoinKey = null;
  let inspectedTileEl = null;
  let resizeTimer = null;

  const coarseMedia = typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse), (hover: none)')
    : null;

  function detectInitialTouch() {
    usingTouch = !!(coarseMedia && coarseMedia.matches);
    document.body.classList.toggle('is-touch', usingTouch);
  }

  function isCompactLayout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return w <= 768 || (w <= 960 && h <= 520);
  }

  function isPhonePortrait() {
    return window.innerWidth <= 768 && window.innerHeight >= window.innerWidth;
  }

  function isPhoneLandscape() {
    return window.innerWidth <= 960 && window.innerHeight <= 520 && window.innerWidth > window.innerHeight;
  }

  function isTouchInput() {
    return usingTouch || (coarseMedia ? coarseMedia.matches : false);
  }

  function syncLayoutClasses() {
    const compact = isCompactLayout();
    const landscape = isPhoneLandscape();
    document.body.classList.toggle('is-mobile-layout', compact);
    document.body.classList.toggle('is-phone-landscape', landscape);
    document.body.classList.toggle('is-touch', isTouchInput());

    // Update collection modal hint text for touch vs desktop
    const collHint = document.querySelector('#collection-modal .collection-hint');
    if (collHint) {
      collHint.textContent = isTouchInput()
        ? 'Tap any modified or high-pip tile to inspect its effects. Tap a pip chip above to filter.'
        : 'Hover any modified or high-pip tile to inspect its effects. Click a pip count above to filter by pip.';
    }
  }

  // Computes the open visual center & comfortable zoom for the Domino board on any screen
  function getBoardCameraPreset() {
    const w = canvas ? canvas.width : window.innerWidth;
    const h = canvas ? canvas.height : window.innerHeight;
    if (!isCompactLayout()) {
      return { cx: w / 2, cy: h / 2, zoom: 1 };
    }
    const dock = document.getElementById('hand-dock');
    const wave = document.getElementById('wave-stage');
    const coins = document.getElementById('coin-rail-wrap');
    const blind = document.getElementById('hud-blind');

    let topClear = 0;
    for (const el of [blind, coins, wave]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      // Ignore elements sitting near the bottom or side-only in landscape
      if (isPhoneLandscape() && el === wave) continue;
      if (r.height > 0 && r.bottom < h * 0.55) {
        topClear = Math.max(topClear, r.bottom);
      }
    }
    let botClear = h;
    if (dock) {
      const dr = dock.getBoundingClientRect();
      if (dr.height > 0 && dr.top > h * 0.5) botClear = Math.min(botClear, dr.top);
    }

    const leftClear = isPhoneLandscape() && wave
      ? Math.min(w * 0.34, wave.getBoundingClientRect().right + 8)
      : 0;

    const availW = Math.max(200, w - leftClear);
    const availH = Math.max(180, botClear - topClear);
    const cx = leftClear + availW / 2;
    const cy = topClear + availH / 2;
    const zoom = isPhoneLandscape()
      ? Math.max(0.68, Math.min(0.92, availH / 260))
      : Math.max(0.72, Math.min(0.95, Math.min(availW, availH) / 430));

    return { cx, cy, zoom };
  }

  function getMapInitialZoom() {
    if (!isCompactLayout()) return 1;
    return isPhoneLandscape() ? 0.72 : 0.78;
  }

  // === FULLSCREEN API MANAGER ===
  const fullscreen = {
    isStandalonePWA() {
      return !!(
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true
      );
    },
    isSupported() {
      const el = document.documentElement;
      return !!(
        document.fullscreenEnabled ||
        document.webkitFullscreenEnabled ||
        el.requestFullscreen ||
        el.webkitRequestFullscreen
      );
    },
    isActive() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    },
    async setEnabled(want) {
      const el = document.documentElement;
      try {
        if (want) {
          if (this.isActive()) return true;
          if (el.requestFullscreen) {
            try {
              await el.requestFullscreen({ navigationUI: 'hide' });
            } catch {
              await el.requestFullscreen();
            }
          } else if (el.webkitRequestFullscreen) {
            el.webkitRequestFullscreen();
          }
        } else {
          if (!this.isActive()) return true;
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        }
      } catch (err) {
        console.warn('Fullscreen toggle failed:', err);
      }
      this.syncUI();
      scheduleViewportRefresh();
      return this.isActive();
    },
    syncUI() {
      const chk = document.getElementById('opt-fullscreen');
      const desc = document.getElementById('opt-fullscreen-desc');
      const row = document.getElementById('setting-row-fullscreen');
      if (!chk) return;

      if (this.isStandalonePWA()) {
        chk.checked = true;
        chk.disabled = true;
        if (desc) desc.textContent = 'Running in Home Screen fullscreen mode';
        if (row) row.classList.add('setting-note-only');
        return;
      }

      if (!this.isSupported()) {
        chk.checked = false;
        chk.disabled = true;
        if (desc) {
          const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
          desc.textContent = isIOS
            ? 'On iPhone Safari, tap Share → "Add to Home Screen" for fullscreen'
            : 'Fullscreen is not supported by this browser';
        }
        if (row) row.classList.add('setting-note-only');
        return;
      }

      chk.disabled = false;
      chk.checked = this.isActive();
      if (row) row.classList.remove('setting-note-only');
      if (desc) {
        desc.textContent = this.isActive()
          ? 'Fullscreen active — toggle off to restore browser bars'
          : 'Fill the entire screen and hide browser bars';
      }
    }
  };

  function scrollContainerToTop(el) {
    if (!el) return;
    el.scrollTop = 0;
    requestAnimationFrame(() => {
      if (el) el.scrollTop = 0;
    });
  }

  function scrollOverlayToTop() {
    scrollContainerToTop(document.getElementById('modal-body'));
    scrollContainerToTop(document.getElementById('overlay'));
  }

  function scheduleViewportRefresh() {
    syncLayoutClasses();
    if (typeof resizeCanvas === 'function') resizeCanvas();
    if (typeof resizeMapCanvas === 'function') resizeMapCanvas();
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      syncLayoutClasses();
      if (typeof resizeCanvas === 'function') resizeCanvas();
      if (typeof resizeMapCanvas === 'function') resizeMapCanvas();
    }, 150);
  }

  // === TOUCH PLACEMENT ACTION BAR (PREVIEW -> BEND -> CONFIRM) ===
  function syncTouchPlaceBar() {
    const bar = document.getElementById('touch-place-bar');
    if (!bar) return;

    const shouldShow =
      isTouchInput() &&
      typeof state !== 'undefined' &&
      !animState.running &&
      !state.discardMode &&
      !document.body.classList.contains('in-shop') &&
      !document.body.classList.contains('in-map') &&
      !document.body.classList.contains('victory-ready') &&
      hoveredSocketIdx >= 0 &&
      state.openSockets &&
      state.openSockets[hoveredSocketIdx];

    if (!shouldShow) {
      bar.classList.remove('show');
      bar.setAttribute('aria-hidden', 'true');
      return;
    }

    const selTile = state.hand ? state.hand.find(t => t.uid === state.selectedHandUid) : null;
    const socket = state.openSockets[hoveredSocketIdx];
    const legal = selTile ? getLegalPlacements(selTile, socket) : [];
    if (!selTile || legal.length === 0) {
      hoveredSocketIdx = -1;
      bar.classList.remove('show');
      bar.setAttribute('aria-hidden', 'true');
      return;
    }

    const bendBtn = document.getElementById('btn-touch-bend');
    if (bendBtn) {
      if (legal.length > 1) {
        const idx = (rotateOffset % legal.length) + 1;
        bendBtn.style.display = '';
        bendBtn.textContent = `↻ Bend (${idx}/${legal.length})`;
      } else {
        bendBtn.style.display = 'none';
      }
    }

    bar.classList.add('show');
    bar.setAttribute('aria-hidden', 'false');
  }

  function clearTouchPreview() {
    if (hoveredSocketIdx !== -1) {
      hoveredSocketIdx = -1;
      if (typeof drawBoard === 'function') drawBoard();
    }
    syncTouchPlaceBar();
  }

  // === BOARD CANVAS TOUCH CONTROLLER (PAN, PINCH-ZOOM, TAP-PREVIEW-PLACE) ===
  function bindBoardTouchInputs() {
    const board = document.getElementById('board');
    if (!board) return;

    const touchState = {
      mode: 'none', // 'none' | 'pan' | 'pinch' | 'bend'
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
      bendSocketIdx: -1,
      bendWasAlreadySelected: false,
      pinchDist: 0,
      pinchWorldX: 0,
      pinchWorldY: 0,
      pinchStartZoom: 1
    };

    const findBestSocket = (sx, sy) => {
      if (!state || state.discardMode || animState.running) return -1;
      const selTile = state.hand ? state.hand.find(t => t.uid === state.selectedHandUid) : null;
      if (!selTile || !state.openSockets) return -1;
      if (state.placementsLeft <= 0 && selTile.enhancement !== 'phantom') return -1;
      let bestIdx = -1;
      let bestDist = Math.max(46, 40 * camera.zoom);
      state.openSockets.forEach((s, idx) => {
        if (getLegalPlacements(selTile, s).length === 0) return;
        const pt = worldToScreen(s.x, s.y);
        const d = Math.hypot(pt.x - sx, pt.y - sy);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });
      return bestIdx;
    };

    const applyBendFromVector = (socketIdx, vx, vy) => {
      const dist = Math.hypot(vx, vy);
      if (dist < 18) return false;
      const selTile = state.hand ? state.hand.find(t => t.uid === state.selectedHandUid) : null;
      const socket = state.openSockets ? state.openSockets[socketIdx] : null;
      if (!selTile || !socket) return false;
      const legal = getLegalPlacements(selTile, socket);
      if (legal.length <= 1) return false;

      const ux = vx / dist;
      const uy = vy / dist;
      const curIdx = rotateOffset % legal.length;
      const cur = legal[curIdx];

      const pickBest = (candidates) => {
        let bestI = -1;
        let bestDot = 0.25;
        for (const i of candidates) {
          const p = legal[i];
          const dv = DIRS[p.dir];
          if (!dv) continue;
          const dot = ux * dv.dx + uy * dv.dy;
          if (dot > bestDot) {
            bestDot = dot;
            bestI = i;
          }
        }
        return bestI;
      };

      const sameOri = [];
      const allIdx = [];
      for (let i = 0; i < legal.length; i++) {
        allIdx.push(i);
        if (cur && legal[i].c1.pip === cur.c1.pip && legal[i].c1.mathMode === cur.c1.mathMode) {
          sameOri.push(i);
        }
      }

      let bestI = pickBest(sameOri);
      if (bestI < 0) bestI = pickBest(allIdx);
      if (bestI >= 0 && bestI !== curIdx) {
        rotateOffset = bestI;
        if (typeof AudioFX !== 'undefined') AudioFX.clack(1);
        drawBoard();
        syncTouchPlaceBar();
        return true;
      }
      return false;
    };

    const startPinch = (t1, t2) => {
      const rect = board.getBoundingClientRect();
      const mx = (t1.clientX + t2.clientX) / 2 - rect.left;
      const my = (t1.clientY + t2.clientY) / 2 - rect.top;
      touchState.mode = 'pinch';
      touchState.moved = true;
      touchState.pinchDist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
      touchState.pinchStartZoom = camera.zoom;
      touchState.pinchWorldX = (mx - camera.x) / (UNIT * camera.zoom);
      touchState.pinchWorldY = (my - camera.y) / (UNIT * camera.zoom);
    };

    board.addEventListener('touchstart', (e) => {
      markTouchActive();
      if (typeof AudioFX !== 'undefined' && AudioFX.unlock) AudioFX.unlock();
      e.preventDefault();
      dismissTouchTooltips();

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const rect = board.getBoundingClientRect();
        const sx = t.clientX - rect.left;
        const sy = t.clientY - rect.top;
        touchState.startX = t.clientX;
        touchState.startY = t.clientY;
        touchState.lastX = t.clientX;
        touchState.lastY = t.clientY;
        touchState.moved = false;

        const hitIdx = findBestSocket(sx, sy);
        const selTile = hitIdx >= 0 && state.hand
          ? state.hand.find(tile => tile.uid === state.selectedHandUid)
          : null;
        const legal = selTile && state.openSockets[hitIdx]
          ? getLegalPlacements(selTile, state.openSockets[hitIdx])
          : [];

        if (hitIdx >= 0 && legal.length > 1) {
          touchState.mode = 'bend';
          touchState.bendSocketIdx = hitIdx;
          touchState.bendWasAlreadySelected = (hitIdx === hoveredSocketIdx);
          if (!touchState.bendWasAlreadySelected) {
            hoveredSocketIdx = hitIdx;
            rotateOffset = 0;
            if (typeof AudioFX !== 'undefined') AudioFX.clack(1);
            drawBoard();
            syncTouchPlaceBar();
          }
        } else {
          touchState.mode = 'pan';
          touchState.bendSocketIdx = -1;
          touchState.bendWasAlreadySelected = false;
        }
      } else if (e.touches.length >= 2) {
        startPinch(e.touches[0], e.touches[1]);
      }
    }, { passive: false });

    board.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (touchState.mode === 'pinch' && e.touches.length >= 2) {
        const t1 = e.touches[0], t2 = e.touches[1];
        const rect = board.getBoundingClientRect();
        const mx = (t1.clientX + t2.clientX) / 2 - rect.left;
        const my = (t1.clientY + t2.clientY) / 2 - rect.top;
        const dist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        const nextZoom = Math.max(0.42, Math.min(2.0, touchState.pinchStartZoom * (dist / touchState.pinchDist)));
        camera.zoom = nextZoom;
        camera.x = mx - touchState.pinchWorldX * UNIT * nextZoom;
        camera.y = my - touchState.pinchWorldY * UNIT * nextZoom;
        drawBoard();
        return;
      }

      if (touchState.mode === 'bend' && e.touches.length === 1) {
        const t = e.touches[0];
        const vx = t.clientX - touchState.startX;
        const vy = t.clientY - touchState.startY;
        if (Math.hypot(vx, vy) > 12) {
          touchState.moved = true;
        }
        applyBendFromVector(touchState.bendSocketIdx, vx, vy);
        touchState.lastX = t.clientX;
        touchState.lastY = t.clientY;
        return;
      }

      if (touchState.mode === 'pan' && e.touches.length === 1) {
        const t = e.touches[0];
        const dx = t.clientX - touchState.lastX;
        const dy = t.clientY - touchState.lastY;
        if (Math.hypot(t.clientX - touchState.startX, t.clientY - touchState.startY) > 9) {
          touchState.moved = true;
        }
        if (touchState.moved) {
          camera.x += dx;
          camera.y += dy;
          drawBoard();
        }
        touchState.lastX = t.clientX;
        touchState.lastY = t.clientY;
      }
    }, { passive: false });

    board.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (e.touches.length === 1 && touchState.mode === 'pinch') {
        // Smooth transition from 2 fingers to 1 without jump
        const rem = e.touches[0];
        touchState.mode = 'pan';
        touchState.lastX = rem.clientX;
        touchState.lastY = rem.clientY;
        touchState.moved = true;
        return;
      }

      if (e.touches.length === 0) {
        if (touchState.mode === 'bend') {
          const shouldConfirm = !touchState.moved && touchState.bendWasAlreadySelected;
          const targetIdx = touchState.bendSocketIdx;
          touchState.mode = 'none';
          touchState.bendSocketIdx = -1;
          touchState.bendWasAlreadySelected = false;
          if (shouldConfirm && targetIdx >= 0 && targetIdx === hoveredSocketIdx) {
            placeTileOnSocket(targetIdx);
            syncTouchPlaceBar();
          }
          return;
        }

        const wasTap = touchState.mode === 'pan' && !touchState.moved && e.changedTouches.length > 0;
        touchState.mode = 'none';
        if (!wasTap) return;

        const t = e.changedTouches[0];
        const rect = board.getBoundingClientRect();
        const sx = t.clientX - rect.left;
        const sy = t.clientY - rect.top;
        const hitIdx = findBestSocket(sx, sy);

        if (hitIdx >= 0) {
          if (hitIdx === hoveredSocketIdx) {
            placeTileOnSocket(hitIdx);
            syncTouchPlaceBar();
          } else {
            hoveredSocketIdx = hitIdx;
            rotateOffset = 0;
            if (typeof AudioFX !== 'undefined') AudioFX.clack(1);
            drawBoard();
            syncTouchPlaceBar();
          }
        } else {
          clearTouchPreview();
        }
      }
    }, { passive: false });

    board.addEventListener('touchcancel', () => {
      touchState.mode = 'none';
      touchState.bendSocketIdx = -1;
      touchState.bendWasAlreadySelected = false;
    });

    // Touch placement bar button handlers
    const btnBend = document.getElementById('btn-touch-bend');
    const btnPlace = document.getElementById('btn-touch-place');
    const btnCancel = document.getElementById('btn-touch-cancel');

    if (btnBend) {
      btnBend.addEventListener('click', () => {
        if (hoveredSocketIdx < 0) return;
        rotateOffset++;
        if (typeof AudioFX !== 'undefined') AudioFX.clack(1);
        drawBoard();
        syncTouchPlaceBar();
      });
    }
    if (btnPlace) {
      btnPlace.addEventListener('click', () => {
        if (hoveredSocketIdx < 0) return;
        placeTileOnSocket(hoveredSocketIdx);
        syncTouchPlaceBar();
      });
    }
    if (btnCancel) {
      btnCancel.addEventListener('click', () => {
        clearTouchPreview();
      });
    }
  }

  // === METRO WEB MAP TOUCH CONTROLLER ===
  function bindMapTouchInputs() {
    const mc = document.getElementById('map-canvas');
    if (!mc) return;

    const mt = {
      mode: 'none',
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
      pinchDist: 0,
      pinchWorldX: 0,
      pinchWorldY: 0,
      pinchStartZoom: 1
    };

    const findNodeTouch = (sx, sy) => {
      if (!state || !state.map) return null;
      const vis = computeNodeVisibility(state.map);
      let best = null;
      let bestD = Infinity;
      for (const n of state.map.nodes) {
        if (vis.get(n.id).state === 'hidden') continue;
        const p = mapWorldToScreen(n.x, n.y);
        const hitR = Math.max(38, (n.type === 'boss' ? 36 : 30) * mapCam.zoom);
        const d = Math.hypot(p.x - sx, p.y - sy);
        if (d <= hitR && d < bestD) {
          bestD = d;
          best = n;
        }
      }
      return best;
    };

    const findLoopTouch = (sx, sy) => {
      if (!state || !state.map) return null;
      const vis = computeNodeVisibility(state.map);
      for (const lp of state.map.loops) {
        if (!lp.nodeIds.some(id => vis.get(id).state !== 'hidden')) continue;
        const p = mapWorldToScreen(lp.cx, lp.cy);
        const hitR = Math.max(38, 34 * mapCam.zoom);
        if (Math.hypot(p.x - sx, p.y - sy) <= hitR) return lp;
      }
      return null;
    };

    const startPinch = (t1, t2) => {
      const rect = mc.getBoundingClientRect();
      const mx = (t1.clientX + t2.clientX) / 2 - rect.left;
      const my = (t1.clientY + t2.clientY) / 2 - rect.top;
      mt.mode = 'pinch';
      mt.moved = true;
      mt.pinchDist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
      mt.pinchStartZoom = mapCam.zoom;
      mt.pinchWorldX = (mx - mc.width / 2 - mapCam.x) / mapCam.zoom;
      mt.pinchWorldY = (my - mc.height / 2 - mapCam.y) / mapCam.zoom;
    };

    mc.addEventListener('touchstart', (e) => {
      markTouchActive();
      if (typeof AudioFX !== 'undefined' && AudioFX.unlock) AudioFX.unlock();
      e.preventDefault();
      dismissTouchTooltips();

      if (e.touches.length === 1) {
        const t = e.touches[0];
        mapCam.tween = null;
        mt.mode = 'pan';
        mt.startX = t.clientX;
        mt.startY = t.clientY;
        mt.lastX = t.clientX;
        mt.lastY = t.clientY;
        mt.moved = false;
      } else if (e.touches.length >= 2) {
        startPinch(e.touches[0], e.touches[1]);
      }
    }, { passive: false });

    mc.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (mt.mode === 'pinch' && e.touches.length >= 2) {
        const t1 = e.touches[0], t2 = e.touches[1];
        const rect = mc.getBoundingClientRect();
        const mx = (t1.clientX + t2.clientX) / 2 - rect.left;
        const my = (t1.clientY + t2.clientY) / 2 - rect.top;
        const dist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        const minZ = typeof getMapMinZoom === 'function' ? getMapMinZoom() : 0.45;
        const nextZoom = Math.max(minZ, Math.min(1.85, mt.pinchStartZoom * (dist / mt.pinchDist)));
        mapCam.tween = null;
        mapCam.zoom = nextZoom;
        mapCam.x = mx - mc.width / 2 - mt.pinchWorldX * nextZoom;
        mapCam.y = my - mc.height / 2 - mt.pinchWorldY * nextZoom;
        return;
      }
      if (mt.mode === 'pan' && e.touches.length === 1) {
        const t = e.touches[0];
        const dx = t.clientX - mt.lastX;
        const dy = t.clientY - mt.lastY;
        if (Math.hypot(t.clientX - mt.startX, t.clientY - mt.startY) > 9) {
          mt.moved = true;
        }
        if (mt.moved) {
          mapCam.x += dx;
          mapCam.y += dy;
        }
        mt.lastX = t.clientX;
        mt.lastY = t.clientY;
      }
    }, { passive: false });

    mc.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (e.touches.length === 1 && mt.mode === 'pinch') {
        const rem = e.touches[0];
        mt.mode = 'pan';
        mt.lastX = rem.clientX;
        mt.lastY = rem.clientY;
        mt.moved = true;
        return;
      }

      if (e.touches.length === 0) {
        const wasTap = mt.mode === 'pan' && !mt.moved && e.changedTouches.length > 0;
        mt.mode = 'none';
        if (!wasTap) return;

        const t = e.changedTouches[0];
        const rect = mc.getBoundingClientRect();
        const sx = t.clientX - rect.left;
        const sy = t.clientY - rect.top;
        const hit = findNodeTouch(sx, sy);

        if (hit) {
          if (selectedMapNodeId === hit.id) {
            window.launchMapNode(hit.id);
            return;
          }
          selectedMapLoopId = null;
          selectedMapNodeId = hit.id;
          updateNodeBriefing(true);
          return;
        }

        const hitLoop = findLoopTouch(sx, sy);
        if (hitLoop) {
          selectedMapNodeId = null;
          selectedMapLoopId = hitLoop.id;
          updateNodeBriefing(true);
          return;
        }

        if (selectedMapNodeId !== null || selectedMapLoopId !== null) {
          selectedMapNodeId = null;
          selectedMapLoopId = null;
          closeNodeBubble(false);
        }
      }
    }, { passive: false });

    mc.addEventListener('touchcancel', () => {
      mt.mode = 'none';
    });
  }

  // === TOUCH TOOLTIPS, COIN REORDER & SELL ===
  function positionTooltipSmart(tt, anchorEl, hasSellChip = false) {
    const r = anchorEl.getBoundingClientRect();
    const ttW = tt.offsetWidth || 256;
    const ttH = tt.offsetHeight || 160;
    const pad = 10;
    const left = Math.max(pad, Math.min(window.innerWidth - ttW - pad, r.left + r.width / 2 - ttW / 2));
    let top = r.bottom + (hasSellChip && !isTouchInput() ? 24 : 10);
    if (top + ttH > window.innerHeight - pad) {
      top = Math.max(pad, r.top - ttH - 10);
    }
    tt.style.left = `${Math.round(left)}px`;
    tt.style.top = `${Math.round(top)}px`;
  }

  function dismissTouchTooltips() {
    inspectedCoinKey = null;
    inspectedTileEl = null;
    const tt = document.getElementById('coin-tooltip');
    if (tt) tt.classList.remove('touch-pinned');
    if (typeof hideCoinTooltip === 'function') hideCoinTooltip();
  }

  function bindCoinSlotTouch(slot, coin, idx, inShop) {
    slot.addEventListener('click', (e) => {
      if (!isTouchInput()) return;
      if (state.pendingModifier) return; // Let existing modifier apply click work
      e.stopPropagation();

      const key = `${inShop ? 'shop' : 'hud'}:${coin.instanceId}`;
      const tt = document.getElementById('coin-tooltip');
      if (inspectedCoinKey === key && tt && tt.classList.contains('show')) {
        dismissTouchTooltips();
        return;
      }

      inspectedCoinKey = key;
      inspectedTileEl = null;
      showCoinTooltip(coin, slot, { touchInteractive: true, coinIdx: idx, inShop });
    });
  }

  function moveCoinSlot(fromIdx, delta) {
    const toIdx = fromIdx + delta;
    if (!state.coins || fromIdx < 0 || fromIdx >= state.coins.length) return;
    if (toIdx < 0 || toIdx >= state.coins.length) return;
    const [moved] = state.coins.splice(fromIdx, 1);
    state.coins.splice(toIdx, 0, moved);
    if (typeof AudioFX !== 'undefined') AudioFX.clack(3);
    renderCoins();
    // Re-anchor tooltip to the moved coin slot so the player can tap ◀ / ▶ repeatedly!
    const shopTray = document.getElementById('shop-coin-tray');
    const nextSlot = shopTray?.querySelector(`.coin-slot[data-coin-idx="${toIdx}"]`);
    if (nextSlot && state.coins[toIdx]) {
      inspectedCoinKey = `shop:${state.coins[toIdx].instanceId}`;
      showCoinTooltip(state.coins[toIdx], nextSlot, { touchInteractive: true, coinIdx: toIdx, inShop: true });
    } else {
      dismissTouchTooltips();
    }
  }

  function bindCollectionTileTouch(cell, tile) {
    cell.addEventListener('click', (e) => {
      if (!isTouchInput()) return;
      e.stopPropagation();
      const tt = document.getElementById('coin-tooltip');
      if (inspectedTileEl === cell && tt && tt.classList.contains('show')) {
        dismissTouchTooltips();
        return;
      }
      inspectedCoinKey = null;
      inspectedTileEl = cell;
      showTileTooltip(tile, cell);
    });
  }

  // Long-press helper for clickable draft tiles (Shop Kits / Grab Bags / Gambles)
  function bindDraftTileLongPress(wrap, tile) {
    let pressTimer = null;
    let longPressed = false;
    wrap.addEventListener('touchstart', () => {
      longPressed = false;
      pressTimer = setTimeout(() => {
        longPressed = true;
        showTileTooltip(tile, wrap);
      }, 360);
    }, { passive: true });
    const cancelPress = () => {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    };
    wrap.addEventListener('touchmove', cancelPress, { passive: true });
    wrap.addEventListener('touchend', (e) => {
      cancelPress();
      if (longPressed) {
        e.preventDefault();
        e.stopPropagation();
        setTimeout(dismissTouchTooltips, 2200);
      }
    });
    wrap.addEventListener('touchcancel', cancelPress);
  }

  function markTouchActive() {
    if (!usingTouch) {
      usingTouch = true;
      syncLayoutClasses();
    }
  }

  function init() {
    detectInitialTouch();
    syncLayoutClasses();

    // Wake Web Audio on first user gesture (required by iOS Safari & Android Chrome)
    const wakeAudio = () => {
      if (typeof AudioFX !== 'undefined' && AudioFX.unlock) AudioFX.unlock();
    };
    window.addEventListener('touchstart', () => {
      markTouchActive();
      wakeAudio();
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      wakeAudio();
      if (e.pointerType === 'touch') {
        markTouchActive();
      } else if (e.pointerType === 'mouse' && usingTouch && !(coarseMedia && coarseMedia.matches)) {
        usingTouch = false;
        syncLayoutClasses();
        syncTouchPlaceBar();
      }
    }, { passive: true });

    // Tap outside dismisses pinned touch tooltips
    document.addEventListener('click', (e) => {
      const tt = document.getElementById('coin-tooltip');
      if (!tt || !tt.classList.contains('show')) return;
      if (tt.contains(e.target)) return;
      if (e.target.closest && (e.target.closest('.coin-slot') || e.target.closest('.coll-tile-cell'))) return;
      dismissTouchTooltips();
    });

    // Fullscreen checkbox & change listeners
    const fsCheck = document.getElementById('opt-fullscreen');
    if (fsCheck) {
      fsCheck.addEventListener('change', (e) => {
        fullscreen.setEnabled(!!e.target.checked);
        if (typeof AudioFX !== 'undefined') AudioFX.clack(2);
      });
    }
    document.addEventListener('fullscreenchange', () => {
      fullscreen.syncUI();
      scheduleViewportRefresh();
    });
    document.addEventListener('webkitfullscreenchange', () => {
      fullscreen.syncUI();
      scheduleViewportRefresh();
    });
    fullscreen.syncUI();

    // Dynamic viewport & orientation sync
    window.addEventListener('resize', scheduleViewportRefresh);
    window.addEventListener('orientationchange', scheduleViewportRefresh);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleViewportRefresh);
    }

    bindBoardTouchInputs();
    bindMapTouchInputs();
  }

  return {
    init,
    isCompactLayout,
    isPhonePortrait,
    isPhoneLandscape,
    isTouchInput,
    getBoardCameraPreset,
    getMapInitialZoom,
    fullscreen,
    syncLayoutClasses,
    scrollContainerToTop,
    scrollOverlayToTop,
    syncTouchPlaceBar,
    clearTouchPreview,
    positionTooltipSmart,
    dismissTouchTooltips,
    bindCoinSlotTouch,
    moveCoinSlot,
    bindCollectionTileTouch,
    bindDraftTileLongPress
  };
})();

window.MobilePlatform = MobilePlatform;
