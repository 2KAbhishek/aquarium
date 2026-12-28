import { WaterRipple } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class RippleManager {
  public ripples: WaterRipple[] = [];

  public addRipple(x: number, y: number, maxRadius: number = 180, isGlassTap: boolean = true): void {
    this.ripples.push({
      x,
      y,
      radius: 5,
      maxRadius,
      amplitude: 1.0,
      decay: 0.965,
      alpha: 0.8
    });

    if (isGlassTap) {
      soundManager.playGlassTap();
    } else {
      soundManager.playWaterDrop();
    }
  }

  public update(delta: number): void {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += delta * 180;
      r.amplitude *= r.decay;
      r.alpha = (1 - r.radius / r.maxRadius) * r.amplitude;

      if (r.radius >= r.maxRadius || r.alpha <= 0.02) {
        this.ripples.splice(i, 1);
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    if (this.ripples.length === 0) return;

    ctx.save();
    for (const r of this.ripples) {
      // Soft concentric optical refraction rings
      for (let ring = 0; ring < 3; ring++) {
        const ringRad = Math.max(0, r.radius - ring * 16);
        if (ringRad <= 0) continue;

        const ringAlpha = r.alpha * (1 - ring * 0.32);
        ctx.beginPath();
        ctx.arc(r.x, r.y, ringRad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 248, 255, ${ringAlpha * 0.34})`;
        ctx.lineWidth = Math.max(0.6, 1.8 - ring * 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
