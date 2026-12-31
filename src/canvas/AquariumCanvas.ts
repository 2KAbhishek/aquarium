import {
  LightingMode,
  ToolMode,
  TankThemeConfig,
  FishSpeciesId,
  AquariumSettings
} from '../types.ts';
import { THEMES, THEME_ORDER } from '../config/Themes.ts';
import { settingsStore } from '../config/SettingsStore.ts';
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
import { Octopus } from '../entities/Octopus.ts';
import { Eel } from '../entities/Eel.ts';
import { Squid } from '../entities/Squid.ts';
import { Starfish } from '../entities/Starfish.ts';
import { MantisShrimp } from '../entities/MantisShrimp.ts';
import { TrueCrab } from '../entities/TrueCrab.ts';
import { Nautilus } from '../entities/Nautilus.ts';
import { SeaDragon } from '../entities/SeaDragon.ts';
import { Nudibranch } from '../entities/Nudibranch.ts';
import { Axolotl } from '../entities/Axolotl.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import { WakeEmitter } from '../entities/Plant.ts';
import { FoodManager } from '../entities/Food.ts';
import { BubbleManager } from '../entities/Bubble.ts';
import { RippleManager } from '../canvas/RippleManager.ts';
import { DecorRenderer } from '../canvas/DecorRenderer.ts';
import { CausticsRenderer } from '../canvas/CausticsRenderer.ts';
import { GodRaysRenderer } from '../canvas/GodRaysRenderer.ts';
import { SPECIES_CATALOG } from '../species/SpeciesRegistry.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { getGroundDepthScale, getGroundLaneY } from '../entities/EntityUtils.ts';

export { THEMES };

export type AquaticEntity =
  | Fish
  | Jellyfish
  | SeaTurtle
  | EagleRay
  | Seahorse
  | HermitCrab
  | Pufferfish
  | Cuttlefish
  | CoralShrimp
  | Octopus
  | Eel
  | Squid
  | Starfish
  | MantisShrimp
  | TrueCrab
  | Nautilus
  | SeaDragon
  | Nudibranch
  | Axolotl;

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
  public octopuses: Octopus[] = [];
  public eels: Eel[] = [];
  public squids: Squid[] = [];
  public starfishes: Starfish[] = [];
  public mantisShrimps: MantisShrimp[] = [];
  public trueCrabs: TrueCrab[] = [];
  public nautiluses: Nautilus[] = [];
  public seaDragons: SeaDragon[] = [];
  public nudibranchs: Nudibranch[] = [];
  public axolotls: Axolotl[] = [];

  public selectedEntity: AquaticEntity | null = null;

  public foodManager: FoodManager;
  public bubbleManager: BubbleManager;
  public rippleManager: RippleManager;
  public decorRenderer: DecorRenderer;
  public causticsRenderer: CausticsRenderer;
  public godRaysRenderer: GodRaysRenderer;

  public settings: AquariumSettings;
  public lightingMode: LightingMode;
  public currentTheme: TankThemeConfig;
  public toolMode: ToolMode = 'feed';
  public layoutSeed: number = Math.floor(Math.random() * 999999) + 1;

  public mousePos: Vector2D | null = null;
  public isMouseDown: boolean = false;
  public lastMouseFeedTime: number = 0;

  private lastTime: number = 0;
  private totalTime: number = 0;
  private dayCycleTimer: number = 0;
  public fps: number = 60;
  private fpsFrames: number = 0;
  private fpsLastTime: number = 0;
  private getSandYBound: (x: number) => number;
  private rafId: number = 0;
  private orientationTimer: number = 0;
  private isDestroyed: boolean = false;
  private unsubscribeSettings: () => void;
  private onResizeBound: () => void;
  private onOrientationChangeBound: () => void;
  private onWindowMouseUpBound: () => void;

  // Performance caches (rebuilt only on resize or theme change)
  private cachedBgGrad: CanvasGradient | null = null;
  private cachedBgKey: string = '';
  private vignetteCanvas: HTMLCanvasElement | null = null;
  private cachedVignetteKey: string = '';
  private wakesBuffer: WakeEmitter[] = [];
  private sandPuffs: { x: number; y: number; vx: number; vy: number; r: number; life: number; maxLife: number; isBack: boolean }[] = [];
  private sandPuffTimer: number = 0;

  public onSelectEntity?: (entity: AquaticEntity | null) => void;
  public onStatsChange?: (stats: { fps: number; fishCount: number }) => void;

  constructor(container: HTMLElement) {
    // Parse optional shareable URL hash (#seed=12345&theme=reef&scape=reef&stock=balanced&plants=1.0)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const validScapes: AquariumSettings['aquascape'][] = ['river', 'reef', 'zen'];
    const validStocks: AquariumSettings['presetStock'][] = ['balanced', 'reef', 'planted', 'serene'];

    const rawSeed = hashParams.get('seed');
    const parsedSeed = rawSeed ? parseInt(rawSeed, 10) : NaN;
    if (Number.isFinite(parsedSeed) && parsedSeed > 0) {
      this.layoutSeed = parsedSeed;
    }

    const rawTheme = hashParams.get('theme') as LightingMode | null;
    const rawScape = hashParams.get('scape') as AquariumSettings['aquascape'] | null;
    const rawStock = hashParams.get('stock') as AquariumSettings['presetStock'] | null;
    const rawPlants = hashParams.get('plants');
    const parsedPlants = rawPlants !== null ? parseFloat(rawPlants) : NaN;

    const chosenTheme =
      rawTheme && THEME_ORDER.includes(rawTheme)
        ? rawTheme
        : THEME_ORDER[Math.floor(Math.random() * THEME_ORDER.length)];
    const chosenScape =
      rawScape && validScapes.includes(rawScape)
        ? rawScape
        : validScapes[Math.floor(Math.random() * validScapes.length)];
    const chosenStock =
      rawStock && validStocks.includes(rawStock)
        ? rawStock
        : validStocks[Math.floor(Math.random() * validStocks.length)];
    const chosenPlantDensity = Number.isFinite(parsedPlants)
      ? Math.round(Math.max(0.3, Math.min(1.6, parsedPlants)) * 10) / 10
      : Math.round((0.65 + Math.random() * 0.7) * 10) / 10;

    // Randomize the living aquarium scene on every fresh init unless overridden by a share URL hash
    settingsStore.replace({
      lightingMode: chosenTheme,
      aquascape: chosenScape,
      presetStock: chosenStock,
      plantDensity: chosenPlantDensity
    });

    this.settings = { ...settingsStore.get() };
    this.lightingMode = this.settings.lightingMode;
    this.currentTheme = THEMES[this.lightingMode] || THEMES.planted;

    soundManager.setVolume(this.settings.ambientVolume);
    soundManager.setSfxEnabled(this.settings.sfxEnabled);
    soundManager.setSoundMode(this.settings.soundMode);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'aquarium-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;

    this.foodManager = new FoodManager();
    this.rippleManager = new RippleManager();
    this.decorRenderer = new DecorRenderer();
    this.causticsRenderer = new CausticsRenderer();
    this.godRaysRenderer = new GodRaysRenderer();
    this.getSandYBound = (x: number) => this.decorRenderer.getSandY(x, this.height, this.width);

    this.resize();
    this.bubbleManager = new BubbleManager(this.width, this.height);
    this.bubbleManager.setAirstones(this.decorRenderer.airstoneXRatios);

    this.unsubscribeSettings = settingsStore.subscribe((next, key) => {
      this.settings = { ...next };
      this.lightingMode = next.lightingMode;
      this.currentTheme = THEMES[this.lightingMode] || THEMES.planted;

      if (key === 'ambientVolume') soundManager.setVolume(next.ambientVolume);
      if (key === 'sfxEnabled') soundManager.setSfxEnabled(next.sfxEnabled);
      if (key === 'soundMode') soundManager.setSoundMode(next.soundMode);

      if (
        !key ||
        key === 'lightingMode' ||
        key === 'aquascape' ||
        key === 'plantDensity'
      ) {
        this.rebuildDecor();
      }
      if (!key || key === 'presetStock') {
        this.applyStockPreset(next.presetStock);
      }
    });

    this.onResizeBound = () => this.resize();
    this.onOrientationChangeBound = () => {
      clearTimeout(this.orientationTimer);
      this.orientationTimer = window.setTimeout(() => this.resize(), 150);
    };
    this.onWindowMouseUpBound = () => {
      this.isMouseDown = false;
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onOrientationChangeBound);
    this.setupEventListeners();
    this.applyStockPreset(this.settings.presetStock);

    this.animate = this.animate.bind(this);
    this.rafId = requestAnimationFrame(this.animate);
  }

  public destroy(): void {
    this.isDestroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    clearTimeout(this.orientationTimer);
    this.unsubscribeSettings();
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onOrientationChangeBound);
    window.removeEventListener('mouseup', this.onWindowMouseUpBound);
    this.canvas.remove();
  }

  private rebuildDecor(): void {
    this.decorRenderer.configure(
      this.width,
      this.height,
      this.currentTheme,
      this.settings.aquascape,
      this.settings.plantDensity,
      this.layoutSeed
    );
    if (this.bubbleManager) {
      this.bubbleManager.setAirstones(this.decorRenderer.airstoneXRatios);
    }
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect() || {
      width: window.innerWidth,
      height: window.innerHeight
    };

    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.rebuildDecor();
  }

  public randomizeTank(): void {
    this.layoutSeed = Math.floor(Math.random() * 99999) + 1;
    this.rebuildDecor();
    this.applyStockPreset(this.settings.presetStock);
    this.rippleManager.addRipple(this.width * 0.5, this.height * 0.3, 180, false);
  }

  public getShareUrl(): string {
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams({
      seed: String(this.layoutSeed),
      theme: this.lightingMode,
      scape: this.settings.aquascape,
      stock: this.settings.presetStock,
      plants: String(this.settings.plantDensity)
    });
    return `${base}#${params.toString()}`;
  }

  /**
   * Feeds every creature in the tank by scattering surface pellets across the water
   * plus targeted drops near bottom-dwelling species.
   */
  public feedAll(): void {
    soundManager.init();
    const surfaceY = this.decorRenderer.getSurfaceY(this.height);
    const dropCount = Math.max(5, Math.min(9, Math.ceil(this.width / 160)));

    for (let i = 0; i < dropCount; i++) {
      const x = this.width * (0.1 + (i / (dropCount - 1)) * 0.8) + (Math.random() - 0.5) * 32;
      this.foodManager.dropFood(x, surfaceY + 12 + Math.random() * 14, 2);
      this.rippleManager.addRipple(x, surfaceY + 18, 65, false);
    }

    // Targeted gentle sinking drops right near bottom scavengers
    const groundCreatures: AquaticEntity[] = [
      ...this.crabs,
      ...this.trueCrabs,
      ...this.shrimps,
      ...this.mantisShrimps,
      ...this.nudibranchs,
      ...this.starfishes
    ];
    for (const entity of groundCreatures) {
      const fx = Math.max(40, Math.min(this.width - 40, entity.pos.x + (Math.random() - 0.5) * 28));
      const fy = Math.max(surfaceY + 40, entity.pos.y - 75);
      this.foodManager.dropFood(fx, fy, 1);
    }

    soundManager.playWaterDrop();
    window.setTimeout(() => soundManager.playWaterDrop(), 110);
    window.setTimeout(() => soundManager.playWaterDrop(), 230);
  }

  public takeSnapshot(): void {
    try {
      const link = document.createElement('a');
      link.download = `aquarium-${this.lightingMode}-${Date.now()}.png`;
      link.href = this.canvas.toDataURL('image/png');
      link.click();
    } catch {
      // Ignore snapshot errors
    }
  }

  private setupEventListeners(): void {
    const getPos = (e: MouseEvent | Touch): Vector2D => {
      const rect = this.canvas.getBoundingClientRect();
      return new Vector2D(e.clientX - rect.left, e.clientY - rect.top);
    };

    this.canvas.addEventListener('mousemove', (e) => {
      this.mousePos = getPos(e);

      const hovered = this.findEntityAt(this.mousePos.x, this.mousePos.y, 6);
      if (hovered) {
        this.canvas.style.cursor = 'pointer';
      } else if (this.toolMode === 'feed') {
        this.canvas.style.cursor = 'crosshair';
      } else if (this.toolMode === 'hand') {
        this.canvas.style.cursor = 'grab';
      } else if (this.toolMode === 'tap') {
        this.canvas.style.cursor = 'cell';
      } else {
        this.canvas.style.cursor = 'default';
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

    window.addEventListener('mouseup', this.onWindowMouseUpBound);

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
    const hitTolerance = isTouch ? 18 : 6;
    const clicked = this.findEntityAt(pos.x, pos.y, hitTolerance);

    if (this.selectedEntity && !clicked) {
      this.selectedEntity = null;
      this.onSelectEntity?.(null);
    } else if (clicked && clicked !== this.selectedEntity) {
      this.selectedEntity = clicked;
      this.onSelectEntity?.(this.selectedEntity);
      soundManager.playFishDart();
      this.rippleManager.addRipple(pos.x, pos.y, 60, false);

      if (clicked instanceof Pufferfish && this.toolMode === 'hand') {
        clicked.startle();
      }
      return;
    } else if (clicked && clicked === this.selectedEntity) {
      soundManager.playFishDart();
      this.rippleManager.addRipple(pos.x, pos.y, 60, false);
      if (this.toolMode === 'hand') {
        clicked.hunger = Math.min(100, clicked.hunger + 10);
        clicked.mood = 'happy';
        clicked.heartTimer = 2.0;
        if (clicked instanceof Pufferfish) clicked.startle();
      }
      return;
    }

    if (this.toolMode === 'feed') {
      this.foodManager.dropFood(pos.x, pos.y, 4);
      this.rippleManager.addRipple(pos.x, pos.y, 70, false);
      this.lastMouseFeedTime = performance.now();
    } else if (this.toolMode === 'tap') {
      this.rippleManager.addRipple(pos.x, pos.y, 210, true);
      for (const p of this.puffers) {
        if (Math.hypot(p.pos.x - pos.x, p.pos.y - pos.y) < 220) {
          p.startle();
        }
      }
    } else if (this.toolMode === 'hand') {
      this.rippleManager.addRipple(pos.x, pos.y, 55, false);
    }
  }

  public *getAllEntities(): IterableIterator<AquaticEntity> {
    yield* this.starfishes;
    yield* this.nudibranchs;
    yield* this.crabs;
    yield* this.trueCrabs;
    yield* this.shrimps;
    yield* this.mantisShrimps;
    yield* this.eels;
    yield* this.octopuses;
    yield* this.nautiluses;
    yield* this.puffers;
    yield* this.cuttlefishes;
    yield* this.turtles;
    yield* this.axolotls;
    yield* this.rays;
    yield* this.seahorses;
    yield* this.seaDragons;
    yield* this.squids;
    yield* this.fishes;
    yield* this.jellyfishes;
  }

  private findEntityAt(x: number, y: number, tolerance: number = 0): AquaticEntity | null {
    const s = this.settings.creatureScale;
    for (const entity of this.getAllEntities()) {
      if (entity instanceof Fish) {
        if (entity.isPointInside(x, y, tolerance, s)) return entity;
      } else if (entity.isPointInside(x, y, tolerance)) {
        return entity;
      }
    }
    return null;
  }

  public clearAllLife(): void {
    this.fishes = [];
    this.jellyfishes = [];
    this.turtles = [];
    this.rays = [];
    this.seahorses = [];
    this.crabs = [];
    this.puffers = [];
    this.cuttlefishes = [];
    this.shrimps = [];
    this.octopuses = [];
    this.eels = [];
    this.squids = [];
    this.starfishes = [];
    this.mantisShrimps = [];
    this.trueCrabs = [];
    this.nautiluses = [];
    this.seaDragons = [];
    this.nudibranchs = [];
    this.axolotls = [];
    nameRegistry.reset();
    this.selectedEntity = null;
    this.onSelectEntity?.(null);
  }

  public applyStockPreset(preset: AquariumSettings['presetStock']): void {
    this.clearAllLife();

    const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
    const pickShuffled = <T>(arr: readonly T[], count: number): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, Math.min(count, copy.length));
    };

    // Scale initial population smoothly by viewport size so mobile isn't cramped and ultrawide isn't sparse
    const refArea = 1280 * 720;
    const vw = Math.max(320, this.width);
    const vh = Math.max(320, this.height);
    const areaScale = Math.max(0.48, Math.min(1.7, Math.sqrt((vw * vh) / refArea)));
    const widthScale = Math.max(0.46, Math.min(1.7, vw / 1280));
    const scaledInt = (min: number, max: number, factor: number, floor = 1) =>
      Math.max(floor, Math.round(randInt(min, max) * factor));

    const list: FishSpeciesId[] = [];
    const MIN_SWIMMERS = Math.max(7, Math.round(16 * areaScale));
    const MIN_BOTTOM = Math.max(3, Math.round(6 * widthScale));
    const ALL_BOTTOM_IDS: FishSpeciesId[] = [
      'blue-sea-star', 'choc-chip-star', 'red-knobbed-star', 'hermit-crab', 'coral-shrimp', 'cleaner-shrimp',
      'peacock-mantis-shrimp', 'blue-crab', 'pom-pom-crab', 'red-reef-crab',
      'blue-nudibranch', 'spanish-dancer'
    ];
    const ALL_SWIMMER_FALLBACKS: FishSpeciesId[] = [
      'neon-tetra', 'cardinal-tetra', 'rummy-nose-tetra', 'harlequin-rasbora',
      'clownfish', 'blue-tang', 'yellow-tang', 'lyretail-anthias', 'bannerfish',
      'banggai-cardinal', 'pajama-cardinal', 'three-stripe-damsel', 'royal-gramma',
      'firefish-goby', 'discus', 'pearl-gourami', 'clown-loach', 'glass-catfish'
    ];
    const bottomSet = new Set<FishSpeciesId>(ALL_BOTTOM_IDS);
    let swimmerCount = 0;
    let bottomCount = 0;
    const pushId = (id: FishSpeciesId) => {
      list.push(id);
      if (bottomSet.has(id)) bottomCount++;
      else swimmerCount++;
    };

    const addSchools = (pool: FishSpeciesId[], speciesCount: number, minSize: number, maxSize: number) => {
      for (const id of pickShuffled(pool, speciesCount)) {
        const n = randInt(minSize, maxSize);
        for (let i = 0; i < n; i++) pushId(id);
      }
    };
    const addSingles = (pool: FishSpeciesId[], count: number, maxPerSpecies = 1) => {
      for (const id of pickShuffled(pool, count)) {
        const n = maxPerSpecies > 1 ? randInt(1, maxPerSpecies) : 1;
        for (let i = 0; i < n; i++) pushId(id);
      }
    };

    const schoolMin = Math.max(2, Math.round(3 * Math.min(1.25, areaScale)));
    const schoolMax = Math.max(3, Math.round(5 * Math.min(1.25, areaScale)));

    switch (preset) {
      case 'planted': {
        const schools: FishSpeciesId[] = [
          'neon-tetra', 'cardinal-tetra', 'rummy-nose-tetra', 'harlequin-rasbora',
          'cherry-barb', 'clown-loach', 'glass-catfish'
        ];
        const features: FishSpeciesId[] = [
          'discus', 'pearl-gourami', 'kohaku-koi', 'goldfish', 'betta',
          'axolotl', 'leafy-sea-dragon', 'seahorse'
        ];
        const bottom: FishSpeciesId[] = [
          'coral-shrimp', 'cleaner-shrimp', 'hermit-crab', 'pom-pom-crab',
          'red-reef-crab', 'blue-nudibranch', 'spanish-dancer', 'blue-sea-star', 'red-knobbed-star'
        ];
        addSchools(schools, scaledInt(2, 3, areaScale), schoolMin + 1, schoolMax + 1);
        addSingles(features, scaledInt(3, 5, areaScale), 2);
        addSingles(bottom, scaledInt(6, 7, widthScale, MIN_BOTTOM));
        break;
      }
      case 'reef': {
        const schools: FishSpeciesId[] = [
          'bannerfish', 'lyretail-anthias', 'banggai-cardinal', 'pajama-cardinal',
          'three-stripe-damsel', 'clownfish'
        ];
        const swimmers: FishSpeciesId[] = [
          'blue-tang', 'powder-blue-tang', 'purple-tang', 'yellow-tang',
          'queen-angelfish', 'emperor-angelfish', 'regal-angelfish', 'flame-angelfish',
          'copperband-butterfly', 'foxface', 'harlequin-tuskfish', 'clown-triggerfish',
          'longhorn-cowfish', 'firefish-goby', 'royal-gramma', 'mandarin',
          'yellow-boxfish', 'pufferfish'
        ];
        const specials: FishSpeciesId[] = [
          'sea-turtle', 'spotted-eagle-ray', 'manta-ray', 'blue-spotted-ray',
          'reef-octopus', 'blue-ring-octopus', 'dumbo-octopus', 'chambered-nautilus',
          'leafy-sea-dragon', 'ribbon-eel', 'moray-eel', 'reef-squid', 'cuttlefish'
        ];
        const bottom: FishSpeciesId[] = [...ALL_BOTTOM_IDS];
        addSchools(schools, scaledInt(2, 3, areaScale), schoolMin, Math.max(schoolMin, schoolMax - 1));
        addSingles(swimmers, scaledInt(6, 8, areaScale));
        addSingles(specials, scaledInt(3, 5, areaScale));
        addSingles(bottom, scaledInt(6, 8, widthScale, MIN_BOTTOM));
        break;
      }
      case 'serene': {
        const schools: FishSpeciesId[] = ['rummy-nose-tetra', 'cardinal-tetra', 'neon-tetra', 'glass-catfish'];
        const calm: FishSpeciesId[] = [
          'moon-jellyfish', 'golden-jellyfish', 'sea-turtle', 'spotted-eagle-ray', 'manta-ray',
          'blue-spotted-ray', 'axolotl', 'seahorse', 'leafy-sea-dragon', 'chambered-nautilus',
          'dumbo-octopus', 'kohaku-koi', 'goldfish', 'pearl-gourami'
        ];
        const bottom: FishSpeciesId[] = [
          'blue-sea-star', 'choc-chip-star', 'red-knobbed-star', 'blue-nudibranch', 'spanish-dancer',
          'pom-pom-crab', 'cleaner-shrimp', 'hermit-crab'
        ];
        addSchools(schools, scaledInt(2, 2, areaScale), schoolMin + 1, schoolMax + 1);
        addSingles(calm, scaledInt(5, 6, areaScale));
        addSingles(bottom, scaledInt(6, 7, widthScale, MIN_BOTTOM));
        break;
      }
      case 'balanced':
      default: {
        const schools: FishSpeciesId[] = [
          'neon-tetra', 'cardinal-tetra', 'rummy-nose-tetra', 'harlequin-rasbora',
          'lyretail-anthias', 'bannerfish', 'banggai-cardinal', 'pajama-cardinal',
          'three-stripe-damsel', 'cherry-barb', 'clown-loach', 'glass-catfish'
        ];
        const swimmers: FishSpeciesId[] = [
          'clownfish', 'blue-tang', 'powder-blue-tang', 'purple-tang', 'yellow-tang',
          'queen-angelfish', 'emperor-angelfish', 'regal-angelfish', 'flame-angelfish',
          'copperband-butterfly', 'discus', 'moorish-idol', 'pearl-gourami', 'mandarin',
          'firefish-goby', 'yellow-boxfish', 'longhorn-cowfish', 'clown-triggerfish',
          'betta', 'foxface', 'harlequin-tuskfish', 'royal-gramma',
          'kohaku-koi', 'goldfish', 'lionfish', 'pufferfish'
        ];
        const specials: FishSpeciesId[] = [
          'reef-shark', 'sea-turtle', 'spotted-eagle-ray', 'manta-ray', 'blue-spotted-ray',
          'axolotl', 'moon-jellyfish', 'golden-jellyfish', 'reef-octopus', 'blue-ring-octopus',
          'dumbo-octopus', 'chambered-nautilus', 'leafy-sea-dragon', 'ribbon-eel', 'moray-eel',
          'reef-squid', 'cuttlefish', 'seahorse'
        ];
        const bottom: FishSpeciesId[] = [...ALL_BOTTOM_IDS];
        addSchools(schools, scaledInt(2, 3, areaScale), schoolMin, schoolMax);
        addSingles(swimmers, scaledInt(6, 9, areaScale));
        addSingles(specials, scaledInt(3, 5, areaScale));
        addSingles(bottom, scaledInt(6, 8, widthScale, MIN_BOTTOM));
        break;
      }
    }

    // Hard safety floors scaled to the current viewport size
    if (bottomCount < MIN_BOTTOM) {
      const missing = pickShuffled(ALL_BOTTOM_IDS.filter((id) => !list.includes(id)), MIN_BOTTOM - bottomCount);
      for (const id of missing) pushId(id);
      while (bottomCount < MIN_BOTTOM) {
        pushId(ALL_BOTTOM_IDS[Math.floor(Math.random() * ALL_BOTTOM_IDS.length)]);
      }
    }
    if (swimmerCount < MIN_SWIMMERS) {
      while (swimmerCount < MIN_SWIMMERS) {
        pushId(ALL_SWIMMER_FALLBACKS[Math.floor(Math.random() * ALL_SWIMMER_FALLBACKS.length)]);
      }
    }

    for (const id of list) {
      const randomScale = Math.round((0.78 + Math.random() * 0.44) * 100) / 100;
      this.addEntity(id, { scale: randomScale });
    }
    this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
  }

  public populateInitialLife(): void {
    this.applyStockPreset(this.settings.presetStock);
  }

  public getTotalCreatureCount(): number {
    return (
      this.fishes.length +
      this.jellyfishes.length +
      this.turtles.length +
      this.axolotls.length +
      this.rays.length +
      this.seahorses.length +
      this.crabs.length +
      this.puffers.length +
      this.cuttlefishes.length +
      this.shrimps.length +
      this.octopuses.length +
      this.eels.length +
      this.squids.length +
      this.starfishes.length +
      this.mantisShrimps.length +
      this.trueCrabs.length +
      this.nautiluses.length +
      this.seaDragons.length +
      this.nudibranchs.length
    );
  }

  private pickSpacedBottomX(minFrac: number, maxFrac: number, minRadius: number): number {
    const pad = Math.max(64, this.width * minFrac);
    const maxX = Math.max(pad + 20, this.width * maxFrac);
    const existingXs: number[] = [];
    for (const c of this.crabs) existingXs.push(c.pos.x);
    for (const c of this.trueCrabs) existingXs.push(c.pos.x);
    for (const s of this.shrimps) existingXs.push(s.pos.x);
    for (const m of this.mantisShrimps) existingXs.push(m.pos.x);
    for (const n of this.nudibranchs) existingXs.push(n.pos.x);
    for (const st of this.starfishes) existingXs.push(st.pos.x);

    let bestX = pad + Math.random() * (maxX - pad);
    let bestClear = -1;
    for (let attempt = 0; attempt < 20; attempt++) {
      const cx = pad + Math.random() * (maxX - pad);
      let nearest = Infinity;
      for (let i = 0; i < existingXs.length; i++) {
        const d = Math.abs(cx - existingXs[i]);
        if (d < nearest) nearest = d;
      }
      if (nearest > minRadius * 2.15) return cx;
      if (nearest > bestClear) {
        bestClear = nearest;
        bestX = cx;
      }
    }
    return bestX;
  }

  private pickSpacedSwimmerPoint(
    padX: number,
    yMin: number,
    yMax: number,
    estRadius: number
  ): { x: number; y: number } {
    const spanX = Math.max(60, this.width - padX * 2);
    const spanY = Math.max(60, yMax - yMin);
    const swimmers = [
      ...this.fishes,
      ...this.jellyfishes,
      ...this.turtles,
      ...this.axolotls,
      ...this.rays,
      ...this.seahorses,
      ...this.seaDragons,
      ...this.nautiluses,
      ...this.puffers,
      ...this.cuttlefishes,
      ...this.octopuses,
      ...this.eels,
      ...this.squids
    ];

    let bestX = padX + Math.random() * spanX;
    let bestY = yMin + Math.random() * spanY;
    let bestClear = -1;

    for (let attempt = 0; attempt < 18; attempt++) {
      const cx = padX + Math.random() * spanX;
      const cy = yMin + Math.random() * spanY;
      let nearest = Infinity;
      for (let i = 0; i < swimmers.length; i++) {
        const other = swimmers[i];
        const otherR = other.species.baseLength * other.scale * 0.45;
        const d = Math.hypot(cx - other.pos.x, cy - other.pos.y) - otherR;
        if (d < nearest) nearest = d;
      }
      if (nearest > estRadius * 1.45) return { x: cx, y: cy };
      if (nearest > bestClear) {
        bestClear = nearest;
        bestX = cx;
        bestY = cy;
      }
    }
    return { x: bestX, y: bestY };
  }

  public addEntity(speciesId: FishSpeciesId, options?: { name?: string; scale?: number }): AquaticEntity {
    const spec = SPECIES_CATALOG[speciesId];
    const surfaceY = this.decorRenderer.getSurfaceY(this.height);
    const padX = Math.max(90, this.width * 0.12);
    const yMin = surfaceY + 70;
    const yMax = Math.max(yMin + 60, this.height - Math.max(164, this.height * 0.24));
    const spawnPt = this.pickSpacedSwimmerPoint(padX, yMin, yMax, spec.baseLength * 0.55);
    const x = spawnPt.x;
    const y = spawnPt.y;

    let entity: AquaticEntity;

    switch (spec.category) {
      case 'octopus': {
        const octo = new Octopus(spec, x, y, options);
        this.octopuses.push(octo);
        entity = octo;
        break;
      }
      case 'nautilus': {
        const naut = new Nautilus(spec, x, y, options);
        naut.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.nautiluses.push(naut);
        entity = naut;
        break;
      }
      case 'seadragon': {
        const dragon = new SeaDragon(spec, x, y, options);
        dragon.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.seaDragons.push(dragon);
        entity = dragon;
        break;
      }
      case 'mantis-shrimp': {
        const mx = this.pickSpacedBottomX(0.12, 0.88, 36);
        const lane = Math.random();
        const my = getGroundLaneY(this.decorRenderer.getSandY(mx, this.height, this.width), lane) + 2;
        const mantis = new MantisShrimp(spec, mx, my, { ...options, depthLane: lane });
        this.mantisShrimps.push(mantis);
        entity = mantis;
        break;
      }
      case 'true-crab': {
        const cx = this.pickSpacedBottomX(0.1, 0.9, 34);
        const lane = Math.random();
        const cy = getGroundLaneY(this.decorRenderer.getSandY(cx, this.height, this.width), lane) + 2;
        const tcrab = new TrueCrab(spec, cx, cy, { ...options, depthLane: lane });
        this.trueCrabs.push(tcrab);
        entity = tcrab;
        break;
      }
      case 'nudibranch': {
        const nx = this.pickSpacedBottomX(0.12, 0.88, 28);
        const lane = Math.random();
        const ny = getGroundLaneY(this.decorRenderer.getSandY(nx, this.height, this.width), lane) + 1;
        const nudi = new Nudibranch(spec, nx, ny, { ...options, depthLane: lane });
        this.nudibranchs.push(nudi);
        entity = nudi;
        break;
      }
      case 'eel': {
        const eel = new Eel(spec, x, Math.max(this.height * 0.46, y), options);
        this.eels.push(eel);
        entity = eel;
        break;
      }
      case 'squid': {
        const squid = new Squid(spec, x, Math.min(this.height * 0.48, y), options);
        squid.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.squids.push(squid);
        entity = squid;
        break;
      }
      case 'starfish': {
        const sx = this.pickSpacedBottomX(0.1, 0.9, 30);
        const lane = Math.random();
        const sy = getGroundLaneY(this.decorRenderer.getSandY(sx, this.height, this.width), lane) + 1;
        const star = new Starfish(spec, sx, sy, { ...options, depthLane: lane });
        this.starfishes.push(star);
        entity = star;
        break;
      }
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
        const sx = this.pickSpacedBottomX(0.12, 0.88, 30);
        const lane = Math.random();
        const sy = getGroundLaneY(this.decorRenderer.getSandY(sx, this.height, this.width), lane) + 2;
        const shrimp = new CoralShrimp(spec, sx, sy, { ...options, depthLane: lane });
        this.shrimps.push(shrimp);
        entity = shrimp;
        break;
      }
      case 'turtle': {
        const turtle = new SeaTurtle(spec, x, y, options);
        turtle.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.turtles.push(turtle);
        entity = turtle;
        break;
      }
      case 'axolotl': {
        const ay = Math.max(this.height * 0.5, y);
        const axolotl = new Axolotl(spec, x, ay, options);
        this.axolotls.push(axolotl);
        entity = axolotl;
        break;
      }
      case 'ray': {
        const ray = new EagleRay(spec, x, y, options);
        ray.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.rays.push(ray);
        entity = ray;
        break;
      }
      case 'seahorse': {
        const seahorse = new Seahorse(spec, x, y, options);
        seahorse.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.seahorses.push(seahorse);
        entity = seahorse;
        break;
      }
      case 'crab': {
        const cx = this.pickSpacedBottomX(0.12, 0.88, 32);
        const lane = Math.random();
        const cy = getGroundLaneY(this.decorRenderer.getSandY(cx, this.height, this.width), lane) + 1;
        const crab = new HermitCrab(spec, cx, cy, { ...options, depthLane: lane });
        this.crabs.push(crab);
        entity = crab;
        break;
      }
      case 'jellyfish': {
        const jelly = new Jellyfish(spec, x, y, options);
        jelly.depthLayer = Math.random() < 0.35 ? 0 : 1;
        this.jellyfishes.push(jelly);
        entity = jelly;
        break;
      }
      case 'shark':
      case 'fish':
      default: {
        const depth =
          speciesId === 'neon-tetra' || speciesId === 'cardinal-tetra' || speciesId === 'rummy-nose-tetra'
            ? (Math.random() < 0.35 ? 0 : 1)
            : speciesId === 'reef-shark'
              ? 0
              : Math.random() < 0.25
                ? 0
                : Math.random() < 0.68
                  ? 1
                  : 2;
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
    const removeFromArray = <T extends AquaticEntity>(arr: T[]) => {
      const idx = arr.indexOf(entity as T);
      if (idx !== -1) {
        arr.splice(idx, 1);
        return true;
      }
      return false;
    };

    const removed =
      removeFromArray(this.fishes) ||
      removeFromArray(this.jellyfishes) ||
      removeFromArray(this.turtles) ||
      removeFromArray(this.axolotls) ||
      removeFromArray(this.rays) ||
      removeFromArray(this.seahorses) ||
      removeFromArray(this.crabs) ||
      removeFromArray(this.puffers) ||
      removeFromArray(this.cuttlefishes) ||
      removeFromArray(this.shrimps) ||
      removeFromArray(this.octopuses) ||
      removeFromArray(this.eels) ||
      removeFromArray(this.squids) ||
      removeFromArray(this.starfishes) ||
      removeFromArray(this.mantisShrimps) ||
      removeFromArray(this.trueCrabs) ||
      removeFromArray(this.nautiluses) ||
      removeFromArray(this.seaDragons) ||
      removeFromArray(this.nudibranchs);

    if (this.selectedEntity === entity) {
      this.selectedEntity = null;
      this.onSelectEntity?.(null);
    }

    if (removed) {
      nameRegistry.release(entity.name);
      this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
    }
  }

  public setLightingMode(mode: LightingMode): void {
    settingsStore.update('lightingMode', mode);
  }

  private animate(timestamp: number): void {
    if (this.isDestroyed) return;
    if (!this.lastTime) {
      this.lastTime = timestamp;
      this.fpsLastTime = timestamp;
    }

    const delta = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    this.totalTime += delta;

    // Auto day/night cycle every ~28 seconds when enabled
    if (this.settings.autoDayNight) {
      this.dayCycleTimer += delta;
      if (this.dayCycleTimer >= 28) {
        this.dayCycleTimer = 0;
        const idx = THEME_ORDER.indexOf(this.lightingMode);
        const nextMode = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
        settingsStore.update('lightingMode', nextMode);
      }
    }

    this.fpsFrames++;
    if (timestamp - this.fpsLastTime >= 1000) {
      this.fps = Math.round((this.fpsFrames * 1000) / (timestamp - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = timestamp;
      this.onStatsChange?.({ fps: this.fps, fishCount: this.getTotalCreatureCount() });
    }

    this.update(delta);
    this.render();

    this.rafId = requestAnimationFrame(this.animate);
  }

  private update(delta: number): void {
    const surfaceY = this.decorRenderer.getSurfaceY(this.height);
    const s = this.settings;

    const rocks = this.decorRenderer.getGroundObstacles();
    const airstones = this.decorRenderer.getAirstonePositions();

    this.foodManager.update(delta, this.height, s.currentStrength, this.getSandYBound, rocks);
    this.bubbleManager.update(
      delta,
      this.width,
      this.height,
      surfaceY,
      s.bubbleDensity,
      s.currentStrength,
      this.getSandYBound
    );
    this.rippleManager.update(delta);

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
        this.decorRenderer.anemones,
        surfaceY,
        rocks
      );
      fish.update(delta, this.width, this.height, s.swimPace, surfaceY);
    }

    const companions = [
      this.jellyfishes,
      this.turtles,
      this.axolotls,
      this.rays,
      this.seahorses,
      this.seaDragons,
      this.nautiluses,
      this.puffers,
      this.cuttlefishes,
      this.octopuses,
      this.eels,
      this.squids
    ];
    for (const group of companions) {
      for (const entity of group) {
        entity.update(delta * s.swimPace, this.width, this.height, this.foodManager.foods);
      }
    }

    for (const crab of this.crabs) {
      crab.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }
    for (const tcrab of this.trueCrabs) {
      tcrab.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }
    for (const shrimp of this.shrimps) {
      shrimp.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }
    for (const mantis of this.mantisShrimps) {
      mantis.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }
    for (const nudi of this.nudibranchs) {
      nudi.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }
    for (const star of this.starfishes) {
      star.update(delta, this.width, this.height, this.foodManager.foods, this.getSandYBound, rocks, airstones);
    }

    // Subtle sand silt puffs kicked up occasionally by scurrying crabs, shrimp & mantis shrimp
    this.sandPuffTimer -= delta;
    if (this.sandPuffTimer <= 0 && this.sandPuffs.length < 24) {
      this.sandPuffTimer = 0.24;
      const walkers = [...this.crabs, ...this.trueCrabs, ...this.shrimps, ...this.mantisShrimps];
      for (let i = 0; i < walkers.length && this.sandPuffs.length < 24; i++) {
        const g = walkers[i];
        if (!g.isWalking || Math.abs(g.vel.x) < 0.14 || Math.random() > 0.32) continue;
        this.sandPuffs.push({
          x: g.pos.x - g.facing * (8 + Math.random() * 8) * g.scale,
          y: g.pos.y + 6 + (Math.random() - 0.5) * 4,
          vx: -g.facing * (6 + Math.random() * 8) + s.currentStrength * 4,
          vy: -(10 + Math.random() * 12),
          r: 1.5 + Math.random() * 2.2,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.55,
          isBack: g.depthLane < 0.35
        });
      }
    }
    for (let i = this.sandPuffs.length - 1; i >= 0; i--) {
      const p = this.sandPuffs[i];
      p.life += delta;
      if (p.life >= p.maxLife) {
        this.sandPuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      p.vx *= 0.96;
      p.vy += 22 * delta; // gentle gravity settle back onto sand
      p.r += delta * 1.4;
    }

    // Gentle cross-species separation keeps creatures from piling on top of one another
    this.resolveSoftOverlaps(delta, companions);

    // Collect smooth velocity & depth-coupled wake emitters from swimmers AND bottom dwellers
    let wakeIdx = 0;
    const pushWake = (
      entity: { pos: Vector2D; vel: Vector2D; species: { baseLength: number }; scale: number },
      depthLayer: number
    ) => {
      const r = Math.max(20, entity.species.baseLength * entity.scale * 0.55);
      if (wakeIdx < this.wakesBuffer.length) {
        const w = this.wakesBuffer[wakeIdx];
        w.x = entity.pos.x;
        w.y = entity.pos.y;
        w.vx = entity.vel.x;
        w.vy = entity.vel.y;
        w.radius = r;
        w.depthLayer = depthLayer;
      } else {
        this.wakesBuffer.push({ x: entity.pos.x, y: entity.pos.y, vx: entity.vel.x, vy: entity.vel.y, radius: r, depthLayer });
      }
      wakeIdx++;
    };
    for (let i = 0; i < this.fishes.length; i++) pushWake(this.fishes[i], this.fishes[i].depthLayer);
    for (let g = 0; g < companions.length; g++) {
      const group = companions[g];
      for (let i = 0; i < group.length; i++) pushWake(group[i], group[i].depthLayer);
    }
    const groundGroups = [this.crabs, this.trueCrabs, this.shrimps, this.mantisShrimps, this.nudibranchs];
    for (let g = 0; g < groundGroups.length; g++) {
      const group = groundGroups[g];
      for (let i = 0; i < group.length; i++) {
        const e = group[i];
        if (Math.abs(e.vel.x) > 0.05) {
          pushWake(e, e.depthLane < 0.35 ? 0 : 2);
        }
      }
    }
    this.wakesBuffer.length = wakeIdx;
    this.decorRenderer.updateFlora(delta, this.wakesBuffer);
  }

  private resolveSoftOverlaps(
    delta: number,
    companionGroups: { pos: Vector2D; vel: Vector2D; species: { baseLength: number }; scale: number; depthLayer: number }[][]
  ): void {
    const dtScale = Math.min(2.0, delta * 60);
    const w = this.width;
    const h = this.height;
    const minY = this.decorRenderer.getSurfaceY(h) + 48;
    const maxSwimmerY = h - Math.max(156, h * 0.23);

    // 1. Swimmers on the same depth layer (fish + pelagic companions)
    const swimmers: { pos: Vector2D; vel: Vector2D; radius: number; depthLayer: number }[] = [];
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      swimmers.push({
        pos: f.pos,
        vel: f.vel,
        radius: Math.max(18, f.species.baseLength * f.scale * this.settings.creatureScale * 0.44),
        depthLayer: f.depthLayer
      });
    }
    for (let g = 0; g < companionGroups.length; g++) {
      const group = companionGroups[g];
      for (let i = 0; i < group.length; i++) {
        const e = group[i];
        swimmers.push({
          pos: e.pos,
          vel: e.vel,
          radius: Math.max(22, e.species.baseLength * e.scale * 0.46),
          depthLayer: e.depthLayer
        });
      }
    }

    for (let i = 0; i < swimmers.length; i++) {
      const a = swimmers[i];
      for (let j = i + 1; j < swimmers.length; j++) {
        const b = swimmers[j];
        if (a.depthLayer !== b.depthLayer) continue;

        let dx = a.pos.x - b.pos.x;
        let dy = a.pos.y - b.pos.y;
        const minDist = (a.radius + b.radius) * 0.9;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minDist * minDist) continue;

        const dist = Math.sqrt(dSq) || 0.01;
        if (dist < 0.05) {
          dx = (i % 2 === 0 ? 1 : -1) * 0.5;
          dy = -0.3;
        }
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        const pushVel = Math.min(0.45, overlap * 0.016) * dtScale;
        a.vel.x += nx * pushVel;
        a.vel.y += ny * pushVel * 0.72;
        b.vel.x -= nx * pushVel;
        b.vel.y -= ny * pushVel * 0.72;

        const nudge = Math.min(1.05, overlap * 0.055 * dtScale);
        a.pos.x = Math.max(58, Math.min(w - 58, a.pos.x + nx * nudge));
        a.pos.y = Math.max(minY, Math.min(maxSwimmerY, a.pos.y + ny * nudge * 0.7));
        b.pos.x = Math.max(58, Math.min(w - 58, b.pos.x - nx * nudge));
        b.pos.y = Math.max(minY, Math.min(maxSwimmerY, b.pos.y - ny * nudge * 0.7));
      }
    }
    // Bottom dwellers roam across independent 2D depth lanes and naturally pass past each other
  }

  private parallaxX: number = 0;

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const theme = this.currentTheme;
    const s = this.settings;
    const isBio = this.lightingMode === 'bioluminescent';
    const surfaceY = this.decorRenderer.getSurfaceY(h);
    const sandApproxTop = h - Math.max(166, h * 0.265);

    // Subtle damped viewer parallax (-1..1): follows pointer or gently breathes while idle
    const targetParallax = this.mousePos
      ? ((this.mousePos.x / Math.max(1, w)) - 0.5) * 2
      : Math.sin(this.totalTime * 0.18) * 0.35;
    this.parallaxX += (targetParallax - this.parallaxX) * 0.04;

    // 1. Physically Accurate Top-Lit Water Depth Gradient (cached per resize/theme)
    const bgKey = `${w}x${h}_${surfaceY}_${theme.id}`;
    if (!this.cachedBgGrad || this.cachedBgKey !== bgKey) {
      const bgGrad = ctx.createLinearGradient(0, surfaceY - 4, 0, h);
      bgGrad.addColorStop(0, theme.bgGradient[0]);
      bgGrad.addColorStop(0.28, theme.bgGradient[1]);
      bgGrad.addColorStop(0.68, theme.bgGradient[2]);
      bgGrad.addColorStop(1, theme.bgGradient[3]);
      this.cachedBgGrad = bgGrad;
      this.cachedBgKey = bgKey;
    }
    ctx.fillStyle = this.cachedBgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Plane 0 — Distant hazy horizon silhouette & kelp/coral pillars
    this.decorRenderer.drawBackSilhouette(ctx, this.parallaxX * -14);

    // 2b. Subtle aerial perspective mist veil separating far horizon from midground ridge
    const [hr, hg, hb] = theme.hazeColor;
    ctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, ${isBio ? 0.09 : 0.13})`;
    ctx.fillRect(0, surfaceY, w, h - surfaceY);

    // 2c. Plane 1 — Mid-distant recessed rock ridge & coral shelves
    this.decorRenderer.drawMidRidge(ctx, this.parallaxX * -7);

    // 3. Soft Feathered Volumetric God Rays
    this.godRaysRenderer.draw(
      ctx,
      w,
      h,
      surfaceY,
      this.totalTime,
      theme.godRayAlpha * s.godRayIntensity,
      theme.rayColor
    );

    // 4. Subtle Upper Water Caustic Shimmer
    this.causticsRenderer.drawWaterCaustics(
      ctx,
      w,
      h,
      surfaceY,
      this.totalTime,
      theme.causticAlpha * s.causticIntensity,
      theme.causticColor,
      s.currentStrength
    );

    // 5. Distant Background Flora (animated smoothly via spring-damper wake physics!)
    this.decorRenderer.drawBackgroundPlants(ctx, this.totalTime, [], s.currentStrength, isBio);

    // 6. Back-layer Marine Snow & Bubbles
    this.bubbleManager.drawBubbles(ctx, 0, isBio);

    // 7. Far Depth Layer Companions & Fish (softly attenuated into background haze!)
    const causticLevel = theme.causticAlpha * s.causticIntensity;
    const drawFarCompanion = (
      entity: { pos: Vector2D; depthLayer: number },
      drawFn: () => void
    ) => {
      if (entity.depthLayer !== 0) return;
      ctx.save();
      ctx.globalAlpha = isBio ? 0.68 : 0.72;
      ctx.translate(entity.pos.x, entity.pos.y);
      ctx.scale(0.8, 0.8);
      ctx.translate(-entity.pos.x, -entity.pos.y);
      drawFn();
      ctx.restore();
    };

    for (const naut of this.nautiluses) drawFarCompanion(naut, () => naut.draw(ctx, this.selectedEntity === naut));
    for (const jelly of this.jellyfishes) drawFarCompanion(jelly, () => jelly.draw(ctx, this.selectedEntity === jelly, isBio));
    for (const ray of this.rays) drawFarCompanion(ray, () => ray.draw(ctx, this.selectedEntity === ray, this.totalTime, causticLevel * 0.7));
    for (const turtle of this.turtles) drawFarCompanion(turtle, () => turtle.draw(ctx, this.selectedEntity === turtle, this.totalTime, causticLevel * 0.7));
    for (const seahorse of this.seahorses) drawFarCompanion(seahorse, () => seahorse.draw(ctx, this.selectedEntity === seahorse));
    for (const dragon of this.seaDragons) drawFarCompanion(dragon, () => dragon.draw(ctx, this.selectedEntity === dragon));
    for (const squid of this.squids) drawFarCompanion(squid, () => squid.draw(ctx, this.selectedEntity === squid, isBio));

    for (const fish of this.fishes) {
      if (fish.depthLayer === 0) {
        fish.draw(ctx, this.selectedEntity === fish, isBio, s.creatureScale, surfaceY, s.showReflections, theme.hazeColor);
      }
    }

    // 8. Atmospheric Water Haze Band (controlled by Water Clarity slider!)
    const turbidity = Math.max(0, Math.min(0.45, (1 - s.waterClarity) * 0.48 + theme.hazeAlpha * 0.25));
    if (turbidity > 0.01) {
      ctx.fillStyle = `rgba(${hr}, ${hg}, ${hb}, ${turbidity})`;
      ctx.fillRect(0, surfaceY, w, h - surfaceY);
    }

    // 8b. Recessed Back & Mid Sand Terraces + Driftwood/Coral (parallax floor depth!)
    const backSandParallax = this.parallaxX * -4.2;
    this.decorRenderer.drawBackSandAndRocks(ctx, backSandParallax);

    type GroundCreature = HermitCrab | TrueCrab | CoralShrimp | MantisShrimp | Nudibranch | Starfish;
    const backGround: GroundCreature[] = [];
    const frontGround: GroundCreature[] = [];
    const pushGround = (entity: GroundCreature) => {
      if (entity.depthLane < 0.35) backGround.push(entity);
      else frontGround.push(entity);
    };
    for (const star of this.starfishes) pushGround(star);
    for (const nudi of this.nudibranchs) pushGround(nudi);
    for (const crab of this.crabs) pushGround(crab);
    for (const tcrab of this.trueCrabs) pushGround(tcrab);
    for (const shrimp of this.shrimps) pushGround(shrimp);
    for (const mantis of this.mantisShrimps) pushGround(mantis);

    const drawGroundCreature = (entity: GroundCreature, isBack: boolean) => {
      const depthScale = getGroundDepthScale(entity.depthLane);
      const laneParallax = backSandParallax * Math.max(0, 1 - entity.depthLane * 2.85);
      ctx.save();
      if (isBack) {
        ctx.globalAlpha = Math.min(0.92, 0.76 + entity.depthLane * 0.45);
      }
      ctx.translate(entity.pos.x + laneParallax, entity.pos.y);
      ctx.scale(depthScale, depthScale);
      ctx.translate(-entity.pos.x, -entity.pos.y);
      if (s.showShadows) {
        entity.drawShadow(ctx, h);
      }
      entity.draw(ctx, this.selectedEntity === entity);
      ctx.restore();
    };

    const drawSandPuffs = (isBackLayer: boolean) => {
      if (this.sandPuffs.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.sandPuffs.length; i++) {
        const p = this.sandPuffs[i];
        if (p.isBack !== isBackLayer) continue;
        const alpha = (1 - p.life / p.maxLife) * (isBackLayer ? 0.22 : 0.34);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = theme.sandTopColor;
        ctx.beginPath();
        ctx.arc(p.x + (isBackLayer ? backSandParallax : 0), p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // 8c. Back-lane bottom dwellers & back rocks painter-sorted by grounded Y
    type DepthDrawItem = { sortY: number; draw: () => void };
    const backItems: DepthDrawItem[] = [];
    for (let i = 0; i < this.decorRenderer.backRocks.length; i++) {
      const rock = this.decorRenderer.backRocks[i];
      backItems.push({
        sortY: rock.baseY,
        draw: () => this.decorRenderer.drawRockSprite(ctx, rock, backSandParallax)
      });
    }
    for (let i = 0; i < backGround.length; i++) {
      const c = backGround[i];
      backItems.push({ sortY: c.pos.y, draw: () => drawGroundCreature(c, true) });
    }
    backItems.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < backItems.length; i++) backItems[i].draw();
    drawSandPuffs(true);

    // 9. Offscreen-Cached Foreground Sloping Sand Bed, Gravel & Airstones
    this.decorRenderer.drawSandAndHardscape(ctx);

    // 10. Perspective-Flattened Dancing Caustics RIGHT ON the Sand!
    this.causticsRenderer.drawSubstrateCaustics(
      ctx,
      w,
      h,
      sandApproxTop,
      this.totalTime,
      causticLevel,
      theme.causticColor,
      s.currentStrength,
      this.getSandYBound
    );

    // 11. Cached Soft Ground Shadows for Swimmers (bottom dwellers render shadows with their depth layer)
    if (s.showShadows) {
      for (const entity of this.getAllEntities()) {
        if (
          entity instanceof Jellyfish ||
          entity instanceof HermitCrab ||
          entity instanceof TrueCrab ||
          entity instanceof CoralShrimp ||
          entity instanceof MantisShrimp ||
          entity instanceof Nudibranch ||
          entity instanceof Starfish
        ) {
          continue;
        }
        const sandY = this.decorRenderer.getSandY(entity.pos.x, h, w);
        if (entity instanceof Fish) {
          entity.drawShadow(ctx, h, sandY, s.creatureScale);
        } else {
          entity.drawShadow(ctx, h, sandY);
        }
      }
    }

    // 12. Foreground Rocks, Sea Anemones & Front-lane Bottom Dwellers (true painter-sorted depth!)
    const frontItems: DepthDrawItem[] = [];
    for (let i = 0; i < this.decorRenderer.frontRocks.length; i++) {
      const rock = this.decorRenderer.frontRocks[i];
      frontItems.push({
        sortY: rock.baseY,
        draw: () => this.decorRenderer.drawRockSprite(ctx, rock, 0)
      });
    }
    for (let i = 0; i < this.decorRenderer.anemones.length; i++) {
      const anemone = this.decorRenderer.anemones[i];
      frontItems.push({
        sortY: anemone.rootY + 4,
        draw: () => anemone.draw(ctx, this.totalTime, s.currentStrength, isBio)
      });
    }
    for (let i = 0; i < frontGround.length; i++) {
      const c = frontGround[i];
      frontItems.push({ sortY: c.pos.y, draw: () => drawGroundCreature(c, false) });
    }
    frontItems.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < frontItems.length; i++) frontItems[i].draw();
    drawSandPuffs(false);

    // 13. Food Pellets & Crumbs
    this.foodManager.draw(ctx);

    // 14. Midground Marine Companions & Fish
    for (const eel of this.eels) eel.draw(ctx, this.selectedEntity === eel, isBio);
    for (const octo of this.octopuses) octo.draw(ctx, this.selectedEntity === octo, isBio);
    for (const naut of this.nautiluses) if (naut.depthLayer !== 0) naut.draw(ctx, this.selectedEntity === naut);
    for (const jelly of this.jellyfishes) if (jelly.depthLayer !== 0) jelly.draw(ctx, this.selectedEntity === jelly, isBio);
    for (const ray of this.rays) if (ray.depthLayer !== 0) ray.draw(ctx, this.selectedEntity === ray, this.totalTime, causticLevel);
    for (const turtle of this.turtles) if (turtle.depthLayer !== 0) turtle.draw(ctx, this.selectedEntity === turtle, this.totalTime, causticLevel);
    for (const axolotl of this.axolotls) axolotl.draw(ctx, this.selectedEntity === axolotl);
    for (const seahorse of this.seahorses) if (seahorse.depthLayer !== 0) seahorse.draw(ctx, this.selectedEntity === seahorse);
    for (const dragon of this.seaDragons) if (dragon.depthLayer !== 0) dragon.draw(ctx, this.selectedEntity === dragon);
    for (const puffer of this.puffers) puffer.draw(ctx, this.selectedEntity === puffer);
    for (const cuttle of this.cuttlefishes) cuttle.draw(ctx, this.selectedEntity === cuttle);
    for (const squid of this.squids) if (squid.depthLayer !== 0) squid.draw(ctx, this.selectedEntity === squid, isBio);

    for (const fish of this.fishes) {
      if (fish.depthLayer === 1) {
        fish.draw(ctx, this.selectedEntity === fish, isBio, s.creatureScale, surfaceY, s.showReflections, theme.hazeColor);
      }
    }

    // 15. Foreground Fish
    for (const fish of this.fishes) {
      if (fish.depthLayer === 2) {
        fish.draw(ctx, this.selectedEntity === fish, isBio, s.creatureScale, surfaceY, s.showReflections, theme.hazeColor);
      }
    }

    // 16. Lush Foreground Plant Clusters (anemones already depth-sorted in Step 12!)
    this.decorRenderer.drawForegroundPlants(ctx, this.totalTime, [], s.currentStrength, isBio, false);

    // 16b. Subtle soft-focus foreground corner foliage framing (depth parallax!)
    this.decorRenderer.drawForegroundFrame(ctx, this.parallaxX * 8);

    // 17. Foreground Bubbles & Sunlit Marine Snow Motes
    this.bubbleManager.drawBubbles(ctx, 1, isBio);
    this.bubbleManager.drawMotes(ctx, s.particleDensity, isBio);

    // 18. Shimmering Water Surface Meniscus & Snell's Window (unobstructed!)
    this.decorRenderer.drawWaterSurface(ctx, w, h, this.totalTime, theme, s.surfaceRipples, s.currentStrength);

    // 19. Subtle Exposure / Brightness Grading
    if (Math.abs(s.brightness - 1.0) > 0.02) {
      if (s.brightness > 1.0) {
        ctx.fillStyle = `rgba(235, 250, 248, ${(s.brightness - 1.0) * 0.28})`;
      } else {
        ctx.fillStyle = `rgba(2, 8, 14, ${(1.0 - s.brightness) * 0.72})`;
      }
      ctx.fillRect(0, 0, w, h);
    }

    // 20. Glass Tap Ripples
    this.rippleManager.draw(ctx);

    // 21. Subtle Real-Glass Bezel & Rim Sheen
    if (s.showGlassFrame) {
      this.drawGlassVignette(ctx, w, h);
    }
  }

  private drawGlassVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const key = `${Math.floor(w)}x${Math.floor(h)}`;
    if (!this.vignetteCanvas || this.cachedVignetteKey !== key) {
      const c = this.vignetteCanvas || document.createElement('canvas');
      c.width = Math.max(1, Math.floor(w));
      c.height = Math.max(1, Math.floor(h));
      const vctx = c.getContext('2d');
      if (vctx) {
        const cw = c.width;
        const ch = c.height;
        vctx.clearRect(0, 0, cw, ch);

        // Very soft edge depth vignette
        const vig = vctx.createRadialGradient(cw * 0.5, ch * 0.45, Math.min(cw, ch) * 0.32, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(2, 8, 12, 0.36)');
        vctx.fillStyle = vig;
        vctx.fillRect(0, 0, cw, ch);

        // Subtle glass refraction edge sheen on left & right panes
        const sideL = vctx.createLinearGradient(0, 0, 26, 0);
        sideL.addColorStop(0, 'rgba(210, 245, 240, 0.14)');
        sideL.addColorStop(0.2, 'rgba(210, 245, 240, 0.05)');
        sideL.addColorStop(1, 'rgba(210, 245, 240, 0)');
        vctx.fillStyle = sideL;
        vctx.fillRect(0, 0, 26, ch);

        const sideR = vctx.createLinearGradient(cw, 0, cw - 26, 0);
        sideR.addColorStop(0, 'rgba(210, 245, 240, 0.14)');
        sideR.addColorStop(0.2, 'rgba(210, 245, 240, 0.05)');
        sideR.addColorStop(1, 'rgba(210, 245, 240, 0)');
        vctx.fillStyle = sideR;
        vctx.fillRect(cw - 26, 0, 26, ch);

        // Minimalist hairline silicone tank border
        vctx.strokeStyle = 'rgba(200, 235, 232, 0.12)';
        vctx.lineWidth = 1;
        vctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
      }
      this.vignetteCanvas = c;
      this.cachedVignetteKey = key;
    }

    ctx.drawImage(this.vignetteCanvas, 0, 0, w, h);
  }
}
