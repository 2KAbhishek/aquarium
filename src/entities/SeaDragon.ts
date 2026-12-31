import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  clampBoundaryX,
  update3DTurning,
  drawCreatureShadow
} from './EntityUtils.ts';

interface LeafAppendage {
  x: number;
  y: number;
  angle: number;
  len: number;
  width: number;
  lobes: number;
  phase: number;
  layer: 'back' | 'front';
  tint: string;
}

/**
 * Leafy Sea Dragon (Phycodurus eques):
 * Golden-olive armored arched body with slender tubular snout, tiny translucent
 * fluttering dorsal and pectoral fins, and drifting kelp-like leaf appendages.
 */
export class SeaDragon {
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

  public age: number = 0;
  public hunger: number = 86;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  public finFlutter: number = Math.random() * 10;
  public driftPhase: number = Math.random() * Math.PI * 2;
  private leaves: LeafAppendage[];

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'seadragon_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.92 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.3, 0);

    // Kelp-like leafy fronds arranged along crown, nape, spine, belly, and tail
    this.leaves = [
      // Back-layer fronds (slightly darker olive-umber for depth)
      { x: 20, y: -9, angle: -1.9, len: 15, width: 5.5, lobes: 3, phase: 0.2, layer: 'back', tint: '#7b6c2c' },
      { x: 2, y: -11, angle: -1.55, len: 21, width: 7.5, lobes: 4, phase: 1.1, layer: 'back', tint: '#6f6127' },
      { x: -16, y: -5, angle: -1.95, len: 18, width: 6.5, lobes: 3, phase: 2.0, layer: 'back', tint: '#6a5c24' },
      { x: -8, y: 9, angle: 1.9, len: 17, width: 6.0, lobes: 3, phase: 2.8, layer: 'back', tint: '#6e5e25' },
      { x: -28, y: 4, angle: 2.35, len: 15, width: 5.2, lobes: 3, phase: 3.6, layer: 'back', tint: '#665622' },
      // Front-layer fronds (golden-olive & amber tips)
      { x: 24, y: -6, angle: -1.35, len: 13, width: 4.8, lobes: 2, phase: 0.6, layer: 'front', tint: '#9f8b38' },
      { x: 10, y: -12, angle: -1.25, len: 22, width: 7.8, lobes: 4, phase: 1.5, layer: 'front', tint: '#a8923a' },
      { x: -6, y: -8, angle: -1.7, len: 24, width: 8.2, lobes: 4, phase: 2.4, layer: 'front', tint: '#9d8734' },
      { x: -22, y: -1, angle: -2.25, len: 19, width: 6.8, lobes: 3, phase: 3.1, layer: 'front', tint: '#957e30' },
      { x: 6, y: 11, angle: 1.55, len: 19, width: 6.8, lobes: 3, phase: 1.8, layer: 'front', tint: '#978031' },
      { x: -16, y: 8, angle: 2.1, len: 21, width: 7.2, lobes: 4, phase: 2.9, layer: 'front', tint: '#8e772d' },
      { x: -34, y: 1, angle: 2.65, len: 16, width: 5.6, lobes: 3, phase: 4.0, layer: 'front', tint: '#89722b' },
      { x: 22, y: 4, angle: 1.2, len: 11, width: 3.8, lobes: 2, phase: 0.9, layer: 'front', tint: '#a68d3a' },
    ];
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.14);
    this.finFlutter += dt * 26.0; // Delicate ~20Hz transparent fin buzz
    this.driftPhase += dt * 1.15;

    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      115 * this.scale,
      24 * this.scale,
      dt,
      0.025,
      0.02,
      () => this.eatFood()
    );

    const dtScale = dt * 60;
    // Buoyant kelp-drifting propulsion
    this.vel.x += this.targetFacing * 0.008 * dtScale;
    this.vel.y += Math.sin(this.driftPhase) * 0.004 * dtScale;
    this.vel.mult(Math.pow(0.972, dtScale));

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.03 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.03 * dtScale;
    }

    const floorY = h - Math.max(180, h * 0.252);
    if (this.pos.y < 115) this.vel.y += 0.025 * dtScale;
    if (this.pos.y > floorY - 22) this.vel.y -= 0.025 * dtScale;

    this.vel.limit(0.68);
    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= dt;
    const hitWall = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      58 * this.scale,
      0.28,
      (t) => { this.turnLockTimer = t; },
      1.1
    );
    if (hitWall !== 0) this.targetFacing = hitWall;

    this.pos.y = Math.max(80, Math.min(floorY, this.pos.y));

    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.18 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.9;
      } else if (this.vel.x < -0.18 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.9;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, dt, 3.2);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.08);
    const targetPitch = Math.max(-0.22, Math.min(0.22, rawPitch * 0.45)) + Math.sin(this.driftPhase * 0.8) * 0.04;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 4);

    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 40 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 48 * this.scale, tankHeight, 0.28, 10, sandY);
  }

  private drawLeaf(ctx: CanvasRenderingContext2D, leaf: LeafAppendage): void {
    const sway = Math.sin(this.driftPhase * 1.45 + leaf.phase) * 0.14;
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.angle + sway);

    // Delicate stalk
    ctx.strokeStyle = 'rgba(138, 118, 48, 0.82)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(leaf.len * 0.28, Math.sin(leaf.phase) * 1.8, leaf.len * 0.45, 0);
    ctx.stroke();

    // Multi-lobed kelp blade with soft translucent sheen
    ctx.beginPath();
    const startX = leaf.len * 0.3;
    ctx.moveTo(startX, 0);
    const bladeLen = leaf.len * 0.88;
    for (let i = 1; i <= leaf.lobes; i++) {
      const t = i / leaf.lobes;
      const lx = startX + bladeLen * t;
      const amp = Math.sin(t * Math.PI) * leaf.width;
      const midX = startX + bladeLen * (t - 0.5 / leaf.lobes);
      ctx.quadraticCurveTo(midX, -amp * 1.15, lx, -amp * 0.32);
    }
    ctx.quadraticCurveTo(startX + bladeLen * 1.12, 0, startX + bladeLen, bladeLen * 0.04);
    for (let i = leaf.lobes; i >= 1; i--) {
      const t = i / leaf.lobes;
      const midX = startX + bladeLen * (t - 0.5 / leaf.lobes);
      const prevX = startX + bladeLen * (t - 1 / leaf.lobes);
      const amp = Math.sin(t * Math.PI) * leaf.width * 0.92;
      ctx.quadraticCurveTo(midX, amp * 1.12, prevX, prevX === startX ? 0 : amp * 0.28);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(startX, 0, startX + bladeLen, 0);
    grad.addColorStop(0, leaf.tint);
    grad.addColorStop(0.65, leaf.layer === 'front' ? 'rgba(182, 160, 68, 0.88)' : 'rgba(130, 114, 48, 0.78)');
    grad.addColorStop(1, leaf.layer === 'front' ? 'rgba(205, 184, 88, 0.62)' : 'rgba(116, 102, 42, 0.56)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Central leaf midrib vein
    ctx.strokeStyle = 'rgba(222, 206, 122, 0.35)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(startX + bladeLen * 0.9, 0);
    ctx.stroke();

    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.26 + 0.74 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    // 1. Back kelp leaf appendages
    for (const leaf of this.leaves) {
      if (leaf.layer === 'back') this.drawLeaf(ctx, leaf);
    }

    // 2. Fluttering translucent dorsal & pectoral fins
    const buzz = Math.sin(this.finFlutter) * 0.25;
    ctx.save();
    ctx.translate(0, -10.5);
    ctx.rotate(-0.18 + buzz * 0.4);
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.bezierCurveTo(-5, -9, 5, -9.5, 7, 1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(235, 224, 178, 0.32)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 236, 198, 0.5)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(16, 1);
    ctx.rotate(0.2 + buzz * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -5, -8, -1);
    ctx.quadraticCurveTo(-5, 5, 0, 0);
    ctx.fillStyle = 'rgba(238, 228, 184, 0.34)';
    ctx.fill();
    ctx.restore();

    // 3. Arched armored sea dragon body, curved neck, slender tubular snout & tapering tail
    const traceBody = () => {
      ctx.beginPath();
      // Snout tip -> dorsal crown -> arched belly-back -> tapering tail
      ctx.moveTo(46, -5.5);
      ctx.lineTo(31, -7.2);
      ctx.quadraticCurveTo(25, -13, 19, -8.5);
      ctx.bezierCurveTo(10, -14.5, -6, -13, -20, -4.5);
      ctx.quadraticCurveTo(-34, 1, -47, 5.5);
      ctx.quadraticCurveTo(-34, 5.5, -20, 6.5);
      ctx.bezierCurveTo(-4, 14.5, 11, 13.5, 18, 4.5);
      ctx.quadraticCurveTo(24, -1.5, 31, -3.5);
      ctx.lineTo(46, -3.2);
      ctx.closePath();
    };

    traceBody();
    const bodyGrad = ctx.createLinearGradient(0, -14, 0, 14);
    bodyGrad.addColorStop(0, '#a38e3d');
    bodyGrad.addColorStop(0.38, '#c9b15c');
    bodyGrad.addColorStop(0.75, '#8f7730');
    bodyGrad.addColorStop(1, '#58491d');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Bony transverse armor plates & pale cream stripes clipped to body
    ctx.save();
    traceBody();
    ctx.clip();
    ctx.strokeStyle = 'rgba(72, 58, 22, 0.35)';
    ctx.lineWidth = 0.85;
    for (let x = -38; x <= 18; x += 5.5) {
      ctx.beginPath();
      ctx.moveTo(x, -15);
      ctx.quadraticCurveTo(x + 2, 0, x - 1, 15);
      ctx.stroke();
    }
    // Delicate iridescent turquoise/cream bars along upper flank
    ctx.strokeStyle = 'rgba(182, 222, 206, 0.44)';
    ctx.lineWidth = 1.15;
    for (let x = -14; x <= 14; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, -11);
      ctx.quadraticCurveTo(x + 1.5, -2, x - 0.5, 7);
      ctx.stroke();
    }
    // Fine pale speckles across head and snout
    ctx.fillStyle = 'rgba(244, 232, 186, 0.48)';
    for (const sp of [
      { x: 24, y: -5.5 }, { x: 28, y: -4.8 }, { x: 33, y: -5.4 },
      { x: 18, y: -1.5 }, { x: 12, y: 3.5 }, { x: 4, y: 6.2 }, { x: -4, y: 4.8 }
    ]) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    traceBody();
    ctx.strokeStyle = 'rgba(62, 50, 18, 0.42)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Subtle snout trumpet lip
    ctx.fillStyle = '#c4ab58';
    ctx.beginPath();
    ctx.ellipse(46.2, -4.3, 1.3, 1.85, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Sharp little eye with amber ring
    ctx.beginPath();
    ctx.arc(26.5, -6.2, 2.35, 0, Math.PI * 2);
    ctx.fillStyle = '#c9a64e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(26.8, -6.2, 1.35, 0, Math.PI * 2);
    ctx.fillStyle = '#0e1112';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(26.2, -6.8, 0.55, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();

    // 4. Front kelp leaf appendages
    for (const leaf of this.leaves) {
      if (leaf.layer === 'front') this.drawLeaf(ctx, leaf);
    }

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 44);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -34, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
