import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { BuildCameraController } from '../src/controllers/BuildCameraController';
import { PlayController } from '../src/controllers/PlayController';
import { TextureFactory } from '../src/engine/TextureFactory';
import { ParkGrid } from '../src/world/ParkGrid';
import { NPCManager } from '../src/entities/NPCManager';
import { createStarterParkLayout } from '../src/config/starterPark';

function createMockCanvasElement(): HTMLCanvasElement {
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

describe('BuildCameraController (6-Axis Top-Down Camera)', () => {
  let camera: THREE.PerspectiveCamera;
  let canvas: HTMLCanvasElement;
  let ctrl: BuildCameraController;

  beforeEach(() => {
    camera = new THREE.PerspectiveCamera(54, 1280 / 720, 0.15, 600);
    canvas = createMockCanvasElement();
    ctrl = new BuildCameraController(camera, canvas);
    ctrl.setActive(true);
  });

  it('starts at hero overview framing and exposes all 6 axes', () => {
    const s = ctrl.getState();
    expect(s.x).toBeCloseTo(0, 1);
    expect(s.y).toBeCloseTo(54, 1);
    expect(s.z).toBeCloseTo(12, 1);
    expect(s.yawDeg).toBeCloseTo(0, 1);
    expect(s.pitchDeg).toBeCloseTo(58, 1);
    expect(s.rollDeg).toBeCloseTo(0, 1);
    ctrl.dispose();
  });

  it('clamps and smoothly interpolates all 6 axes including Roll and Top-Down preset', () => {
    ctrl.setAxis('rollDeg', 90); // clamps to +45
    ctrl.setAxis('pitchDeg', 5); // clamps to 16
    ctrl.setAxis('y', 200); // clamps to 115
    ctrl.setAxis('yawDeg', 45);
    ctrl.setAxis('x', 20);
    ctrl.setAxis('z', -15);

    for (let i = 0; i < 120; i++) ctrl.update(1 / 60);
    const s = ctrl.getState();
    expect(s.rollDeg).toBeCloseTo(45, 0);
    expect(s.pitchDeg).toBeCloseTo(16, 0);
    expect(s.y).toBeCloseTo(115, 0);
    expect(s.yawDeg).toBeCloseTo(45, 0);
    expect(s.x).toBeCloseTo(20, 0);
    expect(s.z).toBeCloseTo(-15, 0);

    ctrl.setTopDownPreset();
    for (let i = 0; i < 120; i++) ctrl.update(1 / 60);
    expect(ctrl.getState().pitchDeg).toBeCloseTo(88, 0);
    expect(ctrl.getState().rollDeg).toBeCloseTo(0, 0);

    ctrl.resetView();
    for (let i = 0; i < 120; i++) ctrl.update(1 / 60);
    expect(ctrl.getState().pitchDeg).toBeCloseTo(58, 0);
    expect(ctrl.getState().y).toBeCloseTo(54, 0);
    ctrl.dispose();
  });

  it('raycasts onto the ground plane cleanly', () => {
    ctrl.update(0.016);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshBasicMaterial()
    );
    ground.rotation.x = -Math.PI / 2;
    ground.updateMatrixWorld(true);

    const hit = ctrl.getGroundHit(640, 360, ground);
    expect(hit).not.toBeNull();
    expect(Math.abs(hit!.y)).toBeLessThan(0.01);
    ctrl.dispose();
  });
});

describe('PlayController (GTA6 Third-Person Character, Collision, & Ride POV)', () => {
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let canvas: HTMLCanvasElement;
  let tf: TextureFactory;
  let parkGrid: ParkGrid;
  let npcManager: NPCManager;
  let play: PlayController;

  beforeEach(() => {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    canvas = createMockCanvasElement();
    tf = new TextureFactory();
    parkGrid = new ParkGrid(scene, tf);
    parkGrid.loadLayout(createStarterParkLayout());
    npcManager = new NPCManager(scene, parkGrid);
    npcManager.initCrowd(15);
    npcManager.syncStaffWithBuildings();
    play = new PlayController(scene, camera, canvas);
    play.setActive(true);
  });

  it('spawns on the main entrance boulevard and walks/sprints with stamina consumption', () => {
    const startPos = play.getPosition().clone();
    expect(startPos.z).toBeCloseTo(44, 1);

    // Hold W + Shift to sprint forward (-Z)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }));
    for (let i = 0; i < 60; i++) {
      play.update(1 / 60, i / 60, parkGrid);
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }));

    const endPos = play.getPosition();
    expect(endPos.z).toBeLessThan(startPos.z - 4);
    expect(play.getStamina()).toBeLessThan(100);
    play.dispose();
  });

  it('restores energy and equips wearable prizes including speed_sneakers', () => {
    play.restoreEnergy(25);
    expect(play.getEnergy()).toBeLessThanOrEqual(100);
    expect(() => play.setHeldItem('burger')).not.toThrow();
    expect(() => play.triggerEatAnimation()).not.toThrow();
    expect(() =>
      play.setEquippedPrizes(['neon_shades', 'golden_crown', 'speed_sneakers'])
    ).not.toThrow();
    play.dispose();
  });

  it('teleports cleanly, detects nearby interactables, and rides attractions with POV/Orbit toggle', () => {
    const coaster = parkGrid.getBuildingsByCategory('ride')[0];
    expect(coaster).toBeDefined();

    play.teleportTo(coaster.interactionPoint, coaster.worldCenter);
    const nearby = play.findNearestInteractable(parkGrid, npcManager);
    expect(nearby).not.toBeNull();
    expect(nearby!.kind).toBe('ride');
    expect(nearby!.building?.uid).toBe(coaster.uid);

    // Board the ride
    play.boardRide(coaster);
    expect(play.isRiding()).toBe(true);
    expect(play.getRidingBuildingUid()).toBe(coaster.uid);
    expect(play.getRideCameraMode()).toBe('pov');

    for (let i = 0; i < 30; i++) {
      coaster.update(1 / 60, i / 60, 0.3);
      play.update(1 / 60, i / 60, parkGrid);
    }
    expect(Number.isFinite(camera.position.x)).toBe(true);
    expect(play.getRideThrill()).toBeGreaterThanOrEqual(0);

    // Toggle to orbit camera
    play.toggleRideCamera();
    expect(play.getRideCameraMode()).toBe('orbit');
    play.update(1 / 60, 1.0, parkGrid);
    expect(Number.isFinite(camera.position.y)).toBe(true);

    // Disembark returns player cleanly to ride interaction point
    play.exitRide();
    expect(play.isRiding()).toBe(false);
    expect(play.getRidingBuildingUid()).toBeNull();
    expect(play.getPosition().distanceTo(coaster.interactionPoint)).toBeLessThan(0.5);
    play.dispose();
  });
});
