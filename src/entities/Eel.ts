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

/**
 * Sinuous long-bodied Eel (Blue Ribbon Eel & Green Moray Eel)
 * driven by a 18-segment world-space follow-the-leader vertebral chain.
 */
export class Eel {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public heading: number = 0;
  public targetHeading: number = 0;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 88;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  public wavePhase: number = Math.random() * Math.PI * 2;
  private segs: Vector2D[] = [];
  private segLen: number;
  private segCount: number = 18;
  private wanderTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'eel_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.92 + Math.random() * 0.18;

    this.pos = new Vector2D(x, y);
    const dir = Math.random() > 0.5 ? 1 : -1;
    this.facing = dir;
    this.heading = dir === 1 ? 0 : Math.PI;
    this.targetHeading = this.heading;
    this.vel = new Vector2D(dir * 0.85, 0);

    const totalLen = species.baseLength * this.scale;
    this.segLen = totalLen / (this.segCount - 1);
    for (let i = 0; i < this.segCount; i++) {
      this.segs.push(new Vector2D(x - dir * i * this.segLen, y));
    }
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.15);
    this.wavePhase += dt * (this.species.id === 'ribbon-eel' ? 4.4 : 3.2);
    if (this.heartTimer > 0) this.heartTimer -= dt;

    seekAndEatFood(this.pos, this.vel, foods, 140 * this.scale, 26 * this.scale, dt, 0.03, 0.025, () => {
      this.eatFood();
    });

    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 1.6 + Math.random() * 2.4;
      this.targetHeading += (Math.random() - 0.5) * 0.85;
    }

    // Smooth boundary arcing so the eel coils gracefully around tank walls!
    const padX = 110;
    const minY = h * 0.34;
    const floorY = h - Math.max(166, h * 0.24);
    const maxY = floorY - 14;
    if (this.pos.x < padX) this.targetHeading = Math.atan2(this.pos.y < h * 0.65 ? 0.35 : -0.35, 1);
    else if (this.pos.x > w - padX) this.targetHeading = Math.atan2(this.pos.y < h * 0.65 ? 0.35 : -0.35, -1);
    if (this.pos.y < minY) this.targetHeading = Math.atan2(0.45, Math.cos(this.heading) >= 0 ? 1 : -1);
    if (this.pos.y > maxY) this.targetHeading = Math.atan2(-0.45, Math.cos(this.heading) >= 0 ? 1 : -1);

    // Shortest-angle smooth turning
    let diff = this.targetHeading - this.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heading += diff * Math.min(1, dt * 1.9);

    const speed = this.species.swimSpeed.min * 1.15;
    const weave = Math.sin(this.wavePhase) * 0.22;
    this.vel.x = Math.cos(this.heading + weave * 0.25) * speed;
    this.vel.y = Math.sin(this.heading + weave * 0.25) * speed;

    this.pos.x += this.vel.x * dt * 52;
    this.pos.y += this.vel.y * dt * 52;
    this.pos.x = Math.max(40, Math.min(w - 40, this.pos.x));
    this.pos.y = Math.max(85, Math.min(floorY, this.pos.y));
    this.facing = this.vel.x >= 0 ? 1 : -1;

    // Follow-the-leader vertebral spine with traveling anguilliform sine wave
    this.segs[0].set(this.pos.x, this.pos.y);
    for (let i = 1; i < this.segs.length; i++) {
      const prev = this.segs[i - 1];
      const curr = this.segs[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const waveAmt = Math.sin(this.wavePhase - i * 0.58) * (i / this.segs.length) * (this.species.id === 'ribbon-eel' ? 2.4 : 1.4);
      curr.x = prev.x + (dx / dist) * this.segLen + nx * waveAmt;
      curr.y = prev.y + (dy / dist) * this.segLen + ny * waveAmt;
    }
  }

  public updatePreview(delta: number, headX: number, centerY: number): void {
    const dt = Math.min(0.05, delta);
    this.wavePhase += dt * (this.species.id === 'ribbon-eel' ? 4.4 : 3.2);
    this.facing = 1;
    this.heading = 0;
    const headY = centerY + Math.sin(this.wavePhase) * 3.5;
    this.pos.set(headX, headY);
    const amp = this.species.id === 'ribbon-eel' ? 11 : 7;
    for (let i = 0; i < this.segs.length; i++) {
      const frac = i / Math.max(1, this.segs.length - 1);
      this.segs[i].set(
        headX - i * this.segLen,
        centerY + Math.sin(this.wavePhase - i * 0.55) * (amp * (0.25 + frac * 0.75))
      );
    }
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 32 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 52 * this.scale, tankHeight, 0.22, 6, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBio: boolean = false): void {
    const isRibbon = this.species.id === 'ribbon-eel';
    const maxW = (isRibbon ? 6.2 : 10.5) * this.scale;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Continuous rippling dorsal fin crest along entire spine
    ctx.beginPath();
    for (let i = 1; i < this.segs.length; i++) {
      const p = this.segs[i];
      const prev = this.segs[i - 1];
      const ang = Math.atan2(prev.y - p.y, prev.x - p.x);
      const t = i / (this.segs.length - 1);
      const w = maxW * (1 - t * 0.65);
      const fx = p.x + Math.cos(ang - Math.PI * 0.5) * (w * 0.9 + (isRibbon ? 5 : 4) * this.scale);
      const fy = p.y + Math.sin(ang - Math.PI * 0.5) * (w * 0.9 + (isRibbon ? 5 : 4) * this.scale);
      if (i === 1) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    for (let i = this.segs.length - 1; i >= 1; i--) {
      ctx.lineTo(this.segs[i].x, this.segs[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = isRibbon ? (isBio ? '#e8d068' : '#d6b647') : '#5d7344';
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;

    // 2. Sculpted tapering body drawn segment-by-segment
    for (let i = this.segs.length - 2; i >= 0; i--) {
      const p0 = this.segs[i];
      const p1 = this.segs[i + 1];
      const t = i / (this.segs.length - 1);
      const w = Math.max(1.8, maxW * 1.45 * (1 - Math.pow(t, 1.35) * 0.86));
      ctx.strokeStyle = isRibbon ? (i % 2 === 0 ? '#2b6cb0' : '#255da0') : (i % 2 === 0 ? '#4d663c' : '#405731');
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Subtle dorsal sheen
      ctx.strokeStyle = isRibbon ? 'rgba(130, 198, 255, 0.25)' : 'rgba(182, 204, 128, 0.16)';
      ctx.lineWidth = Math.max(0.8, w * 0.28);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y - w * 0.18);
      ctx.lineTo(p1.x, p1.y - w * 0.18);
      ctx.stroke();
    }

    // 3. Sculpted Eel Head, Jaw & Eye
    const head = this.segs[0];
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(this.heading);

    ctx.fillStyle = isRibbon ? '#255da0' : '#4d663c';
    ctx.beginPath();
    ctx.ellipse(2, 0, (isRibbon ? 9 : 12) * this.scale, (isRibbon ? 5 : 7.5) * this.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ribbon eel yellow nasal flare!
    if (isRibbon) {
      ctx.fillStyle = '#e0c048';
      ctx.beginPath();
      ctx.moveTo(8 * this.scale, -2 * this.scale);
      ctx.lineTo(13 * this.scale, -5 * this.scale);
      ctx.lineTo(10 * this.scale, 0);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle open mouth line
    ctx.strokeStyle = 'rgba(20, 26, 20, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, 2 * this.scale);
    ctx.lineTo((isRibbon ? 10 : 12) * this.scale, 2.5 * this.scale);
    ctx.stroke();

    // Eye
    ctx.fillStyle = '#d4c37a';
    ctx.beginPath();
    ctx.arc(4 * this.scale, -2.2 * this.scale, 2.1 * this.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c1012';
    ctx.beginPath();
    ctx.arc(4.3 * this.scale, -2.2 * this.scale, 1.1 * this.scale, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 24);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -24, this.heartTimer, this.scale);
    }

    ctx.restore();
    ctx.restore();
  }
}
