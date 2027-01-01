const CACHE_NAME = 'wp10-v550-__BUILD_HASH__';
const SHELL_ASSETS = [
  './', './index.html', './guide.html', './manifest.json', './css/app.css',
  './js/api.js', './js/engine_params.js', './js/engine_dict.js', './js/engine_kana.js', './js/engine_pedigree.js', './js/engine_graph.js', './js/engine_strategy.js', './js/ui_strategy_bar.js', './js/engine_ai_pack.js', './js/engine_matrix_presets.js', './js/engine_matrix.js', './js/engine_matrix_view.js', './js/ui_ai_drawer.js', './js/engine_washout.js', './js/ui_washout_modal.js', './js/engine_systems_1968.js', './js/engine_breeding_extra.js', './js/engine_breeding.js', './js/engine_filter_sort.js', './js/engine_schedule.js', './js/ui_specs.js', './js/engine_stage.js', './js/ui_guide_hook.js', './js/ui_cull_tab.js', './js/ui_my_ranch_ext.js', './js/ui_stage_bar.js', './js/ui_filter_panel.js', './js/ui_ranch_army.js',
  './js/ui_commander.js', './js/ui_my_ranch_workbench.js', './js/ui_my_ranch_sub.js', './js/ui_my_ranch.js', './js/ui_ranch.js', './js/ui_ranch_modal.js',
  './js/ui_encyclopedia.js', './js/ui_schedule.js', './js/ui_schedule_modal.js', './js/ui_kana_panel.js', './js/ui_admin.js'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com')) return;
  if (url.pathname.endsWith('.gz')) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res && res.status === 200 && url.origin === self.location.origin) {
        const cl = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl));
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
