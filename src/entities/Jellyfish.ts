import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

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
    this.name = options?.name || 'Aurelia (Moon Jelly)';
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
    if (foods && foods.length > 0) {
      let closestFood: FoodPellet | null = null;
      let minDist = 90 * this.scale;
      for (const food of foods) {
        if (!food.eaten) {
          const d = Math.hypot(food.x - this.pos.x, food.y - this.pos.y);
          if (d < minDist) {
            minDist = d;
            closestFood = food;
          }
        }
      }

      if (closestFood) {
        const dx = closestFood.x - this.pos.x;
        this.vel.x += Math.sign(dx) * 0.02 * delta * 60;
        if (minDist < 26 * this.scale) {
          closestFood.eaten = true;
          this.eatFood();
        }
      }
    }

    // Rhythmic pulse calculation: rapid contraction, slow gentle relaxation
    const rawPulse = Math.sin(this.pulsePhase);
    this.bellContraction = Math.max(0, rawPulse);

    // Keep heading strictly in the upper hemisphere (dome ALWAYS pointing up)
    // -Math.PI / 2 is straight up. Constrained between -130 deg and -50 deg.
    const minHeading = -Math.PI * 0.72;
    const maxHeading = -Math.PI * 0.28;

    // Boundaries & Natural Guidance
    const pad = 70;
    if (this.pos.x < pad) {
      this.vel.x += 0.06;
      this.heading = Math.min(maxHeading, Math.max(minHeading, this.heading + delta * 1.5));
    } else if (this.pos.x > w - pad) {
      this.vel.x -= 0.06;
      this.heading = Math.max(minHeading, Math.min(maxHeading, this.heading - delta * 1.5));
    } else {
      // Gentle natural steering drift
      this.heading += (Math.sin(this.pulsePhase * 0.5) * 0.25 - (this.heading + Math.PI / 2)) * delta * 0.8;
    }
    this.heading = Math.max(minHeading, Math.min(maxHeading, this.heading));

    // Propulsion impulse during contraction phase
    if (rawPulse > 0.35 && this.pos.y > 90) {
      const impulse = 0.52 * this.scale * delta * 60;
      this.vel.x += Math.cos(this.heading) * impulse * 0.08;
      this.vel.y += Math.sin(this.heading) * impulse * 0.08;
    } else {
      // Natural gentle negative buoyancy during relaxation: drifts slowly downward upright
      this.vel.y += 0.014;
    }

    // Water surface tension & bottom avoidance
    if (this.pos.y < 85) {
      this.vel.y += 0.05; // Gently bob down from water surface
    }
    if (this.pos.y > h - 120) {
      this.vel.y -= 0.05; // Gently rise from sand
    }

    // Water drag
    this.vel.mult(0.965);

    this.pos.add(this.vel);

    // Soft clamp within tank
    this.pos.x = Math.max(pad * 0.6, Math.min(w - pad * 0.6, this.pos.x));
    this.pos.y = Math.max(65, Math.min(h - 80, this.pos.y));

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
    const r = 35 * this.scale + tolerance;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= r;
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

    const bellGrad = ctx.createRadialGradient(0, -bellHeight * 0.5, 2, 0, -bellHeight * 0.5, bellRadius);
    if (isBioluminescent) {
      bellGrad.addColorStop(0, 'rgba(234, 128, 252, 0.7)');
      bellGrad.addColorStop(0.7, 'rgba(128, 216, 255, 0.45)');
      bellGrad.addColorStop(1, 'rgba(224, 64, 251, 0.15)');
    } else {
      bellGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
      bellGrad.addColorStop(0.7, 'rgba(179, 229, 252, 0.4)');
      bellGrad.addColorStop(1, 'rgba(200, 230, 255, 0.15)');
    }

    ctx.fillStyle = bellGrad;
    ctx.fill();

    // Luminescent rim edge
    ctx.strokeStyle = isBioluminescent ? '#e040fb' : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. Delicate Radial Canals
    ctx.strokeStyle = isBioluminescent ? 'rgba(234, 128, 252, 0.4)' : 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.0;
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

    // 3. Central Frilly Oral Arms
    const armWave = Math.sin(this.pulsePhase * 1.2) * 4;
    for (let arm = 0; arm < 4; arm++) {
      const armSign = arm % 2 === 0 ? 1 : -1;
      const armDepth = arm < 2 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(armSign * (arm * 2.2), -bellHeight * 0.25);
      ctx.bezierCurveTo(
        armSign * 7 + armWave, bellHeight * 0.35,
        armSign * 3 - armWave, bellHeight * 0.8,
        armSign * (5 + arm * 2), bellHeight * 1.25 * armDepth
      );
      ctx.strokeStyle = isBioluminescent ? 'rgba(234, 128, 252, 0.65)' : 'rgba(255, 230, 245, 0.55)';
      ctx.lineWidth = 2.2 * this.scale;
      ctx.stroke();
    }

    // 4. Four Horseshoe Gonads
    const gRadius = 6.5 * this.scale;
    const gDist = 11 * this.scale;
    for (let a = 0; a < 4; a++) {
      const angle = (a * Math.PI) / 2 + Math.PI / 4;
      const gx = Math.cos(angle) * gDist;
      const gy = Math.sin(angle) * gDist - bellHeight * 0.4;

      ctx.beginPath();
      ctx.arc(gx, gy, gRadius, angle, angle + Math.PI * 1.5);
      ctx.strokeStyle = isBioluminescent ? '#ea80fc' : 'rgba(234, 128, 252, 0.8)';
      ctx.lineWidth = 2.2 * this.scale;
      ctx.stroke();
    }

    // 5. Selection Ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, -bellHeight * 0.4, bellRadius + 14, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.0;
      ctx.lineDashOffset = -performance.now() * 0.012;
      ctx.setLineDash([7, 5]);
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Floating Heart
    if (this.heartTimer > 0) {
      this.drawHeart(ctx, 0, -bellHeight * 0.85);
    }

    ctx.restore();

    // 7. Draw world-space tentacles
    ctx.save();
    for (const tentacle of this.tentacles) {
      ctx.beginPath();
      ctx.moveTo(tentacle.points[0].x, tentacle.points[0].y);
      for (let s = 1; s < tentacle.points.length; s++) {
        const pt = tentacle.points[s];
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = isBioluminescent ? 'rgba(224, 64, 251, 0.5)' : 'rgba(200, 230, 255, 0.45)';
      ctx.lineWidth = 1.2 * this.scale;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y - (2.0 - this.heartTimer) * 12);
    const alpha = Math.min(1, this.heartTimer);
    ctx.globalAlpha = alpha;

    ctx.fillStyle = '#ff4081';
    ctx.beginPath();
    const s = 0.8;
    ctx.scale(s, s);
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -10, -15, 5, 0, 15);
    ctx.bezierCurveTo(15, 5, 10, -10, 0, 0);
    ctx.fill();

    ctx.restore();
  }
}
