import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  drawGroundShadow,
  getGroundLaneY,
  resolveGroundObstacles,
  GroundRockCollider,
  AirstoneSpot
} from './EntityUtils.ts';

/**
 * Slow, meditative bottom-gliding Sea Star (Blue Linckia, Chocolate Chip & Red-Knobbed)
 * roaming smoothly across the 2D sand bed contour.
 */
export class Starfish {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2;
  public depthLane: number = Math.random();
  private depthTarget: number = this.depthLane;

  public hunger: number = 90;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  private phase: number = Math.random() * Math.PI * 2;
  private dir: number = Math.random() > 0.5 ? 1 : -1;
  private pauseTimer: number = 1.0 + Math.random() * 3.0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'star_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.9 + Math.random() * 0.25;
    if (options?.depthLane !== undefined) {
      this.depthLane = options.depthLane;
      this.depthTarget = options.depthLane;
    }
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0, 0);
  }

  public update(
    delta: number,
    w: number,
    h: number,
    _foods?: FoodPellet[],
    getSandY?: (x: number) => number,
    rocks?: GroundRockCollider[],
    airstones?: AirstoneSpot[]
  ): void {
    const dt = Math.min(0.05, delta);
    this.phase += dt * 0.85;
    if (this.heartTimer > 0) this.heartTimer -= dt;

    this.pauseTimer -= dt;
    if (this.pauseTimer <= 0) {
      this.pauseTimer = 3.0 + Math.random() * 5.0;
      this.dir = Math.random() > 0.5 ? 1 : -1;
      this.depthTarget = Math.random();
    }

    const crawlSpeed = 0.085 * this.dir;
    this.vel.x = crawlSpeed;
    this.pos.x += crawlSpeed * dt * 50;
    this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.14);
    const pad = 70;
    if (this.pos.x < pad) {
      this.pos.x = pad;
      this.dir = 1;
    } else if (this.pos.x > w - pad) {
      this.pos.x = w - pad;
      this.dir = -1;
    }

    const baseSand = getSandY ? getSandY(this.pos.x) : h - 150;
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
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 1;
    this.facing = this.dir;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 24 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 25);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 24 * this.scale, 6 * this.scale, 6);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const isBlue = this.species.id === 'blue-sea-star';
    const isRedKnob = this.species.id === 'red-knobbed-star';
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.scale, this.scale * 0.62); // subtle flat perspective resting on sand!

    const rOuter = 20.5;
    const rInner = 6.2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a0 = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const aMid = a0 + Math.PI / 5;
      const aNext = a0 + (Math.PI * 2) / 5;
      const flex = Math.sin(this.phase + i * 1.1) * 1.2;
      const tipR = rOuter + flex;
      const tipX = Math.cos(a0) * tipR;
      const tipY = Math.sin(a0) * tipR;
      const valX = Math.cos(aMid) * rInner;
      const valY = Math.sin(aMid) * rInner;
      const nextFlex = Math.sin(this.phase + (i + 1) * 1.1) * 1.2;
      const nextTipX = Math.cos(aNext) * (rOuter + nextFlex);
      const nextTipY = Math.sin(aNext) * (rOuter + nextFlex);

      const tOff = 0.22;
      const c1x = Math.cos(a0 + tOff) * (tipR * 0.85);
      const c1y = Math.sin(a0 + tOff) * (tipR * 0.85);
      const c2x = Math.cos(aNext - tOff) * ((rOuter + nextFlex) * 0.85);
      const c2y = Math.sin(aNext - tOff) * ((rOuter + nextFlex) * 0.85);

      if (i === 0) ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(c1x, c1y, valX, valY);
      ctx.quadraticCurveTo(c2x, c2y, nextTipX, nextTipY);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-3, -3, 2, 0, 0, rOuter);
    if (isBlue) {
      grad.addColorStop(0, '#5a94c7');
      grad.addColorStop(0.55, '#336599');
      grad.addColorStop(1, '#1d3b5c');
    } else if (isRedKnob) {
      grad.addColorStop(0, '#f0d8d8');
      grad.addColorStop(0.58, '#dfb2b8');
      grad.addColorStop(1, '#b86e78');
    } else {
      grad.addColorStop(0, '#d9bd99');
      grad.addColorStop(0.6, '#b08b63');
      grad.addColorStop(1, '#6e5138');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = isBlue ? 'rgba(20, 44, 68, 0.35)' : isRedKnob ? 'rgba(138, 46, 56, 0.38)' : 'rgba(68, 46, 28, 0.35)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Subtle raised radial ridge highlights & granular ossicle texture
    for (let a = 0; a < 5; a++) {
      const ang = (a * Math.PI * 2) / 5 - Math.PI / 2;
      const flex = Math.sin(this.phase + a * 1.1) * 1.2;
      const rTip = rOuter + flex - 3.5;
      ctx.strokeStyle = isBlue
        ? 'rgba(170, 220, 250, 0.28)'
        : isRedKnob
          ? 'rgba(218, 72, 82, 0.45)'
          : 'rgba(242, 222, 188, 0.34)';
      ctx.lineWidth = isRedKnob ? 1.8 : 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 2.5, Math.sin(ang) * 2.5);
      ctx.lineTo(Math.cos(ang) * rTip, Math.sin(ang) * rTip);
      ctx.stroke();

      // Fine ossicle stipples along arm edges
      ctx.fillStyle = isBlue ? 'rgba(148, 206, 244, 0.28)' : isRedKnob ? 'rgba(252, 232, 234, 0.38)' : 'rgba(248, 232, 205, 0.32)';
      for (const dist of [7, 11.5, 15.5]) {
        const perp = ang + Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist + Math.cos(perp) * 1.8, Math.sin(ang) * dist + Math.sin(perp) * 1.8, 0.65, 0, Math.PI * 2);
        ctx.arc(Math.cos(ang) * dist - Math.cos(perp) * 1.8, Math.sin(ang) * dist - Math.sin(perp) * 1.8, 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft raised central dome highlight
    const domeGrad = ctx.createRadialGradient(-1, -1.5, 0.5, 0, 0, 7.5);
    domeGrad.addColorStop(0, isBlue ? 'rgba(165, 218, 250, 0.32)' : isRedKnob ? 'rgba(255, 238, 240, 0.4)' : 'rgba(246, 226, 192, 0.34)');
    domeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Raised conical tubercles (Chocolate Chip espresso or Red-Knobbed crimson!)
    if (!isBlue) {
      ctx.fillStyle = isRedKnob ? '#bf2e3e' : '#3b2416';
      for (let a = 0; a < 5; a++) {
        const ang = (a * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 9, Math.sin(ang) * 9, isRedKnob ? 2.05 : 1.95, 0, Math.PI * 2);
        ctx.arc(Math.cos(ang) * 14.2, Math.sin(ang) * 14.2, isRedKnob ? 1.45 : 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, isRedKnob ? 2.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(182, 226, 252, 0.42)';
      ctx.beginPath();
      ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isSelected) {
      ctx.scale(1, 1 / 0.62);
      drawSelectionReticle(ctx, 0, 0, 26);
    }
    if (this.heartTimer > 0) {
      ctx.scale(1, 1 / 0.62);
      drawFloatingHeart(ctx, 0, -24, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
