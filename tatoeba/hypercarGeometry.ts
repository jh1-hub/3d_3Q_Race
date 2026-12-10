import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * High-resolution procedural geometry toolkit for the PHANTOM-V hero model.
 * Everything here returns plain non-indexed BufferGeometry (position + normal + uv) so it can be pushed
 * straight into the shared per-material buckets without any extra draw calls.
 */

const TAU = Math.PI * 2;

/** Uniform Catmull-Rom interpolation of one scalar channel. */
function cr(v0: number, v1: number, v2: number, v3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3)
  );
}

function signedVolume(pos: ArrayLike<number>): number {
  let vol = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
    const bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5];
    const cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
    vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return vol / 6;
}

function flipWinding(pos: number[], uv?: number[]): void {
  for (let i = 0; i < pos.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const t = pos[i + 3 + k];
      pos[i + 3 + k] = pos[i + 6 + k];
      pos[i + 6 + k] = t;
    }
  }
  if (uv) {
    for (let i = 0; i < uv.length; i += 6) {
      for (let k = 0; k < 2; k++) {
        const t = uv[i + 2 + k];
        uv[i + 2 + k] = uv[i + 4 + k];
        uv[i + 4 + k] = t;
      }
    }
  }
}

function finalize(pos: number[], uv: number[] | null, crease: number): THREE.BufferGeometry {
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const count = pos.length / 3;
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Array(count * 2).fill(0), 2));
  geo = toCreasedNormals(geo, crease);
  return geo;
}

// ---------------------------------------------------------------------------------------------
// Smooth super-elliptic fuselage loft (fuselage, nacelles, canopy, wingtip pods, ...)
// ---------------------------------------------------------------------------------------------

export interface FuselageStation {
  z: number;
  /** half width at the beltline */
  hw: number;
  yTop: number;
  /** height of the widest point */
  yMid: number;
  yBot: number;
  cx?: number;
  /** super-ellipse exponent of the upper / lower half (2 = ellipse, higher = boxier) */
  nTop?: number;
  nBot?: number;
}

interface Ring {
  cx: number;
  hw: number;
  yTop: number;
  yMid: number;
  yBot: number;
  nTop: number;
  nBot: number;
}

export interface FuselageOptions {
  rows?: number;
  cols?: number;
  capFront?: boolean;
  capRear?: boolean;
  crease?: number;
}

/**
 * Spline-interpolated super-elliptic body. phi = 0 is +X (right flank), PI/2 the roof, PI the left flank
 * and 3PI/2 the keel. Surface points and normals can be sampled at any (z, phi) for decals and hardware.
 */
export class Fuselage {
  readonly zMin: number;
  readonly zMax: number;
  private readonly st: FuselageStation[];
  private readonly opts: FuselageOptions;

  constructor(stations: FuselageStation[], opts: FuselageOptions = {}) {
    this.st = stations;
    this.opts = opts;
    this.zMin = stations[0].z;
    this.zMax = stations[stations.length - 1].z;
  }

  ring(z: number): Ring {
    const st = this.st;
    const n = st.length;
    const zc = Math.min(Math.max(z, this.zMin), this.zMax);
    let i = 0;
    while (i < n - 2 && zc > st[i + 1].z) i++;
    const a = st[i];
    const b = st[i + 1];
    const t = (zc - a.z) / (b.z - a.z);
    const p0 = st[Math.max(i - 1, 0)];
    const p3 = st[Math.min(i + 2, n - 1)];
    const val = (s: FuselageStation) => [s.cx ?? 0, s.hw, s.yTop, s.yMid, s.yBot, s.nTop ?? 2.6, s.nBot ?? 3.2];
    const A = val(a);
    const B = val(b);
    const P0 = val(p0);
    const P3 = val(p3);
    const o = A.map((_, k) => cr(P0[k], A[k], B[k], P3[k], t));
    return {
      cx: o[0],
      hw: Math.max(o[1], 0.002),
      yTop: o[2],
      yMid: o[3],
      yBot: o[4],
      nTop: Math.max(o[5], 2),
      nBot: Math.max(o[6], 2),
    };
  }

  private surf(z: number, phi: number, r: Ring, out = new THREE.Vector3()): THREE.Vector3 {
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const n = s >= 0 ? r.nTop : r.nBot;
    const e = 2 / n;
    const px = Math.sign(c) * Math.pow(Math.abs(c), e);
    const py = Math.sign(s) * Math.pow(Math.abs(s), e);
    const x = r.cx + r.hw * px;
    const y = r.yMid + (s >= 0 ? r.yTop - r.yMid : r.yMid - r.yBot) * py;
    return out.set(x, y, z);
  }

  normal(z: number, phi: number): THREE.Vector3 {
    const d = 0.012;
    const zc = Math.min(Math.max(z, this.zMin + d), this.zMax - d);
    const r = this.ring(zc);
    const pz1 = this.surf(zc + d, phi, this.ring(zc + d));
    const pz0 = this.surf(zc - d, phi, this.ring(zc - d));
    const pp1 = this.surf(zc, phi + d, r);
    const pp0 = this.surf(zc, phi - d, r);
    const tz = pz1.sub(pz0);
    const tp = pp1.sub(pp0);
    const n = new THREE.Vector3().crossVectors(tp, tz);
    if (n.lengthSq() < 1e-12) return new THREE.Vector3(0, 1, 0);
    return n.normalize();
  }

  /** Surface point, pushed `off` metres along the surface normal. */
  point(z: number, phi: number, off = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const r = this.ring(z);
    this.surf(z, phi, r, out);
    if (off !== 0) out.addScaledVector(this.normal(z, phi), off);
    return out;
  }

  geometry(uvScale = 0.42): THREE.BufferGeometry {
    const rows = this.opts.rows ?? 150;
    const cols = this.opts.cols ?? 72;
    const grid: THREE.Vector3[] = [];
    let maxPer = 0;
    for (let r = 0; r <= rows; r++) {
      const z = this.zMin + ((this.zMax - this.zMin) * r) / rows;
      const ring = this.ring(z);
      let per = 0;
      for (let c = 0; c <= cols; c++) {
        const p = this.surf(z, (c / cols) * TAU, ring);
        if (c > 0) per += p.distanceTo(grid[grid.length - 1]);
        grid.push(p);
      }
      maxPer = Math.max(maxPer, per);
    }
    const tiles = Math.max(1, Math.round(maxPer * uvScale));
    const W = cols + 1;
    const pos: number[] = [];
    const uv: number[] = [];
    const push = (i: number, r: number, c: number) => {
      const p = grid[i];
      pos.push(p.x, p.y, p.z);
      uv.push(p.z * uvScale, (c / cols) * tiles);
      void r;
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i00 = r * W + c;
        const i01 = r * W + c + 1;
        const i10 = (r + 1) * W + c;
        const i11 = (r + 1) * W + c + 1;
        push(i00, r, c);
        push(i01, r, c + 1);
        push(i11, r + 1, c + 1);
        push(i00, r, c);
        push(i11, r + 1, c + 1);
        push(i10, r + 1, c);
      }
    }
    const cap = (row: number, front: boolean) => {
      const center = new THREE.Vector3();
      for (let c = 0; c < cols; c++) center.add(grid[row * W + c]);
      center.multiplyScalar(1 / cols);
      for (let c = 0; c < cols; c++) {
        const a = grid[row * W + c];
        const b = grid[row * W + c + 1];
        const [p, q] = front ? [a, b] : [b, a];
        pos.push(center.x, center.y, center.z, p.x, p.y, p.z, q.x, q.y, q.z);
        uv.push(0, 0, 0, 0, 0, 0);
      }
    };
    if (this.opts.capFront !== false) cap(rows, true);
    if (this.opts.capRear !== false) cap(0, false);
    return finalize(pos, uv, this.opts.crease ?? 0.9);
  }

  /** A thin decal-like patch hugging the surface (stripes, light lines, shut lines, panel plates). */
  patch(z0: number, z1: number, phi0: number, phi1: number, off: number, zSeg = 24, phiSeg = 1, uvScale = 0.42): THREE.BufferGeometry {
    const W = phiSeg + 1;
    const pts: THREE.Vector3[] = [];
    const nrm: THREE.Vector3[] = [];
    for (let r = 0; r <= zSeg; r++) {
      const z = z0 + ((z1 - z0) * r) / zSeg;
      for (let c = 0; c <= phiSeg; c++) {
        const phi = phi0 + ((phi1 - phi0) * c) / phiSeg;
        const n = this.normal(z, phi);
        const p = this.point(z, phi, 0);
        p.addScaledVector(n, off);
        pts.push(p);
        nrm.push(n);
      }
    }
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const push = (i: number) => {
      pos.push(pts[i].x, pts[i].y, pts[i].z);
      nor.push(nrm[i].x, nrm[i].y, nrm[i].z);
      uv.push(pts[i].z * uvScale, pts[i].x * uvScale);
    };
    for (let r = 0; r < zSeg; r++) {
      for (let c = 0; c < phiSeg; c++) {
        const i00 = r * W + c;
        const i01 = r * W + c + 1;
        const i10 = (r + 1) * W + c;
        const i11 = (r + 1) * W + c + 1;
        push(i00);
        push(i01);
        push(i11);
        push(i00);
        push(i11);
        push(i10);
      }
    }
    // orientation sanity: make sure the first triangle faces along the stored normal
    const a = new THREE.Vector3(pos[0], pos[1], pos[2]);
    const b = new THREE.Vector3(pos[3], pos[4], pos[5]);
    const c = new THREE.Vector3(pos[6], pos[7], pos[8]);
    const face = new THREE.Vector3().crossVectors(b.sub(a), c.sub(a));
    if (face.dot(new THREE.Vector3(nor[0], nor[1], nor[2])) < 0) {
      flipWinding(pos, uv);
      for (let i = 0; i < nor.length; i += 9) {
        // normals stay per-vertex outward: only vertex order changed, swap their entries as well
        for (let k = 0; k < 3; k++) {
          const t = nor[i + 3 + k];
          nor[i + 3 + k] = nor[i + 6 + k];
          nor[i + 6 + k] = t;
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  /** Full-circumference band (shut line / belt line) between two stations. */
  band(z0: number, z1: number, off: number, zSeg = 2, cols = 72): THREE.BufferGeometry {
    return this.patch(z0, z1, 0, TAU, off, zSeg, cols);
  }
}

// ---------------------------------------------------------------------------------------------
// Airfoil wing loft
// ---------------------------------------------------------------------------------------------

export interface WingSection {
  x: number;
  y: number;
  zLead: number;
  zTrail: number;
  thick: number;
  camber?: number;
}

export interface WingOptions {
  spanRows?: number;
  chordPts?: number;
  rootCap?: boolean;
  tipCap?: boolean;
  crease?: number;
}

function nacaHalf(t: number): number {
  return 0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1036 * t * t * t * t;
}
const NACA_PEAK = (() => {
  let m = 0;
  for (let t = 0; t <= 1; t += 0.005) m = Math.max(m, nacaHalf(t));
  return m;
})();

/** Smooth spline-lofted wing: define the right-hand (+X) half; use mirrorX() for the left. */
export class Wing {
  private readonly secs: WingSection[];
  private readonly opts: WingOptions;

  constructor(sections: WingSection[], opts: WingOptions = {}) {
    this.secs = sections;
    this.opts = opts;
  }

  /** u runs 0..(sections-1) */
  section(u: number): WingSection {
    const s = this.secs;
    const n = s.length;
    const uc = Math.min(Math.max(u, 0), n - 1);
    const i = Math.min(Math.floor(uc), n - 2);
    const t = uc - i;
    const p0 = s[Math.max(i - 1, 0)];
    const a = s[i];
    const b = s[i + 1];
    const p3 = s[Math.min(i + 2, n - 1)];
    const f = (k: 'x' | 'y' | 'zLead' | 'zTrail' | 'thick') => cr(p0[k], a[k], b[k], p3[k], t);
    return {
      x: f('x'),
      y: f('y'),
      zLead: f('zLead'),
      zTrail: f('zTrail'),
      thick: Math.max(f('thick'), 0.004),
      camber: cr(p0.camber ?? 0, a.camber ?? 0, b.camber ?? 0, p3.camber ?? 0, t),
    };
  }

  /** Point on the wing skin. surf: +1 upper, -1 lower, 0 camber line. u in section index space. */
  point(u: number, t: number, surf: 1 | -1 | 0 = 1, off = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const s = this.section(u);
    const tc = Math.min(Math.max(t, 0), 1);
    const half = (s.thick * 0.5 * nacaHalf(tc)) / NACA_PEAK;
    const camber = (s.camber ?? 0) * 4 * tc * (1 - tc);
    return out.set(s.x, s.y + camber + surf * (half + off), s.zLead + (s.zTrail - s.zLead) * tc);
  }

  geometry(): THREE.BufferGeometry {
    const K = this.opts.chordPts ?? 26;
    const segs = this.secs.length - 1;
    const per = this.opts.spanRows ?? 10;
    const rowsN = segs * per;
    const M = K * 2;
    const rings: THREE.Vector3[][] = [];
    for (let r = 0; r <= rowsN; r++) {
      const u = (r / rowsN) * segs;
      const ring: THREE.Vector3[] = [];
      for (let k = 0; k <= K; k++) {
        const t = (1 - Math.cos((Math.PI * k) / K)) / 2;
        ring.push(this.point(u, t, 1));
      }
      for (let k = K - 1; k >= 1; k--) {
        const t = (1 - Math.cos((Math.PI * k) / K)) / 2;
        ring.push(this.point(u, t, -1));
      }
      rings.push(ring);
    }
    const pos: number[] = [];
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let r = 0; r < rowsN; r++) {
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        tri(rings[r][i], rings[r + 1][i], rings[r + 1][j]);
        tri(rings[r][i], rings[r + 1][j], rings[r][j]);
      }
    }
    const capFan = (ring: THREE.Vector3[], reverse: boolean) => {
      const c = new THREE.Vector3();
      ring.forEach((p) => c.add(p));
      c.multiplyScalar(1 / ring.length);
      for (let i = 0; i < M; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % M];
        if (reverse) tri(c, b, a);
        else tri(c, a, b);
      }
    };
    const bodyEnd = pos.length;
    capFan(rings[rowsN], false);
    const tipEnd = pos.length;
    capFan(rings[0], true);
    // Pick winding from the closed solid, then drop the caps that were not asked for.
    if (signedVolume(pos) < 0) flipWinding(pos);
    let out = pos;
    if (this.opts.rootCap === false) out = out.slice(0, tipEnd);
    if (this.opts.tipCap === false) out = out.slice(0, bodyEnd).concat(out.slice(tipEnd));
    return finalize(out, null, this.opts.crease ?? 0.95);
  }
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

/** Clone, optionally transform, and mirror across X with correct winding and normals. */
export function mirrorX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
    if (nor) nor.setX(i, -nor.getX(i));
  }
  const swap = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined) => {
    if (!attr) return;
    const sz = attr.itemSize;
    for (let i = 0; i < attr.count; i += 3) {
      for (let k = 0; k < sz; k++) {
        const a = attr.getComponent(i + 1, k);
        const b = attr.getComponent(i + 2, k);
        attr.setComponent(i + 1, k, b);
        attr.setComponent(i + 2, k, a);
      }
    }
  };
  swap(pos);
  swap(nor);
  swap(uv);
  return g;
}

export function transformed(
  src: THREE.BufferGeometry,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  g.applyMatrix4(m);
  return g;
}

export function roundedBox(w: number, h: number, d: number, radius = 0.012, segments = 3): THREE.BufferGeometry {
  const r = Math.min(radius, w * 0.49, h * 0.49, d * 0.49);
  return new RoundedBoxGeometry(w, h, d, segments, r);
}

export function tubeGeo(
  points: [number, number, number][],
  radius: number,
  tubular = 24,
  radial = 8,
  closed = false
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    closed,
    'catmullrom',
    0.5
  );
  const geo = new THREE.TubeGeometry(curve, tubular, radius, radial, closed);
  return geo;
}

/** Coil spring along +Y starting at the origin. */
export function helixGeo(radius: number, length: number, turns: number, tubeR: number, radial = 6): THREE.BufferGeometry {
  const perTurn = 14;
  const n = Math.max(2, Math.round(turns * perTurn));
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / perTurn) * TAU;
    pts.push([Math.cos(a) * radius, (length * i) / n, Math.sin(a) * radius]);
  }
  return tubeGeo(pts, tubeR, n * 2, radial);
}

/** Pitched turbine fan lying in the XZ plane (axis +Y). */
export function fanGeo(radius: number, hubRadius: number, blades: number, thickness: number, pitch: number): THREE.BufferGeometry {
  const len = radius - hubRadius;
  const shape = new THREE.Shape();
  shape.moveTo(0, -len * 0.16);
  shape.lineTo(len, -len * 0.07);
  shape.lineTo(len * 1.0, len * 0.11);
  shape.lineTo(0, len * 0.17);
  shape.closePath();
  const blade = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  blade.translate(hubRadius * 0.85, 0, -thickness / 2);
  blade.rotateX(-Math.PI / 2);
  blade.rotateX(pitch);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < blades; i++) {
    const g = blade.clone();
    g.rotateY((i / blades) * TAU);
    parts.push(g);
  }
  blade.dispose();
  const hub = new THREE.CylinderGeometry(hubRadius, hubRadius * 1.15, thickness * 3.2, 20);
  parts.push(hub);
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged ?? new THREE.BufferGeometry();
}

/** Orientation that sends local +Y onto a surface normal. */
export function eulerFromNormal(n: THREE.Vector3, spin = 0): THREE.Euler {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  if (spin !== 0) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin));
  return new THREE.Euler().setFromQuaternion(q);
}

/** Debug helper: triangle count of a geometry. */
export function triCount(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : g.attributes.position.count / 3;
}

/** Stamp one template geometry at many transforms and return a single merged geometry. */
export function scatterGeo(template: THREE.BufferGeometry, mats: THREE.Matrix4[]): THREE.BufferGeometry {
  const t = template.index ? template.toNonIndexed() : template;
  if (!t.attributes.normal) t.computeVertexNormals();
  const tp = t.attributes.position;
  const tn = t.attributes.normal;
  const tu = t.attributes.uv;
  const n = tp.count;
  const pos = new Float32Array(mats.length * n * 3);
  const nor = new Float32Array(mats.length * n * 3);
  const uv = new Float32Array(mats.length * n * 2);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  mats.forEach((m, mi) => {
    nm.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(tp, i).applyMatrix4(m);
      pos.set([v.x, v.y, v.z], (mi * n + i) * 3);
      v.fromBufferAttribute(tn, i).applyMatrix3(nm).normalize();
      nor.set([v.x, v.y, v.z], (mi * n + i) * 3);
      if (tu) uv.set([tu.getX(i), tu.getY(i)], (mi * n + i) * 2);
    }
  });
  if (t !== template) t.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Cylinder strut between two points. */
export function strutGeo(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 12, rEnd = r): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(rEnd, r, Math.max(len, 0.001), seg, 1);
  const dir = b.clone().sub(a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** Helical coil spring wrapped around the segment a->b. */
export function springBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, turns: number, tubeR: number): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = helixGeo(radius, len, turns, tubeR, 6);
  const dir = b.clone().sub(a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(a.x, a.y, a.z);
  return g;
}
