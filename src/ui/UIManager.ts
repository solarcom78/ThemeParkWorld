import * as THREE from 'three';
import {
  AnimatedBuildingInstance,
  BuildingCategory,
  BuildingTypeId,
  FoodMenuItem,
  GameMode,
  GraphicsQuality,
  HeldItemType,
  NPCMinimapBlip,
  NPCRole,
  NearbyInteractable,
  PARK_HALF_SIZE,
  ParkEconomyState,
  PlayerState,
  PrizeItem,
  SixAxisState,
  TimeOfDay,
  WearablePrizeId,
} from '../types';
import { CATALOG, CATALOG_LIST, PRIZE_CATALOG } from '../config/catalog';

export interface UICallbacks {
  onModeChange: (mode: GameMode) => void;
  onTimeOfDayChange: (tod: TimeOfDay) => void;
  onQualityChange: (q: GraphicsQuality) => void;
  onMuteToggle: () => void;
  onSelectBuildTool: (tool: BuildingTypeId | 'demolish' | null) => void;
  onRotateBuild: () => void;
  onHireStaff: (role: 'mechanic' | 'janitor' | 'mascot') => void;
  onSavePark: () => void;
  onResetPark: () => void;
  onAxisChange: (axis: keyof SixAxisState, value: number) => void;
  onTopDownPreset: () => void;
  onResetCamera: () => void;
  onToggleRideCamera: () => void;
  onExitRide: () => void;
  onOpenParkGuide?: () => void;
}

type DockTab = BuildingCategory | 'staff' | 'demolish';

const MINIMAP_W = 200;
const MINIMAP_H = 148;

const HELD_ITEM_LABELS: Record<HeldItemType, string> = {
  none: '',
  burger: 'Smash Burger',
  fries: 'Loaded Fries',
  icecream: 'Sunset Gelato',
  churro: 'Warm Churro',
  smoothie: 'Coastal Cooler',
  balloon: 'Park Balloon',
};

const PRIZE_CHIP_LABELS: Record<WearablePrizeId, string> = {
  neon_shades: 'Vice Shades',
  golden_crown: 'Golden Crown',
  star_balloon: 'Star Balloon',
  plush_bear: 'Plush Bear',
  speed_sneakers: 'Turbo +25%',
};

const ROLE_META: Record<NPCRole, { label: string; color: string }> = {
  guest: { label: 'PARK GUEST', color: '#6ee7b7' },
  mechanic: { label: 'RIDE MECHANIC', color: '#38bdf8' },
  janitor: { label: 'PARK JANITOR', color: '#22d3c5' },
  vendor: { label: 'BOOTH VENDOR', color: '#fbbf24' },
  mascot: { label: 'PARK MASCOT', color: '#ff6b4a' },
};

function formatMoney(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

function getBuildingIconSVG(id: BuildingTypeId): string {
  switch (id) {
    case 'gold_striker':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M4 27C8 27 10 9 16 9C22 9 23 22 28 16C30 14 31 13 33 13" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M8 27V18M13 27V11M18 27V11M23 27V18M28 27V16M8 22L13 17M13 22L8 17M18 22L23 18M23 22L18 18" stroke="currentColor" stroke-width="1.35" stroke-opacity="0.72" stroke-linecap="round"/><circle cx="16" cy="9" r="2.2" fill="#fbbf24"/></svg>`;
    case 'flight_deck':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M4 13C10 13 13 22 18 22C23 22 25 11 32 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M18 22V26M14 26H22" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><path d="M5 30C9 28 13 32 18 30C23 28 27 32 31 30" stroke="#38bdf8" stroke-width="1.6" stroke-opacity="0.75" stroke-linecap="round"/></svg>`;
    case 'railblazer':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M4 26L14 9L22 22L32 11" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 29L13 22L18 29H8ZM22 29L27 21L32 29H22Z" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.65" stroke-linejoin="round"/></svg>`;
    case 'star_tower':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M18 8V31M11 31H25" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="9" y="15" width="18" height="5" rx="2.5" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.22"/><path d="M18 3.5L19.4 6.5L22.5 7L20.1 9.1L20.8 12.2L18 10.6L15.2 12.2L15.9 9.1L13.5 7L16.6 6.5L18 3.5Z" fill="#fde047"/></svg>`;
    case 'roller_coaster':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M4 27C9 27 10 10 16 10C22 10 22 23 27 18C29.5 15.5 31 12 33 12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M9 27V19M16 27V10M24 27V20M31 27V13" stroke="currentColor" stroke-width="1.8" stroke-opacity="0.65" stroke-linecap="round"/><circle cx="16" cy="10" r="2.5" fill="#fbbf24"/></svg>`;
    case 'ferris_wheel':
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="16" r="10.5" stroke="currentColor" stroke-width="2.2"/><circle cx="18" cy="16" r="2.5" fill="currentColor"/><path d="M18 5.5V26.5M7.5 16H28.5M10.5 8.5L25.5 23.5M25.5 8.5L10.5 23.5" stroke="currentColor" stroke-width="1.3" stroke-opacity="0.6"/><path d="M12 31L18 18L24 31M9 31H27" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'carousel':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M6 15L18 6L30 15H6Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 15V26M18 15V26M26 15V26" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="6" y="26" width="24" height="4" rx="2" stroke="currentColor" stroke-width="2"/></svg>`;
    case 'drop_tower':
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="15" y="5" width="6" height="25" rx="2" stroke="currentColor" stroke-width="2.1"/><rect x="10" y="13" width="16" height="5" rx="2" fill="currentColor"/><path d="M8 30H28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="18" cy="5" r="2" fill="#ff6b4a"/></svg>`;
    case 'swing_ride':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M6 14C10 8 26 8 30 14H6Z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M18 14V30M12 30H24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M10 14L6 24M26 14L30 24M14 14L12 23M22 14L24 23" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'burger_stall':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M7 17C7 11.5 11.8 8 18 8C24.2 8 29 11.5 29 17H7Z" stroke="currentColor" stroke-width="2.2"/><path d="M6 21H30" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/><path d="M8 25H28C28 27.8 25.8 29.5 23 29.5H13C10.2 29.5 8 27.8 8 25Z" stroke="currentColor" stroke-width="2.2"/></svg>`;
    case 'icecream_stall':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M12 18L18 31L24 18H12Z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M11 18C11 14.5 13.5 12 16 12C16.5 9.5 19.5 8 21.5 10C24 10.5 25.5 13.5 25 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'juice_bar':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M11 14H25L23 29H13L11 14Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 14H27M19 14L23 6L27 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="24" r="1.4" fill="currentColor"/><circle cx="20" cy="25" r="1.4" fill="currentColor"/></svg>`;
    case 'ring_toss':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M15 29V18L16.5 15V10H19.5V15L21 18V29H15Z" stroke="currentColor" stroke-width="2"/><ellipse cx="18" cy="14" rx="10" ry="3.8" stroke="#fbbf24" stroke-width="2.2"/></svg>`;
    case 'balloon_dart':
      return `<svg viewBox="0 0 36 36" fill="none"><ellipse cx="15" cy="15" rx="7.5" ry="9" stroke="currentColor" stroke-width="2.2"/><path d="M15 24V31" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M29 9L21 16M29 9L25 8M29 9L30 13" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'shooting_gallery':
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="11" stroke="currentColor" stroke-width="2.1"/><circle cx="18" cy="18" r="6" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="18" r="2.2" fill="#ff6b4a"/><path d="M18 4V9M18 27V32M4 18H9M27 18H32" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'prize_booth':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M18 6L21.5 13.5L29.5 14.5L23.5 20L25 28L18 24.2L11 28L12.5 20L6.5 14.5L14.5 13.5L18 6Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    case 'path_cobble':
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="7" width="11" height="9" rx="2" stroke="currentColor" stroke-width="2"/><rect x="19" y="7" width="11" height="9" rx="2" stroke="currentColor" stroke-width="2"/><rect x="6" y="19" width="7" height="10" rx="2" stroke="currentColor" stroke-width="2"/><rect x="15" y="19" width="15" height="10" rx="2" stroke="currentColor" stroke-width="2"/></svg>`;
    case 'path_boardwalk':
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="8" width="24" height="5" rx="1.5" stroke="currentColor" stroke-width="2"/><rect x="6" y="15.5" width="24" height="5" rx="1.5" stroke="currentColor" stroke-width="2"/><rect x="6" y="23" width="24" height="5" rx="1.5" stroke="currentColor" stroke-width="2"/></svg>`;
    case 'path_neon_plaza':
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="7" y="7" width="22" height="22" rx="3" stroke="currentColor" stroke-width="2.2"/><rect x="12" y="12" width="12" height="12" rx="1.5" stroke="#fbbf24" stroke-width="1.8"/></svg>`;
    case 'fountain':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M7 25C7 28 11.5 30 18 30C24.5 30 29 28 29 25H7Z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M18 25V12M18 13C14 8 10 10 10 15M18 13C22 8 26 10 26 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'palm_grove':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M19 30C18.5 23 19.5 18 21 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M21 13C15 9 10 11 8 15M21 13C16 7 20 5 25 8M21 13C26 10 30 13 30 17M21 13C25 14 27 18 25 22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'bench_lamp':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M10 30V10C10 8 11.5 7 14 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="15" cy="9" r="3" fill="#fbbf24"/><path d="M16 23H30M18 23V30M28 23V30M17 19H29" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'arch_neon':
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M7 30V17C7 10.9 11.9 6 18 6C24.1 6 29 10.9 29 17V30" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M11 30V17C11 13.1 14.1 10 18 10C21.9 10 25 13.1 25 17V30" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="3 3"/></svg>`;
  }
}

export class UIManager {
  private root: HTMLElement;
  private callbacks: UICallbacks;

  private mode: GameMode = 'build';
  private activeDockTab: DockTab = 'ride';
  private selectedTool: BuildingTypeId | 'demolish' | null = null;
  private sixAxisCollapsed = false;
  private draggingSlider: keyof SixAxisState | null = null;

  // Cached state for smart diffing
  private lastEconomy: ParkEconomyState = {
    parkCash: 0,
    playerCash: 0,
    tickets: 0,
    parkRating: 4.5,
    guestCount: 0,
    happiness: 85,
    cleanliness: 95,
    incomePerMin: 0,
    staffCounts: { mechanics: 0, janitors: 0, vendors: 0, mascots: 0 },
  };
  private lastChipsKey = '';
  private lastPromptKey = '';
  private lastRideBannerKey = '';

  // Root layer references
  private hudWrapper!: HTMLDivElement;
  private buildHudEl!: HTMLDivElement;
  private playHudEl!: HTMLDivElement;
  private modalHostEl!: HTMLDivElement;
  private toastStackEl!: HTMLDivElement;
  private dialogueEl!: HTMLDivElement;

  // Header controls
  private modeBtns: Record<GameMode, HTMLButtonElement> = {} as Record<GameMode, HTMLButtonElement>;
  private todBtns: Record<TimeOfDay, HTMLButtonElement> = {} as Record<TimeOfDay, HTMLButtonElement>;
  private qualityBtns: Record<GraphicsQuality, HTMLButtonElement> = {} as Record<
    GraphicsQuality,
    HTMLButtonElement
  >;
  private muteBtn!: HTMLButtonElement;

  // Economy strip elements
  private ecoCashEl!: HTMLElement;
  private ecoRatingEl!: HTMLElement;
  private ecoGuestsEl!: HTMLElement;
  private ecoStaffEl!: HTMLElement;
  private ecoIncomeEl!: HTMLElement;
  private ecoHappyEl!: HTMLElement;

  // 6-Axis telemetry & sliders
  private sixAxisPanelEl!: HTMLDivElement;
  private sixAxisBodyEl!: HTMLDivElement;
  private axisReadoutEls: Record<keyof SixAxisState, HTMLElement> = {} as Record<
    keyof SixAxisState,
    HTMLElement
  >;
  private axisSliderEls: Partial<Record<keyof SixAxisState, HTMLInputElement>> = {};

  // Build dock elements
  private dockTabBtns: Partial<Record<DockTab, HTMLButtonElement>> = {};
  private dockTrayEl!: HTMLDivElement;

  // Play HUD elements
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private playCashEl!: HTMLElement;
  private playTicketsEl!: HTMLElement;
  private playEnergyFillEl!: HTMLElement;
  private playStaminaFillEl!: HTMLElement;
  private playChipsEl!: HTMLDivElement;
  private promptEl!: HTMLDivElement;
  private promptTitleEl!: HTMLElement;
  private promptSubEl!: HTMLElement;
  private rideBannerEl!: HTMLDivElement;
  private rideNameEl!: HTMLElement;
  private rideThrillFillEl!: HTMLElement;
  private rideThrillValEl!: HTMLElement;
  private rideCamBtnEl!: HTMLButtonElement;

  // Active modal tracking
  private modalOpen = false;
  private activeModalCloseCb: (() => void) | null = null;
  private dialogueTimer: number | null = null;

  constructor(root: HTMLElement, callbacks: UICallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.mountHUD();
    this.setMode('build');

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.modalOpen) {
        e.preventDefault();
        this.closeActiveModal();
      }
    });
  }

  private mountHUD(): void {
    this.root.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'tpw-hud';
    wrapper.innerHTML = `
      <!-- TOP HEADER BAR (ALWAYS VISIBLE) -->
      <header class="tpw-topbar">
        <div class="tpw-brand">
          <span class="tpw-brand-dot"></span>
          <span class="tpw-brand-text">THEMEPARK <strong>WORLD</strong></span>
        </div>

        <div class="tpw-mode-switcher" role="tablist" aria-label="Game Mode">
          <button type="button" class="tpw-mode-pill is-active" data-mode="build">
            <span class="tpw-mode-icon">◈</span>
            <span>BUILD PARK</span>
          </button>
          <button type="button" class="tpw-mode-pill" data-mode="play">
            <span class="tpw-mode-icon">▶</span>
            <span>WALK &amp; PLAY</span>
          </button>
          <span class="tpw-keycap tpw-mode-kbd">Tab</span>
        </div>

        <div class="tpw-header-controls">
          <div class="tpw-seg-group" aria-label="Time of Day">
            <button type="button" class="tpw-seg-btn" data-tod="day">Day</button>
            <button type="button" class="tpw-seg-btn is-active" data-tod="golden">Golden</button>
            <button type="button" class="tpw-seg-btn" data-tod="night">Night</button>
          </div>

          <div class="tpw-seg-group" aria-label="Graphics Quality">
            <button type="button" class="tpw-seg-btn" data-quality="high">High</button>
            <button type="button" class="tpw-seg-btn is-active" data-quality="ultra">Ultra</button>
          </div>

          <button type="button" class="tpw-icon-btn" data-action="mute" title="Toggle Sound" aria-label="Toggle Sound">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path class="tpw-sound-wave" d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              <path class="tpw-sound-wave" d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            </svg>
          </button>
        </div>
      </header>

      <!-- TOAST STACK -->
      <div class="tpw-toast-stack" aria-live="polite"></div>

      <!-- BUILD MODE LAYER -->
      <div class="tpw-layer tpw-build-hud">
        <!-- Top-Left Compact Economy Pill Strip -->
        <section class="tpw-eco-strip" aria-label="Park Economy">
          <div class="tpw-eco-pill tpw-eco-cash">
            <span class="tpw-eco-lbl">CASH</span>
            <strong data-eco="cash">$15,000</strong>
          </div>
          <div class="tpw-eco-pill">
            <span class="tpw-eco-lbl">RATING</span>
            <strong class="tpw-gold" data-eco="rating">★ 4.5</strong>
          </div>
          <div class="tpw-eco-pill">
            <span class="tpw-eco-lbl">GUESTS</span>
            <strong data-eco="guests">0</strong>
          </div>
          <div class="tpw-eco-pill">
            <span class="tpw-eco-lbl">STAFF</span>
            <strong class="tpw-teal" data-eco="staff">0</strong>
          </div>
          <div class="tpw-eco-pill">
            <span class="tpw-eco-lbl">INC/MIN</span>
            <strong class="tpw-emerald" data-eco="income">+$0</strong>
          </div>
          <div class="tpw-eco-pill">
            <span class="tpw-eco-lbl">JOY</span>
            <strong class="tpw-coral" data-eco="happy">85%</strong>
          </div>
        </section>

        <!-- Top-Right 6-Axis Camera Control Panel -->
        <aside class="tpw-sixaxis-panel">
          <div class="tpw-sixaxis-head">
            <div class="tpw-sixaxis-title">
              <span class="tpw-axis-dot"></span>
              <span>6-AXIS CAMERA</span>
            </div>
            <button type="button" class="tpw-collapse-btn" data-action="toggle-axis" title="Collapse/Expand">
              <span>▾</span>
            </button>
          </div>

          <div class="tpw-sixaxis-body">
            <div class="tpw-axis-grid">
              <div class="tpw-axis-cell"><span>X</span><strong data-axis-val="x">0.0</strong></div>
              <div class="tpw-axis-cell"><span>Y</span><strong data-axis-val="y">54.0</strong></div>
              <div class="tpw-axis-cell"><span>Z</span><strong data-axis-val="z">12.0</strong></div>
              <div class="tpw-axis-cell"><span>YAW</span><strong data-axis-val="yawDeg">0°</strong></div>
              <div class="tpw-axis-cell"><span>PITCH</span><strong data-axis-val="pitchDeg">58°</strong></div>
              <div class="tpw-axis-cell"><span>ROLL</span><strong data-axis-val="rollDeg">0°</strong></div>
            </div>

            <div class="tpw-axis-sliders">
              <label class="tpw-slider-row">
                <span>Pitch</span>
                <input type="range" min="16" max="89" step="1" value="58" data-axis-slider="pitchDeg" />
              </label>
              <label class="tpw-slider-row">
                <span>Yaw</span>
                <input type="range" min="-180" max="180" step="1" value="0" data-axis-slider="yawDeg" />
              </label>
              <label class="tpw-slider-row">
                <span>Roll</span>
                <input type="range" min="-45" max="45" step="1" value="0" data-axis-slider="rollDeg" />
              </label>
              <label class="tpw-slider-row">
                <span>Height</span>
                <input type="range" min="14" max="115" step="1" value="54" data-axis-slider="y" />
              </label>
            </div>

            <div class="tpw-axis-actions">
              <button type="button" class="tpw-mini-btn tpw-mini-btn-accent" data-action="topdown">Top-Down 90°</button>
              <button type="button" class="tpw-mini-btn" data-action="reset-cam">Reset View</button>
            </div>

            <div class="tpw-axis-hints">
              WASD Pan · Scroll Zoom · R-Drag Orbit · Shift+Q/E Roll · R Rotate
            </div>
          </div>
        </aside>

        <!-- Bottom Build Dock -->
        <section class="tpw-build-dock" aria-label="Build Catalog">
          <div class="tpw-dock-bar">
            <div class="tpw-dock-tabs">
              <button type="button" class="tpw-dock-tab is-active" data-tab="ride">Rides</button>
              <button type="button" class="tpw-dock-tab" data-tab="food">Food</button>
              <button type="button" class="tpw-dock-tab" data-tab="carnival">Carnival</button>
              <button type="button" class="tpw-dock-tab" data-tab="path">Paths</button>
              <button type="button" class="tpw-dock-tab" data-tab="scenery">Scenery</button>
              <button type="button" class="tpw-dock-tab" data-tab="staff">Staff</button>
              <button type="button" class="tpw-dock-tab tpw-dock-tab-danger" data-tab="demolish">Demolish</button>
            </div>
            <div class="tpw-dock-utils">
              <button type="button" class="tpw-util-btn" data-action="rotate">
                <span>Rotate</span><span class="tpw-keycap">R</span>
              </button>
              <button type="button" class="tpw-util-btn" data-action="save">Save Park</button>
              <button type="button" class="tpw-util-btn tpw-util-subtle" data-action="reset">Reset Park</button>
            </div>
          </div>
          <div class="tpw-dock-tray"></div>
        </section>
      </div>

      <!-- PLAY MODE LAYER (GTA6-INSPIRED) -->
      <div class="tpw-layer tpw-play-hud is-hidden">
        <!-- Top-Right GTA-Style Status Cluster -->
        <aside class="tpw-gta-status">
          <div class="tpw-gta-currencies">
            <div class="tpw-gta-cash" data-play="cash">$250</div>
            <div class="tpw-gta-tickets">
              <span class="tpw-ticket-glyph">🎟</span>
              <span data-play="tickets">0</span>
            </div>
          </div>
          <div class="tpw-gta-bars">
            <div class="tpw-bar-row">
              <span class="tpw-bar-lbl">ENG</span>
              <div class="tpw-bar-track"><div class="tpw-bar-fill tpw-bar-energy" data-play="energy" style="width:100%"></div></div>
            </div>
            <div class="tpw-bar-row">
              <span class="tpw-bar-lbl">STM</span>
              <div class="tpw-bar-track"><div class="tpw-bar-fill tpw-bar-stamina" data-play="stamina" style="width:100%"></div></div>
            </div>
          </div>
          <div class="tpw-gta-chips" data-play="chips"></div>
        </aside>

        <!-- Bottom-Left Live Minimap Radar -->
        <div class="tpw-minimap-frame">
          <canvas class="tpw-minimap-canvas"></canvas>
          <button type="button" class="tpw-minimap-tag" data-action="park-guide" style="pointer-events:auto;cursor:pointer;border:none;width:100%;display:flex;align-items:center;justify-content:space-between;padding:4px 10px;">
            <span>SOLAR COAST RADAR</span>
            <span style="color:#22d3c5;font-weight:700;">MAP [M]</span>
          </button>
        </div>

        <!-- Active Ride HUD Banner -->
        <div class="tpw-ride-banner is-hidden">
          <div class="tpw-ride-head">
            <span class="tpw-ride-live">● ON RIDE</span>
            <strong class="tpw-ride-name">Hyperion Coaster</strong>
          </div>
          <div class="tpw-thrill-row">
            <span class="tpw-thrill-lbl">THRILL</span>
            <div class="tpw-thrill-track"><div class="tpw-thrill-fill" style="width: 40%"></div></div>
            <span class="tpw-thrill-val">40%</span>
          </div>
          <div class="tpw-ride-actions">
            <button type="button" class="tpw-ride-btn" data-action="ride-cam">
              <span class="tpw-keycap">V</span>
              <span data-ride-cam-label>POV / Orbit Camera</span>
            </button>
            <button type="button" class="tpw-ride-btn tpw-ride-btn-exit" data-action="ride-exit">
              <span class="tpw-keycap">E</span>
              <span>Disembark Ride</span>
            </button>
          </div>
        </div>

        <!-- Contextual Interaction Prompt -->
        <div class="tpw-interact-prompt is-hidden">
          <span class="tpw-prompt-key">E</span>
          <div class="tpw-prompt-copy">
            <strong class="tpw-prompt-title">Interact</strong>
            <span class="tpw-prompt-sub">Press E</span>
          </div>
        </div>

        <!-- Non-blocking GTA-Style NPC Dialogue Toast -->
        <div class="tpw-npc-dialogue is-hidden"></div>

        <!-- Bottom-Right Play Controls Legend -->
        <div class="tpw-play-legend">
          <span>WASD Move</span>·<span>Shift Sprint</span>·<span>Mouse Look</span>·<span>E Interact</span>·<span>M Map</span>·<span>Tab Build</span>
        </div>
      </div>

      <!-- MODAL HOST (FOOD MENU / PRIZE SHOP) -->
      <div class="tpw-modal-host"></div>
    `;

    this.root.appendChild(wrapper);
    this.hudWrapper = wrapper;

    // Cache main layers
    this.buildHudEl = wrapper.querySelector<HTMLDivElement>('.tpw-build-hud')!;
    this.playHudEl = wrapper.querySelector<HTMLDivElement>('.tpw-play-hud')!;
    this.modalHostEl = wrapper.querySelector<HTMLDivElement>('.tpw-modal-host')!;
    this.toastStackEl = wrapper.querySelector<HTMLDivElement>('.tpw-toast-stack')!;
    this.dialogueEl = wrapper.querySelector<HTMLDivElement>('.tpw-npc-dialogue')!;

    // Bind Header Controls
    (['build', 'play'] as GameMode[]).forEach((m) => {
      const btn = wrapper.querySelector<HTMLButtonElement>(`[data-mode="${m}"]`)!;
      this.modeBtns[m] = btn;
      btn.addEventListener('click', () => this.callbacks.onModeChange(m));
    });

    (['day', 'golden', 'night'] as TimeOfDay[]).forEach((tod) => {
      const btn = wrapper.querySelector<HTMLButtonElement>(`[data-tod="${tod}"]`)!;
      this.todBtns[tod] = btn;
      btn.addEventListener('click', () => this.callbacks.onTimeOfDayChange(tod));
    });

    (['high', 'ultra'] as GraphicsQuality[]).forEach((q) => {
      const btn = wrapper.querySelector<HTMLButtonElement>(`[data-quality="${q}"]`)!;
      this.qualityBtns[q] = btn;
      btn.addEventListener('click', () => this.callbacks.onQualityChange(q));
    });

    this.muteBtn = wrapper.querySelector<HTMLButtonElement>('[data-action="mute"]')!;
    this.muteBtn.addEventListener('click', () => this.callbacks.onMuteToggle());

    // Cache Economy elements
    this.ecoCashEl = wrapper.querySelector('[data-eco="cash"]')!;
    this.ecoRatingEl = wrapper.querySelector('[data-eco="rating"]')!;
    this.ecoGuestsEl = wrapper.querySelector('[data-eco="guests"]')!;
    this.ecoStaffEl = wrapper.querySelector('[data-eco="staff"]')!;
    this.ecoIncomeEl = wrapper.querySelector('[data-eco="income"]')!;
    this.ecoHappyEl = wrapper.querySelector('[data-eco="happy"]')!;

    // Cache & bind 6-Axis panel
    this.sixAxisPanelEl = wrapper.querySelector<HTMLDivElement>('.tpw-sixaxis-panel')!;
    this.sixAxisBodyEl = wrapper.querySelector<HTMLDivElement>('.tpw-sixaxis-body')!;

    const collapseBtn = wrapper.querySelector<HTMLButtonElement>('[data-action="toggle-axis"]')!;
    collapseBtn.addEventListener('click', () => {
      this.sixAxisCollapsed = !this.sixAxisCollapsed;
      this.sixAxisPanelEl.classList.toggle('is-collapsed', this.sixAxisCollapsed);
      this.sixAxisBodyEl.classList.toggle('is-hidden', this.sixAxisCollapsed);
    });

    (['x', 'y', 'z', 'yawDeg', 'pitchDeg', 'rollDeg'] as (keyof SixAxisState)[]).forEach((axis) => {
      this.axisReadoutEls[axis] = wrapper.querySelector(`[data-axis-val="${axis}"]`)!;
    });

    (['pitchDeg', 'yawDeg', 'rollDeg', 'y'] as (keyof SixAxisState)[]).forEach((axis) => {
      const input = wrapper.querySelector<HTMLInputElement>(`[data-axis-slider="${axis}"]`)!;
      this.axisSliderEls[axis] = input;
      input.addEventListener('pointerdown', () => {
        this.draggingSlider = axis;
      });
      input.addEventListener('pointerup', () => {
        if (this.draggingSlider === axis) this.draggingSlider = null;
      });
      input.addEventListener('blur', () => {
        if (this.draggingSlider === axis) this.draggingSlider = null;
      });
      input.addEventListener('input', () => {
        this.callbacks.onAxisChange(axis, Number(input.value));
      });
    });

    wrapper.querySelector('[data-action="topdown"]')?.addEventListener('click', () => {
      this.callbacks.onTopDownPreset();
    });
    wrapper.querySelector('[data-action="reset-cam"]')?.addEventListener('click', () => {
      this.callbacks.onResetCamera();
    });

    // Bind Build Dock tabs & quick utilities
    const tabs: DockTab[] = ['ride', 'food', 'carnival', 'path', 'scenery', 'staff', 'demolish'];
    tabs.forEach((tab) => {
      const btn = wrapper.querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)!;
      this.dockTabBtns[tab] = btn;
      btn.addEventListener('click', () => {
        this.activeDockTab = tab;
        this.updateDockTabsVisual();
        if (tab === 'demolish') {
          this.callbacks.onSelectBuildTool('demolish');
        } else if (this.selectedTool === 'demolish') {
          this.callbacks.onSelectBuildTool(null);
        }
        this.renderDockTray();
      });
    });

    wrapper.querySelector('[data-action="rotate"]')?.addEventListener('click', () => {
      this.callbacks.onRotateBuild();
    });
    wrapper.querySelector('[data-action="save"]')?.addEventListener('click', () => {
      this.callbacks.onSavePark();
    });
    wrapper.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      this.callbacks.onResetPark();
    });

    this.dockTrayEl = wrapper.querySelector<HTMLDivElement>('.tpw-dock-tray')!;
    this.renderDockTray();

    // Cache Play HUD elements
    this.playCashEl = wrapper.querySelector('[data-play="cash"]')!;
    this.playTicketsEl = wrapper.querySelector('[data-play="tickets"]')!;
    this.playEnergyFillEl = wrapper.querySelector('[data-play="energy"]')!;
    this.playStaminaFillEl = wrapper.querySelector('[data-play="stamina"]')!;
    this.playChipsEl = wrapper.querySelector<HTMLDivElement>('[data-play="chips"]')!;

    this.promptEl = wrapper.querySelector<HTMLDivElement>('.tpw-interact-prompt')!;
    this.promptTitleEl = wrapper.querySelector('.tpw-prompt-title')!;
    this.promptSubEl = wrapper.querySelector('.tpw-prompt-sub')!;

    this.rideBannerEl = wrapper.querySelector<HTMLDivElement>('.tpw-ride-banner')!;
    this.rideNameEl = wrapper.querySelector('.tpw-ride-name')!;
    this.rideThrillFillEl = wrapper.querySelector('.tpw-thrill-fill')!;
    this.rideThrillValEl = wrapper.querySelector('.tpw-thrill-val')!;
    this.rideCamBtnEl = wrapper.querySelector<HTMLButtonElement>('[data-action="ride-cam"]')!;

    this.rideCamBtnEl.addEventListener('click', () => this.callbacks.onToggleRideCamera());
    wrapper.querySelector('[data-action="ride-exit"]')?.addEventListener('click', () => {
      this.callbacks.onExitRide();
    });
    wrapper.querySelector('[data-action="park-guide"]')?.addEventListener('click', () => {
      this.callbacks.onOpenParkGuide?.();
    });

    // Setup High-DPI Minimap Canvas
    this.minimapCanvas = wrapper.querySelector<HTMLCanvasElement>('.tpw-minimap-canvas')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.minimapCanvas.width = MINIMAP_W * dpr;
    this.minimapCanvas.height = MINIMAP_H * dpr;
    const ctx = this.minimapCanvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    this.minimapCtx = ctx;
  }

  private updateDockTabsVisual(): void {
    (Object.keys(this.dockTabBtns) as DockTab[]).forEach((tab) => {
      this.dockTabBtns[tab]?.classList.toggle('is-active', tab === this.activeDockTab);
    });
  }

  private renderDockTray(): void {
    this.dockTrayEl.innerHTML = '';

    if (this.activeDockTab === 'demolish') {
      const card = document.createElement('div');
      card.className = 'tpw-demolish-banner';
      card.innerHTML = `
        <div class="tpw-demolish-icon">✕</div>
        <div class="tpw-demolish-copy">
          <strong>Demolish Tool Active</strong>
          <span>Click any placed ride, stall, path, or scenery in the park to remove it and recover 60% of its build cost. Press [Esc] or select another item to cancel.</span>
        </div>
        <button type="button" class="tpw-mini-btn" data-action="cancel-demolish">Cancel Tool</button>
      `;
      card.querySelector('[data-action="cancel-demolish"]')?.addEventListener('click', () => {
        this.callbacks.onSelectBuildTool(null);
        this.activeDockTab = 'ride';
        this.updateDockTabsVisual();
        this.renderDockTray();
      });
      this.dockTrayEl.appendChild(card);
      return;
    }

    if (this.activeDockTab === 'staff') {
      const staffRoles: Array<{
        role: 'mechanic' | 'janitor' | 'mascot';
        name: string;
        cost: number;
        accent: string;
        desc: string;
        count: number;
        icon: string;
      }> = [
        {
          role: 'mechanic',
          name: 'Ride Mechanic',
          cost: 350,
          accent: '#38bdf8',
          desc: 'Patrols & tunes rides to keep thrill ratings peaking.',
          count: this.lastEconomy.staffCounts.mechanics,
          icon: `<svg viewBox="0 0 36 36" fill="none"><path d="M23.5 9.5a5.5 5.5 0 0 0-7.4 7.4L9 24a2.2 2.2 0 1 0 3.1 3.1l7.1-7.1a5.5 5.5 0 0 0 7.4-7.4l-3.2 3.2-2.6-2.6 2.7-3.7Z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/></svg>`,
        },
        {
          role: 'janitor',
          name: 'Park Janitor',
          cost: 250,
          accent: '#22d3c5',
          desc: 'Sweeps walkways & keeps park cleanliness spotless.',
          count: this.lastEconomy.staffCounts.janitors,
          icon: `<svg viewBox="0 0 36 36" fill="none"><path d="M25 7L15 21M11 19L19 25L15 30L7 24L11 19Z" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        },
        {
          role: 'mascot',
          name: 'Park Mascot',
          cost: 500,
          accent: '#ff6b4a',
          desc: 'Dances in plazas & boosts nearby guest happiness!',
          count: this.lastEconomy.staffCounts.mascots,
          icon: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="19" r="9" stroke="currentColor" stroke-width="2.1"/><circle cx="11" cy="10" r="3" stroke="currentColor" stroke-width="2"/><circle cx="25" cy="10" r="3" stroke="currentColor" stroke-width="2"/><circle cx="15" cy="18" r="1.4" fill="currentColor"/><circle cx="21" cy="18" r="1.4" fill="currentColor"/><path d="M14.5 22.5C16 24.5 20 24.5 21.5 22.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
        },
      ];

      for (const s of staffRoles) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'tpw-build-card tpw-staff-card';
        card.style.setProperty('--card-accent', s.accent);
        card.innerHTML = `
          <div class="tpw-card-top">
            <div class="tpw-card-icon">${s.icon}</div>
            <span class="tpw-card-badge">Hired: ${s.count}</span>
          </div>
          <div class="tpw-card-name">${s.name}</div>
          <div class="tpw-card-desc">${s.desc}</div>
          <div class="tpw-card-foot">
            <span class="tpw-card-cost">${formatMoney(s.cost)}</span>
            <span class="tpw-card-cta">+ HIRE</span>
          </div>
        `;
        card.addEventListener('click', () => this.callbacks.onHireStaff(s.role));
        this.dockTrayEl.appendChild(card);
      }
      return;
    }

    const items = CATALOG_LIST.filter((c) => c.category === this.activeDockTab);
    for (const item of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tpw-build-card';
      if (this.selectedTool === item.id) {
        card.classList.add('is-selected');
      }
      card.dataset.buildingId = item.id;
      card.style.setProperty('--card-accent', item.accentColor);
      card.title = item.description;
      card.innerHTML = `
        <div class="tpw-card-top">
          <div class="tpw-card-icon">${getBuildingIconSVG(item.id)}</div>
          <span class="tpw-card-size">${item.width}×${item.depth}</span>
        </div>
        <div class="tpw-card-name">${item.name}</div>
        <div class="tpw-card-foot">
          <span class="tpw-card-cost">${formatMoney(item.cost)}</span>
          <span class="tpw-card-excite">★ ${item.excitement}</span>
        </div>
      `;
      card.addEventListener('click', () => {
        const next = this.selectedTool === item.id ? null : item.id;
        this.callbacks.onSelectBuildTool(next);
      });
      this.dockTrayEl.appendChild(card);
    }
  }

  // =========================================================================
  // PUBLIC STATE UPDATES
  // =========================================================================

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.hudWrapper.dataset.mode = mode;
    this.modeBtns.build.classList.toggle('is-active', mode === 'build');
    this.modeBtns.play.classList.toggle('is-active', mode === 'play');
    this.buildHudEl.classList.toggle('is-hidden', mode !== 'build');
    this.playHudEl.classList.toggle('is-hidden', mode !== 'play');
  }

  public setSelectedTool(tool: BuildingTypeId | 'demolish' | null): void {
    this.selectedTool = tool;
    if (tool === 'demolish') {
      if (this.activeDockTab !== 'demolish') {
        this.activeDockTab = 'demolish';
        this.updateDockTabsVisual();
        this.renderDockTray();
      }
      return;
    }

    if (tool && CATALOG[tool]) {
      const cat = CATALOG[tool].category;
      if (this.activeDockTab !== cat) {
        this.activeDockTab = cat;
        this.updateDockTabsVisual();
        this.renderDockTray();
        return;
      }
    }

    // Update selection highlight without rebuilding tray
    this.dockTrayEl.querySelectorAll<HTMLElement>('[data-building-id]').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.buildingId === tool);
    });
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    (['day', 'golden', 'night'] as TimeOfDay[]).forEach((t) => {
      this.todBtns[t].classList.toggle('is-active', t === tod);
    });
  }

  public setQuality(q: GraphicsQuality): void {
    (['high', 'ultra'] as GraphicsQuality[]).forEach((opt) => {
      this.qualityBtns[opt].classList.toggle('is-active', opt === q);
    });
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.title = muted ? 'Unmute Sound' : 'Mute Sound';
  }

  public updateEconomy(economy: ParkEconomyState): void {
    const prevStaff = this.lastEconomy.staffCounts;
    const staffChanged =
      prevStaff.mechanics !== economy.staffCounts.mechanics ||
      prevStaff.janitors !== economy.staffCounts.janitors ||
      prevStaff.mascots !== economy.staffCounts.mascots;

    this.lastEconomy = {
      ...economy,
      staffCounts: { ...economy.staffCounts },
    };

    const totalStaff =
      economy.staffCounts.mechanics +
      economy.staffCounts.janitors +
      economy.staffCounts.vendors +
      economy.staffCounts.mascots;

    this.ecoCashEl.textContent = formatMoney(economy.parkCash);
    this.ecoRatingEl.textContent = `★ ${economy.parkRating.toFixed(1)}`;
    this.ecoGuestsEl.textContent = String(economy.guestCount);
    this.ecoStaffEl.textContent = String(totalStaff);
    const incPrefix = economy.incomePerMin >= 0 ? '+' : '-';
    this.ecoIncomeEl.textContent = `${incPrefix}${formatMoney(Math.abs(economy.incomePerMin))}`;
    this.ecoIncomeEl.classList.toggle('tpw-negative', economy.incomePerMin < 0);
    this.ecoHappyEl.textContent = `${Math.round(economy.happiness)}%`;

    // Sync Play Mode GTA Status Cluster currencies
    this.playCashEl.textContent = formatMoney(economy.playerCash);
    this.playTicketsEl.textContent = String(Math.round(economy.tickets));

    if (staffChanged && this.activeDockTab === 'staff') {
      this.renderDockTray();
    }
  }

  public updateSixAxis(state: SixAxisState): void {
    this.axisReadoutEls.x.textContent = state.x.toFixed(1);
    this.axisReadoutEls.y.textContent = state.y.toFixed(1);
    this.axisReadoutEls.z.textContent = state.z.toFixed(1);
    this.axisReadoutEls.yawDeg.textContent = `${Math.round(state.yawDeg)}°`;
    this.axisReadoutEls.pitchDeg.textContent = `${Math.round(state.pitchDeg)}°`;
    this.axisReadoutEls.rollDeg.textContent = `${Math.round(state.rollDeg)}°`;

    const sliderKeys: (keyof SixAxisState)[] = ['pitchDeg', 'yawDeg', 'rollDeg', 'y'];
    for (const key of sliderKeys) {
      if (this.draggingSlider === key) continue;
      const slider = this.axisSliderEls[key];
      if (slider) {
        const rounded = String(Math.round(state[key]));
        if (slider.value !== rounded) {
          slider.value = rounded;
        }
      }
    }
  }

  public updatePlayHUD(
    player: PlayerState,
    interactable: NearbyInteractable | null,
    ridingName: string | null
  ): void {
    // Energy & Stamina bars
    const energyPct = Math.max(0, Math.min(100, player.energy));
    const staminaPct = Math.max(0, Math.min(100, player.stamina));
    this.playEnergyFillEl.style.width = `${energyPct.toFixed(1)}%`;
    this.playStaminaFillEl.style.width = `${staminaPct.toFixed(1)}%`;

    // Held food & equipped prize chips (diffed to avoid per-frame DOM churn)
    const chipsKey = `${player.heldItem}|${player.equippedPrizes.join(',')}`;
    if (chipsKey !== this.lastChipsKey) {
      this.lastChipsKey = chipsKey;
      const chips: string[] = [];
      if (player.heldItem !== 'none') {
        chips.push(
          `<span class="tpw-chip tpw-chip-food">🍽 ${HELD_ITEM_LABELS[player.heldItem]}</span>`
        );
      }
      for (const pid of player.equippedPrizes) {
        chips.push(`<span class="tpw-chip tpw-chip-prize">★ ${PRIZE_CHIP_LABELS[pid]}</span>`);
      }
      this.playChipsEl.innerHTML = chips.join('');
    }

    // Active Ride Banner vs Contextual Interaction Prompt
    if (ridingName) {
      this.rideBannerEl.classList.remove('is-hidden');
      this.promptEl.classList.add('is-hidden');
      this.lastPromptKey = '';

      const thrill = Math.max(0, Math.min(100, Math.round(player.rideThrill)));
      const camLabel =
        player.rideCameraMode === 'pov' ? 'Switch to Orbit Camera' : 'Switch to First-Person POV';
      const bannerKey = `${ridingName}|${thrill}|${player.rideCameraMode}`;
      if (bannerKey !== this.lastRideBannerKey) {
        this.lastRideBannerKey = bannerKey;
        this.rideNameEl.textContent = ridingName;
        this.rideThrillFillEl.style.width = `${thrill}%`;
        this.rideThrillValEl.textContent = `${thrill}%`;
        const lblEl = this.rideCamBtnEl.querySelector('[data-ride-cam-label]');
        if (lblEl) lblEl.textContent = camLabel;
      }
    } else {
      this.rideBannerEl.classList.add('is-hidden');
      this.lastRideBannerKey = '';

      if (interactable && !this.modalOpen) {
        const key = `${interactable.id}|${interactable.label}|${interactable.sublabel}`;
        if (key !== this.lastPromptKey) {
          this.lastPromptKey = key;
          this.promptTitleEl.textContent = interactable.label;
          this.promptSubEl.textContent = interactable.sublabel;
        }
        this.promptEl.classList.remove('is-hidden');
      } else {
        this.promptEl.classList.add('is-hidden');
        this.lastPromptKey = '';
      }
    }
  }

  public updateMinimap(
    playerPos: THREE.Vector3,
    cameraYaw: number,
    buildings: AnimatedBuildingInstance[],
    blips: NPCMinimapBlip[]
  ): void {
    if (this.mode !== 'play') return;

    const ctx = this.minimapCtx;
    const w = MINIMAP_W;
    const h = MINIMAP_H;
    const cx = w * 0.5;
    const cy = h * 0.56;
    const scale = 1.95; // pixels per meter (~102m visible across)

    // World -> Radar local axes (forward = -Z at yaw=0)
    const sinY = Math.sin(cameraYaw);
    const cosY = Math.cos(cameraYaw);
    const toRadar = (wx: number, wz: number): { rx: number; ry: number } => {
      const dx = wx - playerPos.x;
      const dz = wz - playerPos.z;
      const localRight = dx * cosY - dz * sinY;
      const localForward = -dx * sinY - dz * cosY;
      return {
        rx: cx + localRight * scale,
        ry: cy - localForward * scale,
      };
    };

    // Ocean / outer coastal background
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0c1c2c';
    ctx.fillRect(0, 0, w, h);

    // Draw rotated park ground & grid
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(cameraYaw);

    const parkPx = PARK_HALF_SIZE * scale;
    const ox = -playerPos.x * scale;
    const oz = -playerPos.z * scale;

    // Lush park turf base
    ctx.fillStyle = '#152524';
    ctx.fillRect(ox - parkPx, oz - parkPx, parkPx * 2, parkPx * 2);

    // Subtle tactical grid lines every 16m
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let m = -PARK_HALF_SIZE; m <= PARK_HALF_SIZE; m += 16) {
      const p = m * scale;
      ctx.moveTo(ox + p, oz - parkPx);
      ctx.lineTo(ox + p, oz + parkPx);
      ctx.moveTo(ox - parkPx, oz + p);
      ctx.lineTo(ox + parkPx, oz + p);
    }
    ctx.stroke();

    // Park perimeter outline
    ctx.strokeStyle = 'rgba(34, 211, 197, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox - parkPx, oz - parkPx, parkPx * 2, parkPx * 2);

    // Pass 1: Walkable paths (streets)
    for (const b of buildings) {
      const item = CATALOG[b.typeId];
      if (!item || item.category !== 'path') continue;
      const x1 = ox + b.boundsMin.x * scale;
      const z1 = oz + b.boundsMin.z * scale;
      const bw = (b.boundsMax.x - b.boundsMin.x) * scale;
      const bd = (b.boundsMax.z - b.boundsMin.z) * scale;
      ctx.fillStyle = item.id === 'path_neon_plaza' ? 'rgba(203, 213, 225, 0.5)' : 'rgba(148, 163, 184, 0.36)';
      ctx.fillRect(x1, z1, bw + 0.5, bd + 0.5);
    }

    // Pass 2: Buildings (rides, food, carnival, scenery)
    for (const b of buildings) {
      const item = CATALOG[b.typeId];
      if (!item || item.category === 'path') continue;
      const x1 = ox + b.boundsMin.x * scale;
      const z1 = oz + b.boundsMin.z * scale;
      const bw = Math.max(3, (b.boundsMax.x - b.boundsMin.x) * scale);
      const bd = Math.max(3, (b.boundsMax.z - b.boundsMin.z) * scale);

      ctx.fillStyle = item.minimapColor;
      ctx.globalAlpha = item.category === 'ride' ? 0.9 : 0.82;
      ctx.fillRect(x1 + 0.6, z1 + 0.6, bw - 1.2, bd - 1.2);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(11, 15, 23, 0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x1 + 0.6, z1 + 0.6, bw - 1.2, bd - 1.2);
    }

    ctx.restore();

    // Pass 3: NPC Blips (drawn upright in screen radar coords)
    for (const blip of blips) {
      const { rx, ry } = toRadar(blip.x, blip.z);
      if (rx < -4 || rx > w + 4 || ry < -4 || ry > h + 4) continue;

      if (blip.role === 'guest') {
        ctx.fillStyle = 'rgba(110, 231, 183, 0.85)';
        ctx.beginPath();
        ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.role === 'mascot') {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.role === 'mechanic') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.role === 'janitor') {
        ctx.fillStyle = '#22d3c5';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Vendor
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
      }
    }

    // Forward vision cone from player
    const coneGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 38);
    coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    coneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 38, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    // Player direction chevron
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North Compass pip around radar perimeter
    const northAngle = cameraYaw - Math.PI * 0.5;
    const nDist = Math.min(w, h) * 0.43;
    const nx = Math.max(12, Math.min(w - 12, cx + Math.cos(northAngle) * nDist));
    const ny = Math.max(12, Math.min(h - 14, cy + Math.sin(northAngle) * nDist));
    ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
    ctx.beginPath();
    ctx.arc(nx, ny, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff6b4a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 9px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }

  // =========================================================================
  // INTERACTIVE MODALS, DIALOGUE & TOASTS
  // =========================================================================

  public isModalOpen(): boolean {
    return this.modalOpen;
  }

  private closeActiveModal(): void {
    if (!this.modalOpen) return;
    this.modalOpen = false;
    this.modalHostEl.innerHTML = '';
    const cb = this.activeModalCloseCb;
    this.activeModalCloseCb = null;
    if (cb) cb();
  }

  public openFoodMenu(
    buildingName: string,
    menu: FoodMenuItem[],
    playerCash: number,
    onOrder: (item: FoodMenuItem) => void,
    onClose: () => void
  ): void {
    this.modalHostEl.innerHTML = '';
    this.modalOpen = true;
    this.activeModalCloseCb = onClose;

    let currentCash = playerCash;

    const backdrop = document.createElement('div');
    backdrop.className = 'tpw-modal-backdrop';

    const renderContent = (): void => {
      backdrop.innerHTML = `
        <div class="tpw-modal-card">
          <div class="tpw-modal-head">
            <div>
              <span class="tpw-modal-kicker">FOOD &amp; DRINK STALL</span>
              <h2 class="tpw-modal-title">${buildingName}</h2>
            </div>
            <div class="tpw-modal-wallet">
              <span class="tpw-wallet-lbl">YOUR CASH</span>
              <strong class="tpw-emerald">${formatMoney(currentCash)}</strong>
            </div>
            <button type="button" class="tpw-modal-close" aria-label="Close">&times;</button>
          </div>

          <div class="tpw-menu-list">
            ${menu
              .map((item, i) => {
                const canAfford = currentCash >= item.price;
                return `
                  <div class="tpw-menu-item" style="--item-accent: ${item.accentColor}">
                    <div class="tpw-menu-info">
                      <div class="tpw-menu-name">${item.name}</div>
                      <div class="tpw-menu-desc">${item.description}</div>
                      <div class="tpw-menu-meta">+${item.energyRestore} Energy · Held Snack</div>
                    </div>
                    <button
                      type="button"
                      class="tpw-btn ${canAfford ? 'tpw-btn-primary' : 'tpw-btn-disabled'}"
                      data-order-idx="${i}"
                      ${canAfford ? '' : 'disabled'}
                    >
                      Order · ${formatMoney(item.price)}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="tpw-modal-foot">
            <span>Freshly prepared snacks restore sprint energy right away.</span>
            <button type="button" class="tpw-btn tpw-btn-ghost" data-action="close">Done</button>
          </div>
        </div>
      `;

      backdrop.querySelector('.tpw-modal-close')?.addEventListener('click', () => {
        this.closeActiveModal();
      });
      backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
        this.closeActiveModal();
      });

      backdrop.querySelectorAll<HTMLButtonElement>('[data-order-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.orderIdx);
          const item = menu[idx];
          if (!item || currentCash < item.price) return;
          currentCash -= item.price;
          onOrder(item);
          // Re-render only if modal is still open (in case onOrder closed it)
          if (this.modalOpen && this.modalHostEl.contains(backdrop)) {
            renderContent();
          }
        });
      });
    };

    renderContent();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeActiveModal();
    });

    this.modalHostEl.appendChild(backdrop);
  }

  public openPrizeShop(
    tickets: number,
    ownedPrizes: WearablePrizeId[],
    equippedPrizes: WearablePrizeId[],
    onBuyOrToggle: (prize: PrizeItem) => void,
    onClose: () => void
  ): void {
    this.modalHostEl.innerHTML = '';
    this.modalOpen = true;
    this.activeModalCloseCb = onClose;

    let currentTickets = tickets;
    const owned = new Set<WearablePrizeId>(ownedPrizes);
    const equipped = new Set<WearablePrizeId>(equippedPrizes);

    const backdrop = document.createElement('div');
    backdrop.className = 'tpw-modal-backdrop';

    const renderContent = (): void => {
      backdrop.innerHTML = `
        <div class="tpw-modal-card tpw-prize-modal">
          <div class="tpw-modal-head">
            <div>
              <span class="tpw-modal-kicker tpw-kicker-gold">CARNIVAL REDEMPTION</span>
              <h2 class="tpw-modal-title">Grand Prize Exchange</h2>
            </div>
            <div class="tpw-modal-wallet">
              <span class="tpw-wallet-lbl">YOUR TICKETS</span>
              <strong class="tpw-gold">🎟 ${Math.round(currentTickets)}</strong>
            </div>
            <button type="button" class="tpw-modal-close" aria-label="Close">&times;</button>
          </div>

          <div class="tpw-prize-grid">
            ${PRIZE_CATALOG.map((prize, i) => {
              const isOwned = owned.has(prize.id);
              const isEquipped = equipped.has(prize.id);
              const canAfford = currentTickets >= prize.ticketCost;
              const btnLabel = isOwned
                ? isEquipped
                  ? 'Equipped ✓'
                  : 'Equip Prize'
                : `Redeem · 🎟 ${prize.ticketCost}`;
              const btnClass = isOwned
                ? isEquipped
                  ? 'tpw-btn-teal'
                  : 'tpw-btn-ghost'
                : canAfford
                  ? 'tpw-btn-gold'
                  : 'tpw-btn-disabled';

              return `
                <div class="tpw-prize-card ${isEquipped ? 'is-equipped' : ''}" style="--item-accent: ${prize.accentColor}">
                  <div class="tpw-prize-head">
                    <span class="tpw-prize-dot"></span>
                    <strong>${prize.name}</strong>
                  </div>
                  <p class="tpw-prize-desc">${prize.description}</p>
                  <button
                    type="button"
                    class="tpw-btn ${btnClass}"
                    data-prize-idx="${i}"
                    ${!isOwned && !canAfford ? 'disabled' : ''}
                  >
                    ${btnLabel}
                  </button>
                </div>
              `;
            }).join('')}
          </div>

          <div class="tpw-modal-foot">
            <span>Win tickets at Ring Toss, Balloon Pop Blitz, and Starlight Gallery!</span>
            <button type="button" class="tpw-btn tpw-btn-ghost" data-action="close">Close</button>
          </div>
        </div>
      `;

      backdrop.querySelector('.tpw-modal-close')?.addEventListener('click', () => {
        this.closeActiveModal();
      });
      backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
        this.closeActiveModal();
      });

      backdrop.querySelectorAll<HTMLButtonElement>('[data-prize-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.prizeIdx);
          const prize = PRIZE_CATALOG[idx];
          if (!prize) return;

          if (owned.has(prize.id)) {
            if (equipped.has(prize.id)) equipped.delete(prize.id);
            else equipped.add(prize.id);
            onBuyOrToggle(prize);
          } else if (currentTickets >= prize.ticketCost) {
            currentTickets -= prize.ticketCost;
            owned.add(prize.id);
            equipped.add(prize.id);
            onBuyOrToggle(prize);
          }

          if (this.modalOpen && this.modalHostEl.contains(backdrop)) {
            renderContent();
          }
        });
      });
    };

    renderContent();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeActiveModal();
    });

    this.modalHostEl.appendChild(backdrop);
  }

  public openParkGuide(
    buildings: AnimatedBuildingInstance[],
    onVisit: (building: AnimatedBuildingInstance, autoInteract: boolean) => void,
    onClose: () => void
  ): void {
    this.modalHostEl.innerHTML = '';
    this.modalOpen = true;
    this.activeModalCloseCb = onClose;

    const attractions = buildings.filter((b) => {
      const cat = CATALOG[b.typeId].category;
      return cat === 'ride' || cat === 'food' || cat === 'carnival';
    });

    const backdrop = document.createElement('div');
    backdrop.className = 'tpw-modal-backdrop';
    backdrop.innerHTML = `
      <div class="tpw-modal-card">
        <div class="tpw-modal-head">
          <div>
            <span class="tpw-modal-kicker">SOLAR COAST PARK GUIDE</span>
            <h2 class="tpw-modal-title">Attractions &amp; Fast Travel</h2>
          </div>
          <button type="button" class="tpw-modal-close" aria-label="Close">&times;</button>
        </div>

        <div class="tpw-menu-list" style="max-height:380px;overflow-y:auto;">
          ${attractions
            .map((b, idx) => {
              const meta = CATALOG[b.typeId];
              const actionLabel =
                meta.category === 'ride'
                  ? 'Ride Now'
                  : meta.category === 'food'
                    ? 'Order Food'
                    : meta.isPrizeBooth
                      ? 'Redeem'
                      : 'Play Game';
              const tag =
                meta.category === 'ride'
                  ? 'RIDE'
                  : meta.category === 'food'
                    ? 'FOOD & DRINK'
                    : meta.isPrizeBooth
                      ? 'PRIZE SHOP'
                      : 'CARNIVAL GAME';
              return `
                <div class="tpw-menu-item" style="--item-accent: ${meta.accentColor}">
                  <div class="tpw-menu-info">
                    <div class="tpw-menu-name">${meta.name}</div>
                    <div class="tpw-menu-desc">${meta.description}</div>
                    <div class="tpw-menu-meta">${tag} · Excitement ${meta.excitement}/10</div>
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0;">
                    <button type="button" class="tpw-btn tpw-btn-ghost" data-visit-idx="${idx}">Walk To</button>
                    <button type="button" class="tpw-btn tpw-btn-primary" data-go-idx="${idx}">${actionLabel}</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="tpw-modal-foot">
          <span>Click any attraction to walk right up or jump straight into the action.</span>
          <button type="button" class="tpw-btn tpw-btn-ghost" data-action="close">Close</button>
        </div>
      </div>
    `;

    backdrop.querySelector('.tpw-modal-close')?.addEventListener('click', () => {
      this.closeActiveModal();
    });
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.closeActiveModal();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeActiveModal();
    });

    backdrop.querySelectorAll<HTMLButtonElement>('[data-visit-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = attractions[Number(btn.dataset.visitIdx)];
        if (!b) return;
        this.closeActiveModal();
        onVisit(b, false);
      });
    });

    backdrop.querySelectorAll<HTMLButtonElement>('[data-go-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = attractions[Number(btn.dataset.goIdx)];
        if (!b) return;
        this.closeActiveModal();
        onVisit(b, true);
      });
    });

    this.modalHostEl.appendChild(backdrop);
  }

  public showNPCDialogue(name: string, role: NPCRole, dialogue: string): void {
    const meta = ROLE_META[role];
    this.dialogueEl.innerHTML = `
      <div class="tpw-dialogue-head">
        <span class="tpw-dialogue-name">${name}</span>
        <span class="tpw-dialogue-role" style="--role-color: ${meta.color}">${meta.label}</span>
      </div>
      <div class="tpw-dialogue-text">&ldquo;${dialogue}&rdquo;</div>
    `;
    this.dialogueEl.classList.remove('is-hidden');

    if (this.dialogueTimer !== null) {
      window.clearTimeout(this.dialogueTimer);
    }
    this.dialogueTimer = window.setTimeout(() => {
      this.dialogueEl.classList.add('is-hidden');
      this.dialogueTimer = null;
    }, 4500);
  }

  public showToast(message: string, accent: 'coral' | 'teal' | 'gold' = 'teal'): void {
    const toast = document.createElement('div');
    toast.className = `tpw-toast tpw-toast-${accent}`;
    toast.textContent = message;
    this.toastStackEl.appendChild(toast);

    // Keep max 3 visible toasts
    while (this.toastStackEl.children.length > 3) {
      this.toastStackEl.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 2800);
  }
}
