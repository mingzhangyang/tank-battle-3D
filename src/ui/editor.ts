import { SpawnError, parseField, toDraft, type Draft } from '../maps/custom';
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
  const grid = get('field-grid');
  const check = get('field-check');
  const preview = get('field-preview');
  const summary = get('field-summary');
  const encode = () => JSON.stringify({ version: 2, ...draft, name: name.value.trim() });

  // Keep the original key so existing saves stay available in slot one.
  const key = (id = slot.value) => (id === '1' ? 'pocket.field.v1' : 'pocket.field.slot.' + id);
  function refreshSlots() {
    for (const option of Array.from(slot.options)) {
      let label = 'Empty';
      let saved: Draft | undefined;
      try {
        const raw = localStorage.getItem(key(option.value));
        if (raw !== null) {
          saved = toDraft(parseField(raw));
          label = saved.name;
        }
      } catch {
        label = 'Unavailable';
      }
      option.textContent = option.value + ' · ' + label;
      if (option.selected) {
        preview.replaceChildren();
        summary.textContent =
          label === 'Empty' ? 'Save to keep a copy here.' : 'Cannot read this slot.';
        if (saved) {
          const goal = Array.from(mission.options).find((o) => o.value === saved.mission);
          const layout = saved.rows.join('');
          const count = layout.split('E').length - 1;
          summary.textContent =
            goal?.textContent + ' · ' + count + (count === 1 ? ' spawn' : ' spawns');
          for (const tile of layout) {
            const cell = document.createElement('span');
            cell.dataset.tile = tile;
            preview.append(cell);
          }
        }
      }
    }
  }
  slot.addEventListener(
    'change',
    () => {
      refreshSlots();
      status.textContent = '';
    },
    { signal },
  );
  window.addEventListener('storage', refreshSlots, { signal });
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
    stroke = undefined;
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
      if (editingName) {
        draft = next;
        validate();
      } else change(next);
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
    if (stroke) return;
    if (past.length) {
      future.push(draft);
      draft = past.pop()!;
      draw();
    }
  };
  redo.onclick = () => {
    if (stroke) return;
    if (future.length) {
      past.push(draft);
      draft = future.pop()!;
      draw();
    }
  };
  function paint(rows: string[], index: number, tile: string) {
    const z = Math.floor(index / 13),
      x = index % 13;
    rows[z] = rows[z].slice(0, x) + tile + rows[z].slice(x + 1);
  }
  const cells = Array.from({ length: 169 }, (_, i) => {
    const button = document.createElement('button');
    button.onclick = (event) => {
      // Terrain pointer input is handled by the stroke. Retain keyboard activation.
      const tile = brush.value;
      if (event.detail !== 0 && !'APE'.includes(tile)) return;
      if (draft.rows[Math.floor(i / 13)][i % 13] === tile) return;
      const rows = draft.rows.map((row) =>
        tile === 'A' || tile === 'P' ? row.replace(tile, '.') : row,
      );
      paint(rows, i, tile);
      change({ ...draft, rows });
    };
    grid.append(button);
    return button;
  });
  // Capture the pointer so touch, mouse and stylus use the same interpolation.
  let stroke: { id: number; tile: string; last: number; before: Draft } | undefined;
  grid.addEventListener(
    'pointerdown',
    (event) => {
      const i = cells.indexOf(event.target as HTMLButtonElement);
      if (i < 0 || stroke || !event.isPrimary || event.button !== 0 || 'APE'.includes(brush.value))
        return;
      grid.setPointerCapture(event.pointerId);
      stroke = { id: event.pointerId, tile: brush.value, last: i, before: draft };
      extend(i);
    },
    { signal },
  );
  function extend(i: number) {
    if (!stroke) return;
    const { last, tile } = stroke;
    const x = last % 13,
      z = Math.floor(last / 13);
    const dx = (i % 13) - x,
      dz = Math.floor(i / 13) - z;
    const steps = Math.max(Math.abs(dx), Math.abs(dz), 1);
    // Keep the undo snapshot untouched until the stroke commits.
    const rows = [...draft.rows];
    for (let n = 1; n <= steps; n++) {
      const column = Math.round(x + (dx * n) / steps);
      const row = Math.round(z + (dz * n) / steps);
      paint(rows, row * 13 + column, tile);
    }
    stroke.last = i;
    draft = { ...draft, rows };
    draw();
  }
  function track(event: PointerEvent) {
    if (stroke?.id !== event.pointerId) return;
    const i = cells.indexOf(
      document.elementFromPoint(event.clientX, event.clientY) as HTMLButtonElement,
    );
    if (i >= 0 && i !== stroke.last) extend(i);
  }
  grid.addEventListener('pointermove', track, { signal });
  function finish(event: PointerEvent) {
    if (stroke?.id !== event.pointerId) return;
    if (event.type === 'pointerup') track(event);
    const next = draft;
    draft = stroke.before;
    stroke = undefined;
    if (event.type === 'pointerup' && next.rows.some((row, i) => row !== draft.rows[i]))
      change(next);
    else draw();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    grid.addEventListener(type, finish, { signal });
  function validate() {
    check.dataset.valid = 'false';
    grid.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
    try {
      if (!draft.name.trim()) throw Error('Give the field a name.');
      const field = parseField(encode());
      const n = field.enemySpawns!.length;
      check.dataset.valid = 'true';
      check.textContent =
        'Ready · ' + n + (n === 1 ? ' spawn has' : ' spawns have') + ' a clear route to P.';
    } catch (error) {
      check.textContent = error instanceof Error ? error.message : 'Invalid draft.';
      if (error instanceof SpawnError) {
        const { x, z } = error.lane;
        cells[Math.floor(z) * 13 + Math.floor(x)].setAttribute('aria-invalid', 'true');
      }
    }
  }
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
    status.textContent = '';
    validate();
  }
  const action = (id: string, run: () => void) =>
    get(id).addEventListener(
      'click',
      () => {
        try {
          if (!stroke) run();
        } catch (error) {
          status.textContent = error instanceof Error ? error.message : 'Field unavailable.';
        }
      },
      { signal },
    );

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
