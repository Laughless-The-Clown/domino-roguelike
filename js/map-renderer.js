// === SUBWAY x POE 2D TRANSIT RENDERER & INTERACTIVE RADAR MINIMAP ===
// Borderless high-contrast Frutiger Metro transit style:
//   - No black outlines on tracks or nodes; thicker bold shapes & rails instead!
//   - Generous runway spacing with tight architectural 45°/90° corner fillets
//   - Colored tracks & zone tints reserved strictly for Multi-Loop Districts
//   - White tracks for inter-district connectors & offshoots
//   - Dedicated Red line reserved exclusively for the Boss node!

const MAP_MINIMAP_STATE = {
  visible: false,
  rect: { x: 0, y: 0, w: 0, h: 0 },
  scale: 1,
  cx: 0,
  cy: 0
};

function getMapMinZoom() {
  if (!state || !state.map || !state.map.bounds) return 0.40;
  const r = state.map.bounds.radius || 440;
  const mc = document.getElementById('map-canvas');
  const minDim = mc ? Math.min(mc.width || window.innerWidth, mc.height || window.innerHeight) : 720;
  const fitZoom = (minDim * 0.45) / Math.max(260, r);
  return Math.max(0.20, Math.min(0.58, fitZoom));
}

function mapWorldToScreen(wx, wy) {
  const mc = document.getElementById('map-canvas');
  if (!mc) return { x: 0, y: 0 };
  return {
    x: mc.width / 2 + mapCam.x + wx * mapCam.zoom,
    y: mc.height / 2 + mapCam.y + wy * mapCam.zoom
  };
}

function mapScreenToWorld(sx, sy) {
  const mc = document.getElementById('map-canvas');
  if (!mc) return { x: 0, y: 0 };
  return {
    x: (sx - mc.width / 2 - mapCam.x) / mapCam.zoom,
    y: (sy - mc.height / 2 - mapCam.y) / mapCam.zoom
  };
}

function stepMapCameraTween() {
  if (!mapCam.tween) return;
  const tw = mapCam.tween;
  const lerp = (typeof GameSettings !== 'undefined' && GameSettings.reduceMotion) ? 1 : 0.18;
  mapCam.x += (tw.x - mapCam.x) * lerp;
  mapCam.y += (tw.y - mapCam.y) * lerp;
  mapCam.zoom += (tw.zoom - mapCam.zoom) * lerp;
  if (
    Math.abs(tw.x - mapCam.x) < 0.6 &&
    Math.abs(tw.y - mapCam.y) < 0.6 &&
    Math.abs(tw.zoom - mapCam.zoom) < 0.004
  ) {
    mapCam.x = tw.x;
    mapCam.y = tw.y;
    mapCam.zoom = tw.zoom;
    mapCam.tween = null;
  }
}

function tracePolygonPath(g, sides, r, rot = 0) {
  g.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

function traceStarPath(g, points, rOut, rIn, rot = 0) {
  g.beginPath();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const a = rot + (i * Math.PI) / points;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

// === PARALLEL TRACK POLYLINE OFFSET & TIGHT CHAMFERED FILLET ENGINE ===
function offsetScreenPolyline(pts, offset) {
  if (Math.abs(offset) < 0.05 || pts.length < 2) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    let nx = 0, ny = 0;
    if (i === 0) {
      const dx = pts[1].x - p.x, dy = pts[1].y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      nx = -dy / len; ny = dx / len;
    } else if (i === pts.length - 1) {
      const dx = p.x - pts[i - 1].x, dy = p.y - pts[i - 1].y;
      const len = Math.hypot(dx, dy) || 1;
      nx = -dy / len; ny = dx / len;
    } else {
      const d1x = p.x - pts[i - 1].x, d1y = p.y - pts[i - 1].y;
      const l1 = Math.hypot(d1x, d1y) || 1;
      const n1x = -d1y / l1, n1y = d1x / l1;
      const d2x = pts[i + 1].x - p.x, d2y = pts[i + 1].y - p.y;
      const l2 = Math.hypot(d2x, d2y) || 1;
      const n2x = -d2y / l2, n2y = d2x / l2;
      let mx = n1x + n2x, my = n1y + n2y;
      const ml = Math.hypot(mx, my);
      if (ml < 0.01) {
        nx = n1x; ny = n1y;
      } else {
        mx /= ml; my /= ml;
        const dot = Math.max(0.55, mx * n1x + my * n1y);
        nx = mx / dot; ny = my / dot;
      }
    }
    out.push({ x: p.x + nx * offset, y: p.y + ny * offset });
  }
  return out;
}

// Crisp, tight architectural corner filleting leaving generous straight runway on both sides
function traceMetroTrackPath(g, pts, cornerRadius) {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    g.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
    const v1x = prev.x - cur.x, v1y = prev.y - cur.y;
    const v2x = next.x - cur.x, v2y = next.y - cur.y;
    const l1 = Math.hypot(v1x, v1y) || 1;
    const l2 = Math.hypot(v2x, v2y) || 1;
    const r = Math.min(cornerRadius, l1 * 0.28, l2 * 0.28);
    const ax = cur.x + (v1x / l1) * r;
    const ay = cur.y + (v1y / l1) * r;
    const bx = cur.x + (v2x / l2) * r;
    const by = cur.y + (v2y / l2) * r;
    g.lineTo(ax, ay);
    g.quadraticCurveTo(cur.x, cur.y, bx, by);
  }
  const last = pts[pts.length - 1];
  g.lineTo(last.x, last.y);
}

function slicePolylineFromStart(pts, frac) {
  if (pts.length < 2) return pts;
  let total = 0;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segs.push(len);
    total += len;
  }
  const target = total * frac;
  const out = [pts[0]];
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= target) {
      const rem = (target - acc) / Math.max(0.01, segs[i]);
      out.push({
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * rem,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * rem
      });
      break;
    }
    acc += segs[i];
    out.push(pts[i + 1]);
  }
  return out;
}

// === LAYER 1: CLEAN SUBWAY DRAFTING GRID ===
function drawMetroDraftingGrid(g, w, h) {
  const stepWorld = 56;
  const stepScreen = stepWorld * mapCam.zoom;
  if (stepScreen < 14) return;

  const tl = mapScreenToWorld(0, 0);
  const br = mapScreenToWorld(w, h);
  const startX = Math.floor(tl.x / stepWorld) * stepWorld;
  const startY = Math.floor(tl.y / stepWorld) * stepWorld;

  g.save();
  g.fillStyle = 'rgba(255, 255, 255, 0.12)';
  const dotR = Math.max(1.1, Math.min(2.0, 1.5 * mapCam.zoom));
  for (let wx = startX; wx <= br.x; wx += stepWorld) {
    for (let wy = startY; wy <= br.y; wy += stepWorld) {
      const p = mapWorldToScreen(wx, wy);
      g.fillRect(p.x - dotR * 0.5, p.y - dotR * 0.5, dotR, dotR);
    }
  }

  const o = mapWorldToScreen(0, 0);
  g.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  g.lineWidth = 1.25;
  const arm = 70 * mapCam.zoom;
  g.beginPath();
  g.moveTo(o.x - arm, o.y); g.lineTo(o.x + arm, o.y);
  g.moveTo(o.x, o.y - arm); g.lineTo(o.x, o.y + arm);
  g.stroke();
  g.restore();
}

// === LAYER 2: COLORED DISTRICT ZONE FILLS (ONLY FOR TRUE COLORED DISTRICTS!) ===
function drawMetroZoneFills(g, map, vis) {
  for (const lp of (map.loops || [])) {
    if (!lp.lineId || lp.lineId === 'white' || lp.lineId === 'red') continue;
    const anyVisible = lp.nodeIds.some(id => vis.get(id)?.state !== 'hidden');
    if (!anyVisible) continue;
    const lineDef = MapPieceRegistry.getLine(lp.lineId);

    const ordered = lp.nodeIds
      .map(id => map.nodes[id])
      .filter(Boolean)
      .sort((a, b) => Math.atan2(a.y - lp.cy, a.x - lp.cx) - Math.atan2(b.y - lp.cy, b.x - lp.cx));
    if (ordered.length < 3) continue;

    g.save();
    g.beginPath();
    ordered.forEach((n, idx) => {
      const p = mapWorldToScreen(n.x, n.y);
      if (idx === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    });
    g.closePath();
    g.fillStyle = lp.claimed ? (lineDef.glow || 'rgba(198,255,0,0.22)') : (lineDef.fill || 'rgba(0,229,255,0.12)');
    g.globalAlpha = lp.claimed ? 0.58 : 0.90;
    g.fill();
    g.restore();
  }
}

// === LAYER 3: THICK BORDERLESS SUBWAY TRACKS (NO BLACK OUTLINES!) ===
function drawMetroTracks(g, map, vis) {
  const edgeDefs = map.edgeDefs || [];
  const z = Math.max(0.42, Math.min(1.25, mapCam.zoom));
  // Thicker luminous tracks compensate cleanly for removing black outlines!
  const trackW = Math.max(4.6, 7.2 * z);
  const gauge = trackW + 3.0 * z;
  const cornerR = Math.max(5.5, 10.5 * z); // Tight crisp chamfering!

  for (const e of edgeDefs) {
    const va = vis.get(e.a)?.state || 'hidden';
    const vb = vis.get(e.b)?.state || 'hidden';
    if (va === 'hidden' && vb === 'hidden') continue;

    const worldPoly = getEdgePolylineWorld(map.nodes, e);
    let screenPoly = worldPoly.map(p => mapWorldToScreen(p.x, p.y));
    const oneHidden = (va === 'hidden') !== (vb === 'hidden');
    const bothConq = va === 'conquered' && vb === 'conquered';
    const isFrontier = va === 'unlocked' || vb === 'unlocked';
    const isScoutOnly = !oneHidden && !bothConq && !isFrontier;

    if (oneHidden) {
      if (va === 'hidden') screenPoly = [...screenPoly].reverse();
      screenPoly = slicePolylineFromStart(screenPoly, 0.42);
    }

    const lines = (e.lines && e.lines.length) ? e.lines : ['white'];
    const count = lines.length;

    for (let li = 0; li < count; li++) {
      const lid = lines[li];
      const lineDef = MapPieceRegistry.getLine(lid);
      const lat = (li - (count - 1) / 2) * gauge;
      const shifted = offsetScreenPolyline(screenPoly, lat);

      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';

      if (oneHidden) {
        g.strokeStyle = lineDef.color;
        g.globalAlpha = 0.52;
        g.lineWidth = Math.max(3.0, trackW * 0.62);
        g.setLineDash([6 * z, 6 * z]);
        traceMetroTrackPath(g, shifted, cornerR);
        g.stroke();
        g.setLineDash([]);
        g.restore();
        continue;
      }

      if (isScoutOnly) {
        g.strokeStyle = lineDef.color;
        g.globalAlpha = 0.56;
        g.lineWidth = Math.max(3.4, trackW * 0.72);
        g.setLineDash([8 * z, 6 * z]);
        traceMetroTrackPath(g, shifted, cornerR);
        g.stroke();
        g.setLineDash([]);
        g.restore();
        continue;
      }

      // Active (Unlocked or Conquered) thick borderless subway rail!
      traceMetroTrackPath(g, shifted, cornerR);
      g.strokeStyle = lineDef.color;
      const bossBoost = lid === 'red' ? 1.4 * z : 0;
      g.lineWidth = (bothConq ? trackW + 1.4 * z : trackW) + bossBoost;
      g.stroke();

      // Glossy inner core highlight (brighter on conquered stretches & Red Boss Line!)
      if (lid === 'red') {
        g.strokeStyle = bothConq ? '#ffe24a' : 'rgba(255, 232, 160, 0.72)';
        g.lineWidth = Math.max(1.8, trackW * 0.34);
        g.stroke();
      } else if (lid === 'white') {
        g.strokeStyle = bothConq ? '#c6ff00' : 'rgba(215, 245, 255, 0.55)';
        g.lineWidth = Math.max(1.5, trackW * (bothConq ? 0.42 : 0.25));
        g.stroke();
      } else {
        g.strokeStyle = bothConq ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.30)';
        g.lineWidth = Math.max(1.4, trackW * (bothConq ? 0.38 : 0.24));
        g.stroke();
      }
      g.restore();
    }
  }
}

// === LAYER 4: LOOP-POCKET TREASURE MEDALLIONS (BORDERLESS GLASS DISC) ===
function drawLoopTreasures(g, map, vis, t) {
  const z = mapCam.zoom;
  for (const lp of (map.loops || [])) {
    const anyVisible = lp.nodeIds.some(id => vis.get(id)?.state !== 'hidden');
    if (!anyVisible) continue;
    const p = mapWorldToScreen(lp.cx, lp.cy);
    const doneCount = lp.nodeIds.filter(id => map.nodes[id].conquered).length;
    const frac = doneCount / Math.max(1, lp.nodeIds.length);
    const tr = typeof getTreasureDef === 'function' ? getTreasureDef(lp.treasure) : lp.treasure;
    const rarity = tr?.rarity || 'common';
    const pulse = 1 + Math.sin(t * (rarity === 'rare' ? 4.4 : 3.5)) * (rarity === 'rare' ? 0.08 : 0.05);
    const r = Math.max(11, (rarity === 'rare' ? 21 : 19) * z);
    const isColoredDist = lp.lineId && lp.lineId !== 'white' && lp.lineId !== 'red';
    const rimCol = lp.claimed
      ? '#c6ff00'
      : rarity === 'rare'
      ? '#ff5cf4'
      : rarity === 'uncommon'
      ? '#00f5d4'
      : isColoredDist
      ? MapPieceRegistry.getLine(lp.lineId).color
      : 'rgba(255, 226, 74, 0.85)';

    g.save();
    g.translate(p.x, p.y);
    g.scale(pulse, pulse);

    if (!lp.claimed && (rarity === 'uncommon' || rarity === 'rare')) {
      g.beginPath();
      g.arc(0, 0, r + Math.max(3, 4.5 * z), 0, Math.PI * 2);
      g.strokeStyle = rarity === 'rare' ? 'rgba(255, 92, 244, 0.55)' : 'rgba(0, 245, 212, 0.45)';
      g.lineWidth = Math.max(1.8, 2.4 * z);
      g.stroke();
    }

    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = lp.claimed
      ? 'rgba(18, 28, 48, 0.80)'
      : rarity === 'rare'
      ? 'rgba(38, 10, 48, 0.82)'
      : rarity === 'uncommon'
      ? 'rgba(8, 30, 46, 0.78)'
      : 'rgba(10, 15, 34, 0.66)';
    g.fill();

    g.strokeStyle = rimCol;
    g.lineWidth = Math.max(2.0, (rarity === 'rare' ? 3.2 : 2.8) * z);
    g.setLineDash(lp.claimed ? [] : [4.5 * z, 3.5 * z]);
    g.stroke();
    g.setLineDash([]);

    if (!lp.claimed && frac > 0) {
      g.strokeStyle = '#c6ff00';
      g.lineWidth = Math.max(2.6, 3.6 * z);
      g.beginPath();
      g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.stroke();
    }

    const iconColor = lp.claimed ? '#c6ff00' : rarity === 'rare' ? '#ff9ef8' : rarity === 'uncommon' ? '#66fff0' : '#ffd400';
    if (!lp.claimed && tr?.id === 'forge') {
      const iy = z >= 0.52 ? -3.0 * z : 0;
      const ir = Math.max(4.6, 6.2 * z);
      g.save();
      g.translate(0, iy);
      // Vinyl record disc
      g.beginPath();
      g.arc(0, 0, ir * 0.68, 0, Math.PI * 2);
      g.fillStyle = '#0c1324';
      g.fill();
      g.strokeStyle = iconColor;
      g.lineWidth = Math.max(0.9, 1.15 * z);
      g.stroke();
      // Groove ring
      g.beginPath();
      g.arc(0, 0, ir * 0.45, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255, 212, 0, 0.45)';
      g.lineWidth = Math.max(0.6, 0.75 * z);
      g.stroke();
      // Record center label + spindle hole
      g.beginPath();
      g.arc(0, 0, ir * 0.26, 0, Math.PI * 2);
      g.fillStyle = iconColor;
      g.fill();
      g.beginPath();
      g.arc(0, 0, ir * 0.1, 0, Math.PI * 2);
      g.fillStyle = '#0c1324';
      g.fill();
      // Two curved clockwise remix arrows around the record
      const ar = ir * 1.08;
      const ah = Math.max(2.1, 2.8 * z);
      g.strokeStyle = iconColor;
      g.fillStyle = iconColor;
      g.lineWidth = Math.max(1.2, 1.55 * z);
      g.lineCap = 'round';
      for (const baseAng of [-Math.PI * 0.78, Math.PI * 0.22]) {
        const endAng = baseAng + Math.PI * 0.58;
        g.beginPath();
        g.arc(0, 0, ar, baseAng, endAng);
        g.stroke();
        const tipX = Math.cos(endAng) * ar;
        const tipY = Math.sin(endAng) * ar;
        const tan = endAng + Math.PI / 2;
        g.beginPath();
        g.moveTo(tipX + Math.cos(tan) * ah * 0.85, tipY + Math.sin(tan) * ah * 0.85);
        g.lineTo(tipX + Math.cos(tan + 2.35) * ah * 0.85, tipY + Math.sin(tan + 2.35) * ah * 0.85);
        g.lineTo(tipX + Math.cos(tan - 2.35) * ah * 0.85, tipY + Math.sin(tan - 2.35) * ah * 0.85);
        g.closePath();
        g.fill();
      }
      g.restore();
    } else {
      g.fillStyle = iconColor;
      g.font = `900 ${Math.max(9.5, Math.round(13.5 * z))}px sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(lp.claimed ? '✓' : (tr?.icon || ''), 0, z >= 0.52 ? -2.2 * z : 0);
    }

    if (z >= 0.52) {
      g.font = `900 ${Math.max(7.5, Math.round(8.4 * z))}px "Trebuchet MS", sans-serif`;
      g.fillStyle = '#ffffff';
      g.fillText(lp.claimed ? 'CLAIMED' : `${doneCount}/${lp.nodeIds.length}`, 0, 10.5 * z);
    }
    g.restore();
  }
}

// === LAYER 5: THICK BORDERLESS STATIONS, CAPSULE HUBS & BOSS RADAR ===
function drawMapNodes(g, map, vis, t, w, h) {
  const z = mapCam.zoom;
  const trackW = Math.max(4.6, 7.2 * Math.max(0.42, Math.min(1.25, z)));
  const gauge = trackW + 3.0 * Math.max(0.42, Math.min(1.25, z));
  const bossRadarHops = 3 + Math.min(3, Math.floor((map.sector || 1) / 2));

  for (const n of map.nodes) {
    const info = vis.get(n.id);
    const p = mapWorldToScreen(n.x, n.y);

    if (info.state === 'hidden') {
      if (n.type === 'boss' && info.dist <= bossRadarHops) {
        const rad = (18 + ((t * 38) % 44)) * Math.max(0.55, z);
        g.save();
        g.strokeStyle = `rgba(255, 34, 78, ${1 - ((t * 38) % 44) / 44})`;
        g.lineWidth = 3.2;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255, 34, 78, 0.92)';
        g.font = '900 11px "Trebuchet MS", sans-serif';
        g.textAlign = 'center';
        g.fillText('♛ BOSS SIGNAL', p.x, p.y - 16);
        g.restore();

        if (p.x < 30 || p.x > w - 30 || p.y < 90 || p.y > h - 30) {
          const ang = Math.atan2(p.y - h / 2, p.x - w / 2);
          const bx = Math.max(66, Math.min(w - 66, w / 2 + Math.cos(ang) * (w * 0.44)));
          const by = Math.max(116, Math.min(h - 72, h / 2 + Math.sin(ang) * (h * 0.40)));
          g.save();
          g.translate(bx, by);
          g.fillStyle = 'rgba(255, 30, 66, 0.94)';
          g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#ffd400'; g.lineWidth = 2.6; g.stroke();
          g.fillStyle = '#ffffff'; g.font = '900 14px sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText('♛', 0, 1);
          g.restore();
        }
      }
      continue;
    }

    const typeDef = MapPieceRegistry.getNodeType(n.type);
    const col = typeDef.color || '#67d8ff';
    const isSel = n.id === selectedMapNodeId || n.id === hoveredMapNodeId;
    // Slightly thicker node silhouette to compensate cleanly for zero black outlines!
    const baseR = Math.max(10.0, (typeDef.radius || 20) * 1.05 * z);

    g.save();
    g.translate(p.x, p.y);
    if (info.state === 'scouted') g.globalAlpha = 0.56;

    // Borderless White Capsule / Stadium Transfer Pill on parallel-track corridors!
    if (n.capsuleAngle !== null && n.type !== 'origin' && n.type !== 'boss') {
      const parallelLines = Math.max(2, Math.min(3, (n.lines || []).length));
      g.save();
      g.rotate(n.capsuleAngle + Math.PI / 2);
      const pillW = baseR * 2.05 + gauge * (parallelLines - 1) * 0.85;
      const pillH = baseR * 1.95;
      g.fillStyle = info.state === 'conquered' ? '#d9ff66' : '#ffffff';
      g.beginPath();
      g.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
      g.fill();
      g.restore();
    } else if (n.isTransfer && n.type !== 'origin' && n.type !== 'boss') {
      // Crisp thicker borderless White Transfer Halo where lines intersect!
      g.beginPath(); g.arc(0, 0, baseR + 3.4 * z, 0, Math.PI * 2);
      g.strokeStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
      g.lineWidth = Math.max(2.2, 3.0 * z);
      g.stroke();
    }

    // Pulsing frontier ring on unlocked stations!
    if (info.state === 'unlocked') {
      const pr = baseR + (6.0 + Math.sin(t * 5) * 3.0) * Math.max(0.55, z);
      g.strokeStyle = isSel ? '#ffffff' : col;
      g.lineWidth = isSel ? 4.0 : 2.8;
      g.setLineDash([7 * Math.max(0.55, z), 5 * Math.max(0.55, z)]);
      g.beginPath(); g.arc(0, 0, pr, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    } else if (isSel) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3.4;
      g.beginPath(); g.arc(0, 0, baseR + 5.5 * Math.max(0.55, z), 0, Math.PI * 2); g.stroke();
    }

    // Thick Borderless Node Shell (full bold color, NO black outline!)
    const drawNodeShell = (radius) => {
      if (typeDef.shape === 'diamond') tracePolygonPath(g, 4, radius * 1.15, 0);
      else if (typeDef.shape === 'hex') tracePolygonPath(g, 6, radius * 1.09, Math.PI / 6);
      else if (typeDef.shape === 'hazard') traceStarPath(g, 8, radius * 1.13, radius * 0.89, Math.PI / 8);
      else if (typeDef.shape === 'crown') traceStarPath(g, 10, radius * 1.14, radius * 0.92, t * 0.22);
      else { g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); }
    };

    drawNodeShell(baseR);
    g.fillStyle = info.state === 'conquered' ? '#243652' : col;
    g.fill();

    // Clean deep interior medallion so the icon stays ultra crisp
    g.beginPath(); g.arc(0, 0, baseR * 0.56, 0, Math.PI * 2);
    g.fillStyle = 'rgba(10, 16, 36, 0.78)';
    g.fill();

    // Center Glyph
    g.fillStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
    g.font = `900 ${Math.max(8.5, Math.round(baseR * 0.76))}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(info.state === 'conquered' ? '✓' : (typeDef.icon || '●'), 0, 1);

    // Crisp pill-backed Station Name (shows on hover/select, Boss, or zoomed-in frontier)
    const showLabel = isSel || n.type === 'boss' || (info.state === 'unlocked' && z >= 0.92);
    if (showLabel) {
      const fs = Math.max(10, Math.round(11 * Math.min(1.15, Math.max(0.82, z))));
      g.font = `900 ${fs}px "Trebuchet MS", sans-serif`;
      const tw = g.measureText(n.name).width;
      const ly = baseR + 15 * Math.max(0.65, z);
      g.fillStyle = isSel ? 'rgba(8, 12, 30, 0.90)' : 'rgba(8, 12, 30, 0.74)';
      g.beginPath();
      g.roundRect(-tw / 2 - 6, ly - fs * 0.65, tw + 12, fs * 1.32, 5);
      g.fill();
      g.fillStyle = n.type === 'boss' ? '#ffe24a' : '#ffffff';
      g.fillText(n.name, 0, ly);
    }

    g.restore();
  }
}

// === LAYER 6: CORNER RADAR MINIMAP (COLOR-CODED DISTRICTS + WHITE CONNECTORS + RED BOSS) ===
function drawMapMinimap(g, map, vis, w, h) {
  const compact = typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && window.innerWidth <= 768;
  const shouldShow = !compact && ((map.sector || 1) >= 2 || map.nodes.length >= 24);
  MAP_MINIMAP_STATE.visible = shouldShow;
  if (!shouldShow) return;

  const boxW = 164, boxH = 124;
  const x0 = 20;
  const y0 = h - boxH - 68;
  MAP_MINIMAP_STATE.rect = { x: x0, y: y0, w: boxW, h: boxH };

  const b = map.bounds || { minX: -400, maxX: 400, minY: -400, maxY: 400, radius: 420 };
  const spanX = Math.max(300, (b.maxX - b.minX) + 120);
  const spanY = Math.max(260, (b.maxY - b.minY) + 120);
  const midX = (b.minX + b.maxX) / 2;
  const midY = (b.minY + b.maxY) / 2;
  const scale = Math.min((boxW - 18) / spanX, (boxH - 24) / spanY);
  MAP_MINIMAP_STATE.scale = scale;
  MAP_MINIMAP_STATE.cx = midX;
  MAP_MINIMAP_STATE.cy = midY;

  const toMini = (wx, wy) => ({
    x: x0 + boxW / 2 + (wx - midX) * scale,
    y: y0 + boxH / 2 + 5 + (wy - midY) * scale
  });

  g.save();
  g.fillStyle = '#000000';
  g.beginPath(); g.roundRect(x0 + 5, y0 + 5, boxW, boxH, 10); g.fill();
  g.fillStyle = 'rgba(8, 13, 30, 0.86)';
  g.strokeStyle = 'rgba(0, 229, 255, 0.65)';
  g.lineWidth = 2;
  g.beginPath(); g.roundRect(x0, y0, boxW, boxH, 10); g.fill(); g.stroke();

  g.save();
  g.beginPath(); g.roundRect(x0 + 2, y0 + 2, boxW - 4, boxH - 4, 8); g.clip();

  for (const e of (map.edgeDefs || [])) {
    const va = vis.get(e.a).state, vb = vis.get(e.b).state;
    if (va === 'hidden' || vb === 'hidden') continue;
    const poly = getEdgePolylineWorld(map.nodes, e);
    const primaryLine = (e.lines && e.lines.find(l => l !== 'white')) || 'white';
    const lineDef = MapPieceRegistry.getLine(primaryLine);
    g.strokeStyle = lineDef.color;
    g.globalAlpha = (va === 'conquered' && vb === 'conquered') ? 0.96 : 0.62;
    g.lineWidth = primaryLine === 'red' ? 2.0 : 1.5;
    g.beginPath();
    poly.forEach((pt, idx) => {
      const mp = toMini(pt.x, pt.y);
      if (idx === 0) g.moveTo(mp.x, mp.y); else g.lineTo(mp.x, mp.y);
    });
    g.stroke();
  }
  g.globalAlpha = 1;

  for (const n of map.nodes) {
    const st = vis.get(n.id).state;
    if (st === 'hidden') continue;
    const p = toMini(n.x, n.y);
    const typeDef = MapPieceRegistry.getNodeType(n.type);
    g.fillStyle = st === 'conquered' ? '#c6ff00' : (typeDef.color || '#ffffff');
    g.globalAlpha = st === 'scouted' ? 0.5 : 1;
    g.beginPath();
    g.arc(p.x, p.y, n.type === 'boss' ? 4 : (n.id === 0 ? 3.2 : 2.4), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const tl = mapScreenToWorld(0, 0);
  const br = mapScreenToWorld(w, h);
  const mtl = toMini(tl.x, tl.y);
  const mbr = toMini(br.x, br.y);
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 1.4;
  g.strokeRect(mtl.x, mtl.y, Math.max(8, mbr.x - mtl.x), Math.max(8, mbr.y - mtl.y));
  g.restore();

  g.fillStyle = 'rgba(0, 229, 255, 0.92)';
  g.font = '900 8.5px "Trebuchet MS", sans-serif';
  g.textAlign = 'left';
  g.fillText(`METRO MAP · ${map.nodes.length} STOPS (${map.scaleMultiplier || map.sector}×)`, x0 + 8, y0 + 12);
  g.restore();
}

function hitTestMapMinimap(sx, sy) {
  if (!MAP_MINIMAP_STATE.visible) return false;
  const r = MAP_MINIMAP_STATE.rect;
  return sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h;
}

function panMapFromMinimap(sx, sy) {
  if (!MAP_MINIMAP_STATE.visible) return;
  const r = MAP_MINIMAP_STATE.rect;
  const wx = MAP_MINIMAP_STATE.cx + (sx - (r.x + r.w / 2)) / MAP_MINIMAP_STATE.scale;
  const wy = MAP_MINIMAP_STATE.cy + (sy - (r.y + r.h / 2 + 5)) / MAP_MINIMAP_STATE.scale;
  mapCam.tween = null;
  mapCam.x = -wx * mapCam.zoom;
  mapCam.y = -wy * mapCam.zoom;
}

// === MASTER DRAW FUNCTION ===
function drawMapCanvas() {
  const mc = document.getElementById('map-canvas');
  if (!mc || !state.map) return;
  stepMapCameraTween();

  const g = mc.getContext('2d');
  const w = mc.width, h = mc.height;
  g.clearRect(0, 0, w, h);

  const noMotion = typeof GameSettings !== 'undefined' && GameSettings.reduceMotion;
  const t = noMotion ? 0 : performance.now() * 0.001;
  const mapPal = THEME_PALETTES[getActiveThemeKey()] || THEME_PALETTES.blue;

  // 0. Rotating Frutiger Metro Sunburst + Halftones
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(t * 0.035);
  g.fillStyle = mapPal.ray || 'rgba(0, 208, 255, 0.06)';
  const rayR = Math.hypot(w, h) * 0.75;
  for (let i = 0; i < 16; i++) {
    const a1 = (i * 2 * Math.PI) / 16;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rayR, a1, a1 + Math.PI / 16); g.closePath(); g.fill();
  }
  g.restore();

  if (typeof drawCanvasHalftones === 'function') {
    drawCanvasHalftones(g, w, h, mapPal, t, noMotion, 'map');
  }

  const vis = computeNodeVisibility(state.map);

  // 1. Clean Subway Drafting Dot Grid
  drawMetroDraftingGrid(g, w, h);

  // 2. Colored District Zone Tints (Multi-Loop Districts only!)
  drawMetroZoneFills(g, state.map, vis);

  // 3. Thick Borderless Subway Tracks (Colored = Districts, White = Connectors, Red = Boss!)
  drawMetroTracks(g, state.map, vis);

  // 4. Loop-Pocket Treasure Medallions
  drawLoopTreasures(g, state.map, vis, t);

  // 5. Thick Borderless Stations, Capsule Hubs & Boss Radar
  drawMapNodes(g, state.map, vis, t, w, h);

  // 6. Interactive Corner Radar Minimap (Sector 2+)
  drawMapMinimap(g, state.map, vis, w, h);

  // 7. Pin VH1 Pop-Up Briefing Bubble cleanly during pan/zoom
  if (selectedMapLoopId !== null) {
    const selLoop = state.map.loops.find(l => l.id === selectedMapLoopId);
    if (selLoop) positionNodeBubbleAt(selLoop.cx, selLoop.cy, 38);
  } else if (selectedMapNodeId !== null) {
    const selNode = state.map.nodes.find(n => n.id === selectedMapNodeId);
    if (selNode) positionNodeBubble(selNode);
  }
}
