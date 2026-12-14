# ThemePark World — Golden Valley Park

A high-craft 3D Theme Park Tycoon & Open-Park Adventure game built with **Three.js**, **TypeScript**, and **Vite** — inspired by sunny Santa Clara, California amusement parks with 100% original trademark-safe attractions.

## What's New in v2
- **4 Themed Park Zones & 9 Original Rides**: Explore **Celebration Plaza**, **Thrill Zone**, **Family & Kids Zone**, and **Midway & Cafe Boardwalk** — marked by illuminated Art-Deco zone totems, a live **Zone Pill**, and zone overlays on the rotating radar minimap. Ride *Gold Rush Timber*, *Sky Talon Jet*, *Canyon Blaze*, *Crimson Vortex*, *Grand Columbia*, *Skyfall Plunge*, *Valley Star Spire*, *Fiesta Swings*, and *Silicon Bay Wheel* with First-Person POV (`[V]`) & Cinematic Orbit cameras.
- **Admin vs. Player Roles**: Switch seamlessly in the header between **Admin** (unlocks 6-Axis Build Mode, Staff Hiring, 5-Step Build Tutorial, and the Guest Feedback Inbox) and **Player** (pure Walk & Play guest experience).
- **Clear Money (`$`) & Tickets (`🎟`) Economy**: Open `? Guide` anytime for the full handbook. Earn cash & tickets via **Ride Stamp Bonuses** (`+$8` & `+6 🎟` on rides 4s+), **Carnival Mini-Games**, and **Park Feedback** (`+$15` & `+5 🎟`), then spend them on cafe food, Fast Pass queue skips, and 12 Grand Prize wearables.
- **8-Slot Backpack (`[B]`), Active Eating (`[F]`) & 20% Prize Trade-Back**: Cafe snacks & drinks go into your **8-slot Backpack** and appear visibly in hand — press `[F]` or use the Backpack modal to actively eat/drink for Energy and free bag space. Redeem **12 3D wearables** (*Vice Shades*, *Star Balloon*, *Party Hat*, *Retro Camera*, *Plush Bear*, *Plush Dino*, *Candy Halo*, *Turbo Sneakers +25%*, *Synth Headphones*, *VIP Cape*, *Golden Crown*, and *Express VIP Charm*) and trade back unwanted prizes at the *Grand Prize Exchange* for a **20% ticket refund**.
- **Visible NPC Ride Queues & Fast Pass**: Guests line up naturally in front of every ride. Step into line for a quick interactive wait (2× faster with the *Express VIP Charm*), pay `$15` for an instant **Fast Pass**, or step out anytime with `[Esc]` or movement.
- **Live 24-Hour Park Clock & Dynamic Crowd**: Watch the park flow smoothly through *Morning*, *Peak Day*, *Golden Hour*, and *Neon Night* (or jump to presets / pause Auto-Cycle) while the living NPC crowd scales organically with park hours.
- **Carnival Mini-Games with Side Instructions & Touch Support**: Play *Neon Ring Toss*, *Balloon Pop Blitz*, and *Starlight Shooting Gallery* with an always-visible **How to Play** panel and full desktop + mobile touch Pointer Events support.
- **Park Feedback System**: Submit rated reviews in Play Mode (persisted in `localStorage`) and review guest sentiment in the **Admin Feedback Inbox**.
- **Interactive 5-Step Build Mode Tutorial**: Guided auto-completing checklist covering the 6-Axis Camera, Path Laying, Building Placement, Staff Hiring, and Walk & Play switching.
- **Mobile & Touchscreen Controls**: Auto-enabled virtual floating thumbstick, touch look pad, contextual action buttons (`Interact`, `Jump`, `Sprint`, `Eat`, `Bag`, `Map`, ride camera/exit) in Play Mode, plus 1-finger pan/place and 2-finger pinch-zoom/orbit in Build Mode.
- **Laptop & Integrated GPU Optimizations**: 3-tier `Perf` / `High` / `Ultra` quality with automatic GPU detection, real-time adaptive FPS stepping, half-resolution bloom, `InstancedMesh` batching (3,600+ fewer draw calls), and camera-distance NPC shadow & animation LOD.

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
