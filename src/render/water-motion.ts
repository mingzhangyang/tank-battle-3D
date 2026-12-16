// Animate only the inlaid ripple vertices of the shared water geometry, not the surface.
// One small vertex-buffer upload, independent of the number of instanced water tiles.
import * as T from 'three';

export class WaterMotion {
  private position: T.BufferAttribute;
  private ripples: { index: number; x: number; z: number }[] = [];
  private time: number | null = null;
  constructor(geometry: T.BufferGeometry) {
    // bake() returns ordinary, non-interleaved vertex buffers.
    this.position = geometry.getAttribute('position') as T.BufferAttribute;
    this.position.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.position.count; i++) {
      if (this.position.getY(i) > -0.029)
        this.ripples.push({
          index: i,
          x: this.position.getX(i),
          z: this.position.getZ(i),
        });
    }
  }
  update(seconds: number, enabled: boolean) {
    const time = enabled ? seconds : null;
    if (time === this.time) return;
    this.time = time;
    // Deform from the authored coordinates so pause and tier switches never accumulate drift.
    for (const { index, x, z } of this.ripples) {
      if (time === null) {
        this.position.setX(index, x);
        this.position.setZ(index, z);
        continue;
      }
      const phase = time * 2.1 + z * 8;
      const drift = Math.sin(phase) * 0.045;
      const width = 0.86 + 0.14 * Math.cos(phase * 1.5);
      const swell = Math.sin(phase + x * 5) * 0.023;
      this.position.setX(index, x * width + drift);
      this.position.setZ(index, z + swell);
    }
    this.position.needsUpdate = true;
  }
}
