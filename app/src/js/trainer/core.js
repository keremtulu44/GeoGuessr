// Eğitim çekirdeği: tohumlu rastgelelik ve küçük koleksiyon yardımcıları (DOM'dan bağımsız).

import { mulberry32 } from '../drill-core.js';

export { mulberry32 };

// FNV-1a: ders kimliği + deneme sayısından kararlı tohum üretir.
export function hashString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pick(list, rng) {
  if (!list.length) return null;
  return list[Math.floor(rng() * list.length)];
}

// Tekrarsız n öğe.
export function sample(list, n, rng) {
  return shuffle(list, rng).slice(0, Math.max(0, n));
}

export function uniq(list) {
  return [...new Set(list)];
}

// Üretici null döndürürse sıradaki denemeye geçer.
export function tryMany(times, fn) {
  for (let i = 0; i < times; i += 1) {
    const out = fn(i);
    if (out) return out;
  }
  return null;
}

export function trLower(text) {
  return String(text || '').toLocaleLowerCase('tr');
}
