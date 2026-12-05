// Duolingo tarzı GeoAtlas Eğitim Stüdyosu:
// 1) Öğren (Kıvrımlı Yol Haritası: Güneş → Trafik → Alfabe → Plaka → Ülke Kombosu → Düello)
// 2) Ülke Çalış (4 Adımlı Parmak İzi Stüdyosu)
// 3) Tam Odak Duolingo Ders Oynatıcısı (Kombo sayacı, Eşleştirme, 4 Görsel, Tuzak, Alt Geri Bildirim Bandı)

import { h, clear } from '../dom.js';
import { renderPlate } from '../plate-svg.js';
import { renderFlag } from '../flags.js';
import { renderScriptCardSvg, renderSolarCompassSvg, renderHouseVibeSvg } from '../vibe-svg.js';
import { createTrainerEnv } from '../trainer/env.js';
import {
  normalizeProgress, addXp, recordAnswer, recordLesson,
  weakList, dueItems, lessonStatus, answerTargets,
} from '../trainer/progress.js';
import { generateLesson, generateReviewLesson } from '../trainer/generate.js';
import { createPlacement, PLACEMENT_TOTAL } from '../trainer/placement.js';
import { DUO_CHAPTERS, generateDuoLesson, generateCountryDuoLesson } from '../trainer/duo-path.js';
import { renderVehicle } from '../trainer/vehicle.js';
import { renderSceneFeature } from '../trainer/scene-draw.js';

const BLUR_LABEL = { net: 'Net', yari: 'Yarı bulanık', tam: 'Street View bulanık' };
const BOX_LABEL = { levha: 'Levha', yazi: 'Yazı', direk: 'Direk', yol: 'Yol çizgisi' };
const OBS_CAT_LABEL = {
  mimari: '🏠 Mimari & Evler',
  peyzaj: '🌿 Peyzaj & Doğa',
  dil: '🔤 Dil & Yazı',
  levha: '🪧 Levha',
  direk: '⚡ Direk',
  yol_cizgisi: '🛣️ Yol Çizgisi',
  sokak: '🏘️ Sokak',
  altyapi: '🚧 Altyapı',
};
const POPULAR_COUNTRIES = ['GB', 'JP', 'TR', 'US', 'DE', 'FR', 'IT', 'NL', 'KR', 'TH', 'BR', 'AU', 'NO', 'SE', 'IN', 'CO'];
const PASS_RATIO = 0.7;

export function mountTrainer(root, ctx) {
  const env = createTrainerEnv(ctx.raw, ctx.dataset, ctx.matrix);
  const state = {
    mode: 'path', // 'path' (Öğren) | 'countries' (Ülke Çalış)
    view: 'home', // 'home' | 'lesson' | 'summary' | 'country'
    lesson: null,
    summary: null,
    country: null,
    countryBlur: 'tam',
    countryTab: 'gorseller',
    regionFilter: 'populer',
    search: '',
    notice: null,
    seed: 1,
  };

  let timerHandle = null;

  function stopTimer() {
    if (timerHandle !== null) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  let cachedTrainer = null;
  function trainerData() {
    if (!cachedTrainer) {
      cachedTrainer = normalizeProgress(ctx.store.getTrainer());
    }
    if (!cachedTrainer.duoDone) cachedTrainer.duoDone = {};
    return cachedTrainer;
  }

  function statsOf(t) {
    return { xp: t.xp || 0, streak: Object.keys(t.days || {}).length };
  }

  function commitTrainer() {
    const t = trainerData();
    ctx.store.setTrainer(t);
    if (ctx.onStatsChange) ctx.onStatsChange(statsOf(t));
  }

  function plateSvg(cc, side = 'arka', blur = 'tam', variant = null, mask = []) {
    return renderPlate(env.plateModel(cc, side, variant), env.dataset.palette, { blur, mask });
  }

  function seededRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sourceList(sources) {
    if (!sources || !sources.length) return null;
    return h('div', { class: 'source-list' }, sources.map((s) =>
      h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title || s.id),
    ));
  }

  // ---- Ders akışı yardımcıları ----

  function startSession(meta, cards, opts = {}) {
    stopTimer();
    state.notice = null;
    state.view = 'lesson';
    state.summary = null;
    state.lesson = {
      meta,
      queue: cards.map((c) => ({ card: c, retry: false })),
      index: 0,
      answered: null,
      marks: {},
      matchState: null, // Eşleştirme oyunu için { selectedLeft, selectedRight, matched: Set, wrongPair, mistakes }
      correct: 0,
      wrong: 0,
      combo: 0,
      bestCombo: 0,
      xp: 0,
      confirmExit: false,
      placement: opts.placement || null,
      cardStartedAt: Date.now(),
      remainingSec: null,
    };
    beginCard();
    render();
  }

  function startDuoLesson(lessonId) {
    const gen = generateDuoLesson(env, lessonId, state.seed++);
    startSession(gen.meta, gen.cards);
  }

  function startCountryDuo(cc) {
    const gen = generateCountryDuoLesson(env, cc, state.seed++);
    startSession(gen.meta, gen.cards);
  }

  function startLesson(lessonId) {
    const gen = generateLesson(env, lessonId, state.seed++);
    const meta = gen.meta || {
      id: lessonId,
      kind: 'unit',
      unitId: gen.unit ? gen.unit.id : null,
      title_tr: gen.lesson ? gen.lesson.title_tr : 'Ders',
    };
    startSession(meta, gen.cards);
  }

  function startWeak(cc) {
    // Klasik tek ülke çağrıları da 4 adımlı zengin ülke dersini açsın
    startCountryDuo(cc);
  }

  function startReview() {
    const due = dueItems(trainerData(), env, Date.now());
    const gen = generateReviewLesson(env, due, state.seed++);
    if (!gen || !gen.cards || !gen.cards.length) {
      state.notice = 'Tekrar dersi için zamanı gelmiş en az üç kart gerekiyor.';
      render();
      return;
    }
    startSession(gen.meta || { id: 'tekrar', kind: 'review', unitId: null, title_tr: 'Tekrar dersi' }, gen.cards);
  }

  function startPlacement() {
    const pl = createPlacement(env, seededRng(state.seed++));
    const first = pl.next();
    startSession({ id: 'seviye', kind: 'placement', unitId: null, title_tr: 'Seviye belirleme testi' }, first ? [first] : [], { placement: pl });
  }

  function currentItem() {
    return state.lesson && state.lesson.queue[state.lesson.index] ? state.lesson.queue[state.lesson.index] : null;
  }

  function beginCard() {
    stopTimer();
    const item = currentItem();
    if (!item) return;
    const card = item.card;
    state.lesson.answered = null;
    state.lesson.marks = {};
    state.lesson.matchState = card.type === 'eslestir'
      ? { selectedLeft: null, selectedRight: null, matched: new Set(), wrongFlash: null, mistakes: 0 }
      : null;
    state.lesson.cardStartedAt = Date.now();
    if (card.timeLimitSec) {
      state.lesson.remainingSec = card.timeLimitSec;
      timerHandle = setInterval(() => {
        if (!state.lesson || state.lesson.answered) { stopTimer(); return; }
        const elapsed = (Date.now() - state.lesson.cardStartedAt) / 1000;
        const left = Math.max(0, Math.ceil(card.timeLimitSec - elapsed));
        state.lesson.remainingSec = left;
        const el = root.querySelector('.tr-timer-val');
        if (el) el.textContent = `${left} sn`;
        if (elapsed >= card.timeLimitSec) {
          stopTimer();
          submitAnswer(null, true);
        }
      }, 200);
    } else {
      state.lesson.remainingSec = null;
    }
  }

  function submitAnswer(choice, timedOut = false) {
    const item = currentItem();
    if (!item || state.lesson.answered) return;
    stopTimer();
    const card = item.card;
    let ok = false;
    let detail = null;
    if (card.type === 'ele') {
      ok = !timedOut && card.options.every((o) => state.lesson.marks[o.cc] === card.marks[o.cc]);
      detail = { ...state.lesson.marks };
    } else if (card.type === 'eslestir') {
      ok = !timedOut && choice === 'matched';
    } else {
      ok = !timedOut && choice === card.answer;
    }

    let gained = 0;
    if (state.lesson.placement) {
      state.lesson.placement.answer(card, ok);
      if (ok) state.lesson.correct += 1;
      else state.lesson.wrong += 1;
    } else if (card.scored) {
      const t = trainerData();
      if (card.type === 'kombo' || card.type === 'duo-sec' || card.type === 'eslestir') {
        gained = ok ? (item.retry ? 5 : 15) : 0;
        if (card.cc && env.activeSet.has(card.cc)) {
          const res = recordAnswer(t, { cc: card.cc, traits: [], pairKey: null, correct: ok, firstTry: !item.retry, level: 0 }, Date.now());
          gained = res.xp;
        } else if (gained) {
          addXp(t, gained, Date.now());
        }
        commitTrainer();
      } else {
        const targets = answerTargets(env, card, choice);
        const res = recordAnswer(t, {
          ...targets,
          correct: ok,
          firstTry: !item.retry,
          level: card.level || 0,
          timed: Boolean(card.timeLimitSec),
          inTime: !timedOut,
        }, Date.now());
        gained = res.xp;
        commitTrainer();
      }
      if (ok) {
        state.lesson.correct += 1;
        state.lesson.combo += 1;
        if (state.lesson.combo > state.lesson.bestCombo) state.lesson.bestCombo = state.lesson.combo;
        state.lesson.xp += gained;
      } else {
        state.lesson.wrong += 1;
        state.lesson.combo = 0;
        if (!item.retry) state.lesson.queue.push({ card, retry: true });
      }
    }

    state.lesson.answered = { ok, choice, detail, timedOut, xp: gained };
    render();
  }

  function advance() {
    if (!state.lesson) return;
    if (state.lesson.placement) {
      const next = state.lesson.placement.next();
      if (next) {
        state.lesson.queue.push({ card: next, retry: false });
        state.lesson.index += 1;
        beginCard();
        render();
        return;
      }
      const outcome = state.lesson.placement.finish();
      const t = trainerData();
      t.placement = { at: Date.now(), index: outcome.index, unitId: outcome.unitId };
      commitTrainer();
      state.summary = {
        kind: 'placement',
        title_tr: state.lesson.meta.title_tr,
        correct: state.lesson.correct,
        wrong: state.lesson.wrong,
        outcome,
      };
      state.lesson = null;
      state.view = 'summary';
      render();
      return;
    }

    if (state.lesson.index + 1 < state.lesson.queue.length) {
      state.lesson.index += 1;
      beginCard();
      render();
      return;
    }

    const total = state.lesson.correct + state.lesson.wrong;
    const ratio = total ? state.lesson.correct / total : 1;
    const passed = ratio >= PASS_RATIO;
    const meta = state.lesson.meta;
    let completion = { passed, crown: 0, bonus: 0 };

    if (meta.kind === 'duo') {
      const t = trainerData();
      t.duoDone[meta.id] = { passed, bestRatio: Math.max(ratio, t.duoDone[meta.id]?.bestRatio || 0), at: Date.now() };
      const bonus = passed ? 25 : 0;
      if (bonus) addXp(t, bonus, Date.now());
      completion = { passed, crown: 0, bonus };
      commitTrainer();
    } else if (meta.kind === 'duo-country') {
      const t = trainerData();
      const bonus = passed ? 20 : 0;
      if (bonus) addXp(t, bonus, Date.now());
      completion = { passed, crown: 0, bonus };
      commitTrainer();
    } else {
      const scored = state.lesson.queue.filter((x) => !x.retry && x.card.scored).length;
      const firstTryCorrect = Math.max(0, state.lesson.correct - state.lesson.queue.filter((x) => x.retry).length);
      const res = recordLesson(trainerData(), { lessonId: meta.id, scored, firstTryCorrect, kind: meta.kind }, Date.now());
      completion = { passed: res.passed, crown: 0, bonus: res.xp };
      commitTrainer();
    }

    state.summary = {
      kind: meta.kind,
      meta,
      correct: state.lesson.correct,
      wrong: state.lesson.wrong,
      bestCombo: state.lesson.bestCombo,
      ratio,
      passed,
      xp: state.lesson.xp + completion.bonus,
      bonus: completion.bonus,
      crown: completion.crown,
    };
    state.lesson = null;
    state.view = 'summary';
    render();
  }

  // ---- Görsel bileşenler ----

  function renderPlateBox(card) {
    const blur = card.blur || 'tam';
    const isVariant = card.variant === 'varyant' && card.plateVariant;
    const svgs = isVariant
      ? [plateSvg(card.cc, card.plateVariant.side === 'on' ? 'on' : 'arka', blur, card.plateVariant)]
      : (card.sides || env.sidesFor(card.cc)).map((side) => plateSvg(card.cc, side, blur));
    const shown = Boolean(state.lesson.answered);
    return h('div', { class: 'scene-box scene-box-plate' },
      h('div', { class: 'scene-box-head' },
        h('span', { class: 'badge' }, isVariant ? 'Varyant plaka' : 'Plaka'),
        h('span', { class: 'blur-pill' }, BLUR_LABEL[blur] || blur),
        shown ? h('span', { class: 'muted small' }, env.nameOf(card.cc)) : h('span', { class: 'scene-title-hidden' }, 'Gizli'),
      ),
      h('div', { class: 'scene-plates' }, svgs),
    );
  }

  function renderVehicleBox(card) {
    const shown = Boolean(state.lesson.answered);
    return h('div', { class: 'scene-box' },
      h('div', { class: 'scene-box-head' },
        h('span', { class: 'badge' }, 'Trafik yönü'),
        shown ? h('span', { class: 'muted small' }, card.vehicleSide === 'sol' ? 'Soldan akar' : 'Sağdan akar') : h('span', { class: 'scene-title-hidden' }, 'Gizli'),
      ),
      h('div', { class: 'scene-vehicle' }, renderVehicle(card.vehicleSide)),
    );
  }

  function renderSceneCueBox(cue) {
    const shown = Boolean(state.lesson.answered);
    return h('div', { class: 'scene-box' },
      h('div', { class: 'scene-box-head' },
        h('span', { class: 'badge' }, BOX_LABEL[cue.box] || 'Sahne'),
        shown ? h('span', { class: 'muted small' }, cue.value_tr) : h('span', { class: 'scene-title-hidden' }, 'Gizli'),
      ),
      h('figure', { class: 'scene-figure' },
        h('div', { class: 'scene-canvas' }, renderSceneFeature(cue)),
        shown ? h('figcaption', null, (cue.clues && cue.clues.length) ? cue.clues.map((c) => c.observation_tr).join(' ') : cue.value_tr) : null,
      ),
    );
  }

  // ---- Ders içi kart görünümleri ----

  function renderDuoTeachCard(card) {
    let visualEl = null;
    if (card.visual?.kind === 'solar-pair') {
      visualEl = h('div', { class: 'duo-teach-visual-pair' },
        renderSolarCompassSvg('north'),
        renderSolarCompassSvg('south'),
      );
    } else if (card.visual?.kind === 'traffic-compare') {
      visualEl = h('div', { class: 'duo-teach-visual-pair' },
        h('div', { class: 'duo-mini-box' }, h('strong', null, 'Soldan Akanlar'), renderVehicle('sol'), h('p', { class: 'muted small' }, 'GB, IE, JP, AU, NZ, TH, MY, ID, IN, LK, ZA, KE')),
        h('div', { class: 'duo-mini-box' }, h('strong', null, 'Sağdan Akanlar'), renderVehicle('sag'), h('p', { class: 'muted small' }, 'Avrupa kıtası, ABD, Kanada, KR, TW, KH, PH, TR...')),
      );
    } else if (card.visual?.kind === 'script-trio') {
      visualEl = h('div', { class: 'duo-script-trio' },
        card.visual.scripts.map((sc) => h('div', { class: 'duo-script-item' },
          h('strong', null, sc.short_tr),
          renderScriptCardSvg(sc),
        )),
      );
    } else if (card.visual?.kind === 'plate-showcase') {
      visualEl = h('div', { class: 'duo-plate-showcase' },
        card.visual.countries.map((cc) => h('div', { class: 'duo-plate-chip' },
          h('div', { class: 'duo-plate-chip-head' }, renderFlag(cc, 20), h('strong', null, env.nameOf(cc))),
          plateSvg(cc, env.sidesFor(cc).includes('arka') ? 'arka' : 'on', 'tam'),
        )),
      );
    } else if (card.visual?.kind === 'fingerprint-preview') {
      visualEl = h('div', { class: 'duo-fp-preview' },
        card.visual.countries.map((cc) => {
          const fp = env.fingerprintOf(cc);
          return h('div', { class: 'duo-fp-mini' },
            h('div', { class: 'duo-plate-chip-head' }, renderFlag(cc, 22), h('strong', null, env.nameOf(cc))),
            renderHouseVibeSvg(fp.house_theme, { eq: fp.eq }),
          );
        }),
      );
    } else if (card.visual?.kind === 'duel-preview') {
      visualEl = h('div', { class: 'duo-duel-preview' },
        card.visual.pairs.map(([a, b]) => h('div', { class: 'duo-duel-pill' },
          renderFlag(a, 20), h('strong', null, env.nameOf(a)),
          h('span', { class: 'vs-chip' }, 'VS'),
          renderFlag(b, 20), h('strong', null, env.nameOf(b)),
        )),
      );
    }

    return h('div', { class: 'duo-card duo-teach-card' },
      h('span', { class: 'duo-kicker' }, card.badge_tr || 'KISA ÖĞRETİM'),
      h('h2', { class: 'duo-title' }, card.title_tr),
      visualEl,
      card.bullets?.length
        ? h('ul', { class: 'duo-teach-bullets' }, card.bullets.map((b) => h('li', null, b)))
        : null,
      card.motto_tr
        ? h('div', { class: 'yapistir-box' }, h('span', { class: 'yapistir-icon' }, '⚡'), h('p', null, card.motto_tr))
        : null,
      h('div', { class: 'duo-teach-foot' },
        h('button', { type: 'button', class: 'duo-btn duo-btn-green duo-btn-lg', onClick: advance }, 'ANLADIM, DEVAM ET →'),
      ),
    );
  }

  function renderDuoTeachCountryCard(card) {
    const fp = card.fp;
    const side = env.sidesFor(card.cc).includes('arka') ? 'arka' : 'on';
    const scriptObj = fp.script_id ? env.scriptById(fp.script_id) : null;
    return h('div', { class: 'duo-card duo-teach-card' },
      h('span', { class: 'duo-kicker' }, card.badge_tr),
      h('div', { class: 'duo-country-teach-head' },
        renderFlag(card.cc, 44),
        h('div', null,
          h('h2', { class: 'duo-title' }, card.title_tr),
          h('p', { class: 'muted small' }, 'Şimdi bu 4 işareti aklına kazı — hemen ardından eşleştirme, kombo ve komşu tuzakları geliyor!'),
        ),
      ),
      h('div', { class: 'yapistir-box' }, h('span', { class: 'yapistir-icon' }, '⚡'), h('p', null, fp.yapistir_tr)),
      h('div', { class: 'fp-pillars-mini' },
        h('div', { class: 'fp-pillar' },
          h('span', { class: 'fp-pillar-tag' }, '🚗 Trafik & Bulanık Plaka'),
          h('div', { class: 'dark-mini-stage' },
            plateSvg(card.cc, side, 'tam'),
          ),
          h('p', null, h('strong', null, `${fp.sideText}. `), fp.plaka_ozet_tr),
        ),
        h('div', { class: 'fp-pillar' },
          h('span', { class: 'fp-pillar-tag' }, '🏠 Evler & Çevre Hissiyatı'),
          renderHouseVibeSvg(fp.house_theme, { eq: fp.eq }),
          h('p', null, fp.mimari_tr),
        ),
        h('div', { class: 'fp-pillar' },
          h('span', { class: 'fp-pillar-tag' }, '🔤 Dil & Yazı Şekli'),
          scriptObj ? renderScriptCardSvg(scriptObj) : null,
          h('p', null, fp.dil_sekil_tr),
        ),
        h('div', { class: 'fp-pillar' },
          h('span', { class: 'fp-pillar-tag' }, '☀️ Güneş & Doğa'),
          h('p', null, h('strong', null, fp.solar_tr)),
          h('p', { class: 'muted small' }, fp.cevre_tr),
        ),
      ),
      h('div', { class: 'duo-teach-foot' },
        h('button', { type: 'button', class: 'duo-btn duo-btn-green duo-btn-lg', onClick: advance }, 'HAZIRIM, ALIŞTIRMALARA GEÇ →'),
      ),
    );
  }

  function renderMatchCard(card) {
    const ms = state.lesson.matchState;
    const answered = state.lesson.answered;
    const byId = new Map(card.pairs.map((p) => [p.id, p]));

    function tryPair(leftId, rightId) {
      if (leftId === rightId) {
        ms.matched.add(leftId);
        ms.selectedLeft = null;
        ms.selectedRight = null;
        ms.wrongFlash = null;
        if (ms.matched.size === card.pairs.length) {
          submitAnswer('matched');
          return;
        }
        render();
      } else {
        ms.mistakes += 1;
        ms.wrongFlash = { left: leftId, right: rightId };
        ms.selectedLeft = null;
        ms.selectedRight = null;
        render();
      }
    }

    function clickLeft(id) {
      if (answered || ms.matched.has(id)) return;
      ms.wrongFlash = null;
      if (ms.selectedRight) tryPair(id, ms.selectedRight);
      else { ms.selectedLeft = ms.selectedLeft === id ? null : id; render(); }
    }

    function clickRight(id) {
      if (answered || ms.matched.has(id)) return;
      ms.wrongFlash = null;
      if (ms.selectedLeft) tryPair(ms.selectedLeft, id);
      else { ms.selectedRight = ms.selectedRight === id ? null : id; render(); }
    }

    return h('div', { class: 'duo-card' },
      h('span', { class: 'duo-kicker duo-kicker-purple' }, 'DUOLİNGO EŞLEŞTİRME'),
      h('h2', { class: 'tr-question' }, card.prompt_tr),
      h('p', { class: 'muted small' }, `Soldan bir ipucu, sağdan doğru ülkeyi seç (${ms.matched.size}/${card.pairs.length} eşleşti).`),
      h('div', { class: 'match-grid' },
        h('div', { class: 'match-col' },
          card.leftOrder.map((id) => {
            const pair = byId.get(id);
            const isMatched = ms.matched.has(id);
            const isSel = ms.selectedLeft === id;
            const isBad = ms.wrongFlash && ms.wrongFlash.left === id;
            return h('button', {
              type: 'button',
              class: `match-tile${isMatched ? ' matched' : ''}${isSel ? ' selected' : ''}${isBad ? ' bad-flash' : ''}`,
              disabled: isMatched || Boolean(answered),
              'data-match-left': id,
              onClick: () => clickLeft(id),
            }, pair.left_tr);
          }),
        ),
        h('div', { class: 'match-col' },
          card.rightOrder.map((id) => {
            const pair = byId.get(id);
            const isMatched = ms.matched.has(id);
            const isSel = ms.selectedRight === id;
            const isBad = ms.wrongFlash && ms.wrongFlash.right === id;
            return h('button', {
              type: 'button',
              class: `match-tile match-tile-right${isMatched ? ' matched' : ''}${isSel ? ' selected' : ''}${isBad ? ' bad-flash' : ''}`,
              disabled: isMatched || Boolean(answered),
              'data-match-right': id,
              onClick: () => clickRight(id),
            }, pair.cc ? renderFlag(pair.cc, 22) : null, h('span', null, pair.right_tr));
          }),
        ),
      ),
    );
  }

  function renderComboCard(card) {
    const fp = card.fp;
    const answered = state.lesson.answered;
    const side = env.sidesFor(card.cc).includes('arka') ? 'arka' : 'on';
    const scriptObj = fp.script_id ? env.scriptById(fp.script_id) : null;

    // İpucu kutularında hedef ülke adını gizle!
    const maskName = (txt) => {
      if (!txt) return '';
      const name = env.nameOf(card.cc);
      return txt.replace(new RegExp(name, 'gi'), 'bu ülke');
    };

    return h('div', { class: 'duo-card' },
      h('span', { class: 'duo-kicker duo-kicker-gold' }, card.duel ? 'KARŞILAŞTIRMALI DÜELLO' : 'SAHA KOMBOSU · NEREYİ YAPIŞTIRIRSIN?'),
      h('h2', { class: 'tr-question' }, card.prompt_tr),
      h('div', { class: 'combo-stage' },
        h('div', { class: 'combo-tile' },
          h('span', { class: 'combo-tile-tag' }, '🚗 Trafik & Bulanık Plaka'),
          h('div', { class: 'dark-mini-stage' },
            plateSvg(card.cc, side, 'tam'),
          ),
          h('p', null, h('strong', null, `${fp.sideText} · `), maskName(fp.plaka_ozet_tr)),
        ),
        h('div', { class: 'combo-tile' },
          h('span', { class: 'combo-tile-tag' }, '🏠 Evler & Çevre Hissiyatı'),
          renderHouseVibeSvg(fp.house_theme, { eq: fp.eq }),
          h('p', null, maskName(fp.mimari_tr)),
        ),
        h('div', { class: 'combo-tile' },
          h('span', { class: 'combo-tile-tag' }, '🔤 Dil / Yazı & ☀️ Güneş'),
          scriptObj ? renderScriptCardSvg(scriptObj, { hideHint: !answered }) : null,
          h('p', null, h('strong', null, `${fp.solar_tr}. `), maskName(fp.dil_sekil_tr)),
        ),
      ),
      renderTextOptions(card),
    );
  }

  function renderDuoSecCard(card) {
    const answered = state.lesson.answered;
    let vis = null;
    if (card.visual?.kind === 'script') {
      vis = h('div', { class: 'duo-center-visual' }, renderScriptCardSvg(card.visual.script, { hideHint: !answered }));
    } else if (card.visual?.kind === 'solar') {
      vis = h('div', { class: 'duo-center-visual' }, renderSolarCompassSvg(card.visual.eq, { hideAnswer: !answered }));
    }
    return h('div', { class: 'duo-card' },
      h('span', { class: 'duo-kicker duo-kicker-sky' }, card.visual?.kind === 'solar' ? 'GÜNEŞ & YARIMKÜRE' : 'ŞEKİLSEL ALFABE'),
      h('h2', { class: 'tr-question' }, card.prompt_tr),
      vis,
      renderTextOptions(card),
    );
  }

  function renderTextOptions(card) {
    const answered = state.lesson.answered;
    return h('div', { class: 'tr-options' },
      card.options.map((o, idx) => {
        const oid = o.id ?? o.key;
        const cls = ['tr-opt'];
        if (answered) {
          if (oid === card.answer) cls.push('is-correct');
          else if (oid === answered.choice) cls.push('is-wrong');
        }
        return h('button', {
          type: 'button',
          class: cls.join(' '),
          'data-choice': oid,
          disabled: Boolean(answered),
          onClick: () => submitAnswer(oid),
        },
          h('span', { class: 'opt-num' }, String(idx + 1)),
          o.cc ? renderFlag(o.cc, 24) : null,
          h('span', { class: 'opt-text' },
            h('strong', null, o.label_tr),
            o.sub_tr ? h('span', { class: 'muted small opt-sub' }, o.sub_tr) : null,
          ),
        );
      }),
    );
  }

  function renderVisualOptions(card) {
    const answered = state.lesson.answered;
    const isTraffic = card.type === 'ulke-trafik';
    return h('div', { class: `tr-visual-opts${isTraffic ? ' cols-2' : ''}` },
      card.options.map((o, idx) => {
        const oid = o.id ?? o.key;
        const cls = ['tr-opt', 'tr-vopt'];
        if (answered) {
          if (oid === card.answer) cls.push('is-correct');
          else if (oid === answered.choice) cls.push('is-wrong');
        }
        let graphic = null;
        if (card.type === 'gorsel-plaka') {
          const sides = o.sides || [o.plateSide || 'arka'];
          graphic = h('div', { class: 'vopt-plate-stage' },
            sides.map((sd) => plateSvg(o.cc, sd, o.blur || 'tam', null, o.mask || ['kod', 'ulke_adi'])),
          );
        } else if (card.type === 'gorsel-sahne') {
          graphic = h('div', { class: 'vopt-scene-stage' }, renderSceneFeature(o.cue || o.scene));
        } else if (card.type === 'ulke-trafik') {
          graphic = h('div', { class: 'vopt-scene-stage' }, renderVehicle(o.side));
        }
        return h('button', {
          type: 'button',
          class: cls.join(' '),
          'data-choice': oid,
          disabled: Boolean(answered),
          onClick: () => submitAnswer(oid),
        },
          h('span', { class: 'opt-num vopt-num' }, String(idx + 1)),
          graphic,
          answered
            ? h('div', { class: 'vopt-reveal' },
                o.cc ? renderFlag(o.cc, 18) : null,
                h('span', null, card.type === 'gorsel-sahne' ? o.value_tr : o.label_tr),
              )
            : (isTraffic ? h('div', { class: 'vopt-label' }, o.label_tr) : null),
        );
      }),
    );
  }

  function renderEleOptions(card) {
    const answered = state.lesson.answered;
    const allMarked = card.options.every((o) => state.lesson.marks[o.cc]);
    return h('div', { class: 'tr-ele' },
      card.options.map((o) => {
        const cur = state.lesson.marks[o.cc];
        const cls = ['tr-ele-row'];
        if (answered) cls.push(cur === card.marks[o.cc] ? 'ok' : 'bad');
        return h('div', { class: cls.join(' '), 'data-cc': o.cc },
          h('div', { class: 'tr-ele-name' }, renderFlag(o.cc, 22), h('span', null, o.label_tr)),
          h('div', { class: 'tr-ele-btns' },
            h('button', {
              type: 'button',
              class: `mark-btn${cur === 'kalir' ? ' active-keep' : ''}`,
              'data-cc': o.cc,
              'data-mark': 'kalir',
              disabled: Boolean(answered),
              onClick: () => { state.lesson.marks[o.cc] = 'kalir'; render(); },
            }, 'Kalır'),
            h('button', {
              type: 'button',
              class: `mark-btn${cur === 'elenir' ? ' active-elim' : ''}`,
              'data-cc': o.cc,
              'data-mark': 'elenir',
              disabled: Boolean(answered),
              onClick: () => { state.lesson.marks[o.cc] = 'elenir'; render(); },
            }, 'Elenir'),
          ),
        );
      }),
      answered ? null : h('div', { class: 'action-bar' },
        h('button', {
          type: 'button',
          class: 'duo-btn duo-btn-green ele-submit',
          disabled: !allMarked,
          onClick: () => submitAnswer('ele'),
        }, 'KONTROL ET'),
      ),
    );
  }

  function renderClassicTeachingCard(card) {
    if (card.scenes && card.scenes.length) {
      return h('div', { class: 'duo-card tr-teach' },
        h('span', { class: 'duo-kicker' }, 'SAHNE ÖĞRETİMİ'),
        h('h2', null, card.title_tr),
        h('p', { class: 'tr-teach-summary' }, card.body_tr || card.summary_tr || ''),
        h('div', { class: 'tr-scenes' },
          card.scenes.map((f) => h('figure', { class: 'scene-figure' },
            h('div', { class: 'scene-canvas' }, renderSceneFeature(f)),
            h('figcaption', null, h('strong', null, f.value_tr), f.caption_tr ? ` — ${f.caption_tr}` : ''),
          )),
        ),
        card.sources?.length
          ? h('details', { class: 'fb-details' },
              h('summary', null, 'Kaynak'),
              h('div', { class: 'fb-details-body fb-sources' }, sourceList(card.sources)),
            )
          : null,
        h('div', { class: 'duo-teach-foot' },
          h('button', { type: 'button', class: 'duo-btn duo-btn-green', onClick: advance }, 'ANLADIM, DEVAM ET →'),
        ),
      );
    }
    const examples = (card.examples || []).map((ex) => plateSvg(ex.cc, ex.side || 'arka', 'net', ex.variant || null));
    const vehicles = (card.vehicles || []).map((v) => h('figure', { class: 'tr-vehicle-fig' },
      renderVehicle(v.side),
      h('figcaption', null, v.label_tr || (v.side === 'sol' ? 'Soldan trafik' : 'Sağdan trafik')),
    ));
    return h('div', { class: 'duo-card tr-teach' },
      h('span', { class: 'duo-kicker' }, 'KISA ÖĞRETİM'),
      h('div', { class: 'tr-teach-head' }, card.cc ? renderFlag(card.cc, 30) : null, h('h2', null, card.title_tr || 'Kısa Öğretim')),
      h('p', { class: 'tr-teach-summary' }, card.body_tr || card.summary_tr || ''),
      examples.length ? h('div', { class: 'tr-examples' }, examples) : null,
      vehicles.length ? h('div', { class: 'tr-vehicles' }, vehicles) : null,
      card.points?.length ? h('ul', { class: 'duo-teach-bullets' }, card.points.map((p) => h('li', null, p))) : null,
      card.sources?.length
        ? h('details', { class: 'fb-details' },
            h('summary', null, 'Kaynak'),
            h('div', { class: 'fb-details-body fb-sources' }, sourceList(card.sources)),
          )
        : null,
      h('div', { class: 'duo-teach-foot' },
        h('button', { type: 'button', class: 'duo-btn duo-btn-green', onClick: advance }, 'ANLADIM, DEVAM ET →'),
      ),
    );
  }

  function renderFeedbackDock(card, ans) {
    const ex = card.explain || {};
    const answerText = card.type === 'ele'
      ? card.options.map((o) => `${o.label_tr}: ${card.marks[o.cc] === 'kalir' ? 'kalır' : 'elenir'}`).join(' · ')
      : card.type === 'eslestir'
        ? 'Tüm çiftler doğru eşleşti!'
        : (card.options?.find((o) => (o.id ?? o.key) === card.answer)?.label_tr || card.answer);

    const headline = ans.timedOut
      ? `Süre doldu! Doğru yanıt: ${answerText}`
      : ans.ok
        ? (state.lesson.combo >= 3 ? `🔥 ${state.lesson.combo}x Kombo! +${ans.xp} XP` : `Harika!${ans.xp ? ` +${ans.xp} XP` : ''}`)
        : `Doğru yanıt: ${answerText}`;

    const shortTip = ex.summary_tr || ex.look_tr || '';

    const hasDetails = Boolean(
      (ex.table && ex.table.rows && ex.table.rows.length)
      || (ex.sceneNotes && ex.sceneNotes.length)
      || (ex.sources && ex.sources.length)
      || ex.variantNote,
    );

    const detailsEl = hasDetails
      ? h('details', { class: 'fb-details' },
          h('summary', null, 'Ayrıntı ve kaynaklar'),
          h('div', { class: 'fb-details-body' },
            ex.variantNote ? h('p', { class: 'fb-variant' }, ex.variantNote) : null,
            ex.sceneNotes?.length
              ? ex.sceneNotes.map((sn) => h('div', { class: 'fb-scene' },
                  h('p', null, h('strong', null, `${BOX_LABEL[sn.box] || 'Sahne'}: ${sn.value_tr}`), sn.note_tr ? ` — ${sn.note_tr}` : ''),
                  (sn.clues && sn.clues.length)
                    ? h('ul', { class: 'fb-scene-records' }, sn.clues.map((c) => h('li', null,
                        h('span', { class: 'fb-scene-id' }, c.id), ' ', c.observation_tr,
                      )))
                    : null,
                ))
              : null,
            ex.table?.columns?.length && ex.table?.rows?.length
              ? h('table', { class: 'fb-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, 'Aday'),
                    ex.table.columns.map((c) => h('th', null, c.value_tr ? `${c.label_tr} (${c.value_tr})` : c.label_tr)),
                    h('th', null, 'Sonuç'),
                  )),
                  h('tbody', null, ex.table.rows.map((r) => h('tr', { class: r.cc === card.answer ? 'is-answer' : '' },
                    h('td', null, r.name_tr),
                    r.cells.map((cell) => {
                      const val = typeof cell === 'string' ? cell : (cell.outcome || 'bilinmiyor');
                      const lbl = typeof cell === 'string' ? cell : (cell.label_tr || val);
                      return h('td', null, h('span', { class: `badge o-${val}` }, lbl));
                    }),
                    h('td', null, r.final === 'elenir' ? 'Elenir' : r.final === 'celiski' ? 'Doğrulanmalı' : 'Kalır'),
                  ))),
                )
              : null,
            ex.sources?.length ? h('div', { class: 'fb-sources' }, sourceList(ex.sources)) : null,
          ),
        )
      : null;

    return h('div', { class: `duo-fb-dock feedback ${ans.ok ? 'ok' : 'bad'}` },
      h('div', { class: 'duo-fb-top' },
        h('div', { class: 'duo-fb-copy' },
          h('div', { class: 'duo-fb-head' },
            h('span', { class: 'duo-fb-icon' }, ans.ok ? '✓' : '✕'),
            h('strong', null, headline),
          ),
          shortTip ? h('p', { class: 'fb-look' }, h('strong', null, 'Nereye bak: '), shortTip) : null,
        ),
        h('button', {
          type: 'button',
          class: `duo-btn ${ans.ok ? 'duo-btn-green' : 'duo-btn-red'} duo-btn-lg`,
          onClick: advance,
        }, 'DEVAM ET →'),
      ),
      detailsEl,
    );
  }

  function renderLesson() {
    const item = currentItem();
    if (!item) return h('div', null, 'Kart yok.');
    const card = item.card;
    const total = state.lesson.placement ? PLACEMENT_TOTAL : state.lesson.queue.length;
    const pos = Math.min(state.lesson.index + 1, total);
    const pct = Math.round((pos / Math.max(total, 1)) * 100);
    const ans = state.lesson.answered;

    const head = h('div', { class: 'duo-lesson-head tr-lesson-head' },
      state.lesson.confirmExit
        ? h('div', { class: 'duo-exit-confirm' },
            h('button', {
              type: 'button',
              class: 'duo-btn duo-btn-red duo-btn-sm btn',
              onClick: () => { stopTimer(); state.lesson = null; state.view = 'home'; render(); },
            }, 'Bırakmayı onayla'),
            h('button', {
              type: 'button',
              class: 'duo-btn duo-btn-ghost duo-btn-sm btn',
              onClick: () => { state.lesson.confirmExit = false; render(); },
            }, 'Vazgeç'),
          )
        : h('button', {
            type: 'button',
            class: 'duo-close-btn btn',
            title: 'Dersten çık',
            onClick: () => { state.lesson.confirmExit = true; render(); },
          }, '✕ Çık'),
      h('div', { class: 'duo-progress-track' },
        h('div', { class: 'duo-progress-fill', style: `width:${pct}%` }),
      ),
      h('div', { class: 'duo-lesson-pills' },
        state.lesson.combo >= 2 ? h('span', { class: 'duo-pill duo-pill-fire' }, `🔥 ${state.lesson.combo}x`) : null,
        state.lesson.remainingSec !== null
          ? h('span', { class: 'duo-pill duo-pill-timer tr-timer' }, '⏱ ', h('span', { class: 'tr-timer-val' }, `${state.lesson.remainingSec} sn`))
          : null,
        h('span', { class: 'duo-pill duo-pill-xp' }, `⚡ ${state.lesson.xp} XP`),
      ),
    );

    if (card.type === 'duo-teach') return h('div', { class: 'duo-lesson-shell' }, head, renderDuoTeachCard(card));
    if (card.type === 'duo-teach-country') return h('div', { class: 'duo-lesson-shell' }, head, renderDuoTeachCountryCard(card));
    if (!card.scored) return h('div', { class: 'duo-lesson-shell' }, head, renderClassicTeachingCard(card));

    let bodyEl = null;
    if (card.type === 'eslestir') {
      bodyEl = renderMatchCard(card);
    } else if (card.type === 'kombo') {
      bodyEl = renderComboCard(card);
    } else if (card.type === 'duo-sec') {
      bodyEl = renderDuoSecCard(card);
    } else {
      // Klasik / Görsel plaka / Görsel sahne / Tuzak / Eleme / Trafik / Bölge kartları
      const hasVisualStage = Boolean(card.plate || card.vehicle || (card.scenes && card.scenes.length));
      const boxes = [];
      if (card.plate) boxes.push(renderPlateBox(card));
      if (card.vehicle) boxes.push(renderVehicleBox(card));
      if (card.scenes && card.scenes.length) {
        for (const sc of card.scenes) boxes.push(renderSceneCueBox(sc));
      }
      const gridCls = ['scene-grid'];
      if (card.scenes && card.scenes.length) gridCls.push('has-scene');
      if (boxes.length === 1) gridCls.push('single-box');

      const optsEl = card.type === 'ele'
        ? renderEleOptions(card)
        : (card.type === 'gorsel-plaka' || card.type === 'gorsel-sahne' || card.type === 'ulke-trafik')
          ? renderVisualOptions(card)
          : renderTextOptions(card);

      const kickerLabel = card.type === 'tuzak'
        ? 'KOMŞU TUZAK DÜELLOSU'
        : card.type === 'gorsel-plaka'
          ? 'STREET VIEW BULANIK PLAKA'
          : card.type === 'gorsel-sahne'
            ? 'GÖRSEL SAHNE TANIMA'
            : card.type === 'ulke-trafik'
              ? 'TRAFİK YÖNÜ'
              : card.type === 'sahne-bolge'
                ? 'ÜLKE İÇİ BÖLGE TAHMİNİ'
                : item.retry
                  ? 'TEKRAR SORUSU'
                  : state.lesson.meta.title_tr;

      bodyEl = h('div', { class: 'duo-card' },
        h('span', { class: `duo-kicker${card.type === 'tuzak' ? ' duo-kicker-coral' : ''}` }, kickerLabel),
        h('h2', { class: 'tr-question' }, card.prompt_tr),
        hasVisualStage ? h('div', { class: gridCls.join(' ') }, boxes) : null,
        optsEl,
      );
    }

    return h('div', { class: 'duo-lesson-shell' },
      head,
      bodyEl,
      ans ? renderFeedbackDock(card, ans) : null,
    );
  }

  function renderSummary() {
    const s = state.summary;
    const total = s.correct + s.wrong;
    const pct = total ? Math.round((s.correct / total) * 100) : 100;

    if (s.kind === 'placement') {
      return h('div', { class: 'duo-card duo-summary tr-summary' },
        h('div', { class: 'summary-trophy' }, '🎯'),
        h('h2', null, 'Seviye belirleme tamamlandı!'),
        h('p', { class: 'summary-score' }, `${total} soruda ${s.correct} doğru (%${pct})`),
        h('div', { class: 'action-bar' },
          h('button', { type: 'button', class: 'duo-btn duo-btn-green btn', onClick: () => { state.view = 'home'; render(); } }, 'Yola dön'),
        ),
      );
    }

    return h('div', { class: 'duo-card duo-summary tr-summary' },
      h('div', { class: 'summary-trophy' }, s.passed ? '🏆' : '💪'),
      h('h2', null, s.passed ? 'Ders geçildi!' : 'Güzel deneme — bir tur daha!'),
      h('p', { class: 'summary-score' }, `${total} soruda ${s.correct} doğru (%${pct})`),
      h('div', { class: 'summary-stat-row' },
        h('div', { class: 'summary-stat' }, h('strong', null, `+${s.xp} XP`), h('span', null, 'Kazanılan')),
        h('div', { class: 'summary-stat' }, h('strong', null, `${s.bestCombo || 0}x`), h('span', null, 'En iyi kombo')),
        h('div', { class: 'summary-stat' }, h('strong', null, `%${pct}`), h('span', null, 'İsabet')),
      ),
      h('div', { class: 'action-bar' },
        s.meta?.kind === 'duo-country'
          ? h('button', { type: 'button', class: 'duo-btn duo-btn-green btn', onClick: () => startCountryDuo(s.meta.cc) }, 'Yeni turla tekrar çalış')
          : s.meta?.kind === 'duo'
            ? h('button', { type: 'button', class: 'duo-btn duo-btn-green btn', onClick: () => startDuoLesson(s.meta.id) }, 'Tekrar oyna')
            : null,
        h('button', {
          type: 'button',
          class: 'duo-btn duo-btn-sky btn',
          onClick: () => { state.view = 'home'; render(); },
        }, 'Yola dön'),
      ),
    );
  }

  // ---- Ülke Parmak İzi Görünümü (4 Adımlı) ----

  function renderCountryView() {
    const cc = state.country;
    const fp = env.fingerprintOf(cc);
    const blur = state.countryBlur;
    const sides = env.sidesFor(cc);
    const photos = env.photosFor(cc);
    const sceneFeats = env.scene.featuresOf(cc);
    const obsList = env.countryObsOf(cc);
    const neighbours = env.neighboursOf(cc).filter((x) => env.activeSet.has(x)).slice(0, 6);
    const scriptObj = fp.script_id ? env.scriptById(fp.script_id) : null;
    const variants = env.variantsFor(cc);

    const tabItems = [
      { id: 'gorseller', label: `📷 Sahne & Fotoğraflar (${photos.length + sceneFeats.length})` },
      { id: 'gozlemler', label: `🏠 Mimari, Peyzaj & Gözlemler (${obsList.length})` },
      { id: 'komsular', label: `⚔️ Benzer Komşular (${neighbours.length})` },
    ];

    let tabBody = null;
    if (state.countryTab === 'gorseller') {
      tabBody = h('div', { class: 'country-tab-stack' },
        photos.length
          ? h('div', { class: 'tr-photo-grid' },
              photos.map((ph) => h('figure', { class: 'tr-photo-card' },
                h('img', { src: ph.data_uri, alt: ph.observation_tr }),
                h('figcaption', null,
                  h('strong', null, ph.observation_tr),
                  h('span', { class: 'muted small' }, ` · ${ph.author} (${ph.license})`),
                ),
              )),
            )
          : null,
        sceneFeats.length
          ? h('div', { class: 'tr-scene-cards tr-scene-list' },
              sceneFeats.map((f) => h('article', { class: 'tr-scene-card tr-scene-item' },
                h('div', { class: 'tr-scene-card-head' },
                  h('span', { class: 'badge' }, BOX_LABEL[f.box] || f.box),
                  f.kind === 'bolge' ? h('span', { class: 'badge o-olasi' }, f.region_tr) : null,
                ),
                h('figure', { class: 'scene-figure' },
                  h('div', { class: 'scene-canvas' }, renderSceneFeature({
                    id: f.id, box: f.box, value_tr: f.value_tr, draw: f.draw, clues: f.clues, sources: f.sources,
                  })),
                  h('figcaption', null, h('strong', null, f.value_tr)),
                ),
                h('p', { class: 'scene-card-desc' }, f.clues[0].observation_tr),
                h('details', { class: 'mini-details' },
                  h('summary', null, 'Uyarı & kaynak'),
                  h('p', { class: 'muted small' }, f.clues.map((c) => c.caveat_tr).join(' ')),
                  f.usable ? null : h('p', { class: 'muted small' }, 'Puanlanan kartta kullanılmaz.'),
                  sourceList(f.sources),
                ),
              )),
            )
          : h('p', { class: 'muted small' }, 'Bu ülke için ek sahne şeması yok; üstteki 4 parmak izi kartıyla çalışabilirsin.'),
      );
    } else if (state.countryTab === 'gozlemler') {
      const grouped = new Map();
      for (const o of obsList) {
        if (!grouped.has(o.cat)) grouped.set(o.cat, []);
        grouped.get(o.cat).push(o);
      }
      tabBody = obsList.length
        ? h('div', { class: 'obs-cat-grid' },
            [...grouped.entries()].map(([cat, list]) => h('div', { class: 'obs-cat-card' },
              h('h4', null, OBS_CAT_LABEL[cat] || cat),
              h('ul', { class: 'obs-cat-list' }, list.slice(0, 5).map((o) => h('li', null,
                o.region ? h('span', { class: 'badge o-olasi' }, `${o.region}: `) : null,
                o.text,
              ))),
            )),
          )
        : h('p', { class: 'muted small' }, 'Bu genişletme ülkesi için temel plaka ve trafik verileri üstte özetlenmiştir.');
    } else {
      tabBody = h('div', { class: 'neighbour-grid' },
        neighbours.map((ncc) => {
          const nfp = env.fingerprintOf(ncc);
          const cmp = env.comparisonsFor(cc).find((c) => c.countries.includes(ncc));
          const nside = env.sidesFor(ncc).includes('arka') ? 'arka' : 'on';
          return h('button', {
            type: 'button',
            class: 'neighbour-card',
            onClick: () => { state.country = ncc; render(); },
          },
            h('div', { class: 'neighbour-head' },
              renderFlag(ncc, 22),
              h('strong', null, env.nameOf(ncc)),
              h('span', { class: 'badge' }, nfp.side === 'sol' ? 'Sol' : 'Sağ'),
            ),
            h('div', { class: 'neighbour-plate-wrap' },
              plateSvg(ncc, nside, 'tam'),
            ),
            h('p', { class: 'muted small' }, cmp ? cmp.distinction_tr : nfp.plaka_ozet_tr),
          );
        }),
      );
    }

    return h('div', { class: 'tr-country duo-country-page' },
      // Üst başlık + büyük Duolingo başlatma düğmesi
      h('div', { class: 'duo-country-hero' },
        h('button', {
          type: 'button',
          class: 'duo-btn duo-btn-ghost duo-btn-sm btn',
          onClick: () => { state.view = 'home'; render(); },
        }, '← Geri'),
        h('div', { class: 'duo-country-hero-main' },
          h('div', { class: 'duo-country-title-row' },
            renderFlag(cc, 52),
            h('div', null,
              h('h2', null, env.nameOf(cc)),
              h('div', { class: 'hero-chip-row' },
                h('span', { class: 'duo-chip duo-chip-sky' }, fp.sideText),
                h('span', { class: 'duo-chip duo-chip-gold' }, fp.solar_tr),
                photos.length ? h('span', { class: 'duo-chip duo-chip-green' }, `📷 ${photos.length} saha fotoğrafı`) : null,
              ),
            ),
          ),
          h('button', {
            type: 'button',
            class: 'duo-btn duo-btn-green duo-btn-lg btn',
            onClick: () => startCountryDuo(cc),
          }, '🚀 Bu ülkeyi çalış (4 Adımlı)'),
        ),
      ),

      // Altın "Tek Cümlede Yapıştır!" kutusu
      h('div', { class: 'yapistir-box yapistir-hero' },
        h('span', { class: 'yapistir-icon' }, '⚡'),
        h('div', null,
          h('strong', null, 'TEK CÜMLEDE YAPIŞTIR'),
          h('p', null, fp.yapistir_tr),
        ),
      ),

      // 4 Maddelik Görsel Parmak İzi Izgarası
      h('div', { class: 'fp-pillars-grid' },
        // 1. Plaka & Trafik
        h('article', { class: 'fp-pillar-card' },
          h('div', { class: 'fp-pillar-head' },
            h('span', { class: 'fp-pillar-tag' }, '1 · PLAKA & TRAFİK'),
            h('div', { class: 'blur-toggle' },
              h('button', {
                type: 'button',
                class: `filter-pill${blur === 'tam' ? ' active' : ''}`,
                onClick: () => { state.countryBlur = 'tam'; render(); },
              }, 'Street View Bulanık'),
              h('button', {
                type: 'button',
                class: `filter-pill${blur === 'net' ? ' active' : ''}`,
                onClick: () => { state.countryBlur = 'net'; render(); },
              }, 'Net Referans'),
            ),
          ),
          h('div', { class: 'plate-showcase-stage' },
            sides.map((side) => h('div', { class: 'plate-stage-item' },
              plateSvg(cc, side, blur),
              h('span', { class: 'plate-stage-cap' }, side === 'on' ? 'Ön plaka' : 'Arka plaka'),
            )),
          ),
          h('p', null, h('strong', null, `${fp.sideText}. `), fp.plaka_ozet_tr),
          variants.length
            ? h('div', { class: 'variant-strip' },
                h('span', { class: 'muted small' }, 'Özel varyantlar: '),
                variants.slice(0, 3).map((v) => h('span', { class: 'badge' }, v.label_tr)),
              )
            : null,
        ),

        // 2. Evler, Mimari & Çevre
        h('article', { class: 'fp-pillar-card' },
          h('div', { class: 'fp-pillar-head' },
            h('span', { class: 'fp-pillar-tag' }, '2 · EVLER, MİMARİ & ÇEVRE'),
          ),
          renderHouseVibeSvg(fp.house_theme, { eq: fp.eq }),
          h('p', null, h('strong', null, 'Evler & Mimari: '), fp.mimari_tr),
          h('p', { class: 'muted small' }, h('strong', null, 'Çevre & Yol: '), fp.cevre_tr),
        ),

        // 3. Dil & Şekilsel Yazı
        h('article', { class: 'fp-pillar-card' },
          h('div', { class: 'fp-pillar-head' },
            h('span', { class: 'fp-pillar-tag' }, '3 · DİL & YAZI ŞEKLİ'),
          ),
          scriptObj ? renderScriptCardSvg(scriptObj) : null,
          h('p', null, fp.dil_sekil_tr),
          scriptObj ? h('p', { class: 'muted small' }, h('strong', null, '1 sn ipucu: '), scriptObj.trick_tr) : null,
        ),

        // 4. Güneş & Yarımküre
        h('article', { class: 'fp-pillar-card' },
          h('div', { class: 'fp-pillar-head' },
            h('span', { class: 'fp-pillar-tag' }, '4 · GÜNEŞ & YARIMKÜRE'),
          ),
          renderSolarCompassSvg(fp.eq === 'south' ? 'south' : fp.eq === 'crosses' ? 'crosses' : 'north'),
          h('p', null, h('strong', null, fp.solar_tr)),
        ),
      ),

      // Alt ayrıntı sekmeleri
      h('div', { class: 'country-tabs' },
        tabItems.map((tb) => h('button', {
          type: 'button',
          class: `ref-tab-btn${state.countryTab === tb.id ? ' active' : ''}`,
          onClick: () => { state.countryTab = tb.id; render(); },
        }, tb.label)),
      ),
      tabBody,
    );
  }

  // ---- Ana Ekran 1: Öğren (Duolingo Kıvrımlı Yol Haritası) ----

  function renderPathHome() {
    const t = trainerData();
    const stats = statsOf(t);
    const due = dueItems(t, env, Date.now());
    const dueCount = due.countries.length + due.pairs.length + due.traits.length;
    const duoDone = t.duoDone || {};

    // Bir sonraki önerilen dersi bul
    const allDuoLessons = DUO_CHAPTERS.flatMap((ch) => ch.lessons);
    const nextLesson = allDuoLessons.find((l) => !duoDone[l.id]?.passed) || allDuoLessons[0];
    const doneCount = allDuoLessons.filter((l) => duoDone[l.id]?.passed).length;

    return h('div', { class: 'duo-path-page' },
      state.notice ? h('div', { class: 'banner banner-warn' }, state.notice) : null,

      // Duolingo Üst Karşılama & Devam Bandı
      h('section', { class: 'duo-hero-card' },
        h('div', { class: 'duo-hero-copy' },
          h('span', { class: 'duo-kicker' }, '0’DAN GEOGUESSR YOL HARİTASI'),
          h('h2', null, 'Güneş → Trafik → Alfabe → Parmak İzi Kombosu'),
          h('p', null, 'Tüm bölümler serbestçe açık! Sırayla git veya doğrudan eksik olduğun derse tıkla.'),
          h('div', { class: 'duo-hero-actions' },
            h('button', {
              type: 'button',
              class: 'duo-btn duo-btn-green duo-btn-lg',
              onClick: () => startDuoLesson(nextLesson.id),
            }, `▶ Devam Et: ${nextLesson.title_tr}`),
            dueCount > 0
              ? h('button', {
                  type: 'button',
                  class: 'duo-btn duo-btn-sky btn',
                  onClick: startReview,
                }, `Tekrar dersi (${dueCount})`)
              : null,
          ),
        ),
        h('div', { class: 'duo-hero-stats' },
          h('div', { class: 'duo-stat-tile tile-gold' }, h('strong', null, `${stats.xp}`), h('span', null, '⚡ Toplam XP')),
          h('div', { class: 'duo-stat-tile tile-coral' }, h('strong', null, `${stats.streak}`), h('span', null, '🔥 Günlük Seri')),
          h('div', { class: 'duo-stat-tile tile-green' }, h('strong', null, `${doneCount}/${allDuoLessons.length}`), h('span', null, '⭐ Ana Ders')),
        ),
      ),

      // 4 Renkli Duolingo Bölümü + Kıvrımlı Ders Düğümleri
      h('div', { class: 'duo-chapters' },
        DUO_CHAPTERS.map((ch) => {
          const chDone = ch.lessons.filter((l) => duoDone[l.id]?.passed).length;
          return h('section', { class: `duo-chapter ch-${ch.color}` },
            h('div', { class: `duo-chapter-banner ch-${ch.color}` },
              h('div', null,
                h('span', { class: 'duo-ch-num' }, `BÖLÜM ${ch.num} · ${chDone}/${ch.lessons.length}`),
                h('h3', null, ch.title_tr),
                h('p', null, ch.subtitle_tr),
              ),
              h('button', {
                type: 'button',
                class: 'duo-btn duo-btn-white duo-btn-sm',
                onClick: () => startDuoLesson(ch.lessons[0].id),
              }, 'Başla →'),
            ),
            h('div', { class: 'duo-winding-path' },
              ch.lessons.map((l, idx) => {
                const isDone = Boolean(duoDone[l.id]?.passed);
                const isCurrent = nextLesson && nextLesson.id === l.id;
                const offsets = ['pos-center', 'pos-left', 'pos-center', 'pos-right', 'pos-center'];
                const posCls = offsets[idx % offsets.length];
                return h('div', { class: `duo-node-row ${posCls}` },
                  isCurrent ? h('div', { class: 'duo-start-bubble' }, 'BAŞLA!') : null,
                  h('button', {
                    type: 'button',
                    class: `duo-node ch-${ch.color}${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`,
                    'data-duo-lesson': l.id,
                    onClick: () => startDuoLesson(l.id),
                  },
                    h('span', { class: 'duo-node-icon' }, isDone ? '✓' : l.icon),
                  ),
                  h('div', { class: 'duo-node-label' },
                    h('strong', null, l.title_tr),
                    h('span', { class: 'muted small' }, l.desc_tr),
                  ),
                );
              }),
            ),
          );
        }),
      ),

      // Klasik 29 Birimlik Detaylı Plaka & Sahne Müfredatı (katlanabilir, tüm eski testler/ilerleme korunur)
      h('details', { class: 'classic-path-drawer' },
        h('summary', null,
          h('strong', null, '📚 Tüm 29 Detaylı Plaka & Sahne Birimi (174 klasik ders + seviye testi)'),
          h('span', { class: 'muted small' }, 'İleri düzey plaka şeması ve birim bazlı çalışma'),
        ),
        h('div', { class: 'classic-path-inner' },
          h('div', { class: 'classic-path-bar' },
            h('button', { type: 'button', class: 'duo-btn duo-btn-sky duo-btn-sm btn', onClick: startPlacement }, 'Seviye belirleme testi'),
          ),
          h('div', { class: 'tr-units-grid' },
            env.units.map((u) => {
              const status = lessonStatus(t, env, u.lessons[0]);
              return h('article', { class: `tr-unit${status === 'locked' ? ' locked' : ''}` },
                h('div', { class: 'tr-unit-head' },
                  h('strong', null, u.title_tr),
                  h('span', { class: 'muted small' }, u.countries.length ? `${u.countries.length} ülke` : `${u.lessons.length} ders`),
                ),
                h('div', { class: 'tr-lesson-grid' },
                  u.lessons.map((l) => {
                    const st = lessonStatus(t, env, l);
                    return h('button', {
                      type: 'button',
                      class: `tr-lesson${st === 'passed' ? ' done' : ''}${st === 'locked' ? ' locked' : ''}`,
                      'data-lesson': l.id,
                      disabled: st === 'locked',
                      onClick: () => startLesson(l.id),
                    }, l.title_tr);
                  }),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }

  // ---- Ana Ekran 2: Ülke Çalış (4 Adımlı Parmak İzi Stüdyosu) ----

  function renderCountriesHome() {
    const t = trainerData();
    const q = state.search.trim().toLocaleLowerCase('tr');
    const weakRows = weakList(t, env, Date.now(), 6);

    const regions = [
      { id: 'populer', label: '⭐ En Popüler (16)' },
      { id: 'avrupa', label: 'Avrupa' },
      { id: 'asya', label: 'Asya' },
      { id: 'amerika', label: 'Amerika' },
      { id: 'diger', label: 'Afrika & Okyanusya' },
      { id: 'tumu', label: `Tümü (${env.active.length})` },
    ];

    let visible = env.active;
    if (q) {
      visible = env.active.filter((cc) => env.nameOf(cc).toLocaleLowerCase('tr').includes(q) || cc.toLocaleLowerCase('tr') === q);
    } else if (state.regionFilter === 'populer') {
      visible = POPULAR_COUNTRIES.filter((cc) => env.activeSet.has(cc));
    } else if (state.regionFilter !== 'tumu') {
      visible = env.active.filter((cc) => env.regionBucketOf(cc) === state.regionFilter);
    }

    const searchInput = h('input', {
      type: 'search',
      class: 'tr-search-input',
      placeholder: 'Ülke ara… (ör. Birleşik Krallık, Japonya, Türkiye, Tayland)',
      value: state.search,
      onInput: (e) => {
        state.search = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const fresh = root.querySelector('.tr-search-input');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      },
    });

    return h('div', { class: 'duo-countries-page' },
      h('section', { class: 'duo-banner duo-banner-green' },
        h('div', null,
          h('span', { class: 'duo-banner-kicker' }, '4 ADIMLI ÜLKE STÜDYOSU'),
          h('h2', null, 'Ülke Seç → Parmak İzini Gör → 4 Adımlı Teste Gir'),
          h('p', null, 'Her ülke kartı: Güneş + Trafik & Street View bulanık plaka + Dil şekli + Ev/Çevre hissiyatı + "Yapıştır!" özeti.'),
        ),
      ),

      // Arama & bölge filtreleri
      h('div', { class: 'studio-toolbar' },
        searchInput,
        h('div', { class: 'region-pills' },
          regions.map((r) => h('button', {
            type: 'button',
            class: `filter-pill${!q && state.regionFilter === r.id ? ' active' : ''}`,
            onClick: () => { state.search = ''; state.regionFilter = r.id; render(); },
          }, r.label)),
        ),
      ),

      // Hızlı arama sonuç hapları (klavye / test uyumluluğu)
      q
        ? h('div', { class: 'tr-search-results' },
            visible.slice(0, 10).map((cc) => h('button', {
              type: 'button',
              class: 'country-pill',
              'data-cc': cc,
              onClick: () => openCountry(cc),
            }, renderFlag(cc, 18), h('span', null, env.nameOf(cc)))),
          )
        : null,

      // Zayıf öneri şeridi (sadece görünürlük / hızlı erişim)
      !q && state.regionFilter === 'populer' && weakRows.length
        ? h('div', { class: 'weak-strip' },
            h('span', { class: 'muted small' }, 'Hızlı pekiştir: '),
            weakRows.slice(0, 4).map((w) => h('div', { class: 'weak-card' },
              renderFlag(w.cc, 18),
              h('strong', null, env.nameOf(w.cc)),
              h('button', {
                type: 'button',
                class: 'duo-btn duo-btn-green duo-btn-xs btn',
                onClick: () => startCountryDuo(w.cc),
              }, 'Bu ülkeyi çalış'),
            )),
          )
        : null,

      // Görsel Ülke Kartları Izgarası
      h('div', { class: 'studio-country-grid' },
        visible.map((cc) => {
          const fp = env.fingerprintOf(cc);
          const side = env.sidesFor(cc).includes('arka') ? 'arka' : 'on';
          const phCount = env.photosFor(cc).length;
          return h('article', { class: 'studio-country-card' },
            h('div', { class: 'studio-card-top', onClick: () => openCountry(cc) },
              h('div', { class: 'studio-card-title' },
                renderFlag(cc, 30),
                h('div', null,
                  h('strong', null, env.nameOf(cc)),
                  h('div', { class: 'studio-mini-badges' },
                    h('span', { class: `mini-pill ${fp.side === 'sol' ? 'pill-sol' : 'pill-sag'}` }, fp.side === 'sol' ? 'Sol' : 'Sağ'),
                    phCount ? h('span', { class: 'mini-pill pill-photo' }, `📷 ${phCount}`) : null,
                  ),
                ),
              ),
              h('div', { class: 'studio-mini-plate' },
                plateSvg(cc, side, 'tam'),
              ),
            ),
            h('p', { class: 'studio-card-motto', onClick: () => openCountry(cc) }, fp.yapistir_tr),
            h('div', { class: 'studio-card-actions' },
              h('button', {
                type: 'button',
                class: 'duo-btn duo-btn-ghost duo-btn-sm',
                onClick: () => openCountry(cc),
              }, 'Parmak İzi'),
              h('button', {
                type: 'button',
                class: 'duo-btn duo-btn-green duo-btn-sm',
                onClick: () => startCountryDuo(cc),
              }, 'Çalış →'),
            ),
          );
        }),
      ),
    );
  }

  function openCountry(cc) {
    state.mode = 'countries';
    state.country = cc;
    state.countryBlur = 'tam';
    state.countryTab = 'gorseller';
    state.view = 'country';
    render();
  }

  function render() {
    clear(root);
    if (state.view === 'lesson') root.append(renderLesson());
    else if (state.view === 'summary') root.append(renderSummary());
    else if (state.view === 'country') root.append(renderCountryView());
    else root.append(state.mode === 'countries' ? renderCountriesHome() : renderPathHome());
  }

  // Klavye kısayolları: 1-4 şık, Enter/Space devam
  document.addEventListener('keydown', (e) => {
    if (root.hidden || state.view !== 'lesson' || !state.lesson) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const item = currentItem();
    if (!item) return;
    const card = item.card;
    if (e.key === 'Enter' || e.key === ' ') {
      if (!card.scored || state.lesson.answered) {
        e.preventDefault();
        advance();
      }
      return;
    }
    if (!state.lesson.answered && card.scored && card.options && ['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (card.options[idx] && card.type !== 'ele' && card.type !== 'eslestir') {
        e.preventDefault();
        submitAnswer(card.options[idx].id ?? card.options[idx].key);
      }
    }
  });

  render();

  return {
    env,
    setMode(mode) {
      stopTimer();
      state.mode = mode;
      state.view = 'home';
      state.lesson = null;
      render();
    },
    openCountry,
    startDuoLesson,
    startCountryDuo,
    refresh() {
      if (state.view === 'home') render();
    },
    debug: () => ({ state, env, trainer: trainerData() }),
  };
}
