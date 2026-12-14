import * as THREE from 'three';
import { CATALOG } from '../config/catalog';
import { TextureFactory } from '../engine/TextureFactory';
import {
  AnimatedBuildingInstance,
  BuildingTypeId,
  CELL_SIZE,
  PlacedBuildingData,
  SeatTransform,
  getRotatedFootprint,
  gridToWorldCenter,
} from '../types';
import {
  buildCarouselColumbia,
  buildFlightDeck,
  buildGoldStriker,
  buildRailBlazer,
  buildStarTower,
} from './GreatAmericaRides';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Maps discrete quarter-turn rotation (0..3) to Three.js Y-axis yaw in radians.
 * Convention (matches starterPark.ts & local +Z front entrance):
 *   0 -> South (+Z, yaw = 0)
 *   1 -> East  (+X, yaw = +PI/2)
 *   2 -> North (-Z, yaw = +PI)
 *   3 -> West  (-X, yaw = +3*PI/2)
 */
export function getRotationYaw(rotation: 0 | 1 | 2 | 3): number {
  return rotation * (Math.PI / 2);
}

interface EmissiveHandle {
  mat: THREE.MeshStandardMaterial;
  dayIntensity: number;
  nightIntensity: number;
  pulseSpeed?: number;
  pulsePhase?: number;
  pulseAmp?: number;
}

interface BuildContext {
  root: THREE.Group;
  textures: TextureFactory;
  emissives: EmissiveHandle[];
  worldCenter: THREE.Vector3;
  yaw: number;
  worldQuat: THREE.Quaternion;
  localToWorld: (local: THREE.Vector3) => THREE.Vector3;
  trackEmissive: (
    mat: THREE.MeshStandardMaterial,
    dayIntensity: number,
    nightIntensity: number,
    pulseSpeed?: number,
    pulsePhase?: number,
    pulseAmp?: number
  ) => THREE.MeshStandardMaterial;
}

function setShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function makeStdMat(
  color: THREE.ColorRepresentation,
  roughness = 0.5,
  metalness = 0.1,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function makeGlowMat(
  ctx: BuildContext,
  color: THREE.ColorRepresentation,
  dayIntensity: number,
  nightIntensity: number,
  pulseSpeed?: number,
  pulsePhase?: number,
  pulseAmp?: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: dayIntensity,
    roughness: 0.22,
    metalness: 0.08,
  });
  return ctx.trackEmissive(mat, dayIntensity, nightIntensity, pulseSpeed, pulsePhase, pulseAmp);
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  radialSegs: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, radialSegs), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a dark-framed backlit neon billboard sign using TextureFactory.getSignTexture.
 */
function createSignBoard(
  ctx: BuildContext,
  title: string,
  subtitle: string,
  bgColor: string,
  glowColor: string,
  width: number,
  height: number,
  doubleSided = false
): THREE.Group {
  const g = new THREE.Group();
  const signTex = ctx.textures.getSignTexture(title, subtitle, bgColor, glowColor);

  const frameMat = makeStdMat('#141923', 0.35, 0.72);
  addBox(g, width + 0.22, height + 0.22, 0.18, frameMat, 0, 0, 0, false, true);

  const trimMat = makeGlowMat(ctx, glowColor, 0.55, 1.85);
  addBox(g, width + 0.26, 0.06, 0.22, trimMat, 0, height * 0.5 + 0.1, 0, false, false);
  addBox(g, width + 0.26, 0.06, 0.22, trimMat, 0, -height * 0.5 - 0.1, 0, false, false);

  const faceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: signTex,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.05,
  });
  ctx.trackEmissive(faceMat, 0.48, 1.35);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
  frontFace.position.z = 0.1;
  frontFace.castShadow = false;
  g.add(frontFace);

  if (doubleSided) {
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
    backFace.position.z = -0.1;
    backFace.rotation.y = Math.PI;
    backFace.castShadow = false;
    g.add(backFace);
  }

  return g;
}

/**
 * Adds a row of glowing marquee bulbs using InstancedMesh for low draw calls.
 */
function addBulbLine(
  parent: THREE.Object3D,
  ctx: BuildContext,
  positions: THREE.Vector3[],
  radius: number,
  color: THREE.ColorRepresentation,
  dayIntensity = 0.6,
  nightIntensity = 2.2,
  pulseSpeed = 2.2
): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(radius, 8, 6);
  const mat = makeGlowMat(ctx, color, dayIntensity, nightIntensity, pulseSpeed, 0, 0.22);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < positions.length; i++) {
    dummy.position.copy(positions[i]);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = false;
  inst.receiveShadow = false;
  parent.add(inst);
  return inst;
}

/**
 * Adds a sleek tubular strut between two 3D points.
 */
function addStrut(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  radialSegs = 6,
  cast = true
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m);
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });
  for (const g of geometries) g.dispose();
  // Note: Never dispose textures on materials because they are cached & owned by TextureFactory.
  for (const m of materials) m.dispose();
}

interface BuiltModelResult {
  update: (dt: number, elapsed: number, nightFactor: number) => void;
  getSeatTransform?: (seatIndex: number, elapsed: number) => SeatTransform;
  vendorLocal?: THREE.Vector3;
}

// ============================================================================
// 1. ROLLER COASTER — "HYPERION COASTER" (6x4 = 24m x 16m)
// ============================================================================
function buildRollerCoaster(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();
  const wood = textures.getBoardwalkTexture();
  const cobble = textures.getCobbleTexture();
  const stripe = textures.getCarnivalStripeTexture('#ff5e4d', '#fff7ed');

  // Subtle paved ride plaza base pad
  const padMat = makeStdMat('#cfc4b6', 0.85, 0.05, { map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.04 });
  addBox(root, 23.4, 0.12, 15.4, padMat, 0, 0.06, 0, false, true);

  // Perimeter low safety fence around ride footprint (with front entrance gap)
  const fenceMat = makeStdMat('#2b3444', 0.45, 0.65);
  const railGlow = makeGlowMat(ctx, '#ff5e4d', 0.35, 1.45);
  // Back & side rails
  addBox(root, 23.0, 0.08, 0.08, fenceMat, 0, 0.9, -7.5, false, false);
  addBox(root, 0.08, 0.08, 15.0, fenceMat, -11.5, 0.9, 0, false, false);
  addBox(root, 0.08, 0.08, 15.0, fenceMat, 11.5, 0.9, 0, false, false);
  // Front fence segments leaving entrance open around x = [-2.5, 2.5]
  addBox(root, 9.0, 0.08, 0.08, fenceMat, -7.0, 0.9, 7.5, false, false);
  addBox(root, 9.0, 0.08, 0.08, fenceMat, 7.0, 0.9, 7.5, false, false);
  for (let x = -11.5; x <= 11.5; x += 2.3) {
    addCylinder(root, 0.06, 0.06, 0.95, 6, fenceMat, x, 0.48, -7.5, false, true);
    if (Math.abs(x) > 2.4) {
      addCylinder(root, 0.06, 0.06, 0.95, 6, fenceMat, x, 0.48, 7.5, false, true);
    }
  }
  for (let z = -5.5; z <= 5.5; z += 2.75) {
    addCylinder(root, 0.06, 0.06, 0.95, 6, fenceMat, -11.5, 0.48, z, false, true);
    addCylinder(root, 0.06, 0.06, 0.95, 6, fenceMat, 11.5, 0.48, z, false, true);
  }

  // Smooth closed 3D coaster loop inside x in [-10.6, 10.6], z in [-6.2, 5.7]
  const waypoints = [
    new THREE.Vector3(-5.0, 2.6, 5.7),  // 0: Station west
    new THREE.Vector3(1.2, 2.6, 5.7),   // 1: Station east
    new THREE.Vector3(7.0, 3.1, 5.0),   // 2: Lift entry
    new THREE.Vector3(10.3, 7.4, 1.5),  // 3: Lift hill mid
    new THREE.Vector3(9.9, 13.4, -3.4), // 4: Lift hill upper
    new THREE.Vector3(5.8, 16.0, -6.2), // 5: Summit crest!
    new THREE.Vector3(0.6, 10.6, -5.4), // 6: First steep dive
    new THREE.Vector3(-4.0, 4.0, -2.4), // 7: High-speed valley swoop
    new THREE.Vector3(-8.4, 9.6, -5.2), // 8: Soaring NW airtime camelback
    new THREE.Vector3(-10.5, 10.8, -1.2), // 9: High banked west turn
    new THREE.Vector3(-10.2, 5.0, 3.2), // 10: Final swoop dive
    new THREE.Vector3(-8.5, 2.8, 5.4),  // 11: Station brake run
  ];
  const curve = new THREE.CatmullRomCurve3(waypoints, true, 'catmullrom', 0.5);

  // Sample track orthonormal frame with realistic banking into turns
  const sampleTrackFrame = (uRaw: number) => {
    const u = ((uRaw % 1) + 1) % 1;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const uPrev = ((u - 0.012) + 1) % 1;
    const uNext = (u + 0.012) % 1;
    const tPrev = curve.getTangentAt(uPrev);
    const tNext = curve.getTangentAt(uNext);
    const dTan = tNext.clone().sub(tPrev);

    const horizRight = new THREE.Vector3().crossVectors(tan, UP);
    if (horizRight.lengthSq() < 1e-5) horizRight.set(1, 0, 0);
    horizRight.normalize();
    const baseUp = new THREE.Vector3().crossVectors(horizRight, tan).normalize();

    // Bank into horizontal turns (reduced when flat inside station)
    const inStation = pos.z > 4.6 && pos.y < 3.2;
    const lateralCurvature = dTan.dot(horizRight);
    const bankAngle = inStation ? 0 : THREE.MathUtils.clamp(-lateralCurvature * 1.45, -0.52, 0.52);

    const right = horizRight.clone().applyAxisAngle(tan, bankAngle).normalize();
    const up = baseUp.clone().applyAxisAngle(tan, bankAngle).normalize();
    return { pos, tan, right, up };
  };

  // Generate spine & dual rail curves
  const RAIL_SAMPLES = 144;
  const spinePts: THREE.Vector3[] = [];
  const leftRailPts: THREE.Vector3[] = [];
  const rightRailPts: THREE.Vector3[] = [];
  for (let i = 0; i < RAIL_SAMPLES; i++) {
    const u = i / RAIL_SAMPLES;
    const f = sampleTrackFrame(u);
    spinePts.push(f.pos.clone().addScaledVector(f.up, -0.26));
    leftRailPts.push(f.pos.clone().addScaledVector(f.right, -0.44).addScaledVector(f.up, 0.08));
    rightRailPts.push(f.pos.clone().addScaledVector(f.right, 0.44).addScaledVector(f.up, 0.08));
  }
  const spineCurve = new THREE.CatmullRomCurve3(spinePts, true);
  const leftRailCurve = new THREE.CatmullRomCurve3(leftRailPts, true);
  const rightRailCurve = new THREE.CatmullRomCurve3(rightRailPts, true);

  const spineMat = makeStdMat('#394558', 0.32, 0.85, { map: brushed });
  const railMat = makeStdMat('#ff4b3e', 0.24, 0.65);

  const spineMesh = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 150, 0.17, 7, true), spineMat);
  spineMesh.castShadow = true;
  spineMesh.receiveShadow = true;
  root.add(spineMesh);

  const leftRailMesh = new THREE.Mesh(new THREE.TubeGeometry(leftRailCurve, 150, 0.075, 6, true), railMat);
  leftRailMesh.castShadow = false;
  root.add(leftRailMesh);

  const rightRailMesh = new THREE.Mesh(new THREE.TubeGeometry(rightRailCurve, 150, 0.075, 6, true), railMat);
  rightRailMesh.castShadow = false;
  root.add(rightRailMesh);

  // Cross-ties along track (InstancedMesh)
  const TIE_COUNT = 110;
  const tieGeo = new THREE.BoxGeometry(0.96, 0.09, 0.14);
  const tieInst = new THREE.InstancedMesh(tieGeo, spineMat, TIE_COUNT);
  const ledGeo = new THREE.BoxGeometry(0.18, 0.12, 0.18);
  const ledMat = makeGlowMat(ctx, '#22d3c5', 0.5, 2.2, 2.5, 0, 0.25);
  const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, Math.floor(TIE_COUNT / 2));

  const m4 = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  let ledIdx = 0;
  for (let i = 0; i < TIE_COUNT; i++) {
    const f = sampleTrackFrame(i / TIE_COUNT);
    basis.makeBasis(f.right, f.up, f.tan);
    m4.copy(basis).setPosition(f.pos.clone().addScaledVector(f.up, -0.06));
    tieInst.setMatrixAt(i, m4);
    if (i % 2 === 0 && ledIdx < ledInst.count) {
      m4.copy(basis).setPosition(f.pos.clone().addScaledVector(f.up, -0.35));
      ledInst.setMatrixAt(ledIdx++, m4);
    }
  }
  tieInst.instanceMatrix.needsUpdate = true;
  tieInst.castShadow = false;
  ledInst.instanceMatrix.needsUpdate = true;
  ledInst.castShadow = false;
  ledInst.receiveShadow = false;
  root.add(tieInst, ledInst);

  // Steel support columns + concrete footings
  const colMat = makeStdMat('#64748b', 0.36, 0.78, { map: brushed });
  const footMat = makeStdMat('#94a3b8', 0.85, 0.08);
  const SUPPORT_COUNT = 22;
  for (let i = 0; i < SUPPORT_COUNT; i++) {
    const u = (i + 0.35) / SUPPORT_COUNT;
    const f = sampleTrackFrame(u);
    const p = f.pos;
    // Skip columns right inside the boarding station deck
    if (p.z > 4.2 && p.x > -6.5 && p.x < 2.8) continue;
    const colTopY = Math.max(0.5, p.y - 0.32);
    const radius = p.y > 10 ? 0.24 : 0.18;
    addCylinder(root, radius * 0.88, radius, colTopY, 8, colMat, p.x, colTopY * 0.5, p.z, true, true);
    addCylinder(root, radius * 1.65, radius * 1.85, 0.35, 8, footMat, p.x, 0.18, p.z, false, true);
    // Diagonal brace on taller supports
    if (colTopY > 7.5) {
      const braceFoot = new THREE.Vector3(p.x * 0.88, 0.2, p.z * 0.88);
      const braceTop = new THREE.Vector3(p.x, colTopY * 0.65, p.z);
      addStrut(root, braceFoot, braceTop, 0.1, colMat, 6, false);
    }
  }

  // Boarding Station along front (+Z side, centered around x = -1.8, z = 5.7)
  const station = new THREE.Group();
  station.position.set(-1.8, 0, 5.7);
  root.add(station);

  const deckMat = makeStdMat('#a16d43', 0.72, 0.06, { map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.05 });
  const stationWallMat = makeStdMat('#1e293b', 0.5, 0.35);
  const canopyMat = makeStdMat('#ffffff', 0.55, 0.05, { map: stripe });

  // Raised timber boarding platform
  addBox(station, 9.2, 2.0, 3.6, stationWallMat, 0, 1.0, 0.15, true, true);
  addBox(station, 9.6, 0.2, 3.9, deckMat, 0, 2.05, 0.15, true, true);
  // Front entry stairs descending from platform to z = +2.0 (+7.7 world-local)
  for (let s = 0; s < 5; s++) {
    const sy = 0.2 + s * 0.38;
    const sz = 2.0 - s * 0.22;
    addBox(station, 3.4, 0.36, 0.4, deckMat, 1.8, sy, sz, false, true);
  }
  // 4 station corner pillars + peaked coastal canopy roof
  for (const px of [-4.4, 4.4]) {
    for (const pz of [-1.5, 1.75]) {
      addCylinder(station, 0.14, 0.16, 3.4, 8, colMat, px, 3.7, pz, true, true);
    }
  }
  addBox(station, 9.8, 0.32, 4.4, canopyMat, 0, 5.45, 0.15, true, true);
  addBox(station, 9.9, 0.14, 0.18, railGlow, 0, 5.28, 2.32, false, false);
  addBox(station, 9.9, 0.14, 0.18, ledMat, 0, 5.62, 2.32, false, false);

  // Backlit "CRIMSON VORTEX" neon marquee mounted above station front
  const marquee = createSignBoard(
    ctx,
    'CRIMSON VORTEX',
    'LOOPING COASTER',
    '#1a0b0e',
    '#ef4444',
    6.4,
    1.55
  );
  marquee.position.set(0, 6.45, 2.15);
  station.add(marquee);

  // Precompute physics-flavored energy-conserving time -> arc-length lookup (18s loop)
  const CYCLE_SECONDS = 18.0;
  const TABLE_N = 256;
  const uTable = new Float32Array(TABLE_N + 1);
  const speedTable = new Float32Array(TABLE_N + 1);
  {
    const maxY = 16.2;
    const dtStep = 1 / TABLE_N;
    const rawSpeeds: number[] = [];
    let totalTime = 0;
    const uStep = 1 / TABLE_N;
    for (let i = 0; i < TABLE_N; i++) {
      const u = i * uStep;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      // Lift hill: climbing east (x > 4 && t.y > 0.15) => steady mechanical chain lift speed
      let spd: number;
      if (p.x > 4.5 && t.y > 0.12) {
        spd = 0.032; // slow dramatic chain lift climb
      } else if (p.z > 4.6 && p.y < 3.1) {
        spd = 0.044; // smooth station glide
      } else {
        // Gravity energy conservation: faster in valleys, airtime float on crests
        const dropH = Math.max(0.4, maxY - p.y);
        spd = 0.036 + Math.sqrt(dropH) * 0.025;
      }
      rawSpeeds.push(spd);
      totalTime += uStep / spd;
    }
    // Resample uniformly in normalized cycle time [0..1]
    const cumTime: number[] = [0];
    let acc = 0;
    for (let i = 0; i < TABLE_N; i++) {
      acc += (uStep / rawSpeeds[i]) / totalTime;
      cumTime.push(acc);
    }
    let seg = 0;
    for (let k = 0; k <= TABLE_N; k++) {
      const targetT = k * dtStep;
      while (seg < TABLE_N - 1 && cumTime[seg + 1] < targetT) seg++;
      const t0 = cumTime[seg];
      const t1 = cumTime[seg + 1];
      const frac = t1 > t0 ? (targetT - t0) / (t1 - t0) : 0;
      uTable[k] = (seg + frac) * uStep;
      speedTable[k] = rawSpeeds[Math.min(seg, TABLE_N - 1)];
    }
  }

  const getTrainLeadU = (elapsed: number): { u: number; speedNorm: number } => {
    const phase = ((elapsed % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS / CYCLE_SECONDS;
    const fIdx = phase * TABLE_N;
    const i0 = Math.floor(fIdx) % TABLE_N;
    const i1 = (i0 + 1) % TABLE_N;
    const frac = fIdx - Math.floor(fIdx);
    const u0 = uTable[i0];
    let u1 = uTable[i1];
    if (u1 < u0) u1 += 1;
    const u = (u0 + (u1 - u0) * frac) % 1;
    const rawSpd = THREE.MathUtils.lerp(speedTable[i0], speedTable[i1], frac);
    const speedNorm = THREE.MathUtils.clamp((rawSpd - 0.03) / 0.095, 0.08, 1.0);
    return { u, speedNorm };
  };

  // Build 4-car sleek coaster train
  const CAR_COUNT = 4;
  const CAR_U_SPACING = 0.0245;
  const cars: THREE.Group[] = [];
  const carBodyMat = makeStdMat('#ff5733', 0.2, 0.65);
  const carAccentMat = makeStdMat('#0f172a', 0.35, 0.55);
  const carTrimGlow = makeGlowMat(ctx, '#22d3c5', 0.7, 2.3);
  const headlightMat = makeGlowMat(ctx, '#fffbeb', 1.2, 3.0);
  const taillightMat = makeGlowMat(ctx, '#ff2a4b', 0.9, 2.6);

  for (let c = 0; c < CAR_COUNT; c++) {
    const car = new THREE.Group();
    // Chassis + sleek sculpted shell
    addBox(car, 1.12, 0.42, 1.85, carBodyMat, 0, 0.32, 0, true, true);
    addBox(car, 0.96, 0.28, 1.2, carAccentMat, 0, 0.56, -0.1, true, true);
    // Side neon stripes
    addBox(car, 0.05, 0.1, 1.65, carTrimGlow, 0.58, 0.36, 0, false, false);
    addBox(car, 0.05, 0.1, 1.65, carTrimGlow, -0.58, 0.36, 0, false, false);
    // Safety lap bar
    addBox(car, 0.88, 0.06, 0.06, colMat, 0, 0.74, 0.22, false, false);
    if (c === 0) {
      // Aerodynamic nose cone + twin headlights
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.75, 4), carBodyMat);
      nose.rotation.x = Math.PI / 2;
      nose.rotation.y = Math.PI / 4;
      nose.scale.set(1.15, 1.0, 0.55);
      nose.position.set(0, 0.3, 1.22);
      car.add(nose);
      addCylinder(car, 0.1, 0.1, 0.08, 8, headlightMat, -0.32, 0.34, 1.02, false, false).rotation.x = Math.PI / 2;
      addCylinder(car, 0.1, 0.1, 0.08, 8, headlightMat, 0.32, 0.34, 1.02, false, false).rotation.x = Math.PI / 2;
    }
    if (c === CAR_COUNT - 1) {
      addBox(car, 0.78, 0.12, 0.08, taillightMat, 0, 0.42, -0.95, false, false);
    }
    root.add(car);
    cars.push(car);
  }

  const tmpBasis = new THREE.Matrix4();
  const updateTrain = (elapsed: number) => {
    const { u: leadU } = getTrainLeadU(elapsed);
    for (let c = 0; c < CAR_COUNT; c++) {
      const carU = ((leadU - c * CAR_U_SPACING) % 1 + 1) % 1;
      const f = sampleTrackFrame(carU);
      const car = cars[c];
      car.position.copy(f.pos).addScaledVector(f.up, 0.14);
      // Local +Z of car points forward along tangent
      const left = f.right.clone().negate();
      tmpBasis.makeBasis(left, f.up, f.tan);
      car.quaternion.setFromRotationMatrix(tmpBasis);
    }
  };
  updateTrain(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const { u: leadU, speedNorm } = getTrainLeadU(elapsed);
    const carIdx = Math.abs(seatIndex) % CAR_COUNT;
    const carU = ((leadU - carIdx * CAR_U_SPACING) % 1 + 1) % 1;
    const f = sampleTrackFrame(carU);
    const ahead = sampleTrackFrame((carU + 0.045) % 1);

    const localEye = f.pos.clone().addScaledVector(f.up, 1.28).addScaledVector(f.tan, 0.15);
    const localLook = ahead.pos.clone().addScaledVector(ahead.up, 1.15);

    const left = f.right.clone().negate();
    const localRotMat = new THREE.Matrix4().makeBasis(left, f.up, f.tan);
    const localQuat = new THREE.Quaternion().setFromRotationMatrix(localRotMat);

    return {
      position: ctx.localToWorld(localEye),
      quaternion: ctx.worldQuat.clone().multiply(localQuat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => {
      updateTrain(elapsed);
    },
    getSeatTransform,
  };
}

// ============================================================================
// 2. FERRIS WHEEL — "SUNSET FERRIS WHEEL" (4x3 = 16m x 12m)
// ============================================================================
function buildFerrisWheel(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();
  const wood = textures.getBoardwalkTexture();
  const stripe = textures.getCarnivalStripeTexture('#ff9e3d', '#fffbeb');

  const HUB_Y = 12.2;
  const HUB_Z = -0.5;
  const WHEEL_R = 7.4;
  const GONDOLA_COUNT = 12;
  const OMEGA = 0.22; // gentle scenic revolution (~28.5s per full turn)

  // Raised boardwalk boarding platform
  const deckMat = makeStdMat('#b98657', 0.72, 0.05, { map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.04 });
  const steelMat = makeStdMat('#e2e8f0', 0.28, 0.82, { map: brushed });
  const darkSteelMat = makeStdMat('#1e293b', 0.38, 0.75);
  const goldMat = makeStdMat('#f59e0b', 0.24, 0.82);

  addBox(root, 15.2, 0.32, 11.2, darkSteelMat, 0, 0.16, 0, false, true);
  addBox(root, 14.6, 0.18, 10.6, deckMat, 0, 0.4, 0, false, true);

  // Boarding ramp & ticket canopy on front (+Z)
  addBox(root, 6.2, 1.0, 3.2, deckMat, 0, 0.9, 3.2, true, true);
  for (let s = 0; s < 4; s++) {
    addBox(root, 3.6, 0.24, 0.42, deckMat, 0, 0.4 + s * 0.24, 5.15 - s * 0.34, false, true);
  }
  // Ticket awning canopy over front boarding gate
  const canopyMat = makeStdMat('#ffffff', 0.5, 0.06, { map: stripe });
  addCylinder(root, 0.1, 0.1, 2.8, 8, steelMat, -2.9, 2.8, 4.4, false, true);
  addCylinder(root, 0.1, 0.1, 2.8, 8, steelMat, 2.9, 2.8, 4.4, false, true);
  addBox(root, 6.5, 0.24, 2.2, canopyMat, 0, 4.25, 4.0, true, true);

  const sign = createSignBoard(ctx, 'SILICON BAY WHEEL', 'SKYLINE OBSERVATION', '#161b2e', '#ff9e3d', 5.2, 1.3);
  sign.position.set(0, 5.15, 4.85);
  root.add(sign);

  // Sturdy A-frame twin steel support towers straddling the wheel
  for (const sideZ of [-1.75, 1.75]) {
    const topPt = new THREE.Vector3(0, HUB_Y, HUB_Z + sideZ * 0.78);
    const leftFoot = new THREE.Vector3(-5.2, 0.45, HUB_Z + sideZ * 1.45);
    const rightFoot = new THREE.Vector3(5.2, 0.45, HUB_Z + sideZ * 1.45);
    addStrut(root, leftFoot, topPt, 0.24, steelMat, 8, true);
    addStrut(root, rightFoot, topPt, 0.24, steelMat, 8, true);
    // Cross-bracing horizontal beams on A-frame
    const midL = leftFoot.clone().lerp(topPt, 0.42);
    const midR = rightFoot.clone().lerp(topPt, 0.42);
    addStrut(root, midL, midR, 0.13, darkSteelMat, 6, false);
    // Concrete footings
    addCylinder(root, 0.45, 0.55, 0.45, 8, darkSteelMat, leftFoot.x, 0.55, leftFoot.z, false, true);
    addCylinder(root, 0.45, 0.55, 0.45, 8, darkSteelMat, rightFoot.x, 0.55, rightFoot.z, false, true);
  }
  // Main horizontal axle cylinder
  const axle = addCylinder(root, 0.42, 0.42, 3.3, 12, darkSteelMat, 0, HUB_Y, HUB_Z, true, true);
  axle.rotation.x = Math.PI / 2;

  // Rotating Wheel Hub Group
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, HUB_Y, HUB_Z);
  root.add(wheelGroup);

  const neonTeal = makeGlowMat(ctx, '#22d3c5', 0.65, 2.35, 1.8, 0, 0.15);
  const neonCoral = makeGlowMat(ctx, '#ff6b4a', 0.65, 2.35, 1.8, Math.PI, 0.15);
  const neonGold = makeGlowMat(ctx, '#fbbf24', 0.75, 2.5);

  // Double rim rings (front & back) + neon light rings
  for (const rz of [-0.72, 0.72]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R, 0.16, 10, 48), steelMat);
    outerRim.position.z = rz;
    outerRim.castShadow = true;
    wheelGroup.add(outerRim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R * 0.62, 0.1, 8, 36), steelMat);
    innerRim.position.z = rz;
    wheelGroup.add(innerRim);

    const glowOuter = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R + 0.18, 0.065, 8, 48), rz > 0 ? neonCoral : neonTeal);
    glowOuter.position.z = rz;
    wheelGroup.add(glowOuter);

    const glowInner = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R * 0.62, 0.055, 6, 36), rz > 0 ? neonTeal : neonGold);
    glowInner.position.z = rz;
    wheelGroup.add(glowInner);
  }

  // Central illuminated starburst medallion on both faces
  for (const rz of [-0.95, 0.95]) {
    const hubDisk = addCylinder(wheelGroup, 1.15, 1.15, 0.22, 16, goldMat, 0, 0, rz, false, false);
    hubDisk.rotation.x = Math.PI / 2;
    const starGlow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 8, 12), neonGold);
    starGlow.position.z = rz + Math.sign(rz) * 0.12;
    wheelGroup.add(starGlow);
  }

  // 12 Radial Illuminated Spokes + 12 Colorful Swinging Gondolas
  const gondolaPalette = ['#ff6b4a', '#22d3c5', '#fbbf24', '#38bdf8', '#fb7185', '#34d399'];
  const gondolas: THREE.Group[] = [];
  const spokeGlowMat = makeGlowMat(ctx, '#fde68a', 0.45, 1.75);
  const gondolaGlowMat = makeGlowMat(ctx, '#fffbeb', 0.4, 1.65);

  for (let i = 0; i < GONDOLA_COUNT; i++) {
    const angle = (i / GONDOLA_COUNT) * Math.PI * 2;
    const gx = Math.cos(angle) * WHEEL_R;
    const gy = Math.sin(angle) * WHEEL_R;

    // Front & back spokes (thin bars: no shadow cast)
    for (const rz of [-0.72, 0.72]) {
      addStrut(
        wheelGroup,
        new THREE.Vector3(0, 0, rz),
        new THREE.Vector3(gx, gy, rz),
        0.07,
        steelMat,
        6,
        false
      );
      addStrut(
        wheelGroup,
        new THREE.Vector3(Math.cos(angle) * 1.4, Math.sin(angle) * 1.4, rz + Math.sign(rz) * 0.08),
        new THREE.Vector3(Math.cos(angle) * (WHEEL_R - 0.3), Math.sin(angle) * (WHEEL_R - 0.3), rz + Math.sign(rz) * 0.08),
        0.035,
        spokeGlowMat,
        5,
        false
      );
    }

    // Horizontal crossbar axle between front & back rim
    const bar = addCylinder(wheelGroup, 0.07, 0.07, 1.56, 6, darkSteelMat, gx, gy, 0, false, false);
    bar.rotation.x = Math.PI / 2;

    // Swinging Gondola pivot
    const gondola = new THREE.Group();
    gondola.position.set(gx, gy, 0);
    const col = gondolaPalette[i % gondolaPalette.length];
    const cabinMat = makeStdMat(col, 0.28, 0.25);
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    });

    // Hanging yoke arms
    addBox(gondola, 0.1, 0.7, 0.1, darkSteelMat, 0, -0.35, -0.58, false, false);
    addBox(gondola, 0.1, 0.7, 0.1, darkSteelMat, 0, -0.35, 0.58, false, false);
    // Roof cap
    addCylinder(gondola, 0.85, 1.02, 0.2, 8, cabinMat, 0, -0.7, 0, true, true);
    // Cabin glass surround & lower tub
    addCylinder(gondola, 0.92, 0.88, 0.78, 8, glassMat, 0, -1.16, 0, false, false);
    addCylinder(gondola, 0.9, 0.72, 0.74, 8, cabinMat, 0, -1.86, 0, true, true);
    // Warm interior ceiling light strip
    addCylinder(gondola, 0.38, 0.38, 0.06, 8, gondolaGlowMat, 0, -0.82, 0, false, false);

    wheelGroup.add(gondola);
    gondolas.push(gondola);
  }

  const updateWheel = (elapsed: number) => {
    const wheelAngle = elapsed * OMEGA;
    wheelGroup.rotation.z = wheelAngle;
    for (let i = 0; i < GONDOLA_COUNT; i++) {
      // Counter-rotate so gondolas remain upright with delicate coastal breeze sway
      const sway = Math.sin(elapsed * 1.15 + i * 0.9) * 0.035;
      gondolas[i].rotation.z = -wheelAngle + sway;
    }
  };
  updateWheel(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % GONDOLA_COUNT;
    const wheelAngle = elapsed * OMEGA;
    const baseAngle = (idx / GONDOLA_COUNT) * Math.PI * 2 + wheelAngle;
    const gx = Math.cos(baseAngle) * WHEEL_R;
    const gy = HUB_Y + Math.sin(baseAngle) * WHEEL_R;

    // Rider eye sits inside cabin looking out toward +Z over the midway & sunset horizon
    const localEye = new THREE.Vector3(gx, gy - 1.28, HUB_Z + 0.15);
    const localLook = new THREE.Vector3(gx * 0.5, Math.max(2.0, gy - 3.0), HUB_Z + 18.0);
    const heightNorm = THREE.MathUtils.clamp((gy - 4.0) / (WHEEL_R * 2), 0, 1);

    return {
      position: ctx.localToWorld(localEye),
      quaternion: ctx.worldQuat.clone(),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm: 0.22 + heightNorm * 0.35,
    };
  };

  return {
    update: (_dt, elapsed) => updateWheel(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 3. CAROUSEL — "STARLIGHT CAROUSEL" (3x3 = 12m x 12m)
// ============================================================================
function buildCarousel(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const wood = textures.getBoardwalkTexture();
  const stripe = textures.getCarnivalStripeTexture('#ff6b4a', '#fffbeb');
  const brushed = textures.getBrushedMetalTexture();

  const OMEGA = 0.58;
  const HORSE_COUNT = 8;
  const HORSE_R = 3.55;

  const stoneMat = makeStdMat('#e7dfd3', 0.72, 0.06);
  const deckMat = makeStdMat('#9e6238', 0.45, 0.12, { map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.03 });
  const brassMat = makeStdMat('#fbbf24', 0.22, 0.88, { map: brushed });
  const mirrorMat = makeStdMat('#fef3c7', 0.12, 0.94);
  const roofMat = makeStdMat('#ffffff', 0.52, 0.06, { map: stripe });
  const creamMat = makeStdMat('#fff7ed', 0.45, 0.1);
  const coralMat = makeStdMat('#ff5e4d', 0.35, 0.2);

  // Stepped circular stone base
  addCylinder(root, 5.4, 5.65, 0.28, 24, stoneMat, 0, 0.14, 0, false, true);
  addCylinder(root, 5.0, 5.15, 0.22, 24, coralMat, 0, 0.39, 0, false, true);

  // Front entrance steps & arched sign at +Z
  addBox(root, 3.2, 0.24, 1.1, stoneMat, 0, 0.12, 5.35, false, true);
  const sign = createSignBoard(ctx, 'GRAND COLUMBIA', 'DOUBLE-DECKER CAROUSEL', '#241422', '#fbbf24', 4.2, 1.05);
  sign.position.set(0, 4.75, 5.05);
  root.add(sign);
  addCylinder(root, 0.09, 0.1, 4.5, 8, brassMat, -2.2, 2.35, 5.0, false, true);
  addCylinder(root, 0.09, 0.1, 4.5, 8, brassMat, 2.2, 2.35, 5.0, false, true);

  // Rotating Carousel Assembly
  const spinner = new THREE.Group();
  root.add(spinner);

  // Polished hardwood deck
  addCylinder(spinner, 4.82, 4.88, 0.18, 24, deckMat, 0, 0.56, 0, true, true);

  // Mirrored brass center column with illuminated flutes
  addCylinder(spinner, 1.15, 1.32, 3.9, 12, mirrorMat, 0, 2.55, 0, true, true);
  addCylinder(spinner, 1.38, 1.38, 0.25, 16, brassMat, 0, 0.78, 0, true, true);
  addCylinder(spinner, 1.35, 1.25, 0.3, 16, brassMat, 0, 4.42, 0, true, true);

  const fluteGlow = makeGlowMat(ctx, '#fde68a', 0.6, 2.1, 2.0, 0, 0.18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addBox(spinner, 0.08, 3.4, 0.08, fluteGlow, Math.cos(a) * 1.22, 2.55, Math.sin(a) * 1.22, false, false);
  }

  // Ornate Scalloped Striped Dome Roof
  addCylinder(spinner, 4.95, 5.05, 0.65, 24, creamMat, 0, 4.72, 0, true, true);
  const fasciaBand = new THREE.Mesh(new THREE.TorusGeometry(5.02, 0.09, 8, 32), brassMat);
  fasciaBand.rotation.x = Math.PI / 2;
  fasciaBand.position.y = 4.42;
  spinner.add(fasciaBand);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(5.15, 2.65, 24), roofMat);
  dome.position.y = 6.35;
  dome.castShadow = true;
  dome.receiveShadow = true;
  spinner.add(dome);

  // Golden finial spire
  addCylinder(spinner, 0.08, 0.32, 1.3, 10, brassMat, 0, 8.1, 0, true, false);
  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), makeGlowMat(ctx, '#fbbf24', 0.9, 2.8));
  finialOrb.position.y = 8.8;
  spinner.add(finialOrb);

  // Ring of 24 warm golden fairy bulbs around roof eave
  const bulbPts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    bulbPts.push(new THREE.Vector3(Math.cos(a) * 5.08, 4.65, Math.sin(a) * 5.08));
  }
  addBulbLine(spinner, ctx, bulbPts, 0.11, '#fde047', 0.75, 2.6, 3.0);

  // 8 Sculpted Stylized Horses on Brass Poles
  const horseCoats = ['#fff7ed', '#fcd34d', '#fda4af', '#e2e8f0', '#fdba74', '#99f6e4', '#fef08a', '#f8fafc'];
  const saddleColors = ['#ff5e4d', '#14b8a6', '#f59e0b', '#ec4899'];
  const horses: THREE.Group[] = [];

  for (let i = 0; i < HORSE_COUNT; i++) {
    const a = (i / HORSE_COUNT) * Math.PI * 2;
    const hx = Math.cos(a) * HORSE_R;
    const hz = Math.sin(a) * HORSE_R;

    // Vertical brass pole
    addCylinder(spinner, 0.055, 0.055, 3.9, 8, brassMat, hx, 2.55, hz, true, false);

    // Sculpted horse group oriented tangentially (facing direction of counter-clockwise/clockwise spin)
    const horse = new THREE.Group();
    horse.position.set(hx, 1.55, hz);
    // Tangent for positive rotation.y (spinning +Y): velocity is (cos(a + PI/2), 0, -sin(a + PI/2)) -> Wait:
    // For local point (cos a, 0, sin a) rotated by +theta around Y:
    // x' = cos(a)*cos(theta) + sin(a)*sin(theta) = cos(a - theta)
    // z' = -cos(a)*sin(theta) + sin(a)*cos(theta) = sin(a - theta)
    // So d/d(theta) at theta=0 is (+sin a, 0, -cos a)!
    horse.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));

    const coatMat = makeStdMat(horseCoats[i % horseCoats.length], 0.32, 0.12);
    const saddleMat = makeStdMat(saddleColors[i % saddleColors.length], 0.4, 0.15);

    // Body (capsule lying along local Z)
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.72, 6, 10), coatMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    horse.add(body);

    // Saddle
    addBox(horse, 0.6, 0.16, 0.44, saddleMat, 0, 0.25, -0.02, false, true);
    // Arched neck & head facing local +Z
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 5, 8), coatMat);
    neck.position.set(0, 0.34, 0.46);
    neck.rotation.x = 0.45;
    horse.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.42), coatMat);
    head.position.set(0, 0.54, 0.68);
    head.rotation.x = 0.25;
    horse.add(head);
    // Golden mane & flowing tail
    addBox(horse, 0.08, 0.45, 0.14, brassMat, 0, 0.38, 0.34, false, false);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 6), brassMat);
    tail.position.set(0, -0.05, -0.62);
    tail.rotation.x = -0.6;
    horse.add(tail);
    // 4 prancing legs
    for (const lx of [-0.14, 0.14]) {
      const fLeg = addCylinder(horse, 0.055, 0.045, 0.62, 6, coatMat, lx, -0.34, 0.32, false, false);
      fLeg.rotation.x = -0.35;
      const bLeg = addCylinder(horse, 0.055, 0.045, 0.62, 6, coatMat, lx, -0.36, -0.34, false, false);
      bLeg.rotation.x = 0.28;
    }

    spinner.add(horse);
    horses.push(horse);
  }

  const updateCarousel = (elapsed: number) => {
    spinner.rotation.y = elapsed * OMEGA;
    for (let i = 0; i < HORSE_COUNT; i++) {
      horses[i].position.y = 1.68 + Math.sin(elapsed * 2.4 + i * 0.9) * 0.34;
    }
  };
  updateCarousel(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % HORSE_COUNT;
    const baseA = (idx / HORSE_COUNT) * Math.PI * 2;
    const spin = elapsed * OMEGA;
    const bobY = 1.68 + Math.sin(elapsed * 2.4 + idx * 0.9) * 0.34;

    // Position in building-local space after spinner.rotation.y = spin
    const curA = baseA - spin;
    const lx = Math.cos(curA) * HORSE_R;
    const lz = Math.sin(curA) * HORSE_R;
    const tx = Math.sin(curA);
    const tz = -Math.cos(curA);

    const localEye = new THREE.Vector3(lx, bobY + 1.05, lz);
    const localLook = new THREE.Vector3(lx + tx * 10, bobY + 0.95, lz + tz * 10);
    const localYaw = Math.atan2(tx, tz);
    const localQuat = new THREE.Quaternion().setFromAxisAngle(UP, localYaw);

    return {
      position: ctx.localToWorld(localEye),
      quaternion: ctx.worldQuat.clone().multiply(localQuat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm: 0.28 + Math.abs(Math.cos(elapsed * 2.4 + idx * 0.9)) * 0.14,
    };
  };

  return {
    update: (_dt, elapsed) => updateCarousel(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 4. DROP TOWER — "SKY DROP TOWER" (3x3 = 12m x 12m, 25m tall)
// ============================================================================
function buildDropTower(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();
  const cobble = textures.getCobbleTexture();

  const TOWER_H = 24.4;
  const HALF_W = 1.05;
  const CYCLE = 14.0;
  const MIN_Y = 1.85;
  const MAX_Y = 21.8;

  const baseMat = makeStdMat('#334155', 0.65, 0.2, { map: cobble.map });
  const steelMat = makeStdMat('#cbd5e1', 0.3, 0.85, { map: brushed });
  const darkSteelMat = makeStdMat('#1e293b', 0.38, 0.78);
  const accentMat = makeStdMat('#ff5e4d', 0.28, 0.55);

  // Hexagonal plaza deck
  addCylinder(root, 5.4, 5.6, 0.36, 8, baseMat, 0, 0.18, 0, false, true);
  addCylinder(root, 3.6, 3.8, 0.22, 8, darkSteelMat, 0, 0.45, 0, false, true);

  // Front entrance arch + "SKYFALL PLUNGE" sign at +Z
  addCylinder(root, 0.12, 0.14, 3.8, 8, steelMat, -2.3, 2.0, 4.9, false, true);
  addCylinder(root, 0.12, 0.14, 3.8, 8, steelMat, 2.3, 2.0, 4.9, false, true);
  const sign = createSignBoard(ctx, 'SKYFALL PLUNGE', '224FT FREEFALL TOWER', '#0d1b2a', '#22d3c5', 4.8, 1.15);
  sign.position.set(0, 4.3, 4.95);
  root.add(sign);

  // 25m Open-Truss Steel Tower (4 vertical corner columns + horizontal collars + diagonal braces)
  const corners: Array<[number, number]> = [
    [-HALF_W, -HALF_W],
    [HALF_W, -HALF_W],
    [HALF_W, HALF_W],
    [-HALF_W, HALF_W],
  ];
  for (const [cx, cz] of corners) {
    addCylinder(root, 0.18, 0.22, TOWER_H, 8, steelMat, cx, TOWER_H * 0.5 + 0.4, cz, true, true);
  }
  // Vertical glowing LED chase strips along all 4 sides
  const chaseMats: THREE.MeshStandardMaterial[] = [];
  const SEGMENTS = 10;
  const segH = TOWER_H / SEGMENTS;
  for (let s = 0; s < SEGMENTS; s++) {
    const y0 = 0.5 + s * segH;
    const y1 = y0 + segH;
    const segGlow = makeGlowMat(ctx, s % 2 === 0 ? '#22d3c5' : '#ff6b4a', 0.45, 2.3, 3.8, s * 0.65, 0.45);
    chaseMats.push(segGlow);

    for (let c = 0; c < 4; c++) {
      const [xA, zA] = corners[c];
      const [xB, zB] = corners[(c + 1) % 4];
      // Horizontal truss ring (thin bar: no shadow cast)
      addStrut(root, new THREE.Vector3(xA, y1, zA), new THREE.Vector3(xB, y1, zB), 0.08, darkSteelMat, 6, false);
      // Alternating diagonal brace
      if ((s + c) % 2 === 0) {
        addStrut(root, new THREE.Vector3(xA, y0, zA), new THREE.Vector3(xB, y1, zB), 0.06, darkSteelMat, 5, false);
      } else {
        addStrut(root, new THREE.Vector3(xB, y0, zB), new THREE.Vector3(xA, y1, zA), 0.06, darkSteelMat, 5, false);
      }
    }
    // Vertical LED bars centered on each face
    addBox(root, 0.14, segH * 0.72, 0.1, segGlow, 0, (y0 + y1) * 0.5, HALF_W + 0.06, false, false);
    addBox(root, 0.14, segH * 0.72, 0.1, segGlow, 0, (y0 + y1) * 0.5, -HALF_W - 0.06, false, false);
    addBox(root, 0.1, segH * 0.72, 0.14, segGlow, HALF_W + 0.06, (y0 + y1) * 0.5, 0, false, false);
    addBox(root, 0.1, segH * 0.72, 0.14, segGlow, -HALF_W - 0.06, (y0 + y1) * 0.5, 0, false, false);
  }

  // Summit Machinery Crown + Flashing Red Aviation Beacon
  addCylinder(root, 1.9, 1.55, 1.0, 8, darkSteelMat, 0, TOWER_H + 0.85, 0, true, true);
  addCylinder(root, 0.08, 0.18, 1.35, 8, steelMat, 0, TOWER_H + 1.95, 0, false, false);
  const beaconMat = makeGlowMat(ctx, '#ff2442', 1.1, 3.2, 5.2, 0, 0.65);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), beaconMat);
  beacon.position.y = TOWER_H + 2.7;
  root.add(beacon);

  // Circular Multi-Seat Passenger Gondola Ring
  const gondola = new THREE.Group();
  gondola.position.y = MIN_Y;
  root.add(gondola);

  const ringTor = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.34, 10, 24), darkSteelMat);
  ringTor.rotation.x = Math.PI / 2;
  ringTor.castShadow = true;
  gondola.add(ringTor);

  const gondolaGlow = makeGlowMat(ctx, '#38bdf8', 0.6, 2.2);
  const underRing = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.09, 8, 24), gondolaGlow);
  underRing.rotation.x = Math.PI / 2;
  underRing.position.y = -0.32;
  gondola.add(underRing);

  const SEAT_COUNT = 12;
  const seatMat = makeStdMat('#0f172a', 0.45, 0.25);
  for (let i = 0; i < SEAT_COUNT; i++) {
    // Seat 0 faces directly +Z (angle = 0 -> (0, 0, +R))
    const a = (i / SEAT_COUNT) * Math.PI * 2;
    const sx = Math.sin(a) * 2.58;
    const sz = Math.cos(a) * 2.58;
    const seat = new THREE.Group();
    seat.position.set(sx, 0, sz);
    seat.rotation.y = a;
    addBox(seat, 0.52, 0.72, 0.16, seatMat, 0, 0.24, -0.1, false, true);
    addBox(seat, 0.52, 0.14, 0.48, seatMat, 0, -0.08, 0.1, false, true);
    // Bright coral shoulder harness
    addBox(seat, 0.34, 0.44, 0.12, accentMat, 0, 0.32, 0.08, false, false);
    gondola.add(seat);
  }

  // Deterministic Drop Tower Kinematics (climb -> 2s suspense pause -> rapid freefall -> magnetic brake)
  const evalDropKinematics = (elapsed: number): { y: number; speedNorm: number } => {
    const t = ((elapsed % CYCLE) + CYCLE) % CYCLE;
    if (t < 2.0) {
      // Boarding pause at bottom
      return { y: MIN_Y, speedNorm: 0.05 };
    }
    if (t < 8.5) {
      // Steady climb (6.5s)
      const p = (t - 2.0) / 6.5;
      const smooth = p * p * (3 - 2 * p);
      return { y: THREE.MathUtils.lerp(MIN_Y, MAX_Y, smooth), speedNorm: 0.24 };
    }
    if (t < 10.5) {
      // Dramatic 2-second top pause (tiny anticipation vibration right before release)
      const shake = t > 10.15 ? Math.sin(t * 55) * 0.04 : 0;
      return { y: MAX_Y + shake, speedNorm: 0.48 };
    }
    if (t < 12.15) {
      // Exhilarating FREEFALL (1.65s quadratic gravity drop down to brake zone y = 5.4)
      const p = (t - 10.5) / 1.65;
      const dropY = MAX_Y - (MAX_Y - 5.4) * (p * p);
      return { y: dropY, speedNorm: THREE.MathUtils.clamp(0.55 + p * 0.45, 0.55, 1.0) };
    }
    // Smooth magnetic eddy-current braking (1.85s) from 5.4 down to MIN_Y
    const p = (t - 12.15) / 1.85;
    const easeOut = 1 - Math.pow(1 - p, 3);
    return { y: THREE.MathUtils.lerp(5.4, MIN_Y, easeOut), speedNorm: (1 - p) * 0.65 };
  };

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const { y, speedNorm } = evalDropKinematics(elapsed);
    const idx = Math.abs(seatIndex) % SEAT_COUNT;
    const a = (idx / SEAT_COUNT) * Math.PI * 2;
    const dirX = Math.sin(a);
    const dirZ = Math.cos(a);

    const localEye = new THREE.Vector3(dirX * 2.85, y + 0.62, dirZ * 2.85);
    // Look outward and subtly downward so the plummeting ground feels breathtaking!
    const localLook = new THREE.Vector3(dirX * 16.0, Math.max(1.2, y - 5.2), dirZ * 16.0);
    const localQuat = new THREE.Quaternion().setFromAxisAngle(UP, a);

    return {
      position: ctx.localToWorld(localEye),
      quaternion: ctx.worldQuat.clone().multiply(localQuat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => {
      const { y } = evalDropKinematics(elapsed);
      gondola.position.y = y;
    },
    getSeatTransform,
  };
}

// ============================================================================
// 5. SWING RIDE — "SOLAR WAVE SWINGER" (3x3 = 12m x 12m)
// ============================================================================
function buildSwingRide(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const stripe = textures.getCarnivalStripeTexture('#38bdf8', '#fffbeb');
  const brushed = textures.getBrushedMetalTexture();

  const CROWN_Y = 9.9;
  const CROWN_R = 3.35;
  const CHAIN_LEN = 4.6;
  const CHAIR_COUNT = 10;
  const SPIN_OMEGA = 1.28;
  const TILT_OMEGA = 0.42;
  const TILT_AMP = 0.16;
  const FLARE_ANGLE = 0.58; // ~33 degrees centrifugal outward flare

  const stoneMat = makeStdMat('#e2e8f0', 0.65, 0.1);
  const spireMat = makeStdMat('#0284c7', 0.28, 0.55, { map: brushed });
  const goldMat = makeStdMat('#fbbf24', 0.22, 0.85, { map: brushed });
  const crownMat = makeStdMat('#ffffff', 0.45, 0.08, { map: stripe });
  const chainMat = makeStdMat('#cbd5e1', 0.3, 0.88);
  const perimeterGlow = makeGlowMat(ctx, '#38bdf8', 0.55, 2.1);

  // Circular terraced deck + glowing rim
  addCylinder(root, 5.2, 5.45, 0.34, 24, stoneMat, 0, 0.17, 0, false, true);
  const deckRing = new THREE.Mesh(new THREE.TorusGeometry(5.25, 0.07, 8, 36), perimeterGlow);
  deckRing.rotation.x = Math.PI / 2;
  deckRing.position.y = 0.35;
  root.add(deckRing);

  // Entrance sign at +Z
  addCylinder(root, 0.09, 0.1, 3.6, 8, goldMat, -2.1, 1.95, 5.0, false, true);
  addCylinder(root, 0.09, 0.1, 3.6, 8, goldMat, 2.1, 1.95, 5.0, false, true);
  const sign = createSignBoard(ctx, 'FIESTA SWINGS', 'WAVE SWINGER', '#0c1e35', '#38bdf8', 4.6, 1.05);
  sign.position.set(0, 4.1, 5.05);
  root.add(sign);

  // Sculpted Central Ornate Spire
  addCylinder(root, 1.45, 2.15, 1.6, 16, spireMat, 0, 1.1, 0, true, true);
  addCylinder(root, 0.95, 1.38, 7.2, 16, spireMat, 0, 5.5, 0, true, true);
  addCylinder(root, 1.55, 1.55, 0.26, 16, goldMat, 0, 2.0, 0, false, true);
  addCylinder(root, 1.25, 1.15, 0.3, 16, goldMat, 0, 8.9, 0, false, true);
  // Uplight glow band on spire
  const spireRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 8, 24), makeGlowMat(ctx, '#fbbf24', 0.6, 2.2));
  spireRing.rotation.x = Math.PI / 2;
  spireRing.position.y = 5.5;
  root.add(spireRing);

  // Tilting + Spinning Umbrella Crown Hierarchy
  const tiltPivot = new THREE.Group();
  tiltPivot.position.set(0, CROWN_Y, 0);
  root.add(tiltPivot);

  const crownSpinner = new THREE.Group();
  tiltPivot.add(crownSpinner);

  // Ornate striped umbrella canopy
  addCylinder(crownSpinner, 3.65, 3.85, 0.62, 20, goldMat, 0, 0.05, 0, true, true);
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(3.95, 1.95, 20), crownMat);
  umbrella.position.y = 1.32;
  umbrella.castShadow = true;
  crownSpinner.add(umbrella);
  // Sunburst spire finial
  addCylinder(crownSpinner, 0.06, 0.25, 1.1, 8, goldMat, 0, 2.75, 0, false, false);
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), makeGlowMat(ctx, '#fbbf24', 0.95, 2.8));
  sunOrb.position.y = 3.35;
  crownSpinner.add(sunOrb);

  // Perimeter glowing bulbs around crown
  const crownBulbs: THREE.Vector3[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    crownBulbs.push(new THREE.Vector3(Math.cos(a) * 3.88, -0.05, Math.sin(a) * 3.88));
  }
  addBulbLine(crownSpinner, ctx, crownBulbs, 0.1, '#fde047', 0.75, 2.6, 3.4);

  // 10 Dangling Chain Swing Chairs
  const chairColors = ['#ff5e4d', '#fbbf24', '#22d3c5', '#fb7185', '#38bdf8'];
  const chairPivots: THREE.Group[] = [];

  for (let i = 0; i < CHAIR_COUNT; i++) {
    const a = (i / CHAIR_COUNT) * Math.PI * 2;
    const anchor = new THREE.Group();
    anchor.position.set(Math.cos(a) * CROWN_R, -0.22, Math.sin(a) * CROWN_R);
    // Align local +X radially outward and local +Z tangentially forward
    anchor.rotation.y = -a;

    const flarePivot = new THREE.Group();
    anchor.add(flarePivot);

    // Twin chains down to seat
    addCylinder(flarePivot, 0.022, 0.022, CHAIN_LEN, 5, chainMat, 0, -CHAIN_LEN * 0.5, -0.22, false, false);
    addCylinder(flarePivot, 0.022, 0.022, CHAIN_LEN, 5, chainMat, 0, -CHAIN_LEN * 0.5, 0.22, false, false);

    // Sculpted swing chair seat + backrest (small hanging parts: no shadow cast)
    const cMat = makeStdMat(chairColors[i % chairColors.length], 0.3, 0.25);
    addBox(flarePivot, 0.54, 0.1, 0.56, cMat, 0, -CHAIN_LEN, 0, false, true);
    addBox(flarePivot, 0.54, 0.52, 0.1, cMat, 0, -CHAIN_LEN + 0.26, -0.24, false, true);
    addBox(flarePivot, 0.56, 0.05, 0.05, goldMat, 0, -CHAIN_LEN + 0.34, 0.24, false, false);

    crownSpinner.add(anchor);
    chairPivots.push(flarePivot);
  }

  const evalTiltAndFlare = (elapsed: number) => {
    const tiltX = Math.sin(elapsed * TILT_OMEGA) * TILT_AMP;
    const tiltZ = Math.cos(elapsed * TILT_OMEGA) * TILT_AMP;
    const spin = elapsed * SPIN_OMEGA;
    const flare = FLARE_ANGLE + Math.sin(elapsed * 0.8) * 0.05;
    return { tiltX, tiltZ, spin, flare };
  };

  const updateSwing = (elapsed: number) => {
    const { tiltX, tiltZ, spin, flare } = evalTiltAndFlare(elapsed);
    tiltPivot.rotation.set(tiltX, 0, tiltZ);
    crownSpinner.rotation.y = spin;
    for (let i = 0; i < CHAIR_COUNT; i++) {
      // Positive rotation around local Z swings -Y leg outward along +X (radial outward!)
      chairPivots[i].rotation.z = flare + Math.sin(elapsed * 2.2 + i) * 0.03;
    }
  };
  updateSwing(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % CHAIR_COUNT;
    const { tiltX, tiltZ, spin, flare } = evalTiltAndFlare(elapsed);
    const a = (idx / CHAIR_COUNT) * Math.PI * 2;

    // Compose exact local transform matching tiltPivot -> crownSpinner -> anchor -> flarePivot
    const qTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, 0, tiltZ, 'XYZ'));
    const qSpin = new THREE.Quaternion().setFromAxisAngle(UP, spin);
    const qAnchor = new THREE.Quaternion().setFromAxisAngle(UP, -a);
    const qFlare = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), flare);

    const chairLocalPos = new THREE.Vector3(0, -CHAIN_LEN + 0.65, 0)
      .applyQuaternion(qFlare)
      .applyQuaternion(qAnchor)
      .add(new THREE.Vector3(Math.cos(a) * CROWN_R, -0.22, Math.sin(a) * CROWN_R))
      .applyQuaternion(qSpin)
      .applyQuaternion(qTilt)
      .add(new THREE.Vector3(0, CROWN_Y, 0));

    // Forward tangent direction (note positive spin moves chair along local -Z of anchor! Let's check:
    // anchor at (cos a, 0, sin a) rotated by spin moves toward (sin a, 0, -cos a);
    // anchor's local +Z rotated by -a is (-sin a, 0, cos a), so local -Z is (+sin a, 0, -cos a)!)
    const chairTotalQuat = qTilt.clone().multiply(qSpin).multiply(qAnchor).multiply(qFlare);
    const forwardLocal = new THREE.Vector3(0, -0.1, -1).applyQuaternion(chairTotalQuat).normalize();
    const lookLocal = chairLocalPos.clone().addScaledVector(forwardLocal, 14);

    // Build upright-aligned quaternion facing forwardLocal
    const lookMat = new THREE.Matrix4().lookAt(lookLocal, chairLocalPos, UP);
    const localSeatQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);

    return {
      position: ctx.localToWorld(chairLocalPos),
      quaternion: ctx.worldQuat.clone().multiply(localSeatQuat),
      lookTarget: ctx.localToWorld(lookLocal),
      speedNorm: 0.68 + Math.sin(elapsed * 0.8) * 0.12,
    };
  };

  return {
    update: (_dt, elapsed) => updateSwing(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 6. BURGER STALL — "VICE BURGER & FRIES" (2x2 = 8m x 8m)
// ============================================================================
function buildBurgerStall(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const checker = textures.getCheckerTexture('#1e293b', '#f8fafc');
  const stripe = textures.getCarnivalStripeTexture('#f97316', '#fff7ed');
  const cobble = textures.getCobbleTexture();

  // Raised coastal patio pad
  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#d6cbbd', 0.82, 0.05, { map: cobble.map }), 0, 0.08, 0, false, true);

  const wallMat = makeStdMat('#fff7ed', 0.55, 0.08);
  const trimMat = makeStdMat('#f97316', 0.32, 0.25);
  const chromeMat = makeStdMat('#e2e8f0', 0.18, 0.9);
  const checkerMat = makeStdMat('#ffffff', 0.45, 0.08, { map: checker });
  const awningMat = makeStdMat('#ffffff', 0.55, 0.05, { map: stripe });

  // Kiosk back & side enclosure
  addBox(root, 5.6, 3.1, 0.32, wallMat, 0, 1.7, -2.15, true, true);
  addBox(root, 0.32, 3.1, 3.8, wallMat, -2.65, 1.7, -0.35, true, true);
  addBox(root, 0.32, 3.1, 3.8, wallMat, 2.65, 1.7, -0.35, true, true);
  // Roof slab
  addBox(root, 6.2, 0.38, 4.6, trimMat, 0, 3.4, -0.25, true, true);

  // Checkered front serving counter + chrome countertop
  addBox(root, 5.4, 1.08, 0.95, checkerMat, 0, 0.7, 1.35, true, true);
  addBox(root, 5.6, 0.12, 1.18, chromeMat, 0, 1.28, 1.4, true, true);
  // Under-counter warm LED strip
  addBox(root, 5.3, 0.07, 0.08, makeGlowMat(ctx, '#fb923c', 0.6, 2.2), 0, 1.18, 1.88, false, false);

  // Counter props: cash register & menu tray
  addBox(root, 0.52, 0.36, 0.42, makeStdMat('#334155', 0.35, 0.6), -1.4, 1.5, 1.35, false, true);
  addBox(root, 0.55, 0.04, 0.4, makeStdMat('#f97316', 0.4, 0.1), 0.9, 1.36, 1.4, false, true);

  // Illuminated interior menu board + stainless grill hood
  const menuBoard = createSignBoard(ctx, 'SMASH MENU', 'BURGER $12 • FRIES $8', '#1f1612', '#fbbf24', 3.4, 1.0);
  menuBoard.position.set(0, 2.35, -1.94);
  root.add(menuBoard);

  // Striped awning projecting over front counter + 2 warm hanging lamps
  const awning = addBox(root, 6.0, 0.14, 1.9, awningMat, 0, 3.18, 2.25, true, true);
  awning.rotation.x = 0.24;
  const lampGlow = makeGlowMat(ctx, '#fde68a', 0.8, 2.6);
  for (const lx of [-1.4, 1.4]) {
    addCylinder(root, 0.02, 0.02, 0.45, 6, chromeMat, lx, 2.88, 1.65, false, false);
    addCylinder(root, 0.12, 0.24, 0.18, 10, trimMat, lx, 2.65, 1.65, false, false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lampGlow);
    bulb.position.set(lx, 2.54, 1.65);
    root.add(bulb);
  }

  // Giant 3D Rooftop Burger Sculpture (gently rotating!)
  const burgerSculpture = new THREE.Group();
  burgerSculpture.position.set(0, 4.35, -0.35);
  root.add(burgerSculpture);

  const bunMat = makeStdMat('#d97706', 0.55, 0.05);
  const pattyMat = makeStdMat('#5c2d16', 0.78, 0.04);
  const cheeseMat = makeStdMat('#facc15', 0.35, 0.08);
  const lettuceMat = makeStdMat('#22c55e', 0.5, 0.05);
  const tomatoMat = makeStdMat('#ef4444', 0.32, 0.08);

  addCylinder(burgerSculpture, 1.15, 1.05, 0.34, 16, bunMat, 0, -0.42, 0, true, true);
  addCylinder(burgerSculpture, 1.18, 1.18, 0.28, 16, pattyMat, 0, -0.1, 0, true, true);
  const cheese = addBox(burgerSculpture, 1.85, 0.09, 1.85, cheeseMat, 0, 0.09, 0, false, true);
  cheese.rotation.y = Math.PI / 4;
  addCylinder(burgerSculpture, 1.24, 1.2, 0.12, 12, lettuceMat, 0, 0.2, 0, false, true);
  addCylinder(burgerSculpture, 1.05, 1.05, 0.12, 14, tomatoMat, 0, 0.32, 0, false, true);
  const topBun = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    bunMat
  );
  topBun.position.y = 0.36;
  topBun.scale.set(1, 0.65, 1);
  topBun.castShadow = true;
  burgerSculpture.add(topBun);
  // Sesame seeds
  const seedMat = makeStdMat('#fef3c7', 0.6, 0.02);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 0.45 + (i % 2) * 0.36;
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), seedMat);
    seed.position.set(Math.cos(a) * r, 0.88 - r * 0.22, Math.sin(a) * r);
    seed.scale.set(1.4, 0.5, 0.8);
    burgerSculpture.add(seed);
  }
  // Neon halo around burger
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.06, 8, 28), makeGlowMat(ctx, '#ff6b4a', 0.7, 2.5));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.58;
  burgerSculpture.add(halo);

  // Neon "VICE BURGER" marquee sign
  const sign = createSignBoard(ctx, 'VICE BURGER', 'SMASH • FRIES • SHAKES', '#1b1116', '#f97316', 4.6, 1.15);
  sign.position.set(0, 4.18, 2.08);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.15),
    update: (_dt, elapsed) => {
      burgerSculpture.rotation.y = elapsed * 0.55;
      burgerSculpture.position.y = 4.35 + Math.sin(elapsed * 2.0) * 0.08;
    },
  };
}

// ============================================================================
// 7. ICE CREAM STALL — "SUNSET GELATO & CHURROS" (2x2 = 8m x 8m)
// ============================================================================
function buildIceCreamStall(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const stripe = textures.getCarnivalStripeTexture('#fb7185', '#fff1f2');
  const cobble = textures.getCobbleTexture();

  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#e2d9d0', 0.8, 0.05, { map: cobble.map }), 0, 0.08, 0, false, true);

  const pastelWall = makeStdMat('#fff1f2', 0.45, 0.06);
  const coralPink = makeStdMat('#fb7185', 0.34, 0.15);
  const mintAccent = makeStdMat('#5eead4', 0.35, 0.12);
  const awningMat = makeStdMat('#ffffff', 0.5, 0.05, { map: stripe });

  // Enclosure & rounded decorative corner pillars
  addBox(root, 5.4, 3.0, 0.3, pastelWall, 0, 1.66, -2.1, true, true);
  addBox(root, 0.3, 3.0, 3.6, pastelWall, -2.55, 1.66, -0.35, true, true);
  addBox(root, 0.3, 3.0, 3.6, pastelWall, 2.55, 1.66, -0.35, true, true);
  for (const px of [-2.65, 2.65]) {
    addCylinder(root, 0.22, 0.22, 3.15, 10, coralPink, px, 1.7, 1.5, true, true);
  }
  addBox(root, 6.0, 0.36, 4.4, coralPink, 0, 3.35, -0.25, true, true);

  // Pastel counter + Glass Gelato Display Case
  addBox(root, 5.2, 0.92, 0.95, pastelWall, 0, 0.62, 1.32, true, true);
  addBox(root, 5.35, 0.1, 1.1, mintAccent, 0, 1.12, 1.35, true, true);
  // Gelato tubs inside display case
  const tubColors = ['#fb7185', '#fbbf24', '#86efac', '#fef3c7', '#c084fc'];
  for (let i = 0; i < 5; i++) {
    addBox(root, 0.58, 0.24, 0.48, makeStdMat(tubColors[i], 0.35, 0.05), -1.5 + i * 0.75, 1.28, 1.38, false, true);
  }
  // Translucent glass sneeze-guard box
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
  });
  addBox(root, 4.2, 0.52, 0.82, glassMat, 0, 1.44, 1.38, false, false);

  // Striped awning + draped warm string lights
  const awning = addBox(root, 5.9, 0.14, 1.85, awningMat, 0, 3.16, 2.18, true, true);
  awning.rotation.x = 0.24;
  const stringPts: THREE.Vector3[] = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x = THREE.MathUtils.lerp(-2.7, 2.7, t);
    const sag = Math.sin(t * Math.PI) * 0.22;
    stringPts.push(new THREE.Vector3(x, 2.9 - sag, 2.92));
  }
  addBulbLine(root, ctx, stringPts, 0.08, '#fde68a', 0.7, 2.4, 2.4);

  // Giant 3D Swirl Ice Cream Cone on the roof!
  const coneSculpture = new THREE.Group();
  coneSculpture.position.set(0, 4.65, -0.3);
  coneSculpture.rotation.z = -0.14;
  root.add(coneSculpture);

  const waffleMat = makeStdMat('#d99b52', 0.7, 0.04);
  const swirlPink = makeStdMat('#fb7185', 0.32, 0.08);
  const swirlCream = makeStdMat('#fff7ed', 0.3, 0.08);
  const swirlMango = makeStdMat('#fbbf24', 0.32, 0.08);

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.88, 2.1, 14), waffleMat);
  cone.rotation.x = Math.PI;
  cone.position.y = -0.25;
  cone.castShadow = true;
  coneSculpture.add(cone);

  const tiers: Array<[number, number, THREE.Material]> = [
    [0.86, 0.72, swirlPink],
    [0.68, 1.2, swirlCream],
    [0.48, 1.62, swirlMango],
    [0.26, 1.98, swirlPink],
  ];
  for (const [r, y, mat] of tiers) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, r * 0.42, 10, 18), mat);
    torus.rotation.x = Math.PI / 2;
    torus.position.y = y;
    torus.castShadow = true;
    coneSculpture.add(torus);
  }
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), makeGlowMat(ctx, '#f43f5e', 0.45, 1.7));
  cherry.position.set(0.05, 2.34, 0);
  coneSculpture.add(cherry);

  const sign = createSignBoard(ctx, 'SUNSET GELATO', 'CONES • CHURROS • SUNDAES', '#241320', '#fb7185', 4.6, 1.1);
  sign.position.set(0, 4.12, 2.02);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.15),
    update: (_dt, elapsed) => {
      coneSculpture.rotation.y = elapsed * 0.65;
    },
  };
}

// ============================================================================
// 8. JUICE BAR — "TIKI JUICE & BOBA" (2x2 = 8m x 8m)
// ============================================================================
function buildJuiceBar(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const wood = textures.getBoardwalkTexture();

  // Timber deck pad
  addBox(root, 7.4, 0.18, 7.4, makeStdMat('#b98657', 0.72, 0.05, { map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.04 }), 0, 0.09, 0, false, true);

  const bambooMat = makeStdMat('#ca8a04', 0.62, 0.06);
  const darkWoodMat = makeStdMat('#713f12', 0.7, 0.05);
  const thatchA = makeStdMat('#d4a359', 0.9, 0.02);
  const thatchB = makeStdMat('#b8873d', 0.92, 0.02);
  const tealGlow = makeGlowMat(ctx, '#14b8a6', 0.65, 2.3);
  const coralGlow = makeGlowMat(ctx, '#ff6b4a', 0.65, 2.2);

  // 4 Bamboo corner posts with segment rings
  const posts: Array<[number, number]> = [
    [-2.5, -2.0],
    [2.5, -2.0],
    [-2.5, 1.5],
    [2.5, 1.5],
  ];
  for (const [px, pz] of posts) {
    addCylinder(root, 0.15, 0.17, 3.3, 8, bambooMat, px, 1.75, pz, true, true);
    for (let y = 0.8; y <= 2.9; y += 0.7) {
      addCylinder(root, 0.18, 0.18, 0.06, 8, darkWoodMat, px, y, pz, false, false);
    }
  }

  // Back bamboo shelf wall + smoothie blenders
  addBox(root, 4.9, 2.5, 0.24, darkWoodMat, 0, 1.4, -2.0, true, true);
  addBox(root, 4.5, 0.1, 0.45, bambooMat, 0, 1.45, -1.72, false, true);
  const fruitColors = ['#f97316', '#facc15', '#ec4899', '#22c55e'];
  for (let i = 0; i < 4; i++) {
    addCylinder(root, 0.14, 0.12, 0.38, 8, makeStdMat(fruitColors[i], 0.3, 0.1), -1.35 + i * 0.9, 1.7, -1.72, false, false);
  }

  // Tiki Bar Counter with glowing teal countertop edge
  addBox(root, 5.2, 1.06, 0.95, darkWoodMat, 0, 0.7, 1.25, true, true);
  addBox(root, 5.45, 0.12, 1.2, bambooMat, 0, 1.28, 1.3, true, true);
  addBox(root, 5.38, 0.08, 0.08, tealGlow, 0, 1.2, 1.88, false, false);
  // Vertical bamboo slats on front of counter
  for (let x = -2.35; x <= 2.35; x += 0.36) {
    addCylinder(root, 0.06, 0.06, 1.02, 6, bambooMat, x, 0.7, 1.74, false, true);
  }

  // 3 Tropical bar stools in front of counter
  const stoolTops = ['#14b8a6', '#ff6b4a', '#fbbf24'];
  for (let i = 0; i < 3; i++) {
    const sx = -1.6 + i * 1.6;
    addCylinder(root, 0.06, 0.08, 0.72, 6, darkWoodMat, sx, 0.52, 2.38, false, true);
    addCylinder(root, 0.26, 0.24, 0.12, 10, makeStdMat(stoolTops[i], 0.4, 0.1), sx, 0.9, 2.38, false, true);
  }

  // Layered Tiered Thatch Canopy Roof
  const thatch1 = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.55, 8), thatchA);
  thatch1.position.set(0, 3.85, -0.2);
  thatch1.rotation.y = Math.PI / 8;
  thatch1.castShadow = true;
  root.add(thatch1);

  const thatch2 = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.3, 8), thatchB);
  thatch2.position.set(0, 4.55, -0.2);
  thatch2.rotation.y = Math.PI / 8;
  thatch2.castShadow = true;
  root.add(thatch2);

  // Rooftop glowing neon tropical smoothie cup + straw emblem
  const cupEmblem = new THREE.Group();
  cupEmblem.position.set(0, 5.55, -0.2);
  root.add(cupEmblem);
  addCylinder(cupEmblem, 0.48, 0.34, 0.92, 12, tealGlow, 0, 0.1, 0, false, false);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), coralGlow);
  lid.position.y = 0.56;
  cupEmblem.add(lid);
  const straw = addCylinder(cupEmblem, 0.05, 0.05, 0.85, 6, makeGlowMat(ctx, '#fde047', 0.8, 2.5), 0.14, 0.95, 0, false, false);
  straw.rotation.z = -0.24;

  const sign = createSignBoard(ctx, 'TIKI JUICE', 'SMOOTHIES • BOBA • COOLERS', '#0d2626', '#14b8a6', 4.4, 1.05);
  sign.position.set(0, 3.65, 2.1);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.18, 0.1),
    update: (_dt, elapsed) => {
      cupEmblem.rotation.y = elapsed * 0.7;
    },
  };
}

// ============================================================================
// 9. RING TOSS — "NEON RING TOSS" (2x2 = 8m x 8m)
// ============================================================================
function buildRingToss(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const stripe = textures.getCarnivalStripeTexture('#f43f5e', '#fff7ed');
  const cobble = textures.getCobbleTexture();

  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#cfc4b6', 0.82, 0.05, { map: cobble.map }), 0, 0.08, 0, false, true);

  const tentMat = makeStdMat('#ffffff', 0.52, 0.05, { map: stripe });
  const darkBase = makeStdMat('#1e293b', 0.5, 0.25);
  const redTrim = makeStdMat('#f43f5e', 0.35, 0.2);
  const goldMat = makeStdMat('#fbbf24', 0.25, 0.8);

  // Back wall & corner tent poles
  addBox(root, 5.5, 3.0, 0.25, darkBase, 0, 1.65, -2.2, true, true);
  for (const [px, pz] of [[-2.6, -2.1], [2.6, -2.1], [-2.6, 1.6], [2.6, 1.6]]) {
    addCylinder(root, 0.1, 0.1, 3.3, 8, goldMat, px, 1.75, pz, true, true);
  }
  // Peaked striped carnival pavilion roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.25, 4), tentMat);
  roof.position.set(0, 4.45, -0.25);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  root.add(roof);
  addCylinder(root, 0.04, 0.04, 0.85, 6, goldMat, 0, 5.85, -0.25, false, false);
  addBox(root, 0.55, 0.26, 0.04, redTrim, 0.28, 6.1, -0.25, false, false);

  // Front game counter lined with glowing neon toss rings
  addBox(root, 5.4, 1.04, 0.92, redTrim, 0, 0.68, 1.45, true, true);
  addBox(root, 5.6, 0.1, 1.1, makeStdMat('#fff7ed', 0.4, 0.1), 0, 1.24, 1.48, true, true);

  const ringColors = ['#22d3c5', '#fbbf24', '#f43f5e', '#38bdf8'];
  for (let i = 0; i < 6; i++) {
    const rMat = makeGlowMat(ctx, ringColors[i % ringColors.length], 0.65, 2.3);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16), rMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-1.9 + i * 0.76, 1.34 + (i % 2) * 0.06, 1.55);
    root.add(ring);
  }

  // Backlit Tiered Bottle Pyramid Stage inside booth
  addBox(root, 3.6, 0.75, 1.2, darkBase, 0, 0.55, -1.25, true, true);
  addBox(root, 3.4, 0.08, 1.0, makeGlowMat(ctx, '#fde047', 0.5, 1.8), 0, 0.96, -1.25, false, false);
  const bottleMat = makeGlowMat(ctx, '#22d3c5', 0.55, 2.1);
  const goldBottleMat = makeGlowMat(ctx, '#fbbf24', 0.85, 2.7);
  // Row 1 (5 bottles), Row 2 (4 bottles), Row 3 (3 bottles including gold bonus!)
  const rows = [
    { count: 5, y: 1.28, z: -0.98, mat: bottleMat },
    { count: 4, y: 1.56, z: -1.3, mat: bottleMat },
    { count: 3, y: 1.84, z: -1.58, mat: goldBottleMat },
  ];
  for (const row of rows) {
    addBox(root, 3.2, 0.25, 0.34, darkBase, 0, row.y - 0.36, row.z, false, true);
    for (let i = 0; i < row.count; i++) {
      const bx = (i - (row.count - 1) * 0.5) * 0.58;
      addCylinder(root, 0.06, 0.13, 0.44, 8, row.mat, bx, row.y, row.z, false, false);
    }
  }

  // Warm marquee bulb line + "RING TOSS" sign
  const bulbs: THREE.Vector3[] = [];
  for (let i = 0; i < 11; i++) {
    bulbs.push(new THREE.Vector3(-2.5 + i * 0.5, 3.35, 1.98));
  }
  addBulbLine(root, ctx, bulbs, 0.08, '#fde047', 0.75, 2.5, 3.2);

  const sign = createSignBoard(ctx, 'RING TOSS', 'WIN CARNIVAL TICKETS!', '#25101b', '#f43f5e', 4.6, 1.1);
  sign.position.set(0, 4.05, 2.02);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.32),
    update: () => {},
  };
}

// ============================================================================
// 10. BALLOON DART — "BALLOON POP BLITZ" (2x2 = 8m x 8m)
// ============================================================================
function buildBalloonDart(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const stripe = textures.getCarnivalStripeTexture('#14b8a6', '#fefce8');
  const cobble = textures.getCobbleTexture();

  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#cfc4b6', 0.82, 0.05, { map: cobble.map }), 0, 0.08, 0, false, true);

  const boothMat = makeStdMat('#0f766e', 0.45, 0.15);
  const corkMat = makeStdMat('#b07d4f', 0.88, 0.02);
  const awningMat = makeStdMat('#ffffff', 0.52, 0.05, { map: stripe });
  const frameMat = makeStdMat('#1e293b', 0.4, 0.5);

  // Back wall + side walls + peaked striped roof
  addBox(root, 5.6, 3.1, 0.3, boothMat, 0, 1.7, -2.2, true, true);
  addBox(root, 0.28, 3.1, 3.8, boothMat, -2.65, 1.7, -0.35, true, true);
  addBox(root, 0.28, 3.1, 3.8, boothMat, 2.65, 1.7, -0.35, true, true);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.15, 4), awningMat);
  roof.position.set(0, 4.35, -0.25);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  root.add(roof);

  // Large Corkboard Target Wall packed with 24 Glossy Balloons!
  addBox(root, 4.6, 2.35, 0.12, frameMat, 0, 1.85, -1.98, false, true);
  addBox(root, 4.35, 2.1, 0.12, corkMat, 0, 1.85, -1.92, false, true);

  const bColors = ['#ff5e4d', '#22d3c5', '#fbbf24', '#38bdf8', '#fb7185', '#a3e635'];
  const goldBalloonMat = makeGlowMat(ctx, '#fbbf24', 0.6, 2.0);
  const balloonMats = bColors.map((c) => makeStdMat(c, 0.16, 0.12));
  const balloonGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const balloons: THREE.Mesh[] = [];

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const isGold = (row === 1 && col === 2) || (row === 2 && col === 4) || (row === 0 && col === 5);
      const b = new THREE.Mesh(balloonGeo, isGold ? goldBalloonMat : balloonMats[(row * 3 + col) % balloonMats.length]);
      b.scale.set(0.95, 1.15, 0.85);
      b.position.set(-1.72 + col * 0.69, 1.12 + row * 0.48, -1.72);
      root.add(b);
      balloons.push(b);
    }
  }

  // Front Dart Counter + Dart Cups
  addBox(root, 5.4, 1.04, 0.92, boothMat, 0, 0.68, 1.45, true, true);
  addBox(root, 5.6, 0.1, 1.12, makeStdMat('#fefce8', 0.42, 0.08), 0, 1.24, 1.48, true, true);
  addBox(root, 5.3, 0.07, 0.08, makeGlowMat(ctx, '#22d3c5', 0.6, 2.2), 0, 1.16, 1.98, false, false);
  for (const dx of [-1.5, 0, 1.5]) {
    addCylinder(root, 0.11, 0.09, 0.22, 8, makeStdMat('#f43f5e', 0.4, 0.1), dx, 1.38, 1.55, false, false);
  }

  const sign = createSignBoard(ctx, 'BALLOON BLITZ', 'POP FOR 3X COMBOS!', '#0b2229', '#22d3c5', 4.6, 1.1);
  sign.position.set(0, 3.98, 2.02);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.25),
    update: (_dt, elapsed) => {
      for (let i = 0; i < balloons.length; i++) {
        balloons[i].position.z = -1.72 + Math.sin(elapsed * 2.6 + i * 0.8) * 0.04;
      }
    },
  };
}

// ============================================================================
// 11. SHOOTING GALLERY — "STARLIGHT GALLERY" (2x2 = 8m x 8m)
// ============================================================================
function buildShootingGallery(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const wood = textures.getBoardwalkTexture();
  const cobble = textures.getCobbleTexture();

  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#cfc4b6', 0.82, 0.05, { map: cobble.map }), 0, 0.08, 0, false, true);

  const navyMat = makeStdMat('#14213d', 0.42, 0.3);
  const goldMat = makeStdMat('#fbbf24', 0.24, 0.82);
  const woodMat = makeStdMat('#9a6338', 0.65, 0.08, { map: wood.map });
  const stageBackMat = makeStdMat('#0b1222', 0.6, 0.2);

  // Arcade booth structure
  addBox(root, 5.6, 3.25, 0.32, stageBackMat, 0, 1.78, -2.2, true, true);
  addBox(root, 0.3, 3.25, 3.85, navyMat, -2.65, 1.78, -0.35, true, true);
  addBox(root, 0.3, 3.25, 3.85, navyMat, 2.65, 1.78, -0.35, true, true);
  addBox(root, 6.2, 0.42, 4.5, navyMat, 0, 3.55, -0.25, true, true);
  addBox(root, 6.3, 0.1, 4.6, goldMat, 0, 3.34, -0.25, false, false);

  // Two Horizontal Target Rails with Animated Sliding Ducks & Spinning Stars!
  addBox(root, 4.8, 0.14, 0.2, goldMat, 0, 1.25, -1.6, false, true);
  addBox(root, 4.8, 0.14, 0.2, goldMat, 0, 2.25, -1.8, false, true);

  const duckMat = makeStdMat('#facc15', 0.35, 0.1);
  const beakMat = makeStdMat('#f97316', 0.4, 0.05);
  const starMat = makeGlowMat(ctx, '#38bdf8', 0.75, 2.5);
  const bullseyeMat = makeGlowMat(ctx, '#ff5e4d', 0.7, 2.3);

  const ducks: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const duck = new THREE.Group();
    addBox(duck, 0.44, 0.28, 0.14, duckMat, 0, 0.2, 0, false, false);
    addBox(duck, 0.2, 0.22, 0.14, duckMat, 0.18, 0.42, 0, false, false);
    addBox(duck, 0.16, 0.07, 0.09, beakMat, 0.33, 0.42, 0, false, false);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), bullseyeMat);
    dot.position.set(-0.04, 0.2, 0.08);
    duck.add(dot);
    duck.position.set(-1.8 + i * 1.2, 1.32, -1.55);
    root.add(duck);
    ducks.push(duck);
  }

  const stars: THREE.Mesh[] = [];
  const starGeo = new THREE.OctahedronGeometry(0.24, 0);
  for (let i = 0; i < 4; i++) {
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set(-1.8 + i * 1.2, 2.56, -1.72);
    root.add(star);
    stars.push(star);
  }

  // Front Blaster Counter with 3 mounted retro ray-blasters
  addBox(root, 5.4, 1.06, 0.95, woodMat, 0, 0.7, 1.45, true, true);
  addBox(root, 5.6, 0.12, 1.15, navyMat, 0, 1.26, 1.48, true, true);
  const blasterMat = makeStdMat('#e2e8f0', 0.25, 0.8);
  for (const bx of [-1.5, 0, 1.5]) {
    addCylinder(root, 0.05, 0.08, 0.24, 6, goldMat, bx, 1.42, 1.52, false, false);
    const barrel = addCylinder(root, 0.04, 0.05, 0.56, 6, blasterMat, bx, 1.54, 1.34, false, false);
    barrel.rotation.x = Math.PI / 2;
  }

  const bulbs: THREE.Vector3[] = [];
  for (let i = 0; i < 11; i++) {
    bulbs.push(new THREE.Vector3(-2.5 + i * 0.5, 3.55, 2.04));
  }
  addBulbLine(root, ctx, bulbs, 0.08, '#fbbf24', 0.8, 2.6, 3.6);

  const sign = createSignBoard(ctx, 'STARLIGHT GALLERY', 'TARGET ARCADE • WIN TICKETS', '#0e172a', '#fbbf24', 4.8, 1.12);
  sign.position.set(0, 4.3, 2.04);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.25),
    update: (_dt, elapsed) => {
      for (let i = 0; i < ducks.length; i++) {
        // Smooth wrap-around sliding motion along lower rail (-2.05 .. +2.05)
        const u = ((elapsed * 0.28 + i * 0.25) % 1);
        ducks[i].position.x = THREE.MathUtils.lerp(-2.0, 2.0, u);
        ducks[i].position.y = 1.32 + Math.sin(elapsed * 5.0 + i * 1.5) * 0.04;
      }
      for (let i = 0; i < stars.length; i++) {
        // Counter-direction sliding + spinning stars on upper rail
        const u = ((1 - ((elapsed * 0.34 + i * 0.25) % 1)) % 1);
        stars[i].position.x = THREE.MathUtils.lerp(-2.0, 2.0, u);
        stars[i].rotation.y = elapsed * 2.6 + i;
        stars[i].rotation.z = elapsed * 1.4;
      }
    },
  };
}

// ============================================================================
// 12. PRIZE BOOTH — "GRAND PRIZE EXCHANGE" (2x2 = 8m x 8m)
// ============================================================================
function buildPrizeBooth(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const stripe = textures.getCarnivalStripeTexture('#eab308', '#1e293b');
  const cobble = textures.getCobbleTexture();

  addBox(root, 7.4, 0.16, 7.4, makeStdMat('#dbd3c7', 0.78, 0.08, { map: cobble.map }), 0, 0.08, 0, false, true);

  const obsidianMat = makeStdMat('#111827', 0.35, 0.45);
  const goldMat = makeStdMat('#fbbf24', 0.2, 0.88);
  const canopyMat = makeStdMat('#ffffff', 0.48, 0.12, { map: stripe });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.32,
  });

  // Boutique enclosure + gold columns
  addBox(root, 5.6, 3.25, 0.3, obsidianMat, 0, 1.78, -2.2, true, true);
  addBox(root, 0.28, 3.25, 3.8, obsidianMat, -2.65, 1.78, -0.35, true, true);
  addBox(root, 0.28, 3.25, 3.8, obsidianMat, 2.65, 1.78, -0.35, true, true);
  for (const px of [-2.6, 2.6]) {
    addCylinder(root, 0.14, 0.16, 3.3, 10, goldMat, px, 1.8, 1.55, true, true);
  }
  addBox(root, 6.2, 0.42, 4.6, canopyMat, 0, 3.55, -0.2, true, true);

  // Illuminated Glass Prize Display Shelves behind counter
  addBox(root, 4.4, 0.08, 0.55, glassMat, 0, 1.5, -1.72, false, false);
  addBox(root, 4.4, 0.08, 0.55, glassMat, 0, 2.35, -1.72, false, false);
  const shelfGlow = makeGlowMat(ctx, '#fde047', 0.65, 2.2);
  addBox(root, 4.3, 0.05, 0.06, shelfGlow, 0, 2.88, -1.96, false, false);

  // Display Trophy 1: Gleaming Golden Crown (center upper shelf, spinning!)
  const crown = new THREE.Group();
  crown.position.set(0, 2.6, -1.68);
  addCylinder(crown, 0.34, 0.28, 0.24, 8, goldMat, 0, 0, 0, false, false);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), goldMat);
    spike.position.set(Math.cos(a) * 0.28, 0.2, Math.sin(a) * 0.28);
    crown.add(spike);
  }
  root.add(crown);

  // Display Trophy 2: Giant Cute Plush Bear (left shelf)
  const bear = new THREE.Group();
  bear.position.set(-1.45, 1.82, -1.68);
  const bearMat = makeStdMat('#d97706', 0.85, 0.02);
  const snoutMat = makeStdMat('#fef3c7', 0.8, 0.02);
  bear.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bearMat));
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bearMat);
  bHead.position.y = 0.42;
  bear.add(bHead);
  for (const ex of [-0.18, 0.18]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bearMat);
    ear.position.set(ex, 0.62, 0);
    bear.add(ear);
  }
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), snoutMat);
  snout.position.set(0, 0.38, 0.2);
  bear.add(snout);
  root.add(bear);

  // Display Trophy 3: Floating Glowing Star Balloons (right side)
  const floatingBalloons = new THREE.Group();
  floatingBalloons.position.set(1.55, 2.25, -1.45);
  const bGlow1 = makeGlowMat(ctx, '#ff6b4a', 0.65, 2.2);
  const bGlow2 = makeGlowMat(ctx, '#22d3c5', 0.65, 2.2);
  const star1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), bGlow1);
  star1.position.set(0, 0.28, 0);
  const star2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bGlow2);
  star2.position.set(0.32, 0.05, 0.18);
  floatingBalloons.add(star1, star2);
  root.add(floatingBalloons);

  // Front Counter
  addBox(root, 5.4, 1.06, 0.95, obsidianMat, 0, 0.7, 1.45, true, true);
  addBox(root, 5.6, 0.12, 1.12, goldMat, 0, 1.26, 1.48, true, true);
  addBox(root, 5.3, 0.07, 0.08, shelfGlow, 0, 1.15, 1.98, false, false);

  const sign = createSignBoard(ctx, 'PRIZE EXCHANGE', 'REDEEM CARNIVAL TICKETS', '#1a1508', '#fbbf24', 4.8, 1.15);
  sign.position.set(0, 4.35, 2.08);
  root.add(sign);

  return {
    vendorLocal: new THREE.Vector3(0, 0.16, 0.25),
    update: (_dt, elapsed) => {
      crown.rotation.y = elapsed * 1.1;
      floatingBalloons.position.y = 2.25 + Math.sin(elapsed * 2.2) * 0.14;
      floatingBalloons.rotation.y = Math.sin(elapsed * 1.1) * 0.25;
    },
  };
}

// ============================================================================
// 13-15. PATH TILES (1x1 = 4m x 4m, flush y = 0.03)
// ============================================================================
function buildPathTile(
  ctx: BuildContext,
  kind: 'path_cobble' | 'path_boardwalk' | 'path_neon_plaza'
): BuiltModelResult {
  const { root, textures } = ctx;
  const dummy = new THREE.Object3D();

  if (kind === 'path_cobble') {
    const { map, bumpMap } = textures.getCobbleTexture();
    const mat = makeStdMat('#e6ddd2', 0.85, 0.04, { map, bumpMap, bumpScale: 0.04 });
    const curbMat = makeStdMat('#c7baaa', 0.88, 0.04);
    addBox(root, 3.96, 0.06, 3.96, mat, 0, 0.03, 0, false, true);
    // Crisp subtle stone curb borders (4 edges batched into 1 InstancedMesh)
    const curbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), curbMat, 4);
    const edges: Array<[number, number, number, number, number, number]> = [
      [0, 0.035, 1.94, 4.0, 0.07, 0.12],
      [0, 0.035, -1.94, 4.0, 0.07, 0.12],
      [1.94, 0.035, 0, 0.12, 0.07, 3.76],
      [-1.94, 0.035, 0, 0.12, 0.07, 3.76],
    ];
    for (let i = 0; i < edges.length; i++) {
      const [x, y, z, sx, sy, sz] = edges[i];
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
    }
    curbInst.instanceMatrix.needsUpdate = true;
    curbInst.castShadow = false;
    curbInst.receiveShadow = true;
    root.add(curbInst);
    return { update: () => {} };
  }

  if (kind === 'path_boardwalk') {
    const { map, bumpMap } = textures.getBoardwalkTexture();
    const mat = makeStdMat('#d4a77b', 0.78, 0.04, { map, bumpMap, bumpScale: 0.05 });
    const trimMat = makeStdMat('#96633c', 0.82, 0.04);
    addBox(root, 3.96, 0.07, 3.96, mat, 0, 0.035, 0, false, true);
    const trimInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.0, 0.08, 0.14), trimMat, 2);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(0, 0.04, 1.93);
    dummy.updateMatrix();
    trimInst.setMatrixAt(0, dummy.matrix);
    dummy.position.set(0, 0.04, -1.93);
    dummy.updateMatrix();
    trimInst.setMatrixAt(1, dummy.matrix);
    trimInst.instanceMatrix.needsUpdate = true;
    trimInst.castShadow = false;
    trimInst.receiveShadow = true;
    root.add(trimInst);
    return { update: () => {} };
  }

  // path_neon_plaza
  const { map, emissiveMap } = textures.getNeonPlazaTexture();
  const plazaMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    map,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.12,
  });
  ctx.trackEmissive(plazaMat, 0.35, 1.35);
  addBox(root, 3.98, 0.06, 3.98, plazaMat, 0, 0.03, 0, false, true);

  // Recessed glowing teal border strips (4 LED edges batched into 1 InstancedMesh, castShadow = false)
  const ledStrip = makeGlowMat(ctx, '#22d3c5', 0.32, 1.75);
  const ledInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ledStrip, 4);
  const ledEdges: Array<[number, number, number, number, number, number]> = [
    [0, 0.036, 1.91, 3.84, 0.072, 0.07],
    [0, 0.036, -1.91, 3.84, 0.072, 0.07],
    [1.91, 0.036, 0, 0.07, 0.072, 3.84],
    [-1.91, 0.036, 0, 0.07, 0.072, 3.84],
  ];
  for (let i = 0; i < ledEdges.length; i++) {
    const [x, y, z, sx, sy, sz] = ledEdges[i];
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    ledInst.setMatrixAt(i, dummy.matrix);
  }
  ledInst.instanceMatrix.needsUpdate = true;
  ledInst.castShadow = false;
  ledInst.receiveShadow = false;
  root.add(ledInst);

  return { update: () => {} };
}

// ============================================================================
// 16. FOUNTAIN — "GRAND PLAZA FOUNTAIN" (2x2 = 8m x 8m)
// ============================================================================
function buildFountain(ctx: BuildContext): BuiltModelResult {
  const { root } = ctx;
  const marbleMat = makeStdMat('#f3efe8', 0.34, 0.08);
  const marbleTrim = makeStdMat('#e2dbd0', 0.42, 0.1);
  const goldMat = makeStdMat('#fbbf24', 0.22, 0.88);

  // Octagonal stepped marble basin
  addCylinder(root, 3.55, 3.72, 0.32, 12, marbleTrim, 0, 0.16, 0, false, true);
  // Hollow basin rim wall using torus + cylinder
  addCylinder(root, 3.25, 3.35, 0.72, 16, marbleMat, 0, 0.62, 0, true, true);
  const basinLip = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.22, 10, 24), marbleMat);
  basinLip.rotation.x = Math.PI / 2;
  basinLip.position.y = 0.96;
  basinLip.castShadow = true;
  basinLip.receiveShadow = true;
  root.add(basinLip);

  // Shimmering turquoise water surface
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: new THREE.Color('#0891b2'),
    emissiveIntensity: 0.22,
    roughness: 0.12,
    metalness: 0.28,
    transparent: true,
    opacity: 0.84,
  });
  ctx.trackEmissive(waterMat, 0.2, 0.85);
  const waterDisk = addCylinder(root, 3.12, 3.12, 0.08, 20, waterMat, 0, 0.88, 0, false, true);

  // Glowing underwater LED ring
  const underGlow = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.08, 8, 28),
    makeGlowMat(ctx, '#22d3c5', 0.6, 2.6, 1.8, 0, 0.2)
  );
  underGlow.rotation.x = Math.PI / 2;
  underGlow.position.y = 0.86;
  root.add(underGlow);

  // Tiered Central Marble Pedestal Bowls + Gilded Spout Finial
  addCylinder(root, 0.52, 0.78, 1.55, 12, marbleMat, 0, 1.45, 0, true, true);
  addCylinder(root, 1.72, 0.68, 0.42, 16, marbleMat, 0, 2.18, 0, true, true);
  addCylinder(root, 1.52, 1.52, 0.06, 16, waterMat, 0, 2.38, 0, false, true);

  addCylinder(root, 0.32, 0.45, 1.05, 12, marbleMat, 0, 2.82, 0, true, true);
  addCylinder(root, 0.92, 0.35, 0.32, 14, marbleMat, 0, 3.28, 0, true, true);
  addCylinder(root, 0.12, 0.22, 0.55, 10, goldMat, 0, 3.65, 0, true, false);

  // Animated Arcing Water Droplet Particles (InstancedMesh: 8 outer jets + 12 crown droplets)
  const DROP_COUNT = 40;
  const dropGeo = new THREE.SphereGeometry(0.085, 6, 6);
  const dropMat = makeGlowMat(ctx, '#a5f3fc', 0.55, 1.95);
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, DROP_COUNT);
  drops.castShadow = false;
  drops.receiveShadow = false;
  root.add(drops);

  const dummy = new THREE.Object3D();
  const updateDrops = (elapsed: number) => {
    waterDisk.position.y = 0.88 + Math.sin(elapsed * 2.4) * 0.018;
    for (let i = 0; i < DROP_COUNT; i++) {
      if (i < 16) {
        // Crown top plume arcing from y=3.9 into upper bowl (r ~ 1.1, y = 2.35)
        const jet = i % 8;
        const phase = ((elapsed * 1.15 + i * 0.17) % 1);
        const angle = (jet / 8) * Math.PI * 2 + elapsed * 0.15;
        const r = phase * 1.15;
        const y = 3.92 + 1.1 * phase - 2.65 * phase * phase;
        dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const sc = 0.7 + Math.sin(phase * Math.PI) * 0.55;
        dummy.scale.setScalar(sc);
      } else {
        // 8 lower perimeter jets arcing from rim (r=2.65, y=0.95) inward to middle bowl (r=1.2, y=2.3)
        const jet = i % 8;
        const phase = ((elapsed * 0.95 + (i - 16) * 0.14) % 1);
        const angle = (jet / 8) * Math.PI * 2;
        const r = THREE.MathUtils.lerp(2.75, 0.95, phase);
        const y = 0.95 + 2.85 * phase - 1.6 * phase * phase;
        dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const sc = 0.65 + Math.sin(phase * Math.PI) * 0.65;
        dummy.scale.setScalar(sc);
      }
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  updateDrops(0);

  return {
    update: (_dt, elapsed) => updateDrops(elapsed),
  };
}

// ============================================================================
// 17. PALM GROVE — "TROPICAL PALM CLUSTER" (1x1 = 4m x 4m)
// ============================================================================
function buildPalmGrove(ctx: BuildContext): BuiltModelResult {
  const { root } = ctx;
  const stoneMat = makeStdMat('#e2d9cd', 0.78, 0.05);
  const soilMat = makeStdMat('#452c1e', 0.95, 0.02);
  const trunkMat = makeStdMat('#8c6239', 0.85, 0.04);
  const frondMat = makeStdMat('#22a055', 0.62, 0.04, { side: THREE.DoubleSide });
  const bushMat = makeStdMat('#16803c', 0.75, 0.02);
  const flowerMat = makeStdMat('#ffffff', 0.5, 0.05);

  // Raised octagonal planter with dark mulch
  addCylinder(root, 1.48, 1.56, 0.46, 8, stoneMat, 0, 0.23, 0, true, true);
  addCylinder(root, 1.32, 1.32, 0.08, 8, soilMat, 0, 0.44, 0, false, true);

  // Lush flowers & groundcover shrubs (InstancedMeshes, castShadow = false)
  const dummy = new THREE.Object3D();
  const bushInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0), bushMat, 8);
  const flowerInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 6), flowerMat, 8);
  const flowerColors = ['#ff5e4d', '#fbbf24', '#f472b6', '#fb7185'].map((c) => new THREE.Color(c));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 0.82 + (i % 2) * 0.22;
    dummy.position.set(Math.cos(a) * r, 0.58, Math.sin(a) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.1, 0.75, 1.1);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(a) * (r + 0.14), 0.75, Math.sin(a) * (r + 0.14));
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    flowerInst.setColorAt(i, flowerColors[i % flowerColors.length]);
  }
  bushInst.instanceMatrix.needsUpdate = true;
  bushInst.castShadow = false;
  bushInst.receiveShadow = true;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.castShadow = false;
  flowerInst.receiveShadow = false;
  root.add(bushInst, flowerInst);

  // Warm ground uplight fixture inside planter
  addCylinder(root, 0.12, 0.14, 0.18, 8, makeStdMat('#1e293b', 0.4, 0.6), 0.05, 0.54, 0.45, false, false);
  const uplightLens = new THREE.Mesh(
    new THREE.CircleGeometry(0.1, 8),
    makeGlowMat(ctx, '#fde68a', 0.45, 2.5)
  );
  uplightLens.rotation.x = -Math.PI / 2;
  uplightLens.position.set(0.05, 0.64, 0.45);
  root.add(uplightLens);

  // Batched trunk segments across both curved palms (14 segments -> 1 InstancedMesh)
  const trunkMatrices: THREE.Matrix4[] = [];
  const blade1Geo = new THREE.BoxGeometry(0.56, 0.05, 1.35);
  const blade2Geo = new THREE.ConeGeometry(0.32, 1.45, 4);
  blade2Geo.scale(1.0, 1.0, 0.16);
  const nutGeo = new THREE.SphereGeometry(0.13, 6, 6);

  const crowns: Array<{ group: THREE.Group; phase: number }> = [];
  const createPalm = (baseX: number, baseZ: number, leanX: number, leanZ: number, height: number, phase: number) => {
    const segs = 7;
    let cx = baseX;
    let cy = 0.45;
    let cz = baseZ;
    const segPos = new THREE.Vector3();
    const segQuat = new THREE.Quaternion();
    const segScale = new THREE.Vector3();
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const nx = baseX + leanX * Math.pow(t1, 1.5);
      const ny = 0.45 + height * t1;
      const nz = baseZ + leanZ * Math.pow(t1, 1.5);
      const rMid = THREE.MathUtils.lerp(0.24, 0.12, (t0 + t1) * 0.5);
      const a = new THREE.Vector3(cx, cy, cz);
      const b = new THREE.Vector3(nx, ny, nz);
      const dir = b.clone().sub(a);
      const segLen = dir.length() * 1.06;
      segPos.copy(a).addScaledVector(dir, 0.5);
      segQuat.setFromUnitVectors(UP, dir.normalize());
      segScale.set(rMid, segLen, rMid);
      trunkMatrices.push(new THREE.Matrix4().compose(segPos, segQuat, segScale));
      cx = nx;
      cy = ny;
      cz = nz;
    }

    const crown = new THREE.Group();
    crown.position.set(cx, cy, cz);
    root.add(crown);
    crowns.push({ group: crown, phase });

    // Coconuts tucked under fronds (InstancedMesh, castShadow = false)
    const nutInst = new THREE.InstancedMesh(nutGeo, soilMat, 3);
    for (let k = 0; k < 3; k++) {
      const ca = (k / 3) * Math.PI * 2;
      dummy.position.set(Math.cos(ca) * 0.18, -0.14, Math.sin(ca) * 0.18);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      nutInst.setMatrixAt(k, dummy.matrix);
    }
    nutInst.instanceMatrix.needsUpdate = true;
    nutInst.castShadow = false;
    nutInst.receiveShadow = false;
    crown.add(nutInst);

    // 7 Arched Tropical Palm Fronds batched into 2 InstancedMeshes per crown
    const FRONDS = 7;
    const b1Inst = new THREE.InstancedMesh(blade1Geo, frondMat, FRONDS);
    const b2Inst = new THREE.InstancedMesh(blade2Geo, frondMat, FRONDS);
    const frondRotMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const outMat = new THREE.Matrix4();
    for (let f = 0; f < FRONDS; f++) {
      const fa = (f / FRONDS) * Math.PI * 2 + phase * 0.5;
      frondRotMat.makeRotationY(fa);

      dummy.position.set(0, 0.18, 0.72);
      dummy.rotation.set(-0.22, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      localMat.copy(dummy.matrix);
      outMat.multiplyMatrices(frondRotMat, localMat);
      b1Inst.setMatrixAt(f, outMat);

      dummy.position.set(0, -0.05, 1.82);
      dummy.rotation.set(Math.PI * 0.68, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      localMat.copy(dummy.matrix);
      outMat.multiplyMatrices(frondRotMat, localMat);
      b2Inst.setMatrixAt(f, outMat);
    }
    b1Inst.instanceMatrix.needsUpdate = true;
    b1Inst.castShadow = true;
    b1Inst.receiveShadow = false;
    b2Inst.instanceMatrix.needsUpdate = true;
    b2Inst.castShadow = false;
    b2Inst.receiveShadow = false;
    crown.add(b1Inst, b2Inst);
  };

  createPalm(-0.32, -0.22, -0.75, -0.45, 5.7, 0.0);
  createPalm(0.38, 0.25, 0.82, 0.52, 4.3, 1.8);

  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.92, 1.08, 1, 7),
    trunkMat,
    trunkMatrices.length
  );
  for (let i = 0; i < trunkMatrices.length; i++) {
    trunkInst.setMatrixAt(i, trunkMatrices[i]);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  root.add(trunkInst);

  return {
    update: (_dt, elapsed) => {
      for (const c of crowns) {
        c.group.rotation.z = Math.sin(elapsed * 1.35 + c.phase) * 0.065;
        c.group.rotation.x = Math.cos(elapsed * 1.1 + c.phase) * 0.05;
      }
    },
  };
}

// ============================================================================
// 18. BENCH & STREETLAMP (1x1 = 4m x 4m, walkable!)
// ============================================================================
function buildBenchLamp(ctx: BuildContext): BuiltModelResult {
  const { root } = ctx;
  const ironMat = makeStdMat('#1e293b', 0.38, 0.78);
  const teakMat = makeStdMat('#a16236', 0.65, 0.06);
  const brassMat = makeStdMat('#fbbf24', 0.28, 0.8);

  // Park Bench tucked cleanly at z = -0.85 facing +Z (small slats: no shadow cast)
  const bench = new THREE.Group();
  bench.position.set(-0.25, 0, -0.85);
  root.add(bench);

  // Cast-iron side frames
  for (const lx of [-0.78, 0.78]) {
    addBox(bench, 0.08, 0.45, 0.55, ironMat, lx, 0.22, 0, false, true);
    addBox(bench, 0.08, 0.55, 0.08, ironMat, lx, 0.68, -0.24, false, true);
    addBox(bench, 0.08, 0.06, 0.48, ironMat, lx, 0.64, 0, false, true);
  }
  // Teak seat & backrest slats
  for (let i = 0; i < 3; i++) {
    addBox(bench, 1.72, 0.05, 0.14, teakMat, 0, 0.46, -0.14 + i * 0.16, false, true);
    const backSlat = addBox(bench, 1.72, 0.12, 0.05, teakMat, 0, 0.62 + i * 0.15, -0.25 - i * 0.02, false, true);
    backSlat.rotation.x = -0.14;
  }

  // Ornate Wrought-Iron Coastal Streetlamp at (1.15, 0, -1.05)
  const lamp = new THREE.Group();
  lamp.position.set(1.15, 0, -1.05);
  root.add(lamp);

  addCylinder(lamp, 0.16, 0.24, 0.65, 8, ironMat, 0, 0.32, 0, true, true);
  addCylinder(lamp, 0.065, 0.095, 3.3, 8, ironMat, 0, 2.25, 0, true, true);
  addCylinder(lamp, 0.12, 0.12, 0.1, 8, brassMat, 0, 3.85, 0, false, false);
  // Curved swan-neck bracket arm reaching toward +Z
  addStrut(lamp, new THREE.Vector3(0, 3.85, 0), new THREE.Vector3(0, 4.18, 0.36), 0.04, ironMat, 6, false);
  addStrut(lamp, new THREE.Vector3(0, 4.18, 0.36), new THREE.Vector3(0, 3.92, 0.62), 0.04, ironMat, 6, false);

  // Glowing Lantern Globe + Cap
  const globeMat = makeGlowMat(ctx, '#fde68a', 0.65, 2.85);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), globeMat);
  globe.position.set(0, 3.72, 0.62);
  globe.castShadow = false;
  lamp.add(globe);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 8), ironMat);
  cap.position.set(0, 3.95, 0.62);
  cap.castShadow = false;
  lamp.add(cap);

  // Matching slatted park trash bin at (-1.35, 0, -0.9)
  addCylinder(root, 0.24, 0.21, 0.72, 10, teakMat, -1.35, 0.36, -0.9, false, true);
  addCylinder(root, 0.27, 0.27, 0.08, 10, ironMat, -1.35, 0.74, -0.9, false, true);

  return { update: () => {} };
}

// ============================================================================
// 19. NEON MIDWAY ARCH — "MIDWAY LIGHT ARCH" (2x1 = 8m x 4m, walkable!)
// ============================================================================
function buildArchNeon(ctx: BuildContext): BuiltModelResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();

  const stoneMat = makeStdMat('#e2dbd0', 0.72, 0.06);
  const steelMat = makeStdMat('#1e293b', 0.32, 0.82, { map: brushed });
  const coralGlow = makeGlowMat(ctx, '#ff6b4a', 0.7, 2.5);
  const tealGlow = makeGlowMat(ctx, '#22d3c5', 0.7, 2.5);

  // Dual Art-Deco Pillars at x = +-3.45 (leaving 6.2m wide clear walkable archway!)
  for (const px of [-3.45, 3.45]) {
    addBox(root, 0.92, 0.95, 0.92, stoneMat, px, 0.48, 0, true, true);
    addBox(root, 0.56, 3.45, 0.56, steelMat, px, 2.68, 0, true, true);
    addBox(root, 0.1, 3.0, 0.6, tealGlow, px + (px < 0 ? 0.28 : -0.28), 2.68, 0, false, false);
  }

  // Sweeping Overhead Steel Arch Truss spanning from x=-3.45 to x=+3.45 peaking at y=6.3
  const archPts: THREE.Vector3[] = [];
  const bulbPts: THREE.Vector3[] = [];
  const ARCH_SEGS = 24;
  for (let i = 0; i <= ARCH_SEGS; i++) {
    const t = i / ARCH_SEGS;
    const angle = Math.PI * (1 - t);
    const x = Math.cos(angle) * 3.45;
    const y = 4.2 + Math.sin(angle) * 2.05;
    archPts.push(new THREE.Vector3(x, y, 0));
    if (i > 1 && i < ARCH_SEGS - 1 && i % 2 === 0) {
      bulbPts.push(new THREE.Vector3(x, y - 0.28, 0.24));
      bulbPts.push(new THREE.Vector3(x, y - 0.28, -0.24));
    }
  }
  const archCurve = new THREE.CatmullRomCurve3(archPts);
  const archBeam = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 32, 0.22, 8, false), steelMat);
  archBeam.castShadow = true;
  root.add(archBeam);

  // Twin glowing neon tubes tracing the arch top & front
  const neonTopPts = archPts.map((p) => new THREE.Vector3(p.x, p.y + 0.24, 0));
  const neonTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neonTopPts), 32, 0.065, 6, false),
    coralGlow
  );
  root.add(neonTube);

  // Warm carnival marquee bulbs under the arch
  addBulbLine(root, ctx, bulbPts, 0.085, '#fde047', 0.8, 2.7, 3.2);

  // Double-sided glowing "MIDWAY" neon emblem at apex
  const emblem = createSignBoard(ctx, 'MIDWAY', 'SOLAR COAST BOARDWALK', '#161626', '#ff6b4a', 3.4, 0.98, true);
  emblem.position.set(0, 6.25, 0);
  root.add(emblem);

  return { update: () => {} };
}

// ============================================================================
// PUBLIC FACTORY: createBuildingInstance
// ============================================================================
export function createBuildingInstance(
  data: PlacedBuildingData,
  textures: TextureFactory
): AnimatedBuildingInstance {
  const item = CATALOG[data.typeId];
  const { w: widthCells, d: depthCells } = getRotatedFootprint(item.width, item.depth, data.rotation);
  const worldCenter = gridToWorldCenter(data.gx, data.gz, widthCells, depthCells);
  const yaw = getRotationYaw(data.rotation);
  const worldQuat = new THREE.Quaternion().setFromAxisAngle(UP, yaw);

  const root = new THREE.Group();
  root.name = `building_${data.typeId}_${data.uid}`;
  root.position.copy(worldCenter);
  root.rotation.y = yaw;

  const emissives: EmissiveHandle[] = [];
  const localToWorld = (local: THREE.Vector3): THREE.Vector3 => {
    return local.clone().applyQuaternion(worldQuat).add(worldCenter);
  };

  const ctx: BuildContext = {
    root,
    textures,
    emissives,
    worldCenter,
    yaw,
    worldQuat,
    localToWorld,
    trackEmissive: (mat, dayIntensity, nightIntensity, pulseSpeed, pulsePhase, pulseAmp) => {
      emissives.push({ mat, dayIntensity, nightIntensity, pulseSpeed, pulsePhase, pulseAmp });
      return mat;
    },
  };

  let built: BuiltModelResult;
  switch (data.typeId) {
    case 'gold_striker':
      built = buildGoldStriker(ctx);
      break;
    case 'flight_deck':
      built = buildFlightDeck(ctx);
      break;
    case 'railblazer':
      built = buildRailBlazer(ctx);
      break;
    case 'star_tower':
      built = buildStarTower(ctx);
      break;
    case 'roller_coaster':
      built = buildRollerCoaster(ctx);
      break;
    case 'ferris_wheel':
      built = buildFerrisWheel(ctx);
      break;
    case 'carousel':
      built = buildCarouselColumbia(ctx);
      break;
    case 'drop_tower':
      built = buildDropTower(ctx);
      break;
    case 'swing_ride':
      built = buildSwingRide(ctx);
      break;
    case 'burger_stall':
      built = buildBurgerStall(ctx);
      break;
    case 'icecream_stall':
      built = buildIceCreamStall(ctx);
      break;
    case 'juice_bar':
      built = buildJuiceBar(ctx);
      break;
    case 'ring_toss':
      built = buildRingToss(ctx);
      break;
    case 'balloon_dart':
      built = buildBalloonDart(ctx);
      break;
    case 'shooting_gallery':
      built = buildShootingGallery(ctx);
      break;
    case 'prize_booth':
      built = buildPrizeBooth(ctx);
      break;
    case 'path_cobble':
    case 'path_boardwalk':
    case 'path_neon_plaza':
      built = buildPathTile(ctx, data.typeId);
      break;
    case 'fountain':
      built = buildFountain(ctx);
      break;
    case 'palm_grove':
      built = buildPalmGrove(ctx);
      break;
    case 'bench_lamp':
      built = buildBenchLamp(ctx);
      break;
    case 'arch_neon':
      built = buildArchNeon(ctx);
      break;
  }

  // Exact world-space AABB using rotated footprint
  const halfWorldW = (widthCells * CELL_SIZE) / 2;
  const halfWorldD = (depthCells * CELL_SIZE) / 2;
  const approxHeight = getApproxBuildingHeight(data.typeId);
  const boundsMin = new THREE.Vector3(worldCenter.x - halfWorldW, 0, worldCenter.z - halfWorldD);
  const boundsMax = new THREE.Vector3(worldCenter.x + halfWorldW, approxHeight, worldCenter.z + halfWorldD);

  // World-space interaction point right in front of local +Z edge
  const frontLocalZ = (item.depth * CELL_SIZE) / 2 + 1.6;
  const interactionPoint = localToWorld(new THREE.Vector3(0, 0, frontLocalZ));

  // Optional vendor point behind counter
  const vendorPoint = built.vendorLocal ? localToWorld(built.vendorLocal) : undefined;
  const vendorYaw = built.vendorLocal ? yaw : undefined;

  // Unified per-frame update (animates model + scales emissive lighting smoothly with nightFactor)
  const update = (dt: number, elapsed: number, nightFactor: number): void => {
    built.update(dt, elapsed, nightFactor);
    const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
    for (let i = 0; i < emissives.length; i++) {
      const e = emissives[i];
      let intensity = THREE.MathUtils.lerp(e.dayIntensity, e.nightIntensity, nf);
      if (e.pulseSpeed !== undefined) {
        const amp = e.pulseAmp ?? 0.2;
        const phase = e.pulsePhase ?? 0;
        const wave = 0.5 + 0.5 * Math.sin(elapsed * e.pulseSpeed + phase);
        intensity *= 1 - amp * 0.5 + wave * amp;
      }
      e.mat.emissiveIntensity = intensity;
    }
  };

  // Ensure initial golden-hour emissive state looks crisp on first frame
  update(0, 0, 0.38);

  return {
    uid: data.uid,
    typeId: data.typeId,
    gx: data.gx,
    gz: data.gz,
    rotation: data.rotation,
    widthCells,
    depthCells,
    group: root,
    worldCenter,
    boundsMin,
    boundsMax,
    interactionPoint,
    vendorPoint,
    vendorYaw,
    update,
    getSeatTransform: built.getSeatTransform,
    dispose: () => disposeObjectTree(root),
  };
}

function getApproxBuildingHeight(typeId: BuildingTypeId): number {
  switch (typeId) {
    case 'gold_striker':
      return 16.5;
    case 'flight_deck':
      return 17.5;
    case 'railblazer':
      return 16.0;
    case 'star_tower':
      return 29.5;
    case 'roller_coaster':
      return 16.5;
    case 'ferris_wheel':
      return 21.0;
    case 'drop_tower':
      return 26.0;
    case 'swing_ride':
      return 13.5;
    case 'carousel':
      return 12.8;
    case 'fountain':
      return 4.5;
    case 'palm_grove':
      return 6.5;
    case 'arch_neon':
      return 6.8;
    case 'bench_lamp':
      return 4.2;
    case 'path_cobble':
    case 'path_boardwalk':
    case 'path_neon_plaza':
      return 0.12;
    default:
      return 5.4;
  }
}

// ============================================================================
// PUBLIC FACTORY: createPlacementPreview
// ============================================================================
export function createPlacementPreview(typeId: BuildingTypeId): THREE.Group {
  const item = CATALOG[typeId];
  const W = item.width * CELL_SIZE;
  const D = item.depth * CELL_SIZE;
  const H = getApproxBuildingHeight(typeId);
  const preview = new THREE.Group();
  preview.name = `placement_preview_${typeId}`;

  const accent = new THREE.Color('#22d3c5');

  // 1. Translucent glowing footprint fill plane
  const fillMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fillPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.14, D - 0.14), fillMat);
  fillPlane.rotation.x = -Math.PI / 2;
  fillPlane.position.y = 0.09;
  fillPlane.userData.previewRole = 'fill';
  preview.add(fillPlane);

  // 2. Crisp perimeter glowing border bars
  const borderMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const t = 0.14;
  addBox(preview, W, 0.12, t, borderMat, 0, 0.12, D * 0.5 - t * 0.5, false, false);
  addBox(preview, W, 0.12, t, borderMat, 0, 0.12, -D * 0.5 + t * 0.5, false, false);
  addBox(preview, t, 0.12, D, borderMat, W * 0.5 - t * 0.5, 0.12, 0, false, false);
  addBox(preview, t, 0.12, D, borderMat, -W * 0.5 + t * 0.5, 0.12, 0, false, false);

  // 3. Translucent height-volume ghost box + clean edges wireframe
  if (item.category !== 'path') {
    const volH = Math.max(1.2, H);
    const volGeo = new THREE.BoxGeometry(W - 0.28, volH, D - 0.28);
    const volMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });
    const volMesh = new THREE.Mesh(volGeo, volMat);
    volMesh.position.y = volH * 0.5 + 0.08;
    volMesh.userData.previewRole = 'volume';
    preview.add(volMesh);

    const edges = new THREE.EdgesGeometry(volGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.72,
    });
    const wire = new THREE.LineSegments(edges, lineMat);
    wire.position.copy(volMesh.position);
    wire.userData.previewRole = 'wire';
    preview.add(wire);

    // 4. Bold directional Front-Entrance Arrow pointing along local +Z
    const arrowGroup = new THREE.Group();
    arrowGroup.position.set(0, 0.16, D * 0.5 + 0.95);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    // Arrow shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.9), arrowMat);
    shaft.position.z = -0.35;
    arrowGroup.add(shaft);
    // Arrow head triangle pointing +Z
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.72);
    shape.lineTo(-0.68, -0.2);
    shape.lineTo(0.68, -0.2);
    shape.closePath();
    const headGeo = new THREE.ShapeGeometry(shape);
    const head = new THREE.Mesh(headGeo, arrowMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.26;
    arrowGroup.add(head);

    arrowGroup.userData.previewRole = 'arrow';
    preview.add(arrowGroup);
  }

  setShadows(preview, false, false);
  return preview;
}
