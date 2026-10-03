import { FoodPellet } from '../types.ts';

export class FoodManager {
  public foods: FoodPellet[] = [];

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

  public update(delta: number, tankHeight: number): void {
    const sandFloor = tankHeight - 35;

    for (let i = this.foods.length - 1; i >= 0; i--) {
      const f = this.foods[i];

      if (f.eaten) {
        this.foods.splice(i, 1);
        continue;
      }

      // Sinking physics with gentle sinusoidal drift
      f.wobblePhase += delta * 3.5;
      const lateralDrift = Math.sin(f.wobblePhase) * 0.45;

      f.x += (f.vx + lateralDrift) * delta * 50;
      f.y += f.vy * delta * 50;

      // Water drag
      f.vx *= 0.98;

      // Bottom rest and slow dissolving
      if (f.y >= sandFloor) {
        f.y = sandFloor;
        f.vy = 0;
        f.vx = 0;
        f.radius -= delta * 0.4;
        if (f.radius <= 0.5) {
          this.foods.splice(i, 1);
        }
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const f of this.foods) {
      if (f.eaten) continue;

      ctx.beginPath();
      if (f.type === 'flake') {
        // Flake is an organic irregular oval
        ctx.ellipse(f.x, f.y, f.radius * 1.3, f.radius * 0.8, f.wobblePhase, 0, Math.PI * 2);
      } else {
        // Round sinking pellet
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      }

      ctx.fillStyle = f.color;
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 3;
      ctx.fill();
    }
    ctx.restore();
  }
}
