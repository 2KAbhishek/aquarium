import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class CoralShrimp {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2;

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public antennaPhase: number = 0;
  public legPhase: number = 0;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'shrimp_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Jacques (Cleaner Shrimp)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0.4, 0);
  }

  public update(delta: number, w: number, h: number, foods: FoodPellet[]): void {
    const sandTop = h - 48;
    this.pos.y = sandTop;

    this.antennaPhase += delta * 3.5;

    // Check for nearby food on sand
    let targetFood: FoodPellet | null = null;
    let minDist = 200;
    for (const food of foods) {
      if (!food.eaten && food.y >= sandTop - 15) {
        const d = Math.abs(food.x - this.pos.x);
        if (d < minDist) {
          minDist = d;
          targetFood = food;
        }
      }
    }

    if (targetFood) {
      this.isWalking = true;
      const dir = targetFood.x > this.pos.x ? 1 : -1;
      this.targetFacing = dir;
      this.vel.x = dir * 0.75;

      if (Math.abs(targetFood.x - this.pos.x) < 14) {
        targetFood.eaten = true;
        this.eatFood();
      }
    } else {
      this.walkTimer -= delta;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.35;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.35 + Math.random() * 0.45);
          this.walkTimer = 2.0 + Math.random() * 3.0;
        } else {
          this.vel.x = 0;
          this.walkTimer = 1.8 + Math.random() * 2.5;
        }
      }
    }

    // Boundaries
    const pad = 60;
    if (this.pos.x < pad) {
      this.pos.x = pad;
      this.targetFacing = 1;
      this.vel.x = Math.abs(this.vel.x);
    } else if (this.pos.x > w - pad) {
      this.pos.x = w - pad;
      this.targetFacing = -1;
      this.vel.x = -Math.abs(this.vel.x);
    }

    if (this.isWalking) {
      this.pos.x += this.vel.x * delta * 60;
      this.legPhase += delta * 14.0;
    }

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const r = 26 * this.scale + tolerance;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= r;
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y + 6);
    const shadowW = 28 * this.scale;
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
    grad.addColorStop(0, 'rgba(10, 20, 30, 0.45)');
    grad.addColorStop(0.5, 'rgba(10, 20, 30, 0.2)');
    grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, 6 * this.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Long Sweeping White Antennae
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.2;
    for (let a = -1; a <= 1; a += 2) {
      const antennaWave = Math.sin(this.antennaPhase + a) * 12;
      ctx.beginPath();
      ctx.moveTo(14, -6);
      ctx.quadraticCurveTo(35, -28 + antennaWave, 65, -38 + antennaWave * 1.5 + a * 8);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Walking Legs
    ctx.strokeStyle = '#d50000';
    ctx.lineWidth = 1.8;
    for (let l = 0; l < 4; l++) {
      const legWave = Math.sin(this.legPhase + l * 1.4) * 4;
      const lx = 4 - l * 6;
      ctx.beginPath();
      ctx.moveTo(lx, 2);
      ctx.lineTo(lx + 4, 8 + legWave);
      ctx.lineTo(lx + 8, 12);
      ctx.stroke();
    }

    // 3. Segmented Abdomen Tail (Red & White Candy Cane Bands)
    ctx.save();
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const sx = -s * 6;
      const sy = -Math.sin((s / segs) * Math.PI * 0.7) * 4;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = s % 2 === 0 ? '#d50000' : '#ffffff';
      ctx.fill();
    }
    // Tail Fan (uropods)
    ctx.beginPath();
    ctx.moveTo(-segs * 6, -2);
    ctx.lineTo(-segs * 6 - 8, -6);
    ctx.lineTo(-segs * 6 - 10, 0);
    ctx.lineTo(-segs * 6 - 8, 6);
    ctx.closePath();
    ctx.fillStyle = '#d50000';
    ctx.fill();
    ctx.restore();

    // 4. Carapace Body
    ctx.beginPath();
    ctx.ellipse(6, -2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d50000';
    ctx.fill();

    // White saddle band across carapace
    ctx.beginPath();
    ctx.ellipse(6, -2, 4.5, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 5. Rostrum & Black Eye
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.lineTo(20, -6);
    ctx.lineTo(15, -2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(12, -5, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();

    // 6. Slender Banded Pincers (Chelipeds)
    ctx.save();
    ctx.strokeStyle = '#d50000';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(20, 2);
    ctx.lineTo(28, -2);
    ctx.stroke();

    // White band on claw
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(18, 2);
    ctx.lineTo(24, 0);
    ctx.stroke();

    // Pincer tip
    ctx.beginPath();
    ctx.moveTo(28, -2);
    ctx.lineTo(34, -4);
    ctx.moveTo(28, -2);
    ctx.lineTo(33, -1);
    ctx.strokeStyle = '#d50000';
    ctx.stroke();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.0;
      ctx.lineDashOffset = -performance.now() * 0.012;
      ctx.setLineDash([7, 5]);
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
