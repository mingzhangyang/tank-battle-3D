import { parseField } from '../maps/custom';
import { MEADOW } from '../maps/meadow';
import type { MapDefinition } from '../maps/schema';

export function bindEditor(signal: AbortSignal, play: (map: MapDefinition) => void) {
  const get = (id: string) => document.getElementById(id)!;
  const name = get('field-name') as HTMLInputElement;
  const brush = get('brush') as HTMLSelectElement;
  const json = get('field-data') as HTMLTextAreaElement;
  const status = get('editor-status');
  const key = 'pocket.field.v1';
  const tiles = { '.': 'Ground', b: 'Brick', s: 'Steel', w: 'Water', A: 'Depot' };
  let rows = [...MEADOW.rows];
  const cells = Array.from({ length: 169 }, (_, i) => {
    const x = i % 13,
      z = Math.floor(i / 13);
    const button = document.createElement('button');
    const at = (p: { x: number; z: number }) => p.x === x + 0.5 && p.z === z + 0.5;
    const spawn = at(MEADOW.playerSpawn) ? 'P' : MEADOW.enemySpawns?.some(at) ? 'E' : '';
    button.disabled = !!spawn;
    button.textContent = spawn;
    button.onclick = () => {
      const tile = brush.value;
      if (tile === 'A') rows = rows.map((row) => row.replace('A', '.'));
      rows[z] = rows[z].slice(0, x) + tile + rows[z].slice(x + 1);
      draw();
    };
    get('field-grid').append(button);
    return button;
  });
  function draw() {
    cells.forEach((cell, i) => {
      const z = Math.floor(i / 13),
        x = i % 13;
      const tile = rows[z][x] as keyof typeof tiles;
      cell.dataset.tile = tile;
      if (!cell.disabled) cell.textContent = tile === 'A' ? 'A' : '';
      cell.setAttribute(
        'aria-label',
        (cell.disabled ? cell.textContent : tiles[tile]) + ' ' + (x + 1) + ',' + (z + 1),
      );
    });
    status.textContent = 'Draft · fixed player (P) and enemies (E)';
  }
  function load(raw: string) {
    const field = parseField(raw);
    rows = [...field.rows];
    name.value = field.name;
    draw();
  }
  const action = (id: string, run: () => void) =>
    get(id).addEventListener(
      'click',
      () => {
        try {
          run();
        } catch (error) {
          status.textContent = error instanceof Error ? error.message : 'Field unavailable.';
        }
      },
      { signal },
    );
  const encode = () => JSON.stringify({ version: 1, name: name.value.trim(), rows });
  action('field-play', () => play(parseField(encode())));
  action('field-save', () => {
    const raw = encode();
    parseField(raw);
    localStorage.setItem(key, raw);
    status.textContent = 'Saved on this device.';
  });
  action('field-load', () => {
    const raw = localStorage.getItem(key);
    if (!raw) throw Error('No saved field.');
    load(raw);
    status.textContent = 'Saved field loaded.';
  });
  action('field-export', () => {
    const raw = encode();
    parseField(raw);
    json.value = raw;
    json.select();
    status.textContent = 'JSON ready to copy.';
  });
  action('field-import', () => {
    load(json.value);
    status.textContent = 'Imported into draft.';
  });
  draw();
}
