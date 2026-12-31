import { Vector2D } from './Vector2D.ts';
import { Fish } from '../entities/Fish.ts';
import { FoodPellet, WaterRipple } from '../types.ts';

export class BoidsManager {
  /**
   * Applies separation, alignment, cohesion, boundaries, food attraction, anemone hosting, and predator/tap reactions
   */
  public static updateFishForces(
    fish: Fish,
    allFishes: Fish[],
    foods: FoodPellet[],
    ripples: WaterRipple[],
    mousePos: Vector2D | null,
    isMouseDown: boolean,
    tankWidth: number,
    tankHeight: number,
    delta: number,
    anemones?: { rootX: number; rootY: number }[],
    surfaceY: number = 28,
    rocks?: { x: number; topY: number; baseY: number; rx: number; isBack: boolean }[]
  ): void {
    const steer = new Vector2D(0, 0);

    // 1. Boundary soft steering
    const boundarySteer = this.steerBoundaries(fish, tankWidth, tankHeight, surfaceY);
    steer.add(boundarySteer.mult(2.4));

    // 1b. Gentle rock-contour avoidance so swimmers gracefully arc over boulders
    if (rocks && rocks.length > 0) {
      const lookX = fish.pos.x + fish.vel.x * 20;
      const lookY = fish.pos.y + fish.vel.y * 16;
      const fishR = fish.species.baseLength * fish.scale * 0.32;
      for (let i = 0; i < rocks.length; i++) {
        const rock = rocks[i];
        // Far fish only respect back rocks; mid/front fish respect foreground rocks
        if (fish.depthLayer === 0 && !rock.isBack) continue;
        if (fish.depthLayer > 0 && rock.isBack) continue;

        const rxPad = rock.rx + fishR + 14;
        const dx = lookX - rock.x;
        if (Math.abs(dx) >= rxPad) continue;
        const crestY = rock.topY - fishR - 10;
        if (lookY > crestY && lookY < rock.baseY + 12) {
          const hProx = 1 - Math.abs(dx) / rxPad;
          const vProx = Math.min(1, (lookY - crestY) / Math.max(24, rock.baseY - crestY));
          steer.y -= (0.9 + vProx * 1.4) * hProx;
          steer.x += (dx >= 0 ? 1 : -1) * 0.38 * hProx;
        }
      }
    }

    // 2. Schooling (Flocking) if this species schools
    if (fish.species.schooling) {
      const flock = this.calculateFlock(fish, allFishes);
      steer.add(flock.mult(1.35));
    } else {
      // Non-schooling fish maintain generous calm personal space (prevents piling up!)
      const minPersonal = Math.max(66, fish.species.baseLength * fish.scale * 1.1);
      const separation = this.calculateSeparation(fish, allFishes, minPersonal);
      steer.add(separation.mult(1.35));
    }

    // 3. Food Attraction
    if (fish.hunger > 15 && foods.length > 0) {
      const foodSteer = this.seekFood(fish, foods);
      if (foodSteer) {
        steer.add(foodSteer.mult(2.4));
      }
    }

    // 4. Clownfish Symbiosis Attraction to Sea Anemones
    if (fish.species.id === 'clownfish' && anemones && anemones.length > 0 && fish.startleTimer <= 0) {
      let closestAnemone: { rootX: number; rootY: number } | null = null;
      let minADist = 320;

      for (const a of anemones) {
        const d = Math.hypot(fish.pos.x - a.rootX, fish.pos.y - (a.rootY - 28));
        if (d < minADist) {
          minADist = d;
          closestAnemone = a;
        }
      }

      if (closestAnemone) {
        const targetX = closestAnemone.rootX + Math.sin(fish.age * 0.7) * 26;
        const targetY = closestAnemone.rootY - 38 + Math.cos(fish.age * 0.5) * 14;
        const toAnemone = new Vector2D(targetX - fish.pos.x, targetY - fish.pos.y);
        const dist = toAnemone.mag();
        if (dist > 34) {
          steer.add(toAnemone.normalize().mult(0.45));
        } else {
          steer.add(new Vector2D(-toAnemone.y, toAnemone.x).normalize().mult(0.32));
        }
      }
    }

    // 5. Reactions to glass tap ripples
    for (const ripple of ripples) {
      const rDist = Math.hypot(fish.pos.x - ripple.x, fish.pos.y - ripple.y);
      if (rDist < ripple.radius + 55 && rDist > ripple.radius - 35) {
        const fleeAngle = Math.atan2(fish.pos.y - ripple.y, fish.pos.x - ripple.x);
        const fleeForce = Vector2D.fromAngle(fleeAngle, 4.4 * (1 - fish.personality.bravery * 0.4));
        steer.add(fleeForce);
        fish.startle();
      }
    }

    // 6. Cursor Interaction
    if (mousePos) {
      const dMouse = fish.pos.dist(mousePos);
      const cursorRadius = 125;

      if (dMouse < cursorRadius) {
        if (isMouseDown || fish.personality.bravery < 0.38) {
          const flee = Vector2D.sub(fish.pos, mousePos).normalize().mult(3.2);
          steer.add(flee);
        } else if (fish.personality.curiosity > 0.62 && dMouse > 48) {
          const approach = Vector2D.sub(mousePos, fish.pos).normalize().mult(0.55);
          steer.add(approach);
        }
      }
    }

    // 7. Gentle preferred depth band nudge (creates natural layered calm composition!)
    const swimTop = surfaceY + 46;
    const swimBot = tankHeight - Math.max(156, tankHeight * 0.23);
    const swimSpan = Math.max(120, swimBot - swimTop);
    if (fish.species.preferredDepth === 'top' && fish.pos.y > swimTop + swimSpan * 0.42) {
      steer.y -= 0.22;
    } else if (fish.species.preferredDepth === 'bottom' && fish.pos.y < swimTop + swimSpan * 0.52) {
      steer.y += 0.22;
    } else if (fish.species.preferredDepth === 'middle') {
      const midY = swimTop + swimSpan * 0.46;
      if (Math.abs(fish.pos.y - midY) > swimSpan * 0.36) {
        steer.y += Math.sign(midY - fish.pos.y) * 0.16;
      }
    }

    // 8. Natural wandering noise
    const wander = this.calculateWander(fish, delta, tankWidth);
    steer.add(wander);

    // Suppress conflicting forces that push fish back into walls
    const halfLen = fish.species.baseLength * fish.scale * 0.65;
    const boundaryBuffer = Math.max(96, halfLen + 40);
    if (fish.pos.x < boundaryBuffer && steer.x < 0) steer.x *= 0.12;
    else if (fish.pos.x > tankWidth - boundaryBuffer && steer.x > 0) steer.x *= 0.12;

    fish.applyForce(steer);
  }

  private static steerBoundaries(fish: Fish, w: number, h: number, surfaceY: number = 28): Vector2D {
    const steer = new Vector2D(0, 0);
    const halfLen = fish.species.baseLength * fish.scale * 0.72;
    const padX = Math.max(120, halfLen + 62);
    const padTop = surfaceY + 56;
    const padBottom = Math.max(166, h * 0.245);

    const lookAheadX = fish.pos.x + fish.vel.x * 26;
    const lookAheadY = fish.pos.y + fish.vel.y * 22;

    if (lookAheadX < padX) {
      const penetration = Math.max(0, (padX - lookAheadX) / padX);
      steer.x += (penetration * penetration + penetration) * 1.45;
      const vertBias = fish.pos.y < h * 0.5 ? 0.65 : -0.65;
      steer.y += (Math.abs(fish.vel.y) > 0.05 ? Math.sign(fish.vel.y) * 0.5 : vertBias) * penetration;
    } else if (lookAheadX > w - padX) {
      const penetration = Math.max(0, (lookAheadX - (w - padX)) / padX);
      steer.x -= (penetration * penetration + penetration) * 1.45;
      const vertBias = fish.pos.y < h * 0.5 ? 0.65 : -0.65;
      steer.y += (Math.abs(fish.vel.y) > 0.05 ? Math.sign(fish.vel.y) * 0.5 : vertBias) * penetration;
    }

    if (fish.pos.x < padX) {
      const prox = (padX - fish.pos.x) / padX;
      steer.x += (prox * prox + prox) * 1.1;
    } else if (fish.pos.x > w - padX) {
      const prox = (fish.pos.x - (w - padX)) / padX;
      steer.x -= (prox * prox + prox) * 1.1;
    }

    if (lookAheadY < padTop) {
      const penetration = Math.max(0, (padTop - lookAheadY) / padTop);
      steer.y += (penetration * penetration + penetration) * 1.6;
    } else if (lookAheadY > h - padBottom) {
      const penetration = Math.max(0, (lookAheadY - (h - padBottom)) / padBottom);
      steer.y -= (penetration * penetration + penetration) * 1.6;
    }

    return steer;
  }

  private static calculateFlock(fish: Fish, others: Fish[]): Vector2D {
    const neighborDist = 148;
    const neighborDistSq = neighborDist * neighborDist;

    let sepX = 0;
    let sepY = 0;
    let alignX = 0;
    let alignY = 0;
    let cohX = 0;
    let cohY = 0;

    let sepCount = 0;
    let neighborCount = 0;

    const fx = fish.pos.x;
    const fy = fish.pos.y;
    const myId = fish.species.id;
    const myLen = fish.species.baseLength * fish.scale;
    const myLayer = fish.depthLayer;

    for (let i = 0; i < others.length; i++) {
      const other = others[i];
      if (other === fish) continue;
      if (other.depthLayer !== myLayer) continue;

      const dx = fx - other.pos.x;
      const dy = fy - other.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq === 0 || dSq >= neighborDistSq) continue;

      const pairSep = Math.max(48, (myLen + other.species.baseLength * other.scale) * 0.56);
      if (dSq < pairSep * pairSep) {
        const inv = 1 / dSq;
        sepX += dx * inv;
        sepY += dy * inv;
        sepCount++;
      }

      if (other.species.id === myId) {
        alignX += other.vel.x;
        alignY += other.vel.y;
        cohX += other.pos.x;
        cohY += other.pos.y;
        neighborCount++;
      }
    }

    const netForce = new Vector2D(0, 0);

    if (sepCount > 0) {
      const mag = Math.hypot(sepX, sepY);
      if (mag > 0) {
        netForce.x += (sepX / mag) * 2.2;
        netForce.y += (sepY / mag) * 2.2;
      }
    }

    if (neighborCount > 0) {
      const aMag = Math.hypot(alignX, alignY);
      if (aMag > 0) {
        netForce.x += (alignX / aMag) * 1.15;
        netForce.y += (alignY / aMag) * 1.15;
      }
      const cx = cohX / neighborCount - fx;
      const cy = cohY / neighborCount - fy;
      const cMag = Math.hypot(cx, cy);
      if (cMag > 0) {
        netForce.x += (cx / cMag) * 0.92;
        netForce.y += (cy / cMag) * 0.92;
      }
    }

    return netForce;
  }

  private static calculateSeparation(fish: Fish, others: Fish[], minDist: number): Vector2D {
    let sx = 0;
    let sy = 0;
    let count = 0;
    const fx = fish.pos.x;
    const fy = fish.pos.y;
    const myLen = fish.species.baseLength * fish.scale;
    const myLayer = fish.depthLayer;

    for (let i = 0; i < others.length; i++) {
      const other = others[i];
      if (other === fish) continue;
      if (other.depthLayer !== myLayer) continue;

      const pairDist = Math.max(minDist, (myLen + other.species.baseLength * other.scale) * 0.62);
      const dx = fx - other.pos.x;
      const dy = fy - other.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < pairDist * pairDist) {
        const inv = 1 / dSq;
        sx += dx * inv;
        sy += dy * inv;
        count++;
      }
    }

    const steer = new Vector2D(0, 0);
    if (count > 0) {
      const mag = Math.hypot(sx, sy);
      if (mag > 0) {
        steer.x = (sx / mag) * 1.9;
        steer.y = (sy / mag) * 1.9;
      }
    }
    return steer;
  }

  private static seekFood(fish: Fish, foods: FoodPellet[]): Vector2D | null {
    let closestFood: FoodPellet | null = null;
    let minDist = 280 + fish.personality.greed * 120;

    for (const food of foods) {
      if (food.eaten) continue;
      const d = Math.hypot(food.x - fish.pos.x, food.y - fish.pos.y);
      if (d < minDist) {
        minDist = d;
        closestFood = food;
      }
    }

    if (!closestFood) return null;

    const targetPos = new Vector2D(closestFood.x, closestFood.y);
    const desired = Vector2D.sub(targetPos, fish.pos);
    const dist = desired.mag();

    if (dist < 18) {
      closestFood.eaten = true;
      fish.eatFood();
      return null;
    }

    return desired.normalize().mult(2.2);
  }

  private static calculateWander(fish: Fish, _delta: number, w: number): Vector2D {
    fish.wanderAngle += (Math.random() - 0.5) * 0.28;
    const wanderR = 20;
    const wanderD = 50;
    const circleCenter = fish.vel.clone().normalize().mult(wanderD);
    const displacement = Vector2D.fromAngle(fish.wanderAngle, wanderR);
    const force = circleCenter.add(displacement).normalize().mult(0.48);

    // Suppress wander into walls if already near boundary
    if (fish.pos.x < 110 && force.x < 0) force.x *= 0.1;
    if (fish.pos.x > w - 110 && force.x > 0) force.x *= 0.1;

    return force;
  }
}
