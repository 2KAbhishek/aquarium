import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  drawCreatureShadow
} from './EntityUtils.ts';

/**
 * Sleek Caribbean Reef Squid with translucent pulsing torpedo mantle,
 * shimmering lateral wing fins, trailing clustered tentacles, and gentle iridescent color shifts.
 */
export class Squid {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public yaw: number = 0;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 86;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;
  public pulsePhase: number = Math.random() * Math.PI * 2;
  private jetTimer: number = Math.random() * 1.8;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'squid_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.9 + Math.random() * 0.22;

    this.pos = new Vector2D(x, y);
    const dir = Math.random() > 0.5 ? 1 : -1;
    this.facing = dir;
    this.targetFacing = dir;
    this.yaw = dir === 1 ? 0 : Math.PI;
    this.vel = new Vector2D(dir * 0.7, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.17);
    this.pulsePhase += dt * 4.5;
    if (this.heartTimer > 0) this.heartTimer -= dt;

    seekAndEatFood(this.pos, this.vel, foods, 150 * this.scale, 26 * this.scale, dt, 0.036, 0.025, () => {
      this.eatFood();
    });

    this.jetTimer -= dt;
    if (this.jetTimer <= 0) {
      this.jetTimer = 1.3 + Math.random() * 1.5;
      this.vel.x += this.targetFacing * 0.42;
      this.vel.y += (Math.random() - 0.5) * 0.22;
    }

    const dtScale = dt * 60;
    const pad = 100 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.08 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.08 * dtScale;
    }
    if (this.pos.y < 85) this.vel.y += 0.04 * dtScale;
    if (this.pos.y > h * 0.68) this.vel.y -= 0.04 * dtScale;

    this.vel.limit(1.55);
    this.vel.mult(Math.pow(0.975, dtScale));
    this.pos.x += this.vel.x * dt * 52;
    this.pos.y += this.vel.y * dt * 52;

    const targetYaw = this.targetFacing === 1 ? 0 : Math.PI;
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 3.8);
    this.facing = Math.cos(this.yaw) >= 0 ? 1 : -1;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 30 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 32 * this.scale, tankHeight, 0.26, 6, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBio: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const pitch = Math.max(-0.22, Math.min(0.22, Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.15) * 0.5));
    ctx.rotate(pitch * (this.targetFacing >= 0 ? 1 : -1));

    const turnCos = Math.cos(this.yaw);
    const sign = turnCos >= 0 ? 1 : -1;
    const eased = 0.3 + 0.7 * Math.pow(Math.abs(turnCos), 0.75);
    ctx.scale(sign * eased * this.scale, this.scale);

    // 1. Trailing sleek clustered tentacles
    const wave = Math.sin(this.pulsePhase * 0.85) * 3.2;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.strokeStyle = i === 0 ? 'rgba(182, 224, 232, 0.65)' : 'rgba(155, 200, 215, 0.52)';
      ctx.lineWidth = i === 0 ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(14, i * 2.1);
      ctx.quadraticCurveTo(28, i * 2.6 + wave, 42 + Math.abs(i) * 2, i * 2.0 - wave * 0.6);
      ctx.stroke();
    }

    // 2. Undulating lateral ribbon fin skirt along mantle
    const finWave = Math.sin(this.pulsePhase) * 2.4;
    ctx.fillStyle = isBio ? 'rgba(120, 235, 245, 0.48)' : 'rgba(138, 198, 214, 0.42)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-26, side * 1.5);
      ctx.quadraticCurveTo(-12, side * (11.5 + finWave), 6, side * 5);
      ctx.lineTo(-26, side * 1.5);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Translucent iridescent torpedo mantle
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.quadraticCurveTo(-16, -9.5, 8, -7);
    ctx.lineTo(14, -4.5);
    ctx.lineTo(14, 4.5);
    ctx.lineTo(8, 7);
    ctx.quadraticCurveTo(-16, 9.5, -30, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(-30, 0, 14, 0);
    if (isBio) {
      grad.addColorStop(0, 'rgba(95, 220, 238, 0.72)');
      grad.addColorStop(0.6, 'rgba(155, 195, 238, 0.52)');
      grad.addColorStop(1, 'rgba(205, 155, 220, 0.62)');
    } else {
      grad.addColorStop(0, 'rgba(116, 152, 168, 0.74)');
      grad.addColorStop(0.55, 'rgba(168, 206, 214, 0.62)');
      grad.addColorStop(1, 'rgba(196, 168, 158, 0.68)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle dorsal chromatophore shimmer spots
    ctx.fillStyle = 'rgba(235, 252, 255, 0.35)';
    for (const sx of [-16, -8, 0, 6]) {
      ctx.beginPath();
      ctx.ellipse(sx, -2.5, 2.2, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive squid eye
    ctx.fillStyle = '#4ea6b8';
    ctx.beginPath();
    ctx.arc(10, -2.2, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c1216';
    ctx.beginPath();
    ctx.arc(10.3, -2.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(9.5, -3.0, 0.65, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) drawSelectionReticle(ctx, -4, 0, 34);
    if (this.heartTimer > 0) drawFloatingHeart(ctx, -4, -22, this.heartTimer, this.scale);

    ctx.restore();
  }
}
