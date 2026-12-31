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
 * Realistic True Crabs (no hermit shell):
 * - Blue Swimming Crab (cobalt claws, lateral spines, paddle hind legs)
 * - Pom-Pom Boxer Crab (ivory/espresso mosaic shell waving live miniature anemones!)
 * - Sally Lightfoot Reef Crab (crimson carapace, turquoise speckles, striped legs)
 */
export class TrueCrab {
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

  public hunger: number = 82;
  public mood: FishMood = 'happy';
  public heartTimer: number = 0;

  public legPhase: number = Math.random() * Math.PI * 2;
  public clawPhase: number = Math.random() * Math.PI * 2;
  public walkTimer: number = 0;
  public isWalking: boolean = true;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'tcrab_' + Math.random().toString(36).substring(2, 9);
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
    this.vel = new Vector2D(this.facing * 0.38, 0);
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
    this.clawPhase += dt * (this.species.id === 'pom-pom-crab' ? 3.2 : 2.1);

    const seek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      230,
      15,
      0.62,
      () => this.eatFood()
    );

    if (seek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = seek.targetFacing;
    } else {
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.4;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.25 + Math.random() * 0.42);
          this.depthTarget = Math.random();
          this.walkTimer = 1.8 + Math.random() * 3.0;
        } else {
          this.vel.x = 0;
          this.walkTimer = 1.6 + Math.random() * 3.0;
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
      this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.42);
      this.legPhase += dt * 11.0;
    }

    const resolved = resolveGroundObstacles(
      this.pos,
      this.vel,
      this.depthLane,
      this.depthTarget,
      baseSand,
      rocks,
      airstones,
      26 * this.scale,
      dt,
      w,
      pad
    );
    this.depthLane = resolved.depthLane;
    this.depthTarget = resolved.depthTarget;
    if (resolved.nearRock && !this.isWalking && !seek.isSeeking) {
      this.walkTimer = Math.min(5.5, this.walkTimer + dt * 0.22);
    }
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 2;

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y, 26 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x, this.pos.y, 26 * this.scale, 6.5 * this.scale, 10);
  }

  private drawMiniAnemone(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number): void {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.sin(phase + i) * 0.14;
      const len = 5.5 + (i % 2) * 2.2;
      ctx.strokeStyle = i % 2 === 0 ? '#f0c4bf' : '#e8999a';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
      ctx.fillStyle = '#fff5ee';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * len, Math.sin(a) * len, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d47c80';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const isBlue = this.species.id === 'blue-crab';
    const isPom = this.species.id === 'pom-pom-crab';

    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.scale(this.facing * this.scale, this.scale);

    const legColor = isBlue ? '#28647c' : isPom ? '#6e5243' : '#a63f2e';
    const legAccent = isBlue ? '#65b4cf' : isPom ? '#dfd2be' : '#d99e4c';

    // 1. Far-side articulated walking legs (darkened for 3D depth)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let l = 0; l < 3; l++) {
      const side = -1;
      const step = this.isWalking ? Math.sin(this.legPhase + l * 1.9 + 1.0) * 3.0 : 0;
      const lx = -10 + l * 5.2;
      ctx.strokeStyle = 'rgba(22, 30, 34, 0.45)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx - 4 + side * 2, 5.5 + step * 0.4);
      ctx.lineTo(lx - 8, 11.5);
      ctx.stroke();
    }

    // 2. Near-side multi-jointed walking legs + swimming back paddle on Blue Crab
    for (let l = 0; l < 4; l++) {
      const step = this.isWalking ? Math.sin(this.legPhase + l * 1.6) * 3.2 : 0;
      const dir = l < 2 ? -1 : 1;
      const lx = -11 + l * 7.2;

      ctx.strokeStyle = legColor;
      ctx.lineWidth = isBlue ? 2.4 : 2.1;
      ctx.beginPath();
      ctx.moveTo(lx, 1);
      ctx.lineTo(lx + dir * 7.5, 4.5 + step * 0.5);
      ctx.lineTo(lx + dir * 13.5, 11.5 + Math.max(-2, step * 0.3));
      ctx.stroke();

      // Banded leg knee highlight
      ctx.strokeStyle = legAccent;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(lx + dir * 5.5, 3.5 + step * 0.35);
      ctx.lineTo(lx + dir * 9.0, 6.2 + step * 0.45);
      ctx.stroke();

      // Flattened cobalt swimming paddle on Blue Crab rear leg!
      if (isBlue && l === 0) {
        ctx.fillStyle = '#2d82ab';
        ctx.beginPath();
        ctx.ellipse(lx - 13, 10 + step * 0.3, 5.5, 2.8, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Sculpted hexagonal/diamond carapace shell (3D dome shading!)
    const traceCarapace = () => {
      ctx.beginPath();
      if (isBlue) {
        // Classic wide sharp lateral spines on Blue Swimming Crab
        ctx.moveTo(-21, -2);
        ctx.quadraticCurveTo(-13, -10.5, 0, -10.2);
        ctx.quadraticCurveTo(13, -10.5, 21, -2);
        ctx.quadraticCurveTo(14, 5.5, 0, 6.2);
        ctx.quadraticCurveTo(-14, 5.5, -21, -2);
      } else if (isPom) {
        ctx.ellipse(0, -1.5, 11.5, 7.8, 0, 0, Math.PI * 2);
      } else {
        // Sally Lightfoot rounded pentagonal reef carapace
        ctx.moveTo(-14, -2);
        ctx.bezierCurveTo(-12, -10, 12, -10, 14, -2);
        ctx.bezierCurveTo(13, 5.2, -13, 5.2, -14, -2);
      }
      ctx.closePath();
    };

    traceCarapace();
    const grad = ctx.createRadialGradient(-3, -6, 2, 0, 0, isBlue ? 22 : 14);
    if (isBlue) {
      grad.addColorStop(0, '#62908c');
      grad.addColorStop(0.55, '#3b6b78');
      grad.addColorStop(1, '#203c47');
    } else if (isPom) {
      grad.addColorStop(0, '#ede2ce');
      grad.addColorStop(0.65, '#d4c3aa');
      grad.addColorStop(1, '#8c7258');
    } else {
      grad.addColorStop(0, '#d9723c');
      grad.addColorStop(0.55, '#b53d2e');
      grad.addColorStop(1, '#5c1f1a');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Clipped carapace markings
    ctx.save();
    traceCarapace();
    ctx.clip();
    if (isPom) {
      // Signature dark mosaic puzzle patches
      ctx.strokeStyle = '#5c4033';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -10); ctx.lineTo(-2, -1); ctx.lineTo(-7, 6);
      ctx.moveTo(6, -10); ctx.lineTo(2, -1); ctx.lineTo(7, 6);
      ctx.moveTo(-2, -1); ctx.lineTo(2, -1);
      ctx.stroke();
    } else if (isBlue) {
      ctx.fillStyle = 'rgba(220, 235, 228, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, -4, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sally Lightfoot turquoise dorsal speckles
      ctx.fillStyle = 'rgba(84, 198, 212, 0.72)';
      for (const s of [{ x: -6, y: -4 }, { x: 0, y: -6 }, { x: 6, y: -4 }, { x: -3, y: 0 }, { x: 4, y: 0 }]) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    traceCarapace();
    ctx.strokeStyle = 'rgba(18, 24, 28, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 4. Subtle carapace ridges & shorter natural stalked eyes
    ctx.strokeStyle = isBlue ? 'rgba(20, 40, 48, 0.32)' : isPom ? 'rgba(72, 52, 38, 0.24)' : 'rgba(62, 18, 16, 0.28)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(isBlue ? -13 : -8, -4.5);
    ctx.quadraticCurveTo(0, -6.5, isBlue ? 13 : 8, -4.5);
    ctx.stroke();

    for (const ex of [-4.6, 4.6]) {
      ctx.strokeStyle = isBlue ? '#3e7380' : isPom ? '#9e8468' : '#b53d2e';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(ex, -7.2);
      ctx.lineTo(ex * 1.12, -10.8);
      ctx.stroke();
      ctx.fillStyle = '#0c0d10';
      ctx.beginPath();
      ctx.arc(ex * 1.12, -10.8, 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(ex * 1.12 - 0.45, -11.3, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Front Chelipeds (Claws) — or Pom-Pom waving anemones!
    const wave = Math.sin(this.clawPhase);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * (isBlue ? 12.5 : 8.5), 0.5);
      ctx.rotate(side * (isPom ? 0.34 + wave * 0.38 : 0.16 + wave * 0.10));

      if (isPom) {
        ctx.strokeStyle = '#d4c3aa';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * 5, -6);
        ctx.stroke();
        this.drawMiniAnemone(ctx, side * 6.5, -7.5, this.clawPhase + side);
      } else {
        // Upper arm segment
        ctx.strokeStyle = isBlue ? '#286f94' : '#9c3426';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * 4.5, 2.2);
        ctx.stroke();

        // Sculpted claw palm & hinged pincers
        const clawFill = isBlue ? '#2a82b0' : '#bc3f2e';
        const tipFill = isBlue ? '#c44238' : '#e6b25e';
        ctx.fillStyle = clawFill;
        ctx.beginPath();
        ctx.moveTo(side * 3.5, 0.5);
        ctx.quadraticCurveTo(side * 10, -2.5, side * 14.5, 1.8);
        ctx.quadraticCurveTo(side * 10, 5.8, side * 3.5, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(18, 28, 36, 0.32)';
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Crisp hinged finger tips
        ctx.fillStyle = tipFill;
        ctx.beginPath();
        ctx.ellipse(side * 13.2, 1.6, 2.6, 1.05, side * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 20, 18, 0.45)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(side * 10.2, 2.1);
        ctx.lineTo(side * 15.2, 1.9);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (isSelected) drawSelectionReticle(ctx, 0, 0, 30);
    if (this.heartTimer > 0) drawFloatingHeart(ctx, 0, -28, this.heartTimer, this.scale);

    ctx.restore();
  }
}
