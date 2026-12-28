import { Vector2D } from './Vector2D.ts';

export interface SpineJoint {
  pos: Vector2D;
  angle: number;
  width: number;
}

export class FishSpine {
  public joints: SpineJoint[] = [];
  public segmentLengths: number[] = [];
  public totalLength: number;
  private leftContour: Vector2D[] = [];
  private rightContour: Vector2D[] = [];

  constructor(segmentCount: number = 10, totalLength: number = 60, widthProfile: number[] = []) {
    this.totalLength = totalLength;
    const segLen = totalLength / (segmentCount - 1);

    for (let i = 0; i < segmentCount; i++) {
      const defaultWidth = 10 * Math.sin((i / (segmentCount - 1)) * Math.PI);
      const width = widthProfile[i] !== undefined ? widthProfile[i] : defaultWidth;

      this.joints.push({
        pos: new Vector2D(-i * segLen, 0),
        angle: 0,
        width
      });
      this.leftContour.push(new Vector2D(0, 0));
      this.rightContour.push(new Vector2D(0, 0));
      if (i > 0) {
        this.segmentLengths.push(segLen);
      }
    }
  }

  /**
   * Updates spine joints with traveling swimming wave PLUS curvature-coupled turn bend
   * so the fish body organically flexes into a C-curve during turns instead of flipping flatly!
   */
  public update(
    headPos: Vector2D,
    heading: number,
    wavePhase: number,
    waveAmplitude: number = 1.0,
    aspectRatio: number = 0.4,
    turnBend: number = 0, // -1..1 organic C-curve lateral bend from turning/pitching
    verticalArc: number = 0 // subtle vertical tail lag during ascending/descending arcs
  ): void {
    const head = this.joints[0];
    head.pos.set(headPos.x, headPos.y);
    head.angle = heading;

    const normalAngle = heading + Math.PI / 2;
    const normX = Math.cos(normalAngle);
    const normY = Math.sin(normalAngle);

    // Subtle body-stiffness scaling: rigid deep-bodied disc fish bend less than sleek slender fish
    const flexibility = Math.max(0.45, Math.min(1.45, 0.92 / Math.max(0.32, aspectRatio * 1.45)));

    for (let i = 1; i < this.joints.length; i++) {
      const prev = this.joints[i - 1];
      const curr = this.joints[i];
      const segLen = this.segmentLengths[i - 1];

      const progress = i / (this.joints.length - 1);
      const waveFreq = 0.72;

      // Progressive traveling sine wave (carangiform / subcarangiform propulsion)
      const lateralWiggle =
        Math.sin(wavePhase - i * waveFreq) *
        Math.pow(progress, 1.45) *
        11.5 *
        waveAmplitude *
        Math.min(1.2, aspectRatio * 2.1) *
        flexibility;

      // Curvature-coupled C-bend during turning (rear segments swing gracefully around the arc)
      const cCurve =
        turnBend *
        Math.pow(progress, 1.55) *
        (this.totalLength * 0.22) *
        flexibility;

      // Subtle vertical arc drag when diving/surfacing
      const vLag = verticalArc * Math.pow(progress, 1.65) * 6.5;

      const targetAngle = prev.angle + turnBend * 0.085 * progress * flexibility;
      const idealX = prev.pos.x - Math.cos(targetAngle) * segLen + normX * (lateralWiggle * 0.42 + cCurve * 0.08);
      const idealY = prev.pos.y - Math.sin(targetAngle) * segLen + normY * (lateralWiggle + cCurve * 0.22 + vLag);

      const dx = idealX - prev.pos.x;
      const dy = idealY - prev.pos.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        curr.pos.x = prev.pos.x + (dx / dist) * segLen;
        curr.pos.y = prev.pos.y + (dy / dist) * segLen;
      } else {
        curr.pos.x = prev.pos.x - Math.cos(targetAngle) * segLen;
        curr.pos.y = prev.pos.y - Math.sin(targetAngle) * segLen;
      }

      curr.angle = Math.atan2(prev.pos.y - curr.pos.y, prev.pos.x - curr.pos.x);
    }
  }

  /**
   * Generates smooth contour polygon points [leftSidePoints, rightSidePoints]
   * reusing pre-allocated arrays to avoid per-frame garbage collection.
   */
  public getContourPoints(): { left: Vector2D[]; right: Vector2D[] } {
    for (let i = 0; i < this.joints.length; i++) {
      const joint = this.joints[i];
      const normal = joint.angle + Math.PI / 2;
      const nx = Math.cos(normal) * joint.width * 0.5;
      const ny = Math.sin(normal) * joint.width * 0.5;

      this.leftContour[i].set(joint.pos.x + nx, joint.pos.y + ny);
      this.rightContour[i].set(joint.pos.x - nx, joint.pos.y - ny);
    }

    return { left: this.leftContour, right: this.rightContour };
  }
}
