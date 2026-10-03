import { AquariumCanvas } from '../canvas/AquariumCanvas.ts';
import { FishInspector } from './FishInspector.ts';
import { AddFishModal } from './AddFishModal.ts';
import { LightingMode, ToolMode } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class UIManager {
  private aquarium: AquariumCanvas;
  private inspector: FishInspector;
  private addFishModal: AddFishModal;

  private topBar!: HTMLElement;
  private bottomDock!: HTMLElement;
  private zenNotice!: HTMLElement;

  private isZenMode: boolean = false;
  private zenHideTimeout: number = 0;

  constructor(aquarium: AquariumCanvas) {
    this.aquarium = aquarium;
    this.inspector = new FishInspector(aquarium);
    this.addFishModal = new AddFishModal(aquarium);

    this.createHeader();
    this.createBottomDock();
    this.createZenNotice();

    // Hook up aquarium callbacks
    this.aquarium.onSelectEntity = (entity) => {
      this.inspector.show(entity);
    };

    this.aquarium.onStatsChange = (stats) => {
      const fpsEl = document.querySelector('#fpsValue');
      const countEl = document.querySelector('#fishCountValue');
      if (fpsEl) fpsEl.textContent = `${stats.fps} FPS`;
      if (countEl) countEl.textContent = `${stats.fishCount} Aquatic Friends`;
    };

    // Update inspector continuously
    setInterval(() => {
      this.inspector.update();
    }, 250);

    this.setupZenModeListeners();
  }

  private createHeader(): void {
    this.topBar = document.createElement('header');
    this.topBar.className = 'top-bar glass-panel';
    this.topBar.innerHTML = `
      <div class="top-bar-left">
        <div class="logo">
          <span class="logo-icon">🐠</span>
          <span class="logo-text">Aquarium</span>
        </div>
        <div class="stats-badges">
          <span class="badge" id="fishCountValue">16 Aquatic Friends</span>
          <span class="badge badge-accent" id="fpsValue">60 FPS</span>
        </div>
      </div>

      <div class="top-bar-center">
        <div class="lighting-mode-toggle" role="group" aria-label="Aquarium Lighting">
          <button class="mode-pill active" data-mode="day" title="Tropical Noon (Sunny & Bright)"><span class="mode-icon">☀️</span><span class="mode-text"> Day</span></button>
          <button class="mode-pill" data-mode="sunset" title="Golden Sunset (Warm & Romantic)"><span class="mode-icon">🌅</span><span class="mode-text"> Sunset</span></button>
          <button class="mode-pill" data-mode="twilight" title="Deep Twilight (Oceanic Indigo)"><span class="mode-icon">🌊</span><span class="mode-text"> Twilight</span></button>
          <button class="mode-pill" data-mode="bioluminescent" title="Bioluminescent Night (Neon Glow!)"><span class="mode-icon">🌌</span><span class="mode-text"> Neon</span></button>
        </div>
      </div>

      <div class="top-bar-right">
        <button class="icon-btn" id="audioToggleBtn" title="Toggle Sound">
          <span id="audioIcon">🔊</span>
        </button>
        <button class="btn btn-secondary btn-sm" id="zenModeBtn" title="Zen Screensaver Mode">
          <span class="zen-btn-icon">✨</span><span class="zen-btn-text"> Zen Mode</span>
        </button>
      </div>
    `;

    document.body.appendChild(this.topBar);

    // Lighting mode clicks
    const pills = this.topBar.querySelectorAll('.mode-pill');
    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        const mode = pill.getAttribute('data-mode') as LightingMode;
        this.aquarium.setLightingMode(mode);
      });
    });

    // Sound toggle
    const audioBtn = this.topBar.querySelector('#audioToggleBtn');
    const audioIcon = this.topBar.querySelector('#audioIcon');
    audioBtn?.addEventListener('click', () => {
      soundManager.init();
      const isMuted = soundManager.toggleMute();
      if (audioIcon) {
        audioIcon.textContent = isMuted ? '🔇' : '🔊';
      }
    });

    // Zen mode button
    this.topBar.querySelector('#zenModeBtn')?.addEventListener('click', () => {
      this.toggleZenMode();
    });
  }

  private createBottomDock(): void {
    this.bottomDock = document.createElement('nav');
    this.bottomDock.className = 'bottom-dock glass-panel';
    this.bottomDock.innerHTML = `
      <div class="dock-actions">
        <button class="dock-item active" data-tool="feed" title="Feed Fishes: Click or drag to drop food">
          <span class="dock-icon">🍲</span>
          <span class="dock-label">Feed</span>
        </button>

        <button class="dock-item" data-tool="tap" title="Tap Glass: Tap aquarium glass to cause ripples">
          <span class="dock-icon">🪟</span>
          <span class="dock-label"><span class="label-full">Tap Glass</span><span class="label-short">Tap</span></span>
        </button>

        <button class="dock-item" data-tool="inspect" title="Inspect Fish: Click any fish to view stats & mood">
          <span class="dock-icon">🔍</span>
          <span class="dock-label">Inspect</span>
        </button>

        <button class="dock-item" data-tool="hand" title="Interact: Tickle & play with fishes">
          <span class="dock-icon">✋</span>
          <span class="dock-label">Play</span>
        </button>

        <div class="dock-divider"></div>

        <button class="dock-item" id="toggleAirstoneBtn" title="Toggle Bubbles: Low, Medium, High">
          <span class="dock-icon">🫧</span>
          <span class="dock-label" id="airstoneLabel"><span class="label-full">Bubbles: Med</span><span class="label-short">Bubbles</span></span>
        </button>

        <button class="dock-item dock-item-highlight" id="openAddFishBtn" title="Add New Aquatic Life">
          <span class="dock-icon">➕</span>
          <span class="dock-label"><span class="label-full">Add Life</span><span class="label-short">Add</span></span>
        </button>
      </div>
    `;

    document.body.appendChild(this.bottomDock);

    // Tool switcher
    const toolItems = this.bottomDock.querySelectorAll<HTMLElement>('.dock-item[data-tool]');
    toolItems.forEach((item) => {
      item.addEventListener('click', () => {
        toolItems.forEach((t) => t.classList.remove('active'));
        item.classList.add('active');
        const tool = item.getAttribute('data-tool') as ToolMode;
        this.aquarium.toolMode = tool;
      });
    });

    // Bubbles toggle
    const bubbleBtn = this.bottomDock.querySelector('#toggleAirstoneBtn');
    const bubbleLabel = this.bottomDock.querySelector('#airstoneLabel');
    const densities = [
      { full: 'Bubbles: Off', short: 'Off', val: 0 },
      { full: 'Bubbles: Low', short: 'Low', val: 0.5 },
      { full: 'Bubbles: Med', short: 'Med', val: 1.0 },
      { full: 'Bubbles: High', short: 'High', val: 2.0 }
    ];
    let dIndex = 2;

    bubbleBtn?.addEventListener('click', () => {
      dIndex = (dIndex + 1) % densities.length;
      this.aquarium.bubbleDensity = densities[dIndex].val;
      if (bubbleLabel) {
        bubbleLabel.innerHTML = `<span class="label-full">${densities[dIndex].full}</span><span class="label-short">${densities[dIndex].short}</span>`;
      }
    });

    // Add fish button
    this.bottomDock.querySelector('#openAddFishBtn')?.addEventListener('click', () => {
      soundManager.init();
      this.addFishModal.open();
    });
  }

  private createZenNotice(): void {
    this.zenNotice = document.createElement('div');
    this.zenNotice.className = 'zen-notice hidden';
    this.zenNotice.innerHTML = `
      <span>✨ Zen Mode Active — Move mouse or press <kbd>Esc</kbd> to show controls</span>
    `;
    document.body.appendChild(this.zenNotice);
  }

  private setupZenModeListeners(): void {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isZenMode) {
        this.toggleZenMode(false);
      }
    });

    const resetZenHide = () => {
      if (!this.isZenMode) return;
      this.topBar.classList.remove('zen-hidden');
      this.bottomDock.classList.remove('zen-hidden');
      this.zenNotice.classList.remove('hidden');

      clearTimeout(this.zenHideTimeout);
      this.zenHideTimeout = window.setTimeout(() => {
        if (this.isZenMode) {
          this.topBar.classList.add('zen-hidden');
          this.bottomDock.classList.add('zen-hidden');
          this.zenNotice.classList.add('hidden');
        }
      }, 3500);
    };

    window.addEventListener('mousemove', resetZenHide);
    window.addEventListener('touchstart', resetZenHide);
  }

  private toggleZenMode(explicitState?: boolean): void {
    this.isZenMode = explicitState !== undefined ? explicitState : !this.isZenMode;
    if (this.isZenMode) {
      this.topBar.classList.add('zen-hidden');
      this.bottomDock.classList.add('zen-hidden');
      this.zenNotice.classList.remove('hidden');
      clearTimeout(this.zenHideTimeout);
      this.zenHideTimeout = window.setTimeout(() => {
        this.zenNotice.classList.add('hidden');
      }, 3000);
    } else {
      this.topBar.classList.remove('zen-hidden');
      this.bottomDock.classList.remove('zen-hidden');
      this.zenNotice.classList.add('hidden');
      clearTimeout(this.zenHideTimeout);
    }
  }
}
