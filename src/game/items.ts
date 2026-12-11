import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeneratedLaneChoice } from '../utils/cardCollection';
import { ProceduralTextures } from './textures';
import { TrackData, TrackSample } from './track';
import { PlayerModelDetail, SUB_ITEMS, SubItemType } from './types';

export const QUIZ_ROW_S: readonly number[] = [0.48, 0.95];
export const LANE_LATERALS: readonly number[] = [-10.5, -3.5, 3.5, 10.5];

export interface QuizLaneSlot {
  laneIndex: number;
  lateral: number;
  kind: SubItemType;
  group: THREE.Group;
  spinner: THREE.Group;
  kindMeshes: Record<SubItemType, THREE.Group>;
  subSpinners: THREE.Object3D[];
  pedestalRing: THREE.Mesh | null;
  pedestalMat: THREE.MeshBasicMaterial | null;
  portalVeilMat: THREE.ShaderMaterial | null;
  padMat: THREE.MeshBasicMaterial;
  signCanvas: HTMLCanvasElement;
  signCtx: CanvasRenderingContext2D;
  signTexture: THREE.CanvasTexture;
  basePhase: number;
}

export interface QuizGateRow {
  rowIndex: number;
  s: number;
  active: boolean;
  respawnTimer: number;
  lanes: QuizLaneSlot[];
}

export interface ActiveMissile {
  ownerId: string;
  targetId: string | null;
  s: number;
  lateral: number;
  speed: number;
  homingStrength: number;
  stunDuration: number;
  ttl: number;
  mesh: THREE.Group;
  haloMesh?: THREE.Mesh;
}

export interface ActiveLaser {
  ownerId: string;
  s: number;
  lateral: number;
  speed: number;
  beamWidth: number;
  stunDuration: number;
  ttl: number;
  mesh: THREE.Group;
  coilMesh?: THREE.Mesh;
}

export interface ActiveMine {
  ownerId: string;
  s: number;
  lateral: number;
  hitRadius: number;
  stunDuration: number;
  ttl: number;
  graceTimer: number;
  baseScale: number;
  mesh: THREE.Group;
}

export interface ActiveBombStrike {
  ownerId: string;
  targetId: string;
  s: number;
  lateral: number;
  lockTimer: number;
  blastTimer: number;
  detonated: boolean;
  damageApplied: boolean;
  blastRadius: number;
  stunDuration: number;
  group: THREE.Group;
  reticleMesh: THREE.Mesh;
  outerReticleMesh?: THREE.Mesh;
  haloMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
  coreBeamMesh: THREE.Mesh;
  domeMesh: THREE.Mesh;
}

export interface ActiveShockwave {
  active: boolean;
  elapsed: number;
  duration: number;
  maxRadius: number;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
}

export interface ActiveHitBurst {
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
  group: THREE.Group;
  sphereMesh: THREE.Mesh;
  pillarMesh: THREE.Mesh;
  sphereMat: THREE.MeshBasicMaterial;
  pillarMat: THREE.MeshBasicMaterial;
  sparkPoints?: THREE.Points;
  sparkGeo?: THREE.BufferGeometry;
  sparkMat?: THREE.PointsMaterial;
  sparkPositions?: Float32Array;
  sparkVels?: Float32Array;
}

export interface ActiveDashRing {
  active: boolean;
  elapsed: number;
  duration: number;
  maxRadius: number;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
}

const _sample: TrackSample = {
  s: 0,
  arcLength: 0,
  position: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bankAngle: 0,
};
const _left = new THREE.Vector3();
const _orthoUp = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpQuat = new THREE.Quaternion();
const _m4 = new THREE.Matrix4();
const _colorTmp = new THREE.Color();

function wrapJapaneseText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';
  for (const ch of chars) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length === 2) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current);
  }
  if (lines.length === 2 && chars.join('').length > (lines[0] + lines[1]).length) {
    lines[1] = lines[1].slice(0, Math.max(1, lines[1].length - 1)) + '…';
  }
  return lines;
}

function mergeNormalizedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged ?? new THREE.BufferGeometry();
}

export class TrackItemSystem {
  private scene: THREE.Scene;
  private track: TrackData;
  private courseTextures?: ProceduralTextures;
  private detailTier: PlayerModelDetail;
  public rows: QuizGateRow[] = [];
  public missiles: ActiveMissile[] = [];
  public lasers: ActiveLaser[] = [];
  public mines: ActiveMine[] = [];
  public bombStrikes: ActiveBombStrike[] = [];
  public shockwaves: ActiveShockwave[] = [];
  public hitBursts: ActiveHitBurst[] = [];
  public dashRings: ActiveDashRing[] = [];
  private dashStreaks: ActiveDashRing[] = [];
  private vfxPoolGroup: THREE.Group;
  private showItems = true;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private portalTimeUniform = { value: 0 };

  // Shared hazard geometries & materials
  private missileBodyGeo: THREE.BufferGeometry;
  private missileFinsGeo: THREE.BufferGeometry | null = null;
  private missileTailGeo: THREE.BufferGeometry;
  private missileMat: THREE.MeshStandardMaterial;
  private missileMetallicMat: THREE.MeshStandardMaterial;
  private missileGlowMat: THREE.MeshBasicMaterial;

  private laserCoreGeo: THREE.BufferGeometry;
  private laserOuterGeo: THREE.BufferGeometry;
  private laserHelixGeo: THREE.BufferGeometry | null = null;
  private laserTipConeGeo: THREE.BufferGeometry | null = null;
  private laserCoreMat: THREE.MeshBasicMaterial;
  private laserOuterMat: THREE.MeshBasicMaterial;

  private mineCoreGeo: THREE.BufferGeometry;
  private mineSpikeRingGeo: THREE.BufferGeometry;
  private mineOuterRingGeo: THREE.BufferGeometry;
  private mineDangerZoneGeo: THREE.BufferGeometry | null = null;
  private mineBeaconGeo: THREE.BufferGeometry;
  private mineMat: THREE.MeshStandardMaterial;
  private mineMetallicMat: THREE.MeshStandardMaterial;
  private mineBeaconMat: THREE.MeshBasicMaterial;
  private mineDangerZoneMat: THREE.MeshBasicMaterial;

  private bombReticleGeo: THREE.BufferGeometry;
  private bombOuterReticleGeo: THREE.BufferGeometry | null = null;
  private bombHaloGeo: THREE.BufferGeometry;
  private bombBeamGeo: THREE.BufferGeometry;
  private bombCoreBeamGeo: THREE.BufferGeometry;
  private bombDomeGeo: THREE.BufferGeometry;
  private bombReticleMat: THREE.MeshBasicMaterial;
  private bombBeamMat: THREE.MeshBasicMaterial;
  private bombCoreBeamMat: THREE.MeshBasicMaterial;
  private bombDomeMat: THREE.MeshBasicMaterial;

  private shockwaveGeo: THREE.BufferGeometry;
  private dashRingGeo: THREE.BufferGeometry;
  private dashStreakGeo: THREE.BufferGeometry | null = null;
  private burstSphereGeo: THREE.BufferGeometry;
  private burstPillarGeo: THREE.BufferGeometry;

  constructor(
    scene: THREE.Scene,
    track: TrackData,
    maxAnisotropy = 4,
    courseTextures?: ProceduralTextures,
    detailTier: PlayerModelDetail = 'hero'
  ) {
    this.scene = scene;
    this.track = track;
    this.courseTextures = courseTextures;
    this.detailTier = detailTier;
    this.vfxPoolGroup = new THREE.Group();
    this.scene.add(this.vfxPoolGroup);

    const isHero = detailTier === 'hero';
    const isUltraPlus = detailTier === 'hero' || detailTier === 'ultra';

    // Shared sleek metallic armor material for sculpted item casings
    const artifactArmorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.86,
        roughness: 0.22,
      })
    );

    // 1. Boost pickup
    const boostCoreGeo = this.trackGeo(new THREE.ConeGeometry(0.84, 1.7, isHero ? 8 : 6));
    boostCoreGeo.rotateX(Math.PI / 2);
    const boostRingGeo = this.trackGeo(new THREE.TorusGeometry(1.14, 0.13, 8, isHero ? 28 : 22));
    const boostFinGeo = isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(2.15, 0.08, 0.55)) : null;
    const boostMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: isHero ? 2.6 : 2.4,
        metalness: 0.4,
        roughness: 0.2,
      })
    );

    // 2. Laser pickup
    const laserPickBarGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 2.1, isHero ? 14 : 10));
    laserPickBarGeo.rotateX(Math.PI / 2);
    const laserPickRingGeo = this.trackGeo(new THREE.TorusGeometry(0.95, 0.1, 8, isHero ? 24 : 20));
    const laserCasingGeo = isUltraPlus
      ? this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.68, 8))
      : null;
    if (laserCasingGeo) laserCasingGeo.rotateX(Math.PI / 2);
    const laserPickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf87171,
        emissive: 0xef4444,
        emissiveIntensity: 2.5,
        metalness: 0.35,
        roughness: 0.18,
      })
    );

    // 3. Spread Missile pickup
    const spreadPickConeGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 1.35, isHero ? 10 : 8));
    spreadPickConeGeo.rotateX(Math.PI / 2);
    const spreadRackGeo = isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(1.45, 0.12, 0.32)) : null;
    const spreadPickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfda4af,
        emissive: 0xfb7185,
        emissiveIntensity: 2.35,
        metalness: 0.35,
        roughness: 0.2,
      })
    );

    // 4. Leader Bomb pickup
    const bombPickSphereGeo = this.trackGeo(new THREE.SphereGeometry(0.72, isHero ? 18 : 14, isHero ? 14 : 12));
    const bombPickRingGeo = this.trackGeo(new THREE.TorusGeometry(1.12, 0.11, 8, isHero ? 26 : 22));
    bombPickRingGeo.rotateX(Math.PI / 2);
    const bombPickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xf97316,
        emissiveIntensity: 2.45,
        metalness: 0.4,
        roughness: 0.2,
      })
    );

    // 5. Mega Mine pickup
    const minePickCoreGeo = this.trackGeo(new THREE.OctahedronGeometry(0.84, 0));
    const minePickRingGeo = this.trackGeo(new THREE.TorusGeometry(1.18, 0.13, 8, isHero ? 26 : 22));
    minePickRingGeo.rotateX(Math.PI / 2);
    const minePickProngGeo = isUltraPlus ? this.trackGeo(new THREE.ConeGeometry(0.14, 0.55, 6)) : null;
    const minePickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        emissive: 0xa855f7,
        emissiveIntensity: 2.45,
        metalness: 0.35,
        roughness: 0.2,
      })
    );

    // 6. Glow Boost pickup
    const glowPickStarGeo = this.trackGeo(new THREE.OctahedronGeometry(0.78, 1));
    const glowPickRingGeo = this.trackGeo(new THREE.TorusGeometry(1.16, 0.1, 8, isHero ? 28 : 24));
    const glowPickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 2.6,
        metalness: 0.2,
        roughness: 0.15,
      })
    );

    // 7. Hover Glide pickup
    const hoverPickWingGeo = this.trackGeo(new THREE.BoxGeometry(2.1, 0.18, 0.72));
    const hoverPickRingGeo = this.trackGeo(new THREE.TorusGeometry(1.05, 0.11, 8, isHero ? 26 : 22));
    hoverPickRingGeo.rotateX(Math.PI / 2);
    const hoverPickMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x14b8a6,
        emissiveIntensity: 2.35,
        metalness: 0.3,
        roughness: 0.2,
      })
    );

    // 8. Shield pickup
    const shieldGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.98, isHero ? 2 : 1));
    const shieldWireMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        wireframe: true,
      })
    );
    const shieldCoreGeo = this.trackGeo(new THREE.OctahedronGeometry(0.58, 0));
    const shieldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
        metalness: 0.3,
        roughness: 0.2,
      })
    );

    // 9. EMP pickup
    const empSphereGeo = this.trackGeo(new THREE.SphereGeometry(0.54, isHero ? 16 : 12, isHero ? 16 : 12));
    const empRingGeoA = this.trackGeo(new THREE.TorusGeometry(1.06, 0.09, 8, isHero ? 26 : 22));
    const empRingGeoB = this.trackGeo(new THREE.TorusGeometry(1.06, 0.09, 8, isHero ? 26 : 22));
    empRingGeoB.rotateY(Math.PI / 2);
    const empMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.4,
        metalness: 0.3,
        roughness: 0.18,
      })
    );

    // Wide holographic floor gate pad + 34m approach runway guide for each of the 4 lanes
    const floorPadGeo = this.trackGeo(new THREE.PlaneGeometry(6.5, 6.4));
    floorPadGeo.rotateX(-Math.PI / 2);
    floorPadGeo.rotateY(Math.PI);
    const approachStripGeo = this.trackGeo(new THREE.PlaneGeometry(6.1, 34));
    approachStripGeo.rotateX(-Math.PI / 2);
    approachStripGeo.rotateY(Math.PI);

    const pedestalRingGeo = isUltraPlus
      ? this.trackGeo(new THREE.TorusGeometry(1.75, 0.09, 8, 28))
      : null;
    if (pedestalRingGeo) pedestalRingGeo.rotateX(Math.PI / 2);

    const portalVeilGeo = isHero ? this.trackGeo(new THREE.PlaneGeometry(6.1, 4.45)) : null;

    // Overhead signboard plane + sculpted portal frame
    const signGeo = this.trackGeo(new THREE.PlaneGeometry(6.4, 2.5));
    const strutMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x162235,
        emissive: 0x0ea5e9,
        emissiveIntensity: isHero ? 0.65 : 0.45,
        metalness: 0.82,
        roughness: 0.24,
      })
    );
    const strutNeonMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
      })
    );

    let mergedPortalSolidGeo: THREE.BufferGeometry | null = null;
    let mergedPortalNeonGeo: THREE.BufferGeometry | null = null;
    if (isUltraPlus) {
      const solidParts: THREE.BufferGeometry[] = [];
      const neonParts: THREE.BufferGeometry[] = [];

      const plinth = new THREE.BoxGeometry(0.62, 0.45, 0.72);
      const colLower = new THREE.BoxGeometry(0.28, 3.2, 0.34);
      const colUpper = new THREE.BoxGeometry(0.24, 1.85, 0.28);
      const crossBeam = new THREE.BoxGeometry(6.7, 0.22, 0.34);
      const upperHood = new THREE.BoxGeometry(6.85, 0.14, 0.48);
      const gusset = new THREE.BoxGeometry(0.18, 0.85, 0.26);
      const neonCol = new THREE.BoxGeometry(0.08, 4.5, 0.12);
      const neonTop = new THREE.BoxGeometry(6.2, 0.07, 0.12);

      [-3.24, 3.24].forEach((px) => {
        const pL = plinth.clone();
        pL.translate(px, 0.225, 0);
        solidParts.push(pL);

        const c1 = colLower.clone();
        c1.translate(px, 1.85, 0);
        solidParts.push(c1);

        const c2 = colUpper.clone();
        c2.rotateZ(px > 0 ? 0.08 : -0.08);
        c2.translate(px - (px > 0 ? 0.06 : -0.06), 4.18, 0);
        solidParts.push(c2);

        const gs = gusset.clone();
        gs.rotateZ(px > 0 ? 0.68 : -0.68);
        gs.translate(px - (px > 0 ? 0.32 : -0.32), 4.66, 0);
        solidParts.push(gs);

        const nc = neonCol.clone();
        nc.translate(px - (px > 0 ? 0.15 : -0.15), 2.5, 0);
        neonParts.push(nc);
      });

      const cb = crossBeam.clone();
      cb.translate(0, 4.95, 0.06);
      solidParts.push(cb);
      const uh = upperHood.clone();
      uh.translate(0, 5.14, 0.02);
      solidParts.push(uh);
      const nt = neonTop.clone();
      nt.translate(0, 4.82, -0.06);
      neonParts.push(nt);

      plinth.dispose();
      colLower.dispose();
      colUpper.dispose();
      crossBeam.dispose();
      upperHood.dispose();
      gusset.dispose();
      neonCol.dispose();
      neonTop.dispose();

      mergedPortalSolidGeo = this.trackGeo(mergeNormalizedParts(solidParts));
      mergedPortalNeonGeo = this.trackGeo(mergeNormalizedParts(neonParts));
      solidParts.forEach((g) => g.dispose());
      neonParts.forEach((g) => g.dispose());
    }

    const strutGeo = !isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(0.18, 4.9, 0.22)) : null;
    const strutBaseGeo = !isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.48)) : null;
    const strutNeonGeo = !isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(0.06, 4.5, 0.08)) : null;
    const topCrossbarGeo = !isUltraPlus ? this.trackGeo(new THREE.BoxGeometry(6.6, 0.14, 0.22)) : null;

    // Active hazard shared geometries/materials
    this.missileBodyGeo = this.trackGeo(new THREE.ConeGeometry(0.48, 2.2, isHero ? 14 : 10));
    this.missileBodyGeo.rotateX(Math.PI / 2);
    this.missileTailGeo = this.trackGeo(new THREE.ConeGeometry(0.38, isHero ? 2.35 : 1.8, 10));
    this.missileTailGeo.rotateX(-Math.PI / 2);
    if (isUltraPlus) {
      const mCollar = new THREE.CylinderGeometry(0.44, 0.46, 0.72, 10);
      mCollar.rotateX(Math.PI / 2);
      const mFin = new THREE.BoxGeometry(0.08, 0.95, 0.68);
      const mFinH = new THREE.BoxGeometry(0.95, 0.08, 0.68);
      const finParts: THREE.BufferGeometry[] = [];
      mCollar.translate(0, 0, -0.58);
      finParts.push(mCollar);
      const f1 = mFin.clone();
      f1.translate(0, 0, -0.72);
      const f2 = mFinH.clone();
      f2.translate(0, 0, -0.72);
      finParts.push(f1, f2);
      this.missileFinsGeo = this.trackGeo(mergeNormalizedParts(finParts));
      mCollar.dispose();
      mFin.dispose();
      mFinH.dispose();
      f1.dispose();
      f2.dispose();
    }
    this.missileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xff1f4b,
        emissiveIntensity: 2.9,
        roughness: 0.18,
      })
    );
    this.missileMetallicMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x4c0519,
        emissiveIntensity: 0.85,
        metalness: 0.85,
        roughness: 0.24,
      })
    );
    this.missileGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    this.laserCoreGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 24, 12));
    this.laserCoreGeo.rotateX(Math.PI / 2);
    this.laserOuterGeo = this.trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 24, 12));
    this.laserOuterGeo.rotateX(Math.PI / 2);
    if (isUltraPlus) {
      const helixPts: THREE.Vector3[] = [];
      const turns = 4;
      const segs = 40;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const ang = t * Math.PI * 2 * turns;
        helixPts.push(new THREE.Vector3(Math.cos(ang) * 0.64, Math.sin(ang) * 0.64, (t - 0.5) * 23));
      }
      const helixCurve = new THREE.CatmullRomCurve3(helixPts);
      this.laserHelixGeo = this.trackGeo(new THREE.TubeGeometry(helixCurve, 44, 0.09, 6, false));
      this.laserTipConeGeo = this.trackGeo(new THREE.ConeGeometry(1.1, 3.2, 14, 1, true));
      this.laserTipConeGeo.rotateX(-Math.PI / 2);
    }
    this.laserCoreMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.laserOuterMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff2244,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // Oversized, bright, unmistakable Mega Shock Mine
    if (isUltraPlus) {
      const coreIco = new THREE.IcosahedronGeometry(1.12, 0);
      const spikeCone = new THREE.ConeGeometry(0.22, 0.88, 6);
      const mParts: THREE.BufferGeometry[] = [coreIco];
      const dirs: [number, number, number, number, number, number][] = [
        [0, 1.32, 0, 0, 0, 0],
        [0, -1.32, 0, Math.PI, 0, 0],
        [1.32, 0, 0, 0, 0, -Math.PI / 2],
        [-1.32, 0, 0, 0, 0, Math.PI / 2],
        [0, 0, 1.32, Math.PI / 2, 0, 0],
        [0, 0, -1.32, -Math.PI / 2, 0, 0],
      ];
      const spClones: THREE.BufferGeometry[] = [];
      for (const [px, py, pz, rx, ry, rz] of dirs) {
        const sp = spikeCone.clone();
        sp.rotateX(rx);
        sp.rotateY(ry);
        sp.rotateZ(rz);
        sp.translate(px, py, pz);
        mParts.push(sp);
        spClones.push(sp);
      }
      this.mineCoreGeo = this.trackGeo(mergeNormalizedParts(mParts));
      coreIco.dispose();
      spikeCone.dispose();
      spClones.forEach((g) => g.dispose());

      this.mineDangerZoneGeo = this.trackGeo(new THREE.RingGeometry(2.2, 2.75, 28));
      this.mineDangerZoneGeo.rotateX(-Math.PI / 2);
    } else {
      this.mineCoreGeo = this.trackGeo(new THREE.IcosahedronGeometry(1.15, 0));
    }
    this.mineSpikeRingGeo = this.trackGeo(new THREE.TorusGeometry(1.65, 0.18, 10, 24));
    this.mineSpikeRingGeo.rotateX(Math.PI / 2);
    this.mineOuterRingGeo = this.trackGeo(new THREE.TorusGeometry(2.1, 0.11, 8, 28));
    this.mineOuterRingGeo.rotateX(Math.PI / 2);
    this.mineBeaconGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 1.2, isHero ? 6.2 : 4.6, 14, 1, true));
    this.mineMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 2.8,
        roughness: 0.2,
      })
    );
    this.mineMetallicMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b0764,
        emissive: 0x7e22ce,
        emissiveIntensity: 1.1,
        metalness: 0.8,
        roughness: 0.24,
      })
    );
    this.mineBeaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.mineDangerZoneMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd946ef,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // Orbital 1st-Place SatelliteLaser geometries/materials
    this.bombReticleGeo = this.trackGeo(new THREE.RingGeometry(1.9, 2.75, 32));
    this.bombReticleGeo.rotateX(-Math.PI / 2);
    if (isUltraPlus) {
      this.bombOuterReticleGeo = this.trackGeo(new THREE.RingGeometry(3.2, 3.65, 32));
      this.bombOuterReticleGeo.rotateX(-Math.PI / 2);
    }
    this.bombHaloGeo = this.trackGeo(new THREE.TorusGeometry(2.6, 0.14, 10, 32));
    this.bombHaloGeo.rotateX(Math.PI / 2);
    this.bombBeamGeo = this.trackGeo(new THREE.CylinderGeometry(0.85, 2.4, 85, 18, 1, true));
    this.bombCoreBeamGeo = this.trackGeo(new THREE.CylinderGeometry(0.35, 0.72, 85, 14, 1, true));
    this.bombDomeGeo = this.trackGeo(new THREE.SphereGeometry(1, 20, 14));
    this.bombReticleMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bombBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bombCoreBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bombDomeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffedd5,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    this.shockwaveGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.16, 8, 28));
    this.shockwaveGeo.rotateX(Math.PI / 2);
    this.dashRingGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.085, 8, 24));
    if (isUltraPlus) {
      this.dashStreakGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 6.2, 8));
      this.dashStreakGeo.rotateX(Math.PI / 2);
    }
    this.burstSphereGeo = this.trackGeo(new THREE.SphereGeometry(1, 14, 10));
    this.burstPillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.35, 1.35, 14, 12, 1, true));

    // Pre-allocate zero-GC VFX object pools so turbo/gate/hit bursts never allocate or link shaders mid-race
    for (let i = 0; i < 14; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.vfxPoolGroup.add(mesh);
      this.shockwaves.push({
        active: false,
        elapsed: 0,
        duration: 0.5,
        maxRadius: 12,
        mesh,
        material: mat,
      });
    }

    for (let i = 0; i < 16; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(this.dashRingGeo, mat);
      mesh.visible = false;
      this.vfxPoolGroup.add(mesh);
      this.dashRings.push({
        active: false,
        elapsed: 0,
        duration: 0.45,
        maxRadius: 5,
        mesh,
        material: mat,
      });
    }

    if (this.dashStreakGeo) {
      for (let i = 0; i < 10; i++) {
        const sMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const sMesh = new THREE.Mesh(this.dashStreakGeo, sMat);
        sMesh.visible = false;
        this.vfxPoolGroup.add(sMesh);
        this.dashStreaks.push({
          active: false,
          elapsed: 0,
          duration: 0.4,
          maxRadius: 1.5,
          mesh: sMesh,
          material: sMat,
        });
      }
    }

    const sparkCount = isHero ? 26 : 16;
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const sphereMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const pillarMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const sphereMesh = new THREE.Mesh(this.burstSphereGeo, sphereMat);
      const pillarMesh = new THREE.Mesh(this.burstPillarGeo, pillarMat);
      pillarMesh.position.y = 6.5;
      group.add(sphereMesh, pillarMesh);

      let sparkPoints: THREE.Points | undefined;
      let sparkGeo: THREE.BufferGeometry | undefined;
      let sparkMat: THREE.PointsMaterial | undefined;
      let sparkPositions: Float32Array | undefined;
      let sparkVels: Float32Array | undefined;

      if (this.detailTier !== 'standard') {
        sparkPositions = new Float32Array(sparkCount * 3);
        sparkVels = new Float32Array(sparkCount * 3);
        sparkGeo = this.trackGeo(new THREE.BufferGeometry());
        sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
        sparkMat = this.trackMat(
          new THREE.PointsMaterial({
            map: this.courseTextures?.particleGlow ?? null,
            color: 0xffffff,
            size: isHero ? 2.1 : 1.55,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        sparkPoints.frustumCulled = false;
        group.add(sparkPoints);
      }

      this.vfxPoolGroup.add(group);
      this.hitBursts.push({
        active: false,
        elapsed: 0,
        duration: 0.52,
        maxScale: 5.2,
        group,
        sphereMesh,
        pillarMesh,
        sphereMat,
        pillarMat,
        sparkPoints,
        sparkGeo,
        sparkMat,
        sparkPositions,
        sparkVels,
      });
    }

    const allKinds: SubItemType[] = [
      'boost',
      'laser',
      'spread_missile',
      'leader_bomb',
      'mine',
      'glow_boost',
      'hover_glide',
      'shield',
      'emp',
    ];

    const signWidth = isUltraPlus ? 640 : 512;
    const signHeight = isUltraPlus ? 280 : 224;

    const approachMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: courseTextures?.approachRunwayTexture ?? null,
        color: courseTextures ? 0x7dd3fc : 0x0ea5e9,
        transparent: true,
        opacity: courseTextures ? (isHero ? 0.68 : 0.58) : 0.14,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    QUIZ_ROW_S.forEach((rowS, rowIndex) => {
      this.track.sampleAtS(rowS, _sample);
      const rowLeft = _sample.right.clone().negate();
      const rowBasis = new THREE.Matrix4().makeBasis(rowLeft, _sample.up, _sample.tangent);

      const lanes: QuizLaneSlot[] = [];

      LANE_LATERALS.forEach((lat, laneIdx) => {
        const group = new THREE.Group();
        const spinner = new THREE.Group();
        spinner.position.y = 1.95;
        spinner.scale.setScalar(2.05);
        group.add(spinner);

        const subSpinners: THREE.Object3D[] = [];
        const kindMeshes = {} as Record<SubItemType, THREE.Group>;
        for (const k of allKinds) {
          const subGroup = new THREE.Group();
          if (k === 'boost') {
            subGroup.add(new THREE.Mesh(boostCoreGeo, boostMat));
            const r1 = new THREE.Mesh(boostRingGeo, boostMat);
            subGroup.add(r1);
            if (boostFinGeo) {
              const fin = new THREE.Mesh(boostFinGeo, artifactArmorMat);
              subGroup.add(fin);
              const r2 = new THREE.Mesh(boostRingGeo, boostMat);
              r2.scale.setScalar(0.78);
              r2.rotation.y = Math.PI / 3;
              subGroup.add(r2);
              subSpinners.push(r2);
            }
          } else if (k === 'laser') {
            subGroup.add(new THREE.Mesh(laserPickBarGeo, laserPickMat));
            if (laserCasingGeo) {
              subGroup.add(new THREE.Mesh(laserCasingGeo, artifactArmorMat));
            }
            const r1 = new THREE.Mesh(laserPickRingGeo, laserPickMat);
            r1.position.z = 0.45;
            const r2 = new THREE.Mesh(laserPickRingGeo, laserPickMat);
            r2.position.z = -0.45;
            subGroup.add(r1, r2);
            if (isHero) {
              const r3 = new THREE.Mesh(laserPickRingGeo, laserPickMat);
              r3.scale.setScalar(0.75);
              subGroup.add(r3);
              subSpinners.push(r1, r2);
            }
          } else if (k === 'spread_missile') {
            if (spreadRackGeo) {
              const rack = new THREE.Mesh(spreadRackGeo, artifactArmorMat);
              rack.position.z = -0.2;
              subGroup.add(rack);
            }
            [-0.55, 0, 0.55].forEach((ox, idx) => {
              const c = new THREE.Mesh(spreadPickConeGeo, spreadPickMat);
              c.position.set(ox, 0, idx === 1 ? 0.2 : -0.1);
              c.rotation.y = -ox * 0.35;
              subGroup.add(c);
            });
          } else if (k === 'leader_bomb') {
            subGroup.add(new THREE.Mesh(bombPickSphereGeo, bombPickMat));
            const r1 = new THREE.Mesh(bombPickRingGeo, bombPickMat);
            subGroup.add(r1);
            if (isUltraPlus) {
              const r2 = new THREE.Mesh(bombPickRingGeo, artifactArmorMat);
              r2.scale.setScalar(0.86);
              r2.rotation.z = Math.PI / 3;
              subGroup.add(r2);
              subSpinners.push(r2);
            }
          } else if (k === 'mine') {
            subGroup.add(new THREE.Mesh(minePickCoreGeo, minePickMat));
            const ring = new THREE.Mesh(minePickRingGeo, minePickMat);
            subGroup.add(ring);
            if (minePickProngGeo) {
              const prongs = [
                [0, 0.95, 0, 0, 0],
                [0, -0.95, 0, Math.PI, 0],
                [0.95, 0, 0, 0, -Math.PI / 2],
                [-0.95, 0, 0, 0, Math.PI / 2],
              ];
              for (const [px, py, pz, rx, rz] of prongs) {
                const p = new THREE.Mesh(minePickProngGeo, artifactArmorMat);
                p.position.set(px, py, pz);
                p.rotation.set(rx, 0, rz);
                subGroup.add(p);
              }
              subSpinners.push(ring);
            }
          } else if (k === 'glow_boost') {
            subGroup.add(new THREE.Mesh(glowPickStarGeo, glowPickMat));
            const r1 = new THREE.Mesh(glowPickRingGeo, glowPickMat);
            r1.rotation.x = Math.PI / 3;
            const r2 = new THREE.Mesh(glowPickRingGeo, glowPickMat);
            r2.rotation.y = Math.PI / 3;
            subGroup.add(r1, r2);
            if (isUltraPlus) subSpinners.push(r1, r2);
          } else if (k === 'hover_glide') {
            subGroup.add(new THREE.Mesh(hoverPickWingGeo, artifactArmorMat));
            const r = new THREE.Mesh(hoverPickRingGeo, hoverPickMat);
            r.position.y = -0.35;
            subGroup.add(r);
            if (isUltraPlus) {
              const r2 = new THREE.Mesh(hoverPickRingGeo, hoverPickMat);
              r2.position.y = -0.6;
              r2.scale.setScalar(0.75);
              subGroup.add(r2);
              subSpinners.push(r2);
            }
          } else if (k === 'shield') {
            subGroup.add(new THREE.Mesh(shieldCoreGeo, shieldMat));
            const dome = new THREE.Mesh(shieldGeo, shieldWireMat);
            subGroup.add(dome);
            if (isUltraPlus) {
              const collar = new THREE.Mesh(empRingGeoA, artifactArmorMat);
              collar.rotation.x = Math.PI / 2;
              collar.scale.setScalar(1.02);
              subGroup.add(collar);
              subSpinners.push(dome);
            }
          } else {
            subGroup.add(new THREE.Mesh(empSphereGeo, empMat));
            const r1 = new THREE.Mesh(empRingGeoA, empMat);
            const r2 = new THREE.Mesh(empRingGeoB, empMat);
            subGroup.add(r1, r2);
            if (isUltraPlus) {
              const r3 = new THREE.Mesh(empRingGeoA, artifactArmorMat);
              r3.rotation.x = Math.PI / 3;
              r3.scale.setScalar(0.84);
              subGroup.add(r3);
              subSpinners.push(r1, r2);
            }
          }
          subGroup.visible = k === 'boost';
          spinner.add(subGroup);
          kindMeshes[k] = subGroup;
        }

        const padMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: courseTextures?.gatePadTexture ?? null,
            color: 0x06b6d4,
            transparent: true,
            opacity: courseTextures ? (isHero ? 0.78 : 0.65) : 0.42,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          })
        );
        const padMesh = new THREE.Mesh(floorPadGeo, padMat);
        padMesh.position.y = 0.05;
        group.add(padMesh);

        let pedestalRing: THREE.Mesh | null = null;
        let pedestalMat: THREE.MeshBasicMaterial | null = null;
        if (pedestalRingGeo) {
          pedestalMat = this.trackMat(
            new THREE.MeshBasicMaterial({
              color: 0x22d3ee,
              transparent: true,
              opacity: isHero ? 0.85 : 0.65,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          pedestalRing = new THREE.Mesh(pedestalRingGeo, pedestalMat);
          pedestalRing.position.y = 0.24;
          group.add(pedestalRing);
        }

        let portalVeilMat: THREE.ShaderMaterial | null = null;
        if (portalVeilGeo) {
          portalVeilMat = this.trackMat(
            new THREE.ShaderMaterial({
              uniforms: {
                uTime: this.portalTimeUniform,
                uColor: { value: new THREE.Color(0x06b6d4) },
              },
              vertexShader: /* glsl */ `
                varying vec2 vUv;
                void main() {
                  vUv = uv;
                  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
              `,
              fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform vec3 uColor;
                varying vec2 vUv;
                void main() {
                  float edgeX = pow(abs(vUv.x - 0.5) * 2.0, 2.8);
                  float edgeY = pow(abs(vUv.y - 0.5) * 2.0, 3.0);
                  float scan = 0.5 + 0.5 * sin(vUv.y * 46.0 - uTime * 5.2);
                  float grid = 0.5 + 0.5 * sin(vUv.x * 22.0);
                  float pulse = 0.10 + 0.10 * scan * grid;
                  float frameGlow = max(edgeX, edgeY) * 0.34;
                  float alpha = (pulse + frameGlow) * (1.0 - smoothstep(0.92, 1.0, edgeY));
                  gl_FragColor = vec4(uColor * 1.25, clamp(alpha, 0.0, 0.42));
                }
              `,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.FrontSide,
            })
          );
          const veilMesh = new THREE.Mesh(portalVeilGeo, portalVeilMat);
          veilMesh.position.set(0, 2.38, 0);
          veilMesh.rotation.y = Math.PI;
          group.add(veilMesh);
        }

        const approachMesh = new THREE.Mesh(approachStripGeo, approachMat);
        approachMesh.position.set(0, 0.04, -20);
        group.add(approachMesh);

        // Overhead holographic lane signboard facing approaching player (-tangent)
        const signCanvas = document.createElement('canvas');
        signCanvas.width = signWidth;
        signCanvas.height = signHeight;
        const signCtx = signCanvas.getContext('2d')!;
        const signTexture = new THREE.CanvasTexture(signCanvas);
        signTexture.colorSpace = THREE.SRGBColorSpace;
        signTexture.anisotropy = maxAnisotropy;
        this.textures.push(signTexture);

        const signMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: signTexture,
            transparent: true,
            side: THREE.DoubleSide,
          })
        );
        const signMesh = new THREE.Mesh(signGeo, signMat);
        signMesh.position.set(0, 5.25, 0);
        signMesh.rotation.y = Math.PI;
        group.add(signMesh);

        if (mergedPortalSolidGeo && mergedPortalNeonGeo) {
          group.add(new THREE.Mesh(mergedPortalSolidGeo, strutMat));
          group.add(new THREE.Mesh(mergedPortalNeonGeo, strutNeonMat));
        } else if (strutGeo && strutBaseGeo && strutNeonGeo && topCrossbarGeo) {
          const leftStrut = new THREE.Mesh(strutGeo, strutMat);
          leftStrut.position.set(3.22, 2.45, 0);
          const rightStrut = new THREE.Mesh(strutGeo, strutMat);
          rightStrut.position.set(-3.22, 2.45, 0);
          const leftBoot = new THREE.Mesh(strutBaseGeo, strutMat);
          leftBoot.position.set(3.22, 0.17, 0);
          const rightBoot = new THREE.Mesh(strutBaseGeo, strutMat);
          rightBoot.position.set(-3.22, 0.17, 0);
          const leftNeon = new THREE.Mesh(strutNeonGeo, strutNeonMat);
          leftNeon.position.set(3.11, 2.45, 0);
          const rightNeon = new THREE.Mesh(strutNeonGeo, strutNeonMat);
          rightNeon.position.set(-3.11, 2.45, 0);
          const topCrossbar = new THREE.Mesh(topCrossbarGeo, strutMat);
          topCrossbar.position.set(0, 4.92, 0.08);
          group.add(leftStrut, rightStrut, leftBoot, rightBoot, leftNeon, rightNeon, topCrossbar);
        }

        group.quaternion.setFromRotationMatrix(rowBasis);
        group.position.copy(_sample.position).addScaledVector(_sample.right, lat);
        this.scene.add(group);

        const slot: QuizLaneSlot = {
          laneIndex: laneIdx,
          lateral: lat,
          kind: 'boost',
          group,
          spinner,
          kindMeshes,
          subSpinners,
          pedestalRing,
          pedestalMat,
          portalVeilMat,
          padMat,
          signCanvas,
          signCtx,
          signTexture,
          basePhase: rowIndex * 2.1 + laneIdx * 0.7,
        };

        this.drawSignboard(slot, null, false);
        lanes.push(slot);
      });

      this.rows.push({
        rowIndex,
        s: rowS,
        active: true,
        respawnTimer: 0,
        lanes,
      });
    });
  }

  private drawSignboard(
    slot: QuizLaneSlot,
    choice: GeneratedLaneChoice | null,
    revealed: boolean
  ): void {
    const ctx = slot.signCtx;
    const w = slot.signCanvas.width;
    const h = slot.signCanvas.height;
    const sx = w / 512;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.scale(sx, sx);

    const vw = 512;
    const vh = 224;

    // Dark translucent holographic backing
    const bgGrad = ctx.createLinearGradient(0, 0, 0, vh);
    bgGrad.addColorStop(0, 'rgba(6, 12, 24, 0.96)');
    bgGrad.addColorStop(1, 'rgba(4, 8, 16, 0.92)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(4, 4, vw - 8, vh - 8);

    // Subtle HUD scanlines
    ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
    for (let sy = 56; sy < vh - 10; sy += 8) {
      ctx.fillRect(10, sy, vw - 20, 2);
    }

    const accent =
      this.showItems && revealed && choice ? SUB_ITEMS[choice.itemKind].accentHex : '#06B6D4';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, vw - 14, vh - 14);

    // Corner HUD bracket accents
    ctx.fillStyle = accent;
    const bLen = 22;
    const bThick = 7;
    ctx.fillRect(4, 4, bLen, bThick);
    ctx.fillRect(4, 4, bThick, bLen);
    ctx.fillRect(vw - 4 - bLen, 4, bLen, bThick);
    ctx.fillRect(vw - 4 - bThick, 4, bThick, bLen);
    ctx.fillRect(4, vh - 4 - bThick, bLen, bThick);
    ctx.fillRect(4, vh - 4 - bLen, bThick, bLen);
    ctx.fillRect(vw - 4 - bLen, vh - 4 - bThick, bLen, bThick);
    ctx.fillRect(vw - 4 - bThick, vh - 4 - bLen, bThick, bLen);

    // Header band + glowing divider
    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.fillRect(10, 10, vw - 20, 44);
    ctx.fillStyle = accent;
    ctx.fillRect(10, 53, vw - 20, 2);

    ctx.font = 'bold 26px "Chakra Petch", "Noto Sans JP", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#38BDF8';
    ctx.fillText(`LANE ${slot.laneIndex + 1}`, 24, 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    const itemLabel =
      this.showItems && revealed && choice ? SUB_ITEMS[choice.itemKind].shortLabel : 'QUIZ GATE';
    ctx.fillText(itemLabel, vw - 24, 32);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';

    if (!revealed || !choice) {
      ctx.font = 'bold 40px "Chakra Petch", "Noto Sans JP", sans-serif';
      ctx.strokeText('問題出題中…', vw / 2, vh / 2 + 18);
      ctx.fillText('問題出題中…', vw / 2, vh / 2 + 18);
    } else {
      const termName = choice.term.name;
      const fontSize = termName.length <= 7 ? 46 : termName.length <= 12 ? 36 : 29;
      ctx.font = `bold ${fontSize}px "Noto Sans JP", sans-serif`;
      const lines = wrapJapaneseText(ctx, termName, vw - 48);
      if (lines.length === 1) {
        ctx.strokeText(lines[0], vw / 2, vh / 2 + 18);
        ctx.fillText(lines[0], vw / 2, vh / 2 + 18);
      } else {
        ctx.strokeText(lines[0], vw / 2, vh / 2 - 4);
        ctx.fillText(lines[0], vw / 2, vh / 2 - 4);
        ctx.strokeText(lines[1], vw / 2, vh / 2 + 42);
        ctx.fillText(lines[1], vw / 2, vh / 2 + 42);
      }
    }
    ctx.restore();

    slot.signTexture.needsUpdate = true;
  }

  public setShowItems(show: boolean): void {
    this.showItems = show;
    for (const row of this.rows) {
      for (const lane of row.lanes) {
        lane.spinner.visible = show && row.active;
        if (lane.pedestalRing) lane.pedestalRing.visible = show && row.active;
        if (!show) {
          lane.padMat.color.set('#06B6D4');
          lane.pedestalMat?.color.set('#06B6D4');
          lane.portalVeilMat?.uniforms.uColor.value.set('#06B6D4');
        }
      }
    }
  }

  public setRowQuizDisplay(
    rowIndex: number,
    choices: GeneratedLaneChoice[] | null,
    revealed: boolean
  ): void {
    const row = this.rows[rowIndex];
    if (!row) return;

    row.lanes.forEach((slot, idx) => {
      const choice = choices ? choices[idx] : null;
      if (choice && this.showItems) {
        slot.kind = choice.itemKind;
        for (const k of Object.keys(slot.kindMeshes) as SubItemType[]) {
          slot.kindMeshes[k].visible = k === choice.itemKind;
        }
        const hex = SUB_ITEMS[choice.itemKind].accentHex;
        slot.padMat.color.set(hex);
        slot.pedestalMat?.color.set(hex);
        slot.portalVeilMat?.uniforms.uColor.value.set(hex);
      } else {
        slot.padMat.color.set('#06B6D4');
        slot.pedestalMat?.color.set('#06B6D4');
        slot.portalVeilMat?.uniforms.uColor.value.set('#06B6D4');
      }
      slot.spinner.visible = this.showItems && row.active;
      if (slot.pedestalRing) slot.pedestalRing.visible = this.showItems && row.active;
      this.drawSignboard(slot, choice, revealed);
    });
  }

  public setRowVisible(rowIndex: number, active: boolean, autoRespawn = true): void {
    const row = this.rows[rowIndex];
    if (!row) return;
    row.active = active;
    row.respawnTimer = active ? 0 : autoRespawn ? 4.0 : 9999;
    for (const lane of row.lanes) {
      lane.spinner.visible = this.showItems && active;
      if (lane.pedestalRing) lane.pedestalRing.visible = this.showItems && active;
      lane.group.visible = active || autoRespawn;
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public spawnMissile(
    ownerId: string,
    targetId: string | null,
    s: number,
    lateral: number,
    baseSpeed: number,
    itemPower = 1.0,
    scaleMult = 1.0,
    homingMult = 1.0
  ): void {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.missileBodyGeo, this.missileMat);
    const tail = new THREE.Mesh(this.missileTailGeo, this.missileGlowMat);
    tail.position.z = -1.6;
    const halo = new THREE.Mesh(this.mineSpikeRingGeo, this.missileGlowMat);
    halo.scale.setScalar(0.65);
    group.add(body, tail, halo);
    if (this.missileFinsGeo) {
      const fins = new THREE.Mesh(this.missileFinsGeo, this.missileMetallicMat);
      group.add(fins);
    }
    group.scale.setScalar(scaleMult * (itemPower >= 1.3 ? 1.3 : 1.08));
    this.scene.add(group);

    this.missiles.push({
      ownerId,
      targetId,
      s,
      lateral,
      speed: Math.max(165, baseSpeed + 62) * (0.95 + 0.14 * itemPower),
      homingStrength: 5.2 * itemPower * homingMult,
      stunDuration: 1.35 * Math.min(1.35, itemPower),
      ttl: 4.8 + itemPower * 0.5,
      mesh: group,
      haloMesh: halo,
    });
  }

  public spawnLaser(
    ownerId: string,
    s: number,
    lateral: number,
    baseSpeed: number,
    itemPower = 1.0
  ): void {
    const enhanced = itemPower >= 1.3;
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.laserCoreGeo, this.laserCoreMat);
    const outer = new THREE.Mesh(this.laserOuterGeo, this.laserOuterMat);
    group.add(core, outer);

    let coilMesh: THREE.Mesh | undefined;
    if (this.laserHelixGeo) {
      coilMesh = new THREE.Mesh(this.laserHelixGeo, this.laserOuterMat);
      group.add(coilMesh);
    }
    if (this.laserTipConeGeo) {
      const tipCone = new THREE.Mesh(this.laserTipConeGeo, this.laserOuterMat);
      tipCone.position.z = 11.4;
      group.add(tipCone);
    }

    if (enhanced) {
      const twinL = new THREE.Mesh(this.laserCoreGeo, this.laserOuterMat);
      twinL.position.x = 1.15;
      const twinR = new THREE.Mesh(this.laserCoreGeo, this.laserOuterMat);
      twinR.position.x = -1.15;
      group.add(twinL, twinR);
      group.scale.set(1.5, 1.35, 1.45);
    }

    this.scene.add(group);
    const laser: ActiveLaser = {
      ownerId,
      s,
      lateral,
      speed: Math.max(300, baseSpeed + 200) * (enhanced ? 1.18 : 1.0),
      beamWidth: enhanced ? 4.6 : 3.2,
      stunDuration: 1.4 * Math.min(1.35, itemPower),
      ttl: 1.25,
      mesh: group,
      coilMesh,
    };
    this.positionLaser(laser);
    this.lasers.push(laser);
  }

  public spawnMine(ownerId: string, s: number, lateral: number, itemPower = 1.0): void {
    const enhanced = itemPower >= 1.3;
    const baseScale = enhanced ? 1.35 : 1.12;

    const group = new THREE.Group();
    const core = new THREE.Mesh(
      this.mineCoreGeo,
      this.detailTier === 'standard' ? this.mineMat : this.mineMetallicMat
    );
    const ringA = new THREE.Mesh(this.mineSpikeRingGeo, this.mineMat);
    const ringB = new THREE.Mesh(this.mineOuterRingGeo, this.mineBeaconMat);
    const beacon = new THREE.Mesh(this.mineBeaconGeo, this.mineBeaconMat);
    beacon.position.y = this.detailTier === 'hero' ? 3.1 : 2.3;
    group.add(core, ringA, ringB, beacon);
    if (this.mineDangerZoneGeo) {
      const danger = new THREE.Mesh(this.mineDangerZoneGeo, this.mineDangerZoneMat);
      danger.position.y = -0.95;
      group.add(danger);
    }
    group.scale.setScalar(baseScale);

    this.track.sampleAtS(s, _sample);
    group.position
      .copy(_sample.position)
      .addScaledVector(_sample.right, lateral)
      .addScaledVector(_sample.up, 1.05);
    this.scene.add(group);

    this.mines.push({
      ownerId,
      s,
      lateral,
      hitRadius: enhanced ? 3.5 : 2.9,
      stunDuration: 1.4 * Math.min(1.3, itemPower),
      ttl: 26.0,
      graceTimer: 0.45,
      baseScale,
      mesh: group,
    });
  }

  public spawnBombStrike(
    ownerId: string,
    targetId: string,
    s: number,
    lateral: number,
    itemPower = 1.0
  ): void {
    const enhanced = itemPower >= 1.3;
    const group = new THREE.Group();

    const reticleMesh = new THREE.Mesh(this.bombReticleGeo, this.bombReticleMat);
    reticleMesh.position.y = 0.25;

    let outerReticleMesh: THREE.Mesh | undefined;
    if (this.bombOuterReticleGeo) {
      outerReticleMesh = new THREE.Mesh(this.bombOuterReticleGeo, this.bombReticleMat);
      outerReticleMesh.position.y = 0.3;
      group.add(outerReticleMesh);
    }

    const haloMesh = new THREE.Mesh(this.bombHaloGeo, this.bombReticleMat);
    haloMesh.position.y = 2.6;

    const beamMesh = new THREE.Mesh(this.bombBeamGeo, this.bombBeamMat);
    beamMesh.position.y = 42.5;

    const coreBeamMesh = new THREE.Mesh(this.bombCoreBeamGeo, this.bombCoreBeamMat);
    coreBeamMesh.position.y = 42.5;
    coreBeamMesh.visible = false;

    const domeMesh = new THREE.Mesh(this.bombDomeGeo, this.bombDomeMat);
    domeMesh.position.y = 0.8;
    domeMesh.visible = false;

    group.add(reticleMesh, haloMesh, beamMesh, coreBeamMesh, domeMesh);
    this.scene.add(group);

    this.bombStrikes.push({
      ownerId,
      targetId,
      s,
      lateral,
      lockTimer: 1.2,
      blastTimer: 0.85,
      detonated: false,
      damageApplied: false,
      blastRadius: enhanced ? 14.5 : 12.5,
      stunDuration: 1.45 * Math.min(1.3, itemPower),
      group,
      reticleMesh,
      outerReticleMesh,
      haloMesh,
      beamMesh,
      coreBeamMesh,
      domeMesh,
    });
  }

  public prepareForPrecompile(show: boolean): void {
    const sw = this.shockwaves[0];
    if (sw) sw.mesh.visible = show ? true : sw.active;

    const dr = this.dashRings[0];
    if (dr) dr.mesh.visible = show ? true : dr.active && dr.elapsed >= 0;

    const ds = this.dashStreaks[0];
    if (ds) ds.mesh.visible = show ? true : ds.active && ds.elapsed >= 0;

    const hb = this.hitBursts[0];
    if (hb) hb.group.visible = show ? true : hb.active;
  }

  private acquirePoolSlot<T extends { active: boolean; elapsed: number; duration: number }>(
    pool: T[]
  ): T | null {
    if (pool.length === 0) return null;
    let oldest = pool[0];
    let oldestRatio = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const item = pool[i];
      if (!item.active) return item;
      const ratio = item.elapsed / Math.max(0.01, item.duration);
      if (ratio > oldestRatio) {
        oldestRatio = ratio;
        oldest = item;
      }
    }
    return oldest;
  }

  public spawnShockwave(
    pos: THREE.Vector3,
    up: THREE.Vector3,
    colorHex: number,
    maxRadius = 12,
    duration = 0.55
  ): void {
    const sw = this.acquirePoolSlot(this.shockwaves);
    if (!sw) return;

    sw.active = true;
    sw.elapsed = 0;
    sw.duration = duration;
    sw.maxRadius = maxRadius;
    sw.material.color.setHex(colorHex);
    sw.material.opacity = 0.9;
    sw.mesh.position.copy(pos).addScaledVector(up, 0.9);
    _tmpQuat.setFromUnitVectors(_upAxis, up);
    sw.mesh.quaternion.copy(_tmpQuat);
    sw.mesh.scale.set(0.8, 1, 0.8);
    sw.mesh.visible = true;
  }

  public spawnHitBurst(
    pos: THREE.Vector3,
    up: THREE.Vector3,
    colorHex: number,
    scale = 1.0
  ): void {
    const hb = this.acquirePoolSlot(this.hitBursts);
    if (hb) {
      hb.active = true;
      hb.elapsed = 0;
      hb.duration = 0.52;
      hb.maxScale = 5.2 * scale;
      hb.group.position.copy(pos).addScaledVector(up, 0.8);
      _tmpQuat.setFromUnitVectors(_upAxis, up);
      hb.group.quaternion.copy(_tmpQuat);
      hb.group.scale.set(0.75, 0.7, 0.75);
      hb.sphereMat.color.setHex(colorHex);
      hb.sphereMat.opacity = 0.88;
      hb.pillarMat.opacity = 0.85;

      if (hb.sparkPositions && hb.sparkVels && hb.sparkGeo && hb.sparkMat) {
        hb.sparkPositions.fill(0);
        const count = hb.sparkPositions.length / 3;
        for (let i = 0; i < count; i++) {
          const theta = ((i * 137.5) % 360) * (Math.PI / 180);
          const speed = (12 + (i % 5) * 4.5) * scale;
          hb.sparkVels[i * 3] = Math.cos(theta) * speed;
          hb.sparkVels[i * 3 + 1] = (4 + (i % 4) * 3.8) * scale;
          hb.sparkVels[i * 3 + 2] = Math.sin(theta) * speed;
        }
        (hb.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        hb.sparkMat.color.setHex(colorHex);
        hb.sparkMat.size = (this.detailTier === 'hero' ? 2.1 : 1.55) * scale;
        hb.sparkMat.opacity = 0.95;
      }
      hb.group.visible = true;
    }

    this.spawnShockwave(pos, up, colorHex, 11 * scale, 0.48);
    this.spawnShockwave(pos, up, 0xffffff, 7 * scale, 0.34);
  }

  public spawnDashRings(
    pos: THREE.Vector3,
    tangent: THREE.Vector3,
    up: THREE.Vector3,
    colorHex: number,
    isSuper = false
  ): void {
    const right = _left.crossVectors(up, tangent).normalize();
    _orthoUp.crossVectors(tangent, right).normalize();
    _m4.makeBasis(right, _orthoUp, tangent);
    _tmpQuat.setFromRotationMatrix(_m4);

    const count = isSuper ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const dr = this.acquirePoolSlot(this.dashRings);
      if (!dr) break;
      dr.active = true;
      dr.elapsed = -i * 0.04;
      dr.duration = isSuper ? 0.52 : 0.40;
      dr.maxRadius = (isSuper ? 6.5 : 4.8) - i * 0.7;
      dr.material.color.setHex(i === 0 ? colorHex : 0xffffff);
      dr.material.opacity = 0.92;
      dr.mesh.position.copy(pos).addScaledVector(up, 0.85).addScaledVector(tangent, i * 2.2);
      dr.mesh.quaternion.copy(_tmpQuat);
      dr.mesh.scale.setScalar(1.1);
      dr.mesh.visible = i === 0;
    }

    if (this.dashStreakGeo) {
      for (const side of [-1, 1]) {
        const ds = this.acquirePoolSlot(this.dashStreaks);
        if (!ds) break;
        ds.active = true;
        ds.elapsed = 0;
        ds.duration = isSuper ? 0.44 : 0.34;
        ds.maxRadius = 1.5;
        ds.material.color.setHex(colorHex);
        ds.material.opacity = 0.85;
        ds.mesh.position
          .copy(pos)
          .addScaledVector(up, 0.9)
          .addScaledVector(right, side * 1.85);
        ds.mesh.quaternion.copy(_tmpQuat);
        ds.mesh.scale.setScalar(1.1);
        ds.mesh.visible = true;
      }
    }

    this.spawnShockwave(pos, up, colorHex, isSuper ? 16 : 11, 0.45);
  }

  public spawnGateCollectBurst(
    pos: THREE.Vector3,
    tangent: THREE.Vector3,
    up: THREE.Vector3,
    itemKind: SubItemType,
    isBigBoost = false
  ): void {
    _colorTmp.set(SUB_ITEMS[itemKind].accentHex);
    const hex = _colorTmp.getHex();
    this.spawnDashRings(pos, tangent, up, isBigBoost ? 0xf59e0b : hex, isBigBoost || this.detailTier === 'hero');
    if (this.detailTier !== 'standard') {
      this.spawnHitBurst(pos, up, hex, this.detailTier === 'hero' ? 1.05 : 0.82);
    }
  }

  public update(dt: number, elapsed: number): void {
    this.portalTimeUniform.value = elapsed;

    if (this.courseTextures) {
      this.courseTextures.approachRunwayTexture.offset.y =
        (((this.courseTextures.approachRunwayTexture.offset.y - dt * 1.15) % 1) + 1) % 1;
    }

    for (const row of this.rows) {
      if (!row.active) {
        if (row.respawnTimer < 500) {
          row.respawnTimer -= dt;
          if (row.respawnTimer <= 0) {
            this.setRowVisible(row.rowIndex, true);
          }
        }
      } else {
        for (const lane of row.lanes) {
          lane.spinner.rotation.y += dt * 2.1;
          lane.spinner.position.y = 1.85 + Math.sin(elapsed * 2.5 + lane.basePhase) * 0.22;
          for (let sIdx = 0; sIdx < lane.subSpinners.length; sIdx++) {
            lane.subSpinners[sIdx].rotation.z += dt * (sIdx % 2 === 0 ? 2.6 : -2.2);
          }
          if (lane.pedestalRing) {
            const pScale = 0.96 + Math.sin(elapsed * 3.4 + lane.basePhase) * 0.08;
            lane.pedestalRing.scale.set(pScale, pScale, 1);
          }
        }
      }
    }

    for (const m of this.missiles) {
      if (m.haloMesh) {
        m.haloMesh.rotation.z += dt * 7.5;
      }
    }

    for (const l of this.lasers) {
      if (l.coilMesh) {
        l.coilMesh.rotation.z += dt * 16.0;
      }
    }

    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.ttl -= dt;
      if (m.graceTimer > 0) m.graceTimer -= dt;
      m.mesh.rotation.y += dt * 4.2;
      const pulse = m.baseScale * (0.94 + Math.sin(elapsed * 10) * 0.16);
      m.mesh.scale.setScalar(pulse);

      if (m.ttl <= 0) {
        this.scene.remove(m.mesh);
        this.mines.splice(i, 1);
      }
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.elapsed += dt;
      const t = Math.min(1, sw.elapsed / sw.duration);
      const radius = 0.8 + sw.maxRadius * (1 - Math.pow(1 - t, 2.2));
      sw.mesh.scale.set(radius, 1, radius);
      sw.material.opacity = (1 - t) * 0.88;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.hitBursts.length; i++) {
      const hb = this.hitBursts[i];
      if (!hb.active) continue;
      hb.elapsed += dt;
      const t = Math.min(1, hb.elapsed / hb.duration);
      const s = 0.7 + hb.maxScale * (1 - Math.pow(1 - t, 2.6));
      hb.group.scale.set(s * 0.75, 0.7 + s * 0.55, s * 0.75);
      hb.sphereMat.opacity = (1 - t) * 0.85;
      hb.pillarMat.opacity = (1 - t) * 0.8;

      if (hb.sparkGeo && hb.sparkPositions && hb.sparkVels && hb.sparkMat) {
        const arr = hb.sparkPositions;
        const invScale = 1 / Math.max(0.5, s * 0.65);
        for (let k = 0; k < arr.length; k += 3) {
          arr[k] += hb.sparkVels[k] * dt * invScale;
          arr[k + 1] += (hb.sparkVels[k + 1] - 9.8 * hb.elapsed) * dt * invScale;
          arr[k + 2] += hb.sparkVels[k + 2] * dt * invScale;
        }
        (hb.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        hb.sparkMat.opacity = Math.max(0, (1 - t) * 0.95);
      }

      if (t >= 1) {
        hb.active = false;
        hb.group.visible = false;
      }
    }

    for (let i = 0; i < this.dashRings.length; i++) {
      const dr = this.dashRings[i];
      if (!dr.active) continue;
      dr.elapsed += dt;
      if (dr.elapsed < 0) {
        dr.mesh.visible = false;
        continue;
      }
      dr.mesh.visible = true;
      const t = Math.min(1, dr.elapsed / dr.duration);
      const r = 1.1 + dr.maxRadius * (1 - Math.pow(1 - t, 2.0));
      dr.mesh.scale.setScalar(r);
      dr.material.opacity = (1 - t) * 0.9;
      if (t >= 1) {
        dr.active = false;
        dr.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.dashStreaks.length; i++) {
      const ds = this.dashStreaks[i];
      if (!ds.active) continue;
      ds.elapsed += dt;
      ds.mesh.visible = true;
      const t = Math.min(1, ds.elapsed / ds.duration);
      const r = 1.1 + ds.maxRadius * (1 - Math.pow(1 - t, 2.0));
      ds.mesh.scale.setScalar(r);
      ds.material.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        ds.active = false;
        ds.mesh.visible = false;
      }
    }
  }

  public positionMissile(m: ActiveMissile): void {
    this.track.sampleAtS(m.s, _sample);
    m.mesh.position
      .copy(_sample.position)
      .addScaledVector(_sample.right, m.lateral)
      .addScaledVector(_sample.up, 1.0);
    _left.copy(_sample.right).negate();
    _m4.makeBasis(_left, _sample.up, _sample.tangent);
    m.mesh.quaternion.setFromRotationMatrix(_m4);
  }

  public positionLaser(l: ActiveLaser): void {
    this.track.sampleAtS(l.s, _sample);
    l.mesh.position
      .copy(_sample.position)
      .addScaledVector(_sample.right, l.lateral)
      .addScaledVector(_sample.up, 1.05);
    _left.copy(_sample.right).negate();
    _m4.makeBasis(_left, _sample.up, _sample.tangent);
    l.mesh.quaternion.setFromRotationMatrix(_m4);
  }

  public positionBombStrike(b: ActiveBombStrike, targetPos: THREE.Vector3, targetUp: THREE.Vector3): void {
    b.group.position.copy(targetPos);
    _tmpQuat.setFromUnitVectors(_upAxis, targetUp);
    b.group.quaternion.copy(_tmpQuat);

    if (!b.detonated) {
      const pulse = 0.85 + Math.sin(b.lockTimer * 22) * 0.3;
      b.reticleMesh.scale.setScalar(pulse * 1.5);
      b.reticleMesh.rotation.z += 0.16;
      if (b.outerReticleMesh) {
        b.outerReticleMesh.scale.setScalar((1.25 - pulse * 0.25) * 1.35);
        b.outerReticleMesh.rotation.z -= 0.11;
      }
      b.haloMesh.scale.setScalar(0.95 + (1 - pulse) * 0.45);
      b.beamMesh.scale.set(0.42, 1, 0.42);
      b.coreBeamMesh.visible = false;
    } else {
      const p = 1 - Math.max(0, b.blastTimer / 0.85);
      const domeRadius = b.blastRadius * Math.sin(Math.min(1, p * 1.35) * (Math.PI / 2));
      b.domeMesh.visible = true;
      b.domeMesh.scale.setScalar(Math.max(0.5, domeRadius));
      b.reticleMesh.visible = false;
      if (b.outerReticleMesh) b.outerReticleMesh.visible = false;
      b.haloMesh.visible = false;
      b.coreBeamMesh.visible = true;
      const beamRadius = 2.2 * (1 - p * 0.55);
      b.beamMesh.scale.set(beamRadius, 1, beamRadius);
      b.coreBeamMesh.scale.set(beamRadius * 1.35, 1, beamRadius * 1.35);
    }
  }

  public removeMissile(index: number): void {
    const m = this.missiles[index];
    if (m) {
      this.scene.remove(m.mesh);
      this.missiles.splice(index, 1);
    }
  }

  public removeLaser(index: number): void {
    const l = this.lasers[index];
    if (l) {
      this.scene.remove(l.mesh);
      this.lasers.splice(index, 1);
    }
  }

  public removeMine(index: number): void {
    const m = this.mines[index];
    if (m) {
      this.scene.remove(m.mesh);
      this.mines.splice(index, 1);
    }
  }

  public removeBombStrike(index: number): void {
    const b = this.bombStrikes[index];
    if (b) {
      this.scene.remove(b.group);
      this.bombStrikes.splice(index, 1);
    }
  }

  public resetDynamicHazards(): void {
    for (const m of this.missiles) this.scene.remove(m.mesh);
    for (const l of this.lasers) this.scene.remove(l.mesh);
    for (const mine of this.mines) this.scene.remove(mine.mesh);
    for (const b of this.bombStrikes) this.scene.remove(b.group);
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    for (const hb of this.hitBursts) {
      hb.active = false;
      hb.group.visible = false;
    }
    for (const dr of this.dashRings) {
      dr.active = false;
      dr.mesh.visible = false;
    }
    for (const ds of this.dashStreaks) {
      ds.active = false;
      ds.mesh.visible = false;
    }
    this.missiles = [];
    this.lasers = [];
    this.mines = [];
    this.bombStrikes = [];
    for (const row of this.rows) {
      this.setRowVisible(row.rowIndex, true, true);
      this.setRowQuizDisplay(row.rowIndex, null, false);
    }
  }

  public dispose(): void {
    this.resetDynamicHazards();
    this.scene.remove(this.vfxPoolGroup);
    for (const row of this.rows) {
      for (const lane of row.lanes) {
        this.scene.remove(lane.group);
      }
    }
    this.rows = [];
    this.shockwaves = [];
    this.hitBursts = [];
    this.dashRings = [];
    this.dashStreaks = [];
    this.textures.forEach((t) => t.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
