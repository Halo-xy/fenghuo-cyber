/**
 * 《烽火部落 · 赛博之城》轻量版本化 Service Worker
 * - HTML / JS / CSS：网络优先（改版即刻生效，弱网/离线回退缓存）
 * - 静态图片（WebP / PNG / JSON）：缓存优先 + 后台更新（二次点开秒进城）
 * - 激活时自动清理旧版本缓存，绝不污染玩家本地存档
 */
const CACHE_VERSION = 'fenghuo-cyber-v17.1';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './src/main.js',
  './src/config.js',
  './src/state.js',
  './src/battle.js',
  './src/renderer.js',
  './src/ui.js',
  './src/audio.js',
  './src/portraits.js',
  './src/viewport.js',
  './src/asset-manifest.js',
  './assets/map/splash_cover.webp',
  './assets/map/village_base.webp',
  './assets/ui/cloud_bank_a.webp',
  './assets/ui/cloud_bank_b.webp',
  './assets/ui/icon-192.png',
  './assets/buildings/townhall_lv1.webp',
  './assets/buildings/builderhut.webp',
  './assets/units/builder.webp',
  './assets/units/builder_sheet.webp',
  './assets/units/builder_sheet.json',
  './assets/heroes/poppy.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.all(
          CORE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('fenghuo-cyber-') && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticMedia(pathname) {
  return /\.(webp|png|jpe?g|svg|ico|woff2?)$/i.test(pathname) || /_sheet\.json$/i.test(pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // 静态 WebP / PNG / 动作表元数据：真正的 Stale-While-Revalidate（命中缓存秒返回 + 后台静默拉取刷新缓存！）
  if (isStaticMedia(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then((cache) =>
        cache.match(req).then((cached) => {
          const revalidate = fetch(req)
            .then((resp) => {
              if (resp && resp.ok && resp.type === 'basic') {
                cache.put(req, resp.clone()).catch(() => {});
              }
              return resp;
            })
            .catch(() => cached);
          if (cached) {
            event.waitUntil(revalidate);
            return cached;
          }
          return revalidate;
        })
      )
    );
    return;
  }

  // HTML / JS / CSS / Manifest：网络优先（确保版本更新必生效），离线或弱网超时自动回退缓存
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
