// === PLAYFUL FRUTIGER METRO HALFTONE ENGINE (SVG CSS TOKENS + 60FPS CANVAS ART) ===

(function initHalftoneEngine() {
  function toSvgUri(svg) {
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  function buildCssHalftones() {
    const root = document.documentElement.style;

    // 1. Diagonal corner-graduated circle halftone (big dots at opposite corners, fine through center band)
    {
      const parts = [];
      const size = 252, step = 18;
      for (let y = 9; y < size; y += step) {
        for (let x = 9; x < size; x += step) {
          const d = Math.abs((x + y) / size - 1.0);
          const r = 0.7 + Math.pow(d, 1.25) * 7.8;
          if (r >= 1.1) parts.push(`<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}"/>`);
        }
      }
      root.setProperty('--ht-diag-dots', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="#fff" opacity=".28">${parts.join('')}</g></svg>`
      ));
    }

    // 2. Corner-graduated square halftone (bottom-right dense checkerboard tapering to tiny squares)
    {
      const partsBR = [];
      const partsTL = [];
      const size = 224, step = 16;
      for (let y = 8; y < size; y += step) {
        for (let x = 8; x < size; x += step) {
          const distBR = Math.hypot(size - x, size - y) / 255;
          const tBR = Math.max(0, 1 - distBR);
          const szBR = Math.pow(tBR, 1.35) * 14.4;
          if (szBR >= 1.5) {
            partsBR.push(`<rect x="${(x - szBR / 2).toFixed(1)}" y="${(y - szBR / 2).toFixed(1)}" width="${szBR.toFixed(1)}" height="${szBR.toFixed(1)}"/>`);
          }
          const distTL = Math.hypot(x, y) / 255;
          const tTL = Math.max(0, 1 - distTL);
          const szTL = Math.pow(tTL, 1.35) * 14.4;
          if (szTL >= 1.5) {
            partsTL.push(`<rect x="${(x - szTL / 2).toFixed(1)}" y="${(y - szTL / 2).toFixed(1)}" width="${szTL.toFixed(1)}" height="${szTL.toFixed(1)}"/>`);
          }
        }
      }
      root.setProperty('--ht-sq-corner', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="#fff" opacity=".28">${partsBR.join('')}</g></svg>`
      ));
      root.setProperty('--ht-sq-corner-tl', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="#fff" opacity=".26">${partsTL.join('')}</g></svg>`
      ));
    }

    // 3. Concentric spiral / sunburst dot ring
    {
      const parts = [];
      const rings = [
        [14, 10, 1.8], [26, 14, 2.7], [40, 18, 3.8], [56, 20, 5.2],
        [74, 24, 6.4], [94, 26, 7.2], [114, 28, 5.2], [130, 30, 2.8]
      ];
      for (const [rad, cnt, dr] of rings) {
        for (let i = 0; i < cnt; i++) {
          const ang = (Math.PI * 2 * i) / cnt + rad * 0.012;
          const cx = 144 + Math.cos(ang) * rad;
          const cy = 144 + Math.sin(ang) * rad;
          parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${dr.toFixed(1)}"/>`);
        }
      }
      root.setProperty('--ht-ring-burst', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 288"><g fill="#fff" opacity=".28">${parts.join('')}</g></svg>`
      ));
    }

    // 4. Circular halftone orb (dense center tapering smoothly outward)
    {
      const parts = [];
      const size = 220, step = 14, half = size / 2;
      for (let y = 7; y < size; y += step) {
        for (let x = 7; x < size; x += step) {
          const d = Math.hypot(x - half, y - half) / (half * 0.96);
          if (d >= 1) continue;
          const r = Math.pow(1 - d, 0.92) * 7.2;
          if (r >= 1.1) parts.push(`<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}"/>`);
        }
      }
      root.setProperty('--ht-orb', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="#fff" opacity=".25">${parts.join('')}</g></svg>`
      ));
    }

    // 5. Tilted diamond halftone burst (26 deg grid)
    {
      const parts = [];
      const ang = 26 * Math.PI / 180;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let row = -5; row <= 5; row++) {
        for (let col = -5; col <= 5; col++) {
          const gx = col * 16, gy = row * 16;
          const rx = 110 + gx * ca - gy * sa;
          const ry = 110 + gx * sa + gy * ca;
          const d = Math.hypot(col, row) / 5.6;
          if (d >= 1) continue;
          const r = Math.pow(1 - d, 1.05) * 7.6;
          if (r >= 1.2) parts.push(`<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="${r.toFixed(1)}"/>`);
        }
      }
      root.setProperty('--ht-diamond', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><g fill="#fff" opacity=".27">${parts.join('')}</g></svg>`
      ));
    }

    // 6. Twisted 3D swooping wave ribbon halftone
    {
      const parts = [];
      const cols = 30, rows = 9;
      for (let i = 0; i < cols; i++) {
        const u = i / (cols - 1);
        const x = 14 + u * 412;
        const yc = 95 + Math.sin(u * Math.PI * 1.9 - 0.5) * 32;
        const twist = Math.cos(u * Math.PI * 1.45 - 0.35);
        const spread = 5 + Math.abs(twist) * 52;
        for (let j = 0; j < rows; j++) {
          const v = (j / (rows - 1)) * 2 - 1;
          const y = yc + v * spread;
          const edge = 1 - Math.abs(v) * 0.68;
          const r = (1.4 + (0.45 + 0.55 * Math.abs(twist)) * 4.2) * edge;
          if (r >= 1.0) parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`);
        }
      }
      root.setProperty('--ht-wave-ribbon', toSvgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 190"><g fill="#fff" opacity=".28">${parts.join('')}</g></svg>`
      ));
    }
  }

  buildCssHalftones();

  // === OFFSCREEN CACHE FOR STATIC CANVAS HALFTONE LAYER (60FPS ZERO-OVERHEAD) ===
  const cacheMap = {};

  function renderStaticHalftones(g, w, h, pal, mode) {
    const isMap = mode === 'map';
    const baseAlpha = isMap ? 0.17 : 0.22;

    // A. Top-Left Diagonal Graduated Circle Halftone Sweep
    g.save();
    g.fillStyle = '#ffffff';
    g.globalAlpha = baseAlpha;
    const pitchA = 20;
    const maxW = Math.min(w * 0.42, 460);
    const maxH = Math.min(h * 0.44, 380);
    for (let y = 10; y < maxH; y += pitchA) {
      for (let x = 10; x < maxW; x += pitchA) {
        const t = 1 - (x / maxW) * 0.72 - (y / maxH) * 0.72;
        if (t <= 0.08) continue;
        const r = Math.pow(t, 1.3) * 8.4;
        if (r >= 1.2) {
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.restore();

    // B. Bottom-Right Graduated Square Halftone Corner Burst
    g.save();
    g.fillStyle = pal.star || '#ffffff';
    g.globalAlpha = isMap ? 0.16 : 0.21;
    const pitchSq = 20;
    const sqSpan = Math.min(w, h) * 0.44;
    for (let dy = 10; dy < sqSpan; dy += pitchSq) {
      for (let dx = 10; dx < sqSpan; dx += pitchSq) {
        const dist = Math.hypot(dx, dy) / sqSpan;
        if (dist >= 1) continue;
        const sz = Math.pow(1 - dist, 1.35) * 16.5;
        if (sz >= 2) {
          g.fillRect(w - dx - sz / 2, h - dy - sz / 2, sz, sz);
        }
      }
    }
    g.restore();

    // C. Bottom-Left 3D Perspective Receding Dot Plane
    g.save();
    g.fillStyle = '#ffffff';
    g.globalAlpha = isMap ? 0.15 : 0.20;
    const rowsP = 11, colsP = 16;
    const ox = -18, oy = h + 12;
    for (let r = 0; r < rowsP; r++) {
      const v = r / (rowsP - 1);
      const persp = 1 - v * 0.62;
      const py = oy - v * (h * 0.30) - v * v * 28;
      for (let c = 0; c < colsP; c++) {
        const u = c / (colsP - 1);
        const px = ox + (u * 380 + v * 120) * persp;
        const fade = (1 - u * 0.85) * (1 - v * 0.68);
        const rad = Math.max(0, fade * 6.8 * persp);
        if (rad >= 1.1) {
          g.beginPath();
          g.arc(px, py, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.restore();

    // D. Top-Right Tilted Diamond Halftone Cluster
    g.save();
    g.translate(w * (isMap ? 0.88 : 0.86), h * 0.18);
    g.rotate(0.46);
    g.fillStyle = '#ffffff';
    g.globalAlpha = isMap ? 0.16 : 0.21;
    for (let row = -5; row <= 5; row++) {
      for (let col = -5; col <= 5; col++) {
        const d = Math.hypot(col, row) / 5.4;
        if (d >= 1) continue;
        const rad = Math.pow(1 - d, 1.05) * 7.8;
        if (rad >= 1.2) {
          g.beginPath();
          g.arc(col * 17, row * 17, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.restore();
  }

  function getStaticLayer(w, h, pal, mode) {
    const key = `${mode}|${w}x${h}|${pal.ring1}|${pal.star}`;
    const existing = cacheMap[mode];
    if (existing && existing.key === key) return existing.canvas;
    const off = document.createElement('canvas');
    off.width = Math.max(1, w);
    off.height = Math.max(1, h);
    const og = off.getContext('2d');
    renderStaticHalftones(og, w, h, pal, mode);
    cacheMap[mode] = { key, canvas: off };
    return off;
  }

  // Animated playful Concentric Spiral Dot Ring + Swooping Twisted Wave Ribbon
  window.drawCanvasHalftones = function drawCanvasHalftones(g, w, h, pal, timeSec, reduceMotion, mode = 'arena') {
    const staticCanvas = getStaticLayer(w, h, pal, mode);
    g.drawImage(staticCanvas, 0, 0);

    const t = reduceMotion ? 0 : timeSec;
    const isMap = mode === 'map';

    // 1. Slowly rotating Concentric Sunburst Dot Ring
    g.save();
    const rx = isMap ? w * 0.13 : w * 0.88;
    const ry = isMap ? h * 0.78 : h * 0.74;
    g.translate(rx, ry);
    g.rotate(t * 0.08);
    g.fillStyle = '#ffffff';
    g.globalAlpha = isMap ? 0.15 : 0.20;
    const rings = [
      [18, 10, 2.0], [34, 14, 3.1], [54, 18, 4.6], [76, 22, 6.2],
      [100, 24, 7.6], [126, 28, 5.6], [148, 30, 3.0]
    ];
    for (const [rad, cnt, dr] of rings) {
      for (let i = 0; i < cnt; i++) {
        const ang = (Math.PI * 2 * i) / cnt + rad * 0.012;
        g.beginPath();
        g.arc(Math.cos(ang) * rad, Math.sin(ang) * rad, dr, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();

    // 2. Gently undulating Twisted 3D Wave Ribbon of Dots sweeping across the edge
    g.save();
    const wx = isMap ? w * 0.76 : w * 0.20;
    const wy = isMap ? h * 0.20 : h * 0.84;
    g.translate(wx, wy);
    g.rotate(isMap ? -0.32 : -0.22);
    g.fillStyle = pal.star || '#ffffff';
    g.globalAlpha = isMap ? 0.14 : 0.19;
    const cols = 22, rows = 7;
    const ribbonW = Math.min(460, w * 0.36);
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const x = (u - 0.5) * ribbonW;
      const phase = u * Math.PI * 1.9 + t * 0.55;
      const yc = Math.sin(phase) * 26;
      const twist = Math.cos(u * Math.PI * 1.45 - 0.3 + t * 0.35);
      const spread = 5 + Math.abs(twist) * 40;
      for (let j = 0; j < rows; j++) {
        const v = (j / (rows - 1)) * 2 - 1;
        const y = yc + v * spread;
        const edge = 1 - Math.abs(v) * 0.7;
        const rad = (1.3 + (0.45 + 0.55 * Math.abs(twist)) * 3.8) * edge;
        if (rad >= 1.1) {
          g.beginPath();
          g.arc(x, y, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.restore();
  };
})();
