import { AquariumCanvas, AquaticEntity } from '../canvas/AquariumCanvas.ts';
import { Pufferfish } from '../entities/Pufferfish.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';

export class FishInspector {
  private container: HTMLElement;
  private currentEntity: AquaticEntity | null = null;
  private aquarium: AquariumCanvas;

  constructor(aquarium: AquariumCanvas) {
    this.aquarium = aquarium;
    this.container = document.createElement('div');
    this.container.className = 'fish-inspector hidden';
    document.body.appendChild(this.container);

    // Close when clicking anywhere outside the inspector card
    document.addEventListener('pointerdown', (e) => {
      if (!this.currentEntity || this.container.classList.contains('hidden')) return;
      const target = e.target as HTMLElement;
      // Keep open if clicking inside the inspector itself
      if (this.container.contains(target)) return;
      // If clicking on the canvas, AquariumCanvas handlePointerDown handles deselection or switching
      if (target.classList.contains('aquarium-canvas')) return;
      // If clicking outside (e.g. top bar, bottom dock, or backdrop), close inspector
      this.close();
    });

    // Close on Escape key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.currentEntity && !this.container.classList.contains('hidden')) {
        this.close();
        e.stopPropagation();
      }
    });
  }

  public close(): void {
    this.currentEntity = null;
    this.container.classList.add('hidden');
    this.aquarium.selectedEntity = null;
    this.aquarium.onSelectEntity?.(null);
  }

  public show(entity: AquaticEntity | null): void {
    this.currentEntity = entity;
    if (!entity) {
      this.container.classList.add('hidden');
      return;
    }

    this.render();
    this.container.classList.remove('hidden');
  }

  public update(): void {
    if (!this.currentEntity || this.container.classList.contains('hidden')) return;

    const hungerFill = this.container.querySelector('.hunger-fill') as HTMLElement;
    const moodValue = this.container.querySelector('.mood-value') as HTMLElement;

    if (hungerFill) {
      hungerFill.style.width = `${Math.round(this.currentEntity.hunger)}%`;
    }
    if (moodValue) {
      moodValue.textContent = this.capitalize(this.currentEntity.mood);
    }
  }

  private render(): void {
    if (!this.currentEntity) return;

    const species = this.currentEntity.species;
    const name = this.currentEntity.name;
    const mood = this.currentEntity.mood;
    const hunger = Math.round(this.currentEntity.hunger);

    this.container.innerHTML = `
      <div class="inspector-card glass-panel">
        <div class="inspector-header">
          <div class="inspector-avatar" style="background: linear-gradient(135deg, ${species.primaryColor}, ${species.secondaryColor});"></div>
          <div class="inspector-title-group">
            <h3 class="inspector-name" id="inspectorName">${this.escapeHtml(name)}</h3>
            <span class="inspector-species">${this.escapeHtml(species.name)} (<em>${this.escapeHtml(species.scientificName)}</em>)</span>
          </div>
          <button class="icon-btn close-btn" id="closeInspectorBtn" title="Close Inspector" aria-label="Close">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="inspector-body">
          <div class="inspector-stat-row">
            <span class="stat-label">Mood</span>
            <span class="stat-value mood-value">${this.capitalize(mood)}</span>
          </div>

          <div class="inspector-stat-row">
            <span class="stat-label">Satiety</span>
            <div class="hunger-bar">
              <div class="hunger-fill" style="width: ${hunger}%"></div>
            </div>
          </div>

          <div class="inspector-stat-row">
            <span class="stat-label">Group</span>
            <span class="stat-value">${this.formatCategory(species.category)}</span>
          </div>

          <div class="inspector-stat-row">
            <span class="stat-label">Temperament</span>
            <span class="stat-value">${this.capitalize(species.temperament)}</span>
          </div>

          <p class="inspector-fun-fact">
            ${this.escapeHtml(species.funFact)}
          </p>

          <div class="inspector-actions">
            <button class="btn btn-secondary btn-sm" id="petCreatureBtn">Pet</button>
            ${this.currentEntity instanceof Pufferfish ? '<button class="btn btn-warning btn-sm" id="pokePufferBtn">Puff</button>' : ''}
            <button class="btn btn-secondary btn-sm" id="feedTreatBtn">Treat</button>
            <button class="btn btn-secondary btn-sm" id="renameFishBtn">Rename</button>
            <button class="btn btn-danger btn-sm" id="releaseWildBtn">Release</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#closeInspectorBtn')?.addEventListener('click', () => {
      this.close();
    });

    this.container.querySelector('#petCreatureBtn')?.addEventListener('click', () => {
      if (this.currentEntity) {
        this.currentEntity.heartTimer = 2.0;
        this.currentEntity.mood = 'happy';
        soundManager.playBubblePop();
        this.update();
      }
    });

    this.container.querySelector('#pokePufferBtn')?.addEventListener('click', () => {
      if (this.currentEntity instanceof Pufferfish) {
        this.currentEntity.startle();
        this.update();
      }
    });

    this.container.querySelector('#feedTreatBtn')?.addEventListener('click', () => {
      if (this.currentEntity) {
        this.aquarium.foodManager.dropFood(this.currentEntity.pos.x, Math.max(70, this.currentEntity.pos.y - 35), 2);
        soundManager.playWaterDrop();
        this.currentEntity.mood = 'happy';
        this.currentEntity.hunger = Math.min(100, this.currentEntity.hunger + 25);
        this.currentEntity.heartTimer = 2.0;
        this.update();
      }
    });

    this.container.querySelector('#renameFishBtn')?.addEventListener('click', () => {
      if (!this.currentEntity) return;
      const newName = prompt('Enter a new name for your creature:', this.currentEntity.name);
      if (newName && newName.trim()) {
        nameRegistry.release(this.currentEntity.name);
        this.currentEntity.name = nameRegistry.claim(newName.trim(), this.currentEntity.species.name);
        const title = this.container.querySelector('#inspectorName');
        if (title) title.textContent = this.currentEntity.name;
      }
    });

    this.container.querySelector('#releaseWildBtn')?.addEventListener('click', () => {
      if (!this.currentEntity) return;
      if (confirm(`Are you sure you want to release ${this.currentEntity.name} into the open ocean?`)) {
        this.aquarium.removeEntity(this.currentEntity);
      }
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private formatCategory(category: string): string {
    const map: Record<string, string> = {
      'mantis-shrimp': 'Mantis Shrimp',
      'true-crab': 'Crab',
      crab: 'Hermit Crab',
      seadragon: 'Sea Dragon',
      nudibranch: 'Sea Slug'
    };
    return map[category] || this.capitalize(category.replace(/-/g, ' '));
  }

  private capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
}
