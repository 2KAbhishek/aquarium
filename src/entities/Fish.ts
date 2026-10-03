import { Vector2D, lerpAngle } from '../physics/Vector2D.ts';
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

  public heading: number = 0;
  public targetHeading: number = 0;
  public speed: number = 0;
  public maxSpeed: number;
  public maxForce: number = 0.18;

  public spine: FishSpine;
  public scale: number = 1.0;
  public depthLayer: number = 1; // 0: back, 1: mid, 2: front

  // Biological & personality states
  public hunger: number = 85; // 0 (starving) to 100 (full)
  public mood: FishMood = 'happy';
  public personality: FishPersonality;
  public wanderAngle: number = Math.random() * Math.PI * 2;

  // Animation clocks
  public swimPhase: number = Math.random() * 10;
  public finPhase: number = Math.random() * 10;
  public mouthOpen: number = 0; // 0 to 1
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
    this.scale = options?.scale || 0.85 + Math.random() * 0.35;
    this.depthLayer = options?.depthLayer !== undefined ? options.depthLayer : 1;

    this.pos = new Vector2D(x, y);
    const initialAngle = (Math.random() - 0.5) * Math.PI * 2;
    this.heading = initialAngle;
    this.targetHeading = initialAngle;
    this.maxSpeed = species.swimSpeed.max * (0.9 + Math.random() * 0.2);
    this.speed = species.swimSpeed.min + Math.random() * 0.5;
    this.vel = Vector2D.fromAngle(initialAngle, this.speed);
    this.acc = new Vector2D(0, 0);

    this.personality = {
      bravery: options?.personality?.bravery ?? Math.random(),
      curiosity: options?.personality?.curiosity ?? Math.random(),
      greed: options?.personality?.greed ?? (0.4 + Math.random() * 0.6)
    };

    // Initialize spine with anatomically tuned width profiles
    const segmentCount = 10;
    const bodyLen = this.species.baseLength * this.scale;
    const widthProfile = this.calculateWidthProfile(segmentCount, bodyLen);
    this.spine = new FishSpine(segmentCount, bodyLen, widthProfile);
  }

  private generateName(speciesName: string): string {
    const cuteNames = [
      'Bubbles', 'Finley', 'Coral', 'Nemo', 'Sunny', 'Splash', 'Ziggy', 'Marlin',
      'Pebble', 'Gill', 'Sparky', 'Echo', 'Tango', 'Marina', 'Rio', 'Pip', 'Velvet'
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
          w = Math.sin(p * Math.PI) * (maxHalfHeight * 2);
          break;
        case 'slender':
          // Sleek torpedo (Neon Tetra, Gramma)
          w = Math.sin(p * Math.PI * 0.85 + 0.15) * (maxHalfHeight * 1.8);
          break;
        case 'flowing':
          // Betta / Guppy: thicker front, tapering into delicate tail
          w = Math.pow(1 - p, 0.7) * (maxHalfHeight * 2.2);
          break;
        case 'oval':
        default:
          // Classic fish shape
          if (p < 0.25) {
            w = (p / 0.25) * maxHalfHeight * 1.8;
          } else {
            w = Math.sin((0.25 + (p - 0.25) * 0.75 / 0.75) * Math.PI) * maxHalfHeight * 2.0;
          }
          break;
      }
      widths.push(Math.max(2, w));
    }
    return widths;
  }

  public applyForce(force: Vector2D): void {
    this.acc.add(force);
  }

  public update(delta: number): void {
    this.age += delta;

    // Gradual hunger decay
    this.hunger = Math.max(0, this.hunger - delta * 0.35);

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

    // Physics integration
    this.vel.add(this.acc);

    // Top speed regulation
    const currentMax = this.startleTimer > 0 ? this.species.swimSpeed.burst : this.maxSpeed;
    this.vel.limit(currentMax);

    // Minimum cruise speed so fish never stall statically
    const minSpeed = this.species.swimSpeed.min * 0.7;
    if (this.vel.magSq() < minSpeed * minSpeed) {
      this.vel.setMag(minSpeed);
    }

    this.pos.add(this.vel);
    this.acc.set(0, 0);

    // Heading smoothing with realistic inertia
    const moveHeading = this.vel.heading();
    this.targetHeading = moveHeading;
    this.heading = lerpAngle(this.heading, this.targetHeading, Math.min(1, delta * 4.5));

    // Sine undulation clocks
    this.speed = this.vel.mag();
    const speedFactor = this.speed / this.species.swimSpeed.min;
    this.swimPhase += delta * (4.2 + speedFactor * 3.8);
    this.finPhase += delta * (5.0 + speedFactor * 4.0);

    // Update spine joints
    const waveAmp = this.startleTimer > 0 ? 1.6 : 1.0;
    this.spine.update(this.pos, this.heading, this.swimPhase, waveAmp, this.species.aspectRatio);
  }

  public startle(): void {
    if (this.startleTimer <= 0) {
      this.startleTimer = 1.5;
      this.mood = 'startled';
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
    const head = this.spine.joints[0].pos;
    const tail = this.spine.joints[this.spine.joints.length - 1].pos;
    const midX = (head.x + tail.x) * 0.5;
    const midY = (head.y + tail.y) * 0.5;
    const hitRadius = (this.species.baseLength * this.scale) * 0.65;
    return Math.hypot(x - midX, y - midY) <= hitRadius;
  }

  /**
   * High-detail rendering of fish body, fins, eyes, patterns, and dynamic shaders
   */
  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false, isBioluminescent: boolean = false): void {
    ctx.save();

    // Depth layer styling
    if (this.depthLayer === 0) {
      ctx.globalAlpha = 0.68;
      ctx.filter = 'blur(1px) brightness(0.85)';
    } else if (this.depthLayer === 2) {
      ctx.globalAlpha = 1.0;
      ctx.filter = 'drop-shadow(0 4px 10px rgba(0,0,0,0.35))';
    } else {
      ctx.globalAlpha = 0.95;
    }

    const { left, right } = this.spine.getContourPoints();
    const joints = this.spine.joints;
    const head = joints[0];
    const tailJoint = joints[joints.length - 1];

    // 1. Draw Pectoral / Pelvic Fins (Behind Body)
    this.drawPectoralFins(ctx, joints, false);

    // 2. Draw Tail (Caudal) Fin
    this.drawTailFin(ctx, tailJoint, isBioluminescent);

    // 3. Draw Dorsal & Anal Fins
    this.drawDorsalAndAnalFins(ctx, joints, isBioluminescent);

    // 4. Draw Main Fish Body (Smooth organic contour)
    this.drawBody(ctx, left, right, head, isBioluminescent);

    // 5. Draw Species-Specific Pattern (Stripes, Spots, Color Splits)
    this.drawPattern(ctx, left, right, joints, isBioluminescent);

    // 6. Draw Pectoral Fins (In front of body for 3D overlap)
    this.drawPectoralFins(ctx, joints, true);

    // 7. Draw Eye & Gills
    this.drawHeadDetails(ctx, head);

    // 8. Selection / Inspection Aura
    if (isSelected) {
      this.drawSelectionAura(ctx);
    }

    // 9. Floating Heart / Happiness Particle
    if (this.heartTimer > 0) {
      this.drawHeart(ctx, head.pos.x, head.pos.y - 25);
    }

    ctx.restore();
  }

  private drawBody(
    ctx: CanvasRenderingContext2D,
    left: Vector2D[],
    right: Vector2D[],
    head: { pos: Vector2D; angle: number },
    isBioluminescent: boolean
  ): void {
    ctx.beginPath();

    // Start at snout
    const mouthOffset = this.mouthOpen * 4;
    const snoutX = head.pos.x + Math.cos(head.angle) * (6 + mouthOffset);
    const snoutY = head.pos.y + Math.sin(head.angle) * (6 + mouthOffset);
    ctx.moveTo(snoutX, snoutY);

    // Smooth spline along left flank (dorsal side)
    for (let i = 0; i < left.length - 1; i++) {
      const p0 = left[i];
      const p1 = left[i + 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    const lastLeft = left[left.length - 1];
    ctx.lineTo(lastLeft.x, lastLeft.y);

    // Across caudal peduncle
    const lastRight = right[right.length - 1];
    ctx.lineTo(lastRight.x, lastRight.y);

    // Smooth spline along right flank (ventral belly side) back to snout
    for (let i = right.length - 1; i > 0; i--) {
      const p0 = right[i];
      const p1 = right[i - 1];
      const midX = (p0.x + p1.x) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
    }
    ctx.closePath();

    // Body Gradient (3D Shading: lighter on dorsal highlight, darker on belly)
    const normAngle = head.angle + Math.PI / 2;
    const gradStart = new Vector2D(
      head.pos.x + Math.cos(normAngle) * 20,
      head.pos.y + Math.sin(normAngle) * 20
    );
    const gradEnd = new Vector2D(
      head.pos.x - Math.cos(normAngle) * 20,
      head.pos.y - Math.sin(normAngle) * 20
    );

    const grad = ctx.createLinearGradient(gradStart.x, gradStart.y, gradEnd.x, gradEnd.y);

    if (isBioluminescent && this.species.glowColor) {
      grad.addColorStop(0, this.species.glowColor);
      grad.addColorStop(0.5, this.species.primaryColor);
      grad.addColorStop(1, '#050a14');
    } else {
      grad.addColorStop(0, this.species.primaryColor);
      grad.addColorStop(0.7, this.species.primaryColor);
      grad.addColorStop(1, this.species.secondaryColor);
    }

    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle edge rim stroke
    ctx.strokeStyle = isBioluminescent ? (this.species.glowColor || '#00e5ff') : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  private drawTailFin(
    ctx: CanvasRenderingContext2D,
    tailJoint: { pos: Vector2D; angle: number; width: number },
    isBioluminescent: boolean
  ): void {
    ctx.save();
    ctx.translate(tailJoint.pos.x, tailJoint.pos.y);
    ctx.rotate(tailJoint.angle + Math.PI); // Pointing backwards

    const tailWiggle = Math.sin(this.swimPhase - 3.0) * 0.35;
    ctx.rotate(tailWiggle);

    const finLen = this.species.baseLength * this.scale * (this.species.finType === 'flowing' ? 0.95 : 0.45);
    const finHeight = this.species.baseLength * this.scale * (this.species.finType === 'flowing' ? 0.7 : 0.45);

    ctx.beginPath();
    ctx.moveTo(0, 0);

    if (this.species.finType === 'forked') {
      // Sleek forked tail (Neon Tetra, Trevally)
      ctx.quadraticCurveTo(finLen * 0.5, -finHeight * 0.9, finLen, -finHeight * 0.8);
      ctx.quadraticCurveTo(finLen * 0.65, 0, finLen, finHeight * 0.8);
      ctx.quadraticCurveTo(finLen * 0.5, finHeight * 0.9, 0, 0);
    } else if (this.species.finType === 'flowing') {
      // Luxurious billowing veil tail (Betta)
      const wave = Math.sin(this.finPhase * 1.5) * 12;
      ctx.bezierCurveTo(finLen * 0.4, -finHeight * 0.8, finLen * 0.7, -finHeight + wave, finLen, -finHeight * 0.5 + wave);
      ctx.bezierCurveTo(finLen * 1.2, wave, finLen * 0.9, finHeight * 0.7 + wave, finLen * 0.5, finHeight * 0.8);
      ctx.bezierCurveTo(finLen * 0.2, finHeight * 0.5, 0, 0, 0, 0);
    } else if (this.species.finType === 'triangular') {
      // Tang triangular tail
      ctx.lineTo(finLen, -finHeight * 0.7);
      ctx.lineTo(finLen * 0.9, 0);
      ctx.lineTo(finLen, finHeight * 0.7);
      ctx.closePath();
    } else {
      // Rounded fan tail (Clownfish)
      ctx.quadraticCurveTo(finLen * 0.6, -finHeight * 0.7, finLen, -finHeight * 0.4);
      ctx.quadraticCurveTo(finLen * 1.08, 0, finLen, finHeight * 0.4);
      ctx.quadraticCurveTo(finLen * 0.6, finHeight * 0.7, 0, 0);
    }

    const finGrad = ctx.createLinearGradient(0, 0, finLen, 0);
    if (this.species.id === 'blue-tang') {
      // Bright yellow tail on blue tang
      finGrad.addColorStop(0, '#135beb');
      finGrad.addColorStop(0.3, '#ffeb3b');
      finGrad.addColorStop(1, '#ffd600');
    } else if (isBioluminescent && this.species.glowColor) {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(1, this.species.glowColor);
    } else {
      finGrad.addColorStop(0, this.species.primaryColor);
      finGrad.addColorStop(1, this.species.secondaryColor);
    }

    ctx.fillStyle = finGrad;
    ctx.globalAlpha = 0.85;
    ctx.fill();

    // Tail fin rays
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  private drawDorsalAndAnalFins(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    if (joints.length < 7) return;

    // Dorsal Fin along spine indices 2 -> 7
    ctx.beginPath();
    const dStart = joints[2];
    const dMid = joints[4];
    const dEnd = joints[7];

    const dNorm = dMid.angle + Math.PI / 2;
    const dorsalHeight = this.species.baseLength * this.scale * (this.species.bodyShape === 'disc' ? 0.55 : 0.3);

    ctx.moveTo(dStart.pos.x, dStart.pos.y);
    ctx.quadraticCurveTo(
      dMid.pos.x + Math.cos(dNorm) * dorsalHeight,
      dMid.pos.y + Math.sin(dNorm) * dorsalHeight,
      dEnd.pos.x,
      dEnd.pos.y
    );
    ctx.closePath();

    ctx.fillStyle = isBioluminescent && this.species.glowColor ? this.species.glowColor : this.species.secondaryColor;
    ctx.globalAlpha = 0.78;
    ctx.fill();

    // Streamer trailing tip for Queen Angelfish
    if (this.species.id === 'queen-angelfish') {
      ctx.beginPath();
      ctx.moveTo(dEnd.pos.x, dEnd.pos.y);
      const streamerAngle = dEnd.angle + Math.PI * 0.9;
      ctx.quadraticCurveTo(
        dEnd.pos.x + Math.cos(streamerAngle) * 35,
        dEnd.pos.y + Math.sin(streamerAngle) * 35,
        dEnd.pos.x + Math.cos(streamerAngle) * 55,
        dEnd.pos.y + Math.sin(streamerAngle) * 55
      );
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  private drawPectoralFins(
    ctx: CanvasRenderingContext2D,
    joints: { pos: Vector2D; angle: number; width: number }[],
    inFront: boolean
  ): void {
    if (joints.length < 3) return;
    const joint = joints[1];
    ctx.save();
    ctx.translate(joint.pos.x, joint.pos.y);
    ctx.rotate(joint.angle);

    const flapAngle = Math.sin(this.finPhase) * 0.45;
    const finW = this.species.baseLength * this.scale * 0.28;
    const finH = finW * 0.7;

    const side = inFront ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(0, side * 4);
    ctx.quadraticCurveTo(finW * 0.7, side * (finH + flapAngle * 10), -finW * 0.5, side * (finH * 1.2));
    ctx.closePath();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fill();
    ctx.strokeStyle = this.species.secondaryColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  private drawPattern(
    ctx: CanvasRenderingContext2D,
    _left: Vector2D[],
    _right: Vector2D[],
    joints: { pos: Vector2D; angle: number; width: number }[],
    isBioluminescent: boolean
  ): void {
    ctx.save();

    switch (this.species.pattern) {
      case 'clown-stripes': {
        // 3 iconic curved white bands with black borders
        const stripeIndices = [2, 5, 8];
        for (const idx of stripeIndices) {
          if (idx >= joints.length) continue;
          const j = joints[idx];
          const halfH = j.width * 0.52;

          ctx.save();
          ctx.translate(j.pos.x, j.pos.y);
          ctx.rotate(j.angle + Math.PI / 2);

          // Black outline
          ctx.fillStyle = '#111111';
          ctx.beginPath();
          ctx.ellipse(0, 0, halfH + 1.5, 7.5 * this.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          // White band
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(0, 0, halfH, 5.5 * this.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
        break;
      }

      case 'tetra-glow': {
        // Iridescent electric cyan neon line running down spine
        ctx.beginPath();
        for (let i = 1; i < joints.length - 2; i++) {
          const j = joints[i];
          if (i === 1) ctx.moveTo(j.pos.x, j.pos.y);
          else ctx.lineTo(j.pos.x, j.pos.y);
        }
        ctx.strokeStyle = '#00f5ff';
        ctx.lineWidth = 3.5 * this.scale;
        ctx.lineCap = 'round';
        if (isBioluminescent) {
          ctx.shadowColor = '#00f5ff';
          ctx.shadowBlur = 12;
        }
        ctx.stroke();

        // Crimson belly patch on rear half
        ctx.beginPath();
        for (let i = 4; i < joints.length - 1; i++) {
          const j = joints[i];
          const bellyY = j.pos.y + Math.sin(j.angle - Math.PI / 2) * (j.width * 0.3);
          const bellyX = j.pos.x + Math.cos(j.angle - Math.PI / 2) * (j.width * 0.3);
          if (i === 4) ctx.moveTo(bellyX, bellyY);
          else ctx.lineTo(bellyX, bellyY);
        }
        ctx.strokeStyle = '#ff1744';
        ctx.lineWidth = 3.0 * this.scale;
        ctx.stroke();
        break;
      }

      case 'tang-palette': {
        // Black curved artist's palette mark
        if (joints.length >= 6) {
          ctx.beginPath();
          const j2 = joints[2];
          const j4 = joints[4];
          const j6 = joints[6];
          ctx.moveTo(j2.pos.x, j2.pos.y - 6);
          ctx.quadraticCurveTo(j4.pos.x, j4.pos.y + 8, j6.pos.x, j6.pos.y - 4);
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 6 * this.scale;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        break;
      }

      case 'gramma-split': {
        // Magenta / Yellow two-tone gradient mask
        // Already naturally handled by linear gradient interpolation!
        break;
      }

      case 'discus-bands': {
        // Subtle vertical turquoise striation bands
        for (let i = 2; i < joints.length - 2; i += 2) {
          const j = joints[i];
          ctx.beginPath();
          const norm = j.angle + Math.PI / 2;
          ctx.moveTo(j.pos.x + Math.cos(norm) * (j.width * 0.4), j.pos.y + Math.sin(norm) * (j.width * 0.4));
          ctx.lineTo(j.pos.x - Math.cos(norm) * (j.width * 0.4), j.pos.y - Math.sin(norm) * (j.width * 0.4));
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        break;
      }

      case 'mandarin-swirls': {
        // Intricate turquoise undulating waves
        for (let i = 1; i < joints.length - 2; i++) {
          const j = joints[i];
          const r = j.width * 0.4;
          ctx.beginPath();
          ctx.arc(j.pos.x, j.pos.y, r, 0, Math.PI * 1.2);
          ctx.strokeStyle = '#2979ff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        break;
      }
    }

    ctx.restore();
  }

  private drawHeadDetails(ctx: CanvasRenderingContext2D, head: { pos: Vector2D; angle: number; width: number }): void {
    const eyeDist = head.width * 0.28;
    const eyeRadius = 3.2 * this.scale;

    // Normal direction to side of head
    const eyeNorm = head.angle + Math.PI / 2;
    const eyeX = head.pos.x + Math.cos(head.angle) * 3 + Math.cos(eyeNorm) * eyeDist;
    const eyeY = head.pos.y + Math.sin(head.angle) * 3 + Math.sin(eyeNorm) * eyeDist;

    // Eye Sclera (White)
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Iris (Species specific color)
    ctx.beginPath();
    ctx.arc(eyeX + Math.cos(head.angle) * 0.6, eyeY + Math.sin(head.angle) * 0.6, eyeRadius * 0.65, 0, Math.PI * 2);
    ctx.fillStyle = this.species.id === 'discus' ? '#d50000' : '#111111';
    ctx.fill();

    // Specular Highlight (Lifelike glossy gleam)
    ctx.beginPath();
    ctx.arc(eyeX - 0.7, eyeY - 0.7, eyeRadius * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Subtle gill curve
    const gillX = head.pos.x - Math.cos(head.angle) * 4;
    const gillY = head.pos.y - Math.sin(head.angle) * 4;
    ctx.beginPath();
    ctx.arc(gillX, gillY, head.width * 0.35, head.angle + 0.6, head.angle + 2.2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  private drawSelectionAura(ctx: CanvasRenderingContext2D): void {
    const head = this.spine.joints[0].pos;
    const tail = this.spine.joints[this.spine.joints.length - 1].pos;
    const midX = (head.x + tail.x) * 0.5;
    const midY = (head.y + tail.y) * 0.5;
    const r = (this.species.baseLength * this.scale) * 0.68;

    ctx.save();
    ctx.beginPath();
    ctx.arc(midX, midY, r + Math.sin(this.swimPhase * 2) * 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();

    // Focus ring reticle corners
    const corner = 10;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(midX - r, midY - r + corner);
    ctx.lineTo(midX - r, midY - r);
    ctx.lineTo(midX - r + corner, midY - r);

    ctx.moveTo(midX + r - corner, midY - r);
    ctx.lineTo(midX + r, midY - r);
    ctx.lineTo(midX + r, midY - r + corner);

    ctx.moveTo(midX - r, midY + r - corner);
    ctx.lineTo(midX - r, midY + r);
    ctx.lineTo(midX - r + corner, midY + r);

    ctx.moveTo(midX + r - corner, midY + r);
    ctx.lineTo(midX + r, midY + r);
    ctx.lineTo(midX + r, midY + r - corner);
    ctx.stroke();

    ctx.restore();
  }

  private drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y - (2.0 - this.heartTimer) * 15);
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
