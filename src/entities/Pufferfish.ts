import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  update3DTurning,
  drawCreatureShadow
} from './EntityUtils.ts';

export class Pufferfish {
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

  // Interactive Inflation State!
  public isPuffed: boolean = false;
  public puffAmount: number = 0; // 0 = normal, 1 = fully inflated sphere!
  public puffTimer: number = 0;

  public finPhase: number = Math.random() * 10;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'puffer_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Puff (Pufferfish)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.7, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.2);
    this.finPhase += delta * (this.isPuffed ? 18.0 : 10.0);

    // Food seeking & eating (when not puffed)
    if (!this.isPuffed) {
      seekAndEatFood(
        this.pos,
        this.vel,
        foods,
        130 * this.scale,
        24 * this.scale,
        delta,
        0.045,
        0.035,
        () => this.eatFood()
      );
    }

    // Inflation / Deflation physics
    if (this.isPuffed) {
      this.puffTimer -= delta;
      this.puffAmount = Math.min(1.0, this.puffAmount + delta * 3.5); // Rapid puff!
      if (this.puffTimer <= 0) {
        this.isPuffed = false;
        soundManager.playBubblePop();
      }
    } else {
      this.puffAmount = Math.max(0, this.puffAmount - delta * 1.5); // Slow gentle deflation
    }

    // Gentle clumsy swimming
    const maxSpd = this.isPuffed ? 0.4 : 1.2;
    this.vel.limit(maxSpd);
    this.vel.mult(0.98);

    // Water boundaries
    const pad = 90 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.2;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.2;
    }

    if (this.pos.y < 100) this.vel.y += 0.08;
    if (this.pos.y > h - 110) this.vel.y -= 0.08;

    this.pos.add(this.vel);

    // Hard boundary clamping & deflection
    const minX = 45 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.25, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.25, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
    }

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

  public startle(): void {
    if (!this.isPuffed) {
      this.isPuffed = true;
      this.puffTimer = 3.5; // Stay puffed for 3.5s
      this.mood = 'startled';
      soundManager.playBubblePop();
    }
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const currentR = (30 + this.puffAmount * 18) * this.scale;
    return isPointInRadius(x, y, this.pos.x, this.pos.y, currentR, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const baseW = (32 + this.puffAmount * 16) * this.scale;
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, baseW, tankHeight, 0.36, 10);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    const p = this.puffAmount;
    const bodyW = 30 + p * 16;
    const bodyH = 18 + p * 26;

    // 1. Fluttering Tiny Tail & Posterior Finlets
    ctx.save();
    ctx.translate(-bodyW * 0.85, 0);
    const tailWiggle = Math.sin(this.finPhase) * 0.3;
    ctx.rotate(tailWiggle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-11, -7, -16, -3);
    ctx.quadraticCurveTo(-12, 0, -16, 3);
    ctx.quadraticCurveTo(-11, 7, 0, 0);
    ctx.fillStyle = 'rgba(218, 200, 165, 0.72)';
    ctx.fill();
    ctx.restore();

    const finWave = Math.sin(this.finPhase * 1.4) * 0.28;
    ctx.save();
    ctx.translate(-bodyW * 0.62, -bodyH * 0.62);
    ctx.rotate(-0.35 + finWave);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 4.2, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(218, 200, 165, 0.55)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(-bodyW * 0.62, bodyH * 0.62);
    ctx.rotate(0.35 - finWave);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 4.2, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(218, 200, 165, 0.55)';
    ctx.fill();
    ctx.restore();

    // 2. Main Pufferfish Body (natural sandy mottled cream & olive-brown)
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);

    const puffGrad = ctx.createRadialGradient(-4, -8, 2, 0, 0, bodyW * 1.05);
    puffGrad.addColorStop(0, '#dbd0b8');
    puffGrad.addColorStop(0.55, '#b8a484');
    puffGrad.addColorStop(1, '#6e5e48');
    ctx.fillStyle = puffGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 46, 36, 0.35)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 3. Soft Spines (erect only when puffed!)
    if (p > 0.05) {
      ctx.strokeStyle = 'rgba(72, 60, 48, 0.72)';
      ctx.lineWidth = 1.4;
      const spineCount = 18;
      for (let s = 0; s < spineCount; s++) {
        const angle = (s / spineCount) * Math.PI * 2;
        const sx = Math.cos(angle) * bodyW * 0.96;
        const sy = Math.sin(angle) * bodyH * 0.96;
        const spineLen = p * 11;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(angle) * spineLen, sy + Math.sin(angle) * spineLen);
        ctx.stroke();
      }
    }

    // 4. Subtle Mottled Freckles
    ctx.fillStyle = 'rgba(66, 52, 38, 0.52)';
    const spotCoords = [
      { x: -13, y: -5, r: 2.6 }, { x: -7, y: 5, r: 2.1 }, { x: -1, y: -9, r: 2.8 },
      { x: 7, y: 2, r: 2.0 }, { x: 12, y: -7, r: 2.2 }, { x: -16, y: 2, r: 2.3 }
    ];
    for (const sp of spotCoords) {
      ctx.beginPath();
      ctx.ellipse(sp.x * (1 + p * 0.38), sp.y * (1 + p * 0.38), sp.r * 1.15, sp.r * 0.85, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Soft Natural Eye
    const eyeX = bodyW * 0.48;
    const eyeY = -bodyH * 0.22;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = '#c4a86e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX + 0.3, eyeY, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#0f1215';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX - 0.9, eyeY - 1.0, 0.9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fill();

    // 6. Cute Beak Mouth
    ctx.beginPath();
    ctx.arc(bodyW * 0.95, 1, 3.0, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.strokeStyle = '#d84315';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 7. Rapid Fluttering Pectoral Fin
    ctx.save();
    ctx.translate(2, 6);
    ctx.rotate(Math.sin(this.finPhase * 1.5) * 0.4);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, bodyW + 12);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -bodyH - 12, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
