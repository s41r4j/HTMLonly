/* ==========================================================================
   HTMLonly · Vault
   Files people drop in stay in their own browser. localStorage only holds
   about 5 MB of text, so the bytes go to IndexedDB (same privacy, far more
   room) and localStorage keeps just the names and folders.

   Also: works out what a file really is from its bytes, recognises links,
   and knows which websites can be shown inside another page.
   ========================================================================== */
(() => {
'use strict';

/* ---------------------------------------------------------------- storage */
const DB = 'htmlonly', ST = 'files';
let dbp = null;
const open = () => dbp || (dbp = new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
  r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
}).catch(e => { dbp = null; throw e; }));
async function tx(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(ST, mode), out = fn(t.objectStore(ST));
    t.oncomplete = () => ok(out && out.result); // resolve only once the bytes are really written
    t.onerror = t.onabort = () => no(t.error || new Error('aborted'));
  });
}
const mem = new Map(); // id → { blob, thumb, at }; blobs are handles, the bytes stay on disk
async function load() {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(ST), q = t.objectStore(ST).openCursor();
    q.onsuccess = () => { const c = q.result; if (!c) return; if (!mem.has(c.key)) mem.set(c.key, c.value); c.continue(); };
    t.oncomplete = () => ok(mem); t.onerror = () => no(t.error);
  });
}
async function put(id, blob, thumb) {
  const rec = { blob, thumb: thumb || null, at: Date.now() };
  await tx('readwrite', s => s.put(rec, id));
  mem.set(id, rec);
}
async function del(ids) { if (!ids.length) return; await tx('readwrite', s => { ids.forEach(i => s.delete(i)); }); ids.forEach(i => mem.delete(i)); }
// Deleting can be undone, so bytes nobody points to any more are only swept up later.
const sweep = (keep, age = 0) => del([...mem].filter(([id, r]) => !keep.has(id) && Date.now() - r.at > age).map(x => x[0]));
async function clear() { mem.clear(); try { await tx('readwrite', s => { s.clear(); }); } catch (e) {} }
async function room() {
  try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0, free: Math.max(0, (e.quota || 0) - (e.usage || 0)) }; } catch (e) { return null; }
}
let asked = false;
async function keep() { if (asked) return; asked = true; try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) {} }

/* ------------------------------------------------- what is this file really? */
const MIME = {
  html: 'text/html;charset=utf-8', htm: 'text/html;charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
  pdf: 'application/pdf', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', zip: 'application/zip',
};
const TEXTY = /^(txt|md|markdown|log|csv|tsv|json|xml|ya?ml|ini|toml|css|scss|py|js|mjs|cjs|ts|tsx|jsx|c|h|cpp|java|rb|go|rs|sh|php|swift|kt|lua|sql|url|webloc|env|conf|gitignore)$/;
const extOf = n => ((/\.([a-z0-9]{1,10})$/i.exec(n || '') || [])[1] || '').toLowerCase();
const mimeOf = ext => MIME[ext] || (TEXTY.test(ext) || !ext ? 'text/plain;charset=utf-8' : 'application/octet-stream');

function sniffText(s) {
  const t = s.replace(/^\uFEFF/, '').trimStart(), lo = t.slice(0, 2000).toLowerCase();
  if (/^(<!--[\s\S]*?-->\s*)*<(!doctype html|html[\s>])/.test(lo)) return 'html';
  if (/^(<\?xml[\s\S]*?\?>\s*)?(<!--[\s\S]*?-->\s*|<!doctype svg[\s\S]*?>\s*)*<svg[\s>]/.test(lo)) return 'svg';
  if (/^<\?xml/.test(lo)) return 'xml';
  if (/^[[{]/.test(t)) { try { JSON.parse(t); return 'json'; } catch (e) { if (/^[[{]\s*("[^"]*"\s*[:,]|[[{])/.test(t)) return 'json'; } }
  if (/^#!.*\b(python|bash|sh|zsh|node|ruby|perl)/.test(lo)) return /python/.test(lo) ? 'py' : /node/.test(lo) ? 'js' : 'sh';
  if (/^#{1,6} \S/m.test(t) && /(^[-*] |\]\(|```|\*\*)/m.test(t)) return 'md';
  return 'txt';
}
/* Returns { ext, binary }: ext from the bytes, '' when they say nothing useful. */
async function sniff(blob) {
  const b = new Uint8Array(await blob.slice(0, 4100).arrayBuffer());
  const at = (o, ...v) => v.every((x, i) => b[o + i] === x), str = (o, n) => String.fromCharCode(...b.slice(o, o + n));
  const bin = ext => ({ ext, binary: true });
  if (!b.length) return { ext: '', binary: false };
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return bin('png');
  if (at(0, 0xff, 0xd8, 0xff)) return bin('jpg');
  if (str(0, 4) === 'GIF8') return bin('gif');
  if (str(0, 4) === 'RIFF') { const k = str(8, 4); return bin(k === 'WEBP' ? 'webp' : k === 'WAVE' ? 'wav' : k === 'AVI ' ? 'avi' : ''); }
  if (str(0, 5) === '%PDF-') return bin('pdf');
  if (str(4, 4) === 'ftyp') { const k = str(8, 4); return bin(/^avi[fs]/.test(k) ? 'avif' : /^(hei|hev|mif1|msf1)/.test(k) ? 'heic' : /^M4A/.test(k) ? 'm4a' : /^qt/.test(k) ? 'mov' : 'mp4'); }
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return bin(str(0, 64).includes('webm') ? 'webm' : 'mkv');
  if (str(0, 4) === 'OggS') return bin('ogg');
  if (str(0, 4) === 'fLaC') return bin('flac');
  if (str(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return bin('mp3');
  if (at(0, 0x50, 0x4b, 3, 4) || at(0, 0x50, 0x4b, 5, 6)) return bin('zip'); // also docx, xlsx, epub…: their own extension wins
  if (at(0, 0x1f, 0x8b)) return bin('gz');
  if (at(0, 0x37, 0x7a, 0xbc, 0xaf)) return bin('7z');
  if (str(0, 4) === 'Rar!') return bin('rar');
  if (str(0, 2) === 'BM' && at(6, 0, 0, 0, 0)) return bin('bmp');
  if (at(0, 0, 0, 1, 0)) return bin('ico');
  if (b.includes(0)) return bin('');
  try { return { ext: sniffText(new TextDecoder('utf-8', { fatal: true }).decode(b, { stream: true })), binary: false }; } catch (e) { return bin(''); }
}
/* The type to treat a file as. Binary signatures beat a wrong extension; for
   text the name wins, and the contents only decide when there is no extension. */
const FAMILY = [/^(jpe?g|jfif)$/, /^(mp4|m4v|m4a|mov)$/, /^(ogg|ogv|opus|oga)$/, /^(mkv|webm)$/, /^(heic|heif|avif)$/, /^(gz|tgz)$/];
function realType(name, s) {
  const e = extOf(name);
  if (!e) return s.ext;
  if (!s.binary || !s.ext || s.ext === e || s.ext === 'zip' || FAMILY.some(f => f.test(e) && f.test(s.ext))) return '';
  return s.ext;
}
/* Same bytes? Used to notice when a file is dropped twice. */
async function same(a, b) {
  if (a.size !== b.size || a.size > 6e7) return false;
  const [x, y] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map(v => new Uint8Array(v));
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

/* ------------------------------------------------------------- thumbnails */
async function thumb(blob, type) {
  const paint = (src, w, h) => new Promise(ok => {
    const k = Math.min(1, 256 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, w * k); c.height = Math.max(1, h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.toBlob(b => ok(b), 'image/webp', .82);
  });
  if (type !== 'image' && type !== 'video') return null;
  const url = URL.createObjectURL(blob);
  const limit = new Promise(ok => setTimeout(() => ok(null), 5000));
  const el = document.createElement(type === 'image' ? 'img' : 'video');
  const job = new Promise(ok => {
    el.onerror = () => ok(null);
    if (type === 'image') el.onload = () => ok(el.naturalWidth ? paint(el, el.naturalWidth, el.naturalHeight) : null);
    else { el.muted = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = () => { el.currentTime = Math.min(1, (el.duration || 2) / 3); }; el.onseeked = () => ok(paint(el, el.videoWidth, el.videoHeight)); }
    el.src = url;
  });
  try { return await Promise.race([job, limit]); } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
}

/* ---------------------------------------------------- what is in a .zip? */
async function zipList(blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer());
  let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), off = tail.getUint32(e + 16, true);
  if (off === 0xffffffff) return null; // zip64
  const d = new DataView(await blob.slice(off, off + size).arrayBuffer()), out = [], td = new TextDecoder();
  for (let p = 0, i = 0; i < n && p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50; i++) {
    const nl = d.getUint16(p + 28, true); out.push({ name: td.decode(new Uint8Array(d.buffer, p + 46, nl)), size: d.getUint32(p + 24, true) });
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return out;
}

/* ------------------------------------------------------------------ links
   A name that starts with http:// or https:// is a link. */
function parseLink(s) {
  s = String(s || '').trim();
  if (!/^https?:\/\/\S+$/i.test(s)) return null;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname ? u.href : null; } catch (e) { return null; }
}
// "s41r4j.in": could be a website, could be a file called that. Worth asking.
const FILEISH = /^(html?|txt|md|py|js|ts|tsx|jsx|css|json|png|jpe?g|gif|webp|svg|pdf|mp[34]|mov|zip|csv|xml|sh|rs|go|rb|c|h|cpp|java|php|sql|log|ya?ml|toml|ini|docx?|xlsx?|pptx?|rar|gz|tar|7z|wav|ogg|flac|webm|avi|mkv|bmp|ico|heic|avif|lua|kt|swift|rtf|tsv|bak|tmp|dat|bin|exe|dmg|iso|apk|psd|ai|fig|ttf|otf|woff2?)$/i;
function maybeLink(s) {
  s = String(s || '').trim();
  const m = /^((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,24}))(\/\S*)?$/i.exec(s);
  return m && !FILEISH.test(m[2]) ? parseLink('https://' + s) : null;
}
const shortName = url => { try { const u = new URL(url), p = decodeURIComponent(u.pathname).replace(/\/+$/, ''); return u.hostname.replace(/^www\./, '') + (p.length > 26 ? p.slice(0, 25) + '…' : p); } catch (e) { return url; } };

// Well-known sites that refuse to be framed as they are, but have a player or an embed.
const EMBEDS = [
  [/^(?:www\.|m\.)?youtube\.com$/, u => { const v = u.searchParams.get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(u.pathname) || [])[1], l = u.searchParams.get('list'); return v ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}` : l ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(l)}` : null; }],
  [/^youtu\.be$/, u => u.pathname.length > 1 ? `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1).split('/')[0]}` : null],
  [/^(?:www\.)?vimeo\.com$/, u => { const m = /^\/(\d+)/.exec(u.pathname); return m ? `https://player.vimeo.com/video/${m[1]}` : null; }],
  [/^open\.spotify\.com$/, u => { const m = /\/(track|album|playlist|episode|show|artist)\/(\w+)/.exec(u.pathname); return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null; }],
  [/^(?:www\.)?figma\.com$/, u => `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(u.href)}`],
  [/^codepen\.io$/, u => { const m = /^\/([^/]+)\/(?:pen|full|details)\/(\w+)/.exec(u.pathname); return m ? `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result` : null; }],
  [/^(?:www\.)?loom\.com$/, u => { const m = /^\/share\/(\w+)/.exec(u.pathname); return m ? `https://www.loom.com/embed/${m[1]}` : null; }],
  [/^docs\.google\.com$/, u => { const m = /^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/.exec(u.pathname); return m ? `https://docs.google.com/${m[1]}/d/${m[2]}/preview` : null; }],
  [/^drive\.google\.com$/, u => { const m = /^\/file\/d\/([\w-]+)/.exec(u.pathname); return m ? `https://drive.google.com/file/d/${m[1]}/preview` : null; }],
];
const BLOCKED = /(^|\.)(google\.[a-z.]+|youtube\.com|youtu\.be|github\.com|gitlab\.com|x\.com|twitter\.com|facebook\.com|instagram\.com|linkedin\.com|reddit\.com|whatsapp\.com|netflix\.com|amazon\.[a-z.]+|apple\.com|microsoft\.com|stackoverflow\.com|medium\.com|notion\.so|claude\.ai|openai\.com|chatgpt\.com|discord\.com|paypal\.com|pinterest\.com|tiktok\.com|vimeo\.com|spotify\.com|dropbox\.com|npmjs\.com)$/i;
/* How to show a link: { src } to put in a frame, or { blocked: true } */
function linkView(url) {
  const u = new URL(url), host = u.hostname.toLowerCase();
  for (const [re, fn] of EMBEDS) if (re.test(host)) { const src = fn(u); if (src) return { src, embed: true }; }
  if (BLOCKED.test(host)) return { blocked: true };
  if (u.protocol === 'http:' && location.protocol === 'https:') { u.protocol = 'https:'; return { src: u.href, upgraded: true }; } // browsers refuse http inside https
  return { src: u.href };
}
/* Title and description, when the site lets other pages read it (or it is a GitHub repo). */
const metaCache = new Map();
function linkMeta(url) {
  if (metaCache.has(url)) return metaCache.get(url);
  const get = async () => {
    const u = new URL(url), stop = AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined;
    const gh = /^(?:www\.)?github\.com$/i.test(u.hostname) && /^\/([\w.-]+)\/([\w.-]+)\/?$/.exec(u.pathname);
    if (gh) {
      const r = await fetch(`https://api.github.com/repos/${gh[1]}/${gh[2]}`, { signal: stop, credentials: 'omit' }); if (!r.ok) return null;
      const j = await r.json(); return { title: j.full_name, desc: j.description || '', facts: [j.language, `★ ${Number(j.stargazers_count).toLocaleString()}`, `${Number(j.forks_count).toLocaleString()} forks`].filter(Boolean).join(' · ') };
    }
    const r = await fetch(url, { signal: stop, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok || !/html/.test(r.headers.get('content-type') || '')) return null;
    const d = new DOMParser().parseFromString((await r.text()).slice(0, 4e5), 'text/html');
    const m = q => { const n = d.querySelector(q); return n ? (n.getAttribute('content') || '').trim() : ''; };
    return { title: m('meta[property="og:title"]') || (d.title || '').trim(), desc: m('meta[property="og:description"]') || m('meta[name="description"]') };
  };
  const p = get().catch(() => null); metaCache.set(url, p); return p;
}
// .url (Windows), .webloc (macOS) and .desktop (Linux) shortcuts
function readShortcut(name, text) {
  const e = extOf(name);
  const m = e === 'webloc' ? /<string>\s*(https?:[^<]+?)\s*<\/string>/i.exec(text) : e === 'url' || e === 'desktop' ? /^URL=\s*(https?:\S+)/im.exec(text) : null;
  return m ? parseLink(m[1].replace(/&amp;/g, '&')) : null;
}

window.HTMLonlyVault = { mem, load, put, del, sweep, clear, room, keep, sniff, realType, extOf, mimeOf, same, thumb, zipList, parseLink, maybeLink, shortName, linkView, linkMeta, readShortcut };
})();
