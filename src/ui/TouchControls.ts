import { GameMode, NearbyInteractable } from '../types';

export interface TouchControlsCallbacks {
  // Play Mode actions
  onMoveInput: (x: number, z: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onJump: () => void;
  onSprintToggle: (active: boolean) => void;
  onInteract: () => void;
  onEat: () => void;
  onOpenBackpack: () => void;
  onOpenParkGuide: () => void;
  onToggleRideCamera: () => void;
  onExitRide: () => void;

  // Build Mode actions
  onRotateBuild: () => void;
  onTopDownPreset: () => void;
  onResetCamera: () => void;
}

const STYLE_ELEMENT_ID = 'tpw-touch-controls-style';
const STICK_MAX_RADIUS = 46;
const STICK_FLOAT_CLAMP = 22;

const TOUCH_CONTROLS_CSS = `
.tpw-touch-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.tpw-touch-root.is-hidden,
.tpw-touch-layer.is-hidden,
.tpw-touch-btn.is-hidden,
.tpw-touch-cluster.is-hidden,
.tpw-touch-stick-zone.is-hidden {
  display: none !important;
}

.tpw-touch-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
}

/* Right-half invisible Touch Camera Look Pad (sits above canvas, below HUD panels & buttons) */
.tpw-touch-lookpad {
  position: fixed;
  top: 68px;
  right: 0;
  bottom: 0;
  left: 46%;
  z-index: 15;
  pointer-events: auto;
  touch-action: none;
  background: transparent;
}

/* Bottom-left Virtual Floating Thumbstick (positioned cleanly clear of bottom-left minimap & zone badge) */
.tpw-touch-stick-zone {
  position: fixed;
  left: 16px;
  bottom: 210px;
  width: 148px;
  height: 148px;
  z-index: 28;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  touch-action: none;
}

.tpw-touch-stick-base {
  position: relative;
  width: 118px;
  height: 118px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%, rgba(15, 23, 38, 0.42), rgba(11, 15, 23, 0.72));
  border: 1.5px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38), inset 0 0 18px rgba(34, 211, 197, 0.08);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s ease-out;
  pointer-events: none;
}

.tpw-touch-stick-zone.is-active .tpw-touch-stick-base {
  border-color: rgba(34, 211, 197, 0.62);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.44), 0 0 22px rgba(34, 211, 197, 0.22);
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

.tpw-touch-stick-ring {
  position: absolute;
  inset: 14px;
  border-radius: 50%;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  pointer-events: none;
}

.tpw-touch-stick-puck {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, rgba(248, 250, 252, 0.92), rgba(34, 211, 197, 0.85) 60%, rgba(14, 165, 233, 0.85));
  border: 2px solid rgba(255, 255, 255, 0.65);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 16px rgba(34, 211, 197, 0.42);
  transform: translate3d(0, 0, 0);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.tpw-touch-stick-zone.is-active .tpw-touch-stick-puck {
  transition: none;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5), 0 0 24px rgba(34, 211, 197, 0.7);
}

/* Bottom-right Play Mode Action Cluster */
.tpw-touch-actions {
  position: fixed;
  right: 16px;
  bottom: 20px;
  z-index: 28;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;
}

.tpw-touch-cluster {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;
}

.tpw-touch-pill-row {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.tpw-touch-pad-grid {
  display: grid;
  grid-template-columns: repeat(2, auto);
  align-items: end;
  justify-items: center;
  gap: 10px;
  pointer-events: none;
}

.tpw-touch-btn {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 1.5px solid rgba(255, 255, 255, 0.2);
  background: var(--glass-bg, rgba(11, 15, 23, 0.78));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: var(--text-primary, #f8fafc);
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-weight: 700;
  letter-spacing: 0.04em;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.4);
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.1s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
}

.tpw-touch-btn:active {
  transform: scale(0.93);
}

.tpw-touch-pill {
  flex-direction: row;
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 11.5px;
  letter-spacing: 0.05em;
}

.tpw-touch-pill svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.tpw-touch-circle {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  font-size: 10.5px;
  text-transform: uppercase;
}

.tpw-touch-circle svg {
  width: 19px;
  height: 19px;
}

.tpw-touch-btn-interact {
  width: 72px;
  height: 72px;
  font-size: 11.5px;
  opacity: 0.62;
  border-color: rgba(255, 255, 255, 0.18);
}

.tpw-touch-btn-interact.is-ready {
  opacity: 1;
  background: linear-gradient(135deg, var(--coral, #ff6b4a), #f97316);
  border-color: rgba(255, 237, 213, 0.85);
  color: #0b0f17;
  box-shadow: 0 10px 28px rgba(255, 107, 74, 0.45), 0 0 22px rgba(255, 107, 74, 0.55);
  animation: tpw-touch-pulse 1.5s ease-in-out infinite;
}

.tpw-touch-btn-jump {
  border-color: rgba(34, 211, 197, 0.42);
}

.tpw-touch-btn-jump:active {
  background: rgba(34, 211, 197, 0.28);
  border-color: var(--teal, #22d3c5);
}

.tpw-touch-btn-sprint.is-active {
  background: linear-gradient(135deg, rgba(34, 211, 197, 0.34), rgba(56, 189, 248, 0.34));
  border-color: var(--teal, #22d3c5);
  color: #e0f2fe;
  box-shadow: 0 8px 24px rgba(34, 211, 197, 0.35), 0 0 16px rgba(34, 211, 197, 0.45);
}

.tpw-touch-btn-eat {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.28), rgba(52, 211, 153, 0.28));
  border-color: rgba(251, 191, 36, 0.72);
  color: #fef08a;
  box-shadow: 0 8px 24px rgba(251, 191, 36, 0.26);
}

.tpw-touch-ride-btn {
  flex-direction: row;
  gap: 8px;
  height: 46px;
  min-width: 146px;
  padding: 0 16px;
  border-radius: 999px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.tpw-touch-ride-cam {
  border-color: rgba(34, 211, 197, 0.62);
  background: linear-gradient(135deg, rgba(11, 15, 23, 0.86), rgba(14, 116, 144, 0.45));
  color: #cffafe;
}

.tpw-touch-ride-exit {
  border-color: rgba(255, 107, 74, 0.72);
  background: linear-gradient(135deg, rgba(255, 107, 74, 0.9), rgba(244, 63, 94, 0.88));
  color: #0b0f17;
  box-shadow: 0 10px 26px rgba(244, 63, 94, 0.36);
}

/* Build Mode Touch Layer */
.tpw-touch-build-pills {
  position: fixed;
  right: 14px;
  bottom: 184px;
  z-index: 28;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
}

.tpw-touch-build-pill {
  flex-direction: row;
  gap: 6px;
  height: 38px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 11.5px;
  letter-spacing: 0.05em;
  border-color: rgba(255, 255, 255, 0.22);
}

.tpw-touch-build-pill[data-action='rotate'] {
  border-color: rgba(255, 107, 74, 0.55);
  color: #fed7aa;
}

.tpw-touch-build-pill[data-action='topdown'] {
  border-color: rgba(34, 211, 197, 0.52);
  color: #a5f3fc;
}

.tpw-touch-build-hint {
  position: fixed;
  left: 50%;
  bottom: 176px;
  transform: translateX(-50%);
  z-index: 27;
  padding: 5px 13px;
  border-radius: 999px;
  background: var(--glass-bg, rgba(11, 15, 23, 0.76));
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.14));
  color: var(--text-secondary, #cbd5e1);
  font-family: var(--font-sans, system-ui, sans-serif);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
  max-width: calc(100vw - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.34);
}

@keyframes tpw-touch-pulse {
  0%, 100% {
    box-shadow: 0 10px 26px rgba(255, 107, 74, 0.45), 0 0 16px rgba(255, 107, 74, 0.45);
  }
  50% {
    box-shadow: 0 10px 30px rgba(255, 107, 74, 0.65), 0 0 28px rgba(255, 107, 74, 0.78);
  }
}

/* Narrow mobile viewports */
@media (max-width: 680px) {
  .tpw-touch-stick-zone {
    left: 12px;
    bottom: 198px;
    width: 134px;
    height: 134px;
  }

  .tpw-touch-stick-base {
    width: 108px;
    height: 108px;
  }

  .tpw-touch-stick-puck {
    width: 44px;
    height: 44px;
  }

  .tpw-touch-actions {
    right: 12px;
    bottom: 14px;
  }

  .tpw-touch-build-pills {
    right: 10px;
    bottom: 204px;
  }

  .tpw-touch-build-hint {
    bottom: 170px;
    font-size: 10px;
    padding: 4px 10px;
  }
}

/* Compact landscape mobile screens: place thumbstick beside minimap so top HUD stays clear */
@media (max-height: 520px) {
  .tpw-touch-stick-zone {
    left: 226px;
    bottom: 14px;
    width: 124px;
    height: 124px;
  }

  .tpw-touch-stick-base {
    width: 104px;
    height: 104px;
  }

  .tpw-touch-stick-puck {
    width: 42px;
    height: 42px;
  }

  .tpw-touch-build-pills {
    bottom: 148px;
  }

  .tpw-touch-build-hint {
    bottom: 146px;
  }
}
`;

function formatInteractShortLabel(interactable: NearbyInteractable | null): string {
  if (!interactable) return 'Use';
  switch (interactable.kind) {
    case 'ride':
      return 'Board';
    case 'food':
      return 'Order';
    case 'carnival':
      return 'Play';
    case 'prize':
      return 'Prizes';
    case 'npc':
      return 'Chat';
    default:
      return 'Use';
  }
}

function ensureStylesInjected(): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = TOUCH_CONTROLS_CSS;
  document.head.appendChild(style);
}

export class TouchControls {
  private readonly root: HTMLElement;
  private readonly callbacks: TouchControlsCallbacks;

  private readonly container: HTMLDivElement;
  private readonly playLayer: HTMLDivElement;
  private readonly buildLayer: HTMLDivElement;

  // Play mode elements
  private readonly lookPad: HTMLDivElement;
  private readonly stickZone: HTMLDivElement;
  private readonly stickBase: HTMLDivElement;
  private readonly stickPuck: HTMLDivElement;
  private readonly onFootCluster: HTMLDivElement;
  private readonly ridingCluster: HTMLDivElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly interactLabelEl: HTMLSpanElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly sprintBtn: HTMLButtonElement;
  private readonly eatBtn: HTMLButtonElement;
  private readonly bagBtn: HTMLButtonElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly rideCamBtn: HTMLButtonElement;
  private readonly exitRideBtn: HTMLButtonElement;

  // Build mode elements
  private readonly rotateBtn: HTMLButtonElement;
  private readonly topDownBtn: HTMLButtonElement;
  private readonly resetCamBtn: HTMLButtonElement;

  // State
  private mode: GameMode = 'build';
  private visible = true;
  private detectedTouch = false;
  private forceVisible: boolean | null = null;
  private sprintActive = false;
  private isRiding = false;
  private hasInteractable = false;

  // Active multi-touch pointer tracking
  private stickPointerId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;

  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  private disposed = false;

  constructor(root: HTMLElement, callbacks: TouchControlsCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    ensureStylesInjected();
    this.detectedTouch = this.isTouchDevice();

    // Build DOM tree
    this.container = document.createElement('div');
    this.container.className = 'tpw-touch-root';
    this.container.setAttribute('data-component', 'touch-controls');

    // --- Play Mode Touch Layer ---
    this.playLayer = document.createElement('div');
    this.playLayer.className = 'tpw-touch-layer tpw-touch-play is-hidden';

    // Invisible right-half look pad
    this.lookPad = document.createElement('div');
    this.lookPad.className = 'tpw-touch-lookpad';
    this.lookPad.setAttribute('aria-label', 'Touch camera look area');

    // Bottom-left virtual floating thumbstick
    this.stickZone = document.createElement('div');
    this.stickZone.className = 'tpw-touch-stick-zone';
    this.stickZone.setAttribute('aria-label', 'Virtual movement joystick');

    this.stickBase = document.createElement('div');
    this.stickBase.className = 'tpw-touch-stick-base';

    const stickRing = document.createElement('div');
    stickRing.className = 'tpw-touch-stick-ring';

    this.stickPuck = document.createElement('div');
    this.stickPuck.className = 'tpw-touch-stick-puck';

    this.stickBase.appendChild(stickRing);
    this.stickBase.appendChild(this.stickPuck);
    this.stickZone.appendChild(this.stickBase);

    // Bottom-right action cluster wrapper
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'tpw-touch-actions';

    // On-foot cluster
    this.onFootCluster = document.createElement('div');
    this.onFootCluster.className = 'tpw-touch-cluster tpw-touch-onfoot';

    const utilRow = document.createElement('div');
    utilRow.className = 'tpw-touch-pill-row';

    this.bagBtn = this.createButton('tpw-touch-btn tpw-touch-pill', 'bag', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 10a7 7 0 0 1 14 0v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-9Z"/>
        <path d="M9 10V7a3 3 0 0 1 6 0v3"/>
        <path d="M9 15h6"/>
      </svg>
      <span>Bag</span>
    `);

    this.mapBtn = this.createButton('tpw-touch-btn tpw-touch-pill', 'map', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/>
        <line x1="9" y1="3" x2="9" y2="18"/>
        <line x1="15" y1="6" x2="15" y2="21"/>
      </svg>
      <span>Map</span>
    `);

    utilRow.appendChild(this.bagBtn);
    utilRow.appendChild(this.mapBtn);

    const padGrid = document.createElement('div');
    padGrid.className = 'tpw-touch-pad-grid';

    this.eatBtn = this.createButton('tpw-touch-btn tpw-touch-circle tpw-touch-btn-eat is-hidden', 'eat', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
        <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
        <line x1="6" y1="1" x2="6" y2="4"/>
        <line x1="10" y1="1" x2="10" y2="4"/>
        <line x1="14" y1="1" x2="14" y2="4"/>
      </svg>
      <span>Eat</span>
    `);

    this.sprintBtn = this.createButton('tpw-touch-btn tpw-touch-circle tpw-touch-btn-sprint', 'sprint', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
      </svg>
      <span>Sprint</span>
    `);
    this.sprintBtn.setAttribute('aria-pressed', 'false');

    this.jumpBtn = this.createButton('tpw-touch-btn tpw-touch-circle tpw-touch-btn-jump', 'jump', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 19V5"/>
        <polyline points="5 12 12 5 19 12"/>
      </svg>
      <span>Jump</span>
    `);

    this.interactBtn = this.createButton('tpw-touch-btn tpw-touch-circle tpw-touch-btn-interact', 'interact', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <path d="m10 8 5 4-5 4V8Z"/>
      </svg>
      <span class="tpw-touch-interact-lbl">Use</span>
    `);
    this.interactLabelEl = this.interactBtn.querySelector('.tpw-touch-interact-lbl') as HTMLSpanElement;

    padGrid.appendChild(this.eatBtn);
    padGrid.appendChild(this.sprintBtn);
    padGrid.appendChild(this.jumpBtn);
    padGrid.appendChild(this.interactBtn);

    this.onFootCluster.appendChild(utilRow);
    this.onFootCluster.appendChild(padGrid);

    // Riding cluster (replaces on-foot action cluster while on a ride)
    this.ridingCluster = document.createElement('div');
    this.ridingCluster.className = 'tpw-touch-cluster tpw-touch-riding is-hidden';

    this.rideCamBtn = this.createButton('tpw-touch-btn tpw-touch-ride-btn tpw-touch-ride-cam', 'ride-camera', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
        <circle cx="12" cy="13" r="4"/>
      </svg>
      <span>Camera (POV/Orbit)</span>
    `);

    this.exitRideBtn = this.createButton('tpw-touch-btn tpw-touch-ride-btn tpw-touch-ride-exit', 'exit-ride', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/>
        <line x1="21" y1="12" x2="9" y2="12"/>
      </svg>
      <span>Exit Ride</span>
    `);

    this.ridingCluster.appendChild(this.rideCamBtn);
    this.ridingCluster.appendChild(this.exitRideBtn);

    actionsWrap.appendChild(this.onFootCluster);
    actionsWrap.appendChild(this.ridingCluster);

    this.playLayer.appendChild(this.lookPad);
    this.playLayer.appendChild(this.stickZone);
    this.playLayer.appendChild(actionsWrap);

    // --- Build Mode Touch Layer ---
    this.buildLayer = document.createElement('div');
    this.buildLayer.className = 'tpw-touch-layer tpw-touch-build is-hidden';

    const buildPills = document.createElement('div');
    buildPills.className = 'tpw-touch-build-pills';

    this.rotateBtn = this.createButton('tpw-touch-btn tpw-touch-build-pill', 'rotate', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-3-6.7L21 8"/>
        <polyline points="21 3 21 8 16 8"/>
      </svg>
      <span>Rotate</span>
    `);

    this.topDownBtn = this.createButton('tpw-touch-btn tpw-touch-build-pill', 'topdown', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
      <span>Top-Down</span>
    `);

    this.resetCamBtn = this.createButton('tpw-touch-btn tpw-touch-build-pill', 'reset-cam', `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
        <polyline points="3 3 3 8 8 8"/>
      </svg>
      <span>Reset Cam</span>
    `);

    buildPills.appendChild(this.rotateBtn);
    buildPills.appendChild(this.topDownBtn);
    buildPills.appendChild(this.resetCamBtn);

    const buildHint = document.createElement('div');
    buildHint.className = 'tpw-touch-build-hint';
    buildHint.textContent = '1-Finger Pan/Place · 2-Finger Pinch Zoom & Orbit';

    this.buildLayer.appendChild(buildPills);
    this.buildLayer.appendChild(buildHint);

    this.container.appendChild(this.playLayer);
    this.container.appendChild(this.buildLayer);
    this.root.appendChild(this.container);

    this.bindEvents();
    this.syncVisibility();
  }

  public isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const coarsePointer =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(any-pointer: coarse)').matches);
    const hasTouchPoints =
      typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
    const hasOntouchstart = 'ontouchstart' in window;
    return Boolean(coarsePointer || hasTouchPoints || hasOntouchstart);
  }

  public setForceVisible(visible: boolean): void {
    this.forceVisible = Boolean(visible);
    this.syncVisibility();
  }

  public setMode(mode: GameMode): void {
    if (this.mode === mode) {
      this.syncVisibility();
      return;
    }
    this.mode = mode;
    if (mode !== 'play') {
      this.resetActiveTouchInputs();
    }
    this.syncVisibility();
  }

  public setVisible(visible: boolean): void {
    const next = Boolean(visible);
    if (this.visible === next) return;
    this.visible = next;
    if (!next) {
      this.resetActiveTouchInputs();
    }
    this.syncVisibility();
  }

  public updatePlayContext(
    interactable: NearbyInteractable | null,
    isRiding: boolean,
    hasHeldFood: boolean
  ): void {
    const ridingChanged = this.isRiding !== isRiding;
    this.isRiding = isRiding;
    this.hasInteractable = interactable !== null;

    if (isRiding) {
      if (ridingChanged) {
        this.resetStick();
      }
      this.stickZone.classList.add('is-hidden');
      this.onFootCluster.classList.add('is-hidden');
      this.ridingCluster.classList.remove('is-hidden');
    } else {
      this.stickZone.classList.remove('is-hidden');
      this.onFootCluster.classList.remove('is-hidden');
      this.ridingCluster.classList.add('is-hidden');
    }

    // Contextual Interact button glow & short label
    this.interactLabelEl.textContent = formatInteractShortLabel(interactable);
    this.interactBtn.classList.toggle('is-ready', this.hasInteractable);
    this.interactBtn.setAttribute(
      'aria-label',
      interactable ? interactable.label : 'Interact'
    );

    // Eat button shown whenever player is holding food/drink
    this.eatBtn.classList.toggle('is-hidden', !hasHeldFood);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetActiveTouchInputs();

    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointercancel', this.onWindowPointerUp);
    window.removeEventListener('touchstart', this.onFirstTouchDetected);
    window.removeEventListener('blur', this.onWindowBlur);

    this.stickZone.removeEventListener('pointerdown', this.onStickPointerDown);
    this.lookPad.removeEventListener('pointerdown', this.onLookPointerDown);

    this.interactBtn.removeEventListener('click', this.onInteractClick);
    this.jumpBtn.removeEventListener('click', this.onJumpClick);
    this.sprintBtn.removeEventListener('click', this.onSprintClick);
    this.eatBtn.removeEventListener('click', this.onEatClick);
    this.bagBtn.removeEventListener('click', this.onBagClick);
    this.mapBtn.removeEventListener('click', this.onMapClick);
    this.rideCamBtn.removeEventListener('click', this.onRideCamClick);
    this.exitRideBtn.removeEventListener('click', this.onExitRideClick);
    this.rotateBtn.removeEventListener('click', this.onRotateClick);
    this.topDownBtn.removeEventListener('click', this.onTopDownClick);
    this.resetCamBtn.removeEventListener('click', this.onResetCamClick);

    const allBtns = this.getAllButtons();
    for (let i = 0; i < allBtns.length; i++) {
      allBtns[i].removeEventListener('pointerdown', this.stopButtonEvent);
      allBtns[i].removeEventListener('touchstart', this.stopButtonEvent);
    }

    if (this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
  }

  private createButton(className: string, action: string, innerHTML: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.setAttribute('data-action', action);
    btn.innerHTML = innerHTML.trim();
    return btn;
  }

  private getAllButtons(): HTMLButtonElement[] {
    return [
      this.interactBtn,
      this.jumpBtn,
      this.sprintBtn,
      this.eatBtn,
      this.bagBtn,
      this.mapBtn,
      this.rideCamBtn,
      this.exitRideBtn,
      this.rotateBtn,
      this.topDownBtn,
      this.resetCamBtn,
    ];
  }

  private shouldDisplayOverlay(): boolean {
    if (!this.visible) return false;
    if (this.forceVisible !== null) return this.forceVisible;
    return this.detectedTouch;
  }

  private syncVisibility(): void {
    const shown = this.shouldDisplayOverlay();
    this.container.classList.toggle('is-hidden', !shown);
    this.playLayer.classList.toggle('is-hidden', !shown || this.mode !== 'play');
    this.buildLayer.classList.toggle('is-hidden', !shown || this.mode !== 'build');
  }

  private resetStick(): void {
    const wasActive = this.stickPointerId !== null;
    this.stickPointerId = null;
    this.stickZone.classList.remove('is-active');
    this.stickBase.style.transform = 'translate3d(0, 0, 0)';
    this.stickPuck.style.transform = 'translate3d(0, 0, 0)';
    if (wasActive) {
      this.callbacks.onMoveInput(0, 0);
    }
  }

  private resetActiveTouchInputs(): void {
    this.resetStick();
    this.lookPointerId = null;
    if (this.sprintActive) {
      this.sprintActive = false;
      this.sprintBtn.classList.remove('is-active');
      this.sprintBtn.setAttribute('aria-pressed', 'false');
      this.callbacks.onSprintToggle(false);
    }
  }

  private bindEvents(): void {
    window.addEventListener('pointermove', this.onWindowPointerMove);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointercancel', this.onWindowPointerUp);
    window.addEventListener('blur', this.onWindowBlur);

    // Auto-reveal on hybrid laptops/tablets when the user physically touches the screen
    if (!this.detectedTouch) {
      window.addEventListener('touchstart', this.onFirstTouchDetected, { passive: true });
    }

    this.stickZone.addEventListener('pointerdown', this.onStickPointerDown);
    this.lookPad.addEventListener('pointerdown', this.onLookPointerDown);

    const allBtns = this.getAllButtons();
    for (let i = 0; i < allBtns.length; i++) {
      allBtns[i].addEventListener('pointerdown', this.stopButtonEvent);
      allBtns[i].addEventListener('touchstart', this.stopButtonEvent, { passive: true });
    }

    this.interactBtn.addEventListener('click', this.onInteractClick);
    this.jumpBtn.addEventListener('click', this.onJumpClick);
    this.sprintBtn.addEventListener('click', this.onSprintClick);
    this.eatBtn.addEventListener('click', this.onEatClick);
    this.bagBtn.addEventListener('click', this.onBagClick);
    this.mapBtn.addEventListener('click', this.onMapClick);
    this.rideCamBtn.addEventListener('click', this.onRideCamClick);
    this.exitRideBtn.addEventListener('click', this.onExitRideClick);
    this.rotateBtn.addEventListener('click', this.onRotateClick);
    this.topDownBtn.addEventListener('click', this.onTopDownClick);
    this.resetCamBtn.addEventListener('click', this.onResetCamClick);
  }

  private readonly onFirstTouchDetected = (): void => {
    this.detectedTouch = true;
    window.removeEventListener('touchstart', this.onFirstTouchDetected);
    this.syncVisibility();
  };

  private readonly onWindowBlur = (): void => {
    this.resetActiveTouchInputs();
  };

  private readonly stopButtonEvent = (e: Event): void => {
    e.stopPropagation();
  };

  private readonly onStickPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.stickPointerId !== null || this.isRiding) return;

    e.preventDefault();
    e.stopPropagation();

    this.stickPointerId = e.pointerId;
    this.stickZone.classList.add('is-active');

    try {
      this.stickZone.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvent capture errors in non-browser test runners
    }

    // Floating stick origin: gently shift base toward thumb touch point within zone
    const rect = this.stickZone.getBoundingClientRect();
    const zoneCenterX = rect.left + rect.width * 0.5;
    const zoneCenterY = rect.top + rect.height * 0.5;
    const floatX = Math.max(-STICK_FLOAT_CLAMP, Math.min(STICK_FLOAT_CLAMP, e.clientX - zoneCenterX));
    const floatY = Math.max(-STICK_FLOAT_CLAMP, Math.min(STICK_FLOAT_CLAMP, e.clientY - zoneCenterY));

    this.stickCenterX = zoneCenterX + floatX;
    this.stickCenterY = zoneCenterY + floatY;
    this.stickBase.style.transform = `translate3d(${floatX.toFixed(1)}px, ${floatY.toFixed(1)}px, 0)`;

    this.updateStickFromPoint(e.clientX, e.clientY);
  };

  private readonly onLookPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.lookPointerId !== null) return;

    e.preventDefault();
    e.stopPropagation();

    this.lookPointerId = e.pointerId;
    this.lastLookX = e.clientX;
    this.lastLookY = e.clientY;

    try {
      this.lookPad.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvent capture errors
    }
  };

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    if (this.stickPointerId !== null && e.pointerId === this.stickPointerId) {
      e.preventDefault();
      this.updateStickFromPoint(e.clientX, e.clientY);
      return;
    }

    if (this.lookPointerId !== null && e.pointerId === this.lookPointerId) {
      e.preventDefault();
      const dx = e.clientX - this.lastLookX;
      const dy = e.clientY - this.lastLookY;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      if (dx !== 0 || dy !== 0) {
        this.callbacks.onLookDelta(dx, dy);
      }
    }
  };

  private readonly onWindowPointerUp = (e: PointerEvent): void => {
    if (this.stickPointerId !== null && e.pointerId === this.stickPointerId) {
      this.resetStick();
    }
    if (this.lookPointerId !== null && e.pointerId === this.lookPointerId) {
      this.lookPointerId = null;
    }
  };

  private updateStickFromPoint(clientX: number, clientY: number): void {
    const rawDx = clientX - this.stickCenterX;
    const rawDy = clientY - this.stickCenterY;
    const dist = Math.hypot(rawDx, rawDy);

    let clampedX = rawDx;
    let clampedY = rawDy;
    if (dist > STICK_MAX_RADIUS && dist > 0.0001) {
      const scale = STICK_MAX_RADIUS / dist;
      clampedX = rawDx * scale;
      clampedY = rawDy * scale;
    }

    this.stickPuck.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;

    const normX = Math.max(-1, Math.min(1, clampedX / STICK_MAX_RADIUS));
    // Screen Y points down; forward Z is +1 when dragging thumb upward
    const normZ = Math.max(-1, Math.min(1, -clampedY / STICK_MAX_RADIUS));
    this.callbacks.onMoveInput(normX, normZ);
  }

  private readonly onInteractClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onInteract();
  };

  private readonly onJumpClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onJump();
  };

  private readonly onSprintClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.sprintActive = !this.sprintActive;
    this.sprintBtn.classList.toggle('is-active', this.sprintActive);
    this.sprintBtn.setAttribute('aria-pressed', String(this.sprintActive));
    this.callbacks.onSprintToggle(this.sprintActive);
  };

  private readonly onEatClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onEat();
  };

  private readonly onBagClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onOpenBackpack();
  };

  private readonly onMapClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onOpenParkGuide();
  };

  private readonly onRideCamClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onToggleRideCamera();
  };

  private readonly onExitRideClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onExitRide();
  };

  private readonly onRotateClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onRotateBuild();
  };

  private readonly onTopDownClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onTopDownPreset();
  };

  private readonly onResetCamClick = (e: MouseEvent): void => {
    e.stopPropagation();
    this.callbacks.onResetCamera();
  };
}
