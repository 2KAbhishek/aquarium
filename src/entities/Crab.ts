import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatGroundFood,
  drawGroundShadow
} from './EntityUtils.ts';

/**
 * Hermit Crab with a realistic 3D multi-whorl conical conch shell, dark aperture shadow,
 * far/near articulated banded legs, asymmetric crushing & feeding claws, waving antennae,
 * and banded eyestalks.
 */
export class HermitCrab {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2;

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public legPhase: number = Math.random() * Math.PI * 2;
  public antennaPhase: number = Math.random() * Math.PI * 2;
  public clawPinch: number = 0;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'crab_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.35, 0);
  }

  public update(
    delta: number,
    w: number,
    h: number,
    foods: FoodPellet[],
    getSandY?: (x: number) => number
  ): void {
    const dt = Math.min(0.05, delta);
    const sandTop = (getSandY ? getSandY(this.pos.x) : h - 62) + 2;
    this.pos.y = sandTop;
    this.antennaPhase += dt * 3.0;

    const groundSeek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      220,
      14,
      0.55,
      () => this.eatFood()
    );

    if (groundSeek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = groundSeek.targetFacing;
    } else {
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.44;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.2 + Math.random() * 0.35);
          this.walkTimer = 2.2 + Math.random() * 3.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.0 + Math.random() * 3.5;
        }
      }
    }

    const pad = 68;
    if (this.pos.x < pad) {
      this.pos.x = pad;
      this.targetFacing = 1;
      this.vel.x = Math.abs(this.vel.x);
    } else if (this.pos.x > w - pad) {
      this.pos.x = w - pad;
      this.targetFacing = -1;
      this.vel.x = -Math.abs(this.vel.x);
    }

    if (this.isWalking) {
      this.pos.x += this.vel.x * dt * 52;
      this.legPhase += dt * 10.0;
      this.clawPinch = Math.sin(this.legPhase * 0.5) * 0.22;
    } else {
      this.clawPinch *= 0.92;
    }

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 30 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 29 * this.scale, 7.5 * this.scale, 9);
  }

  private drawLeg(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    wave: number,
    dark: boolean,
    spread: number
  ): void {
    const kneeX = x + 5.5 + spread;
    const kneeY = y - 1.5 + wave * 0.28;
    const footX = kneeX + 5.2 + spread * 0.4;
    const footY = y + 9.5 + Math.max(-2.2, wave * 0.45);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Base russet segment
    ctx.strokeStyle = dark ? '#5b281c' : '#a8442a';
    ctx.lineWidth = dark ? 2.5 : 3.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    // Pale cream joint bands
    ctx.strokeStyle = dark ? '#9a8b78' : '#e5d4bc';
    ctx.lineWidth = dark ? 1.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo((x + kneeX) * 0.5, (y + kneeY) * 0.5);
    ctx.lineTo(kneeX - 0.8, kneeY);
    ctx.moveTo((kneeX + footX) * 0.5, (kneeY + footY) * 0.5);
    ctx.lineTo((kneeX + footX) * 0.5 + 1.2, (kneeY + footY) * 0.5 + 1.6);
    ctx.stroke();

    // Dark chitin claw tip
    ctx.strokeStyle = '#332018';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(footX - 0.8, footY - 1.4);
    ctx.lineTo(footX + 0.5, footY + 0.8);
    ctx.stroke();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Far-side walking legs (recessed & darkened for depth)
    for (let l = 0; l < 2; l++) {
      const wave = Math.sin(this.legPhase + l * 1.9 + Math.PI) * 3.0;
      this.drawLeg(ctx, 4 - l * 5.2, 0.5, wave, true, 1.5 - l * 1.5);
    }

    // 2. Sculpted 3D multi-whorl conical conch/turban shell
    ctx.save();
    ctx.translate(-7, -8.5);
    ctx.rotate(-0.32);

    const traceShell = () => {
      ctx.beginPath();
      ctx.moveTo(10.5, -8.5);
      ctx.bezierCurveTo(4, -15, -6, -13.5, -12, -8.5);
      ctx.quadraticCurveTo(-18, -5.5, -24, 0.5);
      ctx.quadraticCurveTo(-20, 6.5, -11, 8.2);
      ctx.bezierCurveTo(-2, 11.2, 8.5, 9.8, 11.5, 1.5);
      ctx.quadraticCurveTo(13, -3.5, 10.5, -8.5);
      ctx.closePath();
    };

    traceShell();
    const shellGrad = ctx.createLinearGradient(-20, -11, 10, 10);
    shellGrad.addColorStop(0, '#5a4332');
    shellGrad.addColorStop(0.28, '#9a7e64');
    shellGrad.addColorStop(0.58, '#d4c3aa');
    shellGrad.addColorStop(0.82, '#aa8f73');
    shellGrad.addColorStop(1, '#4c382a');
    ctx.fillStyle = shellGrad;
    ctx.fill();

    ctx.save();
    traceShell();
    ctx.clip();
    // Stepped spiral whorl bands & subtle coral-brown striping
    const whorls = [
      { x: 4.5, ry: 11.5, w: 3.4 },
      { x: -3.5, ry: 10.0, w: 2.8 },
      { x: -11, ry: 7.8, w: 2.3 },
      { x: -17.5, ry: 5.0, w: 1.8 },
    ];
    for (const wh of whorls) {
      ctx.strokeStyle = 'rgba(62, 42, 28, 0.52)';
      ctx.lineWidth = wh.w;
      ctx.beginPath();
      ctx.moveTo(wh.x + 2, -wh.ry);
      ctx.quadraticCurveTo(wh.x - 4.5, 0, wh.x + 2.5, wh.ry);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(242, 232, 214, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(wh.x + 4.2, -wh.ry + 1);
      ctx.quadraticCurveTo(wh.x - 2, -1, wh.x + 4.5, wh.ry - 1);
      ctx.stroke();
    }
    // Weathered shell sheen
    ctx.fillStyle = 'rgba(255, 248, 235, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-2, -6, 12, 3.2, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    traceShell();
    ctx.strokeStyle = 'rgba(42, 30, 22, 0.58)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Dark recessed shell aperture rim where crab emerges
    ctx.beginPath();
    ctx.ellipse(9.5, 0.2, 4.2, 7.6, 0.14, 0, Math.PI * 2);
    ctx.fillStyle = '#241812';
    ctx.fill();
    ctx.strokeStyle = '#c8b498';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    // 3. Textured rust-coral cephalothorax emerging from shell
    ctx.beginPath();
    ctx.ellipse(5.5, 0.5, 8.2, 5.8, 0.1, 0, Math.PI * 2);
    const bodyGrad = ctx.createRadialGradient(7, -2, 1, 5.5, 0.5, 9);
    bodyGrad.addColorStop(0, '#d0663d');
    bodyGrad.addColorStop(0.65, '#a44326');
    bodyGrad.addColorStop(1, '#682817');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 4. Delicate waving twin antennae
    ctx.strokeStyle = '#d98a5b';
    ctx.lineWidth = 0.85;
    for (const s of [-1, 1]) {
      const aWave = Math.sin(this.antennaPhase + s) * 3.5;
      ctx.beginPath();
      ctx.moveTo(11, -2.5);
      ctx.quadraticCurveTo(19, -8 + aWave, 28, -11 + aWave * 1.2 + s * 3);
      ctx.stroke();
    }

    // 5. Banded eyestalks with glossy bead eyes
    ctx.lineCap = 'round';
    for (const [bx, by, tx, ty] of [
      [9.5, -2.5, 14.5, -9.8],
      [6.5, -3.2, 9.5, -10.5],
    ]) {
      ctx.strokeStyle = '#d1653c';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = '#f0e2ce';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo((bx + tx) * 0.5, (by + ty) * 0.5);
      ctx.lineTo(bx + (tx - bx) * 0.68, by + (ty - by) * 0.68);
      ctx.stroke();

      ctx.fillStyle = '#0c0d10';
      ctx.beginPath();
      ctx.arc(tx, ty, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(tx - 0.6, ty - 0.6, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Smaller right feeding claw (tucked slightly forward/up)
    ctx.save();
    ctx.translate(10.5, -0.5);
    ctx.rotate(-0.35 - this.clawPinch * 0.6);
    ctx.fillStyle = '#b4482a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(4.5, -4, 9.2, -1.6);
    ctx.quadraticCurveTo(4.5, 1.8, 0, 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#efe3d0';
    ctx.beginPath();
    ctx.ellipse(7.2, -1.0, 2.0, 0.9, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 7. Near-side articulated walking legs
    for (let l = 0; l < 2; l++) {
      const wave = Math.sin(this.legPhase + l * 1.65) * 3.2;
      this.drawLeg(ctx, 5.8 - l * 5.2, 1.5, wave, false, 2.0 - l * 1.8);
    }

    // 8. Oversized crushing left claw with hinged upper finger & ivory tip
    ctx.save();
    ctx.translate(9.5, 3.0);
    ctx.rotate(this.clawPinch);
    const clawGrad = ctx.createRadialGradient(5, -2, 1, 7, 0, 11);
    clawGrad.addColorStop(0, '#dc6d42');
    clawGrad.addColorStop(0.65, '#a83c24');
    clawGrad.addColorStop(1, '#682214');
    ctx.fillStyle = clawGrad;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(4, -7.2, 11.5, -5.8, 15.2, -1.2);
    ctx.bezierCurveTo(11.8, 4.5, 4.2, 5.2, 0, 2.2);
    ctx.closePath();
    ctx.fill();

    // Ivory lower fixed finger & hinged upper dactyl
    ctx.fillStyle = '#ebe0cc';
    ctx.beginPath();
    ctx.ellipse(11.8, -0.2, 3.5, 1.4, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 28, 18, 0.6)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(8.5, -0.6);
    ctx.lineTo(15.0, -0.8);
    ctx.stroke();

    // Subtle bumpy tubercle highlights on claw carapace
    ctx.fillStyle = 'rgba(255, 224, 198, 0.35)';
    ctx.beginPath();
    ctx.arc(4.8, -2.5, 1.0, 0, Math.PI * 2);
    ctx.arc(7.2, -1.6, 0.9, 0, Math.PI * 2);
    ctx.arc(5.5, 0.8, 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (isSelected) {
      drawSelectionReticle(ctx, 0, -2, 32);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -28, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
