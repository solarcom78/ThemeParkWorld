import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PARK_ZONES } from '../config/catalog';
import {
  GraphicsQuality,
  PARK_HALF_SIZE,
  ParkZoneId,
  TimeClockState,
  TimeOfDay,
} from '../types';
import { TextureFactory } from './TextureFactory';

interface TimePreset {
  nightFactor: number;
  exposure: number;
  envIntensity: number;
  bloomStrength: number;
  bloomThreshold: number;
  zenithColor: THREE.Color;
  midColor: THREE.Color;
  horizonColor: THREE.Color;
  groundBounceColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunGlowColor: THREE.Color;
  sunIntensity: number;
  dirLightColor: THREE.Color;
  dirLightIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  bounceColor: THREE.Color;
  bounceIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  cloudColor: THREE.Color;
  cloudEmissive: THREE.Color;
  waterColor: THREE.Color;
  waterSheen: THREE.Color;
}

interface ClockKeyframe {
  hour: number;
  preset: TimePreset;
}

const PRESETS: Record<TimeOfDay, TimePreset> = {
  golden: {
    nightFactor: 0.38,
    exposure: 1.12,
    envIntensity: 0.62,
    bloomStrength: 0.38,
    bloomThreshold: 0.78,
    zenithColor: new THREE.Color('#193a6b'),
    midColor: new THREE.Color('#c8687f'),
    horizonColor: new THREE.Color('#ff9d5c'),
    groundBounceColor: new THREE.Color('#d97852'),
    sunDir: new THREE.Vector3(-0.56, 0.2, -0.8).normalize(),
    sunColor: new THREE.Color('#ffe8b3'),
    sunGlowColor: new THREE.Color('#ff7b47'),
    sunIntensity: 1.35,
    dirLightColor: new THREE.Color('#ffbe82'),
    dirLightIntensity: 2.65,
    hemiSkyColor: new THREE.Color('#ffb59c'),
    hemiGroundColor: new THREE.Color('#4d5e48'),
    hemiIntensity: 0.85,
    bounceColor: new THREE.Color('#5fb8d9'),
    bounceIntensity: 0.48,
    fogColor: new THREE.Color('#e69578'),
    fogDensity: 0.0021,
    cloudColor: new THREE.Color('#ffd3b6'),
    cloudEmissive: new THREE.Color('#d95f4a'),
    waterColor: new THREE.Color('#176e88'),
    waterSheen: new THREE.Color('#ff9860'),
  },
  day: {
    nightFactor: 0.0,
    exposure: 1.08,
    envIntensity: 0.78,
    bloomStrength: 0.28,
    bloomThreshold: 0.85,
    zenithColor: new THREE.Color('#1468c8'),
    midColor: new THREE.Color('#4dbaf2'),
    horizonColor: new THREE.Color('#c2effc'),
    groundBounceColor: new THREE.Color('#8cc9e8'),
    sunDir: new THREE.Vector3(0.42, 0.82, 0.39).normalize(),
    sunColor: new THREE.Color('#fff9e6'),
    sunGlowColor: new THREE.Color('#ffe7a8'),
    sunIntensity: 1.15,
    dirLightColor: new THREE.Color('#fff4dd'),
    dirLightIntensity: 2.95,
    hemiSkyColor: new THREE.Color('#9adfff'),
    hemiGroundColor: new THREE.Color('#5a7a4f'),
    hemiIntensity: 1.0,
    bounceColor: new THREE.Color('#ffdca8'),
    bounceIntensity: 0.4,
    fogColor: new THREE.Color('#b6e5f7'),
    fogDensity: 0.0016,
    cloudColor: new THREE.Color('#ffffff'),
    cloudEmissive: new THREE.Color('#3c5870'),
    waterColor: new THREE.Color('#0c8db0'),
    waterSheen: new THREE.Color('#7ee8ff'),
  },
  night: {
    nightFactor: 1.0,
    exposure: 1.16,
    envIntensity: 0.3,
    bloomStrength: 0.62,
    bloomThreshold: 0.74,
    zenithColor: new THREE.Color('#040714'),
    midColor: new THREE.Color('#0c1430'),
    horizonColor: new THREE.Color('#241c44'),
    groundBounceColor: new THREE.Color('#121830'),
    sunDir: new THREE.Vector3(-0.42, 0.56, -0.71).normalize(),
    sunColor: new THREE.Color('#d2e4ff'),
    sunGlowColor: new THREE.Color('#4e6eb8'),
    sunIntensity: 0.3,
    dirLightColor: new THREE.Color('#8eb6ff'),
    dirLightIntensity: 0.88,
    hemiSkyColor: new THREE.Color('#2b3c70'),
    hemiGroundColor: new THREE.Color('#181c2b'),
    hemiIntensity: 0.52,
    bounceColor: new THREE.Color('#ff5ea8'),
    bounceIntensity: 0.28,
    fogColor: new THREE.Color('#0e142c'),
    fogDensity: 0.0031,
    cloudColor: new THREE.Color('#1d2748'),
    cloudEmissive: new THREE.Color('#121936'),
    waterColor: new THREE.Color('#072038'),
    waterSheen: new THREE.Color('#4c78c8'),
  },
};

const DAWN_PRESET: TimePreset = {
  nightFactor: 0.42,
  exposure: 1.1,
  envIntensity: 0.58,
  bloomStrength: 0.36,
  bloomThreshold: 0.79,
  zenithColor: new THREE.Color('#22447a'),
  midColor: new THREE.Color('#d28296'),
  horizonColor: new THREE.Color('#ffb58a'),
  groundBounceColor: new THREE.Color('#d48e76'),
  sunDir: new THREE.Vector3(0.76, 0.24, 0.6).normalize(),
  sunColor: new THREE.Color('#fff0cc'),
  sunGlowColor: new THREE.Color('#ff9a68'),
  sunIntensity: 1.2,
  dirLightColor: new THREE.Color('#ffd0a6'),
  dirLightIntensity: 2.35,
  hemiSkyColor: new THREE.Color('#ffc9b8'),
  hemiGroundColor: new THREE.Color('#4d624c'),
  hemiIntensity: 0.84,
  bounceColor: new THREE.Color('#78c5e5'),
  bounceIntensity: 0.44,
  fogColor: new THREE.Color('#e8b29c'),
  fogDensity: 0.002,
  cloudColor: new THREE.Color('#ffe0cc'),
  cloudEmissive: new THREE.Color('#c46d68'),
  waterColor: new THREE.Color('#187898'),
  waterSheen: new THREE.Color('#ffae82'),
};

const MORNING_PRESET: TimePreset = {
  nightFactor: 0.04,
  exposure: 1.09,
  envIntensity: 0.74,
  bloomStrength: 0.28,
  bloomThreshold: 0.84,
  zenithColor: new THREE.Color('#1a70d2'),
  midColor: new THREE.Color('#64c4f4'),
  horizonColor: new THREE.Color('#d2f0fa'),
  groundBounceColor: new THREE.Color('#9ad0eb'),
  sunDir: new THREE.Vector3(0.68, 0.58, 0.45).normalize(),
  sunColor: new THREE.Color('#fff7e2'),
  sunGlowColor: new THREE.Color('#ffe2a8'),
  sunIntensity: 1.18,
  dirLightColor: new THREE.Color('#fff1d4'),
  dirLightIntensity: 2.78,
  hemiSkyColor: new THREE.Color('#a6e2ff'),
  hemiGroundColor: new THREE.Color('#5a7a4f'),
  hemiIntensity: 0.96,
  bounceColor: new THREE.Color('#ffe0b5'),
  bounceIntensity: 0.42,
  fogColor: new THREE.Color('#c4e7f7'),
  fogDensity: 0.0017,
  cloudColor: new THREE.Color('#fffaf4'),
  cloudEmissive: new THREE.Color('#4b677f'),
  waterColor: new THREE.Color('#0f8eb2'),
  waterSheen: new THREE.Color('#90ebff'),
};

const LATE_AFTERNOON_PRESET: TimePreset = {
  nightFactor: 0.14,
  exposure: 1.1,
  envIntensity: 0.72,
  bloomStrength: 0.32,
  bloomThreshold: 0.82,
  zenithColor: new THREE.Color('#165ab8'),
  midColor: new THREE.Color('#7ca6db'),
  horizonColor: new THREE.Color('#ffd3a8'),
  groundBounceColor: new THREE.Color('#c2a596'),
  sunDir: new THREE.Vector3(-0.34, 0.52, -0.78).normalize(),
  sunColor: new THREE.Color('#fff2d4'),
  sunGlowColor: new THREE.Color('#ffba78'),
  sunIntensity: 1.25,
  dirLightColor: new THREE.Color('#ffe0b2'),
  dirLightIntensity: 2.82,
  hemiSkyColor: new THREE.Color('#bdddf8'),
  hemiGroundColor: new THREE.Color('#56724c'),
  hemiIntensity: 0.94,
  bounceColor: new THREE.Color('#8ecae6'),
  bounceIntensity: 0.44,
  fogColor: new THREE.Color('#d8c4b4'),
  fogDensity: 0.0018,
  cloudColor: new THREE.Color('#ffeedb'),
  cloudEmissive: new THREE.Color('#885c54'),
  waterColor: new THREE.Color('#1282a2'),
  waterSheen: new THREE.Color('#ffc48c'),
};

const DUSK_PRESET: TimePreset = {
  nightFactor: 0.78,
  exposure: 1.15,
  envIntensity: 0.42,
  bloomStrength: 0.54,
  bloomThreshold: 0.75,
  zenithColor: new THREE.Color('#0c1738'),
  midColor: new THREE.Color('#4c2b5e'),
  horizonColor: new THREE.Color('#c9586a'),
  groundBounceColor: new THREE.Color('#5c2e4a'),
  sunDir: new THREE.Vector3(-0.52, 0.32, -0.79).normalize(),
  sunColor: new THREE.Color('#ffd6b0'),
  sunGlowColor: new THREE.Color('#ff5e78'),
  sunIntensity: 0.65,
  dirLightColor: new THREE.Color('#d29ec6'),
  dirLightIntensity: 1.45,
  hemiSkyColor: new THREE.Color('#6a558c'),
  hemiGroundColor: new THREE.Color('#272b38'),
  hemiIntensity: 0.64,
  bounceColor: new THREE.Color('#ff5ea8'),
  bounceIntensity: 0.36,
  fogColor: new THREE.Color('#4a3154'),
  fogDensity: 0.0027,
  cloudColor: new THREE.Color('#6d466c'),
  cloudEmissive: new THREE.Color('#562848'),
  waterColor: new THREE.Color('#0c3858'),
  waterSheen: new THREE.Color('#c86898'),
};

// Seamless 24-hour atmospheric keyframe ring (wraps cleanly from 24.0 -> 0.0)
const CLOCK_KEYFRAMES: ClockKeyframe[] = [
  { hour: 0.0, preset: PRESETS.night },
  { hour: 4.8, preset: PRESETS.night },
  { hour: 6.3, preset: DAWN_PRESET },
  { hour: 8.6, preset: MORNING_PRESET },
  { hour: 12.5, preset: PRESETS.day },
  { hour: 16.0, preset: LATE_AFTERNOON_PRESET },
  { hour: 17.8, preset: PRESETS.golden },
  { hour: 19.3, preset: DUSK_PRESET },
  { hour: 20.6, preset: PRESETS.night },
  { hour: 24.0, preset: PRESETS.night },
];

// Natural theme park guest attendance rhythm by hour of day:
// Early morning (6-9): 0.38..0.55 | Peak midday/afternoon (10-16): 0.88..1.0
// Golden hour sunset (16-19.5): 0.78..0.90 | Late night (20-5): 0.42..0.55
const GUEST_RATIO_CURVE: Array<[number, number]> = [
  [0.0, 0.44],
  [3.0, 0.42],
  [5.0, 0.42],
  [6.0, 0.4],
  [7.5, 0.46],
  [9.0, 0.55],
  [10.0, 0.88],
  [13.0, 1.0],
  [16.0, 0.9],
  [17.8, 0.85],
  [19.5, 0.78],
  [20.0, 0.55],
  [22.0, 0.48],
  [24.0, 0.44],
];

function clonePreset(src: TimePreset): TimePreset {
  return {
    nightFactor: src.nightFactor,
    exposure: src.exposure,
    envIntensity: src.envIntensity,
    bloomStrength: src.bloomStrength,
    bloomThreshold: src.bloomThreshold,
    zenithColor: src.zenithColor.clone(),
    midColor: src.midColor.clone(),
    horizonColor: src.horizonColor.clone(),
    groundBounceColor: src.groundBounceColor.clone(),
    sunDir: src.sunDir.clone(),
    sunColor: src.sunColor.clone(),
    sunGlowColor: src.sunGlowColor.clone(),
    sunIntensity: src.sunIntensity,
    dirLightColor: src.dirLightColor.clone(),
    dirLightIntensity: src.dirLightIntensity,
    hemiSkyColor: src.hemiSkyColor.clone(),
    hemiGroundColor: src.hemiGroundColor.clone(),
    hemiIntensity: src.hemiIntensity,
    bounceColor: src.bounceColor.clone(),
    bounceIntensity: src.bounceIntensity,
    fogColor: src.fogColor.clone(),
    fogDensity: src.fogDensity,
    cloudColor: src.cloudColor.clone(),
    cloudEmissive: src.cloudEmissive.clone(),
    waterColor: src.waterColor.clone(),
    waterSheen: src.waterSheen.clone(),
  };
}

function evalClockPreset(hourRaw: number, out: TimePreset): TimePreset {
  const h = ((hourRaw % 24) + 24) % 24;
  let idx = 0;
  for (let i = 0; i < CLOCK_KEYFRAMES.length - 1; i++) {
    if (h >= CLOCK_KEYFRAMES[i].hour && h <= CLOCK_KEYFRAMES[i + 1].hour) {
      idx = i;
      break;
    }
  }
  const kf0 = CLOCK_KEYFRAMES[idx];
  const kf1 = CLOCK_KEYFRAMES[idx + 1];
  const span = Math.max(0.0001, kf1.hour - kf0.hour);
  const rawT = THREE.MathUtils.clamp((h - kf0.hour) / span, 0, 1);
  // Smoothstep easing for cinematic sky & lighting transitions
  const t = rawT * rawT * (3 - 2 * rawT);

  const a = kf0.preset;
  const b = kf1.preset;
  out.nightFactor = THREE.MathUtils.lerp(a.nightFactor, b.nightFactor, t);
  out.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
  out.envIntensity = THREE.MathUtils.lerp(a.envIntensity, b.envIntensity, t);
  out.bloomStrength = THREE.MathUtils.lerp(a.bloomStrength, b.bloomStrength, t);
  out.bloomThreshold = THREE.MathUtils.lerp(a.bloomThreshold, b.bloomThreshold, t);
  out.zenithColor.copy(a.zenithColor).lerp(b.zenithColor, t);
  out.midColor.copy(a.midColor).lerp(b.midColor, t);
  out.horizonColor.copy(a.horizonColor).lerp(b.horizonColor, t);
  out.groundBounceColor.copy(a.groundBounceColor).lerp(b.groundBounceColor, t);
  out.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  out.sunColor.copy(a.sunColor).lerp(b.sunColor, t);
  out.sunGlowColor.copy(a.sunGlowColor).lerp(b.sunGlowColor, t);
  out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
  out.dirLightColor.copy(a.dirLightColor).lerp(b.dirLightColor, t);
  out.dirLightIntensity = THREE.MathUtils.lerp(a.dirLightIntensity, b.dirLightIntensity, t);
  out.hemiSkyColor.copy(a.hemiSkyColor).lerp(b.hemiSkyColor, t);
  out.hemiGroundColor.copy(a.hemiGroundColor).lerp(b.hemiGroundColor, t);
  out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
  out.bounceColor.copy(a.bounceColor).lerp(b.bounceColor, t);
  out.bounceIntensity = THREE.MathUtils.lerp(a.bounceIntensity, b.bounceIntensity, t);
  out.fogColor.copy(a.fogColor).lerp(b.fogColor, t);
  out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
  out.cloudColor.copy(a.cloudColor).lerp(b.cloudColor, t);
  out.cloudEmissive.copy(a.cloudEmissive).lerp(b.cloudEmissive, t);
  out.waterColor.copy(a.waterColor).lerp(b.waterColor, t);
  out.waterSheen.copy(a.waterSheen).lerp(b.waterSheen, t);
  return out;
}

function computeTargetGuestRatio(hourRaw: number): number {
  const h = ((hourRaw % 24) + 24) % 24;
  for (let i = 0; i < GUEST_RATIO_CURVE.length - 1; i++) {
    const [h0, r0] = GUEST_RATIO_CURVE[i];
    const [h1, r1] = GUEST_RATIO_CURVE[i + 1];
    if (h >= h0 && h <= h1) {
      const t = h1 > h0 ? (h - h0) / (h1 - h0) : 0;
      const smooth = t * t * (3 - 2 * t);
      return THREE.MathUtils.lerp(r0, r1, smooth);
    }
  }
  return 0.75;
}

function formatHour24(hourRaw: number): string {
  const normalized = ((hourRaw % 24) + 24) % 24;
  const totalMinutes = Math.floor(normalized * 60);
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins.toString().padStart(2, '0')} ${ampm}`;
}

function getPeriodLabel(hourRaw: number): string {
  const h = ((hourRaw % 24) + 24) % 24;
  if (h >= 5 && h < 6) return 'Dawn';
  if (h >= 6 && h < 10) return 'Morning';
  if (h >= 10 && h < 16) return 'Peak Day';
  if (h >= 16 && h < 19.5) return 'Golden Hour';
  return 'Neon Night';
}

function hourToTimeOfDay(hourRaw: number): TimeOfDay {
  const h = ((hourRaw % 24) + 24) % 24;
  if (h >= 7.5 && h < 16.0) return 'day';
  if ((h >= 16.0 && h < 19.5) || (h >= 5.5 && h < 7.5)) return 'golden';
  return 'night';
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundBounceColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uSunColor;
  uniform vec3 uSunGlowColor;
  uniform float uSunIntensity;
  uniform float uNightFactor;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Smooth Rayleigh atmospheric vertical gradient
    vec3 skyColor;
    if (y >= 0.0) {
      float tLow = pow(clamp(y / 0.28, 0.0, 1.0), 0.72);
      float tHigh = pow(clamp((y - 0.14) / 0.86, 0.0, 1.0), 0.78);
      vec3 lower = mix(uHorizonColor, uMidColor, tLow);
      skyColor = mix(lower, uZenithColor, tHigh);
    } else {
      float tDown = clamp(-y / 0.35, 0.0, 1.0);
      skyColor = mix(uHorizonColor, uGroundBounceColor, pow(tDown, 0.7));
    }

    // Warm horizon Mie band
    float horizonBand = exp(-abs(y) * 9.5);
    skyColor += uSunGlowColor * horizonBand * (0.28 * (1.0 - uNightFactor * 0.65));

    // Sun disc + Mie scattering aureole (fades smoothly into night)
    float dayGoldenMask = clamp(1.0 - smoothstep(0.55, 0.95, uNightFactor), 0.0, 1.0);
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieWide = pow(sunDot, 5.0) * 0.34;
    float mieTight = pow(sunDot, 42.0) * 0.58;
    float sunDisc = smoothstep(0.9985, 0.9994, sunDot) * 2.4;
    skyColor += (uSunGlowColor * (mieWide + mieTight) + uSunColor * sunDisc) * uSunIntensity * dayGoldenMask;

    // Subtle coastal neon horizon glow at night
    float nightGlow = smoothstep(0.35, 1.0, uNightFactor);
    if (nightGlow > 0.01) {
      float coastalAzimuth = smoothstep(-0.2, 0.85, -dir.z);
      vec3 viceGlow = mix(vec3(0.08, 0.24, 0.36), vec3(0.38, 0.11, 0.34), coastalAzimuth);
      skyColor += viceGlow * exp(-abs(y) * 11.0) * 0.45 * nightGlow;

      // Crescent moon + lunar halo
      vec3 moonDir = normalize(uMoonDir);
      float moonDot = max(dot(dir, moonDir), 0.0);
      float moonHalo = pow(moonDot, 16.0) * 0.24 + pow(moonDot, 140.0) * 0.42;
      skyColor += vec3(0.58, 0.72, 1.0) * moonHalo * nightGlow;

      // Crisp crescent shape via offset shadow disc
      vec3 moonRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 moonUp = cross(moonDir, moonRight);
      vec2 moonLocal = vec2(dot(dir - moonDir, moonRight), dot(dir - moonDir, moonUp));
      float dMain = length(moonLocal);
      float dCut = length(moonLocal - vec2(0.011, 0.005));
      float mainDisc = smoothstep(0.025, 0.022, dMain);
      float cutDisc = smoothstep(0.023, 0.020, dCut);
      float crescent = clamp(mainDisc - cutDisc, 0.0, 1.0);
      skyColor += vec3(1.15, 1.25, 1.45) * crescent * nightGlow;

      // Procedural twinkling starfield across upper hemisphere
      if (y > 0.04) {
        vec2 starUv = dir.xz / (y + 0.18);
        vec2 grid = floor(starUv * 72.0);
        vec2 cell = fract(starUv * 72.0) - 0.5;
        float rnd = hash21(grid);
        if (rnd > 0.968) {
          float dist = length(cell);
          float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + rnd * 5.0) + rnd * 90.0);
          float star = smoothstep(0.22, 0.02, dist) * twinkle;
          float horizonFade = smoothstep(0.04, 0.24, y);
          vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.93, 0.82), fract(rnd * 37.0));
          skyColor += starTint * star * 1.15 * horizonFade * nightGlow;
        }
      }
    }

    gl_FragColor = vec4(skyColor, 1.0);
  }
`;

const PARTICLE_COLOR_WARM = new THREE.Color('#ffcf96');
const PARTICLE_COLOR_FIREFLY = new THREE.Color('#ffe07a');
const HOURS_PER_SECOND = 24 / 240; // 1 full 24h day every ~240s

interface CloudClusterMeta {
  x: number;
  baseY: number;
  z: number;
  cosR: number;
  sinR: number;
  speed: number;
  phase: number;
}

interface CloudPuffMeta {
  clusterIdx: number;
  lx: number;
  ly: number;
  lz: number;
  sx: number;
  sy: number;
  sz: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
}

function deterministicRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Manages the dynamic 24-hour coastal sky, lighting, PMREM reflections,
 * park ground, boardwalk, ocean, distant skyline, grand entrance archway,
 * 4 themed zone totem signposts, atmospheric particles, instanced scenery,
 * and adaptive ACES + half-res UnrealBloom post-processing pipeline.
 */
export class EnvironmentManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: TextureFactory;

  private readonly rootGroup = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  /** Optional callback fired when the Real-Time Adaptive FPS Guard steps quality down */
  public onQualityAutoChanged?: (q: GraphicsQuality) => void;

  // Post-processing
  private composer!: EffectComposer;
  private renderPass!: RenderPass;
  private bloomPass!: UnrealBloomPass;
  private outputPass!: OutputPass;
  private renderTarget!: THREE.WebGLRenderTarget;

  // IBL
  private envRenderTarget!: THREE.WebGLRenderTarget;

  // Sky & atmosphere
  private skyMesh!: THREE.Mesh;
  private skyUniforms!: {
    uZenithColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundBounceColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uMoonDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlowColor: { value: THREE.Color };
    uSunIntensity: { value: number };
    uNightFactor: { value: number };
    uTime: { value: number };
  };
  private fog!: THREE.FogExp2;

  // Lights
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private bounceLight!: THREE.DirectionalLight;

  // Instanced Clouds (single draw call!)
  private cloudClusters: CloudClusterMeta[] = [];
  private cloudPuffs: CloudPuffMeta[] = [];
  private cloudInst!: THREE.InstancedMesh;
  private cloudMaterial!: THREE.MeshStandardMaterial;
  private readonly cloudDummy = new THREE.Object3D();

  // Ground & Ocean
  private groundMesh!: THREE.Mesh;
  private waterMesh!: THREE.Mesh;
  private waterMaterial!: THREE.MeshPhysicalMaterial;
  private waterBumpTex!: THREE.CanvasTexture;
  private foamMesh!: THREE.Mesh;
  private foamMaterial!: THREE.MeshBasicMaterial;

  // Dynamic night-lit materials & animated props
  private skylineWindowMat!: THREE.MeshStandardMaterial;
  private skylineBeaconMat!: THREE.MeshStandardMaterial;
  private lanternMats: THREE.MeshStandardMaterial[] = [];
  private archBulbMats: THREE.MeshStandardMaterial[] = [];
  private archNeonMats: THREE.MeshStandardMaterial[] = [];
  private signMats: THREE.MeshStandardMaterial[] = [];

  // Ambient floating particles
  private particlePoints!: THREE.Points;
  private particlePositions!: Float32Array;
  private particleMaterial!: THREE.PointsMaterial;
  private particles: FloatingParticle[] = [];

  // Live 24-hour Time Clock state (starts at 16.4 = 4:24 PM late-afternoon -> Golden Hour)
  private hour24 = 16.4;
  private autoTimeCycle = true;
  private currentTimeOfDay: TimeOfDay = 'golden';
  private readonly evalTarget: TimePreset = clonePreset(PRESETS.golden);

  // Graphics Quality & Adaptive FPS Guard state
  private quality: GraphicsQuality = 'high';
  private isSoftwareRenderer = false;
  private viewportWidth: number;
  private viewportHeight: number;
  private rollingFrameMs = 16.67;
  private lowFpsDuration = 0;
  private fpsGuardCooldown = 2.5;

  // Smoothly interpolated live parameters
  private nightFactor = PRESETS.golden.nightFactor;
  private currentExposure = PRESETS.golden.exposure;
  private currentEnvIntensity = PRESETS.golden.envIntensity;
  private currentBloomStrength = PRESETS.golden.bloomStrength;
  private currentBloomThreshold = PRESETS.golden.bloomThreshold;
  private currentSunDir = PRESETS.golden.sunDir.clone();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    textures: TextureFactory
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.textures = textures;

    const size = new THREE.Vector2();
    renderer.getSize(size);
    this.viewportWidth = Math.max(1, size.x || window.innerWidth || 1280);
    this.viewportHeight = Math.max(1, size.y || window.innerHeight || 720);

    const gpuInfo = this.detectGpuProfile();
    this.isSoftwareRenderer = gpuInfo.isSoftware;
    this.quality = gpuInfo.defaultQuality;

    this.rootGroup.name = 'EnvironmentRoot';
    this.scene.add(this.rootGroup);

    this.configureRenderer();
    this.setupEnvironmentMap();
    this.setupSkyAndFog();
    this.setupLights();
    this.setupClouds();
    this.setupGroundAndCoast();
    this.setupPerimeterFenceAndPalms();
    this.setupEntranceArchway();
    this.setupZoneTotemSignposts();
    this.setupDistantSkyline();
    this.setupAmbientParticles();
    this.setupPostProcessing();

    // Evaluate and apply initial 16.4 (4:24 PM) state immediately
    evalClockPreset(this.hour24, this.evalTarget);
    this.currentTimeOfDay = hourToTimeOfDay(this.hour24);
    this.applyImmediatePreset(this.evalTarget);
  }

  private detectGpuProfile(): {
    isSoftware: boolean;
    defaultQuality: GraphicsQuality;
  } {
    let raw = '';
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      raw = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
    } catch {
      raw = '';
    }

    const isSoftware = /swiftshader|llvmpipe|software|mesa offscreen|microsoft basic render/i.test(
      raw
    );
    const isIntegrated =
      /intel|iris|uhd|hd graphics|vega|radeon\(tm\) graphics|amd radeon graphics|apple gpu|apple m\d|mali|adreno|powervr/i.test(
        raw
      );
    const isDiscrete =
      /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|rx \d|arc a\d/i.test(raw);
    const cssPixels = this.viewportWidth * this.viewportHeight;

    // Default to 'high' on integrated GPUs, large HiDPI viewports (>1.8M CSS px),
    // software WebGL, or masked privacy strings; reserve 'ultra' default for discrete desktop GPUs.
    const defaultQuality: GraphicsQuality =
      isSoftware || isIntegrated || cssPixels > 1_800_000 || !isDiscrete ? 'high' : 'ultra';

    return { isSoftware, defaultQuality };
  }

  private getQualityConfig(q: GraphicsQuality): {
    maxDpr: number;
    shadowRes: number;
    shadowType: THREE.ShadowMapType;
    samples: number;
  } {
    if (q === 'perf') {
      return {
        maxDpr: 1.0,
        shadowRes: 512,
        shadowType: THREE.PCFShadowMap,
        samples: 0,
      };
    }
    if (q === 'high') {
      return {
        maxDpr: this.isSoftwareRenderer ? 1.0 : 1.25,
        shadowRes: this.isSoftwareRenderer ? 512 : 1024,
        shadowType: THREE.PCFShadowMap,
        samples: 0,
      };
    }
    return {
      maxDpr: this.isSoftwareRenderer ? 1.0 : 1.5,
      shadowRes: this.isSoftwareRenderer ? 1024 : 1536,
      shadowType: this.isSoftwareRenderer ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap,
      samples: this.isSoftwareRenderer ? 0 : 2,
    };
  }

  private getHalfResBloomSize(): { w: number; h: number } {
    return {
      w: Math.max(1, Math.floor(this.viewportWidth / 2)),
      h: Math.max(1, Math.floor(this.viewportHeight / 2)),
    };
  }

  private configureRenderer(): void {
    const cfg = this.getQualityConfig(this.quality);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = PRESETS.golden.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = cfg.shadowType;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
  }

  private setupEnvironmentMap(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = PRESETS.golden.envIntensity;
    roomEnv.dispose();
    pmrem.dispose();
    this.disposables.push(this.envRenderTarget);
  }

  private setupSkyAndFog(): void {
    const p = PRESETS.golden;
    this.skyUniforms = {
      uZenithColor: { value: p.zenithColor.clone() },
      uMidColor: { value: p.midColor.clone() },
      uHorizonColor: { value: p.horizonColor.clone() },
      uGroundBounceColor: { value: p.groundBounceColor.clone() },
      uSunDir: { value: p.sunDir.clone() },
      uMoonDir: { value: PRESETS.night.sunDir.clone() },
      uSunColor: { value: p.sunColor.clone() },
      uSunGlowColor: { value: p.sunGlowColor.clone() },
      uSunIntensity: { value: p.sunIntensity },
      uNightFactor: { value: p.nightFactor },
      uTime: { value: 0 },
    };

    const skyGeo = new THREE.SphereGeometry(520, 40, 24);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.renderOrder = -10;
    this.skyMesh.frustumCulled = false;
    this.rootGroup.add(this.skyMesh);
    this.disposables.push(skyGeo, skyMat);

    this.fog = new THREE.FogExp2(p.fogColor.getHex(), p.fogDensity);
    this.scene.fog = this.fog;
  }

  private setupLights(): void {
    const p = PRESETS.golden;
    const cfg = this.getQualityConfig(this.quality);

    this.sunLight = new THREE.DirectionalLight(p.dirLightColor, p.dirLightIntensity);
    this.sunLight.position.copy(p.sunDir).multiplyScalar(118);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(cfg.shadowRes, cfg.shadowRes);
    this.sunLight.shadow.camera.left = -76;
    this.sunLight.shadow.camera.right = 76;
    this.sunLight.shadow.camera.top = 76;
    this.sunLight.shadow.camera.bottom = -76;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.rootGroup.add(this.sunLight);
    this.rootGroup.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      p.hemiSkyColor,
      p.hemiGroundColor,
      p.hemiIntensity
    );
    this.rootGroup.add(this.hemiLight);

    // Warm/cool atmospheric bounce fill from opposite azimuth
    this.bounceLight = new THREE.DirectionalLight(p.bounceColor, p.bounceIntensity);
    this.bounceLight.position.set(70, 38, 82);
    this.bounceLight.castShadow = false;
    this.rootGroup.add(this.bounceLight);
  }

  /**
   * All drifting coastal cloud clusters batched into 1 InstancedMesh (~100 draw calls -> 1).
   */
  private setupClouds(): void {
    const rand = deterministicRand(90210);
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    this.cloudMaterial = new THREE.MeshStandardMaterial({
      color: PRESETS.golden.cloudColor.clone(),
      emissive: PRESETS.golden.cloudEmissive.clone(),
      emissiveIntensity: 0.25,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.disposables.push(puffGeo, this.cloudMaterial);

    const cloudCount = 18;
    for (let i = 0; i < cloudCount; i++) {
      const angle = (i / cloudCount) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const radius = 105 + rand() * 195;
      const baseY = 58 + rand() * 36;
      const rotY = rand() * Math.PI * 2;
      const clusterIdx = this.cloudClusters.length;

      this.cloudClusters.push({
        x: Math.cos(angle) * radius,
        baseY,
        z: Math.sin(angle) * radius,
        cosR: Math.cos(rotY),
        sinR: Math.sin(rotY),
        speed: 0.55 + rand() * 0.95,
        phase: rand() * Math.PI * 2,
      });

      const puffs = 4 + Math.floor(rand() * 4);
      for (let j = 0; j < puffs; j++) {
        this.cloudPuffs.push({
          clusterIdx,
          lx: (rand() - 0.5) * 24,
          ly: (rand() - 0.35) * 4.5,
          lz: (rand() - 0.5) * 12,
          sx: 8 + rand() * 11,
          sy: 3.2 + rand() * 4.2,
          sz: 6 + rand() * 8,
        });
      }
    }

    this.cloudInst = new THREE.InstancedMesh(puffGeo, this.cloudMaterial, this.cloudPuffs.length);
    this.cloudInst.castShadow = false;
    this.cloudInst.receiveShadow = false;
    this.cloudInst.frustumCulled = false;
    this.syncCloudInstances(0);
    this.rootGroup.add(this.cloudInst);
  }

  private syncCloudInstances(elapsed: number): void {
    const dummy = this.cloudDummy;
    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < this.cloudPuffs.length; i++) {
      const p = this.cloudPuffs[i];
      const c = this.cloudClusters[p.clusterIdx];
      const cy = c.baseY + Math.sin(elapsed * 0.25 + c.phase) * 0.9;
      const rx = p.lx * c.cosR + p.lz * c.sinR;
      const rz = -p.lx * c.sinR + p.lz * c.cosR;
      dummy.position.set(c.x + rx, cy + p.ly, c.z + rz);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      this.cloudInst.setMatrixAt(i, dummy.matrix);
    }
    this.cloudInst.instanceMatrix.needsUpdate = true;
  }

  private createWaterBumpTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let y = 0; y < size; y++) {
        const v = (y / size) * Math.PI * 2;
        for (let x = 0; x < size; x++) {
          const u = (x / size) * Math.PI * 2;
          const h =
            Math.sin(u * 3 + v * 2) * 0.32 +
            Math.cos(u * 5 - v * 4) * 0.24 +
            Math.sin(u * 9 + v * 7) * 0.14 +
            Math.cos(u * 2 + v * 11) * 0.12 +
            Math.sin(u * 14 - v * 6) * 0.08;
          const shade = Math.max(0, Math.min(255, Math.floor((h * 0.5 + 0.5) * 255)));
          const idx = (y * size + x) * 4;
          data[idx] = shade;
          data[idx + 1] = shade;
          data[idx + 2] = shade;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    this.disposables.push(tex);
    return tex;
  }

  private setupGroundAndCoast(): void {
    // 1. Playable 128m x 128m lush manicured grass park floor
    const grassPair = this.textures.getGrassTexture();
    const grassMap = grassPair.map.clone();
    grassMap.repeat.set(16, 16);
    grassMap.needsUpdate = true;

    const grassBump = grassPair.bumpMap.clone();
    grassBump.repeat.set(16, 16);
    grassBump.needsUpdate = true;

    const parkSize = PARK_HALF_SIZE * 2; // 128m
    const groundGeo = new THREE.PlaneGeometry(parkSize, parkSize);
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassMap,
      bumpMap: grassBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.0,
    });

    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.name = 'ParkGroundPlane';
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.groundMesh.castShadow = false;
    this.groundMesh.receiveShadow = true;
    this.rootGroup.add(this.groundMesh);
    this.disposables.push(grassMap, grassBump, groundGeo, groundMat);

    // 2. Coastal Timber Boardwalk Apron framing the park beyond ±64m
    const bwPair = this.textures.getBoardwalkTexture();
    const bwMap = bwPair.map.clone();
    bwMap.repeat.set(22, 22);
    bwMap.needsUpdate = true;
    const bwBump = bwPair.bumpMap.clone();
    bwBump.repeat.set(22, 22);
    bwBump.needsUpdate = true;

    const boardwalkSpan = parkSize + 15; // 143m x 143m
    const apronGeo = new THREE.BoxGeometry(boardwalkSpan, 0.85, boardwalkSpan);
    const apronMat = new THREE.MeshStandardMaterial({
      map: bwMap,
      bumpMap: bwBump,
      bumpScale: 0.06,
      roughness: 0.78,
      metalness: 0.05,
    });
    const apronMesh = new THREE.Mesh(apronGeo, apronMat);
    apronMesh.position.y = -0.46; // Top face at y = -0.035 (cleanly below park grass at y = 0)
    apronMesh.castShadow = false;
    apronMesh.receiveShadow = true;
    this.rootGroup.add(apronMesh);
    this.disposables.push(bwMap, bwBump, apronGeo, apronMat);

    // Crisp limestone sea-wall trim ledge around boardwalk perimeter
    const rimGeo = new THREE.BoxGeometry(boardwalkSpan + 1.4, 0.55, boardwalkSpan + 1.4);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#ded2bf',
      roughness: 0.72,
      metalness: 0.04,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = -0.68;
    rimMesh.castShadow = false;
    rimMesh.receiveShadow = true;
    this.rootGroup.add(rimMesh);
    this.disposables.push(rimGeo, rimMat);

    // 3. South Entrance Approach Promenade (welcoming stone plaza outside archway)
    const cobblePair = this.textures.getCobbleTexture();
    const entryMap = cobblePair.map.clone();
    entryMap.repeat.set(8, 7);
    entryMap.needsUpdate = true;
    const entryBump = cobblePair.bumpMap.clone();
    entryBump.repeat.set(8, 7);
    entryBump.needsUpdate = true;

    const entryPlazaGeo = new THREE.BoxGeometry(34, 0.5, 28);
    const entryPlazaMat = new THREE.MeshStandardMaterial({
      map: entryMap,
      bumpMap: entryBump,
      bumpScale: 0.06,
      roughness: 0.76,
      metalness: 0.04,
    });
    const entryPlaza = new THREE.Mesh(entryPlazaGeo, entryPlazaMat);
    entryPlaza.position.set(0, -0.27, PARK_HALF_SIZE + 14);
    entryPlaza.castShadow = false;
    entryPlaza.receiveShadow = true;
    this.rootGroup.add(entryPlaza);
    this.disposables.push(entryMap, entryBump, entryPlazaGeo, entryPlazaMat);

    // 4. Sunlit Golden Coastal Beach Peninsula sloping smoothly into the ocean
    const beachGeo = new THREE.CylinderGeometry(118, 138, 1.5, 48);
    const beachMat = new THREE.MeshStandardMaterial({
      color: '#e8cfa4',
      roughness: 0.92,
      metalness: 0.0,
    });
    const beachMesh = new THREE.Mesh(beachGeo, beachMat);
    beachMesh.position.set(0, -1.52, 4);
    beachMesh.castShadow = false;
    beachMesh.receiveShadow = true;
    this.rootGroup.add(beachMesh);
    this.disposables.push(beachGeo, beachMat);

    // Subtle animated shoreline foam ring hugging the sandy beach
    const foamGeo = new THREE.RingGeometry(118, 128, 64);
    this.foamMaterial = new THREE.MeshBasicMaterial({
      color: '#e8fbff',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.foamMesh = new THREE.Mesh(foamGeo, this.foamMaterial);
    this.foamMesh.rotation.x = -Math.PI / 2;
    this.foamMesh.position.set(0, -1.29, 4);
    this.foamMesh.castShadow = false;
    this.rootGroup.add(this.foamMesh);
    this.disposables.push(foamGeo, this.foamMaterial);

    // 5. Shimmering Animated Tropical Ocean Water Plane
    this.waterBumpTex = this.createWaterBumpTexture();
    const waterGeo = new THREE.PlaneGeometry(980, 980, 1, 1);
    this.waterMaterial = new THREE.MeshPhysicalMaterial({
      color: PRESETS.golden.waterColor.clone(),
      roughness: 0.15,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.92,
      sheen: 0.45,
      sheenColor: PRESETS.golden.waterSheen.clone(),
      bumpMap: this.waterBumpTex,
      bumpScale: 0.18,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -1.35;
    this.waterMesh.castShadow = false;
    this.waterMesh.receiveShadow = true;
    this.rootGroup.add(this.waterMesh);
    this.disposables.push(waterGeo, this.waterMaterial);
  }

  /**
   * Park perimeter fence batched into 5 InstancedMeshes (~731 draw calls -> 5!).
   */
  private setupPerimeterFenceAndPalms(): void {
    const half = PARK_HALF_SIZE + 0.35; // 64.35m, neatly framing the 128m park
    const fenceGroup = new THREE.Group();
    fenceGroup.name = 'ParkPerimeterFence';

    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#efe5d4',
      roughness: 0.72,
      metalness: 0.05,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#d8c5a8',
      roughness: 0.62,
      metalness: 0.08,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#f8f5ef',
      roughness: 0.45,
      metalness: 0.1,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: new THREE.Color('#ffb85c'),
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.05,
    });
    this.lanternMats.push(lanternMat);

    const span = 8; // 8m between stone pillars => 16 bays per 128m side
    const pillarGeo = new THREE.BoxGeometry(0.75, 2.0, 0.75);
    const capGeo = new THREE.BoxGeometry(0.92, 0.2, 0.92);
    const lanternGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.36, 8);
    const picketGeo = new THREE.BoxGeometry(0.11, 1.35, 0.11);
    const railGeo = new THREE.BoxGeometry(0.16, 0.14, span - 0.6);

    this.disposables.push(
      pillarMat,
      capMat,
      railMat,
      lanternMat,
      pillarGeo,
      capGeo,
      lanternGeo,
      picketGeo,
      railGeo
    );

    const pillarPositions: Array<[number, number, boolean]> = [];
    const railTransforms: Array<[number, number, number, number]> = [];
    const picketPositions: Array<[number, number]> = [];

    const buildFenceEdge = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      skipCenterEntrance: boolean
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const totalLen = Math.hypot(dx, dz);
      const count = Math.round(totalLen / span);
      const ux = dx / totalLen;
      const uz = dz / totalLen;
      const rotY = Math.atan2(dx, dz);

      for (let i = 0; i <= count; i++) {
        const px = x1 + ux * (i * span);
        const pz = z1 + uz * (i * span);
        const inEntranceGap = skipCenterEntrance && Math.abs(px) < 11.5;

        if (!inEntranceGap) {
          const isCornerOrLantern = i % 2 === 0;
          pillarPositions.push([px, pz, isCornerOrLantern]);
        }

        if (i < count) {
          const mx = px + ux * (span * 0.5);
          const mz = pz + uz * (span * 0.5);
          if (skipCenterEntrance && Math.abs(mx) < 12.0) continue;

          railTransforms.push([mx, 0.45, mz, rotY]);
          railTransforms.push([mx, 1.38, mz, rotY]);

          const picketCount = 7;
          for (let p = 1; p <= picketCount; p++) {
            const t = p / (picketCount + 1);
            picketPositions.push([px + ux * (span * t), pz + uz * (span * t)]);
          }
        }
      }
    };

    buildFenceEdge(-half, -half, half, -half, false); // North
    buildFenceEdge(half, -half, half, half, false); // East
    buildFenceEdge(-half, -half, -half, half, false); // West
    buildFenceEdge(-half, half, half, half, true); // South (with entrance gap)

    // Deduplicate corner pillars
    const uniquePillars: Array<[number, number, boolean]> = [];
    const seen = new Set<string>();
    for (const entry of pillarPositions) {
      const key = `${Math.round(entry[0])},${Math.round(entry[1])}`;
      if (seen.has(key)) continue;
      seen.add(key);
      uniquePillars.push(entry);
    }

    const dummy = new THREE.Object3D();

    // 1. Horizontal Rails InstancedMesh
    const railsInst = new THREE.InstancedMesh(railGeo, railMat, railTransforms.length);
    for (let i = 0; i < railTransforms.length; i++) {
      const [rx, ry, rz, rotY] = railTransforms[i];
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railsInst.setMatrixAt(i, dummy.matrix);
    }
    railsInst.instanceMatrix.needsUpdate = true;
    railsInst.castShadow = false;
    railsInst.receiveShadow = true;
    fenceGroup.add(railsInst);

    // 2. Vertical Pickets InstancedMesh
    const picketsInst = new THREE.InstancedMesh(picketGeo, railMat, picketPositions.length);
    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < picketPositions.length; i++) {
      const [px, pz] = picketPositions[i];
      dummy.position.set(px, 0.85, pz);
      dummy.updateMatrix();
      picketsInst.setMatrixAt(i, dummy.matrix);
    }
    picketsInst.instanceMatrix.needsUpdate = true;
    picketsInst.castShadow = false;
    picketsInst.receiveShadow = false;
    fenceGroup.add(picketsInst);

    // 3. Stone Pillars + 4. Caps + 5. Glowing Lanterns InstancedMeshes
    const lanternPositions: Array<[number, number]> = [];
    const pillarsInst = new THREE.InstancedMesh(pillarGeo, pillarMat, uniquePillars.length);
    const capsInst = new THREE.InstancedMesh(capGeo, capMat, uniquePillars.length);
    for (let i = 0; i < uniquePillars.length; i++) {
      const [px, pz, hasLantern] = uniquePillars[i];
      dummy.position.set(px, 1.0, pz);
      dummy.updateMatrix();
      pillarsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 2.08, pz);
      dummy.updateMatrix();
      capsInst.setMatrixAt(i, dummy.matrix);

      if (hasLantern) lanternPositions.push([px, pz]);
    }
    pillarsInst.instanceMatrix.needsUpdate = true;
    pillarsInst.castShadow = true;
    pillarsInst.receiveShadow = true;
    capsInst.instanceMatrix.needsUpdate = true;
    capsInst.castShadow = false;
    capsInst.receiveShadow = true;
    fenceGroup.add(pillarsInst, capsInst);

    if (lanternPositions.length > 0) {
      const lanternsInst = new THREE.InstancedMesh(
        lanternGeo,
        lanternMat,
        lanternPositions.length
      );
      for (let i = 0; i < lanternPositions.length; i++) {
        const [px, pz] = lanternPositions[i];
        dummy.position.set(px, 2.36, pz);
        dummy.updateMatrix();
        lanternsInst.setMatrixAt(i, dummy.matrix);
      }
      lanternsInst.instanceMatrix.needsUpdate = true;
      lanternsInst.castShadow = false;
      lanternsInst.receiveShadow = false;
      fenceGroup.add(lanternsInst);
    }

    this.rootGroup.add(fenceGroup);

    // Coastal palms framing the beach outside the perimeter
    this.addOuterCoastalPalms();
  }

  /**
   * 22 outer beach palms batched into 2 InstancedMeshes (242 draw calls -> 2!).
   */
  private addOuterCoastalPalms(): void {
    const rand = deterministicRand(44112);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#8c694b',
      roughness: 0.9,
      metalness: 0.0,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: '#2e7d3c',
      roughness: 0.65,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const trunkSegGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.4, 7);
    const frondGeo = new THREE.ConeGeometry(0.75, 4.2, 5);
    frondGeo.scale(1.0, 1.0, 0.22);
    this.disposables.push(trunkMat, frondMat, trunkSegGeo, frondGeo);

    const spots: Array<[number, number]> = [
      // South entrance boulevard palms
      [-16, 70], [16, 70], [-20, 78], [20, 78], [-32, 74], [32, 74],
      [-48, 76], [48, 76],
      // North beach palms
      [-52, -78], [-30, -82], [-8, -80], [16, -82], [38, -79], [56, -77],
      // West & East beach palms
      [-78, -46], [-80, -18], [-78, 14], [-82, 42],
      [78, -42], [82, -12], [79, 18], [80, 46],
    ];

    const segmentsPerTree = 4;
    const frondsPerTree = 7;
    const trunksInst = new THREE.InstancedMesh(
      trunkSegGeo,
      trunkMat,
      spots.length * segmentsPerTree
    );
    const frondsInst = new THREE.InstancedMesh(
      frondGeo,
      frondMat,
      spots.length * frondsPerTree
    );

    const dummy = new THREE.Object3D();
    const crownMatrix = new THREE.Matrix4();
    const holderMatrix = new THREE.Matrix4();
    const frondLocalMatrix = new THREE.Matrix4();
    const finalMatrix = new THREE.Matrix4();

    let trunkIdx = 0;
    let frondIdx = 0;

    for (const [px, pz] of spots) {
      const groundY = Math.abs(px) < 71 && Math.abs(pz) < 71 ? -0.05 : -0.78;
      const heightScale = 0.85 + rand() * 0.45;
      const leanAngle = rand() * Math.PI * 2;
      const leanAmount = 0.12 + rand() * 0.14;

      let curX = 0;
      let curY = 0;
      let curZ = 0;

      for (let s = 0; s < segmentsPerTree; s++) {
        const segLen = 2.2 * heightScale;
        const t = (s + 0.5) / segmentsPerTree;
        const tilt = leanAmount * t * 1.4;
        const rScale = 1 - s * 0.14;
        dummy.position.set(
          px + curX + Math.cos(leanAngle) * tilt * 1.4,
          groundY + curY + segLen * 0.5,
          pz + curZ + Math.sin(leanAngle) * tilt * 1.4
        );
        dummy.rotation.set(Math.sin(leanAngle) * tilt, 0, -Math.cos(leanAngle) * tilt);
        dummy.scale.set(rScale, heightScale, rScale);
        dummy.updateMatrix();
        trunksInst.setMatrixAt(trunkIdx++, dummy.matrix);

        curX += Math.cos(leanAngle) * tilt * 2.1;
        curY += segLen * 0.92;
        curZ += Math.sin(leanAngle) * tilt * 2.1;
      }

      crownMatrix.makeTranslation(px + curX, groundY + curY, pz + curZ);
      for (let f = 0; f < frondsPerTree; f++) {
        const a = (f / frondsPerTree) * Math.PI * 2 + rand() * 0.3;
        holderMatrix.makeRotationY(a);
        dummy.position.set(0, 0.25, 1.85);
        dummy.rotation.set(Math.PI * 0.62, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frondLocalMatrix.copy(dummy.matrix);
        finalMatrix.multiplyMatrices(crownMatrix, holderMatrix).multiply(frondLocalMatrix);
        frondsInst.setMatrixAt(frondIdx++, finalMatrix);
      }
    }

    trunksInst.instanceMatrix.needsUpdate = true;
    trunksInst.castShadow = true;
    trunksInst.receiveShadow = true;
    frondsInst.instanceMatrix.needsUpdate = true;
    frondsInst.castShadow = false;
    frondsInst.receiveShadow = false;

    this.rootGroup.add(trunksInst, frondsInst);
  }

  /**
   * Grand illuminated "GOLDEN VALLEY PARK • SANTA CLARA" entrance archway at (0, 0, 62)
   * with instanced chasing marquee bulbs, neon accents, and twin ticket booths.
   */
  private setupEntranceArchway(): void {
    const archGroup = new THREE.Group();
    archGroup.name = 'GrandEntranceArchway';
    archGroup.position.set(0, 0, 62);

    const brushedMetal = this.textures.getBrushedMetalTexture();

    const stuccoMat = new THREE.MeshStandardMaterial({
      color: '#f5ead8',
      roughness: 0.64,
      metalness: 0.06,
    });
    const goldMetalMat = new THREE.MeshStandardMaterial({
      color: '#e5b869',
      map: brushedMetal,
      roughness: 0.28,
      metalness: 0.85,
    });
    const tealAccentMat = new THREE.MeshStandardMaterial({
      color: '#1999a8',
      roughness: 0.32,
      metalness: 0.4,
    });
    const neonCyanMat = new THREE.MeshStandardMaterial({
      color: '#78fff8',
      emissive: new THREE.Color('#00f0e8'),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const neonCoralMat = new THREE.MeshStandardMaterial({
      color: '#ff967a',
      emissive: new THREE.Color('#ff5e4d'),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.archNeonMats.push(neonCyanMat, neonCoralMat);

    // Twin Art Deco stepped stone pylons at x = ±7.2
    const baseGeo = new THREE.BoxGeometry(2.6, 1.4, 2.8);
    const shaftGeo = new THREE.BoxGeometry(1.9, 8.2, 2.1);
    const finGeo = new THREE.BoxGeometry(0.28, 7.6, 2.45);
    const finialGeo = new THREE.ConeGeometry(0.62, 2.2, 6);
    const neonBarGeo = new THREE.BoxGeometry(0.14, 7.2, 0.14);

    this.disposables.push(
      stuccoMat,
      goldMetalMat,
      tealAccentMat,
      neonCyanMat,
      neonCoralMat,
      baseGeo,
      shaftGeo,
      finGeo,
      finialGeo,
      neonBarGeo
    );

    for (const side of [-1, 1]) {
      const px = side * 7.2;

      const base = new THREE.Mesh(baseGeo, tealAccentMat);
      base.position.set(px, 0.7, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      archGroup.add(base);

      const shaft = new THREE.Mesh(shaftGeo, stuccoMat);
      shaft.position.set(px, 5.2, 0);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      archGroup.add(shaft);

      const fin = new THREE.Mesh(finGeo, goldMetalMat);
      fin.position.set(px + side * 0.96, 5.2, 0);
      fin.castShadow = false;
      archGroup.add(fin);

      const finial = new THREE.Mesh(finialGeo, goldMetalMat);
      finial.position.set(px, 10.35, 0);
      finial.castShadow = false;
      archGroup.add(finial);

      // Vertical cyan & coral neon accent tubes on front & back of pylons (castShadow = false)
      for (const zOff of [-1.08, 1.08]) {
        const cyanBar = new THREE.Mesh(neonBarGeo, neonCyanMat);
        cyanBar.position.set(px - side * 0.45, 5.2, zOff);
        cyanBar.castShadow = false;
        archGroup.add(cyanBar);

        const coralBar = new THREE.Mesh(neonBarGeo, neonCoralMat);
        coralBar.position.set(px + side * 0.45, 5.2, zOff);
        coralBar.castShadow = false;
        archGroup.add(coralBar);
      }
    }

    // Overhead sweeping arch steel & gold truss spanning between pylons
    const spanBeamGeo = new THREE.BoxGeometry(15.6, 0.72, 1.5);
    const spanBeam = new THREE.Mesh(spanBeamGeo, goldMetalMat);
    spanBeam.position.set(0, 8.65, 0);
    spanBeam.castShadow = true;
    archGroup.add(spanBeam);

    // Decorative upper golden sunburst arch curve
    const archCurveGeo = new THREE.TorusGeometry(7.2, 0.24, 12, 36, Math.PI);
    const archCurve = new THREE.Mesh(archCurveGeo, goldMetalMat);
    archCurve.position.set(0, 8.65, 0);
    archCurve.scale.set(1.0, 0.56, 1.0);
    archCurve.castShadow = true;
    archGroup.add(archCurve);

    const archNeonTubeGeo = new THREE.TorusGeometry(7.2, 0.1, 10, 36, Math.PI);
    const archNeonTube = new THREE.Mesh(archNeonTubeGeo, neonCyanMat);
    archNeonTube.position.set(0, 8.65, 0.34);
    archNeonTube.scale.set(0.95, 0.52, 1.0);
    archNeonTube.castShadow = false;
    archGroup.add(archNeonTube);

    const archNeonTubeBack = new THREE.Mesh(archNeonTubeGeo, neonCyanMat);
    archNeonTubeBack.position.set(0, 8.65, -0.34);
    archNeonTubeBack.scale.set(0.95, 0.52, 1.0);
    archNeonTubeBack.castShadow = false;
    archGroup.add(archNeonTubeBack);

    // Illuminated double-sided billboard sign: "GOLDEN VALLEY PARK • SANTA CLARA"
    const signTex = this.textures.getSignTexture(
      'GOLDEN VALLEY PARK • SANTA CLARA',
      'CALIFORNIA THEMEPARK WORLD',
      '#111632',
      '#fbbf24'
    );
    const signBackingGeo = new THREE.BoxGeometry(12.6, 3.1, 0.65);
    const signBackingMat = new THREE.MeshStandardMaterial({
      color: '#192038',
      roughness: 0.4,
      metalness: 0.65,
    });
    const signBacking = new THREE.Mesh(signBackingGeo, signBackingMat);
    signBacking.position.set(0, 10.35, 0);
    signBacking.castShadow = false;
    archGroup.add(signBacking);

    const archSignMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: signTex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    });
    this.signMats.push(archSignMat);
    const signFaceGeo = new THREE.PlaneGeometry(12.2, 2.8);

    const frontSign = new THREE.Mesh(signFaceGeo, archSignMat);
    frontSign.position.set(0, 10.35, 0.34);
    frontSign.castShadow = false;
    archGroup.add(frontSign);

    const backSign = new THREE.Mesh(signFaceGeo, archSignMat);
    backSign.position.set(0, 10.35, -0.34);
    backSign.rotation.y = Math.PI;
    backSign.castShadow = false;
    archGroup.add(backSign);

    // Chasing warm marquee bulbs lining the grand arch curve (3-phase InstancedMesh: 42 -> 3 draw calls!)
    const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const bulbCount = 21;
    const phasePositions: Array<Array<[number, number, number]>> = [[], [], []];
    for (let i = 0; i < bulbCount; i++) {
      const t = i / (bulbCount - 1);
      const theta = Math.PI * (1 - t);
      const bx = Math.cos(theta) * 6.95;
      const by = 8.65 + Math.sin(theta) * 4.02;
      const phase = i % 3;
      phasePositions[phase].push([bx, by, 0.36], [bx, by, -0.36]);
    }

    const dummy = new THREE.Object3D();
    for (let phase = 0; phase < 3; phase++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: '#fff5d8',
        emissive: new THREE.Color('#ffbd59'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      this.archBulbMats.push(bMat);
      this.disposables.push(bMat);

      const list = phasePositions[phase];
      const inst = new THREE.InstancedMesh(bulbGeo, bMat, list.length);
      for (let k = 0; k < list.length; k++) {
        dummy.position.set(list[k][0], list[k][1], list[k][2]);
        dummy.updateMatrix();
        inst.setMatrixAt(k, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = false;
      archGroup.add(inst);
    }

    this.disposables.push(
      spanBeamGeo,
      archCurveGeo,
      archNeonTubeGeo,
      signBackingGeo,
      signBackingMat,
      archSignMat,
      signFaceGeo,
      bulbGeo
    );

    // Twin Entrance Ticket Booths flanking the archway at x = ±10.35
    const awningTex = this.textures.getCarnivalStripeTexture('#ff6b57', '#fff4e0');
    const ticketSignTex = this.textures.getSignTexture(
      'TICKETS',
      'PARK ENTRY',
      '#13213c',
      '#00f2e6'
    );

    const boothBaseGeo = new THREE.BoxGeometry(2.8, 1.35, 2.6);
    const boothGlassGeo = new THREE.BoxGeometry(2.5, 1.45, 2.3);
    const boothRoofGeo = new THREE.ConeGeometry(2.35, 1.45, 4);
    const boothSignGeo = new THREE.PlaneGeometry(2.2, 0.72);
    const boothCounterGeo = new THREE.BoxGeometry(3.05, 0.16, 2.9);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a8e8ff',
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.52,
    });
    const awningMat = new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.72,
      metalness: 0.04,
    });
    const ticketSignMat = new THREE.MeshStandardMaterial({
      map: ticketSignTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: ticketSignTex,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    this.signMats.push(ticketSignMat);

    const interiorGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe8b8',
      emissive: new THREE.Color('#ffb85c'),
      emissiveIntensity: 1.0,
    });
    this.lanternMats.push(interiorGlowMat);

    const interiorLightGeo = new THREE.SphereGeometry(0.24, 8, 6);
    this.disposables.push(
      boothBaseGeo,
      boothGlassGeo,
      boothRoofGeo,
      boothSignGeo,
      boothCounterGeo,
      glassMat,
      awningMat,
      ticketSignMat,
      interiorGlowMat,
      interiorLightGeo
    );

    for (const side of [-1, 1]) {
      const booth = new THREE.Group();
      booth.position.set(side * 10.35, 0, 0.3);

      const base = new THREE.Mesh(boothBaseGeo, stuccoMat);
      base.position.y = 0.675;
      base.castShadow = true;
      base.receiveShadow = true;
      booth.add(base);

      const counter = new THREE.Mesh(boothCounterGeo, tealAccentMat);
      counter.position.y = 1.38;
      counter.castShadow = false;
      booth.add(counter);

      const glass = new THREE.Mesh(boothGlassGeo, glassMat);
      glass.position.y = 2.15;
      glass.castShadow = false;
      booth.add(glass);

      const lamp = new THREE.Mesh(interiorLightGeo, interiorGlowMat);
      lamp.position.y = 2.55;
      lamp.castShadow = false;
      booth.add(lamp);

      const roof = new THREE.Mesh(boothRoofGeo, awningMat);
      roof.position.y = 3.55;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      booth.add(roof);

      const signFront = new THREE.Mesh(boothSignGeo, ticketSignMat);
      signFront.position.set(0, 3.05, 1.32);
      signFront.castShadow = false;
      booth.add(signFront);

      const signBack = new THREE.Mesh(boothSignGeo, ticketSignMat);
      signBack.position.set(0, 3.05, -1.32);
      signBack.rotation.y = Math.PI;
      signBack.castShadow = false;
      booth.add(signBack);

      archGroup.add(booth);
    }

    this.rootGroup.add(archGroup);
  }

  /**
   * Adds 4 stylish illuminated Art-Deco Themed Zone Totem Signposts at the gateways of
   * Celebration Plaza, Thrill Zone, Family & Kids Zone, and Midway & Cafe Boardwalk.
   * Placed on open perimeter verge cells with zero collision blocking walkways.
   */
  private setupZoneTotemSignposts(): void {
    const totemGroup = new THREE.Group();
    totemGroup.name = 'ThemedZoneTotemSignposts';

    const brushed = this.textures.getBrushedMetalTexture();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#ece4d7',
      roughness: 0.66,
      metalness: 0.06,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#161e2e',
      map: brushed,
      roughness: 0.34,
      metalness: 0.78,
    });

    const baseGeo = new THREE.CylinderGeometry(0.68, 0.84, 0.56, 8);
    const columnGeo = new THREE.BoxGeometry(0.46, 3.9, 0.46);
    const ribGeo = new THREE.BoxGeometry(0.09, 3.4, 0.54);
    const collarGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 8);
    const orbGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const frameGeo = new THREE.BoxGeometry(3.52, 1.18, 0.22);
    const trimGeo = new THREE.BoxGeometry(3.58, 0.06, 0.26);
    const faceGeo = new THREE.PlaneGeometry(3.32, 0.98);

    this.disposables.push(
      stoneMat,
      darkSteelMat,
      baseGeo,
      columnGeo,
      ribGeo,
      collarGeo,
      orbGeo,
      frameGeo,
      trimGeo,
      faceGeo
    );

    const placements: Array<{
      zoneId: ParkZoneId;
      x: number;
      z: number;
      rotY: number;
      shortTag: string;
    }> = [
      // Celebration Plaza gateway at free grass cell (18, 30) flanking South Entrance Boulevard
      {
        zoneId: 'celebration_plaza',
        x: 10.0,
        z: 58.0,
        rotY: 0,
        shortTag: 'FOUNTAIN • CAROUSEL • SPIRE',
      },
      // Thrill Zone gateway at free grass cell (19, 11) right beside the Thrill Zone Portal Arch
      {
        zoneId: 'thrill_zone',
        x: 14.0,
        z: -18.0,
        rotY: 0,
        shortTag: 'COASTERS • SKYFALL PLUNGE',
      },
      // Family & Kids Zone gateway at free grass cell (12, 15) beside Family Boardwalk entrance
      {
        zoneId: 'family_zone',
        x: -14.0,
        z: -2.0,
        rotY: Math.PI / 2,
        shortTag: 'BAY WHEEL • SWINGS • GELATO',
      },
      // Midway & Cafe Boardwalk gateway at free grass cell (19, 23) beside Midway Light Arch
      {
        zoneId: 'midway_boardwalk',
        x: 14.0,
        z: 30.0,
        rotY: -Math.PI / 2,
        shortTag: 'CARNIVAL GAMES • PRIZES • CAFES',
      },
    ];

    for (const spec of placements) {
      const zone = PARK_ZONES[spec.zoneId];
      const totem = new THREE.Group();
      totem.name = `ZoneTotem_${spec.zoneId}`;
      totem.position.set(spec.x, 0, spec.z);
      totem.rotation.y = spec.rotY;

      const glowMat = new THREE.MeshStandardMaterial({
        color: zone.accentColor,
        emissive: new THREE.Color(zone.accentColor),
        emissiveIntensity: 1.35,
        roughness: 0.22,
        metalness: 0.1,
      });
      this.archNeonMats.push(glowMat);
      this.disposables.push(glowMat);

      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.28;
      base.castShadow = false;
      base.receiveShadow = true;
      totem.add(base);

      const col = new THREE.Mesh(columnGeo, darkSteelMat);
      col.position.y = 2.45;
      col.castShadow = true;
      col.receiveShadow = true;
      totem.add(col);

      // Glowing vertical zone-color accent ribs
      for (const rx of [-0.24, 0.24]) {
        const rib = new THREE.Mesh(ribGeo, glowMat);
        rib.position.set(rx, 2.35, 0);
        rib.castShadow = false;
        totem.add(rib);
      }

      const collar = new THREE.Mesh(collarGeo, glowMat);
      collar.position.y = 4.46;
      collar.castShadow = false;
      totem.add(collar);

      const orb = new THREE.Mesh(orbGeo, glowMat);
      orb.position.y = 4.82;
      orb.castShadow = false;
      totem.add(orb);

      // Double-sided illuminated zone sign blade mounted at eye-catching height (y = 3.55)
      const signTex = this.textures.getSignTexture(
        zone.name.toUpperCase(),
        spec.shortTag,
        '#0f172a',
        zone.accentColor
      );
      const signFaceMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: signTex,
        emissiveIntensity: 0.8,
        roughness: 0.25,
        metalness: 0.08,
      });
      this.signMats.push(signFaceMat);
      this.disposables.push(signFaceMat);

      const frame = new THREE.Mesh(frameGeo, darkSteelMat);
      frame.position.y = 3.55;
      frame.castShadow = false;
      frame.receiveShadow = true;
      totem.add(frame);

      for (const ty of [4.16, 2.94]) {
        const trim = new THREE.Mesh(trimGeo, glowMat);
        trim.position.y = ty;
        trim.castShadow = false;
        totem.add(trim);
      }

      const front = new THREE.Mesh(faceGeo, signFaceMat);
      front.position.set(0, 3.55, 0.12);
      front.castShadow = false;
      totem.add(front);

      const back = new THREE.Mesh(faceGeo, signFaceMat);
      back.position.set(0, 3.55, -0.12);
      back.rotation.y = Math.PI;
      back.castShadow = false;
      totem.add(back);

      totemGroup.add(totem);
    }

    this.rootGroup.add(totemGroup);
  }

  private createSkylineWindowTextures(): {
    map: THREE.CanvasTexture;
    emissiveMap: THREE.CanvasTexture;
  } {
    const w = 256;
    const h = 512;
    const rand = deterministicRand(71771);

    const cMap = document.createElement('canvas');
    cMap.width = w;
    cMap.height = h;
    const m = cMap.getContext('2d');

    const cEmis = document.createElement('canvas');
    cEmis.width = w;
    cEmis.height = h;
    const e = cEmis.getContext('2d');

    if (m && e) {
      m.fillStyle = '#31425d';
      m.fillRect(0, 0, w, h);

      e.fillStyle = '#000000';
      e.fillRect(0, 0, w, h);

      const cols = 10;
      const rows = 28;
      const cellW = w / cols;
      const cellH = h / rows;

      for (let r = 0; r < rows; r++) {
        const floorLitBias = 0.25 + rand() * 0.55;
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + 4;
          const y = r * cellH + 4;
          const ww = cellW - 8;
          const wh = cellH - 7;

          const isLit = rand() < floorLitBias;
          m.fillStyle = isLit ? '#92b4d4' : '#1f2b40';
          m.fillRect(x, y, ww, wh);

          if (isLit) {
            const paletteRoll = rand();
            if (paletteRoll < 0.65) {
              e.fillStyle = '#ffcf86'; // warm golden apartment interior
            } else if (paletteRoll < 0.86) {
              e.fillStyle = '#8ceeff'; // coastal turquoise penthouse
            } else {
              e.fillStyle = '#ff8bb0'; // coral-pink neon window
            }
            e.fillRect(x, y, ww, wh);
          }
        }
      }
    }

    const map = new THREE.CanvasTexture(cMap);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;

    const emissiveMap = new THREE.CanvasTexture(cEmis);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.needsUpdate = true;

    this.disposables.push(map, emissiveMap);
    return { map, emissiveMap };
  }

  /**
   * Distant stylized coastal skyline towers across the bay batched into 7 InstancedMeshes
   * (~103 draw calls -> 7 draw calls, zero shadow casting!).
   */
  private setupDistantSkyline(): void {
    const rand = deterministicRand(30501);
    const skylineGroup = new THREE.Group();
    skylineGroup.name = 'CoastalBaySkyline';

    const { map, emissiveMap } = this.createSkylineWindowTextures();
    this.skylineWindowMat = new THREE.MeshStandardMaterial({
      color: '#cfdcf0',
      map,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap,
      emissiveIntensity: 0.7,
      roughness: 0.32,
      metalness: 0.55,
    });

    const islandMat = new THREE.MeshStandardMaterial({
      color: '#697c72',
      roughness: 0.92,
      metalness: 0.0,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: '#b8c4d4',
      roughness: 0.4,
      metalness: 0.75,
    });
    this.skylineBeaconMat = new THREE.MeshStandardMaterial({
      color: '#ff4252',
      emissive: new THREE.Color('#ff1f3a'),
      emissiveIntensity: 2.0,
    });

    const crownColors = ['#ff6b9d', '#00f2e6', '#ffaa52'];
    const crownMats = crownColors.map((hex) => {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 1.3,
        roughness: 0.2,
      });
      this.archNeonMats.push(mat);
      this.disposables.push(mat);
      return mat;
    });

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const spireGeo = new THREE.CylinderGeometry(0.16, 0.35, 1, 6);
    const beaconGeo = new THREE.SphereGeometry(0.65, 8, 6);
    const stripGeo = new THREE.CylinderGeometry(0.5, 0.62, 3.2, 24);

    this.disposables.push(
      this.skylineWindowMat,
      islandMat,
      spireMat,
      this.skylineBeaconMat,
      unitBox,
      spireGeo,
      beaconGeo,
      stripGeo
    );

    const dummy = new THREE.Object3D();

    // 1. Coastal barrier land strips batched into 1 InstancedMesh
    const landConfigs = [
      { x: -135, z: -215, sx: 175, sz: 42, rot: 0.24 },
      { x: 140, z: -210, sx: 185, sz: 44, rot: -0.26 },
      { x: 0, z: -248, sx: 140, sz: 34, rot: 0.02 },
    ];
    const islandsInst = new THREE.InstancedMesh(stripGeo, islandMat, landConfigs.length);
    for (let i = 0; i < landConfigs.length; i++) {
      const land = landConfigs[i];
      dummy.position.set(land.x, -1.6, land.z);
      dummy.rotation.set(0, land.rot, 0);
      dummy.scale.set(land.sx, 1, land.sz);
      dummy.updateMatrix();
      islandsInst.setMatrixAt(i, dummy.matrix);
    }
    islandsInst.instanceMatrix.needsUpdate = true;
    islandsInst.castShadow = false;
    islandsInst.receiveShadow = false;
    skylineGroup.add(islandsInst);

    // Collect transforms for all 36 skyline towers, penthouses, neon crowns, spires & beacons
    const bodyMatrices: THREE.Matrix4[] = [];
    const crownMatrices: THREE.Matrix4[][] = [[], [], []];
    const spireMatrices: THREE.Matrix4[] = [];
    const beaconMatrices: THREE.Matrix4[] = [];

    const towerCount = 36;
    for (let i = 0; i < towerCount; i++) {
      const t = i / (towerCount - 1);
      const angle = -Math.PI * 0.92 + t * Math.PI * 0.84;
      const dist = 205 + rand() * 52;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist - 14;

      const centerDip = 1.0 - 0.32 * Math.exp(-Math.pow((t - 0.5) * 4.5, 2));
      const width = 9 + rand() * 11;
      const depth = 9 + rand() * 11;
      const height = (24 + rand() * 58) * centerDip;
      const rotY = (rand() - 0.5) * 0.4;

      dummy.position.set(tx, height * 0.5 - 1.3, tz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      bodyMatrices.push(dummy.matrix.clone());

      if (height > 44) {
        const pentH = 5 + rand() * 9;
        dummy.position.set(tx, height + pentH * 0.5 - 1.3, tz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(width * 0.64, pentH, depth * 0.64);
        dummy.updateMatrix();
        bodyMatrices.push(dummy.matrix.clone());

        dummy.position.set(tx, height + pentH - 1.15, tz);
        dummy.scale.set(width * 0.68, 0.75, depth * 0.68);
        dummy.updateMatrix();
        crownMatrices[i % crownMats.length].push(dummy.matrix.clone());

        if (rand() > 0.42) {
          const spireH = 8 + rand() * 11;
          dummy.position.set(tx, height + pentH + spireH * 0.5 - 1.2, tz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, spireH, 1);
          dummy.updateMatrix();
          spireMatrices.push(dummy.matrix.clone());

          dummy.position.set(tx, height + pentH + spireH - 1.0, tz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          beaconMatrices.push(dummy.matrix.clone());
        }
      }
    }

    const addInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      matrices: THREE.Matrix4[]
    ) => {
      if (matrices.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) inst.setMatrixAt(i, matrices[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = false;
      skylineGroup.add(inst);
    };

    addInst(unitBox, this.skylineWindowMat, bodyMatrices);
    for (let c = 0; c < crownMats.length; c++) {
      addInst(unitBox, crownMats[c], crownMatrices[c]);
    }
    addInst(spireGeo, spireMat, spireMatrices);
    addInst(beaconGeo, this.skylineBeaconMat, beaconMatrices);

    this.rootGroup.add(skylineGroup);
  }

  private createParticleSpriteTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        0,
        size / 2,
        size / 2,
        size / 2
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.35, 'rgba(255, 240, 195, 0.75)');
      grad.addColorStop(0.7, 'rgba(255, 210, 130, 0.18)');
      grad.addColorStop(1, 'rgba(255, 200, 110, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.disposables.push(tex);
    return tex;
  }

  private setupAmbientParticles(): void {
    const rand = deterministicRand(60606);
    const count = 200;
    this.particlePositions = new Float32Array(count * 3);
    this.particles = [];

    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 124;
      const y = 0.9 + rand() * 14.5;
      const z = (rand() - 0.5) * 124;
      this.particles.push({
        x,
        y,
        z,
        vx: (rand() - 0.5) * 0.42,
        vy: 0.08 + rand() * 0.22,
        vz: (rand() - 0.5) * 0.42,
        phase: rand() * Math.PI * 2,
      });
      this.particlePositions[i * 3] = x;
      this.particlePositions[i * 3 + 1] = y;
      this.particlePositions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));

    const spriteTex = this.createParticleSpriteTexture();
    this.particleMaterial = new THREE.PointsMaterial({
      map: spriteTex,
      color: new THREE.Color('#ffdca2'),
      size: 0.48,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.particlePoints = new THREE.Points(geo, this.particleMaterial);
    this.particlePoints.frustumCulled = false;
    this.rootGroup.add(this.particlePoints);
    this.disposables.push(geo, this.particleMaterial);
  }

  private createComposerTarget(samples: number): THREE.WebGLRenderTarget {
    const pixelRatio = this.renderer.getPixelRatio();
    const rtWidth = Math.max(1, Math.floor(this.viewportWidth * pixelRatio));
    const rtHeight = Math.max(1, Math.floor(this.viewportHeight * pixelRatio));
    const maxSamples = this.renderer.capabilities.maxSamples || 0;
    const safeSamples = maxSamples > 0 ? Math.min(samples, maxSamples) : 0;

    return new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples: safeSamples,
    });
  }

  private setupPostProcessing(): void {
    const cfg = this.getQualityConfig(this.quality);
    const pixelRatio = this.renderer.getPixelRatio();
    this.renderTarget = this.createComposerTarget(cfg.samples);

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    const { w: bloomW, h: bloomH } = this.getHalfResBloomSize();
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomW, bloomH),
      PRESETS.golden.bloomStrength,
      0.45,
      PRESETS.golden.bloomThreshold
    );
    this.bloomPass.setSize(bloomW, bloomH);
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  private applyImmediatePreset(p: TimePreset): void {
    this.nightFactor = p.nightFactor;
    this.currentExposure = p.exposure;
    this.currentEnvIntensity = p.envIntensity;
    this.currentBloomStrength = p.bloomStrength;
    this.currentBloomThreshold = p.bloomThreshold;
    this.currentSunDir.copy(p.sunDir);

    this.renderer.toneMappingExposure = p.exposure;
    this.scene.environmentIntensity = p.envIntensity;

    this.skyUniforms.uZenithColor.value.copy(p.zenithColor);
    this.skyUniforms.uMidColor.value.copy(p.midColor);
    this.skyUniforms.uHorizonColor.value.copy(p.horizonColor);
    this.skyUniforms.uGroundBounceColor.value.copy(p.groundBounceColor);
    this.skyUniforms.uSunDir.value.copy(p.sunDir);
    this.skyUniforms.uSunColor.value.copy(p.sunColor);
    this.skyUniforms.uSunGlowColor.value.copy(p.sunGlowColor);
    this.skyUniforms.uSunIntensity.value = p.sunIntensity;
    this.skyUniforms.uNightFactor.value = p.nightFactor;

    this.sunLight.color.copy(p.dirLightColor);
    this.sunLight.intensity = p.dirLightIntensity;
    this.sunLight.position.copy(p.sunDir).multiplyScalar(118);

    this.hemiLight.color.copy(p.hemiSkyColor);
    this.hemiLight.groundColor.copy(p.hemiGroundColor);
    this.hemiLight.intensity = p.hemiIntensity;

    this.bounceLight.color.copy(p.bounceColor);
    this.bounceLight.intensity = p.bounceIntensity;

    this.fog.color.copy(p.fogColor);
    this.fog.density = p.fogDensity;

    this.cloudMaterial.color.copy(p.cloudColor);
    this.cloudMaterial.emissive.copy(p.cloudEmissive);

    this.waterMaterial.color.copy(p.waterColor);
    this.waterMaterial.sheenColor.copy(p.waterSheen);

    this.bloomPass.strength = p.bloomStrength;
    this.bloomPass.threshold = p.bloomThreshold;
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.currentTimeOfDay = tod;
    if (tod === 'day') {
      this.hour24 = 12.5;
    } else if (tod === 'golden') {
      this.hour24 = 17.8;
    } else {
      this.hour24 = 21.5;
    }
  }

  public getTimeOfDay(): TimeOfDay {
    return this.currentTimeOfDay;
  }

  public getNightFactor(): number {
    return this.nightFactor;
  }

  public setAutoTimeCycle(enabled: boolean): void {
    this.autoTimeCycle = enabled;
  }

  public isAutoTimeCycle(): boolean {
    return this.autoTimeCycle;
  }

  public getTimeClock(): TimeClockState {
    const normalized = ((this.hour24 % 24) + 24) % 24;
    return {
      hour24: normalized,
      formattedTime: formatHour24(normalized),
      periodLabel: getPeriodLabel(normalized),
      autoCycle: this.autoTimeCycle,
      targetGuestRatio: computeTargetGuestRatio(normalized),
    };
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  public setQuality(q: GraphicsQuality): void {
    if (this.quality === q) return;
    this.quality = q;
    this.lowFpsDuration = 0;
    this.fpsGuardCooldown = 3.0;

    const cfg = this.getQualityConfig(q);
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    this.renderer.setPixelRatio(dpr);

    // Update shadow map filter type safely (recompile scene materials only if filter changed)
    if (this.renderer.shadowMap.type !== cfg.shadowType) {
      this.renderer.shadowMap.type = cfg.shadowType;
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.needsUpdate = true;
          } else if (obj.material) {
            obj.material.needsUpdate = true;
          }
        }
      });
    }

    if (this.sunLight.shadow.mapSize.x !== cfg.shadowRes) {
      this.sunLight.shadow.mapSize.set(cfg.shadowRes, cfg.shadowRes);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.needsUpdate = true;
    }

    // Recreate composer targets cleanly with updated MSAA sample count & half-res bloom
    const oldTarget1 = this.composer.renderTarget1;
    const oldTarget2 = this.composer.renderTarget2;
    this.renderTarget = this.createComposerTarget(cfg.samples);
    this.composer.reset(this.renderTarget);
    oldTarget1.dispose();
    oldTarget2.dispose();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);
    const { w: bloomW, h: bloomH } = this.getHalfResBloomSize();
    this.bloomPass.setSize(bloomW, bloomH);
  }

  public resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);

    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(this.viewportWidth, this.viewportHeight);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);
    // Keep UnrealBloomPass at half-resolution after EffectComposer.setSize() resets passes
    const { w: bloomW, h: bloomH } = this.getHalfResBloomSize();
    this.bloomPass.setSize(bloomW, bloomH);
  }

  private updateAdaptiveFpsGuard(rawDt: number, safeDt: number, elapsed: number): void {
    if (this.quality === 'perf') return;
    if (elapsed < 2.2) return;

    if (this.fpsGuardCooldown > 0) {
      this.fpsGuardCooldown = Math.max(0, this.fpsGuardCooldown - safeDt);
      return;
    }

    // Ignore tab-switch spikes (> 250ms) and zero-delta frames
    if (rawDt <= 0.001 || rawDt > 0.25) return;

    const frameMs = rawDt * 1000;
    this.rollingFrameMs = THREE.MathUtils.lerp(this.rollingFrameMs, frameMs, 0.08);
    const rollingFps = 1000 / Math.max(1, this.rollingFrameMs);

    if (rollingFps < 34) {
      this.lowFpsDuration += safeDt;
      if (this.lowFpsDuration > 2.5) {
        const nextQuality: GraphicsQuality = this.quality === 'ultra' ? 'high' : 'perf';
        this.setQuality(nextQuality);
        this.rollingFrameMs = 16.67;
        this.onQualityAutoChanged?.(nextQuality);
      }
    } else {
      this.lowFpsDuration = Math.max(0, this.lowFpsDuration - safeDt * 1.5);
    }
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    // 1. Real-time Adaptive FPS Guard (auto-steps down if FPS stays < 34 for > 2.5s)
    this.updateAdaptiveFpsGuard(dt, safeDt, elapsed);

    // 2. Continuous live 24-hour clock progression
    if (this.autoTimeCycle) {
      this.hour24 = (this.hour24 + safeDt * HOURS_PER_SECOND) % 24;
    }
    this.currentTimeOfDay = hourToTimeOfDay(this.hour24);
    const target = evalClockPreset(this.hour24, this.evalTarget);

    const lerpAlpha = 1 - Math.exp(-safeDt * 3.2);

    // Smoothly transition sky, lighting, fog, clouds, ocean & bloom
    this.nightFactor = THREE.MathUtils.lerp(this.nightFactor, target.nightFactor, lerpAlpha);
    this.currentExposure = THREE.MathUtils.lerp(
      this.currentExposure,
      target.exposure,
      lerpAlpha
    );
    this.currentEnvIntensity = THREE.MathUtils.lerp(
      this.currentEnvIntensity,
      target.envIntensity,
      lerpAlpha
    );
    this.currentBloomStrength = THREE.MathUtils.lerp(
      this.currentBloomStrength,
      target.bloomStrength,
      lerpAlpha
    );
    this.currentBloomThreshold = THREE.MathUtils.lerp(
      this.currentBloomThreshold,
      target.bloomThreshold,
      lerpAlpha
    );

    this.currentSunDir.lerp(target.sunDir, lerpAlpha).normalize();

    this.renderer.toneMappingExposure = this.currentExposure;
    this.scene.environmentIntensity = this.currentEnvIntensity;

    // Update Sky shader uniforms
    this.skyUniforms.uTime.value = elapsed;
    this.skyUniforms.uNightFactor.value = this.nightFactor;
    this.skyUniforms.uZenithColor.value.lerp(target.zenithColor, lerpAlpha);
    this.skyUniforms.uMidColor.value.lerp(target.midColor, lerpAlpha);
    this.skyUniforms.uHorizonColor.value.lerp(target.horizonColor, lerpAlpha);
    this.skyUniforms.uGroundBounceColor.value.lerp(target.groundBounceColor, lerpAlpha);
    this.skyUniforms.uSunDir.value.copy(this.currentSunDir);
    this.skyUniforms.uSunColor.value.lerp(target.sunColor, lerpAlpha);
    this.skyUniforms.uSunGlowColor.value.lerp(target.sunGlowColor, lerpAlpha);
    this.skyUniforms.uSunIntensity.value = THREE.MathUtils.lerp(
      this.skyUniforms.uSunIntensity.value,
      target.sunIntensity,
      lerpAlpha
    );

    // Keep sky dome centered on camera so horizon never shifts
    this.skyMesh.position.copy(this.camera.position);

    // Update lighting & fog
    this.sunLight.color.lerp(target.dirLightColor, lerpAlpha);
    this.sunLight.intensity = THREE.MathUtils.lerp(
      this.sunLight.intensity,
      target.dirLightIntensity,
      lerpAlpha
    );
    this.sunLight.position.copy(this.currentSunDir).multiplyScalar(118);

    this.hemiLight.color.lerp(target.hemiSkyColor, lerpAlpha);
    this.hemiLight.groundColor.lerp(target.hemiGroundColor, lerpAlpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      target.hemiIntensity,
      lerpAlpha
    );

    this.bounceLight.color.lerp(target.bounceColor, lerpAlpha);
    this.bounceLight.intensity = THREE.MathUtils.lerp(
      this.bounceLight.intensity,
      target.bounceIntensity,
      lerpAlpha
    );

    this.fog.color.lerp(target.fogColor, lerpAlpha);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, target.fogDensity, lerpAlpha);

    // Bloom pass tuning (skipped entirely during render() when in 'perf')
    if (this.quality !== 'perf') {
      const qualityBloomScale = this.quality === 'ultra' ? 1.0 : 0.85;
      this.bloomPass.strength = this.currentBloomStrength * qualityBloomScale;
      this.bloomPass.threshold = this.currentBloomThreshold;
    }

    // Instanced clouds drift & tint (1 draw call)
    this.cloudMaterial.color.lerp(target.cloudColor, lerpAlpha);
    this.cloudMaterial.emissive.lerp(target.cloudEmissive, lerpAlpha);
    this.cloudMaterial.emissiveIntensity = THREE.MathUtils.lerp(
      0.16,
      0.34,
      1 - Math.abs(this.nightFactor - 0.38) * 1.5
    );
    for (let i = 0; i < this.cloudClusters.length; i++) {
      const cloud = this.cloudClusters[i];
      cloud.x += cloud.speed * safeDt;
      if (cloud.x > 310) cloud.x = -310;
    }
    this.syncCloudInstances(elapsed);

    // Animated shimmering ocean water & gentle surf pulse
    this.waterMaterial.color.lerp(target.waterColor, lerpAlpha);
    this.waterMaterial.sheenColor.lerp(target.waterSheen, lerpAlpha);
    this.waterBumpTex.offset.x = (elapsed * 0.018) % 1;
    this.waterBumpTex.offset.y = (elapsed * 0.012 + Math.sin(elapsed * 0.3) * 0.008) % 1;
    this.waterMesh.position.y = -1.35 + Math.sin(elapsed * 0.85) * 0.04;

    const foamPulse = 1 + Math.sin(elapsed * 1.15) * 0.012;
    this.foamMesh.scale.set(foamPulse, foamPulse, 1);
    this.foamMaterial.opacity =
      (0.28 + 0.1 * Math.sin(elapsed * 1.15)) * (1 - this.nightFactor * 0.5);

    // Dynamic skyline windows, aviation beacons, perimeter lanterns, zone totems & grand arch marquee
    this.skylineWindowMat.emissiveIntensity = 0.12 + this.nightFactor * 1.55;

    const beaconPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
    this.skylineBeaconMat.emissiveIntensity =
      (0.3 + beaconPulse * 2.4) * (0.35 + this.nightFactor * 0.9);

    const lanternGlow = 0.25 + this.nightFactor * 1.65;
    for (let i = 0; i < this.lanternMats.length; i++) {
      this.lanternMats[i].emissiveIntensity = lanternGlow;
    }

    const neonGlow = 0.55 + this.nightFactor * 1.6;
    for (let i = 0; i < this.archNeonMats.length; i++) {
      this.archNeonMats[i].emissiveIntensity = neonGlow;
    }

    const signGlow = 0.52 + this.nightFactor * 0.82;
    for (let i = 0; i < this.signMats.length; i++) {
      this.signMats[i].emissiveIntensity = signGlow;
    }

    // 3-phase chasing warm marquee bulbs on the grand entrance archway
    for (let i = 0; i < this.archBulbMats.length; i++) {
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.2 - i * ((Math.PI * 2) / 3));
      this.archBulbMats[i].emissiveIntensity =
        (0.45 + wave * 1.35) * (0.55 + this.nightFactor * 0.95);
    }

    // Floating golden sun-motes / twinkling coastal fireflies
    const posAttr = this.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      pt.x += (pt.vx + Math.sin(elapsed * 0.5 + pt.phase) * 0.16) * safeDt;
      pt.y += (pt.vy * Math.sin(elapsed * 0.8 + pt.phase) * 0.45 + 0.05) * safeDt;
      pt.z += (pt.vz + Math.cos(elapsed * 0.45 + pt.phase) * 0.16) * safeDt;

      if (pt.x > 62) pt.x = -62;
      if (pt.x < -62) pt.x = 62;
      if (pt.z > 62) pt.z = -62;
      if (pt.z < -62) pt.z = 62;
      if (pt.y > 16) pt.y = 0.9;
      if (pt.y < 0.8) pt.y = 15.2;

      this.particlePositions[i * 3] = pt.x;
      this.particlePositions[i * 3 + 1] = pt.y;
      this.particlePositions[i * 3 + 2] = pt.z;
    }
    posAttr.needsUpdate = true;

    // Shift particle color & brightness smoothly (sun-motes vs glowing night fireflies)
    this.particleMaterial.color.lerp(
      this.nightFactor > 0.65 ? PARTICLE_COLOR_FIREFLY : PARTICLE_COLOR_WARM,
      lerpAlpha
    );
    this.particleMaterial.opacity = 0.35 + this.nightFactor * 0.5;
    this.particleMaterial.size = 0.42 + this.nightFactor * 0.24;
  }

  public render(): void {
    if (this.isSoftwareRenderer || this.quality === 'perf') {
      // Direct rendering skips bloom FBO completely for 60 FPS on any laptop / integrated GPU
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  public getGroundPlane(): THREE.Mesh {
    return this.groundMesh;
  }

  public dispose(): void {
    this.scene.remove(this.rootGroup);
    if (this.scene.environment === this.envRenderTarget.texture) {
      this.scene.environment = null;
    }
    this.scene.fog = null;

    this.composer.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
