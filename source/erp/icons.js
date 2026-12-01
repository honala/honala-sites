const iconShapes = {
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.4"/>',
  package: '<path d="M12 22 3.7 17.4a1.4 1.4 0 0 1-.7-1.2V7.8c0-.5.3-1 .7-1.2l7.6-4.2a1.5 1.5 0 0 1 1.4 0l7.6 4.2c.4.2.7.7.7 1.2v8.4c0 .5-.3 1-.7 1.2L12 22Zm0 0V12M3.2 7.3 12 12l8.8-4.7M7.5 4.5l9 4.8v3"/>',
  clipboard: '<rect x="8" y="3" width="8" height="4" rx="1.1"/><path d="M8 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 12h8m-8 4h6"/>',
  boxes: '<path d="m12 2 4.5 2.5V10L12 12l-4.5-2V4.5L12 2Zm0 10 4.5-2 4.5 2.5V18l-4.5 2.5L12 18v-6Zm0 0-4.5-2L3 12.5V18l4.5 2.5L12 18m-4.5 2.5V15m9 5.5V15M3 12.5 7.5 15l4.5-2.5 4.5 2.5 4.5-2.5m-9-.5V7m-4.5-2.5L12 7l4.5-2.5"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16M8 16v-4m5 4V8m5 8V5"/>',
  store: '<path d="M4 10v10a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 20V10M9 21.5v-6h6v6M3 7l2-4.5h14L21 7v1a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0A2.25 2.25 0 0 1 3 8V7Zm0 0h18M9 2.5 8 7m7-4.5L16 7"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  bell: '<path d="M17.5 8.7a5.5 5.5 0 0 0-11 0c0 6.1-2.3 6.1-2.3 8.2h15.6c0-2.1-2.3-2.1-2.3-8.2ZM10 20a2.2 2.2 0 0 0 4 0"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  rotate: '<path d="M20 9A8.2 8.2 0 0 0 6.5 5.2L4 7.7m0 0V3.5m0 4.2h4.2M4 15a8.2 8.2 0 0 0 13.5 3.8l2.5-2.5m0 0v4.2m0-4.2h-4.2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7.5 3v4m9-4v4M3 10h18m-13 4h.01m4 0h.01m4 0h.01m-8 3.5h.01m4 0h.01"/>',
  wallet: '<path d="M20.5 8V6A2 2 0 0 0 18 4.1L4.2 7.5A1.6 1.6 0 0 0 3 9v9a2 2 0 0 0 2 2h13.5a2 2 0 0 0 2-2v-2.5M3.3 8h15.2a2 2 0 0 1 2 2v1.5m1 0h-6a2 2 0 0 0 0 4h6v-4Zm-5.8 2h.01"/>',
  cart: '<path d="M3 4h2.7L8 15h10l2.2-8H6.5"/><circle cx="9" cy="19.5" r="1.1"/><circle cx="17" cy="19.5" r="1.1"/>',
  clock: '<circle cx="12" cy="12" r="8.75"/><path d="M12 7.5V12l3 1.7"/>',
  trend: '<path d="m3 16 6-6 4 4 7-7m-5 0h5v5"/>',
  trendDown: '<path d="m3 8 6 6 4-4 7 7m-5 0h5v-5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  filter: '<path d="M4 6h16M7 12h10m-7 6h4"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="3.8" ry="9"/><path d="M3 12h18"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  external: '<path d="M13 4h7v7m0-7-9 9m7 0v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 0 1 5 .7c0 1.8-2.5 2.1-2.5 3.7m0 3.1h.01"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  truck: '<path d="M3 5h11v12H9m5 0h2m4 0h1v-4l-3-4h-4m-9 8H3V5"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  alert: '<path d="m10.7 4.1-8 14A1.3 1.3 0 0 0 3.8 20h16.4a1.3 1.3 0 0 0 1.1-1.9l-8-14a1.5 1.5 0 0 0-2.6 0ZM12 9v4m0 3.6h.01"/>',
  settings: '<path d="M10 3h4l.7 2.3 1.7.9 2.4-.5 2 3.4-1.6 1.8V13l1.6 1.8-2 3.4-2.4-.5-1.7.9L14 21h-4l-.7-2.4-1.7-.9-2.4.5-2-3.4L4.8 13v-2.1L3.2 9.1l2-3.4 2.4.5 1.7-.9L10 3Z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3"/>',
  keyboard: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6.5 9h.01m3.7 0h.01m3.6 0h.01m3.7 0h.01m-11 3h.01m3.7 0h.01m3.6 0h.01m3.7 0h.01M8 15.5h8"/>',
  headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.4" y="13" width="4.4" height="7" rx="1.6"/><rect x="16.2" y="13" width="4.4" height="7" rx="1.6"/>',
  coffee: '<path d="M4 8h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h1.5a2.5 2.5 0 0 1 0 5H16M3 21h16M8 3v2m4-2v2"/>',
  lightbulb: '<path d="M9 19h6m-5 2h4M12 3a6 6 0 0 0-4.2 10.3c.8.8 1.2 1.6 1.2 3h6c0-1.4.4-2.2 1.2-3A6 6 0 0 0 12 3Z"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M22 10v4m-15-2h8"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12a14.8 14.8 0 0 0 18 0m-9 1v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  ellipsis: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  inbox: '<path d="M3 13.5 6.3 5h11.4l3.3 8.5v4.7a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 18.2v-4.7Zm0 0h5l1.7 2.5h4.6l1.7-2.5h5"/>',
};

function icon(name, size = 20) {
  const shape = Object.hasOwn(iconShapes, name) ? iconShapes[name] : iconShapes.help;
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}

function platformIcon(platform, size = 25) {
  const svg = `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 28 28" fill="none">`;
  if (platform === 'amazon') {
    return `${svg}<rect width="28" height="28" rx="7" fill="#252B39"/><path fill="#fff" fill-rule="evenodd" d="M9.8 9.9c.5-1.8 2-2.8 4.3-2.8 2.9 0 4.4 1.3 4.4 3.7v4.8c0 .7.2 1.2.5 1.8l-2.6 1a5 5 0 0 1-.7-1.2 4.3 4.3 0 0 1-3.3 1.3c-2 0-3.3-1.2-3.3-3.1 0-2.4 2.1-3.4 6.2-3.6v-.6c0-1-.5-1.4-1.4-1.4-.8 0-1.3.4-1.6 1l-2.5-.9Zm5.5 3.8c-2 .1-3 .6-3 1.5 0 .6.4 1 1.1 1 .7 0 1.4-.4 1.9-.9v-1.6Z"/><path d="M8.2 20.4c3.7 2.1 7.9 2.1 11.5-.2m-.3 1.7.8-2.2-2.3-.1" stroke="#FFAD43" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  if (platform === 'ozon') {
    return `${svg}<rect width="28" height="28" rx="7" fill="#1264F5"/><path d="M1.4 22.8 22.8 1.4A6.9 6.9 0 0 1 28 8v2.4L10.4 28H8a6.9 6.9 0 0 1-6.6-5.2Z" fill="#248BFF" fill-opacity=".58"/><circle cx="14" cy="14" r="6.3" stroke="white" stroke-width="2.7"/><circle cx="21.6" cy="6.4" r="1.15" fill="#6FEFFF"/></svg>`;
  }
  return `${svg}<rect width="28" height="28" rx="7" fill="#EEE9FF"/><g stroke="#7053E7" stroke-width="1.45" stroke-linecap="round"><circle cx="14" cy="14" r="7"/><ellipse cx="14" cy="14" rx="3" ry="7"/><path d="M7 14h14"/></g></svg>`;
}

let brandLogoIndex = 0;

function brandLogo(size = 39) {
  const gradientId = `honala-logo-${++brandLogoIndex}`;
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none"><defs><linearGradient id="${gradientId}" x1="4" y1="1" x2="36" y2="39" gradientUnits="userSpaceOnUse"><stop stop-color="#9B7AFF"/><stop offset="1" stop-color="#6443E9"/></linearGradient></defs><rect width="40" height="40" rx="11" fill="url(#${gradientId})"/><path d="M1.2 12.2A11 11 0 0 1 12.2 1.2h15.6a11 11 0 0 1 11 11v15.6a11 11 0 0 1-11 11H12.2a11 11 0 0 1-11-11V12.2Z" stroke="white" stroke-opacity=".19"/><path d="M10.5 25.5v-4m7 4v-9m7 9v-5.6" stroke="white" stroke-width="3.5" stroke-linecap="round"/><circle cx="29.5" cy="12.5" r="2.3" fill="#D0C3FF"/></svg>`;
}
