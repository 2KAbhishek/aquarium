import { FoodPellet, FoodCrumbParticle } from '../types.ts';

export class FoodManager {
  public foods: FoodPellet[] = [];
  public crumbs: FoodCrumbParticle[] = [];

  public dropFood(x: number, y: number, count: number = 3): void {
    const foodColors = ['#ffab40', '#ff6d00', '#d84315', '#ffd54f', '#aed581'];

    for (let i = 0; i < count; i++) {
      const offsetX = (Math.random() - 0.5) * 28;
      const offsetY = (Math.random() - 0.5) * 12;
      const isPellet = Math.random() > 0.5;

      this.foods.push({
        id: 'food_' + Math.random().toString(36).substring(2, 9),
        x: x + offsetX,
        y: y + offsetY,
        vx: (Math.random() - 0.5) * 0.8,
        vy: 0.5 + Math.random() * 0.8,
        radius: isPellet ? 2.5 + Math.random() * 1.5 : 3.5 + Math.random() * 2,
        color: foodColors[Math.floor(Math.random() * foodColors.length)],
        eaten: false,
        type: isPellet ? 'pellet' : 'flake',
        wobblePhase: Math.random() * Math.PI * 2
      });
    }
  }

  public spawnCrumbs(x: number, y: number, color: string = '#ffd54f'): void {
    for (let i = 0; i < 5; i++) {
      this.crumbs.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.2 + Math.random() * 0.4,
        radius: 1.0 + Math.random() * 1.2,
        color,
        alpha: 0.85,
        life: 1.0
      });
    }
  }

  public update(
    delta: number,
    tankHeight: number,
    currentStrength: number = 0.85,
    getSandY?: (x: number) => number,
    rocks?: { x: number; topY: number; baseY: number; rx: number; isBack: boolean }[]
  ): void {
    // 1. Sinking food
    for (let i = this.foods.length - 1; i >= 0; i--) {
      const f = this.foods[i];

      if (f.eaten) {
        this.spawnCrumbs(f.x, f.y, f.color);
        this.foods.splice(i, 1);
        continue;
      }

      const sandFloor = (getSandY ? getSandY(f.x) : tankHeight - 58) + 2;
      f.wobblePhase += delta * 3.0;
      const lateralDrift = Math.sin(f.wobblePhase) * 0.35 + currentStrength * 0.14;

      f.x += (f.vx + lateralDrift) * delta * 45;
      f.y += f.vy * delta * 42;
      f.vx *= 0.98;

      // Gently deflect falling pellets off curved boulder tops so food rolls down beside stones
      if (rocks && f.vy > 0) {
        for (let rIdx = 0; rIdx < rocks.length; rIdx++) {
          const rock = rocks[rIdx];
          if (rock.isBack) continue;
          const dx = f.x - rock.x;
          if (Math.abs(dx) >= rock.rx * 0.92) continue;
          const domeFrac = dx / (rock.rx * 0.92);
          const surfaceY = rock.topY + domeFrac * domeFrac * (rock.baseY - rock.topY) * 0.65;
          if (f.y >= surfaceY && f.y < rock.baseY - 4) {
            const slideDir = dx >= 0 ? 1 : -1;
            f.y = surfaceY;
            f.vx += slideDir * 0.55 * delta * 18;
            break;
          }
        }
      }

      if (f.y >= sandFloor) {
        f.y = sandFloor;
        f.vy = 0;
        f.vx = 0;
        f.radius -= delta * 0.3;
        if (f.radius <= 0.5) {
          this.foods.splice(i, 1);
        }
      }
    }

    // 2. Dispersing crumbs
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i];
      c.life -= delta * 0.8;
      c.alpha = Math.max(0, c.life);
      c.x += c.vx * delta * 50;
      c.y += c.vy * delta * 50;

      if (c.life <= 0) {
        this.crumbs.splice(i, 1);
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Draw food pellets and flakes
    for (const f of this.foods) {
      if (f.eaten) continue;

      ctx.beginPath();
      if (f.type === 'flake') {
        ctx.ellipse(f.x, f.y, f.radius * 1.3, f.radius * 0.8, f.wobblePhase, 0, Math.PI * 2);
      } else {
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      }

      ctx.fillStyle = f.color;
      ctx.fill();
    }

    // Draw floating crumbs
    for (const c of this.crumbs) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = c.alpha;
      ctx.fill();
    }

    ctx.restore();
  }
}
