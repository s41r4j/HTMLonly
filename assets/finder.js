/* ==========================================================================
   HTMLonly · Finder
   A macOS-style Finder for a folder of single-file HTML pages.
   Plain JavaScript, no dependencies, no build step.

   Data:    manifest.js  (window.HTMLONLY_MANIFEST)
   Local:   localStorage "htmlonly:v1" holds your edits, layout and prefs.
            Export them back to manifest.js from the UI to publish.
   Files:   dropped files live in IndexedDB (assets/vault.js).
   Nature:  assets/nature.js, one disaster per file that is not HTML.
   ========================================================================== */
(() => {
'use strict';

/* ---------------------------------------------------------------- helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clone = o => JSON.parse(JSON.stringify(o));
const round2 = n => Math.round(n * 100) / 100;
const elFrom = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const cssq = s => (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&');
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
function detectOS() {
  const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '') + ' ' + navigator.userAgent;
  if (/Win/i.test(p)) return 'win';
  if (/iPhone|iPad|iPod|Mac/i.test(p)) return 'mac';
  if (/Linux|X11|CrOS|Android|Ubuntu|BSD/i.test(p)) return 'ubuntu';
  return 'mac';
}
const SYS_OS = detectOS();
function skin() { return prefs.skin || SYS_OS; }
// shortcuts are written the macOS way; Windows and Ubuntu styles show them their own way
const scText = s => skin() === 'mac' ? s : s.replace(/⌘⌫/g, 'Del').replace(/⌥⌘N/g, 'Ctrl+Shift+N').replace(/⌘I/g, skin() === 'win' ? 'Alt+Enter' : 'Ctrl+I').replace(/⌘\[/g, 'Alt+←').replace(/⌘\]/g, 'Alt+→').replace(/⌘↑/g, 'Alt+↑')
  .replace(/⌘/g, 'Ctrl+').replace(/⇧/g, 'Shift+').replace(/⌥/g, 'Alt+').replace(/⌃/g, 'Ctrl+').replace(/↩/g, 'F2');
const MB = 28;          // menu bar height
const DOCK_SPACE = 86;  // room kept free for the dock
const ROOT = 'root';
const V = window.HTMLonlyVault, NATURE = window.HTMLonlyNature;

/* ------------------------------------------------------------------ icons */
const P_FOLDER = '<path d="M3.5 7v11a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7.2L10 5H5a1.5 1.5 0 0 0-1.5 1.5z"/>';
const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  fwd: '<path d="M9 5l7 7-7 7"/>',
  up: '<path d="M5 15l7-7 7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="17.5" r="1" fill="currentColor" stroke="none"/>',
  columns: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9 4.5v15M15 4.5v15"/>',
  gallery: '<rect x="3" y="3.5" width="18" height="11.5" rx="2"/><rect x="3" y="17.5" width="4.5" height="3" rx="1"/><rect x="9.75" y="17.5" width="4.5" height="3" rx="1"/><rect x="16.5" y="17.5" width="4.5" height="3" rx="1"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6l4.6 4.6"/>',
  share: '<path d="M12 3.5v11M7.8 7.5L12 3.3l4.2 4.2"/><path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>',
  tag: '<path d="M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2a1.5 1.5 0 0 1 1.06.44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-7.2 7.2a1.5 1.5 0 0 1-2.12 0l-7.3-7.3a1.5 1.5 0 0 1-.44-1.06z"/><circle cx="8" cy="8" r="1.4"/>',
  more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/>',
  doc: '<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5"/>',
  layers: '<path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12.2l8.5 4.5 8.5-4.5"/><path d="M3.5 16.2l8.5 4.5 8.5-4.5"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 13.5h10l1-13.5"/><path d="M10 10.5v6M14 10.5v6"/>',
  sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9.5 4.5v15M5.5 8h2M5.5 11h2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  folder: P_FOLDER,
  folderplus: P_FOLDER + '<path d="M12 10.5v6M9 13.5h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>',
  cmd: '<path d="M9 9h6v6H9z"/><path d="M9 9H6.5A2.5 2.5 0 1 1 9 6.5zM15 9V6.5A2.5 2.5 0 1 1 17.5 9zM15 15h2.5a2.5 2.5 0 1 1-2.5 2.5zM9 15v2.5A2.5 2.5 0 1 1 6.5 15z"/>',
  gamepad: '<path d="M7 7.5h10a4 4 0 0 1 4 4v1.8a3.4 3.4 0 0 1-6.1 2.1l-.9-1.2h-4l-.9 1.2A3.4 3.4 0 0 1 3 13.3v-1.8a4 4 0 0 1 4-4z"/><path d="M7.5 10v3M6 11.5h3"/><circle cx="15.5" cy="10.6" r=".8" fill="currentColor" stroke="none"/><circle cx="17.4" cy="12.5" r=".8" fill="currentColor" stroke="none"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.4-3.4a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  flask: '<path d="M9.5 3.5h5M10.2 3.5v5.6L5 18.2a1.8 1.8 0 0 0 1.6 2.3h10.8a1.8 1.8 0 0 0 1.6-2.3l-5.2-9.1V3.5"/><path d="M7.4 14.5h9.2"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
  archive: '<rect x="3" y="4" width="18" height="4.5" rx="1"/><path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5M10 12.5h4"/>',
  hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M8 3.5v3a4 4 0 0 0 4 4 4 4 0 0 0 4-4v-3M8 20.5v-3a4 4 0 0 1 4-4 4 4 0 0 1 4 4v3"/>',
  inbox: '<path d="M3.5 13.5l2.6-7.3a1.5 1.5 0 0 1 1.4-1h9a1.5 1.5 0 0 1 1.4 1l2.6 7.3V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5"/>',
  sparkles: '<path d="M11 3.5l1.8 5.2L18 10.5l-5.2 1.8L11 17.5l-1.8-5.2L4 10.5l5.2-1.8z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1 0 1.5-.7 1.5-1.4 0-1-.9-1.3-.9-2.2 0-.8.6-1.4 1.4-1.4h2A4.5 4.5 0 0 0 20.5 11 7.8 7.8 0 0 0 12 3.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.3" r="1"/><circle cx="14.5" cy="7.3" r="1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
  code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.6 4.5l-3.2 15"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  pane: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M14 4.5v15"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  pencil: '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
  sort: '<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5"/>',
  shuffle: '<path d="M3.5 7H7c4.5 0 5.5 10 10 10h3.5M17.5 14l3 3-3 3"/><path d="M3.5 17H7c1.6 0 2.7-1.3 3.6-3M13.4 10c.9-1.7 2-3 3.6-3h3.5M17.5 4l3 3-3 3"/>',
  broom: '<path d="M19.5 4.5l-6.5 6.5"/><path d="M10.5 9.5l4 4"/><path d="M10.5 9.5c-2 .2-4 1.4-5.5 3.3L3.5 15l5.5 5.5 2.2-1.5c1.9-1.5 3.1-3.5 3.3-5.5z"/><path d="M6.5 17.5l2-2"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5"/><path d="M4 4v4.5h4.5"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  heart: '<path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z"/>',
  rocket: '<path d="M12 15l-3-3c1.5-4.5 4.5-8 10-8.5-.5 5.5-4 8.5-8.5 10z"/><path d="M9 12H5.5L8 9h3.5M12 15v3.5l3-2.5v-3.5"/><path d="M6.5 16c-1.5.5-2.5 2-2.5 4 2 0 3.5-1 4-2.5"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-9 8.5"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14h10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  zoom: '<path d="M7 13.5V17h3.5M17 10.5V7h-3.5"/>',
  wmax: '<rect x="5.5" y="5.5" width="13" height="13" rx="1.2"/>',
  wrestore: '<rect x="5.5" y="8.5" width="10" height="10" rx="1.2"/><path d="M8.5 8.5V6.7a1.2 1.2 0 0 1 1.2-1.2h7.6a1.2 1.2 0 0 1 1.2 1.2v7.6a1.2 1.2 0 0 1-1.2 1.2h-1.8"/>',
  fsin: '<path d="M7 7h5.5L7 12.5zM17 17h-5.5l5.5-5.5z" fill="currentColor" stroke="none"/>',
  fsout: '<path d="M11.5 11.5H6l5.5-5.5zM12.5 12.5H18L12.5 18z" fill="currentColor" stroke="none"/>',
  details: '<path d="M3.5 6h17M3.5 10h17M3.5 14h17M3.5 18h17"/><path d="M9 4v16"/>',
  tiles: '<rect x="3.5" y="5" width="7.5" height="5.5" rx="1"/><rect x="13" y="5" width="7.5" height="5.5" rx="1"/><rect x="3.5" y="13.5" width="7.5" height="5.5" rx="1"/><rect x="13" y="13.5" width="7.5" height="5.5" rx="1"/>',
  content: '<rect x="3.5" y="4.5" width="5" height="5" rx="1"/><rect x="3.5" y="14.5" width="5" height="5" rx="1"/><path d="M11 6h9.5M11 8.5h6M11 16h9.5M11 18.5h6"/>',
  smallicons: '<rect x="3.5" y="5" width="3" height="3" rx=".6"/><rect x="3.5" y="10.5" width="3" height="3" rx=".6"/><rect x="3.5" y="16" width="3" height="3" rx=".6"/><path d="M9 6.5h4M9 12h4M9 17.5h4"/><rect x="14.5" y="5" width="3" height="3" rx=".6"/><path d="M19 6.5h1.5"/>',
  newplus: '<circle cx="12" cy="12" r="8.5" fill="currentColor" stroke="none"/><path d="M12 8v8M8 12h8" stroke="#fff"/>',
  whatsnew: '<path d="M4 18.5V7.5A2 2 0 0 1 6 5.5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
  person: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.5a7.5 7.5 0 1 0 10 0"/>',
  alert: '<path d="M12 4.2L21 19.5H3z"/><path d="M12 10v4.6M12 17.2v.2"/>',
  showapps: '<circle cx="6" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="6" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="6" cy="18" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="1.6" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="1.6" fill="currentColor" stroke="none"/>',
};
const ic = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const SYMBOLS = ['gamepad', 'wrench', 'flask', 'book', 'chart', 'hourglass', 'inbox', 'archive', 'sparkles', 'palette', 'globe', 'code', 'film', 'music', 'image', 'cpu', 'bolt', 'heart', 'star', 'rocket', 'terminal', 'doc', 'layers'];
const SWATCHES = ['', '#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#8e8e93'];

/* --------------------------------------------------------------- manifest */
const M = window.HTMLONLY_MANIFEST || {};
M.folders = Array.isArray(M.folders) ? M.folders : [];
M.pages = Array.isArray(M.pages) ? M.pages : [];
const SITE = Object.assign({ name: 'HTMLonly', tagline: 'Anything is possible in HTML.', repo: '' }, M.site || {});
const TAGS = [['red', 'Red', '#ff453a'], ['orange', 'Orange', '#ff9f0a'], ['yellow', 'Yellow', '#ffd60a'], ['green', 'Green', '#30d158'], ['blue', 'Blue', '#0a84ff'], ['purple', 'Purple', '#bf5af2'], ['gray', 'Gray', '#8e8e93']]
  .map(([id, n, c]) => ({ id, name: (SITE.tags && SITE.tags[id]) || n, c }));
const TAGC = Object.fromEntries(TAGS.map(t => [t.id, t.c]));
const tagName = id => (TAGS.find(t => t.id === id) || {}).name || id;
const WALLPAPERS = [['bloom', 'Bloom'], ['aurora', 'Aurora'], ['hills', 'Hills'], ['waves', 'Waves'], ['graphite', 'Graphite']];
const ACCENTS = [['blue', '#0a84ff'], ['purple', '#a550a7'], ['pink', '#f74f9e'], ['red', '#ff453a'], ['orange', '#f7821b'], ['yellow', '#e6a800'], ['green', '#34b553'], ['graphite', '#8c8c93']];

/* ------------------------------------------------------------ local store */
const KEY = 'htmlonly:v1';
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const store = (() => {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  s = record(s);
  s.edits = record(s.edits);
  for (const kind of ['f', 'p']) {
    const edits = s.edits[kind] = record(s.edits[kind]);
    for (const [id, edit] of Object.entries(edits)) {
      if (record(edit) !== edit) delete edits[id];
    }
  }
  s.recents = record(s.recents); s.prefs = record(s.prefs); s.wins = record(s.wins); s.files = record(s.files);
  return s;
})();
let saveTimer, savePending = false, saveWarned = false;
function saveNow() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(KEY, JSON.stringify(store)); savePending = saveWarned = false; return true; }
  catch (e) {
    if (!saveWarned) { saveWarned = true; setTimeout(() => toast('Your last change could not be saved: this browser’s storage is full or switched off.')); }
    return false;
  }
}
function persist() { savePending = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 120); }
const prefs = store.prefs = Object.assign({
  theme: 'auto', accent: 'blue', winAccent: '', ubuAccent: 'orange', wallpaper: 'bloom', skin: '', iconSize: 64, view: 'icons', arrange: 'none',
  sort: { key: 'manual', dir: 1 }, foldersFirst: true, sidebar: true, pathbar: true, statusbar: true, preview: true, pvW: 400, openIn: 'tab', disasters: true, views: {}, sbClosed: {},
}, store.prefs);
prefs.views = record(prefs.views);
prefs.sbClosed = record(prefs.sbClosed);
if (!prefs.sort || typeof prefs.sort.key !== 'string' || ![1, -1].includes(prefs.sort.dir)) {
  prefs.sort = { key: 'manual', dir: 1 };
}
if (!store.solo) { store.solo = 1; prefs.sidebar = false; }
// v2 sorting: one sort order shared by every view, manual (manifest) order by default
if (store.sortv !== 2) {
  store.sortv = 2;
  const a = prefs.arrange;
  if (a && a !== 'none' && a !== 'sorted') { prefs.sort = { key: a, dir: 1 }; prefs.arrange = 'sorted'; }
  else prefs.sort = { key: 'manual', dir: 1 };
  if (prefs.foldersFirst == null) prefs.foldersFirst = true;
}
// v3: the style follows the visitor's operating system until they pick one
if (store.v3 !== 1) { store.v3 = 1; if (!prefs.skinPicked) prefs.skin = ''; }
// the live preview pane is on for everyone after this update (it could be left switched off by older versions)
if (store.pv !== 1) { store.pv = 1; prefs.preview = true; if (prefs.view === 'columns' || prefs.view === 'gallery') prefs.view = 'icons'; }
const SKINS = [['mac', 'macOS'], ['win', 'Windows'], ['ubuntu', 'Ubuntu']];
const skinName = id => (SKINS.find(s => s[0] === id) || SKINS[0])[1];
const OS_NAME = { mac: 'macOS', win: 'Windows', ubuntu: 'Ubuntu' };
// words each system uses for the same thing
const LBL = {
  mac: { app: 'Finder', info: 'Get Info', trash: 'Trash', del: 'Move to Trash', putBack: 'Put Back', delNow: 'Delete Immediately…', empty: 'Empty Trash…', recents: 'Recents', newFolder: 'New Folder', ql: 'Quick Look', rename: 'Rename', sortBy: 'Sort By', view: 'View', all: 'All Pages', settings: 'Settings' },
  win: { app: 'File Explorer', info: 'Properties', trash: 'Recycle Bin', del: 'Delete', putBack: 'Restore', delNow: 'Delete permanently', empty: 'Empty Recycle Bin', recents: 'Recent', newFolder: 'New folder', ql: 'Preview', rename: 'Rename', sortBy: 'Sort by', view: 'View', all: 'All pages', settings: 'Options' },
  ubuntu: { app: 'Files', info: 'Properties', trash: 'Trash', del: 'Move to Trash', putBack: 'Restore From Trash', delNow: 'Delete Permanently…', empty: 'Empty Trash…', recents: 'Recent', newFolder: 'New Folder…', ql: 'Preview', rename: 'Rename…', sortBy: 'Sort', view: 'View', all: 'All Pages', settings: 'Preferences' },
};
const L = k => (LBL[skin()] || LBL.mac)[k] || LBL.mac[k];
// accents: macOS has its own list (data-accent); Windows and Ubuntu (Yaru) get theirs here
const WIN_ACCENTS = [['', 'Default blue', '#005fb8', '#60cdff'], ['teal', 'Teal', '#038387', '#48d1cc'], ['purple', 'Purple', '#744da9', '#b4a0ff'], ['red', 'Red', '#c42b1c', '#ff99a4'], ['orange', 'Orange', '#ca5010', '#fcb070'], ['green', 'Green', '#0f7b0f', '#6ccb5f'], ['slate', 'Slate', '#515c6b', '#a5b1c2']];
const UBU_ACCENTS = [['orange', 'Orange', '#e95420'], ['bark', 'Bark', '#787859'], ['sage', 'Sage', '#657b69'], ['olive', 'Olive', '#4b8501'], ['viridian', 'Viridian', '#03875b'], ['prussiangreen', 'Prussian green', '#308280'], ['blue', 'Blue', '#0073e5'], ['purple', 'Purple', '#7764d8'], ['magenta', 'Magenta', '#b34cb3'], ['red', 'Red', '#da3450']];
let POS = store.pos ? record(store.pos) : clone(M.layout || {});

/* --------------------------------------------------------------- database */
const db = { folders: new Map(), pages: new Map() };
const ORD = new Map(); // manual order: manifest order, then things made here
const mFolderIdx = new Map(M.folders.map((f, i) => [f && f.id, i]));
const mPageById = new Map();
M.pages.forEach((p, i) => { if (p && (p.id || p.file)) mPageById.set(p.id || p.file, { p, i }); });
const strip = o => { const r = Object.assign({}, o); delete r._new; delete r._gone; return r; };

function rebuild() {
  db.folders.clear(); db.pages.clear();
  db.folders.set(ROOT, { kind: 'folder', id: ROOT, name: SITE.name, parent: null });
  for (const f of M.folders) {
    if (!f || !f.id || f.id === ROOT || db.folders.has(f.id)) continue;
    db.folders.set(f.id, Object.assign({ kind: 'folder', parent: ROOT }, f, { kind: 'folder' }));
  }
  for (const [id, e] of Object.entries(store.edits.f)) {
    if (id === ROOT) continue;
    if (e._gone) { db.folders.delete(id); continue; }
    const cur = db.folders.get(id);
    if (cur) Object.assign(cur, strip(e));
    else if (e._new) db.folders.set(id, Object.assign({ kind: 'folder', parent: ROOT }, strip(e), { id, kind: 'folder' }));
  }
  const ignore = new Set(M.ignore || []);
  for (const p of M.pages) {
    if (!p) continue;
    const id = p.id || p.file;
    if (!id || ignore.has(id) || db.pages.has(id)) continue;
    db.pages.set(id, Object.assign({ kind: 'page', folder: ROOT, tags: [] }, p, { id, kind: 'page' }));
  }
  for (const [id, f] of Object.entries(store.files)) {
    if (!f || db.pages.has(id)) continue;
    db.pages.set(id, { kind: 'page', id, local: true, title: f.name, file: f.url || f.name, folder: f.folder || ROOT, tags: [], size: f.size || 0, modified: f.modified, created: f.created });
  }
  for (const [id, e] of Object.entries(store.edits.p)) {
    if (e._gone) { db.pages.delete(id); continue; }
    const cur = db.pages.get(id);
    if (cur) Object.assign(cur, strip(e));
  }
  // repair: missing parents and cycles fall back to the root
  for (const f of db.folders.values()) {
    if (f.id === ROOT) continue;
    if (!db.folders.has(f.parent)) f.parent = ROOT;
    const seen = new Set([f.id]); let p = f.parent;
    while (p && p !== ROOT) {
      if (seen.has(p)) { f.parent = ROOT; break; }
      seen.add(p); p = (db.folders.get(p) || {}).parent;
    }
  }
  for (const p of db.pages.values()) {
    if (!db.folders.has(p.folder)) p.folder = ROOT;
    if (!Array.isArray(p.tags)) p.tags = [];
  }
  for (const f of db.folders.values()) if (!Array.isArray(f.tags)) f.tags = [];
  ORD.clear(); let n = 0;
  for (const f of db.folders.values()) ORD.set('f:' + f.id, n++);
  for (const p of db.pages.values()) ORD.set('p:' + p.id, n++);
  searchIdx.clear();
}

const kf = id => 'f:' + id;
const kp = id => 'p:' + id;
const keyOf = it => (it.kind === 'folder' ? 'f:' : 'p:') + it.id;
const byKey = k => !k ? null : k[0] === 'f' ? db.folders.get(k.slice(2)) : db.pages.get(k.slice(2));
const nameOf = it => it.kind === 'folder' ? it.name : (it.title || it.file);
const parentOf = it => it.kind === 'folder' ? it.parent : it.folder;
// a page whose file is a web address is a link, wherever it came from
const linkOf = p => p && p.kind === 'page' && /^https?:\/\//i.test(p.file) ? p.file : '';
const hrefOf = p => linkOf(p) ? p.file : p.local ? localUrl(p) : /^[a-z][a-z0-9+.-]*:/i.test(p.file) ? p.file : p.file.split('/').map(encodeURIComponent).join('/');
const absUrl = h => new URL(h, location.href).href;

function ancestors(fid) {
  const out = [], seen = new Set();
  let f = db.folders.get(fid);
  while (f && !seen.has(f.id)) { out.unshift(f); seen.add(f.id); f = f.parent ? db.folders.get(f.parent) : null; }
  return out;
}
function isInside(fid, ancestorId) {
  const seen = new Set();
  let f = db.folders.get(fid);
  while (f && !seen.has(f.id)) { if (f.id === ancestorId) return true; seen.add(f.id); f = db.folders.get(f.parent); }
  return false;
}
function isTrashedDeep(it) {
  if (!it) return false;
  if (it.trashed) return true;
  let fid = parentOf(it); const seen = new Set();
  while (fid && !seen.has(fid)) {
    seen.add(fid);
    const f = db.folders.get(fid);
    if (!f) break;
    if (f.trashed) return true;
    fid = f.parent;
  }
  return false;
}
function children(fid) {
  const out = [];
  for (const f of db.folders.values()) if (f.parent === fid && f.id !== ROOT && !f.trashed) out.push(f);
  for (const p of db.pages.values()) if (p.folder === fid && !p.trashed) out.push(p);
  return out;
}
function descendants(fid) {
  const out = [];
  for (const c of children(fid)) { out.push(c); if (c.kind === 'folder') out.push(...descendants(c.id)); }
  return out;
}
const pathName = fid => ancestors(fid).map(f => f.name).join(' › ');
const livePages = () => [...db.pages.values()].filter(p => !isTrashedDeep(p));
const liveFolders = () => [...db.folders.values()].filter(f => f.id !== ROOT && !isTrashedDeep(f));
function trashList() {
  const out = [];
  for (const f of db.folders.values()) if (f.trashed && !isTrashedDeep(db.folders.get(f.parent))) out.push(f);
  for (const p of db.pages.values()) if (p.trashed && !isTrashedDeep(db.folders.get(p.folder))) out.push(p);
  return out;
}
function recentPages(n) {
  return Object.entries(store.recents).sort((a, b) => b[1] - a[1])
    .map(([id]) => db.pages.get(id)).filter(p => p && !isTrashedDeep(p)).slice(0, n);
}

/* ------------------------------------------------------------- formatting */
function fmtSize(b) {
  if (b == null || isNaN(b)) return '--';
  if (b < 1000) return b + ' bytes';
  if (b < 1e6) return (b / 1e3).toFixed(b < 1e4 ? 1 : 0) + ' KB';
  if (b < 1e9) return (b / 1e6).toFixed(1) + ' MB';
  return (b / 1e9).toFixed(2) + ' GB';
}
function fmtDate(v) {
  if (!v) return '--';
  const d = new Date(v); if (isNaN(d)) return '--';
  const now = new Date(), y = new Date(); y.setDate(now.getDate() - 1);
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return 'Today at ' + t;
  if (d.toDateString() === y.toDateString()) return 'Yesterday at ' + t;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + t;
}
function tsOf(it) {
  if (it.kind === 'page') return Date.parse(it.modified || 0) || 0;
  let m = Date.parse(it.modified || 0) || 0;
  for (const c of descendants(it.id)) if (c.kind === 'page') m = Math.max(m, Date.parse(c.modified || 0) || 0);
  return m;
}
// file types: only HTML is a page; everything else is listed, and opening it ends badly
const FTYPES = [ // id, extensions, mac/ubuntu word, Windows word, colour, emblem
  ['image', /^(png|jpe?g|gif|webp|svg|bmp|ico|avif|heic|tiff?)$/, 'image', 'File', '#26a69a', 'image'],
  ['video', /^(mp4|webm|mov|mkv|avi|m4v|ogv)$/, 'video', 'File', '#8e5cf7', 'film'],
  ['audio', /^(mp3|wav|ogg|flac|m4a|aac|opus)$/, 'audio', 'File', '#ff375f', 'music'],
  ['pdf', /^pdf$/, 'document', 'Document', '#e5352b', 'book'],
  ['code', /^(py|js|mjs|cjs|ts|tsx|jsx|css|scss|c|h|cpp|java|rb|go|rs|sh|php|swift|kt|lua|sql)$/, 'source', 'File', '#5e5ce6', 'code'],
  ['text', /^(txt|md|markdown|log|csv|tsv|json|xml|ya?ml|ini|toml|rtf)$/, 'document', 'File', '#8e8e93', 'doc'],
  ['archive', /^(zip|rar|7z|tar|gz|tgz|bz2|xz)$/, 'archive', 'File', '#a2845e', 'archive'],
];
const KIND_NAMES = { py: 'Python script', js: 'JavaScript', ts: 'TypeScript', css: 'CSS stylesheet', md: 'Markdown document', json: 'JSON document', csv: 'CSV document', txt: 'Plain text', pdf: 'PDF document', svg: 'SVG image', mp4: 'MPEG-4 movie', mov: 'QuickTime movie', mp3: 'MP3 audio', zip: 'ZIP archive' };
// what the bytes say beats a wrong extension (a PNG called notes.txt is still a PNG)
const localExt = f => (f.sn && V.realType(f.name, { ext: f.sn[0], binary: f.sn[1] })) || V.extOf(f.name);
function extOf(it) {
  if (!it || it.kind !== 'page') return '';
  if (it.local && store.files[it.id]) return linkOf(it) ? '' : localExt(store.files[it.id]);
  if (!it.local && /^[a-z][a-z0-9+.-]*:/i.test(it.file)) return 'html';
  const base = String(it.local ? it.title || '' : it.file || '').split(/[?#]/)[0].split('/').pop();
  const m = /\.([a-z0-9]{1,10})$/i.exec(base);
  return m ? m[1].toLowerCase() : it.local ? '' : 'html';
}
const isHTML = it => !!it && it.kind === 'page' && !linkOf(it) && /^html?$/.test(extOf(it));
const ftype = it => { const e = extOf(it); return FTYPES.find(t => t[1].test(e)) || null; };
const kindOf = it => {
  const w = skin() === 'win';
  if (it.kind === 'folder') return w ? 'File folder' : 'Folder';
  if (linkOf(it)) return w ? 'Internet Shortcut' : 'Web Link';
  if (isHTML(it)) return w ? 'HTML Document' : 'HTML document';
  const e = extOf(it), t = ftype(it);
  if (!e) return w ? 'File' : 'Document';
  if (w) return e === 'txt' ? 'Text Document' : `${e.toUpperCase()} ${t ? t[3] : 'File'}`;
  return KIND_NAMES[e] || `${e.toUpperCase()} ${t ? t[2] : 'file'}`;
};
const LOCAL_URLS = new Map();
function blobOf(id) {
  const f = store.files[id]; if (!f) return null;
  const type = V.mimeOf(localExt(f)), r = f.blob && V.mem.get(id);
  if (f.blob) return r ? r.blob.slice(0, r.blob.size, type) : null;
  return new Blob([f.content || ''], { type });
}
function localUrl(p) {
  const f = store.files[p.id]; if (!f) return 'about:blank';
  const c = LOCAL_URLS.get(p.id);
  if (c && c.m === f.modified && c.n === f.name) return c.u;
  const b = blobOf(p.id); if (!b) return 'about:blank';
  if (c) URL.revokeObjectURL(c.u);
  const u = URL.createObjectURL(b);
  LOCAL_URLS.set(p.id, { m: f.modified, n: f.name, u });
  return u;
}
const THUMB_URLS = new Map();
function localThumb(p) {
  const r = p.local && V.mem.get(p.id); if (!r || !r.thumb) return '';
  if (!THUMB_URLS.has(p.id)) THUMB_URLS.set(p.id, URL.createObjectURL(r.thumb));
  return THUMB_URLS.get(p.id);
}
async function textOf(it, max = 2e6) {
  if (it.local) { const b = blobOf(it.id); if (!b) throw new Error('gone'); return b.slice(0, max).text(); }
  const r = await fetch(hrefOf(it)); if (!r.ok) throw new Error(r.status);
  return (await r.blob()).slice(0, max).text();
}
const FAV_BAD = new Set(); // sites without a favicon.ico
function colorFor(id) {
  const pal = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#ff453a'];
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pal[h % pal.length];
}
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const trunc = (s, n = 28) => s.length > n ? s.slice(0, n - 1) + '…' : s;

/* ---------------------------------------------------------------- icons */
const fsz = size => typeof size === 'number' ? size + 'px' : size;
const FOLDER_GUESS = [
  [/game|play|arcade|fun|puzzle/i, 'gamepad'], [/util|tool|kit|helper|app/i, 'wrench'], [/cine|film|movie|video|anim|motion|reel/i, 'film'],
  [/music|audio|sound|song|beat/i, 'music'], [/index|archive|catalog|data|chart|stat|report|list/i, 'chart'], [/learn|study|book|doc|note|guide|edu|course|read/i, 'book'],
  [/experiment|lab|test|beta|proto|sandbox/i, 'flask'], [/temp|tmp|draft|wip|scratch|later/i, 'hourglass'], [/inbox|incoming|new|unsorted/i, 'inbox'],
  [/classic|retro|old|legacy|vintage|best|fav|star|top|hall/i, 'star'], [/art|design|paint|draw|colou?r|creative/i, 'palette'], [/web|site|net|online|link/i, 'globe'],
  [/code|dev|script|hack|program/i, 'code'], [/\bai\b|\bml\b|bot|brain|smart|gpt|llm/i, 'sparkles'], [/image|photo|pic|gallery|img/i, 'image'],
  [/rocket|launch|space|ship/i, 'rocket'], [/love|heart|like/i, 'heart'], [/fast|speed|power|energy|bolt/i, 'bolt'], [/\bos\b|system|cpu|hardware|computer/i, 'cpu'],
];
const folderSym = f => f.id === ROOT ? 'home' : (f.icon && ICONS[f.icon] ? f.icon : ((FOLDER_GUESS.find(([re]) => re.test(f.name || '')) || [])[1] || ''));
function folderIcon(f, size) {
  const emb = folderSym(f);
  return `<span class="fi${f.id === ROOT ? ' home' : ''}" style="font-size:${fsz(size)};${f.color ? '--fc:' + esc(f.color) : ''}"><b>${emb && ICONS[emb] ? ic(emb) : ''}</b></span>`;
}
function pageIcon(p, size, o = {}) {
  const px = typeof size === 'number' ? size : 52;
  const link = linkOf(p);
  if (link) {
    let origin = ''; try { origin = new URL(link).origin; } catch (e) {}
    const fav = origin && !FAV_BAD.has(origin) ? `<img class="fav" src="${esc(origin)}/favicon.ico" data-fav="${esc(origin)}" alt="" loading="lazy" draggable="false" referrerpolicy="no-referrer">` : '';
    return `<span class="di nh lk${px < 30 ? ' sm' : ''}" style="font-size:${fsz(size)};--dc:${esc(p.color || colorFor(origin))}"><i></i><em>${ic('globe')}</em>${fav}${px >= 44 ? '<u>LINK</u>' : ''}</span>`;
  }
  if (!isHTML(p)) {
    const t = ftype(p), e = extOf(p);
    const lt = !o.noThumb && px >= 40 && localThumb(p);
    if (lt) return `<span class="ti fimg${t && t[0] === 'video' ? ' fvid' : ''}" style="font-size:${fsz(size)}"><img src="${esc(lt)}" alt="" draggable="false"></span>`;
    if (t && t[0] === 'image' && !p.local && !o.noThumb && px >= 40 && !p._badThumb) return `<span class="ti fimg" style="font-size:${fsz(size)}"><img src="${esc(hrefOf(p))}" alt="" loading="lazy" draggable="false"></span>`;
    const sm = px < 30;
    return `<span class="di nh${sm ? ' sm' : ''}" style="font-size:${fsz(size)};--dc:${t ? t[4] : '#8e8e93'}"><i></i><em>${!sm ? ic(t ? t[5] : 'doc') : ''}</em>${px >= 44 ? `<u>${esc((e || 'file').toUpperCase().slice(0, 5))}</u>` : ''}</span>`;
  }
  if (p.thumb && !p._badThumb && !o.noThumb && px >= 40) {
    return `<span class="ti" style="font-size:${fsz(size)}"><img src="${esc(p.thumb)}" alt="" loading="lazy" draggable="false" data-thumb="${esc(p.id)}"></span>`;
  }
  const sm = px < 30;
  return `<span class="di${sm ? ' sm' : ''}" style="font-size:${fsz(size)};--dc:${esc(p.color || colorFor(p.id))}"><i></i><em>${!sm && p.icon ? `<s>${esc(p.icon)}</s>` : ''}</em>${px >= 44 ? '<u>HTML</u>' : ''}</span>`;
}
const iconFor = (it, size, o) => it.kind === 'folder' ? folderIcon(it, size) : pageIcon(it, size, o);
const tagDots = tags => tags && tags.length ? `<span class="tds">${tags.filter(t => TAGC[t]).map(t => `<i style="background:${TAGC[t]}" title="${esc(tagName(t))}"></i>`).join('')}</span>` : '';
function trashSVG(full) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="tbg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".94"/><stop offset="1" stop-color="#d3d8e0" stop-opacity=".9"/></linearGradient></defs>${full ? '<path d="M17 15c1-6 7-9 11-6 2-5 10-5 12 0 4-2 9 1 8 6z" fill="#fff" stroke="rgba(0,0,0,.2)"/><path d="M23 13l5-3M37 9l3 4" stroke="rgba(0,0,0,.15)" fill="none"/>' : ''}<path d="M13 16h38l-3.6 41.2A4 4 0 0 1 43.4 61H20.6a4 4 0 0 1-4-3.8z" fill="url(#tbg)" stroke="rgba(0,0,0,.22)"/><path d="M23 23l1.4 31M32 23v31M41 23l-1.4 31" stroke="rgba(0,0,0,.16)" stroke-width="2" stroke-linecap="round" fill="none"/><rect x="10" y="12" width="44" height="6" rx="3" fill="#f3f4f6" stroke="rgba(0,0,0,.24)"/></svg>`;
}
// a broken thumbnail falls back to the document icon
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.fav) { FAV_BAD.add(img.dataset.fav); img.remove(); return; }
  if (!img.dataset.thumb) return;
  const p = db.pages.get(img.dataset.thumb); if (!p) return;
  p._badThumb = true;
  const box = img.closest('.ti'); if (!box) return;
  box.replaceWith(elFrom(pageIcon(p, box.style.fontSize || 64)));
}, true);

/* -------------------------------------------------------- edits and undo */
const undos = [];
let baseline = '', dirty = false;
const shot = label => ({ label, edits: clone(store.edits), pos: clone(POS), files: clone(store.files) });
function snap(label, s = shot(label)) { undos.push(s); if (undos.length > 60) undos.shift(); }
function undo() {
  const u = undos.pop();
  if (!u) { toast('Nothing to undo'); return; }
  const now = store.files;
  store.edits = u.edits; POS = store.pos = u.pos; store.files = u.files;
  for (const [id, f] of Object.entries(store.files)) {
    const g = now[id];
    if (g) { // undoing a move or a rename must not throw away text typed since
      for (const k of ['content', 'blob', 'size', 'modified', 'sn', 'tpl']) { if (g[k] === undefined) delete f[k]; else f[k] = g[k]; }
    } else if (f.blob && V.mem.has(id)) { const r = V.mem.get(id); V.put(id, r.blob, r.thumb).catch(() => {}); } // another tab may have swept it up
  }
  rebuild(); persist(); markDirty(); render(); renderDock(); renderWidgets();
  toast(`Undid ${u.label}`);
}
function editFolder(id, patch) {
  const e = store.edits.f[id] || (store.edits.f[id] = {});
  Object.assign(e, patch);
  const f = db.folders.get(id); if (f) Object.assign(f, patch);
  persist(); markDirty();
}
function editPage(id, patch) {
  const e = store.edits.p[id] || (store.edits.p[id] = {});
  Object.assign(e, patch);
  const p = db.pages.get(id); if (p) Object.assign(p, patch);
  persist(); markDirty();
}
function savePos() { store.pos = POS; persist(); markDirty(); }

function exportManifest() {
  const fOrder = (a, b) => (mFolderIdx.has(a.id) ? mFolderIdx.get(a.id) : 1e6) - (mFolderIdx.has(b.id) ? mFolderIdx.get(b.id) : 1e6) || a.name.localeCompare(b.name);
  const folders = [];
  const walk = fid => {
    [...db.folders.values()].filter(f => f.parent === fid && f.id !== ROOT).sort(fOrder).forEach(f => {
      const o = { id: f.id, name: f.name };
      if (f.parent !== ROOT) o.parent = f.parent;
      if (f.icon) o.icon = f.icon;
      if (f.color) o.color = f.color;
      if (f.tags && f.tags.length) o.tags = f.tags;
      if (f.view) o.view = f.view;
      if (f.description) o.description = f.description;
      if (f.trashed) o.trashed = true;
      folders.push(o); walk(f.id);
    });
  };
  walk(ROOT);
  const pIdx = p => mPageById.has(p.id) ? mPageById.get(p.id).i : 1e6;
  const pages = [...db.pages.values()].filter(p => !p.local || linkOf(p)).sort((a, b) => pIdx(a) - pIdx(b) || nameOf(a).localeCompare(nameOf(b))).map(p => {
    const o = { file: p.file, title: p.title || p.file };
    if (p.id !== p.file) o.id = p.id;
    if (p.folder !== ROOT) o.folder = p.folder;
    for (const k of ['icon', 'color', 'tags', 'description', 'thumb', 'size', 'modified']) {
      const v = p[k];
      if (v == null || v === '' || (k === 'size' && linkOf(p)) || (Array.isArray(v) && !v.length && k !== 'tags')) continue;
      o[k] = v;
    }
    if (p.trashed) o.trashed = true;
    return o;
  });
  const layout = {};
  for (const [fid, m] of Object.entries(POS)) {
    if (!db.folders.has(fid) || !m) continue;
    const ent = Object.entries(m).filter(([k]) => { const it = byKey(k); return it && parentOf(it) === fid; });
    if (ent.length) layout[fid] = Object.fromEntries(ent.map(([k, p]) => [k, { x: round2(p.x), y: round2(p.y) }]));
  }
  const gone = Object.entries(store.edits.p).filter(([, e]) => e._gone).map(([id]) => mPageById.has(id) ? mPageById.get(id).p.file : id);
  const ignore = [...new Set([...(M.ignore || []), ...gone])];
  return { site: M.site || { name: SITE.name }, folders, pages, layout, ignore };
}
function computeBaseline() {
  const e = store.edits, p = POS, fl = store.files;
  store.edits = { f: {}, p: {} }; POS = clone(M.layout || {}); store.files = {};
  rebuild();
  const b = JSON.stringify(exportManifest());
  store.edits = e; POS = p; store.files = fl;
  rebuild();
  return b;
}
function markDirty() {
  const d = JSON.stringify(exportManifest()) !== baseline;
  if (d !== dirty) { dirty = d; if (F.win) renderStatus(); }
}
function manifestText() {
  return '/*\n * HTMLonly manifest: every page on the site and how it is organised.\n *\n' +
    ' * Three ways to change it:\n *   1. Edit this file by hand (it is plain JSON after the "=").\n' +
    ' *   2. Run `python3 scripts/sync.py`. New .html files land in "Inbox".\n' +
    ' *   3. Rearrange things in the Finder UI, then Export manifest.js (status bar,\n' +
    ' *      Settings, or ⌘K → "Export") and commit the downloaded file.\n */\n' +
    'window.HTMLONLY_MANIFEST = ' + JSON.stringify(exportManifest(), null, 2) + ';\n';
}
function exportFile() {
  const blob = new Blob([manifestText()], { type: 'text/javascript' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'manifest.js';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('manifest.js downloaded. Replace the one in your repo and commit it.');
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select(); try { document.execCommand('copy'); } catch (er) {} t.remove();
  }
  if (msg) toast(msg);
}
async function resetLocal() {
  const ok = await macAlert({ title: 'Discard local changes?', text: 'Folders, names, tags, trash and icon positions go back to the published version. Settings, and files and links you added, are kept.', ok: 'Discard', danger: true });
  if (!ok) return;
  snap('Discard Changes');
  store.edits = { f: {}, p: {} }; POS = store.pos = clone(M.layout || {});
  rebuild(); persist(); markDirty();
  go({ t: 'folder', id: ROOT }, { push: false, force: true });
  renderDock(); renderWidgets();
  toast('Local changes discarded', { undo: true });
}

/* -------------------------------------------------------------- mutations */
function uid(base) {
  const s = String(base).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'folder';
  let id = s, n = 2;
  while (db.folders.has(id) || store.edits.f[id]) id = `${s}-${n++}`;
  return id;
}
function newFolder(parent, name) {
  parent = parent || (cur.t === 'folder' ? cur.id : null);
  if (!parent) { toast('New folders can only be made inside a folder'); return null; }
  snap('New Folder');
  const names = new Set(children(parent).filter(c => c.kind === 'folder').map(c => c.name.toLowerCase()));
  let nm = name || 'untitled folder', n = 2;
  if (!name) while (names.has(nm)) nm = `untitled folder ${n++}`;
  const id = uid(nm === 'untitled folder' ? 'folder' : nm);
  store.edits.f[id] = { _new: true, id, name: nm, parent };
  db.folders.set(id, { kind: 'folder', id, name: nm, parent, tags: [] });
  persist(); markDirty();
  if (name) return id;
  if (cur.t === 'folder' && cur.id === parent) {
    sel.clear(); sel.add(kf(id)); focusKey = anchorKey = kf(id);
    render();
    const n2 = F.content.querySelector(`[data-key="${cssq(kf(id))}"]`);
    if (n2) { n2.classList.add('new'); n2.scrollIntoView({ block: 'nearest' }); }
    setTimeout(() => startRename(kf(id)), 60);
  } else render();
  return id;
}
function moveItems(keys, fid, at) {
  const target = db.folders.get(fid); if (!target) return;
  snap('Move');
  let moved = 0, firstName = '';
  keys.forEach((k, i) => {
    const it = byKey(k); if (!it || it.id === ROOT) return;
    const from = parentOf(it);
    if (it.kind === 'folder') {
      if (isInside(fid, it.id)) { toast(`“${it.name}” can’t be moved into itself`); return; }
      if (from === fid && !it.trashed) return;
      editFolder(it.id, { parent: fid, trashed: false });
    } else {
      if (from === fid && !it.trashed) return;
      editPage(it.id, { folder: fid, trashed: false });
    }
    if (POS[from]) delete POS[from][k];
    if (at) { (POS[fid] = POS[fid] || {})[k] = { x: round2(at.x + i), y: round2(at.y) }; }
    else if (POS[fid]) delete POS[fid][k];
    moved++; if (!firstName) firstName = nameOf(it);
  });
  if (!moved) { undos.pop(); return; }
  savePos();
  sel.clear();
  toast(`Moved ${moved === 1 ? `“${trunc(firstName)}”` : moved + ' items'} to “${trunc(target.name)}”`, { undo: true });
  render(); renderDock();
}
function trashItems(keys) {
  keys = keys.filter(k => { const it = byKey(k); return it && it.id !== ROOT && !it.trashed; });
  if (!keys.length) return;
  snap('Move to Trash');
  keys.forEach(k => { const it = byKey(k); if (it.kind === 'folder') editFolder(it.id, { trashed: true }); else editPage(it.id, { trashed: true }); });
  sel.clear();
  toast(`Moved ${keys.length === 1 ? `“${trunc(nameOf(byKey(keys[0])))}”` : keys.length + ' items'} to the Trash`, { undo: true });
  render(); renderDock(); renderWidgets();
  bounceDock('trash');
}
function putBack(keys) {
  snap('Put Back');
  keys.forEach(k => { const it = byKey(k); if (!it) return; if (it.kind === 'folder') editFolder(it.id, { trashed: false }); else editPage(it.id, { trashed: false }); });
  sel.clear();
  toast(`Put back ${count(keys.length, 'item')}`, { undo: true });
  render(); renderDock(); renderWidgets();
}
function goneItems(keys) {
  keys.forEach(k => {
    const it = byKey(k); if (!it) return;
    if (it.kind === 'folder') {
      for (const d of descendants(it.id)) goneItems([keyOf(d)]);
      for (const f of db.folders.values()) if (f.parent === it.id && f.trashed) goneItems([keyOf(f)]);
      for (const p of db.pages.values()) if (p.folder === it.id) goneItems([keyOf(p)]);
      if (store.edits.f[it.id] && store.edits.f[it.id]._new) delete store.edits.f[it.id];
      else store.edits.f[it.id] = { _gone: true };
      db.folders.delete(it.id); delete POS[it.id];
    } else if (it.local) {
      delete store.files[it.id]; delete store.edits.p[it.id];
      db.pages.delete(it.id);
    } else {
      store.edits.p[it.id] = { _gone: true };
      db.pages.delete(it.id);
    }
  });
}
async function deleteForever(keys) {
  const n = keys.length;
  const ok = await macAlert({ title: n === 1 ? `Delete “${trunc(nameOf(byKey(keys[0])), 40)}” immediately?` : `Delete ${n} items immediately?`, text: keys.every(k => (byKey(k) || {}).local) ? 'The only copy is in this browser. You can undo until you close the page.' : 'They disappear from the site listing. Files stay in your repository; the export adds them to the ignore list.', ok: 'Delete', danger: true });
  if (!ok) return;
  snap('Delete');
  goneItems(keys);
  persist(); savePos(); sel.clear();
  render(); renderDock(); renderWidgets();
  toast(`Deleted ${count(n, 'item')}`, { undo: true });
}
async function emptyTrash() {
  const t = trashList();
  if (!t.length) { toast('The Trash is already empty'); return; }
  const ok = await macAlert({ title: `Permanently erase ${count(t.length, 'item')} in the Trash?`, text: 'They leave the site listing. You can undo with ⌘Z for now.', ok: 'Empty Trash', danger: true });
  if (!ok) return;
  snap('Empty Trash');
  goneItems(t.map(keyOf));
  persist(); savePos(); sel.clear();
  render(); renderDock(); renderWidgets();
}
function toggleTag(keys, tag) {
  const items = keys.map(byKey).filter(it => it && it.id !== ROOT);
  if (!items.length) return;
  snap('Tag');
  const all = items.every(it => (it.tags || []).includes(tag));
  items.forEach(it => {
    const tags = (it.tags || []).filter(t => t !== tag);
    if (!all) tags.push(tag);
    if (it.kind === 'folder') editFolder(it.id, { tags }); else editPage(it.id, { tags });
  });
  render();
}
function tagState(keys) {
  const items = keys.map(byKey).filter(Boolean), st = {};
  for (const t of TAGS) {
    const n = items.filter(it => (it.tags || []).includes(t.id)).length;
    st[t.id] = n && n === items.length ? 'has' : n ? 'some' : '';
  }
  return st;
}
function renameItem(k, v) {
  const it = byKey(k); if (!it || it.id === ROOT) return;
  v = String(v || '').trim();
  if (!v || v === nameOf(it)) return;
  snap('Rename');
  const f = it.local && store.files[it.id];
  if (f) {
    const url = V.parseLink(v);
    if (url && !f.url && (f.blob || (f.content && !f.tpl))) { undos.pop(); toast('This file has contents, so it can’t turn into a link. Make a new one with that name instead.'); return; }
    if (url) { f.url = url; f.size = 0; delete f.content; delete f.tpl; }
    f.name = v; f.modified = new Date().toISOString();
    ppKey = undefined; rebuild(); persist(); markDirty();
    if (!f.url) offerLink(it.id);
    return;
  }
  if (it.kind === 'folder') editFolder(it.id, { name: v }); else editPage(it.id, { title: v });
}
function touchRecent(id) {
  store.recents[id] = Date.now();
  const ent = Object.entries(store.recents).sort((a, b) => b[1] - a[1]);
  if (ent.length > 50) store.recents = Object.fromEntries(ent.slice(0, 50));
  persist(); renderDock(); renderWidgets();
  if (cur.t === 'recents') renderContent();
}

/* ---------------------------------------------------------- finder state */
let cur = { t: 'folder', id: ROOT };
let hIdx = 0, hMax = 0;
const sel = new Set();
let anchorKey = null, focusKey = null;
let order = [];
let searchOrigin = null;
let lastLayout = null;
const expanded = new Set();
const F = {};

const locKey = l => l.t === 'folder' ? 'f/' + l.id : l.t === 'tag' ? 'tag/' + l.id : l.t;
const sameLoc = (a, b) => !!a && !!b && locKey(a) === locKey(b) && (a.t !== 'search' || (a.q === b.q && a.scope === b.scope));
function locTitle(l) {
  switch (l.t) {
    case 'folder': return (db.folders.get(l.id) || {}).name || SITE.name;
    case 'recents': return L('recents');
    case 'all': return L('all');
    case 'trash': return L('trash');
    case 'tag': return tagName(l.id);
    case 'search': return `Searching “${l.q.trim()}”`;
  }
  return SITE.name;
}
function locToHash(l) {
  switch (l.t) {
    case 'folder': return l.id === ROOT ? '#/' : '#/f/' + encodeURIComponent(l.id);
    case 'tag': return '#/tag/' + l.id;
    case 'search': return '#/search/' + encodeURIComponent(l.q);
    default: return '#/' + l.t;
  }
}
function hashToLoc(h) {
  const parts = String(h || '').replace(/^#\/?/, '').split('/');
  const dec = s => { try { return decodeURIComponent(s || ''); } catch (e) { return s || ''; } };
  switch (parts[0]) {
    case '': return { t: 'folder', id: ROOT };
    case 'f': return db.folders.has(dec(parts[1])) ? { t: 'folder', id: dec(parts[1]) } : null;
    case 'recents': case 'all': case 'trash': return { t: parts[0] };
    case 'tag': return TAGC[parts[1]] ? { t: 'tag', id: parts[1] } : null;
    case 'search': { const q = dec(parts.slice(1).join('/')); return q.trim() ? { t: 'search', q, scope: null } : null; }
  }
  return null;
}
// views each system offers; Windows also has icon sizes, List, Tiles and Content
const VIEWS_OK = { mac: ['icons', 'list', 'columns', 'gallery'], win: ['icons', 'list', 'compact', 'wlist', 'tiles', 'content'], ubuntu: ['icons', 'list'] };
const VIEW_FALLBACK = { columns: 'list', gallery: 'icons', compact: 'icons', wlist: 'list', tiles: 'icons', content: 'list' };
function getView() {
  let v = prefs.views[locKey(cur)] || (cur.t === 'folder' && (db.folders.get(cur.id) || {}).view) || prefs.view || 'icons';
  const ok = VIEWS_OK[skin()] || VIEWS_OK.mac;
  if (!ok.includes(v)) v = ok.includes(VIEW_FALLBACK[v]) ? VIEW_FALLBACK[v] : 'icons';
  if (isM() && v === 'columns') v = 'list';
  return v;
}
function setView(v) {
  prefs.views[locKey(cur)] = v; prefs.view = v; persist();
  F.content.scrollTop = 0; F.content.scrollLeft = 0;
  render();
}
const isFree = () => getView() === 'icons' && cur.t === 'folder' && prefs.arrange === 'none' && !isM() && skin() === 'mac';

const cmpName = (a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: 'base' });
const ordOf = it => { const o = ORD.get(keyOf(it)); return o == null ? 1e9 : o; };
const byOrd = (a, b) => ordOf(a) - ordOf(b);
const sizeOf = it => it.kind === 'page' ? it.size || 0 : descendants(it.id).reduce((a, c) => a + (c.kind === 'page' ? c.size || 0 : 0), 0);
const kindRank = it => it.kind === 'folder' ? 0 : linkOf(it) ? 2 : 1;
const tagRank = it => { const r = (it.tags || []).map(t => TAGS.findIndex(x => x.id === t)).filter(i => i >= 0); return r.length ? Math.min(...r) : 99; };
const SORTS = [['manual', 'Manual'], ['name', 'Name'], ['kind', 'Kind'], ['date', 'Date Modified'], ['size', 'Size'], ['tags', 'Tags']];
const SORT_DIR = { manual: ['As Arranged', 'Reversed'], name: ['A to Z', 'Z to A'], kind: ['Folders First', 'Pages First'], date: ['Newest First', 'Oldest First'], size: ['Largest First', 'Smallest First'], tags: ['Tag Order', 'Reversed'] };
const sortLabel = () => { const s = prefs.sort; return (SORTS.find(x => x[0] === s.key) || SORTS[0])[1] + ', ' + (SORT_DIR[s.key] || SORT_DIR.name)[s.dir > 0 ? 0 : 1]; };
function sorter(key, dir = 1, ff = prefs.foldersFirst) {
  return (a, b) => {
    if (ff && a.kind !== b.kind && key !== 'kind') return a.kind === 'folder' ? -1 : 1;
    let r;
    switch (key) {
      case 'name': r = cmpName(a, b); break;
      case 'kind': r = kindRank(a) - kindRank(b) || byOrd(a, b); break;
      case 'date': r = tsOf(b) - tsOf(a) || cmpName(a, b); break;
      case 'size': r = sizeOf(b) - sizeOf(a) || cmpName(a, b); break;
      case 'tags': r = tagRank(a) - tagRank(b) || byOrd(a, b); break;
      default: r = byOrd(a, b);
    }
    return r * dir;
  };
}
const viewSorter = () => sorter(prefs.sort.key, prefs.sort.dir);
function setSort(key, dir = 1) {
  prefs.sort = { key, dir };
  if (getView() === 'icons') prefs.arrange = 'sorted';
  persist(); renderContent(); renderStatus(); renderToolbar();
}

/* ---- search: every word must match a word somewhere; names count most */
const searchIdx = new Map();
const normS = s => String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/\.html?\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function lev1(a, b) { // true when a and b are at most one edit apart
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
function searchFields(it) {
  const sig = [nameOf(it), it.file, (it.tags || []).join(), parentOf(it), it.description].join('|');
  const c = searchIdx.get(keyOf(it));
  if (c && c.sig === sig) return c.f;
  const where = ancestors(parentOf(it) || ROOT).slice(1).map(f => f.name).join(' ');
  const f = [
    [normS(nameOf(it)), 10, 1],
    [normS(it.kind === 'page' ? it.file : ''), 5, 1],
    [normS((it.tags || []).map(t => tagName(t) + ' ' + t).join(' ')), 6, 1],
    [normS(where), 4, 1],
    [normS(kindOf(it) + (it.kind === 'page' ? ' page html' : '')), 2, 0],
    [normS(it.description), 3, 0],
  ].map(([t, w, typo]) => ({ t, w, typo, words: t ? t.split(' ') : [] }));
  searchIdx.set(keyOf(it), { sig, f });
  return f;
}
function termScore(t, fl) {
  let best = 0;
  for (const { t: txt, w, typo, words } of fl) {
    if (!txt) continue;
    let m = 0;
    for (const wd of words) {
      if (wd === t) { m = 1; break; }
      if (wd.startsWith(t)) m = Math.max(m, .8);
      else if (typo && t.length >= 4 && (lev1(t, wd) || lev1(t, wd.slice(0, t.length)))) m = Math.max(m, .45);
    }
    if (!m && t.length >= 3 && txt.includes(t)) m = .4;
    if (m && w < 4 && t.length < 3) m = 0; // short words only match names, files, tags and folders
    best = Math.max(best, m * w);
  }
  return best;
}
function scoreItem(it, terms, q) {
  const fl = searchFields(it);
  let sc = 0;
  for (const t of terms) { const v = termScore(t, fl); if (!v) return 0; sc += v; }
  const n = fl[0].t;
  if (n === q) sc += 40; else if (n.startsWith(q)) sc += 18; else if (n.includes(q)) sc += 8;
  if (it.kind === 'folder') sc += 1;
  return sc;
}
const searchTerms = q => normS(q).split(' ').filter(Boolean);
function searchItems(q, scope) {
  const terms = searchTerms(q), nq = terms.join(' ');
  if (!terms.length) return [];
  const res = [];
  const consider = it => {
    if (it.id === ROOT || isTrashedDeep(it)) return;
    if (scope && !isInside(parentOf(it), scope)) return;
    const sc = scoreItem(it, terms, nq);
    if (sc > 0) res.push([sc, it]);
  };
  db.folders.forEach(consider); db.pages.forEach(consider);
  return res.sort((a, b) => b[0] - a[0] || byOrd(a[1], b[1])).map(x => x[1]);
}
// wrap the parts of a name that the search matched in <mark>
function hlName(name) {
  if (cur.t !== 'search') return esc(name);
  const terms = searchTerms(cur.q).filter(t => t.length > 0).sort((a, b) => b.length - a.length);
  if (!terms.length) return esc(name);
  const re = new RegExp('(' + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'giu');
  return String(name).split(re).map((part, i) => i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
}
const whereHTML = it => cur.t === 'search' || cur.t === 'tag' ? `<span class="wh">${ic('folder')}${esc(parentOf(it) === ROOT ? SITE.name : (db.folders.get(parentOf(it)) || {}).name || '')}</span>` : '';
function viewData() {
  const l = cur; let groups = [];
  if (l.t === 'folder') groups = [{ items: children(l.id) }];
  else if (l.t === 'recents') {
    const day = 864e5, sod = new Date().setHours(0, 0, 0, 0);
    const buckets = [['Today', sod], ['Yesterday', sod - day], ['Previous 7 Days', sod - 7 * day], ['Previous 30 Days', sod - 30 * day], ['Earlier', -Infinity]].map(([title, from]) => ({ title, from, items: [], keep: true }));
    Object.entries(store.recents).sort((a, b) => b[1] - a[1]).forEach(([id, t]) => {
      const p = db.pages.get(id); if (!p || isTrashedDeep(p)) return;
      buckets.find(b => t >= b.from).items.push(p);
    });
    groups = buckets.filter(b => b.items.length);
  } else if (l.t === 'all') {
    const tree = [];
    const walk = fid => { tree.push(fid); [...db.folders.values()].filter(f => f.parent === fid && f.id !== ROOT && !f.trashed).sort(byOrd).forEach(f => walk(f.id)); };
    walk(ROOT);
    groups = tree.map(fid => ({ title: fid === ROOT ? SITE.name : ancestors(fid).slice(1).map(f => f.name).join(' › '), items: [...db.pages.values()].filter(p => p.folder === fid && !p.trashed) })).filter(g => g.items.length);
  } else if (l.t === 'tag') {
    const items = [...liveFolders(), ...livePages()].filter(it => (it.tags || []).includes(l.id));
    groups = [{ items }];
  } else if (l.t === 'trash') groups = [{ items: trashList() }];
  else if (l.t === 'search') groups = [{ items: searchItems(l.q, l.scope), keep: prefs.sort.key === 'manual' }];
  const s = viewSorter();
  groups.forEach(g => { if (!g.keep) g.items.sort(s); });
  return groups;
}

/* --------------------------------------------------------------- navigate */
function go(loc, o = {}) {
  if (renaming) commitRename();
  if (loc.t === 'folder' && !db.folders.has(loc.id)) loc = { t: 'folder', id: ROOT };
  const same = sameLoc(loc, cur);
  if (same && !o.force && !o.select) return;
  const push = o.push !== false && !same;
  try {
    if (push) { hIdx++; hMax = hIdx; history.pushState({ h: hIdx }, '', locToHash(loc)); }
    else history.replaceState({ h: hIdx }, '', locToHash(loc));
  } catch (e) {}
  if (loc.t !== 'search') searchOrigin = null;
  cur = loc;
  sel.clear(); anchorKey = focusKey = null;
  (o.select || []).forEach(k => sel.add(k));
  if (o.select && o.select.length) focusKey = anchorKey = o.select[0];
  if (F.win) {
    F.win.classList.remove('sbopen');
    if (!o.keepScroll) { F.content.scrollTop = 0; }
  }
  render();
  if (focusKey) scrollToKey(focusKey);
}
const goBack = () => { if (hIdx > 0) history.back(); };
const goFwd = () => { if (hIdx < hMax) history.forward(); };
function goUp() {
  if (cur.t === 'folder' && cur.id !== ROOT) { const f = db.folders.get(cur.id); go({ t: 'folder', id: f.parent || ROOT }, { select: [kf(f.id)] }); }
}
window.addEventListener('popstate', e => {
  const st = e.state;
  if (st && typeof st.h === 'number') hIdx = st.h; else hIdx = 0;
  const l = hashToLoc(location.hash) || { t: 'folder', id: ROOT };
  if (l.t === 'search' && cur.t !== 'search') searchOrigin = { t: 'folder', id: ROOT };
  go(l, { push: false, force: true });
});

/* ------------------------------------------------------------- open items */
function openItem(it, o = {}) {
  if (!it) return;
  if (it.kind === 'folder') {
    if (o.newTab) { window.open(location.pathname + locToHash({ t: 'folder', id: it.id }), '_blank'); return; }
    showFinder(); go({ t: 'folder', id: it.id }); return;
  }
  touchRecent(it.id);
  if (!linkOf(it) && !isHTML(it)) { doom(it); return; }
  const href = hrefOf(it);
  if (href === 'about:blank') { toast('This file’s contents are no longer in this browser'); return; }
  const mode = o.newTab ? 'tab' : (o.mode || prefs.openIn);
  if (mode === 'ql') { showQL(keyOf(it)); return; }
  if (mode === 'same') { location.href = href; return; }
  const w = window.open(href, '_blank');
  if (w) { try { w.opener = null; } catch (e) {} } else location.href = href;
}
function openKeys(keys, newTab) {
  const items = keys.map(byKey).filter(Boolean);
  const folder = items.find(i => i.kind === 'folder');
  if (folder && !newTab) { openItem(folder); return; }
  items.forEach(it => openItem(it, { newTab: newTab || items.length > 1 }));
}
function randomPage() {
  const ps = livePages(); if (!ps.length) return;
  const p = ps[Math.floor(Math.random() * ps.length)];
  toast(`Opening “${trunc(nameOf(p))}”`);
  openItem(p);
}
async function shareSel() {
  const one = sel.size === 1 ? byKey([...sel][0]) : null;
  let url, title;
  if (one && one.kind === 'page') { url = absUrl(hrefOf(one)); title = nameOf(one); }
  else {
    const loc = one && one.kind === 'folder' ? { t: 'folder', id: one.id } : cur;
    url = location.origin + location.pathname + locToHash(loc); title = locTitle(loc);
  }
  if (navigator.share && isM()) { try { await navigator.share({ title, url }); } catch (e) {} return; }
  copyText(url, 'Link copied to the clipboard');
}

/* ================================================================ RENDER */
function render() {
  if (!F.win) return;
  renderSidebar(); renderToolbar(); renderContent(); renderPath(); renderStatus();
  document.title = cur.t === 'folder' && cur.id === ROOT ? `${SITE.name}: ${SITE.tagline}` : `${locTitle(cur)} · ${SITE.name}`;
}

function buildFinder() {
  const el = elFrom(`
  <section class="win finder" data-win="finder" data-minw="420" data-minh="300" aria-label="Finder">
    <div class="tl">${tlHTML()}</div>
    <aside class="sb"><div class="sb-top"></div><nav class="sb-scroll"></nav></aside>
    <div class="scrim"></div>
    <div class="main">
      <div class="tstrip k-win">
        <div class="wtab"><span class="wtab-ic"></span><span class="wtab-t"></span><button class="wtab-x" data-wc="close" title="Close tab" aria-label="Close tab">${ic('x')}</button></div>
        <button class="wtab-new" data-act="newtab" title="New tab" aria-label="New tab">${ic('plus')}</button>
        <div class="tstrip-sp"></div>
        <div class="wc wc-win"><button data-wc="min" title="Minimize" aria-label="Minimize">${ic('minus')}</button><button data-wc="max" title="Maximize" aria-label="Maximize">${ic('wmax')}</button><button data-wc="close" class="wc-x" title="Close" aria-label="Close">${ic('x')}</button></div>
      </div>
      <header class="tb">
        <div class="wc wc-mac k-mac"><button data-wc="close" class="c" title="Close" aria-label="Close">${ic('x')}</button><button data-wc="min" class="m" title="Minimize" aria-label="Minimize">${ic('minus')}</button><button data-wc="max" class="z" title="Enter Full Screen" aria-label="Full screen">${ic('fsin')}</button></div>
        <button class="tbtn m-tb" data-act="sbopen" aria-label="Sidebar">${ic('sidebar')}</button>
        <div class="nav"><button class="tbtn" data-act="back" title="Back">${ic('back')}</button><button class="tbtn d-tb" data-act="fwd" title="Forward">${ic('fwd')}</button><button class="tbtn d-tb sk-up" data-act="up" title="Up to parent folder (Alt+Up Arrow)">${ic('up')}</button><button class="tbtn d-tb k-win" data-act="refresh" title="Refresh (F5)">${ic('reload')}</button></div>
        <div class="ttl"><span></span></div>
        <nav class="crumbs" aria-label="Location"></nav>
        <div class="tb-br"></div>
        <div class="tb-sp"></div>
        <div class="cap seg d-tb hide-xs k-mac">
          <button class="tbtn" data-view="icons" title="Icons (1)">${ic('grid')}</button>
          <button class="tbtn" data-view="list" title="List (2)">${ic('list')}</button>
          <button class="tbtn" data-view="columns" title="Columns (3)">${ic('columns')}</button>
          <button class="tbtn" data-view="gallery" title="Gallery (4)">${ic('gallery')}</button>
        </div>
        <div class="cap d-tb k-mac">
          <button class="tbtn" data-act="arrange" title="Sort by">${ic('sort')}${ic('down', 'car')}</button>
          <button class="tbtn" data-act="actions" title="Actions">${ic('more')}${ic('down', 'car')}</button>
        </div>
        <div class="cap d-tb hide-md k-mac">
          <button class="tbtn" data-act="share" title="Copy link">${ic('share')}</button>
          <button class="tbtn" data-act="tagmenu" title="Tags">${ic('tag')}</button>
          <button class="tbtn" data-act="preview" title="Show Preview (⇧⌘P)">${ic('pane')}</button>
        </div>
        <div class="cmdbar d-tb k-win">
          <button class="tbtn cb-new" data-act="newmenu" title="Create a new item">${ic('newplus')}<span>New</span>${ic('down', 'car')}</button>
          <i class="cb-sep"></i>
          <button class="tbtn" data-act="rename" data-need="1" title="Rename (F2)">${ic('pencil')}</button>
          <button class="tbtn" data-act="share" data-need="1" title="Share">${ic('share')}</button>
          <button class="tbtn" data-act="delete" data-need="1" title="Delete (Delete)">${ic('trash')}</button>
          <i class="cb-sep"></i>
          <button class="tbtn" data-act="arrange" title="Sort and group options">${ic('sort')}<span>Sort</span>${ic('down', 'car')}</button>
          <button class="tbtn" data-act="viewmenu" title="Layout and view options">${ic('grid')}<span>View</span>${ic('down', 'car')}</button>
          <button class="tbtn" data-act="actions" title="See more">${ic('more')}</button>
          <span class="cb-sp"></span>
          <button class="tbtn cb-pane" data-act="preview" title="Show the preview pane (Alt+P)">${ic('pane')}<span>Preview</span></button>
        </div>
        <div class="ubar d-tb k-ubu">
          <button class="tbtn" data-act="searchtoggle" title="Search (Ctrl+F)">${ic('search')}</button>
          <div class="ub-split"><button class="tbtn" data-act="viewtoggle" title="Change view">${ic('list')}</button><button class="tbtn" data-act="viewopts" title="View options">${ic('down', 'car')}</button></div>
          <button class="tbtn" data-act="hamburger" title="Main menu">${ic('menu')}</button>
        </div>
        <button class="tbtn m-tb" data-act="cmdr" aria-label="Commander">${ic('cmd')}</button>
        <button class="tbtn m-tb" data-act="actions" aria-label="More">${ic('more')}</button>
        <label class="search">${ic('search')}<input type="search" placeholder="Search" spellcheck="false" autocomplete="off" autocapitalize="off" enterkeyhint="search" aria-label="Search pages"><button class="clr" data-act="clearsearch" hidden aria-label="Clear search">${ic('x')}</button></label>
        <div class="wc wc-ubu k-ubu"><button data-wc="min" title="Minimize" aria-label="Minimize">${ic('minus')}</button><button data-wc="max" title="Maximize" aria-label="Maximize">${ic('wmax')}</button><button data-wc="close" class="wc-x" title="Close" aria-label="Close">${ic('x')}</button></div>
      </header>
      <div class="scope" hidden></div>
      <div class="mid"><div class="content" tabindex="0" role="listbox" aria-multiselectable="true"></div><aside class="pp" hidden aria-label="Preview"></aside></div>
      <footer class="pathbar"></footer>
      <footer class="statusbar"></footer>
    </div>
    ${rzHTML()}
  </section>`);
  $('#windows').append(el);
  Object.assign(F, {
    win: el, sb: $('.sb-scroll', el), tb: $('.tb', el), title: $('.ttl span', el), crumbs: $('.crumbs', el),
    back: $('[data-act="back"]', el), fwd: $('[data-act="fwd"]', el),
    search: $('.search input', el), clr: $('.search .clr', el), scope: $('.scope', el),
    content: $('.content', el), pp: $('.pp', el), path: $('.pathbar', el), status: $('.statusbar', el),
  });
  registerWin('finder', el, { onClose: () => hideFinder() });
  bindFinder(); bindPane();
}

/* ---- sidebar */
function renderSidebar() {
  const ck = cur.t === 'search' ? '' : locKey(cur);
  const a = (nav, icon, label, o = {}) => `<a class="sb-a${ck === nav ? ' on' : ''}" data-nav="${esc(nav)}"${o.drop ? ` data-drop="${esc(o.drop)}"` : ''}${o.ctx ? ` data-ctx="${esc(o.ctx)}"` : ''}>${icon}<span class="t">${esc(label)}</span>${o.cnt ? `<span class="cnt">${o.cnt}</span>` : ''}</a>`;
  const sec = (id, title, body, cls = '') => `<div class="sb-sec${prefs.sbClosed[id] ? ' closed' : ''} ${cls}"><div class="sb-h"><span>${title}</span><button class="sb-hx" data-sec="${id}" aria-label="Toggle ${esc(title)}">${ic('down')}</button></div><div class="sb-body">${body}</div></div>`;
  const tops = children(ROOT).filter(x => x.kind === 'folder').sort(byOrd);
  const tl = trashList().length;
  let h = sec('fav', 'Favourites',
    a('recents', ic('clock'), 'Recents') +
    a('f/' + ROOT, ic('home'), SITE.name, { drop: 'folder:' + ROOT }) +
    a('all', ic('layers'), 'All Pages', { cnt: livePages().length }));
  h += sec('col', 'Collections', tops.map(f => a('f/' + f.id, ic(folderSym(f) || 'folder'), f.name, { drop: 'folder:' + f.id, ctx: kf(f.id), cnt: children(f.id).length || '' })).join('') || '<div class="sb-a" style="color:var(--text-3)">No folders</div>');
  h += sec('loc', 'Locations',
    a('trash', ic('trash'), 'Trash', { drop: 'trash', cnt: tl || '' }) +
    (SITE.repo ? `<a class="sb-a" href="${esc(SITE.repo)}" target="_blank" rel="noopener">${ic('code')}<span class="t">Source</span>${ic('external', 'ext')}</a>` : ''));
  h += sec('tags', 'Tags', TAGS.map(t => a('tag/' + t.id, `<i class="tagdot" style="background:${t.c}"></i>`, t.name, { drop: 'tag:' + t.id })).join(''));
  h += sec('apps', 'Apps',
    `<a class="sb-a" data-act="cmdr">${ic('cmd')}<span class="t">Commander</span></a>` +
    `<a class="sb-a" data-act="terminal">${ic('terminal')}<span class="t">Terminal</span></a>` +
    `<a class="sb-a" data-act="settings">${ic('sliders')}<span class="t">Settings</span></a>` +
    `<a class="sb-a" data-act="about">${ic('info')}<span class="t">About ${esc(SITE.name)}</span></a>`, 'm-only');
  F.sb.innerHTML = h;
}

/* ---- toolbar */
function renderCrumbs() {
  let h;
  if (cur.t === 'folder') {
    const ch = ancestors(cur.id);
    h = ch.map((f, i) => `<button class="cr${i === ch.length - 1 ? ' last' : ''}" data-nav="f/${esc(f.id)}" data-drop="folder:${esc(f.id)}">${i === 0 ? folderIcon(f, 16) : ''}<span>${esc(f.name)}</span></button>`).join(`<i class="crs">${ic('fwd')}</i>`);
  } else {
    h = `<span class="cr last">${ic(cur.t === 'recents' ? 'clock' : cur.t === 'trash' ? 'trash' : cur.t === 'search' ? 'search' : cur.t === 'tag' ? 'tag' : 'layers')}<span>${esc(locTitle(cur))}</span></span>`;
  }
  F.crumbs.innerHTML = h;
}
function renderToolbar() {
  F.title.textContent = locTitle(cur);
  renderCrumbs();
  F.back.disabled = hIdx <= 0;
  F.fwd.disabled = hIdx >= hMax;
  const v = getView();
  $$('[data-view]', F.tb).forEach(b => b.classList.toggle('on', b.dataset.view === v));
  const sk = skin();
  $$('[data-act="arrange"]', F.tb).forEach(b => { b.title = 'Sort by: ' + (isFree() ? 'None (drag freely)' : sortLabel()); });
  $$('[data-act="preview"]', F.win).forEach(pb => { pb.classList.toggle('on', !!prefs.preview); pb.disabled = !paneViews().includes(v); pb.title = (prefs.preview ? 'Hide' : 'Show') + (sk === 'win' ? ' the preview pane' : ' Preview') + ` (${sk === 'mac' ? '⇧⌘P' : 'Alt+P'})`; });
  $$('[data-need]', F.tb).forEach(b => { b.disabled = !sel.size; });
  const vt = $('[data-act="viewtoggle"]', F.tb); if (vt) { vt.innerHTML = ic(v === 'icons' ? 'list' : 'grid'); vt.title = v === 'icons' ? 'View as list' : 'View as grid'; }
  const t = $('.wtab-t', F.win); if (t) t.textContent = locTitle(cur);
  const ti = $('.wtab-ic', F.win); if (ti) ti.innerHTML = cur.t === 'folder' ? folderIcon(db.folders.get(cur.id) || {}, 16) : ic(cur.t === 'trash' ? 'trash' : cur.t === 'search' ? 'search' : 'layers');
  F.search.placeholder = sk === 'win' ? `Search ${cur.t === 'search' ? SITE.name : locTitle(cur)}` : sk === 'ubuntu' ? 'Search everywhere' : 'Search';
  F.tb.classList.toggle('srch', sk === 'ubuntu' && (ubuSearch || cur.t === 'search'));
  syncWC();
  if (document.activeElement !== F.search) F.search.value = cur.t === 'search' ? cur.q : '';
  F.clr.hidden = !F.search.value;
  F.win.classList.toggle('nosb', !prefs.sidebar);
  F.win.classList.toggle('nopath', !prefs.pathbar);
  F.win.classList.toggle('nostatus', !prefs.statusbar);
  const o = searchOrigin;
  if (cur.t === 'search' && o && o.t === 'folder' && o.id !== ROOT) {
    F.scope.hidden = false;
    F.scope.innerHTML = `<b>Search:</b><button data-scope="" class="${!cur.scope ? 'on' : ''}">Everywhere</button><button data-scope="${esc(o.id)}" class="${cur.scope === o.id ? 'on' : ''}">“${esc(locTitle(o))}”</button>`;
  } else F.scope.hidden = true;
}

/* ---- content */
function iconSize() { return isM() ? 70 : prefs.iconSize; }
function emptyHTML() {
  const m = {
    trash: ['trash', 'Trash is empty', 'Things you move to the Trash land here. Put them back or delete them for good.'],
    recents: ['clock', 'No recents yet', 'Pages you open show up here.'],
    search: ['search', 'No results', 'Try another word, a tag name or part of a file name.'],
    tag: ['tag', 'Nothing tagged yet', 'Right-click something and pick a colour to tag it.'],
  }[cur.t] || ['folder', 'This folder is empty', 'Drop files or links here from your computer, or press ⌥⌘N for a new folder.'];
  return `<div class="empty-st">${ic(m[0])}<b>${m[1]}</b><span>${esc(scText(m[2]))}</span></div>`;
}
function renderContent() {
  const v = getView();
  const c = F.content;
  c.className = 'content v-' + v + (cur.t === 'search' || cur.t === 'tag' ? ' found' : '');
  c.style.setProperty('--is', iconSize() + 'px');
  const groups = viewData();
  const flat = groups.flatMap(g => g.items);
  if (v === 'icons') renderIcons(groups);
  else if (v === 'list') renderList(groups);
  else if (v === 'columns') renderColumns(groups);
  else if (v === 'gallery') renderGallery(flat);
  else renderRich(groups, v);
  for (const k of [...sel]) if (!order.includes(k)) sel.delete(k);
  if (!flat.length && v !== 'columns') c.insertAdjacentHTML('beforeend', emptyHTML());
  renderPane();
}
function iconItemHTML(it) {
  const k = keyOf(it);
  return `<div class="it${sel.has(k) ? ' sel' : ''}" data-key="${esc(k)}" data-sig="${esc(sigOf(it))}" role="option" title="${esc(nameOf(it))}"><div class="ic">${iconFor(it, iconSize())}</div><div class="lb"><span>${hlName(nameOf(it))}</span>${tagDots(it.tags)}</div>${whereHTML(it)}</div>`;
}
const sigOf = it => [nameOf(it), it.icon, it.color, (it.tags || []).join(), it.thumb, it._badThumb, it.file, it.local && V.mem.has(it.id), iconSize()].join('|');
const PAD_X = 14, PAD_Y = 10;
function cellSize() { const is = iconSize(); return { cw: Math.max(92, is + 40), ch: is + 54 }; }
function computeFree(items, width) {
  const { cw, ch } = cellSize();
  const cols = Math.max(1, Math.floor((width - PAD_X * 2) / cw));
  const P = POS[cur.id] || {};
  const pos = new Map(), taken = new Set();
  for (const it of items) {
    const k = keyOf(it), p = P[k];
    if (p && isFinite(p.x) && isFinite(p.y)) { pos.set(k, { x: p.x, y: p.y }); taken.add(Math.round(p.x) + ',' + Math.round(p.y)); }
  }
  let i = 0;
  for (const it of items) {
    const k = keyOf(it); if (pos.has(k)) continue;
    let c, r;
    do { c = i % cols; r = Math.floor(i / cols); i++; } while (taken.has(c + ',' + r));
    taken.add(c + ',' + r); pos.set(k, { x: c, y: r });
  }
  let w = 0, h = 0;
  for (const p of pos.values()) {
    p.px = Math.round(PAD_X + p.x * cw); p.py = Math.round(PAD_Y + p.y * ch);
    w = Math.max(w, p.px + cw); h = Math.max(h, p.py + ch);
  }
  return { pos, cols, cw, ch, w: w + PAD_X, h: h + PAD_Y };
}
function renderIcons(groups) {
  const c = F.content;
  if (isFree()) {
    const items = groups[0].items;
    let wrap = c.firstElementChild;
    if (!wrap || !wrap.classList.contains('free') || wrap.dataset.loc !== locKey(cur)) {
      c.innerHTML = `<div class="free notr" data-loc="${esc(locKey(cur))}"></div>`;
      wrap = c.firstElementChild;
    }
    $$('.empty-st', c).forEach(n => n.remove());
    const lay = computeFree(items, c.clientWidth || 800);
    lastLayout = lay;
    const existing = new Map($$(':scope > .it', wrap).map(n => [n.dataset.key, n]));
    for (const it of items) {
      const k = keyOf(it), p = lay.pos.get(k);
      let n = existing.get(k);
      if (n) {
        existing.delete(k);
        if (n.dataset.sig !== sigOf(it)) { const m = elFrom(iconItemHTML(it)); n.replaceWith(m); n = m; }
      } else { n = elFrom(iconItemHTML(it)); wrap.append(n); }
      n.style.transform = `translate(${p.px}px,${p.py}px)`;
      n.classList.toggle('sel', sel.has(k));
    }
    existing.forEach(n => n.remove());
    wrap.style.width = lay.w + 'px'; wrap.style.height = lay.h + 'px';
    if (wrap.classList.contains('notr')) requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.remove('notr')));
    order = items.map(keyOf).sort((a, b) => { const A = lay.pos.get(a), B = lay.pos.get(b); return A.py - B.py || A.px - B.px; });
  } else {
    lastLayout = null;
    c.innerHTML = groups.map(g => `${g.title ? `<h3 class="gh">${esc(g.title)}<span>${g.items.length}</span></h3>` : ''}<div class="flow">${g.items.map(iconItemHTML).join('')}</div>`).join('');
    order = groups.flatMap(g => g.items.map(keyOf));
  }
}
function renderRich(groups, v) {
  const row = it => {
    const k = keyOf(it), isF = it.kind === 'folder', n = isF ? children(it.id).length : 0;
    let inner;
    if (v === 'tiles') inner = `<div class="ic">${iconFor(it, 48)}</div><div class="tx"><b>${hlName(nameOf(it))}</b><span>${esc(kindOf(it))}</span><span>${isF ? count(n, 'item') : esc(fmtSize(it.size))}</span></div>`;
    else if (v === 'content') inner = `<div class="ic">${iconFor(it, 42)}</div><div class="tx"><b>${hlName(nameOf(it))}</b><span>${esc(it.description || (isF ? count(n, 'item') : it.file))}</span></div><div class="cm">${isF ? `<span>${esc(kindOf(it))}</span>` : `<span><em>Date modified:</em> ${esc(fmtDate(it.modified))}</span><span><em>Size:</em> ${esc(fmtSize(it.size))}</span>`}</div>`;
    else inner = `<span class="ic">${iconFor(it, 18, { noThumb: true })}</span><span class="nm">${hlName(nameOf(it))}</span>`;
    return `<div class="it r-${v}${sel.has(k) ? ' sel' : ''}" data-key="${esc(k)}" role="option" title="${esc(nameOf(it))}">${inner}${tagDots(it.tags)}${v === 'compact' || v === 'wlist' ? '' : whereHTML(it)}</div>`;
  };
  F.content.innerHTML = groups.map(g => `${g.title ? `<h3 class="gh">${esc(g.title)}<span>${g.items.length}</span></h3>` : ''}<div class="rich rich-${v}">${g.items.map(row).join('')}</div>`).join('');
  order = groups.flatMap(g => g.items.map(keyOf));
}
function renderList(groups) {
  const s = prefs.sort;
  const hdr = (k, label) => `<div class="c c-${k}${s.key === k ? ' on' : ''}" data-sort="${k}">${label}${s.key === k ? ic(s.dir > 0 ? 'down' : 'up') : ''}</div>`;
  const srt = sorter(s.key, s.dir);
  order = [];
  const row = (it, d) => {
    const k = keyOf(it); order.push(k);
    const isF = it.kind === 'folder', open = isF && expanded.has(it.id);
    let r = `<div class="row it${sel.has(k) ? ' sel' : ''}" data-key="${esc(k)}" style="--d:${d}" role="option">
      <div class="c c-name">${isF ? `<button class="disc${open ? ' open' : ''}" data-disc="${esc(it.id)}" aria-label="Expand">${ic('fwd')}</button>` : '<span class="disc-sp"></span>'}<span class="sic">${iconFor(it, 18, { noThumb: true })}</span><span class="nm">${hlName(nameOf(it))}</span>${tagDots(it.tags)}${d ? '' : whereHTML(it)}</div>
      <div class="c c-date">${esc(fmtDate(isF ? tsOf(it) || null : it.modified))}</div>
      <div class="c c-size">${isF ? count(children(it.id).length, 'item') : fmtSize(it.size)}</div>
      <div class="c c-kind">${kindOf(it)}</div></div>`;
    if (open) r += children(it.id).sort(srt).map(x => row(x, d + 1)).join('');
    return r;
  };
  const body = groups.map(g => (g.title ? `<div class="lgrp">${esc(g.title)}</div>` : '') + g.items.map(it => row(it, 0)).join('')).join('');
  const H = { mac: ['Name', 'Date Modified', 'Size', 'Kind'], win: ['Name', 'Date modified', 'Size', 'Type'], ubuntu: ['Name', 'Modified', 'Size', 'Type'] }[skin()] || [];
  F.content.innerHTML = `<div class="list"><div class="lh">${hdr('name', H[0])}${hdr('date', H[1])}${hdr('size', H[2])}${hdr('kind', H[3])}</div><div class="lb">${body}</div></div>`;
}
function renderColumns(groups) {
  let cols;
  const srt = sorter(prefs.sort.key, prefs.sort.dir);
  if (cur.t === 'folder') {
    const chain = ancestors(cur.id);
    cols = chain.map((f, i) => ({ fid: f.id, items: children(f.id).sort(srt), hl: chain[i + 1] ? kf(chain[i + 1].id) : null }));
  } else cols = [{ fid: '', items: groups.flatMap(g => g.items) }];
  const last = cols.length - 1;
  order = cols[last].items.map(keyOf);
  const h = cols.map((col, i) => `<div class="col" data-fid="${esc(col.fid)}" data-last="${i === last ? 1 : 0}">${col.items.map(it => {
    const k = keyOf(it);
    const cls = k === col.hl ? ' path' : (i === last && sel.has(k) ? ' sel' : '');
    return `<div class="crow it${cls}" data-key="${esc(k)}" role="option"><span class="sic">${iconFor(it, 16, { noThumb: true })}</span><span class="nm">${esc(nameOf(it))}</span>${tagDots(it.tags)}${it.kind === 'folder' ? ic('fwd', 'chev') : ''}</div>`;
  }).join('') || '<div class="col-empty">No items</div>'}</div>`).join('');
  F.content.innerHTML = `<div class="cols">${h}<div class="col prev"></div></div>`;
  updatePreview();
  requestAnimationFrame(() => { F.content.scrollLeft = F.content.scrollWidth; });
}
function previewHTML(it, big) {
  if (!it) return '';
  const isF = it.kind === 'folder';
  const size = big ? (it.thumb && !it._badThumb && !isF ? 'min(440px, 50vh, 52vw)' : 'min(180px, 26vh)') : (it.thumb && !it._badThumb && !isF ? 240 : 128);
  const rows = isF
    ? [['Kind', 'Folder'], ['Contains', count(children(it.id).length, 'item')], ['Where', pathName(it.parent || ROOT)]]
    : [['Kind', kindOf(it)], ['Size', fmtSize(it.size)], ['Modified', fmtDate(it.modified)], ['Where', pathName(it.folder)], ['File', it.file]];
  if ((it.tags || []).length) rows.push(['Tags', it.tags.map(tagName).join(', ')]);
  return `<div class="pv"><div class="pv-ic">${iconFor(it, size)}</div><h3>${esc(nameOf(it))}</h3><div class="sub">${esc(kindOf(it))}${isF ? '' : ' · ' + esc(fmtSize(it.size))}</div>${it.description ? `<p>${esc(it.description)}</p>` : ''}${big ? '' : `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd title="${esc(b)}">${esc(b)}</dd>`).join('')}</dl>`}<div class="acts"><button class="btn pri" data-act="open-sel">${isF ? 'Open' : ic('external') + ' Open'}</button>${isF ? '' : `<button class="btn" data-act="ql-sel">${ic('eye')} Quick Look</button>`}</div></div>`;
}
function updatePreview() {
  const box = $('.col.prev', F.content); if (!box) return;
  const ks = [...sel];
  box.innerHTML = ks.length === 1 ? previewHTML(byKey(ks[0])) : ks.length > 1 ? `<div class="pv"><h3>${ks.length} items</h3></div>` : '';
}
function renderGallery(flat) {
  order = flat.map(keyOf);
  if (!sel.size && order.length) { sel.add(order[0]); focusKey = anchorKey = order[0]; }
  F.content.innerHTML = `<div class="gal"><div class="gal-stage"></div><div class="gal-strip">${flat.map(it => { const k = keyOf(it); return `<div class="it${sel.has(k) ? ' sel' : ''}" data-key="${esc(k)}" title="${esc(nameOf(it))}" role="option"><div class="ic">${iconFor(it, 52)}</div></div>`; }).join('')}</div></div>`;
  updateStage();
}
function updateStage() {
  const st = $('.gal-stage', F.content); if (!st) return;
  const k = focusKey && sel.has(focusKey) ? focusKey : [...sel][0];
  st.innerHTML = k ? previewHTML(byKey(k), true) : '';
  const n = k && $(`.gal-strip [data-key="${cssq(k)}"]`, F.content);
  if (n) n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---- live preview pane (icons and list views) */
let ppKey, ppTimer = 0;
// Large HTML files often embed full games or video and can stall the explorer.
const AUTO_PREVIEW_MAX_BYTES = 5 * 1024 * 1024;
const paneViews = () => skin() === 'mac' ? ['icons', 'list'] : skin() === 'win' ? ['icons', 'list', 'compact', 'wlist', 'tiles', 'content'] : ['icons', 'list'];
const paneOn = () => !!prefs.preview && !isM() && paneViews().includes(getView());
function togglePreview() { prefs.preview = !prefs.preview; persist(); ppKey = undefined; render(); }
function renderPane(force) {
  const pp = F.pp; if (!pp) return;
  if (!paneOn()) { if (!pp.hidden) { pp.hidden = true; pp.innerHTML = ''; ppKey = undefined; } return; }
  pp.hidden = false;
  pp.style.setProperty('--ppw', prefs.pvW + 'px');
  const ks = [...sel];
  const key = ks.length === 1 ? ks[0] : ks.length ? 'multi:' + ks.length : 'loc:' + locKey(cur) + '|' + (cur.q || '') + '|' + (cur.scope || '') + '|' + order.length;
  if (key === ppKey && !force) return;
  ppKey = key;
  clearTimeout(ppTimer);
  const rz = '<div class="pp-rz" title="Drag to resize"></div>';
  const it = ks.length === 1 ? byKey(ks[0]) : null;
  if (it && it.kind === 'page' && !isHTML(it)) {
    const link = linkOf(it), e = extOf(it);
    const rows = link ? [['Address', link], ['Added', fmtDate(it.modified)], ['Where', pathName(it.folder)]] : [['Kind', kindOf(it)], ['Size', fmtSize(it.size)], ['Modified', fmtDate(it.modified)], ['Where', pathName(it.folder)]];
    pp.innerHTML = `${rz}
      <div class="pp-stage"></div>
      <div class="pp-meta">
        <div class="pp-hd">${pageIcon(it, 34, { noThumb: true })}<div><h3>${esc(nameOf(it))}</h3><div class="sub">${esc(link ? kindOf(it) : `${kindOf(it)} · ${fmtSize(it.size)}${it.local ? ' · on this device' : ''}`)}</div></div></div>
        <div class="pp-btns"><button class="btn pri" data-pp="open">${ic('external')} ${link ? 'Visit' : 'Open'}</button>${canEdit(it) ? `<button class="btn" data-pp="edit">${ic('pencil')} Edit</button>` : ''}<button class="btn ico" data-pp="full" title="Full screen preview">${ic('expand')}</button>${link ? `<button class="btn ico" data-pp="link" title="Copy link">${ic('link')}</button>` : `<button class="btn ico" data-pp="dl" title="Download">${ic('download')}</button>`}</div>
        <p class="pp-tip">${link ? 'Links open in a new tab.' : prefs.disasters ? `This site speaks HTML only. Opening ${e ? `a .${esc(e)} file` : 'this'} has consequences.` : ''}</p>
        ${it.description ? `<p class="desc">${esc(it.description)}</p>` : ''}
        <dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd title="${esc(b)}">${esc(b)}</dd>`).join('')}</dl>
      </div>`;
    ppTimer = setTimeout(() => { if (ppKey === key) mountView($('.pp-stage', pp), it); }, 120);
    return;
  }
  if (it && it.kind === 'page') {
    const onDemand = it.size > AUTO_PREVIEW_MAX_BYTES;
    const thumb = it.thumb && !it._badThumb ? `<img class="pp-ph" src="${esc(it.thumb)}" alt="">` : '';
    const rows = [['Size', fmtSize(it.size)], ['Modified', fmtDate(it.modified)], ['Where', pathName(it.folder)], ['File', it.file]];
    pp.innerHTML = `${rz}
      <div class="pp-stage">${thumb}</div>
      <div class="pp-meta">
        <div class="pp-hd">${pageIcon(it, 34, { noThumb: true })}<div><h3>${esc(nameOf(it))}</h3><div class="sub">${esc(kindOf(it))} · ${esc(fmtSize(it.size))}</div></div></div>
        <div class="pp-btns"><button class="btn pri" data-pp="open">${ic('external')} Open</button>${onDemand ? `<button class="btn" data-pp="load">${ic('eye')} Load preview</button>` : ''}<button class="btn ico" data-pp="full" title="Full screen preview">${ic('expand')}</button><button class="btn ico" data-pp="reload" title="Reload">${ic('reload')}</button><button class="btn ico" data-pp="link" title="Copy link">${ic('link')}</button></div>
        <p class="pp-tip">${onDemand ? 'This large page loads its live preview on request.' : 'Use the page right here. Double-click its icon to open it.'}</p>
        ${it.description ? `<p class="desc">${esc(it.description)}</p>` : ''}
        ${(it.tags || []).length ? `<div class="tagl">${it.tags.filter(t => TAGC[t]).map(t => `<span><i style="background:${TAGC[t]}"></i>${esc(tagName(t))}</span>`).join('')}</div>` : ''}
        <dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd title="${esc(b)}">${esc(b)}</dd>`).join('')}</dl>
      </div>`;
    if (!onDemand) ppTimer = setTimeout(() => { if (ppKey === key) loadPanePreview(it); }, 200);
    return;
  }
  let h;
  if (it) {
    const n = children(it.id).length;
    h = `<div class="pp-empty">${iconFor(it, 120)}<h3>${esc(nameOf(it))}</h3><div class="sub">${count(n, 'item')}</div><button class="btn pri" data-pp="open">Open</button></div>`;
  } else if (ks.length) {
    const sz = ks.map(byKey).filter(x => x && x.kind === 'page').reduce((a, p) => a + (p.size || 0), 0);
    h = `<div class="pp-empty">${ic('layers', 'big')}<h3>${ks.length} items</h3><div class="sub">${sz ? fmtSize(sz) : ''}</div></div>`;
  } else {
    const f = cur.t === 'folder' ? db.folders.get(cur.id) : null;
    h = `<div class="pp-empty">${f ? folderIcon(f, 120) : ic(cur.t === 'trash' ? 'trash' : cur.t === 'recents' ? 'clock' : cur.t === 'tag' ? 'tag' : 'layers', 'big')}<h3>${esc(locTitle(cur))}</h3><div class="sub">${count(order.length, 'item')}</div><p class="hint">Click a page to try it live here.<br>Double-click to open it.</p><p class="hint dropin">${ic('download')}<span>Drop in any file, folder or link.<br>It stays in this browser.</span></p></div>`;
  }
  pp.innerHTML = rz + h;
}
function loadPanePreview(it) {
  const stage = $('.pp-stage', F.pp);
  if (!stage || $('iframe', stage)) return;
  const ph = $('.pp-ph', stage);
  const loader = elFrom(`<div class="pp-load"><span><i class="spin"></i>Loading ${esc(fmtSize(it.size))}…</span></div>`);
  const frame = elFrom(`<iframe title="${esc(nameOf(it))}" allow="fullscreen; autoplay; clipboard-write; gamepad; accelerometer; gyroscope" allowfullscreen${sandboxOf(it)}></iframe>`);
  frame.addEventListener('load', () => {
    loader.classList.add('done');
    if (ph) ph.classList.add('done');
  });
  frame.src = hrefOf(it);
  stage.append(loader, frame);
  const button = $('[data-pp="load"]', F.pp);
  if (button) button.disabled = true;
}
function bindPane() {
  F.pp.addEventListener('click', e => {
    const b = e.target.closest('[data-pp]'); if (!b) return;
    const k = [...sel][0], it = sel.size === 1 ? byKey(k) : null;
    const a = b.dataset.pp;
    if (a === 'open' && it) openItem(it, { mode: 'tab' });
    else if (a === 'load' && it) loadPanePreview(it);
    else if (a === 'full' && it) showQL(k);
    else if (a === 'reload') { const f = $('iframe', F.pp); if (f && f.src) { $('.pp-load', F.pp).classList.remove('done'); f.src = f.src; } }
    else if (a === 'link' && it) copyText(absUrl(hrefOf(it)), 'Link copied to the clipboard');
    else if (a === 'edit' && it) openEditor(it.id);
    else if (a === 'dl' && it) downloadItem(it);
  });
  F.pp.addEventListener('pointerdown', e => {
    if (!e.target.classList.contains('pp-rz') || e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX, w0 = F.pp.offsetWidth;
    const max = Math.max(280, F.pp.parentElement.clientWidth - 320);
    document.body.classList.add('resizing'); document.body.style.cursor = 'col-resize';
    const mv = ev => { prefs.pvW = Math.round(clamp(w0 - (ev.clientX - x0), 260, max)); F.pp.style.setProperty('--ppw', prefs.pvW + 'px'); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); document.body.style.cursor = ''; persist(); renderContent(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
}

/* ---- path + status */
function renderPath() {
  let chain = [], tail = null;
  const one = sel.size === 1 ? byKey([...sel][0]) : null;
  if (cur.t === 'folder') { chain = ancestors(cur.id); tail = one; }
  else if (one) { chain = ancestors(parentOf(one)); tail = one; }
  const seg = f => `<span class="pb-seg" data-nav="f/${esc(f.id)}" data-drop="folder:${esc(f.id)}">${folderIcon(f, 14)}<span>${esc(f.name)}</span></span>`;
  let h = chain.map(seg).join(ic('fwd'));
  if (tail) h += (chain.length ? ic('fwd') : '') + `<span class="pb-seg">${iconFor(tail, 14, { noThumb: true })}<span>${esc(nameOf(tail))}</span></span>`;
  if (!chain.length && !tail) h = `<span class="pb-seg">${ic(cur.t === 'recents' ? 'clock' : cur.t === 'trash' ? 'trash' : cur.t === 'search' ? 'search' : cur.t === 'tag' ? 'tag' : 'layers')}<span>${esc(locTitle(cur))}</span></span>`;
  F.path.innerHTML = h;
}
function renderStatus() {
  const n = order.length, s = sel.size, sk = skin();
  let txt;
  const selSize = () => [...sel].map(byKey).filter(x => x && x.kind === 'page').reduce((a, p) => a + (p.size || 0), 0);
  if (sk === 'win') {
    txt = count(n, 'item');
    if (s) { const z = selSize(); txt += `<i class="bar"></i>${count(s, 'item')} selected${z ? '&nbsp;&nbsp;' + fmtSize(z) : ''}`; }
  } else if (sk === 'ubuntu') {
    const one = s === 1 ? byKey([...sel][0]) : null;
    txt = one ? `“${esc(nameOf(one))}” selected${one.kind === 'page' ? ` (${fmtSize(one.size)})` : ` (containing ${count(children(one.id).length, 'item')})`}` : s ? `${s} items selected${selSize() ? ` (${fmtSize(selSize())})` : ''}` : count(n, 'item');
  } else {
    txt = s ? `${s} of ${n} selected` : count(n, 'item');
    if (!s && (cur.t === 'folder' || cur.t === 'all')) {
      const total = (cur.t === 'all' ? livePages() : children(cur.id).filter(x => x.kind === 'page')).reduce((a, p) => a + (p.size || 0), 0);
      if (total) txt += ', ' + fmtSize(total);
    }
    txt = esc(txt);
  }
  const v = getView();
  const right = sk === 'win'
    ? `<div class="sb-r"><button class="sbv${v === 'list' ? ' on' : ''}" data-view="list" title="Displays information about each item in the window (Ctrl+Shift+6)">${ic('details')}</button><button class="sbv${v === 'icons' && prefs.iconSize >= 80 ? ' on' : ''}" data-act="winlarge" title="Displays items by using large thumbnails (Ctrl+Shift+2)">${ic('tiles')}</button></div>`
    : `<div class="sb-r">${v === 'icons' && !isM() ? `<label class="zoom" title="Icon size">${ic('grid', 's1')}<input type="range" min="32" max="128" step="8" value="${prefs.iconSize}" aria-label="Icon size">${ic('grid', 's2')}</label>` : ''}</div>`;
  F.status.innerHTML = `<div class="sb-l"><button class="skin-btn" data-act="skin" title="Change style" aria-label="Style: ${skinName(sk)}"><i class="skg skg-${sk}"></i><span>${skinName(sk)}</span>${ic('down', 'car')}</button>${dirty ? `<button class="dirty" data-act="export" title="Your changes live in this browser only. Export manifest.js to publish them.">${ic('download')}<b>Export changes</b></button>` : ''}</div><span class="stxt">${txt}</span>${right}`;
}
function syncSel() {
  $$('.it', F.content).forEach(n => { if (!n.classList.contains('path')) n.classList.toggle('sel', sel.has(n.dataset.key)); });
  const v = getView();
  if (v === 'columns') updatePreview();
  if (v === 'gallery') updateStage();
  renderPane();
  renderPath(); renderStatus();
  $$('[data-need]', F.tb).forEach(b => { b.disabled = !sel.size; });
}
function selectOnly(k, scroll) {
  sel.clear(); if (k) sel.add(k);
  focusKey = anchorKey = k; syncSel();
  if (scroll && k) scrollToKey(k);
}
function scrollToKey(k) {
  const n = $(`[data-key="${cssq(k)}"]`, F.content);
  if (n) n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function rangeSelect(a, b) {
  const i = order.indexOf(a), j = order.indexOf(b);
  if (i < 0 || j < 0) return;
  sel.clear();
  for (let x = Math.min(i, j); x <= Math.max(i, j); x++) sel.add(order[x]);
}

/* ---- cleanup / arrange */
function nearestFree(cx, cy, cols, taken) {
  for (let r = 0; r < 200; r++) {
    let best = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= cols || taken.has(x + ',' + y)) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    if (best) return best;
  }
  return { x: 0, y: cy + 1 };
}
function cleanUp(by) {
  if (cur.t !== 'folder') return;
  if (isM()) { toast('Clean Up works on larger screens'); return; }
  if (getView() !== 'icons') setView('icons');
  if (prefs.arrange !== 'none') { prefs.arrange = 'none'; persist(); }
  const items = children(cur.id);
  const lay = computeFree(items, F.content.clientWidth || 800);
  const fid = cur.id;
  snap('Clean Up');
  const P = {};
  if (by) {
    items.sort(sorter(by)).forEach((it, i) => { P[keyOf(it)] = { x: i % lay.cols, y: Math.floor(i / lay.cols) }; });
  } else {
    const taken = new Set();
    items.map(it => ({ k: keyOf(it), p: lay.pos.get(keyOf(it)) }))
      .sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x)
      .forEach(({ k, p }) => {
        const s = nearestFree(clamp(Math.round(p.x), 0, lay.cols - 1), Math.max(0, Math.round(p.y)), lay.cols, taken);
        taken.add(s.x + ',' + s.y); P[k] = s;
      });
  }
  POS[fid] = P; savePos();
  renderContent(); renderStatus();
}

/* ================================================================ RENAME */
let renaming = null;
function startRename(k) {
  const it = byKey(k);
  if (!it || it.id === ROOT) return;
  if (renaming) commitRename();
  const n = $(`[data-key="${cssq(k)}"]`, F.content);
  if (!n) return;
  const span = $('.lb > span', n) || $('.nm', n);
  if (!span) return;
  const icon = !!$('.lb > span', n);
  const inp = document.createElement(icon ? 'textarea' : 'input');
  inp.className = 'rn'; inp.value = nameOf(it); inp.spellcheck = false;
  if (icon) inp.rows = 2;
  span.replaceWith(inp);
  const fit = () => { if (icon) { inp.style.height = 'auto'; inp.style.height = inp.scrollHeight + 'px'; } };
  fit();
  inp.focus();
  const dot = inp.value.lastIndexOf('.');
  inp.setSelectionRange(0, it.kind === 'page' && dot > 0 && (it.local || /\.html?$/i.test(inp.value)) ? dot : inp.value.length);
  renaming = { k, inp };
  inp.addEventListener('input', fit);
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); commitRename(); F.content.focus({ preventScroll: true }); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelRename(); F.content.focus({ preventScroll: true }); }
  });
  inp.addEventListener('blur', () => commitRename());
  inp.addEventListener('pointerdown', e => e.stopPropagation());
  inp.addEventListener('dblclick', e => e.stopPropagation());
}
function commitRename() {
  if (!renaming) return;
  const { k, inp } = renaming; renaming = null;
  const node = inp.closest('.it'); if (node) node.dataset.sig = ''; // force a fresh node, even when the name is unchanged
  renameItem(k, inp.value);
  render(); renderDock(); renderWidgets();
}
function cancelRename() { if (!renaming) return; renaming = null; renderContent(); }

/* ========================================================= POINTER INPUT */
let touchLock = false;
document.addEventListener('touchmove', e => { if (touchLock) e.preventDefault(); }, { passive: false });

function bindFinder() {
  const c = F.content;
  c.addEventListener('pointerdown', onContentDown);
  c.addEventListener('dblclick', e => {
    if (e.target.closest('input,textarea,button,.pv')) return;
    const n = e.target.closest('.it'); if (!n) return;
    const it = byKey(n.dataset.key);
    if (it) openItem(it, { newTab: e.metaKey || e.ctrlKey });
  });
  c.addEventListener('auxclick', e => {
    if (e.button !== 1) return;
    const n = e.target.closest('.it'); if (!n) return;
    e.preventDefault(); openItem(byKey(n.dataset.key), { newTab: true });
  });
  c.addEventListener('click', e => {
    const d = e.target.closest('[data-disc]');
    if (d) { const id = d.dataset.disc; expanded.has(id) ? expanded.delete(id) : expanded.add(id); renderContent(); renderStatus(); return; }
    const s = e.target.closest('[data-sort]');
    if (s) { const k = s.dataset.sort; prefs.sort = prefs.sort.key === k ? { key: k, dir: -prefs.sort.dir } : { key: k, dir: 1 }; persist(); renderContent(); }
  });
  c.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (touchActive) return;
    if (e.target.closest('input,textarea')) return;
    const n = e.target.closest('.it');
    if (n) {
      const k = n.dataset.key;
      if (!sel.has(k)) selectOnly(k);
      openMenu(itemMenu([...sel]), { x: e.clientX, y: e.clientY, title: sel.size === 1 ? nameOf(byKey(k)) : count(sel.size, 'item') });
    } else {
      sel.clear(); syncSel();
      openMenu(bgMenu(), { x: e.clientX, y: e.clientY, title: locTitle(cur) });
    }
  });
  const resizeContent = () => { if (isFree() && !renaming && !drag) renderContent(); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(resizeContent).observe(c);
  else window.addEventListener('resize', resizeContent);

  F.search.addEventListener('input', () => {
    const q = F.search.value;
    F.clr.hidden = !q;
    if (q.trim()) {
      if (cur.t !== 'search') { searchOrigin = cur; go({ t: 'search', q, scope: null }); }
      else go({ t: 'search', q, scope: cur.scope }, { push: false });
    } else if (cur.t === 'search') go(searchOrigin || { t: 'folder', id: ROOT }, { push: false });
  });
  F.search.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); clearSearch(); F.content.focus(); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (order.length) openItem(byKey(order[0]), { mode: 'tab' }); }
    else if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); F.content.focus(); if (order.length) selectOnly(order[0], true); }
  });
  F.scope.addEventListener('click', e => {
    const b = e.target.closest('[data-scope]'); if (!b || cur.t !== 'search') return;
    go({ t: 'search', q: cur.q, scope: b.dataset.scope || null }, { push: false });
  });
  F.status.addEventListener('input', e => {
    if (e.target.type !== 'range') return;
    prefs.iconSize = +e.target.value; persist();
    requestAnimationFrame(() => { F.content.style.setProperty('--is', iconSize() + 'px'); renderContent(); });
  });
  F.win.addEventListener('click', e => {
    const w = e.target.closest('[data-wc]');
    if (w && F.win.contains(w)) { e.stopPropagation(); wcAct(w.dataset.wc); return; }
    const t = e.target.closest('[data-act],[data-view],[data-nav],[data-sec]');
    if (!t || !F.win.contains(t)) return;
    if (t.dataset.sec) { const s = t.dataset.sec; prefs.sbClosed[s] = !prefs.sbClosed[s]; persist(); renderSidebar(); return; }
    if (t.dataset.view) { setView(t.dataset.view); return; }
    if (t.dataset.nav) { e.preventDefault(); const l = hashToLoc('#/' + t.dataset.nav); if (l) go(l); return; }
    finderAct(t.dataset.act, t, e);
  });
  $('.scrim', F.win).addEventListener('click', () => F.win.classList.remove('sbopen'));
  F.sb.addEventListener('contextmenu', e => {
    e.preventDefault();
    const a = e.target.closest('.sb-a'); if (!a) return;
    if (a.dataset.ctx) { const k = a.dataset.ctx, f = byKey(k); openMenu([{ label: 'Open', icon: 'folder', run: () => openItem(f) }, { label: 'Open in New Tab', icon: 'external', run: () => openItem(f, { newTab: true }) }, { sep: 1 }, { label: 'Get Info', icon: 'info', run: () => getInfo(k) }, { label: 'New Folder Inside', icon: 'folderplus', run: () => { go({ t: 'folder', id: f.id }); newFolder(f.id); } }, { sep: 1 }, { label: 'Move to Trash', icon: 'trash', run: () => trashItems([k]) }], { x: e.clientX, y: e.clientY, title: f.name }); }
    else if (a.dataset.nav === 'trash') openMenu([{ label: 'Open', icon: 'trash', run: () => go({ t: 'trash' }) }, { label: 'Empty Trash…', icon: 'trash', danger: true, disabled: !trashList().length, run: emptyTrash }], { x: e.clientX, y: e.clientY, title: 'Trash' });
  });
  // toolbar: drag the window, double-click to zoom
  F.tb.addEventListener('dblclick', e => { if (!e.target.closest('button,input,label,.cap')) zoomWin(F.win); });
}
function finderAct(act, t, e) {
  const r = t.getBoundingClientRect();
  const below = { x: r.left, y: r.bottom + 6 };
  switch (act) {
    case 'back': goBack(); break;
    case 'up': goUp(); break;
    case 'skin': openMenu(skinMenu(), { title: 'Style', x: r.left, y: r.top - 8, above: true }); break;
    case 'fwd': goFwd(); break;
    case 'sbopen': F.win.classList.toggle('sbopen'); break;
    case 'arrange': openMenu(arrangeItems(), Object.assign({ title: 'Sort By' }, below)); break;
    case 'actions': openMenu(actionsMenu(), Object.assign({ title: locTitle(cur) }, below)); break;
    case 'share': shareSel(); break;
    case 'preview': togglePreview(); break;
    case 'tagmenu':
      if (!sel.size) { toast('Select something to tag first'); break; }
      openMenu([{ header: 'Tags' }, { tags: tagState([...sel]), onTag: tg => toggleTag([...sel], tg) }], Object.assign({ title: 'Tags' }, below)); break;
    case 'cmdr': openCommander(); break;
    case 'terminal': openTerminal(); break;
    case 'settings': openSettings(); break;
    case 'about': openAbout(); break;
    case 'clearsearch': e.preventDefault(); clearSearch(); break;
    case 'newtab': window.open(location.href, '_blank'); break;
    case 'refresh': refreshAll(); break;
    case 'newmenu': openMenu([...newItems(true), { sep: 1 }, { label: 'Shortcut to this folder', icon: 'link', run: () => copyText(location.href, 'Link copied to the clipboard') }], Object.assign({ title: 'New' }, below)); break;
    case 'rename': if (sel.size === 1) startRename([...sel][0]); break;
    case 'delete': if (sel.size) trashItems([...sel]); break;
    case 'viewmenu': openMenu(viewItems(), Object.assign({ title: 'View' }, below)); break;
    case 'winlarge': setIconView(96); break;
    case 'searchtoggle': ubuSearch = !(ubuSearch || cur.t === 'search'); if (ubuSearch) { renderToolbar(); F.search.focus(); } else { clearSearch(); renderToolbar(); F.content.focus(); } break;
    case 'viewtoggle': setView(getView() === 'icons' ? 'list' : 'icons'); break;
    case 'viewopts': openMenu([...viewItems(), { sep: 1 }, { header: 'Sort' }, ...arrangeItems()], Object.assign({ title: 'View' }, below)); break;
    case 'hamburger': openMenu(actionsMenu(), Object.assign({ title: SITE.name }, below)); break;
    case 'export': exportFile(); break;
    case 'open-sel': openKeys([...sel]); break;
    case 'ql-sel': if (sel.size) showQL([...sel][0]); break;
  }
}
let ubuSearch = false;
function clearSearch() {
  F.search.value = ''; F.clr.hidden = true; ubuSearch = false;
  if (cur.t === 'search') go(searchOrigin || { t: 'folder', id: ROOT }, { push: false });
}
function focusSearch() { showFinder(); F.search.focus(); F.search.select(); }

let touchActive = false;
function onContentDown(e) {
  if (e.button === 2 || e.button === 1) return;
  if (e.target.closest('input,textarea,button,.pv,.lh')) return;
  const n = e.target.closest('.it');
  focusWin(F.win);
  if (!renaming) F.content.focus({ preventScroll: true });
  if (e.pointerType === 'touch') { touchDown(e, n); return; }
  if (renaming) commitRename();
  if (!n) {
    if (!(e.metaKey || e.ctrlKey || e.shiftKey)) { sel.clear(); syncSel(); }
    const v = getView();
    if (v === 'icons' || v === 'list') startMarquee(e);
    return;
  }
  const k = n.dataset.key;
  if (e.metaKey || e.ctrlKey) { sel.has(k) ? sel.delete(k) : sel.add(k); anchorKey = focusKey = k; syncSel(); return; }
  if (e.shiftKey && anchorKey && order.includes(anchorKey)) { rangeSelect(anchorKey, k); focusKey = k; syncSel(); return; }
  const wasSel = sel.has(k);
  if (!wasSel) selectOnly(k);
  focusKey = k;
  const sx = e.clientX, sy = e.clientY;
  let dragging = false;
  const mv = ev => {
    if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 5) {
      if (!sel.has(k)) return;
      dragging = true; startDrag(ev, [...sel], n);
    }
    if (dragging) dragMove(ev);
  };
  const up = ev => {
    off();
    if (dragging) { dragEnd(ev); return; }
    if (wasSel && sel.size > 1) selectOnly(k);
    columnClick(n, k);
  };
  const cancel = () => { off(); if (dragging) dragCancel(); };
  const off = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}
function columnClick(n, k) {
  const col = n.closest('.col'); if (!col) return;
  const it = byKey(k); if (!it) return;
  if (it.kind === 'folder') { go({ t: 'folder', id: it.id }, { push: false, keepScroll: true }); return; }
  const fid = col.dataset.fid;
  if (fid && !(cur.t === 'folder' && cur.id === fid)) go({ t: 'folder', id: fid }, { push: false, keepScroll: true, select: [k] });
}
function touchDown(e, n) {
  if (!n) { if (sel.size) { sel.clear(); syncSel(); } return; }
  const k = n.dataset.key, sx = e.clientX, sy = e.clientY;
  let lp = false, dragging = false, moved = false;
  touchActive = true;
  n.classList.add('press');
  const timer = setTimeout(() => {
    lp = true; touchLock = true;
    if (navigator.vibrate) navigator.vibrate(8);
    n.classList.remove('press'); n.classList.add('lifted');
    if (!sel.has(k)) selectOnly(k);
  }, 430);
  const mv = ev => {
    const d = Math.hypot(ev.clientX - sx, ev.clientY - sy);
    if (!lp) { if (d > 10) { moved = true; clearTimeout(timer); n.classList.remove('press'); } return; }
    if (!dragging && d > 8) { dragging = true; n.classList.remove('lifted'); startDrag(ev, [...sel], n); }
    if (dragging) dragMove(ev);
  };
  const end = ev => {
    clearTimeout(timer); off();
    touchLock = false;
    setTimeout(() => { touchActive = false; }, 400);
    n.classList.remove('press', 'lifted');
    if (dragging) { dragEnd(ev); return; }
    if (lp) { openMenu(itemMenu([...sel]), { x: ev.clientX, y: ev.clientY, title: sel.size === 1 ? nameOf(byKey(k)) : count(sel.size, 'item') }); return; }
    if (!moved) { selectOnly(k); openItem(byKey(k)); }
  };
  const cancel = () => { clearTimeout(timer); off(); touchLock = false; touchActive = false; n.classList.remove('press', 'lifted'); if (dragging) dragCancel(); };
  const off = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', cancel); };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', cancel);
}

/* ---- marquee */
function startMarquee(e) {
  const c = F.content;
  const cr = c.getBoundingClientRect();
  const ox = e.clientX - cr.left + c.scrollLeft, oy = e.clientY - cr.top + c.scrollTop;
  const base = new Set(e.metaKey || e.ctrlKey || e.shiftKey ? sel : []);
  const rects = $$('.it', c).map(n => {
    const r = ($('.ic', n) || n).getBoundingClientRect();
    const l = $('.lb > span', n);
    const r2 = l ? l.getBoundingClientRect() : r;
    return { k: n.dataset.key, x1: Math.min(r.left, r2.left) - cr.left + c.scrollLeft, y1: r.top - cr.top + c.scrollTop, x2: Math.max(r.right, r2.right) - cr.left + c.scrollLeft, y2: r2.bottom - cr.top + c.scrollTop };
  });
  let box = null, raf = 0;
  const mv = ev => {
    const cr2 = c.getBoundingClientRect();
    if (ev.clientY > cr2.bottom - 16) c.scrollTop += 12; else if (ev.clientY < cr2.top + 16) c.scrollTop -= 12;
    const x = ev.clientX - cr2.left + c.scrollLeft, y = ev.clientY - cr2.top + c.scrollTop;
    if (!box) { if (Math.hypot(x - ox, y - oy) < 4) return; box = document.createElement('div'); box.className = 'marq'; c.append(box); }
    const L = Math.min(x, ox), T = Math.min(y, oy), W = Math.abs(x - ox), H = Math.abs(y - oy);
    Object.assign(box.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' });
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      sel.clear(); base.forEach(k => sel.add(k));
      for (const r of rects) if (r.x1 < L + W && r.x2 > L && r.y1 < T + H && r.y2 > T) sel.add(r.k);
      syncSel();
    });
  };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (box) box.remove(); const last = [...sel].pop(); if (last) focusKey = anchorKey = last; };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}

/* ---- drag & drop */
let drag = null;
function startDrag(e, keys, srcEl) {
  closeMenus();
  const items = keys.map(byKey).filter(Boolean);
  if (!items.length) return;
  const g = document.createElement('div');
  g.className = 'ghost';
  g.innerHTML = `<div class="gstack">${items.slice(0, 3).map((it, i) => `<span style="--i:${i}">${iconFor(it, 60)}</span>`).join('')}</div><div class="glb">${esc(nameOf(items[0]))}</div>${items.length > 1 ? `<b class="gbadge">${items.length}</b>` : ''}`;
  document.body.append(g);
  const ir = ($('.ic', srcEl) || srcEl).getBoundingClientRect();
  const ox = clamp(e.clientX - ir.left - (ir.width - 64) / 2, 0, 64) + 28, oy = clamp(e.clientY - ir.top, 0, 64);
  drag = { keys, items, g, sx: e.clientX, sy: e.clientY, ox, oy, el: null, spec: null, bg: false, spring: 0, src: locKey(cur) };
  keys.forEach(k => { const n = $(`[data-key="${cssq(k)}"]`, F.content); if (n) n.classList.add('ghosting'); });
  document.body.classList.add('dragging');
  dragMove(e);
}
function validDrop(spec) {
  const i = spec.indexOf(':'), type = i < 0 ? spec : spec.slice(0, i), id = i < 0 ? '' : spec.slice(i + 1);
  if (type === 'folder') {
    if (drag.keys.includes(kf(id))) return false;
    if (drag.items.some(it => it.kind === 'folder' && isInside(id, it.id))) return false;
    if (drag.items.every(it => parentOf(it) === id && !it.trashed)) return false;
    return true;
  }
  if (type === 'trash') return drag.items.some(it => !it.trashed);
  return type === 'tag';
}
function dropTargetAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  let t = el.closest('[data-drop]');
  if (!t) { const n = el.closest('.it[data-key^="f:"]'); if (n && F.content.contains(n) && !n.classList.contains('ghosting')) t = n; }
  if (t) {
    const spec = t.dataset.drop || ('folder:' + t.dataset.key.slice(2));
    return validDrop(spec) ? { el: t, spec } : { el: null, spec: null, bg: !!el.closest('.content') };
  }
  return el.closest('.content') ? { el: null, spec: null, bg: true } : null;
}
function dragMove(e) {
  if (!drag) return;
  drag.g.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
  const t = dropTargetAt(e.clientX, e.clientY);
  const el = t ? t.el : null;
  drag.bg = !!(t && t.bg);
  if (el !== drag.el) {
    if (drag.el) drag.el.classList.remove('drop');
    clearTimeout(drag.spring);
    drag.el = el; drag.spec = t ? t.spec : null;
    if (el) {
      el.classList.add('drop');
      if (drag.spec && drag.spec.startsWith('folder:') && !el.closest('#dock')) {
        const fid = drag.spec.slice(7);
        drag.spring = setTimeout(() => springOpen(fid, el), 900);
      }
    }
  }
  const cr = F.content.getBoundingClientRect();
  if (e.clientX > cr.left && e.clientX < cr.right) {
    if (e.clientY > cr.bottom - 24 && e.clientY < cr.bottom + 10) F.content.scrollTop += 14;
    else if (e.clientY < cr.top + 24 && e.clientY > cr.top - 10) F.content.scrollTop -= 14;
  }
}
function springOpen(fid, el) {
  if (!drag) return;
  el.classList.add('spring');
  setTimeout(() => {
    if (!drag) return;
    el.classList.remove('drop', 'spring');
    drag.el = null; drag.spec = null;
    go({ t: 'folder', id: fid });
    if (isM()) F.win.classList.remove('sbopen');
  }, 260);
}
function cleanupDrag() {
  document.body.classList.remove('dragging');
  $$('.ghosting').forEach(n => n.classList.remove('ghosting'));
  $$('.drop').forEach(n => n.classList.remove('drop'));
}
function dragEnd(e) {
  const d = drag; drag = null;
  if (!d) return;
  clearTimeout(d.spring);
  cleanupDrag();
  const spec = d.spec;
  if (spec) {
    d.g.remove();
    const i = spec.indexOf(':'), type = i < 0 ? spec : spec.slice(0, i), id = spec.slice(i + 1);
    if (type === 'folder') moveItems(d.keys, id);
    else if (type === 'trash') trashItems(d.keys);
    else if (type === 'tag') toggleTag(d.keys, id);
    return;
  }
  if (d.bg && cur.t === 'folder') {
    if (locKey(cur) !== d.src) {
      d.g.remove();
      moveItems(d.keys, cur.id, isFree() ? pointToCell(e) : null);
      return;
    }
    if (isFree() && lastLayout) { d.g.remove(); reposition(d, e); return; }
  }
  // nowhere to go: fly back
  d.g.classList.add('back');
  d.g.style.transform = `translate(${d.sx - d.ox}px, ${d.sy - d.oy}px)`;
  setTimeout(() => d.g.remove(), 260);
}
function dragCancel() { if (!drag) return; const d = drag; drag = null; clearTimeout(d.spring); cleanupDrag(); d.g.remove(); }
function pointToCell(e) {
  const { cw, ch } = cellSize(), cr = F.content.getBoundingClientRect();
  return { x: Math.max(0, (e.clientX - cr.left + F.content.scrollLeft - PAD_X - cw / 2) / cw), y: Math.max(0, (e.clientY - cr.top + F.content.scrollTop - PAD_Y - 30) / ch) };
}
function reposition(d, e) {
  const lay = lastLayout, fid = cur.id;
  snap('Move');
  const P = POS[fid] = POS[fid] || {};
  for (const [k, p] of lay.pos) if (!P[k]) P[k] = { x: p.x, y: p.y };
  const dx = (e.clientX - d.sx) / lay.cw, dy = (e.clientY - d.sy) / lay.ch;
  for (const k of d.keys) {
    const p = lay.pos.get(k); if (!p) continue;
    P[k] = { x: round2(clamp(p.x + dx, 0, lay.cols - 1)), y: round2(Math.max(0, p.y + dy)) };
  }
  savePos(); renderContent();
}

/* ================================================================ MENUS */
let MS = null, subT = 0;
function openMenu(items, o = {}) {
  closeMenus(); closeSheet();
  items = items.filter(Boolean);
  if (isM()) { openSheet(items, o.title); return; }
  const el = menuEl(items, 0);
  if (o.cls) el.classList.add(o.cls);
  document.body.append(el);
  placeMenu(el, o.x || 0, o.above ? Math.max(6, (o.y || 0) - el.offsetHeight) : (o.y || 0));
  MS = { levels: [{ el, items, cur: null }], owner: o.owner || null, onClose: o.onClose };
  if (o.owner) o.owner.classList.add('open');
}
function menuEl(items, level) {
  const el = document.createElement('div');
  el.className = 'menu'; el.setAttribute('role', 'menu');
  items.forEach(it => {
    if (!it) return;
    if (it.sep) { if (el.lastElementChild && !el.lastElementChild.classList.contains('msep')) el.insertAdjacentHTML('beforeend', '<div class="msep"></div>'); return; }
    if (it.header) { el.insertAdjacentHTML('beforeend', `<div class="mhd">${esc(it.header)}</div>`); return; }
    if (it.row) {
      const row = elFrom(`<div class="mrow">${it.row.map((b, i) => `<button data-ri="${i}" title="${esc(b.label)}" aria-label="${esc(b.label)}"${b.disabled ? ' disabled' : ''}>${ic(b.icon)}</button>`).join('')}</div>`);
      row.addEventListener('click', e => { const b = e.target.closest('[data-ri]'); if (!b || b.disabled) return; const r = it.row[+b.dataset.ri]; closeMenus(); if (r.run) r.run(); });
      el.append(row); el.insertAdjacentHTML('beforeend', '<div class="msep"></div>'); return;
    }
    if (it.tags) {
      const row = elFrom(`<div><div class="mtags">${TAGS.map(t => `<button data-tag="${t.id}" class="${it.tags[t.id] || ''}" style="background:${t.c}" aria-label="${esc(t.name)}"></button>`).join('')}</div><div class="mtag-lb"></div></div>`);
      const lb = $('.mtag-lb', row);
      row.addEventListener('pointerover', e => { const b = e.target.closest('[data-tag]'); lb.textContent = b ? (it.tags[b.dataset.tag] === 'has' ? `Remove “${tagName(b.dataset.tag)}”` : `Tag “${tagName(b.dataset.tag)}”`) : ''; });
      row.addEventListener('pointerleave', () => { lb.textContent = ''; });
      row.addEventListener('click', e => { const b = e.target.closest('[data-tag]'); if (!b) return; closeMenus(); it.onTag(b.dataset.tag); });
      el.append(row); return;
    }
    const d = document.createElement('div');
    d.className = 'mi' + (it.disabled ? ' dis' : '') + (it.danger ? ' danger' : '');
    d.setAttribute('role', 'menuitem');
    const lead = it.checked ? '<span class="mck">✓</span>' : it.iconHTML ? `<span class="mic" style="display:grid;place-items:center">${it.iconHTML}</span>` : it.icon ? ic(it.icon, 'mic') : '<span class="mic"></span>';
    d.innerHTML = `${lead}<span class="ml"${it.indent ? ` style="padding-left:${it.indent * 14}px"` : ''}>${esc(it.label)}</span>${it.sc ? `<span class="msc">${esc(scText(it.sc))}</span>` : ''}${it.sub ? ic('fwd', 'marr') : ''}`;
    d._it = it;
    el.append(d);
  });
  if (el.lastElementChild && el.lastElementChild.classList.contains('msep')) el.lastElementChild.remove();
  el.addEventListener('pointermove', e => { const d = e.target.closest('.mi'); if (d) menuHover(level, d); });
  el.addEventListener('click', e => { const d = e.target.closest('.mi'); if (d) menuActivate(level, d); });
  el.addEventListener('contextmenu', e => e.preventDefault());
  return el;
}
function setActive(level, d) {
  const L = MS && MS.levels[level]; if (!L) return;
  if (L.cur && L.cur !== d) L.cur.classList.remove('on');
  if (d) d.classList.add('on');
  L.cur = d;
}
function menuHover(level, d) {
  if (!MS || !MS.levels[level] || MS.levels[level].cur === d) return;
  setActive(level, d);
  clearTimeout(subT);
  const deeper = MS.levels[level + 1];
  if (deeper && deeper.parent === d) return;
  subT = setTimeout(() => { if (!MS) return; closeFrom(level + 1); if (d._it.sub && !d._it.disabled) openSub(level, d); }, deeper ? 140 : 90);
}
function openSub(level, d) {
  closeFrom(level + 1);
  const it = d._it; if (!it.sub || it.disabled) return;
  const items = (typeof it.sub === 'function' ? it.sub() : it.sub).filter(Boolean);
  const el = menuEl(items, level + 1);
  document.body.append(el);
  const r = d.getBoundingClientRect();
  placeMenu(el, r.right + 4, r.top - 5, r.left - 4);
  MS.levels.push({ el, items, cur: null, parent: d });
  setActive(level, d);
}
function closeFrom(level) { while (MS && MS.levels.length > level) MS.levels.pop().el.remove(); }
function menuActivate(level, d) {
  const it = d._it; if (it.disabled) return;
  if (it.sub) { openSub(level, d); return; }
  closeMenus();
  if (it.run) it.run();
}
function closeMenus() {
  clearTimeout(subT);
  if (!MS) return;
  const m = MS; MS = null;
  m.levels.forEach(l => l.el.remove());
  if (m.owner) m.owner.classList.remove('open');
  if (m.onClose) m.onClose();
}
function placeMenu(el, x, y, altX) {
  const w = el.offsetWidth, h = el.offsetHeight, W = innerWidth, H = innerHeight;
  if (x + w > W - 6) x = altX != null ? altX - w : W - w - 6;
  if (y + h > H - 6) y = Math.max(MB + 4, H - h - 6);
  el.style.left = Math.max(6, x) + 'px'; el.style.top = Math.max(4, y) + 'px';
}
function menuKey(e) {
  const lvl = MS.levels.length - 1, L = MS.levels[lvl];
  const opts = $$('.mi:not(.dis)', L.el);
  const i = opts.indexOf(L.cur);
  const k = e.key;
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    e.preventDefault();
    if (!opts.length) return;
    const n = k === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length;
    setActive(lvl, opts[n]);
  } else if (k === 'ArrowRight') {
    e.preventDefault();
    if (L.cur && L.cur._it.sub) { openSub(lvl, L.cur); const nl = MS.levels[lvl + 1]; const f = nl && $('.mi:not(.dis)', nl.el); if (f) setActive(lvl + 1, f); }
    else if (MS.owner) mbStep(1);
  } else if (k === 'ArrowLeft') {
    e.preventDefault();
    if (lvl > 0) closeFrom(lvl); else if (MS.owner) mbStep(-1);
  } else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (L.cur) menuActivate(lvl, L.cur); }
  else if (k === 'Escape') { e.preventDefault(); closeMenus(); }
}
document.addEventListener('pointerdown', e => {
  if (MS && !e.target.closest('.menu') && !(MS.owner && MS.owner.contains(e.target))) closeMenus();
}, true);

/* ---- mobile action sheet */
let SH = null;
function openSheet(items, title) {
  closeSheet();
  const wrap = elFrom('<div class="sheet-wrap"><div class="sheet"></div><button class="sheet-x">Cancel</button></div>');
  const sh = wrap.firstElementChild;
  const stack = [];
  const fill = (list, ttl) => {
    sh._list = list;
    sh.innerHTML = (ttl || stack.length ? `<div class="sheet-hd">${stack.length ? `<button class="tbtn" data-back aria-label="Back">${ic('back')}</button>` : ''}<div><b>${esc(ttl || '')}</b></div></div>` : '') +
      list.map((it, i) => {
        if (!it || it.sep || it.header) return '';
        if (it.tags) return `<div class="si-tags">${TAGS.map(t => `<button data-tag="${t.id}" class="${it.tags[t.id] === 'has' ? 'has' : ''}" style="background:${t.c}" aria-label="${esc(t.name)}"></button>`).join('')}</div>`;
        return `<button class="si${it.disabled ? ' dis' : ''}${it.danger ? ' danger' : ''}" data-i="${i}">${it.iconHTML || (it.icon ? ic(it.icon) : '<span style="width:20px"></span>')}<span class="ml">${esc(it.label)}</span>${it.checked ? '<span class="mck">✓</span>' : ''}${it.sub ? ic('fwd') : ''}</button>`;
      }).join('');
  };
  fill(items, title);
  wrap.addEventListener('click', e => {
    if (e.target === wrap || e.target.closest('.sheet-x')) { closeSheet(); return; }
    if (e.target.closest('[data-back]')) { const p = stack.pop(); fill(p.list, p.title); return; }
    const t = e.target.closest('[data-tag]');
    if (t) { const it = sh._list.find(x => x && x.tags); closeSheet(); it.onTag(t.dataset.tag); return; }
    const s = e.target.closest('.si'); if (!s || s.classList.contains('dis')) return;
    const it = sh._list[+s.dataset.i];
    if (it.sub) { stack.push({ list: sh._list, title: $('.sheet-hd b', sh) ? $('.sheet-hd b', sh).textContent : title }); fill((typeof it.sub === 'function' ? it.sub() : it.sub).filter(Boolean), it.label); return; }
    closeSheet();
    if (it.run) it.run();
  });
  document.body.append(wrap);
  SH = wrap;
}
function closeSheet() { if (SH) { SH.remove(); SH = null; } }

/* ---- menu definitions */
function folderTargets(onPick, excludeKeys = []) {
  const ex = excludeKeys.map(byKey).filter(it => it && it.kind === 'folder').map(f => f.id);
  const out = [];
  const walk = (fid, depth) => {
    const f = db.folders.get(fid);
    if (!f || f.trashed || ex.some(id => isInside(fid, id))) return;
    out.push({ label: f.name, iconHTML: folderIcon(f, 15), indent: depth, run: () => onPick(fid) });
    [...db.folders.values()].filter(x => x.parent === fid && x.id !== ROOT).sort(byOrd).forEach(x => walk(x.id, depth + 1));
  };
  walk(ROOT, 0);
  return out;
}
function itemMenu(keys) {
  const items = keys.map(byKey).filter(Boolean);
  if (!items.length) return [];
  const one = items.length === 1 ? items[0] : null;
  const inTrash = items.some(isTrashedDeep);
  const pages = items.filter(i => i.kind === 'page');
  const isRoot = one && one.id === ROOT;
  const sk = skin();
  const open = { label: one ? 'Open' : `Open ${items.length} items`, icon: one && one.kind === 'folder' ? 'folder' : 'external', sc: sk === 'mac' ? '⌘O' : 'Enter', run: () => openKeys(keys) };
  const newTab = pages.length ? { label: sk === 'mac' ? 'Open in New Tab' : sk === 'win' ? 'Open in new tab' : 'Open in New Tab', icon: 'plus', sc: sk === 'ubuntu' ? 'Ctrl+Enter' : '', run: () => openKeys(keys, true) } : null;
  const rename = one && !isRoot ? { label: L('rename'), icon: 'pencil', sc: sk === 'mac' ? '' : 'F2', run: () => { if (isM()) renamePrompt(keys[0]); else startRename(keys[0]); } } : null;
  const link = one ? () => copyText(one.kind === 'page' ? absUrl(hrefOf(one)) : location.origin + location.pathname + locToHash({ t: 'folder', id: one.id }), 'Link copied to the clipboard') : null;
  const moveTo = isRoot || inTrash ? null : { label: sk === 'mac' ? 'Move To' : sk === 'win' ? 'Move to' : 'Move to…', icon: 'folder', sub: () => folderTargets(fid => moveItems(keys, fid), keys) };
  const del = inTrash || isRoot ? null : { label: L('del'), icon: 'trash', sc: sk === 'mac' ? '⌘⌫' : 'Delete', run: () => trashItems(keys) };
  const restore = inTrash ? { label: L('putBack'), icon: 'restore', run: () => putBack(keys) } : null;
  const delNow = inTrash ? { label: L('delNow'), icon: 'x', danger: true, run: () => deleteForever(keys) } : null;
  const props = { label: L('info'), icon: 'info', sc: sk === 'mac' ? '⌘I' : sk === 'win' ? 'Alt+Enter' : 'Ctrl+I', run: () => keys.forEach(getInfo) };
  const fav = items.every(it => (it.tags || []).includes('red'));
  const edit = one && canEdit(one) ? { label: sk === 'win' ? 'Edit in Notepad' : sk === 'ubuntu' ? 'Open With Text Editor' : 'Edit in TextEdit', icon: 'pencil', run: () => openEditor(one.id) } : null;
  const dl = one && one.kind === 'page' && !linkOf(one) ? { label: 'Download', icon: 'download', run: () => downloadItem(one) } : null;
  if (sk === 'win') return [
    { row: [
      { icon: 'link', label: 'Copy link', disabled: !one, run: link },
      { icon: 'pencil', label: 'Rename', disabled: !rename, run: rename && rename.run },
      { icon: 'share', label: 'Share', run: shareSel },
      { icon: 'trash', label: 'Delete', disabled: !del, run: del && del.run },
    ] },
    open, newTab,
    one && one.kind === 'page' ? { label: 'Preview', icon: 'eye', sc: 'Space', run: () => showQL(keys[0]) } : null,
    edit, dl,
    restore, delNow,
    { sep: 1 },
    isRoot ? null : { label: fav ? 'Remove from Favorites' : 'Add to Favorites', icon: 'star', run: () => toggleTag(keys, 'red') },
    moveTo,
    one ? { label: 'Copy as path', icon: 'copy', sc: 'Ctrl+Shift+C', run: () => copyText(one.kind === 'page' ? one.file : 'files/' + (one.id === ROOT ? '' : one.id), 'Path copied to the clipboard') } : null,
    one && one.kind === 'page' && cur.t !== 'folder' ? { label: 'Open file location', icon: 'folder', run: () => go({ t: 'folder', id: one.folder }, { select: keys }) } : null,
    { sep: 1 },
    props,
  ];
  if (sk === 'ubuntu') return [
    open, newTab, edit,
    { sep: 1 },
    restore, delNow,
    moveTo,
    one && one.kind === 'page' && cur.t !== 'folder' ? { label: 'Open Item Location', icon: 'folder', run: () => go({ t: 'folder', id: one.folder }, { select: keys }) } : null,
    { sep: 1 },
    rename,
    one ? { label: 'Copy Link', icon: 'link', run: link } : null,
    dl,
    del,
    { sep: 1 },
    isRoot ? null : { label: fav ? 'Unstar' : 'Star', icon: 'star', run: () => toggleTag(keys, 'red') },
    { sep: 1 },
    props,
  ];
  return [
    open, newTab, edit,
    { sep: 1 },
    restore, delNow, del,
    { sep: 1 },
    props, rename,
    { label: one ? `Quick Look “${trunc(nameOf(one), 22)}”` : `Quick Look ${items.length} Items`, icon: 'eye', sc: 'Space', run: () => showQL(keys[0]) },
    { sep: 1 },
    one ? { label: one.kind === 'page' ? 'Copy Link' : 'Copy Link to Folder', icon: 'link', run: link } : null,
    dl,
    moveTo,
    one && one.kind === 'page' && one.folder !== cur.id && cur.t !== 'folder' ? { label: 'Show in Enclosing Folder', icon: 'search', run: () => go({ t: 'folder', id: one.folder }, { select: keys }) } : null,
    { sep: 1 },
    isRoot ? null : { tags: tagState(keys), onTag: t => toggleTag(keys, t) },
  ];
}
function setIconView(sz) { prefs.iconSize = sz; persist(); setView('icons'); }
const WIN_VIEWS = [
  ['Extra large icons', 'grid', v => v === 'icons' && prefs.iconSize >= 112, () => setIconView(128)],
  ['Large icons', 'grid', v => v === 'icons' && prefs.iconSize >= 80 && prefs.iconSize < 112, () => setIconView(96)],
  ['Medium icons', 'grid', v => v === 'icons' && prefs.iconSize < 80, () => setIconView(64)],
  ['Small icons', 'smallicons', v => v === 'compact', () => setView('compact')],
  ['List', 'list', v => v === 'wlist', () => setView('wlist')],
  ['Details', 'details', v => v === 'list', () => setView('list')],
  ['Tiles', 'tiles', v => v === 'tiles', () => setView('tiles')],
  ['Content', 'content', v => v === 'content', () => setView('content')],
];
function viewItems() {
  const v = getView(), sk = skin();
  if (sk === 'win') return [
    ...WIN_VIEWS.filter((x, i) => !isM() || i < 6).map(([l, i, on, run], n) => ({ label: l, icon: i, checked: on(v), sc: `Ctrl+Shift+${n + 1}`, run })),
    isM() ? null : { sep: 1 },
    isM() ? null : { label: 'Preview pane', icon: 'pane', checked: !!prefs.preview, sc: 'Alt+P', run: togglePreview },
    isM() ? null : { label: 'Navigation pane', icon: 'sidebar', checked: !!prefs.sidebar, run: toggleSidebar },
    isM() ? null : { label: 'Status bar', icon: 'minus', checked: !!prefs.statusbar, run: () => { prefs.statusbar = !prefs.statusbar; persist(); render(); } },
  ];
  if (sk === 'ubuntu') return [
    { label: 'Grid', icon: 'grid', checked: v === 'icons', sc: 'Ctrl+1', run: () => setView('icons') },
    { label: 'List', icon: 'list', checked: v === 'list', sc: 'Ctrl+2', run: () => setView('list') },
  ];
  return [['icons', 'as Icons', 'grid', '⌘1'], ['list', 'as List', 'list', '⌘2'], ['columns', 'as Columns', 'columns', '⌘3'], ['gallery', 'as Gallery', 'gallery', '⌘4']]
    .filter(x => !(isM() && x[0] === 'columns'))
    .map(([id, l, i, sc]) => ({ label: l, icon: i, checked: v === id, sc, run: () => setView(id) }));
}
function arrangeItems() {
  const v = getView(), canFree = v === 'icons' && !isM() && cur.t === 'folder';
  const free = canFree && prefs.arrange === 'none', s = prefs.sort, dl = SORT_DIR[s.key] || SORT_DIR.name;
  return [
    skin() === 'win' ? { header: 'Sort by' } : null,
    canFree ? { label: 'None (Drag Freely)', checked: free, run: () => { prefs.arrange = 'none'; persist(); renderContent(); renderStatus(); renderToolbar(); } } : null,
    canFree ? { sep: 1 } : null,
    ...SORTS.map(([k, l]) => ({ label: l, checked: !free && s.key === k, run: () => setSort(k, k === s.key ? s.dir : 1) })),
    { sep: 1 },
    { label: dl[0], checked: !free && s.dir > 0, disabled: free, run: () => setSort(s.key, 1) },
    { label: dl[1], checked: !free && s.dir < 0, disabled: free, run: () => setSort(s.key, -1) },
    { sep: 1 },
    { label: 'Keep Folders on Top', checked: !!prefs.foldersFirst, disabled: s.key === 'kind' && !free, run: () => { prefs.foldersFirst = !prefs.foldersFirst; persist(); renderContent(); } },
  ];
}
function cleanUpByItems() {
  return SORTS.map(([k, l]) => ({ label: l, run: () => cleanUp(k) }));
}
function skinMenu() {
  return [
    { header: 'Style' },
    { label: `Automatic (${OS_NAME[SYS_OS]})`, checked: !prefs.skin, run: () => setSkin('') },
    { sep: 1 },
    ...SKINS.map(([id, n]) => ({ label: n, checked: prefs.skin === id, run: () => setSkin(id) })),
    { sep: 1 },
    { header: 'Appearance' },
    ...themeItems(),
  ];
}
function themeItems() {
  return [['auto', 'Auto', 'auto'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']].map(([k, l, i]) => ({ label: l, icon: i, checked: prefs.theme === k, run: () => setTheme(k) }));
}
function bgMenu() {
  const inFolder = cur.t === 'folder', sk = skin();
  const props = { label: L('info'), icon: 'info', disabled: !inFolder, run: () => getInfo(kf(cur.id)) };
  const empty = cur.t === 'trash' ? { label: L('empty'), icon: 'trash', danger: true, disabled: !trashList().length, run: emptyTrash } : null;
  if (sk === 'win') return [
    { label: 'View', icon: 'grid', sub: viewItems },
    { label: 'Sort by', icon: 'sort', sub: arrangeItems },
    { label: 'Refresh', icon: 'reload', run: refreshAll },
    { sep: 1 },
    empty,
    { label: 'New', icon: 'plus', disabled: !inFolder, sub: () => newItems(true) },
    { sep: 1 },
    props,
    { sep: 1 },
    { label: 'Open in Terminal', icon: 'terminal', run: openTerminal },
    { label: 'Commander', icon: 'cmd', sc: 'Ctrl+K', run: () => openCommander() },
  ];
  if (sk === 'ubuntu') return [
    { label: L('newFolder'), icon: 'folderplus', sc: 'Shift+Ctrl+N', disabled: !inFolder, run: () => isM() ? newFolderPrompt() : newFolder() },
    { label: 'New Document', icon: 'plus', disabled: !inFolder, sub: () => newItems(false) },
    { sep: 1 },
    { label: 'Select All', icon: 'check', sc: 'Ctrl+A', run: selectAll },
    { sep: 1 },
    { label: 'View', icon: 'grid', sub: viewItems },
    { label: 'Sort', icon: 'sort', sub: arrangeItems },
    empty,
    { sep: 1 },
    { label: 'Open in Terminal', icon: 'terminal', run: openTerminal },
    { sep: 1 },
    props,
  ];
  return [
    { label: 'New Folder', icon: 'folderplus', sc: '⌥⌘N', disabled: !inFolder, run: () => isM() ? newFolderPrompt() : newFolder() },
    { label: 'New File', icon: 'plus', disabled: !inFolder, sub: () => newItems(false) },
    { sep: 1 },
    props,
    { sep: 1 },
    { label: 'View', icon: 'grid', sub: viewItems },
    { label: 'Sort By', icon: 'sort', sub: arrangeItems },
    isM() ? null : { label: 'Clean Up', icon: 'broom', disabled: !inFolder || getView() !== 'icons', run: () => cleanUp() },
    isM() ? null : { label: 'Clean Up By', icon: 'sparkles', disabled: !inFolder, sub: cleanUpByItems },
    { sep: 1 },
    empty,
    { label: 'Commander…', icon: 'cmd', sc: '⌘K', run: () => openCommander() },
    { label: 'Settings…', icon: 'sliders', sc: '⌘,', run: openSettings },
  ];
}
function invertSel() { const s0 = new Set(sel); sel.clear(); order.forEach(k => { if (!s0.has(k)) sel.add(k); }); syncSel(); }
function actionsMenu() {
  const keys = [...sel], sk = skin();
  const make = { label: 'New', icon: 'plus', disabled: cur.t !== 'folder', sub: () => newItems(sk === 'win') };
  const styleSub = { label: 'Style', icon: 'palette', sub: () => [{ label: `Automatic (${OS_NAME[SYS_OS]})`, checked: !prefs.skin, run: () => setSkin('') }, { sep: 1 }, ...SKINS.map(([id, n]) => ({ label: n, checked: prefs.skin === id, run: () => setSkin(id) }))] };
  const tail = [
    { label: 'Commander', icon: 'cmd', sc: '⌘K', run: () => openCommander() },
    { label: 'Terminal', icon: 'terminal', sc: '⌃`', run: openTerminal },
    { label: 'Random Page', icon: 'shuffle', run: randomPage },
    styleSub,
    { label: 'Appearance', icon: 'auto', sub: themeItems },
  ];
  if (sk === 'win') return [
    isM() ? make : null,
    { label: 'Undo', icon: 'restore', sc: 'Ctrl+Z', disabled: !undos.length, run: undo },
    { sep: 1 },
    { label: 'Select all', icon: 'check', sc: 'Ctrl+A', run: selectAll },
    { label: 'Select none', icon: 'x', disabled: !keys.length, run: () => { sel.clear(); syncSel(); } },
    { label: 'Invert selection', icon: 'shuffle', run: invertSel },
    { sep: 1 },
    ...tail,
    { sep: 1 },
    dirty ? { label: 'Export changes (manifest.js)', icon: 'download', run: exportFile } : null,
    { label: "What's new", icon: 'whatsnew', run: openNotes },
    { label: 'Options', icon: 'sliders', run: openSettings },
    { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
  ];
  if (sk === 'ubuntu') return [
    { label: 'New Window', icon: 'external', run: () => window.open(location.href, '_blank') },
    { label: L('newFolder'), icon: 'folderplus', sc: 'Shift+Ctrl+N', disabled: cur.t !== 'folder', run: () => isM() ? newFolderPrompt() : newFolder() },
    make,
    { sep: 1 },
    { label: 'Undo', icon: 'restore', sc: 'Ctrl+Z', disabled: !undos.length, run: undo },
    { label: 'Select All', icon: 'check', sc: 'Ctrl+A', run: selectAll },
    { sep: 1 },
    ...tail,
    { sep: 1 },
    dirty ? { label: 'Export Changes', icon: 'download', run: exportFile } : null,
    { label: 'Preferences', icon: 'sliders', run: openSettings },
    { label: 'Keyboard Shortcuts', icon: 'keyboard', sc: 'Ctrl+?', run: openShortcuts },
    { label: "What's New", icon: 'whatsnew', run: openNotes },
    { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
  ];
  return [
    { label: 'New Folder', icon: 'folderplus', disabled: cur.t !== 'folder', run: () => isM() ? newFolderPrompt() : newFolder() },
    make,
    keys.length ? { label: 'Get Info', icon: 'info', run: () => keys.forEach(getInfo) } : { label: 'Get Info', icon: 'info', disabled: cur.t !== 'folder', run: () => getInfo(kf(cur.id)) },
    keys.length ? { label: 'Move to Trash', icon: 'trash', run: () => trashItems(keys) } : null,
    { sep: 1 },
    { label: 'View', icon: 'grid', sub: viewItems },
    { label: 'Sort By', icon: 'sort', sub: arrangeItems },
    isM() ? null : { label: 'Clean Up', icon: 'broom', disabled: !isFree(), run: () => cleanUp() },
    { sep: 1 },
    ...tail,
    isM() ? null : { label: prefs.preview ? 'Hide Preview' : 'Show Preview', icon: 'pane', sc: '⇧⌘P', run: togglePreview },
    isM() ? null : { label: prefs.sidebar ? 'Hide Sidebar' : 'Show Sidebar', icon: 'sidebar', sc: '⌃⌘S', run: toggleSidebar },
    { sep: 1 },
    dirty ? { label: 'Export manifest.js', icon: 'download', run: exportFile } : null,
    { label: "What's New", icon: 'whatsnew', run: openNotes },
    { label: 'Settings…', icon: 'sliders', sc: '⌘,', run: openSettings },
    { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
  ];
}
async function renamePrompt(k) {
  const it = byKey(k); if (!it) return;
  const v = await macAlert({ title: 'Rename', input: nameOf(it), ok: 'Rename' });
  if (typeof v === 'string') { renameItem(k, v); render(); renderDock(); renderWidgets(); }
}
async function newFolderPrompt() {
  const v = await macAlert({ title: 'New Folder', input: 'untitled folder', ok: 'Create' });
  if (typeof v === 'string' && v.trim()) { newFolder(cur.id, v.trim()); render(); }
}

/* ============================================================== MENU BAR */
const MB_MENUS = ['logo', 'app', 'file', 'edit', 'view', 'go', 'window', 'help'];
function renderMenubar() {
  const mb = $('#menubar');
  mb.innerHTML = `<button class="mb-i mb-logo" data-menu="logo" aria-label="${esc(SITE.name)} menu">${ic('code')}</button><button class="mb-i app" data-menu="app">${esc(appName())}</button>${['File', 'Edit', 'View', 'Go', 'Window', 'Help'].map((n, i) => `<button class="mb-i${i > 3 ? ' opt' : ''}" data-menu="${n.toLowerCase()}">${n}</button>`).join('')}
  <div class="mb-r"><button class="mb-i" data-mbact="theme" title="Appearance">${ic(prefs.theme === 'dark' ? 'moon' : prefs.theme === 'light' ? 'sun' : 'auto')}</button><button class="mb-i" data-mbact="cmdr" title="Commander (${scText('⌘K')})">${ic('search')}</button><span class="mb-i mb-clock"></span></div>`;
  tickClock();
}
function appName() {
  const w = activeWin && activeWin.dataset.win;
  return w === 'terminal' ? 'Terminal' : w === 'settings' ? 'Settings' : 'Finder';
}
function mbMenu(name) {
  const keys = [...sel], one = keys.length === 1 ? byKey(keys[0]) : null, has = keys.length > 0;
  const lastU = undos[undos.length - 1];
  switch (name) {
    case 'logo': return [
      { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
      { sep: 1 },
      { label: 'Settings…', icon: 'sliders', sc: '⌘,', run: openSettings },
      { label: 'Appearance', icon: 'auto', sub: themeItems },
      { sep: 1 },
      { label: 'Export manifest.js', icon: 'download', run: exportFile },
      { label: 'Copy manifest.js', icon: 'copy', run: () => copyText(manifestText(), 'manifest.js copied to the clipboard') },
      { label: 'Discard Local Changes…', icon: 'restore', disabled: !dirty, run: resetLocal },
      { sep: 1 },
      { label: 'Keyboard Shortcuts', icon: 'keyboard', sc: '?', run: openShortcuts },
    ];
    case 'app': return [
      { label: 'About Finder', icon: 'info', run: openAbout },
      { sep: 1 },
      { label: 'Settings…', icon: 'sliders', sc: '⌘,', run: openSettings },
      { sep: 1 },
      { label: 'Empty Trash…', icon: 'trash', disabled: !trashList().length, run: emptyTrash },
      { sep: 1 },
      { label: 'Hide Finder', icon: 'minus', run: () => minimizeWin(F.win) },
    ];
    case 'file': return [
      { label: 'New Folder', icon: 'folderplus', sc: '⌥⌘N', disabled: cur.t !== 'folder', run: () => newFolder() },
      { label: 'Open', icon: 'external', sc: '⌘O', disabled: !has, run: () => openKeys(keys) },
      { label: 'Open in New Tab', icon: 'plus', disabled: !has, run: () => openKeys(keys, true) },
      { sep: 1 },
      { label: 'Get Info', icon: 'info', sc: '⌘I', disabled: !has && cur.t !== 'folder', run: () => has ? keys.forEach(getInfo) : getInfo(kf(cur.id)) },
      { label: 'Rename', icon: 'pencil', sc: '↩', disabled: !one || one.id === ROOT, run: () => startRename(keys[0]) },
      { label: 'Quick Look', icon: 'eye', sc: 'Space', disabled: !has, run: () => showQL(keys[0]) },
      { label: 'Copy Link', icon: 'link', disabled: !(one && one.kind === 'page'), run: () => copyText(absUrl(hrefOf(one)), 'Link copied to the clipboard') },
      { sep: 1 },
      { label: 'Move To', icon: 'folder', disabled: !has, sub: () => folderTargets(fid => moveItems(keys, fid), keys) },
      { label: 'Move to Trash', icon: 'trash', sc: '⌘⌫', disabled: !has, run: () => trashItems(keys) },
    ];
    case 'edit': return [
      { label: lastU ? `Undo ${lastU.label}` : 'Undo', icon: 'restore', sc: '⌘Z', disabled: !lastU, run: undo },
      { sep: 1 },
      { label: 'Select All', sc: '⌘A', run: selectAll },
      { label: 'Deselect All', sc: 'Esc', disabled: !has, run: () => { sel.clear(); syncSel(); } },
      { sep: 1 },
      { label: 'Find', icon: 'search', sc: '⌘F', run: focusSearch },
      { label: 'Commander…', icon: 'cmd', sc: '⌘K', run: () => openCommander() },
    ];
    case 'view': return [
      ...viewItems(),
      { sep: 1 },
      { label: 'Clean Up', icon: 'broom', disabled: !isFree(), run: () => cleanUp() },
      { label: 'Clean Up By', icon: 'sparkles', disabled: cur.t !== 'folder', sub: cleanUpByItems },
      { label: 'Sort By', icon: 'sort', sub: arrangeItems },
      { sep: 1 },
      { label: prefs.sidebar ? 'Hide Sidebar' : 'Show Sidebar', icon: 'sidebar', sc: '⌃⌘S', run: toggleSidebar },
      { label: prefs.pathbar ? 'Hide Path Bar' : 'Show Path Bar', sc: '⌥⌘P', run: () => { prefs.pathbar = !prefs.pathbar; persist(); render(); } },
      { label: prefs.statusbar ? 'Hide Status Bar' : 'Show Status Bar', sc: '⌘/', run: () => { prefs.statusbar = !prefs.statusbar; persist(); render(); } },
      { sep: 1 },
      { label: 'Appearance', icon: 'auto', sub: themeItems },
    ];
    case 'go': return [
      { label: 'Back', icon: 'back', sc: '⌘[', disabled: hIdx <= 0, run: goBack },
      { label: 'Forward', icon: 'fwd', sc: '⌘]', disabled: hIdx >= hMax, run: goFwd },
      { label: 'Enclosing Folder', icon: 'up', sc: '⌘↑', disabled: !(cur.t === 'folder' && cur.id !== ROOT), run: goUp },
      { sep: 1 },
      { label: 'Recents', icon: 'clock', run: () => go({ t: 'recents' }) },
      { label: SITE.name, icon: 'home', run: () => go({ t: 'folder', id: ROOT }) },
      { label: 'All Pages', icon: 'layers', run: () => go({ t: 'all' }) },
      { label: 'Trash', icon: 'trash', run: () => go({ t: 'trash' }) },
      { sep: 1 },
      ...children(ROOT).filter(x => x.kind === 'folder').sort(byOrd).map(f => ({ label: f.name, iconHTML: folderIcon(f, 15), run: () => go({ t: 'folder', id: f.id }) })),
      { sep: 1 },
      { label: 'Random Page', icon: 'shuffle', run: randomPage },
      { label: 'Go to…', icon: 'cmd', sc: '⌘K', run: () => openCommander() },
    ];
    case 'window': return [
      { label: 'Minimize', icon: 'minus', disabled: !activeWin, run: () => minimizeWin(activeWin) },
      { label: 'Zoom', icon: 'expand', disabled: !activeWin, run: () => zoomWin(activeWin) },
      { sep: 1 },
      { label: 'Finder', checked: activeWin === F.win, run: showFinder },
      { label: 'Terminal', sc: '⌃`', checked: !!(activeWin && activeWin.dataset.win === 'terminal'), run: openTerminal },
      { label: 'Settings', checked: !!(activeWin && activeWin.dataset.win === 'settings'), run: openSettings },
    ];
    case 'help': return [
      { label: 'Keyboard Shortcuts', icon: 'keyboard', sc: '?', run: openShortcuts },
      { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
      SITE.repo ? { label: 'Source Code', icon: 'code', run: () => window.open(SITE.repo, '_blank') } : null,
    ];
  }
  return [];
}
function openMbMenu(btn) {
  const r = btn.getBoundingClientRect();
  openMenu(mbMenu(btn.dataset.menu), { x: r.left, y: MB + 3, owner: btn, cls: 'mb-menu' });
}
function mbStep(d) {
  const btns = $$('#menubar [data-menu]').filter(b => b.offsetParent);
  const i = btns.indexOf(MS && MS.owner);
  const n = btns[(i + d + btns.length) % btns.length];
  if (n) openMbMenu(n);
}
function bindMenubar() {
  const mb = $('#menubar');
  mb.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-menu]');
    if (b) { e.preventDefault(); if (MS && MS.owner === b) closeMenus(); else openMbMenu(b); return; }
    const a = e.target.closest('[data-mbact]');
    if (a) {
      e.preventDefault();
      if (a.dataset.mbact === 'theme') setTheme(curTheme() === 'dark' ? 'light' : 'dark');
      else openCommander();
    }
  });
  mb.addEventListener('pointerover', e => {
    const b = e.target.closest('[data-menu]');
    if (b && MS && MS.owner && MS.owner !== b && MS.owner.closest('#menubar')) openMbMenu(b);
  });
}
function tickClock() {
  const c = $('.mb-clock'); if (!c) return;
  const d = new Date();
  c.textContent = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + '  ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/* =============================================================== WINDOWS */
const wins = new Map();
let activeWin = null, zTop = 20;
const tlHTML = (noMin, noZoom) => `<button class="c" data-tl="close" aria-label="Close">${ic('x')}</button><button class="m" data-tl="min" aria-label="Minimize"${noMin ? ' disabled' : ''}>${ic('minus')}</button><button class="z" data-tl="zoom" aria-label="Zoom"${noZoom ? ' disabled' : ''}>${ic('zoom')}</button>`;
const rzHTML = () => ['r', 'l', 'b', 't', 'br', 'bl'].map(d => `<div class="rz rz-${d}" data-rz="${d}"></div>`).join('');

function registerWin(id, el, o = {}) {
  wins.set(id, { el, onClose: o.onClose });
  el.addEventListener('pointerdown', e => {
    focusWin(el);
    const rz = e.target.closest('[data-rz]');
    if (rz) { resizeWin(el, rz.dataset.rz, e); return; }
    if (e.target.closest('[data-tl]')) return;
    if (e.target.closest('.tb, .wh, .sb-top') && !e.target.closest('button, input, label, textarea, select, a, .cap')) dragWin(el, e);
  }, true);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-tl]');
    if (b) { const a = b.dataset.tl; if (a === 'close') closeWin(id); else if (a === 'min') minimizeWin(el); else zoomWin(el); }
    if (e.target.closest('.wx')) closeWin(id);
  });
}
function focusWin(el) {
  if (!el || activeWin === el) { if (el) el.style.zIndex = el.style.zIndex || ++zTop; return; }
  for (const { el: w } of wins.values()) w.classList.toggle('inactive', w !== el);
  el.classList.remove('inactive');
  el.style.zIndex = ++zTop;
  activeWin = el;
  const a = $('#menubar .app'); if (a) a.textContent = appName();
}
function dragWin(el, e) {
  if (el === F.win || isM() || e.button !== 0 || el.classList.contains('max')) return;
  const sx = e.clientX, sy = e.clientY, x0 = el.offsetLeft, y0 = el.offsetTop;
  let moved = false;
  const mv = ev => {
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    moved = true;
    el.style.left = clamp(x0 + dx, 80 - el.offsetWidth, innerWidth - 80) + 'px';
    el.style.top = clamp(y0 + dy, MB, innerHeight - 50) + 'px';
  };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (moved) { saveRect(el); updateWidgets(); } };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}
function resizeWin(el, dir, e) {
  if (isM()) return;
  e.preventDefault(); e.stopPropagation();
  const r0 = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
  const minW = +el.dataset.minw || 320, minH = +el.dataset.minh || 220;
  const sx = e.clientX, sy = e.clientY;
  document.body.classList.add('resizing');
  document.body.style.cursor = getComputedStyle(e.target).cursor;
  const mv = ev => {
    let { x, y, w, h } = r0;
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (dir.includes('r')) w = Math.max(minW, r0.w + dx);
    if (dir.includes('l')) { w = Math.max(minW, r0.w - dx); x = r0.x + r0.w - w; }
    if (dir.includes('b')) h = Math.max(minH, r0.h + dy);
    if (dir === 't') { h = Math.max(minH, r0.h - dy); y = r0.y + r0.h - h; if (y < MB) { y = MB; h = r0.y + r0.h - MB; } }
    setRect(el, { x, y, w, h });
  };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); document.body.style.cursor = ''; saveRect(el); updateWidgets(); };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}
function setRect(el, r) { Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }
function getRect(el) { return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }; }
function saveRect(el) {
  const id = el.dataset.win; if (!id || id.startsWith('info:')) return;
  store.wins[id] = Object.assign(store.wins[id] || {}, getRect(el), { max: el.classList.contains('max') });
  persist();
}
function maxRect() { return { x: 6, y: MB + 6, w: innerWidth - 12, h: innerHeight - MB - DOCK_SPACE - 6 }; }
function fitRect(r, minW = 320, minH = 220) {
  const W = innerWidth, H = innerHeight;
  const w = clamp(r.w, minW, W - 16), h = clamp(r.h, minH, H - MB - 16);
  return { x: clamp(r.x, 8 - w + 120, W - 120), y: clamp(r.y, MB + 4, H - 60), w, h };
}
function zoomWin(el) {
  if (!el || el === F.win || isM()) return;
  el.classList.add('anim');
  if (el.classList.contains('max')) {
    el.classList.remove('max');
    setRect(el, fitRect(el._restore || defaultRect(el)));
  } else {
    el._restore = getRect(el);
    el.classList.add('max');
    setRect(el, maxRect());
  }
  setTimeout(() => { el.classList.remove('anim'); updateWidgets(); }, 320);
  saveRect(el);
}
function minimizeWin(el) {
  if (!el || el === F.win) return;
  if (isM() || document.body.classList.contains('solo')) { if (el !== F.win) closeWin(el.dataset.win); return; }
  const id = el.dataset.win;
  const dk = $(`#dock [data-dock="${id === 'finder' ? 'finder' : id}"]`) || $('#dock [data-dock="finder"]');
  const r = el.getBoundingClientRect(), d = dk ? dk.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight, width: 0, height: 0 };
  el.style.setProperty('--mini-t', `translate(${d.left + d.width / 2 - (r.left + r.width / 2)}px, ${d.top + d.height / 2 - (r.top + r.height / 2)}px)`);
  el.classList.add('anim', 'mini');
  setTimeout(() => { el.classList.remove('anim'); el.classList.add('gone'); el.classList.remove('mini'); el._minimized = true; nextActive(); renderDock(); updateWidgets(); }, 460);
}
function restoreWin(el) {
  if (!el.classList.contains('gone')) { focusWin(el); return; }
  el.classList.remove('gone');
  if (el._minimized) {
    el.classList.add('mini');
    void el.offsetWidth;
    el.classList.add('anim'); el.classList.remove('mini');
    setTimeout(() => el.classList.remove('anim'), 460);
  } else { el.classList.add('opening'); setTimeout(() => el.classList.remove('opening'), 300); }
  el._minimized = false;
  focusWin(el); renderDock(); updateWidgets();
}
function nextActive() {
  let best = null, z = -1;
  for (const { el } of wins.values()) if (!el.classList.contains('gone') && +el.style.zIndex > z) { z = +el.style.zIndex; best = el; }
  activeWin = null;
  if (best) focusWin(best); else for (const { el } of wins.values()) el.classList.add('inactive');
}
function closeWin(id) {
  const W = wins.get(id); if (!W) return;
  if (id === 'finder') { hideFinder(); return; }
  W.el.classList.add('closing');
  wins.delete(id);
  setTimeout(() => { W.el.remove(); if (W.onClose) W.onClose(); }, isM() ? 240 : 160);
  if (activeWin === W.el) { activeWin = null; nextActive(); }
  renderDock();
}
function hideFinder() {
  if (isM() || document.body.classList.contains('solo')) return;
  F.win.classList.add('closing');
  setTimeout(() => { F.win.classList.remove('closing'); F.win.classList.add('gone'); F.win._minimized = false; nextActive(); renderDock(); updateWidgets(); }, 160);
}
function showFinder() { if (F.win.classList.contains('gone')) restoreWin(F.win); else focusWin(F.win); }
function defaultRect(el) {
  const id = el.dataset.win, W = innerWidth, H = innerHeight;
  if (id === 'finder') {
    const w = Math.min(1120, W - 80), h = Math.min(720, H - MB - DOCK_SPACE - 30);
    return { x: Math.round((W - w) / 2), y: MB + Math.max(12, Math.round((H - MB - DOCK_SPACE - h) / 2)), w, h };
  }
  const w = +el.dataset.w || 420, h = +el.dataset.h || 460;
  const n = wins.size;
  return { x: Math.round((W - w) / 2) + (n % 5) * 22 - 40, y: MB + 50 + (n % 5) * 22, w, h };
}
function openPanel({ id, cls = '', title, body, w = 420, h = 460, minW = 300, minH = 200, onClose }) {
  const ex = wins.get(id);
  if (ex) { restoreWin(ex.el); return ex.el; }
  const el = elFrom(`<section class="win panel ${cls} opening" data-win="${esc(id)}" data-w="${w}" data-h="${h}" data-minw="${minW}" data-minh="${minH}" role="dialog" aria-label="${esc(title)}"><div class="tl">${tlHTML(false, false)}</div><button class="wx" aria-label="Close">${ic('x')}</button><header class="wh"><span>${esc(title)}</span></header><div class="wb">${body}</div>${rzHTML()}</section>`);
  $('#windows').append(el);
  const saved = store.wins[id];
  setRect(el, fitRect(saved && !id.startsWith('info:') ? saved : defaultRect(el), minW, minH));
  registerWin(id, el, { onClose });
  focusWin(el);
  setTimeout(() => el.classList.remove('opening'), 320);
  renderDock();
  return el;
}

/* ===================================================== FILES MADE HERE
   Any file type, kept in this browser (localStorage). HTML opens as a page;
   anything else... see NATURE below. */
const NEW_TYPES = [ // ext, Windows label, label elsewhere, icon
  ['html', 'HTML Document', 'HTML Page', 'globe'],
  ['txt', 'Text Document', 'Text File', 'doc'],
  ['md', 'Markdown File', 'Markdown File', 'doc'],
  ['py', 'Python File', 'Python Script', 'code'],
  ['js', 'JavaScript File', 'JavaScript File', 'code'],
  ['css', 'CSS File', 'Stylesheet', 'palette'],
  ['json', 'JSON File', 'JSON File', 'code'],
  ['png', 'PNG Image', 'PNG Image', 'image'],
];
const TEMPLATES = {
  html: n => `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${n}</title>\n  <style>\n    body { font: 16px/1.5 system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0f1020; color: #f4f4ff; }\n  </style>\n</head>\n<body>\n  <main>\n    <h1>${n}</h1>\n    <p>Made in HTMLonly. Edit me: anything is possible in HTML.</p>\n  </main>\n</body>\n</html>\n`,
  py: () => 'print("Hello from HTMLonly")\n',
  md: n => `# ${n}\n\n`,
  js: () => 'console.log("Hello from HTMLonly");\n',
  css: () => 'body {\n  margin: 0;\n}\n',
  json: () => '{\n  "hello": "HTMLonly"\n}\n',
};
function newItems(withFolder) {
  const ok = cur.t === 'folder', w = skin() === 'win';
  return [
    withFolder ? { label: 'Folder', icon: 'folder', disabled: !ok, run: () => isM() ? newFolderPrompt() : newFolder() } : null,
    withFolder ? { sep: 1 } : null,
    ...NEW_TYPES.map(([e, lw, lo, icn]) => ({ label: w ? lw : lo, icon: icn, sc: '.' + e, disabled: !ok, run: () => isM() ? newFilePrompt(e) : newFile(e) })),
    { sep: 1 },
    { label: w ? 'Other file type…' : 'Other File…', icon: 'plus', disabled: !ok, run: () => newFilePrompt('') },
    { sep: 1 },
    { label: w ? 'Web link…' : 'Web Link…', icon: 'link', disabled: !ok, run: newLinkPrompt },
    { label: w ? 'Add files from this device…' : 'Add Files From This Device…', icon: 'download', disabled: !ok, run: pickFiles },
  ];
}
function defaultFileName(ext, parent) {
  const sk = skin(), t = NEW_TYPES.find(x => x[0] === ext);
  const stem = sk === 'win' ? `New ${t ? t[1] : 'File'}` : sk === 'ubuntu' ? 'Untitled Document' : 'untitled';
  const taken = new Set(children(parent).map(c => nameOf(c).toLowerCase()));
  const mk = n => stem + (n > 1 ? (sk === 'win' ? ` (${n})` : ` ${n}`) : '') + (ext ? '.' + ext : '');
  let n = 1; while (taken.has(mk(n).toLowerCase())) n++;
  return mk(n);
}
function newFile(ext, name, parent) {
  parent = parent || (cur.t === 'folder' ? cur.id : null);
  if (!parent) { toast('New files can only be made inside a folder'); return null; }
  ext = String(ext || '').toLowerCase();
  const nm = name || defaultFileName(ext, parent), url = V.parseLink(nm);
  if (url) return newLink(url, nm, parent);
  if (!ext) ext = ((/\.([a-z0-9]{1,10})$/i.exec(nm) || [])[1] || '').toLowerCase();
  snap('New File');
  const id = localId();
  const now = new Date().toISOString();
  const content = (TEMPLATES[ext] || (() => ''))(nm.replace(/\.[^.]+$/, ''));
  store.files[id] = { name: nm, folder: parent, content, tpl: 1, size: new Blob([content]).size, created: now, modified: now };
  if (!saveNow()) { delete store.files[id]; undos.pop(); return null; }
  rebuild();
  if (name) offerLink(id);
  if (!name && !isM() && cur.t === 'folder' && cur.id === parent) {
    sel.clear(); sel.add(kp(id)); focusKey = anchorKey = kp(id);
    render();
    const n2 = F.content.querySelector(`[data-key="${cssq(kp(id))}"]`);
    if (n2) { n2.classList.add('new'); n2.scrollIntoView({ block: 'nearest' }); }
    setTimeout(() => startRename(kp(id)), 60);
  } else render();
  return id;
}
async function newFilePrompt(ext) {
  if (cur.t !== 'folder') { toast('New files can only be made inside a folder'); return; }
  const v = await macAlert({ title: ext ? `New .${ext} file` : 'New File', text: ext ? '' : 'Any name, any extension: notes.txt, script.py… A name that starts with https:// becomes a link.', input: defaultFileName(ext, cur.id), ok: 'Create' });
  if (typeof v === 'string' && v.trim()) newFile(ext, v.trim());
}
function downloadItem(it) {
  if (!it || it.kind !== 'page') return;
  const a = document.createElement('a');
  a.href = hrefOf(it);
  if (a.href === 'about:blank') { toast('This file’s contents are no longer in this browser'); return; }
  a.download = it.local ? nameOf(it) : decodeURIComponent(String(it.file).split('/').pop());
  document.body.append(a); a.click(); a.remove();
}
function openEditor(id) {
  const f = store.files[id]; if (!f) return;
  const sk = skin(), app = sk === 'win' ? 'Notepad' : sk === 'ubuntu' ? 'Text Editor' : 'TextEdit';
  const html = /\.html?$/i.test(f.name);
  const el = openPanel({ id: 'edit:' + id, cls: 'editor', title: `${f.name} – ${app}`, w: 720, h: 540, minW: 360, minH: 240,
    body: `<div class="ed"><div class="ed-bar"><button class="btn" data-ed="save">${ic('check')} Save</button>${html ? `<button class="btn" data-ed="run">${ic('external')} Open page</button>` : `<button class="btn" data-ed="run">${ic('external')} Open</button>`}<button class="btn" data-ed="dl">${ic('download')} Download</button><span class="sp"></span><span class="ed-st"></span></div><textarea class="ed-ta" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></div>` });
  const ta = $('.ed-ta', el), st = $('.ed-st', el);
  if (ta.dataset.ready) return;
  ta.dataset.ready = 1;
  let t = 0, saved = f.content || '', loaded = !f.blob, chain = Promise.resolve();
  ta.value = saved; ta.disabled = !loaded;
  if (f.blob) textOf(db.pages.get(id), Infinity).then(v => { ta.value = saved = v; ta.disabled = false; loaded = true; ta.focus(); ta.setSelectionRange(0, 0); }, () => { st.textContent = 'The contents are no longer in this browser'; });
  const write = async quiet => {
    const g = store.files[id], text = ta.value; if (!loaded) return;
    if (!g) { st.textContent = 'This file was deleted'; return; }
    if (saved === text) { if (!quiet) st.textContent = 'Saved'; return; }
    const b = new Blob([text]), old = Object.assign({}, g);
    // short text sits next to the file name; anything longer goes to the roomier store
    let ok = false;
    if (!g.blob && b.size < 6e4) { g.content = text; g.size = b.size; g.modified = new Date().toISOString(); delete g.tpl; ok = saveNow(); if (!ok) Object.assign(g, old); }
    if (!ok) {
      try { await V.put(id, b); g.blob = 1; g.size = b.size; g.modified = new Date().toISOString(); delete g.content; delete g.tpl; ok = saveNow(); }
      catch (e) { ok = false; }
    }
    if (!ok) { st.textContent = 'Not saved: browser storage is full'; return; }
    saved = text;
    const p = db.pages.get(id); if (p) { p.size = g.size; p.modified = g.modified; }
    st.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    ppKey = undefined; render();
  };
  const save = quiet => (chain = chain.then(() => write(quiet))); // one write at a time, in order
  st.textContent = `${fmtSize(f.size || 0)} · saved in this browser`;
  ta.addEventListener('input', () => { st.textContent = 'Edited'; clearTimeout(t); t = setTimeout(() => save(true), 400); });
  ta.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); clearTimeout(t); save(); }
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    e.stopPropagation();
  });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-ed]'); if (!b) return;
    clearTimeout(t); await save(true);
    const p = db.pages.get(id);
    if (b.dataset.ed === 'run' && p) openItem(p, { mode: 'tab' });
    else if (b.dataset.ed === 'dl' && p) downloadItem(p);
    else if (b.dataset.ed === 'save') save();
  });
  setTimeout(() => ta.focus(), 60);
}

/* ===================================================== FILES FROM OUTSIDE
   Drop, paste or pick files, folders and links. Bytes go to the vault
   (IndexedDB), names and folders to localStorage. Nothing is uploaded. */
const localId = () => 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const isTextual = it => { const f = it.local && store.files[it.id]; if (f && f.sn && f.sn[1]) return false; const t = ftype(it); return !t || ['code', 'text'].includes(t[0]) || extOf(it) === 'svg'; };
const canEdit = it => !!(it && it.local && store.files[it.id] && !linkOf(it) && it.size < 4e6 && (isHTML(it) || isTextual(it)));
// pages other people wrote run boxed in while you preview them, away from everything saved here
const sandboxOf = it => it.local && (store.files[it.id] || {}).from === 'drop' ? ' sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock allow-downloads"' : '';
const usedNames = fid => new Set(children(fid).map(c => nameOf(c).toLowerCase()));
function freeName(name, taken) {
  if (!taken.has(name.toLowerCase())) return name;
  const m = /^(.*?)(\.[a-z0-9]{1,10})?$/i.exec(name); let n = 2;
  while (taken.has(`${m[1]} ${n}${m[2] || ''}`.toLowerCase())) n++;
  return `${m[1]} ${n}${m[2] || ''}`;
}
function openTab(url) {
  const w = window.open(url, '_blank');
  if (w) { try { w.opener = null; } catch (e) {} } else toast('Your browser blocked the new tab', { action: 'Go there', run: () => { location.href = url; } });
}
function reveal(ids) {
  sel.clear(); ids.forEach(id => sel.add(kp(id)));
  focusKey = anchorKey = ids.length ? kp(ids[0]) : null;
  ppKey = undefined; render(); renderDock(); renderWidgets();
  ids.slice(0, 40).forEach((id, i) => { const n = $(`[data-key="${cssq(kp(id))}"]`, F.content); if (n) { n.style.setProperty('--n', i); n.classList.add('landed'); if (!i) n.scrollIntoView({ block: 'nearest' }); } });
}
function newLink(url, name, parent) {
  snap('New Link');
  const id = localId(), now = new Date().toISOString();
  store.files[id] = { name: freeName(name, usedNames(parent)), url, folder: parent, size: 0, created: now, modified: now };
  if (!saveNow()) { delete store.files[id]; undos.pop(); return null; }
  rebuild(); markDirty();
  if (cur.t === 'folder' && cur.id === parent) reveal([id]); else render();
  toast(`Link to ${V.shortName(url)} saved`, { undo: true });
  return id;
}
async function newLinkPrompt() {
  if (cur.t !== 'folder') { toast('Links can only be made inside a folder'); return; }
  const fid = cur.id;
  const v = await macAlert({ title: 'New Web Link', text: 'Paste or type an address. You can also just name any new file https://…', input: 'https://', ok: 'Add' });
  if (typeof v !== 'string' || !v.trim() || v.trim() === 'https://') return;
  const url = V.parseLink(v) || V.maybeLink(v);
  if (!url) { toast(`“${trunc(v.trim())}” is not a web address`); return; }
  newLink(url, V.shortName(url), fid);
}
// "s41r4j.in" may be a website or just a file name: ask, don't guess
function offerLink(id) {
  const f = store.files[id], url = f && !f.url && !f.blob && (!f.content || f.tpl) ? V.maybeLink(f.name) : null;
  if (!url) return;
  toast(`“${trunc(f.name)}” looks like a website`, { action: 'Make it a link', run: () => {
    const g = store.files[id]; if (!g) return;
    snap('Make Link'); g.url = url; g.size = 0; delete g.content; delete g.tpl;
    rebuild(); persist(); markDirty(); ppKey = undefined; render();
  } });
}
function pickFiles() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';
  const fid = cur.t === 'folder' ? cur.id : ROOT;
  inp.addEventListener('change', () => { importFiles([...inp.files].map(file => ({ file, path: [] })), fid); inp.remove(); });
  inp.addEventListener('cancel', () => inp.remove());
  document.body.append(inp); inp.click();
}
let importing = Promise.resolve();
const importFiles = (list, fid) => (importing = importing.then(() => doImport(list, fid)).catch(e => { console.error(e); toast('Something went wrong while adding those files'); }));
async function doImport(list, fid) {
  list = list.filter(x => !/^(\.|__MACOSX$|Thumbs\.db$|desktop\.ini$)/.test(x.file.name) && !x.path.some(p => /^(\.|__MACOSX$)/.test(p)));
  if (!list.length) { toast('Nothing to add there'); return; }
  if (!db.folders.has(fid)) fid = ROOT;
  V.keep();
  const before = shot('Add Files'), ids = [], shown = [], fails = [], dirs = new Map([['', fid]]), room = await V.room();
  let free = room ? room.free : Infinity, dup = null, dups = 0, links = 0;
  const busy = elFrom('<div class="toast solo busy"><i class="spin"></i><span></span></div>');
  const slow = setTimeout(() => $('#toasts').append(busy), 350);
  const folderFor = path => {
    const k = path.join('/'); if (dirs.has(k)) return dirs.get(k);
    const parent = folderFor(path.slice(0, -1)), name = path[path.length - 1];
    const ex = children(parent).find(c => c.kind === 'folder' && c.name.toLowerCase() === name.toLowerCase());
    let id = ex && ex.id;
    if (!id) { id = uid(name); store.edits.f[id] = { _new: true, id, name, parent }; db.folders.set(id, { kind: 'folder', id, name, parent, tags: [] }); }
    dirs.set(k, id); return id;
  };
  for (const [i, { file, path }] of list.entries()) {
    $('span', busy).textContent = `Adding ${i + 1} of ${list.length}: ${trunc(file.name, 32)}`;
    try {
      if (file.size > free) { fails.push([file.name, 'not enough room in this browser']); continue; }
      const sn = await V.sniff(file), folder = folderFor(path);
      const here = children(folder).filter(c => c.local), now = new Date().toISOString();
      const twin = here.find(c => c.size === file.size && file.size && nameOf(c).toLowerCase() === file.name.toLowerCase() && (store.files[c.id] || {}).blob);
      const tb = twin && blobOf(twin.id);
      if (tb && await V.same(tb, file)) { dup = twin.id; dups++; continue; }
      const url = /\.(url|webloc|desktop)$/i.test(file.name) && !sn.binary ? V.readShortcut(file.name, await file.slice(0, 2e4).text()) : null;
      const id = localId();
      const rec = { name: freeName(url ? file.name.replace(/\.[^.]+$/, '') : file.name, usedNames(folder)), folder, created: now, modified: file.lastModified ? new Date(file.lastModified).toISOString() : now, size: url ? 0 : file.size, from: 'drop' };
      if (url) { rec.url = url; links++; }
      else {
        rec.sn = [sn.ext, sn.binary ? 1 : 0]; rec.blob = 1;
        const t = FTYPES.find(x => x[1].test(localExt(rec)));
        await V.put(id, new Blob([file], { type: file.type }), await V.thumb(file, t && t[0]));
        free -= file.size;
      }
      store.files[id] = rec; ids.push(id); if (folder === fid) shown.push(id);
      db.pages.set(id, { kind: 'page', id, local: true, title: rec.name, file: rec.url || rec.name, folder, tags: [], size: rec.size, modified: rec.modified });
    } catch (e) {
      const full = e && /quota/i.test(e.name + e.message);
      fails.push([file.name, full ? 'not enough room in this browser' : e && e.name === 'NotFoundError' ? 'it could not be read' : 'this browser refused to store it']);
      if (full) free = 0;
    }
  }
  clearTimeout(slow); busy.remove();
  const ok = !ids.length || saveNow();
  if (!ok) { // the bytes fitted but the list did not: leave nothing half-done behind
    ids.forEach(id => delete store.files[id]); store.edits = before.edits; await V.del(ids).catch(() => {});
    rebuild(); render(); return;
  }
  if (ids.length) snap('', before);
  rebuild(); markDirty();
  if (cur.t === 'folder' && cur.id === fid) reveal(shown.length ? shown : dup ? [dup] : []); else { render(); renderDock(); renderWidgets(); }
  const where = trunc((db.folders.get(fid) || {}).name || SITE.name);
  if (ids.length) toast(`Added ${ids.length === 1 ? `“${trunc(store.files[ids[0]].name)}”` : count(ids.length, links === ids.length ? 'link' : 'item')} to ${where}. ${ids.length === 1 ? 'It stays' : 'They stay'} in this browser.`, { undo: true });
  if (dups && !ids.length) toast(dups === 1 ? 'You already have that file here' : 'You already have those files here');
  if (fails.length) toast(fails.length === 1 ? `Couldn’t add “${trunc(fails[0][0])}”: ${fails[0][1]}` : `Couldn’t add ${count(fails.length, 'file')}: ${fails[0][1]}`);
}
// dropped folders come as entries that have to be walked
async function walkEntries(entries) {
  const out = [];
  const walk = async (en, path) => {
    if (!en || out.length >= 1000) return;
    if (en.isFile) { try { out.push({ file: await new Promise((a, b) => en.file(a, b)), path }); } catch (e) {} return; }
    const rd = en.createReader(), sub = [...path, en.name];
    for (;;) { const some = await new Promise((a, b) => rd.readEntries(a, b)).catch(() => []); if (!some.length) break; for (const x of some) await walk(x, sub); }
  };
  for (const e of entries) await walk(e, []);
  if (out.length >= 1000) toast('That is a lot of files: only the first 1,000 were added');
  return out;
}
function bindImport() {
  let ghost = null, hot = null, own = false, idle = 0;
  const outside = e => !own && !DOOM && !alertOpen && e.dataTransfer && [...e.dataTransfer.types].some(t => t === 'Files' || t === 'text/uri-list');
  const targetAt = e => {
    const el = e.target instanceof Element ? e.target.closest('[data-drop^="folder:"], .it[data-key^="f:"]') : null;
    if (el) return { el, id: el.dataset.drop ? el.dataset.drop.slice(7) : el.dataset.key.slice(2) };
    return { el: null, id: cur.t === 'folder' ? cur.id : ROOT };
  };
  const done = () => { clearTimeout(idle); if (hot) hot.classList.remove('drop'); hot = null; if (ghost) { const g = ghost; ghost = null; g.classList.add('out'); setTimeout(() => g.remove(), 200); } document.body.classList.remove('filedrag'); };
  document.addEventListener('dragstart', () => { own = true; });
  document.addEventListener('dragend', () => { own = false; });
  document.addEventListener('dragover', e => {
    if (!outside(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    clearTimeout(idle); idle = setTimeout(done, 400); // dragover stops the moment the pointer leaves the window
    const t = targetAt(e), name = trunc((db.folders.get(t.id) || {}).name || SITE.name);
    if (!ghost) { ghost = elFrom(`<div class="dropz"><div>${ic('download')}<b></b><small>Kept in this browser. Never uploaded.</small></div></div>`); document.body.append(ghost); document.body.classList.add('filedrag'); }
    const r = F.content.getBoundingClientRect(); Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    $('b', ghost).textContent = `Drop to add to ${name}`; ghost.classList.toggle('into', !!t.el);
    if (t.el !== hot) { if (hot) hot.classList.remove('drop'); hot = t.el; if (hot) hot.classList.add('drop'); }
  });
  document.addEventListener('drop', async e => {
    if (!outside(e)) return;
    e.preventDefault();
    const dt = e.dataTransfer, fid = targetAt(e).id; done();
    // everything has to be read before the first await: the browser empties the drop afterwards
    const files = [...dt.files], entries = [...dt.items].filter(i => i.kind === 'file').map(i => i.webkitGetAsEntry ? i.webkitGetAsEntry() : null).filter(Boolean);
    const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).filter(l => l && l[0] !== '#'), title = (dt.getData('text/x-moz-url') || '').split('\n')[1];
    if (files.length || entries.length) { importFiles(entries.length ? await walkEntries(entries) : files.map(file => ({ file, path: [] })), fid); return; }
    const url = V.parseLink(uri[0]); if (url) newLink(url, (title || '').trim() || V.shortName(url), fid);
  });
  document.addEventListener('paste', e => {
    if (alertOpen || DOOM || CM || (e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]'))) return;
    const fid = cur.t === 'folder' ? cur.id : ROOT, files = [...e.clipboardData.files], text = e.clipboardData.getData('text/plain').trim();
    const url = V.parseLink(text);
    if (files.length) importFiles(files.map(file => ({ file, path: [] })), fid);
    else if (url) newLink(url, V.shortName(url), fid);
    else if (/^\s*<(!doctype html|html[\s>])/i.test(text)) importFiles([{ file: new File([text], 'Pasted page.html', { type: 'text/html' }), path: [] }], fid);
    else return;
    e.preventDefault();
  });
  // another tab changed something: pick it up instead of writing over it later
  window.addEventListener('storage', e => {
    if (e.key !== KEY && e.key !== null) return;
    if (!e.newValue) { savePending = false; clearTimeout(saveTimer); location.reload(); return; }
    let s = null; try { s = record(JSON.parse(e.newValue)); } catch (er) { return; }
    const ed = record(s.edits);
    store.files = record(s.files); store.edits = { f: record(ed.f), p: record(ed.p) }; store.recents = record(s.recents); POS = store.pos = s.pos ? record(s.pos) : clone(M.layout || {});
    rebuild(); loadVault(true); markDirty();
  });
}
async function loadVault(quiet) {
  try { await V.load(); } catch (e) { if (!quiet && Object.values(store.files).some(f => f.blob)) toast('This browser is blocking storage, so files you dropped in can’t be shown'); return; }
  if (!quiet) V.sweep(new Set(Object.keys(store.files)), 6e5).catch(() => {});
  if (!renaming && !drag && !DOOM) { ppKey = undefined; render(); renderDock(); renderWidgets(); }
}
async function fillRoom(s) {
  const n = $('.room', s); if (!n) return;
  const own = Object.values(store.files), used = own.reduce((a, f) => a + (f.size || 0), 0), r = await V.room();
  if (!own.length) { n.textContent = `Nothing yet. Drop files into the window${r ? `; there is room for about ${fmtSize(r.free)}` : ''}. They are never uploaded.`; return; }
  n.innerHTML = `${count(own.length, 'item')}, ${esc(fmtSize(used))}${r ? `, with about ${esc(fmtSize(r.free))} free` : ''}. Never uploaded. Clearing this browser’s site data deletes them.`;
}

/* ======================================================= VIEWER
   Shows anything that is not an HTML page: pictures, PDFs, sound, video,
   text, tables, archives, and other websites. Used by the pane and Quick Look. */
function csvRows(t, sep) {
  const rows = [[]]; let v = '', q = false;
  for (let i = 0; i < t.length && rows.length <= 200; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { v += '"'; i++; } else if (c === '"') q = false; else v += c; }
    else if (c === '"' && !v) q = true;
    else if (c === sep || c === '\n') { rows[rows.length - 1].push(v.replace(/\r$/, '')); v = ''; if (c === '\n') rows.push([]); }
    else v += c;
  }
  if (v || rows[rows.length - 1].length) rows[rows.length - 1].push(v);
  return rows.filter(r => r.length > 1 || r[0]);
}
function mdHTML(md) {
  return md.replace(/\r/g, '').split(/(```[\s\S]*?(?:```|$))/).map(part => {
    if (part.startsWith('```')) return `<pre>${esc(part.replace(/^```[^\n]*\n?/, '').replace(/```$/, ''))}</pre>`;
    return part.split(/\n{2,}|\n(?=#{1,6} )/).map(b => {
      b = b.trim(); if (!b) return '';
      const h = /^(#{1,6})\s+([^\n]+)\n?([\s\S]*)$/.exec(b);
      if (h) return `<h${h[1].length}>${mdInline(h[2])}</h${h[1].length}>${h[3] ? `<p>${mdInline(h[3])}</p>` : ''}`;
      const ls = b.split('\n');
      if (/^([-*_])\1{2,}$/.test(b)) return '<hr>';
      if (ls.every(l => /^\s*[-*+]\s+/.test(l))) return `<ul>${ls.map(l => `<li>${mdInline(l.replace(/^\s*[-*+]\s+/, ''))}</li>`).join('')}</ul>`;
      if (ls.every(l => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${ls.map(l => `<li>${mdInline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`;
      if (ls.every(l => /^>/.test(l))) return `<blockquote>${mdInline(ls.map(l => l.replace(/^>\s?/, '')).join(' '))}</blockquote>`;
      return `<p>${mdInline(ls.join(' '))}</p>`;
    }).join('');
  }).join('');
}
const viewNote = (it, title, sub) => `<div class="vw-none">${pageIcon(it, 96, { noThumb: true })}<b>${esc(title)}</b><span>${esc(sub)}</span></div>`;
async function mountView(box, it, big) {
  if (!box) return;
  const tok = box._tok = {}, alive = () => box._tok === tok && box.isConnected;
  if (linkOf(it)) { mountLink(box, it, alive); return; }
  const e = extOf(it), t = ftype(it), kind = t ? t[0] : '', href = hrefOf(it);
  box.className = box.className.replace(/ ?vw-\w+/g, '') + ' vw-on';
  if (href === 'about:blank') { box.innerHTML = viewNote(it, 'Nothing to show', 'The contents are no longer in this browser.'); return; }
  if (!it.size && it.local) { box.innerHTML = viewNote(it, 'This file is empty', canEdit(it) ? 'Choose Edit to write something in it.' : 'Drop a real one in to see it here.'); return; }
  const fail = () => { if (alive()) box.innerHTML = viewNote(it, `No preview for ${e ? '.' + e : 'this kind of'} files`, 'This browser can’t show it. Download it to open it in another app.'); };
  if (kind === 'image') {
    const im = elFrom(`<img class="vw-img" alt="${esc(nameOf(it))}" draggable="false">`);
    im.onerror = fail; im.src = href; box.replaceChildren(im);
    if (big) im.onclick = ev => { // click to see real pixels, centred where you clicked
      const r = im.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height, on = box.classList.toggle('vw-full');
      if (on) { box.scrollLeft = im.offsetWidth * fx - box.clientWidth / 2; box.scrollTop = im.offsetHeight * fy - box.clientHeight / 2; }
    };
  } else if (kind === 'video' || kind === 'audio') {
    const m = elFrom(kind === 'video' ? '<video class="vw-vid" controls playsinline preload="metadata"></video>' : '<audio controls preload="metadata"></audio>');
    m.onerror = fail; m.src = href;
    if (kind === 'video') box.replaceChildren(m); else { const w = elFrom(`<div class="vw-none">${pageIcon(it, 96)}<b>${esc(nameOf(it))}</b></div>`); w.append(m); box.replaceChildren(w); }
  } else if (kind === 'pdf') {
    if (navigator.pdfViewerEnabled === false || isM()) { box.innerHTML = viewNote(it, 'PDF', 'This browser opens PDFs in its own viewer.') ; const a = elFrom(`<a class="btn pri" target="_blank" rel="noopener" href="${esc(href)}">${ic('external')} Open PDF</a>`); $('.vw-none', box).append(a); return; }
    box.innerHTML = `<iframe title="${esc(nameOf(it))}" src="${esc(href)}#view=FitH${big ? '' : '&navpanes=0&toolbar=0'}"></iframe>`;
  } else if (e === 'zip' && it.local) {
    const L = await V.zipList(blobOf(it.id)).catch(() => null); if (!alive()) return;
    if (!L) { fail(); return; }
    const fs = L.filter(x => !x.name.endsWith('/'));
    box.innerHTML = `<div class="vw-zip"><h4>${count(fs.length, 'file')} inside</h4>${fs.slice(0, 500).map(x => `<div><span>${esc(x.name)}</span><small>${esc(fmtSize(x.size))}</small></div>`).join('')}${fs.length > 500 ? `<p>…and ${fs.length - 500} more</p>` : ''}</div>`;
  } else if (kind === 'archive' || (it.local && !isTextual(it))) fail();
  else {
    const MAX = 3e5; let s;
    try { s = await textOf(it, MAX); } catch (er) { fail(); return; }
    if (!alive()) return;
    if (s.includes('\0')) { fail(); return; }
    const more = it.size > MAX ? `<p class="vw-more">Showing the first ${fmtSize(MAX)} of ${fmtSize(it.size)}.</p>` : '';
    if (e === 'md' || e === 'markdown') box.innerHTML = `<div class="vw-md">${mdHTML(s)}${more}</div>`;
    else if (e === 'csv' || e === 'tsv') { const rows = csvRows(s, e === 'tsv' ? '\t' : (s.split('\n')[0].split(';').length > s.split('\n')[0].split(',').length ? ';' : ',')); box.innerHTML = `<div class="vw-tab"><table>${rows.slice(0, 200).map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>${rows.length > 200 || more ? '<p class="vw-more">Showing the first 200 rows.</p>' : ''}</div>`; }
    else { if (e === 'json' && !more) { try { s = JSON.stringify(JSON.parse(s), null, 2); } catch (er) {} } box.innerHTML = `<pre class="vw-txt">${esc(s)}</pre>${more}`; }
  }
}
function mountLink(box, it, alive) {
  const url = linkOf(it), v = V.linkView(url), host = new URL(url).hostname.replace(/^www\./, '');
  box.className = box.className.replace(/ ?vw-\w+/g, '') + ' vw-on vw-site';
  const card = (title, desc, facts) => `<div class="vw-link">${pageIcon(it, 84)}<b>${esc(title || host)}</b>${facts ? `<small>${esc(facts)}</small>` : ''}<span>${esc(desc || '')}</span><a class="btn pri" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${ic('external')} Visit ${esc(trunc(host, 30))}</a></div>`;
  if (v.blocked) {
    const why = `${host} doesn’t allow itself to be shown inside other pages.`;
    box.innerHTML = card(host, why);
    V.linkMeta(url).then(m => { if (m && m.title && alive()) box.innerHTML = card(m.title, m.desc || why, m.facts); });
    return;
  }
  // The browser won't say when a site refuses to be framed, so the way out is always on screen.
  box.innerHTML = `<iframe title="${esc(host)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation" allow="fullscreen; autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <div class="ql-load"><div><div class="spin"></div>Loading ${esc(host)}…</div></div>
    <div class="vw-bar"><span>${esc(host)}</span><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Blank or refused? Open it in a tab ${ic('external')}</a></div>`;
  const f = $('iframe', box), l = $('.ql-load', box), ok = () => l.classList.add('done');
  f.addEventListener('load', ok); setTimeout(ok, 9000);
  f.src = v.src;
  V.linkMeta(url).then(m => { if (m && m.title && alive()) { const s = $('.vw-bar span', box); s.textContent = m.title; s.title = m.desc || ''; } });
}

/* ===================================================== NATURE
   This site speaks HTML only. Open anything else and the planet objects:
   one natural disaster (assets/nature.js), and then you get your file. */
let DOOM = null;
const doomClear = () => document.body.classList.remove(...[...document.body.classList].filter(x => x.startsWith('doom-x-')));
// a shuffled bag: every disaster gets its turn before any comes back
function nextDisaster() {
  let bag = Array.isArray(store.bag) ? store.bag.filter(n => NATURE.names.includes(n)) : [];
  if (!bag.length) {
    bag = NATURE.names.slice();
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag[bag.length - 1] === store.lastDoom) bag.reverse();
  }
  const n = bag.pop(); store.bag = bag; store.lastDoom = n; persist();
  return n;
}
function doom(it) {
  if (DOOM || !it) return;
  closeMenus(); closeQL(true);
  if (!prefs.disasters || !NATURE || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { showQL(keyOf(it)); return; }
  if (renaming) commitRename();
  const name = nextDisaster(), [title, sub] = NATURE.text[name];
  const el = elFrom(`<div class="doom" role="alertdialog" aria-label="${esc(title)}: this is not an HTML file"><div class="doom-sky"></div>
    <div class="doom-alert pop"><div class="doom-hd">${ic('alert')}<span>Emergency alert</span></div><b>${esc(title)}</b><p>${esc(sub)}</p><i class="doom-bar"><i style="animation-duration:${NATURE.act}s"></i></i></div>
    <button class="doom-skip">Skip ›</button></div>`);
  document.body.append(el);
  const D = DOOM = { el, it, title };
  D.key = e => {
    if (DOOM !== D) return;
    if (e.key === 'Escape' || ((e.key === 'Enter' || e.key === ' ') && !e.repeat)) { e.preventDefault(); e.stopPropagation(); D.run && D.run.skip(); return; }
    if (e.key !== 'Tab') { e.preventDefault(); e.stopPropagation(); }
  };
  window.addEventListener('keydown', D.key, true);
  $('.doom-skip', el).onclick = () => D.run && D.run.skip();
  requestAnimationFrame(() => el.classList.add('in'));
  document.body.classList.add('doom-on', 'doom-x-' + NATURE.cls(name));
  const go = () => { if (DOOM === D) D.run = NATURE.play({ name, canvasHost: $('.doom-sky', el), win: F.win, onEnd: doomEnd,
    onHeal: n => { // the storm is over: HTML puts the page back together, piece by piece
      doomClear(); const a = $('.doom-alert', el); el.classList.add('heal');
      a.innerHTML = `<div class="doom-hd">${ic('code')}<span>All clear</span><em>0 / ${n}</em></div><b>Rebuilding from HTML</b><p>Every element remembers where it belongs.</p><i class="doom-bar"><i></i></i>`;
      a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop');
    },
    onDock: (i, n) => { $('.doom-hd em', el).textContent = `${i} / ${n}`; $('.doom-bar i', el).style.transform = `scaleX(${i / n})`; if (i === n) $('.doom-alert b', el).textContent = 'Good as new'; } }); };
  const st = $('.pp-stage', F.win); // a fresh selection is still loading its preview: let it, so the real thing gets thrown around
  if (st && !st.children.length) setTimeout(go, 280); else go();
}
function doomEnd() {
  const D = DOOM; if (!D) return;
  DOOM = null; D.run && D.run.stop(); doomClear();
  document.body.classList.remove('doom-on');
  window.removeEventListener('keydown', D.key, true);
  D.el.classList.add('out'); setTimeout(() => D.el.remove(), 420);
  const k = keyOf(D.it);
  if (byKey(k)) showQL(k, D.title);
}

/* ================================================== KEYBOARD SHORTCUTS */
function openShortcuts() {
  const sk = skin(), row = (l, k) => `<div><span>${esc(l)}</span><kbd>${esc(scText(k))}</kbd></div>`;
  const views = sk === 'win' ? [['Change view', '⌘⇧1 … 8']] : sk === 'ubuntu' ? [['Grid or list', '⌘1 / 2']] : [['Icons, List, Columns, Gallery', '1 2 3 4']];
  const G = [
    ['Files', [['Open', sk === 'mac' ? '⌘O' : 'Enter'], [L('ql'), 'Space'], [L('rename').replace('…', ''), 'F2'], [L('info'), '⌘I'], [L('del'), '⌘⌫'], ['New folder', '⌥⌘N'], ['Paste a file or link', '⌘V'], ['Undo', '⌘Z'], ['Select all', '⌘A']]],
    ['Getting around', [['Back', sk === 'mac' ? '⌘[' : 'Alt+←'], ['Forward', sk === 'mac' ? '⌘]' : 'Alt+→'], ['Enclosing folder', '⌘↑'], ['Search', '⌘F'], ['Search (one key)', '/'], ['Refresh', 'F5']]],
    ['Window', [...views, ['Commander', '⌘K'], ['Terminal', '⌃`'], ['Preview pane', sk === 'mac' ? '⇧⌘P' : 'Alt+P'], [L('settings'), '⌘,'], ['This list', '?']]],
  ];
  openPanel({ id: 'keys', title: 'Keyboard Shortcuts', w: 560, h: 480, minW: 320, minH: 260, body: `<div class="keys">${G.map(([t, rows]) => `<h4>${t}</h4>${rows.map(r => row(...r)).join('')}`).join('')}</div>` });
}

/* ====================================================== WINDOW CONTROLS */
function syncWC() {
  const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
  $$('[data-wc="max"]', F.win).forEach(b => {
    const mac = !!b.closest('.wc-mac');
    b.innerHTML = ic(mac ? (fs ? 'fsout' : 'fsin') : (fs ? 'wrestore' : 'wmax'));
    b.title = mac ? (fs ? 'Exit Full Screen' : 'Enter Full Screen') : (fs ? 'Restore Down' : 'Maximize');
  });
}
function wcAct(a) {
  if (a === 'max') toggleFullscreen();
  else if (a === 'min') minimizeSite();
  else if (a === 'close') closeSite();
}
function toggleFullscreen() {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
  const el = d.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!rq) { toast('Full screen is not available in this browser'); return; }
  try { const r = rq.call(el); if (r && r.catch) r.catch(() => toast('The browser blocked full screen')); } catch (e) { toast('Full screen is not available here'); }
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { document.body.classList.toggle('fs', !!(document.fullscreenElement || document.webkitFullscreenElement)); if (F.win) syncWC(); }));

// Minimize hides the window and starts the system's screensaver; the app icon in the
// dock (or taskbar) brings it back. Close tries to close the tab; browsers only allow
// that for tabs opened by a script, so otherwise the window closes to the desktop.
let AW = null;
function minimizeSite() { if (isM()) return; showAway('min'); }
function closeSite() {
  try { window.close(); } catch (e) {}
  setTimeout(() => { if (!window.closed) showAway('closed'); }, 150);
}
function showAway(mode) {
  if (AW) hideAway(true);
  closeMenus(); closeSheet();
  const sk = skin(), b = document.body;
  F.win.classList.add(mode === 'min' ? 'to-dock' : 'to-close');
  const el = elFrom(`<div class="away aw-${sk} aw-${mode}" role="dialog" aria-label="${mode === 'min' ? 'Minimized' : 'Closed'}">
    <canvas class="aw-cv"></canvas>
    ${sk === 'ubuntu' ? `<div class="aw-top"><span class="aw-act">Activities</span><span class="aw-clock"></span><span class="aw-tray">${ic('globe')}${ic('music')}${ic('power')}</span></div>` : ''}
    <div class="aw-lock"><div class="aw-date"></div><div class="aw-time"></div></div>
    <div class="aw-msg">${mode === 'min'
      ? `<b>${esc(SITE.name)} is minimized</b><span>Click the folder ${sk === 'win' ? 'on the taskbar' : 'in the dock'} to bring it back.</span>`
      : `<b>${esc(SITE.name)} was closed</b><span>The browser keeps this tab open. Close it yourself (${scText('⌘W')}), or click the folder ${sk === 'win' ? 'on the taskbar' : 'in the dock'} to open it again.</span>`}</div>
    ${sk === 'win'
      ? `<div class="aw-bar"><div class="aw-mid"><button class="aw-start" title="Start" aria-label="Start">${ic('tiles')}</button><span class="aw-search">${ic('search')}Search</span><button class="aw-app" data-aw="restore" title="${esc(SITE.name)}: ${L('app')}">${folderIcon({ id: 'aw', name: '' }, 28)}</button></div><div class="aw-tray"><span class="aw-clock"></span></div></div>`
      : `<div class="aw-dock">${sk === 'ubuntu' ? `<button class="aw-app" data-aw="restore" title="${esc(SITE.name)}">${folderIcon({ id: 'aw', name: '' }, 44)}</button><i class="aw-sep"></i><span class="aw-apps" title="Show Apps">${ic('showapps')}</span>` : `<button class="aw-app" data-aw="restore" title="${esc(SITE.name)}">${folderIcon({ id: 'aw', name: '' }, 50)}</button><i class="aw-sep"></i><span class="aw-trash" title="Trash">${trashSVG(false)}</span>`}</div>`}
  </div>`);
  b.append(el);
  b.classList.add('is-away');
  AW = { el, mode, raf: 0, tick: 0 };
  const tick = () => {
    const t = new Date();
    const time = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $$('.aw-clock', el).forEach(c => { c.innerHTML = sk === 'win' ? `${time}<br>${t.toLocaleDateString()}` : sk === 'ubuntu' ? `${t.toLocaleDateString([], { month: 'short', day: 'numeric' })}  ${time}` : time; });
    $('.aw-time', el).textContent = time;
    $('.aw-date', el).textContent = t.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  };
  tick(); AW.tick = setInterval(tick, 10000);
  el.addEventListener('click', e => { if (e.target.closest('[data-aw="restore"]')) restoreSite(); });
  startSaver($('.aw-cv', el), sk, mode);
  requestAnimationFrame(() => el.classList.add('in'));
}
function hideAway(now) {
  if (!AW) return;
  const a = AW; AW = null;
  cancelAnimationFrame(a.raf); clearInterval(a.tick); if (a.stop) a.stop();
  document.body.classList.remove('is-away');
  F.win.classList.remove('to-dock', 'to-close');
  if (now) { a.el.remove(); return; }
  a.el.classList.remove('in'); a.el.classList.add('out');
  setTimeout(() => a.el.remove(), 380);
}
function restoreSite() { hideAway(); F.win.classList.add('from-dock'); setTimeout(() => F.win.classList.remove('from-dock'), 450); F.content.focus({ preventScroll: true }); }

function startSaver(cv, sk, mode) {
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0;
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  const onR = () => size(); window.addEventListener('resize', onR);
  const still = mode === 'closed' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame;
  if (sk === 'win') {
    // Mystify: two bouncing outlines that leave a trail
    const mk = () => ({ p: Array.from({ length: 4 }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() < .5 ? -1 : 1) * (1.6 + Math.random() * 2.4), vy: (Math.random() < .5 ? -1 : 1) * (1.6 + Math.random() * 2.4) })), trail: [], hue: Math.random() * 360 });
    const shapes = [mk(), mk()]; let n = 0;
    frame = () => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      n++;
      for (const sh of shapes) {
        for (const v of sh.p) { v.x += v.vx; v.y += v.vy; if (v.x < 0 || v.x > W) v.vx *= -1; if (v.y < 0 || v.y > H) v.vy *= -1; }
        if (n % 5 === 0) { sh.trail.unshift(sh.p.map(v => [v.x, v.y])); if (sh.trail.length > 7) sh.trail.pop(); }
        sh.hue = (sh.hue + .35) % 360;
        [sh.p.map(v => [v.x, v.y]), ...sh.trail].forEach((pts, i) => {
          ctx.strokeStyle = `hsla(${sh.hue},100%,62%,${1 - i / 8})`; ctx.lineWidth = 1.6; ctx.beginPath();
          pts.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke();
        });
      }
    };
  } else if (sk === 'ubuntu') {
    // falling HTML tags on aubergine: a tribute to HTML in Ubuntu colours
    const TAGS_ = ['<html>', '<div>', '<canvas>', '<svg>', '<style>', '<script>', '<p>', '<a href>', '<body>', '<h1>', '<main>', '</>', '<!DOCTYPE html>', '<span>', '<input>', '<video>', '<table>', '<dialog>', '<details>', '<button>'];
    const gap = 96;
    let drops = [];
    const seed = () => { drops = Array.from({ length: Math.ceil(W / gap) + 1 }, (_, i) => ({ x: i * gap + Math.random() * 30, y: Math.random() * H, v: .6 + Math.random() * 1.8, t: TAGS_[Math.floor(Math.random() * TAGS_.length)], hot: Math.random() < .25 })); };
    seed();
    ctx.fillStyle = '#2c001e'; ctx.fillRect(0, 0, W, H);
    frame = () => {
      ctx.fillStyle = 'rgba(44,0,30,.14)'; ctx.fillRect(0, 0, W, H);
      ctx.font = '500 15px "Ubuntu Mono", "Ubuntu", ui-monospace, monospace';
      for (const d of drops) {
        ctx.fillStyle = d.hot ? '#ff7a45' : 'rgba(233,84,32,.55)';
        ctx.fillText(d.t, d.x, d.y);
        d.y += d.v * 2.2;
        if (d.y > H + 30) { d.y = -20 - Math.random() * H * .4; d.t = TAGS_[Math.floor(Math.random() * TAGS_.length)]; d.v = .6 + Math.random() * 1.8; d.hot = Math.random() < .25; }
      }
    };
    if (still) { for (let i = 0; i < 90; i++) frame(); }
  } else {
    // Flurry-style glowing streams
    const streams = Array.from({ length: 5 }, (_, i) => ({ hue: i * 72, a: Math.random() * 6, b: Math.random() * 6, s: .55 + Math.random() * .6 }));
    let t = Math.random() * 100;
    frame = () => {
      t += .007;
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const st of streams) for (let k = 0; k < 5; k++) {
        const tt = t * st.s + k * .01;
        const x = W / 2 + Math.sin(tt * 1.3 + st.a) * W * .32 + Math.sin(tt * 3.1 + st.b) * W * .06;
        const y = H / 2 + Math.cos(tt * 1.7 + st.b) * H * .3 + Math.cos(tt * 2.3 + st.a) * H * .08;
        const h = (st.hue + t * 40) % 360, r = 22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `hsla(${h},95%,72%,.45)`); g.addColorStop(1, `hsla(${h},95%,50%,0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    if (still) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) frame(); }
  }
  if (mode === 'closed') { cv.classList.add('wall'); return; }
  const loop = () => { if (!AW) return; frame(); AW.raf = requestAnimationFrame(loop); };
  if (!still) loop(); else frame();
  if (AW) AW.stop = () => window.removeEventListener('resize', onR);
}

/* ======================================================= LIVE FOLDERS */
// The published manifest is rebuilt by the GitHub Action whenever files/ changes.
// In case that has not run yet, the site also reads the repository's file list
// (one request per visit) and adds, removes or renames folders and pages to match.
function repoInfo() {
  const r = String(SITE.repo || '');
  let m = /github\.com\/([^/]+)\/([^/#?]+)/i.exec(r) || /^([\w.-]+)\/([\w.-]+)$/.exec(r);
  if (m) return { o: m[1], r: m[2].replace(/\.git$/, '') };
  const h = /^([\w-]+)\.github\.io$/i.exec(location.hostname);
  if (h) { const seg = location.pathname.split('/').filter(Boolean)[0]; return { o: h[1], r: seg && !/\.html?$/i.test(seg) ? seg : h[1] + '.github.io' }; }
  return null;
}
const prettyName = stem => { const t = stem.replace(/\.[^.]+$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
async function liveSync(force) {
  const R = repoInfo(); if (!R) return;
  const ck = `htmlonly:tree:${R.o}/${R.r}`;
  const manifestPaths = JSON.stringify(M.pages.map(p => p.file));
  let tree = null;
  try {
    const c = JSON.parse(sessionStorage.getItem(ck) || 'null');
    if (c && !force && c.manifestPaths === manifestPaths && Date.now() - c.t < 3e5) tree = c.tree;
  } catch (e) {}
  if (!tree) {
    try {
      const res = await fetch(`https://api.github.com/repos/${R.o}/${R.r}/git/trees/HEAD?recursive=1`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) return;
      const j = await res.json();
      tree = (j.tree || []).filter(x => /^files\//.test(x.path)).map(x => [x.path, x.type, x.size || 0]);
      try { sessionStorage.setItem(ck, JSON.stringify({ t: Date.now(), tree, manifestPaths })); } catch (e) {}
    } catch (e) { return; }
  }
  reconcile(tree);
}
function reconcile(tree) {
  const hiddenSeg = p => p.split('/').some(x => /^[._]/.test(x));
  const ORD_RE = /^(\d+)[\s._-]+(?=\S)/;
  const dirs = tree.filter(([p, t]) => t === 'tree' && !hiddenSeg(p)).map(([p]) => p.slice(6));
  const files = tree.filter(([p, t]) => t === 'blob' && !hiddenSeg(p));
  if (!files.length && !dirs.length) return;
  const sig = a => JSON.stringify(a.slice().sort());
  if (sig(dirs) === sig(M.folders.map(f => f.id)) && sig(files.map(f => f[0])) === sig(M.pages.filter(p => !/^https?:/i.test(p.file)).map(p => p.file))) return;
  const keyName = n => { const m = ORD_RE.exec(n); return [m ? 0 : 1, m ? +m[1] : 0, n.toLowerCase()]; };
  const cmpK = (a, b) => { const A = keyName(a.split('/').pop()), B = keyName(b.split('/').pop()); return A[0] - B[0] || A[1] - B[1] || (A[2] < B[2] ? -1 : A[2] > B[2] ? 1 : 0); };
  const oldF = new Map(M.folders.map((f, i) => [f.id, [f, i]]));
  const folders = dirs.slice().sort((a, b) => (oldF.has(a) ? oldF.get(a)[1] : 1e4) - (oldF.has(b) ? oldF.get(b)[1] : 1e4) || cmpK(a, b)).map(id => {
    const prev = oldF.get(id), parts = id.split('/');
    const f = Object.assign({}, prev ? prev[0] : {}, { id, name: parts[parts.length - 1].replace(ORD_RE, '') });
    if (parts.length > 1) f.parent = parts.slice(0, -1).join('/'); else delete f.parent;
    return f;
  });
  const byFile = new Map(M.pages.map(p => [p.file, p]));
  const byBase = new Map(); M.pages.forEach(p => { const b = p.file.split('/').pop().toLowerCase(); byBase.set(b, byBase.has(b) ? null : p); });
  const bySize = new Map(); M.pages.forEach(p => { if (p.size) bySize.set(p.size, bySize.has(p.size) ? null : p); });
  const pages = files.map(([path, , size]) => {
    const rel = path.slice(6), parts = rel.split('/'), base = parts[parts.length - 1];
    const prev = byFile.get(path) || byBase.get(base.toLowerCase()) || (!M.pages.some(p => p.file === path) && bySize.get(size)) || null;
    const pg = Object.assign({ title: /\.html?$/i.test(base) ? prettyName(base) : base, tags: [] }, prev || {}, { file: path, size });
    if (prev && prev.file !== path) delete pg.id;
    if (parts.length > 1) pg.folder = parts.slice(0, -1).join('/'); else delete pg.folder;
    return pg;
  });
  M.folders = folders; M.pages = pages.concat(M.pages.filter(p => /^https?:/i.test(p.file))); // links have no file in the repository
  mFolderIdx.clear(); M.folders.forEach((f, i) => mFolderIdx.set(f.id, i));
  mPageById.clear(); M.pages.forEach((p, i) => mPageById.set(p.id || p.file, { p, i }));
  rebuild();
  baseline = computeBaseline(); markDirty();
  if (cur.t === 'folder' && !db.folders.has(cur.id)) go({ t: 'folder', id: ROOT }, { push: false, force: true });
  else render();
}
function refreshAll() {
  ppKey = undefined;
  render();
  F.content.classList.remove('refreshing'); void F.content.offsetWidth; F.content.classList.add('refreshing');
  liveSync(true);
}

/* ======================================================= UPDATE NOTES */
// Write update notes in UPDATES.md at the top of the repository: one "## Title"
// per update, newest first. The site shows them under "What's new".
let NOTES = null;
async function loadNotes() {
  if (NOTES) return NOTES;
  try {
    const r = await fetch('UPDATES.md', { cache: 'no-cache' });
    NOTES = r.ok ? parseNotes(await r.text()) : [];
  } catch (e) { NOTES = []; }
  return NOTES;
}
function mdInline(t) {
  return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\.?\/|#)[^)\s]*|[\w./-]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function parseNotes(md) {
  const out = []; let n = null;
  for (const line of md.split(/\r?\n/)) {
    const h = /^##\s+(.+)/.exec(line);
    if (h) { n = { title: h[1].trim(), lines: [] }; out.push(n); continue; }
    if (n) n.lines.push(line);
  }
  return out.map(x => ({ title: x.title, html: x.lines.join('\n').trim().split(/\n{2,}/).filter(Boolean).map(b => {
    const ls = b.split('\n');
    if (ls.every(l => /^\s*[-*]\s+/.test(l))) return '<ul>' + ls.map(l => `<li>${mdInline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('') + '</ul>';
    if (/^###\s+/.test(b)) return `<h5>${mdInline(b.replace(/^###\s+/, ''))}</h5>`;
    return `<p>${mdInline(ls.join(' '))}</p>`;
  }).join('') }));
}
async function openNotes() {
  const el = openPanel({ id: 'notes', cls: 'notes-w', title: skin() === 'win' ? "What's new" : "What's New", w: 520, h: 560, minW: 320, minH: 280, body: '<div class="notes"><p class="hint">Loading…</p></div>' });
  const N = await loadNotes();
  const box = $('.notes', el); if (!box) return;
  box.innerHTML = N.length
    ? N.map((n, i) => `<article${i ? '' : ' class="latest"'}><h4>${i ? '' : '<span class="new">Latest</span>'}${mdInline(n.title)}</h4>${n.html}</article>`).join('')
    : `<p class="hint">No update notes yet. Add them to <code>UPDATES.md</code> in the repository: one <code>## Title</code> per update, newest first.</p>`;
  if (N[0]) { store.noteSeen = N[0].title; persist(); }
}
async function checkNotes() {
  const N = await loadNotes(); if (!N.length) return;
  if (!store.noteSeen) { store.noteSeen = N[0].title; persist(); return; }
  if (store.noteSeen !== N[0].title) setTimeout(() => toast(`Updated: ${N[0].title.replace(/[*`]/g, '')}`, { action: 'Read', run: openNotes }), 1200);
}

/* ======================================================= EASTER EGGS */
function confetti() {
  const box = elFrom('<div class="confetti" aria-hidden="true"></div>');
  const cols = ['#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#e95420'];
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};--dx:${(Math.random() - .5) * 240}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * .4}s;animation-duration:${1.6 + Math.random() * 1.4}s`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3600);
}
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konami = 0;
document.addEventListener('keydown', e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  konami = k === KONAMI[konami] ? konami + 1 : (k === KONAMI[0] ? 1 : 0);
  if (konami === KONAMI.length) {
    konami = 0;
    document.body.classList.toggle('party');
    confetti();
    toast(document.body.classList.contains('party') ? '<html> mode on: anything is possible in HTML.' : '<html> mode off.');
  }
}, true);

/* ============================================================ QUICK LOOK */
let ql = null;
function showQL(k, after) {
  if (!k) return;
  closeQL(true);
  const it = byKey(k); if (!it) return;
  const wrap = elFrom(`<div class="ql-wrap"><div class="ql" role="dialog" aria-label="Quick Look"><div class="ql-hd"><button class="tbtn" data-q="close" title="Close (Space)">${ic('x')}</button><button class="tbtn" data-q="full" title="Fill the window">${ic('expand')}</button><div class="ttl"><span></span></div><button class="tbtn" data-q="prev" title="Previous (←)">${ic('back')}</button><button class="tbtn" data-q="next" title="Next (→)">${ic('fwd')}</button><span class="ql-x"></span></div><div class="ql-bd"></div></div></div>`);
  document.body.append(wrap);
  const q = wrap.firstElementChild;
  const src = $(`[data-key="${cssq(k)}"] .ic, [data-key="${cssq(k)}"] .sic`, F.content);
  if (src) {
    const r = src.getBoundingClientRect(), b = q.getBoundingClientRect();
    q.style.setProperty('--qx', (r.left + r.width / 2 - b.left) + 'px');
    q.style.setProperty('--qy', (r.top + r.height / 2 - b.top) + 'px');
  }
  ql = { k, wrap };
  fillQL(it, after);
  wrap.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b || !ql) return;
    const a = b.dataset.q;
    if (a === 'close') closeQL();
    else if (a === 'full') q.classList.toggle('full');
    else if (a === 'prev') qlStep(-1);
    else if (a === 'next') qlStep(1);
    else if (a === 'dl') downloadItem(byKey(ql.k));
    else if (a === 'edit') { const x = byKey(ql.k); closeQL(); openEditor(x.id); }
    else if (a === 'again') { const x = byKey(ql.k); closeQL(true); doom(x); }
    else if (a === 'open') { const x = byKey(ql.k); closeQL(); openItem(x, { mode: 'tab' }); }
  });
}
function fillQL(it, after) {
  const q = ql.wrap.firstElementChild, page = it.kind === 'page', link = linkOf(it), file = page && !link && !isHTML(it);
  $('.ql-x', q).innerHTML = file ? `${canEdit(it) ? `<button class="btn" data-q="edit">${ic('pencil')} Edit</button>` : ''}<button class="btn" data-q="dl">${ic('download')} Download</button>` : `<button class="btn" data-q="open">${ic('external')} ${link ? 'Visit' : 'Open'}</button>`;
  const old = $('.ql-ft', q); if (old) old.remove();
  if (after) q.append(elFrom(`<div class="ql-ft">${ic('alert')}<span>That wasn’t HTML, so nature sent ${/^[aeiou]/i.test(after) ? 'an' : 'a'} <b>${esc(after.toLowerCase())}</b>. 0 HTML files harmed.</span><button class="btn" data-q="again">${ic('reload')} Again</button></div>`));
  $('.ttl span', q).innerHTML = `${esc(nameOf(it))} <small>· ${esc(it.kind === 'folder' ? count(children(it.id).length, 'item') : link ? new URL(link).hostname : fmtSize(it.size))}</small>`;
  const bd = $('.ql-bd', q);
  if (it.kind === 'folder') {
    bd.innerHTML = `<div class="ql-folder">${folderIcon(it, 160)}<h3 style="margin:0">${esc(it.name)}</h3><span style="color:var(--text-2)">${count(children(it.id).length, 'item')}</span><button class="btn pri" data-q="open">Open</button></div>`;
  } else if (!isHTML(it)) {
    bd.innerHTML = '<div class="ql-view"></div>';
    mountView(bd.firstElementChild, it, true);
    touchRecent(it.id);
  } else {
    bd.innerHTML = `<div class="ql-load"><div><div class="spin"></div>Loading ${esc(fmtSize(it.size))}…</div></div><iframe title="${esc(nameOf(it))}" src="${esc(hrefOf(it))}" allow="fullscreen; autoplay; clipboard-write; gamepad; accelerometer; gyroscope" allowfullscreen${sandboxOf(it)}></iframe>`;
    const f = $('iframe', bd), l = $('.ql-load', bd);
    f.addEventListener('load', () => l.classList.add('done'));
    touchRecent(it.id);
  }
}
function qlStep(d) {
  if (!ql) return;
  const i = order.indexOf(ql.k);
  const n = order[clamp(i + d, 0, order.length - 1)];
  if (n && n !== ql.k) { ql.k = n; selectOnly(n, true); fillQL(byKey(n)); }
}
function closeQL(instant) {
  if (!ql) return;
  const w = ql.wrap; ql = null;
  if (instant) { w.remove(); return; }
  w.firstElementChild.classList.add('out');
  setTimeout(() => w.remove(), 200);
  F.content.focus({ preventScroll: true });
}

/* ============================================================= COMMANDER */
let CM = null;
function fuzzy(q, s, strict) {
  if (!q) return 1;
  q = q.toLowerCase(); s = String(s || '').toLowerCase();
  const i = s.indexOf(q);
  if (i >= 0) return 100 + (i === 0 ? 60 : /[\s\-_/.›]/.test(s[i - 1]) ? 30 : 0) - Math.min(i, 30) + (s.length === q.length ? 40 : 0);
  if (strict) return 0;
  let j = 0, sc = 0, last = -2;
  for (let x = 0; x < s.length && j < q.length; x++) {
    if (s[x] === q[j]) { sc += x === last + 1 ? 4 : 1; if (x === 0 || /[\s\-_/.]/.test(s[x - 1])) sc += 5; last = x; j++; }
  }
  return j === q.length ? sc : 0;
}
function hl(text, q) {
  text = String(text); q = (q || '').trim();
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}
function commands() {
  const C = [
    { label: 'New Folder', icon: 'folderplus', sc: '⌥⌘N', when: () => cur.t === 'folder', run: () => { showFinder(); isM() ? newFolderPrompt() : newFolder(); } },
    ...NEW_TYPES.map(([e, , lo, icn]) => ({ label: `New ${lo} (.${e})`, icon: icn, kw: 'file create make document ' + e, when: () => cur.t === 'folder', run: () => { showFinder(); isM() ? newFilePrompt(e) : newFile(e); } })),
    { label: 'New File of Any Type…', icon: 'plus', kw: 'file create make other extension', when: () => cur.t === 'folder', run: () => { showFinder(); newFilePrompt(''); } },
    { label: 'New Web Link…', icon: 'link', kw: 'url website bookmark add https', when: () => cur.t === 'folder', run: () => { showFinder(); newLinkPrompt(); } },
    { label: 'Add Files From This Device…', icon: 'download', kw: 'upload import pdf image drop open', when: () => cur.t === 'folder', suggest: 1, run: () => { showFinder(); pickFiles(); } },
    { label: 'Random Page', icon: 'shuffle', kw: 'lucky surprise me', suggest: 1, run: randomPage },
    { label: 'Open Terminal', icon: 'terminal', sc: '⌃`', kw: 'shell console zsh', suggest: 1, run: openTerminal },
    ...viewItems().filter(x => x && x.label && !x.sub && x.run && x.label !== 'Preview pane' && x.label !== 'Navigation pane' && x.label !== 'Status bar').map(x => ({ label: `View: ${x.label.replace(/^as /, '')}`, icon: x.icon, kw: 'layout view', run: () => { showFinder(); x.run(); } })),
    { label: 'Clean Up', icon: 'broom', kw: 'tidy arrange grid snap', when: () => cur.t === 'folder' && !isM() && skin() === 'mac', run: () => cleanUp() },
    { label: 'Clean Up by Name', icon: 'broom', when: () => cur.t === 'folder' && !isM() && skin() === 'mac', run: () => cleanUp('name') },
    { label: 'Clean Up by Date', icon: 'broom', when: () => cur.t === 'folder' && !isM() && skin() === 'mac', run: () => cleanUp('date') },
    { label: `Style: Automatic (${OS_NAME[SYS_OS]})`, icon: 'palette', kw: 'theme skin look os system default', run: () => setSkin('') },
    ...SKINS.map(([id, n]) => ({ label: `Style: ${n}`, icon: 'palette', kw: 'theme skin look os windows linux ubuntu mac finder explorer nautilus', suggest: id !== skin() ? 1 : 0, run: () => setSkin(id) })),
    { label: 'Full Screen', icon: 'expand', kw: 'maximize fullscreen', run: toggleFullscreen },
    { label: 'Minimize', icon: 'minus', kw: 'screensaver hide', when: () => !isM(), run: minimizeSite },
    { label: "What's New", icon: 'whatsnew', kw: 'update notes changelog release', run: openNotes },
    { label: 'Reset Everything to Default…', icon: 'restore', kw: 'factory original clear storage', run: resetAll },
    { label: 'Appearance: Light', icon: 'sun', kw: 'theme mode', run: () => setTheme('light') },
    { label: 'Appearance: Dark', icon: 'moon', kw: 'theme mode night', suggest: 1, run: () => setTheme('dark') },
    { label: 'Appearance: Auto', icon: 'auto', kw: 'theme mode system', run: () => setTheme('auto') },
    { label: 'Toggle Preview', icon: 'pane', sc: '⇧⌘P', kw: 'live iframe try', when: () => !isM(), run: togglePreview },
    { label: 'Toggle Sidebar', icon: 'sidebar', sc: '⌃⌘S', when: () => !isM(), run: toggleSidebar },
    { label: 'Go to Recents', icon: 'clock', run: () => { showFinder(); go({ t: 'recents' }); } },
    { label: 'Go to All Pages', icon: 'layers', suggest: 1, run: () => { showFinder(); go({ t: 'all' }); } },
    { label: `Go to ${SITE.name}`, icon: 'home', kw: 'home root', run: () => { showFinder(); go({ t: 'folder', id: ROOT }); } },
    { label: 'Go to Trash', icon: 'trash', run: () => { showFinder(); go({ t: 'trash' }); } },
    { label: 'Empty Trash…', icon: 'trash', run: emptyTrash },
    { label: 'Undo', icon: 'restore', sc: '⌘Z', when: () => undos.length > 0, run: undo },
    { label: 'Export manifest.js', icon: 'download', kw: 'save publish commit download', run: exportFile },
    { label: 'Copy manifest.js to Clipboard', icon: 'copy', kw: 'save publish', run: () => copyText(manifestText(), 'manifest.js copied to the clipboard') },
    { label: 'Discard Local Changes…', icon: 'restore', kw: 'reset revert', when: () => dirty, run: resetLocal },
    { label: 'Settings…', icon: 'sliders', sc: '⌘,', kw: 'preferences options', suggest: 1, run: openSettings },
    { label: 'Keyboard Shortcuts', icon: 'keyboard', sc: '?', kw: 'help keys', run: openShortcuts },
    { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
    ...ACCENTS.map(([id]) => ({ label: `Accent Colour: ${id[0].toUpperCase() + id.slice(1)}`, icon: 'palette', kw: 'color highlight', run: () => setAccent(id) })),
    ...TAGS.map(t => ({ label: `Show Tag: ${t.name}`, icon: 'tag', run: () => { showFinder(); go({ t: 'tag', id: t.id }); } })),
  ];
  if (SITE.repo) C.push({ label: 'Open Source Code', icon: 'code', kw: 'github repo', run: () => window.open(SITE.repo, '_blank') });
  return C.filter(c => !c.when || c.when());
}
function cmdrRows(q) {
  const raw = q.trim(), cmdOnly = raw.startsWith('>'), s = cmdOnly ? raw.slice(1).trim() : raw;
  const pageRow = p => ({ html: iconFor(p, 26, { noThumb: true }), title: nameOf(p), sub: `${pathName(p.folder)} · ${p.file}`, right: fmtSize(p.size), run: nt => openItem(p, { newTab: nt }) });
  const folderRow = f => ({ html: folderIcon(f, 26), title: f.name, sub: pathName(f.parent || ROOT) + ' · ' + count(children(f.id).length, 'item'), right: 'Folder', run: nt => openItem(f, { newTab: nt }) });
  const cmdRow = c => ({ html: ic(c.icon), title: c.label, sub: '', right: c.sc ? scText(c.sc) : '', run: c.run });
  const cmds = commands();
  if (!s && !cmdOnly) {
    const rec = recentPages(5);
    return [
      [rec.length ? 'Recent' : 'Latest', (rec.length ? rec : livePages().sort(sorter('date')).slice(0, 5)).map(pageRow)],
      ['Suggestions', cmds.filter(c => c.suggest).map(cmdRow)],
    ];
  }
  const rank = (list, fields) => list.map(x => [Math.max(...fields(x).map(([v, w]) => fuzzy(s, v, w < 1) * w)), x]).filter(r => r[0] > 0).sort((a, b) => b[0] - a[0]);
  const C = rank(cmds, c => [[c.label, 1], [c.kw || '', .6]]);
  if (cmdOnly) return [['Commands', C.slice(0, 30).map(r => cmdRow(r[1]))]];
  const P = rank(livePages(), p => [[nameOf(p), 1.1], [p.file, .7], [(p.tags || []).map(tagName).join(' '), .6], [pathName(p.folder), .5], [p.description || '', .35]]);
  const Fo = rank(liveFolders(), f => [[f.name, 1.05], [pathName(f.id), .5]]);
  const top = [P[0] && [P[0][0], pageRow(P[0][1]), 'p'], Fo[0] && [Fo[0][0], folderRow(Fo[0][1]), 'f'], C[0] && [C[0][0] * .9, cmdRow(C[0][1]), 'c']].filter(Boolean).sort((a, b) => b[0] - a[0])[0];
  const groups = [], url = V.parseLink(s) || V.maybeLink(s);
  if (url) groups.push(['Web address', [
    cur.t === 'folder' ? cmdRow({ icon: 'link', label: `Save ${V.shortName(url)} here as a link`, run: () => { showFinder(); newLink(url, V.shortName(url), cur.id); } }) : null,
    cmdRow({ icon: 'external', label: `Open ${V.shortName(url)}`, run: () => openTab(url) })].filter(Boolean)]);
  if (top) groups.push(['Top Hit', [top[1]]]);
  const skip = t => top && top[2] === t ? 1 : 0;
  if (P.length > skip('p')) groups.push(['Pages', P.slice(skip('p'), 8).map(r => pageRow(r[1]))]);
  if (Fo.length > skip('f')) groups.push(['Folders', Fo.slice(skip('f'), 6).map(r => folderRow(r[1]))]);
  if (C.length > skip('c')) groups.push(['Commands', C.slice(skip('c'), 6).map(r => cmdRow(r[1]))]);
  return groups;
}
function openCommander(q = '') {
  if (CM) { CM.inp.focus(); CM.inp.select(); return; }
  closeMenus(); closeSheet();
  const wrap = elFrom(`<div class="cmdr-wrap"><div class="cmdr" role="dialog" aria-label="Commander"><div class="cmdr-in">${ic('search')}<input placeholder="Search pages, folders and commands" spellcheck="false" autocomplete="off" autocapitalize="off" enterkeyhint="go" aria-label="Commander"><kbd>esc</kbd></div><div class="cmdr-res" role="listbox"></div><div class="cmdr-ft"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>${isMac ? '⌘' : 'Ctrl'}</kbd><kbd>↵</kbd> new tab</span><span class="sp"></span><span>type <kbd>&gt;</kbd> for commands only</span></div></div></div>`);
  document.body.append(wrap);
  const inp = $('input', wrap), res = $('.cmdr-res', wrap);
  CM = { wrap, inp, res, list: [], idx: 0 };
  const setIdx = (i, scroll = true) => {
    if (!CM.list.length) return;
    CM.idx = (i + CM.list.length) % CM.list.length;
    $$('.cr', res).forEach(r => r.classList.toggle('on', +r.dataset.i === CM.idx));
    const n = $(`.cr[data-i="${CM.idx}"]`, res);
    if (n && scroll) n.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const groups = cmdrRows(inp.value);
    const s = inp.value.trim().replace(/^>\s*/, '');
    CM.list = []; let h = '';
    for (const [title, rows] of groups) {
      if (!rows.length) continue;
      h += `<div class="cg">${esc(title)}</div>`;
      for (const r of rows) {
        h += `<div class="cr" data-i="${CM.list.length}" role="option"><span class="cri">${r.html}</span><span class="crt"><b>${hl(r.title, s)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="crk">${esc(r.right || '')}</span></div>`;
        CM.list.push(r);
      }
    }
    res.innerHTML = h || `<div class="cmdr-none">No matches for “${esc(inp.value.trim())}”</div>`;
    setIdx(0);
  };
  const run = (i, nt) => { const r = CM.list[i]; if (!r) return; closeCommander(); r.run(nt); };
  inp.value = q;
  update();
  inp.addEventListener('input', update);
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); setIdx(CM.idx + 1); }
    else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); setIdx(CM.idx - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(CM.idx, e.metaKey || e.ctrlKey); }
    else if (e.key === 'Escape') { e.preventDefault(); closeCommander(); }
  });
  wrap.addEventListener('pointerdown', e => { if (e.target === wrap) closeCommander(); });
  res.addEventListener('pointermove', e => { const r = e.target.closest('.cr'); if (r && +r.dataset.i !== CM.idx) setIdx(+r.dataset.i, false); });
  res.addEventListener('click', e => { const r = e.target.closest('.cr'); if (r) run(+r.dataset.i, e.metaKey || e.ctrlKey); });
  inp.focus();
}
function closeCommander() { if (!CM) return; CM.wrap.remove(); CM = null; if (activeWin === F.win) F.content.focus({ preventScroll: true }); }

/* ============================================================== TERMINAL */
const T = { cwd: ROOT, hist: [], hi: 0 };
function tPath(fid) { const a = ancestors(fid).slice(1).map(f => f.name.includes(' ') ? `"${f.name}"` : f.name); return '~' + (a.length ? '/' + a.join('/') : ''); }
function tResolve(arg) {
  arg = (arg || '').trim().replace(/^["']|["']$/g, '');
  if (!arg || arg === '~' || arg === '/' || arg === '~/') return db.folders.get(ROOT);
  let fid = /^[~/]/.test(arg) ? ROOT : T.cwd;
  const parts = arg.replace(/^~?\/?/, '').split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p === '.') continue;
    if (p === '..') { fid = (db.folders.get(fid) || {}).parent || ROOT; continue; }
    const lc = p.toLowerCase(), kids = children(fid);
    const m = kids.find(c => nameOf(c).toLowerCase() === lc || c.id.toLowerCase() === lc || (c.file && c.file.toLowerCase() === lc))
      || kids.find(c => nameOf(c).toLowerCase().startsWith(lc) || (c.file && c.file.toLowerCase().startsWith(lc)));
    if (!m) return null;
    if (m.kind === 'page') return i === parts.length - 1 ? m : null;
    fid = m.id;
  }
  return db.folders.get(fid);
}
function tArgs(s) { const out = []; s.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (_, a, b, c) => { out.push(a ?? b ?? c); }); return out; }
function openTerminal() {
  if (isM()) closeSheet();
  const fresh = !wins.has('terminal');
  const el = openPanel({ id: 'terminal', cls: 'term', title: 'guest — htmlsh — 80×24', w: 680, h: 430, minW: 360, minH: 220, body: '<div class="term-out"></div><div class="term-line"><span class="t-ps"></span><input class="term-in" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Terminal input"></div>' });
  if (fresh) {
    bounceDock('terminal');
    const out = $('.term-out', el), inp = $('.term-in', el), body = $('.wb', el);
    T.out = out; T.inp = inp; T.body = body;
    tPrint(`<span class="t-dim">Last login: ${esc(new Date().toString().slice(0, 24))} on ttys000</span>`);
    tPrint(`Welcome to <b>${esc(SITE.name)}</b>. ${esc(SITE.tagline)}  Type <span class="t-acc">help</span> to begin.`);
    tPrompt();
    body.addEventListener('click', e => { if (!window.getSelection().toString() && !e.target.closest('.t-link')) inp.focus(); });
    out.addEventListener('click', e => { const l = e.target.closest('.t-link'); if (!l) return; const it = byKey(l.dataset.k); if (it) openItem(it); });
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = inp.value; inp.value = ''; tRun(v); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (T.hi > 0) { T.hi--; inp.value = T.hist[T.hi] || ''; } }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (T.hi < T.hist.length) { T.hi++; inp.value = T.hist[T.hi] || ''; } }
      else if (e.key === 'Tab') { e.preventDefault(); tComplete(); }
      else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
      else if (e.key === 'c' && e.ctrlKey) { e.preventDefault(); tPrint(`<span class="t-ps">${tPS()}</span> ${esc(inp.value)}^C`); inp.value = ''; }
    });
  }
  setTimeout(() => T.inp && T.inp.focus(), 30);
}
const tPS = () => `guest@${esc(SITE.name.toLowerCase())} <b>${esc(tPath(T.cwd))}</b> %`;
function tPrompt() { const ps = T.out && T.out.parentNode && $('.t-ps', T.out.parentNode); if (ps) ps.innerHTML = tPS(); }
function tPrint(h) { if (!T.out) return; const d = document.createElement('div'); d.innerHTML = h; T.out.append(d); T.body.scrollTop = T.body.scrollHeight; }
function tComplete() {
  const v = T.inp.value, m = v.match(/^(.*?)(\S*)$/);
  const head = m[1], tail = m[2].replace(/^"/, '');
  const slash = tail.lastIndexOf('/');
  const dir = slash >= 0 ? tResolve(tail.slice(0, slash) || '/') : db.folders.get(T.cwd);
  if (!dir || dir.kind !== 'folder') return;
  const pre = tail.slice(slash + 1).toLowerCase();
  const opts = children(dir.id).filter(c => nameOf(c).toLowerCase().startsWith(pre));
  if (opts.length === 1) {
    const n = nameOf(opts[0]), q = n.includes(' ') ? `"${tail.slice(0, slash + 1)}${n}"` : tail.slice(0, slash + 1) + n;
    T.inp.value = head + q + (opts[0].kind === 'folder' ? '/' : ' ');
  } else if (opts.length > 1) tPrint(opts.map(o => `<span class="${o.kind === 'folder' ? 't-dir' : 't-pg'}">${esc(nameOf(o))}</span>`).join('   '));
}
function tLs(f, long) {
  const kids = children(f.id).sort(sorter('kind'));
  if (!kids.length) return '<span class="t-dim">(empty)</span>';
  if (!long) return kids.map(c => c.kind === 'folder' ? `<span class="t-dir">${esc(c.name)}/</span>` : `<span class="t-pg t-link" data-k="${esc(keyOf(c))}">${esc(nameOf(c))}</span>`).join('   ');
  return kids.map(c => {
    const d = new Date(c.kind === 'page' ? c.modified : tsOf(c) || Date.now());
    const ds = isNaN(d) ? '            ' : d.toLocaleDateString([], { month: 'short', day: '2-digit' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const tags = (c.tags || []).map(t => `<span style="color:${TAGC[t]}">●</span>`).join('');
    return `<span class="t-dim">${c.kind === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--'}  guest  ${(c.kind === 'folder' ? String(children(c.id).length) + ' items' : fmtSize(c.size)).padStart(10)}  ${ds}</span>  ${c.kind === 'folder' ? `<span class="t-dir">${esc(c.name)}/</span>` : `<span class="t-pg t-link" data-k="${esc(keyOf(c))}">${esc(nameOf(c))}</span> <span class="t-dim">${esc(c.file)}</span>`} ${tags}`;
  }).join('\n');
}
function tTree(fid, pre = '') {
  const kids = children(fid).sort(sorter('kind'));
  return kids.map((c, i) => {
    const lastOne = i === kids.length - 1;
    const line = `<span class="t-dim">${pre}${lastOne ? '└── ' : '├── '}</span>${c.kind === 'folder' ? `<span class="t-dir">${esc(c.name)}</span>` : `<span class="t-pg t-link" data-k="${esc(keyOf(c))}">${esc(nameOf(c))}</span>`}`;
    return c.kind === 'folder' ? [line, tTree(c.id, pre + (lastOne ? '    ' : '│   '))].filter(Boolean).join('\n') : line;
  }).join('\n');
}
function tRun(line) {
  tPrint(`<span class="t-ps">${tPS()}</span> ${esc(line)}`);
  const s = line.trim();
  if (!s) return;
  T.hist.push(s); T.hi = T.hist.length;
  const [cmd, ...args] = tArgs(s);
  const rest = args.join(' ');
  const err = m => tPrint(`<span class="t-err">${esc(cmd)}: ${esc(m)}</span>`);
  switch (cmd.toLowerCase()) {
    case 'help': tPrint([
      '<span class="t-acc">Navigate</span>   ls [-l] [dir]   cd &lt;dir&gt;   pwd   tree   find &lt;words&gt;',
      '<span class="t-acc">Pages</span>      open &lt;page|dir|.&gt;   info &lt;item&gt;   random   recent',
      '<span class="t-acc">Organise</span>   mkdir &lt;name&gt;   touch &lt;file or https://link&gt;   rm &lt;item&gt; (to Trash)   tag &lt;colour&gt; &lt;item&gt;',
      '<span class="t-acc">Look</span>       theme light|dark|auto   accent &lt;colour&gt;   wallpaper &lt;name&gt;   view icons|list|columns|gallery',
      '<span class="t-acc">Other</span>      neofetch   echo   date   whoami   history   clear   export   exit',
      '<span class="t-dim">Tab completes names. ↑/↓ walk history. Click a page name to open it.</span>'].join('\n')); break;
    case 'ls': case 'll': case 'dir': {
      const long = cmd === 'll' || args.includes('-l') || args.includes('-la');
      const target = args.filter(a => !a.startsWith('-')).join(' ');
      const f = target ? tResolve(target) : db.folders.get(T.cwd);
      if (!f) return err(`${target}: No such file or directory`);
      if (f.kind === 'page') return tPrint(`<span class="t-pg">${esc(nameOf(f))}</span> <span class="t-dim">${esc(f.file)}</span>`);
      tPrint(tLs(f, long)); break;
    }
    case 'cd': {
      const f = tResolve(rest || '~');
      if (!f) return err(`no such directory: ${rest}`);
      if (f.kind !== 'folder') return err(`not a directory: ${rest}`);
      T.cwd = f.id; tPrompt(); break;
    }
    case 'pwd': tPrint(esc(tPath(T.cwd))); break;
    case 'tree': { const f = rest ? tResolve(rest) : db.folders.get(T.cwd); if (!f || f.kind !== 'folder') return err('not a directory'); tPrint(`<span class="t-dir">${esc(tPath(f.id))}</span>\n` + (tTree(f.id) || '<span class="t-dim">(empty)</span>')); break; }
    case 'open': {
      if (!rest || rest === '.') { showFinder(); go({ t: 'folder', id: T.cwd }); tPrint('<span class="t-dim">Opened in Finder.</span>'); break; }
      const f = tResolve(rest);
      if (!f) { const hit = searchItems(rest, null)[0]; if (hit) { openItem(hit); tPrint(`<span class="t-ok">→</span> ${esc(nameOf(hit))}`); break; } return err(`${rest}: not found`); }
      openItem(f); tPrint(`<span class="t-ok">→</span> ${esc(nameOf(f))}`); break;
    }
    case 'find': case 'search': case 'grep': {
      const r = searchItems(rest, null);
      tPrint(r.length ? r.map(it => `${it.kind === 'folder' ? `<span class="t-dir">${esc(it.name)}/</span>` : `<span class="t-pg t-link" data-k="${esc(keyOf(it))}">${esc(nameOf(it))}</span>`}  <span class="t-dim">${esc(pathName(parentOf(it) || ROOT))}</span>`).join('\n') : '<span class="t-dim">no matches</span>'); break;
    }
    case 'info': case 'stat': case 'cat': {
      const f = tResolve(rest); if (!f) return err(`${rest}: not found`);
      const rows = f.kind === 'folder' ? [['Name', f.name], ['Kind', 'Folder'], ['Items', children(f.id).length], ['Path', tPath(f.id)]]
        : [['Title', nameOf(f)], ['File', f.file], ['Size', fmtSize(f.size)], ['Modified', fmtDate(f.modified)], ['Folder', pathName(f.folder)], ['Tags', (f.tags || []).map(tagName).join(', ') || '-'], ['About', f.description || '-']];
      tPrint(rows.map(([a, b]) => `<span class="t-acc">${a.padEnd(9)}</span>${esc(b)}`).join('\n')); break;
    }
    case 'mkdir': { if (!rest) return err('usage: mkdir <name>'); newFolder(T.cwd, rest); render(); tPrint(`<span class="t-ok">created</span> ${esc(rest)}/`); break; }
    case 'touch': { if (!rest) return err('usage: touch <name>'); if (newFile('', rest, T.cwd)) tPrint(`<span class="t-ok">created</span> ${esc(rest)}`); break; }
    case 'rm': case 'trash': { const f = tResolve(rest); if (!f || f.id === ROOT) return err(`${rest}: not found`); trashItems([keyOf(f)]); tPrint(`<span class="t-dim">moved to Trash:</span> ${esc(nameOf(f))}`); break; }
    case 'tag': {
      const [colour, ...what] = args; const f = tResolve(what.join(' '));
      if (!TAGC[colour]) return err(`colours: ${TAGS.map(t => t.id).join(', ')}`);
      if (!f) return err('usage: tag <colour> <item>');
      toggleTag([keyOf(f)], colour); tPrint(`<span style="color:${TAGC[colour]}">●</span> ${esc(nameOf(f))}`); break;
    }
    case 'theme': if (!['light', 'dark', 'auto'].includes(args[0])) return err('usage: theme light|dark|auto'); setTheme(args[0]); tPrint(`theme → ${esc(args[0])}`); break;
    case 'accent': if (!ACCENTS.some(a => a[0] === args[0])) return err(`colours: ${ACCENTS.map(a => a[0]).join(', ')}`); setAccent(args[0]); tPrint(`accent → ${esc(args[0])}`); break;
    case 'wallpaper': if (!WALLPAPERS.some(w => w[0] === args[0])) return err(`wallpapers: ${WALLPAPERS.map(w => w[0]).join(', ')}`); setWallpaper(args[0]); tPrint(`wallpaper → ${esc(args[0])}`); break;
    case 'view': if (!['icons', 'list', 'columns', 'gallery'].includes(args[0])) return err('usage: view icons|list|columns|gallery'); showFinder(); setView(args[0]); break;
    case 'random': randomPage(); break;
    case 'recent': case 'recents': { const r = recentPages(10); tPrint(r.length ? r.map(p => `<span class="t-pg t-link" data-k="${esc(keyOf(p))}">${esc(nameOf(p))}</span>`).join('\n') : '<span class="t-dim">nothing opened yet</span>'); break; }
    case 'clear': case 'cls': T.out.innerHTML = ''; break;
    case 'history': tPrint(T.hist.map((h, i) => `<span class="t-dim">${String(i + 1).padStart(4)}</span>  ${esc(h)}`).join('\n')); break;
    case 'echo': tPrint(esc(rest)); break;
    case 'date': tPrint(esc(new Date().toString())); break;
    case 'whoami': tPrint('guest'); break;
    case 'credits': case 's41r4j': case 'author': tPrint(`<span class="t-acc">${esc(SITE.name)}</span> was made by <b>s41r4j</b>: <a class="t-link" href="https://s41r4j.in" target="_blank" rel="noopener">s41r4j.in</a><br>Built with HTML, CSS and JavaScript only. Try the Konami code.`); break;
    case 'uname': tPrint(`${esc(SITE.name)} 1.0 html5 css3 es2023`); break;
    case 'export': exportFile(); break;
    case 'sudo': tPrint('<span class="t-err">guest is not in the sudoers file. This incident will be reported.</span>'); break;
    case 'html': case 'motto': tPrint(`<span class="t-acc">&lt;!DOCTYPE html&gt;</span> ${esc(SITE.tagline)}`); break;
    case 'neofetch': case 'fastfetch': {
      const ps = livePages(), total = ps.reduce((a, p) => a + (p.size || 0), 0);
      const art = ['   .------------.  ', '   |  &lt;html&gt;    |  ', '   |    &lt;/&gt;     |  ', '   |  &lt;/html&gt;   |  ', "   '------------'  ", '        ||         ', '    ____||____     '];
      const info = [
        `<span class="t-ok">guest</span>@<span class="t-ok">${esc(SITE.name.toLowerCase())}</span>`, '<span class="t-dim">-----------------</span>',
        `<span class="t-acc">OS</span>: ${esc(SITE.name)} (Finder edition)`, `<span class="t-acc">Host</span>: ${esc(location.host || 'localhost')}`,
        `<span class="t-acc">Pages</span>: ${ps.length}`, `<span class="t-acc">Folders</span>: ${liveFolders().length}`, `<span class="t-acc">Disk</span>: ${fmtSize(total)}`,
        `<span class="t-acc">Theme</span>: ${curTheme()} · ${prefs.accent}`, `<span class="t-acc">Motto</span>: ${esc(SITE.tagline)}`,
        TAGS.map(t => `<span style="color:${t.c}">███</span>`).join(''),
      ];
      tPrint(Array.from({ length: Math.max(art.length, info.length) }, (_, i) => `<span class="t-dir">${art[i] || ' '.repeat(19)}</span> ${info[i] || ''}`).join('\n'));
      break;
    }
    case 'exit': case 'logout': closeWin('terminal'); break;
    default: err('command not found. Try "help".');
  }
}

/* ============================================================== GET INFO */
function getInfo(k) {
  const it = byKey(k); if (!it) return;
  const id = 'info:' + k;
  const el = openPanel({ id, cls: 'info', title: `${nameOf(it)} Info`, w: 330, h: 620, minW: 290, minH: 300, body: '' });
  fillInfo(el, k);
}
function fillInfo(el, k) {
  const it = byKey(k);
  const body = $('.wb', el);
  if (!it) { closeWin('info:' + k); return; }
  const isF = it.kind === 'folder', isRoot = it.id === ROOT;
  $('.wh span', el).textContent = `${nameOf(it)} Info`;
  const general = isF
    ? [['Kind', 'Folder'], ['Contains', count(children(it.id).length, 'item')], ['Where', pathName(it.parent || ROOT) || '—']]
    : [['Kind', kindOf(it)], ['Size', `${fmtSize(it.size)}${it.size ? ` (${Number(it.size).toLocaleString()} bytes)` : ''}`], ['Where', pathName(it.folder)], ['Modified', fmtDate(it.modified)], ['File', `<a href="${esc(hrefOf(it))}" target="_blank" rel="noopener">${esc(it.file)}</a>`]];
  body.innerHTML = `<div class="inf">
    <div class="inf-hd">${iconFor(it, 58)}<div><b>${esc(nameOf(it))}</b><small>${esc(kindOf(it))}${isF ? '' : ' · ' + esc(fmtSize(it.size))}</small><small>${isF ? '' : 'Modified ' + esc(fmtDate(it.modified))}</small></div></div>
    ${isRoot ? '' : `<div class="inf-tags">${TAGS.map(t => `<button class="tagchip${(it.tags || []).includes(t.id) ? ' on' : ''}" data-tag="${t.id}"><i style="background:${t.c}"></i>${esc(t.name)}</button>`).join('')}</div>`}
    <details open><summary>${ic('fwd')}General</summary><dl>${general.map(([a, b]) => `<dt>${a}</dt><dd>${a === 'File' ? b : esc(b)}</dd>`).join('')}</dl></details>
    ${isRoot ? '' : `<details open><summary>${ic('fwd')}Name</summary><input class="fld" data-f="name" value="${esc(nameOf(it))}" spellcheck="false"></details>`}
    ${isRoot ? '' : `<details open><summary>${ic('fwd')}Comments</summary><textarea class="fld" data-f="description" placeholder="Add a description…">${esc(it.description || '')}</textarea></details>`}
    ${isRoot ? '' : `<details${isF ? ' open' : ''}><summary>${ic('fwd')}Appearance</summary>
      <div class="swatches">${SWATCHES.map(c => `<button data-color="${c}" class="${c ? '' : 'auto'}${(it.color || '') === c ? ' on' : ''}" style="${c ? 'background:' + c : ''}" title="${c || 'Default'}"></button>`).join('')}</div>
      ${isF ? `<select class="fld" data-f="icon"><option value="">No symbol</option>${SYMBOLS.map(s => `<option value="${s}"${it.icon === s ? ' selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>`
        : `<div class="row2" style="margin-top:8px"><input class="fld" style="margin:0" data-f="icon" value="${esc(it.icon || '')}" maxlength="8" placeholder="Emoji, e.g. 🎮"><input class="fld" style="margin:0" data-f="thumb" value="${esc(it.thumb || '')}" placeholder="Thumbnail path"></div>`}
    </details>`}
    <div class="acts"><button class="btn pri" data-ia="open">${isF ? 'Open' : ic('external') + ' Open'}</button>${isF ? '' : `<button class="btn" data-ia="ql">${ic('eye')} Quick Look</button>`}</div>
  </div>`;
  if (el._bound) return;
  el._bound = true;
  const save = (f, v) => {
    const x = byKey(k); if (!x) return;
    if (f === 'name') { renameItem(k, v); }
    else { snap('Edit'); const patch = { [f === 'name' ? (x.kind === 'folder' ? 'name' : 'title') : f]: v }; if (x.kind === 'folder') editFolder(x.id, patch); else editPage(x.id, patch); }
    render(); renderDock(); renderWidgets();
  };
  body.addEventListener('change', e => { const f = e.target.dataset.f; if (f) { save(f, e.target.value.trim()); fillInfo(el, k); } });
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input.fld')) e.target.blur(); e.stopPropagation(); });
  body.addEventListener('click', e => {
    const t = e.target.closest('[data-tag]');
    if (t) { toggleTag([k], t.dataset.tag); fillInfo(el, k); return; }
    const c = e.target.closest('[data-color]');
    if (c) { save('color', c.dataset.color); fillInfo(el, k); return; }
    const a = e.target.closest('[data-ia]');
    if (a) { const x = byKey(k); if (a.dataset.ia === 'open') openItem(x); else showQL(k); }
  });
}

/* ============================================================== SETTINGS */
let setTab = 'general';
const SET_SIZE = { mac: [600, 560], win: [820, 600], ubuntu: [640, 640] };
function openSettings() {
  const sk = skin(), [w, h] = SET_SIZE[sk];
  const fresh = !wins.has('settings');
  const el = openPanel({ id: 'settings', cls: 'settings', title: L('settings'), w, h, minW: 360, minH: 380, body: '<div class="set"></div>' });
  if (fresh) bounceDock('settings');
  fillSettings(el);
  if (el._bound) return;
  el._bound = true;
  el.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { setTab = tab.dataset.tab; fillSettings(el); return; }
    const t = e.target.closest('[data-s]'); if (!t) return;
    const [k, v] = t.dataset.s.split(':');
    if (k === 'theme') setTheme(v);
    else if (k === 'accent') setAccent(v);
    else if (k === 'wacc') { prefs.winAccent = v; persist(); applyTheme(); }
    else if (k === 'uacc') { prefs.ubuAccent = v; persist(); applyTheme(); }
    else if (k === 'skin') setSkin(v);
    else if (k === 'open') { prefs.openIn = v; persist(); }
    else if (k === 'tog') { prefs[v] = !prefs[v]; persist(); render(); }
    else if (k === 'act') ({ export: exportFile, copy: () => copyText(manifestText(), 'manifest.js copied to the clipboard'), reset: resetLocal, all: resetAll, files: pickFiles, notes: openNotes, about: openAbout, keys: openShortcuts, recents: () => { store.recents = {}; persist(); renderDock(); renderWidgets(); render(); toast('Recents cleared'); } })[v]();
    fillSettings(el);
  });
  el.addEventListener('input', e => {
    if (e.target.dataset.s === 'size') { prefs.iconSize = +e.target.value; persist(); renderContent(); renderStatus(); }
  });
}
function fillSettings(el) {
  const s = $('.set', el); if (!s) return;
  const sk = skin();
  el.classList.remove('set-mac', 'set-win', 'set-ubuntu'); el.classList.add('set-' + sk);
  $('.wh span', el).textContent = L('settings');
  const seg = (k, opts, curV) => `<div class="segc">${opts.map(([v, l]) => `<button data-s="${k}:${v}" class="${curV === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sw = (k, on = prefs[k]) => `<button class="sw${on ? ' on' : ''}" data-s="tog:${k}" role="switch" aria-checked="${!!on}"></button>`;
  const row = (label, sub, ctl, icon) => `<div class="srow">${icon && sk === 'win' ? `<span class="sri">${ic(icon)}</span>` : ''}<div class="sl"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="sc">${ctl}</div></div>`;
  const grp = (title, rows) => `<div class="sgrp">${title ? `<h5>${title}</h5>` : ''}<div class="sbox">${rows}</div></div>`;
  const btn = (act, label, o = {}) => `<button class="btn${o.pri ? ' pri' : ''}${o.danger ? ' danger' : ''}" data-s="act:${act}"${o.off ? ' disabled' : ''}>${o.icon ? ic(o.icon) : ''}${label}</button>`;
  const appName = L('app');
  const themes = `<div class="themes">${[['auto', sk === 'win' ? 'Use system setting' : 'Auto', 'a'], ['light', 'Light', 'l'], ['dark', 'Dark', 'd']].map(([v, l, c]) => `<button class="theme-o${prefs.theme === v ? ' on' : ''}" data-s="theme:${v}"><span class="pvw ${c}"><i></i></span>${l}</button>`).join('')}</div>`;
  const styles = `<div class="skins">${[['', `Automatic`], ...SKINS].map(([id, n]) => `<button class="skin-o${(prefs.skin || '') === id ? ' on' : ''}" data-s="skin:${id}"><span class="skp skp-${id || SYS_OS}"><i></i><b></b><b></b><b></b></span>${n}${id ? '' : `<small>${OS_NAME[SYS_OS]}</small>`}</button>`).join('')}</div>`;
  const accents = sk === 'mac'
    ? `<div class="accents">${ACCENTS.map(([id, c]) => `<button data-s="accent:${id}" class="${prefs.accent === id ? 'on' : ''}" style="background:${c}" title="${id}" aria-label="${id}"></button>`).join('')}</div>`
    : sk === 'win'
      ? `<div class="accents sq">${WIN_ACCENTS.map(([id, n, c, cd]) => `<button data-s="wacc:${id}" class="${(prefs.winAccent || '') === id ? 'on' : ''}" style="background:${curTheme() === 'dark' ? cd : c}" title="${n}" aria-label="${n}"></button>`).join('')}</div>`
      : `<div class="accents">${UBU_ACCENTS.map(([id, n, c]) => `<button data-s="uacc:${id}" class="${prefs.ubuAccent === id ? 'on' : ''}" style="background:${c}" title="${n}" aria-label="${n}"></button>`).join('')}</div>`;
  const tabs = {
    mac: [['general', 'General', 'sliders'], ['appearance', 'Appearance', 'palette'], ['advanced', 'Advanced', 'cpu'], ['about', 'About', 'info']],
    win: [['general', 'File Explorer', 'folder'], ['appearance', 'Personalization', 'palette'], ['advanced', 'Your changes', 'download'], ['about', 'About', 'info']],
    ubuntu: [['general', 'General', 'sliders'], ['appearance', 'Appearance', 'palette'], ['advanced', 'Advanced', 'cpu'], ['about', 'About', 'info']],
  }[sk];
  if (!tabs.some(t => t[0] === setTab)) setTab = 'general';
  const P = {
    general: grp(sk === 'win' ? 'Browse folders' : sk === 'ubuntu' ? 'Behavior' : '',
        row('Open pages in', sk === 'win' ? 'What happens when you open a page' : '', seg('open', [['tab', sk === 'mac' ? 'New Tab' : 'New tab'], ['same', sk === 'mac' ? 'Same Tab' : 'Same tab'], ['ql', L('ql')]], prefs.openIn), 'external') +
        row('Icon size', '', `<input type="range" min="32" max="128" step="8" value="${prefs.iconSize}" data-s="size" aria-label="Icon size">`, 'grid') +
        row(sk === 'win' ? 'Show preview pane' : 'Show live preview', 'Try a page right inside the window', sw('preview'), 'pane') +
        row(sk === 'win' ? 'Keep folders on top when sorting' : 'Keep folders on top', '', sw('foldersFirst'), 'folder') +
        row('Natural disasters', 'One strikes when you open a file that is not HTML', sw('disasters'), 'bolt')) +
      grp(sk === 'win' ? 'Layout' : sk === 'ubuntu' ? 'Window' : 'Window',
        row(sk === 'win' ? 'Navigation pane' : 'Sidebar', '', sw('sidebar'), 'sidebar') +
        (sk === 'mac' ? row('Path bar', '', sw('pathbar'), 'fwd') : '') +
        row('Status bar', '', sw('statusbar'), 'minus')),
    appearance: grp(sk === 'win' ? 'Choose your mode' : 'Style', row(sk === 'win' ? 'Mode' : 'Appearance', '', '', 'auto') + `<div class="sfull">${themes}</div>`) +
      grp(sk === 'win' ? 'Accent color' : sk === 'ubuntu' ? 'Accent color' : 'Accent colour', `<div class="sfull">${accents}</div>`) +
      grp('Window style', `<div class="sfull">${styles}</div>` + row('', `Automatic picks the style of the system you are using (${OS_NAME[SYS_OS]}).`, '')),
    advanced: grp(sk === 'win' ? 'Publish your changes' : 'Publishing',
        row('Changes made in this browser', dirty ? '<b>You have unpublished changes.</b> Export manifest.js, replace it in the repository and commit.' : 'Folders, names, tags and positions you change are saved in this browser only.', btn('export', 'Export', { pri: true, icon: 'download' }), 'download') +
        row('Copy manifest.js', '', btn('copy', 'Copy', { icon: 'copy' }), 'copy') +
        row('Discard local changes', 'Folders, names and tags go back to the published version. Settings are kept.', btn('reset', 'Discard', { off: !dirty }), 'restore') +
        row(`Clear ${L('recents').toLowerCase()}`, '', btn('recents', 'Clear'), 'clock')) +
      grp('Files on this device', row('Kept in this browser', '<span class="room">Files you make or drop in are never uploaded.</span>', btn('files', 'Add files', { icon: 'plus' }), 'inbox')) +
      grp(sk === 'win' ? 'Reset' : 'Reset',
        row('Reset everything to default', 'Removes every change and setting saved in this browser and loads the site exactly as it was published.', btn('all', sk === 'win' ? 'Reset' : 'Reset…', { danger: true }), 'power')),
    about: `<div class="sabout"><span class="app-ico ai-finder">${ic('code')}</span><h3>${esc(SITE.name)}</h3><p>${esc(SITE.tagline)}</p><small>Version 2.0 · ${esc(OS_NAME[sk])} style</small></div>` +
      grp('', row('Made by', 's41r4j', `<a class="btn" href="https://s41r4j.in" target="_blank" rel="noopener">${ic('globe')}s41r4j.in</a>`, 'person') +
        row('Built with', 'HTML, CSS and JavaScript. No frameworks, no build step: a tribute to what a single HTML file can do.', '', 'code') +
        (SITE.repo ? row('Source', '', `<a class="btn" href="${esc(SITE.repo)}" target="_blank" rel="noopener">${ic('code')}GitHub</a>`, 'code') : '') +
        row("What's new", 'Update notes for this site', btn('notes', 'Open'), 'whatsnew') +
        row('Keyboard shortcuts', '', btn('keys', 'Show'), 'keyboard')),
  };
  const nav = `<nav class="snav">${tabs.map(([id, l, i]) => `<button data-tab="${id}" class="${setTab === id ? 'on' : ''}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`;
  const title = (tabs.find(t => t[0] === setTab) || tabs[0])[1];
  s.innerHTML = `${nav}<div class="spane">${sk === 'win' ? `<h2>${title}</h2>` : ''}${P[setTab]}</div>`;
  if (setTab === 'advanced') fillRoom(s);
}
async function resetAll() {
  const ok = await macAlert({ title: 'Reset everything to default?', text: 'This removes every change and setting saved in this browser: folders, names, tags, trash, icon positions, style, theme, and all files you made or dropped in. The site reloads exactly as it was published.', ok: 'Reset', danger: true });
  if (!ok) return;
  clearTimeout(saveTimer);
  try { localStorage.removeItem(KEY); Object.keys(sessionStorage).filter(k => k.startsWith('htmlonly')).forEach(k => sessionStorage.removeItem(k)); } catch (e) {}
  window.removeEventListener('beforeunload', persistNow); savePending = false;
  await V.clear();
  location.hash = '';
  location.reload();
}
// only write what is still waiting: a tab left open must not overwrite newer files from another tab
function persistNow() { if (savePending) saveNow(); }

/* ================================================================= ABOUT */
let aboutTaps = 0;
function openAbout() {
  const ps = livePages(), total = ps.reduce((a, p) => a + (p.size || 0), 0);
  const el = openPanel({ id: 'about', cls: 'about-w', title: '', w: 380, h: 540, minW: 320, minH: 400, body: `<div class="about"><span class="app-ico ai-finder" data-ab="egg">${ic('code')}</span><h2>${esc(SITE.name)}</h2><div class="ver">Version 2.0 · ${esc(OS_NAME[skin()])} style</div><p><b>${esc(SITE.tagline)}</b><br>Every page here is a single HTML file: games, tools, archives and experiments. No frameworks, no build step.</p><div class="stats"><div><b>${ps.length}</b><span>pages</span></div><div><b>${liveFolders().length}</b><span>folders</span></div><div><b>${fmtSize(total).replace(' ', '&nbsp;')}</b><span>of HTML</span></div></div><div class="acts"><button class="btn pri" data-ab="all">${ic('layers')} Browse all</button><button class="btn" data-ab="notes">${ic('whatsnew')} What's new</button></div><div class="credit">Made by <b>s41r4j</b> · <a href="https://s41r4j.in" target="_blank" rel="noopener">s41r4j.in</a>${SITE.repo ? ` · <a href="${esc(SITE.repo)}" target="_blank" rel="noopener">Source</a>` : ''}</div></div>` });
  if (el._bound) return;
  el._bound = true;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-ab]'); if (!b) return;
    const a = b.dataset.ab;
    if (a === 'all') { closeWin('about'); showFinder(); go({ t: 'all' }); }
    else if (a === 'notes') openNotes();
    else if (a === 'egg') {
      b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
      if (++aboutTaps === 5) { aboutTaps = 0; confetti(); toast('Hello from s41r4j. Thanks for poking around: everything you see is one HTML page.'); }
    }
  });
}
/* ========================================================= TOASTS, ALERT */
function toast(msg, o = {}) {
  const box = $('#toasts');
  const t = elFrom(`<div class="toast${o.undo || o.action ? '' : ' solo'}"><span>${esc(msg)}</span>${o.undo ? '<button>Undo</button>' : o.action ? `<button>${esc(o.action)}</button>` : ''}</div>`);
  box.append(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 250); };
  if (o.undo) $('button', t).addEventListener('click', () => { kill(); undo(); });
  if (o.action) $('button', t).addEventListener('click', () => { kill(); o.run(); });
  setTimeout(kill, o.undo || o.action ? 7000 : 3200);
}
let alertOpen = false;
function macAlert({ title, text = '', ok = 'OK', cancel = 'Cancel', danger, input }) {
  return new Promise(res => {
    alertOpen = true;
    const w = elFrom(`<div class="alert-wrap"><div class="alert" role="alertdialog" aria-label="${esc(title)}"><span class="app-ico ai-finder">${ic('code')}</span><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ''}${input != null ? `<input class="fld" value="${esc(input)}" style="margin:4px 0 12px;font-size:16px">` : ''}<div class="btns"><button class="btn ${danger ? 'danger' : 'pri'}" data-r="1">${esc(ok)}</button><button class="btn" data-r="0">${esc(cancel)}</button></div></div></div>`);
    document.body.append(w);
    const inp = $('input', w);
    const done = v => { alertOpen = false; w.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(input != null ? null : false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(input != null ? inp.value : true); } };
    document.addEventListener('keydown', key, true);
    w.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1' ? (input != null ? inp.value : true) : (input != null ? null : false)); });
    if (inp) { inp.focus(); inp.select(); } else $('[data-r="1"]', w).focus();
  });
}

/* ============================================================ THEME ETC. */
const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
const curTheme = () => prefs.theme === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : prefs.theme;
function applyTheme() {
  const d = document.documentElement;
  const sk = skin();
  d.dataset.theme = curTheme(); d.dataset.accent = prefs.accent; d.dataset.wp = prefs.wallpaper; d.dataset.skin = sk;
  const wa = WIN_ACCENTS.find(a => a[0] === prefs.winAccent), ua = UBU_ACCENTS.find(a => a[0] === prefs.ubuAccent);
  if (sk === 'win' && wa && wa[0]) d.style.setProperty('--accent', curTheme() === 'dark' ? wa[3] : wa[2]);
  else if (sk === 'ubuntu' && ua) d.style.setProperty('--accent', ua[2]);
  else d.style.removeProperty('--accent');
  if (sk === 'ubuntu' && !$('#ubuntu-font')) document.head.append(elFrom('<link id="ubuntu-font" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Ubuntu:wght@400;500;700&display=swap">'));
  $$('meta[name="theme-color"]').forEach(m => m.setAttribute('content', curTheme() === 'dark' ? '#1e1e20' : '#ffffff'));
}
function setTheme(t) { prefs.theme = t; persist(); applyTheme(); renderMenubar(); renderStatus(); const s = wins.get('settings'); if (s) fillSettings(s.el); }
function setSkin(s) { prefs.skin = s; prefs.skinPicked = !!s; persist(); applyTheme(); ppKey = undefined; render(); const st = wins.get('settings'); if (st) fillSettings(st.el); }
function setAccent(a) { prefs.accent = a; persist(); applyTheme(); const s = wins.get('settings'); if (s) fillSettings(s.el); }
function setWallpaper(w) { prefs.wallpaper = w; persist(); applyTheme(); const s = wins.get('settings'); if (s) fillSettings(s.el); }
function toggleSidebar() { if (isM()) { F.win.classList.toggle('sbopen'); return; } prefs.sidebar = !prefs.sidebar; persist(); render(); }
function selectAll() { sel.clear(); order.forEach(k => sel.add(k)); syncSel(); }

/* ================================================================== DOCK */
let dockSig = '';
function renderDock() {
  if (!F.win) return;
  const rec = recentPages(3), full = trashList().length > 0;
  const run = { finder: !F.win.classList.contains('gone') || F.win._minimized, terminal: wins.has('terminal'), settings: wins.has('settings') };
  const sig = JSON.stringify([rec.map(p => [p.id, nameOf(p), p.icon, p.color]), full, run]);
  if (sig === dockSig) return;
  dockSig = sig;
  const app = (id, cls, glyph, label) => `<button class="dk${run[id] ? ' run' : ''}" data-dock="${id}" aria-label="${label}"><span class="app-ico ${cls}">${glyph}</span><span class="tip">${label}</span><i class="dot"></i></button>`;
  $('#dock').innerHTML =
    app('finder', 'ai-finder', ic('code'), 'Finder') +
    app('cmdr', 'ai-cmdr', ic('cmd'), `Commander  ${scText('⌘K')}`) +
    app('terminal', 'ai-term', '<b>&gt;_</b>', 'Terminal') +
    app('settings', 'ai-set', ic('sliders'), 'Settings') +
    (rec.length ? '<i class="dk-sep"></i>' + rec.map(p => `<button class="dk" data-dock-page="${esc(p.id)}" aria-label="${esc(nameOf(p))}"><span class="dk-doc">${pageIcon(p, 'var(--ds, 52px)', { noThumb: true })}</span><span class="tip">${esc(nameOf(p))}</span></button>`).join('') : '') +
    '<i class="dk-sep"></i>' +
    `<button class="dk" data-dock="trash" data-drop="trash" aria-label="Trash"><span class="app-ico ai-trash">${trashSVG(full)}</span><span class="tip">Trash</span></button>`;
}
function bounceDock(id) {
  const d = $(`#dock [data-dock="${id}"]`); if (!d) return;
  d.classList.remove('bounce'); void d.offsetWidth; d.classList.add('bounce');
  setTimeout(() => d.classList.remove('bounce'), 1500);
}
function bindDock() {
  const d = $('#dock');
  let centers = null;
  d.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') centers = $$('.dk', d).map(k => { const r = k.getBoundingClientRect(); return [k, r.left + r.width / 2]; }); });
  d.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    if (!centers || centers.some(([k]) => !k.isConnected)) centers = $$('.dk', d).map(k => { const r = k.getBoundingClientRect(); return [k, r.left + r.width / 2]; });
    for (const [k, cx] of centers) {
      const t = Math.max(0, 1 - Math.abs(e.clientX - cx) / 160), s = 52 + 24 * t * t * (3 - 2 * t);
      k.style.setProperty('--ds', s.toFixed(1) + 'px');
    }
  });
  d.addEventListener('pointerleave', () => { centers = null; $$('.dk', d).forEach(k => k.style.removeProperty('--ds')); });
  d.addEventListener('click', e => {
    const p = e.target.closest('[data-dock-page]');
    if (p) { openItem(db.pages.get(p.dataset.dockPage)); return; }
    const b = e.target.closest('[data-dock]'); if (!b) return;
    const id = b.dataset.dock;
    if (id === 'finder') { if (activeWin === F.win && !F.win.classList.contains('gone')) minimizeWin(F.win); else showFinder(); }
    else if (id === 'cmdr') openCommander();
    else if (id === 'terminal') { const w = wins.get('terminal'); if (w) restoreWin(w.el); else openTerminal(); }
    else if (id === 'settings') openSettings();
    else if (id === 'trash') { showFinder(); go({ t: 'trash' }); }
  });
  d.addEventListener('contextmenu', e => {
    e.preventDefault();
    const b = e.target.closest('[data-dock="trash"]');
    if (b) openMenu([{ label: 'Open', icon: 'trash', run: () => { showFinder(); go({ t: 'trash' }); } }, { label: 'Empty Trash…', icon: 'trash', danger: true, disabled: !trashList().length, run: emptyTrash }], { x: e.clientX, y: e.clientY - 80 });
  });
}

/* =============================================================== WIDGETS */
function updateWidgets() {
  const w = $('#widgets'); if (!w || !F.win) return;
  const fr = F.win.classList.contains('gone') ? null : F.win.getBoundingClientRect();
  w.classList.toggle('hid', !!fr && fr.left < 230 && fr.top < 560);
}
function renderWidgets() {
  const ps = livePages(), total = ps.reduce((a, p) => a + (p.size || 0), 0), rec = recentPages(4);
  $('#widgets').innerHTML =
    `<div class="wdg wdg-hero"><div class="wdg-glyph">&lt;/&gt;</div><div><p>${esc(SITE.tagline)}</p><small>${count(ps.length, 'page')} · ${count(liveFolders().length, 'folder')} · ${fmtSize(total)}</small></div></div>` +
    `<div class="wdg wdg-rec"><h4>Recently opened</h4>${rec.length ? rec.map(p => `<a href="${esc(hrefOf(p))}" data-open="${esc(p.id)}">${pageIcon(p, 20, { noThumb: true })}<span>${esc(nameOf(p))}</span></a>`).join('') : '<div class="empty">Pages you open show up here.</div>'}</div>`;
}

/* ============================================================== KEYBOARD */
let ta = '', taT = 0;
function moveSel(dir, extend) {
  const v = getView();
  if (!order.length) return;
  const curK = focusKey && order.includes(focusKey) ? focusKey : null;
  if (!curK) { selectOnly(dir === 'up' || dir === 'left' ? order[order.length - 1] : order[0], true); return; }
  let next = null;
  const i = order.indexOf(curK);
  const lin = d => order[clamp(i + d, 0, order.length - 1)];
  if (v === 'list') {
    if (dir === 'up') next = lin(-1); else if (dir === 'down') next = lin(1);
    else {
      const it = byKey(curK);
      if (it.kind === 'folder') { dir === 'right' ? expanded.add(it.id) : expanded.delete(it.id); renderContent(); syncSel(); }
      return;
    }
  } else if (v === 'gallery') next = dir === 'left' || dir === 'up' ? lin(-1) : lin(1);
  else if (v === 'columns') {
    if (dir === 'up') next = lin(-1); else if (dir === 'down') next = lin(1);
    else if (dir === 'left') { goUp(); return; }
    else { const it = byKey(curK); if (it && it.kind === 'folder') { const kids = children(it.id).sort(sorter(prefs.sort.key, prefs.sort.dir)); go({ t: 'folder', id: it.id }, { push: false, keepScroll: true, select: kids.length ? [keyOf(kids[0])] : [] }); } return; }
  } else {
    const n0 = $(`[data-key="${cssq(curK)}"] .ic`, F.content); if (!n0) return;
    const r0 = n0.getBoundingClientRect(), c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
    let best = null, bs = Infinity;
    for (const k of order) {
      if (k === curK) continue;
      const n = $(`[data-key="${cssq(k)}"] .ic`, F.content); if (!n) continue;
      const r = n.getBoundingClientRect(), dx = r.left + r.width / 2 - c0.x, dy = r.top + r.height / 2 - c0.y;
      let s = Infinity;
      if (dir === 'right' && dx > 10 && Math.abs(dy) < r0.height * .6) s = dx;
      if (dir === 'left' && dx < -10 && Math.abs(dy) < r0.height * .6) s = -dx;
      if (dir === 'down' && dy > 10) s = dy + Math.abs(dx) * 2;
      if (dir === 'up' && dy < -10) s = -dy + Math.abs(dx) * 2;
      if (s < bs) { bs = s; best = k; }
    }
    next = best;
  }
  if (!next || next === curK) return;
  if (extend) { sel.add(next); focusKey = next; syncSel(); scrollToKey(next); }
  else selectOnly(next, true);
}
document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey, k = e.key, lk = k.length === 1 ? k.toLowerCase() : k;
  if (alertOpen) return;
  if (mod && lk === 'k') { e.preventDefault(); CM ? closeCommander() : openCommander(); return; }
  if (MS) { menuKey(e); return; }
  if (CM) return;
  if (ql) {
    if (k === ' ' || k === 'Escape') { e.preventDefault(); closeQL(); return; }
    if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); qlStep(1); return; }
    if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); qlStep(-1); return; }
  }
  if (e.ctrlKey && k === '`') { e.preventDefault(); const w = wins.get('terminal'); if (w && activeWin === w.el) closeWin('terminal'); else openTerminal(); return; }
  if (mod && k === ',') { e.preventDefault(); openSettings(); return; }
  const inField = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
  if (inField) return;
  if (k === 'Escape' && SH) { closeSheet(); return; }
  if (activeWin && activeWin !== F.win) {
    if (k === 'Escape' || (mod && lk === 'w')) { if (activeWin.dataset.win) { e.preventDefault(); closeWin(activeWin.dataset.win); } }
    return;
  }
  if (F.win.classList.contains('gone')) return;
  if (document.body.classList.contains('is-away')) { if (k === 'Escape' || k === 'Enter' || k === ' ') { e.preventDefault(); restoreSite(); } return; }
  const keys = [...sel];
  const sk = skin();
  if (e.altKey && !mod && k === 'ArrowLeft') { e.preventDefault(); goBack(); return; }
  if (e.altKey && !mod && k === 'ArrowRight') { e.preventDefault(); goFwd(); return; }
  if (e.altKey && !mod && k === 'ArrowUp') { e.preventDefault(); goUp(); return; }
  if (e.altKey && !mod && k === 'Enter') { e.preventDefault(); if (keys.length) keys.forEach(getInfo); else if (cur.t === 'folder') getInfo(kf(cur.id)); return; }
  if (e.altKey && !mod && lk === 'p' && sk !== 'mac') { e.preventDefault(); togglePreview(); return; }
  if (k === 'F2') { e.preventDefault(); if (keys.length === 1) startRename(keys[0]); return; }
  if (k === 'F5') { e.preventDefault(); refreshAll(); return; }
  if (k === 'Backspace' && !mod) { e.preventDefault(); goBack(); return; }
  if (mod && e.shiftKey && /^Digit[1-8]$/.test(e.code) && sk === 'win') { e.preventDefault(); WIN_VIEWS[+e.code.slice(5) - 1][3](); return; }
  if (mod && !e.shiftKey && sk === 'ubuntu' && (k === '1' || k === '2')) { e.preventDefault(); setView(k === '1' ? 'icons' : 'list'); return; }
  if (mod && lk === 'e' && sk === 'win') { e.preventDefault(); focusSearch(); return; }
  if (mod && lk === 'f') { e.preventDefault(); focusSearch(); return; }
  if (mod && lk === 'z') { e.preventDefault(); undo(); return; }
  if (mod && lk === 'a') { e.preventDefault(); selectAll(); return; }
  if (mod && (lk === 'n') && (e.altKey || e.shiftKey)) { e.preventDefault(); newFolder(); return; }
  if (mod && lk === 'i') { e.preventDefault(); if (keys.length) keys.forEach(getInfo); else if (cur.t === 'folder') getInfo(kf(cur.id)); return; }
  if (mod && (lk === 'o' || k === 'ArrowDown')) { e.preventDefault(); if (keys.length) openKeys(keys); return; }
  if (mod && k === 'ArrowUp') { e.preventDefault(); goUp(); return; }
  if (mod && k === '[') { e.preventDefault(); goBack(); return; }
  if (mod && k === ']') { e.preventDefault(); goFwd(); return; }
  if (mod && (k === 'Backspace' || k === 'Delete')) { e.preventDefault(); if (cur.t === 'trash') deleteForever(keys); else trashItems(keys); return; }
  if (k === 'Delete' && keys.length) { e.preventDefault(); if (cur.t === 'trash') deleteForever(keys); else trashItems(keys); return; }
  if (e.ctrlKey && e.metaKey && lk === 's') { e.preventDefault(); toggleSidebar(); return; }
  if (mod && e.shiftKey && !e.altKey && lk === 'p') { e.preventDefault(); togglePreview(); return; }
  if (mod && e.altKey && lk === 'p') { e.preventDefault(); prefs.pathbar = !prefs.pathbar; persist(); render(); return; }
  if (mod && k === '/') { e.preventDefault(); prefs.statusbar = !prefs.statusbar; persist(); render(); return; }
  if (mod && ['1', '2', '3', '4'].includes(k) && sk === 'mac') { e.preventDefault(); setView(['icons', 'list', 'columns', 'gallery'][+k - 1]); return; }
  if (mod || e.altKey) return;
  if (k === ' ') { e.preventDefault(); if (keys.length) showQL(focusKey && sel.has(focusKey) ? focusKey : keys[0]); return; }
  if (k === 'Enter') { e.preventDefault(); if (keys.length) openKeys(keys); return; }
  if (k === '/') { e.preventDefault(); focusSearch(); return; }
  if (k === 'Escape') { if (cur.t === 'search') clearSearch(); else { sel.clear(); syncSel(); } return; }
  if (k.startsWith('Arrow')) { e.preventDefault(); moveSel(k.slice(5).toLowerCase(), e.shiftKey); return; }
  if (k === '?') { openShortcuts(); return; }
  if (['1', '2', '3', '4'].includes(k) && sk === 'mac') { setView(['icons', 'list', 'columns', 'gallery'][+k - 1]); return; }
  if (k.length === 1 && /\S/.test(k) && sk === 'ubuntu' && !isM()) {
    // Files (Nautilus) starts a search as soon as you type
    e.preventDefault(); ubuSearch = true; renderToolbar(); F.search.focus(); F.search.value = k; F.search.dispatchEvent(new Event('input')); return;
  }
  if (k.length === 1 && /\S/.test(k)) {
    ta += k.toLowerCase(); clearTimeout(taT); taT = setTimeout(() => { ta = ''; }, 900);
    const hit = order.find(x => nameOf(byKey(x)).toLowerCase().startsWith(ta));
    if (hit) selectOnly(hit, true);
  }
});

/* ======================================================= MOBILE + RESIZE */
const MOBILE_MQ = window.matchMedia('(max-width: 760px), (max-height: 520px) and (pointer: coarse)');
const isM = () => document.body.classList.contains('m');
function setMobile() {
  const m = MOBILE_MQ.matches;
  if (m === isM()) return false;
  document.body.classList.toggle('m', m);
  if (m && F.win) { F.win.classList.remove('gone', 'mini'); F.win._minimized = false; }
  return true;
}
function fitFinder() {
  if (isM() || !F.win || document.body.classList.contains('solo')) return;
  if (F.win.classList.contains('max')) setRect(F.win, maxRect());
  else setRect(F.win, fitRect(getRect(F.win), 420, 300));
  updateWidgets();
}

/* =================================================================== BOOT */
function init() {
  rebuild();
  baseline = computeBaseline();
  applyTheme();
  setMobile();
  renderMenubar(); bindMenubar();
  buildFinder();
  const saved = store.wins.finder;
  if (document.body.classList.contains('solo')) {}
  else if (saved && saved.max) { F.win.classList.add('max'); F.win._restore = saved; setRect(F.win, maxRect()); }
  else setRect(F.win, fitRect(saved && saved.w ? saved : defaultRect(F.win), 420, 300));

  cur = hashToLoc(location.hash) || { t: 'folder', id: ROOT };
  hIdx = history.state && typeof history.state.h === 'number' ? history.state.h : 0; hMax = hIdx;
  try { history.replaceState({ h: hIdx }, '', locToHash(cur)); } catch (e) {}
  if (cur.t === 'search') searchOrigin = { t: 'folder', id: ROOT };

  focusWin(F.win);
  render(); markDirty(); renderStatus();
  renderDock(); bindDock(); renderWidgets(); updateWidgets();
  F.content.focus({ preventScroll: true });

  $('#widgets').addEventListener('click', e => { const a = e.target.closest('[data-open]'); if (!a) return; e.preventDefault(); openItem(db.pages.get(a.dataset.open)); });
  document.addEventListener('contextmenu', e => {
    if (e.target.closest('input, textarea, .term .wb, .menu')) return;
    e.preventDefault();
    if (e.target.closest('#windows .win, #dock, #menubar')) return;
    openMenu([
      { label: 'New Finder Window', icon: 'folder', run: showFinder },
      { label: 'Commander…', icon: 'cmd', sc: '⌘K', run: () => openCommander() },
      { sep: 1 },
      { label: 'Change Wallpaper', icon: 'image', sub: () => WALLPAPERS.map(([id, n]) => ({ label: n, checked: prefs.wallpaper === id, run: () => setWallpaper(id) })) },
      { label: 'Appearance', icon: 'auto', sub: themeItems },
      { sep: 1 },
      { label: 'Settings…', icon: 'sliders', run: openSettings },
      { label: `About ${SITE.name}`, icon: 'info', run: openAbout },
    ], { x: e.clientX, y: e.clientY });
  });
  $('#wall').addEventListener('pointerdown', () => { if (activeWin) { activeWin.classList.add('inactive'); activeWin = null; const a = $('#menubar .app'); if (a) a.textContent = 'Finder'; } });

  let rt = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(() => { if (setMobile()) render(); fitFinder(); });
  });
  MOBILE_MQ.addEventListener && MOBILE_MQ.addEventListener('change', () => { if (setMobile()) { render(); fitFinder(); } });
  darkMQ.addEventListener && darkMQ.addEventListener('change', () => { if (prefs.theme === 'auto') { applyTheme(); renderMenubar(); } });
  setInterval(tickClock, 15000);

  window.addEventListener('beforeunload', persistNow);
  bindImport();
  loadVault();
  checkNotes();
  liveSync();
  if (!store.seen) {
    store.seen = 1; persist();
    setTimeout(() => toast(isM() ? 'Tap to open. Long-press for more.' : `Welcome. Press ${scText('⌘K')} to search everything, or right-click anything.`), 900);
  }
}
init();
})();
