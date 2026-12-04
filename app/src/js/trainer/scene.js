// Sahne ipuçları: levha ve yazı (Faz 2), ileride direk ve yol çizgisi (Faz 3). DOM'dan bağımsız.
//
// Kural: sahne ipucu ülkeyi elemez, destekler. Bütün gözlem kayıtları "destek adayı"dır ve tek
// kaynaklıdır; kaydı olmayan ülke için "bu özellik yok" denemez. Bu yüzden sahne ipuçları
// eleme tablosuna girmez. Puanlanan sahne kartlarında "tek doğru yanıt" şu anlama gelir:
// seçeneklerden yalnızca biri için bu değer kayıtlıdır; ötekilerin aynı ailede kayıtlı başka
// bir değeri vardır.

import { uniq } from './core.js';

export const BOX_OF_CATEGORY = { levha: 'levha', dil: 'yazi', direk: 'direk', yol_cizgisi: 'yol' };
export const BOX_LABEL = { levha: 'Levha', yazi: 'Yazı', direk: 'Direk', yol: 'Yol çizgisi' };
export const BOX_NOUN = { levha: 'levha', yazi: 'yazı', direk: 'direk', yol: 'yol çizgisi' };
export const SCENE_TRAIT_PREFIX = 'sahne:';

export function createScene(raw, coreSet) {
  const doc = raw.scene || { families: [], features: [] };
  const obsById = new Map((raw.sceneObservations || []).map((o) => [o.id, o]));
  const sourceById = raw.sceneSources || {};
  const familyById = new Map(doc.families.map((f) => [f.id, f]));

  const features = doc.features.map((f) => {
    const family = familyById.get(f.family);
    if (!family) throw new Error(`Sahne ailesi bulunamadı: ${f.family} (${f.id})`);
    const clues = f.clues.map((id) => {
      const o = obsById.get(id);
      if (!o) throw new Error(`Sahne gözlemi bulunamadı: ${id} (${f.id})`);
      return o;
    });
    const box = BOX_OF_CATEGORY[clues[0].category];
    if (!box) throw new Error(`Sahne kutusu bilinmiyor: ${clues[0].category} (${f.id})`);
    const sources = [];
    const seen = new Set();
    for (const c of clues) {
      for (const sid of c.source_ids) {
        const src = sourceById[sid];
        if (src && !seen.has(sid)) {
          seen.add(sid);
          sources.push(src);
        }
      }
    }
    return {
      id: f.id,
      familyId: family.id,
      family,
      kind: family.kind,
      lesson: f.lesson || family.lesson,
      box,
      value_tr: f.value_tr,
      draw: f.draw,
      usable: f.usable !== false,
      common: Boolean(f.common),
      regionGroup: f.region_group || null,
      region_tr: clues[0].region_tr || null,
      option: f.option !== false,
      clues,
      supports: uniq(clues.map((c) => c.country_code)),
      also: (f.also || []).filter((cc) => coreSet.has(cc)),
      contrasts: (f.contrasts || []).filter((c) => coreSet.has(c.cc)),
      sources,
    };
  });
  const featureById = new Map(features.map((f) => [f.id, f]));
  const byFamily = new Map();
  for (const f of features) {
    if (!byFamily.has(f.familyId)) byFamily.set(f.familyId, []);
    byFamily.get(f.familyId).push(f);
  }

  // Bir özelliğin "ilgili ülkeleri": destekledikleri, gösterebilenler ve uyarıda farklı denenler.
  function related(feature) {
    return uniq([...feature.supports, ...feature.also, ...feature.contrasts.map((c) => c.cc)]);
  }

  // Ülke kartı için: aynı ailede bu özellikten başka bir değeri kayıtlı olan ülkeler.
  function wrongCandidates(feature) {
    const blocked = new Set(related(feature));
    const out = [];
    for (const other of byFamily.get(feature.familyId) || []) {
      if (other === feature) continue;
      for (const cc of other.supports) if (coreSet.has(cc) && !blocked.has(cc) && !out.includes(cc)) out.push(cc);
    }
    return out;
  }

  // Bölge kartı için: aynı ülkede, başka bir bölge grubuna ait kayıtlar.
  function regionCandidates(feature) {
    const seen = new Set();
    const out = [];
    for (const other of features) {
      if (other === feature || other.kind !== 'bolge' || !other.usable || !other.option) continue;
      if (other.supports[0] !== feature.supports[0] || other.regionGroup === feature.regionGroup) continue;
      if (seen.has(other.regionGroup)) continue;
      seen.add(other.regionGroup);
      out.push({ group: other.regionGroup, label_tr: other.region_tr, feature: other });
    }
    return out;
  }

  // Plaka kartının sahne kutusu için: ülke kapsamında, puanlanabilir özellikler.
  function featuresFor(cc) {
    return features.filter((f) => f.kind === 'ulke' && f.usable && f.supports.includes(cc));
  }

  // Ülke kartında gösterilecek bütün kayıtlar (bölgesel ve puanlanmayanlar dahil).
  function featuresOf(cc) {
    return features.filter((f) => f.supports.includes(cc));
  }

  function featuresByLesson(lesson, kind = null) {
    return features.filter((f) => f.usable && f.lesson === lesson && (kind === null || f.kind === kind));
  }

  return {
    doc,
    families: doc.families,
    familyById,
    features,
    featureById,
    byFamily,
    related,
    wrongCandidates,
    regionCandidates,
    featuresFor,
    featuresOf,
    featuresByLesson,
  };
}

// Kartın kamusal alanlarında taşınan sahne ipucu (çizim tarifi ve kayıt kimlikleriyle birlikte).
export function sceneCue(feature) {
  return {
    kind: 'sahne',
    id: `${SCENE_TRAIT_PREFIX}${feature.id}`,
    trait: `${SCENE_TRAIT_PREFIX}${feature.familyId}`,
    box: feature.box,
    featureId: feature.id,
    familyId: feature.familyId,
    label_tr: feature.family.label_tr,
    value_tr: feature.value_tr,
    draw: feature.draw,
    common: feature.common,
    supports: [...feature.supports],
    also: [...feature.also],
    contrasts: feature.contrasts.map((c) => ({ ...c })),
    clueIds: feature.clues.map((c) => c.id),
    regionGroup: feature.regionGroup,
    region_tr: feature.region_tr,
  };
}

// Sahne ipucu karşısında ülkenin durumu. Hiçbir zaman "elenir" dönmez.
export function sceneOutcome(cue, cc) {
  if (cue.supports.includes(cc)) return 'destek';
  if (cue.also.includes(cc)) return 'olası';
  if (cue.contrasts.some((c) => c.cc === cc)) return 'çelişki';
  return 'bilinmiyor';
}

// Gerekçe için: kayıt metinleri ve uyarıları.
export function sceneRecords(feature) {
  return feature.clues.map((c) => ({
    id: c.id,
    text_tr: c.observation_tr,
    caveat_tr: c.caveat_tr,
    strength: c.strength,
  }));
}
