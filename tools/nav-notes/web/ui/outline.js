// Shared 24-unit strokes for controls. Site icons retain their own brand artwork.
const paths = {
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2.3 5.7L22 22',
  settings: 'M9.5 2h5l.6 2.7 1.8 1 2.6-.8 2.5 4.2-2 1.9v2l2 1.9-2.5 4.2-2.6-.8-1.8 1-.6 2.7h-5l-.6-2.7-1.8-1-2.6.8L2 15l2-2v-2L2 9l2.5-4.1 2.6.8 1.8-1ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  pin: 'm3 21 6-6m-5-4 9 9 1-5 5-5 2 1 1-2-7-7-2 1 1 2-5 5Z',
  history: 'M3 11a9 9 0 1 1 1 5M3 5v6h6m3-4v5l3 2',
  folder: 'M2 7V5a1 1 0 0 1 1-1h6l2 3h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M3 5h1m5 0h12M3 12h1m5 0h12M3 19h1m5 0h12',
  sort: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plus: 'M12 4v16M4 12h16',
  note: 'M5 2h10l5 5v13q0 2-2 2H5q-2 0-2-2V4q0-2 2-2Zm9 0v6h6M7 12h9m-9 4h6',
  archive: 'M2 4h20v4H2zm2 4v12h16V8m-10 5h4',
  task: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12l3 3 5-6',
  check: 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM7 12l3 3 7-7',
  undo: 'm8 4-5 5 5 5M3 9h12a5 5 0 0 1 0 10h-5',
  redo: 'm16 4 5 5-5 5m5-5H9a5 5 0 0 0 0 10h5',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6',
  eye: 'M1 12Q12-5 23 12 12 29 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  box: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Z',
  close: 'M5 5l14 14M5 19 19 5',
  copy: 'M8 8h13v13H8ZM4 16H3V3h13v1',
  edit: 'M4 16 17 3l4 4-13 13-5 1zm10-10 4 4',
  move: 'M3 7h8l2 2h8v11H3ZM3 7V4h7l2 3m-3 7h7m-3-3 3 3-3 3',
  trash: 'M3 6h18m-16 0 1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  tag: 'M3 3h9l10 10-9 9L3 12ZM9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
};
export function outline(name) {
  return `<svg class="outline" aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${paths[name]}"/></svg>`;
}
