import * as THREE from 'three';
import {
  Fuselage,
  Wing,
  mirrorX,
  transformed,
  roundedBox,
  tubeGeo,
  fanGeo,
  scatterGeo,
  strutGeo,
  springBetween,
} from './hypercarGeometry';

export type HeroBucket =
  | 'hull'
  | 'secondary'
  | 'carbon'
  | 'titanium'
  | 'cockpitInterior'
  | 'canopy'
  | 'accentGlow'
  | 'headlight'
  | 'tailLight';

export interface HeroSink {
  /** Push finished model-space geometry into a material bucket. The sink takes ownership (disposes the source). */
  add(bucket: HeroBucket, geo: THREE.BufferGeometry, uv?: 'box' | 'keep'): void;
}

export const PHANTOM_POD_SPOTS: [number, number][] = [
  [-1.38, 0.75],
  [1.38, 0.75],
  [-1.08, -1.4],
  [1.08, -1.4],
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * PHANTOM-V flagship: every surface is a spline-lofted, tessellated skin (no flat boxes for the main shapes),
 * with panel shut lines, rivets, louvers, suspension springs and fan-faced intakes layered on top.
 * Colour roles are unchanged: hull = crimson, secondary = pearl white, carbon, titanium, ice-cyan glow.
 */
export function buildPhantomHero(sink: HeroSink): void {
  const add = (b: HeroBucket, g: THREE.BufferGeometry, uv: 'box' | 'keep' = 'box') => sink.add(b, g, uv);
  const both = (b: HeroBucket, g: THREE.BufferGeometry, uv: 'box' | 'keep' = 'box') => {
    add(b, mirrorX(g), uv);
    add(b, g, uv);
  };

  const rivetMats: THREE.Matrix4[] = [];
  const boltMats: THREE.Matrix4[] = [];
  const _q = new THREE.Quaternion();
  const _one = new THREE.Vector3(1, 1, 1);
  const stamp = (list: THREE.Matrix4[], p: THREE.Vector3, n: THREE.Vector3, s = 1) => {
    _q.setFromUnitVectors(UP, n);
    list.push(new THREE.Matrix4().compose(p, _q, _one.clone().multiplyScalar(s)));
  };

  // =============================================================================================
  // 1. FUSELAGE (crimson clearcoat skin)
  // =============================================================================================
  const hull = new Fuselage(
    [
      { z: -2.3, hw: 0.58, yTop: 0.34, yMid: 0.12, yBot: -0.1, nTop: 2.8, nBot: 3.6 },
      { z: -1.75, hw: 0.6, yTop: 0.42, yMid: 0.14, yBot: -0.12 },
      { z: -1.0, hw: 0.63, yTop: 0.44, yMid: 0.15, yBot: -0.13 },
      { z: -0.4, hw: 0.64, yTop: 0.36, yMid: 0.14, yBot: -0.14 },
      { z: 0.3, hw: 0.62, yTop: 0.34, yMid: 0.13, yBot: -0.14 },
      { z: 0.9, hw: 0.54, yTop: 0.34, yMid: 0.11, yBot: -0.13 },
      { z: 1.45, hw: 0.36, yTop: 0.24, yMid: 0.08, yBot: -0.12 },
      { z: 2.0, hw: 0.17, yTop: 0.13, yMid: 0.04, yBot: -0.1 },
      { z: 2.46, hw: 0.03, yTop: 0.05, yMid: 0.02, yBot: -0.05 },
    ],
    { rows: 190, cols: 84 }
  );
  add('hull', hull.geometry());

  // Panel shut lines on both flanks (dark carbon hairlines) + rivets along them
  const shutZ = [-1.95, -1.5, -0.95, 0.5, 0.95, 1.35];
  shutZ.forEach((z) => {
    add('carbon', hull.patch(z - 0.006, z + 0.006, -0.62, 1.0, 0.004, 1, 24), 'keep');
    add('carbon', hull.patch(z - 0.006, z + 0.006, Math.PI - 1.0, Math.PI + 0.62, 0.004, 1, 24), 'keep');
    for (let k = 0; k < 14; k++) {
      const phi = -0.55 + (k / 13) * 1.5;
      [phi, Math.PI - phi].forEach((ph) => {
        const p = hull.point(z + 0.03, ph, 0.002);
        stamp(rivetMats, p, hull.normal(z + 0.03, ph));
      });
    }
  });
  // Longitudinal panel seam along each flank and the keel
  [0.62, Math.PI - 0.62].forEach((phi) =>
    add('carbon', hull.patch(-2.2, 1.7, phi - 0.006, phi + 0.006, 0.004, 80, 1), 'keep')
  );

  // Ice-cyan light blades, broken into segments
  const bladeZ: [number, number][] = [
    [-2.05, -1.55],
    [-1.45, -0.75],
    [-0.65, 0.2],
    [0.3, 0.9],
    [1.0, 1.55],
  ];
  bladeZ.forEach(([z0, z1]) => {
    [0.2, Math.PI - 0.2].forEach((phi) =>
      add('accentGlow', hull.patch(z0, z1, phi - 0.045, phi + 0.045, 0.007, 20, 1), 'keep')
    );
  });

  // Pearl-white nose stripes converging toward the tip, plus a thin crimson-on-white pinstripe
  add('secondary', hull.patch(1.0, 2.4, Math.PI / 2 - 0.2, Math.PI / 2 + 0.2, 0.006, 40, 4), 'keep');
  add('carbon', hull.patch(1.0, 2.4, Math.PI / 2 - 0.012, Math.PI / 2 + 0.012, 0.009, 40, 1), 'keep');

  // Dark cockpit tub visible through the glass
  add('cockpitInterior', hull.patch(-0.72, 1.12, Math.PI / 2 - 0.9, Math.PI / 2 + 0.9, 0.004, 40, 14), 'keep');

  // =============================================================================================
  // 2. CANOPY (glass bubble + frame)
  // =============================================================================================
  const canopy = new Fuselage(
    [
      { z: -0.9, hw: 0.2, yTop: 0.5, yMid: 0.36, yBot: 0.3, nTop: 2.4, nBot: 6 },
      { z: -0.3, hw: 0.33, yTop: 0.74, yMid: 0.46, yBot: 0.3 },
      { z: 0.3, hw: 0.37, yTop: 0.76, yMid: 0.44, yBot: 0.3 },
      { z: 0.85, hw: 0.3, yTop: 0.58, yMid: 0.38, yBot: 0.3 },
      { z: 1.28, hw: 0.08, yTop: 0.36, yMid: 0.32, yBot: 0.3 },
    ],
    { rows: 110, cols: 56 }
  );
  add('canopy', canopy.geometry());

  const spine: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const z = -0.85 + (i / 12) * 2.1;
    const p = canopy.point(z, Math.PI / 2, 0.008);
    spine.push([p.x, p.y, p.z]);
  }
  add('secondary', tubeGeo(spine, 0.03, 60, 10));
  [0.42, Math.PI - 0.42].forEach((phi) => {
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const z = -0.8 + (i / 12) * 2.0;
      const p = canopy.point(z, phi, 0.006);
      rail.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rail, 0.017, 60, 8));
  });
  [-0.35, 0.4, 0.82].forEach((z) => {
    const rib: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const phi = 0.22 + (i / 10) * (Math.PI - 0.44);
      const p = canopy.point(z, phi, 0.006);
      rib.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rib, 0.014, 40, 8));
  });
  // Roll hoop behind the canopy
  const hoop: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    hoop.push([Math.cos(a) * 0.3, 0.34 + Math.sin(a) * 0.46, -0.92]);
  }
  add('titanium', tubeGeo(hoop, 0.026, 56, 10));

  // =============================================================================================
  // 3. SHOULDER NACELLES + ARMOUR SHELLS
  // =============================================================================================
  const nacelle = new Fuselage(
    [
      { cx: 0.8, z: -1.65, hw: 0.1, yTop: 0.33, yMid: 0.26, yBot: 0.08, nTop: 2.5, nBot: 3 },
      { cx: 0.8, z: -0.9, hw: 0.19, yTop: 0.38, yMid: 0.26, yBot: 0.07 },
      { cx: 0.8, z: 0.0, hw: 0.22, yTop: 0.4, yMid: 0.27, yBot: 0.06 },
      { cx: 0.8, z: 0.85, hw: 0.2, yTop: 0.36, yMid: 0.25, yBot: 0.06 },
      { cx: 0.8, z: 1.32, hw: 0.15, yTop: 0.3, yMid: 0.22, yBot: 0.08 },
    ],
    { rows: 120, cols: 56 }
  );
  both('secondary', nacelle.geometry());

  const shell = new Fuselage(
    [
      { cx: 0.8, z: -1.1, hw: 0.12, yTop: 0.42, yMid: 0.36, yBot: 0.28, nTop: 2.8, nBot: 6 },
      { cx: 0.8, z: -0.7, hw: 0.21, yTop: 0.52, yMid: 0.42, yBot: 0.27 },
      { cx: 0.8, z: -0.1, hw: 0.26, yTop: 0.56, yMid: 0.43, yBot: 0.27 },
      { cx: 0.8, z: 0.4, hw: 0.22, yTop: 0.5, yMid: 0.4, yBot: 0.27 },
      { cx: 0.8, z: 0.62, hw: 0.12, yTop: 0.42, yMid: 0.36, yBot: 0.28 },
    ],
    { rows: 90, cols: 48 }
  );
  both('hull', shell.geometry());

  // Armour shell details (mirrored by iterating sides)
  [1, -1].forEach((side) => {
    const sx = (p: THREE.Vector3) => (side === 1 ? p : V(-p.x, p.y, p.z));
    const sn = (n: THREE.Vector3) => (side === 1 ? n : V(-n.x, n.y, n.z));
    // vent slats on the shell roof
    for (let k = 0; k < 7; k++) {
      const z = -0.55 + k * 0.09;
      const p = sx(shell.point(z, Math.PI / 2, 0.006));
      const slat = roundedBox(0.2, 0.014, 0.036, 0.006, 2);
      add('titanium', transformed(slat, p.x, p.y, p.z, -0.1, 0, 0));
      slat.dispose();
    }
    // bolts on shell flanks
    for (let k = 0; k < 6; k++) {
      const z = -0.7 + k * 0.2;
      const ph = side === 1 ? 0.35 : Math.PI - 0.35;
      void ph;
      const p = sx(shell.point(z, 0.35, 0.002));
      stamp(boltMats, p, sn(shell.normal(z, 0.35)), 1.4);
    }
    // cyan cooling rail down the nacelle flank
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const z = -1.0 + (i / 10) * 1.6;
      const p = sx(nacelle.point(z, 0.05, 0.012));
      rail.push([p.x, p.y, p.z]);
    }
    add('accentGlow', tubeGeo(rail, 0.014, 50, 6));

    // intake: titanium lip ring + carbon throat + turbine fan facing forward
    const cx = side * 0.8;
    const lip = new THREE.TorusGeometry(0.115, 0.02, 12, 40);
    lip.scale(1, 0.85, 1);
    add('titanium', transformed(lip, cx, 0.2, 1.335));
    lip.dispose();
    const throat = new THREE.CircleGeometry(0.108, 40);
    throat.scale(1, 0.85, 1);
    add('carbon', transformed(throat, cx, 0.2, 1.338));
    throat.dispose();
    const fan = fanGeo(0.1, 0.03, 12, 0.008, 0.55);
    // fan axis is +Y; turn it to face +Z
    add('titanium', transformed(fan, cx, 0.2, 1.346, Math.PI / 2, 0, 0, 1, 1, 0.85));
    fan.dispose();
  });

  // =============================================================================================
  // 4. DORSAL SENSOR SPINE + VERNIERS
  // =============================================================================================
  const dorsal = new Fuselage(
    [
      { z: -1.95, hw: 0.22, yTop: 0.62, yMid: 0.5, yBot: 0.38, nTop: 2.6, nBot: 5 },
      { z: -1.5, hw: 0.28, yTop: 0.72, yMid: 0.54, yBot: 0.38 },
      { z: -0.95, hw: 0.28, yTop: 0.74, yMid: 0.54, yBot: 0.38 },
      { z: -0.5, hw: 0.18, yTop: 0.56, yMid: 0.46, yBot: 0.38 },
    ],
    { rows: 80, cols: 48 }
  );
  add('carbon', dorsal.geometry());
  // sensor eye
  const eyeRing = new THREE.TorusGeometry(0.15, 0.03, 14, 40);
  add('accentGlow', transformed(eyeRing, 0, 0.64, -0.7));
  eyeRing.dispose();
  const eyeLens = new THREE.CylinderGeometry(0.105, 0.115, 0.07, 32);
  eyeLens.rotateX(Math.PI / 2);
  add('headlight', transformed(eyeLens, 0, 0.64, -0.71));
  eyeLens.dispose();
  const eyeCore = new THREE.SphereGeometry(0.05, 18, 12);
  add('titanium', transformed(eyeCore, 0, 0.64, -0.67, 0, 0, 0, 1, 1, 0.5));
  eyeCore.dispose();
  // louvers across the rear deck
  for (let k = 0; k < 7; k++) {
    const z = -1.0 - k * 0.11;
    const slat = roundedBox(0.4, 0.016, 0.045, 0.007, 2);
    add('titanium', transformed(slat, 0, 0.76 - k * 0.012, z, 0.18, 0, 0));
    slat.dispose();
  }
  // twin verniers
  [-1, 1].forEach((s) => {
    const body = new THREE.CylinderGeometry(0.058, 0.07, 0.34, 24);
    body.rotateX(Math.PI / 2);
    add('titanium', transformed(body, s * 0.34, 0.6, -1.65));
    body.dispose();
    const bell = new THREE.CylinderGeometry(0.07, 0.105, 0.14, 24, 1, true);
    bell.rotateX(Math.PI / 2);
    add('carbon', transformed(bell, s * 0.34, 0.6, -1.9));
    bell.dispose();
    const glow = new THREE.CircleGeometry(0.06, 20);
    glow.rotateY(Math.PI);
    add('accentGlow', transformed(glow, s * 0.34, 0.6, -1.9));
    glow.dispose();
    const band = new THREE.TorusGeometry(0.066, 0.01, 8, 24);
    add('accentGlow', transformed(band, s * 0.34, 0.6, -1.72));
    band.dispose();
  });

  // =============================================================================================
  // 5. WINGS (spline-lofted airfoils)
  // =============================================================================================
  const mainWing = new Wing(
    [
      { x: 0.55, y: 0.09, zLead: 0.26, zTrail: -0.68, thick: 0.14, camber: 0.012 },
      { x: 1.06, y: 0.19, zLead: 0.5, zTrail: -0.36, thick: 0.105, camber: 0.014 },
      { x: 1.48, y: 0.21, zLead: 0.76, zTrail: -0.04, thick: 0.082, camber: 0.012 },
      { x: 1.9, y: 0.14, zLead: 0.96, zTrail: 0.16, thick: 0.058, camber: 0.008 },
    ],
    { spanRows: 14, chordPts: 30 }
  );
  both('secondary', mainWing.geometry());

  const aftWing = new Wing(
    [
      { x: 0.55, y: -0.01, zLead: -0.42, zTrail: -1.18, thick: 0.095 },
      { x: 1.16, y: 0.02, zLead: -0.78, zTrail: -1.36, thick: 0.068 },
      { x: 1.66, y: 0.05, zLead: -1.04, zTrail: -1.5, thick: 0.044 },
    ],
    { spanRows: 12, chordPts: 26 }
  );
  both('hull', aftWing.geometry());

  const flap = new Wing(
    [
      { x: 0.84, y: 0.12, zLead: -0.6, zTrail: -0.82, thick: 0.04 },
      { x: 1.76, y: 0.16, zLead: 0.02, zTrail: -0.17, thick: 0.032 },
    ],
    { spanRows: 14, chordPts: 16 }
  );
  both('carbon', flap.geometry());

  // wing ribs, vortex generators and leading-edge light tube
  const ribU = [0.3, 0.7, 1.1, 1.5, 1.9, 2.3, 2.7];
  const ribGeos: THREE.BufferGeometry[] = [];
  ribU.forEach((u) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const p = mainWing.point(u, 0.1 + (i / 8) * 0.62, 1, 0.003);
      pts.push([p.x, p.y, p.z]);
    }
    ribGeos.push(tubeGeo(pts, 0.0065, 16, 5));
  });
  ribGeos.forEach((g) => both('carbon', g));
  for (let k = 0; k < 9; k++) {
    const u = 0.35 + k * 0.28;
    const p = mainWing.point(u, 0.22, 1, 0.002);
    const g = roundedBox(0.012, 0.045, 0.07, 0.004, 1);
    both('titanium', transformed(g, p.x, p.y + 0.02, p.z, 0, 0.5, 0));
    g.dispose();
  }
  const leading: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const p = mainWing.point(0.1 + (i / 12) * 2.85, 0.0, 0);
    leading.push([p.x, p.y, p.z + 0.018]);
  }
  both('accentGlow', tubeGeo(leading, 0.02, 70, 8));

  // ---- Wingtip torpedo pods
  const tip = new Fuselage(
    [
      { cx: 1.92, z: -0.26, hw: 0.04, yTop: 0.2, yMid: 0.13, yBot: 0.06, nTop: 2.2, nBot: 2.4 },
      { cx: 1.92, z: 0.24, hw: 0.115, yTop: 0.25, yMid: 0.14, yBot: 0.03 },
      { cx: 1.92, z: 0.9, hw: 0.115, yTop: 0.25, yMid: 0.14, yBot: 0.03 },
      { cx: 1.92, z: 1.34, hw: 0.035, yTop: 0.17, yMid: 0.14, yBot: 0.11 },
    ],
    { rows: 80, cols: 40 }
  );
  both('hull', tip.geometry());
  const tipRing = new THREE.TorusGeometry(0.12, 0.022, 10, 36);
  both('accentGlow', transformed(tipRing, 1.92, 0.14, 1.06));
  tipRing.dispose();
  const needle = new THREE.CylinderGeometry(0.008, 0.026, 0.42, 12);
  needle.rotateX(Math.PI / 2);
  both('titanium', transformed(needle, 1.92, 0.14, 1.5));
  needle.dispose();
  const tipFin = new Wing(
    [
      { x: 0.0, y: 0.2, zLead: 0.55, zTrail: -0.2, thick: 0.045 },
      { x: 0.3, y: 0.2, zLead: 0.4, zTrail: -0.18, thick: 0.03 },
    ],
    { spanRows: 6, chordPts: 14 }
  );
  const tipFinGeo = tipFin.geometry();
  both('carbon', transformed(tipFinGeo, 1.98, 0, 0, 0, 0, Math.PI / 2 - 0.28));
  tipFinGeo.dispose();

  // =============================================================================================
  // 6. CANARDS + SPLITTER (nose)
  // =============================================================================================
  const splitter = new Wing(
    [
      { x: 0.0, y: -0.17, zLead: 2.46, zTrail: 1.42, thick: 0.05 },
      { x: 0.5, y: -0.165, zLead: 2.34, zTrail: 1.46, thick: 0.045 },
      { x: 0.86, y: -0.13, zLead: 2.06, zTrail: 1.56, thick: 0.04 },
    ],
    { spanRows: 14, chordPts: 22, rootCap: false }
  );
  both('carbon', splitter.geometry());
  const canard = new Wing(
    [
      { x: 0.5, y: -0.02, zLead: 2.08, zTrail: 1.62, thick: 0.055 },
      { x: 1.12, y: 0.04, zLead: 1.88, zTrail: 1.56, thick: 0.038 },
    ],
    { spanRows: 14, chordPts: 20 }
  );
  both('hull', canard.geometry());
  // nose lamps: projector lens + housing
  [1, -1].forEach((s) => {
    const hous = new THREE.CylinderGeometry(0.058, 0.07, 0.06, 28);
    hous.rotateX(Math.PI / 2 - 0.18);
    add('titanium', transformed(hous, s * 0.27, 0.07, 1.8, 0, s * -0.3, 0));
    hous.dispose();
    const lens = new THREE.SphereGeometry(0.045, 20, 12);
    add('headlight', transformed(lens, s * 0.285, 0.075, 1.835, 0, 0, 0, 1, 1, 0.55));
    lens.dispose();
    const drl = roundedBox(0.3, 0.032, 0.05, 0.012, 2);
    add('headlight', transformed(drl, s * 0.42, 0.115, 1.7, 0.14, s * -0.34, s * -0.1));
    drl.dispose();
  });
  const slit = roundedBox(0.34, 0.03, 0.06, 0.012, 2);
  add('accentGlow', transformed(slit, 0, 0.0, 2.34));
  slit.dispose();

  // =============================================================================================
  // 7. V-TAIL
  // =============================================================================================
  const finMain = new Wing(
    [
      { x: 0.0, y: 0, zLead: -1.36, zTrail: -2.24, thick: 0.1 },
      { x: 0.4, y: 0, zLead: -1.62, zTrail: -2.28, thick: 0.075 },
      { x: 0.78, y: 0, zLead: -1.9, zTrail: -2.36, thick: 0.048 },
    ],
    { spanRows: 14, chordPts: 24 }
  );
  const finTip = new Wing(
    [
      { x: 0.76, y: 0, zLead: -1.88, zTrail: -2.38, thick: 0.054 },
      { x: 0.92, y: 0, zLead: -2.0, zTrail: -2.44, thick: 0.03 },
    ],
    { spanRows: 6, chordPts: 16 }
  );
  const cant = Math.PI / 2 - 0.46;
  const finA = finMain.geometry();
  const finB = finTip.geometry();
  both('hull', transformed(finA, 0.72, 0.24, 0, 0, 0, cant));
  both('secondary', transformed(finB, 0.72, 0.24, 0, 0, 0, cant));
  finA.dispose();
  finB.dispose();
  // trim light tube up the fin trailing edge
  const trim: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = finMain.point((i / 8) * 2, 0.97, 0);
    trim.push([0.72 + a.x * Math.cos(cant), 0.24 + a.x * Math.sin(cant), a.z]);
  }
  both('accentGlow', tubeGeo(trim, 0.012, 40, 6));
  // horizontal tailplane winglets
  const tailPlane = new Wing(
    [
      { x: 0.72, y: 0.24, zLead: -1.7, zTrail: -2.22, thick: 0.058 },
      { x: 1.32, y: 0.21, zLead: -1.94, zTrail: -2.28, thick: 0.042 },
    ],
    { spanRows: 8, chordPts: 18 }
  );
  both('carbon', tailPlane.geometry());

  // =============================================================================================
  // 8. UNDERBODY, DIFFUSER, TAIL LIGHTS
  // =============================================================================================
  const floorShape = new THREE.Shape();
  const fp: [number, number][] = [
    [0, 2.15],
    [0.45, 1.8],
    [0.8, 1.1],
    [0.86, 0.2],
    [0.84, -0.9],
    [0.78, -1.7],
    [0.62, -2.12],
    [-0.62, -2.12],
    [-0.78, -1.7],
    [-0.84, -0.9],
    [-0.86, 0.2],
    [-0.8, 1.1],
    [-0.45, 1.8],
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
  floor.translate(0, -0.17, 0);
  add('carbon', floor);

  const diffuser = roundedBox(1.4, 0.06, 0.46, 0.02, 3);
  add('carbon', transformed(diffuser, 0, -0.13, -2.06, 0.16, 0, 0));
  diffuser.dispose();
  [-0.62, -0.42, -0.21, 0, 0.21, 0.42, 0.62].forEach((x, i) => {
    const strake = roundedBox(0.035, 0.17, 0.44, 0.012, 2);
    add(i === 0 || i === 6 ? 'titanium' : 'carbon', transformed(strake, x, -0.08, -2.1));
    strake.dispose();
  });

  const heat = roundedBox(1.14, 0.08, 0.3, 0.02, 3);
  add('titanium', transformed(heat, 0, 0.34, -2.1));
  heat.dispose();
  // segmented LED tail bars
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 9; k++) {
      const seg = roundedBox(0.052, 0.05, 0.04, 0.012, 2);
      add('tailLight', transformed(seg, s * (0.16 + k * 0.058), 0.255 + k * 0.0045, -2.215, 0, 0, s * -0.07));
      seg.dispose();
    }
    const fang = roundedBox(0.05, 0.2, 0.05, 0.015, 2);
    add('tailLight', transformed(fang, s * 0.72, 0.14, -2.2));
    fang.dispose();
  });
  const beacon = roundedBox(0.13, 0.07, 0.05, 0.016, 2);
  add('tailLight', transformed(beacon, 0, 0.29, -2.225));
  beacon.dispose();

  // =============================================================================================
  // 9. HOVER PODS + SUSPENSION (springs, wishbones)
  // =============================================================================================
  buildHoverPods(add, hull, PHANTOM_POD_SPOTS, boltMats);

  // =============================================================================================
  // 10. Stamped hardware (all rivets / bolts merged into two draw-free geometries)
  // =============================================================================================
  const boltPod = new THREE.CylinderGeometry(0.018, 0.02, 0.024, 6);
  const rivet = new THREE.CylinderGeometry(0.0085, 0.0095, 0.007, 8);
  add('titanium', scatterGeo(rivet, rivetMats), 'keep');
  rivet.dispose();
  add('titanium', scatterGeo(boltPod, boltMats), 'keep');
  boltPod.dispose();
}

type AddFn = (b: HeroBucket, g: THREE.BufferGeometry, uv?: 'box' | 'keep') => void;

/**
 * Four hover pods with lip bolts, anti-vortex strakes, wishbones and a coil-over damper each.
 * Shared by the PHANTOM-V and VALKYRIE-X hero models; attach points are sampled from the hull skin.
 */
export function buildHoverPods(
  add: AddFn,
  hull: Fuselage,
  spots: [number, number][],
  boltMats: THREE.Matrix4[],
  scale = 1
): void {
  const podProfile = [
    new THREE.Vector2(0.0, -0.15),
    new THREE.Vector2(0.28, -0.15),
    new THREE.Vector2(0.39, -0.07),
    new THREE.Vector2(0.45, -0.01),
    new THREE.Vector2(0.45, 0.05),
    new THREE.Vector2(0.39, 0.07),
    new THREE.Vector2(0.41, 0.13),
    new THREE.Vector2(0.33, 0.18),
    new THREE.Vector2(0.2, 0.2),
    new THREE.Vector2(0.0, 0.2),
  ];
  const podSpline = new THREE.SplineCurve(podProfile.slice(1, -1)).getPoints(5 * (podProfile.length - 3));
  const housing = new THREE.LatheGeometry([podProfile[0], ...podSpline, podProfile[podProfile.length - 1]], 72);
  const stator = new THREE.TorusGeometry(0.34, 0.036, 12, 64);
  stator.rotateX(Math.PI / 2);
  const coil = new THREE.TorusGeometry(0.27, 0.036, 14, 64);
  coil.rotateX(Math.PI / 2);
  const core = new THREE.CylinderGeometry(0.14, 0.16, 0.05, 32);

  spots.forEach(([px, pz]) => {
    const py = -0.16;
    const side = px >= 0 ? 1 : -1;
    add('titanium', transformed(housing, px, py, pz), 'keep');
    add('carbon', transformed(stator, px, py - 0.07, pz));
    add('accentGlow', transformed(coil, px, py - 0.12, pz));
    add('accentGlow', transformed(core, px, py - 0.125, pz));
    // lip bolts + anti-vortex strakes
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      const p = V(px + Math.cos(a) * 0.405, py + 0.14, pz + Math.sin(a) * 0.405);
      boltMats.push(new THREE.Matrix4().compose(p, new THREE.Quaternion(), V(1, 1, 1)));
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const f = roundedBox(0.03, 0.085, 0.3, 0.01, 2);
      add('carbon', transformed(f, px + Math.cos(a) * 0.45, py + 0.03, pz + Math.sin(a) * 0.45, 0, -a, 0));
      f.dispose();
    }
    // wishbones + coil-over damper
    const phiAttach = side === 1 ? -0.5 : Math.PI + 0.5;
    const innerX = px - side * 0.2;
    [-0.17, 0.17].forEach((dz) => {
      add('titanium', strutGeo(V(innerX, py + 0.09, pz + dz), hullPt(hull, pz + dz * 0.3, phiAttach), 0.03, 10));
    });
    const hullLow = hull.point(pz, phiAttach, 0);
    const damperTop = V(hullLow.x - side * 0.02, hullLow.y + 0.14, pz);
    const damperBot = V(innerX, py + 0.2, pz);
    add('carbon', strutGeo(damperBot, damperTop, 0.018, 10));
    add('titanium', springBetween(damperBot, damperTop, 0.046, 6, 0.0075));
    const arm = strutGeo(V(innerX, py + 0.02, pz), hullPt(hull, pz, phiAttach), 0.042, 10);
    add('carbon', arm);
  });
  housing.dispose();
  stator.dispose();
  coil.dispose();
  core.dispose();
}

function hullPt(h: Fuselage, z: number, phi: number): THREE.Vector3 {
  return h.point(Math.min(Math.max(z, -2.1), 2.0), phi, 0);
}
