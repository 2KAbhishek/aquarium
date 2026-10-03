import {
  LightingMode,
  ToolMode,
  TankThemeConfig,
  FishSpeciesId
} from '../types.ts';
import { Vector2D } from '../physics/Vector2D.ts';
import { BoidsManager } from '../physics/BoidsManager.ts';
import { Fish } from '../entities/Fish.ts';
import { Jellyfish } from '../entities/Jellyfish.ts';
import { SeaTurtle } from '../entities/SeaTurtle.ts';
import { EagleRay } from '../entities/EagleRay.ts';
import { Seahorse } from '../entities/Seahorse.ts';
import { HermitCrab } from '../entities/Crab.ts';
import { Pufferfish } from '../entities/Pufferfish.ts';
import { Cuttlefish } from '../entities/Cuttlefish.ts';
import { CoralShrimp } from '../entities/Shrimp.ts';
import { FoodManager } from '../entities/Food.ts';
import { BubbleManager } from '../entities/Bubble.ts';
import { RippleManager } from '../canvas/RippleManager.ts';
import { DecorRenderer } from '../canvas/DecorRenderer.ts';
import { CausticsRenderer } from '../canvas/CausticsRenderer.ts';
import { GodRaysRenderer } from '../canvas/GodRaysRenderer.ts';
import { SPECIES_CATALOG } from '../species/SpeciesRegistry.ts';
import { soundManager } from '../audio/SoundManager.ts';

export type AquaticEntity =
  | Fish
  | Jellyfish
  | SeaTurtle
  | EagleRay
  | Seahorse
  | HermitCrab
  | Pufferfish
  | Cuttlefish
  | CoralShrimp;

export const THEMES: Record<LightingMode, TankThemeConfig> = {
  day: {
    name: 'Tropical Noon',
    bgGradient: ['#032b43', '#055a8c', '#0d82b9'],
    ambientLight: 'rgba(255, 255, 255, 0.05)',
    causticAlpha: 0.35,
    godRayAlpha: 0.28,
    sandColor: '#d7ccc8',
    sandDarkColor: '#8d6e63',
    glowStrength: 0
  },
  sunset: {
    name: 'Sunset Glow',
    bgGradient: ['#1c1032', '#4a154b', '#9c27b0'],
    ambientLight: 'rgba(255, 140, 0, 0.08)',
    causticAlpha: 0.22,
    godRayAlpha: 0.24,
    sandColor: '#ffcc80',
    sandDarkColor: '#795548',
    glowStrength: 0.2
  },
  twilight: {
    name: 'Deep Twilight',
    bgGradient: ['#020b1e', '#031b3b', '#063261'],
    ambientLight: 'rgba(0, 50, 100, 0.05)',
    causticAlpha: 0.12,
    godRayAlpha: 0.10,
    sandColor: '#90a4ae',
    sandDarkColor: '#37474f',
    glowStrength: 0.4
  },
  bioluminescent: {
    name: 'Neon Bioluminescence',
    bgGradient: ['#01050e', '#020b18', '#05162a'],
    ambientLight: 'rgba(0, 245, 255, 0.03)',
    causticAlpha: 0.08,
    godRayAlpha: 0.06,
    sandColor: '#263238',
    sandDarkColor: '#10171d',
    glowStrength: 1.0
  }
};

export class AquariumCanvas {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;

  public width: number = 0;
  public height: number = 0;
  public dpr: number = 1;

  public fishes: Fish[] = [];
  public jellyfishes: Jellyfish[] = [];
  public turtles: SeaTurtle[] = [];
  public rays: EagleRay[] = [];
  public seahorses: Seahorse[] = [];
  public crabs: HermitCrab[] = [];
  public puffers: Pufferfish[] = [];
  public cuttlefishes: Cuttlefish[] = [];
  public shrimps: CoralShrimp[] = [];

  public selectedEntity: AquaticEntity | null = null;

  public foodManager: FoodManager;
  public bubbleManager: BubbleManager;
  public rippleManager: RippleManager;
  public decorRenderer: DecorRenderer;
  public causticsRenderer: CausticsRenderer;
  public godRaysRenderer: GodRaysRenderer;

  public lightingMode: LightingMode = 'day';
  public currentTheme: TankThemeConfig = THEMES.day;
  public toolMode: ToolMode = 'feed';
  public bubbleDensity: number = 1.0;

  public mousePos: Vector2D | null = null;
  public isMouseDown: boolean = false;
  public lastMouseFeedTime: number = 0;

  private lastTime: number = 0;
  private totalTime: number = 0;
  public fps: number = 60;
  private fpsFrames: number = 0;
  private fpsLastTime: number = 0;

  public onSelectEntity?: (entity: AquaticEntity | null) => void;
  public onStatsChange?: (stats: { fps: number; fishCount: number }) => void;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'aquarium-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    this.foodManager = new FoodManager();
    this.rippleManager = new RippleManager();
    this.decorRenderer = new DecorRenderer();
    this.causticsRenderer = new CausticsRenderer();
    this.godRaysRenderer = new GodRaysRenderer();

    this.resize();
    this.bubbleManager = new BubbleManager(this.width, this.height);

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.resize(), 150);
    });
    this.setupEventListeners();
    this.populateInitialLife();

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect() || {
      width: window.innerWidth,
      height: window.innerHeight
    };

    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.ctx.resetTransform?.();
    this.ctx.scale(this.dpr, this.dpr);

    this.decorRenderer.resize(this.width, this.height);
  }

  private setupEventListeners(): void {
    const getPos = (e: MouseEvent | Touch): Vector2D => {
      const rect = this.canvas.getBoundingClientRect();
      return new Vector2D(e.clientX - rect.left, e.clientY - rect.top);
    };

    this.canvas.addEventListener('mousemove', (e) => {
      this.mousePos = getPos(e);

      // Interactive hover cursor: change to pointer when hovering over any creature
      const hovered = this.findEntityAt(this.mousePos.x, this.mousePos.y, 4);
      if (hovered) {
        this.canvas.style.cursor = 'pointer';
      } else {
        if (this.toolMode === 'feed') {
          this.canvas.style.cursor = 'crosshair';
        } else if (this.toolMode === 'hand') {
          this.canvas.style.cursor = 'grab';
        } else if (this.toolMode === 'tap') {
          this.canvas.style.cursor = 'cell';
        } else {
          this.canvas.style.cursor = 'default';
        }
      }

      if (this.isMouseDown && this.toolMode === 'feed') {
        const now = performance.now();
        if (now - this.lastMouseFeedTime > 120) {
          this.foodManager.dropFood(this.mousePos.x, this.mousePos.y, 1);
          soundManager.playWaterDrop();
          this.lastMouseFeedTime = now;
        }
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mousePos = null;
      this.isMouseDown = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.isMouseDown = true;
      const pos = getPos(e);
      this.handlePointerDown(pos, false);
    });

    window.addEventListener('mouseup', () => {
      this.isMouseDown = false;
    });

    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        if (e.cancelable) e.preventDefault();
        this.isMouseDown = true;
        const pos = getPos(e.touches[0]);
        this.mousePos = pos;
        this.handlePointerDown(pos, true);
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        if (e.cancelable) e.preventDefault();
        this.mousePos = getPos(e.touches[0]);
        if (this.isMouseDown && this.toolMode === 'feed') {
          const now = performance.now();
          if (now - this.lastMouseFeedTime > 120) {
            this.foodManager.dropFood(this.mousePos.x, this.mousePos.y, 1);
            soundManager.playWaterDrop();
            this.lastMouseFeedTime = now;
          }
        } else if (this.isMouseDown && this.toolMode === 'hand') {
          const now = performance.now();
          if (now - this.lastMouseFeedTime > 160) {
            this.rippleManager.addRipple(this.mousePos.x, this.mousePos.y, 40, false);
            this.lastMouseFeedTime = now;
          }
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('touchend', (e) => {
      if (e.cancelable) e.preventDefault();
      this.isMouseDown = false;
      this.mousePos = null;
    }, { passive: false });

    this.canvas.addEventListener('touchcancel', () => {
      this.isMouseDown = false;
      this.mousePos = null;
    });
  }

  private handlePointerDown(pos: Vector2D, isTouch: boolean = false): void {
    const hitTolerance = isTouch ? 18 : 4;
    const clicked = this.findEntityAt(pos.x, pos.y, hitTolerance);

    // If an entity was already selected and user clicked elsewhere on empty water, close inspector:
    if (this.selectedEntity && !clicked) {
      this.selectedEntity = null;
      this.onSelectEntity?.(null);
    } else if (clicked && clicked !== this.selectedEntity) {
      // User clicked on a creature (or switched to a different creature):
      this.selectedEntity = clicked;
      this.onSelectEntity?.(this.selectedEntity);
      soundManager.playFishDart();
      this.rippleManager.addRipple(pos.x, pos.y, 65, false);

      if (clicked instanceof Pufferfish && this.toolMode === 'hand') {
        clicked.startle();
      }
      return;
    } else if (clicked && clicked === this.selectedEntity) {
      // User clicked on the currently selected creature again:
      soundManager.playFishDart();
      this.rippleManager.addRipple(pos.x, pos.y, 65, false);
      if (this.toolMode === 'hand') {
        clicked.hunger = Math.min(100, clicked.hunger + 10);
        clicked.mood = 'happy';
        if ('heartTimer' in clicked) (clicked as any).heartTimer = 2.0;
        if (clicked instanceof Pufferfish) clicked.startle();
      }
      return;
    }

    if (this.toolMode === 'feed') {
      this.foodManager.dropFood(pos.x, pos.y, 4);
      this.rippleManager.addRipple(pos.x, pos.y, 80, false);
      this.lastMouseFeedTime = performance.now();
    } else if (this.toolMode === 'tap') {
      this.rippleManager.addRipple(pos.x, pos.y, 220, true);

      // Startle nearby pufferfish into round balloon!
      for (const p of this.puffers) {
        if (Math.hypot(p.pos.x - pos.x, p.pos.y - pos.y) < 220) {
          p.startle();
        }
      }
    } else if (this.toolMode === 'hand') {
      this.rippleManager.addRipple(pos.x, pos.y, 60, false);
    }
  }

  private findEntityAt(x: number, y: number, tolerance: number = 0): AquaticEntity | null {
    for (let i = this.crabs.length - 1; i >= 0; i--) {
      if (this.crabs[i].isPointInside(x, y, tolerance)) return this.crabs[i];
    }
    for (let i = this.shrimps.length - 1; i >= 0; i--) {
      if (this.shrimps[i].isPointInside(x, y, tolerance)) return this.shrimps[i];
    }
    for (let i = this.puffers.length - 1; i >= 0; i--) {
      if (this.puffers[i].isPointInside(x, y, tolerance)) return this.puffers[i];
    }
    for (let i = this.cuttlefishes.length - 1; i >= 0; i--) {
      if (this.cuttlefishes[i].isPointInside(x, y, tolerance)) return this.cuttlefishes[i];
    }
    for (let i = this.turtles.length - 1; i >= 0; i--) {
      if (this.turtles[i].isPointInside(x, y, tolerance)) return this.turtles[i];
    }
    for (let i = this.rays.length - 1; i >= 0; i--) {
      if (this.rays[i].isPointInside(x, y, tolerance)) return this.rays[i];
    }
    for (let i = this.seahorses.length - 1; i >= 0; i--) {
      if (this.seahorses[i].isPointInside(x, y, tolerance)) return this.seahorses[i];
    }
    for (let i = this.fishes.length - 1; i >= 0; i--) {
      if (this.fishes[i].isPointInside(x, y, tolerance)) return this.fishes[i];
    }
    for (let i = this.jellyfishes.length - 1; i >= 0; i--) {
      if (this.jellyfishes[i].isPointInside(x, y, tolerance)) return this.jellyfishes[i];
    }
    return null;
  }

  public populateInitialLife(): void {
    this.fishes = [];
    this.jellyfishes = [];
    this.turtles = [];
    this.rays = [];
    this.seahorses = [];
    this.crabs = [];
    this.puffers = [];
    this.cuttlefishes = [];
    this.shrimps = [];

    const initialFish: FishSpeciesId[] = [
      'clownfish', 'clownfish',
      'blue-tang', 'yellow-tang',
      'neon-tetra', 'neon-tetra', 'neon-tetra', 'neon-tetra',
      'royal-gramma',
      'queen-angelfish',
      'moorish-idol',
      'betta',
      'discus',
      'mandarin',
      'lionfish',
      'reef-shark'
    ];

    for (const sId of initialFish) {
      this.addEntity(sId);
    }

    // Special marine companions
    this.addEntity('pufferfish');
    this.addEntity('cuttlefish');
    this.addEntity('moon-jellyfish');
    this.addEntity('sea-turtle');
    this.addEntity('spotted-eagle-ray');
    this.addEntity('seahorse');
    this.addEntity('hermit-crab');
    this.addEntity('coral-shrimp');
  }

  public getTotalCreatureCount(): number {
    return (
      this.fishes.length +
      this.jellyfishes.length +
      this.turtles.length +
      this.rays.length +
      this.seahorses.length +
      this.crabs.length +
      this.puffers.length +
      this.cuttlefishes.length +
      this.shrimps.length
    );
  }

  public addEntity(speciesId: FishSpeciesId, options?: { name?: string; scale?: number }): AquaticEntity {
    const spec = SPECIES_CATALOG[speciesId];
    const x = 120 + Math.random() * (this.width - 240);
    const y = 130 + Math.random() * (this.height - 260);

    let entity: AquaticEntity;

    switch (spec.category) {
      case 'puffer': {
        const puffer = new Pufferfish(spec, x, y, options);
        this.puffers.push(puffer);
        entity = puffer;
        break;
      }
      case 'cuttlefish': {
        const cuttle = new Cuttlefish(spec, x, y, options);
        this.cuttlefishes.push(cuttle);
        entity = cuttle;
        break;
      }
      case 'shrimp': {
        const shrimp = new CoralShrimp(spec, x, this.height - 48, options);
        this.shrimps.push(shrimp);
        entity = shrimp;
        break;
      }
      case 'turtle': {
        const turtle = new SeaTurtle(spec, x, y, options);
        this.turtles.push(turtle);
        entity = turtle;
        break;
      }
      case 'ray': {
        const ray = new EagleRay(spec, x, y, options);
        this.rays.push(ray);
        entity = ray;
        break;
      }
      case 'seahorse': {
        const seahorse = new Seahorse(spec, x, y, options);
        this.seahorses.push(seahorse);
        entity = seahorse;
        break;
      }
      case 'crab': {
        const crab = new HermitCrab(spec, x, this.height - 48, options);
        this.crabs.push(crab);
        entity = crab;
        break;
      }
      case 'jellyfish': {
        const jelly = new Jellyfish(spec, x, y, options);
        this.jellyfishes.push(jelly);
        entity = jelly;
        break;
      }
      case 'shark':
      case 'fish':
      default: {
        const depth = Math.random() < 0.25 ? 0 : Math.random() < 0.7 ? 1 : 2;
        const fish = new Fish(spec, x, y, {
          name: options?.name,
          scale: options?.scale,
          depthLayer: depth
        });
        this.fishes.push(fish);
        entity = fish;
        break;
      }
    }

    this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
    return entity;
  }

  public removeEntity(entity: AquaticEntity): void {
    if (entity instanceof Fish) {
      const idx = this.fishes.indexOf(entity);
      if (idx !== -1) this.fishes.splice(idx, 1);
    } else if (entity instanceof Jellyfish) {
      const idx = this.jellyfishes.indexOf(entity);
      if (idx !== -1) this.jellyfishes.splice(idx, 1);
    } else if (entity instanceof SeaTurtle) {
      const idx = this.turtles.indexOf(entity);
      if (idx !== -1) this.turtles.splice(idx, 1);
    } else if (entity instanceof EagleRay) {
      const idx = this.rays.indexOf(entity);
      if (idx !== -1) this.rays.splice(idx, 1);
    } else if (entity instanceof Seahorse) {
      const idx = this.seahorses.indexOf(entity);
      if (idx !== -1) this.seahorses.splice(idx, 1);
    } else if (entity instanceof HermitCrab) {
      const idx = this.crabs.indexOf(entity);
      if (idx !== -1) this.crabs.splice(idx, 1);
    } else if (entity instanceof Pufferfish) {
      const idx = this.puffers.indexOf(entity);
      if (idx !== -1) this.puffers.splice(idx, 1);
    } else if (entity instanceof Cuttlefish) {
      const idx = this.cuttlefishes.indexOf(entity);
      if (idx !== -1) this.cuttlefishes.splice(idx, 1);
    } else if (entity instanceof CoralShrimp) {
      const idx = this.shrimps.indexOf(entity);
      if (idx !== -1) this.shrimps.splice(idx, 1);
    }

    if (this.selectedEntity === entity) {
      this.selectedEntity = null;
      this.onSelectEntity?.(null);
    }

    this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
  }

  public setLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
    this.currentTheme = THEMES[mode];
  }

  private animate(timestamp: number): void {
    if (!this.lastTime) {
      this.lastTime = timestamp;
      this.fpsLastTime = timestamp;
    }

    const delta = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    this.totalTime += delta;

    this.fpsFrames++;
    if (timestamp - this.fpsLastTime >= 1000) {
      this.fps = Math.round((this.fpsFrames * 1000) / (timestamp - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = timestamp;
      this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
    }

    this.update(delta);
    this.render();

    requestAnimationFrame(this.animate);
  }

  private update(delta: number): void {
    this.foodManager.update(delta, this.height);
    this.bubbleManager.update(delta, this.width, this.height, this.bubbleDensity);
    this.rippleManager.update(delta);

    // Update Fishes with refined boids physics
    for (const fish of this.fishes) {
      BoidsManager.updateFishForces(
        fish,
        this.fishes,
        this.foodManager.foods,
        this.rippleManager.ripples,
        this.mousePos,
        this.isMouseDown,
        this.width,
        this.height,
        delta,
        this.decorRenderer.anemones
      );
      fish.update(delta, this.width, this.height);
    }

    for (const jelly of this.jellyfishes) {
      jelly.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const turtle of this.turtles) {
      turtle.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const ray of this.rays) {
      ray.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const seahorse of this.seahorses) {
      seahorse.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const puffer of this.puffers) {
      puffer.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const cuttle of this.cuttlefishes) {
      cuttle.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const crab of this.crabs) {
      crab.update(delta, this.width, this.height, this.foodManager.foods);
    }

    for (const shrimp of this.shrimps) {
      shrimp.update(delta, this.width, this.height, this.foodManager.foods);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const theme = this.currentTheme;
    const isBio = this.lightingMode === 'bioluminescent';

    ctx.clearRect(0, 0, w, h);

    // 1. Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 60, 0, h);
    bgGrad.addColorStop(0, theme.bgGradient[0]);
    bgGrad.addColorStop(0.5, theme.bgGradient[1]);
    bgGrad.addColorStop(1, theme.bgGradient[2]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Animated Non-Tiled Caustics Web
    this.causticsRenderer.draw(ctx, w, h, this.totalTime, theme.causticAlpha);

    // 3. Volumetric God Rays
    this.godRaysRenderer.draw(ctx, w, h, this.totalTime, theme.godRayAlpha);

    // 4. Distant Background Sea Kelp
    const fishPoints = this.fishes.map((f) => f.pos);
    this.decorRenderer.drawBackgroundPlants(ctx, this.totalTime, fishPoints);

    // 5. Background Layer Fish (Depth 0)
    for (const fish of this.fishes) {
      if (fish.depthLayer === 0) {
        fish.draw(ctx, this.selectedEntity === fish, isBio);
      }
    }

    // 6. Sand Bed & Decorative Dunes
    this.decorRenderer.drawSandBed(ctx, w, h, theme.sandColor, theme.sandDarkColor);

    // 7. Soft Ground Shadows on Sand Bed for all Swimming Life
    for (const fish of this.fishes) fish.drawShadow(ctx, h);
    for (const turtle of this.turtles) turtle.drawShadow(ctx, h);
    for (const ray of this.rays) ray.drawShadow(ctx, h);
    for (const seahorse of this.seahorses) seahorse.drawShadow(ctx, h);
    for (const puffer of this.puffers) puffer.drawShadow(ctx, h);
    for (const cuttle of this.cuttlefishes) cuttle.drawShadow(ctx, h);
    for (const crab of this.crabs) crab.drawShadow(ctx, h);
    for (const shrimp of this.shrimps) shrimp.drawShadow(ctx, h);

    // 8. Bottom Scavengers on sand
    for (const crab of this.crabs) crab.draw(ctx, this.selectedEntity === crab);
    for (const shrimp of this.shrimps) shrimp.draw(ctx, this.selectedEntity === shrimp);

    // 9. Ambient Bubbles & Floating Plankton
    this.bubbleManager.draw(ctx, isBio);

    // 10. Sinking Food Pellets / Flakes & Nibble Crumbs
    this.foodManager.draw(ctx);

    // 11. Midground Creatures & Fish (Depth 1)
    for (const jelly of this.jellyfishes) jelly.draw(ctx, this.selectedEntity === jelly, isBio);
    for (const ray of this.rays) ray.draw(ctx, this.selectedEntity === ray);
    for (const turtle of this.turtles) turtle.draw(ctx, this.selectedEntity === turtle);
    for (const seahorse of this.seahorses) seahorse.draw(ctx, this.selectedEntity === seahorse);
    for (const puffer of this.puffers) puffer.draw(ctx, this.selectedEntity === puffer);
    for (const cuttle of this.cuttlefishes) cuttle.draw(ctx, this.selectedEntity === cuttle);

    for (const fish of this.fishes) {
      if (fish.depthLayer === 1) {
        fish.draw(ctx, this.selectedEntity === fish, isBio);
      }
    }

    // 12. Foreground Fish (Depth 2)
    for (const fish of this.fishes) {
      if (fish.depthLayer === 2) {
        fish.draw(ctx, this.selectedEntity === fish, isBio);
      }
    }

    // 13. Foreground Plants & Living Sea Anemones
    this.decorRenderer.drawForegroundPlants(ctx, this.totalTime, fishPoints);

    // 14. Water Surface Waves
    this.decorRenderer.drawWaterSurface(ctx, w, this.totalTime);

    // 15. Glass Tap & Splash Ripples
    this.rippleManager.draw(ctx);

    // 16. Glass Rim Vignette
    this.drawGlassVignette(ctx, w, h);
  }

  private drawGlassVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    const rimGrad = ctx.createLinearGradient(0, 0, 0, h);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    rimGrad.addColorStop(0.1, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(0.9, 'rgba(0, 0, 0, 0)');
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0.35)');

    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, w, h);

    const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
    sideGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    sideGrad.addColorStop(0.04, 'rgba(255, 255, 255, 0)');
    sideGrad.addColorStop(0.96, 'rgba(255, 255, 255, 0)');
    sideGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');

    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }
}
