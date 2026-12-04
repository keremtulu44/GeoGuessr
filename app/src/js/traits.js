// İpucu matrisi türetimi (DOM'dan bağımsız).
// data/plates/profiles.json + data/traits/plaka.json -> ülke × ipucu × değer hücreleri.
//
// Hücre: { status, certainty, contexts: [{kind, label_tr, status, note_tr?}] }
// status  : always | usually | sometimes | rare | never | unknown
// certainty: yüksek | orta | düşük
// contexts : hücrenin hangi bağlamda görüldüğü (özel araç, ticari, eski plaka vb.)

export const STATUS_RANK = { always: 5, usually: 4, sometimes: 3, rare: 2, never: 1, unknown: 0 };
export const CERT_RANK = { 'yüksek': 3, 'orta': 2, 'düşük': 1 };

const COLOUR_TRAITS = {
  on_zemin: { side: 'front', key: 'bg' },
  on_yazi: { side: 'front', key: 'fg' },
  arka_zemin: { side: 'rear', key: 'bg' },
  arka_yazi: { side: 'rear', key: 'fg' },
};
const LEFT_BANDS = ['yok', 'ab', 'ulke_kodu'];
const TOP_BANDS = ['yok', 'mercosur'];
const SHAPES = ['uzun', 'orta', 'kısa'];
const SCRIPTS = ['latin', 'kanji', 'hiragana', 'hangul', 'hanzi', 'khmer', 'tay', 'kiril', 'ibrani', 'arap'];

function newCell(status, certainty) {
  return { status, certainty, contexts: [] };
}

function raise(cell, status, certainty, context) {
  const rNew = STATUS_RANK[status] ?? 0;
  const rOld = STATUS_RANK[cell.status] ?? 0;
  if (rNew > rOld) {
    cell.status = status;
    cell.certainty = certainty;
  } else if (rNew === rOld && (CERT_RANK[certainty] ?? 0) > (CERT_RANK[cell.certainty] ?? 0)) {
    cell.certainty = certainty;
  }
  if (context) cell.contexts.push(context);
}

function strongest(statuses) {
  return statuses.reduce((a, b) => ((STATUS_RANK[a] ?? 0) >= (STATUS_RANK[b] ?? 0) ? a : b));
}

function weakest(statuses) {
  return statuses.reduce((a, b) => ((STATUS_RANK[a] ?? 0) <= (STATUS_RANK[b] ?? 0) ? a : b));
}

function sideApplies(side, entrySide) {
  if (!entrySide || entrySide === 'ikisi') return true;
  return (entrySide === 'on' && side === 'front') || (entrySide === 'arka' && side === 'rear');
}

function contextEntries(profile) {
  const out = [];
  for (const s of profile.special || []) {
    if (s.kind === 'serit') continue;
    out.push({
      kind: 'special',
      label_tr: s.class,
      status: s.status,
      note_tr: s.note_tr,
      bg: s.bg,
      fg: s.fg,
      side: s.side,
    });
  }
  for (const l of profile.legacy || []) {
    out.push({
      kind: 'legacy',
      label_tr: l.what_tr,
      status: l.status,
      note_tr: l.what_tr,
      bg: l.bg,
      fg: l.fg,
      side: l.side,
    });
  }
  return out;
}

function deriveColours(cells, profile, colours) {
  const priv = profile.private;
  const cert = priv.certainty || profile.certainty;
  const ctxEntries = contextEntries(profile);
  for (const [traitId, { side, key }] of Object.entries(COLOUR_TRAITS)) {
    const t = (cells[traitId] = {});
    for (const e of priv[side] || []) {
      const v = e[key];
      if (!v) continue;
      const cell = (t[v] ||= newCell('unknown', cert));
      raise(cell, e.status, cert, { kind: 'ozel', label_tr: 'özel araç', status: e.status, note_tr: e.note_tr });
    }
    for (const c of colours) {
      if (!t[c]) t[c] = priv.exhaustive ? newCell('never', cert) : newCell('unknown', 'düşük');
    }
    for (const c of ctxEntries) {
      const v = c[key];
      if (!v || !sideApplies(side, c.side)) continue;
      const cell = (t[v] ||= newCell('unknown', cert));
      cell.contexts.push({ kind: c.kind, label_tr: c.label_tr, status: c.status, note_tr: c.note_tr });
    }
  }
}

function comboMap(entries) {
  const m = new Map();
  for (const e of entries || []) {
    const k = `${e.bg}|${e.fg}`;
    if (!m.has(k) || STATUS_RANK[e.status] > STATUS_RANK[m.get(k)]) m.set(k, e.status);
  }
  return m;
}

function deriveFrontRearDiff(cells, profile) {
  const priv = profile.private;
  const cert = priv.certainty || profile.certainty;
  const F = comboMap(priv.front);
  const R = comboMap(priv.rear);
  const shared = [...F.keys()].filter((k) => R.has(k));
  const unique = [...[...F.keys()].filter((k) => !R.has(k)), ...[...R.keys()].filter((k) => !F.has(k))];
  const t = (cells.on_arka_farkli = { evet: newCell('unknown', 'düşük'), hayır: newCell('unknown', 'düşük') });
  if (!F.size || !R.size) return;
  if (unique.length) {
    const st = weakest(unique.map((k) => F.get(k) ?? R.get(k)));
    raise(t.evet, st, cert, { kind: 'ozel', label_tr: 'özel araç', status: st });
    if (shared.length) {
      const st2 = strongest(shared.map((k) => F.get(k)));
      raise(t['hayır'], st2, cert, { kind: 'ozel', label_tr: 'özel araç', status: st2 });
    } else if (priv.exhaustive) {
      raise(t['hayır'], 'never', cert);
    }
  } else {
    const st = strongest([...F.values()]);
    raise(t['hayır'], st, cert, { kind: 'ozel', label_tr: 'özel araç', status: st });
    if (priv.exhaustive) raise(t.evet, 'never', cert);
  }
  const frontBgs = new Set((priv.front || []).map((e) => e.bg));
  const rearBgs = new Set((priv.rear || []).map((e) => e.bg));
  for (const c of contextEntries(profile)) {
    if (!c.bg) continue;
    const sides = [];
    if (sideApplies('front', c.side) && !frontBgs.has(c.bg)) sides.push('ön');
    if (sideApplies('rear', c.side) && !rearBgs.has(c.bg)) sides.push('arka');
    if (!sides.length) continue;
    t.evet.contexts.push({
      kind: c.kind,
      label_tr: c.label_tr,
      status: c.status,
      note_tr: `${c.note_tr || ''} (${sides.join(' ve ')} plaka)`.trim(),
    });
  }
}

function deriveBands(cells, profile) {
  const band = profile.band || { kind: 'bilinmiyor', status: 'unknown', certainty: 'düşük' };
  const cert = band.certainty || profile.certainty;
  const serit = (cells.serit = {});
  const ust = (cells.ust_bant = {});
  for (const k of LEFT_BANDS) serit[k] = newCell('unknown', 'düşük');
  for (const k of TOP_BANDS) ust[k] = newCell('unknown', 'düşük');
  if (band.kind === 'bilinmiyor') return;
  const main = { kind: 'guncel', label_tr: 'güncel plaka', status: band.status, note_tr: band.note_tr };
  if (band.kind === 'mercosur') {
    raise(ust.mercosur, band.status, cert, main);
    raise(ust.yok, 'never', cert);
    raise(serit.yok, band.status, cert, main);
    for (const k of LEFT_BANDS) if (k !== 'yok') raise(serit[k], 'never', cert);
  } else {
    raise(serit[band.kind], band.status, cert, main);
    for (const k of LEFT_BANDS) if (k !== band.kind) raise(serit[k], 'never', cert);
    raise(ust.yok, 'always', cert);
    raise(ust.mercosur, 'never', cert);
  }
  for (const v of band.variants || []) {
    const ctx = { kind: 'variant', label_tr: 'diğer plakalar', status: v.status, note_tr: v.note_tr };
    if (v.kind === 'mercosur') {
      raise(ust.mercosur, v.status, cert, ctx);
    } else {
      raise(serit[v.kind], v.status, cert, ctx);
      if (band.kind === 'mercosur' && v.kind === 'yok') raise(ust.yok, v.status, cert, ctx);
    }
  }
}

function derivePresence(cells, traitId, where, status, cert, note) {
  const t = (cells[traitId] = { var: newCell('unknown', 'düşük'), yok: newCell('unknown', 'düşük') });
  if (!where || where === 'bilinmiyor') return;
  const ctx = { kind: 'guncel', label_tr: 'güncel plaka', status, note_tr: note };
  if (where === 'yok') {
    raise(t.yok, status, cert, ctx);
    raise(t.var, 'never', cert);
  } else {
    raise(t.var, status, cert, ctx);
    raise(t.yok, 'never', cert);
  }
}

function deriveShape(cells, traitId, main, alt, cert) {
  const t = (cells[traitId] = {});
  for (const k of SHAPES) t[k] = newCell('unknown', 'düşük');
  if (!main || main === 'bilinmiyor') return;
  for (const k of SHAPES) if (k !== main) raise(t[k], 'never', cert);
  raise(t[main], 'always', cert, { kind: 'guncel', label_tr: 'güncel plaka', status: 'always' });
  for (const a of alt || []) {
    if (a === main || !t[a]) continue;
    raise(t[a], 'sometimes', cert, { kind: 'variant', label_tr: 'diğer biçim', status: 'sometimes' });
  }
}

// Plakadaki ülke kodu: şerit kodu (band.code), bant dışı kod etiketi (code_label) veya "yok".
function deriveCode(cells, profile, codeValues) {
  const t = (cells.kod = {});
  for (const v of codeValues) t[v] = newCell('unknown', 'düşük');
  const band = profile.band || {};
  const label = profile.code_label;
  const bandKnown = band.kind && band.kind !== 'bilinmiyor';
  if (!bandKnown && !label) return;
  const cert = band.certainty || profile.certainty;
  const ctx = { kind: 'guncel', label_tr: 'güncel plaka', status: band.status, note_tr: band.note_tr };
  const others = (neverCert) => {
    for (const v of codeValues) if (v !== 'yok' && !t[v].contexts.length) raise(t[v], 'never', neverCert);
  };
  if (bandKnown && band.code) {
    raise(t[band.code], band.status, cert, ctx);
    const noneVariant = (band.variants || []).find((v) => v.kind === 'yok');
    if (noneVariant) {
      raise(t.yok, noneVariant.status, cert, { kind: 'variant', label_tr: 'diğer plakalar', status: noneVariant.status, note_tr: noneVariant.note_tr });
    } else {
      raise(t.yok, 'never', cert);
    }
    for (const v of codeValues) if (v !== band.code && v !== 'yok') raise(t[v], 'never', cert);
    return;
  }
  if (label && label.text) {
    const codes = String(label.text)
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    const lcert = label.certainty || profile.certainty;
    for (const code of codes) {
      if (!t[code]) continue;
      raise(t[code], label.status, lcert, { kind: 'guncel', label_tr: 'plaka üzerindeki kod', status: label.status, note_tr: label.note_tr });
    }
    const st = STATUS_RANK[label.status] ?? 0;
    const inverse = st >= STATUS_RANK.usually ? 'never' : st === STATUS_RANK.sometimes ? 'sometimes' : 'usually';
    raise(t.yok, inverse, lcert);
    for (const v of codeValues) if (v !== 'yok' && !codes.includes(v)) raise(t[v], 'never', lcert);
    return;
  }
  raise(t.yok, band.status, cert, ctx);
  others(cert);
}

// Bölge kodu: seri içinde, ayrı etiket / kutu olarak ya da yok.
// Profilde "bilinmiyor" ise bütün hücreler bilinmiyor kalır; eski plaka bağlamları "asla" hücresini yumuşatır.
function deriveRegionCode(cells, profile, values) {
  const t = (cells.bolge_kodu = {});
  for (const v of values) t[v] = newCell('unknown', 'düşük');
  const rc = profile.region_code;
  if (!rc || rc === 'bilinmiyor' || !t[rc]) return;
  const cert = profile.region_code_certainty || 'orta';
  const status = profile.region_code_status || 'always';
  raise(t[rc], status, cert, { kind: 'guncel', label_tr: 'güncel plaka', status, note_tr: profile.region_code_note_tr });
  for (const v of values) if (v !== rc) raise(t[v], 'never', cert);
  for (const v of profile.region_code_variants || []) {
    if (!t[v.value]) continue;
    raise(t[v.value], v.status, cert, { kind: 'variant', label_tr: 'diğer plakalar', status: v.status, note_tr: v.note_tr });
  }
}

function deriveFrontPlate(cells, profile) {
  // "usually": kaynak ülkenin yalnız bir bölümünü doğruluyor olabilir; güven ayrı alanda tutulur.
  const cert = profile.front_required_certainty || profile.certainty;
  const c = (cells.on_plaka_yok = { evet: newCell('unknown', 'düşük') });
  if (profile.front_required === 'always' || profile.front_required === 'usually') {
    raise(c.evet, 'never', cert);
  } else if (profile.front_required === 'sometimes') {
    raise(c.evet, 'sometimes', cert, { kind: 'ozel', label_tr: 'ülkenin bir kısmında', status: 'sometimes' });
  }
}

function deriveScripts(cells, profile) {
  const cert = profile.certainty;
  const scripts = profile.scripts || [];
  const secondary = new Map((profile.scripts_secondary || []).map((s) => [s.script, s]));
  const t = (cells.yazi = {});
  for (const v of SCRIPTS) {
    if (scripts.includes(v)) {
      t[v] = newCell('always', cert);
      t[v].contexts.push({ kind: 'guncel', label_tr: 'güncel plaka', status: 'always' });
    } else if (secondary.has(v)) {
      const s = secondary.get(v);
      t[v] = newCell(s.status || 'sometimes', cert);
      t[v].contexts.push({ kind: 'ikincil', label_tr: 'ikincil yazı', status: s.status || 'sometimes', note_tr: s.note_tr });
    } else if (v === 'latin' && profile.latin_like_scripts) {
      t[v] = newCell('sometimes', cert);
      t[v].contexts.push({
        kind: 'not',
        label_tr: 'Latin gibi görünen Kiril',
        status: 'sometimes',
        note_tr: 'Kullanılan Kiril harfleri Latin harflerine benzer; plaka Latin gibi okunabilir.',
      });
    } else {
      t[v] = newCell(cert === 'yüksek' ? 'never' : 'unknown', cert === 'yüksek' ? cert : 'düşük');
    }
  }
}

export function deriveMatrix(dataset) {
  const colours = Object.keys(dataset.traits.colours);
  const cells = {};
  for (const cc of dataset.countries) {
    const p = dataset.profiles[cc];
    const c = (cells[cc] = {});
    deriveColours(c, p, colours);
    deriveFrontRearDiff(c, p);
    deriveBands(c, p);
    const codeTrait = dataset.traitById.get('kod');
    deriveCode(c, p, codeTrait ? codeTrait.values : []);
    derivePresence(c, 'ulke_adi', p.country_label.where, p.country_label.status, p.country_label.certainty, p.country_label.note_tr);
    derivePresence(c, 'bolge_adi', p.region_label.where, p.region_label.status, p.region_label.certainty, p.region_label.note_tr);
    const regionTrait = dataset.traitById.get('bolge_kodu');
    deriveRegionCode(c, p, regionTrait ? regionTrait.values : ['yok', 'seride', 'etiket']);
    derivePresence(c, 'arma', p.emblem.kind === 'yok' ? 'yok' : p.emblem.kind, p.emblem.status, p.emblem.certainty, p.emblem.note_tr);
    deriveShape(c, 'on_sekil', p.shape.front, p.shape.alt && p.shape.alt.front, p.shape.certainty);
    deriveShape(c, 'arka_sekil', p.shape.rear, p.shape.alt && p.shape.alt.rear, p.shape.certainty);
    deriveFrontPlate(c, p);
    deriveScripts(c, p);
  }
  // "eksik" kümesindeki ülkelerin plaka verisi yetersizdir; aday listesine katılmazlar.
  const active = dataset.countries.filter((cc) => dataset.profiles[cc].set !== 'eksik');
  return { countries: dataset.countries, active, profiles: dataset.profiles, cells };
}

export function getCell(matrix, cc, traitId, value) {
  const t = matrix.cells[cc] && matrix.cells[cc][traitId];
  return (t && t[value]) || { status: 'unknown', certainty: 'düşük', contexts: [] };
}

// Bir ülkenin bir ipucundaki en güçlü özel araç değeri (always > usually > ...).
export function likelyValue(matrix, cc, traitId) {
  const t = matrix.cells[cc][traitId];
  let best = null;
  for (const [value, cell] of Object.entries(t)) {
    if (cell.status === 'never' || cell.status === 'unknown') continue;
    if (!best || STATUS_RANK[cell.status] > STATUS_RANK[best.cell.status]) best = { value, cell };
  }
  return best;
}
