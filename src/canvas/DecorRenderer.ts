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

/**
 * Offscreen-cached realistic aquascape & substrate renderer.
 * Draws sloping multi-layered grained sand, sculpted asymmetric river stones / reef rocks,
 * organic branching mangrove driftwood with velvety moss, ceramic airstones, and layered flora.
 */
export class DecorRenderer {
  public backgroundPlants: PlantStalk[] = [];
  public foregroundPlants: PlantStalk[] = [];
  public anemones: SeaAnemone[] = [];
  public airstoneXRatios: number[] = [0.21, 0.78];

  private substrateCanvas: HTMLCanvasElement;
  private backgroundRockCanvas: HTMLCanvasElement;
  private cachedKey = '';
  private width = 0;
  private height = 0;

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
    this.backgroundRockCanvas = document.createElement('canvas');
  }

  /**
   * Computes exact foreground sand height at any x so crabs, shrimp, airstones & shadows sit naturally on dunes.
   */
  public getSandY(x: number, height: number = this.height, width: number = this.width): number {
    if (width <= 0) return height - 60;
    const t = Math.max(0, Math.min(1, x / width));
    const baseDepth = Math.max(58, Math.min(96, height * 0.105));
    const sandBase = height - baseDepth;
    // Gentle asymmetric Nature-Aquarium slope: slightly higher on sides, serene open valley in center
    const valley = Math.sin(t * Math.PI) * 18;
    const dune = Math.sin(t * Math.PI * 3.1 + 0.5) * 7 + Math.cos(t * Math.PI * 6.2) * 2.5;
    return sandBase - (1 - t) * 14 + valley + dune;
  }

  /**
   * Computes recessed background sand ridge height for convincing 3D perspective depth.
   */
  private getBackSandY(x: number, height: number = this.height, width: number = this.width): number {
    const t = Math.max(0, Math.min(1, x / Math.max(1, width)));
    const front = this.getSandY(x, height, width);
    return front - 26 - Math.sin(t * Math.PI * 2.4 + 1.1) * 10;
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

    this.substrateCanvas.width = Math.max(1, Math.floor(width));
    this.substrateCanvas.height = Math.max(1, Math.floor(height));
    this.backgroundRockCanvas.width = Math.max(1, Math.floor(width));
    this.backgroundRockCanvas.height = Math.max(1, Math.floor(height));

    const rand = this.makeRand(layoutSeed);

    this.renderBackSilhouette(theme, style, rand);
    this.renderSubstrateAndHardscape(theme, style, rand);
    this.populateFlora(width, height, style, plantDensity, rand);
  }

  private renderBackSilhouette(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.backgroundRockCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Distant hazy aquascape ridge / far reef silhouette (creates real tank front-to-back depth!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    const steps = 28;
    const baseY = h * (style === 'zen' ? 0.80 : style === 'reef' ? 0.72 : 0.75);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * w;
      let mound = 0;
      if (style === 'river') {
        mound = Math.exp(-Math.pow((t - 0.18) / 0.19, 2)) * 125 + Math.exp(-Math.pow((t - 0.82) / 0.16, 2)) * 78;
      } else if (style === 'reef') {
        mound =
          Math.exp(-Math.pow((t - 0.22) / 0.22, 2)) * 150 +
          Math.exp(-Math.pow((t - 0.76) / 0.20, 2)) * 135 +
          Math.exp(-Math.pow((t - 0.5) / 0.12, 2)) * 45;
      } else {
        mound = Math.exp(-Math.pow((t - 0.30) / 0.16, 2)) * 88 + Math.exp(-Math.pow((t - 0.72) / 0.14, 2)) * 52;
      }
      const jag = Math.sin(i * 1.9 + rand() * 0.2) * 8 + Math.cos(i * 3.7) * 4;
      ctx.lineTo(x, baseY - mound + jag);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const [hr, hg, hb] = theme.hazeColor;
    const farGrad = ctx.createLinearGradient(0, baseY - 160, 0, h);
    farGrad.addColorStop(0, `rgba(${Math.max(0, hr - 12)}, ${Math.max(0, hg - 14)}, ${Math.max(0, hb - 12)}, 0.42)`);
    farGrad.addColorStop(1, `rgba(${Math.max(0, hr - 24)}, ${Math.max(0, hg - 26)}, ${Math.max(0, hb - 22)}, 0.72)`);
    ctx.fillStyle = farGrad;
    ctx.fill();

    // Very soft far reef / wood shadow layer behind main hardscape
    if (style === 'reef') {
      ctx.fillStyle = `rgba(${Math.max(0, hr - 22)}, ${Math.max(0, hg - 24)}, ${Math.max(0, hb - 18)}, 0.35)`;
      const mounds = [0.16, 0.28, 0.72, 0.85];
      for (const mr of mounds) {
        const mx = w * mr;
        const my = baseY - 25 - rand() * 55;
        ctx.beginPath();
        ctx.ellipse(mx, my, 48 + rand() * 40, 26 + rand() * 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private renderSubstrateAndHardscape(theme: TankThemeConfig, style: AquascapeStyle, rand: () => number): void {
    const ctx = this.substrateCanvas.getContext('2d')!;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Recessed back sand ridge (adds depth slope)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) {
      ctx.lineTo(x, this.getBackSandY(x, h, w));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const backGrad = ctx.createLinearGradient(0, h - 140, 0, h);
    backGrad.addColorStop(0, theme.sandBackColor);
    backGrad.addColorStop(1, theme.sandDarkColor);
    ctx.fillStyle = backGrad;
    ctx.fill();
    ctx.restore();

    // 2. Hardscape formations (sculpted asymmetrically following Nature Aquarium rule of thirds)
    const rocks: RockDef[] = [];
    if (style === 'river') {
      this.airstoneXRatios = [0.19, 0.81];
      rocks.push(
        { x: w * 0.14, y: this.getBackSandY(w * 0.14, h, w) + 22, w: 120, h: 92, tilt: -0.14, seed: 11, isBack: true },
        { x: w * 0.24, y: this.getSandY(w * 0.24, h, w) + 12, w: 86, h: 64, tilt: 0.22, seed: 23, isBack: false },
        { x: w * 0.08, y: this.getSandY(w * 0.08, h, w) + 18, w: 72, h: 48, tilt: -0.08, seed: 37, isBack: false },
        { x: w * 0.81, y: this.getBackSandY(w * 0.81, h, w) + 24, w: 108, h: 78, tilt: 0.18, seed: 47, isBack: true },
        { x: w * 0.72, y: this.getSandY(w * 0.72, h, w) + 14, w: 68, h: 46, tilt: -0.2, seed: 53, isBack: false },
        { x: w * 0.90, y: this.getSandY(w * 0.90, h, w) + 18, w: 82, h: 52, tilt: 0.12, seed: 61, isBack: false }
      );
    } else if (style === 'reef') {
      this.airstoneXRatios = [0.22, 0.76];
      rocks.push(
        { x: w * 0.17, y: this.getBackSandY(w * 0.17, h, w) + 18, w: 155, h: 125, tilt: -0.1, seed: 101, isBack: true },
        { x: w * 0.28, y: this.getSandY(w * 0.28, h, w) + 10, w: 105, h: 78, tilt: 0.15, seed: 109, isBack: false },
        { x: w * 0.08, y: this.getSandY(w * 0.08, h, w) + 14, w: 96, h: 68, tilt: -0.16, seed: 113, isBack: false },
        { x: w * 0.79, y: this.getBackSandY(w * 0.79, h, w) + 16, w: 145, h: 115, tilt: 0.12, seed: 127, isBack: true },
        { x: w * 0.69, y: this.getSandY(w * 0.69, h, w) + 14, w: 90, h: 62, tilt: -0.18, seed: 131, isBack: false },
        { x: w * 0.91, y: this.getSandY(w * 0.91, h, w) + 16, w: 100, h: 66, tilt: 0.1, seed: 139, isBack: false }
      );
    } else {
      // Minimal Zen Iwagumi stone triad
      this.airstoneXRatios = [0.28];
      rocks.push(
        { x: w * 0.28, y: this.getBackSandY(w * 0.28, h, w) + 28, w: 128, h: 128, tilt: -0.22, seed: 211, isBack: true },
        { x: w * 0.37, y: this.getSandY(w * 0.37, h, w) + 12, w: 68, h: 52, tilt: 0.25, seed: 223, isBack: false },
        { x: w * 0.72, y: this.getSandY(w * 0.72, h, w) + 16, w: 92, h: 62, tilt: 0.16, seed: 229, isBack: false }
      );
    }

    // Back rocks first
    for (const r of rocks) {
      if (r.isBack) this.drawSculptedRock(ctx, r, theme, style);
    }

    // Branching mangrove driftwood in River style (iconic natural centerpiece!)
    if (style === 'river') {
      this.drawMangroveDriftwood(ctx, w * 0.22, this.getSandY(w * 0.22, h, w) + 4, 1.0, theme);
      this.drawMangroveDriftwood(ctx, w * 0.80, this.getSandY(w * 0.80, h, w) + 6, -0.72, theme);
    }

    // Subtle coral plates in Reef style
    if (style === 'reef') {
      this.drawPlateCoral(ctx, w * 0.19, this.getBackSandY(w * 0.19, h, w) - 34, 72, '#9e6b6b', '#cf9c95');
      this.drawPlateCoral(ctx, w * 0.27, this.getBackSandY(w * 0.27, h, w) - 18, 48, '#7a7554', '#b0a67c');
      this.drawPlateCoral(ctx, w * 0.78, this.getBackSandY(w * 0.78, h, w) - 30, 68, '#6c7a8a', '#9eb0bf');
      this.drawPlateCoral(ctx, w * 0.86, this.getBackSandY(w * 0.86, h, w) - 14, 44, '#996a5d', '#cc9988');
    }

    // 3. Foreground Sloping Sand Bed
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) {
      ctx.lineTo(x, this.getSandY(x, h, w));
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const sandTopMin = h - 130;
    const sandGrad = ctx.createLinearGradient(0, sandTopMin, 0, h);
    sandGrad.addColorStop(0, theme.sandTopColor);
    sandGrad.addColorStop(0.45, theme.sandMidColor);
    sandGrad.addColorStop(1, theme.sandDarkColor);
    ctx.fillStyle = sandGrad;
    ctx.fill();

    // Clip to sand bed for rich procedural grain, ripples & glass cross-section
    ctx.clip();

    // Subtle horizontal sand ripple strata
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.6;
    for (let row = 0; row < 4; row++) {
      ctx.beginPath();
      const offset = 12 + row * 16;
      for (let x = 0; x <= w; x += 24) {
        const y = this.getSandY(x, h, w) + offset + Math.sin(x * 0.03 + row) * 2.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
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
      ctx.roundRect(ax - 13, ay - 5, 26, 9, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(ax - 10, ay - 4, 20, 2);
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

    // Cluster flora asymmetrically leaving an open, serene swimming window in the middle!
    const clusterPositions =
      style === 'zen'
        ? [0.07, 0.14, 0.24, 0.78, 0.88]
        : [0.04, 0.09, 0.15, 0.21, 0.27, 0.33, 0.67, 0.73, 0.79, 0.86, 0.92, 0.96];

    const targetBgCount = Math.max(2, Math.round(clusterPositions.length * plantDensity));

    for (let i = 0; i < targetBgCount; i++) {
      const ratio = clusterPositions[i % clusterPositions.length] + (rand() - 0.5) * 0.04;
      const x = Math.max(12, Math.min(width - 12, width * ratio));
      const rootY = this.getBackSandY(x, height, width) + 12;

      let variety: FoliageType = 'vallisneria';
      if (style === 'reef') {
        variety = i % 2 === 0 ? 'soft-coral' : 'kelp';
      } else if (style === 'zen') {
        variety = 'vallisneria';
      } else {
        const pick = rand();
        variety = pick < 0.42 ? 'vallisneria' : pick < 0.68 ? 'kelp' : pick < 0.86 ? 'red-rotala' : 'amazon-sword';
      }

      const maxH = height * (style === 'zen' ? 0.32 : 0.62);
      const plantH = maxH * (0.45 + rand() * 0.55);
      this.backgroundPlants.push(new PlantStalk(x, rootY, plantH, 'background', variety));
    }

    // Lush foreground anchor rosettes nestled beside rocks
    const fgRatios = style === 'zen' ? [0.19, 0.81] : [0.06, 0.14, 0.29, 0.71, 0.85, 0.93];
    const targetFg = Math.max(1, Math.round(fgRatios.length * Math.min(1.25, plantDensity)));

    for (let i = 0; i < targetFg; i++) {
      const ratio = fgRatios[i % fgRatios.length] + (rand() - 0.5) * 0.03;
      const x = Math.max(16, Math.min(width - 16, width * ratio));
      const rootY = this.getSandY(x, height, width) + 8;
      const variety: FoliageType =
        style === 'reef' ? 'soft-coral' : rand() > 0.32 ? 'amazon-sword' : 'vallisneria';
      const plantH = Math.min(height * 0.36, 130 + rand() * 90);
      this.foregroundPlants.push(new PlantStalk(x, rootY, plantH, 'foreground', variety));
    }

    // Living Sea Anemones (prominent in reef, gentle accent in river)
    if (style !== 'zen') {
      const a1x = width * 0.26;
      const a2x = width * 0.73;
      this.anemones.push(new SeaAnemone(a1x, this.getSandY(a1x, height, width) + 2, style === 'reef' ? 1.05 : 0.82));
      if (style === 'reef') {
        this.anemones.push(new SeaAnemone(a2x, this.getSandY(a2x, height, width) + 2, 0.95));
      }
    }
  }

  public drawBackSilhouette(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.backgroundRockCanvas, 0, 0);
  }

  public drawSandAndHardscape(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.substrateCanvas, 0, 0);
  }

  /**
   * Realistic rippling water surface with Snell's window glow and shimmering bright meniscus line.
   */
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

    ctx.save();

    // 1. Air space / tank canopy above the waterline
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    for (let x = width; x >= 0; x -= step) {
      const wave =
        Math.sin(t * 1.9 + x * 0.015) * waveAmp +
        Math.cos(t * 1.2 - x * 0.028) * waveAmp * 0.55;
      ctx.lineTo(x, surfaceY + wave);
    }
    ctx.closePath();

    const airGrad = ctx.createLinearGradient(0, 0, 0, surfaceY + 8);
    airGrad.addColorStop(0, theme.surfaceAirTop);
    airGrad.addColorStop(1, theme.surfaceAirBottom);
    ctx.fillStyle = airGrad;
    ctx.fill();

    // 2. Undersurface bright Snell's window shimmer right beneath the waterline
    ctx.beginPath();
    ctx.moveTo(0, surfaceY + 2);
    for (let x = 0; x <= width; x += step) {
      const wave =
        Math.sin(t * 1.9 + x * 0.015) * waveAmp +
        Math.cos(t * 1.2 - x * 0.028) * waveAmp * 0.55;
      ctx.lineTo(x, surfaceY + wave);
    }
    for (let x = width; x >= 0; x -= step) {
      const wave2 =
        Math.sin(t * 1.4 + x * 0.022 + 1.2) * (waveAmp * 1.4 + 4);
      ctx.lineTo(x, surfaceY + 12 + wave2);
    }
    ctx.closePath();
    ctx.fillStyle = theme.surfaceGlow;
    ctx.fill();

    // 3. Crisp gleaming waterline meniscus ribbon
    ctx.beginPath();
    for (let x = 0; x <= width; x += step) {
      const wave =
        Math.sin(t * 1.9 + x * 0.015) * waveAmp +
        Math.cos(t * 1.2 - x * 0.028) * waveAmp * 0.55;
      if (x === 0) ctx.moveTo(x, surfaceY + wave);
      else ctx.lineTo(x, surfaceY + wave);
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
    isBio: boolean = false
  ): void {
    for (let i = 0; i < this.anemones.length; i++) {
      this.anemones[i].draw(ctx, time, currentStrength, isBio);
    }
    for (let i = 0; i < this.foregroundPlants.length; i++) {
      this.foregroundPlants[i].draw(ctx, time, fishPositions, currentStrength, isBio);
    }
  }
}
