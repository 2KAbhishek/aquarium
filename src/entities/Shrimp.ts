import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatGroundFood,
  drawGroundShadow,
  getGroundLaneY,
  resolveGroundObstacles,
  GroundRockCollider,
  AirstoneSpot
} from './EntityUtils.ts';

/**
 * Reef Shrimp:
 * - coral-shrimp: Banded Coral Shrimp with crimson & ivory stripes, armored plate seams,
 *   feathered pleopods, serrated rostrum, banded pincers, and sweeping white antennae.
 * - cleaner-shrimp: Skunk Cleaner Shrimp with luminous amber-gold body, vivid scarlet
 *   dorsal saddle, bright snow-white midline stripe, and crimson-trimmed tail fan eyespots.
 */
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
  public depthLane: number = Math.random();
  private depthTarget: number = this.depthLane;

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public antennaPhase: number = Math.random() * Math.PI * 2;
  public legPhase: number = Math.random() * Math.PI * 2;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'shrimp_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;
    if (options?.depthLane !== undefined) {
      this.depthLane = options.depthLane;
      this.depthTarget = options.depthLane;
    }

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.35, 0);
  }

  public update(
    delta: number,
    w: number,
    h: number,
    foods: FoodPellet[],
    getSandY?: (x: number) => number,
    rocks?: GroundRockCollider[],
    airstones?: AirstoneSpot[]
  ): void {
    const dt = Math.min(0.05, delta);
    const baseSand = getSandY ? getSandY(this.pos.x) : h - 150;
    const sandTop = getGroundLaneY(baseSand, this.depthLane) + 2;
    this.pos.y = sandTop;
    this.antennaPhase += dt * 2.8;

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
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.4;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.22 + Math.random() * 0.35);
          this.depthTarget = Math.random();
          this.walkTimer = 2.2 + Math.random() * 3.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.0 + Math.random() * 3.2;
        }
      }
    }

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
      this.pos.x += this.vel.x * dt * 52;
      this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.4);
      this.legPhase += dt * 12.0;
    } else {
      this.legPhase += dt * 3.8; // Subtle pleopod ripple even while perched
    }

    const resolved = resolveGroundObstacles(
      this.pos,
      this.vel,
      this.depthLane,
      this.depthTarget,
      baseSand,
      rocks,
      airstones,
      23 * this.scale,
      dt,
      w,
      pad
    );
    this.depthLane = resolved.depthLane;
    this.depthTarget = resolved.depthTarget;
    if (resolved.nearRock && !this.isWalking && !groundSeek.isSeeking) {
      this.walkTimer = Math.min(6.0, this.walkTimer + dt * 0.2);
    }
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 2;

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= dt;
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
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 28 * this.scale, 6 * this.scale, 8);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const isCleaner = this.species.id === 'cleaner-shrimp';
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Extra-long delicate sweeping antennae (signature of both species)
    ctx.save();
    ctx.strokeStyle = isCleaner ? 'rgba(255, 255, 255, 0.86)' : 'rgba(244, 240, 232, 0.72)';
    ctx.lineWidth = 0.95;
    for (let a = -1; a <= 1; a += 2) {
      const wave = Math.sin(this.antennaPhase + a * 0.9) * 8.5;
      ctx.beginPath();
      ctx.moveTo(13, -4.5);
      ctx.quadraticCurveTo(34, -24 + wave, 64, -32 + wave * 1.2 + a * 7);
      ctx.stroke();
    }
    // Sweeping back whisker
    const bw = Math.sin(this.antennaPhase * 0.8) * 5;
    ctx.strokeStyle = isCleaner ? 'rgba(255, 255, 255, 0.65)' : 'rgba(235, 228, 218, 0.5)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(12, -5.2);
    ctx.quadraticCurveTo(-4, -22 + bw, -28, -26 + bw * 1.2);
    ctx.stroke();
    ctx.restore();

    // 2. Feathered pleopods (swimmerets) rippling beneath abdomen
    for (let p = 0; p < 4; p++) {
      const px = -5 - p * 5.2;
      const sway = Math.sin(this.legPhase * 1.3 + p * 0.9) * 2.2;
      ctx.strokeStyle = isCleaner ? 'rgba(232, 168, 86, 0.7)' : 'rgba(182, 86, 72, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px, 2.2);
      ctx.quadraticCurveTo(px - 1.5 + sway, 5.2, px - 2.6 + sway * 1.2, 7.6);
      ctx.stroke();
    }

    // 3. Articulated banded walking legs (far darker pair + near pair)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let l = 0; l < 4; l++) {
      const wave = Math.sin(this.legPhase + l * 1.45) * (this.isWalking ? 2.8 : 0.4);
      const lx = 7.5 - l * 4.5;
      const kx = lx + 3.0;
      const ky = 6.0 + wave * 0.4;
      const fx = kx + 3.0;
      const fy = 10.6;
      ctx.strokeStyle = isCleaner ? '#e8b658' : (l % 2 === 0 ? '#a83c32' : '#7a2a24');
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(lx, 1.5);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      if (!isCleaner) {
        ctx.strokeStyle = '#efe8dc';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo((lx + kx) * 0.5, (1.5 + ky) * 0.5);
        ctx.lineTo(kx, ky);
        ctx.stroke();
      }
    }

    // 4. Translucent fanned tail uropods
    ctx.beginPath();
    ctx.moveTo(-29, -0.5);
    ctx.lineTo(-39.5, -6.0);
    ctx.quadraticCurveTo(-41.5, 0.5, -39.5, 6.2);
    ctx.lineTo(-29, 2.0);
    ctx.closePath();
    ctx.fillStyle = isCleaner ? '#c92a2e' : 'rgba(168, 61, 51, 0.78)';
    ctx.fill();
    if (isCleaner) {
      // Crisp white marginal spots on Skunk Cleaner tail fan
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-37.8, -4.0, 1.55, 0, Math.PI * 2);
      ctx.arc(-38.6, 0.4, 1.25, 0, Math.PI * 2);
      ctx.arc(-37.6, 4.4, 1.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Continuous smooth arched shrimp carapace & abdomen
    const traceShrimp = () => {
      ctx.beginPath();
      ctx.moveTo(16, -3.2);
      ctx.bezierCurveTo(11, -9.2, -1, -10.5, -14, -7.2);
      ctx.quadraticCurveTo(-24, -4.4, -30.5, -1.0);
      ctx.lineTo(-30.5, 2.2);
      ctx.quadraticCurveTo(-21, 1.6, -10, 3.6);
      ctx.quadraticCurveTo(4, 5.6, 16, 0.6);
      ctx.closePath();
    };

    traceShrimp();
    if (isCleaner) {
      const bodyGrad = ctx.createLinearGradient(0, -10, 0, 6);
      bodyGrad.addColorStop(0, '#c82b2e');
      bodyGrad.addColorStop(0.36, '#e07a32');
      bodyGrad.addColorStop(0.68, '#f0be58');
      bodyGrad.addColorStop(1, '#f4d98c');
      ctx.fillStyle = bodyGrad;
    } else {
      ctx.fillStyle = '#ebe1d3';
    }
    ctx.fill();

    ctx.save();
    traceShrimp();
    ctx.clip();
    if (isCleaner) {
      // Vivid scarlet dorsal saddle
      ctx.fillStyle = '#cf2a2f';
      ctx.beginPath();
      ctx.moveTo(16, -4);
      ctx.quadraticCurveTo(0, -12, -31, -2);
      ctx.lineTo(-31, -12);
      ctx.lineTo(18, -12);
      ctx.closePath();
      ctx.fill();
      // Signature bright snow-white midline stripe
      ctx.strokeStyle = '#faf8f2';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(16, -4.8);
      ctx.bezierCurveTo(6, -9.8, -10, -8.5, -31, -1.8);
      ctx.stroke();
    } else {
      // Crisp crimson bands
      ctx.fillStyle = '#a8362e';
      for (const bx of [8.5, -1.5, -10.5, -19.5, -26.5]) {
        ctx.beginPath();
        ctx.ellipse(bx, -2, 3.2, 10, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Overlapping armored carapace tergite seam lines
    ctx.strokeStyle = isCleaner ? 'rgba(92, 32, 16, 0.26)' : 'rgba(72, 26, 20, 0.32)';
    ctx.lineWidth = 0.8;
    for (const sx of [4, -4.5, -11.5, -18, -23.5]) {
      ctx.beginPath();
      ctx.moveTo(sx, -10);
      ctx.quadraticCurveTo(sx + 2.5, -2, sx - 0.5, 5);
      ctx.stroke();
    }

    // Wet specular dorsal sheen
    ctx.fillStyle = 'rgba(255, 252, 244, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-4, -5.8, 16, 2.2, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    traceShrimp();
    ctx.strokeStyle = isCleaner ? 'rgba(110, 42, 18, 0.38)' : 'rgba(84, 30, 24, 0.38)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // 6. Serrated rostrum & glossy stalked eye
    ctx.strokeStyle = isCleaner ? '#f7f2e8' : '#f0e8dc';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(14.5, -3.2);
    ctx.lineTo(22.5, -5.8);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(12.5, -4.6, 1.9, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0d10';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(12.0, -5.2, 0.6, 0, Math.PI * 2);
    ctx.fill();

    // 7. Slender banded chelipeds (pincers)
    ctx.save();
    ctx.strokeStyle = isCleaner ? '#e5c16a' : '#b0382e';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(9.5, 0.6);
    ctx.lineTo(20.5, 2.2);
    ctx.lineTo(28.5, -1.6);
    ctx.stroke();

    if (!isCleaner) {
      ctx.strokeStyle = '#f2ebde';
      ctx.beginPath();
      ctx.moveTo(18, 1.8);
      ctx.lineTo(23.5, 0.2);
      ctx.stroke();
    }

    ctx.strokeStyle = isCleaner ? '#d98a38' : '#b0382e';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(28.5, -1.6);
    ctx.lineTo(34.5, -3.8);
    ctx.moveTo(28.5, -1.6);
    ctx.lineTo(34.0, -0.3);
    ctx.stroke();
    ctx.restore();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 32);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -26, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
