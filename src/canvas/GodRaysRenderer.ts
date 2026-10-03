export class GodRaysRenderer {
  private rayCount = 7;
  private rays: {
    originXRatio: number;
    width: number;
    angleOffset: number;
    speed: number;
    intensity: number;
  }[] = [];

  constructor() {
    for (let i = 0; i < this.rayCount; i++) {
      this.rays.push({
        originXRatio: (i + 0.5) / this.rayCount + (Math.random() - 0.5) * 0.12,
        width: 60 + Math.random() * 80,
        angleOffset: (Math.random() - 0.5) * 0.15,
        speed: 0.3 + Math.random() * 0.4,
        intensity: 0.35 + Math.random() * 0.65
      });
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    baseAlpha: number = 0.22
  ): void {
    if (baseAlpha <= 0.01) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const surfaceY = 60;
    const baseAngle = Math.PI / 2 + 0.18; // gentle slant

    for (const ray of this.rays) {
      const originX = width * ray.originXRatio + Math.sin(time * ray.speed + ray.angleOffset) * 45;
      const angle = baseAngle + Math.sin(time * ray.speed * 0.7 + ray.angleOffset) * 0.08;
      const rayAlpha = baseAlpha * ray.intensity * (0.8 + Math.sin(time * 1.5 + ray.angleOffset) * 0.2);

      const targetX = originX + Math.cos(angle) * (height - surfaceY);
      const targetY = height;

      const topHalfW = ray.width * 0.4;
      const botHalfW = ray.width * 1.8;

      ctx.beginPath();
      ctx.moveTo(originX - topHalfW, surfaceY);
      ctx.lineTo(originX + topHalfW, surfaceY);
      ctx.lineTo(targetX + botHalfW, targetY);
      ctx.lineTo(targetX - botHalfW, targetY);
      ctx.closePath();

      const grad = ctx.createLinearGradient(originX, surfaceY, targetX, targetY);
      grad.addColorStop(0, `rgba(220, 245, 255, ${rayAlpha * 1.4})`);
      grad.addColorStop(0.35, `rgba(180, 230, 255, ${rayAlpha * 0.7})`);
      grad.addColorStop(1, 'rgba(100, 200, 255, 0)');

      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.restore();
  }
}
