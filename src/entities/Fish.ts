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
    this.vel = new Vector2D(this.facing * this.speed, (Math.random() - 0.5) * 0.4);
    this.acc = new Vector2D(0, 0);

    this.personality = {
      bravery: options?.personality?.bravery ?? Math.random(),
      curiosity: options?.personality?.curiosity ?? Math.random(),
      greed: options?.personality?.greed ?? (0.4 + Math.random() * 0.6)
    };

    // Initialize spine with anatomically sculpted width profiles
    const segmentCount = 10;
    const bodyLen = this.species.baseLength * this.scale;
    const widthProfile = this.calculateWidthProfile(segmentCount, bodyLen);
    this.spine = new FishSpine(segmentCount, bodyLen, widthProfile);
  }

  private generateName(speciesName: string): string {
    const cuteNames = [
      'Bubbles', 'Finley', 'Coral', 'Nemo', 'Sunny', 'Splash', 'Ziggy', 'Marlin',
      'Pebble', 'Gill', 'Sparky', 'Echo', 'Tango', 'Marina', 'Rio', 'Pip', 'Velvet',
      'Zephyr', 'Bluey', 'Amber', 'Pearl', 'Onyx', 'Cosmo', 'Cleo', 'Sprite'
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
          // Tall circular disc (Angelfish, Discus, Yellow Tang)
          w = Math.sin(p * Math.PI) * (maxHalfHeight * 2.1);
          break;
        case 'slender':
          // Sleek torpedo (Neon Tetra, Gramma)
          w = Math.sin(p * Math.PI * 0.88 + 0.12) * (maxHalfHeight * 1.8);
          break;
        case 'flowing':
          // Betta: thicker sculpted chest, graceful slender peduncle
          w = Math.pow(1 - p, 0.65) * (maxHalfHeight * 2.0);
          break;
        case 'shark':
          // Sleek hydrodynamic predator
          if (p < 0.3) w = Math.sin((p / 0.3) * (Math.PI / 2)) * maxHalfHeight * 1.8;
          else w = Math.cos(((p - 0.3) / 0.7) * (Math.PI / 2)) * maxHalfHeight * 1.8;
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

  public update(delta: number): void {
    this.age += delta;

    // Hunger decay
    this.hunger = Math.max(0, this.hunger - delta * 0.3);

    // Timers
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

    // Burst-and-Coast (Kick-and-Glide) cycle
    this.kickCycleTimer += delta;
    const totalCycle = this.kickDuration + this.glideDuration;
    if (this.kickCycleTimer >= totalCycle) {
      this.kickCycleTimer = 0;
      this.isKicking = true;
      this.kickDuration = 0.6 + Math.random() * 0.5;
      this.glideDuration = 1.2 + Math.random() * 1.2;
    } else {
      this.isKicking = this.kickCycleTimer < this.kickDuration;
    }

    // Physics acceleration
    this.vel.add(this.acc);

    // Speed regulation
    const currentMax = this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed;
    this.vel.limit(currentMax);

    // Minimum cruise speed
    const minSpeed = this.species.swimSpeed.min * (this.isKicking ? 1.0 : 0.6);
    if (this.vel.magSq() < minSpeed * minSpeed) {
      this.vel.setMag(minSpeed);
    }

    this.pos.add(this.vel);
    this.acc.set(0, 0);

    // 1. Upright Facing Direction
    if (this.vel.x > 0.15) {
      this.targetFacing = 1;
    } else if (this.vel.x < -0.15) {
      this.targetFacing = -1;
    }

    // Smooth 3D turning transition (scaling horizontally across 0)
    const turnSpeed = 6.0;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // 2. Realistic Clamped Pitch (Banking up when ascending, down when descending)
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    const targetPitch = Math.max(-0.4, Math.min(0.4, rawPitch * 0.75));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, delta * 5.0);

    // 3. Sine undulation clocks
    this.speed = this.vel.mag();
    const speedRatio = this.speed / this.species.swimSpeed.min;
    const kickMultiplier = this.isKicking ? 1.8 : 0.7;

    this.swimPhase += delta * (4.0 + speedRatio * 3.0) * kickMultiplier;
    this.finPhase += delta * (5.0 + speedRatio * 3.5);

    // 4. Update Spine in local fish coordinates
    const waveAmp = (this.startleTimer > 0 ? 1.5 : (this.isKicking ? 1.15 : 0.45));
    this.spine.update(
      new Vector2D(0, 0),
      0, // Heading along local X-axis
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

  public isPointInside(x: number, y: number): boolean {
    const hitRadius = (this.species.baseLength * this.scale) * 0.6;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= hitRadius;
  }

  /**
   * Render soft shadow on sand bed directly below the fish
   */
  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    // Shadow size and opacity depends on height above sand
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

  /**
   * High-detail realistic rendering with upright posture, 3D turning, striated fin rays, and countershading
   */
  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBioluminescent: boolean = false): void {
    ctx.save();

    // 1. Position & Upright Orientation Transform
    ctx.translate(this.pos.x, this.pos.y);

    // Apply pitch tilt (clamped banking)
    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    // Apply facing flip with smooth 3D turning compression
    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX, 1);

    // Fast hardware-accelerated depth layer styling (no CPU filters)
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

    // 2. Back Pectoral / Pelvic Fin (behind body)
    this.drawPectoralFin(ctx, joints, -1);

    // 3. Caudal Tail Fin with detailed rays
    this.drawTailFin(ctx, tailJoint, isBioluminescent);

    // 4. Dorsal & Anal Fins (with striated rays)
    this.drawDorsalAndAnalFins(ctx, joints, isBioluminescent);

    // 5. Main Fish Body (Smooth organic contour with counter-shading)
    this.drawSculptedBody(ctx, left, right, head, isBioluminescent);

    // 6. Species-Specific Details & Color Patterns
    this.drawPattern(ctx, joints, isBioluminescent);

    // 7. Front Pectoral Fin (over body)
    this.drawPectoralFin(ctx, joints, 1);

    // 8. Anatomical Head: Eye with specular gleam, Gill operculum, Mouth
    this.drawHeadFeatures(ctx, head);

    // 9. Selection Focus Ring
    if (isSelected) {
      this.drawSelectionReticle(ctx);
    }

    // 10. Floating Heart
    if (this.heartTimer > 0) {
      this.drawHeart(ctx, 0, -35);
    }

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

    // Sculpted Snout
    const mouthExt = this.mouthOpen * 4;
    const snoutX = 6 + mouthExt;
    const snoutY = 0;
    ctx.moveTo(snoutX, snoutY);

    // Dorsal (Top) Spline Curve
    for (let i = 0; i < left.length - 1; i++) {
      const p0 = left[i];
      const p1 = left[i + 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    const lastLeft = left[left.length - 1];
    ctx.lineTo(lastLeft.x, lastLeft.y);

    // Caudal peduncle seam
    const lastRight = right[right.length - 1];
    ctx.lineTo(lastRight.x, lastRight.y);

    // Ventral (Belly) Spline Curve back to snout
    for (let i = right.length - 1; i > 0; i--) {
      const p0 = right[i];
      const p1 = right[i - 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    ctx.closePath();

    // Natural 3D Counter-shading Gradient:
    // Dorsal (top) is rich/darker or vibrant; ventral (belly) is lighter/whiter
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

    // Subtle dorsal highlight specular shine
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
      // Forked tail (Neon Tetra, Trevally)
      ctx.quadraticCurveTo(-finLen * 0.5, -finHeight * 0.9, -finLen, -finHeight * 0.8);
      ctx.quadraticCurveTo(-finLen * 0.65, 0, -finLen, finHeight * 0.8);
      ctx.quadraticCurveTo(-finLen * 0.5, finHeight * 0.9, 0, 0);
    } else if (this.species.finType === 'heterocercal') {
      // Shark tail (tall top lobe, small bottom lobe)
      ctx.quadraticCurveTo(-finLen * 0.4, -finHeight * 1.1, -finLen * 1.1, -finHeight * 1.2);
      ctx.quadraticCurveTo(-finLen * 0.7, -finHeight * 0.3, -finLen * 0.45, 0);
      ctx.quadraticCurveTo(-finLen * 0.6, finHeight * 0.5, -finLen * 0.75, finHeight * 0.6);
      ctx.quadraticCurveTo(-finLen * 0.35, finHeight * 0.3, 0, 0);
    } else if (this.species.finType === 'flowing') {
      // Flowing silk veil tail (Betta)
      const wave1 = Math.sin(this.finPhase * 1.6) * 14;
      const wave2 = Math.cos(this.finPhase * 1.2) * 10;
      ctx.bezierCurveTo(-finLen * 0.4, -finHeight * 0.8, -finLen * 0.7, -finHeight + wave1, -finLen, -finHeight * 0.4 + wave1);
      ctx.bezierCurveTo(-finLen * 1.25, wave2, -finLen * 0.85, finHeight * 0.75 + wave2, -finLen * 0.5, finHeight * 0.8);
      ctx.bezierCurveTo(-finLen * 0.2, finHeight * 0.45, 0, 0, 0, 0);
    } else if (this.species.finType === 'triangular') {
      // Tang triangular tail
      ctx.lineTo(-finLen, -finHeight * 0.75);
      ctx.lineTo(-finLen * 0.88, 0);
      ctx.lineTo(-finLen, finHeight * 0.75);
      ctx.closePath();
    } else {
      // Rounded paddle fan tail (Clownfish)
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

    // Striated Fin Rays (gives lifelike structure)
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

    // 1. Dorsal Fin (Top / Back)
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

    // Blacktip on reef shark dorsal fin
    if (this.species.id === 'reef-shark') {
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.moveTo(dMid.pos.x - 6, -dMid.width * 0.5 - dorsalHeight);
      ctx.lineTo(dMid.pos.x + 8, -dMid.width * 0.5 - dorsalHeight + 8);
      ctx.lineTo(dMid.pos.x - 12, -dMid.width * 0.5 - dorsalHeight + 12);
      ctx.closePath();
      ctx.fill();
    }

    // Queen Angelfish royal streamer trailing from dorsal tip
    if (this.species.id === 'queen-angelfish') {
      ctx.beginPath();
      ctx.moveTo(dEnd.pos.x, -dEnd.width * 0.4);
      ctx.quadraticCurveTo(dEnd.pos.x - 25, -dEnd.width * 0.4 - 15, dEnd.pos.x - 55, -dEnd.width * 0.4 - 8);
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // 2. Anal Fin (Bottom / Ventral)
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
    side: number // 1: front, -1: back
  ): void {
    if (joints.length < 3) return;
    const joint = joints[1];

    ctx.save();
    ctx.translate(joint.pos.x + 2, side * (joint.width * 0.28));

    const flapAngle = Math.sin(this.finPhase + (side === 1 ? 0 : 0.5)) * 0.4;
    ctx.rotate(flapAngle);

    const finW = this.species.baseLength * this.scale * 0.32;
    const finH = finW * 0.65;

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
        // 3 iconic curved white vertical bands framed in black
        const stripeIdxs = [1, 4, 7];
        for (const idx of stripeIdxs) {
          if (idx >= joints.length) continue;
          const j = joints[idx];
          const halfH = j.width * 0.52;

          ctx.save();
          ctx.translate(j.pos.x, 0);

          // Black border
          ctx.fillStyle = '#111111';
          ctx.beginPath();
          ctx.ellipse(0, 0, 6.5 * this.scale, halfH + 1.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // White center bar
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.5 * this.scale, halfH, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
        break;
      }

      case 'tang-palette': {
        // Black painterly palette loop on Blue Tang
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
        // Glowing electric cyan line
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

        // Vivid crimson red belly stripe on rear half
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
        // Vertical turquoise striation ribbons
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
        // Psychedelic wavy patterns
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
        // White belly countershading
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

        // 5 Gill slits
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

    // 1. Eye Sclera
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 2. Iris Ring (golden / amber / red)
    ctx.beginPath();
    ctx.arc(eyeX + 0.4, eyeY, eyeRadius * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = this.species.id === 'discus' ? '#d50000' : (this.species.id === 'clownfish' ? '#ff9100' : '#222222');
    ctx.fill();

    // 3. Pupil
    ctx.beginPath();
    ctx.arc(eyeX + 0.6, eyeY, eyeRadius * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();

    // 4. Crisp Specular Gleam Highlight
    ctx.beginPath();
    ctx.arc(eyeX - 0.9, eyeY - 0.9, eyeRadius * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 5. Operculum (Curved Gill Cover)
    ctx.beginPath();
    ctx.arc(head.pos.x - 5, 0, head.width * 0.38, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 6. Mouth Line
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
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([6, 5]);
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
