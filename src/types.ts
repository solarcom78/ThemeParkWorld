import * as THREE from 'three';

export const GRID_SIZE = 32;
export const CELL_SIZE = 4; // 4 meters per cell => 128m x 128m park
export const PARK_HALF_SIZE = (GRID_SIZE * CELL_SIZE) / 2; // 64m

export const MAX_BACKPACK_SLOTS = 8;
export const PRIZE_TRADEBACK_RATIO = 0.2; // 20% carnival ticket refund on prize trade-in

export type GameMode = 'build' | 'play';
export type TimeOfDay = 'day' | 'golden' | 'night';
export type GraphicsQuality = 'perf' | 'high' | 'ultra';
export type UserRole = 'admin' | 'guest';

export type ParkZoneId =
  | 'celebration_plaza'
  | 'thrill_zone'
  | 'family_zone'
  | 'midway_boardwalk';

export interface ParkZoneMeta {
  id: ParkZoneId;
  name: string;
  subtitle: string;
  accentColor: string;
  bounds: {
    minGx: number;
    maxGx: number;
    minGz: number;
    maxGz: number;
  };
}

export type BuildingCategory = 'ride' | 'food' | 'carnival' | 'path' | 'scenery';

export type BuildingTypeId =
  | 'roller_coaster'
  | 'gold_striker'
  | 'flight_deck'
  | 'railblazer'
  | 'star_tower'
  | 'ferris_wheel'
  | 'carousel'
  | 'drop_tower'
  | 'swing_ride'
  | 'burger_stall'
  | 'icecream_stall'
  | 'juice_bar'
  | 'ring_toss'
  | 'balloon_dart'
  | 'shooting_gallery'
  | 'prize_booth'
  | 'path_cobble'
  | 'path_boardwalk'
  | 'path_neon_plaza'
  | 'fountain'
  | 'palm_grove'
  | 'bench_lamp'
  | 'arch_neon';

export type CarnivalGameType = 'ring_toss' | 'balloon_dart' | 'shooting_gallery';

export type HeldItemType = 'none' | 'burger' | 'fries' | 'icecream' | 'churro' | 'smoothie' | 'balloon';

export type WearablePrizeId =
  | 'neon_shades'
  | 'star_balloon'
  | 'party_hat'
  | 'camera_strap'
  | 'plush_bear'
  | 'plush_dino'
  | 'cotton_crown'
  | 'speed_sneakers'
  | 'retro_headphones'
  | 'vip_cape'
  | 'golden_crown'
  | 'express_charm';

export type BackpackItem =
  | {
      uid: string;
      kind: 'food';
      foodId: string;
      name: string;
      heldItem: HeldItemType;
      energyRestore: number;
      accentColor: string;
    }
  | {
      uid: string;
      kind: 'prize';
      prizeId: WearablePrizeId;
      name: string;
      ticketCost: number;
      accentColor: string;
    };

export interface ParkFeedbackEntry {
  id: string;
  author: string;
  rating: number;
  category: 'Rides' | 'Food' | 'Cleanliness' | 'Carnival' | 'General';
  comment: string;
  timestamp: number;
}

export interface RideQueueStatus {
  buildingUid: string;
  rideName: string;
  positionInLine: number;
  totalInLine: number;
  estWaitSeconds: number;
  fastPassCost: number;
}

export interface TimeClockState {
  hour24: number;
  formattedTime: string;
  periodLabel: string;
  autoCycle: boolean;
  targetGuestRatio: number;
}

export interface BuildTutorialStep {
  id: string;
  title: string;
  instruction: string;
  completed: boolean;
}

export interface FoodMenuItem {
  id: string;
  name: string;
  price: number;
  energyRestore: number;
  heldItem: HeldItemType;
  description: string;
  accentColor: string;
}

export interface PrizeItem {
  id: WearablePrizeId;
  name: string;
  ticketCost: number;
  description: string;
  accentColor: string;
}

export interface CatalogItem {
  id: BuildingTypeId;
  name: string;
  category: BuildingCategory;
  zone?: ParkZoneId;
  cost: number;
  upkeepPerMin: number;
  ticketIncome?: number; // Park guest revenue per ride/purchase
  width: number; // grid cells along X when rotation = 0
  depth: number; // grid cells along Z when rotation = 0
  excitement: number; // 0..10
  description: string;
  accentColor: string;
  minimapColor: string;
  isWalkable?: boolean;
  isRideable?: boolean;
  hasVendor?: boolean;
  carnivalGame?: CarnivalGameType;
  isPrizeBooth?: boolean;
  foodMenu?: FoodMenuItem[];
}

export interface PlacedBuildingData {
  uid: string;
  typeId: BuildingTypeId;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3; // quarter turns clockwise around Y
}

export interface SeatTransform {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  lookTarget: THREE.Vector3;
  speedNorm: number; // 0..1 for thrill & audio
}

export interface AnimatedBuildingInstance {
  uid: string;
  typeId: BuildingTypeId;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3;
  widthCells: number;
  depthCells: number;
  group: THREE.Group;
  worldCenter: THREE.Vector3;
  boundsMin: THREE.Vector3;
  boundsMax: THREE.Vector3;
  /** Position in front of entrance where player/NPCs interact */
  interactionPoint: THREE.Vector3;
  /** Position behind counter for stall/booth worker (if applicable) */
  vendorPoint?: THREE.Vector3;
  vendorYaw?: number;
  /** Per-frame animation update */
  update: (dt: number, elapsed: number, nightFactor: number) => void;
  /** Optional rideable seat world transform for Play Mode riding */
  getSeatTransform?: (seatIndex: number, elapsed: number) => SeatTransform;
  /** Cleanup GPU resources */
  dispose?: () => void;
}

export interface SixAxisState {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

export type NPCRole = 'guest' | 'mechanic' | 'janitor' | 'vendor' | 'mascot';

export interface NPCMinimapBlip {
  x: number;
  z: number;
  role: NPCRole;
}

export interface NearbyInteractable {
  kind: 'ride' | 'food' | 'carnival' | 'prize' | 'npc';
  id: string;
  label: string;
  sublabel: string;
  position: THREE.Vector3;
  building?: AnimatedBuildingInstance;
  npcName?: string;
  npcRole?: NPCRole;
  npcDialogue?: string;
}

export interface ParkEconomyState {
  parkCash: number;
  playerCash: number;
  tickets: number;
  parkRating: number; // 1.0 .. 5.0
  guestCount: number;
  happiness: number; // 0 .. 100
  cleanliness: number; // 0 .. 100
  incomePerMin: number;
  staffCounts: {
    mechanics: number;
    janitors: number;
    vendors: number;
    mascots: number;
  };
}

export interface PlayerState {
  stamina: number; // 0 .. 100
  energy: number; // 0 .. 100
  heldItem: HeldItemType;
  ownedPrizes: WearablePrizeId[];
  equippedPrizes: WearablePrizeId[];
  ridingBuildingUid: string | null;
  rideCameraMode: 'pov' | 'orbit';
  rideThrill: number; // 0 .. 100
  backpack?: BackpackItem[];
  maxBackpackSlots?: number;
  currentZone?: ParkZoneId;
  queueStatus?: RideQueueStatus | null;
  role?: UserRole;
}

export interface GridCoords {
  gx: number;
  gz: number;
}

export function getRotatedFootprint(
  width: number,
  depth: number,
  rotation: 0 | 1 | 2 | 3
): { w: number; d: number } {
  return rotation % 2 === 1 ? { w: depth, d: width } : { w: width, d: depth };
}

export function gridToWorldCenter(
  gx: number,
  gz: number,
  widthCells = 1,
  depthCells = 1
): THREE.Vector3 {
  const x = (gx + widthCells * 0.5 - GRID_SIZE * 0.5) * CELL_SIZE;
  const z = (gz + depthCells * 0.5 - GRID_SIZE * 0.5) * CELL_SIZE;
  return new THREE.Vector3(x, 0, z);
}

export function worldToGrid(wx: number, wz: number): GridCoords {
  return {
    gx: Math.floor(wx / CELL_SIZE + GRID_SIZE * 0.5),
    gz: Math.floor(wz / CELL_SIZE + GRID_SIZE * 0.5),
  };
}

/**
 * Resolves which themed park zone contains the given grid cell.
 * Partitions the entire 32x32 grid deterministically into 4 zones:
 * - Thrill Zone: North coaster skyline (gz <= 11) + East Skyfall Plunge wing (gx >= 23, gz <= 19)
 * - Family & Kids Zone: West boardwalk & palm gardens (gx <= 11, gz 12..25)
 * - Celebration Plaza: South-Center entrance boulevard & centerpiece (gx 12..19, gz >= 12)
 * - Midway & Cafe Boardwalk: East-South carnival boardwalk & South-West cafe anchor
 */
export function getZoneAtGrid(gx: number, gz: number): ParkZoneId {
  if (gz <= 11 || (gx >= 23 && gz <= 19)) {
    return 'thrill_zone';
  }
  if (gx <= 11 && gz <= 25) {
    return 'family_zone';
  }
  if (gx >= 12 && gx <= 19) {
    return 'celebration_plaza';
  }
  return 'midway_boardwalk';
}

export function getZoneAtWorld(wx: number, wz: number): ParkZoneId {
  const { gx, gz } = worldToGrid(wx, wz);
  return getZoneAtGrid(gx, gz);
}
