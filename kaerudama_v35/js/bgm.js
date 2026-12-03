(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 進行連動 Suno BGM コントローラ（v3.5 Phase 2・JIU_PHASE2_DESIGN §1, §2, §5 準拠）
   * - 状態別 3 トラック（calm / lively / pinch）＋ リアルタイム DSP 修飾（LPF ＋ ダッキング）
   * - デュアルスロット等電力クロスフェードループ（AudioBufferSourceNode × 2）
   * - 直列バックグラウンドプリロード（calm → lively → pinch）＋ 未配置/失敗時サイレントフォールバック
   * - 既存拍時計（118→132 BPM）・SE・ルール・物理・シードへは一切影響しない
   */

  function getManifest() {
    return (
      Kaeru.BGM_MANIFEST || {
        defaultTrack: "calm",
        preloadOrder: ["calm", "lively", "pinch"],
        tracks: {}
      }
    );
  }

  function getConfig() {
    return Kaeru.BGM_CONFIG || {};
  }

  function getDspPreset(key) {
    var cfg = getConfig();
    var map = cfg.DSP || {};
    return map[key] || map.normal || { lpfHz: 18000, duck: 1.0, attackSec: 0.2, releaseSec: 0.4 };
  }

  function getFadeSec(key, fallback) {
    var cfg = getConfig();
    var f = cfg.FADE_SEC || {};
    return typeof f[key] === "number" ? f[key] : fallback;
  }

  var CURVE_STEPS = (getConfig().CURVE_STEPS | 0) || 64;

  function buildPowerCurve(isFadeIn, scale) {
    var steps = Math.max(2, CURVE_STEPS);
    var arr = new Float32Array(steps);
    var s = typeof scale === "number" && isFinite(scale) ? Math.max(0, scale) : 1.0;
    for (var i = 0; i < steps; i++) {
      var u = i / (steps - 1);
      var v = isFadeIn ? Math.sin(u * Math.PI * 0.5) : Math.cos(u * Math.PI * 0.5);
      arr[i] = Math.max(0.0001, v * s);
    }
    if (!isFadeIn) arr[steps - 1] = 0.0001;
    return arr;
  }

  function scheduleCustomCurve(gainParam, curve, startTime, duration, fallbackStart, fallbackEnd) {
    var dur = Math.max(0.01, duration || 0.2);
    try {
      if (typeof gainParam.setValueCurveAtTime === "function") {
        gainParam.setValueCurveAtTime(curve, startTime, dur);
        return "curve";
      }
    } catch (e) {}
    try {
      gainParam.setValueAtTime(fallbackStart, startTime);
      gainParam.linearRampToValueAtTime(fallbackEnd, startTime + dur);
      return "linear";
    } catch (e2) {
      return "none";
    }
  }

  function applyGainCurve(gainParam, isFadeIn, startTime, duration, scale) {
    var dur = Math.max(0.01, duration || 0.2);
    var s = typeof scale === "number" && isFinite(scale) ? Math.max(0.0001, scale) : 1.0;
    var curve = buildPowerCurve(isFadeIn, s);
    return scheduleCustomCurve(
      gainParam,
      curve,
      startTime,
      dur,
      isFadeIn ? 0.0001 : s,
      isFadeIn ? s : 0.0001
    );
  }

  function evalCurveAt(curve, startTime, duration, t, defaultVal) {
    if (!curve || !curve.length || duration <= 0) return defaultVal;
    if (t <= startTime) return curve[0];
    if (t >= startTime + duration) return curve[curve.length - 1];
    var pos = ((t - startTime) / duration) * (curve.length - 1);
    var idx = Math.floor(pos);
    var frac = pos - idx;
    if (idx >= curve.length - 1) return curve[curve.length - 1];
    return curve[idx] + (curve[idx + 1] - curve[idx]) * frac;
  }

  function evalTrackFadeIn(trackBus, t) {
    if (!trackBus || !trackBus.fadeInCurve || trackBus.fadeInDur <= 0) return 1.0;
    return evalCurveAt(trackBus.fadeInCurve, trackBus.fadeInStart, trackBus.fadeInDur, t, 1.0);
  }

  // トラック管理
  var trackStore = {}; // id -> { status, arrayBuffer, buffer, hasPlayedOnce }
  var preloadStarted = false;
  var preloadIndex = 0;
  var preloadInFlight = false;
  var decodeInFlight = false;

  // WebAudio グラフノード（ctx に紐づく）
  var graphCtx = null;
  var bgmFilter = null;
  var bgmDuckGain = null;
  var bgmUserGain = null;

  // 再生スロット管理
  var activeSlots = []; // { slotName, trackId, source, loopGainNode, gainNode, trackBus, startCtxTime, offsetSec, loopStartSec, loopEndSec, crossfadeSec, gainTrim, loopFadeOutStartCtxTime, nextScheduled, stopAtCtxTime, stopped, curveMode, reason }
  var primarySlot = null;
  var nextSlotTag = "A";
  var lookaheadTimer = null;

  // 状態機械・ヒステリシス・DSP
  var enabled = true;
  var userVolume = 1.0;
  var pausedForMute = !!(Kaeru.Audio && typeof Kaeru.Audio.isMuted === "function" && Kaeru.Audio.isMuted());
  var pausedForHidden = false;
  var bgmBusDimmedForHidden = false;
  var unlocked = false;

  var desiredTrackId = getManifest().defaultTrack || "calm";
  var activeTrackId = null;
  var pendingTrackId = null;
  var pendingFadeSec = null;

  var logicalTimeSec = 0;
  var lastSwitchAtSec = -999;
  var trackEnteredAtSec = -999;
  var pinchHighHoldSec = 0;
  var livelyBoostRemainingSec = 0;
  var chainAccentRemainingSec = 0;
  var wasGrandChorusActive = false;

  var voiceDuckActive = false;
  var currentDspMode = "normal";
  var currentLpfHz = 18000;
  var currentEventDuck = 1.0;
  var currentVoiceDuck = 1.0;
  var currentEffectiveDuck = 1.0;

  var transitionLog = [];
  var loopLog = [];

  function initTrackStore() {
    var manifest = getManifest();
    var tracks = manifest.tracks || {};
    var ids = Object.keys(tracks);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (!trackStore[id]) {
        trackStore[id] = {
          status: "idle",
          arrayBuffer: null,
          buffer: null,
          hasPlayedOnce: false
        };
      }
    }
  }
  initTrackStore();

  function getAudioCtx() {
    return Kaeru.Audio && typeof Kaeru.Audio.getContext === "function" ? Kaeru.Audio.getContext() : null;
  }

  function isAudioAudible() {
    if (!enabled || pausedForMute || pausedForHidden) return false;
    if (!Kaeru.Audio || typeof Kaeru.Audio.isAudible !== "function") return false;
    return Kaeru.Audio.isAudible();
  }

  function ensureGraph() {
    var ctx = getAudioCtx();
    if (!ctx) return false;
    var bgmBus = Kaeru.Audio && typeof Kaeru.Audio.getBgmBus === "function" ? Kaeru.Audio.getBgmBus() : null;
    if (!bgmBus) return false;
    if (graphCtx === ctx && bgmFilter && bgmDuckGain && bgmUserGain) return true;
    try {
      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = "lowpass";
      bgmFilter.frequency.value = currentLpfHz;
      if (bgmFilter.Q) bgmFilter.Q.value = 0.707;

      bgmDuckGain = ctx.createGain();
      bgmDuckGain.gain.value = currentEffectiveDuck;

      bgmUserGain = ctx.createGain();
      bgmUserGain.gain.value = enabled ? userVolume : 0.0001;

      bgmFilter.connect(bgmDuckGain);
      bgmDuckGain.connect(bgmUserGain);
      bgmUserGain.connect(bgmBus);
      graphCtx = ctx;
      return true;
    } catch (e) {
      graphCtx = null;
      bgmFilter = null;
      bgmDuckGain = null;
      bgmUserGain = null;
      return false;
    }
  }

  function stopLookaheadTimer() {
    if (lookaheadTimer !== null) {
      clearTimeout(lookaheadTimer);
      lookaheadTimer = null;
    }
  }

  function scheduleLookaheadTimer() {
    if (lookaheadTimer !== null) return;
    if (!primarySlot || primarySlot.stopped || pausedForMute || pausedForHidden || !enabled) return;
    var intervalMs = (getConfig().LOOKAHEAD_INTERVAL_MS | 0) || 200;
    lookaheadTimer = setTimeout(function () {
      lookaheadTimer = null;
      pollLookahead();
      if (primarySlot && !primarySlot.stopped && !pausedForMute && !pausedForHidden && enabled) {
        scheduleLookaheadTimer();
      }
    }, intervalMs);
  }

  function cleanupExpiredSlots(nowCtxTime) {
    for (var i = activeSlots.length - 1; i >= 0; i--) {
      var s = activeSlots[i];
      if (s.stopped || (s.stopAtCtxTime !== null && nowCtxTime >= s.stopAtCtxTime + 0.02)) {
        activeSlots.splice(i, 1);
      }
    }
  }

  function createTrackBus(ctx, startCtxTime, fadeInSec) {
    var fadeInGain = ctx.createGain();
    var fadeOutGain = ctx.createGain();
    fadeInGain.connect(fadeOutGain);
    fadeOutGain.connect(bgmFilter);

    var inCurve = null;
    var inDur = 0;
    var inMode = "instant";
    if (fadeInSec && fadeInSec > 0.005) {
      inDur = Math.max(0.01, fadeInSec);
      fadeInGain.gain.value = 0.0001;
      inCurve = buildPowerCurve(true, 1.0);
      inMode = scheduleCustomCurve(fadeInGain.gain, inCurve, startCtxTime, inDur, 0.0001, 1.0);
    } else {
      fadeInGain.gain.setValueAtTime(1.0, startCtxTime);
    }
    fadeOutGain.gain.value = 1.0;

    return {
      fadeInGain: fadeInGain,
      fadeOutGain: fadeOutGain,
      fadeInCurve: inCurve,
      fadeInStart: startCtxTime,
      fadeInDur: inDur,
      fadeInMode: inMode,
      fadingOut: false,
      fadeOutStart: null,
      fadeOutDur: 0,
      disconnected: false
    };
  }

  function fadeOutTrackBus(trackBus, now, fadeSec) {
    if (!trackBus || trackBus.fadingOut || trackBus.disconnected) return false;
    var dur = Math.max(0.05, fadeSec || 0.2);
    trackBus.fadingOut = true;
    trackBus.fadeOutStart = now;
    trackBus.fadeOutDur = dur;

    var steps = Math.max(2, CURVE_STEPS);
    var curve = new Float32Array(steps);
    var gInAtNow = Math.max(0.0001, evalTrackFadeIn(trackBus, now));
    for (var i = 0; i < steps; i++) {
      var u = i / (steps - 1);
      var t = now + u * dur;
      var desired = gInAtNow * Math.cos(u * Math.PI * 0.5);
      var gInAtT = Math.max(0.0001, evalTrackFadeIn(trackBus, t));
      var ratio = desired / gInAtT;
      curve[i] = Math.max(0.0001, Math.min(1.0, ratio));
    }
    curve[0] = 1.0;
    curve[steps - 1] = 0.0001;

    scheduleCustomCurve(trackBus.fadeOutGain.gain, curve, now, dur, 1.0, 0.0001);
    return true;
  }

  function cancelPendingSlot(slot, now) {
    slot.stopped = true;
    slot.nextScheduled = true;
    slot.stopAtCtxTime = now;
    try {
      if (slot.loopGainNode && slot.loopGainNode.gain) {
        if (typeof slot.loopGainNode.gain.cancelScheduledValues === "function") {
          slot.loopGainNode.gain.cancelScheduledValues(now);
        }
        slot.loopGainNode.gain.setValueAtTime(0.0001, now);
      }
    } catch (e1) {}
    try {
      if (slot.loopGainNode && typeof slot.loopGainNode.disconnect === "function") {
        slot.loopGainNode.disconnect();
      }
    } catch (e2) {}
    try {
      slot.source.stop(now);
    } catch (e3) {}
  }

  function fadeOutSlotForSwitch(slot, now, cf) {
    if (slot.stopped) return;
    if (slot.startCtxTime > now + 1e-6) {
      // 開始前の予約スロットは発音させずに取り消す
      cancelPendingSlot(slot, now);
      return;
    }

    // 開始済みスロットに未来のループ折り返しフェード予約があれば取り消す
    if (slot.loopFadeOutStartCtxTime !== null && slot.loopFadeOutStartCtxTime > now + 1e-6) {
      try {
        if (slot.loopGainNode && slot.loopGainNode.gain && typeof slot.loopGainNode.gain.cancelScheduledValues === "function") {
          slot.loopGainNode.gain.cancelScheduledValues(now);
        }
      } catch (e0) {}
      slot.loopFadeOutStartCtxTime = null;
    }

    var fadeDur = Math.max(0.05, cf);
    fadeOutTrackBus(slot.trackBus, now, fadeDur);

    slot.nextScheduled = true;
    var busStop =
      slot.trackBus && slot.trackBus.fadeOutStart !== null
        ? slot.trackBus.fadeOutStart + slot.trackBus.fadeOutDur + 0.05
        : now + fadeDur + 0.05;
    if (slot.stopAtCtxTime === null || busStop < slot.stopAtCtxTime) {
      slot.stopAtCtxTime = busStop;
      try {
        slot.source.stop(busStop);
      } catch (e1) {}
    }
  }

  function stopAllSlotsImmediately(fadeOutSec) {
    stopLookaheadTimer();
    var ctx = getAudioCtx();
    var now = ctx ? ctx.currentTime : 0;
    var fSec = typeof fadeOutSec === "number" && fadeOutSec > 0 ? fadeOutSec : 0;
    for (var i = 0; i < activeSlots.length; i++) {
      var s = activeSlots[i];
      if (s.stopped) continue;
      if (fSec > 0 && ctx) {
        fadeOutSlotForSwitch(s, now, fSec);
        s.stopped = true;
      } else {
        s.stopped = true;
        s.nextScheduled = true;
        s.stopAtCtxTime = now;
        try {
          if (s.trackBus && !s.trackBus.disconnected) {
            s.trackBus.disconnected = true;
            if (s.trackBus.fadeOutGain && typeof s.trackBus.fadeOutGain.disconnect === "function") {
              s.trackBus.fadeOutGain.disconnect();
            }
          }
          if (s.loopGainNode && typeof s.loopGainNode.disconnect === "function") {
            s.loopGainNode.disconnect();
          }
          s.source.stop(ctx ? now : 0);
        } catch (e) {}
      }
    }
    activeSlots.length = 0;
    primarySlot = null;
    activeTrackId = null;
  }

  function computeEffectiveLoopBounds(trackDef, buffer) {
    var bufDur = buffer && typeof buffer.duration === "number" && isFinite(buffer.duration) ? buffer.duration : trackDef.durationSec || 60;
    var rawEnd = typeof trackDef.loopEndSec === "number" ? trackDef.loopEndSec : bufDur - 2.0;
    var loopEndSec = Math.min(rawEnd, Math.max(0.5, bufDur - 0.05));
    var rawCf = typeof trackDef.crossfadeSec === "number" && trackDef.crossfadeSec > 0 ? trackDef.crossfadeSec : 1.5;
    var rawStart = typeof trackDef.loopStartSec === "number" && trackDef.loopStartSec >= 0 ? trackDef.loopStartSec : 0;
    var loopStartSec = Math.min(rawStart, Math.max(0, loopEndSec - 0.4));
    var span = Math.max(0.2, loopEndSec - loopStartSec);
    var crossfadeSec = Math.min(rawCf, span * 0.45);
    return {
      loopStartSec: loopStartSec,
      loopEndSec: loopEndSec,
      crossfadeSec: crossfadeSec
    };
  }

  function spawnSlot(trackId, startCtxTime, offsetSec, fadeInSec, reason, existingTrackBus) {
    var manifest = getManifest();
    var trackDef = manifest.tracks && manifest.tracks[trackId];
    var entry = trackStore[trackId];
    if (!trackDef || !entry || entry.status !== "ready" || !entry.buffer) return null;
    if (!ensureGraph()) return null;

    var ctx = getAudioCtx();
    var bounds = computeEffectiveLoopBounds(trackDef, entry.buffer);
    var trim = typeof trackDef.gainTrim === "number" ? trackDef.gainTrim : 1.0;
    var safeOffset = Math.max(0, Math.min(offsetSec || 0, Math.max(0, bounds.loopEndSec - bounds.crossfadeSec - 0.1)));

    try {
      var source = ctx.createBufferSource();
      source.buffer = entry.buffer;
      source.loop = false;

      var isLoopWrap = reason === "loop_wrap" && !!existingTrackBus;
      var trackBus = isLoopWrap ? existingTrackBus : createTrackBus(ctx, startCtxTime, fadeInSec);
      var loopGainNode = ctx.createGain();
      source.connect(loopGainNode);
      loopGainNode.connect(trackBus.fadeInGain);

      var curveMode = isLoopWrap ? "instant" : trackBus.fadeInMode;
      if (isLoopWrap && fadeInSec && fadeInSec > 0.005) {
        loopGainNode.gain.value = 0.0001;
        curveMode = applyGainCurve(loopGainNode.gain, true, startCtxTime, fadeInSec, trim);
      } else {
        loopGainNode.gain.setValueAtTime(trim, startCtxTime);
      }

      source.start(startCtxTime, safeOffset);

      var slotTag = nextSlotTag;
      nextSlotTag = nextSlotTag === "A" ? "B" : "A";

      var slot = {
        slotName: slotTag,
        trackId: trackId,
        source: source,
        loopGainNode: loopGainNode,
        gainNode: loopGainNode,
        trackBus: trackBus,
        startCtxTime: startCtxTime,
        offsetSec: safeOffset,
        loopStartSec: bounds.loopStartSec,
        loopEndSec: bounds.loopEndSec,
        crossfadeSec: bounds.crossfadeSec,
        gainTrim: trim,
        loopFadeOutStartCtxTime: null,
        nextScheduled: false,
        stopAtCtxTime: null,
        stopped: false,
        curveMode: curveMode,
        reason: reason || "start"
      };

      activeSlots.push(slot);
      entry.hasPlayedOnce = true;
      return slot;
    } catch (e) {
      return null;
    }
  }

  function startOrCrossfadeToTrack(trackId, fadeSec, reason) {
    var manifest = getManifest();
    var trackDef = manifest.tracks && manifest.tracks[trackId];
    if (!trackDef) return false;
    var entry = trackStore[trackId];
    if (!entry || entry.status !== "ready" || !entry.buffer) {
      pendingTrackId = trackId;
      pendingFadeSec = fadeSec;
      return false;
    }
    if (!isAudioAudible()) {
      pendingTrackId = trackId;
      pendingFadeSec = fadeSec;
      return false;
    }
    if (!ensureGraph()) {
      pendingTrackId = trackId;
      pendingFadeSec = fadeSec;
      return false;
    }

    var ctx = getAudioCtx();
    var now = ctx.currentTime;
    cleanupExpiredSlots(now);

    if (activeTrackId === trackId && primarySlot && !primarySlot.stopped) {
      pendingTrackId = null;
      pendingFadeSec = null;
      scheduleLookaheadTimer();
      return true;
    }

    var cf = typeof fadeSec === "number" && fadeSec >= 0 ? fadeSec : getFadeSec("calmNormal", 1.2);
    // 既存全スロット：開始済みは切替時点の合成音量からフェードアウト、開始前予約は取り消し
    for (var i = 0; i < activeSlots.length; i++) {
      fadeOutSlotForSwitch(activeSlots[i], now, cf);
    }

    var startOffset = entry.hasPlayedOnce
      ? (typeof trackDef.loopStartSec === "number" ? trackDef.loopStartSec : 0)
      : (typeof trackDef.introSec === "number" ? trackDef.introSec : 0);

    var newSlot = spawnSlot(trackId, now, startOffset, Math.max(0.05, cf), reason || "switch", null);
    if (!newSlot) return false;

    var prevTrack = activeTrackId;
    primarySlot = newSlot;
    activeTrackId = trackId;
    pendingTrackId = null;
    pendingFadeSec = null;

    transitionLog.push({
      t: logicalTimeSec,
      from: prevTrack,
      to: trackId,
      fadeSec: cf,
      offsetSec: newSlot.offsetSec,
      reason: reason || "switch"
    });
    if (transitionLog.length > 64) transitionLog.shift();

    scheduleLookaheadTimer();
    return true;
  }

  function pollLookahead() {
    if (!primarySlot || primarySlot.stopped || primarySlot.nextScheduled) return false;
    if (!isAudioAudible()) return false;
    var ctx = getAudioCtx();
    if (!ctx) return false;

    var now = ctx.currentTime;
    cleanupExpiredSlots(now);

    var slot = primarySlot;
    var logicalPos = slot.offsetSec + (now - slot.startCtxTime);
    var swapPos = slot.loopEndSec - slot.crossfadeSec;
    var margin = typeof getConfig().LOOKAHEAD_MARGIN_SEC === "number" ? getConfig().LOOKAHEAD_MARGIN_SEC : 0.5;

    if (logicalPos < swapPos - margin) return false;

    var tSwap = Math.max(now + 0.01, slot.startCtxTime + (swapPos - slot.offsetSec));
    var cf = slot.crossfadeSec;

    // 現行スロットのループ用ゲインを等電力フェードアウト予約＋停止予約
    var fadeOutMode = applyGainCurve(slot.loopGainNode.gain, false, tSwap, cf, slot.gainTrim);
    slot.loopFadeOutStartCtxTime = tSwap;
    slot.nextScheduled = true;
    slot.stopAtCtxTime = tSwap + cf + 0.05;
    try {
      slot.source.stop(slot.stopAtCtxTime);
    } catch (e) {}

    // 次スロットを同一 trackBus 上で loopStartSec から等電力フェードイン予約
    var nextSlot = spawnSlot(slot.trackId, tSwap, slot.loopStartSec, cf, "loop_wrap", slot.trackBus);
    if (!nextSlot) return false;

    loopLog.push({
      trackId: slot.trackId,
      fromSlot: slot.slotName,
      toSlot: nextSlot.slotName,
      tSwap: tSwap,
      fromOffsetSec: slot.offsetSec,
      toOffsetSec: nextSlot.offsetSec,
      crossfadeSec: cf,
      oldStopAt: slot.stopAtCtxTime,
      fadeOutMode: fadeOutMode,
      fadeInMode: nextSlot.curveMode
    });
    if (loopLog.length > 64) loopLog.shift();

    primarySlot = nextSlot;
    return true;
  }

  // =========================================================================
  // 直列バックグラウンドプリロード & 直列デコード
  // =========================================================================
  function onTrackDecoded(trackId, audioBuffer) {
    var entry = trackStore[trackId];
    if (!entry) return;
    entry.buffer = audioBuffer;
    entry.arrayBuffer = null; // デコード済みのため生バッファ参照を解放
    entry.status = "ready";

    var target = pendingTrackId || desiredTrackId;
    if (target === trackId && isAudioAudible()) {
      var fade = pendingFadeSec !== null ? pendingFadeSec : getFadeSec("openingUnlock", 0.45);
      startOrCrossfadeToTrack(trackId, fade, "decode_ready");
    }
  }

  function pumpDecodeQueue() {
    if (decodeInFlight) return;
    var ctx = getAudioCtx();
    if (!ctx || typeof ctx.decodeAudioData !== "function") return;
    var order = getManifest().preloadOrder || [];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      if (trackStore[id] && trackStore[id].status === "fetched" && trackStore[id].arrayBuffer) {
        decodeTrack(id);
        return;
      }
    }
  }

  function decodeTrack(trackId) {
    if (decodeInFlight) return;
    var entry = trackStore[trackId];
    if (!entry || entry.status !== "fetched" || !entry.arrayBuffer) return;
    var ctx = getAudioCtx();
    if (!ctx || typeof ctx.decodeAudioData !== "function") return;

    decodeInFlight = true;
    entry.status = "decoding";
    var raw = entry.arrayBuffer;
    var bufCopy = typeof raw.slice === "function" ? raw.slice(0) : raw;
    var settled = false;
    function finishDecode(decoded) {
      if (settled) return;
      settled = true;
      decodeInFlight = false;
      if (decoded) {
        onTrackDecoded(trackId, decoded);
      } else {
        entry.status = "error";
        entry.arrayBuffer = null;
      }
      pumpDecodeQueue();
    }
    try {
      var handleOk = function (decoded) {
        finishDecode(decoded || null);
      };
      var handleErr = function () {
        finishDecode(null);
      };
      var maybePromise = ctx.decodeAudioData(bufCopy, handleOk, handleErr);
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(handleOk, handleErr);
      }
    } catch (e) {
      finishDecode(null);
    }
  }

  function decodeAllFetched() {
    pumpDecodeQueue();
  }

  function pumpPreloadQueue() {
    if (preloadInFlight) return;
    var manifest = getManifest();
    var order = manifest.preloadOrder || [];
    if (preloadIndex >= order.length) return;

    var trackId = order[preloadIndex++];
    initTrackStore();
    var entry = trackStore[trackId];
    var trackDef = manifest.tracks && manifest.tracks[trackId];
    if (!entry || !trackDef || entry.status !== "idle") {
      pumpPreloadQueue();
      return;
    }
    if (typeof global.fetch !== "function") {
      entry.status = "error";
      pumpPreloadQueue();
      return;
    }

    preloadInFlight = true;
    entry.status = "fetching";

    var finished = false;
    function finishFetch(ok, ab) {
      if (finished) return;
      finished = true;
      if (ok && ab && entry.status === "fetching") {
        entry.arrayBuffer = ab;
        entry.status = "fetched";
        pumpDecodeQueue();
      } else {
        entry.status = "error";
        entry.arrayBuffer = null;
      }
      preloadInFlight = false;
      pumpPreloadQueue();
    }

    try {
      var p = global.fetch(trackDef.src);
      if (!p || typeof p.then !== "function") {
        finishFetch(false, null);
        return;
      }
      p.then(function (res) {
        if (!res || !res.ok || typeof res.arrayBuffer !== "function") {
          throw new Error("HTTP error");
        }
        return res.arrayBuffer();
      }).then(
        function (ab) {
          finishFetch(!!ab, ab);
        },
        function () {
          finishFetch(false, null);
        }
      );
    } catch (e) {
      finishFetch(false, null);
    }
  }

  function startPreload() {
    if (preloadStarted) return;
    preloadStarted = true;
    initTrackStore();
    pumpPreloadQueue();
  }

  // =========================================================================
  // DSP（LPF ＋ ダッキング・最小値合成・変化時のみ自動化予約）
  // =========================================================================
  function applyDspTargets(lpfHz, eventDuck, modeName, opts) {
    opts = opts || {};
    var voiceCfg = getDspPreset("voice_duck");
    var vDuck = voiceDuckActive ? (typeof voiceCfg.duck === "number" ? voiceCfg.duck : 0.68) : 1.0;
    var effDuck = Math.min(eventDuck, vDuck);

    var prevMode = currentDspMode;
    var prevPreset = getDspPreset(prevMode);
    var nextMode = modeName || currentDspMode;
    var nextPreset = getDspPreset(nextMode);
    var prevLpf = currentLpfHz;
    var prevEff = currentEffectiveDuck;
    var prevEventDuck = currentEventDuck;
    var prevVoiceDuck = currentVoiceDuck;

    currentDspMode = nextMode;
    currentLpfHz = lpfHz;
    currentEventDuck = eventDuck;
    currentVoiceDuck = vDuck;
    currentEffectiveDuck = effDuck;

    var lpfChanged = Math.abs(lpfHz - prevLpf) > 1e-6;
    var duckChanged = Math.abs(effDuck - prevEff) > 1e-6;
    if (!lpfChanged && !duckChanged) return;

    if (!ensureGraph()) return;
    var ctx = getAudioCtx();
    var now = ctx.currentTime;
    var tcRatio = typeof getConfig().DSP_TIME_CONSTANT_RATIO === "number" ? getConfig().DSP_TIME_CONSTANT_RATIO : 0.35;

    try {
      if (lpfChanged && bgmFilter && bgmFilter.frequency) {
        var lpfTime;
        if (typeof opts.overrideSec === "number") {
          lpfTime = opts.overrideSec;
        } else if (lpfHz < prevLpf) {
          lpfTime = typeof nextPreset.attackSec === "number" ? nextPreset.attackSec : 0.2;
        } else {
          lpfTime = typeof prevPreset.releaseSec === "number" ? prevPreset.releaseSec : 0.4;
        }
        if (typeof bgmFilter.frequency.setTargetAtTime === "function") {
          bgmFilter.frequency.setTargetAtTime(lpfHz, now, Math.max(0.005, lpfTime * tcRatio));
        } else {
          bgmFilter.frequency.value = lpfHz;
        }
      }
      if (duckChanged && bgmDuckGain && bgmDuckGain.gain) {
        var duckTime;
        if (typeof opts.overrideSec === "number") {
          duckTime = opts.overrideSec;
        } else if (opts.source === "voice") {
          duckTime = effDuck < prevEff
            ? (typeof voiceCfg.attackSec === "number" ? voiceCfg.attackSec : 0.04)
            : (typeof voiceCfg.releaseSec === "number" ? voiceCfg.releaseSec : 0.22);
        } else if (effDuck < prevEff) {
          duckTime = typeof nextPreset.attackSec === "number" ? nextPreset.attackSec : 0.1;
        } else {
          if (prevVoiceDuck < prevEventDuck && !voiceDuckActive) {
            duckTime = typeof voiceCfg.releaseSec === "number" ? voiceCfg.releaseSec : 0.22;
          } else {
            duckTime = typeof prevPreset.releaseSec === "number" ? prevPreset.releaseSec : 0.4;
          }
        }
        if (typeof bgmDuckGain.gain.setTargetAtTime === "function") {
          bgmDuckGain.gain.setTargetAtTime(effDuck, now, Math.max(0.005, duckTime * tcRatio));
        } else {
          bgmDuckGain.gain.value = effDuck;
        }
      }
    } catch (e) {}
  }

  function evaluateDsp(snap) {
    var mode = "normal";
    if (snap.phase === "ending_jelly") {
      mode = "ending_jelly";
    } else if (snap.phase === "result") {
      mode = snap.resultExpr === "cheer" ? "result_cheer" : "result_calm";
    } else if (snap.isGrandChorusActive) {
      mode = "grand_chorus";
    } else if (snap.isShortGrandChorusActive) {
      mode = "short_chorus";
    } else if (snap.isPetitChorusActive) {
      mode = "petit_chorus";
    } else if (snap.isRainActive) {
      mode = "rain";
    } else if (snap.isSquallActive) {
      mode = "squall";
    } else if (chainAccentRemainingSec > 0) {
      mode = "chain3";
    }

    var preset = getDspPreset(mode);
    applyDspTargets(preset.lpfHz, preset.duck, mode, { source: "event" });
  }

  // =========================================================================
  // 層 1：ゲーム状態 → トラック選択＆ヒステリシス
  // =========================================================================
  function evaluateTrack(snap, dt) {
    var cfg = getConfig();
    var phase = snap.phase || "playing";
    var heightRatio = typeof snap.heightRatio === "number" && isFinite(snap.heightRatio) ? snap.heightRatio : 0;
    var lives = typeof snap.lives === "number" && isFinite(snap.lives) ? snap.lives : 3;
    var refBallNum = typeof snap.refBallNum === "number" && isFinite(snap.refBallNum) ? snap.refBallNum : 1;
    var tier = typeof snap.tier === "number" && isFinite(snap.tier) ? snap.tier : 0;
    var encoreActive = !!snap.encoreActive;
    var spillBreatherActive = !!snap.spillBreatherActive;
    var grandActive = !!snap.isGrandChorusActive;

    var justExitedGrandChorus = wasGrandChorusActive && !grandActive;
    wasGrandChorusActive = grandActive;

    // 3連鎖ブースト・瞬間アクセントのタイマー更新
    if (dt > 0) {
      if (livelyBoostRemainingSec > 0) {
        livelyBoostRemainingSec = Math.max(0, livelyBoostRemainingSec - dt);
      }
      if (chainAccentRemainingSec > 0) {
        chainAccentRemainingSec = Math.max(0, chainAccentRemainingSec - dt);
      }
    }

    // 9割超え継続時間の計測
    var pinchHighRatio = typeof cfg.PINCH_HIGH_RATIO === "number" ? cfg.PINCH_HIGH_RATIO : 0.90;
    if (phase === "playing" && heightRatio >= pinchHighRatio) {
      pinchHighHoldSec += dt > 0 ? dt : 0;
    } else {
      pinchHighHoldSec = 0;
    }

    var staySec = trackEnteredAtSec > -900 ? logicalTimeSec - trackEnteredAtSec : 999;
    var sinceLastSwitchSec = lastSwitchAtSec > -900 ? logicalTimeSec - lastSwitchAtSec : 999;
    var minStay = typeof cfg.MIN_STAY_SEC === "number" ? cfg.MIN_STAY_SEC : 4.0;
    var target = desiredTrackId;
    var fadeSec = getFadeSec("calmNormal", 1.8);
    var urgent = false;
    var reason = "state";

    // 優先度 1：終幕・リザルト → calm（即時・ロック無視）
    if (phase === "ending_jelly" || phase === "result") {
      target = "calm";
      fadeSec = getFadeSec("phaseEnd", 1.2);
      urgent = true;
      reason = phase;
    }
    // 優先度 2：開幕演出 → calm（即時・ロック無視）
    else if (phase === "opening") {
      target = "calm";
      fadeSec = getFadeSec("openingUnlock", 0.45);
      urgent = true;
      reason = "opening";
    }
    // プレイ中（優先度 3〜5）
    else {
      // こぼれ直後の spillBreatherActive (2.0s) 中はトラック切替を保留
      if (spillBreatherActive) {
        return;
      }

      var pinchHoldReq = typeof cfg.PINCH_HIGH_HOLD_SEC === "number" ? cfg.PINCH_HIGH_HOLD_SEC : 1.2;
      var pinchLastLifeRatio = typeof cfg.PINCH_LAST_LIFE_RATIO === "number" ? cfg.PINCH_LAST_LIFE_RATIO : 0.80;
      var pinchReliefRatio = typeof cfg.PINCH_RELIEF_RATIO === "number" ? cfg.PINCH_RELIEF_RATIO : 0.72;
      var livelyEnterBall = typeof cfg.LIVELY_ENTER_REF_BALL === "number" ? cfg.LIVELY_ENTER_REF_BALL : 61;
      var livelyExitBall = typeof cfg.LIVELY_EXIT_REF_BALL === "number" ? cfg.LIVELY_EXIT_REF_BALL : 55;
      var livelyEnterTier = typeof cfg.LIVELY_ENTER_TIER === "number" ? cfg.LIVELY_ENTER_TIER : 2;
      var livelyExitTier = typeof cfg.LIVELY_EXIT_TIER === "number" ? cfg.LIVELY_EXIT_TIER : 1;

      var pinchEnter =
        pinchHighHoldSec + 1e-6 >= pinchHoldReq ||
        (lives === 1 && heightRatio >= pinchLastLifeRatio);

      var livelyEnter =
        encoreActive ||
        refBallNum >= livelyEnterBall ||
        tier >= livelyEnterTier ||
        livelyBoostRemainingSec > 0;

      var livelyCanExit =
        !encoreActive &&
        refBallNum < livelyExitBall &&
        tier <= livelyExitTier &&
        livelyBoostRemainingSec <= 0 &&
        staySec + 1e-6 >= minStay;

      if (desiredTrackId === "pinch") {
        // ピンチ滞在中：heightRatio <= 0.72 かつ 滞在 >= 4.0s で脱出
        if (heightRatio <= pinchReliefRatio && staySec + 1e-6 >= minStay) {
          target = livelyEnter ? "lively" : "calm";
          fadeSec = getFadeSec("pinchExit", 1.4);
          reason = "pinch_relief";
        } else {
          target = "pinch";
        }
      } else if (pinchEnter) {
        // 優先度 3：ピンチ緊急突入（ロック無視）
        target = "pinch";
        fadeSec = getFadeSec("pinchEnter", 0.9);
        urgent = true;
        reason = lives === 1 && heightRatio >= pinchLastLifeRatio ? "pinch_last_life" : "pinch_high";
      } else if (desiredTrackId === "lively") {
        if (livelyCanExit) {
          target = "calm";
          fadeSec = getFadeSec("calmNormal", 1.8);
          reason = "lively_calm_down";
        } else {
          target = "lively";
        }
      } else {
        // 現在 calm
        if (livelyEnter) {
          target = "lively";
          if (encoreActive) {
            urgent = true;
            fadeSec = justExitedGrandChorus
              ? getFadeSec("livelyEncore", 0.6)
              : getFadeSec("livelyNormal", 1.8);
            reason = "encore";
          } else {
            fadeSec = getFadeSec("livelyNormal", 1.8);
            reason = livelyBoostRemainingSec > 0 ? "chain_boost" : refBallNum >= livelyEnterBall ? "wave4" : "tier2";
          }
        } else {
          target = "calm";
        }
      }
    }

    if (target !== desiredTrackId) {
      // 通常遷移はチャタリング防止ロック（切替後 4.0s）を適用
      if (!urgent && sinceLastSwitchSec + 1e-6 < minStay) {
        return;
      }
      desiredTrackId = target;
      lastSwitchAtSec = logicalTimeSec;
      trackEnteredAtSec = logicalTimeSec;
      startOrCrossfadeToTrack(desiredTrackId, fadeSec, reason);
    } else if (activeTrackId !== desiredTrackId && isAudioAudible()) {
      // 未ロードだった要求トラックが準備完了していれば遷移
      var entry = trackStore[desiredTrackId];
      if (entry && entry.status === "ready") {
        startOrCrossfadeToTrack(desiredTrackId, fadeSec, "catchup");
      }
    }
  }

  function syncState(snapshot, dtSec) {
    var snap = snapshot || {};
    var dt = typeof dtSec === "number" && isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    logicalTimeSec += dt;

    evaluateTrack(snap, dt);
    evaluateDsp(snap);
  }

  function onChain(chainCount) {
    if (!chainCount || chainCount < 3) return;
    var cfg = getConfig();
    var boostSec = typeof cfg.LIVELY_BOOST_SEC === "number" ? cfg.LIVELY_BOOST_SEC : 12.0;
    var accentPreset = getDspPreset("chain3");
    livelyBoostRemainingSec = Math.max(livelyBoostRemainingSec, boostSec);
    chainAccentRemainingSec = Math.max(chainAccentRemainingSec, accentPreset.holdSec || 0.35);
  }

  function setVoiceDucking(active) {
    var next = !!active;
    if (next === voiceDuckActive) return;
    voiceDuckActive = next;
    applyDspTargets(currentLpfHz, currentEventDuck, currentDspMode, { source: "voice" });
  }

  function resetForMatch() {
    pinchHighHoldSec = 0;
    livelyBoostRemainingSec = 0;
    chainAccentRemainingSec = 0;
    wasGrandChorusActive = false;
    voiceDuckActive = false;
    logicalTimeSec = 0;
    lastSwitchAtSec = -999;
    trackEnteredAtSec = -999;

    var defTrack = getManifest().defaultTrack || "calm";
    desiredTrackId = defTrack;

    // リザルト→即再戦では LPF を 0.4s で開いて calm へシームレス復帰
    var normalDsp = getDspPreset("normal");
    applyDspTargets(normalDsp.lpfHz, normalDsp.duck, "normal", { source: "event", overrideSec: 0.4 });

    if (isAudioAudible()) {
      if (activeTrackId !== defTrack) {
        startOrCrossfadeToTrack(defTrack, getFadeSec("openingUnlock", 0.45), "match_reset");
      }
    }
  }

  function restoreBgmBusIfDimmed(fadeSec) {
    if (!bgmBusDimmedForHidden || pausedForHidden) return;
    var ctx = getAudioCtx();
    var bgmBus = Kaeru.Audio && typeof Kaeru.Audio.getBgmBus === "function" ? Kaeru.Audio.getBgmBus() : null;
    if (!bgmBus || !bgmBus.gain || !ctx) return;
    var baseBgmGain = typeof getConfig().BGM_BUS_GAIN === "number" ? getConfig().BGM_BUS_GAIN : 0.18;
    try {
      var now = ctx.currentTime;
      if (typeof bgmBus.gain.cancelScheduledValues === "function") {
        bgmBus.gain.cancelScheduledValues(now);
      }
      if (fadeSec && fadeSec > 0 && ctx.state === "running") {
        if (typeof bgmBus.gain.setValueAtTime === "function" && typeof bgmBus.gain.linearRampToValueAtTime === "function") {
          var curVal = typeof bgmBus.gain.value === "number" && isFinite(bgmBus.gain.value) ? bgmBus.gain.value : 0.0001;
          bgmBus.gain.setValueAtTime(Math.max(0.0001, curVal), now);
          bgmBus.gain.linearRampToValueAtTime(baseBgmGain, now + fadeSec);
        } else if (typeof bgmBus.gain.setTargetAtTime === "function") {
          bgmBus.gain.setTargetAtTime(baseBgmGain, now, Math.max(0.02, fadeSec * 0.35));
        } else {
          bgmBus.gain.value = baseBgmGain;
        }
        bgmBusDimmedForHidden = false;
      } else if (pausedForMute || ctx.state === "running") {
        if (typeof bgmBus.gain.setValueAtTime === "function") {
          bgmBus.gain.setValueAtTime(baseBgmGain, now);
        } else {
          bgmBus.gain.value = baseBgmGain;
        }
        bgmBusDimmedForHidden = false;
      }
    } catch (e) {}
  }

  function onAudioUnlocked() {
    unlocked = true;
    startPreload();
    decodeAllFetched();
    restoreBgmBusIfDimmed(0);
    if (!isAudioAudible()) return;
    var target = pendingTrackId || desiredTrackId || getManifest().defaultTrack || "calm";
    var fade = pendingFadeSec !== null ? pendingFadeSec : getFadeSec("openingUnlock", 0.45);
    startOrCrossfadeToTrack(target, fade, "unlock");
  }

  function pauseForMute() {
    pausedForMute = true;
    stopAllSlotsImmediately(0);
  }

  function resumeFromMute() {
    pausedForMute = false;
    restoreBgmBusIfDimmed(0);
    if (!isAudioAudible()) return;
    var target = desiredTrackId || getManifest().defaultTrack || "calm";
    if (primarySlot && !primarySlot.stopped && activeTrackId === target) {
      scheduleLookaheadTimer();
      return;
    }
    startOrCrossfadeToTrack(target, getFadeSec("unmuteResume", 0.6), "unmute");
  }

  function onVisibilityChange(hidden) {
    var isHid = !!hidden;
    var ctx = getAudioCtx();
    var bgmBus = Kaeru.Audio && typeof Kaeru.Audio.getBgmBus === "function" ? Kaeru.Audio.getBgmBus() : null;

    if (isHid) {
      pausedForHidden = true;
      stopLookaheadTimer();
      try {
        if (!bgmBusDimmedForHidden && bgmBus && bgmBus.gain && ctx) {
          var hideSec = getFadeSec("visibilityHide", 0.08);
          var now = ctx.currentTime;
          if (typeof bgmBus.gain.cancelScheduledValues === "function") {
            bgmBus.gain.cancelScheduledValues(now);
          }
          if (typeof bgmBus.gain.setValueAtTime === "function" && typeof bgmBus.gain.linearRampToValueAtTime === "function") {
            var baseBgmGain = typeof getConfig().BGM_BUS_GAIN === "number" ? getConfig().BGM_BUS_GAIN : 0.18;
            var curVal = typeof bgmBus.gain.value === "number" && isFinite(bgmBus.gain.value) ? bgmBus.gain.value : baseBgmGain;
            bgmBus.gain.setValueAtTime(Math.max(0.0001, curVal), now);
            bgmBus.gain.linearRampToValueAtTime(0.0001, now + hideSec);
          } else if (typeof bgmBus.gain.setTargetAtTime === "function") {
            bgmBus.gain.setTargetAtTime(0.0001, now, Math.max(0.01, hideSec * 0.35));
          } else {
            bgmBus.gain.value = 0.0001;
          }
          bgmBusDimmedForHidden = true;
        }
      } catch (e) {}
    } else {
      pausedForHidden = false;
      var showSec = getFadeSec("visibilityShow", 0.35);
      restoreBgmBusIfDimmed(showSec);
      if (!isAudioAudible()) return;
      if (primarySlot && !primarySlot.stopped && activeTrackId === desiredTrackId) {
        scheduleLookaheadTimer();
      } else {
        startOrCrossfadeToTrack(desiredTrackId, showSec, "visibility_resume");
      }
    }
  }

  function setEnabled(flag) {
    enabled = !!flag;
    if (!enabled) {
      stopAllSlotsImmediately(0.12);
    } else {
      if (bgmUserGain && getAudioCtx()) {
        try { bgmUserGain.gain.setValueAtTime(userVolume, getAudioCtx().currentTime); } catch (e) {}
      }
      if (isAudioAudible()) {
        startOrCrossfadeToTrack(desiredTrackId, getFadeSec("unmuteResume", 0.6), "enable");
      }
    }
  }

  function setVolume(v) {
    if (typeof v !== "number" || !isFinite(v)) return;
    userVolume = Math.max(0, Math.min(1, v));
    if (bgmUserGain && getAudioCtx() && enabled) {
      try {
        bgmUserGain.gain.setTargetAtTime(userVolume, getAudioCtx().currentTime, 0.03);
      } catch (e) {}
    }
  }

  function getTrackStatuses() {
    initTrackStore();
    var out = {};
    var keys = Object.keys(trackStore);
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = trackStore[keys[i]].status;
    }
    return out;
  }

  function getState() {
    var staySec = trackEnteredAtSec > -900 ? logicalTimeSec - trackEnteredAtSec : 0;
    return {
      desiredTrackId: desiredTrackId,
      activeTrackId: activeTrackId,
      pendingTrackId: pendingTrackId,
      playing: !!(primarySlot && !primarySlot.stopped && !pausedForMute && !pausedForHidden && enabled),
      unlocked: unlocked,
      enabled: enabled,
      userVolume: userVolume,
      pausedForMute: pausedForMute,
      pausedForHidden: pausedForHidden,
      dspMode: currentDspMode,
      lpfHz: currentLpfHz,
      eventDuck: currentEventDuck,
      voiceDuck: currentVoiceDuck,
      effectiveDuck: currentEffectiveDuck,
      voiceDuckActive: voiceDuckActive,
      livelyBoostRemainingSec: livelyBoostRemainingSec,
      chainAccentRemainingSec: chainAccentRemainingSec,
      pinchHighHoldSec: pinchHighHoldSec,
      staySec: staySec,
      logicalTimeSec: logicalTimeSec,
      lookaheadActive: lookaheadTimer !== null,
      activeSlotCount: activeSlots.filter(function (s) { return !s.stopped; }).length,
      primarySlot: primarySlot
        ? {
            slotName: primarySlot.slotName,
            trackId: primarySlot.trackId,
            startCtxTime: primarySlot.startCtxTime,
            offsetSec: primarySlot.offsetSec,
            loopStartSec: primarySlot.loopStartSec,
            loopEndSec: primarySlot.loopEndSec,
            crossfadeSec: primarySlot.crossfadeSec,
            nextScheduled: primarySlot.nextScheduled
          }
        : null,
      trackStatuses: getTrackStatuses()
    };
  }

  Kaeru.Bgm = {
    startPreload: startPreload,
    decodeTrack: decodeTrack,
    syncState: syncState,
    setMoodState: syncState,
    onChain: onChain,
    setVoiceDucking: setVoiceDucking,
    resetForMatch: resetForMatch,
    onAudioUnlocked: onAudioUnlocked,
    pauseForMute: pauseForMute,
    resumeFromMute: resumeFromMute,
    onVisibilityChange: onVisibilityChange,
    setEnabled: setEnabled,
    setVolume: setVolume,
    pollLookahead: pollLookahead,
    getState: getState,
    getTrackStatuses: getTrackStatuses,
    getTransitionLog: function () { return transitionLog.slice(); },
    getLoopLog: function () { return loopLog.slice(); },
    resetLogs: function () {
      transitionLog.length = 0;
      loopLog.length = 0;
    },
    getNodesForTest: function () {
      return {
        bgmFilter: bgmFilter,
        bgmDuckGain: bgmDuckGain,
        bgmUserGain: bgmUserGain
      };
    }
  };

  // ページ起動直後に非ブロッキングで直列プリロードを開始（fetch 未実装環境では安全にスキップ）
  if (typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_BGM_PRELOAD__) {
    startPreload();
  }
})(window);
