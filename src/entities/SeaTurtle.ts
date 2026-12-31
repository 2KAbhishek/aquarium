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
 * Green Sea Turtle (Chelonia mydas) rendered in a natural 3/4 side-view:
 * domed carapace with shaded scute plates, pale cream plastron underside,
 * sculpted scaled head with subtle beak & eyelid crease, and darkened far flippers.
 */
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

  public strokePhase: number = Math.random() * Math.PI * 2;
  public strokeSpeed: number = 1.45;
  public breathTimer: number = 15 + Math.random() * 20;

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
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.turnScaleX = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.72, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.15);
    this.strokePhase += delta * this.strokeSpeed;
    const flapPower = Math.max(0, Math.sin(this.strokePhase));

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

    const dtScale = delta * 60;
    this.vel.x += this.facing * flapPower * 0.024 * dtScale;
    this.vel.mult(Math.pow(0.975, dtScale));

    this.breathTimer -= delta;
    const floorY = h - Math.max(186, h * 0.26);
    if (this.breathTimer <= 0) {
      this.vel.y += -0.024 * dtScale;
      if (this.pos.y <= 75) {
        soundManager.playBubblePop();
        this.breathTimer = 30 + Math.random() * 30;
        this.mood = 'happy';
      }
    } else {
      if (this.pos.y < 120) this.vel.y += 0.02 * dtScale;
      if (this.pos.y > floorY - 24) this.vel.y -= 0.03 * dtScale;
    }

    const pad = 110 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * dtScale;
    }

    this.vel.limit(1.25);
    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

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
    } else if (this.pos.y > floorY) {
      this.pos.y = floorY;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.8;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.8;
      }
    }

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 3.8);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    const glidePitch = -Math.sin(this.strokePhase - 0.3) * 0.032;
    const targetPitch = Math.max(-0.3, Math.min(0.3, rawPitch * 0.56)) + glidePitch;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 5);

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

  public draw(
    ctx: CanvasRenderingContext2D,
    isSelected: boolean = false,
    causticTime: number = 0,
    causticStrength: number = 0
  ): void {
    ctx.save();
    // Gentle buoyancy heave coupled to flipper downstroke
    const bodyHeave = -Math.cos(this.strokePhase) * 2.6 * this.scale;
    ctx.translate(this.pos.x, this.pos.y + bodyHeave);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.26 + 0.74 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);

    // Synchronized fluid sea-turtle figure-8 wingbeat:
    // Both flippers arch UP together and sweep DOWN/BACK together with smooth tip flex!
    const wingLift = Math.sin(this.strokePhase);       // -1 (upstroke top) .. +1 (downstroke bottom)
    const tipLag = Math.sin(this.strokePhase - 0.65);  // smooth feathering lag at flipper tip
    const sweepFwd = Math.cos(this.strokePhase) * 5.5; // slight figure-8 forward/back arc

    // 1. Far-side rear rudder flipper (subtle gentle steering balance)
    ctx.save();
    ctx.translate(-29, 9);
    ctx.rotate(0.32 + Math.sin(this.strokePhase - 0.8) * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -2, -19, 3, -20, 8);
    ctx.bezierCurveTo(-12, 11, -3, 8, 2, 3);
    ctx.closePath();
    ctx.fillStyle = '#253322';
    ctx.fill();
    ctx.restore();

    // 2. Far-side fore flipper (fluid curved wing moving IN SYNC with near flipper)
    ctx.save();
    ctx.translate(16, 1);
    const fEndX = -6 + sweepFwd * 0.6 - tipLag * 4.5;
    const fEndY = -2 + wingLift * 14 + tipLag * 5;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.bezierCurveTo(
      11, -4 + wingLift * 7,
      4, fEndY * 0.7 - 3,
      fEndX, fEndY
    );
    ctx.bezierCurveTo(
      fEndX - 5, fEndY * 0.55 + 2,
      -5, -2 + wingLift * 4,
      -6, 2
    );
    ctx.closePath();
    ctx.fillStyle = '#243321';
    ctx.fill();
    ctx.restore();

    // 3. Short stubby tail
    ctx.beginPath();
    ctx.moveTo(-36, 4);
    ctx.quadraticCurveTo(-44, 5.5, -46, 8);
    ctx.quadraticCurveTo(-41, 10, -34, 8);
    ctx.closePath();
    ctx.fillStyle = '#33452d';
    ctx.fill();

    // 4. Pale cream-ochre plastron (underside shell plate peeking beneath carapace)
    ctx.beginPath();
    ctx.moveTo(-34, 7);
    ctx.bezierCurveTo(-18, 17, 14, 17, 32, 7.5);
    ctx.bezierCurveTo(18, 4.5, -18, 4.5, -34, 7);
    ctx.closePath();
    const bellyGrad = ctx.createLinearGradient(0, 5, 0, 17);
    bellyGrad.addColorStop(0, '#cfc298');
    bellyGrad.addColorStop(0.65, '#dfd4ae');
    bellyGrad.addColorStop(1, '#b6a57a');
    ctx.fillStyle = bellyGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 62, 42, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 5. Sculpted wrinkled neck & reptilian head with subtle hooked beak & scales
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(28, 3);
    ctx.bezierCurveTo(36, -6, 47, -10.5, 57, -6.5);
    ctx.bezierCurveTo(64, -3.5, 65, 2.5, 61, 6.2);
    ctx.bezierCurveTo(54, 9.5, 41, 10.5, 28, 9.5);
    ctx.closePath();
    const headGrad = ctx.createLinearGradient(32, -9, 60, 9);
    headGrad.addColorStop(0, '#44573a');
    headGrad.addColorStop(0.55, '#596b45');
    headGrad.addColorStop(1, '#787d52');
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Pale throat underside
    ctx.beginPath();
    ctx.moveTo(30, 6.5);
    ctx.bezierCurveTo(42, 10, 53, 9, 60, 5.2);
    ctx.quadraticCurveTo(49, 5, 32, 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(218, 208, 168, 0.58)';
    ctx.fill();

    // Subtle neck fold crease
    ctx.strokeStyle = 'rgba(28, 38, 24, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(37, 0);
    ctx.quadraticCurveTo(35, 4, 38, 7.5);
    ctx.stroke();

    // Dark olive polygonal cranial plates with cream seams
    const scales = [
      { x: 43, y: -3.5, rx: 3.4, ry: 2.3 },
      { x: 50, y: -4.8, rx: 3.2, ry: 2.0 },
      { x: 56, y: -3.2, rx: 2.3, ry: 1.7 },
      { x: 42, y: 2.0, rx: 2.8, ry: 1.9 },
      { x: 48, y: 1.8, rx: 2.6, ry: 1.7 },
      { x: 36, y: -1.5, rx: 2.4, ry: 1.8 },
    ];
    ctx.fillStyle = '#3c4c30';
    ctx.strokeStyle = 'rgba(210, 202, 152, 0.48)';
    ctx.lineWidth = 0.7;
    for (const s of scales) {
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.ry, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Beak smile line & tiny nostril
    ctx.strokeStyle = 'rgba(28, 34, 22, 0.72)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(62.5, 2.2);
    ctx.quadraticCurveTo(56, 3.8, 49, 2.6);
    ctx.stroke();

    ctx.fillStyle = '#1b2218';
    ctx.beginPath();
    ctx.arc(61.5, -1.6, 0.75, 0, Math.PI * 2);
    ctx.fill();

    // Expressive eye with eyelid crease & warm amber-brown iris
    ctx.fillStyle = 'rgba(28, 36, 22, 0.55)';
    ctx.beginPath();
    ctx.ellipse(52.5, -0.4, 3.4, 2.7, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6f5c35';
    ctx.beginPath();
    ctx.arc(52.7, -0.3, 2.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e1112';
    ctx.beginPath();
    ctx.arc(53.0, -0.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(52.1, -1.0, 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. High-domed 3/4 Carapace Shell with rich shaded scutes
    const traceShell = () => {
      ctx.beginPath();
      ctx.moveTo(-40, 5.5);
      ctx.bezierCurveTo(-36, -15, -16, -24, 6, -22.5);
      ctx.bezierCurveTo(25, -21, 37, -10, 36, 4.5);
      ctx.bezierCurveTo(32, 9.5, -20, 11.5, -40, 5.5);
      ctx.closePath();
    };

    traceShell();
    const shellGrad = ctx.createRadialGradient(2, -14, 4, -2, -2, 46);
    shellGrad.addColorStop(0, '#7c8452');
    shellGrad.addColorStop(0.42, '#4e5936');
    shellGrad.addColorStop(0.82, '#2d3720');
    shellGrad.addColorStop(1, '#1c2415');
    ctx.fillStyle = shellGrad;
    ctx.fill();

    ctx.save();
    traceShell();
    ctx.clip();

    // Costal (side) armored plates with warm sunburst highlights
    const costals = [
      { x: -24, y: -3, rx: 9.5, ry: 7.5 },
      { x: -6, y: -6, rx: 11.2, ry: 8.6 },
      { x: 13, y: -5, rx: 10.6, ry: 8.0 },
      { x: 28, y: -1, rx: 7.5, ry: 6.2 },
    ];
    for (const c of costals) {
      const cGrad = ctx.createRadialGradient(c.x - 2, c.y - 2, 1, c.x, c.y, c.rx);
      cGrad.addColorStop(0, 'rgba(148, 128, 72, 0.58)');
      cGrad.addColorStop(0.55, 'rgba(66, 72, 40, 0.72)');
      cGrad.addColorStop(1, 'rgba(28, 34, 18, 0.85)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(202, 192, 134, 0.38)';
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }

    // Raised dorsal vertebral scute ridge
    const vertebrals = [
      { x: -26, y: -13, rx: 7.5, ry: 4.0 },
      { x: -11, y: -17.5, rx: 8.8, ry: 4.6 },
      { x: 6, y: -17.5, rx: 9.0, ry: 4.6 },
      { x: 21, y: -13.5, rx: 7.4, ry: 3.9 },
    ];
    for (const v of vertebrals) {
      ctx.fillStyle = 'rgba(112, 108, 62, 0.52)';
      ctx.beginPath();
      ctx.ellipse(v.x, v.y, v.rx, v.ry, 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(218, 206, 152, 0.35)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Flared scalloped marginal rim plates along bottom skirt of shell
    for (let m = 0; m < 8; m++) {
      const mx = -34 + m * 9.5;
      ctx.fillStyle = m % 2 === 0 ? 'rgba(92, 92, 54, 0.65)' : 'rgba(64, 68, 40, 0.68)';
      ctx.beginPath();
      ctx.ellipse(mx, 6.2, 5.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 202, 148, 0.36)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Sunlit caustic-friendly upper dome highlight
    ctx.fillStyle = 'rgba(232, 236, 192, 0.14)';
    ctx.beginPath();
    ctx.ellipse(2, -16, 22, 5.5, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // Subtle animated dorsal caustic glints dappled across the shell dome
    if (causticStrength > 0.01) {
      const ca = Math.min(0.28, causticStrength * 0.72);
      const drift = causticTime * 0.9;
      const offset = this.pos.x * 0.03;
      const glints = [
        { x: -12 + Math.sin(drift + offset) * 10, y: -12 + Math.cos(drift * 0.8 + offset) * 4, rx: 10.5, ry: 3.1, rot: -0.22 },
        { x: 6 + Math.sin(drift * 1.15 + offset + 2.1) * 12, y: -10 + Math.cos(drift * 0.95 + offset + 1.4) * 4.5, rx: 12, ry: 3.4, rot: 0.16 },
        { x: 20 + Math.sin(drift * 0.85 + offset + 4.0) * 8, y: -6 + Math.cos(drift * 1.1 + offset + 3.2) * 3.5, rx: 8.5, ry: 2.6, rot: -0.14 }
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < glints.length; i++) {
        const g = glints[i];
        const pulse = 0.55 + 0.45 * Math.sin(drift * 1.7 + offset + i * 2.09);
        ctx.fillStyle = `rgba(218, 248, 244, ${(ca * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(g.x, g.y, g.rx, g.ry, g.rot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    traceShell();
    ctx.strokeStyle = 'rgba(216, 208, 158, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 7. Near-side rear rudder flipper (subtle calm balance)
    ctx.save();
    ctx.translate(-25, 11);
    ctx.rotate(0.24 - Math.sin(this.strokePhase - 0.8) * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(-12, 2, -22, 9, -20, 14);
    ctx.bezierCurveTo(-10, 16, 0, 11, 5, 3);
    ctx.closePath();
    ctx.fillStyle = '#3b4e32';
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 188, 138, 0.34)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    // 8. Broad near-side fore flipper (fluid flexing figure-8 underwater wingbeat!)
    // Arc stays gracefully between shoulder rim (upstroke) and deep downward sweep (downstroke).
    ctx.save();
    ctx.translate(16, 7);
    const arcLift = wingLift * 0.5 + 0.5; // 0 (upstroke) .. 1 (downstroke)
    const arcTip = tipLag * 0.5 + 0.5;    // 0 .. 1 with smooth root-to-tip lag
    const nMidX = 11 + sweepFwd * 0.85 - arcLift * 3.5;
    const nMidY = 2 + arcLift * 18;
    const nTipX = 6 + sweepFwd * 1.1 - arcTip * 16;
    const nTipY = -3 + arcLift * 28 + arcTip * 14;

    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.bezierCurveTo(
      nMidX + 6, nMidY * 0.35 - 1,
      nMidX + 5, nMidY * 0.85 + 2,
      nTipX, nTipY
    );
    ctx.bezierCurveTo(
      nTipX - 8, nTipY * 0.72 + 3,
      nMidX - 15, nMidY * 0.52 + 3,
      -10, 3
    );
    ctx.closePath();

    const fGrad = ctx.createLinearGradient(0, -4, nTipX, nTipY);
    fGrad.addColorStop(0, '#4f6441');
    fGrad.addColorStop(0.58, '#394b30');
    fGrad.addColorStop(1, '#263320');
    ctx.fillStyle = fGrad;
    ctx.fill();

    // Overlapping olive leading-edge scales that follow the flexing flipper curve
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#314028';
    ctx.strokeStyle = 'rgba(208, 198, 144, 0.45)';
    ctx.lineWidth = 0.7;
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const sx = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * (nMidX + 2) + t * t * nTipX;
      const sy = (1 - t) * (1 - t) * 1 + 2 * (1 - t) * t * nMidY + t * t * nTipY;
      const rx = 4.4 - t * 1.7;
      const ry = 2.9 - t * 1.1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, (arcLift - 0.5) * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(212, 204, 152, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, 0, 54);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -38, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
