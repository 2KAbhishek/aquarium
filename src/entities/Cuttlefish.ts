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

/**
 * Flamboyant / Reef Cuttlefish rendered in an authentic 3/4 lateral side-view:
 * plump arched dorsal mantle, pale ventral underside, single continuous undulating
 * lateral fin skirt (plus faint far-side edge), tucked broad head with siphon tube,
 * fleshy forward-draped arm cone with peeking feeding tentacles, vivid pulsing
 * chromatophore zebra/amber bands, and raised golden-iris eye with W-shaped pupil.
 */
export class Cuttlefish {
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
  public hunger: number = 85;
  public mood: FishMood = 'happy';

  public skirtPhase: number = Math.random() * 10;
  public colorShiftPhase: number = Math.random() * 10;
  public jetTimer: number = 0;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'cuttle_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.58, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.18);
    this.skirtPhase += delta * 6.8;
    this.colorShiftPhase += delta * 2.1;

    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      140 * this.scale,
      26 * this.scale,
      dt,
      0.04,
      0.03,
      () => this.eatFood()
    );

    // Gentle hover propulsion with occasional soft siphon pulses
    const dtScale = dt * 60;
    this.jetTimer += dt;
    if (this.jetTimer > 2.4) {
      this.jetTimer = 0;
      this.vel.x += this.facing * 0.34;
    }
    this.vel.mult(Math.pow(0.976, dtScale));

    const floorY = h - Math.max(168, h * 0.24);
    if (this.pos.y < 120) this.vel.y += 0.04 * dtScale;
    if (this.pos.y > floorY - 22) this.vel.y -= 0.04 * dtScale;

    const pad = 95 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * dtScale;
    }

    this.vel.limit(1.15);
    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      48 * this.scale,
      0.3,
      () => {},
      0.8
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > floorY) {
      this.pos.y = floorY;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.2) this.targetFacing = 1;
    else if (this.vel.x < -0.2) this.targetFacing = -1;

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 3.6);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.15);
    const targetPitch = Math.max(-0.22, Math.min(0.22, rawPitch * 0.45)) + Math.sin(this.skirtPhase * 0.25) * 0.03;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 4);

    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 38 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 44 * this.scale, tankHeight, 0.34, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    const wave = this.skirtPhase;
    const pulse = this.colorShiftPhase;
    const armDroop = Math.sin(wave * 0.45) * 1.8;

    // 1. Subtle far-side undulating fin margin peeking behind upper rear mantle
    ctx.beginPath();
    ctx.moveTo(8, -11.5);
    const backSteps = 12;
    for (let s = 0; s <= backSteps; s++) {
      const t = s / backSteps;
      const x = 8 - t * 44;
      const ripple = Math.sin(wave + s * 0.8 + 1.4) * 1.6;
      const arch = Math.sin(t * Math.PI) * 3.8;
      ctx.lineTo(x, -11.5 + t * 5.2 - arch + ripple);
    }
    ctx.lineTo(-34, -2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(122, 68, 86, 0.42)';
    ctx.fill();

    // 2. Far-side draped fleshy arm lobe (darkened behind near arms)
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.bezierCurveTo(26, 6, 35, 11 + armDroop, 40, 15.5 + armDroop);
    ctx.quadraticCurveTo(32, 16 + armDroop * 0.6, 22, 12.5);
    ctx.quadraticCurveTo(14, 10, 12, 4);
    ctx.closePath();
    ctx.fillStyle = '#361c28';
    ctx.fill();

    // 3. Small conical ventral siphon (funnel) peeking beneath head collar
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.lineTo(18, 12.5);
    ctx.quadraticCurveTo(15, 15.2, 8.5, 10.5);
    ctx.closePath();
    ctx.fillStyle = '#8b6a72';
    ctx.fill();

    // 4. Sculpted plump side-profile mantle body (arched back, blunt tail, flat pale belly)
    const traceMantle = () => {
      ctx.beginPath();
      // Mantle collar dorsal edge -> plump arched spine -> blunt rounded posterior tip -> pale flat belly
      ctx.moveTo(12, -10.5);
      ctx.bezierCurveTo(2, -17.5, -18, -15.5, -34, -6.5);
      ctx.bezierCurveTo(-40.5, -2.5, -40.5, 3.5, -33, 6.5);
      ctx.bezierCurveTo(-20, 11.2, -2, 11.8, 11, 7.8);
      ctx.quadraticCurveTo(14.5, -1, 12, -10.5);
      ctx.closePath();
    };

    traceMantle();
    const mantleGrad = ctx.createLinearGradient(0, -17, 0, 12);
    mantleGrad.addColorStop(0, '#2a1622');
    mantleGrad.addColorStop(0.32, '#4e2738');
    mantleGrad.addColorStop(0.62, '#6b3844');
    mantleGrad.addColorStop(0.84, '#b8968a');
    mantleGrad.addColorStop(1, '#e6d8cc');
    ctx.fillStyle = mantleGrad;
    ctx.fill();

    // 5. Living Flamboyant Cuttlefish chromatophore ripples clipped to mantle
    ctx.save();
    traceMantle();
    ctx.clip();

    // Soft pale countershading belly rim
    ctx.fillStyle = 'rgba(244, 232, 220, 0.56)';
    ctx.beginPath();
    ctx.moveTo(-40, 4.5);
    ctx.quadraticCurveTo(-16, 13.5, 14, 6.5);
    ctx.lineTo(14, 15);
    ctx.lineTo(-42, 15);
    ctx.closePath();
    ctx.fill();

    // Flowing dark sepia + warm ochre/crimson tiger-zebra bands (Metasepia pfefferi waves)
    for (let b = 0; b < 6; b++) {
      const bx = -33 + b * 8.4 + Math.sin(pulse * 1.15 + b * 0.7) * 2.2;
      const bandAlpha = 0.42 + 0.34 * Math.sin(pulse * 1.6 + b * 0.95);
      ctx.strokeStyle = b % 2 === 0
        ? `rgba(222, 166, 72, ${bandAlpha})`
        : `rgba(218, 86, 108, ${bandAlpha * 0.9})`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, -16);
      ctx.bezierCurveTo(bx - 3.5, -6, bx + 4.5, 1, bx + 1.0, 9);
      ctx.stroke();

      // Thin velvety dark border beside each glowing band for high organic contrast
      ctx.strokeStyle = 'rgba(24, 12, 20, 0.46)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx + 2.6, -15);
      ctx.bezierCurveTo(bx - 0.8, -6, bx + 6.5, 1, bx + 3.2, 8);
      ctx.stroke();
    }

    // Subtle organic raised dorsal skin papillae speckles
    ctx.fillStyle = 'rgba(248, 224, 198, 0.36)';
    for (const sp of [
      { x: -25, y: -6.5, r: 1.5 }, { x: -15, y: -9.5, r: 1.9 }, { x: -5, y: -11, r: 2.0 },
      { x: 4, y: -8.5, r: 1.6 }, { x: -20, y: -2.0, r: 1.3 }, { x: -8, y: -3.5, r: 1.5 },
      { x: -30, y: -1.5, r: 1.2 }, { x: 2, y: -2.0, r: 1.4 }
    ]) {
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, sp.r * 1.4, sp.r * 0.72, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet sunlit dorsal curvature highlight
    ctx.fillStyle = 'rgba(255, 240, 224, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-9, -11.8, 17, 3.2, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Subtle recessed mantle collar edge shadow
    ctx.strokeStyle = 'rgba(18, 10, 16, 0.45)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(12, -11);
    ctx.quadraticCurveTo(14.5, -1, 10.8, 8.5);
    ctx.stroke();
    ctx.restore();

    // Gentle contour rim
    traceMantle();
    ctx.strokeStyle = 'rgba(22, 12, 18, 0.34)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 6. Single continuous undulating lateral ribbon skirt fin along lower flank
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(9.5, 4.2);
    const finSteps = 18;
    for (let s = 0; s <= finSteps; s++) {
      const t = s / finSteps;
      const fx = 9.5 - t * 47.5;
      const envelope = Math.sin(t * Math.PI);
      const ripple = Math.sin(wave + s * 0.72) * (2.6 + envelope * 2.2);
      const fy = 6.2 + envelope * 5.2 + ripple;
      ctx.lineTo(fx, fy);
    }
    ctx.lineTo(-37.5, 1.5);
    ctx.quadraticCurveTo(-20, 7.5, 9.5, 4.2);
    ctx.closePath();

    const skirtGrad = ctx.createLinearGradient(0, 2, 0, 15);
    skirtGrad.addColorStop(0, 'rgba(196, 134, 126, 0.56)');
    skirtGrad.addColorStop(0.6, 'rgba(232, 176, 160, 0.44)');
    skirtGrad.addColorStop(1, 'rgba(255, 226, 206, 0.65)');
    ctx.fillStyle = skirtGrad;
    ctx.fill();

    // Signature luminous pink-amber wavy margin trim (Metasepia pfefferi edge!)
    ctx.beginPath();
    for (let s = 0; s <= finSteps; s++) {
      const t = s / finSteps;
      const fx = 9.5 - t * 47.5;
      const envelope = Math.sin(t * Math.PI);
      const ripple = Math.sin(wave + s * 0.72) * (2.6 + envelope * 2.2);
      const fy = 6.2 + envelope * 5.2 + ripple;
      if (s === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.strokeStyle = 'rgba(246, 168, 178, 0.88)';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // 7. Broad muscular head tucked smoothly into collar
    ctx.beginPath();
    ctx.moveTo(10, -9.8);
    ctx.bezierCurveTo(18, -11.5, 25.5, -7.8, 27, 0.5);
    ctx.bezierCurveTo(25.5, 7.2, 17.5, 9.8, 10, 7.6);
    ctx.closePath();
    const headGrad = ctx.createLinearGradient(10, -10, 26, 8);
    headGrad.addColorStop(0, '#492534');
    headGrad.addColorStop(0.55, '#683642');
    headGrad.addColorStop(1, '#8a5256');
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Soft pale cheek / sub-ocular glow
    ctx.fillStyle = 'rgba(232, 198, 178, 0.36)';
    ctx.beginPath();
    ctx.ellipse(18.5, 4.2, 5.2, 2.2, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // 8. Paired pale coiled feeding tentacle tips peeking from center of arm cone
    ctx.strokeStyle = 'rgba(242, 212, 192, 0.82)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, 3.5);
    ctx.quadraticCurveTo(36, 7.5 + armDroop * 0.6, 44.5, 11.2 + armDroop * 0.9);
    ctx.stroke();

    // 9. Fleshy forward-draped lateral arm cone (3 layered overlapping banded arms!)
    const arms = [
      { y0: -2.0, cx: 31, cy: 1.5, tx: 42.5, ty: 8.5, w: 4.8, c1: '#5a2d3b', c2: '#cf9658' },
      { y0: 0.8, cx: 30, cy: 5.5, tx: 41.2, ty: 12.8, w: 5.4, c1: '#492230', c2: '#d46b74' },
      { y0: 4.0, cx: 28, cy: 9.8, tx: 37.5, ty: 16.2, w: 4.6, c1: '#3b1c28', c2: '#d8a66c' },
    ];
    for (const a of arms) {
      ctx.beginPath();
      ctx.moveTo(19, a.y0 - a.w * 0.55);
      ctx.quadraticCurveTo(a.cx, a.cy - a.w * 0.45 + armDroop * 0.4, a.tx, a.ty + armDroop);
      ctx.quadraticCurveTo(a.cx - 3, a.cy + a.w * 0.58 + armDroop * 0.45, 18.5, a.y0 + a.w * 0.65);
      ctx.closePath();
      const armGrad = ctx.createLinearGradient(19, a.y0, a.tx, a.ty);
      armGrad.addColorStop(0, a.c1);
      armGrad.addColorStop(0.58, a.c2);
      armGrad.addColorStop(1, '#3a1a25');
      ctx.fillStyle = armGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(28, 14, 20, 0.35)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      // Subtle ivory band across outer arm tip
      ctx.strokeStyle = 'rgba(246, 224, 198, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(a.cx + 2, a.cy - 0.5 + armDroop * 0.45);
      ctx.lineTo(a.cx - 0.5, a.cy + 3.2 + armDroop * 0.45);
      ctx.stroke();
    }

    // 10. Distinctive raised ocular brow turret & golden-iris W-shaped pupil eye
    // Brow ridge shading
    ctx.fillStyle = '#381c28';
    ctx.beginPath();
    ctx.ellipse(17.5, -5.2, 6.2, 4.6, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Warm golden-amber iris
    ctx.fillStyle = '#ccb062';
    ctx.beginPath();
    ctx.ellipse(18.0, -4.8, 4.2, 3.6, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Crisp iconic horizontal W-shaped pupil
    ctx.strokeStyle = '#0e0c10';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(15.2, -5.0);
    ctx.lineTo(16.6, -3.5);
    ctx.lineTo(18.0, -5.8);
    ctx.lineTo(19.4, -3.5);
    ctx.lineTo(20.8, -5.0);
    ctx.stroke();

    // Subtle upper eyelid crease & catchlight
    ctx.strokeStyle = 'rgba(26, 14, 20, 0.65)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(18.0, -4.8, 4.3, Math.PI * 1.05, Math.PI * 1.92);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.arc(16.6, -6.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 44);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -34, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
