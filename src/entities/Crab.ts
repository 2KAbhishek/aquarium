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

export class HermitCrab {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2; // Always on bottom sand bed foreground

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public legPhase: number = 0;
  public clawPinch: number = 0;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'crab_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Pinchy (Hermit Crab)';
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
    this.pos.y = sandTop; // Walk directly on curved sand dune floor

    // Check for nearby sunken food on floor
    const groundSeek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      220,
      14,
      0.55,
      () => this.eatFood()
    );

    if (groundSeek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = groundSeek.targetFacing;
    } else {
      // Natural intermittent scuttling
      this.walkTimer -= delta;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.48;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.2 + Math.random() * 0.35);
          this.walkTimer = 2.2 + Math.random() * 3.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.0 + Math.random() * 3.5;
        }
      }
    }

    // Boundaries
    const pad = 68;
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
      this.legPhase += delta * 10.0;
      this.clawPinch = Math.sin(this.legPhase * 0.5) * 0.25;
    }

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 28 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 26 * this.scale, 7 * this.scale, 8);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Multi-jointed Walking Legs (natural russet & cream bands)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let l = 0; l < 3; l++) {
      const legWave = Math.sin(this.legPhase + l * 1.55) * 3.2;
      const lx = 5 - l * 5.2;
      ctx.strokeStyle = l === 1 ? '#8c3d28' : '#a84f32';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lx, 1);
      ctx.lineTo(lx + 4.5, 5.5 + legWave * 0.45);
      ctx.lineTo(lx + 8.5, 11 + Math.max(-2, legWave * 0.35));
      ctx.stroke();
      ctx.strokeStyle = '#e0d3c0';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(lx + 3.2, 4.3);
      ctx.lineTo(lx + 5.6, 6.6 + legWave * 0.45);
      ctx.stroke();
    }

    // 2. Sculpted Tapered Conical Spiral Conch Shell
    ctx.save();
    ctx.translate(-6, -6);
    ctx.rotate(-0.34);
    ctx.beginPath();
    ctx.moveTo(9, -7);
    ctx.quadraticCurveTo(2, -13, -10, -7);
    ctx.quadraticCurveTo(-20, -2, -23, 2);
    ctx.quadraticCurveTo(-16, 9, -2, 9);
    ctx.quadraticCurveTo(8, 8, 9, -7);
    ctx.closePath();

    const shellGrad = ctx.createLinearGradient(-20, -8, 8, 8);
    shellGrad.addColorStop(0, '#6e5744');
    shellGrad.addColorStop(0.35, '#a8927c');
    shellGrad.addColorStop(0.7, '#d1c2b0');
    shellGrad.addColorStop(1, '#5d4a3a');
    ctx.fillStyle = shellGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 32, 24, 0.52)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Realistic stepped whorl ridges across shell
    ctx.strokeStyle = 'rgba(62, 46, 34, 0.42)';
    ctx.lineWidth = 1.0;
    for (const wx of [2, -4, -10, -15]) {
      ctx.beginPath();
      ctx.moveTo(wx, -9 + Math.abs(wx) * 0.25);
      ctx.quadraticCurveTo(wx - 2.5, 0, wx + 1, 8 - Math.abs(wx) * 0.22);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Textured Rust-Coral Thorax
    ctx.beginPath();
    ctx.ellipse(5, 1, 7.5, 5.5, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#b34d2e';
    ctx.fill();

    // 4. Stalked Eyes
    ctx.strokeStyle = '#c9623d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(13, -8.5);
    ctx.moveTo(5.5, -2.5);
    ctx.lineTo(8.5, -8.8);
    ctx.stroke();

    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.arc(13, -8.5, 1.75, 0, Math.PI * 2);
    ctx.arc(8.5, -8.8, 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(12.5, -9.0, 0.55, 0, Math.PI * 2);
    ctx.arc(8.0, -9.3, 0.55, 0, Math.PI * 2);
    ctx.fill();

    // 5. Articulated Asymmetric Pincers / Claws
    ctx.save();
    ctx.translate(10, 2.5);
    ctx.rotate(this.clawPinch);
    ctx.fillStyle = '#a33a27';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(6, -5.5, 12.5, -1.8);
    ctx.quadraticCurveTo(6, 3.2, 0, 1.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dfd2bf';
    ctx.beginPath();
    ctx.ellipse(9.5, -1.0, 2.2, 0.9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 30);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -26, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
