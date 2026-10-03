import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  clampBoundaryX,
  update3DTurning,
  drawCreatureShadow
} from './EntityUtils.ts';

export class Cuttlefish {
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

  public skirtPhase: number = Math.random() * 10;
  public colorShiftPhase: number = Math.random() * 10;
  public jetTimer: number = 0;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'cuttle_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Inky (Cuttlefish)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.75, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.18);
    this.skirtPhase += delta * 6.5;
    this.colorShiftPhase += delta * 2.5;

    // Food seeking & eating
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      140 * this.scale,
      26 * this.scale,
      delta,
      0.04,
      0.03,
      () => this.eatFood()
    );

    // Rhythmic siphon pulses
    this.jetTimer += delta;
    if (this.jetTimer > 2.0) {
      this.jetTimer = 0;
      this.vel.x += this.facing * 0.4;
    }
    this.vel.mult(0.975);

    // Hover bounds
    if (this.pos.y < 120) this.vel.y += 0.04;
    if (this.pos.y > h - 110) this.vel.y -= 0.04;

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * delta * 60;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * delta * 60;
    }

    this.vel.limit(1.2);

    this.pos.add(this.vel);

    // Hard boundary clamping & deflection
    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      48 * this.scale,
      0.3,
      () => {},
      0.8
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 90) {
      this.pos.y = h - 90;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.2) this.targetFacing = 1;
    else if (this.vel.x < -0.2) this.targetFacing = -1;

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.0);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 36 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 42 * this.scale, tankHeight, 0.32, 10);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX * this.scale, this.scale);

    // 1. Undulating Mantle Skirt Fin (Top & Bottom)
    ctx.save();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(10, side * 14);
      const steps = 10;
      for (let s = 0; s <= steps; s++) {
        const x = 10 - s * 4.8;
        const wave = Math.sin(this.skirtPhase + s * 0.7) * 4.5;
        const y = side * (15 + Math.sin((s / steps) * Math.PI) * 4 + wave);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    ctx.restore();

    // 2. Shield Mantle Body
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.quadraticCurveTo(8, -16, -20, -14);
    ctx.quadraticCurveTo(-38, -6, -42, 0);
    ctx.quadraticCurveTo(-38, 6, -20, 14);
    ctx.quadraticCurveTo(8, 16, 16, 0);
    ctx.closePath();

    const mantleGrad = ctx.createLinearGradient(-42, 0, 16, 0);
    mantleGrad.addColorStop(0, '#4a148c');
    mantleGrad.addColorStop(0.5, '#7b1fa2');
    mantleGrad.addColorStop(1, '#ab47bc');
    ctx.fillStyle = mantleGrad;
    ctx.fill();

    // 3. Chromatophore Ripple Waves (Color-Shifting bands!)
    ctx.save();
    for (let b = 0; b < 4; b++) {
      const bx = -32 + b * 11 + Math.sin(this.colorShiftPhase + b) * 3;
      ctx.beginPath();
      ctx.moveTo(bx, -10);
      ctx.quadraticCurveTo(bx + 4, 0, bx, 10);
      const waveHue = (this.colorShiftPhase * 40 + b * 60) % 360;
      ctx.strokeStyle = `hsla(${waveHue}, 100%, 70%, 0.6)`;
      ctx.lineWidth = 3.0;
      ctx.stroke();
    }
    ctx.restore();

    // 4. Expressive Head & Arms
    ctx.beginPath();
    ctx.moveTo(14, -8);
    ctx.quadraticCurveTo(24, -10, 36, -2);
    ctx.lineTo(38, 0);
    ctx.lineTo(36, 2);
    ctx.quadraticCurveTo(24, 10, 14, 8);
    ctx.closePath();
    ctx.fillStyle = '#6a1b9a';
    ctx.fill();

    // 5. Large Eye with W-shaped Pupil
    ctx.beginPath();
    ctx.arc(20, -5, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffea00';
    ctx.fill();

    // W-shaped pupil
    ctx.beginPath();
    ctx.moveTo(18, -5);
    ctx.lineTo(19, -4);
    ctx.lineTo(20, -6);
    ctx.lineTo(21, -4);
    ctx.lineTo(22, -5);
    ctx.strokeStyle = '#080808';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 42);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -32, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
