import { PlantStalk } from '../entities/Plant.ts';
import { Vector2D } from '../physics/Vector2D.ts';

export interface Pebble {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
}

export class DecorRenderer {
  public backgroundPlants: PlantStalk[] = [];
  public foregroundPlants: PlantStalk[] = [];
  public pebbles: Pebble[] = [];
  private initializedForSize: { w: number; h: number } = { w: 0, h: 0 };

  public resize(width: number, height: number): void {
    if (this.initializedForSize.w === width && this.initializedForSize.h === height) return;
    this.initializedForSize = { w: width, h: height };

    this.backgroundPlants = [];
    this.foregroundPlants = [];
    this.pebbles = [];

    const sandTop = height - 55;

    // Distant background kelp clusters
    const bgPlantCount = Math.floor(width / 70);
    for (let i = 0; i < bgPlantCount; i++) {
      const x = (i / bgPlantCount) * width + (Math.random() - 0.5) * 40;
      const plantH = 160 + Math.random() * 180;
      this.backgroundPlants.push(new PlantStalk(x, sandTop + 15, plantH, 'background'));
    }

    // Lush foreground plants at edges and accents
    const fgClusters = [0.08, 0.14, 0.22, 0.78, 0.88, 0.94];
    for (const ratio of fgClusters) {
      const x = width * ratio + (Math.random() - 0.5) * 35;
      const plantH = 140 + Math.random() * 160;
      this.foregroundPlants.push(new PlantStalk(x, sandTop + 30, plantH, 'foreground'));
    }

    // Decorative pebbles along the sand
    const pebbleColors = ['#5d4037', '#795548', '#8d6e63', '#a1887f', '#bcaaa4', '#607d8b', '#78909c'];
    const pebbleCount = Math.floor(width / 35);
    for (let i = 0; i < pebbleCount; i++) {
      this.pebbles.push({
        x: (i / pebbleCount) * width + (Math.random() - 0.5) * 25,
        y: sandTop + 18 + Math.random() * 28,
        rx: 5 + Math.random() * 9,
        ry: 3.5 + Math.random() * 6,
        rot: (Math.random() - 0.5) * 0.8,
        color: pebbleColors[Math.floor(Math.random() * pebbleColors.length)]
      });
    }
  }

  public drawSandBed(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sandColor: string,
    sandDarkColor: string
  ): void {
    const sandTop = height - 55;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, sandTop + 10);

    // Gentle sand dune curves
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const x = (i / steps) * width;
      const duneY = sandTop + Math.sin(i * 1.4) * 8;
      const prevX = ((i - 1) / steps) * width;
      const prevY = sandTop + Math.sin((i - 1) * 1.4) * 8;
      const cx = (prevX + x) * 0.5;
      ctx.quadraticCurveTo(cx, prevY, x, duneY);
    }

    ctx.lineTo(width, height);
    ctx.closePath();

    const sandGrad = ctx.createLinearGradient(0, sandTop, 0, height);
    sandGrad.addColorStop(0, sandColor);
    sandGrad.addColorStop(0.5, sandColor);
    sandGrad.addColorStop(1, sandDarkColor);

    ctx.fillStyle = sandGrad;
    ctx.fill();

    // Sand dune crest highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw pebbles
    for (const p of this.pebbles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 4;
      ctx.fill();

      // Specular highlight on pebble top
      ctx.beginPath();
      ctx.ellipse(-p.rx * 0.25, -p.ry * 0.3, p.rx * 0.45, p.ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  public drawWaterSurface(ctx: CanvasRenderingContext2D, width: number, time: number): void {
    const surfaceY = 60;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, surfaceY);

    const waveSteps = Math.floor(width / 20);
    for (let i = 0; i <= waveSteps; i++) {
      const x = (i / waveSteps) * width;
      const wave = Math.sin(time * 2.2 + i * 0.45) * 4.0 + Math.cos(time * 1.4 + i * 0.2) * 2.0;
      ctx.lineTo(x, surfaceY + wave);
    }

    ctx.lineTo(width, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();

    // Sky / Air above water surface
    const airGrad = ctx.createLinearGradient(0, 0, 0, surfaceY);
    airGrad.addColorStop(0, '#020712');
    airGrad.addColorStop(0.8, '#041226');
    airGrad.addColorStop(1, 'rgba(3, 18, 38, 0.7)');

    ctx.fillStyle = airGrad;
    ctx.fill();

    // Shimmering surface waterline
    ctx.beginPath();
    for (let i = 0; i <= waveSteps; i++) {
      const x = (i / waveSteps) * width;
      const wave = Math.sin(time * 2.2 + i * 0.45) * 4.0 + Math.cos(time * 1.4 + i * 0.2) * 2.0;
      if (i === 0) ctx.moveTo(x, surfaceY + wave);
      else ctx.lineTo(x, surfaceY + wave);
    }
    ctx.strokeStyle = 'rgba(180, 240, 255, 0.75)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.restore();
  }

  public drawBackgroundPlants(
    ctx: CanvasRenderingContext2D,
    time: number,
    fishPositions: Vector2D[]
  ): void {
    for (const plant of this.backgroundPlants) {
      plant.draw(ctx, time, fishPositions);
    }
  }

  public drawForegroundPlants(
    ctx: CanvasRenderingContext2D,
    time: number,
    fishPositions: Vector2D[]
  ): void {
    for (const plant of this.foregroundPlants) {
      plant.draw(ctx, time, fishPositions);
    }
  }
}
