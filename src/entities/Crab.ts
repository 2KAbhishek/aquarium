import { Vector2D } from '../physics/Vector2D.ts';
import { FishSpeciesDefinition, FishMood, FoodPellet } from '../types.ts';
import { soundManager } from '../audio/SoundManager.ts';
import { nameRegistry } from '../config/NameGenerator.ts';
import {
  drawFloatingHeart,
  drawSelectionReticle,
  isPointInRadius,
  seekAndEatGroundFood,
  drawGroundShadow,
  getGroundLaneY,
  resolveGroundObstacles,
  GroundRockCollider,
  AirstoneSpot
} from './EntityUtils.ts';

/**
 * Halloween Hermit Crab (Ciliopagurus strigatus) rendered in a lifelike side-3/4 view:
 * - Helical spiral turban/conch shell composed of overlapping rounded whorls with natural
 *   sutures, mottled calcified patina, coralline algae flecks, and dark recessed aperture.
 * - Vivid vermilion-orange & ivory zebra-banded curved walking legs planted on the sand.
 * - Articulated asymmetric crushing & feeding claws with a hinged movable upper dactylus.
 * - Banded eyestalks with tiny black corneal pupils, feathered maxillipeds, swept antennae,
 *   and flicking sensory antennules.
 */
export class HermitCrab {
  public id: string;
  public name: string;
  public species: FishSpeciesDefinition;
  public pos: Vector2D;
  public vel: Vector2D;

  public facing: number = 1;
  public targetFacing: number = 1;
  public scale: number = 1.0;
  public depthLayer: number = 2;
  public depthLane: number = Math.random();
  private depthTarget: number = this.depthLane;

  public hunger: number = 80;
  public mood: FishMood = 'happy';

  public legPhase: number = Math.random() * Math.PI * 2;
  public antennaPhase: number = Math.random() * Math.PI * 2;
  public clawPinch: number = 0;
  public walkTimer: number = 0;
  public isWalking: boolean = false;
  public heartTimer: number = 0;

  private readonly shellHue: number;

  constructor(
    species: FishSpeciesDefinition,
    x: number,
    y: number,
    options?: { id?: string; name?: string; scale?: number; depthLane?: number }
  ) {
    this.id = options?.id || 'crab_' + Math.random().toString(36).substring(2, 9);
    this.species = species;
    this.name = nameRegistry.claim(options?.name, species.name);
    this.scale = options?.scale || 0.95 + Math.random() * 0.2;
    this.shellHue = Math.random();
    if (options?.depthLane !== undefined) {
      this.depthLane = options.depthLane;
      this.depthTarget = options.depthLane;
    }

    this.pos = new Vector2D(x, y);
    this.targetFacing = Math.random() > 0.5 ? 1 : -1;
    this.facing = this.targetFacing;
    this.vel = new Vector2D(this.facing * 0.35, 0);
  }

  public update(
    delta: number,
    w: number,
    h: number,
    foods: FoodPellet[],
    getSandY?: (x: number) => number,
    rocks?: GroundRockCollider[],
    airstones?: AirstoneSpot[]
  ): void {
    const dt = Math.min(0.05, delta);
    const baseSand = getSandY ? getSandY(this.pos.x) : h - 150;
    const sandTop = getGroundLaneY(baseSand, this.depthLane) + 2;
    this.pos.y = sandTop;
    this.antennaPhase += dt * 3.1;

    const groundSeek = seekAndEatGroundFood(
      this.pos,
      this.vel,
      foods,
      sandTop,
      220,
      14,
      0.55,
      () => this.eatFood()
    );

    if (groundSeek.isSeeking) {
      this.isWalking = true;
      this.targetFacing = groundSeek.targetFacing;
    } else {
      this.walkTimer -= dt;
      if (this.walkTimer <= 0) {
        this.isWalking = Math.random() > 0.44;
        if (this.isWalking) {
          this.targetFacing = Math.random() > 0.5 ? 1 : -1;
          this.vel.x = this.targetFacing * (0.2 + Math.random() * 0.35);
          this.depthTarget = Math.random();
          this.walkTimer = 2.2 + Math.random() * 3.5;
        } else {
          this.vel.x = 0;
          this.walkTimer = 2.0 + Math.random() * 3.5;
        }
      }
    }

    const pad = 68;
    if (this.pos.x < pad) {
      this.pos.x = pad;
      this.targetFacing = 1;
      this.vel.x = Math.abs(this.vel.x);
    } else if (this.pos.x > w - pad) {
      this.pos.x = w - pad;
      this.targetFacing = -1;
      this.vel.x = -Math.abs(this.vel.x);
    }

    if (this.isWalking) {
      this.pos.x += this.vel.x * dt * 48;
      this.depthLane += (this.depthTarget - this.depthLane) * Math.min(1, dt * 0.38);
      this.legPhase += dt * 8.6;
      this.clawPinch = 0.08 + Math.abs(Math.sin(this.legPhase * 0.48)) * 0.22;
    } else {
      this.clawPinch += (0.04 + Math.max(0, Math.sin(this.antennaPhase * 0.7)) * 0.08 - this.clawPinch) * 0.1;
    }

    const resolved = resolveGroundObstacles(
      this.pos,
      this.vel,
      this.depthLane,
      this.depthTarget,
      baseSand,
      rocks,
      airstones,
      24 * this.scale,
      dt,
      w,
      pad
    );
    this.depthLane = resolved.depthLane;
    this.depthTarget = resolved.depthTarget;
    if (resolved.nearRock && !this.isWalking && !groundSeek.isSeeking) {
      // Natural grazing/shelter pause slightly extended near stone crevices
      this.walkTimer = Math.min(6.0, this.walkTimer + dt * 0.22);
    }
    this.pos.y = getGroundLaneY(getSandY ? getSandY(this.pos.x) : h - 150, this.depthLane) + 2;

    this.facing = this.targetFacing;
    if (this.heartTimer > 0) this.heartTimer -= dt;
  }

  public isPointInside(x: number, y: number, tolerance: number = 0): boolean {
    return isPointInRadius(x, y, this.pos.x, this.pos.y - 4, 31 * this.scale, tolerance);
  }

  public eatFood(): void {
    this.hunger = Math.min(100, this.hunger + 30);
    this.mood = 'happy';
    this.heartTimer = 2.0;
    soundManager.playEat();
  }

  public drawShadow(ctx: CanvasRenderingContext2D, _tankHeight: number): void {
    drawGroundShadow(ctx, this.pos.x - 3 * this.facing, this.pos.y + 1, 31 * this.scale, 8 * this.scale, 9);
  }

  /**
   * Draws a segmented zebra-banded hermit crab walking leg (merus -> arched carpus ->
   * tapering propodus -> sharp curved dark dactylus tip) gripping the sand.
   */
  private drawBandedLeg(
    ctx: CanvasRenderingContext2D,
    baseX: number,
    baseY: number,
    kneeX: number,
    kneeY: number,
    ankleX: number,
    ankleY: number,
    tipX: number,
    tipY: number,
    thickness: number,
    dark: boolean
  ): void {
    const primary = dark ? '#6e2316' : '#cf4322';
    const shade = dark ? '#45150e' : '#962916';
    const stripe = dark ? '#b8a996' : '#f2e8d7';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw dark outline silhouette for crisp joint readability
    ctx.strokeStyle = dark ? 'rgba(28, 12, 8, 0.55)' : 'rgba(54, 18, 10, 0.5)';
    ctx.lineWidth = thickness + 1.4;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(kneeX, kneeY - 1.5, ankleX, ankleY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Base crimson-orange chitin segment (merus -> carpus -> propodus)
    const segGrad = ctx.createLinearGradient(baseX, kneeY, tipX, tipY);
    segGrad.addColorStop(0, shade);
    segGrad.addColorStop(0.5, primary);
    segGrad.addColorStop(1, shade);
    ctx.strokeStyle = segGrad;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(kneeX, kneeY - 1.5, ankleX, ankleY);
    ctx.stroke();

    // Characteristic ivory-white horizontal zebra bands of Ciliopagurus strigatus
    const drawBandOnQuad = (t0: number, t1: number, w: number) => {
      const px = (t: number) =>
        (1 - t) * (1 - t) * baseX + 2 * (1 - t) * t * kneeX + t * t * ankleX;
      const py = (t: number) =>
        (1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * (kneeY - 1.5) + t * t * ankleY;
      ctx.strokeStyle = stripe;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(px(t0), py(t0));
      ctx.lineTo(px(t1), py(t1));
      ctx.stroke();
    };

    drawBandOnQuad(0.18, 0.30, thickness * 0.94);
    drawBandOnQuad(0.46, 0.58, thickness * 0.90);
    drawBandOnQuad(0.75, 0.87, thickness * 0.82);

    // Subtle upper sheen on knee crest
    ctx.strokeStyle = dark ? 'rgba(255, 224, 200, 0.16)' : 'rgba(255, 236, 212, 0.42)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(baseX + 1, baseY - thickness * 0.25);
    ctx.quadraticCurveTo(kneeX, kneeY - thickness * 0.58, ankleX - 0.5, ankleY - thickness * 0.2);
    ctx.stroke();

    // Lower tapering propodus & curved dark chitin claw tip (dactylus)
    ctx.strokeStyle = primary;
    ctx.lineWidth = thickness * 0.68;
    ctx.beginPath();
    ctx.moveTo(ankleX, ankleY);
    ctx.lineTo((ankleX + tipX) * 0.52, (ankleY + tipY) * 0.52);
    ctx.stroke();

    ctx.strokeStyle = stripe;
    ctx.lineWidth = thickness * 0.58;
    ctx.beginPath();
    ctx.moveTo(ankleX + (tipX - ankleX) * 0.28, ankleY + (tipY - ankleY) * 0.28);
    ctx.lineTo(ankleX + (tipX - ankleX) * 0.54, ankleY + (tipY - ankleY) * 0.54);
    ctx.stroke();

    // Sharp curved obsidian dactylus claw tip gripping the sand
    ctx.strokeStyle = '#241510';
    ctx.lineWidth = Math.max(1.2, thickness * 0.44);
    ctx.beginPath();
    ctx.moveTo(ankleX + (tipX - ankleX) * 0.55, ankleY + (tipY - ankleY) * 0.55);
    ctx.quadraticCurveTo(
      tipX - 0.6,
      (ankleY + tipY) * 0.5 + 1.8,
      tipX,
      tipY
    );
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Renders an authentic coiled helical gastropod shell built from overlapping bulbous whorls
   * tapering to a real pointed spire apex, complete with sutural creases, weathered calcified
   * ridges, and subtle coralline algae spots.
   */
  private drawSpiralShell(ctx: CanvasRenderingContext2D): void {
    const warmShift = this.shellHue > 0.5;
    const baseDark = warmShift ? '#4f3a2c' : '#4a433d';
    const baseMid = warmShift ? '#a98c72' : '#9c9286';
    const baseLight = warmShift ? '#dfd0b8' : '#dbd5c9';
    const stripeColor = warmShift ? 'rgba(98, 56, 36, 0.52)' : 'rgba(66, 62, 58, 0.48)';
    const algaeColor = warmShift ? 'rgba(156, 86, 108, 0.26)' : 'rgba(104, 128, 86, 0.24)';

    ctx.save();
    // Tilt naturally up & backward over the hermit crab's thorax
    ctx.translate(-5.5, -9.5);
    ctx.rotate(-0.42);

    // Draw overlapping helical whorls from tiny apex spire -> broad body whorl
    const whorls = [
      { cx: -21.5, cy: 0.4, rx: 3.4, ry: 2.8, rot: -0.1 },
      { cx: -17.5, cy: 0.1, rx: 5.2, ry: 4.5, rot: -0.05 },
      { cx: -12.6, cy: -0.1, rx: 7.4, ry: 6.7, rot: 0.03 },
      { cx: -6.8, cy: -0.2, rx: 9.8, ry: 9.0, rot: 0.08 },
      { cx: 1.2, cy: 0.2, rx: 12.6, ry: 11.2, rot: 0.12 }
    ];

    for (let i = 0; i < whorls.length; i++) {
      const wh = whorls[i];
      ctx.save();
      ctx.translate(wh.cx, wh.cy);
      ctx.rotate(wh.rot);

      // Sculpted rounded shell whorl dome
      const wGrad = ctx.createRadialGradient(-wh.rx * 0.25, -wh.ry * 0.35, 0.8, 0, 0, wh.rx * 1.25);
      wGrad.addColorStop(0, baseLight);
      wGrad.addColorStop(0.45, baseMid);
      wGrad.addColorStop(0.88, baseDark);
      wGrad.addColorStop(1, '#2b1f18');

      ctx.beginPath();
      ctx.ellipse(0, 0, wh.rx, wh.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = wGrad;
      ctx.fill();

      // Clipped natural spiral growth bands & subtle nodules along whorl curve
      ctx.save();
      ctx.clip();

      ctx.strokeStyle = stripeColor;
      ctx.lineWidth = Math.max(0.9, 1.5 + i * 0.32);
      for (const band of [-0.46, 0.04, 0.52]) {
        ctx.beginPath();
        ctx.moveTo(-wh.rx * 1.1, wh.ry * (band - 0.16));
        ctx.quadraticCurveTo(0, wh.ry * (band + 0.14), wh.rx * 1.1, wh.ry * (band - 0.08));
        ctx.stroke();
      }

      // Checkered natural shell mottling & coralline algae patches
      ctx.fillStyle = 'rgba(255, 246, 232, 0.24)';
      ctx.beginPath();
      ctx.ellipse(-wh.rx * 0.18, -wh.ry * 0.42, wh.rx * 0.58, wh.ry * 0.26, -0.15, 0, Math.PI * 2);
      ctx.fill();

      if (i >= 2) {
        ctx.fillStyle = algaeColor;
        ctx.beginPath();
        ctx.ellipse(-wh.rx * 0.32, wh.ry * 0.28, wh.rx * 0.38, wh.ry * 0.24, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle dark suture shadow where previous whorl nests into this one
      if (i > 0) {
        ctx.strokeStyle = 'rgba(32, 21, 14, 0.52)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(-wh.rx * 0.72, 0, wh.rx * 0.46, wh.ry * 0.92, 0, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }
      ctx.restore();

      // Delicate weathered contour rim
      ctx.strokeStyle = 'rgba(38, 26, 18, 0.56)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.restore();
    }

    // Small pointed apex tip completing the conical spire
    ctx.beginPath();
    ctx.moveTo(-23.2, -1.6);
    ctx.lineTo(-27.2, 0.8);
    ctx.lineTo(-22.8, 2.8);
    ctx.closePath();
    ctx.fillStyle = '#5c4636';
    ctx.fill();

    // Thickened glossy rolled outer shell lip + dark recessed inner aperture cavity
    ctx.beginPath();
    ctx.ellipse(9.6, 2.0, 5.4, 8.6, 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#1d130e';
    ctx.fill();

    const lipGrad = ctx.createLinearGradient(5, -6, 15, 10);
    lipGrad.addColorStop(0, baseLight);
    lipGrad.addColorStop(0.55, '#c4ab8e');
    lipGrad.addColorStop(1, '#785a42');
    ctx.strokeStyle = lipGrad;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(9.2, 2.0, 6.2, -Math.PI * 0.72, Math.PI * 0.78);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws the armored crimson-and-ivory crushing claw (cheliped) with a carpus elbow joint,
   * sculpted palm/propodus, and a separately hinged upper movable finger (dactylus).
   */
  private drawClaw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    angle: number,
    openAmt: number,
    dark: boolean
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    const bodyCol = dark ? '#7e2a1a' : '#d64522';
    const bodyDeep = dark ? '#4d170e' : '#8f2514';
    const bandCol = dark ? '#cbbba5' : '#f4ebdb';

    // Rounded carpus elbow attaching back into the shell aperture
    ctx.fillStyle = bodyDeep;
    ctx.beginPath();
    ctx.ellipse(-2.5, 0.8, 4.6, 3.3, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bandCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-1.2, -2.0);
    ctx.lineTo(-0.4, 3.4);
    ctx.stroke();

    // Sculpted palm (propodus) with iconic zebra banding + fixed lower finger
    const palmGrad = ctx.createRadialGradient(4.5, -1.8, 1.0, 5.5, 0.5, 10.5);
    palmGrad.addColorStop(0, dark ? '#a13824' : '#eb6a38');
    palmGrad.addColorStop(0.65, bodyCol);
    palmGrad.addColorStop(1, bodyDeep);

    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.moveTo(-1, -1.8);
    ctx.bezierCurveTo(3.5, -6.2, 10.2, -5.0, 12.6, -1.2);
    ctx.quadraticCurveTo(16.2, 0.6, 17.5, 1.8); // fixed lower finger tip
    ctx.quadraticCurveTo(13.2, 4.8, 7.6, 4.8);
    ctx.bezierCurveTo(3.2, 4.8, -0.2, 3.0, -1, -1.8);
    ctx.closePath();
    ctx.fill();

    // Zebra ivory rings across the palm
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = bandCol;
    ctx.lineWidth = 2.0;
    for (const bx of [2.5, 6.8, 10.8]) {
      ctx.beginPath();
      ctx.moveTo(bx - 0.8, -6.2);
      ctx.quadraticCurveTo(bx + 1.4, 0, bx - 0.6, 6.0);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = dark ? 'rgba(32, 12, 8, 0.55)' : 'rgba(56, 18, 10, 0.5)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Pale ivory tooth edge on fixed lower finger
    ctx.fillStyle = bandCol;
    ctx.beginPath();
    ctx.ellipse(14.0, 1.2, 3.0, 1.15, 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Hinged movable upper finger (dactylus) that actually pinches open/closed!
    ctx.save();
    ctx.translate(10.6, -1.4);
    ctx.rotate(-0.12 - openAmt);
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(-0.5, 0.6);
    ctx.bezierCurveTo(1.8, -2.8, 5.2, -2.2, 7.6, 0.4);
    ctx.quadraticCurveTo(4.6, 2.0, -0.5, 1.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = bandCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2.4, -1.8);
    ctx.lineTo(2.6, 1.6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(42, 16, 10, 0.55)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();

    // Subtle specular tubercles on the armored palm
    ctx.fillStyle = dark ? 'rgba(255, 224, 200, 0.16)' : 'rgba(255, 240, 220, 0.42)';
    ctx.beginPath();
    ctx.arc(4.4, -2.6, 0.9, 0, Math.PI * 2);
    ctx.arc(8.4, -2.1, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  public draw(ctx: CanvasRenderingContext2D, isSelected: boolean = false): void {
    const bodyBob = this.isWalking ? Math.abs(Math.sin(this.legPhase)) * -1.4 : 0;

    ctx.save();
    ctx.translate(this.pos.x, this.pos.y + bodyBob);
    ctx.scale(this.facing * this.scale, this.scale);

    const w1 = this.isWalking ? Math.sin(this.legPhase) : 0;
    const w2 = this.isWalking ? Math.sin(this.legPhase + 2.2) : 0;
    const w3 = this.isWalking ? Math.sin(this.legPhase + Math.PI) : 0;
    const w4 = this.isWalking ? Math.sin(this.legPhase + Math.PI + 2.0) : 0;

    // 1. Far-side walking legs (arching up & planting cleanly down on sand y = 8.5..9.5)
    this.drawBandedLeg(ctx, 1.5, -1.5, 9.5, -7.2 + w3 * 1.4, 15.8, 1.0 + w3 * 0.9, 19.2 + w3 * 2.1, 8.8 - Math.max(0, w3) * 1.8, 3.0, true);
    this.drawBandedLeg(ctx, -2.8, -0.8, 3.2, -5.8 + w4 * 1.3, 8.2, 2.2 + w4 * 0.9, 11.2 + w4 * 1.9, 9.0 - Math.max(0, w4) * 1.6, 2.7, true);

    // 2. Far-side smaller right feeding claw tucked slightly forward
    this.drawClaw(ctx, 8.2, -1.2, 0.66, -0.34 - this.clawPinch * 0.5, this.clawPinch * 0.7, true);

    // 3. Sculpted helical spiral marine snail shell nested naturally over torso
    this.drawSpiralShell(ctx);

    // 4. Armored cephalothorax shield nestled inside the dark shell aperture
    const shieldGrad = ctx.createRadialGradient(5.2, -3.2, 1.0, 4.5, -0.6, 9.2);
    shieldGrad.addColorStop(0, '#e36434');
    shieldGrad.addColorStop(0.55, '#b83c20');
    shieldGrad.addColorStop(1, '#5e1c10');
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    ctx.moveTo(-2.5, -6.5);
    ctx.bezierCurveTo(3.5, -8.2, 9.5, -5.4, 10.6, -0.2);
    ctx.bezierCurveTo(10.2, 3.6, 5.2, 4.8, 0.2, 3.8);
    ctx.bezierCurveTo(-2.2, 2.2, -3.2, -3.0, -2.5, -6.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 16, 10, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Subtle ivory collar trim across shield brow
    ctx.strokeStyle = 'rgba(244, 232, 212, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2.2, -5.6);
    ctx.quadraticCurveTo(6.2, -5.2, 8.8, -2.2);
    ctx.stroke();

    // 5. Delicate feathered mouthparts (maxillipeds) gently waving at aperture base
    ctx.strokeStyle = '#e09a72';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    const mpWave = Math.sin(this.antennaPhase * 2.4) * 1.4;
    ctx.beginPath();
    ctx.moveTo(9.8, 0.4);
    ctx.lineTo(13.2, 1.8 + mpWave * 0.4);
    ctx.moveTo(9.5, 1.8);
    ctx.lineTo(12.6, 3.4 - mpWave * 0.35);
    ctx.stroke();

    // 6. Long graceful swept twin antennae (two-segment curve) + short bent antennules
    const a1 = Math.sin(this.antennaPhase) * 3.8;
    const a2 = Math.sin(this.antennaPhase + 1.2) * 3.2;
    ctx.strokeStyle = 'rgba(222, 128, 86, 0.86)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(9.2, -2.8);
    ctx.bezierCurveTo(15.5, -9.5 + a1 * 0.5, 23.0, -13.5 + a1 * 0.8, 30.5, -14.2 + a1 * 1.1);
    ctx.moveTo(8.6, -3.6);
    ctx.bezierCurveTo(14.5, -11.5 + a2 * 0.5, 21.0, -16.8 + a2 * 0.8, 28.0, -18.5 + a2 * 1.1);
    ctx.stroke();

    // Short bent crimson-tipped antennules (sensory flickers)
    const flick = Math.sin(this.antennaPhase * 3.2) * 1.5;
    ctx.strokeStyle = '#d95534';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(10.0, -1.6);
    ctx.lineTo(14.2, -3.6 + flick * 0.4);
    ctx.lineTo(16.6, -2.2 + flick);
    ctx.stroke();

    // 7. Slender crimson-and-ivory banded eyestalks with tiny black corneal pupils
    for (const [bx, by, tx, ty] of [
      [8.6, -4.4, 13.4, -10.8],
      [5.8, -5.2, 9.2, -11.6]
    ]) {
      ctx.strokeStyle = '#d44926';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = '#f2e6d4';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(bx + (tx - bx) * 0.38, by + (ty - by) * 0.38);
      ctx.lineTo(bx + (tx - bx) * 0.64, by + (ty - by) * 0.64);
      ctx.stroke();

      // Dark glossy corneal cap
      ctx.fillStyle = '#0c0d10';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 2.0, 1.7, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.beginPath();
      ctx.arc(tx - 0.55, ty - 0.55, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Near-side vivid zebra-banded walking legs planted firmly on the sand
    this.drawBandedLeg(ctx, 2.8, 0.8, 12.2, -5.8 + w1 * 1.5, 19.6, 2.0 + w1 * 1.0, 22.8 + w1 * 2.4, 9.4 - Math.max(0, w1) * 2.0, 3.6, false);
    this.drawBandedLeg(ctx, -2.0, 1.4, 4.6, -4.2 + w2 * 1.4, 9.8, 3.4 + w2 * 0.9, 12.6 + w2 * 2.1, 9.6 - Math.max(0, w2) * 1.8, 3.2, false);

    // 9. Prominent armored left crushing claw with articulated hinged upper finger
    this.drawClaw(ctx, 6.2, 2.8, 0.92, 0.14 + Math.sin(this.legPhase * 0.35) * 0.06, this.clawPinch, false);

    if (isSelected) {
      drawSelectionReticle(ctx, -1, -4, 34);
    }
    if (this.heartTimer > 0) {
      drawFloatingHeart(ctx, 0, -32, this.heartTimer, this.scale);
    }

    ctx.restore();
  }
}
