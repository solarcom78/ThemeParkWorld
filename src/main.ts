import * as THREE from 'three';
import './styles/main.css';
import {
  AnimatedBuildingInstance,
  BuildingTypeId,
  CELL_SIZE,
  GRID_SIZE,
  GameMode,
  GraphicsQuality,
  NearbyInteractable,
  PARK_HALF_SIZE,
  ParkEconomyState,
  PlacedBuildingData,
  PlayerState,
  SixAxisState,
  TimeOfDay,
  WearablePrizeId,
  getRotatedFootprint,
  gridToWorldCenter,
  worldToGrid,
} from './types';
import { CATALOG } from './config/catalog';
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

const STAFF_HIRE_COST: Record<'mechanic' | 'janitor' | 'mascot', number> = {
  mechanic: 350,
  janitor: 250,
  mascot: 500,
};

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

  private readonly buildGridLines: THREE.LineSegments;
  private readonly demolishCursor: THREE.Mesh;

  // Mode & tool state
  private mode: GameMode = 'build';
  private selectedTool: BuildingTypeId | 'demolish' | null = null;
  private buildRotation: 0 | 1 | 2 | 3 = 0;
  private previewGroup: THREE.Group | null = null;
  private previewTypeId: BuildingTypeId | null = null;
  private hoverGrid: { gx: number; gz: number } | null = null;
  private isPathPainting = false;
  private lastPaintedCellKey = '';
  private buildUidCounter = 1000;

  // Economy & Player state
  private parkCash = 18500;
  private playerCash = 180;
  private tickets = 35;
  private ownedPrizes: WearablePrizeId[] = [];
  private equippedPrizes: WearablePrizeId[] = [];
  private heldItem: PlayerState['heldItem'] = 'none';
  private recentRevenueWindow: Array<{ time: number; amount: number }> = [];
  private upkeepTimer = 0;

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

    // Load saved park or build vibrant starter park
    const loaded = this.parkGrid.loadFromStorage();
    if (!loaded || this.parkGrid.getAllBuildings().length === 0) {
      this.parkGrid.loadLayout(createStarterParkLayout());
    }

    // 3. Living NPC Crowd (Guests + Mechanics + Janitors + Vendors + Mascots)
    this.npcManager = new NPCManager(this.scene, this.parkGrid);
    this.npcManager.initCrowd(72);
    this.npcManager.syncStaffWithBuildings();

    // 4. Cameras & Controllers
    this.buildCamera = new BuildCameraController(this.camera, this.canvas);
    this.playController = new PlayController(this.scene, this.camera, this.canvas);

    // 5. Build Grid Visuals
    this.buildGridLines = createBuildGridOverlay();
    this.scene.add(this.buildGridLines);
    this.demolishCursor = createDemolishHighlightMesh();
    this.scene.add(this.demolishCursor);

    // 6. UI Manager
    this.ui = new UIManager(this.uiRoot, {
      onModeChange: (m) => this.setMode(m),
      onTimeOfDayChange: (tod) => this.setTimeOfDay(tod),
      onQualityChange: (q) => this.setQuality(q),
      onMuteToggle: () => this.toggleMute(),
      onSelectBuildTool: (tool) => this.selectBuildTool(tool),
      onRotateBuild: () => this.rotateBuildTool(),
      onHireStaff: (role) => this.hireStaff(role),
      onSavePark: () => this.savePark(),
      onResetPark: () => this.resetStarterPark(),
      onAxisChange: (axis, val) => this.buildCamera.setAxis(axis, val),
      onTopDownPreset: () => {
        this.sound.playClick();
        this.buildCamera.setTopDownPreset();
      },
      onResetCamera: () => {
        this.sound.playClick();
        this.buildCamera.resetView();
      },
      onToggleRideCamera: () => {
        this.sound.playClick();
        this.playController.toggleRideCamera();
      },
      onExitRide: () => {
        this.sound.playClick();
        this.playController.exitRide();
        this.ui.showToast('Disembarked ride — enjoy the park!', 'teal');
      },
      onOpenParkGuide: () => this.openParkGuideModal(),
    });

    // Sync initial UI state
    this.setMode('build', true);
    this.ui.setTimeOfDay(this.environment.getTimeOfDay());
    this.ui.setQuality('ultra');
    this.ui.setMuted(this.sound.isMuted());
    this.ui.updateEconomy(this.computeEconomyState());
    this.ui.updateSixAxis(this.buildCamera.getState());

    this.bindEvents();

    // Expose lightweight handle for debugging & verification
    (window as unknown as Record<string, unknown>).__themepark = {
      setMode: (m: GameMode) => this.setMode(m),
      setTimeOfDay: (t: TimeOfDay) => this.setTimeOfDay(t),
      getMode: () => this.mode,
      getStats: () => this.computeEconomyState(),
      getPlayerPos: () => this.playController.getPosition(),
      getBuildings: () => this.parkGrid.getAllBuildings().length,
      openGame: (g: 'ring_toss' | 'balloon_dart' | 'shooting_gallery') =>
        this.launchCarnivalGame(g),
      boardFirstRide: () => {
        const ride = this.parkGrid.getBuildingsByCategory('ride')[0];
        if (ride) {
          this.setMode('play');
          this.playController.boardRide(ride);
        }
      },
    };

    // Welcome toast
    this.ui.showToast(
      'Welcome to ThemePark World! Build in 6-Axis View or press [Tab] to Walk the Park.',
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

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    // Tab switches seamlessly between Build Mode and Play Mode
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!this.isModalActive()) {
        this.setMode(this.mode === 'build' ? 'play' : 'build');
      }
      return;
    }

    // Escape cancels build tool or closes carnival/modals
    if (e.code === 'Escape') {
      if (this.carnivalGames.isOpen()) {
        this.carnivalGames.close();
        this.playController.setPaused(false);
        return;
      }
      if (this.mode === 'build' && this.selectedTool !== null) {
        this.selectBuildTool(null);
        return;
      }
      if (this.mode === 'play' && this.playController.isRiding()) {
        this.playController.exitRide();
        this.ui.showToast('Disembarked ride', 'teal');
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
          this.sound.playClick();
          this.playController.exitRide();
          this.ui.showToast('Disembarked ride — explore more attractions!', 'teal');
        } else if (this.currentInteractable) {
          this.handleInteract(this.currentInteractable);
        }
      } else if (e.code === 'KeyV' && this.playController.isRiding()) {
        e.preventDefault();
        this.sound.playClick();
        this.playController.toggleRideCamera();
        const camLabel =
          this.playController.getRideCameraMode() === 'pov'
            ? 'First-Person Ride POV'
            : 'Cinematic Ride Orbit';
        this.ui.showToast(`Camera: ${camLabel}`, 'teal');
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

  private setMode(nextMode: GameMode, silent = false): void {
    if (this.mode === nextMode && !silent) return;

    // Exit active ride if switching back to build mode
    if (nextMode === 'build' && this.playController.isRiding()) {
      this.playController.exitRide();
    }
    if (this.carnivalGames.isOpen()) {
      this.carnivalGames.close();
    }

    this.mode = nextMode;
    const isBuild = nextMode === 'build';

    this.buildCamera.setActive(isBuild);
    this.playController.setActive(!isBuild);
    this.playController.setPaused(false);

    this.buildGridLines.visible = isBuild;
    this.demolishCursor.visible = false;
    if (this.previewGroup) {
      this.previewGroup.visible = isBuild && this.selectedTool !== null && this.selectedTool !== 'demolish';
    }

    if (!isBuild) {
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    }

    this.ui.setMode(nextMode);
    if (!silent) {
      this.sound.playModeSwitch();
      this.ui.showToast(
        isBuild
          ? 'Build Mode — 6-Axis Top-Down Camera Active'
          : 'Play Mode — Explore, Ride Coasters, Order Food & Play Carnival Games!',
        isBuild ? 'teal' : 'coral'
      );
    }
  }

  private setTimeOfDay(tod: TimeOfDay): void {
    this.sound.playClick();
    this.environment.setTimeOfDay(tod);
    this.ui.setTimeOfDay(tod);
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

  private selectBuildTool(tool: BuildingTypeId | 'demolish' | null): void {
    this.sound.playClick();
    this.selectedTool = tool;
    this.ui.setSelectedTool(tool);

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
    // Center footprint around cursor nicely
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
    if (this.playController.isRiding()) {
      this.playController.exitRide();
    }
    this.parkGrid.clearAll();
    this.parkGrid.loadLayout(createStarterParkLayout());
    this.parkGrid.saveToStorage();
    this.npcManager.syncStaffWithBuildings();
    this.parkCash = Math.max(this.parkCash, 18500);
    this.ui.showToast('Restored Solar Coast Starter Park!', 'gold');
  }

  // === PLAY MODE INTERACTIONS ===

  private handleInteract(interactable: NearbyInteractable): void {
    if (interactable.kind === 'ride' && interactable.building) {
      this.sound.playRideStart();
      this.playController.boardRide(interactable.building);
      const item = CATALOG[interactable.building.typeId];
      this.ui.showToast(
        `Boarding ${item.name}! Press [V] for POV/Orbit camera, [E] to exit.`,
        'coral'
      );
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
          if (this.playerCash < foodItem.price) {
            this.ui.showToast(`Need $${foodItem.price} for ${foodItem.name}.`, 'coral');
            return;
          }
          this.playerCash -= foodItem.price;
          this.parkCash += foodItem.price;
          this.heldItem = foodItem.heldItem;
          this.playController.setHeldItem(foodItem.heldItem);
          this.playController.restoreEnergy(foodItem.energyRestore);
          this.playController.triggerEatAnimation();
          this.sound.playCash();
          setTimeout(() => this.sound.playEat(), 180);
          this.ui.showToast(
            `Ordered ${foodItem.name}! +${foodItem.energyRestore} Energy`,
            'gold'
          );
        },
        () => {
          this.playController.setPaused(false);
        }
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
            if (this.tickets < prize.ticketCost) {
              this.ui.showToast(
                `Need ${prize.ticketCost} tickets for ${prize.name}! Play carnival games to win more.`,
                'coral'
              );
              return;
            }
            this.tickets -= prize.ticketCost;
            this.ownedPrizes = [...this.ownedPrizes, prize.id];
            this.equippedPrizes = [...this.equippedPrizes, prize.id];
            this.playController.setEquippedPrizes(this.equippedPrizes);
            this.sound.playTicketWin();
            if (prize.id === 'plush_bear') {
              this.npcManager.boostHype(10);
            }
            this.ui.showToast(`Redeemed & Equipped ${prize.name}!`, 'gold');
          } else {
            // Toggle equip state
            if (this.equippedPrizes.includes(prize.id)) {
              this.equippedPrizes = this.equippedPrizes.filter((id) => id !== prize.id);
              this.ui.showToast(`Unequipped ${prize.name}`, 'teal');
            } else {
              this.equippedPrizes = [...this.equippedPrizes, prize.id];
              this.ui.showToast(`Equipped ${prize.name}!`, 'teal');
            }
            this.playController.setEquippedPrizes(this.equippedPrizes);
            this.sound.playClick();
          }
        },
        () => {
          this.playController.setPaused(false);
        }
      );
      return;
    }

    if (interactable.kind === 'npc' && interactable.npcName && interactable.npcRole) {
      this.sound.playClick();
      this.ui.showNPCDialogue(
        interactable.npcName,
        interactable.npcRole,
        interactable.npcDialogue || 'Welcome to Solar Coast ThemePark World!'
      );
      if (interactable.npcRole === 'mascot') {
        this.npcManager.boostHype(4);
      }
    }
  }

  private openParkGuideModal(): void {
    if (this.mode !== 'play' || this.isModalActive()) return;
    this.sound.playClick();
    this.playController.setPaused(true);

    this.ui.openParkGuide(
      this.parkGrid.getAllBuildings(),
      (building, autoInteract) => {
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
    this.playController.setPaused(true);
    this.carnivalGames.open(
      gameType,
      this.sound,
      (ticketsWon, score) => {
        this.tickets += ticketsWon;
        this.playerCash += Math.max(5, Math.round(ticketsWon * 0.25));
        this.parkCash += 12;
        this.npcManager.boostHype(3);
        this.ui.showToast(
          `Carnival Score ${score}! Won +${ticketsWon} Tickets!`,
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
    // Blend with realistic guest-throughput baseline during initial ramp-up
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
    const parkRating = Math.min(5.0, Math.max(1.0, Number((1.0 + varietyScore + thrillScore + moodScore * 0.85).toFixed(1))));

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
    return {
      stamina: this.playController.getStamina(),
      energy: this.playController.getEnergy(),
      heldItem: this.heldItem,
      ownedPrizes: this.ownedPrizes,
      equippedPrizes: this.equippedPrizes,
      ridingBuildingUid: this.playController.getRidingBuildingUid(),
      rideCameraMode: this.playController.getRideCameraMode(),
      rideThrill: this.playController.getRideThrill(),
    };
  }

  // === MAIN ANIMATION LOOP ===

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // 1. Environment & Sky / Water / Lighting
    this.environment.update(dt, this.elapsed);
    const nightFactor = this.environment.getNightFactor();

    // 2. Animated Rides, Fountain, Palms, Carnival Booths
    this.parkGrid.update(dt, this.elapsed, nightFactor);

    // 3. Living NPC Crowd (Guests + Workers)
    this.npcManager.update(dt, this.elapsed, (amount) => {
      this.recordRevenue(amount);
    });

    // 4. Active Mode Camera & Controller
    if (this.mode === 'build') {
      this.buildCamera.update(dt);
    } else {
      this.playController.update(dt, this.elapsed, this.parkGrid);
      this.currentInteractable = this.playController.isRiding()
        ? null
        : this.playController.findNearestInteractable(this.parkGrid, this.npcManager);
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

    // 6. HUD Updates (throttled smoothly to avoid DOM churn)
    this.uiTickAcc += dt;
    if (this.uiTickAcc >= 0.1) {
      this.uiTickAcc = 0;
      const economy = this.computeEconomyState();
      this.ui.updateEconomy(economy);

      if (this.mode === 'build') {
        this.ui.updateSixAxis(this.buildCamera.getState());
      } else {
        const ridingUid = this.playController.getRidingBuildingUid();
        const ridingBld = ridingUid ? this.parkGrid.getBuildingByUid(ridingUid) : null;
        const ridingName = ridingBld ? CATALOG[ridingBld.typeId].name : null;
        this.ui.updatePlayHUD(this.getCurrentPlayerState(), this.currentInteractable, ridingName);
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

    // 8. Render with Post-Processing Bloom + ACES Filmic Tone Mapping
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
