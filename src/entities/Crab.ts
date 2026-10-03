import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class HermitCrab {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2; // Always on bottom sand bed foreground

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public legPhase: number = 0;
  public clawPinch: number = 0;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'crab_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Pinchy (Hermit Crab)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0.4, 0);
  }

  public update(delta: number, w: number, h: number, foods: FoodPellet[]): void {
    const sandTop = h - 48;
    this.pos.y = sandTop; // Walk directly on sand floor

    // Check for nearby sunken food on floor
    let targetFood: FoodPellet | null = null;
    let minDist = 220;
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
      this.vel.x = dir * 0.7;

      if (Math.abs(targetFood.x - this.pos.x) < 14) {
        targetFood.eaten = true;
        this.eatFood();
      }
    } else {
      // Natural intermittent scuttling
      this.walkTimer -= delta;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.4;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.3 + Math.random() * 0.5);
          this.walkTimer = 2.0 + Math.random() * 3.0;
        } else {
          this.vel.x = 0;
          this.walkTimer = 1.5 + Math.random() * 2.5;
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
      this.legPhase += delta * 12.0;
      this.clawPinch = Math.sin(this.legPhase * 0.5) * 0.3;
    }

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const r = 28 * this.scale + tolerance;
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
    const shadowW = 26 * this.scale;
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
    grad.addColorStop(0, 'rgba(10, 20, 30, 0.45)');
    grad.addColorStop(0.5, 'rgba(10, 20, 30, 0.2)');
    grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, 7 * this.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Walking Legs
    ctx.strokeStyle = '#ff6d00';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let l = 0; l < 3; l++) {
      const legWave = Math.sin(this.legPhase + l * 1.5) * 5;
      const lx = 4 - l * 8;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + 8, 8 + legWave);
      ctx.lineTo(lx + 12, 12);
      ctx.stroke();
    }

    // 2. Spiral Conch Shell on Back
    ctx.save();
    ctx.translate(-10, -8);
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 12, -0.2, 0, Math.PI * 2);
    const shellGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 14);
    shellGrad.addColorStop(0, '#d7ccc8');
    shellGrad.addColorStop(0.6, '#a1887f');
    shellGrad.addColorStop(1, '#5d4037');
    ctx.fillStyle = shellGrad;
    ctx.fill();
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Spiral swirl line
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();

    // 3. Crab Body (Thorax)
    ctx.beginPath();
    ctx.ellipse(6, 0, 8, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e65100';
    ctx.fill();

    // 4. Stalk Eyes
    ctx.strokeStyle = '#ff6d00';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(13, -8);
    ctx.moveTo(6, -2);
    ctx.lineTo(9, -8);
    ctx.stroke();

    ctx.fillStyle = '#080808';
    ctx.beginPath();
    ctx.arc(13, -8, 1.8, 0, Math.PI * 2);
    ctx.arc(9, -8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlight on eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(12.5, -8.5, 0.6, 0, Math.PI * 2);
    ctx.arc(8.5, -8.5, 0.6, 0, Math.PI * 2);
    ctx.fill();

    // 5. Pincers / Claws
    ctx.save();
    ctx.translate(14, 2);
    ctx.rotate(this.clawPinch);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(8, -6, 14, -2);
    ctx.quadraticCurveTo(8, 2, 0, 0);
    ctx.fillStyle = '#d50000';
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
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
