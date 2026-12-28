import { AquariumSettings, DEFAULT_SETTINGS } from '../types.ts';

const STORAGE_KEY = 'aquarium_settings_v2';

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
        const parsed = JSON.parse(raw) as Partial<AquariumSettings>;
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch {
      // Ignore storage errors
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
    this.settings = { ...this.settings, [key]: value };
    this.save();
    this.listeners.forEach((fn) => fn(this.settings, key));
  }

  public replace(partial: Partial<AquariumSettings>): void {
    this.settings = { ...this.settings, ...partial };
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
