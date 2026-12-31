import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpine } from '../physics/SpineIK.ts';
import { FishSpeciesDefinition, FishMood, FishPersonality } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { drawFloatingHeart, drawSelectionReticle, isPointInRadius, drawCreatureShadow } from './EntityUtils.ts';
import { getFishBodySprite } from './FishSpriteCache.ts';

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
  public turnBend: number = 0; // smoothed -1..1 turn shear/curvature cue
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

    const bodyLen = this.species.baseLength * this.scale;
    this.spine = new FishSpine(6, bodyLen);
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

  public applyForce(force: Vector2D): void {
    this.acc.add(force);
  }

  public update(delta: number, w?: number, h?: number, paceMultiplier: number = 0.85, surfaceY: number = 30): void {
    const dt = Math.min(0.05, delta);
    this.age += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.14);

    if (this.startleTimer > 0) this.startleTimer -= dt;
    if (this.heartTimer > 0) this.heartTimer -= dt;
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
    this.vel.x += this.acc.x * pace * 0.68;
    this.vel.y += this.acc.y * pace * 0.68;

    // Real fish decelerate naturally during tight mid-turn pivot
    const midTurnFactor = Math.abs(Math.sin(this.yaw)); // 0 profile, 1 head-on
    const turnSlowdown = 1.0 - midTurnFactor * 0.28;

    const currentMax = (this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed) * pace * turnSlowdown;
    this.vel.limit(currentMax);
    this.vel.mult(Math.pow(0.985, dt * 60));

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
      const dorsalClear = this.species.id === 'reef-shark' ? 30 : 0;
      const minY = surfaceY + 30 + dorsalClear + this.species.baseLength * this.scale * this.species.aspectRatio * 0.5;
      const maxY = h - Math.max(166, h * 0.24);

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

    // Continuous damped 3D yaw spring (smoothly arcs from 0 <-> PI without jarring flip!)
    const targetYaw = this.targetFacing === 1 ? 0 : Math.PI;
    let yawDiff = targetYaw - this.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

    // Slight mass difference: sharks/large angels turn lazily, tiny tetras turn briskly
    const sizeMass = Math.max(0.75, Math.min(2.1, this.species.baseLength / 52));
    const stiffness = (this.startleTimer > 0 ? 17.0 : 9.2) / sizeMass;
    const damping = 5.4 / Math.sqrt(sizeMass);
    this.yawVel += (yawDiff * stiffness - this.yawVel * damping) * dt;
    this.yaw += this.yawVel * dt;

    // Wrap cleanly into (-PI, PI]
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    else if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    this.turnScaleX = Math.cos(this.yaw);
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // Smooth turn bend cue proportional to angular turning velocity
    const targetBend = Math.max(-1, Math.min(1, this.yawVel * 0.42));
    this.turnBend += (targetBend - this.turnBend) * Math.min(1, dt * 8.0);

    // Smooth upright swimming pitch
    const currentSpeed = this.vel.mag();
    this.speed = currentSpeed;
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.14);
    const maxPitch = this.species.id === 'reef-shark' ? 0.2 : 0.3;
    const targetPitch = Math.max(-maxPitch, Math.min(maxPitch, rawPitch * 0.56));
    const pitchDelta = targetPitch - this.pitch;
    this.pitch += pitchDelta * Math.min(1, dt * 4.5);

    const targetVArc = Math.max(-0.8, Math.min(0.8, pitchDelta * 4.2));
    this.verticalArc += (targetVArc - this.verticalArc) * Math.min(1, dt * 5.0);

    // Swimming wave clock (accelerates naturally during kicks & turns)
    const turnEffort = Math.abs(this.yawVel) * 1.1;
    const tailFreq = (this.isKicking ? 8.2 : 4.2) + currentSpeed * 2.1 + turnEffort;
    this.swimPhase += dt * tailFreq;
    this.finPhase += dt * (4.0 + currentSpeed * 1.15);
    this.gillPhase += dt * 2.6;

    if (this.mouthOpen > 0) this.mouthOpen = Math.max(0, this.mouthOpen - dt * 2.8);
  }

  public startle(): void {
    this.startleTimer = 1.6;
    this.isKicking = true;
    this.kickCycleTimer = 0;
    this.mood = 'startled';
    this.vel.x *= 1.45;
    this.vel.y *= 1.3;
    this.vel.limit(this.species.swimSpeed.burst);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 22);
    this.mood = 'happy';
    this.mouthOpen = 1.0;
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public isPointInside(x: number, y: number, tolerance: number = 0, globalScale: number = 1.0): boolean {
    const r = (this.species.baseLength * this.scale * globalScale) * 0.55;
    return isPointInRadius(x, y, this.pos.x, this.pos.y, r, tolerance);
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number, sandY?: number, globalScale: number = 1.0): void {
    drawCreatureShadow(ctx, this.pos.x, this.pos.y, this.species.baseLength * this.scale * globalScale * 0.65, tankHeight, 0.28, 6, sandY);
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    isSelected: boolean = false,
    isBioluminescent: boolean = false,
    globalScale: number = 1.0,
    surfaceY: number = 28,
    showReflection: boolean = true,
    _hazeColor: [number, number, number] = [28, 108, 114]
  ): void {
    const sprite = getFishBodySprite(this.species, isBioluminescent);
    const depthScale = this.depthLayer === 0 ? 0.78 : this.depthLayer === 2 ? 1.06 : 0.94;
    const visualScale = globalScale * this.scale * depthScale;

    const midTurn = Math.abs(Math.sin(this.yaw)); // 0 = full side profile, 1 = turning head-on
    const bankArc = this.turnVerticalBias * midTurn * 0.16;
    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1) * (1 - midTurn * 0.4) + bankArc;
    const rawTurn = this.turnScaleX;
    const turnSign = rawTurn >= 0 ? 1 : -1;
    // Smooth cosine-eased yaw compression with organic minimum silhouette width
    const easedTurn = 0.22 + 0.78 * Math.pow(Math.abs(rawTurn), 0.74);
    const breathY = 1.0 + Math.sin(this.gillPhase) * 0.012;
    const verticalPersp = (1.0 + midTurn * 0.10) * breathY;
    // Subtle vertical body skew simulating curved S-flex into the turn
    const turnSkewY = this.turnBend * 0.14 * (0.35 + midTurn * 0.65);

    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);
    ctx.rotate(effectivePitch);
    ctx.transform(turnSign * easedTurn * visualScale, turnSkewY * visualScale * 0.55, 0, visualScale * verticalPersp, 0, 0);

    // Subtle atmospheric depth attenuation (far fish fade softly into tank water!)
    if (this.depthLayer === 0) {
      ctx.globalAlpha = isBioluminescent ? 0.56 : 0.64;
    } else if (this.depthLayer === 2) {
      ctx.globalAlpha = 0.99;
    } else {
      ctx.globalAlpha = 0.92;
    }

    // 1. Live animated caudal tail fin (hinged cleanly at the real muscular peduncle!)
    this.drawLiveTailFin(ctx, sprite.peduncleX, sprite.peduncleHalfH, isBioluminescent, midTurn);

    // 2. Back pectoral fin (flares symmetrically for braking & pivot leverage mid-turn)
    this.drawLivePectoralFin(ctx, sprite.pecX, sprite.pecY, -1, midTurn);

    // 3. Cached high-res anatomical fish body, dorsal/anal fins, stripes, scales, eye & mouth (1 blit!)
    ctx.drawImage(
      sprite.canvas,
      -sprite.anchorX,
      -sprite.anchorY,
      sprite.logicalW,
      sprite.logicalH
    );

    // 3b. Head-on curved flank shading / specular sheen glint peaking near yaw ≈ ±PI/2
    if (midTurn > 0.15) {
      const glintAlpha = midTurn * midTurn * 0.22;
      ctx.save();
      ctx.globalAlpha *= glintAlpha;
      const bodyHalfL = this.species.baseLength * 0.44;
      const flankGrad = ctx.createRadialGradient(
        bodyHalfL * 0.25, -sprite.bodyHalfH * 0.28, 1,
        0, 0, bodyHalfL * 0.95
      );
      flankGrad.addColorStop(0, 'rgba(235, 248, 255, 0.9)');
      flankGrad.addColorStop(0.55, 'rgba(180, 218, 232, 0.18)');
      flankGrad.addColorStop(1, 'rgba(12, 32, 48, 0.65)');
      ctx.fillStyle = flankGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyHalfL, sprite.bodyHalfH * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Front live fluttering pectoral & subtle pelvic fin
    this.drawLivePelvicFin(ctx, sprite.pelvX, sprite.pelvY);
    this.drawLivePectoralFin(ctx, sprite.pecX, sprite.pecY, 1, midTurn);

    // 5. Subtle feeding mouth flash when nibbling food
    if (this.mouthOpen > 0.05) {
      ctx.fillStyle = 'rgba(18, 22, 26, 0.58)';
      ctx.beginPath();
      ctx.ellipse(sprite.snoutX - 1.5, sprite.bodyHalfH * 0.08, 2.2, 1.5 * this.mouthOpen, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Selection Reticle
    if (isSelected) {
      const r = this.species.baseLength * 0.62;
      drawSelectionReticle(ctx, 0, 0, r + 6);
    }

    // 7. Floating Heart
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -sprite.bodyHalfH - 18, this.heartTimer, 1.0);
    }

    ctx.restore();

    // 8. Soft Undersurface Reflection when swimming near top
    if (showReflection && this.pos.y < surfaceY + 56) {
      this.drawSurfaceReflection(ctx, surfaceY, visualScale, turnSign * easedTurn, sprite);
    }
  }

  private drawLiveTailFin(
    ctx: CanvasRenderingContext2D,
    pedX: number,
    pedH: number,
    isBioluminescent: boolean,
    midTurn: number
  ): void {
    const sp = this.species;
    const isFlow = sp.id === 'betta';
    const isKoi = sp.id === 'kohaku-koi';
    const isLyre = sp.id === 'lyretail-anthias' || sp.id === 'queen-angelfish' || sp.id === 'banggai-cardinal';
    const L = sp.baseLength;
    const finLen = L * (isFlow ? 0.68 : isLyre ? 0.48 : sp.finType === 'heterocercal' ? 0.52 : isKoi ? 0.34 : 0.36);
    const finHalfH = Math.max(pedH * 2.2, L * (isFlow ? 0.46 : isLyre ? 0.42 : isKoi ? 0.24 : 0.30));

    // Realistic side-view tail propulsion: lateral 3D sweep appears as subtle foreshortening + pronounced lag during turns
    const kickAmp = this.isKicking ? 0.25 : 0.12;
    const wave = Math.sin(this.swimPhase);
    const stretchX = 1.0 - Math.abs(wave) * kickAmp * 0.45 - midTurn * 0.14;
    const tipSweepY = wave * finHalfH * (isFlow ? 0.22 : 0.10) - this.turnBend * finHalfH * 0.26;

    ctx.save();
    ctx.translate(pedX + 2.2, 0);
    ctx.rotate(-this.turnBend * 0.16);
    ctx.scale(stretchX, 1);

    ctx.beginPath();
    ctx.moveTo(0, -pedH * 0.92);

    if (sp.finType === 'forked' || isLyre || isKoi) {
      const tipX = -finLen * (isLyre ? 1.18 : 1.0);
      const tipY = finHalfH * (isLyre ? 1.10 : 0.92);
      ctx.quadraticCurveTo(-finLen * 0.46, -finHalfH * 0.72 + tipSweepY * 0.4, tipX, -tipY + tipSweepY);
      ctx.quadraticCurveTo(-finLen * 0.46, tipSweepY * 0.35, tipX, tipY + tipSweepY);
      ctx.quadraticCurveTo(-finLen * 0.46, finHalfH * 0.72 + tipSweepY * 0.4, 0, pedH * 0.92);
    } else if (sp.finType === 'heterocercal') {
      // Authentic blacktip reef shark crescent tail: broad swept upper lobe & shorter pointed lower lobe
      ctx.bezierCurveTo(-finLen * 0.28, -finHalfH * 0.42 + tipSweepY * 0.2, -finLen * 0.58, -finHalfH * 0.92 + tipSweepY * 0.6, -finLen * 0.94, -finHalfH * 1.18 + tipSweepY);
      ctx.quadraticCurveTo(-finLen * 0.56, -finHalfH * 0.36 + tipSweepY * 0.35, -finLen * 0.34, tipSweepY * 0.15);
      ctx.quadraticCurveTo(-finLen * 0.50, finHalfH * 0.46 + tipSweepY * 0.35, -finLen * 0.60, finHalfH * 0.72 + tipSweepY * 0.55);
      ctx.quadraticCurveTo(-finLen * 0.26, finHalfH * 0.42, 0, pedH * 0.92);
    } else if (isFlow) {
      const billow = Math.sin(this.finPhase * 1.15) * 4.5;
      ctx.bezierCurveTo(-finLen * 0.38, -finHalfH * 0.86, -finLen * 0.86, -finHalfH * 1.08 + billow, -finLen * 1.02, -finHalfH * 0.36 + tipSweepY + billow);
      ctx.bezierCurveTo(-finLen * 1.14, tipSweepY, -finLen * 0.90, finHalfH * 0.88 - billow * 0.5, -finLen * 0.44, finHalfH * 0.82 + tipSweepY * 0.5);
      ctx.quadraticCurveTo(-finLen * 0.16, finHalfH * 0.36, 0, pedH * 0.92);
    } else if (sp.finType === 'triangular') {
      ctx.quadraticCurveTo(-finLen * 0.52, -finHalfH * 0.68, -finLen, -finHalfH * 0.82 + tipSweepY);
      ctx.quadraticCurveTo(-finLen * 0.86, tipSweepY * 0.5, -finLen, finHalfH * 0.82 + tipSweepY);
      ctx.quadraticCurveTo(-finLen * 0.52, finHalfH * 0.68, 0, pedH * 0.92);
    } else {
      // Natural rounded/fan caudal fin (clownfish, puffer, koi, etc.)
      ctx.quadraticCurveTo(-finLen * 0.52, -finHalfH * 0.78, -finLen * 0.94, -finHalfH * 0.54 + tipSweepY * 0.8);
      ctx.quadraticCurveTo(-finLen * 1.06, tipSweepY * 0.5, -finLen * 0.94, finHalfH * 0.54 + tipSweepY * 0.8);
      ctx.quadraticCurveTo(-finLen * 0.52, finHalfH * 0.78, 0, pedH * 0.92);
    }

    ctx.closePath();

    // Fast flat/semi-translucent tail color (avoids per-frame createLinearGradient!)
    if (sp.id === 'blue-tang') {
      ctx.fillStyle = '#e2c344';
    } else if (sp.id === 'rummy-nose-tetra') {
      ctx.fillStyle = 'rgba(235, 240, 242, 0.48)';
    } else if (sp.id === 'lionfish') {
      ctx.fillStyle = 'rgba(236, 226, 214, 0.28)';
    } else if (isBioluminescent && sp.glowColor) {
      ctx.fillStyle = sp.glowColor;
    } else if (sp.id === 'reef-shark') {
      ctx.fillStyle = sp.primaryColor;
    } else {
      ctx.fillStyle = sp.secondaryColor;
    }
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * (isFlow ? 0.68 : sp.bodyShape === 'slender' ? 0.58 : sp.id === 'reef-shark' ? 0.96 : 0.82);
    ctx.fill();

    // Signature dark clownfish tail rim & lionfish spotted glass tail
    if (sp.id === 'clownfish') {
      ctx.strokeStyle = '#1b1d21';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else if (sp.id === 'lionfish') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(56, 22, 18, 0.82)';
      const L = sp.baseLength;
      for (const f of [0.22, 0.46, 0.72]) {
        const sx = -finLen * f;
        const spread = finHalfH * (0.34 + f * 0.45);
        for (let r = -2; r <= 2; r++) {
          ctx.beginPath();
          ctx.arc(sx, r * spread * 0.44 + tipSweepY * f * 0.5, Math.max(1.0, L * 0.017), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(130, 82, 68, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else if (sp.id === 'rummy-nose-tetra') {
      // Checkered stripes on Rummy-Nose tail without clip()
      ctx.strokeStyle = 'rgba(22, 26, 30, 0.82)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-finLen * 0.18, -finHalfH * 0.25);
      ctx.lineTo(-finLen * 0.92, -finHalfH * 0.68 + tipSweepY);
      ctx.moveTo(-finLen * 0.18, 0);
      ctx.lineTo(-finLen * 0.86, tipSweepY * 0.5);
      ctx.moveTo(-finLen * 0.18, finHalfH * 0.25);
      ctx.lineTo(-finLen * 0.92, finHalfH * 0.68 + tipSweepY);
      ctx.stroke();
    } else if (sp.id === 'reef-shark') {
      // Crisp clipped black tips & dark trailing margin on shark caudal lobes
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#161b20';
      ctx.fillRect(-finLen * 1.1, -finHalfH * 1.35 + tipSweepY, finLen * 0.44, finHalfH * 0.56);
      ctx.fillRect(-finLen * 0.72, finHalfH * 0.46 + tipSweepY * 0.55, finLen * 0.28, finHalfH * 0.42);
      ctx.restore();
    }

    // Delicate translucent tail fin rays (teleost fish only — sharks have thick leathery tails)
    if (sp.id !== 'reef-shark') {
      ctx.strokeStyle = 'rgba(242, 250, 255, 0.22)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, -pedH * 0.35);
      ctx.lineTo(-finLen * 0.84, -finHalfH * 0.38 + tipSweepY * 0.6);
      ctx.moveTo(0, 0);
      ctx.lineTo(-finLen * 0.80, tipSweepY * 0.5);
      ctx.moveTo(0, pedH * 0.35);
      ctx.lineTo(-finLen * 0.84, finHalfH * 0.38 + tipSweepY * 0.6);
      ctx.stroke();
    }

    ctx.globalAlpha = prevAlpha;
    ctx.restore();
  }

  private drawLivePelvicFin(ctx: CanvasRenderingContext2D, px: number, py: number): void {
    const L = this.species.baseLength;
    if (this.species.bodyShape === 'shark' || this.species.id === 'lionfish') return;

    ctx.save();
    ctx.translate(px, py);

    if (this.species.id === 'pearl-gourami') {
      const wave = Math.sin(this.finPhase * 0.9) * 4;
      ctx.strokeStyle = 'rgba(224, 184, 130, 0.75)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-L * 0.18, L * 0.14 + wave, -L * 0.38, L * 0.20 + wave * 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const fw = L * 0.14;
    const fh = fw * 0.68;
    ctx.rotate(0.28 + Math.sin(this.finPhase + 0.4) * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-fw * 0.55, fh, -fw, fh * 0.58);
    ctx.quadraticCurveTo(-fw * 0.32, 0, 0, 0);
    ctx.fillStyle = this.species.id === 'clownfish' ? this.species.primaryColor : 'rgba(235, 245, 250, 0.32)';
    ctx.fill();
    if (this.species.id === 'clownfish') {
      ctx.strokeStyle = '#1b1d21';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLivePectoralFin(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    side: number,
    midTurn: number
  ): void {
    const sp = this.species;
    const L = sp.baseLength;

    if (sp.id === 'reef-shark') {
      ctx.save();
      ctx.translate(px, py + (side === -1 ? -4 : 0));
      const len = L * 0.30;
      const wid = len * 0.36;
      ctx.rotate((0.18 + midTurn * 0.22) * side);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-len * 0.34, wid * 1.08, -len, wid * 0.64);
      ctx.quadraticCurveTo(-len * 0.56, wid * 0.08, 0, 0);
      ctx.closePath();
      ctx.fillStyle = side === 1 ? sp.primaryColor : 'rgba(80, 96, 108, 0.52)';
      ctx.fill();
      if (side === 1) {
        // Crisp clipped pointed black tip (no floating circle!)
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#161b20';
        ctx.beginPath();
        ctx.moveTo(-len * 0.66, -wid * 0.2);
        ctx.lineTo(-len * 1.15, wid * 0.1);
        ctx.lineTo(-len * 1.15, wid * 1.2);
        ctx.lineTo(-len * 0.56, wid * 1.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    if (sp.id === 'lionfish') {
      // Iconic radiating fan of curved zebra-banded feathery pectoral plumes with scalloped webbing!
      const isNear = side === 1;
      const wave = Math.sin(this.finPhase * 0.85 + (isNear ? 0 : 0.7)) * 0.12;
      ctx.save();
      ctx.translate(px + (isNear ? 2 : 0), py + (isNear ? 1 : -3));
      ctx.rotate(wave + midTurn * 0.22 * side);
      ctx.globalAlpha = isNear ? 0.96 : 0.45;

      const rayCount = 8;
      const rays: { mx: number; my: number; tx: number; ty: number }[] = [];
      for (let i = 0; i < rayCount; i++) {
        const f = i / (rayCount - 1);
        const ang = 0.22 + f * 2.08; // sweeping fan down, back & slightly forward
        const rayLen = L * (0.36 + Math.sin(f * Math.PI) * 0.20 + (i % 2 === 0 ? 0.03 : 0));
        const droop = Math.sin(this.finPhase * 1.1 - f * 1.8) * L * 0.035;
        const tx = -Math.sin(ang) * rayLen * 0.92 + Math.cos(ang) * rayLen * 0.24;
        const ty = Math.cos(ang) * rayLen * 0.82 + droop;
        const mx = tx * 0.54 - rayLen * 0.06;
        const my = ty * 0.46 + rayLen * 0.04;
        rays.push({ mx, my, tx, ty });
      }

      // Scalloped translucent amber-cream membrane connecting inner half of fan
      ctx.fillStyle = isNear ? 'rgba(182, 92, 68, 0.34)' : 'rgba(120, 52, 42, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 0; i < rays.length; i++) {
        const r = rays[i];
        const wx = r.tx * 0.58;
        const wy = r.ty * 0.58;
        if (i === 0) ctx.lineTo(wx, wy);
        else {
          const p = rays[i - 1];
          ctx.quadraticCurveTo((p.tx * 0.58 + wx) * 0.42, (p.ty * 0.58 + wy) * 0.42, wx, wy);
        }
      }
      ctx.closePath();
      ctx.fill();

      // Radiating seamless zebra-banded feathery pectoral plumes
      ctx.lineCap = 'butt';
      for (let i = 0; i < rays.length; i++) {
        const r = rays[i];
        const segs = 5;
        for (let k = 0; k < segs; k++) {
          const t0 = k / segs;
          const t1 = Math.min(1, (k + 1) / segs + 0.02);
          const qx = (t: number) => 2 * (1 - t) * t * r.mx + t * t * r.tx;
          const qy = (t: number) => 2 * (1 - t) * t * r.my + t * t * r.ty;
          ctx.strokeStyle = k % 2 === 0 ? (isNear ? '#6b231b' : '#4a1b16') : '#f0e5d4';
          ctx.lineWidth = (1 - t0 * 0.62) * Math.max(1.9, L * 0.039);
          ctx.beginPath();
          ctx.moveTo(qx(t0), qy(t0));
          ctx.lineTo(qx(t1), qy(t1));
          ctx.stroke();
        }
        // Sleek tapered ivory tip
        const ang = Math.atan2(r.ty - r.my, r.tx - r.mx);
        ctx.fillStyle = '#f0e5d4';
        ctx.beginPath();
        ctx.moveTo(r.tx - Math.sin(ang) * 0.75, r.ty + Math.cos(ang) * 0.75);
        ctx.lineTo(r.tx + Math.cos(ang) * Math.max(2.2, L * 0.04), r.ty + Math.sin(ang) * Math.max(2.2, L * 0.04));
        ctx.lineTo(r.tx + Math.sin(ang) * 0.75, r.ty - Math.cos(ang) * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const finW = L * 0.22;
    const finH = finW * 0.58;
    const flapAngle = Math.sin(this.finPhase + (side === 1 ? 0 : 0.6)) * (0.24 + midTurn * 0.22) + midTurn * 0.32 * side;

    ctx.save();
    ctx.translate(px, py + (side === -1 ? -2 : 0));
    ctx.rotate(flapAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-finW * 0.45, finH * 0.85, -finW, finH * 0.34);
    ctx.quadraticCurveTo(-finW * 0.52, -finH * 0.08, 0, 0);
    ctx.closePath();
    ctx.fillStyle = side === 1
      ? 'rgba(235, 245, 250, 0.34)'
      : 'rgba(185, 212, 226, 0.18)';
    ctx.fill();
    ctx.restore();
  }

  private drawSurfaceReflection(
    ctx: CanvasRenderingContext2D,
    surfaceY: number,
    visualScale: number,
    scaleX: number,
    sprite: ReturnType<typeof getFishBodySprite>
  ): void {
    const dist = this.pos.y - surfaceY;
    if (dist > 56 || dist < 0) return;
    const alpha = Math.max(0, (1 - dist / 56) * 0.18);
    ctx.save();
    ctx.translate(this.pos.x, surfaceY - dist * 0.25);
    ctx.scale(scaleX * visualScale, -visualScale * 0.26);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite.canvas, -sprite.anchorX, -sprite.anchorY, sprite.logicalW, sprite.logicalH);
    ctx.restore();
  }
}
