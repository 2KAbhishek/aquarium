interface LightShaft {
  originXRatio: number;
  widthRatio: number;
  spreadRatio: number;
  phase: number;
  speed: number;
  intensity: number;
}

/**
 * Renders ultra-soft feathered volumetric sunlight shafts without hard polygon borders.
 * Uses cross-axis alpha feathering by drawing wide blurred-equivalent radial/linear passes.
 */
export class GodRaysRenderer {
  private rays: LightShaft[] = [];

  constructor() {
    const configs: LightShaft[] = [
      { originXRatio: 0.14, widthRatio: 0.11, spreadRatio: 0.19, phase: 0.2, speed: 0.24, intensity: 0.52 },
      { originXRatio: 0.30, widthRatio: 0.14, spreadRatio: 0.24, phase: 1.5, speed: 0.19, intensity: 0.82 },
      { originXRatio: 0.48, widthRatio: 0.16, spreadRatio: 0.28, phase: 2.7, speed: 0.22, intensity: 0.95 },
      { originXRatio: 0.65, widthRatio: 0.13, spreadRatio: 0.22, phase: 3.9, speed: 0.17, intensity: 0.72 },
      { originXRatio: 0.82, widthRatio: 0.12, spreadRatio: 0.20, phase: 5.1, speed: 0.26, intensity: 0.46 }
    ];
    this.rays = configs;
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

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const effH = height - surfaceY;
    const [r, g, b] = color;

    // Gentle sunlit crown directly beneath the surface (unifies all beams)
    const crownGrad = ctx.createRadialGradient(
      width * 0.48,
      surfaceY - 12,
      20,
      width * 0.48,
      surfaceY + effH * 0.08,
      width * 0.62
    );
    crownGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.45, baseAlpha * 1.45)})`);
    crownGrad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${baseAlpha * 0.42})`);
    crownGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = crownGrad;
    ctx.fillRect(0, surfaceY - 4, width, effH + 4);

    // Individual soft feathered volumetric shafts (horizontal soft-edge via rotated gradient!)
    for (const ray of this.rays) {
      const drift = Math.sin(time * ray.speed + ray.phase) * width * 0.032;
      const originX = width * ray.originXRatio + drift;
      const breath = 0.78 + Math.sin(time * (ray.speed * 1.8) + ray.phase) * 0.22;
      const rayAlpha = baseAlpha * ray.intensity * breath;

      const beamLen = effH * 0.92;
      const slant = 0.18 + Math.sin(time * ray.speed * 0.6 + ray.phase) * 0.04;
      const halfW = width * ray.spreadRatio * 0.5;

      ctx.save();
      ctx.translate(originX, surfaceY);
      ctx.rotate(-slant); // light slants softly down-right

      // Horizontal feathered bell-curve alpha so ZERO hard diagonal edges appear!
      const hGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
      hGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      hGrad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, ${rayAlpha * 0.22})`);
      hGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${rayAlpha * 0.58})`);
      hGrad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, ${rayAlpha * 0.22})`);
      hGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

      // Draw 3 softly fading vertical segments so the ray attenuates organically down the water column
      const segs = [
        { y0: 0, y1: beamLen * 0.36, a: 1.0 },
        { y0: beamLen * 0.22, y1: beamLen * 0.68, a: 0.52 },
        { y0: beamLen * 0.45, y1: beamLen, a: 0.2 }
      ];

      for (const seg of segs) {
        const wScaleTop = 0.55 + (seg.y0 / beamLen) * 0.7;
        const wScaleBot = 0.55 + (seg.y1 / beamLen) * 0.7;
        ctx.globalAlpha = seg.a;
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.moveTo(-halfW * wScaleTop, seg.y0);
        ctx.lineTo(halfW * wScaleTop, seg.y0);
        ctx.lineTo(halfW * wScaleBot, seg.y1);
        ctx.lineTo(-halfW * wScaleBot, seg.y1);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    ctx.restore();
  }
}
