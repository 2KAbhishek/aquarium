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
  /** Smooth continuous 3D yaw angle: 0 = facing right (+X), PI = facing left (-X). */
  public yaw: number = 0;
  public yawVel: number = 0;
  public turnScaleX: number = 1;
  public turnBend: number = 0; // smoothed -1..1 spine curvature from turning
  public pitch: number = 0;
  public verticalArc: number = 0;

  public speed: number = 0;
  public maxSpeed: number;
  public maxForce: number = 0.14;

  public spine: FishSpine;
  public scale: number = 1.0;
  public depthLayer: number = 1; // 0: far back, 1: mid, 2: front
  public turnLockTimer: number = 0;

  // Biological & personality states
  public hunger: number = 85;
  public mood: FishMood = 'happy';
  public personality: FishPersonality;
  public wanderAngle: number = Math.random() * Math.PI * 2;
  private turnVerticalBias: number = Math.random() < 0.5 ? 1 : -1;

  // Burst-and-Coast (Kick-and-Glide) swimming state
  public isKicking: boolean = false;
  public kickCycleTimer: number = Math.random() * 2;
  public kickDuration: number = 0.7;
  public glideDuration: number = 1.9;

  // Animation clocks
  public swimPhase: number = Math.random() * 10;
  public finPhase: number = Math.random() * 10;
  public gillPhase: number = Math.random() * 10;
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
    this.yaw = initialDir === 1 ? 0 : Math.PI;
    this.turnScaleX = initialDir;

    this.maxSpeed = species.swimSpeed.max * (0.88 + Math.random() * 0.22);
    this.speed = species.swimSpeed.min + Math.random() * 0.25;
    this.vel = new Vector2D(this.facing * this.speed, (Math.random() - 0.5) * 0.16);
    this.acc = new Vector2D(0, 0);

    this.personality = {
      bravery: options?.personality?.bravery ?? Math.random(),
      curiosity: options?.personality?.curiosity ?? Math.random(),
      greed: options?.personality?.greed ?? (0.4 + Math.random() * 0.6)
    };

    const segmentCount = 12;
    const bodyLen = this.species.baseLength * this.scale;
    const widthProfile = this.calculateWidthProfile(segmentCount, bodyLen);
    this.spine = new FishSpine(segmentCount, bodyLen, widthProfile);
  }

  private generateName(speciesName: string): string {
    const names = [
      'Finn', 'Maris', 'Coral', 'Nori', 'Sol', 'Kai', 'Sora', 'Mina',
      'Luma', 'Indigo', 'Reef', 'Echo', 'Drift', 'Marina', 'Rio', 'Pip',
      'Velvet', 'Zephyr', 'Azure', 'Amber', 'Pearl', 'Onyx', 'Cleo', 'Breeze',
      'Koi', 'Saffron', 'Tide', 'Vela', 'Iris', 'Brio', 'Cove', 'Lago'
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
          w = Math.pow(Math.sin(Math.pow(p, 0.85) * Math.PI), 0.78) * (maxHalfHeight * 1.98);
          break;
        case 'slender':
          w = Math.sin(p * Math.PI * 0.9 + 0.08) * (maxHalfHeight * 1.62);
          break;
        case 'box':
          w = Math.pow(Math.sin(Math.min(1, p * 0.95 + 0.03) * Math.PI), 0.48) * (maxHalfHeight * 1.72);
          break;
        case 'flowing':
          w = Math.pow(1 - p, 0.68) * Math.sin(Math.min(1, p * 4.5) * Math.PI * 0.5) * (maxHalfHeight * 1.95);
          break;
        case 'shark':
          if (p < 0.28) w = Math.sin((p / 0.28) * (Math.PI / 2)) * maxHalfHeight * 1.78;
          else w = Math.pow(Math.cos(((p - 0.28) / 0.72) * (Math.PI / 2)), 0.84) * maxHalfHeight * 1.78;
          break;
        case 'spiny':
          w = Math.sin(p * Math.PI * 0.92 + 0.08) * (maxHalfHeight * 1.78);
          break;
        case 'oval':
        default:
          if (p < 0.3) {
            w = Math.sin((p / 0.3) * (Math.PI / 2)) * maxHalfHeight * 1.88;
          } else {
            w = Math.pow(Math.cos(((p - 0.3) / 0.7) * (Math.PI / 2)), 0.78) * maxHalfHeight * 1.88;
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
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.2);

    if (this.startleTimer > 0) {
      this.startleTimer -= dt;
      if (this.startleTimer <= 0) {
        this.mood = this.hunger < 30 ? 'hungry' : 'happy';
      }
    }
    if (this.heartTimer > 0) this.heartTimer -= dt;
    if (this.mouthOpen > 0) this.mouthOpen = Math.max(0, this.mouthOpen - dt * 4);
    if (this.turnLockTimer > 0) this.turnLockTimer -= dt;

    // Gentle Burst-and-Coast cycle
    this.kickCycleTimer += dt * paceMultiplier;
    const totalCycle = this.kickDuration + this.glideDuration;
    if (this.kickCycleTimer >= totalCycle) {
      this.kickCycleTimer = 0;
      this.isKicking = true;
      this.kickDuration = 0.52 + Math.random() * 0.45;
      this.glideDuration = 1.6 + Math.random() * 1.9;
    } else {
      this.isKicking = this.kickCycleTimer < this.kickDuration;
    }

    const pace = Math.max(0.3, paceMultiplier);
    this.vel.add(this.acc.clone().mult(pace * 0.68));

    // Real fish decelerate naturally during tight mid-turn pivot
    const midTurnFactor = Math.abs(Math.sin(this.yaw)); // 0 profile, 1 head-on
    const turnSlowdown = 1.0 - midTurnFactor * 0.28;

    const currentMax = (this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed) * pace * turnSlowdown;
    this.vel.limit(currentMax);
    this.vel.mult(0.985);

    const minSpeed = this.species.swimSpeed.min * (this.isKicking ? 0.92 : 0.56) * pace * (0.78 + 0.22 * (1 - midTurnFactor));
    if (this.vel.magSq() < minSpeed * minSpeed) {
      this.vel.setMag(minSpeed);
    }

    // Subtle smooth vertical arc during U-turns (makes turning feel 3D & effortless!)
    if (midTurnFactor > 0.2) {
      this.vel.y += this.turnVerticalBias * midTurnFactor * 0.015 * dt * 60;
    }

    // Frame-rate independent advance
    const step = dt * 56;
    this.pos.x += this.vel.x * step;
    this.pos.y += this.vel.y * step;
    this.acc.set(0, 0);

    // Smooth curved wall turnaround (no abrupt sign snapping!)
    if (w && h) {
      const halfLen = this.species.baseLength * this.scale * 0.5;
      const minX = Math.max(36, halfLen + 14);
      const maxX = w - minX;
      const dorsalClear = this.species.id === 'reef-shark' ? 28 : 0;
      const minY = surfaceY + 30 + dorsalClear + this.species.baseLength * this.scale * this.species.aspectRatio * 0.5;
      const maxY = h - Math.max(82, h * 0.14);

      if (this.pos.x < minX) {
        this.pos.x = minX;
        this.vel.x += Math.max(0.18, Math.abs(this.vel.x) * 0.35);
        if (this.targetFacing !== 1) {
          this.targetFacing = 1;
          this.turnVerticalBias = this.pos.y < h * 0.45 ? 1 : -1;
          this.turnLockTimer = 1.05;
        }
      } else if (this.pos.x > maxX) {
        this.pos.x = maxX;
        this.vel.x -= Math.max(0.18, Math.abs(this.vel.x) * 0.35);
        if (this.targetFacing !== -1) {
          this.targetFacing = -1;
          this.turnVerticalBias = this.pos.y < h * 0.45 ? 1 : -1;
          this.turnLockTimer = 1.05;
        }
      }

      if (this.pos.y < minY) {
        this.pos.y = minY;
        if (this.vel.y < 0) this.vel.y = Math.abs(this.vel.y) * 0.35 + 0.08;
      } else if (this.pos.y > maxY) {
        this.pos.y = maxY;
        if (this.vel.y > 0) this.vel.y = -Math.abs(this.vel.y) * 0.35 - 0.08;
      }
    }

    // Decide target facing with calm hysteresis
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.22 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnVerticalBias = Math.random() < 0.5 ? 1 : -1;
        this.turnLockTimer = 0.85;
      } else if (this.vel.x < -0.22 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnVerticalBias = Math.random() < 0.5 ? 1 : -1;
        this.turnLockTimer = 0.85;
      }
    }

    // Critically-damped continuous 3D Yaw Rotation (0 -> PI or PI -> 0)
    const targetYaw = this.targetFacing === 1 ? 0 : Math.PI;
    const yawDiff = targetYaw - this.yaw;
    const turnStiffness = this.species.bodyShape === 'shark' ? 10.0 : this.species.bodyShape === 'disc' ? 14.0 : 18.0;
    const turnDamping = this.species.bodyShape === 'shark' ? 5.6 : this.species.bodyShape === 'disc' ? 6.4 : 7.0;
    this.yawVel += (yawDiff * turnStiffness - this.yawVel * turnDamping) * dt;
    this.yaw += this.yawVel * dt;

    // Derive horizontal scale & organic spine C-bend directly from yaw rotation!
    this.turnScaleX = Math.cos(this.yaw);
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // Smoothly couple C-curve bend to yaw angular velocity + subtle mid-turn curl
    const rawTurnBend = Math.max(-1.0, Math.min(1.0, this.yawVel * 0.26 + Math.sin(this.yaw) * 0.42 * (yawDiff >= 0 ? 1 : -1)));
    this.turnBend += (rawTurnBend - this.turnBend) * Math.min(1, dt * 6.5);

    // Smooth natural banking pitch
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.16);
    const targetPitch = Math.max(-0.3, Math.min(0.3, rawPitch * 0.58));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 3.6);
    this.verticalArc += ((targetPitch - this.pitch) * 1.4 - this.verticalArc) * Math.min(1, dt * 5.0);

    // Undulation clocks accelerate slightly when actively kicking or finishing a turn
    this.speed = this.vel.mag();
    const speedRatio = Math.min(2.0, this.speed / Math.max(0.2, this.species.swimSpeed.min));
    const kickMultiplier = this.isKicking ? 1.42 : 0.68;
    const turnBeat = 1.0 + Math.abs(this.yawVel) * 0.16;

    this.swimPhase += dt * (3.1 + speedRatio * 2.2) * kickMultiplier * turnBeat;
    this.finPhase += dt * (3.5 + speedRatio * 2.0 + midTurnFactor * 2.4);
    this.gillPhase += dt * (2.6 + speedRatio * 0.7);

    const waveAmp = this.startleTimer > 0 ? 1.3 : this.isKicking ? 0.96 : 0.5;
    this.spine.update(
      new Vector2D(0, 0),
      0,
      this.swimPhase,
      waveAmp,
      this.species.aspectRatio,
      this.turnBend,
      this.verticalArc
    );
  }

  public startle(): void {
    if (this.startleTimer <= 0) {
      this.startleTimer = 1.35;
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
    const baseW = this.species.baseLength * this.scale * globalScale * (0.42 + Math.abs(this.turnScaleX) * 0.18);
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

    const midTurn = Math.abs(Math.sin(this.yaw)); // 0 = full side, 1 = turning head-on toward viewer
    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1) * (1 - midTurn * 0.45);
    ctx.rotate(effectivePitch);

    // Smooth perspective foreshortening: body softly compresses horizontally AND widens subtly during 3/4 turn!
    const rawTurn = this.turnScaleX;
    const turnSign = rawTurn >= 0 ? 1 : -1;
    const absTurn = Math.abs(rawTurn);
    const easedTurn = 0.28 + 0.72 * Math.pow(absTurn, 0.78);
    const verticalPersp = 1.0 + midTurn * 0.08;
    ctx.scale(turnSign * easedTurn * visualScale, visualScale * verticalPersp);

    if (this.depthLayer === 0) {
      ctx.globalAlpha = isBioluminescent ? 0.56 : 0.62;
    } else if (this.depthLayer === 2) {
      ctx.globalAlpha = 0.98;
    } else {
      ctx.globalAlpha = 0.91;
    }

    const { left, right } = this.spine.getContourPoints();
    const joints = this.spine.joints;
    const head = joints[0];
    const tailJoint = joints[joints.length - 1];

    // 1. Back Pectoral & Pelvic Fins (flare out subtly when turning to pivot!)
    this.drawPectoralFin(ctx, joints, -1, midTurn);
    this.drawPelvicFin(ctx, joints, -1);

    // 2. Caudal Tail Fin (follows real trailing spine tangent angle!)
    this.drawTailFin(ctx, tailJoint, isBioluminescent);

    // 3. Dorsal & Anal Fins
    this.drawDorsalAndAnalFins(ctx, joints, isBioluminescent);

    // 4. Sculpted Body + Clipped Pattern + Top-Lit Counter-shading + Atmospheric Tint
    this.drawBodyWithPattern(ctx, left, right, joints, isBioluminescent, hazeColor);

    // 5. Front Pelvic & Pectoral Fins
    this.drawPelvicFin(ctx, joints, 1);
    this.drawPectoralFin(ctx, joints, 1, midTurn);

    // 6. Subtle Realistic Eye, Operculum, Mouth & Species Barbels
    this.drawHeadFeatures(ctx, head, midTurn);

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
    const snoutExtend =
      this.species.id === 'copperband-butterfly' ? 11 * this.scale :
        this.species.id === 'moorish-idol' ? 6 * this.scale :
          this.species.id === 'reef-shark' ? 7 * this.scale : 4;
    ctx.moveTo(snoutExtend + mouthExt, 0);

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

    if (this.species.pattern === 'gramma-split') {
      const hGrad = ctx.createLinearGradient(4, 0, -this.species.baseLength * this.scale, 0);
      hGrad.addColorStop(0, this.species.primaryColor);
      hGrad.addColorStop(0.52, '#b0564a');
      hGrad.addColorStop(1, this.species.secondaryColor);
      ctx.fillStyle = hGrad;
      ctx.fill();
      this.clipPatternsAndLighting(ctx, left, right, joints, isBioluminescent, bodyHeight, hazeColor);
      ctx.restore();
      return;
    }

    if (this.species.pattern === 'anthias-fade' || this.species.pattern === 'firefish-fade') {
      const hGrad = ctx.createLinearGradient(4, 0, -this.species.baseLength * this.scale, 0);
      hGrad.addColorStop(0, this.species.primaryColor);
      hGrad.addColorStop(0.55, this.species.secondaryColor);
      hGrad.addColorStop(1, this.species.accentColor);
      ctx.fillStyle = hGrad;
      ctx.fill();
      this.clipPatternsAndLighting(ctx, left, right, joints, isBioluminescent, bodyHeight, hazeColor);
      ctx.restore();
      return;
    }

    const bodyGrad = ctx.createLinearGradient(0, -bodyHeight * 0.65, 0, bodyHeight * 0.65);
    if (isBioluminescent && this.species.glowColor) {
      bodyGrad.addColorStop(0, this.species.glowColor);
      bodyGrad.addColorStop(0.5, this.species.primaryColor);
      bodyGrad.addColorStop(1, '#0c1824');
    } else {
      bodyGrad.addColorStop(0, this.species.primaryColor);
      bodyGrad.addColorStop(0.62, this.species.primaryColor);
      bodyGrad.addColorStop(
        1,
        this.species.id === 'reef-shark' || this.species.id === 'neon-tetra' || this.species.id === 'cardinal-tetra'
          ? this.species.secondaryColor
          : this.species.accentColor === '#1b1d21'
            ? '#e8ceb3'
            : this.species.secondaryColor
      );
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
    ctx.save();
    this.buildBodyPath(ctx, left, right);
    ctx.clip();

    this.drawPattern(ctx, joints, isBioluminescent);

    // Subtle sunlit dorsal rim + deep belly counter-shading
    const sheenGrad = ctx.createLinearGradient(0, -bodyHeight * 0.62, 0, bodyHeight * 0.6);
    sheenGrad.addColorStop(0, 'rgba(242, 255, 252, 0.30)');
    sheenGrad.addColorStop(0.3, 'rgba(242, 255, 252, 0.04)');
    sheenGrad.addColorStop(0.72, 'rgba(8, 22, 30, 0.0)');
    sheenGrad.addColorStop(1, 'rgba(4, 14, 22, 0.36)');
    ctx.fillStyle = sheenGrad;
    const len = this.species.baseLength * this.scale;
    ctx.fillRect(-len - 22, -bodyHeight, len + 48, bodyHeight * 2);

    // Subtle lateral scale crosshatch shimmer for larger fish (adds tactile realism!)
    if (len >= 52 && this.species.id !== 'reef-shark') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.lineWidth = 0.7;
      for (let i = 2; i < joints.length - 2; i += 1) {
        const j = joints[i];
        ctx.beginPath();
        ctx.arc(j.pos.x, -j.width * 0.1, j.width * 0.24, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
    }

    // Subtle iridescent flank highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.beginPath();
    ctx.ellipse(-len * 0.28, -bodyHeight * 0.12, len * 0.26, bodyHeight * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Background-layer atmospheric water color haze
    if (this.depthLayer === 0 && !isBioluminescent) {
      ctx.fillStyle = `rgba(${hazeColor[0]}, ${hazeColor[1]}, ${hazeColor[2]}, 0.32)`;
      ctx.fillRect(-len - 22, -bodyHeight, len + 48, bodyHeight * 2);
    }

    ctx.restore();

    ctx.strokeStyle = isBioluminescent && this.species.glowColor
      ? this.species.glowColor
      : 'rgba(10, 22, 30, 0.2)';
    ctx.lineWidth = 0.8;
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

    // Follow real trailing spine angle plus delicate flick
    const tailWiggle = tailJoint.angle * 0.9 + Math.sin(this.swimPhase - 2.6) * (this.isKicking ? 0.26 : 0.1);
    ctx.rotate(tailWiggle);

    const isFlow = this.species.finType === 'flowing';
    const isLyre = this.species.id === 'lyretail-anthias' || this.species.id === 'queen-angelfish' || this.species.id === 'banggai-cardinal';
    const finLen = this.species.baseLength * this.scale * (isFlow ? 0.72 : isLyre ? 0.56 : 0.42);
    const finHeight = this.species.baseLength * this.scale * (isFlow ? 0.52 : isLyre ? 0.48 : 0.38);

    ctx.beginPath();
    ctx.moveTo(0, 0);

    if (this.species.finType === 'forked' || isLyre) {
      ctx.quadraticCurveTo(-finLen * 0.45, -finHeight * 0.78, -finLen * (isLyre ? 1.15 : 1), -finHeight * (isLyre ? 0.85 : 0.72));
      ctx.quadraticCurveTo(-finLen * 0.52, 0, -finLen * (isLyre ? 1.15 : 1), finHeight * (isLyre ? 0.85 : 0.72));
      ctx.quadraticCurveTo(-finLen * 0.45, finHeight * 0.78, 0, 0);
    } else if (this.species.finType === 'heterocercal') {
      ctx.quadraticCurveTo(-finLen * 0.35, -finHeight * 0.95, -finLen * 1.18, -finHeight * 1.2);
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
      finGrad.addColorStop(1, 'rgba(223, 192, 68, 0.5)');
    } else if (this.species.id === 'rummy-nose-tetra') {
      finGrad.addColorStop(0, 'rgba(235, 240, 242, 0.5)');
      finGrad.addColorStop(1, 'rgba(235, 240, 242, 0.25)');
    } else if (isBioluminescent && this.species.glowColor) {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(1, 'rgba(120, 235, 240, 0.35)');
    } else {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(0.68, this.species.secondaryColor);
      finGrad.addColorStop(1, 'rgba(225, 238, 242, 0.24)');
    }

    ctx.fillStyle = finGrad;
    ctx.globalAlpha *= isFlow ? 0.68 : 0.8;
    ctx.fill();

    // Checkered black-and-white stripes on Rummy-Nose Tetra tail!
    if (this.species.id === 'rummy-nose-tetra') {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(22, 26, 30, 0.85)';
      ctx.lineWidth = 2.0 * this.scale;
      for (const yMul of [-0.62, 0, 0.62]) {
        ctx.beginPath();
        ctx.moveTo(-finLen * 0.15, finHeight * yMul * 0.4);
        ctx.lineTo(-finLen * 0.95, finHeight * yMul);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.species.id === 'reef-shark') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(20, 24, 28, 0.85)';
      ctx.beginPath();
      ctx.arc(-finLen * 1.15, -finHeight * 1.18, finLen * 0.24, 0, Math.PI * 2);
      ctx.arc(-finLen * 0.68, finHeight * 0.62, finLen * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Delicate translucent fin rays
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.22)';
    ctx.lineWidth = 0.7;
    const rays = isFlow ? 9 : 5;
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
    if (joints.length < 10) return;

    if (this.species.id === 'reef-shark') {
      ctx.save();
      const dStart = joints[3];
      const dApex = joints[4];
      const dTrail = joints[5];
      const dEnd = joints[6];
      const dorsalH = this.species.baseLength * this.scale * 0.28;

      const apexX = dApex.pos.x - 4;
      const apexY = dApex.pos.y - dApex.width * 0.48 - dorsalH;

      const drawDorsal = () => {
        ctx.beginPath();
        ctx.moveTo(dStart.pos.x, dStart.pos.y - dStart.width * 0.42);
        ctx.quadraticCurveTo(apexX + 9, apexY + dorsalH * 0.32, apexX, apexY);
        ctx.quadraticCurveTo(apexX - 8, apexY + dorsalH * 0.65, dTrail.pos.x - 2, dTrail.pos.y - dTrail.width * 0.44 - 4);
        ctx.lineTo(dEnd.pos.x, dEnd.pos.y - dEnd.width * 0.38);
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

      ctx.beginPath();
      ctx.moveTo(joints[8].pos.x + 4, joints[8].pos.y - joints[8].width * 0.42);
      ctx.lineTo(joints[8].pos.x - 4, joints[8].pos.y - joints[8].width * 0.42 - dorsalH * 0.3);
      ctx.lineTo(joints[9].pos.x, joints[9].pos.y - joints[9].width * 0.38);
      ctx.closePath();
      ctx.fillStyle = '#252c33';
      ctx.fill();

      ctx.restore();
      return;
    }

    ctx.save();
    const dStart = joints[2];
    const dMid = joints[5];
    const dEnd = joints[8];
    const isFlow = this.species.finType === 'flowing';
    const isDisc = this.species.bodyShape === 'disc';
    const dorsalH = this.species.baseLength * this.scale * (isDisc ? 0.34 : isFlow ? 0.34 : 0.22);

    ctx.beginPath();
    ctx.moveTo(dStart.pos.x, dStart.pos.y - dStart.width * 0.4);
    ctx.quadraticCurveTo(
      dMid.pos.x - 4,
      dMid.pos.y - dMid.width * 0.48 - dorsalH,
      dEnd.pos.x,
      dEnd.pos.y - dEnd.width * 0.36
    );
    ctx.closePath();

    ctx.fillStyle = isBioluminescent && this.species.glowColor
      ? this.species.glowColor
      : this.species.id === 'powder-blue-tang'
        ? '#e3c74d'
        : this.species.secondaryColor;
    ctx.globalAlpha *= 0.72;
    ctx.fill();

    // Long pennant streamer for Moorish Idol, Schooling Bannerfish & Firefish Goby!
    if (this.species.id === 'moorish-idol' || this.species.id === 'bannerfish' || this.species.id === 'firefish-goby') {
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.moveTo(dStart.pos.x + 1, dStart.pos.y - dStart.width * 0.42);
      const wave = Math.sin(this.swimPhase * 1.1) * 7;
      ctx.quadraticCurveTo(
        dStart.pos.x - 20,
        dStart.pos.y - dStart.width * 0.46 - dorsalH * 1.5 + wave,
        dStart.pos.x - (this.species.id === 'firefish-goby' ? 32 : 52),
        dStart.pos.y - dStart.width * 0.42 - dorsalH * 2.1 + wave * 0.6
      );
      ctx.strokeStyle = this.species.id === 'firefish-goby' ? '#d9534f' : '#ebe6d8';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Lush zebra-banded fan dorsal spines for Lionfish
    if (this.species.id === 'lionfish') {
      ctx.globalAlpha = 0.82;
      for (let s = 1; s <= 8; s++) {
        const j = joints[s];
        const len = (19 + (s % 2 === 0 ? 7 : 0)) * this.scale;
        const tipX = j.pos.x - s * 2.4;
        const tipY = j.pos.y - j.width * 0.44 - len - Math.sin(this.swimPhase * 0.8 + s) * 2.4;
        ctx.strokeStyle = this.species.primaryColor;
        ctx.lineWidth = 2.0 * this.scale;
        ctx.beginPath();
        ctx.moveTo(j.pos.x, j.pos.y - j.width * 0.42);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.strokeStyle = this.species.secondaryColor;
        ctx.lineWidth = 1.0 * this.scale;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Anal fin
    ctx.globalAlpha = 0.68;
    ctx.beginPath();
    const aStart = joints[5];
    const aMid = joints[7];
    const aEnd = joints[9];
    const analH = dorsalH * (this.species.id === 'banggai-cardinal' ? 1.15 : 0.72);
    ctx.moveTo(aStart.pos.x, aStart.pos.y + aStart.width * 0.4);
    ctx.quadraticCurveTo(aMid.pos.x - 2, aMid.pos.y + aMid.width * 0.48 + analH, aEnd.pos.x, aEnd.pos.y + aEnd.width * 0.36);
    ctx.closePath();
    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.secondaryColor;
    ctx.fill();

    ctx.restore();
  }

  private drawPelvicFin(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    side: number
  ): void {
    const j = joints[3];
    if (!j) return;
    ctx.save();
    ctx.translate(j.pos.x, j.pos.y + j.width * 0.38);

    // Long graceful thread feelers for Pearl Gourami
    if (this.species.id === 'pearl-gourami' && side === 1) {
      const wave = Math.sin(this.finPhase * 0.9) * 5;
      ctx.strokeStyle = 'rgba(224, 184, 130, 0.75)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-14, 10 + wave, -28, 16 + wave * 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const finW = this.species.baseLength * this.scale * 0.14;
    const finH = finW * 0.72;
    ctx.rotate(0.32 + Math.sin(this.finPhase + side * 0.4) * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-finW * 0.6, finH, -finW, finH * 0.6);
    ctx.quadraticCurveTo(-finW * 0.35, 0, 0, 0);
    ctx.fillStyle = side === 1 ? 'rgba(235, 245, 250, 0.34)' : 'rgba(180, 205, 220, 0.2)';
    ctx.fill();
    ctx.restore();
  }

  private drawPectoralFin(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    side: number,
    midTurn: number
  ): void {
    if (joints.length < 4) return;

    if (this.species.id === 'reef-shark') {
      const pJoint = joints[2];
      ctx.save();
      ctx.translate(pJoint.pos.x, pJoint.pos.y + side * (pJoint.width * 0.3));
      const len = this.species.baseLength * this.scale * 0.32;
      const wid = len * 0.34;
      ctx.rotate((0.18 + midTurn * 0.22) * side);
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

    const joint = joints[2];
    ctx.save();
    ctx.translate(joint.pos.x, joint.pos.y + side * (joint.width * 0.22));
    // Flare pectoral fins outward naturally during mid-turn braking!
    const flapAngle = Math.sin(this.finPhase + (side === 1 ? 0 : 0.45)) * (0.28 + midTurn * 0.25) + midTurn * 0.35 * side;
    ctx.rotate(flapAngle);

    const isLion = this.species.id === 'lionfish';
    const finW = this.species.baseLength * this.scale * (isLion ? 0.56 : 0.24);
    const finH = finW * (isLion ? 0.96 : 0.58);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-finW * 0.45, finH * 0.85 * side, -finW, finH * 0.38 * side);
    ctx.quadraticCurveTo(-finW * 0.55, 0, 0, 0);
    ctx.closePath();

    ctx.fillStyle = isLion
      ? 'rgba(218, 198, 180, 0.48)'
      : side === 1
        ? 'rgba(235, 245, 250, 0.36)'
        : 'rgba(190, 215, 230, 0.24)';
    ctx.fill();
    ctx.strokeStyle = isLion ? 'rgba(140, 59, 50, 0.68)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = isLion ? 1.2 : 0.7;
    ctx.stroke();

    // Lush feathered fan rays on Lionfish pectorals
    if (isLion) {
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-finW * 0.9, finH * (0.18 + r * 0.16) * side);
        ctx.strokeStyle = r % 2 === 0 ? 'rgba(140, 59, 50, 0.65)' : 'rgba(235, 224, 210, 0.65)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawPattern(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    const s = this.scale;
    const drawBars = (indices: number[], color: string, borderColor: string | null, barW: number) => {
      for (const idx of indices) {
        if (idx >= joints.length) continue;
        const j = joints[idx];
        const bw = barW * s;
        const h = j.width * 0.78;
        ctx.beginPath();
        ctx.moveTo(j.pos.x - bw, j.pos.y - h);
        ctx.quadraticCurveTo(j.pos.x - bw * 0.35, j.pos.y, j.pos.x - bw, j.pos.y + h);
        ctx.lineTo(j.pos.x + bw, j.pos.y + h);
        ctx.quadraticCurveTo(j.pos.x + bw * 1.35, j.pos.y, j.pos.x + bw, j.pos.y - h);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        if (borderColor) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1.3 * s;
          ctx.stroke();
        }
      }
    };

    switch (this.species.pattern) {
      case 'clown-stripes':
        drawBars([2, 5, 8], '#f2ece1', '#1b1d21', 4.6);
        break;
      case 'moorish-bands':
      case 'bannerfish-bands':
        drawBars([2, 6], '#1f2326', null, 6.2);
        if (this.species.pattern === 'moorish-bands') {
          ctx.fillStyle = '#d4822f';
          ctx.beginPath();
          ctx.arc(3, -1, 2.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'copperband-stripes':
        drawBars([1, 3, 6, 8], '#c48341', 'rgba(62, 38, 18, 0.5)', 2.8);
        // Classic decoy eyespot near tail!
        if (joints[8]) {
          ctx.fillStyle = '#181a1c';
          ctx.beginPath();
          ctx.arc(joints[8].pos.x, joints[8].pos.y - joints[8].width * 0.25, 3.2 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#efe9de';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        break;
      case 'banggai-bars':
        drawBars([2, 5, 8], '#171b20', null, 3.4);
        break;
      case 'emperor-mask': {
        // Dark sapphire eye mask + golden horizontal pinstripes
        drawBars([1], '#14233b', '#6dc2db', 4.8);
        ctx.strokeStyle = 'rgba(224, 198, 86, 0.72)';
        ctx.lineWidth = 1.6 * s;
        for (let row = -3; row <= 3; row++) {
          ctx.beginPath();
          for (let i = 3; i < joints.length - 1; i++) {
            const j = joints[i];
            const py = j.pos.y + row * (j.width * 0.13);
            if (i === 3) ctx.moveTo(j.pos.x, py);
            else ctx.lineTo(j.pos.x, py);
          }
          ctx.stroke();
        }
        break;
      }
      case 'foxface-mask':
        drawBars([1, 3], '#1b1d20', null, 4.6);
        break;
      case 'powder-tang':
        drawBars([1], '#1c2228', null, 4.0);
        break;
      case 'tuskfish-bars':
        drawBars([2, 4, 6, 8], '#3b5978', '#c46c3b', 3.4);
        break;
      case 'koi-patches': {
        ctx.fillStyle = '#c94f30';
        for (const idx of [2, 6, 8]) {
          const j = joints[idx];
          if (!j) continue;
          ctx.beginPath();
          ctx.ellipse(j.pos.x, j.pos.y - j.width * 0.14, 7.5 * s, j.width * 0.36, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'pearl-spots': {
        ctx.fillStyle = 'rgba(235, 244, 246, 0.65)';
        for (let i = 2; i < joints.length - 2; i++) {
          const j = joints[i];
          for (let r = -1; r <= 1; r++) {
            ctx.beginPath();
            ctx.arc(j.pos.x + (r % 2) * 2, j.pos.y + r * j.width * 0.22, 1.4 * s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case 'rasbora-wedge': {
        if (joints[5] && joints[9]) {
          ctx.fillStyle = '#18222e';
          ctx.beginPath();
          ctx.moveTo(joints[5].pos.x, joints[5].pos.y - joints[5].width * 0.28);
          ctx.lineTo(joints[9].pos.x, joints[9].pos.y);
          ctx.lineTo(joints[5].pos.x, joints[5].pos.y + joints[5].width * 0.26);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'rummy-nose': {
        // Signature crimson glowing snout!
        ctx.fillStyle = '#cf3f3a';
        ctx.beginPath();
        ctx.ellipse(joints[0].pos.x + 1, joints[0].pos.y, 7.5 * s, 6.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'boxfish-dots': {
        ctx.fillStyle = '#1f2326';
        for (let i = 1; i < joints.length - 1; i++) {
          const j = joints[i];
          for (let r = -1; r <= 1; r++) {
            ctx.beginPath();
            ctx.arc(j.pos.x, j.pos.y + r * j.width * 0.24, 1.7 * s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case 'lionfish-stripes': {
        for (let i = 1; i < joints.length - 1; i++) {
          const j = joints[i];
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(223, 214, 197, 0.78)' : 'rgba(74, 43, 38, 0.78)';
          ctx.lineWidth = 2.6 * s;
          ctx.beginPath();
          ctx.moveTo(j.pos.x, j.pos.y - j.width * 0.65);
          ctx.quadraticCurveTo(j.pos.x + 2, j.pos.y, j.pos.x - 2, j.pos.y + j.width * 0.65);
          ctx.stroke();
        }
        break;
      }
      case 'tang-palette': {
        if (joints.length >= 8) {
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.moveTo(joints[1].pos.x + 2, joints[1].pos.y - 2);
          ctx.quadraticCurveTo(joints[4].pos.x, joints[4].pos.y - joints[4].width * 0.44, joints[7].pos.x, joints[7].pos.y - 2);
          ctx.quadraticCurveTo(joints[6].pos.x, joints[6].pos.y + joints[6].width * 0.14, joints[2].pos.x, joints[2].pos.y + 3);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#255da8';
          ctx.beginPath();
          ctx.ellipse(joints[5].pos.x + 2, joints[5].pos.y - 1, 6.5 * s, 3.8 * s, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'tetra-glow':
      case 'cardinal-glow': {
        const isCard = this.species.pattern === 'cardinal-glow';
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < joints.length - (isCard ? 2 : 3); i++) {
          const j = joints[i];
          if (i === 0) ctx.moveTo(j.pos.x, j.pos.y - 1.2 * s);
          else ctx.lineTo(j.pos.x, j.pos.y - 1.2 * s);
        }
        ctx.strokeStyle = isBioluminescent ? '#7df9ff' : '#58d9e0';
        ctx.lineWidth = 2.4 * s;
        ctx.stroke();

        ctx.beginPath();
        for (let i = isCard ? 1 : 4; i < joints.length - 1; i++) {
          const j = joints[i];
          if (i === (isCard ? 1 : 4)) ctx.moveTo(j.pos.x, j.pos.y + j.width * 0.25);
          else ctx.lineTo(j.pos.x, j.pos.y + j.width * 0.25);
        }
        ctx.strokeStyle = '#c44545';
        ctx.lineWidth = 2.6 * s;
        ctx.stroke();
        break;
      }
      case 'discus-bands': {
        ctx.strokeStyle = 'rgba(79, 168, 181, 0.54)';
        ctx.lineWidth = 2.0;
        for (let i = 1; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, j.pos.y - j.width * 0.6);
          ctx.quadraticCurveTo(j.pos.x + 3, j.pos.y, j.pos.x - 1, j.pos.y + j.width * 0.6);
          ctx.stroke();
        }
        break;
      }
      case 'angel-stripes': {
        ctx.strokeStyle = 'rgba(212, 180, 87, 0.48)';
        ctx.lineWidth = 2.1;
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, j.pos.y - j.width * 0.6);
          ctx.lineTo(j.pos.x - 2, j.pos.y + j.width * 0.6);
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
          ctx.arc(j.pos.x, j.pos.y, j.width * 0.34, 0, Math.PI * 1.25);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(73, 158, 138, 0.7)';
        ctx.lineWidth = 1.4;
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.arc(j.pos.x, j.pos.y - 2, j.width * 0.24, Math.PI * 0.5, Math.PI * 1.9);
          ctx.stroke();
        }
        break;
      }
      case 'shark-blacktip': {
        ctx.fillStyle = 'rgba(225, 232, 235, 0.74)';
        ctx.beginPath();
        ctx.moveTo(joints[0].pos.x + 2, joints[0].pos.y + 2);
        for (let i = 1; i < joints.length; i++) {
          ctx.lineTo(joints[i].pos.x, joints[i].pos.y + joints[i].width * 0.14);
        }
        ctx.lineTo(joints[joints.length - 1].pos.x, joints[joints.length - 1].pos.y + joints[joints.length - 1].width * 0.6);
        for (let i = joints.length - 1; i >= 0; i--) {
          ctx.lineTo(joints[i].pos.x, joints[i].pos.y + joints[i].width * 0.6);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(24, 34, 42, 0.48)';
        ctx.lineWidth = 1.0;
        for (let g = 0; g < 5; g++) {
          const gx = joints[2].pos.x - g * 3.8 * s;
          ctx.beginPath();
          ctx.moveTo(gx, -3 * s);
          ctx.quadraticCurveTo(gx - 1.2, 1 * s, gx, 5 * s);
          ctx.stroke();
        }
        break;
      }
    }
  }

  private drawHeadFeatures(
    ctx: CanvasRenderingContext2D,
    head: { pos: Vector2D; angle: number; width: number },
    midTurn: number
  ): void {
    const eyeX = head.pos.x - 1.4 * this.scale + midTurn * 1.8 * this.scale;
    const eyeY = head.pos.y - head.width * 0.14;
    const eyeR = Math.max(1.4, Math.min(3.4, 2.45 * this.scale * (this.species.baseLength / 58)));

    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR * 1.12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 22, 28, 0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fillStyle =
      this.species.id === 'discus' || this.species.id === 'banggai-cardinal'
        ? '#a64d3f'
        : this.species.id === 'clownfish'
          ? '#c98838'
          : '#7a8a92';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + eyeR * 0.1, eyeY, eyeR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1014';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX - eyeR * 0.25, eyeY - eyeR * 0.28, eyeR * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    // Subtle breathing gill operculum curve
    if (this.species.id !== 'reef-shark') {
      const gillFlex = Math.sin(this.gillPhase) * 0.7;
      ctx.beginPath();
      ctx.arc(head.pos.x - (7 + gillFlex) * this.scale, head.pos.y, head.width * 0.35, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.strokeStyle = 'rgba(10, 18, 24, 0.22)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    // Subtle Koi barbels (whiskers)
    if (this.species.id === 'kohaku-koi') {
      ctx.strokeStyle = 'rgba(235, 222, 200, 0.72)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(head.pos.x + 3 * this.scale, head.pos.y + 2 * this.scale);
      ctx.quadraticCurveTo(head.pos.x + 6 * this.scale, head.pos.y + 6 * this.scale, head.pos.x + 2 * this.scale, head.pos.y + 9 * this.scale);
      ctx.stroke();
    }
  }
}
