import { FishSpeciesDefinition } from '../types.ts';

export interface CachedFishSprite {
  canvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
  /** Offset from sprite center to fish body center (X) */
  anchorX: number;
  /** Offset from sprite center to fish body center (Y) */
  anchorY: number;
  /** Tail peduncle X in fish-local coords (facing +X, body centered at 0,0) */
  peduncleX: number;
  /** Tail peduncle half-height in fish-local coords */
  peduncleHalfH: number;
  /** Snout tip X in fish-local coords */
  snoutX: number;
  /** Body max half-height */
  bodyHalfH: number;
  /** Pectoral fin root in fish-local coords */
  pecX: number;
  pecY: number;
  /** Pelvic fin root in fish-local coords */
  pelvX: number;
  pelvY: number;
  /** Gill operculum X in fish-local coords */
  gillX: number;
}

const spriteCache = new Map<string, CachedFishSprite>();
const SPRITE_DPR = 2;

export function getFishBodyGeometry(sp: FishSpeciesDefinition) {
  const L = sp.baseLength;
  const H = L * sp.aspectRatio;
  const halfL = L * 0.5;
  const halfH = H * 0.5;

  let peduncleHalfH = halfH * 0.22;
  if (sp.bodyShape === 'shark') peduncleHalfH = halfH * 0.19;
  else if (sp.bodyShape === 'slender') peduncleHalfH = halfH * 0.25;
  else if (sp.bodyShape === 'disc') peduncleHalfH = halfH * 0.20;
  else if (sp.bodyShape === 'box') peduncleHalfH = halfH * 0.28;

  const snoutExtend =
    sp.id === 'copperband-butterfly' ? L * 0.20 :
    sp.id === 'moorish-idol' ? L * 0.08 :
    sp.id === 'reef-shark' ? L * 0.08 : 0;

  return { L, H, halfL, halfH, peduncleHalfH, snoutExtend };
}

/**
 * Traces an anatomically accurate side-view fish body facing +X.
 * Centered roughly at (0, 0), head at +halfL, muscular caudal peduncle at -halfL.
 * Asymmetric dorsal arch vs. belly contour eliminates the lemon/slug silhouette.
 */
function traceAnatomicalBody(
  ctx: CanvasRenderingContext2D,
  sp: FishSpeciesDefinition,
  halfL: number,
  halfH: number,
  pedH: number,
  snoutExt: number
): void {
  const headX = halfL + snoutExt;
  const tailX = -halfL;

  ctx.beginPath();

  switch (sp.bodyShape) {
    case 'disc': {
      // Sculpted deep-bodied reef fish (tangs, angelfish, butterflies, discus, moorish idol)
      const isForceps = sp.id === 'copperband-butterfly';
      const isMoorish = sp.id === 'moorish-idol' || sp.id === 'bannerfish';
      const mouthY = isForceps ? halfH * 0.06 : isMoorish ? halfH * 0.12 : halfH * 0.05;
      const peakX = halfL * (isMoorish ? 0.18 : 0.04);

      ctx.moveTo(headX, mouthY);
      // Forehead slope sweeping up to high dorsal crest
      if (isForceps) {
        ctx.bezierCurveTo(halfL + snoutExt * 0.25, -halfH * 0.06, halfL * 0.72, -halfH * 0.18, halfL * 0.48, -halfH * 0.56);
        ctx.bezierCurveTo(halfL * 0.22, -halfH * 1.02, -halfL * 0.28, -halfH * 1.06, -halfL * 0.72, -halfH * 0.42);
      } else if (isMoorish) {
        ctx.bezierCurveTo(halfL * 0.92, -halfH * 0.18, halfL * 0.62, -halfH * 0.68, peakX, -halfH * 1.06);
        ctx.bezierCurveTo(-halfL * 0.28, -halfH * 1.04, -halfL * 0.64, -halfH * 0.56, -halfL * 0.80, -pedH * 1.25);
      } else {
        ctx.bezierCurveTo(halfL * 0.96, -halfH * 0.24, halfL * 0.62, -halfH * 0.92, peakX, -halfH * 1.04);
        ctx.bezierCurveTo(-halfL * 0.42, -halfH * 1.04, -halfL * 0.72, -halfH * 0.54, -halfL * 0.84, -pedH * 1.18);
      }
      // Muscular caudal peduncle top
      ctx.quadraticCurveTo(-halfL * 0.92, -pedH * 0.92, tailX, -pedH);
      ctx.lineTo(tailX, pedH);
      // Caudal peduncle bottom sweeping into rounded chest/belly
      ctx.quadraticCurveTo(-halfL * 0.92, pedH * 0.92, -halfL * 0.82, pedH * 1.18);
      if (isForceps) {
        ctx.bezierCurveTo(-halfL * 0.56, halfH * 0.86, halfL * 0.08, halfH * 1.06, halfL * 0.56, halfH * 0.62);
        ctx.bezierCurveTo(halfL * 0.78, halfH * 0.34, halfL + snoutExt * 0.3, halfH * 0.2, headX, mouthY + 1.2);
      } else {
        ctx.bezierCurveTo(-halfL * 0.58, halfH * 0.78, -halfL * 0.14, halfH * 1.02, halfL * 0.28, halfH * 0.94);
        ctx.bezierCurveTo(halfL * 0.68, halfH * 0.86, halfL * 0.96, halfH * 0.44, headX, mouthY);
      }
      break;
    }

    case 'shark': {
      // Streamlined Blacktip Reef Shark: overhanging flat snout, smooth arched back, underslung belly
      ctx.moveTo(headX, -halfH * 0.02);
      ctx.bezierCurveTo(halfL * 0.88, -halfH * 0.58, halfL * 0.46, -halfH * 0.92, halfL * 0.02, -halfH * 0.96);
      ctx.bezierCurveTo(-halfL * 0.38, -halfH * 0.94, -halfL * 0.72, -halfH * 0.54, tailX, -pedH);
      ctx.lineTo(tailX, pedH);
      ctx.bezierCurveTo(-halfL * 0.70, halfH * 0.48, -halfL * 0.32, halfH * 0.84, halfL * 0.14, halfH * 0.82);
      ctx.bezierCurveTo(halfL * 0.48, halfH * 0.76, halfL * 0.76, halfH * 0.52, halfL * 0.82, halfH * 0.34);
      ctx.quadraticCurveTo(halfL * 0.96, halfH * 0.18, headX, -halfH * 0.02);
      break;
    }

    case 'slender': {
      // Sleek fusiform schooling fish (tetras, rasboras, firefish goby, mandarin)
      ctx.moveTo(headX, halfH * 0.06);
      ctx.bezierCurveTo(halfL * 0.86, -halfH * 0.46, halfL * 0.46, -halfH * 0.92, 0, -halfH * 0.88);
      ctx.bezierCurveTo(-halfL * 0.44, -halfH * 0.82, -halfL * 0.76, -halfH * 0.42, tailX, -pedH);
      ctx.lineTo(tailX, pedH);
      ctx.bezierCurveTo(-halfL * 0.74, halfH * 0.42, -halfL * 0.38, halfH * 0.88, halfL * 0.14, halfH * 0.92);
      ctx.bezierCurveTo(halfL * 0.56, halfH * 0.92, halfL * 0.88, halfH * 0.52, headX, halfH * 0.06);
      break;
    }

    case 'box': {
      // Cute rounded cuboid Yellow Boxfish carapace
      ctx.moveTo(headX * 0.98, halfH * 0.12);
      ctx.bezierCurveTo(halfL * 0.98, -halfH * 0.58, halfL * 0.74, -halfH * 0.94, halfL * 0.12, -halfH * 0.96);
      ctx.bezierCurveTo(-halfL * 0.48, -halfH * 0.96, -halfL * 0.76, -halfH * 0.84, -halfL * 0.82, -pedH * 1.15);
      ctx.lineTo(tailX, -pedH * 0.92);
      ctx.lineTo(tailX, pedH * 0.92);
      ctx.lineTo(-halfL * 0.82, pedH * 1.15);
      ctx.bezierCurveTo(-halfL * 0.76, halfH * 0.88, -halfL * 0.42, halfH * 0.98, halfL * 0.2, halfH * 0.96);
      ctx.bezierCurveTo(halfL * 0.78, halfH * 0.94, halfL * 0.98, halfH * 0.62, headX * 0.98, halfH * 0.12);
      break;
    }

    case 'flowing': {
      // Muscular Betta trunk tapering cleanly into a sturdy peduncle
      ctx.moveTo(headX, -halfH * 0.04);
      ctx.bezierCurveTo(halfL * 0.88, -halfH * 0.56, halfL * 0.42, -halfH * 0.92, -halfL * 0.08, -halfH * 0.82);
      ctx.bezierCurveTo(-halfL * 0.48, -halfH * 0.72, -halfL * 0.78, -halfH * 0.54, tailX, -pedH * 1.25);
      ctx.lineTo(tailX, pedH * 1.25);
      ctx.bezierCurveTo(-halfL * 0.72, halfH * 0.62, -halfL * 0.34, halfH * 0.96, halfL * 0.22, halfH * 0.94);
      ctx.bezierCurveTo(halfL * 0.66, halfH * 0.86, halfL * 0.94, halfH * 0.38, headX, -halfH * 0.04);
      break;
    }

    case 'spiny': {
      // Robust arched-head predator (Lionfish)
      ctx.moveTo(headX, halfH * 0.16);
      ctx.bezierCurveTo(halfL * 0.96, -halfH * 0.28, halfL * 0.62, -halfH * 0.96, halfL * 0.18, -halfH * 0.98);
      ctx.bezierCurveTo(-halfL * 0.28, -halfH * 0.92, -halfL * 0.66, -halfH * 0.52, tailX, -pedH);
      ctx.lineTo(tailX, pedH);
      ctx.bezierCurveTo(-halfL * 0.64, halfH * 0.54, -halfL * 0.2, halfH * 0.92, halfL * 0.3, halfH * 0.94);
      ctx.bezierCurveTo(halfL * 0.72, halfH * 0.92, halfL * 0.96, halfH * 0.58, headX, halfH * 0.16);
      break;
    }

    case 'oval':
    default: {
      // Natural oval reef fish (clownfish, gramma, anthias, koi, cherry barb, cardinal, gourami)
      ctx.moveTo(headX, halfH * 0.08);
      ctx.bezierCurveTo(halfL * 0.92, -halfH * 0.52, halfL * 0.52, -halfH * 0.96, 0, -halfH * 0.96);
      ctx.bezierCurveTo(-halfL * 0.48, -halfH * 0.94, -halfL * 0.76, -halfH * 0.52, tailX, -pedH);
      ctx.lineTo(tailX, pedH);
      ctx.bezierCurveTo(-halfL * 0.74, halfH * 0.54, -halfL * 0.42, halfH * 0.96, halfL * 0.12, halfH * 0.98);
      ctx.bezierCurveTo(halfL * 0.56, halfH * 0.98, halfL * 0.94, halfH * 0.56, headX, halfH * 0.08);
      break;
    }
  }

  ctx.closePath();
}

function drawDorsalAndAnal(
  ctx: CanvasRenderingContext2D,
  sp: FishSpeciesDefinition,
  L: number,
  halfL: number,
  halfH: number,
  pedH: number,
  isBio: boolean
): void {
  const finColor = isBio && sp.glowColor
    ? sp.glowColor
    : sp.id === 'powder-blue-tang'
      ? '#e3c74d'
      : sp.id === 'blue-tang'
        ? '#1a428a'
        : sp.secondaryColor;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (sp.id === 'reef-shark') {
    // Classic tall swept falcate first dorsal fin with crisp white band & black tip
    const drawDorsal1 = () => {
      ctx.beginPath();
      ctx.moveTo(halfL * 0.24, -halfH * 0.86);
      ctx.bezierCurveTo(halfL * 0.06, -halfH * 1.55, -halfL * 0.12, -halfH * 2.15, -halfL * 0.22, -halfH * 2.28);
      ctx.quadraticCurveTo(-halfL * 0.18, -halfH * 1.52, -halfL * 0.34, -halfH * 0.80);
      ctx.closePath();
    };
    drawDorsal1();
    ctx.fillStyle = sp.primaryColor;
    ctx.fill();
    ctx.save();
    drawDorsal1();
    ctx.clip();
    ctx.fillStyle = 'rgba(235, 240, 242, 0.78)';
    ctx.fillRect(-halfL * 0.5, -halfH * 1.85, halfL * 0.8, halfH * 0.24);
    ctx.fillStyle = '#181c20';
    ctx.fillRect(-halfL * 0.5, -halfH * 2.4, halfL * 0.8, halfH * 0.62);
    ctx.restore();

    // Small second dorsal fin
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.66, -halfH * 0.44);
    ctx.lineTo(-halfL * 0.80, -halfH * 0.86);
    ctx.lineTo(-halfL * 0.88, -halfH * 0.26);
    ctx.closePath();
    ctx.fillStyle = '#252c33';
    ctx.fill();

    // Small anal & pelvic fins underneath
    ctx.fillStyle = 'rgba(72, 86, 98, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.58, halfH * 0.40);
    ctx.lineTo(-halfL * 0.76, halfH * 0.78);
    ctx.lineTo(-halfL * 0.84, halfH * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (sp.id === 'lionfish') {
    // Authentic Red Lionfish (Pterois volitans): tall curved zebra-banded venomous plumes
    // with translucent scalloped lower webbing and clear dark-spotted rear soft dorsal/anal fins.
    const spineCount = 11;
    const roots: { bx: number; by: number; mx: number; my: number; tx: number; ty: number }[] = [];
    for (let s = 0; s < spineCount; s++) {
      const t = s / (spineCount - 1);
      const bx = halfL * (0.48 - t * 1.02);
      const by = -halfH * (0.82 - Math.abs(t - 0.3) * 0.28);
      const arch = Math.sin(t * Math.PI * 0.9 + 0.25);
      const len = L * (0.30 + arch * 0.26 + (s % 2 === 0 ? 0.04 : -0.02));
      const sweep = L * (0.04 + t * 0.24);
      const mx = bx - sweep * 0.42;
      const my = by - len * 0.56;
      const tx = bx - sweep;
      const ty = by - len;
      roots.push({ bx, by, mx, my, tx, ty });
    }

    // Translucent scalloped webbing connecting the lower ~42% of dorsal plumes
    ctx.fillStyle = 'rgba(218, 198, 182, 0.34)';
    ctx.strokeStyle = 'rgba(116, 48, 38, 0.38)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(roots[0].bx, roots[0].by);
    for (let s = 0; s < roots.length; s++) {
      const r = roots[s];
      const wx = r.bx + (r.mx - r.bx) * 0.78;
      const wy = r.by + (r.my - r.by) * 0.78;
      if (s === 0) {
        ctx.lineTo(wx, wy);
      } else {
        const p = roots[s - 1];
        const pwx = p.bx + (p.mx - p.bx) * 0.78;
        const pwy = p.by + (p.my - p.by) * 0.78;
        ctx.quadraticCurveTo((pwx + wx) * 0.5, Math.max(pwy, wy) + L * 0.06, wx, wy);
      }
    }
    const last = roots[roots.length - 1];
    ctx.lineTo(last.bx, last.by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Draw each plume ray wrapped in seamless alternating chestnut-maroon & ivory zebra bands
    ctx.lineCap = 'butt';
    for (let s = 0; s < roots.length; s++) {
      const r = roots[s];
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = Math.min(1, (i + 1) / steps + 0.015); // tiny overlap eliminates hairline seams
        const qx = (t: number) => (1 - t) * (1 - t) * r.bx + 2 * (1 - t) * t * r.mx + t * t * r.tx;
        const qy = (t: number) => (1 - t) * (1 - t) * r.by + 2 * (1 - t) * t * r.my + t * t * r.ty;
        const w = (1 - t0 * 0.68) * Math.max(2.1, L * 0.045);
        ctx.strokeStyle = i % 2 === 0 ? '#6e231c' : '#efe3d1';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(qx(t0), qy(t0));
        ctx.lineTo(qx(t1), qy(t1));
        ctx.stroke();
      }
      // Sleek sharp tapered ivory plume tip
      const ang = Math.atan2(r.ty - r.my, r.tx - r.mx);
      ctx.fillStyle = '#efe3d1';
      ctx.beginPath();
      ctx.moveTo(r.tx - Math.sin(ang) * 0.9, r.ty + Math.cos(ang) * 0.9);
      ctx.lineTo(r.tx + Math.cos(ang) * Math.max(2.6, L * 0.045), r.ty + Math.sin(ang) * Math.max(2.6, L * 0.045));
      ctx.lineTo(r.tx + Math.sin(ang) * 0.9, r.ty - Math.cos(ang) * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineCap = 'round';

    // Translucent glass-like rounded rear soft dorsal fin speckled with neat dark dots
    const drawSpottedSoftFin = (isTop: boolean) => {
      const dir = isTop ? -1 : 1;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-halfL * (isTop ? 0.36 : 0.24), dir * halfH * 0.64);
      ctx.bezierCurveTo(
        -halfL * 0.68, dir * halfH * (isTop ? 1.48 : 1.54),
        -halfL * 1.02, dir * halfH * (isTop ? 1.28 : 1.26),
        -halfL * 0.96, dir * pedH * 0.85
      );
      ctx.closePath();
      ctx.fillStyle = 'rgba(232, 224, 214, 0.26)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 82, 68, 0.38)';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      ctx.clip();
      ctx.fillStyle = 'rgba(62, 28, 24, 0.78)';
      for (let gx = -0.45; gx >= -0.96; gx -= 0.16) {
        for (let gy = 0.78; gy <= 1.38; gy += 0.24) {
          ctx.beginPath();
          ctx.arc(halfL * gx, dir * halfH * gy, Math.max(0.9, L * 0.016), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };
    drawSpottedSoftFin(true);
    drawSpottedSoftFin(false);

    // Pair of feathery zebra-banded ventral pelvic fins under chest
    ctx.fillStyle = 'rgba(110, 35, 28, 0.84)';
    ctx.beginPath();
    ctx.moveTo(halfL * 0.34, halfH * 0.78);
    ctx.bezierCurveTo(halfL * 0.12, halfH * 1.62, -halfL * 0.18, halfH * 1.72, -halfL * 0.28, halfH * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#efe3d1';
    ctx.lineWidth = 1.1;
    for (const f of [0.16, -0.02, -0.18]) {
      ctx.beginPath();
      ctx.moveTo(halfL * (f + 0.12), halfH * 0.82);
      ctx.lineTo(halfL * (f - 0.14), halfH * 1.48);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (sp.bodyShape === 'disc') {
    const isAngel = sp.id === 'queen-angelfish' || sp.id === 'emperor-angelfish';
    const isDiscus = sp.id === 'discus';
    const isMoorish = sp.id === 'moorish-idol' || sp.id === 'bannerfish';
    const dGrad = ctx.createLinearGradient(0, -halfH * 1.55, 0, -halfH * 0.6);
    dGrad.addColorStop(0, finColor);
    dGrad.addColorStop(1, sp.primaryColor);

    ctx.fillStyle = dGrad;
    ctx.globalAlpha = isDiscus ? 0.78 : 0.88;

    // Sweeping continuous reef dorsal crest hugging the upper back
    ctx.beginPath();
    ctx.moveTo(halfL * (isMoorish ? 0.28 : 0.36), -halfH * 0.72);
    if (isAngel) {
      ctx.bezierCurveTo(halfL * 0.12, -halfH * 1.24, -halfL * 0.55, -halfH * 1.48, -halfL * 1.02, -halfH * 1.42);
      ctx.quadraticCurveTo(-halfL * 0.90, -halfH * 0.85, -halfL * 0.84, -pedH * 1.0);
    } else if (isMoorish) {
      ctx.bezierCurveTo(halfL * 0.18, -halfH * 1.38, -halfL * 0.15, -halfH * 1.44, -halfL * 0.76, -halfH * 0.74);
      ctx.lineTo(-halfL * 0.82, -pedH * 0.9);
    } else if (isDiscus) {
      ctx.bezierCurveTo(halfL * 0.10, -halfH * 1.28, -halfL * 0.52, -halfH * 1.34, -halfL * 0.90, -halfH * 0.68);
      ctx.lineTo(-halfL * 0.86, -pedH * 0.9);
    } else {
      ctx.bezierCurveTo(halfL * 0.12, -halfH * 1.36, -halfL * 0.56, -halfH * 1.42, -halfL * 0.90, -halfH * 0.62);
      ctx.lineTo(-halfL * 0.86, -pedH * 0.9);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle delicate dorsal rays
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.75;
    for (let r = 0; r < 6; r++) {
      const f = r / 5;
      const rx = halfL * (0.18 - f * 0.90);
      ctx.beginPath();
      ctx.moveTo(rx, -halfH * (0.88 - f * 0.25));
      ctx.lineTo(rx - L * 0.08, -halfH * (isAngel ? 1.36 : 1.18 - f * 0.18));
      ctx.stroke();
    }

    // Matching sweeping anal fin underneath
    ctx.fillStyle = isAngel ? finColor : sp.id === 'powder-blue-tang' ? '#58a8c7' : finColor;
    ctx.globalAlpha = 0.84;
    ctx.beginPath();
    ctx.moveTo(halfL * 0.08, halfH * 0.84);
    if (isAngel) {
      ctx.bezierCurveTo(-halfL * 0.28, halfH * 1.36, -halfL * 0.74, halfH * 1.46, -halfL * 1.0, halfH * 1.36);
      ctx.quadraticCurveTo(-halfL * 0.86, halfH * 0.78, -halfL * 0.84, pedH * 0.95);
    } else {
      ctx.bezierCurveTo(-halfL * 0.24, halfH * 1.24, -halfL * 0.68, halfH * 1.26, -halfL * 0.90, halfH * 0.54);
      ctx.lineTo(-halfL * 0.84, pedH * 0.9);
    }
    ctx.closePath();
    ctx.fill();

    // Iconic trailing pennant streamer for Moorish Idol & Bannerfish
    if (isMoorish) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#efe9dc';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(halfL * 0.12, -halfH * 1.04);
      ctx.bezierCurveTo(-halfL * 0.22, -halfH * 1.78, -halfL * 0.76, -halfH * 2.02, -halfL * 1.32, -halfH * 1.92);
      ctx.stroke();
    }
  } else if (sp.bodyShape === 'flowing') {
    // Billowing gossamer Betta veil dorsal & sweeping anal fin
    ctx.fillStyle = finColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(halfL * 0.14, -halfH * 0.76);
    ctx.bezierCurveTo(-halfL * 0.10, -halfH * 2.05, -halfL * 0.88, -halfH * 2.25, -halfL * 1.18, -halfH * 1.15);
    ctx.quadraticCurveTo(-halfL * 0.96, -halfH * 0.62, -halfL * 0.92, -pedH * 1.0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(halfL * 0.12, halfH * 0.78);
    ctx.bezierCurveTo(-halfL * 0.14, halfH * 2.28, -halfL * 0.94, halfH * 2.48, -halfL * 1.24, halfH * 1.24);
    ctx.quadraticCurveTo(-halfL * 0.96, halfH * 0.66, -halfL * 0.92, pedH * 1.0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 225, 235, 0.28)';
    ctx.lineWidth = 0.8;
    for (let r = 0; r < 7; r++) {
      const f = r / 6;
      ctx.beginPath();
      ctx.moveTo(halfL * (0.04 - f * 0.72), halfH * 0.78);
      ctx.lineTo(-halfL * (0.14 + f * 0.95), halfH * (1.85 + Math.sin(f * Math.PI) * 0.35));
      ctx.stroke();
    }
  } else if (sp.id === 'banggai-cardinal') {
    // Iconic dramatic tall twin vertical black-edged banner fins
    ctx.fillStyle = '#1b2026';
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(halfL * 0.20, -halfH * 0.88);
    ctx.lineTo(-halfL * 0.08, -halfH * 2.28);
    ctx.lineTo(-halfL * 0.28, -halfH * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.04, halfH * 0.84);
    ctx.lineTo(-halfL * 0.36, halfH * 2.15);
    ctx.lineTo(-halfL * 0.56, halfH * 0.68);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crisp swept triangular/rounded dorsal & anal fins (tetras, clownfish, gramma, anthias, koi, etc.)
    const isClown = sp.id === 'clownfish';
    const dorsalPeakH = sp.id === 'firefish-goby' ? halfH * 2.1 : isClown ? halfH * 1.48 : halfH * 1.65;
    ctx.fillStyle = isClown ? sp.primaryColor : finColor;
    ctx.globalAlpha = sp.bodyShape === 'slender' ? 0.52 : 0.78;

    ctx.beginPath();
    ctx.moveTo(halfL * 0.24, -halfH * 0.78);
    if (isClown) {
      // Classic double-lobed rounded clownfish dorsal with crisp dark rim
      ctx.bezierCurveTo(halfL * 0.08, -dorsalPeakH, -halfL * 0.22, -dorsalPeakH * 0.92, -halfL * 0.36, -halfH * 0.98);
      ctx.bezierCurveTo(-halfL * 0.56, -dorsalPeakH * 0.96, -halfL * 0.74, -dorsalPeakH * 0.82, -halfL * 0.78, -halfH * 0.42);
    } else if (sp.id === 'firefish-goby') {
      ctx.quadraticCurveTo(halfL * 0.04, -dorsalPeakH, -halfL * 0.16, -dorsalPeakH * 0.98);
      ctx.quadraticCurveTo(-halfL * 0.22, -halfH * 1.15, -halfL * 0.58, -halfH * 0.62);
    } else {
      // Swept-back crisp teleost dorsal fin
      ctx.quadraticCurveTo(halfL * 0.02, -dorsalPeakH, -halfL * 0.32, -dorsalPeakH * 0.86);
      ctx.quadraticCurveTo(-halfL * 0.44, -halfH * 1.05, -halfL * 0.62, -halfH * 0.56);
    }
    ctx.closePath();
    ctx.fill();
    if (isClown) {
      ctx.strokeStyle = '#1d1d20';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    // Anal fin
    ctx.fillStyle = isClown ? sp.primaryColor : finColor;
    ctx.globalAlpha = sp.bodyShape === 'slender' ? 0.46 : 0.72;
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.14, halfH * 0.76);
    ctx.quadraticCurveTo(-halfL * 0.34, halfH * 1.38, -halfL * 0.62, halfH * 1.16);
    ctx.lineTo(-halfL * 0.72, halfH * 0.46);
    ctx.closePath();
    ctx.fill();
    if (isClown) {
      ctx.strokeStyle = '#1d1d20';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawPatterns(
  ctx: CanvasRenderingContext2D,
  sp: FishSpeciesDefinition,
  halfL: number,
  halfH: number,
  isBio: boolean
): void {
  const s = sp.baseLength / 58;
  const drawVerticalBand = (xFrac: number, wFrac: number, color: string, border: string | null, curve = 0.14) => {
    const x = halfL * xFrac;
    const bw = halfL * wFrac;
    ctx.beginPath();
    ctx.moveTo(x - bw, -halfH * 1.25);
    ctx.quadraticCurveTo(x - bw + halfL * curve, 0, x - bw * 0.92, halfH * 1.25);
    ctx.lineTo(x + bw * 0.92, halfH * 1.25);
    ctx.quadraticCurveTo(x + bw + halfL * curve, 0, x + bw, -halfH * 1.25);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = Math.max(0.9, 1.35 * s);
      ctx.stroke();
    }
  };

  switch (sp.pattern) {
    case 'clown-stripes':
      drawVerticalBand(0.46, 0.11, '#f5f0e5', '#1b1d21', 0.18);
      drawVerticalBand(-0.04, 0.13, '#f5f0e5', '#1b1d21', 0.20);
      drawVerticalBand(-0.74, 0.085, '#f5f0e5', '#1b1d21', 0.08);
      break;
    case 'moorish-bands':
    case 'bannerfish-bands':
      drawVerticalBand(0.42, 0.18, '#1b1f23', null, 0.10);
      drawVerticalBand(-0.28, 0.22, '#1b1f23', null, 0.08);
      if (sp.pattern === 'moorish-bands') {
        ctx.fillStyle = '#d4822f';
        ctx.beginPath();
        ctx.arc(halfL * 0.86, halfH * 0.04, Math.max(1.8, 3.0 * s), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'copperband-stripes':
      drawVerticalBand(0.60, 0.075, '#c8803c', 'rgba(65,38,16,0.48)', 0.05);
      drawVerticalBand(0.24, 0.085, '#c8803c', 'rgba(65,38,16,0.48)', 0.06);
      drawVerticalBand(-0.22, 0.09, '#c8803c', 'rgba(65,38,16,0.48)', 0.05);
      drawVerticalBand(-0.68, 0.07, '#c8803c', 'rgba(65,38,16,0.48)', 0.04);
      // Iconic decoy eyespot near dorsal tail base
      ctx.fillStyle = '#181a1c';
      ctx.beginPath();
      ctx.arc(-halfL * 0.44, -halfH * 0.42, Math.max(2.6, 4.2 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2ede2';
      ctx.lineWidth = Math.max(0.9, 1.4 * s);
      ctx.stroke();
      break;
    case 'banggai-bars':
      drawVerticalBand(0.48, 0.095, '#15191f', null, 0.06);
      drawVerticalBand(-0.04, 0.095, '#15191f', null, 0.04);
      drawVerticalBand(-0.62, 0.08, '#15191f', null, 0.04);
      break;
    case 'emperor-mask':
      drawVerticalBand(0.48, 0.14, '#11223b', '#69c6de', 0.10);
      ctx.strokeStyle = 'rgba(232, 206, 86, 0.78)';
      ctx.lineWidth = Math.max(1.0, 1.7 * s);
      for (let r = -4; r <= 4; r++) {
        const y0 = r * halfH * 0.21;
        ctx.beginPath();
        ctx.moveTo(halfL * 0.26, y0 + halfH * 0.08);
        ctx.quadraticCurveTo(-halfL * 0.24, y0 - halfH * 0.06, -halfL * 0.96, y0 - halfH * 0.16);
        ctx.stroke();
      }
      break;
    case 'foxface-mask':
      drawVerticalBand(0.56, 0.13, '#1a1c1f', null, 0.12);
      drawVerticalBand(0.18, 0.14, '#1a1c1f', null, 0.14);
      break;
    case 'powder-tang':
      drawVerticalBand(0.54, 0.16, '#161d24', null, 0.08);
      ctx.fillStyle = '#f2f6f8';
      ctx.beginPath();
      ctx.ellipse(halfL * 0.34, halfH * 0.36, halfL * 0.24, halfH * 0.14, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'tuskfish-bars':
      drawVerticalBand(0.32, 0.09, '#315475', '#c86c3b', 0.08);
      drawVerticalBand(-0.08, 0.095, '#315475', '#c86c3b', 0.08);
      drawVerticalBand(-0.48, 0.095, '#315475', '#c86c3b', 0.08);
      break;
    case 'koi-patches':
      ctx.fillStyle = '#cf4d2c';
      ctx.beginPath();
      ctx.ellipse(halfL * 0.42, -halfH * 0.22, halfL * 0.24, halfH * 0.44, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-halfL * 0.12, -halfH * 0.14, halfL * 0.28, halfH * 0.46, -0.15, 0, Math.PI * 2);
      ctx.ellipse(-halfL * 0.64, -halfH * 0.08, halfL * 0.18, halfH * 0.36, 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'pearl-spots':
      ctx.fillStyle = 'rgba(238, 248, 250, 0.72)';
      for (let gx = -0.7; gx <= 0.35; gx += 0.21) {
        for (let gy = -0.55; gy <= 0.55; gy += 0.28) {
          ctx.beginPath();
          ctx.arc(halfL * gx + (gy * 4), halfH * gy, Math.max(0.9, 1.5 * s), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'rasbora-wedge':
      ctx.fillStyle = '#18212b';
      ctx.beginPath();
      ctx.moveTo(halfL * 0.02, -halfH * 0.46);
      ctx.quadraticCurveTo(-halfL * 0.34, -halfH * 0.12, -halfL * 0.96, 0);
      ctx.quadraticCurveTo(-halfL * 0.34, halfH * 0.24, halfL * 0.02, halfH * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    case 'rummy-nose':
      ctx.fillStyle = '#d43d38';
      ctx.beginPath();
      ctx.ellipse(halfL * 0.72, halfH * 0.02, halfL * 0.36, halfH * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'boxfish-dots':
      ctx.fillStyle = '#1d2124';
      for (let gx = -0.68; gx <= 0.68; gx += 0.26) {
        for (let gy = -0.55; gy <= 0.55; gy += 0.36) {
          ctx.beginPath();
          ctx.arc(halfL * gx, halfH * gy, Math.max(1.1, 1.9 * s), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'lionfish-stripes':
      // Rich alternating burgundy-mahogany, chestnut, and ivory zebra bars curving across flank
      drawVerticalBand(0.64, 0.085, '#4c1813', null, 0.14); // bold dark eye bar
      drawVerticalBand(0.46, 0.06, '#efe3d1', null, 0.12);
      drawVerticalBand(0.30, 0.09, '#6c221b', null, 0.10);
      drawVerticalBand(0.15, 0.04, '#efe3d1', null, 0.09);
      drawVerticalBand(0.02, 0.055, '#9e3e2d', null, 0.08);
      drawVerticalBand(-0.10, 0.045, '#efe3d1', null, 0.07);
      drawVerticalBand(-0.24, 0.095, '#591b16', null, 0.06);
      drawVerticalBand(-0.40, 0.045, '#efe3d1', null, 0.05);
      drawVerticalBand(-0.54, 0.06, '#963b2b', null, 0.04);
      drawVerticalBand(-0.68, 0.05, '#efe3d1', null, 0.04);
      drawVerticalBand(-0.84, 0.09, '#4c1813', null, 0.03);
      break;
    case 'tang-palette':
      // Iconic black painter's palette shape on Pacific Blue Tang
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(halfL * 0.62, -halfH * 0.18);
      ctx.bezierCurveTo(halfL * 0.12, -halfH * 0.96, -halfL * 0.42, -halfH * 0.88, -halfL * 0.96, -halfH * 0.12);
      ctx.lineTo(-halfL * 0.96, halfH * 0.14);
      ctx.bezierCurveTo(-halfL * 0.44, halfH * 0.44, halfL * 0.22, halfH * 0.18, halfL * 0.62, -halfH * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2466bf';
      ctx.beginPath();
      ctx.ellipse(-halfL * 0.06, -halfH * 0.18, halfL * 0.28, halfH * 0.24, -0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'tetra-glow':
    case 'cardinal-glow': {
      const isCard = sp.pattern === 'cardinal-glow';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(halfL * 0.66, -halfH * 0.18);
      ctx.quadraticCurveTo(0, -halfH * 0.22, -halfL * (isCard ? 0.82 : 0.62), -halfH * 0.10);
      ctx.strokeStyle = isBio ? '#7df9ff' : '#4ee2ed';
      ctx.lineWidth = Math.max(1.8, 3.8 * s);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(halfL * (isCard ? 0.48 : 0.08), halfH * 0.28);
      ctx.lineTo(-halfL * 0.88, halfH * 0.18);
      ctx.strokeStyle = '#cf3f42';
      ctx.lineWidth = Math.max(2.0, 4.4 * s);
      ctx.stroke();
      break;
    }
    case 'discus-bands':
      for (let i = -3; i <= 3; i++) {
        ctx.strokeStyle = 'rgba(72, 186, 202, 0.56)';
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.beginPath();
        ctx.moveTo(halfL * i * 0.24, -halfH * 1.1);
        ctx.quadraticCurveTo(halfL * (i * 0.24 + 0.08), 0, halfL * (i * 0.24 - 0.04), halfH * 1.1);
        ctx.stroke();
      }
      break;
    case 'angel-stripes':
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = 'rgba(222, 188, 92, 0.48)';
        ctx.lineWidth = Math.max(1.3, 2.4 * s);
        ctx.beginPath();
        ctx.moveTo(halfL * i * 0.30, -halfH * 1.1);
        ctx.lineTo(halfL * (i * 0.30 - 0.12), halfH * 1.1);
        ctx.stroke();
      }
      break;
    case 'mandarin-swirls':
      ctx.strokeStyle = '#205288';
      ctx.lineWidth = Math.max(1.4, 2.6 * s);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(halfL * i * 0.34, halfH * (i % 2 === 0 ? -0.14 : 0.14), halfH * 0.42, 0, Math.PI * 1.3);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(70, 175, 148, 0.78)';
      ctx.lineWidth = Math.max(1.0, 1.8 * s);
      for (let i = -1; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(halfL * (i * 0.32 - 0.1), 0, halfH * 0.28, Math.PI * 0.5, Math.PI * 1.85);
        ctx.stroke();
      }
      break;
    case 'shark-blacktip':
      // Crisp pale ventral counter-shading + 5 angled gill slits
      ctx.fillStyle = 'rgba(232, 238, 240, 0.80)';
      ctx.beginPath();
      ctx.moveTo(halfL * 1.05, halfH * 0.08);
      ctx.quadraticCurveTo(0, halfH * 0.20, -halfL, halfH * 0.10);
      ctx.lineTo(-halfL, halfH * 1.1);
      ctx.lineTo(halfL * 1.05, halfH * 1.1);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(20, 30, 38, 0.55)';
      ctx.lineWidth = Math.max(0.9, 1.2 * s);
      for (let g = 0; g < 5; g++) {
        const gx = halfL * (0.44 - g * 0.065);
        ctx.beginPath();
        ctx.moveTo(gx, -halfH * 0.12);
        ctx.quadraticCurveTo(gx - 2, halfH * 0.12, gx - 0.5, halfH * 0.34);
        ctx.stroke();
      }
      break;
    case 'three-stripe':
      drawVerticalBand(0.54, 0.14, '#15181e', null, 0.08);
      drawVerticalBand(0.06, 0.18, '#15181e', null, 0.06);
      drawVerticalBand(-0.56, 0.20, '#15181e', null, 0.05);
      break;
    case 'trigger-clown':
      // Iconic golden-lime honeycomb dorsal saddle + crisp white lower polka dots + coral lips
      ctx.fillStyle = '#d4c848';
      ctx.beginPath();
      ctx.ellipse(0, -halfH * 0.62, halfL * 0.56, halfH * 0.42, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1d20';
      for (const sx of [-0.36, -0.14, 0.08, 0.30]) {
        ctx.beginPath();
        ctx.arc(halfL * sx, -halfH * 0.58, Math.max(1.6, 2.5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2ede2';
      for (const [dx, dy, r] of [
        [-0.64, 0.36, 3.6], [-0.38, 0.52, 4.1], [-0.10, 0.26, 3.8],
        [0.14, 0.54, 4.0], [0.42, 0.38, 3.4], [-0.28, 0.10, 2.8]
      ]) {
        ctx.beginPath();
        ctx.arc(halfL * dx, halfH * dy, Math.max(1.6, r * s), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e06c30';
      ctx.beginPath();
      ctx.ellipse(halfL * 0.90, halfH * 0.08, halfL * 0.16, halfH * 0.22, 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'cowfish-dots':
      // Sunny yellow boxy cowfish speckled with pale sky-blue ocelli
      for (const [dx, dy] of [
        [-0.52, -0.26], [-0.16, -0.34], [0.22, -0.28], [0.54, -0.10],
        [-0.44, 0.28], [-0.06, 0.20], [0.34, 0.34], [0.06, -0.02]
      ]) {
        ctx.fillStyle = 'rgba(130, 212, 240, 0.62)';
        ctx.beginPath();
        ctx.arc(halfL * dx, halfH * dy, Math.max(1.4, 2.5 * s), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(54, 88, 108, 0.45)';
        ctx.lineWidth = Math.max(0.6, 0.9 * s);
        ctx.stroke();
      }
      break;
    case 'regal-angel':
      for (let i = -3; i <= 3; i++) {
        drawVerticalBand(i * 0.24, 0.11, '#f0ece1', '#223f68', 0.05);
      }
      break;
    case 'flame-angel':
      drawVerticalBand(0.46, 0.08, '#171920', null, 0.06);
      drawVerticalBand(0.16, 0.09, '#171920', null, 0.05);
      drawVerticalBand(-0.14, 0.095, '#171920', null, 0.04);
      drawVerticalBand(-0.46, 0.08, '#171920', null, 0.04);
      ctx.strokeStyle = '#3876c9';
      ctx.lineWidth = Math.max(2.0, 3.2 * s);
      ctx.beginPath();
      ctx.arc(-halfL * 0.42, -halfH * 0.22, halfH * 0.85, -Math.PI * 0.65, -Math.PI * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-halfL * 0.42, halfH * 0.22, halfH * 0.85, Math.PI * 0.08, Math.PI * 0.65);
      ctx.stroke();
      break;
    case 'pajama-dots':
      // Classic thick black waist sash + brick-red spotted rear pajamas
      drawVerticalBand(0.06, 0.22, '#14171c', null, 0.05);
      ctx.fillStyle = '#c43e32';
      for (const [dx, dy] of [
        [-0.22, -0.34], [-0.46, -0.22], [-0.66, -0.38],
        [-0.28, 0.08], [-0.54, 0.18], [-0.72, 0.28],
        [-0.22, 0.46], [-0.48, 0.56]
      ]) {
        ctx.beginPath();
        ctx.arc(halfL * dx, halfH * dy, Math.max(1.4, 2.3 * s), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'clown-loach':
      drawVerticalBand(0.58, 0.18, '#1c1d22', null, 0.12);
      drawVerticalBand(0.02, 0.22, '#1c1d22', null, 0.14);
      drawVerticalBand(-0.62, 0.22, '#1c1d22', null, 0.10);
      break;
    case 'purple-tang':
      ctx.strokeStyle = 'rgba(132, 96, 178, 0.52)';
      ctx.lineWidth = Math.max(0.8, 1.3 * s);
      for (let r = -3; r <= 3; r++) {
        const y0 = r * halfH * 0.23;
        ctx.beginPath();
        ctx.moveTo(halfL * 0.46, y0);
        ctx.quadraticCurveTo(0, y0 - halfH * 0.08, -halfL * 0.88, y0 * 0.65);
        ctx.stroke();
      }
      break;
    case 'goldfish-calico':
      ctx.fillStyle = 'rgba(246, 236, 214, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-halfL * 0.08, halfH * 0.36, halfL * 0.48, halfH * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(218, 92, 34, 0.68)';
      ctx.beginPath();
      ctx.ellipse(halfL * 0.26, -halfH * 0.22, halfL * 0.32, halfH * 0.38, -0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'glass-cat':
      // Pearlescent delicate translucent backbone & subtle rib striations
      ctx.strokeStyle = 'rgba(232, 248, 255, 0.68)';
      ctx.lineWidth = Math.max(1.2, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(halfL * 0.42, -halfH * 0.06);
      ctx.lineTo(-halfL * 0.94, 0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(210, 238, 252, 0.38)';
      ctx.lineWidth = Math.max(0.6, 0.9 * s);
      for (let i = -3; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(halfL * i * 0.2, -halfH * 0.06);
        ctx.lineTo(halfL * (i * 0.2 - 0.14), halfH * 0.54);
        ctx.stroke();
      }
      break;
  }
}

function drawHeadDetails(
  ctx: CanvasRenderingContext2D,
  sp: FishSpeciesDefinition,
  L: number,
  halfL: number,
  halfH: number,
  snoutExt: number
): void {
  const headX = halfL + snoutExt;

  // Natural eye placement clearly set back behind the snout (~20-26% of body length from tip)
  const eyeX =
    sp.bodyShape === 'shark' ? halfL * 0.68 :
    sp.id === 'copperband-butterfly' ? halfL * 0.58 :
    sp.bodyShape === 'disc' ? halfL * 0.48 :
    halfL * 0.56;
  const eyeY =
    sp.bodyShape === 'shark' ? -halfH * 0.20 :
    sp.bodyShape === 'disc' ? -halfH * 0.22 :
    -halfH * 0.14;
  const eyeR = Math.max(1.6, Math.min(4.0, (sp.bodyShape === 'shark' ? 0.026 : sp.bodyShape === 'slender' ? 0.068 : 0.048) * L));

  // Subtle recessed eye socket shadow
  ctx.fillStyle = 'rgba(10, 18, 26, 0.42)';
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // Metallic iris
  ctx.fillStyle =
    sp.id === 'discus' || sp.id === 'banggai-cardinal' || sp.id === 'pajama-cardinal' ? '#b84b3e' :
    sp.id === 'clownfish' ? '#cf8c3c' :
    sp.bodyShape === 'shark' ? '#5e6b73' :
    '#9aaab2';
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp black pupil
  ctx.fillStyle = '#090d12';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.1, eyeY, eyeR * 0.64, 0, Math.PI * 2);
  ctx.fill();

  // Dual specular eye catchlights (brings fish instantly to life!)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(eyeX - eyeR * 0.28, eyeY - eyeR * 0.28, eyeR * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.26, eyeY + eyeR * 0.26, eyeR * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Subtle curved mouth / lip line
  ctx.strokeStyle = 'rgba(15, 22, 28, 0.52)';
  ctx.lineWidth = Math.max(0.75, L * 0.015);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (sp.bodyShape === 'shark') {
    ctx.moveTo(halfL * 0.80, halfH * 0.34);
    ctx.quadraticCurveTo(halfL * 0.68, halfH * 0.42, halfL * 0.58, halfH * 0.36);
  } else {
    const my = sp.bodyShape === 'disc' ? halfH * 0.07 : halfH * 0.10;
    ctx.moveTo(headX - 0.5, my);
    ctx.quadraticCurveTo(headX - L * 0.045, my + halfH * 0.08, headX - L * 0.085, my + halfH * 0.12);
  }
  ctx.stroke();

  // Properly scaled operculum (gill cover) behind the eye
  if (sp.bodyShape !== 'shark') {
    const gx = eyeX - eyeR * 1.45 - L * 0.075;
    ctx.strokeStyle = 'rgba(10, 18, 26, 0.26)';
    ctx.lineWidth = Math.max(0.75, L * 0.014);
    ctx.beginPath();
    ctx.arc(gx + halfH * 0.35, halfH * 0.06, halfH * 0.48, Math.PI * 0.72, Math.PI * 1.32);
    ctx.stroke();
  }

  // Koi, Clown Loach & Glass Catfish barbels (whiskers) + Longhorn Cowfish horns
  if (sp.id === 'kohaku-koi' || sp.id === 'clown-loach') {
    ctx.strokeStyle = sp.id === 'clown-loach' ? 'rgba(218, 92, 54, 0.85)' : 'rgba(238, 224, 202, 0.78)';
    ctx.lineWidth = Math.max(0.8, L * 0.014);
    ctx.beginPath();
    ctx.moveTo(headX - 2, halfH * 0.18);
    ctx.quadraticCurveTo(headX + 3, halfH * 0.38, headX - 1, halfH * 0.58);
    ctx.stroke();
  } else if (sp.id === 'glass-catfish') {
    ctx.strokeStyle = 'rgba(224, 246, 255, 0.78)';
    ctx.lineWidth = Math.max(0.75, L * 0.012);
    ctx.beginPath();
    ctx.moveTo(headX - 1, halfH * 0.08);
    ctx.quadraticCurveTo(headX + L * 0.18, halfH * 0.45, headX + L * 0.28, halfH * 0.95);
    ctx.moveTo(headX - 2, halfH * 0.22);
    ctx.quadraticCurveTo(headX + L * 0.10, halfH * 0.55, headX + L * 0.16, halfH * 0.98);
    ctx.stroke();
  } else if (sp.id === 'longhorn-cowfish') {
    ctx.strokeStyle = '#d4b44a';
    ctx.lineWidth = Math.max(1.4, L * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(halfL * 0.56, -halfH * 0.82);
    ctx.quadraticCurveTo(halfL * 0.88, -halfH * 1.12, halfL * 1.14, -halfH * 0.96);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(128, 102, 34, 0.5)';
    ctx.lineWidth = Math.max(0.6, L * 0.014);
    ctx.stroke();
  } else if (sp.id === 'lionfish') {
    // Iconic supraorbital brow plume tentacles above eye & fleshy chin/snout flaps
    ctx.strokeStyle = '#6c221b';
    ctx.lineWidth = Math.max(1.3, L * 0.024);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(eyeX + 1, eyeY - eyeR * 0.9);
    ctx.quadraticCurveTo(eyeX + L * 0.05, eyeY - halfH * 0.95, eyeX + L * 0.02, eyeY - halfH * 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#efe3d1';
    ctx.lineWidth = Math.max(0.75, L * 0.013);
    ctx.beginPath();
    ctx.moveTo(eyeX + L * 0.03, eyeY - halfH * 0.72);
    ctx.lineTo(eyeX + L * 0.02, eyeY - halfH * 1.12);
    ctx.stroke();

    // Small fleshy jaw/cheek tassels breaking up silhouette
    ctx.fillStyle = '#efe3d1';
    ctx.beginPath();
    ctx.ellipse(headX - L * 0.06, halfH * 0.56, L * 0.026, L * 0.016, 0.5, 0, Math.PI * 2);
    ctx.ellipse(headX - L * 0.16, halfH * 0.74, L * 0.024, L * 0.014, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function getFishBodySprite(sp: FishSpeciesDefinition, isBio: boolean): CachedFishSprite {
  const key = `${sp.id}_${isBio ? 'bio' : 'day'}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const { L, H, halfL, halfH, peduncleHalfH, snoutExtend } = getFishBodyGeometry(sp);

  // Generous padding so tall fins, pennants, spines & snouts never clip
  const padLeft = L * 0.42;
  const padRight = L * 0.22 + snoutExtend;
  const padTop = Math.max(H * 1.45, L * 0.62);
  const padBottom = Math.max(H * 1.25, L * 0.45);

  const logicalW = Math.ceil(L + padLeft + padRight);
  const logicalH = Math.ceil(H + padTop + padBottom);
  const anchorX = Math.floor(padLeft + halfL);
  const anchorY = Math.floor(padTop + halfH);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.ceil(logicalW * SPRITE_DPR));
  canvas.height = Math.max(2, Math.ceil(logicalH * SPRITE_DPR));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SPRITE_DPR, SPRITE_DPR);
  ctx.translate(anchorX, anchorY);

  // 1. Dorsal & Anal fins drawn cleanly behind body seam
  drawDorsalAndAnal(ctx, sp, L, halfL, halfH, peduncleHalfH, isBio);

  // 2. Core sculpted anatomical body
  traceAnatomicalBody(ctx, sp, halfL, halfH, peduncleHalfH, snoutExtend);
  if (sp.pattern === 'gramma-split') {
    const hGrad = ctx.createLinearGradient(halfL, 0, -halfL, 0);
    hGrad.addColorStop(0, sp.primaryColor);
    hGrad.addColorStop(0.52, '#b0564a');
    hGrad.addColorStop(1, sp.secondaryColor);
    ctx.fillStyle = hGrad;
  } else if (sp.pattern === 'anthias-fade' || sp.pattern === 'firefish-fade') {
    const hGrad = ctx.createLinearGradient(halfL, 0, -halfL, 0);
    hGrad.addColorStop(0, sp.primaryColor);
    hGrad.addColorStop(0.55, sp.secondaryColor);
    hGrad.addColorStop(1, sp.accentColor);
    ctx.fillStyle = hGrad;
  } else {
    const bodyGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
    if (isBio && sp.glowColor) {
      bodyGrad.addColorStop(0, sp.glowColor);
      bodyGrad.addColorStop(0.52, sp.primaryColor);
      bodyGrad.addColorStop(1, '#0c1824');
    } else {
      bodyGrad.addColorStop(0, sp.primaryColor);
      bodyGrad.addColorStop(0.62, sp.primaryColor);
      bodyGrad.addColorStop(
        1,
        sp.id === 'reef-shark' || sp.id === 'neon-tetra' || sp.id === 'cardinal-tetra'
          ? sp.secondaryColor
          : sp.accentColor === '#1b1d21'
            ? '#eed8bd'
            : sp.secondaryColor
      );
    }
    ctx.fillStyle = bodyGrad;
  }
  ctx.fill();

  // 3. Clipped species markings, counter-shading, scale shimmer & dorsal highlight (DONE ONCE, NOT PER FRAME!)
  ctx.save();
  traceAnatomicalBody(ctx, sp, halfL, halfH, peduncleHalfH, snoutExtend);
  ctx.clip();

  drawPatterns(ctx, sp, halfL, halfH, isBio);

  // Subtle sunlit dorsal rim + deep belly counter-shading
  const sheen = ctx.createLinearGradient(0, -halfH, 0, halfH);
  sheen.addColorStop(0, 'rgba(245, 255, 252, 0.32)');
  sheen.addColorStop(0.28, 'rgba(245, 255, 252, 0.04)');
  sheen.addColorStop(0.68, 'rgba(6, 18, 26, 0)');
  sheen.addColorStop(1, 'rgba(4, 12, 20, 0.34)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-halfL - 4, -halfH - 4, L + snoutExtend + 10, H + 8);

  // Subtle iridescent scale pattern on medium/large fish
  if (L >= 46 && sp.bodyShape !== 'shark') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 0.7;
    const stepX = Math.max(5.5, L * 0.095);
    const stepY = Math.max(5.5, halfH * 0.34);
    for (let x = -halfL * 0.72; x < halfL * 0.42; x += stepX) {
      const rowShift = ((Math.round(x / stepX) & 1) * stepY) * 0.5;
      for (let y = -halfH * 0.65 + rowShift; y < halfH * 0.6; y += stepY) {
        ctx.beginPath();
        ctx.arc(x, y, stepY * 0.46, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
    }
  }

  // Soft lateral sheen streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.beginPath();
  ctx.ellipse(halfL * 0.04, -halfH * 0.24, halfL * 0.48, halfH * 0.18, -0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crisp subtle contour outline
  traceAnatomicalBody(ctx, sp, halfL, halfH, peduncleHalfH, snoutExtend);
  ctx.strokeStyle = isBio && sp.glowColor ? sp.glowColor : 'rgba(10, 22, 30, 0.24)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // 4. Anatomical Head Features (eye, pupil, catchlights, mouth, gill cover, barbels)
  drawHeadDetails(ctx, sp, L, halfL, halfH, snoutExtend);

  const sprite: CachedFishSprite = {
    canvas,
    logicalW,
    logicalH,
    anchorX,
    anchorY,
    peduncleX: -halfL,
    peduncleHalfH,
    snoutX: halfL + snoutExtend,
    bodyHalfH: halfH,
    pecX: sp.bodyShape === 'shark' ? halfL * 0.24 : halfL * 0.20,
    pecY: sp.bodyShape === 'shark' ? halfH * 0.56 : halfH * 0.28,
    pelvX: halfL * 0.08,
    pelvY: halfH * 0.72,
    gillX: halfL * 0.26
  };

  spriteCache.set(key, sprite);
  return sprite;
}
