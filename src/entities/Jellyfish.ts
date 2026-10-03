import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood } from '../types.ts';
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

  public hunger: number = 90;
  public mood: FishMood = 'happy';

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

  public update(delta: number, w: number, h: number): void {
    this.pulsePhase += delta * this.pulseSpeed;

    // Rhythmic pulse calculation: rapid contraction, slow gentle relaxation
    const rawPulse = Math.sin(this.pulsePhase);
    this.bellContraction = Math.max(0, rawPulse);

    // Propulsion impulse during contraction phase
    if (rawPulse > 0.4) {
      const impulse = 0.5 * this.scale * delta * 60;
      this.vel.x += Math.cos(this.heading) * impulse * 0.08;
      this.vel.y += Math.sin(this.heading) * impulse * 0.08;
    }

    // Water drag
    this.vel.mult(0.965);

    // Natural buoyancy: slight upward/hover drift
    this.vel.y += -0.015;

    // Gentle boundary steering
    const pad = 60;
    if (this.pos.x < pad) this.vel.x += 0.05;
    if (this.pos.x > w - pad) this.vel.x -= 0.05;
    if (this.pos.y < 80) {
      this.vel.y += 0.06;
      this.heading = Math.PI / 2 + (Math.random() - 0.5);
    }
    if (this.pos.y > h - 110) {
      this.vel.y -= 0.06;
      this.heading = -Math.PI / 2 + (Math.random() - 0.5);
    }

    this.pos.add(this.vel);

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
        const wave = Math.sin(this.pulsePhase * 0.8 + s * 0.6) * 2.5;

        const dx = curr.x - prev.x + wave;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.01) {
          curr.x = prev.x + (dx / dist) * segLen;
          curr.y = prev.y + (dy / dist) * segLen;
        }
      }
    }
  }

  public isPointInside(x: number, y: number): boolean {
    const r = 35 * this.scale;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= r;
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    soundManager.playEat();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBioluminescent: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.rotate(this.heading + Math.PI / 2);

    const bellRadius = 36 * this.scale * (1 - this.bellContraction * 0.25);
    const bellHeight = 32 * this.scale * (1 + this.bellContraction * 0.35);

    // 1. Trailing Gossamer Tentacles
    ctx.save();
    ctx.restore(); // Tentacles drawn in world coords below

    // 2. Translucent Bell Dome (Gradient)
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

    // 3. Four Horseshoe Gonads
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

    // 4. Selection Ring
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, -bellHeight * 0.4, bellRadius + 14, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
    }

    ctx.restore();

    // Draw world-space tentacles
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
}
