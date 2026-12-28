import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatGroundFood,
  drawGroundShadow
} from './EntityUtils.ts';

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

  public update(
    delta: number,
    w: number,
    h: number,
    foods: FoodPellet[],
    getSandY?: (x: number) => number
  ): void {
    const sandTop = (getSandY ? getSandY(this.pos.x) : h - 62) + 2;
    this.pos.y = sandTop;

    this.antennaPhase += delta * 2.8;

    // Check for nearby food on sand
    const groundSeek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      200,
      14,
      0.55,
      () => this.eatFood()
    );

    if (groundSeek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = groundSeek.targetFacing;
    } else {
      this.walkTimer -= delta;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.42;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.22 + Math.random() * 0.35);
          this.walkTimer = 2.2 + Math.random() * 3.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.2 + Math.random() * 3.2;
        }
      }
    }

    // Boundaries
    const pad = 74;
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
      this.pos.x += this.vel.x * delta * 52;
      this.legPhase += delta * 12.0;
    }

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 26 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 26 * this.scale, 6 * this.scale, 8);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Delicate Translucent Antennae
    ctx.save();
    ctx.strokeStyle = 'rgba(238, 235, 228, 0.56)';
    ctx.lineWidth = 0.85;
    for (let a = -1; a <= 1; a += 2) {
      const antennaWave = Math.sin(this.antennaPhase + a) * 8;
      ctx.beginPath();
      ctx.moveTo(13, -4.5);
      ctx.quadraticCurveTo(32, -22 + antennaWave, 58, -30 + antennaWave * 1.3 + a * 6);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Delicate Walking Legs & Swimmerets
    ctx.strokeStyle = '#9e3e36';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    for (let l = 0; l < 4; l++) {
      const legWave = Math.sin(this.legPhase + l * 1.4) * 2.8;
      const lx = 5 - l * 5.2;
      ctx.beginPath();
      ctx.moveTo(lx, 1.5);
      ctx.lineTo(lx + 3.2, 6.2 + legWave * 0.5);
      ctx.lineTo(lx + 6.0, 10.5);
      ctx.stroke();
    }

    // 3. Continuous Smooth Arched Shrimp Body with Clipped Crimson & Ivory Bands
    const traceShrimp = () => {
      ctx.beginPath();
      ctx.moveTo(15, -3);
      ctx.bezierCurveTo(10, -8.5, -2, -9.5, -14, -6.5);
      ctx.quadraticCurveTo(-24, -4, -30, -1);
      ctx.lineTo(-30, 2);
      ctx.quadraticCurveTo(-21, 1.5, -10, 3.2);
      ctx.quadraticCurveTo(4, 5.2, 15, 0.5);
      ctx.closePath();
    };

    traceShrimp();
    ctx.fillStyle = '#e8dfd1';
    ctx.fill();

    ctx.save();
    traceShrimp();
    ctx.clip();
    ctx.fillStyle = '#a83d33';
    for (const bx of [8, -2, -11, -20, -27]) {
      ctx.beginPath();
      ctx.ellipse(bx, -2, 3.2, 9, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 250, 242, 0.22)';
    ctx.fillRect(-32, -9, 50, 4);
    ctx.restore();

    traceShrimp();
    ctx.strokeStyle = 'rgba(84, 30, 24, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Translucent fanned tail uropods
    ctx.fillStyle = 'rgba(168, 61, 51, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-29, -0.5);
    ctx.lineTo(-38, -5.5);
    ctx.quadraticCurveTo(-39.5, 0.5, -38, 5.5);
    ctx.lineTo(-29, 2);
    ctx.closePath();
    ctx.fill();

    // 4. Rostrum & Glossy Stalked Eye
    ctx.strokeStyle = '#efe8dc';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(14, -3.2);
    ctx.lineTo(21, -5.8);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(12.2, -4.6, 1.85, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0d10';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(11.7, -5.2, 0.55, 0, Math.PI * 2);
    ctx.fill();

    // 5. Slender Banded Chelipeds (Pincers)
    ctx.save();
    ctx.strokeStyle = '#b03c32';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(9, 0.5);
    ctx.lineTo(20, 2.2);
    ctx.lineTo(28, -1.6);
    ctx.stroke();

    ctx.strokeStyle = '#f0e9dd';
    ctx.beginPath();
    ctx.moveTo(18, 1.9);
    ctx.lineTo(23.5, 0.2);
    ctx.stroke();

    ctx.strokeStyle = '#b03c32';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(28, -1.6);
    ctx.lineTo(34, -3.8);
    ctx.moveTo(28, -1.6);
    ctx.lineTo(33.5, -0.4);
    ctx.stroke();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 32);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -26, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
