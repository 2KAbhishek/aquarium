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
    anemones?: { rootX: number; rootY: number }[]
  ): void {
    const steer = new Vector2D(0, 0);

    // 1. Boundary soft steering
    const boundarySteer = this.steerBoundaries(fish, tankWidth, tankHeight);
    steer.add(boundarySteer.mult(2.5));

    // 2. Schooling (Flocking) if this species schools
    if (fish.species.schooling) {
      const flock = this.calculateFlock(fish, allFishes);
      steer.add(flock.mult(1.4));
    } else {
      // Non-schooling fish still maintain minimum personal space
      const separation = this.calculateSeparation(fish, allFishes, 48);
      steer.add(separation.mult(1.2));
    }

    // 3. Food Attraction
    if (fish.hunger > 15 && foods.length > 0) {
      const foodSteer = this.seekFood(fish, foods);
      if (foodSteer) {
        steer.add(foodSteer.mult(2.8));
      }
    }

    // 4. Clownfish Symbiosis Attraction to Sea Anemones
    if (fish.species.id === 'clownfish' && anemones && anemones.length > 0 && fish.startleTimer <= 0) {
      let closestAnemone: { rootX: number; rootY: number } | null = null;
      let minADist = 360;

      for (const a of anemones) {
        const d = Math.hypot(fish.pos.x - a.rootX, fish.pos.y - (a.rootY - 25));
        if (d < minADist) {
          minADist = d;
          closestAnemone = a;
        }
      }

      if (closestAnemone) {
        const targetX = closestAnemone.rootX + Math.sin(fish.age * 0.8) * 25;
        const targetY = closestAnemone.rootY - 35 + Math.cos(fish.age * 0.6) * 12;
        const toAnemone = new Vector2D(targetX - fish.pos.x, targetY - fish.pos.y);
        const dist = toAnemone.mag();
        if (dist > 30) {
          steer.add(toAnemone.normalize().mult(0.65));
        } else {
          // Playful hover near tentacles
          steer.add(new Vector2D(-toAnemone.y, toAnemone.x).normalize().mult(0.4));
        }
      }
    }

    // 5. Reactions to glass tap ripples
    for (const ripple of ripples) {
      const rDist = Math.hypot(fish.pos.x - ripple.x, fish.pos.y - ripple.y);
      if (rDist < ripple.radius + 60 && rDist > ripple.radius - 40) {
        const fleeAngle = Math.atan2(fish.pos.y - ripple.y, fish.pos.x - ripple.x);
        const fleeForce = Vector2D.fromAngle(fleeAngle, 5.2 * (1 - fish.personality.bravery * 0.4));
        steer.add(fleeForce);
        fish.startle();
      }
    }

    // 6. Cursor Interaction
    if (mousePos) {
      const dMouse = fish.pos.dist(mousePos);
      const cursorRadius = 135;

      if (dMouse < cursorRadius) {
        if (isMouseDown || fish.personality.bravery < 0.4) {
          const flee = Vector2D.sub(fish.pos, mousePos).normalize().mult(3.8);
          steer.add(flee);
        } else if (fish.personality.curiosity > 0.6 && dMouse > 45) {
          const approach = Vector2D.sub(mousePos, fish.pos).normalize().mult(0.7);
          steer.add(approach);
        }
      }
    }

    // 7. Natural wandering noise
    const wander = this.calculateWander(fish, delta);
    steer.add(wander);

    // Apply accumulated steering force
    fish.applyForce(steer);
  }

  private static steerBoundaries(fish: Fish, w: number, h: number): Vector2D {
    const steer = new Vector2D(0, 0);
    const padX = 75;
    const padTop = 75;
    const padBottom = 90;

    if (fish.pos.x < padX) {
      steer.x = Math.pow((padX - fish.pos.x) / padX, 2) * 3.0;
    } else if (fish.pos.x > w - padX) {
      steer.x = -Math.pow((fish.pos.x - (w - padX)) / padX, 2) * 3.0;
    }

    if (fish.pos.y < padTop) {
      steer.y = Math.pow((padTop - fish.pos.y) / padTop, 2) * 3.0;
    } else if (fish.pos.y > h - padBottom) {
      steer.y = -Math.pow((fish.pos.y - (h - padBottom)) / padBottom, 2) * 3.0;
    }

    return steer;
  }

  private static calculateFlock(fish: Fish, others: Fish[]): Vector2D {
    const sepDist = 50;
    const neighborDist = 140;

    const sepSteer = new Vector2D(0, 0);
    const alignSteer = new Vector2D(0, 0);
    const cohCenter = new Vector2D(0, 0);

    let sepCount = 0;
    let neighborCount = 0;

    for (const other of others) {
      if (other === fish) continue;
      const d = fish.pos.dist(other.pos);
      const isSameSpecies = other.species.id === fish.species.id;

      if (d > 0 && d < sepDist) {
        const diff = Vector2D.sub(fish.pos, other.pos).normalize().div(d);
        sepSteer.add(diff);
        sepCount++;
      }

      if (isSameSpecies && d > 0 && d < neighborDist) {
        alignSteer.add(other.vel);
        cohCenter.add(other.pos);
        neighborCount++;
      }
    }

    const netForce = new Vector2D(0, 0);

    if (sepCount > 0) {
      sepSteer.div(sepCount).normalize().mult(1.7);
      netForce.add(sepSteer);
    }

    if (neighborCount > 0) {
      alignSteer.div(neighborCount).normalize().mult(1.2);
      cohCenter.div(neighborCount);
      const cohSteer = Vector2D.sub(cohCenter, fish.pos).normalize().mult(1.0);

      netForce.add(alignSteer);
      netForce.add(cohSteer);
    }

    return netForce;
  }

  private static calculateSeparation(fish: Fish, others: Fish[], minDist: number): Vector2D {
    const steer = new Vector2D(0, 0);
    let count = 0;

    for (const other of others) {
      if (other === fish) continue;
      const d = fish.pos.dist(other.pos);
      if (d > 0 && d < minDist) {
        const diff = Vector2D.sub(fish.pos, other.pos).normalize().div(d);
        steer.add(diff);
        count++;
      }
    }

    if (count > 0) {
      steer.div(count).normalize().mult(1.4);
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

  private static calculateWander(fish: Fish, _delta: number): Vector2D {
    fish.wanderAngle += (Math.random() - 0.5) * 0.4;
    const wanderR = 24;
    const wanderD = 55;
    const circleCenter = fish.vel.clone().normalize().mult(wanderD);
    const displacement = Vector2D.fromAngle(fish.wanderAngle, wanderR);
    return circleCenter.add(displacement).normalize().mult(0.55);
  }
}
