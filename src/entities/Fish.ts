import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpine } from '../physics/SpineIK.ts';
import { FishSpeciesDefinition, FishMood, FishPersonality } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class Fish {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;
  public acc: Vector2D;

  public facing: number = 1; // 1 = right, -1 = left
  public targetFacing: number = 1;
  public turnScaleX: number = 1; // Smooth 3D turning transition (-1 to 1)
  public pitch: number = 0; // Clamped vertical banking angle (-0.4 to 0.4 rad)

  public speed: number = 0;
  public maxSpeed: number;
  public maxForce: number = 0.22;

  public spine: FishSpine;
  public scale: number = 1.0;
  public depthLayer: number = 1; // 0: back, 1: mid, 2: front
  public turnLockTimer: number = 0; // Commits to active 3D turns (eliminates direction flipping)

  // Biological & personality states
  public hunger: number = 85;
  public mood: FishMood = 'happy';
  public personality: FishPersonality;
  public wanderAngle: number = Math.random() * Math.PI * 2;

  // Burst-and-Coast (Kick-and-Glide) swimming state
  public isKicking: boolean = false;
  public kickCycleTimer: number = Math.random() * 2;
  public kickDuration: number = 0.8;
  public glideDuration: number = 1.6;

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
    this.scale = options?.scale || 0.9 + Math.random() * 0.25;
    this.depthLayer = options?.depthLayer !== undefined ? options.depthLayer : 1;

    this.pos = new Vector2D(x, y);
    const initialDir = Math.random() > 0.5 ? 1 : -1;
    this.facing = initialDir;
    this.targetFacing = initialDir;
    this.turnScaleX = initialDir;

    this.maxSpeed = species.swimSpeed.max * (0.9 + Math.random() * 0.2);
    this.speed = species.swimSpeed.min + Math.random() * 0.4;
    this.vel = new Vector2D(this.facing * this.speed, (Math.random() - 0.5) * 0.3);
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
    const cuteNames = [
      'Bubbles', 'Finley', 'Coral', 'Nemo', 'Sunny', 'Splash', 'Ziggy', 'Marlin',
      'Pebble', 'Gill', 'Sparky', 'Echo', 'Tango', 'Marina', 'Rio', 'Pip', 'Velvet',
      'Zephyr', 'Bluey', 'Amber', 'Pearl', 'Onyx', 'Cosmo', 'Cleo', 'Sprite', 'Gill'
    ];
    const pick = cuteNames[Math.floor(Math.random() * cuteNames.length)];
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
          w = Math.sin(p * Math.PI) * (maxHalfHeight * 2.1);
          break;
        case 'slender':
          w = Math.sin(p * Math.PI * 0.88 + 0.12) * (maxHalfHeight * 1.8);
          break;
        case 'flowing':
          w = Math.pow(1 - p, 0.65) * (maxHalfHeight * 2.0);
          break;
        case 'shark':
          if (p < 0.3) w = Math.sin((p / 0.3) * (Math.PI / 2)) * maxHalfHeight * 1.8;
          else w = Math.cos(((p - 0.3) / 0.7) * (Math.PI / 2)) * maxHalfHeight * 1.8;
          break;
        case 'spiny':
          w = Math.sin(p * Math.PI * 0.9 + 0.1) * (maxHalfHeight * 1.9);
          break;
        case 'oval':
        default:
          if (p < 0.28) {
            w = (p / 0.28) * maxHalfHeight * 1.85;
          } else {
            w = Math.sin((0.28 + (p - 0.28) * 0.72 / 0.72) * Math.PI) * maxHalfHeight * 2.0;
          }
          break;
      }
      widths.push(Math.max(2.5, w));
    }
    return widths;
  }

  public applyForce(force: Vector2D): void {
    this.acc.add(force);
  }

  public update(delta: number, w?: number, h?: number): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.28);

    if (this.startleTimer > 0) {
      this.startleTimer -= delta;
      if (this.startleTimer <= 0) {
        this.mood = this.hunger < 30 ? 'hungry' : 'happy';
      }
    }
    if (this.heartTimer > 0) {
      this.heartTimer -= delta;
    }
    if (this.mouthOpen > 0) {
      this.mouthOpen = Math.max(0, this.mouthOpen - delta * 4);
    }
    if (this.turnLockTimer > 0) {
      this.turnLockTimer -= delta;
    }

    // Burst-and-Coast (Kick-and-Glide) cycle
    this.kickCycleTimer += delta;
    const totalCycle = this.kickDuration + this.glideDuration;
    if (this.kickCycleTimer >= totalCycle) {
      this.kickCycleTimer = 0;
      this.isKicking = true;
      this.kickDuration = 0.6 + Math.random() * 0.5;
      this.glideDuration = 1.4 + Math.random() * 1.4;
    } else {
      this.isKicking = this.kickCycleTimer < this.kickDuration;
    }

    // Physics integration with fluid damping (prevents erratic twitching)
    this.vel.add(this.acc);

    const currentMax = this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed;
    this.vel.limit(currentMax);
    this.vel.mult(0.985); // Gentle water drag

    const minSpeed = this.species.swimSpeed.min * (this.isKicking ? 1.0 : 0.6);
    if (this.vel.magSq() < minSpeed * minSpeed) {
      this.vel.setMag(minSpeed);
    }

    this.pos.add(this.vel);
    this.acc.set(0, 0);

    // Hard boundary clamping & smooth wall deflection (prevents shaking or poking outside viewport)
    if (w && h) {
      const halfLen = (this.species.baseLength * this.scale) * 0.42;
      const minX = Math.max(35, halfLen + 10);
      const maxX = w - minX;
      const minY = 65;
      const maxY = h - 75;

      if (this.pos.x < minX) {
        this.pos.x = minX;
        if (this.vel.x < 0) this.vel.x = Math.max(0.45, Math.abs(this.vel.x) * 0.65);
        this.targetFacing = 1;
        this.turnLockTimer = 0.75; // Lock turn away from left wall
      } else if (this.pos.x > maxX) {
        this.pos.x = maxX;
        if (this.vel.x > 0) this.vel.x = -Math.max(0.45, Math.abs(this.vel.x) * 0.65);
        this.targetFacing = -1;
        this.turnLockTimer = 0.75; // Lock turn away from right wall
      }

      if (this.pos.y < minY) {
        this.pos.y = minY;
        if (this.vel.y < 0) this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.15;
      } else if (this.pos.y > maxY) {
        this.pos.y = maxY;
        if (this.vel.y > 0) this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.15;
      }
    }

    // 1. Upright Facing Direction with Hysteresis & Turn Commitment (stops mid-turn direction flipping)
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.35 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.55;
      } else if (this.vel.x < -0.35 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.55;
      }
    }

    // Smooth 3D turning transition
    const turnSpeed = 4.5;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // 2. Realistic Clamped Pitch (Banking)
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    const targetPitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.7));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 4.5);

    // 3. Sine undulation clocks
    this.speed = this.vel.mag();
    const speedRatio = this.speed / this.species.swimSpeed.min;
    const kickMultiplier = this.isKicking ? 1.8 : 0.65;

    this.swimPhase += delta * (3.8 + speedRatio * 2.8) * kickMultiplier;
    this.finPhase += delta * (4.5 + speedRatio * 3.0);

    // 4. Update Spine in local coordinates
    const waveAmp = this.startleTimer > 0 ? 1.4 : (this.isKicking ? 1.1 : 0.4);
    this.spine.update(
      new Vector2D(0, 0),
      0,
      this.swimPhase,
      waveAmp,
      this.species.aspectRatio
    );
  }

  public startle(): void {
    if (this.startleTimer <= 0) {
      this.startleTimer = 1.4;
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

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const hitRadius = (this.species.baseLength * this.scale) * 0.6 + tolerance;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= hitRadius;
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
    const shadowAlpha = 0.4 * heightFactor;
    const shadowW = (this.species.baseLength * this.scale) * (0.45 + heightFactor * 0.45);
    const shadowH = shadowW * 0.28;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 10);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
    grad.addColorStop(0, `rgba(12, 22, 34, ${shadowAlpha})`);
    grad.addColorStop(0.5, `rgba(12, 22, 34, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, 'rgba(12, 22, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBioluminescent: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX, 1);

    if (this.depthLayer === 0) {
      ctx.globalAlpha = 0.65;
    } else if (this.depthLayer === 2) {
      ctx.globalAlpha = 1.0;
    } else {
      ctx.globalAlpha = 0.96;
    }

    const { left, right } = this.spine.getContourPoints();
    const joints = this.spine.joints;
    const head = joints[0];
    const tailJoint = joints[joints.length - 1];

    // 1. Back Pectoral Fin
    this.drawPectoralFin(ctx, joints, -1);

    // 2. Caudal Tail Fin with Striated Rays
    this.drawTailFin(ctx, tailJoint, isBioluminescent);

    // 3. Dorsal & Anal Fins
    this.drawDorsalAndAnalFins(ctx, joints, isBioluminescent);

    // 4. Main Fish Body (Counter-shading)
    this.drawSculptedBody(ctx, left, right, head, isBioluminescent);

    // 5. Species Pattern
    this.drawPattern(ctx, joints, isBioluminescent);

    // 6. Front Pectoral Fin
    this.drawPectoralFin(ctx, joints, 1);

    // 7. Anatomical Head Features
    this.drawHeadFeatures(ctx, head);

    // 8. Selection Reticle
    if (isSelected) {
      this.drawSelectionReticle(ctx);
    }

    // 9. Floating Heart
    if (this.heartTimer > 0) {
      this.drawHeart(ctx, 0, -35);
    }

    ctx.restore();

    // 10. Water Surface Reflection Shimmer (when swimming near surface)
    if (this.pos.y < 105) {
      this.drawSurfaceReflection(ctx, isBioluminescent);
    }
  }

  private drawSurfaceReflection(ctx: CanvasRenderingContext2D, isBioluminescent: boolean): void {
    const surfaceY = 60;
    const distToSurface = this.pos.y - surfaceY;
    if (distToSurface > 45) return;

    const refAlpha = Math.max(0, (1 - distToSurface / 45) * 0.28);
    const mirrorY = surfaceY - distToSurface * 0.6;

    ctx.save();
    ctx.translate(this.pos.x, mirrorY);
    ctx.scale(this.facing * this.scale, -this.scale * 0.65); // Inverted mirror reflection
    ctx.globalAlpha = refAlpha;

    const bodyW = (this.species.baseLength * this.scale) * 0.4;
    const bodyH = bodyW * this.species.aspectRatio;

    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.primaryColor;
    ctx.fill();

    ctx.restore();
  }

  private drawSculptedBody(
    ctx: CanvasRenderingContext2D,
    left: Vector2D[],
    right: Vector2D[],
    _head: { pos: Vector2D; angle: number; width: number },
    isBioluminescent: boolean
  ): void {
    ctx.save();
    ctx.beginPath();

    const mouthExt = this.mouthOpen * 4;
    const snoutX = 6 + mouthExt;
    const snoutY = 0;
    ctx.moveTo(snoutX, snoutY);

    for (let i = 0; i < left.length - 1; i++) {
      const p0 = left[i];
      const p1 = left[i + 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    const lastLeft = left[left.length - 1];
    ctx.lineTo(lastLeft.x, lastLeft.y);

    const lastRight = right[right.length - 1];
    ctx.lineTo(lastRight.x, lastRight.y);

    for (let i = right.length - 1; i > 0; i--) {
      const p0 = right[i];
      const p1 = right[i - 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    ctx.closePath();

    const bodyHeight = this.species.baseLength * this.scale * this.species.aspectRatio;
    const bodyGrad = ctx.createLinearGradient(0, -bodyHeight * 0.6, 0, bodyHeight * 0.6);

    if (isBioluminescent && this.species.glowColor) {
      bodyGrad.addColorStop(0, this.species.glowColor);
      bodyGrad.addColorStop(0.45, this.species.primaryColor);
      bodyGrad.addColorStop(1, '#051020');
    } else {
      bodyGrad.addColorStop(0, this.species.primaryColor);
      bodyGrad.addColorStop(0.55, this.species.primaryColor);
      bodyGrad.addColorStop(1, this.species.secondaryColor);
    }

    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.strokeStyle = isBioluminescent ? (this.species.glowColor || '#00f5ff') : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.restore();
  }

  private drawTailFin(
    ctx: CanvasRenderingContext2D,
    tailJoint: { pos: Vector2D; angle: number; width: number },
    isBioluminescent: boolean
  ): void {
    ctx.save();
    ctx.translate(tailJoint.pos.x, tailJoint.pos.y);

    const tailWiggle = Math.sin(this.swimPhase - 2.8) * (this.isKicking ? 0.35 : 0.12);
    ctx.rotate(tailWiggle);

    const finLen = this.species.baseLength * this.scale * (this.species.finType === 'flowing' ? 1.05 : 0.48);
    const finHeight = this.species.baseLength * this.scale * (this.species.finType === 'flowing' ? 0.8 : 0.46);

    ctx.beginPath();
    ctx.moveTo(0, 0);

    if (this.species.finType === 'forked') {
      ctx.quadraticCurveTo(-finLen * 0.5, -finHeight * 0.9, -finLen, -finHeight * 0.8);
      ctx.quadraticCurveTo(-finLen * 0.65, 0, -finLen, finHeight * 0.8);
      ctx.quadraticCurveTo(-finLen * 0.5, finHeight * 0.9, 0, 0);
    } else if (this.species.finType === 'heterocercal') {
      ctx.quadraticCurveTo(-finLen * 0.4, -finHeight * 1.1, -finLen * 1.1, -finHeight * 1.2);
      ctx.quadraticCurveTo(-finLen * 0.7, -finHeight * 0.3, -finLen * 0.45, 0);
      ctx.quadraticCurveTo(-finLen * 0.6, finHeight * 0.5, -finLen * 0.75, finHeight * 0.6);
      ctx.quadraticCurveTo(-finLen * 0.35, finHeight * 0.3, 0, 0);
    } else if (this.species.finType === 'flowing') {
      const wave1 = Math.sin(this.finPhase * 1.6) * 14;
      const wave2 = Math.cos(this.finPhase * 1.2) * 10;
      ctx.bezierCurveTo(-finLen * 0.4, -finHeight * 0.8, -finLen * 0.7, -finHeight + wave1, -finLen, -finHeight * 0.4 + wave1);
      ctx.bezierCurveTo(-finLen * 1.25, wave2, -finLen * 0.85, finHeight * 0.75 + wave2, -finLen * 0.5, finHeight * 0.8);
      ctx.bezierCurveTo(-finLen * 0.2, finHeight * 0.45, 0, 0, 0, 0);
    } else if (this.species.finType === 'triangular') {
      ctx.lineTo(-finLen, -finHeight * 0.75);
      ctx.lineTo(-finLen * 0.88, 0);
      ctx.lineTo(-finLen, finHeight * 0.75);
      ctx.closePath();
    } else {
      ctx.quadraticCurveTo(-finLen * 0.6, -finHeight * 0.75, -finLen, -finHeight * 0.4);
      ctx.quadraticCurveTo(-finLen * 1.1, 0, -finLen, finHeight * 0.4);
      ctx.quadraticCurveTo(-finLen * 0.6, finHeight * 0.75, 0, 0);
    }

    const finGrad = ctx.createLinearGradient(0, 0, -finLen, 0);
    if (this.species.id === 'blue-tang') {
      finGrad.addColorStop(0, '#135beb');
      finGrad.addColorStop(0.25, '#ffea00');
      finGrad.addColorStop(1, '#ffd600');
    } else if (isBioluminescent && this.species.glowColor) {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(1, this.species.glowColor);
    } else {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(0.8, this.species.secondaryColor);
      finGrad.addColorStop(1, this.species.accentColor);
    }

    ctx.fillStyle = finGrad;
    ctx.globalAlpha = 0.88;
    ctx.fill();

    if (this.species.id === 'reef-shark') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#111111';
      // Upper lobe black tip
      ctx.beginPath();
      ctx.arc(-finLen * 1.1, -finHeight * 1.2, finLen * 0.22, 0, Math.PI * 2);
      ctx.fill();
      // Lower lobe black margin
      ctx.beginPath();
      ctx.arc(-finLen * 0.75, finHeight * 0.6, finLen * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.0;
    const rayCount = 6;
    for (let r = 1; r < rayCount; r++) {
      const rayAngle = (r / rayCount - 0.5) * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-finLen * 0.85 * Math.cos(rayAngle), finLen * 0.85 * Math.sin(rayAngle));
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawDorsalAndAnalFins(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    if (joints.length < 7) return;

    // Dedicated Anatomical Fins for Blacktip Reef Shark
    if (this.species.id === 'reef-shark') {
      ctx.save();
      const dStart = joints[2];
      const dApex = joints[3];
      const dTrailing = joints[4];
      const dEnd = joints[5];
      const dorsalHeight = this.species.baseLength * this.scale * 0.38;

      const apexX = dApex.pos.x - 4;
      const apexY = -dApex.width * 0.5 - dorsalHeight;
      const notchX = dTrailing.pos.x - 3;
      const notchY = -dTrailing.width * 0.5 - 5;

      // 1. First Falcate Dorsal Fin
      const drawFirstDorsalPath = () => {
        ctx.beginPath();
        ctx.moveTo(dStart.pos.x, -dStart.width * 0.48);
        ctx.quadraticCurveTo(apexX + 10, apexY + dorsalHeight * 0.35, apexX, apexY);
        ctx.quadraticCurveTo(apexX - 8, apexY + dorsalHeight * 0.65, notchX, notchY);
        ctx.lineTo(dEnd.pos.x, -dEnd.width * 0.45);
        ctx.closePath();
      };

      // Fill base fin body
      drawFirstDorsalPath();
      ctx.fillStyle = this.species.primaryColor;
      ctx.globalAlpha = 0.95;
      ctx.fill();

      // Black tip & white margin clipped cleanly to the fin silhouette
      const tipCutY = apexY + dorsalHeight * 0.24;
      const whiteCutY = apexY + dorsalHeight * 0.28;

      ctx.save();
      drawFirstDorsalPath();
      ctx.clip();

      // White accent boundary band
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(apexX - 35, whiteCutY);
      ctx.lineTo(apexX + 35, whiteCutY);
      ctx.lineTo(apexX + 35, tipCutY);
      ctx.lineTo(apexX - 35, tipCutY);
      ctx.closePath();
      ctx.fill();

      // Jet black tip apex
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.moveTo(apexX - 35, tipCutY);
      ctx.lineTo(apexX + 35, tipCutY);
      ctx.lineTo(apexX + 35, apexY - 12);
      ctx.lineTo(apexX - 35, apexY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Stroke fin silhouette (clean contour, no rectangle artifact!)
      drawFirstDorsalPath();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // 2. Second Dorsal Fin
      if (joints.length > 8) {
        const d2Base = joints[7];
        const d2ApexX = joints[7].pos.x - 3;
        const d2ApexY = -d2Base.width * 0.5 - dorsalHeight * 0.32;

        const drawSecondDorsalPath = () => {
          ctx.beginPath();
          ctx.moveTo(d2Base.pos.x + 4, -d2Base.width * 0.48);
          ctx.lineTo(d2ApexX, d2ApexY);
          ctx.lineTo(joints[8].pos.x, -joints[8].width * 0.45);
          ctx.closePath();
        };

        drawSecondDorsalPath();
        ctx.fillStyle = this.species.primaryColor;
        ctx.fill();

        ctx.save();
        drawSecondDorsalPath();
        ctx.clip();
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.moveTo(d2ApexX - 15, d2ApexY + dorsalHeight * 0.12);
        ctx.lineTo(d2ApexX + 15, d2ApexY + dorsalHeight * 0.12);
        ctx.lineTo(d2ApexX + 15, d2ApexY - 6);
        ctx.lineTo(d2ApexX - 15, d2ApexY - 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        drawSecondDorsalPath();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // 3. Shark Anal Fin
      if (joints.length > 8) {
        const aBase = joints[7];
        const aApexX = joints[7].pos.x - 3;
        const aApexY = aBase.width * 0.5 + dorsalHeight * 0.28;
        ctx.beginPath();
        ctx.moveTo(aBase.pos.x + 4, aBase.width * 0.45);
        ctx.lineTo(aApexX, aApexY);
        ctx.lineTo(joints[8].pos.x, joints[8].width * 0.42);
        ctx.closePath();
        ctx.fillStyle = this.species.secondaryColor;
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    ctx.save();
    ctx.beginPath();
    const dStart = joints[1];
    const dMid = joints[4];
    const dEnd = joints[7];
    const dorsalHeight = this.species.baseLength * this.scale * (this.species.bodyShape === 'disc' ? 0.65 : 0.32);

    ctx.moveTo(dStart.pos.x, -dStart.width * 0.45);
    ctx.quadraticCurveTo(
      dMid.pos.x - 4,
      -dMid.width * 0.5 - dorsalHeight,
      dEnd.pos.x,
      -dEnd.width * 0.4
    );
    ctx.closePath();

    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.secondaryColor;
    ctx.globalAlpha = 0.85;
    ctx.fill();

    // Moorish Idol long trailing dorsal streamer
    if (this.species.id === 'moorish-idol') {
      ctx.beginPath();
      ctx.moveTo(dStart.pos.x, -dStart.width * 0.45);
      const streamerWave = Math.sin(this.swimPhase * 1.5) * 10;
      ctx.quadraticCurveTo(
        dStart.pos.x - 22,
        -dStart.width * 0.5 - dorsalHeight * 1.6 + streamerWave,
        dStart.pos.x - 52,
        -dStart.width * 0.5 - dorsalHeight * 2.3
      );
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Lionfish radiating fan dorsal spines
    if (this.species.id === 'lionfish') {
      ctx.strokeStyle = '#b71c1c';
      ctx.lineWidth = 1.8;
      for (let s = 1; s <= 7; s++) {
        const j = joints[s];
        ctx.beginPath();
        ctx.moveTo(j.pos.x, -j.width * 0.5);
        ctx.lineTo(j.pos.x - s * 3, -j.width * 0.5 - 26 - Math.sin(this.swimPhase + s) * 4);
        ctx.stroke();
      }
    }

    // Queen Angelfish streamer
    if (this.species.id === 'queen-angelfish') {
      ctx.beginPath();
      ctx.moveTo(dEnd.pos.x, -dEnd.width * 0.4);
      ctx.quadraticCurveTo(dEnd.pos.x - 25, -dEnd.width * 0.4 - 15, dEnd.pos.x - 55, -dEnd.width * 0.4 - 8);
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // Anal fin
    ctx.beginPath();
    const aStart = joints[4];
    const aMid = joints[6];
    const aEnd = joints[8];
    const analHeight = dorsalHeight * 0.75;

    ctx.moveTo(aStart.pos.x, aStart.width * 0.45);
    ctx.quadraticCurveTo(
      aMid.pos.x - 2,
      aMid.width * 0.5 + analHeight,
      aEnd.pos.x,
      aEnd.width * 0.4
    );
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
      ctx.translate(pJoint.pos.x, side * (pJoint.width * 0.32));
      const pFinLen = this.species.baseLength * this.scale * 0.38;
      const pFinWidth = pFinLen * 0.38;
      ctx.rotate(0.2 * side + (side === 1 ? 0.05 : -0.05));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-pFinLen * 0.35, side * pFinWidth * 1.05, -pFinLen, side * pFinWidth * 0.65);
      ctx.quadraticCurveTo(-pFinLen * 0.6, side * pFinWidth * 0.1, 0, 0);
      ctx.closePath();
      ctx.fillStyle = side === 1 ? this.species.primaryColor : 'rgba(100, 120, 135, 0.5)';
      ctx.fill();

      // Black tip on pectoral fin
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(-pFinLen, side * pFinWidth * 0.65, pFinLen * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const joint = joints[1];

    ctx.save();
    ctx.translate(joint.pos.x + 2, side * (joint.width * 0.28));

    const flapAngle = Math.sin(this.finPhase + (side === 1 ? 0 : 0.5)) * 0.4;
    ctx.rotate(flapAngle);

    const finW = this.species.baseLength * this.scale * (this.species.id === 'lionfish' ? 0.6 : 0.32);
    const finH = finW * (this.species.id === 'lionfish' ? 1.1 : 0.65);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-finW * 0.5, finH * 0.9 * side, -finW, finH * 0.4 * side);
    ctx.quadraticCurveTo(-finW * 0.6, 0, 0, 0);
    ctx.closePath();

    ctx.fillStyle = side === 1 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(200, 220, 240, 0.35)';
    ctx.fill();
    ctx.strokeStyle = this.species.secondaryColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  private drawPattern(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    ctx.save();

    switch (this.species.pattern) {
      case 'clown-stripes': {
        const stripeIdxs = [1, 4, 7];
        for (const idx of stripeIdxs) {
          if (idx >= joints.length) continue;
          const j = joints[idx];
          const halfH = j.width * 0.52;

          ctx.save();
          ctx.translate(j.pos.x, 0);
          ctx.fillStyle = '#111111';
          ctx.beginPath();
          ctx.ellipse(0, 0, 6.5 * this.scale, halfH + 1.2, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.5 * this.scale, halfH, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }

      case 'moorish-bands': {
        if (joints.length >= 7) {
          const j1 = joints[1];
          ctx.fillStyle = '#111111';
          ctx.beginPath();
          ctx.ellipse(j1.pos.x, 0, 7 * this.scale, j1.width * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();

          const j4 = joints[4];
          ctx.beginPath();
          ctx.ellipse(j4.pos.x, 0, 9 * this.scale, j4.width * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ff6d00';
          ctx.beginPath();
          ctx.arc(6, -2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'lionfish-stripes': {
        for (let i = 1; i < joints.length - 1; i++) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, -j.width * 0.5);
          ctx.lineTo(j.pos.x, j.width * 0.5);
          ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : '#b71c1c';
          ctx.lineWidth = 2.2 * this.scale;
          ctx.stroke();
        }
        break;
      }

      case 'tang-palette': {
        if (joints.length >= 7) {
          ctx.beginPath();
          ctx.ellipse(joints[3].pos.x - 4, 0, 16 * this.scale, 9 * this.scale, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 7 * this.scale;
          ctx.stroke();
        }
        break;
      }

      case 'tetra-glow': {
        ctx.beginPath();
        for (let i = 0; i < joints.length - 2; i++) {
          const j = joints[i];
          if (i === 0) ctx.moveTo(j.pos.x, -2);
          else ctx.lineTo(j.pos.x, -2);
        }
        ctx.strokeStyle = '#00f5ff';
        ctx.lineWidth = 3.2 * this.scale;
        ctx.lineCap = 'round';
        if (isBioluminescent) {
          ctx.shadowColor = '#00f5ff';
          ctx.shadowBlur = 14;
        }
        ctx.stroke();

        ctx.beginPath();
        for (let i = 3; i < joints.length - 1; i++) {
          const j = joints[i];
          if (i === 3) ctx.moveTo(j.pos.x, j.width * 0.3);
          else ctx.lineTo(j.pos.x, j.width * 0.3);
        }
        ctx.strokeStyle = '#ff1744';
        ctx.lineWidth = 3.0 * this.scale;
        ctx.stroke();
        break;
      }

      case 'discus-bands': {
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          ctx.moveTo(j.pos.x, -j.width * 0.45);
          ctx.lineTo(j.pos.x, j.width * 0.45);
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        break;
      }

      case 'mandarin-swirls': {
        for (let i = 1; i < joints.length - 2; i++) {
          const j = joints[i];
          ctx.beginPath();
          ctx.arc(j.pos.x, 0, j.width * 0.4, 0, Math.PI * 1.3);
          ctx.strokeStyle = '#2979ff';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        break;
      }

      case 'shark-blacktip': {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(joints[0].pos.x, 2);
        for (let i = 1; i < joints.length - 1; i++) {
          ctx.lineTo(joints[i].pos.x, joints[i].width * 0.48);
        }
        ctx.lineTo(joints[joints.length - 2].pos.x, 0);
        ctx.closePath();
        ctx.globalAlpha = 0.85;
        ctx.fill();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 1.2;
        for (let g = 0; g < 5; g++) {
          const gx = joints[1].pos.x - g * 3.5;
          ctx.beginPath();
          ctx.moveTo(gx, -4);
          ctx.lineTo(gx, 5);
          ctx.stroke();
        }
        break;
      }
    }

    ctx.restore();
  }

  private drawHeadFeatures(ctx: CanvasRenderingContext2D, head: { pos: Vector2D; angle: number; width: number }): void {
    const eyeX = head.pos.x + 3;
    const eyeY = -head.width * 0.16;
    const eyeRadius = 3.6 * this.scale;

    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + 0.4, eyeY, eyeRadius * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = this.species.id === 'discus' ? '#d50000' : (this.species.id === 'clownfish' ? '#ff9100' : '#222222');
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + 0.6, eyeY, eyeRadius * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX - 0.9, eyeY - 0.9, eyeRadius * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(head.pos.x - 5, 0, head.width * 0.38, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const mouthExt = this.mouthOpen * 4;
    ctx.beginPath();
    ctx.moveTo(head.pos.x + 6 + mouthExt, 1);
    ctx.lineTo(head.pos.x + 3, 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  private drawSelectionReticle(ctx: CanvasRenderingContext2D): void {
    const r = (this.species.baseLength * this.scale) * 0.65;
    ctx.save();
    ctx.beginPath();
    ctx.arc(-r * 0.4, 0, r + 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.0;
    ctx.lineDashOffset = -performance.now() * 0.012;
    ctx.setLineDash([7, 5]);
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
  }

  private drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y - (2.0 - this.heartTimer) * 12);
    const alpha = Math.min(1, this.heartTimer);
    ctx.globalAlpha = alpha;

    ctx.fillStyle = '#ff4081';
    ctx.beginPath();
    const s = 0.8;
    ctx.scale(s, s);
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -10, -15, 5, 0, 15);
    ctx.bezierCurveTo(15, 5, 10, -10, 0, 0);
    ctx.fill();

    ctx.restore();
  }
}
