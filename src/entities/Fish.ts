import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpine } from '../physics/SpineIK.ts';
import { FishSpeciesDefinition, FishMood, FishPersonality } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { drawFloatingHeart, drawSelectionReticle, isPointInRadius, drawCreatureShadow } from './EntityUtils.ts';

export class Fish {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;
  public acc: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public pitch: number = 0;

  public speed: number = 0;
  public maxSpeed: number;
  public maxForce: number = 0.16;

  public spine: FishSpine;
  public scale: number = 1.0;
  public depthLayer: number = 1; // 0: far back, 1: mid, 2: front
  public turnLockTimer: number = 0;

  // Biological & personality states
  public hunger: number = 85;
  public mood: FishMood = 'happy';
  public personality: FishPersonality;
  public wanderAngle: number = Math.random() * Math.PI * 2;

  // Burst-and-Coast (Kick-and-Glide) swimming state
  public isKicking: boolean = false;
  public kickCycleTimer: number = Math.random() * 2;
  public kickDuration: number = 0.7;
  public glideDuration: number = 1.9;

  // Animation clocks
  public swimPhase: number = Math.random() * 10;
  public finPhase: number = Math.random() * 10;
  public mouthOpen: number = 0;
  public startleTimer: number = 0;
  public heartTimer: number = 0;
  public age: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: {
      id?: string;
      name?: string;
      scale?: number;
      depthLayer?: number;
      personality?: Partial<FishPersonality>;
    }
  ) {
    this.id = options?.id || 'fish_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || this.generateName(species.name);
    this.scale = options?.scale || 0.9 + Math.random() * 0.22;
    this.depthLayer = options?.depthLayer !== undefined ? options.depthLayer : 1;

    this.pos = new Vector2D(x, y);
    const initialDir = Math.random() > 0.5 ? 1 : -1;
    this.facing = initialDir;
    this.targetFacing = initialDir;
    this.turnScaleX = initialDir;

    this.maxSpeed = species.swimSpeed.max * (0.88 + Math.random() * 0.22);
    this.speed = species.swimSpeed.min + Math.random() * 0.25;
    this.vel = new Vector2D(this.facing * this.speed, (Math.random() - 0.5) * 0.2);
    this.acc = new Vector2D(0, 0);

    this.personality = {
      bravery: options?.personality?.bravery ?? Math.random(),
      curiosity: options?.personality?.curiosity ?? Math.random(),
      greed: options?.personality?.greed ?? (0.4 + Math.random() * 0.6)
    };

    const segmentCount = 10;
    const bodyLen = this.species.baseLength * this.scale;
    const widthProfile = this.calculateWidthProfile(segmentCount, bodyLen);
    this.spine = new FishSpine(segmentCount, bodyLen, widthProfile);
  }

  private generateName(speciesName: string): string {
    const names = [
      'Finn', 'Maris', 'Coral', 'Nori', 'Sol', 'Kai', 'Sora', 'Mina',
      'Luma', 'Indigo', 'Reef', 'Echo', 'Drift', 'Marina', 'Rio', 'Pip',
      'Velvet', 'Zephyr', 'Azure', 'Amber', 'Pearl', 'Onyx', 'Cleo', 'Breeze'
    ];
    const pick = names[Math.floor(Math.random() * names.length)];
    return `${pick} (${speciesName.split(' ')[0]})`;
  }

  private calculateWidthProfile(segments: number, length: number): number[] {
    const widths: number[] = [];
    const maxHalfHeight = length * this.species.aspectRatio * 0.5;

    for (let i = 0; i < segments; i++) {
      const p = i / (segments - 1);
      let w = 0;

      switch (this.species.bodyShape) {
        case 'disc':
          w = Math.pow(Math.sin(Math.pow(p, 0.85) * Math.PI), 0.78) * (maxHalfHeight * 1.95);
          break;
        case 'slender':
          w = Math.sin(p * Math.PI * 0.9 + 0.08) * (maxHalfHeight * 1.65);
          break;
        case 'flowing':
          w = Math.pow(1 - p, 0.7) * Math.sin(Math.min(1, p * 4.2) * Math.PI * 0.5) * (maxHalfHeight * 1.95);
          break;
        case 'shark':
          if (p < 0.28) w = Math.sin((p / 0.28) * (Math.PI / 2)) * maxHalfHeight * 1.75;
          else w = Math.pow(Math.cos(((p - 0.28) / 0.72) * (Math.PI / 2)), 0.82) * maxHalfHeight * 1.75;
          break;
        case 'spiny':
          w = Math.sin(p * Math.PI * 0.92 + 0.08) * (maxHalfHeight * 1.75);
          break;
        case 'oval':
        default:
          if (p < 0.3) {
            w = Math.sin((p / 0.3) * (Math.PI / 2)) * maxHalfHeight * 1.85;
          } else {
            w = Math.pow(Math.cos(((p - 0.3) / 0.7) * (Math.PI / 2)), 0.76) * maxHalfHeight * 1.85;
          }
          break;
      }
      widths.push(Math.max(2.0, w));
    }
    return widths;
  }

  public applyForce(force: Vector2D): void {
    this.acc.add(force);
  }

  public update(delta: number, w?: number, h?: number, paceMultiplier: number = 0.85, surfaceY: number = 30): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.2);

    if (this.startleTimer > 0) {
      this.startleTimer -= delta;
      if (this.startleTimer <= 0) {
        this.mood = this.hunger < 30 ? 'hungry' : 'happy';
      }
    }
    if (this.heartTimer > 0) this.heartTimer -= delta;
    if (this.mouthOpen > 0) this.mouthOpen = Math.max(0, this.mouthOpen - delta * 4);
    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    // Gentle Burst-and-Coast cycle
    this.kickCycleTimer += delta * paceMultiplier;
    const totalCycle = this.kickDuration + this.glideDuration;
    if (this.kickCycleTimer >= totalCycle) {
      this.kickCycleTimer = 0;
      this.isKicking = true;
      this.kickDuration = 0.55 + Math.random() * 0.45;
      this.glideDuration = 1.6 + Math.random() * 1.8;
    } else {
      this.isKicking = this.kickCycleTimer < this.kickDuration;
    }

    const pace = Math.max(0.3, paceMultiplier);
    this.vel.add(this.acc.clone().mult(pace * 0.72));

    const currentMax = (this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed) * pace;
    this.vel.limit(currentMax);
    this.vel.mult(0.986);

    const minSpeed = this.species.swimSpeed.min * (this.isKicking ? 0.95 : 0.58) * pace;
    if (this.vel.magSq() < minSpeed * minSpeed) {
      this.vel.setMag(minSpeed);
    }

    // Frame-rate independent position advance
    const step = delta * 56;
    this.pos.x += this.vel.x * step;
    this.pos.y += this.vel.y * step;
    this.acc.set(0, 0);

    // Smooth boundary margins (keeps fish visibly below the water surface!)
    if (w && h) {
      const halfLen = this.species.baseLength * this.scale * 0.48;
      const minX = Math.max(36, halfLen + 14);
      const maxX = w - minX;
      const minY = surfaceY + 26 + (this.species.baseLength * this.scale * this.species.aspectRatio * 0.5);
      const maxY = h - Math.max(82, h * 0.14);

      if (this.pos.x < minX) {
        this.pos.x = minX;
        if (this.vel.x < 0) this.vel.x = Math.max(0.32 * pace, Math.abs(this.vel.x) * 0.65);
        this.targetFacing = 1;
        this.turnLockTimer = 0.9;
      } else if (this.pos.x > maxX) {
        this.pos.x = maxX;
        if (this.vel.x > 0) this.vel.x = -Math.max(0.32 * pace, Math.abs(this.vel.x) * 0.65);
        this.targetFacing = -1;
        this.turnLockTimer = 0.9;
      }

      if (this.pos.y < minY) {
        this.pos.y = minY;
        if (this.vel.y < 0) this.vel.y = Math.abs(this.vel.y) * 0.45 + 0.1;
      } else if (this.pos.y > maxY) {
        this.pos.y = maxY;
        if (this.vel.y > 0) this.vel.y = -Math.abs(this.vel.y) * 0.45 - 0.1;
      }
    }

    // Upright facing direction with generous hysteresis
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.24 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.7;
      } else if (this.vel.x < -0.24 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.7;
      }
    }

    // Smooth curved turning transition
    const turnSpeed = 2.8 + pace * 0.8;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // Clamped natural banking pitch
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.08);
    const targetPitch = Math.max(-0.28, Math.min(0.28, rawPitch * 0.55));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 3.8);

    // Fluid sine undulation clocks
    this.speed = this.vel.mag();
    const speedRatio = Math.min(2.0, this.speed / Math.max(0.2, this.species.swimSpeed.min));
    const kickMultiplier = this.isKicking ? 1.45 : 0.72;

    this.swimPhase += delta * (3.2 + speedRatio * 2.2) * kickMultiplier;
    this.finPhase += delta * (3.6 + speedRatio * 2.1);

    const waveAmp = this.startleTimer > 0 ? 1.25 : this.isKicking ? 0.92 : 0.48;
    this.spine.update(new Vector2D(0, 0), 0, this.swimPhase, waveAmp, this.species.aspectRatio);
  }

  public startle(): void {
    if (this.startleTimer <= 0) {
      this.startleTimer = 1.3;
      this.mood = 'startled';
      this.kickCycleTimer = 0;
      this.isKicking = true;
      soundManager.playFishDart();
    }
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 35);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    this.mouthOpen = 1.0;
    soundManager.playEat();
  }

  public isPointInside(x: number, y: number, tolerance: number = 0, globalScale: number = 1.0): boolean {
    const hitRadius = this.species.baseLength * this.scale * globalScale * 0.62;
    return isPointInRadius(x, y, this.pos.x, this.pos.y, hitRadius, tolerance);
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number, globalScale: number = 1.0): void {
    const baseW = this.species.baseLength * this.scale * globalScale * 0.56;
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, baseW, tankHeight, 0.28, 6, sandY);
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    isSelected: boolean = false,
    isBioluminescent: boolean = false,
    globalScale: number = 1.0,
    surfaceY: number = 28,
    showReflection: boolean = true,
    hazeColor: [number, number, number] = [28, 108, 114]
  ): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const depthScale = this.depthLayer === 0 ? 0.78 : this.depthLayer === 2 ? 1.06 : 0.94;
    const visualScale = globalScale * depthScale;

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    // Prevent razor-thin vertical wedge shard during 3D turn!
    const rawTurn = this.turnScaleX;
    const turnSign = rawTurn >= 0 ? 1 : -1;
    const absTurn = Math.abs(rawTurn);
    const easedTurn = 0.26 + 0.74 * Math.pow(absTurn, 0.72);
    ctx.scale(turnSign * easedTurn * visualScale, visualScale);

    // Atmospheric depth fade (background fish softly recede into water color!)
    if (this.depthLayer === 0) {
      ctx.globalAlpha = isBioluminescent ? 0.55 : 0.62;
    } else if (this.depthLayer === 2) {
      ctx.globalAlpha = 0.98;
    } else {
      ctx.globalAlpha = 0.9;
    }

    const { left, right } = this.spine.getContourPoints();
    const joints = this.spine.joints;
    const head = joints[0];
    const tailJoint = joints[joints.length - 1];

    // 1. Back Pectoral Fin
    this.drawPectoralFin(ctx, joints, -1);

    // 2. Caudal Tail Fin
    this.drawTailFin(ctx, tailJoint, isBioluminescent);

    // 3. Dorsal & Anal Fins
    this.drawDorsalAndAnalFins(ctx, joints, isBioluminescent);

    // 4. Sculpted Body + Clipped Pattern + Top-Lit Counter-shading + Atmospheric Tint
    this.drawBodyWithPattern(ctx, left, right, joints, isBioluminescent, hazeColor);

    // 5. Front Pectoral Fin
    this.drawPectoralFin(ctx, joints, 1);

    // 6. Subtle Realistic Eye, Operculum & Mouth
    this.drawHeadFeatures(ctx, head);

    // 7. Selection Reticle
    if (isSelected) {
      const r = this.species.baseLength * this.scale * 0.62;
      drawSelectionReticle(ctx, -r * 0.42, 0, r + 6);
    }

    // 8. Floating Heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -32, this.heartTimer, this.scale);
    }

    ctx.restore();

    // 9. Soft Undersurface Reflection when swimming near top
    if (showReflection && this.pos.y < surfaceY + 56) {
      this.drawSurfaceReflection(ctx, surfaceY, isBioluminescent, visualScale);
    }
  }

  private drawSurfaceReflection(
    ctx: CanvasRenderingContext2D,
    surfaceY: number,
    isBioluminescent: boolean,
    visualScale: number
  ): void {
    const dist = this.pos.y - surfaceY;
    if (dist > 56 || dist < 0) return;

    const alpha = (1 - dist / 56) * 0.16;
    const mirrorY = surfaceY - dist * 0.35;

    ctx.save();
    ctx.translate(this.pos.x, mirrorY);
    ctx.scale(this.facing * visualScale, -visualScale * 0.42);
    ctx.globalAlpha = alpha;

    const bodyW = this.species.baseLength * this.scale * 0.38;
    const bodyH = bodyW * this.species.aspectRatio;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.primaryColor;
    ctx.fill();
    ctx.restore();
  }

  private buildBodyPath(ctx: CanvasRenderingContext2D, left: Vector2D[], right: Vector2D[]): void {
    ctx.beginPath();
    const mouthExt = this.mouthOpen * 3;
    ctx.moveTo(4 + mouthExt, 0);

    for (let i = 0; i < left.length - 1; i++) {
      const p0 = left[i];
      const p1 = left[i + 1];
      ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
    }
    ctx.lineTo(left[left.length - 1].x, left[left.length - 1].y);
    ctx.lineTo(right[right.length - 1].x, right[right.length - 1].y);

    for (let i = right.length - 1; i > 0; i--) {
      const p0 = right[i];
      const p1 = right[i - 1];
      ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
    }
    ctx.closePath();
  }

  private drawBodyWithPattern(
    ctx: CanvasRenderingContext2D,
    left: Vector2D[],
    right: Vector2D[],
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean,
    hazeColor: [number, number, number]
  ): void {
    const bodyHeight = this.species.baseLength * this.scale * this.species.aspectRatio;

    ctx.save();
    this.buildBodyPath(ctx, left, right);

    // Real dorsal-lit countershading gradient
    const bodyGrad = ctx.createLinearGradient(0, -bodyHeight * 0.65, 0, bodyHeight * 0.65);
    if (isBioluminescent && this.species.glowColor) {
      bodyGrad.addColorStop(0, this.species.glowColor);
      bodyGrad.addColorStop(0.5, this.species.primaryColor);
      bodyGrad.addColorStop(1, '#0c1824');
    } else if (this.species.pattern === 'gramma-split') {
      const hGrad = ctx.createLinearGradient(4, 0, -this.species.baseLength * this.scale, 0);
      hGrad.addColorStop(0, this.species.primaryColor);
      hGrad.addColorStop(0.52, '#b0564a');
      hGrad.addColorStop(1, this.species.secondaryColor);
      ctx.fillStyle = hGrad;
      ctx.fill();
      this.clipPatternsAndLighting(ctx, left, right, joints, isBioluminescent, bodyHeight, hazeColor);
      ctx.restore();
      return;
    } else {
      bodyGrad.addColorStop(0, this.species.primaryColor);
      bodyGrad.addColorStop(0.62, this.species.primaryColor);
      bodyGrad.addColorStop(1, this.species.id === 'reef-shark' || this.species.id === 'neon-tetra' ? this.species.secondaryColor : this.species.accentColor === '#1b1d21' ? '#e8ceb3' : this.species.secondaryColor);
    }

    ctx.fillStyle = bodyGrad;
    ctx.fill();

    this.clipPatternsAndLighting(ctx, left, right, joints, isBioluminescent, bodyHeight, hazeColor);
    ctx.restore();
  }

  private clipPatternsAndLighting(
    ctx: CanvasRenderingContext2D,
    left: Vector2D[],
    right: Vector2D[],
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean,
    bodyHeight: number,
    hazeColor: [number, number, number]
  ): void {
    // Clip EVERYTHING strictly inside the sculpted fish body silhouette!
    ctx.save();
    this.buildBodyPath(ctx, left, right);
    ctx.clip();

    // Draw organic species pattern cleanly clipped inside body
    this.drawPattern(ctx, joints, isBioluminescent);

    // Subtle sunlit dorsal rim highlight (grounds the fish in the tank's overhead light!)
    const sheenGrad = ctx.createLinearGradient(0, -bodyHeight * 0.6, 0, bodyHeight * 0.58);
    sheenGrad.addColorStop(0, 'rgba(240, 255, 252, 0.28)');
    sheenGrad.addColorStop(0.32, 'rgba(240, 255, 252, 0.04)');
    sheenGrad.addColorStop(0.75, 'rgba(8, 22, 30, 0.0)');
    sheenGrad.addColorStop(1, 'rgba(5, 16, 24, 0.34)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(-this.species.baseLength * this.scale - 20, -bodyHeight, this.species.baseLength * this.scale + 40, bodyHeight * 2);

    // Subtle iridescent flank glint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.ellipse(-this.species.baseLength * this.scale * 0.26, -bodyHeight * 0.1, this.species.baseLength * this.scale * 0.28, bodyHeight * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Background-layer atmospheric water color haze
    if (this.depthLayer === 0 && !isBioluminescent) {
      ctx.fillStyle = `rgba(${hazeColor[0]}, ${hazeColor[1]}, ${hazeColor[2]}, 0.32)`;
      ctx.fillRect(-this.species.baseLength * this.scale - 20, -bodyHeight, this.species.baseLength * this.scale + 40, bodyHeight * 2);
    }

    ctx.restore();

    // Whisper-soft outer edge
    ctx.strokeStyle = isBioluminescent && this.species.glowColor
      ? this.species.glowColor
      : 'rgba(10, 22, 30, 0.2)';
    ctx.lineWidth = 0.85;
    this.buildBodyPath(ctx, left, right);
    ctx.stroke();
  }

  private drawTailFin(
    ctx: CanvasRenderingContext2D,
    tailJoint: { pos: Vector2D; angle: number; width: number },
    isBioluminescent: boolean
  ): void {
    ctx.save();
    ctx.translate(tailJoint.pos.x + 1.5, tailJoint.pos.y);

    const tailWiggle = Math.sin(this.swimPhase - 2.6) * (this.isKicking ? 0.28 : 0.11);
    ctx.rotate(tailWiggle);

    const isFlow = this.species.finType === 'flowing';
    const finLen = this.species.baseLength * this.scale * (isFlow ? 0.72 : 0.42);
    const finHeight = this.species.baseLength * this.scale * (isFlow ? 0.52 : 0.38);

    ctx.beginPath();
    ctx.moveTo(0, 0);

    if (this.species.finType === 'forked') {
      ctx.quadraticCurveTo(-finLen * 0.45, -finHeight * 0.78, -finLen, -finHeight * 0.72);
      ctx.quadraticCurveTo(-finLen * 0.55, 0, -finLen, finHeight * 0.72);
      ctx.quadraticCurveTo(-finLen * 0.45, finHeight * 0.78, 0, 0);
    } else if (this.species.finType === 'heterocercal') {
      // Sleek Blacktip Reef Shark caudal fin
      ctx.quadraticCurveTo(-finLen * 0.35, -finHeight * 0.95, -finLen * 1.15, -finHeight * 1.18);
      ctx.quadraticCurveTo(-finLen * 0.65, -finHeight * 0.32, -finLen * 0.38, 0);
      ctx.quadraticCurveTo(-finLen * 0.52, finHeight * 0.45, -finLen * 0.68, finHeight * 0.62);
      ctx.quadraticCurveTo(-finLen * 0.28, finHeight * 0.32, 0, 0);
    } else if (isFlow) {
      const wave1 = Math.sin(this.finPhase * 1.2) * 6;
      const wave2 = Math.cos(this.finPhase * 0.95) * 5;
      ctx.bezierCurveTo(-finLen * 0.35, -finHeight * 0.65, -finLen * 0.78, -finHeight * 0.85 + wave1, -finLen, -finHeight * 0.35 + wave1);
      ctx.bezierCurveTo(-finLen * 1.12, wave2, -finLen * 0.85, finHeight * 0.68 + wave2, -finLen * 0.45, finHeight * 0.62);
      ctx.quadraticCurveTo(-finLen * 0.15, finHeight * 0.25, 0, 0);
    } else if (this.species.finType === 'triangular') {
      ctx.quadraticCurveTo(-finLen * 0.45, -finHeight * 0.62, -finLen, -finHeight * 0.65);
      ctx.quadraticCurveTo(-finLen * 0.85, 0, -finLen, finHeight * 0.65);
      ctx.quadraticCurveTo(-finLen * 0.45, finHeight * 0.62, 0, 0);
    } else {
      ctx.quadraticCurveTo(-finLen * 0.52, -finHeight * 0.65, -finLen * 0.92, -finHeight * 0.42);
      ctx.quadraticCurveTo(-finLen * 1.05, 0, -finLen * 0.92, finHeight * 0.42);
      ctx.quadraticCurveTo(-finLen * 0.52, finHeight * 0.65, 0, 0);
    }

    const finGrad = ctx.createLinearGradient(0, 0, -finLen, 0);
    if (this.species.id === 'blue-tang') {
      finGrad.addColorStop(0, '#111827');
      finGrad.addColorStop(0.28, '#dfc044');
      finGrad.addColorStop(1, 'rgba(223, 192, 68, 0.52)');
    } else if (isBioluminescent && this.species.glowColor) {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(1, 'rgba(120, 235, 240, 0.35)');
    } else {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(0.68, this.species.secondaryColor);
      finGrad.addColorStop(1, 'rgba(225, 238, 242, 0.26)');
    }

    ctx.fillStyle = finGrad;
    ctx.globalAlpha *= isFlow ? 0.68 : 0.78;
    ctx.fill();

    // Black tip shading on reef shark tail lobes
    if (this.species.id === 'reef-shark') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(20, 24, 28, 0.85)';
      ctx.beginPath();
      ctx.arc(-finLen * 1.12, -finHeight * 1.16, finLen * 0.24, 0, Math.PI * 2);
      ctx.arc(-finLen * 0.68, finHeight * 0.62, finLen * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Delicate translucent fin rays
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.22)';
    ctx.lineWidth = 0.75;
    const rays = isFlow ? 8 : 5;
    for (let r = 1; r < rays; r++) {
      const a = (r / rays - 0.5) * 0.78;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-finLen * 0.86 * Math.cos(a), finLen * 0.86 * Math.sin(a));
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawDorsalAndAnalFins(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    if (joints.length < 8) return;

    // Dedicated sleek anatomical fins for Blacktip Reef Shark
    if (this.species.id === 'reef-shark') {
      ctx.save();
      const dStart = joints[2];
      const dApex = joints[3];
      const dTrail = joints[4];
      const dEnd = joints[5];
      const dorsalH = this.species.baseLength * this.scale * 0.28;

      const apexX = dApex.pos.x - 4;
      const apexY = -dApex.width * 0.48 - dorsalH;

      const drawDorsal = () => {
        ctx.beginPath();
        ctx.moveTo(dStart.pos.x, -dStart.width * 0.42);
        ctx.quadraticCurveTo(apexX + 9, apexY + dorsalH * 0.32, apexX, apexY);
        ctx.quadraticCurveTo(apexX - 8, apexY + dorsalH * 0.65, dTrail.pos.x - 2, -dTrail.width * 0.44 - 4);
        ctx.lineTo(dEnd.pos.x, -dEnd.width * 0.38);
        ctx.closePath();
      };

      drawDorsal();
      ctx.fillStyle = this.species.primaryColor;
      ctx.fill();

      ctx.save();
      drawDorsal();
      ctx.clip();
      ctx.fillStyle = 'rgba(235, 240, 242, 0.75)';
      ctx.fillRect(apexX - 30, apexY + dorsalH * 0.24, 60, 4);
      ctx.fillStyle = '#181c20';
      ctx.fillRect(apexX - 30, apexY - 6, 60, dorsalH * 0.3);
      ctx.restore();

      // Small second dorsal fin
      ctx.beginPath();
      ctx.moveTo(joints[7].pos.x + 4, -joints[7].width * 0.42);
      ctx.lineTo(joints[7].pos.x - 4, -joints[7].width * 0.42 - dorsalH * 0.3);
      ctx.lineTo(joints[8].pos.x, -joints[8].width * 0.38);
      ctx.closePath();
      ctx.fillStyle = '#252c33';
      ctx.fill();

      ctx.restore();
      return;
    }

    ctx.save();
    const dStart = joints[1];
    const dMid = joints[4];
    const dEnd = joints[7];
    const isFlow = this.species.finType === 'flowing';
    const isDisc = this.species.bodyShape === 'disc';
    const dorsalH = this.species.baseLength * this.scale * (isDisc ? 0.34 : isFlow ? 0.34 : 0.22);

    // Translucent dorsal membrane
    ctx.beginPath();
    ctx.moveTo(dStart.pos.x, -dStart.width * 0.4);
    ctx.quadraticCurveTo(
      dMid.pos.x - 4,
      -dMid.width * 0.48 - dorsalH,
      dEnd.pos.x,
      -dEnd.width * 0.36
    );
    ctx.closePath();

    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.secondaryColor;
    ctx.globalAlpha *= 0.68;
    ctx.fill();

    // Moorish Idol delicate trailing dorsal pennant
    if (this.species.id === 'moorish-idol') {
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(dStart.pos.x + 1, -dStart.width * 0.42);
      const wave = Math.sin(this.swimPhase * 1.15) * 7;
      ctx.quadraticCurveTo(
        dStart.pos.x - 20,
        -dStart.width * 0.46 - dorsalH * 1.45 + wave,
        dStart.pos.x - 48,
        -dStart.width * 0.42 - dorsalH * 2.15 + wave * 0.6
      );
      ctx.strokeStyle = '#ebe6d8';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Lionfish feathered radiating spines
    if (this.species.id === 'lionfish') {
      ctx.globalAlpha = 0.78;
      for (let s = 1; s <= 7; s++) {
        const j = joints[s];
        const tipX = j.pos.x - s * 2.6;
        const tipY = -j.width * 0.46 - (18 + (s % 2 === 0 ? 6 : 0)) * this.scale - Math.sin(this.swimPhase * 0.8 + s) * 2.5;
        ctx.strokeStyle = s % 2 === 0 ? this.species.primaryColor : this.species.secondaryColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(j.pos.x, -j.width * 0.42);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
    }

    // Anal fin
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    const aStart = joints[4];
    const aMid = joints[6];
    const aEnd = joints[8];
    const analH = dorsalH * 0.72;
    ctx.moveTo(aStart.pos.x, aStart.width * 0.4);
    ctx.quadraticCurveTo(aMid.pos.x - 2, aMid.width * 0.48 + analH, aEnd.pos.x, aEnd.width * 0.36);
    ctx.closePath();
    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.secondaryColor;
    ctx.fill();

    ctx.restore();
  }

  private drawPectoralFin(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    side: number
  ): void {
    if (joints.length < 3) return;

    if (this.species.id === 'reef-shark') {
      const pJoint = joints[2];
      ctx.save();
      ctx.translate(pJoint.pos.x, side * (pJoint.width * 0.3));
      const len = this.species.baseLength * this.scale * 0.32;
      const wid = len * 0.34;
      ctx.rotate(0.18 * side);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-len * 0.34, side * wid * 1.05, -len, side * wid * 0.62);
      ctx.quadraticCurveTo(-len * 0.56, side * wid * 0.1, 0, 0);
      ctx.closePath();
      ctx.fillStyle = side === 1 ? this.species.primaryColor : 'rgba(85, 102, 112, 0.55)';
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#181c20';
      ctx.beginPath();
      ctx.arc(-len, side * wid * 0.62, len * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    const joint = joints[1];
    ctx.save();
    ctx.translate(joint.pos.x, side * (joint.width * 0.22));
    const flapAngle = Math.sin(this.finPhase + (side === 1 ? 0 : 0.45)) * 0.28;
    ctx.rotate(flapAngle);

    const isLion = this.species.id === 'lionfish';
    const finW = this.species.baseLength * this.scale * (isLion ? 0.52 : 0.24);
    const finH = finW * (isLion ? 0.95 : 0.58);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-finW * 0.45, finH * 0.85 * side, -finW, finH * 0.38 * side);
    ctx.quadraticCurveTo(-finW * 0.55, 0, 0, 0);
    ctx.closePath();

    ctx.fillStyle = side === 1 ? 'rgba(235, 245, 250, 0.34)' : 'rgba(190, 215, 230, 0.22)';
    ctx.fill();
    ctx.strokeStyle = isLion ? 'rgba(140, 59, 50, 0.45)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.restore();
  }

  private drawPattern(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    switch (this.species.pattern) {
      case 'clown-stripes': {
        const bars = [
          { idx: 1, w: 4.5 },
          { idx: 4, w: 5.5 },
          { idx: 7, w: 3.5 }
        ];
        for (const bar of bars) {
          if (bar.idx >= joints.length) continue;
          const j = joints[bar.idx];
          const bw = bar.w * this.scale;
          const h = j.width * 0.72;
          ctx.beginPath();
          ctx.moveTo(j.pos.x - bw, -h);
          ctx.quadraticCurveTo(j.pos.x - bw * 0.4, 0, j.pos.x - bw, h);
          ctx.lineTo(j.pos.x + bw, h);
          ctx.quadraticCurveTo(j.pos.x + bw * 1.4, 0, j.pos.x + bw, -h);
          ctx.closePath();
          ctx.fillStyle = '#f2ece1';
          ctx.fill();
          ctx.strokeStyle = '#1b1d21';
          ctx.lineWidth = 1.4 * this.scale;
          ctx.stroke();
        }
        break;
      }

      case 'moorish-bands': {
        if (joints.length >= 7) {
          ctx.fillStyle = '#ebe6d8';
          ctx.fillRect(joints[1].pos.x - 16 * this.scale, -50, 12 * this.scale, 100);
          ctx.fillStyle = '#1f2326';
          ctx.beginPath();
          ctx.ellipse(joints[1].pos.x, 0, 5.8 * this.scale, joints[1].width * 0.7, 0, 0, Math.PI * 2);
          ctx.ellipse(joints[4].pos.x + 2, 0, 7.5 * this.scale, joints[4].width * 0.75, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d4822f';
          ctx.beginPath();
          ctx.arc(3, -1, 2.2 * this.scale, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'lionfish-stripes': {
        for (let i = 1; i < joints.length - 1; i++) {
          const j = joints[i];
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(223, 214, 197, 0.75)' : 'rgba(74, 43, 38, 0.75)';
          ctx.lineWidth = 2.6 * this.scale;
          ctx.beginPath();
          ctx.moveTo(j.pos.x, -j.width * 0.65);
          ctx.quadraticCurveTo(j.pos.x + 2, 0, j.pos.x - 2, j.width * 0.65);
          ctx.stroke();
        }
        break;
      }

      case 'tang-palette': {
        if (joints.length >= 7) {
          // Painterly black Blue Tang marking clipped cleanly inside body
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.moveTo(joints[1].pos.x + 2, -2);
          ctx.quadraticCurveTo(joints[3].pos.x, -joints[3].width * 0.42, joints[6].pos.x, -2);
          ctx.quadraticCurveTo(joints[5].pos.x, joints[5].width * 0.14, joints[2].pos.x, 3);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#255da8';
          ctx.beginPath();
          ctx.ellipse(joints[4].pos.x + 2, -1, 6.5 * this.scale, 3.8 * this.scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'tetra-glow': {
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < joints.length - 3; i++) {
          const j = joints[i];
          if (i === 0) ctx.moveTo(j.pos.x, -1.2 * this.scale);
          else ctx.lineTo(j.pos.x, -1.2 * this.scale);
        }
        ctx.strokeStyle = isBioluminescent ? '#7df9ff' : '#58d9e0';
        ctx.lineWidth = 2.3 * this.scale;
        ctx.stroke();

        ctx.beginPath();
        for (let i = 3; i < joints.length - 1; i++) {
          const j = joints[i];
          if (i === 3) ctx.moveTo(j.pos.x, j.width * 0.25);
          else ctx.lineTo(j.pos.x, j.width * 0.25);
        }
        ctx.strokeStyle = '#c44545';
        ctx.lineWidth = 2.4 * this.scale;
        ctx.stroke();
        break;
      }

      case 'discus-bands': {
        ctx.strokeStyle = 'rgba(79, 168, 181, 0.5)';
        ctx.lineWidth = 2.0;
        for (let i = 1; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, -j.width * 0.6);
          ctx.quadraticCurveTo(j.pos.x + 3, 0, j.pos.x - 1, j.width * 0.6);
          ctx.stroke();
        }
        break;
      }

      case 'angel-stripes': {
        ctx.strokeStyle = 'rgba(212, 180, 87, 0.45)';
        ctx.lineWidth = 2.2;
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, -j.width * 0.6);
          ctx.lineTo(j.pos.x - 2, j.width * 0.6);
          ctx.stroke();
        }
        break;
      }

      case 'mandarin-swirls': {
        ctx.strokeStyle = '#2c5b8f';
        ctx.lineWidth = 2.0;
        for (let i = 1; i < joints.length - 2; i++) {
          const j = joints[i];
          ctx.beginPath();
          ctx.arc(j.pos.x, 0, j.width * 0.34, 0, Math.PI * 1.25);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(73, 158, 138, 0.65)';
        ctx.lineWidth = 1.4;
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.arc(j.pos.x, -2, j.width * 0.24, Math.PI * 0.5, Math.PI * 1.9);
          ctx.stroke();
        }
        break;
      }

      case 'shark-blacktip': {
        // Subtle crisp countershading line + 5 fine gill slits
        ctx.fillStyle = 'rgba(225, 232, 235, 0.72)';
        ctx.beginPath();
        ctx.moveTo(joints[0].pos.x + 2, 2);
        for (let i = 1; i < joints.length; i++) {
          ctx.lineTo(joints[i].pos.x, joints[i].width * 0.14);
        }
        ctx.lineTo(joints[joints.length - 1].pos.x, joints[joints.length - 1].width * 0.6);
        for (let i = joints.length - 1; i >= 0; i--) {
          ctx.lineTo(joints[i].pos.x, joints[i].width * 0.6);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(24, 34, 42, 0.45)';
        ctx.lineWidth = 1.0;
        for (let g = 0; g < 5; g++) {
          const gx = joints[1].pos.x - g * 3.8 * this.scale;
          ctx.beginPath();
          ctx.moveTo(gx, -3 * this.scale);
          ctx.quadraticCurveTo(gx - 1.2, 1 * this.scale, gx, 5 * this.scale);
          ctx.stroke();
        }
        break;
      }
    }
  }

  private drawHeadFeatures(ctx: CanvasRenderingContext2D, head: { pos: Vector2D; angle: number; width: number }): void {
    const eyeX = head.pos.x - 1.5 * this.scale;
    const eyeY = -head.width * 0.14;
    const eyeR = Math.max(1.5, Math.min(3.4, 2.5 * this.scale * (this.species.baseLength / 58)));

    // Subtle natural recessed eye (no cartoonish giant white sclera ring!)
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR * 1.12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 22, 28, 0.45)';
    ctx.fill();

    // Soft metallic iris
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fillStyle = this.species.id === 'discus' ? '#a64d3f' : this.species.id === 'clownfish' ? '#c98838' : '#7a8a92';
    ctx.fill();

    // Deep dark pupil
    ctx.beginPath();
    ctx.arc(eyeX + eyeR * 0.1, eyeY, eyeR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1014';
    ctx.fill();

    // Tiny soft wet specular glint
    ctx.beginPath();
    ctx.arc(eyeX - eyeR * 0.25, eyeY - eyeR * 0.28, eyeR * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    // Soft gill operculum curve
    if (this.species.id !== 'reef-shark') {
      ctx.beginPath();
      ctx.arc(head.pos.x - 7 * this.scale, 0, head.width * 0.36, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.strokeStyle = 'rgba(10, 18, 24, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
}
