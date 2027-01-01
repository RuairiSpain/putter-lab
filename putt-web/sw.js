const CACHE = 'putt-v11';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'metrics.js', 'track.js', 'facetrack.js', 'detect.js', 'live.js', 'engine.js', 'cvengine.js', 'charts.js', 'sim.js', 'vendor/mp4box.all.min.js', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
// Network first so updates arrive; cache when offline.
self.addEventListener('fetch', e => e.respondWith(
  fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request))
));
