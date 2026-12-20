import { parseField, toDraft, type Draft } from '../maps/custom';
import { MEADOW } from '../maps/meadow';
import type { MapDefinition } from '../maps/schema';

export function bindEditor(signal: AbortSignal, play: (map: MapDefinition) => void) {
  const get = (id: string) => document.getElementById(id)!;
  const name = get('field-name') as HTMLInputElement;
  const brush = get('brush') as HTMLSelectElement;
  const mission = get('field-mission') as HTMLSelectElement;
  const slot = get('field-slot') as HTMLSelectElement;
  const undo = get('field-undo') as HTMLButtonElement;
  const redo = get('field-redo') as HTMLButtonElement;
  const json = get('field-data') as HTMLTextAreaElement;
  const status = get('editor-status');
  // Keep the original key so existing saves stay available in slot one.
  const key = (id = slot.value) => (id === '1' ? 'pocket.field.v1' : 'pocket.field.slot.' + id);
  function refreshSlots() {
    for (const option of Array.from(slot.options)) {
      let label = 'Empty';
      try {
        const raw = localStorage.getItem(key(option.value));
        if (raw !== null) label = parseField(raw).name;
      } catch {
        label = 'Unavailable';
      }
      option.textContent = option.value + ' · ' + label;
    }
  }
  const tiles = {
    '.': 'Ground',
    b: 'Brick',
    s: 'Steel',
    w: 'Water',
    A: 'Depot',
    P: 'Player',
    E: 'Enemy',
  };
  let draft: Draft = { ...toDraft(MEADOW), name: name.value };
  const past: Draft[] = [],
    future: Draft[] = [];
  function change(next: Draft) {
    past.push(draft);
    if (past.length > 100) past.shift();
    future.length = 0;
    draft = next;
    draw();
  }
  // Sync on input so a redraw before blur cannot restore a stale name.
  // Group consecutive keystrokes into one undo step.
  let editingName = false;
  name.addEventListener(
    'input',
    () => {
      const next = { ...draft, name: name.value };
      if (editingName) draft = next;
      else change(next);
      editingName = true;
    },
    { signal },
  );
  name.addEventListener(
    'blur',
    () => {
      editingName = false;
    },
    { signal },
  );
  mission.addEventListener(
    'change',
    () => change({ ...draft, mission: mission.value as Draft['mission'] }),
    { signal },
  );
  undo.onclick = () => {
    if (past.length) {
      future.push(draft);
      draft = past.pop()!;
      draw();
    }
  };
  redo.onclick = () => {
    if (future.length) {
      past.push(draft);
      draft = future.pop()!;
      draw();
    }
  };
  const cells = Array.from({ length: 169 }, (_, i) => {
    const x = i % 13,
      z = Math.floor(i / 13);
    const button = document.createElement('button');
    button.onclick = () => {
      const tile = brush.value;
      if (draft.rows[z][x] === tile) return;
      const rows = draft.rows.map((row) =>
        tile === 'A' || tile === 'P' ? row.replace(tile, '.') : row,
      );
      rows[z] = rows[z].slice(0, x) + tile + rows[z].slice(x + 1);
      change({ ...draft, rows });
    };
    get('field-grid').append(button);
    return button;
  });
  function draw() {
    if (name.value !== draft.name) name.value = draft.name;
    mission.value = draft.mission;
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    cells.forEach((cell, i) => {
      const z = Math.floor(i / 13),
        x = i % 13;
      const tile = draft.rows[z][x] as keyof typeof tiles;
      cell.dataset.tile = tile;
      cell.textContent = 'APE'.includes(tile) ? tile : '';
      cell.setAttribute('aria-label', tiles[tile] + ' ' + (x + 1) + ',' + (z + 1));
    });
    status.textContent = 'Draft · 1 player (P), 1 depot (A), 1–6 enemies (E)';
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
  const encode = () => JSON.stringify({ version: 2, ...draft, name: name.value.trim() });
  action('field-play', () => play(parseField(encode())));
  action('field-save', () => {
    const raw = encode();
    parseField(raw);
    const previous = localStorage.getItem(key());
    if (
      previous !== null &&
      previous !== raw &&
      !window.confirm('Replace the saved field in slot ' + slot.value + '?')
    )
      return;
    localStorage.setItem(key(), raw);
    refreshSlots();
    status.textContent = 'Saved on this device.';
  });
  action('field-load', () => {
    const raw = localStorage.getItem(key());
    if (!raw) throw Error('No saved field.');
    change(toDraft(parseField(raw)));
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
    change(toDraft(parseField(json.value)));
    status.textContent = 'Imported into draft.';
  });
  refreshSlots();
  draw();
}
