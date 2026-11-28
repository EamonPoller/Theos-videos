'use strict';
// Where the list lives. Later this becomes the R2 address, e.g.
// 'https://videos.yourdomain.com/videos.json'. Nothing else needs to change.
const LIST_URL = 'videos.json';
const TITLE = "Theo's Videos";

const app = document.getElementById('app');
let data = { groups: [], videos: [] };
let lastLoad = 0;

const base = new URL(LIST_URL, location.href);
const abs = p => (p ? new URL(p, base).href : '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- data ----------
function clean(raw) {
  const videos = (Array.isArray(raw.videos) ? raw.videos : []).filter(v => v && v.title && v.file);
  const groups = (Array.isArray(raw.groups) ? raw.groups : []).filter(g => g && g.id && g.title);
  return { groups, videos };
}

async function load() {
  try {
    const sep = LIST_URL.includes('?') ? '&' : '?';
    const r = await fetch(LIST_URL + sep + 't=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const parsed = clean(await r.json());
    if (!parsed.groups.length) throw new Error('empty list');
    localStorage.setItem('list', JSON.stringify(parsed));
    lastLoad = Date.now();
    return parsed;
  } catch (e) {
    // Broken or unreachable list: keep showing the last good copy.
    try { const s = JSON.parse(localStorage.getItem('list')); if (s && s.groups.length) return s; } catch (_) {}
    throw e;
  }
}

const videosIn = id => data.videos.filter(v => v.group === id);
const coverOf = g => abs(g.cover) || abs((videosIn(g.id)[0] || {}).thumbnail);

// ---------- views ----------
function tileThumb(src) {
  return src ? `<img src="${esc(src)}" alt="" draggable="false">` : '';
}

function home() {
  app.innerHTML = `
    <div class="bar"><h1>${esc(TITLE)}</h1></div>
    <div class="grid topics">
      ${data.groups.map(g => `
        <button class="tile cover" data-go="#/g/${encodeURIComponent(g.id)}">
          <span class="thumb">${tileThumb(coverOf(g))}</span>
          <span class="label">${esc(g.title)}</span>
        </button>`).join('')}
    </div>`;
}

function group(id) {
  const g = data.groups.find(x => x.id === id);
  if (!g) return go('#/');
  const vids = videosIn(id);
  app.innerHTML = `
    <div class="bar">
      <button class="btn" data-go="#/" aria-label="Back">&#8592;</button>
      <h1>${esc(g.title)}</h1>
    </div>
    <div class="grid">
      ${vids.map((v, i) => `
        <button class="tile" data-go="#/v/${encodeURIComponent(id)}/${i}">
          <span class="thumb">${tileThumb(abs(v.thumbnail))}<span class="play"></span></span>
          <span class="label">${esc(v.title)}</span>
        </button>`).join('') || '<div class="msg">No videos here yet</div>'}
    </div>`;
}

function player(id, i) {
  const g = data.groups.find(x => x.id === id);
  const vids = videosIn(id);
  const v = vids[i];
  if (!g || !v) return go('#/');
  app.innerHTML = `
    <div class="player">
      <div class="bar">
        <button class="btn" data-go="#/g/${encodeURIComponent(id)}" aria-label="Back">&#8592;</button>
        <h1>${esc(v.title)}</h1>
      </div>
      <div class="stage">
        <video controls playsinline preload="metadata" poster="${esc(abs(v.thumbnail))}" src="${esc(abs(v.file))}"></video>
      </div>
      <div class="controls">
        <button class="btn" ${i === 0 ? 'disabled' : ''} data-go="#/v/${encodeURIComponent(id)}/${i - 1}" aria-label="Previous">&#9664;</button>
        <span class="count">${i + 1} of ${vids.length}</span>
        <button class="btn" ${i === vids.length - 1 ? 'disabled' : ''} data-go="#/v/${encodeURIComponent(id)}/${i + 1}" aria-label="Next">&#9654;</button>
      </div>
    </div>`;
  // No autoplay and no auto-advance: he chooses what plays next.
}

// ---------- routing ----------
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

function render() {
  const [, kind, a, b] = location.hash.split('/').map(decodeURIComponent);
  window.scrollTo(0, 0);
  if (kind === 'g') group(a);
  else if (kind === 'v') player(a, parseInt(b, 10) || 0);
  else home();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-go]');
  if (t && !t.disabled) go(t.dataset.go);
});
window.addEventListener('hashchange', render);

// Pick up new videos when he returns to the app, but never interrupt a playing video.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || Date.now() - lastLoad < 20000) return;
  try {
    const fresh = await load();
    const changed = JSON.stringify(fresh) !== JSON.stringify(data);
    data = fresh;
    const v = document.querySelector('video');
    if (changed && !(v && !v.paused)) render();
  } catch (_) {}
});

// ---------- start ----------
(async () => {
  try { data = await load(); render(); }
  catch (e) {
    app.innerHTML = '<div class="msg">Can\'t load videos right now<small>Check the internet connection and reopen</small></div>';
  }
})();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
