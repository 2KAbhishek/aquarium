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

  private drawTiledLayer(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    xStart: number,
    yStart: number,
    width: number,
    height: number,
    scaleX: number,
    scaleY: number,
    ox: number,
    oy: number
  ): void {
    const pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern) return;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scaleX, scaleY);
    ctx.fillStyle = pattern;
    ctx.fillRect(
      (xStart - ox) / scaleX,
      (yStart - oy) / scaleY,
      width / scaleX,
      height / scaleY
    );
    ctx.restore();
  }

  private waterBandCanvas: HTMLCanvasElement | null = null;

  /**
   * Soft ambient caustic shimmer scattered through the upper water column.
   * Uses non-integer scale ratios, seamless CanvasPattern repeat, and a soft vertical fade mask.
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
    const bandH = Math.max(64, Math.min(Math.floor(height * 0.36), 220));
    const bandW = Math.max(1, Math.floor(width));

    if (!this.waterBandCanvas) {
      this.waterBandCanvas = document.createElement('canvas');
    }
    if (this.waterBandCanvas.width !== bandW || this.waterBandCanvas.height !== bandH) {
      this.waterBandCanvas.width = bandW;
      this.waterBandCanvas.height = bandH;
    }

    const bctx = this.waterBandCanvas.getContext('2d');
    if (!bctx) return;

    bctx.clearRect(0, 0, bandW, bandH);
    bctx.globalCompositeOperation = 'source-over';

    bctx.globalAlpha = 0.72;
    this.drawTiledLayer(
      bctx,
      tile,
      0,
      0,
      bandW,
      bandH,
      420 / this.tileSize,
      175 / this.tileSize,
      t * 14,
      Math.sin(t * 0.45) * 12
    );

    bctx.globalAlpha = 0.42;
    this.drawTiledLayer(
      bctx,
      tile,
      0,
      0,
      bandW,
      bandH,
      340 / this.tileSize,
      132 / this.tileSize,
      -t * 10.5,
      Math.cos(t * 0.52) * 10
    );

    // Smooth vertical fade to zero so no horizontal cut line ever appears
    bctx.globalAlpha = 1;
    bctx.globalCompositeOperation = 'destination-in';
    const mask = bctx.createLinearGradient(0, 0, 0, bandH);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.55, 'rgba(255,255,255,0.42)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    bctx.fillStyle = mask;
    bctx.fillRect(0, 0, bandW, bandH);
    bctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.16;
    ctx.drawImage(this.waterBandCanvas, 0, surfaceY - 4, width, bandH);
    ctx.restore();
  }

  /**
   * Bright perspective-flattened caustic web projected seamlessly onto the contoured sand bed (zero tile seams!).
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
    ctx.globalCompositeOperation = 'lighter';

    // Clip strictly to the actual curved sand ridge contour (eliminates straight horizontal seam!)
    ctx.beginPath();
    ctx.moveTo(0, height);
    if (getSandY) {
      for (let x = 0; x <= width; x += 24) {
        ctx.lineTo(x, getSandY(x) - 2);
      }
      ctx.lineTo(width, getSandY(width) - 2);
    } else {
      ctx.lineTo(0, sandTopY);
      ctx.lineTo(width, sandTopY);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.clip();

    const regionY = sandTopY - 36;
    const regionH = height - regionY;

    ctx.globalAlpha = Math.min(0.46, alpha * 0.54);
    this.drawTiledLayer(
      ctx,
      tile,
      0,
      regionY,
      width,
      regionH,
      310 / this.tileSize,
      84 / this.tileSize,
      t * 21,
      sandTopY + Math.sin(t * 0.7) * 5
    );

    ctx.globalAlpha = Math.min(0.30, alpha * 0.32);
    this.drawTiledLayer(
      ctx,
      tile,
      0,
      regionY,
      width,
      regionH,
      238 / this.tileSize,
      72 / this.tileSize,
      -t * 14,
      sandTopY + Math.cos(t * 0.55) * 4
    );

    ctx.restore();
  }
}
