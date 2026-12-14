import { CarnivalGameType } from '../types';
import { SoundEngine } from '../audio/SoundEngine';

const CANVAS_W = 780;
const CANVAS_H = 470;

interface ScoreBreakdownRow {
  label: string;
  points: string;
  swatch: string;
}

interface GameInstructions {
  objective: string;
  desktopControls: string;
  touchControls: string;
  scoringRows: ScoreBreakdownRow[];
  comboRule: string;
  payoutFormula: string;
  payoutMin: string;
  proTip: string;
}

interface GameMeta {
  title: string;
  subtitle: string;
  accent: string;
  controlsHint: string;
  instructions: GameInstructions;
}

const CG_STYLE_ID = 'tpw-cg-layout-styles';

const CG_LAYOUT_CSS = `
.tpw-carnival-modal.tpw-cg-modal {
  width: min(1090px, 100%);
  max-height: calc(100vh - 24px);
  overflow-y: auto;
}

.tpw-cg-stage-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  align-items: stretch;
  background: #0b1020;
}

.tpw-cg-canvas-wrap {
  min-width: 0;
  align-self: center;
}

.tpw-cg-canvas {
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.tpw-cg-instructions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  background: rgba(15, 21, 34, 0.96);
  border-left: 1px solid var(--glass-border, rgba(255, 255, 255, 0.11));
  color: var(--text-secondary, #cbd5e1);
  font-size: 11.5px;
  line-height: 1.38;
  overflow-y: auto;
}

.tpw-cg-inst-header {
  display: flex;
  align-items: center;
  gap: 7px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.11));
}

.tpw-cg-inst-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--game-accent, #ff6b4a);
  box-shadow: 0 0 10px var(--game-accent, #ff6b4a);
  flex-shrink: 0;
}

.tpw-cg-inst-title {
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-primary, #f8fafc);
}

.tpw-cg-inst-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tpw-cg-inst-label {
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted, #94a3b8);
}

.tpw-cg-inst-text {
  color: var(--text-secondary, #cbd5e1);
  font-size: 11.5px;
  line-height: 1.38;
}

.tpw-cg-controls-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.tpw-cg-control-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border-radius: var(--radius-sm, 8px);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.tpw-cg-device-tag {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.tpw-cg-device-touch {
  background: rgba(34, 211, 197, 0.16);
  color: var(--teal, #22d3c5);
}

.tpw-cg-score-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tpw-cg-score-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 7px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.035);
}

.tpw-cg-score-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary, #cbd5e1);
  font-size: 11px;
}

.tpw-cg-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tpw-cg-score-pts {
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-primary, #f8fafc);
  white-space: nowrap;
}

.tpw-cg-combo-note {
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--teal, #22d3c5);
  padding: 2px 2px 0;
}

.tpw-cg-payout-box {
  padding: 7px 9px;
  border-radius: var(--radius-sm, 8px);
  background: rgba(251, 191, 36, 0.08);
  border: 1px solid rgba(251, 191, 36, 0.28);
}

.tpw-cg-payout-formula {
  font-family: var(--font-display, 'Space Grotesk', system-ui, sans-serif);
  font-size: 12px;
  font-weight: 700;
  color: var(--gold, #fbbf24);
}

.tpw-cg-payout-min {
  font-size: 10.5px;
  color: #fde68a;
}

.tpw-cg-payout-redeem {
  font-size: 10.5px;
  color: var(--text-secondary, #cbd5e1);
  margin-top: 2px;
}

.tpw-cg-tip-box {
  padding: 7px 9px;
  border-radius: var(--radius-sm, 8px);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 3px solid var(--game-accent, #ff6b4a);
}

.tpw-cg-tip-box .tpw-cg-inst-label {
  color: var(--game-accent, #ff6b4a);
}

@media (max-width: 900px) {
  .tpw-carnival-backdrop {
    padding: 10px;
    align-items: flex-start;
    overflow-y: auto;
  }

  .tpw-carnival-modal.tpw-cg-modal {
    max-height: none;
    margin: auto 0;
  }

  .tpw-cg-stage-layout {
    grid-template-columns: 1fr;
  }

  .tpw-cg-instructions {
    border-left: none;
    border-top: 1px solid var(--glass-border, rgba(255, 255, 255, 0.11));
    overflow-y: visible;
  }

  .tpw-cg-controls-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
}

@media (max-width: 560px) {
  .tpw-cg-controls-list {
    grid-template-columns: 1fr;
  }

  .tpw-carnival-header {
    padding: 10px 12px;
    gap: 10px;
  }

  .tpw-carnival-stats {
    flex-wrap: wrap;
    gap: 6px;
  }

  .tpw-cstat {
    min-width: 58px;
    padding: 4px 8px;
  }
}
`;

const GAME_META: Record<CarnivalGameType, GameMeta> = {
  ring_toss: {
    title: 'Neon Ring Toss',
    subtitle: 'Ring the glowing bottles — aim for the elevated Gold Bottle (35 pts)!',
    accent: '#ff6b4a',
    controlsHint:
      'Desktop: Aim with Mouse or ←/→ · Hold & Release Click or [Space] · Touch: Hold, Slide to Aim & Release',
    instructions: {
      objective:
        'Land 8 neon rings onto the glowing bottle necks — target the elevated Gold Bottle in the back for huge points!',
      desktopControls:
        'Move mouse (or A/D, ←/→) to aim horizontally. Hold & release Left Click or [Space] to charge the ARC meter and toss.',
      touchControls:
        'Touch & hold on the stage to charge power, slide your finger horizontally to aim, and lift to toss the ring.',
      scoringRows: [
        { label: 'Front Neon Bottles (×4)', points: '10 pts', swatch: '#22d3c5' },
        { label: 'Elevated Gold Bottle', points: '35 pts', swatch: '#fbbf24' },
        { label: 'Consecutive Streak Bonus', points: '+5 / hit', swatch: '#ff6b4a' },
      ],
      comboRule:
        'Chain rings in a row for +5 bonus pts per streak (+5, +10, +15…). Rim clinks or misses reset your streak.',
      payoutFormula: 'Score × 0.8 = 🎟 Tickets',
      payoutMin: 'Min 10 🎟 guaranteed per round',
      proTip:
        'Watch the right-side ARC meter: release inside the teal FRONT band (~43%) for steady combos, or time the amber GOLD★ band (~79%) dead-center for 35-pt jackpots!',
    },
  },
  balloon_dart: {
    title: 'Balloon Pop Blitz',
    subtitle: 'Pop drifting balloons & shimmering 3× Gold Balloons for massive combos!',
    accent: '#22d3c5',
    controlsHint:
      'Desktop: Aim & Click to Throw Darts · Touch: Tap Directly on Balloons to Pop Instantly',
    instructions: {
      objective:
        'Pop as many drifting balloons as possible in 25 seconds while protecting your combo multiplier!',
      desktopControls:
        'Move mouse to aim the neon crosshair and Left Click rapidly to throw unlimited darts.',
      touchControls:
        'Tap anywhere on a balloon to snap the crosshair and throw a dart immediately — rapid tapping works!',
      scoringRows: [
        { label: 'Normal Neon Balloon', points: '10 pts', swatch: '#22d3c5' },
        { label: 'Gold 3× Bonus Balloon', points: '30 pts', swatch: '#fbbf24' },
        { label: 'Streak Multiplier', points: 'Up to 4×', swatch: '#ff6b4a' },
      ],
      comboRule:
        '2+ hits = 2× · 4+ hits = 3× · 7+ hits = 4× (up to 120 pts per Gold Balloon!). Missing a dart resets streak to 1×.',
      payoutFormula: 'Score × 0.7 = 🎟 Tickets',
      payoutMin: 'Min 12 🎟 guaranteed per round',
      proTip:
        'Build a 7-hit streak on slower neon balloons first to unlock the 4× multiplier, then snipe fast Gold 3× Balloons for 120 pts each!',
    },
  },
  shooting_gallery: {
    title: 'Starlight Shooting Gallery',
    subtitle: 'Blast sliding ducks, spinning neon stars, and popup 40-pt bullseyes!',
    accent: '#fbbf24',
    controlsHint:
      'Desktop: Aim & Click to Fire Blaster · Touch: Tap Any Target to Snap-Aim & Blast',
    instructions: {
      objective:
        'Blast gliding ducks, spinning neon stars, and popup parapet bullseyes in 25 seconds for top arcade scores!',
      desktopControls:
        'Aim the golden reticle with your mouse and Left Click to fire the rapid arcade laser blaster.',
      touchControls:
        'Tap directly on any moving target or popup bullseye to snap the reticle and fire instantly!',
      scoringRows: [
        { label: 'Lower Rail Ducks', points: '15 pts', swatch: '#ff6b4a' },
        { label: 'Upper Rail Spinning Stars', points: '25 pts', swatch: '#22d3c5' },
        { label: 'Popup Parapet Bullseyes', points: '40 pts', swatch: '#f43f5e' },
      ],
      comboRule:
        '2+ hits = 2× · 4+ hits = 3× · 7+ hits = 4× (up to 160 pts per Bullseye!). Missing a shot resets streak to 1×.',
      payoutFormula: 'Score × 0.75 = 🎟 Tickets',
      payoutMin: 'Min 15 🎟 guaranteed per round',
      proTip:
        'Keep an eye on the top parapet — popup Bullseyes (40 pts) only stay up briefly, and hitting one at a 4× streak awards a huge 160 pts!',
    },
  },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'rect' | 'ring';
  rot: number;
  vrot: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

// === RING TOSS TYPES ===
interface Bottle {
  x: number; // world X in [-1..1]
  z: number; // depth in [0..1] (0 = near counter, 1 = far back)
  points: number;
  isGold: boolean;
  color: string;
  glow: string;
  ringedCount: number;
  wobble: number;
}

interface ThrownRing {
  x: number; // world X [-1.2..1.2]
  y: number; // height above table [0..1.5]
  z: number; // depth [0..1.25]
  vx: number;
  vy: number;
  vz: number;
  color: string;
  state: 'flying' | 'ringed' | 'bounced' | 'settled';
  targetBottleIdx: number;
  settleTimer: number;
  rot: number;
}

// === BALLOON DART TYPES ===
interface Balloon {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  bobPhase: number;
  color: string;
  highlight: string;
  isGold: boolean;
  points: number;
}

interface FlyingDart {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number; // 0..1
  duration: number;
  stuck: boolean;
  stuckLife: number;
}

// === SHOOTING GALLERY TYPES ===
interface GalleryTarget {
  kind: 'duck' | 'star' | 'bullseye';
  x: number;
  y: number;
  baseY: number;
  vx: number;
  radius: number;
  points: number;
  color: string;
  railIndex: number; // 0 = lower, 1 = upper, 2 = popup
  flipped: boolean;
  flipAnim: number; // 0 = upright, 1 = flat down
  resetTimer: number;
  // Popup specific
  popupProgress: number; // 0 = hidden, 1 = up
  popupHoldTimer: number;
  popupCooldown: number;
  spinAngle: number;
}

interface TracerBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

export class CarnivalGameController {
  private parent: HTMLElement;
  private overlay: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudScoreEl: HTMLElement | null = null;
  private hudComboEl: HTMLElement | null = null;
  private hudRemainEl: HTMLElement | null = null;
  private hudRemainLabelEl: HTMLElement | null = null;
  private hudTicketsEl: HTMLElement | null = null;
  private summaryEl: HTMLDivElement | null = null;

  private active = false;
  private gameType: CarnivalGameType = 'ring_toss';
  private sound: SoundEngine | null = null;
  private onCompleteCb: ((ticketsWon: number, score: number) => void) | null = null;
  private onCloseCb: (() => void) | null = null;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;

  // Shared game session state
  private score = 0;
  private combo = 0;
  private bestCombo = 0;
  private hits = 0;
  private roundOver = false;
  private roundCompletedNotified = false;
  private shakeTime = 0;
  private shakeIntensity = 0;

  private mouseX = CANVAS_W * 0.5;
  private mouseY = CANVAS_H * 0.5;
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];

  // Ring Toss state
  private ringsLeft = 8;
  private aimNormX = 0; // -1..1
  private charging = false;
  private chargeValue = 0;
  private chargeDir = 1;
  private bottles: Bottle[] = [];
  private rings: ThrownRing[] = [];
  private arrowLeftHeld = false;
  private arrowRightHeld = false;

  // Balloon Dart state
  private timeLeft = 25;
  private balloons: Balloon[] = [];
  private darts: FlyingDart[] = [];
  private nextBalloonId = 1;
  private balloonSpawnAcc = 0;

  // Shooting Gallery state
  private galleryTargets: GalleryTarget[] = [];
  private tracers: TracerBeam[] = [];
  private muzzleFlash = 0;
  private blasterRecoil = 0;

  // Pointer / touch tracking state
  private activePointerId: number | null = null;

  // Bound event listeners
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerMoveWindow: (e: PointerEvent) => void;
  private boundPointerUpWindow: (e: PointerEvent) => void;
  private boundPointerCancelWindow: (e: PointerEvent) => void;

  constructor(parent: HTMLElement = document.body) {
    this.parent = parent;
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundPointerMoveWindow = this.handleWindowPointerMove.bind(this);
    this.boundPointerUpWindow = this.handlePointerUp.bind(this);
    this.boundPointerCancelWindow = this.handlePointerCancel.bind(this);
  }

  public isOpen(): boolean {
    return this.active;
  }

  public open(
    gameType: CarnivalGameType,
    sound: SoundEngine,
    onComplete: (ticketsWon: number, score: number) => void,
    onClose: () => void
  ): void {
    if (this.active) {
      this.close();
    }

    this.gameType = gameType;
    this.sound = sound;
    this.onCompleteCb = onComplete;
    this.onCloseCb = onClose;
    this.active = true;

    this.ensureStylesInjected();
    this.buildModalDOM();
    this.initRound();

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('pointermove', this.boundPointerMoveWindow);
    window.addEventListener('pointerup', this.boundPointerUpWindow);
    window.addEventListener('pointercancel', this.boundPointerCancelWindow);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public close(): void {
    if (!this.active) return;
    this.active = false;
    this.activePointerId = null;
    this.charging = false;
    this.chargeValue = 0;
    this.arrowLeftHeld = false;
    this.arrowRightHeld = false;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('pointermove', this.boundPointerMoveWindow);
    window.removeEventListener('pointerup', this.boundPointerUpWindow);
    window.removeEventListener('pointercancel', this.boundPointerCancelWindow);

    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
    this.canvas = null;
    this.ctx = null;
    this.summaryEl = null;

    const cb = this.onCloseCb;
    this.onCloseCb = null;
    this.onCompleteCb = null;
    if (cb) cb();
  }

  private ensureStylesInjected(): void {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(CG_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = CG_STYLE_ID;
    style.textContent = CG_LAYOUT_CSS;
    document.head.appendChild(style);
  }

  private renderInstructionsPanel(meta: GameMeta): string {
    const inst = meta.instructions;
    const scoreRowsHtml = inst.scoringRows
      .map(
        (row) => `
          <div class="tpw-cg-score-row">
            <span class="tpw-cg-score-name">
              <span class="tpw-cg-dot" style="background:${row.swatch}; box-shadow: 0 0 8px ${row.swatch};"></span>
              <span>${row.label}</span>
            </span>
            <span class="tpw-cg-score-pts">${row.points}</span>
          </div>
        `
      )
      .join('');

    return `
      <aside class="tpw-cg-instructions" aria-label="How to Play ${meta.title}" data-cg-instructions="${this.gameType}">
        <div class="tpw-cg-inst-header">
          <span class="tpw-cg-inst-dot"></span>
          <h3 class="tpw-cg-inst-title">How to Play</h3>
        </div>

        <div class="tpw-cg-inst-section">
          <span class="tpw-cg-inst-label">Objective</span>
          <p class="tpw-cg-inst-text">${inst.objective}</p>
        </div>

        <div class="tpw-cg-inst-section">
          <span class="tpw-cg-inst-label">Controls</span>
          <div class="tpw-cg-controls-list">
            <div class="tpw-cg-control-row">
              <span class="tpw-cg-device-tag">Desktop</span>
              <span class="tpw-cg-inst-text">${inst.desktopControls}</span>
            </div>
            <div class="tpw-cg-control-row">
              <span class="tpw-cg-device-tag tpw-cg-device-touch">Mobile / Touch</span>
              <span class="tpw-cg-inst-text">${inst.touchControls}</span>
            </div>
          </div>
        </div>

        <div class="tpw-cg-inst-section">
          <span class="tpw-cg-inst-label">Scoring &amp; Combos</span>
          <div class="tpw-cg-score-list">${scoreRowsHtml}</div>
          <p class="tpw-cg-combo-note">${inst.comboRule}</p>
        </div>

        <div class="tpw-cg-inst-section tpw-cg-payout-box">
          <span class="tpw-cg-inst-label">Ticket Payout</span>
          <div class="tpw-cg-payout-formula">${inst.payoutFormula}</div>
          <div class="tpw-cg-payout-min">${inst.payoutMin}</div>
          <p class="tpw-cg-payout-redeem">Redeem 🎟 at the <strong>Grand Prize Exchange</strong> booth for wearables &amp; park perks!</p>
        </div>

        <div class="tpw-cg-inst-section tpw-cg-tip-box">
          <span class="tpw-cg-inst-label">Pro Tip</span>
          <p class="tpw-cg-inst-text">${inst.proTip}</p>
        </div>
      </aside>
    `;
  }

  private buildModalDOM(): void {
    const meta = GAME_META[this.gameType];

    const overlay = document.createElement('div');
    overlay.className = 'tpw-modal-backdrop tpw-carnival-backdrop';
    overlay.innerHTML = `
      <div class="tpw-carnival-modal tpw-cg-modal" style="--game-accent: ${meta.accent}">
        <div class="tpw-carnival-header">
          <div class="tpw-carnival-title-group">
            <span class="tpw-carnival-badge">CARNIVAL MINI-GAME</span>
            <h2 class="tpw-carnival-title">${meta.title}</h2>
            <p class="tpw-carnival-subtitle">${meta.subtitle}</p>
          </div>
          <div class="tpw-carnival-stats">
            <div class="tpw-cstat">
              <span class="tpw-cstat-label">SCORE</span>
              <span class="tpw-cstat-value" data-stat="score">0</span>
            </div>
            <div class="tpw-cstat">
              <span class="tpw-cstat-label">COMBO</span>
              <span class="tpw-cstat-value tpw-cstat-accent" data-stat="combo">1×</span>
            </div>
            <div class="tpw-cstat">
              <span class="tpw-cstat-label" data-stat="remain-label">${this.gameType === 'ring_toss' ? 'RINGS' : 'TIME'}</span>
              <span class="tpw-cstat-value" data-stat="remain">${this.gameType === 'ring_toss' ? '8' : '25.0s'}</span>
            </div>
            <div class="tpw-cstat">
              <span class="tpw-cstat-label">EST. TICKETS</span>
              <span class="tpw-cstat-value tpw-cstat-gold" data-stat="tickets">🎟 10</span>
            </div>
          </div>
          <button type="button" class="tpw-modal-close" aria-label="Close game">&times;</button>
        </div>
        <div class="tpw-cg-stage-layout">
          <div class="tpw-carnival-stage tpw-cg-canvas-wrap">
            <canvas class="tpw-carnival-canvas tpw-cg-canvas"></canvas>
            <div class="tpw-carnival-summary is-hidden"></div>
          </div>
          ${this.renderInstructionsPanel(meta)}
        </div>
        <div class="tpw-carnival-footer">
          <span class="tpw-carnival-hint">${meta.controlsHint}</span>
          <span class="tpw-carnival-esc">[ESC] Exit Booth</span>
        </div>
      </div>
    `;

    this.parent.appendChild(overlay);
    this.overlay = overlay;

    const canvas = overlay.querySelector<HTMLCanvasElement>('.tpw-carnival-canvas');
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = CANVAS_W * dpr;
      canvas.height = CANVAS_H * dpr;
      canvas.style.touchAction = 'none';
      canvas.style.userSelect = 'none';
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        this.ctx = ctx;
      }
      this.canvas = canvas;

      canvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
      canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      canvas.addEventListener('pointercancel', (e) => this.handlePointerCancel(e));
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    this.hudScoreEl = overlay.querySelector('[data-stat="score"]');
    this.hudComboEl = overlay.querySelector('[data-stat="combo"]');
    this.hudRemainEl = overlay.querySelector('[data-stat="remain"]');
    this.hudRemainLabelEl = overlay.querySelector('[data-stat="remain-label"]');
    this.hudTicketsEl = overlay.querySelector('[data-stat="tickets"]');
    this.summaryEl = overlay.querySelector<HTMLDivElement>('.tpw-carnival-summary');

    const closeBtn = overlay.querySelector<HTMLButtonElement>('.tpw-modal-close');
    closeBtn?.addEventListener('click', () => {
      this.sound?.playClick();
      this.close();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.sound?.playClick();
        this.close();
      }
    });
  }

  private initRound(): void {
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.hits = 0;
    this.roundOver = false;
    this.roundCompletedNotified = false;
    this.elapsed = 0;
    this.shakeTime = 0;
    this.particles = [];
    this.popups = [];
    this.activePointerId = null;

    if (this.summaryEl) {
      this.summaryEl.classList.add('is-hidden');
      this.summaryEl.innerHTML = '';
    }

    if (this.gameType === 'ring_toss') {
      this.initRingToss();
    } else if (this.gameType === 'balloon_dart') {
      this.initBalloonDart();
    } else {
      this.initShootingGallery();
    }

    this.syncHUD();
  }

  private computeTicketPayout(): number {
    if (this.gameType === 'ring_toss') {
      return Math.max(10, Math.round(this.score * 0.8));
    }
    if (this.gameType === 'balloon_dart') {
      return Math.max(12, Math.round(this.score * 0.7));
    }
    return Math.max(15, Math.round(this.score * 0.75));
  }

  private syncHUD(): void {
    if (this.hudScoreEl) this.hudScoreEl.textContent = String(this.score);
    const mult = this.getComboMultiplier();
    if (this.hudComboEl) {
      this.hudComboEl.textContent = this.combo >= 2 ? `${mult}× (${this.combo})` : '1×';
    }
    if (this.hudRemainLabelEl) {
      this.hudRemainLabelEl.textContent = this.gameType === 'ring_toss' ? 'RINGS' : 'TIME';
    }
    if (this.hudRemainEl) {
      this.hudRemainEl.textContent =
        this.gameType === 'ring_toss'
          ? String(this.ringsLeft)
          : `${Math.max(0, this.timeLeft).toFixed(1)}s`;
    }
    if (this.hudTicketsEl) {
      this.hudTicketsEl.textContent = `🎟 ${this.computeTicketPayout()}`;
    }
  }

  private getComboMultiplier(): number {
    if (this.combo >= 7) return 4;
    if (this.combo >= 4) return 3;
    if (this.combo >= 2) return 2;
    return 1;
  }

  private finishRound(): void {
    if (this.roundOver) return;
    this.roundOver = true;
    this.charging = false;
    this.chargeValue = 0;
    this.activePointerId = null;
    const tickets = this.computeTicketPayout();
    this.sound?.playTicketWin();

    // Celebratory confetti burst
    for (let i = 0; i < 42; i++) {
      this.particles.push({
        x: CANVAS_W * 0.5 + (Math.random() - 0.5) * 260,
        y: CANVAS_H * 0.38,
        vx: (Math.random() - 0.5) * 320,
        vy: -140 - Math.random() * 240,
        size: 5 + Math.random() * 5,
        color: ['#ff6b4a', '#22d3c5', '#fbbf24', '#38bdf8', '#fb7185'][i % 5],
        life: 0,
        maxLife: 1.4 + Math.random() * 0.6,
        gravity: 340,
        shape: 'rect',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
      });
    }

    if (!this.roundCompletedNotified && this.onCompleteCb) {
      this.roundCompletedNotified = true;
      this.onCompleteCb(tickets, this.score);
    }

    if (this.summaryEl) {
      const rank =
        this.score >= 220
          ? 'SUPERSTAR!'
          : this.score >= 120
            ? 'BOARDWALK PRO'
            : this.score >= 50
              ? 'NICE PLAY!'
              : 'GOOD EFFORT!';

      this.summaryEl.innerHTML = `
        <div class="tpw-summary-card">
          <div class="tpw-summary-rank">${rank}</div>
          <div class="tpw-summary-tickets">
            <span class="tpw-ticket-icon">🎟</span>
            <span>+${tickets} TICKETS WON</span>
          </div>
          <div class="tpw-summary-grid">
            <div><span class="lbl">FINAL SCORE</span><strong>${this.score}</strong></div>
            <div><span class="lbl">HITS</span><strong>${this.hits}</strong></div>
            <div><span class="lbl">BEST STREAK</span><strong>${this.bestCombo}</strong></div>
          </div>
          <div class="tpw-summary-actions">
            <button type="button" class="tpw-btn tpw-btn-primary" data-action="replay">Play Again</button>
            <button type="button" class="tpw-btn tpw-btn-ghost" data-action="exit">Back to Park</button>
          </div>
        </div>
      `;
      this.summaryEl.classList.remove('is-hidden');

      this.summaryEl
        .querySelector('[data-action="replay"]')
        ?.addEventListener('click', () => {
          this.sound?.playClick();
          this.initRound();
        });
      this.summaryEl
        .querySelector('[data-action="exit"]')
        ?.addEventListener('click', () => {
          this.sound?.playClick();
          this.close();
        });
    }

    this.syncHUD();
  }

  // =========================================================================
  // INPUT HANDLERS (DESKTOP MOUSE / KEYBOARD + FULL MOBILE POINTER EVENTS)
  // =========================================================================

  private getPointerId(e: PointerEvent): number {
    return typeof e.pointerId === 'number' ? e.pointerId : 0;
  }

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } {
    if (!this.canvas) return { x: CANVAS_W * 0.5, y: CANVAS_H * 0.5 };
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return {
        x: Math.max(0, Math.min(CANVAS_W, e.clientX || CANVAS_W * 0.5)),
        y: Math.max(0, Math.min(CANVAS_H, e.clientY || CANVAS_H * 0.5)),
      };
    }
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: Math.max(0, Math.min(CANVAS_W, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(CANVAS_H, (e.clientY - rect.top) * scaleY)),
    };
  }

  private updatePointerPosition(e: PointerEvent): { x: number; y: number } {
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;
    if (this.gameType === 'ring_toss') {
      this.aimNormX = Math.max(-0.92, Math.min(0.92, (pt.x / CANVAS_W) * 2 - 1));
    }
    return pt;
  }

  private handlePointerMove(e: PointerEvent): void {
    const pointerId = this.getPointerId(e);
    if (this.activePointerId !== null && pointerId !== this.activePointerId) return;
    if (e.pointerType === 'touch' || this.activePointerId !== null) {
      e.preventDefault();
    }
    this.updatePointerPosition(e);
  }

  private handleWindowPointerMove(e: PointerEvent): void {
    if (!this.active || this.activePointerId === null) return;
    if (e.target === this.canvas) return;
    const pointerId = this.getPointerId(e);
    if (pointerId !== this.activePointerId) return;
    if (e.pointerType === 'touch') {
      e.preventDefault();
    }
    this.updatePointerPosition(e);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.roundOver) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const pointerId = this.getPointerId(e);
    const isTouchOrPen = e.pointerType === 'touch' || e.pointerType === 'pen';

    if (this.gameType === 'ring_toss') {
      // Ignore secondary touches while already charging a ring
      if (this.activePointerId !== null && pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.updatePointerPosition(e);

      if (this.ringsLeft > 0 && !this.charging) {
        this.activePointerId = pointerId;
        this.charging = true;
        this.chargeValue = 0.08;
        this.chargeDir = 1;
        try {
          this.canvas?.setPointerCapture?.(pointerId);
        } catch {
          // Synthetic events or unsupported environments may reject pointer capture
        }
      }
      return;
    }

    e.preventDefault();
    const pt = this.updatePointerPosition(e);

    if (isTouchOrPen) {
      // Subtle neon tap ring so touch players see immediate aim confirmation
      this.particles.push({
        x: pt.x,
        y: pt.y,
        vx: 0,
        vy: 0,
        size: 6,
        color: GAME_META[this.gameType].accent,
        life: 0,
        maxLife: 0.22,
        gravity: 0,
        shape: 'ring',
        rot: 0,
        vrot: 0,
      });
    }

    if (this.gameType === 'balloon_dart') {
      this.throwDart(pt.x, pt.y);
    } else if (this.gameType === 'shooting_gallery') {
      this.fireGalleryShot(pt.x, pt.y);
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.active) return;
    const pointerId = this.getPointerId(e);
    if (this.activePointerId !== null && pointerId !== this.activePointerId) return;

    if (this.activePointerId !== null) {
      try {
        this.canvas?.releasePointerCapture?.(this.activePointerId);
      } catch {
        // Ignore if not captured
      }
      this.activePointerId = null;
    }

    if (!this.roundOver && this.gameType === 'ring_toss' && this.charging) {
      this.releaseRingToss();
    }
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (!this.active) return;
    const pointerId = this.getPointerId(e);
    if (this.activePointerId !== null && pointerId !== this.activePointerId) return;

    if (this.activePointerId !== null) {
      try {
        this.canvas?.releasePointerCapture?.(this.activePointerId);
      } catch {
        // Ignore if not captured
      }
      this.activePointerId = null;
    }

    // Cancel active charge safely without wasting a ring on interrupted touch gestures
    if (this.gameType === 'ring_toss' && this.charging) {
      this.charging = false;
      this.chargeValue = 0;
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.active) return;

    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.sound?.playClick();
      this.close();
      return;
    }

    if (this.roundOver) return;

    if (this.gameType === 'ring_toss') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.ringsLeft > 0 && !this.charging) {
          this.charging = true;
          this.chargeValue = 0.08;
          this.chargeDir = 1;
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.arrowLeftHeld = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.arrowRightHeld = true;
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (!this.active) return;
    if (this.gameType === 'ring_toss') {
      if (e.code === 'Space' && this.charging) {
        e.preventDefault();
        this.releaseRingToss();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.arrowLeftHeld = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.arrowRightHeld = false;
      }
    }
  }

  // =========================================================================
  // FX HELPERS
  // =========================================================================

  private spawnBurst(x: number, y: number, color: string, count = 16, includeRing = true): void {
    if (includeRing) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 10,
        color,
        life: 0,
        maxLife: 0.32,
        gravity: 0,
        shape: 'ring',
        rot: 0,
        vrot: 0,
      });
    }
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 75 + Math.random() * 195;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        size: 3 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.28,
        gravity: 280,
        shape: i % 2 === 0 ? 'circle' : 'rect',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 0.95,
      scale,
    });
  }

  private triggerShake(intensity: number, duration = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  // =========================================================================
  // GAME 1: NEON RING TOSS
  // =========================================================================

  private initRingToss(): void {
    this.ringsLeft = 8;
    this.charging = false;
    this.chargeValue = 0;
    this.chargeDir = 1;
    this.rings = [];
    this.arrowLeftHeld = false;
    this.arrowRightHeld = false;

    // 4 front neon bottles (10 pts) + 1 elevated back Gold Bottle (35 pts) = 5 neon bottles
    this.bottles = [
      { x: -0.63, z: 0.46, points: 10, isGold: false, color: '#22d3c5', glow: '#22d3c5', ringedCount: 0, wobble: 0 },
      { x: -0.22, z: 0.46, points: 10, isGold: false, color: '#ff6b4a', glow: '#ff6b4a', ringedCount: 0, wobble: 0 },
      { x: 0.22, z: 0.46, points: 10, isGold: false, color: '#38bdf8', glow: '#38bdf8', ringedCount: 0, wobble: 0 },
      { x: 0.63, z: 0.46, points: 10, isGold: false, color: '#fb7185', glow: '#fb7185', ringedCount: 0, wobble: 0 },
      { x: 0.0, z: 0.84, points: 35, isGold: true, color: '#fbbf24', glow: '#fde047', ringedCount: 0, wobble: 0 },
    ];
  }

  private projectRingPoint(wx: number, wy: number, wz: number): { sx: number; sy: number; scale: number } {
    // Perspective projection over the carnival booth table
    const depth = Math.max(0, Math.min(1.4, wz));
    const scale = 1 / (1 + depth * 0.82);
    const sx = CANVAS_W * 0.5 + wx * 330 * scale;
    const tableY = 398 - depth * 172;
    const sy = tableY - wy * 185 * scale;
    return { sx, sy, scale };
  }

  private releaseRingToss(): void {
    this.charging = false;
    if (this.ringsLeft <= 0) return;

    this.ringsLeft--;
    const power = Math.max(0.12, Math.min(1, this.chargeValue));
    // Target depth scales cleanly: power ~0.46 lands at z=0.46 (front row), power ~0.82 lands at z=0.84 (gold bottle)
    const vz = 0.42 + power * 1.18;
    const vy = 1.05 + power * 0.55;
    const ringColors = ['#ff6b4a', '#22d3c5', '#fbbf24', '#38bdf8'];
    const color = ringColors[(8 - this.ringsLeft) % ringColors.length];

    this.rings.push({
      x: this.aimNormX * 0.85,
      y: 0.22,
      z: 0.02,
      vx: this.aimNormX * 0.22,
      vy,
      vz,
      color,
      state: 'flying',
      targetBottleIdx: -1,
      settleTimer: 0,
      rot: 0,
    });

    this.sound?.playClick();
    this.chargeValue = 0;
    this.syncHUD();
  }

  private updateRingToss(dt: number): void {
    if (this.arrowLeftHeld) {
      this.aimNormX = Math.max(-0.92, this.aimNormX - dt * 1.45);
    }
    if (this.arrowRightHeld) {
      this.aimNormX = Math.min(0.92, this.aimNormX + dt * 1.45);
    }

    if (this.charging) {
      this.chargeValue += this.chargeDir * dt * 1.05;
      if (this.chargeValue >= 1) {
        this.chargeValue = 1;
        this.chargeDir = -1;
      } else if (this.chargeValue <= 0.08) {
        this.chargeValue = 0.08;
        this.chargeDir = 1;
      }
    }

    for (const b of this.bottles) {
      if (b.wobble > 0) {
        b.wobble = Math.max(0, b.wobble - dt * 3.2);
      }
    }

    const gravity = 2.95;
    let anyFlying = false;

    for (const r of this.rings) {
      if (r.state === 'flying') {
        anyFlying = true;
        const prevY = r.y;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.vy -= gravity * dt;
        r.rot += dt * 4.5;

        // Check bottle landings as ring descends past bottle neck height
        if (r.vy < 0 && prevY >= 0.24 && r.y <= 0.36) {
          for (let i = 0; i < this.bottles.length; i++) {
            const b = this.bottles[i];
            const neckH = b.isGold ? 0.36 : 0.28;
            if (Math.abs(r.y - neckH) > 0.18) continue;

            const dx = Math.abs(r.x - b.x);
            const dz = Math.abs(r.z - b.z);
            const dist = Math.hypot(dx, dz * 1.15);

            if (dist < 0.145) {
              // RINGED!
              r.state = 'ringed';
              r.targetBottleIdx = i;
              r.x = b.x;
              r.z = b.z;
              r.y = 0.08 + Math.min(3, b.ringedCount) * 0.035;
              b.ringedCount++;
              b.wobble = 1;

              this.hits++;
              this.combo++;
              this.bestCombo = Math.max(this.bestCombo, this.combo);
              const streakBonus = this.combo > 1 ? (this.combo - 1) * 5 : 0;
              const pts = b.points + streakBonus;
              this.score += pts;

              const proj = this.projectRingPoint(b.x, neckH + 0.05, b.z);
              this.spawnBurst(proj.sx, proj.sy, b.color, b.isGold ? 28 : 16);
              this.spawnPopup(
                proj.sx,
                proj.sy - 14,
                b.isGold ? `+${pts} GOLD RING!` : `+${pts} RINGED!`,
                b.isGold ? '#fde047' : '#22d3c5',
                b.isGold ? 1.3 : 1.05
              );

              this.sound?.playRingClink();
              if (b.isGold) {
                this.sound?.playTicketWin();
                this.triggerShake(7, 0.2);
              } else {
                this.triggerShake(3, 0.1);
              }
              this.syncHUD();
              break;
            } else if (dist < 0.24) {
              // Rim clink bounce!
              r.state = 'bounced';
              r.vx = (r.x - b.x) * 2.2 + (Math.random() - 0.5) * 0.3;
              r.vy = 0.55;
              r.vz = -0.35;
              b.wobble = 0.7;
              this.combo = 0;

              const proj = this.projectRingPoint(r.x, r.y, r.z);
              this.spawnBurst(proj.sx, proj.sy, '#ffffff', 8, false);
              this.spawnPopup(proj.sx, proj.sy - 8, 'CLINK!', '#cbd5e1', 0.9);
              this.sound?.playRingClink();
              this.syncHUD();
              break;
            }
          }
        }

        if (r.state === 'flying' && r.y <= 0.02) {
          r.y = 0.02;
          r.state = 'settled';
          r.settleTimer = 0;
          this.combo = 0;
          this.syncHUD();
        }
      } else if (r.state === 'bounced') {
        anyFlying = true;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.vy -= gravity * dt;
        r.rot += dt * 7;
        if (r.y <= 0.02) {
          r.y = 0.02;
          r.state = 'settled';
          r.settleTimer = 0;
        }
      } else {
        r.settleTimer += dt;
      }
    }

    if (!this.roundOver && this.ringsLeft === 0 && !anyFlying) {
      this.finishRound();
    }
  }

  private drawRingToss(ctx: CanvasRenderingContext2D): void {
    // Sunset coastal sky backdrop inside booth
    const sky = ctx.createLinearGradient(0, 0, 0, 260);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.55, '#1e293b');
    sky.addColorStop(1, '#3b2434');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle neon sunburst rays behind back bottle
    const sunProj = this.projectRingPoint(0, 0.45, 0.84);
    const halo = ctx.createRadialGradient(sunProj.sx, sunProj.sy, 10, sunProj.sx, sunProj.sy, 220);
    halo.addColorStop(0, 'rgba(251, 191, 36, 0.25)');
    halo.addColorStop(0.5, 'rgba(255, 107, 74, 0.1)');
    halo.addColorStop(1, 'rgba(255, 107, 74, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 40, CANVAS_W, 300);

    // Perspective wooden carnival table
    const tableGrad = ctx.createLinearGradient(0, 190, 0, CANVAS_H);
    tableGrad.addColorStop(0, '#1e2536');
    tableGrad.addColorStop(0.35, '#2b3245');
    tableGrad.addColorStop(1, '#151b28');
    ctx.fillStyle = tableGrad;
    ctx.beginPath();
    ctx.moveTo(115, 200);
    ctx.lineTo(CANVAS_W - 115, 200);
    ctx.lineTo(CANVAS_W + 40, CANVAS_H);
    ctx.lineTo(-40, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    // Glowing lane trim lines on table
    ctx.strokeStyle = 'rgba(34, 211, 197, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(115, 200);
    ctx.lineTo(25, CANVAS_H);
    ctx.moveTo(CANVAS_W - 115, 200);
    ctx.lineTo(CANVAS_W - 25, CANVAS_H);
    ctx.stroke();

    // Depth zone markers (Front Row & Gold Row)
    const frontLine = this.projectRingPoint(0, 0, 0.46);
    const backLine = this.projectRingPoint(0, 0, 0.84);
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(120, frontLine.sy);
    ctx.lineTo(CANVAS_W - 120, frontLine.sy);
    ctx.moveTo(185, backLine.sy);
    ctx.lineTo(CANVAS_W - 185, backLine.sy);
    ctx.stroke();
    ctx.restore();

    // Draw bottles sorted back-to-front (higher z first)
    const sortedBottles = [...this.bottles].sort((a, b) => b.z - a.z);
    for (const b of sortedBottles) {
      this.drawNeonBottle(ctx, b);
    }

    // Draw thrown rings (back to front)
    const sortedRings = [...this.rings].sort((a, b) => b.z - a.z);
    for (const r of sortedRings) {
      if (r.state === 'settled' && r.settleTimer > 2.4) continue;
      const alpha = r.state === 'settled' ? Math.max(0, 1 - (r.settleTimer - 1.2) / 1.2) : 1;
      const proj = this.projectRingPoint(r.x, r.y, r.z);
      const shadowProj = this.projectRingPoint(r.x, 0, r.z);

      // Shadow
      ctx.save();
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(shadowProj.sx, shadowProj.sy, 26 * proj.scale, 8 * proj.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ring hoop
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(proj.sx, proj.sy);
      const rx = 28 * proj.scale;
      const ry = (r.state === 'flying' ? 11 + Math.sin(r.rot) * 3 : 9.5) * proj.scale;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(3.5, 6.5 * proj.scale);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, -1, rx - 1, Math.max(2, ry - 1), 0, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.restore();
    }

    // Aim trajectory preview & active ready ring
    if (!this.roundOver && this.ringsLeft > 0) {
      const aimProj = this.projectRingPoint(this.aimNormX * 0.85, 0.16, 0.04);
      // Dotted guide line
      ctx.save();
      const targetZ = this.charging ? 0.18 + this.chargeValue * 0.82 : 0.46;
      const landProj = this.projectRingPoint(this.aimNormX * 0.96, 0.02, targetZ);
      ctx.strokeStyle = this.charging ? 'rgba(251, 191, 36, 0.55)' : 'rgba(34, 211, 197, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(aimProj.sx, aimProj.sy);
      ctx.quadraticCurveTo(
        (aimProj.sx + landProj.sx) * 0.5,
        Math.min(aimProj.sy, landProj.sy) - (this.charging ? 55 + this.chargeValue * 65 : 50),
        landProj.sx,
        landProj.sy
      );
      ctx.stroke();

      // Landing indicator ring when charging (highlights inside FRONT / GOLD sweet spots)
      if (this.charging) {
        const inFrontZone = this.chargeValue >= 0.36 && this.chargeValue <= 0.5;
        const inGoldZone = this.chargeValue >= 0.72 && this.chargeValue <= 0.86;
        ctx.setLineDash([]);
        ctx.strokeStyle = inGoldZone
          ? 'rgba(251, 191, 36, 0.95)'
          : inFrontZone
            ? 'rgba(34, 211, 197, 0.92)'
            : 'rgba(251, 191, 36, 0.65)';
        ctx.lineWidth = inGoldZone || inFrontZone ? 3 : 2;
        ctx.beginPath();
        ctx.ellipse(landProj.sx, landProj.sy, 22 * landProj.scale, 8 * landProj.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Ready glowing ring at player's hand
      ctx.save();
      ctx.translate(aimProj.sx, aimProj.sy + Math.sin(this.elapsed * 5) * 3);
      ctx.shadowColor = '#ff6b4a';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = '#ff6b4a';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff5ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -1, 30, 10, 0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();

      // Power meter on right edge
      this.drawRingPowerMeter(ctx);
    }

    // Top striped carnival valance
    this.drawCarnivalAwning(ctx, '#ff6b4a', '#1e293b');
  }

  private drawNeonBottle(ctx: CanvasRenderingContext2D, b: Bottle): void {
    const base = this.projectRingPoint(b.x, 0, b.z);
    const scale = base.scale * (b.isGold ? 1.18 : 1.0);
    const wobbleAngle = Math.sin(this.elapsed * 28) * b.wobble * 0.14;

    ctx.save();
    ctx.translate(base.sx, base.sy);

    // Gold pedestal for back gold bottle
    if (b.isGold) {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(0, 4, 34 * scale, 11 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Ground glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 32 * scale);
    glow.addColorStop(0, `${b.glow}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 2, 32 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(wobbleAngle);

    // Bottle silhouette
    const bw = 18 * scale;
    const bh = 62 * scale;
    const nw = 6.5 * scale;

    ctx.shadowColor = b.glow;
    ctx.shadowBlur = b.isGold ? 22 : 12;
    const bodyGrad = ctx.createLinearGradient(-bw, -bh, bw, 0);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.28, b.color);
    bodyGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bodyGrad;

    ctx.beginPath();
    ctx.moveTo(-bw, 0);
    ctx.lineTo(-bw, -bh * 0.56);
    ctx.quadraticCurveTo(-bw, -bh * 0.72, -nw, -bh * 0.8);
    ctx.lineTo(-nw, -bh);
    ctx.lineTo(nw, -bh);
    ctx.lineTo(nw, -bh * 0.8);
    ctx.quadraticCurveTo(bw, -bh * 0.72, bw, -bh * 0.56);
    ctx.lineTo(bw, 0);
    ctx.closePath();
    ctx.fill();

    // Neon rim
    ctx.strokeStyle = b.isGold ? '#fef08a' : '#ffffffaa';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Bottle label badge
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(11, 15, 23, 0.78)';
    ctx.fillRect(-bw * 0.82, -bh * 0.44, bw * 1.64, bh * 0.25);
    ctx.fillStyle = b.isGold ? '#fde047' : '#ffffff';
    ctx.font = `700 ${Math.round(13 * scale)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.isGold ? '35★' : '10', 0, -bh * 0.31);

    ctx.restore();
  }

  private drawRingPowerMeter(ctx: CanvasRenderingContext2D): void {
    const mx = CANVAS_W - 56;
    const my = 115;
    const mw = 22;
    const mh = 250;

    ctx.save();
    // Glass track
    ctx.fillStyle = 'rgba(11, 15, 23, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, mx, my, mw, mh, 11);
    ctx.fill();
    ctx.stroke();

    // Sweet-spot target ticks (Front Row ~42%, Gold Bottle ~80%)
    const frontY = my + mh * (1 - 0.43);
    const goldY = my + mh * (1 - 0.79);

    ctx.fillStyle = 'rgba(34, 211, 197, 0.32)';
    ctx.fillRect(mx + 2, frontY - 12, mw - 4, 24);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.fillRect(mx + 2, goldY - 12, mw - 4, 24);

    // Fill bar
    const fillH = mh * this.chargeValue;
    if (fillH > 1) {
      const grad = ctx.createLinearGradient(0, my + mh, 0, my);
      grad.addColorStop(0, '#22d3c5');
      grad.addColorStop(0.55, '#ff6b4a');
      grad.addColorStop(1, '#fbbf24');
      ctx.fillStyle = grad;
      this.roundRect(ctx, mx + 3, my + mh - fillH + 2, mw - 6, Math.max(4, fillH - 4), 8);
      ctx.fill();
    }

    // Tick labels
    ctx.font = '700 10px "Space Grotesk", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#22d3c5';
    ctx.fillText('FRONT', mx - 7, frontY + 3);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('GOLD★', mx - 7, goldY + 3);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('ARC', mx + mw * 0.5, my - 10);
    ctx.restore();
  }

  // =========================================================================
  // GAME 2: BALLOON POP BLITZ
  // =========================================================================

  private initBalloonDart(): void {
    this.timeLeft = 25;
    this.balloons = [];
    this.darts = [];
    this.balloonSpawnAcc = 0;

    // Seed wall with 16 vibrant drifting balloons + 2 gold bonus balloons
    for (let i = 0; i < 18; i++) {
      this.spawnBalloon(i < 2, true);
    }
  }

  private spawnBalloon(forceGold = false, randomY = false): void {
    const isGold = forceGold || Math.random() < 0.16;
    const palette = [
      { color: '#ff6b4a', highlight: '#ffbfa8' },
      { color: '#22d3c5', highlight: '#a7f3ec' },
      { color: '#38bdf8', highlight: '#bae6fd' },
      { color: '#fb7185', highlight: '#fecdd3' },
      { color: '#f97316', highlight: '#fed7aa' },
    ];
    const pick = isGold
      ? { color: '#fbbf24', highlight: '#fef9c3' }
      : palette[Math.floor(Math.random() * palette.length)];

    const rx = isGold ? 23 : 25 + Math.random() * 6;
    const ry = rx * 1.18;
    const speedScale = isGold ? 1.45 : 1.0;

    this.balloons.push({
      id: this.nextBalloonId++,
      x: 68 + Math.random() * (CANVAS_W - 136),
      y: randomY ? 98 + Math.random() * (CANVAS_H - 180) : CANVAS_H + 34,
      rx,
      ry,
      vx: (Math.random() - 0.5) * 78 * speedScale,
      vy: (-24 - Math.random() * 28) * speedScale,
      bobPhase: Math.random() * Math.PI * 2,
      color: pick.color,
      highlight: pick.highlight,
      isGold,
      points: isGold ? 30 : 10,
    });
  }

  private throwDart(tx: number, ty: number): void {
    this.darts.push({
      startX: CANVAS_W * 0.5 + (tx - CANVAS_W * 0.5) * 0.25,
      startY: CANVAS_H + 20,
      targetX: tx,
      targetY: ty,
      progress: 0,
      duration: 0.085,
      stuck: false,
      stuckLife: 0,
    });
    this.sound?.playClick();
  }

  private updateBalloonDart(dt: number): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // Move balloons and bounce softly inside pegboard area
    for (const b of this.balloons) {
      b.x += (b.vx + Math.sin(this.elapsed * 2.4 + b.bobPhase) * 20) * dt;
      b.y += b.vy * dt;

      if (b.x < 56) {
        b.x = 56;
        b.vx = Math.abs(b.vx);
      } else if (b.x > CANVAS_W - 56) {
        b.x = CANVAS_W - 56;
        b.vx = -Math.abs(b.vx);
      }

      // Wrap upward drifters back from bottom
      if (b.y < 84) {
        b.y = 84;
        b.vy = Math.abs(b.vy) * 0.85;
      } else if (b.y > CANVAS_H - 48 && b.vy > 0) {
        b.vy = -Math.abs(b.vy);
      }
    }

    // Keep board lively
    this.balloonSpawnAcc += dt;
    if (this.balloons.length < 18 && this.balloonSpawnAcc >= 0.45) {
      this.balloonSpawnAcc = 0;
      this.spawnBalloon(false, false);
    }

    // Advance darts
    for (let i = this.darts.length - 1; i >= 0; i--) {
      const d = this.darts[i];
      if (!d.stuck) {
        d.progress += dt / d.duration;
        if (d.progress >= 1) {
          d.progress = 1;
          d.stuck = true;
          this.resolveDartImpact(d);
        }
      } else {
        d.stuckLife += dt;
        if (d.stuckLife > 1.4) {
          this.darts.splice(i, 1);
        }
      }
    }

    if (this.timeLeft <= 0 && !this.roundOver) {
      this.finishRound();
    }
    this.syncHUD();
  }

  private resolveDartImpact(d: FlyingDart): void {
    // Check topmost balloon first (reverse order)
    let hitIndex = -1;
    for (let i = this.balloons.length - 1; i >= 0; i--) {
      const b = this.balloons[i];
      const nx = (d.targetX - b.x) / (b.rx * 1.12);
      const ny = (d.targetY - b.y) / (b.ry * 1.12);
      if (nx * nx + ny * ny <= 1) {
        hitIndex = i;
        break;
      }
    }

    if (hitIndex >= 0) {
      const b = this.balloons[hitIndex];
      this.balloons.splice(hitIndex, 1);
      this.hits++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const mult = this.getComboMultiplier();
      const gained = b.points * mult;
      this.score += gained;

      this.sound?.playPop();
      if (b.isGold) {
        this.sound?.playCash();
        this.triggerShake(6, 0.16);
      } else {
        this.triggerShake(2.5, 0.08);
      }

      this.spawnBurst(b.x, b.y, b.color, b.isGold ? 26 : 14);
      this.spawnPopup(
        b.x,
        b.y - 10,
        b.isGold ? `+${gained} 3× GOLD!` : mult > 1 ? `+${gained} (${mult}×)` : `+${gained}`,
        b.isGold ? '#fde047' : b.color,
        b.isGold ? 1.28 : 1.0
      );

      // Immediately queue fresh balloon
      this.spawnBalloon(false, false);
    } else {
      this.combo = 0;
      this.spawnBurst(d.targetX, d.targetY, '#94a3b8', 5, false);
    }
  }

  private drawBalloonDart(ctx: CanvasRenderingContext2D): void {
    // Warm carnival wooden pegboard wall
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#1a2030');
    bg.addColorStop(1, '#111622');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle pegboard dot matrix
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 32; x < CANVAS_W; x += 28) {
      for (let y = 72; y < CANVAS_H - 20; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wooden frame border
    ctx.strokeStyle = 'rgba(255, 107, 74, 0.38)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 56, CANVAS_W - 36, CANVAS_H - 72);

    // Draw balloons
    for (const b of this.balloons) {
      ctx.save();
      ctx.translate(b.x, b.y);

      // Swaying string
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, b.ry + 3);
      ctx.quadraticCurveTo(Math.sin(this.elapsed * 4 + b.bobPhase) * 8, b.ry + 18, 0, b.ry + 34);
      ctx.stroke();

      // Golden shimmer aura
      if (b.isGold) {
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 22 + Math.sin(this.elapsed * 10) * 6;
      }

      const grad = ctx.createRadialGradient(-b.rx * 0.3, -b.ry * 0.32, 2, 0, 0, b.ry * 1.15);
      grad.addColorStop(0, b.highlight);
      grad.addColorStop(0.55, b.color);
      grad.addColorStop(1, '#1e1b2e');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Balloon knot
      ctx.shadowBlur = 0;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(-4, b.ry - 1);
      ctx.lineTo(4, b.ry - 1);
      ctx.lineTo(0, b.ry + 6);
      ctx.closePath();
      ctx.fill();

      // Gloss reflection
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-b.rx * 0.34, -b.ry * 0.3, b.rx * 0.18, b.ry * 0.28, -0.35, 0, Math.PI * 2);
      ctx.fill();

      if (b.isGold) {
        ctx.fillStyle = '#0b0f17';
        ctx.font = '800 13px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('3×', 0, 2);
      }

      ctx.restore();
    }

    // Draw flying & stuck darts
    for (const d of this.darts) {
      const t = d.progress;
      const curX = d.startX + (d.targetX - d.startX) * t;
      const arcLift = Math.sin(t * Math.PI) * 32;
      const curY = d.startY + (d.targetY - d.startY) * t - arcLift;
      const scale = 1.6 - t * 0.75;
      const alpha = d.stuck ? Math.max(0, 1 - d.stuckLife / 1.4) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(curX, curY);
      ctx.scale(scale, scale);

      // Dart tail flights
      ctx.fillStyle = '#ff6b4a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-9, 14);
      ctx.lineTo(0, 10);
      ctx.lineTo(9, 14);
      ctx.closePath();
      ctx.fill();

      // Metallic barrel & tip
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 11);
      ctx.stroke();

      ctx.fillStyle = '#22d3c5';
      ctx.beginPath();
      ctx.arc(0, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Top striped awning
    this.drawCarnivalAwning(ctx, '#22d3c5', '#152232');

    // Crosshair reticle
    if (!this.roundOver) {
      this.drawReticle(ctx, this.mouseX, this.mouseY, '#22d3c5');
    }
  }

  // =========================================================================
  // GAME 3: STARLIGHT SHOOTING GALLERY
  // =========================================================================

  private initShootingGallery(): void {
    this.timeLeft = 25;
    this.galleryTargets = [];
    this.tracers = [];
    this.muzzleFlash = 0;
    this.blasterRecoil = 0;

    // Lower rail (y = 335): 5 painted carnival ducks gliding right
    for (let i = 0; i < 5; i++) {
      this.galleryTargets.push({
        kind: 'duck',
        x: 90 + i * 160,
        y: 332,
        baseY: 332,
        vx: 112,
        radius: 26,
        points: 15,
        color: i % 2 === 0 ? '#fbbf24' : '#ff6b4a',
        railIndex: 0,
        flipped: false,
        flipAnim: 0,
        resetTimer: 0,
        popupProgress: 1,
        popupHoldTimer: 0,
        popupCooldown: 0,
        spinAngle: 0,
      });
    }

    // Upper rail (y = 225): 4 spinning neon stars gliding left
    for (let i = 0; i < 4; i++) {
      this.galleryTargets.push({
        kind: 'star',
        x: 110 + i * 195,
        y: 222,
        baseY: 222,
        vx: -148,
        radius: 24,
        points: 25,
        color: i % 2 === 0 ? '#22d3c5' : '#38bdf8',
        railIndex: 1,
        flipped: false,
        flipAnim: 0,
        resetTimer: 0,
        popupProgress: 1,
        popupHoldTimer: 0,
        popupCooldown: 0,
        spinAngle: i * 0.9,
      });
    }

    // Top parapet (y = 122): 3 popup bullseyes (40 pts!)
    const popupXs = [185, CANVAS_W * 0.5, CANVAS_W - 185];
    popupXs.forEach((px, idx) => {
      this.galleryTargets.push({
        kind: 'bullseye',
        x: px,
        y: 122,
        baseY: 122,
        vx: 0,
        radius: 25,
        points: 40,
        color: '#f43f5e',
        railIndex: 2,
        flipped: false,
        flipAnim: 0,
        resetTimer: 0,
        popupProgress: idx === 1 ? 1 : 0,
        popupHoldTimer: idx === 1 ? 2.2 : 0,
        popupCooldown: idx === 1 ? 0 : 1.2 + idx * 1.4,
        spinAngle: 0,
      });
    });
  }

  private fireGalleryShot(tx: number, ty: number): void {
    this.muzzleFlash = 0.09;
    this.blasterRecoil = 1;

    const gunX = CANVAS_W * 0.5 + (tx - CANVAS_W * 0.5) * 0.14;
    const gunY = CANVAS_H - 22;
    this.tracers.push({
      x1: gunX,
      y1: gunY,
      x2: tx,
      y2: ty,
      life: 0,
      maxLife: 0.13,
      color: '#fde047',
    });

    // Hit test targets
    let hitTarget: GalleryTarget | null = null;
    for (const t of this.galleryTargets) {
      if (t.flipped) continue;
      if (t.kind === 'bullseye' && t.popupProgress < 0.45) continue;
      const dist = Math.hypot(tx - t.x, ty - t.y);
      if (dist <= t.radius * 1.18) {
        hitTarget = t;
        break;
      }
    }

    if (hitTarget) {
      hitTarget.flipped = true;
      hitTarget.resetTimer = hitTarget.kind === 'bullseye' ? 2.0 : 2.5;
      this.hits++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const mult = this.getComboMultiplier();
      const gained = hitTarget.points * mult;
      this.score += gained;

      this.sound?.playTargetHit();
      if (hitTarget.kind === 'bullseye') {
        this.sound?.playCash();
        this.triggerShake(6.5, 0.16);
      } else {
        this.triggerShake(3, 0.08);
      }

      this.spawnBurst(hitTarget.x, hitTarget.y, hitTarget.color, hitTarget.kind === 'bullseye' ? 24 : 14);
      this.spawnPopup(
        hitTarget.x,
        hitTarget.y - 16,
        hitTarget.kind === 'bullseye' ? `+${gained} BULLSEYE!` : `+${gained} (${mult}×)`,
        hitTarget.kind === 'bullseye' ? '#fde047' : hitTarget.color,
        hitTarget.kind === 'bullseye' ? 1.25 : 1.0
      );
    } else {
      this.combo = 0;
      this.sound?.playClick();
      this.spawnBurst(tx, ty, '#94a3b8', 6, false);
    }

    this.syncHUD();
  }

  private updateShootingGallery(dt: number): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
    this.blasterRecoil = Math.max(0, this.blasterRecoil - dt * 7);

    for (const t of this.galleryTargets) {
      if (t.kind === 'duck' || t.kind === 'star') {
        t.x += t.vx * dt;
        if (t.vx > 0 && t.x > CANVAS_W + 45) t.x = -45;
        if (t.vx < 0 && t.x < -45) t.x = CANVAS_W + 45;
        t.y = t.baseY + Math.sin(this.elapsed * 4.5 + t.x * 0.025) * 4;
        if (t.kind === 'star') {
          t.spinAngle += dt * 3.2;
        }
      } else {
        // Popup bullseye state machine
        if (!t.flipped) {
          if (t.popupHoldTimer > 0) {
            t.popupProgress = Math.min(1, t.popupProgress + dt * 6);
            t.popupHoldTimer -= dt;
            if (t.popupHoldTimer <= 0) {
              t.popupCooldown = 1.6 + Math.random() * 2.2;
            }
          } else {
            t.popupProgress = Math.max(0, t.popupProgress - dt * 5);
            t.popupCooldown -= dt;
            if (t.popupCooldown <= 0) {
              t.popupHoldTimer = 2.1 + Math.random() * 0.8;
            }
          }
        }
      }

      if (t.flipped) {
        t.flipAnim = Math.min(1, t.flipAnim + dt * 9);
        t.resetTimer -= dt;
        if (t.resetTimer <= 0) {
          t.flipped = false;
          if (t.kind === 'bullseye') {
            t.popupProgress = 0;
            t.popupHoldTimer = 0;
            t.popupCooldown = 1.4 + Math.random() * 1.8;
          }
        }
      } else {
        t.flipAnim = Math.max(0, t.flipAnim - dt * 7);
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life += dt;
      if (this.tracers[i].life >= this.tracers[i].maxLife) {
        this.tracers.splice(i, 1);
      }
    }

    if (this.timeLeft <= 0 && !this.roundOver) {
      this.finishRound();
    }
    this.syncHUD();
  }

  private drawShootingGallery(ctx: CanvasRenderingContext2D): void {
    // Deep arcade twilight backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#0b1020');
    bg.addColorStop(0.65, '#172033');
    bg.addColorStop(1, '#0e1422');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle twinkling stars in gallery backdrop
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 137) % (CANVAS_W - 60)) + 30;
      const sy = 64 + ((i * 73) % 120);
      const r = 1 + (Math.sin(this.elapsed * 3 + i) * 0.5 + 0.5) * 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top parapet shelf (for bullseyes)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 148, CANVAS_W - 80, 14);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(40, 148, CANVAS_W - 80, 2);

    // Draw bullseyes behind parapet
    for (const t of this.galleryTargets) {
      if (t.kind === 'bullseye') this.drawGalleryTarget(ctx, t);
    }
    // Parapet front lip
    ctx.fillStyle = '#273549';
    ctx.fillRect(36, 148, CANVAS_W - 72, 18);

    // Upper sliding rail
    this.drawArcadeRail(ctx, 250, '#22d3c5');
    for (const t of this.galleryTargets) {
      if (t.kind === 'star') this.drawGalleryTarget(ctx, t);
    }

    // Lower sliding rail
    this.drawArcadeRail(ctx, 360, '#ff6b4a');
    for (const t of this.galleryTargets) {
      if (t.kind === 'duck') this.drawGalleryTarget(ctx, t);
    }

    // Laser tracer beams
    for (const tr of this.tracers) {
      const alpha = 1 - tr.life / tr.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = tr.color;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3.5 * alpha;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Foreground wooden arcade counter & blaster
    ctx.fillStyle = '#141b29';
    ctx.fillRect(0, CANVAS_H - 42, CANVAS_W, 42);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.fillRect(0, CANVAS_H - 42, CANVAS_W, 2);

    const gunX = CANVAS_W * 0.5 + (this.mouseX - CANVAS_W * 0.5) * 0.14;
    const gunY = CANVAS_H - 14 + this.blasterRecoil * 10;
    const aimAngle = Math.atan2(this.mouseY - gunY, this.mouseX - gunX) + Math.PI * 0.5;

    ctx.save();
    ctx.translate(gunX, gunY);
    ctx.rotate(aimAngle * 0.55);
    // Arcade blaster barrel
    ctx.fillStyle = '#334155';
    this.roundRect(ctx, -11, -38, 22, 42, 6);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-3, -34, 6, 22);

    if (this.muzzleFlash > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.shadowColor = '#ff6b4a';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, -44, 16 * (this.muzzleFlash / 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Top striped awning
    this.drawCarnivalAwning(ctx, '#fbbf24', '#1b2434');

    if (!this.roundOver) {
      this.drawReticle(ctx, this.mouseX, this.mouseY, '#fbbf24');
    }
  }

  private drawArcadeRail(ctx: CanvasRenderingContext2D, y: number, glowColor: string): void {
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, y, CANVAS_W - 48, 16);
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;
    ctx.fillRect(24, y, CANVAS_W - 48, 2.5);
    ctx.restore();
  }

  private drawGalleryTarget(ctx: CanvasRenderingContext2D, t: GalleryTarget): void {
    if (t.kind === 'bullseye' && t.popupProgress <= 0.02) return;

    const scaleY = Math.max(0.12, 1 - t.flipAnim * 0.88);
    const popOffset = t.kind === 'bullseye' ? (1 - t.popupProgress) * 42 : 0;

    ctx.save();
    ctx.translate(t.x, t.y + popOffset);
    // Flip-down pivot near bottom of target
    ctx.translate(0, t.radius);
    ctx.scale(1, scaleY);
    ctx.translate(0, -t.radius);

    if (t.flipped) {
      ctx.globalAlpha = 0.45;
    }

    if (t.kind === 'duck') {
      // Classic boardwalk duck cutout
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(-2, 4, 24, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.beginPath();
      ctx.arc(14, -10, 11, 0, Math.PI * 2);
      ctx.fill();
      // Beak
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(23, -12);
      ctx.lineTo(34, -8);
      ctx.lineTo(23, -5);
      ctx.closePath();
      ctx.fill();
      // Eye + chest bullseye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(17, -12, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4, 4, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-4, 4, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.kind === 'star') {
      // Spinning neon star target
      ctx.rotate(t.spinAngle);
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = t.color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 25 : 11;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const sx = Math.cos(ang) * rad;
        const sy = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Popup Bullseye (40 pts)
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // SHARED RENDERING (AWNING, RETICLE, PARTICLES, POPUPS)
  // =========================================================================

  private drawCarnivalAwning(ctx: CanvasRenderingContext2D, colorA: string, colorB: string): void {
    const stripeCount = 13;
    const stripeW = CANVAS_W / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.fillRect(i * stripeW, 0, stripeW + 0.5, 34);
      ctx.beginPath();
      ctx.arc(i * stripeW + stripeW * 0.5, 34, stripeW * 0.5, 0, Math.PI);
      ctx.fill();
    }

    // Warm marquee bulb string
    for (let i = 0; i < stripeCount; i++) {
      const bx = i * stripeW + stripeW * 0.5;
      const pulse = 0.72 + Math.sin(this.elapsed * 5 + i * 0.8) * 0.28;
      ctx.save();
      ctx.fillStyle = `rgba(254, 240, 138, ${pulse})`;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bx, 38, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawReticle(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-9, 0);
    ctx.moveTo(9, 0);
    ctx.lineTo(20, 0);
    ctx.moveTo(0, -20);
    ctx.lineTo(0, -9);
    ctx.moveTo(0, 9);
    ctx.lineTo(0, 20);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private updateParticlesAndPopups(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.size += dt * 160;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.rot += p.vrot * dt;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const f = this.popups[i];
      f.life += dt;
      f.y -= dt * 48;
      if (f.life >= f.maxLife) {
        this.popups.splice(i, 1);
      }
    }
  }

  private drawParticlesAndPopups(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'circle') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.65);
      }
      ctx.restore();
    }

    for (const f of this.popups) {
      const t = f.life / f.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * f.scale)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11, 15, 23, 0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // =========================================================================
  // MAIN LOOP
  // =========================================================================

  private loop = (now: number): void => {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.elapsed += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    if (!this.roundOver) {
      if (this.gameType === 'ring_toss') {
        this.updateRingToss(dt);
      } else if (this.gameType === 'balloon_dart') {
        this.updateBalloonDart(dt);
      } else {
        this.updateShootingGallery(dt);
      }
    }
    this.updateParticlesAndPopups(dt);

    const ctx = this.ctx;
    if (ctx) {
      ctx.save();
      if (this.shakeTime > 0 && this.shakeIntensity > 0) {
        const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
        const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
        ctx.translate(sx, sy);
      }

      if (this.gameType === 'ring_toss') {
        this.drawRingToss(ctx);
      } else if (this.gameType === 'balloon_dart') {
        this.drawBalloonDart(ctx);
      } else {
        this.drawShootingGallery(ctx);
      }

      this.drawParticlesAndPopups(ctx);
      ctx.restore();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}
