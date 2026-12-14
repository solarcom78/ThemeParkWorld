import * as THREE from 'three';
import { CATALOG } from '../config/catalog';
import { TextureFactory } from '../engine/TextureFactory';
import {
  AnimatedBuildingInstance,
  BuildingCategory,
  BuildingTypeId,
  CELL_SIZE,
  GRID_SIZE,
  GridCoords,
  PlacedBuildingData,
  getRotatedFootprint,
  worldToGrid,
} from '../types';
import { createBuildingInstance } from './BuildingFactory';

const STORAGE_KEY = 'themepark_world_layout_v3';
const PARK_WALK_LIMIT = 62; // Park walkable bounds [-62, 62]
const COLLISION_INSET = 0.25; // Inset solid building AABBs slightly so walkways feel spacious
const TOTAL_CELLS = GRID_SIZE * GRID_SIZE;
const MAX_PATH_EXPANSIONS = 480;

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

function cellIndex(gx: number, gz: number): number {
  return gz * GRID_SIZE + gx;
}

function isValidBuildingTypeId(value: unknown): value is BuildingTypeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CATALOG, value);
}

/**
 * Manages the 32x32 ThemePark World grid occupancy, placed animated 3D buildings,
 * Play Mode collision queries, fast path-preferring NPC pathfinding, and layout persistence.
 */
export class ParkGrid {
  private readonly scene: THREE.Scene;
  private readonly textures: TextureFactory;

  private readonly occupancy = new Map<string, string>();
  private readonly buildings = new Map<string, AnimatedBuildingInstance>();

  // Cached cell lists invalidated on mutation so NPC AI allocates zero garbage
  private cellsDirty = true;
  private cachedWalkableCells: GridCoords[] = [];
  private cachedPathCells: GridCoords[] = [];
  private cachedAllBuildings: AnimatedBuildingInstance[] = [];
  private buildingsDirty = true;

  // Reusable flat scratch buffers for fast, allocation-light pathfinding
  private readonly distBuf = new Int16Array(TOTAL_CELLS);
  private readonly parentBuf = new Int16Array(TOTAL_CELLS);

  constructor(scene: THREE.Scene, textures: TextureFactory) {
    this.scene = scene;
    this.textures = textures;
  }

  public isInBounds(gx: number, gz: number): boolean {
    return gx >= 0 && gx < GRID_SIZE && gz >= 0 && gz < GRID_SIZE;
  }

  public canPlace(
    typeId: BuildingTypeId,
    gx: number,
    gz: number,
    rotation: 0 | 1 | 2 | 3
  ): boolean {
    const item = CATALOG[typeId];
    if (!item) return false;
    const { w, d } = getRotatedFootprint(item.width, item.depth, rotation);
    if (gx < 0 || gz < 0 || gx + w > GRID_SIZE || gz + d > GRID_SIZE) {
      return false;
    }
    for (let x = gx; x < gx + w; x++) {
      for (let z = gz; z < gz + d; z++) {
        if (this.occupancy.has(cellKey(x, z))) {
          return false;
        }
      }
    }
    return true;
  }

  public placeBuilding(data: PlacedBuildingData): AnimatedBuildingInstance | null {
    if (!this.canPlace(data.typeId, data.gx, data.gz, data.rotation)) {
      return null;
    }
    if (this.buildings.has(data.uid)) {
      return null;
    }

    const instance = createBuildingInstance(data, this.textures);
    this.scene.add(instance.group);
    this.buildings.set(data.uid, instance);

    for (let x = data.gx; x < data.gx + instance.widthCells; x++) {
      for (let z = data.gz; z < data.gz + instance.depthCells; z++) {
        this.occupancy.set(cellKey(x, z), data.uid);
      }
    }

    this.cellsDirty = true;
    this.buildingsDirty = true;
    return instance;
  }

  public removeBuildingAt(gx: number, gz: number): AnimatedBuildingInstance | null {
    const uid = this.occupancy.get(cellKey(gx, gz));
    if (!uid) return null;
    return this.removeBuildingByUid(uid);
  }

  public removeBuildingByUid(uid: string): AnimatedBuildingInstance | null {
    const instance = this.buildings.get(uid);
    if (!instance) return null;

    this.scene.remove(instance.group);
    instance.dispose?.();
    this.buildings.delete(uid);

    for (let x = instance.gx; x < instance.gx + instance.widthCells; x++) {
      for (let z = instance.gz; z < instance.gz + instance.depthCells; z++) {
        const key = cellKey(x, z);
        if (this.occupancy.get(key) === uid) {
          this.occupancy.delete(key);
        }
      }
    }

    this.cellsDirty = true;
    this.buildingsDirty = true;
    return instance;
  }

  public getBuildingAt(gx: number, gz: number): AnimatedBuildingInstance | null {
    const uid = this.occupancy.get(cellKey(gx, gz));
    if (!uid) return null;
    return this.buildings.get(uid) ?? null;
  }

  public getBuildingByUid(uid: string): AnimatedBuildingInstance | null {
    return this.buildings.get(uid) ?? null;
  }

  public getAllBuildings(): AnimatedBuildingInstance[] {
    if (this.buildingsDirty) {
      this.cachedAllBuildings = Array.from(this.buildings.values());
      this.buildingsDirty = false;
    }
    return this.cachedAllBuildings;
  }

  public getBuildingsByCategory(category: BuildingCategory): AnimatedBuildingInstance[] {
    const out: AnimatedBuildingInstance[] = [];
    for (const b of this.buildings.values()) {
      if (CATALOG[b.typeId].category === category) {
        out.push(b);
      }
    }
    return out;
  }

  /**
   * True if cell is empty manicured grass OR contains a walkable structure (paths, bench_lamp, arch_neon).
   */
  public isWalkableCell(gx: number, gz: number): boolean {
    if (!this.isInBounds(gx, gz)) return false;
    const uid = this.occupancy.get(cellKey(gx, gz));
    if (!uid) return true;
    const building = this.buildings.get(uid);
    if (!building) return true;
    return Boolean(CATALOG[building.typeId].isWalkable);
  }

  /**
   * True if cell contains a path tile (`category === 'path'`).
   */
  public isPathCell(gx: number, gz: number): boolean {
    if (!this.isInBounds(gx, gz)) return false;
    const uid = this.occupancy.get(cellKey(gx, gz));
    if (!uid) return false;
    const building = this.buildings.get(uid);
    if (!building) return false;
    return CATALOG[building.typeId].category === 'path';
  }

  /**
   * Fast O(1) world-space solid collision check for Play Mode player & NPCs.
   * Checks park perimeter bounds [-62, 62] and solid non-walkable building AABBs inset by 0.25m.
   */
  public isSolidBlockedAtWorld(wx: number, wz: number, radius = 0.45): boolean {
    if (
      wx - radius < -PARK_WALK_LIMIT ||
      wx + radius > PARK_WALK_LIMIT ||
      wz - radius < -PARK_WALK_LIMIT ||
      wz + radius > PARK_WALK_LIMIT
    ) {
      return true;
    }

    // Only inspect grid cells overlapped by the query circle bounding box (1..4 cells)
    const minCell = worldToGrid(wx - radius, wz - radius);
    const maxCell = worldToGrid(wx + radius, wz + radius);
    const x0 = Math.max(0, minCell.gx);
    const x1 = Math.min(GRID_SIZE - 1, maxCell.gx);
    const z0 = Math.max(0, minCell.gz);
    const z1 = Math.min(GRID_SIZE - 1, maxCell.gz);

    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const uid = this.occupancy.get(cellKey(gx, gz));
        if (!uid) continue;
        const building = this.buildings.get(uid);
        if (!building) continue;
        if (CATALOG[building.typeId].isWalkable) continue;

        const minX = building.boundsMin.x + COLLISION_INSET;
        const maxX = building.boundsMax.x - COLLISION_INSET;
        const minZ = building.boundsMin.z + COLLISION_INSET;
        const maxZ = building.boundsMax.z - COLLISION_INSET;

        // Circle vs AABB overlap test
        const closestX = Math.max(minX, Math.min(wx, maxX));
        const closestZ = Math.max(minZ, Math.min(wz, maxZ));
        const dx = wx - closestX;
        const dz = wz - closestZ;
        if (dx * dx + dz * dz < radius * radius) {
          return true;
        }
      }
    }

    return false;
  }

  private rebuildCellCaches(): void {
    const walkable: GridCoords[] = [];
    const paths: GridCoords[] = [];
    for (let gz = 0; gz < GRID_SIZE; gz++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const uid = this.occupancy.get(cellKey(gx, gz));
        if (!uid) {
          walkable.push({ gx, gz });
          continue;
        }
        const b = this.buildings.get(uid);
        if (!b) {
          walkable.push({ gx, gz });
          continue;
        }
        const item = CATALOG[b.typeId];
        if (item.isWalkable) {
          walkable.push({ gx, gz });
          if (item.category === 'path') {
            paths.push({ gx, gz });
          }
        }
      }
    }
    this.cachedWalkableCells = walkable;
    this.cachedPathCells = paths;
    this.cellsDirty = false;
  }

  public getWalkableCells(): GridCoords[] {
    if (this.cellsDirty) this.rebuildCellCaches();
    return this.cachedWalkableCells;
  }

  public getPathCells(): GridCoords[] {
    if (this.cellsDirty) this.rebuildCellCaches();
    return this.cachedPathCells;
  }

  /**
   * Fast bucket-weighted BFS preferring paved path cells (step cost 1) over grass/walkable cells (step cost 4),
   * capped at MAX_PATH_EXPANSIONS so 80+ NPCs navigate effortlessly at 60 FPS.
   */
  public findPath(start: GridCoords, goal: GridCoords): GridCoords[] {
    const sx = THREE.MathUtils.clamp(Math.floor(start.gx), 0, GRID_SIZE - 1);
    const sz = THREE.MathUtils.clamp(Math.floor(start.gz), 0, GRID_SIZE - 1);
    let gxGoal = THREE.MathUtils.clamp(Math.floor(goal.gx), 0, GRID_SIZE - 1);
    let gzGoal = THREE.MathUtils.clamp(Math.floor(goal.gz), 0, GRID_SIZE - 1);

    // If goal cell is inside a solid building, snap goal to nearest walkable neighbor
    if (!this.isWalkableCell(gxGoal, gzGoal)) {
      const snapped = this.findNearestWalkableCell(gxGoal, gzGoal, 3);
      if (!snapped) return [];
      gxGoal = snapped.gx;
      gzGoal = snapped.gz;
    }

    if (sx === gxGoal && sz === gzGoal) {
      return [{ gx: gxGoal, gz: gzGoal }];
    }

    const startIdx = cellIndex(sx, sz);
    const goalIdx = cellIndex(gxGoal, gzGoal);

    const dist = this.distBuf;
    const parent = this.parentBuf;
    dist.fill(0x3fff);
    parent.fill(-1);

    // Dial's bucket queue for small integer step costs (1 for paths/arch, 4 for grass/other walkable)
    const MAX_BUCKET = 256;
    const buckets: number[][] = [];
    const pushBucket = (cost: number, idx: number) => {
      const b = Math.min(cost, MAX_BUCKET - 1);
      let arr = buckets[b];
      if (!arr) {
        arr = [];
        buckets[b] = arr;
      }
      arr.push(idx);
    };

    dist[startIdx] = 0;
    pushBucket(0, startIdx);

    let bestIdx = startIdx;
    let bestH = Math.abs(sx - gxGoal) + Math.abs(sz - gzGoal);
    let expansions = 0;
    let curBucket = 0;

    while (curBucket < MAX_BUCKET && expansions < MAX_PATH_EXPANSIONS) {
      const list = buckets[curBucket];
      if (!list || list.length === 0) {
        curBucket++;
        continue;
      }

      const cur = list.pop()!;
      if (dist[cur] < curBucket) continue; // stale entry

      if (cur === goalIdx) {
        bestIdx = goalIdx;
        break;
      }

      expansions++;
      const cx = cur % GRID_SIZE;
      const cz = (cur - cx) / GRID_SIZE;

      const h = Math.abs(cx - gxGoal) + Math.abs(cz - gzGoal);
      if (h < bestH) {
        bestH = h;
        bestIdx = cur;
      }

      for (let d = 0; d < 4; d++) {
        const nx = cx + DIRS[d][0];
        const nz = cz + DIRS[d][1];
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        if (!this.isWalkableCell(nx, nz)) continue;

        const nIdx = cellIndex(nx, nz);
        const stepCost = this.getStepCost(nx, nz);
        const nextDist = dist[cur] + stepCost;
        if (nextDist < dist[nIdx]) {
          dist[nIdx] = nextDist;
          parent[nIdx] = cur;
          pushBucket(nextDist, nIdx);
        }
      }
    }

    // Reconstruct path from start -> bestIdx (or goalIdx)
    const path: GridCoords[] = [];
    let trace = bestIdx;
    let guard = 0;
    while (trace !== -1 && trace !== startIdx && guard++ < TOTAL_CELLS) {
      const tx = trace % GRID_SIZE;
      const tz = (trace - tx) / GRID_SIZE;
      path.push({ gx: tx, gz: tz });
      trace = parent[trace];
    }
    path.reverse();
    return path;
  }

  private getStepCost(gx: number, gz: number): number {
    const uid = this.occupancy.get(cellKey(gx, gz));
    if (!uid) return 4; // Open grass: walkable fallback, higher cost than paved paths
    const b = this.buildings.get(uid);
    if (!b) return 4;
    const item = CATALOG[b.typeId];
    if (item.category === 'path' || b.typeId === 'arch_neon') {
      return 1; // Preferred paved boulevards & archways
    }
    return 3; // Walkable scenery like bench_lamp
  }

  private findNearestWalkableCell(gx: number, gz: number, maxRadius: number): GridCoords | null {
    for (let r = 1; r <= maxRadius; r++) {
      let best: GridCoords | null = null;
      let bestIsPath = false;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (!this.isWalkableCell(nx, nz)) continue;
          const isPath = this.isPathCell(nx, nz);
          if (!best || (isPath && !bestIsPath)) {
            best = { gx: nx, gz: nz };
            bestIsPath = isPath;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  public update(dt: number, elapsed: number, nightFactor: number): void {
    for (const building of this.buildings.values()) {
      building.update(dt, elapsed, nightFactor);
    }
  }

  public loadLayout(items: PlacedBuildingData[]): void {
    this.clearAll();
    for (const item of items) {
      if (!isValidBuildingTypeId(item.typeId)) continue;
      this.placeBuilding(item);
    }
  }

  public serializeLayout(): PlacedBuildingData[] {
    const out: PlacedBuildingData[] = [];
    for (const b of this.buildings.values()) {
      out.push({
        uid: b.uid,
        typeId: b.typeId,
        gx: b.gx,
        gz: b.gz,
        rotation: b.rotation,
      });
    }
    return out;
  }

  public saveToStorage(): void {
    try {
      const data = this.serializeLayout();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota or private-browsing errors gracefully
    }
  }

  public loadFromStorage(): boolean {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return false;

      const validItems: PlacedBuildingData[] = [];
      for (const entry of parsed) {
        if (
          entry &&
          typeof entry === 'object' &&
          typeof (entry as PlacedBuildingData).uid === 'string' &&
          isValidBuildingTypeId((entry as PlacedBuildingData).typeId) &&
          typeof (entry as PlacedBuildingData).gx === 'number' &&
          typeof (entry as PlacedBuildingData).gz === 'number' &&
          ((entry as PlacedBuildingData).rotation === 0 ||
            (entry as PlacedBuildingData).rotation === 1 ||
            (entry as PlacedBuildingData).rotation === 2 ||
            (entry as PlacedBuildingData).rotation === 3)
        ) {
          validItems.push(entry as PlacedBuildingData);
        }
      }
      if (validItems.length === 0) return false;
      this.loadLayout(validItems);
      return this.buildings.size > 0;
    } catch {
      return false;
    }
  }

  public clearAll(): void {
    for (const b of this.buildings.values()) {
      this.scene.remove(b.group);
      b.dispose?.();
    }
    this.buildings.clear();
    this.occupancy.clear();
    this.cellsDirty = true;
    this.buildingsDirty = true;
    this.cachedWalkableCells = [];
    this.cachedPathCells = [];
    this.cachedAllBuildings = [];
  }

  /** Helper returning the world-space cell size in meters */
  public getCellSize(): number {
    return CELL_SIZE;
  }
}
