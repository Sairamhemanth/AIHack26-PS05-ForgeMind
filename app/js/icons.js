// Small inline outline icons inherit the theme color. Text labels carry their meaning.
const paths = {
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  forecast: '<path d="M3 3v17h18M6 14l4-5 4 3 6-8"/>',
  inventory:
    '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8m-9 5v9m-5-16 10 5"/>',
  scenario:
    '<path d="M9 3h6m-5 0v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3M7 15h10"/>',
  evaluation: '<path d="M4 20V9m6 11V4m6 16v-8m5 8H2"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  store:
    '<path d="M3 10 5 4h14l2 6c0 3-4 4-5 1-1 3-6 3-7 0-1 3-5 2-6-1ZM5 13v7h14v-7m-9 7v-6h5v6"/>',
  search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  out: '<path d="M6 17 17 6M6 6h11v11"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9Zm-9 12q3 3 6 0"/>',
  alert:
    '<path d="m10.4 4-8 14.5Q2 21 4 21h16q2 0 1.5-2.5l-8-14.5q-1.5-2-3.1 0ZM12 9v4m0 3h.01"/>',
  boxes:
    '<path d="m12 2 6 3-6 3-6-3 6-3ZM6 5v7l6 3 6-3V5m-6 3v7M6 12l-5 3 6 3 5-3m-11 0v5l6 3 5-3v-5m-5 3v5m11-11 5 3-6 3-5-3m11 0v5l-6 3-5-3m5-2v5"/>',
  trend: '<path d="m2 17 7-7 5 4 8-10m-6 0h6v6"/>',
  target:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  date: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  moon: '<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 16v4h18v-4"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M3 17v4h18v-4"/>',
  filter:
    '<path d="M3 6h5m5 0h8M3 17h11m5 0h2"/><circle cx="10" cy="6" r="2.5"/><circle cx="16" cy="17" r="2.5"/>',
  spark:
    '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3ZM20 2v4m-2-2h4"/>',
  cart: '<path d="M2 3h3l3 12h11l3-9H6M9 19h.01m9 0h.01"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
  beverage:
    '<path d="M9 3h6v3l2 4v10q0 1-2 1H9q-2 0-2-1V10l2-4V3Zm0 3h6m-8 6h10m-10 5h10"/>',
  pantry: '<path d="M5 5h14l-1 4 2 11H4L6 9 5 5Zm1 4h12m-8 4h4"/>',
  home: '<path d="M8 4h8v4l2 3v10H6V11l2-3V4Zm1 0V2h9m-8 13h4"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
};
export const icon = (name, size = 18) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
