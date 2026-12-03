// Veri erişim katmanı (DOM'dan bağımsız).
// Ham JSON belgelerini alır, sorgulanabilir bir veri kümesine çevirir.

export function createDataset(raw) {
  const profiles = raw.profiles.profiles;
  const sourcesDoc = Array.isArray(raw.sources) ? { sources: raw.sources } : raw.sources;
  const sources = new Map(sourcesDoc.sources.map((s) => [s.id, s]));
  const observations = new Map((raw.observations || []).map((o) => [o.id, o]));
  const neighbours = new Map((raw.neighbours || []).map((n) => [n.country_code, n.compare_with]));
  const traits = raw.traits;
  const traitById = new Map(traits.traits.map((t) => [t.id, t]));
  const classLabels = traits.classes || {};

  const countries = Object.keys(profiles).sort((a, b) =>
    profiles[a].name_tr.localeCompare(profiles[b].name_tr, 'tr'),
  );
  // Profilin ISO2 kodu kendi alanında yok; çizim ve arama için eklenir.
  for (const cc of countries) profiles[cc].cc = cc;

  function valueLabel(traitId, value) {
    const trait = traitById.get(traitId);
    if (!trait) return value;
    const custom = trait.value_labels_tr && trait.value_labels_tr[value];
    if (custom) return custom;
    return value;
  }

  function classLabel(cls) {
    return classLabels[cls] || cls;
  }

  function sourceList(codes) {
    return (codes || []).map((id) => sources.get(id)).filter(Boolean);
  }

  function evidenceList(profile) {
    const ids = new Set(profile.evidence || []);
    for (const s of profile.special || []) for (const e of s.evidence || []) ids.add(e);
    for (const l of profile.legacy || []) for (const e of l.evidence || []) ids.add(e);
    return [...ids].map((id) => observations.get(id)).filter(Boolean);
  }

  return {
    profiles,
    sources,
    observations,
    neighbours,
    traits,
    traitById,
    countries,
    valueLabel,
    classLabel,
    sourceList,
    evidenceList,
  };
}
