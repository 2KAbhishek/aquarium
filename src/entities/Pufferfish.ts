import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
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
    this.name = nameRegistry.claim(options?.name, species.name);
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
    const dtScale = delta * 60;
    const maxSpd = this.isPuffed ? 0.4 : 1.2;
    this.vel.limit(maxSpd);
    this.vel.mult(Math.pow(0.98, dtScale));

    // Water boundaries
    const pad = 90 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.2 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.2 * dtScale;
    }

    const floorY = h - Math.max(168, h * 0.24);
    if (this.pos.y < 100) this.vel.y += 0.08 * dtScale;
    if (this.pos.y > floorY - 20) this.vel.y -= 0.08 * dtScale;

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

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
    } else if (this.pos.y > floorY) {
      this.pos.y = floorY;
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

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    const baseW = (32 + this.puffAmount * 16) * this.scale;
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, baseW, tankHeight, 0.36, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    const p = this.puffAmount;
    const breath = Math.sin(this.age * 2.8) * 0.8 * (1 - p * 0.5);
    const bodyW = 30 + p * 16 + breath * 0.45;
    const bodyH = 18 + p * 26 + breath * 0.65;

    // 1. Fluttering Tiny Tail & Scalloped Posterior Finlets
    ctx.save();
    ctx.translate(-bodyW * 0.85, 0);
    const tailWiggle = Math.sin(this.finPhase) * 0.3;
    ctx.rotate(tailWiggle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-11, -7.5, -17, -3.5);
    ctx.quadraticCurveTo(-12.5, 0, -17, 3.5);
    ctx.quadraticCurveTo(-11, 7.5, 0, 0);
    ctx.fillStyle = 'rgba(218, 200, 165, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 112, 82, 0.4)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();

    const finWave = Math.sin(this.finPhase * 1.4) * 0.28;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(-bodyW * 0.58, side * bodyH * 0.64);
      ctx.rotate(side * (-0.35 + finWave));
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-1, side * 11, 4, side * 9.5);
      ctx.quadraticCurveTo(6.5, side * 5, 3, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(222, 206, 174, 0.52)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(132, 114, 84, 0.35)';
      ctx.lineWidth = 0.65;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Main Pufferfish Body (natural sandy mottled olive-brown dorsal & pale cream belly)
    const tracePuffBody = () => {
      ctx.beginPath();
      ctx.moveTo(bodyW, 1);
      ctx.bezierCurveTo(bodyW * 0.96, -bodyH * 0.72, bodyW * 0.34, -bodyH * 1.06, -bodyW * 0.14, -bodyH * 0.96);
      ctx.bezierCurveTo(-bodyW * 0.72, -bodyH * 0.84, -bodyW * 0.98, -bodyH * 0.36, -bodyW * 0.92, 0);
      ctx.bezierCurveTo(-bodyW * 0.98, bodyH * 0.42, -bodyW * 0.68, bodyH * 0.92, -bodyW * 0.08, bodyH * 0.98);
      ctx.bezierCurveTo(bodyW * 0.46, bodyH * 1.02, bodyW * 0.96, bodyH * 0.66, bodyW, 1);
      ctx.closePath();
    };

    // 3. Tapered Conical Spines (erect only when puffed!)
    if (p > 0.05) {
      ctx.fillStyle = 'rgba(218, 206, 182, 0.78)';
      ctx.strokeStyle = 'rgba(78, 66, 52, 0.55)';
      ctx.lineWidth = 0.7;
      const spineCount = 18;
      for (let s = 0; s < spineCount; s++) {
        const angle = (s / spineCount) * Math.PI * 2;
        const bx = Math.cos(angle) * bodyW * 0.92;
        const by = Math.sin(angle) * bodyH * 0.92;
        const tx = Math.cos(angle) * (bodyW * 0.92 + p * 11);
        const ty = Math.sin(angle) * (bodyH * 0.92 + p * 11);
        const px = -Math.sin(angle) * 2.1;
        const py = Math.cos(angle) * 2.1;
        ctx.beginPath();
        ctx.moveTo(bx + px, by + py);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx - px, by - py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    tracePuffBody();
    const puffGrad = ctx.createLinearGradient(0, -bodyH, 0, bodyH);
    puffGrad.addColorStop(0, '#827158');
    puffGrad.addColorStop(0.45, '#b8a586');
    puffGrad.addColorStop(0.76, '#dcd2bd');
    puffGrad.addColorStop(1, '#ede6d6');
    ctx.fillStyle = puffGrad;
    ctx.fill();

    // 4. Subtle Clipped Mottled Freckles & Dorsal Spots
    ctx.save();
    tracePuffBody();
    ctx.clip();
    ctx.fillStyle = 'rgba(62, 48, 36, 0.44)';
    const spotCoords = [
      { x: -16, y: -6, r: 2.8 }, { x: -8, y: -11, r: 3.1 }, { x: 2, y: -9, r: 2.6 },
      { x: 11, y: -7, r: 2.2 }, { x: -4, y: -2, r: 2.9 }, { x: 7, y: 1, r: 2.2 },
      { x: -14, y: 3, r: 2.3 }, { x: -21, y: 1, r: 2.0 }, { x: 16, y: -2, r: 1.7 }
    ];
    for (const sp of spotCoords) {
      ctx.beginPath();
      ctx.ellipse(sp.x * (1 + p * 0.36), sp.y * (1 + p * 0.36), sp.r * 1.25, sp.r * 0.85, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    tracePuffBody();
    ctx.strokeStyle = 'rgba(56, 46, 36, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 5. Realistic Large Puffer Eye with golden-olive iris
    const eyeX = bodyW * 0.50;
    const eyeY = -bodyH * 0.24;
    ctx.fillStyle = 'rgba(42, 34, 24, 0.42)';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = '#c4a86c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX + 0.3, eyeY, 2.35, 0, Math.PI * 2);
    ctx.fillStyle = '#0f1215';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX - 1.0, eyeY - 1.0, 0.95, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();

    // 6. Realistic Fused Beak Mouth (natural ivory-tan tooth plates)
    ctx.fillStyle = '#dfd6c2';
    ctx.beginPath();
    ctx.ellipse(bodyW * 0.94, 2.2, 2.8, 2.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 46, 36, 0.62)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.84, 2.4);
    ctx.quadraticCurveTo(bodyW * 0.93, 3.0, bodyW * 1.01, 2.0);
    ctx.stroke();

    // 7. Rapid Fluttering Translucent Pectoral Fin
    ctx.save();
    ctx.translate(bodyW * 0.14, bodyH * 0.22);
    ctx.rotate(Math.sin(this.finPhase * 1.5) * 0.36);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, 8, -11, 4.5);
    ctx.quadraticCurveTo(-7, -1, 0, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(232, 224, 205, 0.52)';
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
