# ThemePark World

A high-craft 3D Theme Park Tycoon & Open-Park Adventure game built with **Three.js**, **TypeScript**, and **Vite**.

## Features
- **Build Mode (6-Axis Top-Down Tycoon Camera)**: Pan (`X/Z`), Zoom/Altitude (`Y`), Yaw, Pitch (`16°`–`89°`), and full Camera **Roll** (`-45°` to `+45°`) with grid snapping, rotation, path drag-painting, demolition refunds, staff hiring, and `localStorage` saving.
- **Play Mode (GTA6-Style Third-Person Exploration)**: Over-the-shoulder orbit camera, sprint with dynamic FOV & stamina, jump, live rotating **Solar Coast Minimap Radar**, and **Park Guide (`[M]`)** fast travel.
- **Rideable Attractions with POV Camera**: Board the *Hyperion Coaster*, *Sunset Ferris Wheel*, *Starlight Carousel*, *Sky Drop Tower*, and *Solar Wave Swinger* — press `[V]` to toggle First-Person Ride POV vs Cinematic Orbit.
- **Food & Drink Stalls**: Order burgers, fries, gelato, churros, and coastal smoothies from *Vice Burger & Fries*, *Sunset Gelato & Churros*, and *Tiki Juice & Boba* (held visibly in hand with eating animation & energy restore).
- **Playable Carnival Mini-Games & Prize Shop**: Play *Neon Ring Toss*, *Balloon Pop Blitz*, and *Starlight Shooting Gallery* to win tickets, then redeem wearables (Vice Aviator Shades, Glowing Star Balloon, Plush Bear, Turbo Sneakers, Tycoon Golden Crown) at the *Grand Prize Exchange*.
- **Living Crowd of 85+ NPCs**: 70+ pathfinding park guests plus vendors behind every booth, patrolling ride mechanics, sweeping janitors, and dancing park mascots (*Sunny Bear* & *Astro Dino*).
- **High-Quality Graphics**: Procedural PBR textures, ACES Filmic tone mapping, PMREM reflections, dynamic **Day / Golden Hour / Neon Night** sky shader, shimmering coastal ocean, distant skyline, and `UnrealBloomPass` post-processing.

## Play Instantly (No Node.js / `npm` Required!)
Just open the self-contained `ThemeParkWorld.html` file in any modern browser:

```bash
# macOS
open ThemeParkWorld.html
```

Or simply double-click `ThemeParkWorld.html` in Finder / Explorer.

## Develop Locally (Optional, Requires Node.js 18+)
```bash
npm install
npm run dev
```
