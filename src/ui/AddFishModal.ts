import { AquariumCanvas } from '../canvas/AquariumCanvas.ts';
import { SPECIES_CATALOG, SPECIES_LIST } from '../species/SpeciesRegistry.ts';
import { FishSpeciesId } from '../types.ts';
import { Fish } from '../entities/Fish.ts';
import { Jellyfish } from '../entities/Jellyfish.ts';
import { soundManager } from '../audio/SoundManager.ts';

export class AddFishModal {
  private modal: HTMLElement;
  private aquarium: AquariumCanvas;
  private selectedSpeciesId: FishSpeciesId = 'clownfish';
  private selectedScale: number = 1.0;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;
  private previewEntity: Fish | Jellyfish | null = null;
  private previewAnimFrame: number = 0;

  constructor(aquarium: AquariumCanvas) {
    this.aquarium = aquarium;
    this.modal = document.createElement('div');
    this.modal.className = 'modal-backdrop hidden';
    document.body.appendChild(this.modal);
    this.render();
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

  private render(): void {
    this.modal.innerHTML = `
      <div class="modal-dialog glass-panel">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>Add New Aquatic Life</h2>
            <p class="subtitle">Select a colorful species and customize your new aquarium companion</p>
          </div>
          <button class="icon-btn close-btn" id="closeAddFishBtn" title="Close">✕</button>
        </div>

        <div class="modal-content-grid">
          <!-- Left: Species catalog -->
          <div class="species-catalog-scroll">
            <div class="species-grid" id="speciesGrid">
              ${SPECIES_LIST.map((sp) => `
                <div class="species-card ${sp.id === this.selectedSpeciesId ? 'selected' : ''}" data-id="${sp.id}">
                  <div class="species-card-swatch" style="background: linear-gradient(135deg, ${sp.primaryColor}, ${sp.secondaryColor})"></div>
                  <div class="species-card-info">
                    <h4>${sp.name}</h4>
                    <span class="species-badge">${sp.bodyShape}</span>
                    <p class="species-desc">${sp.description}</p>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Right: Live Customization & Preview -->
          <div class="customizer-panel">
            <div class="preview-container">
              <canvas id="previewCanvas" width="280" height="180"></canvas>
            </div>

            <div class="customizer-controls">
              <div class="control-group">
                <label for="fishNameInput">Companion Name</label>
                <div class="input-with-button">
                  <input type="text" id="fishNameInput" value="Finley" maxlength="24" />
                  <button type="button" class="btn btn-secondary btn-sm" id="randomizeNameBtn">🎲 Random</button>
                </div>
              </div>

              <div class="control-group">
                <div class="label-with-val">
                  <label for="fishSizeSlider">Growth Size</label>
                  <span id="fishSizeVal">Normal (1.0x)</span>
                </div>
                <input type="range" id="fishSizeSlider" min="0.6" max="1.5" step="0.1" value="1.0" />
              </div>

              <div class="preview-funfact-box" id="previewFunFact">
                💡 <em>${SPECIES_CATALOG[this.selectedSpeciesId].funFact}</em>
              </div>

              <div class="modal-actions">
                <button class="btn btn-secondary" id="cancelAddFishBtn">Cancel</button>
                <button class="btn btn-primary" id="confirmAddFishBtn">🌊 Release into Aquarium</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind events
    this.modal.querySelector('#closeAddFishBtn')?.addEventListener('click', () => this.close());
    this.modal.querySelector('#cancelAddFishBtn')?.addEventListener('click', () => this.close());

    // Species card clicks
    const cards = this.modal.querySelectorAll('.species-card');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        cards.forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedSpeciesId = card.getAttribute('data-id') as FishSpeciesId;
        this.updatePreviewEntity();

        const factBox = this.modal.querySelector('#previewFunFact');
        if (factBox) {
          factBox.innerHTML = `💡 <em>${SPECIES_CATALOG[this.selectedSpeciesId].funFact}</em>`;
        }
      });
    });

    // Size slider
    const sizeSlider = this.modal.querySelector('#fishSizeSlider') as HTMLInputElement;
    const sizeVal = this.modal.querySelector('#fishSizeVal') as HTMLElement;
    sizeSlider?.addEventListener('input', () => {
      this.selectedScale = parseFloat(sizeSlider.value);
      if (sizeVal) {
        let label = 'Normal';
        if (this.selectedScale < 0.8) label = 'Baby / Fry';
        else if (this.selectedScale > 1.2) label = 'Grand Adult';
        sizeVal.textContent = `${label} (${this.selectedScale.toFixed(1)}x)`;
      }
      this.updatePreviewEntity();
    });

    // Randomize name
    const randomNames = [
      'Bubbles', 'Coral', 'Nemo', 'Dory', 'Ziggy', 'Marlin', 'Splash', 'Finley',
      'Sunny', 'Pebble', 'Gill', 'Sparky', 'Echo', 'Tango', 'Marina', 'Rio', 'Pip',
      'Velvet', 'Aurora', 'Neptune', 'Poseidon', 'Cleo', 'Pearl', 'Skye', 'Orion'
    ];
    this.modal.querySelector('#randomizeNameBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      if (input) {
        input.value = randomNames[Math.floor(Math.random() * randomNames.length)];
      }
    });

    // Confirm button
    this.modal.querySelector('#confirmAddFishBtn')?.addEventListener('click', () => {
      const input = this.modal.querySelector('#fishNameInput') as HTMLInputElement;
      const customName = input?.value.trim() || undefined;

      if (this.selectedSpeciesId === 'moon-jellyfish') {
        const jelly = this.aquarium.addJellyfish({
          name: customName,
          scale: this.selectedScale
        });
        this.aquarium.selectedEntity = jelly;
        this.aquarium.onSelectEntity?.(jelly);
      } else {
        const fish = this.aquarium.addFish(this.selectedSpeciesId, {
          name: customName,
          scale: this.selectedScale
        });
        this.aquarium.selectedEntity = fish;
        this.aquarium.onSelectEntity?.(fish);
      }

      // Add a celebratory ripple at top center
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
    if (spec.isJellyfish) {
      this.previewEntity = new Jellyfish(spec, 140, 90, { scale: this.selectedScale });
    } else {
      const fish = new Fish(spec, 140, 90, { scale: this.selectedScale });
      fish.vel.set(spec.swimSpeed.min, 0);
      fish.heading = 0;
      this.previewEntity = fish;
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

        // Preview background
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#041d33');
        grad.addColorStop(1, '#083959');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Water caustic subtle grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(10, 10, w - 20, h - 20);

        if (this.previewEntity instanceof Fish) {
          this.previewEntity.swimPhase += delta * 5.0;
          this.previewEntity.finPhase += delta * 6.0;
          this.previewEntity.pos.set(w * 0.48, h * 0.52);
          this.previewEntity.heading = 0;
          this.previewEntity.spine.update(
            this.previewEntity.pos,
            0,
            this.previewEntity.swimPhase,
            1.0,
            this.previewEntity.species.aspectRatio
          );
          this.previewEntity.draw(ctx, false, false);
        } else if (this.previewEntity instanceof Jellyfish) {
          this.previewEntity.pos.set(w * 0.5, h * 0.45);
          this.previewEntity.update(delta, w, h);
          this.previewEntity.draw(ctx, false, false);
        }
      }

      this.previewAnimFrame = requestAnimationFrame(loop);
    };

    this.previewAnimFrame = requestAnimationFrame(loop);
  }
}
