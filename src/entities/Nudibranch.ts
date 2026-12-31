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
 * Nudibranchs (Sea Slugs):
 * - blue-nudibranch: Loch's Chromodoris with vivid sky-blue mantle, white-cream edge,
 *   dark indigo dorsal stripe, and bright coral-orange rhinophores & gill plume.
 * - spanish-dancer: Crimson-scarlet nudibranch with richly ruffled white-trimmed
 *   skirt mantle and ornate flame-red feathery dorsal gills.
 */
export class Nudibranch {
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

  public hunger: number = 88;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  public crawlPhase: number = Math.random() * Math.PI * 2;
  public walkTimer: number = 0;
  public isWalking: boolean = true;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'nudi_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.92 + Math.random() * 0.22;
    if (options?.depthLane !== undefined) {
      this.depthLane = options.depthLane;
      this.depthTarget = options.depthLane;
    }

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.14, 0);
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

    const seek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      190,
      14,
      0.28,
      () => this.eatFood()
    );

    if (seek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = seek.targetFacing;
    } else {
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.25;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.12 + Math.random() * 0.14);
          this.depthTarget = Math.random();
          this.walkTimer = 3.2 + Math.random() * 4.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 1.8 + Math.random() * 2.8;
        }
      }
    }

    const pad = 74;
    if (this.pos.x < pad) {
      this.pos.x = pad;
      this.targetFacing = 1;
      this.vel.x = Math.abs(this.vel.x) || 0.14;
    } else if (this.pos.x > w - pad) {
      this.pos.x = w - pad;
      this.targetFacing = -1;
      this.vel.x = -(Math.abs(this.vel.x) || 0.14);
    }

    if (this.isWalking) {
      this.pos.x += this.vel.x * dt * 46;
      this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.24);
      this.crawlPhase += dt * 4.2;
    } else {
      this.crawlPhase += dt * 1.8;
    }

    const resolved = resolveGroundObstacles(
      this.pos,
      this.vel,
      this.depthLane,
      this.depthTarget,
      baseSand,
      rocks,
      airstones,
      20 * this.scale,
      dt,
      w,
      pad
    );
    this.depthLane = resolved.depthLane;
    this.depthTarget = resolved.depthTarget;
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 2;

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 26 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 25);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y + 1, 24 * this.scale, 5.5 * this.scale, 6);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const isSpanish = this.species.id === 'spanish-dancer';
    const stretch = 1 + Math.sin(this.crawlPhase) * 0.055;
    const wave = this.crawlPhase;

    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale * stretch, this.scale / Math.sqrt(stretch));

    // 1. Soft creeping foot base
    ctx.beginPath();
    ctx.moveTo(-21, 2);
    ctx.quadraticCurveTo(0, 4.5, 19, 2);
    ctx.quadraticCurveTo(18, -1, 0, -1.5);
    ctx.quadraticCurveTo(-18, -1, -21, 2);
    ctx.closePath();
    ctx.fillStyle = isSpanish ? '#9e2130' : '#d6eaf2';
    ctx.fill();

    // 2. Sculpted arched nudibranch mantle body
    const traceMantle = () => {
      ctx.beginPath();
      ctx.moveTo(-22, 1.5);
      ctx.bezierCurveTo(-18, -9.5, -4, -12, 8, -10.5);
      ctx.bezierCurveTo(17, -9.5, 22, -3.5, 20, 1.5);
      // Gently undulating ruffled skirt edge
      const steps = 10;
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const sx = -22 + t * 42;
        const ruffle = Math.sin(wave * 1.4 + i * 1.15) * (isSpanish ? 2.4 : 1.15);
        const sy = 1.6 + ruffle * Math.sin(t * Math.PI);
        ctx.lineTo(sx, sy);
      }
      ctx.closePath();
    };

    traceMantle();
    const grad = ctx.createLinearGradient(0, -12, 0, 4);
    if (isSpanish) {
      grad.addColorStop(0, '#c82436');
      grad.addColorStop(0.55, '#eb4c3b');
      grad.addColorStop(1, '#f4d6d2');
    } else {
      grad.addColorStop(0, '#3e8fd6');
      grad.addColorStop(0.52, '#69b8eb');
      grad.addColorStop(0.88, '#d4eef9');
      grad.addColorStop(1, '#f4f9fc');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // 3. Species markings clipped to mantle
    ctx.save();
    traceMantle();
    ctx.clip();
    if (isSpanish) {
      // Soft rose-white mottled flecks and luminous ruffled skirt rim
      ctx.fillStyle = 'rgba(255, 232, 224, 0.42)';
      for (const sp of [
        { x: -10, y: -5.2, r: 2.2 }, { x: -1, y: -6.8, r: 2.6 },
        { x: 8, y: -5.5, r: 2.0 }, { x: -4, y: -2.0, r: 1.9 }, { x: 4, y: -1.8, r: 1.7 }
      ]) {
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.r * 1.3, sp.r * 0.72, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Deep cobalt-indigo longitudinal dorsal band (Chromodoris lochi signature)
      ctx.strokeStyle = 'rgba(24, 46, 98, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -3.5);
      ctx.quadraticCurveTo(-2, -9.2, 13.5, -5.8);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(24, 46, 98, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, -0.8);
      ctx.quadraticCurveTo(0, -4.4, 15, -2.0);
      ctx.stroke();
    }
    // Glossy wet specular sheen along back
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(2, -7.2, 10, 2.2, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp outer skirt rim highlight
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const sx = -22 + t * 42;
      const ruffle = Math.sin(wave * 1.4 + i * 1.15) * (isSpanish ? 2.4 : 1.15);
      const sy = 1.6 + ruffle * Math.sin(t * Math.PI);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = isSpanish ? 'rgba(255, 240, 232, 0.85)' : 'rgba(245, 252, 255, 0.86)';
    ctx.lineWidth = isSpanish ? 1.7 : 1.3;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 4. Twin sensory rhinophores (anterior curled antennae)
    const rSway = Math.sin(wave * 1.3) * 0.12;
    for (const off of [-2.2, 0.8]) {
      ctx.save();
      ctx.translate(13.5 + off, -6.5);
      ctx.rotate(0.28 + rSway + off * 0.08);
      ctx.strokeStyle = isSpanish ? '#b0182a' : '#ef6c35';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(2.4, -4.2, 0.8, -7.6);
      ctx.stroke();
      // Fine lamellar ridges across rhinophore
      ctx.strokeStyle = isSpanish ? 'rgba(255, 210, 200, 0.65)' : 'rgba(255, 215, 178, 0.72)';
      ctx.lineWidth = 0.7;
      for (const ry of [-2.6, -4.4, -6.0]) {
        ctx.beginPath();
        ctx.moveTo(-0.8, ry);
        ctx.lineTo(2.1, ry - 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Feathery posterior gill plume rosette
    ctx.save();
    ctx.translate(-12.5, -6.2);
    const plumeCount = isSpanish ? 7 : 5;
    for (let g = 0; g < plumeCount; g++) {
      const ang = -Math.PI * 0.92 + (g / (plumeCount - 1)) * Math.PI * 0.84 + Math.sin(wave * 1.1 + g) * 0.08;
      const gLen = isSpanish ? 9.5 : 7.8;
      ctx.strokeStyle = isSpanish ? '#ff7c6e' : '#f27842';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(ang) * gLen * 0.55,
        Math.sin(ang) * gLen * 0.55 - 1.5,
        Math.cos(ang) * gLen,
        Math.sin(ang) * gLen
      );
      ctx.stroke();
      ctx.fillStyle = isSpanish ? '#ffe8e0' : '#ffcaa6';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * gLen, Math.sin(ang) * gLen, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, -2, 26);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -26, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
