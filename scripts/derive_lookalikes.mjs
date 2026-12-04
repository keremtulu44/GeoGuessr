// Karıştırılabilir ülke çiftlerini matristen türetir.
// Çalıştır: node scripts/derive_lookalikes.mjs [--write]
// Çıktı: data/plates/lookalikes.json (elle yazılmış "test_tr" notları korunur).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createDataset } from '../app/src/js/data.js';
import { deriveMatrix, getCell, likelyValue, CERT_RANK, STATUS_RANK } from '../app/src/js/traits.js';
import { verdictFor } from '../app/src/js/engine.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const raw = {
  profiles: readJson('data/plates/profiles.json'),
  sources: readJson('data/plates/sources.json'),
  traits: readJson('data/traits/plaka.json'),
  observations: readJson('data/observations.json').filter((o) => o.category === 'plaka'),
  neighbours: readJson('data/relations/confusion-neighbours.json'),
};
const dataset = createDataset(raw);
const matrix = deriveMatrix(dataset);
const traitIds = dataset.traits.traits.map((t) => t.id);
const traitById = dataset.traitById;

const SOFT = new Set(['destek', 'olası']);
const outcome = (cc, trait, value) => verdictFor(getCell(matrix, cc, trait, value)).outcome;
const OUTCOME_TR = {
  elenir: 'ülkeyi eler',
  şüpheli: 'doğrulanmalı düzeyde bırakır',
  çelişki: 'çelişki doğurur',
  zayıf_çelişki: 'zayıf çelişki doğurur',
};

// "Bilinmiyor" sonucu ayırt edici sayılmaz: veri eksikliği ülkeyi elemez.
const COMPATIBLE = new Set(['destek', 'olası', 'bilinmiyor']);

function compare(a, b) {
  const shared = [];
  const diffs = [];
  let compared = 0;
  let both = 0;
  for (const trait of traitIds) {
    const la = likelyValue(matrix, a, trait);
    const lb = likelyValue(matrix, b, trait);
    if (!la && !lb) continue;
    compared += 1;
    if (la && lb) both += 1;
    if (la && lb && la.value === lb.value) {
      shared.push({ trait, value: la.value });
      continue;
    }
    const ab = la ? outcome(b, trait, la.value) : null;
    const ba = lb ? outcome(a, trait, lb.value) : null;
    const abOk = !ab || COMPATIBLE.has(ab);
    const baOk = !ba || COMPATIBLE.has(ba);
    if (abOk && baOk) {
      shared.push({ trait, value: la ? la.value : lb.value, weak: true });
      continue;
    }
    // Ayırt edici: bir ülkenin tipik değeri diğerini eliyor ya da işaretliyor.
    const candidates = [];
    if (la && !COMPATIBLE.has(ab)) candidates.push({ trait, observer: a, other: b, value: la.value, otherOutcome: ab, cell: getCell(matrix, b, trait, la.value) });
    if (lb && !COMPATIBLE.has(ba)) candidates.push({ trait, observer: b, other: a, value: lb.value, otherOutcome: ba, cell: getCell(matrix, a, trait, lb.value) });
    for (const c of candidates) {
      const weight = (c.otherOutcome === 'elenir' ? 3 : 2) + (CERT_RANK[c.cell.certainty] || 0) / 10;
      diffs.push({ ...c, weight });
    }
  }
  diffs.sort((x, y) => y.weight - x.weight);
  return { compared, both, shared, diffs };
}

// Doğrudan okunan metinler: ülke kodu, ülke adı, bölge adı, slogan.
function directReads(a, b) {
  const pa = matrix.profiles[a];
  const pb = matrix.profiles[b];
  const out = [];
  const pick = (kind, question_tr, getText, getStatus) => {
    const ta = getText(pa);
    const tb = getText(pb);
    if (ta && tb && ta !== tb) {
      out.push({ kind, question_tr, a: ta, b: tb, a_status: getStatus(pa) || null, b_status: getStatus(pb) || null });
    }
  };
  pick(
    'kod',
    'Plakadaki ülke kodunu oku.',
    (p) => (p.band && p.band.code) || (p.code_label && p.code_label.text) || null,
    (p) => (p.band && p.band.code ? p.band.status : p.code_label && p.code_label.status) || null,
  );
  pick('ulke_adi', 'Plakadaki ülke adını oku.', (p) => p.country_label && p.country_label.text, (p) => p.country_label && p.country_label.status);
  pick('bolge_adi', 'Plakadaki bölge adını oku.', (p) => p.region_label && p.region_label.text, (p) => p.region_label && p.region_label.status);
  pick('slogan', 'Plakadaki sloganı oku.', (p) => p.slogan && p.slogan.text, (p) => p.slogan && p.slogan.status);
  return out;
}
const strongRead = (r) => (STATUS_RANK[r.a_status] ?? 0) >= STATUS_RANK.usually && (STATUS_RANK[r.b_status] ?? 0) >= STATUS_RANK.usually;

const pairs = [];
const codes = matrix.active;
for (let i = 0; i < codes.length; i += 1) {
  for (let j = i + 1; j < codes.length; j += 1) {
    const [a, b] = [codes[i], codes[j]];
    const c = compare(a, b);
    if (c.both < 8) continue;
    const similarity = c.shared.length / c.compared;
    if (similarity < 0.8) continue;
    pairs.push({ a, b, similarity, ...c, direct: directReads(a, b) });
  }
}
const relevance = (p) => (matrix.profiles[p.a].set === 'core' ? 1 : 0) + (matrix.profiles[p.b].set === 'core' ? 1 : 0);
pairs.sort(
  (x, y) =>
    relevance(y) - relevance(x) ||
    y.similarity - x.similarity ||
    y.diffs.length - x.diffs.length ||
    x.a.localeCompare(y.a) ||
    x.b.localeCompare(y.b),
);

// Elle yazılmış notlar ayrı dosyada durur; türetilen dosyaya kopyalanır.
const notesPath = join(ROOT, 'data/plates/lookalike-notes.json');
const notes = existsSync(notesPath) ? readJson('data/plates/lookalike-notes.json').notes || {} : {};
const outPath = join(ROOT, 'data/plates/lookalikes.json');

const fmt = (cc) => ({ cc, name_tr: matrix.profiles[cc].name_tr, set: matrix.profiles[cc].set });
const nameOf = (cc) => matrix.profiles[cc].name_tr;

function autoTest(p, rec) {
  const d = rec.discriminators[0];
  if (d && d.trait === 'kod') {
    const codeOf = (cc) => (matrix.profiles[cc].band && matrix.profiles[cc].band.code) || (matrix.profiles[cc].code_label && matrix.profiles[cc].code_label.text) || '?';
    return `Plakadaki ülke kodunu oku: ${nameOf(p.a)} ${codeOf(p.a)}, ${nameOf(p.b)} ${codeOf(p.b)}.`;
  }
  if (d) {
    const q = traitById.get(d.trait).question_tr;
    return `${q} ${nameOf(d.observer)} için "${d.value_label_tr}"; ${nameOf(d.other)} için bu değer ${OUTCOME_TR[d.other_outcome] || d.other_outcome}.`;
  }
  const strong = rec.direct_reads.find(strongRead) || rec.direct_reads[0];
  if (strong) return `${strong.question_tr} ${nameOf(p.a)}: ${strong.a}; ${nameOf(p.b)}: ${strong.b}.`;
  if (rec.serial_read) return `Seri biçimine bak: ${nameOf(p.a)} ${rec.serial_read.a}; ${nameOf(p.b)} ${rec.serial_read.b}.`;
  return 'Bu ipucu kümesiyle ayırt edilemez; yazı tipine ve plakanın genel düzenine bak.';
}

// Seri biçimi bir ipucu değildir ama belgelenmiş bir ayırt etme özelliğidir: harf / rakam düzenine indirgenmiş hâli farklıysa çift ayırt edilebilir sayılır.
const serialPattern = (fmt) =>
  [...String(fmt || '')].map((ch) => (/\d/.test(ch) ? 'D' : /[A-Za-z\u0400-\u04FF]/.test(ch) ? 'L' : '')).join('');
function serialRead(a, b) {
  const fa = matrix.profiles[a].serial_format;
  const fb = matrix.profiles[b].serial_format;
  if (!fa || !fb || serialPattern(fa) === serialPattern(fb)) return null;
  return { a: fa, b: fb };
}

const result = pairs.map((p) => {
  const key = [p.a, p.b].sort().join('-');
  const rec = {
    key,
    a: fmt(p.a),
    b: fmt(p.b),
    relevance: relevance(p),
    similarity: Number(p.similarity.toFixed(2)),
    compared_traits: p.compared,
    both_known_traits: p.both,
    shared_count: p.shared.length,
    discriminators: p.diffs.slice(0, 4).map((d) => ({
      trait: d.trait,
      observer: d.observer,
      value: d.value,
      value_label_tr: dataset.valueLabel(d.trait, d.value),
      other: d.other,
      other_outcome: d.otherOutcome,
      other_status: d.cell.status,
      other_certainty: d.cell.certainty,
    })),
    direct_reads: p.direct,
    serial_read: serialRead(p.a, p.b),
    distinguishable: p.diffs.length > 0 || p.direct.some(strongRead) || Boolean(serialRead(p.a, p.b)) || Boolean(notes[key]),
    test_tr: notes[key] || null,
  };
  rec.test_auto_tr = autoTest(p, rec);
  rec.test_shown_tr = rec.test_tr || rec.test_auto_tr;
  return rec;
});

const doc = {
  schema_version: 1,
  updated_on: '2026-12-03',
  about_tr:
    'Matristen türetilmiş karıştırılabilir ülke çiftleri. similarity = aynı görünen ipucu sayısı / karşılaştırılan ipucu sayısı. discriminators = bir ülkenin tipik değerinin diğerini elediği veya işaretlediği ipuçları. direct_reads = plakada doğrudan okunan metinler (ülke kodu, ülke adı, bölge adı). serial_read = seri biçimi farklı olan çiftlerde iki ülkenin belgelenmiş biçimi. test_tr elle yazılmış ayırt etme testidir (data/plates/lookalike-notes.json); test_auto_tr betik tarafından üretilir; test_shown_tr = test_tr || test_auto_tr.',
  method_tr:
    'Her ipucu için iki ülkenin en güçlü özel araç değeri karşılaştırılır. Aynı değer ya da iki ülke için de destek/olası sonuç veren değer "ortak" sayılır. En az 8 ipucuda iki ülkenin de bilinen değeri olan ve ortaklık oranı 0,80 üzeri olan çiftler listelenir. Bir ülkenin tipik değeri diğerinde "bilinmiyor" ise ayırt edici sayılmaz. relevance: 2 = iki ülke de çekirdek sette, 1 = biri çekirdek sette, 0 = ikisi de genişletme kümesinde.',
  pair_count: result.length,
  indistinguishable_count: result.filter((p) => !p.distinguishable).length,
  pairs: result,
};

if (process.argv.includes('--write')) {
  writeFileSync(outPath, JSON.stringify(doc, null, 1) + '\n');
  console.log(`yazıldı: ${outPath} (${result.length} çift, ${doc.indistinguishable_count} ayırt edilemez)`);
} else {
  console.log(`${result.length} çift, ayırt edilebilen ${result.filter((p) => p.distinguishable).length}`);
  const show = (p) => {
    const d = p.discriminators[0];
    const t = d ? `${d.observer} ${d.trait}=${d.value} → ${d.other}:${d.other_outcome}` : p.direct_reads.length ? `OKU ${p.direct_reads[0].a} ↔ ${p.direct_reads[0].b}` : 'AYIRT EDİLEMEZ';
    console.log(`${p.key.padEnd(6)} r${p.relevance} ${String(p.similarity).padEnd(5)} ortak ${String(p.shared.length).padStart(2)} | ${t}`);
  };
  for (const p of result.filter((x) => !x.discriminators.length || x.discriminators[0].trait !== 'kod').slice(0, 80)) show(p);
}
