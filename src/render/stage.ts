// The tabletop the board sits on: one lit quad with a procedurally generated texture holding a
// soft vignette and the board's blurred drop shadow. Gives the diorama figure-ground separation
// on every tier (including Low, which has no shadow map) for one draw call.
import * as T from 'three';
import { TRAY_RIM_X, TRAY_RIM_Z, SHELF_DEPTH } from './framing';
import { BACKDROP, C, p } from './kit';
import { plankTexture, worldGrain } from './studio';
import { themeFor, type TerrainTheme } from './terrain-theme';

/** Table quad edge length in world units. The perspective camera sees about 37 tiles behind the
 * board centre on tall portrait screens, so the quad must reach well past that. */
export const TABLE_SIZE = 96;
/** Texture resolution (px); the shadow is a low-frequency signal, so a quarter tile per texel is
 * plenty. */
const RES = 384;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Builds the table texture: radial vignette plus a soft rounded-rect shadow under the board. */
export function tableTexture(boardW: number, boardH: number, offsetX = 0.45, offsetZ = 0.7) {
  const data = new Uint8Array(RES * RES * 4);
  const centre = C(p.table).convertLinearToSRGB(),
    edge = C(p.tableEdge).convertLinearToSRGB(),
    ink = C(p.shadow).convertLinearToSRGB();
  const hw = boardW / 2,
    hh = boardH / 2;
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      // World offset from the board centre. Texture row 0 (v = 0) lands at +z (the near,
      // south edge) once the plane is rotated flat.
      const x = ((i + 0.5) / RES - 0.5) * TABLE_SIZE,
        z = (0.5 - (j + 0.5) / RES) * TABLE_SIZE;
      const v = smooth(9, 26, Math.hypot(x, z * 1.15));
      // Signed distance to a rounded rectangle slightly larger than the board, offset away
      // from the key light (north-west), blurred by a wide smoothstep.
      const dx = Math.abs(x - offsetX) - hw,
        dz = Math.abs(z - offsetZ) - hh,
        d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
      const s = 0.42 * (1 - smooth(-0.6, 2.4, d));
      const k = (j * RES + i) * 4;
      // A restrained woven-fibre value variation in the existing texture, not a new layer.
      const fibre = 1.2 * Math.sin(i * 1.7) * Math.sin(j * 1.3);
      for (let c = 0; c < 3; c++) {
        const ch = (['r', 'g', 'b'] as const)[c];
        const base = centre[ch] + (edge[ch] - centre[ch]) * v;
        data[k + c] = Math.round((base + (ink[ch] - base) * s) * 255 + fibre);
      }
      data[k + 3] = 255;
    }
  }
  const tex = new T.DataTexture(data, RES, RES, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export class Stage {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial>;
  private theme: TerrainTheme | null = null;
  constructor(
    private scene: T.Scene,
    cx: number,
    cz: number,
    boardW: number,
    boardH: number,
    mapId = 'meadow',
  ) {
    const g = new T.PlaneGeometry(TABLE_SIZE, TABLE_SIZE, 12, 12);
    g.setAttribute(
      'color',
      new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3),
    );
    g.rotateX(-Math.PI / 2);
    this.mesh = new T.Mesh(
      g,
      worldGrain(
        new T.MeshLambertMaterial({
          map: tableTexture(
            boardW + TRAY_RIM_X * 2,
            boardH + TRAY_RIM_Z * 2 + SHELF_DEPTH,
            0.45,
            0.7 - SHELF_DEPTH / 2,
          ),
          vertexColors: true,
        }),
        plankTexture(),
        13,
        0.62,
      ),
    );
    // Sits just under the tray so it never z-fights with the slab's bottom bevel.
    this.mesh.position.set(cx, -0.63, cz);
    this.mesh.renderOrder = BACKDROP.table;
    scene.add(this.mesh);
    this.setTheme(mapId);
  }

  /** Tint the existing texture and backdrop once per theme change. */
  setTheme(mapId: string) {
    const theme = themeFor(mapId);
    if (theme === this.theme) return;
    this.theme = theme;
    this.mesh.material.color.set(theme.tableTint);
    // A soft pool of coloured light behind the models, painted onto the table
    // only. The battlefield and HUD keep their original gameplay colours.
    const { position, color } = this.mesh.geometry.attributes;
    const tint = C(theme.tableTint);
    const glow = C(theme.horizon).multiplyScalar(1.36);
    const light = new T.Color();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i);
      const strength = Math.exp(-((x + 3) ** 2 / 175 + (z + 10) ** 2 / 61));
      light.copy(tint).lerp(glow, strength);
      color.setXYZ(i, light.r / tint.r, light.g / tint.g, light.b / tint.b);
    }
    color.needsUpdate = true;
    this.scene.background = C(p.tableEdge).multiply(C(theme.tableTint));
  }
}
