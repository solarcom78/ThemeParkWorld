import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/audio/SoundEngine';
import { CarnivalGameController } from '../src/minigames/CarnivalGames';
import { UIManager, UICallbacks } from '../src/ui/UIManager';
import { CATALOG, PRIZE_CATALOG } from '../src/config/catalog';
import { TextureFactory } from '../src/engine/TextureFactory';
import { ParkGrid } from '../src/world/ParkGrid';
import { createStarterParkLayout } from '../src/config/starterPark';

function createStubCallbacks(): UICallbacks {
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
  };
}

describe('SoundEngine', () => {
  it('safely handles mute state and procedural SFX calls in headless environments', () => {
    const sound = new SoundEngine();
    expect(sound.isMuted()).toBe(false);
    sound.setMuted(true);
    expect(sound.isMuted()).toBe(true);
    sound.setMuted(false);

    expect(() => sound.unlock()).not.toThrow();
    expect(() => sound.playClick()).not.toThrow();
    expect(() => sound.playPlace()).not.toThrow();
    expect(() => sound.playDemolish()).not.toThrow();
    expect(() => sound.playCash()).not.toThrow();
    expect(() => sound.playTicketWin()).not.toThrow();
    expect(() => sound.playEat()).not.toThrow();
    expect(() => sound.playPop()).not.toThrow();
    expect(() => sound.playRingClink()).not.toThrow();
    expect(() => sound.playTargetHit()).not.toThrow();
    expect(() => sound.playRideStart()).not.toThrow();
    expect(() => sound.playModeSwitch()).not.toThrow();
  });
});

describe('CarnivalGameController (Ring Toss, Balloon Dart, Shooting Gallery)', () => {
  it('opens, mounts canvas overlay, and closes cleanly for all 3 mini-games', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const sound = new SoundEngine();
    const games = new CarnivalGameController(host);

    for (const type of ['ring_toss', 'balloon_dart', 'shooting_gallery'] as const) {
      const onComplete = vi.fn();
      const onClose = vi.fn();
      games.open(type, sound, onComplete, onClose);
      expect(games.isOpen()).toBe(true);
      expect(host.querySelector('canvas')).not.toBeNull();

      games.close();
      expect(games.isOpen()).toBe(false);
      expect(onClose).toHaveBeenCalledTimes(1);
    }
    host.remove();
  });
});

describe('UIManager (Build Mode HUD, Play Mode GTA HUD, Modals & Radar)', () => {
  it('mounts HUD layers, toggles modes, updates economy & 6-axis telemetry, and opens modals', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const cbs = createStubCallbacks();
    const ui = new UIManager(root, cbs);

    // Mode switching
    ui.setMode('build');
    expect(root.querySelector('.tpw-build-hud')?.classList.contains('is-hidden')).toBe(false);
    expect(root.querySelector('.tpw-play-hud')?.classList.contains('is-hidden')).toBe(true);

    ui.setMode('play');
    expect(root.querySelector('.tpw-build-hud')?.classList.contains('is-hidden')).toBe(true);
    expect(root.querySelector('.tpw-play-hud')?.classList.contains('is-hidden')).toBe(false);

    // Economy & 6-Axis readouts
    ui.updateEconomy({
      parkCash: 22450,
      playerCash: 195,
      tickets: 60,
      parkRating: 4.8,
      guestCount: 72,
      happiness: 91,
      cleanliness: 95,
      incomePerMin: 420,
      staffCounts: { mechanics: 3, janitors: 3, vendors: 7, mascots: 2 },
    });
    expect(root.querySelector('[data-eco="cash"]')?.textContent).toBe('$22,450');
    expect(root.querySelector('[data-play="tickets"]')?.textContent).toBe('60');

    ui.updateSixAxis({ x: 10, y: 48, z: -6, yawDeg: 35, pitchDeg: 72, rollDeg: -12 });
    expect(root.querySelector('[data-axis-val="rollDeg"]')?.textContent).toBe('-12°');

    // Food Menu modal
    const onOrder = vi.fn();
    const onCloseFood = vi.fn();
    ui.openFoodMenu('Vice Burger & Fries', CATALOG.burger_stall.foodMenu!, 100, onOrder, onCloseFood);
    expect(ui.isModalOpen()).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-order-idx="0"]')?.click();
    expect(onOrder).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();
    expect(ui.isModalOpen()).toBe(false);
    expect(onCloseFood).toHaveBeenCalledTimes(1);

    // Prize Shop modal
    const onPrize = vi.fn();
    const onClosePrize = vi.fn();
    ui.openPrizeShop(200, [], [], onPrize, onClosePrize);
    expect(ui.isModalOpen()).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-prize-idx="0"]')?.click();
    expect(onPrize).toHaveBeenCalledWith(PRIZE_CATALOG[0]);
    root.querySelector<HTMLButtonElement>('.tpw-modal-close')?.click();
    expect(ui.isModalOpen()).toBe(false);

    // Park Guide fast-travel modal + Minimap update
    const scene = new THREE.Scene();
    const tf = new TextureFactory();
    const grid = new ParkGrid(scene, tf);
    grid.loadLayout(createStarterParkLayout());

    expect(() =>
      ui.updateMinimap(new THREE.Vector3(0, 0, 44), Math.PI, grid.getAllBuildings(), [
        { x: 2, z: 40, role: 'guest' },
        { x: -2, z: 38, role: 'mascot' },
      ])
    ).not.toThrow();

    const onVisit = vi.fn();
    const onCloseGuide = vi.fn();
    ui.openParkGuide(grid.getAllBuildings(), onVisit, onCloseGuide);
    expect(ui.isModalOpen()).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-go-idx="0"]')?.click();
    expect(onVisit).toHaveBeenCalledTimes(1);
    expect(ui.isModalOpen()).toBe(false);

    // Quality tier switching (3 tiers: perf, high, ultra)
    ui.setQuality('perf');
    expect(root.querySelector('[data-quality="perf"]')?.classList.contains('is-active')).toBe(true);
    ui.setQuality('high');
    expect(root.querySelector('[data-quality="high"]')?.classList.contains('is-active')).toBe(true);
    ui.setQuality('ultra');
    expect(root.querySelector('[data-quality="ultra"]')?.classList.contains('is-active')).toBe(true);

    // NPC Dialogue & Toasts
    ui.showNPCDialogue('Sunny Bear', 'mascot', 'Welcome to Golden Valley Park!');
    expect(root.querySelector('.tpw-npc-dialogue')?.classList.contains('is-hidden')).toBe(false);
    ui.showToast('Test Toast', 'gold');
    expect(root.querySelectorAll('.tpw-toast').length).toBeGreaterThan(0);

    tf.dispose();
    root.remove();
  });
});

describe('Standalone ThemeParkWorld.html & docs/index.html Bundle Integrity', () => {
  it('exists, inlines CSS/JS without unreplaced /assets/ links, and parses cleanly', () => {
    const targets = [
      path.resolve(import.meta.dirname, '..', 'ThemeParkWorld.html'),
      path.resolve(import.meta.dirname, '..', 'docs', 'index.html'),
    ];

    for (const htmlPath of targets) {
      expect(fs.existsSync(htmlPath), `Missing standalone bundle: ${htmlPath}`).toBe(true);

      const html = fs.readFileSync(htmlPath, 'utf8');
      expect(html).not.toContain('href="/assets/');
      expect(html).not.toContain('src="/assets/');
      expect(html).toContain('<style>');
      expect(html).toContain('<script>');

      const scriptMatch = html.match(/<script>\n([\s\S]*?)\n    <\/script>/);
      expect(scriptMatch).not.toBeNull();
      const scriptBody = scriptMatch![1];
      expect(scriptBody).not.toContain('</body>');
      expect(() => new Function(scriptBody)).not.toThrow();
    }
  });
});
