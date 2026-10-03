import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class Pufferfish {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 85;
  public mood: FishMood = 'happy';

  // Interactive Inflation State!
  public isPuffed: boolean = false;
  public puffAmount: number = 0; // 0 = normal, 1 = fully inflated sphere!
  public puffTimer: number = 0;

  public finPhase: number = Math.random() * 10;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'puffer_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Puff (Pufferfish)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.7, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.2);
    this.finPhase += delta * (this.isPuffed ? 18.0 : 10.0);

    // Food seeking & eating (when not puffed)
    if (foods && foods.length > 0 && !this.isPuffed) {
      let closestFood: FoodPellet | null = null;
      let minDist = 130 * this.scale;
      for (const food of foods) {
        if (!food.eaten) {
          const d = Math.hypot(food.x - this.pos.x, food.y - this.pos.y);
          if (d < minDist) {
            minDist = d;
            closestFood = food;
          }
        }
      }

      if (closestFood) {
        const dx = closestFood.x - this.pos.x;
        const dy = closestFood.y - this.pos.y;
        this.vel.x += Math.sign(dx) * 0.045 * delta * 60;
        this.vel.y += Math.sign(dy) * 0.035 * delta * 60;
        if (minDist < 24 * this.scale) {
          closestFood.eaten = true;
          this.eatFood();
        }
      }
    }

    // Inflation / Deflation physics
    if (this.isPuffed) {
      this.puffTimer -= delta;
      this.puffAmount = Math.min(1.0, this.puffAmount + delta * 3.5); // Rapid puff!
      if (this.puffTimer <= 0) {
        this.isPuffed = false;
        soundManager.playBubblePop();
      }
    } else {
      this.puffAmount = Math.max(0, this.puffAmount - delta * 1.5); // Slow gentle deflation
    }

    // Gentle clumsy swimming
    const maxSpd = this.isPuffed ? 0.4 : 1.2;
    this.vel.limit(maxSpd);
    this.vel.mult(0.98);

    // Water boundaries
    const pad = 90 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.2;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.2;
    }

    if (this.pos.y < 100) this.vel.y += 0.08;
    if (this.pos.y > h - 110) this.vel.y -= 0.08;

    this.pos.add(this.vel);

    // Hard boundary clamping & deflection
    const minX = 45 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.25, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.25, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
    }

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 90) {
      this.pos.y = h - 90;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.2) this.targetFacing = 1;
    else if (this.vel.x < -0.2) this.targetFacing = -1;

    const turnSpeed = 4.0;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public startle(): void {
    if (!this.isPuffed) {
      this.isPuffed = true;
      this.puffTimer = 3.5; // Stay puffed for 3.5s
      this.mood = 'startled';
      soundManager.playBubblePop();
    }
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const currentR = (30 + this.puffAmount * 18) * this.scale + tolerance;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= currentR;
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
    const shadowAlpha = 0.38 * heightFactor;
    const baseW = (32 + this.puffAmount * 16) * this.scale;
    const shadowW = baseW * (0.6 + heightFactor * 0.4);
    const shadowH = shadowW * 0.36;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 10);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
    grad.addColorStop(0, `rgba(15, 25, 35, ${shadowAlpha})`);
    grad.addColorStop(0.5, `rgba(15, 25, 35, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, 'rgba(15, 25, 35, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX * this.scale, this.scale);

    const p = this.puffAmount;
    const bodyW = 34 + p * 16;
    const bodyH = 20 + p * 30;

    // 1. Fluttering Tiny Tail & Posterior Finlets
    ctx.save();
    ctx.translate(-bodyW * 0.85, 0);
    const tailWiggle = Math.sin(this.finPhase) * 0.35;
    ctx.rotate(tailWiggle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-12, -8, -18, -4);
    ctx.quadraticCurveTo(-14, 0, -18, 4);
    ctx.quadraticCurveTo(-12, 8, 0, 0);
    ctx.fillStyle = '#ffcc80';
    ctx.fill();
    ctx.restore();

    // Small posterior dorsal and anal fins
    const finWave = Math.sin(this.finPhase * 1.4) * 0.3;
    ctx.save();
    ctx.translate(-bodyW * 0.65, -bodyH * 0.65);
    ctx.rotate(-0.35 + finWave);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 5, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 204, 128, 0.8)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(-bodyW * 0.65, bodyH * 0.65);
    ctx.rotate(0.35 - finWave);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 5, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 204, 128, 0.8)';
    ctx.fill();
    ctx.restore();

    // 2. Main Pufferfish Body (Transforms from oval into round ball)
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);

    const puffGrad = ctx.createRadialGradient(-4, -6, 2, 0, 0, bodyH);
    puffGrad.addColorStop(0, '#fff8e1');
    puffGrad.addColorStop(0.5, '#ffe082');
    puffGrad.addColorStop(1, '#a1887f');
    ctx.fillStyle = puffGrad;
    ctx.fill();
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Spines (Flat when resting, erect radiating needles when puffed!)
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 1.8;
    const spineCount = 20;
    for (let s = 0; s < spineCount; s++) {
      const angle = (s / spineCount) * Math.PI * 2;
      const sx = Math.cos(angle) * bodyW;
      const sy = Math.sin(angle) * bodyH;
      const spineLen = Math.max(3, p * 12);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(angle) * spineLen, sy + Math.sin(angle) * spineLen);
      ctx.stroke();

      // Sharp white tip on erect spines
      if (p > 0.2) {
        ctx.beginPath();
        ctx.arc(sx + Math.cos(angle) * spineLen, sy + Math.sin(angle) * spineLen, 0.9, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }

    // 4. Characteristic Dark Freckle Spots
    ctx.fillStyle = '#4e342e';
    const spotCoords = [
      { x: -14, y: -6 }, { x: -8, y: 8 }, { x: -2, y: -12 },
      { x: 8, y: 4 }, { x: 14, y: -8 }, { x: -18, y: 2 }
    ];
    for (const sp of spotCoords) {
      ctx.beginPath();
      ctx.arc(sp.x * (1 + p * 0.4), sp.y * (1 + p * 0.4), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Large Puppy-Dog Eyes
    const eyeX = bodyW * 0.45;
    const eyeY = -bodyH * 0.25;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 5.0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX + 0.5, eyeY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX - 1.2, eyeY - 1.2, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 6. Cute Beak Mouth
    ctx.beginPath();
    ctx.arc(bodyW * 0.95, 1, 3.0, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.strokeStyle = '#d84315';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 7. Rapid Fluttering Pectoral Fin
    ctx.save();
    ctx.translate(2, 6);
    ctx.rotate(Math.sin(this.finPhase * 1.5) * 0.4);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, bodyW + 12, 0, Math.PI * 2);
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
