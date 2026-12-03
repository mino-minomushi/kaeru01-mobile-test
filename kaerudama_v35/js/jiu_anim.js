(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウのアニメーション ステートマシン（v3.3 Phase 1 拡張）
   * - 既存10ステート（calm/smile/groove/excited/encore/rain/relief/sigh/worry/fluster）とスコア帯5段階マッピングは不変
   * - 新規2ステート追加：amazed（優先度74）、cheer（優先度92）
   * - モーション修飾子 motionTag 導入：look_up / squall_bracing / spill_flinch / result_warm
   * - 時間ベース発話制御（6s/2sグローバルCD・同一ID CD・60秒最大3回ウィンドウ・単一チャンネル排他・音声フック）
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
    activeEvent: null, // { kind, priority, timer, duration, intensity, targetX, targetY, action, tier, rendered, motionTag, expression }
    // ピンチ状態（8割前のめり・9割慌て・脱出安堵の遷移）
    pinchLevel: 0,
    pinchLean: 0,
    wasInPinch: false,
    peekRainBtn: false,
    squallWarning: false,
    // 連鎖バウンス減衰（共通の拍へ同期）
    bounceAmp: 0,
    // 声（吹き出し）単調時計ベース制御（ミリ秒基準）
    speechClockMs: 0,
    lastWallNowMs: readMonotonicNowMs(),
    voiceCount: 0,
    activeSpeech: null, // { id, priority, startMs, endMs, startSec, endSec, tone, isGuide }
    lastSpeechEndMs: -999000,
    lastSaidAtMs: {},
    saidCounts: {},
    speechTimestampsMs: [], // 直近60秒の通常発話開始時刻（ms）
    lastLineId: null,
    lastTone: null,
    speechEl: null,
    speechTimer: null
  };

  function syncSpeechClock(fallbackDtMs, absoluteNowMs) {
    var wallNow = readMonotonicNowMs();
    var hasAbs = typeof absoluteNowMs === "number" && isFinite(absoluteNowMs);
    var currentNow = hasAbs ? Math.max(wallNow, absoluteNowMs) : wallNow;
    var wallDelta = currentNow - state.lastWallNowMs;
    if (wallDelta > 0) {
      state.speechClockMs += wallDelta;
      state.lastWallNowMs = currentNow;
    } else if (wallDelta < 0) {
      // 外部時計が巻き戻された場合でも発話時計の単調性を維持
      state.lastWallNowMs = currentNow;
    } else if (!hasAbs && fallbackDtMs && fallbackDtMs > 0) {
      // performance.now() が進まない単体 update(dt) 駆動時は未クランプの dt を加算
      state.speechClockMs += fallbackDtMs;
    }
    return state.speechClockMs;
  }

  function clearSpeechVisual() {
    if (state.speechTimer) {
      clearTimeout(state.speechTimer);
      state.speechTimer = null;
    }
    if (state.speechEl) {
      state.speechEl.classList.remove("visible");
      state.speechEl.classList.remove("pop");
    }
  }

  function expireSpeechIfNeeded(nowMs) {
    if (state.activeSpeech && nowMs + SPEECH_CLOCK_EPS_MS >= state.activeSpeech.endMs) {
      state.activeSpeech = null;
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
      if (state.activeSpeech) {
        var remainMs = state.activeSpeech.endMs - nowMs;
        if (remainMs > SPEECH_CLOCK_EPS_MS) {
          scheduleSpeechHideTimer(remainMs);
          return;
        }
        state.activeSpeech = null;
      }
      clearSpeechVisual();
    }, waitMs);
  }

  function reset(speechEl) {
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
    state.speechClockMs = 0;
    state.lastWallNowMs = readMonotonicNowMs();
    state.voiceCount = 0;
    state.activeSpeech = null;
    state.lastSpeechEndMs = -999000;
    state.lastSaidAtMs = {};
    state.saidCounts = {};
    state.speechTimestampsMs = [];
    state.lastLineId = null;
    state.lastTone = null;
    state.speechEl = speechEl || state.speechEl;
    if (state.speechEl) {
      state.speechEl.classList.remove("visible");
      state.speechEl.classList.remove("pop");
      for (var i = 0; i < SPEECH_TONE_CLASSES.length; i++) {
        state.speechEl.classList.remove(SPEECH_TONE_CLASSES[i]);
      }
    }
  }

  function triggerSquash(amount) {
    if (!amount) return;
    // 瞬間インパルス（正＝縦伸び、負＝縦縮み）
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
   * ジウの発話窓口（単調時計ベース制御・単一チャンネル排他・音声フック統合）
   * - 呼び出し形式：say("leapfrog") または say(text, kindOrOpts) の両対応
   * - moss_guide は従来どおり別枠（文言・表示保証・ウィンドウ非消費）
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

    // 期限切れのアクティブ発話を同じ単調時計で整理（表示終了済みのDOMも同期消去）
    expireSpeechIfNeeded(nowMs);

    // 苔玉ガイドは従来どおり別枠で不変（CD・60秒ウィンドウの影響を受けず、消費もしない）
    if (lineId === "moss_guide") {
      var guideDurMs = 2600;
      state.activeSpeech = {
        id: "moss_guide",
        priority: 85,
        startMs: nowMs,
        endMs: nowMs + guideDurMs,
        startSec: nowMs / 1000,
        endSec: (nowMs + guideDurMs) / 1000,
        tone: "warm",
        isGuide: true
      };
      state.lastLineId = "moss_guide";
      state.lastTone = "warm";
      applySpeechDOM(text, "warm", guideDurMs);
      return true;
    }

    var priority =
      opts && typeof opts.priority === "number"
        ? opts.priority
        : lineDef
        ? lineDef.priority
        : 60;
    var idCooldownSec =
      opts && typeof opts.cooldownSec === "number"
        ? opts.cooldownSec
        : lineDef && typeof lineDef.cooldownSec === "number"
        ? lineDef.cooldownSec
        : cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC !== undefined
        ? cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC
        : 30.0;
    var maxPerMatch =
      opts && typeof opts.maxPerMatch === "number"
        ? opts.maxPerMatch
        : lineDef && lineDef.maxPerMatch
        ? lineDef.maxPerMatch
        : 0;
    var tone = (opts && opts.tone) || (lineDef && lineDef.tone) || "warm";
    var durMs =
      opts && typeof opts.durationMs === "number"
        ? opts.durationMs
        : (lineDef && lineDef.durationMs) || 1550;

    var globalMinMs = (cfg.SPEECH_GLOBAL_MIN_INTERVAL_SEC !== undefined ? cfg.SPEECH_GLOBAL_MIN_INTERVAL_SEC : 6.0) * 1000;
    var highPriThreshold = cfg.SPEECH_HIGH_PRIORITY_THRESHOLD !== undefined ? cfg.SPEECH_HIGH_PRIORITY_THRESHOLD : 90;
    var highPriMinMs = (cfg.SPEECH_HIGH_PRIORITY_MIN_INTERVAL_SEC !== undefined ? cfg.SPEECH_HIGH_PRIORITY_MIN_INTERVAL_SEC : 2.0) * 1000;
    var windowMs = (cfg.SPEECH_WINDOW_SEC !== undefined ? cfg.SPEECH_WINDOW_SEC : 60.0) * 1000;
    var windowMax = cfg.SPEECH_WINDOW_MAX_COUNT !== undefined ? cfg.SPEECH_WINDOW_MAX_COUNT : 3;
    var preemptDiff = cfg.SPEECH_PREEMPT_PRIORITY_DIFF !== undefined ? cfg.SPEECH_PREEMPT_PRIORITY_DIFF : 15;
    var idCooldownMs = idCooldownSec * 1000;

    // 1. 同一ID回数上限（例：squall_warn は1試合2回まで）
    if (maxPerMatch > 0 && (state.saidCounts[lineId] || 0) >= maxPerMatch) {
      return false;
    }

    // 2. 同一IDクールダウン（通常30s、chain3/chain4=20s、relief=45s）
    if (state.lastSaidAtMs[lineId] !== undefined && nowMs - state.lastSaidAtMs[lineId] + SPEECH_CLOCK_EPS_MS < idCooldownMs) {
      return false;
    }

    // 3. スライディングウィンドウ（直近60秒の通常発話は最大3回）
    var winCutoffMs = nowMs - windowMs;
    while (state.speechTimestampsMs.length > 0 && state.speechTimestampsMs[0] <= winCutoffMs + SPEECH_CLOCK_EPS_MS) {
      state.speechTimestampsMs.shift();
    }
    if (state.speechTimestampsMs.length >= windowMax) {
      return false;
    }

    // 4. 単一チャンネル排他（表示中は優先度+15以上のみ差し替え、表示終了後は終了後の最小間隔を適用）
    if (state.activeSpeech) {
      if (priority < state.activeSpeech.priority + preemptDiff) {
        return false;
      }
    } else {
      // 5. グローバル最小間隔（前回発話終了から6.0s、優先度90以上は2.0sに短縮）
      var minGapMs = priority >= highPriThreshold ? highPriMinMs : globalMinMs;
      if (state.lastSpeechEndMs > -900000 && nowMs - state.lastSpeechEndMs + SPEECH_CLOCK_EPS_MS < minGapMs) {
        return false;
      }
    }

    // 発話確定
    var endMs = nowMs + durMs;
    state.voiceCount++;
    state.lastSaidAtMs[lineId] = nowMs;
    state.saidCounts[lineId] = (state.saidCounts[lineId] || 0) + 1;
    state.speechTimestampsMs.push(nowMs);
    state.activeSpeech = {
      id: lineId,
      priority: priority,
      startMs: nowMs,
      endMs: endMs,
      startSec: nowMs / 1000,
      endSec: endMs / 1000,
      tone: tone,
      isGuide: false
    };
    state.lastSpeechEndMs = endMs;
    state.lastLineId = lineId;
    state.lastTone = tone;

    applySpeechDOM(text, tone, durMs);

    // Phase 2/4 音声フック（Phase 1 では未実装＝何も起きない）
    if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.play === "function") {
      Kaeru.JiuVoice.play(lineId);
    }
    return true;
  }

  function pushEvent(kind, priority, duration, opts) {
    opts = opts || {};
    if (!opts.force && state.activeEvent && state.activeEvent.priority > priority) {
      return false;
    }
    // 描画される前に上位イベントへ遮られた節目祝いは保留へ戻す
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

  /** 描画できた時点で節目祝いを消費する（重複発動・未描画消失を防止） */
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

  function recomputeScoreTier(allowCelebrate) {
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
      return {
        tierChanged: computed !== prevTier,
        newTier: computed,
        prevTier: prevTier,
        celebrated: launched,
        deferred: !launched
      };
    }
    return { tierChanged: computed !== prevTier, newTier: computed, prevTier: prevTier, celebrated: false, deferred: false };
  }

  function recordScore(newTotalScore, deltaPts) {
    state.cumulativeScore = Math.max(0, newTotalScore || 0);
    if (deltaPts && deltaPts > 0) {
      state.recentEvents.push({ t: state.timeSec, pts: deltaPts });
      state.recentPaceScore += deltaPts;
    } else if (deltaPts && deltaPts < 0) {
      state.recentPaceScore = Math.max(0, state.recentPaceScore + deltaPts);
    }
    return recomputeScoreTier(deltaPts > 0);
  }

  function onLand() {
    triggerSquash(-0.42);
  }

  function onChain(chainCount) {
    var bounce = Math.min(8.5, 2.2 + chainCount * 1.8);
    state.bounceAmp = Math.max(state.bounceAmp, bounce);
    triggerSquash(Math.min(1.15, 0.45 + chainCount * 0.20));
    if (chainCount >= 3) {
      pushEvent("chain_joy", 65, 1.05, { intensity: 1.2, bounce: bounce });
      say(chainCount >= 4 ? "chain4" : "chain3");
    } else if (chainCount === 2) {
      pushEvent("smile", 40, 0.7, { intensity: 0.85, bounce: bounce });
    } else {
      pushEvent("smile", 30, 0.55, { intensity: 0.6, bounce: 1.8 });
    }
  }

  function onLeapfrog(normX, normY) {
    pushEvent("leapfrog", 74, 1.10, {
      intensity: 1.35,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: 6.5
    });
    triggerSquash(1.4);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.65);
    say("leapfrog");
  }

  function onMossBloom(normX, normY) {
    pushEvent("moss_bloom", 74, 0.95, {
      intensity: 1.15,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: 5.0
    });
    triggerSquash(1.0);
  }

  function onFirstBirth(stage, normX, normY) {
    var big = stage >= 5;
    pushEvent("frog_catch", 78, big ? 1.35 : 0.95, {
      intensity: big ? 1.45 : 0.95,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: big ? 7.0 : 4.2
    });
    triggerSquash(big ? 1.2 : 0.85);
    if (stage === 3) say("birth_small");
    else if (stage === 5) say("birth_big");
    else if (stage === 6) say("birth_cobalt");
  }

  function onDeparture(normX, normY, opts) {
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
    pushEvent("life_recover", 92, 1.45, {
      intensity: 1.45,
      bounce: 6.0
    });
    triggerSquash(1.1);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.85);
    say("life_recover");
  }

  function onRainReady() {
    pushEvent("rain_ready", 92, 1.10, {
      intensity: 1.2,
      bounce: 4.5
    });
    triggerSquash(0.85);
    say("rain_ready");
  }

  function onRainStart() {
    pushEvent("rain", 88, Kaeru.RULES.JIU_DURATION_SEC, {
      intensity: 1.15,
      bounce: 4.0,
      motionTag: "look_up"
    });
    triggerSquash(0.8);
    say("rain_start");
  }

  function onSquallStart(isHalved) {
    pushEvent("squall_start", 76, 1.15, {
      intensity: isHalved ? 0.9 : 1.15,
      bounce: 2.0,
      motionTag: "squall_bracing"
    });
    triggerSquash(-0.65);
  }

  function onGrandChorusStart() {
    state.encoreForced = true;
    recomputeScoreTier(false);
    pushEvent("grand_chorus", 98, 2.55, { intensity: 1.6, bounce: 8.5 });
    triggerSquash(1.35);
    state.burstRotTimer = Math.max(state.burstRotTimer, 1.1);
    say("grand_chorus");
  }

  function onShortGrandChorusStart() {
    state.encoreForced = true;
    recomputeScoreTier(false);
    pushEvent("grand_chorus_short", 90, Kaeru.RULES.GRAND_CHORUS_SHORT_DURATION_SEC || 1.20, { intensity: 1.35, bounce: 6.5 });
    triggerSquash(1.1);
    state.burstRotTimer = Math.max(state.burstRotTimer, 0.85);
  }

  function onEndingSigh() {
    pushEvent("ending_sigh", 95, (Kaeru.RULES.ENDING_JELLY_SEC || 0.60) + 0.25, { intensity: 0.8 });
  }

  function onResult(info) {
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
    pushEvent("opening", 80, Kaeru.RULES.OPENING_DURATION_SEC, { intensity: 1.0, bounce: 3.5 });
    say("opening");
  }

  function onSpill(livesAfter) {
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
      say("squall_warn");
    }
  }

  function setPinchState(heightRatio, rainAvailable, lives) {
    var warn = Kaeru.RULES.PINCH_WARN_RATIO;
    var fluster = Kaeru.RULES.PINCH_FLUSTER_RATIO;
    var relief = Kaeru.RULES.PINCH_RELIEF_RATIO;
    if (typeof lives === "number" && isFinite(lives)) {
      state.lives = Math.max(0, Math.floor(lives));
    }

    if (heightRatio >= fluster) {
      state.pinchLevel = 2;
      state.wasInPinch = true;
      state.peekRainBtn = !!rainAvailable;
    } else if (heightRatio >= warn) {
      state.pinchLevel = 1;
      state.wasInPinch = true;
      state.peekRainBtn = !!rainAvailable;
    } else {
      if (state.wasInPinch && heightRatio <= relief) {
        state.wasInPinch = false;
        pushEvent("relief", 55, 1.05, { intensity: 0.9, bounce: 2.0 });
        say("relief");
      }
      state.pinchLevel = 0;
      state.peekRainBtn = false;
    }
  }

  function update(dt, nowMs) {
    var rawDtMs = dt && dt > 0 ? dt * 1000 : 0;
    var speechNowMs = syncSpeechClock(rawDtMs, nowMs);
    expireSpeechIfNeeded(speechNowMs);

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

    // 視線の目標（受け止め/飛び級/旅立ち→位置、慈雨/通り雨→上見上げ、予備動作→出現X、ピンチ＆慈雨可能→右下ボタンちら見）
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

    // 視線は素早く（0.07s）、頭は0.20s遅れで追従（SPEC_V2 §7）
    var gazeLerp = Math.min(1, stepDt / 0.07);
    state.gazeX += (desiredGazeX - state.gazeX) * gazeLerp;
    state.gazeY += (desiredGazeY - state.gazeY) * gazeLerp;

    var headLerp = Math.min(1, stepDt / 0.20);
    state.prevHeadLagX = state.headLagX;
    state.headLagX += (state.gazeX - state.headLagX) * headLerp;
    state.headLagY += (state.gazeY - state.headLagY) * headLerp;

    // 誘導連動の体傾き＆初誕生の上体向き＆ピンチ前のめり遷移（残ライフ1時は控えめに前のめり維持）
    var leanLerp = Math.min(1, stepDt / 0.14);
    state.guideLeanX += (state.guideDirTarget - state.guideLeanX) * leanLerp;
    state.frogTurnX += (desiredFrogTurnX - state.frogTurnX) * leanLerp;

    var desiredPinchLean = state.pinchLevel >= 2 ? 1.0 : state.pinchLevel === 1 ? 0.55 : 0.0;
    if (state.lives <= 1 && desiredPinchLean < 0.15) {
      desiredPinchLean = 0.15;
    }
    state.pinchLean += (desiredPinchLean - state.pinchLean) * Math.min(1, stepDt / 0.18);

    // 髪・フードの遅れ揺れ（二次運動・減衰バネ）
    var headVelX = (state.headLagX - state.prevHeadLagX) / Math.max(0.01, stepDt);
    var hairAcc = -110 * state.hairDisp - 12 * state.hairVel - headVelX * 14;
    state.hairVel += hairAcc * stepDt;
    state.hairDisp = Math.max(-1.2, Math.min(1.2, state.hairDisp + state.hairVel * stepDt));

    var hoodAcc = -75 * state.hoodDisp - 9.5 * state.hoodVel - headVelX * 9.5 - state.bounceAmp * 1.4;
    state.hoodVel += hoodAcc * stepDt;
    state.hoodDisp = Math.max(-1.2, Math.min(1.2, state.hoodDisp + state.hoodVel * stepDt));

    // スクワッシュ＆ストレッチ減衰バネ
    var sqAcc = -180 * state.squashDisp - 14 * state.squashVel;
    state.squashVel += sqAcc * stepDt;
    state.squashDisp = Math.max(-1.5, Math.min(1.5, state.squashDisp + state.squashVel * stepDt));
    if (Math.abs(state.squashDisp) < 0.002 && Math.abs(state.squashVel) < 0.02) {
      state.squashDisp = 0;
      state.squashVel = 0;
    }

    // バウンス減衰（位相は共通拍へ同期するため振幅のみ減衰）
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

    // 音と共通の拍時計（118→132 BPM）から拍揺れ・連鎖跳ねを算出
    var beatInfo =
      Kaeru.Audio && Kaeru.Audio.getBeatState
        ? Kaeru.Audio.getBeatState(t)
        : { bpm: 118, beatPeriodSec: 60 / 118, beatTimeSec: t, beatIndex: Math.floor(t * (118 / 60)), beatPhase: (t * (118 / 60)) % 1, source: "fallback" };

    var tierEnergy = [0.20, 0.44, 0.74, 1.05, 1.28][state.tier] || 0.20;
    var beatAngle = (beatInfo.beatIndex + beatInfo.beatPhase) * Math.PI;
    var beatSway = Math.sin(beatAngle) * tierEnergy;
    var beatPulse = Math.abs(Math.sin(beatInfo.beatPhase * Math.PI));
    var beatHop =
      state.tier >= 3
        ? beatPulse * tierEnergy * 2.4
        : state.tier === 2
        ? beatPulse * tierEnergy * 1.35
        : state.tier === 1
        ? beatPulse * 0.45
        : 0;

    // 優先度解決：単発イベント ＞ ピンチ ＞ 持続層（スコア帯5段階） ＞ 待機層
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
        // 大合唱開始0.4sは amazed → 以降は encore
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

    // 連鎖の跳ねは共通の拍パルスへ同期
    var chainBounceY = beatPulse * state.bounceAmp;
    var bounceY = -chainBounceY - beatHop;
    var flusterJitter = expression === "fluster" ? Math.sin(t * 18) * 2.4 : 0;
    var bodyTurnX = Math.max(-1, Math.min(1, state.guideLeanX + state.frogTurnX));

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
      beatPhase: beatInfo.beatPhase,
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
      voiceCount: state.voiceCount
    };
  }

  function getSpeechStats() {
    var nowMs = syncSpeechClock(0);
    expireSpeechIfNeeded(nowMs);
    return {
      speechClockMs: nowMs,
      speechClockSec: nowMs / 1000,
      voiceCount: state.voiceCount,
      activeSpeech: state.activeSpeech ? Object.assign({}, state.activeSpeech) : null,
      lastSpeechEndMs: state.lastSpeechEndMs,
      lastSpeechEndSec: state.lastSpeechEndMs / 1000,
      recentSpeechTimes: state.speechTimestampsMs.map(function (ms) { return ms / 1000; }),
      saidCounts: Object.assign({}, state.saidCounts),
      lastLineId: state.lastLineId,
      lastTone: state.lastTone
    };
  }

  Kaeru.JiuAnim = {
    STATES: ALL_STATES.slice(),
    MOTION_TAGS: MOTION_TAGS.slice(),
    reset: reset,
    update: update,
    getPose: getPose,
    getSpeechStats: getSpeechStats,
    say: say,
    triggerSquash: triggerSquash,
    setGazeTarget: setGazeTarget,
    setGuideDirection: setGuideDirection,
    setWindup: setWindup,
    setEncore: setEncore,
    recordScore: recordScore,
    markTierCelebrationDrawn: markTierCelebrationDrawn,
    onLand: onLand,
    onChain: onChain,
    onLeapfrog: onLeapfrog,
    onMossBloom: onMossBloom,
    onFirstBirth: onFirstBirth,
    onDeparture: onDeparture,
    onLifeRecover: onLifeRecover,
    onRainReady: onRainReady,
    onRainStart: onRainStart,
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
