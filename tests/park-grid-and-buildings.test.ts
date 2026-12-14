import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { TextureFactory } from '../src/engine/TextureFactory';
import { CATALOG_LIST } from '../src/config/catalog';
import { createStarterParkLayout } from '../src/config/starterPark';
import {
  createBuildingInstance,
  createPlacementPreview,
  getRotationYaw,
} from '../src/world/BuildingFactory';
import { ParkGrid } from '../src/world/ParkGrid';
import { gridToWorldCenter } from '../src/types';

describe('TextureFactory', () => {
  it('generates and caches procedural PBR canvas textures cleanly', () => {
    const tf = new TextureFactory();
    const grass1 = tf.getGrassTexture();
    const grass2 = tf.getGrassTexture();
    expect(grass1.map).toBe(grass2.map);
    expect(grass1.bumpMap).toBe(grass2.bumpMap);
    expect(grass1.map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(grass1.bumpMap.colorSpace).toBe(THREE.NoColorSpace);

    expect(tf.getCobbleTexture().map).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getBoardwalkTexture().map).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getNeonPlazaTexture().emissiveMap).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getCarnivalStripeTexture('#ff6b4a', '#ffffff')).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getCheckerTexture('#111111', '#ffffff')).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getBrushedMetalTexture()).toBeInstanceOf(THREE.CanvasTexture);
    expect(tf.getSignTexture('HYPERION', 'COASTER', '#0b0f17', '#ff6b4a')).toBeInstanceOf(
      THREE.CanvasTexture
    );

    tf.dispose();
  });
});

describe('BuildingFactory (All 23 Catalog Buildings & Ride Seat Transforms)', () => {
  it('builds, animates, and creates previews for every catalog building type', () => {
    const tf = new TextureFactory();

    for (const item of CATALOG_LIST) {
      const preview = createPlacementPreview(item.id);
      expect(preview).toBeInstanceOf(THREE.Group);
      expect(preview.children.length).toBeGreaterThan(0);

      const inst = createBuildingInstance(
        { uid: `test_${item.id}`, typeId: item.id, gx: 10, gz: 10, rotation: 1 },
        tf
      );
      expect(inst.group).toBeInstanceOf(THREE.Group);
      expect(inst.group.rotation.y).toBeCloseTo(getRotationYaw(1), 5);
      expect(Number.isFinite(inst.interactionPoint.x)).toBe(true);
      expect(Number.isFinite(inst.interactionPoint.z)).toBe(true);

      // Update across Day, Golden Hour, and Neon Night
      expect(() => inst.update(0.016, 1.0, 0.0)).not.toThrow();
      expect(() => inst.update(0.016, 4.5, 0.4)).not.toThrow();
      expect(() => inst.update(0.016, 12.2, 1.0)).not.toThrow();

      if (item.hasVendor) {
        expect(inst.vendorPoint).toBeDefined();
        expect(typeof inst.vendorYaw).toBe('number');
      }

      if (item.isRideable) {
        expect(inst.getSeatTransform).toBeDefined();
        for (const t of [0.5, 5.0, 14.2]) {
          const seat = inst.getSeatTransform!(0, t);
          expect(Number.isFinite(seat.position.x)).toBe(true);
          expect(Number.isFinite(seat.position.y)).toBe(true);
          expect(Number.isFinite(seat.position.z)).toBe(true);
          expect(Number.isFinite(seat.lookTarget.x)).toBe(true);
          expect(seat.quaternion.length()).toBeCloseTo(1, 3);
          expect(seat.speedNorm).toBeGreaterThanOrEqual(0);
          expect(seat.speedNorm).toBeLessThanOrEqual(1);
        }
      }

      inst.dispose?.();
    }

    tf.dispose();
  });
});

describe('ParkGrid Placement, Collision, Pathfinding & Persistence', () => {
  let scene: THREE.Scene;
  let tf: TextureFactory;
  let grid: ParkGrid;

  beforeEach(() => {
    localStorage.clear();
    scene = new THREE.Scene();
    tf = new TextureFactory();
    grid = new ParkGrid(scene, tf);
  });

  it('validates bounds, prevents overlapping placement, and frees cells on removal', () => {
    expect(grid.canPlace('burger_stall', -1, 5, 0)).toBe(false);
    expect(grid.canPlace('burger_stall', 31, 5, 0)).toBe(false); // 2x2 overflows 32
    expect(grid.canPlace('burger_stall', 5, 5, 0)).toBe(true);

    const placed = grid.placeBuilding({
      uid: 'b1',
      typeId: 'burger_stall',
      gx: 5,
      gz: 5,
      rotation: 0,
    });
    expect(placed).not.toBeNull();
    expect(grid.canPlace('burger_stall', 6, 6, 0)).toBe(false);
    expect(grid.getBuildingAt(5, 5)?.uid).toBe('b1');
    expect(grid.getBuildingAt(6, 6)?.uid).toBe('b1');

    // Solid building blocks player collision at its center
    expect(grid.isSolidBlockedAtWorld(placed!.worldCenter.x, placed!.worldCenter.z)).toBe(true);

    // Park boundary check
    expect(grid.isSolidBlockedAtWorld(63, 0)).toBe(true);
    expect(grid.isSolidBlockedAtWorld(0, -63)).toBe(true);

    // Removal frees all 4 cells
    const removed = grid.removeBuildingAt(6, 6);
    expect(removed?.uid).toBe('b1');
    expect(grid.canPlace('burger_stall', 5, 5, 0)).toBe(true);
    expect(grid.isSolidBlockedAtWorld(placed!.worldCenter.x, placed!.worldCenter.z)).toBe(false);
  });

  it('allows walking across paths, benches, and light arches', () => {
    grid.placeBuilding({ uid: 'p1', typeId: 'path_cobble', gx: 10, gz: 10, rotation: 0 });
    grid.placeBuilding({ uid: 'a1', typeId: 'arch_neon', gx: 11, gz: 10, rotation: 0 });
    grid.placeBuilding({ uid: 'bl1', typeId: 'bench_lamp', gx: 13, gz: 10, rotation: 0 });

    expect(grid.isPathCell(10, 10)).toBe(true);
    expect(grid.isWalkableCell(10, 10)).toBe(true);
    expect(grid.isWalkableCell(11, 10)).toBe(true);
    expect(grid.isWalkableCell(13, 10)).toBe(true);

    const archCenter = gridToWorldCenter(11, 10, 2, 1);
    expect(grid.isSolidBlockedAtWorld(archCenter.x, archCenter.z)).toBe(false);
  });

  it('finds valid walkable paths around solid obstacles and prefers paved paths', () => {
    // Build a vertical wall of palms at gx=10, gz=8..12 blocking direct straight line
    for (let gz = 8; gz <= 12; gz++) {
      grid.placeBuilding({ uid: `wall_${gz}`, typeId: 'palm_grove', gx: 10, gz, rotation: 0 });
    }
    // Lay a paved detour path around gz=7
    for (let gx = 8; gx <= 12; gx++) {
      grid.placeBuilding({ uid: `p_${gx}`, typeId: 'path_cobble', gx, gz: 7, rotation: 0 });
    }

    const start = { gx: 8, gz: 10 };
    const goal = { gx: 12, gz: 10 };
    const path = grid.findPath(start, goal);
    expect(path.length).toBeGreaterThan(4);

    // findPath returns the sequence of waypoints after `start`, ending at `goal`
    const firstStepDist = Math.abs(path[0].gx - start.gx) + Math.abs(path[0].gz - start.gz);
    expect(firstStepDist).toBe(1);
    expect(path[path.length - 1]).toEqual(goal);

    // Should prefer the paved cobble detour at gz=7 over open grass
    expect(path.some((cell) => cell.gz === 7 && cell.gx === 10)).toBe(true);

    // Every step in path must be walkable, avoid the palm wall, and be orthogonally adjacent
    for (let i = 0; i < path.length; i++) {
      expect(grid.isWalkableCell(path[i].gx, path[i].gz)).toBe(true);
      if (i > 0) {
        const dist =
          Math.abs(path[i].gx - path[i - 1].gx) + Math.abs(path[i].gz - path[i - 1].gz);
        expect(dist).toBe(1);
      }
    }
  });

  it('loads starter layout and round-trips cleanly via localStorage', () => {
    const starter = createStarterParkLayout();
    grid.loadLayout(starter);
    expect(grid.getAllBuildings().length).toBe(starter.length);
    expect(grid.getBuildingsByCategory('ride').length).toBe(9);
    expect(grid.getBuildingsByCategory('food').length).toBe(3);
    expect(grid.getBuildingsByCategory('carnival').length).toBe(4);

    grid.saveToStorage();
    grid.clearAll();
    expect(grid.getAllBuildings().length).toBe(0);

    const restored = grid.loadFromStorage();
    expect(restored).toBe(true);
    expect(grid.getAllBuildings().length).toBe(starter.length);
  });
});
