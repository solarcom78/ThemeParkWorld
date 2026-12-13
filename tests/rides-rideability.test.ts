import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { BuildingTypeId } from '../src/types';
import { CATALOG } from '../src/config/catalog';
import { createStarterParkLayout } from '../src/config/starterPark';
import { TextureFactory } from '../src/engine/TextureFactory';
import { ParkGrid } from '../src/world/ParkGrid';
import { NPCManager } from '../src/entities/NPCManager';
import { PlayController } from '../src/controllers/PlayController';

const ALL_RIDE_IDS: BuildingTypeId[] = [
  'gold_striker',
  'flight_deck',
  'railblazer',
  'star_tower',
  'roller_coaster',
  'ferris_wheel',
  'carousel',
  'drop_tower',
  'swing_ride',
];

function createMockCanvas(): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = 1280;
  el.height = 720;
  el.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 1280,
    bottom: 720,
    width: 1280,
    height: 720,
    toJSON: () => ({}),
  });
  return el;
}

describe('All Rides — End-to-End Rideability Verification', () => {
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let canvas: HTMLCanvasElement;
  let textures: TextureFactory;
  let parkGrid: ParkGrid;
  let npcManager: NPCManager;
  let play: PlayController;

  beforeEach(() => {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    canvas = createMockCanvas();
    textures = new TextureFactory();
    parkGrid = new ParkGrid(scene, textures);
    parkGrid.loadLayout(createStarterParkLayout());
    npcManager = new NPCManager(scene, parkGrid);
    npcManager.initCrowd(20);
    npcManager.syncStaffWithBuildings();
    play = new PlayController(scene, camera, canvas);
    play.setActive(true);
  });

  it('includes every catalog ride type in the starter park with unobstructed, reachable entrances', () => {
    const starterRides = parkGrid.getBuildingsByCategory('ride');
    const presentIds = new Set(starterRides.map((r) => r.typeId));

    for (const rideId of ALL_RIDE_IDS) {
      expect(presentIds.has(rideId), `Starter park is missing ride: ${rideId}`).toBe(true);
      const ride = starterRides.find((r) => r.typeId === rideId)!;

      // Entrance interactionPoint must be inside park bounds and not blocked by any solid building
      expect(Math.abs(ride.interactionPoint.x)).toBeLessThan(61);
      expect(Math.abs(ride.interactionPoint.z)).toBeLessThan(61);
      expect(
        parkGrid.isSolidBlockedAtWorld(ride.interactionPoint.x, ride.interactionPoint.z, 0.4),
        `${rideId} interactionPoint is blocked by a solid collider`
      ).toBe(false);

      // Standing at the ride entrance detects this exact ride as interactable
      play.teleportTo(ride.interactionPoint, ride.worldCenter);
      const nearby = play.findNearestInteractable(parkGrid, npcManager);
      expect(nearby, `${rideId} not detected by findNearestInteractable`).not.toBeNull();
      expect(nearby!.kind).toBe('ride');
      expect(nearby!.building?.uid).toBe(ride.uid);
      expect(nearby!.label).toContain(CATALOG[rideId].name);
    }

    play.dispose();
    npcManager.dispose();
    textures.dispose();
  });

  it.each(ALL_RIDE_IDS)(
    'allows boarding, riding in POV & Orbit cameras, real seat motion, and clean disembark for %s',
    (rideId) => {
      const ride = parkGrid.getBuildingsByCategory('ride').find((r) => r.typeId === rideId)!;
      expect(ride).toBeDefined();
      expect(ride.getSeatTransform).toBeDefined();

      // 1. Walk/teleport to entrance and board
      play.teleportTo(ride.interactionPoint, ride.worldCenter);
      play.boardRide(ride);
      expect(play.isRiding()).toBe(true);
      expect(play.getRidingBuildingUid()).toBe(ride.uid);
      expect(play.getRideCameraMode()).toBe('pov');

      // 2. Simulate full ride cycle in POV mode (18 seconds @ 30Hz)
      let totalSeatDistance = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let maxThrill = 0;
      let prevSeatPos: THREE.Vector3 | null = null;

      const dt = 1 / 30;
      for (let step = 0; step < 540; step++) {
        const elapsed = step * dt;
        ride.update(dt, elapsed, 0.35);
        play.update(dt, elapsed, parkGrid);

        const seat = ride.getSeatTransform!(0, elapsed);
        expect(Number.isFinite(seat.position.x)).toBe(true);
        expect(Number.isFinite(seat.position.y)).toBe(true);
        expect(Number.isFinite(seat.position.z)).toBe(true);
        expect(seat.position.y).toBeGreaterThan(0.2);

        // Look target must be finite and distinct from seat eye position (no degenerate lookAt)
        const eyeDistToTarget = seat.position.distanceTo(seat.lookTarget);
        expect(Number.isFinite(eyeDistToTarget)).toBe(true);
        expect(eyeDistToTarget).toBeGreaterThan(0.4);

        // POV camera tracks rider cleanly above ground with upright horizon
        expect(Number.isFinite(camera.position.x)).toBe(true);
        expect(Number.isFinite(camera.position.y)).toBe(true);
        expect(Number.isFinite(camera.position.z)).toBe(true);
        expect(camera.position.y).toBeGreaterThan(0.5);
        expect(camera.up.y).toBeGreaterThan(0.4);

        // Player world position (used by minimap) follows the moving ride seat
        expect(play.getPosition().distanceTo(seat.position)).toBeLessThan(0.05);

        if (prevSeatPos) {
          totalSeatDistance += seat.position.distanceTo(prevSeatPos);
        }
        prevSeatPos = seat.position.clone();
        minY = Math.min(minY, seat.position.y);
        maxY = Math.max(maxY, seat.position.y);
        minX = Math.min(minX, seat.position.x);
        maxX = Math.max(maxX, seat.position.x);
        minZ = Math.min(minZ, seat.position.z);
        maxZ = Math.max(maxZ, seat.position.z);

        const thrill = play.getRideThrill();
        expect(thrill).toBeGreaterThanOrEqual(0);
        expect(thrill).toBeLessThanOrEqual(100);
        maxThrill = Math.max(maxThrill, thrill);
      }

      // Verify genuine ride-specific motion mechanics!
      expect(totalSeatDistance, `${rideId} seat barely moved`).toBeGreaterThan(8);
      expect(maxThrill, `${rideId} thrill meter never engaged`).toBeGreaterThan(20);

      if (rideId === 'gold_striker' || rideId === 'flight_deck' || rideId === 'roller_coaster') {
        expect(maxY - minY).toBeGreaterThan(4);
        expect(maxX - minX).toBeGreaterThan(8);
      } else if (rideId === 'railblazer') {
        expect(maxY - minY).toBeGreaterThan(6);
        expect(maxX - minX).toBeGreaterThan(8);
      } else if (rideId === 'star_tower') {
        expect(maxY - minY).toBeGreaterThan(12);
        expect(maxX - minX).toBeGreaterThan(4);
      } else if (rideId === 'ferris_wheel') {
        expect(maxY - minY).toBeGreaterThan(8);
      } else if (rideId === 'carousel') {
        expect(maxX - minX).toBeGreaterThan(3);
        expect(maxY - minY).toBeGreaterThan(0.2);
      } else if (rideId === 'drop_tower') {
        expect(maxY - minY).toBeGreaterThan(10);
      } else if (rideId === 'swing_ride') {
        expect(maxX - minX).toBeGreaterThan(4);
        expect(maxY).toBeGreaterThan(4);
      }

      // 3. Switch to Orbit Camera and verify cinematic third-person riding
      play.toggleRideCamera();
      expect(play.getRideCameraMode()).toBe('orbit');

      for (let step = 0; step < 30; step++) {
        const elapsed = 18 + step * dt;
        ride.update(dt, elapsed, 0.35);
        play.update(dt, elapsed, parkGrid);
        expect(Number.isFinite(camera.position.x)).toBe(true);
        expect(camera.position.y).toBeGreaterThanOrEqual(1.1);
        expect(camera.up.y).toBeCloseTo(1, 3);
      }

      // 4. Disembark cleanly and verify player lands on walkable ground & can walk immediately
      play.exitRide();
      expect(play.isRiding()).toBe(false);
      expect(play.getRidingBuildingUid()).toBeNull();
      expect(play.getPosition().y).toBe(0);
      expect(play.getPosition().distanceTo(ride.interactionPoint)).toBeLessThan(0.25);
      expect(
        parkGrid.isSolidBlockedAtWorld(play.getPosition().x, play.getPosition().z, 0.4)
      ).toBe(false);

      // Update one walk frame to confirm third-person camera restores smoothly
      play.update(dt, 19.5, parkGrid);
      expect(camera.up.y).toBeCloseTo(1, 3);
      expect(Number.isFinite(camera.position.x)).toBe(true);

      play.dispose();
      npcManager.dispose();
      textures.dispose();
    }
  );

  it('supports riding newly placed rides across all 4 rotations and multiple seat indices', () => {
    const emptyScene = new THREE.Scene();
    const grid = new ParkGrid(emptyScene, textures);
    const localPlay = new PlayController(emptyScene, camera, canvas);
    localPlay.setActive(true);

    for (const rideId of ALL_RIDE_IDS) {
      for (const rot of [0, 1, 2, 3] as const) {
        grid.clearAll();
        const placed = grid.placeBuilding({
          uid: `${rideId}_rot_${rot}`,
          typeId: rideId,
          gx: 12,
          gz: 12,
          rotation: rot,
        });
        expect(placed, `Failed to place ${rideId} at rotation ${rot}`).not.toBeNull();
        expect(
          grid.isSolidBlockedAtWorld(placed!.interactionPoint.x, placed!.interactionPoint.z, 0.4),
          `${rideId} rot ${rot} interactionPoint blocked`
        ).toBe(false);

        // Verify multiple seat indices return valid transforms
        placed!.update(0.016, 3.5, 0.5);
        for (const seatIdx of [0, 1, 2]) {
          const seat = placed!.getSeatTransform!(seatIdx, 3.5);
          expect(Number.isFinite(seat.position.x)).toBe(true);
          expect(seat.position.y).toBeGreaterThan(0.2);
          expect(seat.quaternion.length()).toBeCloseTo(1, 3);
        }

        // Board -> ride -> disembark
        localPlay.boardRide(placed!);
        expect(localPlay.isRiding()).toBe(true);
        localPlay.update(0.016, 3.5, grid);
        expect(Number.isFinite(camera.position.x)).toBe(true);
        localPlay.exitRide();
        expect(localPlay.isRiding()).toBe(false);
      }
    }

    localPlay.dispose();
    play.dispose();
    npcManager.dispose();
    textures.dispose();
  });

  it('safely disembarks the rider if the ride is demolished mid-ride', () => {
    const ride = parkGrid.getBuildingsByCategory('ride')[0];
    play.boardRide(ride);
    expect(play.isRiding()).toBe(true);

    parkGrid.removeBuildingByUid(ride.uid);
    play.update(0.016, 1.0, parkGrid);

    expect(play.isRiding()).toBe(false);
    expect(play.getRidingBuildingUid()).toBeNull();
    expect(play.getPosition().y).toBe(0);

    play.dispose();
    npcManager.dispose();
    textures.dispose();
  });
});
