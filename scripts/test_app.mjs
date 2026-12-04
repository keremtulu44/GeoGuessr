// Mantık ve veri testleri (tarayıcı gerekmez).
// Çalıştır: npm test

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadRaw } from './app_data.mjs';

import { createDataset } from '../app/src/js/data.js';
import { deriveMatrix, getCell } from '../app/src/js/traits.js';
import { evaluate, evaluateCountry, judgeMark, verdictFor } from '../app/src/js/engine.js';
import { buildCase, mulberry32 } from '../app/src/js/drill-core.js';
import { describePlate } from '../app/src/js/plate-model.js';

// Uygulamanın derlediği veri yükünün aynısı (betikler ve şemalar dahil).
const raw = loadRaw();
const dataset = createDataset(raw);
const matrix = deriveMatrix(dataset);
const P = dataset.profiles;
const CORE = 'AR AT AU BE BO BR CA CH CL CO CZ DE DK EC ES FI FR GB GR GT HU ID IE IN IT JP KE KH KR LK MN MX MY NL NO NZ PE PH PL PT RO RU SE TH TR TW UA US UY ZA'.split(
  ' ',
);
const out = (cc, trait, value) => verdictFor(getCell(matrix, cc, trait, value)).outcome;

test('veri: 50 ülkelik çekirdek set eksiksiz', () => {
  for (const cc of CORE) assert.ok(P[cc], `${cc} profili yok`);
  assert.equal(Object.values(P).filter((p) => p.set === 'core').length, 50);
  assert.ok(Object.values(P).filter((p) => p.set === 'expansion').length >= 2);
});

test('veri: kaynak ve kanıt başvuruları geçerli', () => {
  for (const [cc, p] of Object.entries(P)) {
    assert.ok(p.sources.length, `${cc} kaynağı yok`);
    for (const s of p.sources) assert.ok(dataset.sources.has(s), `${cc}: kaynak yok ${s}`);
    const ids = [...(p.evidence || [])];
    for (const s of p.special || []) ids.push(...(s.evidence || []));
    for (const l of p.legacy || []) ids.push(...(l.evidence || []));
    for (const id of ids) {
      const o = dataset.observations.get(id);
      assert.ok(o, `${cc}: gözlem yok ${id}`);
      assert.equal(o.country_code, cc, `${id} farklı ülkeye ait`);
    }
  }
});

test('veri: durum, renk ve güven değerleri sözlükte', () => {
  const statuses = new Set(['always', 'usually', 'sometimes', 'rare']);
  const certs = new Set(['yüksek', 'orta', 'düşük']);
  const colours = new Set(Object.keys(dataset.traits.colours));
  const check = (cc, e, where) => {
    assert.ok(statuses.has(e.status), `${cc} ${where}: durum ${e.status}`);
    if (e.bg) assert.ok(colours.has(e.bg), `${cc} ${where}: renk ${e.bg}`);
    if (e.fg) assert.ok(colours.has(e.fg), `${cc} ${where}: renk ${e.fg}`);
  };
  for (const [cc, p] of Object.entries(P)) {
    assert.ok(certs.has(p.certainty), `${cc}: güven`);
    for (const f of ['private', 'band', 'shape', 'country_label', 'region_label', 'emblem']) {
      assert.ok(certs.has(p[f].certainty), `${cc}.${f}: güven eksik`);
    }
    for (const e of [...p.private.front, ...p.private.rear]) check(cc, e, 'private');
    for (const e of p.special) check(cc, e, 'special');
    for (const e of p.legacy) check(cc, e, 'legacy');
    // Kaynağı yetersiz profiller (ör. Kuzey Kore) boş bırakılabilir; diğerleri dolu olmalı.
    if (p.private.exhaustive) {
      assert.ok(p.private.front.length && p.private.rear.length, `${cc}: özel araç rengi yok`);
    }
  }
});

test('veri: genişletme kümesi, eksik kümesi ve kalıcı kaynaklar', () => {
  const sets = {};
  for (const p of Object.values(P)) sets[p.set] = (sets[p.set] || 0) + 1;
  assert.equal(sets.core, 50);
  assert.ok(sets.expansion >= 30, `genişletme kümesi ${sets.expansion}`);
  assert.ok(sets.eksik >= 1);
  for (const cc of ['KP', 'JM', 'BB', 'MU']) assert.ok(!matrix.active.includes(cc), `${cc} aday listesine katılmamalı`);
  for (const [cc, p] of Object.entries(P)) {
    for (const s of dataset.sourceList(p.sources)) {
      if (s.independent_source_group === 'wikipedia') assert.match(s.url, /oldid=\d+$/, `${cc}: kalıcı sürüm bağlantısı değil`);
      else assert.match(s.url, /^https?:\/\/\S+$/, `${cc}: kaynak bağlantısı`);
    }
  }
});

test('veri: ikinci bağımsız kaynak grubu', () => {
  const groups = (p) => new Set(dataset.sourceList(p.sources).map((s) => s.independent_source_group));
  const two = Object.entries(P).filter(([, p]) => groups(p).size >= 2).map(([cc]) => cc);
  assert.ok(two.length >= 35, `iki kaynak grubu olan ülke sayısı ${two.length}`);
  for (const cc of ['LT', 'HK', 'GB', 'ES', 'FR', 'JP', 'IN', 'AU', 'TR', 'CO', 'NZ', 'DE', 'PL']) {
    assert.ok(two.includes(cc), `${cc}: ikinci kaynak grubu yok`);
  }
  const fronts = new Set(['always', 'usually', 'sometimes', 'unknown']);
  for (const [cc, p] of Object.entries(P)) {
    assert.ok(fronts.has(p.front_required), `${cc}: ön plaka durumu ${p.front_required}`);
    const notes = p.source_notes || {};
    for (const id of Object.keys(notes)) assert.ok(p.sources.includes(id), `${cc}: notu olan kaynak profilde yok ${id}`);
    for (const s of dataset.sourceList(p.sources)) {
      if (s.independent_source_group !== 'wikipedia') assert.ok(notes[s.id], `${cc}: ${s.id} için doğrulama notu yok`);
    }
  }
  // Resmî kaynakların düzelttiği alanlar.
  assert.deepEqual(P.ES.shape.dims.rear, [520, 110]);
  assert.deepEqual(P.TR.shape.dims.front, [520, 110]);
  assert.deepEqual(P.LT.shape.dims.front, [520, 110]);
  assert.equal(P.AU.front_required, 'usually');
  assert.equal(P.NZ.front_required, 'always');
  assert.equal(P.FR.band.status, 'always');
});

test('matris: genişletme ülkelerinden örnekler', () => {
  assert.equal(out('LU', 'arka_zemin', 'sarı'), 'destek');
  assert.equal(out('IL', 'arka_zemin', 'sarı'), 'destek');
  assert.equal(out('IS', 'arka_yazi', 'mavi'), 'destek');
  assert.equal(out('DZ', 'arka_zemin', 'sarı'), 'destek');
  assert.equal(out('DZ', 'on_zemin', 'sarı'), 'elenir');
  assert.equal(out('PE', 'ulke_adi', 'var'), 'destek');
  assert.equal(out('IL', 'yazi', 'ibrani'), 'destek');
  assert.equal(out('DE', 'yazi', 'ibrani'), 'elenir');
  // Kaynak metni renk vermeyen ülke elenmez.
  assert.equal(out('CH', 'arka_zemin', 'siyah'), 'bilinmiyor');
  // Avustralya'da ön plaka zorunluluğu yalnız NSW resmî kaynağıyla doğrulandı: elenmez, doğrulanmalı işaretlenir.
  assert.equal(out('AU', 'on_plaka_yok', 'evet'), 'şüpheli');
});

test('matris: ülke kodu ipucu', () => {
  assert.equal(out('DE', 'kod', 'D'), 'destek');
  assert.equal(out('PL', 'kod', 'D'), 'elenir');
  assert.equal(out('JP', 'kod', 'D'), 'elenir');
  assert.equal(out('JP', 'kod', 'yok'), 'destek');
  assert.equal(out('DK', 'kod', 'DK'), 'olası');
  assert.equal(out('KR', 'kod', 'KOR'), 'olası');
  assert.equal(out('KR', 'kod', 'yok'), 'olası');
  assert.equal(out('MN', 'kod', 'MNG'), 'destek');
  assert.equal(out('MN', 'kod', 'yok'), 'şüpheli');
  assert.equal(out('AR', 'kod', 'yok'), 'destek');
  assert.equal(out('UG', 'kod', 'D'), 'bilinmiyor');
});

test('matris: bölge kodu ipucu', () => {
  assert.equal(out('DE', 'bolge_kodu', 'seride'), 'destek');
  // Orta güvenli "asla" hücresi eleymez, doğrulanmalı olarak işaretler.
  assert.equal(out('DE', 'bolge_kodu', 'yok'), 'şüpheli');
  assert.equal(out('SI', 'bolge_kodu', 'etiket'), 'destek');
  assert.equal(out('SI', 'bolge_kodu', 'seride'), 'elenir');
  assert.equal(out('ME', 'bolge_kodu', 'seride'), 'destek');
  assert.equal(out('RU', 'bolge_kodu', 'etiket'), 'destek');
  assert.equal(out('LT', 'bolge_kodu', 'yok'), 'destek');
  assert.equal(out('LT', 'bolge_kodu', 'seride'), 'elenir');
  // İspanya ve Arnavutluk: güncel plakada kod yok, eski plakalarda var.
  assert.equal(out('ES', 'bolge_kodu', 'yok'), 'destek');
  assert.equal(out('ES', 'bolge_kodu', 'seride'), 'olası');
  assert.equal(out('AL', 'bolge_kodu', 'seride'), 'olası');
  assert.equal(out('TZ', 'bolge_kodu', 'seride'), 'bilinmiyor');
});

test('veri: seri biçimi ve bölge kodu alanları', () => {
  const known = Object.values(P).filter((p) => p.serial_format).length;
  assert.ok(known >= 85, `seri biçimi bilinen ülke sayısı ${known}`);
  const rc = new Set(['yok', 'seride', 'etiket', 'bilinmiyor']);
  for (const [cc, p] of Object.entries(P)) {
    assert.ok(rc.has(p.region_code), `${cc}: bölge kodu ${p.region_code}`);
    assert.ok(['yüksek', 'orta', 'düşük'].includes(p.region_code_certainty), `${cc}: bölge kodu güveni`);
  }
});

test('matris: bilinen renk ve şerit hücreleri', () => {
  assert.equal(out('NL', 'arka_zemin', 'sarı'), 'destek');
  assert.equal(out('GB', 'arka_zemin', 'sarı'), 'destek');
  assert.equal(out('GB', 'on_zemin', 'beyaz'), 'destek');
  assert.equal(out('GB', 'on_arka_farkli', 'evet'), 'destek');
  assert.equal(out('GB', 'on_arka_farkli', 'hayır'), 'elenir');
  assert.equal(out('DE', 'serit', 'ab'), 'destek');
  assert.equal(out('TR', 'serit', 'ab'), 'elenir');
  assert.equal(out('TR', 'serit', 'ulke_kodu'), 'destek');
  assert.equal(out('AR', 'ust_bant', 'mercosur'), 'destek');
  assert.equal(out('DE', 'ust_bant', 'mercosur'), 'elenir');
  assert.equal(out('BE', 'arka_yazi', 'kırmızı'), 'destek');
  assert.equal(out('KR', 'yazi', 'hangul'), 'destek');
  assert.equal(out('KR', 'yazi', 'latin'), 'elenir');
  assert.equal(out('RU', 'yazi', 'latin'), 'olası');
  assert.equal(out('US', 'arka_zemin', 'sarı'), 'bilinmiyor');
  assert.equal(out('JP', 'arka_zemin', 'sarı'), 'çelişki');
  assert.equal(out('DK', 'arka_zemin', 'sarı'), 'çelişki');
});

test('matris: her ülke için her ipucu tanımlı', () => {
  for (const cc of matrix.countries) {
    for (const trait of dataset.traits.traits) {
      const t = matrix.cells[cc][trait.id];
      assert.ok(t, `${cc}.${trait.id} yok`);
      for (const v of trait.values) {
        assert.ok(t[v], `${cc}.${trait.id}=${v} yok`);
        assert.ok(['always', 'usually', 'sometimes', 'rare', 'never', 'unknown'].includes(t[v].status));
      }
    }
  }
});

test('motor: sarı arka zemin adayları', () => {
  const r = evaluate(matrix, [{ trait: 'arka_zemin', value: 'sarı' }]);
  const cands = r.candidates.map((x) => x.cc).sort();
  for (const cc of ['GB', 'HK', 'LK', 'KE', 'NL', 'CO']) assert.ok(cands.includes(cc), `${cc} aday olmalı`);
  for (const cc of ['DE', 'TR', 'BR']) assert.ok(!cands.includes(cc), `${cc} aday olmamalı`);
  // ABD elenmez: ulusal bir renk yoktur, eyalet plakaları arasında sarı zemin de vardır.
  assert.ok(cands.includes('US'));
  assert.equal(r.rows.find((x) => x.cc === 'US').quality, 'orta');
  // Japonya ve Danimarka elenmez: sarı zemin kei / ticari araç bağlamında görülür.
  // Fransa da elenmez: 1993–2007 plakalı eski araçların arkası sarıdır (nadir).
  for (const cc of ['JP', 'DK', 'FR']) {
    assert.ok(cands.includes(cc), `${cc} çelişkiyle kalmalı`);
    assert.equal(r.rows.find((x) => x.cc === cc).quality, 'zayıf');
  }
  assert.ok(!cands.includes('KP'), 'verisi eksik ülke aday listesine katılmaz');
  assert.ok(r.eliminated.length > 30);
  // Aynı ipucu birden fazla kesin aday bırakır: Hollanda ve Kolombiya'da arka zemin de sarıdır.
  assert.ok(r.compatible.length >= 5);
});

test('motor: ipuçları birleştikçe aday daralır', () => {
  const step1 = evaluate(matrix, [{ trait: 'arka_zemin', value: 'sarı' }], { countries: CORE });
  const step2 = evaluate(matrix, [
    { trait: 'arka_zemin', value: 'sarı' },
    { trait: 'on_zemin', value: 'beyaz' },
  ], { countries: CORE });
  const step3 = evaluate(matrix, [
    { trait: 'arka_zemin', value: 'sarı' },
    { trait: 'on_zemin', value: 'beyaz' },
    { trait: 'serit', value: 'yok' },
  ], { countries: CORE });
  assert.ok(step2.candidates.length < step1.candidates.length);
  assert.ok(step3.candidates.length <= step2.candidates.length);
  const c3 = step3.candidates.map((x) => x.cc);
  assert.ok(c3.includes('GB') && c3.includes('LK'));
  assert.ok(!c3.includes('NL'), 'Hollanda ön plakası sarıdır');
  assert.ok(!c3.includes('CO'), 'Kolombiya ön plakası sarıdır');
  assert.equal(step3.contradiction.length, 0);
});

test('motor: çelişen gözlemler bildirilir', () => {
  const r = evaluate(matrix, [
    { trait: 'arka_zemin', value: 'sarı' },
    { trait: 'ulke_adi', value: 'var' },
  ], { countries: CORE });
  // Sarı arka zemin + ülke adı: çekirdek sette Kenya (yeni seride KENYA yazısı) ve Sri Lanka kalır.
  // Sri Lanka'nın ülke adı verisi "bilinmiyor" olduğu için elenmez ve çelişki bildirilmez.
  assert.deepEqual(r.compatible.map((x) => x.cc), ['KE', 'LK']);
  assert.equal(r.contradiction.length, 0);
  assert.equal(out('LK', 'ulke_adi', 'var'), 'bilinmiyor');
  // Sarı arka zemin + Hangul: Güney Kore elenmez, çünkü ticari araç plakaları sarıdır.
  const kr = evaluate(matrix, [
    { trait: 'arka_zemin', value: 'sarı' },
    { trait: 'yazi', value: 'hangul' },
  ], { countries: CORE });
  const krRow = kr.rows.find((x) => x.cc === 'KR');
  assert.equal(krRow.eliminated, false);
  assert.equal(krRow.quality, 'zayıf');
  assert.ok(!kr.compatible.some((x) => x.cc === 'KR'));
  // Sarı arka zemin + Latin: Güney Kore bu kez elenir, çünkü Latin harfi yüksek güvenle "asla".
  const latin = evaluate(matrix, [
    { trait: 'arka_zemin', value: 'sarı' },
    { trait: 'yazi', value: 'latin' },
  ], { countries: CORE });
  assert.ok(latin.eliminated.some((x) => x.cc === 'KR'));
});

test('motor: sonraki ipucu önerisi ayırt edici', () => {
  const r = evaluate(matrix, [{ trait: 'arka_zemin', value: 'sarı' }], { countries: CORE });
  assert.ok(r.suggestions.length > 0);
  for (const s of r.suggestions) {
    assert.ok(s.power >= 1);
    assert.notEqual(s.trait, 'arka_zemin');
  }
});

test('motor: işaret değerlendirme', () => {
  assert.equal(judgeMark('elenir', 'elenir'), 'doğru');
  assert.equal(judgeMark('elenir', 'kalır'), 'kaçırıldı');
  assert.equal(judgeMark('destek', 'elenir'), 'hatalı');
  assert.equal(judgeMark('çelişki', 'elenir'), 'hatalı');
  assert.equal(judgeMark('çelişki', 'şüpheli'), 'doğru');
  assert.equal(judgeMark('şüpheli', 'kalır'), 'kabul');
  assert.equal(judgeMark('bilinmiyor', 'kalır'), 'doğru');
});

test('drill: vaka üretimi tutarlı', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rng = mulberry32(seed);
    const c = buildCase(matrix, dataset, rng, { set: 'core' });
    assert.ok(c.grid.includes(c.target), `tohum ${seed}: hedef ızgarada yok`);
    assert.ok(c.clues.length >= 1 && c.clues.length <= 3, `tohum ${seed}: ipucu sayısı ${c.clues.length}`);
    assert.ok(c.survivors.includes(c.target), `tohum ${seed}: hedef son adaylar arasında yok`);
    for (const step of c.steps) {
      for (const cc of c.grid) assert.ok(step.rows[cc], `tohum ${seed}: ${cc} satırı yok`);
    }
    const last = c.steps[c.steps.length - 1];
    const eliminated = c.grid.filter((cc) => evaluateCountry(matrix, cc, last.observations).eliminated);
    assert.deepEqual(eliminated.sort(), c.grid.filter((cc) => !c.survivors.includes(cc)).sort());
  }
});

test('drill: iki ipucuyla aday kalmıyorsa daha az ipucu kullanılır', () => {
  const c = buildCase(matrix, dataset, mulberry32(7), { set: 'core', target: 'KH' });
  assert.equal(c.target, 'KH');
  assert.ok(c.survivors.length >= 2 || c.clues.length === 1);
});

test('plaka modeli: şerit, bant ve biçim', () => {
  const gb = describePlate(P.GB, 'arka');
  assert.equal(gb.bg, 'sarı');
  assert.equal(gb.shape, 'uzun');
  const de = describePlate(P.DE, 'arka');
  assert.equal(de.band.kind, 'ab');
  assert.equal(de.band.code, 'D');
  const ar = describePlate(P.AR, 'arka');
  assert.equal(ar.topBand.text, 'ARGENTINA');
  const jp = describePlate(P.JP, 'arka');
  assert.equal(jp.shape, 'kısa');
  assert.equal(jp.twoLine, true);
  // Yan kod + arma (Slovenya), seri içi arma (Karadağ), etiketli bayrak (Kenya), köşe bayrağı (Peru).
  const si = describePlate(P.SI, 'arka');
  assert.equal(si.sideCode.text, 'LJ');
  assert.deepEqual(si.emblem.places, ['sol']);
  const me = describePlate(P.ME, 'arka');
  assert.equal(me.serialSplit, 2);
  assert.deepEqual(me.emblem.places, ['orta']);
  const ke = describePlate(P.KE, 'arka');
  assert.equal(ke.emblem.label, 'KENYA');
  const pe = describePlate(P.PE, 'arka');
  assert.deepEqual(pe.emblem.places, ['ust_sol']);
});

test('plaka modeli: kurgusal seri belgelenmiş biçime uyar', () => {
  const norm = (s) => [...s].map((ch) => (/\d/.test(ch) ? 'D' : /[A-Za-z\u0400-\u04FF]/.test(ch) ? 'L' : '')).join('');
  for (const cc of matrix.active) {
    const p = P[cc];
    const m = describePlate(p, 'arka');
    if (!p.serial_format) {
      assert.equal(m.serial, 'ABC 123', `${cc}: biçimi doğrulanmamış ülke`);
      continue;
    }
    assert.equal(norm(m.serial), norm(p.serial_format), `${cc}: ${m.serial} ≠ ${p.serial_format}`);
    if (m.serialSplit != null) {
      assert.ok(m.serialSplit > 0 && m.serialSplit < m.serial.length, `${cc}: arma konumu`);
      assert.match(p.serial_format[m.serialSplit - 1], /[A-Za-z\u0400-\u04FF]/, `${cc}: arma harften sonra gelmeli`);
    }
  }
});
