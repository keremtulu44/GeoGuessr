// Ustalık, XP, günlük seri, haftalık hedef, açılma kuralları ve tekrar kuyruğu (DOM'dan bağımsız).
// Durum düz bir nesnedir; kalıcılık store.js'teki "trainer" bölümündedir.

import { rankCues } from './cues.js';
import { kindOf } from './generate.js';
import { OPEN_UNIT_KINDS } from './env.js';

export const REVIEW_STEPS_HOURS = [6, 24, 72, 168, 336, 720];
export const XP = { first: 10, repeat: 5, lesson: 15, perfect: 10, timed: 5 };
export const WEEKLY_GOALS = [100, 200, 300, 500];
export const START_STRENGTH = 0.3;
export const CRACK_BELOW = 0.35;
export const REPAIR_AT = 0.6;
export const CROWN_CORRECTS = 2;

export function blankProgress() {
  return {
    version: 1,
    xp: 0,
    days: {},
    streak: { count: 0, best: 0, lastDay: null },
    weeklyGoal: 200,
    lessons: {},
    countries: {},
    traits: {},
    pairs: {},
    placement: null,
    reviews: 0,
    lastSeed: 0,
  };
}

// Kayıtlı durumu güncel şemaya tamamlar; eski ya da bozuk kayıtta boş durum döner.
export function normalizeProgress(saved) {
  if (!saved || typeof saved !== 'object') return blankProgress();
  const base = blankProgress();
  return {
    ...base,
    ...saved,
    days: { ...(saved.days || {}) },
    streak: { ...base.streak, ...(saved.streak || {}) },
    lessons: { ...(saved.lessons || {}) },
    countries: { ...(saved.countries || {}) },
    traits: { ...(saved.traits || {}) },
    pairs: { ...(saved.pairs || {}) },
    placement: saved.placement || null,
  };
}

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayNumber(ms) {
  const d = new Date(ms);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

// Güce göre sonraki tekrar aralığı: 6 saat, 1, 3, 7, 14 ya da 30 gün.
export function intervalMs(strength) {
  const i = strength < 0.2 ? 0 : strength < 0.4 ? 1 : strength < 0.6 ? 2 : strength < 0.8 ? 3 : strength < 0.95 ? 4 : 5;
  return REVIEW_STEPS_HOURS[i] * 3600000;
}

function row(state, group, key) {
  if (!state[group][key]) {
    state[group][key] = { strength: START_STRENGTH, dueAt: null, lastAt: null, seen: 0, correct: 0, wrong: 0 };
  }
  return state[group][key];
}

function applyStrength(r, correct, now) {
  r.seen += 1;
  // İki ondalığa yuvarlanır: 0,35 ve 0,6 eşikleri kayan nokta hatasından etkilenmesin.
  if (correct) {
    r.correct += 1;
    r.strength = Math.round(Math.min(1, r.strength + 0.25) * 100) / 100;
  } else {
    r.wrong += 1;
    r.strength = Math.round(Math.max(0, r.strength - 0.35) * 100) / 100;
  }
  r.lastAt = now;
  r.dueAt = now + intervalMs(r.strength);
}

export function addXp(state, xp, now = Date.now()) {
  if (!xp) return;
  state.xp += xp;
  const day = dayKey(now);
  state.days[day] = (state.days[day] || 0) + xp;
  // Günlük seri: XP kazanılan ardışık günler.
  const s = state.streak;
  if (s.lastDay !== day) {
    s.count = s.lastDay != null && dayNumber(now) - dayNumber(new Date(`${s.lastDay}T12:00:00`)) === 1 ? s.count + 1 : 1;
    s.lastDay = day;
    s.best = Math.max(s.best, s.count);
  }
}

export function crownLevels(country) {
  return Object.entries((country && country.crowns) || {})
    .filter(([, n]) => n >= CROWN_CORRECTS)
    .map(([level]) => Number(level))
    .sort((a, b) => a - b);
}

export function countryCrowns(state, cc) {
  return crownLevels(state.countries[cc]).length;
}

// Bir cevabın etkisi: güç, sonraki tekrar, taç, çatlak ve XP.
export function recordAnswer(state, a, now = Date.now()) {
  const out = { xp: 0, crown: null, cracked: false, repaired: false };
  const correct = Boolean(a.correct);
  if (correct) out.xp += a.firstTry ? XP.first : XP.repeat;
  if (correct && a.timed && a.inTime) out.xp += XP.timed;
  if (a.cc) {
    const r = row(state, 'countries', a.cc);
    const hadCrown = crownLevels(r).length > 0;
    applyStrength(r, correct, now);
    if (!r.crowns) r.crowns = {};
    if (correct && a.firstTry && a.level >= 1) {
      const before = r.crowns[a.level] || 0;
      r.crowns[a.level] = before + 1;
      if (before < CROWN_CORRECTS && r.crowns[a.level] >= CROWN_CORRECTS) out.crown = a.level;
    }
    // Çatlak: taçlı ülkenin gücü 0,35'in altına düşerse; 0,6'ya çıkınca onarılır.
    // (Tekrarı gecikmesi refreshCracks ile zaman geçtikçe çatlak yapar.)
    if (hadCrown || out.crown) {
      const was = Boolean(r.cracked);
      if (r.strength < CRACK_BELOW) r.cracked = true;
      else if (r.strength >= REPAIR_AT) r.cracked = false;
      out.cracked = !was && Boolean(r.cracked);
      out.repaired = was && !r.cracked;
    }
  }
  for (const trait of a.traits || []) applyStrength(row(state, 'traits', trait), correct, now);
  if (a.pairKey) applyStrength(row(state, 'pairs', a.pairKey), correct, now);
  addXp(state, out.xp, now);
  return out;
}

// Zamanı gelen taçlı ülkelerin taçları çatlar; yeni çatlak sayısını döndürür.
export function refreshCracks(state, now = Date.now()) {
  let fresh = 0;
  for (const r of Object.values(state.countries)) {
    if (!crownLevels(r).length) continue;
    if (r.dueAt != null && now > r.dueAt && !r.cracked) {
      r.cracked = true;
      fresh += 1;
    }
  }
  return fresh;
}

const eliminates = (cell) => cell === 'elenir' || (typeof cell === 'string' && /^[1-9]/.test(cell));

// Bir kartın puan yazacağı ülke, çift ve ipuçları.
// Ülke: plakası gösterilen ya da cevabı ülke olan kartlar. Trafik yönü kartında ülke görünmez;
// yalnızca ipucu puanlanır. Bölgesel sahne kartında ülke soruda verilir; ülke puanlanmaz. İpuçları: adaylardan en az birini eleyenler (gerekçe tablosunun
// sütunları), "nereye bakarsın?" ve "hangi ipucu ayırır?" kartlarında doğru ve seçilen ipucu.
export function answerTargets(env, card, chosen = null) {
  const kind = kindOf(card);
  const ex = card.explain || {};
  const ids = new Set();
  const table = ex.kind === 'regions' ? { columns: ex.columns, rows: ex.rows } : ex.table || null;
  if (table) {
    table.columns.forEach((c, i) => {
      if (table.rows.some((r) => eliminates(r.cells[i]))) ids.add(c.id);
    });
  }
  if ((kind === 'nereye' || kind === 'ayirt-test') && card.answer) {
    ids.add(card.answer);
    if (chosen && chosen !== card.answer) ids.add(chosen);
  }
  if (kind === 'yeterli') {
    for (const r of rankCues(env, card.cues, card.candidates || [])) {
      if (r.power > 0) ids.add(r.cue.trait);
    }
  }
  if (!ids.size) for (const t of card.traits || []) ids.add(t);
  const showsCountry = Boolean(card.plate)
    || card.variant === 'trafik-ulke'
    || card.variant === 'sahne'
    || kind === 'gorsel-plaka'
    || kind === 'gorsel-sahne'
    || kind === 'ulke-trafik'
    || kind === 'tuzak';
  return {
    cc: card.scored && card.cc && showsCountry ? card.cc : null,
    traits: [...ids],
    pairKey: card.pairKey || null,
  };
}

export function passNeed(scored) {
  return Math.round(0.7 * scored);
}

export function recordLesson(state, l, now = Date.now()) {
  const need = passNeed(l.scored);
  const passed = l.firstTryCorrect >= need;
  const perfect = l.scored > 0 && l.firstTryCorrect === l.scored;
  const xp = XP.lesson + (perfect ? XP.perfect : 0);
  const prev = state.lessons[l.lessonId] || { passed: false, best: 0, scored: l.scored, attempts: 0, lastAt: null };
  state.lessons[l.lessonId] = {
    passed: prev.passed || passed,
    best: Math.max(prev.best, l.firstTryCorrect),
    scored: l.scored,
    attempts: prev.attempts + 1,
    lastAt: now,
  };
  if (l.kind === 'review') state.reviews += 1;
  addXp(state, xp, now);
  return { passed, perfect, xp, need, newlyPassed: passed && !prev.passed };
}

const isPassed = (state, lesson) => Boolean(state.lessons[lesson.id] && state.lessons[lesson.id].passed);

// Açılma: Temeller'in ilk dersi her zaman açık; bir ders bir önceki ders geçilince açılır;
// bir birim, bir önceki birimin 1. seviyesi geçilince açılır; seviye belirleme testi
// yerleştirilen birime kadar olan birimlerin bütün derslerini açar. Sahne ve varyant birimleri
// her zaman açıktır ve kapı değildir: küme birimleri bir önceki kümeye ya da Temeller'e bağlıdır.
// Genişletme kümeleri çekirdek yolun son kümesine bağlıdır.
export function isUnlocked(state, env, lesson) {
  const unit = env.unitById.get(lesson.unitId);
  const placed = state.placement ? state.placement.index : null;
  if (placed != null && unit.index < placed) return true;
  const idx = unit.lessons.findIndex((l) => l.id === lesson.id);
  if (idx > 0) return isPassed(state, unit.lessons[idx - 1]);
  if (unit.index === 0 || OPEN_UNIT_KINDS.has(unit.kind)) return true;
  if (placed != null && unit.index === placed) return true;
  const prev = [...env.units.slice(0, unit.index)].reverse().find((u) => !OPEN_UNIT_KINDS.has(u.kind));
  const gate = prev.lessons.find((l) => l.level === 1) || prev.lessons[0];
  return isPassed(state, gate);
}

export function lessonStatus(state, env, lesson) {
  if (isPassed(state, lesson)) return 'passed';
  return isUnlocked(state, env, lesson) ? 'open' : 'locked';
}

// Birim tacı: geçilen merdiven seviyelerinin sayısı (0–5). Seviye 0 (Nereye bakmalı?) giriş
// dersidir ve taç sayılmaz; Temeller'in beş dersi de sayılır.
export function unitCrowns(state, unit) {
  return unit.lessons.filter((l) => l.level >= 1 && isPassed(state, l)).length;
}

export function dueItems(state, env, now = Date.now()) {
  const due = (r) => r.dueAt != null && r.dueAt <= now;
  const countries = Object.entries(state.countries)
    .filter(([cc, r]) => env.activeSet.has(cc) && (due(r) || r.cracked))
    .sort((a, b) => (a[1].dueAt || 0) - (b[1].dueAt || 0))
    .map(([cc]) => cc);
  const pairs = Object.entries(state.pairs).filter(([, r]) => due(r)).map(([key]) => key);
  const traits = Object.entries(state.traits).filter(([, r]) => due(r)).map(([id]) => id);
  return { countries, pairs, traits, total: countries.length + pairs.length + traits.length };
}

// Zayıf ülke önerisi: güç, hata oranı, gecikme ve çatlak birlikte değerlendirilir.
// Hiç çalışılmamış ülkeler yoldaki sıraya göre öneriye eklenir ("hiç bilinmeyen ülke").
export function weakList(state, env, now = Date.now(), n = 3) {
  const seen = [];
  const unseen = [];
  for (const cc of env.active) {
    const r = state.countries[cc];
    if (!r || !r.seen) {
      unseen.push({ cc, seen: false, strength: null, errorRate: null, lastAt: null, crowns: 0, cracked: false, overdue: false, weakness: 0 });
      continue;
    }
    const overdue = r.dueAt != null && now > r.dueAt;
    const errorRate = r.wrong / r.seen;
    seen.push({
      cc,
      seen: true,
      strength: r.strength,
      errorRate,
      lastAt: r.lastAt,
      crowns: crownLevels(r).length,
      cracked: Boolean(r.cracked),
      overdue,
      weakness: 0.55 * (1 - r.strength) + 0.45 * errorRate + (overdue ? 0.15 : 0) + (r.cracked ? 0.1 : 0),
    });
  }
  seen.sort((a, b) => b.weakness - a.weakness || a.cc.localeCompare(b.cc));
  // Hiç çalışılmamış ülkeler yol sırasına göre gelir: önce açık birimlerin ülkeleri.
  const pathOrder = env.units.filter((u) => u.kind === 'cluster').flatMap((u) => u.countries);
  const order = new Map();
  [...pathOrder, ...env.active].forEach((cc, i) => { if (!order.has(cc)) order.set(cc, i); });
  unseen.sort((a, b) => order.get(a.cc) - order.get(b.cc));
  return [...seen, ...unseen].slice(0, n);
}

export function countryInfo(state, env, cc, now = Date.now()) {
  const r = state.countries[cc];
  const base = { cc, seen: 0, correct: 0, wrong: 0, strength: null, errorRate: null, lastAt: null, dueAt: null, crowns: [], cracked: false, overdue: false };
  if (!r || !r.seen) return base;
  return {
    ...base,
    seen: r.seen,
    correct: r.correct,
    wrong: r.wrong,
    strength: r.strength,
    errorRate: r.wrong / r.seen,
    lastAt: r.lastAt,
    dueAt: r.dueAt,
    crowns: crownLevels(r),
    cracked: Boolean(r.cracked),
    overdue: r.dueAt != null && now > r.dueAt,
  };
}

// Bu haftanın (pazartesi başlangıçlı) XP toplamı.
export function weekXp(state, now = Date.now()) {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7;
  let total = 0;
  for (let i = 0; i < 7; i += 1) {
    total += state.days[dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + i).getTime())] || 0;
  }
  return total;
}

export function relativeTime(ms, now = Date.now()) {
  if (ms == null) return 'hiç';
  const diff = now - ms;
  if (diff < 0) {
    const h = Math.round(-diff / 3600000);
    return h < 24 ? `${h} saat sonra` : `${Math.round(h / 24)} gün sonra`;
  }
  const min = Math.round(diff / 60000);
  if (min < 60) return 'az önce';
  const h = Math.round(min / 60);
  if (h < 24) return `${h} saat önce`;
  return `${Math.round(h / 24)} gün önce`;
}
