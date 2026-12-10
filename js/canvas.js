// === FRUTIGER METRO THEME, 3D COINS, HUD & 60FPS CANVAS RENDERER ===
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const NON_BOSS_THEMES = ['blue', 'green', 'purple', 'orange', 'teal', 'magenta', 'gold'];

const THEME_PALETTES = {
  blue: {
    bg1: '#00c8ff', bg2: '#0048b8', ray: 'rgba(255, 255, 255, 0.14)',
    ring1: '#00e5ff', ring2: '#ffffff', star: '#b8f4ff',
    shades: ['#7ae8ff', '#00b4ff', '#0057d9'] // 3 shades of Blue + Black & White
  },
  green: {
    bg1: '#7ae81a', bg2: '#0a6e2e', ray: 'rgba(255, 255, 255, 0.14)',
    ring1: '#b8ff1a', ring2: '#ffffff', star: '#e8ff99',
    shades: ['#dcff66', '#8ce600', '#2a8000'] // 3 shades of Green + Black & White
  },
  purple: {
    bg1: '#b84dff', bg2: '#471099', ray: 'rgba(255, 255, 255, 0.14)',
    ring1: '#d18cff', ring2: '#ffffff', star: '#f0d4ff',
    shades: ['#e2b6ff', '#a855f7', '#5b21b6'] // 3 shades of Purple + Black & White
  },
  orange: {
    bg1: '#ff9e1b', bg2: '#c83400', ray: 'rgba(255, 245, 210, 0.15)',
    ring1: '#ffb703', ring2: '#ffffff', star: '#ffe6a3',
    shades: ['#ffd08a', '#ff7a1a', '#b83c00'] // 3 shades of Orange + Black & White
  },
  teal: {
    bg1: '#00e5cc', bg2: '#005f75', ray: 'rgba(255, 255, 255, 0.14)',
    ring1: '#00f5d4', ring2: '#ffffff', star: '#b8fff3',
    shades: ['#7efce8', '#00d4b8', '#00756b'] // 3 shades of Teal + Black & White
  },
  magenta: {
    bg1: '#ff3ca6', bg2: '#880054', ray: 'rgba(255, 255, 255, 0.14)',
    ring1: '#ff66be', ring2: '#ffffff', star: '#ffc2e6',
    shades: ['#ff9ad2', '#ff2e93', '#a60059'] // 3 shades of Magenta + Black & White
  },
  gold: {
    bg1: '#ffd41f', bg2: '#b85400', ray: 'rgba(255, 255, 235, 0.16)',
    ring1: '#ffe24a', ring2: '#ffffff', star: '#fff6b8',
    shades: ['#fff08a', '#f5b800', '#996300'] // 3 shades of Gold + Black & White
  },
  boss: {
    bg1: '#ff1e56', bg2: '#7a0022', ray: 'rgba(255, 230, 128, 0.15)',
    ring1: '#ff4778', ring2: '#ffffff', star: '#ffd400',
    shades: ['#ff7aa8', '#ff1755', '#9e0030'] // 3 shades of Crimson Red + Black & White
  }
};

function pickRandomNodeTheme(prevTheme) {
  const choices = NON_BOSS_THEMES.filter(t => t !== prevTheme);
  return choices[Math.floor(Math.random() * choices.length)] || 'blue';
}

function getActiveThemeKey() {
  const inShop = document.body.classList.contains('in-shop');
  const inMap = document.body.classList.contains('in-map');
  if (inShop || inMap) return state.lastNonBossTheme || 'blue';
  return state.activeTheme || state.lastNonBossTheme || 'blue';
}

function syncTheme() {
  const overlayShown = document.getElementById('overlay')?.classList.contains('show');
  document.body.classList.toggle('in-shop', !!overlayShown);
  const key = getActiveThemeKey();
  if (document.body.dataset.theme !== key) document.body.dataset.theme = key;
}

let bannerTimer = null;
function showBanner(text, bg = '#b8ff1a', fg = '#080b12') {
  const el = document.getElementById('fx-banner');
  if (!el) return;
  el.textContent = text;
  el.style.background = bg;
  el.style.color = fg;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 1200);
}

function triggerShake(amount = 6) {
  if (typeof GameSettings !== 'undefined' && GameSettings.reduceMotion) return;
  animState.shake = Math.min(24, Math.max(animState.shake, amount));
}

function spawnVectorBurst(gx, gy, color = '#00d0ff', count = 10, big = false) {
  const palette = [color, '#ffffff', '#b8ff1a', '#ff2ea6'];
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = (big ? 3.2 : 1.9) + Math.random() * (big ? 4.8 : 2.8);
    animState.particles.push({
      gx, gy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: (big ? 10 : 6.5) + Math.random() * (big ? 8 : 5),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.28,
      kind: i % 3 === 0 ? 'ring' : (i % 2 === 0 ? 'star' : 'dot'),
      color: palette[i % palette.length],
      life: 30 + Math.floor(Math.random() * 18),
      maxLife: 48
    });
  }
}

function spawnTargetRipple(gx, gy, color = '#00d0ff', maxR = 115, rings = 2) {
  animState.ripples.push({ gx, gy, color, r: 8, maxR, rings, life: 28, maxLife: 28 });
}

// Pre-generate crisp Frutiger Metro cartoon vector lightning geometry (tapered ribbon + forked branches + impact splash)
function buildVectorLightning(sx, sy, tx, ty) {
  const dx = tx - sx, dy = ty - sy;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const ux = dx / dist, uy = dy / dist;
  const nx = -uy, ny = ux; // perpendicular normal

  const segs = Math.max(6, Math.min(9, Math.round(dist / 62)));
  const spine = [];
  let side = Math.random() < 0.5 ? 1 : -1;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let offset = 0;
    if (i > 0 && i < segs) {
      side = -side;
      const amp = Math.min(34, dist * 0.095) * (0.55 + Math.random() * 0.75);
      offset = side * amp;
    }
    const baseX = sx + dx * t + nx * offset;
    const baseY = sy + dy * t + ny * offset;
    // Tapered width profile: sharp needle at coin tip (t=1), chunky angular flare mid-bolt, sharp base
    const profile = (i === 0 || i === segs) ? 0.6 : (Math.sin(t * Math.PI) * 1.15 + 0.35);
    const halfW = (i === 0 || i === segs) ? 0.8 : (6.5 + Math.random() * 4.5) * profile;
    spine.push({ x: baseX, y: baseY, w: halfW, t });
  }

  // 2-3 sharp tapered forked sub-branches splitting from middle kinks
  const branches = [];
  const branchCount = 2 + (Math.random() < 0.55 ? 1 : 0);
  for (let b = 0; b < branchCount; b++) {
    const idx = Math.max(1, Math.min(segs - 2, Math.floor((b + 1) * segs / (branchCount + 1))));
    const origin = spine[idx];
    const bSide = (b % 2 === 0 ? 1 : -1) * (Math.random() < 0.7 ? 1 : -1);
    const bLen = Math.min(72, dist * (0.16 + Math.random() * 0.14));
    const fwd = 0.25 + Math.random() * 0.35;
    const midX = origin.x + (ux * fwd + nx * bSide * 0.85) * bLen * 0.52;
    const midY = origin.y + (uy * fwd + ny * bSide * 0.85) * bLen * 0.52;
    const tipX = midX + (ux * (fwd + 0.2) + nx * bSide * 0.55) * bLen * 0.62 + nx * (-bSide * 10);
    const tipY = midY + (uy * (fwd + 0.2) + ny * bSide * 0.55) * bLen * 0.62 + ny * (-bSide * 10);
    branches.push([
      { x: origin.x, y: origin.y, w: origin.w * 0.52 },
      { x: midX, y: midY, w: origin.w * 0.26 },
      { x: tipX, y: tipY, w: 0.4 }
    ]);
  }

  // Spiky comic impact splash at the tile origin (sx, sy)
  const splash = [];
  const spikeCount = 7;
  for (let s = 0; s < spikeCount; s++) {
    const ang = (Math.PI * 2 * s) / spikeCount + (Math.random() - 0.5) * 0.35;
    const len = 18 + Math.random() * 22;
    const spread = 0.22 + Math.random() * 0.14;
    splash.push({ ang, len, spread });
  }
  return { spine, branches, splash };
}

function traceTaperedBoltPolygon(pts, widthScale = 1) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next.x - prev.x, ty = next.y - prev.y;
    const len = Math.max(0.001, Math.hypot(tx, ty));
    const nx = -ty / len, ny = tx / len;
    const hw = pts[i].w * widthScale;
    left.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
    right.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
  }
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
}

function drawVectorLightning(bm, prog) {
  const bolt = bm.bolt;
  if (!bolt) return;
  // Snappy cartoon flash: full thickness at impact, crisply thins & fades out
  const widthScale = Math.max(0.25, 1.12 - prog * 0.72);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 6;

  // 1. Spiky vector impact splash at the tile base
  ctx.save();
  ctx.translate(bm.sx, bm.sy);
  const splashScale = (0.75 + Math.min(1, prog * 3.5) * 0.45) * (1 - prog * 0.25);
  ctx.scale(splashScale, splashScale);
  ctx.beginPath();
  for (let i = 0; i < bolt.splash.length; i++) {
    const sp = bolt.splash[i];
    const rIn = 5;
    const a1 = sp.ang - sp.spread;
    const a2 = sp.ang + sp.spread;
    if (i === 0) ctx.moveTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    else ctx.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    ctx.lineTo(Math.cos(sp.ang) * sp.len, Math.sin(sp.ang) * sp.len);
    ctx.lineTo(Math.cos(a2) * rIn, Math.sin(a2) * rIn);
  }
  ctx.closePath();
  ctx.fillStyle = bm.color;
  ctx.strokeStyle = '#080b12';
  ctx.lineWidth = 2.5;
  ctx.fill();
  ctx.stroke();

  // Inner white hot splash core
  ctx.beginPath();
  for (let i = 0; i < bolt.splash.length; i++) {
    const sp = bolt.splash[i];
    const rIn = 2.5;
    const a1 = sp.ang - sp.spread * 0.7;
    const a2 = sp.ang + sp.spread * 0.7;
    if (i === 0) ctx.moveTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    else ctx.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    ctx.lineTo(Math.cos(sp.ang) * sp.len * 0.52, Math.sin(sp.ang) * sp.len * 0.52);
    ctx.lineTo(Math.cos(a2) * rIn, Math.sin(a2) * rIn);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // 2. Forked sharp sub-branches
  for (const br of bolt.branches) {
    traceTaperedBoltPolygon(br, widthScale);
    ctx.fillStyle = bm.color;
    ctx.strokeStyle = '#080b12';
    ctx.lineWidth = 2.2;
    ctx.fill();
    ctx.stroke();
  }

  // 3. Main tapered cartoon lightning polygon (bold black ink outline + vivid fill)
  traceTaperedBoltPolygon(bolt.spine, widthScale);
  ctx.fillStyle = bm.color;
  ctx.strokeStyle = '#080b12';
  ctx.lineWidth = 3.2;
  ctx.fill();
  ctx.stroke();

  // 4. Crisp white inner core bolt
  traceTaperedBoltPolygon(bolt.spine, widthScale * 0.44);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// Launch curved Frutiger energy comet or cartoon vector lightning from a board tile to any DOM HUD element!
function spawnBeamToElement(node, elOrSelector, color = '#00d0ff', kind = 'comet') {
  const el = typeof elOrSelector === 'string' ? document.querySelector(elOrSelector) : elOrSelector;
  if (!el || !node) return;
  const rect = el.getBoundingClientRect();
  const cRect = canvas.getBoundingClientRect();
  const tx = rect.left + rect.width / 2 - cRect.left;
  const ty = rect.top + rect.height / 2 - cRect.top;
  const cx = (node.cells[0].x + node.cells[1].x) / 2;
  const cy = (node.cells[0].y + node.cells[1].y) / 2;
  const sp = worldToScreen(cx, cy);
  const life = kind === 'lightning' ? 26 : 22;
  animState.beams.push({
    sx: sp.x, sy: sp.y, tx, ty,
    ctrlX: (sp.x + tx) / 2 + (Math.random() - 0.5) * 140,
    ctrlY: Math.min(sp.y, ty) - 60 - Math.random() * 60,
    color, kind, life, maxLife: life,
    bolt: kind === 'lightning' ? buildVectorLightning(sp.x, sp.y, tx, ty) : null
  });
}

// Signature per-effect geometric stamps so experienced players can read every mechanic visually!
function spawnEffectStamp(kind, gx, gy, extra = {}) {
  animState.stamps.push({
    kind, gx, gy,
    tx: extra.tx ?? gx, ty: extra.ty ?? gy,
    color: extra.color || '#ffd400',
    life: extra.life || 34, maxLife: extra.life || 34
  });
}

function spawnVictoryConfetti() {
  const colors = ['#00d0ff', '#b8ff1a', '#ff2ea6', '#ffd400', '#ffffff'];
  for (let i = 0; i < 48; i++) {
    const gx = (Math.random() - 0.5) * 26;
    const gy = (Math.random() - 0.5) * 14;
    spawnVectorBurst(gx, gy, colors[i % colors.length], 2, true);
  }
}

// === DYNAMIC FRUTIGER METRO SCORING COLLAGE ENGINE ===
// Places completely opaque overlapping circles & stars at a fixed random offset
// around each spawning tile (never wandering), sized by how high the hit scored,
// colored strictly in the level's 3 shades + Black & White!
function computeRelativeCollageRadius(rawScore, minScore, maxScore, jitter = 1) {
  const s = Math.max(1, rawScore || 1);
  const hi = Math.max(s, maxScore || s);
  const lo = Math.min(s, Number.isFinite(minScore) ? minScore : s);
  let norm;
  if (hi <= lo * 1.05) {
    // Only one score tier seen so far this turn: map moderately so first hit isn't always max huge
    norm = Math.min(0.62, Math.log10(s + 1) / 3.2);
  } else {
    // Log-compressed relative position inside this turn's [lo .. hi] score span
    const logS = Math.log1p(s);
    const logLo = Math.log1p(lo);
    const logHi = Math.log1p(hi);
    norm = Math.max(0, Math.min(1, (logS - logLo) / Math.max(0.001, logHi - logLo)));
  }
  // Wide, expressive spread: small accents (24px) up to hero shapes (198px)
  const baseR = 24 + Math.pow(norm, 1.15) * 174;
  return baseR * jitter;
}

function spawnCollageShape(kind, node, opts = {}) {
  if (!node || !node.cells) return;
  const pal = THEME_PALETTES[getActiveThemeKey()];
  const [light, main, deep] = pal.shades;

  const baseGx = (node.cells[0].x + node.cells[1].x) / 2;
  const baseGy = (node.cells[0].y + node.cells[1].y) / 2;

  // Choose shape from the Frutiger Metro collage pool (bullseye, nested_star, hex_ring, zigzag_arrow)
  let shapeKind;
  if (kind === 'hex_ring' || kind === 'zigzag_arrow' || opts.exactKind) {
    shapeKind = kind;
  } else if (kind === 'nested_star') {
    const r = Math.random();
    shapeKind = r < 0.54 ? 'nested_star' : (r < 0.77 ? 'hex_ring' : 'zigzag_arrow');
  } else {
    const r = Math.random();
    shapeKind = r < 0.42 ? 'bullseye' : (r < 0.72 ? 'hex_ring' : 'zigzag_arrow');
  }

  // Wider random offset around the triggering tile (starts centered on tile, glides out while growing!)
  let ang = Math.random() * Math.PI * 2;
  if (shapeKind === 'zigzag_arrow') {
    const baseDist = Math.hypot(baseGx, baseGy);
    if (baseDist > 1.0) {
      ang = Math.atan2(baseGy, baseGx) + (Math.random() - 0.5) * Math.PI * 0.85;
    }
  }
  const dist = (opts.offsetMin ?? 4.2) + Math.random() * (opts.offsetSpan ?? 8.2);
  const gx = baseGx + Math.cos(ang) * dist;
  const gy = baseGy + Math.sin(ang) * dist;

  // Balanced permutation of the 3 level shades + white & black
  animState.collageSeq = (animState.collageSeq || 0) + 1;
  const variant = animState.collageSeq % 3;
  const c1 = opts.c1 || (variant === 0 ? main : variant === 1 ? light : deep);
  const c2 = opts.c2 || (variant === 0 ? '#ffffff' : variant === 1 ? main : light);
  const c3 = opts.c3 || (variant === 0 ? deep : variant === 1 ? '#ffffff' : main);

  const rawScore = typeof opts.score === 'number' ? Math.max(1, opts.score) : (opts.size ?? 45);
  const jitter = 0.88 + Math.random() * 0.24;

  // Track this turn's score range so sizes always stay relative to this turn's scoring
  animState.turnCollageMinScore = Math.min(animState.turnCollageMinScore ?? Infinity, rawScore);
  animState.turnCollageMaxScore = Math.max(animState.turnCollageMaxScore ?? 0, rawScore);

  const targetR = computeRelativeCollageRadius(
    rawScore,
    animState.turnCollageMinScore,
    animState.turnCollageMaxScore,
    jitter
  );

  // Re-normalize existing active (this turn's) shapes smoothly against the updated turn score range
  for (const prev of animState.collage) {
    if (!prev.silhouetted && typeof prev.rawScore === 'number') {
      prev.targetR = computeRelativeCollageRadius(
        prev.rawScore,
        animState.turnCollageMinScore,
        animState.turnCollageMaxScore,
        prev.jitter || 1
      );
    }
  }

  animState.collage.push({
    kind: shapeKind,
    startGx: baseGx,
    startGy: baseGy,
    gx, gy,
    rawScore,
    jitter,
    r: 2,
    curTargetR: targetR,
    targetR,
    rot: shapeKind === 'zigzag_arrow'
      ? (Math.hypot(gx, gy) > 0.5 ? Math.atan2(gy, gx) : ang)
      : (opts.rot ?? (Math.random() * Math.PI * 2)),
    vrot: shapeKind === 'nested_star'
      ? ((Math.random() < 0.5 ? 1 : -1) * (0.0045 + Math.random() * 0.0045))
      : shapeKind === 'hex_ring'
        ? ((Math.random() < 0.5 ? 1 : -1) * (0.0022 + Math.random() * 0.0028))
        : 0,
    flipY: Math.random() < 0.5 ? 1 : -1,
    c1, c2, c3,
    silhouetted: false,
    depth: 0.68 + Math.random() * 0.14,
    age: 0,
    phase: Math.random() * Math.PI * 2
  });

  const MAX_COLLAGE = 56;
  const MAX_ACTIVE_COLLAGE = 28;
  if (animState.collage.length > MAX_COLLAGE) {
    animState.collage.shift();
    // Compensate for removed old shapes by turning the oldest active shape black
    // once enough new colored shapes are on screen, preserving the black silhouette backdrop
    let activeCount = 0;
    let oldestActive = null;
    for (const s of animState.collage) {
      if (!s.silhouetted) {
        if (!oldestActive) oldestActive = s;
        activeCount++;
      }
    }
    if (oldestActive && activeCount > MAX_ACTIVE_COLLAGE) {
      oldestActive.silhouetted = true;
    }
  }
}

// === CANVAS DRAWING (Model A: 2x Grid) ===
const UNIT = 28;
function resizeCanvas() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  drawBoard();
}
window.addEventListener('resize', resizeCanvas);

function centerCamera() {
  if (typeof MobilePlatform !== 'undefined' && MobilePlatform.getBoardCameraPreset) {
    const preset = MobilePlatform.getBoardCameraPreset();
    camera.x = preset.cx;
    camera.y = preset.cy;
    camera.zoom = preset.zoom;
  } else {
    camera.x = canvas.width / 2;
    camera.y = canvas.height / 2;
    camera.zoom = 1;
  }
  drawBoard();
}

function worldToScreen(gx, gy) {
  return { x: camera.x + gx * UNIT * camera.zoom, y: camera.y + gy * UNIT * camera.zoom };
}

// === FRUTIGER METRO VECTOR PRIMITIVES ===
function drawVectorStar(cx, cy, outerR, innerR, points, rot, fill, stroke, lineW = 2.5) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineW; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.restore();
}

function drawHexRingBand(outerR, innerR, fill) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const x = Math.cos(a) * outerR, y = Math.sin(a) * outerR;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (innerR > 0.5) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const x = Math.cos(a) * innerR, y = Math.sin(a) * innerR;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.fillStyle = fill;
  ctx.fill('evenodd');
}

function drawZigzagArrow(r, flipY, c1, c2, silhouetted) {
  ctx.save();
  if (flipY < 0) ctx.scale(1, -1);
  const pts = [
    [-0.96,  0.06],
    [-0.62, -0.26],
    [-0.26,  0.26],
    [ 0.10, -0.22],
    [ 0.54,  0.00]
  ];
  const strokeShaft = (w, col) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * r, pts[0][1] * r);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * r, pts[i][1] * r);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.5, w);
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 6;
    ctx.lineCap = 'butt';
    ctx.stroke();
  };
  const fillHead = (tipX, wingX, wingY, notchX, col) => {
    ctx.beginPath();
    ctx.moveTo(tipX * r, 0);
    ctx.lineTo(wingX * r, -wingY * r);
    ctx.lineTo(notchX * r, 0);
    ctx.lineTo(wingX * r,  wingY * r);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };

  strokeShaft(r * 0.34, '#06080d');
  fillHead(1.06, 0.30, 0.46, 0.44, '#06080d');
  if (!silhouetted) {
    strokeShaft(r * 0.20, c1);
    fillHead(0.91, 0.39, 0.33, 0.50, c1);
    strokeShaft(r * 0.075, c2);
    fillHead(0.76, 0.48, 0.18, 0.55, c2);
  }
  ctx.restore();
}

function drawBullseyeCluster(cx, cy, r, c1, c2, c3, alpha = 0.22) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const bands = [
    { rad: r, col: '#06080d' },
    { rad: r * 0.84, col: c1 },
    { rad: r * 0.64, col: '#06080d' },
    { rad: r * 0.50, col: c2 },
    { rad: r * 0.30, col: c3 }
  ];
  for (const b of bands) {
    ctx.beginPath();
    ctx.arc(cx, cy, b.rad, 0, Math.PI * 2);
    ctx.fillStyle = b.col;
    ctx.fill();
  }
  ctx.restore();
}

function drawCollageLayer() {
  if (!animState.collage || animState.collage.length === 0) return;
  const reduceMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  const scoring = animState.running;
  // Energetic during scoring waves; almost at a standstill while laying tiles (and completely still when Disable Motion is on)!
  const rotMult = reduceMotion ? 0 : (scoring ? (1 + animState.comboHeat * 0.45) : 0.008);
  const beatScale = (scoring && !reduceMotion) ? (1 + animState.beatPulse * 0.13) : 1.0;
  const breathAmp = reduceMotion ? 0 : (scoring ? 0.030 : 0.0008);
  const breathFreq = scoring ? 0.035 : 0.005;

  const cx0 = canvas.width / 2;
  const cy0 = canvas.height / 2;
  const panX = camera.x - cx0;
  const panY = camera.y - cy0;

  for (const s of animState.collage) {
    s.age++;
    // Smoothly track turn-relative targetR so earlier shapes settle gently if a huge hit lands later in the turn
    if (typeof s.curTargetR !== 'number') s.curTargetR = s.targetR;
    s.curTargetR += (s.targetR - s.curTargetR) * 0.14;

    // Launch from tiny size centered on the triggering tile -> glide to offset position while growing!
    const launchDur = 26;
    const tRaw = Math.min(1, s.age / launchDur);
    const easeOut = 1 - Math.pow(1 - tRaw, 3);
    const bloom = tRaw < 0.72
      ? 0.06 + (tRaw / 0.72) * 1.06
      : (tRaw < 1 ? 1.12 - ((tRaw - 0.72) / 0.28) * 0.12 : 1.0);

    // Old silhouetted shapes stay calmer & sit deeper in parallax so new shapes pop on top
    const activeBeat = s.silhouetted ? (1 + (beatScale - 1) * 0.35) : beatScale;
    s.r = s.curTargetR * camera.zoom * bloom * activeBeat * (1 + Math.sin(animState.time * breathFreq + s.phase) * breathAmp);
    s.rot += s.vrot * (s.silhouetted ? rotMult * 0.2 : rotMult);

    const curGx = (s.startGx ?? s.gx) + (s.gx - (s.startGx ?? s.gx)) * easeOut;
    const curGy = (s.startGy ?? s.gy) + (s.gy - (s.startGy ?? s.gy)) * easeOut;
    const depth = s.silhouetted ? (s.depth || 0.74) * 0.66 : (s.depth || 0.74);
    const sx = cx0 + panX * depth + curGx * UNIT * camera.zoom;
    const sy = cy0 + panY * depth + curGy * UNIT * camera.zoom;
    ctx.save();
    ctx.globalAlpha = 1.0;
    ctx.translate(sx, sy);
    ctx.rotate(s.rot);

    if (s.silhouetted) {
      // Previous wave's shapes turn solid jet-black silhouettes as a bold Frutiger background layer!
      if (s.kind === 'bullseye') {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, s.r), 0, Math.PI * 2);
        ctx.fillStyle = '#06080d';
        ctx.fill();
      } else if (s.kind === 'hex_ring') {
        const hr = Math.max(2, s.r);
        drawHexRingBand(hr, hr * 0.40, '#06080d');
      } else if (s.kind === 'zigzag_arrow') {
        drawZigzagArrow(Math.max(2, s.r), s.flipY || 1, '#06080d', '#06080d', true);
      } else {
        drawVectorStar(0, 0, s.r, s.r * 0.44, 5, 0, '#06080d', null, 0);
      }
    } else if (s.kind === 'bullseye') {
      // Completely opaque concentric Frutiger Metro circles (3 level shades + Black & White)
      const bands = [
        { rad: s.r,        col: '#06080d' },
        { rad: s.r * 0.86, col: s.c1 },
        { rad: s.r * 0.70, col: '#06080d' },
        { rad: s.r * 0.58, col: s.c2 },
        { rad: s.r * 0.42, col: '#06080d' },
        { rad: s.r * 0.30, col: s.c3 },
        { rad: s.r * 0.15, col: '#ffffff' }
      ];
      for (const b of bands) {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, b.rad), 0, Math.PI * 2);
        ctx.fillStyle = b.col;
        ctx.fill();
      }
    } else if (s.kind === 'hex_ring') {
      // Hollow concentric Frutiger Metro hexagon rings (3 level shades + Black & White)
      const hr = Math.max(2, s.r);
      drawHexRingBand(hr,        hr * 0.40, '#06080d');
      drawHexRingBand(hr * 0.90, hr * 0.46, s.c1);
      drawHexRingBand(hr * 0.73, hr * 0.46, '#06080d');
      drawHexRingBand(hr * 0.68, hr * 0.51, s.c2);
      drawHexRingBand(hr * 0.51, hr * 0.46, '#ffffff');
    } else if (s.kind === 'zigzag_arrow') {
      // Outward-pointing layered zig-zag arrow
      drawZigzagArrow(Math.max(2, s.r), s.flipY || 1, s.c1, s.c2, false);
    } else if (s.kind === 'nested_star') {
      // Completely opaque nested multi-stroke 5-point Frutiger stars (3 level shades + Black & White)
      drawVectorStar(0, 0, s.r,        s.r * 0.44, 5, 0, '#06080d', s.c1, 6);
      drawVectorStar(0, 0, s.r * 0.74, s.r * 0.33, 5, 0, s.c2, '#06080d', 3.5);
      drawVectorStar(0, 0, s.r * 0.46, s.r * 0.20, 5, 0, s.c3, '#06080d', 2.5);
      drawVectorStar(0, 0, s.r * 0.22, s.r * 0.10, 5, 0, '#ffffff', null, 0);
    }
    ctx.restore();
  }
}

function drawFrutigerBackdrop() {
  const pal = THEME_PALETTES[getActiveThemeKey()];
  const w = canvas.width, h = canvas.height;

  // Deep ink-tinted radial backdrop so dominoes remain 100% crisp
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  bg.addColorStop(0, pal.bg1);
  bg.addColorStop(1, pal.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Rotating Frutiger Metro Sunburst Rays (accelerates with comboHeat!)
  const rayCx = w * 0.5, rayCy = h * 0.5;
  const rayR = Math.hypot(w, h) * 0.78;
  const numRays = 16;
  ctx.save();
  ctx.translate(rayCx, rayCy);
  ctx.rotate(animState.sunAngle);
  ctx.fillStyle = pal.ray;
  for (let i = 0; i < numRays; i++) {
    const a1 = (i * 2 * Math.PI) / numRays;
    const a2 = a1 + Math.PI / numRays;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rayR, a1, a2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Playful Dynamic Halftone Motifs (graduated circles, squares, perspective plane, spiral ring & wave ribbon)
  const reduceMotionBg = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  if (typeof drawCanvasHalftones === 'function') {
    drawCanvasHalftones(ctx, w, h, pal, animState.time * 0.016, reduceMotionBg, 'arena');
  }

  // Dynamic Living Frutiger Metro Collage Built by Scored Tiles & Coins!
  drawCollageLayer();

  // Corner Frutiger Metro Bullseye + Outlined Star Clusters (beat-reactive, non-obstructive)
  const beat = 1 + animState.beatPulse * 0.12;
  drawBullseyeCluster(34, h - 28, 84 * beat, pal.ring1, '#ffffff', pal.star, 0.22);
  drawBullseyeCluster(114, h - 10, 42 * beat, pal.star, '#ffffff', pal.ring1, 0.20);
  drawBullseyeCluster(w - 30, 32, 76 * beat, pal.ring1, pal.ring2, pal.star, 0.20);
  drawBullseyeCluster(w - 108, 16, 36 * beat, pal.star, '#ffffff', pal.ring1, 0.18);

  // Spinning outlined 5-point stars in corners (static when Disable Motion is enabled)
  const reduceMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  const starRot = reduceMotion ? 0.35 : animState.time * 0.012;
  const starRotR = reduceMotion ? -0.45 : -animState.time * 0.015;
  ctx.save();
  ctx.globalAlpha = 0.26 + animState.beatPulse * 0.18;
  drawVectorStar(84, h - 104, 24 * beat, 10 * beat, 5, starRot, '#090c12', pal.ring1, 3);
  drawVectorStar(84, h - 104, 13 * beat, 5.5 * beat, 5, starRot, pal.star, '#090c12', 1.5);
  drawVectorStar(w - 92, 92, 20 * beat, 8.5 * beat, 5, starRotR, '#090c12', pal.star, 3);
  ctx.restore();

  // Escalating Frutiger Metro Edge Speedlines when Wave Heat >= 2!
  if (animState.running && animState.comboHeat >= 2) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    const lineCount = animState.comboHeat >= 3 ? 32 : 18;
    const innerR = Math.min(w, h) * (animState.comboHeat >= 3 ? 0.34 : 0.42);
    const outerR = Math.hypot(w, h) * 0.65;
    for (let i = 0; i < lineCount; i++) {
      const a = (i * 2 * Math.PI) / lineCount + Math.sin(animState.time * 0.15 + i) * 0.04;
      const pulseLen = innerR + Math.sin(animState.time * 0.3 + i * 2) * 35;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * pulseLen, Math.sin(a) * pulseLen);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.strokeStyle = i % 3 === 0 ? pal.ring1 : (i % 3 === 1 ? pal.star : '#ff2ea6');
      ctx.globalAlpha = animState.comboHeat >= 3 ? 0.32 : 0.18;
      ctx.lineWidth = i % 2 === 0 ? 4 : 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Closed Loop full-canvas sunburst flash
  if (animState.loopFlash > 0) {
    const f = animState.loopFlash / 42;
    ctx.save();
    ctx.fillStyle = `rgba(255, 46, 166, ${f * 0.28})`;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-animState.sunAngle * 3.5);
    ctx.fillStyle = `rgba(198, 255, 0, ${f * 0.25})`;
    for (let i = 0; i < 14; i++) {
      const a1 = (i * 2 * Math.PI) / 14;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rayR, a1, a1 + Math.PI / 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawDominoOnCanvas(c1, c2, enhancement = 'none', alpha = 1, glowColor = null, scalePop = 1, tiltRad = 0, pipType = 'none', centerBar = 'none', barMeta = null) {
  const p1 = worldToScreen(c1.x, c1.y);
  const p2 = worldToScreen(c2.x, c2.y);
  const halfPx = 2 * UNIT * camera.zoom;
  const minX = Math.min(p1.x, p2.x) - halfPx * 0.46;
  const minY = Math.min(p1.y, p2.y) - halfPx * 0.46;
  const w = (c1.x === c2.x ? 1 : 2) * halfPx - halfPx * 0.08;
  const h = (c1.y === c2.y ? 1 : 2) * halfPx - halfPx * 0.08;
  const midX = minX + w / 2, midY = minY + h / 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (scalePop !== 1 || tiltRad !== 0) {
    ctx.translate(midX, midY);
    ctx.rotate(tiltRad);
    ctx.scale(scalePop, scalePop);
    ctx.translate(-midX, -midY);
  }

  // Hard Frutiger graphic offset shadow
  const tileRadius = (enhancement === 'rubber' ? 12 : 9) * camera.zoom;
  if (alpha > 0.8) {
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.beginPath();
    ctx.roundRect(minX + 4 * camera.zoom, minY + 5 * camera.zoom, w, h, tileRadius);
    ctx.fill();
  }

  if (glowColor) { ctx.shadowColor = glowColor; ctx.shadowBlur = 22; }
  ctx.fillStyle = enhancement === 'obsidian' ? '#232936'
                : enhancement === 'gold_inlaid' ? '#fff4c2'
                : enhancement === 'crystal' ? '#dcfaff'
                : enhancement === 'rubber' ? '#ffb3c8'
                : enhancement === 'wild_pip' ? '#f5e6ff'
                : enhancement === 'charged' ? '#fff0cf'
                : enhancement === 'phantom' ? 'rgba(232, 220, 255, 0.78)'
                : '#fbf8f0';
  ctx.strokeStyle = glowColor ? glowColor
                  : enhancement === 'gold_inlaid' ? '#ffd400'
                  : enhancement === 'crystal' ? '#00e5ff'
                  : enhancement === 'rubber' ? '#ff2e74'
                  : enhancement === 'wild_pip' ? '#c77dff'
                  : enhancement === 'charged' ? '#ff9f1c'
                  : enhancement === 'phantom' ? '#c078ff' : '#090c12';
  ctx.lineWidth = glowColor ? 3.8 : enhancement === 'rubber' ? 3.2 : 2.6;
  ctx.beginPath();
  ctx.roundRect(minX, minY, w, h, tileRadius);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (enhancement === 'rubber') {
    // Matte rubber inner bumper groove
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 46, 116, 0.34)';
    ctx.lineWidth = Math.max(1.2, 1.8 * camera.zoom);
    ctx.beginPath();
    ctx.roundRect(minX + 4 * camera.zoom, minY + 4 * camera.zoom, w - 8 * camera.zoom, h - 8 * camera.zoom, Math.max(4, tileRadius - 3 * camera.zoom));
    ctx.stroke();
    ctx.restore();
  }

  // Glossy Frutiger top highlight band (softer satin sheen on matte rubber)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(minX + 2, minY + 2, w - 4, h * 0.36, Math.max(4, tileRadius - 2 * camera.zoom));
  ctx.fillStyle = enhancement === 'obsidian' ? 'rgba(255,255,255,0.08)'
                : enhancement === 'rubber' ? 'rgba(255,255,255,0.24)'
                : 'rgba(255,255,255,0.42)';
  ctx.fill();
  ctx.restore();

  // Center divider line / custom Center Bar
  if (centerBar && centerBar !== 'none') {
    const isVertTile = c1.x === c2.x;
    const divCx = (p1.x + p2.x) / 2;
    const divCy = (p1.y + p2.y) / 2;
    const barLen = (isVertTile ? w : h) - 10 * camera.zoom;
    const barThick = Math.max(5, 7 * camera.zoom);
    ctx.save();
    ctx.translate(divCx, divCy);
    if (!isVertTile) ctx.rotate(Math.PI / 2);
    const x0 = -barLen / 2;
    const y0 = -barThick / 2;

    if (centerBar === 'gold_bar') {
      ctx.fillStyle = '#f5b800';
      ctx.strokeStyle = '#7c4a03';
      ctx.lineWidth = Math.max(1, 1.3 * camera.zoom);
      ctx.beginPath();
      ctx.roundRect(x0, y0, barLen, barThick, barThick * 0.35);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd400';
      ctx.beginPath();
      ctx.arc(0, 0, barThick * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5c3200';
      ctx.font = `900 ${Math.max(7, Math.round(barThick * 1.05))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 0.5);
    } else if (centerBar === 'crowbar') {
      const lw = Math.max(1, 1.15 * camera.zoom);
      ctx.lineWidth = lw;
      ctx.strokeStyle = '#0f172a';
      // Red forged shaft + curved J-hook gooseneck on left
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(x0 + barLen * 0.22, y0 - barThick * 0.35);
      ctx.quadraticCurveTo(x0, y0 - barThick * 0.35, x0, y0 + barThick * 0.5);
      ctx.quadraticCurveTo(x0, y0 + barThick * 1.1, x0 + barLen * 0.16, y0 + barThick * 1.05);
      ctx.lineTo(x0 + barLen * 0.78, y0 + barThick * 0.9);
      ctx.lineTo(x0 + barLen * 0.78, y0 + barThick * 0.35);
      ctx.lineTo(x0 + barLen * 0.17, y0 + barThick * 0.5);
      ctx.quadraticCurveTo(x0 + barLen * 0.08, y0 + barThick * 0.45, x0 + barLen * 0.08, y0 + barThick * 0.2);
      ctx.quadraticCurveTo(x0 + barLen * 0.1, y0 + barThick * 0.02, x0 + barLen * 0.2, y0 + barThick * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bare steel angled chisel tip on right
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(x0 + barLen * 0.77, y0 + barThick * 0.35);
      ctx.lineTo(x0 + barLen, y0 + barThick * 0.1);
      ctx.lineTo(x0 + barLen, y0 + barThick * 0.5);
      ctx.lineTo(x0 + barLen * 0.77, y0 + barThick * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (centerBar === 'progress_bar') {
      const ch = typeof barMeta?.barCharge === 'number' ? barMeta.barCharge : 0;
      const full = ch >= 3;
      ctx.fillStyle = '#0b1220';
      ctx.strokeStyle = full ? '#fde047' : '#38bdf8';
      ctx.lineWidth = Math.max(1, 1.2 * camera.zoom);
      ctx.beginPath();
      ctx.roundRect(x0, y0, barLen, barThick, barThick * 0.3);
      ctx.fill();
      ctx.stroke();
      const gap = 2 * camera.zoom;
      const segW = (barLen - gap * 4) / 3;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < ch ? (full ? '#fde047' : '#22e58b') : '#1e293b';
        ctx.fillRect(x0 + gap + i * (segW + gap), y0 + barThick * 0.2, segW, barThick * 0.6);
      }
    } else if (centerBar === 'chocolate_bar') {
      const left = Math.max(0, Math.min(5, typeof barMeta?.barSegments === 'number' ? barMeta.barSegments : 5));
      const segW = barLen / 5;
      const solidW = left * segW;
      if (left < 5) {
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x0 + solidW, y0 + barThick * 0.1, (5 - left) * segW, barThick * 0.8);
      }
      if (left > 0) {
        ctx.fillStyle = '#522612';
        ctx.strokeStyle = '#261006';
        ctx.lineWidth = Math.max(0.9, 1.1 * camera.zoom);
        ctx.beginPath();
        ctx.roundRect(x0, y0, solidW, barThick, Math.max(1.5, barThick * 0.2));
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < left; i++) {
          const sx = x0 + i * segW;
          if (i > 0) {
            ctx.beginPath();
            ctx.moveTo(sx, y0);
            ctx.lineTo(sx, y0 + barThick);
            ctx.stroke();
          }
          ctx.fillStyle = '#7c3f20';
          ctx.fillRect(sx + segW * 0.16, y0 + barThick * 0.2, segW * 0.68, barThick * 0.6);
        }
      }
    } else if (centerBar === 'rebar') {
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1, 1.2 * camera.zoom);
      ctx.beginPath();
      ctx.roundRect(x0, y0 + barThick * 0.12, barLen, barThick * 0.76, barThick * 0.25);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, 1.3 * camera.zoom);
      const step = Math.max(4, barLen / 8);
      for (let rx = x0 + step * 0.5; rx < x0 + barLen - step * 0.4; rx += step) {
        ctx.beginPath();
        ctx.moveTo(rx - barThick * 0.25, y0);
        ctx.lineTo(rx + barThick * 0.25, y0 + barThick);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else {
    ctx.strokeStyle = enhancement === 'obsidian' ? '#5c667a' : '#2a3342';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (c1.x === c2.x) {
      const divY = (p1.y + p2.y) / 2;
      ctx.moveTo(minX + 7, divY); ctx.lineTo(minX + w - 7, divY);
    } else {
      const divX = (p1.x + p2.x) / 2;
      ctx.moveTo(divX, minY + 7); ctx.lineTo(divX, minY + h - 7);
    }
    ctx.stroke();
  }

  const pt1 = c1.pipType || pipType || 'none';
  const pt2 = c2.pipType || pipType || 'none';
  drawCanvasPips(p1.x, p1.y, c1.pip, halfPx, enhancement === 'obsidian', pt1, 0, c1.mathMode || null, c1.hollowOrig || 0);
  drawCanvasPips(p2.x, p2.y, c2.pip, halfPx, enhancement === 'obsidian', pt2, 3, c2.mathMode || null, c2.hollowOrig || 0);
  ctx.restore();
}

function drawCanvasPips(cx, cy, pip, sz, dark, pipType = 'none', offsetIdx = 0, mathMode = null, hollowOrig = 0) {
  if (hollowOrig > 0 && pip === 0) {
    ctx.save();
    ctx.globalAlpha *= 0.16;
    drawCanvasPips(cx, cy, hollowOrig, sz, dark, 'none', offsetIdx, null, 0);
    ctx.restore();
    return;
  }
  if (pip === -1) {
    ctx.fillStyle = pipType === 'gilded' ? '#ffd400' : pipType === 'rainbow' ? '#ff2ea6' : pipType === 'clover' ? '#00e676' : '#c77dff';
    ctx.font = `bold ${Math.round(sz * 0.45)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', cx, cy + 1);
    return;
  }
  const d = sz * 0.25, r = sz * (pip >= 7 ? 0.068 : 0.088);
  const pts = {
    0: [], 1: [[0,0]], 2: [[-d,-d],[d,d]], 3: [[-d,-d],[0,0],[d,d]],
    4: [[-d,-d],[d,-d],[-d,d],[d,d]], 5: [[-d,-d],[d,-d],[0,0],[-d,d],[d,d]],
    6: [[-d,-d],[d,-d],[-d,0],[d,0],[-d,d],[d,d]],
    7: [[-d,-d],[d,-d],[-d,0],[0,0],[d,0],[-d,d],[d,d]],
    8: [[-d,-d],[0,-d],[d,-d],[-d,0],[d,0],[-d,d],[0,d],[d,d]],
    9: [[-d,-d],[0,-d],[d,-d],[-d,0],[0,0],[d,0],[-d,d],[0,d],[d,d]]
  }[pip] || [];
  const rainbowCols = ['#ff2ea6', '#ff9f1c', '#ffe24a', '#9be619', '#00d0ff', '#a855f7'];
  for (let i = 0; i < pts.length; i++) {
    const [ox, oy] = pts[i];
    const px = cx + ox, py = cy + oy;
    if (pipType === 'gilded') {
      ctx.beginPath(); ctx.arc(px, py, r * 1.12, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd400'; ctx.fill();
      ctx.strokeStyle = '#784400'; ctx.lineWidth = Math.max(1.2, sz * 0.024); ctx.stroke();
      ctx.beginPath(); ctx.arc(px - r * 0.25, py - r * 0.25, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9c4'; ctx.fill();
    } else if (pipType === 'rainbow') {
      ctx.beginPath(); ctx.arc(px, py, r * 1.12, 0, Math.PI * 2);
      ctx.fillStyle = rainbowCols[(i + offsetIdx) % rainbowCols.length]; ctx.fill();
      ctx.strokeStyle = '#080b12'; ctx.lineWidth = Math.max(1.2, sz * 0.024); ctx.stroke();
    } else if (pipType === 'iron') {
      const s = r * 2.05;
      ctx.fillStyle = '#94a3b8'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = Math.max(1.2, sz * 0.026);
      ctx.beginPath(); ctx.roundRect(px - s / 2, py - s / 2, s, s, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(px - s / 2 + 1.5, py - s / 2 + 1.5, s * 0.34, s * 0.34);
    } else if (pipType === 'vampire') {
      ctx.beginPath(); ctx.arc(px, py, r * 1.24, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#080b12'; ctx.lineWidth = Math.max(1, sz * 0.02); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, r * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d48'; ctx.fill();
    } else if (pipType === 'clover') {
      ctx.font = `900 ${Math.round(sz * (pip >= 7 ? 0.22 : 0.27))}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(1.2, sz * 0.025); ctx.strokeStyle = '#062e19';
      ctx.strokeText('♣', px, py + 1);
      ctx.fillStyle = '#00e676'; ctx.fillText('♣', px, py + 1);
    } else if (pipType === 'math' && mathMode) {
      const sym = mathMode === '+' ? '+' : '−';
      ctx.font = `900 ${Math.round(sz * (pip >= 7 ? 0.25 : 0.30))}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(1.5, sz * 0.03); ctx.strokeStyle = '#080b12';
      ctx.strokeText(sym, px, py + 1);
      ctx.fillStyle = mathMode === '+' ? '#00c8ff' : '#ff6b35'; ctx.fillText(sym, px, py + 1);
    } else {
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = dark ? '#f3f4f6' : (pip >= 7 ? '#d90b4f' : '#0e131c');
      ctx.fill();
    }
  }
}

function drawBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!state.boardNodes) return;

  drawFrutigerBackdrop();

  // Apply spring-damped screen shake
  ctx.save();
  if (animState.shake > 0.2) {
    const sx = (Math.random() - 0.5) * animState.shake * 1.4;
    const sy = (Math.random() - 0.5) * animState.shake * 1.4;
    ctx.translate(sx, sy);
  }

  // Subtle 2x grid dots for spatial grounding
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  const step = 2 * UNIT * camera.zoom;
  const offX = ((camera.x % step) + step) % step;
  const offY = ((camera.y % step) + step) % step;
  for (let x = offX; x < canvas.width; x += step) {
    for (let y = offY; y < canvas.height; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Expanding Frutiger Metro Concentric Target Ripples
  for (let i = animState.ripples.length - 1; i >= 0; i--) {
    const rp = animState.ripples[i];
    const prog = 1 - rp.life / rp.maxLife;
    const pt = worldToScreen(rp.gx, rp.gy);
    const curR = (8 + (rp.maxR - 8) * (1 - Math.pow(1 - prog, 3))) * camera.zoom;
    ctx.save();
    ctx.globalAlpha = (1 - prog) * 0.85;
    for (let k = 0; k < rp.rings; k++) {
      const rr = curR - k * 14 * camera.zoom;
      if (rr <= 2) continue;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
      ctx.strokeStyle = k % 2 === 0 ? rp.color : '#ffffff';
      ctx.lineWidth = (4.5 - k * 1.2) * (1 - prog * 0.5);
      ctx.stroke();
    }
    ctx.restore();
    rp.life--;
    if (rp.life <= 0) animState.ripples.splice(i, 1);
  }

  // Draw Board Dominoes with spring spawn & wave-hit pop animations
  for (const node of state.boardNodes) {
    let glow = null;
    if (animState.activeRing === node.ring && animState.running) glow = node.isDouble ? '#ffd400' : '#00d0ff';
    if (animState.loopFlash > 0) glow = '#ff2ea6';

    let scalePop = 1, tiltRad = 0;
    if (node.spawnAnim && node.spawnAnim > 0) {
      const t = node.spawnAnim;
      scalePop = 1 + Math.sin(t * Math.PI) * 0.34;
      tiltRad = Math.sin(t * Math.PI * 2) * 0.08;
      node.spawnAnim = Math.max(0, node.spawnAnim - 0.085);
    }
    if (node.hitAnim && node.hitAnim > 0) {
      const t = node.hitAnim;
      scalePop = Math.max(scalePop, 1 + Math.sin(t * Math.PI) * 0.24);
      tiltRad += Math.sin(t * Math.PI * 2) * 0.11;
      glow = glow || '#b8ff1a';
      node.hitAnim = Math.max(0, node.hitAnim - 0.07);
    }

    drawDominoOnCanvas(node.cells[0], node.cells[1], node.enhancement, 1, glow, scalePop, tiltRad, node.pipType || 'none', node.centerBar || 'none', node);
  }

  // Animated Pulsing Frutiger Target Sockets & Ghost Preview
  const selTile = !state.discardMode ? state.hand.find(t => t.uid === state.selectedHandUid) : null;
  if (selTile && (state.placementsLeft > 0 || selTile.enhancement === 'phantom') && !animState.running) {
    const noMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
    const pulse = noMotion ? 1.0 : (1 + Math.sin(animState.time * 0.12) * 0.14);
    state.openSockets.forEach((s, idx) => {
      const legal = getLegalPlacements(selTile, s);
      if (legal.length === 0) return;
      const pt = worldToScreen(s.x, s.y);
      const isHov = idx === hoveredSocketIdx;
      const col = isHov ? '#ffd400' : '#b8ff1a';
      ctx.save();
      // Outer rotating dashed reticle (static when Disable Motion is enabled)
      ctx.translate(pt.x, pt.y);
      if (!noMotion) ctx.rotate(animState.time * (isHov ? 0.06 : 0.025));
      ctx.strokeStyle = col;
      ctx.lineWidth = isHov ? 3 : 2.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, (isHov ? 21 : 17) * camera.zoom * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Inner solid bullseye dot
      ctx.fillStyle = isHov ? 'rgba(255,212,0,0.38)' : 'rgba(184,255,26,0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 11 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      if (isHov) {
        const chosen = legal[rotateOffset % legal.length];
        const bonds = findSideTouchBonds([chosen.c1, chosen.c2], s.parentId);
        const loopPreview = bonds.length > 0;
        drawDominoOnCanvas(chosen.c1, chosen.c2, selTile.enhancement, 0.72, loopPreview ? '#ff2ea6' : '#b8ff1a', 1.04, 0, selTile.pipType || 'none', selTile.centerBar || 'none', selTile);
        if (loopPreview) {
          ctx.save();
          ctx.translate(pt.x, pt.y - 36 * camera.zoom);
          ctx.transform(1, 0, -0.15, 1, 0, 0);
          ctx.font = '900 13px "Trebuchet MS", sans-serif';
          const lbl = '★ SIDE-TOUCH LOOP ×2! ★';
          const tw = ctx.measureText(lbl).width + 20;
          ctx.fillStyle = '#090c12';
          ctx.fillRect(-tw / 2 + 3, -12 + 3, tw, 24);
          ctx.fillStyle = '#ff2ea6';
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 2.5;
          ctx.fillRect(-tw / 2, -12, tw, 24);
          ctx.strokeRect(-tw / 2, -12, tw, 24);
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(lbl, 0, 1);
          ctx.restore();
        }
      }
    });
  }

  // Flying Outlined 5-Point Stars & Halftone Dots
  for (let i = animState.particles.length - 1; i >= 0; i--) {
    const ptc = animState.particles[i];
    const sp = worldToScreen(ptc.gx, ptc.gy);
    const alpha = Math.min(1, ptc.life / 14);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (ptc.kind === 'star') {
      drawVectorStar(sp.x, sp.y, ptc.size, ptc.size * 0.44, 5, ptc.rot, ptc.color, '#090c12', 2);
    } else if (ptc.kind === 'ring') {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, ptc.size * 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = ptc.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, ptc.size * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = ptc.color;
      ctx.fill();
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
    ptc.gx += ptc.vx * 0.032;
    ptc.gy += ptc.vy * 0.032;
    ptc.vx *= 0.93;
    ptc.vy *= 0.93;
    ptc.rot += ptc.vrot;
    ptc.life--;
    if (ptc.life <= 0) animState.particles.splice(i, 1);
  }

  // Signature Per-Effect Geometric Stamps (Visual Language for Experienced Players!)
  for (let i = animState.stamps.length - 1; i >= 0; i--) {
    const st = animState.stamps[i];
    const prog = 1 - st.life / st.maxLife;
    const pt = worldToScreen(st.gx, st.gy);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(prog, 1.8));
    if (st.kind === 'double_cross') {
      // Golden Twin-Ring Cross-Burst (+2 Mult on Double)
      const len = (36 + prog * 95) * camera.zoom;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.PI / 4 + prog * 0.4);
      ctx.strokeStyle = '#ffd400';
      ctx.lineWidth = 6 * (1 - prog * 0.6);
      ctx.beginPath();
      ctx.moveTo(-len, 0); ctx.lineTo(len, 0);
      ctx.moveTo(0, -len); ctx.lineTo(0, len);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, (18 + prog * 48) * camera.zoom, 0, Math.PI * 2);
      ctx.stroke();
    } else if (st.kind === 'all_fives_star') {
      // Giant Spinning Acid-Lime 5-Point Star (+5 Mult All-Fives)
      const rad = (40 + prog * 140) * camera.zoom;
      drawVectorStar(pt.x, pt.y, rad, rad * 0.44, 5, prog * 3.2, 'rgba(184,255,26,0.28)', '#b8ff1a', 5);
      drawVectorStar(pt.x, pt.y, rad * 0.65, rad * 0.28, 5, -prog * 4.5, 'rgba(0,229,255,0.25)', '#ffffff', 3);
    } else if (st.kind === 'crystal_prism') {
      // Prismatic Cyan/White 4-Point Diamond Flare (Crystal x1.5)
      const rad = (24 + prog * 88) * camera.zoom;
      drawVectorStar(pt.x, pt.y, rad, rad * 0.22, 4, prog * 1.4, 'rgba(0,229,255,0.35)', '#ffffff', 3.5);
    } else if (st.kind === 'obsidian_crack') {
      // Ink-Black Monolith Shock-Shatter (Obsidian +40P +4M)
      const rad = (28 + prog * 90) * camera.zoom;
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = '#080b12';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rad * 0.2, Math.sin(a) * rad * 0.2);
        ctx.lineTo(Math.cos(a + 0.15) * rad, Math.sin(a + 0.15) * rad);
        ctx.lineTo(Math.cos(a - 0.15) * rad * 0.75, Math.sin(a - 0.15) * rad * 0.75);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    } else if (st.kind === 'heavy_anvil') {
      // Crimson/Gold Shock-Diamond (Heavy 8 Capstone +3M)
      const rad = (26 + prog * 86) * camera.zoom;
      ctx.translate(pt.x, pt.y);
      ctx.beginPath();
      ctx.moveTo(0, -rad); ctx.lineTo(rad * 0.85, 0); ctx.lineTo(0, rad); ctx.lineTo(-rad * 0.85, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,36,91,0.28)';
      ctx.fill();
      ctx.strokeStyle = '#ffd400';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (st.kind === 'bounce_arc') {
      // Rubber-Pink Curved Boomerang Arc back to Parent Tile
      const tp = worldToScreen(st.tx, st.ty);
      const mx = (pt.x + tp.x) / 2, my = (pt.y + tp.y) / 2 - 54 * camera.zoom;
      ctx.strokeStyle = st.color || '#ff4d8d';
      ctx.lineWidth = 6 * (1 - prog * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.quadraticCurveTo(mx, my, tp.x, tp.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (st.kind === 'loop_riot') {
      // Counter-rotating concentric magenta/lime bullseyes for Closed Loop x2!
      const rad = (30 + prog * 190) * camera.zoom;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(prog * 4);
      ctx.strokeStyle = '#ff2ea6'; ctx.lineWidth = 7; ctx.setLineDash([22, 14]);
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.rotate(-prog * 8);
      ctx.strokeStyle = '#c6ff00'; ctx.lineWidth = 5; ctx.setLineDash([14, 12]);
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    st.life--;
    if (st.life <= 0) animState.stamps.splice(i, 1);
  }

  // Curved Energy Comets & Tile-to-Coin Lightning Tethers (Canvas -> HUD!)
  for (let i = animState.beams.length - 1; i >= 0; i--) {
    const bm = animState.beams[i];
    const prog = 1 - bm.life / bm.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - prog * 0.85);
    if (bm.kind === 'lightning') {
      drawVectorLightning(bm, prog);
    } else {
      // Smooth curved comet head flying along quadratic Bezier toward Pips/Mult/Money
      const t = Math.min(1, prog * 1.25);
      const u = 1 - t;
      const hx = u * u * bm.sx + 2 * u * t * bm.ctrlX + t * t * bm.tx;
      const hy = u * u * bm.sy + 2 * u * t * bm.ctrlY + t * t * bm.ty;
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = 4 * (1 - prog * 0.5);
      ctx.beginPath();
      ctx.moveTo(bm.sx, bm.sy);
      ctx.quadraticCurveTo(bm.ctrlX, bm.ctrlY, hx, hy);
      ctx.stroke();
      drawVectorStar(hx, hy, 11, 5, 5, prog * 8, bm.color, '#080b12', 2);
    }
    ctx.restore();
    bm.life--;
    if (bm.life <= 0) animState.beams.splice(i, 1);
  }

  // Skewed Frutiger Metro Vector Badge Popups
  for (let i = animState.popups.length - 1; i >= 0; i--) {
    const p = animState.popups[i];
    const pt = worldToScreen(p.gx, p.gy);
    const age = (p.maxLife || 86) - p.life;
    const popScale = age < 7 ? 0.55 + (age / 7) * 0.65 : (age < 13 ? 1.2 - ((age - 7) / 6) * 0.2 : 1.0);
    const rise = age * 0.55;

    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life / 14);
    ctx.translate(pt.x, pt.y - rise);
    ctx.scale(popScale, popScale);
    ctx.transform(1, 0, -0.14, 1, 0, 0);
    ctx.font = '900 14px "Trebuchet MS", sans-serif';
    const tw = ctx.measureText(p.text).width + 16;
    const th = 24;
    // Hard offset shadow
    ctx.fillStyle = '#06080d';
    ctx.beginPath();
    ctx.roundRect(-tw / 2 + 3, -th / 2 + 3, tw, th, 6);
    ctx.fill();
    // Vivid badge fill + bold black outline
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#090c12';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -th / 2, tw, th, 6);
    ctx.fill();
    ctx.stroke();
    // High-contrast label text
    ctx.fillStyle = (p.color === '#ff2ea6' || p.color === '#ff245b') ? '#ffffff' : '#090c12';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.text, 0, 1);
    ctx.restore();

    p.life--;
    if (p.life <= 0) animState.popups.splice(i, 1);
  }

  ctx.restore(); // end shake transform

  if (animState.loopFlash > 0) animState.loopFlash--;
  if (animState.shake > 0) animState.shake *= 0.84;
  if (animState.beatPulse > 0) animState.beatPulse = Math.max(0, animState.beatPulse - 0.055);
}

function animLoop() {
  animState.time++;
  const noMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  const spinSpeed = noMotion ? 0 : (animState.running
    ? (0.0045 + animState.comboHeat * 0.004)
    : 0.00012);
  animState.sunAngle += spinSpeed;
  drawBoard();
  requestAnimationFrame(animLoop);
}
