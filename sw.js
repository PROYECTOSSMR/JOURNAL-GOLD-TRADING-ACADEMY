// Service worker · Journal Gold Trading Academy
// Sube el número de VERSION cada vez que publiques una versión nueva de la app.
var VERSION = 'jgta-v50';
var SHELL = ['./', './index.html', './backtest.html', './copy.html', './i18n.js', './i18n_dic_journal.js', './icon-signals-192.png', './manifest-signals.webmanifest', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // Datos en vivo de Firebase (Auth / Firestore): nunca se guardan en caché
  if (/googleapis\.com|firebaseio\.com|firebaseapp\.com/.test(url.host) && url.host !== 'www.gstatic.com') return;
  var misma = url.origin === self.location.origin;
  var libFirebase = url.host === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0;
  if (!misma && !libFirebase) return;
  // Datos de la academia (CSV): siempre la versión más nueva si hay internet
  if (misma && url.pathname.indexOf('/datos/') !== -1) {
    e.respondWith(fetch(req).then(function (r) { if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); } return r; }).catch(function () { return caches.match(req); }));
    return;
  }
  // Páginas: primero la red (para recibir actualizaciones), si no hay internet, la copia guardada
  if (req.mode === 'navigate' || (misma && /\.html?$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(function (r) {
      var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); return r;
    }).catch(function () {
      return caches.match(req).then(function (m) { return m || caches.match('./index.html'); });
    }));
    return;
  }
  // Lo demás (iconos, librerías de Firebase): copia guardada y se actualiza en segundo plano
  e.respondWith(caches.match(req).then(function (m) {
    var red = fetch(req).then(function (r) {
      if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); }
      return r;
    }).catch(function () { return m; });
    return m || red;
  }));
});
