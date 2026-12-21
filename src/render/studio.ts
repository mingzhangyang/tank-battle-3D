// Image-based light and surface grain, all generated in code. The studio is a tiny
// equirectangular panorama; Three prefilters it and rebuilds it after a context loss.
import * as T from 'three';

const W = 128,
  H = 64;

/** A warm room with a paned window behind the key light and a cool strip on the far side. */
export function studioTexture() {
  const data = new Uint16Array(W * H * 4);
  const half = T.DataUtils.toHalfFloat;
  const smooth = T.MathUtils.smoothstep;
  for (let j = 0; j < H; j++) {
    const up = (j + 0.5) / H; // 0 is straight down, 1 straight up.
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const sky = smooth(up, 0.42, 0.75);
      let r = 0.4 + 0.42 * sky,
        g = 0.38 + 0.5 * sky,
        b = 0.31 + 0.66 * sky;
      const pane = (centre: number, half: number, low: number, high: number) => {
        const d = Math.abs(((u - centre + 1.5) % 1) - 0.5);
        const edge = (1 - smooth(d, half - 0.012, half)) * smooth(up, low, low + 0.03);
        return edge * (1 - smooth(up, high - 0.03, high));
      };
      // North-west, over the key light. Mullions split the window so curved toys catch a recognisable reflection.
      const window = pane(0.12, 0.032, 0.63, 0.84) + pane(0.2, 0.032, 0.63, 0.84);
      const strip = pane(0.42, 0.05, 0.56, 0.7);
      r += window * 9 + strip * 1.7;
      g += window * 8.3 + strip * 2.3;
      b += window * 6.9 + strip * 3;
      data.set([half(r), half(g), half(b), half(1)], (j * W + i) * 4);
    }
  }
  const texture = new T.DataTexture(data, W, H, T.RGBAFormat, T.HalfFloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.LinearSRGBColorSpace;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.wrapS = T.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const SIZE = 256;
/** Wrapped value noise, so the texture tiles without a seam. */
function noise(x: number, y: number, cells: number, seed: number) {
  const at = (i: number, j: number) => {
    let n = Math.imul((i % cells) + 1, 374761393) ^ Math.imul((j % cells) + 1, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const u = (x / SIZE) * cells,
    v = (y / SIZE) * cells;
  const i = Math.floor(u),
    j = Math.floor(v);
  const s = T.MathUtils.smoothstep(u - i, 0, 1),
    t = T.MathUtils.smoothstep(v - j, 0, 1);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(at(i, j), at(i + 1, j), s),
    T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), s),
    t,
  );
}

function grain(value: (x: number, y: number) => number) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const v = Math.round(T.MathUtils.clamp(value(x, y), 0, 1) * 255);
      data.set([v, v, v, 255], (y * SIZE + x) * 4);
    }
  const texture = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Mid-grey mottling: broad worn patches over fine flock, as on a painted scenic base. */
export const flockTexture = () =>
  grain((x, y) => {
    const broad = noise(x, y, 5, 11) * 0.5 + noise(x, y, 13, 23) * 0.3;
    return 0.12 + broad * 0.6 + noise(x, y, 41, 5) * 0.12 + noise(x, y, 128, 71) * 0.26;
  });

/** Four desk planks per repeat with long grain and a dark joint between boards. */
export const plankTexture = () =>
  grain((x, y) => {
    const board = Math.floor(y / 64),
      v = y % 64;
    const joint = v < 1.5 || (x + board * 97) % 256 < 1.2 ? 0.34 : 0;
    const bend = noise(x, y, 4, board + 3) * 26;
    const line = 0.5 + 0.5 * Math.sin((v + bend) * 0.82);
    const tone = noise(board * 64 + 32, 32, 4, 47);
    return 0.34 + tone * 0.2 + line * 0.13 + noise(x >> 3, y, 128, 9) * 0.13 - joint;
  });

/** Multiplies a material by a grain texture in world XZ, continuous across instances.
 * The turf and desk fill most of the screen and are fully matte, so they use Lambert shading:
 * no specular or environment reads on the largest surfaces. */
export function worldGrain(
  material: T.MeshLambertMaterial,
  texture: T.Texture,
  repeat: number,
  strength: number,
) {
  material.userData.grain = texture;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: texture };
    shader.uniforms.grainScale = { value: new T.Vector2(1 / repeat, strength) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrain;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 grainAt = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          grainAt = instanceMatrix * grainAt;
        #endif
        vGrain = (modelMatrix * grainAt).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vGrain;\nuniform sampler2D grainMap;\nuniform vec2 grainScale;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= 1.0 + (texture2D(grainMap, vGrain * grainScale.x).r - 0.5) * grainScale.y;`,
      );
  };
  material.customProgramCacheKey = () => 'world-grain';
  return material;
}
