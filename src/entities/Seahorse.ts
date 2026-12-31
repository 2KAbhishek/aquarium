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

export class Seahorse {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 85;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  public finFlutter: number = Math.random() * 10;
  public tailCurlPhase: number = Math.random() * Math.PI * 2;
  private tiltPhase: number = Math.random() * Math.PI * 2;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: {
      id?: string;
      name?: string;
      scale?: number;
    }
  ) {
    this.id = options?.id || 'seahorse_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.9 + Math.random() * 0.25;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.4, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.16);
    this.finFlutter += delta * 24.0; // Rapid ~20Hz fluttering fin
    this.tailCurlPhase += delta * 1.35;
    this.tiltPhase += delta * 0.9;

    // Food seeking & eating
    seekAndEatFood(
      this.pos,
      this.vel,
      foods,
      100 * this.scale,
      20 * this.scale,
      delta,
      0.025,
      0.025,
      () => this.eatFood()
    );

    // Upright hover drift with small sinusoidal bobbing
    const dtScale = delta * 60;
    const bob = Math.sin(this.tailCurlPhase) * 0.2;
    this.vel.y += bob * 0.1 * dtScale;
    this.vel.mult(Math.pow(0.97, dtScale));

    // Prefer bottom-half depth near plants, safely above the taller sand bed
    const floorY = h - Math.max(170, h * 0.242);
    if (this.pos.y < h * 0.45) this.vel.y += 0.03 * dtScale;
    if (this.pos.y > floorY - 20) this.vel.y -= 0.03 * dtScale;

    const pad = 80 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.03 * dtScale;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.03 * dtScale;
    }

    this.vel.limit(0.75);

    this.pos.x += this.vel.x * dtScale;
    this.pos.y += this.vel.y * dtScale;

    // Hard boundary clamping & deflection
    const hitWallFacing = clampBoundaryX(
      this.pos,
      this.vel,
      w,
      35 * this.scale,
      0.2,
      () => {},
      0.8
    );
    if (hitWallFacing !== 0) this.targetFacing = hitWallFacing;

    if (this.pos.y < 90) {
      this.pos.y = 90;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > floorY) {
      this.pos.y = floorY;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    if (this.vel.x > 0.15) this.targetFacing = 1;
    else if (this.vel.x < -0.15) this.targetFacing = -1;

    const turning = update3DTurning(this.turnScaleX, this.targetFacing, delta, 4.0);
    this.turnScaleX = turning.turnScaleX;
    this.facing = turning.facing;

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 28 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, 22 * this.scale, tankHeight, 0.36, 12, sandY);
  }

  /**
   * Traces an anatomically accurate Hippocampus (seahorse) silhouette facing +X:
   * proud coronet crest, sloped cheek, slender tubular trumpet snout, curved neck,
   * deep armored belly pouch, and graceful tapering forward-curled prehensile tail.
   */
  private traceBody(ctx: CanvasRenderingContext2D, curlShift: number): void {
    ctx.beginPath();
    // Crown / coronet crest on top-back of head
    ctx.moveTo(-4, -27);
    ctx.quadraticCurveTo(-3.5, -31.5, -1, -30.5);
    ctx.quadraticCurveTo(0.8, -33.2, 2.8, -29.8);
    ctx.quadraticCurveTo(4.2, -31.2, 4.8, -27.2);
    // Forehead curving forward into slender tubular snout
    ctx.quadraticCurveTo(6.2, -24.5, 9.2, -23.2);
    ctx.lineTo(17.5, -21.2);
    // Flared tiny trumpet mouth tip
    ctx.quadraticCurveTo(18.8, -20.6, 18.2, -18.8);
    ctx.quadraticCurveTo(17.4, -18.0, 16.4, -18.6);
    // Lower snout returning into throat
    ctx.lineTo(8.5, -19.8);
    ctx.quadraticCurveTo(4.8, -19.6, 4.6, -15.6);
    // Proud curved chest and deep armored belly pouch
    ctx.bezierCurveTo(10.8, -10.5, 13.4, -0.5, 8.8, 7.6);
    ctx.bezierCurveTo(6.4, 11.8, 3.6, 15.2, 3.2, 19.6);
    // Tail outer curve sweeping gracefully forward into tight spiral curl
    ctx.bezierCurveTo(2.8, 26.8, 5.2 + curlShift, 32.8, 9.2 + curlShift, 33.4);
    ctx.bezierCurveTo(13.2 + curlShift, 34.0, 14.4 + curlShift, 28.4, 11.0 + curlShift, 25.8);
    ctx.bezierCurveTo(8.4 + curlShift, 24.0, 5.8 + curlShift, 26.6, 7.2 + curlShift, 28.8);
    // Inner tail tip tapering back up the dorsal side of the spiral
    ctx.bezierCurveTo(8.6 + curlShift, 29.8, 10.2 + curlShift, 28.4, 9.4 + curlShift, 27.6);
    ctx.bezierCurveTo(11.6 + curlShift, 29.2, 10.8 + curlShift, 31.8, 8.4 + curlShift, 31.4);
    ctx.bezierCurveTo(4.8 + curlShift, 30.8, 0.4, 26.2, -0.8, 18.2);
    // Lower dorsal curve narrowing through waist
    ctx.bezierCurveTo(-2.2, 11.2, -7.8, 6.2, -8.2, -2.5);
    // Pronounced concave saddle behind upper neck rising up to the coronet
    ctx.bezierCurveTo(-8.4, -10.2, -4.4, -14.2, -4.6, -19.2);
    ctx.bezierCurveTo(-4.8, -22.8, -6.2, -24.8, -4, -27);
    ctx.closePath();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    // Subtle proud forward lean that gently sways as it hovers
    const lean = 0.08 + Math.sin(this.tiltPhase) * 0.045 + Math.max(-0.08, Math.min(0.08, this.vel.x * 0.1));
    const absTurn = Math.abs(this.turnScaleX);
    const signTurn = this.turnScaleX >= 0 ? 1 : -1;
    const easedTurn = 0.30 + 0.70 * Math.pow(absTurn, 0.72);
    ctx.scale(signTurn * easedTurn * this.scale, this.scale);
    ctx.rotate(lean);

    const curlShift = Math.sin(this.tailCurlPhase) * 1.4;

    // 1. Rapidly Fluttering Translucent Dorsal Fin (mounted squarely along mid-back!)
    const flutter = Math.sin(this.finFlutter) * 1.8;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-7.2, -4.2);
    ctx.quadraticCurveTo(-15.5 + flutter, -3.5, -15.8 + flutter * 0.7, 3.2);
    ctx.quadraticCurveTo(-15.2 + flutter * 0.4, 7.6, -6.8, 6.2);
    ctx.closePath();
    const dGrad = ctx.createLinearGradient(-7, 0, -16, 0);
    dGrad.addColorStop(0, 'rgba(222, 186, 128, 0.62)');
    dGrad.addColorStop(1, 'rgba(242, 224, 182, 0.24)');
    ctx.fillStyle = dGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 228, 185, 0.42)';
    ctx.lineWidth = 0.7;
    for (let r = -2; r <= 4; r += 2) {
      ctx.beginPath();
      ctx.moveTo(-7.2, r);
      ctx.lineTo(-14.6 + flutter * 0.6, r * 1.15 + 1.0);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Sculpted Seahorse Body & Spiral Prehensile Tail
    this.traceBody(ctx, curlShift);
    const bodyGrad = ctx.createLinearGradient(-9, -30, 14, 24);
    bodyGrad.addColorStop(0, '#a65834');
    bodyGrad.addColorStop(0.28, '#cf884a');
    bodyGrad.addColorStop(0.58, '#dfb26c');
    bodyGrad.addColorStop(0.84, '#b87d45');
    bodyGrad.addColorStop(1, '#8c5330');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 3. Clipped anatomical armor plate ridges, counter-shading & mottled spots
    ctx.save();
    this.traceBody(ctx, curlShift);
    ctx.clip();

    // Deep curved belly & dorsal shading for convincing 3D cylindrical volume
    const volGrad = ctx.createLinearGradient(-9, 0, 12, 0);
    volGrad.addColorStop(0, 'rgba(58, 28, 14, 0.42)');
    volGrad.addColorStop(0.45, 'rgba(255, 236, 195, 0.20)');
    volGrad.addColorStop(0.82, 'rgba(255, 242, 208, 0.14)');
    volGrad.addColorStop(1, 'rgba(72, 34, 16, 0.34)');
    ctx.fillStyle = volGrad;
    ctx.fillRect(-14, -36, 36, 76);

    // Curved bony armor rings wrapping organically around torso & tapering down tail
    const ringYs = [-14, -9.5, -5, -0.5, 4, 8.5, 13, 17, 21, 24.5];
    ctx.strokeStyle = 'rgba(84, 42, 20, 0.38)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < ringYs.length; i++) {
      const y = ringYs[i];
      ctx.beginPath();
      ctx.moveTo(-10, y - 1.2);
      ctx.quadraticCurveTo(2, y + 1.8, 14, y - 0.6);
      ctx.stroke();

      // Subtle warm highlight ridge right under each groove
      ctx.strokeStyle = 'rgba(255, 235, 192, 0.22)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-10, y - 0.2);
      ctx.quadraticCurveTo(2, y + 2.8, 14, y + 0.4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(84, 42, 20, 0.38)';
      ctx.lineWidth = 0.9;
    }

    // Subtle pearlescent speckles along cheek & flank
    ctx.fillStyle = 'rgba(255, 242, 214, 0.38)';
    const specks = [
      { x: -1, y: -10, r: 0.9 }, { x: 4, y: -6, r: 1.0 }, { x: 6, y: -1, r: 0.85 },
      { x: 1, y: 2, r: 1.1 }, { x: -3, y: 5, r: 0.8 }, { x: 3, y: 8, r: 0.9 },
      { x: -1, y: -22, r: 0.7 }, { x: 4, y: -18, r: 0.65 }, { x: 5, y: 12, r: 0.7 }
    ];
    for (const sp of specks) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Subtle outer contour
    this.traceBody(ctx, curlShift);
    ctx.strokeStyle = 'rgba(72, 34, 18, 0.46)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 4. Tiny Translucent Fluttering Pectoral "Ear" Fin behind cheek
    const pecFlutter = Math.sin(this.finFlutter * 1.25) * 1.6;
    ctx.beginPath();
    ctx.moveTo(-1.2, -20.6);
    ctx.quadraticCurveTo(-5.8 + pecFlutter, -23.6, -5.6 + pecFlutter * 0.7, -18.2);
    ctx.quadraticCurveTo(-3.2, -17.6, -1.2, -20.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(240, 222, 182, 0.48)';
    ctx.fill();

    // 5. Sculpted Turret Eye with golden-amber iris & crisp catchlights
    const eyeX = 3.2;
    const eyeY = -23.4;
    ctx.fillStyle = 'rgba(84, 42, 20, 0.55)';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a664';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 2.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.arc(eyeX + 0.25, eyeY, 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.arc(eyeX - 0.6, eyeY - 0.7, 0.62, 0, Math.PI * 2);
    ctx.fill();

    // Selection ring
    if (isSelected) {
      drawSelectionReticle(ctx, 1, 0, 34);
    }

    // Floating heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 1, -38, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
