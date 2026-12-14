import * as THREE from 'three';
import { HeldItemType, NPCRole, WearablePrizeId } from '../types';

export type CharacterRole = 'player' | NPCRole;

export type CharacterAnimMode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'sit'
  | 'wave'
  | 'work'
  | 'dance'
  | 'eat';

export type HairStyle =
  | 'short'
  | 'bob'
  | 'ponytail'
  | 'afro'
  | 'cap'
  | 'sunhat'
  | 'hard_hat'
  | 'janitor_cap'
  | 'vendor_visor'
  | 'mascot_bear'
  | 'mascot_dino';

export type ToolType = 'none' | 'wrench' | 'broom';

export interface CharacterAppearance {
  role: CharacterRole;
  skinColor?: number;
  hairColor?: number;
  hairStyle?: HairStyle;
  topColor?: number;
  accentColor?: number;
  bottomColor?: number;
  shoeColor?: number;
  hasSunglasses?: boolean;
  scale?: number;
  mascotVariant?: 'bear' | 'dino';
  tool?: ToolType;
}

// ============================================================================
// Shared Geometry & Material Caches (keeps 80-100+ characters smooth at 60 FPS)
// ============================================================================

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function getMaterial(
  color: number,
  roughness = 0.65,
  metalness = 0.05,
  emissive = 0x000000,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}_${emissive}_${emissiveIntensity.toFixed(2)}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
    });
    materialCache.set(key, mat);
  }
  return mat;
}

interface SharedGeos {
  // Core body
  pelvis: THREE.BufferGeometry;
  belt: THREE.BufferGeometry;
  beltBuckle: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  torsoMascot: THREE.BufferGeometry;
  jacketLapel: THREE.BufferGeometry;
  apronFront: THREE.BufferGeometry;
  apronPocket: THREE.BufferGeometry;
  vestStripe: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyeWhite: THREE.BufferGeometry;
  eyePupil: THREE.BufferGeometry;
  eyebrow: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  smile: THREE.BufferGeometry;

  // Limbs
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  shoeBody: THREE.BufferGeometry;
  shoeSole: THREE.BufferGeometry;
  shoeTrim: THREE.BufferGeometry;

  // Hair & Hats
  hairCrown: THREE.BufferGeometry;
  hairSide: THREE.BufferGeometry;
  hairBackBob: THREE.BufferGeometry;
  hairPonytail: THREE.BufferGeometry;
  hairAfro: THREE.BufferGeometry;
  capDome: THREE.BufferGeometry;
  capBrim: THREE.BufferGeometry;
  sunhatBrim: THREE.BufferGeometry;
  sunhatBand: THREE.BufferGeometry;
  hardHatDome: THREE.BufferGeometry;
  hardHatRim: THREE.BufferGeometry;
  hardHatRidge: THREE.BufferGeometry;
  visorBand: THREE.BufferGeometry;

  // Mascot parts
  mascotHead: THREE.BufferGeometry;
  mascotEar: THREE.BufferGeometry;
  mascotInnerEar: THREE.BufferGeometry;
  mascotMuzzle: THREE.BufferGeometry;
  mascotNose: THREE.BufferGeometry;
  mascotBelly: THREE.BufferGeometry;
  mascotBow: THREE.BufferGeometry;
  dinoSnout: THREE.BufferGeometry;
  dinoSpike: THREE.BufferGeometry;
  dinoTail: THREE.BufferGeometry;

  // Shades & Prizes
  shadesLens: THREE.BufferGeometry;
  shadesBridge: THREE.BufferGeometry;
  shadesArm: THREE.BufferGeometry;
  crownBase: THREE.BufferGeometry;
  crownSpike: THREE.BufferGeometry;
  crownGem: THREE.BufferGeometry;
  balloonString: THREE.BufferGeometry;
  balloonBody: THREE.BufferGeometry;
  balloonKnot: THREE.BufferGeometry;
  starCore: THREE.BufferGeometry;
  starRay: THREE.BufferGeometry;
  plushBody: THREE.BufferGeometry;
  plushHead: THREE.BufferGeometry;
  plushEar: THREE.BufferGeometry;
  plushLimb: THREE.BufferGeometry;
  partyHatCone: THREE.BufferGeometry;
  partyHatBrim: THREE.BufferGeometry;
  partyHatStripeLow: THREE.BufferGeometry;
  partyHatStripeHigh: THREE.BufferGeometry;
  partyHatPom: THREE.BufferGeometry;
  cameraStrapSeg: THREE.BufferGeometry;
  cameraBody: THREE.BufferGeometry;
  cameraTopPlate: THREE.BufferGeometry;
  cameraLens: THREE.BufferGeometry;
  cameraLensGlass: THREE.BufferGeometry;
  cameraFlash: THREE.BufferGeometry;
  plushDinoHead: THREE.BufferGeometry;
  plushDinoTail: THREE.BufferGeometry;
  plushDinoSpike: THREE.BufferGeometry;
  plushDinoEye: THREE.BufferGeometry;
  cottonHaloRing: THREE.BufferGeometry;
  cottonHaloPuff: THREE.BufferGeometry;
  headphonesBand: THREE.BufferGeometry;
  headphonesCup: THREE.BufferGeometry;
  headphonesCushion: THREE.BufferGeometry;
  headphonesLedRing: THREE.BufferGeometry;
  capeUpper: THREE.BufferGeometry;
  capeLower: THREE.BufferGeometry;
  capeTrimBottom: THREE.BufferGeometry;
  capeTrimSide: THREE.BufferGeometry;
  capeClasp: THREE.BufferGeometry;
  capeEmblem: THREE.BufferGeometry;
  expressRibbon: THREE.BufferGeometry;
  expressDisc: THREE.BufferGeometry;
  expressStarCore: THREE.BufferGeometry;
  expressStarRay: THREE.BufferGeometry;

  // Held food items
  burgerBunBottom: THREE.BufferGeometry;
  burgerPatty: THREE.BufferGeometry;
  burgerCheese: THREE.BufferGeometry;
  burgerBunTop: THREE.BufferGeometry;
  friesBox: THREE.BufferGeometry;
  fryStick: THREE.BufferGeometry;
  cone: THREE.BufferGeometry;
  scoop: THREE.BufferGeometry;
  cherry: THREE.BufferGeometry;
  churroStick: THREE.BufferGeometry;
  churroWrap: THREE.BufferGeometry;
  cupBody: THREE.BufferGeometry;
  cupLid: THREE.BufferGeometry;
  cupStraw: THREE.BufferGeometry;

  // Tools
  wrenchShaft: THREE.BufferGeometry;
  wrenchHead: THREE.BufferGeometry;
  broomHandle: THREE.BufferGeometry;
  broomHead: THREE.BufferGeometry;
  broomBristles: THREE.BufferGeometry;
}

let cachedGeos: SharedGeos | null = null;

function getGeos(): SharedGeos {
  if (cachedGeos) return cachedGeos;

  cachedGeos = {
    pelvis: new THREE.CylinderGeometry(0.155, 0.145, 0.16, 10),
    belt: new THREE.CylinderGeometry(0.162, 0.162, 0.045, 10),
    beltBuckle: new THREE.BoxGeometry(0.06, 0.048, 0.03),
    torso: new THREE.CylinderGeometry(0.185, 0.148, 0.44, 10),
    torsoMascot: new THREE.SphereGeometry(0.25, 12, 10),
    jacketLapel: new THREE.BoxGeometry(0.075, 0.38, 0.05),
    apronFront: new THREE.BoxGeometry(0.26, 0.48, 0.03),
    apronPocket: new THREE.BoxGeometry(0.16, 0.11, 0.035),
    vestStripe: new THREE.BoxGeometry(0.04, 0.4, 0.02),
    collar: new THREE.CylinderGeometry(0.095, 0.12, 0.06, 8),
    neck: new THREE.CylinderGeometry(0.055, 0.065, 0.09, 8),
    head: new THREE.SphereGeometry(0.148, 12, 10),
    eyeWhite: new THREE.SphereGeometry(0.025, 8, 6),
    eyePupil: new THREE.SphereGeometry(0.015, 8, 6),
    eyebrow: new THREE.BoxGeometry(0.042, 0.01, 0.012),
    nose: new THREE.SphereGeometry(0.016, 6, 6),
    smile: new THREE.TorusGeometry(0.026, 0.0055, 6, 10, Math.PI),

    upperArm: new THREE.CapsuleGeometry(0.052, 0.16, 4, 8),
    forearm: new THREE.CapsuleGeometry(0.044, 0.15, 4, 8),
    hand: new THREE.SphereGeometry(0.048, 8, 6),
    thigh: new THREE.CapsuleGeometry(0.068, 0.25, 4, 8),
    shin: new THREE.CapsuleGeometry(0.056, 0.26, 4, 8),
    shoeBody: new THREE.BoxGeometry(0.115, 0.085, 0.21),
    shoeSole: new THREE.BoxGeometry(0.124, 0.032, 0.222),
    shoeTrim: new THREE.BoxGeometry(0.132, 0.038, 0.228),

    hairCrown: new THREE.SphereGeometry(0.156, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairSide: new THREE.BoxGeometry(0.055, 0.15, 0.15),
    hairBackBob: new THREE.SphereGeometry(0.158, 10, 8, Math.PI * 0.65, Math.PI * 1.7, 0, Math.PI * 0.78),
    hairPonytail: new THREE.CapsuleGeometry(0.048, 0.16, 4, 8),
    hairAfro: new THREE.SphereGeometry(0.215, 12, 10),
    capDome: new THREE.SphereGeometry(0.158, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capBrim: new THREE.CylinderGeometry(0.14, 0.14, 0.016, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    sunhatBrim: new THREE.CylinderGeometry(0.28, 0.3, 0.018, 14),
    sunhatBand: new THREE.CylinderGeometry(0.156, 0.162, 0.04, 12),
    hardHatDome: new THREE.SphereGeometry(0.168, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hardHatRim: new THREE.CylinderGeometry(0.19, 0.195, 0.02, 14),
    hardHatRidge: new THREE.BoxGeometry(0.048, 0.055, 0.29),
    visorBand: new THREE.TorusGeometry(0.152, 0.02, 6, 14),

    mascotHead: new THREE.SphereGeometry(0.275, 14, 12),
    mascotEar: new THREE.SphereGeometry(0.09, 10, 8),
    mascotInnerEar: new THREE.SphereGeometry(0.055, 8, 6),
    mascotMuzzle: new THREE.SphereGeometry(0.11, 10, 8),
    mascotNose: new THREE.SphereGeometry(0.038, 8, 6),
    mascotBelly: new THREE.SphereGeometry(0.19, 10, 8),
    mascotBow: new THREE.ConeGeometry(0.055, 0.09, 6),
    dinoSnout: new THREE.BoxGeometry(0.24, 0.17, 0.22),
    dinoSpike: new THREE.ConeGeometry(0.042, 0.11, 6),
    dinoTail: new THREE.ConeGeometry(0.11, 0.44, 8),

    shadesLens: new THREE.BoxGeometry(0.068, 0.042, 0.016),
    shadesBridge: new THREE.BoxGeometry(0.032, 0.012, 0.014),
    shadesArm: new THREE.BoxGeometry(0.01, 0.012, 0.12),
    crownBase: new THREE.CylinderGeometry(0.115, 0.105, 0.065, 12),
    crownSpike: new THREE.ConeGeometry(0.026, 0.075, 4),
    crownGem: new THREE.OctahedronGeometry(0.018, 0),
    balloonString: new THREE.CylinderGeometry(0.004, 0.004, 0.72, 5),
    balloonBody: new THREE.SphereGeometry(0.155, 12, 10),
    balloonKnot: new THREE.ConeGeometry(0.022, 0.032, 6),
    starCore: new THREE.OctahedronGeometry(0.13, 0),
    starRay: new THREE.ConeGeometry(0.052, 0.17, 4),
    plushBody: new THREE.SphereGeometry(0.09, 10, 8),
    plushHead: new THREE.SphereGeometry(0.078, 10, 8),
    plushEar: new THREE.SphereGeometry(0.028, 6, 6),
    plushLimb: new THREE.SphereGeometry(0.035, 6, 6),
    partyHatCone: new THREE.ConeGeometry(0.088, 0.23, 12),
    partyHatBrim: new THREE.TorusGeometry(0.086, 0.014, 6, 14),
    partyHatStripeLow: new THREE.TorusGeometry(0.064, 0.01, 6, 12),
    partyHatStripeHigh: new THREE.TorusGeometry(0.038, 0.009, 6, 12),
    partyHatPom: new THREE.SphereGeometry(0.032, 8, 6),
    cameraStrapSeg: new THREE.BoxGeometry(0.018, 0.22, 0.01),
    cameraBody: new THREE.BoxGeometry(0.135, 0.082, 0.052),
    cameraTopPlate: new THREE.BoxGeometry(0.138, 0.024, 0.055),
    cameraLens: new THREE.CylinderGeometry(0.028, 0.032, 0.036, 12),
    cameraLensGlass: new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10),
    cameraFlash: new THREE.BoxGeometry(0.028, 0.018, 0.012),
    plushDinoHead: new THREE.BoxGeometry(0.088, 0.072, 0.115),
    plushDinoTail: new THREE.ConeGeometry(0.042, 0.13, 6),
    plushDinoSpike: new THREE.ConeGeometry(0.016, 0.038, 4),
    plushDinoEye: new THREE.SphereGeometry(0.012, 6, 6),
    cottonHaloRing: new THREE.TorusGeometry(0.145, 0.018, 8, 22),
    cottonHaloPuff: new THREE.SphereGeometry(0.024, 8, 6),
    headphonesBand: new THREE.TorusGeometry(0.162, 0.018, 8, 18, Math.PI),
    headphonesCup: new THREE.CylinderGeometry(0.056, 0.056, 0.038, 12),
    headphonesCushion: new THREE.TorusGeometry(0.052, 0.014, 6, 14),
    headphonesLedRing: new THREE.TorusGeometry(0.044, 0.008, 6, 14),
    capeUpper: new THREE.BoxGeometry(0.36, 0.44, 0.022),
    capeLower: new THREE.BoxGeometry(0.46, 0.34, 0.022),
    capeTrimBottom: new THREE.BoxGeometry(0.47, 0.042, 0.028),
    capeTrimSide: new THREE.BoxGeometry(0.026, 0.76, 0.026),
    capeClasp: new THREE.SphereGeometry(0.03, 8, 6),
    capeEmblem: new THREE.OctahedronGeometry(0.05, 0),
    expressRibbon: new THREE.BoxGeometry(0.036, 0.05, 0.008),
    expressDisc: new THREE.CylinderGeometry(0.038, 0.038, 0.012, 12),
    expressStarCore: new THREE.OctahedronGeometry(0.02, 0),
    expressStarRay: new THREE.ConeGeometry(0.009, 0.026, 4),

    burgerBunBottom: new THREE.CylinderGeometry(0.075, 0.072, 0.028, 10),
    burgerPatty: new THREE.CylinderGeometry(0.078, 0.078, 0.024, 10),
    burgerCheese: new THREE.BoxGeometry(0.13, 0.01, 0.13),
    burgerBunTop: new THREE.SphereGeometry(0.078, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    friesBox: new THREE.BoxGeometry(0.09, 0.11, 0.055),
    fryStick: new THREE.BoxGeometry(0.014, 0.095, 0.014),
    cone: new THREE.ConeGeometry(0.055, 0.15, 10),
    scoop: new THREE.SphereGeometry(0.056, 10, 8),
    cherry: new THREE.SphereGeometry(0.016, 6, 6),
    churroStick: new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8),
    churroWrap: new THREE.CylinderGeometry(0.024, 0.021, 0.09, 8),
    cupBody: new THREE.CylinderGeometry(0.052, 0.038, 0.14, 10),
    cupLid: new THREE.SphereGeometry(0.053, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    cupStraw: new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6),

    wrenchShaft: new THREE.BoxGeometry(0.032, 0.34, 0.016),
    wrenchHead: new THREE.TorusGeometry(0.042, 0.015, 6, 10, Math.PI * 1.45),
    broomHandle: new THREE.CylinderGeometry(0.015, 0.015, 1.15, 6),
    broomHead: new THREE.BoxGeometry(0.24, 0.045, 0.065),
    broomBristles: new THREE.BoxGeometry(0.26, 0.14, 0.075),
  };

  return cachedGeos;
}

function resolveAppearance(input: CharacterAppearance): Required<CharacterAppearance> {
  const role = input.role;

  if (role === 'player') {
    return {
      role,
      skinColor: input.skinColor ?? 0xdba57e,
      hairColor: input.hairColor ?? 0x261d19,
      hairStyle: input.hairStyle ?? 'short',
      topColor: input.topColor ?? 0x14b8a6, // Vibrant coastal teal jacket
      accentColor: input.accentColor ?? 0xff6b4a, // Vice coral inner tee
      bottomColor: input.bottomColor ?? 0x1e293b, // Crisp charcoal-navy jeans
      shoeColor: input.shoeColor ?? 0xf8fafc,
      hasSunglasses: input.hasSunglasses ?? false,
      scale: input.scale ?? 1.0,
      mascotVariant: input.mascotVariant ?? 'bear',
      tool: input.tool ?? 'none',
    };
  }

  if (role === 'mechanic') {
    return {
      role,
      skinColor: input.skinColor ?? 0xd8a17a,
      hairColor: input.hairColor ?? 0x3b2a20,
      hairStyle: input.hairStyle ?? 'hard_hat',
      topColor: input.topColor ?? 0x2563eb, // Mechanic blue jumpsuit
      accentColor: input.accentColor ?? 0xfacc15, // High-vis yellow stripes & hat
      bottomColor: input.bottomColor ?? 0x1d4ed8,
      shoeColor: input.shoeColor ?? 0x292524,
      hasSunglasses: input.hasSunglasses ?? false,
      scale: input.scale ?? 1.02,
      mascotVariant: input.mascotVariant ?? 'bear',
      tool: input.tool ?? 'wrench',
    };
  }

  if (role === 'janitor') {
    return {
      role,
      skinColor: input.skinColor ?? 0xcf936c,
      hairColor: input.hairColor ?? 0x2e231c,
      hairStyle: input.hairStyle ?? 'janitor_cap',
      topColor: input.topColor ?? 0x0d9488, // Clean teal uniform
      accentColor: input.accentColor ?? 0x99f6e4,
      bottomColor: input.bottomColor ?? 0x115e59,
      shoeColor: input.shoeColor ?? 0x1f2937,
      hasSunglasses: input.hasSunglasses ?? false,
      scale: input.scale ?? 0.98,
      mascotVariant: input.mascotVariant ?? 'bear',
      tool: input.tool ?? 'broom',
    };
  }

  if (role === 'vendor') {
    return {
      role,
      skinColor: input.skinColor ?? 0xe2ae87,
      hairColor: input.hairColor ?? 0x2b1e17,
      hairStyle: input.hairStyle ?? 'vendor_visor',
      topColor: input.topColor ?? 0xf8fafc,
      accentColor: input.accentColor ?? 0xf97316, // Apron & visor color
      bottomColor: input.bottomColor ?? 0x334155,
      shoeColor: input.shoeColor ?? 0x1e293b,
      hasSunglasses: input.hasSunglasses ?? false,
      scale: input.scale ?? 0.98,
      mascotVariant: input.mascotVariant ?? 'bear',
      tool: input.tool ?? 'none',
    };
  }

  if (role === 'mascot') {
    const variant = input.mascotVariant ?? 'bear';
    const isBear = variant === 'bear';
    return {
      role,
      skinColor: input.skinColor ?? (isBear ? 0xf59e0b : 0x10b981),
      hairColor: input.hairColor ?? (isBear ? 0xfef3c7 : 0xff6b4a),
      hairStyle: input.hairStyle ?? (isBear ? 'mascot_bear' : 'mascot_dino'),
      topColor: input.topColor ?? (isBear ? 0xf59e0b : 0x0ea5e9),
      accentColor: input.accentColor ?? (isBear ? 0xfef3c7 : 0xfbbf24),
      bottomColor: input.bottomColor ?? (isBear ? 0xd97706 : 0x0284c7),
      shoeColor: input.shoeColor ?? (isBear ? 0x78350f : 0xf97316),
      hasSunglasses: false,
      scale: input.scale ?? 1.12,
      mascotVariant: variant,
      tool: 'none',
    };
  }

  // Guest defaults
  return {
    role,
    skinColor: input.skinColor ?? 0xdfa781,
    hairColor: input.hairColor ?? 0x2f2119,
    hairStyle: input.hairStyle ?? 'short',
    topColor: input.topColor ?? 0xff6b4a,
    accentColor: input.accentColor ?? 0xfef08a,
    bottomColor: input.bottomColor ?? 0x3b82f6,
    shoeColor: input.shoeColor ?? 0xf8fafc,
    hasSunglasses: input.hasSunglasses ?? false,
    scale: input.scale ?? 1.0,
    mascotVariant: input.mascotVariant ?? 'bear',
    tool: input.tool ?? 'none',
  };
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Stylized articulated 3D humanoid rig (~1.76m tall, local forward = +Z).
 * Used for both the playable GTA6-style avatar and the living NPC crowd & park staff.
 */
export class CharacterRig {
  public readonly group: THREE.Group;
  public readonly role: CharacterRole;
  public readonly appearance: Required<CharacterAppearance>;

  // Articulated hierarchy pivots
  private readonly pelvisGroup: THREE.Group;
  private readonly torsoGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly leftForearmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly rightForearmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly leftKneePivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly rightKneePivot: THREE.Group;

  // Sockets & dynamic attachments
  private readonly rightHandSocket: THREE.Group;
  private readonly leftHandSocket: THREE.Group;
  private readonly heldItemGroup: THREE.Group;
  private readonly toolGroup: THREE.Group;
  private readonly defaultShadesGroup: THREE.Group | null = null;
  private readonly prizeShadesGroup: THREE.Group;
  private readonly prizeCrownGroup: THREE.Group;
  private readonly prizeStarBalloonGroup: THREE.Group;
  private readonly prizePlushGroup: THREE.Group;
  private readonly prizePartyHatGroup: THREE.Group;
  private readonly prizeCameraStrapGroup: THREE.Group;
  private readonly prizePlushDinoGroup: THREE.Group;
  private readonly prizeCottonCrownGroup: THREE.Group;
  private readonly prizeHeadphonesGroup: THREE.Group;
  private readonly prizeVipCapeGroup: THREE.Group;
  private readonly prizeExpressCharmGroup: THREE.Group;
  private readonly leftSpeedTrim: THREE.Mesh;
  private readonly rightSpeedTrim: THREE.Mesh;
  private readonly mascotTail: THREE.Mesh | null = null;

  // Core body shadow casters (torso/pelvis, head, limbs) for dynamic distance LOD
  private readonly shadowCasters: THREE.Mesh[] = [];
  private shadowsEnabled = true;

  private heldBalloonRoot: THREE.Group | null = null;
  private currentHeldItem: HeldItemType = 'none';
  private walkPhase = Math.random() * Math.PI * 2;
  private readonly basePelvisY = 0.87;
  private readonly cottonHaloBaseY: number;

  constructor(appearanceInput: CharacterAppearance) {
    this.appearance = resolveAppearance(appearanceInput);
    this.role = this.appearance.role;
    const g = getGeos();
    const app = this.appearance;
    const isMascot = this.role === 'mascot';

    this.group = new THREE.Group();
    this.group.scale.setScalar(app.scale);

    // Materials
    const skinMat = getMaterial(app.skinColor, 0.72, 0.02);
    const hairMat = getMaterial(app.hairColor, 0.78, 0.04);
    const topMat = getMaterial(app.topColor, isMascot ? 0.88 : 0.62, 0.04);
    const accentMat = getMaterial(app.accentColor, 0.55, 0.08);
    const bottomMat = getMaterial(app.bottomColor, 0.72, 0.04);
    const shoeMat = getMaterial(app.shoeColor, 0.5, 0.08);
    const soleMat = getMaterial(0xf1f5f9, 0.65, 0.02);
    const beltMat = getMaterial(0x1f2937, 0.55, 0.15);
    const buckleMat = getMaterial(0xfbbf24, 0.3, 0.7);
    const whiteMat = getMaterial(0xffffff, 0.35, 0.05);
    const darkMat = getMaterial(0x111827, 0.25, 0.15);

    // Helper for core body meshes that participate in shadow casting
    const addCoreMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0
    ): THREE.Mesh => {
      const m = addMesh(parent, geo, mat, x, y, z, true);
      this.shadowCasters.push(m);
      return m;
    };

    // ------------------------------------------------------------------------
    // Pelvis
    // ------------------------------------------------------------------------
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, this.basePelvisY, 0);
    this.group.add(this.pelvisGroup);

    addCoreMesh(this.pelvisGroup, g.pelvis, bottomMat, 0, 0, 0);
    if (!isMascot) {
      addMesh(this.pelvisGroup, g.belt, beltMat, 0, 0.065, 0, false);
      addMesh(this.pelvisGroup, g.beltBuckle, buckleMat, 0, 0.065, 0.155, false);
    }

    // ------------------------------------------------------------------------
    // Torso
    // ------------------------------------------------------------------------
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.08, 0);
    this.pelvisGroup.add(this.torsoGroup);

    if (isMascot) {
      const bellyMesh = addCoreMesh(this.torsoGroup, g.torsoMascot, topMat, 0, 0.23, 0);
      bellyMesh.scale.set(1.06, 1.15, 0.96);
      const patch = addMesh(this.torsoGroup, g.mascotBelly, accentMat, 0, 0.22, 0.11, false);
      patch.scale.set(0.9, 1.05, 0.65);

      if (app.mascotVariant === 'bear') {
        // Cute bowtie
        const bowMat = getMaterial(0xff5e4d, 0.45, 0.1);
        const bowL = addMesh(this.torsoGroup, g.mascotBow, bowMat, 0.05, 0.46, 0.19, false);
        bowL.rotation.z = Math.PI * 0.5;
        const bowR = addMesh(this.torsoGroup, g.mascotBow, bowMat, -0.05, 0.46, 0.19, false);
        bowR.rotation.z = -Math.PI * 0.5;
      } else {
        // Astro Dino tail & dorsal spikes
        const tail = addMesh(this.torsoGroup, g.dinoTail, topMat, 0, 0.06, -0.28, false);
        tail.rotation.x = -Math.PI * 0.65;
        this.mascotTail = tail;

        const spikeMat = getMaterial(0xff6b4a, 0.5, 0.1);
        for (let i = 0; i < 3; i++) {
          const sp = addMesh(this.torsoGroup, g.dinoSpike, spikeMat, 0, 0.38 - i * 0.12, -0.23, false);
          sp.rotation.x = -Math.PI * 0.45;
        }
      }
    } else {
      addCoreMesh(this.torsoGroup, g.torso, topMat, 0, 0.22, 0);
      addMesh(this.torsoGroup, g.collar, accentMat, 0, 0.445, 0, false);

      if (this.role === 'player') {
        // Stylish GTA-meets-coastal open jacket lapels + inner contrasting tee stripe
        const innerShirt = addMesh(this.torsoGroup, g.apronPocket, accentMat, 0, 0.23, 0.145, false);
        innerShirt.scale.set(0.85, 3.3, 0.85);
        addMesh(this.torsoGroup, g.jacketLapel, topMat, 0.095, 0.23, 0.145, false);
        addMesh(this.torsoGroup, g.jacketLapel, topMat, -0.095, 0.23, 0.145, false);
      } else if (this.role === 'vendor') {
        // Counter apron & front pocket
        addMesh(this.torsoGroup, g.apronFront, accentMat, 0, 0.12, 0.16, false);
        addMesh(this.torsoGroup, g.apronPocket, whiteMat, 0, 0.04, 0.175, false);
      } else if (this.role === 'mechanic') {
        // High-visibility safety vest stripes
        const hiVis = getMaterial(0xfacc15, 0.4, 0.1, 0xfacc15, 0.18);
        addMesh(this.torsoGroup, g.vestStripe, hiVis, 0.08, 0.23, 0.165, false);
        addMesh(this.torsoGroup, g.vestStripe, hiVis, -0.08, 0.23, 0.165, false);
        addMesh(this.torsoGroup, g.vestStripe, hiVis, 0.08, 0.23, -0.165, false);
        addMesh(this.torsoGroup, g.vestStripe, hiVis, -0.08, 0.23, -0.165, false);
      } else if (this.role === 'janitor') {
        // Crisp uniform chest stripe & name badge
        addMesh(this.torsoGroup, g.apronPocket, accentMat, 0.075, 0.31, 0.165, false).scale.set(0.42, 0.42, 0.5);
      } else {
        // Guest subtle shirt accent stripe
        const chestBand = addMesh(this.torsoGroup, g.belt, accentMat, 0, 0.26, 0, false);
        chestBand.scale.set(1.1, 1.35, 1.08);
      }
    }

    // Torso-mounted Wearable Prizes
    this.prizeCameraStrapGroup = this.buildCameraStrapGroup(g);
    this.prizeCameraStrapGroup.position.set(0, 0.20, isMascot ? 0.245 : 0.165);
    this.prizeCameraStrapGroup.visible = false;
    this.torsoGroup.add(this.prizeCameraStrapGroup);

    this.prizeVipCapeGroup = this.buildVipCapeGroup(g);
    this.prizeVipCapeGroup.position.set(0, 0.42, isMascot ? -0.22 : -0.165);
    this.prizeVipCapeGroup.visible = false;
    this.torsoGroup.add(this.prizeVipCapeGroup);

    this.prizeExpressCharmGroup = this.buildExpressCharmGroup(g);
    this.prizeExpressCharmGroup.position.set(0.085, 0.33, isMascot ? 0.255 : 0.172);
    this.prizeExpressCharmGroup.visible = false;
    this.torsoGroup.add(this.prizeExpressCharmGroup);

    // ------------------------------------------------------------------------
    // Head & Hair / Hat / Mascot Mask
    // ------------------------------------------------------------------------
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, isMascot ? 0.56 : 0.52, 0);
    this.torsoGroup.add(this.headGroup);

    if (isMascot) {
      this.buildMascotHead(g, app.mascotVariant, topMat, accentMat, whiteMat, darkMat);
    } else {
      addMesh(this.headGroup, g.neck, skinMat, 0, -0.04, 0, false);
      const headMesh = addCoreMesh(this.headGroup, g.head, skinMat, 0, 0.12, 0);
      headMesh.scale.set(0.94, 1.05, 0.96);

      // Expressive Eyes & Face (+Z)
      const eyeY = 0.135;
      const eyeZ = 0.126;
      addMesh(this.headGroup, g.eyeWhite, whiteMat, 0.048, eyeY, eyeZ, false);
      addMesh(this.headGroup, g.eyeWhite, whiteMat, -0.048, eyeY, eyeZ, false);
      addMesh(this.headGroup, g.eyePupil, darkMat, 0.048, eyeY, eyeZ + 0.014, false);
      addMesh(this.headGroup, g.eyePupil, darkMat, -0.048, eyeY, eyeZ + 0.014, false);
      addMesh(this.headGroup, g.eyebrow, hairMat, 0.048, eyeY + 0.036, eyeZ + 0.008, false);
      addMesh(this.headGroup, g.eyebrow, hairMat, -0.048, eyeY + 0.036, eyeZ + 0.008, false);
      addMesh(this.headGroup, g.nose, skinMat, 0, 0.105, 0.142, false);

      const smile = addMesh(this.headGroup, g.smile, getMaterial(0x7c2d12, 0.6, 0), 0, 0.072, 0.132, false);
      smile.rotation.z = Math.PI;

      this.buildHairOrHat(g, app.hairStyle, hairMat, accentMat, topMat);

      if (app.hasSunglasses) {
        this.defaultShadesGroup = this.buildShadesGroup(g, 0x0f172a, 0x334155, false);
        this.headGroup.add(this.defaultShadesGroup);
      }
    }

    // Prize sockets on Head
    this.prizeShadesGroup = this.buildShadesGroup(g, 0x22d3c5, 0xff6b4a, true);
    this.prizeShadesGroup.visible = false;
    this.headGroup.add(this.prizeShadesGroup);

    this.prizeCrownGroup = this.buildCrownGroup(g);
    this.prizeCrownGroup.position.set(0, isMascot ? 0.39 : 0.275, 0);
    this.prizeCrownGroup.visible = false;
    this.headGroup.add(this.prizeCrownGroup);

    this.prizePartyHatGroup = this.buildPartyHatGroup(g);
    this.prizePartyHatGroup.position.set(0, isMascot ? 0.40 : 0.27, 0);
    this.prizePartyHatGroup.rotation.z = -0.1;
    this.prizePartyHatGroup.visible = false;
    this.headGroup.add(this.prizePartyHatGroup);

    this.cottonHaloBaseY = isMascot ? 0.50 : 0.37;
    this.prizeCottonCrownGroup = this.buildCottonCrownGroup(g);
    this.prizeCottonCrownGroup.position.set(0, this.cottonHaloBaseY, 0);
    this.prizeCottonCrownGroup.visible = false;
    this.headGroup.add(this.prizeCottonCrownGroup);

    this.prizeHeadphonesGroup = this.buildRetroHeadphonesGroup(g);
    this.prizeHeadphonesGroup.position.set(0, isMascot ? 0.19 : 0.135, 0);
    if (isMascot) {
      this.prizeHeadphonesGroup.scale.setScalar(1.75);
    }
    this.prizeHeadphonesGroup.visible = false;
    this.headGroup.add(this.prizeHeadphonesGroup);

    // ------------------------------------------------------------------------
    // Arms (Character Left = +X, Character Right = -X when facing +Z)
    // ------------------------------------------------------------------------
    const shoulderX = isMascot ? 0.28 : 0.225;
    const shoulderY = isMascot ? 0.37 : 0.4;
    const sleeveMat = this.role === 'guest' ? topMat : topMat;
    const forearmMat = this.role === 'guest' || this.role === 'vendor' ? skinMat : topMat;
    const handMat = isMascot ? accentMat : skinMat;

    // Left Arm (+X)
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.leftArmPivot);
    addCoreMesh(this.leftArmPivot, g.upperArm, sleeveMat, 0, -0.12, 0);

    this.leftForearmPivot = new THREE.Group();
    this.leftForearmPivot.position.set(0, -0.24, 0);
    this.leftArmPivot.add(this.leftForearmPivot);
    addCoreMesh(this.leftForearmPivot, g.forearm, forearmMat, 0, -0.11, 0);
    addMesh(this.leftForearmPivot, g.hand, handMat, 0, -0.23, 0, false);

    this.leftHandSocket = new THREE.Group();
    this.leftHandSocket.position.set(0, -0.24, 0.04);
    this.leftForearmPivot.add(this.leftHandSocket);

    // Star Balloon Prize (attached to left wrist so it doesn't collide with right-hand snacks)
    this.prizeStarBalloonGroup = this.buildStarBalloonGroup(g);
    this.prizeStarBalloonGroup.visible = false;
    this.leftHandSocket.add(this.prizeStarBalloonGroup);

    // Plush Bear Prize (clipped stylishly on left hip/side)
    this.prizePlushGroup = this.buildPlushBearGroup(g);
    this.prizePlushGroup.position.set(0.21, 0.02, 0.08);
    this.prizePlushGroup.rotation.y = 0.4;
    this.prizePlushGroup.visible = false;
    this.pelvisGroup.add(this.prizePlushGroup);

    // Plush Dino Prize (cute teal mini plush dino clipped at left hip/side)
    this.prizePlushDinoGroup = this.buildPlushDinoGroup(g);
    this.prizePlushDinoGroup.position.set(0.21, 0.03, 0.06);
    this.prizePlushDinoGroup.rotation.y = 0.45;
    this.prizePlushDinoGroup.visible = false;
    this.pelvisGroup.add(this.prizePlushDinoGroup);

    // Right Arm (-X)
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(-shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.rightArmPivot);
    addCoreMesh(this.rightArmPivot, g.upperArm, sleeveMat, 0, -0.12, 0);

    this.rightForearmPivot = new THREE.Group();
    this.rightForearmPivot.position.set(0, -0.24, 0);
    this.rightArmPivot.add(this.rightForearmPivot);
    addCoreMesh(this.rightForearmPivot, g.forearm, forearmMat, 0, -0.11, 0);
    addMesh(this.rightForearmPivot, g.hand, handMat, 0, -0.23, 0, false);

    this.rightHandSocket = new THREE.Group();
    this.rightHandSocket.position.set(0, -0.24, 0.055);
    this.rightForearmPivot.add(this.rightHandSocket);

    this.heldItemGroup = new THREE.Group();
    this.rightHandSocket.add(this.heldItemGroup);

    this.toolGroup = new THREE.Group();
    this.rightHandSocket.add(this.toolGroup);
    this.buildTool(g, app.tool);

    // ------------------------------------------------------------------------
    // Legs & Shoes (soles sit right at y = 0)
    // ------------------------------------------------------------------------
    const hipX = isMascot ? 0.12 : 0.098;
    const speedGlowMat = getMaterial(0x22d3c5, 0.25, 0.3, 0x22d3c5, 0.85);

    // Left Leg (+X)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(hipX, -0.04, 0);
    this.pelvisGroup.add(this.leftLegPivot);
    addCoreMesh(this.leftLegPivot, g.thigh, bottomMat, 0, -0.19, 0);

    this.leftKneePivot = new THREE.Group();
    this.leftKneePivot.position.set(0, -0.39, 0);
    this.leftLegPivot.add(this.leftKneePivot);
    addCoreMesh(this.leftKneePivot, g.shin, bottomMat, 0, -0.19, 0);
    addMesh(this.leftKneePivot, g.shoeBody, shoeMat, 0, -0.38, 0.045, false);
    addMesh(this.leftKneePivot, g.shoeSole, soleMat, 0, -0.424, 0.045, false);
    this.leftSpeedTrim = addMesh(this.leftKneePivot, g.shoeTrim, speedGlowMat, 0, -0.405, 0.045, false);
    this.leftSpeedTrim.visible = false;

    // Right Leg (-X)
    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(-hipX, -0.04, 0);
    this.pelvisGroup.add(this.rightLegPivot);
    addCoreMesh(this.rightLegPivot, g.thigh, bottomMat, 0, -0.19, 0);

    this.rightKneePivot = new THREE.Group();
    this.rightKneePivot.position.set(0, -0.39, 0);
    this.rightLegPivot.add(this.rightKneePivot);
    addCoreMesh(this.rightKneePivot, g.shin, bottomMat, 0, -0.19, 0);
    addMesh(this.rightKneePivot, g.shoeBody, shoeMat, 0, -0.38, 0.045, false);
    addMesh(this.rightKneePivot, g.shoeSole, soleMat, 0, -0.424, 0.045, false);
    this.rightSpeedTrim = addMesh(this.rightKneePivot, g.shoeTrim, speedGlowMat, 0, -0.405, 0.045, false);
    this.rightSpeedTrim.visible = false;
  }

  private buildMascotHead(
    g: SharedGeos,
    variant: 'bear' | 'dino',
    primaryMat: THREE.Material,
    accentMat: THREE.Material,
    whiteMat: THREE.Material,
    darkMat: THREE.Material
  ): void {
    const headMesh = addMesh(this.headGroup, g.mascotHead, primaryMat, 0, 0.14, 0, true);
    this.shadowCasters.push(headMesh);
    if (variant === 'bear') {
      // Sunny Bear: oversized round ears, warm muzzle, cheerful cheeks
      headMesh.scale.set(1.06, 0.98, 1.0);
      addMesh(this.headGroup, g.mascotEar, primaryMat, 0.21, 0.35, 0, false);
      addMesh(this.headGroup, g.mascotEar, primaryMat, -0.21, 0.35, 0, false);
      addMesh(this.headGroup, g.mascotInnerEar, accentMat, 0.21, 0.35, 0.045, false);
      addMesh(this.headGroup, g.mascotInnerEar, accentMat, -0.21, 0.35, 0.045, false);

      const muzzle = addMesh(this.headGroup, g.mascotMuzzle, accentMat, 0, 0.08, 0.24, false);
      muzzle.scale.set(1.15, 0.85, 0.85);
      addMesh(this.headGroup, g.mascotNose, darkMat, 0, 0.115, 0.325, false);

      // Oversized joyful eyes
      const eyeL = addMesh(this.headGroup, g.eyeWhite, whiteMat, 0.1, 0.2, 0.23, false);
      eyeL.scale.setScalar(1.7);
      const eyeR = addMesh(this.headGroup, g.eyeWhite, whiteMat, -0.1, 0.2, 0.23, false);
      eyeR.scale.setScalar(1.7);
      const pupL = addMesh(this.headGroup, g.eyePupil, darkMat, 0.1, 0.2, 0.258, false);
      pupL.scale.setScalar(1.65);
      const pupR = addMesh(this.headGroup, g.eyePupil, darkMat, -0.1, 0.2, 0.258, false);
      pupR.scale.setScalar(1.65);

      const cheekMat = getMaterial(0xfb7185, 0.7, 0);
      const cheekL = addMesh(this.headGroup, g.nose, cheekMat, 0.16, 0.11, 0.21, false);
      cheekL.scale.set(1.8, 1.2, 0.6);
      const cheekR = addMesh(this.headGroup, g.nose, cheekMat, -0.16, 0.11, 0.21, false);
      cheekR.scale.set(1.8, 1.2, 0.6);
    } else {
      // Astro Dino: rounded snout, sunny coral crest spikes, glowing astro visor!
      headMesh.scale.set(0.98, 1.0, 1.08);
      addMesh(this.headGroup, g.dinoSnout, primaryMat, 0, 0.09, 0.24, false);

      const crestMat = getMaterial(0xff6b4a, 0.5, 0.1);
      for (let i = 0; i < 4; i++) {
        const ang = -0.3 + i * 0.45;
        const sp = addMesh(
          this.headGroup,
          g.dinoSpike,
          crestMat,
          0,
          0.14 + Math.cos(ang) * 0.29,
          Math.sin(ang) * -0.26,
          false
        );
        sp.rotation.x = -ang;
      }

      // Friendly Dino Eyes
      const eyeL = addMesh(this.headGroup, g.eyeWhite, whiteMat, 0.105, 0.21, 0.22, false);
      eyeL.scale.setScalar(1.75);
      const eyeR = addMesh(this.headGroup, g.eyeWhite, whiteMat, -0.105, 0.21, 0.22, false);
      eyeR.scale.setScalar(1.75);
      const pupL = addMesh(this.headGroup, g.eyePupil, darkMat, 0.105, 0.21, 0.248, false);
      pupL.scale.setScalar(1.6);
      const pupR = addMesh(this.headGroup, g.eyePupil, darkMat, -0.105, 0.21, 0.248, false);
      pupR.scale.setScalar(1.6);

      // Glowing Astro goggles band on forehead
      const visorMat = getMaterial(0xfbbf24, 0.2, 0.5, 0xfbbf24, 0.45);
      const goggleL = addMesh(this.headGroup, g.shadesLens, visorMat, 0.08, 0.31, 0.22, false);
      goggleL.scale.set(1.4, 1.4, 1.4);
      const goggleR = addMesh(this.headGroup, g.shadesLens, visorMat, -0.08, 0.31, 0.22, false);
      goggleR.scale.set(1.4, 1.4, 1.4);
    }
  }

  private buildHairOrHat(
    g: SharedGeos,
    style: HairStyle,
    hairMat: THREE.Material,
    accentMat: THREE.Material,
    topMat: THREE.Material
  ): void {
    switch (style) {
      case 'short': {
        const crown = addMesh(this.headGroup, g.hairCrown, hairMat, 0, 0.145, -0.008, false);
        crown.scale.set(0.98, 1.05, 1.02);
        break;
      }
      case 'bob': {
        addMesh(this.headGroup, g.hairCrown, hairMat, 0, 0.145, -0.005, false);
        const back = addMesh(this.headGroup, g.hairBackBob, hairMat, 0, 0.12, -0.015, false);
        back.rotation.y = Math.PI;
        addMesh(this.headGroup, g.hairSide, hairMat, 0.128, 0.09, -0.02, false);
        addMesh(this.headGroup, g.hairSide, hairMat, -0.128, 0.09, -0.02, false);
        break;
      }
      case 'ponytail': {
        addMesh(this.headGroup, g.hairCrown, hairMat, 0, 0.145, -0.006, false);
        const pony = addMesh(this.headGroup, g.hairPonytail, hairMat, 0, 0.11, -0.175, false);
        pony.rotation.x = 0.42;
        break;
      }
      case 'afro': {
        const afro = addMesh(this.headGroup, g.hairAfro, hairMat, 0, 0.19, -0.025, false);
        afro.scale.set(1.05, 0.96, 1.02);
        break;
      }
      case 'cap': {
        addMesh(this.headGroup, g.capDome, accentMat, 0, 0.155, -0.005, false);
        const brim = addMesh(this.headGroup, g.capBrim, accentMat, 0, 0.165, 0.1, false);
        brim.rotation.x = 0.08;
        break;
      }
      case 'sunhat': {
        const strawMat = getMaterial(0xf3d7a1, 0.85, 0.02);
        addMesh(this.headGroup, g.capDome, strawMat, 0, 0.165, 0, false);
        addMesh(this.headGroup, g.sunhatBrim, strawMat, 0, 0.175, 0, false);
        addMesh(this.headGroup, g.sunhatBand, accentMat, 0, 0.195, 0, false);
        break;
      }
      case 'hard_hat': {
        const hatMat = getMaterial(0xfacc15, 0.35, 0.15);
        addMesh(this.headGroup, g.hardHatDome, hatMat, 0, 0.16, 0, false);
        addMesh(this.headGroup, g.hardHatRim, hatMat, 0, 0.165, 0.015, false);
        addMesh(this.headGroup, g.hardHatRidge, hatMat, 0, 0.305, 0, false);
        break;
      }
      case 'janitor_cap': {
        addMesh(this.headGroup, g.capDome, topMat, 0, 0.155, -0.004, false);
        const brim = addMesh(this.headGroup, g.capBrim, getMaterial(0x0f172a, 0.5, 0.1), 0, 0.165, 0.1, false);
        brim.rotation.x = 0.1;
        break;
      }
      case 'vendor_visor': {
        addMesh(this.headGroup, g.hairCrown, hairMat, 0, 0.145, -0.006, false);
        const band = addMesh(this.headGroup, g.visorBand, accentMat, 0, 0.185, 0, false);
        band.rotation.x = Math.PI * 0.5;
        const brim = addMesh(this.headGroup, g.capBrim, accentMat, 0, 0.18, 0.105, false);
        brim.rotation.x = 0.1;
        break;
      }
      default:
        break;
    }
  }

  private buildShadesGroup(
    g: SharedGeos,
    lensColor: number,
    frameColor: number,
    glow: boolean
  ): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(0, 0.138, 0.145);

    const lensMat = getMaterial(
      lensColor,
      0.12,
      0.85,
      glow ? lensColor : 0x000000,
      glow ? 0.55 : 0
    );
    const frameMat = getMaterial(
      frameColor,
      0.25,
      0.6,
      glow ? frameColor : 0x000000,
      glow ? 0.3 : 0
    );

    addMesh(grp, g.shadesLens, lensMat, 0.048, 0, 0, false);
    addMesh(grp, g.shadesLens, lensMat, -0.048, 0, 0, false);
    addMesh(grp, g.shadesBridge, frameMat, 0, 0.006, 0, false);
    addMesh(grp, g.shadesArm, frameMat, 0.088, 0.004, -0.06, false);
    addMesh(grp, g.shadesArm, frameMat, -0.088, 0.004, -0.06, false);

    return grp;
  }

  private buildCrownGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const goldMat = getMaterial(0xfbbf24, 0.2, 0.9, 0xf59e0b, 0.25);
    const rubyMat = getMaterial(0xf43f5e, 0.15, 0.3, 0xf43f5e, 0.65);
    const tealGemMat = getMaterial(0x22d3c5, 0.15, 0.3, 0x22d3c5, 0.65);

    addMesh(grp, g.crownBase, goldMat, 0, 0.03, 0, false);
    const points = 5;
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const sx = Math.sin(a) * 0.105;
      const sz = Math.cos(a) * 0.105;
      addMesh(grp, g.crownSpike, goldMat, sx, 0.09, sz, false);
      addMesh(grp, g.crownGem, i % 2 === 0 ? rubyMat : tealGemMat, sx * 1.07, 0.035, sz * 1.07, false);
    }
    return grp;
  }

  private buildStarBalloonGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const strMat = getMaterial(0xf8fafc, 0.5, 0);
    const starMat = getMaterial(0xff6b4a, 0.25, 0.2, 0xff9e3d, 0.85);

    addMesh(grp, g.balloonString, strMat, 0, 0.38, 0, false);

    const starHead = new THREE.Group();
    starHead.position.set(0, 0.84, 0);
    grp.add(starHead);

    addMesh(starHead, g.starCore, starMat, 0, 0, 0, false);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const ray = addMesh(
        starHead,
        g.starRay,
        starMat,
        Math.sin(ang) * 0.11,
        Math.cos(ang) * 0.11,
        0,
        false
      );
      ray.rotation.z = -ang;
    }

    return grp;
  }

  private buildPlushBearGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const furMat = getMaterial(0xd97706, 0.9, 0.0);
    const creamMat = getMaterial(0xfef3c7, 0.88, 0.0);
    const bowMat = getMaterial(0xf43f5e, 0.5, 0.05);

    addMesh(grp, g.plushBody, furMat, 0, 0, 0, false);
    addMesh(grp, g.plushHead, furMat, 0, 0.125, 0.01, false);
    addMesh(grp, g.plushEar, furMat, 0.06, 0.19, 0.01, false);
    addMesh(grp, g.plushEar, furMat, -0.06, 0.19, 0.01, false);
    addMesh(grp, g.plushEar, creamMat, 0, 0.115, 0.072, false);
    addMesh(grp, g.plushLimb, furMat, 0.075, -0.04, 0.04, false);
    addMesh(grp, g.plushLimb, furMat, -0.075, -0.04, 0.04, false);
    const bow = addMesh(grp, g.plushEar, bowMat, 0, 0.068, 0.072, false);
    bow.scale.set(1.5, 0.7, 0.6);

    return grp;
  }

  private buildPartyHatGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const coneMat = getMaterial(0xec4899, 0.45, 0.08);
    const brimMat = getMaterial(0xfde047, 0.4, 0.1, 0xfde047, 0.18);
    const stripeCyanMat = getMaterial(0x22d3c5, 0.35, 0.1, 0x22d3c5, 0.25);
    const stripeGoldMat = getMaterial(0xfbbf24, 0.35, 0.15, 0xfbbf24, 0.22);
    const pomMat = getMaterial(0xfef08a, 0.5, 0.05, 0xf472b6, 0.55);

    addMesh(grp, g.partyHatCone, coneMat, 0, 0.115, 0, false);

    const brim = addMesh(grp, g.partyHatBrim, brimMat, 0, 0.008, 0, false);
    brim.rotation.x = Math.PI * 0.5;

    const stripeLow = addMesh(grp, g.partyHatStripeLow, stripeCyanMat, 0, 0.068, 0, false);
    stripeLow.rotation.x = Math.PI * 0.5;

    const stripeHigh = addMesh(grp, g.partyHatStripeHigh, stripeGoldMat, 0, 0.135, 0, false);
    stripeHigh.rotation.x = Math.PI * 0.5;

    addMesh(grp, g.partyHatPom, pomMat, 0, 0.238, 0, false);

    return grp;
  }

  private buildCameraStrapGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const strapMat = getMaterial(0x334155, 0.75, 0.05);
    const bodyMat = getMaterial(0x1e293b, 0.68, 0.12);
    const chromeMat = getMaterial(0xcbd5e1, 0.24, 0.82);
    const lensRingMat = getMaterial(0x94a3b8, 0.22, 0.85);
    const glassMat = getMaterial(0x0ea5e9, 0.1, 0.9, 0x0284c7, 0.28);
    const flashMat = getMaterial(0xfef08a, 0.2, 0.1, 0xfbbf24, 0.45);
    const shutterMat = getMaterial(0xff6b4a, 0.35, 0.2);

    // Lanyard straps draping from collar to camera shoulders
    const strapL = addMesh(grp, g.cameraStrapSeg, strapMat, 0.062, 0.13, -0.025, false);
    strapL.rotation.z = -0.14;
    strapL.rotation.x = -0.18;
    const strapR = addMesh(grp, g.cameraStrapSeg, strapMat, -0.062, 0.13, -0.025, false);
    strapR.rotation.z = 0.14;
    strapR.rotation.x = -0.18;

    // Retro body & metallic top plate
    addMesh(grp, g.cameraBody, bodyMat, 0, 0, 0.015, false);
    addMesh(grp, g.cameraTopPlate, chromeMat, 0, 0.044, 0.015, false);

    // Protruding lens & reflective glass element
    const lens = addMesh(grp, g.cameraLens, lensRingMat, 0.008, -0.004, 0.046, false);
    lens.rotation.x = Math.PI * 0.5;
    const glass = addMesh(grp, g.cameraLensGlass, glassMat, 0.008, -0.004, 0.064, false);
    glass.rotation.x = Math.PI * 0.5;

    // Warm flash & red shutter button
    addMesh(grp, g.cameraFlash, flashMat, -0.042, 0.044, 0.042, false);
    const shutter = addMesh(grp, g.cameraFlash, shutterMat, 0.046, 0.06, 0.015, false);
    shutter.scale.set(0.55, 0.55, 0.9);

    return grp;
  }

  private buildPlushDinoGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const tealMat = getMaterial(0x10b981, 0.88, 0.02);
    const darkTealMat = getMaterial(0x059669, 0.88, 0.02);
    const bellyMat = getMaterial(0xd1fae5, 0.88, 0.0);
    const spikeMat = getMaterial(0xff6b4a, 0.55, 0.05);
    const eyeMat = getMaterial(0x0f172a, 0.2, 0.1);

    const body = addMesh(grp, g.plushBody, tealMat, 0, 0, 0, false);
    body.scale.set(0.95, 1.05, 0.92);
    const belly = addMesh(grp, g.plushBody, bellyMat, 0, -0.005, 0.048, false);
    belly.scale.set(0.66, 0.75, 0.5);

    addMesh(grp, g.plushDinoHead, tealMat, 0, 0.115, 0.024, false);
    addMesh(grp, g.plushDinoEye, eyeMat, 0.042, 0.13, 0.062, false);
    addMesh(grp, g.plushDinoEye, eyeMat, -0.042, 0.13, 0.062, false);

    // Cute stubby arms & feet
    const armL = addMesh(grp, g.plushLimb, darkTealMat, 0.072, 0.025, 0.048, false);
    armL.scale.setScalar(0.8);
    const armR = addMesh(grp, g.plushLimb, darkTealMat, -0.072, 0.025, 0.048, false);
    armR.scale.setScalar(0.8);
    addMesh(grp, g.plushLimb, darkTealMat, 0.052, -0.078, 0.02, false);
    addMesh(grp, g.plushLimb, darkTealMat, -0.052, -0.078, 0.02, false);

    // Mini tail
    const tail = addMesh(grp, g.plushDinoTail, tealMat, 0, -0.02, -0.098, false);
    tail.rotation.x = -Math.PI * 0.62;

    // Coral dorsal spikes
    const sp1 = addMesh(grp, g.plushDinoSpike, spikeMat, 0, 0.165, 0.01, false);
    sp1.rotation.x = -0.25;
    const sp2 = addMesh(grp, g.plushDinoSpike, spikeMat, 0, 0.11, -0.052, false);
    sp2.rotation.x = -0.95;
    const sp3 = addMesh(grp, g.plushDinoSpike, spikeMat, 0, 0.04, -0.088, false);
    sp3.rotation.x = -1.25;

    return grp;
  }

  private buildCottonCrownGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const haloMat = getMaterial(0xf9a8d4, 0.25, 0.1, 0xf472b6, 0.85);
    const cyanPuffMat = getMaterial(0x67e8f9, 0.3, 0.1, 0x22d3ee, 0.8);
    const lilacPuffMat = getMaterial(0xd8b4fe, 0.3, 0.1, 0xc084fc, 0.8);

    const ring = addMesh(grp, g.cottonHaloRing, haloMat, 0, 0, 0, false);
    ring.rotation.x = Math.PI * 0.5;

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const mat = i % 2 === 0 ? cyanPuffMat : lilacPuffMat;
      addMesh(grp, g.cottonHaloPuff, mat, Math.cos(ang) * 0.145, 0.015, Math.sin(ang) * 0.145, false);
    }

    return grp;
  }

  private buildRetroHeadphonesGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const bandMat = getMaterial(0x1e1b4b, 0.32, 0.45);
    const cupMat = getMaterial(0x312e81, 0.28, 0.55);
    const cushionMat = getMaterial(0x0f172a, 0.85, 0.05);
    const ledVioletMat = getMaterial(0xc084fc, 0.18, 0.3, 0xa855f7, 0.95);
    const ledCyanMat = getMaterial(0x22d3c5, 0.2, 0.3, 0x22d3c5, 0.7);

    // Over-the-head arch
    addMesh(grp, g.headphonesBand, bandMat, 0, 0, 0, false);
    const topGlow = addMesh(grp, g.cameraFlash, ledCyanMat, 0, 0.172, 0, false);
    topGlow.scale.set(2.4, 0.65, 1.2);

    // Left & right over-ear cups (+X / -X)
    for (const side of [1, -1]) {
      const cup = addMesh(grp, g.headphonesCup, cupMat, side * 0.162, 0, 0, false);
      cup.rotation.z = Math.PI * 0.5;

      const cushion = addMesh(grp, g.headphonesCushion, cushionMat, side * 0.144, 0, 0, false);
      cushion.rotation.y = Math.PI * 0.5;

      const ledRing = addMesh(grp, g.headphonesLedRing, ledVioletMat, side * 0.184, 0, 0, false);
      ledRing.rotation.y = Math.PI * 0.5;
    }

    return grp;
  }

  private buildVipCapeGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const crimsonMat = getMaterial(0xdc2626, 0.52, 0.08, 0x7f1d1d, 0.16);
    const goldMat = getMaterial(0xfbbf24, 0.24, 0.86, 0xf59e0b, 0.32);

    // Flowing heroic crimson cape panels hanging from shoulder pivot
    addMesh(grp, g.capeUpper, crimsonMat, 0, -0.22, -0.015, false);
    const lower = addMesh(grp, g.capeLower, crimsonMat, 0, -0.57, -0.032, false);
    lower.rotation.x = 0.08;

    // Gold trim along bottom hem & sides
    addMesh(grp, g.capeTrimBottom, goldMat, 0, -0.73, -0.044, false);
    const sideL = addMesh(grp, g.capeTrimSide, goldMat, 0.195, -0.37, -0.025, false);
    sideL.rotation.z = 0.065;
    const sideR = addMesh(grp, g.capeTrimSide, goldMat, -0.195, -0.37, -0.025, false);
    sideR.rotation.z = -0.065;

    // Twin gleaming gold shoulder clasps
    addMesh(grp, g.capeClasp, goldMat, 0.165, 0.005, 0.035, false);
    addMesh(grp, g.capeClasp, goldMat, -0.165, 0.005, 0.035, false);

    // Champion gold crest emblem on back
    const emblem = addMesh(grp, g.capeEmblem, goldMat, 0, -0.31, -0.032, false);
    emblem.scale.set(1.15, 1.35, 0.35);

    grp.rotation.x = 0.14;
    return grp;
  }

  private buildExpressCharmGroup(g: SharedGeos): THREE.Group {
    const grp = new THREE.Group();
    const ribbonMat = getMaterial(0xe11d48, 0.55, 0.1);
    const goldMat = getMaterial(0xfbbf24, 0.18, 0.92, 0xf59e0b, 0.45);
    const starGlowMat = getMaterial(0xfef08a, 0.15, 0.6, 0xfbbf24, 0.85);

    addMesh(grp, g.expressRibbon, ribbonMat, 0, 0.028, -0.003, false);

    const disc = addMesh(grp, g.expressDisc, goldMat, 0, 0, 0, false);
    disc.rotation.x = Math.PI * 0.5;

    const starGrp = new THREE.Group();
    starGrp.position.set(0, 0, 0.008);
    grp.add(starGrp);
    const core = addMesh(starGrp, g.expressStarCore, starGlowMat, 0, 0, 0, false);
    core.scale.set(1, 1, 0.45);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const ray = addMesh(
        starGrp,
        g.expressStarRay,
        starGlowMat,
        Math.sin(ang) * 0.018,
        Math.cos(ang) * 0.018,
        0,
        false
      );
      ray.rotation.z = -ang;
      ray.scale.set(1, 1, 0.45);
    }

    return grp;
  }

  private buildTool(g: SharedGeos, tool: ToolType): void {
    this.toolGroup.clear();
    if (tool === 'none') return;

    if (tool === 'wrench') {
      const metalMat = getMaterial(0xcbd5e1, 0.25, 0.85);
      const gripMat = getMaterial(0xef4444, 0.6, 0.1);
      const shaft = addMesh(this.toolGroup, g.wrenchShaft, metalMat, 0, 0.02, 0.14, false);
      shaft.rotation.x = Math.PI * 0.5;
      const head = addMesh(this.toolGroup, g.wrenchHead, metalMat, 0, 0.02, 0.31, false);
      head.rotation.y = Math.PI * 0.5;
      const grip = addMesh(this.toolGroup, g.churroWrap, gripMat, 0, 0.02, 0.02, false);
      grip.rotation.x = Math.PI * 0.5;
      grip.scale.set(0.95, 1.1, 0.95);
    } else if (tool === 'broom') {
      const woodMat = getMaterial(0xb45309, 0.78, 0.04);
      const headMat = getMaterial(0x0f766e, 0.55, 0.08);
      const bristleMat = getMaterial(0xfde68a, 0.9, 0.0);

      const broom = new THREE.Group();
      broom.rotation.x = 0.22;
      this.toolGroup.add(broom);

      addMesh(broom, g.broomHandle, woodMat, 0, -0.12, 0.05, false);
      addMesh(broom, g.broomHead, headMat, 0, -0.7, 0.05, false);
      addMesh(broom, g.broomBristles, bristleMat, 0, -0.78, 0.05, false);
    }
  }

  /**
   * Attaches a stylized 3D food, drink, or balloon prop to the character's right hand.
   */
  public setHeldItem(item: HeldItemType): void {
    if (this.currentHeldItem === item) return;
    this.currentHeldItem = item;
    this.heldItemGroup.clear();
    this.heldBalloonRoot = null;

    // Show worker tool only when no food/balloon item is held
    this.toolGroup.visible = item === 'none';

    if (item === 'none') return;
    const g = getGeos();

    switch (item) {
      case 'burger': {
        const bunMat = getMaterial(0xd9944a, 0.72, 0.02);
        const pattyMat = getMaterial(0x5c2d16, 0.85, 0.02);
        const cheeseMat = getMaterial(0xfacc15, 0.5, 0.05);
        const lettuceMat = getMaterial(0x22c55e, 0.75, 0.02);

        addMesh(this.heldItemGroup, g.burgerBunBottom, bunMat, 0, 0.02, 0.04, false);
        addMesh(this.heldItemGroup, g.burgerPatty, pattyMat, 0, 0.045, 0.04, false);
        const cheese = addMesh(this.heldItemGroup, g.burgerCheese, cheeseMat, 0, 0.06, 0.04, false);
        cheese.rotation.y = 0.4;
        const lettuce = addMesh(this.heldItemGroup, g.burgerCheese, lettuceMat, 0, 0.072, 0.04, false);
        lettuce.rotation.y = 1.1;
        addMesh(this.heldItemGroup, g.burgerBunTop, bunMat, 0, 0.075, 0.04, false);
        break;
      }
      case 'fries': {
        const boxMat = getMaterial(0xef4444, 0.5, 0.05);
        const fryMat = getMaterial(0xfbbf24, 0.65, 0.02);
        addMesh(this.heldItemGroup, g.friesBox, boxMat, 0, 0.05, 0.04, false);
        const offsets = [-0.028, -0.012, 0.005, 0.02, 0.032];
        for (let i = 0; i < offsets.length; i++) {
          const fry = addMesh(
            this.heldItemGroup,
            g.fryStick,
            fryMat,
            offsets[i],
            0.11 + (i % 2) * 0.015,
            0.04 + (i % 3 - 1) * 0.01,
            false
          );
          fry.rotation.z = (offsets[i] ?? 0) * -4;
        }
        break;
      }
      case 'icecream': {
        const coneMat = getMaterial(0xd99b52, 0.78, 0.02);
        const scoopAMat = getMaterial(0xfb7185, 0.55, 0.05);
        const scoopBMat = getMaterial(0xfef08a, 0.55, 0.05);
        const cherryMat = getMaterial(0xe11d48, 0.25, 0.15);

        const cone = addMesh(this.heldItemGroup, g.cone, coneMat, 0, 0.04, 0.04, false);
        cone.rotation.x = Math.PI;
        addMesh(this.heldItemGroup, g.scoop, scoopAMat, 0, 0.13, 0.04, false);
        const topScoop = addMesh(this.heldItemGroup, g.scoop, scoopBMat, 0, 0.185, 0.04, false);
        topScoop.scale.setScalar(0.78);
        addMesh(this.heldItemGroup, g.cherry, cherryMat, 0, 0.23, 0.04, false);
        break;
      }
      case 'churro': {
        const churroMat = getMaterial(0xc27834, 0.8, 0.02);
        const wrapMat = getMaterial(0xfef3c7, 0.85, 0.0);
        const stick = addMesh(this.heldItemGroup, g.churroStick, churroMat, 0, 0.09, 0.05, false);
        stick.rotation.x = 0.25;
        const wrap = addMesh(this.heldItemGroup, g.churroWrap, wrapMat, 0, 0.02, 0.035, false);
        wrap.rotation.x = 0.25;
        break;
      }
      case 'smoothie': {
        const cupMat = getMaterial(0x14b8a6, 0.3, 0.1);
        const lidMat = getMaterial(0xf8fafc, 0.25, 0.1);
        const strawMat = getMaterial(0xff5e4d, 0.4, 0.05);
        addMesh(this.heldItemGroup, g.cupBody, cupMat, 0, 0.06, 0.04, false);
        addMesh(this.heldItemGroup, g.cupLid, lidMat, 0, 0.13, 0.04, false);
        const straw = addMesh(this.heldItemGroup, g.cupStraw, strawMat, 0.01, 0.19, 0.04, false);
        straw.rotation.z = -0.22;
        break;
      }
      case 'balloon': {
        const palette = [0xff5e4d, 0x22d3c5, 0xfbbf24, 0xf472b6, 0x38bdf8, 0xa855f7];
        const color = palette[Math.floor(Math.random() * palette.length)] ?? 0xff5e4d;
        const strMat = getMaterial(0xf8fafc, 0.5, 0);
        const balMat = getMaterial(color, 0.18, 0.18, color, 0.15);

        const root = new THREE.Group();
        addMesh(root, g.balloonString, strMat, 0, 0.36, 0, false);
        addMesh(root, g.balloonKnot, balMat, 0, 0.72, 0, false);
        const body = addMesh(root, g.balloonBody, balMat, 0, 0.89, 0, false);
        body.scale.set(0.95, 1.16, 0.95);

        this.heldBalloonRoot = root;
        this.heldItemGroup.add(root);
        break;
      }
    }
  }

  public getHeldItem(): HeldItemType {
    return this.currentHeldItem;
  }

  /**
   * Toggles shadow casting on core body meshes (torso/head/limbs) for camera-distance LOD.
   */
  public setCastShadow(enabled: boolean): void {
    if (this.shadowsEnabled === enabled) return;
    this.shadowsEnabled = enabled;
    for (let i = 0; i < this.shadowCasters.length; i++) {
      this.shadowCasters[i].castShadow = enabled;
    }
  }

  /**
   * Visibly equips unlocked carnival wearable prizes directly onto the character rig.
   */
  public setEquippedPrizes(prizes: WearablePrizeId[]): void {
    const set = new Set<WearablePrizeId>(prizes);
    const hasNeonShades = set.has('neon_shades');
    const hasBear = set.has('plush_bear');
    const hasDino = set.has('plush_dino');
    const hasCrown = set.has('golden_crown');
    const hasPartyHat = set.has('party_hat');

    this.prizeShadesGroup.visible = hasNeonShades;
    if (this.defaultShadesGroup) {
      this.defaultShadesGroup.visible = !hasNeonShades;
    }
    this.prizeCrownGroup.visible = hasCrown;
    this.prizeStarBalloonGroup.visible = set.has('star_balloon');
    this.prizePlushGroup.visible = hasBear;
    this.prizePartyHatGroup.visible = hasPartyHat;
    this.prizeCameraStrapGroup.visible = set.has('camera_strap');
    this.prizePlushDinoGroup.visible = hasDino;
    this.prizeCottonCrownGroup.visible = set.has('cotton_crown');
    this.prizeHeadphonesGroup.visible = set.has('retro_headphones');
    this.prizeVipCapeGroup.visible = set.has('vip_cape');
    this.prizeExpressCharmGroup.visible = set.has('express_charm');

    // Keep Plush Dino & Plush Bear neatly spaced along the left hip if both are equipped
    if (hasBear && hasDino) {
      this.prizePlushDinoGroup.position.set(0.22, 0.03, -0.08);
      this.prizePlushDinoGroup.rotation.y = 1.15;
    } else {
      this.prizePlushDinoGroup.position.set(0.21, 0.03, 0.06);
      this.prizePlushDinoGroup.rotation.y = 0.45;
    }

    // Float Cotton Candy Halo slightly higher when paired with crown or party hat
    const haloLift = hasPartyHat ? 0.14 : hasCrown ? 0.06 : 0;
    this.prizeCottonCrownGroup.position.y = this.cottonHaloBaseY + haloLift;

    const hasSpeedSneakers = set.has('speed_sneakers');
    this.leftSpeedTrim.visible = hasSpeedSneakers;
    this.rightSpeedTrim.visible = hasSpeedSneakers;
  }

  /**
   * Smooth procedural articulation cycle supporting walking, sprinting, jumping,
   * ride sitting, eating, waving, worker tools, and mascot dancing.
   */
  public animate(dt: number, speed: number, elapsed: number, mode: CharacterAnimMode): void {
    const clampedDt = Math.min(dt, 0.08);
    const blend = 1 - Math.exp(-13 * clampedDt);

    // Default neutral pose targets
    let pelvisY = this.basePelvisY;
    let pelvisRotY = 0;
    let torsoRotX = 0;
    let torsoRotY = 0;
    let torsoRotZ = 0;
    let headRotX = 0;
    let headRotY = 0;
    let headRotZ = 0;

    let lArmX = 0;
    let lArmZ = 0.08;
    let lForearmX = -0.12;

    let rArmX = 0;
    let rArmZ = -0.08;
    let rForearmX = -0.12;

    let lLegX = 0;
    let lKneeX = 0;
    let rLegX = 0;
    let rKneeX = 0;

    const hasHeldFood =
      this.currentHeldItem !== 'none' && this.currentHeldItem !== 'balloon';

    if (mode === 'walk' || mode === 'run') {
      const isRun = mode === 'run';
      const strideSpeed = Math.max(speed, isRun ? 4.5 : 1.4);
      const freq = isRun ? strideSpeed * 2.15 : strideSpeed * 2.75;
      this.walkPhase += clampedDt * freq;

      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const legAmp = isRun ? 0.92 : 0.56;
      const armAmp = isRun ? 0.98 : 0.48;

      pelvisY = this.basePelvisY + Math.abs(c) * (isRun ? 0.065 : 0.035);
      pelvisRotY = s * (isRun ? 0.14 : 0.08);
      torsoRotX = isRun ? 0.16 : 0.05;
      torsoRotY = -s * (isRun ? 0.16 : 0.09);

      lLegX = s * legAmp;
      rLegX = -s * legAmp;
      lKneeX = Math.max(0, -c) * (isRun ? 1.15 : 0.52);
      rKneeX = Math.max(0, c) * (isRun ? 1.15 : 0.52);

      lArmX = -s * armAmp;
      lForearmX = isRun ? -1.15 : -0.22 - Math.max(0, s) * 0.25;

      if (hasHeldFood) {
        // Carry food/drink steadily in front while strolling
        rArmX = -0.58 + s * 0.08;
        rForearmX = -0.78;
      } else if (this.currentHeldItem === 'balloon') {
        rArmX = -0.32 + s * 0.15;
        rForearmX = -0.45;
      } else {
        rArmX = s * armAmp;
        rForearmX = isRun ? -1.15 : -0.22 - Math.max(0, -s) * 0.25;
      }
    } else if (mode === 'jump') {
      pelvisY = this.basePelvisY + 0.06;
      torsoRotX = 0.1;
      lLegX = -0.52;
      lKneeX = 0.95;
      rLegX = 0.22;
      rKneeX = 0.55;
      lArmX = -0.75;
      lArmZ = 0.35;
      rArmX = -0.65;
      rArmZ = -0.35;
      lForearmX = -0.45;
      rForearmX = -0.45;
    } else if (mode === 'sit') {
      // Riding posture (coaster/ferris wheel/carousel/drop tower/swing)
      pelvisY = this.basePelvisY - 0.32;
      torsoRotX = -0.08;
      lLegX = -1.42;
      rLegX = -1.42;
      lKneeX = 1.32;
      rKneeX = 1.32;
      lArmX = -0.65;
      rArmX = -0.65;
      lForearmX = -0.55;
      rForearmX = -0.55;
      headRotY = Math.sin(elapsed * 1.4 + this.walkPhase) * 0.22;
    } else if (mode === 'wave') {
      const waveOsc = Math.sin(elapsed * 8.5 + this.walkPhase);
      pelvisY = this.basePelvisY + Math.abs(Math.sin(elapsed * 4.2)) * 0.028;
      torsoRotZ = waveOsc * 0.06;
      headRotZ = -waveOsc * 0.08;
      rArmX = -2.45;
      rArmZ = -0.45 + waveOsc * 0.35;
      rForearmX = -0.25 - Math.abs(waveOsc) * 0.2;
      lArmX = -0.1;
      lArmZ = 0.18;
    } else if (mode === 'work') {
      if (this.appearance.tool === 'broom') {
        // Rhythmic janitor sweeping motion
        const sweep = Math.sin(elapsed * 5.2 + this.walkPhase);
        pelvisY = this.basePelvisY - 0.02 + Math.abs(sweep) * 0.02;
        torsoRotX = 0.16;
        torsoRotY = sweep * 0.28;
        rArmX = -0.62 + sweep * 0.32;
        rArmZ = -0.15 + sweep * 0.22;
        rForearmX = -0.35;
        lArmX = -0.52 - sweep * 0.22;
        lArmZ = 0.25;
        lForearmX = -0.4;
      } else if (this.appearance.tool === 'wrench') {
        // Mechanic inspecting & ratcheting a ride mechanism
        const crank = Math.sin(elapsed * 9.5 + this.walkPhase);
        pelvisY = this.basePelvisY - 0.08;
        torsoRotX = 0.28;
        lLegX = -0.22;
        lKneeX = 0.35;
        rLegX = 0.18;
        rKneeX = 0.25;
        rArmX = -1.05 + crank * 0.25;
        rForearmX = -0.65 + crank * 0.35;
        lArmX = -0.65;
        lForearmX = -0.5;
        headRotX = 0.18;
      } else {
        // Vendor tending counter
        const tend = Math.sin(elapsed * 3.8 + this.walkPhase);
        torsoRotY = tend * 0.16;
        rArmX = -0.55 + tend * 0.22;
        rForearmX = -0.6;
        lArmX = -0.45 - tend * 0.18;
        lForearmX = -0.55;
      }
    } else if (mode === 'dance') {
      // Energetic joyful theme-park mascot groove!
      const beat = elapsed * 6.2 + this.walkPhase;
      const bounce = Math.abs(Math.sin(beat));
      const sway = Math.sin(beat * 0.5);
      pelvisY = this.basePelvisY + bounce * 0.11;
      pelvisRotY = sway * 0.28;
      torsoRotZ = sway * 0.16;
      headRotZ = -sway * 0.18;
      headRotY = Math.sin(beat * 0.75) * 0.24;

      lArmX = -1.75 + Math.sin(beat) * 0.65;
      lArmZ = 0.45 + Math.cos(beat) * 0.25;
      lForearmX = -0.45;

      rArmX = -1.75 - Math.sin(beat) * 0.65;
      rArmZ = -0.45 - Math.cos(beat) * 0.25;
      rForearmX = -0.45;

      lLegX = Math.max(0, Math.sin(beat)) * -0.42;
      lKneeX = Math.max(0, Math.sin(beat)) * 0.65;
      rLegX = Math.max(0, -Math.sin(beat)) * -0.42;
      rKneeX = Math.max(0, -Math.sin(beat)) * 0.65;
    } else if (mode === 'eat') {
      // Periodic crisp bite/sip animation
      const cycle = (Math.sin(elapsed * 4.2 + this.walkPhase) + 1) * 0.5;
      const bite = Math.pow(cycle, 1.5);
      pelvisY = this.basePelvisY + Math.sin(elapsed * 2.1) * 0.012;
      rArmX = -0.65 - bite * 0.62;
      rArmZ = -0.12 + bite * 0.18;
      rForearmX = -0.75 - bite * 0.72;
      headRotX = bite * 0.16;
      lArmX = 0.05;
    } else {
      // Relaxed lively idle breathing & subtle park looking around
      const breath = Math.sin(elapsed * 2.1 + this.walkPhase);
      pelvisY = this.basePelvisY + breath * 0.012;
      headRotY = Math.sin(elapsed * 0.85 + this.walkPhase) * 0.22;
      headRotX = Math.sin(elapsed * 0.55 + this.walkPhase) * 0.06;
      lArmX = breath * 0.04;
      if (hasHeldFood) {
        rArmX = -0.58;
        rForearmX = -0.78;
      } else if (this.currentHeldItem === 'balloon') {
        rArmX = -0.32;
        rForearmX = -0.45;
      } else {
        rArmX = -breath * 0.04;
      }
    }

    // Smoothly blend all joints
    this.pelvisGroup.position.y = THREE.MathUtils.lerp(this.pelvisGroup.position.y, pelvisY, blend);
    this.pelvisGroup.rotation.y = THREE.MathUtils.lerp(this.pelvisGroup.rotation.y, pelvisRotY, blend);

    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, torsoRotX, blend);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoRotY, blend);
    this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, torsoRotZ, blend);

    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, headRotX, blend);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, headRotY, blend);
    this.headGroup.rotation.z = THREE.MathUtils.lerp(this.headGroup.rotation.z, headRotZ, blend);

    this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, lArmX, blend);
    this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, lArmZ, blend);
    this.leftForearmPivot.rotation.x = THREE.MathUtils.lerp(this.leftForearmPivot.rotation.x, lForearmX, blend);

    this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rArmX, blend);
    this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, rArmZ, blend);
    this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, rForearmX, blend);

    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, lLegX, blend);
    this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, lKneeX, blend);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, rLegX, blend);
    this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, rKneeX, blend);

    // Mascot Astro Dino tail wag
    if (this.mascotTail) {
      this.mascotTail.rotation.z = Math.sin(elapsed * 6.5 + this.walkPhase) * 0.32;
    }

    // Keep tethered balloons upright & gently bobbing in the coastal breeze
    if (this.heldBalloonRoot) {
      const armPitch = this.rightArmPivot.rotation.x + this.rightForearmPivot.rotation.x;
      this.heldBalloonRoot.rotation.x = -armPitch + Math.sin(elapsed * 2.4 + this.walkPhase) * 0.08;
      this.heldBalloonRoot.rotation.z = Math.cos(elapsed * 1.9 + this.walkPhase) * 0.08;
    }
    if (this.prizeStarBalloonGroup.visible) {
      const armPitch = this.leftArmPivot.rotation.x + this.leftForearmPivot.rotation.x;
      this.prizeStarBalloonGroup.rotation.x = -armPitch + Math.sin(elapsed * 2.8) * 0.09;
      this.prizeStarBalloonGroup.rotation.z = Math.cos(elapsed * 2.1) * 0.09;
    }

    // Heroic VIP cape flow & coastal breeze wave
    if (this.prizeVipCapeGroup.visible) {
      const speedFactor = mode === 'sit' ? 0 : Math.min(0.62, speed * 0.085);
      const jumpLift = mode === 'jump' ? 0.22 : 0;
      const flutter = Math.sin(elapsed * (3.2 + speed * 0.6) + this.walkPhase) * (0.045 + speedFactor * 0.14);
      const targetCapeX = (mode === 'sit' ? 0.05 : 0.14) + speedFactor + jumpLift + flutter;
      this.prizeVipCapeGroup.rotation.x = THREE.MathUtils.lerp(
        this.prizeVipCapeGroup.rotation.x,
        targetCapeX,
        blend
      );
      this.prizeVipCapeGroup.rotation.z = Math.cos(elapsed * 2.4 + this.walkPhase) * 0.035;
    }

    // Floating pastel halo shimmer spin
    if (this.prizeCottonCrownGroup.visible) {
      this.prizeCottonCrownGroup.rotation.y = elapsed * 1.15;
      const haloLift = this.prizePartyHatGroup.visible
        ? 0.14
        : this.prizeCrownGroup.visible
          ? 0.06
          : 0;
      this.prizeCottonCrownGroup.position.y =
        this.cottonHaloBaseY + haloLift + Math.sin(elapsed * 2.6 + this.walkPhase) * 0.016;
    }
  }

  public dispose(): void {
    // Geometries and materials are shared across all rigs via module caches.
    // Just detach hierarchy cleanly.
    this.group.clear();
  }
}
