import { Vector2D } from '../physics/Vector2D.ts';
import { FoodPellet } from '../types.ts';

/**
 * Renders an animated floating heart rising above an entity when loved or fed.
 */
export function drawFloatingHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heartTimer: number,
  scale: number = 1.0
): void {
  if (heartTimer <= 0) return;
  ctx.save();
  ctx.translate(x, y - (2.0 - heartTimer) * 14);
  const alpha = Math.min(1, heartTimer);
  ctx.globalAlpha = alpha;

  ctx.fillStyle = '#ff4081';
  ctx.beginPath();
  const s = 0.85 * scale;
  ctx.scale(s, s);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-10, -10, -15, 5, 0, 15);
  ctx.bezierCurveTo(15, 5, 10, -10, 0, 0);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders an animated high-tech glowing cyan dashed selection reticle around an entity.
 */
export function drawSelectionReticle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 2.0;
  ctx.lineDashOffset = -performance.now() * 0.012;
  ctx.setLineDash([7, 5]);
  ctx.shadowColor = '#00f0ff';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.restore();
}

/**
 * Checks if a 2D point (e.g. mouse or touch) falls within an entity's circular bounding radius.
 */
export function isPointInRadius(
  px: number,
  py: number,
  cx: number,
  cy: number,
  radius: number,
  tolerance: number = 0
): boolean {
  return Math.hypot(px - cx, py - cy) <= radius + tolerance;
}

/**
 * Swimming creature food-seeking & eating behavior.
 * Finds the nearest uneaten pellet, steers velocity toward it, and triggers onEat when reached.
 */
export function seekAndEatFood(
  pos: Vector2D,
  vel: Vector2D,
  foods: FoodPellet[] | undefined,
  senseDist: number,
  eatDist: number,
  delta: number,
  steerX: number,
  steerY: number,
  onEat: () => void
): boolean {
  if (!foods || foods.length === 0) return false;

  let closestFood: FoodPellet | null = null;
  let minDist = senseDist;

  for (let i = 0; i < foods.length; i++) {
    const food = foods[i];
    if (!food.eaten) {
      const d = Math.hypot(food.x - pos.x, food.y - pos.y);
      if (d < minDist) {
        minDist = d;
        closestFood = food;
      }
    }
  }

  if (closestFood) {
    const dx = closestFood.x - pos.x;
    const dy = closestFood.y - pos.y;
    vel.x += Math.sign(dx) * steerX * delta * 60;
    vel.y += Math.sign(dy) * steerY * delta * 60;

    if (minDist < eatDist) {
      closestFood.eaten = true;
      onEat();
      return true;
    }
  }

  return false;
}

/**
 * Bottom-scavenger ground food-seeking & eating behavior (e.g. crabs and shrimps on the sand floor).
 */
export function seekAndEatGroundFood(
  pos: Vector2D,
  vel: Vector2D,
  foods: FoodPellet[],
  sandTop: number,
  senseDist: number,
  eatDist: number,
  walkSpeed: number,
  onEat: () => void
): { isSeeking: boolean; targetFacing: number } {
  let targetFood: FoodPellet | null = null;
  let minDist = senseDist;

  for (let i = 0; i < foods.length; i++) {
    const food = foods[i];
    if (!food.eaten && food.y >= sandTop - 15) {
      const d = Math.abs(food.x - pos.x);
      if (d < minDist) {
        minDist = d;
        targetFood = food;
      }
    }
  }

  if (targetFood) {
    const dir = targetFood.x > pos.x ? 1 : -1;
    vel.x = dir * walkSpeed;

    if (Math.abs(targetFood.x - pos.x) < eatDist) {
      targetFood.eaten = true;
      onEat();
    }
    return { isSeeking: true, targetFacing: dir };
  }

  return { isSeeking: false, targetFacing: 0 };
}

/**
 * Hard boundary deflection & clamping along the horizontal axis.
 */
export function clampBoundaryX(
  pos: Vector2D,
  vel: Vector2D,
  w: number,
  margin: number,
  bounceSpeed: number,
  setLock: (timer: number) => void,
  lockDuration: number = 0.8
): number {
  if (pos.x < margin) {
    pos.x = margin;
    vel.x = Math.max(bounceSpeed, Math.abs(vel.x) * 0.6);
    setLock(lockDuration);
    return 1;
  } else if (pos.x > w - margin) {
    pos.x = w - margin;
    vel.x = -Math.max(bounceSpeed, Math.abs(vel.x) * 0.6);
    setLock(lockDuration);
    return -1;
  }
  return 0;
}

/**
 * Smooth 3D turning animation scale transition with direction commit.
 */
export function update3DTurning(
  currentScaleX: number,
  targetFacing: number,
  delta: number,
  turnSpeed: number = 4.0
): { turnScaleX: number; facing: number } {
  let newScaleX = currentScaleX;
  if (newScaleX !== targetFacing) {
    if (newScaleX < targetFacing) {
      newScaleX = Math.min(targetFacing, newScaleX + delta * turnSpeed);
    } else {
      newScaleX = Math.max(targetFacing, newScaleX - delta * turnSpeed);
    }
  }
  return { turnScaleX: newScaleX, facing: newScaleX >= 0 ? 1 : -1 };
}

/**
 * Soft ground shadow projected onto the sandy substrate for swimming aquatic creatures.
 */
export function drawCreatureShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseWidth: number,
  tankHeight: number,
  aspectRatio: number = 0.32,
  floorOffset: number = 10
): void {
  const sandFloor = tankHeight - 45;
  const distToFloor = sandFloor - y;
  if (distToFloor < 0) return;

  const heightFactor = Math.max(0.1, 1 - distToFloor / (tankHeight * 0.85));
  const shadowAlpha = 0.38 * heightFactor;
  const shadowW = baseWidth * (0.5 + heightFactor * 0.5);
  const shadowH = shadowW * aspectRatio;

  ctx.save();
  ctx.translate(x, sandFloor + floorOffset);
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
  grad.addColorStop(0, `rgba(10, 20, 30, ${shadowAlpha})`);
  grad.addColorStop(0.5, `rgba(10, 20, 30, ${shadowAlpha * 0.5})`);
  grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Ground shadow for bottom scavengers resting directly on the sand substrate.
 */
export function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shadowW: number,
  shadowH: number,
  yOffset: number = 6
): void {
  ctx.save();
  ctx.translate(x, y + yOffset);
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowW);
  grad.addColorStop(0, 'rgba(10, 20, 30, 0.45)');
  grad.addColorStop(0.5, 'rgba(10, 20, 30, 0.2)');
  grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, shadowW, shadowH, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
