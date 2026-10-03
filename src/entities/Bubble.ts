import { BubbleParticle, AmbientFloatingParticle } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class BubbleManager {
  public bubbles: BubbleParticle[] = [];
  public particles: AmbientFloatingParticle[] = [];
  public airstonePositions: number[] = [0.25, 0.75]; // % along tank width
  private spawnTimer: number = 0;

  constructor(tankWidth: number, tankHeight: number) {
    // Initialize 60 ambient drifting particulates
    for (let i = 0; i < 60; i++) {
      this.particles.push({
        x: Math.random() * tankWidth,
        y: Math.random() * tankHeight,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.1 - Math.random() * 0.2,
        size: 1.0 + Math.random() * 2.0,
        alpha: 0.15 + Math.random() * 0.35,
        hue: 180 + Math.random() * 40
      });
    }
  }

  public spawnBubble(x: number, y: number, minRadius = 2, maxRadius = 6): void {
    this.bubbles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -(1.2 + Math.random() * 2.0),
      radius: minRadius + Math.random() * (maxRadius - minRadius),
      wobbleSpeed: 2.0 + Math.random() * 3.0,
      wobblePhase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.4,
      popped: false
    });
  }

  public update(delta: number, tankWidth: number, tankHeight: number, bubbleDensity: number = 1.0): void {
    // Continuously spawn bubbles from bottom airstones
    this.spawnTimer += delta * bubbleDensity;
    if (this.spawnTimer > 0.08) {
      this.spawnTimer = 0;
      for (const stonePercent of this.airstonePositions) {
        if (Math.random() > 0.3) {
          const stoneX = tankWidth * stonePercent + (Math.random() - 0.5) * 24;
          const stoneY = tankHeight - 40;
          this.spawnBubble(stoneX, stoneY, 2, 6.5);
        }
      }
    }

    const waterSurface = 65;

    // Update bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.wobblePhase += delta * b.wobbleSpeed;
      const wobbleX = Math.sin(b.wobblePhase) * 0.7;

      b.x += (b.vx + wobbleX) * delta * 50;
      b.y += b.vy * delta * 50;

      // Burst at surface
      if (b.y <= waterSurface) {
        if (Math.random() < 0.15) {
          soundManager.playBubblePop();
        }
        this.bubbles.splice(i, 1);
      }
    }

    // Update ambient floating particulates
    for (const p of this.particles) {
      p.x += p.vx * delta * 50;
      p.y += p.vy * delta * 50;

      if (p.y < 50) p.y = tankHeight - 40;
      if (p.x < 0) p.x = tankWidth;
      if (p.x > tankWidth) p.x = 0;
    }
  }

  public draw(ctx: CanvasRenderingContext2D, isBioluminescent: boolean = false): void {
    ctx.save();

    // 1. Ambient plankton / motes
    for (const p of this.particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = isBioluminescent
        ? `hsla(${p.hue}, 100%, 75%, ${p.alpha * 1.5})`
        : `rgba(255, 255, 255, ${p.alpha * 0.5})`;
      ctx.fill();
    }

    // 2. Rising Bubbles
    for (const b of this.bubbles) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);

      // Bubble rim stroke
      ctx.strokeStyle = isBioluminescent ? 'rgba(0, 245, 255, 0.75)' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Bubble gradient fill
      const grad = ctx.createRadialGradient(
        b.x - b.radius * 0.35,
        b.y - b.radius * 0.35,
        0.5,
        b.x,
        b.y,
        b.radius
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
      grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.15)');
      grad.addColorStop(1, 'rgba(180, 230, 255, 0.05)');

      ctx.fillStyle = grad;
      ctx.fill();

      // Specular Highlight
      ctx.beginPath();
      ctx.arc(b.x - b.radius * 0.35, b.y - b.radius * 0.35, b.radius * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }
}
