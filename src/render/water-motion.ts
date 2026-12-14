// Animate only the inlaid ripple vertices of the shared water geometry, not the surface.
// One small vertex-buffer upload, independent of the number of instanced water tiles.
import * as T from 'three';

export class WaterMotion {
  private position: T.BufferAttribute;
  private ripples: { index: number; x: number; sign: number }[] = [];
  private offset = 0;
  constructor(geometry: T.BufferGeometry) {
    // bake() returns ordinary, non-interleaved vertex buffers.
    this.position = geometry.getAttribute('position') as T.BufferAttribute;
    this.position.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.position.count; i++) {
      if (this.position.getY(i) > -0.029)
        this.ripples.push({
          index: i,
          x: this.position.getX(i),
          sign: this.position.getZ(i) < 0 ? 1 : -1,
        });
    }
  }
  update(seconds: number, enabled: boolean) {
    const offset = enabled ? Math.sin(seconds * 1.8) * 0.035 : 0;
    if (offset === this.offset) return;
    this.offset = offset;
    for (const { index, x, sign } of this.ripples) this.position.setX(index, x + offset * sign);
    this.position.needsUpdate = true;
  }
}
