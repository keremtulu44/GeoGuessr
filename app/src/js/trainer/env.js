// Eğitim ortamı: yol, birimler, dersler ve veri erişimi (DOM'dan bağımsız).

import { hardValue } from '../drill-core.js';
import { describePlate } from '../plate-model.js';
import { uniq } from './core.js';
import { createScene } from './scene.js';

const TRAFFIC_VALUE = { sol: 'soldan akar', sag: 'sağdan akar' };

function buildUnits(raw, core) {
  const path = raw.path;
  const clusterById = new Map((raw.clusters || []).map((c) => [c.id, c]));
  const coreSet = new Set(core);
  const units = [];
  const t = path.temeller;
  units.push({
    id: t.id,
    index: 0,
    kind: 'temeller',
    title_tr: t.title_tr,
    subtitle_tr: t.subtitle_tr,
    clusterTitle_tr: t.title_tr,
    countries: [...core],
    lessons: t.lessons.map((l) => ({
      id: `${t.id}:${l.key}`,
      unitId: t.id,
      key: l.key,
      kind: l.key,
      title_tr: l.title_tr,
      level: l.level,
      // Temeller dersleri ülke tacı vermez; ülke taçları yalnızca birim merdiveninden gelir.
      crownLevel: null,
      blur: l.blur,
      focus: l.focus,
      count: 6,
      timeLimitSec: null,
    })),
  });
  // Sahne birimi (levha ve yazı; Faz 3'te direk ve yol çizgisi) plaka yoluna bağlı değildir:
  // her zaman açıktır, ülke tacı vermez ve küme birimlerinin açılmasını geciktirmez.
  const sc = path.sahne;
  if (sc) {
    units.push({
      id: sc.id,
      index: 1,
      kind: 'sahne',
      title_tr: sc.title_tr,
      subtitle_tr: sc.subtitle_tr,
      clusterTitle_tr: sc.title_tr,
      countries: [],
      lessons: sc.lessons.map((l) => ({
        id: `${sc.id}:${l.key}`,
        unitId: sc.id,
        key: l.key,
        kind: l.key,
        title_tr: l.title_tr,
        level: l.level,
        crownLevel: null,
        blur: 'net',
        focus: 'sahne',
        count: 8,
        timeLimitSec: null,
      })),
    });
  }
  path.order.forEach((id, i) => {
    const c = clusterById.get(id);
    if (!c) throw new Error(`Yol sırasındaki küme bulunamadı: ${id}`);
    const countries = c.country_codes.filter((cc) => coreSet.has(cc));
    units.push({
      id,
      index: i + 2,
      kind: 'cluster',
      title_tr: c.title_tr.split(':')[0].trim(),
      subtitle_tr: `${countries.length} ülke · plaka ve trafik yönü`,
      clusterTitle_tr: c.title_tr,
      countries,
      lessons: path.ladder.map((l) => ({
        id: `${id}:${l.key}`,
        unitId: id,
        key: l.key,
        kind: l.key,
        title_tr: l.title_tr,
        level: l.level,
        crownLevel: l.level,
        blur: l.blur,
        focus: null,
        count: l.count,
        timeLimitSec: l.time_limit_sec || null,
      })),
    });
  });
  return units;
}

export function createTrainerEnv(raw, dataset, matrix, lookalikes = []) {
  const profiles = matrix.profiles;
  const core = dataset.countries.filter((cc) => profiles[cc].set === 'core');
  const coreSet = new Set(core);
  const trafficDoc = raw.traffic || { countries: {}, sources: [] };
  const traffic = new Map(Object.entries(trafficDoc.countries));
  const trafficSources = new Map((trafficDoc.sources || []).map((s) => [s.id, s]));
  const trafficObs = new Map((raw.trafficObservations || []).map((o) => [o.country_code, o]));
  const traitById = dataset.traitById;

  // Yalnızca iki çekirdek ülke arasındaki karıştırılabilir çiftler eğitimde kullanılır.
  const pairByKey = new Map();
  const pairsByCc = new Map();
  for (const p of lookalikes) {
    if (p.relevance !== 2 || !coreSet.has(p.a.cc) || !coreSet.has(p.b.cc)) continue;
    pairByKey.set(p.key, p);
    for (const cc of [p.a.cc, p.b.cc]) {
      if (!pairsByCc.has(cc)) pairsByCc.set(cc, []);
      pairsByCc.get(cc).push(p);
    }
  }
  for (const list of pairsByCc.values()) {
    list.sort((a, b) => b.similarity - a.similarity || a.key.localeCompare(b.key));
  }

  const scene = createScene(raw, coreSet);
  const units = buildUnits(raw, core);
  const unitById = new Map(units.map((u) => [u.id, u]));
  const lessonById = new Map();
  for (const u of units) for (const l of u.lessons) lessonById.set(l.id, l);
  const unitOfCc = new Map();
  for (const u of units) {
    if (u.kind !== 'cluster') continue;
    for (const cc of u.countries) if (!unitOfCc.has(cc)) unitOfCc.set(cc, u);
  }

  const nameOf = (cc) => (profiles[cc] ? profiles[cc].name_tr : cc);
  const pairKey = (a, b) => [a, b].sort().join('-');

  function neighboursOf(cc) {
    return (dataset.neighbours.get(cc) || []).filter((n) => coreSet.has(n));
  }

  function pairsFor(cc) {
    return pairsByCc.get(cc) || [];
  }

  function otherOf(pair, cc) {
    return pair.a.cc === cc ? pair.b.cc : pair.a.cc;
  }

  // Ülke + öğrenme komşuları + en benzer çekirdek çiftler.
  function compareSet(cc) {
    const out = [cc];
    for (const n of neighboursOf(cc)) if (!out.includes(n)) out.push(n);
    for (const p of pairsFor(cc)) {
      const o = otherOf(p, cc);
      if (!out.includes(o)) out.push(o);
    }
    return out;
  }

  function unitPool(unit) {
    return uniq(unit.countries.flatMap((cc) => compareSet(cc)));
  }

  function traitLabel(id) {
    if (id === 'trafik_yonu') return 'Trafik yönü';
    const t = traitById.get(id);
    return t ? t.label_tr : id;
  }

  function valueLabel(id, value) {
    if (id === 'trafik_yonu') return TRAFFIC_VALUE[value] || value;
    return dataset.valueLabel(id, value);
  }

  function traitPriority(id) {
    if (id === 'trafik_yonu') return 0;
    const t = traitById.get(id);
    return t && t.priority != null ? t.priority : 99;
  }

  function sourcesFor(cc) {
    return dataset.sourceList(profiles[cc].sources);
  }

  function trafficSourcesFor(cc) {
    const t = traffic.get(cc);
    return ((t && t.source_ids) || []).map((id) => trafficSources.get(id)).filter(Boolean);
  }

  const modelCache = new Map();
  function plateModel(cc, side = 'arka') {
    const key = `${cc}:${side}`;
    if (!modelCache.has(key)) modelCache.set(key, describePlate(profiles[cc], side));
    return modelCache.get(key);
  }

  function plateLabels(cc, side = 'arka') {
    return plateModel(cc, side).labels;
  }

  // Ön plaka yalnızca arkadan farklıysa çizilir (ör. Birleşik Krallık: ön beyaz, arka sarı).
  function sidesFor(cc) {
    const rear = plateModel(cc, 'arka');
    const front = plateModel(cc, 'on');
    const differs = rear.bg !== front.bg || rear.fg !== front.fg;
    const hard = hardValue(matrix, cc, 'on_arka_farkli');
    return differs || (hard && hard.value === 'evet') ? ['arka', 'on'] : ['arka'];
  }

  function hasRegionCue(cc) {
    const L = plateLabels(cc, 'arka');
    return L.region !== 'none' || L.bandRight === 'il_kodu' || L.bandRight === 'bolge_kodu';
  }

  // "Bölge bilgisi seri dışında ayrı bir yerde mi?" sorusunun yanıtı; belirsizse null.
  function labelAnswer(cc) {
    const L = plateLabels(cc, 'arka');
    if (L.country !== 'none' || L.emblemText || L.slogan) return null;
    const separate = ['separate', 'block', 'band'].includes(L.region) || (L.bandRight && L.bandRight !== 'tarih');
    if (separate) return 'evet';
    const rc = profiles[cc].region_code;
    if ((rc === 'seride' || rc === 'yok') && !L.bandRight) return 'hayir';
    return null;
  }

  function labelNote(cc) {
    const p = profiles[cc];
    const L = plateLabels(cc, 'arka');
    if (labelAnswer(cc) === 'evet') {
      return p.region_label.note_tr || (p.band_right && p.band_right.note_tr) || 'Bölge bilgisi plakada ayrı bir yerde gösterilir.';
    }
    return p.region_code === 'seride'
      ? 'Bölge kodu seri içindedir; bulanık plakada seçilemez.'
      : 'Güncel plakalarda bölge kodu yoktur.';
  }

  return {
    raw,
    dataset,
    matrix,
    core,
    coreSet,
    traffic,
    trafficObs,
    scene,
    trafficSource: (id) => trafficSources.get(id) || null,
    units,
    unitById,
    lessonById,
    unitOf: (cc) => unitOfCc.get(cc) || null,
    nameOf,
    pairKey,
    pairOf: (a, b) => pairByKey.get(pairKey(a, b)) || null,
    pairByKey: (key) => pairByKey.get(key) || null,
    pairsFor,
    otherOf,
    neighboursOf,
    compareSet,
    unitPool,
    traitLabel,
    valueLabel,
    traitPriority,
    sourcesFor,
    trafficSourcesFor,
    plateModel,
    plateLabels,
    sidesFor,
    hasRegionCue,
    labelAnswer,
    labelNote,
    hardValue: (cc, trait) => hardValue(matrix, cc, trait),
  };
}
