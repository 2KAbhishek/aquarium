/**
 * High-performance realistic Voronoi-style water caustics renderer.
 * Precomputes a seamless tileable cellular caustic texture onto an offscreen canvas once,
 * then projects two softly drifting layers onto both the upper water column and the sand bed.
 */
export class CausticsRenderer {
  private tileCanvas: HTMLCanvasElement;
  private tileSize = 256;
  private tintedCanvas: HTMLCanvasElement;
  private lastColorKey = '';

  constructor() {
    this.tileCanvas = document.createElement('canvas');
    this.tileCanvas.width = this.tileSize;
    this.tileCanvas.height = this.tileSize;

    this.tintedCanvas = document.createElement('canvas');
    this.tintedCanvas.width = this.tileSize;
    this.tintedCanvas.height = this.tileSize;

    this.generateVoronoiCausticTile();
  }

  /**
   * Generates a tileable white Voronoi ridge caustic map (F2 - F1 sharp bright webs).
   */
  private generateVoronoiCausticTile(): void {
    const size = this.tileSize;
    const ctx = this.tileCanvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(size, size);
    const data = img.data;

    // Seeded pseudo-random feature points on a torus for seamless wrapping
    const count = 22;
    const pts: { x: number; y: number }[] = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      pts.push({ x: rand() * size, y: rand() * size });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let d1 = 1e9;
        let d2 = 1e9;

        for (let i = 0; i < count; i++) {
          let dx = Math.abs(x - pts[i].x);
          let dy = Math.abs(y - pts[i].y);
          if (dx > size * 0.5) dx = size - dx;
          if (dy > size * 0.5) dy = size - dy;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }

        // Ridge sharpness where F2 - F1 approaches 0 (natural optical focus lines)
        const edge = d2 - d1;
        const normalized = Math.max(0, 1 - edge / 17.5);
        const ridge = Math.pow(normalized, 3.1);

        // Soft secondary cell glow so ridges blend smoothly into water
        const soft = Math.pow(Math.max(0, 1 - edge / 34), 2.0) * 0.16;
        const val = Math.min(1, ridge + soft);

        const idx = (y * size + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(val * 255);
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  private ensureTintedTile(color: [number, number, number]): HTMLCanvasElement {
    const key = `${color[0]},${color[1]},${color[2]}`;
    if (key === this.lastColorKey) return this.tintedCanvas;
    this.lastColorKey = key;

    const ctx = this.tintedCanvas.getContext('2d');
    if (!ctx) return this.tileCanvas;

    ctx.clearRect(0, 0, this.tileSize, this.tileSize);
    ctx.drawImage(this.tileCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
    ctx.fillRect(0, 0, this.tileSize, this.tileSize);
    ctx.globalCompositeOperation = 'source-over';

    return this.tintedCanvas;
  }

  /**
   * Soft ambient caustic shimmer scattered through the upper water column.
   * Uses non-integer scale ratios between layers to prevent repetitive honeycomb patterns.
   */
  public drawWaterCaustics(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    surfaceY: number,
    time: number,
    alpha: number,
    color: [number, number, number],
    currentStrength: number = 1.0
  ): void {
    if (alpha <= 0.01) return;

    const tile = this.ensureTintedTile(color);
    const t = time * (0.42 + currentStrength * 0.24);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Clip to below waterline with soft fading rows
    const bandH = Math.min(height * 0.42, 260);
    const stepX1 = 360;
    const stepY1 = 165;
    const ox1 = ((t * 14) % stepX1) - stepX1;
    const oy1 = Math.sin(t * 0.45) * 12;

    for (let y = surfaceY + oy1 - 16; y < surfaceY + bandH; y += stepY1 * 0.72) {
      const fade = Math.pow(Math.max(0, 1 - (y - surfaceY) / bandH), 1.4);
      ctx.globalAlpha = alpha * 0.16 * fade;
      for (let x = ox1; x < width; x += stepX1) {
        ctx.drawImage(tile, x, y, stepX1 + 1, stepY1 + 1);
      }
    }

    // Second layer uses mismatched scale + counter-drift to break regularity
    const stepX2 = 278;
    const stepY2 = 128;
    const ox2 = (((-t * 10.5) % stepX2) + stepX2) % stepX2 - stepX2;
    ctx.globalAlpha = alpha * 0.08;
    for (let x = ox2; x < width; x += stepX2) {
      ctx.drawImage(tile, x, surfaceY - 12 + Math.cos(t * 0.52) * 10, stepX2 + 1, stepY2 + 1);
    }

    ctx.restore();
  }

  /**
   * Bright perspective-flattened caustic web projected seamlessly onto the contoured sand bed (zero horizontal band line!).
   */
  public drawSubstrateCaustics(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sandTopY: number,
    time: number,
    alpha: number,
    color: [number, number, number],
    currentStrength: number = 1.0,
    getSandY?: (x: number) => number
  ): void {
    if (alpha <= 0.01) return;

    const tile = this.ensureTintedTile(color);
    const t = time * (0.62 + currentStrength * 0.34);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Clip strictly to the actual curved sand ridge contour (eliminates straight horizontal seam!)
    ctx.beginPath();
    ctx.moveTo(0, height);
    if (getSandY) {
      for (let x = 0; x <= width; x += 18) {
        ctx.lineTo(x, getSandY(x) - 2);
      }
    } else {
      ctx.lineTo(0, sandTopY);
      ctx.lineTo(width, sandTopY);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.clip();

    const stepX1 = 260;
    const stepY1 = 78;
    const ox1 = ((t * 21) % stepX1) - stepX1;
    const oy1 = Math.sin(t * 0.7) * 5;
    ctx.globalAlpha = Math.min(0.62, alpha * 0.72);
    for (let x = ox1; x < width; x += stepX1) {
      for (let y = sandTopY - 40 + oy1; y < height; y += stepY1) {
        ctx.drawImage(tile, x, y, stepX1, stepY1);
      }
    }

    const stepX2 = 194;
    const stepY2 = 64;
    const ox2 = (((-t * 14) % stepX2) + stepX2) % stepX2 - stepX2;
    const oy2 = Math.cos(t * 0.55) * 4;
    ctx.globalAlpha = Math.min(0.45, alpha * 0.46);
    for (let x = ox2; x < width; x += stepX2) {
      for (let y = sandTopY - 32 + oy2; y < height; y += stepY2) {
        ctx.drawImage(tile, x, y, stepX2, stepY2);
      }
    }

    ctx.restore();
  }
}
