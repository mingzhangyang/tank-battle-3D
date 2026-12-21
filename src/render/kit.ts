// Shared procedural-art helpers: palette, rounded parts, vertex-colour baking, instancing.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import tokens from '../../art/design-tokens.json';

export const p = tokens.palette;
export const C = (hex: string) => new T.Color(hex);
/** Scratch transform reused for instance matrices. */
export const O = new T.Object3D();
/** Shared matte material for baked terrain kits. Lambert keeps these large surfaces free of
 * environment reads; reflections belong to tanks, steel and water. */
export const colorMat = new T.MeshLambertMaterial({ vertexColors: true });
/** Opaque backdrops draw after the models standing on them, so hidden pixels are never shaded. */
export const BACKDROP = { ground: 1, tray: 2, table: 3 } as const;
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
/** Flat-sided block with a chamfered top edge: a crisp cast toy piece for 18 triangles. */
export function chamfer(w: number, h: number, d: number, b = 0.025) {
  const ring = (inset: number, y: number) => {
    const x = w / 2 - inset,
      z = d / 2 - inset;
    return [
      [-x, y, z],
      [x, y, z],
      [x, y, -z],
      [-x, y, -z],
    ];
  };
  const rings = [ring(0, -h / 2), ring(0, h / 2 - b), ring(b, h / 2)];
  const out: number[] = [];
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        [a, c] = [rings[r][i], rings[r][j]],
        [e, g] = [rings[r + 1][i], rings[r + 1][j]];
      out.push(...a, ...c, ...g, ...a, ...g, ...e);
    }
  const [a, c, e, g] = rings[2];
  out.push(...a, ...c, ...e, ...a, ...e, ...g);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(out, 3));
  geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(new Float32Array((out.length / 3) * 2), 2),
  );
  geometry.computeVertexNormals();
  return geometry;
}
export function block(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c: string,
  b = 0.025,
): Part {
  return { g: chamfer(w, h, d, b), x, y, z, c };
}
/**
 * Extrudes a side silhouette across the model's width with a beveled rim. Points are
 * [forward, height]; forward is -Z, matching the tanks. Eight triangles per point.
 */
export function profile(
  points: readonly (readonly [number, number])[],
  width: number,
  bevel = 0.025,
) {
  const shape = new T.Shape(points.map(([u, y]) => new T.Vector2(u, y)));
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
  });
  return geometry.translate(0, 0, bevel - width / 2).rotateY(Math.PI / 2);
}
/** Mix palette colours in linear space. */
export function mix(a: string, b: string, amount: number) {
  return '#' + C(a).lerp(C(b), amount).getHexString();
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
