// === NON-EUCLIDEAN MACRO-TOPOLOGIES (ARCHITECTURAL SCAFFOLDS) ===
// Registered via MapPieceRegistry.registerMacro() so new sector silhouettes
// can be added later without modifying the generator core or existing macros.

// MACRO 1: FRACTURED ASTROLABE (Sector 1+) — Staggered clockwork arms + broken orbital arcs
MapPieceRegistry.registerMacro({
  id: 'astrolabe_web',
  name: 'Fractured Astrolabe',
  subtitle: 'Broken Clockwork Web',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.5 : s <= 3 ? 1.1 : 0.8),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const armCount = Math.min(7, 2 + sector); // S1: 3, S2: 4, S3: 5, S4: 6, S5+: 7
    const baseRot = Math.random() * Math.PI * 2;
    const bossArmIdx = Math.floor(Math.random() * armCount);
    const mounts = [];
    const entries = [];
    const blueprintRings = [];
    const blueprintAxes = [];

    for (let i = 0; i < armCount; i++) {
      const jitter = (Math.random() - 0.5) * 0.14;
      const angle = baseRot + (i * Math.PI * 2) / armCount + jitter;
      // Stagger arm lengths slightly for broken-clockwork asymmetry!
      const dist = (i % 2 === 0 ? 128 : 158) + Math.min(28, (sector - 1) * 8);
      const entry = ctx.placeRel(origin, angle, dist, 0, i === bossArmIdx ? 'standard' : 'any', 1, {
        isHub: sector >= 2 && i !== bossArmIdx
      });
      ctx.connect(origin.id, entry.id, { style: 'normal' });
      entries.push({ node: entry, angle, isBossArm: i === bossArmIdx });
      blueprintAxes.push(angle);
      mounts.push({
        node: entry,
        angle,
        tier: 1,
        isBossMount: i === bossArmIdx,
        priority: i === bossArmIdx ? 10 : 5
      });
    }

    blueprintRings.push({ cx: 0, cy: 0, r: 142 + Math.min(28, (sector - 1) * 8) });
    if (sector >= 2) blueprintRings.push({ cx: 0, cy: 0, r: 340 + sector * 34 });

    // Fractured orbital arcs linking selected adjacent arms (leave at least 1 deliberate break!)
    const arcLinks = Math.max(1, Math.min(armCount - 1, sector));
    for (let k = 0; k < arcLinks; k++) {
      const a = entries[k];
      const b = entries[(k + 1) % armCount];
      if (a && b) {
        ctx.connect(a.node.id, b.node.id, { style: 'arc', curve: 0.22 * (k % 2 === 0 ? 1 : -1) });
      }
    }

    return { mounts, blueprintRings, blueprintAxes };
  }
});

// MACRO 2: JANUS SPINE (Sector 1+) — Totemic braided twin-spine with alternating lateral ribs!
MapPieceRegistry.registerMacro({
  id: 'janus_spine',
  name: 'Janus Spine',
  subtitle: 'Braided Axis Labyrinth',
  minSector: 1,
  weight: (s) => (s === 1 ? 1.3 : s <= 3 ? 1.15 : 0.85),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const axisAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    const perp = axisAngle + Math.PI / 2;
    const mounts = [];
    const blueprintAxes = [axisAngle, axisAngle + Math.PI];
    const blueprintRings = [{ cx: 0, cy: 0, r: 150 }];

    const pairs = Math.min(3, Math.max(1, Math.floor((sector + 1) / 2)));
    let prevL = origin;
    let prevR = origin;

    // South counter-arm off Origin
    const southRoot = ctx.placeRel(origin, axisAngle + Math.PI, 126, 0, 'any', 1);
    ctx.connect(origin.id, southRoot.id);
    mounts.push({ node: southRoot, angle: axisAngle + Math.PI, tier: 1, priority: 4 });

    for (let p = 1; p <= pairs; p++) {
      const fwd = p * 124;
      const spread = 68 + (p % 2) * 18;
      const nL = ctx.placeRel(origin, axisAngle, fwd,  spread, p === 1 ? 'standard' : 'anomaly', p);
      const nR = ctx.placeRel(origin, axisAngle, fwd, -spread, p === 1 ? 'surge' : 'any', p);
      if (p === 1) {
        ctx.connect(origin.id, nL.id, { style: 'arc', curve: -0.15 });
        ctx.connect(origin.id, nR.id, { style: 'arc', curve: 0.15 });
      } else {
        // Non-Euclidean Möbius crossover along the central spine!
        ctx.connect(prevL.id, nR.id, { style: 'overpass' });
        ctx.connect(prevR.id, nL.id, { style: 'overpass' });
        ctx.connect(prevL.id, nL.id, { style: 'arc', curve: -0.16 });
        ctx.connect(prevR.id, nR.id, { style: 'arc', curve: 0.16 });
      }
      mounts.push({ node: nL, angle: perp - 0.12, tier: 1, priority: 5 });
      mounts.push({ node: nR, angle: perp + Math.PI + 0.12, tier: 1, priority: 5 });
      prevL = nL;
      prevR = nR;
    }

    // Crown keystone at top of spine -> Boss Sanctum!
    const crown = ctx.placeRel(origin, axisAngle, (pairs + 1) * 116, 0, 'surge', pairs + 1, { isHub: true });
    ctx.connect(prevL.id, crown.id);
    ctx.connect(prevR.id, crown.id);
    if (pairs === 1) {
      ctx.addLoop([origin.id, prevL.id, crown.id, prevR.id]);
    } else {
      ctx.addLoop([prevL.id, crown.id, prevR.id]);
    }
    mounts.push({ node: crown, angle: axisAngle, tier: 2, isBossMount: true, priority: 10 });

    if (sector >= 2) {
      mounts.push({ node: southRoot, angle: perp + 0.45, tier: 1, priority: 3 });
      mounts.push({ node: southRoot, angle: perp + Math.PI - 0.45, tier: 1, priority: 3 });
    }

    return { mounts, blueprintRings, blueprintAxes };
  }
});

// MACRO 3: SHATTERED ORRERY (Sector 2+) — Eccentric stepped ring with Escher radius-jump!
MapPieceRegistry.registerMacro({
  id: 'shattered_orrery',
  name: 'Shattered Orrery',
  subtitle: 'Stepped Orbital Paradox',
  minSector: 2,
  weight: (s) => (s >= 2 ? 1.4 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const ringNodesCount = Math.min(8, 4 + Math.floor(sector * 0.8)); // S2:5, S3:6, S4:7, S5+:8
    const baseRot = Math.random() * Math.PI * 2;
    const rInner = 136;
    const rOuter = 202; // Abrupt Escher radius step halfway around the ring!
    const ringNodes = [];
    const mounts = [];
    const blueprintRings = [
      { cx: 0, cy: 0, r: rInner },
      { cx: 0, cy: 0, r: rOuter },
      { cx: 0, cy: 0, r: rOuter + 210 }
    ];
    const blueprintAxes = [];

    const splitHalf = Math.ceil(ringNodesCount / 2);
    for (let i = 0; i < ringNodesCount; i++) {
      const a = baseRot + (i * Math.PI * 2) / ringNodesCount;
      const rad = i < splitHalf ? rInner : rOuter;
      const n = ctx.addNodeAt(
        Math.cos(a) * rad,
        Math.sin(a) * rad,
        i % 3 === 0 ? 'standard' : (i % 2 === 0 ? 'surge' : 'anomaly'),
        1,
        { isHub: i % 2 === 0 }
      );
      ringNodes.push({ node: n, angle: a, rad });
      blueprintAxes.push(a);
    }

    // Connect Origin via 3 asymmetric spokes to the shattered ring
    const spokeStep = Math.max(2, Math.floor(ringNodesCount / 3));
    for (let i = 0; i < ringNodesCount; i += spokeStep) {
      ctx.connect(origin.id, ringNodes[i].node.id);
    }
    if (ctx.degree(origin.id) < 2) ctx.connect(origin.id, ringNodes[1].node.id);

    // Connect orbital ring with curved arcs + slanted overpass step where inner meets outer!
    for (let i = 0; i < ringNodesCount; i++) {
      const cur = ringNodes[i];
      const nxt = ringNodes[(i + 1) % ringNodesCount];
      const radiusJump = Math.abs(cur.rad - nxt.rad) > 20;
      ctx.connect(cur.node.id, nxt.node.id, {
        style: radiusJump ? 'overpass' : 'arc',
        curve: radiusJump ? 0 : 0.16
      });
    }

    if (ringNodesCount >= 6) {
      ctx.connect(ringNodes[1].node.id, ringNodes[4].node.id, { style: 'overpass' });
    }

    const bossIdx = ringNodesCount - 1;
    ringNodes.forEach((rn, i) => {
      mounts.push({
        node: rn.node,
        angle: rn.angle,
        tier: 1,
        isBossMount: i === bossIdx,
        priority: i === bossIdx ? 10 : 5
      });
    });

    return { mounts, blueprintRings, blueprintAxes };
  }
});

// MACRO 4: KLEIN NAUTILUS (Sector 3+) — Logarithmic spiral arms folding back inside themselves!
MapPieceRegistry.registerMacro({
  id: 'klein_nautilus',
  name: 'Klein Nautilus',
  subtitle: 'Self-Folding Spiral Web',
  minSector: 3,
  weight: (s) => (s >= 3 ? 1.55 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const armCount = sector >= 5 ? 3 : 2;
    const stepsPerArm = Math.min(5, 2 + Math.floor(sector * 0.55));
    const baseRot = Math.random() * Math.PI * 2;
    const spinDir = Math.random() < 0.5 ? 1 : -1;
    const arms = [];
    const mounts = [];
    const blueprintRings = [];
    const blueprintAxes = [];

    for (let a = 0; a < armCount; a++) {
      const armStart = baseRot + (a * Math.PI * 2) / armCount;
      blueprintAxes.push(armStart);
      const chain = [];
      let prev = origin;
      for (let step = 1; step <= stepsPerArm; step++) {
        const theta = armStart + spinDir * step * 0.68;
        const rad = 112 + step * 96;
        const n = ctx.addNodeAt(
          Math.cos(theta) * rad,
          Math.sin(theta) * rad,
          step === 1 ? 'standard' : (step % 2 === 0 ? 'anomaly' : 'surge'),
          step,
          { isHub: step === 2 }
        );
        ctx.connect(prev.id, n.id, { style: 'arc', curve: 0.2 * spinDir });
        chain.push({ node: n, theta, rad, step });
        if (step < stepsPerArm) {
          mounts.push({ node: n, angle: theta + 0.35 * spinDir, tier: step, priority: 5 });
        }
        prev = n;
      }
      arms.push(chain);
    }

    for (let step = 1; step <= stepsPerArm; step++) {
      blueprintRings.push({ cx: 0, cy: 0, r: 112 + step * 96 });
    }

    // Cross-arm non-planar overpass bridges tying the spirals together!
    for (let a = 0; a < armCount; a++) {
      const curArm = arms[a];
      const nextArm = arms[(a + 1) % armCount];
      if (curArm[0] && nextArm[1]) {
        ctx.connect(curArm[0].node.id, nextArm[1].node.id, { style: 'overpass' });
      }
      if (curArm.length >= 3 && nextArm.length >= 3) {
        ctx.connect(curArm[1].node.id, nextArm[2].node.id, { style: 'arc', curve: 0.22 * spinDir });
      }
    }

    arms.forEach((chain, idx) => {
      const tip = chain[chain.length - 1];
      mounts.push({
        node: tip.node,
        angle: tip.theta + 0.4 * spinDir,
        tier: stepsPerArm,
        isBossMount: idx === 0,
        priority: idx === 0 ? 10 : 6
      });
      if (idx > 0) ctx.priorityFoldSockets.push(tip.node);
      if (chain[0]) ctx.priorityFoldSockets.push(chain[0].node);
    });

    return { mounts, blueprintRings, blueprintAxes };
  }
});

// MACRO 5: TESSERACT CITADEL (Sector 3+) — Nested 4D hypercube projection!
MapPieceRegistry.registerMacro({
  id: 'tesseract_citadel',
  name: 'Tesseract Citadel',
  subtitle: '4D Hypercube Projection',
  minSector: 3,
  weight: (s) => (s >= 3 ? 1.5 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const rot = Math.random() * Math.PI * 2;
    const rInner = 124;
    const rOuter = 266 + Math.min(64, (sector - 3) * 22);
    const inner = [];
    const outer = [];
    const mounts = [];
    const blueprintRings = [
      { cx: 0, cy: 0, r: rInner },
      { cx: 0, cy: 0, r: rOuter }
    ];
    const blueprintAxes = [];

    for (let i = 0; i < 4; i++) {
      const aIn = rot + (i * Math.PI) / 2;
      const aOut = rot + (i * Math.PI) / 2 + Math.PI / 4 + 0.08;
      blueprintAxes.push(aIn, aOut);
      const nIn = ctx.addNodeAt(Math.cos(aIn) * rInner, Math.sin(aIn) * rInner, i % 2 === 0 ? 'standard' : 'anomaly', 1);
      const nOut = ctx.addNodeAt(Math.cos(aOut) * rOuter, Math.sin(aOut) * rOuter, i % 2 === 0 ? 'surge' : 'any', 2, { isHub: true });
      inner.push({ node: nIn, angle: aIn });
      outer.push({ node: nOut, angle: aOut });
    }

    ctx.connect(origin.id, inner[0].node.id);
    ctx.connect(origin.id, inner[2].node.id);
    for (let i = 0; i < 4; i++) {
      ctx.connect(inner[i].node.id, inner[(i + 1) % 4].node.id);
      ctx.connect(outer[i].node.id, outer[(i + 1) % 4].node.id, { style: 'arc', curve: 0.14 });
      ctx.connect(inner[i].node.id, outer[i].node.id);
      if (i % 2 === 0) {
        ctx.connect(inner[i].node.id, outer[(i + 1) % 4].node.id, { style: 'overpass' });
      }
    }

    ctx.addLoop(inner.map(x => x.node.id));

    const bossCorner = Math.floor(Math.random() * 4);
    outer.forEach((o, i) => {
      mounts.push({
        node: o.node,
        angle: o.angle,
        tier: 2,
        isBossMount: i === bossCorner,
        priority: i === bossCorner ? 10 : 6
      });
      if (i !== bossCorner) {
        mounts.push({ node: o.node, angle: o.angle + 0.72, tier: 2, priority: 4 });
        mounts.push({ node: o.node, angle: o.angle - 0.72, tier: 2, priority: 4 });
      }
    });

    return { mounts, blueprintRings, blueprintAxes };
  }
});

// MACRO 6: POINCARE MANDALA (Sector 4+) — Grand multi-ring skill-tree nightmare!
MapPieceRegistry.registerMacro({
  id: 'hyperbolic_mandala',
  name: 'Poincare Mandala',
  subtitle: 'Hyperbolic Grand Web',
  minSector: 4,
  weight: (s) => (s >= 4 ? 1.85 : 0),
  buildSkeleton(ctx, budget, sector) {
    const origin = ctx.origin;
    const spokes = Math.min(8, 4 + Math.floor(sector * 0.5));
    const rot = Math.random() * Math.PI * 2;
    const r1 = 134;
    const r2 = 286;
    const ring1 = [];
    const ring2 = [];
    const mounts = [];
    const blueprintRings = [
      { cx: 0, cy: 0, r: r1 },
      { cx: 0, cy: 0, r: r2 },
      { cx: 0, cy: 0, r: r2 + 230 }
    ];
    const blueprintAxes = [];

    for (let i = 0; i < spokes; i++) {
      const a1 = rot + (i * Math.PI * 2) / spokes;
      const a2 = a1 + (i % 2 === 0 ? 0.22 : -0.14);
      blueprintAxes.push(a1);
      const n1 = ctx.addNodeAt(Math.cos(a1) * r1, Math.sin(a1) * r1, i % 2 === 0 ? 'standard' : 'anomaly', 1);
      const n2 = ctx.addNodeAt(Math.cos(a2) * r2, Math.sin(a2) * r2, i % 3 === 0 ? 'curse' : 'surge', 2, { isHub: true });
      ring1.push({ node: n1, angle: a1 });
      ring2.push({ node: n2, angle: a2 });

      if (i % 2 === 0) ctx.connect(origin.id, n1.id);
      ctx.connect(n1.id, n2.id, { style: 'arc', curve: 0.14 * (i % 2 === 0 ? 1 : -1) });
    }

    for (let i = 0; i < spokes; i++) {
      ctx.connect(ring1[i].node.id, ring1[(i + 1) % spokes].node.id, { style: 'arc', curve: 0.15 });
      if (i % 2 === 0) {
        ctx.connect(ring2[i].node.id, ring2[(i + 1) % spokes].node.id, { style: 'arc', curve: 0.22 });
      } else {
        ctx.connect(ring1[i].node.id, ring2[(i + 1) % spokes].node.id, { style: 'overpass' });
      }
    }

    const bossIdx = Math.floor(Math.random() * spokes);
    ring2.forEach((rn, i) => {
      mounts.push({
        node: rn.node,
        angle: rn.angle,
        tier: 2,
        isBossMount: i === bossIdx,
        priority: i === bossIdx ? 10 : 6
      });
      if (i !== bossIdx) {
        mounts.push({ node: rn.node, angle: rn.angle + 0.52, tier: 2, priority: 4 });
        mounts.push({ node: rn.node, angle: rn.angle - 0.52, tier: 2, priority: 4 });
      }
    });

    return { mounts, blueprintRings, blueprintAxes };
  }
});
