import { PlantStalk, SeaAnemone, FoliageType, WakeEmitter } from '../entities/Plant.ts';
import { Vector2D } from '../physics/Vector2D.ts';
import { AquascapeStyle, TankThemeConfig } from '../types.ts';

interface RockDef {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
  seed: number;
  isBack: boolean;
}

export interface GroundObstacle {
  x: number;
  y: number;
  baseY: number;
  topY: number;
  rx: number;
  ry: number;
  isBack: boolean;
}

export interface RockSprite extends GroundObstacle {
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
}

/**
 * Offscreen-cached realistic aquascape & substrate renderer.
 * Draws sloping multi-layered grained sand, sculpted asymmetric river stones / reef rocks
 * (cached per-rock for true painter-sorted depth occlusion), organic branching mangrove
 * driftwood with velvety moss, ceramic airstones, and layered flora.
 */
export class DecorRenderer {
  public backgroundPlants: PlantStalk[] = [];
  public foregroundPlants: PlantStalk[] = [];
  public anemones: SeaAnemone[] = [];
  public airstoneXRatios: number[] = [0.21, 0.78];
  public backRocks: RockSprite[] = [];
  public frontRocks: RockSprite[] = [];

  private substrateCanvas: HTMLCanvasElement;
  private backSandCanvas: HTMLCanvasElement;
  private backgroundRockCanvas: HTMLCanvasElement;
  private midRidgeCanvas: HTMLCanvasElement;
  private foregroundFrameCanvas: HTMLCanvasElement;
  private cachedKey = '';
  private width = 0;
  private height = 0;
  private sandSlope = 14;
  private sandValleyAmp = 18;
  private sandPhase1 = 0.5;
  private sandPhase2 = 0.0;

  // Deterministic pseudo-random helper for consistent natural layouts
  private makeRand(seed: number): () => number {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  constructor() {
    this.substrateCanvas = document.createElement('canvas');
    this.backSandCanvas = document.createElement('canvas');
    this.backgroundRockCanvas = document.createElement('canvas');
    this.midRidgeCanvas = document.createElement('canvas');
    this.foregroundFrameCanvas = document.createElement('canvas');
  }

  /**
   * Computes exact foreground sand height at any x so crabs, shrimp, airstones & shadows sit naturally on dunes.
   */
  public getSandY(x: number, height: number = this.height, width: number = this.width): number {
    if (width <= 0) return height - 150;
    const t = Math.max(0, Math.min(1, x / width));
    // Generous deep-substrate bed height so bottom dwellers roam across 2D lanes well above the dock
    const baseDepth = Math.max(148, Math.min(204, height * 0.22));
    const sandBase = height - baseDepth;
    // Gentle asymmetric slope curving slightly higher at the sides, staying clear of the dock in the middle
    const valley = Math.sin(t * Math.PI) * (this.sandValleyAmp * 0.45) - 6;
    const dune =
      Math.sin(t * Math.PI * 3.1 + this.sandPhase1) * 5.5 +
      Math.cos(t * Math.PI * 6.2 + this.sandPhase2) * 2.0;
    return sandBase - (1 - t) * (this.sandSlope * 0.7) + valley + dune;
  }

  /**
   * Computes recessed background sand ridge height for convincing 3D perspective depth.
   */
  private getBackSandY(x: number, height: number = this.height, width: number = this.width): number {
    const t = Math.max(0, Math.min(1, x / Math.max(1, width)));
    const front = this.getSandY(x, height, width);
    return front - 42 - Math.sin(t * Math.PI * 2.4 + 1.1 + this.sandPhase2) * 10;
  }

  /**
   * Intermediate sand terrace between back shelf and front glass edge.
   */
  private getMidSandY(x: number, height: number = this.height, width: number = this.width): number {
    const t = Math.max(0, Math.min(1, x / Math.max(1, width)));
    const front = this.getSandY(x, height, width);
    return front - 21 - Math.cos(t * Math.PI * 2.8 + this.sandPhase1) * 5;
  }

  public getSurfaceY(height: number): number {
    return Math.max(22, Math.min(34, height * 0.04));
  }

  public configure(
    width: number,
    height: number,
    theme: TankThemeConfig,
    style: AquascapeStyle,
    plantDensity: number = 1.0,
    layoutSeed: number = 42
  ): void {
    const roundedDensity = Math.round(plantDensity * 10) / 10;
    const key = `${width}x${height}_${theme.id}_${style}_${roundedDensity}_${layoutSeed}`;
    if (key === this.cachedKey) return;
    this.cachedKey = key;
    this.width = width;
    this.height = height;

    const cw = Math.max(1, Math.floor(width));
    const ch = Math.max(1, Math.floor(height));
    this.substrateCanvas.width = cw;
    this.substrateCanvas.height = ch;
    this.backSandCanvas.width = cw;
    this.backSandCanvas.height = ch;
    this.backgroundRockCanvas.width = cw;
    this.backgroundRockCanvas.height = ch;
    this.midRidgeCanvas.width = cw;
    this.midRidgeCanvas.height = ch;
    this.foregroundFrameCanvas.width = cw;
    this.foregroundFrameCanvas.height = ch;

    const rand = this.makeRand(layoutSeed);
    this.sandSlope = (rand() - 0.5) * 32;
    this.sandValleyAmp = 10 + rand() * 18;
    this.sandPhase1 = rand() * Math.PI * 2;
    this.sandPhase2 = rand() * Math.PI * 2;

    this.renderBackSilhouette(theme, style, rand);
    this.renderMidRidge(theme, style, rand);
    this.renderSubstrateAndHardscape(theme, style, rand);
    this.renderForegroundFrame(theme, style, rand);
    this.populateFlora(width, height, style, plantDensity, rand);
  }

  private renderBackSilhouette(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.backgroundRockCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Distant hazy canyon / deep reef horizon silhouette (plane 0 — furthest back!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-24, h);
    const steps = 32;
    const baseY = h * (style === 'zen' ? 0.72 : style === 'reef' ? 0.62 : 0.66);
    const m1 = 0.12 + rand() * 0.18;
    const m2 = 0.70 + rand() * 0.20;
    const m3 = 0.40 + rand() * 0.20;
    const h1 = (style === 'zen' ? 95 : style === 'reef' ? 148 : 124) + rand() * 75;
    const h2 = (style === 'zen' ? 70 : style === 'reef' ? 128 : 98) + rand() * 68;
    const h3 = (style === 'reef' ? 52 : 34) + rand() * 44;
    const ridgePhase = rand() * Math.PI * 2;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = -24 + t * (w + 48);
      const mound =
        Math.exp(-Math.pow((t - m1) / 0.21, 2)) * h1 +
        Math.exp(-Math.pow((t - m2) / 0.20, 2)) * h2 +
        Math.exp(-Math.pow((t - m3) / 0.15, 2)) * h3;
      const jag = Math.sin(i * 1.7 + ridgePhase) * 9 + Math.cos(i * 3.4 - ridgePhase) * 4.5;
      ctx.lineTo(x, baseY - mound + jag);
    }
    ctx.lineTo(w + 24, h);
    ctx.closePath();

    const [hr, hg, hb] = theme.hazeColor;
    const farGrad = ctx.createLinearGradient(0, baseY - 210, 0, h);
    farGrad.addColorStop(0, `rgba(${Math.max(0, hr - 8)}, ${Math.max(0, hg - 10)}, ${Math.max(0, hb - 8)}, 0.24)`);
    farGrad.addColorStop(0.55, `rgba(${Math.max(0, hr - 18)}, ${Math.max(0, hg - 20)}, ${Math.max(0, hb - 16)}, 0.42)`);
    farGrad.addColorStop(1, `rgba(${Math.max(0, hr - 28)}, ${Math.max(0, hg - 30)}, ${Math.max(0, hb - 24)}, 0.62)`);
    ctx.fillStyle = farGrad;
    ctx.fill();

    // Faint distant sunlit crest rim along horizon mountains
    ctx.strokeStyle = `rgba(${Math.min(255, theme.rayColor[0])}, ${Math.min(255, theme.rayColor[1])}, ${Math.min(255, theme.rayColor[2])}, 0.09)`;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Distant hazy kelp / coral pillar silhouettes rising softly out of the mist
    if (style !== 'zen') {
      const pillarCount = style === 'reef' ? 5 : 4;
      for (let i = 0; i < pillarCount; i++) {
        const px = w * (rand() < 0.5 ? 0.05 + rand() * 0.28 : 0.67 + rand() * 0.28);
        const py = baseY + 10 + rand() * 26;
        const ph = 55 + rand() * 88;
        ctx.fillStyle = `rgba(${Math.max(0, hr - 22)}, ${Math.max(0, hg - 24)}, ${Math.max(0, hb - 20)}, 0.22)`;
        ctx.beginPath();
        ctx.moveTo(px - 22, py + 40);
        ctx.quadraticCurveTo(px - 10, py - ph * 0.6, px + (rand() - 0.5) * 14, py - ph);
        ctx.quadraticCurveTo(px + 12, py - ph * 0.55, px + 26, py + 40);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private renderMidRidge(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.midRidgeCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Mid-distant recessed rock ridge & cave valley (plane 1 — sits behind far fish haze!)
    const [hr, hg, hb] = theme.hazeColor;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-18, h);
    const steps = 28;
    const baseY = h * (style === 'zen' ? 0.81 : style === 'reef' ? 0.74 : 0.77);
    const m1 = 0.16 + rand() * 0.16;
    const m2 = 0.68 + rand() * 0.16;
    const h1 = (style === 'zen' ? 58 : style === 'reef' ? 98 : 80) + rand() * 48;
    const h2 = (style === 'zen' ? 42 : style === 'reef' ? 88 : 64) + rand() * 44;
    const phase = rand() * Math.PI * 2;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = -18 + t * (w + 36);
      const mound =
        Math.exp(-Math.pow((t - m1) / 0.16, 2)) * h1 +
        Math.exp(-Math.pow((t - m2) / 0.16, 2)) * h2;
      const jag = Math.sin(i * 2.2 + phase) * 7 + Math.cos(i * 4.1 + phase) * 3.2;
      ctx.lineTo(x, baseY - mound + jag);
    }
    ctx.lineTo(w + 18, h);
    ctx.closePath();

    const midGrad = ctx.createLinearGradient(0, baseY - 135, 0, h);
    midGrad.addColorStop(0, `rgba(${Math.max(0, hr - 16)}, ${Math.max(0, hg - 18)}, ${Math.max(0, hb - 14)}, 0.44)`);
    midGrad.addColorStop(0.65, `rgba(${Math.max(0, hr - 28)}, ${Math.max(0, hg - 30)}, ${Math.max(0, hb - 22)}, 0.68)`);
    midGrad.addColorStop(1, `rgba(${Math.max(0, hr - 34)}, ${Math.max(0, hg - 36)}, ${Math.max(0, hb - 28)}, 0.85)`);
    ctx.fillStyle = midGrad;
    ctx.fill();

    // Subtle sunlit top rim on mid ridge
    ctx.strokeStyle = `rgba(${Math.min(255, theme.causticColor[0])}, ${Math.min(255, theme.causticColor[1])}, ${Math.min(255, theme.causticColor[2])}, 0.10)`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Recessed rocky shelves / distant coral tables for Reef & River depth
    if (style !== 'zen') {
      const shelfCount = style === 'reef' ? 4 : 2;
      for (let i = 0; i < shelfCount; i++) {
        const side = i % 2 === 0 ? 0.08 + rand() * 0.2 : 0.72 + rand() * 0.2;
        const sx = w * side;
        const sy = baseY - (20 + rand() * 54);
        const sw = 44 + rand() * 48;
        ctx.fillStyle = `rgba(${Math.max(0, hr - 20)}, ${Math.max(0, hg - 22)}, ${Math.max(0, hb - 16)}, 0.36)`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, sw, 9 + rand() * 6, (rand() - 0.5) * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${Math.min(255, theme.causticColor[0])}, ${Math.min(255, theme.causticColor[1])}, ${Math.min(255, theme.causticColor[2])}, 0.08)`;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 2.5, sw * 0.82, 4, (rand() - 0.5) * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle recessed bottom ambient cave gloom behind sand ridge
    const gloom = ctx.createLinearGradient(0, h * 0.72, 0, h);
    gloom.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gloom.addColorStop(1, 'rgba(2, 10, 14, 0.30)');
    ctx.fillStyle = gloom;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.restore();
  }

  private renderForegroundFrame(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.foregroundFrameCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    if (style === 'zen') return;

    // Subtle dark soft-focus foreground foliage silhouettes hugging extreme bottom-left & bottom-right glass corners
    ctx.save();
    ctx.fillStyle = 'rgba(4, 14, 18, 0.28)';
    for (const isLeft of [true, false]) {
      const bladeCount = 3 + Math.floor(rand() * 2);
      for (let i = 0; i < bladeCount; i++) {
        const bx = isLeft ? -8 + i * 24 + rand() * 14 : w + 8 - i * 24 - rand() * 14;
        const bh = 85 + rand() * 95;
        const lean = isLeft ? 22 + rand() * 34 : -(22 + rand() * 34);
        const bw = 14 + rand() * 10;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, h + 10);
        ctx.quadraticCurveTo(bx + lean * 0.35 - bw * 0.3, h - bh * 0.55, bx + lean, h - bh);
        ctx.quadraticCurveTo(bx + lean * 0.45 + bw * 0.45, h - bh * 0.5, bx + bw * 0.5, h + 10);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle tinted edge wash matching tank depth
    const [hr, hg, hb] = theme.hazeColor;
    const cornerL = ctx.createRadialGradient(0, h, 8, 0, h, 180);
    cornerL.addColorStop(0, `rgba(${Math.max(0, hr - 24)}, ${Math.max(0, hg - 26)}, ${Math.max(0, hb - 22)}, 0.16)`);
    cornerL.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cornerL;
    ctx.fillRect(0, h - 180, 180, 180);

    const cornerR = ctx.createRadialGradient(w, h, 8, w, h, 180);
    cornerR.addColorStop(0, `rgba(${Math.max(0, hr - 24)}, ${Math.max(0, hg - 26)}, ${Math.max(0, hb - 22)}, 0.16)`);
    cornerR.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cornerR;
    ctx.fillRect(w - 180, h - 180, 180, 180);
    ctx.restore();
  }

  private renderSubstrateAndHardscape(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.substrateCanvas.getContext('2d')!;
    const bctx = this.backSandCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);
    bctx.clearRect(0, 0, w, h);

    // 1. Recessed back sand ridge & mid terrace on backSandCanvas (adds true parallax floor depth!)
    bctx.save();
    bctx.beginPath();
    bctx.moveTo(-20, h);
    for (let x = -20; x <= w + 20; x += 20) {
      bctx.lineTo(x, this.getBackSandY(Math.max(0, Math.min(w, x)), h, w));
    }
    bctx.lineTo(w + 20, h);
    bctx.closePath();
    const backGrad = bctx.createLinearGradient(0, h - Math.max(240, h * 0.3), 0, h);
    backGrad.addColorStop(0, theme.sandBackColor);
    backGrad.addColorStop(1, theme.sandDarkColor);
    bctx.fillStyle = backGrad;
    bctx.fill();
    bctx.restore();

    // 1b. Intermediate sand terrace (creates unmistakable 3-step receding floor depth!)
    bctx.save();
    bctx.beginPath();
    bctx.moveTo(-20, h);
    for (let x = -20; x <= w + 20; x += 20) {
      bctx.lineTo(x, this.getMidSandY(Math.max(0, Math.min(w, x)), h, w));
    }
    bctx.lineTo(w + 20, h);
    bctx.closePath();
    const midSandGrad = bctx.createLinearGradient(0, h - Math.max(220, h * 0.275), 0, h);
    midSandGrad.addColorStop(0, theme.sandMidColor);
    midSandGrad.addColorStop(1, theme.sandDarkColor);
    bctx.fillStyle = midSandGrad;
    bctx.globalAlpha = 0.78;
    bctx.fill();
    bctx.globalAlpha = 1;
    // Soft rim highlight catching overhead light on mid terrace edge
    bctx.strokeStyle = 'rgba(255, 250, 238, 0.16)';
    bctx.lineWidth = 1.4;
    bctx.beginPath();
    for (let x = -20; x <= w + 20; x += 20) {
      const y = this.getMidSandY(Math.max(0, Math.min(w, x)), h, w) + 0.5;
      if (x === -20) bctx.moveTo(x, y);
      else bctx.lineTo(x, y);
    }
    bctx.stroke();

    // Subtle aerial perspective haze across the receding sand shelf
    const [hr, hg, hb] = theme.hazeColor;
    bctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, 0.14)`;
    bctx.fillRect(0, Math.max(0, h - 290), w, 290);
    bctx.restore();

    // 2. Hardscape formations (sculpted asymmetrically & randomized per tank init)
    const rocks: RockDef[] = [];
    const jitter = (base: number, amt: number) => base + (rand() - 0.5) * amt;
    const rSeed = () => Math.floor(rand() * 9999) + 1;
    const leftAnchor = 0.12 + rand() * 0.14;
    const rightAnchor = 0.72 + rand() * 0.16;

    if (style === 'river') {
      this.airstoneXRatios = rand() < 0.35
        ? [jitter(leftAnchor + 0.04, 0.06)]
        : [jitter(leftAnchor + 0.03, 0.06), jitter(rightAnchor - 0.02, 0.06)];
      rocks.push(
        { x: w * leftAnchor, y: this.getBackSandY(w * leftAnchor, h, w) + 22, w: 100 + rand() * 44, h: 74 + rand() * 34, tilt: jitter(0, 0.36), seed: rSeed(), isBack: true },
        { x: w * (leftAnchor + 0.09), y: this.getSandY(w * (leftAnchor + 0.09), h, w) + 12, w: 72 + rand() * 34, h: 52 + rand() * 24, tilt: jitter(0, 0.42), seed: rSeed(), isBack: false },
        { x: w * Math.max(0.05, leftAnchor - 0.08), y: this.getSandY(w * Math.max(0.05, leftAnchor - 0.08), h, w) + 18, w: 58 + rand() * 30, h: 40 + rand() * 20, tilt: jitter(0, 0.32), seed: rSeed(), isBack: false },
        { x: w * rightAnchor, y: this.getBackSandY(w * rightAnchor, h, w) + 24, w: 92 + rand() * 44, h: 66 + rand() * 32, tilt: jitter(0, 0.36), seed: rSeed(), isBack: true },
        { x: w * (rightAnchor - 0.08), y: this.getSandY(w * (rightAnchor - 0.08), h, w) + 14, w: 58 + rand() * 28, h: 40 + rand() * 20, tilt: jitter(0, 0.42), seed: rSeed(), isBack: false },
        { x: w * Math.min(0.95, rightAnchor + 0.09), y: this.getSandY(w * Math.min(0.95, rightAnchor + 0.09), h, w) + 18, w: 68 + rand() * 32, h: 44 + rand() * 20, tilt: jitter(0, 0.32), seed: rSeed(), isBack: false }
      );
    } else if (style === 'reef') {
      this.airstoneXRatios = [jitter(leftAnchor + 0.04, 0.06), jitter(rightAnchor - 0.03, 0.06)];
      rocks.push(
        { x: w * leftAnchor, y: this.getBackSandY(w * leftAnchor, h, w) + 18, w: 132 + rand() * 48, h: 100 + rand() * 42, tilt: jitter(0, 0.3), seed: rSeed(), isBack: true },
        { x: w * (leftAnchor + 0.11), y: this.getSandY(w * (leftAnchor + 0.11), h, w) + 10, w: 88 + rand() * 36, h: 62 + rand() * 28, tilt: jitter(0, 0.34), seed: rSeed(), isBack: false },
        { x: w * Math.max(0.05, leftAnchor - 0.09), y: this.getSandY(w * Math.max(0.05, leftAnchor - 0.09), h, w) + 14, w: 78 + rand() * 34, h: 56 + rand() * 26, tilt: jitter(0, 0.36), seed: rSeed(), isBack: false },
        { x: w * rightAnchor, y: this.getBackSandY(w * rightAnchor, h, w) + 16, w: 124 + rand() * 48, h: 94 + rand() * 42, tilt: jitter(0, 0.3), seed: rSeed(), isBack: true },
        { x: w * (rightAnchor - 0.10), y: this.getSandY(w * (rightAnchor - 0.10), h, w) + 14, w: 78 + rand() * 30, h: 52 + rand() * 24, tilt: jitter(0, 0.38), seed: rSeed(), isBack: false },
        { x: w * Math.min(0.95, rightAnchor + 0.11), y: this.getSandY(w * Math.min(0.95, rightAnchor + 0.11), h, w) + 16, w: 84 + rand() * 32, h: 54 + rand() * 24, tilt: jitter(0, 0.32), seed: rSeed(), isBack: false }
      );
    } else {
      // Minimal Zen Iwagumi stone triad with randomized dominant side
      const flip = rand() < 0.5;
      const mainX = flip ? 0.64 + rand() * 0.14 : 0.22 + rand() * 0.14;
      const sideX = flip ? mainX - 0.10 : mainX + 0.10;
      const accentX = flip ? 0.18 + rand() * 0.14 : 0.68 + rand() * 0.14;
      this.airstoneXRatios = [mainX];
      rocks.push(
        { x: w * mainX, y: this.getBackSandY(w * mainX, h, w) + 28, w: 112 + rand() * 38, h: 108 + rand() * 38, tilt: (flip ? 1 : -1) * (0.14 + rand() * 0.18), seed: rSeed(), isBack: true },
        { x: w * sideX, y: this.getSandY(w * sideX, h, w) + 12, w: 56 + rand() * 26, h: 42 + rand() * 20, tilt: jitter(0, 0.42), seed: rSeed(), isBack: false },
        { x: w * accentX, y: this.getSandY(w * accentX, h, w) + 16, w: 78 + rand() * 30, h: 50 + rand() * 22, tilt: jitter(0, 0.34), seed: rSeed(), isBack: false }
      );
    }

    // Cache rocks as individual offscreen sprites so creatures can be painter-sorted behind & in front!
    this.backRocks = [];
    this.frontRocks = [];
    for (const r of rocks) {
      const sprite = this.createRockSprite(r, theme, style);
      if (r.isBack) this.backRocks.push(sprite);
      else this.frontRocks.push(sprite);
    }
    this.backRocks.sort((a, b) => a.baseY - b.baseY);
    this.frontRocks.sort((a, b) => a.baseY - b.baseY);

    // Branching mangrove driftwood in River style (randomized positions & scales)
    if (style === 'river') {
      const lx = w * (leftAnchor + 0.04);
      const rx = w * (rightAnchor - 0.02);
      this.drawMangroveDriftwood(bctx, lx, this.getSandY(lx, h, w) + 4, 0.78 + rand() * 0.36, theme);
      if (rand() > 0.22) {
        this.drawMangroveDriftwood(bctx, rx, this.getSandY(rx, h, w) + 6, -(0.6 + rand() * 0.32), theme);
      }
    }

    // Randomized coral plates in Reef style
    if (style === 'reef') {
      const coralPalettes: [string, string][] = [
        ['#9e6b6b', '#cf9c95'],
        ['#7a7554', '#b0a67c'],
        ['#6c7a8a', '#9eb0bf'],
        ['#996a5d', '#cc9988'],
        ['#7c688c', '#b49cc7']
      ];
      const spots = [leftAnchor + 0.02, leftAnchor + 0.10, rightAnchor - 0.02, rightAnchor + 0.07];
      for (const sr of spots) {
        if (rand() < 0.18) continue;
        const pal = coralPalettes[Math.floor(rand() * coralPalettes.length)];
        const px = w * Math.max(0.06, Math.min(0.94, sr + (rand() - 0.5) * 0.05));
        const py = this.getBackSandY(px, h, w) - (14 + rand() * 28);
        this.drawPlateCoral(bctx, px, py, 42 + rand() * 38, pal[0], pal[1]);
      }
    }

    // 3. Foreground Sloping Sand Bed
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) {
      ctx.lineTo(x, this.getSandY(x, h, w));
    }
    ctx.lineTo(w, this.getSandY(w, h, w));
    ctx.lineTo(w, h);
    ctx.closePath();

    const sandTopMin = h - Math.max(220, h * 0.28);
    const sandGrad = ctx.createLinearGradient(0, sandTopMin, 0, h);
    sandGrad.addColorStop(0, theme.sandTopColor);
    sandGrad.addColorStop(0.45, theme.sandMidColor);
    sandGrad.addColorStop(1, theme.sandDarkColor);
    ctx.fillStyle = sandGrad;
    ctx.fill();

    // Clip to sand bed for rich procedural grain, ripples & glass cross-section
    ctx.clip();

    // Perspective-spaced horizontal sand ripple strata (tighter near back ridge, wider toward front glass!)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    for (const offset of [9, 21, 37, 58, 84, 116, 152]) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = this.getSandY(x, h, w) + offset + Math.sin(x * 0.028 + offset * 0.1) * (1.8 + offset * 0.015);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(w, this.getSandY(w, h, w) + offset + Math.sin(w * 0.028 + offset * 0.1) * (1.8 + offset * 0.015));
      ctx.stroke();
    }

    // Procedural fine mineral sand grain speckles (cached once -> 0 runtime cost!)
    const grainCount = Math.min(2600, Math.floor(w * 1.9));
    for (let i = 0; i < grainCount; i++) {
      const gx = rand() * w;
      const topY = this.getSandY(gx, h, w);
      const gy = topY + rand() * (h - topY);
      const r = 0.6 + rand() * 1.3;
      const bright = rand() > 0.48;
      ctx.fillStyle = bright
        ? `rgba(255, 248, 232, ${0.08 + rand() * 0.16})`
        : `rgba(25, 22, 18, ${0.09 + rand() * 0.16})`;
      ctx.fillRect(gx, gy, r, r);
    }

    // Soft bright top bevel along the front glass sand edge
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.28)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const y = this.getSandY(x, h, w) + 0.5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(w, this.getSandY(w, h, w) + 0.5);
    ctx.stroke();

    // Subtle dark soil/aquasoil shadow at the very bottom glass lip
    const lipGrad = ctx.createLinearGradient(0, h - 18, 0, h);
    lipGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    lipGrad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    ctx.fillStyle = lipGrad;
    ctx.fillRect(0, h - 18, w, 18);

    ctx.restore();

    // 4. Foreground rocks nestled slightly INTO the sand bed with ambient occlusion shadows
    for (const r of rocks) {
      if (!r.isBack) this.drawSculptedRock(ctx, r, theme, style);
    }

    // 5. Natural smooth river gravel scattered sparsely near rock bases (NOT uniform across the open sand!)
    const pebbleCount = style === 'zen' ? 14 : 36;
    for (let i = 0; i < pebbleCount; i++) {
      const cluster = rand() < 0.72 ? (rand() < 0.5 ? 0.16 + (rand() - 0.5) * 0.22 : 0.8 + (rand() - 0.5) * 0.22) : rand();
      const px = Math.max(12, Math.min(w - 12, cluster * w));
      const py = this.getSandY(px, h, w) + 3 + rand() * 14;
      const rx = 2.6 + rand() * 6.5;
      const ry = rx * (0.48 + rand() * 0.22);

      // Tiny contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
      ctx.beginPath();
      ctx.ellipse(px + 1, py + ry * 0.55, rx * 1.1, ry * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((rand() - 0.5) * 0.5);
      const tone = rand();
      ctx.fillStyle = tone > 0.66 ? theme.rockLight : tone > 0.33 ? theme.rockMid : theme.rockDark;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.2, -ry * 0.3, rx * 0.45, ry * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Subtle ceramic airstones tucked cleanly behind rock piles
    for (const ratio of this.airstoneXRatios) {
      const ax = w * ratio;
      const ay = this.getSandY(ax, h, w) - 1;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(ax, ay + 3, 15, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.rockMid;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(ax - 13, ay - 5, 26, 9, 4);
      } else {
        ctx.rect(ax - 13, ay - 5, 26, 9);
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(ax - 10, ay - 4, 20, 2);
    }
  }

  private createRockSprite(
    r: RockDef,
    theme: TankThemeConfig,
    style: AquascapeStyle
  ): RockSprite {
    const padX = Math.ceil(Math.hypot(r.w, r.h) * 0.65 + 22);
    const padTop = Math.ceil(Math.hypot(r.w, r.h) * 0.72 + 22);
    const padBot = Math.ceil(Math.hypot(r.w, r.h) * 0.56 + 24);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, padX * 2);
    canvas.height = Math.max(2, padTop + padBot);
    const rctx = canvas.getContext('2d');
    if (rctx) {
      this.drawSculptedRock(rctx, { ...r, x: padX, y: padTop }, theme, style);
    }

    const baseY = r.y + Math.min(20, r.h * 0.24);
    const topY = r.y - r.h * 0.74;
    const rx = r.w * 0.44;
    const ry = Math.max(12, Math.min(20, r.h * 0.22));
    return {
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      baseY,
      topY,
      rx,
      ry,
      isBack: r.isBack,
      canvas,
      drawX: r.x - padX,
      drawY: r.y - padTop,
      drawW: canvas.width,
      drawH: canvas.height
    };
  }

  public getGroundObstacles(): GroundObstacle[] {
    return [...this.backRocks, ...this.frontRocks];
  }

  public getAirstonePositions(): { x: number; y: number; radius: number }[] {
    return this.airstoneXRatios.map((ratio) => {
      const x = this.width * ratio;
      return { x, y: this.getSandY(x, this.height, this.width) - 1, radius: 18 };
    });
  }

  public drawRockSprite(ctx: CanvasRenderingContext2D, rock: RockSprite, offsetX: number = 0): void {
    if (rock.canvas.width > 1 && rock.canvas.height > 1) {
      ctx.drawImage(rock.canvas, rock.drawX + offsetX, rock.drawY, rock.drawW, rock.drawH);
    }
  }

  private drawSculptedRock(
    ctx: CanvasRenderingContext2D,
    r: RockDef,
    theme: TankThemeConfig,
    style: AquascapeStyle
  ): void {
    const rand = this.makeRand(r.seed);
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.tilt);

    // Contact AO shadow nestled on sand
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(4, 14, r.w * 0.56, r.h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Irregular faceted stone silhouette
    const pts: { x: number; y: number }[] = [];
    const verts = 11;
    for (let i = 0; i < verts; i++) {
      const ang = (i / verts) * Math.PI * 2;
      const jitter = 0.8 + rand() * 0.3;
      const px = Math.cos(ang) * r.w * 0.5 * jitter;
      // Flatten base slightly so rock feels heavy and grounded
      const yMul = Math.sin(ang) > 0.25 ? 0.5 : 0.88;
      const py = Math.sin(ang) * r.h * yMul * jitter;
      pts.push({ x: px, y: py });
    }

    const drawPoly = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = (prev.x + curr.x) * 0.5;
        const my = (prev.y + curr.y) * 0.5;
        ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
      }
      ctx.closePath();
    };

    drawPoly();
    const grad = ctx.createLinearGradient(-r.w * 0.2, -r.h * 0.85, r.w * 0.25, r.h * 0.35);
    grad.addColorStop(0, theme.rockLight);
    grad.addColorStop(0.52, theme.rockMid);
    grad.addColorStop(1, theme.rockDark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip to stone to paint realistic crevices, mineral strata, and moss dusting
    ctx.save();
    drawPoly();
    ctx.clip();

    // Diagonal Seiryu-style striations / crevices
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.lineWidth = 1.6;
    for (let c = 0; c < 4; c++) {
      const sx = (rand() - 0.5) * r.w * 0.7;
      const sy = -r.h * 0.8 + rand() * r.h * 0.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.3) * 34, sy + 18 + rand() * 32);
      ctx.stroke();
    }

    // Subtle sunlit top-edge rim
    ctx.strokeStyle = 'rgba(235, 250, 245, 0.22)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, -r.h * 0.1, r.w * 0.42, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Subtle organic moss/algae velvet along top faces (river & zen styles)
    if (style !== 'reef') {
      const patchCount = style === 'river' ? 5 : 2;
      for (let m = 0; m < patchCount; m++) {
        const mx = (rand() - 0.5) * r.w * 0.58;
        const my = -r.h * (0.42 + rand() * 0.28);
        ctx.fillStyle = m % 2 === 0 ? theme.mossDark : theme.mossLight;
        ctx.globalAlpha = 0.62;
        ctx.beginPath();
        ctx.ellipse(mx, my, 12 + rand() * 14, 5 + rand() * 6, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
    ctx.restore();
  }

  private drawMangroveDriftwood(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scaleX: number,
    theme: TankThemeConfig
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, 1);

    const drawBranch = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number) => {
      const steps = 12;
      const left: { x: number; y: number }[] = [];
      const right: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const inv = 1 - t;
        const px = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
        const py = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
        const tx = 2 * inv * (cx - x0) + 2 * t * (x1 - cx);
        const ty = 2 * inv * (cy - y0) + 2 * t * (y1 - cy);
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;
        const hw = (w0 + (w1 - w0) * t) * 0.5;
        left.push({ x: px + nx * hw, y: py + ny * hw });
        right.push({ x: px - nx * hw, y: py - ny * hw });
      }
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();

      const g = ctx.createLinearGradient(x0, y0 - 20, x1, y1 + 10);
      g.addColorStop(0, theme.woodLight);
      g.addColorStop(1, theme.woodDark);
      ctx.fillStyle = g;
      ctx.fill();

      // Subtle bark highlight
      ctx.strokeStyle = 'rgba(255, 232, 205, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
      ctx.stroke();
    };

    // Main sweeping trunk + forked roots curving gracefully into sand
    drawBranch(-55, 16, 15, -72, 165, -148, 30, 5);
    drawBranch(20, -48, 72, -108, 128, -195, 16, 3.5);
    drawBranch(55, -76, 108, -72, 155, -36, 12, 3);
    drawBranch(-30, 14, -8, -14, 38, 18, 18, 5);

    // Velvety Java moss cushions perched in wood forks
    ctx.fillStyle = theme.mossDark;
    ctx.beginPath();
    ctx.ellipse(26, -54, 18, 7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(82, -98, 14, 5, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.mossLight;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(25, -56, 12, 4.5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(80, -100, 9, 3.2, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawPlateCoral(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    darkColor: string,
    lightColor: string
  ): void {
    ctx.save();
    ctx.translate(x, y);

    // Underside shadow anchored onto rock
    ctx.fillStyle = 'rgba(10, 18, 26, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 12, width * 0.42, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower terraced scalloped shelf
    const drawTier = (ty: number, tw: number, th: number, colDark: string, colLight: string) => {
      ctx.fillStyle = colDark;
      ctx.beginPath();
      ctx.moveTo(-tw * 0.5, ty);
      ctx.quadraticCurveTo(-tw * 0.25, ty + th * 1.1, 0, ty + th * 0.85);
      ctx.quadraticCurveTo(tw * 0.25, ty + th * 1.1, tw * 0.5, ty);
      ctx.quadraticCurveTo(0, ty - th * 0.45, -tw * 0.5, ty);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = colLight;
      ctx.beginPath();
      ctx.ellipse(0, ty - 1, tw * 0.47, th * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 248, 236, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, ty - 2, tw * 0.43, th * 0.42, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    };

    drawTier(6, width * 0.96, 10, darkColor, lightColor);
    drawTier(-3, width * 0.66, 8, darkColor, lightColor);

    ctx.restore();
  }

  private populateFlora(
    width: number,
    height: number,
    style: AquascapeStyle,
    plantDensity: number,
    rand: () => number
  ): void {
    this.backgroundPlants = [];
    this.foregroundPlants = [];
    this.anemones = [];

    // Scale vegetation density down on narrow and portrait mobile screens so swimming space stays open
    const widthFactor = Math.max(0.42, Math.min(1.0, width / 1100));
    const aspectFactor = width < height ? 0.78 : 1.0;
    const effectiveDensity = plantDensity * widthFactor * aspectFactor;

    // Randomized flora clusters leaving an open, serene swimming window in the middle
    const baseBg =
      style === 'zen'
        ? [0.06, 0.14, 0.24, 0.78, 0.88]
        : [0.04, 0.09, 0.15, 0.21, 0.27, 0.33, 0.67, 0.73, 0.79, 0.86, 0.92, 0.96];

    const targetBgCount = Math.max(2, Math.round(baseBg.length * effectiveDensity * (0.85 + rand() * 0.3)));

    for (let i = 0; i < targetBgCount; i++) {
      const slot = baseBg[Math.floor(rand() * baseBg.length)];
      const ratio = slot + (rand() - 0.5) * 0.08;
      const x = Math.max(12, Math.min(width - 12, width * ratio));
      const rootY = this.getBackSandY(x, height, width) + 12;

      let variety: FoliageType = 'vallisneria';
      if (style === 'reef') {
        variety = rand() < 0.55 ? 'soft-coral' : 'kelp';
      } else if (style === 'zen') {
        variety = rand() < 0.82 ? 'vallisneria' : 'kelp';
      } else {
        const pick = rand();
        variety = pick < 0.42 ? 'vallisneria' : pick < 0.68 ? 'kelp' : pick < 0.86 ? 'red-rotala' : 'amazon-sword';
      }

      const maxH = height * (style === 'zen' ? 0.32 : width < height ? 0.46 : 0.62);
      const plantH = maxH * (0.38 + rand() * 0.62);
      this.backgroundPlants.push(new PlantStalk(x, rootY, plantH, 'background', variety));
    }

    const nudgeOffRock = (rawX: number, extraPad: number): number => {
      let nx = rawX;
      for (const rock of this.frontRocks) {
        const dx = nx - rock.x;
        const minGap = rock.rx * 0.9 + extraPad;
        if (Math.abs(dx) < minGap) {
          const dir = dx >= 0 ? 1 : -1;
          nx = rock.x + dir * minGap;
        }
      }
      return Math.max(24, Math.min(width - 24, nx));
    };

    // Randomized foreground anchor rosettes nestled beside rocks on sand (never floating across stone faces)
    const fgRatios = style === 'zen' ? [0.18, 0.82] : [0.06, 0.14, 0.28, 0.72, 0.85, 0.93];
    const targetFg = Math.max(1, Math.round(fgRatios.length * Math.min(1.25, effectiveDensity) * (0.8 + rand() * 0.35)));

    for (let i = 0; i < targetFg; i++) {
      const slot = fgRatios[Math.floor(rand() * fgRatios.length)];
      const ratio = slot + (rand() - 0.5) * 0.07;
      const x = nudgeOffRock(Math.max(16, Math.min(width - 16, width * ratio)), 14);
      const rootY = this.getSandY(x, height, width) + 8;
      const variety: FoliageType =
        style === 'reef' ? 'soft-coral' : rand() > 0.32 ? 'amazon-sword' : 'vallisneria';
      const plantH = Math.min(height * (width < height ? 0.26 : 0.36), 95 + rand() * 110);
      this.foregroundPlants.push(new PlantStalk(x, rootY, plantH, 'foreground', variety));
    }

    // Living Sea Anemones (randomized placement & count; nestled beside rocks rather than inside them)
    if (style !== 'zen') {
      const a1x = nudgeOffRock(width * (0.16 + rand() * 0.18), 18);
      const a2x = nudgeOffRock(width * (0.66 + rand() * 0.18), 18);
      this.anemones.push(new SeaAnemone(a1x, this.getSandY(a1x, height, width) + 1, (style === 'reef' ? 0.92 : 0.72) + rand() * 0.26));
      if (width >= 520 && (style === 'reef' || rand() < 0.4)) {
        this.anemones.push(new SeaAnemone(a2x, this.getSandY(a2x, height, width) + 1, 0.78 + rand() * 0.28));
      }
    }
  }

  public drawBackSilhouette(ctx: CanvasRenderingContext2D, offsetX: number = 0): void {
    if (this.backgroundRockCanvas.width > 1 && this.backgroundRockCanvas.height > 1) {
      ctx.drawImage(this.backgroundRockCanvas, offsetX, 0, this.width, this.height);
    }
  }

  public drawMidRidge(ctx: CanvasRenderingContext2D, offsetX: number = 0): void {
    if (this.midRidgeCanvas.width > 1 && this.midRidgeCanvas.height > 1) {
      ctx.drawImage(this.midRidgeCanvas, offsetX, 0, this.width, this.height);
    }
  }

  public drawForegroundFrame(ctx: CanvasRenderingContext2D, offsetX: number = 0): void {
    if (this.foregroundFrameCanvas.width > 1 && this.foregroundFrameCanvas.height > 1) {
      ctx.drawImage(this.foregroundFrameCanvas, offsetX, 0, this.width, this.height);
    }
  }

  public drawBackSandAndRocks(ctx: CanvasRenderingContext2D, offsetX: number = 0): void {
    if (this.backSandCanvas.width > 1 && this.backSandCanvas.height > 1) {
      ctx.drawImage(this.backSandCanvas, offsetX, 0, this.width, this.height);
    }
  }

  public drawSandAndHardscape(ctx: CanvasRenderingContext2D): void {
    if (this.substrateCanvas.width > 1 && this.substrateCanvas.height > 1) {
      ctx.drawImage(this.substrateCanvas, 0, 0, this.width, this.height);
    }
  }

  /**
   * Realistic rippling water surface with Snell's window glow and shimmering bright meniscus line.
   */
  private cachedAirGrad: CanvasGradient | null = null;
  private cachedAirKey = '';
  private waveXs: number[] = [];
  private waveTopYs: number[] = [];

  public drawWaterSurface(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    theme: TankThemeConfig,
    rippleStrength: number = 1.0,
    currentStrength: number = 0.85
  ): void {
    const surfaceY = this.getSurfaceY(height);
    const waveAmp = 2.6 * rippleStrength;
    const t = time * (0.9 + currentStrength * 0.55);
    const step = 18;

    // Precompute waterline wave points once (reused for air clip, Snell's glow, and meniscus)
    let count = 0;
    for (let x = 0; x < width; x += step) {
      this.waveXs[count] = x;
      this.waveTopYs[count] =
        surfaceY +
        Math.sin(t * 1.9 + x * 0.015) * waveAmp +
        Math.cos(t * 1.2 - x * 0.028) * waveAmp * 0.55;
      count++;
    }
    this.waveXs[count] = width;
    this.waveTopYs[count] =
      surfaceY +
      Math.sin(t * 1.9 + width * 0.015) * waveAmp +
      Math.cos(t * 1.2 - width * 0.028) * waveAmp * 0.55;
    count++;

    ctx.save();

    // 1. Air space / tank canopy above the waterline
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    for (let i = count - 1; i >= 0; i--) {
      ctx.lineTo(this.waveXs[i], this.waveTopYs[i]);
    }
    ctx.closePath();

    const airKey = `${surfaceY}_${theme.id}`;
    if (!this.cachedAirGrad || this.cachedAirKey !== airKey) {
      const airGrad = ctx.createLinearGradient(0, 0, 0, surfaceY + 8);
      airGrad.addColorStop(0, theme.surfaceAirTop);
      airGrad.addColorStop(1, theme.surfaceAirBottom);
      this.cachedAirGrad = airGrad;
      this.cachedAirKey = airKey;
    }
    ctx.fillStyle = this.cachedAirGrad;
    ctx.fill();

    // 2. Undersurface bright Snell's window shimmer right beneath the waterline
    ctx.beginPath();
    ctx.moveTo(0, surfaceY + 2);
    for (let i = 0; i < count; i++) {
      ctx.lineTo(this.waveXs[i], this.waveTopYs[i]);
    }
    for (let i = count - 1; i >= 0; i--) {
      const x = this.waveXs[i];
      const wave2 = Math.sin(t * 1.4 + x * 0.022 + 1.2) * (waveAmp * 1.4 + 4);
      ctx.lineTo(x, surfaceY + 12 + wave2);
    }
    ctx.closePath();
    ctx.fillStyle = theme.surfaceGlow;
    ctx.fill();

    // 3. Crisp gleaming waterline meniscus ribbon
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (i === 0) ctx.moveTo(this.waveXs[i], this.waveTopYs[i]);
      else ctx.lineTo(this.waveXs[i], this.waveTopYs[i]);
    }
    ctx.strokeStyle = theme.surfaceLine;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
  }

  public updateFlora(delta: number, wakes: WakeEmitter[]): void {
    for (let i = 0; i < this.backgroundPlants.length; i++) {
      this.backgroundPlants[i].updateWake(delta, wakes);
    }
    for (let i = 0; i < this.foregroundPlants.length; i++) {
      this.foregroundPlants[i].updateWake(delta, wakes);
    }
    for (let i = 0; i < this.anemones.length; i++) {
      this.anemones[i].updateWake(delta, wakes);
    }
  }

  public drawBackgroundPlants(
    ctx: CanvasRenderingContext2D,
    time: number,
    fishPositions: Vector2D[],
    currentStrength: number = 0.85,
    isBio: boolean = false
  ): void {
    for (let i = 0; i < this.backgroundPlants.length; i++) {
      this.backgroundPlants[i].draw(ctx, time, fishPositions, currentStrength, isBio);
    }
  }

  public drawForegroundPlants(
    ctx: CanvasRenderingContext2D,
    time: number,
    fishPositions: Vector2D[],
    currentStrength: number = 0.85,
    isBio: boolean = false,
    includeAnemones: boolean = true
  ): void {
    if (includeAnemones) {
      for (let i = 0; i < this.anemones.length; i++) {
        this.anemones[i].draw(ctx, time, currentStrength, isBio);
      }
    }
    for (let i = 0; i < this.foregroundPlants.length; i++) {
      this.foregroundPlants[i].draw(ctx, time, fishPositions, currentStrength, isBio);
    }
  }
}
