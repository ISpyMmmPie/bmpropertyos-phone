/* BMPropertyOS phone app: keeps the app's own files on the phone so it opens without a signal. The copy of your
   figures is kept separately (phone-boot.js); Google's addresses are never cached here. */
const APP_CACHE = 'bmpos-phone-app-0.83.0';
const FILES = ["./", "app.css", "icon.svg", "icon.png", "js/01-core.js", "js/02-property.js", "js/03-certs.js", "js/04-import.js", "js/05-loans-travel.js", "js/06-repairs-agents.js", "js/07-look.js", "js/08-intake.js", "js/09-packs.js", "js/10-google.js", "js/11-yearend.js", "js/12-pay.js", "js/13-files.js", "js/14-mail.js", "js/15-forecast.js", "js/16-scenarios.js", "js/17-values.js", "js/18-wealth.js", "js/19-planner.js", "js/20-sa100.js", "js/21-retire.js", "js/22-progress.js", "js/23-guides.js", "js/24-inbox.js", "js/25-templates.js", "js/26-docs.js", "js/27-settings.js", "js/28-explain.js", "js/29-renters.js", "js/30-money.js", "js/31-forecasts.js", "js/32-plans.js", "js/33-glance.js", "js/34-look.js", "js/35-suppliers.js", "js/36-reconcile.js", "js/37-phone.js", "js/38-compare.js", "js/39-viewer.js", "js/40-taxyear.js", "js/41-household.js", "js/42-links.js", "js/43-shared.js", "js/44-personal.js", "js/45-start.js", "js/46-balancer.js", "js/47-spending.js", "js/90-shell.js", "phone-boot.js", "phone-ui.js", "phone.css", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "phone-config.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bmpos-phone-app-') && k !== APP_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;     // Google sign-in and Drive go straight out
  e.respondWith(fetch(e.request).then(r => {                                        // the newest when online, the kept one when not
    if (r.ok) { const copy = r.clone(); caches.open(APP_CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
