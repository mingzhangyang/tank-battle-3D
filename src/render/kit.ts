// Shared procedural-art helpers: palette, rounded parts, vertex-colour baking, instancing.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import tokens from '../../art/design-tokens.json';

export const p = tokens.palette;
export const C = (hex: string) => new T.Color(hex);
/** Scratch transform reused for instance matrices. */
export const O = new T.Object3D();
/** Shared vertex-coloured material for baked tank and terrain kits. */
export const colorMat = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  metalness: 0.04,
});
export type Part = {
  g: T.BufferGeometry;
  x: number;
  y: number;
  z: number;
  c: string;
  rx?: number;
  ry?: number;
  rz?: number;
};
export function box(w: number, h: number, d: number, r = 0.035) {
  return new RoundedBoxGeometry(w, h, d, 1, r);
}
export function part(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c: string,
  r = 0.035,
): Part {
  return { g: box(w, h, d, r), x, y, z, c };
}
export function cylinder(
  r1: number,
  r2: number,
  h: number,
  x: number,
  y: number,
  z: number,
  c: string,
  segments = 12,
  rx = 0,
  rz = 0,
): Part {
  return { g: new T.CylinderGeometry(r1, r2, h, segments, 1), x, y, z, c, rx, rz };
}
/** Transforms, vertex-colours and merges parts into one geometry (disposes the inputs). */
export function bake(parts: Part[]): T.BufferGeometry {
  const gs = parts.map((a) => {
    const g = a.g.index ? a.g.toNonIndexed() : a.g.clone();
    a.g.dispose();
    g.rotateX(a.rx ?? 0);
    g.rotateY(a.ry ?? 0);
    g.rotateZ(a.rz ?? 0);
    g.translate(a.x, a.y, a.z);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    const c = C(a.c);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    return g;
  });
  const out = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose());
  if (!out) throw new Error('Could not merge procedural art');
  out.computeBoundingSphere();
  return out;
}
export function setAt(
  mesh: T.InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
  s = 1,
) {
  O.position.set(x, y, z);
  O.rotation.set(0, ry, 0);
  O.scale.setScalar(s);
  O.updateMatrix();
  mesh.setMatrixAt(i, O.matrix);
}
export function instance(
  scene: T.Scene,
  g: T.BufferGeometry,
  m: T.Material,
  count: number,
  shadow = false,
) {
  const mesh = new T.InstancedMesh(g, m, count);
  mesh.count = count;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
