import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatFood,
  clampBoundaryX,
  update3DTurning,
  drawCreatureShadow
} from './EntityUtils.ts';

export class SeaTurtle {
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
  public hunger: number = 90;
  public mood: FishMood = 'happy';

  // Swimming flipper kinematics
  public strokePhase: number = Math.random() * Math.PI * 2;
  public strokeSpeed: number = 1.6;
  public breathTimer: number = 15 + Math.random() * 20; // Time until surfacing

  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'turtle_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Crush (Sea Turtle)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.8, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.15);
    this.strokePhase += delta * this.strokeSpeed;
    const flapPower = Math.max(0, Math.sin(this.strokePhase));

    // Food seeking & eating
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      160 * this.scale,
      32 * this.scale,
      delta,
      0.035,
      0.025,
      () => this.eatFood()
    );

    // Propulsion impulse during downstroke (gentle & rhythmic for an ancient sea turtle)
    const dtScale = delta * 60;
    this.vel.x += this.facing * flapPower * 0.025 * dtScale;
    this.vel.mult(Math.pow(0.975, dtScale));

    // Surfacing behavior to breathe air
    this.breathTimer -= delta;
    if (this.breathTimer <= 0) {
      // Gentle ascent toward surface
      this.vel.y += -0.025 * dtScale;
      if (this.pos.y <= 75) {
        // Reached surface! Take breath
        soundManager.playBubblePop();
        this.breathTimer = 30 + Math.random() * 30;
        this.mood = 'happy';
      }
    } else {
      // Gentle depth hover
      if (this.pos.y < 120) this.vel.y += 0.02 * dtScale;
      if (this.pos.y > h - 140) this.vel.y -= 0.03 * dtScale;
    }

    // Boundaries & Guidance
    const pad = 110 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * dtScale;
    }

    // Strict speed cap for serene, ancient turtle gliding
    this.vel.limit(1.25);

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    // Hard boundary clamping & deflection
    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      65 * this.scale,
      0.3,
      (t) => { this.turnLockTimer = t; },
      1.0
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 70) {
      this.pos.y = 70;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 110) {
      this.pos.y = h - 110;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    // Facing & 3D Turning with hysteresis & turn commitment (prevents direction jitter)
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.8;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.8;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.0);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    // Pitch
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    this.pitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.65));

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 50 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 65 * this.scale, tankHeight, 0.35, 12, sandY);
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

    const flipperAngle = Math.sin(this.strokePhase) * 0.45;

    // 1. Back Rear Flipper
    ctx.save();
    ctx.translate(-35, 12);
    ctx.rotate(0.3 + flipperAngle * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 7.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2d4029';
    ctx.fill();
    ctx.restore();

    // 2. Back Fore Flipper
    ctx.save();
    ctx.translate(14, 4);
    ctx.rotate(flipperAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(14, 28, 22, 42, 9, 49);
    ctx.bezierCurveTo(-5, 42, -5, 18, 0, 0);
    ctx.fillStyle = '#2a3d27';
    ctx.fill();
    ctx.restore();

    // 3. Tail
    ctx.beginPath();
    ctx.moveTo(-40, 2);
    ctx.lineTo(-49, 4);
    ctx.lineTo(-40, 6);
    ctx.closePath();
    ctx.fillStyle = '#3b5235';
    ctx.fill();

    // 4. Carapace Shell (Natural olive-umber domed shell)
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 25, 0, 0, Math.PI * 2);
    const shellGrad = ctx.createRadialGradient(-8, -10, 4, 0, 0, 44);
    shellGrad.addColorStop(0, '#6e7f52');
    shellGrad.addColorStop(0.45, '#465736');
    shellGrad.addColorStop(0.85, '#2b3822');
    shellGrad.addColorStop(1, '#1a2416');
    ctx.fillStyle = shellGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(182, 180, 132, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Central Vertebral Scutes & Costal Ribs
    const scuteCenters = [-24, -12, 0, 12, 24];
    for (const cx of scuteCenters) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3;
        const r = 7.2;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * (r * 0.72);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(205, 198, 152, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(205, 188, 130, 0.25)';
      ctx.fill();
      ctx.restore();

      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, side * 5.5);
        ctx.quadraticCurveTo(cx - 3, side * 14, cx - 6, side * 23);
        ctx.strokeStyle = 'rgba(195, 190, 145, 0.25)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    // 5. Textured Head & Neck
    ctx.beginPath();
    ctx.moveTo(35, 4);
    ctx.quadraticCurveTo(48, -4, 58, 2);
    ctx.quadraticCurveTo(62, 8, 54, 14);
    ctx.quadraticCurveTo(42, 16, 32, 10);
    ctx.closePath();
    ctx.fillStyle = '#3e5237';
    ctx.fill();

    // Subtle cranial scales
    ctx.fillStyle = 'rgba(182, 178, 134, 0.34)';
    ctx.beginPath();
    ctx.arc(42, 4, 1.8, 0, Math.PI * 2);
    ctx.arc(47, 0, 1.5, 0, Math.PI * 2);
    ctx.arc(38, 9, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Natural Eye
    ctx.beginPath();
    ctx.arc(52, 4, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0e1314';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(51.4, 3.4, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    // 6. Front Fore Flipper (Paddling Wing)
    ctx.save();
    ctx.translate(16, 10);
    ctx.rotate(flipperAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(20, 35, 30, 52, 12, 60);
    ctx.bezierCurveTo(-6, 52, -8, 24, 0, 0);
    const fGrad = ctx.createLinearGradient(0, 0, 14, 58);
    fGrad.addColorStop(0, '#465c3e');
    fGrad.addColorStop(1, '#253320');
    ctx.fillStyle = fGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 182, 136, 0.32)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Subtle mottled scales on paddling foreflipper
    ctx.fillStyle = 'rgba(182, 176, 132, 0.28)';
    const flipperScales = [
      { x: 10, y: 18, r: 2.2 },
      { x: 16, y: 30, r: 2.0 },
      { x: 20, y: 42, r: 1.8 },
      { x: 6, y: 36, r: 1.6 },
      { x: 4, y: 22, r: 2.0 },
    ];
    for (const sc of flipperScales) {
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Front Rear Flipper
    ctx.save();
    ctx.translate(-30, 16);
    ctx.rotate(0.2 - flipperAngle * 0.3);
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#34472e';
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 52);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -38, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
