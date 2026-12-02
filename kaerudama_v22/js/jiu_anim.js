(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウのアニメーション ステートマシン（独立モジュール SPEC_V2 §7）
   * - 現行の軽量描画（jiu.js）にも、将来の12〜18パーツ分割リグ / Keshin2D にも
   *   そのまま接続できるよう、純粋な正規化リグパラメータ（pose）を出力する。
   * - 層構造：
   *   [常時層] 呼吸(4s) / まばたき(2〜6sランダム) / 視線追従＋頭0.2s遅れ / 髪・フード減衰バネ / 音拍同期揺れ / 手元小仕草
   *   [第1層・持続] スコア帯5段階（各段階に固有の表情・持続動作）＋昇格時の単発お祝い（描画消費・上位割込み時は保留）
   *   [第2層・割込み] 優先度: 単発イベント（カエル受け止め・節目・慈雨・大合唱・カーテンコール・ひと息）＞ピンチ＞持続層＞待機層
   */

  var TIER_NAMES = ["見守り", "にこにこ", "ノリノリ", "大はしゃぎ", "アンコール"];
  var TIER_EXPRESSIONS = ["calm", "smile", "groove", "excited", "encore"];
  var TIER_MOTIONS = ["idle_watch", "warm_smile", "rhythm_groove", "excited_hop", "encore_radiant"];
  var TIER_ACTIONS = [null, "clap", "hands_up", "happy_hop", "encore_cheer"];

  var state = {
    timeSec: 0,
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
    // 誘導連動傾き & 初誕生カエル向き上体傾き
    guideDirTarget: 0,
    guideLeanX: 0,
    frogTurnX: 0,
    // 投下予備動作（0.45s）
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
    activeEvent: null, // { kind, priority, timer, duration, intensity, targetX, targetY, action, tier, rendered }
    // ピンチ状態（8割前のめり・9割慌て・脱出安堵の遷移）
    pinchLevel: 0,
    pinchLean: 0,
    wasInPinch: false,
    peekRainBtn: false,
    // 残り3球身振り
    remainingBalls: 60,
    isRemaining3Signal: false,
    // 連鎖バウンス減衰（共通の拍へ同期）
    bounceAmp: 0,
    // 声（吹き出し）上限管理（1戦最大6回、3連鎖は最大2回・15秒間隔）
    voiceCount: 0,
    chain3VoiceCount: 0,
    lastChain3VoiceAt: -999,
    speechEl: null,
    speechTimer: null
  };

  function reset(speechEl) {
    if (state.speechTimer) {
      clearTimeout(state.speechTimer);
      state.speechTimer = null;
    }
    state.timeSec = 0;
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
    state.remainingBalls = Kaeru.RULES.TOTAL_BALLS;
    state.isRemaining3Signal = false;
    state.bounceAmp = 0;
    state.voiceCount = 0;
    state.chain3VoiceCount = 0;
    state.lastChain3VoiceAt = -999;
    state.speechEl = speechEl || state.speechEl;
    if (state.speechEl) state.speechEl.classList.remove("visible");
  }

  function say(text, kind) {
    if (!state.speechEl || !text) return false;
    if (kind !== "opening") {
      if (state.voiceCount >= 6) return false;
      var nowSec = state.timeSec;
      if (kind === "chain3") {
        if (state.chain3VoiceCount >= 2) return false;
        if (nowSec - state.lastChain3VoiceAt < 15) return false;
        state.chain3VoiceCount++;
        state.lastChain3VoiceAt = nowSec;
      }
      state.voiceCount++;
    }
    state.speechEl.textContent = text;
    state.speechEl.classList.add("visible");
    if (state.speechTimer) clearTimeout(state.speechTimer);
    state.speechTimer = setTimeout(function () {
      if (state.speechEl) state.speechEl.classList.remove("visible");
    }, 1500);
    return true;
  }

  function pushEvent(kind, priority, duration, opts) {
    opts = opts || {};
    if (state.activeEvent && state.activeEvent.priority > priority) {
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

  function setRemainingBalls(rem) {
    state.remainingBalls = Math.max(0, rem | 0);
    state.isRemaining3Signal =
      state.remainingBalls > 0 && state.remainingBalls <= Kaeru.RULES.REMAINING_SIGNAL_THRESHOLD;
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
      // 減点時は直近ペースも穏やかに下げる
      state.recentPaceScore = Math.max(0, state.recentPaceScore + deltaPts);
    }
    return recomputeScoreTier(deltaPts > 0);
  }

  function onChain(chainCount) {
    var bounce = Math.min(8.5, 2.2 + chainCount * 1.8);
    state.bounceAmp = Math.max(state.bounceAmp, bounce);
    if (chainCount >= 3) {
      pushEvent("chain_joy", 65, 1.05, { intensity: 1.2, bounce: bounce });
      say(chainCount >= 4 ? "つづいたっ！" : "すごーい！", "chain3");
    } else if (chainCount === 2) {
      pushEvent("smile", 40, 0.7, { intensity: 0.85, bounce: bounce });
    } else {
      pushEvent("smile", 30, 0.55, { intensity: 0.6, bounce: 1.8 });
    }
  }

  function onFirstBirth(stage, normX, normY) {
    var big = stage >= 5;
    pushEvent("frog_catch", 78, big ? 1.35 : 0.95, {
      intensity: big ? 1.45 : 0.95,
      targetX: Math.max(-1, Math.min(1, normX || 0)),
      targetY: Math.max(-1, Math.min(1, normY !== undefined ? normY : 0)),
      bounce: big ? 7.0 : 4.2
    });
    if (stage === 3) say("わぁ、ちっちゃい！", "milestone");
    else if (stage === 5) say("おおきいねっ！", "milestone");
    else if (stage === 6) say("すごい、あおいの！", "milestone");
  }

  function onRainStart() {
    pushEvent("rain", 88, Kaeru.RULES.JIU_DURATION_SEC, { intensity: 1.15, bounce: 4.0 });
    say("ふって、じう！", "rain");
  }

  function onGrandChorusStart() {
    state.encoreForced = true;
    recomputeScoreTier(false);
    pushEvent("grand_chorus", 98, 2.55, { intensity: 1.6, bounce: 8.5 });
    say("わぁっ……みんな、うたってる！", "milestone");
  }

  function onCurtainCallStart() {
    pushEvent("curtain_call", 99, Kaeru.RULES.CURTAIN_CALL_SEC + 0.2, {
      action: "applause",
      intensity: 1.5,
      bounce: 5.5
    });
  }

  function endCurtainCall() {
    if (state.activeEvent && state.activeEvent.kind === "curtain_call") {
      state.activeEvent = null;
    }
  }

  function onEndingSigh() {
    endCurtainCall();
    pushEvent("ending_sigh", 95, Kaeru.RULES.ENDING_SIGH_SEC + 0.35, { intensity: 0.8 });
  }

  function onOpeningCue() {
    pushEvent("opening", 80, Kaeru.RULES.OPENING_DURATION_SEC, { intensity: 1.0, bounce: 3.5 });
    say("せーの！", "opening");
  }

  function onSpill() {
    pushEvent("spill_worry", 72, 0.95, { intensity: 1.1, bounce: 2.2 });
  }

  function setPinchState(heightRatio, rainAvailable) {
    var warn = Kaeru.RULES.PINCH_WARN_RATIO;
    var fluster = Kaeru.RULES.PINCH_FLUSTER_RATIO;
    var relief = Kaeru.RULES.PINCH_RELIEF_RATIO;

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
      }
      state.pinchLevel = 0;
      state.peekRainBtn = false;
    }
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    var stepDt = Math.min(0.08, dt);
    state.timeSec += stepDt;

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

    // 視線の目標（カエル受け止め→カエル位置、予備動作→出現X、ピンチ＆慈雨可能→右下ボタンちら見）
    var desiredGazeX = state.targetGazeX;
    var desiredGazeY = state.targetGazeY;
    var desiredFrogTurnX = 0;
    if (state.activeEvent && state.activeEvent.kind === "frog_catch") {
      desiredGazeX = state.activeEvent.targetX;
      desiredGazeY = state.activeEvent.targetY;
      desiredFrogTurnX = state.activeEvent.targetX * 0.65;
    } else if (state.windupActive) {
      desiredGazeX = state.windupNormX;
      desiredGazeY = 0.25;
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

    // 誘導連動の体傾き＆初誕生の上体向き＆ピンチ前のめり遷移
    var leanLerp = Math.min(1, stepDt / 0.14);
    state.guideLeanX += (state.guideDirTarget - state.guideLeanX) * leanLerp;
    state.frogTurnX += (desiredFrogTurnX - state.frogTurnX) * leanLerp;

    var desiredPinchLean = state.pinchLevel >= 2 ? 1.0 : state.pinchLevel === 1 ? 0.55 : 0.0;
    state.pinchLean += (desiredPinchLean - state.pinchLean) * Math.min(1, stepDt / 0.18);

    // 髪・フードの遅れ揺れ（二次運動・減衰バネ）
    var headVelX = (state.headLagX - state.prevHeadLagX) / Math.max(0.01, stepDt);
    var hairAcc = -110 * state.hairDisp - 12 * state.hairVel - headVelX * 14;
    state.hairVel += hairAcc * stepDt;
    state.hairDisp = Math.max(-1.2, Math.min(1.2, state.hairDisp + state.hairVel * stepDt));

    var hoodAcc = -75 * state.hoodDisp - 9.5 * state.hoodVel - headVelX * 9.5 - state.bounceAmp * 1.4;
    state.hoodVel += hoodAcc * stepDt;
    state.hoodDisp = Math.max(-1.2, Math.min(1.2, state.hoodDisp + state.hoodVel * stepDt));

    // バウンス減衰（位相は共通拍へ同期するため振幅のみ減衰）
    if (state.bounceAmp > 0.05) {
      state.bounceAmp *= Math.pow(0.08, stepDt);
    } else {
      state.bounceAmp = 0;
    }
  }

  function getPose() {
    var t = state.timeSec;
    var breath = Math.sin((t * Math.PI * 2) / 4.0);
    var blink = state.blinkProg > 0 ? Math.sin(state.blinkProg * Math.PI) : 0;

    // 音と共通の拍時計（118 BPM）から拍揺れ・連鎖跳ねを算出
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
      if (ev.kind === "grand_chorus") {
        expression = "encore";
      } else if (ev.kind === "curtain_call") {
        expression = "encore";
        celebrateAction = "applause";
        celebrateProgress = prog;
        applausePhase = (beatInfo.beatIndex + beatInfo.beatPhase) * Math.PI * 2;
      } else if (ev.kind === "rain") {
        expression = "rain";
      } else if (ev.kind === "tier_celebrate") {
        expression = ev.tier >= 4 ? "encore" : ev.tier >= 3 ? "excited" : ev.tier >= 2 ? "groove" : "smile";
        celebrateAction = ev.action || "clap";
        celebrateProgress = prog;
        celebrateTier = ev.tier || state.tier;
      } else if (ev.kind === "frog_catch") {
        expression = "excited";
      } else if (ev.kind === "chain_joy") {
        expression = "excited";
      } else if (ev.kind === "relief") {
        expression = "relief";
      } else if (ev.kind === "ending_sigh") {
        expression = "sigh";
        sighProgress = prog;
      } else if (ev.kind === "spill_worry") {
        expression = "worry";
      } else if (ev.kind === "opening") {
        expression = "smile";
      } else {
        expression = "smile";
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
      celebrateAction: celebrateAction,
      celebrateProgress: celebrateProgress,
      celebrateTier: celebrateTier,
      applausePhase: applausePhase,
      sighProgress: sighProgress,
      remainingBalls: state.remainingBalls,
      isRemaining3Signal: state.isRemaining3Signal,
      voiceCount: state.voiceCount
    };
  }

  Kaeru.JiuAnim = {
    reset: reset,
    update: update,
    getPose: getPose,
    say: say,
    setGazeTarget: setGazeTarget,
    setGuideDirection: setGuideDirection,
    setWindup: setWindup,
    setRemainingBalls: setRemainingBalls,
    setEncore: setEncore,
    recordScore: recordScore,
    markTierCelebrationDrawn: markTierCelebrationDrawn,
    onChain: onChain,
    onFirstBirth: onFirstBirth,
    onRainStart: onRainStart,
    onGrandChorusStart: onGrandChorusStart,
    onCurtainCallStart: onCurtainCallStart,
    endCurtainCall: endCurtainCall,
    onEndingSigh: onEndingSigh,
    onOpeningCue: onOpeningCue,
    onSpill: onSpill,
    setPinchState: setPinchState
  };
})(window);
