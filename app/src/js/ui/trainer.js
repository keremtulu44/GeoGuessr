// Eğitim sekmesi: öğrenme yolu, ders akışı, sahne kartı, geri bildirim, zayıf ülke modu
// ve seviye belirleme testi. Üretim ve ilerleme mantığı trainer/ altındadır; burası yalnızca arayüzdür.

import { h, clear } from '../dom.js';
import { createTrainerEnv } from '../trainer/env.js';
import { mulberry32, trLower } from '../trainer/core.js';
import {
  generateLesson, generateWeakLesson, generateReviewLesson, kindOf, TYPE_LABEL,
} from '../trainer/generate.js';
import { BLUR_LABEL, FINAL_LABEL } from '../trainer/cues.js';
import { renderVehicle } from '../trainer/vehicle.js';
import { renderSceneFeature } from '../trainer/scene-draw.js';
import { sceneCue } from '../trainer/scene.js';
import {
  normalizeProgress, blankProgress, recordAnswer, recordLesson, refreshCracks, answerTargets,
  lessonStatus, unitCrowns, dueItems, weakList, countryInfo, weekXp, relativeTime, WEEKLY_GOALS,
} from '../trainer/progress.js';
import { createPlacement, PLACEMENT_TOTAL } from '../trainer/placement.js';
import { renderPlate } from '../plate-svg.js';
import { VARIANT_STATUS_TR } from '../plate-model.js';
import { OUTCOME_CLASS, OUTCOME_MARK, OUTCOME_LABEL, SOURCE_TYPE_LABEL } from './common.js';

const pct = (x) => `${Math.max(0, Math.min(100, Math.round(x * 100)))}%`;
const sideLabel = (side) => (side === 'on' ? 'Ön' : 'Arka');
const trafficLabel = (side) => (side === 'sol' ? 'Trafik soldan akar' : 'Trafik sağdan akar');

// Sahne kutuları: levha ve yazı Faz 2'de, direk ve yol çizgisi Faz 3'te doldu.
const EMPTY_BOXES = [['levha', 'Levha'], ['direk', 'Direk'], ['yol', 'Yol çizgisi'], ['yazi', 'Yazı']];

export function mountTrainer(ctx) {
  const env = createTrainerEnv(ctx.raw, ctx.dataset, ctx.matrix, ctx.lookalikes);
  const colours = ctx.dataset.traits.colours;
  const progress = normalizeProgress(ctx.store.getTrainer());
  const state = {
    view: 'home', lesson: null, summary: null, country: null, timer: null, quitArmed: false, placementResult: null, notice: null,
  };
  const root = h('section', { class: 'face face-egitim' });

  function save() {
    ctx.store.setTrainer(progress);
  }

  // Başka bir sekmede sıfırlama ya da içe aktarma yapıldıysa kaydı yeniden okur.
  function syncFromStore() {
    const saved = ctx.store.getTrainer();
    Object.assign(progress, saved ? normalizeProgress(saved) : blankProgress());
  }

  // Tohum: testlerde ?tohum= ile sabitlenir; normalde her ders farklıdır.
  function nextSeed() {
    progress.lastSeed = ((progress.lastSeed || 0) + 1) % 100000;
    save();
    return ((ctx.seed != null ? ctx.seed : Date.now()) + progress.lastSeed * 7919) >>> 0;
  }

  function stat(label, value, sub) {
    return h('div', { class: 'stat' },
      h('span', { class: 'stat-value' }, String(value)),
      h('span', { class: 'stat-label' }, label),
      sub ? h('span', { class: 'stat-sub' }, sub) : null,
    );
  }

  // ---------- küçük parçalar ----------

  function plateFigure(cc, side, blur, mask, caption, variant = null) {
    const model = env.plateModel(cc, side, variant);
    return h('figure', { class: 'plate-figure' },
      renderPlate(model, colours, { blur, mask }),
      caption ? h('figcaption', null, caption) : null,
    );
  }

  function sourceList(sources) {
    return h('ul', { class: 'source-list' }, (sources || []).map((s) => h('li', null,
      h('span', { class: `source-type type-${s.type}` }, SOURCE_TYPE_LABEL[s.type] || s.type),
      h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title),
    )));
  }

  // Kutunun başlığı cevap verilene kadar gizlidir.
  function sceneBox(id, title, body, o = {}) {
    return h('div', {
      class: `scene-box${o.wide ? ' wide' : ''}${o.dim ? ' dim' : ''}`,
      dataset: { box: id },
    },
      h('div', { class: 'scene-title' }, o.revealed
        ? title
        : h('span', { class: 'scene-title-hidden', 'aria-label': 'başlık gizli' }, '?')),
      body,
    );
  }

  const dimBody = (text) => h('p', { class: 'scene-dim' }, text);

  // Sahne kutusundaki şema; açıklaması cevaptan sonra görünür.
  function sceneFigure(cue, revealed, caption = null) {
    return h('figure', { class: 'scene-figure' },
      renderSceneFeature(cue),
      revealed ? h('figcaption', null, caption || cue.value_tr) : null,
    );
  }

  function sceneCard(card, revealed) {
    const full = card.grid === 'tam';
    const hasPlate = Boolean(card.plate) && card.sides.length > 0;
    const traffic = env.traffic.get(card.cc);
    const hasVehicle = Boolean(card.vehicle) && Boolean(traffic);
    const boxes = [];
    const plateBody = hasPlate
      ? h('div', { class: 'scene-plates' }, card.sides.map((side) => {
        const model = env.plateModel(card.cc, side, card.plateVariant || null);
        const caption = revealed ? `${sideLabel(side)} · ${model.sizeLabel} · ${model.bg} zemin, ${model.fg} yazı` : null;
        return plateFigure(card.cc, side, card.blur, card.mask, caption, card.plateVariant || null);
      }))
      : dimBody('bu soruda yok');
    boxes.push(sceneBox('plaka', `Plaka · ${BLUR_LABEL[card.blur] || card.blur}`, plateBody, { wide: true, dim: !hasPlate, revealed }));
    const byBox = new Map((card.scenes || []).map((cue) => [cue.box, cue]));
    for (const [id, title] of EMPTY_BOXES) {
      const cue = byBox.get(id);
      if (cue) boxes.push(sceneBox(id, title, sceneFigure(cue, revealed), { revealed }));
      else if (full) boxes.push(sceneBox(id, title, dimBody('bu derste yok'), { dim: true, revealed }));
    }
    let vehicleBody = dimBody('bu soruda yok');
    if (hasVehicle) {
      const svg = renderVehicle(traffic.side);
      // Cevap verilene kadar şemanın etiketi yönü söylemez (ekran okuyucu cevabı açıklamasın).
      if (!revealed) svg.setAttribute('aria-label', 'Araç şeması: yol, hareket yönü oku, araç ve direksiyon');
      vehicleBody = h('div', { class: 'scene-vehicle' },
        svg,
        revealed ? h('p', { class: 'scene-caption' }, trafficLabel(traffic.side)) : null);
    }
    boxes.push(sceneBox('arac', 'Araç', vehicleBody, { dim: !hasVehicle, revealed }));
    return h('div', { class: `scene-grid${full ? ' full' : byBox.size ? ' has-scene' : ''}` }, boxes);
  }

  function answerLabel(card) {
    if (kindOf(card) === 'ele') return `yalnızca ${env.nameOf(card.answer)} kalır`;
    const o = card.options.find((x) => x.id === card.answer);
    if (!o) return String(card.answer);
    return o.value_tr ? `${o.label_tr}: ${o.value_tr}` : o.label_tr;
  }

  function traceTable(table, card) {
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'fb-table' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Aday'),
          table.columns.map((c) => h('th', { scope: 'col' }, c.label_tr, h('span', { class: 'fb-col-val' }, c.value_tr))),
          h('th', { scope: 'col' }, 'Sonuç'),
        )),
        h('tbody', null, table.rows.map((r) => h('tr', {
          class: `${r.final === 'elenir' ? 'is-eliminated' : ''}${r.cc && r.cc === card.answer ? ' is-answer' : ''}`,
        },
          h('th', { scope: 'row' }, r.name_tr, r.note_tr ? h('small', { class: 'fb-row-note' }, r.note_tr) : null),
          r.cells.map((o) => h('td', { class: `cell o-${OUTCOME_CLASS[o] || 'bilinmiyor'}` },
            h('span', { class: 'mark' }, OUTCOME_MARK[o] || '·'),
            h('span', { class: 'cell-note' }, OUTCOME_LABEL[o] || o),
          )),
          h('td', { class: `status-cell o-${r.final === 'kalir' ? 'destek' : r.final === 'elenir' ? 'elenir' : 'supheli'}` }, FINAL_LABEL[r.final] || r.final),
        ))),
      ),
    );
  }

  function regionsTable(ex, card) {
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'fb-table' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Bölge kümesi'),
          ex.columns.map((c) => h('th', { scope: 'col' }, c.label_tr, h('span', { class: 'fb-col-val' }, c.value_tr))),
          h('th', { scope: 'col' }, 'Sonuç'),
        )),
        h('tbody', null, ex.rows.map((r) => h('tr', {
          class: `${r.final === 'elenir' ? 'is-eliminated' : ''}${r.id === card.answer ? ' is-answer' : ''}`,
        },
          h('th', { scope: 'row' }, r.name_tr, r.note_tr ? h('small', { class: 'fb-row-note' }, r.note_tr) : null),
          r.cells.map((t) => h('td', { class: 'cell' }, t)),
          h('td', { class: `status-cell o-${r.final === 'kalir' ? 'destek' : 'elenir'}` }, FINAL_LABEL[r.final] || r.final),
        ))),
      ),
    );
  }

  // Sahne kutularının gerekçesi: kayıt metni, uyarısı ve "destekler, elemez" notu.
  function sceneBlock(list) {
    return h('div', { class: 'fb-scenes' }, list.map((sc) => h('div', { class: 'fb-scene' },
      h('h4', null, `${sc.box_tr} kutusu · ${sc.label_tr}: ${sc.value_tr}`),
      h('ul', { class: 'fb-scene-records' }, sc.records.map((r) => h('li', null,
        h('span', { class: 'fb-scene-id' }, r.id),
        ` ${r.text_tr}`,
        r.caveat_tr ? h('span', { class: 'muted' }, ` Uyarı: ${r.caveat_tr}`) : null,
      ))),
      h('p', { class: 'muted small' }, sc.common ? `${sc.note_tr} Bu düzen yaygındır; başka ülkelerde de görülebilir.` : sc.note_tr),
    )));
  }

  function explainBlock(card) {
    const ex = card.explain;
    if (!ex) return null;
    const kids = [];
    if (ex.look) kids.push(h('p', { class: 'fb-look' }, h('strong', null, 'Nereye bak: '), ex.look));
    // Sahne kartında kayıt metinleri aşağıdaki sahne bloğunda gösterilir.
    if (ex.lines && ex.lines.length && ex.kind !== 'sahne') kids.push(h('ul', { class: 'fb-lines' }, ex.lines.map((l) => h('li', null, l))));
    if (ex.kind === 'table' && ex.table) kids.push(traceTable(ex.table, card));
    if (ex.kind === 'regions') kids.push(regionsTable(ex, card));
    if (ex.kind === 'ranking') {
      kids.push(h('ol', { class: 'fb-ranking' }, ex.ranking.map((r) => h('li', { class: r.power > 0 ? null : 'zero' },
        h('strong', null, r.label_tr),
        `: ${r.value_tr} · ${r.power > 0 ? `${r.power} adayı eler` : 'aday elemez'}`,
      ))));
    }
    if (ex.scenes && ex.scenes.length) kids.push(sceneBlock(ex.scenes));
    if (ex.survivors) {
      kids.push(h('div', { class: 'chips fb-survivors' },
        h('span', { class: 'muted small' }, 'Kalan adaylar:'),
        ex.survivors.map((cc) => h('span', { class: 'chip static' }, env.nameOf(cc)))));
    } else if (ex.note) {
      kids.push(h('p', { class: 'fb-note' }, ex.note));
    }
    return h('div', { class: 'fb-explain' }, kids);
  }

  function feedbackBlock(card, answered) {
    const r = answered.result;
    const kids = [
      h('div', { class: 'fb-head' },
        h('strong', null, answered.correct ? 'Doğru' : answered.timedOut ? 'Süre doldu' : 'Yanlış'),
        r.xp ? h('span', { class: 'badge o-destek' }, `+${r.xp} XP`) : null,
        r.crown ? h('span', { class: 'fb-crown' }, `${env.nameOf(card.cc)}: seviye ${r.crown} tacı`) : null,
        r.cracked ? h('span', { class: 'fb-crack' }, `${env.nameOf(card.cc)} tacı çatladı`) : null,
        r.repaired ? h('span', { class: 'fb-crown' }, `${env.nameOf(card.cc)} tacı onarıldı`) : null,
        answered.first ? null : h('span', { class: 'muted small' }, 'tekrar sorusu'),
      ),
    ];
    if (!answered.correct) kids.push(h('p', { class: 'fb-answer' }, 'Doğru yanıt: ', h('strong', null, answerLabel(card))));
    kids.push(explainBlock(card));
    kids.push(h('div', { class: 'fb-sources' }, h('h3', null, 'Kaynak'), sourceList(card.sources)));
    return h('div', { class: `feedback ${answered.correct ? 'ok' : 'bad'}`, role: 'status' }, kids);
  }

  // ---------- ders akışı ----------

  function stopTimer() {
    if (state.timer) {
      clearInterval(state.timer.id);
      state.timer = null;
    }
  }

  function startTimer(card) {
    stopTimer();
    if (!card.timeLimitSec || !card.scored) return;
    const started = Date.now();
    const limit = card.timeLimitSec * 1000;
    state.timer = {
      started,
      id: setInterval(() => {
        const left = 1 - (Date.now() - started) / limit;
        const fill = root.querySelector('.tr-timer-fill');
        if (fill) fill.style.width = pct(left);
        if (left <= 0) {
          stopTimer();
          answer(null, true);
        }
      }, 100),
    };
  }

  function startLesson(meta) {
    state.notice = null;
    state.lesson = {
      meta,
      queue: meta.cards.map((card) => ({ card, first: true })),
      pos: 0,
      answered: null,
      marks: {},
      firstTryCorrect: 0,
      scoredAsked: 0,
      xp: 0,
      crowns: [],
      placement: null,
    };
    state.view = 'lesson';
    state.quitArmed = false;
    render();
    startTimer(state.lesson.queue[0].card);
  }

  function startUnitLesson(lesson) {
    const generated = generateLesson(env, lesson.id, nextSeed());
    startLesson({
      kind: 'unit', lessonId: lesson.id, unitId: lesson.unitId, title_tr: generated.title_tr, cards: generated.cards, scored: generated.scored,
    });
  }

  function startWeakLesson(cc) {
    const generated = generateWeakLesson(env, cc, nextSeed());
    startLesson({
      kind: 'weak', lessonId: generated.lessonId, cc, title_tr: generated.title_tr, cards: generated.cards, scored: generated.scored,
    });
  }

  function startReviewLesson() {
    const due = dueItems(progress, env, Date.now());
    const generated = generateReviewLesson(env, due, nextSeed());
    if (!generated) {
      state.notice = 'Tekrar dersi için yeterli içerik yok: en az üç kart gerekir. Birkaç ülke ya da çift daha çalışınca kuyruk dolar.';
      state.view = 'home';
      render();
      return;
    }
    startLesson({
      kind: 'review', lessonId: 'tekrar', title_tr: generated.title_tr, cards: generated.cards, scored: generated.scored,
    });
  }

  function startPlacement() {
    state.notice = null;
    const placement = createPlacement(env, mulberry32(nextSeed()));
    state.lesson = {
      meta: { kind: 'placement', lessonId: 'seviye-belirleme', title_tr: 'Seviye belirleme testi', scored: PLACEMENT_TOTAL },
      queue: [{ card: placement.next(), first: true }],
      pos: 0,
      answered: null,
      marks: {},
      firstTryCorrect: 0,
      scoredAsked: 0,
      xp: 0,
      crowns: [],
      placement,
    };
    state.view = 'lesson';
    state.quitArmed = false;
    render();
  }

  function answer(chosen, timedOut = false) {
    const L = state.lesson;
    if (!L || L.answered) return;
    const entry = L.queue[L.pos];
    const card = entry.card;
    if (!card.scored) return;
    stopTimer();
    const isEle = kindOf(card) === 'ele';
    const correct = !timedOut && (isEle
      ? card.options.every((o) => L.marks[o.cc] === card.marks[o.cc])
      : chosen === card.answer);
    let result = { xp: 0, crown: null, cracked: false, repaired: false };
    if (L.placement) {
      L.placement.answer(card, correct);
      if (correct) L.firstTryCorrect += 1;
    } else {
      if (entry.first) {
        L.scoredAsked += 1;
        if (correct) L.firstTryCorrect += 1;
      }
      const targets = answerTargets(env, card, isEle ? null : chosen);
      result = recordAnswer(progress, {
        ...targets,
        level: card.level,
        correct,
        firstTry: entry.first,
        timed: Boolean(card.timeLimitSec),
        inTime: !timedOut,
      }, Date.now());
      L.xp += result.xp;
      if (result.crown) L.crowns.push({ cc: card.cc, level: result.crown });
      // Yanlış cevaplanan soru dersin sonunda tekrarlanır.
      if (!correct && entry.first) L.queue.push({ card, first: false });
      save();
    }
    L.answered = { correct, chosen: isEle ? null : chosen, timedOut, result, first: entry.first };
    render();
  }

  function canAdvance() {
    const L = state.lesson;
    if (!L) return false;
    return !L.queue[L.pos].card.scored || Boolean(L.answered);
  }

  function next() {
    const L = state.lesson;
    if (!L || !canAdvance()) return;
    if (L.placement) {
      const card = L.placement.next();
      if (!card) {
        finishPlacement();
        return;
      }
      L.queue.push({ card, first: true });
    }
    L.pos += 1;
    L.answered = null;
    L.marks = {};
    state.quitArmed = false;
    if (L.pos >= L.queue.length) {
      finish();
      return;
    }
    render();
    startTimer(L.queue[L.pos].card);
  }

  function finish() {
    const L = state.lesson;
    const res = recordLesson(progress, {
      lessonId: L.meta.lessonId, kind: L.meta.kind, scored: L.meta.scored, firstTryCorrect: L.firstTryCorrect,
    }, Date.now());
    save();
    state.summary = {
      ...res, meta: L.meta, firstTryCorrect: L.firstTryCorrect, scored: L.meta.scored, xpTotal: L.xp + res.xp, crowns: L.crowns,
    };
    state.lesson = null;
    state.view = 'summary';
    render();
  }

  function finishPlacement() {
    const L = state.lesson;
    const result = L.placement.result();
    progress.placement = {
      at: Date.now(), index: result.placedIndex, unitId: result.placedUnitId, asked: result.asked, correct: result.correct,
    };
    save();
    state.placementResult = result;
    state.lesson = null;
    state.view = 'placement-result';
    render();
  }

  function quit() {
    if (!state.quitArmed) {
      state.quitArmed = true;
      render();
      return;
    }
    stopTimer();
    state.lesson = null;
    state.view = 'home';
    state.quitArmed = false;
    render();
  }

  // Eleme kartında işaret değişince yalnızca ilgili düğmeler güncellenir (odak korunur).
  function setMark(cc, mark) {
    const L = state.lesson;
    if (!L || L.answered) return;
    const card = L.queue[L.pos].card;
    L.marks[cc] = mark;
    for (const btn of root.querySelectorAll(`.mark-btn[data-cc="${cc}"]`)) {
      const on = btn.dataset.mark === mark;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const all = card.options.every((o) => L.marks[o.cc]);
    const submit = root.querySelector('.ele-submit');
    if (submit) submit.disabled = !all;
    const hint = root.querySelector('.ele-hint');
    if (hint) hint.textContent = all ? 'Hazır.' : 'Her ülkeyi işaretle.';
  }

  function optionsBlock(card, L) {
    const answered = L.answered;
    if (kindOf(card) === 'ele') {
      const allMarked = card.options.every((o) => L.marks[o.cc]);
      return h('div', { class: 'tr-ele' },
        card.options.map((o) => {
          const mine = L.marks[o.cc];
          const ideal = card.marks[o.cc];
          const ok = answered && mine === ideal;
          return h('div', { class: `tr-ele-row${answered ? (ok ? ' ok' : ' bad') : ''}`, dataset: { cc: o.cc } },
            h('span', { class: 'tr-ele-name' }, o.label_tr),
            h('span', { class: 'mark-group', role: 'group', 'aria-label': `${o.label_tr} için işaret` },
              ['kalir', 'elenir'].map((m) => h('button', {
                class: `mark-btn mark-${m}${mine === m ? ' on' : ''}`,
                dataset: { cc: o.cc, mark: m },
                disabled: Boolean(answered),
                'aria-pressed': mine === m ? 'true' : 'false',
                onclick: () => setMark(o.cc, m),
              }, m === 'kalir' ? 'Kalır' : 'Elenir'))),
            answered ? h('span', { class: `tr-ele-judge ${ok ? 'j-ok' : 'j-bad'}` }, ok ? '✓' : `✗ doğrusu: ${ideal === 'kalir' ? 'Kalır' : 'Elenir'}`) : null,
          );
        }),
        answered ? null : h('div', { class: 'action-bar' },
          h('button', { class: 'btn primary ele-submit', disabled: !allMarked, onclick: () => answer(null, false) }, 'Kontrol et'),
          h('span', { class: 'muted small ele-hint' }, allMarked ? 'Hazır.' : 'Her ülkeyi işaretle.'),
        ),
      );
    }
    const showValue = kindOf(card) === 'ayirt-test';
    return h('div', { class: 'tr-options', role: 'group', 'aria-label': 'Seçenekler' }, card.options.map((o, i) => {
      const chosen = answered && answered.chosen === o.id;
      const isAnswer = answered && o.id === card.answer;
      const cls = ['tr-opt'];
      if (answered) {
        if (isAnswer) cls.push('correct');
        else if (chosen) cls.push('wrong');
      }
      return h('button', {
        class: cls.join(' '),
        dataset: { option: o.id },
        disabled: Boolean(answered),
        'aria-pressed': chosen ? 'true' : 'false',
        onclick: () => answer(o.id, false),
      },
        h('span', { class: 'tr-key', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', { class: 'tr-opt-label' }, o.label_tr),
        showValue && o.value_tr ? h('span', { class: 'tr-opt-val' }, o.value_tr) : null,
      );
    }), answered ? null : h('p', { class: 'muted small tr-keys' }, 'Klavye: 1–9 seçer, Enter devam eder.'));
  }

  function teachingCard(card) {
    return h('article', { class: 'tr-teach' },
      h('div', { class: 'tr-type' }, TYPE_LABEL.ipucu),
      h('h2', null, card.title_tr),
      card.body_tr.map((p) => h('p', null, p)),
      card.examples.length
        ? h('div', { class: 'tr-examples' }, card.examples.map((ex) => plateFigure(ex.cc, ex.side, ex.blur, ex.mask, ex.caption_tr)))
        : null,
      card.vehicles.length
        ? h('div', { class: 'tr-vehicles' }, card.vehicles.map((side) => h('figure', { class: 'tr-vehicle-fig' },
          renderVehicle(side), h('figcaption', null, trafficLabel(side)))))
        : null,
      card.scenes.length
        ? h('div', { class: 'tr-scenes' }, card.scenes.map((sc) => sceneFigure(sc, true, sc.caption_tr)))
        : null,
      h('div', { class: 'fb-sources' }, h('h3', null, 'Kaynak'), sourceList(card.sources)),
      h('div', { class: 'action-bar' }, h('button', { class: 'btn primary', onclick: next }, 'Devam')),
    );
  }

  function typeLabel(card) {
    if (card.plateVariant) {
      const k = kindOf(card);
      return `Varyant · ${TYPE_LABEL[k] || k}${card.blur !== 'net' ? ` · ${BLUR_LABEL[card.blur] || card.blur}` : ''}`;
    }
    if (card.variant === 'sahne') return 'Sahne · Destek';
    if (card.variant === 'sahne-bolge') return 'Sahne · Bölge';
    const kind = kindOf(card);
    const base = card.type === 'hiz' ? `Hız · ${TYPE_LABEL[kind] || kind}` : TYPE_LABEL[card.type] || card.type;
    // Bulanıklık düzeyi cevaptan önce de görünür: sorunun ne kadar zor olduğu bilinsin.
    return card.plate && card.blur !== 'net' ? `${base} · ${BLUR_LABEL[card.blur] || card.blur}` : base;
  }

  function lessonView() {
    const L = state.lesson;
    const entry = L.queue[L.pos];
    const card = entry.card;
    const answered = L.answered;
    const reveal = Boolean(answered) || !card.scored;
    const done = L.pos + (answered || !card.scored ? 1 : 0);
    root.append(
      h('div', { class: 'tr-lesson-head' },
        h('button', { class: 'btn ghost small', onclick: quit }, state.quitArmed ? 'Bırakmayı onayla' : 'Çık'),
        h('div', {
          class: 'tr-progress', role: 'progressbar', 'aria-label': 'Ders ilerlemesi',
          'aria-valuemin': '0', 'aria-valuemax': String(L.queue.length), 'aria-valuenow': String(done),
        }, h('span', { class: 'tr-progress-fill', style: { width: pct(done / L.queue.length) } })),
        h('span', { class: 'tr-lesson-count' }, `${done} / ${L.queue.length}`),
        L.placement
          ? h('span', { class: 'tr-lesson-xp' }, `Soru ${L.pos + 1} / ${PLACEMENT_TOTAL}`)
          : h('span', { class: 'tr-lesson-xp' }, `${L.xp} XP`),
        h('span', { class: 'tr-lesson-title' }, L.meta.title_tr),
      ),
    );
    if (!card.scored) {
      root.append(teachingCard(card));
      return;
    }
    const kind = kindOf(card);
    const question = [
      h('div', { class: 'tr-type' }, typeLabel(card), card.timeLimitSec ? h('span', { class: 'tr-timer-note' }, ` · ${card.timeLimitSec} saniye`) : null),
      h('h2', { class: 'tr-question', tabindex: '-1' }, card.question_tr),
    ];
    if (card.candidates) {
      question.push(h('div', { class: 'chips' }, card.candidates.map((cc) => h('span', { class: 'chip static' }, env.nameOf(cc)))));
    }
    if ((kind === 'yeterli' && card.variant === 'ipucu') || kind === 'ele') {
      question.push(h('div', { class: 'chips' }, card.cues.map((c) => h('span', { class: 'chip static' }, `${c.label_tr}: ${c.value_tr}`))));
    }
    if (card.timeLimitSec && !answered) question.push(h('div', { class: 'tr-timer' }, h('span', { class: 'tr-timer-fill', style: { width: '100%' } })));
    question.push(optionsBlock(card, L));
    root.append(h('div', { class: 'tr-card' }, sceneCard(card, reveal), h('div', { class: 'tr-question-box' }, question)));
    if (answered) {
      const last = L.pos + 1 >= L.queue.length && !L.placement;
      root.append(
        feedbackBlock(card, answered),
        h('div', { class: 'action-bar' }, h('button', { class: 'btn primary', onclick: next }, last ? 'Bitir' : 'Devam')),
      );
    }
  }

  // ---------- özet, yerleştirme sonucu ----------

  function summaryView() {
    const s = state.summary;
    const now = Date.now();
    const week = weekXp(progress, now);
    root.append(h('section', { class: 'panel tr-summary' },
      h('h2', { class: 'panel-title' }, s.passed ? 'Ders geçildi' : 'Ders geçilemedi'),
      h('p', null, `${s.meta.title_tr}: ilk denemede ${s.firstTryCorrect} / ${s.scored} doğru (geçme ölçütü ${s.need}).`),
      h('div', { class: 'stats' },
        stat('XP', `+${s.xpTotal}`),
        stat('Günlük seri', progress.streak.count, `en iyi ${progress.streak.best}`),
        stat('Haftalık hedef', `${week} / ${progress.weeklyGoal}`),
      ),
      s.perfect ? h('p', { class: 'banner banner-info' }, 'Kusursuz ders: +10 XP') : null,
      s.crowns.length ? h('p', null, 'Yeni taçlar: ', s.crowns.map((c) => `${env.nameOf(c.cc)} (seviye ${c.level})`).join(', ')) : null,
      s.passed ? null : h('p', { class: 'hint' }, 'Geçmek için ilk denemede doğru sayısı yeterli olmalı. Dersi yeniden çözebilirsin.'),
      h('div', { class: 'action-bar' },
        h('button', { class: 'btn primary', onclick: goHome }, 'Yola dön'),
        s.meta.kind === 'unit' ? h('button', { class: 'btn', onclick: () => startUnitLesson(env.lessonById.get(s.meta.lessonId)) }, 'Yeniden çöz') : null,
        s.meta.kind === 'weak' ? h('button', { class: 'btn', onclick: () => startWeakLesson(s.meta.cc) }, 'Yeniden çöz') : null,
      ),
    ));
  }

  function placementResultView() {
    const r = state.placementResult;
    const visited = r.rates.filter((x) => x.asked > 0);
    root.append(h('section', { class: 'panel tr-summary' },
      h('h2', { class: 'panel-title' }, 'Seviye belirleme tamamlandı'),
      h('p', null, r.placedTitle_tr
        ? `Yerleştirildiğin birim: ${r.placedTitle_tr}. Bu birimden önceki bütün dersler açıldı; taç verilmedi.`
        : 'Çekirdek yoldaki bütün birimler açıldı; yolun sonundan başlayabilirsin. Genişletme kümesi, çekirdek yolun son birimi geçilince açılır. Taç verilmedi.'),
      h('p', { class: 'muted' }, `${r.asked} soruda ${r.correct} doğru.`),
      h('div', { class: 'table-wrap' },
        h('table', { class: 'mini-table' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, 'Birim'),
            h('th', { scope: 'col' }, 'Soru'),
            h('th', { scope: 'col' }, 'Yanlış'),
            h('th', { scope: 'col' }, 'Yumuşatılmış yanılma'),
          )),
          h('tbody', null, visited.map((x) => h('tr', null,
            h('th', { scope: 'row' }, x.title_tr),
            h('td', null, String(x.asked)),
            h('td', null, String(x.wrong)),
            h('td', null, pct(x.rate)),
          ))),
        ),
      ),
      h('div', { class: 'action-bar' }, h('button', { class: 'btn primary', onclick: goHome }, 'Yola dön')),
    ));
  }

  // ---------- ana ekran ----------

  const searchInput = h('input', {
    class: 'tr-search-input',
    type: 'search',
    placeholder: 'Ülke adı ya da kodu (ör. Japonya, JP)',
    'aria-label': 'Ülke ara',
    oninput: () => renderSearch(),
  });
  const searchResults = h('div', { class: 'tr-search-results' });
  const searchBox = h('div', { class: 'tr-search' },
    h('label', { class: 'field' }, h('span', null, 'Ülke ara'), searchInput),
    searchResults);

  function renderSearch() {
    clear(searchResults);
    const q = trLower(searchInput.value.trim());
    if (!q) return;
    const hits = env.active.filter((cc) => trLower(env.nameOf(cc)).includes(q)
      || cc.toLowerCase() === q
      || trLower(env.dataset.profiles[cc].name_en).includes(q)).slice(0, 8);
    if (!hits.length) {
      searchResults.append(h('p', { class: 'muted small' }, 'Eşleşen ülke yok.'));
      return;
    }
    searchResults.append(...hits.map((cc) => h('button', { class: 'country-pill', dataset: { cc }, onclick: () => openCountry(cc) },
      env.nameOf(cc), h('span', { class: 'pill-meta' }, env.expansionSet.has(cc) ? `${cc} · genişletme` : cc))));
  }

  function openCountry(cc) {
    state.notice = null;
    state.country = cc;
    state.view = 'country';
    render();
  }

  function goHome() {
    stopTimer();
    state.notice = null;
    state.lesson = null;
    state.view = 'home';
    render();
  }

  function weakCard(w, now) {
    const info = countryInfo(progress, env, w.cc, now);
    return h('div', { class: `weak-card${w.cracked ? ' cracked' : ''}`, dataset: { cc: w.cc } },
      h('div', { class: 'weak-head' },
        h('strong', null, env.nameOf(w.cc)),
        h('span', { class: 'pill-meta' }, w.cc),
        info.crowns.length ? h('span', { class: 'tr-crowns', title: 'ülke taçları' }, `★ ${info.crowns.length}`) : null,
        w.cracked ? h('span', { class: 'badge o-celiski' }, 'çatlak') : null,
      ),
      info.seen
        ? h('p', { class: 'muted small' }, `Güç ${pct(info.strength)} · hata ${pct(info.errorRate)} · son ${relativeTime(info.lastAt, now)}`)
        : h('p', { class: 'muted small' }, 'Hiç çalışılmadı'),
      h('div', { class: 'weak-actions' },
        h('button', { class: 'btn primary small', onclick: () => startWeakLesson(w.cc) }, 'Bu ülkeyi çalış'),
        h('button', { class: 'btn ghost small', onclick: () => openCountry(w.cc) }, 'Ülke kartı'),
      ),
    );
  }

  function lessonButton(lesson) {
    const status = lessonStatus(progress, env, lesson);
    const rec = progress.lessons[lesson.id];
    const locked = status === 'locked';
    const icon = status === 'passed' ? '✓' : locked ? '🔒' : '▶';
    return h('button', {
      class: `tr-lesson ${status}`,
      dataset: { lesson: lesson.id },
      disabled: locked,
      title: locked ? 'Önce bir önceki dersi geç.' : `${lesson.title_tr} · ${lesson.count} soru`,
      onclick: () => startUnitLesson(lesson),
    },
      h('span', { class: 'tr-lesson-icon', 'aria-hidden': 'true' }, icon),
      h('span', { class: 'tr-lesson-name' }, lesson.title_tr),
      h('span', { class: 'tr-lesson-meta' }, rec ? `en iyi ${rec.best} / ${rec.scored}` : `${lesson.count} soru`),
    );
  }

  function homeView() {
    const now = Date.now();
    if (refreshCracks(progress, now)) save();
    const due = dueItems(progress, env, now);
    const weak = weakList(progress, env, now, 3);
    const week = weekXp(progress, now);
    const goalSelect = h('select', {
      'aria-label': 'Haftalık hedef',
      onchange: (e) => {
        progress.weeklyGoal = Number(e.target.value);
        save();
        render();
      },
    }, WEEKLY_GOALS.map((g) => h('option', { value: String(g), selected: progress.weeklyGoal === g }, `${g} XP`)));

    root.append(
      h('div', { class: 'stats tr-top' },
        stat('XP', progress.xp),
        stat('Günlük seri', progress.streak.count, `en iyi ${progress.streak.best}`),
        h('div', { class: 'stat tr-goal' },
          h('span', { class: 'stat-value' }, `${week} / ${progress.weeklyGoal}`),
          h('span', { class: 'stat-label' }, 'Haftalık hedef'),
          h('span', { class: 'bar' }, h('span', { class: 'bar-fill', style: { width: pct(week / progress.weeklyGoal) } })),
          goalSelect,
        ),
      ),
      state.notice ? h('div', { class: 'banner banner-warn', role: 'status' }, state.notice) : null,
      due.total
        ? h('div', { class: 'banner banner-info' },
          h('div', null, h('strong', null, 'Tekrar zamanı'), ` — ${due.countries.length} ülke, ${due.pairs.length} çift, ${due.traits.length} ipucu.`),
          h('div', { class: 'banner-actions' }, h('button', { class: 'btn primary', onclick: startReviewLesson }, 'Tekrar dersi')),
        )
        : null,
      h('section', { class: 'panel' },
        h('h2', { class: 'panel-title' }, 'Zayıf ülkeler'),
        h('p', { class: 'hint' }, 'Gücü ve hata oranına göre önerilen üç ülke. Hiç çalışmadığın ülkeler yoldaki sıraya göre eklenir.'),
        h('div', { class: 'weak-grid' }, weak.map((w) => weakCard(w, now))),
        searchBox,
      ),
      h('div', { class: 'banner' },
        h('div', null,
          h('strong', null, 'Seviye belirleme testi'),
          progress.placement
            ? ` — son yerleştirme: ${progress.placement.unitId ? env.unitById.get(progress.placement.unitId).title_tr : 'yolun sonu'} (${relativeTime(progress.placement.at, now)}).`
            : ` — isteğe bağlı, ${PLACEMENT_TOTAL} soru. Yolun başından başlamak istemiyorsan yerini bul.`,
        ),
        h('div', { class: 'banner-actions' }, h('button', { class: 'btn', onclick: startPlacement }, progress.placement ? 'Testi yeniden çöz' : 'Testi başlat')),
      ),
      h('section', { class: 'panel tr-path' },
        h('h2', { class: 'panel-title' }, 'Öğrenme yolu'),
        h('p', { class: 'hint' }, 'Temeller, sahne ve varyant birimleri açıktır; sahne ve varyant kapı değildir. Çekirdek birimler sırayla, genişletme kümeleri çekirdek yolun son kümesi geçilince açılır. Geçme ölçütü: ilk denemede doğru sayısı soru sayısının %70’i (yuvarlanır).'),
        env.units.map((unit, i) => {
          const open = lessonStatus(progress, env, unit.lessons[0]) !== 'locked';
          const groupHead = unit.set === 'expansion' && (!env.units[i - 1] || env.units[i - 1].set !== 'expansion')
            ? h('div', { class: 'tr-path-group' },
              h('h3', null, 'Genişletme kümesi · 36 ülke'),
              h('p', { class: 'hint' }, 'Çekirdek 50 ülkenin dışındaki karıştırılabilir ülkeler. Çekirdek yolun son kümesi geçilince açılır; aday havuzuna çekirdek ülkeler de girer.'))
            : null;
          return h('div', { class: 'tr-unit-wrap' }, groupHead, h('article', { class: `tr-unit${open ? '' : ' locked'}`, dataset: { unit: unit.id } },
            h('header', null,
              h('span', { class: 'tr-unit-no' }, String(unit.index)),
              h('div', { class: 'tr-unit-head' },
                h('h3', null, unit.title_tr),
                h('p', { class: 'muted small' }, unit.subtitle_tr),
              ),
              h('span', { class: 'tr-crowns', title: 'birim tacı' }, `★ ${unitCrowns(progress, unit)} / ${unit.lessons.filter((l) => l.level >= 1).length}`),
            ),
            h('div', { class: 'tr-lessons' }, unit.lessons.map(lessonButton)),
            unit.kind === 'cluster'
              ? h('p', { class: 'muted small tr-unit-countries' }, `Ülkeler: ${unit.countries.map((cc) => env.nameOf(cc)).join(', ')}`)
              : unit.kind === 'sahne'
                ? h('p', { class: 'muted small tr-unit-countries' }, 'Her zaman açık; ülke tacı vermez ve küme birimlerinin açılmasını geciktirmez. Sahne ipuçları ülkeyi destekler, elemez.')
                : unit.kind === 'varyant'
                  ? h('p', { class: 'muted small tr-unit-countries' }, 'Her zaman açık; ülke tacı vermez ve kapı değildir. Ticari, taksi, eski ve özel plakalarda renk ülkeyi elemez: doğru yanıtı şerit, biçim, arma, etiket ve trafik yönü belirler.')
                  : null,
          ));
        }),
      ),
    );
  }

  // Ülke kartındaki sahne kayıtları: şema, gözlem metni, uyarı ve kaynak.
  function countrySceneList(cc) {
    const list = env.scene.featuresOf(cc);
    if (!list.length) return h('p', { class: 'muted' }, 'Bu ülke için sahne kaydı yok.');
    return h('div', { class: 'tr-scene-list' }, list.map((f) => h('article', { class: 'tr-scene-item' },
      h('figure', { class: 'scene-figure' }, renderSceneFeature(sceneCue(f)), h('figcaption', null, f.value_tr)),
      h('div', { class: 'tr-scene-text' },
        h('p', null, f.clues.map((c) => c.observation_tr).join(' ')),
        h('p', { class: 'muted small' }, `Uyarı: ${f.clues.map((c) => c.caveat_tr).join(' ')}`),
        h('p', { class: 'muted small' }, [
          f.kind === 'bolge' ? `Bölgesel kayıt: ${f.region_tr}` : 'Ülke kaydı',
          f.usable ? null : 'puanlanan kartta kullanılmaz',
        ].filter(Boolean).join(' · ')),
        sourceList(f.sources),
      ),
    )));
  }

  function countryView() {
    const cc = state.country;
    const now = Date.now();
    const info = countryInfo(progress, env, cc, now);
    const isExpansion = env.expansionSet.has(cc);
    const others = env.compareSet(cc, isExpansion ? 'active' : 'core').filter((x) => x !== cc);
    const variants = env.variantsFor(cc);
    root.append(h('section', { class: 'panel tr-country' },
      h('div', { class: 'detail-head' },
        h('h2', { class: 'panel-title' }, env.nameOf(cc), h('span', { class: 'pill-meta' }, ` ${cc}`)),
        h('div', { class: 'badges' },
          h('span', { class: 'tr-crowns' }, `★ ${info.crowns.length} / 5`),
          isExpansion ? h('span', { class: 'badge' }, 'genişletme kümesi') : null,
          info.cracked ? h('span', { class: 'badge o-celiski' }, 'çatlak') : null,
          info.overdue ? h('span', { class: 'badge o-supheli' }, 'tekrarı gecikti') : null,
        ),
      ),
      h('div', { class: 'plates-row' }, env.sidesFor(cc).map((side) => plateFigure(cc, side, 'net', [], `${sideLabel(side)} · ${BLUR_LABEL.net}`))),
      h('div', { class: 'stats' },
        stat('Taç', info.crowns.length, info.crowns.length ? `seviye ${info.crowns.join(', ')}` : 'henüz yok'),
        stat('Hata oranı', info.seen ? pct(info.errorRate) : '—', info.seen ? `${info.wrong} yanlış / ${info.seen} soru` : 'hiç çalışılmadı'),
        stat('Güç', info.seen ? pct(info.strength) : '—', info.seen ? `tekrar: ${relativeTime(info.dueAt, now)}` : ''),
        stat('Son çalışma', info.seen ? relativeTime(info.lastAt, now) : 'hiç'),
      ),
      variants.length
        ? h('div', { class: 'tr-variants' },
          h('h3', null, 'Plaka varyantları'),
          h('p', { class: 'muted small' }, 'Ticari, taksi, eski ve özel sınıf plakaları. Renk ülkeyi elemez; nadir olanlar yalnızca burada gösterilir, puanlanan kartta kullanılmaz.'),
          h('div', { class: 'tr-variant-grid' }, variants.map((v) => h('figure', { class: 'plate-figure tr-variant' },
            h('div', { class: 'plates-row' }, env.sidesFor(cc, v).map((side) => plateFigure(cc, side, 'net', [], `${sideLabel(side)} · ${v.kind === 'legacy' ? 'eski plaka' : v.label_tr}`, v))),
            h('figcaption', null,
              h('strong', null, v.label_tr),
              h('span', { class: 'pill-meta' }, ` ${VARIANT_STATUS_TR[v.status] || v.status}${v.scored ? '' : ' · puanlanmaz'}`),
              v.kind === 'legacy' || !v.note_tr ? null : h('span', { class: 'muted small' }, ` ${v.note_tr}`)),
          ))))
        : null,
      h('h3', null, 'Karıştırılan komşular'),
      h('div', { class: 'country-pills' }, others.map((x) => h('button', { class: 'country-pill', dataset: { cc: x }, onclick: () => openCountry(x) },
        env.nameOf(x), h('span', { class: 'pill-meta' }, x)))),
      h('h3', null, 'Sahne ipuçları'),
      countrySceneList(cc),
      h('div', { class: 'action-bar' },
        h('button', { class: 'btn primary', onclick: () => startWeakLesson(cc) }, 'Bu ülkeyi çalış'),
        h('button', { class: 'btn', onclick: () => ctx.openCountry(cc) }, 'Rehberde aç'),
        h('button', { class: 'btn ghost', onclick: goHome }, 'Geri'),
      ),
    ));
  }

  // ---------- çizim ve klavye ----------

  function focusAfterRender() {
    if (state.view !== 'lesson' || !state.lesson) return;
    const L = state.lesson;
    const card = L.queue[L.pos].card;
    const target = !card.scored || L.answered
      ? root.querySelector('.action-bar .btn.primary')
      : root.querySelector('.tr-question');
    if (target) target.focus();
  }

  function render() {
    clear(root);
    if (state.view === 'lesson' && state.lesson) lessonView();
    else if (state.view === 'summary' && state.summary) summaryView();
    else if (state.view === 'placement-result' && state.placementResult) placementResultView();
    else if (state.view === 'country' && state.country) countryView();
    else homeView();
    focusAfterRender();
  }

  function onKey(e) {
    if (state.view !== 'lesson' || !state.lesson) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    const L = state.lesson;
    const card = L.queue[L.pos].card;
    if (!card.scored) return;
    if (L.answered) {
      if (e.key === 'Enter') {
        e.preventDefault();
        next();
      }
      return;
    }
    if (kindOf(card) === 'ele') {
      if (e.key === 'Enter' && card.options.every((o) => L.marks[o.cc])) {
        e.preventDefault();
        answer(null, false);
      }
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      const o = card.options[Number(e.key) - 1];
      if (o) {
        e.preventDefault();
        answer(o.id, false);
      }
    }
  }

  document.addEventListener('keydown', onKey);

  render();

  return {
    el: root,
    onShow: () => {
      // Ders sürerken kayda dokunulmaz; öteki sekmede sıfırlama ya da içe aktarma yapıldıysa yeniden okunur.
      if (!state.lesson) {
        syncFromStore();
        render();
      }
    },
    // Testler ve hata ayıklama için: üretim ve ilerleme durumunu dışarı verir.
    debug: () => ({ state, progress, env }),
  };
}
