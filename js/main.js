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
  if (e.key === 'r' || e.key === 'R') { rotateOffset++; drawBoard(); }
  if (e.code === 'Space') { e.preventDefault(); centerCamera(); }
});

document.getElementById('btn-rotate').onclick = () => { rotateOffset++; drawBoard(); };
document.getElementById('btn-fire').onclick = fireWave;
document.getElementById('btn-center').onclick = centerCamera;
document.getElementById('btn-new').onclick = startNewRun;
document.getElementById('btn-speed').onclick = () => {
  state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
  document.getElementById('btn-speed').textContent = `${state.speed}x`;
};
document.getElementById('btn-log').onclick = () => {
  document.getElementById('log-drawer').classList.toggle('open');
};
document.getElementById('btn-discard').onclick = () => {
  state.discardMode = !state.discardMode;
  state.selectedDiscardUids = [];
  if (!state.discardMode) autoSelectPlayable();
  renderHand(); drawBoard();
};
document.getElementById('btn-confirm-discard').onclick = () => {
  const count = state.selectedDiscardUids.length;
  if (count === 0 || state.discardsLeft <= 0) return;
  for (const uid of state.selectedDiscardUids) {
    const idx = state.hand.findIndex(t => t.uid === uid);
    if (idx >= 0) state.discardPile.push(state.hand.splice(idx, 1)[0]);
  }
  state.discardsLeft--;
  drawToHand(getEffectiveHandSize());
  state.discardMode = false;
  state.selectedDiscardUids = [];
  addLog(`Discarded ${count} tile(s) (no reshuffle). Bag left: ${state.bag.length}`);
  autoSelectPlayable();
  renderAll();
};

function addLog(msg) {
  const el = document.getElementById('log');
  const d = document.createElement('div');
  d.textContent = msg;
  el.prepend(d);
}
function clearLog() { document.getElementById('log').innerHTML = ''; }

// === ASYNC BOOTSTRAP (LOAD game_data.json THEN LAUNCH) ===
(async function boot() {
  try {
    await loadGameData();
    bindMapInputs();
    resizeCanvas();
    startNewRun();
    animLoop();
  } catch (err) {
    console.error('Bootstrap failed:', err);
    alert('Failed to load game_data.json: ' + err.message);
  }
})();
