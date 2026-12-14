import { PlacedBuildingData } from '../types';

/**
 * Generates the 32x32 ThemePark World v2 starter park organized cleanly into 4 distinct Themed Zones:
 *
 * 1. CELEBRATION PLAZA (South-Center, gx 12..19, gz 12..31):
 *    - South Entrance Boulevard with Midway Light Arch & open spawn vista at (15..16, 26..27)
 *    - Reflecting Grand Plaza Fountain leading straight to Double-Decker Grand Columbia
 *    - Valley Star Spire 360° panoramic observation tower
 *
 * 2. THRILL ZONE (North Skyline gx 2..30, gz 2..11 + East Wing gx 23..30, gz 12..19):
 *    - Gold Rush Timber (wooden coaster), Sky Talon Jet (inverted coaster),
 *      Canyon Blaze (single-rail coaster), Crimson Vortex (looping steel coaster),
 *      and Skyfall Plunge (freefall spire) linked by wide Starlight Neon Plaza promenades.
 *
 * 3. FAMILY & KIDS ZONE (West, gx 1..11, gz 12..25):
 *    - Silicon Bay Wheel, Fiesta Swings, Sunset Gelato & Churros,
 *      lush palm groves, and wide coastal timber boardwalk loops.
 *
 * 4. MIDWAY & CAFE BOARDWALK (East-South gx 20..30, gz 20..29 + South-West Cafe Anchor):
 *    - Neon Ring Toss, Balloon Pop Blitz, Starlight Gallery, Grand Prize Exchange,
 *      Tiki Juice & Boba, and Vice Burger & Fries with festive arches and benches.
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

  // =========================================================================
  // 1. CELEBRATION PLAZA (South-Center: gx 12..19, gz 12..31)
  // =========================================================================
  // Double-Decker Grand Columbia (3x3) facing South (+Z) onto Plaza Core (gz=19)
  add('carousel', 14, 16, 0);
  mark(14, 16, 3, 3);

  // Valley Star Spire (3x3) facing East (+X) onto North Plaza Boulevard (gx=15, gz=13)
  add('star_tower', 12, 12, 1);
  mark(12, 12, 3, 3);

  // Reflecting Grand Plaza Fountain (2x2) facing South (+Z) onto Entrance Plaza (gz=24)
  add('fountain', 15, 22, 0);
  mark(15, 22, 2, 2);

  // Festive Entrance Light Arch (2x1, walkable) spanning South Boulevard
  add('arch_neon', 15, 28, 0);
  mark(15, 28, 2, 1);

  // =========================================================================
  // 2. THRILL ZONE (North Skyline gz 2..11 + East Wing gx 23..30, gz 12..19)
  // =========================================================================
  // Gold Rush Timber Wooden Coaster (6x4) facing South (+Z) onto Thrill Neon Promenade (gz=8)
  add('gold_striker', 3, 4, 0);
  mark(3, 4, 6, 4);

  // Sky Talon Jet Inverted Coaster (6x4) facing South (+Z) onto Thrill Neon Promenade (gz=8)
  add('flight_deck', 10, 4, 0);
  mark(10, 4, 6, 4);

  // Canyon Blaze Single-Rail Coaster (5x4) facing South (+Z) onto Thrill Neon Promenade (gz=8)
  add('railblazer', 17, 4, 0);
  mark(17, 4, 5, 4);

  // Crimson Vortex Looping Coaster (6x4) facing South (+Z) onto Thrill Neon Promenade (gz=8)
  add('roller_coaster', 23, 4, 0);
  mark(23, 4, 6, 4);

  // Skyfall Plunge Freefall Spire (3x3) facing West (-X) onto East Thrill Plaza (gx=25, gz=15)
  add('drop_tower', 26, 14, 3);
  mark(26, 14, 3, 3);

  // Illuminated Thrill Zone Portal Arch (2x1, walkable) welcoming guests north from Celebration Plaza
  add('arch_neon', 15, 11, 0);
  mark(15, 11, 2, 1);

  // =========================================================================
  // 3. FAMILY & KIDS ZONE (West: gx 1..11, gz 12..25)
  // =========================================================================
  // Silicon Bay Wheel (4x3) facing South (+Z) onto Family Boardwalk (gz=16)
  add('ferris_wheel', 3, 13, 0);
  mark(3, 13, 4, 3);

  // Fiesta Swings (3x3) facing East (+X) onto Family Courtyard Boardwalk (gx=6, gz=20)
  add('swing_ride', 3, 19, 1);
  mark(3, 19, 3, 3);

  // Sunset Gelato & Churros (2x2) facing South (+Z) onto Family Boardwalk (gz=16)
  add('icecream_stall', 9, 14, 0);
  mark(9, 14, 2, 2);

  // =========================================================================
  // 4. MIDWAY & CAFE BOARDWALK (East-South gx 20..30, gz 20..29 + SW Cafe)
  // =========================================================================
  // Neon Ring Toss (2x2) facing South (+Z) onto Midway Boardwalk (gz=24)
  add('ring_toss', 20, 22, 0);
  mark(20, 22, 2, 2);

  // Balloon Pop Blitz (2x2) facing South (+Z) onto Midway Boardwalk (gz=24)
  add('balloon_dart', 23, 22, 0);
  mark(23, 22, 2, 2);

  // Starlight Gallery (2x2) facing South (+Z) onto Midway Boardwalk (gz=24)
  add('shooting_gallery', 26, 22, 0);
  mark(26, 22, 2, 2);

  // Grand Prize Exchange (2x2) facing North (-Z) onto Midway Boardwalk (gz=25)
  add('prize_booth', 23, 26, 2);
  mark(23, 26, 2, 2);

  // Tiki Juice & Boba (2x2) facing North (-Z) onto Midway Boardwalk (gz=25)
  add('juice_bar', 26, 26, 2);
  mark(26, 26, 2, 2);

  // Vice Burger & Fries (2x2) West-South Cafe Anchor facing East (+X) onto Cafe Terrace (gx=12, gz=26..27)
  add('burger_stall', 10, 26, 1);
  mark(10, 26, 2, 2);

  // Midway Boardwalk Entrance Arch (rot=1 => 1x2 walkable spanning gz=24..25 at gx=19)
  add('arch_neon', 19, 24, 1);
  mark(19, 24, 1, 2);

  // =========================================================================
  // 5. ZONE-THEMED WIDE PROMENADES & WALKWAY NETWORK
  // =========================================================================
  const fillPath = (
    pathType: 'path_cobble' | 'path_boardwalk' | 'path_neon_plaza',
    minGx: number,
    maxGx: number,
    minGz: number,
    maxGz: number
  ) => {
    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (isFree(gx, gz)) {
          add(pathType, gx, gz, 0);
          mark(gx, gz, 1, 1);
        }
      }
    }
  };

  // --- Thrill Zone Starlight Neon Promenades ---
  // Grand North Coaster Promenade (gz=8..10, gx=3..29)
  fillPath('path_neon_plaza', 3, 29, 8, 10);
  // East Thrill Wing Avenue in front of Skyfall Plunge (gx=24..25, gz=11..21)
  fillPath('path_neon_plaza', 24, 25, 11, 21);
  // Direct North-South alley down gx=25 into Midway Boardwalk
  fillPath('path_neon_plaza', 25, 25, 22, 23);

  // --- Celebration Plaza Boulevard & Illuminated Core ---
  // Starlight Plaza Core around Grand Columbia & Reflecting Fountain (gx=13..18, gz=15..25)
  fillPath('path_neon_plaza', 13, 18, 15, 25);
  // North Plaza Connector past Valley Star Spire to Thrill Zone Portal (gx=15..18, gz=11..14)
  fillPath('path_neon_plaza', 15, 18, 11, 14);
  // South Entrance Cobble Boulevard including player spawn at (15..16, 26..27)
  fillPath('path_cobble', 14, 17, 26, 30);
  // West-South Cafe Terrace connecting Vice Burger & Fries to Celebration Plaza (gx=12..13, gz=24..28)
  fillPath('path_cobble', 12, 13, 24, 28);

  // --- Family & Kids Zone Coastal Boardwalks ---
  // Main Family Boardwalk in front of Silicon Bay Wheel & Sunset Gelato (gx=2..12, gz=16..17)
  fillPath('path_boardwalk', 2, 12, 16, 17);
  // Family Courtyard in front of Fiesta Swings (gx=6..8, gz=18..25)
  fillPath('path_boardwalk', 6, 8, 18, 25);
  // West Thrill Connector linking Family Boardwalk up to Gold Rush Timber / Sky Talon Jet (gx=7..8, gz=11..15)
  fillPath('path_boardwalk', 7, 8, 11, 15);
  // South-West Scenic Boardwalk linking Family Courtyard to Cafe Terrace (gx=9..11, gz=24..25)
  fillPath('path_boardwalk', 9, 11, 24, 25);

  // --- Midway & Cafe Boardwalk ---
  // Main Carnival Midway Boardwalk between Games & Prize Exchange/Tiki Juice (gx=19..29, gz=24..25)
  fillPath('path_boardwalk', 19, 29, 24, 25);
  // Upper Midway Cross-Walk linking Celebration Plaza & East Thrill Wing (gx=19..28, gz=20..21)
  fillPath('path_boardwalk', 19, 28, 20, 21);
  // East Perimeter Boardwalk & Midway Alleys (gx=22, gz=22..23; gx=25, gz=26..27; gx=28..29, gz=22..27)
  fillPath('path_boardwalk', 22, 22, 22, 23);
  fillPath('path_boardwalk', 25, 25, 26, 27);
  fillPath('path_boardwalk', 28, 29, 22, 27);
  // Plaza-to-Midway South Connector (gx=18..22, gz=26..27)
  fillPath('path_boardwalk', 18, 22, 26, 27);

  // =========================================================================
  // 6. SCENIC PALM GROVES, LANDSCAPING & STREETLAMP BENCHES
  // =========================================================================
  const palmSpots: Array<[number, number]> = [
    // Celebration Plaza Entrance Framing
    [13, 29], [18, 29],
    [12, 29], [19, 29],
    [12, 22], [19, 22],
    [19, 15], [19, 17],
    // Family & Kids Zone Lush Palm Groves
    [2, 13], [2, 15],
    [2, 19], [2, 21],
    [3, 23], [5, 23],
    [9, 19], [10, 21],
    [11, 12], [11, 14],
    // Thrill Zone Perimeter Framing
    [2, 5], [2, 7],
    [9, 5], [16, 5], [22, 5], [29, 5],
    [26, 12], [28, 12],
    [26, 18], [28, 18],
    // Midway Boardwalk Palms
    [20, 28], [24, 28], [28, 28],
    [9, 27], [8, 27],
  ];
  for (const [gx, gz] of palmSpots) {
    if (isFree(gx, gz)) {
      add('palm_grove', gx, gz, ((gx + gz) % 4) as 0 | 1 | 2 | 3);
      mark(gx, gz, 1, 1);
    }
  }

  const benchSpots: Array<[number, number, 0 | 1 | 2 | 3]> = [
    // Celebration Plaza Benches
    [13, 26, 1],
    [18, 28, 3],
    [12, 18, 1],
    [19, 18, 3],
    // Family Zone Benches
    [9, 22, 3],
    [5, 22, 1],
    // Thrill Zone Benches
    [23, 14, 1],
    [23, 17, 1],
    // Midway Boardwalk Benches
    [21, 28, 2],
    [25, 28, 2],
  ];
  for (const [gx, gz, rot] of benchSpots) {
    if (isFree(gx, gz)) {
      add('bench_lamp', gx, gz, rot);
      mark(gx, gz, 1, 1);
    }
  }

  return items;
}
