import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class EagleRay {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public pitch: number = 0;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 88;
  public mood: FishMood = 'happy';

  public wingPhase: number = Math.random() * Math.PI * 2;
  public wingSpeed: number = 2.2;
  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'ray_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Aero (Eagle Ray)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 1.2, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.18);
    this.wingPhase += delta * this.wingSpeed;

    // Food seeking & eating
    if (foods && foods.length > 0) {
      let closestFood: FoodPellet | null = null;
      let minDist = 150 * this.scale;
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
        this.vel.x += Math.sign(dx) * 0.04 * delta * 60;
        this.vel.y += Math.sign(dy) * 0.03 * delta * 60;
        if (minDist < 32 * this.scale) {
          closestFood.eaten = true;
          this.eatFood();
        }
      }
    }

    // Wing flight wave propulsion
    this.vel.x += this.facing * 0.025 * delta * 60;
    this.vel.mult(0.98);

    // Hover bounds
    if (this.pos.y < 110) this.vel.y += 0.04;
    if (this.pos.y > h - 130) this.vel.y -= 0.04;

    const pad = 120 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.06 * delta * 60;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.06 * delta * 60;
    }

    this.vel.limit(1.6);

    this.pos.add(this.vel);

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    // Hard boundary clamping & deflection
    const minX = 70 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.35, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
      this.turnLockTimer = 0.9;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.35, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
      this.turnLockTimer = 0.9;
    }

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 110) {
      this.pos.y = h - 110;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    // Facing & 3D Turning with hysteresis & turn commitment
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.7;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.7;
      }
    }

    const turnSpeed = 4.5;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    this.pitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.6));

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const r = 52 * this.scale + tolerance;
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
    const shadowAlpha = 0.35 * heightFactor;
    const shadowW = 75 * this.scale * (0.6 + heightFactor * 0.4);
    const shadowH = shadowW * 0.32;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 10);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, shadowW);
    grad.addColorStop(0, `rgba(8, 16, 28, ${shadowAlpha})`);
    grad.addColorStop(0.5, `rgba(8, 16, 28, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, 'rgba(8, 16, 28, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX * this.scale, this.scale);

    const wingWave = Math.sin(this.wingPhase) * 14;

    // 1. Pelvic Fins (flanking tail base)
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-42, side * 10, 10, 5, side * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1b54';
      ctx.fill();
    }

    // 2. Long Slender Whip Tail with Base Finlet & Barb
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.quadraticCurveTo(-90, Math.sin(this.wingPhase * 0.7) * 8, -135, Math.cos(this.wingPhase * 0.7) * 12);
    ctx.strokeStyle = '#050a15';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Small dorsal finlet at tail base
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.lineTo(-49, -6);
    ctx.lineTo(-52, 0);
    ctx.closePath();
    ctx.fillStyle = '#1a237e';
    ctx.fill();

    // Venomous barb
    ctx.beginPath();
    ctx.moveTo(-53, 0);
    ctx.lineTo(-61, -3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 3. Diamond Body & Pectoral Wings
    ctx.beginPath();
    // Protruding Duckbill Rostrum
    ctx.moveTo(56, 0);
    ctx.quadraticCurveTo(46, -14, 28, -18);
    // Upper Wing Tip
    ctx.quadraticCurveTo(10, -26 + wingWave * 0.6, -10, -46 + wingWave);
    // Trailing Wing Edge to Pelvic Fin
    ctx.quadraticCurveTo(-26, -18 + wingWave * 0.3, -45, 0);
    // Lower Wing Tip
    ctx.quadraticCurveTo(-26, 18 - wingWave * 0.3, -10, 46 - wingWave);
    // Leading Wing Edge to Rostrum
    ctx.quadraticCurveTo(10, 26 - wingWave * 0.6, 28, 18);
    ctx.quadraticCurveTo(46, 14, 56, 0);
    ctx.closePath();

    const rayGrad = ctx.createRadialGradient(4, 0, 8, 0, 0, 52);
    rayGrad.addColorStop(0, '#1a237e');
    rayGrad.addColorStop(0.65, '#0d1b54');
    rayGrad.addColorStop(1, '#050c26');

    ctx.fillStyle = rayGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 4. Signature Ocellated White Spots
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.88;
    const spotOffsets = [
      { x: -5, y: -16, r: 2.3 }, { x: -14, y: -26, r: 2.1 }, { x: -22, y: -12, r: 2.4 },
      { x: 6, y: -11, r: 2.0 }, { x: -8, y: 0, r: 2.5 }, { x: -26, y: 0, r: 2.2 },
      { x: 6, y: 11, r: 2.0 }, { x: -5, y: 16, r: 2.3 }, { x: -14, y: 26, r: 2.1 }, { x: -22, y: 12, r: 2.4 },
      { x: -32, y: -6, r: 1.8 }, { x: -32, y: 6, r: 1.8 }, { x: -18, y: -34, r: 1.7 }, { x: -18, y: 34, r: 1.7 }
    ];
    for (const sp of spotOffsets) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
      // Concentric inner ring
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1b54';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
    }
    ctx.globalAlpha = 1.0;

    // 5. Cranial Ridge, Lateral Eyes & Pale Spiracles
    for (const side of [-1, 1]) {
      // Golden eye with black pupil
      const eyeX = 38;
      const eyeY = side * 10;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd54f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = '#050a15';
      ctx.fill();

      // Pale spiracle crescent slit right behind the eye
      ctx.beginPath();
      ctx.arc(eyeX - 4, eyeY, 2.0, side * 0.2, side * 0.2 + Math.PI);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Selection ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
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
