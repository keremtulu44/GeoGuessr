// Drill vaka üretimi (DOM'dan bağımsız).

import { evaluateCountry, suggestNext, verdictFor } from './engine.js';
import { getCell, STATUS_RANK } from './traits.js';

// İpucu önceliği: önce arka plaka (en sık görülen), sonra düzen, en son biçim ve yazı.
export const CLUE_ORDER = [
  'arka_zemin',
  'arka_yazi',
  'serit',
  'on_arka_farkli',
  'on_zemin',
  'on_yazi',
  'ulke_adi',
  'bolge_adi',
  'bolge_kodu',
  'arma',
  'arka_sekil',
  'ust_bant',
  'on_sekil',
  'yazi',
  'on_plaka_yok',
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Ülkenin bir ipucuda "kesin" (her zaman / genellikle + yüksek güven) gösterdiği değer.
export function hardValue(matrix, cc, trait) {
  const t = matrix.cells[cc][trait];
  let best = null;
  for (const [value, cell] of Object.entries(t)) {
    if (cell.status !== 'always' && cell.status !== 'usually') continue;
    if (cell.certainty !== 'yüksek') continue;
    if (!best || STATUS_RANK[cell.status] > STATUS_RANK[best.cell.status]) best = { value, cell };
  }
  return best;
}

export function hardClues(matrix, cc) {
  const out = [];
  for (const trait of CLUE_ORDER) {
    const v = hardValue(matrix, cc, trait);
    if (v) out.push({ trait, value: v.value });
  }
  return out;
}

function pickGrid(matrix, dataset, target, pool, rng, size) {
  const clues = hardClues(matrix, target);
  const sim = new Map();
  for (const cc of pool) {
    if (cc === target) continue;
    let s = 0;
    for (const c of clues) {
      const o = verdictFor(getCell(matrix, cc, c.trait, c.value)).outcome;
      if (o === 'destek') s += 2;
      else if (o === 'olası') s += 1;
      else if (o === 'çelişki' || o === 'zayıf_çelişki') s += 0.5;
    }
    sim.set(cc, s);
  }
  const neighbours = (dataset.neighbours.get(target) || []).filter((cc) => pool.includes(cc));
  const bySim = [...sim.keys()].sort((a, b) => sim.get(b) - sim.get(a) || a.localeCompare(b));
  const chosen = [target];
  const push = (cc) => {
    if (!chosen.includes(cc) && chosen.length < size) chosen.push(cc);
  };
  for (const cc of neighbours.slice(0, 3)) push(cc);
  // En benzer ülkeler: ilk ipuçlarında elenmeyenler.
  const similar = bySim.filter((cc) => !chosen.includes(cc));
  const half = Math.floor((size - chosen.length) / 2);
  for (const cc of similar.slice(0, Math.max(half, 2))) push(cc);
  // Kalan yerleri karışık ülkelerle doldur.
  for (const cc of shuffle([...sim.keys()], rng)) push(cc);
  return shuffle(chosen, rng);
}

export function buildCase(matrix, dataset, rng, options = {}) {
  const set = options.set || 'core';
  const pool = matrix.active.filter((cc) => set === 'all' || matrix.profiles[cc].set === set);
  const clueCount = options.clueCount || 3;
  const gridSize = Math.min(options.gridSize || 10, pool.length);

  let targets = pool.filter((cc) => hardClues(matrix, cc).length >= 2);
  if (options.exclude) targets = targets.filter((cc) => cc !== options.exclude);
  if (!targets.length) targets = pool;
  const target = options.target || targets[Math.floor(rng() * targets.length)];

  const grid = pickGrid(matrix, dataset, target, pool, rng, gridSize);
  const cands = hardClues(matrix, target);

  // Her ipucu en az bir ızgara ülkesini elemeli ve en az iki aday bırakmalı.
  const chosen = [];
  let alive = new Set(grid);
  for (const c of cands) {
    if (chosen.length >= clueCount) break;
    const obs = [...chosen, c];
    const next = new Set([...alive].filter((cc) => !evaluateCountry(matrix, cc, obs).eliminated));
    if (next.size < 2) continue;
    const newly = alive.size - next.size;
    if (newly < 1 && chosen.length >= 2) continue;
    chosen.push({ ...c, eliminates: newly });
    alive = next;
  }
  // Genişten dar'a sırala.
  chosen.sort((a, b) => a.eliminates - b.eliminates);

  const steps = chosen.map((clue, i) => {
    const observations = chosen.slice(0, i + 1).map((c) => ({ trait: c.trait, value: c.value }));
    const previous = chosen.slice(0, i).map((c) => ({ trait: c.trait, value: c.value }));
    const rows = {};
    for (const cc of grid) {
      const before = evaluateCountry(matrix, cc, previous);
      const after = evaluateCountry(matrix, cc, observations);
      rows[cc] = {
        active: !before.eliminated,
        outcome: after.verdicts[i].outcome,
        status: after.verdicts[i].status,
        certainty: after.verdicts[i].certainty,
        contexts: after.verdicts[i].contexts,
        eliminatedNow: !before.eliminated && after.eliminated,
      };
    }
    return { clue, observations, rows };
  });

  const finalObs = chosen.map((c) => ({ trait: c.trait, value: c.value }));
  const finalRows = grid.map((cc) => evaluateCountry(matrix, cc, finalObs));
  const survivors = finalRows.filter((r) => !r.eliminated).map((r) => r.cc);
  const suggestions = survivors.length > 1 ? suggestNext(matrix, survivors.map((cc) => ({ cc })), finalObs, grid) : [];

  return { target, grid, clues: chosen, steps, survivors, suggestions, set };
}
