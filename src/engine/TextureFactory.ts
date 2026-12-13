import * as THREE from 'three';

export interface ColorBumpPair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface ColorEmissivePair {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

/** Deterministic PRNG so procedural textures are crisp and reproducible */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural texture');
  }
  return { canvas, ctx };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatWrapping = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatWrapping ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatWrapping ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural PBR Texture Factory generating crisp 512x512 (and high-res signage)
 * cached HTML5 Canvas textures for the ThemePark World engine.
 */
export class TextureFactory {
  private readonly singleCache = new Map<string, THREE.CanvasTexture>();
  private readonly colorBumpCache = new Map<string, ColorBumpPair>();
  private readonly colorEmissiveCache = new Map<string, ColorEmissivePair>();

  /**
   * Lush manicured sunlit theme park grass with subtle blade noise & mower stripes.
   */
  public getGrassTexture(): ColorBumpPair {
    const key = 'grass_512';
    const cached = this.colorBumpCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas: cMap, ctx: m } = createCanvas(size, size);
    const { canvas: cBump, ctx: b } = createCanvas(size, size);
    const rand = mulberry32(10139);

    // Base sunlit turf fill
    m.fillStyle = '#4f8c42';
    m.fillRect(0, 0, size, size);

    b.fillStyle = '#808080';
    b.fillRect(0, 0, size, size);

    // Subtle alternating manicured mower stripes (4 stripes across tile for seamless repeat)
    const stripeCount = 4;
    const stripeWidth = size / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const x = i * stripeWidth;
      const isLight = i % 2 === 0;
      const grad = m.createLinearGradient(x, 0, x + stripeWidth, 0);
      if (isLight) {
        grad.addColorStop(0, 'rgba(136, 198, 92, 0.14)');
        grad.addColorStop(0.5, 'rgba(156, 214, 102, 0.22)');
        grad.addColorStop(1, 'rgba(136, 198, 92, 0.14)');
      } else {
        grad.addColorStop(0, 'rgba(38, 86, 36, 0.12)');
        grad.addColorStop(0.5, 'rgba(32, 78, 34, 0.19)');
        grad.addColorStop(1, 'rgba(38, 86, 36, 0.12)');
      }
      m.fillStyle = grad;
      m.fillRect(x, 0, stripeWidth, size);

      b.fillStyle = isLight ? 'rgba(155, 155, 155, 0.18)' : 'rgba(105, 105, 105, 0.18)';
      b.fillRect(x, 0, stripeWidth, size);
    }

    // Soft organic tonal patches (tiled cleanly with wrap-around)
    for (let i = 0; i < 65; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const r = 18 + rand() * 44;
      const warm = rand() > 0.45;
      const color = warm ? 'rgba(145, 185, 78, 0.08)' : 'rgba(42, 92, 46, 0.09)';
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const cx = px + ox;
          const cy = py + oy;
          if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
          const rg = m.createRadialGradient(cx, cy, 0, cx, cy, r);
          rg.addColorStop(0, color);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = rg;
          m.beginPath();
          m.arc(cx, cy, r, 0, Math.PI * 2);
          m.fill();
        }
      }
    }

    // Fine grass blade micro-strokes (tiled seamlessly across borders)
    const bladeCount = 12000;
    for (let i = 0; i < bladeCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 3 + rand() * 7;
      const angle = (rand() - 0.5) * 0.65 - Math.PI * 0.5;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;

      const tone = rand();
      let strokeColor: string;
      let bumpShade: number;
      if (tone < 0.25) {
        strokeColor = 'rgba(46, 94, 38, 0.42)';
        bumpShade = 92;
      } else if (tone < 0.68) {
        strokeColor = 'rgba(92, 152, 62, 0.42)';
        bumpShade = 138;
      } else if (tone < 0.92) {
        strokeColor = 'rgba(134, 192, 78, 0.40)';
        bumpShade = 175;
      } else {
        // Occasional warm sunlit dry tip
        strokeColor = 'rgba(182, 206, 102, 0.34)';
        bumpShade = 205;
      }

      m.strokeStyle = strokeColor;
      m.lineWidth = 1.1;
      b.strokeStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
      b.lineWidth = 1.0;

      // Draw wrapped if near edge
      const drawStroke = (ox: number, oy: number) => {
        m.beginPath();
        m.moveTo(x + ox, y + oy);
        m.lineTo(x + ox + dx, y + oy + dy);
        m.stroke();

        b.beginPath();
        b.moveTo(x + ox, y + oy);
        b.lineTo(x + ox + dx, y + oy + dy);
        b.stroke();
      };

      drawStroke(0, 0);
      if (x < 10) drawStroke(size, 0);
      if (x > size - 10) drawStroke(-size, 0);
      if (y < 10) drawStroke(0, size);
      if (y > size - 10) drawStroke(0, -size);
    }

    const pair: ColorBumpPair = {
      map: configureTexture(cMap, true, true),
      bumpMap: configureTexture(cBump, false, true),
    };
    this.colorBumpCache.set(key, pair);
    return pair;
  }

  /**
   * Warm coastal stone pavers with mortar joints & subtle wear.
   */
  public getCobbleTexture(): ColorBumpPair {
    const key = 'cobble_512';
    const cached = this.colorBumpCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas: cMap, ctx: m } = createCanvas(size, size);
    const { canvas: cBump, ctx: b } = createCanvas(size, size);
    const rand = mulberry32(20417);

    // Mortar base (warm recessed sandy-taupe)
    m.fillStyle = '#8b7f71';
    m.fillRect(0, 0, size, size);

    b.fillStyle = '#282828';
    b.fillRect(0, 0, size, size);

    // Subtle grit in mortar
    for (let i = 0; i < 1800; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const shade = 115 + Math.floor(rand() * 35);
      m.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 18}, 0.45)`;
      m.fillRect(gx, gy, 2, 2);
    }

    // Running-bond warm limestone/sandstone pavers
    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;
    const gap = 5;

    const stonePalette = [
      [212, 194, 168],
      [204, 184, 156],
      [221, 205, 181],
      [195, 174, 148],
      [216, 190, 164],
      [189, 176, 161],
    ];

    const drawRoundedStone = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 1 ? colW * 0.5 : 0;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + offset + gap * 0.5;
        const y = row * rowH + gap * 0.5;
        const w = colW - gap;
        const h = rowH - gap;

        // Deterministic color index wrapped cleanly across tile seam
        const wrappedCol = ((col % cols) + cols) % cols;
        const seedIdx = (row * 13 + wrappedCol * 7) % stonePalette.length;
        const base = stonePalette[seedIdx];
        const jitter = Math.floor(((row * 31 + wrappedCol * 17) % 15) - 7);
        const r = Math.min(240, Math.max(120, base[0] + jitter));
        const g = Math.min(230, Math.max(110, base[1] + jitter));
        const bl = Math.min(215, Math.max(100, base[2] + jitter));

        // Stone fill with gentle sunlit gradient
        drawRoundedStone(m, x, y, w, h, 6);
        const sg = m.createLinearGradient(x, y, x, y + h);
        sg.addColorStop(0, `rgb(${Math.min(255, r + 14)}, ${Math.min(255, g + 12)}, ${Math.min(255, bl + 10)})`);
        sg.addColorStop(0.55, `rgb(${r}, ${g}, ${bl})`);
        sg.addColorStop(1, `rgb(${Math.max(0, r - 18)}, ${Math.max(0, g - 16)}, ${Math.max(0, bl - 14)})`);
        m.fillStyle = sg;
        m.fill();

        // Crisp bevel highlight & shadow rim
        m.strokeStyle = 'rgba(255, 248, 235, 0.28)';
        m.lineWidth = 1.5;
        m.stroke();

        // Bump map raised stone with soft beveled edge
        drawRoundedStone(b, x, y, w, h, 6);
        b.fillStyle = '#c8c8c8';
        b.fill();
        drawRoundedStone(b, x + 3, y + 3, w - 6, h - 6, 4);
        const bumpVal = 195 + ((row * 19 + wrappedCol * 11) % 30);
        b.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
        b.fill();
      }
    }

    // Subtle limestone speckles & wear marks
    for (let i = 0; i < 4200; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const rad = 0.8 + rand() * 1.8;
      const dark = rand() > 0.45;
      m.fillStyle = dark ? 'rgba(95, 82, 68, 0.14)' : 'rgba(255, 248, 232, 0.18)';
      m.fillRect(sx, sy, rad, rad);

      b.fillStyle = dark ? 'rgba(90, 90, 90, 0.16)' : 'rgba(235, 235, 235, 0.14)';
      b.fillRect(sx, sy, rad, rad);
    }

    const pair: ColorBumpPair = {
      map: configureTexture(cMap, true, true),
      bumpMap: configureTexture(cBump, false, true),
    };
    this.colorBumpCache.set(key, pair);
    return pair;
  }

  /**
   * Warm weathered coastal timber planks with wood grain & nail seams.
   */
  public getBoardwalkTexture(): ColorBumpPair {
    const key = 'boardwalk_512';
    const cached = this.colorBumpCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas: cMap, ctx: m } = createCanvas(size, size);
    const { canvas: cBump, ctx: b } = createCanvas(size, size);
    const rand = mulberry32(33921);

    // Dark recessed gap between timber planks
    m.fillStyle = '#3c291b';
    m.fillRect(0, 0, size, size);
    b.fillStyle = '#181818';
    b.fillRect(0, 0, size, size);

    const plankCount = 8;
    const plankH = size / plankCount;
    const gap = 4;

    const woodTones = [
      [182, 134, 88],
      [168, 122, 80],
      [191, 144, 98],
      [158, 116, 78],
      [176, 132, 92],
      [164, 126, 90],
    ];

    for (let i = 0; i < plankCount; i++) {
      const y = i * plankH + gap * 0.5;
      const h = plankH - gap;
      const tone = woodTones[i % woodTones.length];
      const vShift = Math.floor((rand() - 0.5) * 14);
      const r = tone[0] + vShift;
      const g = tone[1] + vShift;
      const bl = tone[2] + vShift;

      // Plank gradient (sun-bleached center, slightly richer edges)
      const pg = m.createLinearGradient(0, y, 0, y + h);
      pg.addColorStop(0, `rgb(${r - 12}, ${g - 10}, ${bl - 8})`);
      pg.addColorStop(0.2, `rgb(${r + 8}, ${g + 7}, ${bl + 6})`);
      pg.addColorStop(0.8, `rgb(${r}, ${g}, ${bl})`);
      pg.addColorStop(1, `rgb(${r - 18}, ${g - 15}, ${bl - 12})`);
      m.fillStyle = pg;
      m.fillRect(0, y, size, h);

      // Raised plank bump base
      const bVal = 175 + Math.floor(rand() * 24);
      b.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      b.fillRect(0, y + 1, size, h - 2);

      // Horizontal wood grain fibers
      const grainLines = 28;
      for (let gIdx = 0; gIdx < grainLines; gIdx++) {
        const gy = y + 2 + rand() * (h - 4);
        const dark = rand() > 0.38;
        m.strokeStyle = dark
          ? `rgba(82, 52, 28, ${0.12 + rand() * 0.16})`
          : `rgba(228, 195, 152, ${0.1 + rand() * 0.12})`;
        m.lineWidth = 0.8 + rand() * 1.4;
        m.beginPath();
        m.moveTo(0, gy);
        const amp = 0.6 + rand() * 1.8;
        const freq = (1 + Math.floor(rand() * 3)) * ((Math.PI * 2) / size);
        const phase = rand() * Math.PI * 2;
        for (let x = 0; x <= size; x += 32) {
          m.lineTo(x, gy + Math.sin(x * freq + phase) * amp);
        }
        m.stroke();

        b.strokeStyle = dark ? 'rgba(110,110,110,0.32)' : 'rgba(220,220,220,0.22)';
        b.lineWidth = 1;
        b.beginPath();
        b.moveTo(0, gy);
        for (let x = 0; x <= size; x += 32) {
          b.lineTo(x, gy + Math.sin(x * freq + phase) * amp);
        }
        b.stroke();
      }

      // Occasional subtle wood knot
      if (rand() > 0.45) {
        const kx = 48 + rand() * (size - 96);
        const ky = y + h * (0.3 + rand() * 0.4);
        m.save();
        m.translate(kx, ky);
        m.scale(2.2, 0.75);
        const kg = m.createRadialGradient(0, 0, 1, 0, 0, 10);
        kg.addColorStop(0, 'rgba(72, 44, 22, 0.55)');
        kg.addColorStop(0.6, 'rgba(105, 68, 38, 0.25)');
        kg.addColorStop(1, 'rgba(105, 68, 38, 0)');
        m.fillStyle = kg;
        m.beginPath();
        m.arc(0, 0, 10, 0, Math.PI * 2);
        m.fill();
        m.restore();
      }

      // Cross-plank butt joint + pairs of weathered galvanized nail heads
      const jointX = ((i * 173 + 96) % (size - 64)) + 32;
      m.fillStyle = 'rgba(42, 26, 16, 0.8)';
      m.fillRect(jointX, y, 2.5, h);
      b.fillStyle = '#252525';
      b.fillRect(jointX, y, 3, h);

      const nailXs = [jointX - 10, jointX + 12, (jointX + 256) % size];
      for (const nx of nailXs) {
        for (const ny of [y + h * 0.26, y + h * 0.74]) {
          // Subtle stain halo around nail
          m.fillStyle = 'rgba(48, 34, 24, 0.45)';
          m.beginPath();
          m.arc(nx, ny, 4.2, 0, Math.PI * 2);
          m.fill();

          m.fillStyle = '#7c7672';
          m.beginPath();
          m.arc(nx, ny, 2.4, 0, Math.PI * 2);
          m.fill();

          b.fillStyle = '#505050';
          b.beginPath();
          b.arc(nx, ny, 3.0, 0, Math.PI * 2);
          b.fill();
        }
      }
    }

    const pair: ColorBumpPair = {
      map: configureTexture(cMap, true, true),
      bumpMap: configureTexture(cBump, false, true),
    };
    this.colorBumpCache.set(key, pair);
    return pair;
  }

  /**
   * Polished coastal terrazzo stone tiles with glowing teal/amber recessed border LEDs.
   */
  public getNeonPlazaTexture(): ColorEmissivePair {
    const key = 'neon_plaza_512';
    const cached = this.colorEmissiveCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas: cMap, ctx: m } = createCanvas(size, size);
    const { canvas: cEmis, ctx: e } = createCanvas(size, size);
    const rand = mulberry32(55109);

    // Polished cool-pearl / coastal slate terrazzo base
    const baseGrad = m.createLinearGradient(0, 0, size, size);
    baseGrad.addColorStop(0, '#2a3347');
    baseGrad.addColorStop(0.5, '#333e54');
    baseGrad.addColorStop(1, '#262f42');
    m.fillStyle = baseGrad;
    m.fillRect(0, 0, size, size);

    // Emissive map starts completely dark
    e.fillStyle = '#000000';
    e.fillRect(0, 0, size, size);

    // Sub-tile grid (2x2 large polished terrazzo slabs)
    const half = size / 2;
    m.strokeStyle = 'rgba(16, 22, 34, 0.72)';
    m.lineWidth = 4;
    m.strokeRect(2, 2, size - 4, size - 4);
    m.beginPath();
    m.moveTo(half, 0);
    m.lineTo(half, size);
    m.moveTo(0, half);
    m.lineTo(size, half);
    m.stroke();

    // Terrazzo mineral aggregate chips (pearl, coral, aqua, gold flecks)
    const chipColors = [
      'rgba(220, 232, 245, 0.32)',
      'rgba(145, 175, 204, 0.28)',
      'rgba(94, 214, 210, 0.22)',
      'rgba(244, 174, 128, 0.20)',
      'rgba(24, 30, 44, 0.45)',
    ];
    for (let i = 0; i < 1600; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const w = 2 + rand() * 5.5;
      const h = 1.5 + rand() * 4.5;
      m.save();
      m.translate(cx, cy);
      m.rotate(rand() * Math.PI);
      m.fillStyle = chipColors[Math.floor(rand() * chipColors.length)];
      m.fillRect(-w * 0.5, -h * 0.5, w, h);
      m.restore();
    }

    // Subtle geometric Art-Deco diamond inlay at center
    m.strokeStyle = 'rgba(182, 206, 232, 0.25)';
    m.lineWidth = 2;
    m.beginPath();
    m.moveTo(half, 74);
    m.lineTo(size - 74, half);
    m.lineTo(half, size - 74);
    m.lineTo(74, half);
    m.closePath();
    m.stroke();

    // Recessed glowing outer teal LED border strip
    const pad = 16;
    const drawLedFrame = (
      ctx: CanvasRenderingContext2D,
      inset: number,
      color: string,
      glowColor: string,
      lineW: number,
      blur: number
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = blur;
      ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
      ctx.restore();
    };

    // Dark recessed channel in albedo
    m.strokeStyle = '#101824';
    m.lineWidth = 10;
    m.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

    // Bright cyan/teal LED on albedo + emissive
    drawLedFrame(m, pad, '#62fff4', '#00e5ff', 4.5, 10);
    drawLedFrame(e, pad, '#00f2e6', '#00e5ff', 6.5, 16);
    drawLedFrame(e, pad, '#c8fffc', '#00f5e9', 2.4, 4);

    // Warm amber/coral corner accents & center diamond node
    const cornerOffsets: Array<[number, number]> = [
      [pad, pad],
      [size - pad, pad],
      [size - pad, size - pad],
      [pad, size - pad],
      [half, half],
    ];
    for (const [cx, cy] of cornerOffsets) {
      const r = cx === half ? 12 : 9;
      for (const target of [m, e]) {
        target.save();
        target.fillStyle = '#ffb35c';
        target.shadowColor = '#ff7b38';
        target.shadowBlur = target === e ? 16 : 8;
        target.beginPath();
        target.moveTo(cx, cy - r);
        target.lineTo(cx + r, cy);
        target.lineTo(cx, cy + r);
        target.lineTo(cx - r, cy);
        target.closePath();
        target.fill();
        target.restore();
      }
    }

    // Subtle warm amber mid-edge accent dashes
    const dashLen = 42;
    const midEdgeSegments: Array<[number, number, number, number]> = [
      [half - dashLen, pad, half + dashLen, pad],
      [half - dashLen, size - pad, half + dashLen, size - pad],
      [pad, half - dashLen, pad, half + dashLen],
      [size - pad, half - dashLen, size - pad, half + dashLen],
    ];
    for (const [x1, y1, x2, y2] of midEdgeSegments) {
      for (const target of [m, e]) {
        target.save();
        target.strokeStyle = '#ffaa4c';
        target.lineWidth = target === e ? 5.5 : 4;
        target.shadowColor = '#ff8438';
        target.shadowBlur = target === e ? 14 : 6;
        target.beginPath();
        target.moveTo(x1, y1);
        target.lineTo(x2, y2);
        target.stroke();
        target.restore();
      }
    }

    const pair: ColorEmissivePair = {
      map: configureTexture(cMap, true, true),
      emissiveMap: configureTexture(cEmis, true, true),
    };
    this.colorEmissiveCache.set(key, pair);
    return pair;
  }

  /**
   * Crisp scalloped/striped carnival awning fabric with subtle canvas weave.
   */
  public getCarnivalStripeTexture(colorA: string, colorB: string): THREE.CanvasTexture {
    const key = `carnival_stripe_${colorA}_${colorB}`;
    const cached = this.singleCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas, ctx } = createCanvas(size, size);
    const stripes = 8;
    const stripeW = size / stripes;

    // Alternating bold vertical stripes with soft fabric pleat shading
    for (let i = 0; i < stripes; i++) {
      const x = i * stripeW;
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x, 0, stripeW, size);

      // Gentle 3D fabric fold gradient across each stripe
      const fold = ctx.createLinearGradient(x, 0, x + stripeW, 0);
      fold.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
      fold.addColorStop(0.25, 'rgba(255, 255, 255, 0.08)');
      fold.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
      fold.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, stripeW, size);

      // Crisp stitched seam line
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size);
      ctx.stroke();
    }

    // Subtle woven canvas crosshatch texture
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
    for (let x = 0; x < size; x += 4) {
      ctx.fillRect(x, 0, 1, size);
    }

    // Decorative scalloped gold trim along the lower hem band
    const hemY = size - 44;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(0, hemY - 4, size, 4);
    ctx.strokeStyle = 'rgba(255, 224, 140, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < stripes; i++) {
      const cx = (i + 0.5) * stripeW;
      ctx.arc(cx, hemY, stripeW * 0.5, 0, Math.PI, false);
    }
    ctx.stroke();

    const tex = configureTexture(canvas, true, true);
    this.singleCache.set(key, tex);
    return tex;
  }

  /**
   * Crisp retro coastal diner / carnival checker pattern.
   */
  public getCheckerTexture(colorA: string, colorB: string): THREE.CanvasTexture {
    const key = `checker_${colorA}_${colorB}`;
    const cached = this.singleCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas, ctx } = createCanvas(size, size);
    const cells = 8;
    const cellSize = size / cells;

    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const x = c * cellSize;
        const y = r * cellSize;
        ctx.fillStyle = (r + c) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x, y, cellSize, cellSize);

        // Subtle tile sheen bevel
        const grad = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
        grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.10)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, cellSize, cellSize);

        // Crisp subtle grout seam
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, cellSize - 1.5, cellSize - 1.5);
      }
    }

    const tex = configureTexture(canvas, true, true);
    this.singleCache.set(key, tex);
    return tex;
  }

  /**
   * Anisotropic brushed stainless steel / machined aluminum texture.
   */
  public getBrushedMetalTexture(): THREE.CanvasTexture {
    const key = 'brushed_metal_512';
    const cached = this.singleCache.get(key);
    if (cached) return cached;

    const size = 512;
    const { canvas, ctx } = createCanvas(size, size);
    const rand = mulberry32(88713);

    // Metallic gradient base
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#c6cdd6');
    grad.addColorStop(0.28, '#dce2ea');
    grad.addColorStop(0.52, '#b6bec9');
    grad.addColorStop(0.78, '#d4dbe4');
    grad.addColorStop(1, '#c6cdd6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine horizontal anisotropic brush striations
    for (let i = 0; i < 3600; i++) {
      const y = rand() * size;
      const x = rand() * size;
      const len = 36 + rand() * 190;
      const bright = rand() > 0.48;
      ctx.strokeStyle = bright
        ? `rgba(255, 255, 255, ${0.06 + rand() * 0.12})`
        : `rgba(52, 62, 76, ${0.05 + rand() * 0.11})`;
      ctx.lineWidth = 0.7 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();

      if (x + len > size) {
        ctx.beginPath();
        ctx.moveTo(x - size, y);
        ctx.lineTo(x + len - size, y);
        ctx.stroke();
      }
    }

    // Subtle machined panel seam
    ctx.strokeStyle = 'rgba(42, 48, 58, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();

    const tex = configureTexture(canvas, true, true);
    this.singleCache.set(key, tex);
    return tex;
  }

  /**
   * Sharp neon billboard signage texture for stalls, rides, and entrance archway.
   */
  public getSignTexture(
    title: string,
    subtitle: string,
    bgColor: string,
    glowColor: string
  ): THREE.CanvasTexture {
    const key = `sign_${title}_${subtitle}_${bgColor}_${glowColor}`;
    const cached = this.singleCache.get(key);
    if (cached) return cached;

    const width = 1024;
    const height = 512;
    const { canvas, ctx } = createCanvas(width, height);

    // Rich deep billboard background with radial spotlight sheen
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);

    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      40,
      width * 0.5,
      height * 0.5,
      width * 0.62
    );
    bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    bgGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.08)');
    bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle retro horizontal scanline / ribbed neon-backing texture
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let y = 0; y < height; y += 8) {
      ctx.fillRect(0, y, width, 2);
    }

    // Rounded neon outer & inner Art Deco frame
    const drawFrame = (inset: number, radius: number) => {
      const w = width - inset * 2;
      const h = height - inset * 2;
      ctx.beginPath();
      ctx.moveTo(inset + radius, inset);
      ctx.lineTo(inset + w - radius, inset);
      ctx.quadraticCurveTo(inset + w, inset, inset + w, inset + radius);
      ctx.lineTo(inset + w, inset + h - radius);
      ctx.quadraticCurveTo(inset + w, inset + h, inset + w - radius, inset + h);
      ctx.lineTo(inset + radius, inset + h);
      ctx.quadraticCurveTo(inset, inset + h, inset, inset + h - radius);
      ctx.lineTo(inset, inset + radius);
      ctx.quadraticCurveTo(inset, inset, inset + radius, inset);
      ctx.closePath();
    };

    // Outer neon tube glow
    ctx.save();
    drawFrame(22, 26);
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 10;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 28;
    ctx.stroke();

    // Bright inner neon tube core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();

    // Secondary crisp accent hairline
    ctx.save();
    drawFrame(40, 18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Decorative corner marquee bulbs
    const bulbPositions: Array<[number, number]> = [
      [58, 58],
      [width - 58, 58],
      [58, height - 58],
      [width - 58, height - 58],
    ];
    for (const [bx, by] of bulbPositions) {
      ctx.save();
      ctx.fillStyle = '#fff5d6';
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Auto-fit bold display title typography
    const cleanTitle = title.trim().toUpperCase();
    const cleanSubtitle = subtitle.trim().toUpperCase();
    const hasSubtitle = cleanSubtitle.length > 0;

    let titleFontSize = hasSubtitle ? 118 : 138;
    const maxTextWidth = width - 140;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    while (titleFontSize > 42) {
      ctx.font = `900 ${titleFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      if (ctx.measureText(cleanTitle).width <= maxTextWidth) break;
      titleFontSize -= 4;
    }

    const titleY = hasSubtitle ? height * 0.41 : height * 0.5;

    // Multi-layer neon bloom text pass
    ctx.save();
    ctx.font = `900 ${titleFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 34;
    ctx.lineWidth = 10;
    ctx.strokeStyle = glowColor;
    ctx.strokeText(cleanTitle, width * 0.5, titleY);

    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cleanTitle, width * 0.5, titleY);
    ctx.restore();

    // Decorative horizontal divider & glowing subtitle
    if (hasSubtitle) {
      const dividerY = height * 0.61;
      ctx.save();
      const lineGrad = ctx.createLinearGradient(width * 0.16, dividerY, width * 0.84, dividerY);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.25, glowColor);
      lineGrad.addColorStop(0.5, '#ffffff');
      lineGrad.addColorStop(0.75, glowColor);
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 3;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(width * 0.16, dividerY);
      ctx.lineTo(width * 0.84, dividerY);
      ctx.stroke();
      ctx.restore();

      let subFontSize = 44;
      while (subFontSize > 22) {
        ctx.font = `700 ${subFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
        if (ctx.measureText(cleanSubtitle).width <= maxTextWidth) break;
        subFontSize -= 2;
      }

      ctx.save();
      ctx.font = `700 ${subFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = '#fff3e0';
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 18;
      ctx.fillText(cleanSubtitle, width * 0.5, height * 0.75);
      ctx.restore();
    }

    const tex = configureTexture(canvas, true, false);
    this.singleCache.set(key, tex);
    return tex;
  }

  /** Dispose all cached GPU textures */
  public dispose(): void {
    for (const tex of this.singleCache.values()) {
      tex.dispose();
    }
    this.singleCache.clear();

    for (const pair of this.colorBumpCache.values()) {
      pair.map.dispose();
      pair.bumpMap.dispose();
    }
    this.colorBumpCache.clear();

    for (const pair of this.colorEmissiveCache.values()) {
      pair.map.dispose();
      pair.emissiveMap.dispose();
    }
    this.colorEmissiveCache.clear();
  }
}
