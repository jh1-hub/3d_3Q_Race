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
import { plate } from './valkyrieHero';

export const TEMPEST_POD_SPOTS: [number, number][] = [
  [-0.86, 1.45],
  [0.86, 1.45],
  [-1.36, -1.45],
  [1.36, -1.45],
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * TEMPEST-R flagship: obsidian needle fuselage, twin copper lances, compound gull-delta wings with an
 * elevated cascade foil, and a swept dorsal shark fin. Colour roles are unchanged
 * (hull = obsidian, secondary = copper, amber glow).
 */
export function buildTempestHero(sink: HeroSink): void {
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
  // 1. OBSIDIAN NEEDLE FUSELAGE
  // =============================================================================================
  const hull = new Fuselage(
    [
      { z: -2.62, hw: 0.56, yTop: 0.24, yMid: 0.06, yBot: -0.12, nTop: 2.8, nBot: 3.6 },
      { z: -1.55, hw: 0.62, yTop: 0.44, yMid: 0.12, yBot: -0.14 },
      { z: -0.9, hw: 0.62, yTop: 0.4, yMid: 0.12, yBot: -0.14 },
      { z: -0.45, hw: 0.6, yTop: 0.36, yMid: 0.12, yBot: -0.14 },
      { z: 0.1, hw: 0.57, yTop: 0.34, yMid: 0.11, yBot: -0.14 },
      { z: 0.65, hw: 0.53, yTop: 0.34, yMid: 0.1, yBot: -0.14 },
      { z: 1.55, hw: 0.36, yTop: 0.22, yMid: 0.06, yBot: -0.13 },
      { z: 2.1, hw: 0.17, yTop: 0.11, yMid: 0.02, yBot: -0.11 },
      { z: 2.55, hw: 0.03, yTop: 0.04, yMid: 0.0, yBot: -0.07 },
    ],
    { rows: 210, cols: 84 }
  );
  add('hull', hull.geometry());

  // shut lines (silver hairlines read on black) + rivets
  [-2.15, -1.7, -1.1, 0.5, 0.95, 1.35].forEach((z) => {
    add('titanium', hull.patch(z - 0.004, z + 0.004, -0.62, 1.0, 0.003, 1, 24), 'keep');
    add('titanium', hull.patch(z - 0.004, z + 0.004, Math.PI - 1.0, Math.PI + 0.62, 0.003, 1, 24), 'keep');
    for (let k = 0; k < 12; k++) {
      const phi = -0.5 + (k / 11) * 1.4;
      [phi, Math.PI - phi].forEach((ph) => {
        stamp(rivetMats, hull.point(z + 0.03, ph, 0.002), hull.normal(z + 0.03, ph));
      });
    }
  });
  [0.62, Math.PI - 0.62].forEach((phi) =>
    add('titanium', hull.patch(-2.5, 1.8, phi - 0.004, phi + 0.004, 0.003, 100, 1), 'keep')
  );

  // amber light blades along the flanks
  (
    [
      [-2.4, -1.85],
      [-1.75, -0.9],
      [-0.8, 0.0],
      [0.1, 0.8],
      [0.9, 1.55],
    ] as [number, number][]
  ).forEach(([z0, z1]) => {
    [0.18, Math.PI - 0.18].forEach((phi) =>
      add('accentGlow', hull.patch(z0, z1, phi - 0.04, phi + 0.04, 0.007, 20, 1), 'keep')
    );
  });
  // copper nose spine stripe
  add('secondary', hull.patch(0.9, 2.5, Math.PI / 2 - 0.12, Math.PI / 2 + 0.12, 0.006, 40, 4), 'keep');
  // dark cockpit floor under the glass
  add('cockpitInterior', hull.patch(-0.85, 1.0, Math.PI / 2 - 0.85, Math.PI / 2 + 0.85, 0.004, 40, 14), 'keep');

  // pitot mast and fang DRLs
  const pitot = new THREE.CylinderGeometry(0.012, 0.03, 0.5, 14);
  pitot.rotateX(Math.PI / 2);
  add('titanium', transformed(pitot, 0, 0.03, 2.66));
  pitot.dispose();
  const pitotRing = new THREE.TorusGeometry(0.03, 0.01, 8, 18);
  add('accentGlow', transformed(pitotRing, 0, 0.03, 2.5));
  pitotRing.dispose();
  [1, -1].forEach((s) => {
    const fang = roundedBox(0.1, 0.036, 0.56, 0.014, 2);
    add('headlight', transformed(fang, s * 0.36, 0.08, 1.78, 0.16, s * -0.22, s * -0.18));
    fang.dispose();
  });

  // =============================================================================================
  // 2. COPPER LANCES (protruding spearheads with ram-air intakes)
  // =============================================================================================
  const lance = new Fuselage(
    [
      { cx: 0.7, z: 0.1, hw: 0.14, yTop: 0.2, yMid: 0.04, yBot: -0.14, nTop: 2.6, nBot: 3.2 },
      { cx: 0.7, z: 0.5, hw: 0.23, yTop: 0.19, yMid: 0.03, yBot: -0.14 },
      { cx: 0.7, z: 1.05, hw: 0.22, yTop: 0.17, yMid: 0.02, yBot: -0.14 },
      { cx: 0.7, z: 2.15, hw: 0.17, yTop: 0.12, yMid: 0.0, yBot: -0.12 },
      { cx: 0.7, z: 2.86, hw: 0.09, yTop: 0.06, yMid: -0.01, yBot: -0.08 },
    ],
    { rows: 150, cols: 56 }
  );
  both('secondary', lance.geometry());
  const tip = new Fuselage(
    [
      { cx: 0.7, z: 2.84, hw: 0.095, yTop: 0.065, yMid: -0.01, yBot: -0.082, nTop: 2.2, nBot: 2.4 },
      { cx: 0.7, z: 3.1, hw: 0.05, yTop: 0.04, yMid: -0.012, yBot: -0.05 },
      { cx: 0.7, z: 3.38, hw: 0.008, yTop: 0.015, yMid: -0.01, yBot: -0.03 },
    ],
    { rows: 70, cols: 40 }
  );
  both('hull', tip.geometry());
  // raised collars, panel bands and a cooling-slit field along each lance
  [0.55, 1.0, 1.5, 2.0, 2.45].forEach((z) => both('titanium', lance.band(z - 0.008, z + 0.008, 0.005, 1, 56), 'keep'));
  const collar = new THREE.TorusGeometry(0.11, 0.02, 10, 36);
  collar.scale(1, 0.85, 1);
  both('titanium', transformed(collar, 0.7, -0.01, 2.845));
  collar.dispose();
  for (let k = 0; k < 8; k++) {
    const z = 0.7 + k * 0.1;
    const p = lance.point(z, Math.PI / 2, 0.004);
    const slit = roundedBox(0.16, 0.012, 0.03, 0.005, 1);
    both('carbon', transformed(slit, p.x, p.y, p.z));
    slit.dispose();
  }
  const spine: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const p = lance.point(0.6 + (i / 14) * 2.2, Math.PI / 2, 0.012);
    spine.push([p.x, p.y, p.z]);
  }
  both('accentGlow', tubeGeo(spine, 0.02, 70, 8));
  // ram-air intakes on the lance flanks
  const mouth = new THREE.TorusGeometry(0.095, 0.018, 12, 36);
  mouth.scale(1, 0.85, 1);
  both('titanium', transformed(mouth, 0.56, 0.02, 0.5));
  mouth.dispose();
  const mouthBack = new THREE.CircleGeometry(0.088, 36);
  mouthBack.scale(1, 0.85, 1);
  both('carbon', transformed(mouthBack, 0.56, 0.02, 0.505));
  mouthBack.dispose();
  [-0.045, 0, 0.045].forEach((dx) => {
    const vane = roundedBox(0.01, 0.15, 0.05, 0.004, 1);
    both('titanium', transformed(vane, 0.56 + dx, 0.02, 0.52));
    vane.dispose();
  });
  // nose louvers
  [1.3, 1.44, 1.58].forEach((lz, i) => {
    const lv = roundedBox(0.18 - i * 0.02, 0.022, 0.06, 0.008, 1);
    both('titanium', transformed(lv, 0.4, 0.17 - i * 0.03, lz, -0.22, -0.18, 0));
    lv.dispose();
  });

  // =============================================================================================
  // 3. SPLITTER + CANARDS
  // =============================================================================================
  const splitter = new Wing(
    [
      { x: 0.0, y: -0.175, zLead: 2.62, zTrail: 1.48, thick: 0.05 },
      { x: 0.44, y: -0.17, zLead: 2.56, zTrail: 1.54, thick: 0.048 },
      { x: 0.76, y: -0.145, zLead: 2.34, zTrail: 1.68, thick: 0.044 },
    ],
    { spanRows: 14, chordPts: 22, rootCap: false }
  );
  both('carbon', splitter.geometry());
  const sFin = plate(
    [
      [1.68, -0.15],
      [2.32, -0.15],
      [2.16, -0.02],
      [1.72, -0.04],
    ],
    0.036,
    0.01
  );
  both('carbon', transformed(sFin, 0.77, 0, 0));
  sFin.dispose();
  const canard = new Wing(
    [
      { x: 0.86, y: 0.09, zLead: 2.04, zTrail: 1.46, thick: 0.052 },
      { x: 1.32, y: 0.14, zLead: 1.88, zTrail: 1.44, thick: 0.038 },
    ],
    { spanRows: 12, chordPts: 20 }
  );
  both('secondary', canard.geometry());
  const cEnd = plate(
    [
      [1.42, 0.04],
      [1.92, 0.06],
      [1.82, 0.22],
      [1.46, 0.2],
    ],
    0.034,
    0.01
  );
  both('carbon', transformed(cEnd, 1.33, 0, 0));
  cEnd.dispose();

  // =============================================================================================
  // 4. CANOPY
  // =============================================================================================
  const canopy = new Fuselage(
    [
      { z: -0.78, hw: 0.2, yTop: 0.56, yMid: 0.4, yBot: 0.33, nTop: 2.4, nBot: 6 },
      { z: -0.15, hw: 0.34, yTop: 0.68, yMid: 0.46, yBot: 0.33 },
      { z: 0.48, hw: 0.32, yTop: 0.62, yMid: 0.43, yBot: 0.33 },
      { z: 1.04, hw: 0.17, yTop: 0.42, yMid: 0.35, yBot: 0.33 },
      { z: 1.16, hw: 0.05, yTop: 0.36, yMid: 0.34, yBot: 0.33 },
    ],
    { rows: 110, cols: 56 }
  );
  add('canopy', canopy.geometry());
  const bow: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const p = canopy.point(-0.74 + (i / 12) * 1.9, Math.PI / 2, 0.008);
    bow.push([p.x, p.y, p.z]);
  }
  add('titanium', tubeGeo(bow, 0.022, 60, 10));
  [0.45, Math.PI - 0.45].forEach((phi) => {
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const p = canopy.point(-0.7 + (i / 12) * 1.75, phi, 0.006);
      rail.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rail, 0.018, 60, 8));
  });
  [-0.3, 0.35].forEach((z) => {
    const rib: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const p = canopy.point(z, 0.2 + (i / 10) * (Math.PI - 0.4), 0.006);
      rib.push([p.x, p.y, p.z]);
    }
    add('titanium', tubeGeo(rib, 0.013, 40, 8));
  });
  const halo: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    halo.push([Math.cos(a) * 0.3, 0.33 + Math.sin(a) * 0.38, -0.84]);
  }
  add('titanium', tubeGeo(halo, 0.024, 56, 10));

  // =============================================================================================
  // 5. COMPOUND GULL-DELTA WINGS + CASCADE FOIL
  // =============================================================================================
  const delta = new Wing(
    [
      { x: 0.48, y: 0.06, zLead: 0.04, zTrail: -2.02, thick: 0.145, camber: 0.01 },
      { x: 0.94, y: 0.1, zLead: -0.52, zTrail: -2.06, thick: 0.115, camber: 0.012 },
      { x: 1.5, y: 0.06, zLead: -1.08, zTrail: -2.14, thick: 0.082, camber: 0.01 },
      { x: 2.04, y: -0.02, zLead: -1.56, zTrail: -2.28, thick: 0.052, camber: 0.006 },
    ],
    { spanRows: 16, chordPts: 32 }
  );
  both('hull', delta.geometry());
  const cascade = new Wing(
    [
      { x: 0.56, y: 0.23, zLead: -0.92, zTrail: -1.78, thick: 0.064 },
      { x: 1.12, y: 0.25, zLead: -1.24, zTrail: -1.9, thick: 0.056 },
      { x: 1.64, y: 0.19, zLead: -1.56, zTrail: -2.04, thick: 0.044 },
    ],
    { spanRows: 14, chordPts: 26 }
  );
  both('secondary', cascade.geometry());
  both('titanium', strutGeo(V(0.72, 0.1, -1.42), V(0.72, 0.23, -1.42), 0.022, 12));
  both('titanium', strutGeo(V(1.38, 0.08, -1.68), V(1.38, 0.21, -1.68), 0.02, 12));
  const flap = new Wing(
    [
      { x: 0.64, y: 0.09, zLead: -2.08, zTrail: -2.3, thick: 0.042 },
      { x: 1.32, y: 0.08, zLead: -2.16, zTrail: -2.37, thick: 0.038 },
      { x: 1.96, y: 0.01, zLead: -2.3, zTrail: -2.48, thick: 0.032 },
    ],
    { spanRows: 12, chordPts: 18 }
  );
  both('carbon', flap.geometry());
  // delta surface ribs + vortex generators + amber leading-edge rail
  [0.25, 0.6, 0.95, 1.3, 1.65, 2.0, 2.4].forEach((u) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const p = delta.point(u, 0.12 + (i / 8) * 0.6, 1, 0.003);
      pts.push([p.x, p.y, p.z]);
    }
    both('titanium', tubeGeo(pts, 0.006, 16, 5));
  });
  for (let k = 0; k < 8; k++) {
    const p = delta.point(0.3 + k * 0.3, 0.2, 1, 0.002);
    const vg = roundedBox(0.012, 0.04, 0.065, 0.004, 1);
    both('carbon', transformed(vg, p.x, p.y + 0.018, p.z, 0, 0.55, 0));
    vg.dispose();
  }
  const lead: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const p = delta.point(0.05 + (i / 14) * 2.9, 0.0, 0);
    lead.push([p.x, p.y, p.z + 0.02]);
  }
  both('accentGlow', tubeGeo(lead, 0.02, 80, 8));

  // wingtip pods, winglets and boundary-layer fences
  const tipPod = new Fuselage(
    [
      { cx: 2.04, z: -2.36, hw: 0.03, yTop: 0.03, yMid: -0.01, yBot: -0.07, nTop: 2.2, nBot: 2.4 },
      { cx: 2.04, z: -1.94, hw: 0.08, yTop: 0.06, yMid: -0.02, yBot: -0.09 },
      { cx: 2.04, z: -1.48, hw: 0.03, yTop: 0.01, yMid: -0.02, yBot: -0.05 },
    ],
    { rows: 60, cols: 36 }
  );
  both('titanium', tipPod.geometry());
  const upW = plate(
    [
      [-2.38, -0.02],
      [-1.62, -0.02],
      [-2.04, 0.36],
      [-2.44, 0.32],
    ],
    0.048,
    0.012
  );
  const lowW = plate(
    [
      [-2.32, -0.04],
      [-1.68, -0.04],
      [-1.98, -0.27],
      [-2.34, -0.24],
    ],
    0.04,
    0.01
  );
  const inF = plate(
    [
      [-1.88, 0.08],
      [-0.96, 0.09],
      [-1.24, 0.28],
      [-1.84, 0.25],
    ],
    0.036,
    0.008
  );
  const outF = plate(
    [
      [-2.04, 0.04],
      [-1.26, 0.05],
      [-1.52, 0.21],
      [-2.0, 0.19],
    ],
    0.032,
    0.008
  );
  both('carbon', transformed(upW, 2.05, 0, 0, 0, 0, -0.18));
  both('secondary', transformed(lowW, 2.04, 0, 0, 0, 0, 0.2));
  both('titanium', transformed(inF, 1.18, 0.02, 0));
  both('carbon', transformed(outF, 1.58, 0.02, 0));
  upW.dispose();
  lowW.dispose();
  inF.dispose();
  outF.dispose();

  // =============================================================================================
  // 6. DORSAL SHARK FIN + TURBO PLENUM PIPES
  // =============================================================================================
  const fin = new Wing(
    [
      { x: 0.0, y: 0, zLead: -0.48, zTrail: -2.46, thick: 0.075 },
      { x: 0.3, y: 0, zLead: -1.0, zTrail: -2.48, thick: 0.06 },
      { x: 0.6, y: 0, zLead: -1.5, zTrail: -2.5, thick: 0.045 },
      { x: 0.74, y: 0, zLead: -1.84, zTrail: -2.54, thick: 0.03 },
    ],
    { spanRows: 14, chordPts: 24 }
  );
  const finGeo = fin.geometry();
  add('secondary', transformed(finGeo, 0, 0.3, 0, 0, 0, Math.PI / 2));
  finGeo.dispose();
  const finEdge = plate(
    [
      [-2.56, 0.28],
      [-2.38, 0.28],
      [-2.46, 0.93],
      [-2.62, 0.91],
    ],
    0.048,
    0.014
  );
  add('carbon', finEdge);
  finEdge.dispose();
  const finGlow: [number, number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const a = fin.point((i / 10) * 3, 0.04, 0);
    finGlow.push([0, 0.3 + a.x, a.z + 0.03]);
  }
  add('accentGlow', tubeGeo(finGlow, 0.022, 60, 8));
  const scoop = roundedBox(0.3, 0.15, 0.5, 0.04, 3);
  add('carbon', transformed(scoop, 0, 0.5, -0.78, 0.1, 0, 0));
  scoop.dispose();
  const scoopLip = new THREE.TorusGeometry(0.1, 0.014, 10, 30);
  scoopLip.scale(1.3, 0.8, 1);
  add('titanium', transformed(scoopLip, 0, 0.51, -0.52));
  scoopLip.dispose();
  [1, -1].forEach((s) => {
    const pipe: [number, number, number][] = [
      [s * 0.14, 0.5, -0.95],
      [s * 0.22, 0.44, -1.3],
      [s * 0.3, 0.32, -1.8],
      [s * 0.4, 0.18, -2.36],
    ];
    add('titanium', tubeGeo(pipe, 0.056, 70, 16));
    const curve = new THREE.CatmullRomCurve3(pipe.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    for (let k = 0; k < 8; k++) {
      const t = 0.1 + k * 0.11;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const ring = new THREE.TorusGeometry(0.063, 0.012, 8, 22);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan));
      add('carbon', transformed(ring, p.x, p.y, p.z));
      ring.dispose();
    }
    [-1.32, -1.56, -1.8, -2.04].forEach((gz) => {
      const gill = roundedBox(0.04, 0.11, 0.16, 0.01, 1);
      add('titanium', transformed(gill, s * 0.1, 0.46, gz, 0.2, 0, s * -0.28));
      gill.dispose();
    });
  });

  // =============================================================================================
  // 7. UNDERBODY, DIFFUSER, TAIL
  // =============================================================================================
  const floorShape = new THREE.Shape();
  const fp: [number, number][] = [
    [0, 2.4],
    [0.4, 1.9],
    [0.74, 1.1],
    [0.78, 0.0],
    [0.76, -1.2],
    [0.7, -2.2],
    [0.56, -2.6],
    [-0.56, -2.6],
    [-0.7, -2.2],
    [-0.76, -1.2],
    [-0.78, 0.0],
    [-0.74, 1.1],
    [-0.4, 1.9],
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

  const diff = roundedBox(1.5, 0.06, 0.54, 0.02, 3);
  add('carbon', transformed(diff, 0, -0.13, -2.5, 0.16, 0, 0));
  diff.dispose();
  [-0.58, -0.38, -0.2, 0, 0.2, 0.38, 0.58].forEach((x, i) => {
    const st = roundedBox(0.035, 0.18, 0.48, 0.012, 2);
    add(i === 1 || i === 5 ? 'titanium' : 'carbon', transformed(st, x, -0.09, -2.54));
    st.dispose();
  });
  const cowl = roundedBox(1.38, 0.08, 0.38, 0.025, 3);
  add('carbon', transformed(cowl, 0, 0.29, -2.44, -0.12, 0, 0));
  cowl.dispose();
  // segmented tail light bars + centre brake light
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 8; k++) {
      const seg = roundedBox(0.07, 0.056, 0.05, 0.016, 2);
      add('tailLight', transformed(seg, s * (0.28 + k * 0.078), 0.24 + k * 0.004, -2.645, 0, 0, s * 0.1));
      seg.dispose();
    }
  });
  const tailC = roundedBox(0.3, 0.07, 0.05, 0.02, 2);
  add('tailLight', transformed(tailC, 0, 0.22, -2.65));
  tailC.dispose();
  const brake = roundedBox(0.12, 0.11, 0.05, 0.02, 2);
  add('tailLight', transformed(brake, 0, 0.03, -2.64));
  brake.dispose();

  // =============================================================================================
  // 8. HOVER PODS + STAMPED HARDWARE
  // =============================================================================================
  buildHoverPods(add, hull, TEMPEST_POD_SPOTS, boltMats);

  const boltT = new THREE.CylinderGeometry(0.018, 0.02, 0.024, 6);
  add('titanium', scatterGeo(boltT, boltMats), 'keep');
  boltT.dispose();
  const rivet = new THREE.CylinderGeometry(0.0085, 0.0095, 0.007, 8);
  add('titanium', scatterGeo(rivet, rivetMats), 'keep');
  rivet.dispose();
}
