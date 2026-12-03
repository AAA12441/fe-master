// オフライン対応（キャッシュ優先＋裏で更新）。学習データは IndexedDB にあり、キャッシュ更新では消えない。
const VERSION = 'fe-master-v0.1.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon.svg', 'vendor/ts-fsrs.umd.js', 'vendor/sql-wasm.js', 'vendor/sql-wasm.wasm',
  'js/app.js', 'js/core/util.js', 'js/core/config.js', 'js/core/db.js', 'js/core/srs.js', 'js/core/store.js', 'js/core/gamify.js', 'js/core/planner.js', 'js/core/analysis.js', 'js/core/pseudo.js',
  'js/data/syllabus.js', 'js/data/questions.js', 'js/data/lessons.js', 'js/data/refs.js',
  'js/ui/dom.js', 'js/ui/ctx.js', 'js/ui/charts.js', 'js/ui/viz.js', 'js/ui/quiz.js', 'js/ui/views.js', 'js/ui/views2.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
