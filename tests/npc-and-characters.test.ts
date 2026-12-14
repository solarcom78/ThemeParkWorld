import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CharacterAnimMode,
  CharacterRig,
  CharacterRole,
} from '../src/entities/CharacterMesh';
import { NPCManager } from '../src/entities/NPCManager';
import { TextureFactory } from '../src/engine/TextureFactory';
import { ParkGrid } from '../src/world/ParkGrid';
import { createStarterParkLayout } from '../src/config/starterPark';
import { HeldItemType, WearablePrizeId } from '../src/types';

describe('CharacterRig (Articulated 3D Avatar & Accessories)', () => {
  it('constructs all roles and animates smoothly across all 9 modes', () => {
    const roles: CharacterRole[] = [
      'player',
      'guest',
      'mechanic',
      'janitor',
      'vendor',
      'mascot',
    ];
    const animModes: CharacterAnimMode[] = [
      'idle',
      'walk',
      'run',
      'jump',
      'sit',
      'wave',
      'work',
      'dance',
      'eat',
    ];

    for (const role of roles) {
      const rig = new CharacterRig({ role });
      expect(rig.group).toBeInstanceOf(THREE.Group);
      expect(rig.group.children.length).toBeGreaterThan(0);

      for (const mode of animModes) {
        expect(() => rig.animate(0.016, mode === 'run' ? 8 : 3, 2.5, mode)).not.toThrow();
      }
      rig.dispose();
    }
  });

  it('equips and clears all held items and wearable carnival prizes', () => {
    const rig = new CharacterRig({ role: 'player' });
    const items: HeldItemType[] = [
      'burger',
      'fries',
      'icecream',
      'churro',
      'smoothie',
      'balloon',
      'none',
    ];
    for (const item of items) {
      expect(() => rig.setHeldItem(item)).not.toThrow();
    }

    const allPrizes: WearablePrizeId[] = [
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
    expect(() => rig.setEquippedPrizes(allPrizes)).not.toThrow();
    expect(() => rig.animate(0.016, 6.0, 2.5, 'run')).not.toThrow();
    expect(() => rig.setEquippedPrizes([])).not.toThrow();
    rig.dispose();
  });
});

describe('NPCManager (Customers, Vendors, Mechanics, Janitors, Mascots)', () => {
  it('populates guests and syncs vendors with all placed food/carnival booths', () => {
    const scene = new THREE.Scene();
    const tf = new TextureFactory();
    const grid = new ParkGrid(scene, tf);
    grid.loadLayout(createStarterParkLayout());

    const npc = new NPCManager(scene, grid);
    npc.initCrowd(40);
    npc.syncStaffWithBuildings();

    expect(npc.getGuestCount()).toBe(40);
    const staff = npc.getStaffCounts();
    // Starter park has 3 food stalls + 4 carnival/prize booths = 7 vendors
    expect(staff.vendors).toBe(7);
    expect(staff.mechanics).toBeGreaterThanOrEqual(3);
    expect(staff.janitors).toBeGreaterThanOrEqual(3);
    expect(staff.mascots).toBeGreaterThanOrEqual(2);

    // Hiring increases counts cleanly
    expect(npc.hireStaff('mechanic')).toBe(true);
    expect(npc.hireStaff('janitor')).toBe(true);
    expect(npc.hireStaff('mascot')).toBe(true);
    expect(npc.getStaffCounts().mechanics).toBe(staff.mechanics + 1);
    expect(npc.getStaffCounts().janitors).toBe(staff.janitors + 1);
    expect(npc.getStaffCounts().mascots).toBe(staff.mascots + 1);

    // Minimap blips cover guests + all staff
    const blips = npc.getMinimapBlips();
    const expectedTotal =
      npc.getGuestCount() +
      npc.getStaffCounts().vendors +
      npc.getStaffCounts().mechanics +
      npc.getStaffCounts().janitors +
      npc.getStaffCounts().mascots;
    expect(blips.length).toBe(expectedTotal);

    // Run simulation frames and ensure metrics remain valid & finite
    let revenueTotal = 0;
    for (let i = 0; i < 180; i++) {
      npc.update(0.05, i * 0.05, (amt) => {
        revenueTotal += amt;
      });
    }
    expect(revenueTotal).toBeGreaterThanOrEqual(0);
    expect(npc.getHappiness()).toBeGreaterThanOrEqual(0);
    expect(npc.getHappiness()).toBeLessThanOrEqual(100);
    expect(npc.getCleanliness()).toBeGreaterThanOrEqual(0);
    expect(npc.getCleanliness()).toBeLessThanOrEqual(100);

    // Find nearby interactive NPC using first blip location
    const first = blips[0];
    const found = npc.findNearestInteractiveNPC(new THREE.Vector3(first.x, 0, first.z), 5);
    expect(found).not.toBeNull();
    expect(found!.name.length).toBeGreaterThan(0);
    expect(found!.dialogue.length).toBeGreaterThan(0);

    npc.dispose();
    tf.dispose();
  });
});
