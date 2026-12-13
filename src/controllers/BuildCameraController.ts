import * as THREE from 'three';
import { PARK_HALF_SIZE, SixAxisState } from '../types';

const DEFAULT_HERO_STATE: SixAxisState = {
  x: 0,
  y: 54,
  z: 12,
  yawDeg: 0,
  pitchDeg: 58,
  rollDeg: 0,
};

const MIN_ALTITUDE = 14;
const MAX_ALTITUDE = 115;
const MIN_PITCH_DEG = 16;
const MAX_PITCH_DEG = 89;
const MIN_ROLL_DEG = -45;
const MAX_ROLL_DEG = 45;
const MAX_PAN_EXTENT = PARK_HALF_SIZE + 8;
const BUILD_BASE_FOV = 56;

function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export class BuildCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;

  private isActive = true;
  private readonly target: SixAxisState = { ...DEFAULT_HERO_STATE };
  private readonly current: SixAxisState = { ...DEFAULT_HERO_STATE };

  private readonly keysDown = new Set<string>();
  private shiftHeld = false;

  private dragMode: 'none' | 'orbit' | 'pitchRoll' = 'none';
  private lastMouseX = 0;
  private lastMouseY = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.bindEvents();
    this.applyCameraTransform();
  }

  public setActive(active: boolean): void {
    if (this.isActive === active) return;
    this.isActive = active;
    if (!active) {
      this.keysDown.clear();
      this.shiftHeld = false;
      this.dragMode = 'none';
    } else {
      // Snap camera immediately on entering Build Mode so there's no jarring jump
      this.applyCameraTransform();
    }
  }

  public getState(): SixAxisState {
    return {
      x: this.current.x,
      y: this.current.y,
      z: this.current.z,
      yawDeg: normalizeAngleDeg(this.current.yawDeg),
      pitchDeg: this.current.pitchDeg,
      rollDeg: this.current.rollDeg,
    };
  }

  public setAxis(axis: keyof SixAxisState, value: number): void {
    if (!Number.isFinite(value)) return;
    switch (axis) {
      case 'x':
        this.target.x = THREE.MathUtils.clamp(value, -MAX_PAN_EXTENT, MAX_PAN_EXTENT);
        break;
      case 'y':
        this.target.y = THREE.MathUtils.clamp(value, MIN_ALTITUDE, MAX_ALTITUDE);
        break;
      case 'z':
        this.target.z = THREE.MathUtils.clamp(value, -MAX_PAN_EXTENT, MAX_PAN_EXTENT);
        break;
      case 'yawDeg':
        this.target.yawDeg = normalizeAngleDeg(value);
        break;
      case 'pitchDeg':
        this.target.pitchDeg = THREE.MathUtils.clamp(value, MIN_PITCH_DEG, MAX_PITCH_DEG);
        break;
      case 'rollDeg':
        this.target.rollDeg = THREE.MathUtils.clamp(value, MIN_ROLL_DEG, MAX_ROLL_DEG);
        break;
    }
  }

  public setTopDownPreset(): void {
    this.target.pitchDeg = 88;
    this.target.rollDeg = 0;
  }

  public resetView(): void {
    this.target.x = DEFAULT_HERO_STATE.x;
    this.target.y = DEFAULT_HERO_STATE.y;
    this.target.z = DEFAULT_HERO_STATE.z;
    this.target.yawDeg = DEFAULT_HERO_STATE.yawDeg;
    this.target.pitchDeg = DEFAULT_HERO_STATE.pitchDeg;
    this.target.rollDeg = DEFAULT_HERO_STATE.rollDeg;
  }

  public getGroundHit(
    clientX: number,
    clientY: number,
    groundPlane: THREE.Object3D
  ): THREE.Vector3 | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(groundPlane, false);
    if (hits.length > 0) {
      return hits[0].point.clone();
    }
    return null;
  }

  public update(dt: number): void {
    if (!this.isActive) return;

    const clampedDt = Math.min(dt, 0.1);
    this.processKeyboardInput(clampedDt);

    // Silky exponential smoothing for all 6 axes
    const smoothFactor = 1 - Math.exp(-10.5 * clampedDt);

    this.current.x = THREE.MathUtils.lerp(this.current.x, this.target.x, smoothFactor);
    this.current.y = THREE.MathUtils.lerp(this.current.y, this.target.y, smoothFactor);
    this.current.z = THREE.MathUtils.lerp(this.current.z, this.target.z, smoothFactor);
    this.current.pitchDeg = THREE.MathUtils.lerp(
      this.current.pitchDeg,
      this.target.pitchDeg,
      smoothFactor
    );
    this.current.rollDeg = THREE.MathUtils.lerp(
      this.current.rollDeg,
      this.target.rollDeg,
      smoothFactor
    );

    // Shortest-path angular smoothing for Yaw so crossing ±180° is seamless
    const dyaw = ((this.target.yawDeg - this.current.yawDeg + 540) % 360) - 180;
    this.current.yawDeg = normalizeAngleDeg(this.current.yawDeg + dyaw * smoothFactor);

    // Gently restore standard Build Mode FOV if returning from sprint/ride in Play Mode
    if (Math.abs(this.camera.fov - BUILD_BASE_FOV) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, BUILD_BASE_FOV, smoothFactor);
      this.camera.updateProjectionMatrix();
    }

    this.applyCameraTransform();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
  }

  private processKeyboardInput(dt: number): void {
    if (this.keysDown.size === 0) return;

    const yawRad = THREE.MathUtils.degToRad(this.current.yawDeg);
    // Forward vector along XZ plane pointing from camera toward target
    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    // Right vector along XZ plane
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    let moveForward = 0;
    let moveRight = 0;

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveForward += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveForward -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveRight += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveForward, moveRight);
      const nf = moveForward / len;
      const nr = moveRight / len;
      const panSpeed = (20 + this.current.y * 0.55) * dt;
      this.target.x = THREE.MathUtils.clamp(
        this.target.x + (fwdX * nf + rightX * nr) * panSpeed,
        -MAX_PAN_EXTENT,
        MAX_PAN_EXTENT
      );
      this.target.z = THREE.MathUtils.clamp(
        this.target.z + (fwdZ * nf + rightZ * nr) * panSpeed,
        -MAX_PAN_EXTENT,
        MAX_PAN_EXTENT
      );
    }

    // Q / E: Roll when Shift is held, Altitude/Zoom otherwise
    const qHeld = this.keysDown.has('KeyQ');
    const eHeld = this.keysDown.has('KeyE');
    if (qHeld || eHeld) {
      const dir = (eHeld ? 1 : 0) - (qHeld ? 1 : 0);
      if (this.shiftHeld) {
        this.target.rollDeg = THREE.MathUtils.clamp(
          this.target.rollDeg + dir * 55 * dt,
          MIN_ROLL_DEG,
          MAX_ROLL_DEG
        );
      } else {
        const zoomSpeed = (24 + this.current.y * 0.45) * dt;
        this.target.y = THREE.MathUtils.clamp(
          this.target.y + dir * zoomSpeed,
          MIN_ALTITUDE,
          MAX_ALTITUDE
        );
      }
    }

    // Z / C: Rotate Yaw left / right
    if (this.keysDown.has('KeyZ')) {
      this.target.yawDeg = normalizeAngleDeg(this.target.yawDeg - 75 * dt);
    }
    if (this.keysDown.has('KeyC')) {
      this.target.yawDeg = normalizeAngleDeg(this.target.yawDeg + 75 * dt);
    }

    // T / G: Tilt Pitch (keep R free for object rotation in Build Mode)
    if (this.keysDown.has('KeyT')) {
      this.target.pitchDeg = THREE.MathUtils.clamp(
        this.target.pitchDeg + 50 * dt,
        MIN_PITCH_DEG,
        MAX_PITCH_DEG
      );
    }
    if (this.keysDown.has('KeyG')) {
      this.target.pitchDeg = THREE.MathUtils.clamp(
        this.target.pitchDeg - 50 * dt,
        MIN_PITCH_DEG,
        MAX_PITCH_DEG
      );
    }
  }

  private applyCameraTransform(): void {
    const yawRad = THREE.MathUtils.degToRad(this.current.yawDeg);
    const pitchRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(this.current.pitchDeg, MIN_PITCH_DEG, MAX_PITCH_DEG)
    );

    // Spherical orbit around (targetX, 0, targetZ) with radius derived from altitude Y
    const orbitRadius = this.current.y * 1.22;
    const camY = Math.max(3.5, orbitRadius * Math.sin(pitchRad));
    const horizDist = orbitRadius * Math.cos(pitchRad);

    const camX = this.current.x + Math.sin(yawRad) * horizDist;
    const camZ = this.current.z + Math.cos(yawRad) * horizDist;

    this.camera.up.set(0, 1, 0);
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.current.x, 0, this.current.z);

    if (Math.abs(this.current.rollDeg) > 0.001) {
      this.camera.rotateZ(THREE.MathUtils.degToRad(this.current.rollDeg));
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.domElement.addEventListener('mousedown', this.onMouseDown);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.shiftHeld = e.shiftKey;
    if (!this.isActive || isEditableElement(e.target)) return;

    if (e.code === 'Home') {
      e.preventDefault();
      this.resetView();
      return;
    }

    this.keysDown.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.shiftHeld = e.shiftKey;
    this.keysDown.delete(e.code);
  };

  private readonly onWindowBlur = (): void => {
    this.keysDown.clear();
    this.shiftHeld = false;
    this.dragMode = 'none';
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.isActive) return;

    if (e.button === 2 || e.button === 1) {
      e.preventDefault();
      this.dragMode = 'orbit';
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 0 && e.altKey) {
      e.preventDefault();
      this.dragMode = 'pitchRoll';
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.isActive || this.dragMode === 'none') return;

    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    if (this.dragMode === 'orbit') {
      this.target.yawDeg = normalizeAngleDeg(this.target.yawDeg - dx * 0.28);
      this.target.pitchDeg = THREE.MathUtils.clamp(
        this.target.pitchDeg + dy * 0.24,
        MIN_PITCH_DEG,
        MAX_PITCH_DEG
      );
    } else if (this.dragMode === 'pitchRoll') {
      this.target.rollDeg = THREE.MathUtils.clamp(
        this.target.rollDeg + dx * 0.22,
        MIN_ROLL_DEG,
        MAX_ROLL_DEG
      );
      this.target.pitchDeg = THREE.MathUtils.clamp(
        this.target.pitchDeg + dy * 0.24,
        MIN_PITCH_DEG,
        MAX_PITCH_DEG
      );
    }
  };

  private readonly onMouseUp = (): void => {
    this.dragMode = 'none';
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.isActive) return;
    e.preventDefault();
    const zoomStep = (e.deltaY * 0.045) * (0.6 + this.target.y / 80);
    this.target.y = THREE.MathUtils.clamp(
      this.target.y + zoomStep,
      MIN_ALTITUDE,
      MAX_ALTITUDE
    );
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.isActive) {
      e.preventDefault();
    }
  };
}
