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
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      100 * this.scale,
      20 * this.scale,
      delta,
      0.025,
      0.025,
      () => this.eatFood()
    );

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
    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      35 * this.scale,
      0.2,
      () => {},
      0.8
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 90) {
      this.pos.y = 90;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 75) {
      this.pos.y = h - 75;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.15) this.targetFacing = 1;
    else if (this.vel.x < -0.15) this.targetFacing = -1;

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.0);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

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

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 24 * this.scale, tankHeight, 0.4, 12);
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
      drawSelectionReticle(ctx, 0, 0, 32);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -36, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
