import * as THREE from 'three';
import {
  Fuselage,
  Wing,
  mirrorX,
  transformed,
  roundedBox,
  tubeGeo,
  scatterGeo,
  strutGeo,
} from './hypercarGeometry';
import { buildHoverPods, HeroBucket, HeroSink } from './phantomHero';

export const VALKYRIE_POD_SPOTS: [number, number][] = [
  [-1.08, 1.25],
  [1.08, 1.25],
  [-1.16, -1.35],
  [1.16, -1.35],
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/** Smooth vertical plate described by (z, y) control points; thickness runs along X, centred on x = 0. */
export function plate(points: [number, number][], depth: number, bevel = 0.01): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  shape.splineThru(points.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * VALKYRIE-X flagship GT: pearl-white body, deep-cobalt sidepods and wings, ice-cyan light.
 * Same colour roles as before; every large surface is a spline-lofted skin.
 */
export function buildValkyrieHero(sink: HeroSink): void {
  const add = (b: HeroBucket, g: THREE.BufferGeometry, uv: 'box' | 'keep' = 'box') => sink.add(b, g, uv);
  const both = (b: HeroBucket, g: THREE.BufferGeometry, uv: 'box' | 'keep' = 'box') => {
    add(b, mirrorX(g), uv);
    add(b, g, uv);
  };

  const rivetMats: THREE.Matrix4[] = [];
  const boltMats: THREE.Matrix4[] = [];
  const _q = new THREE.Quaternion();
  const stamp = (list: THREE.Matrix4[], p: THREE.Vector3, n: THREE.Vector3, s = 1) => {
    _q.setFromUnitVectors(UP, n);
    list.push(new THREE.Matrix4().compose(p, _q, new THREE.Vector3(s, s, s)));
  };

  // =============================================================================================
  // 1. MONOCOQUE (pearl white clearcoat)
  // =============================================================================================
  const hull = new Fuselage(
    [
      { z: -2.4, hw: 0.6, yTop: 0.3, yMid: 0.1, yBot: -0.12, nTop: 2.8, nBot: 3.6 },
      { z: -1.8, hw: 0.7, yTop: 0.42, yMid: 0.14, yBot: -0.14 },
      { z: -1.18, hw: 0.72, yTop: 0.46, yMid: 0.15, yBot: -0.15 },
      { z: -0.3, hw: 0.72, yTop: 0.38, yMid: 0.13, yBot: -0.15 },
      { z: 0.4, hw: 0.7, yTop: 0.36, yMid: 0.12, yBot: -0.15 },
      { z: 1.38, hw: 0.48, yTop: 0.27, yMid: 0.08, yBot: -0.14 },
      { z: 2.15, hw: 0.26, yTop: 0.16, yMid: 0.04, yBot: -0.13 },
      { z: 2.68, hw: 0.06, yTop: 0.06, yMid: 0.0, yBot: -0.09 },
    ],
    { rows: 200, cols: 88 }
  );
  add('hull', hull.geometry());

  // shut lines + rivets
  [-1.95, -1.4, -0.9, 0.55, 1.0, 1.45].forEach((z) => {
    add('carbon', hull.patch(z - 0.006, z + 0.006, -0.62, 1.0, 0.004, 1, 24), 'keep');
    add('carbon', hull.patch(z - 0.006, z + 0.006, Math.PI - 1.0, Math.PI + 0.62, 0.004, 1, 24), 'keep');
    for (let k = 0; k < 14; k++) {
      const phi = -0.55 + (k / 13) * 1.5;
      [phi, Math.PI - phi].forEach((ph) => {
        stamp(rivetMats, hull.point(z + 0.03, ph, 0.002), hull.normal(z + 0.03, ph));
      });
    }
  });
  [0.62, Math.PI - 0.62].forEach((phi) =>
    add('carbon', hull.patch(-2.3, 1.9, phi - 0.006, phi + 0.006, 0.004, 90, 1), 'keep')
  );

  // cobalt GT racing stripes (twin) from the nose to the windscreen and over the rear deck
  [-1, 1].forEach((s) => {
    const c = Math.PI / 2 + s * 0.2;
    add('secondary', hull.patch(1.05, 2.62, c - 0.07, c + 0.07, 0.006, 48, 2), 'keep');
    add('secondary', hull.patch(-2.36, -1.3, c - 0.07, c + 0.07, 0.006, 32, 2), 'keep');
  });

  // cyan light blades along the flanks
  (
    [
      [-2.15, -1.6],
      [-1.5, -0.8],
      [-0.7, 0.1],
      [0.25, 0.85],
      [1.0, 1.6],
    ] as [number, number][]
  ).forEach(([z0, z1]) => {
    [0.2, Math.PI - 0.2].forEach((phi) =>
      add('accentGlow', hull.patch(z0, z1, phi - 0.045, phi + 0.045, 0.007, 20, 1), 'keep')
    );
  });

  // dark cockpit floor under the glass
  add('cockpitInterior', hull.patch(-1.0, 0.95, Math.PI / 2 - 0.95, Math.PI / 2 + 0.95, 0.004, 40, 14), 'keep');

  // =============================================================================================
  // 2. FRONT FENDERS + NOSE
  // =============================================================================================
  const fender = new Fuselage(
    [
      { cx: 0.74, z: 0.95, hw: 0.08, yTop: 0.26, yMid: 0.12, yBot: -0.1, nTop: 2.6, nBot: 3.2 },
      { cx: 0.74, z: 1.35, hw: 0.22, yTop: 0.27, yMid: 0.1, yBot: -0.11 },
      { cx: 0.74, z: 2.15, hw: 0.18, yTop: 0.15, yMid: 0.05, yBot: -0.11 },
      { cx: 0.7, z: 2.52, hw: 0.05, yTop: 0.05, yMid: 0.01, yBot: -0.09 },
    ],
    { rows: 110, cols: 52 }
  );
  both('hull', fender.geometry());

  [1, -1].forEach((s) => {
    const sx = (v: THREE.Vector3) => (s === 1 ? v : V(-v.x, v.y, v.z));
    const sn = sx;
    // fender gill slats
    for (let k = 0; k < 4; k++) {
      const z = 1.2 + k * 0.14;
      const p = sx(fender.point(z, Math.PI / 2, 0.005));
      const slat = roundedBox(0.2, 0.014, 0.045, 0.006, 2);
      add('titanium', transformed(slat, p.x, p.y, p.z, -0.1, 0, 0));
      slat.dispose();
    }
    // nose radiator duct (carbon recess with cyan edge)
    const duct = roundedBox(0.3, 0.1, 0.34, 0.03, 3);
    add('carbon', transformed(duct, s * 0.5, 0.03, 2.3));
    duct.dispose();
    // projector headlamps + DRL blade
    const hous = new THREE.CylinderGeometry(0.06, 0.072, 0.07, 28);
    hous.rotateX(Math.PI / 2 - 0.15);
    add('titanium', transformed(hous, s * 0.66, 0.1, 2.08, 0, s * -0.3, 0));
    hous.dispose();
    const lens = new THREE.SphereGeometry(0.046, 20, 12);
    add('headlight', transformed(lens, s * 0.675, 0.105, 2.115, 0, 0, 0, 1, 1, 0.55));
    lens.dispose();
    const drl = roundedBox(0.36, 0.034, 0.06, 0.012, 2);
    add('headlight', transformed(drl, s * 0.62, 0.16, 2.02, 0.16, s * -0.32, s * -0.1));
    drl.dispose();
    // bolts on the fender top
    for (let k = 0; k < 5; k++) {
      const z = 1.15 + k * 0.2;
      stamp(boltMats, sx(fender.point(z, 0.6, 0.002)), sn(fender.normal(z, 0.6)), 1.2);
    }
  });
  const bridge = roundedBox(0.46, 0.03, 0.06, 0.012, 2);
  add('accentGlow', transformed(bridge, 0, 0.04, 2.62));
  bridge.dispose();
  const hoodNaca = roundedBox(0.4, 0.03, 0.42, 0.012, 2);
  add('carbon', transformed(hoodNaca, 0, 0.22, 1.56, 0.14, 0, 0));
  hoodNaca.dispose();

  // splitter + canards
  const splitter = new Wing(
    [
      { x: 0.0, y: -0.175, zLead: 2.74, zTrail: 1.48, thick: 0.05 },
      { x: 0.62, y: -0.165, zLead: 2.62, zTrail: 1.54, thick: 0.045 },
      { x: 0.96, y: -0.13, zLead: 2.4, zTrail: 1.62, thick: 0.04 },
    ],
    { spanRows: 14, chordPts: 22, rootCap: false }
  );
  both('carbon', splitter.geometry());
  const canardLow = new Wing(
    [
      { x: 0.74, y: -0.02, zLead: 2.0, zTrail: 1.24, thick: 0.075 },
      { x: 1.1, y: 0.01, zLead: 1.84, zTrail: 1.18, thick: 0.058 },
      { x: 1.42, y: 0.04, zLead: 1.66, zTrail: 1.12, thick: 0.044 },
    ],
    { spanRows: 12, chordPts: 22 }
  );
  both('secondary', canardLow.geometry());
  const canardHigh = new Wing(
    [
      { x: 0.8, y: 0.09, zLead: 1.72, zTrail: 1.28, thick: 0.046 },
      { x: 1.38, y: 0.13, zLead: 1.54, zTrail: 1.16, thick: 0.036 },
    ],
    { spanRows: 10, chordPts: 18 }
  );
  both('carbon', canardHigh.geometry());
  const canardRail: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const p = canardLow.point((i / 8) * 2, 0.0, 0);
    canardRail.push([p.x, p.y, p.z + 0.016]);
  }
  both('accentGlow', tubeGeo(canardRail, 0.015, 40, 6));
  const canEnd = plate(
    [
      [1.06, -0.04],
      [1.68, -0.02],
      [1.58, 0.2],
      [1.1, 0.18],
    ],
    0.042,
    0.012
  );
  both('carbon', transformed(canEnd, 1.44, 0, 0));
  canEnd.dispose();

  // =============================================================================================
  // 3. SIDEPODS (deep cobalt) + INTAKES
  // =============================================================================================
  const sidepod = new Fuselage(
    [
      { cx: 0.9, z: -1.9, hw: 0.1, yTop: 0.24, yMid: 0.1, yBot: -0.08, nTop: 2.5, nBot: 3 },
      { cx: 0.9, z: -0.55, hw: 0.2, yTop: 0.27, yMid: 0.1, yBot: -0.08 },
      { cx: 0.9, z: 0.78, hw: 0.2, yTop: 0.25, yMid: 0.1, yBot: -0.08 },
      { cx: 0.9, z: 1.15, hw: 0.14, yTop: 0.18, yMid: 0.07, yBot: -0.07 },
    ],
    { rows: 120, cols: 52 }
  );
  both('secondary', sidepod.geometry());

  [1, -1].forEach((s) => {
    const cx = s * 0.9;
    // oval intake: titanium lip, carbon throat, three vertical vanes
    const lip = new THREE.TorusGeometry(0.108, 0.02, 12, 40);
    lip.scale(1, 0.95, 1);
    add('titanium', transformed(lip, cx, 0.1, 1.165));
    lip.dispose();
    const throat = new THREE.CircleGeometry(0.1, 40);
    throat.scale(1, 0.95, 1);
    add('carbon', transformed(throat, cx, 0.1, 1.168));
    throat.dispose();
    [-0.05, 0, 0.05].forEach((dx) => {
      const vane = roundedBox(0.012, 0.17, 0.05, 0.005, 1);
      add('titanium', transformed(vane, cx + dx, 0.1, 1.185));
      vane.dispose();
    });
    // bargeboard + exhaust gill + skirt light rail
    const barge = roundedBox(0.04, 0.22, 0.72, 0.016, 3);
    add('carbon', transformed(barge, s * 1.12, 0.01, 0.56, 0, s * 0.08, 0));
    barge.dispose();
    for (let k = 0; k < 5; k++) {
      const g = roundedBox(0.05, 0.024, 0.05, 0.008, 1);
      add('accentGlow', transformed(g, s * 1.1, 0.1 + k * 0.001, -0.5 - k * 0.1));
      g.dispose();
    }
    const skirt: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const z = 0.86 - (i / 10) * 2.3;
      skirt.push([s * 1.09, -0.065, z]);
    }
    add('accentGlow', tubeGeo(skirt, 0.018, 50, 6));
    // sidepod roof bolts
    for (let k = 0; k < 7; k++) {
      const z = -1.5 + k * 0.38;
      stamp(boltMats, V(cx, 0.255, z), UP, 1.2);
    }
  });

  // =============================================================================================
  // 4. CANOPY + ROLL CAGE + ROOF SNORKEL
  // =============================================================================================
  const canopy = new Fuselage(
    [
      { z: -1.14, hw: 0.28, yTop: 0.56, yMid: 0.4, yBot: 0.34, nTop: 2.4, nBot: 6 },
      { z: -0.45, hw: 0.43, yTop: 0.71, yMid: 0.47, yBot: 0.34 },
      { z: 0.38, hw: 0.4, yTop: 0.66, yMid: 0.44, yBot: 0.34 },
      { z: 1.06, hw: 0.2, yTop: 0.42, yMid: 0.36, yBot: 0.34 },
    ],
    { rows: 110, cols: 56 }
  );
  add('canopy', canopy.geometry());
  const spine: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const p = canopy.point(-1.1 + (i / 12) * 2.1, Math.PI / 2, 0.008);
    spine.push([p.x, p.y, p.z]);
  }
  add('titanium', tubeGeo(spine, 0.022, 60, 10));
  [0.5, Math.PI - 0.5].forEach((phi) => {
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const p = canopy.point(-1.05 + (i / 12) * 2.0, phi, 0.006);
      rail.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rail, 0.018, 60, 8));
  });
  [-0.5, 0.3].forEach((z) => {
    const rib: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const p = canopy.point(z, 0.2 + (i / 10) * (Math.PI - 0.4), 0.006);
      rib.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rib, 0.014, 40, 8));
  });
  const hoop: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    hoop.push([Math.cos(a) * 0.34, 0.36 + Math.sin(a) * 0.4, -1.16]);
  }
  add('titanium', tubeGeo(hoop, 0.026, 56, 10));

  // roof snorkel (cobalt) with a carbon mouth
  const snorkel = new Fuselage(
    [
      { z: -1.45, hw: 0.09, yTop: 0.55, yMid: 0.5, yBot: 0.42, nTop: 2.4, nBot: 4 },
      { z: -0.95, hw: 0.14, yTop: 0.76, yMid: 0.6, yBot: 0.42 },
      { z: -0.45, hw: 0.13, yTop: 0.82, yMid: 0.66, yBot: 0.48 },
      { z: -0.22, hw: 0.12, yTop: 0.8, yMid: 0.66, yBot: 0.52 },
    ],
    { rows: 70, cols: 40 }
  );
  add('secondary', snorkel.geometry());
  const snorkelMouth = roundedBox(0.2, 0.15, 0.04, 0.02, 2);
  add('carbon', transformed(snorkelMouth, 0, 0.66, -0.21));
  snorkelMouth.dispose();
  const snorkelLip = new THREE.TorusGeometry(0.1, 0.014, 10, 32);
  snorkelLip.scale(1.1, 1.45, 1);
  add('titanium', transformed(snorkelLip, 0, 0.66, -0.2));
  snorkelLip.dispose();

  // =============================================================================================
  // 5. DORSAL FIN + ENGINE COVER + EXHAUST HEADERS
  // =============================================================================================
  const fin = new Wing(
    [
      { x: 0.0, y: 0, zLead: -0.85, zTrail: -2.2, thick: 0.06 },
      { x: 0.12, y: 0, zLead: -1.4, zTrail: -2.22, thick: 0.045 },
      { x: 0.24, y: 0, zLead: -1.94, zTrail: -2.24, thick: 0.03 },
    ],
    { spanRows: 12, chordPts: 22 }
  );
  const finGeo = fin.geometry();
  add('secondary', transformed(finGeo, 0, 0.4, 0, 0, 0, Math.PI / 2));
  finGeo.dispose();
  const spineLight: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = fin.point((i / 8) * 2, 0.6, 0);
    spineLight.push([0, 0.4 + a.x, a.z]);
  }
  add('accentGlow', tubeGeo(spineLight, 0.014, 40, 6));
  const bay = roundedBox(0.66, 0.04, 0.78, 0.016, 3);
  add('carbon', transformed(bay, 0, 0.38, -1.62, 0.14, 0, 0));
  bay.dispose();
  for (let k = 0; k < 6; k++) {
    const z = -1.34 - k * 0.12;
    const slat = roundedBox(0.56, 0.022, 0.055, 0.008, 2);
    add('titanium', transformed(slat, 0, 0.455 - k * 0.012, z, 0.24, 0, 0));
    slat.dispose();
  }
  [1, -1].forEach((s) => {
    const pipe: [number, number, number][] = [
      [s * 0.2, 0.42, -1.35],
      [s * 0.32, 0.36, -1.7],
      [s * 0.4, 0.24, -2.05],
      [s * 0.44, 0.14, -2.34],
    ];
    add('titanium', tubeGeo(pipe, 0.05, 60, 16));
    // heat-wrap bands
    const curve = new THREE.CatmullRomCurve3(pipe.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    for (let k = 0; k < 7; k++) {
      const t = 0.12 + k * 0.12;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const ring = new THREE.TorusGeometry(0.056, 0.011, 8, 20);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan));
      add('carbon', transformed(ring, p.x, p.y, p.z));
      ring.dispose();
    }
  });

  // =============================================================================================
  // 6. TRIPLE-ELEMENT REAR WING ON SWAN-NECK PYLONS (the animated DRS flap is added by the caller)
  // =============================================================================================
  const beam = new Wing(
    [
      { x: 0.0, y: 0.41, zLead: -1.92, zTrail: -2.22, thick: 0.062 },
      { x: 0.45, y: 0.43, zLead: -1.94, zTrail: -2.24, thick: 0.058 },
      { x: 0.94, y: 0.45, zLead: -1.96, zTrail: -2.26, thick: 0.05 },
    ],
    { spanRows: 14, chordPts: 22, rootCap: false }
  );
  both('carbon', beam.geometry());
  const main = new Wing(
    [
      { x: 0.0, y: 0.81, zLead: -1.8, zTrail: -2.22, thick: 0.092, camber: 0.012 },
      { x: 0.62, y: 0.83, zLead: -1.83, zTrail: -2.23, thick: 0.086, camber: 0.012 },
      { x: 1.21, y: 0.85, zLead: -1.88, zTrail: -2.26, thick: 0.072, camber: 0.01 },
    ],
    { spanRows: 16, chordPts: 30, rootCap: false }
  );
  both('carbon', main.geometry());
  const cascade = new Wing(
    [
      { x: 0.0, y: 0.91, zLead: -1.92, zTrail: -2.16, thick: 0.05 },
      { x: 0.6, y: 0.93, zLead: -1.94, zTrail: -2.18, thick: 0.048 },
      { x: 1.2, y: 0.95, zLead: -1.98, zTrail: -2.22, thick: 0.044 },
    ],
    { spanRows: 14, chordPts: 26, rootCap: false }
  );
  both('secondary', cascade.geometry());
  // main-plane wing ribs + slot-gap brackets + trailing light
  [0.3, 0.6, 0.9, 1.2, 1.5, 1.8].forEach((u) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const p = main.point(u, 0.1 + (i / 8) * 0.65, 1, 0.003);
      pts.push([p.x, p.y, p.z]);
    }
    both('titanium', tubeGeo(pts, 0.006, 16, 5));
  });
  [0.34, 0.86].forEach((bx) => {
    both('titanium', strutGeo(V(bx, 0.84, -2.06), V(bx, 0.93, -2.08), 0.016, 10));
  });
  const trim: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const p = main.point((i / 8) * 2, 0.985, 0);
    trim.push([p.x, p.y, p.z - 0.01]);
  }
  both('accentGlow', tubeGeo(trim, 0.013, 40, 6));
  const drsPod = roundedBox(0.16, 0.09, 0.26, 0.03, 3);
  add('titanium', transformed(drsPod, 0, 0.91, -2.16));
  drsPod.dispose();
  const drsGlow = roundedBox(0.1, 0.034, 0.05, 0.012, 2);
  add('accentGlow', transformed(drsGlow, 0, 0.91, -2.31));
  drsGlow.dispose();

  // endplates + swan-neck pylons
  const endA = plate(
    [
      [-2.48, 0.54],
      [-1.76, 0.6],
      [-1.88, 1.09],
      [-2.52, 1.04],
    ],
    0.048,
    0.014
  );
  const endB = plate(
    [
      [-2.44, 0.72],
      [-1.9, 0.76],
      [-1.98, 1.05],
      [-2.48, 1.02],
    ],
    0.028,
    0.008
  );
  both('secondary', transformed(endA, 1.24, 0, 0));
  both('carbon', transformed(endB, 1.28, 0, 0));
  endA.dispose();
  endB.dispose();
  [1, -1].forEach((s) => {
    const glow = roundedBox(0.026, 0.036, 0.44, 0.01, 2);
    add('accentGlow', transformed(glow, s * 1.3, 0.9, -2.2, 0.08, 0, 0));
    glow.dispose();
    const swan: [number, number, number][] = [
      [s * 0.56, 0.3, -1.65],
      [s * 0.6, 0.55, -1.76],
      [s * 0.62, 0.76, -1.86],
      [s * 0.62, 0.92, -2.0],
      [s * 0.62, 0.87, -2.08],
    ];
    add('secondary', tubeGeo(swan, 0.04, 70, 16));
    const clevis = roundedBox(0.11, 0.08, 0.34, 0.02, 3);
    add('titanium', transformed(clevis, s * 0.62, 0.88, -2.02));
    clevis.dispose();
  });

  // =============================================================================================
  // 7. UNDERBODY, DIFFUSER, TAIL
  // =============================================================================================
  const floorShape = new THREE.Shape();
  const fp: [number, number][] = [
    [0, 2.62],
    [0.5, 2.1],
    [0.9, 1.3],
    [0.98, 0.2],
    [0.96, -1.0],
    [0.9, -1.9],
    [0.72, -2.3],
    [-0.72, -2.3],
    [-0.9, -1.9],
    [-0.96, -1.0],
    [-0.98, 0.2],
    [-0.9, 1.3],
    [-0.5, 2.1],
  ];
  fp.forEach(([x, z], i) => (i === 0 ? floorShape.moveTo(x, -z) : floorShape.lineTo(x, -z)));
  floorShape.closePath();
  const floor = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, -0.18, 0);
  add('carbon', floor);

  const diff = roundedBox(1.6, 0.06, 0.48, 0.02, 3);
  add('carbon', transformed(diff, 0, -0.125, -2.28, 0.16, 0, 0));
  diff.dispose();
  [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72].forEach((x, i) => {
    const st = roundedBox(0.035, 0.18, 0.44, 0.012, 2);
    add(i === 0 || i === 6 ? 'titanium' : 'carbon', transformed(st, x, -0.09, -2.31));
    st.dispose();
  });
  // segmented tail light bar + rain light + bezels
  for (let k = 0; k < 18; k++) {
    const seg = roundedBox(0.075, 0.058, 0.05, 0.016, 2);
    add('tailLight', transformed(seg, -0.78 + k * 0.0917, 0.2, -2.455));
    seg.dispose();
  }
  const rain = roundedBox(0.12, 0.11, 0.06, 0.02, 2);
  add('tailLight', transformed(rain, 0, 0.02, -2.47));
  rain.dispose();
  [-0.62, 0.62].forEach((tx) => {
    const bez = new THREE.TorusGeometry(0.155, 0.026, 12, 36);
    add('titanium', transformed(bez, tx, 0.2, -2.46));
    bez.dispose();
  });

  // =============================================================================================
  // 8. HOVER PODS + STAMPED HARDWARE
  // =============================================================================================
  buildHoverPods(add, hull, VALKYRIE_POD_SPOTS, boltMats);

  const boltT = new THREE.CylinderGeometry(0.018, 0.02, 0.024, 6);
  add('titanium', scatterGeo(boltT, boltMats), 'keep');
  boltT.dispose();
  const rivet = new THREE.CylinderGeometry(0.0085, 0.0095, 0.007, 8);
  add('titanium', scatterGeo(rivet, rivetMats), 'keep');
  rivet.dispose();
}
