import * as THREE from 'three';
import { SeatTransform } from '../types';
import { TextureFactory } from '../engine/TextureFactory';

const UP = new THREE.Vector3(0, 1, 0);

export interface RideBuildContext {
  root: THREE.Group;
  textures: TextureFactory;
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

export interface BuiltRideResult {
  update: (dt: number, elapsed: number, nightFactor: number) => void;
  getSeatTransform: (seatIndex: number, elapsed: number) => SeatTransform;
}

function makeStdMat(
  color: THREE.ColorRepresentation,
  roughness = 0.5,
  metalness = 0.1,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function makeGlowMat(
  ctx: RideBuildContext,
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
  const len = Math.max(0.01, dir.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSignBoard(
  ctx: RideBuildContext,
  title: string,
  subtitle: string,
  bgColor: string,
  glowColor: string,
  width: number,
  height: number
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
    emissiveIntensity: 0.48,
    roughness: 0.28,
    metalness: 0.05,
  });
  ctx.trackEmissive(faceMat, 0.48, 1.35);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
  frontFace.position.z = 0.1;
  frontFace.castShadow = false;
  g.add(frontFace);
  return g;
}

function addBulbLine(
  parent: THREE.Object3D,
  ctx: RideBuildContext,
  positions: THREE.Vector3[],
  radius: number,
  color: THREE.ColorRepresentation,
  dayIntensity = 0.65,
  nightIntensity = 2.3,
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
 * Computes a smooth, roll-free right/up/forward orthonormal frame with realistic banking
 * from a closed CatmullRomCurve3 coaster track.
 */
function sampleCoasterFrame(
  curve: THREE.CatmullRomCurve3,
  uRaw: number,
  bankStrength = 0.85
): {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  quat: THREE.Quaternion;
} {
  const u = ((uRaw % 1) + 1) % 1;
  const pos = curve.getPointAt(u);
  const tangent = curve.getTangentAt(u).normalize();

  const uPrev = ((u - 0.015) % 1 + 1) % 1;
  const uNext = (u + 0.015) % 1;
  const tPrev = curve.getTangentAt(uPrev);
  const tNext = curve.getTangentAt(uNext);
  const accel = new THREE.Vector3().subVectors(tNext, tPrev);

  // Right-handed orthonormal basis: X = right = UP × tangent, Y = up = tangent × right, Z = tangent (+Z forward)
  let right = new THREE.Vector3().crossVectors(UP, tangent);
  if (right.lengthSq() < 0.0001) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  let up = new THREE.Vector3().crossVectors(tangent, right).normalize();

  // Bank smoothly into horizontal turns around forward tangent
  const lateralCurv = accel.dot(right);
  const bankAngle = THREE.MathUtils.clamp(lateralCurv * bankStrength * 3.8, -0.78, 0.78);
  const bankQ = new THREE.Quaternion().setFromAxisAngle(tangent, bankAngle);
  right.applyQuaternion(bankQ).normalize();
  up.applyQuaternion(bankQ).normalize();

  const basis = new THREE.Matrix4().makeBasis(right, up, tangent);
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis).normalize();

  return { pos, tangent, right, up, quat };
}

/**
 * Builds a sleek sculpted carousel horse mesh.
 */
function createCarouselHorse(
  bodyColor: string,
  saddleColor: string,
  maneColor: string,
  brassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeStdMat(bodyColor, 0.32, 0.14);
  const saddleMat = makeStdMat(saddleColor, 0.38, 0.25);
  const maneMat = makeStdMat(maneColor, 0.58, 0.05);

  // Brass pole (inside covered canopy — no shadow cast needed)
  addCylinder(g, 0.042, 0.042, 3.6, 8, brassMat, 0, 1.8, 0, false, false);

  const horse = new THREE.Group();
  horse.position.set(0, 1.35, 0);
  g.add(horse);

  // Barrel torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.58, 6, 10), bodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.castShadow = false;
  horse.add(torso);

  // Ornate saddle
  addBox(horse, 0.44, 0.16, 0.36, saddleMat, 0, 0.18, -0.02, false, false);
  // Arched neck & head
  const neck = addBox(horse, 0.2, 0.48, 0.22, bodyMat, 0, 0.34, 0.36, false, false);
  neck.rotation.x = 0.42;
  const head = addBox(horse, 0.18, 0.2, 0.36, bodyMat, 0, 0.55, 0.54, false, false);
  head.rotation.x = 0.32;
  // Flowing mane & tail
  const mane = addBox(horse, 0.08, 0.42, 0.12, maneMat, 0, 0.38, 0.24, false, false);
  mane.rotation.x = 0.4;
  const tail = addBox(horse, 0.1, 0.4, 0.12, maneMat, 0, 0.02, -0.5, false, false);
  tail.rotation.x = -0.35;

  // Prancing legs
  for (const [lx, lz, rot] of [
    [-0.14, 0.26, -0.38],
    [0.14, 0.26, -0.15],
    [-0.14, -0.26, 0.28],
    [0.14, -0.26, 0.12],
  ] as const) {
    const leg = addCylinder(horse, 0.055, 0.042, 0.55, 6, bodyMat, lx, -0.32, lz, false, false);
    leg.rotation.x = rot;
  }

  g.userData.horseBody = horse;
  return g;
}

// ============================================================================
// 1. GOLD STRIKER — CALIFORNIA'S GREAT AMERICA WOODEN COASTER (6x4 = 24m x 16m)
// ============================================================================
export function buildGoldStriker(ctx: RideBuildContext): BuiltRideResult {
  const { root, textures } = ctx;
  const woodTex = textures.getBoardwalkTexture();
  const brushed = textures.getBrushedMetalTexture();

  const concreteMat = makeStdMat('#cfc5b4', 0.8, 0.05);
  const timberMat = makeStdMat('#b68352', 0.72, 0.04, {
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.04,
  });
  const darkTimberMat = makeStdMat('#7c4f28', 0.76, 0.05);
  const shedRoofMat = makeStdMat('#5c3419', 0.78, 0.06);
  const railSteelMat = makeStdMat('#cbd5e1', 0.24, 0.88, { map: brushed });
  const goldMat = makeStdMat('#eab308', 0.25, 0.82);
  const crimsonMat = makeStdMat('#b91c1c', 0.34, 0.24);
  const warmGlow = makeGlowMat(ctx, '#fde047', 0.7, 2.35);

  // Ground pad
  addBox(root, 23.4, 0.24, 15.4, concreteMat, 0, 0.12, 0, false, true);

  // Gold-rush Timber Boarding Station at front (+Z)
  addBox(root, 9.2, 0.85, 3.6, darkTimberMat, -1.2, 0.55, 5.2, true, true);
  for (const px of [-5.2, -1.2, 2.8]) {
    addBox(root, 0.28, 3.4, 0.28, darkTimberMat, px, 2.5, 3.7, true, true);
    addBox(root, 0.28, 3.4, 0.28, darkTimberMat, px, 2.5, 6.7, true, true);
  }
  // Pitched wooden gold-mine station roof
  const roofL = addBox(root, 9.8, 0.22, 2.3, shedRoofMat, -1.2, 4.45, 4.3, true, true);
  roofL.rotation.x = 0.28;
  const roofR = addBox(root, 9.8, 0.22, 2.3, shedRoofMat, -1.2, 4.45, 6.1, true, true);
  roofR.rotation.x = -0.28;

  const sign = createSignBoard(ctx, 'GOLD RUSH TIMBER', 'WOODEN COASTER', '#2c1708', '#fbbf24', 6.4, 1.3);
  sign.position.set(-1.2, 4.9, 6.95);
  root.add(sign);

  // Closed 3D Wooden Coaster Spline (tall lift hill -> enclosed drop tunnel -> wild camelback hills!)
  const pts = [
    new THREE.Vector3(-4.5, 1.7, 5.2), // Station exit
    new THREE.Vector3(2.8, 1.7, 5.2),
    new THREE.Vector3(8.8, 5.8, 4.2), // Lift hill climb
    new THREE.Vector3(9.8, 13.8, -1.2), // Lift crest!
    new THREE.Vector3(6.2, 15.6, -5.8), // Summit & drop entry
    new THREE.Vector3(0.4, 8.2, -6.2), // Famous enclosed first-drop tunnel plunge!
    new THREE.Vector3(-5.8, 2.8, -4.6), // Valley roar
    new THREE.Vector3(-9.8, 9.6, -1.6), // Huge banked turnaround hill
    new THREE.Vector3(-9.4, 5.2, 3.2), // Airtime camelback
    new THREE.Vector3(-6.8, 7.6, 0.2), // Twister crossover hill
    new THREE.Vector3(-1.2, 4.4, 1.4), // Double-down swoop
    new THREE.Vector3(-7.6, 2.1, 4.8), // Final brake run
  ];
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);

  // Laminated wooden twin rails + steel running strips
  const SAMPLES = 160;
  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = sampleCoasterFrame(curve, i / SAMPLES, 0.85);
    leftPts.push(f.pos.clone().addScaledVector(f.right, -0.58));
    rightPts.push(f.pos.clone().addScaledVector(f.right, 0.58));
  }
  const leftCurve = new THREE.CatmullRomCurve3(leftPts, true);
  const rightCurve = new THREE.CatmullRomCurve3(rightPts, true);

  const lRail = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 180, 0.14, 6, true), timberMat);
  const rRail = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 180, 0.14, 6, true), timberMat);
  const lStrip = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 180, 0.065, 5, true), railSteelMat);
  const rStrip = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 180, 0.065, 5, true), railSteelMat);
  lStrip.position.y = 0.11;
  rStrip.position.y = 0.11;
  lRail.castShadow = true;
  rRail.castShadow = true;
  lStrip.castShadow = false;
  rStrip.castShadow = false;
  root.add(lRail, rRail, lStrip, rStrip);

  // Dense wooden cross-ties (InstancedMesh, non-shadow-casting for GPU performance)
  const TIE_COUNT = 135;
  const tieGeo = new THREE.BoxGeometry(1.52, 0.12, 0.2);
  const tieInst = new THREE.InstancedMesh(tieGeo, darkTimberMat, TIE_COUNT);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < TIE_COUNT; i++) {
    const f = sampleCoasterFrame(curve, i / TIE_COUNT, 0.85);
    dummy.position.copy(f.pos).addScaledVector(f.up, -0.08);
    dummy.quaternion.copy(f.quat);
    dummy.updateMatrix();
    tieInst.setMatrixAt(i, dummy.matrix);
  }
  tieInst.instanceMatrix.needsUpdate = true;
  tieInst.castShadow = false;
  tieInst.receiveShadow = true;
  root.add(tieInst);

  // Iconic Wooden Trestle Bents batched into InstancedMeshes (cuts ~270 draw calls -> 3)
  const postMatrices: THREE.Matrix4[] = [];
  const ledgerMatrices: THREE.Matrix4[] = [];
  const braceMatrices: THREE.Matrix4[] = [];
  const strutDir = new THREE.Vector3();
  const strutQuat = new THREE.Quaternion();
  const strutPos = new THREE.Vector3();
  const strutScale = new THREE.Vector3();
  const pushStrutMatrix = (
    list: THREE.Matrix4[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number
  ) => {
    strutDir.subVectors(b, a);
    const len = Math.max(0.01, strutDir.length());
    strutPos.copy(a).addScaledVector(strutDir, 0.5);
    strutQuat.setFromUnitVectors(UP, strutDir.normalize());
    strutScale.set(radius, len, radius);
    list.push(new THREE.Matrix4().compose(strutPos, strutQuat, strutScale));
  };

  const BENT_COUNT = 34;
  for (let i = 0; i < BENT_COUNT; i++) {
    const u = i / BENT_COUNT;
    const f = sampleCoasterFrame(curve, u, 0.85);
    if (f.pos.y < 1.5) continue;

    const topL = f.pos.clone().addScaledVector(f.right, -0.78).addScaledVector(f.up, -0.2);
    const topR = f.pos.clone().addScaledVector(f.right, 0.78).addScaledVector(f.up, -0.2);
    const botL = new THREE.Vector3(topL.x, 0.2, topL.z);
    const botR = new THREE.Vector3(topR.x, 0.2, topR.z);

    pushStrutMatrix(postMatrices, botL, topL, 0.11);
    pushStrutMatrix(postMatrices, botR, topR, 0.11);

    // Horizontal cross-ledgers & signature wooden X-bracing every ~3m vertically
    const levels = Math.max(1, Math.floor(f.pos.y / 3.2));
    for (let lv = 1; lv <= levels; lv++) {
      const frac = lv / (levels + 0.2);
      const yL = new THREE.Vector3().lerpVectors(botL, topL, frac);
      const yR = new THREE.Vector3().lerpVectors(botR, topR, frac);
      pushStrutMatrix(ledgerMatrices, yL, yR, 0.065);

      if (lv > 1) {
        const prevFrac = (lv - 1) / (levels + 0.2);
        const pL = new THREE.Vector3().lerpVectors(botL, topL, prevFrac);
        const pR = new THREE.Vector3().lerpVectors(botR, topR, prevFrac);
        pushStrutMatrix(braceMatrices, pL, yR, 0.045);
        pushStrutMatrix(braceMatrices, pR, yL, 0.045);
      }
    }
  }

  const unitStrutGeo = new THREE.CylinderGeometry(1, 1, 1, 5);
  if (postMatrices.length > 0) {
    const postInst = new THREE.InstancedMesh(unitStrutGeo, timberMat, postMatrices.length);
    for (let i = 0; i < postMatrices.length; i++) postInst.setMatrixAt(i, postMatrices[i]);
    postInst.instanceMatrix.needsUpdate = true;
    postInst.castShadow = true;
    postInst.receiveShadow = true;
    root.add(postInst);
  }
  if (ledgerMatrices.length > 0) {
    const ledgerInst = new THREE.InstancedMesh(unitStrutGeo, darkTimberMat, ledgerMatrices.length);
    for (let i = 0; i < ledgerMatrices.length; i++) ledgerInst.setMatrixAt(i, ledgerMatrices[i]);
    ledgerInst.instanceMatrix.needsUpdate = true;
    ledgerInst.castShadow = false;
    ledgerInst.receiveShadow = true;
    root.add(ledgerInst);
  }
  if (braceMatrices.length > 0) {
    const braceInst = new THREE.InstancedMesh(unitStrutGeo, timberMat, braceMatrices.length);
    for (let i = 0; i < braceMatrices.length; i++) braceInst.setMatrixAt(i, braceMatrices[i]);
    braceInst.instanceMatrix.needsUpdate = true;
    braceInst.castShadow = false;
    braceInst.receiveShadow = false;
    root.add(braceInst);
  }

  // Signature Gold Rush Timber Enclosed Wooden First-Drop Sound Tunnel (InstancedMesh: 42 -> 2 draw calls)
  const TUNNEL_RIBS = 14;
  const tunnelWallGeo = new THREE.BoxGeometry(0.14, 2.3, 0.78);
  const tunnelRoofGeo = new THREE.BoxGeometry(2.55, 0.16, 0.82);
  const tunnelWallInst = new THREE.InstancedMesh(tunnelWallGeo, timberMat, TUNNEL_RIBS * 2);
  const tunnelRoofInst = new THREE.InstancedMesh(tunnelRoofGeo, shedRoofMat, TUNNEL_RIBS);
  const ribMatrix = new THREE.Matrix4();
  const offsetMatrix = new THREE.Matrix4();
  const finalMatrix = new THREE.Matrix4();
  for (let s = 0; s < TUNNEL_RIBS; s++) {
    const u = 0.34 + s * 0.011;
    const f = sampleCoasterFrame(curve, u, 0.85);
    ribMatrix.compose(f.pos, f.quat, new THREE.Vector3(1, 1, 1));

    offsetMatrix.makeTranslation(-1.15, 1.05, 0);
    finalMatrix.multiplyMatrices(ribMatrix, offsetMatrix);
    tunnelWallInst.setMatrixAt(s * 2, finalMatrix);

    offsetMatrix.makeTranslation(1.15, 1.05, 0);
    finalMatrix.multiplyMatrices(ribMatrix, offsetMatrix);
    tunnelWallInst.setMatrixAt(s * 2 + 1, finalMatrix);

    offsetMatrix.makeTranslation(0, 2.25, 0);
    finalMatrix.multiplyMatrices(ribMatrix, offsetMatrix);
    tunnelRoofInst.setMatrixAt(s, finalMatrix);
  }
  tunnelWallInst.instanceMatrix.needsUpdate = true;
  tunnelWallInst.castShadow = false;
  tunnelWallInst.receiveShadow = true;
  tunnelRoofInst.instanceMatrix.needsUpdate = true;
  tunnelRoofInst.castShadow = true;
  tunnelRoofInst.receiveShadow = true;
  root.add(tunnelWallInst, tunnelRoofInst);

  // Warm golden chase uplights along the lift crest
  const chasePositions: THREE.Vector3[] = [];
  for (let i = 0; i < 18; i++) {
    const f = sampleCoasterFrame(curve, 0.12 + i * 0.015, 0.85);
    chasePositions.push(f.pos.clone().addScaledVector(f.right, 0.82).addScaledVector(f.up, 0.25));
  }
  addBulbLine(root, ctx, chasePositions, 0.11, '#fbbf24', 0.75, 2.4, 3.0);

  // Animated 4-Car Gold & Crimson Wooden Coaster Train
  const CAR_COUNT = 4;
  const cars: THREE.Group[] = [];
  for (let c = 0; c < CAR_COUNT; c++) {
    const car = new THREE.Group();
    addBox(car, 1.24, 0.62, 1.85, crimsonMat, 0, 0.44, 0, true, true);
    addBox(car, 1.3, 0.14, 1.9, goldMat, 0, 0.74, 0, false, false);
    addBox(car, 1.04, 0.28, 0.9, darkTimberMat, 0, 0.56, -0.1, false, false);
    if (c === 0) {
      // Gold prospector nose trim & glowing headlamp
      addBox(car, 1.15, 0.5, 0.45, goldMat, 0, 0.42, 1.05, false, false);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), warmGlow);
      lamp.position.set(0, 0.52, 1.28);
      car.add(lamp);
    }
    root.add(car);
    cars.push(car);
  }

  // Physics-paced loop progress (slower on lift hill, blazing through drop tunnel!)
  const getLeadU = (elapsed: number): { u: number; speedNorm: number } => {
    const cycle = (elapsed * 0.068) % 1;
    // Slightly compress lift hill duration and boost dive speed
    const warped = (cycle + 0.025 * Math.sin(cycle * Math.PI * 2 - 1.1) + 1) % 1;
    const f = sampleCoasterFrame(curve, warped, 0.85);
    const heightEnergy = THREE.MathUtils.clamp(1 - f.pos.y / 16.5, 0.15, 1);
    const speedNorm = THREE.MathUtils.clamp(0.32 + heightEnergy * 0.68, 0.2, 1.0);
    return { u: warped, speedNorm };
  };

  const positionTrain = (elapsed: number) => {
    const { u: leadU } = getLeadU(elapsed);
    for (let c = 0; c < CAR_COUNT; c++) {
      const f = sampleCoasterFrame(curve, leadU - c * 0.028, 0.85);
      cars[c].position.copy(f.pos);
      cars[c].quaternion.copy(f.quat);
    }
  };
  positionTrain(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % CAR_COUNT;
    const { u: leadU, speedNorm } = getLeadU(elapsed);
    const carU = leadU - idx * 0.028;
    const f = sampleCoasterFrame(curve, carU, 0.85);
    const ahead = sampleCoasterFrame(curve, carU + 0.032, 0.85);

    const localPos = f.pos.clone().addScaledVector(f.up, 0.72);
    const localLook = ahead.pos.clone().addScaledVector(ahead.up, 0.68);
    const worldQuat = ctx.worldQuat.clone().multiply(f.quat);

    return {
      position: ctx.localToWorld(localPos),
      quaternion: worldQuat,
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => positionTrain(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 2. FLIGHT DECK — B&M INVERTED STEEL COASTER OVER BLUE LAGOON (6x4 = 24m x 16m)
// ============================================================================
export function buildFlightDeck(ctx: RideBuildContext): BuiltRideResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();

  const tarmacMat = makeStdMat('#1e293b', 0.75, 0.12);
  const deckSteelMat = makeStdMat('#334155', 0.35, 0.78, { map: brushed });
  const trackBlackMat = makeStdMat('#111827', 0.24, 0.86, { map: brushed });
  const pylonSilverMat = makeStdMat('#94a3b8', 0.32, 0.82, { map: brushed });
  const jetBodyMat = makeStdMat('#0f172a', 0.26, 0.72);
  const jetAccentMat = makeStdMat('#38bdf8', 0.24, 0.55);
  const lagoonMat = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    emissive: new THREE.Color('#0369a1'),
    emissiveIntensity: 0.22,
    roughness: 0.12,
    metalness: 0.28,
  });
  ctx.trackEmissive(lagoonMat, 0.18, 0.62);

  const afterburnerGlow = makeGlowMat(ctx, '#38bdf8', 0.85, 2.8, 6.0, 0, 0.25);
  const runwayGlow = makeGlowMat(ctx, '#fbbf24', 0.65, 2.2, 3.2, 0, 0.3);

  // Carrier Tarmac Base + Shimmering Blue Lagoon on the West/North half
  addBox(root, 23.4, 0.24, 15.4, tarmacMat, 0, 0.12, 0, false, true);
  // Recessed coastal lagoon pool beneath the swooping inverted dive
  addCylinder(root, 6.6, 6.6, 0.16, 24, lagoonMat, -4.6, 0.24, -1.6, false, true);
  const lagoonRim = new THREE.Mesh(
    new THREE.TorusGeometry(6.65, 0.22, 8, 32),
    makeStdMat('#64748b', 0.78, 0.1)
  );
  lagoonRim.rotation.x = Math.PI / 2;
  lagoonRim.position.set(-4.6, 0.28, -1.6);
  root.add(lagoonRim);

  // Aircraft-Carrier Boarding Station & Control Tower at Front-East (+Z)
  addBox(root, 8.8, 0.8, 3.4, deckSteelMat, 2.2, 0.55, 5.1, true, true);
  addBox(root, 9.2, 0.24, 3.8, trackBlackMat, 2.2, 4.65, 5.1, true, true);
  for (const px of [-1.8, 2.2, 6.2]) {
    addCylinder(root, 0.16, 0.18, 4.1, 8, pylonSilverMat, px, 2.6, 3.6, true, true);
    addCylinder(root, 0.16, 0.18, 4.1, 8, pylonSilverMat, px, 2.6, 6.6, true, true);
  }
  // Mini carrier control island + spinning radar dish
  addBox(root, 1.8, 3.6, 1.6, deckSteelMat, 8.2, 2.0, 4.8, true, true);
  const radarDish = new THREE.Group();
  radarDish.position.set(8.2, 4.3, 4.8);
  addBox(radarDish, 1.6, 0.35, 0.12, pylonSilverMat, 0, 0, 0, false, false);
  addCylinder(radarDish, 0.1, 0.12, 0.65, 6, pylonSilverMat, 0, -0.25, 0, false, false);
  root.add(radarDish);

  const sign = createSignBoard(ctx, 'SKY TALON JET', 'INVERTED COASTER', '#081a2e', '#38bdf8', 6.4, 1.3);
  sign.position.set(2.2, 5.15, 6.95);
  root.add(sign);

  // Overhead B&M Inverted Track Spline (always elevated >= 3.2m so suspended trains clear ground & lagoon!)
  const pts = [
    new THREE.Vector3(-1.4, 3.6, 5.1), // Station overhead rail
    new THREE.Vector3(5.4, 3.6, 5.1),
    new THREE.Vector3(10.0, 9.2, 2.2), // Steep jet climb
    new THREE.Vector3(9.0, 16.4, -4.4), // High altitude crest
    new THREE.Vector3(2.2, 14.2, -6.2), // Sweeping wingover dive
    new THREE.Vector3(-4.2, 5.4, -5.2), // Low-altitude scream over the blue lagoon!
    new THREE.Vector3(-9.8, 10.6, -1.6), // Banked lagoon helix climb
    new THREE.Vector3(-8.4, 4.6, 3.2), // Lagoon skim sweep
    new THREE.Vector3(-2.6, 9.8, 0.4), // Zero-G airtime crest
    new THREE.Vector3(3.2, 6.2, 1.2), // Final fighter bank
    new THREE.Vector3(-5.8, 3.8, 5.0), // Station approach
  ];
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);

  // Iconic B&M Box-Spine Overhead Track + Twin Underslung Rails
  const spineMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 180, 0.28, 6, true), trackBlackMat);
  spineMesh.castShadow = true;
  root.add(spineMesh);

  const SAMPLES = 160;
  const railL: THREE.Vector3[] = [];
  const railR: THREE.Vector3[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = sampleCoasterFrame(curve, i / SAMPLES, 1.05);
    railL.push(f.pos.clone().addScaledVector(f.right, -0.52).addScaledVector(f.up, -0.32));
    railR.push(f.pos.clone().addScaledVector(f.right, 0.52).addScaledVector(f.up, -0.32));
  }
  const lTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railL, true), 170, 0.085, 6, true),
    pylonSilverMat
  );
  const rTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railR, true), 170, 0.085, 6, true),
    pylonSilverMat
  );
  root.add(lTube, rTube);

  // Angled Tubular Steel A-Frame Support Pylons
  for (let i = 0; i < 20; i++) {
    const f = sampleCoasterFrame(curve, i / 20, 1.05);
    const anchor = f.pos.clone().addScaledVector(f.up, 0.22);
    // Offset pylon feet slightly outward so trains never clip supports
    const foot1 = new THREE.Vector3(anchor.x + f.right.x * 1.4, 0.2, anchor.z + f.right.z * 1.4);
    const foot2 = new THREE.Vector3(anchor.x - f.right.x * 1.4, 0.2, anchor.z - f.right.z * 1.4);
    addStrut(root, foot1, anchor, 0.2, pylonSilverMat, 7, true);
    if (anchor.y > 7.5) {
      addStrut(root, foot2, anchor, 0.16, pylonSilverMat, 7, true);
    }
  }

  // Runway strobe lights lining station edge
  const runwayPts: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) {
    runwayPts.push(new THREE.Vector3(-2.0 + i * 0.95, 1.02, 6.85));
  }
  addBulbLine(root, ctx, runwayPts, 0.09, '#fbbf24', 0.7, 2.3, 4.0);

  // Animated 4-Car INVERTED Jet-Fighter Train Hanging UNDERNEATH Overhead Track!
  const CAR_COUNT = 4;
  const cars: THREE.Group[] = [];
  for (let c = 0; c < CAR_COUNT; c++) {
    const car = new THREE.Group();
    // Overhead wheel bogie gripping the track spine at y=0
    addBox(car, 1.15, 0.28, 0.72, pylonSilverMat, 0, -0.22, 0, false, false);
    // Vertical steel suspension strut dropping down to the suspended seats
    addBox(car, 0.22, 1.05, 0.24, trackBlackMat, 0, -0.78, 0, true, false);
    // Suspended Fighter-Jet Gondola Row (at y = -1.35 below rail!)
    addBox(car, 1.55, 0.42, 1.15, jetBodyMat, 0, -1.35, 0, true, true);
    addBox(car, 1.62, 0.1, 0.92, jetAccentMat, 0, -1.16, 0, false, false);
    if (c === 0) {
      // Swept fighter nose & cockpit visor
      addBox(car, 0.92, 0.36, 0.75, jetAccentMat, 0, -1.32, 0.85, true, false);
    }
    // Twin glowing blue jet afterburners
    for (const ax of [-0.45, 0.45]) {
      const jet = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), afterburnerGlow);
      jet.position.set(ax, -1.36, -0.62);
      car.add(jet);
    }
    root.add(car);
    cars.push(car);
  }

  const getLeadU = (elapsed: number): { u: number; speedNorm: number } => {
    const u = (elapsed * 0.075) % 1;
    const f = sampleCoasterFrame(curve, u, 1.05);
    const speedNorm = THREE.MathUtils.clamp(0.38 + (1 - f.pos.y / 17.5) * 0.62, 0.25, 1.0);
    return { u, speedNorm };
  };

  const positionTrain = (elapsed: number) => {
    const { u: leadU } = getLeadU(elapsed);
    for (let c = 0; c < CAR_COUNT; c++) {
      const f = sampleCoasterFrame(curve, leadU - c * 0.026, 1.05);
      cars[c].position.copy(f.pos);
      cars[c].quaternion.copy(f.quat);
    }
    radarDish.rotation.y = elapsed * 1.4;
  };
  positionTrain(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % CAR_COUNT;
    const { u: leadU, speedNorm } = getLeadU(elapsed);
    const carU = leadU - idx * 0.026;
    const f = sampleCoasterFrame(curve, carU, 1.05);
    const ahead = sampleCoasterFrame(curve, carU + 0.032, 1.05);

    // Inverted seat hangs 1.35m BELOW the overhead track!
    const localPos = f.pos.clone().addScaledVector(f.up, -1.35);
    localPos.y = Math.max(1.2, localPos.y);
    const localLook = localPos
      .clone()
      .addScaledVector(f.tangent, 6.0)
      .lerp(ahead.pos.clone().addScaledVector(ahead.up, -1.1), 0.35);
    localLook.y = Math.max(0.9, localLook.y);

    return {
      position: ctx.localToWorld(localPos),
      quaternion: ctx.worldQuat.clone().multiply(f.quat).normalize(),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => positionTrain(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 3. RAILBLAZER — RMC SINGLE-RAIL CANYON COASTER (5x4 = 20m x 16m)
// ============================================================================
export function buildRailBlazer(ctx: RideBuildContext): BuiltRideResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();

  const canyonFloorMat = makeStdMat('#b86b43', 0.88, 0.03);
  const redRockMat = makeStdMat('#a84a2a', 0.85, 0.04);
  const darkRockMat = makeStdMat('#7c341d', 0.88, 0.04);
  const blazeOrangeMat = makeStdMat('#ff5a1f', 0.2, 0.65, { map: brushed });
  const charcoalSteelMat = makeStdMat('#1f2937', 0.35, 0.8, { map: brushed });
  const pineMat = makeStdMat('#166534', 0.78, 0.04);
  const trunkMat = makeStdMat('#5c3a21', 0.85, 0.03);
  const blazeGlow = makeGlowMat(ctx, '#ff6b2b', 0.8, 2.6);

  // Red-Rock Sierra Canyon Base Pad
  addBox(root, 19.4, 0.24, 15.4, canyonFloorMat, 0, 0.12, 0, false, true);

  // Sculpted Red-Rock Canyon Spires & Boulders around the single-rail track
  const rockClusters: Array<[number, number, number, number]> = [
    [-6.6, -4.4, 2.6, 5.2],
    [-4.8, -5.2, 1.9, 3.6],
    [5.8, -4.6, 2.4, 4.8],
    [7.2, -2.8, 1.8, 3.2],
    [-7.2, 1.8, 2.0, 3.8],
    [0.2, -1.8, 2.1, 4.2],
  ];
  for (let i = 0; i < rockClusters.length; i++) {
    const [rx, rz, rad, h] = rockClusters[i];
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 7),
      i % 2 === 0 ? redRockMat : darkRockMat
    );
    spire.position.set(rx, h * 0.45 + 0.15, rz);
    spire.rotation.y = i * 0.9;
    spire.castShadow = true;
    spire.receiveShadow = true;
    root.add(spire);
  }

  // Sierra Pine Trees accenting the canyon trail
  for (const [tx, tz] of [
    [-8.0, 5.4],
    [7.8, 4.8],
    [-1.8, -5.8],
    [3.8, -5.6],
  ]) {
    addCylinder(root, 0.12, 0.18, 1.4, 6, trunkMat, tx, 0.85, tz, true, true);
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 7), pineMat);
    cone1.position.set(tx, 2.2, tz);
    cone1.castShadow = true;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.8, 7), pineMat);
    cone2.position.set(tx, 3.35, tz);
    cone2.castShadow = false;
    root.add(cone1, cone2);
  }

  // Trailhead Boarding Station at front (+Z)
  addBox(root, 7.6, 0.8, 3.2, charcoalSteelMat, 0, 0.55, 5.2, true, true);
  addBox(root, 8.0, 0.22, 3.5, redRockMat, 0, 3.85, 5.2, true, true);
  for (const px of [-3.5, 0, 3.5]) {
    addCylinder(root, 0.14, 0.16, 3.2, 8, charcoalSteelMat, px, 2.2, 3.8, true, true);
    addCylinder(root, 0.14, 0.16, 3.2, 8, charcoalSteelMat, px, 2.2, 6.6, true, true);
  }
  const sign = createSignBoard(ctx, 'CANYON BLAZE', 'SINGLE-RAIL COASTER', '#2b1006', '#ff6b2b', 5.8, 1.25);
  sign.position.set(0, 4.35, 6.95);
  root.add(sign);

  // Agile RMC Single-Rail Spline (tight banked canyon weaves + dramatic steep drop!)
  const pts = [
    new THREE.Vector3(-3.2, 1.6, 5.2),
    new THREE.Vector3(3.2, 1.6, 5.2),
    new THREE.Vector3(7.6, 7.6, 2.4), // Steep chain lift
    new THREE.Vector3(6.6, 15.2, -3.6), // Tall vertical-feel summit!
    new THREE.Vector3(2.2, 5.2, -5.8), // Blistering raven drop!
    new THREE.Vector3(-3.2, 10.2, -4.4), // Off-axis canyon airtime hill
    new THREE.Vector3(-7.8, 4.2, -0.8), // Sharp canyon cutback
    new THREE.Vector3(-4.2, 7.8, 1.6), // Twisted camelback
    new THREE.Vector3(2.4, 3.6, 0.4), // Low canyon trench dive
    new THREE.Vector3(-6.4, 2.0, 4.6), // Final brake run
  ];
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);

  // Signature Blaze-Orange Single Steel I-Box Monorail Track!
  const singleRail = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 180, 0.24, 4, true),
    blazeOrangeMat
  );
  singleRail.castShadow = true;
  root.add(singleRail);

  // Glowing orange highlight rib running along the single rail
  const glowRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 140, 0.075, 4, true),
    blazeGlow
  );
  glowRibbon.position.y = -0.18;
  root.add(glowRibbon);

  // Charcoal Single-Column Steel Supports
  for (let i = 0; i < 18; i++) {
    const f = sampleCoasterFrame(curve, i / 18, 1.15);
    if (f.pos.y < 1.3) continue;
    const top = f.pos.clone().addScaledVector(f.up, -0.22);
    const bot = new THREE.Vector3(top.x, 0.2, top.z);
    addStrut(root, bot, top, 0.19, charcoalSteelMat, 8, true);
  }

  // Animated 4-Car Sleek Inline Single-File Blaze Train straddling the single rail!
  const CAR_COUNT = 4;
  const cars: THREE.Group[] = [];
  for (let c = 0; c < CAR_COUNT; c++) {
    const car = new THREE.Group();
    // Narrow inline aerodynamic chassis straddling the orange rail
    addBox(car, 0.78, 0.65, 1.72, charcoalSteelMat, 0, 0.42, 0, true, true);
    addBox(car, 0.84, 0.16, 1.76, blazeOrangeMat, 0, 0.56, 0, false, false);
    if (c === 0) {
      // Pointed trailblazer nosecone + LED strip
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 6), blazeOrangeMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.46, 1.25);
      car.add(nose);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), blazeGlow);
      led.position.set(0, 0.55, 1.5);
      car.add(led);
    }
    root.add(car);
    cars.push(car);
  }

  const getLeadU = (elapsed: number): { u: number; speedNorm: number } => {
    const u = (elapsed * 0.082) % 1;
    const f = sampleCoasterFrame(curve, u, 1.15);
    const speedNorm = THREE.MathUtils.clamp(0.4 + (1 - f.pos.y / 16) * 0.6, 0.28, 1.0);
    return { u, speedNorm };
  };

  const positionTrain = (elapsed: number) => {
    const { u: leadU } = getLeadU(elapsed);
    for (let c = 0; c < CAR_COUNT; c++) {
      const f = sampleCoasterFrame(curve, leadU - c * 0.029, 1.15);
      cars[c].position.copy(f.pos);
      cars[c].quaternion.copy(f.quat);
    }
  };
  positionTrain(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const idx = Math.abs(seatIndex) % CAR_COUNT;
    const { u: leadU, speedNorm } = getLeadU(elapsed);
    const carU = leadU - idx * 0.029;
    const f = sampleCoasterFrame(curve, carU, 1.15);
    const ahead = sampleCoasterFrame(curve, carU + 0.032, 1.15);

    const localPos = f.pos.clone().addScaledVector(f.up, 0.74);
    const localLook = ahead.pos.clone().addScaledVector(ahead.up, 0.7);
    return {
      position: ctx.localToWorld(localPos),
      quaternion: ctx.worldQuat.clone().multiply(f.quat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => positionTrain(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 4. STAR TOWER — 360° ROTATING OBSERVATION SPIRE (3x3 = 12m x 12m)
// ============================================================================
export function buildStarTower(ctx: RideBuildContext): BuiltRideResult {
  const { root, textures } = ctx;
  const brushed = textures.getBrushedMetalTexture();

  const stoneMat = makeStdMat('#e2dbd0', 0.72, 0.06);
  const whiteSteelMat = makeStdMat('#f1f5f9', 0.26, 0.75, { map: brushed });
  const royalBlueMat = makeStdMat('#1d4ed8', 0.3, 0.35);
  const goldMat = makeStdMat('#fbbf24', 0.22, 0.85);
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    roughness: 0.1,
    metalness: 0.18,
    transparent: true,
    opacity: 0.48,
  });
  const starGlow = makeGlowMat(ctx, '#fde047', 0.9, 3.0, 2.4, 0, 0.22);
  const cabinLight = makeGlowMat(ctx, '#fffbeb', 0.65, 2.2);
  const beaconGlow = makeGlowMat(ctx, '#ff4d4d', 0.8, 3.0, 4.0, 0, 0.45);

  const TOWER_H = 26.5;
  const MIN_Y = 2.4;
  const MAX_Y = 22.8;
  const CYCLE_S = 22.0;

  // Circular Plaza Base & Shaded Boarding Pavilion
  addCylinder(root, 5.4, 5.7, 0.32, 24, stoneMat, 0, 0.16, 0, false, true);
  addCylinder(root, 4.9, 5.05, 0.24, 24, royalBlueMat, 0, 0.42, 0, false, true);

  const sign = createSignBoard(ctx, 'VALLEY STAR SPIRE', '360° SKY OBSERVATORY', '#101d3b', '#fde047', 4.4, 1.05);
  sign.position.set(0, 4.2, 5.05);
  root.add(sign);
  addCylinder(root, 0.09, 0.1, 4.0, 8, goldMat, -2.3, 2.1, 5.0, false, true);
  addCylinder(root, 0.09, 0.1, 4.0, 8, goldMat, 2.3, 2.1, 5.0, false, true);

  // Sleek Central Observation Spire + Structural Ribs
  addCylinder(root, 0.72, 1.02, TOWER_H, 14, whiteSteelMat, 0, TOWER_H * 0.5 + 0.3, 0, true, true);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addBox(
      root,
      0.16,
      TOWER_H - 1.5,
      0.16,
      goldMat,
      Math.cos(a) * 0.86,
      TOWER_H * 0.5 + 0.2,
      Math.sin(a) * 0.86,
      false,
      false
    );
  }

  // Crown Spire & Iconic Rotating Golden Star Finial!
  addCylinder(root, 0.1, 0.78, 2.6, 10, goldMat, 0, TOWER_H + 1.4, 0, true, false);
  const starFinial = new THREE.Group();
  starFinial.position.set(0, TOWER_H + 3.0, 0);
  // Sculpted 3D 6-pointed star burst
  const oct1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), starGlow);
  const oct2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), starGlow);
  oct2.rotation.y = Math.PI / 4;
  oct2.rotation.z = Math.PI / 4;
  starFinial.add(oct1, oct2);
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), beaconGlow);
  topBeacon.position.y = 1.25;
  starFinial.add(topBeacon);
  root.add(starFinial);

  // Rotating 360° Panoramic Glass Observation Cabin!
  const cabin = new THREE.Group();
  cabin.position.y = MIN_Y;
  root.add(cabin);

  // Lower deck hull & gold accent band
  addCylinder(cabin, 3.65, 3.2, 0.65, 24, royalBlueMat, 0, -0.35, 0, true, true);
  addCylinder(cabin, 3.74, 3.74, 0.16, 24, goldMat, 0, 0.02, 0, false, false);
  // Wrap-around panoramic glass windows
  addCylinder(cabin, 3.55, 3.55, 1.75, 24, cabinGlassMat, 0, 0.96, 0, false, false);
  // Window mullions
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addBox(cabin, 0.08, 1.76, 0.08, whiteSteelMat, Math.cos(a) * 3.56, 0.96, Math.sin(a) * 3.56, false, false);
  }
  // Domed saucer roof + warm interior ceiling glow
  addCylinder(cabin, 2.6, 3.85, 0.62, 24, whiteSteelMat, 0, 2.1, 0, true, true);
  addCylinder(cabin, 3.72, 3.72, 0.14, 24, goldMat, 0, 1.84, 0, false, false);
  addCylinder(cabin, 2.8, 2.8, 0.1, 16, cabinLight, 0, 1.72, 0, false, false);

  const getCabinState = (elapsed: number): { y: number; angle: number; speedNorm: number } => {
    const phase = (elapsed % CYCLE_S) / CYCLE_S;
    let yNorm: number;
    if (phase < 0.42) {
      // Smooth ascent
      const t = phase / 0.42;
      yNorm = t * t * (3 - 2 * t);
    } else if (phase < 0.64) {
      // Panoramic summit hover
      yNorm = 1;
    } else if (phase < 0.94) {
      // Smooth scenic descent
      const t = (phase - 0.64) / 0.3;
      yNorm = 1 - t * t * (3 - 2 * t);
    } else {
      // Boarding pause
      yNorm = 0;
    }
    const y = MIN_Y + yNorm * (MAX_Y - MIN_Y);
    const angle = elapsed * 0.42;
    const speedNorm = 0.25 + yNorm * 0.45;
    return { y, angle, speedNorm };
  };

  const updateTower = (elapsed: number) => {
    const { y, angle } = getCabinState(elapsed);
    cabin.position.y = y;
    cabin.rotation.y = angle;
    starFinial.rotation.y = -elapsed * 0.65;
  };
  updateTower(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    const { y, angle, speedNorm } = getCabinState(elapsed);
    const seatAngle = angle + (Math.abs(seatIndex) % 12) * ((Math.PI * 2) / 12);
    const r = 2.95;
    const localPos = new THREE.Vector3(Math.cos(seatAngle) * r, y + 0.72, Math.sin(seatAngle) * r);
    // Look smoothly outward over the panoramic glass across the entire park!
    const localLook = new THREE.Vector3(
      Math.cos(seatAngle) * (r + 22),
      Math.max(1.5, y - 2.2),
      Math.sin(seatAngle) * (r + 22)
    );
    const localQuat = new THREE.Quaternion().setFromAxisAngle(UP, -seatAngle + Math.PI / 2);

    return {
      position: ctx.localToWorld(localPos),
      quaternion: ctx.worldQuat.clone().multiply(localQuat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm,
    };
  };

  return {
    update: (_dt, elapsed) => updateTower(elapsed),
    getSeatTransform,
  };
}

// ============================================================================
// 5. CAROUSEL COLUMBIA — ICONIC DOUBLE-DECKER GRAND CAROUSEL (3x3 = 12m x 12m)
// ============================================================================
export function buildCarouselColumbia(ctx: RideBuildContext): BuiltRideResult {
  const { root, textures } = ctx;
  const wood = textures.getBoardwalkTexture();
  const stripe = textures.getCarnivalStripeTexture('#1d4ed8', '#fffbeb');
  const brushed = textures.getBrushedMetalTexture();

  const OMEGA = 0.54;
  const HORSES_PER_DECK = 8;
  const LOWER_R = 3.65;
  const UPPER_R = 3.35;
  const UPPER_DECK_Y = 4.45;

  const stoneMat = makeStdMat('#ece5d8', 0.7, 0.06);
  const deckMat = makeStdMat('#9e6238', 0.44, 0.12, {
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.03,
  });
  const brassMat = makeStdMat('#fbbf24', 0.2, 0.88, { map: brushed });
  const mirrorMat = makeStdMat('#fef3c7', 0.12, 0.94);
  const royalBlueMat = makeStdMat('#1e40af', 0.35, 0.24);
  const creamMat = makeStdMat('#fffbeb', 0.42, 0.1);
  const roofMat = makeStdMat('#ffffff', 0.48, 0.08, { map: stripe });
  const crimsonMat = makeStdMat('#dc2626', 0.35, 0.2);

  // Grand Stepped Circular Reflecting-Plaza Base
  addCylinder(root, 5.5, 5.75, 0.28, 28, stoneMat, 0, 0.14, 0, false, true);
  addCylinder(root, 5.1, 5.25, 0.22, 28, royalBlueMat, 0, 0.39, 0, false, true);

  // Entrance steps & Iconic "GRAND COLUMBIA" Archway Sign at +Z
  addBox(root, 3.6, 0.24, 1.1, stoneMat, 0, 0.12, 5.4, false, true);
  const sign = createSignBoard(ctx, 'GRAND COLUMBIA', 'DOUBLE-DECKER CAROUSEL', '#121d42', '#fbbf24', 4.6, 1.05);
  sign.position.set(0, 4.95, 5.15);
  root.add(sign);
  addCylinder(root, 0.095, 0.11, 4.7, 8, brassMat, -2.4, 2.45, 5.1, false, true);
  addCylinder(root, 0.095, 0.11, 4.7, 8, brassMat, 2.4, 2.45, 5.1, false, true);

  // Rotating Double-Decker Assembly
  const spinner = new THREE.Group();
  root.add(spinner);

  // === LOWER DECK (y = 0.56) ===
  addCylinder(spinner, 4.92, 4.98, 0.18, 28, deckMat, 0, 0.56, 0, true, true);

  // Tall Mirrored Center Column spanning BOTH decks!
  addCylinder(spinner, 1.25, 1.42, 7.8, 14, mirrorMat, 0, 4.5, 0, true, true);
  addCylinder(spinner, 1.48, 1.48, 0.28, 18, brassMat, 0, 0.78, 0, false, true);
  addCylinder(spinner, 1.45, 1.45, 0.28, 18, brassMat, 0, UPPER_DECK_Y + 0.15, 0, false, true);

  const fluteGlow = makeGlowMat(ctx, '#fde68a', 0.65, 2.25, 2.0, 0, 0.18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addBox(spinner, 0.08, 7.2, 0.08, fluteGlow, Math.cos(a) * 1.35, 4.5, Math.sin(a) * 1.35, false, false);
  }

  // Twin Iconic Curved Staircases flanking the center column (leading to Upper Deck!)
  for (const side of [-1, 1]) {
    for (let step = 0; step < 10; step++) {
      const t = step / 9;
      const a = side * (0.45 + t * 1.55);
      const r = 1.92;
      const sy = 0.8 + t * (UPPER_DECK_Y - 0.8);
      const stair = addBox(spinner, 0.68, 0.12, 0.42, brassMat, Math.cos(a) * r, sy, Math.sin(a) * r, false, false);
      stair.rotation.y = -a;
    }
  }

  // === UPPER BALCONY DECK (y = 4.45) ===
  addCylinder(spinner, 4.78, 4.88, 0.34, 28, creamMat, 0, UPPER_DECK_Y - 0.12, 0, true, true);
  addCylinder(spinner, 4.68, 4.68, 0.14, 28, deckMat, 0, UPPER_DECK_Y + 0.08, 0, true, true);

  // Ornate Golden Upper Balcony Balustrade Railing
  const upperRailRing = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.075, 8, 36), brassMat);
  upperRailRing.rotation.x = Math.PI / 2;
  upperRailRing.position.y = UPPER_DECK_Y + 0.92;
  spinner.add(upperRailRing);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    addCylinder(
      spinner,
      0.04,
      0.04,
      0.85,
      6,
      brassMat,
      Math.cos(a) * 4.65,
      UPPER_DECK_Y + 0.5,
      Math.sin(a) * 4.65,
      false,
      false
    );
  }

  // Grand Upper Royal-Blue & Ivory Striped Dome Roof (y = 8.4..11.2)
  addCylinder(spinner, 4.95, 5.05, 0.68, 28, creamMat, 0, 8.35, 0, true, true);
  const lowerFascia = new THREE.Mesh(new THREE.TorusGeometry(4.88, 0.08, 8, 32), brassMat);
  lowerFascia.rotation.x = Math.PI / 2;
  lowerFascia.position.y = UPPER_DECK_Y - 0.25;
  spinner.add(lowerFascia);

  const upperFascia = new THREE.Mesh(new THREE.TorusGeometry(5.04, 0.09, 8, 32), brassMat);
  upperFascia.rotation.x = Math.PI / 2;
  upperFascia.position.y = 8.05;
  spinner.add(upperFascia);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(5.18, 2.75, 28), roofMat);
  dome.position.y = 10.05;
  dome.castShadow = true;
  dome.receiveShadow = true;
  spinner.add(dome);

  // Golden Cupola Spire & Glowing Finial Crown
  addCylinder(spinner, 0.1, 0.36, 1.35, 10, brassMat, 0, 11.85, 0, true, false);
  const finialOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    makeGlowMat(ctx, '#fbbf24', 0.95, 2.9)
  );
  finialOrb.position.y = 12.6;
  spinner.add(finialOrb);

  // Dual Sparkling Fairy Bulb Garlands (Lower Balcony Trim + Upper Roof Eave!)
  const bulbPts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    bulbPts.push(new THREE.Vector3(Math.cos(a) * 4.95, UPPER_DECK_Y - 0.16, Math.sin(a) * 4.95));
    bulbPts.push(new THREE.Vector3(Math.cos(a) * 5.08, 8.35, Math.sin(a) * 5.08));
  }
  addBulbLine(spinner, ctx, bulbPts, 0.095, '#fde68a', 0.8, 2.65, 2.8);

  // 16 Sculpted Bobbing Horses (8 Lower Deck + 8 Upper Deck!)
  const horsePalette: Array<[string, string, string]> = [
    ['#fff7ed', '#dc2626', '#fbbf24'],
    ['#e0f2fe', '#1d4ed8', '#f8fafc'],
    ['#fef3c7', '#b45309', '#78350f'],
    ['#fce7f3', '#db2777', '#fbbf24'],
  ];

  interface HorseEntry {
    body: THREE.Group;
    phase: number;
    baseY: number;
  }
  const horses: HorseEntry[] = [];

  const spawnDeckHorses = (deckY: number, radius: number, deckOffset: number) => {
    for (let i = 0; i < HORSES_PER_DECK; i++) {
      const a = (i / HORSES_PER_DECK) * Math.PI * 2 + deckOffset;
      const [bodyC, saddleC, maneC] = horsePalette[(i + Math.round(deckY)) % horsePalette.length];
      const hGroup = createCarouselHorse(bodyC, saddleC, maneC, brassMat);
      hGroup.position.set(Math.cos(a) * radius, deckY, Math.sin(a) * radius);
      // Face tangent to rotation direction
      hGroup.rotation.y = -a;
      spinner.add(hGroup);
      horses.push({
        body: hGroup.userData.horseBody as THREE.Group,
        phase: i * 0.85 + deckY,
        baseY: 1.35,
      });
    }
  };

  spawnDeckHorses(0.62, LOWER_R, 0);
  spawnDeckHorses(UPPER_DECK_Y + 0.14, UPPER_R, Math.PI / HORSES_PER_DECK);

  // Decorative perimeter banners on lower fascia
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const banner = addBox(
      spinner,
      1.15,
      0.34,
      0.08,
      i % 2 === 0 ? crimsonMat : royalBlueMat,
      Math.cos(a) * 4.86,
      UPPER_DECK_Y - 0.12,
      Math.sin(a) * 4.86,
      false,
      false
    );
    banner.rotation.y = -a + Math.PI / 2;
  }

  const updateCarousel = (elapsed: number) => {
    spinner.rotation.y = elapsed * OMEGA;
    for (let i = 0; i < horses.length; i++) {
      const h = horses[i];
      h.body.position.y = h.baseY + Math.sin(elapsed * 2.4 + h.phase) * 0.28;
    }
  };
  updateCarousel(0);

  const getSeatTransform = (seatIndex: number, elapsed: number): SeatTransform => {
    // Even seat indices ride the panoramic UPPER DECK; odd indices ride the LOWER DECK!
    const isUpper = Math.abs(seatIndex) % 2 === 0;
    const idx = Math.floor(Math.abs(seatIndex) / 2) % HORSES_PER_DECK;
    const deckY = isUpper ? UPPER_DECK_Y + 0.14 : 0.62;
    const r = isUpper ? UPPER_R : LOWER_R;
    const deckOffset = isUpper ? Math.PI / HORSES_PER_DECK : 0;

    const localAngle = (idx / HORSES_PER_DECK) * Math.PI * 2 + deckOffset;
    const worldSpinnerAngle = elapsed * OMEGA;
    const a = localAngle + worldSpinnerAngle;
    const phase = idx * 0.85 + deckY;
    const bob = Math.sin(elapsed * 2.4 + phase) * 0.28;

    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = deckY + 1.58 + bob;

    // Look smoothly ahead along the carousel's circular sweep
    const lookA = a + 0.55;
    const localPos = new THREE.Vector3(x, y, z);
    const localLook = new THREE.Vector3(Math.cos(lookA) * (r + 6.5), y - 0.3, Math.sin(lookA) * (r + 6.5));
    const localQuat = new THREE.Quaternion().setFromAxisAngle(UP, -a);

    return {
      position: ctx.localToWorld(localPos),
      quaternion: ctx.worldQuat.clone().multiply(localQuat),
      lookTarget: ctx.localToWorld(localLook),
      speedNorm: isUpper ? 0.42 : 0.34,
    };
  };

  return {
    update: (_dt, elapsed) => updateCarousel(elapsed),
    getSeatTransform,
  };
}
