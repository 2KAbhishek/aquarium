import { AquariumSettings, AquascapeStyle, DEFAULT_SETTINGS, LightingMode, SoundMode } from '../types.ts';

const STORAGE_KEY = 'aquarium_settings_v2';

const VALID_LIGHTING: ReadonlySet<string> = new Set<LightingMode>([
  'planted', 'reef', 'sunset', 'moonlight', 'deep', 'bioluminescent'
]);
const VALID_SCAPES: ReadonlySet<string> = new Set<AquascapeStyle>(['river', 'reef', 'zen']);
const VALID_STOCK: ReadonlySet<string> = new Set<AquariumSettings['presetStock']>([
  'balanced', 'reef', 'planted', 'serene'
]);
const VALID_SOUND_MODES: ReadonlySet<string> = new Set<SoundMode>(['off', 'ambient', 'music']);

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;
}

function boolOr(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function sanitizeSettings(raw: Partial<Record<keyof AquariumSettings, unknown>>): AquariumSettings {
  const d = DEFAULT_SETTINGS;
  return {
    lightingMode: typeof raw.lightingMode === 'string' && VALID_LIGHTING.has(raw.lightingMode)
      ? (raw.lightingMode as LightingMode)
      : d.lightingMode,
    aquascape: typeof raw.aquascape === 'string' && VALID_SCAPES.has(raw.aquascape)
      ? (raw.aquascape as AquascapeStyle)
      : d.aquascape,
    presetStock: typeof raw.presetStock === 'string' && VALID_STOCK.has(raw.presetStock)
      ? (raw.presetStock as AquariumSettings['presetStock'])
      : d.presetStock,
    autoDayNight: boolOr(raw.autoDayNight, d.autoDayNight),
    brightness: clampNum(raw.brightness, d.brightness, 0.6, 1.35),
    godRayIntensity: clampNum(raw.godRayIntensity, d.godRayIntensity, 0, 1.5),
    causticIntensity: clampNum(raw.causticIntensity, d.causticIntensity, 0, 1.5),
    waterClarity: clampNum(raw.waterClarity, d.waterClarity, 0, 1),
    surfaceRipples: clampNum(raw.surfaceRipples, d.surfaceRipples, 0, 1.8),
    currentStrength: clampNum(raw.currentStrength, d.currentStrength, 0, 2.0),
    bubbleDensity: clampNum(raw.bubbleDensity, d.bubbleDensity, 0, 2.0),
    particleDensity: clampNum(raw.particleDensity, d.particleDensity, 0, 2.0),
    plantDensity: clampNum(raw.plantDensity, d.plantDensity, 0.3, 1.6),
    creatureScale: clampNum(raw.creatureScale, d.creatureScale, 0.65, 1.35),
    swimPace: clampNum(raw.swimPace, d.swimPace, 0.4, 1.8),
    showGlassFrame: boolOr(raw.showGlassFrame, d.showGlassFrame),
    showReflections: boolOr(raw.showReflections, d.showReflections),
    showShadows: boolOr(raw.showShadows, d.showShadows),
    showHudStats: boolOr(raw.showHudStats, d.showHudStats),
    autoHideUI: boolOr(raw.autoHideUI, d.autoHideUI),
    ambientVolume: clampNum(raw.ambientVolume, d.ambientVolume, 0, 1),
    sfxEnabled: boolOr(raw.sfxEnabled, d.sfxEnabled),
    soundMode: typeof raw.soundMode === 'string' && VALID_SOUND_MODES.has(raw.soundMode)
      ? (raw.soundMode as SoundMode)
      : d.soundMode
  };
}

type Listener = (settings: AquariumSettings, changedKey?: keyof AquariumSettings) => void;

export class SettingsStore {
  private settings: AquariumSettings;
  private listeners: Set<Listener> = new Set();

  constructor() {
    this.settings = this.load();
  }

  private load(): AquariumSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return sanitizeSettings(parsed as Partial<Record<keyof AquariumSettings, unknown>>);
        }
      }
    } catch {
      // Ignore storage errors (private mode / quota / corrupted JSON)
    }
    return { ...DEFAULT_SETTINGS };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
  }

  public get(): Readonly<AquariumSettings> {
    return this.settings;
  }

  public update<K extends keyof AquariumSettings>(key: K, value: AquariumSettings[K]): void {
    if (this.settings[key] === value) return;
    this.settings = sanitizeSettings({ ...this.settings, [key]: value });
    this.save();
    this.listeners.forEach((fn) => fn(this.settings, key));
  }

  public replace(partial: Partial<AquariumSettings>): void {
    this.settings = sanitizeSettings({ ...this.settings, ...partial });
    this.save();
    this.listeners.forEach((fn) => fn(this.settings));
  }

  public reset(): void {
    this.settings = { ...DEFAULT_SETTINGS };
    this.save();
    this.listeners.forEach((fn) => fn(this.settings));
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const settingsStore = new SettingsStore();
