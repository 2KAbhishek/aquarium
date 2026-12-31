import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood
} from './EntityUtils.ts';

export class Jellyfish {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public heading: number = -Math.PI / 2; // Upwards initially
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 90;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  // Bell pulse physics
  public pulsePhase: number = Math.random() * Math.PI * 2;
  public pulseSpeed: number = 1.8 + Math.random() * 0.4;
  public bellContraction: number = 0; // 0 (expanded) to 1 (contracted)

  // Trailing tentacles (array of multi-point chains)
  public tentacles: { points: Vector2D[]; baseOffset: number; length: number }[] = [];

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLayer?: number }
  ) {
    this.id = options?.id || 'jelly_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.8 + Math.random() * 0.4;
    this.depthLayer = options?.depthLayer !== undefined ? options.depthLayer : 1;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0, -0.4);

    // Create 7 trailing tentacles
    const tentacleCount = 7;
    const baseW = 32 * this.scale;
    for (let i = 0; i < tentacleCount; i++) {
      const offset = ((i / (tentacleCount - 1)) - 0.5) * baseW;
      const tLen = 45 * this.scale * (0.8 + Math.random() * 0.4);
      const segCount = 6;
      const points: Vector2D[] = [];
      for (let s = 0; s < segCount; s++) {
        points.push(new Vector2D(x + offset, y + s * (tLen / segCount)));
      }
      this.tentacles.push({ points, baseOffset: offset, length: tLen });
    }
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.15);
    if (this.heartTimer > 0) this.heartTimer -= delta;
    this.pulsePhase += delta * this.pulseSpeed;

    // Food seeking & eating (oral arms catch food)
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      90 * this.scale,
      26 * this.scale,
      delta,
      0.02,
      0.015,
      () => this.eatFood()
    );

    // Rhythmic pulse calculation: rapid contraction, slow gentle relaxation
    const rawPulse = Math.sin(this.pulsePhase);
    this.bellContraction = Math.max(0, rawPulse);

    // Keep heading strictly in the upper hemisphere (dome ALWAYS pointing up)
    // -Math.PI / 2 is straight up. Constrained between -130 deg and -50 deg.
    const minHeading = -Math.PI * 0.72;
    const maxHeading = -Math.PI * 0.28;

    // Boundaries & Natural Guidance
    const dtScale = delta * 60;
    const pad = 70;
    if (this.pos.x < pad) {
      this.vel.x += 0.06 * dtScale;
      this.heading = Math.min(maxHeading, Math.max(minHeading, this.heading + delta * 1.5));
    } else if (this.pos.x > w - pad) {
      this.vel.x -= 0.06 * dtScale;
      this.heading = Math.max(minHeading, Math.min(maxHeading, this.heading - delta * 1.5));
    } else {
      // Gentle natural steering drift
      this.heading += (Math.sin(this.pulsePhase * 0.5) * 0.25 - (this.heading + Math.PI / 2)) * delta * 0.8;
    }
    this.heading = Math.max(minHeading, Math.min(maxHeading, this.heading));

    // Propulsion impulse during contraction phase
    if (rawPulse > 0.35 && this.pos.y > 90) {
      const impulse = 0.52 * this.scale * dtScale;
      this.vel.x += Math.cos(this.heading) * impulse * 0.08;
      this.vel.y += Math.sin(this.heading) * impulse * 0.08;
    } else {
      // Natural gentle negative buoyancy during relaxation: drifts slowly downward upright
      this.vel.y += 0.014 * dtScale;
    }

    // Water surface tension & bottom avoidance
    const floorY = h - Math.max(168, h * 0.24);
    if (this.pos.y < 85) {
      this.vel.y += 0.05 * dtScale; // Gently bob down from water surface
    }
    if (this.pos.y > floorY - 26) {
      this.vel.y -= 0.05 * dtScale; // Gently rise from sand
    }

    // Water drag
    this.vel.mult(Math.pow(0.965, dtScale));

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    // Soft clamp within tank
    this.pos.x = Math.max(pad * 0.6, Math.min(w - pad * 0.6, this.pos.x));
    this.pos.y = Math.max(65, Math.min(floorY, this.pos.y));

    // Update trailing tentacles with follow-through physics
    const perpHeading = this.heading + Math.PI / 2;
    for (const tentacle of this.tentacles) {
      const rootX = this.pos.x + Math.cos(perpHeading) * tentacle.baseOffset;
      const rootY = this.pos.y + Math.sin(perpHeading) * tentacle.baseOffset;
      tentacle.points[0].set(rootX, rootY);

      for (let s = 1; s < tentacle.points.length; s++) {
        const prev = tentacle.points[s - 1];
        const curr = tentacle.points[s];

        const segLen = tentacle.length / (tentacle.points.length - 1);
        const wave = Math.sin(this.pulsePhase * 0.8 + s * 0.6) * (2.2 * this.scale);

        // Tentacles naturally pull downward with gravity and lag behind movement
        const dx = curr.x - prev.x + wave;
        const dy = curr.y - prev.y + 0.4;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.01) {
          curr.x = prev.x + (dx / dist) * segLen;
          curr.y = prev.y + (dy / dist) * segLen;
        }
      }
    }
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 35 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBioluminescent: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.rotate(this.heading + Math.PI / 2);

    const bellRadius = 36 * this.scale * (1 - this.bellContraction * 0.25);
    const bellHeight = 32 * this.scale * (1 + this.bellContraction * 0.35);

    // 1. Translucent Bell Dome (Gradient)
    ctx.beginPath();
    ctx.moveTo(-bellRadius, 0);
    ctx.bezierCurveTo(
      -bellRadius, -bellHeight * 1.35,
      bellRadius, -bellHeight * 1.35,
      bellRadius, 0
    );
    // Scalloped bottom rim
    const rSteps = 6;
    for (let i = rSteps; i >= 0; i--) {
      const rx = (i / rSteps - 0.5) * bellRadius * 2;
      const ry = Math.sin((i / rSteps) * Math.PI) * 4;
      ctx.lineTo(rx, ry);
    }
    ctx.closePath();

    const isGolden = this.species.id === 'golden-jellyfish';
    const bellGrad = ctx.createRadialGradient(0, -bellHeight * 0.55, 2, 0, -bellHeight * 0.45, bellRadius);
    if (isBioluminescent) {
      bellGrad.addColorStop(0, isGolden ? 'rgba(245, 200, 118, 0.56)' : 'rgba(180, 232, 248, 0.52)');
      bellGrad.addColorStop(0.65, isGolden ? 'rgba(215, 148, 72, 0.30)' : 'rgba(120, 198, 232, 0.28)');
      bellGrad.addColorStop(1, isGolden ? 'rgba(180, 108, 42, 0.08)' : 'rgba(95, 165, 215, 0.08)');
    } else if (isGolden) {
      bellGrad.addColorStop(0, 'rgba(235, 186, 110, 0.54)');
      bellGrad.addColorStop(0.65, 'rgba(198, 134, 68, 0.28)');
      bellGrad.addColorStop(1, 'rgba(165, 98, 42, 0.09)');
    } else {
      bellGrad.addColorStop(0, 'rgba(235, 248, 255, 0.46)');
      bellGrad.addColorStop(0.65, 'rgba(195, 226, 240, 0.22)');
      bellGrad.addColorStop(1, 'rgba(180, 218, 238, 0.07)');
    }

    ctx.fillStyle = bellGrad;
    ctx.fill();

    // Delicate translucent bell rim
    ctx.strokeStyle = isGolden
      ? 'rgba(238, 196, 128, 0.54)'
      : isBioluminescent
        ? 'rgba(155, 228, 248, 0.55)'
        : 'rgba(235, 248, 255, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Subtle inner mesoglea dome highlight for realistic glass-like depth
    ctx.beginPath();
    ctx.ellipse(-bellRadius * 0.24, -bellHeight * 0.68, bellRadius * 0.34, bellHeight * 0.16, -0.32, 0, Math.PI * 2);
    ctx.fillStyle = isGolden ? 'rgba(255, 240, 200, 0.20)' : 'rgba(255, 255, 255, 0.18)';
    ctx.fill();

    // 2. Delicate Radial Canals
    ctx.strokeStyle = isGolden ? 'rgba(245, 208, 145, 0.28)' : isBioluminescent ? 'rgba(170, 230, 250, 0.24)' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 0.85;
    for (let c = 0; c < 8; c++) {
      const cAngle = (c / 8) * Math.PI - Math.PI;
      ctx.beginPath();
      ctx.moveTo(0, -bellHeight * 0.4);
      ctx.quadraticCurveTo(
        Math.cos(cAngle) * bellRadius * 0.6,
        -bellHeight * 0.7 + Math.sin(cAngle) * bellHeight * 0.25,
        Math.cos(cAngle) * bellRadius * 0.95,
        0
      );
      ctx.stroke();
    }

    // 3. Central Frilly Oral Arm Ribbons (delicate filled translucent ruffles)
    const armLenMul = isGolden ? 1.55 : 1.05;
    const armFill = isGolden
      ? 'rgba(235, 194, 130, 0.34)'
      : isBioluminescent
        ? 'rgba(172, 220, 246, 0.34)'
        : 'rgba(236, 226, 240, 0.28)';
    const armEdge = isGolden
      ? 'rgba(248, 218, 162, 0.48)'
      : isBioluminescent
        ? 'rgba(192, 236, 255, 0.50)'
        : 'rgba(244, 236, 248, 0.40)';
    for (let arm = 0; arm < 4; arm++) {
      const armSign = arm % 2 === 0 ? 1 : -1;
      const baseX = armSign * (2 + arm * 2.1) * this.scale;
      const len = bellHeight * (arm < 2 ? 1.28 : 0.96) * armLenMul;
      const segs = 9;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const py = -bellHeight * 0.16 + t * len;
        const sway = Math.sin(this.pulsePhase * 1.15 + arm * 1.3 + t * 4.5) * (3.2 + t * 4.8) * this.scale;
        const ribbonW = (1 - t * 0.72) * (isGolden ? 5.2 : 3.8) * this.scale + Math.sin(t * 14 + arm) * 1.4 * this.scale;
        const px = baseX + sway - ribbonW;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const t = i / segs;
        const py = -bellHeight * 0.16 + t * len;
        const sway = Math.sin(this.pulsePhase * 1.15 + arm * 1.3 + t * 4.5) * (3.2 + t * 4.8) * this.scale;
        const ribbonW = (1 - t * 0.72) * (isGolden ? 5.2 : 3.8) * this.scale + Math.cos(t * 14 + arm) * 1.4 * this.scale;
        const px = baseX + sway + ribbonW;
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = armFill;
      ctx.fill();
      ctx.strokeStyle = armEdge;
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    // 4. Four Subtle Translucent Horseshoe Gonads
    const gRadius = 5.2 * this.scale;
    const gDist = 9.5 * this.scale;
    for (let a = 0; a < 4; a++) {
      const angle = (a * Math.PI) / 2 + Math.PI / 4;
      const gx = Math.cos(angle) * gDist;
      const gy = Math.sin(angle) * gDist - bellHeight * 0.42;

      ctx.beginPath();
      ctx.arc(gx, gy, gRadius, angle, angle + Math.PI * 1.5);
      ctx.strokeStyle = isGolden
        ? 'rgba(225, 178, 120, 0.34)'
        : isBioluminescent
          ? 'rgba(195, 178, 235, 0.42)'
          : 'rgba(220, 198, 225, 0.28)';
      ctx.lineWidth = 1.35 * this.scale;
      ctx.stroke();
    }

    if (isSelected) {
      drawSelectionReticle(ctx, 0, -bellHeight * 0.4, bellRadius + 14);
    }

    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -bellHeight * 0.85, this.heartTimer, this.scale);
    }

    ctx.restore();

    // 7. Smooth quadratic wispy world-space tentacles
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = isBioluminescent ? 'rgba(162, 226, 248, 0.34)' : 'rgba(225, 242, 250, 0.28)';
    ctx.lineWidth = 0.9 * this.scale;
    for (const tentacle of this.tentacles) {
      const pts = tentacle.points;
      if (pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length - 1; s++) {
        const mx = (pts[s].x + pts[s + 1].x) * 0.5;
        const my = (pts[s].y + pts[s + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[s].x, pts[s].y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
