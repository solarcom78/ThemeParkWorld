import * as THREE from 'three';
import './styles/main.css';
import {
  AnimatedBuildingInstance,
  BackpackItem,
  BuildTutorialStep,
  BuildingTypeId,
  CELL_SIZE,
  GRID_SIZE,
  GameMode,
  GraphicsQuality,
  MAX_BACKPACK_SLOTS,
  NearbyInteractable,
  PARK_HALF_SIZE,
  PRIZE_TRADEBACK_RATIO,
  ParkEconomyState,
  ParkFeedbackEntry,
  PlacedBuildingData,
  PlayerState,
  PrizeItem,
  RideQueueStatus,
  SixAxisState,
  TimeOfDay,
  UserRole,
  WearablePrizeId,
  getRotatedFootprint,
  getZoneAtWorld,
  gridToWorldCenter,
  worldToGrid,
} from './types';
import { CATALOG, PRIZE_CATALOG } from './config/catalog';
import { createStarterParkLayout } from './config/starterPark';
import { TextureFactory } from './engine/TextureFactory';
import { EnvironmentManager } from './engine/Environment';
import { createPlacementPreview, getRotationYaw } from './world/BuildingFactory';
import { ParkGrid } from './world/ParkGrid';
import { NPCManager } from './entities/NPCManager';
import { BuildCameraController } from './controllers/BuildCameraController';
import { PlayController } from './controllers/PlayController';
import { SoundEngine } from './audio/SoundEngine';
import { CarnivalGameController } from './minigames/CarnivalGames';
import { UIManager } from './ui/UIManager';
import { TouchControls } from './ui/TouchControls';

const STAFF_HIRE_COST: Record<'mechanic' | 'janitor' | 'mascot', number> = {
  mechanic: 350,
  janitor: 250,
  mascot: 500,
};

const FEEDBACK_STORAGE_KEY = 'themepark_world_feedback_v1';
const MAX_FEEDBACK_REWARDS_PER_SESSION = 3;
const FAST_PASS_COST = 15;
const CARNIVAL_ENTRY_FEE = 5;
const RIDE_STAMP_MIN_SECONDS = 4;
const RIDE_STAMP_CASH_BONUS = 8;
const RIDE_STAMP_TICKET_BONUS = 6;

interface ActiveRideQueue {
  building: AnimatedBuildingInstance;
  positionInLine: number;
  totalInLine: number;
  stepTimer: number;
  stepInterval: number;
}

function createInitialTutorialSteps(): BuildTutorialStep[] {
  return [
    {
      id: 'camera',
      title: 'Explore the 6-Axis Camera',
      instruction: 'Pan (WASD), Zoom (Wheel), Orbit (Right-Drag), or adjust any 6-Axis slider.',
      completed: false,
    },
    {
      id: 'path',
      title: 'Lay a Park Path',
      instruction: 'Pick a path tile from the Paths tab and click or drag across the grid.',
      completed: false,
    },
    {
      id: 'build',
      title: 'Build a Ride, Cafe, or Carnival Booth',
      instruction: 'Choose any Ride, Food Stall, or Carnival Booth from the Build Dock and place it!',
      completed: false,
    },
    {
      id: 'staff',
      title: 'Hire Park Staff',
      instruction: 'Open the Staff tab in the Build Dock and hire a Mechanic, Janitor, or Mascot.',
      completed: false,
    },
    {
      id: 'play',
      title: 'Switch to Walk & Play Mode [Tab]',
      instruction: 'Press [Tab] or click WALK & PLAY to explore your park on foot!',
      completed: false,
    },
  ];
}

function createDefaultFeedbackEntries(): ParkFeedbackEntry[] {
  const now = Date.now();
  return [
    {
      id: 'seed_fb_1',
      author: 'Maya R.',
      rating: 5,
      category: 'Rides',
      comment:
        'Gold Rush Timber and Sky Talon Jet in the Thrill Zone are incredible at Golden Hour! First-person ride POV is a blast.',
      timestamp: now - 1000 * 60 * 42,
    },
    {
      id: 'seed_fb_2',
      author: 'Devon K.',
      rating: 5,
      category: 'Food',
      comment:
        'Grabbed warm churros and a coastal smoothie along the Midway Boardwalk — super clean paths and fun carnival games!',
      timestamp: now - 1000 * 60 * 17,
    },
  ];
}

function createBuildGridOverlay(): THREE.LineSegments {
  const half = PARK_HALF_SIZE;
  const positions: number[] = [];
  const y = 0.06;
  for (let i = 0; i <= GRID_SIZE; i++) {
    const coord = -half + i * CELL_SIZE;
    positions.push(coord, y, -half, coord, y, half);
    positions.push(-half, y, coord, half, y, coord);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.renderOrder = 2;
  return lines;
}

function createDemolishHighlightMesh(): THREE.Mesh {
  const geo = new THREE.BoxGeometry(CELL_SIZE, 0.35, CELL_SIZE);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff4d4d,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.renderOrder = 5;
  return mesh;
}

function tintPreviewGroup(group: THREE.Group, valid: boolean): void {
  const color = valid ? 0x22d3c5 : 0xff4d4d;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial) {
        mat.color.setHex(color);
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.emissive.setHex(color);
          mat.emissiveIntensity = valid ? 0.45 : 0.7;
        }
      }
    } else if (obj instanceof THREE.LineSegments) {
      const mat = obj.material;
      if (mat instanceof THREE.LineBasicMaterial) {
        mat.color.setHex(color);
      }
    }
  });
}

class ThemeParkWorldApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly uiRoot: HTMLElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly textures: TextureFactory;
  private readonly environment: EnvironmentManager;
  private readonly parkGrid: ParkGrid;
  private readonly npcManager: NPCManager;
  private readonly buildCamera: BuildCameraController;
  private readonly playController: PlayController;
  private readonly sound: SoundEngine;
  private readonly carnivalGames: CarnivalGameController;
  private readonly ui: UIManager;
  private readonly touchControls: TouchControls;

  private readonly buildGridLines: THREE.LineSegments;
  private readonly demolishCursor: THREE.Mesh;

  // Mode, role & tool state
  private userRole: UserRole = 'admin';
  private mode: GameMode = 'build';
  private selectedTool: BuildingTypeId | 'demolish' | null = null;
  private buildRotation: 0 | 1 | 2 | 3 = 0;
  private previewGroup: THREE.Group | null = null;
  private previewTypeId: BuildingTypeId | null = null;
  private hoverGrid: { gx: number; gz: number } | null = null;
  private isPathPainting = false;
  private lastPaintedCellKey = '';
  private buildUidCounter = 1000;

  // Economy, Backpack & Player state
  private parkCash = 18500;
  private playerCash = 180;
  private tickets = 35;
  private backpack: BackpackItem[] = [];
  private bagUidCounter = 1;
  private ownedPrizes: WearablePrizeId[] = [];
  private equippedPrizes: WearablePrizeId[] = [];
  private heldItem: PlayerState['heldItem'] = 'none';
  private recentRevenueWindow: Array<{ time: number; amount: number }> = [];
  private upkeepTimer = 0;

  // Ride queue & Ride stamp tracking
  private activeQueue: ActiveRideQueue | null = null;
  private activeRideBuilding: AnimatedBuildingInstance | null = null;
  private activeRideElapsed = 0;

  // Park Feedback persistence
  private feedbackEntries: ParkFeedbackEntry[] = [];
  private feedbackRewardsClaimed = 0;

  // Interactive 5-Step Build Tutorial
  private tutorialSteps: BuildTutorialStep[] = createInitialTutorialSteps();
  private tutorialVisible = true;
  private initialBuildCamState: SixAxisState;

  // Frame loop state
  private elapsed = 0;
  private lastTime = performance.now();
  private uiTickAcc = 0;
  private minimapTickAcc = 0;
  private currentInteractable: NearbyInteractable | null = null;
  private pointerDownPos = { x: 0, y: 0 };

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    const uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) {
      throw new Error('Missing #game-canvas or #ui-root mount elements');
    }
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    // 1. Core Three.js renderer, scene, camera
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      600
    );

    // 2. Subsystems
    this.textures = new TextureFactory();
    this.environment = new EnvironmentManager(
      this.renderer,
      this.scene,
      this.camera,
      this.textures
    );
    this.parkGrid = new ParkGrid(this.scene, this.textures);
    this.sound = new SoundEngine();
    this.carnivalGames = new CarnivalGameController(this.uiRoot);

    // Load saved park or build vibrant 4-zone starter park
    const loaded = this.parkGrid.loadFromStorage();
    if (!loaded || this.parkGrid.getAllBuildings().length === 0) {
      this.parkGrid.loadLayout(createStarterParkLayout());
    }

    // Load persisted guest feedback (seeded with 2 friendly reviews if empty)
    this.feedbackEntries = this.loadFeedbackEntries();

    // 3. Living NPC Crowd (Guests + Ride Queues + Mechanics + Janitors + Vendors + Mascots)
    this.npcManager = new NPCManager(this.scene, this.parkGrid);
    this.npcManager.initCrowd(72);
    this.npcManager.syncStaffWithBuildings();

    // 4. Cameras & Controllers
    this.buildCamera = new BuildCameraController(this.camera, this.canvas);
    this.buildCamera.setAllowSingleFingerPan(true);
    this.initialBuildCamState = this.buildCamera.getState();
    this.playController = new PlayController(this.scene, this.camera, this.canvas);

    // 5. Build Grid Visuals
    this.buildGridLines = createBuildGridOverlay();
    this.scene.add(this.buildGridLines);
    this.demolishCursor = createDemolishHighlightMesh();
    this.scene.add(this.demolishCursor);

    // 6. UI Manager
    this.ui = new UIManager(this.uiRoot, {
      onModeChange: (m) => this.setMode(m),
      onRoleChange: (role) => this.setUserRole(role),
      onTimeOfDayChange: (tod) => this.setTimeOfDay(tod),
      onAutoTimeToggle: () => this.toggleAutoTimeCycle(),
      onQualityChange: (q) => this.setQuality(q),
      onMuteToggle: () => this.toggleMute(),
      onOpenEconomyGuide: () => this.openEconomyGuideModal(),
      onSelectBuildTool: (tool) => this.selectBuildTool(tool),
      onRotateBuild: () => this.rotateBuildTool(),
      onHireStaff: (role) => this.hireStaff(role),
      onSavePark: () => this.savePark(),
      onResetPark: () => this.resetStarterPark(),
      onAxisChange: (axis, val) => {
        this.buildCamera.setAxis(axis, val);
        this.completeTutorialStep('camera');
      },
      onTopDownPreset: () => {
        this.sound.playClick();
        this.buildCamera.setTopDownPreset();
        this.completeTutorialStep('camera');
      },
      onResetCamera: () => {
        this.sound.playClick();
        this.buildCamera.resetView();
      },
      onToggleRideCamera: () => this.toggleRideCamera(),
      onExitRide: () => this.exitActiveRide(),
      onOpenParkGuide: () => this.openParkGuideModal(),
      onOpenBackpack: () => this.openBackpackModal(),
      onOpenFeedback: () => this.openFeedbackModal(),
      onOpenAdminFeedbackInbox: () => this.openAdminFeedbackInbox(),
      onEatHeldFood: () => this.eatFoodItem(),
      onFastPassQueue: () => this.fastPassActiveQueue(),
      onLeaveQueue: () => this.cancelRideQueue(true),
      onTutorialAction: (action) => this.handleTutorialAction(action),
      onToggleTutorial: () => this.toggleBuildTutorial(),
    });

    // 7. Mobile & Touchscreen Controls
    this.touchControls = new TouchControls(this.uiRoot, {
      onMoveInput: (x, z) => this.playController.setVirtualMoveInput(x, z),
      onLookDelta: (dx, dy) => this.playController.applyTouchLook(dx, dy),
      onJump: () => this.playController.triggerJump(),
      onSprintToggle: (active) => this.playController.setVirtualSprint(active),
      onInteract: () => {
        if (
          this.mode === 'play' &&
          !this.isModalActive() &&
          !this.playController.isRiding() &&
          !this.activeQueue &&
          this.currentInteractable
        ) {
          this.handleInteract(this.currentInteractable);
        }
      },
      onEat: () => this.eatFoodItem(),
      onOpenBackpack: () => this.openBackpackModal(),
      onOpenParkGuide: () => this.openParkGuideModal(),
      onToggleRideCamera: () => this.toggleRideCamera(),
      onExitRide: () => this.exitActiveRide(),
      onRotateBuild: () => this.rotateBuildTool(),
      onTopDownPreset: () => {
        this.sound.playClick();
        this.buildCamera.setTopDownPreset();
        this.completeTutorialStep('camera');
      },
      onResetCamera: () => {
        this.sound.playClick();
        this.buildCamera.resetView();
      },
    });

    // Adaptive FPS graphics quality callback
    this.environment.onQualityAutoChanged = (q) => {
      this.ui.setQuality(q);
      this.ui.showToast(`Graphics auto-tuned to ${q.toUpperCase()} for smooth FPS`, 'teal');
    };

    // Sync initial UI state
    this.ui.setUserRole(this.userRole);
    this.setMode('build', true);
    this.ui.setTimeOfDay(this.environment.getTimeOfDay());
    const initialClock = this.environment.getTimeClock();
    this.ui.updateTimeClock(initialClock);
    this.npcManager.setTargetGuestRatio(initialClock.targetGuestRatio);
    this.ui.setQuality(this.environment.getQuality());
    this.ui.setMuted(this.sound.isMuted());
    this.ui.setFeedbackCount(this.feedbackEntries.length);
    this.ui.updateEconomy(this.computeEconomyState());
    this.ui.updateSixAxis(this.buildCamera.getState());
    this.updateBuildTutorialUI();

    this.bindEvents();

    // Expose lightweight handle for debugging & verification
    (window as unknown as Record<string, unknown>).__themepark = {
      setMode: (m: GameMode) => this.setMode(m),
      setRole: (r: UserRole) => this.setUserRole(r),
      getRole: () => this.userRole,
      setTimeOfDay: (t: TimeOfDay) => this.setTimeOfDay(t),
      getTimeClock: () => this.environment.getTimeClock(),
      getMode: () => this.mode,
      getStats: () => this.computeEconomyState(),
      getPlayerPos: () => this.playController.getPosition(),
      getZone: () => {
        const p = this.playController.getPosition();
        return getZoneAtWorld(p.x, p.z);
      },
      getBackpack: () => this.backpack.slice(),
      getFeedback: () => this.feedbackEntries.slice(),
      getBuildings: () => this.parkGrid.getAllBuildings().length,
      openGame: (g: 'ring_toss' | 'balloon_dart' | 'shooting_gallery') =>
        this.launchCarnivalGame(g),
      openBackpack: () => this.openBackpackModal(),
      openFeedback: () => this.openFeedbackModal(),
      boardFirstRide: () => {
        const ride = this.parkGrid.getBuildingsByCategory('ride')[0];
        if (ride) {
          this.setMode('play');
          this.startRiding(ride);
        }
      },
    };

    // Welcome toast
    this.ui.showToast(
      'Welcome to Golden Valley Park! Build in Admin Mode or press [Tab] to Walk & Play.',
      'gold'
    );

    requestAnimationFrame(this.loop);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);

    this.canvas.addEventListener('pointermove', this.onCanvasPointerMove);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointerup', this.onWindowPointerUp);

    // Start ambient park synth on first user gesture
    const unlockAudio = () => {
      this.sound.unlock();
      this.sound.startAmbience();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.environment.resize(w, h);
  };

  private isModalActive(): boolean {
    return this.ui.isModalOpen() || this.carnivalGames.isOpen();
  }

  private hasFoodInBackpack(): boolean {
    return this.backpack.some((it) => it.kind === 'food');
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }

    // Tab switches seamlessly between Build Mode and Play Mode (respecting Admin role)
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!this.isModalActive()) {
        this.setMode(this.mode === 'build' ? 'play' : 'build');
      }
      return;
    }

    // Escape closes carnival game, cancels build tool, leaves ride queue, or exits ride
    if (e.code === 'Escape') {
      if (this.carnivalGames.isOpen()) {
        this.carnivalGames.close();
        this.playController.setPaused(false);
        return;
      }
      if (this.ui.isModalOpen()) {
        // UIManager closes its active modal via its own keydown handler
        return;
      }
      if (this.mode === 'build' && this.selectedTool !== null) {
        this.selectBuildTool(null);
        return;
      }
      if (this.mode === 'play' && this.activeQueue) {
        this.cancelRideQueue(true);
        return;
      }
      if (this.mode === 'play' && this.playController.isRiding()) {
        this.exitActiveRide();
        return;
      }
    }

    if (this.isModalActive()) return;

    // Build mode shortcuts
    if (this.mode === 'build') {
      if (e.code === 'KeyR') {
        this.rotateBuildTool();
      }
      return;
    }

    // Play mode shortcuts
    if (this.mode === 'play') {
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (this.playController.isRiding()) {
          this.exitActiveRide();
        } else if (!this.activeQueue && this.currentInteractable) {
          this.handleInteract(this.currentInteractable);
        }
      } else if (e.code === 'KeyV' && this.playController.isRiding()) {
        e.preventDefault();
        this.toggleRideCamera();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        this.eatFoodItem();
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        this.openBackpackModal();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        this.openParkGuideModal();
      }
    }
  };

  private onCanvasPointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'build' || this.isModalActive()) return;

    const hit = this.buildCamera.getGroundHit(
      e.clientX,
      e.clientY,
      this.environment.getGroundPlane()
    );
    if (!hit) {
      this.hoverGrid = null;
      if (this.previewGroup) this.previewGroup.visible = false;
      this.demolishCursor.visible = false;
      return;
    }

    const cell = worldToGrid(hit.x, hit.z);
    this.hoverGrid = cell;
    this.updateBuildPreviewTransform();

    // Drag-paint paths effortlessly while holding Left Mouse button
    if (
      this.isPathPainting &&
      this.selectedTool &&
      this.selectedTool !== 'demolish' &&
      CATALOG[this.selectedTool].category === 'path'
    ) {
      const key = `${cell.gx},${cell.gz}`;
      if (key !== this.lastPaintedCellKey) {
        this.lastPaintedCellKey = key;
        this.tryPlaceSelectedAt(cell.gx, cell.gz, true);
      }
    }
  };

  private onCanvasPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'build' || this.isModalActive()) return;
    if (e.button !== 0) return; // Left click only for placement/demolish

    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    const hit = this.buildCamera.getGroundHit(
      e.clientX,
      e.clientY,
      this.environment.getGroundPlane()
    );
    if (!hit) return;

    const cell = worldToGrid(hit.x, hit.z);
    this.hoverGrid = cell;

    if (this.selectedTool === 'demolish') {
      this.tryDemolishAt(cell.gx, cell.gz);
      return;
    }

    if (this.selectedTool) {
      const cat = CATALOG[this.selectedTool].category;
      if (cat === 'path') {
        this.isPathPainting = true;
        this.lastPaintedCellKey = `${cell.gx},${cell.gz}`;
        this.tryPlaceSelectedAt(cell.gx, cell.gz, true);
      } else {
        this.tryPlaceSelectedAt(cell.gx, cell.gz, false);
      }
    }
  };

  private onWindowPointerUp = (): void => {
    this.isPathPainting = false;
    this.lastPaintedCellKey = '';
  };

  // === ROLES, MODES & ENVIRONMENT ===

  private setUserRole(role: UserRole): void {
    if (this.userRole === role) return;
    this.sound.playClick();
    this.userRole = role;
    this.ui.setUserRole(role);

    if (role === 'guest') {
      if (this.selectedTool !== null) {
        this.selectBuildTool(null);
      }
      if (this.mode === 'build') {
        this.setMode('play', true);
      }
      this.ui.showToast(
        'Player Mode — Explore Golden Valley Park, ride coasters, eat snacks & win prizes!',
        'coral'
      );
    } else {
      this.ui.showToast(
        'Admin Mode — Build Park, Feedback Inbox & Build Tutorial unlocked!',
        'teal'
      );
    }
    this.updateBuildTutorialUI();
  }

  private setMode(nextMode: GameMode, silent = false): void {
    if (nextMode === 'build' && this.userRole !== 'admin') {
      this.sound.playClick();
      this.ui.showToast(
        'Build Mode is Admin-only — switch to Admin in the header to build!',
        'gold'
      );
      return;
    }

    if (this.mode === nextMode && !silent) return;

    // Exit active ride or queue cleanly if switching back to build mode
    if (nextMode === 'build') {
      if (this.activeQueue) {
        this.cancelRideQueue(false);
      }
      if (this.playController.isRiding()) {
        this.exitActiveRide(true);
      }
    }
    if (this.carnivalGames.isOpen()) {
      this.carnivalGames.close();
    }

    this.mode = nextMode;
    const isBuild = nextMode === 'build';

    this.buildCamera.setActive(isBuild);
    this.playController.setActive(!isBuild);
    this.playController.setPaused(false);
    this.touchControls.setMode(nextMode);

    this.buildGridLines.visible = isBuild;
    this.demolishCursor.visible = false;
    if (this.previewGroup) {
      this.previewGroup.visible =
        isBuild && this.selectedTool !== null && this.selectedTool !== 'demolish';
    }

    if (!isBuild) {
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
      if (!silent) {
        this.completeTutorialStep('play');
      }
    } else {
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    }

    this.ui.setMode(nextMode);
    this.updateBuildTutorialUI();

    if (!silent) {
      this.sound.playModeSwitch();
      this.ui.showToast(
        isBuild
          ? 'Build Mode — 6-Axis Top-Down Camera Active'
          : 'Play Mode — Explore all 4 Zones, Ride Coasters, Eat Snacks & Play Games!',
        isBuild ? 'teal' : 'coral'
      );
    }
  }

  private setTimeOfDay(tod: TimeOfDay): void {
    this.sound.playClick();
    this.environment.setTimeOfDay(tod);
    this.ui.setTimeOfDay(tod);
    const clock = this.environment.getTimeClock();
    this.ui.updateTimeClock(clock);
    this.npcManager.setTargetGuestRatio(clock.targetGuestRatio);
  }

  private toggleAutoTimeCycle(): void {
    this.sound.playClick();
    const next = !this.environment.isAutoTimeCycle();
    this.environment.setAutoTimeCycle(next);
    this.ui.updateTimeClock(this.environment.getTimeClock());
    this.ui.showToast(
      next ? 'Auto 24h Park Clock: ON' : 'Auto 24h Park Clock: PAUSED',
      'teal'
    );
  }

  private setQuality(q: GraphicsQuality): void {
    this.sound.playClick();
    this.environment.setQuality(q);
    this.ui.setQuality(q);
    this.ui.showToast(`Graphics Quality: ${q.toUpperCase()}`, 'teal');
  }

  private toggleMute(): void {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.ui.setMuted(next);
  }

  // === BUILD MODE TOOLS & TUTORIAL ===

  private selectBuildTool(tool: BuildingTypeId | 'demolish' | null): void {
    this.sound.playClick();
    this.selectedTool = tool;
    this.ui.setSelectedTool(tool);
    this.buildCamera.setAllowSingleFingerPan(tool === null);

    if (this.previewGroup) {
      this.scene.remove(this.previewGroup);
      this.previewGroup = null;
      this.previewTypeId = null;
    }
    this.demolishCursor.visible = false;

    if (tool && tool !== 'demolish') {
      this.previewGroup = createPlacementPreview(tool);
      this.previewTypeId = tool;
      this.previewGroup.visible = this.mode === 'build' && this.hoverGrid !== null;
      this.scene.add(this.previewGroup);
      this.updateBuildPreviewTransform();
    }
  }

  private rotateBuildTool(): void {
    this.sound.playClick();
    this.buildRotation = ((this.buildRotation + 1) % 4) as 0 | 1 | 2 | 3;
    this.updateBuildPreviewTransform();
  }

  private updateBuildPreviewTransform(): void {
    if (this.mode !== 'build' || !this.hoverGrid) {
      if (this.previewGroup) this.previewGroup.visible = false;
      this.demolishCursor.visible = false;
      return;
    }

    const { gx, gz } = this.hoverGrid;

    if (this.selectedTool === 'demolish') {
      if (this.previewGroup) this.previewGroup.visible = false;
      const existing = this.parkGrid.getBuildingAt(gx, gz);
      if (existing) {
        this.demolishCursor.visible = true;
        this.demolishCursor.scale.set(existing.widthCells, 1, existing.depthCells);
        this.demolishCursor.position.set(existing.worldCenter.x, 0.25, existing.worldCenter.z);
      } else {
        const c = gridToWorldCenter(gx, gz, 1, 1);
        this.demolishCursor.visible = this.parkGrid.isInBounds(gx, gz);
        this.demolishCursor.scale.set(1, 1, 1);
        this.demolishCursor.position.set(c.x, 0.2, c.z);
      }
      return;
    }

    this.demolishCursor.visible = false;

    if (!this.selectedTool || !this.previewGroup || this.previewTypeId !== this.selectedTool) {
      return;
    }

    const item = CATALOG[this.selectedTool];
    const { w, d } = getRotatedFootprint(item.width, item.depth, this.buildRotation);
    const originGx = gx - Math.floor(w / 2);
    const originGz = gz - Math.floor(d / 2);

    const center = gridToWorldCenter(originGx, originGz, w, d);
    this.previewGroup.visible = true;
    this.previewGroup.position.set(center.x, 0.08, center.z);
    this.previewGroup.rotation.y = getRotationYaw(this.buildRotation);

    const valid =
      this.parkGrid.canPlace(this.selectedTool, originGx, originGz, this.buildRotation) &&
      this.parkCash >= item.cost;
    tintPreviewGroup(this.previewGroup, valid);
  }

  private tryPlaceSelectedAt(gx: number, gz: number, quietIfBlocked: boolean): void {
    if (!this.selectedTool || this.selectedTool === 'demolish') return;

    const item = CATALOG[this.selectedTool];
    const { w, d } = getRotatedFootprint(item.width, item.depth, this.buildRotation);
    const originGx = gx - Math.floor(w / 2);
    const originGz = gz - Math.floor(d / 2);

    if (this.parkCash < item.cost) {
      if (!quietIfBlocked) {
        this.ui.showToast(`Not enough Park Cash (need $${item.cost.toLocaleString()})`, 'coral');
      }
      return;
    }

    if (!this.parkGrid.canPlace(this.selectedTool, originGx, originGz, this.buildRotation)) {
      if (!quietIfBlocked) {
        this.ui.showToast('Cannot place here — space is occupied or out of bounds.', 'coral');
      }
      return;
    }

    const data: PlacedBuildingData = {
      uid: `bld_${++this.buildUidCounter}_${Date.now().toString(36)}`,
      typeId: this.selectedTool,
      gx: originGx,
      gz: originGz,
      rotation: this.buildRotation,
    };

    const placed = this.parkGrid.placeBuilding(data);
    if (placed) {
      this.parkCash -= item.cost;
      this.sound.playPlace();
      this.npcManager.syncStaffWithBuildings();
      this.parkGrid.saveToStorage();
      if (item.category === 'path') {
        this.completeTutorialStep('path');
      } else {
        this.completeTutorialStep('build');
      }
      if (!quietIfBlocked) {
        this.ui.showToast(`Built ${item.name} (-$${item.cost.toLocaleString()})`, 'teal');
      }
      this.updateBuildPreviewTransform();
    }
  }

  private tryDemolishAt(gx: number, gz: number): void {
    const removed = this.parkGrid.removeBuildingAt(gx, gz);
    if (!removed) return;

    const item = CATALOG[removed.typeId];
    const refund = Math.round(item.cost * 0.65);
    this.parkCash += refund;
    this.sound.playDemolish();
    this.npcManager.syncStaffWithBuildings();
    this.parkGrid.saveToStorage();
    this.ui.showToast(`Demolished ${item.name} (+$${refund.toLocaleString()} refund)`, 'gold');
    this.updateBuildPreviewTransform();
  }

  private hireStaff(role: 'mechanic' | 'janitor' | 'mascot'): void {
    const cost = STAFF_HIRE_COST[role];
    if (this.parkCash < cost) {
      this.ui.showToast(`Need $${cost} Park Cash to hire a ${role}.`, 'coral');
      return;
    }
    const ok = this.npcManager.hireStaff(role);
    if (ok) {
      this.parkCash -= cost;
      this.sound.playCash();
      this.completeTutorialStep('staff');
      this.ui.showToast(`Hired new Park ${role[0].toUpperCase() + role.slice(1)}!`, 'teal');
      this.ui.updateEconomy(this.computeEconomyState());
    } else {
      this.ui.showToast(`Maximum ${role} staff count reached.`, 'gold');
    }
  }

  private savePark(): void {
    this.parkGrid.saveToStorage();
    this.sound.playClick();
    this.ui.showToast('Park layout saved to browser storage!', 'teal');
  }

  private resetStarterPark(): void {
    this.sound.playModeSwitch();
    if (this.activeQueue) {
      this.cancelRideQueue(false);
    }
    if (this.playController.isRiding()) {
      this.exitActiveRide(true);
    }
    this.parkGrid.clearAll();
    this.parkGrid.loadLayout(createStarterParkLayout());
    this.parkGrid.saveToStorage();
    this.npcManager.syncStaffWithBuildings();
    this.parkCash = Math.max(this.parkCash, 18500);
    this.ui.showToast('Restored Golden Valley Starter Park!', 'gold');
  }

  private updateBuildTutorialUI(): void {
    this.ui.updateBuildTutorial(
      this.tutorialSteps,
      this.tutorialVisible && this.userRole === 'admin'
    );
  }

  private completeTutorialStep(id: string): void {
    const step = this.tutorialSteps.find((s) => s.id === id);
    if (!step || step.completed) return;
    step.completed = true;
    this.updateBuildTutorialUI();
  }

  private handleTutorialAction(action: 'skip' | 'next' | 'restart'): void {
    this.sound.playClick();
    if (action === 'skip') {
      this.tutorialVisible = false;
      this.updateBuildTutorialUI();
      return;
    }
    if (action === 'next') {
      const nextStep = this.tutorialSteps.find((s) => !s.completed);
      if (nextStep) {
        nextStep.completed = true;
      }
      this.updateBuildTutorialUI();
      return;
    }
    if (action === 'restart') {
      this.tutorialSteps = createInitialTutorialSteps();
      this.initialBuildCamState = this.buildCamera.getState();
      this.tutorialVisible = true;
      this.updateBuildTutorialUI();
    }
  }

  private toggleBuildTutorial(): void {
    this.sound.playClick();
    this.tutorialVisible = !this.tutorialVisible;
    this.updateBuildTutorialUI();
  }

  private checkCameraTutorialProgress(): void {
    const camStep = this.tutorialSteps[0];
    if (!camStep || camStep.completed) return;
    const cur = this.buildCamera.getState();
    const init = this.initialBuildCamState;
    const moved =
      Math.abs(cur.x - init.x) > 2.2 ||
      Math.abs(cur.y - init.y) > 2.2 ||
      Math.abs(cur.z - init.z) > 2.2 ||
      Math.abs(cur.yawDeg - init.yawDeg) > 5 ||
      Math.abs(cur.pitchDeg - init.pitchDeg) > 3 ||
      Math.abs(cur.rollDeg - init.rollDeg) > 2;
    if (moved) {
      this.completeTutorialStep('camera');
    }
  }

  // === RIDE QUEUES & ACTIVE RIDING ===

  private enterRideOrQueue(building: AnimatedBuildingInstance): void {
    const queueLen = this.npcManager.getRideQueueLength(building.uid);
    if (queueLen > 0) {
      const hasExpress =
        this.ownedPrizes.includes('express_charm') ||
        this.equippedPrizes.includes('express_charm');
      const stepInterval = hasExpress ? 0.8 : 1.6;
      this.activeQueue = {
        building,
        positionInLine: queueLen,
        totalInLine: queueLen,
        stepTimer: 0,
        stepInterval,
      };
      const standPos = this.npcManager.getRideQueueStandPosition(building.uid, queueLen);
      this.playController.setQueueStand(standPos, building.worldCenter);
      this.playController.setOnLeaveQueue(() => this.cancelRideQueue(true));
      this.sound.playClick();
      const rideName = CATALOG[building.typeId].name;
      this.ui.showToast(
        `Joined ${rideName} line (#${queueLen})${hasExpress ? ' — Express Charm 2× faster!' : ' · Fast Pass ($15) available'}`,
        'teal'
      );
      return;
    }

    this.startRiding(building);
  }

  private startRiding(building: AnimatedBuildingInstance): void {
    this.activeQueue = null;
    this.playController.setQueueStand(null);
    this.playController.setOnLeaveQueue(null);

    this.sound.playRideStart();
    this.playController.boardRide(building);
    this.activeRideBuilding = building;
    this.activeRideElapsed = 0;

    const item = CATALOG[building.typeId];
    this.ui.showToast(
      `Boarding ${item.name}! Press [V] for POV/Orbit camera, [E] to exit.`,
      'coral'
    );
  }

  private cancelRideQueue(showToast = true): void {
    if (!this.activeQueue) return;
    const rideName = CATALOG[this.activeQueue.building.typeId].name;
    this.activeQueue = null;
    this.playController.setQueueStand(null);
    this.playController.setOnLeaveQueue(null);
    if (showToast) {
      this.sound.playClick();
      this.ui.showToast(`Left the ${rideName} queue.`, 'teal');
    }
  }

  private fastPassActiveQueue(): void {
    if (!this.activeQueue) return;
    if (this.playerCash < FAST_PASS_COST) {
      this.ui.showToast(
        `Need $${FAST_PASS_COST} for Fast Pass — wait a few seconds or earn cash!`,
        'coral'
      );
      return;
    }
    this.playerCash -= FAST_PASS_COST;
    this.parkCash += FAST_PASS_COST;
    this.sound.playCash();
    const building = this.activeQueue.building;
    this.cancelRideQueue(false);
    this.ui.showToast('⚡ Fast Pass used (-$15)! Skipping straight to boarding!', 'gold');
    this.startRiding(building);
  }

  private toggleRideCamera(): void {
    if (!this.playController.isRiding()) return;
    this.sound.playClick();
    this.playController.toggleRideCamera();
    const camLabel =
      this.playController.getRideCameraMode() === 'pov'
        ? 'First-Person Ride POV'
        : 'Cinematic Ride Orbit';
    this.ui.showToast(`Camera: ${camLabel}`, 'teal');
  }

  private exitActiveRide(silent = false): void {
    if (!this.playController.isRiding()) return;
    const rideBld = this.activeRideBuilding;
    const rideDuration = this.activeRideElapsed;
    this.activeRideBuilding = null;
    this.activeRideElapsed = 0;

    this.playController.exitRide();

    if (silent) return;

    if (rideBld && rideDuration >= RIDE_STAMP_MIN_SECONDS) {
      this.playerCash += RIDE_STAMP_CASH_BONUS;
      this.tickets += RIDE_STAMP_TICKET_BONUS;
      this.npcManager.boostHype(2);
      this.sound.playTicketWin();
      const rideName = CATALOG[rideBld.typeId].name;
      this.ui.showToast(
        `${rideName} Ride Stamp Bonus! +$${RIDE_STAMP_CASH_BONUS} & +${RIDE_STAMP_TICKET_BONUS} 🎟`,
        'gold'
      );
    } else {
      this.sound.playClick();
      this.ui.showToast(
        `Disembarked ride — ride ${RIDE_STAMP_MIN_SECONDS}s+ for the +$${RIDE_STAMP_CASH_BONUS} & +${RIDE_STAMP_TICKET_BONUS} 🎟 Ride Stamp Bonus!`,
        'teal'
      );
    }
  }

  private updateRideQueue(dt: number): void {
    if (!this.activeQueue || this.mode !== 'play' || this.isModalActive()) return;

    // Verify ride still exists
    if (!this.parkGrid.getBuildingByUid(this.activeQueue.building.uid)) {
      this.cancelRideQueue(false);
      return;
    }

    this.activeQueue.stepTimer += dt;
    while (this.activeQueue && this.activeQueue.stepTimer >= this.activeQueue.stepInterval) {
      this.activeQueue.stepTimer -= this.activeQueue.stepInterval;
      this.npcManager.advanceRideQueue(this.activeQueue.building.uid);
      this.activeQueue.positionInLine -= 1;

      if (this.activeQueue.positionInLine <= 0) {
        const bld = this.activeQueue.building;
        this.startRiding(bld);
        break;
      }

      const nextStandPos = this.npcManager.getRideQueueStandPosition(
        this.activeQueue.building.uid,
        this.activeQueue.positionInLine
      );
      this.playController.setQueueStand(nextStandPos, this.activeQueue.building.worldCenter);
    }
  }

  // === BACKPACK, ACTIVE EATING & PRIZE TRADE-BACK ===

  private eatFoodItem(uid?: string): void {
    if (this.mode !== 'play') return;

    let idx = -1;
    if (uid) {
      idx = this.backpack.findIndex((it) => it.kind === 'food' && it.uid === uid);
    } else {
      if (this.heldItem !== 'none') {
        idx = this.backpack.findIndex(
          (it) => it.kind === 'food' && it.heldItem === this.heldItem
        );
      }
      if (idx === -1) {
        idx = this.backpack.findIndex((it) => it.kind === 'food');
      }
    }

    if (idx === -1) {
      this.ui.showToast('No food or drinks in Backpack — visit a Cafe stall!', 'coral');
      return;
    }

    const item = this.backpack[idx];
    if (item.kind !== 'food') return;

    this.backpack.splice(idx, 1);
    this.playController.restoreEnergy(item.energyRestore);
    this.playController.triggerEatAnimation();
    this.sound.playEat();

    // Switch hand to next remaining food/drink item in Backpack (or empty hand)
    const nextFood = this.backpack.find(
      (entry): entry is Extract<BackpackItem, { kind: 'food' }> => entry.kind === 'food'
    );
    this.heldItem = nextFood ? nextFood.heldItem : 'none';
    this.playController.setHeldItem(this.heldItem);

    this.ui.showToast(`Ate ${item.name}! +${item.energyRestore} Energy`, 'gold');
  }

  private togglePrizeEquip(prizeId: WearablePrizeId, displayName?: string): void {
    const label =
      displayName ?? PRIZE_CATALOG.find((p) => p.id === prizeId)?.name ?? prizeId;
    if (this.equippedPrizes.includes(prizeId)) {
      this.equippedPrizes = this.equippedPrizes.filter((id) => id !== prizeId);
      this.ui.showToast(`Unequipped ${label}`, 'teal');
    } else {
      this.equippedPrizes = [...this.equippedPrizes, prizeId];
      this.ui.showToast(`Equipped ${label}!`, 'teal');
    }
    this.playController.setEquippedPrizes(this.equippedPrizes);
    this.sound.playClick();
  }

  private tradeBackPrize(prize: PrizeItem): void {
    if (!this.ownedPrizes.includes(prize.id)) return;

    const bagIdx = this.backpack.findIndex(
      (it) => it.kind === 'prize' && it.prizeId === prize.id
    );
    if (bagIdx !== -1) {
      this.backpack.splice(bagIdx, 1);
    }

    this.ownedPrizes = this.ownedPrizes.filter((id) => id !== prize.id);
    this.equippedPrizes = this.equippedPrizes.filter((id) => id !== prize.id);
    this.playController.setEquippedPrizes(this.equippedPrizes);

    const refund = Math.max(1, Math.round(prize.ticketCost * PRIZE_TRADEBACK_RATIO));
    this.tickets += refund;
    this.sound.playCash();
    this.ui.showToast(
      `Traded back ${prize.name} (+${refund} 🎟, 20% refund & 1 Bag slot freed!)`,
      'gold'
    );
  }

  // === PARK FEEDBACK PERSISTENCE ===

  private loadFeedbackEntries(): ParkFeedbackEntry[] {
    try {
      const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as ParkFeedbackEntry[];
        }
      }
    } catch {
      // Fall back to seeded feedback when storage is unavailable
    }
    const seeded = createDefaultFeedbackEntries();
    this.saveFeedbackEntries(seeded);
    return seeded;
  }

  private saveFeedbackEntries(entries: ParkFeedbackEntry[]): void {
    try {
      window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  private submitParkFeedback(
    rating: number,
    category: ParkFeedbackEntry['category'],
    comment: string
  ): void {
    const entry: ParkFeedbackEntry = {
      id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      author: this.userRole === 'admin' ? 'Park Admin' : 'Park Guest',
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      category,
      comment,
      timestamp: Date.now(),
    };

    this.feedbackEntries = [entry, ...this.feedbackEntries];
    this.saveFeedbackEntries(this.feedbackEntries);
    this.ui.setFeedbackCount(this.feedbackEntries.length);

    if (this.feedbackRewardsClaimed < MAX_FEEDBACK_REWARDS_PER_SESSION) {
      this.feedbackRewardsClaimed += 1;
      this.playerCash += 15;
      this.tickets += 5;
      this.npcManager.boostHype(2);
      this.sound.playTicketWin();
      this.ui.showToast('Thank you for your Park Feedback! +$15 & +5 🎟 bonus!', 'gold');
    } else {
      this.sound.playClick();
      this.ui.showToast('Feedback sent to the Admin Inbox — thank you!', 'teal');
    }
  }

  // === PLAY MODE INTERACTIONS & MODALS ===

  private handleInteract(interactable: NearbyInteractable): void {
    if (interactable.kind === 'ride' && interactable.building) {
      this.enterRideOrQueue(interactable.building);
      return;
    }

    if (interactable.kind === 'food' && interactable.building) {
      const item = CATALOG[interactable.building.typeId];
      if (!item.foodMenu) return;
      this.sound.playClick();
      this.playController.setPaused(true);
      this.ui.openFoodMenu(
        item.name,
        item.foodMenu,
        this.playerCash,
        (foodItem) => {
          if (this.backpack.length >= MAX_BACKPACK_SLOTS) {
            this.ui.showToast(
              `Backpack is full (${MAX_BACKPACK_SLOTS}/${MAX_BACKPACK_SLOTS})! Eat food [F] or trade back a prize first.`,
              'coral'
            );
            return;
          }
          if (this.playerCash < foodItem.price) {
            this.ui.showToast(`Need $${foodItem.price} for ${foodItem.name}.`, 'coral');
            return;
          }
          this.playerCash -= foodItem.price;
          this.parkCash += foodItem.price;

          const bagEntry: BackpackItem = {
            uid: `bag_food_${++this.bagUidCounter}`,
            kind: 'food',
            foodId: foodItem.id,
            name: foodItem.name,
            heldItem: foodItem.heldItem,
            energyRestore: foodItem.energyRestore,
            accentColor: foodItem.accentColor,
          };
          this.backpack.push(bagEntry);

          this.heldItem = foodItem.heldItem;
          this.playController.setHeldItem(foodItem.heldItem);
          this.sound.playCash();
          this.ui.showToast(
            `Added ${foodItem.name} to Backpack! Press [F] or open Bag [B] to eat!`,
            'gold'
          );
        },
        () => {
          this.playController.setPaused(false);
        },
        this.backpack.length,
        MAX_BACKPACK_SLOTS
      );
      return;
    }

    if (interactable.kind === 'carnival' && interactable.building) {
      const item = CATALOG[interactable.building.typeId];
      if (!item.carnivalGame) return;
      this.launchCarnivalGame(item.carnivalGame);
      return;
    }

    if (interactable.kind === 'prize') {
      this.sound.playClick();
      this.playController.setPaused(true);
      this.ui.openPrizeShop(
        this.tickets,
        this.ownedPrizes,
        this.equippedPrizes,
        (prize) => {
          const alreadyOwned = this.ownedPrizes.includes(prize.id);
          if (!alreadyOwned) {
            if (this.backpack.length >= MAX_BACKPACK_SLOTS) {
              this.ui.showToast(
                `Backpack is full (${MAX_BACKPACK_SLOTS}/${MAX_BACKPACK_SLOTS})! Eat snacks or trade back a prize first.`,
                'coral'
              );
              return;
            }
            if (this.tickets < prize.ticketCost) {
              this.ui.showToast(
                `Need ${prize.ticketCost} tickets for ${prize.name}! Play carnival games to win more.`,
                'coral'
              );
              return;
            }
            this.tickets -= prize.ticketCost;
            this.backpack.push({
              uid: `bag_prize_${++this.bagUidCounter}`,
              kind: 'prize',
              prizeId: prize.id,
              name: prize.name,
              ticketCost: prize.ticketCost,
              accentColor: prize.accentColor,
            });
            this.ownedPrizes = [...this.ownedPrizes, prize.id];
            this.equippedPrizes = [...this.equippedPrizes, prize.id];
            this.playController.setEquippedPrizes(this.equippedPrizes);
            this.sound.playTicketWin();
            if (prize.id === 'plush_bear' || prize.id === 'plush_dino') {
              this.npcManager.boostHype(10);
            }
            this.ui.showToast(
              `Redeemed & Equipped ${prize.name}! (${this.backpack.length}/${MAX_BACKPACK_SLOTS} Bag)`,
              'gold'
            );
          } else {
            this.togglePrizeEquip(prize.id, prize.name);
          }
        },
        () => {
          this.playController.setPaused(false);
        },
        this.backpack.length,
        MAX_BACKPACK_SLOTS,
        (prize) => this.tradeBackPrize(prize)
      );
      return;
    }

    if (interactable.kind === 'npc' && interactable.npcName && interactable.npcRole) {
      this.sound.playClick();
      this.ui.showNPCDialogue(
        interactable.npcName,
        interactable.npcRole,
        interactable.npcDialogue || 'Welcome to Golden Valley Park — ThemePark World!'
      );
      if (interactable.npcRole === 'mascot') {
        this.npcManager.boostHype(4);
      }
    }
  }

  private openEconomyGuideModal(): void {
    if (this.isModalActive()) return;
    this.sound.playClick();
    if (this.mode === 'play') {
      this.playController.setPaused(true);
    }
    this.ui.openEconomyGuide(this.userRole, () => {
      if (this.mode === 'play') {
        this.playController.setPaused(false);
      }
    });
  }

  private openBackpackModal(): void {
    if (this.mode !== 'play' || this.isModalActive()) return;
    this.sound.playClick();
    this.playController.setPaused(true);
    this.ui.openBackpack(
      this.backpack,
      MAX_BACKPACK_SLOTS,
      this.equippedPrizes,
      (uid) => this.eatFoodItem(uid),
      (prizeId) => this.togglePrizeEquip(prizeId),
      () => {
        this.playController.setPaused(false);
      }
    );
  }

  private openFeedbackModal(): void {
    if (this.isModalActive()) return;
    this.sound.playClick();
    if (this.mode === 'play') {
      this.playController.setPaused(true);
    }
    this.ui.openFeedbackModal(
      (rating, category, comment) => {
        this.submitParkFeedback(rating, category, comment);
      },
      () => {
        if (this.mode === 'play') {
          this.playController.setPaused(false);
        }
      }
    );
  }

  private openAdminFeedbackInbox(): void {
    if (this.isModalActive()) return;
    if (this.userRole !== 'admin') {
      this.ui.showToast('Feedback Inbox is Admin-only — switch to Admin to view reviews.', 'gold');
      return;
    }
    this.sound.playClick();
    this.ui.openAdminFeedbackInbox(this.feedbackEntries, () => {
      // No-op on close in build mode
    });
  }

  private openParkGuideModal(): void {
    if (this.mode !== 'play' || this.isModalActive()) return;
    this.sound.playClick();
    this.playController.setPaused(true);

    this.ui.openParkGuide(
      this.parkGrid.getAllBuildings(),
      (building, autoInteract) => {
        this.cancelRideQueue(false);
        this.playController.setPaused(false);
        this.playController.teleportTo(building.interactionPoint, building.worldCenter);
        const meta = CATALOG[building.typeId];
        if (!autoInteract) {
          this.ui.showToast(`Arrived at ${meta.name} — Press [E] to interact!`, 'teal');
          return;
        }
        const kind: NearbyInteractable['kind'] =
          meta.category === 'ride'
            ? 'ride'
            : meta.category === 'food'
              ? 'food'
              : meta.isPrizeBooth
                ? 'prize'
                : 'carnival';
        this.handleInteract({
          kind,
          id: building.uid,
          label: meta.name,
          sublabel: meta.description,
          position: building.interactionPoint,
          building,
        });
      },
      () => {
        this.playController.setPaused(false);
      }
    );
  }

  private launchCarnivalGame(gameType: 'ring_toss' | 'balloon_dart' | 'shooting_gallery'): void {
    this.sound.playClick();

    // $5 entry fee if player has >= $5; free practice if below $5 so nobody is ever stuck
    if (this.playerCash >= CARNIVAL_ENTRY_FEE) {
      this.playerCash -= CARNIVAL_ENTRY_FEE;
      this.parkCash += CARNIVAL_ENTRY_FEE;
    } else {
      this.ui.showToast('Free Practice Round — win tickets & cash!', 'teal');
    }

    this.playController.setPaused(true);
    this.carnivalGames.open(
      gameType,
      this.sound,
      (ticketsWon, score) => {
        const cashBonus = Math.max(4, Math.round(ticketsWon * 0.25));
        this.tickets += ticketsWon;
        this.playerCash += cashBonus;
        this.parkCash += 12;
        this.npcManager.boostHype(3);
        this.ui.showToast(
          `Carnival Score ${score}! Won +${ticketsWon} 🎟 & +$${cashBonus}!`,
          'gold'
        );
      },
      () => {
        this.playController.setPaused(false);
      }
    );
  }

  // === ECONOMY CALCULATION ===

  private recordRevenue(amount: number): void {
    this.parkCash += amount;
    // Small pocket allowance to player from park proceeds so player can always buy snacks
    this.playerCash = Math.min(9999, this.playerCash + Math.max(1, Math.round(amount * 0.12)));
    this.recentRevenueWindow.push({ time: this.elapsed, amount });
  }

  private computeEconomyState(): ParkEconomyState {
    const buildings = this.parkGrid.getAllBuildings();
    let totalExcitement = 0;
    let totalUpkeepPerMin = 0;
    const uniqueTypes = new Set<BuildingTypeId>();

    for (const b of buildings) {
      const meta = CATALOG[b.typeId];
      totalExcitement += meta.excitement;
      totalUpkeepPerMin += meta.upkeepPerMin;
      uniqueTypes.add(b.typeId);
    }

    // Prune revenue window to last 60 seconds
    const cutoff = this.elapsed - 60;
    while (this.recentRevenueWindow.length > 0 && this.recentRevenueWindow[0].time < cutoff) {
      this.recentRevenueWindow.shift();
    }
    const windowSpan = Math.max(12, Math.min(60, this.elapsed || 12));
    let recentSum = 0;
    for (const entry of this.recentRevenueWindow) {
      recentSum += entry.amount;
    }
    const projectedGrossPerMin = (recentSum / windowSpan) * 60;
    const attractionTicketSum = buildings.reduce(
      (acc, b) => acc + (CATALOG[b.typeId].ticketIncome ?? 0),
      0
    );
    const guestFactor = Math.max(0.5, this.npcManager.getGuestCount() / 55);
    const baselineGross = attractionTicketSum * 9.5 * guestFactor;
    const grossPerMin =
      this.elapsed < 35
        ? Math.max(baselineGross, projectedGrossPerMin)
        : Math.max(projectedGrossPerMin, baselineGross * 0.55);
    const incomePerMin = Math.round(grossPerMin - totalUpkeepPerMin);

    const happiness = this.npcManager.getHappiness();
    const cleanliness = this.npcManager.getCleanliness();
    const guestCount = this.npcManager.getGuestCount();
    const staffCounts = this.npcManager.getStaffCounts();

    const varietyScore = Math.min(1.8, uniqueTypes.size * 0.14);
    const thrillScore = Math.min(1.5, totalExcitement * 0.018);
    const moodScore = (happiness / 100) * 1.1 + (cleanliness / 100) * 0.6;
    const parkRating = Math.min(
      5.0,
      Math.max(1.0, Number((1.0 + varietyScore + thrillScore + moodScore * 0.85).toFixed(1)))
    );

    return {
      parkCash: Math.round(this.parkCash),
      playerCash: Math.round(this.playerCash),
      tickets: this.tickets,
      parkRating,
      guestCount,
      happiness,
      cleanliness,
      incomePerMin,
      staffCounts,
    };
  }

  private getCurrentPlayerState(): PlayerState {
    const pos = this.playController.getPosition();
    let queueStatus: RideQueueStatus | null = null;
    if (this.activeQueue) {
      const estWaitSeconds = Math.max(
        0.5,
        this.activeQueue.positionInLine * this.activeQueue.stepInterval - this.activeQueue.stepTimer
      );
      queueStatus = {
        buildingUid: this.activeQueue.building.uid,
        rideName: CATALOG[this.activeQueue.building.typeId].name,
        positionInLine: this.activeQueue.positionInLine,
        totalInLine: this.activeQueue.totalInLine,
        estWaitSeconds,
        fastPassCost: FAST_PASS_COST,
      };
    }

    return {
      stamina: this.playController.getStamina(),
      energy: this.playController.getEnergy(),
      heldItem: this.heldItem,
      ownedPrizes: this.ownedPrizes,
      equippedPrizes: this.equippedPrizes,
      ridingBuildingUid: this.playController.getRidingBuildingUid(),
      rideCameraMode: this.playController.getRideCameraMode(),
      rideThrill: this.playController.getRideThrill(),
      backpack: this.backpack,
      maxBackpackSlots: MAX_BACKPACK_SLOTS,
      currentZone: getZoneAtWorld(pos.x, pos.z),
      queueStatus,
      role: this.userRole,
    };
  }

  // === MAIN ANIMATION LOOP ===

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // 1. Environment, Dynamic 24h Clock & Adaptive Quality Guard
    this.environment.update(dt, this.elapsed);
    const nightFactor = this.environment.getNightFactor();
    const clock = this.environment.getTimeClock();

    // 2. Animated Rides, Fountain, Palms, Carnival Booths
    this.parkGrid.update(dt, this.elapsed, nightFactor);

    // 3. Living NPC Crowd (Time-of-day crowd scaling + Camera-distance LOD)
    this.npcManager.setTargetGuestRatio(clock.targetGuestRatio);
    this.npcManager.setCameraPosition(this.camera.position);
    this.npcManager.update(dt, this.elapsed, (amount) => {
      this.recordRevenue(amount);
    });

    // 4. Active Mode Camera & Controller
    if (this.mode === 'build') {
      this.buildCamera.update(dt);
      this.checkCameraTutorialProgress();
    } else {
      this.playController.update(dt, this.elapsed, this.parkGrid);
      if (this.playController.isRiding()) {
        this.activeRideElapsed += dt;
        this.currentInteractable = null;
      } else if (this.activeQueue) {
        this.updateRideQueue(dt);
        this.currentInteractable = null;
      } else {
        this.currentInteractable = this.playController.findNearestInteractable(
          this.parkGrid,
          this.npcManager
        );
      }
    }

    // 5. Periodic Upkeep (every 15 seconds)
    this.upkeepTimer += dt;
    if (this.upkeepTimer >= 15) {
      this.upkeepTimer -= 15;
      const buildings = this.parkGrid.getAllBuildings();
      let upkeepQuarter = 0;
      for (const b of buildings) {
        upkeepQuarter += CATALOG[b.typeId].upkeepPerMin * 0.25;
      }
      const staff = this.npcManager.getStaffCounts();
      upkeepQuarter += (staff.mechanics * 20 + staff.janitors * 15 + staff.mascots * 25) * 0.25;
      this.parkCash = Math.max(0, this.parkCash - Math.round(upkeepQuarter));
    }

    // 6. HUD & TouchControls Updates (throttled smoothly to avoid DOM churn)
    this.uiTickAcc += dt;
    if (this.uiTickAcc >= 0.1) {
      this.uiTickAcc = 0;
      const economy = this.computeEconomyState();
      this.ui.updateEconomy(economy);
      this.ui.updateTimeClock(clock);
      this.ui.setTimeOfDay(this.environment.getTimeOfDay());
      this.touchControls.setVisible(!this.isModalActive());

      if (this.mode === 'build') {
        this.ui.updateSixAxis(this.buildCamera.getState());
      } else {
        const ridingUid = this.playController.getRidingBuildingUid();
        const ridingBld = ridingUid ? this.parkGrid.getBuildingByUid(ridingUid) : null;
        const ridingName = ridingBld ? CATALOG[ridingBld.typeId].name : null;
        this.ui.updatePlayHUD(this.getCurrentPlayerState(), this.currentInteractable, ridingName);
        this.touchControls.updatePlayContext(
          this.activeQueue ? null : this.currentInteractable,
          this.playController.isRiding(),
          this.hasFoodInBackpack()
        );
      }
    }

    // 7. Live Play-Mode Minimap Radar (~30Hz crisp rotation)
    if (this.mode === 'play') {
      this.minimapTickAcc += dt;
      if (this.minimapTickAcc >= 0.033) {
        this.minimapTickAcc = 0;
        this.ui.updateMinimap(
          this.playController.getPosition(),
          this.playController.getCameraYaw(),
          this.parkGrid.getAllBuildings(),
          this.npcManager.getMinimapBlips()
        );
      }
    }

    // 8. Render with Adaptive Graphics Pipeline (Direct / Half-Res Bloom + ACES Filmic)
    this.environment.render();

    requestAnimationFrame(this.loop);
  };
}

// Boot ThemePark World
const bootThemeParkWorld = () => {
  new ThemeParkWorldApp();
};
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootThemeParkWorld);
} else {
  bootThemeParkWorld();
}
