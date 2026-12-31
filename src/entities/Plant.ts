import { Vector2D } from '../physics/Vector2D.ts';

export type FoliageType = 'vallisneria' | 'amazon-sword' | 'red-rotala' | 'kelp' | 'soft-coral';

/**
 * Fluid wake emitter emitted by any swimming creature moving near vegetation.
 */
export interface WakeEmitter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  depthLayer?: number;
}

/**
 * Natural aquatic plant cluster rendered with organic tapering quadratic paths
 * and smooth spring-damper wake physics so fish glide through foliage without snapping.
 */
export class PlantStalk {
  public rootX: number;
  public rootY: number;
  public height: number;
  public segmentCount: number;
  public variety: FoliageType;
  public primaryColor: string;
  public midColor: string;
  public tipColor: string;
  public waveOffset: number;
  public swayAmplitude: number;
  public leafWidth: number;
  public layer: 'background' | 'foreground';
  private bladeOffsets: { dx: number; hMul: number; wMul: number; curve: number; phase: number; lag: number }[] = [];

  // Smooth spring-damper fluid wake state (eliminates sudden snapping!)
  private wakeOffset: number = 0;
  private wakeVel: number = 0;
  private wakeImpactY: number = 0.5; // normalized height (0 root -> 1 tip) where creature passed

  constructor(
    rootX: number,
    rootY: number,
    height: number,
    layer: 'background' | 'foreground' = 'background',
    variety: FoliageType = 'vallisneria'
  ) {
    this.rootX = rootX;
    this.rootY = rootY;
    this.height = height;
    this.segmentCount = variety === 'kelp' ? 10 : 8;
    this.layer = layer;
    this.variety = variety;
    this.waveOffset = Math.random() * Math.PI * 2;
    this.swayAmplitude = variety === 'amazon-sword' ? 10 + Math.random() * 6 : 16 + Math.random() * 16;
    this.leafWidth = 10 + Math.random() * 6;

    const isBg = layer === 'background';
    switch (variety) {
      case 'red-rotala':
        this.primaryColor = isBg ? '#4f2c33' : '#6e353a';
        this.midColor = isBg ? '#7a4146' : '#a8534d';
        this.tipColor = isBg ? '#9d5b54' : '#c9785d';
        break;
      case 'amazon-sword':
        this.primaryColor = isBg ? '#183b2a' : '#214f34';
        this.midColor = isBg ? '#265436' : '#347342';
        this.tipColor = isBg ? '#3d7042' : '#589452';
        this.leafWidth = 18 + Math.random() * 10;
        break;
      case 'kelp':
        this.primaryColor = isBg ? '#1e3c2c' : '#2c5433';
        this.midColor = isBg ? '#2d5738' : '#437340';
        this.tipColor = isBg ? '#467346' : '#67944d';
        break;
      case 'soft-coral':
        this.primaryColor = isBg ? '#5c4146' : '#7d5258';
        this.midColor = isBg ? '#8a6263' : '#b57b78';
        this.tipColor = isBg ? '#b38b83' : '#d6a596';
        break;
      case 'vallisneria':
      default:
        this.primaryColor = isBg ? '#17382f' : '#1f4f3c';
        this.midColor = isBg ? '#265441' : '#357350';
        this.tipColor = isBg ? '#3e7351' : '#5f9e66';
        break;
    }

    const count =
      variety === 'vallisneria'
        ? 5 + Math.floor(Math.random() * 3)
        : variety === 'amazon-sword'
          ? 6 + Math.floor(Math.random() * 3)
          : variety === 'red-rotala'
            ? 3 + Math.floor(Math.random() * 2)
            : variety === 'soft-coral'
              ? 4 + Math.floor(Math.random() * 2)
              : 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * (variety === 'amazon-sword' ? 1.55 : 0.72);
      this.bladeOffsets.push({
        dx: (Math.random() - 0.5) * (variety === 'amazon-sword' ? 14 : 18),
        hMul: 0.62 + Math.random() * 0.45,
        wMul: 0.72 + Math.random() * 0.5,
        curve: spread,
        phase: Math.random() * Math.PI * 2,
        lag: 0.72 + Math.random() * 0.55
      });
    }
  }

  /**
   * Localized bend profile along a blade (0 root -> 1 tip) peaking near wakeImpactY.
   */
  private bendFactor(p: number): number {
    const d = p - this.wakeImpactY;
    const localBump = Math.exp(-d * d * 5.2);
    return p * (0.55 + localBump * 0.72);
  }

  /**
   * Advances the damped underwater spring driven by smooth depth-coupled creature wakes.
   */
  public updateWake(delta: number, wakes: WakeEmitter[]): void {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    let targetImpulse = 0;
    let weightedY = 0;
    let totalW = 0;

    const maxStiffness = this.variety === 'soft-coral' ? 13.0 : this.variety === 'amazon-sword' ? 10.5 : 6.8;
    const damping = this.variety === 'soft-coral' ? 5.6 : this.variety === 'amazon-sword' ? 4.8 : 3.4;

    for (let i = 0; i < wakes.length; i++) {
      const w = wakes[i];
      const dy = this.rootY - w.y;
      if (dy < -28 || dy > this.height + 36) continue;

      const reach = Math.max(66, w.radius + 36);
      const dx = this.rootX - w.x;
      if (Math.abs(dx) > reach) continue;

      // Couple wake strength naturally by depth layer (far fish mainly sway background plants,
      // foreground/bottom creatures mainly brush foreground plants!)
      let layerWeight = 1.0;
      if (w.depthLayer !== undefined) {
        if (this.layer === 'background') {
          layerWeight = w.depthLayer === 0 ? 1.0 : w.depthLayer === 1 ? 0.52 : 0.28;
        } else {
          layerWeight = w.depthLayer === 0 ? 0.2 : w.depthLayer === 1 ? 0.72 : 1.0;
        }
      }

      // Smooth Gaussian spatial falloff (C∞ continuous — zero snapping at boundaries!)
      const u = dx / reach;
      const gauss = Math.exp(-u * u * 3.1);
      const hFrac = Math.max(0.08, Math.min(1, dy / Math.max(1, this.height)));
      const verticalWeight = Math.sin(hFrac * Math.PI * 0.85) * 0.8 + 0.25;

      // 1. Slipstream drag along creature's actual swim/walk direction
      const dragForce = w.vx * 22.0 * gauss * verticalWeight;

      // 2. Smooth zero-crossing bow wave push (equals 0 cleanly at dx=0, never jumps sign!)
      const bowForce = u * 18.0 * gauss * verticalWeight;

      const mag = w.radius / 34;
      targetImpulse += (dragForce + bowForce) * Math.min(1.6, Math.max(0.45, mag)) * layerWeight;

      const wAmt = gauss * (Math.abs(w.vx) + 0.6) * layerWeight;
      weightedY += hFrac * wAmt;
      totalW += wAmt;
    }

    if (totalW > 0.01) {
      const targetY = weightedY / totalW;
      this.wakeImpactY += (targetY - this.wakeImpactY) * Math.min(1, dt * 4.5);
    }

    // Clamp max fluid impulse for calm, natural maximum bend
    targetImpulse = Math.max(-42, Math.min(42, targetImpulse));

    // Critically-damped spring integration
    const springForce = -maxStiffness * this.wakeOffset;
    const dampForce = -damping * this.wakeVel;
    this.wakeVel += (springForce + dampForce + targetImpulse * 2.4) * dt;
    this.wakeOffset += this.wakeVel * dt;

    // Gentle safety clamp without hard discontinuity
    if (this.wakeOffset > 38) {
      this.wakeOffset = 38;
      this.wakeVel *= 0.4;
    } else if (this.wakeOffset < -38) {
      this.wakeOffset = -38;
      this.wakeVel *= 0.4;
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    time: number,
    _nearbyPoints: Vector2D[] = [],
    currentStrength: number = 0.85,
    isBio: boolean = false
  ): void {
    ctx.save();
    const t = time * (0.55 + currentStrength * 0.45);
    const swayScale = 0.55 + currentStrength * 0.55;
    const fishPushX = this.wakeOffset;

    if (this.layer === 'background') {
      ctx.globalAlpha = isBio ? 0.55 : 0.66;
    } else {
      ctx.globalAlpha = isBio ? 0.72 : 0.92;
      // Subtle grounded root-crown AO shadow anchoring foreground flora into sand
      ctx.save();
      ctx.fillStyle = isBio ? 'rgba(4, 12, 22, 0.34)' : 'rgba(8, 18, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(this.rootX, this.rootY + 2, this.variety === 'amazon-sword' ? 22 : 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.variety === 'vallisneria') {
      this.drawRibbonCluster(ctx, t, swayScale, fishPushX);
    } else if (this.variety === 'amazon-sword') {
      this.drawSwordRosette(ctx, t, swayScale, fishPushX);
    } else if (this.variety === 'red-rotala') {
      this.drawStemCluster(ctx, t, swayScale, fishPushX);
    } else if (this.variety === 'soft-coral') {
      this.drawSoftCoral(ctx, t, swayScale, fishPushX, isBio);
    } else {
      this.drawKelpCluster(ctx, t, swayScale, fishPushX);
    }

    ctx.restore();
  }

  /**
   * Lush tapered Vallisneria ribbons — filled tapering blades instead of uniform stroked lines.
   */
  private drawRibbonCluster(
    ctx: CanvasRenderingContext2D,
    t: number,
    swayScale: number,
    fishPushX: number
  ): void {
    const baseW = this.layer === 'foreground' ? 6.5 : 4.6;
    const baseDrift = 14 * swayScale; // gentle right current lean
    const midBend = this.bendFactor(0.52);
    const tipBend = this.bendFactor(1.0);

    for (let i = 0; i < this.bladeOffsets.length; i++) {
      const b = this.bladeOffsets[i];
      const h = this.height * b.hMul;
      const w = baseW * b.wMul;
      const rx = this.rootX + b.dx;
      const ry = this.rootY;

      const sway1 = Math.sin(t * 1.15 + this.waveOffset + b.phase) * this.swayAmplitude * 0.45 * swayScale + baseDrift * 0.45 + fishPushX * midBend;
      const sway2 = Math.sin(t * 1.15 + this.waveOffset + b.phase - 1.1) * this.swayAmplitude * 0.9 * swayScale + baseDrift + fishPushX * tipBend;

      const mx = rx + b.curve * h * 0.25 + sway1;
      const my = ry - h * 0.52;
      const tx = rx + b.curve * h * 0.42 + sway2;
      const ty = ry - h;

      // Filled tapered blade polygon
      ctx.beginPath();
      ctx.moveTo(rx - w * 0.5, ry);
      ctx.quadraticCurveTo(mx - w * 0.42, my, tx, ty);
      ctx.quadraticCurveTo(mx + w * 0.42, my, rx + w * 0.5, ry);
      ctx.closePath();

      ctx.fillStyle = i % 2 === 0 ? this.midColor : this.primaryColor;
      ctx.fill();

      // Subtle translucent edge highlight catching top light
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(rx - w * 0.15, ry - 4);
      ctx.quadraticCurveTo(mx - w * 0.12, my, tx, ty + 2);
      ctx.strokeStyle = this.tipColor;
      ctx.globalAlpha *= 0.65;
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Natural Amazon Sword / Cryptocoryne rosette: sculpted curved blades fanning from a single crown.
   */
  private drawSwordRosette(
    ctx: CanvasRenderingContext2D,
    t: number,
    swayScale: number,
    fishPushX: number
  ): void {
    for (let i = 0; i < this.bladeOffsets.length; i++) {
      const b = this.bladeOffsets[i];
      const len = this.height * 0.68 * b.hMul;
      const maxW = this.leafWidth * b.wMul * 0.72;
      const rx = this.rootX + b.dx * 0.4;
      const ry = this.rootY;

      const baseAngle = -Math.PI * 0.5 + b.curve * 0.78;
      const sway = Math.sin(t * 1.1 + this.waveOffset + b.phase) * 0.08 * swayScale + (fishPushX * 0.014 * this.bendFactor(0.75));
      const ang = baseAngle + sway;

      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);

      const petiole = len * 0.22;
      const midDist = len * 0.58;
      const tipX = rx + dx * len + Math.sin(t * 1.3 + b.phase) * 4 * swayScale + fishPushX * 0.22 * this.bendFactor(1.0);
      const tipY = ry + dy * len;

      const pStartX = rx + dx * petiole;
      const pStartY = ry + dy * petiole;
      const leftCtrlX = rx + dx * midDist + nx * maxW;
      const leftCtrlY = ry + dy * midDist + ny * maxW;
      const rightCtrlX = rx + dx * midDist - nx * maxW;
      const rightCtrlY = ry + dy * midDist - ny * maxW;

      // Stem petiole
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(pStartX, pStartY);
      ctx.strokeStyle = this.primaryColor;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Broad gracefully arching leaf blade
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY);
      ctx.quadraticCurveTo(leftCtrlX, leftCtrlY, tipX, tipY);
      ctx.quadraticCurveTo(rightCtrlX, rightCtrlY, pStartX, pStartY);
      ctx.closePath();

      ctx.fillStyle = i % 3 === 0 ? this.tipColor : i % 2 === 0 ? this.midColor : this.primaryColor;
      ctx.fill();

      // Delicate central midrib vein
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY);
      ctx.quadraticCurveTo(rx + dx * midDist, ry + dy * midDist, tipX, tipY);
      ctx.strokeStyle = 'rgba(220, 245, 200, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }

  /**
   * Soft branching Rotala stems with natural alternating tapered leaves (muted warm olive-rose tips).
   */
  private drawStemCluster(
    ctx: CanvasRenderingContext2D,
    t: number,
    swayScale: number,
    fishPushX: number
  ): void {
    const baseDrift = 10 * swayScale;
    for (let s = 0; s < this.bladeOffsets.length; s++) {
      const b = this.bladeOffsets[s];
      const h = this.height * b.hMul;
      const rx = this.rootX + b.dx;
      const ry = this.rootY;

      const pts: { x: number; y: number }[] = [{ x: rx, y: ry }];
      const segs = 7;
      for (let i = 1; i <= segs; i++) {
        const p = i / segs;
        const sway =
          Math.sin(t * 1.2 + this.waveOffset + b.phase + p * 1.9) * Math.pow(p, 1.35) * this.swayAmplitude * 0.7 * swayScale +
          baseDrift * p +
          fishPushX * this.bendFactor(p);
        pts.push({
          x: rx + b.curve * h * 0.22 * p + sway,
          y: ry - h * p
        });
      }

      // Smooth organic quadratic stem reaching all the way to the tip
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) * 0.5;
        const yc = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.strokeStyle = this.primaryColor;
      ctx.lineWidth = this.layer === 'foreground' ? 2.2 : 1.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Layered pairs of soft lanceolate leaflets transitioning toward sunlit tip color
      for (let i = 2; i < pts.length; i++) {
        const pt = pts[i];
        const p = i / segs;
        const leafLen = (11 + (1 - p * 0.35) * 6) * (this.layer === 'foreground' ? 1 : 0.8);
        const leafW = 3.2;
        const flutter = Math.sin(t * 2.0 + i + b.phase) * 0.14;

        ctx.fillStyle = p > 0.68 ? this.tipColor : p > 0.35 ? this.midColor : this.primaryColor;

        for (const side of [-1, 1]) {
          const ang = side * (0.85 - p * 0.22) - Math.PI * 0.5 + flutter;
          const tipX = pt.x + Math.cos(ang) * leafLen;
          const tipY = pt.y + Math.sin(ang) * leafLen;
          const mx = (pt.x + tipX) * 0.5;
          const my = (pt.y + tipY) * 0.5;
          const nx = -Math.sin(ang) * leafW;
          const ny = Math.cos(ang) * leafW;

          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.quadraticCurveTo(mx + nx, my + ny, tipX, tipY);
          ctx.quadraticCurveTo(mx - nx, my - ny, pt.x, pt.y);
          ctx.fill();
        }
      }
    }
  }

  /**
   * Graceful swaying kelp fronds with ruffled ribbon blades.
   */
  private drawKelpCluster(
    ctx: CanvasRenderingContext2D,
    t: number,
    swayScale: number,
    fishPushX: number
  ): void {
    const baseDrift = 16 * swayScale;
    for (let s = 0; s < this.bladeOffsets.length; s++) {
      const b = this.bladeOffsets[s];
      const h = this.height * b.hMul;
      const rx = this.rootX + b.dx;
      const ry = this.rootY;

      const pts: { x: number; y: number }[] = [{ x: rx, y: ry }];
      const segs = 8;
      for (let i = 1; i <= segs; i++) {
        const p = i / segs;
        const sway =
          Math.sin(t * 0.95 + this.waveOffset + b.phase + p * 2.2) * Math.pow(p, 1.3) * this.swayAmplitude * swayScale +
          baseDrift * p +
          fishPushX * this.bendFactor(p);
        pts.push({
          x: rx + b.curve * h * 0.16 * p + sway,
          y: ry - h * p
        });
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) * 0.5;
        const yc = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.strokeStyle = this.primaryColor;
      ctx.lineWidth = this.layer === 'foreground' ? 3.2 : 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      for (let i = 2; i < pts.length; i++) {
        const pt = pts[i];
        const side = i % 2 === 0 ? 1 : -1;
        const p = i / segs;
        const frondLen = (24 + (1 - p * 0.35) * 16) * (this.layer === 'foreground' ? 1 : 0.78);
        const wave = Math.sin(t * 1.45 + i * 0.8 + b.phase) * 7 * swayScale;

        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.quadraticCurveTo(
          pt.x + side * frondLen * 0.55,
          pt.y - 10 + wave * 0.5,
          pt.x + side * frondLen,
          pt.y - 3 + wave
        );
        ctx.quadraticCurveTo(
          pt.x + side * frondLen * 0.45,
          pt.y + 8 + wave * 0.4,
          pt.x,
          pt.y + 2
        );
        ctx.closePath();
        ctx.fillStyle = p > 0.65 ? this.tipColor : this.midColor;
        ctx.fill();
      }
    }
  }

  /**
   * Muted organic branching reef gorgonian / soft coral fans.
   */
  private drawSoftCoral(
    ctx: CanvasRenderingContext2D,
    t: number,
    swayScale: number,
    fishPushX: number,
    isBio: boolean
  ): void {
    const h = this.height * 0.44;
    const rx = this.rootX;
    const ry = this.rootY;
    const sway = Math.sin(t * 0.9 + this.waveOffset) * 5.5 * swayScale + fishPushX * 0.25;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < this.bladeOffsets.length; i++) {
      const b = this.bladeOffsets[i];
      const bLen = h * b.hMul;
      const spread = b.curve * 0.85;
      const bend = Math.sin(i * 1.7 + this.waveOffset) * 14;
      const midX = rx + Math.sin(spread) * bLen * 0.42 + bend + sway * 0.42;
      const midY = ry - Math.cos(spread) * bLen * 0.48;
      const tipX = rx + Math.sin(spread) * bLen * 0.82 - bend * 0.3 + sway;
      const tipY = ry - Math.cos(spread) * bLen * 0.92;

      // Tapered organic fleshy branch
      const nx = Math.cos(spread) * (4.6 * b.wMul);
      const ny = Math.sin(spread) * 1.4;
      ctx.beginPath();
      ctx.moveTo(rx - nx, ry);
      ctx.quadraticCurveTo(midX - nx * 0.58, midY - ny * 0.4, tipX, tipY);
      ctx.quadraticCurveTo(midX + nx * 0.58, midY + ny * 0.4, rx + nx, ry);
      ctx.closePath();
      ctx.fillStyle = isBio ? '#4e9aa8' : i % 2 === 0 ? this.midColor : this.primaryColor;
      ctx.fill();

      // Curved rounded side lobe
      const forkAng = spread + (i % 2 === 0 ? 0.52 : -0.52);
      const fLen = bLen * 0.42;
      const fx = midX + Math.sin(forkAng) * fLen + sway * 0.45;
      const fy = midY - Math.cos(forkAng) * fLen;
      ctx.strokeStyle = isBio ? '#6fd4d4' : this.tipColor;
      ctx.lineWidth = 4.0 * b.wMul;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.quadraticCurveTo((midX + fx) * 0.5 + (i % 2 === 0 ? -5 : 5), (midY + fy) * 0.5 - 6, fx, fy);
      ctx.stroke();

      // Soft polyp cap dots
      ctx.fillStyle = isBio ? 'rgba(145, 248, 240, 0.72)' : 'rgba(235, 204, 186, 0.58)';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.4 * b.wMul, 0, Math.PI * 2);
      ctx.arc(fx, fy, 2.2 * b.wMul, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Naturalistic Sea Anemone with soft tapered fleshy tentacles in harmonious reef hues.
 */
export class SeaAnemone {
  public rootX: number;
  public rootY: number;
  public scale: number;
  public tentacleCount: number = 24;
  private specs: { spread: number; baseX: number; len: number; phase: number; hueOffset: number }[] = [];
  private wakeOffset: number = 0;
  private wakeVel: number = 0;

  constructor(rootX: number, rootY: number, scale: number = 1.0) {
    this.rootX = rootX;
    this.rootY = rootY;
    this.scale = scale;
    for (let i = 0; i < this.tentacleCount; i++) {
      const frac = i / (this.tentacleCount - 1) - 0.5;
      this.specs.push({
        spread: frac * 1.95 + (Math.random() - 0.5) * 0.14,
        baseX: frac * 22,
        len: 28 + (1 - Math.abs(frac) * 1.4) * 14 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        hueOffset: Math.random()
      });
    }
  }

  public updateWake(delta: number, wakes: WakeEmitter[]): void {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    let impulse = 0;
    const reach = 58 * this.scale;
    for (let i = 0; i < wakes.length; i++) {
      const w = wakes[i];
      if (w.depthLayer === 0) continue; // Far background swimmers don't brush foreground anemones
      const dx = this.rootX - w.x;
      const dy = this.rootY - 26 * this.scale - w.y;
      if (Math.abs(dx) > reach || Math.abs(dy) > 54 * this.scale) continue;
      const u = dx / reach;
      const gauss = Math.exp(-u * u * 3.0);
      impulse += (w.vx * 16.0 + u * 10.0) * gauss;
    }
    impulse = Math.max(-24, Math.min(24, impulse));
    this.wakeVel += (-9.5 * this.wakeOffset - 4.4 * this.wakeVel + impulse * 2.2) * dt;
    this.wakeOffset += this.wakeVel * dt;
    this.wakeOffset = Math.max(-18, Math.min(18, this.wakeOffset));
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    time: number,
    currentStrength: number = 0.85,
    isBio: boolean = false
  ): void {
    ctx.save();
    ctx.translate(this.rootX, this.rootY);
    ctx.scale(this.scale, this.scale);

    const t = time * (0.9 + currentStrength * 0.45);
    const drift = currentStrength * 4.5 + this.wakeOffset;

    // Soft rounded foot/column nestled into rock crevice
    ctx.beginPath();
    ctx.moveTo(-20, 4);
    ctx.quadraticCurveTo(-17, -14, -13, -18);
    ctx.lineTo(13, -18);
    ctx.quadraticCurveTo(17, -14, 20, 4);
    ctx.closePath();
    ctx.fillStyle = isBio ? '#2b3e52' : '#5e3f3c';
    ctx.fill();

    // Soft tapered tentacles with warm coral-cream tips
    for (let i = 0; i < this.specs.length; i++) {
      const s = this.specs[i];
      const sway1 = Math.sin(t * 1.6 + s.phase) * (5 + currentStrength * 2.5) + drift * 0.48;
      const sway2 = Math.cos(t * 1.2 + s.phase) * (7 + currentStrength * 3.0) + drift;

      const x0 = s.baseX;
      const y0 = -16;
      const cx = x0 + Math.sin(s.spread) * s.len * 0.52 + sway1;
      const cy = y0 - Math.cos(s.spread) * s.len * 0.55;
      const x1 = x0 + Math.sin(s.spread) * s.len + sway2;
      const y1 = y0 - Math.cos(s.spread) * s.len * 0.92;

      const nx = Math.cos(s.spread) * 2.8;
      const ny = Math.sin(s.spread) * 1.2;

      ctx.beginPath();
      ctx.moveTo(x0 - nx, y0 - ny);
      ctx.quadraticCurveTo(cx - nx * 0.45, cy - ny * 0.45, x1, y1);
      ctx.quadraticCurveTo(cx + nx * 0.45, cy + ny * 0.45, x0 + nx, y0 + ny);
      ctx.closePath();

      if (isBio) {
        ctx.fillStyle = s.hueOffset > 0.5 ? 'rgba(95, 212, 198, 0.55)' : 'rgba(130, 175, 225, 0.48)';
      } else {
        ctx.fillStyle = s.hueOffset > 0.5 ? 'rgba(209, 134, 117, 0.85)' : 'rgba(222, 165, 140, 0.78)';
      }
      ctx.fill();

      // Subtle pearly bulbous bubble-tip
      ctx.beginPath();
      ctx.arc(x1, y1, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = isBio ? 'rgba(155, 250, 235, 0.78)' : 'rgba(248, 226, 205, 0.78)';
      ctx.fill();
    }

    ctx.restore();
  }
}
