import { Vector2D } from '../physics/Vector2D.ts';

export class PlantStalk {
  public rootX: number;
  public rootY: number;
  public height: number;
  public segmentCount: number;
  public color: string;
  public tipColor: string;
  public waveOffset: number;
  public swayAmplitude: number;
  public leafWidth: number;
  public layer: 'background' | 'foreground';

  constructor(
    rootX: number,
    rootY: number,
    height: number,
    layer: 'background' | 'foreground' = 'background'
  ) {
    this.rootX = rootX;
    this.rootY = rootY;
    this.height = height;
    this.segmentCount = 8;
    this.layer = layer;
    this.waveOffset = Math.random() * Math.PI * 2;
    this.swayAmplitude = 18 + Math.random() * 20;
    this.leafWidth = 14 + Math.random() * 10;

    if (layer === 'background') {
      this.color = '#1b5e20';
      this.tipColor = '#2e7d32';
    } else {
      this.color = '#2e7d32';
      this.tipColor = '#66bb6a';
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    time: number,
    nearbyPoints: Vector2D[] = []
  ): void {
    ctx.save();

    const points: Vector2D[] = [];
    const segLen = this.height / this.segmentCount;

    points.push(new Vector2D(this.rootX, this.rootY));

    for (let i = 1; i <= this.segmentCount; i++) {
      const progress = i / this.segmentCount;
      const naturalSway =
        Math.sin(time * 1.3 + this.waveOffset + progress * 2.2) *
        Math.pow(progress, 1.4) *
        this.swayAmplitude;

      let currentX = this.rootX + naturalSway;
      let currentY = this.rootY - i * segLen;

      // Deflection from nearby swimming fish
      for (const pt of nearbyPoints) {
        const d = Math.hypot(pt.x - currentX, pt.y - currentY);
        if (d < 50) {
          const push = (1 - d / 50) * 16;
          currentX += (currentX > pt.x ? 1 : -1) * push;
        }
      }

      points.push(new Vector2D(currentX, currentY));
    }

    // Draw main tapered stalk
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const xc = (points[i - 1].x + points[i].x) * 0.5;
      const yc = (points[i - 1].y + points[i].y) * 0.5;
      ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);

    const grad = ctx.createLinearGradient(this.rootX, this.rootY, last.x, last.y);
    grad.addColorStop(0, this.color);
    grad.addColorStop(1, this.tipColor);

    ctx.strokeStyle = grad;
    ctx.lineWidth = this.layer === 'foreground' ? 5.5 : 4.0;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Draw swaying leaves along segments
    for (let i = 2; i < points.length - 1; i += 2) {
      const pt = points[i];
      const side = (i % 4 === 0) ? 1 : -1;
      const leafSway = Math.sin(time * 2 + i) * 6;

      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.quadraticCurveTo(
        pt.x + side * (this.leafWidth + leafSway),
        pt.y - 12,
        pt.x + side * (this.leafWidth * 1.5 + leafSway),
        pt.y - 4
      );
      ctx.quadraticCurveTo(
        pt.x + side * (this.leafWidth * 0.6),
        pt.y + 4,
        pt.x,
        pt.y
      );

      ctx.fillStyle = this.tipColor;
      ctx.globalAlpha = this.layer === 'foreground' ? 0.85 : 0.6;
      ctx.fill();
    }

    ctx.restore();
  }
}
