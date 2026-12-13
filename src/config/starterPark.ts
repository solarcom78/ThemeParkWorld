import { PlacedBuildingData } from '../types';

/**
 * Generates a vibrant, well-composed starter theme park on the 32x32 grid
 * with generous open plots around the perimeter so players can both explore
 * immediately in Play Mode and keep building/expanding in Build Mode.
 *
 * Grid orientation:
 * - South (Entrance) is +Z (gz = 28..31)
 * - North (Main Attractions) is -Z (gz = 4..10)
 * - Center Plaza is around gx = 15..16, gz = 16..17
 */
export function createStarterParkLayout(): PlacedBuildingData[] {
  const items: PlacedBuildingData[] = [];
  let seq = 1;
  const add = (
    typeId: PlacedBuildingData['typeId'],
    gx: number,
    gz: number,
    rotation: 0 | 1 | 2 | 3 = 0
  ) => {
    items.push({ uid: `starter_${seq++}`, typeId, gx, gz, rotation });
  };

  // Track occupied cells so path loops don't overlap buildings
  const occupied = new Set<string>();
  const mark = (gx: number, gz: number, w: number, d: number) => {
    for (let x = gx; x < gx + w; x++) {
      for (let z = gz; z < gz + d; z++) {
        occupied.add(`${x},${z}`);
      }
    }
  };
  const isFree = (gx: number, gz: number) => !occupied.has(`${gx},${gz}`);

  // 1. Hero Rides (placed first so paths neatly wrap around them)
  // Hyperion Coaster (6x4) in North-West vista
  add('roller_coaster', 7, 6, 0);
  mark(7, 6, 6, 4);

  // Sunset Ferris Wheel (4x3) in North-East skyline
  add('ferris_wheel', 19, 6, 0);
  mark(19, 6, 4, 3);

  // Starlight Carousel (3x3) on West Midway
  add('carousel', 8, 15, 1);
  mark(8, 15, 3, 3);

  // Sky Drop Tower (3x3) on East Midway
  add('drop_tower', 21, 15, 3);
  mark(21, 15, 3, 3);

  // Solar Wave Swinger (3x3) North Center
  add('swing_ride', 14, 7, 0);
  mark(14, 7, 3, 3);

  // 2. Central Grand Fountain (2x2) right in the heart of the plaza
  add('fountain', 15, 16, 0);
  mark(15, 16, 2, 2);

  // 3. Food Court Alley (West-South promenade facing east toward main boulevard)
  add('burger_stall', 11, 21, 1);
  mark(11, 21, 2, 2);

  add('icecream_stall', 11, 24, 1);
  mark(11, 24, 2, 2);

  add('juice_bar', 11, 12, 1);
  mark(11, 12, 2, 2);

  // 4. Carnival Midway Row (East-South promenade facing west toward main boulevard)
  add('ring_toss', 19, 21, 3);
  mark(19, 21, 2, 2);

  add('balloon_dart', 19, 24, 3);
  mark(19, 24, 2, 2);

  add('shooting_gallery', 19, 12, 3);
  mark(19, 12, 2, 2);

  // Prize Redemption Booth near the central plaza
  add('prize_booth', 19, 18, 3);
  mark(19, 18, 2, 2);

  // 5. Festive Midway Light Arch across main entrance boulevard
  add('arch_neon', 15, 27, 0);
  mark(15, 27, 2, 1);

  // 6. Paths & Plazas
  // Main South-to-North Entrance Boulevard (gx = 14..17, gz = 10..30)
  for (let gz = 10; gz <= 30; gz++) {
    for (let gx = 14; gx <= 17; gx++) {
      if (isFree(gx, gz)) {
        const isPlazaCore = gx >= 14 && gx <= 17 && gz >= 14 && gz <= 19;
        add(isPlazaCore ? 'path_neon_plaza' : 'path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // Central Plaza Ring (gx = 13..18, gz = 14..19)
  for (let gz = 14; gz <= 19; gz++) {
    for (let gx = 13; gx <= 18; gx++) {
      if (isFree(gx, gz)) {
        add('path_neon_plaza', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // Upper Attraction Promenade (gz = 10..11, gx = 8..23)
  for (let gz = 10; gz <= 11; gz++) {
    for (let gx = 8; gx <= 23; gx++) {
      if (isFree(gx, gz)) {
        add('path_boardwalk', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // Side connector paths to Carousel, Drop Tower, Food & Carnival fronts
  for (let gz = 12; gz <= 26; gz++) {
    for (const gx of [13, 18]) {
      if (isFree(gx, gz)) {
        add('path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }
  for (let gx = 11; gx <= 13; gx++) {
    for (const gz of [15, 16, 17, 18]) {
      if (isFree(gx, gz)) {
        add('path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }
  for (let gx = 18; gx <= 20; gx++) {
    for (const gz of [15, 16, 17]) {
      if (isFree(gx, gz)) {
        add('path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // Outer West & East scenic boardwalk connectors
  for (let gz = 10; gz <= 26; gz++) {
    for (const gx of [7, 24]) {
      if (isFree(gx, gz)) {
        add('path_boardwalk', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }
  // South cross-promenade linking west & east walkways
  for (let gx = 7; gx <= 24; gx++) {
    if (isFree(gx, 26)) {
      add('path_boardwalk', gx, 26, 0);
      mark(gx, 26, 1, 1);
    }
  }

  // 7. Lush Palm Groves & Benches/Streetlamps for high-end atmosphere
  const palmSpots: Array<[number, number]> = [
    [12, 28], [19, 28],
    [10, 27], [21, 27],
    [13, 29], [18, 29],
    [6, 10], [25, 10],
    [6, 16], [25, 16],
    [6, 22], [25, 22],
    [13, 8], [18, 8],
    [10, 19], [22, 19],
    [9, 24], [22, 24],
  ];
  for (const [gx, gz] of palmSpots) {
    if (isFree(gx, gz)) {
      add('palm_grove', gx, gz, ((gx + gz) % 4) as 0 | 1 | 2 | 3);
      mark(gx, gz, 1, 1);
    }
  }

  const benchSpots: Array<[number, number, 0 | 1 | 2 | 3]> = [
    [12, 19, 1],
    [12, 14, 1],
    [18, 28, 3],
    [13, 28, 1],
    [10, 12, 0],
    [22, 12, 0],
  ];
  for (const [gx, gz, rot] of benchSpots) {
    if (isFree(gx, gz)) {
      add('bench_lamp', gx, gz, rot);
      mark(gx, gz, 1, 1);
    }
  }

  return items;
}
