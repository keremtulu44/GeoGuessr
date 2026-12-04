// Seviye belirleme testi (DOM'dan bağımsız): 24 soru, uyarlamalı.
// Doğru cevap birimi bir yukarı, yanlış cevap bir aşağı taşır. Sorular tanı, ayırt et ve
// "ilk nereye bakarsın" türlerinden gelir; bulanıklık yol ilerledikçe artar.
// Sonuç: yol sırasına göre yumuşatılmış yanılma oranı %30'u aşan ilk birim.

import { shuffle } from './core.js';
import { makeTani, makeAyirt, makeNereye } from './generate.js';

export const PLACEMENT_TOTAL = 24;
export const MISS_LIMIT = 0.3;
const KINDS = ['tani', 'ayirt', 'nereye'];

// Yumuşatılmış yanılma oranı (Jeffreys önseli): tek doğru cevap 0,25, tek yanlış 0,75 verir.
export function smoothedMiss(wrong, asked) {
  return (wrong + 0.5) / (asked + 1);
}

export function blurForPointer(pointer) {
  return pointer <= 6 ? 'net' : pointer <= 12 ? 'yari' : 'tam';
}

export function createPlacement(env, rng) {
  // Seviye belirleme çekirdek yolu ölçer: 17 çekirdek küme. Genişletme kümeleri yerleştirmeye girmez.
  const clusters = env.units.filter((u) => u.kind === 'cluster' && u.set === 'core');
  const state = { index: 0, pointer: 1, stats: {}, history: [] };

  function next() {
    if (state.index >= PLACEMENT_TOTAL) return null;
    const unit = clusters[state.pointer - 1];
    const kind = KINDS[state.index % KINDS.length];
    const blur = blurForPointer(state.pointer);
    const pool = env.unitPool(unit);
    const targets = shuffle(unit.countries, rng);
    let card = null;
    for (const t of [kind, 'tani']) {
      for (const cc of targets) {
        const o = { grid: 'faz1' };
        card = t === 'tani' ? makeTani(env, cc, pool, blur, rng, o)
          : t === 'ayirt' ? makeAyirt(env, cc, pool, blur, rng, o)
            : makeNereye(env, cc, pool, blur, rng, o);
        if (card) break;
      }
      if (card) break;
    }
    if (!card) throw new Error(`Seviye belirleme: ${unit.id} için soru üretilemedi`);
    card.placement = { n: state.index + 1, total: PLACEMENT_TOTAL, unitId: unit.id };
    return card;
  }

  function answer(card, correct) {
    const unit = clusters[state.pointer - 1];
    const s = (state.stats[unit.id] ||= { asked: 0, wrong: 0 });
    s.asked += 1;
    if (!correct) s.wrong += 1;
    state.history.push({ unitId: unit.id, correct: Boolean(correct) });
    state.pointer = correct ? Math.min(clusters.length, state.pointer + 1) : Math.max(1, state.pointer - 1);
    state.index += 1;
  }

  function result() {
    const rates = clusters.map((u) => {
      const s = state.stats[u.id] || { asked: 0, wrong: 0 };
      return { unitId: u.id, index: u.index, title_tr: u.title_tr, asked: s.asked, wrong: s.wrong, rate: smoothedMiss(s.wrong, s.asked) };
    });
    const visited = rates.filter((r) => r.asked > 0);
    const firstFail = visited.find((r) => r.rate > MISS_LIMIT);
    const highest = visited.length ? Math.max(...visited.map((r) => r.index)) : 1;
    const placedIndex = firstFail ? firstFail.index : highest + 1;
    const placed = clusters.find((u) => u.index === placedIndex) || null;
    return {
      placedIndex,
      placedUnitId: placed ? placed.id : null,
      placedTitle_tr: placed ? placed.title_tr : null,
      rates,
      asked: state.history.length,
      correct: state.history.filter((h) => h.correct).length,
    };
  }

  return { state, next, answer, result, total: PLACEMENT_TOTAL };
}
