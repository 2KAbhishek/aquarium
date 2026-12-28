interface LightShaft {
  originXRatio: number;
  spreadRatio: number;
  phase: number;
  speed: number;
  intensity: number;
}

/**
 * High-performance feathered volumetric sunlight shafts.
 * Pre-renders a single soft Gaussian-feathered shaft sprite and a crown glow sprite once,
 * then blits them with fast GPU/2D transforms (zero per-frame gradient or polygon churn).
 */
export class GodRaysRenderer {
  private rays: LightShaft[] = [];
  private shaftSprite: HTMLCanvasElement;
  private crownSprite: HTMLCanvasElement;
  private tintedShaft: HTMLCanvasElement;
  private tintedCrown: HTMLCanvasElement;
  private lastColorKey = '';

  constructor() {
    this.rays = [
      { originXRatio: 0.14, spreadRatio: 0.21, phase: 0.2, speed: 0.24, intensity: 0.54 },
      { originXRatio: 0.31, spreadRatio: 0.26, phase: 1.5, speed: 0.19, intensity: 0.84 },
      { originXRatio: 0.49, spreadRatio: 0.30, phase: 2.7, speed: 0.22, intensity: 0.96 },
      { originXRatio: 0.66, spreadRatio: 0.24, phase: 3.9, speed: 0.17, intensity: 0.74 },
      { originXRatio: 0.83, spreadRatio: 0.22, phase: 5.1, speed: 0.26, intensity: 0.48 }
    ];

    this.shaftSprite = this.createShaftSprite();
    this.crownSprite = this.createCrownSprite();

    this.tintedShaft = document.createElement('canvas');
    this.tintedShaft.width = this.shaftSprite.width;
    this.tintedShaft.height = this.shaftSprite.height;

    this.tintedCrown = document.createElement('canvas');
    this.tintedCrown.width = this.crownSprite.width;
    this.tintedCrown.height = this.crownSprite.height;
  }

  private createShaftSprite(): HTMLCanvasElement {
    const w = 128;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    // Horizontal soft bell-curve feathering
    const hGrad = ctx.createLinearGradient(0, 0, w, 0);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.28, 'rgba(255,255,255,0.28)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    hGrad.addColorStop(0.72, 'rgba(255,255,255,0.28)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);

    // Smooth vertical attenuation mask (bright at surface, fades seamlessly to zero)
    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0, 'rgba(255,255,255,1)');
    vGrad.addColorStop(0.35, 'rgba(255,255,255,0.58)');
    vGrad.addColorStop(0.72, 'rgba(255,255,255,0.18)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';

    return c;
  }

  private createCrownSprite(): HTMLCanvasElement {
    const w = 256;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(w * 0.5, 0, 8, w * 0.5, h * 0.12, w * 0.5);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.32)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return c;
  }

  private ensureTinted(color: [number, number, number]): void {
    const key = `${color[0]},${color[1]},${color[2]}`;
    if (key === this.lastColorKey) return;
    this.lastColorKey = key;

    const tint = (src: HTMLCanvasElement, dst: HTMLCanvasElement) => {
      const ctx = dst.getContext('2d')!;
      ctx.clearRect(0, 0, dst.width, dst.height);
      ctx.drawImage(src, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
      ctx.fillRect(0, 0, dst.width, dst.height);
      ctx.globalCompositeOperation = 'source-over';
    };

    tint(this.shaftSprite, this.tintedShaft);
    tint(this.crownSprite, this.tintedCrown);
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    surfaceY: number,
    time: number,
    baseAlpha: number = 0.18,
    color: [number, number, number] = [215, 248, 255]
  ): void {
    if (baseAlpha <= 0.005) return;

    this.ensureTinted(color);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const effH = height - surfaceY;

    // Gentle sunlit crown directly beneath the surface
    ctx.globalAlpha = Math.min(0.32, baseAlpha * 1.15);
    ctx.drawImage(this.tintedCrown, 0, surfaceY - 8, width, effH * 0.72);

    // Individual soft feathered volumetric shafts
    const beamLen = effH * 0.94;
    for (let i = 0; i < this.rays.length; i++) {
      const ray = this.rays[i];
      const drift = Math.sin(time * ray.speed + ray.phase) * width * 0.032;
      const originX = width * ray.originXRatio + drift;
      const breath = 0.78 + Math.sin(time * (ray.speed * 1.8) + ray.phase) * 0.22;
      const slant = 0.18 + Math.sin(time * ray.speed * 0.6 + ray.phase) * 0.04;
      const rayW = width * ray.spreadRatio;

      ctx.save();
      ctx.translate(originX, surfaceY - 6);
      ctx.rotate(-slant);
      ctx.globalAlpha = baseAlpha * ray.intensity * breath * 0.62;
      ctx.drawImage(this.tintedShaft, -rayW * 0.5, 0, rayW, beamLen);
      ctx.restore();
    }

    ctx.restore();
  }
}
