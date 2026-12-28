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
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      150 * this.scale,
      32 * this.scale,
      delta,
      0.04,
      0.03,
      () => this.eatFood()
    );

    // Wing flight wave propulsion
    const dtScale = delta * 60;
    this.vel.x += this.facing * 0.025 * dtScale;
    this.vel.mult(Math.pow(0.98, dtScale));

    // Hover bounds
    if (this.pos.y < 110) this.vel.y += 0.04 * dtScale;
    if (this.pos.y > h - 130) this.vel.y -= 0.04 * dtScale;

    const pad = 120 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.06 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.06 * dtScale;
    }

    this.vel.limit(1.6);

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    // Hard boundary clamping & deflection
    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      70 * this.scale,
      0.35,
      (t) => { this.turnLockTimer = t; },
      0.9
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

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

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.5);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    this.pitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.6));

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 52 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 75 * this.scale, tankHeight, 0.32, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    const wingWave = Math.sin(this.wingPhase) * 12;

    // 1. Pelvic Fins
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-42, side * 9, 9, 4.5, side * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#1f2f40';
      ctx.fill();
    }

    // 2. Long Slender Whip Tail
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.quadraticCurveTo(-88, Math.sin(this.wingPhase * 0.7) * 7, -128, Math.cos(this.wingPhase * 0.7) * 10);
    ctx.strokeStyle = 'rgba(22, 34, 46, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Small dorsal finlet at tail base
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.lineTo(-49, -5);
    ctx.lineTo(-52, 0);
    ctx.closePath();
    ctx.fillStyle = '#283d52';
    ctx.fill();

    // 3. Sculpted Diamond Body, Pectoral Wings & Rounded Eagle-Ray Duckbill Snout
    ctx.beginPath();
    ctx.moveTo(52, 0);
    ctx.bezierCurveTo(50, -9, 38, -14, 24, -16);
    ctx.quadraticCurveTo(8, -24 + wingWave * 0.6, -10, -44 + wingWave);
    ctx.quadraticCurveTo(-25, -18 + wingWave * 0.3, -44, 0);
    ctx.quadraticCurveTo(-25, 18 - wingWave * 0.3, -10, 44 - wingWave);
    ctx.quadraticCurveTo(8, 24 - wingWave * 0.6, 24, 16);
    ctx.bezierCurveTo(38, 14, 50, 9, 52, 0);
    ctx.closePath();

    const rayGrad = ctx.createRadialGradient(4, -6, 6, 0, 0, 52);
    rayGrad.addColorStop(0, '#3e5970');
    rayGrad.addColorStop(0.55, '#243647');
    rayGrad.addColorStop(1, '#14202c');

    ctx.fillStyle = rayGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 236, 246, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 4. Pearl-White Ocellated Spots
    ctx.fillStyle = 'rgba(224, 232, 236, 0.72)';
    const spotOffsets = [
      { x: -5, y: -15, r: 2.0 }, { x: -14, y: -25, r: 1.9 }, { x: -22, y: -11, r: 2.1 },
      { x: 6, y: -10, r: 1.8 }, { x: -8, y: 0, r: 2.2 }, { x: -26, y: 0, r: 1.9 },
      { x: 6, y: 10, r: 1.8 }, { x: -5, y: 15, r: 2.0 }, { x: -14, y: 25, r: 1.9 }, { x: -22, y: 11, r: 2.1 },
      { x: -31, y: -5, r: 1.5 }, { x: -31, y: 5, r: 1.5 }, { x: -18, y: -32, r: 1.4 }, { x: -18, y: 32, r: 1.4 }
    ];
    for (const sp of spotOffsets) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Natural Subtle Eyes
    for (const side of [-1, 1]) {
      const eyeX = 36;
      const eyeY = side * 9;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = '#0d141b';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeX - 0.5, eyeY - 0.5, 0.65, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fill();
    }

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 58);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -36, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
