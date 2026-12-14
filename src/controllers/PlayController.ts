import * as THREE from 'three';
import { CATALOG } from '../config/catalog';
import { CharacterAnimMode, CharacterRig } from '../entities/CharacterMesh';
import type { NPCManager } from '../entities/NPCManager';
import {
  AnimatedBuildingInstance,
  HeldItemType,
  NearbyInteractable,
  NPCRole,
  PARK_HALF_SIZE,
  WearablePrizeId,
} from '../types';
import type { ParkGrid } from '../world/ParkGrid';

const SPAWN_POSITION = new THREE.Vector3(0, 0, 44);
const PLAYER_RADIUS = 0.45;
const WALK_SPEED = 6.2;
const SPRINT_SPEED = 10.6;
const SPEED_SNEAKERS_MULTIPLIER = 1.25;
const JUMP_VELOCITY = 7.4;
const GRAVITY = 21.0;

const BASE_FOV = 56;
const SPRINT_FOV = 64;
const MIN_CAM_DIST = 3.2;
const MAX_CAM_DIST = 8.5;
const DEFAULT_CAM_DIST = 5.2;
const SHOULDER_RIGHT_OFFSET = 0.45;
const SHOULDER_TARGET_HEIGHT = 1.62;
const MIN_CAM_PITCH = -0.35; // look up at Ferris wheel / coaster
const MAX_CAM_PITCH = 1.05; // look down

const RIDE_ORBIT_MIN_DIST = 4.5;
const RIDE_ORBIT_MAX_DIST = 14.0;
const RIDE_ORBIT_DEFAULT_DIST = 7.8;

const BUILDING_INTERACT_DIST = 4.6;
const NPC_INTERACT_DIST = 3.6;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function formatNPCRoleLabel(role: NPCRole): string {
  switch (role) {
    case 'mascot':
      return 'Park Mascot · Press E to Chat';
    case 'mechanic':
      return 'Ride Mechanic · Press E to Chat';
    case 'janitor':
      return 'Park Janitor · Press E to Chat';
    case 'vendor':
      return 'Stall Vendor · Press E to Chat';
    default:
      return 'Park Guest · Press E to Chat';
  }
}

export class PlayController {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly rig: CharacterRig;

  private isActive = false;
  private isPaused = false;

  // Player locomotion state
  private readonly position = SPAWN_POSITION.clone();
  private velocityY = 0;
  private isGrounded = true;
  private characterYaw = Math.PI; // facing North (-Z) down main boulevard
  private currentSpeed = 0;

  // Player vitals & gear
  private stamina = 100;
  private energy = 94;
  private sprintExhausted = false;
  private eatAnimTimer = 0;
  private equippedPrizes: WearablePrizeId[] = [];

  // Third-person GTA6 spring-arm camera state
  private cameraYaw = 0; // 0 looks straight North (-Z)
  private cameraPitch = 0.16;
  private targetCamDist = DEFAULT_CAM_DIST;
  private currentCamDist = DEFAULT_CAM_DIST;
  private readonly smoothedCamPos = new THREE.Vector3();
  private readonly smoothedLookAt = new THREE.Vector3();
  private cameraNeedsSnap = true;

  // Ride boarding & riding state
  private ridingBuilding: AnimatedBuildingInstance | null = null;
  private readonly rideExitPos = SPAWN_POSITION.clone();
  private rideCameraMode: 'pov' | 'orbit' = 'pov';
  private rideThrill = 0;
  private rideOrbitYaw = 0;
  private rideOrbitPitch = 0.24;
  private rideOrbitDist = RIDE_ORBIT_DEFAULT_DIST;
  private rideCameraNeedsSnap = true;

  // Input state
  private readonly keysDown = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private virtualJumpQueued = false;
  private isDragLooking = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private dragMovedPixels = 0;

  // Ride queue standing state
  private queueStandPos: THREE.Vector3 | null = null;
  private queueLookAtPos: THREE.Vector3 | null = null;
  private onLeaveQueue: (() => void) | null = null;

  // Reusable scratch vectors to avoid per-frame allocations
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpWorldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;

    this.rig = new CharacterRig({ role: 'player' });
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.y = this.characterYaw;
    this.rig.group.visible = false;
    this.scene.add(this.rig.group);

    this.bindEvents();
  }

  public setActive(active: boolean): void {
    if (this.isActive === active) return;
    this.isActive = active;

    if (!active) {
      this.keysDown.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.virtualSprint = false;
      this.virtualJumpQueued = false;
      this.queueStandPos = null;
      this.queueLookAtPos = null;
      this.isDragLooking = false;
      this.releasePointerLock();
      this.rig.group.visible = false;
    } else {
      this.cameraNeedsSnap = true;
      this.rideCameraNeedsSnap = true;
      this.rig.group.visible = !(this.ridingBuilding !== null && this.rideCameraMode === 'pov');
    }
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.keysDown.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.virtualJumpQueued = false;
      this.isDragLooking = false;
      this.releasePointerLock();
    }
  }

  public setVirtualMoveInput(x: number, z: number): void {
    const safeX = Number.isFinite(x) ? THREE.MathUtils.clamp(x, -1, 1) : 0;
    const safeZ = Number.isFinite(z) ? THREE.MathUtils.clamp(z, -1, 1) : 0;
    this.virtualMoveX = Math.abs(safeX) < 0.02 ? 0 : safeX;
    this.virtualMoveZ = Math.abs(safeZ) < 0.02 ? 0 : safeZ;
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = Boolean(active);
  }

  public triggerJump(): void {
    if (!this.isActive || this.isPaused || this.ridingBuilding) return;
    this.virtualJumpQueued = true;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (!this.isActive || this.isPaused) return;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const clampedDx = THREE.MathUtils.clamp(dx, -180, 180);
    const clampedDy = THREE.MathUtils.clamp(dy, -180, 180);
    this.applyLookDelta(clampedDx, clampedDy);
  }

  public setQueueStand(standPos: THREE.Vector3 | null, lookAtPos?: THREE.Vector3): void {
    if (!standPos) {
      this.queueStandPos = null;
      this.queueLookAtPos = null;
      return;
    }
    this.queueStandPos = new THREE.Vector3(
      THREE.MathUtils.clamp(standPos.x, -(PARK_HALF_SIZE - 2), PARK_HALF_SIZE - 2),
      0,
      THREE.MathUtils.clamp(standPos.z, -(PARK_HALF_SIZE - 2), PARK_HALF_SIZE - 2)
    );
    this.queueLookAtPos = lookAtPos ? lookAtPos.clone() : null;
  }

  public setOnLeaveQueue(cb: (() => void) | null): void {
    this.onLeaveQueue = cb;
  }

  public getPosition(): THREE.Vector3 {
    return this.position.clone();
  }

  public getCameraYaw(): number {
    if (this.ridingBuilding && this.rideCameraMode === 'orbit') {
      return this.rideOrbitYaw;
    }
    return this.cameraYaw;
  }

  public getStamina(): number {
    return this.stamina;
  }

  public getEnergy(): number {
    return this.energy;
  }

  public restoreEnergy(amount: number): void {
    if (!Number.isFinite(amount)) return;
    this.energy = THREE.MathUtils.clamp(this.energy + amount, 0, 100);
    // Eating/drinking also gives a refreshing stamina boost
    this.stamina = THREE.MathUtils.clamp(this.stamina + amount * 0.6, 0, 100);
    this.sprintExhausted = false;
  }

  public setHeldItem(item: HeldItemType): void {
    this.rig.setHeldItem(item);
  }

  public triggerEatAnimation(): void {
    this.eatAnimTimer = 2.2;
  }

  public isEating(): boolean {
    return this.eatAnimTimer > 0;
  }

  public setEquippedPrizes(prizes: WearablePrizeId[]): void {
    this.equippedPrizes = [...prizes];
    this.rig.setEquippedPrizes(this.equippedPrizes);
  }

  public teleportTo(pos: THREE.Vector3, lookAtPos?: THREE.Vector3): void {
    if (this.ridingBuilding) {
      this.exitRide();
    }
    this.queueStandPos = null;
    this.queueLookAtPos = null;
    this.position.set(
      THREE.MathUtils.clamp(pos.x, -60, 60),
      0,
      THREE.MathUtils.clamp(pos.z, -60, 60)
    );
    this.velocityY = 0;
    this.isGrounded = true;
    this.currentSpeed = 0;
    if (lookAtPos) {
      const dx = lookAtPos.x - this.position.x;
      const dz = lookAtPos.z - this.position.z;
      if (dx * dx + dz * dz > 0.01) {
        const yaw = Math.atan2(dx, dz);
        this.characterYaw = yaw;
        this.cameraYaw = yaw;
      }
    }
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.set(0, this.characterYaw, 0);
  }

  public boardRide(building: AnimatedBuildingInstance): void {
    if (!building.getSeatTransform) return;

    this.queueStandPos = null;
    this.queueLookAtPos = null;

    this.rideExitPos.copy(building.interactionPoint);
    this.rideExitPos.y = 0;

    this.ridingBuilding = building;
    this.rideCameraMode = 'pov';
    this.rideThrill = 20;
    this.rideOrbitYaw = this.cameraYaw;
    this.rideOrbitPitch = 0.24;
    this.rideOrbitDist = RIDE_ORBIT_DEFAULT_DIST;
    this.rideCameraNeedsSnap = true;

    this.velocityY = 0;
    this.isGrounded = true;
    this.currentSpeed = 0;
    this.rig.group.visible = false;
  }

  public exitRide(): void {
    if (!this.ridingBuilding) return;

    this.ridingBuilding = null;
    this.rideThrill = 0;

    this.position.copy(this.rideExitPos);
    this.position.y = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.currentSpeed = 0;

    this.rig.group.quaternion.identity();
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.set(0, this.characterYaw, 0);
    this.rig.group.visible = this.isActive;

    this.cameraNeedsSnap = true;
  }

  public toggleRideCamera(): void {
    if (!this.ridingBuilding) return;
    this.rideCameraMode = this.rideCameraMode === 'pov' ? 'orbit' : 'pov';
    this.rig.group.visible = this.isActive && this.rideCameraMode === 'orbit';
    this.rideCameraNeedsSnap = true;
  }

  public isRiding(): boolean {
    return this.ridingBuilding !== null;
  }

  public getRidingBuildingUid(): string | null {
    return this.ridingBuilding ? this.ridingBuilding.uid : null;
  }

  public getRideCameraMode(): 'pov' | 'orbit' {
    return this.rideCameraMode;
  }

  public getRideThrill(): number {
    return this.rideThrill;
  }

  public findNearestInteractable(
    parkGrid: ParkGrid,
    npcManager: NPCManager
  ): NearbyInteractable | null {
    if (this.ridingBuilding) return null;

    let best: NearbyInteractable | null = null;
    let bestDist = Infinity;

    const buildings: AnimatedBuildingInstance[] = parkGrid.getAllBuildings();
    for (let i = 0; i < buildings.length; i++) {
      const building = buildings[i];
      const item = CATALOG[building.typeId];
      if (!item) continue;

      let kind: NearbyInteractable['kind'] | null = null;
      let label = '';
      let sublabel = '';

      if (item.isRideable && building.getSeatTransform) {
        kind = 'ride';
        label = `Board ${item.name}`;
        sublabel = `Excitement ${item.excitement}/10 · Press E to Ride`;
      } else if (item.foodMenu && item.foodMenu.length > 0) {
        kind = 'food';
        label = `Order at ${item.name}`;
        sublabel = 'Fresh Food & Drinks · Restores Energy';
      } else if (item.carnivalGame) {
        kind = 'carnival';
        label = `Play ${item.name}`;
        sublabel = 'Carnival Mini-Game · Win Tickets';
      } else if (item.isPrizeBooth) {
        kind = 'prize';
        label = `Redeem at ${item.name}`;
        sublabel = 'Trade Tickets for Wearables & Perks';
      }

      if (!kind) continue;

      const dx = this.position.x - building.interactionPoint.x;
      const dz = this.position.z - building.interactionPoint.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= BUILDING_INTERACT_DIST && dist < bestDist) {
        bestDist = dist;
        best = {
          kind,
          id: building.uid,
          label,
          sublabel,
          position: building.interactionPoint.clone(),
          building,
        };
      }
    }

    const nearestNPC = npcManager.findNearestInteractiveNPC(this.position, NPC_INTERACT_DIST);
    if (nearestNPC) {
      const dx = this.position.x - nearestNPC.position.x;
      const dz = this.position.z - nearestNPC.position.z;
      const npcDist = Math.hypot(dx, dz);

      // Slight preference (+0.35m) to nearby ride/stall counters when standing right in front of them
      if (npcDist <= NPC_INTERACT_DIST && npcDist + 0.35 < bestDist) {
        best = {
          kind: 'npc',
          id: nearestNPC.id,
          label: `Chat with ${nearestNPC.name}`,
          sublabel: formatNPCRoleLabel(nearestNPC.role),
          position: nearestNPC.position.clone(),
          npcName: nearestNPC.name,
          npcRole: nearestNPC.role,
          npcDialogue: nearestNPC.dialogue,
        };
      }
    }

    return best;
  }

  public update(dt: number, elapsed: number, parkGrid: ParkGrid): void {
    if (!this.isActive) return;

    const clampedDt = Math.min(dt, 0.08);

    if (this.eatAnimTimer > 0) {
      this.eatAnimTimer = Math.max(0, this.eatAnimTimer - clampedDt);
    }

    // If riding a ride that was somehow removed, safely disembark
    if (this.ridingBuilding) {
      if (!parkGrid.getBuildingByUid(this.ridingBuilding.uid)) {
        this.exitRide();
      } else {
        this.updateRiding(clampedDt, elapsed);
        return;
      }
    }

    this.updateWalking(clampedDt, elapsed, parkGrid);
    this.updateThirdPersonCamera(clampedDt, parkGrid);
  }

  public dispose(): void {
    this.releasePointerLock();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.domElement.removeEventListener('click', this.onCanvasClick);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.scene.remove(this.rig.group);
    this.rig.dispose();
  }

  private updateWalking(dt: number, elapsed: number, parkGrid: ParkGrid): void {
    let kbForward = 0;
    let kbRight = 0;
    let wantsSprint = false;
    let wantsJump = false;

    if (!this.isPaused) {
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kbForward += 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kbForward -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kbRight += 1;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kbRight -= 1;
      wantsSprint =
        this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight') || this.virtualSprint;
      wantsJump = this.keysDown.has('Space') || this.virtualJumpQueued;
    }
    this.virtualJumpQueued = false;

    const virtualMag = Math.hypot(this.virtualMoveX, this.virtualMoveZ);

    // Ride queue standing: gently glide into queue spot facing the ride;
    // pressing WASD/arrows or pushing virtual stick > 0.25 leaves the queue automatically.
    if (this.queueStandPos) {
      const wantsToLeaveQueue =
        !this.isPaused && (kbForward !== 0 || kbRight !== 0 || virtualMag > 0.25);

      if (wantsToLeaveQueue) {
        this.queueStandPos = null;
        this.queueLookAtPos = null;
        this.onLeaveQueue?.();
      } else {
        this.updateQueueStanding(dt, elapsed);
        return;
      }
    }

    let inputForward = 0;
    let inputRight = 0;
    if (!this.isPaused) {
      inputForward = THREE.MathUtils.clamp(kbForward + this.virtualMoveZ, -1, 1);
      inputRight = THREE.MathUtils.clamp(kbRight + this.virtualMoveX, -1, 1);
    }

    const inputMagnitude = Math.min(1, Math.hypot(inputForward, inputRight));
    const isMoving = inputMagnitude > 0.05;

    // Stamina & sprint exhaustion logic
    if (this.sprintExhausted && this.stamina >= 18) {
      this.sprintExhausted = false;
    }

    const isSprinting = isMoving && wantsSprint && !this.sprintExhausted && this.stamina > 0.5;
    if (isSprinting) {
      const energyDrainMod = this.energy < 20 ? 1.3 : 1.0;
      this.stamina = Math.max(0, this.stamina - 22 * energyDrainMod * dt);
      if (this.stamina <= 0.1) {
        this.sprintExhausted = true;
      }
      this.energy = Math.max(0, this.energy - 1.6 * dt);
    } else {
      const regenBase = isMoving ? 19 : 30;
      const energyRegenScale = 0.55 + (this.energy / 100) * 0.45;
      this.stamina = Math.min(100, this.stamina + regenBase * energyRegenScale * dt);
      if (isMoving) {
        this.energy = Math.max(0, this.energy - 0.35 * dt);
      }
    }

    // Compute world-space movement vector relative to camera yaw
    const hasSpeedSneakers = this.equippedPrizes.includes('speed_sneakers');
    const speedMult = hasSpeedSneakers ? SPEED_SNEAKERS_MULTIPLIER : 1.0;
    const targetSpeed = isMoving
      ? (isSprinting ? SPRINT_SPEED : WALK_SPEED) * speedMult * inputMagnitude
      : 0;

    const speedLerp = 1 - Math.exp(-14 * dt);
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, speedLerp);

    if (isMoving) {
      const fwdX = -Math.sin(this.cameraYaw);
      const fwdZ = -Math.cos(this.cameraYaw);
      const rightX = Math.cos(this.cameraYaw);
      const rightZ = -Math.sin(this.cameraYaw);

      let moveX = fwdX * inputForward + rightX * inputRight;
      let moveZ = fwdZ * inputForward + rightZ * inputRight;
      const len = Math.hypot(moveX, moveZ);
      if (len > 0.0001) {
        moveX /= len;
        moveZ /= len;
      }

      // Smoothly turn character toward movement direction
      const desiredYaw = Math.atan2(moveX, moveZ);
      const yawDiff = shortestAngleDiff(this.characterYaw, desiredYaw);
      this.characterYaw += yawDiff * (1 - Math.exp(-13 * dt));

      // Smooth sliding collision resolution along X and Z independently
      const stepDist = this.currentSpeed * dt;
      const nextX = THREE.MathUtils.clamp(
        this.position.x + moveX * stepDist,
        -(PARK_HALF_SIZE - 2),
        PARK_HALF_SIZE - 2
      );
      const nextZ = THREE.MathUtils.clamp(
        this.position.z + moveZ * stepDist,
        -(PARK_HALF_SIZE - 2),
        PARK_HALF_SIZE - 2
      );

      const xFree = !parkGrid.isSolidBlockedAtWorld(nextX, this.position.z, PLAYER_RADIUS);
      const zFree = !parkGrid.isSolidBlockedAtWorld(this.position.x, nextZ, PLAYER_RADIUS);

      if (xFree && zFree) {
        if (!parkGrid.isSolidBlockedAtWorld(nextX, nextZ, PLAYER_RADIUS)) {
          this.position.x = nextX;
          this.position.z = nextZ;
        } else {
          // Corner grazing: slide along dominant axis
          if (Math.abs(moveX) >= Math.abs(moveZ)) {
            this.position.x = nextX;
          } else {
            this.position.z = nextZ;
          }
        }
      } else if (xFree) {
        this.position.x = nextX;
      } else if (zFree) {
        this.position.z = nextZ;
      }
    }

    // Jump & Gravity
    if (wantsJump && this.isGrounded) {
      this.velocityY = JUMP_VELOCITY;
      this.isGrounded = false;
    }

    if (!this.isGrounded || this.velocityY !== 0) {
      this.velocityY -= GRAVITY * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    }

    // Update character rig transform & animation
    this.rig.group.visible = this.isActive;
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.set(0, this.characterYaw, 0);

    let animMode: CharacterAnimMode = 'idle';
    if (!this.isGrounded) {
      animMode = 'jump';
    } else if (isSprinting && this.currentSpeed > 7.0) {
      animMode = 'run';
    } else if (this.currentSpeed > 0.35) {
      animMode = 'walk';
    } else if (this.eatAnimTimer > 0) {
      animMode = 'eat';
    }

    this.rig.animate(dt, this.currentSpeed, elapsed, animMode);

    // Subtle dynamic FOV boost when sprinting
    const targetFov = isSprinting ? SPRINT_FOV : BASE_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-7 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private updateQueueStanding(dt: number, elapsed: number): void {
    const targetPos = this.queueStandPos;
    if (!targetPos) return;

    // Gentle idle stamina recovery while waiting in line
    const energyRegenScale = 0.55 + (this.energy / 100) * 0.45;
    this.stamina = Math.min(100, this.stamina + 30 * energyRegenScale * dt);
    if (this.sprintExhausted && this.stamina >= 18) {
      this.sprintExhausted = false;
    }

    // Slide smoothly into the assigned queue spot
    const prevX = this.position.x;
    const prevZ = this.position.z;
    const dxToSpot = targetPos.x - prevX;
    const dzToSpot = targetPos.z - prevZ;
    const distToSpot = Math.hypot(dxToSpot, dzToSpot);

    const slideAlpha = 1 - Math.exp(-6.5 * dt);
    if (distToSpot > 0.02) {
      this.position.x = THREE.MathUtils.lerp(prevX, targetPos.x, slideAlpha);
      this.position.z = THREE.MathUtils.lerp(prevZ, targetPos.z, slideAlpha);
    } else {
      this.position.x = targetPos.x;
      this.position.z = targetPos.z;
    }

    const movedDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    const instSpeed = dt > 0.0001 ? Math.min(WALK_SPEED, movedDist / dt) : 0;
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, instSpeed, 1 - Math.exp(-12 * dt));

    // Turn smoothly toward travel direction while stepping forward, then face the ride
    if (distToSpot > 0.25) {
      const moveYaw = Math.atan2(dxToSpot, dzToSpot);
      const yawDiff = shortestAngleDiff(this.characterYaw, moveYaw);
      this.characterYaw += yawDiff * (1 - Math.exp(-10 * dt));
    } else if (this.queueLookAtPos) {
      const lookDx = this.queueLookAtPos.x - this.position.x;
      const lookDz = this.queueLookAtPos.z - this.position.z;
      if (lookDx * lookDx + lookDz * lookDz > 0.001) {
        const lookYaw = Math.atan2(lookDx, lookDz);
        const yawDiff = shortestAngleDiff(this.characterYaw, lookYaw);
        this.characterYaw += yawDiff * (1 - Math.exp(-8 * dt));
      }
    }

    // Settle gracefully to ground if mid-air
    if (!this.isGrounded || this.velocityY !== 0) {
      this.velocityY -= GRAVITY * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    }

    this.rig.group.visible = this.isActive;
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.set(0, this.characterYaw, 0);

    let animMode: CharacterAnimMode = 'idle';
    if (!this.isGrounded) {
      animMode = 'jump';
    } else if (this.currentSpeed > 0.35) {
      animMode = 'walk';
    } else if (this.eatAnimTimer > 0) {
      animMode = 'eat';
    }

    this.rig.animate(dt, this.currentSpeed, elapsed, animMode);

    // Restore base FOV while queuing
    if (Math.abs(this.camera.fov - BASE_FOV) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, BASE_FOV, 1 - Math.exp(-7 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private updateThirdPersonCamera(dt: number, parkGrid: ParkGrid): void {
    const smoothZoom = 1 - Math.exp(-10 * dt);
    this.currentCamDist = THREE.MathUtils.lerp(this.currentCamDist, this.targetCamDist, smoothZoom);

    // Right vector relative to camera yaw for GTA6 over-the-shoulder framing
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    // Pivot sits slightly above player's right shoulder
    const pivot = this.tmpVecA.set(
      this.position.x + rightX * SHOULDER_RIGHT_OFFSET,
      this.position.y + SHOULDER_TARGET_HEIGHT,
      this.position.z + rightZ * SHOULDER_RIGHT_OFFSET
    );

    const cosPitch = Math.cos(this.cameraPitch);
    const sinPitch = Math.sin(this.cameraPitch);

    const armDirX = Math.sin(this.cameraYaw) * cosPitch;
    const armDirY = sinPitch;
    const armDirZ = Math.cos(this.cameraYaw) * cosPitch;

    // Gentle spring-arm obstacle pull-in so backing into a stall doesn't clip camera inside it
    let effectiveDist = this.currentCamDist;
    const probeSteps = 5;
    for (let s = 1; s <= probeSteps; s++) {
      const frac = s / probeSteps;
      const probeDist = this.currentCamDist * frac;
      const px = pivot.x + armDirX * probeDist;
      const py = pivot.y + armDirY * probeDist + 0.45;
      const pz = pivot.z + armDirZ * probeDist;
      if (py < 3.6 && parkGrid.isSolidBlockedAtWorld(px, pz, 0.3)) {
        effectiveDist = Math.max(1.85, probeDist - 0.45);
        break;
      }
    }

    const idealCamPos = this.tmpVecB.set(
      pivot.x + armDirX * effectiveDist,
      Math.max(0.75, pivot.y + armDirY * effectiveDist + 0.48),
      pivot.z + armDirZ * effectiveDist
    );

    // Look slightly ahead of the shoulder pivot for cinematic framing
    const lookTarget = this.tmpVecC.set(
      pivot.x - Math.sin(this.cameraYaw) * 1.4,
      pivot.y + 0.12 - sinPitch * 0.4,
      pivot.z - Math.cos(this.cameraYaw) * 1.4
    );

    if (this.cameraNeedsSnap) {
      this.smoothedCamPos.copy(idealCamPos);
      this.smoothedLookAt.copy(lookTarget);
      this.cameraNeedsSnap = false;
    } else {
      const posAlpha = 1 - Math.exp(-15 * dt);
      const lookAlpha = 1 - Math.exp(-18 * dt);
      this.smoothedCamPos.lerp(idealCamPos, posAlpha);
      this.smoothedLookAt.lerp(lookTarget, lookAlpha);
    }

    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.smoothedCamPos);
    this.camera.lookAt(this.smoothedLookAt);
  }

  private updateRiding(dt: number, elapsed: number): void {
    const building = this.ridingBuilding;
    if (!building || !building.getSeatTransform) return;

    const seat = building.getSeatTransform(0, elapsed);

    // Keep player position synced to moving ride seat (so minimap tracks the rider!)
    this.position.copy(seat.position);

    // Compute smooth thrill meter (0..100) from ride speed + altitude excitement
    const altitudeBonus = THREE.MathUtils.clamp((seat.position.y - 2) * 1.1, 0, 22);
    const targetThrill = THREE.MathUtils.clamp(seat.speedNorm * 92 + altitudeBonus, 14, 100);
    this.rideThrill = THREE.MathUtils.lerp(this.rideThrill, targetThrill, 1 - Math.exp(-5 * dt));

    // Place rider avatar inside the moving seat
    this.rig.group.position.copy(seat.position);
    this.rig.group.quaternion.copy(seat.quaternion);
    this.rig.group.visible = this.isActive && this.rideCameraMode === 'orbit';
    this.rig.animate(dt, 0, elapsed, 'sit');

    if (this.rideCameraMode === 'pov') {
      // First-person thrilling ride camera anchored at rider eye level
      this.tmpUp.set(0, 1, 0).applyQuaternion(seat.quaternion).normalize();
      // Gently blend seat up with world up so banked turns feel exciting without horizon flip
      const blendedUp = this.tmpUp.lerp(this.tmpWorldUp, 0.65).normalize();

      const eyePos = this.tmpVecA
        .copy(seat.position)
        .addScaledVector(blendedUp, 0.92);

      const lookPos = this.tmpVecB.copy(seat.lookTarget);

      if (this.rideCameraNeedsSnap) {
        this.smoothedCamPos.copy(eyePos);
        this.smoothedLookAt.copy(lookPos);
        this.rideCameraNeedsSnap = false;
      } else {
        const eyeAlpha = 1 - Math.exp(-26 * dt);
        const lookAlpha = 1 - Math.exp(-16 * dt);
        this.smoothedCamPos.lerp(eyePos, eyeAlpha);
        this.smoothedLookAt.lerp(lookPos, lookAlpha);
      }

      this.camera.up.copy(blendedUp);
      this.camera.position.copy(this.smoothedCamPos);
      this.camera.lookAt(this.smoothedLookAt);

      // Dynamic thrill FOV widening during high-speed dives & drops
      const targetFov = 58 + (this.rideThrill / 100) * 12;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
        this.camera.updateProjectionMatrix();
      }
    } else {
      // Cinematic third-person orbit camera around the moving ride seat
      const cosPitch = Math.cos(this.rideOrbitPitch);
      const sinPitch = Math.sin(this.rideOrbitPitch);

      const idealPos = this.tmpVecA.set(
        seat.position.x + Math.sin(this.rideOrbitYaw) * cosPitch * this.rideOrbitDist,
        Math.max(1.2, seat.position.y + 1.0 + sinPitch * this.rideOrbitDist),
        seat.position.z + Math.cos(this.rideOrbitYaw) * cosPitch * this.rideOrbitDist
      );

      const lookPos = this.tmpVecB.set(seat.position.x, seat.position.y + 0.85, seat.position.z);

      if (this.rideCameraNeedsSnap) {
        this.smoothedCamPos.copy(idealPos);
        this.smoothedLookAt.copy(lookPos);
        this.rideCameraNeedsSnap = false;
      } else {
        const posAlpha = 1 - Math.exp(-12 * dt);
        const lookAlpha = 1 - Math.exp(-16 * dt);
        this.smoothedCamPos.lerp(idealPos, posAlpha);
        this.smoothedLookAt.lerp(lookPos, lookAlpha);
      }

      this.camera.up.set(0, 1, 0);
      this.camera.position.copy(this.smoothedCamPos);
      this.camera.lookAt(this.smoothedLookAt);

      if (Math.abs(this.camera.fov - BASE_FOV) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, BASE_FOV, 1 - Math.exp(-6 * dt));
        this.camera.updateProjectionMatrix();
      }
    }
  }

  private applyLookDelta(dx: number, dy: number): void {
    const yawSensitivity = 0.0032;
    const pitchSensitivity = 0.0026;

    if (this.ridingBuilding && this.rideCameraMode === 'orbit') {
      this.rideOrbitYaw -= dx * yawSensitivity;
      this.rideOrbitPitch = THREE.MathUtils.clamp(
        this.rideOrbitPitch + dy * pitchSensitivity,
        -0.35,
        1.15
      );
      return;
    }

    this.cameraYaw -= dx * yawSensitivity;
    this.cameraPitch = THREE.MathUtils.clamp(
      this.cameraPitch + dy * pitchSensitivity,
      MIN_CAM_PITCH,
      MAX_CAM_PITCH
    );
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore browser pointer lock exit errors
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.domElement.addEventListener('mousedown', this.onMouseDown);
    this.domElement.addEventListener('click', this.onCanvasClick);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isActive || this.isPaused || isEditableElement(e.target)) return;

    if (e.code === 'Space') {
      e.preventDefault();
    }
    this.keysDown.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onWindowBlur = (): void => {
    this.keysDown.clear();
    this.isDragLooking = false;
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.isActive || this.isPaused) return;
    if (e.button === 0 || e.button === 2) {
      this.isDragLooking = true;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.dragMovedPixels = 0;
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.isActive || this.isPaused) return;

    if (document.pointerLockElement === this.domElement) {
      // Guard against occasional browser movement spikes on initial lock
      const dx = THREE.MathUtils.clamp(e.movementX, -120, 120);
      const dy = THREE.MathUtils.clamp(e.movementY, -120, 120);
      this.applyLookDelta(dx, dy);
      return;
    }

    if (this.isDragLooking) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.dragMovedPixels = Math.hypot(
        e.clientX - this.pointerDownX,
        e.clientY - this.pointerDownY
      );
      this.applyLookDelta(dx, dy);
    }
  };

  private readonly onMouseUp = (): void => {
    this.isDragLooking = false;
  };

  private readonly onCanvasClick = (): void => {
    if (!this.isActive || this.isPaused) return;
    // Only engage pointer lock on clean clicks (not after a drag-look gesture)
    if (this.dragMovedPixels > 6) return;
    if (document.pointerLockElement === this.domElement) return;

    try {
      const maybePromise = this.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Gracefully fall back to drag-look if pointer lock is disallowed
        });
      }
    } catch {
      // Gracefully fall back to drag-look
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.isActive || this.isPaused) return;
    e.preventDefault();

    if (this.ridingBuilding && this.rideCameraMode === 'orbit') {
      this.rideOrbitDist = THREE.MathUtils.clamp(
        this.rideOrbitDist + e.deltaY * 0.008,
        RIDE_ORBIT_MIN_DIST,
        RIDE_ORBIT_MAX_DIST
      );
      return;
    }

    this.targetCamDist = THREE.MathUtils.clamp(
      this.targetCamDist + e.deltaY * 0.005,
      MIN_CAM_DIST,
      MAX_CAM_DIST
    );
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.isActive) {
      e.preventDefault();
    }
  };
}
