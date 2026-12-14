import { describe, expect, it } from 'vitest';
import {
  CELL_SIZE,
  GRID_SIZE,
  PARK_HALF_SIZE,
  getRotatedFootprint,
  gridToWorldCenter,
  worldToGrid,
} from '../src/types';
import { CATALOG, CATALOG_LIST, PRIZE_CATALOG } from '../src/config/catalog';
import { createStarterParkLayout } from '../src/config/starterPark';

describe('Types & Grid Coordinate Math', () => {
  it('maintains consistent park dimensions', () => {
    expect(GRID_SIZE).toBe(32);
    expect(CELL_SIZE).toBe(4);
    expect(PARK_HALF_SIZE).toBe(64);
  });

  it('round-trips gridToWorldCenter and worldToGrid for every cell', () => {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const center = gridToWorldCenter(gx, gz, 1, 1);
        const back = worldToGrid(center.x, center.z);
        expect(back.gx).toBe(gx);
        expect(back.gz).toBe(gz);
      }
    }
  });

  it('computes rotated footprints accurately for all 4 quarter turns', () => {
    expect(getRotatedFootprint(6, 4, 0)).toEqual({ w: 6, d: 4 });
    expect(getRotatedFootprint(6, 4, 1)).toEqual({ w: 4, d: 6 });
    expect(getRotatedFootprint(6, 4, 2)).toEqual({ w: 6, d: 4 });
    expect(getRotatedFootprint(6, 4, 3)).toEqual({ w: 4, d: 6 });
  });
});

describe('Building, Food, and Prize Catalog Integrity', () => {
  it('defines all 23 catalog items with valid dimensions, costs, and metadata', () => {
    expect(CATALOG_LIST.length).toBe(23);
    for (const item of CATALOG_LIST) {
      expect(CATALOG[item.id]).toBe(item);
      expect(item.width).toBeGreaterThanOrEqual(1);
      expect(item.depth).toBeGreaterThanOrEqual(1);
      expect(item.cost).toBeGreaterThan(0);
      expect(item.upkeepPerMin).toBeGreaterThanOrEqual(0);
      expect(item.excitement).toBeGreaterThanOrEqual(1);
      expect(item.excitement).toBeLessThanOrEqual(10);
      expect(item.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(item.minimapColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('marks all 9 signature rides as rideable with trademark-safe names, ticket income, and themed zones', () => {
    const rides = CATALOG_LIST.filter((c) => c.category === 'ride');
    expect(rides.length).toBe(9);
    const forbiddenNames = new Set([
      'Gold Striker',
      'Flight Deck',
      'RailBlazer',
      'The Demon',
      'Carousel Columbia',
      'Drop Tower: Scream Zone',
      'Star Tower',
      'Great America',
    ]);
    for (const r of rides) {
      expect(r.isRideable).toBe(true);
      expect(r.ticketIncome).toBeGreaterThan(0);
      expect(r.zone).toBeDefined();
      expect(forbiddenNames.has(r.name)).toBe(false);
    }
  });

  it('equips every food stall with a vendor and valid orderable menu items', () => {
    const foodStalls = CATALOG_LIST.filter((c) => c.category === 'food');
    expect(foodStalls.length).toBe(3);
    for (const stall of foodStalls) {
      expect(stall.hasVendor).toBe(true);
      expect(stall.foodMenu && stall.foodMenu.length).toBeGreaterThanOrEqual(3);
      for (const dish of stall.foodMenu ?? []) {
        expect(dish.price).toBeGreaterThan(0);
        expect(dish.energyRestore).toBeGreaterThan(0);
        expect(dish.heldItem).not.toBe('none');
      }
    }
  });

  it('equips carnival booths with playable mini-games and prize booth with all 12 wearable prizes', () => {
    const carnival = CATALOG_LIST.filter((c) => c.category === 'carnival');
    expect(carnival.length).toBe(4);
    const games = carnival.filter((c) => c.carnivalGame);
    expect(games.map((g) => g.carnivalGame).sort()).toEqual([
      'balloon_dart',
      'ring_toss',
      'shooting_gallery',
    ]);
    const prizeBooths = carnival.filter((c) => c.isPrizeBooth);
    expect(prizeBooths.length).toBe(1);

    expect(PRIZE_CATALOG.length).toBe(12);
    const prizeIds = new Set(PRIZE_CATALOG.map((p) => p.id));
    expect(prizeIds.size).toBe(12);
    for (const prize of PRIZE_CATALOG) {
      expect(prize.ticketCost).toBeGreaterThan(0);
      expect(prize.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(prize.description.length).toBeGreaterThan(8);
    }
  });
});

describe('Starter Park Layout Invariants', () => {
  it('places all starter buildings strictly inside grid bounds with zero cell overlaps', () => {
    const layout = createStarterParkLayout();
    expect(layout.length).toBeGreaterThan(80);

    const occupied = new Map<string, string>();
    const uids = new Set<string>();

    for (const b of layout) {
      expect(uids.has(b.uid)).toBe(false);
      uids.add(b.uid);

      const meta = CATALOG[b.typeId];
      expect(meta).toBeDefined();
      const { w, d } = getRotatedFootprint(meta.width, meta.depth, b.rotation);

      for (let x = b.gx; x < b.gx + w; x++) {
        for (let z = b.gz; z < b.gz + d; z++) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThan(GRID_SIZE);
          expect(z).toBeGreaterThanOrEqual(0);
          expect(z).toBeLessThan(GRID_SIZE);
          const key = `${x},${z}`;
          expect(occupied.has(key), `Overlap at (${key}) between ${occupied.get(key)} and ${b.uid}`).toBe(false);
          occupied.set(key, b.uid);
        }
      }
    }

    // Confirm starter park includes all 9 Great America rides, 3 food stalls, 3 carnival games, prize booth & fountain
    const types = new Set(layout.map((b) => b.typeId));
    expect(types.has('gold_striker')).toBe(true);
    expect(types.has('flight_deck')).toBe(true);
    expect(types.has('railblazer')).toBe(true);
    expect(types.has('star_tower')).toBe(true);
    expect(types.has('roller_coaster')).toBe(true);
    expect(types.has('ferris_wheel')).toBe(true);
    expect(types.has('carousel')).toBe(true);
    expect(types.has('drop_tower')).toBe(true);
    expect(types.has('swing_ride')).toBe(true);
    expect(types.has('burger_stall')).toBe(true);
    expect(types.has('icecream_stall')).toBe(true);
    expect(types.has('juice_bar')).toBe(true);
    expect(types.has('ring_toss')).toBe(true);
    expect(types.has('balloon_dart')).toBe(true);
    expect(types.has('shooting_gallery')).toBe(true);
    expect(types.has('prize_booth')).toBe(true);
    expect(types.has('fountain')).toBe(true);
  });
});
