export class CausticsRenderer {
  private causticCanvas: HTMLCanvasElement;
  private causticCtx: CanvasRenderingContext2D;
  private size: number = 256;

  constructor() {
    this.causticCanvas = document.createElement('canvas');
    this.causticCanvas.width = this.size;
    this.causticCanvas.height = this.size;
    this.causticCtx = this.causticCanvas.getContext('2d')!;
  }

  /**
   * Generates organic moving caustic patterns using harmonic wave interference
   */
  public update(time: number): void {
    const ctx = this.causticCtx;
    const w = this.size;
    const h = this.size;
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    const t = time * 1.2;

    for (let y = 0; y < h; y += 2) {
      const ny = (y / h) * 8.0;
      for (let x = 0; x < w; x += 2) {
        const nx = (x / w) * 8.0;

        // Wave superposition
        const w1 = Math.sin(nx * 1.5 + t);
        const w2 = Math.cos(ny * 1.3 - t * 0.9);
        const w3 = Math.sin((nx + ny) * 1.1 + t * 1.4);
        const w4 = Math.cos((nx - ny) * 1.7 - t * 0.7);

        const val = Math.abs(w1 + w2 + w3 + w4);
        // Sharpen the caustic ridge
        const intensity = Math.pow(Math.max(0, 1 - Math.abs(val - 2.0) * 0.5), 3.0) * 255;

        // Fill 2x2 block for speed and soft look
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const idx = ((y + dy) * w + (x + dx)) * 4;
            data[idx] = 160;     // R
            data[idx + 1] = 230; // G
            data[idx + 2] = 255; // B
            data[idx + 3] = Math.min(255, intensity * 0.65); // Alpha
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    alpha: number = 0.28
  ): void {
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;

    // Tile across the aquarium canvas
    const pattern = ctx.createPattern(this.causticCanvas, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 60, width, height - 60);
    }

    ctx.restore();
  }
}
