import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatGroundFood,
  drawGroundShadow,
  getGroundLaneY,
  resolveGroundObstacles,
  GroundRockCollider,
  AirstoneSpot
} from './EntityUtils.ts';

/**
 * Peacock Mantis Shrimp (Odontodactylus scyllarus):
 * Vibrant emerald-teal armored carapace, leopard-spotted anterior shield,
 * crimson feathery pleopods, iridescent smashing clubs, fanned turquoise uropods
 * with eyespots, and independently scanning trinocular stalked eyes.
 */
export class MantisShrimp {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2;
  public depthLane: number = Math.random();
  private depthTarget: number = this.depthLane;

  public hunger: number = 84;
  public mood: FishMood = 'curious';
  public heartTimer: number = 0;

  public legPhase: number = Math.random() * Math.PI * 2;
  public eyeScanPhase: number = Math.random() * Math.PI * 2;
  public walkTimer: number = 0;
  public isWalking: boolean = true;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'mantis_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.92 + Math.random() * 0.2;
    if (options?.depthLane !== undefined) {
      this.depthLane = options.depthLane;
      this.depthTarget = options.depthLane;
    }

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
    getSandY?: (x: number) => number,
    rocks?: GroundRockCollider[],
    airstones?: AirstoneSpot[]
  ): void {
    const dt = Math.min(0.05, delta);
    const baseSand = getSandY ? getSandY(this.pos.x) : h - 150;
    const sandTop = getGroundLaneY(baseSand, this.depthLane) + 2;
    this.pos.y = sandTop;
    this.eyeScanPhase += dt * 2.2;

    const seek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      240,
      16,
      0.72,
      () => this.eatFood()
    );

    if (seek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = seek.targetFacing;
    } else {
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.42;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.28 + Math.random() * 0.4);
          this.depthTarget = Math.random();
          this.walkTimer = 1.8 + Math.random() * 3.0;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.0 + Math.random() * 3.4;
        }
      }
    }

    const pad = 76;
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
      this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.42);
      this.legPhase += dt * 11.5;
    } else {
      // Gently ripple pleopods even while resting
      this.legPhase += dt * 3.5;
    }

    const resolved = resolveGroundObstacles(
      this.pos,
      this.vel,
      this.depthLane,
      this.depthTarget,
      baseSand,
      rocks,
      airstones,
      30 * this.scale,
      dt,
      w,
      pad
    );
    this.depthLane = resolved.depthLane;
    this.depthTarget = resolved.depthTarget;
    if (resolved.nearRock && !this.isWalking && !seek.isSeeking) {
      this.walkTimer = Math.min(6.2, this.walkTimer + dt * 0.25);
    }
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 2;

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
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 34 * this.scale, 7 * this.scale, 9);
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    // 1. Long vibrant orange antennae & antennules
    const antWave = Math.sin(this.eyeScanPhase * 1.1) * 4;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(219, 108, 56, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(22, -4);
    ctx.quadraticCurveTo(36, -12 + antWave, 46, -10 + antWave * 1.4);
    ctx.moveTo(22, -2);
    ctx.quadraticCurveTo(34, -4 - antWave * 0.6, 44, -2 - antWave);
    ctx.stroke();

    // Iridescent orange-rimmed antennal scales (feather paddles)
    ctx.fillStyle = 'rgba(232, 118, 56, 0.85)';
    ctx.beginPath();
    ctx.ellipse(26, -6, 6.2, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38d2c6';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();

    // 2. Crimson feathery pleopods (swimmerets) along rear abdomen
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const px = -4 - i * 5.8;
      const sway = Math.sin(this.legPhase + i * 0.9) * 3.0;
      ctx.strokeStyle = '#c44233';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(px, 2);
      ctx.lineTo(px + sway * 0.5, 9.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 165, 88, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(px + sway * 0.5, 9.5);
      ctx.lineTo(px - 2.5 + sway, 10.5);
      ctx.stroke();
    }

    // 3. Three slender orange-red walking legs under thorax
    for (let l = 0; l < 3; l++) {
      const lx = 13 - l * 5.0;
      const step = this.isWalking ? Math.sin(this.legPhase + l * 1.8) * 3.2 : 0;
      ctx.strokeStyle = '#c94c38';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(lx, 2);
      ctx.lineTo(lx + 3, 7 + step * 0.45);
      ctx.lineTo(lx + 5.5, 11.5);
      ctx.stroke();
    }

    // 4. Fanned turquoise & violet tail uropods with iconic eyespots!
    ctx.save();
    ctx.translate(-27, 0);
    const tailGrad = ctx.createLinearGradient(0, -8, -14, 8);
    tailGrad.addColorStop(0, '#1d8a78');
    tailGrad.addColorStop(0.55, '#2b6cb0');
    tailGrad.addColorStop(1, '#c94b3b');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(2, -3);
    ctx.quadraticCurveTo(-8, -9, -15, -5.5);
    ctx.quadraticCurveTo(-13, 0, -15, 6);
    ctx.quadraticCurveTo(-7, 9, 2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 118, 66, 0.8)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // Tail uropod eyespot
    ctx.fillStyle = '#181c2e';
    ctx.beginPath();
    ctx.arc(-8.5, 1.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    // 5. Segmented armored emerald-teal abdominal plates (6 overlapping tergites!)
    for (let s = 5; s >= 0; s--) {
      const sx = -24 + s * 6.0;
      const sh = 6.2 + Math.sin((s / 5) * Math.PI) * 1.4;
      const plateGrad = ctx.createLinearGradient(sx, -sh, sx, sh * 0.8);
      plateGrad.addColorStop(0, '#2bb39a');
      plateGrad.addColorStop(0.55, '#19786a');
      plateGrad.addColorStop(1, '#104942');
      ctx.fillStyle = plateGrad;
      ctx.beginPath();
      ctx.roundRect(sx - 3.6, -sh, 7.6, sh * 1.65, 3);
      ctx.fill();
      // Signature scarlet-orange plate trim along lower & rear edges
      ctx.strokeStyle = 'rgba(222, 92, 54, 0.8)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(sx - 2.6, sh * 0.6);
      ctx.lineTo(sx + 3.4, sh * 0.6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 245, 224, 0.25)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sx - 2.2, -sh + 1.2);
      ctx.lineTo(sx + 2.4, -sh + 1.2);
      ctx.stroke();
    }

    // 6. Leopard-spotted anterior carapace shield
    const headGrad = ctx.createLinearGradient(8, -9, 24, 6);
    headGrad.addColorStop(0, '#38b594');
    headGrad.addColorStop(0.5, '#1c7c6d');
    headGrad.addColorStop(1, '#265c52');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(7, -7);
    ctx.bezierCurveTo(15, -9.5, 22, -7.5, 24.5, -2.5);
    ctx.lineTo(22.5, 4.5);
    ctx.quadraticCurveTo(13, 6.5, 6.5, 3.5);
    ctx.closePath();
    ctx.fill();
    // Leopard spots on carapace sides
    ctx.fillStyle = '#182422';
    for (const sp of [{ x: 14, y: -3, r: 1.3 }, { x: 17.5, y: -1, r: 1.1 }, { x: 11.5, y: 0, r: 1.2 }, { x: 15, y: 1.8, r: 1.0 }]) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(15.5, -2.5, 3.6, Math.PI * 0.8, Math.PI * 1.6);
    ctx.stroke();

    // 7. Folded iridescent smashing raptorial clubs!
    ctx.save();
    ctx.strokeStyle = '#a83e6d';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(18, 2.5);
    ctx.lineTo(26.5, 6.5);
    ctx.lineTo(20.5, 9.5);
    ctx.stroke();
    // Electric violet-blue club bulb highlight
    ctx.fillStyle = '#d46848';
    ctx.beginPath();
    ctx.ellipse(26.2, 6.8, 3.4, 2.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#73f0ff';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    // 8. Independent scanning trinocular stalked eyes!
    for (let e = 0; e < 2; e++) {
      const scan = Math.sin(this.eyeScanPhase + e * 1.7) * 0.22;
      ctx.save();
      ctx.translate(19.5 + e * 3.0, -5.8);
      ctx.rotate(-0.18 + scan);
      ctx.strokeStyle = '#e06444';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(2.2, -5.8);
      ctx.stroke();

      // Compound metallic pink-blue eye cylinder with iconic trinocular black stripe
      ctx.fillStyle = '#c88ea8';
      ctx.beginPath();
      ctx.ellipse(2.5, -6.2, 2.8, 2.1, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14181f';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0.2, -6.2);
      ctx.lineTo(4.8, -6.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(1.6, -7.2, 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (isSelected) drawSelectionReticle(ctx, 0, 0, 38);
    if (this.heartTimer > 0) drawFloatingHeart(ctx, 4, -26, this.heartTimer, this.scale);

    ctx.restore();
  }
}
