'use strict';

const cacheName = 'slowolot-gra-offline-5779fa2624f21785';
const offlineFiles = ["index.html","icon.png","web.css","web.js","app.webmanifest","play/index.html","play/training.css","play/training.js","play/engine.js","play/catalog.js","play/flight.js","play/match-break.js","play/review-ui.js","play/hero.webp","play/privacy.html"];
const baseUrl = self.registration.scope;
const paths = new Set(offlineFiles.map(file => new URL(file, baseUrl).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(offlineFiles.map(file => new Request(new URL(file, baseUrl), {cache: 'reload'})))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('slowolot-gra-offline-') && key !== cacheName).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url === baseUrl ? new URL('index.html', baseUrl).href : event.request.url;
  if (paths.has(url)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(url)) || fetch(event.request)));
  }
});
