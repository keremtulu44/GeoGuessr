// Alıştırma: (1) eleme drill'i — ızgaradaki ülkeleri ipucu ipucu işaretle;
// (2) ikili ayırt etme — karıştırılabilir çiftlerde tek soruyla ayır.

import { h, clear } from '../dom.js';
import { buildCase, mulberry32 } from '../drill-core.js';
import { judgeMark } from '../engine.js';
import {
  JUDGE_LABEL,
  MARKS,
  emptyNote,
  isColourTrait,
  outcomeBadge,
  swatch,
  valueChip,
} from './common.js';

const MARK_CLASS = { kalır: 'kalir', şüpheli: 'supheli', elenir: 'elenir' };
const JUDGE_CLASS = { doğru: 'ok', kaçırıldı: 'miss', hatalı: 'bad', kabul: 'fine' };

export function mountPractice(ctx) {
  const { matrix, dataset, store } = ctx;
  const nameOf = (cc) => matrix.profiles[cc].name_tr;
  const colours = dataset.traits.colours;
  const state = {
    mode: 'drill',
    opts: { set: 'core', clueCount: 3, gridSize: 10 },
    drill: null,
    pair: null,
    count: 0,
  };
  const root = h('section', { class: 'face face-alistirma' });

  // ---------- drill ----------

  function newDrill() {
    state.count += 1;
    const seed = ctx.seed != null ? ctx.seed + state.count : (Date.now() ^ (state.count * 2654435761)) >>> 0;
    const kase = buildCase(matrix, dataset, mulberry32(seed), {
      set: state.opts.set,
      clueCount: state.opts.clueCount,
      gridSize: state.opts.gridSize,
    });
    state.drill = { kase, step: 0, marks: {}, checked: false, finished: false, summary: null };
    render();
  }

  function finishDrill() {
    const d = state.drill;
    const k = d.kase;
    const traits = {};
    const countries = {};
    let missed = 0;
    let wrong = 0;
    k.steps.forEach((st, i) => {
      const r = (traits[st.clue.trait] ||= { correct: 0, missed: 0, wrong: 0 });
      for (const cc of k.grid) {
        const j = judgeMark(st.rows[cc].outcome, d.marks[i][cc]);
        if (j === 'doğru') r.correct += 1;
        else if (j === 'kaçırıldı') {
          r.missed += 1;
          missed += 1;
        } else if (j === 'hatalı') {
          r.wrong += 1;
          wrong += 1;
        }
      }
    });
    for (const cc of k.grid) {
      const c = (countries[cc] ||= { seen: 1, solved: 0, missed: 0 });
      if (cc !== k.target) continue;
      if (k.steps.some((st, i) => d.marks[i][k.target] === 'elenir')) c.missed = 1;
      else c.solved = 1;
    }
    const perfect = missed === 0 && wrong === 0;
    store.recordDrill({ perfect, traits, countries });
    d.finished = true;
    d.summary = { missed, wrong, perfect };
  }

  function clueLine(clue, index) {
    const trait = dataset.traitById.get(clue.trait);
    return h('li', { class: 'clue-line' },
      h('span', { class: 'clue-no' }, String(index + 1)),
      h('div', null,
        h('p', { class: 'clue-q' }, trait.question_tr),
        h('p', { class: 'clue-v' }, valueChip(ctx, clue.trait, clue.value)),
      ),
    );
  }

  function drillView() {
    const d = state.drill;
    if (!d) {
      return h('div', { class: 'panel intro' },
        h('h2', { class: 'panel-title' }, 'Eleme drill\'i'),
        h('p', null, 'Her adımda bir ipucu açılır. Izgaradaki her ülke için Kalır, Şüpheli ya da Elenir işaretlersiniz; motor işaretinizi puanlar ve gerekçeyi gösterir. Hedef ülke gizlidir; amaç onu tahmin etmek değil, ipucunun hangi ülkeleri elediğini görmektir.'),
        h('button', { class: 'btn primary', onclick: newDrill }, 'Başla'),
      );
    }
    const k = d.kase;
    const step = k.steps[d.step];
    const marks = d.marks[d.step] || {};
    let counterEl = null;
    let checkBtn = null;
    const refresh = () => {
      const n = k.grid.filter((cc) => marks[cc]).length;
      if (counterEl) counterEl.textContent = `${n}/${k.grid.length} ülke işaretlendi`;
      if (checkBtn) checkBtn.disabled = n !== k.grid.length;
    };

    const cards = k.grid.map((cc) => {
      const mark = marks[cc];
      const row = step.rows[cc];
      const judge = d.checked ? judgeMark(row.outcome, mark) : null;
      const ctxNote = (row.contexts || []).filter((c) => c.kind !== 'ozel' && c.kind !== 'guncel').slice(-1)[0];
      return h('div', {
        class: `drill-card ${d.checked && row.outcome === 'elenir' ? 'is-eliminated' : ''} ${judge ? `card-${JUDGE_CLASS[judge]}` : ''}`,
        dataset: { cc },
      },
      h('div', { class: 'drill-name' }, nameOf(cc)),
      d.checked
        ? h('div', { class: 'drill-result' },
          outcomeBadge(row.outcome),
          h('span', { class: `judge j-${JUDGE_CLASS[judge]}` }, JUDGE_LABEL[judge]),
          ctxNote ? h('p', { class: 'muted small' }, `Bağlam: ${ctxNote.label_tr}${ctxNote.note_tr ? ` — ${ctxNote.note_tr}` : ''}`) : null,
        )
        : h('div', { class: 'mark-group', role: 'group', 'aria-label': `${nameOf(cc)} için işaret` },
          MARKS.map((m) => h('button', {
            class: mark === m.id ? `mark-btn on mark-${MARK_CLASS[m.id]}` : 'mark-btn',
            'aria-pressed': mark === m.id ? 'true' : 'false',
            onclick: (e) => {
              marks[cc] = m.id;
              for (const b of e.currentTarget.parentElement.children) {
                const on = b === e.currentTarget;
                b.classList.toggle('on', on);
                b.classList.toggle(`mark-${MARK_CLASS[m.id]}`, on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
              }
              refresh();
            },
          }, m.label)),
        ),
      );
    });

    counterEl = h('span', { class: 'muted counter' });
    checkBtn = h('button', {
      class: 'btn primary',
      onclick: () => {
        d.marks[d.step] = marks;
        d.checked = true;
        render();
      },
    }, 'Kontrol et');
    refresh();

    let actions;
    if (!d.checked) {
      actions = [counterEl, checkBtn];
    } else if (d.step < k.steps.length - 1) {
      actions = [
        h('button', {
          class: 'btn primary',
          onclick: () => {
            d.step += 1;
            d.checked = false;
            render();
          },
        }, 'Sıradaki ipucu'),
      ];
    } else if (!d.finished) {
      actions = [
        h('button', {
          class: 'btn primary',
          onclick: () => {
            finishDrill();
            render();
          },
        }, 'Sonucu gör'),
      ];
    } else {
      actions = [h('button', { class: 'btn primary', onclick: newDrill }, 'Yeni vaka')];
    }

    const summary = d.finished
      ? h('section', { class: 'panel summary' },
        h('h2', { class: 'panel-title' }, 'Sonuç'),
        h('p', null, h('strong', null, 'Hedef ülke: '), nameOf(k.target)),
        h('p', null, h('strong', null, 'Kalan adaylar: '), k.survivors.map((cc) => nameOf(cc)).join(', ')),
        h('p', null, d.summary.perfect
          ? 'Tüm işaretler doğru. Vaka ilerlemenize kaydedildi.'
          : `Kaçırılan ${d.summary.missed}, hatalı ${d.summary.wrong} işaret. Vaka ilerlemenize kaydedildi.`),
        k.suggestions.length
          ? h('div', { class: 'next-clue' },
            h('h3', null, 'Kalan adayları ayırmak için sıradaki ipucu'),
            k.suggestions.map((sg) => {
              const trait = dataset.traitById.get(sg.trait);
              return h('p', null, h('strong', null, `${trait.label_tr}: `), trait.question_tr, ' ',
                sg.breakdown.slice(0, 3).map((b, i) => [
                  i ? ', ' : '',
                  isColourTrait(trait) ? swatch(b.value, colours) : null,
                  `${dataset.valueLabel(sg.trait, b.value)} (${b.elim} adayı eler)`,
                ]));
            }),
          )
          : null,
      )
      : null;

    return [
      h('section', { class: 'panel clues' },
        h('h2', { class: 'panel-title' }, `İpucu ${d.step + 1} / ${k.steps.length}`),
        h('ol', { class: 'clue-list' }, k.steps.slice(0, d.step + 1).map((st, i) => clueLine(st.clue, i))),
      ),
      h('div', { class: 'drill-grid' }, cards),
      h('div', { class: 'action-bar' }, actions),
      summary,
    ];
  }

  // ---------- ikili ayırt etme ----------

  function pairPool() {
    return ctx.lookalikes.filter((p) => {
      if (!p.distinguishable) return false;
      if (!(p.direct_reads.length || p.discriminators.length)) return false;
      if (state.opts.set === 'core') return p.relevance === 2;
      if (state.opts.set === 'expansion') return p.relevance < 2;
      return true;
    });
  }

  function newPair() {
    const pool = pairPool();
    if (!pool.length) return;
    const item = pool[Math.floor(ctx.random() * pool.length)];
    const strong = item.direct_reads.find((r) => ['always', 'usually'].includes(r.a_status) && ['always', 'usually'].includes(r.b_status));
    const read = strong || item.direct_reads[0];
    let question;
    let answer;
    if (read) {
      const askA = ctx.random() < 0.5;
      question = `${read.question_tr} Bu plakada "${askA ? read.a : read.b}" yazıyor. Hangi ülke?`;
      answer = askA ? item.a.cc : item.b.cc;
    } else {
      const d = item.discriminators[0];
      const trait = dataset.traitById.get(d.trait);
      question = `${trait.question_tr} Bu plakada: ${dataset.valueLabel(d.trait, d.value)}. Hangi ülke?`;
      answer = d.observer;
    }
    state.pair = { item, question, answer, choice: null, checked: false };
    render();
  }

  function answer(cc) {
    const p = state.pair;
    p.choice = cc;
    p.checked = true;
    store.recordPair(p.item.key, cc === p.answer);
    render();
  }

  function pairView() {
    const p = state.pair;
    if (!p) {
      return h('div', { class: 'panel intro' },
        h('h2', { class: 'panel-title' }, 'İkili ayırt etme'),
        h('p', null, 'Karıştırılabilir iki ülke ve tek bir ayırt edici soru. Doğru ülkeyi seçin; ardından çiftin ayırt etme testi gösterilir.'),
        h('button', { class: 'btn primary', onclick: newPair }, 'Başla'),
      );
    }
    const item = p.item;
    return h('div', { class: 'panel pair-view' },
      h('p', { class: 'muted small' }, `Benzerlik ${Math.round(item.similarity * 100)}% · ${item.shared_count} ortak ipucu`),
      h('p', { class: 'pair-q' }, p.question),
      h('div', { class: 'pair-options' }, [item.a, item.b].map((side) => h('button', {
        class: `btn pair-btn ${p.checked ? (side.cc === p.answer ? 'correct' : side.cc === p.choice ? 'wrong' : '') : ''}`,
        disabled: p.checked,
        onclick: () => answer(side.cc),
      }, side.name_tr))),
      p.checked
        ? h('div', { class: 'banner banner-info' },
          h('strong', null, p.choice === p.answer ? 'Doğru. ' : `Yanlış; doğru yanıt ${nameOf(p.answer)}. `),
          item.test_shown_tr,
          h('div', { class: 'banner-actions' },
            h('button', { class: 'btn', onclick: newPair }, 'Sıradaki çift'),
            h('button', { class: 'btn ghost', onclick: () => ctx.openCountry(item.a.cc) }, `${item.a.name_tr} profili`),
            h('button', { class: 'btn ghost', onclick: () => ctx.openCountry(item.b.cc) }, `${item.b.name_tr} profili`),
          ),
        )
        : null,
    );
  }

  // ---------- kabuk ----------

  function optionsBar() {
    const select = (label, key, options, parse = Number) => h('label', { class: 'field' },
      h('span', null, label),
      h('select', {
        onchange: (e) => {
          state.opts[key] = parse(e.target.value);
          render();
        },
      }, options.map(([v, text]) => h('option', { value: String(v), selected: String(state.opts[key]) === String(v) }, text))),
    );
    return h('div', { class: 'panel options' },
      h('div', { class: 'subtabs', role: 'tablist' },
        h('button', {
          class: state.mode === 'drill' ? 'subtab on' : 'subtab',
          role: 'tab',
          'aria-selected': state.mode === 'drill' ? 'true' : 'false',
          onclick: () => {
            state.mode = 'drill';
            render();
          },
        }, 'Eleme drill\'i'),
        h('button', {
          class: state.mode === 'pair' ? 'subtab on' : 'subtab',
          role: 'tab',
          'aria-selected': state.mode === 'pair' ? 'true' : 'false',
          onclick: () => {
            state.mode = 'pair';
            render();
          },
        }, 'İkili ayırt etme'),
      ),
      h('div', { class: 'option-fields' },
        select('Küme', 'set', [['core', 'Çekirdek'], ['expansion', 'Genişletme'], ['all', 'Tümü']], String),
        select('İpucu sayısı', 'clueCount', [[2, '2'], [3, '3'], [4, '4']]),
        select('Izgara', 'gridSize', [[6, '6 ülke'], [10, '10 ülke'], [14, '14 ülke']]),
        h('button', {
          class: 'btn',
          onclick: () => (state.mode === 'drill' ? newDrill() : newPair()),
        }, state.mode === 'drill' ? 'Yeni vaka' : 'Yeni çift'),
      ),
      state.mode === 'pair' && !pairPool().length ? emptyNote('Bu kümede soru üretilebilen çift yok.') : null,
    );
  }

  function render() {
    clear(root);
    const view = state.mode === 'drill' ? drillView() : pairView();
    root.append(optionsBar());
    root.append(...[].concat(view));
  }

  render();

  return {
    el: root,
    state,
    newDrill,
    newPair,
  };
}
