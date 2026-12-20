// Stage-specific art metadata. Themes never change collision or map connectivity.
import tokens from '../../art/design-tokens.json';

const themes = tokens.terrainThemes;
export type TerrainTheme = (typeof themes)[keyof typeof themes];

/** Unknown/custom map IDs keep the established meadow visual language. */
export function themeFor(id: string): TerrainTheme {
  switch (id) {
    case 'locks':
    case 'river':
      return themes.river;
    case 'relay':
    case 'citadel':
      return themes.citadel;
    default:
      return themes.meadow;
  }
}
