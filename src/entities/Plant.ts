import { Vector2D } from '../physics/Vector2D.ts';

export type FoliageType = 'vallisneria' | 'amazon-sword' | 'red-rotala' | 'kelp';

export class PlantStalk {
  public rootX: number;
  public rootY: number;
  public height: number;
  public segmentCount: number;
  public variety: FoliageType;
  public primaryColor: string;
  public tipColor: string;
  public waveOffset: number;
  public swayAmplitude: number;
  public leafWidth: number;
  public layer: 'background' | 'foreground';

  constructor(
    rootX: number,
    rootY: number,
    height: number,
    layer: 'background' | 'foreground' = 'background',
    variety: FoliageType = 'vallisneria'
  ) {
    this.rootX = rootX;
    this.rootY = rootY;
    this.height = height;
    this.segmentCount = 9;
    this.layer = layer;
    this.variety = variety;
    this.waveOffset = Math.random() * Math.PI * 2;
    this.swayAmplitude = 18 + Math.random() * 22;
    this.leafWidth = 16 + Math.random() * 12;

    switch (variety) {
      case 'red-rotala':
        this.primaryColor = layer === 'background' ? '#880e4f' : '#ad1457';
        this.tipColor = layer === 'background' ? '#c2185b' : '#ff4081';
        break;
      case 'amazon-sword':
        this.primaryColor = layer === 'background' ? '#1b5e20' : '#2e7d32';
        this.tipColor = layer === 'background' ? '#388e3c' : '#7cb342';
        this.leafWidth = 24 + Math.random() * 10;
        break;
      case 'kelp':
        this.primaryColor = layer === 'background' ? '#33691e' : '#558b2f';
        this.tipColor = layer === 'background' ? '#689f38' : '#9ccc65';
        break;
      case 'vallisneria':
      default:
        this.primaryColor = layer === 'background' ? '#1b5e20' : '#2e7d32';
        this.tipColor = layer === 'background' ? '#2e7d32' : '#66bb6a';
        break;
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    time: number,
    nearbyPoints: Vector2D[] = []
  ): void {
    ctx.save();

    const points: { x: number; y: number }[] = [];
    const segLen = this.height / this.segmentCount;
    points.push({ x: this.rootX, y: this.rootY });

    for (let i = 1; i <= this.segmentCount; i++) {
      const progress = i / this.segmentCount;
      const naturalSway =
        Math.sin(time * 1.35 + this.waveOffset + progress * 2.4) *
        Math.pow(progress, 1.45) *
        this.swayAmplitude;

      let currentX = this.rootX + naturalSway;
      const currentY = this.rootY - i * segLen;

      // Deflection from nearby swimming creatures
      for (const pt of nearbyPoints) {
        const d = Math.hypot(pt.x - currentX, pt.y - currentY);
        if (d < 55) {
          const push = (1 - d / 55) * 18;
          currentX += (currentX > pt.x ? 1 : -1) * push;
        }
      }

      points.push({ x: currentX, y: currentY });
    }

    if (this.variety === 'vallisneria') {
      // Tall twisting ribbon grass
      this.drawRibbonGrass(ctx, points);
    } else if (this.variety === 'amazon-sword') {
      // Broad lanceolate leaves
      this.drawAmazonSword(ctx, points, time);
    } else if (this.variety === 'red-rotala') {
      // Delicate branching red aquatic stem
      this.drawRedRotala(ctx, points, time);
    } else {
      // Kelp with float bladders
      this.drawKelp(ctx, points, time);
    }

    ctx.restore();
  }

  private drawRibbonGrass(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
    const last = points[points.length - 1];
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length; i++) {
      const xc = (points[i - 1].x + points[i].x) * 0.5;
      const yc = (points[i - 1].y + points[i].y) * 0.5;
      ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
    }
    ctx.lineTo(last.x, last.y);

    const grad = ctx.createLinearGradient(this.rootX, this.rootY, last.x, last.y);
    grad.addColorStop(0, this.primaryColor);
    grad.addColorStop(0.7, this.tipColor);
    grad.addColorStop(1, 'rgba(180, 240, 160, 0.7)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = this.layer === 'foreground' ? 7.0 : 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Central vein
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  private drawAmazonSword(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], time: number): void {
    const last = points[points.length - 1];

    // Main stalk
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const xc = (points[i - 1].x + points[i].x) * 0.5;
      const yc = (points[i - 1].y + points[i].y) * 0.5;
      ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
    }
    ctx.lineTo(last.x, last.y);
    ctx.strokeStyle = this.primaryColor;
    ctx.lineWidth = 4.0;
    ctx.stroke();

    // Broad translucent lanceolate leaves
    for (let i = 2; i < points.length - 1; i += 2) {
      const pt = points[i];
      const side = (i % 4 === 0) ? 1 : -1;
      const leafSway = Math.sin(time * 2 + i) * 6;
      const w = this.leafWidth * 1.4;

      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.quadraticCurveTo(
        pt.x + side * (w * 0.8 + leafSway),
        pt.y - 18,
        pt.x + side * (w * 1.5 + leafSway),
        pt.y - 6
      );
      ctx.quadraticCurveTo(
        pt.x + side * (w * 0.7),
        pt.y + 6,
        pt.x,
        pt.y
      );

      const leafGrad = ctx.createLinearGradient(pt.x, pt.y, pt.x + side * w, pt.y - 10);
      leafGrad.addColorStop(0, this.primaryColor);
      leafGrad.addColorStop(1, this.tipColor);

      ctx.fillStyle = leafGrad;
      ctx.globalAlpha = this.layer === 'foreground' ? 0.88 : 0.65;
      ctx.fill();

      // Leaf midrib
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.quadraticCurveTo(
        pt.x + side * (w * 0.7 + leafSway),
        pt.y - 8,
        pt.x + side * (w * 1.5 + leafSway),
        pt.y - 6
      );
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  }

  private drawRedRotala(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], time: number): void {
    const last = points[points.length - 1];

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const xc = (points[i - 1].x + points[i].x) * 0.5;
      const yc = (points[i - 1].y + points[i].y) * 0.5;
      ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
    }
    ctx.lineTo(last.x, last.y);
    ctx.strokeStyle = this.primaryColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Small rounded red/pink opposite leaves
    for (let i = 2; i < points.length; i++) {
      const pt = points[i];
      const leafWobble = Math.sin(time * 2.5 + i) * 3;

      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(
          pt.x + side * 10,
          pt.y - 2 + leafWobble,
          7,
          4,
          side * 0.4,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = this.tipColor;
        ctx.globalAlpha = 0.85;
        ctx.fill();
      }
    }
  }

  private drawKelp(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], time: number): void {
    const last = points[points.length - 1];

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const xc = (points[i - 1].x + points[i].x) * 0.5;
      const yc = (points[i - 1].y + points[i].y) * 0.5;
      ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
    }
    ctx.lineTo(last.x, last.y);
    ctx.strokeStyle = this.primaryColor;
    ctx.lineWidth = 5.0;
    ctx.stroke();

    // Kelp fronds with spherical air bulbs
    for (let i = 2; i < points.length - 1; i += 2) {
      const pt = points[i];
      const side = (i % 4 === 0) ? 1 : -1;
      const bulbX = pt.x + side * 8;
      const bulbY = pt.y - 2;

      // Air bulb (pneumatocyst)
      ctx.beginPath();
      ctx.arc(bulbX, bulbY, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#9ccc65';
      ctx.fill();

      // Flowing ruffled blade
      const bladeWave = Math.sin(time * 1.8 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(bulbX, bulbY);
      ctx.quadraticCurveTo(bulbX + side * 22, bulbY - 14 + bladeWave, bulbX + side * 38, bulbY - 8 + bladeWave);
      ctx.quadraticCurveTo(bulbX + side * 20, bulbY + 8, bulbX, bulbY);
      ctx.fillStyle = this.tipColor;
      ctx.globalAlpha = 0.8;
      ctx.fill();
    }
  }
}

/**
 * Living Sea Anemone with undulating tentacles
 */
export class SeaAnemone {
  public rootX: number;
  public rootY: number;
  public scale: number;
  public tentacleCount: number = 22;
  public phaseOffsets: number[] = [];

  constructor(rootX: number, rootY: number, scale: number = 1.0) {
    this.rootX = rootX;
    this.rootY = rootY;
    this.scale = scale;
    for (let i = 0; i < this.tentacleCount; i++) {
      this.phaseOffsets.push(Math.random() * Math.PI * 2);
    }
  }

  public draw(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.translate(this.rootX, this.rootY);
    ctx.scale(this.scale, this.scale);

    // 1. Column Base
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(-14, -18, -10, -26);
    ctx.lineTo(10, -26);
    ctx.quadraticCurveTo(14, -18, 22, 0);
    ctx.closePath();

    const baseGrad = ctx.createLinearGradient(0, 0, 0, -26);
    baseGrad.addColorStop(0, '#ad1457');
    baseGrad.addColorStop(0.7, '#e91e63');
    baseGrad.addColorStop(1, '#ff4081');
    ctx.fillStyle = baseGrad;
    ctx.fill();

    // 2. Crown of Undulating Tentacles
    for (let i = 0; i < this.tentacleCount; i++) {
      const spread = ((i / (this.tentacleCount - 1)) - 0.5) * 1.8; // -0.9 to 0.9 rad
      const baseOffset = ((i / (this.tentacleCount - 1)) - 0.5) * 20;
      const tLen = 32 + (1 - Math.abs(spread)) * 14;

      const wave1 = Math.sin(time * 2.2 + this.phaseOffsets[i]) * 8;
      const wave2 = Math.cos(time * 1.6 + this.phaseOffsets[i]) * 6;

      const startX = baseOffset;
      const startY = -25;
      const ctrlX = startX + Math.sin(spread) * (tLen * 0.5) + wave1;
      const ctrlY = startY - Math.cos(spread) * (tLen * 0.5);
      const tipX = startX + Math.sin(spread) * tLen + wave2;
      const tipY = startY - Math.cos(spread) * tLen;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);

      const tentGrad = ctx.createLinearGradient(startX, startY, tipX, tipY);
      tentGrad.addColorStop(0, '#e91e63');
      tentGrad.addColorStop(0.6, '#ff4081');
      tentGrad.addColorStop(1, '#ff80ab');

      ctx.strokeStyle = tentGrad;
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Bulbous glowing tip
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#00f5ff';
      ctx.fill();
    }

    ctx.restore();
  }
}
