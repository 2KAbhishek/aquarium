import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class EagleRay {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public pitch: number = 0;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public hunger: number = 88;
  public mood: FishMood = 'happy';

  public wingPhase: number = Math.random() * Math.PI * 2;
  public wingSpeed: number = 2.2;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'ray_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Aero (Eagle Ray)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 1.2, 0);
  }

  public update(delta: number, w: number, h: number): void {
    this.wingPhase += delta * this.wingSpeed;

    // Wing flight wave propulsion
    this.vel.x += this.facing * 0.05 * delta * 60;
    this.vel.mult(0.98);

    // Hover bounds
    if (this.pos.y < 110) this.vel.y += 0.08;
    if (this.pos.y > h - 130) this.vel.y -= 0.08;

    const pad = 120 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.28;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.28;
    }

    this.pos.add(this.vel);

    // Hard boundary clamping & deflection
    const minX = 70 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.35, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.35, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
    }

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 110) {
      this.pos.y = h - 110;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    // Facing & 3D Turning with hysteresis
    if (this.vel.x > 0.25) this.targetFacing = 1;
    else if (this.vel.x < -0.25) this.targetFacing = -1;

    const turnSpeed = 4.5;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    this.pitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.6));

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number): boolean {
    const r = 52 * this.scale;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= r;
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
    const shadowAlpha = 0.35 * heightFactor;
    const shadowW = 75 * this.scale * (0.6 + heightFactor * 0.4);
    const shadowH = shadowW * 0.32;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 10);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, shadowW);
    grad.addColorStop(0, `rgba(8, 16, 28, ${shadowAlpha})`);
    grad.addColorStop(0.5, `rgba(8, 16, 28, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, 'rgba(8, 16, 28, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX * this.scale, this.scale);

    const wingWave = Math.sin(this.wingPhase) * 14;

    // 1. Long Slender Whip Tail
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.quadraticCurveTo(-90, Math.sin(this.wingPhase * 0.7) * 8, -135, Math.cos(this.wingPhase * 0.7) * 12);
    ctx.strokeStyle = '#0a1020';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 2. Diamond Body & Pectoral Wings
    ctx.beginPath();
    // Snout
    ctx.moveTo(48, 0);
    // Upper Wing Tip
    ctx.quadraticCurveTo(10, -22 + wingWave * 0.6, -10, -42 + wingWave);
    // Trailing Wing Edge to Pelvic Fin
    ctx.quadraticCurveTo(-26, -18 + wingWave * 0.3, -45, 0);
    // Lower Wing Tip
    ctx.quadraticCurveTo(-26, 18 - wingWave * 0.3, -10, 42 - wingWave);
    // Leading Wing Edge to Snout
    ctx.quadraticCurveTo(10, 22 - wingWave * 0.6, 48, 0);
    ctx.closePath();

    const rayGrad = ctx.createRadialGradient(4, 0, 8, 0, 0, 48);
    rayGrad.addColorStop(0, '#1a237e');
    rayGrad.addColorStop(0.65, '#0d1b54');
    rayGrad.addColorStop(1, '#050c26');

    ctx.fillStyle = rayGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. White Dotted Ring Pattern (Eagle Ray Signature Spots)
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    const spotOffsets = [
      { x: -5, y: -15 }, { x: -12, y: -25 }, { x: -20, y: -10 },
      { x: 5, y: -10 }, { x: -8, y: 0 }, { x: -25, y: 0 },
      { x: 5, y: 10 }, { x: -5, y: 15 }, { x: -12, y: 25 }, { x: -20, y: 10 }
    ];
    for (const sp of spotOffsets) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 4. Snout & Eyes
    ctx.beginPath();
    ctx.arc(36, -8, 2.0, 0, Math.PI * 2);
    ctx.arc(36, 8, 2.0, 0, Math.PI * 2);
    ctx.fillStyle = '#050a15';
    ctx.fill();

    // Selection ring
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
    }

    ctx.restore();
  }
}
