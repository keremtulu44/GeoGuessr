// GeoAtlas kabuğu: Duolingo tarzı 3 ana sekmeli GeoGuessr Eğitim Stüdyosu.

import { createDataset } from './data.js';
import { deriveMatrix } from './traits.js';
import { createStore } from './store.js';
import { h, clear } from './dom.js';
import { mountTrainer } from './ui/trainer.js';
import { mountReference } from './ui/reference.js';
import { blankProgress, normalizeProgress } from './trainer/progress.js';

const THEMES = [['auto', 'Otomatik'], ['acik', 'Açık'], ['koyu', 'Koyu']];

const TABS = [
  { id: 'ogren', label: '🗺️ Öğren' },
  { id: 'ulkeler', label: '🌍 Ülke Çalış' },
  { id: 'rehber', label: '📖 Hızlı Rehber' },
];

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

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'acik') root.dataset.theme = 'light';
    else if (theme === 'koyu') root.dataset.theme = 'dark';
    else delete root.dataset.theme;
  }
  applyTheme(store.get().settings.theme);

  const xpPill = h('span', { class: 'hdr-stat hdr-xp', title: 'Toplam XP' }, '⚡ 0 XP');
  const streakPill = h('span', { class: 'hdr-stat hdr-streak', title: 'Günlük seri' }, '🔥 0');

  ctx.onStatsChange = (stats) => {
    xpPill.textContent = `⚡ ${stats.xp} XP`;
    streakPill.textContent = `🔥 ${stats.streak}`;
  };

  const tabButtons = {};
  const mainEl = h('main', { class: 'app-main', id: 'ana', tabindex: '-1' });
  const trainerFace = h('section', { class: 'face face-egitim', id: 'face-egitim' });
  const refFace = h('section', { class: 'face face-rehber', id: 'face-rehber', hidden: true });
  mainEl.append(trainerFace, refFace);

  let current = 'ogren';
  let trainerApi = null;
  let refApi = null;

  function go(id) {
    if (!tabButtons[id]) return;
    current = id;
    for (const t of TABS) {
      const on = t.id === id;
      tabButtons[t.id].classList.toggle('on', on);
      tabButtons[t.id].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (id === 'ogren') {
      trainerFace.hidden = false;
      refFace.hidden = true;
      trainerApi.setMode('path');
    } else if (id === 'ulkeler') {
      trainerFace.hidden = false;
      refFace.hidden = true;
      trainerApi.setMode('countries');
    } else if (id === 'rehber') {
      trainerFace.hidden = true;
      refFace.hidden = false;
      refApi.refresh();
    }
    if (window.location.hash !== `#${id}`) {
      try {
        window.history.replaceState(null, '', `#${id}`);
      } catch {
        // Dosya protokolünde geçmiş değiştirilemeyebilir.
      }
    }
  }

  ctx.go = go;
  ctx.openCountry = (cc) => {
    go('ulkeler');
    trainerApi.openCountry(cc);
  };
  ctx.openPlateCountry = (cc) => {
    go('rehber');
    refApi.openSubtab('sozluk');
    if (ctx._guideApi && ctx._guideApi.openCountry) ctx._guideApi.openCountry(cc);
  };
  ctx.tryInTable = (obs) => {
    go('rehber');
    refApi.openSubtab('eleme');
    if (ctx._elimApi && ctx._elimApi.setObs) ctx._elimApi.setObs(obs);
  };

  for (const t of TABS) {
    tabButtons[t.id] = h('button', {
      type: 'button',
      class: `tab${t.id === 'ogren' ? ' on' : ''}`,
      role: 'tab',
      id: `tab-${t.id}`,
      'aria-selected': t.id === 'ogren' ? 'true' : 'false',
      onclick: () => go(t.id),
    }, t.label);
  }

  const themeSelect = h('select', {
    'aria-label': 'Görünüm',
    onchange: (e) => {
      store.setSetting('theme', e.target.value);
      applyTheme(e.target.value);
    },
  }, THEMES.map(([id, label]) => h('option', { value: id, selected: store.get().settings.theme === id }, label)));

  const counts = { core: 0, expansion: 0 };
  for (const p of Object.values(dataset.profiles)) counts[p.set] = (counts[p.set] || 0) + 1;

  app.append(
    h('a', { class: 'skip', href: '#ana' }, 'İçeriğe geç'),
    h('header', { class: 'app-head duo-header' },
      h('div', { class: 'brand', onclick: () => go('ogren') },
        h('span', { class: 'brand-compass', 'aria-hidden': 'true' }, '🧭'),
        h('div', null,
          h('h1', null, 'GeoAtlas'),
          h('p', null, 'Duolingo Tarzı GeoGuessr Stüdyosu'),
        ),
      ),
      h('nav', { class: 'tabs duo-tabs', role: 'tablist', 'aria-label': 'Bölümler' }, TABS.map((t) => tabButtons[t.id])),
      h('div', { class: 'hdr-right' },
        streakPill,
        xpPill,
        h('label', { class: 'field theme' }, h('span', { class: 'sr-only' }, 'Görünüm'), themeSelect),
      ),
    ),
    mainEl,
    h('footer', { class: 'app-foot' },
      h('p', null, `Kapsam: ${matrix.active.length} ülke (${counts.core} çekirdek + ${counts.expansion} genişletme) · Güneş, trafik yönü, şekilsel alfabe, plaka, mimari/çevre ve saha fotoğrafları · Çevrimdışı çalışır.`),
    ),
  );

  trainerApi = mountTrainer(trainerFace, ctx);
  refApi = mountReference(
    refFace,
    ctx,
    trainerApi.env,
    (lessonId) => {
      go('ogren');
      trainerApi.startDuoLesson(lessonId);
    },
    (cc) => {
      go('ulkeler');
      trainerApi.openCountry(cc);
    },
  );

  // İlk istatistikleri başlığa yaz
  const initialTrainer = normalizeProgress(store.getTrainer());
  ctx.onStatsChange({ xp: initialTrainer.xp || 0, streak: Object.keys(initialTrainer.days || {}).length });

  const startHash = window.location.hash.replace(/^#/, '');
  if (tabButtons[startHash]) go(startHash);

  window.__plaka = {
    ctx,
    go,
    faces: {
      egitim: { el: trainerFace, api: trainerApi },
      rehber: { el: refFace, api: refApi },
    },
    current: () => current,
  };
}

boot();
