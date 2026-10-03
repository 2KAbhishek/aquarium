import { PlantStalk, SeaAnemone, FoliageType } from '../entities/Plant.ts';
import { Vector2D } from '../physics/Vector2D.ts';

export interface Pebble {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
}

export interface SeaShell {
  x: number;
  y: number;
  scale: number;
  color: string;
}

export class DecorRenderer {
  public backgroundPlants: PlantStalk[] = [];
  public foregroundPlants: PlantStalk[] = [];
  public anemones: SeaAnemone[] = [];
  public pebbles: Pebble[] = [];
  public shells: SeaShell[] = [];
  public starfishX: number = 0;
  public starfishY: number = 0;
  private initializedForSize: { w: number; h: number } = { w: 0, h: 0 };

  public resize(width: number, height: number): void {
    if (this.initializedForSize.w === width && this.initializedForSize.h === height) return;
    this.initializedForSize = { w: width, h: height };

    this.backgroundPlants = [];
    this.foregroundPlants = [];
    this.anemones = [];
    this.pebbles = [];
    this.shells = [];

    const sandTop = height - 55;

    // 1. Distant Background Foliage (Vallisneria, Kelp, Red Rotala)
    const bgPlantCount = Math.floor(width / 65);
    const varieties: FoliageType[] = ['vallisneria', 'kelp', 'red-rotala', 'vallisneria'];
    for (let i = 0; i < bgPlantCount; i++) {
      const x = (i / bgPlantCount) * width + (Math.random() - 0.5) * 45;
      const plantH = 180 + Math.random() * 220;
      const varChoice = varieties[i % varieties.length];
      this.backgroundPlants.push(new PlantStalk(x, sandTop + 15, plantH, 'background', varChoice));
    }

    // 2. Foreground Foliage Clusters (Amazon Sword, Vallisneria)
    const fgClusters = [0.06, 0.12, 0.22, 0.76, 0.86, 0.94];
    for (const ratio of fgClusters) {
      const x = width * ratio + (Math.random() - 0.5) * 30;
      const plantH = 140 + Math.random() * 160;
      const variety: FoliageType = Math.random() > 0.4 ? 'amazon-sword' : 'vallisneria';
      this.foregroundPlants.push(new PlantStalk(x, sandTop + 30, plantH, 'foreground', variety));
    }

    // 3. Living Sea Anemones (Clownfish natural habitat!)
    this.anemones.push(new SeaAnemone(width * 0.26, sandTop + 18, 1.0));
    this.anemones.push(new SeaAnemone(width * 0.72, sandTop + 16, 0.85));

    // 4. Starfish resting on the sand
    this.starfishX = width * 0.48;
    this.starfishY = sandTop + 24;

    // 5. Decorative Pebbles
    const pebbleColors = ['#4e342e', '#6d4c41', '#8d6e63', '#a1887f', '#546e7a', '#78909c'];
    const pebbleCount = Math.floor(width / 32);
    for (let i = 0; i < pebbleCount; i++) {
      this.pebbles.push({
        x: (i / pebbleCount) * width + (Math.random() - 0.5) * 28,
        y: sandTop + 18 + Math.random() * 26,
        rx: 5 + Math.random() * 10,
        ry: 3.5 + Math.random() * 6,
        rot: (Math.random() - 0.5) * 0.9,
        color: pebbleColors[Math.floor(Math.random() * pebbleColors.length)]
      });
    }

    // 6. Sea Shells
    const shellCount = Math.floor(width / 180) + 2;
    for (let i = 0; i < shellCount; i++) {
      this.shells.push({
        x: (i / shellCount) * width + (Math.random() - 0.5) * 60,
        y: sandTop + 22 + Math.random() * 18,
        scale: 0.7 + Math.random() * 0.5,
        color: i % 2 === 0 ? '#ffccbc' : '#fff3e0'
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

    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const x = (i / steps) * width;
      const duneY = sandTop + Math.sin(i * 1.3) * 9;
      const prevX = ((i - 1) / steps) * width;
      const prevY = sandTop + Math.sin((i - 1) * 1.3) * 9;
      const cx = (prevX + x) * 0.5;
      ctx.quadraticCurveTo(cx, prevY, x, duneY);
    }

    ctx.lineTo(width, height);
    ctx.closePath();

    const sandGrad = ctx.createLinearGradient(0, sandTop, 0, height);
    sandGrad.addColorStop(0, sandColor);
    sandGrad.addColorStop(0.45, sandColor);
    sandGrad.addColorStop(1, sandDarkColor);

    ctx.fillStyle = sandGrad;
    ctx.fill();

    // Sand dune crest shimmer
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw Mangrove Driftwood Root across one side
    this.drawDriftwood(ctx, width * 0.82, sandTop + 12);

    // Draw Pebbles
    for (const p of this.pebbles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();

      // Top highlight
      ctx.beginPath();
      ctx.ellipse(-p.rx * 0.25, -p.ry * 0.3, p.rx * 0.45, p.ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fill();
      ctx.restore();
    }

    // Draw Sea Shells
    for (const sh of this.shells) {
      this.drawShell(ctx, sh.x, sh.y, sh.scale, sh.color);
    }

    // Draw Starfish
    this.drawStarfish(ctx, this.starfishX, this.starfishY);

    ctx.restore();
  }

  private drawDriftwood(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Gnarled wood root branches
    ctx.beginPath();
    ctx.moveTo(-60, 20);
    ctx.quadraticCurveTo(-20, -18, 10, -8);
    ctx.quadraticCurveTo(45, 2, 75, 24);
    ctx.quadraticCurveTo(35, 14, 0, 8);
    ctx.quadraticCurveTo(-35, 12, -60, 20);
    ctx.closePath();

    const woodGrad = ctx.createLinearGradient(-60, 0, 75, 10);
    woodGrad.addColorStop(0, '#3e2723');
    woodGrad.addColorStop(0.5, '#4e342e');
    woodGrad.addColorStop(1, '#271914');

    ctx.fillStyle = woodGrad;
    ctx.fill();
    ctx.strokeStyle = '#271914';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Java Moss patches on wood
    ctx.fillStyle = '#33691e';
    for (let m = -3; m <= 3; m++) {
      ctx.beginPath();
      ctx.arc(m * 14, -6 + Math.sin(m) * 4, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#689f38';
    for (let m = -3; m <= 3; m++) {
      ctx.beginPath();
      ctx.arc(m * 14 + 1, -8 + Math.sin(m) * 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawShell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.quadraticCurveTo(-10, -6, -4, -12);
    ctx.quadraticCurveTo(0, -14, 4, -12);
    ctx.quadraticCurveTo(10, -6, 0, 4);
    ctx.closePath();

    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 80, 60, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Shell ridges
    ctx.beginPath();
    ctx.moveTo(0, 4); ctx.lineTo(-3, -11);
    ctx.moveTo(0, 4); ctx.lineTo(0, -13);
    ctx.moveTo(0, 4); ctx.lineTo(3, -11);
    ctx.stroke();

    ctx.restore();
  }

  private drawStarfish(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);

    const rOuter = 13;
    const rInner = 5.5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.75; // slightly flattened perspective
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.fillStyle = '#ff7043';
    ctx.fill();
    ctx.strokeStyle = '#d84315';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Center jewel dot
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe082';
    ctx.fill();

    ctx.restore();
  }

  public drawWaterSurface(ctx: CanvasRenderingContext2D, width: number, time: number): void {
    const surfaceY = 60;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, surfaceY);

    const waveSteps = Math.floor(width / 22);
    for (let i = 0; i <= waveSteps; i++) {
      const x = (i / waveSteps) * width;
      const wave = Math.sin(time * 2.2 + i * 0.45) * 4.0 + Math.cos(time * 1.4 + i * 0.2) * 2.0;
      ctx.lineTo(x, surfaceY + wave);
    }

    ctx.lineTo(width, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();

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

    // Draw living Sea Anemones on rock ledges
    for (const anemone of this.anemones) {
      anemone.draw(ctx, time);
    }
  }
}
