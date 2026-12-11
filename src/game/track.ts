import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  buildCourseRoadDetails,
  buildLightweightLunarScenery,
  buildLightweightOceanicScenery,
  buildLightweightOrbitalScenery,
  buildLightweightSkyCityScenery,
  buildLunarFrontierScenery,
  buildOceanicCityScenery,
  buildOrbitalCityScenery,
  buildSculptedPylonGeometry,
  buildSculptedStanchionGeometry,
  buildSkyCityScenery,
  buildSkycityPodGeometry,
  buildTrackStreetlightGeometries,
  SceneryBuildContext,
  TurbineBladeTransform,
  ViaductTrafficSpec,
} from './scenery';
import { ProceduralTextures } from './textures';
import { CourseDetailLevel, CourseId, PlayerModelDetail, resolveSubCourse } from './types';

export interface TrackSample {
  s: number; // 0..1 normalized progress
  arcLength: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bankAngle: number;
}

export interface BoostPad {
  s: number;
  lateral: number; // -1..1 normalized across track half-width
  width: number;
  length: number;
  mesh?: THREE.Mesh;
}

export interface FloatPad {
  s: number;
  lateral: number;
  width: number;
  length: number;
  mesh?: THREE.Mesh;
}

export interface TrackData {
  courseId: CourseId;
  courseKey: string;
  group: THREE.Group;
  samples: TrackSample[];
  totalLength: number;
  halfWidth: number;
  boostPads: BoostPad[];
  floatPads: FloatPad[];
  minimapPoints: { x: number; y: number }[];
  worldToMinimap: (x: number, z: number) => { x: number; y: number };
  sampleAtS: (s: number, out: TrackSample) => void;
  findClosestS: (pos: THREE.Vector3, hintS: number, outSample: TrackSample) => { s: number; lateral: number };
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const _tmpVec = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

function getCourseControlPoints(courseId: CourseId, variantIndex = 0): THREE.Vector3[] {
  const baseY = courseId === 'skycity' ? 22 : courseId === 'lunar' ? 14 : 12;

  if (variantIndex === 1) {
    // Sub-course Variant 1: East-Bay Sweeping S-Loop
    return [
      new THREE.Vector3(0, baseY, 0),
      new THREE.Vector3(0, baseY, -450),
      new THREE.Vector3(220, baseY + 10, -840),
      new THREE.Vector3(680, baseY + 18, -860),
      new THREE.Vector3(960, baseY + 12, -460),
      new THREE.Vector3(640, baseY + 4, -120),
      new THREE.Vector3(920, baseY + 14, 280),
      new THREE.Vector3(740, baseY + 20, 740),
      new THREE.Vector3(280, baseY + 12, 820),
      new THREE.Vector3(-80, baseY + 4, 500),
      new THREE.Vector3(-20, baseY, 240),
    ];
  }

  if (variantIndex === 2) {
    // Sub-course Variant 2: West-Ridge High-Crest Circuit
    return [
      new THREE.Vector3(0, baseY, 0),
      new THREE.Vector3(0, baseY, -460),
      new THREE.Vector3(-260, baseY + 12, -840),
      new THREE.Vector3(-740, baseY + 22, -780),
      new THREE.Vector3(-960, baseY + 14, -360),
      new THREE.Vector3(-680, baseY + 4, 40),
      new THREE.Vector3(-880, baseY + 14, 440),
      new THREE.Vector3(-560, baseY + 22, 840),
      new THREE.Vector3(-120, baseY + 12, 820),
      new THREE.Vector3(120, baseY + 4, 480),
      new THREE.Vector3(40, baseY, 240),
    ];
  }

  if (variantIndex === 3) {
    // Sub-course Variant 3: Twin-Apex Deep Canyon Loop
    return [
      new THREE.Vector3(0, baseY, 0),
      new THREE.Vector3(0, baseY, -480),
      new THREE.Vector3(180, baseY + 14, -900),
      new THREE.Vector3(-180, baseY + 22, -1120),
      new THREE.Vector3(-640, baseY + 14, -920),
      new THREE.Vector3(-760, baseY + 4, -440),
      new THREE.Vector3(-420, baseY + 8, -80),
      new THREE.Vector3(-620, baseY + 18, 380),
      new THREE.Vector3(-340, baseY + 22, 780),
      new THREE.Vector3(140, baseY + 12, 740),
      new THREE.Vector3(80, baseY + 2, 340),
    ];
  }

  if (variantIndex >= 4) {
    // Sub-course Variant 4: Grand Perimeter Outer Ring
    return [
      new THREE.Vector3(0, baseY, 0),
      new THREE.Vector3(0, baseY, -490),
      new THREE.Vector3(-280, baseY + 14, -940),
      new THREE.Vector3(-780, baseY + 20, -980),
      new THREE.Vector3(-1060, baseY + 10, -540),
      new THREE.Vector3(-920, baseY + 4, -40),
      new THREE.Vector3(-540, baseY + 12, 220),
      new THREE.Vector3(-740, baseY + 20, 680),
      new THREE.Vector3(-380, baseY + 16, 940),
      new THREE.Vector3(100, baseY + 8, 760),
      new THREE.Vector3(60, baseY, 360),
    ];
  }

  switch (courseId) {
    case 'oceanic':
      return [
        new THREE.Vector3(0, 12, 0),
        new THREE.Vector3(0, 12, -460),
        new THREE.Vector3(240, 18, -820),
        new THREE.Vector3(680, 26, -780),
        new THREE.Vector3(920, 22, -380),
        new THREE.Vector3(740, 14, 40),
        new THREE.Vector3(880, 20, 460),
        new THREE.Vector3(620, 28, 820),
        new THREE.Vector3(160, 22, 860),
        new THREE.Vector3(-120, 14, 540),
        new THREE.Vector3(-40, 12, 260),
      ];
    case 'lunar':
      return [
        new THREE.Vector3(0, 14, 0),
        new THREE.Vector3(0, 14, -500),
        new THREE.Vector3(-280, 24, -880),
        new THREE.Vector3(-760, 32, -840),
        new THREE.Vector3(-1020, 24, -440),
        new THREE.Vector3(-820, 16, -20),
        new THREE.Vector3(-460, 18, 220),
        new THREE.Vector3(-720, 28, 620),
        new THREE.Vector3(-460, 34, 960),
        new THREE.Vector3(-20, 24, 840),
        new THREE.Vector3(80, 16, 440),
      ];
    case 'skycity':
      return [
        new THREE.Vector3(0, 22, 0),
        new THREE.Vector3(180, 30, -400),
        new THREE.Vector3(520, 42, -680),
        new THREE.Vector3(460, 46, -1040),
        new THREE.Vector3(20, 34, -1080),
        new THREE.Vector3(-380, 22, -780),
        new THREE.Vector3(-560, 26, -340),
        new THREE.Vector3(-520, 38, 120),
        new THREE.Vector3(-280, 42, 520),
        new THREE.Vector3(40, 30, 560),
        new THREE.Vector3(40, 22, 280),
      ];
    case 'orbital':
    default:
      return [
        new THREE.Vector3(0, 14, 0),
        new THREE.Vector3(0, 14, -420),
        new THREE.Vector3(-122, 22, -768),
        new THREE.Vector3(-464, 34, -885),
        new THREE.Vector3(-798, 30, -652),
        new THREE.Vector3(-900, 18, -261),
        new THREE.Vector3(-624, 12, 58),
        new THREE.Vector3(-855, 22, 420),
        new THREE.Vector3(-682, 36, 768),
        new THREE.Vector3(-261, 30, 870),
        new THREE.Vector3(102, 18, 624),
        new THREE.Vector3(52, 14, 319),
      ];
  }
}

const _turbDummy = new THREE.Object3D();
const _trafficMat = new THREE.Matrix4();

export function createTrack(
  courseKey: string,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  courseDetail: CourseDetailLevel = 'detailed',
  detailTier: PlayerModelDetail = 'hero'
): TrackData {
  const isDetailedCourse = courseDetail === 'detailed';
  const isHeroTier = detailTier === 'hero';
  const isUltraPlusTier = detailTier === 'hero' || detailTier === 'ultra';
  const courseSpec = resolveSubCourse(courseKey);
  const courseId = courseSpec.baseCourseId;
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Closed-loop 3D circuit waypoints (~4750-5100m smooth flowing curves)
  const controlPoints = getCourseControlPoints(courseId, courseSpec.variantIndex);
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();
  const SAMPLE_COUNT = 1200;
  const halfWidth = 16.0;

  // Compute circuit center for environment placement
  let sumX = 0;
  let sumZ = 0;
  const rawPositions: THREE.Vector3[] = [];
  const rawTangents: THREE.Vector3[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const pt = curve.getPointAt(u);
    rawPositions.push(pt);
    rawTangents.push(curve.getTangentAt(u).normalize());
    sumX += pt.x;
    sumZ += pt.z;
  }
  const centerX = sumX / SAMPLE_COUNT;
  const centerZ = sumZ / SAMPLE_COUNT;

  const rawBanks = new Float32Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = rawTangents[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = rawTangents[(i + 2) % SAMPLE_COUNT];
    const right = new THREE.Vector3().crossVectors(rawTangents[i], _worldUp).normalize();
    const deltaT = new THREE.Vector3().subVectors(next, prev);
    const curvature = deltaT.dot(right);
    rawBanks[i] = THREE.MathUtils.clamp(-curvature * 3.2, -0.26, 0.26);
  }

  const smoothBanks = new Float32Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    let sum = 0;
    const radius = 8;
    for (let k = -radius; k <= radius; k++) {
      sum += rawBanks[(i + k + SAMPLE_COUNT) % SAMPLE_COUNT];
    }
    smoothBanks[i] = sum / (radius * 2 + 1);
  }

  const samples: TrackSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const tangent = rawTangents[i].clone();
    const flatRight = new THREE.Vector3().crossVectors(tangent, _worldUp).normalize();
    const baseUp = new THREE.Vector3().crossVectors(flatRight, tangent).normalize();
    const bankAngle = smoothBanks[i];

    const bankQuat = new THREE.Quaternion().setFromAxisAngle(tangent, bankAngle);
    const right = flatRight.clone().applyQuaternion(bankQuat).normalize();
    const up = baseUp.clone().applyQuaternion(bankQuat).normalize();

    samples.push({
      s: i / SAMPLE_COUNT,
      arcLength: (i / SAMPLE_COUNT) * totalLength,
      position: rawPositions[i].clone(),
      tangent,
      right,
      up,
      bankAngle,
    });
  }

  // Build Road Deck Ribbon + Underside Hull + Side Energy Barriers
  const segCount = isDetailedCourse ? SAMPLE_COUNT * 2 : SAMPLE_COUNT;
  const roadStride = isDetailedCourse ? 10 : 2;
  const vertCount = (segCount + 1) * roadStride;
  const roadPos = new Float32Array(vertCount * 3);
  const roadNorm = new Float32Array(vertCount * 3);
  const roadUv = new Float32Array(vertCount * 2);
  const roadIndices: number[] = [];

  const deckStride = isDetailedCourse ? 12 : 6;
  const deckVertCount = (segCount + 1) * deckStride;
  const deckPos = new Float32Array(deckVertCount * 3);
  const deckIndices: number[] = [];

  // In detailed mode each side rail has a 5-point 3D chamfered cross-section (10 pts/seg = 4 closed faces/side)
  const railStride = isDetailedCourse ? 10 : 4;
  const railPos = new Float32Array((segCount + 1) * railStride * 3);
  const railIndices: number[] = [];

  const tileLength = 16;
  const uvRepeatTotal = Math.round(totalLength / tileLength);

  // 10-point cambered/beveled transverse road profile (x normalized in [-1..1] * halfWidth, y in meters)
  const detailedRoadProfile: { xFrac: number; y: number }[] = [
    { xFrac: -1.0, y: 0.16 },
    { xFrac: -0.9, y: 0.02 },
    { xFrac: -0.72, y: -0.025 },
    { xFrac: -0.4, y: 0.0 },
    { xFrac: -0.04, y: 0.028 },
    { xFrac: 0.04, y: 0.028 },
    { xFrac: 0.4, y: 0.0 },
    { xFrac: 0.72, y: -0.025 },
    { xFrac: 0.9, y: 0.02 },
    { xFrac: 1.0, y: 0.16 },
  ];
  const detailedRoadLocalNormals: { nx: number; ny: number }[] = detailedRoadProfile.map((_, idx) => {
    const prev = detailedRoadProfile[Math.max(0, idx - 1)];
    const next = detailedRoadProfile[Math.min(detailedRoadProfile.length - 1, idx + 1)];
    const dx = (next.xFrac - prev.xFrac) * halfWidth;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { nx: -dy / len, ny: dx / len };
  });

  const interpPos = new THREE.Vector3();
  const interpRight = new THREE.Vector3();
  const interpUp = new THREE.Vector3();
  const tmpV = new THREE.Vector3();

  for (let i = 0; i <= segCount; i++) {
    if (!isDetailedCourse || i % 2 === 0) {
      const s = samples[Math.floor((i * SAMPLE_COUNT) / segCount) % SAMPLE_COUNT];
      interpPos.copy(s.position);
      interpRight.copy(s.right);
      interpUp.copy(s.up);
    } else {
      const baseIdx = Math.floor(i / 2) % SAMPLE_COUNT;
      const nextIdx = (baseIdx + 1) % SAMPLE_COUNT;
      const uNorm = (i / segCount) % 1;
      interpPos.copy(curve.getPointAt(uNorm));
      interpRight.copy(samples[baseIdx].right).add(samples[nextIdx].right).normalize();
      interpUp.copy(samples[baseIdx].up).add(samples[nextIdx].up).normalize();
    }

    const vCoord = (i / segCount) * uvRepeatTotal;
    const vi = i * roadStride;

    if (isDetailedCourse) {
      for (let k = 0; k < roadStride; k++) {
        const prof = detailedRoadProfile[k];
        const lNorm = detailedRoadLocalNormals[k];
        tmpV
          .copy(interpPos)
          .addScaledVector(interpRight, prof.xFrac * halfWidth)
          .addScaledVector(interpUp, prof.y);
        roadPos[(vi + k) * 3] = tmpV.x;
        roadPos[(vi + k) * 3 + 1] = tmpV.y;
        roadPos[(vi + k) * 3 + 2] = tmpV.z;

        const nx = interpRight.x * lNorm.nx + interpUp.x * lNorm.ny;
        const ny = interpRight.y * lNorm.nx + interpUp.y * lNorm.ny;
        const nz = interpRight.z * lNorm.nx + interpUp.z * lNorm.ny;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        roadNorm[(vi + k) * 3] = nx / nLen;
        roadNorm[(vi + k) * 3 + 1] = ny / nLen;
        roadNorm[(vi + k) * 3 + 2] = nz / nLen;

        roadUv[(vi + k) * 2] = (prof.xFrac + 1) * 0.5;
        roadUv[(vi + k) * 2 + 1] = vCoord;
      }
    } else {
      const leftEdge = interpPos.clone().addScaledVector(interpRight, -halfWidth);
      const rightEdge = interpPos.clone().addScaledVector(interpRight, halfWidth);
      roadPos[vi * 3] = leftEdge.x;
      roadPos[vi * 3 + 1] = leftEdge.y;
      roadPos[vi * 3 + 2] = leftEdge.z;
      roadNorm[vi * 3] = interpUp.x;
      roadNorm[vi * 3 + 1] = interpUp.y;
      roadNorm[vi * 3 + 2] = interpUp.z;
      roadUv[vi * 2] = 0;
      roadUv[vi * 2 + 1] = vCoord;

      roadPos[(vi + 1) * 3] = rightEdge.x;
      roadPos[(vi + 1) * 3 + 1] = rightEdge.y;
      roadPos[(vi + 1) * 3 + 2] = rightEdge.z;
      roadNorm[(vi + 1) * 3] = interpUp.x;
      roadNorm[(vi + 1) * 3 + 1] = interpUp.y;
      roadNorm[(vi + 1) * 3 + 2] = interpUp.z;
      roadUv[(vi + 1) * 2] = 1;
      roadUv[(vi + 1) * 2 + 1] = vCoord;
    }

    const ilEdge = interpPos.clone().addScaledVector(interpRight, -halfWidth).addScaledVector(interpUp, isDetailedCourse ? 0.14 : 0);
    const olTop = interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.6)).addScaledVector(interpUp, 1.08);
    const olBot = interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.36)).addScaledVector(interpUp, -1.65);
    const orBot = interpPos.clone().addScaledVector(interpRight, halfWidth + 0.36).addScaledVector(interpUp, -1.65);
    const orTop = interpPos.clone().addScaledVector(interpRight, halfWidth + 0.6).addScaledVector(interpUp, 1.08);
    const irEdge = interpPos.clone().addScaledVector(interpRight, halfWidth).addScaledVector(interpUp, isDetailedCourse ? 0.14 : 0);

    const di = i * deckStride;
    const pts = isDetailedCourse
      ? [
          ilEdge,
          interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.28)).addScaledVector(interpUp, 1.12),
          olTop,
          interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.84)).addScaledVector(interpUp, -0.28),
          olBot,
          interpPos.clone().addScaledVector(interpRight, -4.4).addScaledVector(interpUp, -2.25),
          interpPos.clone().addScaledVector(interpRight, 4.4).addScaledVector(interpUp, -2.25),
          orBot,
          interpPos.clone().addScaledVector(interpRight, halfWidth + 0.84).addScaledVector(interpUp, -0.28),
          orTop,
          interpPos.clone().addScaledVector(interpRight, halfWidth + 0.28).addScaledVector(interpUp, 1.12),
          irEdge,
        ]
      : [ilEdge, olTop, olBot, orBot, orTop, irEdge];
    for (let k = 0; k < deckStride; k++) {
      deckPos[(di + k) * 3] = pts[k].x;
      deckPos[(di + k) * 3 + 1] = pts[k].y;
      deckPos[(di + k) * 3 + 2] = pts[k].z;
    }

    const ri = i * railStride;
    if (isDetailedCourse) {
      // Left 3D energy conduit rail (inner-bot -> inner-top -> outer-top -> outer-bot -> inner-bot)
      const rPts = [
        interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.06)).addScaledVector(interpUp, 0.78),
        interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.06)).addScaledVector(interpUp, 1.16),
        interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.34)).addScaledVector(interpUp, 1.24),
        interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.36)).addScaledVector(interpUp, 0.82),
        interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.06)).addScaledVector(interpUp, 0.78),
        // Right 3D energy conduit rail
        interpPos.clone().addScaledVector(interpRight, halfWidth + 0.06).addScaledVector(interpUp, 0.78),
        interpPos.clone().addScaledVector(interpRight, halfWidth + 0.36).addScaledVector(interpUp, 0.82),
        interpPos.clone().addScaledVector(interpRight, halfWidth + 0.34).addScaledVector(interpUp, 1.24),
        interpPos.clone().addScaledVector(interpRight, halfWidth + 0.06).addScaledVector(interpUp, 1.16),
        interpPos.clone().addScaledVector(interpRight, halfWidth + 0.06).addScaledVector(interpUp, 0.78),
      ];
      for (let k = 0; k < railStride; k++) {
        railPos[(ri + k) * 3] = rPts[k].x;
        railPos[(ri + k) * 3 + 1] = rPts[k].y;
        railPos[(ri + k) * 3 + 2] = rPts[k].z;
      }
    } else {
      const rlA = interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.12)).addScaledVector(interpUp, 0.85);
      const rlB = interpPos.clone().addScaledVector(interpRight, -(halfWidth + 0.12)).addScaledVector(interpUp, 1.12);
      const rrA = interpPos.clone().addScaledVector(interpRight, halfWidth + 0.12).addScaledVector(interpUp, 0.85);
      const rrB = interpPos.clone().addScaledVector(interpRight, halfWidth + 0.12).addScaledVector(interpUp, 1.12);
      const rPts = [rlA, rlB, rrA, rrB];
      for (let k = 0; k < 4; k++) {
        railPos[(ri + k) * 3] = rPts[k].x;
        railPos[(ri + k) * 3 + 1] = rPts[k].y;
        railPos[(ri + k) * 3 + 2] = rPts[k].z;
      }
    }

    if (i < segCount) {
      for (let q = 0; q < roadStride - 1; q++) {
        // Wind CCW when viewed from +up so FrontSide matches upward normal
        roadIndices.push(vi + q, vi + q + 1, vi + q + roadStride);
        roadIndices.push(vi + q + 1, vi + q + roadStride + 1, vi + q + roadStride);
      }

      for (let q = 0; q < deckStride - 1; q++) {
        deckIndices.push(di + q, di + q + deckStride, di + q + 1);
        deckIndices.push(di + q + 1, di + q + deckStride, di + q + deckStride + 1);
      }

      if (isDetailedCourse) {
        for (let q = 0; q < 4; q++) {
          railIndices.push(ri + q, ri + q + railStride, ri + q + 1);
          railIndices.push(ri + q + 1, ri + q + railStride, ri + q + railStride + 1);
        }
        for (let q = 5; q < 9; q++) {
          railIndices.push(ri + q, ri + q + railStride, ri + q + 1);
          railIndices.push(ri + q + 1, ri + q + railStride, ri + q + railStride + 1);
        }
      } else {
        railIndices.push(ri, ri + 4, ri + 1);
        railIndices.push(ri + 1, ri + 4, ri + 5);
        railIndices.push(ri + 2, ri + 3, ri + 6);
        railIndices.push(ri + 3, ri + 7, ri + 6);
      }
    }
  }

  const roadTint =
    !isDetailedCourse
      ? 0xffffff
      : courseId === 'oceanic'
        ? 0xccfbf1
        : courseId === 'lunar'
          ? 0xfef3c7
          : courseId === 'skycity'
            ? 0xf3e8ff
            : 0xdbeafe;
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: roadTint,
      map: textures.trackAlbedo,
      emissiveMap: textures.trackEmissive,
      emissive: new THREE.Color(isDetailedCourse ? courseSpec.railColor : 0xffffff),
      emissiveIntensity: isDetailedCourse ? 1.45 : 1.35,
      roughnessMap: textures.trackRoughness,
      bumpMap: textures.trackBump,
      bumpScale: isDetailedCourse ? (courseId === 'lunar' ? 0.068 : 0.052) : 0.042,
      roughness: isDetailedCourse
        ? courseId === 'skycity'
          ? 0.42
          : courseId === 'oceanic'
            ? 0.48
            : courseId === 'lunar'
              ? 0.78
              : 0.58
        : 0.72,
      metalness: isDetailedCourse
        ? courseId === 'skycity'
          ? 0.52
          : courseId === 'lunar'
            ? 0.25
            : 0.42
        : 0.35,
      side: THREE.FrontSide,
    })
  );

  // Compute smooth continuous normals across the full loop before slicing into frustum-cullable spatial chunks
  const deckNormalHelper = new THREE.BufferGeometry();
  deckNormalHelper.setAttribute('position', new THREE.BufferAttribute(deckPos, 3));
  deckNormalHelper.setIndex(deckIndices);
  deckNormalHelper.computeVertexNormals();
  const deckNorm = deckNormalHelper.attributes.normal.array as Float32Array;
  deckNormalHelper.dispose();

  const deckColor =
    courseId === 'lunar' ? 0x1e2433 : courseId === 'skycity' ? 0x191838 : courseId === 'oceanic' ? 0x0b1f33 : 0x0b1220;
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: deckColor,
      metalness: 0.65,
      roughness: 0.45,
      side: THREE.FrontSide,
    })
  );

  const railNormalHelper = new THREE.BufferGeometry();
  railNormalHelper.setAttribute('position', new THREE.BufferAttribute(railPos, 3));
  railNormalHelper.setIndex(railIndices);
  railNormalHelper.computeVertexNormals();
  const railNorm = railNormalHelper.attributes.normal.array as Float32Array;
  railNormalHelper.dispose();

  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: courseSpec.railColor,
      emissive: courseSpec.railEmissive,
      emissiveIntensity: 2.0,
      roughness: 0.25,
      side: isDetailedCourse ? THREE.FrontSide : THREE.DoubleSide,
    })
  );

  const TRACK_CHUNK_COUNT = 12;
  const addChunkedRibbon = (
    stride: number,
    idxPerSeg: number,
    posArr: Float32Array,
    normArr: Float32Array,
    uvArr: Float32Array | null,
    indices: number[],
    mat: THREE.Material,
    receiveShadow: boolean
  ) => {
    for (let c = 0; c < TRACK_CHUNK_COUNT; c++) {
      const segStart = Math.floor((c * segCount) / TRACK_CHUNK_COUNT);
      const segEnd = Math.floor(((c + 1) * segCount) / TRACK_CHUNK_COUNT);
      if (segEnd <= segStart) continue;

      const vStart = segStart * stride;
      const vEnd = (segEnd + 1) * stride;
      const chunkGeo = trackGeo(new THREE.BufferGeometry());
      chunkGeo.setAttribute('position', new THREE.BufferAttribute(posArr.slice(vStart * 3, vEnd * 3), 3));
      chunkGeo.setAttribute('normal', new THREE.BufferAttribute(normArr.slice(vStart * 3, vEnd * 3), 3));
      if (uvArr) {
        chunkGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr.slice(vStart * 2, vEnd * 2), 2));
      }

      const iStart = segStart * idxPerSeg;
      const iEnd = segEnd * idxPerSeg;
      const cIdx = new Uint16Array(iEnd - iStart);
      for (let k = iStart; k < iEnd; k++) {
        cIdx[k - iStart] = indices[k] - vStart;
      }
      chunkGeo.setIndex(new THREE.BufferAttribute(cIdx, 1));
      chunkGeo.computeBoundingBox();
      chunkGeo.computeBoundingSphere();

      const mesh = new THREE.Mesh(chunkGeo, mat);
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
  };

  addChunkedRibbon(roadStride, (roadStride - 1) * 6, roadPos, roadNorm, roadUv, roadIndices, roadMat, true);
  addChunkedRibbon(deckStride, (deckStride - 1) * 6, deckPos, deckNorm, null, deckIndices, deckMat, false);
  addChunkedRibbon(railStride, isDetailedCourse ? 48 : 12, railPos, railNorm, null, railIndices, railMat, false);

  // Guardrail Energy Barrier Stanchions
  const stanchionPairs = isDetailedCourse ? 140 : 120;
  const stanchionGeo = trackGeo(
    isDetailedCourse ? buildSculptedStanchionGeometry() : new THREE.BoxGeometry(0.32, 1.45, 0.42)
  );
  const stanchionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162238,
      metalness: 0.82,
      roughness: 0.32,
    })
  );
  const stanchionInst = new THREE.InstancedMesh(stanchionGeo, stanchionMat, stanchionPairs * 2);
  const stanchionDummy = new THREE.Object3D();
  const _basisMat = new THREE.Matrix4();
  const _basisLeft = new THREE.Vector3();
  const _negTangent = new THREE.Vector3();
  for (let i = 0; i < stanchionPairs; i++) {
    const s = samples[Math.floor((i / stanchionPairs) * SAMPLE_COUNT)];
    _basisLeft.copy(s.right).negate();
    _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
    stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
    stanchionDummy.scale.set(1, 1, 1);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, -(halfWidth + 0.38))
      .addScaledVector(s.up, 0.42);
    stanchionDummy.updateMatrix();
    stanchionInst.setMatrixAt(i * 2, stanchionDummy.matrix);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, halfWidth + 0.38)
      .addScaledVector(s.up, 0.42);
    stanchionDummy.updateMatrix();
    stanchionInst.setMatrixAt(i * 2 + 1, stanchionDummy.matrix);
  }
  stanchionInst.instanceMatrix.needsUpdate = true;
  stanchionInst.computeBoundingSphere();
  group.add(stanchionInst);

  // Trackside Cantilever Streetlights / Highway Masts (detailed mode only)
  if (isDetailedCourse) {
    const { poleGeo: lightPoleGeo, lampGeo: lightLampGeo } = buildTrackStreetlightGeometries();
    trackGeo(lightPoleGeo);
    trackGeo(lightLampGeo);
    const lightPoleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 })
    );
    const lightLampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: courseSpec.railEmissive,
        emissiveIntensity: 2.1,
        roughness: 0.2,
      })
    );
    const lightSamples: TrackSample[] = [];
    const lightCandidates = 64;
    for (let i = 0; i < lightCandidates; i++) {
      const sNorm = i / lightCandidates;
      if (sNorm < 0.03 || sNorm > 0.925 || Math.abs(sNorm - 0.48) < 0.025) continue;
      lightSamples.push(samples[Math.floor(sNorm * SAMPLE_COUNT) % SAMPLE_COUNT]);
    }
    if (lightSamples.length > 0) {
      const poleInst = new THREE.InstancedMesh(lightPoleGeo, lightPoleMat, lightSamples.length * 2);
      const lampInst = new THREE.InstancedMesh(lightLampGeo, lightLampMat, lightSamples.length * 2);
      lightSamples.forEach((s, idx) => {
        // Right barrier (+X points inward = -s.right)
        _basisLeft.copy(s.right).negate();
        _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
        stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
        stanchionDummy.scale.set(1, 1, 1);
        stanchionDummy.position
          .copy(s.position)
          .addScaledVector(s.right, halfWidth + 0.56)
          .addScaledVector(s.up, 0.9);
        stanchionDummy.updateMatrix();
        poleInst.setMatrixAt(idx * 2, stanchionDummy.matrix);
        lampInst.setMatrixAt(idx * 2, stanchionDummy.matrix);

        // Left barrier (+X points inward = +s.right)
        _negTangent.copy(s.tangent).negate();
        _basisMat.makeBasis(s.right, s.up, _negTangent);
        stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
        stanchionDummy.position
          .copy(s.position)
          .addScaledVector(s.right, -(halfWidth + 0.56))
          .addScaledVector(s.up, 0.9);
        stanchionDummy.updateMatrix();
        poleInst.setMatrixAt(idx * 2 + 1, stanchionDummy.matrix);
        lampInst.setMatrixAt(idx * 2 + 1, stanchionDummy.matrix);
      });
      poleInst.instanceMatrix.needsUpdate = true;
      lampInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      lampInst.computeBoundingSphere();
      group.add(poleInst, lampInst);
    }
  }

  // Corner Turn Warning Chevron Boards on outside of tight turns (1 InstancedMesh)
  const cornerPlacements: { sampleIdx: number; side: -1 | 1 }[] = [];
  let lastCornerIdx = -24;
  for (let i = 16; i < SAMPLE_COUNT - 16; i += 4) {
    if (i - lastCornerIdx < 16) continue;
    const bank = smoothBanks[i];
    if (Math.abs(bank) > 0.1) {
      // bank < 0 means right turn -> outside barrier is left (-1); bank > 0 means left turn -> outside is right (+1)
      cornerPlacements.push({ sampleIdx: i, side: bank < 0 ? -1 : 1 });
      lastCornerIdx = i;
    }
  }
  if (cornerPlacements.length > 0) {
    const chevronGeo = trackGeo(new THREE.PlaneGeometry(3.8, 1.8));
    const chevronMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.cornerChevronTexture,
        side: THREE.DoubleSide,
      })
    );
    const chevronInst = new THREE.InstancedMesh(chevronGeo, chevronMat, cornerPlacements.length);
    const rotYPi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const rotZPi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
    const yawQuat = new THREE.Quaternion();
    const upAxis = new THREE.Vector3(0, 1, 0);

    cornerPlacements.forEach((cp, idx) => {
      const s = samples[cp.sampleIdx];
      _basisLeft.copy(s.right).negate();
      _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
      stanchionDummy.quaternion.setFromRotationMatrix(_basisMat).multiply(rotYPi);
      // Angle slightly inward toward oncoming driver and flip texture for left turns
      yawQuat.setFromAxisAngle(upAxis, cp.side * 0.28);
      stanchionDummy.quaternion.multiply(yawQuat);
      if (cp.side === 1) {
        stanchionDummy.quaternion.multiply(rotZPi);
      }
      stanchionDummy.position
        .copy(s.position)
        .addScaledVector(s.right, cp.side * (halfWidth + 0.45))
        .addScaledVector(s.up, 2.2);
      stanchionDummy.scale.set(1, 1, 1);
      stanchionDummy.updateMatrix();
      chevronInst.setMatrixAt(idx, stanchionDummy.matrix);
    });
    chevronInst.instanceMatrix.needsUpdate = true;
    chevronInst.computeBoundingSphere();
    group.add(chevronInst);
  }

  // Start / Finish Laser Line Decal
  const startSample = samples[0];
  const sfGeo = trackGeo(new THREE.PlaneGeometry(halfWidth * 1.9, 4.2));
  sfGeo.rotateX(-Math.PI / 2);
  const sfMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.startFinishAlbedo,
      emissive: courseSpec.accentColor,
      emissiveIntensity: 0.34,
      roughness: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const sfMesh = new THREE.Mesh(sfGeo, sfMat);
  const startLeft = startSample.right.clone().negate();
  const sfMatrix = new THREE.Matrix4().makeBasis(startLeft, startSample.up, startSample.tangent);
  sfMesh.quaternion.setFromRotationMatrix(sfMatrix);
  sfMesh.position.copy(startSample.position).addScaledVector(startSample.up, 0.03);
  sfMesh.receiveShadow = true;
  group.add(sfMesh);

  // Start / Finish Championship Gantry Arch (Towers + Overhead Banner + Signal Pods + Beacons)
  const gantryGroup = new THREE.Group();
  gantryGroup.quaternion.setFromRotationMatrix(sfMatrix);
  gantryGroup.position.copy(startSample.position);

  const pillarGeo = new THREE.BoxGeometry(1.3, 11.2, 1.7);
  const pillarShoulderGeo = new THREE.BoxGeometry(1.75, 2.4, 2.2);
  const pillarStripGeo = new THREE.BoxGeometry(0.18, 9.6, 1.78);
  const beaconSpireGeo = new THREE.ConeGeometry(0.42, 2.4, 6);
  const pillarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162033,
      metalness: 0.82,
      roughness: 0.26,
    })
  );
  const gantryGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: courseSpec.railColor,
      emissive: courseSpec.railEmissive,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    })
  );

  const gantrySolidParts: THREE.BufferGeometry[] = [];
  const gantryGlowParts: THREE.BufferGeometry[] = [];
  const pushGantryPart = (list: THREE.BufferGeometry[], src: THREE.BufferGeometry, px: number, py: number, pz: number) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.translate(px, py, pz);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    list.push(g);
  };

  [-halfWidth - 0.9, halfWidth + 0.9].forEach((px) => {
    pushGantryPart(gantrySolidParts, pillarGeo, px, 5.5, 0);
    pushGantryPart(gantrySolidParts, pillarShoulderGeo, px, 1.2, 0);
    pushGantryPart(gantryGlowParts, pillarStripGeo, px + (px > 0 ? -0.64 : 0.64), 5.6, 0);
    pushGantryPart(gantryGlowParts, beaconSpireGeo, px, 12.3, 0);
  });

  const beamGeo = new THREE.BoxGeometry(halfWidth * 2 + 3.4, 1.5, 1.9);
  pushGantryPart(gantrySolidParts, beamGeo, 0, 10.6, 0);

  const upperTrussGeo = new THREE.BoxGeometry(halfWidth * 2 + 2.2, 0.45, 1.3);
  pushGantryPart(gantrySolidParts, upperTrussGeo, 0, 11.6, 0);

  const lightBarGeo = new THREE.BoxGeometry(halfWidth * 1.88, 0.3, 2.0);
  pushGantryPart(gantryGlowParts, lightBarGeo, 0, 9.8, 0);

  // 5 Race Signal Light Pods beneath main gantry bridge
  const signalPodGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.25, 12);
  signalPodGeo.rotateX(Math.PI / 2);
  [-3.2, -1.6, 0, 1.6, 3.2].forEach((sx) => {
    pushGantryPart(gantryGlowParts, signalPodGeo, sx, 9.25, -0.92);
  });

  pillarGeo.dispose();
  pillarShoulderGeo.dispose();
  pillarStripGeo.dispose();
  beaconSpireGeo.dispose();
  beamGeo.dispose();
  upperTrussGeo.dispose();
  lightBarGeo.dispose();
  signalPodGeo.dispose();

  const mergedGantrySolid = mergeGeometries(gantrySolidParts, false);
  gantrySolidParts.forEach((g) => g.dispose());
  if (mergedGantrySolid) {
    trackGeo(mergedGantrySolid);
    const gantrySolidMesh = new THREE.Mesh(mergedGantrySolid, pillarMat);
    gantrySolidMesh.castShadow = !isSoftwareGl;
    gantryGroup.add(gantrySolidMesh);
  }

  const mergedGantryGlow = mergeGeometries(gantryGlowParts, false);
  gantryGlowParts.forEach((g) => g.dispose());
  if (mergedGantryGlow) {
    trackGeo(mergedGantryGlow);
    gantryGroup.add(new THREE.Mesh(mergedGantryGlow, gantryGlowMat));
  }

  // Overhead HYPERION GP Banner facing approaching racers
  const bannerGeo = trackGeo(new THREE.PlaneGeometry(14.0, 3.1));
  const bannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.gantryBannerTexture,
      side: THREE.DoubleSide,
    })
  );
  const bannerFront = new THREE.Mesh(bannerGeo, bannerMat);
  bannerFront.position.set(0, 10.7, -1.0);
  bannerFront.rotation.y = Math.PI;
  gantryGroup.add(bannerFront);

  let gantryHoloRing: THREE.Mesh | null = null;
  if (isUltraPlusTier) {
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: courseSpec.railColor,
        transparent: true,
        opacity: isHeroTier ? 0.19 : 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beamGeo = trackGeo(new THREE.CylinderGeometry(0.45, 3.2, isHeroTier ? 78 : 48, 12, 1, true));
    [-halfWidth - 0.9, halfWidth + 0.9].forEach((px) => {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(px, isHeroTier ? 51 : 36, 0);
      gantryGroup.add(beam);
    });

    if (isHeroTier) {
      const holoRingGeo = trackGeo(new THREE.TorusGeometry(4.4, 0.14, 10, 36));
      const holoRingMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      gantryHoloRing = new THREE.Mesh(holoRingGeo, holoRingMat);
      gantryHoloRing.position.set(0, 13.8, 0);
      gantryGroup.add(gantryHoloRing);
    }
  }

  group.add(gantryGroup);

  // Holographic Speed Arches along circuit (10 sculpted portals with stanchion bases, instanced)
  const archCount = 10;
  const archFrameGeo = trackGeo(new THREE.TorusGeometry(halfWidth + 0.65, 0.26, 8, 28, Math.PI));
  const archInnerGeo = trackGeo(new THREE.TorusGeometry(halfWidth + 0.15, 0.11, 6, 28, Math.PI));
  const archFootGeo = trackGeo(new THREE.BoxGeometry(0.9, 1.9, 1.1));
  const archFinGeo = isHeroTier ? trackGeo(new THREE.BoxGeometry(0.28, 3.4, 1.35)) : null;
  const archFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: courseSpec.railEmissive,
      emissiveIntensity: isHeroTier ? 1.75 : 1.45,
      metalness: 0.72,
      roughness: 0.24,
    })
  );
  const archFootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162238,
      metalness: 0.8,
      roughness: 0.3,
    })
  );
  const archFrameInst = new THREE.InstancedMesh(archFrameGeo, archFrameMat, archCount);
  const archInnerInst = new THREE.InstancedMesh(archInnerGeo, gantryGlowMat, archCount);
  const archFootInst = new THREE.InstancedMesh(archFootGeo, archFootMat, archCount * 2);
  const archFinInst = archFinGeo ? new THREE.InstancedMesh(archFinGeo, gantryGlowMat, archCount * 2) : null;
  const orbitalGrandOuterGeo =
    courseId === 'orbital'
      ? trackGeo(new THREE.TorusGeometry(halfWidth + 2.6, 0.34, 8, 32, Math.PI))
      : null;
  const orbitalGrandGoldMat =
    courseId === 'orbital'
      ? trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.85,
            metalness: 0.6,
            roughness: 0.2,
          })
        )
      : null;
  const orbitalGrandCount = orbitalGrandOuterGeo ? Math.floor(archCount / 3) : 0;
  const orbitalGrandInst =
    orbitalGrandOuterGeo && orbitalGrandGoldMat && orbitalGrandCount > 0
      ? new THREE.InstancedMesh(orbitalGrandOuterGeo, orbitalGrandGoldMat, orbitalGrandCount)
      : null;
  let grandArchIdx = 0;

  for (let a = 1; a <= archCount; a++) {
    const idx = Math.floor((a / (archCount + 1)) * SAMPLE_COUNT);
    const s = samples[idx];
    _basisLeft.copy(s.right).negate();
    _basisMat.makeBasis(_basisLeft, s.up, s.tangent);

    stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
    stanchionDummy.scale.set(1, 1, 1);
    stanchionDummy.position.copy(s.position).addScaledVector(s.up, 0.2);
    stanchionDummy.updateMatrix();
    archFrameInst.setMatrixAt(a - 1, stanchionDummy.matrix);
    archInnerInst.setMatrixAt(a - 1, stanchionDummy.matrix);

    if (orbitalGrandInst && a % 3 === 0) {
      stanchionDummy.position.copy(s.position).addScaledVector(s.up, 0.25);
      stanchionDummy.updateMatrix();
      orbitalGrandInst.setMatrixAt(grandArchIdx++, stanchionDummy.matrix);
    }

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, -(halfWidth + 0.65))
      .addScaledVector(s.up, 0.9);
    stanchionDummy.updateMatrix();
    archFootInst.setMatrixAt((a - 1) * 2, stanchionDummy.matrix);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, halfWidth + 0.65)
      .addScaledVector(s.up, 0.9);
    stanchionDummy.updateMatrix();
    archFootInst.setMatrixAt((a - 1) * 2 + 1, stanchionDummy.matrix);

    if (archFinInst) {
      stanchionDummy.position
        .copy(s.position)
        .addScaledVector(s.right, -(halfWidth + 0.95))
        .addScaledVector(s.up, 5.2);
      stanchionDummy.updateMatrix();
      archFinInst.setMatrixAt((a - 1) * 2, stanchionDummy.matrix);

      stanchionDummy.position
        .copy(s.position)
        .addScaledVector(s.right, halfWidth + 0.95)
        .addScaledVector(s.up, 5.2);
      stanchionDummy.updateMatrix();
      archFinInst.setMatrixAt((a - 1) * 2 + 1, stanchionDummy.matrix);
    }
  }
  archFrameInst.instanceMatrix.needsUpdate = true;
  archFrameInst.computeBoundingSphere();
  archInnerInst.instanceMatrix.needsUpdate = true;
  archInnerInst.computeBoundingSphere();
  archFootInst.instanceMatrix.needsUpdate = true;
  archFootInst.computeBoundingSphere();
  group.add(archFrameInst, archInnerInst, archFootInst);
  if (archFinInst) {
    archFinInst.instanceMatrix.needsUpdate = true;
    archFinInst.computeBoundingSphere();
    group.add(archFinInst);
  }
  if (orbitalGrandInst) {
    orbitalGrandInst.instanceMatrix.needsUpdate = true;
    orbitalGrandInst.computeBoundingSphere();
    group.add(orbitalGrandInst);
  }

  // Boost Pads (16 glowing chevron accelerators with 3D glowing side guide rails, instanced)
  const boostPadSpecs = [
    { s: 0.08, lateral: 0.0 },
    { s: 0.11, lateral: -0.76 },
    { s: 0.17, lateral: 0.76 },
    { s: 0.20, lateral: -0.35 },
    { s: 0.29, lateral: -0.75 },
    { s: 0.33, lateral: 0.32 },
    { s: 0.37, lateral: 0.76 },
    { s: 0.41, lateral: -0.25 },
    { s: 0.56, lateral: 0.30 },
    { s: 0.59, lateral: -0.76 },
    { s: 0.65, lateral: 0.75 },
    { s: 0.68, lateral: -0.32 },
    { s: 0.80, lateral: 0.28 },
    { s: 0.83, lateral: -0.75 },
    { s: 0.88, lateral: 0.0 },
    { s: 0.89, lateral: 0.76 },
  ];
  const boostPads: BoostPad[] = [];
  const bpGeo = trackGeo(new THREE.PlaneGeometry(3.8, 10.5));
  bpGeo.rotateX(-Math.PI / 2);
  bpGeo.rotateY(Math.PI);
  const bpMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.boostPadTexture,
      emissiveMap: textures.boostPadTexture,
      emissive: new THREE.Color(courseSpec.railColor),
      emissiveIntensity: 1.75,
      roughness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const bpRailGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.18, 10.7));
  const bpRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: courseSpec.railEmissive,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  const bpInst = new THREE.InstancedMesh(bpGeo, bpMat, boostPadSpecs.length);
  const bpRailInst = new THREE.InstancedMesh(bpRailGeo, bpRailMat, boostPadSpecs.length * 2);

  boostPadSpecs.forEach((spec, bIdx) => {
    const idx = Math.floor(spec.s * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = samples[idx];
    _basisLeft.copy(s.right).negate();
    _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
    const latOffset = spec.lateral * (halfWidth - 2.6);

    stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
    stanchionDummy.scale.set(1, 1, 1);
    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset)
      .addScaledVector(s.up, 0.035);
    stanchionDummy.updateMatrix();
    bpInst.setMatrixAt(bIdx, stanchionDummy.matrix);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset - 1.98)
      .addScaledVector(s.up, 0.09);
    stanchionDummy.updateMatrix();
    bpRailInst.setMatrixAt(bIdx * 2, stanchionDummy.matrix);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset + 1.98)
      .addScaledVector(s.up, 0.09);
    stanchionDummy.updateMatrix();
    bpRailInst.setMatrixAt(bIdx * 2 + 1, stanchionDummy.matrix);

    boostPads.push({
      s: spec.s,
      lateral: latOffset,
      width: 3.8,
      length: 10.5,
    });
  });
  bpInst.instanceMatrix.needsUpdate = true;
  bpInst.computeBoundingSphere();
  bpRailInst.instanceMatrix.needsUpdate = true;
  bpRailInst.computeBoundingSphere();
  group.add(bpInst, bpRailInst);

  // Aero Float Pads (9 per course across center & outer lanes, placed clear of quiz gates at 0.48 & 0.95)
  const floatPadSpecsByCourse: Record<CourseId, { s: number; lateral: number }[]> = {
    orbital: [
      { s: 0.14, lateral: 0.25 },
      { s: 0.23, lateral: 0.75 },
      { s: 0.27, lateral: -0.30 },
      { s: 0.35, lateral: -0.75 },
      { s: 0.62, lateral: -0.22 },
      { s: 0.64, lateral: -0.75 },
      { s: 0.74, lateral: 0.34 },
      { s: 0.76, lateral: 0.75 },
      { s: 0.84, lateral: -0.28 },
    ],
    oceanic: [
      { s: 0.14, lateral: -0.26 },
      { s: 0.23, lateral: -0.75 },
      { s: 0.27, lateral: 0.30 },
      { s: 0.35, lateral: 0.75 },
      { s: 0.62, lateral: 0.24 },
      { s: 0.64, lateral: 0.75 },
      { s: 0.74, lateral: -0.32 },
      { s: 0.76, lateral: -0.75 },
      { s: 0.84, lateral: 0.26 },
    ],
    lunar: [
      { s: 0.14, lateral: 0.0 },
      { s: 0.23, lateral: 0.75 },
      { s: 0.27, lateral: 0.32 },
      { s: 0.35, lateral: -0.75 },
      { s: 0.62, lateral: -0.32 },
      { s: 0.64, lateral: 0.75 },
      { s: 0.74, lateral: 0.0 },
      { s: 0.76, lateral: -0.75 },
      { s: 0.84, lateral: 0.30 },
    ],
    skycity: [
      { s: 0.14, lateral: 0.32 },
      { s: 0.23, lateral: -0.75 },
      { s: 0.27, lateral: -0.24 },
      { s: 0.35, lateral: 0.75 },
      { s: 0.62, lateral: 0.28 },
      { s: 0.64, lateral: -0.75 },
      { s: 0.74, lateral: -0.26 },
      { s: 0.76, lateral: 0.75 },
      { s: 0.84, lateral: 0.0 },
    ],
  };

  const floatPadSpecs = floatPadSpecsByCourse[courseId] ?? floatPadSpecsByCourse.orbital;
  const floatPads: FloatPad[] = [];
  const fpGeo = trackGeo(new THREE.PlaneGeometry(4.4, 11.2));
  fpGeo.rotateX(-Math.PI / 2);
  fpGeo.rotateY(Math.PI);
  const fpMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.floatPadTexture,
      emissiveMap: textures.floatPadTexture,
      emissive: new THREE.Color(0x2dd4bf),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const fpGateMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const fpHaloGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.09, 8, 24, Math.PI));
  const fpPylonGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.55, 11.4));
  const fpPylonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x134e4a,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.5,
      metalness: 0.7,
      roughness: 0.25,
    })
  );
  const fpInst = new THREE.InstancedMesh(fpGeo, fpMat, floatPadSpecs.length);
  const fpPylonInst = new THREE.InstancedMesh(fpPylonGeo, fpPylonMat, floatPadSpecs.length * 2);
  const fpHaloInst = new THREE.InstancedMesh(fpHaloGeo, fpGateMat, floatPadSpecs.length * 2);

  floatPadSpecs.forEach((spec, fIdx) => {
    const idx = Math.floor(spec.s * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = samples[idx];
    _basisLeft.copy(s.right).negate();
    _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
    const latOffset = spec.lateral * (halfWidth - 2.8);

    stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
    stanchionDummy.scale.set(1, 1, 1);
    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset)
      .addScaledVector(s.up, 0.04);
    stanchionDummy.updateMatrix();
    fpInst.setMatrixAt(fIdx, stanchionDummy.matrix);

    // Side teal updraft emitter rails
    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset - 2.3)
      .addScaledVector(s.up, 0.24);
    stanchionDummy.updateMatrix();
    fpPylonInst.setMatrixAt(fIdx * 2, stanchionDummy.matrix);

    stanchionDummy.position
      .copy(s.position)
      .addScaledVector(s.right, latOffset + 2.3)
      .addScaledVector(s.up, 0.24);
    stanchionDummy.updateMatrix();
    fpPylonInst.setMatrixAt(fIdx * 2 + 1, stanchionDummy.matrix);

    // Twin staggered floating holographic updraft arches above the pad
    [-2.4, 2.4].forEach((zOff, hIdx) => {
      stanchionDummy.position
        .copy(s.position)
        .addScaledVector(s.right, latOffset)
        .addScaledVector(s.tangent, zOff)
        .addScaledVector(s.up, 0.35);
      stanchionDummy.updateMatrix();
      fpHaloInst.setMatrixAt(fIdx * 2 + hIdx, stanchionDummy.matrix);
    });

    floatPads.push({
      s: spec.s,
      lateral: latOffset,
      width: 4.4,
      length: 11.2,
    });
  });
  fpInst.instanceMatrix.needsUpdate = true;
  fpInst.computeBoundingSphere();
  fpPylonInst.instanceMatrix.needsUpdate = true;
  fpPylonInst.computeBoundingSphere();
  fpHaloInst.instanceMatrix.needsUpdate = true;
  fpHaloInst.computeBoundingSphere();
  group.add(fpInst, fpPylonInst, fpHaloInst);

  if (isUltraPlusTier) {
    const prismGeo = trackGeo(new THREE.OctahedronGeometry(0.55, 0));
    prismGeo.scale(1, 1.75, 1);
    const fpPrismInst = new THREE.InstancedMesh(prismGeo, fpGateMat, floatPadSpecs.length);
    floatPadSpecs.forEach((spec, fIdx) => {
      const idx = Math.floor(spec.s * SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = samples[idx];
      _basisLeft.copy(s.right).negate();
      _basisMat.makeBasis(_basisLeft, s.up, s.tangent);
      const latOffset = spec.lateral * (halfWidth - 2.8);
      stanchionDummy.quaternion.setFromRotationMatrix(_basisMat);
      stanchionDummy.scale.set(1, 1, 1);
      stanchionDummy.position
        .copy(s.position)
        .addScaledVector(s.right, latOffset)
        .addScaledVector(s.up, 2.75);
      stanchionDummy.updateMatrix();
      fpPrismInst.setMatrixAt(fIdx, stanchionDummy.matrix);
    });
    fpPrismInst.instanceMatrix.needsUpdate = true;
    fpPrismInst.computeBoundingSphere();
    group.add(fpPrismInst);
  }

  // Track Support Pylons (skip floating pylons for Sky City so skyway feels suspended in air!)
  const dummy = new THREE.Object3D();
  const FLOOR_Y =
    courseId === 'oceanic'
      ? -26
      : courseId === 'lunar'
        ? -34
        : courseId === 'skycity'
          ? -54
          : -40;

  if (courseId !== 'skycity') {
    const pylonCount = isDetailedCourse ? 72 : 64;
    const pylonGeo = trackGeo(
      isDetailedCourse ? buildSculptedPylonGeometry() : new THREE.BoxGeometry(3.2, 1, 3.2)
    );
    const pylonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: courseId === 'lunar' ? 0x293040 : courseId === 'oceanic' ? 0x0b2538 : 0x0f172a,
        metalness: 0.72,
        roughness: 0.42,
      })
    );
    const pylonInstanced = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
    for (let i = 0; i < pylonCount; i++) {
      const s = samples[Math.floor((i / pylonCount) * SAMPLE_COUNT)];
      const topY = s.position.y - 1.5;
      const height = Math.max(2, topY - FLOOR_Y);
      dummy.position.set(s.position.x, FLOOR_Y + height / 2, s.position.z);
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      pylonInstanced.setMatrixAt(i, dummy.matrix);
    }
    pylonInstanced.instanceMatrix.needsUpdate = true;
    pylonInstanced.computeBoundingSphere();
    group.add(pylonInstanced);
  } else {
    // Anti-gravity thruster pods underneath Sky City track
    const podCount = isDetailedCourse ? 56 : 48;
    const podGeo = trackGeo(
      isDetailedCourse ? buildSkycityPodGeometry() : new THREE.CylinderGeometry(2.6, 1.4, 1.4, 12)
    );
    const podMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x9333ea,
        emissiveIntensity: 1.5,
        metalness: 0.65,
        roughness: 0.28,
      })
    );
    const podInst = new THREE.InstancedMesh(podGeo, podMat, podCount);
    for (let i = 0; i < podCount; i++) {
      const s = samples[Math.floor((i / podCount) * SAMPLE_COUNT)];
      dummy.position.set(s.position.x, s.position.y - 2.4, s.position.z);
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      podInst.setMatrixAt(i, dummy.matrix);
    }
    podInst.instanceMatrix.needsUpdate = true;
    podInst.computeBoundingSphere();
    group.add(podInst);
  }

  // Animation target hooks for lightweight per-frame track & landmark motion
  const animatedReactorRings: THREE.Mesh[] = [];
  const animatedRadarDishes: { mesh: THREE.Mesh; phase: number }[] = [];
  const animatedSkyIslands: {
    group: THREE.Group;
    baseY: number;
    halo: THREE.Mesh;
    phase: number;
  }[] = [];
  let orbitalMainRing: THREE.Mesh | null = null;
  let orbitalSecondaryHalo: THREE.Mesh | null = null;
  let oceanTurbineRotorInst: THREE.InstancedMesh | null = null;
  let oceanTurbineTransforms: TurbineBladeTransform[] = [];
  let viaductTrafficInst: THREE.InstancedMesh | null = null;
  let viaductTrafficSpecs: ViaductTrafficSpec[] = [];
  let earthSphereMesh: THREE.Mesh | null = null;
  const shaderTimeUniforms: { value: number }[] = [];

  const sceneryCtx: SceneryBuildContext = {
    group,
    samples,
    centerX,
    centerZ,
    floorY: FLOOR_Y,
    textures,
    detailTier,
    trackGeo,
    trackMat,
    animatedReactorRings,
    animatedRadarDishes,
    animatedSkyIslands,
    onOrbitalRings: (mainRing, secondaryHalo) => {
      orbitalMainRing = mainRing;
      orbitalSecondaryHalo = secondaryHalo;
    },
    onOceanTurbines: (inst, transforms) => {
      oceanTurbineRotorInst = inst;
      oceanTurbineTransforms = transforms;
    },
    onShaderTimeUniform: (u) => {
      shaderTimeUniforms.push(u);
    },
    onViaductTraffic: (inst, specs) => {
      viaductTrafficInst = inst;
      viaductTrafficSpecs = specs;
    },
    onEarthSphere: (earth) => {
      earthSphereMesh = earth;
    },
  };

  if (isDetailedCourse) {
    buildCourseRoadDetails(courseId, halfWidth, courseSpec.railEmissive, sceneryCtx);
  }

  if (courseId === 'oceanic') {
    if (isDetailedCourse) {
      buildOceanicCityScenery(sceneryCtx);
    } else {
      buildLightweightOceanicScenery(sceneryCtx);
    }
  } else if (courseId === 'lunar') {
    if (isDetailedCourse) {
      buildLunarFrontierScenery(sceneryCtx);
    } else {
      buildLightweightLunarScenery(sceneryCtx);
    }
  } else if (courseId === 'skycity') {
    if (isDetailedCourse) {
      buildSkyCityScenery(sceneryCtx);
    } else {
      buildLightweightSkyCityScenery(sceneryCtx);
    }
  } else {
    if (isDetailedCourse) {
      buildOrbitalCityScenery(sceneryCtx);
    } else {
      buildLightweightOrbitalScenery(sceneryCtx);
    }
  }

  // Freeze world matrix auto-updates for static track & scenery meshes (excluding animated landmarks)
  const animatedObjects = new Set<THREE.Object3D>();
  for (const ring of animatedReactorRings) animatedObjects.add(ring);
  for (const entry of animatedRadarDishes) animatedObjects.add(entry.mesh);
  for (const isl of animatedSkyIslands) {
    animatedObjects.add(isl.group);
    isl.group.traverse((child) => animatedObjects.add(child));
  }
  if (orbitalMainRing) animatedObjects.add(orbitalMainRing);
  if (orbitalSecondaryHalo) animatedObjects.add(orbitalSecondaryHalo);
  if (oceanTurbineRotorInst) animatedObjects.add(oceanTurbineRotorInst);
  if (viaductTrafficInst) animatedObjects.add(viaductTrafficInst);
  if (earthSphereMesh) animatedObjects.add(earthSphereMesh);
  if (gantryHoloRing) animatedObjects.add(gantryHoloRing);

  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    if (obj !== group && !animatedObjects.has(obj)) {
      obj.matrixAutoUpdate = false;
    }
  });

  // Compute normalized 2D minimap coordinates
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of samples) {
    if (s.position.x < minX) minX = s.position.x;
    if (s.position.x > maxX) maxX = s.position.x;
    if (s.position.z < minZ) minZ = s.position.z;
    if (s.position.z > maxZ) maxZ = s.position.z;
  }
  const spanX = maxX - minX || 1;
  const spanZ = maxZ - minZ || 1;
  const maxSpan = Math.max(spanX, spanZ);
  const padX = (maxSpan - spanX) * 0.5;
  const padZ = (maxSpan - spanZ) * 0.5;

  const worldToMinimap = (x: number, z: number) => ({
    x: 0.1 + ((x - minX + padX) / maxSpan) * 0.8,
    y: 0.1 + ((z - minZ + padZ) / maxSpan) * 0.8,
  });

  const minimapPoints: { x: number; y: number }[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    minimapPoints.push(worldToMinimap(samples[i].position.x, samples[i].position.z));
  }

  const sampleAtS = (sInput: number, out: TrackSample) => {
    const wrapped = ((sInput % 1) + 1) % 1;
    const fIdx = wrapped * SAMPLE_COUNT;
    const i0 = Math.floor(fIdx) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const alpha = fIdx - Math.floor(fIdx);

    const a = samples[i0];
    const b = samples[i1];

    out.s = wrapped;
    out.arcLength = wrapped * totalLength;
    out.position.lerpVectors(a.position, b.position, alpha);
    out.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    out.right.lerpVectors(a.right, b.right, alpha).normalize();
    out.up.lerpVectors(a.up, b.up, alpha).normalize();
    out.bankAngle = THREE.MathUtils.lerp(a.bankAngle, b.bankAngle, alpha);
  };

  const findClosestS = (pos: THREE.Vector3, hintS: number, outSample: TrackSample) => {
    const centerIdx = Math.floor((((hintS % 1) + 1) % 1) * SAMPLE_COUNT);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;

    const searchRadius = 28;
    for (let offset = -searchRadius; offset <= searchRadius; offset++) {
      const idx = (centerIdx + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
      const dSq = pos.distanceToSquared(samples[idx].position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }

    const sample = samples[bestIdx];
    _tmpVec.subVectors(pos, sample.position);
    const along = _tmpVec.dot(sample.tangent);
    const ds = along / totalLength;
    const refinedS = ((bestIdx / SAMPLE_COUNT + ds) % 1 + 1) % 1;

    sampleAtS(refinedS, outSample);
    _tmpVec.subVectors(pos, outSample.position);
    const lateral = _tmpVec.dot(outSample.right);

    return { s: refinedS, lateral };
  };

  const update = (dt: number, elapsed: number) => {
    for (let i = 0; i < shaderTimeUniforms.length; i++) {
      shaderTimeUniforms[i].value = elapsed;
    }

    // Scroll Boost & Float Pad chevrons forward cleanly without extra draw calls
    textures.boostPadTexture.offset.y =
      (((textures.boostPadTexture.offset.y - dt * 1.85) % 1) + 1) % 1;
    textures.floatPadTexture.offset.y =
      (((textures.floatPadTexture.offset.y - dt * 1.45) % 1) + 1) % 1;
    fpGateMat.opacity = 0.56 + Math.sin(elapsed * 4.2) * 0.22;
    if (gantryHoloRing) {
      gantryHoloRing.rotation.z += dt * 0.65;
      const gScale = 0.96 + Math.sin(elapsed * 2.8) * 0.06;
      gantryHoloRing.scale.setScalar(gScale);
    }
    if (isHeroTier) {
      gantryGlowMat.emissiveIntensity = 2.15 + Math.sin(elapsed * 4.5) * 0.45;
    }

    if (courseId === 'oceanic') {
      textures.oceanSurfaceTexture.offset.x =
        (((textures.oceanSurfaceTexture.offset.x + dt * 0.014) % 1) + 1) % 1;
      textures.oceanBumpTexture.offset.x = textures.oceanSurfaceTexture.offset.x;
      for (const ring of animatedReactorRings) {
        ring.rotation.y += dt * 0.45;
      }
      if (oceanTurbineRotorInst && oceanTurbineTransforms.length > 0) {
        for (let i = 0; i < oceanTurbineTransforms.length; i++) {
          const ts = oceanTurbineTransforms[i];
          _turbDummy.position.set(
            ts.x + Math.sin(ts.yaw) * 5.2 * ts.scale,
            ts.y + 65 * ts.scale,
            ts.z + Math.cos(ts.yaw) * 5.2 * ts.scale
          );
          _turbDummy.rotation.set(0, ts.yaw, ts.phase + elapsed * 1.35);
          _turbDummy.scale.setScalar(ts.scale);
          _turbDummy.updateMatrix();
          oceanTurbineRotorInst.setMatrixAt(i, _turbDummy.matrix);
        }
        oceanTurbineRotorInst.instanceMatrix.needsUpdate = true;
      }
    } else if (courseId === 'lunar') {
      for (const entry of animatedRadarDishes) {
        entry.mesh.rotation.y = Math.sin(elapsed * 0.45 + entry.phase) * 0.55;
      }
      if (earthSphereMesh) {
        earthSphereMesh.rotation.y += dt * 0.015;
      }
    } else if (courseId === 'skycity') {
      textures.skyCloudsTexture.offset.x =
        (((textures.skyCloudsTexture.offset.x + dt * 0.008) % 1) + 1) % 1;
      textures.skyCloudsTexture.offset.y =
        (((textures.skyCloudsTexture.offset.y + dt * 0.004) % 1) + 1) % 1;
      for (const isl of animatedSkyIslands) {
        isl.group.position.y = isl.baseY + Math.sin(elapsed * 0.7 + isl.phase) * 3.2;
        isl.halo.rotation.y += dt * 0.35;
      }
    } else {
      if (orbitalMainRing) {
        orbitalMainRing.rotation.z += dt * 0.035;
      }
      if (orbitalSecondaryHalo) {
        orbitalSecondaryHalo.rotation.z -= dt * 0.05;
      }
      if (viaductTrafficInst && viaductTrafficSpecs.length > 0) {
        const te = _trafficMat.elements;
        for (let i = 0; i < viaductTrafficSpecs.length; i++) {
          const sp = viaductTrafficSpecs[i];
          const offsetZ = (((sp.phase + elapsed * sp.speed) % 60) - 30) * sp.dir;
          te[12] = sp.x + sp.laneOffset;
          te[13] = sp.y;
          te[14] = sp.baseZ + offsetZ;
          viaductTrafficInst.setMatrixAt(i, _trafficMat);
        }
        viaductTrafficInst.instanceMatrix.needsUpdate = true;
      }
    }
  };

  return {
    courseId,
    courseKey: courseSpec.courseKey,
    group,
    samples,
    totalLength,
    halfWidth,
    boostPads,
    floatPads,
    minimapPoints,
    worldToMinimap,
    sampleAtS,
    findClosestS,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
