import { Vector2D } from '../physics/Vector2D.ts';
import { FoodPellet } from '../types.ts';

// Pre-rendered offscreen soft shadow sprite (eliminates 25+ createRadialGradient calls per frame!)
let shadowSprite: HTMLCanvasElement | null = null;
function getShadowSprite(): HTMLCanvasElement {
  if (shadowSprite) return shadowSprite;
  const w = 96;
  const h = 36;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, h / w);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.48);
  grad.addColorStop(0, 'rgba(6, 16, 22, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 16, 22, 0.28)');
  grad.addColorStop(1, 'rgba(6, 16, 22, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
  ctx.fill();
  shadowSprite = c;
  return c;
}

/**
 * Renders a soft animated floating heart rising above an entity when loved or fed.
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
  const alpha = Math.min(1, heartTimer) * 0.9;
  ctx.globalAlpha = alpha;

  ctx.fillStyle = '#f28b82';
  ctx.beginPath();
  const s = 0.72 * scale;
  ctx.scale(s, s);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-10, -10, -15, 5, 0, 15);
  ctx.bezierCurveTo(15, 5, 10, -10, 0, 0);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders a subtle, refined selection ring around an inspected creature (no loud sci-fi neon glow).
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
  ctx.strokeStyle = 'rgba(235, 250, 248, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.lineDashOffset = -performance.now() * 0.009;
  ctx.setLineDash([6, 6]);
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

/** Vertical sand-bed band offsets (relative to getSandY) so bottom dwellers roam in 2D from back terrace to front sand */
export const GROUND_BAND_BACK = -34;
export const GROUND_BAND_FRONT = 44;

export function getGroundLaneY(sandY: number, lane: number): number {
  const clamped = Math.max(0, Math.min(1, lane));
  return sandY + GROUND_BAND_BACK + clamped * (GROUND_BAND_FRONT - GROUND_BAND_BACK);
}

/** Subtle perspective size scale across the 2D sand bed (back shelf ~0.78x -> front glass ~1.06x) */
export function getGroundDepthScale(lane: number): number {
  const clamped = Math.max(0, Math.min(1, lane));
  return 0.78 + clamped * 0.28;
}

export interface GroundRockCollider {
  x: number;
  baseY: number;
  rx: number;
  ry: number;
  isBack: boolean;
}

export interface AirstoneSpot {
  x: number;
  y: number;
  radius: number;
}

/**
 * Smoothly steers a bottom-dwelling creature around solid rock footprints and airstone nozzles
 * in 2D (x, depthLane) space so it walks cleanly behind or in front of boulders instead of
 * clipping across vertical stone faces. Bottom creatures still pass through each other freely.
 */
export function resolveGroundObstacles(
  pos: Vector2D,
  vel: Vector2D,
  depthLane: number,
  depthTarget: number,
  baseSand: number,
  rocks: GroundRockCollider[] | undefined,
  airstones: AirstoneSpot[] | undefined,
  bodyRadius: number,
  dt: number,
  w: number,
  padX: number
): { depthLane: number; depthTarget: number; nearRock: boolean } {
  let lane = depthLane;
  let target = depthTarget;
  let nearRock = false;
  const laneSpan = GROUND_BAND_FRONT - GROUND_BAND_BACK;
  const currY = getGroundLaneY(baseSand, lane);

  if (rocks && rocks.length > 0) {
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      const rxEff = r.rx + bodyRadius * 0.58;
      const ryEff = r.ry + bodyRadius * 0.34;
      const dx = pos.x - r.x;
      const dy = currY - r.baseY;

      const nx = dx / rxEff;
      const ny = dy / ryEff;
      const dSq = nx * nx + ny * ny;

      if (dSq < 1.9 && dSq >= 1.0) {
        nearRock = true;
      }
      if (dSq >= 1.05) continue;

      nearRock = true;
      // Pick the natural clear side in depthLane (back rocks prefer front; front rocks pick closest clear side)
      const frontLane = Math.min(0.96, (r.baseY + ryEff + 2 - baseSand - GROUND_BAND_BACK) / laneSpan);
      const backLane = Math.max(0.05, (r.baseY - ryEff - 2 - baseSand - GROUND_BAND_BACK) / laneSpan);
      const hasFrontRoom = r.baseY + ryEff - baseSand <= GROUND_BAND_FRONT + 4;
      const hasBackRoom = r.baseY - ryEff - baseSand >= GROUND_BAND_BACK - 4;

      let chosenLane: number;
      if (r.isBack && hasFrontRoom) {
        chosenLane = dy < -4 && hasBackRoom ? backLane : frontLane;
      } else if (dy >= 0 && hasFrontRoom) {
        chosenLane = frontLane;
      } else if (dy < 0 && hasBackRoom) {
        chosenLane = backLane;
      } else {
        chosenLane = hasFrontRoom ? frontLane : backLane;
      }

      // Gently bend depth path around the rock footprint so movement curves organically
      const blend = Math.min(1, dt * (dSq < 0.72 ? 5.2 : 2.8));
      lane += (chosenLane - lane) * blend;
      target = chosenLane;

      // Soft horizontal nudge only if buried deep right inside the middle of a stone
      if (dSq < 0.45 && Math.abs(dy) < r.ry * 0.6) {
        const pushDir = dx >= 0 ? 1 : -1;
        pos.x = Math.max(padX, Math.min(w - padX, pos.x + pushDir * dt * 28));
        if (Math.abs(vel.x) < 0.08) vel.x = pushDir * 0.14;
      }
    }
  }

  // Gently route bottom dwellers off ceramic airstone nozzles (avoid sitting inside bubble columns)
  if (airstones && airstones.length > 0) {
    for (let i = 0; i < airstones.length; i++) {
      const a = airstones[i];
      const dx = pos.x - a.x;
      const dy = currY - a.y;
      const minR = a.radius + bodyRadius * 0.45;
      if (Math.abs(dx) < minR && Math.abs(dy) < 16) {
        const pushDir = dx >= 0 ? 1 : -1;
        pos.x = Math.max(padX, Math.min(w - padX, pos.x + pushDir * dt * 22));
      }
    }
  }

  return {
    depthLane: Math.max(0.03, Math.min(0.97, lane)),
    depthTarget: Math.max(0.03, Math.min(0.97, target)),
    nearRock
  };
}

/**
 * Bottom-scavenger ground food-seeking & eating behavior (crabs & shrimps on sand).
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
    if (!food.eaten && food.y >= sandTop - 52) {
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
 * Smooth 3D turning animation scale transition (clamps smoothly away from razor-thin sliver).
 */
export function update3DTurning(
  currentScaleX: number,
  targetFacing: number,
  delta: number,
  turnSpeed: number = 3.2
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
 * Soft ground shadow projected onto the sandy substrate using cached shadow sprite.
 */
export function drawCreatureShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseWidth: number,
  tankHeight: number,
  aspectRatio: number = 0.3,
  floorOffset: number = 6,
  sandYOverride?: number
): void {
  const sandFloor = sandYOverride !== undefined ? sandYOverride : tankHeight - 58;
  const distToFloor = sandFloor - y;
  if (distToFloor < -10) return;

  const heightFactor = Math.max(0.08, 1 - Math.max(0, distToFloor) / (tankHeight * 0.88));
  const shadowAlpha = 0.32 * heightFactor;
  const shadowW = baseWidth * (0.65 + (1 - heightFactor) * 0.65);
  const shadowH = shadowW * aspectRatio;

  ctx.save();
  ctx.globalAlpha = shadowAlpha;
  ctx.drawImage(
    getShadowSprite(),
    x - shadowW,
    sandFloor + floorOffset - shadowH,
    shadowW * 2,
    shadowH * 2
  );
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
  yOffset: number = 8
): void {
  ctx.save();
  ctx.globalAlpha *= 0.55;
  ctx.drawImage(
    getShadowSprite(),
    x - shadowW,
    y + yOffset - shadowH,
    shadowW * 2,
    shadowH * 2
  );
  ctx.restore();
}
