// === SUBWAY x POE 2D TRANSIT RENDERER & INTERACTIVE RADAR MINIMAP ===
// Renders Frutiger Metro sunburst + clean subway drafting dot grid,
// colored Line District zone fills, tightly chamfered 45°/90° rounded tracks,
// parallel multi-track trunk corridors, capsule transfer hubs, Loop Vault
// medallions, distinct node silhouettes, and a clickable radar minimap.

const MAP_MINIMAP_STATE = {
  visible: false,
  rect: { x: 0, y: 0, w: 0, h: 0 },
  scale: 1,
  cx: 0,
  cy: 0
};

function getMapMinZoom() {
  if (!state || !state.map || !state.map.bounds) return 0.45;
  const r = state.map.bounds.radius || 380;
  const mc = document.getElementById('map-canvas');
  const minDim = mc ? Math.min(mc.width || window.innerWidth, mc.height || window.innerHeight) : 720;
  const fitZoom = (minDim * 0.45) / Math.max(240, r);
  return Math.max(0.24, Math.min(0.60, fitZoom));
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

// Tight, crisp architectural corner filleting for 45°/90° subway bends & S-curves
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
    // Tight chamfering clamp (<= 34% of adjacent leg) keeps corners crisp & compact
    const r = Math.min(cornerRadius, l1 * 0.34, l2 * 0.34);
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

// Truncate a polyline to a fraction of its total length (for fog-of-war trailing stubs)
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
  const stepWorld = 48;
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

  // Subtle Origin crosshair ticks (clean metro center reference, zero visual clutter)
  const o = mapWorldToScreen(0, 0);
  g.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  g.lineWidth = 1.25;
  const arm = 64 * mapCam.zoom;
  g.beginPath();
  g.moveTo(o.x - arm, o.y); g.lineTo(o.x + arm, o.y);
  g.moveTo(o.x, o.y - arm); g.lineTo(o.x, o.y + arm);
  g.stroke();
  g.restore();
}

// === LAYER 2: COLORED LINE DISTRICT ZONE FILLS ===
function drawMetroZoneFills(g, map, vis) {
  for (const lp of (map.loops || [])) {
    const anyVisible = lp.nodeIds.some(id => vis.get(id)?.state !== 'hidden');
    if (!anyVisible) continue;
    const lineDef = MapPieceRegistry.getLine(lp.lineId);

    // Order loop vertices clockwise around centroid for clean filled zone tint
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
    g.fillStyle = lp.claimed ? (lineDef.glow || 'rgba(198,255,0,0.22)') : (lineDef.fill || 'rgba(0,229,255,0.10)');
    g.globalAlpha = lp.claimed ? 0.55 : 0.85;
    g.fill();
    g.restore();
  }
}

// === LAYER 3: COLOR-CODED PARALLEL SUBWAY TRACKS (TIGHT CHAMFERED BENDS) ===
function drawMetroTracks(g, map, vis) {
  const edgeDefs = map.edgeDefs || [];
  const z = Math.max(0.45, Math.min(1.25, mapCam.zoom));
  const trackW = Math.max(3.4, 5.2 * z);
  const gauge = trackW + 2.5 * z;
  const cornerR = Math.max(5.5, 11.5 * z); // Tight architectural chamfer!

  // Two passes: Pass 0 = crisp dark casing for all tracks; Pass 1 = colored metro rails + conquered sheen
  for (let pass = 0; pass < 2; pass++) {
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
        screenPoly = slicePolylineFromStart(screenPoly, 0.44);
      }

      const lines = (e.lines && e.lines.length) ? e.lines : ['cyan'];
      const count = lines.length;

      for (let li = 0; li < count; li++) {
        const lineDef = MapPieceRegistry.getLine(lines[li]);
        const lat = (li - (count - 1) / 2) * gauge;
        const shifted = offsetScreenPolyline(screenPoly, lat);

        g.save();
        g.lineCap = 'round';
        g.lineJoin = 'round';

        if (oneHidden) {
          if (pass === 0) { g.restore(); continue; }
          g.strokeStyle = lineDef.color;
          g.globalAlpha = 0.50;
          g.lineWidth = Math.max(2.2, trackW * 0.62);
          g.setLineDash([5 * z, 6 * z]);
          traceMetroTrackPath(g, shifted, cornerR);
          g.stroke();
          g.setLineDash([]);
          g.restore();
          continue;
        }

        if (isScoutOnly) {
          if (pass === 0) {
            g.strokeStyle = 'rgba(5, 8, 20, 0.45)';
            g.lineWidth = trackW + 2.4 * z;
            g.setLineDash([7 * z, 6 * z]);
            traceMetroTrackPath(g, shifted, cornerR);
            g.stroke();
          } else {
            g.strokeStyle = lineDef.color;
            g.globalAlpha = 0.56;
            g.lineWidth = Math.max(2.4, trackW * 0.72);
            g.setLineDash([7 * z, 6 * z]);
            traceMetroTrackPath(g, shifted, cornerR);
            g.stroke();
          }
          g.setLineDash([]);
          g.restore();
          continue;
        }

        // Active (Unlocked or Conquered) crisp subway rail!
        traceMetroTrackPath(g, shifted, cornerR);
        if (pass === 0) {
          g.strokeStyle = '#050814';
          g.lineWidth = trackW + (bothConq ? 4.4 : 3.6) * z;
          g.stroke();
        } else {
          g.strokeStyle = lineDef.color;
          g.lineWidth = bothConq ? trackW + 0.9 * z : trackW;
          g.stroke();

          // Glossy inner highlight rail (bright white pulse on conquered stretches!)
          g.strokeStyle = bothConq ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.28)';
          g.lineWidth = Math.max(1.1, trackW * (bothConq ? 0.36 : 0.22));
          g.stroke();
        }
        g.restore();
      }
    }
  }
}

// === LAYER 4: LOOP-POCKET TREASURE MEDALLIONS (COLOR-RINGED BY LINE) ===
function drawLoopTreasures(g, map, vis, t) {
  const z = mapCam.zoom;
  for (const lp of (map.loops || [])) {
    const anyVisible = lp.nodeIds.some(id => vis.get(id)?.state !== 'hidden');
    if (!anyVisible) continue;
    const p = mapWorldToScreen(lp.cx, lp.cy);
    const doneCount = lp.nodeIds.filter(id => map.nodes[id].conquered).length;
    const frac = doneCount / Math.max(1, lp.nodeIds.length);
    const pulse = 1 + Math.sin(t * 3.5) * 0.055;
    const r = Math.max(10.5, 18.5 * z);
    const lineDef = MapPieceRegistry.getLine(lp.lineId);

    g.save();
    g.translate(p.x, p.y);
    g.scale(pulse, pulse);

    // Base medallion
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = lp.claimed ? 'rgba(18, 28, 48, 0.88)' : 'rgba(7, 13, 30, 0.78)';
    g.fill();

    // Dashed rim tinted by Line District color + solid lime progress arc!
    g.strokeStyle = lp.claimed ? '#c6ff00' : lineDef.color;
    g.lineWidth = Math.max(1.8, 2.6 * z);
    g.setLineDash(lp.claimed ? [] : [4.5 * z, 3.5 * z]);
    g.stroke();
    g.setLineDash([]);

    if (!lp.claimed && frac > 0) {
      g.strokeStyle = '#c6ff00';
      g.lineWidth = Math.max(2.4, 3.4 * z);
      g.beginPath();
      g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.stroke();
    }

    g.fillStyle = lp.claimed ? '#c6ff00' : '#ffd400';
    g.font = `900 ${Math.max(9.5, Math.round(13.5 * z))}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lp.claimed ? '✓' : lp.treasure.icon, 0, z >= 0.54 ? -2 * z : 0);

    if (z >= 0.54) {
      g.font = `900 ${Math.max(7.5, Math.round(8.2 * z))}px "Trebuchet MS", sans-serif`;
      g.fillStyle = '#ffffff';
      g.fillText(lp.claimed ? 'CLAIMED' : `${doneCount}/${lp.nodeIds.length}`, 0, 10.5 * z);
    }
    g.restore();
  }
}

// === LAYER 5: STATIONS, CAPSULE INTERCHANGE HUBS & BOSS RADAR ===
function drawMapNodes(g, map, vis, t, w, h) {
  const z = mapCam.zoom;
  const trackW = Math.max(3.4, 5.2 * Math.max(0.45, Math.min(1.25, z)));
  const gauge = trackW + 2.5 * Math.max(0.45, Math.min(1.25, z));
  const bossRadarHops = 3 + Math.min(3, Math.floor((map.sector || 1) / 2));

  for (const n of map.nodes) {
    const info = vis.get(n.id);
    const p = mapWorldToScreen(n.x, n.y);

    // Boss radar ping when hidden but within radar range!
    if (info.state === 'hidden') {
      if (n.type === 'boss' && info.dist <= bossRadarHops) {
        const rad = (18 + ((t * 38) % 44)) * Math.max(0.55, z);
        g.save();
        g.strokeStyle = `rgba(255, 34, 78, ${1 - ((t * 38) % 44) / 44})`;
        g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255, 34, 78, 0.88)';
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
          g.fillStyle = 'rgba(255, 24, 78, 0.9)';
          g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#ffd400'; g.lineWidth = 2.5; g.stroke();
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
    const baseR = Math.max(9.0, (typeDef.radius || 19) * z);

    g.save();
    g.translate(p.x, p.y);
    if (info.state === 'scouted') g.globalAlpha = 0.56;

    // Iconic Subway Capsule / Stadium Transfer Pill on parallel-track corridors!
    if (n.capsuleAngle !== null && n.type !== 'origin' && n.type !== 'boss') {
      const parallelLines = Math.max(2, Math.min(3, (n.lines || []).length));
      g.save();
      g.rotate(n.capsuleAngle + Math.PI / 2);
      const pillW = baseR * 1.95 + gauge * (parallelLines - 1) * 0.85;
      const pillH = baseR * 1.85;
      g.fillStyle = '#050814';
      g.beginPath();
      g.roundRect(-pillW / 2 - 2.6 * z, -pillH / 2 - 2.6 * z, pillW + 5.2 * z, pillH + 5.2 * z, pillH / 2 + 2.6 * z);
      g.fill();
      g.fillStyle = info.state === 'conquered' ? '#d9ff66' : '#ffffff';
      g.beginPath();
      g.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
      g.fill();
      g.restore();
    } else if (n.isTransfer && n.type !== 'origin' && n.type !== 'boss') {
      // Crisp Double-Ring Subway Transfer Halo where two different colored lines meet!
      g.beginPath(); g.arc(0, 0, baseR + 4.4 * z, 0, Math.PI * 2);
      g.fillStyle = '#050814'; g.fill();
      g.beginPath(); g.arc(0, 0, baseR + 2.6 * z, 0, Math.PI * 2);
      g.strokeStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
      g.lineWidth = Math.max(1.8, 2.5 * z);
      g.stroke();
    }

    // Pulsing frontier ring on unlocked stations!
    if (info.state === 'unlocked') {
      const pr = baseR + (5.5 + Math.sin(t * 5) * 3.0) * Math.max(0.55, z);
      g.strokeStyle = isSel ? '#ffffff' : col;
      g.lineWidth = isSel ? 3.8 : 2.4;
      g.setLineDash([6.5 * Math.max(0.55, z), 4.5 * Math.max(0.55, z)]);
      g.beginPath(); g.arc(0, 0, pr, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    } else if (isSel) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, baseR + 5 * Math.max(0.55, z), 0, Math.PI * 2); g.stroke();
    }

    // Distinct Shape Casing by Node Type!
    const drawNodeShell = (radius) => {
      if (typeDef.shape === 'diamond') tracePolygonPath(g, 4, radius * 1.14, 0);
      else if (typeDef.shape === 'hex') tracePolygonPath(g, 6, radius * 1.08, Math.PI / 6);
      else if (typeDef.shape === 'hazard') traceStarPath(g, 8, radius * 1.12, radius * 0.90, Math.PI / 8);
      else if (typeDef.shape === 'crown') traceStarPath(g, 10, radius * 1.12, radius * 0.94, t * 0.22);
      else { g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); }
    };

    drawNodeShell(baseR);
    g.fillStyle = '#050814'; g.fill();
    drawNodeShell(baseR * 0.81);
    g.fillStyle = info.state === 'conquered' ? '#1e2c42' : col; g.fill();

    g.beginPath(); g.arc(0, 0, baseR * 0.52, 0, Math.PI * 2);
    g.fillStyle = '#080b12'; g.fill();

    // Center Glyph
    g.fillStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
    g.font = `900 ${Math.max(8, Math.round(baseR * 0.74))}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(info.state === 'conquered' ? '✓' : (typeDef.icon || '●'), 0, 1);

    // Crisp pill-backed Station Name (shows on hover/select, Boss, or zoomed-in frontier)
    const showLabel = isSel || n.type === 'boss' || (info.state === 'unlocked' && z >= 0.92);
    if (showLabel) {
      const fs = Math.max(10, Math.round(11 * Math.min(1.15, Math.max(0.82, z))));
      g.font = `900 ${fs}px "Trebuchet MS", sans-serif`;
      const tw = g.measureText(n.name).width;
      const ly = baseR + 14 * Math.max(0.65, z);
      g.fillStyle = isSel ? 'rgba(6, 10, 26, 0.92)' : 'rgba(6, 10, 26, 0.76)';
      g.beginPath();
      g.roundRect(-tw / 2 - 6, ly - fs * 0.65, tw + 12, fs * 1.32, 5);
      g.fill();
      g.fillStyle = n.type === 'boss' ? '#ffe24a' : '#ffffff';
      g.fillText(n.name, 0, ly);
    }

    g.restore();
  }
}

// === LAYER 6: CORNER RADAR MINIMAP (COLOR-CODED METRO LINES FOR SECTOR 2+) ===
function drawMapMinimap(g, map, vis, w, h) {
  const compact = typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && window.innerWidth <= 768;
  const shouldShow = !compact && ((map.sector || 1) >= 2 || map.nodes.length >= 24);
  MAP_MINIMAP_STATE.visible = shouldShow;
  if (!shouldShow) return;

  const boxW = 164, boxH = 124;
  const x0 = 20;
  const y0 = h - boxH - 68;
  MAP_MINIMAP_STATE.rect = { x: x0, y: y0, w: boxW, h: boxH };

  const b = map.bounds || { minX: -360, maxX: 360, minY: -360, maxY: 360, radius: 380 };
  const spanX = Math.max(280, (b.maxX - b.minX) + 120);
  const spanY = Math.max(240, (b.maxY - b.minY) + 120);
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

  // Discovered color-coded metro tracks on minimap
  for (const e of (map.edgeDefs || [])) {
    const va = vis.get(e.a).state, vb = vis.get(e.b).state;
    if (va === 'hidden' || vb === 'hidden') continue;
    const poly = getEdgePolylineWorld(map.nodes, e);
    const lineDef = MapPieceRegistry.getLine((e.lines && e.lines[0]) || 'cyan');
    g.strokeStyle = lineDef.color;
    g.globalAlpha = (va === 'conquered' && vb === 'conquered') ? 0.95 : 0.60;
    g.lineWidth = 1.5;
    g.beginPath();
    poly.forEach((pt, idx) => {
      const mp = toMini(pt.x, pt.y);
      if (idx === 0) g.moveTo(mp.x, mp.y); else g.lineTo(mp.x, mp.y);
    });
    g.stroke();
  }
  g.globalAlpha = 1;

  // Discovered stations on minimap
  for (const n of map.nodes) {
    const st = vis.get(n.id).state;
    if (st === 'hidden') continue;
    const p = toMini(n.x, n.y);
    const typeDef = MapPieceRegistry.getNodeType(n.type);
    g.fillStyle = st === 'conquered' ? '#c6ff00' : (typeDef.color || '#ffffff');
    g.globalAlpha = st === 'scouted' ? 0.5 : 1;
    g.beginPath();
    g.arc(p.x, p.y, n.type === 'boss' ? 4 : (n.id === 0 ? 3.2 : 2.3), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Viewport rectangle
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

  // 2. Colored Line District Zone Tints
  drawMetroZoneFills(g, state.map, vis);

  // 3. Tightly Chamfered Colored & Parallel Subway Tracks
  drawMetroTracks(g, state.map, vis);

  // 4. Loop-Pocket Treasure Medallions (Color-Ringed by Line District)
  drawLoopTreasures(g, state.map, vis, t);

  // 5. Stations, Capsule Interchange Hubs & Boss Radar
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
