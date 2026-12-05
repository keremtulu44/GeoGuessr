// Arayüz testleri: derlenen tek dosyalık HTML'i jsdom içinde açar ve gerçek tıklamalarla dener.
// Çalıştır: npm run test:ui

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { JSDOM } from 'jsdom';

import { build } from './build_app.mjs';

const info = await build();
const html = readFileSync(info.out, 'utf8');

function open(seed = null) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://example.test/plaka.html?tohum=7',
    pretendToBeVisual: true,
    beforeParse(window) {
      if (seed) window.localStorage.setItem('plaka-masasi-v1', JSON.stringify(seed));
    },
  });
  const doc = dom.window.document;
  const $ = (sel, root = doc) => root.querySelector(sel);
  const $$ = (sel, root = doc) => [...root.querySelectorAll(sel)];
  const byText = (sel, text, root = doc) => $$(sel, root).find((el) => el.textContent.includes(text));
  return { dom, doc, $, $$, byText };
}

function trainerOpen(seed = null) {
  const page = open(seed);
  const api = page.dom.window.__plaka.faces.egitim.api;
  const kindOf = (c) => (c.type === 'hiz' ? String(c.variant).split(':')[0] : c.type);
  const entry = () => {
    const L = api.debug().state.lesson;
    return L ? L.queue[L.index] : null;
  };
  const current = () => (entry() ? entry().card : null);
  const solve = (wrong = false) => {
    const card = current();
    if (!card.scored) {
      page.$('.duo-teach-foot .duo-btn').click();
      return card;
    }
    if (card.type === 'eslestir') {
      for (const p of card.pairs) {
        page.$(`[data-match-left="${p.id}"]`).click();
        page.$(`[data-match-right="${p.id}"]`).click();
      }
      return card;
    }
    if (kindOf(card) === 'ele') {
      for (const o of card.options) {
        const want = wrong ? (card.marks[o.cc] === 'kalir' ? 'elenir' : 'kalir') : card.marks[o.cc];
        page.$(`.mark-btn[data-cc="${o.cc}"][data-mark="${want}"]`).click();
      }
      page.$('.ele-submit').click();
    } else {
      const want = wrong ? card.options.find((o) => (o.id ?? o.key) !== card.answer) : card.options.find((o) => (o.id ?? o.key) === card.answer);
      const id = want.id ?? want.key;
      page.$(`[data-choice="${id}"]`).click();
    }
    return card;
  };
  const advance = () => page.$('.duo-fb-dock .duo-btn').click();
  const finishLesson = (wrongAt = -1) => {
    let i = 0;
    while (api.debug().state.view === 'lesson' && i < 60) {
      const card = solve(i === wrongAt);
      if (card.scored && api.debug().state.view === 'lesson') advance();
      i += 1;
    }
    return i;
  };
  const saved = () => JSON.parse(page.dom.window.localStorage.getItem('plaka-masasi-v1')).trainer;
  return { ...page, api, kindOf, entry, current, solve, advance, finishLesson, saved };
}

test('tek dosya: dış kaynak yok, veri ve betik gömülü, 3 MB altında', () => {
  assert.ok(info.bytes < 3 * 1048576, `dosya çok büyük: ${info.bytes}`);
  assert.equal(html.match(/<script[^>]*\ssrc=/g), null);
  assert.equal(html.match(/<link\b/g), null);
  assert.equal(html.match(/@import/g), null);
  assert.equal(html.match(/url\(\s*["']?https?:/g), null);
  assert.ok(html.includes('<script id="veri" type="application/json">'));
  assert.equal(info.counts.profiles, 90);
});

test('kabuk: 3 ana sekme (Öğren, Ülke Çalış, Hızlı Rehber), XP/Seri ve kapsam notu', () => {
  const { $$, $, byText } = open();
  assert.equal($$('.tab').length, 3);
  assert.ok($('.app-foot').textContent.includes('86 ülke'));
  assert.ok($('.hdr-xp').textContent.includes('XP'));
  assert.ok($('.hdr-streak'));
  assert.equal($$('.duo-chapter').length, 4);
  assert.equal($$('.duo-node').length, 16);
  // Sekme geçişleri
  byText('.tab', 'Ülke Çalış').click();
  assert.ok($$('.studio-country-card').length >= 16);
  byText('.tab', 'Hızlı Rehber').click();
  assert.equal($('#face-rehber').hidden, false);
  assert.equal($$('.ref-tab-btn').length, 5);
});

test('öğren: Duolingo kıvrımlı yol — Güneş, Doğu Asya Alfabe ve Eşleştirme dersleri uçtan uca çalışır', () => {
  const t = trainerOpen();
  // Doğu Asya Alfabe dersini aç
  t.$('[data-duo-lesson="duo:alfabe-dogu"]').click();
  assert.equal(t.current().type, 'duo-teach');
  assert.ok(t.$$('.script-svg').length >= 3, 'şekilsel alfabe SVG çizimleri yok');
  let sawMatch = false;
  let sawCombo = false;
  let guard = 0;
  while (t.api.debug().state.view === 'lesson' && guard++ < 25) {
    const c = t.current();
    if (c.type === 'eslestir') sawMatch = true;
    if (c.type === 'kombo') sawCombo = true;
    t.solve(false);
    if (c.scored && t.api.debug().state.view === 'lesson') {
      assert.ok(t.$('.duo-fb-dock.ok'));
      t.advance();
    }
  }
  assert.ok(sawMatch, 'Duolingo eşleştirme kartı gelmedi');
  assert.ok(sawCombo, 'Kombo yapıştır kartı gelmedi');
  assert.ok(t.$('.duo-summary').textContent.includes('Ders geçildi'));
  assert.ok(t.saved().xp >= 80);
  assert.equal(t.saved().duoDone['duo:alfabe-dogu'].passed, true);
});

test('öğren: yanlış cevap dersin sonuna eklenir ve kombo sıfırlanır', () => {
  const t = trainerOpen();
  t.$('[data-duo-lesson="duo:gunes"]').click();
  // Öğretim kartını geç
  t.solve(false);
  const before = t.api.debug().state.lesson.queue.length;
  t.solve(true);
  assert.ok(t.$('.duo-fb-dock.bad').textContent.includes('Doğru yanıt'));
  assert.equal(t.api.debug().state.lesson.combo, 0);
  assert.equal(t.api.debug().state.lesson.queue.length, before + 1);
  t.advance();
  t.finishLesson();
  assert.ok(t.$('.duo-summary'));
});

test('ülke çalış: Birleşik Krallık 4 maddelik parmak izi, Street View bulanık plaka, mimari SVG ve 4 adımlı test', () => {
  const t = trainerOpen();
  t.$('#tab-ulkeler').click();
  const input = t.$('.tr-search-input');
  input.value = 'birleşik krallık';
  input.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  t.$('[data-cc="GB"]').click();
  // Altın Yapıştır kutusu + 4 parmak izi sütunu + varsayılan Street View bulanık
  assert.ok(t.$('.yapistir-box').textContent.includes('Birleşik Krallık'));
  assert.equal(t.$$('.fp-pillar-card').length, 4);
  assert.equal(t.api.debug().state.countryBlur, 'tam');
  assert.ok(t.$('.house-svg'), 'ev/mimari SVG şeması yok');
  assert.ok(t.$('.solar-svg'), 'güneş pusulası SVG yok');
  assert.ok(t.$('.flag-svg'), 'bayrak SVG yok');
  // Net Referans geçişi
  t.byText('.blur-toggle .filter-pill', 'Net Referans').click();
  assert.equal(t.api.debug().state.countryBlur, 'net');
  // Gözlemler sekmesinde depodaki mimari/peyzaj kayıtları görünür
  t.byText('.country-tabs .ref-tab-btn', 'Mimari, Peyzaj').click();
  assert.ok(t.$$('.obs-cat-card').length >= 3);
  // 4 adımlı çalışmayı başlat
  t.byText('.duo-country-hero .duo-btn', 'Bu ülkeyi çalış').click();
  const cards = t.api.debug().state.lesson.queue.map((x) => x.card);
  assert.equal(cards[0].type, 'duo-teach-country');
  assert.ok(cards.some((c) => c.type === 'gorsel-plaka'));
  assert.ok(cards.some((c) => c.type === 'eslestir'));
  assert.ok(cards.some((c) => c.type === 'kombo'));
  assert.ok(cards.some((c) => c.type === 'tuzak' && c.answer !== 'GB'), 'komşu tuzağı yok');
  t.finishLesson();
  assert.ok(t.$('.duo-summary').textContent.includes('Ders geçildi'));
});

test('ülke çalış: Türkiye 3 lisanslı saha fotoğrafı ve Street View bulanık komşular', () => {
  const t = trainerOpen();
  t.$('#tab-ulkeler').click();
  const input = t.$('.tr-search-input');
  input.value = 'türkiye';
  input.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  t.$('[data-cc="TR"]').click();
  assert.equal(t.$$('.tr-photo-card img[src^="data:image/jpeg"]').length, 3);
  assert.ok(t.$('.script-svg'), 'Türkçe şekil analiz SVG yok');
  t.byText('.country-tabs .ref-tab-btn', 'Benzer Komşular').click();
  assert.ok(t.$$('.neighbour-card .plate-svg').length >= 3);
});

test('hızlı rehber: Alfabe Şekilleri, Güneş Pusulası, Eleme Masası, Plaka Sözlüğü ve İlerleme', () => {
  const { $, $$, byText } = open();
  $('#tab-rehber').click();
  // 1. Alfabe Şekilleri (varsayılan)
  assert.equal($$('.script-guide-card').length, 12);
  assert.equal($$('.script-guide-card .script-svg').length, 12);
  // 2. Güneş & Yarımküre
  byText('.ref-tab-btn', 'Güneş & Yarımküre').click();
  assert.equal($$('.solar-info-card').length, 3);
  assert.equal($$('.solar-svg').length, 3);
  // 3. Eleme Masası
  byText('.ref-tab-btn', 'Plaka Eleme Masası').click();
  assert.ok($('.picker'));
  // 4. Plaka Sözlüğü
  byText('.ref-tab-btn', 'Plaka Sözlüğü').click();
  assert.ok($('.legacy-tool-wrap'));
  assert.ok($('#face-rehber').textContent.includes('Ülke') || $('#face-rehber').textContent.includes('İpucu'));
  // 5. İlerleme
  byText('.ref-tab-btn', 'İlerleme & Yedek').click();
  assert.ok($('.face-rehber').textContent.includes('Dışa aktar') || $('.face-rehber').textContent.includes('İlerleme'));
});

test('klasik müfredat çekmecesi: 29 birim / 174 ders, seviye testi ve süreli ders korunur', () => {
  const t = trainerOpen({ trainer: { placement: { at: Date.now(), index: 19, unitId: null } } });
  assert.equal(t.$$('.tr-unit').length, 29);
  assert.equal(t.$$('.tr-lesson').length, 174);
  // Eleme kartı çalışır
  t.$('.tr-lesson[data-lesson="east-asia:ele"]').click();
  let guard = 0;
  while (t.current() && t.kindOf(t.current()) !== 'ele' && guard++ < 20) {
    const c = t.current();
    t.solve(false);
    if (c.scored) t.advance();
  }
  assert.equal(t.kindOf(t.current()), 'ele');
  t.solve(false);
  assert.ok(t.$('.duo-fb-dock.ok'));
  assert.equal(t.$('.fb-details').open, false, 'ayrıntı tablosu varsayılan kapalı');
  assert.ok(t.$('.fb-table'));
});

test('dersten çıkış iki adımda onaylanır', () => {
  const t = trainerOpen();
  t.$('[data-duo-lesson="duo:gunes"]').click();
  t.byText('.tr-lesson-head .btn', 'Çık').click();
  assert.equal(t.api.debug().state.view, 'lesson');
  t.byText('.tr-lesson-head .btn', 'Bırakmayı onayla').click();
  assert.equal(t.api.debug().state.view, 'home');
});

test('plaka şemaları: her ülke için ön ve arka çizim üretilir, tüm sayısal değerler geçerli', () => {
  const { dom, $$ } = open();
  const ctx = dom.window.__plaka.ctx;
  const bad = [];
  for (const cc of ctx.dataset.countries) {
    ctx.openPlateCountry(cc);
    const svgs = $$('.country-detail .plate-svg');
    if (svgs.length !== 2) {
      bad.push(`${cc}: ${svgs.length} çizim`);
      continue;
    }
    for (const svg of svgs) {
      const text = svg.outerHTML;
      if (/NaN|undefined|null/.test(text)) bad.push(`${cc}: geçersiz değer`);
      if (!svg.querySelector('text')) bad.push(`${cc}: seri metni yok`);
      const numeric = new Set(['x', 'y', 'width', 'height', 'rx', 'cx', 'cy', 'r', 'font-size', 'opacity', 'stroke-width', 'x1', 'x2', 'y1', 'y2', 'offset']);
      for (const el of svg.querySelectorAll('*')) {
        for (const attr of el.attributes) {
          if (!numeric.has(attr.name)) continue;
          if (!Number.isFinite(Number(attr.value))) bad.push(`${cc}: ${attr.name}=${attr.value}`);
        }
      }
    }
  }
  assert.deepEqual(bad, []);
});
