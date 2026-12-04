// İlerleme kaydı. Sunucu yok: veri yalnızca tarayıcıda (localStorage) durur.

const KEY = 'plaka-masasi-v1';

function blank() {
  return {
    version: 1,
    drills: { total: 0, perfect: 0, streak: 0, best: 0, lastDay: null, days: {} },
    pairs: { total: 0, correct: 0 },
    traits: {},
    countries: {},
    pairStats: {},
    // Eğitim (yol) ilerlemesi: app/src/js/trainer/progress.js durum nesnesi.
    trainer: null,
    settings: { scope: 'core', theme: 'auto' },
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function bump(bucket, key, field, by = 1) {
  if (!key) return;
  const row = (bucket[key] ||= {});
  row[field] = (row[field] || 0) + by;
}

export function createStore() {
  let memory = null;

  function read() {
    let state = null;
    try {
      const text = window.localStorage.getItem(KEY);
      if (text) state = JSON.parse(text);
    } catch {
      state = null;
    }
    if (!state || typeof state !== 'object') state = memory;
    if (!state) return blank();
    const base = blank();
    return {
      ...base,
      ...state,
      drills: { ...base.drills, ...(state.drills || {}) },
      pairs: { ...base.pairs, ...(state.pairs || {}) },
      traits: state.traits || {},
      countries: state.countries || {},
      pairStats: state.pairStats || {},
      trainer: state.trainer && typeof state.trainer === 'object' ? state.trainer : null,
      settings: { ...base.settings, ...(state.settings || {}) },
    };
  }

  function write(state) {
    memory = state;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Depolama kapalı ya da dolu: bellek içi yedek yeterli.
    }
  }

  return {
    get: read,

    setSetting(key, value) {
      const state = read();
      state.settings[key] = value;
      write(state);
    },

    // Drill sonucu: traits {trait: {correct, missed, wrong}}, countries {cc: {seen, solved, missed}}
    recordDrill({ perfect, traits, countries }) {
      const state = read();
      const d = state.drills;
      d.total += 1;
      if (perfect) d.perfect += 1;
      d.streak = perfect ? d.streak + 1 : 0;
      d.best = Math.max(d.best, d.streak);
      const day = today();
      d.lastDay = day;
      d.days[day] = (d.days[day] || 0) + 1;
      for (const [trait, r] of Object.entries(traits || {})) {
        bump(state.traits, trait, 'seen');
        bump(state.traits, trait, 'correct', r.correct || 0);
        bump(state.traits, trait, 'missed', r.missed || 0);
        bump(state.traits, trait, 'wrong', r.wrong || 0);
      }
      for (const [cc, r] of Object.entries(countries || {})) {
        bump(state.countries, cc, 'seen');
        if (r.solved) bump(state.countries, cc, 'solved');
        if (r.missed) bump(state.countries, cc, 'missed');
      }
      write(state);
    },

    getTrainer() {
      return read().trainer;
    },

    setTrainer(progress) {
      const state = read();
      state.trainer = progress;
      write(state);
    },

    recordPair(key, ok) {
      const state = read();
      state.pairs.total += 1;
      if (ok) state.pairs.correct += 1;
      bump(state.pairStats, key, 'seen');
      if (ok) bump(state.pairStats, key, 'correct');
      write(state);
    },

    reset() {
      const settings = read().settings;
      write({ ...blank(), settings });
    },

    exportText() {
      return JSON.stringify(read(), null, 1);
    },

    importText(text) {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return false;
      }
      if (!parsed || typeof parsed !== 'object' || !parsed.drills) return false;
      write({ ...blank(), ...parsed });
      return true;
    },
  };
}
