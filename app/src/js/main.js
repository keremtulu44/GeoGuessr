// Uygulama kabuğu: veriyi kurar, sekmeleri bağlar, görünümü uygular.

import { createDataset } from './data.js';
import { deriveMatrix } from './traits.js';
import { createStore } from './store.js';
import { h, clear } from './dom.js';
import { mountElimination } from './ui/elimination.js';
import { mountGuide } from './ui/guide.js';
import { mountPractice } from './ui/practice.js';
import { mountProgress } from './ui/progress.js';
import { mountTrainer } from './ui/trainer.js';

const TABS = [
  { id: 'egitim', label: 'Eğitim', mount: mountTrainer },
  { id: 'masa', label: 'Eleme masası', mount: mountElimination },
  { id: 'rehber', label: 'Rehber', mount: mountGuide },
  { id: 'alistirma', label: 'Alıştırma', mount: mountPractice },
  { id: 'ilerleme', label: 'İlerleme', mount: mountProgress },
];

const THEMES = [['auto', 'Otomatik'], ['acik', 'Açık'], ['koyu', 'Koyu']];

function boot() {
  const raw = JSON.parse(document.getElementById('veri').textContent);
  const dataset = createDataset(raw);
  const matrix = deriveMatrix(dataset);
  const store = createStore();
  const params = new URLSearchParams(window.location.search);
  const ctx = {
    raw,
    dataset,
    matrix,
    store,
    diagrams: raw.diagrams || {},
    lookalikes: raw.lookalikes || [],
    lookalikesByCc: new Map(),
    lookalikeByKey: new Map(),
    random: Math.random,
    seed: params.has('tohum') ? Number(params.get('tohum')) : null,
  };
  for (const p of ctx.lookalikes) {
    ctx.lookalikeByKey.set(p.key, p);
    for (const side of [p.a, p.b]) {
      if (!ctx.lookalikesByCc.has(side.cc)) ctx.lookalikesByCc.set(side.cc, []);
      ctx.lookalikesByCc.get(side.cc).push(p);
    }
  }
  for (const list of ctx.lookalikesByCc.values()) {
    list.sort((x, y) => y.similarity - x.similarity || y.relevance - x.relevance || x.key.localeCompare(y.key));
  }

  const app = document.getElementById('app');
  clear(app);

  const faces = {};
  let current = null;

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'acik') root.dataset.theme = 'light';
    else if (theme === 'koyu') root.dataset.theme = 'dark';
    else delete root.dataset.theme;
  }
  applyTheme(store.get().settings.theme);

  function go(id) {
    if (!faces[id]) return;
    current = id;
    for (const t of TABS) {
      const on = t.id === id;
      faces[t.id].el.hidden = !on;
      faces[t.id].tab.classList.toggle('on', on);
      faces[t.id].tab.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (faces[id].api.onShow) faces[id].api.onShow();
    if (window.location.hash !== `#${id}`) {
      try {
        window.history.replaceState(null, '', `#${id}`);
      } catch {
        // Dosya protokolünde geçmiş değiştirilemeyebilir; önemsiz.
      }
    }
  }

  ctx.go = go;
  ctx.openCountry = (cc) => {
    faces.rehber.api.openCountry(cc);
    go('rehber');
  };
  ctx.tryInTable = (obs) => {
    faces.masa.api.setObs(obs);
    go('masa');
  };

  const tabButtons = TABS.map((t) => h('button', {
    class: 'tab',
    role: 'tab',
    id: `tab-${t.id}`,
    onclick: () => go(t.id),
  }, t.label));

  const themeSelect = h('select', {
    'aria-label': 'Görünüm',
    onchange: (e) => {
      store.setSetting('theme', e.target.value);
      applyTheme(e.target.value);
    },
  }, THEMES.map(([id, label]) => h('option', { value: id, selected: store.get().settings.theme === id }, label)));

  const counts = { core: 0, expansion: 0, eksik: 0 };
  for (const p of Object.values(dataset.profiles)) counts[p.set] = (counts[p.set] || 0) + 1;

  app.append(
    h('a', { class: 'skip', href: '#ana' }, 'İçeriğe geç'),
    h('header', { class: 'app-head' },
      h('div', { class: 'brand' },
        h('span', { class: 'brand-mark', 'aria-hidden': 'true' },
          h('span', { class: 'bm bm-a' }), h('span', { class: 'bm bm-b' })),
        h('div', null,
          h('h1', null, 'Plaka Öğrenme Masası'),
          h('p', null, 'İpucu → eleme → gerekçe'),
        ),
      ),
      h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Bölümler' }, tabButtons),
      h('label', { class: 'field theme' }, h('span', null, 'Görünüm'), themeSelect),
    ),
    h('main', { class: 'app-main', id: 'ana', tabindex: '-1' }),
    h('footer', { class: 'app-foot' },
      h('p', null, `Kapsam: ${matrix.active.length} ülke (${counts.core} çekirdek + ${counts.expansion} genişletme). Plaka dışı ipuçları bu sürümde yoktur; verisi yetersiz ${counts.eksik} ülke aday listesine katılmaz.`),
      h('p', null, `Veri: Vikipedi sayfalarının belirli sürümleri (oldid), erişim ${raw.meta ? raw.meta.accessed_on : ''}. Şemalar öğretim amaçlıdır; fotoğraf değildir ve seri karakterleri kurgusaldır.`),
    ),
  );

  const main = app.querySelector('.app-main');
  for (const t of TABS) {
    const api = t.mount(ctx);
    api.el.setAttribute('role', 'tabpanel');
    api.el.setAttribute('aria-labelledby', `tab-${t.id}`);
    api.el.hidden = true;
    faces[t.id] = { api, el: api.el, tab: tabButtons[TABS.indexOf(t)] };
    main.append(api.el);
  }

  const wanted = window.location.hash.replace('#', '');
  go(TABS.some((t) => t.id === wanted) ? wanted : 'egitim');

  window.__plaka = { ctx, faces, go };
}

try {
  boot();
} catch (err) {
  const app = document.getElementById('app');
  if (app) {
    app.textContent = '';
    const box = document.createElement('pre');
    box.className = 'fatal';
    box.textContent = `Uygulama başlatılamadı: ${err && err.message ? err.message : err}`;
    app.append(box);
  }
  throw err;
}
