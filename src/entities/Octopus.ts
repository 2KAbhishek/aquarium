import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  drawCreatureShadow
} from './EntityUtils.ts';

interface ArmChain {
  pts: Vector2D[];
  baseOffsetY: number;
  length: number;
  phase: number;
  thickness: number;
}

/**
 * Realistic Reef Octopus, Blue-Ringed Octopus, and Dumbo Octopus with 8 trailing
 * undulating arms, pulsing mantle propulsion, chromatophore texture, ear-like mantle
 * fins (for Dumbo), and expressive eyes.
 */
export class Octopus {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public yaw: number = 0;
  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 88;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;
  public pulsePhase: number = Math.random() * Math.PI * 2;
  public ringAlertTimer: number = 0;

  private arms: ArmChain[] = [];
  private jetTimer: number = Math.random() * 2;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'octo_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.92 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D((Math.random() > 0.5 ? 1 : -1) * 0.45, 0);
    this.targetFacing = this.vel.x >= 0 ? 1 : -1;
    this.yaw = this.targetFacing === 1 ? 0 : Math.PI;

    const isDumbo = species.id === 'dumbo-octopus';
    const armCount = 8;
    for (let i = 0; i < armCount; i++) {
      const frac = i / (armCount - 1) - 0.5;
      const len = (species.baseLength * (isDumbo ? 0.52 : 0.98)) * this.scale * (0.85 + Math.random() * 0.28);
      const pts: Vector2D[] = [];
      const segs = 9;
      for (let s = 0; s < segs; s++) {
        pts.push(new Vector2D(x - s * (len / segs), y + frac * 14));
      }
      this.arms.push({
        pts,
        baseOffsetY: frac * 15 * this.scale,
        length: len,
        phase: i * 0.72 + Math.random() * 0.5,
        thickness: (i === 0 || i === 7 ? 3.8 : 4.8) * this.scale
      });
    }
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.16);
    this.pulsePhase += dt * 2.2;
    if (this.heartTimer > 0) this.heartTimer -= dt;
    if (this.ringAlertTimer > 0) this.ringAlertTimer -= dt;

    seekAndEatFood(this.pos, this.vel, foods, 140 * this.scale, 28 * this.scale, dt, 0.032, 0.025, () => {
      this.eatFood();
    });

    // Rhythmic mantle jet propulsion + graceful gliding hover
    this.jetTimer -= dt;
    if (this.jetTimer <= 0) {
      this.jetTimer = 2.0 + Math.random() * 2.2;
      const dir = this.targetFacing;
      this.vel.x += dir * (0.38 + Math.random() * 0.26);
      this.vel.y += (Math.random() - 0.5) * 0.34;
    }

    // Gentle hover preference in lower-middle water column
    const floorY = h - Math.max(168, h * 0.24);
    const dtScale = dt * 60;
    if (this.pos.y < h * 0.28) this.vel.y += 0.022 * dtScale;
    if (this.pos.y > floorY - 22) this.vel.y -= 0.028 * dtScale;

    const padX = 95 * this.scale;
    if (this.pos.x < padX) {
      this.targetFacing = 1;
      this.vel.x += 0.045 * dtScale;
    } else if (this.pos.x > w - padX) {
      this.targetFacing = -1;
      this.vel.x -= 0.045 * dtScale;
    } else if (Math.abs(this.vel.x) > 0.22) {
      this.targetFacing = this.vel.x > 0 ? 1 : -1;
    }

    this.vel.limit(1.25);
    this.vel.mult(Math.pow(0.978, dtScale));

    this.pos.x += this.vel.x * dt * 52;
    this.pos.y += this.vel.y * dt * 52;

    this.pos.x = Math.max(52, Math.min(w - 52, this.pos.x));
    this.pos.y = Math.max(76, Math.min(floorY, this.pos.y));

    const targetYaw = this.targetFacing === 1 ? 0 : Math.PI;
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 3.0);
    this.facing = Math.cos(this.yaw) >= 0 ? 1 : -1;

    // Update 8 real world-space follow-through arms (swim forward head-first, arms billow behind!)
    const forward = Math.cos(this.yaw) >= 0 ? 1 : -1;
    for (let a = 0; a < this.arms.length; a++) {
      const arm = this.arms[a];
      const rootX = this.pos.x - forward * 12 * this.scale;
      const rootY = this.pos.y + arm.baseOffsetY * 0.65;
      arm.pts[0].set(rootX, rootY);

      const segLen = arm.length / (arm.pts.length - 1);
      for (let s = 1; s < arm.pts.length; s++) {
        const prev = arm.pts[s - 1];
        const curr = arm.pts[s];
        const wave = Math.sin(this.pulsePhase * 1.4 + arm.phase - s * 0.55) * (2.6 + s * 0.45) * this.scale;
        const targetX = prev.x - forward * segLen * 0.92;
        const targetY = prev.y + arm.baseOffsetY * 0.14 + wave * 0.25;
        const dx = curr.x - prev.x + (targetX - curr.x) * 0.35;
        const dy = curr.y - prev.y + (targetY - curr.y) * 0.35;
        const dist = Math.hypot(dx, dy) || 1;
        curr.x = prev.x + (dx / dist) * segLen;
        curr.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  public updatePreview(delta: number, anchorX: number, anchorY: number): void {
    const dt = Math.min(0.05, delta);
    this.pulsePhase += dt * 2.2;
    this.facing = 1;
    this.targetFacing = 1;
    this.yaw = 0;
    this.pos.set(anchorX, anchorY);
    for (let a = 0; a < this.arms.length; a++) {
      const arm = this.arms[a];
      arm.pts[0].set(this.pos.x - 12 * this.scale, this.pos.y + arm.baseOffsetY * 0.65);
      const segLen = arm.length / (arm.pts.length - 1);
      for (let s = 1; s < arm.pts.length; s++) {
        const prev = arm.pts[s - 1];
        const curr = arm.pts[s];
        const wave = Math.sin(this.pulsePhase * 1.4 + arm.phase - s * 0.55) * (2.6 + s * 0.45) * this.scale;
        const targetX = prev.x - segLen * 0.92;
        const targetY = prev.y + arm.baseOffsetY * 0.14 + wave * 0.35;
        const dx = curr.x - prev.x + (targetX - curr.x) * 0.35;
        const dy = curr.y - prev.y + (targetY - curr.y) * 0.35;
        const dist = Math.hypot(dx, dy) || 1;
        curr.x = prev.x + (dx / dist) * segLen;
        curr.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 34 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    this.ringAlertTimer = 3.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 44 * this.scale, tankHeight, 0.3, 8, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBio: boolean = false): void {
    const isBlueRing = this.species.id === 'blue-ring-octopus';
    const isDumbo = this.species.id === 'dumbo-octopus';
    const pulse = Math.sin(this.pulsePhase) * 0.08;

    if (isDumbo) {
      // Dumbo Octopus (Grimpoteuthis): upright bell-shaped abyssal drifter with flapping ear fins
      ctx.save();
      ctx.translate(this.pos.x, this.pos.y);
      const bob = Math.sin(this.pulsePhase * 0.9) * 0.08;
      ctx.rotate(bob * this.facing);
      const turnCos = Math.cos(this.yaw);
      const sign = turnCos >= 0 ? 1 : -1;
      const eased = 0.55 + 0.45 * Math.pow(Math.abs(turnCos), 0.72);
      ctx.scale(sign * eased * this.scale, this.scale);

      const earFlap = Math.sin(this.pulsePhase * 2.1) * 0.42;

      // Far ear-like mantle fin
      ctx.save();
      ctx.translate(-8, -11);
      ctx.rotate(-0.65 + earFlap * 0.75);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-12, -8, -18, -2, -13, 6);
      ctx.quadraticCurveTo(-5, 6, 0, 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(218, 136, 128, 0.72)';
      ctx.fill();
      ctx.restore();

      // Webbed umbrella skirt with smooth rounded scalloped arm lobes
      ctx.beginPath();
      ctx.moveTo(-17.5, 5.5);
      const armTips = 6;
      for (let i = 0; i < armTips; i++) {
        const t0 = i / armTips;
        const t1 = (i + 1) / armTips;
        const x0 = -17.5 + t0 * 35;
        const x1 = -17.5 + t1 * 35;
        const xMid = (x0 + x1) * 0.5;
        const sway = Math.sin(this.pulsePhase * 1.4 + i * 0.85) * 1.6;
        ctx.quadraticCurveTo(xMid, 16.5 + sway, x1, 11.2 + sway * 0.4);
      }
      ctx.lineTo(17.5, 5.5);
      ctx.closePath();
      const skirtGrad = ctx.createLinearGradient(0, 4, 0, 17);
      skirtGrad.addColorStop(0, '#e3968a');
      skirtGrad.addColorStop(0.6, '#ebb3a5');
      skirtGrad.addColorStop(1, 'rgba(246, 212, 202, 0.72)');
      ctx.fillStyle = skirtGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(165, 88, 78, 0.30)';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Soft translucent blush-apricot bell dome mantle
      ctx.beginPath();
      ctx.moveTo(-17, 6.2);
      ctx.bezierCurveTo(-18.5, -12, -10.5, -21, 0, -21);
      ctx.bezierCurveTo(10.5, -21, 18.5, -12, 17, 6.2);
      ctx.quadraticCurveTo(0, 9.2, -17, 6.2);
      ctx.closePath();

      const domeGrad = ctx.createRadialGradient(-3, -12, 2, 0, -4, 24);
      domeGrad.addColorStop(0, '#f8d7cb');
      domeGrad.addColorStop(0.5, '#e89e8e');
      domeGrad.addColorStop(1, '#bd6559');
      ctx.fillStyle = domeGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 74, 66, 0.30)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // Subtle translucent dome sheen
      ctx.fillStyle = 'rgba(255, 244, 238, 0.20)';
      ctx.beginPath();
      ctx.ellipse(-4, -12.8, 5.8, 2.6, -0.32, 0, Math.PI * 2);
      ctx.fill();

      // Near ear-like mantle fin with soft translucent edge
      ctx.save();
      ctx.translate(9, -10);
      ctx.rotate(0.45 - earFlap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(13, -10, 22, -2, 16, 7);
      ctx.quadraticCurveTo(7, 8, 0, 2);
      ctx.closePath();
      const earGrad = ctx.createLinearGradient(0, -4, 18, 6);
      earGrad.addColorStop(0, '#e69588');
      earGrad.addColorStop(1, 'rgba(244, 200, 190, 0.72)');
      ctx.fillStyle = earGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(158, 82, 72, 0.34)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();

      // Natural dark abyssal eye with subtle recessed rim
      ctx.fillStyle = 'rgba(105, 46, 42, 0.24)';
      ctx.beginPath();
      ctx.arc(8.5, -1, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141118';
      ctx.beginPath();
      ctx.arc(8.5, -1, 2.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(7.6, -1.9, 0.85, 0, Math.PI * 2);
      ctx.fill();

      if (isSelected) {
        drawSelectionReticle(ctx, 0, -2, 32);
      }
      if (this.heartTimer > 0) {
        drawFloatingHeart(ctx, 0, -32, this.heartTimer, this.scale);
      }
      ctx.restore();
      return;
    }

    // 1. Draw trailing world-space undulating arms with tapered thickness & pale underside suckers
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let a = 0; a < this.arms.length; a++) {
      const arm = this.arms[a];
      const isBack = a < 2 || a > 5;
      const baseColor = isBack ? (isBlueRing ? '#8a734c' : '#633d38') : (isBlueRing ? '#b8965c' : '#8f5246');

      for (let s = 0; s < arm.pts.length - 1; s++) {
        const p0 = arm.pts[s];
        const p1 = arm.pts[s + 1];
        const t = s / (arm.pts.length - 1);
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = Math.max(1.2, arm.thickness * (1 - t * 0.82));
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        // Subtle pale suction cup dots on outer arms
        if (!isBack && s >= 1 && s % 2 === 1) {
          ctx.fillStyle = 'rgba(232, 212, 192, 0.45)';
          ctx.beginPath();
          ctx.arc(p0.x, p0.y + 1.8 * this.scale, 1.0 * this.scale, 0, Math.PI * 2);
          ctx.fill();
        }

        // Signature iridescent blue rings along arms of Blue-Ringed Octopus!
        if (isBlueRing && (s === 2 || s === 5) && !isBack) {
          const glow = isBio || this.ringAlertTimer > 0 ? 0.92 : 0.62;
          ctx.strokeStyle = `rgba(68, 212, 255, ${glow})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 2.2 * this.scale, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // 2. Sculpted bulbous pulsing mantle head
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    const turnCos = Math.cos(this.yaw);
    const sign = turnCos >= 0 ? 1 : -1;
    const eased = 0.4 + 0.6 * Math.pow(Math.abs(turnCos), 0.72);
    ctx.scale(sign * eased * this.scale * (1 + pulse), this.scale * (1 - pulse * 0.6));

    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.bezierCurveTo(-12, -16, 16, -20, 26, -6);
    ctx.bezierCurveTo(32, 2, 26, 14, 14, 12);
    ctx.quadraticCurveTo(0, 11, -12, 0);
    ctx.closePath();

    const grad = ctx.createRadialGradient(8, -6, 3, 8, 0, 26);
    if (isBlueRing) {
      grad.addColorStop(0, '#d9ba7c');
      grad.addColorStop(0.6, '#b08b4c');
      grad.addColorStop(1, '#5e492a');
    } else {
      grad.addColorStop(0, '#b5705e');
      grad.addColorStop(0.58, '#8a4c42');
      grad.addColorStop(1, '#472824');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Blue-ringed mantle rings
    if (isBlueRing) {
      const glow = isBio || this.ringAlertTimer > 0 ? 0.95 : 0.68;
      ctx.strokeStyle = `rgba(68, 212, 255, ${glow})`;
      ctx.lineWidth = 1.4;
      for (const r of [{ x: 10, y: -6, s: 3.1 }, { x: 19, y: -1, s: 2.6 }, { x: 6, y: 4, s: 2.8 }, { x: 15, y: 6, s: 2.3 }]) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.s, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Subtle reef octopus mottled chromatophore texture
      ctx.fillStyle = 'rgba(225, 198, 178, 0.22)';
      ctx.beginPath();
      ctx.ellipse(14, -5, 5, 3, 0.2, 0, Math.PI * 2);
      ctx.ellipse(4, -2, 3.5, 2.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Raised eye turret with iconic horizontal rectangular pupil
    ctx.fillStyle = isBlueRing ? '#d1b375' : '#96584b';
    ctx.beginPath();
    ctx.arc(-4, -8, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8be98';
    ctx.beginPath();
    ctx.arc(-4, -8, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121210';
    ctx.fillRect(-6.5, -9, 5, 2.0);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(-5.2, -9.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) {
      drawSelectionReticle(ctx, 4, 0, 36);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 4, -28, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
