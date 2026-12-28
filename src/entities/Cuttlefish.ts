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
    const dtScale = delta * 60;
    this.jetTimer += delta;
    if (this.jetTimer > 2.0) {
      this.jetTimer = 0;
      this.vel.x += this.facing * 0.4;
    }
    this.vel.mult(Math.pow(0.975, dtScale));

    // Hover bounds
    if (this.pos.y < 120) this.vel.y += 0.04 * dtScale;
    if (this.pos.y > h - 110) this.vel.y -= 0.04 * dtScale;

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * dtScale;
    }

    this.vel.limit(1.2);

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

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

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 42 * this.scale, tankHeight, 0.32, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    // 1. Filled Translucent Undulating Mantle Skirt Fin
    ctx.save();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(11, side * 9);
      const steps = 12;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = 11 - t * 50;
        const wave = Math.sin(this.skirtPhase + s * 0.75) * 3.0;
        const y = side * (11.5 + Math.sin(t * Math.PI) * 5.2 + wave);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(-39, side * 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(138, 206, 214, 0.30)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 224, 232, 0.56)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.restore();

    // 2. Sculpted Shield Mantle Body
    ctx.beginPath();
    ctx.moveTo(15, -9);
    ctx.bezierCurveTo(6, -15.5, -22, -14.5, -40, 0);
    ctx.bezierCurveTo(-22, 14.5, 6, 15.5, 15, 9);
    ctx.closePath();

    const mantleGrad = ctx.createLinearGradient(-40, 0, 15, 0);
    mantleGrad.addColorStop(0, '#362735');
    mantleGrad.addColorStop(0.55, '#593e56');
    mantleGrad.addColorStop(1, '#78556c');
    ctx.fillStyle = mantleGrad;
    ctx.fill();

    // 3. Clipped Chromatophore Ripple Bands & Dorsal Sheen
    ctx.save();
    ctx.clip();
    for (let b = 0; b < 5; b++) {
      const bx = -33 + b * 10.5 + Math.sin(this.colorShiftPhase + b) * 2.2;
      ctx.beginPath();
      ctx.moveTo(bx, -13);
      ctx.quadraticCurveTo(bx + 4.5, 0, bx, 13);
      const pulse = 0.24 + 0.26 * Math.sin(this.colorShiftPhase * 1.4 + b * 1.1);
      ctx.strokeStyle = b % 2 === 0 ? `rgba(208, 182, 118, ${pulse})` : `rgba(116, 186, 198, ${pulse})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 244, 232, 0.14)';
    ctx.beginPath();
    ctx.ellipse(-10, -6.5, 18, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Sculpted Head & Draped Feeding Arms
    const armWave = Math.sin(this.skirtPhase * 0.7) * 2.2;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.strokeStyle = i === 0 ? '#5c4158' : '#4a3347';
      ctx.lineWidth = i === 0 ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.moveTo(20, i * 2.6);
      ctx.quadraticCurveTo(29, i * 2.8 + armWave * 0.6, 36 + (i === 0 ? 3 : 0), i * 1.8 + armWave);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(17, 0, 8.5, 8.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#533b4f';
    ctx.fill();

    // 5. Large Expressive Eye with Amber-Gold Iris & W-shaped Pupil
    ctx.fillStyle = 'rgba(32, 20, 30, 0.5)';
    ctx.beginPath();
    ctx.arc(19, -4.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(19, -4.5, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#c8aa58';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(16.8, -4.5);
    ctx.lineTo(17.9, -3.4);
    ctx.lineTo(19, -5.6);
    ctx.lineTo(20.1, -3.4);
    ctx.lineTo(21.2, -4.5);
    ctx.strokeStyle = '#0c0c0e';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(17.8, -5.8, 0.85, 0, Math.PI * 2);
    ctx.fill();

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
