import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ProceduralTextures } from './textures';
import type { TrackSample } from './track';
import type { CourseId, PlayerModelDetail } from './types';

export interface ViaductTrafficSpec {
  x: number;
  y: number;
  baseZ: number;
  laneOffset: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

export interface SceneryBuildContext {
  group: THREE.Group;
  samples: TrackSample[];
  centerX: number;
  centerZ: number;
  floorY: number;
  textures: ProceduralTextures;
  detailTier: PlayerModelDetail;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  animatedReactorRings: THREE.Mesh[];
  animatedRadarDishes: { mesh: THREE.Mesh; phase: number }[];
  animatedSkyIslands: {
    group: THREE.Group;
    baseY: number;
    halo: THREE.Mesh;
    phase: number;
  }[];
  onOrbitalRings?: (mainRing: THREE.Mesh, secondaryHalo: THREE.Mesh) => void;
  onOceanTurbines?: (inst: THREE.InstancedMesh, transforms: TurbineBladeTransform[]) => void;
  onShaderTimeUniform?: (u: { value: number }) => void;
  onViaductTraffic?: (inst: THREE.InstancedMesh, specs: ViaductTrafficSpec[]) => void;
  onEarthSphere?: (earth: THREE.Mesh) => void;
}

export interface TurbineBladeTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  phase: number;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

/**
 * Checks horizontal distance from track centerlines (every 4th sample ~16.5m).
 */
export function isClearOfTrackSamples(
  tx: number,
  tz: number,
  samples: TrackSample[],
  minDist: number
): boolean {
  const minDistSq = minDist * minDist;
  for (let j = 0; j < samples.length; j += 4) {
    const sp = samples[j].position;
    const dx = tx - sp.x;
    const dz = tz - sp.z;
    if (dx * dx + dz * dz < minDistSq) {
      return false;
    }
  }
  return true;
}

/**
 * Computes minimum horizontal distance from (tx, tz) to the track spline.
 */
function minDistToTrack(tx: number, tz: number, samples: TrackSample[]): number {
  let minSq = Infinity;
  for (let j = 0; j < samples.length; j += 6) {
    const sp = samples[j].position;
    const dx = tx - sp.x;
    const dz = tz - sp.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

/**
 * Normalizes a BufferGeometry into non-indexed (position, normal, uv) ready for mergeGeometries.
 */
function prepPart(
  src: THREE.BufferGeometry,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  archUvScale?: { u: number; v: number }
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (px !== 0 || py !== 0 || pz !== 0 || rx !== 0 || ry !== 0 || rz !== 0 || sx !== 1 || sy !== 1 || sz !== 1) {
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _pos.set(px, py, pz);
    _scale.set(sx, sy, sz);
    _mat4.compose(_pos, _quat, _scale);
    g.applyMatrix4(_mat4);
  }
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const posAttr = g.getAttribute('position');
  const normAttr = g.getAttribute('normal');
  if (archUvScale && posAttr && normAttr) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const nx = Math.abs(normAttr.getX(i));
      const ny = Math.abs(normAttr.getY(i));
      const nz = Math.abs(normAttr.getZ(i));
      if (ny >= nx && ny >= nz) {
        uvs[i * 2] = (vx + 0.5) * archUvScale.u;
        uvs[i * 2 + 1] = (vz + 0.5) * archUvScale.u;
      } else if (nx >= nz) {
        uvs[i * 2] = (vz + 0.5) * archUvScale.u;
        uvs[i * 2 + 1] = vy * archUvScale.v;
      } else {
        uvs[i * 2] = (vx + 0.5) * archUvScale.u;
        uvs[i * 2 + 1] = vy * archUvScale.v;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  } else if (!g.getAttribute('uv') && posAttr) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
  }
  // Keep only standard attributes so mergeGeometries never fails on mismatched extra attributes
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mergeAndDispose(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(1, 1, 1);
  }
  merged.computeBoundingSphere();
  return merged;
}

// ============================================================================
// TRACK INFRASTRUCTURE SCULPTED GEOMETRIES
// ============================================================================

/**
 * Multi-ribbed chamfered guardrail stanchion bracket (replaces plain BoxGeometry).
 */
export function buildSculptedStanchionGeometry(): THREE.BufferGeometry {
  const profile = new THREE.Shape();
  profile.moveTo(-0.22, -0.76);
  profile.lineTo(0.24, -0.76);
  profile.lineTo(0.24, -0.52);
  profile.lineTo(0.16, -0.32);
  profile.lineTo(0.19, 0.56);
  profile.lineTo(0.08, 0.78);
  profile.lineTo(-0.14, 0.78);
  profile.lineTo(-0.19, 0.42);
  profile.lineTo(-0.18, -0.54);
  profile.closePath();

  const mainGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  mainGeo.translate(0, 0, -0.17);
  mainGeo.rotateY(Math.PI / 2);

  const ribBox = new THREE.BoxGeometry(0.42, 0.12, 0.48);
  const parts = [
    prepPart(mainGeo),
    prepPart(ribBox, 0, -0.68, 0),
    prepPart(ribBox, 0, 0.25, 0, 0, 0, 0, 0.88, 0.75, 0.9),
  ];
  mainGeo.dispose();
  ribBox.dispose();
  return mergeAndDispose(parts);
}

/**
 * Stepped concrete/titanium track support pier (normalized Y in [-0.5, 0.5] so scale.y = height works seamlessly).
 */
export function buildSculptedPylonGeometry(): THREE.BufferGeometry {
  const foot = new THREE.CylinderGeometry(2.3, 2.9, 0.14, 8);
  const shaft = new THREE.CylinderGeometry(1.45, 1.85, 0.72, 8);
  const collar = new THREE.CylinderGeometry(1.9, 1.55, 0.08, 8);
  const capital = new THREE.BoxGeometry(5.6, 0.08, 2.8);
  const rib = new THREE.BoxGeometry(0.45, 0.72, 3.2);

  const parts = [
    prepPart(foot, 0, -0.43, 0, 0, Math.PI / 8, 0),
    prepPart(shaft, 0, 0.0, 0, 0, Math.PI / 8, 0),
    prepPart(collar, 0, 0.38, 0, 0, Math.PI / 8, 0),
    prepPart(capital, 0, 0.46, 0),
    prepPart(rib, 0, 0.0, 0),
    prepPart(rib, 0, 0.0, 0, 0, Math.PI / 2, 0),
  ];
  foot.dispose();
  shaft.dispose();
  collar.dispose();
  capital.dispose();
  rib.dispose();
  return mergeAndDispose(parts);
}

/**
 * Multi-ring anti-gravity thruster nacelle under Sky City track.
 */
export function buildSkycityPodGeometry(): THREE.BufferGeometry {
  const bell = new THREE.CylinderGeometry(2.8, 1.35, 1.25, 16);
  const core = new THREE.CylinderGeometry(1.6, 0.9, 0.7, 12);
  const upperRing = new THREE.TorusGeometry(2.7, 0.24, 8, 24);
  upperRing.rotateX(Math.PI / 2);
  const lowerRing = new THREE.TorusGeometry(1.65, 0.18, 8, 20);
  lowerRing.rotateX(Math.PI / 2);

  const parts = [
    prepPart(bell, 0, 0, 0),
    prepPart(core, 0, -0.75, 0),
    prepPart(upperRing, 0, 0.42, 0),
    prepPart(lowerRing, 0, -0.45, 0),
  ];
  bell.dispose();
  core.dispose();
  upperRing.dispose();
  lowerRing.dispose();
  return mergeAndDispose(parts);
}

/**
 * Trackside cantilevered highway streetlight pole + separate luminaire head geometry.
 * Local orientation: +X points inward over track edge, +Y is up.
 */
export function buildTrackStreetlightGeometries(): {
  poleGeo: THREE.BufferGeometry;
  lampGeo: THREE.BufferGeometry;
} {
  const basePlate = new THREE.CylinderGeometry(0.28, 0.36, 0.45, 8);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(0.05, 3.8, 0),
    new THREE.Vector3(0.65, 6.1, 0),
    new THREE.Vector3(2.35, 6.75, 0),
  ]);
  const arm = new THREE.TubeGeometry(curve, 12, 0.11, 6, false);
  const shroud = new THREE.BoxGeometry(1.15, 0.14, 0.44);

  const poleGeo = mergeAndDispose([
    prepPart(basePlate, 0, 0.22, 0),
    prepPart(arm),
    prepPart(shroud, 2.55, 6.78, 0, 0, 0, -0.06),
  ]);
  basePlate.dispose();
  arm.dispose();
  shroud.dispose();

  const bulb = new THREE.BoxGeometry(0.95, 0.08, 0.34);
  const lampGeo = mergeAndDispose([prepPart(bulb, 2.55, 6.69, 0, 0, 0, -0.06)]);
  bulb.dispose();

  return { poleGeo, lampGeo };
}

/**
 * High-polygon course-tailored road hardware (InstancedMesh) placed along the track corridor
 * when CourseDetailLevel === 'detailed'. Keeps drivable inner surface unobstructed and flush.
 */
export function buildCourseRoadDetails(
  courseId: CourseId,
  halfWidth: number,
  railEmissive: number,
  ctx: SceneryBuildContext
): void {
  const { group, samples, trackGeo, trackMat } = ctx;
  const sampleCount = samples.length;
  const dummy = new THREE.Object3D();
  const basisMat = new THREE.Matrix4();
  const basisLeft = new THREE.Vector3();
  const negTan = new THREE.Vector3();

  // Helper to orient dummy with local +X pointing inward on right (-s.right) or left (+s.right), +Y = s.up
  const setSampleSideBasis = (s: TrackSample, side: -1 | 1) => {
    if (side === 1) {
      basisLeft.copy(s.right).negate();
      basisMat.makeBasis(basisLeft, s.up, s.tangent);
    } else {
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
    }
    dummy.quaternion.setFromRotationMatrix(basisMat);
    dummy.scale.set(1, 1, 1);
  };

  if (courseId === 'oceanic') {
    // 1. Structural Steel Viaduct Cantilever Truss Outriggers + Drainage Scuppers (140 pairs)
    const gussetMain = new THREE.BoxGeometry(2.3, 0.42, 0.65);
    const gussetStrut = new THREE.BoxGeometry(2.45, 0.28, 0.38);
    const scupperLip = new THREE.BoxGeometry(0.55, 0.34, 0.95);
    const trussGeo = trackGeo(
      mergeAndDispose([
        prepPart(gussetMain, -0.85, -0.25, 0),
        prepPart(gussetStrut, -0.75, -1.05, 0, 0, 0, 0.62),
        prepPart(scupperLip, 0.35, 0.14, 0),
      ])
    );
    gussetMain.dispose();
    gussetStrut.dispose();
    scupperLip.dispose();

    const trussMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f2d44, metalness: 0.78, roughness: 0.36 })
    );
    const pairCount = 140;
    const trussInst = new THREE.InstancedMesh(trussGeo, trussMat, pairCount * 2);
    for (let i = 0; i < pairCount; i++) {
      const s = samples[Math.floor((i / pairCount) * sampleCount)];
      for (const side of [-1, 1] as const) {
        setSampleSideBasis(s, side);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth + 0.52))
          .addScaledVector(s.up, -0.18);
        dummy.updateMatrix();
        trussInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    trussInst.instanceMatrix.needsUpdate = true;
    trussInst.computeBoundingSphere();
    group.add(trussInst);

    // 2. Viaduct Steel Expansion Joint Comb Plates (72 transverse flush road plates)
    const expFrame = new THREE.BoxGeometry(halfWidth * 1.92, 0.035, 0.56);
    const expTeeth = new THREE.BoxGeometry(halfWidth * 1.88, 0.045, 0.14);
    const expGeo = trackGeo(
      mergeAndDispose([
        prepPart(expFrame, 0, 0, 0),
        prepPart(expTeeth, 0, 0.005, -0.18),
        prepPart(expTeeth, 0, 0.005, 0.18),
      ])
    );
    expFrame.dispose();
    expTeeth.dispose();
    const expMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x26415c, metalness: 0.85, roughness: 0.3 })
    );
    const expCount = 72;
    const expInst = new THREE.InstancedMesh(expGeo, expMat, expCount);
    for (let i = 0; i < expCount; i++) {
      const s = samples[Math.floor((i / expCount) * sampleCount)];
      basisLeft.copy(s.right).negate();
      basisMat.makeBasis(basisLeft, s.up, s.tangent);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.set(1, 1, 1);
      dummy.position.copy(s.position).addScaledVector(s.up, 0.018);
      dummy.updateMatrix();
      expInst.setMatrixAt(i, dummy.matrix);
    }
    expInst.instanceMatrix.needsUpdate = true;
    expInst.computeBoundingSphere();
    group.add(expInst);

    // 3. Illuminated Aqua Cat's-Eye Shoulder Reflectors (240 pairs)
    const studGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 0.12, 8));
    const studMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: railEmissive,
        emissiveIntensity: 2.3,
        roughness: 0.2,
      })
    );
    const studPairs = 240;
    const studInst = new THREE.InstancedMesh(studGeo, studMat, studPairs * 2);
    for (let i = 0; i < studPairs; i++) {
      const s = samples[Math.floor((i / studPairs) * sampleCount)];
      for (const side of [-1, 1] as const) {
        basisLeft.copy(s.right).negate();
        basisMat.makeBasis(basisLeft, s.up, s.tangent);
        dummy.quaternion.setFromRotationMatrix(basisMat);
        dummy.scale.set(1, 1, 1);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth - 0.55))
          .addScaledVector(s.up, 0.08);
        dummy.updateMatrix();
        studInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    studInst.instanceMatrix.needsUpdate = true;
    studInst.computeBoundingSphere();
    group.add(studInst);
    return;
  }

  if (courseId === 'lunar') {
    // 1. Dual Pressurized Side Cryo-Conduit Pipe Segments & Clamp Saddles (160 pairs)
    const pipeLen = 20;
    const pipeCyl = new THREE.CylinderGeometry(0.24, 0.24, pipeLen, 10);
    pipeCyl.rotateX(Math.PI / 2);
    const collarCyl = new THREE.CylinderGeometry(0.32, 0.32, 0.45, 10);
    collarCyl.rotateX(Math.PI / 2);
    const clampBox = new THREE.BoxGeometry(0.75, 0.95, 0.55);
    const conduitGeo = trackGeo(
      mergeAndDispose([
        prepPart(pipeCyl, -0.35, 0.42, 0),
        prepPart(pipeCyl, -0.35, -0.18, 0),
        prepPart(collarCyl, -0.35, 0.42, -6),
        prepPart(collarCyl, -0.35, 0.42, 6),
        prepPart(clampBox, 0.02, 0.12, 0),
      ])
    );
    pipeCyl.dispose();
    collarCyl.dispose();
    clampBox.dispose();

    const conduitMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b4459, metalness: 0.72, roughness: 0.38 })
    );
    const pairCount = 160;
    const conduitInst = new THREE.InstancedMesh(conduitGeo, conduitMat, pairCount * 2);
    for (let i = 0; i < pairCount; i++) {
      const s = samples[Math.floor((i / pairCount) * sampleCount)];
      for (const side of [-1, 1] as const) {
        setSampleSideBasis(s, side);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth + 0.65))
          .addScaledVector(s.up, 0.25);
        dummy.updateMatrix();
        conduitInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    conduitInst.instanceMatrix.needsUpdate = true;
    conduitInst.computeBoundingSphere();
    group.add(conduitInst);

    // 2. Heavy Bolted Regolith-Shielded Road Seam Plates (84)
    const plateMain = new THREE.BoxGeometry(halfWidth * 1.94, 0.04, 0.92);
    const boltBlock = new THREE.BoxGeometry(0.65, 0.11, 0.45);
    const plateGeo = trackGeo(
      mergeAndDispose([
        prepPart(plateMain, 0, 0, 0),
        prepPart(boltBlock, -(halfWidth - 0.65), 0.08, 0),
        prepPart(boltBlock, halfWidth - 0.65, 0.08, 0),
      ])
    );
    plateMain.dispose();
    boltBlock.dispose();
    const plateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2c3447, metalness: 0.6, roughness: 0.55 })
    );
    const plateCount = 84;
    const plateInst = new THREE.InstancedMesh(plateGeo, plateMat, plateCount);
    for (let i = 0; i < plateCount; i++) {
      const s = samples[Math.floor((i / plateCount) * sampleCount)];
      basisLeft.copy(s.right).negate();
      basisMat.makeBasis(basisLeft, s.up, s.tangent);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.set(1, 1, 1);
      dummy.position.copy(s.position).addScaledVector(s.up, 0.015);
      dummy.updateMatrix();
      plateInst.setMatrixAt(i, dummy.matrix);
    }
    plateInst.instanceMatrix.needsUpdate = true;
    plateInst.computeBoundingSphere();
    group.add(plateInst);

    // 3. Industrial Amber Curb Hazard Beacons (180 pairs)
    const beaconBase = new THREE.CylinderGeometry(0.2, 0.28, 0.22, 6);
    const beaconCap = new THREE.SphereGeometry(0.16, 8, 6);
    const beaconGeo = trackGeo(
      mergeAndDispose([prepPart(beaconBase, 0, 0.11, 0), prepPart(beaconCap, 0, 0.24, 0)])
    );
    beaconBase.dispose();
    beaconCap.dispose();
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdba74,
        emissive: railEmissive,
        emissiveIntensity: 2.2,
        roughness: 0.22,
      })
    );
    const beaconPairs = 180;
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconPairs * 2);
    for (let i = 0; i < beaconPairs; i++) {
      const s = samples[Math.floor((i / beaconPairs) * sampleCount)];
      for (const side of [-1, 1] as const) {
        basisLeft.copy(s.right).negate();
        basisMat.makeBasis(basisLeft, s.up, s.tangent);
        dummy.quaternion.setFromRotationMatrix(basisMat);
        dummy.scale.set(1, 1, 1);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth + 0.12))
          .addScaledVector(s.up, 1.12);
        dummy.updateMatrix();
        beaconInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    beaconInst.instanceMatrix.needsUpdate = true;
    beaconInst.computeBoundingSphere();
    group.add(beaconInst);
    return;
  }

  if (courseId === 'skycity') {
    // 1. Crystalline Anti-Gravity Side Skirts & Floating Flux Wings (150 pairs)
    const wingUpper = new THREE.BoxGeometry(2.6, 0.22, 1.4);
    const wingLower = new THREE.BoxGeometry(1.9, 0.18, 2.2);
    const crystalFin = new THREE.OctahedronGeometry(0.65, 0);
    const wingGeo = trackGeo(
      mergeAndDispose([
        prepPart(wingUpper, -1.25, -0.12, 0, 0, 0, 0.16),
        prepPart(wingLower, -1.45, -0.78, 0, 0, 0, -0.22),
        prepPart(crystalFin, -2.3, -0.25, 0, 0, 0, 0, 1.4, 0.55, 0.8),
      ])
    );
    wingUpper.dispose();
    wingLower.dispose();
    crystalFin.dispose();

    const wingMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2e235c, metalness: 0.78, roughness: 0.24 })
    );
    const pairCount = 150;
    const wingInst = new THREE.InstancedMesh(wingGeo, wingMat, pairCount * 2);
    for (let i = 0; i < pairCount; i++) {
      const s = samples[Math.floor((i / pairCount) * sampleCount)];
      for (const side of [-1, 1] as const) {
        setSampleSideBasis(s, side);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth + 0.55))
          .addScaledVector(s.up, 0.15);
        dummy.updateMatrix();
        wingInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    wingInst.instanceMatrix.needsUpdate = true;
    wingInst.computeBoundingSphere();
    group.add(wingInst);

    // 2. Center Anti-Grav Flux Induction Discs (140 flush beveled plates)
    const discRing = new THREE.CylinderGeometry(1.05, 1.18, 0.04, 8);
    const discCore = new THREE.CylinderGeometry(0.55, 0.62, 0.05, 8);
    const fluxHousingGeo = trackGeo(prepPart(discRing));
    const fluxGlowGeo = trackGeo(prepPart(discCore, 0, 0.005, 0));
    discRing.dispose();
    discCore.dispose();

    const fluxMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b2d7a, metalness: 0.85, roughness: 0.22 })
    );
    const fluxGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.95,
        roughness: 0.18,
      })
    );
    const discCount = 140;
    const fluxInst = new THREE.InstancedMesh(fluxHousingGeo, fluxMat, discCount);
    const fluxGlowInst = new THREE.InstancedMesh(fluxGlowGeo, fluxGlowMat, discCount);
    for (let i = 0; i < discCount; i++) {
      const s = samples[Math.floor((i / discCount) * sampleCount)];
      basisLeft.copy(s.right).negate();
      basisMat.makeBasis(basisLeft, s.up, s.tangent);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.set(1, 1, 1);
      dummy.position.copy(s.position).addScaledVector(s.up, 0.032);
      dummy.updateMatrix();
      fluxInst.setMatrixAt(i, dummy.matrix);
      fluxGlowInst.setMatrixAt(i, dummy.matrix);
    }
    fluxInst.instanceMatrix.needsUpdate = true;
    fluxGlowInst.instanceMatrix.needsUpdate = true;
    fluxInst.computeBoundingSphere();
    fluxGlowInst.computeBoundingSphere();
    group.add(fluxInst, fluxGlowInst);

    // 3. Outer Violet Halo Edge Chevrons (150 pairs)
    const haloBar = new THREE.BoxGeometry(0.28, 0.16, 3.2);
    const haloGeo = trackGeo(prepPart(haloBar, -2.35, -0.05, 0, 0, 0, 0.18));
    haloBar.dispose();
    const haloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe9d5ff,
        emissive: railEmissive,
        emissiveIntensity: 2.25,
        roughness: 0.18,
      })
    );
    const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, pairCount * 2);
    for (let i = 0; i < pairCount; i++) {
      const s = samples[Math.floor((i / pairCount) * sampleCount)];
      for (const side of [-1, 1] as const) {
        setSampleSideBasis(s, side);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, side * (halfWidth + 0.55))
          .addScaledVector(s.up, 0.15);
        dummy.updateMatrix();
        haloInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
      }
    }
    haloInst.instanceMatrix.needsUpdate = true;
    haloInst.computeBoundingSphere();
    group.add(haloInst);
    return;
  }

  // Default ('orbital'): Cyber-Circuit Center Magnetic Coils + Swept Aero Barrier Fins
  // 1. Center Magnetic Induction Spine Nodes (150 flush coil frames + cyan coil cores)
  const coilFrame = new THREE.BoxGeometry(1.75, 0.04, 2.8);
  const coilRail = new THREE.BoxGeometry(0.32, 0.055, 3.1);
  const coilCore = new THREE.BoxGeometry(0.68, 0.052, 2.1);
  const coilHousingGeo = trackGeo(
    mergeAndDispose([
      prepPart(coilFrame, 0, 0, 0),
      prepPart(coilRail, -0.78, 0.005, 0),
      prepPart(coilRail, 0.78, 0.005, 0),
    ])
  );
  const coilGlowGeo = trackGeo(prepPart(coilCore, 0, 0.01, 0));
  coilFrame.dispose();
  coilRail.dispose();
  coilCore.dispose();

  const coilMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18263d, metalness: 0.86, roughness: 0.28 })
  );
  const coilGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: railEmissive,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    })
  );
  const coilCount = 150;
  const coilInst = new THREE.InstancedMesh(coilHousingGeo, coilMetalMat, coilCount);
  const coilGlowInst = new THREE.InstancedMesh(coilGlowGeo, coilGlowMat, coilCount);
  for (let i = 0; i < coilCount; i++) {
    const s = samples[Math.floor((i / coilCount) * sampleCount)];
    basisLeft.copy(s.right).negate();
    basisMat.makeBasis(basisLeft, s.up, s.tangent);
    dummy.quaternion.setFromRotationMatrix(basisMat);
    dummy.scale.set(1, 1, 1);
    dummy.position.copy(s.position).addScaledVector(s.up, 0.025);
    dummy.updateMatrix();
    coilInst.setMatrixAt(i, dummy.matrix);
    coilGlowInst.setMatrixAt(i, dummy.matrix);
  }
  coilInst.instanceMatrix.needsUpdate = true;
  coilGlowInst.instanceMatrix.needsUpdate = true;
  coilInst.computeBoundingSphere();
  coilGlowInst.computeBoundingSphere();
  group.add(coilInst, coilGlowInst);

  // 2. Swept Exterior Aero Side Blades along barriers (180 pairs)
  const aeroBlade = new THREE.BoxGeometry(1.45, 0.62, 0.36);
  const aeroCap = new THREE.BoxGeometry(0.32, 0.92, 0.52);
  const aeroGeo = trackGeo(
    mergeAndDispose([
      prepPart(aeroBlade, -0.68, 0.35, 0, 0.12, 0, -0.25),
      prepPart(aeroCap, -1.35, 0.62, 0, 0.12, 0, 0),
    ])
  );
  aeroBlade.dispose();
  aeroCap.dispose();

  const aeroMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x132033, metalness: 0.84, roughness: 0.3 })
  );
  const aeroPairs = 180;
  const aeroInst = new THREE.InstancedMesh(aeroGeo, aeroMat, aeroPairs * 2);
  for (let i = 0; i < aeroPairs; i++) {
    const s = samples[Math.floor((i / aeroPairs) * sampleCount)];
    for (const side of [-1, 1] as const) {
      setSampleSideBasis(s, side);
      dummy.position
        .copy(s.position)
        .addScaledVector(s.right, side * (halfWidth + 0.56))
        .addScaledVector(s.up, 0.18);
      dummy.updateMatrix();
      aeroInst.setMatrixAt(i * 2 + (side === 1 ? 0 : 1), dummy.matrix);
    }
  }
  aeroInst.instanceMatrix.needsUpdate = true;
  aeroInst.computeBoundingSphere();
  group.add(aeroInst);
}

// ============================================================================
// ORBITAL NEXUS: HIGH-POLY CYBER-METROPOLIS & VIADUCTS
// ============================================================================

interface BuildingArchetype {
  facadeGeo: THREE.BufferGeometry;
  metalGeo: THREE.BufferGeometry;
  glowGeo: THREE.BufferGeometry;
}

function makeBuildingMaterials(textures: ProceduralTextures, emissiveColor: number) {
  const facadeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.buildingFacadeAlbedo,
    bumpMap: textures.buildingFacadeBump,
    bumpScale: 0.08,
    roughnessMap: textures.buildingFacadeRoughness,
    emissiveMap: textures.buildingEmissive,
    emissive: new THREE.Color(emissiveColor),
    emissiveIntensity: 1.05,
    metalness: 0.58,
    roughness: 0.65,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x162238,
    metalness: 0.82,
    roughness: 0.32,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  return { facadeMat, metalMat, glowMat };
}

/** Archetype 1: Setback Stepped Supertall Skyscraper with Vertical Corner Buttresses & Twin Spires */
function buildSetbackSupertower(): BuildingArchetype {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const uvMain = { u: 1.4, v: 1.0 };

  const facadeParts = [
    prepPart(unitBox, 0, 0.11, 0, 0, 0, 0, 1.0, 0.22, 1.0, uvMain),
    prepPart(unitBox, 0, 0.37, 0, 0, 0, 0, 0.82, 0.3, 0.82, uvMain),
    prepPart(unitBox, 0, 0.67, 0, 0, 0, 0, 0.64, 0.3, 0.64, uvMain),
    prepPart(unitBox, 0, 0.88, 0, 0, 0, 0, 0.44, 0.14, 0.44, uvMain),
  ];

  const metalParts: THREE.BufferGeometry[] = [
    // Stepped terrace collars
    prepPart(unitBox, 0, 0.225, 0, 0, 0, 0, 1.04, 0.018, 1.04),
    prepPart(unitBox, 0, 0.525, 0, 0, 0, 0, 0.86, 0.018, 0.86),
    prepPart(unitBox, 0, 0.825, 0, 0, 0, 0, 0.68, 0.018, 0.68),
    // Mechanical penthouse & twin comms spires
    prepPart(unitBox, 0, 0.965, 0, 0, 0, 0, 0.32, 0.04, 0.32),
    prepPart(unitCyl, -0.09, 1.07, 0, 0, 0, 0, 0.035, 0.18, 0.035),
    prepPart(unitCyl, 0.09, 1.05, 0, 0, 0, 0, 0.028, 0.14, 0.028),
  ];
  // 4 Vertical exterior structural corner ribs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      metalParts.push(
        prepPart(unitBox, sx * 0.42, 0.36, sz * 0.42, 0, 0, 0, 0.06, 0.72, 0.06),
        prepPart(unitBox, sx * 0.23, 0.86, sz * 0.23, 0, 0, 0, 0.045, 0.22, 0.045)
      );
    }
  }

  const glowParts = [
    prepPart(unitBox, 0, 0.52, 0, 0, 0, 0, 0.87, 0.012, 0.87),
    prepPart(unitBox, 0, 0.82, 0, 0, 0, 0, 0.69, 0.012, 0.69),
    prepPart(unitBox, 0, 0.955, 0, 0, 0, 0, 0.46, 0.014, 0.46),
    prepPart(unitCyl, -0.09, 1.16, 0, 0, 0, 0, 0.045, 0.02, 0.045),
  ];

  unitBox.dispose();
  unitCyl.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

/** Archetype 2: Chamfered Octagonal Glass Monolith with Exo-Ribs & Angled Crown */
function buildOctagonalMonolith(): BuildingArchetype {
  const octLower = new THREE.CylinderGeometry(0.49, 0.55, 0.42, 8);
  const octUpper = new THREE.CylinderGeometry(0.38, 0.47, 0.46, 8);
  const octCrown = new THREE.CylinderGeometry(0.18, 0.36, 0.14, 8);
  const ribBox = new THREE.BoxGeometry(1, 1, 1);
  const helipadRing = new THREE.TorusGeometry(0.28, 0.025, 6, 16);
  helipadRing.rotateX(Math.PI / 2);

  const uvMain = { u: 1.5, v: 1.0 };
  const facadeParts = [
    prepPart(octLower, 0, 0.21, 0, 0, Math.PI / 8, 0, 1, 1, 1, uvMain),
    prepPart(octUpper, 0, 0.65, 0, 0, Math.PI / 8, 0, 1, 1, 1, uvMain),
  ];

  const metalParts: THREE.BufferGeometry[] = [
    prepPart(octCrown, 0, 0.94, 0, 0, Math.PI / 8, 0),
    prepPart(ribBox, 0, 0.42, 0, 0, Math.PI / 8, 0, 0.98, 0.022, 0.98),
  ];
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 + Math.PI / 4;
    const rx = Math.cos(ang) * 0.45;
    const rz = Math.sin(ang) * 0.45;
    metalParts.push(prepPart(ribBox, rx, 0.44, rz, 0, -ang, 0, 0.07, 0.86, 0.05));
  }

  const glowParts = [
    prepPart(helipadRing, 0, 0.89, 0),
    prepPart(ribBox, 0, 0.425, 0, 0, Math.PI / 8, 0, 1.01, 0.012, 1.01),
    prepPart(octCrown, 0, 1.02, 0, 0, 0, 0, 0.22, 0.025, 0.22),
  ];

  octLower.dispose();
  octUpper.dispose();
  octCrown.dispose();
  ribBox.dispose();
  helipadRing.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

/** Archetype 3: Twin-Core Skybridge Arcology Tower */
function buildTwinSkybridgeTower(): BuildingArchetype {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const spire = new THREE.CylinderGeometry(0.015, 0.04, 0.16, 6);
  const uvMain = { u: 1.3, v: 1.0 };

  const facadeParts = [
    // Shared grand podium
    prepPart(unitBox, 0, 0.09, 0, 0, 0, 0, 1.06, 0.18, 0.88, uvMain),
    // Twin vertical shafts
    prepPart(unitBox, -0.27, 0.52, 0, 0, 0, 0, 0.38, 0.72, 0.64, uvMain),
    prepPart(unitBox, 0.27, 0.56, 0, 0, 0, 0, 0.38, 0.8, 0.64, uvMain),
  ];

  const metalParts = [
    // Skybridge connectors at mid & upper decks
    prepPart(unitBox, 0, 0.44, 0, 0, 0, 0, 0.56, 0.055, 0.42),
    prepPart(unitBox, 0, 0.74, 0, 0, 0, 0, 0.56, 0.06, 0.46),
    // Cantilevered rooftop decks & spires
    prepPart(unitBox, -0.27, 0.89, 0, 0, 0, 0, 0.42, 0.025, 0.68),
    prepPart(unitBox, 0.27, 0.97, 0, 0, 0, 0, 0.42, 0.025, 0.68),
    prepPart(spire, -0.27, 0.97, 0),
    prepPart(spire, 0.27, 1.05, 0),
  ];

  const glowParts = [
    prepPart(unitBox, 0, 0.44, 0, 0, 0, 0, 0.26, 0.025, 0.45),
    prepPart(unitBox, 0, 0.74, 0, 0, 0, 0, 0.26, 0.025, 0.49),
    prepPart(unitBox, -0.27, 0.905, 0, 0, 0, 0, 0.4, 0.012, 0.66),
    prepPart(unitBox, 0.27, 0.985, 0, 0, 0, 0, 0.4, 0.012, 0.66),
  ];

  unitBox.dispose();
  spire.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

/** Archetype 4: Urban Mid-Rise Podium & Stepped Commercial Block */
function buildUrbanMidriseBlock(): BuildingArchetype {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const uvMain = { u: 1.5, v: 0.75 };

  const facadeParts = [
    prepPart(unitBox, 0, 0.26, 0, 0, 0, 0, 1.0, 0.52, 0.92, uvMain),
    prepPart(unitBox, -0.1, 0.68, 0.05, 0, 0, 0, 0.72, 0.34, 0.7, uvMain),
  ];

  const metalParts = [
    prepPart(unitBox, 0, 0.525, 0, 0, 0, 0, 1.03, 0.02, 0.95),
    // Rooftop HVAC chiller units & comms mast
    prepPart(unitBox, 0.24, 0.57, -0.2, 0, 0, 0, 0.22, 0.07, 0.22),
    prepPart(unitBox, -0.1, 0.87, 0.05, 0, 0, 0, 0.56, 0.04, 0.54),
    prepPart(cyl, -0.1, 0.96, 0.05, 0, 0, 0, 0.025, 0.14, 0.025),
  ];

  const glowParts = [
    prepPart(unitBox, 0, 0.04, 0, 0, 0, 0, 1.02, 0.016, 0.94),
    prepPart(unitBox, -0.1, 0.855, 0.05, 0, 0, 0, 0.73, 0.012, 0.71),
  ];

  unitBox.dispose();
  cyl.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

function populateBuildingInstances(
  ctx: SceneryBuildContext,
  arch: BuildingArchetype,
  placements: { x: number; y: number; z: number; w: number; h: number; d: number; rotY: number; shade: number; glowHex: number }[],
  mats: { facadeMat: THREE.Material; metalMat: THREE.Material; glowMat: THREE.Material }
) {
  if (placements.length === 0) return;
  const fGeo = ctx.trackGeo(arch.facadeGeo);
  const mGeo = ctx.trackGeo(arch.metalGeo);
  const gGeo = ctx.trackGeo(arch.glowGeo);

  const fInst = new THREE.InstancedMesh(fGeo, mats.facadeMat, placements.length);
  const mInst = new THREE.InstancedMesh(mGeo, mats.metalMat, placements.length);
  const gInst = new THREE.InstancedMesh(gGeo, mats.glowMat, placements.length);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const glowTint = new THREE.Color();

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.w, p.h, p.d);
    dummy.updateMatrix();
    fInst.setMatrixAt(i, dummy.matrix);
    mInst.setMatrixAt(i, dummy.matrix);
    gInst.setMatrixAt(i, dummy.matrix);

    tint.setRGB(p.shade * 0.88, p.shade * 0.96, p.shade * 1.12);
    fInst.setColorAt(i, tint);
    glowTint.setHex(p.glowHex);
    gInst.setColorAt(i, glowTint);
  }

  for (const inst of [fInst, mInst, gInst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    ctx.group.add(inst);
  }
}

export function buildOrbitalCityScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;

  // 1. Nocturnal Cyber-Metropolis Urban Street Grid Floor
  const basinGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600));
  basinGeo.rotateX(-Math.PI / 2);
  const basinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.groundGridTexture,
      roughness: 0.72,
      metalness: 0.35,
    })
  );
  const basinMesh = new THREE.Mesh(basinGeo, basinMat);
  basinMesh.position.set(centerX, floorY, centerZ);
  group.add(basinMesh);

  // 2. High-Altitude Orbital Starfield Dome
  const starCount = 1100;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.508) % 360) * (Math.PI / 180);
    const phi = (((i * 73) % 72) + 10) * (Math.PI / 180);
    const rad = 2000;
    starPos[i * 3] = centerX + rad * Math.cos(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.sin(phi);
    starPos[i * 3 + 2] = centerZ + rad * Math.cos(phi) * Math.sin(theta);
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({ color: 0xbae6fd, size: 4.2, sizeAttenuation: true })
  );
  group.add(new THREE.Points(starGeo, starMat));

  // 3. Colossal Stratospheric Orbital Ring Station + Docking Array
  const ringSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.86, roughness: 0.24 })
  );
  const ringCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    })
  );
  const ringGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.22,
    })
  );

  const megaRingGroup = new THREE.Group();
  megaRingGroup.position.set(centerX, -180, centerZ - 120);
  megaRingGroup.rotation.set(Math.PI * 0.36, 0.24, -0.18);
  const outerSteelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1280, 15, 18, 128)),
    ringSteelMat
  );
  const innerGlowRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1260, 5.5, 12, 128)),
    ringCyanMat
  );
  const secondaryHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(960, 4.8, 12, 96)),
    ringGoldMat
  );
  secondaryHalo.rotation.set(0.32, -0.45, 0.2);

  // 24 Orbital Station Truss & Docking Modules arrayed around outer ring
  const dockModGeo = trackGeo(new THREE.BoxGeometry(26, 46, 54));
  const dockInst = new THREE.InstancedMesh(dockModGeo, ringSteelMat, 24);
  const dObj = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dObj.position.set(Math.cos(a) * 1280, Math.sin(a) * 1280, 0);
    dObj.rotation.set(0, 0, a);
    dObj.updateMatrix();
    dockInst.setMatrixAt(i, dObj.matrix);
  }
  dockInst.instanceMatrix.needsUpdate = true;
  dockInst.computeBoundingSphere();

  megaRingGroup.add(outerSteelRing, innerGlowRing, secondaryHalo, dockInst);
  group.add(megaRingGroup);
  ctx.onOrbitalRings?.(innerGlowRing, secondaryHalo);

  // 4. Elevated Cross-City Highway Viaducts beneath circuit (multi-part highway deck + piers + light rails)
  const deckBox = new THREE.BoxGeometry(18, 2.2, 60);
  const barrierBox = new THREE.BoxGeometry(0.9, 1.4, 60);
  const pierBox = new THREE.BoxGeometry(3.2, 16, 3.2);
  const laneGlowBox = new THREE.BoxGeometry(0.45, 0.3, 60);

  const viaductHullGeo = trackGeo(
    mergeAndDispose([
      prepPart(deckBox, 0, 16, 0),
      prepPart(barrierBox, -8.8, 17.5, 0),
      prepPart(barrierBox, 8.8, 17.5, 0),
      prepPart(pierBox, -5.8, 8, -16),
      prepPart(pierBox, 5.8, 8, -16),
      prepPart(pierBox, -5.8, 8, 16),
      prepPart(pierBox, 5.8, 8, 16),
    ])
  );
  const viaductGlowGeo = trackGeo(
    mergeAndDispose([
      prepPart(laneGlowBox, -4.4, 17.2, 0),
      prepPart(laneGlowBox, 4.4, 17.2, 0),
    ])
  );
  deckBox.dispose();
  barrierBox.dispose();
  pierBox.dispose();
  laneGlowBox.dispose();

  const viaductPlacements: { x: number; z: number; rotY: number }[] = [];
  for (let row = -1200; row <= 1200; row += 190) {
    for (let seg = -1200; seg <= 1200; seg += 62) {
      const vx = centerX + row;
      const vz = centerZ + seg;
      if (isClearOfTrackSamples(vx, vz, samples, 48) && minDistToTrack(vx, vz, samples) < 950) {
        viaductPlacements.push({ x: vx, z: vz, rotY: 0 });
      }
      if (viaductPlacements.length >= 110) break;
    }
    if (viaductPlacements.length >= 110) break;
  }

  if (viaductPlacements.length > 0) {
    const vMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111a2e, metalness: 0.72, roughness: 0.42 }));
    const vgMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5, roughness: 0.2 })
    );
    const vHullInst = new THREE.InstancedMesh(viaductHullGeo, vMat, viaductPlacements.length);
    const vGlowInst = new THREE.InstancedMesh(viaductGlowGeo, vgMat, viaductPlacements.length);
    const vDummy = new THREE.Object3D();
    for (let i = 0; i < viaductPlacements.length; i++) {
      vDummy.position.set(viaductPlacements[i].x, floorY, viaductPlacements[i].z);
      vDummy.rotation.set(0, viaductPlacements[i].rotY, 0);
      vDummy.scale.set(1, 1, 1);
      vDummy.updateMatrix();
      vHullInst.setMatrixAt(i, vDummy.matrix);
      vGlowInst.setMatrixAt(i, vDummy.matrix);
    }
    vHullInst.instanceMatrix.needsUpdate = true;
    vGlowInst.instanceMatrix.needsUpdate = true;
    vHullInst.computeBoundingSphere();
    vGlowInst.computeBoundingSphere();
    group.add(vHullInst, vGlowInst);
  }

  // 5. Dense High-Poly Cyber-Metropolis Skyscrapers (4 distinct multi-part archetypes, ~350 buildings)
  const { facadeMat, metalMat, glowMat } = makeBuildingMaterials(textures, 0x94a3b8);
  trackMat(facadeMat);
  trackMat(metalMat);
  trackMat(glowMat);

  const archSetback = buildSetbackSupertower();
  const archOct = buildOctagonalMonolith();
  const archTwin = buildTwinSkybridgeTower();
  const archMid = buildUrbanMidriseBlock();

  type BldgPlacement = {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    shade: number;
    glowHex: number;
  };
  const buckets: [BldgPlacement[], BldgPlacement[], BldgPlacement[], BldgPlacement[]] = [[], [], [], []];
  const glowColors = [0x22d3ee, 0x38bdf8, 0xfbbf24, 0xa855f7];

  let totalPlaced = 0;
  let attempt = 0;
  while (totalPlaced < 350 && attempt < 3200) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 95 + ((attempt * 83) % 1480);
    const tx = centerX + Math.cos(angle) * dist;
    const tz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(tx, tz, samples, 62)) continue;

    const kind = attempt % 4;
    const isMidrise = kind === 3 || attempt % 5 === 0;
    const w = isMidrise ? 28 + ((attempt * 19) % 30) : 26 + ((attempt * 23) % 34);
    const d = isMidrise ? 28 + ((attempt * 29) % 30) : 26 + ((attempt * 31) % 34);
    const h = isMidrise ? 42 + ((attempt * 41) % 72) : 110 + ((attempt * 89) % 240);
    const rotY = ((attempt * 13) % 4) * (Math.PI / 2);
    const shade = 0.72 + (attempt % 5) * 0.08;
    const glowHex = glowColors[attempt % glowColors.length];

    buckets[kind].push({ x: tx, y: floorY, z: tz, w, h, d, rotY, shade, glowHex });
    totalPlaced++;
  }

  populateBuildingInstances(ctx, archSetback, buckets[0], { facadeMat, metalMat, glowMat });
  populateBuildingInstances(ctx, archOct, buckets[1], { facadeMat, metalMat, glowMat });
  populateBuildingInstances(ctx, archTwin, buckets[2], { facadeMat, metalMat, glowMat });
  populateBuildingInstances(ctx, archMid, buckets[3], { facadeMat, metalMat, glowMat });

  // 6. Grand Category Nexus Citadels (6 high-detail stepped monumental landmarks)
  const nexusBaseGeo = trackGeo(new THREE.CylinderGeometry(32, 42, 24, 16));
  const nexusTerraceGeo = trackGeo(new THREE.CylinderGeometry(24, 30, 18, 16));
  const nexusShaftGeo = trackGeo(new THREE.CylinderGeometry(10, 19, 155, 16));
  const nexusNeedleGeo = trackGeo(new THREE.CylinderGeometry(1.2, 4.5, 105, 12));
  const nexusRingGeo = trackGeo(new THREE.TorusGeometry(28, 2.2, 12, 36));
  nexusRingGeo.rotateX(Math.PI / 2);
  const nexusButtressGeo = trackGeo(new THREE.BoxGeometry(3.6, 85, 8.5));

  const nexusMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.82, roughness: 0.24 })
  );
  const domainColors = [0x06b6d4, 0x14b8a6, 0xf97316, 0xa855f7];
  const domainMats = domainColors.map((col) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 2.1,
        roughness: 0.2,
      })
    )
  );

  const nexusSpots: [number, number, number][] = [
    [centerX + 40, centerZ - 140, 0],
    [centerX - 380, centerZ - 420, 1],
    [centerX + 340, centerZ + 220, 2],
    [centerX - 360, centerZ + 380, 3],
    [centerX + 420, centerZ - 320, 0],
    [centerX - 140, centerZ + 620, 1],
  ];
  for (const [nx, nz, colorIdx] of nexusSpots) {
    if (!isClearOfTrackSamples(nx, nz, samples, 76)) continue;
    const nexus = new THREE.Group();
    nexus.position.set(nx, floorY, nz);

    const base = new THREE.Mesh(nexusBaseGeo, nexusMetalMat);
    base.position.y = 12;
    const terrace = new THREE.Mesh(nexusTerraceGeo, nexusMetalMat);
    terrace.position.y = 32;
    const shaft = new THREE.Mesh(nexusShaftGeo, nexusMetalMat);
    shaft.position.y = 112;
    nexus.add(base, terrace, shaft);

    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2;
      const butt = new THREE.Mesh(nexusButtressGeo, nexusMetalMat);
      butt.position.set(Math.cos(ang) * 20, 62, Math.sin(ang) * 20);
      butt.rotation.y = -ang;
      butt.rotation.z = 0.16;
      nexus.add(butt);
    }

    const accentMat = domainMats[colorIdx % domainMats.length];
    const lowerRing = new THREE.Mesh(nexusRingGeo, accentMat);
    lowerRing.position.y = 75;
    const upperRing = new THREE.Mesh(nexusRingGeo, ringGoldMat);
    upperRing.scale.setScalar(0.76);
    upperRing.position.y = 148;
    const needle = new THREE.Mesh(nexusNeedleGeo, accentMat);
    needle.position.y = 228;
    nexus.add(lowerRing, upperRing, needle);

    if (ctx.detailTier === 'hero') {
      const beamCol = domainColors[colorIdx % domainColors.length];
      const beamGeo = trackGeo(new THREE.CylinderGeometry(1.4, 9.5, 420, 12, 1, true));
      const beamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: beamCol,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.y = 390;
      nexus.add(beamMesh);
    }

    group.add(nexus);
  }

  // 7. Hero Tier: Animated Cyber-Traffic Streams gliding along Elevated Viaducts
  if (ctx.detailTier === 'hero' && viaductPlacements.length > 0) {
    const trafficCount = Math.min(120, viaductPlacements.length * 2);
    const podGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.75, 5.4));
    const podMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    const trafficInst = new THREE.InstancedMesh(podGeo, podMat, trafficCount);
    const specs: ViaductTrafficSpec[] = [];
    const tColor = new THREE.Color();
    const dummy = new THREE.Object3D();
    for (let i = 0; i < trafficCount; i++) {
      const vp = viaductPlacements[i % viaductPlacements.length];
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? 4.4 : -4.4;
      const spec: ViaductTrafficSpec = {
        x: vp.x,
        y: floorY + 17.6,
        baseZ: vp.z,
        laneOffset,
        dir,
        speed: 38 + (i % 5) * 9,
        phase: (i * 19.7) % 60,
      };
      specs.push(spec);
      dummy.position.set(spec.x + spec.laneOffset, spec.y, spec.baseZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trafficInst.setMatrixAt(i, dummy.matrix);
      tColor.setHex(dir === 1 ? 0x38bdf8 : 0xfbbf24);
      trafficInst.setColorAt(i, tColor);
    }
    trafficInst.instanceMatrix.needsUpdate = true;
    if (trafficInst.instanceColor) trafficInst.instanceColor.needsUpdate = true;
    trafficInst.computeBoundingSphere();
    group.add(trafficInst);
    ctx.onViaductTraffic?.(trafficInst, specs);
  }
}

// ============================================================================
// OCEANIC: MARINE METROPOLIS, FUSION POWER PLANTS & WIND TURBINES
// ============================================================================

function buildMarineArcologyArchetype(): BuildingArchetype {
  const hexCaisson = new THREE.CylinderGeometry(0.62, 0.72, 0.12, 8);
  const towerCore = new THREE.CylinderGeometry(0.42, 0.52, 0.52, 8);
  const upperDeck = new THREE.CylinderGeometry(0.3, 0.4, 0.28, 8);
  const collarRing = new THREE.TorusGeometry(0.5, 0.024, 6, 16);
  collarRing.rotateX(Math.PI / 2);
  const mast = new THREE.CylinderGeometry(0.025, 0.045, 0.16, 6);

  const uvMain = { u: 1.5, v: 0.9 };
  const facadeParts = [
    prepPart(towerCore, 0, 0.38, 0, 0, Math.PI / 8, 0, 1, 1, 1, uvMain),
    prepPart(upperDeck, 0, 0.78, 0, 0, Math.PI / 8, 0, 1, 1, 1, uvMain),
  ];
  const metalParts = [
    prepPart(hexCaisson, 0, 0.06, 0, 0, Math.PI / 8, 0),
    prepPart(mast, 0, 0.98, 0),
  ];
  const glowParts = [
    prepPart(collarRing, 0, 0.13, 0),
    prepPart(collarRing, 0, 0.64, 0, 0, 0, 0, 0.82, 1, 0.82),
    prepPart(collarRing, 0, 0.92, 0, 0, 0, 0, 0.58, 1, 0.58),
  ];
  hexCaisson.dispose();
  towerCore.dispose();
  upperDeck.dispose();
  collarRing.dispose();
  mast.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

function buildCoolingRefineryArchetype(): BuildingArchetype {
  // Hyperboloid nuclear/tidal cooling tower via LatheGeometry
  const lathePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = 0.26 + 0.16 * Math.pow(t - 0.65, 2) * 2.2;
    lathePts.push(new THREE.Vector2(r, t * 0.78 + 0.08));
  }
  const coolingTower = new THREE.LatheGeometry(lathePts, 16);
  const deckBox = new THREE.BoxGeometry(1.1, 0.08, 1.1);
  const sphereTank = new THREE.SphereGeometry(0.18, 12, 10);
  const pipe = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8);
  const torus = new THREE.TorusGeometry(0.28, 0.02, 6, 16);
  torus.rotateX(Math.PI / 2);

  const facadeParts = [prepPart(coolingTower, -0.15, 0, 0)];
  const metalParts = [
    prepPart(deckBox, 0, 0.04, 0),
    prepPart(sphereTank, 0.28, 0.24, 0.2),
    prepPart(sphereTank, 0.28, 0.24, -0.2),
    prepPart(pipe, 0.12, 0.26, 0, 0, 0, Math.PI / 2),
  ];
  const glowParts = [
    prepPart(torus, -0.15, 0.85, 0),
    prepPart(torus, -0.15, 0.12, 0, 0, 0, 0, 1.28, 1, 1.28),
  ];
  coolingTower.dispose();
  deckBox.dispose();
  sphereTank.dispose();
  pipe.dispose();
  torus.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

export function buildOceanicCityScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;

  // 1. Subdivided Ocean Surface with Wave Bump Map
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600, 64, 64));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.oceanSurfaceTexture,
      bumpMap: textures.oceanBumpTexture,
      bumpScale: 0.35,
      roughness: 0.2,
      metalness: 0.62,
    })
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(centerX, floorY, centerZ);
  group.add(oceanMesh);

  if (ctx.detailTier !== 'standard') {
    const waveTime = { value: 0 };
    ctx.onShaderTimeUniform?.(waveTime);
    const glintGeo = trackGeo(new THREE.CircleGeometry(2400, 32));
    glintGeo.rotateX(-Math.PI / 2);
    const glintMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: waveTime,
          uColor: { value: new THREE.Color(ctx.detailTier === 'hero' ? 0x5eead4 : 0x2dd4bf) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vWorldXz;
          varying float vFade;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldXz = wp.xz;
            vFade = clamp(1.0 - length(position.xz) / 2400.0, 0.0, 1.0);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vWorldXz;
          varying float vFade;
          void main() {
            vec2 p = vWorldXz * 0.022;
            float w1 = sin(p.x * 1.4 + p.y * 0.9 + uTime * 1.3);
            float w2 = cos(p.x * 0.8 - p.y * 1.5 - uTime * 1.1);
            float crest = pow(max(0.0, (w1 + w2) * 0.5), 3.2);
            gl_FragColor = vec4(uColor * 1.3, crest * 0.24 * vFade);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const glintMesh = new THREE.Mesh(glintGeo, glintMat);
    glintMesh.position.set(centerX, floorY + 0.35, centerZ);
    group.add(glintMesh);
  }

  // 2. Marine Arcology Towers & Hyperboloid Cooling Complexes (~210 multi-part buildings)
  const { facadeMat, metalMat, glowMat } = makeBuildingMaterials(textures, 0x5eead4);
  trackMat(facadeMat);
  trackMat(metalMat);
  trackMat(glowMat);

  const arcologyArch = buildMarineArcologyArchetype();
  const refineryArch = buildCoolingRefineryArchetype();

  type BldgPlacement = {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    shade: number;
    glowHex: number;
  };
  const arcList: BldgPlacement[] = [];
  const refList: BldgPlacement[] = [];

  let placed = 0;
  let attempt = 0;
  while (placed < 210 && attempt < 2200) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 140 + ((attempt * 97) % 1420);
    const tx = centerX + Math.cos(angle) * dist;
    const tz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(tx, tz, samples, 62)) continue;

    const isRefinery = attempt % 4 === 0;
    const w = isRefinery ? 34 + ((attempt * 19) % 24) : 26 + ((attempt * 23) % 34);
    const d = w;
    const h = isRefinery ? 68 + ((attempt * 37) % 68) : 70 + ((attempt * 79) % 185);
    const rotY = ((attempt * 17) % 8) * (Math.PI / 4);
    const shade = 0.72 + (attempt % 5) * 0.08;
    const glowHex = attempt % 3 === 0 ? 0xf59e0b : 0x2dd4bf;

    if (isRefinery) {
      refList.push({ x: tx, y: floorY, z: tz, w, h, d, rotY, shade, glowHex });
    } else {
      arcList.push({ x: tx, y: floorY, z: tz, w, h, d, rotY, shade, glowHex });
    }
    placed++;
  }
  populateBuildingInstances(ctx, arcologyArch, arcList, { facadeMat, metalMat, glowMat });
  populateBuildingInstances(ctx, refineryArch, refList, { facadeMat, metalMat, glowMat });

  // 3. Elevated Sea-Causeway Harbor Bridges & Breakwaters (85 instances)
  const bridgeDeck = new THREE.BoxGeometry(16, 2.6, 58);
  const bridgePier = new THREE.CylinderGeometry(2.2, 3.0, 14, 8);
  const bridgeLight = new THREE.BoxGeometry(0.6, 0.5, 58);
  const bridgeGeo = trackGeo(
    mergeAndDispose([
      prepPart(bridgeDeck, 0, 13, 0),
      prepPart(bridgePier, -5, 6.5, -18),
      prepPart(bridgePier, 5, 6.5, -18),
      prepPart(bridgePier, -5, 6.5, 18),
      prepPart(bridgePier, 5, 6.5, 18),
    ])
  );
  const bridgeGlowGeo = trackGeo(
    mergeAndDispose([
      prepPart(bridgeLight, -7.6, 14.5, 0),
      prepPart(bridgeLight, 7.6, 14.5, 0),
    ])
  );
  bridgeDeck.dispose();
  bridgePier.dispose();
  bridgeLight.dispose();

  const bSpots: { x: number; z: number; rotY: number }[] = [];
  for (let i = 0; i < 650 && bSpots.length < 85; i++) {
    const ang = ((i * 111.3) % 360) * (Math.PI / 180);
    const dist = 160 + ((i * 127) % 1250);
    const bx = centerX + Math.cos(ang) * dist;
    const bz = centerZ + Math.sin(ang) * dist;
    if (!isClearOfTrackSamples(bx, bz, samples, 50)) continue;
    bSpots.push({ x: bx, z: bz, rotY: ang + Math.PI / 2 });
  }
  if (bSpots.length > 0) {
    const brMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x10283d, metalness: 0.7, roughness: 0.4 }));
    const brInst = new THREE.InstancedMesh(bridgeGeo, brMat, bSpots.length);
    const brGlowInst = new THREE.InstancedMesh(bridgeGlowGeo, glowMat, bSpots.length);
    const bDummy = new THREE.Object3D();
    bSpots.forEach((bs, idx) => {
      bDummy.position.set(bs.x, floorY, bs.z);
      bDummy.rotation.set(0, bs.rotY, 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      brInst.setMatrixAt(idx, bDummy.matrix);
      brGlowInst.setMatrixAt(idx, bDummy.matrix);
    });
    brInst.instanceMatrix.needsUpdate = true;
    brGlowInst.instanceMatrix.needsUpdate = true;
    brInst.computeBoundingSphere();
    brGlowInst.computeBoundingSphere();
    group.add(brInst, brGlowInst);
  }

  // 4. 36 Animated Offshore Wind / Tidal Turbines
  const mastCyl = new THREE.CylinderGeometry(1.1, 2.2, 62, 10);
  const nacelleBox = new THREE.BoxGeometry(3.2, 3.2, 7.5);
  const caissonCyl = new THREE.CylinderGeometry(5.5, 7.2, 6, 12);
  const turbineMastGeo = trackGeo(
    mergeAndDispose([
      prepPart(caissonCyl, 0, 3, 0),
      prepPart(mastCyl, 0, 34, 0),
      prepPart(nacelleBox, 0, 65, 1.5),
    ])
  );
  mastCyl.dispose();
  nacelleBox.dispose();
  caissonCyl.dispose();

  const hubCyl = new THREE.CylinderGeometry(1.4, 1.6, 2.8, 10);
  hubCyl.rotateX(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(1.4, 24, 0.36);
  const rotorParts: THREE.BufferGeometry[] = [prepPart(hubCyl, 0, 0, 0)];
  for (let b = 0; b < 3; b++) {
    const ba = (b * Math.PI * 2) / 3;
    rotorParts.push(prepPart(bladeGeo, Math.sin(ba) * 12, Math.cos(ba) * 12, 0.4, 0, 0, -ba));
  }
  const turbineRotorGeo = trackGeo(mergeAndDispose(rotorParts));
  hubCyl.dispose();
  bladeGeo.dispose();

  const turbineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 })
  );
  const turbineSpots: TurbineBladeTransform[] = [];
  for (let i = 0; i < 400 && turbineSpots.length < 36; i++) {
    const ang = ((i * 79.5) % 360) * (Math.PI / 180);
    const dist = 200 + ((i * 151) % 1300);
    const tx = centerX + Math.cos(ang) * dist;
    const tz = centerZ + Math.sin(ang) * dist;
    if (!isClearOfTrackSamples(tx, tz, samples, 60)) continue;
    turbineSpots.push({
      x: tx,
      y: floorY,
      z: tz,
      yaw: ang,
      scale: 0.9 + (i % 4) * 0.12,
      phase: i * 0.85,
    });
  }
  if (turbineSpots.length > 0) {
    const tMastInst = new THREE.InstancedMesh(turbineMastGeo, turbineMat, turbineSpots.length);
    const tRotorInst = new THREE.InstancedMesh(turbineRotorGeo, turbineMat, turbineSpots.length);
    const tDummy = new THREE.Object3D();
    turbineSpots.forEach((ts, idx) => {
      tDummy.position.set(ts.x, ts.y, ts.z);
      tDummy.rotation.set(0, ts.yaw, 0);
      tDummy.scale.setScalar(ts.scale);
      tDummy.updateMatrix();
      tMastInst.setMatrixAt(idx, tDummy.matrix);

      tDummy.position.set(
        ts.x + Math.sin(ts.yaw) * 5.2 * ts.scale,
        ts.y + 65 * ts.scale,
        ts.z + Math.cos(ts.yaw) * 5.2 * ts.scale
      );
      tDummy.rotation.set(0, ts.yaw, ts.phase);
      tDummy.updateMatrix();
      tRotorInst.setMatrixAt(idx, tDummy.matrix);
    });
    tMastInst.instanceMatrix.needsUpdate = true;
    tRotorInst.instanceMatrix.needsUpdate = true;
    tMastInst.computeBoundingSphere();
    tRotorInst.computeBoundingSphere();
    group.add(tMastInst, tRotorInst);
    ctx.onOceanTurbines?.(tRotorInst, turbineSpots);
  }

  // 5. Composite Multi-Part Offshore Fusion Power Plant Complexes (6 high-detail facilities)
  const plantBaseGeo = trackGeo(new THREE.CylinderGeometry(30, 38, 18, 24));
  const plantSeawallGeo = trackGeo(new THREE.CylinderGeometry(42, 46, 8, 24));
  const plantDomeGeo = trackGeo(new THREE.SphereGeometry(20, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2));
  const plantCoreRingGeo = trackGeo(new THREE.TorusGeometry(24, 2.0, 12, 36));
  plantCoreRingGeo.rotateX(Math.PI / 2);
  const plantSpireGeo = trackGeo(new THREE.CylinderGeometry(2.2, 4.8, 66, 16));
  const plantTankGeo = trackGeo(new THREE.SphereGeometry(6.5, 16, 12));

  const plantShellMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x163246, metalness: 0.78, roughness: 0.28 })
  );
  const plantReactorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    })
  );
  const plantAquaGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.7,
      roughness: 0.25,
    })
  );

  const plantSpots = [
    [centerX + 180, centerZ - 260],
    [centerX - 240, centerZ + 180],
    [centerX + 460, centerZ + 280],
    [centerX - 420, centerZ - 420],
    [centerX + 680, centerZ - 180],
    [centerX + 60, centerZ + 520],
  ];
  for (const [px, pz] of plantSpots) {
    if (!isClearOfTrackSamples(px, pz, samples, 72)) continue;
    const plant = new THREE.Group();
    plant.position.set(px, floorY, pz);

    const seawall = new THREE.Mesh(plantSeawallGeo, plantShellMat);
    seawall.position.y = 4;
    const base = new THREE.Mesh(plantBaseGeo, plantShellMat);
    base.position.y = 12;
    const dome = new THREE.Mesh(plantDomeGeo, plantAquaGlowMat);
    dome.position.y = 21;
    const ring = new THREE.Mesh(plantCoreRingGeo, plantReactorMat);
    ring.position.y = 26;
    ctx.animatedReactorRings.push(ring);

    const spire = new THREE.Mesh(plantSpireGeo, plantShellMat);
    spire.position.y = 50;
    const beacon = new THREE.Mesh(plantCoreRingGeo, plantReactorMat);
    beacon.scale.setScalar(0.32);
    beacon.position.y = 78;
    ctx.animatedReactorRings.push(beacon);

    plant.add(seawall, base, dome, ring, spire, beacon);
    for (let t = 0; t < 4; t++) {
      const ang = (t * Math.PI) / 2 + Math.PI / 4;
      const tank = new THREE.Mesh(plantTankGeo, plantShellMat);
      tank.position.set(Math.cos(ang) * 32, 11, Math.sin(ang) * 32);
      plant.add(tank);
    }
    if (ctx.detailTier === 'hero') {
      const beaconBeamGeo = trackGeo(new THREE.CylinderGeometry(1.6, 8.2, 340, 12, 1, true));
      const beaconBeamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const beaconBeam = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
      beaconBeam.position.y = 240;
      plant.add(beaconBeam);
    }
    group.add(plant);
  }
}

// ============================================================================
// LUNAR FRONTIER: 3D CRATERED TERRAIN, BIO-DOMES & COLONY HABITATS
// ============================================================================

const LUNAR_CRATERS = [
  { x: -320, z: -380, r: 220, depth: 24 },
  { x: 420, z: -260, r: 280, depth: 28 },
  { x: -580, z: 320, r: 260, depth: 26 },
  { x: 260, z: 480, r: 240, depth: 22 },
  { x: -940, z: -560, r: 340, depth: 34 },
  { x: 760, z: 180, r: 320, depth: 30 },
  { x: -240, z: 880, r: 300, depth: 28 },
  { x: 580, z: -860, r: 360, depth: 36 },
  { x: -1150, z: 220, r: 380, depth: 40 },
];

function computeLunarHeightOffset(wx: number, wz: number, cx: number, cz: number, samples: TrackSample[]): number {
  const rx = wx - cx;
  const rz = wz - cz;
  let h =
    Math.sin(rx * 0.0045) * Math.cos(rz * 0.0045) * 9 +
    Math.sin((rx + rz) * 0.011) * 4.5 +
    Math.cos((rx - rz) * 0.018) * 2.2;

  for (const c of LUNAR_CRATERS) {
    const dx = rx - c.x;
    const dz = rz - c.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < c.r * 1.4) {
      const t = dist / c.r;
      if (t < 0.88) {
        const bowl = Math.cos((t / 0.88) * (Math.PI / 2));
        h -= bowl * c.depth;
      }
      const rim = Math.exp(-Math.pow((t - 0.96) / 0.16, 2));
      h += rim * (c.depth * 0.55);
    }
  }

  // Distant basin rim mountains
  const radialDist = Math.sqrt(rx * rx + rz * rz);
  if (radialDist > 1250) {
    const edgeFactor = Math.min(1, (radialDist - 1250) / 700);
    h += edgeFactor * (34 + Math.sin(Math.atan2(rz, rx) * 7) * 14);
  }

  // Keep terrain grounded smoothly beneath the track corridor so support pylons always meet regolith cleanly
  const trackDist = minDistToTrack(wx, wz, samples);
  const trackMask = THREE.MathUtils.clamp((trackDist - 36) / 68, 0, 1);
  return h * trackMask;
}

export function buildLunarFrontierScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;

  // 1. High-Polygon 3D Displaced Lunar Crater Terrain (140x140 = 39,200 triangles)
  const lunarGeo = trackGeo(new THREE.PlaneGeometry(5200, 5200, 140, 140));
  lunarGeo.rotateX(-Math.PI / 2);
  const posAttr = lunarGeo.getAttribute('position');
  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const dy = computeLunarHeightOffset(centerX + lx, centerZ + lz, centerX, centerZ, samples);
    posAttr.setY(i, dy);
  }
  posAttr.needsUpdate = true;
  lunarGeo.computeVertexNormals();

  const lunarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.lunarSurfaceTexture,
      bumpMap: textures.lunarBumpTexture,
      bumpScale: 0.45,
      roughness: 0.9,
      metalness: 0.08,
    })
  );
  const lunarMesh = new THREE.Mesh(lunarGeo, lunarMat);
  lunarMesh.position.set(centerX, floorY, centerZ);
  lunarMesh.receiveShadow = true;
  group.add(lunarMesh);

  // 2. High-Density Starfield Dome & Textured Earth in Lunar Sky
  const starCount = 1200;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.508) % 360) * (Math.PI / 180);
    const phi = (((i * 73) % 75) + 8) * (Math.PI / 180);
    const rad = 1950;
    starPos[i * 3] = centerX + rad * Math.cos(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.sin(phi);
    starPos[i * 3 + 2] = centerZ + rad * Math.cos(phi) * Math.sin(theta);
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({ color: 0xe2e8f0, size: 4.5, sizeAttenuation: true })
  );
  group.add(new THREE.Points(starGeo, starMat));

  const earthGroup = new THREE.Group();
  earthGroup.position.set(centerX + 520, 420, centerZ - 1450);
  const earthSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(132, 32, 24)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.earthSurfaceTexture,
        emissiveMap: textures.earthSurfaceTexture,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: ctx.detailTier === 'hero' ? 0.54 : 0.42,
        roughness: 0.55,
      })
    )
  );
  const earthHalo = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(ctx.detailTier !== 'standard' ? 146 : 142, 28, 20)),
    trackMat(
      ctx.detailTier !== 'standard'
        ? new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color(0x38bdf8) },
            },
            vertexShader: /* glsl */ `
              varying vec3 vNormalView;
              varying vec3 vViewPos;
              void main() {
                vNormalView = normalize(normalMatrix * normal);
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                vViewPos = -mv.xyz;
                gl_Position = projectionMatrix * mv;
              }
            `,
            fragmentShader: /* glsl */ `
              uniform vec3 uColor;
              varying vec3 vNormalView;
              varying vec3 vViewPos;
              void main() {
                vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
                float rim = pow(clamp(0.72 - dot(normalize(vNormalView), -V), 0.0, 1.0), 2.4);
                gl_FragColor = vec4(uColor * 1.4, rim * 0.65);
              }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.BackSide,
          })
        : new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.22,
            side: THREE.BackSide,
          })
    )
  );
  earthGroup.add(earthSphere, earthHalo);
  ctx.onEarthSphere?.(earthSphere);
  group.add(earthGroup);

  // 3. Geodesic Lunar Bio-Domes, Hydroponic Cores & Parabolic Comms Arrays
  const domeBaseGeo = trackGeo(new THREE.CylinderGeometry(34, 38, 8, 24));
  const domeGlassGeo = trackGeo(new THREE.IcosahedronGeometry(28, 3));
  const domeBioCoreGeo = trackGeo(new THREE.CylinderGeometry(16, 20, 12, 16));
  const domeRingGeo = trackGeo(new THREE.TorusGeometry(32, 1.35, 10, 36));
  domeRingGeo.rotateX(Math.PI / 2);
  const radarMastGeo = trackGeo(new THREE.CylinderGeometry(2.2, 3.8, 50, 12));
  const dishPts = [
    new THREE.Vector2(0.1, 0),
    new THREE.Vector2(5, 1.2),
    new THREE.Vector2(10.5, 4.0),
    new THREE.Vector2(14.5, 8.2),
  ];
  const radarDishGeo = trackGeo(new THREE.LatheGeometry(dishPts, 24));
  const airlockTunnelGeo = trackGeo(new THREE.CylinderGeometry(3.4, 3.4, 20, 10));
  airlockTunnelGeo.rotateZ(Math.PI / 2);

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.76, roughness: 0.34 })
  );
  const bioGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.25,
      wireframe: true,
    })
  );
  const bioCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.85,
      roughness: 0.45,
    })
  );
  const baseAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.9,
      roughness: 0.3,
    })
  );

  const baseLocations = [
    [centerX - 180, centerZ - 260],
    [centerX - 420, centerZ + 120],
    [centerX - 240, centerZ + 480],
    [centerX + 260, centerZ - 420],
    [centerX - 640, centerZ - 520],
    [centerX - 680, centerZ + 380],
    [centerX + 220, centerZ + 220],
  ];
  for (let bIdx = 0; bIdx < baseLocations.length; bIdx++) {
    const [bx, bz] = baseLocations[bIdx];
    if (!isClearOfTrackSamples(bx, bz, samples, 74)) continue;
    const baseY = floorY + computeLunarHeightOffset(bx, bz, centerX, centerZ, samples);
    const base = new THREE.Group();
    base.position.set(bx, baseY - 2, bz);

    const pad = new THREE.Mesh(domeBaseGeo, titaniumMat);
    pad.position.y = 4;
    const ring = new THREE.Mesh(domeRingGeo, baseAmberMat);
    ring.position.y = 8;
    const coreGarden = new THREE.Mesh(domeBioCoreGeo, bioCoreMat);
    coreGarden.position.y = 14;
    const dome = new THREE.Mesh(domeGlassGeo, bioGlassMat);
    dome.position.y = 8;
    const tunnel = new THREE.Mesh(airlockTunnelGeo, titaniumMat);
    tunnel.position.set(-34, 6, 0);

    const coreTower = new THREE.Mesh(radarMastGeo, titaniumMat);
    coreTower.position.set(26, 25, -14);
    const dish = new THREE.Mesh(radarDishGeo, titaniumMat);
    dish.position.set(26, 50, -14);
    dish.rotation.x = Math.PI * 0.45;
    if (ctx.detailTier === 'hero') {
      const scanBeamGeo = trackGeo(new THREE.CylinderGeometry(18, 1.2, 260, 12, 1, true));
      const scanBeamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const scanBeam = new THREE.Mesh(scanBeamGeo, scanBeamMat);
      scanBeam.position.y = 135;
      dish.add(scanBeam);
    }
    ctx.animatedRadarDishes.push({ mesh: dish, phase: bIdx * 1.35 });

    base.add(pad, ring, coreGarden, dome, tunnel, coreTower, dish);
    group.add(base);
  }

  // 4. Pressurized Lunar Habitat Modules (90 instances, ribbed cylinders + support struts + viewports)
  const habCyl = new THREE.CylinderGeometry(4.2, 4.2, 20, 12);
  habCyl.rotateZ(Math.PI / 2);
  const habRib = new THREE.TorusGeometry(4.35, 0.35, 6, 14);
  habRib.rotateY(Math.PI / 2);
  const habLeg = new THREE.BoxGeometry(1.1, 4.5, 1.1);
  const habHullGeo = trackGeo(
    mergeAndDispose([
      prepPart(habCyl, 0, 5.2, 0),
      prepPart(habRib, -6, 5.2, 0),
      prepPart(habRib, 0, 5.2, 0),
      prepPart(habRib, 6, 5.2, 0),
      prepPart(habLeg, -6, 2.25, -3),
      prepPart(habLeg, -6, 2.25, 3),
      prepPart(habLeg, 6, 2.25, -3),
      prepPart(habLeg, 6, 2.25, 3),
    ])
  );
  const habPort = new THREE.BoxGeometry(12, 1.0, 8.7);
  const habGlowGeo = trackGeo(mergeAndDispose([prepPart(habPort, 0, 5.5, 0)]));
  habCyl.dispose();
  habRib.dispose();
  habLeg.dispose();
  habPort.dispose();

  const habMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.68, roughness: 0.35 }));
  const habInst = new THREE.InstancedMesh(habHullGeo, habMat, 90);
  const habGlowInst = new THREE.InstancedMesh(habGlowGeo, baseAmberMat, 90);
  const dummy = new THREE.Object3D();
  let habPlaced = 0;
  let habAttempt = 0;
  while (habPlaced < 90 && habAttempt < 1200) {
    habAttempt++;
    const angle = ((habAttempt * 97.4) % 360) * (Math.PI / 180);
    const dist = 150 + ((habAttempt * 113) % 1200);
    const hx = centerX + Math.cos(angle) * dist;
    const hz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(hx, hz, samples, 52)) continue;
    const hy = floorY + computeLunarHeightOffset(hx, hz, centerX, centerZ, samples);
    dummy.position.set(hx, hy - 0.5, hz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(0.85 + (habAttempt % 4) * 0.14);
    dummy.updateMatrix();
    habInst.setMatrixAt(habPlaced, dummy.matrix);
    habGlowInst.setMatrixAt(habPlaced, dummy.matrix);
    habPlaced++;
  }
  habInst.count = habPlaced;
  habGlowInst.count = habPlaced;
  habInst.instanceMatrix.needsUpdate = true;
  habGlowInst.instanceMatrix.needsUpdate = true;
  habInst.computeBoundingSphere();
  habGlowInst.computeBoundingSphere();
  group.add(habInst, habGlowInst);

  // 5. Articulated Solar Array Pedestals (110 instances)
  const mastSolar = new THREE.CylinderGeometry(0.65, 0.9, 9, 8);
  const wingSolar = new THREE.BoxGeometry(16, 0.6, 8.5);
  const solarGeo = trackGeo(
    mergeAndDispose([
      prepPart(mastSolar, 0, 4.5, 0),
      prepPart(wingSolar, 0, 9.2, 0, 0.38, 0, 0),
    ])
  );
  mastSolar.dispose();
  wingSolar.dispose();

  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.15,
    })
  );
  const solarInst = new THREE.InstancedMesh(solarGeo, solarMat, 110);
  let placed = 0;
  let attempt = 0;
  while (placed < 110 && attempt < 1100) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 140 + ((attempt * 89) % 1300);
    const sx = centerX + Math.cos(angle) * dist;
    const sz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(sx, sz, samples, 48)) continue;
    const sy = floorY + computeLunarHeightOffset(sx, sz, centerX, centerZ, samples);

    dummy.position.set(sx, sy - 0.5, sz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    solarInst.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  solarInst.count = placed;
  solarInst.instanceMatrix.needsUpdate = true;
  solarInst.computeBoundingSphere();
  group.add(solarInst);

  // 6. Perturbed High-Detail Lunar Basalt Crater Outcrops (detail=2 => 320 tris each, 130 instances)
  const rockGeo = trackGeo(new THREE.IcosahedronGeometry(1, 2));
  const rPos = rockGeo.getAttribute('position');
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 1 + 0.18 * Math.sin(vx * 4.7 + vy * 3.1) * Math.cos(vz * 5.3);
    rPos.setXYZ(i, vx * n, vy * n, vz * n);
  }
  rPos.needsUpdate = true;
  rockGeo.computeVertexNormals();

  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b3242,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    })
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 130);
  let rocksPlaced = 0;
  let rockAttempt = 0;
  while (rocksPlaced < 130 && rockAttempt < 1400) {
    rockAttempt++;
    const angle = ((rockAttempt * 222.49) % 360) * (Math.PI / 180);
    const dist = 165 + ((rockAttempt * 113) % 1420);
    const rx = centerX + Math.cos(angle) * dist;
    const rz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(rx, rz, samples, 52)) continue;
    const ry = floorY + computeLunarHeightOffset(rx, rz, centerX, centerZ, samples);

    const rad = 11 + ((rockAttempt * 17) % 24);
    const ryScale = rad * (0.45 + ((rockAttempt * 7) % 5) * 0.09);
    dummy.position.set(rx, ry + ryScale * 0.3, rz);
    dummy.rotation.set(((rockAttempt * 19) % 10) * 0.08, angle, ((rockAttempt * 11) % 10) * 0.08);
    dummy.scale.set(rad * 1.25, ryScale, rad * 0.95);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rocksPlaced, dummy.matrix);
    rocksPlaced++;
  }
  rockInst.count = rocksPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
}

// ============================================================================
// SKY CITY: CLOUD SEA & FLOATING ARK CITADEL CLUSTERS
// ============================================================================

function buildFloatingArkArchetype(): BuildingArchetype {
  const hullCone = new THREE.ConeGeometry(0.68, 0.34, 8);
  hullCone.rotateX(Math.PI);
  const deckCyl = new THREE.CylinderGeometry(0.68, 0.68, 0.06, 8);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const halo = new THREE.TorusGeometry(0.58, 0.025, 8, 20);
  halo.rotateX(Math.PI / 2);
  const uvMain = { u: 1.4, v: 0.95 };

  const facadeParts = [
    prepPart(box, 0, 0.5, 0, 0, 0, 0, 0.44, 0.72, 0.44, uvMain),
    prepPart(box, -0.32, 0.38, 0.14, 0, 0, 0, 0.26, 0.48, 0.26, uvMain),
    prepPart(box, 0.32, 0.42, -0.14, 0, 0, 0, 0.28, 0.56, 0.28, uvMain),
  ];
  const metalParts = [
    prepPart(hullCone, 0, -0.02, 0, 0, Math.PI / 8, 0),
    prepPart(deckCyl, 0, 0.14, 0, 0, Math.PI / 8, 0),
    prepPart(box, 0, 0.88, 0, 0, 0, 0, 0.3, 0.04, 0.3),
    prepPart(box, 0, 0.98, 0, 0, 0, 0, 0.04, 0.16, 0.04),
  ];
  const glowParts = [
    prepPart(halo, 0, 0.04, 0),
    prepPart(box, 0, 0.86, 0, 0, 0, 0, 0.46, 0.014, 0.46),
  ];
  hullCone.dispose();
  deckCyl.dispose();
  box.dispose();
  halo.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

function buildButtressSkySpireArchetype(): BuildingArchetype {
  const spireCyl = new THREE.CylinderGeometry(0.24, 0.44, 0.85, 8);
  const upperCone = new THREE.ConeGeometry(0.24, 0.24, 8);
  const buttressBox = new THREE.BoxGeometry(0.08, 0.55, 0.22);
  const halo = new THREE.TorusGeometry(0.42, 0.022, 8, 20);
  halo.rotateX(Math.PI / 2);

  const uvMain = { u: 1.3, v: 1.0 };
  const facadeParts = [prepPart(spireCyl, 0, 0.42, 0, 0, Math.PI / 8, 0, 1, 1, 1, uvMain)];
  const metalParts: THREE.BufferGeometry[] = [prepPart(upperCone, 0, 0.96, 0, 0, Math.PI / 8, 0)];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    metalParts.push(
      prepPart(buttressBox, Math.cos(a) * 0.36, 0.26, Math.sin(a) * 0.36, 0, -a, 0.24)
    );
  }
  const glowParts = [
    prepPart(halo, 0, 0.62, 0),
    prepPart(halo, 0, 0.24, 0, 0, 0, 0, 1.2, 1, 1.2),
  ];
  spireCyl.dispose();
  upperCone.dispose();
  buttressBox.dispose();
  halo.dispose();
  return {
    facadeGeo: mergeAndDispose(facadeParts),
    metalGeo: mergeAndDispose(metalParts),
    glowGeo: mergeAndDispose(glowParts),
  };
}

export function buildSkyCityScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;

  // 1. Undulating High-Poly Cloud-Sea Deck (72x72) + Translucent Stratospheric Mist Layer
  const cloudGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600, 72, 72));
  cloudGeo.rotateX(-Math.PI / 2);
  const cPos = cloudGeo.getAttribute('position');
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i);
    cPos.setY(i, Math.sin(x * 0.004) * Math.cos(z * 0.004) * 6.5 + Math.sin((x + z) * 0.009) * 3.0);
  }
  cPos.needsUpdate = true;
  cloudGeo.computeVertexNormals();

  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.skyCloudsTexture,
      emissiveMap: textures.skyCloudsTexture,
      emissive: new THREE.Color(0x7e22ce),
      emissiveIntensity: 0.45,
      roughness: 0.85,
      metalness: 0.1,
    })
  );
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.position.set(centerX, floorY, centerZ);
  group.add(cloudMesh);

  const mistGeo = trackGeo(new THREE.PlaneGeometry(6000, 6000, 32, 32));
  mistGeo.rotateX(-Math.PI / 2);
  const mistMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.skyCloudsTexture,
      color: 0xa855f7,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.set(centerX, floorY + 14, centerZ);
  group.add(mistMesh);

  // 2. Floating Sky Citadel Towers & Multi-Building Ark Islands (~190 structures)
  const { facadeMat, metalMat, glowMat } = makeBuildingMaterials(textures, 0xc084fc);
  trackMat(facadeMat);
  trackMat(metalMat);
  trackMat(glowMat);

  const arkArch = buildFloatingArkArchetype();
  const spireArch = buildButtressSkySpireArchetype();

  type BldgPlacement = {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    shade: number;
    glowHex: number;
  };
  const arkList: BldgPlacement[] = [];
  const spireList: BldgPlacement[] = [];

  let placed = 0;
  let attempt = 0;
  while (placed < 190 && attempt < 2200) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 150 + ((attempt * 101) % 1360);
    const fx = centerX + Math.cos(angle) * dist;
    const fz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(fx, fz, samples, 62)) continue;

    const isArk = attempt % 2 === 0;
    const rad = isArk ? 34 + ((attempt * 19) % 32) : 28 + ((attempt * 17) % 24);
    const h = isArk ? 95 + ((attempt * 67) % 165) : 105 + ((attempt * 73) % 190);
    const baseAlt = -24 + ((attempt * 29) % 44);
    const shade = 0.78 + (attempt % 4) * 0.08;
    const glowHex = attempt % 3 === 0 ? 0x22d3ee : 0xc084fc;

    const entry = {
      x: fx,
      y: baseAlt,
      z: fz,
      w: rad,
      h,
      d: rad,
      rotY: ((attempt * 23) % 6) * (Math.PI / 3),
      shade,
      glowHex,
    };
    if (isArk) arkList.push(entry);
    else spireList.push(entry);
    placed++;
  }
  populateBuildingInstances(ctx, arkArch, arkList, { facadeMat, metalMat, glowMat });
  populateBuildingInstances(ctx, spireArch, spireList, { facadeMat, metalMat, glowMat });

  // 3. Hero Composite Floating Citadel Platforms with Satellite Docks & Anti-Grav Halo Rings
  const hullGeo = trackGeo(new THREE.ConeGeometry(30, 38, 12));
  hullGeo.rotateX(Math.PI);
  const deckTopGeo = trackGeo(new THREE.CylinderGeometry(30, 30, 6.5, 12));
  const thrusterHaloGeo = trackGeo(new THREE.TorusGeometry(24, 2.0, 12, 36));
  thrusterHaloGeo.rotateX(Math.PI / 2);
  const crystalSpireGeo = trackGeo(new THREE.ConeGeometry(11, 74, 8));
  const satPadGeo = trackGeo(new THREE.CylinderGeometry(7.5, 5.5, 3.5, 8));

  const citadelMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x312e81, metalness: 0.78, roughness: 0.25 })
  );
  const haloCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  const spireVioletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0xa855f7,
      emissiveIntensity: 1.5,
      metalness: 0.5,
      roughness: 0.25,
    })
  );

  const citadelCoords = [
    [centerX + 260, centerZ - 320, 28],
    [centerX - 280, centerZ - 160, 36],
    [centerX + 120, centerZ + 180, 24],
    [centerX - 180, centerZ + 380, 34],
    [centerX + 420, centerZ + 60, 40],
    [centerX - 480, centerZ - 480, 30],
  ];
  for (let cIdx = 0; cIdx < citadelCoords.length; cIdx++) {
    const [cx, cz, cy] = citadelCoords[cIdx];
    if (!isClearOfTrackSamples(cx, cz, samples, 74)) continue;
    const island = new THREE.Group();
    island.position.set(cx, cy, cz);

    const underHull = new THREE.Mesh(hullGeo, citadelMetalMat);
    underHull.position.y = -19;
    const platform = new THREE.Mesh(deckTopGeo, citadelMetalMat);
    platform.position.y = 3;
    const halo = new THREE.Mesh(thrusterHaloGeo, haloCyanMat);
    halo.position.y = -4;
    const spire = new THREE.Mesh(crystalSpireGeo, spireVioletMat);
    spire.position.y = 43;
    island.add(underHull, platform, halo, spire);

    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2 + Math.PI / 4;
      const sat = new THREE.Mesh(satPadGeo, citadelMetalMat);
      sat.position.set(Math.cos(a) * 34, 4, Math.sin(a) * 34);
      island.add(sat);
    }

    if (ctx.detailTier === 'hero') {
      const tetherGeo = trackGeo(new THREE.CylinderGeometry(1.5, 6.0, 220, 10, 1, true));
      const tetherMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const tether = new THREE.Mesh(tetherGeo, tetherMat);
      tether.position.y = -115;
      island.add(tether);
    }

    ctx.animatedSkyIslands.push({
      group: island,
      baseY: cy,
      halo,
      phase: cIdx * 1.15,
    });
    group.add(island);
  }

  // 4. Hero & Ultra Tier: Stratospheric Aurora Borealis Curtain Ribbons in Sky City
  if (ctx.detailTier !== 'standard') {
    const auroraTime = { value: 0 };
    ctx.onShaderTimeUniform?.(auroraTime);
    const auroraMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: auroraTime,
          uColorA: { value: new THREE.Color(0x22d3ee) },
          uColorB: { value: new THREE.Color(0xc084fc) },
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
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          varying vec2 vUv;
          void main() {
            float wave1 = sin(vUv.x * 16.0 + uTime * 0.45) * 0.5 + 0.5;
            float wave2 = sin(vUv.x * 31.0 - uTime * 0.72) * 0.5 + 0.5;
            float curtain = pow(wave1 * 0.65 + wave2 * 0.35, 1.8);
            float vertFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
            float edgeFade = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            vec3 col = mix(uColorA, uColorB, 0.45 + 0.45 * sin(vUv.x * 9.0 + uTime * 0.3));
            float alpha = curtain * vertFade * edgeFade * ${ctx.detailTier === 'hero' ? '0.42' : '0.26'};
            gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 0.55));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide,
      })
    );

    const ribbonConfigs = [
      { radius: 1750, height: 340, y: 420, rotY: 0.4, arc: Math.PI * 1.15 },
      { radius: 1920, height: 280, y: 520, rotY: 2.8, arc: Math.PI * 0.95 },
    ];
    for (const rc of ribbonConfigs) {
      const arcGeo = trackGeo(new THREE.CylinderGeometry(rc.radius, rc.radius, rc.height, 36, 1, true, 0, rc.arc));
      const mesh = new THREE.Mesh(arcGeo, auroraMat);
      mesh.position.set(centerX, rc.y, centerZ);
      mesh.rotation.y = rc.rotY;
      group.add(mesh);
    }
  }
}

// ============================================================================
// LIGHTWEIGHT (STANDARD) SCENERY BUILDERS FOR PERFORMANCE MODE
// ============================================================================

export function buildLightweightOceanicScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;
  const dummy = new THREE.Object3D();

  const oceanGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.oceanSurfaceTexture,
      roughness: 0.22,
      metalness: 0.55,
    })
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(centerX, floorY, centerZ);
  group.add(oceanMesh);

  const towerCount = 90;
  const towerGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const towerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0a2538,
      emissiveMap: textures.buildingEmissive,
      emissive: new THREE.Color(0x5eead4),
      emissiveIntensity: 0.9,
      metalness: 0.55,
      roughness: 0.45,
    })
  );
  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const tint = new THREE.Color();
  let placed = 0;
  let attempt = 0;
  while (placed < towerCount && attempt < 1100) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 160 + ((attempt * 97) % 1350);
    const tx = centerX + Math.cos(angle) * dist;
    const tz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(tx, tz, samples, 54)) continue;

    const w = 22 + ((attempt * 23) % 36);
    const d = 22 + ((attempt * 31) % 36);
    const h = 55 + ((attempt * 79) % 175);
    dummy.position.set(tx, floorY + h / 2, tz);
    dummy.rotation.set(0, ((attempt * 13) % 4) * (Math.PI / 2), 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    towerInst.setMatrixAt(placed, dummy.matrix);

    const shade = 0.72 + (attempt % 5) * 0.07;
    tint.setRGB(shade * 0.7, shade * 1.0, shade * 1.05);
    towerInst.setColorAt(placed, tint);
    placed++;
  }
  towerInst.count = placed;
  towerInst.instanceMatrix.needsUpdate = true;
  if (towerInst.instanceColor) towerInst.instanceColor.needsUpdate = true;
  towerInst.computeBoundingSphere();
  group.add(towerInst);

  const plantBaseGeo = trackGeo(new THREE.CylinderGeometry(28, 34, 16, 12));
  const plantDomeGeo = trackGeo(new THREE.SphereGeometry(18, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const plantCoreRingGeo = trackGeo(new THREE.TorusGeometry(22, 1.8, 8, 20));
  plantCoreRingGeo.rotateX(Math.PI / 2);
  const plantSpireGeo = trackGeo(new THREE.CylinderGeometry(2.2, 4.5, 58, 8));

  const plantShellMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x163246, metalness: 0.75, roughness: 0.3 })
  );
  const plantReactorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    })
  );
  const plantAquaGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.7,
      roughness: 0.25,
    })
  );

  const plantSpots = [
    [centerX + 180, centerZ - 260],
    [centerX - 240, centerZ + 180],
    [centerX + 460, centerZ + 280],
    [centerX - 420, centerZ - 420],
    [centerX + 680, centerZ - 180],
    [centerX + 60, centerZ + 520],
  ];
  for (const [px, pz] of plantSpots) {
    if (!isClearOfTrackSamples(px, pz, samples, 68)) continue;
    const plant = new THREE.Group();
    plant.position.set(px, floorY, pz);

    const base = new THREE.Mesh(plantBaseGeo, plantShellMat);
    base.position.y = 8;
    const dome = new THREE.Mesh(plantDomeGeo, plantAquaGlowMat);
    dome.position.y = 16;
    const ring = new THREE.Mesh(plantCoreRingGeo, plantReactorMat);
    ring.position.y = 22;
    ctx.animatedReactorRings.push(ring);
    const spire = new THREE.Mesh(plantSpireGeo, plantShellMat);
    spire.position.y = 44;
    const beacon = new THREE.Mesh(plantCoreRingGeo, plantReactorMat);
    beacon.scale.setScalar(0.28);
    beacon.position.y = 70;
    ctx.animatedReactorRings.push(beacon);

    plant.add(base, dome, ring, spire, beacon);
    group.add(plant);
  }
}

export function buildLightweightLunarScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;
  const dummy = new THREE.Object3D();

  const lunarGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600));
  lunarGeo.rotateX(-Math.PI / 2);
  const lunarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.lunarSurfaceTexture,
      roughness: 0.92,
      metalness: 0.06,
    })
  );
  const lunarMesh = new THREE.Mesh(lunarGeo, lunarMat);
  lunarMesh.position.set(centerX, floorY, centerZ);
  group.add(lunarMesh);

  const starCount = 650;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.508) % 360) * (Math.PI / 180);
    const phi = (((i * 73) % 75) + 8) * (Math.PI / 180);
    const rad = 1850;
    starPos[i * 3] = centerX + rad * Math.cos(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.sin(phi);
    starPos[i * 3 + 2] = centerZ + rad * Math.cos(phi) * Math.sin(theta);
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({ color: 0xe2e8f0, size: 4.5, sizeAttenuation: true })
  );
  group.add(new THREE.Points(starGeo, starMat));

  const earthGroup = new THREE.Group();
  earthGroup.position.set(centerX + 520, 420, centerZ - 1450);
  const earthSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(125, 22, 18)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.55,
      })
    )
  );
  const earthHalo = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(134, 18, 14)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide,
      })
    )
  );
  earthGroup.add(earthSphere, earthHalo);
  group.add(earthGroup);

  const domeBaseGeo = trackGeo(new THREE.CylinderGeometry(32, 36, 8, 16));
  const domeGlassGeo = trackGeo(new THREE.IcosahedronGeometry(26, 1));
  const domeRingGeo = trackGeo(new THREE.TorusGeometry(30, 1.2, 8, 22));
  domeRingGeo.rotateX(Math.PI / 2);
  const radarMastGeo = trackGeo(new THREE.CylinderGeometry(2.2, 3.6, 48, 8));
  const radarDishGeo = trackGeo(new THREE.SphereGeometry(14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.38));

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.35 })
  );
  const bioGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.25,
      wireframe: true,
    })
  );
  const baseAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.9,
      roughness: 0.3,
    })
  );

  const baseLocations = [
    [centerX - 180, centerZ - 260],
    [centerX - 420, centerZ + 120],
    [centerX - 240, centerZ + 480],
    [centerX + 260, centerZ - 420],
    [centerX - 640, centerZ - 520],
    [centerX - 680, centerZ + 380],
    [centerX + 220, centerZ + 220],
  ];
  for (let bIdx = 0; bIdx < baseLocations.length; bIdx++) {
    const [bx, bz] = baseLocations[bIdx];
    if (!isClearOfTrackSamples(bx, bz, samples, 72)) continue;
    const base = new THREE.Group();
    base.position.set(bx, floorY, bz);

    const pad = new THREE.Mesh(domeBaseGeo, titaniumMat);
    pad.position.y = 4;
    const ring = new THREE.Mesh(domeRingGeo, baseAmberMat);
    ring.position.y = 8;
    const dome = new THREE.Mesh(domeGlassGeo, bioGlassMat);
    dome.position.y = 8;
    const coreTower = new THREE.Mesh(radarMastGeo, titaniumMat);
    coreTower.position.set(22, 24, -12);
    const dish = new THREE.Mesh(radarDishGeo, titaniumMat);
    dish.position.set(22, 48, -12);
    dish.rotation.x = Math.PI * 0.68;
    ctx.animatedRadarDishes.push({ mesh: dish, phase: bIdx * 1.35 });

    base.add(pad, ring, dome, coreTower, dish);
    group.add(base);
  }

  const solarCount = 80;
  const solarGeo = trackGeo(new THREE.BoxGeometry(16, 0.8, 9));
  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.15,
    })
  );
  const solarInst = new THREE.InstancedMesh(solarGeo, solarMat, solarCount);
  let placed = 0;
  let attempt = 0;
  while (placed < solarCount && attempt < 950) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 140 + ((attempt * 89) % 1300);
    const sx = centerX + Math.cos(angle) * dist;
    const sz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(sx, sz, samples, 48)) continue;

    dummy.position.set(sx, floorY + 6, sz);
    dummy.rotation.set(0.38, angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    solarInst.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  solarInst.count = placed;
  solarInst.instanceMatrix.needsUpdate = true;
  solarInst.computeBoundingSphere();
  group.add(solarInst);

  const rockCount = 48;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b3242,
      roughness: 0.94,
      metalness: 0.08,
      flatShading: true,
    })
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rocksPlaced = 0;
  let rockAttempt = 0;
  while (rocksPlaced < rockCount && rockAttempt < 800) {
    rockAttempt++;
    const angle = ((rockAttempt * 222.49) % 360) * (Math.PI / 180);
    const dist = 165 + ((rockAttempt * 113) % 1380);
    const rx = centerX + Math.cos(angle) * dist;
    const rz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(rx, rz, samples, 52)) continue;

    const rad = 11 + ((rockAttempt * 17) % 24);
    const ryScale = rad * (0.42 + ((rockAttempt * 7) % 5) * 0.08);
    dummy.position.set(rx, floorY + ryScale * 0.35, rz);
    dummy.rotation.set(((rockAttempt * 19) % 10) * 0.08, angle, ((rockAttempt * 11) % 10) * 0.08);
    dummy.scale.set(rad * 1.25, ryScale, rad * 0.95);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rocksPlaced, dummy.matrix);
    rocksPlaced++;
  }
  rockInst.count = rocksPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
}

export function buildLightweightSkyCityScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;
  const dummy = new THREE.Object3D();

  const cloudGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600));
  cloudGeo.rotateX(-Math.PI / 2);
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.skyCloudsTexture,
      emissiveMap: textures.skyCloudsTexture,
      emissive: new THREE.Color(0x7e22ce),
      emissiveIntensity: 0.45,
      roughness: 0.85,
      metalness: 0.1,
    })
  );
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.position.set(centerX, floorY, centerZ);
  group.add(cloudMesh);

  const islandCount = 80;
  const spireGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.72, 1, 8));
  const spireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      emissiveMap: textures.buildingEmissive,
      emissive: new THREE.Color(0xc084fc),
      emissiveIntensity: 0.95,
      metalness: 0.65,
      roughness: 0.35,
    })
  );
  const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, islandCount);
  const tint = new THREE.Color();
  let placed = 0;
  let attempt = 0;
  while (placed < islandCount && attempt < 1050) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 150 + ((attempt * 101) % 1300);
    const fx = centerX + Math.cos(angle) * dist;
    const fz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(fx, fz, samples, 54)) continue;

    const rad = 18 + ((attempt * 19) % 24);
    const h = 75 + ((attempt * 67) % 190);
    const baseAlt = -18 + ((attempt * 29) % 42);
    dummy.position.set(fx, baseAlt + h / 2, fz);
    dummy.rotation.set(0, ((attempt * 23) % 6) * (Math.PI / 3), 0);
    dummy.scale.set(rad, h, rad);
    dummy.updateMatrix();
    spireInst.setMatrixAt(placed, dummy.matrix);

    const shade = 0.78 + (attempt % 4) * 0.08;
    tint.setRGB(shade * 0.95, shade * 0.85, shade * 1.15);
    spireInst.setColorAt(placed, tint);
    placed++;
  }
  spireInst.count = placed;
  spireInst.instanceMatrix.needsUpdate = true;
  if (spireInst.instanceColor) spireInst.instanceColor.needsUpdate = true;
  spireInst.computeBoundingSphere();
  group.add(spireInst);

  const hullGeo = trackGeo(new THREE.ConeGeometry(28, 36, 8));
  hullGeo.rotateX(Math.PI);
  const deckTopGeo = trackGeo(new THREE.CylinderGeometry(28, 28, 6, 8));
  const thrusterHaloGeo = trackGeo(new THREE.TorusGeometry(22, 1.8, 8, 22));
  thrusterHaloGeo.rotateX(Math.PI / 2);
  const crystalSpireGeo = trackGeo(new THREE.ConeGeometry(10, 68, 6));

  const citadelMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x312e81, metalness: 0.75, roughness: 0.25 })
  );
  const haloCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  const spireVioletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0xa855f7,
      emissiveIntensity: 1.5,
      metalness: 0.5,
      roughness: 0.25,
    })
  );

  const citadelCoords = [
    [centerX + 260, centerZ - 320, 28],
    [centerX - 280, centerZ - 160, 36],
    [centerX + 120, centerZ + 180, 24],
    [centerX - 180, centerZ + 380, 34],
    [centerX + 420, centerZ + 60, 40],
    [centerX - 480, centerZ - 480, 30],
  ];
  for (let cIdx = 0; cIdx < citadelCoords.length; cIdx++) {
    const [cx, cz, cy] = citadelCoords[cIdx];
    if (!isClearOfTrackSamples(cx, cz, samples, 72)) continue;
    const island = new THREE.Group();
    island.position.set(cx, cy, cz);

    const underHull = new THREE.Mesh(hullGeo, citadelMetalMat);
    underHull.position.y = -18;
    const platform = new THREE.Mesh(deckTopGeo, citadelMetalMat);
    platform.position.y = 3;
    const halo = new THREE.Mesh(thrusterHaloGeo, haloCyanMat);
    halo.position.y = -4;
    const spire = new THREE.Mesh(crystalSpireGeo, spireVioletMat);
    spire.position.y = 40;
    island.add(underHull, platform, halo, spire);

    ctx.animatedSkyIslands.push({
      group: island,
      baseY: cy,
      halo,
      phase: cIdx * 1.15,
    });
    group.add(island);
  }
}

export function buildLightweightOrbitalScenery(ctx: SceneryBuildContext): void {
  const { group, samples, centerX, centerZ, floorY, textures, trackGeo, trackMat } = ctx;
  const dummy = new THREE.Object3D();

  const basinGeo = trackGeo(new THREE.PlaneGeometry(7600, 7600));
  basinGeo.rotateX(-Math.PI / 2);
  const basinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.groundGridTexture,
      roughness: 0.78,
      metalness: 0.3,
    })
  );
  const basinMesh = new THREE.Mesh(basinGeo, basinMat);
  basinMesh.position.set(centerX, floorY, centerZ);
  group.add(basinMesh);

  const starCount = 600;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.508) % 360) * (Math.PI / 180);
    const phi = (((i * 73) % 72) + 12) * (Math.PI / 180);
    const rad = 1950;
    starPos[i * 3] = centerX + rad * Math.cos(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.sin(phi);
    starPos[i * 3 + 2] = centerZ + rad * Math.cos(phi) * Math.sin(theta);
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({ color: 0xbae6fd, size: 4.2, sizeAttenuation: true })
  );
  group.add(new THREE.Points(starGeo, starMat));

  const ringSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
  );
  const ringCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    })
  );
  const ringGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.22,
    })
  );

  const megaRingGroup = new THREE.Group();
  megaRingGroup.position.set(centerX, -180, centerZ - 120);
  megaRingGroup.rotation.set(Math.PI * 0.36, 0.24, -0.18);
  const outerSteelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1280, 14, 10, 64)),
    ringSteelMat
  );
  const innerGlowRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1260, 5.5, 8, 64)),
    ringCyanMat
  );
  const secondaryHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(960, 4.5, 8, 56)),
    ringGoldMat
  );
  secondaryHalo.rotation.set(0.32, -0.45, 0.2);
  megaRingGroup.add(outerSteelRing, innerGlowRing, secondaryHalo);
  group.add(megaRingGroup);
  ctx.onOrbitalRings?.(innerGlowRing, secondaryHalo);

  const towerCount = 120;
  const towerGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const towerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0a1120,
      emissiveMap: textures.buildingEmissive,
      emissive: new THREE.Color(0x94a3b8),
      emissiveIntensity: 0.92,
      metalness: 0.6,
      roughness: 0.45,
    })
  );
  const crownGeo = trackGeo(new THREE.BoxGeometry(1.04, 2.8, 1.04));
  const crownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );
  const towerInstanced = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const crownInstanced = new THREE.InstancedMesh(crownGeo, crownMat, towerCount);
  const tintColor = new THREE.Color();
  const crownColor = new THREE.Color();
  let placed = 0;
  let attempt = 0;
  while (placed < towerCount && attempt < 1200) {
    attempt++;
    const angle = ((attempt * 137.508) % 360) * (Math.PI / 180);
    const dist = 120 + ((attempt * 97) % 1380);
    const tx = centerX + Math.cos(angle) * dist;
    const tz = centerZ + Math.sin(angle) * dist;
    if (!isClearOfTrackSamples(tx, tz, samples, 48)) continue;

    const w = 24 + ((attempt * 23) % 42);
    const d = 24 + ((attempt * 31) % 42);
    const h = 80 + ((attempt * 83) % 230);
    const rotY = ((attempt * 13) % 4) * (Math.PI / 2);

    dummy.position.set(tx, floorY + h / 2, tz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    towerInstanced.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx, floorY + h + 1.4, tz);
    dummy.scale.set(w, 1, d);
    dummy.updateMatrix();
    crownInstanced.setMatrixAt(placed, dummy.matrix);

    const shade = 0.72 + (attempt % 5) * 0.08;
    tintColor.setRGB(shade * 0.85, shade * 0.98, shade * 1.15);
    towerInstanced.setColorAt(placed, tintColor);

    if (attempt % 4 === 0) {
      crownColor.setHex(0xfbbf24);
    } else if (attempt % 3 === 0) {
      crownColor.setHex(0xa855f7);
    } else {
      crownColor.setHex(0x22d3ee);
    }
    crownInstanced.setColorAt(placed, crownColor);
    placed++;
  }
  towerInstanced.count = placed;
  towerInstanced.instanceMatrix.needsUpdate = true;
  if (towerInstanced.instanceColor) towerInstanced.instanceColor.needsUpdate = true;
  towerInstanced.computeBoundingSphere();
  group.add(towerInstanced);

  crownInstanced.count = placed;
  crownInstanced.instanceMatrix.needsUpdate = true;
  if (crownInstanced.instanceColor) crownInstanced.instanceColor.needsUpdate = true;
  crownInstanced.computeBoundingSphere();
  group.add(crownInstanced);

  const nexusBaseGeo = trackGeo(new THREE.CylinderGeometry(30, 38, 22, 8));
  const nexusShaftGeo = trackGeo(new THREE.CylinderGeometry(11, 20, 150, 8));
  const nexusNeedleGeo = trackGeo(new THREE.CylinderGeometry(1.4, 4.5, 95, 8));
  const nexusRingGeo = trackGeo(new THREE.TorusGeometry(26, 2.0, 8, 24));
  nexusRingGeo.rotateX(Math.PI / 2);

  const nexusMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.78, roughness: 0.25 })
  );
  const domainColors = [0x06b6d4, 0x14b8a6, 0xf97316, 0xa855f7];
  const domainMats = domainColors.map((col) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 2.1,
        roughness: 0.2,
      })
    )
  );

  const nexusSpots: [number, number, number][] = [
    [centerX + 40, centerZ - 140, 0],
    [centerX - 380, centerZ - 420, 1],
    [centerX + 340, centerZ + 220, 2],
    [centerX - 360, centerZ + 380, 3],
    [centerX + 420, centerZ - 320, 0],
    [centerX - 140, centerZ + 620, 1],
  ];
  for (const [nx, nz, colorIdx] of nexusSpots) {
    if (!isClearOfTrackSamples(nx, nz, samples, 76)) continue;
    const nexus = new THREE.Group();
    nexus.position.set(nx, floorY, nz);

    const base = new THREE.Mesh(nexusBaseGeo, nexusMetalMat);
    base.position.y = 11;
    const shaft = new THREE.Mesh(nexusShaftGeo, nexusMetalMat);
    shaft.position.y = 95;
    const accentMat = domainMats[colorIdx % domainMats.length];
    const lowerRing = new THREE.Mesh(nexusRingGeo, accentMat);
    lowerRing.position.y = 65;
    const upperRing = new THREE.Mesh(nexusRingGeo, ringGoldMat);
    upperRing.scale.setScalar(0.75);
    upperRing.position.y = 138;
    const needle = new THREE.Mesh(nexusNeedleGeo, accentMat);
    needle.position.y = 212;
    nexus.add(base, shaft, lowerRing, upperRing, needle);

    group.add(nexus);
  }
}
