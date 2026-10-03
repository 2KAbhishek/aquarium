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
import { FoodManager } from '../entities/Food.ts';
import { BubbleManager } from '../entities/Bubble.ts';
import { RippleManager } from '../canvas/RippleManager.ts';
import { DecorRenderer } from '../canvas/DecorRenderer.ts';
import { CausticsRenderer } from '../canvas/CausticsRenderer.ts';
import { GodRaysRenderer } from '../canvas/GodRaysRenderer.ts';
import { SPECIES_CATALOG } from '../species/SpeciesRegistry.ts';
import { soundManager } from '../audio/SoundManager.ts';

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
  public selectedEntity: Fish | Jellyfish | null = null;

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

  public onSelectEntity?: (entity: Fish | Jellyfish | null) => void;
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
      this.handlePointerDown(pos);
    });

    window.addEventListener('mouseup', () => {
      this.isMouseDown = false;
    });

    // Touch support
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        this.isMouseDown = true;
        const pos = getPos(e.touches[0]);
        this.mousePos = pos;
        this.handlePointerDown(pos);
      }
    }, { passive: true });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        this.mousePos = getPos(e.touches[0]);
      }
    }, { passive: true });

    this.canvas.addEventListener('touchend', () => {
      this.isMouseDown = false;
      this.mousePos = null;
    });
  }

  private handlePointerDown(pos: Vector2D): void {
    // Check if clicked an existing fish/jellyfish first
    const clicked = this.findEntityAt(pos.x, pos.y);

    if (this.toolMode === 'inspect') {
      this.selectedEntity = clicked;
      this.onSelectEntity?.(this.selectedEntity);
      if (clicked) {
        soundManager.playFishDart();
      }
      return;
    }

    if (clicked && !this.selectedEntity) {
      // Direct click on fish selects it even in other modes
      this.selectedEntity = clicked;
      this.onSelectEntity?.(this.selectedEntity);
      soundManager.playFishDart();
      return;
    }

    // Otherwise perform active tool action
    if (this.toolMode === 'feed') {
      this.foodManager.dropFood(pos.x, pos.y, 4);
      this.rippleManager.addRipple(pos.x, pos.y, 80, false);
      this.lastMouseFeedTime = performance.now();
    } else if (this.toolMode === 'tap') {
      this.rippleManager.addRipple(pos.x, pos.y, 220, true);
    } else if (this.toolMode === 'hand') {
      // Gentle touch / tickle
      this.rippleManager.addRipple(pos.x, pos.y, 60, false);
      if (clicked) {
        clicked.hunger = Math.min(100, clicked.hunger + 10);
        clicked.mood = 'happy';
      }
    }
  }

  private findEntityAt(x: number, y: number): Fish | Jellyfish | null {
    // Check fishes in reverse (front to back)
    for (let i = this.fishes.length - 1; i >= 0; i--) {
      if (this.fishes[i].isPointInside(x, y)) {
        return this.fishes[i];
      }
    }
    for (let i = this.jellyfishes.length - 1; i >= 0; i--) {
      if (this.jellyfishes[i].isPointInside(x, y)) {
        return this.jellyfishes[i];
      }
    }
    return null;
  }

  public populateInitialLife(): void {
    this.fishes = [];
    this.jellyfishes = [];

    // Add a vibrant starter community
    const initialSpecies: FishSpeciesId[] = [
      'clownfish', 'clownfish',
      'blue-tang', 'yellow-tang',
      'neon-tetra', 'neon-tetra', 'neon-tetra', 'neon-tetra', 'neon-tetra',
      'royal-gramma',
      'queen-angelfish',
      'betta',
      'discus',
      'mandarin'
    ];

    for (const sId of initialSpecies) {
      this.addFish(sId);
    }

    // Add 2 graceful Moon Jellyfishes
    this.addJellyfish();
    this.addJellyfish();
  }

  public addFish(speciesId: FishSpeciesId, options?: { name?: string; scale?: number; colorHueShift?: number }): Fish {
    const spec = SPECIES_CATALOG[speciesId];
    const x = 100 + Math.random() * (this.width - 200);
    const y = 120 + Math.random() * (this.height - 240);
    const depth = Math.random() < 0.25 ? 0 : Math.random() < 0.7 ? 1 : 2;

    const fish = new Fish(spec, x, y, {
      name: options?.name,
      scale: options?.scale,
      depthLayer: depth
    });

    this.fishes.push(fish);
    this.onStatsChange?.({ fps: this.fps, fishCount: this.fishes.length + this.jellyfishes.length });
    return fish;
  }

  public addJellyfish(options?: { name?: string; scale?: number }): Jellyfish {
    const spec = SPECIES_CATALOG['moon-jellyfish'];
    const x = 120 + Math.random() * (this.width - 240);
    const y = 100 + Math.random() * (this.height - 220);

    const jelly = new Jellyfish(spec, x, y, options);
    this.jellyfishes.push(jelly);
    this.onStatsChange?.({ fps: this.fps, fishCount: this.fishes.length + this.jellyfishes.length });
    return jelly;
  }

  public removeEntity(entity: Fish | Jellyfish): void {
    const fIdx = this.fishes.indexOf(entity as Fish);
    if (fIdx !== -1) this.fishes.splice(fIdx, 1);

    const jIdx = this.jellyfishes.indexOf(entity as Jellyfish);
    if (jIdx !== -1) this.jellyfishes.splice(jIdx, 1);

    if (this.selectedEntity === entity) {
      this.selectedEntity = null;
      this.onSelectEntity?.(null);
    }

    this.onStatsChange?.({ fps: this.fps, fishCount: this.fishes.length + this.jellyfishes.length });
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

    const delta = Math.min((timestamp - this.lastTime) / 1000, 0.05); // cap delta to prevent tunneling
    this.lastTime = timestamp;
    this.totalTime += delta;

    // FPS counter
    this.fpsFrames++;
    if (timestamp - this.fpsLastTime >= 1000) {
      this.fps = Math.round((this.fpsFrames * 1000) / (timestamp - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = timestamp;
      this.onStatsChange?.({ fps: this.fps, fishCount: this.fishes.length + this.jellyfishes.length });
    }

    this.update(delta);
    this.render();

    requestAnimationFrame(this.animate);
  }

  private update(delta: number): void {
    // 1. Update caustics pattern
    this.causticsRenderer.update(this.totalTime);

    // 2. Update food pellets
    this.foodManager.update(delta, this.height);

    // 3. Update bubbles & particulates
    this.bubbleManager.update(delta, this.width, this.height, this.bubbleDensity);

    // 4. Update ripples
    this.rippleManager.update(delta);

    // 5. Update fish physics & steering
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
        delta
      );
      fish.update(delta);
    }

    // 6. Update jellyfishes
    for (const jelly of this.jellyfishes) {
      jelly.update(delta, this.width, this.height);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const theme = this.currentTheme;
    const isBio = this.lightingMode === 'bioluminescent';

    ctx.clearRect(0, 0, w, h);

    // 1. Deep Ocean Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 60, 0, h);
    bgGrad.addColorStop(0, theme.bgGradient[0]);
    bgGrad.addColorStop(0.5, theme.bgGradient[1]);
    bgGrad.addColorStop(1, theme.bgGradient[2]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Animated Caustics Grid
    this.causticsRenderer.draw(ctx, w, h, theme.causticAlpha);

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

    // 6. Ambient Bubbles & Floating Plankton
    this.bubbleManager.draw(ctx, isBio);

    // 7. Sinking Food Pellets / Flakes
    this.foodManager.draw(ctx);

    // 8. Midground Fish & Creatures (Depth 1)
    for (const jelly of this.jellyfishes) {
      jelly.draw(ctx, this.selectedEntity === jelly, isBio);
    }
    for (const fish of this.fishes) {
      if (fish.depthLayer === 1) {
        fish.draw(ctx, this.selectedEntity === fish, isBio);
      }
    }

    // 9. Foreground Fish (Depth 2)
    for (const fish of this.fishes) {
      if (fish.depthLayer === 2) {
        fish.draw(ctx, this.selectedEntity === fish, isBio);
      }
    }

    // 10. Sand Bed & Decorative Pebbles
    this.decorRenderer.drawSandBed(ctx, w, h, theme.sandColor, theme.sandDarkColor);

    // 11. Foreground Plants (swaying in front of sand and fish)
    this.decorRenderer.drawForegroundPlants(ctx, this.totalTime, fishPoints);

    // 12. Water Surface Waves & Ambient Air
    this.decorRenderer.drawWaterSurface(ctx, w, this.totalTime);

    // 13. Glass Taps & Splash Ripples
    this.rippleManager.draw(ctx);

    // 14. Subtle Glass Rim Vignette
    this.drawGlassVignette(ctx, w, h);
  }

  private drawGlassVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    // Inner glass edge highlights
    const rimGrad = ctx.createLinearGradient(0, 0, 0, h);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    rimGrad.addColorStop(0.1, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(0.9, 'rgba(0, 0, 0, 0)');
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0.35)');

    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, w, h);

    // Side edge reflections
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
