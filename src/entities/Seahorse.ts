import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class Seahorse {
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

  public finFlutter: number = 0;
  public tailCurlPhase: number = Math.random() * Math.PI * 2;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'seahorse_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Coral (Seahorse)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.35, (Math.random() - 0.5) * 0.2);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.16);
    this.finFlutter += delta * 24.0; // Rapid ~20Hz fluttering fin
    this.tailCurlPhase += delta * 1.5;

    // Food seeking & eating
    if (foods && foods.length > 0) {
      let closestFood: FoodPellet | null = null;
      let minDist = 100 * this.scale;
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
        this.vel.x += Math.sign(dx) * 0.025 * delta * 60;
        this.vel.y += Math.sign(dy) * 0.025 * delta * 60;
        if (minDist < 20 * this.scale) {
          closestFood.eaten = true;
          this.eatFood();
        }
      }
    }

    // Upright hover drift with small sinusoidal bobbing
    const bob = Math.sin(this.tailCurlPhase) * 0.2;
    this.vel.y += bob * 0.1;
    this.vel.mult(0.97);

    // Prefer bottom-half depth near plants
    if (this.pos.y < h * 0.45) this.vel.y += 0.03;
    if (this.pos.y > h - 85) this.vel.y -= 0.03;

    const pad = 80 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.03 * delta * 60;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.03 * delta * 60;
    }

    this.vel.limit(0.75);

    this.pos.add(this.vel);

    // Hard boundary clamping & deflection
    const minX = 35 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.2, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.2, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
    }

    if (this.pos.y < 90) {
      this.pos.y = 90;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 75) {
      this.pos.y = h - 75;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.15) this.targetFacing = 1;
    else if (this.vel.x < -0.15) this.targetFacing = -1;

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

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
    const shadowAlpha = 0.32 * heightFactor;
    const shadowW = 24 * this.scale * (0.6 + heightFactor * 0.4);
    const shadowH = shadowW * 0.4;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 12);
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

    // 1. Rapidly Fluttering Dorsal Fin on Back
    const flutterWave = Math.sin(this.finFlutter) * 4;
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.quadraticCurveTo(-14 + flutterWave, 0, -6, 8);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 224, 130, 0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 2. Translucent Fluttering Neck Pectoral Fin (Ear Fin)
    const pecFlutter = Math.sin(this.finFlutter * 1.3) * 3;
    ctx.beginPath();
    ctx.moveTo(-2, -18);
    ctx.quadraticCurveTo(-7 + pecFlutter, -22, -4, -14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 240, 180, 0.7)';
    ctx.fill();

    // 3. Upright Body & Curled Prehensile Tail
    ctx.beginPath();
    // Multi-Point Coronet Crown
    ctx.moveTo(-2, -26);
    ctx.lineTo(-1, -31);
    ctx.lineTo(1, -27);
    ctx.lineTo(3, -33);
    ctx.lineTo(5, -28);
    // Tubular Snout
    ctx.lineTo(13, -25);
    ctx.lineTo(15, -22);
    ctx.lineTo(6, -21);
    // Puffed Chest
    ctx.quadraticCurveTo(11, -9, 8, 3);
    // Tapering to Tail
    ctx.quadraticCurveTo(4, 14, 0, 20);
    // Spiral Curl Tail
    const curl = Math.sin(this.tailCurlPhase) * 2;
    ctx.bezierCurveTo(-6, 26, -10 + curl, 28, -6, 32);
    ctx.bezierCurveTo(-2, 34, 2, 30, -2, 26);
    // Back Ridge with subtle dorsal tubercles
    ctx.quadraticCurveTo(-6, 12, -6, -2);
    ctx.quadraticCurveTo(-8, -16, -2, -26);
    ctx.closePath();

    const seahorseGrad = ctx.createLinearGradient(0, -32, 0, 32);
    seahorseGrad.addColorStop(0, '#ff7043');
    seahorseGrad.addColorStop(0.5, '#ffa726');
    seahorseGrad.addColorStop(1, '#ffca28');

    ctx.fillStyle = seahorseGrad;
    ctx.fill();
    ctx.strokeStyle = '#bf360c';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Segmented ring ridges along body with armor tubercles
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    for (let y = -14; y <= 16; y += 5) {
      ctx.beginPath();
      ctx.moveTo(-4, y);
      ctx.lineTo(6, y);
      ctx.stroke();

      // Ridge tubercles
      ctx.beginPath();
      ctx.arc(-5, y, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe082';
      ctx.fill();
    }

    // Eye
    ctx.beginPath();
    ctx.arc(2, -24, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(1.5, -24.5, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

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
