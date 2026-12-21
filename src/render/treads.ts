// Fading track prints. A ring buffer of multiplied quads; reads tank poses, writes nothing back.
import * as T from 'three';
import { HZ } from '../core/rules';
import type { World } from '../core/world';
import { instance, setAt } from './kit';

const CAPACITY = 220;
const STEP = 0.17;
const LIFE = 7 * HZ;
const PRINT = new T.Color(0.74, 0.7, 0.66);

export class TreadLayer {
  private mesh: T.InstancedMesh;
  private born = new Float64Array(CAPACITY).fill(-Infinity);
  private last = new Map<number, { x: number; z: number }>();
  private next = 0;
  private world: World | undefined;
  constructor(scene: T.Scene) {
    // Two rows of staggered cleats, one step long.
    const positions: number[] = [];
    for (const side of [-1, 1])
      for (const row of [-0.5, 0.5]) {
        const x = side * 0.32,
          z = row * STEP * 0.5 + side * 0.012;
        const [a, b, c, d] = [x - 0.085, x + 0.085, z - 0.022, z + 0.022];
        positions.push(a, 0, c, a, 0, d, b, 0, d, a, 0, c, b, 0, d, b, 0, c);
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    const material = new T.MeshBasicMaterial({
      blending: T.MultiplyBlending,
      premultipliedAlpha: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = instance(scene, geometry, material, CAPACITY);
    this.mesh.name = 'treads';
    this.mesh.receiveShadow = false;
    this.mesh.setColorAt(0, PRINT);
    this.reset();
  }
  reset() {
    this.born.fill(-Infinity);
    this.last.clear();
    this.next = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  render(world: World) {
    if (world !== this.world) {
      this.world = world;
      this.reset();
    }
    for (const tank of world.tanks) {
      const last = this.last.get(tank.id);
      if (last && Math.hypot(tank.x - last.x, tank.z - last.z) < STEP) continue;
      this.last.set(tank.id, { x: tank.x, z: tank.z });
      if (!last) continue;
      setAt(this.mesh, this.next, tank.x, 0.0065, tank.z, (-tank.dir * Math.PI) / 2);
      this.mesh.instanceMatrix.needsUpdate = true;
      this.born[this.next] = world.tick;
      this.next = (this.next + 1) % CAPACITY;
      this.mesh.count = Math.max(this.mesh.count, this.next || CAPACITY);
    }
    this.mesh.visible = this.mesh.count > 0;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.mesh.count; i++) {
      const age = T.MathUtils.clamp((world.tick - this.born[i]) / LIFE, 0, 1);
      this.mesh.setColorAt(i, tint.copy(PRINT).lerp(CLEAR, age * age));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
const CLEAR = new T.Color(1, 1, 1);
const tint = new T.Color();
