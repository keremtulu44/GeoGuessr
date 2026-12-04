// Arayüz testleri: derlenen tek dosyalık HTML'i jsdom içinde açar ve gerçek tıklamalarla dener.
// Çalıştır: npm run test:ui

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { JSDOM } from 'jsdom';

import { build } from './build_app.mjs';

const info = await build();
const html = readFileSync(info.out, 'utf8');

function open() {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://example.test/plaka.html?tohum=7',
    pretendToBeVisual: true,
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

test('kabuk: dört sekme, kapsam notu ve görünüm seçici', () => {
  const { $$, $, byText } = open();
  assert.equal($('.fatal'), null);
  assert.equal($$('.tab').length, 4);
  assert.equal($$('.face').length, 4);
  assert.ok($('.app-foot').textContent.includes('86 ülke'));
  assert.equal($('.face-masa').hidden, false);
  assert.equal($('.face-rehber').hidden, true);
  byText('.tab', 'Rehber').click();
  assert.equal($('.face-rehber').hidden, false);
  assert.equal($('.face-masa').hidden, true);
});

test('eleme masası: ipucu seçimi tabloyu günceller; satır ayrıntısında şema ve gerekçe izi', () => {
  const { doc, $$, $, byText } = open();
  assert.equal($$('.elim-table').length, 0, 'ipucu yokken tablo görünmemeli');
  byText('.trait-row[data-trait="arka_zemin"] .chip', 'sarı').click();
  assert.equal($$('.elim-table tbody tr.row').length, 50);
  const stats = $$('.stat').map((el) => el.textContent);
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
