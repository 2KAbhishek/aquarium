import { BubbleParticle, AmbientFloatingParticle } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class BubbleManager {
  public bubbles: BubbleParticle[] = [];
  public particles: AmbientFloatingParticle[] = [];
  public airstonePositions: number[] = [0.21, 0.78]; // Nestled behind rock formations
  private spawnTimer: number = 0;

  // Pre-rendered offscreen sprites (eliminates dozens of per-frame radial gradients -> huge FPS win!)
  private bubbleSprite: HTMLCanvasElement;
  private bioBubbleSprite: HTMLCanvasElement;
  private moteSprite: HTMLCanvasElement;

  constructor(tankWidth: number, tankHeight: number) {
    this.bubbleSprite = this.createBubbleSprite(false);
    this.bioBubbleSprite = this.createBubbleSprite(true);
    this.moteSprite = this.createMoteSprite();

    // Initialize rich pool of 130 ambient drifting marine-snow motes across depths
    this.initParticles(tankWidth, tankHeight);
  }

  private initParticles(tankWidth: number, tankHeight: number): void {
    this.particles = [];
    for (let i = 0; i < 130; i++) {
      const depth = 0.25 + Math.random() * 0.75;
      this.particles.push({
        x: Math.random() * Math.max(1, tankWidth),
        y: Math.random() * Math.max(1, tankHeight),
        vx: (Math.random() - 0.5) * 0.14 * depth,
        vy: (-0.04 + Math.random() * 0.12) * depth,
        size: (0.7 + Math.random() * 1.9) * (0.55 + depth * 0.65),
        alpha: (0.1 + Math.random() * 0.32) * depth,
        hue: 175 + Math.random() * 40,
        depth,
        twinklePhase: Math.random() * Math.PI * 2
      });
    }
  }

  private createBubbleSprite(isBio: boolean): HTMLCanvasElement {
    const s = 48;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const cx = s / 2;
    const cy = s / 2;
    const r = s * 0.42;

    // Soft translucent glass interior
    const bodyGrad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.3, r * 0.08, cx, cy, r);
    if (isBio) {
      bodyGrad.addColorStop(0, 'rgba(200, 255, 250, 0.55)');
      bodyGrad.addColorStop(0.55, 'rgba(90, 225, 235, 0.12)');
      bodyGrad.addColorStop(0.88, 'rgba(90, 225, 235, 0.34)');
      bodyGrad.addColorStop(1, 'rgba(130, 240, 255, 0.52)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      bodyGrad.addColorStop(0.55, 'rgba(220, 245, 255, 0.07)');
      bodyGrad.addColorStop(0.88, 'rgba(230, 248, 255, 0.28)');
      bodyGrad.addColorStop(1, 'rgba(255, 255, 255, 0.48)');
    }
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp lower bounce light (real refraction inside air bubbles!)
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.12, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
    ctx.strokeStyle = isBio ? 'rgba(160, 255, 248, 0.32)' : 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Pearlescent upper-left specular glint
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.34, cy - r * 0.36, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();

    return c;
  }

  private createMoteSprite(): HTMLCanvasElement {
    const s = 16;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0.5, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.45, 'rgba(220, 245, 255, 0.35)');
    grad.addColorStop(1, 'rgba(220, 245, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    return c;
  }

  public setAirstones(positions: number[]): void {
    this.airstonePositions = positions;
  }

  public spawnBubble(x: number, y: number, minRadius = 1.4, maxRadius = 4.6, layer = 1): void {
    if (this.bubbles.length > 180) return;
    const r = minRadius + Math.pow(Math.random(), 1.6) * (maxRadius - minRadius); // mostly fine realistic microbubbles!
    this.bubbles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -(0.75 + (r / maxRadius) * 1.45 + Math.random() * 0.4),
      radius: r,
      wobbleSpeed: 2.2 + Math.random() * 2.6,
      wobblePhase: Math.random() * Math.PI * 2,
      alpha: (layer === 0 ? 0.4 : 0.65) + Math.random() * 0.28,
      popped: false,
      layer
    });
  }

  public update(
    delta: number,
    tankWidth: number,
    tankHeight: number,
    surfaceY: number,
    bubbleDensity: number = 0.8,
    currentStrength: number = 0.85,
    getSandY?: (x: number) => number
  ): void {
    // Organic irregular bursts from submerged ceramic airstones
    if (bubbleDensity > 0.02) {
      this.spawnTimer += delta * bubbleDensity;
      if (this.spawnTimer > 0.075) {
        this.spawnTimer = 0;
        for (const stonePercent of this.airstonePositions) {
          if (Math.random() > 0.32) {
            const stoneX = tankWidth * stonePercent + (Math.random() - 0.5) * 26;
            const stoneY = (getSandY ? getSandY(stoneX) : tankHeight - 62) - 8;
            this.spawnBubble(stoneX, stoneY, 1.2, 4.8, Math.random() < 0.4 ? 0 : 1);
            // Occasional tiny trailing microbubble
            if (Math.random() < 0.45) {
              this.spawnBubble(stoneX + (Math.random() - 0.5) * 10, stoneY, 0.9, 2.2, 0);
            }
          }
        }
      }
    }

    const driftRight = currentStrength * 0.22;

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.wobblePhase += delta * b.wobbleSpeed;
      const wobbleX = Math.sin(b.wobblePhase) * (0.45 + b.radius * 0.08);
      // Plume gradually widens as bubbles rise
      const riseProgress = Math.max(0, Math.min(1, (tankHeight - b.y) / Math.max(1, tankHeight - surfaceY)));
      const lateralCurrent = driftRight * (0.4 + riseProgress * 1.15);

      b.x += (b.vx + wobbleX + lateralCurrent) * delta * 50;
      b.y += b.vy * delta * 50;

      if (b.y <= surfaceY + 4) {
        if (Math.random() < 0.08) {
          soundManager.playBubblePop();
        }
        this.bubbles.splice(i, 1);
      } else if (b.x < -30 || b.x > tankWidth + 30) {
        this.bubbles.splice(i, 1);
      }
    }

    // Update ambient floating marine snow
    for (const p of this.particles) {
      p.twinklePhase += delta * 1.8;
      p.x += (p.vx + driftRight * 0.32 * p.depth) * delta * 50;
      p.y += (p.vy + Math.sin(p.twinklePhase * 0.5) * 0.04) * delta * 50;

      if (p.y < surfaceY + 4) p.y = tankHeight - 48;
      if (p.y > tankHeight - 36) p.y = surfaceY + 8;
      if (p.x < -10) p.x = tankWidth + 10;
      if (p.x > tankWidth + 10) p.x = -10;
    }
  }

  public drawMotes(
    ctx: CanvasRenderingContext2D,
    density: number = 0.85,
    isBioluminescent: boolean = false
  ): void {
    if (density <= 0.02) return;
    const count = Math.min(this.particles.length, Math.floor(this.particles.length * Math.min(1, density * 0.65 + 0.15)));

    ctx.save();
    if (isBioluminescent) {
      ctx.globalCompositeOperation = 'screen';
    }
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      const twinkle = 0.65 + Math.sin(p.twinklePhase) * 0.35;
      ctx.globalAlpha = Math.min(0.85, p.alpha * twinkle * (isBioluminescent ? 1.55 : 0.88) * Math.min(1.4, density));
      const d = p.size * 3.8;
      ctx.drawImage(this.moteSprite, p.x - d * 0.5, p.y - d * 0.5, d, d);
    }
    ctx.restore();
  }

  public drawBubbles(ctx: CanvasRenderingContext2D, layer: number, isBioluminescent: boolean = false): void {
    const sprite = isBioluminescent ? this.bioBubbleSprite : this.bubbleSprite;
    ctx.save();
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      if (b.layer !== layer) continue;
      const d = b.radius * 2.4;
      ctx.globalAlpha = b.alpha;
      ctx.drawImage(sprite, b.x - d * 0.5, b.y - d * 0.5, d, d);
    }
    ctx.restore();
  }

  // Backward-compatible combined draw if anything calls it
  public draw(ctx: CanvasRenderingContext2D, isBioluminescent: boolean = false): void {
    this.drawMotes(ctx, 1.0, isBioluminescent);
    this.drawBubbles(ctx, 0, isBioluminescent);
    this.drawBubbles(ctx, 1, isBioluminescent);
  }
}
