import { AquariumCanvas, AquaticEntity } from '../canvas/AquariumCanvas.ts';
import { SPECIES_CATALOG, SPECIES_LIST } from '../species/SpeciesRegistry.ts';
import { FishSpeciesId } from '../types.ts';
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
import { Vector2D } from '../physics/Vector2D.ts';
import { soundManager } from '../audio/SoundManager.ts';

type FilterGroup = 'all' | 'fish' | 'ceph' | 'eel' | 'large' | 'jelly' | 'bottom';

const FILTER_DEFS: { id: FilterGroup; label: string }[] = [
  { id: 'all', label: 'All (44)' },
  { id: 'fish', label: 'Fish' },
  { id: 'ceph', label: 'Octopus & Squid' },
  { id: 'eel', label: 'Eels' },
  { id: 'large', label: 'Sharks, Rays & Turtles' },
  { id: 'jelly', label: 'Jellies' },
  { id: 'bottom', label: 'Bottom Life' }
];

function matchesFilter(cat: string, filter: FilterGroup): boolean {
  if (filter === 'all') return true;
  if (filter === 'fish') return cat === 'fish' || cat === 'puffer' || cat === 'seahorse';
  if (filter === 'ceph') return cat === 'octopus' || cat === 'squid' || cat === 'cuttlefish';
  if (filter === 'eel') return cat === 'eel';
  if (filter === 'large') return cat === 'shark' || cat === 'ray' || cat === 'turtle';
  if (filter === 'jelly') return cat === 'jellyfish';
  if (filter === 'bottom') return cat === 'crab' || cat === 'shrimp' || cat === 'starfish';
  return true;
}

export class AddFishModal {
  private modal: HTMLElement;
  private aquarium: AquariumCanvas;
  private selectedSpeciesId: FishSpeciesId = 'clownfish';
  private activeFilter: FilterGroup = 'all';
  private selectedScale: number = 1.0;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;
  private previewEntity: AquaticEntity | null = null;
  private previewAnimFrame: number = 0;

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen()) {
      this.close();
      e.stopPropagation();
    }
  };

  constructor(aquarium: AquariumCanvas) {
    this.aquarium = aquarium;
    this.modal = document.createElement('div');
    this.modal.className = 'modal-backdrop hidden';
    document.body.appendChild(this.modal);

    // Close when clicking the backdrop outside the dialog
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });
    window.addEventListener('keydown', this.onKeyDown);

    this.render();
  }

  public isOpen(): boolean {
    return !this.modal.classList.contains('hidden');
  }

  public open(): void {
    this.modal.classList.remove('hidden');
    this.updatePreviewEntity();
    this.startPreviewAnimation();
  }

  public close(): void {
    this.modal.classList.add('hidden');
    if (this.previewAnimFrame) {
      cancelAnimationFrame(this.previewAnimFrame);
      this.previewAnimFrame = 0;
    }
  }

  private renderSpeciesCards(): string {
    return SPECIES_LIST.filter((sp) => matchesFilter(sp.category, this.activeFilter))
      .map(
        (sp) => `
          <div class="species-card ${sp.id === this.selectedSpeciesId ? 'selected' : ''}" data-id="${sp.id}">
            <div class="species-card-swatch" style="background: linear-gradient(135deg, ${sp.primaryColor}, ${sp.secondaryColor})"></div>
            <div class="species-card-info">
              <h4>${sp.name}</h4>
              <span class="species-badge">${sp.category} · ${sp.preferredDepth}</span>
              <p class="species-desc">${sp.description}</p>
            </div>
          </div>
        `
      )
      .join('');
  }

  private bindCardClicks(): void {
    const cards = this.modal.querySelectorAll('.species-card');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        cards.forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedSpeciesId = card.getAttribute('data-id') as FishSpeciesId;
        this.updatePreviewEntity();

        const factBox = this.modal.querySelector('#previewFunFact');
        if (factBox) {
          factBox.innerHTML = `<em>${SPECIES_CATALOG[this.selectedSpeciesId].funFact}</em>`;
        }
      });
    });
  }

  private render(): void {
    this.modal.innerHTML = `
      <div class="modal-dialog glass-panel">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>Add New Aquatic Life</h2>
            <p class="subtitle">Choose from ${SPECIES_LIST.length} species including reef fish, octopuses, eels, squid, sea stars, turtles, rays & jellies</p>
          </div>
          <button class="icon-btn close-btn" id="closeAddFishBtn" title="Close" aria-label="Close">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="category-filter-bar" role="tablist">
          ${FILTER_DEFS.map(
            (f) => `<button class="filter-pill ${f.id === this.activeFilter ? 'active' : ''}" data-filter="${f.id}">${f.id === 'all' ? `All (${SPECIES_LIST.length})` : f.label}</button>`
          ).join('')}
        </div>

        <div class="modal-content-grid">
          <div class="species-catalog-scroll">
            <div class="species-grid" id="speciesGrid">
              ${this.renderSpeciesCards()}
            </div>
          </div>

          <div class="customizer-panel">
            <div class="preview-container">
              <canvas id="previewCanvas" width="280" height="180"></canvas>
            </div>

            <div class="customizer-controls">
              <div class="control-group">
                <label for="fishNameInput">Companion Name</label>
                <div class="input-with-button">
                  <input type="text" id="fishNameInput" value="Finley" maxlength="24" />
                  <button type="button" class="btn btn-secondary btn-sm" id="randomizeNameBtn">Random</button>
                </div>
              </div>

              <div class="control-group">
                <div class="label-with-val">
                  <label for="fishSizeSlider">Size</label>
                  <span id="fishSizeVal">Normal (1.0×)</span>
                </div>
                <input type="range" id="fishSizeSlider" min="0.6" max="1.5" step="0.1" value="1.0" />
              </div>

              <div class="preview-funfact-box" id="previewFunFact">
                <em>${SPECIES_CATALOG[this.selectedSpeciesId].funFact}</em>
              </div>

              <div class="modal-actions">
                <button class="btn btn-secondary" id="cancelAddFishBtn">Cancel</button>
                <button class="btn btn-primary" id="confirmAddFishBtn">Add to Tank</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.modal.querySelector('#closeAddFishBtn')?.addEventListener('click', () => this.close());
    this.modal.querySelector('#cancelAddFishBtn')?.addEventListener('click', () => this.close());

    // Filter pills
    const filterPills = this.modal.querySelectorAll('.filter-pill');
    filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        filterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        this.activeFilter = pill.getAttribute('data-filter') as FilterGroup;
        const grid = this.modal.querySelector('#speciesGrid');
        if (grid) {
          grid.innerHTML = this.renderSpeciesCards();
          this.bindCardClicks();
        }
      });
    });

    this.bindCardClicks();

    const sizeSlider = this.modal.querySelector('#fishSizeSlider') as HTMLInputElement;
    const sizeVal = this.modal.querySelector('#fishSizeVal') as HTMLElement;
    sizeSlider?.addEventListener('input', () => {
      this.selectedScale = parseFloat(sizeSlider.value);
      if (sizeVal) {
        let label = 'Normal';
        if (this.selectedScale < 0.8) label = 'Baby / Fry';
        else if (this.selectedScale > 1.2) label = 'Grand Adult';
        sizeVal.textContent = `${label} (${this.selectedScale.toFixed(1)}×)`;
      }
      this.updatePreviewEntity();
    });

    const randomNames = [
      'Maris', 'Coral', 'Nori', 'Sol', 'Kai', 'Sora', 'Mina', 'Finley',
      'Pearl', 'Indigo', 'Drift', 'Echo', 'Tango', 'Marina', 'Rio', 'Pip',
      'Velvet', 'Aurora', 'Cove', 'Lago', 'Cleo', 'Azure', 'Koa', 'Saffron'
    ];
    this.modal.querySelector('#randomizeNameBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      if (input) {
        input.value = randomNames[Math.floor(Math.random() * randomNames.length)];
      }
    });

    this.modal.querySelector('#confirmAddFishBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      const customName = input?.value.trim() || undefined;

      const entity = this.aquarium.addEntity(this.selectedSpeciesId, {
        name: customName,
        scale: this.selectedScale
      });

      this.aquarium.selectedEntity = entity;
      this.aquarium.onSelectEntity?.(entity);

      this.aquarium.rippleManager.addRipple(this.aquarium.width * 0.5, 75, 140, false);
      soundManager.playWaterDrop();
      this.close();
    });

    this.previewCanvas = this.modal.querySelector('#previewCanvas') as HTMLCanvasElement;
    if (this.previewCanvas) {
      this.previewCtx = this.previewCanvas.getContext('2d');
    }
  }

  private updatePreviewEntity(): void {
    const spec = SPECIES_CATALOG[this.selectedSpeciesId];
    const cx = 140;
    const cy = 90;

    switch (spec.category) {
      case 'octopus':
        this.previewEntity = new Octopus(spec, cx + 18, cy, { scale: this.selectedScale * 0.9 });
        break;
      case 'eel':
        this.previewEntity = new Eel(spec, cx + 52, cy, { scale: this.selectedScale * 0.8 });
        break;
      case 'squid':
        this.previewEntity = new Squid(spec, cx, cy, { scale: this.selectedScale * 1.15 });
        break;
      case 'starfish':
        this.previewEntity = new Starfish(spec, cx, cy, { scale: this.selectedScale * 1.35 });
        break;
      case 'turtle':
        this.previewEntity = new SeaTurtle(spec, cx, cy, { scale: this.selectedScale * 0.82 });
        break;
      case 'ray':
        this.previewEntity = new EagleRay(spec, cx, cy, { scale: this.selectedScale * 0.82 });
        break;
      case 'seahorse':
        this.previewEntity = new Seahorse(spec, cx, cy, { scale: this.selectedScale * 1.15 });
        break;
      case 'crab':
        this.previewEntity = new HermitCrab(spec, cx, cy + 28, { scale: this.selectedScale * 1.15 });
        break;
      case 'jellyfish':
        this.previewEntity = new Jellyfish(spec, cx, cy - 8, { scale: this.selectedScale });
        break;
      case 'puffer':
        this.previewEntity = new Pufferfish(spec, cx, cy, { scale: this.selectedScale * 0.95 });
        break;
      case 'cuttlefish':
        this.previewEntity = new Cuttlefish(spec, cx, cy, { scale: this.selectedScale * 0.9 });
        break;
      case 'shrimp':
        this.previewEntity = new CoralShrimp(spec, cx, cy + 24, { scale: this.selectedScale * 1.15 });
        break;
      case 'shark':
      case 'fish':
      default: {
        const previewScale = spec.baseLength < 40 ? this.selectedScale * 1.45 : spec.baseLength > 120 ? this.selectedScale * 0.58 : this.selectedScale * 1.0;
        const fish = new Fish(spec, cx, cy, { scale: previewScale });
        fish.vel.set(spec.swimSpeed.min, 0);
        fish.facing = 1;
        fish.targetFacing = 1;
        fish.yaw = 0;
        fish.turnScaleX = 1;
        this.previewEntity = fish;
        break;
      }
    }
  }

  private startPreviewAnimation(): void {
    let lastT = performance.now();

    const loop = (t: number) => {
      if (this.modal.classList.contains('hidden')) return;

      const delta = Math.min((t - lastT) / 1000, 0.05);
      lastT = t;

      if (this.previewCanvas && this.previewCtx && this.previewEntity) {
        const ctx = this.previewCtx;
        const w = this.previewCanvas.width;
        const h = this.previewCanvas.height;

        ctx.clearRect(0, 0, w, h);

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#1d626b');
        grad.addColorStop(1, '#09242c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const e = this.previewEntity;
        if (e instanceof Fish) {
          e.swimPhase += delta * 4.5;
          e.finPhase += delta * 5.0;
          e.gillPhase += delta * 2.8;
          e.pos.set(w * 0.56, h * 0.5);
          e.spine.update(new Vector2D(0, 0), 0, e.swimPhase, 0.85, e.species.aspectRatio, Math.sin(t * 0.0014) * 0.25);
          e.draw(ctx, false, false);
        } else if (e instanceof Jellyfish) {
          e.pos.set(w * 0.5, h * 0.45);
          e.update(delta, w, h);
          e.draw(ctx, false, false);
        } else if (e instanceof SeaTurtle) {
          e.pos.set(w * 0.5, h * 0.5);
          e.strokePhase += delta * 2.0;
          e.draw(ctx, false);
        } else if (e instanceof EagleRay) {
          e.pos.set(w * 0.52, h * 0.5);
          e.wingPhase += delta * 2.4;
          e.draw(ctx, false);
        } else if (e instanceof Seahorse) {
          e.pos.set(w * 0.5, h * 0.5);
          e.finFlutter += delta * 22.0;
          e.tailCurlPhase += delta * 1.8;
          e.draw(ctx, false);
        } else if (e instanceof HermitCrab) {
          e.pos.set(w * 0.5, h * 0.65);
          e.legPhase += delta * 8.0;
          e.draw(ctx, false);
        } else if (e instanceof Pufferfish) {
          e.pos.set(w * 0.5, h * 0.5);
          e.finPhase += delta * 10.0;
          e.draw(ctx, false);
        } else if (e instanceof Cuttlefish) {
          e.pos.set(w * 0.5, h * 0.5);
          e.skirtPhase += delta * 6.0;
          e.colorShiftPhase += delta * 2.4;
          e.draw(ctx, false);
        } else if (e instanceof CoralShrimp) {
          e.pos.set(w * 0.5, h * 0.65);
          e.antennaPhase += delta * 3.0;
          e.legPhase += delta * 6.0;
          e.draw(ctx, false);
        } else if (e instanceof Octopus) {
          e.updatePreview(delta, w * 0.62, h * 0.5);
          e.draw(ctx, false, false);
        } else if (e instanceof Eel) {
          e.updatePreview(delta, w * 0.72, h * 0.5);
          e.draw(ctx, false, false);
        } else if (e instanceof Squid) {
          e.pulsePhase += delta * 4.5;
          e.pos.set(w * 0.48, h * 0.5);
          e.draw(ctx, false, false);
        } else if (e instanceof Starfish) {
          e.pos.set(w * 0.5, h * 0.52);
          e.draw(ctx, false);
        }
      }

      this.previewAnimFrame = requestAnimationFrame(loop);
    };

    this.previewAnimFrame = requestAnimationFrame(loop);
  }
}
