// Eleme motoru (DOM'dan bağımsız).
// Gözlemler: [{ trait, value }] -> her ülke için karar, gerekçe izi ve sonraki ipucu önerisi.

import { getCell, STATUS_RANK } from './traits.js';

export const OUTCOME = {
  destek: { label_tr: 'destekler', mark: '✓', rank: 3 },
  'olası': { label_tr: 'olası', mark: '~', rank: 2 },
  bilinmiyor: { label_tr: 'bilinmiyor', mark: '·', rank: 0 },
  şüpheli: { label_tr: 'doğrulanmalı', mark: '?', rank: -1 },
  çelişki: { label_tr: 'çelişki', mark: '!', rank: -2 },
  zayıf_çelişki: { label_tr: 'zayıf çelişki', mark: '!', rank: -1.5 },
  elenir: { label_tr: 'elenir', mark: '✗', rank: -3 },
};

const SCORE = {
  always: 3,
  usually: 2,
  sometimes: 1,
  rare: 0.5,
};

const CONTEXT_KINDS = new Set(['special', 'legacy', 'variant']);

// Bir hücrenin gözlem karşısındaki sonucu.
export function verdictFor(cell) {
  if (!cell || cell.status === 'unknown') return { outcome: 'bilinmiyor', contexts: [] };
  const ctx = (cell.contexts || []).filter((c) => CONTEXT_KINDS.has(c.kind));
  if (cell.status === 'never') {
    if (ctx.length) {
      const strong = ctx.some((c) => (STATUS_RANK[c.status] ?? 0) >= STATUS_RANK.sometimes);
      return { outcome: strong ? 'çelişki' : 'zayıf_çelişki', contexts: ctx };
    }
    if (cell.certainty === 'yüksek') return { outcome: 'elenir', contexts: [] };
    if (cell.certainty === 'orta') return { outcome: 'şüpheli', contexts: [] };
    return { outcome: 'bilinmiyor', contexts: [] };
  }
  if (cell.status === 'always' || cell.status === 'usually') return { outcome: 'destek', contexts: ctx };
  return { outcome: 'olası', contexts: ctx };
}

export function evaluateCountry(matrix, cc, observations) {
  const verdicts = observations.map((o) => {
    const cell = getCell(matrix, cc, o.trait, o.value);
    const v = verdictFor(cell);
    return {
      trait: o.trait,
      value: o.value,
      outcome: v.outcome,
      status: cell.status,
      certainty: cell.certainty,
      contexts: v.contexts,
      note_tr: cell.contexts && cell.contexts.length ? cell.contexts[cell.contexts.length - 1].note_tr : undefined,
    };
  });
  const eliminated = verdicts.some((v) => v.outcome === 'elenir');
  let score = 0;
  for (const v of verdicts) {
    if (v.outcome === 'destek' || v.outcome === 'olası') score += SCORE[v.status] ?? 0;
    else score += OUTCOME[v.outcome].rank;
  }
  const hasConflict = verdicts.some((v) => v.outcome === 'çelişki' || v.outcome === 'zayıf_çelişki');
  const hasDoubt = verdicts.some((v) => v.outcome === 'şüpheli');
  const hasUnknown = verdicts.some((v) => v.outcome === 'bilinmiyor');
  let quality = 'güçlü';
  if (hasConflict || hasDoubt) quality = 'zayıf';
  else if (hasUnknown) quality = 'orta';
  return { cc, verdicts, eliminated, score, quality };
}

export function evaluate(matrix, observations, options = {}) {
  const codes = options.countries || matrix.active;
  const rows = codes.map((cc) => evaluateCountry(matrix, cc, observations));
  const nameOf = (cc) => matrix.profiles[cc].name_tr;
  const candidates = rows
    .filter((r) => !r.eliminated)
    .sort((a, b) => b.score - a.score || nameOf(a.cc).localeCompare(nameOf(b.cc), 'tr'));
  const eliminated = rows
    .filter((r) => r.eliminated)
    .sort((a, b) => nameOf(a.cc).localeCompare(nameOf(b.cc), 'tr'));
  const flagged = candidates.filter((r) => r.quality === 'zayıf');
  const compatible = candidates.filter((r) => r.quality !== 'zayıf');
  return {
    observations,
    rows,
    candidates,
    eliminated,
    flagged,
    compatible,
    contradiction: findContradictions(matrix, observations, codes),
    suggestions: suggestNext(matrix, candidates, observations, codes),
  };
}

// Bir ülke, verilen gözlemlerin hepsiyle "uyumlu" mu?
// Uyumlu = her gözlem için destek, olası veya bilinmiyor sonucu (çelişki ve doğrulanmalı hariç).
export function isCompatible(matrix, cc, observations) {
  return observations.every((o) => {
    const outcome = verdictFor(getCell(matrix, cc, o.trait, o.value)).outcome;
    return outcome === 'destek' || outcome === 'olası' || outcome === 'bilinmiyor';
  });
}

// Gözlemler birbiriyle çelişiyor mu? (Hiçbir ülke hepsini birden taşımıyor.)
export function findContradictions(matrix, observations, codes) {
  if (observations.length < 2) return [];
  if (codes.some((cc) => isCompatible(matrix, cc, observations))) return [];
  const pairs = [];
  for (let i = 0; i < observations.length; i += 1) {
    for (let j = i + 1; j < observations.length; j += 1) {
      const pair = [observations[i], observations[j]];
      if (!codes.some((cc) => isCompatible(matrix, cc, pair))) pairs.push(pair);
    }
  }
  if (pairs.length) return pairs;
  return [[...observations]];
}

// Adayları en çok bölen, henüz gözlenmemiş ipuçları.
export function suggestNext(matrix, candidates, observations, codes, limit = 3) {
  if (candidates.length < 2) return [];
  const seen = new Set(observations.map((o) => o.trait));
  const traits = Object.keys(matrix.cells[codes[0]]);
  const out = [];
  for (const trait of traits) {
    if (seen.has(trait)) continue;
    const values = Object.keys(matrix.cells[codes[0]][trait]);
    const breakdown = values
      .map((value) => {
        let elim = 0;
        let flag = 0;
        let support = 0;
        for (const r of candidates) {
          const o = verdictFor(getCell(matrix, r.cc, trait, value)).outcome;
          if (o === 'elenir') elim += 1;
          else if (o === 'şüpheli' || o === 'çelişki' || o === 'zayıf_çelişki') flag += 1;
          else if (o === 'destek') support += 1;
        }
        return { value, elim, flag, support };
      })
      .sort((a, b) => b.elim - a.elim || b.flag - a.flag);
    const power = breakdown[0].elim;
    if (power === 0) continue;
    // En yaygın değerin dışarıda bıraktığı aday sayısı da ayırt ediciliği gösterir.
    const total = candidates.length;
    const spread = total - Math.max(...breakdown.map((b) => b.support));
    out.push({ trait, power, spread, breakdown });
  }
  out.sort((a, b) => b.power - a.power || b.spread - a.spread);
  return out.slice(0, limit);
}

// Kullanıcının işaretine göre doğru mu?
// mark: 'kalır' | 'şüpheli' | 'elenir'
export function judgeMark(outcome, mark) {
  if (outcome === 'elenir') return mark === 'elenir' ? 'doğru' : 'kaçırıldı';
  if (outcome === 'çelişki' || outcome === 'zayıf_çelişki' || outcome === 'şüpheli') {
    if (mark === 'elenir') return 'hatalı';
    return mark === 'şüpheli' ? 'doğru' : 'kabul';
  }
  // destek / olası / bilinmiyor
  if (mark === 'elenir') return 'hatalı';
  return mark === 'kalır' ? 'doğru' : 'kabul';
}
