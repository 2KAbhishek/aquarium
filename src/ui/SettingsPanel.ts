import { AquariumCanvas } from '../canvas/AquariumCanvas.ts';
import { settingsStore } from '../config/SettingsStore.ts';
import { THEMES, THEME_ORDER } from '../config/Themes.ts';
import { AquariumSettings, AquascapeStyle, LightingMode } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

type SettingsTab = 'scene' | 'life' | 'display';

export class SettingsPanel {
  private drawer: HTMLElement;
  private aquarium: AquariumCanvas;
  private activeTab: SettingsTab = 'scene';
  private isOpen: boolean = false;
  private onOpenChange?: (open: boolean) => void;

  constructor(aquarium: AquariumCanvas, onOpenChange?: (open: boolean) => void) {
    this.aquarium = aquarium;
    this.onOpenChange = onOpenChange;

    this.drawer = document.createElement('aside');
    this.drawer.className = 'settings-drawer glass-panel hidden';
    this.drawer.setAttribute('aria-label', 'Aquarium Settings');
    document.body.appendChild(this.drawer);

    this.render();

    settingsStore.subscribe(() => {
      if (this.isOpen) {
        this.syncControls();
      }
    });

    // Close on Escape
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
        e.stopPropagation();
      }
    });
  }

  public toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  public open(): void {
    this.isOpen = true;
    this.drawer.classList.remove('hidden');
    this.syncControls();
    this.onOpenChange?.(true);
  }

  public close(): void {
    this.isOpen = false;
    this.drawer.classList.add('hidden');
    this.onOpenChange?.(false);
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  private render(): void {
    const s = settingsStore.get();

    this.drawer.innerHTML = `
      <div class="settings-header">
        <div>
          <h2>Tank Settings</h2>
          <p class="settings-sub">Customize lighting, ecosystem, and view</p>
        </div>
        <button class="icon-btn-sm" id="closeSettingsBtn" title="Close Settings" aria-label="Close Settings">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="settings-tabs" role="tablist">
        <button class="settings-tab ${this.activeTab === 'scene' ? 'active' : ''}" data-tab="scene" role="tab">Lighting & Water</button>
        <button class="settings-tab ${this.activeTab === 'life' ? 'active' : ''}" data-tab="life" role="tab">Ecosystem</button>
        <button class="settings-tab ${this.activeTab === 'display' ? 'active' : ''}" data-tab="display" role="tab">Display & Audio</button>
      </div>

      <div class="settings-body">
        <!-- SCENE TAB -->
        <section class="settings-pane ${this.activeTab === 'scene' ? 'active' : ''}" data-pane="scene">
          <div class="setting-block">
            <span class="setting-label">Lighting Preset</span>
            <div class="preset-grid" id="lightingPresetGrid">
              ${THEME_ORDER.map((id) => {
                const t = THEMES[id];
                return `
                  <button class="preset-card ${s.lightingMode === id ? 'active' : ''}" data-lighting="${id}">
                    <span class="preset-swatch" style="background: linear-gradient(180deg, ${t.bgGradient[0]}, ${t.bgGradient[2]}, ${t.bgGradient[3]});"></span>
                    <span class="preset-meta">
                      <strong>${t.name}</strong>
                      <small>${t.subtitle}</small>
                    </span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="setting-block">
            <span class="setting-label">Aquascape Style</span>
            <div class="seg-group" id="aquascapeSegGroup">
              <button class="seg-btn ${s.aquascape === 'river' ? 'active' : ''}" data-scape="river">Planted</button>
              <button class="seg-btn ${s.aquascape === 'reef' ? 'active' : ''}" data-scape="reef">Coral Reef</button>
              <button class="seg-btn ${s.aquascape === 'zen' ? 'active' : ''}" data-scape="zen">Minimal Zen</button>
            </div>
          </div>

          ${this.toggleRow('autoDayNight', 'Auto Day / Night Cycle', 'Smoothly rotates lighting moods', s.autoDayNight)}
          ${this.sliderRow('brightness', 'Tank Brightness', 0.6, 1.35, 0.05, s.brightness, (v) => `${Math.round(v * 100)}%`)}
          ${this.sliderRow('godRayIntensity', 'Light Shafts', 0, 1.5, 0.05, s.godRayIntensity, (v) => `${Math.round(v * 100)}%`)}
          ${this.sliderRow('causticIntensity', 'Water Caustics', 0, 1.5, 0.05, s.causticIntensity, (v) => `${Math.round(v * 100)}%`)}
          ${this.sliderRow('waterClarity', 'Water Clarity', 0, 1, 0.05, s.waterClarity, (v) => `${Math.round(v * 100)}%`)}
          ${this.sliderRow('surfaceRipples', 'Surface Ripples', 0, 1.8, 0.05, s.surfaceRipples, (v) => `${Math.round(v * 100)}%`)}
        </section>

        <!-- ECOSYSTEM TAB -->
        <section class="settings-pane ${this.activeTab === 'life' ? 'active' : ''}" data-pane="life">
          <div class="setting-block">
            <span class="setting-label">Stocking Preset</span>
            <div class="seg-group seg-group-2x2" id="stockPresetGroup">
              <button class="seg-btn ${s.presetStock === 'balanced' ? 'active' : ''}" data-stock="balanced">Balanced Mix</button>
              <button class="seg-btn ${s.presetStock === 'planted' ? 'active' : ''}" data-stock="planted">Planted Peace</button>
              <button class="seg-btn ${s.presetStock === 'reef' ? 'active' : ''}" data-stock="reef">Tropical Reef</button>
              <button class="seg-btn ${s.presetStock === 'serene' ? 'active' : ''}" data-stock="serene">Serene Minimal</button>
            </div>
          </div>

          ${this.sliderRow('currentStrength', 'Water Current', 0, 2.0, 0.05, s.currentStrength, (v) => v < 0.15 ? 'Still' : `${v.toFixed(1)}×`)}
          ${this.sliderRow('bubbleDensity', 'Bubble Stream', 0, 2.0, 0.05, s.bubbleDensity, (v) => v < 0.05 ? 'Off' : `${Math.round(v * 100)}%`)}
          ${this.sliderRow('particleDensity', 'Marine Snow / Motes', 0, 2.0, 0.05, s.particleDensity, (v) => v < 0.05 ? 'Off' : `${Math.round(v * 100)}%`)}
          ${this.sliderRow('plantDensity', 'Plant Density', 0.3, 1.6, 0.1, s.plantDensity, (v) => `${Math.round(v * 100)}%`)}
          ${this.sliderRow('creatureScale', 'Creature Size', 0.65, 1.35, 0.05, s.creatureScale, (v) => `${v.toFixed(2)}×`)}
          ${this.sliderRow('swimPace', 'Swimming Pace', 0.4, 1.8, 0.05, s.swimPace, (v) => v < 0.65 ? 'Calm' : v > 1.3 ? 'Lively' : `${v.toFixed(2)}×`)}

          <div class="setting-hint">
            Tip: Click anywhere in the tank to drop food in <strong>Feed</strong> mode, double-tap <strong>Feed</strong> to feed all creatures, or use <strong>Inspect</strong> to rename them.
          </div>
        </section>

        <!-- DISPLAY & AUDIO TAB -->
        <section class="settings-pane ${this.activeTab === 'display' ? 'active' : ''}" data-pane="display">
          ${this.toggleRow('showGlassFrame', 'Subtle Glass Frame', 'Soft side sheen and vignette', s.showGlassFrame)}
          ${this.toggleRow('showReflections', 'Surface Reflections', 'Mirror glint for fish near top', s.showReflections)}
          ${this.toggleRow('showShadows', 'Sand Bed Shadows', 'Soft grounded shadows on dunes', s.showShadows)}
          ${this.toggleRow('autoHideUI', 'Auto-Hide Controls', 'Fade UI softly while idle', s.autoHideUI)}
          ${this.toggleRow('showHudStats', 'Show Tank Stats', 'Display subtle count & FPS pill', s.showHudStats)}

          <div class="setting-divider"></div>

          <div class="setting-block">
            <span class="setting-label">Audio Mode</span>
            <div class="seg-group" id="soundModeGroup">
              <button class="seg-btn ${s.soundMode === 'off' ? 'active' : ''}" data-sound-mode="off">Muted</button>
              <button class="seg-btn ${s.soundMode === 'ambient' ? 'active' : ''}" data-sound-mode="ambient">Ambient</button>
              <button class="seg-btn ${s.soundMode === 'music' ? 'active' : ''}" data-sound-mode="music">Music</button>
            </div>
          </div>

          ${this.sliderRow('ambientVolume', 'Master Volume', 0, 1, 0.02, s.ambientVolume, (v) => `${Math.round(v * 100)}%`)}
          ${this.toggleRow('sfxEnabled', 'Interaction Sounds', 'Bubble pops, feeding & taps', s.sfxEnabled)}
        </section>
      </div>

      <div class="settings-footer">
        <button class="btn-soft" id="randomizeTankBtn" title="Generate a fresh layout">Randomize</button>
        <button class="btn-soft" id="shareTankBtn" title="Copy shareable tank link">Share</button>
        <button class="btn-soft" id="snapshotTankBtn" title="Save PNG screenshot">Snapshot</button>
        <button class="btn-soft btn-soft-muted" id="resetSettingsBtn" title="Restore defaults">Reset</button>
      </div>
    `;

    this.bindEvents();
  }

  private sliderRow(
    key: keyof AquariumSettings,
    label: string,
    min: number,
    max: number,
    step: number,
    value: number,
    format: (v: number) => string
  ): string {
    return `
      <div class="setting-slider">
        <div class="setting-slider-head">
          <label for="setting-${key}">${label}</label>
          <span class="setting-val" id="val-${key}">${format(value)}</span>
        </div>
        <input
          id="setting-${key}"
          data-setting="${key}"
          type="range"
          min="${min}"
          max="${max}"
          step="${step}"
          value="${value}"
        />
      </div>
    `;
  }

  private toggleRow(
    key: keyof AquariumSettings,
    label: string,
    sub: string,
    checked: boolean
  ): string {
    return `
      <label class="setting-toggle" for="setting-${key}">
        <span class="toggle-text">
          <strong>${label}</strong>
          <small>${sub}</small>
        </span>
        <span class="switch">
          <input id="setting-${key}" data-toggle="${key}" type="checkbox" ${checked ? 'checked' : ''} />
          <span class="switch-track"></span>
        </span>
      </label>
    `;
  }

  private formatValue(key: keyof AquariumSettings, v: number): string {
    switch (key) {
      case 'currentStrength':
        return v < 0.15 ? 'Still' : `${v.toFixed(1)}×`;
      case 'bubbleDensity':
      case 'particleDensity':
        return v < 0.05 ? 'Off' : `${Math.round(v * 100)}%`;
      case 'creatureScale':
        return `${v.toFixed(2)}×`;
      case 'swimPace':
        return v < 0.65 ? 'Calm' : v > 1.3 ? 'Lively' : `${v.toFixed(2)}×`;
      default:
        return `${Math.round(v * 100)}%`;
    }
  }

  private bindEvents(): void {
    this.drawer.querySelector('#closeSettingsBtn')?.addEventListener('click', () => this.close());

    // Tabs
    const tabs = this.drawer.querySelectorAll<HTMLElement>('.settings-tab');
    const panes = this.drawer.querySelectorAll<HTMLElement>('.settings-pane');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.getAttribute('data-tab') as SettingsTab;
        this.activeTab = id;
        tabs.forEach((t) => t.classList.toggle('active', t === tab));
        panes.forEach((p) => p.classList.toggle('active', p.getAttribute('data-pane') === id));
      });
    });

    // Lighting presets
    this.drawer.querySelectorAll<HTMLElement>('[data-lighting]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-lighting') as LightingMode;
        settingsStore.update('lightingMode', mode);
      });
    });

    // Aquascape style
    this.drawer.querySelectorAll<HTMLElement>('[data-scape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scape = btn.getAttribute('data-scape') as AquascapeStyle;
        settingsStore.update('aquascape', scape);
      });
    });

    // Stocking preset
    this.drawer.querySelectorAll<HTMLElement>('[data-stock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stock = btn.getAttribute('data-stock') as AquariumSettings['presetStock'];
        settingsStore.update('presetStock', stock);
      });
    });

    // 3-state Audio Mode
    this.drawer.querySelectorAll<HTMLElement>('[data-sound-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-sound-mode') as AquariumSettings['soundMode'];
        soundManager.setSoundMode(mode);
        settingsStore.update('soundMode', mode);
      });
    });

    // Sliders
    this.drawer.querySelectorAll<HTMLInputElement>('input[type="range"][data-setting]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.getAttribute('data-setting') as
          | 'brightness'
          | 'godRayIntensity'
          | 'causticIntensity'
          | 'waterClarity'
          | 'surfaceRipples'
          | 'currentStrength'
          | 'bubbleDensity'
          | 'particleDensity'
          | 'plantDensity'
          | 'creatureScale'
          | 'swimPace'
          | 'ambientVolume';
        const val = parseFloat(input.value);
        if (!Number.isFinite(val)) return;
        const valEl = this.drawer.querySelector(`#val-${key}`);
        if (valEl) valEl.textContent = this.formatValue(key, val);
        if (key === 'ambientVolume') {
          soundManager.init();
          soundManager.setVolume(val);
        }
        settingsStore.update(key, val);
      });
    });

    // Toggles
    this.drawer.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-toggle]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.getAttribute('data-toggle') as
          | 'autoDayNight'
          | 'showGlassFrame'
          | 'showReflections'
          | 'showShadows'
          | 'autoHideUI'
          | 'showHudStats'
          | 'sfxEnabled';
        settingsStore.update(key, input.checked);
      });
    });

    // Footer actions
    this.drawer.querySelector('#randomizeTankBtn')?.addEventListener('click', () => {
      soundManager.init();
      this.aquarium.randomizeTank();
    });

    this.drawer.querySelector('#shareTankBtn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      const url = this.aquarium.getShareUrl();
      let copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        ta.remove();
      }
      if (copied) {
        window.history.replaceState(null, '', url);
        btn.textContent = 'Copied!';
        btn.classList.add('is-copied');
        window.setTimeout(() => {
          btn.textContent = 'Share';
          btn.classList.remove('is-copied');
        }, 1800);
      } else {
        window.history.replaceState(null, '', url);
        window.prompt('Copy this shareable tank link:', url);
      }
    });

    this.drawer.querySelector('#snapshotTankBtn')?.addEventListener('click', () => {
      this.aquarium.takeSnapshot();
    });

    this.drawer.querySelector('#resetSettingsBtn')?.addEventListener('click', () => {
      settingsStore.reset();
      this.render();
    });
  }

  private syncControls(): void {
    const s = settingsStore.get();

    this.drawer.querySelectorAll<HTMLElement>('[data-lighting]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-lighting') === s.lightingMode);
    });
    this.drawer.querySelectorAll<HTMLElement>('[data-scape]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-scape') === s.aquascape);
    });
    this.drawer.querySelectorAll<HTMLElement>('[data-stock]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-stock') === s.presetStock);
    });
    this.drawer.querySelectorAll<HTMLElement>('[data-sound-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-sound-mode') === s.soundMode);
    });

    this.drawer.querySelectorAll<HTMLInputElement>('input[type="range"][data-setting]').forEach((input) => {
      const key = input.getAttribute('data-setting') as keyof AquariumSettings;
      const val = s[key] as number;
      if (parseFloat(input.value) !== val) input.value = String(val);
      const valEl = this.drawer.querySelector(`#val-${key}`);
      if (valEl) valEl.textContent = this.formatValue(key, val);
    });

    this.drawer.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-toggle]').forEach((input) => {
      const key = input.getAttribute('data-toggle') as keyof AquariumSettings;
      input.checked = Boolean(s[key]);
    });
  }
}
