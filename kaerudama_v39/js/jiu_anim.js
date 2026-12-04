(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウのアニメーション ステートマシン（v3.7 3層ボイス・全経路共通ポリシー・保留rain_end・拍連続補間対応）
   * - 既存12ステート（calm/smile/groove/excited/encore/rain/relief/sigh/worry/fluster/amazed/cheer）とスコア帯5段階マッピングは不変
   * - 発話制限は Kaeru.SpeechPolicy（jiu_voice.js と共有）に完全集約：実音声開始・終了時刻、60秒2枠(10/10/18)、優先90バイパス、14s CD、直近2回禁止(N<=2例外)
   * - moss_guide は吹き出し表示を保証しつつ、実音声には優先度85の通常制限を適用
   * - 慈雨終了時の rain_end は50%抽選を1回行い、当選時は発話可能時刻まで保留（次イベント／他発話／終幕／再戦で破棄）
   */

  var TIER_NAMES = ["見守り", "にこにこ", "ノリノリ", "大はしゃぎ", "アンコール"];
  var TIER_EXPRESSIONS = ["calm", "smile", "groove", "excited", "encore"];
  var TIER_MOTIONS = ["idle_watch", "warm_smile", "rhythm_groove", "excited_hop", "encore_radiant"];
  var TIER_ACTIONS = [null, "clap", "hands_up", "happy_hop", "encore_cheer"];

  var ALL_STATES = [
    "calm",
    "smile",
    "groove",
    "excited",
    "encore",
    "rain",
    "relief",
    "sigh",
    "worry",
    "fluster",
    "amazed",
    "cheer"
  ];
  var MOTION_TAGS = ["look_up", "squall_bracing", "spill_flinch", "result_warm"];
  var SPEECH_TONE_CLASSES = ["tone-rain", "tone-cheer", "tone-warm"];
  var SPEECH_CLOCK_EPS_MS = 1e-6;

  function readMonotonicNowMs() {
    if (global.performance && typeof global.performance.now === "function") {
      var v = global.performance.now();
      if (typeof v === "number" && isFinite(v)) return v;
    }
    return Date.now();
  }

  function getPresCfg() {
    return Kaeru.JIU_PRESENTATION || {};
  }

  function getPolicy() {
    return Kaeru.SpeechPolicy || null;
  }

  var state = {
    timeSec: 0,
    breathPhase: 0,
    lives: 3,
    // 常時層
    blinkTimer: 2.6,
    blinkProg: 0,
    blinkDur: 0.14,
    // 視線・頭遅れ（0.2s）・二次運動バネ
    targetGazeX: 0,
    targetGazeY: 0,
    gazeX: 0,
    gazeY: 0,
    headLagX: 0,
    headLagY: 0,
    prevHeadLagX: 0,
    hairDisp: 0,
    hairVel: 0,
    hoodDisp: 0,
    hoodVel: 0,
    // スクワッシュ＆ストレッチ減衰バネ & 大反応時の回転上限解放タイマー
    squashDisp: 0,
    squashVel: 0,
    burstRotTimer: 0,
    // 誘導連動傾き & 初誕生カエル向き上体傾き
    guideDirTarget: 0,
    guideLeanX: 0,
    frogTurnX: 0,
    // 投下予備動作（0.30s）
    windupActive: false,
    windupProgress: 0,
    windupNormX: 0,
    // 第1層：スコア帯5段階（0..4）＋直近ペース
    cumulativeScore: 0,
    recentEvents: [],
    recentPaceScore: 0,
    tier: 0,
    highestTierCelebrated: 0,
    pendingTierCelebration: 0,
    encoreForced: false,
    // 第2層：割込みイベント（優先度管理）
    activeEvent: null,
    // ピンチ状態（8割前のめり・9割慌て・脱出安堵の遷移）
    pinchLevel: 0,
    pinchLean: 0,
    wasInPinch: false,
    peekRainBtn: false,
    squallWarning: false,
    // 連鎖バウンス減衰（共通の拍へ同期）
    bounceAmp: 0,
    // 吹き出し表示＆アイドル・保留余韻制御（発話履歴本体は Kaeru.SpeechPolicy が単一管理）
    speechClockMs: 0,
    speechClockBaseMs: 0,
    lastWallNowMs: readMonotonicNowMs(),
    activeBubble: null, // { id, startMs, endMs, tone, isGuide }
    lastEventClockMs: 0,
    lastPokeSpeechAtMs: -999000,
    lastDropSpoke: false,
    idleEnabled: false,
    idleEnabledAtMs: 0,
    pendingRainEnd: false,
    tierSpeechFired: {},
    lastLifeSpeechFired: false,
    rainReadyCount: 0,
    lastLineId: null,
    lastTone: null,
    lastLayer: null,
    speechEl: null,
    speechTimer: null
  };

  function syncSpeechClock() {
    var pol = getPolicy();
    if (pol && typeof pol.syncClock === "function") {
      state.speechClockMs = pol.syncClock() * 1000;
      state.speechClockBaseMs = state.speechClockMs;
      state.lastWallNowMs = readMonotonicNowMs();
      return state.speechClockMs;
    }
    var wallNow = readMonotonicNowMs();
    if (wallNow < state.lastWallNowMs) {
      state.speechClockBaseMs = state.speechClockMs;
      state.lastWallNowMs = wallNow;
      return state.speechClockMs;
    }
    state.speechClockMs = state.speechClockBaseMs + (wallNow - state.lastWallNowMs);
    return state.speechClockMs;
  }

  function clearSpeechVisual() {
    if (state.speechTimer) {
      clearTimeout(state.speechTimer);
      state.speechTimer = null;
    }
    state.activeBubble = null;
    if (state.speechEl) {
      state.speechEl.classList.remove("visible");
      state.speechEl.classList.remove("pop");
    }
  }

  function expireBubbleIfNeeded(nowMs) {
    if (state.activeBubble && nowMs + SPEECH_CLOCK_EPS_MS >= state.activeBubble.endMs) {
      clearSpeechVisual();
      return true;
    }
    return false;
  }

  function scheduleSpeechHideTimer(delayMs) {
    if (state.speechTimer) {
      clearTimeout(state.speechTimer);
      state.speechTimer = null;
    }
    var waitMs = Math.max(0, Math.ceil(delayMs));
    state.speechTimer = setTimeout(function () {
      state.speechTimer = null;
      var nowMs = syncSpeechClock(0);
      if (state.activeBubble) {
        var remainMs = state.activeBubble.endMs - nowMs;
        if (remainMs > SPEECH_CLOCK_EPS_MS) {
          scheduleSpeechHideTimer(remainMs);
          return;
        }
      }
      clearSpeechVisual();
    }, waitMs);
  }

  // 直接 JiuVoice.play() 呼び出しと連動（保留 rain_end キャンセル・割込み時の古い吹き出し消去）
  if (getPolicy() && typeof getPolicy().subscribe === "function") {
    getPolicy().subscribe(function (ev) {
      if (!ev) return;
      if (ev.lineId !== "rain_end") {
        state.pendingRainEnd = false;
      }
      if (ev.source === "voice") {
        state.lastLineId = ev.lineId;
        state.lastLayer = ev.layer;
        if (state.activeBubble && ev.lineId !== "moss_guide") {
          clearSpeechVisual();
        }
      }
    });
  }

  function resetAnimFields(speechEl, preserveSpeechHistory) {
    clearSpeechVisual();
    state.timeSec = 0;
    state.breathPhase = 0;
    state.lives = (Kaeru.RULES && Kaeru.RULES.MAX_LIVES) || 3;
    state.blinkTimer = 2.4 + Math.random() * 2.2;
    state.blinkProg = 0;
    state.targetGazeX = 0;
    state.targetGazeY = 0;
    state.gazeX = 0;
    state.gazeY = 0;
    state.headLagX = 0;
    state.headLagY = 0;
    state.prevHeadLagX = 0;
    state.hairDisp = 0;
    state.hairVel = 0;
    state.hoodDisp = 0;
    state.hoodVel = 0;
    state.squashDisp = 0;
    state.squashVel = 0;
    state.burstRotTimer = 0;
    state.guideDirTarget = 0;
    state.guideLeanX = 0;
    state.frogTurnX = 0;
    state.windupActive = false;
    state.windupProgress = 0;
    state.windupNormX = 0;
    state.cumulativeScore = 0;
    state.recentEvents = [];
    state.recentPaceScore = 0;
    state.tier = 0;
    state.highestTierCelebrated = 0;
    state.pendingTierCelebration = 0;
    state.encoreForced = false;
    state.activeEvent = null;
    state.pinchLevel = 0;
    state.pinchLean = 0;
    state.wasInPinch = false;
    state.peekRainBtn = false;
    state.squallWarning = false;
    state.bounceAmp = 0;
    state.lastDropSpoke = false;
    state.idleEnabled = false;
    state.pendingRainEnd = false;
    state.tierSpeechFired = {};
    state.lastLifeSpeechFired = false;
    state.rainReadyCount = 0;

    var pol = getPolicy();
    if (preserveSpeechHistory) {
      if (pol && typeof pol.resetForMatch === "function") {
        pol.resetForMatch();
      }
      var curMs = syncSpeechClock(0);
      state.lastEventClockMs = curMs;
      state.idleEnabledAtMs = curMs;
    } else {
      if (pol && typeof pol.resetAll === "function") {
        pol.resetAll();
      }
      state.speechClockMs = 0;
      state.speechClockBaseMs = 0;
      state.lastWallNowMs = readMonotonicNowMs();
      state.lastEventClockMs = 0;
      state.idleEnabledAtMs = 0;
      state.lastPokeSpeechAtMs = -999000;
      state.lastLineId = null;
      state.lastTone = null;
      state.lastLayer = null;
    }

    state.speechEl = speechEl || state.speechEl;
    if (state.speechEl) {
      state.speechEl.classList.remove("visible");
      state.speechEl.classList.remove("pop");
      for (var i = 0; i < SPEECH_TONE_CLASSES.length; i++) {
        state.speechEl.classList.remove(SPEECH_TONE_CLASSES[i]);
      }
    }
  }

  function reset(speechEl) {
    resetAnimFields(speechEl, false);
  }

  function resetForMatch(speechEl) {
    resetAnimFields(speechEl, true);
  }

  function triggerSquash(amount) {
    if (!amount) return;
    state.squashDisp = Math.max(-1.4, Math.min(1.4, state.squashDisp + amount * 0.55));
    state.squashVel = Math.max(-18, Math.min(18, state.squashVel + amount * 7.5));
  }

  function applySpeechDOM(text, tone, durMs) {
    if (!state.speechEl) return;
    state.speechEl.textContent = text;
    for (var i = 0; i < SPEECH_TONE_CLASSES.length; i++) {
      state.speechEl.classList.remove(SPEECH_TONE_CLASSES[i]);
    }
    if (tone === "rain" || tone === "cheer" || tone === "warm") {
      state.speechEl.classList.add("tone-" + tone);
    }
    state.speechEl.classList.remove("pop");
    void state.speechEl.offsetWidth;
    state.speechEl.classList.add("visible");
    state.speechEl.classList.add("pop");
    scheduleSpeechHideTimer(durMs);
  }

  /**
   * カテゴリ選出（Kaeru.SpeechPolicy へ集約・禁止IDへのフォールバックなし・N<=2 例外対応）
   */
  function pickCategoryLine(category, candidateIds) {
    var pol = getPolicy();
    if (pol && typeof pol.pickCategoryLine === "function") {
      var nowSec = syncSpeechClock(0) / 1000;
      return pol.pickCategoryLine(category, candidateIds, nowSec);
    }
    return Array.isArray(candidateIds) && candidateIds.length > 0 ? candidateIds[0] : null;
  }

  function sayCategory(category, candidateIds, opts) {
    var id = pickCategoryLine(category, candidateIds);
    if (!id) return false;
    var mergedOpts = opts ? Object.assign({}, opts) : {};
    if (!mergedOpts.category) mergedOpts.category = category;
    if (Array.isArray(candidateIds)) mergedOpts.candidateCount = candidateIds.length;
    return say(id, mergedOpts);
  }

  /**
   * ジウの発話窓口（全経路共通ポリシー統合・呼び出し互換維持）
   * - 呼び出し形式：say("leapfrog") / say("leapfrog", { layer, priority }) / say(text, kindOrOpts) すべて互換対応
   * - moss_guide は吹き出し表示を保証しつつ、実音声には優先度85の通常制限を適用する（枠外再生・無条件割込み禁止）
   * - 実音声再生時は JiuVoice.playForAnim() を経由して実音声の開始・終了時刻で単一ポリシーを記録する
   */
  function say(lineIdOrText, kindOrOpts) {
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var cfg = getPresCfg();
    var opts = kindOrOpts && typeof kindOrOpts === "object" ? kindOrOpts : null;
    var lineId = null;
    var lineDef = null;
    var text = null;

    if (typeof lineIdOrText === "string" && lines[lineIdOrText]) {
      lineId = lineIdOrText;
      lineDef = lines[lineId];
      text = lineDef.text;
    } else if (typeof kindOrOpts === "string" && lines[kindOrOpts]) {
      lineId = kindOrOpts;
      lineDef = lines[lineId];
      text = lineIdOrText || lineDef.text;
    } else if (opts && typeof opts.id === "string" && lines[opts.id]) {
      lineId = opts.id;
      lineDef = lines[lineId];
      text = lineIdOrText || lineDef.text;
    } else {
      lineId = (typeof kindOrOpts === "string" && kindOrOpts) || (opts && opts.id) || "custom";
      text = lineIdOrText;
    }

    if (!text) return false;

    var nowMs = syncSpeechClock(0);
    var nowSec = nowMs / 1000;
    expireBubbleIfNeeded(nowMs);

    // 苔玉ガイド：吹き出し表示は保証し、実音声には優先度85の共通制限を適用する
    if (lineId === "moss_guide") {
      var guideDurMs = opts && typeof opts.durationMs === "number" ? opts.durationMs : 2600;
      state.activeBubble = {
        id: "moss_guide",
        startMs: nowMs,
        endMs: nowMs + guideDurMs,
        tone: "warm",
        showBubble: true,
        isGuide: true
      };
      state.lastLineId = "moss_guide";
      state.lastTone = "warm";
      state.lastLayer = "full";
      applySpeechDOM(text, "warm", guideDurMs);

      if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.play === "function") {
        // 優先度85の通常制限（60秒枠・最小間隔・単一排他・CD）をそのまま適用（bypassCap/preempt なし）
        var voiceAudible = !!(Kaeru.Audio && typeof Kaeru.Audio.isAudible === "function" && Kaeru.Audio.isAudible());
        if (voiceAudible) {
          Kaeru.JiuVoice.play("moss_guide", { layer: "full", priority: 85 });
        } else if (typeof Kaeru.JiuVoice.playForAnim !== "function") {
          // テスト用スタブ（SpeechPolicy 評価を通してから呼ぶ）
          var polStub = getPolicy();
          if (!polStub || polStub.evaluate({ lineId: "moss_guide", layer: "full", category: "moss_guide", priority: 85 }, nowSec).ok) {
            Kaeru.JiuVoice.play("moss_guide", { layer: "full", priority: 85 });
          }
        }
      }
      return true;
    }

    var pol = getPolicy();
    var spec =
      pol && typeof pol.resolveLineSpec === "function"
        ? pol.resolveLineSpec(lineId, {
            layer: opts && typeof opts.layer === "string" ? opts.layer : undefined,
            category: opts && typeof opts.category === "string" ? opts.category : undefined,
            priority: opts && typeof opts.priority === "number" ? opts.priority : undefined,
            cooldownSec: opts && typeof opts.cooldownSec === "number" ? opts.cooldownSec : undefined,
            maxPerMatch: opts && typeof opts.maxPerMatch === "number" ? opts.maxPerMatch : undefined
          })
        : {
            lineId: lineId,
            layer: (lineDef && lineDef.layer) || (opts && typeof opts.layer === "string" && opts.layer) || "full",
            category: (lineDef && lineDef.category) || (opts && typeof opts.category === "string" && opts.category) || lineId,
            priority:
              lineDef && typeof lineDef.priority === "number"
                ? lineDef.priority
                : opts && typeof opts.priority === "number"
                ? opts.priority
                : 60,
            cooldownSec:
              lineDef && typeof lineDef.cooldownSec === "number"
                ? lineDef.cooldownSec
                : cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC !== undefined
                ? cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC
                : 14.0,
            maxPerMatch: lineDef && lineDef.maxPerMatch ? lineDef.maxPerMatch : 0
          };
    var layer = spec.layer;
    var isShort = layer === "short";
    var category = spec.category;
    var showBubble =
      opts && typeof opts.showBubble === "boolean"
        ? opts.showBubble
        : isShort
        ? false
        : lineDef && typeof lineDef.showBubble === "boolean"
        ? lineDef.showBubble
        : true;
    var bubbleText =
      (opts && typeof opts.bubbleText === "string" && opts.bubbleText) ||
      (lineDef && lineDef.bubbleText) ||
      text;
    var priority = spec.priority;
    var idCooldownSec = spec.cooldownSec;
    var maxPerMatch = spec.maxPerMatch;
    var tone = (opts && opts.tone) || (lineDef && lineDef.tone) || "warm";
    var durMs =
      opts && typeof opts.durationMs === "number"
        ? opts.durationMs
        : (lineDef && lineDef.durationMs) || (isShort ? 600 : 1550);

    // 通常発話ではオプションによる CD・直近ID・枠・割込み解除を一切許可しない
    var req = {
      lineId: lineId,
      layer: layer,
      category: category,
      priority: priority,
      cooldownSec: idCooldownSec,
      maxPerMatch: maxPerMatch
    };

    var didPreempt = false;
    var canPlayRealAudio = !!(
      Kaeru.Audio &&
      typeof Kaeru.Audio.isAudible === "function" &&
      Kaeru.Audio.isAudible() &&
      Kaeru.JiuVoice &&
      typeof Kaeru.JiuVoice.playForAnim === "function" &&
      typeof Kaeru.JiuVoice.resolvePreset === "function" &&
      Kaeru.JiuVoice.resolvePreset(lineId)
    );

    if (canPlayRealAudio) {
      // 実音声再生＋共通ポリシー判定・実音声開始/終了時刻コミットを一元実行
      var audioRes = Kaeru.JiuVoice.playForAnim(lineId, req);
      if (!audioRes || !audioRes.ok) {
        return false;
      }
      didPreempt = !!audioRes.didPreempt;
    } else {
      // 無音・ヘッドレス・カスタムテストID経路でも同じ共通ポリシーで判定・コミット
      if (pol) {
        var evalRes = pol.evaluate(req, nowSec);
        if (!evalRes.ok) {
          return false;
        }
        didPreempt = !!evalRes.didPreempt;
        pol.commit(req, {
          nowSec: nowSec,
          startSec: nowSec,
          endSec: nowSec + durMs / 1000,
          isAudio: false,
          source: "anim"
        });
      }
      // テスト用カスタムスタブが JiuVoice に差し替えられている場合のみ通知
      if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.play === "function" && typeof Kaeru.JiuVoice.playForAnim !== "function") {
        Kaeru.JiuVoice.play(lineId, {
          layer: layer,
          priority: priority
        });
      }
    }

    if (lineId !== "rain_end") {
      state.pendingRainEnd = false;
    }

    state.lastLineId = lineId;
    state.lastTone = tone;
    state.lastLayer = layer;

    if (showBubble) {
      state.activeBubble = {
        id: lineId,
        startMs: nowMs,
        endMs: nowMs + durMs,
        tone: tone,
        showBubble: true,
        isGuide: false
      };
      applySpeechDOM(bubbleText, tone, durMs);
    } else if (didPreempt) {
      clearSpeechVisual();
    }

    return true;
  }

  /**
   * 複数発話候補（誕生＋合唱＋スコア節目＋連鎖＋飛び級等）を、
   * 台詞IDを確定した上で共通判定と同一の優先度で整列・評価する（指示4）
   */
  function sayBestCandidate(candidates) {
    if (!Array.isArray(candidates) || candidates.length === 0) return false;
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var pol = getPolicy();
    var resolvedList = [];
    for (var idx = 0; idx < candidates.length; idx++) {
      var c = candidates[idx];
      if (!c) continue;
      var resolvedId = null;
      if (typeof c.id === "string" && c.id) {
        resolvedId = c.id;
      } else if (c.category && Array.isArray(c.ids)) {
        resolvedId = pickCategoryLine(c.category, c.ids);
      } else if (typeof c.resolveId === "function") {
        resolvedId = c.resolveId();
      }
      if (!resolvedId && typeof c.run !== "function") {
        continue;
      }
      var pri = 0;
      if (resolvedId) {
        if (pol && typeof pol.resolveLineSpec === "function") {
          pri = pol.resolveLineSpec(resolvedId, c.opts || c).priority;
        } else if (lines[resolvedId] && typeof lines[resolvedId].priority === "number") {
          pri = lines[resolvedId].priority;
        } else if (typeof c.priority === "number") {
          pri = c.priority;
        }
      } else if (typeof c.priority === "number") {
        pri = c.priority;
      }
      resolvedList.push({ cand: c, resolvedId: resolvedId, pri: pri, idx: idx });
    }

    resolvedList.sort(function (a, b) {
      if (b.pri !== a.pri) return b.pri - a.pri;
      return a.idx - b.idx;
    });

    for (var i = 0; i < resolvedList.length; i++) {
      var item = resolvedList[i];
      var cand = item.cand;
      if (typeof cand.chance === "number" && cand.chance < 1) {
        if (Math.random() >= cand.chance) continue;
      }
      var ok = false;
      if (item.resolvedId) {
        var mergedOpts = cand.opts ? Object.assign({}, cand.opts) : {};
        if (cand.category && !mergedOpts.category) mergedOpts.category = cand.category;
        ok = say(item.resolvedId, mergedOpts);
      } else if (typeof cand.run === "function") {
        ok = !!cand.run();
      }
      if (ok) return true;
    }
    return false;
  }

  function pushEvent(kind, priority, duration, opts) {
    opts = opts || {};
    if (!opts.force && state.activeEvent && state.activeEvent.priority > priority) {
      return false;
    }
    if (
      state.activeEvent &&
      state.activeEvent.kind === "tier_celebrate" &&
      !state.activeEvent.rendered &&
      state.activeEvent.tier > state.highestTierCelebrated
    ) {
      state.pendingTierCelebration = Math.max(state.pendingTierCelebration, state.activeEvent.tier);
    }
    state.activeEvent = {
      kind: kind,
      priority: priority,
      timer: 0,
      duration: duration || 0.9,
      intensity: opts.intensity || 1.0,
      targetX: opts.targetX !== undefined ? opts.targetX : 0,
      targetY: opts.targetY !== undefined ? opts.targetY : 0,
      action: opts.action || null,
      tier: opts.tier || 0,
      motionTag: opts.motionTag || null,
      expression: opts.expression || null,
      rendered: false
    };
    if (opts.bounce) {
      state.bounceAmp = Math.max(state.bounceAmp, opts.bounce);
    }
    return true;
  }

  function tryLaunchPendingTierCelebration() {
    var targetTier = state.pendingTierCelebration;
    if (!targetTier || targetTier <= state.highestTierCelebrated) {
      state.pendingTierCelebration = 0;
      return false;
    }
    var launched = pushEvent("tier_celebrate", 70, 1.15, {
      action: TIER_ACTIONS[targetTier] || "clap",
      tier: targetTier,
      intensity: 0.7 + targetTier * 0.25,
      bounce: 4.5 + targetTier * 1.2
    });
    if (launched) {
      if (Kaeru.Audio && Kaeru.Audio.playTierUp) {
        Kaeru.Audio.playTierUp(targetTier);
      }
      return true;
    }
    return false;
  }

  function markTierCelebrationDrawn(tier) {
    if (!tier || tier <= 0) return false;
    if (state.activeEvent && state.activeEvent.kind === "tier_celebrate") {
      state.activeEvent.rendered = true;
    }
    if (tier > state.highestTierCelebrated) {
      state.highestTierCelebrated = tier;
      if (state.pendingTierCelebration <= state.highestTierCelebrated) {
        state.pendingTierCelebration = 0;
      }
      return true;
    }
    return false;
  }

  function setGazeTarget(normX, normY) {
    state.targetGazeX = Math.max(-1, Math.min(1, normX || 0));
    state.targetGazeY = Math.max(-1, Math.min(1, normY || 0));
  }

  function setGuideDirection(dir) {
    state.guideDirTarget = Math.max(-1, Math.min(1, dir || 0));
  }

  function setWindup(active, progress, normX) {
    state.windupActive = !!active;
    state.windupProgress = Math.max(0, Math.min(1, progress || 0));
    if (normX !== undefined) {
      state.windupNormX = Math.max(-1, Math.min(1, normX));
    }
  }

  function setEncore(flag) {
    state.encoreForced = !!flag;
    recomputeScoreTier(false);
  }

  function recomputeScoreTier(allowCelebrate, opts) {
    opts = opts || {};
    var thresholds = Kaeru.RULES.SCORE_TIERS || [0, 1200, 4000, 9500, 17500];
    var effective = state.cumulativeScore + state.recentPaceScore * 1.5;
    var computed = 0;
    for (var i = thresholds.length - 1; i >= 0; i--) {
      if (effective >= thresholds[i]) {
        computed = i;
        break;
      }
    }
    if (state.encoreForced) computed = 4;
    if (!state.encoreForced && computed >= 2 && state.recentPaceScore < 40 && state.cumulativeScore < thresholds[4]) {
      computed = Math.max(1, computed - 1);
    }

    var prevTier = state.tier;
    state.tier = computed;

    if (allowCelebrate && computed > state.highestTierCelebrated && computed >= 1) {
      state.pendingTierCelebration = Math.max(state.pendingTierCelebration, computed);
      var launched = tryLaunchPendingTierCelebration();
      var tierSpeechId = null;
      if (computed >= 3 && !state.tierSpeechFired[3]) {
        state.tierSpeechFired[3] = true;
        tierSpeechId = "tier_excited";
      } else if (computed === 2 && !state.tierSpeechFired[2]) {
        state.tierSpeechFired[2] = true;
        tierSpeechId = "tier_groove";
      } else if (computed === 1 && !state.tierSpeechFired[1]) {
        state.tierSpeechFired[1] = true;
        tierSpeechId = "tier_smile";
      }
      if (tierSpeechId && !opts.skipSpeech) {
        say(tierSpeechId);
      }
      return {
        tierChanged: computed !== prevTier,
        newTier: computed,
        prevTier: prevTier,
        celebrated: launched,
        deferred: !launched,
        tierSpeechId: tierSpeechId
      };
    }
    return { tierChanged: computed !== prevTier, newTier: computed, prevTier: prevTier, celebrated: false, deferred: false, tierSpeechId: null };
  }

  function recordScore(newTotalScore, deltaPts, opts) {
    state.cumulativeScore = Math.max(0, newTotalScore || 0);
    if (deltaPts && deltaPts > 0) {
      state.recentEvents.push({ t: state.timeSec, pts: deltaPts });
      state.recentPaceScore += deltaPts;
    } else if (deltaPts && deltaPts < 0) {
      state.recentPaceScore = Math.max(0, state.recentPaceScore + deltaPts);
    }
    return recomputeScoreTier(deltaPts > 0, opts);
  }

  function markGameEvent() {
    state.lastEventClockMs = syncSpeechClock(0);
    // 次のゲームイベントが発生したら保留中の慈雨余韻は破棄
    state.pendingRainEnd = false;
  }

  function clearPendingRainEnd() {
    state.pendingRainEnd = false;
  }

  function onLand() {
    triggerSquash(-0.42);
  }

  function onDrop(isFastDrop) {
    if (isFastDrop) {
      if (Math.random() < 0.35) {
        return say("drop_fast");
      }
      return false;
    }
    if (state.lastDropSpoke) {
      state.lastDropSpoke = false;
      return false;
    }
    if (Math.random() < 0.25) {
      var spoke = sayCategory("drop", ["drop_1", "drop_2", "drop_3"]);
      state.lastDropSpoke = !!spoke;
      return spoke;
    }
    return false;
  }

  function onPoke() {
    var cfg = getPresCfg();
    var pokeCdMs = (typeof cfg.SPEECH_POKE_COOLDOWN_SEC === "number" ? cfg.SPEECH_POKE_COOLDOWN_SEC : 4.0) * 1000;
    var nowMs = syncSpeechClock(0);
    if (state.lastPokeSpeechAtMs > -900000 && nowMs - state.lastPokeSpeechAtMs + SPEECH_CLOCK_EPS_MS < pokeCdMs) {
      return false;
    }
    if (Math.random() < 0.40) {
      var id = Math.random() < 0.25 ? "poke_2" : "poke_1";
      var spoke = say(id);
      if (spoke) {
        state.lastPokeSpeechAtMs = nowMs;
      }
      return spoke;
    }
    return false;
  }

  function onChain(chainCount, opts) {
    opts = opts || {};
    markGameEvent();
    var bounce = Math.min(8.5, 2.2 + chainCount * 1.8);
    state.bounceAmp = Math.max(state.bounceAmp, bounce);
    triggerSquash(Math.min(1.15, 0.45 + chainCount * 0.20));
    if (chainCount >= 5) {
      pushEvent("chain_joy", 65, 1.15, { intensity: 1.35, bounce: bounce });
      if (!opts.skipSpeech) say("chain5_plus");
    } else if (chainCount === 4) {
      pushEvent("chain_joy", 65, 1.05, { intensity: 1.25, bounce: bounce });
      if (!opts.skipSpeech) sayCategory("chain4", ["chain4", "chain4_2"]);
    } else if (chainCount === 3) {
      pushEvent("chain_joy", 65, 1.05, { intensity: 1.2, bounce: bounce });
      if (!opts.skipSpeech) sayCategory("chain3", ["chain3", "chain3_2"]);
    } else if (chainCount === 2) {
      pushEvent("smile", 40, 0.7, { intensity: 0.85, bounce: bounce });
      if (!opts.skipSpeech && Math.random() < 0.70) {
        sayCategory("chain2", ["chain2_1", "chain2_2"]);
      }
    } else {
      pushEvent("smile", 30, 0.55, { intensity: 0.6, bounce: 1.8 });
      if (!opts.skipSpeech && Math.random() < 0.35) {
        sayCategory("merge", ["merge_1", "merge_2", "merge_3", "merge_4"]);
      }
    }
  }

  function onLeapfrog(normX, normY, opts) {
    opts = opts || {};
    markGameEvent();
    pushEvent("leapfrog", 74, 1.10, {
      intensity: 1.35,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: 6.5
    });
    triggerSquash(1.4);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.65);
    if (!opts.skipSpeech) {
      say("leapfrog");
    }
  }

  function onMossCrack() {
    markGameEvent();
    if (Math.random() < 0.30) {
      return say("moss_crack");
    }
    return false;
  }

  function onMossBloom(normX, normY) {
    markGameEvent();
    pushEvent("moss_bloom", 74, 0.95, {
      intensity: 1.15,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: 5.0
    });
    triggerSquash(1.0);
    say("moss_bloom");
  }

  function getFirstBirthLineId(stage) {
    if (stage === 2) return "birth_tadpole";
    if (stage === 3) return "birth_small";
    if (stage === 4) return "birth_kiobi";
    if (stage === 5) return "birth_big";
    if (stage === 6) return "birth_cobalt";
    if (stage === 7) return "birth_akame";
    return null;
  }

  function onFirstBirth(stage, normX, normY, opts) {
    opts = opts || {};
    markGameEvent();
    var big = stage >= 5;
    if (stage >= 3) {
      pushEvent("frog_catch", 78, big ? 1.35 : 0.95, {
        intensity: big ? 1.45 : 0.95,
        targetX: Math.max(-1, Math.min(1, normX || 0)),
        targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
        bounce: big ? 7.0 : 4.2
      });
      triggerSquash(big ? 1.2 : 0.85);
    } else {
      pushEvent("smile", 42, 0.75, { intensity: 0.75, bounce: 2.8 });
      triggerSquash(0.6);
    }
    if (!opts.skipSpeech) {
      var id = getFirstBirthLineId(stage);
      if (id) return say(id);
    }
    return false;
  }

  function onRepeatBirth(stage, opts) {
    opts = opts || {};
    markGameEvent();
    if (stage < 5) return false;
    if (!opts.skipRoll && Math.random() >= 0.40) return false;
    if (stage === 5) return sayCategory("birth_big", ["birth_big_2", "birth_big"]);
    if (stage === 6) return say("birth_cobalt");
    if (stage === 7) return say("birth_akame");
    return false;
  }

  function onDeparture(normX, normY, opts) {
    markGameEvent();
    opts = opts || {};
    pushEvent("departure", 92, 1.45, {
      intensity: 1.5,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: 6.8
    });
    triggerSquash(1.15);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.90);
    if (!opts.skipSpeech) {
      say("departure");
    }
  }

  function onLifeRecover() {
    markGameEvent();
    pushEvent("life_recover", 92, 1.45, {
      intensity: 1.45,
      bounce: 6.0
    });
    triggerSquash(1.1);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.85);
    say("life_recover");
  }

  function onRainReady() {
    markGameEvent();
    state.rainReadyCount++;
    pushEvent("rain_ready", 92, 1.10, {
      intensity: 1.2,
      bounce: 4.5
    });
    triggerSquash(0.85);
    if (state.rainReadyCount === 1) {
      say("rain_ready");
    } else {
      sayCategory("rain_ready", ["rain_ready_2", "rain_ready"]);
    }
  }

  function onRainStart() {
    markGameEvent();
    pushEvent("rain", 88, Kaeru.RULES.JIU_DURATION_SEC, {
      intensity: 1.15,
      bounce: 4.0,
      motionTag: "look_up"
    });
    triggerSquash(0.8);
    sayCategory("rain_start", ["rain_start", "rain_start_2"]);
  }

  /**
   * 慈雨終了時の余韻（指示5）：50%抽選を一度行い、当選した余韻を発話可能時刻まで保留する
   */
  function onRainEnd() {
    syncSpeechClock(0);
    if (Math.random() >= 0.50) {
      state.pendingRainEnd = false;
      return false;
    }
    if (say("rain_end")) {
      state.pendingRainEnd = false;
      return true;
    }
    state.pendingRainEnd = true;
    return false;
  }

  function onSquallStart(isHalved) {
    markGameEvent();
    pushEvent("squall_start", 76, 1.15, {
      intensity: isHalved ? 0.9 : 1.15,
      bounce: 2.0,
      motionTag: "squall_bracing"
    });
    triggerSquash(-0.65);
    say("squall_start");
  }

  function onGrandChorusStart(opts) {
    opts = opts || {};
    markGameEvent();
    state.encoreForced = true;
    recomputeScoreTier(false);
    pushEvent("grand_chorus", 98, 2.55, { intensity: 1.6, bounce: 8.5 });
    triggerSquash(1.35);
    state.burstRotTimer = Math.max(state.burstRotTimer, 1.1);
    if (!opts.skipSpeech) {
      say("grand_chorus");
    }
  }

  function onShortGrandChorusStart(opts) {
    opts = opts || {};
    markGameEvent();
    state.encoreForced = true;
    recomputeScoreTier(false);
    pushEvent("grand_chorus_short", 90, Kaeru.RULES.GRAND_CHORUS_SHORT_DURATION_SEC || 1.20, { intensity: 1.35, bounce: 6.5 });
    triggerSquash(1.1);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.85);
    if (!opts.skipSpeech) {
      say("short_chorus");
    }
  }

  function onEndingSigh() {
    state.pendingRainEnd = false;
    pushEvent("ending_sigh", 95, (Kaeru.RULES.ENDING_JELLY_SEC || 0.60) + 0.25, { intensity: 0.8 });
  }

  function onResult(info) {
    state.pendingRainEnd = false;
    info = info || {};
    var isGood = !!(info.isNewRecord || (info.grandChorusCount && info.grandChorusCount > 0));
    var isEarly =
      !isGood &&
      !!(
        info.earlyEnd ||
        (typeof info.spawnedCount === "number" &&
          info.spawnedCount < 35 &&
          typeof info.score === "number" &&
          info.score < 1200)
      );
    var expr = isGood ? "cheer" : isEarly ? "relief" : "smile";
    var canForce = !!(state.activeEvent && state.activeEvent.kind === "ending_sigh");
    pushEvent("result", 92, 999, {
      intensity: isGood ? 1.25 : 0.95,
      expression: expr,
      motionTag: "result_warm",
      bounce: isGood ? 4.5 : 1.5,
      force: canForce
    });
    return expr;
  }

  function onOpeningCue() {
    markGameEvent();
    pushEvent("opening", 80, Kaeru.RULES.OPENING_DURATION_SEC, { intensity: 1.0, bounce: 3.5 });
    sayCategory("opening", ["opening", "opening_2", "opening_3"]);
  }

  function onSpill(livesAfter) {
    markGameEvent();
    pushEvent("spill_worry", 72, 1.15, {
      intensity: 1.1,
      bounce: 2.2,
      motionTag: "spill_flinch"
    });
    triggerSquash(-1.3);
    if (livesAfter === undefined || livesAfter > 0) {
      say("pinch_care");
    }
  }

  function setSquallWarning(active) {
    var next = !!active;
    var prev = state.squallWarning;
    state.squallWarning = next;
    if (next && !prev) {
      markGameEvent();
      say("squall_warn");
    }
  }

  function setIdleEnabled(flag) {
    var next = !!flag;
    if (next && !state.idleEnabled) {
      state.idleEnabledAtMs = syncSpeechClock(0);
    }
    state.idleEnabled = next;
  }

  function setPinchState(heightRatio, rainAvailable, lives) {
    var warn = Kaeru.RULES.PINCH_WARN_RATIO;
    var fluster = Kaeru.RULES.PINCH_FLUSTER_RATIO;
    var relief = Kaeru.RULES.PINCH_RELIEF_RATIO;
    var prevPinchLevel = state.pinchLevel;
    var polSnap = getPolicy() ? getPolicy().getSnapshot() : null;
    var saidCounts = polSnap ? polSnap.saidCounts : {};
    if (typeof lives === "number" && isFinite(lives)) {
      state.lives = Math.max(0, Math.floor(lives));
      if (state.lives === 1 && !state.lastLifeSpeechFired) {
        state.lastLifeSpeechFired = true;
        say("pinch_last_life");
      }
    }

    if (heightRatio >= fluster) {
      state.pinchLevel = 2;
      state.wasInPinch = true;
      state.peekRainBtn = !!rainAvailable;
      if (rainAvailable && prevPinchLevel >= 1 && (saidCounts.pinch_rain_hint || 0) < 2) {
        if (!say("pinch_rain_hint")) {
          say("pinch_fluster");
        }
      } else {
        if (!say("pinch_fluster") && rainAvailable) {
          say("pinch_rain_hint");
        }
      }
    } else if (heightRatio >= warn) {
      state.pinchLevel = 1;
      state.wasInPinch = true;
      state.peekRainBtn = !!rainAvailable;
      if (prevPinchLevel === 0) {
        if (!say("pinch_warn") && rainAvailable) {
          say("pinch_rain_hint");
        }
      } else if (rainAvailable) {
        say("pinch_rain_hint");
      } else {
        say("pinch_warn");
      }
    } else {
      if (state.wasInPinch && heightRatio <= relief) {
        state.wasInPinch = false;
        pushEvent("relief", 55, 1.05, { intensity: 0.9, bounce: 2.0 });
        sayCategory("relief", ["relief", "relief_2"]);
      }
      state.pinchLevel = 0;
      state.peekRainBtn = false;
    }
  }

  function checkPendingRainEnd() {
    if (!state.pendingRainEnd) return false;
    if (say("rain_end")) {
      state.pendingRainEnd = false;
      return true;
    }
    return false;
  }

  function checkIdleSpeech(nowMs) {
    if (!state.idleEnabled || state.pendingRainEnd) return false;
    var pol = getPolicy();
    var polSnap = pol ? pol.getSnapshot() : null;
    if (polSnap && polSnap.activeSpeech) return false;
    if (!polSnap && state.activeBubble) return false;

    var cfg = getPresCfg();
    var triggerMs = (typeof cfg.SPEECH_IDLE_TRIGGER_SEC === "number" ? cfg.SPEECH_IDLE_TRIGGER_SEC : 9.0) * 1000;
    var quietEvMs = (typeof cfg.SPEECH_IDLE_QUIET_EVENT_SEC === "number" ? cfg.SPEECH_IDLE_QUIET_EVENT_SEC : 4.0) * 1000;
    var idleCdMs = (typeof cfg.SPEECH_IDLE_COOLDOWN_SEC === "number" ? cfg.SPEECH_IDLE_COOLDOWN_SEC : 18.0) * 1000;

    var lastAnyEndMs = polSnap && polSnap.lastAnySpeechEndSec > -900 ? polSnap.lastAnySpeechEndSec * 1000 : -999000;
    var lastIdleMs = polSnap && polSnap.lastIdleSaidAtSec > -900 ? polSnap.lastIdleSaidAtSec * 1000 : -999000;

    var lastSpeechRef = lastAnyEndMs > -900000 ? lastAnyEndMs : state.idleEnabledAtMs;
    if (nowMs - lastSpeechRef + SPEECH_CLOCK_EPS_MS < triggerMs) return false;
    if (nowMs - state.lastEventClockMs + SPEECH_CLOCK_EPS_MS < quietEvMs) return false;
    if (lastIdleMs > -900000 && nowMs - lastIdleMs + SPEECH_CLOCK_EPS_MS < idleCdMs) return false;

    return sayCategory("idle", ["idle_hum_1", "idle_hum_2", "idle_wait_1", "idle_wait_2"]);
  }

  function update(dt) {
    var speechNowMs = syncSpeechClock();
    expireBubbleIfNeeded(speechNowMs);
    checkPendingRainEnd();
    checkIdleSpeech(speechNowMs);

    if (!dt || dt <= 0) return;
    var stepDt = Math.min(0.08, dt);
    state.timeSec += stepDt;

    var cfg = getPresCfg();
    var breathPeriod =
      state.lives <= 1
        ? cfg.BREATH_PERIOD_LAST_LIFE_SEC || 2.6
        : cfg.BREATH_PERIOD_NORMAL_SEC || 4.0;
    state.breathPhase += (stepDt * Math.PI * 2) / breathPeriod;

    if (state.burstRotTimer > 0) {
      state.burstRotTimer = Math.max(0, state.burstRotTimer - stepDt);
    }

    var cutoff = state.timeSec - 18.0;
    while (state.recentEvents.length > 0 && state.recentEvents[0].t < cutoff) {
      state.recentPaceScore = Math.max(0, state.recentPaceScore - state.recentEvents[0].pts);
      state.recentEvents.shift();
    }
    recomputeScoreTier(false);

    // まばたき（2〜6秒ランダム間隔）
    if (state.blinkProg > 0) {
      state.blinkProg += stepDt / state.blinkDur;
      if (state.blinkProg >= 1) {
        state.blinkProg = 0;
        state.blinkTimer = 2.0 + Math.random() * 4.0;
      }
    } else {
      state.blinkTimer -= stepDt;
      if (state.blinkTimer <= 0) {
        state.blinkProg = 0.001;
      }
    }

    // 割込みイベントタイマー
    if (state.activeEvent) {
      state.activeEvent.timer += stepDt;
      if (state.activeEvent.timer >= state.activeEvent.duration) {
        var finished = state.activeEvent;
        state.activeEvent = null;
        if (finished.kind === "tier_celebrate" && finished.tier > state.highestTierCelebrated) {
          state.highestTierCelebrated = finished.tier;
          if (state.pendingTierCelebration <= state.highestTierCelebrated) {
            state.pendingTierCelebration = 0;
          }
        }
      }
    }

    // 上位演出が終わったら保留されていた節目祝いを発火
    if (!state.activeEvent && state.pendingTierCelebration > state.highestTierCelebrated) {
      tryLaunchPendingTierCelebration();
    }

    var desiredGazeX = state.targetGazeX;
    var desiredGazeY = state.targetGazeY;
    var desiredFrogTurnX = 0;
    if (
      state.activeEvent &&
      (state.activeEvent.kind === "frog_catch" ||
        state.activeEvent.kind === "leapfrog" ||
        state.activeEvent.kind === "moss_bloom" ||
        state.activeEvent.kind === "departure")
    ) {
      desiredGazeX = state.activeEvent.targetX;
      desiredGazeY = state.activeEvent.kind === "departure" ? -0.45 : state.activeEvent.targetY;
      desiredFrogTurnX = state.activeEvent.targetX * 0.65;
    } else if (state.activeEvent && state.activeEvent.kind === "rain") {
      desiredGazeX = Math.sin(state.timeSec * 1.1) * 0.14;
      desiredGazeY = -0.78;
    } else if (state.windupActive) {
      desiredGazeX = state.windupNormX;
      desiredGazeY = 0.25;
    } else if (state.squallWarning) {
      desiredGazeX = Math.sin(state.timeSec * 1.4) * 0.22;
      desiredGazeY = -0.88;
    } else if (state.pinchLevel >= 1 && state.peekRainBtn && Math.sin(state.timeSec * 2.2) > -0.1) {
      desiredGazeX = 0.78;
      desiredGazeY = 0.82;
    }

    var gazeLerp = Math.min(1, stepDt / 0.07);
    state.gazeX += (desiredGazeX - state.gazeX) * gazeLerp;
    state.gazeY += (desiredGazeY - state.gazeY) * gazeLerp;

    var headLerp = Math.min(1, stepDt / 0.20);
    state.prevHeadLagX = state.headLagX;
    state.headLagX += (state.gazeX - state.headLagX) * headLerp;
    state.headLagY += (state.gazeY - state.headLagY) * headLerp;

    var leanLerp = Math.min(1, stepDt / 0.14);
    state.guideLeanX += (state.guideDirTarget - state.guideLeanX) * leanLerp;
    state.frogTurnX += (desiredFrogTurnX - state.frogTurnX) * leanLerp;

    var desiredPinchLean = state.pinchLevel >= 2 ? 1.0 : state.pinchLevel === 1 ? 0.55 : 0.0;
    if (state.lives <= 1 && desiredPinchLean < 0.15) {
      desiredPinchLean = 0.15;
    }
    state.pinchLean += (desiredPinchLean - state.pinchLean) * Math.min(1, stepDt / 0.18);

    var headVelX = (state.headLagX - state.prevHeadLagX) / Math.max(0.01, stepDt);
    var hairAcc = -110 * state.hairDisp - 12 * state.hairVel - headVelX * 14;
    state.hairVel += hairAcc * stepDt;
    state.hairDisp = Math.max(-1.2, Math.min(1.2, state.hairDisp + state.hairVel * stepDt));

    var hoodAcc = -75 * state.hoodDisp - 9.5 * state.hoodVel - headVelX * 9.5 - state.bounceAmp * 1.4;
    state.hoodVel += hoodAcc * stepDt;
    state.hoodDisp = Math.max(-1.2, Math.min(1.2, state.hoodDisp + state.hoodVel * stepDt));

    var sqAcc = -180 * state.squashDisp - 14 * state.squashVel;
    state.squashVel += sqAcc * stepDt;
    state.squashDisp = Math.max(-1.5, Math.min(1.5, state.squashDisp + state.squashVel * stepDt));
    if (Math.abs(state.squashDisp) < 0.002 && Math.abs(state.squashVel) < 0.02) {
      state.squashDisp = 0;
      state.squashVel = 0;
    }

    if (state.bounceAmp > 0.05) {
      state.bounceAmp *= Math.pow(0.08, stepDt);
    } else {
      state.bounceAmp = 0;
    }
  }

  function getPose() {
    var t = state.timeSec;
    var breath = Math.sin(state.breathPhase);
    var blink = state.blinkProg > 0 ? Math.sin(state.blinkProg * Math.PI) : 0;

    // 音と共通の拍時計（実音源の拍頭＆切替中は連続補間）から拍揺れ・連鎖跳ねを算出
    var fallbackBpm = (Kaeru.RULES && Kaeru.RULES.BGM_BPM) || 99.4;
    var beatInfo =
      Kaeru.Audio && Kaeru.Audio.getBeatState
        ? Kaeru.Audio.getBeatState(t)
        : { bpm: fallbackBpm, beatPeriodSec: 60 / fallbackBpm, beatTimeSec: t, beatIndex: Math.floor(t * (fallbackBpm / 60)), beatPhase: (t * (fallbackBpm / 60)) % 1, beatAmp: 1.0, source: "fallback" };
    var beatAmp = typeof beatInfo.beatAmp === "number" && isFinite(beatInfo.beatAmp) ? Math.max(0, beatInfo.beatAmp) : 1.0;

    var tierEnergy = [0.20, 0.44, 0.74, 1.05, 1.28][state.tier] || 0.20;
    var beatSwayNorm =
      typeof beatInfo.beatSwayNorm === "number" && isFinite(beatInfo.beatSwayNorm)
        ? beatInfo.beatSwayNorm
        : Math.sin((beatInfo.beatIndex + beatInfo.beatPhase) * Math.PI) * beatAmp;
    var beatSway = beatSwayNorm * tierEnergy;
    var beatPulse =
      typeof beatInfo.beatPulse === "number" && isFinite(beatInfo.beatPulse)
        ? Math.max(0, beatInfo.beatPulse)
        : Math.abs(Math.sin(beatInfo.beatPhase * Math.PI)) * beatAmp;
    var beatHop =
      state.tier >= 3
        ? beatPulse * tierEnergy * 2.4
        : state.tier === 2
        ? beatPulse * tierEnergy * 1.35
        : state.tier === 1
        ? beatPulse * 0.45
        : 0;

    var activeLayer = "idle";
    var expression = "calm";
    var motionTag = null;
    var eventProgress = 0;
    var celebrateAction = null;
    var celebrateProgress = 0;
    var celebrateTier = 0;
    var applausePhase = 0;
    var sighProgress = 0;
    var activeEventKind = null;

    if (state.activeEvent) {
      activeLayer = "event";
      var ev = state.activeEvent;
      activeEventKind = ev.kind;
      var prog = Math.min(1, ev.timer / Math.max(0.01, ev.duration));
      eventProgress = prog;
      motionTag = ev.motionTag || null;

      if (ev.kind === "grand_chorus") {
        expression = ev.timer < 0.4 ? "amazed" : "encore";
      } else if (ev.kind === "grand_chorus_short") {
        expression = "encore";
      } else if (ev.kind === "rain") {
        expression = "rain";
        motionTag = motionTag || "look_up";
      } else if (ev.kind === "departure" || ev.kind === "life_recover" || ev.kind === "rain_ready") {
        expression = "cheer";
      } else if (ev.kind === "result") {
        expression = ev.expression || "smile";
        motionTag = motionTag || "result_warm";
      } else if (ev.kind === "leapfrog" || ev.kind === "moss_bloom" || ev.kind === "frog_catch") {
        expression = "amazed";
      } else if (ev.kind === "squall_start") {
        expression = "worry";
        motionTag = motionTag || "squall_bracing";
      } else if (ev.kind === "tier_celebrate") {
        expression = ev.tier >= 4 ? "encore" : ev.tier >= 3 ? "excited" : ev.tier >= 2 ? "groove" : "smile";
        celebrateAction = ev.action || "clap";
        celebrateProgress = prog;
        celebrateTier = ev.tier || state.tier;
      } else if (ev.kind === "chain_joy") {
        expression = "excited";
      } else if (ev.kind === "relief") {
        expression = "relief";
      } else if (ev.kind === "ending_sigh") {
        expression = "sigh";
        sighProgress = prog;
      } else if (ev.kind === "spill_worry") {
        expression = ev.timer < 0.35 ? "fluster" : "worry";
        motionTag = motionTag || "spill_flinch";
      } else if (ev.kind === "opening") {
        expression = "smile";
      } else {
        expression = ev.expression || "smile";
      }
    } else if (state.pinchLevel >= 1) {
      activeLayer = "pinch";
      expression = state.pinchLevel >= 2 ? "fluster" : "worry";
    } else if (state.tier >= 1) {
      activeLayer = "sustained";
      expression = TIER_EXPRESSIONS[state.tier] || "smile";
    } else {
      activeLayer = "idle";
      expression = "calm";
    }

    if (!motionTag && state.squallWarning) {
      motionTag = "look_up";
    }

    var chainBounceY = beatPulse * state.bounceAmp;
    var bounceY = -chainBounceY - beatHop;
    var flusterJitter = expression === "fluster" ? Math.sin(t * 18) * 2.4 : 0;
    var bodyTurnX = Math.max(-1, Math.min(1, state.guideLeanX + state.frogTurnX));

    var polSnap = getPolicy() ? getPolicy().getSnapshot() : null;

    return {
      timeSec: t,
      activeLayer: activeLayer,
      activeEventKind: activeEventKind,
      expression: expression,
      motionTag: motionTag,
      eventProgress: eventProgress,
      squash: state.squashDisp,
      burstRotation: state.burstRotTimer > 0,
      lives: state.lives,
      tier: state.tier,
      tierName: TIER_NAMES[state.tier] || "見守り",
      sustainedMotion: TIER_MOTIONS[state.tier] || "idle_watch",
      highestTierCelebrated: state.highestTierCelebrated,
      pendingTierCelebration: state.pendingTierCelebration,
      cumulativeScore: state.cumulativeScore,
      breath: breath,
      blink: blink,
      gazeX: state.gazeX,
      gazeY: state.gazeY,
      headLagX: state.headLagX,
      headLagY: state.headLagY,
      headRot: state.headLagX * 0.042 + beatSway * 0.020 + bodyTurnX * 0.028,
      hairSpring: state.hairDisp,
      hoodSpring: state.hoodDisp,
      beatSway: beatSway,
      beatSwayNorm: beatSwayNorm,
      beatPulse: beatPulse,
      beatPhase: beatInfo.beatPhase,
      beatAmp: beatAmp,
      beatIndex: beatInfo.beatIndex,
      beatTimeSec: beatInfo.beatTimeSec,
      beatSource: beatInfo.source,
      guideLeanX: state.guideLeanX,
      frogTurnX: state.frogTurnX,
      bodyTurnX: bodyTurnX,
      pinchLean: state.pinchLean,
      handIdle: Math.sin(t * 2.4) * 0.5 + Math.cos(t * 1.5) * 0.5,
      windupActive: state.windupActive,
      windupProgress: state.windupProgress,
      windupNormX: state.windupNormX,
      bounceY: bounceY,
      flusterJitter: flusterJitter,
      pinchLevel: state.pinchLevel,
      peekRainBtn: state.pinchLevel >= 1 && state.peekRainBtn,
      squallWarning: !!state.squallWarning,
      celebrateAction: celebrateAction,
      celebrateProgress: celebrateProgress,
      celebrateTier: celebrateTier,
      applausePhase: applausePhase,
      sighProgress: sighProgress,
      voiceCount: polSnap ? polSnap.totalCommitted : 0
    };
  }

  function getSpeechStats() {
    var nowMs = syncSpeechClock(0);
    expireBubbleIfNeeded(nowMs);
    var pol = getPolicy();
    var polSnap = pol ? pol.getSnapshot() : null;
    return {
      speechClockMs: nowMs,
      speechClockSec: nowMs / 1000,
      voiceCount: polSnap ? polSnap.totalCommitted : 0,
      activeSpeech: polSnap && polSnap.activeSpeech ? Object.assign({}, polSnap.activeSpeech) : null,
      activeBubble: state.activeBubble ? Object.assign({}, state.activeBubble) : null,
      lastSpeechEndMs: polSnap ? polSnap.lastAnySpeechEndSec * 1000 : -999000,
      lastSpeechEndSec: polSnap ? polSnap.lastAnySpeechEndSec : -999,
      lastFullStartSec: polSnap ? polSnap.lastFullStartSec : -999,
      lastFullEndSec: polSnap ? polSnap.lastFullEndSec : -999,
      lastShortStartSec: polSnap ? polSnap.lastShortStartSec : -999,
      lastShortEndSec: polSnap ? polSnap.lastShortEndSec : -999,
      recentSpeechTimes: polSnap ? polSnap.recentPlayTimesSec.slice() : [],
      recentFullSpeechTimes: polSnap ? polSnap.recentFullTimesSec.slice() : [],
      recentShortSpeechTimes: polSnap ? polSnap.recentShortTimesSec.slice() : [],
      categoryRecentIds: polSnap ? Object.assign({}, polSnap.categoryRecentIds) : {},
      saidCounts: polSnap ? Object.assign({}, polSnap.saidCounts) : {},
      lastLineId: polSnap && polSnap.lastLineId ? polSnap.lastLineId : state.lastLineId,
      lastTone: state.lastTone,
      lastLayer: polSnap && polSnap.lastLayer ? polSnap.lastLayer : state.lastLayer,
      idleEnabled: state.idleEnabled,
      pendingRainEnd: state.pendingRainEnd
    };
  }

  Kaeru.JiuAnim = {
    STATES: ALL_STATES.slice(),
    MOTION_TAGS: MOTION_TAGS.slice(),
    reset: reset,
    resetForMatch: resetForMatch,
    update: update,
    getPose: getPose,
    getSpeechStats: getSpeechStats,
    say: say,
    sayCategory: sayCategory,
    sayBestCandidate: sayBestCandidate,
    pickCategoryLine: pickCategoryLine,
    markGameEvent: markGameEvent,
    clearPendingRainEnd: clearPendingRainEnd,
    setIdleEnabled: setIdleEnabled,
    triggerSquash: triggerSquash,
    setGazeTarget: setGazeTarget,
    setGuideDirection: setGuideDirection,
    setWindup: setWindup,
    setEncore: setEncore,
    recordScore: recordScore,
    markTierCelebrationDrawn: markTierCelebrationDrawn,
    onLand: onLand,
    onDrop: onDrop,
    onPoke: onPoke,
    onChain: onChain,
    onLeapfrog: onLeapfrog,
    onMossCrack: onMossCrack,
    onMossBloom: onMossBloom,
    onFirstBirth: onFirstBirth,
    onRepeatBirth: onRepeatBirth,
    onDeparture: onDeparture,
    onLifeRecover: onLifeRecover,
    onRainReady: onRainReady,
    onRainStart: onRainStart,
    onRainEnd: onRainEnd,
    onSquallStart: onSquallStart,
    onGrandChorusStart: onGrandChorusStart,
    onShortGrandChorusStart: onShortGrandChorusStart,
    onEndingSigh: onEndingSigh,
    onResult: onResult,
    onOpeningCue: onOpeningCue,
    onSpill: onSpill,
    setPinchState: setPinchState,
    setSquallWarning: setSquallWarning
  };
})(window);
