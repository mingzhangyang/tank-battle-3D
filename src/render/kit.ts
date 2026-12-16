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
  roughness: 0.72,
  metalness: 0,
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
  /** Baked occlusion: how much darker the bottom of the part is than its top (0..1). */
  ao?: number;
};
/** Default baked vertical occlusion; grounds every part like a painted toy without textures. */
const AO = 0.16;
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
  return { g: new T.CylinderGeometry(r1, r2, h, segments, 1), x, y, z, c, rx, rz, ao: 0.08 };
}
/**
 * Transforms, vertex-colours and merges parts into one geometry (disposes the inputs). Each part
 * gets a soft bottom-to-top value ramp so stacked toy pieces separate without outlines or maps.
 */
export function bake(parts: Part[]): T.BufferGeometry {
  const gs = parts.map((a) => {
    const g = a.g.index ? a.g.toNonIndexed() : a.g.clone();
    a.g.dispose();
    g.rotateX(a.rx ?? 0);
    g.rotateY(a.ry ?? 0);
    g.rotateZ(a.rz ?? 0);
    g.translate(a.x, a.y, a.z);
    const pos = g.attributes.position,
      n = pos.count;
    g.computeBoundingBox();
    const bb = g.boundingBox as T.Box3,
      lo = bb.min.y,
      span = Math.max(1e-6, bb.max.y - lo),
      ao = a.ao ?? AO;
    const colors = new Float32Array(n * 3);
    const c = C(a.c);
    for (let i = 0; i < n; i++) {
      const k = 1 - ao * (1 - (pos.getY(i) - lo) / span);
      colors[i * 3] = c.r * k;
      colors[i * 3 + 1] = c.g * k;
      colors[i * 3 + 2] = c.b * k;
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

/** Soft contact patch with a solid core and feathered perimeter. A higher
 * exponent fits square feet. Vertex alpha keeps this texture-free on Low. */
export function contactPatch(radius: number, exponent: number, opacity: number) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const segments = exponent > 2 ? 8 : 12;
  const curve = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / exponent);
  for (let i = 0; i < segments; i++) {
    const angle = (i * 2 * Math.PI) / segments;
    const x = radius * curve(Math.cos(angle)),
      z = -radius * curve(Math.sin(angle));
    positions.push(x, 0, z, x * 1.42, 0, z * 1.42);
    colors.push(1, 1, 1, opacity, 1, 1, 1, 0);
    const a = i * 2,
      b = ((i + 1) % segments) * 2;
    if (i > 0 && b !== 0) indices.push(0, a, b);
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  return geometry;
}

export function contactMaterial() {
  return new T.MeshBasicMaterial({
    color: p.shadow,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
}
