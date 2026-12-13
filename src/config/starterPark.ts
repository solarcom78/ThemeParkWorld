import { PlacedBuildingData } from '../types';

/**
 * Generates a starter park modeled after California's Great America (Santa Clara, CA):
 * - South Entrance Boulevard ("Celebration Plaza") opens directly to the Reflecting Fountain
 *   leading straight up to the iconic Double-Decker Carousel Columbia centerpiece.
 * - West Side: Gold Striker wooden coaster, Star Tower 360° observation spire,
 *   Flight Deck inverted coaster over its blue lagoon, and Celebration Swings.
 * - North & East ("Action Zone" & "County Fair"): Bay Area Wheel, RailBlazer single-rail
 *   canyon coaster, The Demon steel looping coaster, Drop Tower: Scream Zone,
 *   plus the full Food Court & Carnival Midway.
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

  const occupied = new Set<string>();
  const mark = (gx: number, gz: number, w: number, d: number) => {
    for (let x = gx; x < gx + w; x++) {
      for (let z = gz; z < gz + d; z++) {
        occupied.add(`${x},${z}`);
      }
    }
  };
  const isFree = (gx: number, gz: number) => !occupied.has(`${gx},${gz}`);

  // === 1. CELEBRATION PLAZA CENTERPIECE (Authentic Great America Entrance Vista) ===
  // Double-Decker Carousel Columbia (3x3) right at center stage facing South (+Z)
  add('carousel', 14, 15, 0);
  mark(14, 15, 3, 3);

  // Reflecting Pool Fountain (2x2) directly in front of Carousel Columbia
  add('fountain', 15, 21, 0);
  mark(15, 21, 2, 2);

  // Festive Entrance Light Arch across South Boulevard
  add('arch_neon', 15, 28, 0);
  mark(15, 28, 2, 1);

  // === 2. WEST WING (Gold Striker, Star Tower, Flight Deck, Celebration Swings) ===
  // Gold Striker Wooden Coaster (6x4) facing South onto West Midway (gz=20)
  add('gold_striker', 3, 16, 0);
  mark(3, 16, 6, 4);

  // Star Tower 360° Observation Spire (3x3) facing East onto Plaza connector (gx=12)
  add('star_tower', 9, 21, 1);
  mark(9, 21, 3, 3);

  // Flight Deck Inverted Coaster over Blue Lagoon (6x4) North-West facing South (gz=10)
  add('flight_deck', 3, 6, 0);
  mark(3, 6, 6, 4);

  // Celebration Swings (3x3) facing South onto Upper Promenade (gz=10)
  add('swing_ride', 10, 7, 0);
  mark(10, 7, 3, 3);

  // === 3. NORTH SKYLINE & EAST ACTION ZONE (Bay Area Wheel, RailBlazer, The Demon, Drop Tower) ===
  // Bay Area Wheel (4x3) framing the north skyline facing South (gz=9..10)
  add('ferris_wheel', 14, 6, 0);
  mark(14, 6, 4, 3);

  // RailBlazer Single-Rail Canyon Coaster (5x4) North-East facing South (gz=10)
  add('railblazer', 19, 6, 0);
  mark(19, 6, 5, 4);

  // The Demon Looping Steel Coaster (6x4) Far North-East facing South (gz=10)
  add('roller_coaster', 25, 6, 0);
  mark(25, 6, 6, 4);

  // Drop Tower: Scream Zone (3x3) East Midway facing West onto Action Zone walkway (gx=23)
  add('drop_tower', 24, 16, 3);
  mark(24, 16, 3, 3);

  // === 4. FOOD COURT STALLS ===
  add('burger_stall', 11, 25, 1); // Faces East onto main boulevard (gx=13)
  mark(11, 25, 2, 2);

  add('icecream_stall', 11, 12, 1); // Faces East near Carousel Columbia (gx=13)
  mark(11, 12, 2, 2);

  add('juice_bar', 5, 23, 0); // Faces South near Gold Striker & Star Tower (gz=25)
  mark(5, 23, 2, 2);

  // === 5. COUNTY FAIR CARNIVAL MIDWAY & PRIZE EXCHANGE ===
  add('ring_toss', 19, 25, 3); // Faces West onto main boulevard (gx=18)
  mark(19, 25, 2, 2);

  add('balloon_dart', 19, 21, 3); // Faces West onto plaza (gx=18)
  mark(19, 21, 2, 2);

  add('shooting_gallery', 19, 15, 3); // Faces West onto plaza (gx=18)
  mark(19, 15, 2, 2);

  add('prize_booth', 19, 12, 3); // Faces West near upper plaza (gx=18)
  mark(19, 12, 2, 2);

  // === 6. WIDE PAVED PROMENADES & PLAZA LOOPS ===
  // Main South-to-North Celebration Plaza Boulevard (gx=13..18, gz=10..30)
  for (let gz = 10; gz <= 30; gz++) {
    for (let gx = 13; gx <= 18; gx++) {
      if (isFree(gx, gz)) {
        const isPlazaCore = gx >= 13 && gx <= 18 && gz >= 14 && gz <= 24;
        add(isPlazaCore ? 'path_neon_plaza' : 'path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // Grand North Attraction Promenade connecting Flight Deck, Swings, Wheel, RailBlazer & The Demon (gz=10..11, gx=3..30)
  for (let gz = 10; gz <= 11; gz++) {
    for (let gx = 3; gx <= 30; gx++) {
      if (isFree(gx, gz)) {
        add('path_boardwalk', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // West Midway Avenue in front of Gold Striker (gz=20, gx=3..13) & Star Tower front (gx=12, gz=20..24)
  for (let gx = 3; gx <= 13; gx++) {
    if (isFree(gx, 20)) {
      add('path_cobble', gx, 20, 0);
      mark(gx, 20, 1, 1);
    }
  }
  for (let gz = 20; gz <= 24; gz++) {
    if (isFree(12, gz)) {
      add('path_cobble', 12, gz, 0);
      mark(12, gz, 1, 1);
    }
  }

  // East Action Zone Avenue in front of Drop Tower: Scream Zone (gx=22..23, gz=11..25)
  for (let gz = 11; gz <= 25; gz++) {
    for (const gx of [22, 23]) {
      if (isFree(gx, gz)) {
        add('path_cobble', gx, gz, 0);
        mark(gx, gz, 1, 1);
      }
    }
  }

  // South-West & South-East Scenic Connectors (gz=25..26, gx=4..23)
  for (let gx = 4; gx <= 23; gx++) {
    if (isFree(gx, 26)) {
      add('path_boardwalk', gx, 26, 0);
      mark(gx, 26, 1, 1);
    }
  }
  for (let gz = 11; gz <= 26; gz++) {
    if (isFree(2, gz)) {
      add('path_boardwalk', 2, gz, 0);
      mark(2, gz, 1, 1);
    }
  }

  // Link Carousel Columbia north side to Bay Area Wheel (gz=9, gx=14..17)
  for (let gx = 14; gx <= 17; gx++) {
    if (isFree(gx, 9)) {
      add('path_neon_plaza', gx, 9, 0);
      mark(gx, 9, 1, 1);
    }
  }

  // === 7. PALM GROVES & BENCHES / STREETLAMPS ===
  const palmSpots: Array<[number, number]> = [
    [12, 29], [19, 29],
    [10, 28], [21, 28],
    [13, 18], [18, 18],
    [9, 14], [21, 14],
    [24, 13], [27, 13],
    [3, 22], [8, 24],
    [25, 22], [28, 22],
    [13, 8], [18, 8],
  ];
  for (const [gx, gz] of palmSpots) {
    if (isFree(gx, gz)) {
      add('palm_grove', gx, gz, ((gx + gz) % 4) as 0 | 1 | 2 | 3);
      mark(gx, gz, 1, 1);
    }
  }

  const benchSpots: Array<[number, number, 0 | 1 | 2 | 3]> = [
    [12, 28, 1],
    [19, 28, 3],
    [10, 19, 0],
    [21, 19, 0],
    [24, 21, 3],
    [9, 12, 0],
  ];
  for (const [gx, gz, rot] of benchSpots) {
    if (isFree(gx, gz)) {
      add('bench_lamp', gx, gz, rot);
      mark(gx, gz, 1, 1);
    }
  }

  return items;
}
