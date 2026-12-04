// Arayüz testleri: derlenen tek dosyalık HTML'i jsdom içinde açar ve gerçek tıklamalarla dener.
// Çalıştır: npm run test:ui

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { JSDOM } from 'jsdom';

import { build } from './build_app.mjs';

const info = await build();
const html = readFileSync(info.out, 'utf8');

// seed: sayfa yüklenmeden önce localStorage'a yazılacak başlangıç kaydı (isteğe bağlı).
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

test('tek dosya: dış kaynak yok, veri ve betik gömülü', () => {
  assert.ok(info.bytes < 3 * 1048576, `dosya çok büyük: ${info.bytes}`);
  assert.equal(html.match(/<script[^>]*\ssrc=/g), null);
  assert.equal(html.match(/<link\b/g), null);
  assert.equal(html.match(/@import/g), null);
  assert.equal(html.match(/url\(\s*["']?https?:/g), null);
  assert.ok(html.includes('<script id="veri" type="application/json">'));
  assert.equal(info.counts.profiles, 90);
  assert.equal(info.counts.diagrams, 41);
});

test('kabuk: beş sekme, eğitim varsayılan, kapsam notu ve görünüm seçici', () => {
  const { $$, $, byText } = open();
  assert.equal($('.fatal'), null);
  assert.equal($$('.tab').length, 5);
  assert.equal($$('.face').length, 5);
  assert.ok($('.app-foot').textContent.includes('86 ülke'));
  assert.equal($('.face-egitim').hidden, false);
  assert.equal($('.face-masa').hidden, true);
  byText('.tab', 'Eleme masası').click();
  assert.equal($('.face-masa').hidden, false);
  assert.equal($('.face-egitim').hidden, true);
  byText('.tab', 'Rehber').click();
  assert.equal($('.face-rehber').hidden, false);
  assert.equal($('.face-masa').hidden, true);
});

// Eğitim sekmesi: doğru yanıtı durumdan okuyup tıklayan yardımcılar.
function trainerOpen(seed = null) {
  const page = open(seed);
  const api = page.dom.window.__plaka.faces.egitim.api;
  const kindOf = (c) => (c.type === 'hiz' ? String(c.variant).split(':')[0] : c.type);
  const entry = () => {
    const L = api.debug().state.lesson;
    return L ? L.queue[L.pos] : null;
  };
  const current = () => (entry() ? entry().card : null);
  const solve = (wrong = false) => {
    const card = current();
    if (!card.scored) {
      page.byText('.tr-teach .btn', 'Devam').click();
      return card;
    }
    if (kindOf(card) === 'ele') {
      for (const o of card.options) {
        const want = wrong ? (card.marks[o.cc] === 'kalir' ? 'elenir' : 'kalir') : card.marks[o.cc];
        page.$(`.mark-btn[data-cc="${o.cc}"][data-mark="${want}"]`).click();
      }
      page.$('.ele-submit').click();
    } else {
      const want = wrong ? card.options.find((o) => o.id !== card.answer).id : card.answer;
      page.$(`.tr-opt[data-option="${want}"]`).click();
    }
    return card;
  };
  const advance = () => (page.byText('.action-bar .btn', 'Devam') || page.byText('.action-bar .btn', 'Bitir')).click();
  // Dersi sonuna kadar çözer; wrongAt sıradaki çözüm adımında bilerek yanlış cevap verir.
  const finishLesson = (wrongAt = -1) => {
    let i = 0;
    while (api.debug().state.view === 'lesson') {
      solve(i === wrongAt);
      if (api.debug().state.view === 'lesson') advance();
      i += 1;
    }
    return i;
  };
  const saved = () => JSON.parse(page.dom.window.localStorage.getItem('plaka-masasi-v1')).trainer;
  return { ...page, api, kindOf, entry, current, solve, advance, finishLesson, saved };
}

test('eğitim: yol, zayıf ülke önerileri, arama ve ülke kartı', () => {
  const t = trainerOpen();
  assert.equal(t.$$('.tr-unit').length, 29);
  assert.equal(t.$$('.tr-lesson').length, 174);
  assert.equal(t.$('.tr-lesson[data-lesson="temeller:trafik"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="temeller:yazi"]').disabled, true);
  assert.equal(t.$('.tr-lesson[data-lesson="east-asia:nereye"]').disabled, true);
  assert.equal(t.$('.tr-lesson[data-lesson="varyant:varyant-ticari"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="gen-dogu-asya:nereye"]').disabled, true);
  // Sahne birimi: ilk dersi açık, ötekiler sıralı; küme birimlerini açmaz.
  assert.equal(t.$('.tr-lesson[data-lesson="sahne:levha-yazi"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="sahne:levha-renk"]').disabled, true);
  assert.equal(t.$$('.tr-lesson.locked').length, 171);
  const sahneUnit = t.$('.tr-unit[data-unit="sahne"]');
  assert.ok(sahneUnit, 'sahne birimi yok');
  assert.ok(sahneUnit.textContent.includes('Her zaman açık'));
  assert.equal(sahneUnit.querySelectorAll('.tr-lesson').length, 10);
  assert.equal(t.$('.tr-lesson[data-lesson="sahne:direk-govde"]').disabled, true);
  assert.equal(t.$('.tr-lesson[data-lesson="sahne:yol-orta"]').disabled, true);
  assert.deepEqual(t.$$('.weak-card').map((w) => w.dataset.cc), ['JP', 'KR', 'TW']);
  const input = t.$('.tr-search-input');
  input.value = 'japon';
  input.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  assert.deepEqual(t.$$('.tr-search-results .country-pill').map((b) => b.dataset.cc), ['JP']);
  t.$('.tr-search-results .country-pill').click();
  assert.ok(t.$('.tr-country').textContent.includes('Japonya'));
  assert.ok(t.$$('.tr-country .plate-svg').length >= 1);
  assert.ok(t.$$('.tr-country .country-pill').length >= 2, 'karıştırılan komşular');
  // Ülke kartından zayıf ülke dersi başlar: 8 kart.
  t.byText('.tr-country .btn', 'Bu ülkeyi çalış').click();
  assert.equal(t.api.debug().state.lesson.queue.length, 8);
  assert.equal(t.api.debug().state.lesson.meta.title_tr, 'Japonya çalışması');
});

test('eğitim: genişletme ülke araması ve ülke kartı varyantları', () => {
  const t = trainerOpen();
  const input = t.$('.tr-search-input');
  input.value = 'hong kong';
  input.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  assert.deepEqual(t.$$('.tr-search-results .country-pill').map((b) => b.dataset.cc), ['HK']);
  t.$('.tr-search-results .country-pill').click();
  const country = t.$('.tr-country');
  assert.ok(country.textContent.includes('Hong Kong'));
  assert.ok(country.textContent.includes('genişletme kümesi'));
  assert.ok(country.textContent.includes('Plaka varyantları'));
  assert.ok(country.querySelectorAll('.tr-variant .plate-svg').length > 0);
});

test('eğitim: varyant dersi varyant plakayı ve yumuşak ipucunu gösterir', () => {
  const t = trainerOpen();
  t.$('.tr-lesson[data-lesson="varyant:varyant-ticari"]').click();
  const card = t.api.debug().state.lesson.queue[0].card;
  assert.ok(card.plateVariant, 'varyant bağlamı karta eklenmedi');
  assert.ok(t.$('.tr-type').textContent.includes('Varyant'));
  assert.ok(t.$$('.tr-card .plate-svg').length > 0, 'varyant plaka çizilmedi');
  assert.ok(card.cues.some((cue) => cue.soft), 'yumuşak renk ipucu yok');
});

test('eğitim: ders akışı — sahne kartı, geri bildirim, tekrar sorusu, özet ve kayıt', () => {
  const t = trainerOpen();
  t.$('.tr-lesson[data-lesson="temeller:trafik"]').click();
  // Öğretim kartı: puanlanmaz, iki araç şeması gösterir.
  assert.ok(t.$('.tr-teach'));
  assert.equal(t.$$('.tr-teach .vehicle-svg').length, 2);
  assert.equal(t.$('.feedback'), null);
  t.byText('.tr-teach .btn', 'Devam').click();
  assert.ok(t.$('.tr-teach'));
  t.byText('.tr-teach .btn', 'Devam').click();
  assert.equal(t.$('.tr-teach'), null);
  // İlk puanlanan kart: kutu başlıkları gizli, seçenekler açık.
  const card = t.current();
  assert.equal(card.scored, true);
  assert.ok(t.$$('.scene-box').length >= 2);
  assert.ok(t.$$('.scene-title-hidden').length >= 2, 'kutu başlıkları cevaptan önce gizli');
  assert.equal(t.$$('.tr-opt').length, card.options.length);
  t.solve(false);
  // Geri bildirim: sonuç, nereye bak, kaynak bağlantısı; kutu başlıkları açılır.
  assert.ok(t.$('.feedback.ok'));
  assert.ok(t.$('.fb-look').textContent.includes('Nereye bak'));
  assert.ok(t.$$('.fb-sources a[href^="http"]').length >= 1);
  assert.equal(t.$$('.scene-title-hidden').length, 0);
  assert.equal(t.$$('.tr-opt[disabled]').length, card.options.length);
  t.advance();
  // Bilerek yanlış cevap: doğru yanıt gösterilir, soru dersin sonunda tekrarlanır.
  const before = t.api.debug().state.lesson.queue.length;
  t.solve(true);
  assert.ok(t.$('.feedback.bad').textContent.includes('Doğru yanıt'));
  assert.equal(t.api.debug().state.lesson.queue.length, before + 1);
  t.advance();
  let sawRepeat = false;
  while (t.api.debug().state.view === 'lesson') {
    const repeated = !t.entry().first;
    t.solve(false);
    if (repeated) {
      sawRepeat = true;
      assert.ok(t.$('.feedback').textContent.includes('tekrar sorusu'));
    }
    if (t.api.debug().state.view === 'lesson') t.advance();
  }
  assert.ok(sawRepeat, 'yanlış soru dersin sonunda tekrarlanmalı');
  const summary = t.$('.tr-summary');
  assert.ok(summary.textContent.includes('Ders geçildi'));
  assert.ok(summary.textContent.includes('5 / 6'), summary.textContent);
  const saved = t.saved();
  assert.equal(saved.lessons['temeller:trafik'].passed, true);
  assert.equal(saved.lessons['temeller:trafik'].best, 5);
  assert.equal(saved.xp, 70);
  assert.equal(saved.streak.count, 1);
  t.byText('.action-bar .btn', 'Yola dön').click();
  assert.equal(t.$('.tr-lesson[data-lesson="temeller:trafik"]').classList.contains('passed'), true);
  assert.equal(t.$('.tr-lesson[data-lesson="temeller:yazi"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="east-asia:nereye"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="east-asia:tani"]').disabled, true);
});

test('eğitim: eleme kartı — her ülke işaretlenir, kontrol ve satır geri bildirimi', () => {
  const t = trainerOpen();
  t.byText('.weak-card .btn', 'Bu ülkeyi çalış').click();
  let guard = 0;
  while (t.kindOf(t.current()) !== 'ele' && guard++ < 20) {
    t.solve(false);
    t.advance();
  }
  const card = t.current();
  assert.equal(t.kindOf(card), 'ele');
  assert.equal(t.$$('.tr-ele-row').length, card.options.length);
  assert.equal(t.$('.ele-submit').disabled, true);
  // Doğru yanıtı işaretle: düğme hâlâ kapalı.
  const first = card.options.find((o) => card.marks[o.cc] === 'kalir');
  const second = card.options.find((o) => o !== first);
  t.$(`.mark-btn[data-cc="${first.cc}"][data-mark="kalir"]`).click();
  assert.equal(t.$('.ele-submit').disabled, true);
  // Bir ülkeyi bilerek yanlış işaretle, kalanları doğru.
  for (const o of card.options) {
    if (o === first) continue;
    const want = o === second ? (card.marks[o.cc] === 'kalir' ? 'elenir' : 'kalir') : card.marks[o.cc];
    t.$(`.mark-btn[data-cc="${o.cc}"][data-mark="${want}"]`).click();
  }
  assert.equal(t.$('.ele-submit').disabled, false);
  t.$('.ele-submit').click();
  assert.ok(t.$('.feedback.bad'));
  assert.equal(t.$$('.tr-ele-row.bad').length, 1);
  assert.equal(t.$$('.tr-ele-row.ok').length, card.options.length - 1);
  assert.ok(t.$('.fb-table'), 'gerekçe tablosu');
  assert.equal(t.$$('.fb-table tbody tr.is-answer').length, 1);
  t.advance();
});

test('eğitim: seviye belirleme testi birimleri açar, taç vermez', () => {
  const t = trainerOpen();
  t.byText('.btn', 'Testi başlat').click();
  const n = t.finishLesson();
  assert.equal(n, 24);
  const result = t.$('.tr-summary');
  assert.ok(result.textContent.includes('Seviye belirleme tamamlandı'));
  assert.ok(result.textContent.includes('24 soruda 24 doğru'));
  t.byText('.action-bar .btn', 'Yola dön').click();
  assert.equal(t.$$('.tr-lesson.locked').length, 56);
  const saved = t.saved();
  assert.equal(saved.placement.index, 19);
  assert.deepEqual(saved.countries, {});
  assert.equal(saved.xp, 0);
});

test('eğitim: süreli derste süre dolunca soru yanlış sayılır', () => {
  const t = trainerOpen({ trainer: { placement: { at: Date.now(), index: 19, unitId: null } } });
  const w = t.dom.window;
  const realNow = w.Date.now;
  const realInterval = w.setInterval;
  let tick = null;
  let fake = realNow();
  w.Date.now = () => fake;
  w.setInterval = (fn) => {
    tick = fn;
    return 0;
  };
  try {
    t.$('.tr-lesson[data-lesson="east-asia:hiz"]').click();
    assert.equal(t.current().timeLimitSec, 12);
    assert.ok(t.$('.tr-timer'));
    t.solve(false); // ilk soru zamanında doğru
    assert.ok(t.$('.feedback.ok').textContent.includes('+15 XP'));
    t.advance();
    fake += 20000; // ikinci soruda süre dolar
    tick();
    assert.ok(t.$('.feedback.bad').textContent.includes('Süre doldu'));
    assert.ok(t.$('.feedback').textContent.includes('Doğru yanıt'));
    t.advance();
  } finally {
    w.Date.now = realNow;
    w.setInterval = realInterval;
  }
});

test('eğitim: tekrar kuyruğu — zamanı gelen ülkelerden ders üretilir', () => {
  const now = Date.now();
  const row = (strength, hoursAgo) => ({ strength, dueAt: now - 1000, lastAt: now - hoursAgo * 3600000, seen: 4, correct: 2, wrong: 2 });
  const t = trainerOpen({
    trainer: {
      countries: { JP: row(0.1, 30), KR: row(0.5, 80) },
      traits: { yazi: { strength: 0.3, dueAt: now - 1, lastAt: now - 9 * 3600000, seen: 2, correct: 1, wrong: 1 } },
    },
  });
  const banner = t.$('.banner-info');
  assert.ok(banner.textContent.includes('Tekrar zamanı'));
  assert.ok(banner.textContent.includes('2 ülke, 0 çift, 1 ipucu'));
  t.byText('.btn', 'Tekrar dersi').click();
  assert.equal(t.api.debug().state.lesson.meta.kind, 'review');
  assert.ok(t.api.debug().state.lesson.queue.length >= 3);
  t.finishLesson();
  assert.ok(t.$('.tr-summary').textContent.includes('Ders geçildi'));
  assert.equal(t.saved().reviews, 1);
});

test('eğitim: tekrar kuyruğu — içerik yetersizse ders açılmaz ve nedeni söylenir', () => {
  const now = Date.now();
  const t = trainerOpen({
    trainer: { traits: { yazi: { strength: 0.3, dueAt: now - 1, lastAt: now - 9 * 3600000, seen: 2, correct: 1, wrong: 1 } } },
  });
  assert.ok(t.$('.banner-info').textContent.includes('0 ülke, 0 çift, 1 ipucu'));
  t.byText('.btn', 'Tekrar dersi').click();
  assert.equal(t.api.debug().state.view, 'home');
  assert.ok(t.$('.banner-warn').textContent.includes('yeterli içerik yok'));
});

test('eğitim: dersten çıkış iki adımda onaylanır', () => {
  const t = trainerOpen();
  t.$('.tr-lesson[data-lesson="temeller:trafik"]').click();
  t.byText('.tr-lesson-head .btn', 'Çık').click();
  assert.equal(t.api.debug().state.view, 'lesson');
  t.byText('.tr-lesson-head .btn', 'Bırakmayı onayla').click();
  assert.equal(t.api.debug().state.view, 'home');
  assert.equal(t.$('.tr-lesson-head'), null);
});

test('eleme masası: ipucu seçimi tabloyu günceller; satır ayrıntısında şema ve gerekçe izi', () => {
  const { doc, $$, $, byText } = open();
  assert.equal($$('.elim-table').length, 0, 'ipucu yokken tablo görünmemeli');
  byText('.trait-row[data-trait="arka_zemin"] .chip', 'sarı').click();
  assert.equal($$('.elim-table tbody tr.row').length, 50);
  const stats = $$('.face-masa .stat').map((el) => el.textContent);
  const aday = Number(stats[0].replace(/\D/g, ''));
  const elenen = Number(stats[1].replace(/\D/g, ''));
  assert.equal(aday + elenen, 50);
  assert.ok(aday > 0 && elenen > 0);
  const gb = $('.elim-table tr.row[data-cc="GB"]');
  assert.ok(gb, 'Birleşik Krallık satırı yok');
  assert.ok(!gb.classList.contains('is-eliminated'));
  gb.querySelector('.row-toggle').click();
  assert.equal($$('.detail-row .plate-svg').length, 2);
  assert.ok($('.detail-trace ol li').textContent.includes('destekler'));
  // Aynı değere ikinci kez tıklamak ipucunu kaldırır.
  byText('.trait-row[data-trait="arka_zemin"] .chip', 'sarı').click();
  assert.equal($$('.elim-table').length, 0);
});

test('eleme masası: çelişki uyarısı ve sonraki ipucu önerisi', () => {
  const { $$, $, byText } = open();
  byText('.trait-row[data-trait="arka_zemin"] .chip', 'sarı').click();
  byText('.trait-row[data-trait="kod"] .chip', 'D').click();
  const warn = $('.banner-warn');
  assert.ok(warn, 'çelişki uyarısı yok');
  assert.equal(warn.getAttribute('role'), 'alert');
  assert.ok(warn.textContent.includes('D'));
  // Uyarıdaki kaldır düğmesi çelişkiyi çözer.
  warn.querySelector('.pill-x').click();
  assert.equal($('.banner-warn'), null);
  assert.ok($('.suggest'), 'sonraki ipucu önerisi yok');
  const chip = $('.suggest .chip');
  chip.click();
  assert.ok($$('.pills .pill').length >= 2);
});

test('eleme masası: örnek vaka ve kendini dene (doğrulama)', () => {
  const { $$, $, byText } = open();
  byText('.btn', 'Örnek vaka yükle').click();
  assert.ok($('.banner-info').textContent.includes('Hedef ülke gizli'));
  assert.ok($$('.pills .pill').length >= 2);
  byText('.btn', 'Hedefi aç').click();
  assert.ok($('.banner-info').textContent.includes('Hedef ülke:'));
  byText('.btn', 'Kendini dene').click();
  assert.equal($$('.verify-table tbody tr').length, 50);
  const first = $('.verify-table tbody tr');
  first.querySelectorAll('.mark-btn')[2].click();
  const check = byText('.btn', 'Kontrol et');
  assert.equal(check.disabled, false);
  check.click();
  assert.ok($('.verify-table .judge'), 'puanlama yok');
  assert.ok(byText('.banner-info', 'Sonuç'), 'sonuç özeti yok');
});

test('rehber: ipucu kartları, değer -> ülke tablosu ve ülke profili', () => {
  const { $$, $, byText } = open();
  byText('.tab', 'Rehber').click();
  assert.equal($$('.trait-card').length, 16);
  assert.ok($('.trait-card[data-trait="bolge_kodu"]'), 'bölge kodu ipucu rehberde yok');
  assert.ok($('.policy').textContent.includes('asla'));
  byText('.trait-card[data-trait="arka_zemin"] .btn', 'Ülkeleri gizle').click();
  assert.equal($$('.trait-card[data-trait="arka_zemin"] .trait-table').length, 0);
  byText('.trait-card[data-trait="arka_zemin"] .btn', 'Ülkeleri göster').click();
  const rows = $$('.trait-card[data-trait="arka_zemin"] .trait-table tbody tr');
  assert.ok(rows.length >= 3);
  const yellow = rows.find((r) => r.textContent.includes('sarı'));
  assert.ok(yellow.textContent.includes('Birleşik Krallık'));
  byText('.subtab', 'Ülkeler').click();
  assert.equal($$('.list-item').length, 90);
  const search = $('.search');
  search.value = 'Türkiye';
  search.dispatchEvent(new search.ownerDocument.defaultView.Event('input', { bubbles: true }));
  assert.equal($$('.list-item').length, 1);
  $$('.list-item')[0].click();
  const detail = $('.country-detail');
  assert.ok(detail.textContent.includes('TR'));
  assert.equal($$('.plate-svg', detail).length, 2);
  assert.ok($$('.evidence-card .diagram-svg', detail).length >= 1, 'gözlem şeması görünmüyor');
  assert.ok($$('.source-list a', detail).length >= 1);
  assert.ok($$('.pair-list li', detail).length >= 1, 'karıştırılabilir ülke listesi yok');
  // İkinci kaynak grubu: Litvanya profilinde resmî kaynak rozeti ve doğrulama notu görünür.
  const search2 = $('.search'); // arayüz yeniden çizildiği için giriş alanı yeniden seçilir
  search2.value = 'Litvanya';
  search2.dispatchEvent(new search2.ownerDocument.defaultView.Event('input', { bubbles: true }));
  assert.equal($$('.list-item').length, 1);
  $$('.list-item')[0].click();
  const lt = $('.country-detail');
  assert.ok(lt.textContent.includes('Bağımsız kaynak grubu: 3 (Vikipedi, AB mevzuatı (EUR-Lex), Regitra (Litvanya))'));
  assert.equal($$('.source-list .source-type', lt).length, 3);
  assert.ok($$('.source-list .source-type.type-official', lt).length === 1);
  assert.ok($$('.source-list .source-note', lt).length >= 1);
});

test('alıştırma: drill akışı ilerlemeyi kaydeder', () => {
  const { dom, $$, $, byText } = open();
  byText('.tab', 'Alıştırma').click();
  byText('.btn', 'Başla').click();
  assert.equal($$('.drill-card').length, 10);
  const steps = dom.window.__plaka.faces.alistirma.api.state.drill.kase.steps.length;
  assert.ok(steps >= 2 && steps <= 3, `ipucu sayısı beklenmedik: ${steps}`);
  for (let i = 0; i < steps; i += 1) {
    for (const card of $$('.drill-card')) card.querySelectorAll('.mark-btn')[0].click();
    const check = byText('.btn', 'Kontrol et');
    assert.equal(check.disabled, false, 'tüm ülkeler işaretlenince düğme açılmalı');
    check.click();
    assert.equal($$('.drill-card .judge').length, 10);
    if (i < steps - 1) byText('.btn', 'Sıradaki ipucu').click();
  }
  byText('.btn', 'Sonucu gör').click();
  assert.ok($('.summary').textContent.includes('Hedef ülke:'));
  const saved = JSON.parse(dom.window.localStorage.getItem('plaka-masasi-v1'));
  assert.equal(saved.drills.total, 1);
  assert.ok(Object.keys(saved.traits).length >= 1);
  assert.equal(Object.keys(saved.countries).length, 10);
});

test('alıştırma: ikili ayırt etme', () => {
  const { dom, $$, $, byText } = open();
  byText('.tab', 'Alıştırma').click();
  byText('.subtab', 'İkili ayırt etme').click();
  byText('.btn', 'Başla').click();
  assert.equal($$('.pair-btn').length, 2);
  assert.ok($('.pair-q').textContent.includes('Hangi ülke?'));
  $$('.pair-btn')[0].click();
  assert.ok($('.banner-info').textContent.includes('Doğru') || $('.banner-info').textContent.includes('Yanlış'));
  const saved = JSON.parse(dom.window.localStorage.getItem('plaka-masasi-v1'));
  assert.equal(saved.pairs.total, 1);
  assert.equal(Object.keys(saved.pairStats).length, 1);
});

test('ilerleme: özet, dışa aktarma metni ve sıfırlama', () => {
  const { dom, $, byText } = open();
  dom.window.localStorage.setItem('plaka-masasi-v1', JSON.stringify({
    drills: { total: 3, perfect: 2, streak: 1, best: 2, days: {} },
    traits: { arka_zemin: { seen: 3, correct: 7, missed: 2, wrong: 1 } },
    countries: { GB: { seen: 3, solved: 2, missed: 1 } },
  }));
  byText('.tab', 'İlerleme').click();
  assert.ok($('.face-ilerleme').textContent.includes('çözülen vaka'));
  assert.ok($('.bar-fill'));
  const exported = dom.window.__plaka.ctx.store.exportText();
  assert.ok(exported.includes('"total": 3'));
  dom.window.__plaka.ctx.store.reset();
  byText('.tab', 'Eleme masası').click();
  byText('.tab', 'İlerleme').click();
  assert.ok($('.face-ilerleme').textContent.includes('Henüz drill çözülmedi'));
});

test('plaka şemaları: her ülke için ön ve arka çizim üretilir, sayısal değerler geçerli', () => {
  const { dom, $$, $ } = open();
  const ctx = dom.window.__plaka.ctx;
  const bad = [];
  for (const cc of ctx.dataset.countries) {
    ctx.openCountry(cc);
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
  assert.equal($('.face-rehber').hidden, false);
});

test('eğitim: sahne dersi — öğretim şemaları, sahne kartı, kayıt gerekçesi ve kaynak', () => {
  const t = trainerOpen();
  t.$('.tr-lesson[data-lesson="sahne:levha-yazi"]').click();
  // Öğretim kartı: puanlanmaz; levha şemaları ve açıklamaları görünür.
  assert.ok(t.$('.tr-teach'));
  assert.equal(t.$('.feedback'), null);
  assert.ok(t.$$('.tr-teach .tr-scenes .scene-svg').length >= 4, 'öğretim şemaları yok');
  assert.equal(t.$$('.tr-teach .tr-scenes figcaption').length, t.$$('.tr-teach .tr-scenes .scene-svg').length);
  assert.ok(t.$$('.tr-teach .fb-sources a[href^="http"]').length >= 1, 'öğretim kaynağı yok');
  let guard = 0;
  while (t.current() && !t.current().scored && guard++ < 10) t.solve(false);
  // İlk puanlanan kart: plaka ve araç kutusu boş, tek sahne kutusu dolu.
  const card = t.current();
  assert.ok(card.variant === 'sahne' || card.variant === 'sahne-bolge', card.variant);
  assert.equal(card.plate, false);
  assert.equal(card.vehicle, false);
  assert.equal(card.scenes.length, 1);
  assert.equal(t.$$('.scene-box .plate-svg').length, 0);
  assert.equal(t.$$('.scene-box .vehicle-svg').length, 0);
  assert.equal(t.$$('.scene-box .scene-svg').length, 1);
  assert.equal(t.$('.scene-box .scene-figure figcaption'), null, 'açıklama cevaptan önce görünmemeli');
  assert.equal(t.$('.scene-box .scene-svg').getAttribute('aria-label'), card.scenes[0].box === 'yazi' ? 'Yazı örneği' : 'Levha şeması');
  assert.equal(t.$$('.tr-opt').length, card.options.length);
  assert.ok(t.$('.tr-question').textContent.includes(card.variant === 'sahne' ? 'ülkelerden hangisini destekler' : 'hangi bölgeyi destekler'));
  t.solve(false);
  // Geri bildirim: kayıt metni, uyarısı, "destekler; elemez" notu ve kaynak.
  assert.ok(t.$('.feedback.ok'));
  const fb = t.$('.fb-scene');
  assert.ok(fb, 'sahne gerekçesi yok');
  assert.equal(t.$$('.fb-scene').length, 1);
  assert.ok(fb.textContent.includes(card.scenes[0].value_tr));
  assert.ok(fb.textContent.includes('destekler; elemez'));
  assert.ok(t.$$('.fb-scene-records li').length >= 1);
  assert.ok(t.$$('.fb-scene-records li .fb-scene-id').length >= 1);
  assert.ok(t.$$('.fb-sources a[href^="http"]').length >= 1);
  assert.equal(t.$$('.scene-box .scene-figure figcaption').length, 1);
  assert.equal(t.$$('.scene-title-hidden').length, 0);
  // Yanlış cevap: doğru yanıt gösterilir, soru dersin sonunda tekrarlanır.
  t.advance();
  const before = t.api.debug().state.lesson.queue.length;
  t.solve(true);
  assert.ok(t.$('.feedback.bad').textContent.includes('Doğru yanıt'));
  assert.equal(t.api.debug().state.lesson.queue.length, before + 1);
  t.advance();
  t.finishLesson();
  assert.ok(t.$('.tr-summary').textContent.includes('Ders geçildi'));
  const saved = t.saved();
  assert.equal(saved.lessons['sahne:levha-yazi'].passed, true);
  // Ülke puanı yalnızca yanıtı ülke olan sahne kartında yazılır; bölge kartında yazılmaz.
  if (card.variant === 'sahne') assert.ok(saved.countries[card.cc], 'ülke puanı yazılmadı');
  else assert.deepEqual(saved.countries, {});
  assert.ok(Object.keys(saved.traits).some((k) => k.startsWith('sahne:')), 'sahne ailesi puanlanmadı');
  assert.equal(saved.lessons['sahne:levha-yazi'].crown, undefined, 'sahne dersi taç vermez');
  t.byText('.action-bar .btn', 'Yola dön').click();
  assert.equal(t.$('.tr-lesson[data-lesson="sahne:levha-renk"]').disabled, false);
  assert.equal(t.$('.tr-lesson[data-lesson="east-asia:nereye"]').disabled, true, 'sahne dersi küme açmamalı');
});

test('eğitim: plaka kartındaki sahne kutusu — şema, açıklama ve gerekçe; eleme tablosuna girmez', () => {
  const t = trainerOpen({ trainer: { placement: { at: Date.now(), index: 19, unitId: null } } });
  t.$('.tr-lesson[data-lesson="east-asia:tani"]').click();
  let card = null;
  let guard = 0;
  while (t.api.debug().state.view === 'lesson' && guard++ < 40) {
    card = t.current();
    if (card.scored && card.scenes && card.scenes.length) break;
    t.solve(false);
    if (t.api.debug().state.view === 'lesson') t.advance();
  }
  assert.ok(card && card.scenes && card.scenes.length, 'sahne kutulu plaka kartı bulunamadı');
  assert.ok(t.$$('.scene-box .plate-svg').length >= 1, 'plaka kutusu boş');
  assert.equal(t.$$('.scene-box .scene-svg').length, card.scenes.length);
  assert.equal(t.$('.scene-grid').classList.contains('has-scene'), true);
  assert.equal(t.$('.scene-box .scene-figure figcaption'), null);
  t.solve(false);
  assert.ok(t.$('.feedback.ok'));
  assert.equal(t.$$('.scene-box .scene-figure figcaption').length, card.scenes.length);
  assert.equal(t.$$('.fb-scene').length, card.scenes.length);
  assert.ok(t.$('.fb-scene').textContent.includes('destekler; elemez'));
  // Sahne ipucu eleme tablosunda sütun değildir: sütunlar yalnızca kartın plaka ve trafik ipuçlarıdır.
  const heads = t.$$('.fb-table thead th').map((th) => th.textContent).filter((x) => !['Aday', 'Sonuç'].includes(x));
  const labels = card.cues.map((c) => c.label_tr);
  assert.ok(heads.length >= 1 && heads.length <= card.cues.length, `${heads.length} sütun`);
  for (const head of heads) assert.ok(labels.some((l) => head.includes(l)), `beklenmeyen sütun: ${head}`);
  for (const cue of card.scenes) assert.ok(!card.cues.some((c) => c.id === cue.id || c.kind === 'sahne'), 'sahne ipucu ipucu listesinde');
});

test('eğitim: ülke kartında sahne kayıtları şemalarıyla listelenir', () => {
  const t = trainerOpen();
  const input = t.$('.tr-search-input');
  input.value = 'malezya';
  input.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  t.$('.tr-search-results .country-pill').click();
  const list = t.$('.tr-country .tr-scene-list');
  assert.ok(list, 'sahne listesi yok');
  assert.ok(t.$$('.tr-scene-list .scene-svg').length >= 2);
  assert.ok(list.textContent.includes('BERHENTI'));
  assert.ok(t.$$('.tr-scene-list .source-list a[href^="http"]').length >= 1);
  // Filipinler: direk ve yol çizgisi kayıtları da kendi kutu şemalarıyla listelenir.
  t.byText('.tr-country .btn', 'Geri').click();
  const input2 = t.$('.tr-search-input');
  input2.value = 'filipinler';
  input2.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  t.$('.tr-search-results .country-pill').click();
  assert.equal(t.$$('.tr-country .tr-scene-list .tr-scene-item').length, 2);
  assert.equal(t.$$('.tr-scene-list .scene-svg[aria-label="Direk şeması"]').length, 1);
  assert.equal(t.$$('.tr-scene-list .scene-svg[aria-label="Yol çizgisi şeması"]').length, 1);
  assert.ok(t.$('.tr-scene-list').textContent.includes('Sekizgen kesitli direk'));
  // Puanlanmayan kayıt da görünür ve puanlanan kartta kullanılmaz notuyla açıklanır.
  t.byText('.tr-country .btn', 'Geri').click();
  const input3 = t.$('.tr-search-input');
  input3.value = 'arjantin';
  input3.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  t.$('.tr-search-results .country-pill').click();
  assert.equal(t.$$('.tr-country .tr-scene-list .tr-scene-item').length, 4);
  assert.ok(t.$$('.tr-scene-item').some((el) => el.textContent.includes('puanlanan kartta kullanılmaz')));
});
