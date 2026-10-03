import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class SeaTurtle {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public turnScaleX: number = 1;
  public pitch: number = 0;
  public scale: number = 1.0;
  public depthLayer: number = 1;

  public age: number = 0;
  public hunger: number = 90;
  public mood: FishMood = 'happy';

  // Swimming flipper kinematics
  public strokePhase: number = Math.random() * Math.PI * 2;
  public strokeSpeed: number = 1.6;
  public breathTimer: number = 15 + Math.random() * 20; // Time until surfacing

  public heartTimer: number = 0;
  public turnLockTimer: number = 0;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number }
  ) {
    this.id = options?.id || 'turtle_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = options?.name || 'Crush (Sea Turtle)';
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;

    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(this.facing * 0.8, 0);
  }

  public update(delta: number, w: number, h: number, foods?: FoodPellet[]): void {
    this.age += delta;
    this.hunger = Math.max(0, this.hunger - delta * 0.15);
    this.strokePhase += delta * this.strokeSpeed;
    const flapPower = Math.max(0, Math.sin(this.strokePhase));

    // Food seeking & eating
    if (foods && foods.length > 0) {
      let closestFood: FoodPellet | null = null;
      let minDist = 160 * this.scale;
      for (const food of foods) {
        if (!food.eaten) {
          const d = Math.hypot(food.x - this.pos.x, food.y - this.pos.y);
          if (d < minDist) {
            minDist = d;
            closestFood = food;
          }
        }
      }

      if (closestFood) {
        const dx = closestFood.x - this.pos.x;
        const dy = closestFood.y - this.pos.y;
        this.vel.x += Math.sign(dx) * 0.035 * delta * 60;
        this.vel.y += Math.sign(dy) * 0.025 * delta * 60;
        if (minDist < 32 * this.scale) {
          closestFood.eaten = true;
          this.eatFood();
        }
      }
    }

    // Propulsion impulse during downstroke (gentle & rhythmic for an ancient sea turtle)
    this.vel.x += this.facing * flapPower * 0.025 * delta * 60;
    this.vel.mult(0.975);

    // Surfacing behavior to breathe air
    this.breathTimer -= delta;
    if (this.breathTimer <= 0) {
      // Gentle ascent toward surface
      this.vel.y += -0.025 * delta * 60;
      if (this.pos.y <= 75) {
        // Reached surface! Take breath
        soundManager.playBubblePop();
        this.breathTimer = 30 + Math.random() * 30;
        this.mood = 'happy';
      }
    } else {
      // Gentle depth hover
      if (this.pos.y < 120) this.vel.y += 0.02;
      if (this.pos.y > h - 140) this.vel.y -= 0.03;
    }

    // Boundaries & Guidance
    const pad = 110 * this.scale;
    if (this.pos.x < pad) {
      this.targetFacing = 1;
      this.vel.x += 0.05 * delta * 60;
    } else if (this.pos.x > w - pad) {
      this.targetFacing = -1;
      this.vel.x -= 0.05 * delta * 60;
    }

    // Strict speed cap for serene, ancient turtle gliding
    this.vel.limit(1.25);

    this.pos.add(this.vel);

    if (this.turnLockTimer > 0) this.turnLockTimer -= delta;

    // Hard boundary clamping & deflection
    const minX = 65 * this.scale;
    const maxX = w - minX;
    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.max(0.3, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = 1;
      this.turnLockTimer = 1.0;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.max(0.3, Math.abs(this.vel.x) * 0.6);
      this.targetFacing = -1;
      this.turnLockTimer = 1.0;
    }

    if (this.pos.y < 70) {
      this.pos.y = 70;
      this.vel.y = Math.abs(this.vel.y) * 0.5 + 0.1;
    } else if (this.pos.y > h - 110) {
      this.pos.y = h - 110;
      this.vel.y = -Math.abs(this.vel.y) * 0.5 - 0.1;
    }

    // Facing & 3D Turning with hysteresis & turn commitment (prevents direction jitter)
    if (this.turnLockTimer <= 0) {
      if (this.vel.x > 0.25 && this.targetFacing !== 1) {
        this.targetFacing = 1;
        this.turnLockTimer = 0.8;
      } else if (this.vel.x < -0.25 && this.targetFacing !== -1) {
        this.targetFacing = -1;
        this.turnLockTimer = 0.8;
      }
    }

    const turnSpeed = 4.0;
    if (this.turnScaleX !== this.targetFacing) {
      if (this.turnScaleX < this.targetFacing) {
        this.turnScaleX = Math.min(this.targetFacing, this.turnScaleX + delta * turnSpeed);
      } else {
        this.turnScaleX = Math.max(this.targetFacing, this.turnScaleX - delta * turnSpeed);
      }
    }
    this.facing = this.turnScaleX >= 0 ? 1 : -1;

    // Pitch
    const rawPitch = Math.atan2(this.vel.y, Math.abs(this.vel.x) + 0.001);
    this.pitch = Math.max(-0.35, Math.min(0.35, rawPitch * 0.65));

    if (this.heartTimer > 0) this.heartTimer -= delta;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    const r = 50 * this.scale + tolerance;
    return Math.hypot(x - this.pos.x, y - this.pos.y) <= r;
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, tankHeight: number): void {
    const sandFloor = tankHeight - 45;
    const distToFloor = sandFloor - this.pos.y;
    if (distToFloor < 0) return;

    const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
    const shadowAlpha = 0.38 * heightFactor;
    const shadowW = 65 * this.scale * (0.6 + heightFactor * 0.4);
    const shadowH = shadowW * 0.35;

    ctx.save();
    ctx.translate(this.pos.x, sandFloor + 12);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, shadowW);
    grad.addColorStop(0, `rgba(10, 20, 30, ${shadowAlpha})`);
    grad.addColorStop(0.5, `rgba(10, 20, 30, ${shadowAlpha * 0.5})`);
    grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    ctx.save();
    ctx.translate(this.pos.x, this.pos.y);

    const effectivePitch = this.pitch * (this.targetFacing >= 0 ? 1 : -1);
    ctx.rotate(effectivePitch);

    const scaleFactorX = Math.abs(this.turnScaleX) < 0.08 ? 0.08 : this.turnScaleX;
    ctx.scale(scaleFactorX * this.scale, this.scale);

    const flipperAngle = Math.sin(this.strokePhase) * 0.55;

    // 1. Back Rear Flipper
    ctx.save();
    ctx.translate(-35, 12);
    ctx.rotate(0.3 + flipperAngle * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1b5e20';
    ctx.fill();
    ctx.restore();

    // 2. Back Fore Flipper
    ctx.save();
    ctx.translate(14, 4);
    ctx.rotate(flipperAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(15, 30, 25, 45, 10, 52);
    ctx.bezierCurveTo(-5, 45, -5, 20, 0, 0);
    ctx.fillStyle = '#1b5e20';
    ctx.fill();
    ctx.restore();

    // 3. Tail
    ctx.beginPath();
    ctx.moveTo(-40, 2);
    ctx.lineTo(-50, 4);
    ctx.lineTo(-40, 6);
    ctx.closePath();
    ctx.fillStyle = '#2e7d32';
    ctx.fill();

    // 4. Carapace Shell (Domed Oval with Scute Plates)
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 26, 0, 0, Math.PI * 2);
    const shellGrad = ctx.createRadialGradient(-6, -6, 4, 0, 0, 42);
    shellGrad.addColorStop(0, '#689f38');
    shellGrad.addColorStop(0.45, '#33691e');
    shellGrad.addColorStop(0.85, '#1b5e20');
    shellGrad.addColorStop(1, '#0d3311');
    ctx.fillStyle = shellGrad;
    ctx.fill();

    // Carapace Rim Border
    ctx.strokeStyle = '#cddc39';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Central Vertebral Scutes & Costal Ribs
    const scuteCenters = [-24, -12, 0, 12, 24];
    for (const cx of scuteCenters) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3;
        const r = 7.5;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * (r * 0.75);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(230, 255, 160, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Subtle radiating sunburst streak in scute center
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 235, 120, 0.45)';
      ctx.fill();
      ctx.restore();

      // Lateral Costal Scute ribs radiating outward
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, side * 5.5);
        ctx.quadraticCurveTo(cx - 3, side * 15, cx - 6, side * 24);
        ctx.strokeStyle = 'rgba(220, 245, 150, 0.35)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // 5. Textured Head & Neck
    ctx.beginPath();
    ctx.moveTo(35, 4);
    ctx.quadraticCurveTo(48, -4, 58, 2);
    ctx.quadraticCurveTo(62, 8, 54, 14);
    ctx.quadraticCurveTo(42, 16, 32, 10);
    ctx.closePath();
    ctx.fillStyle = '#2e7d32';
    ctx.fill();

    // Cranial scales on head
    ctx.fillStyle = 'rgba(205, 220, 57, 0.5)';
    ctx.beginPath();
    ctx.arc(42, 4, 1.8, 0, Math.PI * 2);
    ctx.arc(47, 0, 1.5, 0, Math.PI * 2);
    ctx.arc(38, 9, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.beginPath();
    ctx.arc(52, 4, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(51.3, 3.3, 0.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 6. Front Fore Flipper (Paddling Wing)
    ctx.save();
    ctx.translate(16, 10);
    ctx.rotate(flipperAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(20, 35, 30, 52, 12, 60);
    ctx.bezierCurveTo(-6, 52, -8, 24, 0, 0);
    ctx.fillStyle = '#2e7d32';
    ctx.fill();
    ctx.strokeStyle = '#dce775';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Mottled reptilian scales on paddling foreflipper
    ctx.fillStyle = 'rgba(205, 220, 57, 0.45)';
    const flipperScales = [
      { x: 10, y: 18, r: 2.2 },
      { x: 16, y: 30, r: 2.0 },
      { x: 20, y: 42, r: 1.8 },
      { x: 6, y: 36, r: 1.6 },
      { x: 4, y: 22, r: 2.0 },
    ];
    for (const sc of flipperScales) {
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Front Rear Flipper
    ctx.save();
    ctx.translate(-30, 16);
    ctx.rotate(0.2 - flipperAngle * 0.3);
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2e7d32';
    ctx.fill();
    ctx.restore();

    // Selection ring
    if (isSelected) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.0;
      ctx.lineDashOffset = -performance.now() * 0.012;
      ctx.setLineDash([7, 5]);
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
