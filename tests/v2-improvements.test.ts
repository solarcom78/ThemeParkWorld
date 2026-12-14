import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BackpackItem,
  BuildTutorialStep,
  GRID_SIZE,
  MAX_BACKPACK_SLOTS,
  PRIZE_TRADEBACK_RATIO,
  ParkFeedbackEntry,
  ParkZoneId,
  PlayerState,
  WearablePrizeId,
  getZoneAtGrid,
  getZoneAtWorld,
  gridToWorldCenter,
} from '../src/types';
import {
  CATALOG,
  CATALOG_LIST,
  PARK_ZONES,
  PARK_ZONE_LIST,
  PRIZE_CATALOG,
} from '../src/config/catalog';
import { createStarterParkLayout } from '../src/config/starterPark';
import { SoundEngine } from '../src/audio/SoundEngine';
import { CarnivalGameController } from '../src/minigames/CarnivalGames';
import { UIManager, UICallbacks } from '../src/ui/UIManager';
import { TouchControls, TouchControlsCallbacks } from '../src/ui/TouchControls';
import { CharacterRig } from '../src/entities/CharacterMesh';
import { NPCManager } from '../src/entities/NPCManager';
import { TextureFactory } from '../src/engine/TextureFactory';
import { EnvironmentManager } from '../src/engine/Environment';
import { ParkGrid } from '../src/world/ParkGrid';
import { PlayController } from '../src/controllers/PlayController';
import { BuildCameraController } from '../src/controllers/BuildCameraController';

function createMockCanvas(width = 1280, height = 720): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  el.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
  return el;
}

function createStubUICallbacks(): UICallbacks {
  return {
    onModeChange: vi.fn(),
    onTimeOfDayChange: vi.fn(),
    onQualityChange: vi.fn(),
    onMuteToggle: vi.fn(),
    onSelectBuildTool: vi.fn(),
    onRotateBuild: vi.fn(),
    onHireStaff: vi.fn(),
    onSavePark: vi.fn(),
    onResetPark: vi.fn(),
    onAxisChange: vi.fn(),
    onTopDownPreset: vi.fn(),
    onResetCamera: vi.fn(),
    onToggleRideCamera: vi.fn(),
    onExitRide: vi.fn(),
    onOpenParkGuide: vi.fn(),
    onRoleChange: vi.fn(),
    onOpenEconomyGuide: vi.fn(),
    onAutoTimeToggle: vi.fn(),
    onOpenBackpack: vi.fn(),
    onOpenFeedback: vi.fn(),
    onOpenAdminFeedbackInbox: vi.fn(),
    onEatHeldFood: vi.fn(),
    onFastPassQueue: vi.fn(),
    onLeaveQueue: vi.fn(),
    onTutorialAction: vi.fn(),
    onToggleTutorial: vi.fn(),
  };
}

function createMockWebGLRenderer(
  gpuRendererString = 'Intel(R) Iris(R) Xe Graphics',
  width = 1280,
  height = 720
): {
  renderer: THREE.WebGLRenderer;
  renderSpy: ReturnType<typeof vi.fn>;
  setPixelRatioSpy: ReturnType<typeof vi.fn>;
} {
  let pixelRatio = 1;
  let currentTarget: THREE.WebGLRenderTarget | null = null;
  let viewport = new THREE.Vector4(0, 0, width, height);
  let scissor = new THREE.Vector4(0, 0, width, height);
  let scissorTest = false;
  let clearAlpha = 1;
  const clearColor = new THREE.Color(0x000000);

  const mockGl = {
    RENDERER: 0x1f01,
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null,
    getParameter: (param: number) => {
      if (param === 0x9246 || param === 0x1f01) return gpuRendererString;
      return 0;
    },
  };

  const renderSpy = vi.fn();
  const setPixelRatioSpy = vi.fn((r: number) => {
    pixelRatio = r;
  });

  const mock = {
    domElement: createMockCanvas(width, height),
    capabilities: {
      isWebGL2: true,
      maxSamples: 4,
      maxTextureSize: 4096,
      floatFragmentTextures: true,
    },
    shadowMap: {
      enabled: false,
      type: THREE.PCFShadowMap,
      autoUpdate: true,
      needsUpdate: false,
    },
    toneMapping: THREE.NoToneMapping,
    toneMappingExposure: 1,
    outputColorSpace: THREE.SRGBColorSpace,
    autoClear: true,
    xr: { enabled: false },
    state: {
      buffers: {
        depth: { setMask: vi.fn() },
        color: { setMask: vi.fn() },
      },
    },
    getContext: () => mockGl,
    getSize: (target: THREE.Vector2) => target.set(width, height),
    setSize: vi.fn((w: number, h: number) => {
      width = w;
      height = h;
    }),
    getDrawingBufferSize: (target: THREE.Vector2) =>
      target.set(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio)),
    getPixelRatio: () => pixelRatio,
    setPixelRatio: setPixelRatioSpy,
    getRenderTarget: () => currentTarget,
    setRenderTarget: vi.fn((rt: THREE.WebGLRenderTarget | null) => {
      currentTarget = rt;
    }),
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getViewport: (target: THREE.Vector4) => target.copy(viewport),
    setViewport: vi.fn((x: number | THREE.Vector4, y?: number, w?: number, h?: number) => {
      if (x instanceof THREE.Vector4) viewport.copy(x);
      else viewport.set(x, y ?? 0, w ?? width, h ?? height);
    }),
    getScissor: (target: THREE.Vector4) => target.copy(scissor),
    setScissor: vi.fn((x: number | THREE.Vector4, y?: number, w?: number, h?: number) => {
      if (x instanceof THREE.Vector4) scissor.copy(x);
      else scissor.set(x, y ?? 0, w ?? width, h ?? height);
    }),
    getScissorTest: () => scissorTest,
    setScissorTest: vi.fn((v: boolean) => {
      scissorTest = v;
    }),
    getClearColor: (target: THREE.Color) => target.copy(clearColor),
    setClearColor: vi.fn((c: THREE.ColorRepresentation, alpha?: number) => {
      clearColor.set(c);
      if (alpha !== undefined) clearAlpha = alpha;
    }),
    getClearAlpha: () => clearAlpha,
    setClearAlpha: vi.fn((a: number) => {
      clearAlpha = a;
    }),
    clear: vi.fn(),
    clearDepth: vi.fn(),
    compile: vi.fn(),
    render: renderSpy,
    initTexture: vi.fn(),
    dispose: vi.fn(),
  };

  return {
    renderer: mock as unknown as THREE.WebGLRenderer,
    renderSpy,
    setPixelRatioSpy,
  };
}

function makeBasePlayerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    stamina: 95,
    energy: 80,
    heldItem: 'none',
    ownedPrizes: [],
    equippedPrizes: [],
    ridingBuildingUid: null,
    rideCameraMode: 'pov',
    rideThrill: 0,
    backpack: [],
    maxBackpackSlots: MAX_BACKPACK_SLOTS,
    currentZone: 'celebration_plaza',
    queueStatus: null,
    role: 'admin',
    ...overrides,
  };
}

// ============================================================================
// 1. Carnival Side Instruction Panels & Scaled Touch Pointer Support
// ============================================================================
describe('v2 #1 — Carnival Side Instruction Panels & Mobile Touch Pointer Aim/Throw/Pop', () => {
  it('renders tailored side instruction panels and handles scaled touch pointer interactions across all 3 mini-games', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const sound = new SoundEngine();
    const games = new CarnivalGameController(host);

    const expectedSnippets: Record<'ring_toss' | 'balloon_dart' | 'shooting_gallery', string[]> = {
      ring_toss: ['How to Play', '35 pts', 'Score × 0.8'],
      balloon_dart: ['How to Play', '30 pts', 'Score × 0.7'],
      shooting_gallery: ['How to Play', '40 pts', 'Score × 0.75'],
    };

    for (const type of ['ring_toss', 'balloon_dart', 'shooting_gallery'] as const) {
      const onComplete = vi.fn();
      const onClose = vi.fn();
      games.open(type, sound, onComplete, onClose);
      expect(games.isOpen()).toBe(true);

      const layout = host.querySelector('.tpw-cg-stage-layout');
      const aside = host.querySelector('.tpw-cg-instructions');
      const canvas = host.querySelector<HTMLCanvasElement>('.tpw-cg-canvas');
      expect(layout).not.toBeNull();
      expect(aside).not.toBeNull();
      expect(canvas).not.toBeNull();

      // Verify tailored How to Play copy, touch tag, scoring rows & payout box
      const asideText = aside!.textContent ?? '';
      for (const snippet of expectedSnippets[type]) {
        expect(asideText).toContain(snippet);
      }
      expect(aside!.querySelector('.tpw-cg-device-touch')).not.toBeNull();
      expect(aside!.querySelectorAll('.tpw-cg-score-row').length).toBeGreaterThanOrEqual(3);
      expect(aside!.querySelector('.tpw-cg-payout-box')).not.toBeNull();

      // Mock a CSS-scaled mobile viewport canvas (half of 780x470 logical resolution)
      canvas!.getBoundingClientRect = () => ({
        x: 10,
        y: 20,
        left: 10,
        top: 20,
        right: 400,
        bottom: 255,
        width: 390,
        height: 235,
        toJSON: () => ({}),
      });

      // Touch pointer sequence: down -> move -> up (and cancel for ring toss)
      if (type === 'ring_toss') {
        // Test pointercancel aborts safely without error
        canvas!.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: 205,
            clientY: 180,
            bubbles: true,
          })
        );
        window.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: 240,
            clientY: 160,
            bubbles: true,
          })
        );
        window.dispatchEvent(
          new PointerEvent('pointercancel', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: 240,
            clientY: 160,
            bubbles: true,
          })
        );

        // Actual touch hold, aim slide, and release toss
        canvas!.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 2,
            pointerType: 'touch',
            clientX: 190,
            clientY: 180,
            bubbles: true,
          })
        );
        window.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 2,
            pointerType: 'touch',
            clientX: 205,
            clientY: 170,
            bubbles: true,
          })
        );
        window.dispatchEvent(
          new PointerEvent('pointerup', {
            pointerId: 2,
            pointerType: 'touch',
            clientX: 205,
            clientY: 170,
            bubbles: true,
          })
        );
      } else {
        // Instant tap snap-aim & pop/shoot on scaled touch coordinates
        canvas!.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 3,
            pointerType: 'touch',
            clientX: 200,
            clientY: 130,
            bubbles: true,
          })
        );
        window.dispatchEvent(
          new PointerEvent('pointerup', {
            pointerId: 3,
            pointerType: 'touch',
            clientX: 200,
            clientY: 130,
            bubbles: true,
          })
        );
      }

      // Context menu suppression on long press
      const ctxEvt = new MouseEvent('contextmenu', { cancelable: true, bubbles: true });
      canvas!.dispatchEvent(ctxEvt);
      expect(ctxEvt.defaultPrevented).toBe(true);

      games.close();
      expect(games.isOpen()).toBe(false);
      expect(onClose).toHaveBeenCalledTimes(1);
    }

    host.remove();
  });
});

// ============================================================================
// 2. Roles (Admin vs Guest) & Economy Guide Modal
// ============================================================================
describe('v2 #2 — Admin vs Guest Roles & Economy Guide Modal', () => {
  it('switches roles, locks Build Mode for guests, and renders Economy Guide modal', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubUICallbacks();
    const ui = new UIManager(root, cbs);

    // Click Player (guest) role pill -> invokes onRoleChange('guest')
    root.querySelector<HTMLButtonElement>('[data-role="guest"]')?.click();
    expect(cbs.onRoleChange).toHaveBeenCalledWith('guest');

    // Apply guest role -> locks Build button and hides Admin-only dock controls
    ui.setUserRole('guest');
    const buildBtn = root.querySelector<HTMLButtonElement>('button[data-mode="build"]')!;
    const lockBadge = root.querySelector<HTMLElement>('[data-role-lock]')!;
    expect(buildBtn.classList.contains('is-locked')).toBe(true);
    expect(buildBtn.getAttribute('aria-disabled')).toBe('true');
    expect(lockBadge.classList.contains('is-hidden')).toBe(false);
    expect(
      root.querySelector('[data-action="admin-feedback"]')?.classList.contains('is-hidden')
    ).toBe(true);
    expect(
      root.querySelector('[data-action="build-tutorial"]')?.classList.contains('is-hidden')
    ).toBe(true);

    // Clicking locked Build button as guest does NOT call onModeChange('build') and shows toast
    buildBtn.click();
    expect(cbs.onModeChange).not.toHaveBeenCalledWith('build');
    expect(root.querySelectorAll('.tpw-toast').length).toBeGreaterThan(0);

    // Switching back to Admin unlocks Build Mode
    ui.setUserRole('admin');
    expect(buildBtn.classList.contains('is-locked')).toBe(false);
    expect(lockBadge.classList.contains('is-hidden')).toBe(true);
    buildBtn.click();
    expect(cbs.onModeChange).toHaveBeenCalledWith('build');

    // Economy Guide trigger & modal rendering for both roles
    root.querySelector<HTMLButtonElement>('[data-action="economy-guide"]')?.click();
    expect(cbs.onOpenEconomyGuide).toHaveBeenCalledTimes(1);

    const onCloseGuide = vi.fn();
    ui.openEconomyGuide('guest', onCloseGuide);
    expect(ui.isModalOpen()).toBe(true);
    const modalText = root.querySelector('.tpw-guide-modal')?.textContent ?? '';
    expect(modalText).toContain('REGULAR PLAYER');
    expect(modalText).toContain('How to Earn Money ($)');
    expect(modalText).toContain('How to Earn Coupons / Tickets');
    expect(modalText).toContain('20% ticket refund');
    root.querySelector<HTMLButtonElement>('[data-action="close"]')?.click();
    expect(ui.isModalOpen()).toBe(false);
    expect(onCloseGuide).toHaveBeenCalledTimes(1);

    ui.openEconomyGuide('admin', vi.fn());
    expect(root.querySelector('.tpw-guide-modal')?.textContent).toContain('PARK ADMINISTRATOR');
    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();
    root.remove();
  });
});

// ============================================================================
// 3. Park Feedback Submission Modal & Admin Feedback Inbox
// ============================================================================
describe('v2 #3 — Park Feedback Submission Modal & Admin Feedback Inbox', () => {
  it('submits rated categorized reviews and safely HTML-escapes entries in the Admin Inbox', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubUICallbacks();
    const ui = new UIManager(root, cbs);

    // Feedback badge count update
    ui.setFeedbackCount(4);
    expect(root.querySelector('[data-feedback-count]')?.textContent).toBe('4');

    // Open Feedback modal from Play HUD pill
    root.querySelector<HTMLButtonElement>('[data-action="open-feedback"]')?.click();
    expect(cbs.onOpenFeedback).toHaveBeenCalledTimes(1);

    const onSubmit = vi.fn();
    const onCloseFeedback = vi.fn();
    ui.openFeedbackModal(onSubmit, onCloseFeedback);
    expect(ui.isModalOpen()).toBe(true);

    // Pick 4 stars, choose "Rides" category, type comment & check counter
    root.querySelector<HTMLButtonElement>('[data-star="4"]')?.click();
    expect(root.querySelector('[data-rating-text]')?.textContent).toContain('4/5');
    root.querySelector<HTMLButtonElement>('[data-feedback-cat="Rides"]')?.click();

    const textarea = root.querySelector<HTMLTextAreaElement>('.tpw-feedback-textarea')!;
    textarea.value = 'Gold Rush Timber is incredible!';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('[data-char-count]')?.textContent).toBe(
      `${textarea.value.length} / 280`
    );

    const form = root.querySelector<HTMLFormElement>('.tpw-feedback-form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(onSubmit).toHaveBeenCalledWith(4, 'Rides', 'Gold Rush Timber is incredible!');
    expect(ui.isModalOpen()).toBe(false);
    expect(onCloseFeedback).toHaveBeenCalledTimes(1);

    // Admin Feedback Inbox rendering + XSS escaping
    const entries: ParkFeedbackEntry[] = [
      {
        id: 'fb_1',
        author: '<b>Guest</b>',
        rating: 5,
        category: 'Rides',
        comment: '<script>alert("xss")</script> Loved Sky Talon Jet!',
        timestamp: Date.now() - 60_000,
      },
      {
        id: 'fb_2',
        author: 'Maya',
        rating: 3,
        category: 'Food',
        comment: 'Great gelato and churros.',
        timestamp: Date.now(),
      },
    ];

    const onCloseInbox = vi.fn();
    ui.openAdminFeedbackInbox(entries, onCloseInbox);
    expect(ui.isModalOpen()).toBe(true);

    const inbox = root.querySelector('.tpw-inbox-modal')!;
    expect(inbox.textContent).toContain('2 REVIEWS');
    expect(inbox.textContent).toContain('4.0 / 5.0');
    expect(inbox.querySelectorAll('.tpw-feedback-entry').length).toBe(2);
    // Crucial: injected HTML/script tags must be escaped, never executed as DOM nodes
    expect(inbox.querySelector('script')).toBeNull();
    expect(inbox.textContent).toContain('<script>alert("xss")</script>');
    expect(inbox.textContent).toContain('<b>Guest</b>');

    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();
    expect(onCloseInbox).toHaveBeenCalledTimes(1);
    root.remove();
  });
});

// ============================================================================
// 4. Backpack Limited Slots (8), Food Purchase, Active Eating & Full-Bag Guard
// ============================================================================
describe('v2 #4 — Limited-Slot Backpack (8 Slots), Food Ordering, Active Eating & Full Guard', () => {
  it('enforces MAX_BACKPACK_SLOTS = 8, blocks ordering when full, and frees slots & restores energy on eat', () => {
    expect(MAX_BACKPACK_SLOTS).toBe(8);

    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubUICallbacks();
    const ui = new UIManager(root, cbs);
    ui.setMode('play');

    const backpack: BackpackItem[] = [
      {
        uid: 'food_1',
        kind: 'food',
        foodId: 'vice_burger',
        name: 'Sunset Smash Burger',
        heldItem: 'burger',
        energyRestore: 45,
        accentColor: '#f97316',
      },
      {
        uid: 'prize_1',
        kind: 'prize',
        prizeId: 'neon_shades',
        name: 'Vice Aviator Shades',
        ticketCost: 40,
        accentColor: '#22d3c5',
      },
    ];

    // Play HUD shows backpack count & [F] Eat button when holding food
    ui.updatePlayHUD(
      makeBasePlayerState({ heldItem: 'burger', backpack, maxBackpackSlots: MAX_BACKPACK_SLOTS }),
      null,
      null
    );
    expect(root.querySelector('[data-play="bag-count"]')?.textContent).toBe('2/8');
    const eatBtn = root.querySelector<HTMLButtonElement>('[data-action="eat-held-food"]')!;
    expect(eatBtn.classList.contains('is-hidden')).toBe(false);
    eatBtn.click();
    expect(cbs.onEatHeldFood).toHaveBeenCalledTimes(1);

    // Ordering food into backpack updates capacity and triggers full-bag guard at 8/8
    const onOrder = vi.fn();
    ui.openFoodMenu(
      'Vice Burger & Fries',
      CATALOG.burger_stall.foodMenu!,
      100,
      onOrder,
      vi.fn(),
      7,
      MAX_BACKPACK_SLOTS
    );
    const firstOrderBtn = root.querySelector<HTMLButtonElement>('[data-order-idx="0"]')!;
    expect(firstOrderBtn.disabled).toBe(false);
    firstOrderBtn.click();
    expect(onOrder).toHaveBeenCalledTimes(1);

    // Now at 8/8 slots — all order buttons must be disabled with "Bag Full"
    const btnsAfterFull = Array.from(
      root.querySelectorAll<HTMLButtonElement>('[data-order-idx]')
    );
    expect(btnsAfterFull.length).toBeGreaterThanOrEqual(3);
    for (const btn of btnsAfterFull) {
      expect(btn.disabled).toBe(true);
      expect(btn.textContent?.trim()).toBe('Bag Full');
    }
    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();

    // Backpack modal: eating food calls onEatFood(uid) and decrements displayed slots
    const onEatFood = vi.fn();
    const onTogglePrize = vi.fn();
    ui.openBackpack(
      backpack,
      MAX_BACKPACK_SLOTS,
      ['neon_shades'],
      onEatFood,
      onTogglePrize,
      vi.fn()
    );
    expect(root.querySelector('.tpw-bag-meter-label')?.textContent).toContain('2 / 8');
    root.querySelector<HTMLButtonElement>('[data-bag-eat="food_1"]')?.click();
    expect(onEatFood).toHaveBeenCalledWith('food_1');
    expect(root.querySelector('.tpw-bag-meter-label')?.textContent).toContain('1 / 8');
    root.querySelector<HTMLButtonElement>('[data-bag-prize="neon_shades"]')?.click();
    expect(onTogglePrize).toHaveBeenCalledWith('neon_shades');
    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();

    // PlayController active eat animation & energy restoration
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    const canvas = createMockCanvas();
    const play = new PlayController(scene, camera, canvas);
    play.setActive(true);
    play.setHeldItem('burger');
    expect(play.isEating()).toBe(false);
    play.triggerEatAnimation();
    expect(play.isEating()).toBe(true);
    play.restoreEnergy(45);
    expect(play.getEnergy()).toBe(100);

    play.dispose();
    root.remove();
  });
});

// ============================================================================
// 5. NPC Ride Queues & PlayController Queue Standing / Leave Callback
// ============================================================================
describe('v2 #5 — Visible NPC Ride Queues & PlayController Queue Standing', () => {
  it('seeds NPC queues for rides, advances lines, stands player in queue, and invokes onLeaveQueue on move', () => {
    const scene = new THREE.Scene();
    const tf = new TextureFactory();
    const grid = new ParkGrid(scene, tf);
    grid.loadLayout(createStarterParkLayout());

    const npc = new NPCManager(scene, grid);
    npc.initCrowd(48);
    npc.syncStaffWithBuildings();

    const rides = grid.getBuildingsByCategory('ride');
    expect(rides.length).toBe(9);
    const targetRide = rides[0];

    const initialLen = npc.getRideQueueLength(targetRide.uid);
    expect(initialLen).toBeGreaterThanOrEqual(2);
    expect(initialLen).toBeLessThanOrEqual(4);

    const slot0 = npc.getRideQueueStandPosition(targetRide.uid, 0);
    const slot1 = npc.getRideQueueStandPosition(targetRide.uid, 1);
    expect(Number.isFinite(slot0.x) && Number.isFinite(slot0.z)).toBe(true);
    expect(slot0.distanceTo(slot1)).toBeGreaterThan(0.5);

    // Advancing the queue shifts line cleanly without throwing
    npc.advanceRideQueue(targetRide.uid);
    expect(npc.getRideQueueLength(targetRide.uid)).toBeGreaterThanOrEqual(0);

    // PlayController setQueueStand + setOnLeaveQueue when player walks out of line
    const camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    const canvas = createMockCanvas();
    const play = new PlayController(scene, camera, canvas);
    play.setActive(true);

    const onLeaveQueue = vi.fn();
    play.setOnLeaveQueue(onLeaveQueue);
    play.setQueueStand(slot1, targetRide.worldCenter);

    // Simulate standing frames — player smoothly approaches slot1 and stays in line
    for (let i = 0; i < 30; i++) {
      play.update(1 / 60, i / 60, grid);
    }
    expect(onLeaveQueue).not.toHaveBeenCalled();

    // Pushing virtual thumbstick > 0.25 leaves the queue and triggers callback
    play.setVirtualMoveInput(0.8, 0);
    play.update(1 / 60, 1.0, grid);
    expect(onLeaveQueue).toHaveBeenCalledTimes(1);
    play.setVirtualMoveInput(0, 0);

    // Also verify HUD Ride Queue Banner controls
    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubUICallbacks();
    const ui = new UIManager(root, cbs);
    ui.setMode('play');
    ui.updatePlayHUD(
      makeBasePlayerState({
        queueStatus: {
          buildingUid: targetRide.uid,
          rideName: CATALOG[targetRide.typeId].name,
          positionInLine: 2,
          totalInLine: 3,
          estWaitSeconds: 4,
          fastPassCost: 15,
        },
      }),
      null,
      null
    );
    expect(root.querySelector('.tpw-queue-banner')?.classList.contains('is-hidden')).toBe(false);
    root.querySelector<HTMLButtonElement>('[data-action="queue-fastpass"]')?.click();
    expect(cbs.onFastPassQueue).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('[data-action="queue-leave"]')?.click();
    expect(cbs.onLeaveQueue).toHaveBeenCalledTimes(1);

    play.dispose();
    npc.dispose();
    tf.dispose();
    root.remove();
  });
});

// ============================================================================
// 6. Trademark-Safe Ride Names
// ============================================================================
describe('v2 #6 — Trademark-Safe Ride Names', () => {
  it('ensures no catalog item uses trademarked third-party names and all 9 original names exist', () => {
    const forbiddenExactNames = [
      'Gold Striker',
      'Flight Deck',
      'RailBlazer',
      'The Demon',
      'Carousel Columbia',
      'Drop Tower: Scream Zone',
      'Star Tower',
      'Great America',
    ];

    for (const item of CATALOG_LIST) {
      for (const banned of forbiddenExactNames) {
        expect(item.name).not.toBe(banned);
        expect(item.name.toLowerCase()).not.toContain('great america');
      }
    }

    const expectedRideNames = [
      'Gold Rush Timber',
      'Sky Talon Jet',
      'Canyon Blaze',
      'Crimson Vortex',
      'Grand Columbia',
      'Skyfall Plunge',
      'Valley Star Spire',
      'Fiesta Swings',
      'Silicon Bay Wheel',
    ];
    const actualRideNames = CATALOG_LIST.filter((c) => c.category === 'ride').map((c) => c.name);
    expect(actualRideNames.sort()).toEqual(expectedRideNames.sort());
  });
});

// ============================================================================
// 7. Dynamic 24h EnvironmentManager Clock & Time-Varying NPC Crowd Scaling
// ============================================================================
describe('v2 #7 — Dynamic 24h Time Clock & Crowd Ratio Scaling', () => {
  it('progresses 24h time clock, varies targetGuestRatio by time of day, and dynamically scales NPCManager guest count', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    const tf = new TextureFactory();
    const { renderer } = createMockWebGLRenderer('Intel(R) Iris(R) Xe Graphics');

    const env = new EnvironmentManager(renderer, scene, camera, tf);

    // Starts with autoTimeCycle enabled around 16.4 (4:24 PM)
    expect(env.isAutoTimeCycle()).toBe(true);
    const clock0 = env.getTimeClock();
    expect(clock0.hour24).toBeGreaterThanOrEqual(16);
    expect(clock0.formattedTime).toMatch(/^\d{1,2}:\d{2}\s?(AM|PM)$/);
    expect(clock0.periodLabel.length).toBeGreaterThan(0);

    // Advancing frames progresses hour24 when autoCycle is true
    for (let i = 0; i < 40; i++) {
      env.update(0.1, i * 0.1);
    }
    const clockAfter = env.getTimeClock();
    expect(clockAfter.hour24).toBeGreaterThan(clock0.hour24);

    // Disabling autoTimeCycle freezes clock progression
    env.setAutoTimeCycle(false);
    expect(env.isAutoTimeCycle()).toBe(false);
    const frozenHour = env.getTimeClock().hour24;
    env.update(0.1, 10.0);
    expect(env.getTimeClock().hour24).toBeCloseTo(frozenHour, 5);

    // Verify targetGuestRatio varies across Peak Day vs Golden Hour vs Neon Night
    env.setTimeOfDay('day');
    const dayClock = env.getTimeClock();
    env.setTimeOfDay('golden');
    const goldenClock = env.getTimeClock();
    env.setTimeOfDay('night');
    const nightClock = env.getTimeClock();

    expect(dayClock.targetGuestRatio).toBeGreaterThan(nightClock.targetGuestRatio);
    expect(goldenClock.targetGuestRatio).toBeGreaterThan(nightClock.targetGuestRatio);
    expect(dayClock.targetGuestRatio).toBeGreaterThanOrEqual(0.85);
    expect(nightClock.targetGuestRatio).toBeLessThanOrEqual(0.6);

    // NPCManager dynamically scales active guest count with setTargetGuestRatio
    const parkScene = new THREE.Scene();
    const grid = new ParkGrid(parkScene, tf);
    grid.loadLayout(createStarterParkLayout());
    const npc = new NPCManager(parkScene, grid);
    npc.initCrowd(50);
    npc.syncStaffWithBuildings();

    const peakCount = npc.getGuestCount();
    expect(peakCount).toBe(50);

    npc.setTargetGuestRatio(0.35);
    expect(npc.getTargetGuestRatio()).toBeCloseTo(0.35, 2);
    // Step simulation so pooled guests walk out / deactivate toward target ratio
    for (let i = 0; i < 400; i++) {
      npc.update(0.1, i * 0.1, () => {});
    }
    const nightCount = npc.getGuestCount();
    expect(nightCount).toBeLessThan(peakCount);

    // Scale back up to peak day
    npc.setTargetGuestRatio(1.0);
    for (let i = 0; i < 400; i++) {
      npc.update(0.1, 40 + i * 0.1, () => {});
    }
    expect(npc.getGuestCount()).toBeGreaterThan(nightCount);

    npc.dispose();
    env.dispose();
    tf.dispose();
  });
});

// ============================================================================
// 8. All 12 PRIZE_CATALOG Prizes & Visual 3D CharacterRig Wearables
// ============================================================================
describe('v2 #8 — All 12 Carnival Prizes & 3D CharacterRig Wearable Meshes', () => {
  it('defines all 12 prizes and attaches visible 3D wearable meshes for every prize on CharacterRig', () => {
    expect(PRIZE_CATALOG.length).toBe(12);
    const expectedIds: WearablePrizeId[] = [
      'neon_shades',
      'star_balloon',
      'party_hat',
      'camera_strap',
      'plush_bear',
      'plush_dino',
      'cotton_crown',
      'speed_sneakers',
      'retro_headphones',
      'vip_cape',
      'golden_crown',
      'express_charm',
    ];
    expect(PRIZE_CATALOG.map((p) => p.id)).toEqual(expectedIds);

    const rig = new CharacterRig({ role: 'player' });
    const getVisibleMeshIds = (rootObj: THREE.Object3D): Set<string> => {
      const ids = new Set<string>();
      const walk = (obj: THREE.Object3D) => {
        if (!obj.visible) return;
        if (obj instanceof THREE.Mesh) ids.add(obj.uuid);
        for (const child of obj.children) walk(child);
      };
      walk(rootObj);
      return ids;
    };

    const baseVisible = getVisibleMeshIds(rig.group);
    for (const prizeId of expectedIds) {
      rig.setEquippedPrizes([prizeId]);
      const withPrize = getVisibleMeshIds(rig.group);
      const newlyVisible = Array.from(withPrize).filter((id) => !baseVisible.has(id));
      expect(
        newlyVisible.length,
        `Expected newly visible 3D mesh(es) attached for prize ${prizeId}`
      ).toBeGreaterThan(0);
      expect(() => rig.animate(0.016, 4.5, 2.0, 'walk')).not.toThrow();
    }

    // Equip all 12 simultaneously without conflict
    rig.setEquippedPrizes(expectedIds);
    const allVisible = getVisibleMeshIds(rig.group);
    expect(allVisible.size).toBeGreaterThan(baseVisible.size + 12);
    expect(() => rig.animate(0.016, 7.5, 3.0, 'run')).not.toThrow();

    // Clearing removes wearables cleanly back to base visible meshes
    rig.setEquippedPrizes([]);
    expect(getVisibleMeshIds(rig.group)).toEqual(baseVisible);
    rig.dispose();
  });
});

// ============================================================================
// 9. 20% Prize Trade-Back Math & Prize Shop UI
// ============================================================================
describe('v2 #9 — 20% Prize Trade-Back Math & Grand Prize Exchange UI', () => {
  it('calculates 20% refunds accurately and renders working Trade Back buttons for owned prizes', () => {
    expect(PRIZE_TRADEBACK_RATIO).toBe(0.2);

    for (const prize of PRIZE_CATALOG) {
      const refund = Math.max(1, Math.round(prize.ticketCost * PRIZE_TRADEBACK_RATIO));
      expect(refund).toBeGreaterThanOrEqual(8);
      expect(refund).toBeLessThan(prize.ticketCost);
    }

    const root = document.createElement('div');
    document.body.appendChild(root);
    const ui = new UIManager(root, createStubUICallbacks());

    const onBuyOrToggle = vi.fn();
    const onTradeBack = vi.fn();
    const onClose = vi.fn();

    // Open Prize Shop with 2 owned prizes & 3/8 backpack slots used
    ui.openPrizeShop(
      120,
      ['neon_shades', 'vip_cape'],
      ['neon_shades'],
      onBuyOrToggle,
      onClose,
      3,
      MAX_BACKPACK_SLOTS,
      onTradeBack
    );

    expect(root.querySelectorAll('.tpw-prize-card').length).toBe(12);
    expect(root.querySelector('[data-prize-bag]')?.textContent).toBe('3/8');

    const vipIdx = PRIZE_CATALOG.findIndex((p) => p.id === 'vip_cape');
    const expectedRefund = Math.max(
      1,
      Math.round(PRIZE_CATALOG[vipIdx].ticketCost * PRIZE_TRADEBACK_RATIO)
    );
    const tradeBtn = root.querySelector<HTMLButtonElement>(`[data-tradeback-idx="${vipIdx}"]`)!;
    expect(tradeBtn).not.toBeNull();
    expect(tradeBtn.textContent).toContain(`+${expectedRefund}`);

    tradeBtn.click();
    expect(onTradeBack).toHaveBeenCalledWith(PRIZE_CATALOG[vipIdx]);
    // Backpack counter drops from 3/8 to 2/8 and tickets increase by refund (120 + 30 = 150)
    expect(root.querySelector('[data-prize-bag]')?.textContent).toBe('2/8');
    expect(root.querySelector('.tpw-prize-modal .tpw-gold')?.textContent).toContain(
      String(120 + expectedRefund)
    );

    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();
    expect(onClose).toHaveBeenCalledTimes(1);
    root.remove();
  });
});

// ============================================================================
// 10. All 4 Themed Park Zones Partitioning & Starter Park Placement
// ============================================================================
describe('v2 #10 — All 4 Themed Park Zones Partitioning & Starter Placement', () => {
  it('cleanly partitions every 32x32 grid cell into one of 4 zones and places starter attractions across all 4 zones', () => {
    expect(PARK_ZONE_LIST.length).toBe(4);
    const validZoneIds = new Set<ParkZoneId>([
      'celebration_plaza',
      'thrill_zone',
      'family_zone',
      'midway_boardwalk',
    ]);

    const cellCounts: Record<ParkZoneId, number> = {
      celebration_plaza: 0,
      thrill_zone: 0,
      family_zone: 0,
      midway_boardwalk: 0,
    };

    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const z = getZoneAtGrid(gx, gz);
        expect(validZoneIds.has(z)).toBe(true);
        cellCounts[z] += 1;

        const world = gridToWorldCenter(gx, gz, 1, 1);
        expect(getZoneAtWorld(world.x, world.z)).toBe(z);
      }
    }

    // All 4 zones cover significant territory and sum to 32*32 = 1024
    const total = Object.values(cellCounts).reduce((a, b) => a + b, 0);
    expect(total).toBe(GRID_SIZE * GRID_SIZE);
    for (const id of validZoneIds) {
      expect(cellCounts[id]).toBeGreaterThan(80);
      expect(PARK_ZONES[id].accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    }

    // Player spawn (0, 44) lands in Celebration Plaza
    expect(getZoneAtWorld(0, 44)).toBe('celebration_plaza');

    // Starter park has non-path attractions/buildings represented across all 4 zones
    const starter = createStarterParkLayout();
    const zonesRepresented = new Set<ParkZoneId>();
    for (const b of starter) {
      const meta = CATALOG[b.typeId];
      if (meta.category === 'path') continue;
      zonesRepresented.add(getZoneAtGrid(b.gx, b.gz));
    }
    expect(zonesRepresented.size).toBe(4);
  });
});

// ============================================================================
// 11. Mobile TouchControls, BuildCameraController & PlayController Touch APIs
// ============================================================================
describe('v2 #11 — Mobile TouchControls, Build Touch Gestures & Virtual Play Controls', () => {
  let root: HTMLDivElement;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });

  it('operates TouchControls Play/Build layers, thumbstick, look pad, and contextual buttons', () => {
    const tcbs: TouchControlsCallbacks = {
      onMoveInput: vi.fn(),
      onLookDelta: vi.fn(),
      onJump: vi.fn(),
      onSprintToggle: vi.fn(),
      onInteract: vi.fn(),
      onEat: vi.fn(),
      onOpenBackpack: vi.fn(),
      onOpenParkGuide: vi.fn(),
      onToggleRideCamera: vi.fn(),
      onExitRide: vi.fn(),
      onRotateBuild: vi.fn(),
      onTopDownPreset: vi.fn(),
      onResetCamera: vi.fn(),
    };

    const tc = new TouchControls(root, tcbs);
    tc.setForceVisible(true);
    tc.setMode('play');

    const playLayer = root.querySelector('.tpw-touch-play')!;
    const buildLayer = root.querySelector('.tpw-touch-build')!;
    expect(playLayer.classList.contains('is-hidden')).toBe(false);
    expect(buildLayer.classList.contains('is-hidden')).toBe(true);

    // Thumbstick analog drag -> emits normalized x/z and resets to (0, 0) on release
    const stickZone = root.querySelector<HTMLElement>('.tpw-touch-stick-zone')!;
    stickZone.getBoundingClientRect = () => ({
      x: 16,
      y: 400,
      left: 16,
      top: 400,
      right: 164,
      bottom: 548,
      width: 148,
      height: 148,
      toJSON: () => ({}),
    });
    stickZone.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: 90,
        clientY: 474,
        bubbles: true,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: 90,
        clientY: 428, // drag straight up -> +Z forward
        bubbles: true,
      })
    );
    expect(tcbs.onMoveInput).toHaveBeenLastCalledWith(0, 1);
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: 90,
        clientY: 428,
        bubbles: true,
      })
    );
    expect(tcbs.onMoveInput).toHaveBeenLastCalledWith(0, 0);

    // Look pad swipe -> emits dx/dy
    const lookPad = root.querySelector<HTMLElement>('.tpw-touch-lookpad')!;
    lookPad.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: 500,
        clientY: 300,
        bubbles: true,
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: 530,
        clientY: 285,
        bubbles: true,
      })
    );
    expect(tcbs.onLookDelta).toHaveBeenCalledWith(30, -15);
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: 530,
        clientY: 285,
        bubbles: true,
      })
    );

    // Contextual Play actions & Eat visibility
    tc.updatePlayContext(
      {
        kind: 'ride',
        id: 'r1',
        label: 'Board Gold Rush Timber',
        sublabel: 'Thrill 10/10',
        position: new THREE.Vector3(),
      },
      false,
      true
    );
    expect(root.querySelector('[data-action="eat"]')?.classList.contains('is-hidden')).toBe(false);
    expect(root.querySelector('[data-action="interact"]')?.classList.contains('is-ready')).toBe(
      true
    );

    root.querySelector<HTMLButtonElement>('[data-action="interact"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="jump"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="sprint"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="eat"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="bag"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="map"]')?.click();
    expect(tcbs.onInteract).toHaveBeenCalledTimes(1);
    expect(tcbs.onJump).toHaveBeenCalledTimes(1);
    expect(tcbs.onSprintToggle).toHaveBeenCalledWith(true);
    expect(tcbs.onEat).toHaveBeenCalledTimes(1);
    expect(tcbs.onOpenBackpack).toHaveBeenCalledTimes(1);
    expect(tcbs.onOpenParkGuide).toHaveBeenCalledTimes(1);

    // Riding cluster swap
    tc.updatePlayContext(null, true, false);
    expect(root.querySelector('.tpw-touch-riding')?.classList.contains('is-hidden')).toBe(false);
    root.querySelector<HTMLButtonElement>('[data-action="ride-camera"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="exit-ride"]')?.click();
    expect(tcbs.onToggleRideCamera).toHaveBeenCalledTimes(1);
    expect(tcbs.onExitRide).toHaveBeenCalledTimes(1);

    // Build Mode layer & pills
    tc.setMode('build');
    expect(buildLayer.classList.contains('is-hidden')).toBe(false);
    expect(playLayer.classList.contains('is-hidden')).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-action="rotate"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="topdown"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="reset-cam"]')?.click();
    expect(tcbs.onRotateBuild).toHaveBeenCalledTimes(1);
    expect(tcbs.onTopDownPreset).toHaveBeenCalledTimes(1);
    expect(tcbs.onResetCamera).toHaveBeenCalledTimes(1);

    tc.dispose();
    root.remove();
  });

  it('supports PlayController virtual move/look/jump and BuildCameraController setAllowSingleFingerPan', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    const canvas = createMockCanvas();
    const tf = new TextureFactory();
    const grid = new ParkGrid(scene, tf);
    grid.loadLayout(createStarterParkLayout());

    // PlayController virtual inputs
    const play = new PlayController(scene, camera, canvas);
    play.setActive(true);
    const startPos = play.getPosition().clone();
    const startYaw = play.getCameraYaw();

    play.applyTouchLook(60, -10);
    expect(play.getCameraYaw()).not.toBeCloseTo(startYaw, 3);

    play.setVirtualMoveInput(0, 1);
    play.setVirtualSprint(true);
    play.triggerJump();
    for (let i = 0; i < 30; i++) {
      play.update(1 / 60, i / 60, grid);
    }
    expect(play.getPosition().distanceTo(startPos)).toBeGreaterThan(1.2);
    play.setVirtualMoveInput(0, 0);
    play.setVirtualSprint(false);

    // BuildCameraController single-finger pan toggle & touch gestures
    const buildCam = new BuildCameraController(camera, canvas);
    buildCam.setActive(true);
    buildCam.setAllowSingleFingerPan(false);

    const makeTouchEvent = (type: string, touches: Array<{ clientX: number; clientY: number }>) => {
      const evt = new Event(type, { cancelable: true, bubbles: true });
      Object.defineProperty(evt, 'touches', { value: touches });
      return evt;
    };

    const beforeBlocked = buildCam.getState();
    canvas.dispatchEvent(makeTouchEvent('touchstart', [{ clientX: 400, clientY: 300 }]));
    canvas.dispatchEvent(makeTouchEvent('touchmove', [{ clientX: 520, clientY: 360 }]));
    canvas.dispatchEvent(makeTouchEvent('touchend', []));
    for (let i = 0; i < 20; i++) buildCam.update(1 / 60);
    expect(buildCam.getState().x).toBeCloseTo(beforeBlocked.x, 2);

    // Enable 1-finger pan -> panning changes X/Z
    buildCam.setAllowSingleFingerPan(true);
    canvas.dispatchEvent(makeTouchEvent('touchstart', [{ clientX: 400, clientY: 300 }]));
    canvas.dispatchEvent(makeTouchEvent('touchmove', [{ clientX: 560, clientY: 380 }]));
    canvas.dispatchEvent(makeTouchEvent('touchend', []));
    for (let i = 0; i < 30; i++) buildCam.update(1 / 60);
    expect(Math.hypot(buildCam.getState().x - beforeBlocked.x, buildCam.getState().z - beforeBlocked.z)).toBeGreaterThan(1);

    // 2-finger pinch zoom -> changes altitude Y
    const beforePinchY = buildCam.getState().y;
    canvas.dispatchEvent(
      makeTouchEvent('touchstart', [
        { clientX: 300, clientY: 300 },
        { clientX: 500, clientY: 300 },
      ])
    );
    canvas.dispatchEvent(
      makeTouchEvent('touchmove', [
        { clientX: 220, clientY: 300 },
        { clientX: 580, clientY: 300 },
      ])
    );
    canvas.dispatchEvent(makeTouchEvent('touchend', []));
    for (let i = 0; i < 30; i++) buildCam.update(1 / 60);
    expect(buildCam.getState().y).toBeLessThan(beforePinchY);

    buildCam.dispose();
    play.dispose();
    tf.dispose();
    root.remove();
  });
});

// ============================================================================
// 12. Build Mode 5-Step Tutorial UI
// ============================================================================
describe('v2 #12 — Build Mode 5-Step Tutorial UI', () => {
  it('renders 5 tutorial steps with progress bar, checkmarks, and Skip/Next/Replay callbacks', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubUICallbacks();
    const ui = new UIManager(root, cbs);
    ui.setUserRole('admin');
    ui.setMode('build');

    const steps: BuildTutorialStep[] = [
      { id: 'camera', title: 'Explore 6-Axis Camera', instruction: 'Pan or zoom the view.', completed: true },
      { id: 'path', title: 'Lay a Park Path', instruction: 'Place a path tile.', completed: true },
      { id: 'build', title: 'Build an Attraction', instruction: 'Place any ride or stall.', completed: false },
      { id: 'staff', title: 'Hire Park Staff', instruction: 'Hire a mechanic or janitor.', completed: false },
      { id: 'play', title: 'Walk & Play Mode', instruction: 'Press Tab to explore.', completed: false },
    ];

    ui.updateBuildTutorial(steps, true);
    const card = root.querySelector('.tpw-tutorial-card')!;
    expect(card.classList.contains('is-hidden')).toBe(false);
    expect(card.querySelector('.tpw-tut-progress-lbl')?.textContent).toBe('Step 3 of 5');
    expect((card.querySelector<HTMLElement>('.tpw-tut-bar-fill')?.style.width)).toBe('40%');
    expect(card.querySelectorAll('.tpw-tut-step.is-done').length).toBe(2);
    expect(card.querySelectorAll('.tpw-tut-step.is-active').length).toBe(1);

    // Trigger Next, Skip, and Replay callbacks
    card.querySelector<HTMLButtonElement>('[data-tutorial-action="next"]')?.click();
    card.querySelector<HTMLButtonElement>('[data-tutorial-action="skip"]')?.click();
    card.querySelector<HTMLButtonElement>('[data-tutorial-action="restart"]')?.click();
    expect(cbs.onTutorialAction).toHaveBeenNthCalledWith(1, 'next');
    expect(cbs.onTutorialAction).toHaveBeenNthCalledWith(2, 'skip');
    expect(cbs.onTutorialAction).toHaveBeenNthCalledWith(3, 'restart');

    // Completing all 5 steps displays completion banner
    const allDone = steps.map((s) => ({ ...s, completed: true }));
    ui.updateBuildTutorial(allDone, true);
    expect(card.querySelector('.tpw-tut-progress-lbl')?.textContent).toContain('All 5 Steps Complete');
    expect(card.querySelector<HTMLElement>('.tpw-tut-bar-fill')?.style.width).toBe('100%');

    // Hiding tutorial hides the card
    ui.updateBuildTutorial(allDone, false);
    expect(card.classList.contains('is-hidden')).toBe(true);
    root.remove();
  });
});

// ============================================================================
// 13. Laptop Performance Optimizations & Standalone Bundle Verification
// ============================================================================
describe('v2 #13 — Laptop Performance Modes, Shadow/LOD Culling & Standalone HTML Bundles', () => {
  it('supports perf/high/ultra EnvironmentManager modes, integrated GPU default, direct perf rendering, and adaptive FPS guard', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 1280 / 720, 0.15, 600);
    const tf = new TextureFactory();

    // Integrated laptop GPU defaults to 'high' instead of 'ultra'
    const { renderer, renderSpy } = createMockWebGLRenderer('Intel(R) Iris(R) Xe Graphics');
    const env = new EnvironmentManager(renderer, scene, camera, tf);
    expect(env.getQuality()).toBe('high');

    // Switching across all 3 tiers works cleanly
    env.setQuality('ultra');
    expect(env.getQuality()).toBe('ultra');

    env.setQuality('perf');
    expect(env.getQuality()).toBe('perf');
    renderSpy.mockClear();
    env.render();
    // 'perf' bypasses EffectComposer and calls renderer.render(scene, camera) directly
    expect(renderSpy).toHaveBeenCalledWith(scene, camera);

    // Real-time Adaptive FPS Guard: sustained ~20 FPS (dt=0.05) steps 'ultra' -> 'high'
    const autoChanged = vi.fn();
    env.onQualityAutoChanged = autoChanged;
    env.setQuality('ultra');
    let elapsed = 3.0;
    for (let i = 0; i < 160; i++) {
      elapsed += 0.05;
      env.update(0.05, elapsed);
    }
    expect(autoChanged).toHaveBeenCalled();
    expect(env.getQuality()).not.toBe('ultra');

    env.dispose();
    tf.dispose();
  });

  it('toggles CharacterRig.setCastShadow and runs NPCManager.setCameraPosition distance LOD cleanly', () => {
    const rig = new CharacterRig({ role: 'guest' });
    const countShadowCasters = (root: THREE.Object3D): number => {
      let n = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.castShadow) n++;
      });
      return n;
    };

    const initialCasters = countShadowCasters(rig.group);
    expect(initialCasters).toBeGreaterThan(0);

    rig.setCastShadow(false);
    expect(countShadowCasters(rig.group)).toBe(0);

    rig.setCastShadow(true);
    expect(countShadowCasters(rig.group)).toBe(initialCasters);
    rig.dispose();

    // NPCManager camera-distance LOD shadow culling (> 28m) & animation throttling (> 42m)
    const scene = new THREE.Scene();
    const tf = new TextureFactory();
    const grid = new ParkGrid(scene, tf);
    grid.loadLayout(createStarterParkLayout());
    const npc = new NPCManager(scene, grid);
    npc.initCrowd(30);
    npc.syncStaffWithBuildings();

    // Move camera very far away -> all NPCs > 28m should have shadows disabled
    npc.setCameraPosition(new THREE.Vector3(300, 50, 300));
    npc.update(0.016, 1.0, () => {});
    npc.update(0.016, 1.016, () => {});
    npc.update(0.016, 1.032, () => {});

    // Move camera back into park center -> nearby NPCs re-enable shadows cleanly
    npc.setCameraPosition(new THREE.Vector3(0, 6, 44));
    expect(() => {
      for (let i = 0; i < 6; i++) {
        npc.update(0.016, 2.0 + i * 0.016, () => {});
      }
    }).not.toThrow();

    npc.dispose();
    tf.dispose();
  });

  it('verifies both ThemeParkWorld.html and docs/index.html exist, match, and parse with zero syntax errors', () => {
    const rootHtmlPath = path.resolve(import.meta.dirname, '..', 'ThemeParkWorld.html');
    const docsHtmlPath = path.resolve(import.meta.dirname, '..', 'docs', 'index.html');

    expect(fs.existsSync(rootHtmlPath)).toBe(true);
    expect(fs.existsSync(docsHtmlPath)).toBe(true);

    const rootHtml = fs.readFileSync(rootHtmlPath, 'utf8');
    const docsHtml = fs.readFileSync(docsHtmlPath, 'utf8');
    expect(docsHtml).toBe(rootHtml);
    expect(rootHtml).not.toContain('href="/assets/');
    expect(rootHtml).not.toContain('src="/assets/');

    const match = rootHtml.match(/<script>\n([\s\S]*?)\n    <\/script>/);
    expect(match).not.toBeNull();
    expect(() => new Function(match![1])).not.toThrow();
  });
});
