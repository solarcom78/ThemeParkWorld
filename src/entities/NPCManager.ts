import * as THREE from 'three';
import { CATALOG } from '../config/catalog';
import {
  AnimatedBuildingInstance,
  BuildingCategory,
  CELL_SIZE,
  GridCoords,
  gridToWorldCenter,
  HeldItemType,
  NPCMinimapBlip,
  NPCRole,
  PARK_HALF_SIZE,
  worldToGrid,
} from '../types';
import type { ParkGrid } from '../world/ParkGrid';
import {
  CharacterAnimMode,
  CharacterAppearance,
  CharacterRig,
  HairStyle,
} from './CharacterMesh';

type ReactionKind = 'smile' | 'star' | 'burger' | 'ticket' | 'heart' | 'wrench' | 'sparkle';

type NPCState = 'strolling' | 'visiting' | 'working' | 'dancing' | 'vending';

interface NPCEntity {
  id: string;
  name: string;
  role: NPCRole;
  rig: CharacterRig;
  position: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  speed: number;
  walkSpeed: number;
  laneOffset: number;
  state: NPCState;
  stateTimer: number;
  path: THREE.Vector3[];
  pathIndex: number;
  targetBuildingUid: string | null;
  targetBuildingCategory: BuildingCategory | null;
  vendorBuildingUid: string | null;
  eatTimer: number;
  reactionCooldown: number;
  particleCooldown: number;
  mascotVariant?: 'bear' | 'dino';
  mood: number; // 0..100
}

interface FloatingReaction {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  age: number;
  duration: number;
  baseX: number;
  baseY: number;
  baseZ: number;
}

interface EffectParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  duration: number;
  velocity: THREE.Vector3;
}

export interface InteractiveNPCResult {
  id: string;
  name: string;
  role: NPCRole;
  position: THREE.Vector3;
  dialogue: string;
}

// ============================================================================
// Vibrant Coastal Resortwear Palettes & Names
// ============================================================================

const GUEST_NAMES = [
  'Maya', 'Leo', 'Sofia', 'Mateo', 'Chloe', 'Kai', 'Zara', 'Liam',
  'Aria', 'Noah', 'Elena', 'Devon', 'Mila', 'Jaden', 'Nadia', 'Caleb',
  'Luna', 'Omar', 'Tessa', 'Diego', 'Sienna', 'Marco', 'Ruby', 'Ezra',
  'Avery', 'Hana', 'Kieran', 'Camila', 'Rohan', 'Isla', 'Lucas', 'Naomi',
  'Julian', 'Freya', 'Dante', 'Clara', 'Theo', 'Amara', 'Owen', 'Kira',
  'Nico', 'Zoe', 'Miles', 'Eva', 'Gavin', 'Layla', 'Rafael', 'Iris',
];

const MECHANIC_NAMES = ['Rico', 'Sam', 'Vince', 'Tanya', 'Cole', 'Bree', 'Hector', 'Dina'];
const JANITOR_NAMES = ['Benny', 'Rosa', 'Milo', 'Gina', 'Otis', 'Pria', 'Alvin', 'Nora'];
const VENDOR_NAMES = ['Sunny', 'Marco', 'Lola', 'Toby', 'Jules', 'Kiko', 'Penny', 'Vito'];

const SKIN_TONES = [0xf5cfa8, 0xe8b994, 0xdca47d, 0xc98c63, 0xa86b47, 0x824c30, 0x613823];
const HAIR_COLORS = [0x1b1512, 0x3b2618, 0x6b4423, 0xc78e3a, 0xa13322, 0x262626, 0x8a5a36, 0xe5c16c];
const GUEST_HAIR_STYLES: HairStyle[] = ['short', 'bob', 'ponytail', 'afro', 'cap', 'sunhat'];

const TOP_COLORS = [
  0xff6b4a, // Vice coral
  0x14b8a6, // Coastal teal
  0x38bdf8, // Sky azure
  0xfbbf24, // Sunlit gold
  0xf43f5e, // Flamingo rose
  0x22c55e, // Tropical palm
  0xa855f7, // Twilight violet
  0xf8fafc, // Crisp resort white
  0xfb923c, // Sunset tangerine
  0xec4899, // Neon hibiscus
  0x0ea5e9, // Ocean surf
  0xfde047, // Lemon zest
];

const BOTTOM_COLORS = [
  0x1e293b, // Navy slate
  0x334155, // Denim dark
  0x3b82f6, // Light denim
  0xd6c5b3, // Sand khaki
  0xf1f5f9, // White linen
  0x475569, // Charcoal
  0x0f766e, // Deep sea
  0x78350f, // Warm espresso
];

const SHOE_COLORS = [0xf8fafc, 0x1e293b, 0xff5e4d, 0x22d3c5, 0xfbbf24, 0x38bdf8];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function parseHexColor(cssHex: string, fallback: number): number {
  const cleaned = cssHex.replace('#', '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// ============================================================================
// Crisp Canvas2D Reaction Bubble Textures (Cached)
// ============================================================================

const reactionTextureCache = new Map<ReactionKind, THREE.CanvasTexture>();

function getReactionTexture(kind: ReactionKind): THREE.CanvasTexture {
  const existing = reactionTextureCache.get(kind);
  if (existing) return existing;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const accentMap: Record<ReactionKind, string> = {
      smile: '#fbbf24',
      star: '#f59e0b',
      burger: '#f97316',
      ticket: '#22d3c5',
      heart: '#fb7185',
      wrench: '#38bdf8',
      sparkle: '#14b8a6',
    };
    const accent = accentMap[kind];

    // Glossy speech pill background
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(14, 14, 100, 86, 28);
    ctx.fill();
    ctx.stroke();

    // Speech pointer triangle
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(54, 100);
    ctx.lineTo(74, 100);
    ctx.lineTo(64, 118);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp vector icon inside bubble
    ctx.save();
    ctx.translate(64, 57);
    if (kind === 'smile') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-9, -6, 3.8, 0, Math.PI * 2);
      ctx.arc(9, -6, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2, 13, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    } else if (kind === 'star') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 27 : 12;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'heart') {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.bezierCurveTo(-32, 4, -30, -24, -12, -24);
      ctx.bezierCurveTo(-3, -24, 0, -14, 0, -10);
      ctx.bezierCurveTo(0, -14, 3, -24, 12, -24);
      ctx.bezierCurveTo(30, -24, 32, 4, 0, 22);
      ctx.fill();
    } else if (kind === 'burger') {
      // Top bun
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, -4, 24, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Lettuce
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-25, -4, 50, 6);
      // Patty
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(-24, 2, 48, 9);
      // Bottom bun
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-24, 11, 48, 10, 5);
      ctx.fill();
    } else if (kind === 'ticket') {
      ctx.rotate(-0.18);
      ctx.fillStyle = '#22d3c5';
      ctx.beginPath();
      ctx.roundRect(-27, -15, 54, 30, 6);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(8, -14);
      ctx.lineTo(8, 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WIN', -8, 1);
    } else if (kind === 'wrench') {
      ctx.rotate(-0.6);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(18, 0, 10, 0.5, Math.PI * 2 - 0.5);
      ctx.stroke();
    } else {
      // Sparkle (janitor)
      ctx.fillStyle = '#5eead4';
      for (const [sx, sy, sr] of [[0, 0, 20], [-18, -12, 8], [18, 12, 8]]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + sr);
        ctx.quadraticCurveTo(sx, sy, sx - sr, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - sr);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  reactionTextureCache.set(kind, tex);
  return tex;
}

// ============================================================================
// NPCManager
// ============================================================================

export class NPCManager {
  private readonly scene: THREE.Scene;
  private readonly parkGrid: ParkGrid;
  private readonly rootGroup: THREE.Group;

  private npcs: NPCEntity[] = [];
  private reactions: FloatingReaction[] = [];
  private particles: EffectParticle[] = [];

  private nextNpcId = 1;
  private happiness = 85;
  private cleanliness = 93;
  private hypeBoost = 0;

  // Scratch vectors to avoid per-frame GC churn
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpNext = new THREE.Vector3();
  private readonly spatialGrid = new Map<string, NPCEntity[]>();

  // Shared particle geometry/materials
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  private readonly sparkMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  private readonly sweepMat = new THREE.MeshStandardMaterial({
    color: 0x99f6e4,
    emissive: 0x2dd4bf,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  constructor(scene: THREE.Scene, parkGrid: ParkGrid) {
    this.scene = scene;
    this.parkGrid = parkGrid;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'NPCSystem';
    this.scene.add(this.rootGroup);

    this.initPools();
  }

  private initPools(): void {
    // Pool 22 floating reaction bubbles
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.SpriteMaterial({
        map: getReactionTexture('smile'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.scale.set(0.72, 0.72, 1);
      this.rootGroup.add(sprite);
      this.reactions.push({
        sprite,
        material: mat,
        active: false,
        age: 0,
        duration: 2.1,
        baseX: 0,
        baseY: 0,
        baseZ: 0,
      });
    }

    // Pool 42 lightweight mechanic spark / janitor sparkle particles
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.rootGroup.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        age: 0,
        duration: 0.55,
        velocity: new THREE.Vector3(),
      });
    }
  }

  /**
   * Populates the park with guests, stall vendors, mechanics, janitors, and mascots.
   */
  public initCrowd(initialGuests = 68): void {
    // Clear existing NPCs if re-initializing
    for (const npc of this.npcs) {
      this.rootGroup.remove(npc.rig.group);
      npc.rig.dispose();
    }
    this.npcs = [];

    // 1. Auto-sync Vendors for every food stall & carnival/prize booth
    this.syncStaffWithBuildings();

    // 2. Default Park Staff: 3 Mechanics, 3 Janitors, 2 Mascots (Sunny Bear & Astro Dino)
    for (let i = 0; i < 3; i++) this.spawnStaff('mechanic');
    for (let i = 0; i < 3; i++) this.spawnStaff('janitor');
    for (let i = 0; i < 2; i++) this.spawnStaff('mascot');

    // 3. Diverse Bustling Guests (~68 by default)
    for (let i = 0; i < initialGuests; i++) {
      this.spawnGuest(i);
    }
  }

  /**
   * Keeps stall/booth vendors synchronized with current park buildings
   * (1 vendor per food stall, carnival game, and prize booth).
   */
  public syncStaffWithBuildings(): void {
    const buildings = this.parkGrid.getAllBuildings();
    const vendorBuildings = buildings.filter((b) => {
      const def = CATALOG[b.typeId];
      return Boolean(def?.hasVendor);
    });

    const validUids = new Set(vendorBuildings.map((b) => b.uid));

    // Remove vendors whose buildings were demolished
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      if (npc.role === 'vendor' && (!npc.vendorBuildingUid || !validUids.has(npc.vendorBuildingUid))) {
        this.rootGroup.remove(npc.rig.group);
        npc.rig.dispose();
        this.npcs.splice(i, 1);
      }
    }

    // Track remaining vendors by building uid
    const existingByUid = new Map<string, NPCEntity>();
    for (const npc of this.npcs) {
      if (npc.role === 'vendor' && npc.vendorBuildingUid) {
        existingByUid.set(npc.vendorBuildingUid, npc);
      }
    }

    // Spawn or update vendor positions
    for (const b of vendorBuildings) {
      const targetPos = b.vendorPoint
        ? b.vendorPoint.clone()
        : b.worldCenter.clone().lerp(b.interactionPoint, 0.4);
      const targetYaw =
        b.vendorYaw ??
        Math.atan2(
          b.interactionPoint.x - b.worldCenter.x,
          b.interactionPoint.z - b.worldCenter.z
        );

      const existing = existingByUid.get(b.uid);
      if (existing) {
        existing.position.copy(targetPos);
        existing.yaw = targetYaw;
        existing.targetYaw = targetYaw;
        existing.rig.group.position.copy(targetPos);
        existing.rig.group.rotation.y = targetYaw;
      } else {
        this.spawnVendor(b, targetPos, targetYaw);
      }
    }
  }

  /**
   * Hires an additional park worker (mechanic, janitor, or mascot) at the park entrance/plaza.
   */
  public hireStaff(role: 'mechanic' | 'janitor' | 'mascot'): boolean {
    const counts = this.getStaffCounts();
    if (role === 'mechanic' && counts.mechanics >= 12) return false;
    if (role === 'janitor' && counts.janitors >= 12) return false;
    if (role === 'mascot' && counts.mascots >= 8) return false;

    const npc = this.spawnStaff(role, true);
    if (npc) {
      this.spawnReaction(npc.position, role === 'mascot' ? 'star' : role === 'mechanic' ? 'wrench' : 'sparkle');
      return true;
    }
    return false;
  }

  public getStaffCounts(): { mechanics: number; janitors: number; vendors: number; mascots: number } {
    let mechanics = 0;
    let janitors = 0;
    let vendors = 0;
    let mascots = 0;
    for (const npc of this.npcs) {
      if (npc.role === 'mechanic') mechanics++;
      else if (npc.role === 'janitor') janitors++;
      else if (npc.role === 'vendor') vendors++;
      else if (npc.role === 'mascot') mascots++;
    }
    return { mechanics, janitors, vendors, mascots };
  }

  public getGuestCount(): number {
    let count = 0;
    for (const npc of this.npcs) {
      if (npc.role === 'guest') count++;
    }
    return count;
  }

  public getHappiness(): number {
    return Math.round(THREE.MathUtils.clamp(this.happiness, 0, 100));
  }

  public getCleanliness(): number {
    return Math.round(THREE.MathUtils.clamp(this.cleanliness, 0, 100));
  }

  public boostHype(amount: number): void {
    this.hypeBoost = Math.min(25, this.hypeBoost + amount);
    this.happiness = Math.min(100, this.happiness + amount * 0.8);

    // Pop celebratory reactions across a few guests right away
    let popped = 0;
    for (const npc of this.npcs) {
      if (npc.role === 'guest' && popped < 6 && Math.random() < 0.25) {
        npc.mood = Math.min(100, npc.mood + amount);
        this.spawnReaction(npc.position, Math.random() < 0.5 ? 'star' : 'heart');
        popped++;
      }
    }
  }

  public getMinimapBlips(): NPCMinimapBlip[] {
    const blips: NPCMinimapBlip[] = [];
    for (const npc of this.npcs) {
      blips.push({
        x: npc.position.x,
        z: npc.position.z,
        role: npc.role,
      });
    }
    return blips;
  }

  /**
   * Finds the closest interactive NPC to the player and returns a charming contextual line.
   */
  public findNearestInteractiveNPC(
    pos: THREE.Vector3,
    maxDist: number
  ): InteractiveNPCResult | null {
    let best: NPCEntity | null = null;
    let bestDistSq = maxDist * maxDist;

    for (const npc of this.npcs) {
      const dx = npc.position.x - pos.x;
      const dz = npc.position.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = npc;
      }
    }

    if (!best) return null;

    return {
      id: best.id,
      name: best.name,
      role: best.role,
      position: best.position.clone(),
      dialogue: this.buildDialogueForNPC(best),
    };
  }

  /**
   * Advances all NPC AI, pathfinding, organic crowd separation, animations,
   * floating reactions, spark particles, and park satisfaction metrics.
   */
  public update(
    dt: number,
    elapsed: number,
    onRevenue?: (amount: number, source: string) => void
  ): void {
    const clampedDt = Math.min(dt, 0.08);
    if (clampedDt <= 0) return;

    this.rebuildSpatialGrid();

    // Update metrics gently over time
    this.updateParkMetrics(clampedDt);

    // Collect mascots for aura happiness checks
    const mascots: NPCEntity[] = [];
    for (const npc of this.npcs) {
      if (npc.role === 'mascot') mascots.push(npc);
    }

    // Update each NPC
    for (const npc of this.npcs) {
      npc.reactionCooldown = Math.max(0, npc.reactionCooldown - clampedDt);
      npc.particleCooldown = Math.max(0, npc.particleCooldown - clampedDt);

      if (npc.role === 'vendor') {
        this.updateVendor(npc, clampedDt, elapsed);
      } else if (npc.role === 'mechanic') {
        this.updateMechanic(npc, clampedDt, elapsed);
      } else if (npc.role === 'janitor') {
        this.updateJanitor(npc, clampedDt, elapsed);
      } else if (npc.role === 'mascot') {
        this.updateMascot(npc, clampedDt, elapsed);
      } else {
        this.updateGuest(npc, clampedDt, elapsed, mascots, onRevenue);
      }
    }

    // Update floating reaction sprites & effect particles
    this.updateReactions(clampedDt);
    this.updateParticles(clampedDt);
  }

  public dispose(): void {
    for (const npc of this.npcs) {
      this.rootGroup.remove(npc.rig.group);
      npc.rig.dispose();
    }
    this.npcs = [];

    for (const r of this.reactions) {
      r.material.dispose();
      this.rootGroup.remove(r.sprite);
    }
    this.reactions = [];

    for (const p of this.particles) {
      this.rootGroup.remove(p.mesh);
    }
    this.particles = [];

    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.sweepMat.dispose();
    this.scene.remove(this.rootGroup);
  }

  // ==========================================================================
  // Spawning Helpers
  // ==========================================================================

  private getSpawnCell(preferCentral = false): GridCoords {
    const paths = this.parkGrid.getPathCells();
    if (paths.length > 0) {
      if (preferCentral) {
        const central = paths.filter(
          (c) => c.gx >= 11 && c.gx <= 20 && c.gz >= 12 && c.gz <= 28
        );
        if (central.length > 0) return pick(central);
      }
      return pick(paths);
    }
    const walkable = this.parkGrid.getWalkableCells();
    if (walkable.length > 0) return pick(walkable);
    return { gx: 15, gz: 24 };
  }

  private spawnGuest(index: number): NPCEntity {
    const cell = this.getSpawnCell(index % 3 !== 0);
    const basePos = gridToWorldCenter(cell.gx, cell.gz);
    const laneOffset = (Math.random() - 0.5) * 2.3;
    const jitterX = (Math.random() - 0.5) * 2.2;
    const jitterZ = (Math.random() - 0.5) * 2.2;

    const spawnPos = basePos.clone();
    if (!this.parkGrid.isSolidBlockedAtWorld(basePos.x + jitterX, basePos.z + jitterZ, 0.4)) {
      spawnPos.x += jitterX;
      spawnPos.z += jitterZ;
    }

    const appearance: CharacterAppearance = {
      role: 'guest',
      skinColor: pick(SKIN_TONES),
      hairColor: pick(HAIR_COLORS),
      hairStyle: pick(GUEST_HAIR_STYLES),
      topColor: pick(TOP_COLORS),
      accentColor: pick(TOP_COLORS),
      bottomColor: pick(BOTTOM_COLORS),
      shoeColor: pick(SHOE_COLORS),
      hasSunglasses: Math.random() < 0.28,
      scale: 0.93 + Math.random() * 0.13,
    };

    const rig = new CharacterRig(appearance);

    // ~20% of guests spawn already enjoying a balloon or snack so launch looks festive
    let eatTimer = 0;
    const roll = Math.random();
    if (roll < 0.09) {
      rig.setHeldItem('balloon');
    } else if (roll < 0.14) {
      rig.setHeldItem('icecream');
      eatTimer = 8 + Math.random() * 14;
    } else if (roll < 0.18) {
      rig.setHeldItem('smoothie');
      eatTimer = 8 + Math.random() * 14;
    } else if (roll < 0.21) {
      rig.setHeldItem('burger');
      eatTimer = 8 + Math.random() * 12;
    }

    const yaw = Math.random() * Math.PI * 2;
    rig.group.position.copy(spawnPos);
    rig.group.rotation.y = yaw;
    this.rootGroup.add(rig.group);

    const npc: NPCEntity = {
      id: `guest_${this.nextNpcId++}`,
      name: pick(GUEST_NAMES),
      role: 'guest',
      rig,
      position: spawnPos,
      yaw,
      targetYaw: yaw,
      speed: 0,
      walkSpeed: 1.55 + Math.random() * 0.72,
      laneOffset,
      state: 'strolling',
      stateTimer: Math.random() * 3.0,
      path: [],
      pathIndex: 0,
      targetBuildingUid: null,
      targetBuildingCategory: null,
      vendorBuildingUid: null,
      eatTimer,
      reactionCooldown: 3 + Math.random() * 12,
      particleCooldown: 0,
      mood: 76 + Math.random() * 20,
    };

    this.npcs.push(npc);
    this.assignGuestDestination(npc);
    return npc;
  }

  private spawnVendor(
    building: AnimatedBuildingInstance,
    pos: THREE.Vector3,
    yaw: number
  ): NPCEntity {
    const def = CATALOG[building.typeId];
    const accentHex = parseHexColor(def?.accentColor ?? '#f97316', 0xf97316);

    const rig = new CharacterRig({
      role: 'vendor',
      skinColor: pick(SKIN_TONES),
      hairColor: pick(HAIR_COLORS),
      hairStyle: 'vendor_visor',
      topColor: 0xf8fafc,
      accentColor: accentHex,
      bottomColor: 0x334155,
      scale: 0.98 + Math.random() * 0.05,
    });

    rig.group.position.copy(pos);
    rig.group.rotation.y = yaw;
    this.rootGroup.add(rig.group);

    const npc: NPCEntity = {
      id: `vendor_${this.nextNpcId++}`,
      name: `${pick(VENDOR_NAMES)} (${def?.name ?? 'Booth'})`,
      role: 'vendor',
      rig,
      position: pos.clone(),
      yaw,
      targetYaw: yaw,
      speed: 0,
      walkSpeed: 0,
      laneOffset: 0,
      state: 'vending',
      stateTimer: 2 + Math.random() * 5,
      path: [],
      pathIndex: 0,
      targetBuildingUid: building.uid,
      targetBuildingCategory: def?.category ?? 'food',
      vendorBuildingUid: building.uid,
      eatTimer: 0,
      reactionCooldown: 6 + Math.random() * 10,
      particleCooldown: 0,
      mood: 92,
    };

    this.npcs.push(npc);
    return npc;
  }

  private spawnStaff(
    role: 'mechanic' | 'janitor' | 'mascot',
    atEntrance = false
  ): NPCEntity {
    let cell: GridCoords;
    if (atEntrance) {
      cell = { gx: 15 + (Math.random() < 0.5 ? 0 : 1), gz: 26 };
    } else if (role === 'mascot') {
      cell = this.getSpawnCell(true);
    } else {
      cell = this.getSpawnCell(false);
    }

    const pos = gridToWorldCenter(cell.gx, cell.gz);
    const existingMascots = this.npcs.filter((n) => n.role === 'mascot').length;
    const mascotVariant: 'bear' | 'dino' = existingMascots % 2 === 0 ? 'bear' : 'dino';

    let appearance: CharacterAppearance;
    let name: string;

    if (role === 'mechanic') {
      appearance = {
        role: 'mechanic',
        skinColor: pick(SKIN_TONES),
        hairColor: pick(HAIR_COLORS),
        hairStyle: 'hard_hat',
        tool: 'wrench',
      };
      name = `Tech ${pick(MECHANIC_NAMES)}`;
    } else if (role === 'janitor') {
      appearance = {
        role: 'janitor',
        skinColor: pick(SKIN_TONES),
        hairColor: pick(HAIR_COLORS),
        hairStyle: 'janitor_cap',
        tool: 'broom',
      };
      name = `Crew ${pick(JANITOR_NAMES)}`;
    } else {
      appearance = {
        role: 'mascot',
        mascotVariant,
      };
      name = mascotVariant === 'bear' ? 'Sunny Bear' : 'Astro Dino';
    }

    const rig = new CharacterRig(appearance);
    const yaw = Math.random() * Math.PI * 2;
    rig.group.position.copy(pos);
    rig.group.rotation.y = yaw;
    this.rootGroup.add(rig.group);

    const npc: NPCEntity = {
      id: `${role}_${this.nextNpcId++}`,
      name,
      role,
      rig,
      position: pos,
      yaw,
      targetYaw: yaw,
      speed: 0,
      walkSpeed: role === 'mechanic' ? 2.15 : role === 'janitor' ? 1.85 : 1.55,
      laneOffset: (Math.random() - 0.5) * 1.4,
      state: 'strolling',
      stateTimer: 1 + Math.random() * 2,
      path: [],
      pathIndex: 0,
      targetBuildingUid: null,
      targetBuildingCategory: null,
      vendorBuildingUid: null,
      eatTimer: 0,
      reactionCooldown: 4 + Math.random() * 8,
      particleCooldown: 0,
      mascotVariant: role === 'mascot' ? mascotVariant : undefined,
      mood: 96,
    };

    this.npcs.push(npc);
    if (role === 'mechanic') this.assignMechanicDestination(npc);
    else if (role === 'janitor') this.assignJanitorDestination(npc);
    else this.assignMascotDestination(npc);

    return npc;
  }

  // ==========================================================================
  // Pathfinding & Destination Selection
  // ==========================================================================

  private buildSmoothWaypoints(
    gridPath: GridCoords[],
    laneOffset: number,
    finalPoint?: THREE.Vector3
  ): THREE.Vector3[] {
    const waypoints: THREE.Vector3[] = [];
    if (gridPath.length === 0) {
      if (finalPoint) waypoints.push(finalPoint.clone());
      return waypoints;
    }

    for (let i = 0; i < gridPath.length; i++) {
      const curr = gridToWorldCenter(gridPath[i].gx, gridPath[i].gz);

      // Compute perpendicular lane offset for natural wide-stream crowd flow
      let dirX = 0;
      let dirZ = 1;
      if (i + 1 < gridPath.length) {
        const next = gridToWorldCenter(gridPath[i + 1].gx, gridPath[i + 1].gz);
        dirX = next.x - curr.x;
        dirZ = next.z - curr.z;
      } else if (i > 0) {
        const prev = gridToWorldCenter(gridPath[i - 1].gx, gridPath[i - 1].gz);
        dirX = curr.x - prev.x;
        dirZ = curr.z - prev.z;
      }

      const len = Math.hypot(dirX, dirZ) || 1;
      const perpX = -dirZ / len;
      const perpZ = dirX / len;

      const ox = curr.x + perpX * laneOffset;
      const oz = curr.z + perpZ * laneOffset;

      if (!this.parkGrid.isSolidBlockedAtWorld(ox, oz, 0.42)) {
        curr.x = ox;
        curr.z = oz;
      }

      waypoints.push(curr);
    }

    if (finalPoint) {
      // Add small random stand-spot jitter so guests don't stack on a single pixel
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.45 + Math.random() * 0.95;
      const fx = finalPoint.x + Math.cos(angle) * radius;
      const fz = finalPoint.z + Math.sin(angle) * radius;
      if (!this.parkGrid.isSolidBlockedAtWorld(fx, fz, 0.4)) {
        waypoints.push(new THREE.Vector3(fx, 0, fz));
      } else {
        waypoints.push(finalPoint.clone());
      }
    }

    return waypoints;
  }

  private navigateToPoint(
    npc: NPCEntity,
    targetWorld: THREE.Vector3,
    building: AnimatedBuildingInstance | null
  ): boolean {
    const startCell = worldToGrid(npc.position.x, npc.position.z);
    const goalCell = worldToGrid(targetWorld.x, targetWorld.z);

    let gridPath = this.parkGrid.findPath(startCell, goalCell);
    if (gridPath.length === 0) {
      // Try nearest path cell to goal if goal cell itself is slightly inside a building edge
      const paths = this.parkGrid.getPathCells();
      if (paths.length > 0) {
        let closest = paths[0];
        let bestD = Infinity;
        for (const p of paths) {
          const d = Math.abs(p.gx - goalCell.gx) + Math.abs(p.gz - goalCell.gz);
          if (d < bestD) {
            bestD = d;
            closest = p;
          }
        }
        gridPath = this.parkGrid.findPath(startCell, closest);
      }
    }

    if (gridPath.length > 0) {
      // Skip starting cell if already very close to it
      const trimmed = gridPath.length > 1 ? gridPath.slice(1) : gridPath;
      npc.path = this.buildSmoothWaypoints(trimmed, npc.laneOffset, targetWorld);
      npc.pathIndex = 0;
      npc.targetBuildingUid = building ? building.uid : null;
      npc.targetBuildingCategory = building ? CATALOG[building.typeId].category : null;
      npc.state = 'strolling';
      return true;
    }

    return false;
  }

  private assignGuestDestination(npc: NPCEntity): void {
    const rides = this.parkGrid.getBuildingsByCategory('ride');
    const foods = this.parkGrid.getBuildingsByCategory('food');
    const carnivals = this.parkGrid.getBuildingsByCategory('carnival');
    const scenery = this.parkGrid
      .getBuildingsByCategory('scenery')
      .filter((b) => b.typeId === 'fountain' || b.typeId === 'bench_lamp' || b.typeId === 'arch_neon');

    const roll = Math.random();
    let chosen: AnimatedBuildingInstance | null = null;

    if (roll < 0.36 && rides.length > 0) {
      chosen = pick(rides);
    } else if (roll < 0.58 && foods.length > 0) {
      chosen = pick(foods);
    } else if (roll < 0.78 && carnivals.length > 0) {
      chosen = pick(carnivals);
    } else if (roll < 0.9 && scenery.length > 0) {
      chosen = pick(scenery);
    }

    if (chosen && this.navigateToPoint(npc, chosen.interactionPoint, chosen)) {
      return;
    }

    // Fallback: scenic stroll to a random path cell
    const goalCell = this.getSpawnCell(false);
    const goalWorld = gridToWorldCenter(goalCell.gx, goalCell.gz);
    if (!this.navigateToPoint(npc, goalWorld, null)) {
      // Direct gentle wander if isolated
      npc.path = [goalWorld];
      npc.pathIndex = 0;
      npc.targetBuildingUid = null;
      npc.targetBuildingCategory = null;
      npc.state = 'strolling';
    }
  }

  private assignMechanicDestination(npc: NPCEntity): void {
    const rides = this.parkGrid.getBuildingsByCategory('ride');
    if (rides.length > 0) {
      const ride = pick(rides);
      if (this.navigateToPoint(npc, ride.interactionPoint, ride)) {
        return;
      }
    }
    const cell = this.getSpawnCell(false);
    const world = gridToWorldCenter(cell.gx, cell.gz);
    if (!this.navigateToPoint(npc, world, null)) {
      npc.path = [world];
      npc.pathIndex = 0;
      npc.state = 'strolling';
    }
  }

  private assignJanitorDestination(npc: NPCEntity): void {
    const cell = this.getSpawnCell(false);
    const world = gridToWorldCenter(cell.gx, cell.gz);
    if (!this.navigateToPoint(npc, world, null)) {
      npc.path = [world];
      npc.pathIndex = 0;
      npc.state = 'strolling';
    }
  }

  private assignMascotDestination(npc: NPCEntity): void {
    // Prefer central plaza, fountain, and entrance boulevard
    const cell = this.getSpawnCell(true);
    const world = gridToWorldCenter(cell.gx, cell.gz);
    if (!this.navigateToPoint(npc, world, null)) {
      npc.path = [world];
      npc.pathIndex = 0;
      npc.state = 'strolling';
    }
  }

  // ==========================================================================
  // Per-Role AI Updates
  // ==========================================================================

  private stepAlongPath(npc: NPCEntity, dt: number): boolean {
    if (npc.pathIndex >= npc.path.length) {
      npc.speed = 0;
      return true;
    }

    const target = npc.path[npc.pathIndex];
    const dx = target.x - npc.position.x;
    const dz = target.z - npc.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.42) {
      npc.pathIndex++;
      if (npc.pathIndex >= npc.path.length) {
        npc.speed = 0;
        return true;
      }
      return false;
    }

    this.tmpDir.set(dx / dist, 0, dz / dist);

    // Lightweight organic crowd separation steering
    const sep = this.computeSeparation(npc);
    this.tmpDir.x += sep.x * 0.65;
    this.tmpDir.z += sep.z * 0.65;
    const dirLen = Math.hypot(this.tmpDir.x, this.tmpDir.z) || 1;
    this.tmpDir.x /= dirLen;
    this.tmpDir.z /= dirLen;

    const stepDist = Math.min(dist, npc.walkSpeed * dt);
    const nx = THREE.MathUtils.clamp(
      npc.position.x + this.tmpDir.x * stepDist,
      -PARK_HALF_SIZE + 2,
      PARK_HALF_SIZE - 2
    );
    const nz = THREE.MathUtils.clamp(
      npc.position.z + this.tmpDir.z * stepDist,
      -PARK_HALF_SIZE + 2,
      PARK_HALF_SIZE - 2
    );

    if (!this.parkGrid.isSolidBlockedAtWorld(nx, nz, 0.32)) {
      npc.position.x = nx;
      npc.position.z = nz;
      npc.speed = stepDist / Math.max(dt, 0.001);
    } else if (!this.parkGrid.isSolidBlockedAtWorld(nx, npc.position.z, 0.32)) {
      npc.position.x = nx;
      npc.speed = npc.walkSpeed * 0.6;
    } else if (!this.parkGrid.isSolidBlockedAtWorld(npc.position.x, nz, 0.32)) {
      npc.position.z = nz;
      npc.speed = npc.walkSpeed * 0.6;
    } else {
      // Blocked by a newly placed building — skip waypoint / repath
      npc.pathIndex = npc.path.length;
      npc.speed = 0;
      return true;
    }

    npc.targetYaw = Math.atan2(this.tmpDir.x, this.tmpDir.z);
    npc.yaw = lerpAngle(npc.yaw, npc.targetYaw, 1 - Math.exp(-9 * dt));
    npc.rig.group.position.copy(npc.position);
    npc.rig.group.rotation.y = npc.yaw;

    return false;
  }

  private updateGuest(
    npc: NPCEntity,
    dt: number,
    elapsed: number,
    mascots: NPCEntity[],
    onRevenue?: (amount: number, source: string) => void
  ): void {
    // Check mascot proximity aura
    let nearMascot: NPCEntity | null = null;
    for (const m of mascots) {
      const dSq =
        (m.position.x - npc.position.x) ** 2 + (m.position.z - npc.position.z) ** 2;
      if (dSq < 42) {
        nearMascot = m;
        npc.mood = Math.min(100, npc.mood + dt * 4.5);
        break;
      }
    }

    // Countdown eating timer
    if (npc.eatTimer > 0) {
      npc.eatTimer -= dt;
      if (npc.eatTimer <= 0 && npc.rig.getHeldItem() !== 'balloon') {
        npc.rig.setHeldItem('none');
      }
    }

    let animMode: CharacterAnimMode = 'idle';

    if (npc.state === 'strolling') {
      const arrived = this.stepAlongPath(npc, dt);
      animMode = npc.speed > 0.25 ? 'walk' : 'idle';

      // Cheer occasionally when passing a dancing mascot
      if (nearMascot && npc.reactionCooldown <= 0 && Math.random() < 0.04) {
        this.spawnReaction(npc.position, Math.random() < 0.5 ? 'heart' : 'star');
        npc.reactionCooldown = 14 + Math.random() * 10;
      }

      if (arrived) {
        this.onGuestArrived(npc, onRevenue);
      }
    } else {
      // Visiting an attraction, stall, carnival booth, or plaza
      npc.stateTimer -= dt;
      npc.yaw = lerpAngle(npc.yaw, npc.targetYaw, 1 - Math.exp(-7 * dt));
      npc.rig.group.rotation.y = npc.yaw;

      if (nearMascot && nearMascot.state === 'dancing') {
        animMode = 'wave';
      } else if (npc.eatTimer > 0 && npc.rig.getHeldItem() !== 'none' && npc.rig.getHeldItem() !== 'balloon') {
        animMode = 'eat';
      } else if (
        npc.targetBuildingCategory === 'ride' ||
        npc.targetBuildingCategory === 'carnival'
      ) {
        animMode = Math.sin(elapsed * 0.9 + npc.laneOffset * 3) > 0.35 ? 'wave' : 'idle';
      } else {
        animMode = 'idle';
      }

      if (npc.stateTimer <= 0) {
        this.assignGuestDestination(npc);
      }
    }

    npc.rig.animate(dt, npc.speed, elapsed, animMode);
  }

  private onGuestArrived(
    npc: NPCEntity,
    onRevenue?: (amount: number, source: string) => void
  ): void {
    npc.state = 'visiting';
    npc.stateTimer = 3.5 + Math.random() * 5.0;

    const building = npc.targetBuildingUid
      ? this.parkGrid.getAllBuildings().find((b) => b.uid === npc.targetBuildingUid) ?? null
      : null;

    if (building) {
      npc.targetYaw = Math.atan2(
        building.worldCenter.x - npc.position.x,
        building.worldCenter.z - npc.position.z
      );

      const def = CATALOG[building.typeId];
      if (def) {
        if (def.category === 'food') {
          const menu = def.foodMenu;
          const item = menu && menu.length > 0 ? pick(menu) : null;
          const price = item ? item.price : (def.ticketIncome ?? 9);
          const held: HeldItemType = item ? item.heldItem : 'burger';

          npc.rig.setHeldItem(held);
          npc.eatTimer = 14 + Math.random() * 14;
          npc.mood = Math.min(100, npc.mood + 10);

          onRevenue?.(price, def.name);
          if (npc.reactionCooldown <= 0 && Math.random() < 0.65) {
            this.spawnReaction(npc.position, 'burger');
            npc.reactionCooldown = 14 + Math.random() * 10;
          }
        } else if (def.category === 'ride') {
          const fare = def.ticketIncome ?? 12;
          npc.mood = Math.min(100, npc.mood + 12);
          onRevenue?.(fare, def.name);
          if (npc.reactionCooldown <= 0 && Math.random() < 0.55) {
            this.spawnReaction(npc.position, Math.random() < 0.55 ? 'star' : 'smile');
            npc.reactionCooldown = 14 + Math.random() * 10;
          }
        } else if (def.category === 'carnival') {
          const fee = def.ticketIncome ?? 10;
          npc.mood = Math.min(100, npc.mood + 9);
          onRevenue?.(fee, def.name);

          // Lucky carnival winner gets a colorful floating balloon!
          if (Math.random() < 0.32) {
            npc.rig.setHeldItem('balloon');
            npc.eatTimer = 0;
          }
          if (npc.reactionCooldown <= 0 && Math.random() < 0.6) {
            this.spawnReaction(npc.position, 'ticket');
            npc.reactionCooldown = 14 + Math.random() * 10;
          }
        } else if (npc.reactionCooldown <= 0 && Math.random() < 0.3) {
          this.spawnReaction(npc.position, Math.random() < 0.5 ? 'smile' : 'heart');
          npc.reactionCooldown = 16 + Math.random() * 12;
        }
      }
    }
  }

  private updateVendor(npc: NPCEntity, dt: number, elapsed: number): void {
    npc.stateTimer -= dt;
    if (npc.stateTimer <= 0) {
      npc.stateTimer = 2.6 + Math.random() * 4.5;
      npc.state = npc.state === 'vending' ? 'visiting' : 'vending';
    }

    // Check if a guest is standing right at the counter -> wave warmly!
    const neighbors = this.getNearbyNPCs(npc.position.x, npc.position.z);
    let guestAtCounter = false;
    for (const other of neighbors) {
      if (other.role === 'guest') {
        const dSq =
          (other.position.x - npc.position.x) ** 2 +
          (other.position.z - npc.position.z) ** 2;
        if (dSq < 18) {
          guestAtCounter = true;
          break;
        }
      }
    }

    const mode: CharacterAnimMode = guestAtCounter
      ? Math.sin(elapsed * 1.4 + npc.position.x) > 0.1
        ? 'wave'
        : 'work'
      : npc.state === 'vending'
        ? 'work'
        : 'idle';

    npc.rig.animate(dt, 0, elapsed, mode);
  }

  private updateMechanic(npc: NPCEntity, dt: number, elapsed: number): void {
    let mode: CharacterAnimMode = 'idle';

    if (npc.state === 'strolling') {
      const arrived = this.stepAlongPath(npc, dt);
      mode = npc.speed > 0.2 ? 'walk' : 'idle';
      if (arrived) {
        npc.state = 'working';
        npc.stateTimer = 4.5 + Math.random() * 4.0;
        const b = npc.targetBuildingUid
          ? this.parkGrid.getAllBuildings().find((x) => x.uid === npc.targetBuildingUid)
          : null;
        if (b) {
          npc.targetYaw = Math.atan2(
            b.worldCenter.x - npc.position.x,
            b.worldCenter.z - npc.position.z
          );
        }
        if (npc.reactionCooldown <= 0 && Math.random() < 0.45) {
          this.spawnReaction(npc.position, 'wrench');
          npc.reactionCooldown = 18;
        }
      }
    } else {
      npc.stateTimer -= dt;
      npc.yaw = lerpAngle(npc.yaw, npc.targetYaw, 1 - Math.exp(-8 * dt));
      npc.rig.group.rotation.y = npc.yaw;
      mode = 'work';

      // Emit occasional crisp tuning sparks near mechanic's wrench
      if (npc.particleCooldown <= 0) {
        const fx = npc.position.x + Math.sin(npc.yaw) * 0.55;
        const fz = npc.position.z + Math.cos(npc.yaw) * 0.55;
        this.spawnEffectBurst(fx, 1.05, fz, true);
        npc.particleCooldown = 0.75 + Math.random() * 0.85;
      }

      if (npc.stateTimer <= 0) {
        this.assignMechanicDestination(npc);
      }
    }

    npc.rig.animate(dt, npc.speed, elapsed, mode);
  }

  private updateJanitor(npc: NPCEntity, dt: number, elapsed: number): void {
    let mode: CharacterAnimMode = 'idle';

    if (npc.state === 'strolling') {
      const arrived = this.stepAlongPath(npc, dt);
      mode = npc.speed > 0.2 ? 'walk' : 'idle';
      if (arrived) {
        npc.state = 'working';
        npc.stateTimer = 3.5 + Math.random() * 3.0;
        if (npc.reactionCooldown <= 0 && Math.random() < 0.35) {
          this.spawnReaction(npc.position, 'sparkle');
          npc.reactionCooldown = 20;
        }
      }
    } else {
      npc.stateTimer -= dt;
      mode = 'work';
      this.cleanliness = Math.min(100, this.cleanliness + dt * 0.65);

      if (npc.particleCooldown <= 0) {
        const fx = npc.position.x + Math.sin(npc.yaw) * 0.45;
        const fz = npc.position.z + Math.cos(npc.yaw) * 0.45;
        this.spawnEffectBurst(fx, 0.2, fz, false);
        npc.particleCooldown = 0.9 + Math.random() * 0.7;
      }

      if (npc.stateTimer <= 0) {
        this.assignJanitorDestination(npc);
      }
    }

    npc.rig.animate(dt, npc.speed, elapsed, mode);
  }

  private updateMascot(npc: NPCEntity, dt: number, elapsed: number): void {
    let mode: CharacterAnimMode = 'dance';

    if (npc.state === 'strolling') {
      const arrived = this.stepAlongPath(npc, dt);
      mode = npc.speed > 0.2 ? 'walk' : 'dance';
      if (arrived) {
        npc.state = 'dancing';
        npc.stateTimer = 5.5 + Math.random() * 4.5;
        if (npc.reactionCooldown <= 0) {
          this.spawnReaction(npc.position, Math.random() < 0.5 ? 'star' : 'heart');
          npc.reactionCooldown = 10 + Math.random() * 6;
        }
      }
    } else {
      npc.stateTimer -= dt;
      // Playful spin & wave while entertaining the plaza crowd
      npc.yaw += Math.sin(elapsed * 1.4 + npc.laneOffset) * dt * 0.55;
      npc.rig.group.rotation.y = npc.yaw;
      mode = Math.sin(elapsed * 0.7) > -0.35 ? 'dance' : 'wave';

      if (npc.stateTimer <= 0) {
        this.assignMascotDestination(npc);
      }
    }

    npc.rig.animate(dt, npc.speed, elapsed, mode);
  }

  // ==========================================================================
  // Spatial Hash Separation & Park Metrics
  // ==========================================================================

  private rebuildSpatialGrid(): void {
    this.spatialGrid.clear();
    for (const npc of this.npcs) {
      const bx = Math.floor(npc.position.x / 2.5);
      const bz = Math.floor(npc.position.z / 2.5);
      const key = `${bx},${bz}`;
      let bucket = this.spatialGrid.get(key);
      if (!bucket) {
        bucket = [];
        this.spatialGrid.set(key, bucket);
      }
      bucket.push(npc);
    }
  }

  private getNearbyNPCs(wx: number, wz: number): NPCEntity[] {
    const bx = Math.floor(wx / 2.5);
    const bz = Math.floor(wz / 2.5);
    const out: NPCEntity[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.spatialGrid.get(`${bx + dx},${bz + dz}`);
        if (bucket) {
          for (const item of bucket) out.push(item);
        }
      }
    }
    return out;
  }

  private computeSeparation(npc: NPCEntity): THREE.Vector3 {
    this.tmpNext.set(0, 0, 0);
    const bx = Math.floor(npc.position.x / 2.5);
    const bz = Math.floor(npc.position.z / 2.5);
    const minDist = 1.05;
    const minDistSq = minDist * minDist;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.spatialGrid.get(`${bx + dx},${bz + dz}`);
        if (!bucket) continue;
        for (const other of bucket) {
          if (other === npc || other.role === 'vendor') continue;
          const ox = npc.position.x - other.position.x;
          const oz = npc.position.z - other.position.z;
          const dSq = ox * ox + oz * oz;
          if (dSq > 0.0001 && dSq < minDistSq) {
            const d = Math.sqrt(dSq);
            const strength = (minDist - d) / minDist;
            this.tmpNext.x += (ox / d) * strength;
            this.tmpNext.z += (oz / d) * strength;
          }
        }
      }
    }

    return this.tmpNext;
  }

  private updateParkMetrics(dt: number): void {
    const counts = this.getStaffCounts();
    const guests = this.getGuestCount();
    const rides = this.parkGrid.getBuildingsByCategory('ride').length;
    const foods = this.parkGrid.getBuildingsByCategory('food').length;
    const carnivals = this.parkGrid.getBuildingsByCategory('carnival').length;

    // Cleanliness gently decays with crowd density and recovers with janitors
    const litterRate = guests * 0.0065;
    const cleanRate = counts.janitors * 0.24;
    this.cleanliness = THREE.MathUtils.clamp(
      this.cleanliness + (cleanRate - litterRate) * dt,
      25,
      100
    );

    // Decay temporary hype boost gradually
    this.hypeBoost = Math.max(0, this.hypeBoost - dt * 0.35);

    // Target happiness derived from attractions, staff coverage, cleanliness, & hype
    const varietyBonus = Math.min(22, rides * 3.2 + foods * 2.0 + carnivals * 1.8);
    const staffBonus = Math.min(16, counts.mascots * 4.5 + counts.mechanics * 2.0);
    const cleanFactor = (this.cleanliness - 50) * 0.25;
    const targetHappiness = THREE.MathUtils.clamp(
      54 + varietyBonus + staffBonus + cleanFactor + this.hypeBoost,
      30,
      100
    );

    this.happiness = THREE.MathUtils.lerp(
      this.happiness,
      targetHappiness,
      1 - Math.exp(-0.25 * dt)
    );
  }

  // ==========================================================================
  // Floating Reaction Bubbles & Spark Particles
  // ==========================================================================

  private spawnReaction(worldPos: THREE.Vector3, kind: ReactionKind): void {
    const slot = this.reactions.find((r) => !r.active);
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.duration = 2.05;
    slot.baseX = worldPos.x;
    slot.baseY = worldPos.y + 2.28;
    slot.baseZ = worldPos.z;
    slot.material.map = getReactionTexture(kind);
    slot.material.opacity = 0;
    slot.material.needsUpdate = true;
    slot.sprite.position.set(slot.baseX, slot.baseY, slot.baseZ);
    slot.sprite.scale.set(0.35, 0.35, 1);
    slot.sprite.visible = true;
  }

  private updateReactions(dt: number): void {
    for (const r of this.reactions) {
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        r.active = false;
        r.sprite.visible = false;
        continue;
      }

      // Pop-in scale + smooth upward float + fade-out
      const pop = t < 0.16 ? THREE.MathUtils.smoothstep(t / 0.16, 0, 1) : 1;
      const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : pop;
      const scale = 0.68 * (0.65 + 0.35 * pop);

      r.sprite.position.set(r.baseX, r.baseY + t * 0.78, r.baseZ);
      r.sprite.scale.set(scale, scale, 1);
      r.material.opacity = Math.max(0, Math.min(1, fade));
    }
  }

  private spawnEffectBurst(x: number, y: number, z: number, isSpark: boolean): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.duration = isSpark ? 0.42 + Math.random() * 0.2 : 0.6 + Math.random() * 0.25;
      p.mesh.material = isSpark ? this.sparkMat : this.sweepMat;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(isSpark ? 1.0 : 0.85);
      p.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const spd = isSpark ? 1.1 + Math.random() * 1.4 : 0.4 + Math.random() * 0.6;
      p.velocity.set(
        Math.cos(angle) * spd,
        isSpark ? 1.4 + Math.random() * 1.2 : 0.7 + Math.random() * 0.6,
        Math.sin(angle) * spd
      );

      spawned++;
      if (spawned >= 3) break;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      const t = p.age / p.duration;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.velocity.y -= 5.2 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 8 * dt;
      p.mesh.scale.setScalar(Math.max(0.05, 1 - t));
    }
  }

  // ==========================================================================
  // Contextual NPC Dialogue
  // ==========================================================================

  private buildDialogueForNPC(npc: NPCEntity): string {
    if (npc.role === 'mascot') {
      if (npc.mascotVariant === 'bear') {
        return pick([
          '*Big fuzzy high-five!* Welcome to Solar Coast — this sunset is pure magic!',
          '*Happy bear dance!* Have you tried riding the Hyperion Coaster yet?',
          '*Waves enthusiastically!* Grab a Sunset Gelato and win some carnival tickets!',
        ]);
      }
      return pick([
        '*Cosmic dino roar & groove!* Ready to soar on the Sky Drop Tower, explorer?!',
        '*Wags tail happily!* Astro Dino gives this park 10 out of 10 stars!',
        '*Strikes a heroic pose!* Don’t forget to check out the Grand Prize Exchange!',
      ]);
    }

    if (npc.role === 'mechanic') {
      return pick([
        'Just finished inspecting the coaster track and launch brakes — running silky smooth!',
        'All rides are tuned to peak thrill and 100% safety clearance on my watch.',
        'Love hearing the crowd cheer on the Sunset Ferris Wheel. Best job on the coast!',
      ]);
    }

    if (npc.role === 'janitor') {
      return pick([
        `Park cleanliness is looking sharp at ${this.getCleanliness()}%! Keeping every paver sparkling.`,
        'Sweeping the boardwalk at golden hour? Honestly, best office view in the world.',
        'Spotted a dropped churro wrapper earlier — boardwalk is spotless again!',
      ]);
    }

    if (npc.role === 'vendor') {
      const building = npc.vendorBuildingUid
        ? this.parkGrid.getAllBuildings().find((b) => b.uid === npc.vendorBuildingUid)
        : null;
      const def = building ? CATALOG[building.typeId] : null;
      if (def?.isPrizeBooth) {
        return 'Step up to the Grand Prize Exchange! Trade carnival tickets for Golden Crowns, Neon Shades, and Turbo Sneakers!';
      }
      if (def?.category === 'carnival') {
        return `Step right up to ${def.name}! Test your aim and stack big carnival ticket combos!`;
      }
      if (def?.category === 'food') {
        return `Welcome to ${def.name}! Fresh boardwalk treats ready to top off your energy!`;
      }
      return 'Welcome to Solar Coast! Let me know if you need anything at the counter!';
    }

    // Guest contextual lines
    const held = npc.rig.getHeldItem();
    if (held === 'burger' || held === 'fries') {
      return 'This Vice Burger & Fries combo is unreal — best theme park food ever!';
    }
    if (held === 'icecream' || held === 'churro') {
      return 'Sunset Gelato & warm cinnamon churros while strolling the midway... pure perfection!';
    }
    if (held === 'smoothie') {
      return 'Tiki Juice & Boba totally refreshed my energy for another coaster run!';
    }
    if (held === 'balloon') {
      return 'I just crushed it at the carnival midway and scored this awesome balloon!';
    }

    const building = npc.targetBuildingUid
      ? this.parkGrid.getAllBuildings().find((b) => b.uid === npc.targetBuildingUid)
      : null;
    if (building) {
      const def = CATALOG[building.typeId];
      if (def?.category === 'ride') {
        return `Heading over to ${def.name}! The coastal skyline view from up there is breathtaking!`;
      }
    }

    return pick([
      'This park has total Vice Coast vibes — the neon lights at golden hour look incredible!',
      'We rode the Starlight Carousel twice already and now we are hitting the Ferris Wheel!',
      'Have you seen Sunny Bear and Astro Dino dancing by the Grand Plaza Fountain? Love it!',
      'Every corner of this boardwalk is buzzing — five stars from our whole crew!',
    ]);
  }
}

// Re-export CELL_SIZE check usage so linter/tree-shaking stays clean if needed
export const NPC_LANE_MAX_OFFSET = CELL_SIZE * 0.3;
