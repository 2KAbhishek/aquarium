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
 * Pelagic Rays rendered in a dramatic 3/4 gliding side-view profile:
 * - spotted-eagle-ray: Indigo-slate wings with ocellated pearl rings, rounded duckbill snout,
 *   pale white belly rim, lateral eyes, dorsal finlet, and trailing whip tail.
 * - manta-ray: Iconic Giant Manta with curled cephalic horn lobes, wide filter-feeding mouth,
 *   charcoal back with pale silvery shoulder chevrons, and soaring wingspan.
 */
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

  public age: number = 0;
  public hunger: number = 88;
  public mood: FishMood = 'happy';

  public wingPhase: number = Math.random() * Math.PI * 2;
  public wingSpeed: number = 1.85;
  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'ray_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    const isManta = species.id === 'manta-ray';
    this.scale = options?.scale || (isManta ? 1.05 + Math.random() * 0.16 : 0.95 + Math.random() * 0.2);
    this.wingSpeed = isManta ? 1.35 : 1.95;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * (isManta ? 0.95 : 1.15), 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.18);
    this.wingPhase += delta * this.wingSpeed;

    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      150 * this.scale,
      32 * this.scale,
      delta,
      0.04,
      0.03,
      () => this.eatFood()
    );

    const dtScale = delta * 60;
    const isManta = this.species.id === 'manta-ray';
    this.vel.x += this.facing * (isManta ? 0.02 : 0.025) * dtScale;
    this.vel.mult(Math.pow(0.98, dtScale));

    if (this.pos.y < 110) this.vel.y += 0.04 * dtScale;
    if (this.pos.y > h - 180) this.vel.y -= 0.04 * dtScale;

    const pad = 125 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.06 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.06 * dtScale;
    }

    this.vel.limit(isManta ? 1.35 : 1.6);
    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      72 * this.scale,
      0.35,
      (t) => { this.turnLockTimer = t; },
      0.9
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 75) {
      this.pos.y = 75;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 160) {
      this.pos.y = h - 160;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.7;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.7;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, isManta ? 3.4 : 4.2);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    // Gentle counter-bob on downstroke (lift pushes head slightly upward!)
    const strokeLiftPitch = -Math.sin(this.wingPhase - 0.35) * 0.045;
    const targetPitch = Math.max(-0.28, Math.min(0.28, rawPitch * 0.52)) + strokeLiftPitch;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 5);

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 56 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    const isManta = this.species.id === 'manta-ray';
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, (isManta ? 88 : 75) * this.scale, tankHeight, 0.32, 10, sandY);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const isManta = this.species.id === 'manta-ray';
    ctx.save();
    // Subtle vertical heave in sync with wing downstroke (downstroke lifts body!)
    const bodyHeave = -Math.cos(this.wingPhase) * (isManta ? 3.5 : 2.8) * this.scale;
    ctx.translate(this.pos.x, this.pos.y + bodyHeave);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.25 + 0.75 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    // Synchronized mobuliform wing wave:
    // Both wings move UP (-y) and DOWN (+y) TOGETHER, with smooth traveling phase lag from root to tip!
    const rootWave = Math.sin(this.wingPhase);
    const midWave = Math.sin(this.wingPhase - 0.55);
    const tipWave = Math.sin(this.wingPhase - 1.15);
    const farSpan = isManta ? -44 : -35;
    const nearSpan = isManta ? 38 : 30;
    const farMidY = farSpan * 0.52 + midWave * (isManta ? 14 : 12);
    const farTipY = farSpan + tipWave * (isManta ? 24 : 20);
    const nearMidY = nearSpan * 0.52 + midWave * (isManta ? 13 : 11);
    const nearTipY = nearSpan + tipWave * (isManta ? 22 : 18);

    // 1. Far-side soaring pectoral wing (rises & falls IN SYNC with near wing!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(24, -4);
    ctx.bezierCurveTo(
      10, farSpan * 0.3 + rootWave * 8,
      -4, farMidY,
      -18, farTipY
    );
    ctx.bezierCurveTo(
      -26, farMidY * 0.85,
      -28, -10 + rootWave * 4,
      -34, -2
    );
    ctx.closePath();
    const farGrad = ctx.createLinearGradient(0, Math.min(-20, farTipY), 0, 0);
    if (isManta) {
      farGrad.addColorStop(0, '#101922');
      farGrad.addColorStop(0.65, '#1b2836');
      farGrad.addColorStop(1, '#263848');
    } else {
      farGrad.addColorStop(0, '#13202e');
      farGrad.addColorStop(0.65, '#203347');
      farGrad.addColorStop(1, '#2a4158');
    }
    ctx.fillStyle = farGrad;
    ctx.fill();
    ctx.restore();

    // 2. Trailing slender whip tail with dorsal finlet & slight spine bulge
    const tailLen = isManta ? -104 : -132;
    const tailW1 = Math.sin(this.wingPhase - 0.9) * 4;
    const tailW2 = Math.sin(this.wingPhase - 1.6) * 7.5;
    ctx.beginPath();
    ctx.moveTo(-36, 1);
    ctx.quadraticCurveTo(-72, tailW1, tailLen, tailW2);
    ctx.strokeStyle = isManta ? 'rgba(20, 28, 38, 0.85)' : 'rgba(22, 34, 48, 0.88)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Taper base of tail
    ctx.beginPath();
    ctx.moveTo(-33, -2.5);
    ctx.quadraticCurveTo(-48, 0, -64, tailW1 * 0.5 + 0.5);
    ctx.quadraticCurveTo(-48, 4.2, -33, 5.2);
    ctx.closePath();
    ctx.fillStyle = isManta ? '#1b2733' : '#223345';
    ctx.fill();

    // Small dorsal finlet at tail base
    ctx.beginPath();
    ctx.moveTo(-37, -1);
    ctx.quadraticCurveTo(-41, -7.5, -46, -1);
    ctx.closePath();
    ctx.fillStyle = isManta ? '#1e2c3a' : '#293f54';
    ctx.fill();

    // Subtle pelvic fins beneath rear disc
    ctx.beginPath();
    ctx.ellipse(-30, 8.5, 9, 4.2, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#263848';
    ctx.fill();

    // 3. Far-side curled cephalic lobe (Manta Ray horn)
    if (isManta) {
      ctx.beginPath();
      ctx.moveTo(42, -5);
      ctx.bezierCurveTo(54, -9, 64, -7, 66, -1);
      ctx.bezierCurveTo(59, 0, 52, -2, 42, -1);
      ctx.closePath();
      ctx.fillStyle = '#182430';
      ctx.fill();
    }

    // 4. Sculpted central body & soaring near-side wing (same sign = natural glide!)
    const traceBody = () => {
      ctx.beginPath();
      if (isManta) {
        ctx.moveTo(46, -2);
        ctx.bezierCurveTo(42, -12, 22, -15, -4, -12);
      } else {
        ctx.moveTo(54, 0.5);
        ctx.bezierCurveTo(51, -8, 38, -11.5, 25, -13);
        ctx.bezierCurveTo(14, -16, 4, -14, -8, -11);
      }
      ctx.quadraticCurveTo(-24, -8, -38, 1);
      ctx.quadraticCurveTo(-26, 9.5, -14, 11.5 + rootWave * 3);
      // Graceful billowing near pectoral wing sweeping in same direction as far wing
      ctx.bezierCurveTo(
        -22, nearMidY * 0.92,
        -20, nearTipY * 0.92,
        -12, nearTipY
      );
      ctx.bezierCurveTo(
        4, nearMidY,
        18, nearSpan * 0.34 + rootWave * 7,
        28, 9
      );
      if (isManta) {
        ctx.quadraticCurveTo(38, 9, 46, 5);
        ctx.lineTo(46, -2);
      } else {
        ctx.bezierCurveTo(40, 9.5, 51, 7, 54, 0.5);
      }
      ctx.closePath();
    };

    traceBody();
    const rayGrad = ctx.createLinearGradient(0, -16, 0, nearSpan);
    if (isManta) {
      rayGrad.addColorStop(0, '#141e28');
      rayGrad.addColorStop(0.32, '#223242');
      rayGrad.addColorStop(0.68, '#2d4154');
      rayGrad.addColorStop(1, '#1a2733');
    } else {
      rayGrad.addColorStop(0, '#182636');
      rayGrad.addColorStop(0.35, '#2b4359');
      rayGrad.addColorStop(0.7, '#3b5872');
      rayGrad.addColorStop(1, '#1d2d3d');
    }
    ctx.fillStyle = rayGrad;
    ctx.fill();

    // 5. Dorsal & belly markings clipped cleanly to body/wing
    ctx.save();
    traceBody();
    ctx.clip();

    // Creamy-white ventral underbelly rim along chin and chest
    ctx.beginPath();
    ctx.moveTo(isManta ? 46 : 54, 4);
    ctx.quadraticCurveTo(22, 13, -12, 10.5);
    ctx.lineTo(-34, 4);
    ctx.quadraticCurveTo(8, 22, 46, 10);
    ctx.closePath();
    ctx.fillStyle = isManta ? 'rgba(226, 236, 244, 0.72)' : 'rgba(226, 234, 240, 0.65)';
    ctx.fill();

    // Subtle sunlit dorsal ridge highlight
    ctx.fillStyle = 'rgba(182, 212, 234, 0.12)';
    ctx.beginPath();
    ctx.ellipse(2, -9, 28, 4.8, -0.05, 0, Math.PI * 2);
    ctx.fill();

    if (isManta) {
      // Iconic pale silvery-white shoulder chevron flashes
      ctx.fillStyle = 'rgba(208, 224, 236, 0.42)';
      ctx.beginPath();
      ctx.moveTo(26, -8);
      ctx.quadraticCurveTo(10, -2, -4, -9);
      ctx.quadraticCurveTo(8, -15, 26, -8);
      ctx.closePath();
      ctx.fill();

      // Subtle trailing edge pale rim along near wing
      ctx.strokeStyle = 'rgba(218, 232, 242, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-12, nearTipY);
      ctx.quadraticCurveTo(-22, nearMidY * 0.92, -14, 11.5 + rootWave * 3);
      ctx.stroke();
    } else {
      // Ocellated white ring spots scattered across back & wing
      const rings = [
        { x: 16, y: -6, r: 2.3 }, { x: 4, y: -7.5, r: 2.6 }, { x: -8, y: -5.5, r: 2.5 },
        { x: -20, y: -3, r: 2.0 }, { x: 10, y: 1, r: 2.2 }, { x: -2, y: 2, r: 2.5 },
        { x: -14, y: 3.5, r: 2.1 }, { x: 14, y: 10 + rootWave * 3.5, r: 2.1 },
        { x: 3, y: 14 + midWave * 4.5, r: 2.4 }, { x: -8, y: 13 + midWave * 4.5, r: 2.2 },
        { x: 2, y: 22 + midWave * 8, r: 2.0 }, { x: -8, y: 23 + tipWave * 9, r: 1.8 },
        { x: -4, y: 29 + tipWave * 12, r: 1.5 },
      ];
      for (const sp of rings) {
        ctx.strokeStyle = 'rgba(224, 236, 242, 0.72)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle gill slit creases along pale underside
    ctx.strokeStyle = 'rgba(28, 42, 54, 0.42)';
    ctx.lineWidth = 0.85;
    for (let g = 0; g < 5; g++) {
      const gx = 19 - g * 3.8;
      ctx.beginPath();
      ctx.moveTo(gx, 6.2);
      ctx.quadraticCurveTo(gx - 0.8, 9.0, gx - 0.2, 11.2);
      ctx.stroke();
    }
    ctx.restore();

    traceBody();
    ctx.strokeStyle = 'rgba(218, 236, 246, 0.22)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 6. Near-side curled cephalic horn lobe (Manta Ray)
    if (isManta) {
      ctx.beginPath();
      ctx.moveTo(41, 3);
      ctx.bezierCurveTo(54, 8, 65, 6, 68, -0.5);
      ctx.bezierCurveTo(60, -0.2, 53, 1.5, 42, 0.5);
      ctx.closePath();
      ctx.fillStyle = '#20303f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(210, 224, 236, 0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Open filter-feeding cavern shadow
      ctx.beginPath();
      ctx.ellipse(45.5, 1.8, 2.2, 3.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0c131a';
      ctx.fill();
    }

    // 7. Natural lateral eye (placed at side of head, not top-down symmetric pair)
    const eyeX = isManta ? 39 : 36;
    const eyeY = isManta ? -3.2 : -4.2;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1218';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX - 0.7, eyeY - 0.7, 0.75, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    // Spiracle breathing slit behind eye (eagle ray)
    if (!isManta) {
      ctx.strokeStyle = 'rgba(12, 18, 26, 0.55)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(30.5, -3.5, 2.2, -0.5, 1.1);
      ctx.stroke();
    }

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, isManta ? 64 : 56);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -40, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
