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
    ctx.strokeStyle = 'rgba(235, 232, 224, 0.52)';
    ctx.lineWidth = 0.9;
    for (let a = -1; a <= 1; a += 2) {
      const antennaWave = Math.sin(this.antennaPhase + a) * 10;
      ctx.beginPath();
      ctx.moveTo(12, -5);
      ctx.quadraticCurveTo(32, -24 + antennaWave, 58, -32 + antennaWave * 1.4 + a * 6);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Walking Legs
    ctx.strokeStyle = '#9e3e36';
    ctx.lineWidth = 1.5;
    for (let l = 0; l < 4; l++) {
      const legWave = Math.sin(this.legPhase + l * 1.4) * 3.5;
      const lx = 4 - l * 6;
      ctx.beginPath();
      ctx.moveTo(lx, 2);
      ctx.lineTo(lx + 4, 7 + legWave);
      ctx.lineTo(lx + 7, 11);
      ctx.stroke();
    }

    // 3. Segmented Abdomen Tail (Natural Russet & Ivory Bands)
    ctx.save();
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const sx = -s * 5.8;
      const sy = -Math.sin((s / segs) * Math.PI * 0.7) * 3.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.3, 5.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = s % 2 === 0 ? '#a84239' : '#e6dfd3';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-segs * 5.8, -2);
    ctx.lineTo(-segs * 5.8 - 8, -5);
    ctx.lineTo(-segs * 5.8 - 9, 0);
    ctx.lineTo(-segs * 5.8 - 8, 5);
    ctx.closePath();
    ctx.fillStyle = '#a84239';
    ctx.fill();
    ctx.restore();

    // 4. Carapace Body
    ctx.beginPath();
    ctx.ellipse(6, -2, 9.5, 5.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#a84239';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(6, -2, 4.2, 5.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e6dfd3';
    ctx.fill();

    // 5. Rostrum & Black Eye
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.lineTo(20, -6);
    ctx.lineTo(15, -2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(12, -5, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();

    // 6. Slender Banded Pincers (Chelipeds)
    ctx.save();
    ctx.strokeStyle = '#d50000';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(20, 2);
    ctx.lineTo(28, -2);
    ctx.stroke();

    // White band on claw
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(18, 2);
    ctx.lineTo(24, 0);
    ctx.stroke();

    // Pincer tip
    ctx.beginPath();
    ctx.moveTo(28, -2);
    ctx.lineTo(34, -4);
    ctx.moveTo(28, -2);
    ctx.lineTo(33, -1);
    ctx.strokeStyle = '#d50000';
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
