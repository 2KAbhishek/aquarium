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
 * Leucistic Axolotl (Ambystoma mexicanum) — a 100% real neotenic freshwater salamander:
 * - Soft blush-ivory sculpted torso with translucent undulating dorsal & caudal tail fin.
 * - Six iconic feathery crimson external gill stalks (3 per side) with delicate filaments.
 * - Four tiny splayed limbs with delicate toes that paddle softly while gliding.
 * - Expressive dark glossy eyes and gentle curved smile.
 */
export class Axolotl {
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

  public swimPhase: number = Math.random() * Math.PI * 2;
  public gillPhase: number = Math.random() * Math.PI * 2;
  public heartTimer: number = 0;
  public turnLockTimer: number = 0;
  private wanderTimer: number = 1.5 + Math.random() * 2.5;
  private targetY: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'axolotl_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.94 + Math.random() * 0.16;

    this.pos = new Vector2D(x, y);
    this.targetY = y;
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.55, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.14);
    this.gillPhase += delta * 2.2;

    const speed = Math.hypot(this.vel.x, this.vel.y);
    this.swimPhase += delta * (2.6 + speed * 2.2);

    const floorY = h - Math.max(150, h * 0.22);
    const minY = Math.max(145, h * 0.36);

    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      140 * this.scale,
      26 * this.scale,
      delta,
      0.04,
      0.028,
      () => this.eatFood()
    );

    const dtScale = delta * 60;
    this.wanderTimer -= delta;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 3.0 + Math.random() * 4.5;
      this.targetY = minY + Math.random() * Math.max(40, floorY - minY);
    }

    // Gentle buoyant cruise slightly preferring the calm lower-mid water column
    this.vel.x += this.facing * 0.015 * dtScale;
    this.vel.y += (this.targetY - this.pos.y) * 0.0005 * dtScale;
    this.vel.mult(Math.pow(0.975, dtScale));

    if (this.pos.y < minY) this.vel.y += 0.03 * dtScale;
    if (this.pos.y > floorY) this.vel.y -= 0.035 * dtScale;

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * dtScale;
    }

    this.vel.limit(1.15);
    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;
    const clampedDir = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      58 * this.scale,
      0.55,
      (t) => (this.turnLockTimer = t),
      0.85
    );
    if (clampedDir !== 0) this.targetFacing = clampedDir;
    this.pos.y = Math.max(92, Math.min(h - 135, this.pos.y));

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;
    if (this.pos.x > pad + 18 && this.pos.x < w - pad - 18 && this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.85;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.85;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.2);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    const targetPitch = Math.max(-0.24, Math.min(0.24, rawPitch * 0.45));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 5);

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 42 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 28);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 52 * this.scale, tankHeight, 0.28, 8, sandY);
  }

  /**
   * Draws a single external feathery crimson gill stalk with soft fluttering filaments (fimbriae).
   */
  private drawGillStalk(
    ctx: CanvasRenderingContext2D,
    rootX: number,
    rootY: number,
    angle: number,
    length: number,
    dark: boolean,
    phaseOff: number
  ): void {
    const sway = Math.sin(this.gillPhase + phaseOff) * 0.14;
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate(angle + sway);

    const stalkCol = dark ? '#99344c' : '#d14b6a';
    const fringeCol = dark ? '#ba526c' : '#e87892';

    // Delicate lateral feathery gill filaments
    ctx.strokeStyle = fringeCol;
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const gx = -length * t;
      const fl = (3.8 - t * 1.4) * (dark ? 0.85 : 1);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx - 1.2, -fl);
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx - 1.2, fl);
      ctx.stroke();
    }

    // Tapered central crimson gill stalk
    ctx.strokeStyle = stalkCol;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-length * 0.5, -1.2, -length, 0);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws a small soft-skinned salamander limb ending in 4 delicate splayed toes.
   */
  private drawLimb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    dark: boolean
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = dark ? '#c2999c' : '#ebd0ce';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2.2, 4.5, -4.6, 8.2);
    ctx.stroke();

    // Subtle tiny splayed toes
    ctx.strokeStyle = dark ? '#ad8387' : '#e0b9b6';
    ctx.lineWidth = 1.05;
    for (const spread of [-2.4, -0.8, 0.9, 2.5]) {
      ctx.beginPath();
      ctx.moveTo(-4.6, 8.2);
      ctx.lineTo(-5.0 + spread, 10.6 + (Math.abs(spread) > 1.5 ? -0.6 : 0.4));
      ctx.stroke();
    }
    ctx.restore();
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

    const tailWave1 = Math.sin(this.swimPhase) * 4.5;
    const tailWave2 = Math.sin(this.swimPhase - 1.1) * 8.5;
    const legSwing = Math.sin(this.swimPhase * 0.7) * 0.16;

    // 1. Far-side feathery external gills & tiny tucked far limbs
    this.drawGillStalk(ctx, 18.5, -3.5, 0.35, 11.5, true, 0.2);
    this.drawGillStalk(ctx, 17.5, -0.5, 0.08, 12.5, true, 1.1);
    this.drawGillStalk(ctx, 17.0, 2.0, -0.22, 10.5, true, 2.0);
    this.drawLimb(ctx, 9, 4.5, 0.35 + legSwing, true);
    this.drawLimb(ctx, -10, 4.2, 0.42 - legSwing, true);

    // 2. Translucent undulating dorsal & caudal tail fin
    const finGrad = ctx.createLinearGradient(-44, 0, 12, 0);
    finGrad.addColorStop(0, 'rgba(245, 212, 214, 0.32)');
    finGrad.addColorStop(0.5, 'rgba(246, 224, 226, 0.56)');
    finGrad.addColorStop(1, 'rgba(244, 218, 220, 0.16)');
    ctx.fillStyle = finGrad;
    ctx.beginPath();
    ctx.moveTo(10, -6.5);
    ctx.bezierCurveTo(-10, -10.5, -28, -9.8 + tailWave1 * 0.6, -46, tailWave2);
    ctx.bezierCurveTo(-29, 9.8 + tailWave1 * 0.7, -14, 8.2, -6, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 176, 184, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 3. Soft translucent blush-ivory muscular body & gently tapering tail core
    const bodyGrad = ctx.createLinearGradient(0, -9, 0, 9);
    bodyGrad.addColorStop(0, '#f5e2e0');
    bodyGrad.addColorStop(0.45, '#f2d6d5');
    bodyGrad.addColorStop(0.85, '#e3bab9');
    bodyGrad.addColorStop(1, '#cf9ea0');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(31, 0.5);
    ctx.bezierCurveTo(28, -6.8, 20, -7.8, 12, -6.6);
    ctx.bezierCurveTo(-2, -6.0, -18, -4.6 + tailWave1 * 0.45, -41, tailWave2);
    ctx.bezierCurveTo(-18, 4.8 + tailWave1 * 0.45, -2, 6.8, 12, 6.8);
    ctx.bezierCurveTo(21, 7.6, 28.5, 6.2, 31, 0.5);
    ctx.closePath();
    ctx.fill();

    // Subtle creamy-rose belly sheen & faint costal grooves along flank
    ctx.strokeStyle = 'rgba(202, 144, 150, 0.25)';
    ctx.lineWidth = 0.9;
    for (let g = -6; g <= 8; g += 4.5) {
      ctx.beginPath();
      ctx.moveTo(g, -4.2);
      ctx.quadraticCurveTo(g - 1.2, 0, g, 4.2);
      ctx.stroke();
    }

    // Soft dorsal highlight along head and back
    ctx.fillStyle = 'rgba(255, 248, 246, 0.36)';
    ctx.beginPath();
    ctx.ellipse(4, -3.5, 18, 2.3, -0.02, 0, Math.PI * 2);
    ctx.fill();

    // Subtle pink blush dot near cheek & gill base
    ctx.fillStyle = 'rgba(232, 134, 152, 0.28)';
    ctx.beginPath();
    ctx.ellipse(19.5, 2.4, 4.2, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Near-side tiny splayed legs
    this.drawLimb(ctx, 10.5, 5.2, 0.16 - legSwing, false);
    this.drawLimb(ctx, -8.5, 4.8, 0.22 + legSwing, false);

    // 5. Iconic fluttering near-side crimson feathery external gill stalks
    this.drawGillStalk(ctx, 16.5, -4.2, 0.50, 12.8, false, 0);
    this.drawGillStalk(ctx, 15.8, -0.8, 0.16, 13.8, false, 0.9);
    this.drawGillStalk(ctx, 15.6, 2.6, -0.22, 11.4, false, 1.8);

    // 6. Cute expressive dark glossy eye & serene soft smile
    ctx.fillStyle = '#14131a';
    ctx.beginPath();
    ctx.arc(25.2, -1.6, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(24.6, -2.2, 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Tiny nostril dot
    ctx.fillStyle = 'rgba(148, 92, 98, 0.55)';
    ctx.beginPath();
    ctx.arc(29.2, -0.8, 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Iconic gentle upturned smile line
    ctx.strokeStyle = 'rgba(148, 86, 94, 0.65)';
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30.6, 1.4);
    ctx.quadraticCurveTo(26.8, 3.6, 23.2, 2.5);
    ctx.stroke();

    if (isSelected) {
      drawSelectionReticle(ctx, -4, 0, 44);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 6, -24, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
