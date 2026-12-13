import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GraphicsQuality, PARK_HALF_SIZE, TimeOfDay } from '../types';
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
    bloomStrength: 0.3,
    bloomThreshold: 0.84,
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
    bloomStrength: 0.65,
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

    // Subtle Vice-City coastal neon horizon glow at night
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

interface CloudCluster {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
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
 * Manages the GTA6-inspired coastal sky, lighting, PMREM reflections,
 * park ground, boardwalk, ocean, Vice-City skyline, grand entrance archway,
 * atmospheric particles, and ACES + UnrealBloom post-processing pipeline.
 */
export class EnvironmentManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: TextureFactory;

  private readonly rootGroup = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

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

  // Clouds
  private cloudClusters: CloudCluster[] = [];
  private cloudMaterial!: THREE.MeshStandardMaterial;

  // Ground & Ocean
  private groundMesh!: THREE.Mesh;
  private waterMesh!: THREE.Mesh;
  private waterMaterial!: THREE.MeshPhysicalMaterial;
  private waterBumpTex!: THREE.CanvasTexture;
  private foamMesh!: THREE.Mesh;
  private foamMaterial!: THREE.MeshBasicMaterial;

  // Dynamic night-lit materials & animated props
  private skylineWindowMat!: THREE.MeshStandardMaterial;
  private skylineBeaconMats: THREE.MeshStandardMaterial[] = [];
  private lanternMats: THREE.MeshStandardMaterial[] = [];
  private archBulbMats: THREE.MeshStandardMaterial[] = [];
  private archNeonMats: THREE.MeshStandardMaterial[] = [];
  private archSignMat!: THREE.MeshStandardMaterial;

  // Ambient floating particles
  private particlePoints!: THREE.Points;
  private particlePositions!: Float32Array;
  private particleMaterial!: THREE.PointsMaterial;
  private particles: FloatingParticle[] = [];

  // State
  private currentTimeOfDay: TimeOfDay = 'golden';
  private quality: GraphicsQuality = 'ultra';
  private isSoftwareRenderer = false;
  private viewportWidth: number;
  private viewportHeight: number;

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
    this.isSoftwareRenderer = this.detectSoftwareRenderer();

    const size = new THREE.Vector2();
    renderer.getSize(size);
    this.viewportWidth = Math.max(1, size.x || window.innerWidth || 1280);
    this.viewportHeight = Math.max(1, size.y || window.innerHeight || 720);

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
    this.setupDistantSkyline();
    this.setupAmbientParticles();
    this.setupPostProcessing();

    // Apply initial preset immediately
    this.applyImmediatePreset(PRESETS.golden);
  }

  private detectSoftwareRenderer(): boolean {
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      return /swiftshader|llvmpipe|software|mesa offscreen/i.test(raw);
    } catch {
      return false;
    }
  }

  private configureRenderer(): void {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = PRESETS.golden.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isSoftwareRenderer
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const maxDpr = this.isSoftwareRenderer ? 1 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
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

    const skyGeo = new THREE.SphereGeometry(520, 48, 32);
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

    this.sunLight = new THREE.DirectionalLight(p.dirLightColor, p.dirLightIntensity);
    this.sunLight.position.copy(p.sunDir).multiplyScalar(118);
    this.sunLight.castShadow = true;
    const initShadowRes = this.isSoftwareRenderer ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(initShadowRes, initShadowRes);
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

    this.hemiLight = new THREE.HemisphereLight(p.hemiSkyColor, p.hemiGroundColor, p.hemiIntensity);
    this.rootGroup.add(this.hemiLight);

    // Warm/cool atmospheric bounce fill from opposite azimuth
    this.bounceLight = new THREE.DirectionalLight(p.bounceColor, p.bounceIntensity);
    this.bounceLight.position.set(70, 38, 82);
    this.bounceLight.castShadow = false;
    this.rootGroup.add(this.bounceLight);
  }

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
      const cluster = new THREE.Group();
      const angle = (i / cloudCount) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const radius = 105 + rand() * 195;
      const baseY = 58 + rand() * 36;

      cluster.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      cluster.rotation.y = rand() * Math.PI * 2;

      const puffs = 4 + Math.floor(rand() * 4);
      for (let j = 0; j < puffs; j++) {
        const mesh = new THREE.Mesh(puffGeo, this.cloudMaterial);
        const rx = (rand() - 0.5) * 24;
        const ry = (rand() - 0.35) * 4.5;
        const rz = (rand() - 0.5) * 12;
        const sx = 8 + rand() * 11;
        const sy = 3.2 + rand() * 4.2;
        const sz = 6 + rand() * 8;
        mesh.position.set(rx, ry, rz);
        mesh.scale.set(sx, sy, sz);
        cluster.add(mesh);
      }

      this.rootGroup.add(cluster);
      this.cloudClusters.push({
        group: cluster,
        speed: 0.55 + rand() * 0.95,
        baseY,
        phase: rand() * Math.PI * 2,
      });
    }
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
    this.waterMesh.receiveShadow = true;
    this.rootGroup.add(this.waterMesh);
    this.disposables.push(waterGeo, this.waterMaterial);
  }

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

    const pillarGeo = new THREE.BoxGeometry(0.75, 2.0, 0.75);
    const capGeo = new THREE.BoxGeometry(0.92, 0.2, 0.92);
    const lanternGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.36, 8);
    const picketGeo = new THREE.BoxGeometry(0.11, 1.35, 0.11);

    this.disposables.push(
      pillarMat,
      capMat,
      railMat,
      lanternMat,
      pillarGeo,
      capGeo,
      lanternGeo,
      picketGeo
    );

    const span = 8; // 8m between stone pillars => 16 bays per 128m side
    const pillarPositions: Array<[number, number, boolean]> = [];

    // Build fence segments along all 4 sides, leaving South entrance gap x in [-11.5, 11.5]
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

          // Top & bottom horizontal white rails
          const railGeo = new THREE.BoxGeometry(0.16, 0.14, span - 0.6);
          this.disposables.push(railGeo);

          for (const ry of [0.45, 1.38]) {
            const rail = new THREE.Mesh(railGeo, railMat);
            rail.position.set(mx, ry, mz);
            rail.rotation.y = rotY;
            rail.castShadow = true;
            rail.receiveShadow = true;
            fenceGroup.add(rail);
          }

          // Vertical white coastal pickets along the bay
          const picketCount = 7;
          for (let p = 1; p <= picketCount; p++) {
            const t = p / (picketCount + 1);
            const picket = new THREE.Mesh(picketGeo, railMat);
            picket.position.set(px + ux * (span * t), 0.85, pz + uz * (span * t));
            picket.castShadow = true;
            fenceGroup.add(picket);
          }
        }
      }
    };

    buildFenceEdge(-half, -half, half, -half, false); // North
    buildFenceEdge(half, -half, half, half, false); // East
    buildFenceEdge(-half, -half, -half, half, false); // West
    buildFenceEdge(-half, half, half, half, true); // South (with entrance gap)

    // Deduplicate corner pillars
    const seen = new Set<string>();
    for (const [px, pz, hasLantern] of pillarPositions) {
      const key = `${Math.round(px)},${Math.round(pz)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 1.0, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      fenceGroup.add(pillar);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(px, 2.08, pz);
      cap.castShadow = true;
      fenceGroup.add(cap);

      if (hasLantern) {
        const lantern = new THREE.Mesh(lanternGeo, lanternMat);
        lantern.position.set(px, 2.36, pz);
        fenceGroup.add(lantern);
      }
    }

    this.rootGroup.add(fenceGroup);

    // Coastal palms framing the beach outside the perimeter
    this.addOuterCoastalPalms();
  }

  private addOuterCoastalPalms(): void {
    const rand = deterministicRand(44112);
    const palmGroup = new THREE.Group();
    palmGroup.name = 'CoastalOuterPalms';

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

    for (const [px, pz] of spots) {
      const tree = new THREE.Group();
      const groundY = Math.abs(px) < 71 && Math.abs(pz) < 71 ? -0.05 : -0.78;
      tree.position.set(px, groundY, pz);

      const heightScale = 0.85 + rand() * 0.45;
      const leanAngle = rand() * Math.PI * 2;
      const leanAmount = 0.12 + rand() * 0.14;

      let curX = 0;
      let curY = 0;
      let curZ = 0;
      const segments = 4;

      for (let s = 0; s < segments; s++) {
        const seg = new THREE.Mesh(trunkSegGeo, trunkMat);
        const segLen = 2.2 * heightScale;
        const t = (s + 0.5) / segments;
        const tilt = leanAmount * t * 1.4;
        seg.scale.set(1 - s * 0.14, heightScale, 1 - s * 0.14);
        seg.position.set(
          curX + Math.cos(leanAngle) * tilt * 1.4,
          curY + segLen * 0.5,
          curZ + Math.sin(leanAngle) * tilt * 1.4
        );
        seg.rotation.z = -Math.cos(leanAngle) * tilt;
        seg.rotation.x = Math.sin(leanAngle) * tilt;
        seg.castShadow = true;
        tree.add(seg);

        curX += Math.cos(leanAngle) * tilt * 2.1;
        curY += segLen * 0.92;
        curZ += Math.sin(leanAngle) * tilt * 2.1;
      }

      // Crown of arching palm fronds
      const crown = new THREE.Group();
      crown.position.set(curX, curY, curZ);
      const frondCount = 7;
      for (let f = 0; f < frondCount; f++) {
        const a = (f / frondCount) * Math.PI * 2 + rand() * 0.3;
        const frondHolder = new THREE.Group();
        frondHolder.rotation.y = a;
        const frond = new THREE.Mesh(frondGeo, frondMat);
        frond.position.set(0, 0.25, 1.85);
        frond.rotation.x = Math.PI * 0.62;
        frond.castShadow = true;
        frondHolder.add(frond);
        crown.add(frondHolder);
      }
      tree.add(crown);
      palmGroup.add(tree);
    }

    this.rootGroup.add(palmGroup);
  }

  /**
   * Grand illuminated "SOLAR COAST • THEMEPARK WORLD" entrance archway at (0, 0, 62)
   * with chasing marquee bulbs, Vice-City neon accents, and twin ticket booths.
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
      fin.castShadow = true;
      archGroup.add(fin);

      const finial = new THREE.Mesh(finialGeo, goldMetalMat);
      finial.position.set(px, 10.35, 0);
      finial.castShadow = true;
      archGroup.add(finial);

      // Vertical cyan & coral neon accent tubes on front & back of pylons
      for (const zOff of [-1.08, 1.08]) {
        const cyanBar = new THREE.Mesh(neonBarGeo, neonCyanMat);
        cyanBar.position.set(px - side * 0.45, 5.2, zOff);
        archGroup.add(cyanBar);

        const coralBar = new THREE.Mesh(neonBarGeo, neonCoralMat);
        coralBar.position.set(px + side * 0.45, 5.2, zOff);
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
    archGroup.add(archNeonTube);

    const archNeonTubeBack = new THREE.Mesh(archNeonTubeGeo, neonCyanMat);
    archNeonTubeBack.position.set(0, 8.65, -0.34);
    archNeonTubeBack.scale.set(0.95, 0.52, 1.0);
    archGroup.add(archNeonTubeBack);

    // Illuminated double-sided billboard sign: "SOLAR COAST • THEMEPARK WORLD"
    const signTex = this.textures.getSignTexture(
      'SOLAR COAST • THEMEPARK WORLD',
      'VICE BOARDWALK & RESORT',
      '#111632',
      '#ff7b52'
    );
    const signBackingGeo = new THREE.BoxGeometry(12.6, 3.1, 0.65);
    const signBackingMat = new THREE.MeshStandardMaterial({
      color: '#192038',
      roughness: 0.4,
      metalness: 0.65,
    });
    const signBacking = new THREE.Mesh(signBackingGeo, signBackingMat);
    signBacking.position.set(0, 10.35, 0);
    signBacking.castShadow = true;
    archGroup.add(signBacking);

    this.archSignMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: signTex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    });
    const signFaceGeo = new THREE.PlaneGeometry(12.2, 2.8);

    const frontSign = new THREE.Mesh(signFaceGeo, this.archSignMat);
    frontSign.position.set(0, 10.35, 0.34);
    archGroup.add(frontSign);

    const backSign = new THREE.Mesh(signFaceGeo, this.archSignMat);
    backSign.position.set(0, 10.35, -0.34);
    backSign.rotation.y = Math.PI;
    archGroup.add(backSign);

    // Chasing warm marquee bulbs lining the grand arch curve
    const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const bulbCount = 21;
    for (let i = 0; i < bulbCount; i++) {
      const t = i / (bulbCount - 1);
      const theta = Math.PI * (1 - t);
      const bx = Math.cos(theta) * 6.95;
      const by = 8.65 + Math.sin(theta) * 4.02;

      const bMat = new THREE.MeshStandardMaterial({
        color: '#fff5d8',
        emissive: new THREE.Color('#ffbd59'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      this.archBulbMats.push(bMat);
      this.disposables.push(bMat);

      for (const bz of [0.36, -0.36]) {
        const bulb = new THREE.Mesh(bulbGeo, bMat);
        bulb.position.set(bx, by, bz);
        archGroup.add(bulb);
      }
    }

    this.disposables.push(
      spanBeamGeo,
      archCurveGeo,
      archNeonTubeGeo,
      signBackingGeo,
      signBackingMat,
      this.archSignMat,
      signFaceGeo,
      bulbGeo
    );

    // Twin Entrance Ticket Booths flanking the archway at x = ±10.2
    const awningTex = this.textures.getCarnivalStripeTexture('#ff6b57', '#fff4e0');
    const ticketSignTex = this.textures.getSignTexture('TICKETS', 'PARK ENTRY', '#13213c', '#00f2e6');

    const boothBaseGeo = new THREE.BoxGeometry(2.8, 1.35, 2.6);
    const boothGlassGeo = new THREE.BoxGeometry(2.5, 1.45, 2.3);
    const boothRoofGeo = new THREE.ConeGeometry(2.35, 1.45, 4);
    const boothSignGeo = new THREE.PlaneGeometry(2.2, 0.72);
    const boothCounterGeo = new THREE.BoxGeometry(3.05, 0.16, 2.9);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#a8e8ff',
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.45,
      transparent: true,
      opacity: 0.65,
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
    const interiorGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe8b8',
      emissive: new THREE.Color('#ffb85c'),
      emissiveIntensity: 1.0,
    });
    this.lanternMats.push(interiorGlowMat);

    this.disposables.push(
      boothBaseGeo,
      boothGlassGeo,
      boothRoofGeo,
      boothSignGeo,
      boothCounterGeo,
      glassMat,
      awningMat,
      ticketSignMat,
      interiorGlowMat
    );

    const interiorLightGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this.disposables.push(interiorLightGeo);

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
      counter.castShadow = true;
      booth.add(counter);

      const glass = new THREE.Mesh(boothGlassGeo, glassMat);
      glass.position.y = 2.15;
      booth.add(glass);

      const lamp = new THREE.Mesh(interiorLightGeo, interiorGlowMat);
      lamp.position.y = 2.55;
      booth.add(lamp);

      const roof = new THREE.Mesh(boothRoofGeo, awningMat);
      roof.position.y = 3.55;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      booth.add(roof);

      const signFront = new THREE.Mesh(boothSignGeo, ticketSignMat);
      signFront.position.set(0, 3.05, 1.32);
      booth.add(signFront);

      const signBack = new THREE.Mesh(boothSignGeo, ticketSignMat);
      signBack.position.set(0, 3.05, -1.32);
      signBack.rotation.y = Math.PI;
      booth.add(signBack);

      archGroup.add(booth);
    }

    this.rootGroup.add(archGroup);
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
              e.fillStyle = '#ff8bb0'; // Vice-City coral-pink neon window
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
   * Distant stylized Vice-City coastal skyline towers across the bay with warm lit windows
   * and rooftop neon crowns/beacons.
   */
  private setupDistantSkyline(): void {
    const rand = deterministicRand(30501);
    const skylineGroup = new THREE.Group();
    skylineGroup.name = 'ViceCitySkyline';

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

    this.disposables.push(this.skylineWindowMat, islandMat, spireMat, unitBox, spireGeo, beaconGeo);

    // Two scenic coastal barrier land strips across the bay (North-West & North-East)
    const landConfigs = [
      { x: -135, z: -215, sx: 175, sz: 42, rot: 0.24 },
      { x: 140, z: -210, sx: 185, sz: 44, rot: -0.26 },
      { x: 0, z: -248, sx: 140, sz: 34, rot: 0.02 },
    ];
    for (const land of landConfigs) {
      const stripGeo = new THREE.CylinderGeometry(0.5, 0.62, 3.2, 24);
      const strip = new THREE.Mesh(stripGeo, islandMat);
      strip.position.set(land.x, -1.6, land.z);
      strip.scale.set(land.sx, 1, land.sz);
      strip.rotation.y = land.rot;
      skylineGroup.add(strip);
      this.disposables.push(stripGeo);
    }

    // 36 stylized coastal skyline towers arranged in an iconic crescent arc along the horizon
    const towerCount = 36;
    for (let i = 0; i < towerCount; i++) {
      const t = i / (towerCount - 1);
      // Arc from West-North-West around North to East-North-East
      const angle = -Math.PI * 0.92 + t * Math.PI * 0.84;
      const dist = 205 + rand() * 52;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist - 14;

      // Taller hero clusters on the NW and NE flanks, framing the center bay vista
      const centerDip = 1.0 - 0.32 * Math.exp(-Math.pow((t - 0.5) * 4.5, 2));
      const width = 9 + rand() * 11;
      const depth = 9 + rand() * 11;
      const height = (24 + rand() * 58) * centerDip;

      const tower = new THREE.Mesh(unitBox, this.skylineWindowMat);
      tower.position.set(tx, height * 0.5 - 1.3, tz);
      tower.scale.set(width, height, depth);
      tower.rotation.y = (rand() - 0.5) * 0.4;
      skylineGroup.add(tower);

      // Stepped Art-Deco penthouse crown on taller towers
      if (height > 44) {
        const pentH = 5 + rand() * 9;
        const pent = new THREE.Mesh(unitBox, this.skylineWindowMat);
        pent.position.set(tx, height + pentH * 0.5 - 1.3, tz);
        pent.scale.set(width * 0.64, pentH, depth * 0.64);
        pent.rotation.y = tower.rotation.y;
        skylineGroup.add(pent);

        // Glowing neon rooftop trim ring
        const crownMat = crownMats[i % crownMats.length];
        const trim = new THREE.Mesh(unitBox, crownMat);
        trim.position.set(tx, height + pentH - 1.15, tz);
        trim.scale.set(width * 0.68, 0.75, depth * 0.68);
        trim.rotation.y = tower.rotation.y;
        skylineGroup.add(trim);

        // Spire + blinking red aviation beacon
        if (rand() > 0.42) {
          const spireH = 8 + rand() * 11;
          const spire = new THREE.Mesh(spireGeo, spireMat);
          spire.position.set(tx, height + pentH + spireH * 0.5 - 1.2, tz);
          spire.scale.set(1, spireH, 1);
          skylineGroup.add(spire);

          const beaconMat = new THREE.MeshStandardMaterial({
            color: '#ff4252',
            emissive: new THREE.Color('#ff1f3a'),
            emissiveIntensity: 2.0,
          });
          this.skylineBeaconMats.push(beaconMat);
          this.disposables.push(beaconMat);

          const beacon = new THREE.Mesh(beaconGeo, beaconMat);
          beacon.position.set(tx, height + pentH + spireH - 1.0, tz);
          skylineGroup.add(beacon);
        }
      }
    }

    this.rootGroup.add(skylineGroup);
  }

  private createParticleSpriteTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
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
    const count = 240;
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
    const pixelRatio = this.renderer.getPixelRatio();
    const initSamples = this.isSoftwareRenderer ? 0 : this.quality === 'ultra' ? 4 : 2;
    this.renderTarget = this.createComposerTarget(initSamples);

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.viewportWidth, this.viewportHeight),
      PRESETS.golden.bloomStrength,
      0.45,
      PRESETS.golden.bloomThreshold
    );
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
  }

  public getTimeOfDay(): TimeOfDay {
    return this.currentTimeOfDay;
  }

  public getNightFactor(): number {
    return this.nightFactor;
  }

  public setQuality(q: GraphicsQuality): void {
    if (this.quality === q) return;
    this.quality = q;

    const maxDpr = this.isSoftwareRenderer ? 1 : q === 'ultra' ? 2 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(dpr);

    const shadowRes = this.isSoftwareRenderer
      ? q === 'ultra'
        ? 1024
        : 512
      : q === 'ultra'
        ? 2048
        : 1024;
    if (this.sunLight.shadow.mapSize.x !== shadowRes) {
      this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.needsUpdate = true;
    }

    // Recreate composer targets cleanly with updated MSAA sample count
    const oldTarget1 = this.composer.renderTarget1;
    const oldTarget2 = this.composer.renderTarget2;
    const msaaSamples = this.isSoftwareRenderer ? 0 : q === 'ultra' ? 4 : 2;
    this.renderTarget = this.createComposerTarget(msaaSamples);
    this.composer.reset(this.renderTarget);
    oldTarget1.dispose();
    oldTarget2.dispose();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);
    this.bloomPass.resolution.set(this.viewportWidth, this.viewportHeight);
  }

  public resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);

    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(this.viewportWidth, this.viewportHeight);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);
    this.bloomPass.resolution.set(this.viewportWidth, this.viewportHeight);
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.1);
    const lerpAlpha = 1 - Math.exp(-safeDt * 3.0);
    const target = PRESETS[this.currentTimeOfDay];

    // Smoothly transition sky, lighting, fog, clouds, ocean & bloom
    this.nightFactor = THREE.MathUtils.lerp(this.nightFactor, target.nightFactor, lerpAlpha);
    this.currentExposure = THREE.MathUtils.lerp(this.currentExposure, target.exposure, lerpAlpha);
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

    // Bloom pass tuning (slightly gentler in 'high' quality mode)
    const qualityBloomScale = this.quality === 'ultra' ? 1.0 : 0.85;
    this.bloomPass.strength = this.currentBloomStrength * qualityBloomScale;
    this.bloomPass.threshold = this.currentBloomThreshold;

    // Clouds drift & tint
    this.cloudMaterial.color.lerp(target.cloudColor, lerpAlpha);
    this.cloudMaterial.emissive.lerp(target.cloudEmissive, lerpAlpha);
    this.cloudMaterial.emissiveIntensity = THREE.MathUtils.lerp(
      0.16,
      0.34,
      1 - Math.abs(this.nightFactor - 0.38) * 1.5
    );
    for (const cloud of this.cloudClusters) {
      cloud.group.position.x += cloud.speed * safeDt;
      cloud.group.position.y = cloud.baseY + Math.sin(elapsed * 0.25 + cloud.phase) * 0.9;
      if (cloud.group.position.x > 310) {
        cloud.group.position.x = -310;
      }
    }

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

    // Dynamic skyline windows, aviation beacons, perimeter lanterns & grand arch marquee
    this.skylineWindowMat.emissiveIntensity = 0.12 + this.nightFactor * 1.55;

    for (let i = 0; i < this.skylineBeaconMats.length; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6 + i * 1.3);
      this.skylineBeaconMats[i].emissiveIntensity = (0.3 + pulse * 2.4) * (0.35 + this.nightFactor * 0.9);
    }

    const lanternGlow = 0.25 + this.nightFactor * 1.65;
    for (const mat of this.lanternMats) {
      mat.emissiveIntensity = lanternGlow;
    }

    const neonGlow = 0.55 + this.nightFactor * 1.6;
    for (const mat of this.archNeonMats) {
      mat.emissiveIntensity = neonGlow;
    }
    this.archSignMat.emissiveIntensity = 0.52 + this.nightFactor * 0.82;

    // Chasing warm marquee bulbs on the grand entrance archway
    for (let i = 0; i < this.archBulbMats.length; i++) {
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.2 - i * 0.55);
      this.archBulbMats[i].emissiveIntensity = (0.45 + wave * 1.35) * (0.55 + this.nightFactor * 0.95);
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
    if (this.isSoftwareRenderer) {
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
