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

  constructor(segmentCount: number = 10, totalLength: number = 60, widthProfile: number[] = []) {
    this.totalLength = totalLength;
    const segLen = totalLength / (segmentCount - 1);

    for (let i = 0; i < segmentCount; i++) {
      const defaultWidth = 10 * Math.sin((i / (segmentCount - 1)) * Math.PI);
      const width = widthProfile[i] !== undefined ? widthProfile[i] : defaultWidth;

      this.joints.push({
        pos: new Vector2D(-i * segLen, 0),
        angle: 0,
        width: width
      });
      if (i > 0) {
        this.segmentLengths.push(segLen);
      }
    }
  }

  /**
   * Updates spine joints given head position, heading, wave phase, and speed amplitude
   */
  public update(
    headPos: Vector2D,
    heading: number,
    wavePhase: number,
    waveAmplitude: number = 1.0,
    aspectRatio: number = 0.4
  ): void {
    const head = this.joints[0];
    head.pos.set(headPos.x, headPos.y);
    head.angle = heading;

    const normalAngle = heading + Math.PI / 2;
    const normX = Math.cos(normalAngle);
    const normY = Math.sin(normalAngle);

    for (let i = 1; i < this.joints.length; i++) {
      const prev = this.joints[i - 1];
      const curr = this.joints[i];
      const segLen = this.segmentLengths[i - 1];

      // Traveling sine wave amplitude increases towards tail
      const progress = i / (this.joints.length - 1);
      const waveFreq = 0.65;
      const lateralWiggle =
        Math.sin(wavePhase - i * waveFreq) *
        Math.pow(progress, 1.35) *
        14 *
        waveAmplitude *
        aspectRatio;

      // Desired position behind previous joint
      const targetAngle = prev.angle;
      const idealX = prev.pos.x - Math.cos(targetAngle) * segLen + normX * lateralWiggle;
      const idealY = prev.pos.y - Math.sin(targetAngle) * segLen + normY * lateralWiggle;

      // Distance constraint back towards previous joint
      const dx = idealX - prev.pos.x;
      const dy = idealY - prev.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > 0.001) {
        curr.pos.x = prev.pos.x + (dx / dist) * segLen;
        curr.pos.y = prev.pos.y + (dy / dist) * segLen;
      } else {
        curr.pos.x = prev.pos.x - Math.cos(targetAngle) * segLen;
        curr.pos.y = prev.pos.y - Math.sin(targetAngle) * segLen;
      }

      // Calculate orientation of this segment
      curr.angle = Math.atan2(prev.pos.y - curr.pos.y, prev.pos.x - curr.pos.x);
    }
  }

  /**
   * Generates contour polygon points [leftSidePoints, rightSidePoints]
   */
  public getContourPoints(): { left: Vector2D[]; right: Vector2D[] } {
    const left: Vector2D[] = [];
    const right: Vector2D[] = [];

    for (let i = 0; i < this.joints.length; i++) {
      const joint = this.joints[i];
      const normal = joint.angle + Math.PI / 2;
      const halfW = joint.width * 0.5;

      left.push(
        new Vector2D(
          joint.pos.x + Math.cos(normal) * halfW,
          joint.pos.y + Math.sin(normal) * halfW
        )
      );

      right.push(
        new Vector2D(
          joint.pos.x - Math.cos(normal) * halfW,
          joint.pos.y - Math.sin(normal) * halfW
        )
      );
    }

    return { left, right };
  }
}
