import { AquariumCanvas } from '../canvas/AquariumCanvas.ts';
import { FishInspector } from './FishInspector.ts';
import { AddFishModal } from './AddFishModal.ts';
import { SettingsPanel } from './SettingsPanel.ts';
import { settingsStore } from '../config/SettingsStore.ts';
import { THEME_ORDER, THEMES } from '../config/Themes.ts';
import { SoundMode, ToolMode } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';

const ICONS = {
  feed: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="2"/><circle cx="7" cy="12" r="1.5"/><circle cx="16.5" cy="11.5" r="1.5"/><path d="M5 17c2.5-2 11.5-2 14 0"/><path d="M8 20h8"/></svg>`,
  hand: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 0 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-6-2.7L3.5 16a2 2 0 0 1 3-2.6L8 15"/></svg>`,
  tap: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" opacity="0.65"/><circle cx="12" cy="12" r="10.5" opacity="0.35"/></svg>`,
  inspect: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  add: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  light: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  soundMusic: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  soundAmbient: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  zen: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></svg>`
};

const SOUND_STATE_META: Record<SoundMode, { icon: string; label: string; title: string }> = {
  music: {
    icon: ICONS.soundMusic,
    label: 'Music',
    title: 'Audio: Serene Music + Ambient (click for Ambient Only)'
  },
  ambient: {
    icon: ICONS.soundAmbient,
    label: 'Ambient',
    title: 'Audio: Ambient Water Only (click to Mute)'
  },
  off: {
    icon: ICONS.soundOff,
    label: 'Muted',
    title: 'Audio: Muted (click for Serene Music + Ambient)'
  }
};

export class UIManager {
  private aquarium: AquariumCanvas;
  private inspector: FishInspector;
  private addFishModal: AddFishModal;
  private settingsPanel: SettingsPanel;

  private cornerPill!: HTMLElement;
  private dock!: HTMLElement;
  private zenNotice!: HTMLElement;
  private settingsBtn!: HTMLButtonElement;

  private isZenMode: boolean = false;
  private idleTimer: number = 0;
  private lastFeedTapAt: number = 0;

  constructor(aquarium: AquariumCanvas) {
    this.aquarium = aquarium;
    this.inspector = new FishInspector(aquarium);
    this.addFishModal = new AddFishModal(aquarium);
    this.settingsPanel = new SettingsPanel(aquarium, (open) => {
      this.settingsBtn?.classList.toggle('active', open);
      if (open) {
        if (this.isZenMode) {
          this.isZenMode = false;
          this.zenNotice?.classList.add('hidden');
        }
        this.revealUI();
      }
    });

    this.createCornerPill();
    this.createFloatingDock();
    this.createZenNotice();

    this.aquarium.onSelectEntity = (entity) => {
      this.inspector.show(entity);
    };

    this.aquarium.onStatsChange = (stats) => {
      const fpsEl = this.cornerPill.querySelector('#fpsValue');
      const countEl = this.cornerPill.querySelector('#fishCountValue');
      if (fpsEl) fpsEl.textContent = `${stats.fps} fps`;
      if (countEl) countEl.textContent = `${stats.fishCount} creatures`;
    };

    settingsStore.subscribe((s, key) => {
      this.applyAccent(s.lightingMode);
      const statsEl = this.cornerPill.querySelector('.corner-stats') as HTMLElement;
      if (statsEl) statsEl.classList.toggle('hidden', !s.showHudStats);
      const themePill = this.cornerPill.querySelector('#themeLabel');
      if (themePill) themePill.textContent = THEMES[s.lightingMode].name;
      if (key === 'ambientVolume' || key === 'soundMode' || !key) {
        this.syncAudioButton(s.ambientVolume <= 0.001 ? 'off' : s.soundMode);
      }
      if (!s.autoHideUI && !this.isZenMode) {
        this.revealUI();
        clearTimeout(this.idleTimer);
      } else {
        this.scheduleIdleHide();
      }
    });

    this.applyAccent(settingsStore.get().lightingMode);

    setInterval(() => {
      this.inspector.update();
    }, 250);

    this.setupIdleAndKeyboard();
  }

  private applyAccent(mode: keyof typeof THEMES): void {
    document.documentElement.style.setProperty('--color-accent', THEMES[mode].accentHex);
  }

  private syncAudioButton(mode: SoundMode): void {
    const btn = this.dock?.querySelector('#audioToggleBtn') as HTMLButtonElement | null;
    const iconWrap = this.dock?.querySelector('#audioIconWrap');
    const labelEl = this.dock?.querySelector('#audioLabel');
    const meta = SOUND_STATE_META[mode];
    if (iconWrap) iconWrap.innerHTML = meta.icon;
    if (labelEl) labelEl.textContent = meta.label;
    if (btn) {
      btn.title = meta.title;
      btn.setAttribute('aria-label', meta.title);
      btn.setAttribute('data-sound-mode', mode);
    }
  }

  private createCornerPill(): void {
    const s = settingsStore.get();
    this.cornerPill = document.createElement('div');
    this.cornerPill.className = 'corner-pill glass-panel';
    this.cornerPill.innerHTML = `
      <span class="corner-brand">Aquarium</span>
      <span class="corner-sep">·</span>
      <span class="corner-theme" id="themeLabel">${THEMES[s.lightingMode].name}</span>
      <span class="corner-stats ${s.showHudStats ? '' : 'hidden'}">
        <span class="corner-sep">·</span>
        <span id="fishCountValue">${this.aquarium.getTotalCreatureCount()} creatures</span>
        <span class="corner-sep">·</span>
        <span id="fpsValue">60 fps</span>
      </span>
    `;
    document.body.appendChild(this.cornerPill);
  }

  private createFloatingDock(): void {
    this.dock = document.createElement('nav');
    this.dock.className = 'floating-dock glass-panel';
    this.dock.setAttribute('aria-label', 'Aquarium Controls');
    const mode = soundManager.getSoundMode();
    const meta = SOUND_STATE_META[mode];

    this.dock.innerHTML = `
      <div class="dock-group" role="group" aria-label="Interaction Tools">
        <button class="dock-btn active" data-tool="feed" id="feedToolBtn" title="Feed — Click to drop food · Double-tap to feed all">
          ${ICONS.feed}
          <span>Feed</span>
        </button>
        <button class="dock-btn" data-tool="hand" title="Play — Gently interact with creatures">
          ${ICONS.hand}
          <span>Play</span>
        </button>
        <button class="dock-btn" data-tool="tap" title="Tap Glass — Ripple & startle">
          ${ICONS.tap}
          <span>Tap</span>
        </button>
        <button class="dock-btn" data-tool="inspect" title="Inspect — View & rename creatures">
          ${ICONS.inspect}
          <span>Inspect</span>
        </button>
      </div>

      <span class="dock-sep"></span>

      <div class="dock-group" role="group" aria-label="Tank Controls">
        <button class="dock-btn" id="openAddFishBtn" title="Add New Creature">
          ${ICONS.add}
          <span>Add</span>
        </button>
        <button class="dock-btn" id="cycleLightBtn" title="Cycle Lighting Preset">
          ${ICONS.light}
          <span>Light</span>
        </button>
        <button class="dock-btn" id="audioToggleBtn" data-sound-mode="${mode}" title="${meta.title}" aria-label="${meta.title}">
          <span id="audioIconWrap">${meta.icon}</span>
          <span id="audioLabel">${meta.label}</span>
        </button>
        <button class="dock-btn" id="zenModeBtn" title="Zen View — Hide controls (Esc to exit)">
          ${ICONS.zen}
          <span>Zen</span>
        </button>
        <button class="dock-btn dock-btn-accent" id="openSettingsBtn" title="Tank Settings">
          ${ICONS.settings}
          <span>Settings</span>
        </button>
      </div>
    `;

    document.body.appendChild(this.dock);

    // Tool switching
    const toolBtns = this.dock.querySelectorAll<HTMLElement>('.dock-btn[data-tool]');
    let lastFeedAllAt = 0;
    const triggerFeedAll = (btn: HTMLElement) => {
      const now = performance.now();
      if (now - lastFeedAllAt < 450) return;
      lastFeedAllAt = now;
      this.aquarium.feedAll();
      btn.classList.remove('feed-pulse');
      void btn.offsetWidth; // Restart keyframe animation cleanly
      btn.classList.add('feed-pulse');
    };

    toolBtns.forEach((btn) => {
      const tool = btn.getAttribute('data-tool') as ToolMode;
      btn.addEventListener('click', () => {
        toolBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.aquarium.toolMode = tool;

        // Support rapid double-tap on touchscreens as well as mouse double-click
        if (tool === 'feed') {
          const now = performance.now();
          if (now - this.lastFeedTapAt < 340) {
            triggerFeedAll(btn);
            this.lastFeedTapAt = 0;
          } else {
            this.lastFeedTapAt = now;
          }
        }
      });

      if (tool === 'feed') {
        btn.addEventListener('dblclick', (e) => {
          e.preventDefault();
          triggerFeedAll(btn);
          this.lastFeedTapAt = 0;
        });
      }
    });

    // Add creature modal
    this.dock.querySelector('#openAddFishBtn')?.addEventListener('click', () => {
      soundManager.init();
      this.addFishModal.open();
    });

    // Quick lighting preset cycle
    this.dock.querySelector('#cycleLightBtn')?.addEventListener('click', () => {
      const curr = settingsStore.get().lightingMode;
      const next = THEME_ORDER[(THEME_ORDER.indexOf(curr) + 1) % THEME_ORDER.length];
      settingsStore.update('lightingMode', next);
    });

    // 3-state sound cycle: Music + Ambient -> Ambient Only -> Muted -> Music + Ambient
    this.dock.querySelector('#audioToggleBtn')?.addEventListener('click', () => {
      const nextMode = soundManager.cycleSoundMode();
      // Restore sensible volume if cycling out of muted with volume at 0
      if (nextMode !== 'off' && settingsStore.get().ambientVolume <= 0.001) {
        soundManager.setVolume(0.42);
        settingsStore.update('ambientVolume', 0.42);
      }
      settingsStore.update('soundMode', nextMode);
      this.syncAudioButton(nextMode);
    });

    // Zen mode
    this.dock.querySelector('#zenModeBtn')?.addEventListener('click', () => {
      this.toggleZenMode();
    });

    // Settings drawer
    this.settingsBtn = this.dock.querySelector('#openSettingsBtn') as HTMLButtonElement;
    this.settingsBtn?.addEventListener('click', () => {
      this.settingsPanel.toggle();
    });
  }

  private createZenNotice(): void {
    this.zenNotice = document.createElement('div');
    this.zenNotice.className = 'zen-notice hidden';
    this.zenNotice.innerHTML = `Move pointer or press <kbd>Esc</kbd> to show controls`;
    document.body.appendChild(this.zenNotice);
  }

  private revealUI(): void {
    this.cornerPill.classList.remove('ui-hidden');
    this.dock.classList.remove('ui-hidden');
  }

  private hideUI(): void {
    if (this.settingsPanel.getIsOpen() || this.aquarium.selectedEntity) return;
    this.cornerPill.classList.add('ui-hidden');
    this.dock.classList.add('ui-hidden');
  }

  private scheduleIdleHide(): void {
    clearTimeout(this.idleTimer);
    if (this.isZenMode) {
      this.idleTimer = window.setTimeout(() => {
        this.hideUI();
        this.zenNotice.classList.add('hidden');
      }, 3000);
    } else if (settingsStore.get().autoHideUI) {
      this.idleTimer = window.setTimeout(() => {
        this.hideUI();
      }, 5500);
    }
  }

  private setupIdleAndKeyboard(): void {
    const onActivity = () => {
      this.revealUI();
      if (this.isZenMode) {
        this.zenNotice.classList.remove('hidden');
      }
      this.scheduleIdleHide();
    };

    window.addEventListener('mousemove', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isZenMode && !this.addFishModal.isOpen()) {
        this.toggleZenMode(false);
      } else if (
        e.key.toLowerCase() === 's' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        this.settingsPanel.toggle();
      }
    });

    this.scheduleIdleHide();
  }

  private toggleZenMode(explicit?: boolean): void {
    this.isZenMode = explicit !== undefined ? explicit : !this.isZenMode;
    if (this.isZenMode) {
      this.settingsPanel.close();
      this.hideUI();
      this.zenNotice.classList.remove('hidden');
      this.scheduleIdleHide();
    } else {
      this.revealUI();
      this.zenNotice.classList.add('hidden');
      this.scheduleIdleHide();
    }
  }
}
