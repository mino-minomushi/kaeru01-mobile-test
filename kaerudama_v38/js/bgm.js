(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 2トラック＋状態連動 DSP BGM コントローラ（v3.7・MUSIC_VOICE_AGY.md A-3 / A-5 / B-3 / C-4 準拠）
   * - Track A「雨上がりのおさんぽ」(assets/bgm_main.mp3・C Major・実測 99.4 BPM・32小節ループ)
   * - Track B「どきどき水たまりステップ」(assets/bgm_pinch.mp3・C Major・実測 107.7 BPM・16小節ループ)
   * - 切替条件：盤面高さ 90% 以上が 1.5秒継続（90%未満で即時破棄）、または残ライフ1 かつ高さ 80% 以上（即時評価）
   * - 1.2秒等電力クロスフェード（反転時は既存再生系統を再利用し現在ゲインから再構築）、最低滞在 6.0秒（実際の背水切替開始時刻から計測）・解除閾値 72% 以下
   * - イベントゲイン（bgmEventDuckGain）と発話ゲイン（bgmVoiceDuckGain）を独立させ、音声の開始・終了 AudioContext 時刻基準で予約
   * - 拍位相（プルプル連動）は両曲の再生開始時刻・オフセット・実測拍頭から算出し、切替中はエネルギー重み付きフェーザ補間で振幅連続性を保証
   */

  function getManifest() {
    return (
      Kaeru.BGM_MANIFEST || {
        defaultTrack: "main",
        preloadOrder: ["main", "pinch"],
        tracks: {}
      }
    );
  }

  function getMainTrackId() {
    var m = getManifest();
    return m.defaultTrack || "main";
  }

  function getPinchTrackId() {
    var m = getManifest();
    if (m.tracks && m.tracks.pinch) return "pinch";
    return getMainTrackId();
  }

  function getConfig() {
    return Kaeru.BGM_CONFIG || {};
  }

  function getBaseBgmBusGain() {
    var cfg = getConfig();
    return typeof cfg.BGM_BUS_GAIN === "number" ? cfg.BGM_BUS_GAIN : 0.38;
  }

  function getTrackCrossfadeSec() {
    var cfg = getConfig();
    return typeof cfg.TRACK_CROSSFADE_SEC === "number" ? cfg.TRACK_CROSSFADE_SEC : 1.2;
  }

  function getTrackBpm(trackId) {
    var m = getManifest();
    var t = m.tracks && trackId && m.tracks[trackId];
    if (t) {
      if (typeof t.measuredBpm === "number" && isFinite(t.measuredBpm)) return t.measuredBpm;
      if (typeof t.bpm === "number" && isFinite(t.bpm)) return t.bpm;
    }
    return (Kaeru.RULES && Kaeru.RULES.BGM_BPM) || 99.4;
  }

  function getDspPreset(key) {
    var cfg = getConfig();
    var map = cfg.DSP || {};
    if (map[key]) return map[key];
    if (key === "voice_full" || key === "voice_duck") {
      return map.voice_full || map.voice_duck || { duck: 0.60, notchFreqHz: 2600, notchGainDb: -3.5, notchQ: 1.2, attackSec: 0.035, holdSec: 0.080, releaseSec: 0.280 };
    }
    if (key === "voice_short") {
      return map.voice_short || { duck: 0.78, notchFreqHz: 2600, notchGainDb: -2.0, notchQ: 1.2, attackSec: 0.025, holdSec: 0.040, releaseSec: 0.160 };
    }
    return map.normal || { lpfHz: 18000, duck: 1.0, attackSec: 0.2, releaseSec: 0.4 };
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

  function buildEqualPowerFadeInFrom(fromGain) {
    var steps = Math.max(2, CURVE_STEPS);
    var arr = new Float32Array(steps);
    var g0 = typeof fromGain === "number" && isFinite(fromGain) ? Math.max(0.0001, Math.min(1.0, fromGain)) : 0.0001;
    var g0Sq = g0 <= 0.0002 ? 0 : g0 * g0;
    for (var i = 0; i < steps; i++) {
      var u = i / (steps - 1);
      var s = Math.sin(u * Math.PI * 0.5);
      var val = Math.sqrt(g0Sq + (1.0 - g0Sq) * s * s);
      arr[i] = Math.max(0.0001, Math.min(1.0, val));
    }
    arr[0] = g0;
    arr[steps - 1] = 1.0;
    return arr;
  }

  function buildEqualPowerFadeOutFrom(fromGain) {
    var steps = Math.max(2, CURVE_STEPS);
    var arr = new Float32Array(steps);
    var g0 = typeof fromGain === "number" && isFinite(fromGain) ? Math.max(0.0001, Math.min(1.0, fromGain)) : 1.0;
    for (var i = 0; i < steps; i++) {
      var u = i / (steps - 1);
      var val = g0 * Math.cos(u * Math.PI * 0.5);
      arr[i] = Math.max(0.0001, val);
    }
    arr[0] = g0;
    arr[steps - 1] = 0.0001;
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

  function evalTrackBusGain(trackBus, t) {
    if (!trackBus || trackBus.disconnected) return 0;
    if (trackBus.curve && trackBus.curveEnd > trackBus.curveStart) {
      return evalCurveAt(trackBus.curve, trackBus.curveStart, trackBus.curveEnd - trackBus.curveStart, t, trackBus.steadyGain);
    }
    return trackBus.steadyGain;
  }

  // トラック管理（2トラック：main / pinch）
  var trackStore = {}; // id -> { status, arrayBuffer, buffer, hasPlayedOnce }
  var preloadStarted = false;
  var preloadIndex = 0;
  var preloadInFlight = false;
  var decodeInFlight = false;

  // WebAudio グラフノード（ctx に紐づく）
  // trackBus -> bgmFilter -> bgmNotchFilter -> bgmEventDuckGain -> bgmVoiceDuckGain -> bgmUserGain -> bgmBus
  var graphCtx = null;
  var bgmFilter = null;
  var bgmNotchFilter = null;
  var bgmEventDuckGain = null;
  var bgmVoiceDuckGain = null;
  var bgmUserGain = null;

  // 再生スロット管理
  var activeSlots = [];
  var primarySlot = null;
  var nextSlotTag = "A";
  var nextTrackBusId = 1;
  var lookaheadTimer = null;

  // 再生制御・DSP 状態
  var enabled = true;
  var userVolume = 1.0;
  var pausedForMute = !!(Kaeru.Audio && typeof Kaeru.Audio.isMuted === "function" && Kaeru.Audio.isMuted());
  var pausedForHidden = false;
  var bgmBusDimmedForHidden = false;
  var unlocked = false;

  var desiredTrackId = getMainTrackId();
  var activeTrackId = null;
  var pendingTrackId = null;
  var pendingFadeSec = null;

  var logicalTimeSec = 0;
  var pinchHighHoldSec = 0;
  var pinchTrackActive = false;
  var pinchEnteredAtSec = null; // 実際に背水曲への切替を開始した logicalTimeSec（未開始時は null）
  var chainAccentRemainingSec = 0;

  // 発話ダッキング（独立 GainNode＋AudioContext 時刻予約）
  var voiceDuckManualActive = false;
  var voiceDuckTier = null; // null | "full" | "short"
  var lastVoiceDuckTier = "full";
  var voiceDuckWindow = null; // { startCtxTime, endCtxTime, holdSec, tier, duck, notchDb }

  var currentDspMode = "normal";
  var currentLpfHz = 18000;
  var currentEventDuck = 1.0;
  var currentVoiceDuck = 1.0;
  var currentVoiceNotchDb = 0.0;

  var transitionLog = [];
  var dspLog = [];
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

  function syncAudioBeatBpm(trackId) {
    var targetId = trackId || activeTrackId || desiredTrackId || getMainTrackId();
    var bpm = getTrackBpm(targetId);
    if (Kaeru.Audio && typeof Kaeru.Audio.setBpm === "function") {
      Kaeru.Audio.setBpm(bpm, logicalTimeSec);
    }
    return bpm;
  }

  function resolveCurrentVoiceDuckSnapshot() {
    var ctx = getAudioCtx();
    var now = ctx && typeof ctx.currentTime === "number" && isFinite(ctx.currentTime) ? ctx.currentTime : null;
    if (voiceDuckWindow) {
      if (now === null || now < voiceDuckWindow.endCtxTime + voiceDuckWindow.holdSec - 1e-6) {
        return {
          active: true,
          tier: voiceDuckWindow.tier,
          duck: voiceDuckWindow.duck,
          notchDb: voiceDuckWindow.notchDb
        };
      }
      voiceDuckWindow = null;
      currentVoiceDuck = 1.0;
      currentVoiceNotchDb = 0.0;
      voiceDuckTier = null;
    }
    if (voiceDuckManualActive) {
      return {
        active: true,
        tier: voiceDuckTier || "full",
        duck: currentVoiceDuck,
        notchDb: currentVoiceNotchDb
      };
    }
    return {
      active: false,
      tier: null,
      duck: 1.0,
      notchDb: 0.0
    };
  }

  function ensureGraph() {
    var ctx = getAudioCtx();
    if (!ctx) return false;
    var bgmBus = Kaeru.Audio && typeof Kaeru.Audio.getBgmBus === "function" ? Kaeru.Audio.getBgmBus() : null;
    if (!bgmBus) return false;
    if (graphCtx === ctx && bgmFilter && bgmNotchFilter && bgmEventDuckGain && bgmVoiceDuckGain && bgmUserGain) {
      return true;
    }
    try {
      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = "lowpass";
      bgmFilter.frequency.value = currentLpfHz;
      if (bgmFilter.Q) bgmFilter.Q.value = 0.707;

      var vf = getDspPreset("voice_full");
      var vSnap = resolveCurrentVoiceDuckSnapshot();
      bgmNotchFilter = ctx.createBiquadFilter();
      bgmNotchFilter.type = "peaking";
      bgmNotchFilter.frequency.value = typeof vf.notchFreqHz === "number" ? vf.notchFreqHz : 2600;
      if (bgmNotchFilter.Q) bgmNotchFilter.Q.value = typeof vf.notchQ === "number" ? vf.notchQ : 1.2;
      if (bgmNotchFilter.gain) bgmNotchFilter.gain.value = vSnap.notchDb;

      bgmEventDuckGain = ctx.createGain();
      bgmEventDuckGain.gain.value = currentEventDuck;

      bgmVoiceDuckGain = ctx.createGain();
      bgmVoiceDuckGain.gain.value = vSnap.duck;

      bgmUserGain = ctx.createGain();
      bgmUserGain.gain.value = enabled ? userVolume : 0.0001;

      bgmFilter.connect(bgmNotchFilter);
      bgmNotchFilter.connect(bgmEventDuckGain);
      bgmEventDuckGain.connect(bgmVoiceDuckGain);
      bgmVoiceDuckGain.connect(bgmUserGain);
      bgmUserGain.connect(bgmBus);
      graphCtx = ctx;
      return true;
    } catch (e) {
      graphCtx = null;
      bgmFilter = null;
      bgmNotchFilter = null;
      bgmEventDuckGain = null;
      bgmVoiceDuckGain = null;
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

  function clearTrackBusStopTimer(trackBus) {
    if (trackBus && trackBus.stopTimer !== null) {
      clearTimeout(trackBus.stopTimer);
      trackBus.stopTimer = null;
    }
  }

  function stopSlotSourceNow(slot, now) {
    slot.stopped = true;
    slot.nextScheduled = true;
    slot.loopFadeOutCurve = null;
    slot.loopFadeOutStartCtxTime = null;
    slot.loopFadeOutEndCtxTime = null;
    try {
      if (slot.loopGainNode && typeof slot.loopGainNode.disconnect === "function") {
        slot.loopGainNode.disconnect();
      }
    } catch (e1) {}
    if (!slot.sourceStopCommitted || slot.stopAtCtxTime === null || now < slot.stopAtCtxTime - 1e-6) {
      slot.sourceStopCommitted = true;
      slot.stopAtCtxTime = now;
      try {
        slot.source.stop(now);
      } catch (e2) {}
    }
  }

  function disconnectTrackBus(trackBus) {
    if (!trackBus) return;
    clearTrackBusStopTimer(trackBus);
    if (trackBus.disconnected) return;
    trackBus.disconnected = true;
    try {
      if (trackBus.inputNode && typeof trackBus.inputNode.disconnect === "function") {
        trackBus.inputNode.disconnect();
      }
    } catch (e1) {}
    try {
      if (trackBus.envNode && typeof trackBus.envNode.disconnect === "function") {
        trackBus.envNode.disconnect();
      }
    } catch (e2) {}
  }

  function cleanupExpiredSlots(nowCtxTime) {
    var busesToCheck = [];
    var i;
    for (i = activeSlots.length - 1; i >= 0; i--) {
      var s = activeSlots[i];
      var busExpired = !!(
        s.trackBus &&
        s.trackBus.fadingOut &&
        s.trackBus.fadeOutStopAt !== null &&
        nowCtxTime >= s.trackBus.fadeOutStopAt - 1e-6
      );
      if (busExpired) {
        if (busesToCheck.indexOf(s.trackBus) === -1) busesToCheck.push(s.trackBus);
        stopSlotSourceNow(s, nowCtxTime);
        activeSlots.splice(i, 1);
        continue;
      }
      var bufEndCtxTime =
        s.startCtxTime + Math.max(0, (typeof s.bufferDuration === "number" ? s.bufferDuration : s.loopEndSec + 3.0) - s.offsetSec);
      if (
        s.stopped ||
        (s.sourceStopCommitted && s.stopAtCtxTime !== null && nowCtxTime >= s.stopAtCtxTime + 0.02) ||
        nowCtxTime >= bufEndCtxTime + 0.02
      ) {
        s.stopped = true;
        try {
          if (s.loopGainNode && typeof s.loopGainNode.disconnect === "function") {
            s.loopGainNode.disconnect();
          }
        } catch (e0) {}
        activeSlots.splice(i, 1);
      }
    }
    for (i = 0; i < busesToCheck.length; i++) {
      disconnectTrackBus(busesToCheck[i]);
    }
    if (primarySlot && primarySlot.stopped) {
      primarySlot = null;
    }
  }

  function scheduleTrackBusFade(ctx, trackBus, now, duration, isFadeIn) {
    var curGain = trackBus.initialized ? evalTrackBusGain(trackBus, now) : (isFadeIn ? 0.0001 : 1.0);
    var hasActiveCurve = !!(trackBus.curve && now < trackBus.curveEnd - 1e-6);

    if (hasActiveCurve) {
      var newEnv = ctx.createGain();
      newEnv.gain.value = curGain;
      try {
        trackBus.inputNode.disconnect();
      } catch (e1) {}
      try {
        trackBus.envNode.disconnect();
      } catch (e2) {}
      trackBus.inputNode.connect(newEnv);
      newEnv.connect(bgmFilter);
      trackBus.envNode = newEnv;
    } else {
      try {
        if (typeof trackBus.envNode.gain.cancelScheduledValues === "function") {
          trackBus.envNode.gain.cancelScheduledValues(now);
        }
      } catch (e3) {}
    }

    trackBus.initialized = true;
    var dur = typeof duration === "number" && isFinite(duration) ? duration : 0;
    if (dur <= 0.005) {
      var target = isFadeIn ? 1.0 : 0.0001;
      trackBus.envNode.gain.setValueAtTime(target, now);
      trackBus.curve = null;
      trackBus.curveStart = now;
      trackBus.curveEnd = now;
      trackBus.steadyGain = target;
      return "instant";
    }

    var safeDur = Math.max(0.01, dur);
    var curve = isFadeIn ? buildEqualPowerFadeInFrom(curGain) : buildEqualPowerFadeOutFrom(curGain);
    trackBus.envNode.gain.value = curve[0];
    var mode = scheduleCustomCurve(trackBus.envNode.gain, curve, now, safeDur, curve[0], curve[curve.length - 1]);
    trackBus.curve = curve;
    trackBus.curveStart = now;
    trackBus.curveEnd = now + safeDur;
    trackBus.steadyGain = curve[curve.length - 1];
    return mode;
  }

  function createTrackBus(ctx, trackId, startCtxTime, fadeInSec) {
    var inputNode = ctx.createGain();
    inputNode.gain.value = 1.0;
    var envNode = ctx.createGain();
    envNode.gain.value = fadeInSec && fadeInSec > 0.005 ? 0.0001 : 1.0;
    inputNode.connect(envNode);
    envNode.connect(bgmFilter);

    var trackBus = {
      id: nextTrackBusId++,
      trackId: trackId,
      inputNode: inputNode,
      envNode: envNode,
      initialized: false,
      curve: null,
      curveStart: startCtxTime,
      curveEnd: startCtxTime,
      steadyGain: 1.0,
      fadeInMode: "instant",
      fadingOut: false,
      fadeOutStopAt: null,
      stopTimer: null,
      disconnected: false
    };

    trackBus.fadeInMode = scheduleTrackBusFade(ctx, trackBus, startCtxTime, fadeInSec || 0, true);
    return trackBus;
  }

  function cancelPendingSlot(slot, now) {
    slot.stopped = true;
    slot.nextScheduled = true;
    slot.loopFadeOutCurve = null;
    slot.loopFadeOutStartCtxTime = null;
    slot.loopFadeOutEndCtxTime = null;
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
    if (!slot.sourceStopCommitted || slot.stopAtCtxTime === null || now < slot.stopAtCtxTime - 1e-6) {
      slot.sourceStopCommitted = true;
      slot.stopAtCtxTime = now;
      try {
        slot.source.stop(now);
      } catch (e3) {}
    }
  }

  function scheduleBusCleanupTimer(trackBus, now) {
    clearTrackBusStopTimer(trackBus);
    if (!trackBus || !trackBus.fadingOut || trackBus.fadeOutStopAt === null) return;
    var delayMs = Math.max(10, Math.ceil((trackBus.fadeOutStopAt - now) * 1000) + 15);
    trackBus.stopTimer = setTimeout(function () {
      trackBus.stopTimer = null;
      if (!trackBus.fadingOut || trackBus.disconnected) return;
      var c = getAudioCtx();
      if (!c) return;
      if (c.currentTime >= trackBus.fadeOutStopAt - 1e-6) {
        cleanupExpiredSlots(c.currentTime);
      } else if (!pausedForHidden && c.state === "running") {
        scheduleBusCleanupTimer(trackBus, c.currentTime);
      }
    }, delayMs);
  }

  function fadeOutTrackBusAndSlots(ctx, trackBus, now, cf) {
    if (!trackBus || trackBus.disconnected) return;
    var fadeDur = Math.max(0.05, cf);
    // このトラックバスの未開始未来スロット（予約済み loop_wrap）は即時キャンセル
    for (var i = activeSlots.length - 1; i >= 0; i--) {
      var s = activeSlots[i];
      if (s.trackBus !== trackBus || s.stopped) continue;
      if (s.startCtxTime > now + 1e-6) {
        cancelPendingSlot(s, now);
        activeSlots.splice(i, 1);
      } else {
        if (s.loopFadeOutStartCtxTime !== null && s.loopFadeOutStartCtxTime > now + 1e-6) {
          try {
            if (s.loopGainNode && s.loopGainNode.gain && typeof s.loopGainNode.gain.cancelScheduledValues === "function") {
              s.loopGainNode.gain.cancelScheduledValues(now);
            }
          } catch (e0) {}
          s.loopFadeOutCurve = null;
          s.loopFadeOutStartCtxTime = null;
          s.loopFadeOutEndCtxTime = null;
        }
        s.nextScheduled = true;
      }
    }

    // バスの現在ゲインからフェードアウトを組み直す（既にフェードアウト中でも新しい cf に合わせて整合）
    scheduleTrackBusFade(ctx, trackBus, now, fadeDur, false);
    trackBus.fadingOut = true;
    trackBus.fadeOutStopAt = now + fadeDur + 0.05;
    scheduleBusCleanupTimer(trackBus, now);
  }

  function stopAllSlotsImmediately(fadeOutSec) {
    stopLookaheadTimer();
    var ctx = getAudioCtx();
    var now = ctx ? ctx.currentTime : 0;
    var fSec = typeof fadeOutSec === "number" && fadeOutSec > 0 ? fadeOutSec : 0;
    var handledBuses = [];
    for (var i = 0; i < activeSlots.length; i++) {
      var s = activeSlots[i];
      if (s.stopped) continue;
      if (fSec > 0 && ctx && s.trackBus && !s.trackBus.disconnected) {
        if (handledBuses.indexOf(s.trackBus) === -1) {
          handledBuses.push(s.trackBus);
          fadeOutTrackBusAndSlots(ctx, s.trackBus, now, fSec);
        }
        s.stopped = true;
      } else {
        if (s.trackBus && handledBuses.indexOf(s.trackBus) === -1) {
          handledBuses.push(s.trackBus);
          disconnectTrackBus(s.trackBus);
        }
        stopSlotSourceNow(s, ctx ? now : 0);
      }
    }
    if (fSec <= 0) {
      activeSlots.length = 0;
    } else {
      activeSlots.length = 0;
    }
    primarySlot = null;
    activeTrackId = null;
  }

  function computeEffectiveLoopBounds(trackDef, buffer) {
    var bufDur = buffer && typeof buffer.duration === "number" && isFinite(buffer.duration) ? buffer.duration : trackDef.durationSec || 83.2;
    var rawEnd = typeof trackDef.loopEndSec === "number" ? trackDef.loopEndSec : bufDur - 2.5;
    var loopEndSec = Math.min(rawEnd, Math.max(0.5, bufDur - 0.05));
    var rawCf = typeof trackDef.crossfadeSec === "number" && trackDef.crossfadeSec > 0 ? trackDef.crossfadeSec : 2.41;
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
    var safeOffset = Math.max(0, Math.min(offsetSec || 0, Math.max(0, bounds.loopEndSec - 0.15)));

    try {
      var source = ctx.createBufferSource();
      source.buffer = entry.buffer;
      source.loop = false;

      var isLoopWrap = reason === "loop_wrap" && !!existingTrackBus;
      var trackBus = isLoopWrap ? existingTrackBus : createTrackBus(ctx, trackId, startCtxTime, fadeInSec);
      var loopGainNode = ctx.createGain();
      source.connect(loopGainNode);
      loopGainNode.connect(trackBus.inputNode);

      var curveMode = isLoopWrap ? "instant" : trackBus.fadeInMode;
      var loopFadeInCurve = null;
      var loopFadeInStart = startCtxTime;
      var loopFadeInEnd = startCtxTime;
      if (isLoopWrap && fadeInSec && fadeInSec > 0.005) {
        var safeLoopInDur = Math.max(0.01, fadeInSec);
        loopFadeInCurve = buildPowerCurve(true, trim);
        loopFadeInStart = startCtxTime;
        loopFadeInEnd = startCtxTime + safeLoopInDur;
        loopGainNode.gain.value = 0.0001;
        curveMode = scheduleCustomCurve(loopGainNode.gain, loopFadeInCurve, startCtxTime, safeLoopInDur, 0.0001, trim);
      } else {
        loopGainNode.gain.setValueAtTime(trim, startCtxTime);
      }

      source.start(startCtxTime, safeOffset);

      var slotTag = nextSlotTag;
      nextSlotTag = nextSlotTag === "A" ? "B" : "A";
      var bufDur =
        entry.buffer && typeof entry.buffer.duration === "number" && isFinite(entry.buffer.duration)
          ? entry.buffer.duration
          : trackDef.durationSec || 83.2;

      var slot = {
        slotName: slotTag,
        trackId: trackId,
        source: source,
        loopGainNode: loopGainNode,
        gainNode: loopGainNode,
        trackBus: trackBus,
        startCtxTime: startCtxTime,
        offsetSec: safeOffset,
        bufferDuration: bufDur,
        loopStartSec: bounds.loopStartSec,
        loopEndSec: bounds.loopEndSec,
        crossfadeSec: bounds.crossfadeSec,
        gainTrim: trim,
        loopFadeInCurve: loopFadeInCurve,
        loopFadeInStart: loopFadeInStart,
        loopFadeInEnd: loopFadeInEnd,
        loopFadeOutCurve: null,
        loopFadeOutStartCtxTime: null,
        loopFadeOutEndCtxTime: null,
        nextScheduled: false,
        stopAtCtxTime: null,
        sourceStopCommitted: false,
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

  function isSlotSoundingAt(slot, t) {
    if (!slot || slot.stopped || !slot.trackBus || slot.trackBus.disconnected) return false;
    if (slot.trackBus.fadingOut && slot.trackBus.fadeOutStopAt !== null && t >= slot.trackBus.fadeOutStopAt - 1e-6) {
      return false;
    }
    if (slot.startCtxTime > t + 1e-6) return false;
    var bufDur = typeof slot.bufferDuration === "number" ? slot.bufferDuration : slot.loopEndSec + 3.0;
    var pos = slot.offsetSec + (t - slot.startCtxTime);
    if (pos >= bufDur - 0.005) return false;
    if (slot.sourceStopCommitted && slot.stopAtCtxTime !== null && t >= slot.stopAtCtxTime - 0.005) return false;
    return true;
  }

  function findReusableSlotForTrack(trackId, now) {
    // 発音中のスロットを持つ同一トラック系統（trackBus）を探し、ループ後続を含めて最新スロットを引き継ぐ
    var bestSounding = null;
    for (var i = 0; i < activeSlots.length; i++) {
      var s = activeSlots[i];
      if (s.trackId !== trackId) continue;
      if (!isSlotSoundingAt(s, now)) continue;
      if (!bestSounding || s.startCtxTime > bestSounding.startCtxTime) {
        bestSounding = s;
      }
    }
    if (!bestSounding) return null;

    var bus = bestSounding.trackBus;
    var tailSlot = bestSounding;
    for (var j = 0; j < activeSlots.length; j++) {
      var cand = activeSlots[j];
      if (cand.stopped || cand.trackBus !== bus) continue;
      if (cand.sourceStopCommitted && cand.stopAtCtxTime !== null && now >= cand.stopAtCtxTime - 0.005) continue;
      if (cand.startCtxTime > tailSlot.startCtxTime) {
        tailSlot = cand;
      }
    }
    return tailSlot;
  }

  function hasLiveLoopSuccessor(slot) {
    for (var i = 0; i < activeSlots.length; i++) {
      var other = activeSlots[i];
      if (other !== slot && !other.stopped && other.trackBus === slot.trackBus && other.startCtxTime > slot.startCtxTime) {
        return true;
      }
    }
    return false;
  }

  function markPinchActuallyStartedIfNeeded(targetId) {
    if (pinchTrackActive && targetId === getPinchTrackId() && pinchEnteredAtSec === null) {
      pinchEnteredAtSec = logicalTimeSec;
    }
  }

  function startTrack(trackId, fadeSec, reason, opts) {
    opts = opts || {};
    var manifest = getManifest();
    var mainId = getMainTrackId();
    var targetId = trackId && manifest.tracks && manifest.tracks[trackId] ? trackId : mainId;
    if (!opts.keepDesired) {
      desiredTrackId = targetId;
    }
    var trackDef = manifest.tracks && manifest.tracks[targetId];
    if (!trackDef) return false;
    initTrackStore();
    var entry = trackStore[targetId];
    if (!entry || entry.status !== "ready" || !entry.buffer) {
      pendingTrackId = targetId;
      pendingFadeSec = fadeSec;
      // 目的トラック未準備時は再生中トラックを止めずに待機（無音回避）
      if (!activeTrackId && targetId !== mainId && trackStore[mainId] && trackStore[mainId].status === "ready" && isAudioAudible()) {
        startTrack(mainId, getFadeSec("openingUnlock", 0.45), "fallback_main", { keepDesired: true });
      }
      return false;
    }
    if (!isAudioAudible()) {
      pendingTrackId = targetId;
      pendingFadeSec = fadeSec;
      return false;
    }
    if (!ensureGraph()) {
      pendingTrackId = targetId;
      pendingFadeSec = fadeSec;
      return false;
    }

    var ctx = getAudioCtx();
    var now = ctx.currentTime;
    cleanupExpiredSlots(now);

    if (activeTrackId === targetId && primarySlot && !primarySlot.stopped) {
      if (targetId === desiredTrackId) {
        pendingTrackId = null;
        pendingFadeSec = null;
      }
      markPinchActuallyStartedIfNeeded(targetId);
      syncAudioBeatBpm(targetId);
      scheduleLookaheadTimer();
      return true;
    }

    var isSwitch = !!(activeTrackId && activeTrackId !== targetId && primarySlot && !primarySlot.stopped);
    var defaultCf = isSwitch ? getTrackCrossfadeSec() : getFadeSec("openingUnlock", 0.45);
    var cf = typeof fadeSec === "number" && fadeSec >= 0 ? fadeSec : defaultCf;
    var prevTrack = activeTrackId;

    // 反転時は既存の再生系統を再利用し、現在ゲインからフェードを組み直す（同一曲の二重再生防止）
    var reusable = findReusableSlotForTrack(targetId, now);
    if (reusable) {
      var reuseBus = reusable.trackBus;
      clearTrackBusStopTimer(reuseBus);
      reuseBus.fadingOut = false;
      reuseBus.fadeOutStopAt = null;
      var resumeMode = scheduleTrackBusFade(ctx, reuseBus, now, Math.max(0.05, cf), true);

      // 他のトラックバスのみフェードアウト
      var fadedOtherBuses = [];
      for (var j = 0; j < activeSlots.length; j++) {
        var sOther = activeSlots[j];
        if (sOther.stopped || sOther.trackBus === reuseBus) continue;
        if (sOther.trackBus && fadedOtherBuses.indexOf(sOther.trackBus) === -1) {
          fadedOtherBuses.push(sOther.trackBus);
          fadeOutTrackBusAndSlots(ctx, sOther.trackBus, now, cf);
        }
      }

      if (!hasLiveLoopSuccessor(reusable)) {
        reusable.nextScheduled = false;
      }

      primarySlot = reusable;
      activeTrackId = targetId;
      if (targetId === desiredTrackId) {
        pendingTrackId = null;
        pendingFadeSec = null;
      }
      markPinchActuallyStartedIfNeeded(targetId);
      syncAudioBeatBpm(targetId);

      transitionLog.push({
        t: logicalTimeSec,
        from: prevTrack,
        to: targetId,
        fadeSec: cf,
        offsetSec: reusable.offsetSec,
        reason: reason || (isSwitch ? "track_switch" : "start"),
        curveMode: resumeMode,
        reused: true
      });
      if (transitionLog.length > 64) transitionLog.shift();

      // 再利用スロットが既にループ折り返し位置に近い場合は即時予約
      pollLookahead();
      scheduleLookaheadTimer();
      return true;
    }

    // 新規トラック系統を起動：既存の全トラックバスをフェードアウト
    var fadedBuses = [];
    for (var i = 0; i < activeSlots.length; i++) {
      var s = activeSlots[i];
      if (s.stopped || !s.trackBus) continue;
      if (fadedBuses.indexOf(s.trackBus) === -1) {
        fadedBuses.push(s.trackBus);
        fadeOutTrackBusAndSlots(ctx, s.trackBus, now, cf);
      }
    }

    var startOffset = entry.hasPlayedOnce
      ? (typeof trackDef.loopStartSec === "number" ? trackDef.loopStartSec : 0)
      : (typeof trackDef.introSec === "number" ? trackDef.introSec : 0);

    var newSlot = spawnSlot(targetId, now, startOffset, Math.max(0.05, cf), reason || (isSwitch ? "track_switch" : "start"), null);
    if (!newSlot) return false;

    primarySlot = newSlot;
    activeTrackId = targetId;
    if (targetId === desiredTrackId) {
      pendingTrackId = null;
      pendingFadeSec = null;
    }

    markPinchActuallyStartedIfNeeded(targetId);
    syncAudioBeatBpm(targetId);

    transitionLog.push({
      t: logicalTimeSec,
      from: prevTrack,
      to: targetId,
      fadeSec: cf,
      offsetSec: newSlot.offsetSec,
      reason: reason || (isSwitch ? "track_switch" : "start"),
      curveMode: newSlot.curveMode,
      reused: false
    });
    if (transitionLog.length > 64) transitionLog.shift();

    scheduleLookaheadTimer();
    return true;
  }

  function evalSlotLoopGain(slot, t) {
    if (!slot || slot.stopped) return 0;
    if (t < slot.startCtxTime - 1e-9) return 0;
    var bufDur = typeof slot.bufferDuration === "number" ? slot.bufferDuration : slot.loopEndSec + 3.0;
    if (slot.offsetSec + (t - slot.startCtxTime) >= bufDur - 1e-9) return 0;
    if (slot.sourceStopCommitted && slot.stopAtCtxTime !== null && t >= slot.stopAtCtxTime - 1e-9) return 0;
    var g = typeof slot.gainTrim === "number" ? slot.gainTrim : 1.0;
    if (slot.loopFadeInCurve && slot.loopFadeInEnd > slot.loopFadeInStart && t < slot.loopFadeInEnd) {
      g = evalCurveAt(slot.loopFadeInCurve, slot.loopFadeInStart, slot.loopFadeInEnd - slot.loopFadeInStart, t, g);
    }
    if (
      slot.loopFadeOutCurve &&
      slot.loopFadeOutStartCtxTime !== null &&
      slot.loopFadeOutEndCtxTime > slot.loopFadeOutStartCtxTime &&
      t >= slot.loopFadeOutStartCtxTime
    ) {
      g = evalCurveAt(
        slot.loopFadeOutCurve,
        slot.loopFadeOutStartCtxTime,
        slot.loopFadeOutEndCtxTime - slot.loopFadeOutStartCtxTime,
        t,
        0.0001
      );
    }
    return Math.max(0, g);
  }

  function evalSlotEffectiveGain(slot, t) {
    if (!slot || slot.stopped || !slot.trackBus || slot.trackBus.disconnected) return 0;
    if (slot.trackBus.fadingOut && slot.trackBus.fadeOutStopAt !== null && t >= slot.trackBus.fadeOutStopAt - 1e-9) {
      return 0;
    }
    return evalTrackBusGain(slot.trackBus, t) * evalSlotLoopGain(slot, t);
  }

  function scheduleSlotLoopFadeOut(ctx, slot, now, tSwap, cf) {
    var hasOverlapCurve =
      !!(slot.loopFadeInCurve && tSwap < slot.loopFadeInEnd - 1e-6) ||
      !!(slot.loopFadeOutCurve && slot.loopFadeOutStartCtxTime !== null && slot.loopFadeOutStartCtxTime <= now + 1e-6 && now < slot.loopFadeOutEndCtxTime - 1e-6);

    var startGain = evalSlotLoopGain(slot, tSwap);
    if (startGain <= 0.0002) startGain = slot.gainTrim;

    if (hasOverlapCurve) {
      var newLoopGain = ctx.createGain();
      newLoopGain.gain.value = evalSlotLoopGain(slot, now);
      try { slot.source.disconnect(); } catch (e1) {}
      try { slot.loopGainNode.disconnect(); } catch (e2) {}
      slot.source.connect(newLoopGain);
      newLoopGain.connect(slot.trackBus.inputNode);
      slot.loopGainNode = newLoopGain;
      slot.gainNode = newLoopGain;
      slot.loopFadeInCurve = null;
    } else {
      try {
        if (slot.loopGainNode && slot.loopGainNode.gain && typeof slot.loopGainNode.gain.cancelScheduledValues === "function") {
          slot.loopGainNode.gain.cancelScheduledValues(now);
        }
      } catch (e3) {}
    }

    var safeDur = Math.max(0.01, cf);
    var outCurve = buildPowerCurve(false, startGain);
    var fadeOutMode = scheduleCustomCurve(slot.loopGainNode.gain, outCurve, tSwap, safeDur, startGain, 0.0001);
    slot.loopFadeOutCurve = outCurve;
    slot.loopFadeOutStartCtxTime = tSwap;
    slot.loopFadeOutEndCtxTime = tSwap + safeDur;
    return fadeOutMode;
  }

  function pollLookahead() {
    var ctx = getAudioCtx();
    if (ctx) {
      cleanupExpiredSlots(ctx.currentTime);
    }
    if (!primarySlot || primarySlot.stopped || primarySlot.nextScheduled) return false;
    if (!isAudioAudible() || !ctx) return false;

    var now = ctx.currentTime;
    var slot = primarySlot;
    var logicalPos = slot.offsetSec + (now - slot.startCtxTime);
    var swapPos = slot.loopEndSec - slot.crossfadeSec;
    var margin = typeof getConfig().LOOKAHEAD_MARGIN_SEC === "number" ? getConfig().LOOKAHEAD_MARGIN_SEC : 0.5;

    if (logicalPos < swapPos - margin) return false;

    var bufDur = typeof slot.bufferDuration === "number" ? slot.bufferDuration : slot.loopEndSec + 3.0;
    var bufEndCtxTime = slot.startCtxTime + Math.max(0, bufDur - slot.offsetSec);
    var nominalSwapTime = slot.startCtxTime + (swapPos - slot.offsetSec);
    var tSwap = Math.max(now + 0.01, nominalSwapTime);
    if (tSwap > bufEndCtxTime - 0.03) {
      tSwap = Math.max(now, bufEndCtxTime - 0.03);
    }
    var lateBy = Math.max(0, tSwap - nominalSwapTime);
    var maxCfByBuf = Math.max(0.01, bufEndCtxTime - tSwap - 0.02);
    var cf = Math.min(slot.crossfadeSec, maxCfByBuf);
    var nextOffset = slot.loopStartSec + lateBy;
    if (nextOffset >= slot.loopEndSec - slot.crossfadeSec - 0.1) {
      nextOffset = slot.loopStartSec;
    }

    var fadeOutMode = scheduleSlotLoopFadeOut(ctx, slot, now, tSwap, cf);
    slot.nextScheduled = true;
    var desiredStopAt = Math.min(bufEndCtxTime, tSwap + cf + 0.05);
    slot.sourceStopCommitted = true;
    slot.stopAtCtxTime = desiredStopAt;
    try {
      slot.source.stop(desiredStopAt);
    } catch (e) {}

    var nextSlot = spawnSlot(slot.trackId, tSwap, nextOffset, cf, "loop_wrap", slot.trackBus);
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
  // 実音源の再生開始時刻・オフセット・実測拍頭ベースの拍位相計算（切替・ループ重なり中も演出周期ごとに連続補間）
  // =========================================================================
  function computeSlotBeatInfo(slot, t, effGain) {
    var manifest = getManifest();
    var trackDef = manifest.tracks && manifest.tracks[slot.trackId];
    var audioPos = slot.offsetSec + (t - slot.startCtxTime);
    var beatOriginSec =
      trackDef && typeof trackDef.beatOriginSec === "number" && isFinite(trackDef.beatOriginSec)
        ? trackDef.beatOriginSec
        : slot.loopStartSec;
    var loopBars = trackDef && typeof trackDef.loopBars === "number" && trackDef.loopBars > 0 ? trackDef.loopBars : 0;
    var beatPeriodSec =
      loopBars > 0 && slot.loopEndSec > slot.loopStartSec
        ? (slot.loopEndSec - slot.loopStartSec) / (loopBars * 4)
        : 60 / getTrackBpm(slot.trackId);
    var rawBeats = (audioPos - beatOriginSec) / beatPeriodSec;
    var beatIndex = Math.floor(rawBeats);
    var beatPhase = rawBeats - beatIndex;
    if (beatPhase < 0) beatPhase += 1;
    if (beatPhase >= 1) beatPhase -= 1;
    return {
      trackId: slot.trackId,
      startCtxTime: slot.startCtxTime,
      bpm: getTrackBpm(slot.trackId),
      beatPeriodSec: beatPeriodSec,
      beatOriginSec: beatOriginSec,
      audioPos: audioPos,
      rawBeats: rawBeats,
      beatIndex: beatIndex,
      beatPhase: beatPhase,
      gain: typeof effGain === "number" ? effGain : evalSlotEffectiveGain(slot, t)
    };
  }

  function getBeatStateAt(ctxTime) {
    var ctx = getAudioCtx();
    if (!ctx || !enabled || pausedForMute || pausedForHidden) return null;
    var t = typeof ctxTime === "number" && isFinite(ctxTime) ? ctxTime : ctx.currentTime;
    cleanupExpiredSlots(ctx.currentTime);

    // 曲切替・ループ重なり中のすべての発音中ソースを、実ゲイン（トラックバス×ループフェード）付きで収集
    var contributors = [];
    var powerSum = 0;
    for (var i = 0; i < activeSlots.length; i++) {
      var s = activeSlots[i];
      if (s.stopped || !s.trackBus || s.trackBus.disconnected) continue;
      var effGain = evalSlotEffectiveGain(s, t);
      if (effGain <= 1e-5) continue;
      var info = computeSlotBeatInfo(s, t, effGain);
      contributors.push(info);
      powerSum += effGain * effGain;
    }
    if (contributors.length === 0 || powerSum <= 1e-10) return null;

    var primary = contributors[0];
    for (var p = 1; p < contributors.length; p++) {
      var cand = contributors[p];
      if (cand.gain > primary.gain + 1e-6) {
        primary = cand;
      } else if (Math.abs(cand.gain - primary.gain) <= 1e-6) {
        if (cand.trackId === activeTrackId && primary.trackId !== activeTrackId) {
          primary = cand;
        } else if (cand.startCtxTime > primary.startCtxTime) {
          primary = cand;
        }
      }
    }

    if (contributors.length === 1) {
      return {
        bpm: primary.bpm,
        beatPeriodSec: primary.beatPeriodSec,
        beatTimeSec: primary.audioPos - primary.beatOriginSec,
        beatIndex: primary.beatIndex,
        beatPhase: primary.beatPhase,
        beatAmp: 1.0,
        beatSwayNorm: Math.sin(primary.rawBeats * Math.PI),
        beatPulse: Math.sin(primary.beatPhase * Math.PI),
        crossfading: false,
        trackId: primary.trackId,
        trackAudioPosSec: primary.audioPos,
        source: "audio"
      };
    }

    // クロスフェード／ループ重なり中：各ソースの演出周期ごとの揺れをエネルギー重み（g^2）で補間
    var x1 = 0;
    var y1 = 0;
    var swayNorm = 0;
    var pulse = 0;
    for (var c = 0; c < contributors.length; c++) {
      var ci = contributors[c];
      var w = (ci.gain * ci.gain) / powerSum;
      var theta1 = ci.beatPhase * Math.PI * 2;
      x1 += w * Math.cos(theta1);
      y1 += w * Math.sin(theta1);
      swayNorm += w * Math.sin(ci.rawBeats * Math.PI);
      pulse += w * Math.sin(ci.beatPhase * Math.PI);
    }
    var amp = Math.sqrt(x1 * x1 + y1 * y1);
    var blendedPhase = primary.beatPhase;
    if (amp > 1e-6) {
      var ang = Math.atan2(y1, x1);
      blendedPhase = ((ang / (Math.PI * 2)) % 1 + 1) % 1;
    }

    return {
      bpm: primary.bpm,
      beatPeriodSec: primary.beatPeriodSec,
      beatTimeSec: primary.audioPos - primary.beatOriginSec,
      beatIndex: primary.beatIndex,
      beatPhase: blendedPhase,
      beatAmp: Math.max(0, Math.min(1, amp)),
      beatSwayNorm: swayNorm,
      beatPulse: pulse,
      crossfading: true,
      trackId: primary.trackId,
      trackAudioPosSec: primary.audioPos,
      source: "audio"
    };
  }

  // =========================================================================
  // 非ブロッキングプリロード & デコード（2トラック逐次）
  // =========================================================================
  function onTrackDecoded(trackId, audioBuffer) {
    var entry = trackStore[trackId];
    if (!entry) return;
    entry.buffer = audioBuffer;
    entry.arrayBuffer = null;
    entry.status = "ready";

    if (isAudioAudible()) {
      if (trackId === desiredTrackId) {
        var fade =
          pendingFadeSec !== null
            ? pendingFadeSec
            : activeTrackId && activeTrackId !== trackId
            ? getTrackCrossfadeSec()
            : getFadeSec("openingUnlock", 0.45);
        startTrack(trackId, fade, "decode_ready");
      } else if (!activeTrackId && trackId === getMainTrackId()) {
        startTrack(trackId, getFadeSec("openingUnlock", 0.45), "decode_ready_fallback", { keepDesired: true });
      }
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
  // DSP（イベントゲインと発話ゲインを独立化・AudioContext 時刻予約）
  // =========================================================================
  function applyEventDsp(lpfHz, eventDuck, modeName, opts) {
    opts = opts || {};
    var prevMode = currentDspMode;
    var prevPreset = getDspPreset(prevMode);
    var nextMode = modeName || currentDspMode;
    var nextPreset = getDspPreset(nextMode);
    var prevLpf = currentLpfHz;
    var prevEventDuck = currentEventDuck;

    currentDspMode = nextMode;
    currentLpfHz = lpfHz;
    currentEventDuck = eventDuck;

    var vSnap = resolveCurrentVoiceDuckSnapshot();
    var effDuck = currentEventDuck * vSnap.duck;

    if (nextMode !== prevMode) {
      dspLog.push({
        t: logicalTimeSec,
        from: prevMode,
        to: nextMode,
        lpfHz: lpfHz,
        eventDuck: eventDuck,
        effectiveDuck: effDuck,
        voiceNotchDb: vSnap.notchDb
      });
      if (dspLog.length > 64) dspLog.shift();
    }

    var lpfChanged = Math.abs(lpfHz - prevLpf) > 1e-6;
    var eventDuckChanged = Math.abs(eventDuck - prevEventDuck) > 1e-6;
    if (!lpfChanged && !eventDuckChanged) return;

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

      if (eventDuckChanged && bgmEventDuckGain && bgmEventDuckGain.gain) {
        var duckTime;
        if (typeof opts.overrideSec === "number") {
          duckTime = opts.overrideSec;
        } else if (eventDuck < prevEventDuck) {
          duckTime = typeof nextPreset.attackSec === "number" ? nextPreset.attackSec : 0.1;
        } else {
          duckTime = typeof prevPreset.releaseSec === "number" ? prevPreset.releaseSec : 0.4;
        }
        if (typeof bgmEventDuckGain.gain.cancelScheduledValues === "function") {
          bgmEventDuckGain.gain.cancelScheduledValues(now);
        }
        if (typeof bgmEventDuckGain.gain.setTargetAtTime === "function") {
          bgmEventDuckGain.gain.setTargetAtTime(eventDuck, now, Math.max(0.005, duckTime * tcRatio));
        } else {
          bgmEventDuckGain.gain.value = eventDuck;
        }
      }
    } catch (e) {}
  }

  function scheduleVoiceDucking(startCtxTime, endCtxTime, layer) {
    var nextTier = layer === "short" ? "short" : "full";
    var voiceCfg = getDspPreset(nextTier === "short" ? "voice_short" : "voice_full");
    var vDuck = typeof voiceCfg.duck === "number" ? voiceCfg.duck : (nextTier === "short" ? 0.78 : 0.60);
    var vNotchDb = typeof voiceCfg.notchGainDb === "number" ? voiceCfg.notchGainDb : (nextTier === "short" ? -2.0 : -3.5);
    var notchFreq = typeof voiceCfg.notchFreqHz === "number" ? voiceCfg.notchFreqHz : 2600;
    var notchQ = typeof voiceCfg.notchQ === "number" ? voiceCfg.notchQ : 1.2;
    var atkSec = typeof voiceCfg.attackSec === "number" ? voiceCfg.attackSec : (nextTier === "short" ? 0.025 : 0.035);
    var holdSec = typeof voiceCfg.holdSec === "number" ? voiceCfg.holdSec : (nextTier === "short" ? 0.040 : 0.080);
    var relSec = typeof voiceCfg.releaseSec === "number" ? voiceCfg.releaseSec : (nextTier === "short" ? 0.160 : 0.280);

    var ctx = getAudioCtx();
    var now = ctx ? ctx.currentTime : 0;
    var tStart = typeof startCtxTime === "number" && isFinite(startCtxTime) ? Math.max(now, startCtxTime) : now;
    var tEnd = typeof endCtxTime === "number" && isFinite(endCtxTime) ? Math.max(tStart, endCtxTime) : tStart;

    voiceDuckManualActive = false;
    voiceDuckTier = nextTier;
    lastVoiceDuckTier = nextTier;
    currentVoiceDuck = vDuck;
    currentVoiceNotchDb = vNotchDb;
    voiceDuckWindow = {
      startCtxTime: tStart,
      endCtxTime: tEnd,
      holdSec: holdSec,
      tier: nextTier,
      duck: vDuck,
      notchDb: vNotchDb
    };

    if (!ensureGraph()) return false;
    var tcRatio = typeof getConfig().DSP_TIME_CONSTANT_RATIO === "number" ? getConfig().DSP_TIME_CONSTANT_RATIO : 0.35;
    var atkTc = Math.max(0.005, atkSec * tcRatio);
    var relTc = Math.max(0.005, relSec * tcRatio);
    var relStart = tEnd + holdSec;

    try {
      if (bgmVoiceDuckGain && bgmVoiceDuckGain.gain) {
        if (typeof bgmVoiceDuckGain.gain.cancelScheduledValues === "function") {
          bgmVoiceDuckGain.gain.cancelScheduledValues(now);
        }
        if (typeof bgmVoiceDuckGain.gain.setTargetAtTime === "function") {
          bgmVoiceDuckGain.gain.setTargetAtTime(vDuck, tStart, atkTc);
          bgmVoiceDuckGain.gain.setTargetAtTime(1.0, relStart, relTc);
        } else {
          bgmVoiceDuckGain.gain.value = vDuck;
        }
      }
      if (bgmNotchFilter && bgmNotchFilter.gain) {
        if (bgmNotchFilter.frequency) bgmNotchFilter.frequency.value = notchFreq;
        if (bgmNotchFilter.Q) bgmNotchFilter.Q.value = notchQ;
        if (typeof bgmNotchFilter.gain.cancelScheduledValues === "function") {
          bgmNotchFilter.gain.cancelScheduledValues(now);
        }
        if (typeof bgmNotchFilter.gain.setTargetAtTime === "function") {
          bgmNotchFilter.gain.setTargetAtTime(vNotchDb, tStart, atkTc);
          bgmNotchFilter.gain.setTargetAtTime(0.0, relStart, relTc);
        } else {
          bgmNotchFilter.gain.value = vNotchDb;
        }
      }
    } catch (e) {}
    return true;
  }

  function cancelVoiceDucking(atCtxTime, opts) {
    opts = opts || {};
    var immediate = !!opts.immediate;
    var tier = voiceDuckTier || lastVoiceDuckTier || "full";
    var voiceCfg = getDspPreset(tier === "short" ? "voice_short" : "voice_full");
    var holdSec = immediate ? 0 : (typeof voiceCfg.holdSec === "number" ? voiceCfg.holdSec : 0);
    var relSec = typeof voiceCfg.releaseSec === "number" ? voiceCfg.releaseSec : (tier === "short" ? 0.160 : 0.280);

    var hadDuck = !!(voiceDuckManualActive || voiceDuckWindow || Math.abs(currentVoiceDuck - 1.0) > 1e-6 || Math.abs(currentVoiceNotchDb) > 1e-6);
    voiceDuckManualActive = false;
    voiceDuckWindow = null;
    voiceDuckTier = null;
    currentVoiceDuck = 1.0;
    currentVoiceNotchDb = 0.0;

    if (!hadDuck && !opts.force) return;
    if (!ensureGraph()) return;
    var ctx = getAudioCtx();
    var now = typeof atCtxTime === "number" && isFinite(atCtxTime) ? atCtxTime : ctx.currentTime;
    var tcRatio = typeof getConfig().DSP_TIME_CONSTANT_RATIO === "number" ? getConfig().DSP_TIME_CONSTANT_RATIO : 0.35;
    var relTc = Math.max(0.005, relSec * tcRatio);
    var relStart = now + holdSec;

    try {
      if (bgmVoiceDuckGain && bgmVoiceDuckGain.gain) {
        if (typeof bgmVoiceDuckGain.gain.cancelScheduledValues === "function") {
          bgmVoiceDuckGain.gain.cancelScheduledValues(now);
        }
        if (typeof bgmVoiceDuckGain.gain.setTargetAtTime === "function") {
          bgmVoiceDuckGain.gain.setTargetAtTime(1.0, relStart, relTc);
        } else {
          bgmVoiceDuckGain.gain.value = 1.0;
        }
      }
      if (bgmNotchFilter && bgmNotchFilter.gain) {
        if (typeof bgmNotchFilter.gain.cancelScheduledValues === "function") {
          bgmNotchFilter.gain.cancelScheduledValues(now);
        }
        if (typeof bgmNotchFilter.gain.setTargetAtTime === "function") {
          bgmNotchFilter.gain.setTargetAtTime(0.0, relStart, relTc);
        } else {
          bgmNotchFilter.gain.value = 0.0;
        }
      }
    } catch (e) {}
  }

  function setVoiceDucking(active, layerOrOpts) {
    var next = !!active;
    var immediateRelease = !!(layerOrOpts && typeof layerOrOpts === "object" && layerOrOpts.immediate);
    if (!next) {
      cancelVoiceDucking(undefined, { immediate: immediateRelease });
      return;
    }

    var rawLayer =
      typeof layerOrOpts === "string"
        ? layerOrOpts
        : layerOrOpts && typeof layerOrOpts === "object" && typeof layerOrOpts.layer === "string"
        ? layerOrOpts.layer
        : "full";
    var nextTier = rawLayer === "short" ? "short" : "full";
    if (voiceDuckManualActive && !voiceDuckWindow && voiceDuckTier === nextTier) return;

    var voiceCfg = getDspPreset(nextTier === "short" ? "voice_short" : "voice_full");
    var vDuck = typeof voiceCfg.duck === "number" ? voiceCfg.duck : (nextTier === "short" ? 0.78 : 0.60);
    var vNotchDb = typeof voiceCfg.notchGainDb === "number" ? voiceCfg.notchGainDb : (nextTier === "short" ? -2.0 : -3.5);
    var notchFreq = typeof voiceCfg.notchFreqHz === "number" ? voiceCfg.notchFreqHz : 2600;
    var notchQ = typeof voiceCfg.notchQ === "number" ? voiceCfg.notchQ : 1.2;
    var atkSec = typeof voiceCfg.attackSec === "number" ? voiceCfg.attackSec : (nextTier === "short" ? 0.025 : 0.035);

    voiceDuckManualActive = true;
    voiceDuckWindow = null;
    voiceDuckTier = nextTier;
    lastVoiceDuckTier = nextTier;
    currentVoiceDuck = vDuck;
    currentVoiceNotchDb = vNotchDb;

    if (!ensureGraph()) return;
    var ctx = getAudioCtx();
    var now = ctx.currentTime;
    var tcRatio = typeof getConfig().DSP_TIME_CONSTANT_RATIO === "number" ? getConfig().DSP_TIME_CONSTANT_RATIO : 0.35;
    var atkTc = Math.max(0.005, atkSec * tcRatio);

    try {
      if (bgmVoiceDuckGain && bgmVoiceDuckGain.gain) {
        if (typeof bgmVoiceDuckGain.gain.cancelScheduledValues === "function") {
          bgmVoiceDuckGain.gain.cancelScheduledValues(now);
        }
        if (typeof bgmVoiceDuckGain.gain.setTargetAtTime === "function") {
          bgmVoiceDuckGain.gain.setTargetAtTime(vDuck, now, atkTc);
        } else {
          bgmVoiceDuckGain.gain.value = vDuck;
        }
      }
      if (bgmNotchFilter && bgmNotchFilter.gain) {
        if (bgmNotchFilter.frequency) bgmNotchFilter.frequency.value = notchFreq;
        if (bgmNotchFilter.Q) bgmNotchFilter.Q.value = notchQ;
        if (typeof bgmNotchFilter.gain.cancelScheduledValues === "function") {
          bgmNotchFilter.gain.cancelScheduledValues(now);
        }
        if (typeof bgmNotchFilter.gain.setTargetAtTime === "function") {
          bgmNotchFilter.gain.setTargetAtTime(vNotchDb, now, atkTc);
        } else {
          bgmNotchFilter.gain.value = vNotchDb;
        }
      }
    } catch (e) {}
  }

  // =========================================================================
  // ゲーム状態 → 2トラック切替（通常 ↔ 背水）＋ DSP 状態評価
  // =========================================================================
  function evaluatePinchState(snap, dt) {
    var cfg = getConfig();
    var phase = snap.phase || "playing";
    var heightRatio = typeof snap.heightRatio === "number" && isFinite(snap.heightRatio) ? snap.heightRatio : 0;
    var lives = typeof snap.lives === "number" && isFinite(snap.lives) ? snap.lives : 3;
    var spillBreatherActive = !!snap.spillBreatherActive;

    if (dt > 0 && chainAccentRemainingSec > 0) {
      chainAccentRemainingSec = Math.max(0, chainAccentRemainingSec - dt);
    }

    if (phase !== "playing") {
      pinchHighHoldSec = 0;
      pinchTrackActive = false;
      pinchEnteredAtSec = null;
      return;
    }

    var pinchHighRatio = typeof cfg.PINCH_HIGH_RATIO === "number" ? cfg.PINCH_HIGH_RATIO : 0.90;
    var pinchHoldReq = typeof cfg.PINCH_HIGH_HOLD_SEC === "number" ? cfg.PINCH_HIGH_HOLD_SEC : 1.5;
    var pinchLastLifeRatio = typeof cfg.PINCH_LAST_LIFE_RATIO === "number" ? cfg.PINCH_LAST_LIFE_RATIO : 0.80;
    var pinchReliefRatio = typeof cfg.PINCH_RELIEF_RATIO === "number" ? cfg.PINCH_RELIEF_RATIO : 0.72;
    var pinchMinStay =
      typeof cfg.PINCH_MIN_STAY_SEC === "number"
        ? cfg.PINCH_MIN_STAY_SEC
        : typeof cfg.MIN_STAY_SEC === "number"
          ? cfg.MIN_STAY_SEC
          : 6.0;

    // v3.8 偽ピンチ抑止：慈雨中の全玉浮上による高さ判定（背水突入・継続加算）を凍結
    // （すでに背水中で安全域 <= 72% かつ最低滞在6秒を満たしていれば通常曲復帰のみ許可）
    if (snap.isRainActive) {
      if (pinchTrackActive && !spillBreatherActive && heightRatio <= pinchReliefRatio) {
        if (pinchEnteredAtSec === null) {
          pinchTrackActive = false;
        } else {
          var rainStaySec = logicalTimeSec - pinchEnteredAtSec;
          if (rainStaySec + 1e-6 >= pinchMinStay) {
            pinchTrackActive = false;
            pinchEnteredAtSec = null;
          }
        }
      }
      return;
    }

    // 90%を下回った時点で継続時間を即時破棄（ひと息中でも持ち越さない）
    if (heightRatio < pinchHighRatio) {
      pinchHighHoldSec = 0;
    } else if (!spillBreatherActive) {
      pinchHighHoldSec += dt > 0 ? dt : 0;
    }

    // 残ライフ1かつ80%以上の条件はフレーム単位・ひと息中でも即時評価
    var lastLifeImmediate = lives === 1 && heightRatio >= pinchLastLifeRatio;
    var highHoldReached = !spillBreatherActive && pinchHighHoldSec + 1e-6 >= pinchHoldReq;
    var pinchEnter = lastLifeImmediate || highHoldReached;

    if (!pinchTrackActive) {
      if (pinchEnter) {
        pinchTrackActive = true;
        // 最低滞在6秒は実際に背水曲への切替を開始した時刻から計測する
        pinchEnteredAtSec = null;
      }
    } else if (!spillBreatherActive) {
      if (heightRatio <= pinchReliefRatio) {
        if (pinchEnteredAtSec === null) {
          // まだ背水曲の再生切替が一度も始まっていないうちに安全域へ戻った場合は解除
          pinchTrackActive = false;
        } else {
          var staySec = logicalTimeSec - pinchEnteredAtSec;
          if (staySec + 1e-6 >= pinchMinStay) {
            pinchTrackActive = false;
            pinchEnteredAtSec = null;
          }
        }
      }
    }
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
    applyEventDsp(preset.lpfHz, preset.duck, mode, { source: "event" });
  }

  function syncState(snapshot, dtSec) {
    var snap = snapshot || {};
    var dt = typeof dtSec === "number" && isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    logicalTimeSec += dt;

    var ctx = getAudioCtx();
    if (ctx) {
      cleanupExpiredSlots(ctx.currentTime);
    }

    evaluatePinchState(snap, dt);

    var targetTrack = pinchTrackActive ? getPinchTrackId() : getMainTrackId();
    desiredTrackId = targetTrack;

    if (isAudioAudible()) {
      if (activeTrackId !== targetTrack) {
        var entry = trackStore[targetTrack];
        var cf = activeTrackId ? getTrackCrossfadeSec() : getFadeSec("openingUnlock", 0.45);
        var reason = activeTrackId
          ? (pinchTrackActive ? "pinch_enter" : "pinch_exit")
          : "catchup";
        if (entry && entry.status === "ready") {
          startTrack(targetTrack, cf, reason);
        } else {
          pendingTrackId = targetTrack;
          pendingFadeSec = cf;
          if (!activeTrackId) {
            var mainId = getMainTrackId();
            if (trackStore[mainId] && trackStore[mainId].status === "ready") {
              startTrack(mainId, getFadeSec("openingUnlock", 0.45), "catchup_main", { keepDesired: true });
            }
          }
        }
      }
    }

    syncAudioBeatBpm(activeTrackId || desiredTrackId);
    evaluateDsp(snap);
  }

  function onChain(chainCount) {
    if (!chainCount || chainCount < 3) return;
    var accentPreset = getDspPreset("chain3");
    chainAccentRemainingSec = Math.max(chainAccentRemainingSec, accentPreset.holdSec || 0.30);
  }

  function resetForMatch() {
    pinchHighHoldSec = 0;
    pinchTrackActive = false;
    pinchEnteredAtSec = null;
    chainAccentRemainingSec = 0;
    logicalTimeSec = 0;

    cancelVoiceDucking(undefined, { immediate: true });

    var mainId = getMainTrackId();
    desiredTrackId = mainId;

    // リザルト→即再戦では LPF を 0.4s で開いて通常再生へシームレス復帰（main 再生中なら再起動なし）
    var normalDsp = getDspPreset("normal");
    applyEventDsp(normalDsp.lpfHz, normalDsp.duck, "normal", {
      source: "event",
      overrideSec: 0.4
    });

    if (isAudioAudible() && (activeTrackId !== mainId || !primarySlot || primarySlot.stopped)) {
      var fade = activeTrackId ? getTrackCrossfadeSec() : getFadeSec("openingUnlock", 0.45);
      startTrack(mainId, fade, "match_reset");
    } else {
      pollLookahead();
      scheduleLookaheadTimer();
      syncAudioBeatBpm(mainId);
    }
  }

  function restoreBgmBusIfDimmed(fadeSec) {
    if (!bgmBusDimmedForHidden || pausedForHidden) return;
    var ctx = getAudioCtx();
    var bgmBus = Kaeru.Audio && typeof Kaeru.Audio.getBgmBus === "function" ? Kaeru.Audio.getBgmBus() : null;
    if (!bgmBus || !bgmBus.gain || !ctx) return;
    var baseBgmGain = getBaseBgmBusGain();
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
    var fade = pendingFadeSec !== null ? pendingFadeSec : getFadeSec("openingUnlock", 0.45);
    startTrack(desiredTrackId || getMainTrackId(), fade, "unlock");
  }

  function pauseForMute() {
    pausedForMute = true;
    stopAllSlotsImmediately(0);
  }

  function resumeFromMute() {
    pausedForMute = false;
    restoreBgmBusIfDimmed(0);
    if (!isAudioAudible()) return;
    var ctx = getAudioCtx();
    if (ctx) cleanupExpiredSlots(ctx.currentTime);
    var targetId = desiredTrackId || getMainTrackId();
    if (primarySlot && !primarySlot.stopped && activeTrackId === targetId) {
      scheduleLookaheadTimer();
      return;
    }
    startTrack(targetId, getFadeSec("unmuteResume", 0.6), "unmute");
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
            var baseBgmGain = getBaseBgmBusGain();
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
      if (ctx) {
        cleanupExpiredSlots(ctx.currentTime);
        // フェードアウト途中のバスが残っていればタイマーを再登録
        for (var i = 0; i < activeSlots.length; i++) {
          var tb = activeSlots[i].trackBus;
          if (tb && tb.fadingOut && !tb.disconnected && tb.stopTimer === null) {
            scheduleBusCleanupTimer(tb, ctx.currentTime);
          }
        }
      }
      var targetId = desiredTrackId || getMainTrackId();
      if (primarySlot && !primarySlot.stopped && activeTrackId === targetId) {
        pollLookahead();
        scheduleLookaheadTimer();
      } else {
        startTrack(targetId, showSec, "visibility_resume");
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
        startTrack(desiredTrackId || getMainTrackId(), getFadeSec("unmuteResume", 0.6), "enable");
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

  function getCurrentTrackBpm() {
    return getTrackBpm(activeTrackId || desiredTrackId || getMainTrackId());
  }

  function getState() {
    var ctx = getAudioCtx();
    if (ctx) {
      cleanupExpiredSlots(ctx.currentTime);
    }
    var vSnap = resolveCurrentVoiceDuckSnapshot();
    var effDuck = currentEventDuck * vSnap.duck;
    var pinchStaySec = pinchTrackActive && pinchEnteredAtSec !== null ? logicalTimeSec - pinchEnteredAtSec : 0;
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
      pinchActive: pinchTrackActive,
      lpfHz: currentLpfHz,
      eventDuck: currentEventDuck,
      voiceDuck: vSnap.duck,
      effectiveDuck: effDuck,
      voiceDuckActive: vSnap.active,
      voiceDuckTier: vSnap.tier,
      voiceNotchDb: vSnap.notchDb,
      currentTrackBpm: getCurrentTrackBpm(),
      chainAccentRemainingSec: chainAccentRemainingSec,
      pinchHighHoldSec: pinchHighHoldSec,
      pinchStaySec: pinchStaySec,
      pinchEnteredAtSec: pinchEnteredAtSec,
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
    scheduleVoiceDucking: scheduleVoiceDucking,
    cancelVoiceDucking: cancelVoiceDucking,
    resetForMatch: resetForMatch,
    onAudioUnlocked: onAudioUnlocked,
    pauseForMute: pauseForMute,
    resumeFromMute: resumeFromMute,
    onVisibilityChange: onVisibilityChange,
    setEnabled: setEnabled,
    setVolume: setVolume,
    pollLookahead: pollLookahead,
    getTrackBpm: getTrackBpm,
    getCurrentTrackBpm: getCurrentTrackBpm,
    getBeatStateAt: getBeatStateAt,
    getState: getState,
    getTrackStatuses: getTrackStatuses,
    getTransitionLog: function () { return transitionLog.slice(); },
    getDspLog: function () { return dspLog.slice(); },
    getLoopLog: function () { return loopLog.slice(); },
    resetLogs: function () {
      transitionLog.length = 0;
      dspLog.length = 0;
      loopLog.length = 0;
    },
    getNodesForTest: function () {
      return {
        bgmFilter: bgmFilter,
        bgmNotchFilter: bgmNotchFilter,
        bgmEventDuckGain: bgmEventDuckGain,
        bgmVoiceDuckGain: bgmVoiceDuckGain,
        bgmDuckGain: bgmVoiceDuckGain,
        bgmUserGain: bgmUserGain
      };
    },
    getActiveSlotsForTest: function () {
      var ctx = getAudioCtx();
      var now = ctx ? ctx.currentTime : 0;
      cleanupExpiredSlots(now);
      return activeSlots.map(function (s) {
        return {
          slotName: s.slotName,
          trackId: s.trackId,
          trackBusId: s.trackBus ? s.trackBus.id : null,
          source: s.source,
          startCtxTime: s.startCtxTime,
          offsetSec: s.offsetSec,
          stopAtCtxTime: s.stopAtCtxTime,
          sourceStopCommitted: s.sourceStopCommitted,
          stopped: s.stopped,
          nextScheduled: s.nextScheduled,
          loopFadeOutStartCtxTime: s.loopFadeOutStartCtxTime,
          loopFadeOutEndCtxTime: s.loopFadeOutEndCtxTime,
          fadingOut: !!(s.trackBus && s.trackBus.fadingOut),
          fadeOutStopAt: s.trackBus ? s.trackBus.fadeOutStopAt : null,
          currentBusGain: evalTrackBusGain(s.trackBus, now),
          currentEffectiveGain: evalSlotEffectiveGain(s, now)
        };
      });
    }
  };

  // ページ起動直後に非ブロッキングで2トラックをプリロード開始（fetch 未実装環境では安全にスキップ）
  if (typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_BGM_PRELOAD__) {
    startPreload();
  }
})(window);
