// Uygulamanın veri yükü: profiller, kaynaklar, ipuçları, gözlemler, komşular,
// karıştırılabilir çiftler ve plaka şemaları. Hem derleme hem testler kullanır.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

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
  const neighbours = readJson('data/relations/confusion-neighbours.json');
  const lookalikes = readJson('data/plates/lookalikes.json').pairs.map(slimPair);
  // Eğitim yolu ve ders iskeleti (ürün tasarımı: docs/URUN-TASARIMI.md).
  const path = readJson('data/learning/path.json');
  const traffic = readJson('data/learning/trafik-yonu.json');
  const clusters = readJson('data/learning/clusters.json');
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
    trafficObservations,
    diagrams,
    meta: {
      accessed_on: accessed[accessed.length - 1] || '',
      lookalike_count: lookalikes.length,
      observation_count: observations.length,
    },
  };
}
