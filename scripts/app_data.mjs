// Uygulamanın veri yükü: profiller, kaynaklar, ipuçları, gözlemler, komşular,
// karıştırılabilir çiftler ve plaka şemaları. Hem derleme hem testler kullanır.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

function encodePhoto(relPath) {
  const full = join(ROOT, relPath);
  if (!existsSync(full)) return null;
  try {
    const buf = execFileSync('convert', [full, '-resize', '560x380>', '-strip', '-quality', '74', 'jpeg:-'], {
      maxBuffer: 2 * 1024 * 1024,
    });
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return `data:image/jpeg;base64,${readFileSync(full).toString('base64')}`;
  }
}

// Türetilmiş çift dosyası tam sürümde saklanır; uygulamaya yalnızca gereken alanlar girer.
function slimPair(p) {
  return {
    key: p.key,
    a: p.a,
    b: p.b,
    relevance: p.relevance,
    similarity: p.similarity,
    comparable: p.both_known_traits,
    shared_count: p.shared_count,
    distinguishable: p.distinguishable,
    discriminators: p.discriminators.slice(0, 3).map((d) => ({
      trait: d.trait,
      observer: d.observer,
      value: d.value,
      value_label_tr: d.value_label_tr,
      other: d.other,
      other_outcome: d.other_outcome,
    })),
    direct_reads: p.direct_reads,
    test_shown_tr: p.test_shown_tr,
  };
}

export function loadRaw() {
  const profiles = readJson('data/plates/profiles.json');
  const sources = readJson('data/plates/sources.json');
  const traits = readJson('data/traits/plaka.json');
  const observations = readJson('data/observations.json')
    .filter((o) => o.category === 'plaka')
    .map((o) => ({
      id: o.id,
      country_code: o.country_code,
      observation_tr: o.observation_tr,
      caveat_tr: o.caveat_tr,
      strength: o.strength,
      effect: o.effect,
      review_status: o.review_status,
      visual_status: o.visual_status,
      visual_evidence_note_tr: o.visual_evidence_note_tr,
      source_ids: o.source_ids,
      image: o.image,
    }));
  // Sahne ipuçları (levha ve yazı; ileride direk ve yol çizgisi): öğretim verisi ve gözlem kayıtları.
  const scene = readJson('data/learning/sahne-ipuclari.json');
  const allObservations = readJson('data/observations.json');
  const observationById = new Map(allObservations.map((o) => [o.id, o]));
  const clueIds = [...new Set(scene.features.flatMap((f) => f.clues))];
  const sceneObservations = clueIds.map((id) => {
    const o = observationById.get(id);
    if (!o) throw new Error(`Sahne ipucu gözlemi bulunamadı: ${id}`);
    return {
      id: o.id,
      country_code: o.country_code,
      category: o.category,
      observation_tr: o.observation_tr,
      caveat_tr: o.caveat_tr,
      strength: o.strength,
      scope: o.scope,
      region_tr: o.region_tr,
      source_ids: o.source_ids,
    };
  });
  const generalSources = readJson('data/sources.json');
  const sceneSources = {};
  for (const o of sceneObservations) {
    for (const sid of o.source_ids) {
      const src = generalSources.find((x) => x.id === sid);
      if (src && src.url) sceneSources[sid] = { id: src.id, title: src.title, url: src.url, type: src.type };
    }
  }
  const neighbours = readJson('data/relations/confusion-neighbours.json');
  const lookalikes = readJson('data/plates/lookalikes.json').pairs.map(slimPair);
  // Eğitim yolu ve ders iskeleti (ürün tasarımı: docs/URUN-TASARIMI.md).
  const path = readJson('data/learning/path.json');
  const traffic = readJson('data/learning/trafik-yonu.json');
  const clusters = readJson('data/learning/clusters.json');
  // Genişletme kümesi (36 ülke) çekirdek kümelerden ayrı tutulur; sırası path.json içindedir.
  const expansionClusters = readJson('data/learning/expansion-clusters.json');
  // Trafik yönü gözlemleri ders metinleri için ayrı tutulur; plaka gözlemleriyle karışmaz.
  const trafficObservations = readJson('data/observations.json')
    .filter((o) => o.category === 'trafik_yonu')
    .map((o) => ({
      id: o.id,
      country_code: o.country_code,
      observation_tr: o.observation_tr,
      caveat_tr: o.caveat_tr,
      strength: o.strength,
      source_ids: o.source_ids,
    }));
  const diagrams = {};
  for (const o of observations) {
    if (o.image && existsSync(join(ROOT, o.image))) diagrams[o.id] = readFileSync(join(ROOT, o.image), 'utf8');
  }
  const photoManifest = existsSync(join(ROOT, 'data/photo-manifest.json')) ? readJson('data/photo-manifest.json') : [];
  const photos = photoManifest.map((p) => {
    const obs = observationById.get(p.clue_id);
    if (!obs) return null;
    const dataUri = encodePhoto(p.local_file);
    if (!dataUri) return null;
    return {
      id: p.id,
      clue_id: p.clue_id,
      cc: obs.country_code,
      category: obs.category,
      observation_tr: obs.observation_tr,
      note_tr: p.review_note_tr || '',
      author: p.author || '',
      license: p.license || '',
      source_page: p.source_page || '',
      data_uri: dataUri,
    };
  }).filter(Boolean);
  const scriptGuide = readJson('data/learning/script-guide.json');
  const fingerprints = readJson('data/learning/vibe-fingerprints.json');
  const solarRules = readJson('data/learning/solar-rules.json').map((r) => ({
    id: r.id,
    title_tr: r.title_tr,
    explanation_tr: r.explanation_tr,
    kind: r.kind,
  }));
  const latitudesRaw = readJson('data/geography/country-latitudes.json');
  const latitudes = {};
  for (const row of latitudesRaw) {
    latitudes[row.country_code] = {
      eq: row.equator_relation,
      trop: row.tropical_relation,
      min: Math.round(row.latitude_min * 10) / 10,
      max: Math.round(row.latitude_max * 10) / 10,
    };
  }
  const comparisons = readJson('data/relations/comparisons.json').map((c) => ({
    id: c.id,
    countries: c.countries,
    category: c.category,
    distinction_tr: c.distinction_tr,
  }));
  const KEEP_CATS = new Set(['mimari', 'peyzaj', 'dil', 'levha', 'direk', 'yol_cizgisi', 'sokak', 'altyapi']);
  const countryObs = {};
  for (const o of allObservations) {
    if (!KEEP_CATS.has(o.category)) continue;
    (countryObs[o.country_code] ||= []).push({
      id: o.id,
      cat: o.category,
      text: o.observation_tr,
      strength: o.strength,
      region: o.region_tr || null,
    });
  }
  const accessed = sources.sources.map((s) => s.accessed_on).sort();
  return {
    profiles,
    sources,
    traits,
    observations,
    neighbours,
    lookalikes,
    path,
    traffic,
    clusters,
    expansionClusters,
    trafficObservations,
    scene,
    sceneObservations,
    sceneSources,
    diagrams,
    photos,
    scriptGuide,
    fingerprints,
    solarRules,
    latitudes,
    comparisons,
    countryObs,
    meta: {
      accessed_on: accessed[accessed.length - 1] || '',
      lookalike_count: lookalikes.length,
      observation_count: observations.length,
      photo_count: photos.length,
      total_country_obs: allObservations.length,
    },
  };
}
