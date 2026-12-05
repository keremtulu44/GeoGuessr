// Eğitim ortamı: yol, birimler, dersler ve veri erişimi (DOM'dan bağımsız).

import { hardValue } from '../drill-core.js';
import { describePlate, plateVariants, profileHasColours } from '../plate-model.js';
import { uniq } from './core.js';
import { createScene } from './scene.js';

const TRAFFIC_VALUE = { sol: 'soldan akar', sag: 'sağdan akar' };

// Küme birimleri birbirinin kapısıdır; sahne ve varyant birimleri her zaman açıktır ve kapı değildir.
export const OPEN_UNIT_KINDS = new Set(['sahne', 'varyant']);

function buildUnits(raw, core, active) {
  const path = raw.path;
  const clusterById = new Map((raw.clusters || []).map((c) => [c.id, c]));
  const coreSet = new Set(core);
  const activeSet = new Set(active);
  const units = [];
  const t = path.temeller;
  units.push({
    id: t.id,
    index: 0,
    kind: 'temeller',
    set: 'core',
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
  // Sahne birimi (levha ve yazı, direk, yol çizgisi) plaka yoluna bağlı değildir:
  // her zaman açıktır, ülke tacı vermez ve küme birimlerinin açılmasını geciktirmez.
  const sc = path.sahne;
  if (sc) {
    units.push({
      id: sc.id,
      index: 1,
      kind: 'sahne',
      set: 'core',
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
  const ladder = (id, set) => path.ladder.map((l) => ({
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
    set,
  }));
  // Çekirdek 17 küme: sıra plaka benzerliği en düşükten en yükseğe.
  path.order.forEach((id, i) => {
    const c = clusterById.get(id);
    if (!c) throw new Error(`Yol sırasındaki küme bulunamadı: ${id}`);
    const countries = c.country_codes.filter((cc) => coreSet.has(cc));
    units.push({
      id,
      index: i + 2,
      kind: 'cluster',
      set: 'core',
      title_tr: c.title_tr.split(':')[0].trim(),
      subtitle_tr: `${countries.length} ülke · plaka ve trafik yönü`,
      clusterTitle_tr: c.title_tr,
      countries,
      lessons: ladder(id, 'core'),
    });
  });
  // Varyant birimi (ticari, taksi, eski ve özel plakalar) çekirdek yoldan sonra gelir; her zaman açıktır,
  // ülke tacı vermez ve kapı değildir. Aday havuzu bütün etkin ülkelerdir (86).
  const v = path.varyant;
  if (v) {
    units.push({
      id: v.id,
      index: units.length,
      kind: 'varyant',
      set: 'active',
      title_tr: v.title_tr,
      subtitle_tr: v.subtitle_tr,
      clusterTitle_tr: v.title_tr,
      countries: [],
      lessons: v.lessons.map((l) => ({
        id: `${v.id}:${l.key}`,
        unitId: v.id,
        key: l.key,
        kind: l.key,
        title_tr: l.title_tr,
        level: l.level,
        crownLevel: null,
        blur: 'yari',
        focus: 'varyant',
        count: 6,
        timeLimitSec: null,
        set: 'active',
      })),
    });
  }
  // Genişletme kümeleri: çekirdek yolun sonrasında, 36 genişletme ülkesi.
  const ex = path.expansion;
  if (ex) {
    const exById = new Map((raw.expansionClusters || []).map((c) => [c.id, c]));
    for (const id of ex.order) {
      const c = exById.get(id);
      if (!c) throw new Error(`Genişletme sırasındaki küme bulunamadı: ${id}`);
      const countries = c.country_codes.filter((cc) => activeSet.has(cc));
      units.push({
        id,
        index: units.length,
        kind: 'cluster',
        set: 'expansion',
        title_tr: c.title_tr.split(':')[0].trim(),
        subtitle_tr: `${countries.length} ülke · plaka ve trafik yönü`,
        clusterTitle_tr: c.title_tr,
        countries,
        lessons: ladder(id, 'expansion'),
      });
    }
  }
  return units;
}

export function createTrainerEnv(raw, dataset, matrix, lookalikes = []) {
  const profiles = matrix.profiles;
  const core = dataset.countries.filter((cc) => profiles[cc].set === 'core');
  const expansion = dataset.countries.filter((cc) => profiles[cc].set === 'expansion');
  // Etkin ülkeler: çekirdek + genişletme. Verisi eksik olan ülkeler aday listesine katılmaz.
  const active = matrix.active;
  const coreSet = new Set(core);
  const expansionSet = new Set(expansion);
  const activeSet = new Set(active);
  const trafficDoc = raw.traffic || { countries: {}, sources: [] };
  const traffic = new Map(Object.entries(trafficDoc.countries));
  const trafficSources = new Map((trafficDoc.sources || []).map((s) => [s.id, s]));
  const trafficObs = new Map((raw.trafficObservations || []).map((o) => [o.country_code, o]));
  const traitById = dataset.traitById;

  // Karıştırılabilir çiftler: çekirdek yolda yalnızca iki çekirdek ülke arasındakiler (relevance 2),
  // genişletme yolunda ve etkin kümede çekirdek–genişletme ve genişletme–genişletme çiftleri de kullanılır.
  const pairByKey = new Map();
  const pairsByCc = new Map();
  for (const p of lookalikes) {
    pairByKey.set(p.key, p);
    for (const cc of [p.a.cc, p.b.cc]) {
      if (!pairsByCc.has(cc)) pairsByCc.set(cc, []);
      pairsByCc.get(cc).push(p);
    }
  }
  for (const list of pairsByCc.values()) {
    list.sort((a, b) => b.similarity - a.similarity || a.key.localeCompare(b.key));
  }
  const inSet = (p, set) => (set === 'core'
    ? p.relevance === 2 && coreSet.has(p.a.cc) && coreSet.has(p.b.cc)
    : activeSet.has(p.a.cc) && activeSet.has(p.b.cc));

  // Sahne ipuçları yalnızca çekirdek 50 ülke için kayıtlıdır; genişletme ülkelerinin sahne kaydı yoktur.
  const scene = createScene(raw, coreSet);
  const units = buildUnits(raw, core, active);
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

  function neighboursOf(cc, set = 'core') {
    const allowed = set === 'core' ? coreSet : activeSet;
    return (dataset.neighbours.get(cc) || []).filter((n) => allowed.has(n));
  }

  function pairsFor(cc, set = 'core') {
    return (pairsByCc.get(cc) || []).filter((p) => inSet(p, set));
  }

  function otherOf(pair, cc) {
    return pair.a.cc === cc ? pair.b.cc : pair.a.cc;
  }

  // Ülke + öğrenme komşuları + en benzer çiftler.
  function compareSet(cc, set = 'core') {
    const out = [cc];
    for (const n of neighboursOf(cc, set)) if (!out.includes(n)) out.push(n);
    for (const p of pairsFor(cc, set)) {
      const o = otherOf(p, cc);
      if (!out.includes(o)) out.push(o);
    }
    return out;
  }

  function unitPool(unit) {
    const set = unit.set === 'expansion' ? 'active' : 'core';
    return uniq(unit.countries.flatMap((cc) => compareSet(cc, set)));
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
  function plateModel(cc, side = 'arka', variant = null) {
    const key = `${cc}:${side}:${variant ? variant.id : ''}`;
    if (!modelCache.has(key)) modelCache.set(key, describePlate(profiles[cc], side, variant));
    return modelCache.get(key);
  }

  function plateLabels(cc, side = 'arka') {
    return plateModel(cc, side).labels;
  }

  // Ön plaka yalnızca arkadan farklıysa çizilir (ör. Birleşik Krallık: ön beyaz, arka sarı).
  // Varyant verildiğinde fark, o varyantın renklerine göre hesaplanır.
  function sidesFor(cc, variant = null) {
    const rear = plateModel(cc, 'arka', variant);
    const front = plateModel(cc, 'on', variant);
    const differs = rear.bg !== front.bg || rear.fg !== front.fg;
    const hard = hardValue(matrix, cc, 'on_arka_farkli');
    return differs || (hard && hard.value === 'evet') ? ['arka', 'on'] : ['arka'];
  }

  // ---------- plaka varyantları ----------
  const variantCache = new Map();
  function variantsFor(cc) {
    if (!variantCache.has(cc)) variantCache.set(cc, plateVariants(profiles[cc], dataset.classLabel));
    return variantCache.get(cc);
  }

  function allVariants() {
    return active.flatMap((cc) => variantsFor(cc));
  }

  // Varyant, çizilen plakada gerçekten bir fark yaratıyor mu? (En az bir çizilen tarafta renk ya da şerit değişmeli.)
  function variantVisible(variant) {
    return sidesFor(variant.cc, variant).some((side) => {
      const a = plateModel(variant.cc, side, variant);
      const b = plateModel(variant.cc, side);
      return a.bg !== b.bg || a.fg !== b.fg || a.band.kind !== b.band.kind;
    });
  }

  // Başka bir ülke, aynı zemin/yazı rengini özel araçta ya da bir varyant bağlamında taşıyor mu? (Tuzak seçenek.)
  function sharesColour(other, variant) {
    const sides = variant.side === 'on' ? ['on'] : variant.side === 'arka' ? ['arka'] : ['arka', 'on'];
    return sides.some((side) => profileHasColours(profiles[other], side, variant.bg, variant.fg));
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

  const photosByCc = new Map();
  for (const p of raw.photos || []) {
    if (!photosByCc.has(p.cc)) photosByCc.set(p.cc, []);
    photosByCc.get(p.cc).push(p);
  }
  const photosFor = (cc) => photosByCc.get(cc) || [];

  const REGION_BUCKET = {
    'east-asia': 'asya', 'se-asia': 'asya', 'south-asia': 'asya',
    'gen-dogu-asya': 'asya', 'gen-guneydogu-asya': 'asya',
    'islands-english': 'avrupa', 'western-europe': 'avrupa', mediterranean: 'avrupa',
    'german-alpine': 'avrupa', nordics: 'avrupa', 'central-east': 'avrupa', cyrillic: 'avrupa',
    'gen-akdeniz': 'avrupa', 'gen-kuzey': 'avrupa', 'gen-orta-avrupa': 'avrupa',
    'gen-dogu-avrupa': 'avrupa', 'gen-balkanlar': 'avrupa',
    andean: 'amerika', 'southern-cone': 'amerika', brazil: 'amerika',
    'central-america': 'amerika', 'north-america': 'amerika', 'gen-latam': 'amerika',
    africa: 'diger', oceania: 'diger', 'gen-afrika': 'diger',
  };
  const regionBucketOf = (cc) => {
    const u = unitOfCc.get(cc);
    if (cc === 'MN') return 'asya';
    if (cc === 'IL' || cc === 'CY') return 'avrupa';
    return (u && REGION_BUCKET[u.id]) || 'diger';
  };

  const scriptGuide = raw.scriptGuide || [];
  const scriptById = new Map(scriptGuide.map((x) => [x.id, x]));
  const solarRules = raw.solarRules || [];
  const latitudes = raw.latitudes || {};
  const countryObs = raw.countryObs || {};
  const comparisons = raw.comparisons || [];
  const rawFingerprints = raw.fingerprints || {};

  function latitudeOf(cc) {
    if (latitudes[cc]) return latitudes[cc];
    const b = regionBucketOf(cc);
    if (b === 'avrupa' || b === 'asya') return { eq: 'north', trop: 'outside', min: null, max: null };
    return { eq: 'unknown', trop: 'unknown', min: null, max: null };
  }

  function solarLabelOf(cc) {
    const lat = latitudeOf(cc);
    if (lat.eq === 'north') return 'Kuzey Yarımküre · Güneş güneyde';
    if (lat.eq === 'south') return 'Güney Yarımküre · Güneş kuzeyde';
    if (lat.eq === 'crosses') return 'Ekvator kuşağı · Güneş tepeye yakın';
    return 'Konum / yarımküre bağlama göre değişir';
  }

  function fingerprintOf(cc) {
    const curated = rawFingerprints[cc];
    const side = traffic.get(cc)?.side || 'sag';
    const sideText = side === 'sol' ? 'Soldan trafik' : 'Sağdan trafik';
    if (curated) {
      return {
        cc,
        curated: true,
        side,
        sideText,
        solar_tr: solarLabelOf(cc),
        eq: latitudeOf(cc).eq,
        ...curated,
      };
    }
    const p = profiles[cc];
    const front = p && p.front ? valueLabel('on_zemin', p.front.bg) : '—';
    const rear = p && p.rear ? valueLabel('arka_zemin', p.rear.bg) : '—';
    const band = p && p.band_left && p.band_left.present === 'evet'
      ? `solda ${valueLabel('sol_serit_renk', p.band_left.color)} şerit`
      : 'sol şerit yok';
    const plakaText = front === rear
      ? `Ön/arka ${front.toLocaleLowerCase('tr')} zemin, ${band}.`
      : `Ön ${front.toLocaleLowerCase('tr')}, arka ${rear.toLocaleLowerCase('tr')} zemin, ${band}.`;
    const feats = scene.featuresOf(cc);
    const dilFeat = feats.find((f) => f.box === 'yazi');
    const envFeat = feats.find((f) => f.box !== 'yazi');
    const bucket = regionBucketOf(cc);
    const themeMap = { avrupa: 'panel_east_eu', asya: 'se_asia_tropical', amerika: 'latam_brick', diger: 'outback_aus' };
    return {
      cc,
      curated: false,
      side,
      sideText,
      solar_tr: solarLabelOf(cc),
      eq: latitudeOf(cc).eq,
      plaka_ozet_tr: plakaText,
      dil_sekil_tr: dilFeat ? dilFeat.value_tr : 'Yerel tabela ve sokak yazılarıyla destekle.',
      mimari_tr: envFeat ? envFeat.clues[0].observation_tr : 'Yerel sokak dokusu, tabela rengi ve plaka oranı ile doğrula.',
      cevre_tr: `${sideText}; plaka rengi, şerit yerleşimi ve yerel yol işaretlerini birlikte oku.`,
      yapistir_tr: `${sideText} + ${plakaText.replace(/\.$/, '')} → ${nameOf(cc)}!`,
      house_theme: themeMap[bucket] || 'panel_east_eu',
      script_id: null,
    };
  }

  function comparisonsFor(cc) {
    return comparisons.filter((c) => c.countries.includes(cc));
  }

  return {
    raw,
    dataset,
    matrix,
    core,
    coreSet,
    expansion,
    expansionSet,
    active,
    activeSet,
    traffic,
    trafficObs,
    scene,
    photosFor,
    regionBucketOf,
    scriptGuide,
    scriptById: (id) => scriptById.get(id) || null,
    solarRules,
    latitudeOf,
    solarLabelOf,
    countryObsOf: (cc) => countryObs[cc] || [],
    comparisonsFor,
    fingerprintOf,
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
    variantsFor,
    allVariants,
    variantVisible,
    sharesColour,
    hasRegionCue,
    labelAnswer,
    labelNote,
    hardValue: (cc, trait) => hardValue(matrix, cc, trait),
  };
}
