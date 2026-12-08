// === NON-EUCLIDEAN 2D STAR-MAP RENDERER & INTERACTIVE RADAR MINIMAP ===
// Renders Frutiger Metro sunburst + hyperbolic parallax drafting blueprints,
// curved transit highways, Escher overpass bridges, glowing Spatial Fold rifts,
// distinct node silhouettes, and a clickable radar minimap for large sectors.

const MAP_MINIMAP_STATE = {
  visible: false,
  rect: { x: 0, y: 0, w: 0, h: 0 },
  scale: 1,
  cx: 0,
  cy: 0
};

function getMapMinZoom() {
  if (!state || !state.map || !state.map.bounds) return 0.45;
  const r = state.map.bounds.radius || 420;
  const mc = document.getElementById('map-canvas');
  const minDim = mc ? Math.min(mc.width || window.innerWidth, mc.height || window.innerHeight) : 720;
  // Always allow zooming far enough out to see the entire sector comfortably
  const fitZoom = (minDim * 0.44) / Math.max(260, r);
  return Math.max(0.20, Math.min(0.55, fitZoom));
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

// Smooth camera animation step (used when jumping to Origin, Fit Web, or Fold Partner)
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

function getEdgeScreenCurve(edge, nodes) {
  const a = nodes[edge.a], b = nodes[edge.b];
  const pa = mapWorldToScreen(a.x, a.y);
  const pb = mapWorldToScreen(b.x, b.y);
  if (!edge.curve || Math.abs(edge.curve) < 0.005) {
    return { pa, pb, cp: null };
  }
  const wp = getEdgeControlPoint(nodes, edge);
  return { pa, pb, cp: mapWorldToScreen(wp.cx, wp.cy) };
}

function evalQuadPoint(pa, cp, pb, t) {
  if (!cp) {
    return { x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t };
  }
  const u = 1 - t;
  return {
    x: u * u * pa.x + 2 * u * t * cp.x + t * t * pb.x,
    y: u * u * pa.y + 2 * u * t * cp.y + t * t * pb.y
  };
}

function strokeEdgeGeometry(g, pa, cp, pb) {
  g.beginPath();
  g.moveTo(pa.x, pa.y);
  if (cp) g.quadraticCurveTo(cp.x, cp.y, pb.x, pb.y);
  else g.lineTo(pb.x, pb.y);
  g.stroke();
}

// === LAYER 1: NON-EUCLIDEAN PARALLAX BLUEPRINT & HYPERBOLIC ARCS ===
function drawNonEuclideanBlueprint(g, w, h, map, t, noMotion) {
  const sector = map.sector || 1;
  const cx = w / 2, cy = h / 2;

  // 1A. Deep Parallax Hyperbolic Grid (shifts at 0.52x camera -> subtle depth paradox!)
  const pFactor = noMotion ? 1.0 : 0.54;
  const deepX = cx + mapCam.x * pFactor;
  const deepY = cy + mapCam.y * pFactor;
  const baseR = (map.bounds?.radius || 420) * mapCam.zoom;

  g.save();
  g.translate(deepX, deepY);
  g.rotate(noMotion ? 0 : t * 0.015 * (sector % 2 === 0 ? -1 : 1));

  // Faint hyperbolic Poincaré boundary arcs curving inward from an outer horizon
  const hypCount = Math.min(10, 4 + sector);
  g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  g.lineWidth = 1.6;
  for (let i = 0; i < hypCount; i++) {
    const a = (i * Math.PI * 2) / hypCount;
    const ox = Math.cos(a) * baseR * 1.12;
    const oy = Math.sin(a) * baseR * 1.12;
    g.beginPath();
    g.arc(ox, oy, baseR * 0.72, a + Math.PI * 0.66, a + Math.PI * 1.34);
    g.stroke();
  }

  // Offset eccentric Escher drafting rings
  g.setLineDash([5, 10]);
  g.strokeStyle = 'rgba(255, 255, 255, 0.19)';
  for (let k = 1; k <= Math.min(4, 1 + Math.ceil(sector / 2)); k++) {
    const rr = (120 + k * 145) * mapCam.zoom;
    const shift = (k % 2 === 0 ? 1 : -1) * 26 * mapCam.zoom;
    g.beginPath();
    g.arc(shift, -shift * 0.6, rr, 0, Math.PI * 2);
    g.stroke();
  }
  g.setLineDash([]);
  g.restore();

  // 1B. World-Locked Architectural Blueprint Rings & Dividing Axes
  const arch = map.architecture;
  if (!arch) return;
  const origP = mapWorldToScreen(0, 0);

  g.save();
  // Dividing constellation axes (like sacred geometry dividers)
  if (arch.blueprintAxes && arch.blueprintAxes.length) {
    g.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    g.lineWidth = 1.25;
    const axisLen = (map.bounds?.radius || 460) * 1.15 * mapCam.zoom;
    for (const ang of arch.blueprintAxes) {
      g.beginPath();
      g.moveTo(origP.x, origP.y);
      g.lineTo(origP.x + Math.cos(ang) * axisLen, origP.y + Math.sin(ang) * axisLen);
      g.stroke();
    }
  }

  // Fractured astrolabe drafting circles with tick notches
  if (arch.blueprintRings && arch.blueprintRings.length) {
    for (let i = 0; i < arch.blueprintRings.length; i++) {
      const br = arch.blueprintRings[i];
      const p = mapWorldToScreen(br.cx, br.cy);
      const rad = br.r * mapCam.zoom;
      g.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(198, 255, 0, 0.12)';
      g.lineWidth = 1.5;
      g.setLineDash(i % 2 === 0 ? [12, 10] : [4, 8]);
      g.beginPath();
      g.arc(p.x, p.y, rad, 0, Math.PI * 2);
      g.stroke();
    }
    g.setLineDash([]);
  }
  g.restore();
}

// === LAYER 2: VOID ISLAND HALOS & DISTRICT CONVERGENCE AURAS ===
function drawIslandAndDistrictAuras(g, map, vis, t) {
  // Subtle Void Island dimensional bubbles (only once any node on that island is visible)
  const islandNodes = map.nodes.filter(n => n.isIsland && vis.get(n.id)?.state !== 'hidden');
  if (islandNodes.length > 0) {
    // Cluster nearby visible island nodes into rough island clouds
    const visited = new Set();
    for (const n of islandNodes) {
      if (visited.has(n.id)) continue;
      const cluster = [n];
      visited.add(n.id);
      for (const m of islandNodes) {
        if (!visited.has(m.id) && Math.hypot(m.x - n.x, m.y - n.y) < 220) {
          cluster.push(m);
          visited.add(m.id);
        }
      }
      let sx = 0, sy = 0;
      for (const c of cluster) { sx += c.x; sy += c.y; }
      const cx = sx / cluster.length, cy = sy / cluster.length;
      let maxD = 88;
      for (const c of cluster) maxD = Math.max(maxD, Math.hypot(c.x - cx, c.y - cy) + 46);
      const p = mapWorldToScreen(cx, cy);
      const r = maxD * mapCam.zoom;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(t * 0.12);
      tracePolygonPath(g, 6, r, 0);
      g.fillStyle = 'rgba(10, 12, 34, 0.28)';
      g.fill();
      g.strokeStyle = 'rgba(0, 245, 255, 0.42)';
      g.lineWidth = 2;
      g.setLineDash([8, 6]);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }
  }

  // Subtle translucent tether connecting loops belonging to the same Multi-Loop District
  for (const dist of (map.districts || [])) {
    const lps = dist.loopIds
      .map(id => map.loops.find(l => l.id === id))
      .filter(lp => lp && lp.nodeIds.some(nid => vis.get(nid)?.state !== 'hidden'));
    if (lps.length < 2) continue;
    g.save();
    g.strokeStyle = dist.claimed ? 'rgba(198, 255, 0, 0.36)' : 'rgba(255, 226, 74, 0.22)';
    g.lineWidth = Math.max(1.5, 3 * mapCam.zoom);
    g.setLineDash([3, 7]);
    for (let i = 0; i < lps.length - 1; i++) {
      const p1 = mapWorldToScreen(lps[i].cx, lps[i].cy);
      const p2 = mapWorldToScreen(lps[i + 1].cx, lps[i + 1].cy);
      g.beginPath(); g.moveTo(p1.x, p1.y); g.lineTo(p2.x, p2.y); g.stroke();
    }
    g.setLineDash([]);
    g.restore();
  }
}

// === LAYER 3: NORMAL, CURVED & OVERPASS TRANSIT TRACKS ===
function drawSingleTransitEdge(g, edge, map, vis) {
  const va = vis.get(edge.a).state;
  const vb = vis.get(edge.b).state;
  if (va === 'hidden' && vb === 'hidden') return;

  const { pa, pb, cp } = getEdgeScreenCurve(edge, map.nodes);
  const z = Math.max(0.45, Math.min(1.25, mapCam.zoom));
  g.save();
  g.lineCap = 'round';

  if (va === 'hidden' || vb === 'hidden') {
    // Stellaris fog-of-war trailing filament into the unknown!
    const fromA = vb === 'hidden';
    const pStart = fromA ? pa : pb;
    const pMid = evalQuadPoint(pa, cp, pb, fromA ? 0.56 : 0.44);
    const cpHalf = cp
      ? { x: (pStart.x + cp.x) * 0.5, y: (pStart.y + cp.y) * 0.5 }
      : null;
    g.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    g.lineWidth = 2.4 * z;
    g.setLineDash([6 * z, 7 * z]);
    strokeEdgeGeometry(g, pStart, cpHalf, pMid);
    g.setLineDash([]);
  } else if (va === 'conquered' && vb === 'conquered') {
    g.strokeStyle = '#06080d'; g.lineWidth = 8.6 * z;
    strokeEdgeGeometry(g, pa, cp, pb);
    g.strokeStyle = '#c6ff00'; g.lineWidth = 3.9 * z;
    strokeEdgeGeometry(g, pa, cp, pb);
  } else if (va === 'unlocked' || vb === 'unlocked') {
    g.strokeStyle = '#06080d'; g.lineWidth = 7.0 * z;
    strokeEdgeGeometry(g, pa, cp, pb);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.1 * z;
    strokeEdgeGeometry(g, pa, cp, pb);
  } else {
    g.strokeStyle = 'rgba(255, 255, 255, 0.52)'; g.lineWidth = 2.4 * z;
    g.setLineDash([8 * z, 6 * z]);
    strokeEdgeGeometry(g, pa, cp, pb);
    g.setLineDash([]);
  }
  g.restore();
}

function drawTransitTracksWithBridges(g, map, vis) {
  const edgeDefs = map.edgeDefs || map.edges.map(([a, b]) => ({ a, b, style: 'normal', curve: 0 }));
  const underEdges = [];
  const overEdges = [];

  for (let i = 0; i < edgeDefs.length; i++) {
    const e = edgeDefs[i];
    if (e.style === 'fold') continue;
    if (e.isBridgeOver) overEdges.push(e);
    else underEdges.push(e);
  }

  // Pass 1: Base & underpass edges
  for (const e of underEdges) drawSingleTransitEdge(g, e, map, vis);

  // Pass 2: Escher architectural underpass depth-cut halos at crossings!
  if (map.crossings && map.crossings.length) {
    const z = Math.max(0.45, Math.min(1.25, mapCam.zoom));
    for (const cr of map.crossings) {
      const eo = edgeDefs[cr.overIdx];
      const eu = edgeDefs[cr.underIdx];
      if (!eo || !eu) continue;
      const oVis = vis.get(eo.a).state !== 'hidden' && vis.get(eo.b).state !== 'hidden';
      const uVis = vis.get(eu.a).state !== 'hidden' && vis.get(eu.b).state !== 'hidden';
      if (!oVis || !uVis) continue;
      const p = mapWorldToScreen(cr.x, cr.y);
      g.save();
      g.beginPath();
      g.arc(p.x, p.y, 11.5 * z, 0, Math.PI * 2);
      g.fillStyle = 'rgba(6, 12, 32, 0.74)';
      g.fill();
      g.restore();
    }
  }

  // Pass 3: Overpass edges sweeping cleanly OVER the gap halos!
  for (const e of overEdges) drawSingleTransitEdge(g, e, map, vis);
}

// === LAYER 4: NON-EUCLIDEAN SPATIAL FOLDS (WORMHOLE RIFT SEAMS!) ===
function drawSpatialFolds(g, map, vis, t, w, h) {
  const edgeDefs = map.edgeDefs || [];
  const z = Math.max(0.45, Math.min(1.25, mapCam.zoom));
  const focusId = hoveredMapNodeId !== null ? hoveredMapNodeId : selectedMapNodeId;

  for (const e of edgeDefs) {
    if (e.style !== 'fold') continue;
    const va = vis.get(e.a).state;
    const vb = vis.get(e.b).state;
    if (va === 'hidden' && vb === 'hidden') continue;

    const col = e.color || '#00f5ff';
    const isFocused = (focusId === e.a || focusId === e.b);
    const { pa, pb, cp } = getEdgeScreenCurve(e, map.nodes);

    g.save();
    if (va === 'hidden' || vb === 'hidden') {
      // One side discovered, other side still in Fog -> Curling dimensional portal tear!
      const knownA = va !== 'hidden';
      const pKnown = knownA ? pa : pb;
      const pStub = evalQuadPoint(pa, cp, pb, knownA ? 0.22 : 0.78);
      const stubAngle = Math.atan2(pStub.y - pKnown.y, pStub.x - pKnown.x);
      const tipX = pKnown.x + Math.cos(stubAngle) * 58 * z;
      const tipY = pKnown.y + Math.sin(stubAngle) * 58 * z;

      g.strokeStyle = col;
      g.lineWidth = (isFocused ? 4.2 : 2.8) * z;
      g.setLineDash([5 * z, 5 * z]);
      g.beginPath();
      g.moveTo(pKnown.x, pKnown.y);
      g.lineTo(tipX, tipY);
      g.stroke();
      g.setLineDash([]);

      // Swirling rift tear ring at stub tip
      g.translate(tipX, tipY);
      g.rotate(t * 2.2);
      g.strokeStyle = col;
      g.lineWidth = 2.4 * z;
      g.beginPath();
      g.arc(0, 0, 10 * z, 0, Math.PI * 1.45);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, 0, 3.2 * z, 0, Math.PI * 2);
      g.fill();
      g.restore();
      continue;
    }

    // Both endpoints visible -> Hyperbolic Rift Tether with crisp contrast casing!
    const bothConq = va === 'conquered' && vb === 'conquered';
    g.strokeStyle = isFocused ? '#06080d' : 'rgba(6, 10, 22, 0.56)';
    g.lineWidth = (isFocused ? 8.8 : 4.8) * z;
    g.setLineDash(isFocused ? [] : [7 * z, 7 * z]);
    g.lineDashOffset = -t * (isFocused ? 44 : 20);
    strokeEdgeGeometry(g, pa, cp, pb);

    g.strokeStyle = col;
    g.globalAlpha = isFocused ? 0.98 : (bothConq ? 0.85 : 0.74);
    g.lineWidth = (isFocused ? 4.0 : 2.5) * z;
    g.setLineDash(isFocused ? [10 * z, 6 * z] : [7 * z, 7 * z]);
    g.lineDashOffset = -t * (isFocused ? 44 : 20);
    strokeEdgeGeometry(g, pa, cp, pb);
    g.setLineDash([]);

    // Animated gliding diamond phase-sparks along the hyperbolic rift!
    const sparkCount = isFocused ? 4 : 2;
    for (let s = 0; s < sparkCount; s++) {
      const u = ((t * (isFocused ? 0.42 : 0.22) + s / sparkCount) % 1);
      const sp = evalQuadPoint(pa, cp, pb, u);
      g.save();
      g.translate(sp.x, sp.y);
      g.rotate(Math.PI / 4 + t * 2);
      const sz = (isFocused ? 6.2 : 4.6) * z;
      g.fillStyle = '#06080d';
      g.fillRect(-sz * 0.68, -sz * 0.68, sz * 1.36, sz * 1.36);
      g.fillStyle = '#ffffff';
      g.fillRect(-sz / 2, -sz / 2, sz, sz);
      g.restore();
    }

    // If focused and partner is off-screen, draw a crisp edge-of-screen directional Fold Beacon!
    if (isFocused) {
      const partnerId = focusId === e.a ? e.b : e.a;
      const pp = partnerId === e.a ? pa : pb;
      const margin = 44;
      const offscreen = pp.x < margin || pp.x > w - margin || pp.y < 100 || pp.y > h - margin;
      if (offscreen) {
        const ang = Math.atan2(pp.y - h / 2, pp.x - w / 2);
        const bx = Math.max(58, Math.min(w - 58, w / 2 + Math.cos(ang) * (w * 0.44)));
        const by = Math.max(115, Math.min(h - 68, h / 2 + Math.sin(ang) * (h * 0.40)));
        g.save();
        g.globalAlpha = 1;
        g.translate(bx, by);
        g.fillStyle = '#06080d';
        g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
        g.strokeStyle = col; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.stroke();
        g.fillStyle = col;
        g.font = '900 11px "Trebuchet MS", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(e.glyph || '⟐', 0, 0);
        g.restore();
      }
    }
    g.restore();
  }
}

// === LAYER 5: LOOP-POCKET TREASURE MARKERS ===
function drawLoopTreasures(g, map, vis, t) {
  const z = mapCam.zoom;
  for (const lp of map.loops) {
    const anyVisible = lp.nodeIds.some(id => vis.get(id)?.state !== 'hidden');
    if (!anyVisible) continue;
    const p = mapWorldToScreen(lp.cx, lp.cy);
    const doneCount = lp.nodeIds.filter(id => map.nodes[id].conquered).length;
    const frac = doneCount / Math.max(1, lp.nodeIds.length);
    const pulse = 1 + Math.sin(t * 3.5) * 0.07;
    const r = Math.max(13, 25 * z);

    g.save();
    g.translate(p.x, p.y);
    g.scale(pulse, pulse);

    // Base medallion
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = lp.claimed ? 'rgba(18, 28, 48, 0.84)' : 'rgba(10, 16, 34, 0.62)';
    g.fill();

    // Dashed rim + solid progress arc!
    g.strokeStyle = lp.claimed ? '#c6ff00' : 'rgba(255, 212, 0, 0.55)';
    g.lineWidth = Math.max(1.8, 2.8 * z);
    g.setLineDash(lp.claimed ? [] : [5 * z, 4 * z]);
    g.stroke();
    g.setLineDash([]);

    if (!lp.claimed && frac > 0) {
      g.strokeStyle = '#c6ff00';
      g.lineWidth = Math.max(2.4, 3.6 * z);
      g.beginPath();
      g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.stroke();
    }

    g.fillStyle = lp.claimed ? '#c6ff00' : '#ffd400';
    g.font = `900 ${Math.max(10, Math.round(17 * z))}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lp.claimed ? '✓' : lp.treasure.icon, 0, z >= 0.45 ? -2 * z : 0);

    if (z >= 0.45) {
      g.font = `900 ${Math.max(8, Math.round(9.2 * z))}px "Trebuchet MS", sans-serif`;
      g.fillStyle = '#ffffff';
      g.fillText(lp.claimed ? 'CLAIMED' : `${doneCount}/${lp.nodeIds.length}`, 0, 14.5 * z);
    }
    g.restore();
  }
}

// === LAYER 6: DISTINCT NODE SILHOUETTES & BOSS RADAR ===
function drawMapNodes(g, map, vis, t, w, h) {
  const z = mapCam.zoom;
  const bossRadarHops = 3 + Math.min(3, Math.floor((map.sector || 1) / 2));

  for (const n of map.nodes) {
    const info = vis.get(n.id);
    const p = mapWorldToScreen(n.x, n.y);

    // Boss radar ping when hidden but within radar range!
    if (info.state === 'hidden') {
      if (n.type === 'boss' && info.dist <= bossRadarHops) {
        const rad = (20 + ((t * 38) % 46)) * Math.max(0.55, z);
        g.save();
        g.strokeStyle = `rgba(255, 34, 78, ${1 - ((t * 38) % 46) / 46})`;
        g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255, 34, 78, 0.85)';
        g.font = '900 11px "Trebuchet MS", sans-serif';
        g.textAlign = 'center';
        g.fillText('♛ BOSS SIGNAL', p.x, p.y - 16);
        g.restore();

        // Off-screen Boss radar indicator on viewport edge for huge sectors!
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
    const hubBonus = (n.isHub && n.type !== 'boss' && n.type !== 'origin') ? 3.5 : 0;
    const baseR = Math.max(9.5, ((typeDef.radius || 20) + hubBonus) * z);

    g.save();
    g.translate(p.x, p.y);
    if (info.state === 'scouted') g.globalAlpha = 0.56;

    // Hub / Keystone subtle outer socket ring
    if (n.isHub && n.type !== 'origin' && n.type !== 'boss') {
      g.strokeStyle = info.state === 'conquered' ? 'rgba(198,255,0,0.5)' : 'rgba(255,255,255,0.45)';
      g.lineWidth = Math.max(1.4, 2 * z);
      tracePolygonPath(g, 8, baseR + 4.5 * z, Math.PI / 8);
      g.stroke();
    }

    // Spatial Fold orbiting rift halo on Fold-linked nodes!
    if (n.foldLinks && n.foldLinks.length > 0) {
      const f0 = n.foldLinks[0];
      g.save();
      g.rotate(t * 1.4);
      g.strokeStyle = f0.color || '#00f5ff';
      g.lineWidth = Math.max(2, 3 * z);
      g.beginPath(); g.arc(0, 0, baseR + 6.5 * z, 0, Math.PI * 0.72); g.stroke();
      g.beginPath(); g.arc(0, 0, baseR + 6.5 * z, Math.PI, Math.PI * 1.72); g.stroke();
      g.restore();
    }

    // Pulsing frontier ring on unlocked nodes!
    if (info.state === 'unlocked') {
      const pr = baseR + (5 + Math.sin(t * 5) * 3.5) * Math.max(0.55, z);
      g.strokeStyle = isSel ? '#ffffff' : col;
      g.lineWidth = isSel ? 3.8 : 2.4;
      g.setLineDash([7 * Math.max(0.55, z), 5 * Math.max(0.55, z)]);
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
      else if (typeDef.shape === 'hazard') traceStarPath(g, 8, radius * 1.12, radius * 0.92, Math.PI / 8);
      else if (typeDef.shape === 'crown') traceStarPath(g, 10, radius * 1.12, radius * 0.94, t * 0.25);
      else { g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); }
    };

    drawNodeShell(baseR);
    g.fillStyle = '#06080d'; g.fill();
    drawNodeShell(baseR * 0.82);
    g.fillStyle = info.state === 'conquered' ? '#1e2c42' : col; g.fill();

    g.beginPath(); g.arc(0, 0, baseR * 0.54, 0, Math.PI * 2);
    g.fillStyle = '#080b12'; g.fill();

    // Center Glyph
    g.fillStyle = info.state === 'conquered' ? '#c6ff00' : '#ffffff';
    g.font = `900 ${Math.max(8, Math.round(baseR * 0.72))}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(info.state === 'conquered' ? '✓' : (typeDef.icon || '●'), 0, 1);

    // Fold Glyph Pill Tag (e.g., "⟐ I") floating top-right of Fold-linked nodes
    if (n.foldLinks && n.foldLinks.length > 0 && z >= 0.36) {
      const f0 = n.foldLinks[0];
      const tagX = baseR * 0.92, tagY = -baseR * 0.92;
      g.fillStyle = '#06080d';
      g.beginPath();
      g.roundRect(tagX - 15 * Math.max(0.65, z), tagY - 9 * Math.max(0.65, z), 30 * Math.max(0.65, z), 17 * Math.max(0.65, z), 5);
      g.fill();
      g.strokeStyle = f0.color || '#00f5ff';
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = f0.color || '#00f5ff';
      g.font = `900 ${Math.max(8, Math.round(9.5 * Math.max(0.65, z)))}px "Trebuchet MS", sans-serif`;
      g.fillText(f0.glyph || '⟐', tagX, tagY);
    }

    // Crisp pill-backed Node Name (shows on hover/select, Boss, or zoomed-in frontier >= 0.78)
    const showLabel = isSel || n.type === 'boss' || (info.state === 'unlocked' && z >= 0.78);
    if (showLabel) {
      const fs = Math.max(10, Math.round(11 * Math.min(1.15, Math.max(0.82, z))));
      g.font = `900 ${fs}px "Trebuchet MS", sans-serif`;
      const tw = g.measureText(n.name).width;
      const ly = baseR + 14 * Math.max(0.65, z);
      g.fillStyle = isSel ? 'rgba(6, 10, 26, 0.92)' : 'rgba(6, 10, 26, 0.74)';
      g.beginPath();
      g.roundRect(-tw / 2 - 6, ly - fs * 0.65, tw + 12, fs * 1.32, 5);
      g.fill();
      g.fillStyle = n.type === 'boss' ? '#ffe24a' : '#ffffff';
      g.fillText(n.name, 0, ly);
    }

    g.restore();
  }
}

// === LAYER 7: CORNER RADAR MINIMAP (FOR SECTOR 2+ & ZOOMED EXPLORATION) ===
function drawMapMinimap(g, map, vis, w, h) {
  const compact = typeof MobilePlatform !== 'undefined' && MobilePlatform.isCompactLayout && window.innerWidth <= 768;
  const shouldShow = !compact && ((map.sector || 1) >= 2 || map.nodes.length >= 24);
  MAP_MINIMAP_STATE.visible = shouldShow;
  if (!shouldShow) return;

  const boxW = 164, boxH = 124;
  const x0 = 20;
  const y0 = h - boxH - 68; // Sits neatly above bottom-left nav controls
  MAP_MINIMAP_STATE.rect = { x: x0, y: y0, w: boxW, h: boxH };

  const b = map.bounds || { minX: -400, maxX: 400, minY: -400, maxY: 400, radius: 420 };
  const spanX = Math.max(320, (b.maxX - b.minX) + 140);
  const spanY = Math.max(260, (b.maxY - b.minY) + 140);
  const midX = (b.minX + b.maxX) / 2;
  const midY = (b.minY + b.maxY) / 2;
  const scale = Math.min((boxW - 18) / spanX, (boxH - 22) / spanY);
  MAP_MINIMAP_STATE.scale = scale;
  MAP_MINIMAP_STATE.cx = midX;
  MAP_MINIMAP_STATE.cy = midY;

  const toMini = (wx, wy) => ({
    x: x0 + boxW / 2 + (wx - midX) * scale,
    y: y0 + boxH / 2 + 4 + (wy - midY) * scale
  });

  g.save();
  // Drop shadow + clipped glass radar card
  g.fillStyle = '#000000';
  g.beginPath(); g.roundRect(x0 + 5, y0 + 5, boxW, boxH, 10); g.fill();
  g.fillStyle = 'rgba(8, 13, 30, 0.84)';
  g.strokeStyle = 'rgba(0, 229, 255, 0.65)';
  g.lineWidth = 2;
  g.beginPath(); g.roundRect(x0, y0, boxW, boxH, 10); g.fill(); g.stroke();

  g.save();
  g.beginPath(); g.roundRect(x0 + 2, y0 + 2, boxW - 4, boxH - 4, 8); g.clip();

  // Discovered edges on minimap
  const edgeDefs = map.edgeDefs || [];
  for (const e of edgeDefs) {
    const va = vis.get(e.a).state, vb = vis.get(e.b).state;
    if (va === 'hidden' || vb === 'hidden') continue;
    const pa = toMini(map.nodes[e.a].x, map.nodes[e.a].y);
    const pb = toMini(map.nodes[e.b].x, map.nodes[e.b].y);
    g.strokeStyle = e.style === 'fold'
      ? (e.color || '#00f5ff')
      : (va === 'conquered' && vb === 'conquered' ? '#c6ff00' : 'rgba(255,255,255,0.45)');
    g.lineWidth = e.style === 'fold' ? 1.4 : 1.1;
    g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
  }

  // Discovered nodes on minimap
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

  // Viewport rectangle on minimap
  const tl = mapScreenToWorld(0, 0);
  const br = mapScreenToWorld(w, h);
  const mtl = toMini(tl.x, tl.y);
  const mbr = toMini(br.x, br.y);
  g.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  g.lineWidth = 1.4;
  g.strokeRect(mtl.x, mtl.y, Math.max(8, mbr.x - mtl.x), Math.max(8, mbr.y - mtl.y));
  g.restore();

  // Tiny header tag
  g.fillStyle = 'rgba(0, 229, 255, 0.9)';
  g.font = '900 8.5px "Trebuchet MS", sans-serif';
  g.textAlign = 'left';
  g.fillText(`RADAR · ${map.nodes.length} NODES (${map.scaleMultiplier || map.sector}×)`, x0 + 8, y0 + 12);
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
  const wy = MAP_MINIMAP_STATE.cy + (sy - (r.y + r.h / 2 + 4)) / MAP_MINIMAP_STATE.scale;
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
  g.rotate(t * 0.04);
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

  // 1. Non-Euclidean Parallax Blueprint & Hyperbolic Grid
  drawNonEuclideanBlueprint(g, w, h, state.map, t, noMotion);

  // 2. Void Island Containment Bubbles & District Convergence Auras
  drawIslandAndDistrictAuras(g, state.map, vis, t);

  // 3. Curved & Straight Transit Tracks + Escher Overpass Bridges
  drawTransitTracksWithBridges(g, state.map, vis);

  // 4. Spatial Folds (Wormhole Rift Seams + Off-screen Beacons)
  drawSpatialFolds(g, state.map, vis, t, w, h);

  // 5. Loop-Pocket Treasure Medallions
  drawLoopTreasures(g, state.map, vis, t);

  // 6. Distinct Node Silhouettes + Boss Radar
  drawMapNodes(g, state.map, vis, t, w, h);

  // 7. Interactive Corner Radar Minimap (Sector 2+)
  drawMapMinimap(g, state.map, vis, w, h);

  // 8. Pin VH1 Pop-Up Node/Loop Briefing Bubble cleanly during pan/zoom
  if (selectedMapLoopId !== null) {
    const selLoop = state.map.loops.find(l => l.id === selectedMapLoopId);
    if (selLoop) positionNodeBubbleAt(selLoop.cx, selLoop.cy, 40);
  } else if (selectedMapNodeId !== null) {
    const selNode = state.map.nodes.find(n => n.id === selectedMapNodeId);
    if (selNode) positionNodeBubble(selNode);
  }
}
