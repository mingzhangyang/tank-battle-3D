// Pooled projectile spheres and short tracer trails, interpolated between ticks.
import * as T from 'three';
import { DIRS, MAX_BULLETS } from '../core/rules';
import type { World } from '../core/world';
import { O, instance, p, setAt } from './kit';

export class ProjectileLayer {
  private bullets: T.InstancedMesh;
  private trails: T.InstancedMesh;
  /** Back-face ink shell around each pellet: the "clear dark edge" from the art bible. */
  private edges: T.InstancedMesh;
  private previous = new Map<number, { x: number; z: number }>();
  constructor(scene: T.Scene) {
    this.bullets = instance(
      scene,
      new T.SphereGeometry(0.078, 10, 8),
      new T.MeshBasicMaterial({ color: p.cream }),
      MAX_BULLETS,
    );
    this.edges = instance(
      scene,
      new T.SphereGeometry(0.078, 10, 8),
      new T.MeshBasicMaterial({ color: p.ink, side: T.BackSide }),
      MAX_BULLETS,
    );
    this.trails = instance(
      scene,
      new T.SphereGeometry(1, 6, 4),
      new T.MeshBasicMaterial({ color: p.gold }),
      MAX_BULLETS,
    );
  }
  reset() {
    this.previous.clear();
  }
  beforeTick(world: World) {
    this.previous.clear();
    for (const b of world.bullets) this.previous.set(b.id, { x: b.x, z: b.z });
  }
  render(world: World, alpha: number) {
    this.bullets.count = this.trails.count = this.edges.count = world.bullets.length;
    world.bullets.forEach((b, i) => {
      const prev = this.previous.get(b.id) ?? b,
        x = T.MathUtils.lerp(prev.x, b.x, alpha),
        z = T.MathUtils.lerp(prev.z, b.z, alpha),
        [dx, dz] = DIRS[b.dir];
      setAt(this.bullets, i, x, 0.39, z);
      setAt(this.edges, i, x, 0.39, z, 0, 1.4);
      O.position.set(x - dx * 0.17, 0.39, z - dz * 0.17);
      O.rotation.set(0, (-b.dir * Math.PI) / 2, 0);
      O.scale.set(0.045, 0.045, 0.17);
      O.updateMatrix();
      this.trails.setMatrixAt(i, O.matrix);
    });
    this.bullets.instanceMatrix.needsUpdate =
      this.trails.instanceMatrix.needsUpdate =
      this.edges.instanceMatrix.needsUpdate =
        true;
  }
}
