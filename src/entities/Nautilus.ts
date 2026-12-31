import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  clampBoundaryX,
  update3DTurning,
  drawCreatureShadow
} from './EntityUtils.ts';

/**
 * Chambered Nautilus (Nautilus pompilius):
 * Golden-amber flame-striped logarithmic spiral shell, speckled protective hood,
 * iconic pinhole camera eye, and dozens of slender waving cirri tentacles.
 */
export class Nautilus {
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
  public hunger: number = 88;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  public cirriPhase: number = Math.random() * Math.PI * 2;
  private jetTimer: number = Math.random() * 2.5;
  private bobPhase: number = Math.random() * Math.PI * 2;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'nautilus_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.9 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.35, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    const dtScale = dt * 60;
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.14);
    this.cirriPhase += dt * 2.2;
    this.bobPhase += dt * 1.1;

    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      130 * this.scale,
      28 * this.scale,
      dt,
      0.03,
      0.025,
      () => this.eatFood()
    );

    // Gentle rhythmic hyponome jet propulsion
    this.jetTimer -= dt;
    if (this.jetTimer <= 0) {
      this.jetTimer = 2.0 + Math.random() * 1.8;
      this.vel.x += this.targetFacing * 0.22;
      this.vel.y += (Math.random() - 0.5) * 0.14;
    }

    const floorY = h - Math.max(178, h * 0.25);
    if (this.pos.y < h * 0.24) this.vel.y += 0.02 * dtScale;
    if (this.pos.y > floorY - 22) this.vel.y -= 0.025 * dtScale;

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.04 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.04 * dtScale;
    }

    this.vel.limit(0.9);
    this.vel.mult(Math.pow(0.982, dtScale));

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += (this.vel.y + Math.sin(this.bobPhase) * 0.06) * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= dt;
    const hit = clampBoundaryX(this.pos, this.vel, w, 58 * this.scale, 0.22, (t) => { this.turnLockTimer = t; }, 1.1);
    if (hit !== 0) this.targetFacing = hit;

    this.pos.y = Math.max(84, Math.min(floorY, this.pos.y));

    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.2 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 1.0;
      } else if (this.vel.x < -0.2 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 1.0;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, dt, 3.0);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 34 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 28);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 38 * this.scale, tankHeight, 0.34, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.3 + 0.7 * Math.pow(absTurn, 0.75);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);
    ctx.rotate(Math.sin(this.bobPhase) * 0.06);

    // 1. Slender waving cirri tentacles streaming out beneath the hood
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const f = i / 11;
      const spreadY = -3 + f * 15;
      const len = 18 + Math.sin(f * Math.PI) * 14;
      const wave = Math.sin(this.cirriPhase + i * 0.65) * (2.6 + f * 1.4);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(224, 206, 178, 0.85)' : 'rgba(182, 134, 98, 0.78)';
      ctx.lineWidth = i % 3 === 0 ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.moveTo(10, spreadY);
      ctx.quadraticCurveTo(10 + len * 0.55, spreadY + wave, 10 + len, spreadY + 2 + wave * 1.3);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Sculpted Chambered Spiral Shell with flame stripes & dark umbilicus
    const traceShell = () => {
      ctx.beginPath();
      ctx.moveTo(14, 16);
      ctx.bezierCurveTo(-18, 28, -32, 0, -24, -18);
      ctx.bezierCurveTo(-16, -32, 12, -32, 22, -12);
      ctx.bezierCurveTo(26, -2, 24, 10, 14, 16);
      ctx.closePath();
    };

    traceShell();
    const shellGrad = ctx.createRadialGradient(-4, -8, 4, -2, -2, 30);
    shellGrad.addColorStop(0, '#f2e8d4');
    shellGrad.addColorStop(0.55, '#dfd0b4');
    shellGrad.addColorStop(0.88, '#c2ad8a');
    shellGrad.addColorStop(1, '#7d6245');
    ctx.fillStyle = shellGrad;
    ctx.fill();

    // Clipped tiger-stripe reddish-brown flame bands radiating from umbilicus
    ctx.save();
    traceShell();
    ctx.clip();
    ctx.strokeStyle = 'rgba(150, 78, 44, 0.78)';
    ctx.lineCap = 'round';
    for (let s = 0; s < 11; s++) {
      const a = -Math.PI * 0.1 + (s / 11) * Math.PI * 1.75;
      ctx.lineWidth = 3.2 - (s % 2) * 1.0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
      ctx.quadraticCurveTo(
        Math.cos(a - 0.25) * 18,
        Math.sin(a - 0.25) * 18,
        Math.cos(a - 0.08) * 32,
        Math.sin(a - 0.08) * 32
      );
      ctx.stroke();
    }

    // Smooth pale pearl belly sheen along bottom curve
    const sheen = ctx.createLinearGradient(0, 4, 0, 24);
    sheen.addColorStop(0, 'rgba(248, 240, 224, 0)');
    sheen.addColorStop(1, 'rgba(255, 250, 240, 0.72)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-34, 2, 60, 24);

    // Inner logarithmic spiral seam
    ctx.strokeStyle = 'rgba(72, 42, 24, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(-1, -1, 12, Math.PI * 0.2, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = '#3d2417';
    ctx.beginPath();
    ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    traceShell();
    ctx.strokeStyle = 'rgba(72, 42, 24, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 3. Textured Protective Leathery Hood overhanging eye
    ctx.fillStyle = '#a36b47';
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.bezierCurveTo(22, -16, 26, -6, 20, -1);
    ctx.quadraticCurveTo(10, 0, 8, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(240, 224, 198, 0.45)';
    for (const sp of [{ x: 14, y: -10 }, { x: 18, y: -7 }, { x: 12, y: -6 }]) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Iconic Pinhole Camera Eye
    ctx.fillStyle = '#e8dfd0';
    ctx.beginPath();
    ctx.arc(14.5, 1.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 46, 30, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#121010';
    ctx.beginPath();
    ctx.ellipse(15.2, 1.8, 1.6, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(14.2, 0.5, 0.7, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) drawSelectionReticle(ctx, 0, 0, 36);
    if (this.heartTimer > 0) drawFloatingHeart(ctx, 0, -34, this.heartTimer, this.scale);

    ctx.restore();
  }
}
