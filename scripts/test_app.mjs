// Mantık ve veri testleri (tarayıcı gerekmez).
// Çalıştır: npm test

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { loadRaw } from './app_data.mjs';

import { createDataset } from '../app/src/js/data.js';
import { deriveMatrix, getCell } from '../app/src/js/traits.js';
import { evaluate, evaluateCountry, judgeMark, verdictFor } from '../app/src/js/engine.js';
import { buildCase, mulberry32 } from '../app/src/js/drill-core.js';
import { describePlate, plateVariants, profileHasColours } from '../app/src/js/plate-model.js';
import { createTrainerEnv } from '../app/src/js/trainer/env.js';
import {
  generateLesson, generateWeakLesson, generateReviewLesson, checkCard, solveCard,
} from '../app/src/js/trainer/generate.js';
import {
  DUO_CHAPTERS, generateDuoLesson, generateCountryDuoLesson,
} from '../app/src/js/trainer/duo-path.js';
import { cueOutcome, targetCues, visualScript } from '../app/src/js/trainer/cues.js';
import { sceneCue, sceneOutcome } from '../app/src/js/trainer/scene.js';
import { SCENE_DRAW_KINDS, SCENE_COLOURS } from '../app/src/js/trainer/scene-draw.js';
import * as trainer from '../app/src/js/trainer/progress.js';
import { createPlacement, PLACEMENT_TOTAL, smoothedMiss } from '../app/src/js/trainer/placement.js';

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

test('plaka varyantları: bağlam rengi, nadirlik, bant ve yumuşak ipucu kuralları', () => {
  const variants = (cc) => plateVariants(P[cc]);
  const huCommercial = variants('HU').find((v) => v.group === 'ticari');
  assert.ok(huCommercial);
  assert.equal(profileHasColours(P.HU, 'arka', huCommercial.bg, huCommercial.fg), true);
  const frLegacy = variants('FR').find((v) => v.kind === 'legacy' && v.band === 'yok');
  assert.ok(frLegacy);
  assert.equal(describePlate(P.FR, 'arka', frLegacy).band.kind, 'yok');
  const ilForeign = variants('IL').find((v) => v.band === 'yok');
  assert.ok(ilForeign);
  assert.equal(describePlate(P.IL, 'arka', ilForeign).band.kind, 'yok');
  const visible = env.allVariants().filter((v) => v.scored && env.variantVisible(v));
  assert.equal(visible.length, 42);
  for (const key of ['ticari', 'eski', 'ozel']) {
    const g = generateLesson(env, `varyant:varyant-${key}`, 7);
    assert.equal(g.cards.length, 6);
    assert.equal(g.scored, 6);
    for (const c of g.cards) {
      assert.ok(c.plateVariant, `${key}: varyant eksik`);
      assert.ok(c.cues.some((cue) => cue.soft), `${key}: yumuşak renk ipucu yok`);
      assert.ok(c.cues.filter((cue) => cue.soft).every((cue) => !cueOutcome(env, c.cc, cue).includes('elenir')));
      assert.deepEqual(checkCard(env, c), []);
    }
  }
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

// ---------- eğitim (trainer) ----------

const env = createTrainerEnv(raw, dataset, matrix, raw.lookalikes);
const T0 = Date.UTC(2026, 11, 4, 12);

test('eğitim: yol 29 birim ve 174 ders içerir; çekirdek ve genişletme kümeleri kapsanır', () => {
  assert.equal(env.units.length, 29);
  assert.equal(env.lessonById.size, 174);
  assert.equal(env.units[0].kind, 'temeller');
  // Sahne birimi (levha ve yazı, direk, yol çizgisi) Temeller'den sonra gelir; kümelerin açılmasını geciktirmez.
  assert.equal(env.units[1].kind, 'sahne');
  assert.equal(env.units[1].lessons.length, 10);
  assert.equal(env.units.filter((u) => u.kind === 'cluster' && u.set === 'core').length, 17);
  assert.equal(env.units.filter((u) => u.kind === 'cluster' && u.set === 'expansion').length, 9);
  assert.equal(env.units.filter((u) => u.kind === 'varyant').length, 1);
  assert.equal(env.units.reduce((n, u) => n + u.lessons.length, 0), 174);
  assert.equal(env.core.length, 50);
  assert.equal(env.expansion.length, 36);
  const coreInUnits = new Set(env.units.filter((u) => u.kind === 'cluster' && u.set === 'core').flatMap((u) => u.countries));
  const expansionInUnits = new Set(env.units.filter((u) => u.kind === 'cluster' && u.set === 'expansion').flatMap((u) => u.countries));
  assert.equal(coreInUnits.size, 50);
  assert.equal(expansionInUnits.size, 36);
  assert.equal(env.units.find((u) => u.kind === 'varyant').index, 19);
  // Trafik yönü: 12 ülke soldan, 38 ülke sağdan.
  const left = env.core.filter((cc) => env.traffic.get(cc).side === 'sol').sort();
  assert.deepEqual(left, 'AU GB ID IE IN JP KE LK MY NZ TH ZA'.split(' '));
  const activeLeft = env.active.filter((cc) => env.traffic.get(cc)?.side === 'sol');
  assert.equal(activeLeft.length, 22);
  assert.equal(env.active.filter((cc) => env.traffic.get(cc)?.side === 'sag').length, 64);
  for (const cc of env.active) assert.ok(env.traffic.get(cc)?.source_ids.length >= 1, `${cc}: trafik kaynağı yok`);
});

test('eğitim: bütün dersler tek doğru yanıtlı ve kaynak bağlantılı kart üretir', () => {
  const problems = [];
  let cards = 0;
  let scored = 0;
  for (const unit of env.units) {
    for (const lesson of unit.lessons) {
      for (const seed of [1, 2, 3]) {
        const gen = generateLesson(env, lesson.id, seed);
        if (gen.scored !== lesson.count) problems.push(`${lesson.id}: puanlanan ${gen.scored} ≠ ${lesson.count}`);
        for (const card of gen.cards) {
          cards += 1;
          if (card.scored) scored += 1;
          for (const p of checkCard(env, card)) problems.push(`${lesson.id}#${seed} ${card.type}/${card.variant}: ${p}`);
          for (const s of card.sources || []) {
            if (!/^https?:\/\/\S+$/.test(s.url || '')) problems.push(`${lesson.id}#${seed}: kaynak bağlantısı ${s.url}`);
          }
        }
      }
    }
  }
  for (const cc of env.core) {
    for (const seed of [1, 2]) {
      const gen = generateWeakLesson(env, cc, seed);
      if (gen.cards.length !== 8) problems.push(`zayıf ${cc}: ${gen.cards.length} kart`);
      for (const card of gen.cards) for (const p of checkCard(env, card)) problems.push(`zayıf ${cc}#${seed}: ${p}`);
    }
  }
  const review = generateReviewLesson(env, { countries: ['JP', 'KR'], pairs: ['JP-KR'], traits: ['yazi'] }, 1);
  assert.ok(review && review.cards.length >= 3, 'tekrar dersi üretilemedi');
  for (const card of review.cards) for (const p of checkCard(env, card)) problems.push(`tekrar: ${p}`);
  // Tekrar kuyruğundaki sahne ailesinden sahne kartı üretilir.
  const sceneReview = generateReviewLesson(env, { countries: ['JP', 'KR'], pairs: [], traits: ['sahne:dur'] }, 1);
  assert.ok(sceneReview && sceneReview.cards.length >= 3, 'sahne tekrarlı ders üretilemedi');
  assert.equal(sceneReview.cards.filter((c) => c.variant === 'sahne').length, 1, 'sahne kartı yok');
  assert.equal(sceneReview.cards.find((c) => c.variant === 'sahne').scenes[0].familyId, 'dur');
  for (const card of sceneReview.cards) for (const p of checkCard(env, card)) problems.push(`sahne tekrar: ${p}`);
  assert.deepEqual(problems, []);
  assert.ok(cards > 2000 && scored > 2000, `${cards} kart, ${scored} puanlanan`);
});

test('eğitim: bulanıklık düzeyine göre görünen ipuçları', () => {
  const base = ['arka_zemin', 'arka_yazi', 'on_zemin', 'on_yazi', 'arka_sekil', 'on_sekil', 'on_arka_farkli', 'serit', 'ust_bant', 'arma'];
  const allowed = {
    net: new Set([...base, 'kod', 'ulke_adi', 'bolge_adi', 'yazi']),
    yari: new Set([...base, 'kod', 'ulke_adi', 'bolge_adi']),
    tam: new Set(base),
  };
  for (const cc of env.core) {
    const sides = env.sidesFor(cc);
    for (const blur of ['net', 'yari', 'tam']) {
      const cues = targetCues(env, cc, { sides, blur });
      for (const c of cues) {
        assert.ok(allowed[blur].has(c.trait), `${cc} ${blur}: ${c.trait} bu düzeyde görünmemeli`);
        assert.ok(!['bolge_kodu', 'on_plaka_yok'].includes(c.trait), `${cc}: görsel olarak seçilemeyen ipucu ${c.trait}`);
        if (blur === 'tam') assert.ok(!c.direct, `${cc} ${blur}: doğrudan okuma ${c.id}`);
      }
      const band = cues.find((c) => c.trait === 'serit');
      if (blur === 'tam' && band && band.value !== 'yok') {
        assert.equal(band.value_tr, 'mavi şerit', `${cc}: tam bulanıkta şerit`);
        assert.deepEqual(band.values, ['ab', 'ulke_kodu']);
      }
      if (blur === 'net') {
        const script = cues.find((c) => c.trait === 'yazi');
        assert.equal(script ? script.value : null, visualScript(env.plateModel(cc, 'arka')), `${cc}: yazı ipucu`);
      }
    }
    // Maskelenen ülke adı çizilmez; "ülke adı etiketi var" ipucu da kullanılmaz.
    const masked = targetCues(env, cc, { sides, blur: 'net', mask: ['kod', 'ulke_adi'] });
    assert.ok(!masked.some((c) => c.trait === 'ulke_adi'), `${cc}: maskeli kartta ülke adı ipucu kaldı`);
    assert.ok(!masked.some((c) => c.direct && c.trait === 'kod'), `${cc}: maskeli kartta ülke kodu kaldı`);
  }
});

test('eğitim: açılma kuralı ve geçme ölçütü', () => {
  const s = trainer.blankProgress();
  const L = (id) => env.lessonById.get(id);
  const st = (id) => trainer.lessonStatus(s, env, L(id));
  const pass = (id) => trainer.recordLesson(s, { lessonId: id, kind: 'unit', scored: L(id).count, firstTryCorrect: L(id).count }, T0);
  assert.equal(st('temeller:trafik'), 'open');
  assert.equal(st('temeller:yazi'), 'locked');
  assert.equal(st('east-asia:nereye'), 'locked');
  // Sahne birimi her zaman açıktır ve kapı değildir: ilk dersi açık, ötekiler sırayla açılır.
  assert.equal(st('sahne:levha-yazi'), 'open');
  assert.equal(st('sahne:levha-renk'), 'locked');
  assert.equal(st('east-asia:nereye'), 'locked', 'sahne birimi kümeleri açmaz');
  pass('varyant:varyant-ticari');
  assert.equal(st('east-asia:nereye'), 'locked', 'varyant birimi küme kapısı değildir');
  pass('sahne:levha-yazi');
  assert.equal(st('sahne:levha-renk'), 'open');
  assert.equal(st('east-asia:nereye'), 'locked');
  assert.equal(trainer.unitCrowns(s, env.unitById.get('sahne')), 1);
  pass('temeller:trafik');
  assert.equal(st('temeller:trafik'), 'passed');
  assert.equal(st('temeller:yazi'), 'open');
  assert.equal(st('east-asia:nereye'), 'open');
  assert.equal(st('east-asia:tani'), 'locked');
  assert.equal(st('se-asia:nereye'), 'locked');
  // Birim, bir önceki birimin 1. seviyesi (Tanı) geçilince açılır.
  pass('east-asia:nereye');
  assert.equal(st('east-asia:tani'), 'open');
  assert.equal(st('se-asia:nereye'), 'locked');
  pass('east-asia:tani');
  assert.equal(st('se-asia:nereye'), 'open');
  // Geçme ölçütü: round(0,7 × soru sayısı).
  assert.equal(trainer.passNeed(6), 4);
  assert.equal(trainer.passNeed(7), 5);
  assert.equal(trainer.passNeed(8), 6);
  const failed = trainer.recordLesson(s, { lessonId: 'east-asia:ayirt', kind: 'unit', scored: 7, firstTryCorrect: 4 }, T0);
  assert.equal(failed.passed, false);
  assert.equal(st('east-asia:ayirt'), 'open');
  // Seviye belirleme: yerleştirilen birimden önceki bütün dersler açılır.
  s.placement = { at: T0, index: 6, unitId: 'oceania' };
  assert.equal(st('africa:hiz'), 'open');
  assert.equal(st('oceania:nereye'), 'open');
  assert.equal(st('oceania:tani'), 'locked');
  assert.equal(st('islands-english:nereye'), 'locked');
  // Birim tacı: geçilen seviyeler (0–5); giriş dersi (seviye 0) sayılmaz.
  assert.equal(trainer.unitCrowns(s, env.unitById.get('east-asia')), 1);
  assert.equal(trainer.unitCrowns(s, env.unitById.get('temeller')), 1);
});

test('eğitim: ustalık — güç, tekrar aralığı, taç, çatlak ve XP', () => {
  const s = trainer.blankProgress();
  const ans = (cc, correct, firstTry = true, level = 1, at = T0) => trainer.recordAnswer(
    s, { cc, traits: ['yazi'], level, correct, firstTry, timed: false, inTime: true }, at,
  );
  assert.equal(ans('JP', true).xp, 10);
  assert.equal(s.countries.JP.strength, 0.55);
  assert.equal(ans('JP', true).crown, 1, 'ikinci doğru cevap seviye 1 tacını verir');
  assert.equal(s.countries.JP.strength, 0.8);
  assert.equal(ans('JP', false).xp, 0);
  assert.equal(s.countries.JP.strength, 0.45);
  const crack = ans('JP', false);
  assert.equal(s.countries.JP.strength, 0.1);
  assert.equal(crack.cracked, true, 'güç 0,35 altına düşünce taç çatlar');
  // Tekrar aralıkları: 6 saat, 1, 3, 7, 14, 30 gün.
  assert.deepEqual([0.1, 0.3, 0.5, 0.7, 0.9, 1].map((x) => trainer.intervalMs(x) / 3600000), [6, 24, 72, 168, 336, 720]);
  assert.equal(s.countries.JP.dueAt, T0 + 6 * 3600000);
  // Onarım: güç 0,6'ya çıkınca çatlak kapanır.
  ans('JP', true, false);
  assert.equal(s.countries.JP.strength, 0.35);
  assert.equal(s.countries.JP.cracked, true);
  const fixed = ans('JP', true, false);
  assert.equal(s.countries.JP.strength, 0.6);
  assert.equal(fixed.repaired, true);
  // Seviye 0 (Nereye bakmalı?) ve Temeller (seviye yok) taç vermez.
  assert.equal(ans('KR', true, true, 0).crown, null);
  assert.equal(ans('KR', true, true, null).crown, null);
  // XP: ilk denemede +10, tekrarda +5, süreli derste zamanında +5.
  assert.equal(ans('TW', true, false).xp, 5);
  const timed = trainer.recordAnswer(s, { cc: 'TW', traits: [], level: 5, correct: true, firstTry: true, timed: true, inTime: true }, T0);
  assert.equal(timed.xp, 15);
  // Ders tamamlama +15, kusursuz ders +10.
  const before = s.xp;
  const done = trainer.recordLesson(s, { lessonId: 'east-asia:tani', kind: 'unit', scored: 7, firstTryCorrect: 7 }, T0);
  assert.equal(done.passed, true);
  assert.equal(done.perfect, true);
  assert.equal(s.xp - before, 25);
  // Günlük seri: ardışık günler; araya gün girince sıfırlanır.
  const d = (day) => Date.UTC(2026, 11, day, 12);
  const s2 = trainer.blankProgress();
  trainer.addXp(s2, 10, d(4));
  trainer.addXp(s2, 10, d(4));
  trainer.addXp(s2, 10, d(5));
  assert.equal(s2.streak.count, 2);
  trainer.addXp(s2, 10, d(7));
  assert.equal(s2.streak.count, 1);
  assert.equal(s2.streak.best, 2);
  // Haftalık toplam pazartesi başlar: 4–6 Aralık aynı hafta, 7 Aralık sonraki hafta.
  assert.equal(trainer.weekXp(s2, d(5)), 30);
  assert.equal(trainer.weekXp(s2, d(7)), 10);
});

test('eğitim: puan hedefleri — ülke, çift ve eleyen ipuçları', () => {
  const trafik = generateLesson(env, 'temeller:trafik', 1).cards;
  const yon = trafik.find((c) => c.variant === 'trafik-yon');
  let t = trainer.answerTargets(env, yon);
  assert.equal(t.cc, null, 'trafik yönü kartında ülke görünmez');
  assert.deepEqual(t.traits, ['trafik_yonu']);
  const ulke = trafik.find((c) => c.variant === 'trafik-ulke');
  assert.equal(trainer.answerTargets(env, ulke).cc, ulke.cc);
  const tani = generateLesson(env, 'east-asia:tani', 1).cards.find((c) => c.type === 'tani');
  t = trainer.answerTargets(env, tani);
  assert.equal(t.cc, tani.cc);
  assert.ok(t.traits.length >= 1 && t.traits.length <= tani.cues.length);
  for (const id of t.traits) assert.ok(tani.cues.some((c) => c.id === id), `${id} kartın ipuçları arasında yok`);
  const ayirt = generateLesson(env, 'east-asia:ayirt', 1).cards.find((c) => c.type === 'ayirt');
  t = trainer.answerTargets(env, ayirt);
  assert.equal(t.cc, ayirt.cc);
  assert.equal(t.pairKey, ayirt.pairKey);
  const nereye = generateLesson(env, 'east-asia:nereye', 1).cards.find((c) => c.type === 'nereye');
  const wrong = nereye.options.find((o) => o.id !== nereye.answer).id;
  t = trainer.answerTargets(env, nereye, wrong);
  assert.equal(t.cc, nereye.cc);
  assert.ok(t.traits.includes(nereye.answer) && t.traits.includes(wrong), 'doğru ve seçilen ipucu puanlanır');
});

test('eğitim: seviye belirleme testi 24 soru, uyarlamalı ve taçsız', () => {
  assert.equal(PLACEMENT_TOTAL, 24);
  assert.equal(smoothedMiss(0, 1), 0.25);
  assert.equal(smoothedMiss(1, 1), 0.75);
  const run = (pCorrect, seed) => {
    const pl = createPlacement(env, mulberry32(seed));
    const rng = mulberry32(seed * 31 + 7);
    let n = 0;
    while (pl.state.index < pl.total) {
      const card = pl.next();
      assert.deepEqual(checkCard(env, card), []);
      assert.ok(['tani', 'ayirt', 'nereye'].includes(card.type), `tür ${card.type}`);
      pl.answer(card, rng() < pCorrect);
      n += 1;
    }
    assert.equal(pl.next(), null);
    return { ...pl.result(), n };
  };
  const all = run(1, 5);
  assert.equal(all.n, 24);
  assert.equal(all.placedUnitId, null, 'hepsi doğru: yolun sonu');
  const none = run(0, 5);
  assert.equal(none.placedUnitId, 'east-asia');
  const s = trainer.blankProgress();
  s.placement = { at: T0, index: all.placedIndex, unitId: all.placedUnitId };
  for (const unit of env.units.filter((u) => u.kind === 'cluster' && u.set === 'core')) {
    for (const lesson of unit.lessons) assert.equal(trainer.lessonStatus(s, env, lesson), 'open');
  }
  assert.equal(trainer.lessonStatus(s, env, env.unitById.get('varyant').lessons[0]), 'open');
  assert.equal(trainer.lessonStatus(s, env, env.unitById.get('varyant').lessons[1]), 'locked');
  const expansion = env.units.find((u) => u.set === 'expansion');
  assert.equal(trainer.lessonStatus(s, env, expansion.lessons[0]), 'locked');
  const finalCore = [...env.units].reverse().find((u) => u.set === 'core' && u.kind === 'cluster');
  trainer.recordLesson(s, { lessonId: finalCore.lessons[1].id, kind: 'unit', scored: 8, firstTryCorrect: 8 }, T0);
  assert.equal(trainer.lessonStatus(s, env, expansion.lessons[0]), 'open', 'son çekirdek birimin 1. seviyesi genişletmeyi açar');
  assert.equal(trainer.lessonStatus(s, env, expansion.lessons[1]), 'locked');
});

test('eğitim: tek ülke çalışması — tuzaklı, görsel ve Street View bulanık kartlar, 86 ülkede sorunsuz', () => {
  const problems = [];
  for (const cc of env.active) {
    const gen = generateWeakLesson(env, cc, 1);
    if (gen.cards.length !== 8) problems.push(`${cc}: ${gen.cards.length} kart`);
    const hasNonTargetTrap = gen.cards.some((c) => c.type === 'tuzak' && c.answer !== cc);
    if (!hasNonTargetTrap) problems.push(`${cc}: komşu tuzağı yok`);
    const hasVisualPlate = gen.cards.some((c) => c.type === 'gorsel-plaka');
    if (!hasVisualPlate) problems.push(`${cc}: görsel plaka kartı yok`);
    const hasTraffic = gen.cards.some((c) => c.type === 'ulke-trafik');
    if (!hasTraffic) problems.push(`${cc}: trafik yönü kartı yok`);
    for (const card of gen.cards) {
      for (const p of checkCard(env, card)) problems.push(`${cc} ${card.type}: ${p}`);
      if (!card.explain || !card.explain.summary_tr) problems.push(`${cc} ${card.type}: kısa özet yok`);
    }
  }
  assert.deepEqual(problems, []);
});

test('eğitim: Duolingo 4 bölüm / 16 ders ve 86 ülke 4 adımlı çalışma üretimi sorunsuz', () => {
  assert.equal(DUO_CHAPTERS.length, 4);
  const allLessons = DUO_CHAPTERS.flatMap((ch) => ch.lessons);
  assert.equal(allLessons.length, 16);
  const issues = [];
  for (const l of allLessons) {
    const gen = generateDuoLesson(env, l.id, 1);
    if (gen.cards.length < 4) issues.push(`${l.id}: ${gen.cards.length} kart`);
    for (const c of gen.cards) {
      if (c.scored && c.type !== 'eslestir' && !c.options.some((o) => (o.id ?? o.key) === c.answer)) {
        issues.push(`${l.id} ${c.type}: cevap seçeneklerde yok`);
      }
      if (c.type === 'eslestir' && (!c.pairs || c.pairs.length !== 4)) issues.push(`${l.id}: 4 çift yok`);
    }
  }
  for (const cc of env.active) {
    const fp = env.fingerprintOf(cc);
    if (!fp.yapistir_tr || !fp.plaka_ozet_tr || !fp.mimari_tr) issues.push(`fp:${cc} eksik`);
    const gen = generateCountryDuoLesson(env, cc, 1);
    const types = new Set(gen.cards.map((c) => c.type));
    for (const req of ['duo-teach-country', 'gorsel-plaka', 'eslestir', 'kombo', 'tuzak']) {
      if (!types.has(req)) issues.push(`country:${cc} eksik ${req}`);
    }
  }
  assert.deepEqual(issues, []);
});

test('eğitim: zayıf ülke listesi ve tekrar kuyruğu', () => {
  const s = trainer.blankProgress();
  assert.deepEqual(trainer.weakList(s, env, T0).map((w) => w.cc), ['JP', 'KR', 'TW']);
  for (let i = 0; i < 3; i += 1) trainer.recordAnswer(s, { cc: 'DE', traits: [], level: 1, correct: false, firstTry: true }, T0);
  trainer.recordAnswer(s, { cc: 'FR', traits: [], level: 1, correct: true, firstTry: true }, T0);
  const weak = trainer.weakList(s, env, T0);
  assert.equal(weak[0].cc, 'DE');
  assert.equal(weak[0].errorRate, 1);
  assert.equal(weak[1].cc, 'FR');
  assert.deepEqual(trainer.dueItems(s, env, T0).countries, []);
  assert.deepEqual(trainer.dueItems(s, env, T0 + 6 * 3600000 + 1).countries, ['DE']);
  assert.deepEqual(trainer.dueItems(s, env, T0 + 72 * 3600000 + 1).countries.sort(), ['DE', 'FR']);
});

// ---------- sahne ipuçları (levha ve yazı, direk, yol çizgisi) ----------

test('eğitim: sahne verisi tutarlı — kayıtlar, kapsam, çizim tarifleri ve kullanılmayan kayıtlar', () => {
  const scene = env.scene;
  const problems = [];
  const ids = new Set();
  const used = new Set();
  const COLOUR_KEYS = new Set(['bg', 'fg', 'fill', 'border', 'outer', 'back', 'post', 'base', 'frame', 'tube', 'box', 'bands', 'ring']);
  const ALIAS = ['kirmizi', 'yesil', 'sari'];
  const isColour = (v) => typeof v === 'string' && (v in SCENE_COLOURS || ALIAS.includes(v));
  const checkDraw = (id, d) => {
    if (!SCENE_DRAW_KINDS.includes(d.kind)) problems.push(`${id}: çizim türü ${d.kind}`);
    // Direk ve yol çizgisinde "base" ve "outer" biçim ya da çizgi tarifidir; renk değildir.
    const flat = d.kind !== 'pole' && d.kind !== 'road';
    for (const [k, v] of Object.entries(d)) {
      if (flat && COLOUR_KEYS.has(k) && !isColour(v)) problems.push(`${id}: renk ${k}=${v}`);
      if (k === 'inner' && v) for (const kk of ['bg', 'fg']) if (!isColour(v[kk])) problems.push(`${id}: iç renk ${kk}=${v[kk]}`);
      if (k === 'lines' && d.kind === 'direction' && Array.isArray(v)) v.forEach((c) => { if (!isColour(c)) problems.push(`${id}: çizgi rengi ${c}`); });
    }
    // Direk ve yol çizgisi tariflerindeki iç içe renk adları da paletten gelmelidir.
    if (d.kind === 'pole') {
      if (!isColour(d.material)) problems.push(`${id}: malzeme ${d.material}`);
      for (const c of (d.paint && d.paint.colors) || []) if (!isColour(c)) problems.push(`${id}: boya rengi ${c}`);
      for (const k of ['color', 'edge']) if (d.paint && d.paint[k] && !isColour(d.paint[k])) problems.push(`${id}: boya ${k}=${d.paint[k]}`);
      for (const c of (d.label && d.label.colors) || []) if (!isColour(c)) problems.push(`${id}: etiket rengi ${c}`);
      if (d.label && d.label.color && !isColour(d.label.color)) problems.push(`${id}: etiket rengi ${d.label.color}`);
    }
    if (d.kind === 'road') {
      const line = (name, spec) => { if (spec && spec.color && !isColour(spec.color)) problems.push(`${id}: ${name} rengi ${spec.color}`); };
      line('kenar', d.edge); line('orta', d.centre); line('dış', d.outer);
      for (const c of (d.centre && d.centre.colors) || []) if (!isColour(c)) problems.push(`${id}: orta rengi ${c}`);
      for (const k of ['outer', 'inner']) if (d.centre && d.centre[k] && !isColour(d.centre[k])) problems.push(`${id}: orta ${k}=${d.centre[k]}`);
      for (const name of ['bike', 'blocks', 'square']) if (d[name] && !isColour(d[name].color)) problems.push(`${id}: ${name} rengi ${d[name].color}`);
      for (const k of ['color', 'alt']) if (d.crossing && d.crossing[k] && !isColour(d.crossing[k])) problems.push(`${id}: geçit ${k}=${d.crossing[k]}`);
      for (const c of (d.bump && d.bump.colors) || []) if (!isColour(c)) problems.push(`${id}: kasis rengi ${c}`);
    }
  };
  for (const f of scene.features) {
    if (ids.has(f.id)) problems.push(`${f.id}: yinelenen kimlik`);
    ids.add(f.id);
    if (!['levha', 'dil', 'direk', 'yol_cizgisi'].includes(f.clues[0].category)) problems.push(`${f.id}: kategori ${f.clues[0].category}`);
    const scope = f.kind === 'bolge' ? 'region' : 'country';
    for (const c of f.clues) {
      used.add(c.id);
      if (c.category !== f.clues[0].category) problems.push(`${f.id}: karışık kategori`);
      if (c.scope !== scope) problems.push(`${f.id}: kapsam ${c.scope}`);
      if (!env.coreSet.has(c.country_code)) problems.push(`${f.id}: çekirdek olmayan ülke ${c.country_code}`);
      if (!c.observation_tr || !c.caveat_tr) problems.push(`${f.id}: gözlem metni ya da uyarısı yok`);
      if (!f.sources.length || f.sources.some((src) => !/^https?:\/\//.test(src.url))) problems.push(`${f.id}: kaynak bağlantısı yok`);
    }
    if (f.kind === 'bolge' && (!f.regionGroup || !f.region_tr)) problems.push(`${f.id}: bölge bilgisi yok`);
    if (f.kind === 'ulke' && f.regionGroup) problems.push(`${f.id}: ülke kaydında bölge grubu var`);
    for (const cc of f.also) if (f.supports.includes(cc)) problems.push(`${f.id}: also içinde destek ${cc}`);
    for (const c of f.contrasts) if (f.supports.includes(c.cc)) problems.push(`${f.id}: contrasts içinde destek ${c.cc}`);
    if (!f.value_tr) problems.push(`${f.id}: değer metni yok`);
    if (!env.unitById.get('sahne').lessons.some((l) => l.key === f.lesson)) problems.push(`${f.id}: ders yok (${f.lesson})`);
    checkDraw(f.id, f.draw);
  }
  for (const [fam, list] of scene.byFamily) {
    const values = list.map((f) => f.value_tr);
    if (new Set(values).size !== values.length) problems.push(`${fam}: aynı değer metni iki kez`);
  }
  // Sahne kayıtlarının hepsi ya bir özelliğe bağlıdır ya da gerekçesiyle listelenmiştir.
  const all = JSON.parse(readFileSync(new URL('../data/observations.json', import.meta.url), 'utf8'))
    .filter((o) => ['levha', 'dil', 'direk', 'yol_cizgisi'].includes(o.category));
  const unused = all.filter((o) => !used.has(o.id)).map((o) => o.id);
  const listed = Object.keys(scene.doc.unused_clues).sort();
  assert.deepEqual(unused.sort(), listed, 'kullanılmayan kayıt listesi güncel değil');
  assert.deepEqual(problems, []);
  assert.equal(scene.features.length, 273);
  assert.equal(scene.families.length, 70);
  assert.equal(all.length, 365);
  assert.equal(used.size, 352);
  // Faz 3: direk ve yol çizgisi özellikleri kendi kutularına düşer.
  const faz3 = scene.features.filter((f) => ['direk', 'yol_cizgisi'].includes(f.clues[0].category));
  assert.equal(faz3.length, 117);
  assert.equal(faz3.filter((f) => f.box === 'direk').length, 85);
  assert.equal(faz3.filter((f) => f.box === 'yol').length, 32);
  assert.equal(faz3.filter((f) => !f.usable).length, 13);
});

test('eğitim: sahne ipucu ülkeyi elemez; kutu yalnızca seçenekleri ilgilendirmeyen özellikse eklenir', () => {
  const scene = env.scene;
  // Hiçbir özellik hiçbir ülkeyi elemez.
  for (const f of scene.features) {
    const cue = sceneCue(f);
    for (const cc of env.core) {
      const o = sceneOutcome(cue, cc);
      assert.ok(['destek', 'olası', 'çelişki', 'bilinmiyor'].includes(o), `${f.id}/${cc}: ${o}`);
    }
    assert.equal(sceneOutcome(cue, f.supports[0]), 'destek');
    for (const cc of f.also) assert.equal(sceneOutcome(cue, cc), 'olası');
    for (const c of f.contrasts) assert.equal(sceneOutcome(cue, c.cc), 'çelişki');
  }
  // Plaka kartlarında sahne kutusu eleme sonucunu değiştirmez ve seçeneklerle çakışmaz.
  const problems = [];
  let withScene = 0;
  let boxes = 0;
  for (const unit of env.units.filter((u) => u.kind === 'cluster')) {
    for (const lesson of unit.lessons) {
      const gen = generateLesson(env, lesson.id, 1);
      for (const card of gen.cards) {
        if (!card.scenes || !card.scenes.length) continue;
        withScene += 1;
        if (card.cues.some((c) => c.kind === 'sahne')) problems.push(`${lesson.id}: sahne ipucu eleme listesine girdi`);
        if (new Set(card.scenes.map((c) => c.box)).size !== card.scenes.length) problems.push(`${lesson.id}: aynı kutuda iki özellik`);
        if (card.scenes.some((c) => !['levha', 'yazi', 'direk', 'yol'].includes(c.box))) problems.push(`${lesson.id}: beklenmeyen kutu`);
        // Kutunun özelliği, yanlış seçeneklerin hiçbirini ilgilendirmemelidir: ne desteklediği, ne de
        // "ayrıca" ya da "karşıt" dediği ülkeler yanlış seçenek olamaz. Doğru yanıtın kendi kaydı
        // elbette gösterilebilir. "Nereye bak" ve "yeterli mi" kartlarında adayların hepsi sayılır;
        // bölgesel kartta yanlış birimlerin ülkeleri sayılır.
        const others = [];
        if (card.candidates) others.push(...card.candidates);
        else {
          for (const o of card.options) {
            if (o.cc) { if (o.cc !== card.answer) others.push(o.cc); } else if (env.unitById.get(o.id)) {
              if (o.id !== card.answer) others.push(...env.unitById.get(o.id).countries);
            }
          }
          if (card.other) others.push(card.other);
        }
        for (const cue of card.scenes) {
          boxes += 1;
          for (const cc of [...cue.supports, ...cue.also, ...cue.contrasts.map((c) => c.cc)]) {
            if (others.includes(cc)) problems.push(`${lesson.id}: ${cue.featureId} kutusu seçenek ${cc} ile çakışıyor`);
          }
        }
        // Sahne kutuları kaldırılsa da çözüm aynıdır.
        assert.deepEqual(solveCard(env, { ...card, scenes: [] }), solveCard(env, card));
      }
    }
  }
  assert.deepEqual(problems, []);
  assert.ok(withScene > 100 && boxes > 100, `${withScene} kart, ${boxes} kutu`);
  // Sahne kaydı olan ülkeler plaka kartlarında kutu alır; olmayanlar almaz.
  const covered = env.core.filter((cc) => scene.featuresFor(cc).length > 0).sort();
  assert.equal(covered.length, 50);
  assert.deepEqual(env.core.filter((cc) => !scene.featuresFor(cc).length).sort(), []);
});

test('eğitim: sahne kartları — tek doğru yanıt, belgelenmiş farklı değerler ve bölge kartları', () => {
  const problems = [];
  let ulke = 0;
  let bolge = 0;
  const ccs = new Set();
  const regions = new Set();
  for (const lesson of env.unitById.get('sahne').lessons) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const gen = generateLesson(env, lesson.id, seed);
      assert.equal(gen.scored, 8);
      assert.equal(gen.cards.filter((c) => !c.scored).length, lesson.key === 'levha-renk' ? 3 : 2);
      if (new Set(gen.cards.map((c) => c.key)).size !== gen.cards.length) problems.push(`${lesson.id}#${seed}: yinelenen kart`);
      for (const card of gen.cards.filter((c) => c.scored)) {
        for (const p of checkCard(env, card)) problems.push(`${lesson.id}#${seed} ${card.variant}: ${p}`);
        if (card.plate || card.vehicle || card.scenes.length !== 1) problems.push(`${lesson.id}#${seed}: sahne kartında plaka ya da araç kutusu dolu`);
        if (card.options.length < 3) problems.push(`${lesson.id}#${seed}: ${card.options.length} seçenek`);
        const cue = card.scenes[0];
        const feature = env.scene.featureById.get(cue.featureId);
        if (card.variant === 'sahne') {
          ulke += 1;
          ccs.add(card.cc);
          if (!cue.supports.includes(card.answer)) problems.push(`${cue.featureId}: yanıt desteklenmiyor`);
          const wrong = env.scene.wrongCandidates(feature);
          for (const o of card.options) {
            if (o.cc === card.answer) continue;
            if (!wrong.includes(o.cc)) problems.push(`${cue.featureId}: ${o.cc} farklı değerle kayıtlı değil`);
            if (cue.also.includes(o.cc) || cue.contrasts.some((c) => c.cc === o.cc)) problems.push(`${cue.featureId}: ${o.cc} ilgili ülke`);
          }
        } else if (card.variant === 'sahne-bolge') {
          bolge += 1;
          regions.add(card.cc);
          if (card.answer !== cue.regionGroup) problems.push(`${cue.featureId}: bölge yanıtı`);
          const groups = env.scene.regionCandidates(feature).map((x) => x.group);
          for (const o of card.options) if (o.id !== card.answer && !groups.includes(o.id)) problems.push(`${cue.featureId}: ${o.id} kayıtlı bölge değil`);
        } else {
          problems.push(`${lesson.id}#${seed}: beklenmeyen tür ${card.variant}`);
        }
        // Puan hedefi: sahne ailesi; bölge kartında ülke puanlanmaz.
        const t = trainer.answerTargets(env, card);
        assert.deepEqual(t.traits, [cue.trait]);
        assert.equal(t.cc, card.variant === 'sahne' ? card.cc : null);
        assert.equal(t.pairKey, null);
      }
    }
  }
  assert.deepEqual(problems, []);
  assert.ok(ulke >= 150 && bolge >= 20, `${ulke} ülke kartı, ${bolge} bölge kartı`);
  assert.ok(ccs.size >= 25, `${ccs.size} farklı ülke`);
  assert.deepEqual([...regions].sort(), ['AT', 'CA', 'ES', 'FR', 'ID', 'IN', 'JP', 'MY', 'ZA']);
});
