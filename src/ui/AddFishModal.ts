import { AquariumCanvas, AquaticEntity } from '../canvas/AquariumCanvas.ts';
import { SPECIES_CATALOG, SPECIES_LIST } from '../species/SpeciesRegistry.ts';
import { CreatureCategory, FishSpeciesDefinition, FishSpeciesId } from '../types.ts';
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
import { Vector2D } from '../physics/Vector2D.ts';
import { soundManager } from '../audio/SoundManager.ts';

type TaxonClassId =
  | 'all'
  | 'actinopterygii'
  | 'chondrichthyes'
  | 'reptilia'
  | 'amphibia'
  | 'cephalopoda'
  | 'malacostraca'
  | 'gastropoda'
  | 'asteroidea'
  | 'cnidaria';

interface TaxonGroupDef {
  id: Exclude<TaxonClassId, 'all'>;
  label: string;
  heading: string;
  phylum: string;
  categories: readonly CreatureCategory[];
}

const TAXON_GROUPS: readonly TaxonGroupDef[] = [
  {
    id: 'actinopterygii',
    label: 'Actinopterygii',
    heading: 'Class Actinopterygii',
    phylum: 'Chordata · Ray-Finned Fishes',
    categories: ['fish', 'puffer', 'eel', 'seahorse', 'seadragon']
  },
  {
    id: 'chondrichthyes',
    label: 'Chondrichthyes',
    heading: 'Class Chondrichthyes',
    phylum: 'Chordata · Cartilaginous Fishes',
    categories: ['shark', 'ray']
  },
  {
    id: 'reptilia',
    label: 'Reptilia',
    heading: 'Class Reptilia',
    phylum: 'Chordata · Marine Reptiles',
    categories: ['turtle']
  },
  {
    id: 'amphibia',
    label: 'Amphibia',
    heading: 'Class Amphibia',
    phylum: 'Chordata · Aquatic Amphibians',
    categories: ['axolotl']
  },
  {
    id: 'cephalopoda',
    label: 'Cephalopoda',
    heading: 'Class Cephalopoda',
    phylum: 'Mollusca · Cephalopods',
    categories: ['octopus', 'cuttlefish', 'squid', 'nautilus']
  },
  {
    id: 'gastropoda',
    label: 'Gastropoda',
    heading: 'Class Gastropoda',
    phylum: 'Mollusca · Nudibranchs',
    categories: ['nudibranch']
  },
  {
    id: 'malacostraca',
    label: 'Malacostraca',
    heading: 'Class Malacostraca',
    phylum: 'Arthropoda · Crustaceans',
    categories: ['crab', 'true-crab', 'shrimp', 'mantis-shrimp']
  },
  {
    id: 'asteroidea',
    label: 'Asteroidea',
    heading: 'Class Asteroidea',
    phylum: 'Echinodermata · Sea Stars',
    categories: ['starfish']
  },
  {
    id: 'cnidaria',
    label: 'Scyphozoa',
    heading: 'Class Scyphozoa',
    phylum: 'Cnidaria · True Jellyfish',
    categories: ['jellyfish']
  }
];

function getTaxonForCategory(cat: CreatureCategory): TaxonGroupDef {
  return TAXON_GROUPS.find((g) => g.categories.includes(cat)) || TAXON_GROUPS[0];
}

function getOrderBadge(cat: CreatureCategory): string {
  const map: Record<CreatureCategory, string> = {
    fish: 'Teleostei',
    puffer: 'Tetraodontiformes',
    eel: 'Anguilliformes',
    seahorse: 'Syngnathiformes',
    seadragon: 'Syngnathiformes',
    shark: 'Carcharhiniformes',
    ray: 'Myliobatiformes',
    turtle: 'Testudines',
    axolotl: 'Urodela · Caudata',
    octopus: 'Octopoda',
    cuttlefish: 'Sepiida',
    squid: 'Teuthida',
    nautilus: 'Nautilida',
    nudibranch: 'Nudibranchia',
    crab: 'Decapoda · Anomura',
    'true-crab': 'Decapoda · Brachyura',
    shrimp: 'Decapoda · Caridea',
    'mantis-shrimp': 'Stomatopoda',
    starfish: 'Valvatida',
    jellyfish: 'Semaeostomeae'
  };
  return map[cat] || cat;
}

export class AddFishModal {
  private modal: HTMLElement;
  private aquarium: AquariumCanvas;
  private selectedSpeciesId: FishSpeciesId = 'clownfish';
  private activeFilter: TaxonClassId = 'all';
  private searchQuery: string = '';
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
    if (this.previewEntity) {
      nameRegistry.release(this.previewEntity.name);
      this.previewEntity = null;
    }
  }

  private matchesSearch(sp: FishSpeciesDefinition): boolean {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return true;
    const taxon = getTaxonForCategory(sp.category);
    const haystack = [
      sp.name,
      sp.scientificName,
      sp.category,
      getOrderBadge(sp.category),
      taxon.heading,
      taxon.phylum,
      sp.preferredDepth,
      sp.description
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  }

  private getFilteredSpecies(): FishSpeciesDefinition[] {
    return SPECIES_LIST.filter((sp) => {
      if (this.activeFilter !== 'all' && getTaxonForCategory(sp.category).id !== this.activeFilter) {
        return false;
      }
      return this.matchesSearch(sp);
    });
  }

  private renderSpeciesCard(sp: FishSpeciesDefinition): string {
    return `
      <div class="species-card ${sp.id === this.selectedSpeciesId ? 'selected' : ''}" data-id="${sp.id}">
        <div class="species-card-swatch" style="background: linear-gradient(135deg, ${sp.primaryColor}, ${sp.secondaryColor})"></div>
        <div class="species-card-info">
          <h4>${sp.name}</h4>
          <span class="species-sci-name"><em>${sp.scientificName}</em></span>
          <span class="species-badge">${getOrderBadge(sp.category)} · ${sp.preferredDepth}</span>
          <p class="species-desc">${sp.description}</p>
        </div>
      </div>
    `;
  }

  private renderGroupedCatalog(): string {
    const groups = this.activeFilter === 'all'
      ? TAXON_GROUPS
      : TAXON_GROUPS.filter((g) => g.id === this.activeFilter);

    const sections = groups
      .map((group) => {
        const items = SPECIES_LIST.filter(
          (sp) => group.categories.includes(sp.category) && this.matchesSearch(sp)
        );
        if (items.length === 0) return '';
        return `
          <section class="taxonomy-section">
            <div class="taxonomy-heading">
              <span class="taxonomy-class">${group.heading}</span>
              <span class="taxonomy-phylum">${group.phylum}</span>
            </div>
            <div class="species-grid">
              ${items.map((sp) => this.renderSpeciesCard(sp)).join('')}
            </div>
          </section>
        `;
      })
      .join('');

    if (!sections) {
      const safeQ = this.escapeHtml(this.searchQuery.trim());
      return `
        <div class="catalog-empty-state">
          <p>No creatures match "<strong>${safeQ}</strong>".</p>
          <button type="button" class="btn btn-secondary btn-sm" id="clearCatalogSearchBtn">Clear search</button>
        </div>
      `;
    }
    return sections;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private refreshCatalog(): void {
    const container = this.modal.querySelector('#speciesCatalogScroll');
    if (!container) return;
    container.innerHTML = this.renderGroupedCatalog();
    container.scrollTop = 0;
    this.bindCardClicks();
    this.modal.querySelector('#clearCatalogSearchBtn')?.addEventListener('click', () => {
      this.setSearchQuery('');
    });
  }

  private setSearchQuery(value: string): void {
    this.searchQuery = value;
    const input = this.modal.querySelector('#speciesSearchInput') as HTMLInputElement | null;
    const clearBtn = this.modal.querySelector('#speciesSearchClear') as HTMLButtonElement | null;
    if (input && input.value !== value) input.value = value;
    if (clearBtn) clearBtn.classList.toggle('hidden', !value.trim());
    this.refreshCatalog();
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
            <p class="subtitle">Organized by biological class and order</p>
          </div>
          <div class="modal-header-right">
            <div class="species-search-wrap">
              <svg class="species-search-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input
                type="search"
                id="speciesSearchInput"
                class="species-search-input"
                placeholder="Search name, species, or order..."
                aria-label="Search creatures"
                autocomplete="off"
                value="${this.escapeHtml(this.searchQuery)}"
              />
              <button type="button" class="species-search-clear hidden" id="speciesSearchClear" title="Clear search" aria-label="Clear search">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <button class="icon-btn close-btn" id="closeAddFishBtn" title="Close" aria-label="Close">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>

        <div class="category-filter-bar" role="tablist">
          <button class="filter-pill ${this.activeFilter === 'all' ? 'active' : ''}" data-filter="all">All</button>
          ${TAXON_GROUPS.map(
            (g) => `<button class="filter-pill ${g.id === this.activeFilter ? 'active' : ''}" data-filter="${g.id}" title="${g.phylum}">${g.label}</button>`
          ).join('')}
        </div>

        <div class="modal-content-grid">
          <div class="species-catalog-scroll" id="speciesCatalogScroll">
            ${this.renderGroupedCatalog()}
          </div>

          <div class="customizer-panel">
            <div class="preview-container">
              <canvas id="previewCanvas" width="280" height="180"></canvas>
            </div>

            <div class="customizer-controls">
              <div class="control-group">
                <label for="fishNameInput">Companion Name</label>
                <div class="input-with-button">
                  <input type="text" id="fishNameInput" value="" placeholder="Auto-assign unique name" maxlength="24" />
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

              <button type="button" class="btn btn-secondary modal-random-btn" id="addRandomCreatureBtn" title="Add a random creature from the current class filter">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                <span>Add Random Creature</span>
              </button>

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

    const searchInput = this.modal.querySelector('#speciesSearchInput') as HTMLInputElement | null;
    const searchClear = this.modal.querySelector('#speciesSearchClear') as HTMLButtonElement | null;
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      searchClear?.classList.toggle('hidden', !this.searchQuery.trim());
      this.refreshCatalog();
    });
    searchClear?.addEventListener('click', () => {
      this.setSearchQuery('');
      searchInput?.focus();
    });

    const filterPills = this.modal.querySelectorAll('.filter-pill');
    filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        filterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        this.activeFilter = pill.getAttribute('data-filter') as TaxonClassId;
        this.refreshCatalog();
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

    this.modal.querySelector('#randomizeNameBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      if (input) {
        const temp = nameRegistry.claim(undefined);
        nameRegistry.release(temp);
        input.value = temp;
      }
    });

    // Spawn a brand-new random creature (respecting active taxonomic filter) with a unique name
    this.modal.querySelector('#addRandomCreatureBtn')?.addEventListener('click', () => {
      const pool = this.getFilteredSpecies();
      const pick = pool[Math.floor(Math.random() * pool.length)] || SPECIES_LIST[0];
      const randomScale = Math.round((0.85 + Math.random() * 0.4) * 10) / 10;

      const entity = this.aquarium.addEntity(pick.id, { scale: randomScale });
      this.aquarium.selectedEntity = entity;
      this.aquarium.onSelectEntity?.(entity);

      this.aquarium.rippleManager.addRipple(this.aquarium.width * 0.5, 75, 140, false);
      soundManager.playWaterDrop();
      this.close();
    });

    this.modal.querySelector('#confirmAddFishBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      const customName = input?.value.trim() || undefined;

      const entity = this.aquarium.addEntity(this.selectedSpeciesId, {
        name: customName,
        scale: this.selectedScale
      });

      if (input) input.value = '';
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
    if (this.previewEntity) {
      nameRegistry.release(this.previewEntity.name);
      this.previewEntity = null;
    }

    const spec = SPECIES_CATALOG[this.selectedSpeciesId];
    const cx = 140;
    const cy = 90;

    switch (spec.category) {
      case 'octopus':
        this.previewEntity = new Octopus(spec, cx + (spec.id === 'dumbo-octopus' ? 0 : 18), cy, {
          scale: this.selectedScale * (spec.id === 'dumbo-octopus' ? 1.25 : 0.9)
        });
        break;
      case 'nautilus':
        this.previewEntity = new Nautilus(spec, cx + 4, cy, { scale: this.selectedScale * 1.1 });
        break;
      case 'seadragon':
        this.previewEntity = new SeaDragon(spec, cx, cy, { scale: this.selectedScale * 1.05 });
        break;
      case 'mantis-shrimp':
        this.previewEntity = new MantisShrimp(spec, cx, cy + 20, { scale: this.selectedScale * 1.15 });
        break;
      case 'true-crab':
        this.previewEntity = new TrueCrab(spec, cx, cy + 16, { scale: this.selectedScale * 1.18 });
        break;
      case 'nudibranch':
        this.previewEntity = new Nudibranch(spec, cx, cy + 18, { scale: this.selectedScale * 1.45 });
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
        this.previewEntity = new SeaTurtle(spec, cx, cy, { scale: this.selectedScale * 0.92 });
        break;
      case 'axolotl':
        this.previewEntity = new Axolotl(spec, cx, cy + 4, { scale: this.selectedScale * 1.15 });
        break;
      case 'ray':
        this.previewEntity = new EagleRay(spec, cx + 4, cy, {
          scale: this.selectedScale * (spec.id === 'manta-ray' ? 0.72 : spec.id === 'blue-spotted-ray' ? 1.0 : 0.82)
        });
        break;
      case 'seahorse':
        this.previewEntity = new Seahorse(spec, cx, cy, { scale: this.selectedScale * 1.15 });
        break;
      case 'crab':
        this.previewEntity = new HermitCrab(spec, cx, cy + 24, { scale: this.selectedScale * 1.3 });
        break;
      case 'jellyfish':
        this.previewEntity = new Jellyfish(spec, cx, cy - 8, { scale: this.selectedScale });
        break;
      case 'puffer':
        this.previewEntity = new Pufferfish(spec, cx, cy, { scale: this.selectedScale * 0.95 });
        break;
      case 'cuttlefish':
        this.previewEntity = new Cuttlefish(spec, cx, cy, { scale: this.selectedScale * 1.05 });
        break;
      case 'shrimp':
        this.previewEntity = new CoralShrimp(spec, cx, cy + 24, { scale: this.selectedScale * 1.25 });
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

    if (this.previewEntity && 'facing' in this.previewEntity) this.previewEntity.facing = 1;
    if (this.previewEntity && 'targetFacing' in this.previewEntity) this.previewEntity.targetFacing = 1;
    if (this.previewEntity && 'turnScaleX' in this.previewEntity) this.previewEntity.turnScaleX = 1;
    if (this.previewEntity && 'yaw' in this.previewEntity) this.previewEntity.yaw = 0;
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
        } else if (e instanceof Axolotl) {
          e.pos.set(w * 0.52, h * 0.5);
          e.swimPhase += delta * 2.8;
          e.gillPhase += delta * 2.4;
          e.draw(ctx, false);
        } else if (e instanceof EagleRay) {
          e.pos.set(w * 0.52, h * 0.5);
          e.wingPhase += delta * 2.2;
          e.draw(ctx, false);
        } else if (e instanceof Seahorse) {
          e.pos.set(w * 0.5, h * 0.5);
          e.finFlutter += delta * 22.0;
          e.tailCurlPhase += delta * 1.8;
          e.draw(ctx, false);
        } else if (e instanceof SeaDragon) {
          e.pos.set(w * 0.5, h * 0.52);
          e.finFlutter += delta * 24.0;
          e.driftPhase += delta * 1.4;
          e.draw(ctx, false);
        } else if (e instanceof Nautilus) {
          e.pos.set(w * 0.52, h * 0.5);
          e.cirriPhase += delta * 2.2;
          e.draw(ctx, false);
        } else if (e instanceof MantisShrimp) {
          e.pos.set(w * 0.5, h * 0.62);
          e.legPhase += delta * 7.5;
          e.eyeScanPhase += delta * 2.4;
          e.draw(ctx, false);
        } else if (e instanceof TrueCrab) {
          e.pos.set(w * 0.5, h * 0.62);
          e.legPhase += delta * 6.5;
          e.draw(ctx, false);
        } else if (e instanceof Nudibranch) {
          e.pos.set(w * 0.5, h * 0.6);
          e.crawlPhase += delta * 3.8;
          e.draw(ctx, false);
        } else if (e instanceof HermitCrab) {
          e.pos.set(w * 0.5, h * 0.65);
          e.legPhase += delta * 8.0;
          e.antennaPhase += delta * 3.0;
          e.draw(ctx, false);
        } else if (e instanceof Pufferfish) {
          e.age += delta;
          e.pos.set(w * 0.5, h * 0.5);
          e.finPhase += delta * 10.0;
          e.draw(ctx, false);
        } else if (e instanceof Cuttlefish) {
          e.pos.set(w * 0.5, h * 0.5);
          e.skirtPhase += delta * 6.2;
          e.colorShiftPhase += delta * 2.1;
          e.draw(ctx, false);
        } else if (e instanceof CoralShrimp) {
          e.pos.set(w * 0.5, h * 0.65);
          e.antennaPhase += delta * 3.0;
          e.legPhase += delta * 6.0;
          e.draw(ctx, false);
        } else if (e instanceof Octopus) {
          e.updatePreview(delta, e.species.id === 'dumbo-octopus' ? w * 0.5 : w * 0.62, h * 0.5);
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
