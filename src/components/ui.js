export const num = (n) => n.toLocaleString('pl-PL', { maximumFractionDigits: 2 });
export const hours = (n) => num(n) + ' h';
export const meter = (n) => (n === null ? '—' : num(n) + ' mth');
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const dateLabel = (key) => (key ? key.split('-').reverse().join('.') : '—');
const paths = {
  tractor:
    'M2 14h1M5 11l1-8h8l2 7 6 2v3M4 3h12M11 4v6H6M10 17h4M19 11V6M10 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  tool: 'M14 6a5 5 0 0 0-5 6l-7 7 3 3 7-7a6 6 0 0 0 8-7l-4 4-4-4 4-4Z',
  pin: 'M14 2l8 8-3 1-4 4 1 4-11-11 4 1 4-4zM10 14l-8 8',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M7 14h2M12 14h2M7 17h2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  gauge: 'M3 18a10 10 0 1 1 18 0H3M12 15l5-6M6 12h1M12 7v1',
  list: 'M8 5H4v17h16V5h-4M8 3h8v4H8zM8 12h8M8 16h6',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  up: 'M12 21V3M5 10l7-7 7 7',
  down: 'M12 3v18M5 14l7 7 7-7',
  download: 'M12 3v12M6 9l6 6 6-6M3 15v6h18v-6',
  bale: 'M3 5h18v14H3zM3 10h18M9 5v14M15 5v14',
  sprayer: 'M5 13h14M2 15v2M6 15v2M18 15v2M22 15v2M1 13h22M8 13V6h8v7M10 19h4'
};
export const icon = (name) =>
  '<svg class="svc-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[name] +
  '"/></svg>';
export const machineIcon = (label) =>
  icon(
    /pras|belar/i.test(label)
      ? 'bale'
      : /oprysk/i.test(label)
        ? 'sprayer'
        : /traktor|ciągnik|deere/i.test(label)
          ? 'tractor'
          : 'tool'
  );
export const pinButton = (note) =>
  '<button type="button" class="svc-pin" data-pin="' +
  esc(note.id) +
  '" aria-pressed="' +
  note.pinned +
  '" aria-label="' +
  (note.pinned ? 'Odepnij z Pulpitu' : 'Przypnij do Pulpitu') +
  '">' +
  icon('pin') +
  '</button>';
