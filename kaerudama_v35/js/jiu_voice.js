(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウ語チャープ音モジュール（v3.5 Phase 2・JIU_PHASE2_DESIGN §4 準拠）
   * - 0KB WebAudio 合成（triangle 基音＋sine +1oct 20% 息成分 → HP 480Hz ＋ BP 1650〜2300Hz フォルマント風フィルタ）
   * - 18 ID（セリフ15種＋リザルト3分岐）＋ 既存 SE との時間分離（合体系 +0.10〜0.12s）
   * - 第2頻度ガード：同時発音上限 1、最小再発音間隔 1.5s（preempt 時例外）、60秒ハード上限 4回、ピーク上限 0.13
   * - Phase 4 実音声スプライト差し込み窓口（mode: "chirp" | "sprite"）を内部構造に確保
   */

  var MAX_ACTIVE_CHIRPS = 1;
  var MIN_INTERVAL_SEC = 1.5;
  var WINDOW_SEC = 60.0;
  var WINDOW_HARD_CAP = 4;
  var MAX_PEAK_GAIN = 0.13;
  var PREEMPT_FADE_SEC = 0.015;

  var mode = "chirp"; // Phase 4: "sprite" 拡張用
  var spriteRegistry = {}; // Phase 4: lineId -> AudioBuffer

  var activeChirp = null; // { token, masterGain, oscs, endCtxTime, lineId }
  var duckStartTimer = null;
  var duckEndTimer = null;
  var playTokenSeq = 0;

  var clockSec = 0;
  var lastPerfSec = null;
  var lastCtxSec = null;
  var lastPlayedClockSec = -999;
  var recentPlayTimesSec = [];

  var playedCount = 0;
  var suppressedCount = 0;
  var lastLineId = null;
  var playLog = [];

  function getAudioCtx() {
    return Kaeru.Audio && typeof Kaeru.Audio.getContext === "function" ? Kaeru.Audio.getContext() : null;
  }

  function getPerfSec() {
    if (global.performance && typeof global.performance.now === "function") {
      var v = global.performance.now();
      if (typeof v === "number" && isFinite(v)) return v / 1000;
    }
    return Date.now() / 1000;
  }

  function readMonotonicClockSec() {
    var perfSec = getPerfSec();
    var ctx = getAudioCtx();
    var ctxSec = ctx && typeof ctx.currentTime === "number" && isFinite(ctx.currentTime) ? ctx.currentTime : null;

    var dPerf = lastPerfSec === null ? 0 : Math.max(0, perfSec - lastPerfSec);
    var dCtx = lastCtxSec === null || ctxSec === null ? 0 : Math.max(0, ctxSec - lastCtxSec);

    lastPerfSec = perfSec;
    if (ctxSec !== null) lastCtxSec = ctxSec;

    clockSec += Math.max(dPerf, dCtx);
    return clockSec;
  }

  function clearDuckTimers() {
    if (duckStartTimer !== null) {
      clearTimeout(duckStartTimer);
      duckStartTimer = null;
    }
    if (duckEndTimer !== null) {
      clearTimeout(duckEndTimer);
      duckEndTimer = null;
    }
  }

  function notifyBgmVoiceDuck(active) {
    if (Kaeru.Bgm && typeof Kaeru.Bgm.setVoiceDucking === "function") {
      try {
        Kaeru.Bgm.setVoiceDucking(!!active);
      } catch (e) {}
    }
  }

  function finishActiveChirp(expectedToken) {
    if (!activeChirp) {
      clearDuckTimers();
      notifyBgmVoiceDuck(false);
      return false;
    }
    if (expectedToken !== undefined && expectedToken !== null && activeChirp.token !== expectedToken) {
      return false;
    }
    activeChirp = null;
    clearDuckTimers();
    notifyBgmVoiceDuck(false);
    return true;
  }

  function cleanupExpiredActiveChirp() {
    if (!activeChirp) return;
    var ctx = getAudioCtx();
    if (!ctx || ctx.currentTime >= activeChirp.endCtxTime) {
      finishActiveChirp(activeChirp.token);
    }
  }

  function stopActiveChirp(immediate) {
    var cur = activeChirp;
    finishActiveChirp();
    if (!cur) return null;

    var ctx = getAudioCtx();
    var now = ctx ? ctx.currentTime : 0;
    var fadeSec = immediate ? 0.002 : PREEMPT_FADE_SEC;
    var fadeEndCtxTime = now + fadeSec;
    try {
      if (cur.masterGain && cur.masterGain.gain && ctx) {
        if (typeof cur.masterGain.gain.cancelScheduledValues === "function") {
          cur.masterGain.gain.cancelScheduledValues(now);
        }
        cur.masterGain.gain.setValueAtTime(
          Math.max(0.0001, cur.masterGain.gain.value || 1.0),
          now
        );
        cur.masterGain.gain.linearRampToValueAtTime(0.0001, fadeEndCtxTime);
      }
      if (cur.oscs) {
        for (var i = 0; i < cur.oscs.length; i++) {
          try {
            cur.oscs[i].stop(fadeEndCtxTime);
          } catch (e1) {}
        }
      }
    } catch (e) {}
    return fadeEndCtxTime;
  }

  function resolvePreset(lineId) {
    if (typeof lineId !== "string" || !lineId) return null;
    var presets = Kaeru.JIU_CHIRP_PRESETS;
    if (!presets || !Object.prototype.hasOwnProperty.call(presets, lineId)) return null;
    return presets[lineId] || null;
  }

  function synthesizeChirp(ctx, voiceBus, preset, token, minStartCtxTime) {
    var now = ctx.currentTime;
    var requestedStart = now + (preset.startDelaySec || 0);
    var baseStart =
      typeof minStartCtxTime === "number" && isFinite(minStartCtxTime)
        ? Math.max(requestedStart, minStartCtxTime)
        : requestedStart;
    var totalDur = preset.totalDur || 0.25;

    var chirpMaster = ctx.createGain();
    chirpMaster.gain.setValueAtTime(1.0, now);
    chirpMaster.connect(voiceBus);

    var hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = preset.hpHz || 480;
    if (hp.Q) hp.Q.value = 0.707;

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = preset.bpHz || 2000;
    if (bp.Q) bp.Q.value = preset.bpQ || 3.2;

    hp.connect(bp);
    bp.connect(chirpMaster);

    var oscs = [];
    var syls = preset.syllables || [];
    for (var i = 0; i < syls.length; i++) {
      var s = syls[i];
      var t0 = baseStart + (s.start || 0);
      var dur = Math.max(0.03, s.dur || 0.07);
      var tEnd = t0 + dur;
      var bendDur = Math.max(0.015, Math.min(dur, s.bendSec || 0.032));
      var f0 = Math.max(120, s.f0 || 784);
      var f1 = Math.max(120, s.f1 || f0);
      var peak = Math.min(MAX_PEAK_GAIN, Math.max(0.01, s.gain || preset.peakGain || 0.11));

      // 基音（triangle）
      var mainOsc = ctx.createOscillator();
      mainOsc.type = "triangle";
      mainOsc.frequency.setValueAtTime(f0, t0);
      if (Math.abs(f1 - f0) > 0.5) {
        mainOsc.frequency.exponentialRampToValueAtTime(f1, t0 + bendDur);
      }

      // 息成分（+1 オクターブ sine・音量 20%）
      var breathOsc = ctx.createOscillator();
      breathOsc.type = "sine";
      breathOsc.frequency.setValueAtTime(f0 * 2, t0);
      if (Math.abs(f1 - f0) > 0.5) {
        breathOsc.frequency.exponentialRampToValueAtTime(f1 * 2, t0 + bendDur);
      }

      var breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.20, t0);

      // 音節エンベロープ
      var envGain = ctx.createGain();
      var attack = Math.min(0.010, dur * 0.25);
      envGain.gain.setValueAtTime(0.0001, t0);
      envGain.gain.linearRampToValueAtTime(peak, t0 + attack);
      envGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      mainOsc.connect(envGain);
      breathOsc.connect(breathGain);
      breathGain.connect(envGain);
      envGain.connect(hp);

      mainOsc.start(t0);
      mainOsc.stop(tEnd + 0.015);
      breathOsc.start(t0);
      breathOsc.stop(tEnd + 0.015);

      oscs.push(mainOsc, breathOsc);
    }

    activeChirp = {
      token: token,
      masterGain: chirpMaster,
      oscs: oscs,
      baseStartCtxTime: baseStart,
      endCtxTime: baseStart + totalDur + 0.02,
      lineId: preset.id
    };

    // BGM ボイスダッキング連動（発音区間のみ -3.3dB）
    var effectiveDelaySec = Math.max(0, baseStart - now);
    var delayMs = Math.max(0, Math.round(effectiveDelaySec * 1000));
    var endMs = Math.max(delayMs + 40, Math.round((effectiveDelaySec + totalDur + 0.03) * 1000));

    if (delayMs <= 25) {
      notifyBgmVoiceDuck(true);
    } else {
      duckStartTimer = setTimeout(function () {
        duckStartTimer = null;
        if (activeChirp && activeChirp.token === token) {
          notifyBgmVoiceDuck(true);
        }
      }, delayMs);
    }

    duckEndTimer = setTimeout(function () {
      duckEndTimer = null;
      finishActiveChirp(token);
    }, endMs);

    return true;
  }

  function playSpriteIfAvailable(ctx, voiceBus, lineId, token, minStartCtxTime) {
    if (mode !== "sprite") return false;
    var buf = spriteRegistry[lineId];
    if (!buf) return false;
    try {
      var now = ctx.currentTime;
      var baseStart =
        typeof minStartCtxTime === "number" && isFinite(minStartCtxTime)
          ? Math.max(now, minStartCtxTime)
          : now;
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.80, baseStart);
      src.connect(g);
      g.connect(voiceBus);
      src.start(baseStart);
      var dur = typeof buf.duration === "number" && isFinite(buf.duration) ? buf.duration : 1.0;
      activeChirp = {
        token: token,
        masterGain: g,
        oscs: [src],
        baseStartCtxTime: baseStart,
        endCtxTime: baseStart + dur + 0.02,
        lineId: lineId
      };
      var effectiveDelaySec = Math.max(0, baseStart - now);
      var delayMs = Math.max(0, Math.round(effectiveDelaySec * 1000));
      if (delayMs <= 25) {
        notifyBgmVoiceDuck(true);
      } else {
        duckStartTimer = setTimeout(function () {
          duckStartTimer = null;
          if (activeChirp && activeChirp.token === token) {
            notifyBgmVoiceDuck(true);
          }
        }, delayMs);
      }
      duckEndTimer = setTimeout(function () {
        duckEndTimer = null;
        finishActiveChirp(token);
      }, Math.max(delayMs + 40, Math.round((effectiveDelaySec + dur + 0.03) * 1000)));
      return true;
    } catch (e) {
      return false;
    }
  }

  function play(lineId, opts) {
    opts = opts || {};
    var preset = resolvePreset(lineId);
    if (!preset) {
      suppressedCount++;
      return false;
    }
    if (!Kaeru.Audio || typeof Kaeru.Audio.isAudible !== "function" || !Kaeru.Audio.isAudible()) {
      suppressedCount++;
      return false;
    }

    var ctx = getAudioCtx();
    var voiceBus = Kaeru.Audio.getVoiceBus ? Kaeru.Audio.getVoiceBus() : null;
    if (!ctx || !voiceBus) {
      suppressedCount++;
      return false;
    }

    var nowSec = readMonotonicClockSec();
    cleanupExpiredActiveChirp();

    // 60秒ハード上限（最大 4 回：プレイ中3回＋リザルト1回）
    var cutoff = nowSec - WINDOW_SEC;
    while (recentPlayTimesSec.length > 0 && recentPlayTimesSec[0] <= cutoff + 1e-6) {
      recentPlayTimesSec.shift();
    }
    if (recentPlayTimesSec.length >= WINDOW_HARD_CAP) {
      suppressedCount++;
      return false;
    }

    var preempt = !!opts.preempt;
    // 最小再発音間隔（通常 1.5s、preempt 指定時のみバイパス）
    if (!preempt && lastPlayedClockSec > -900 && nowSec - lastPlayedClockSec + 1e-6 < MIN_INTERVAL_SEC) {
      suppressedCount++;
      return false;
    }

    // 同時発音上限 1（既存チャープがあれば 15ms フェードアウト完了後に新チャープを開始）
    var minStartCtxTime = null;
    if (activeChirp) {
      minStartCtxTime = stopActiveChirp(false);
    }

    var token = ++playTokenSeq;
    var ok = false;
    var usedMode = "chirp";
    try {
      if (mode === "sprite" && playSpriteIfAvailable(ctx, voiceBus, preset.id, token, minStartCtxTime)) {
        ok = true;
        usedMode = "sprite";
      } else {
        ok = synthesizeChirp(ctx, voiceBus, preset, token, minStartCtxTime);
        usedMode = "chirp";
      }
    } catch (e) {
      ok = false;
    }

    if (!ok) {
      suppressedCount++;
      return false;
    }

    playedCount++;
    lastLineId = preset.id;
    lastPlayedClockSec = nowSec;
    recentPlayTimesSec.push(nowSec);
    playLog.push({
      lineId: preset.id,
      archetype: preset.archetype,
      startDelaySec: preset.startDelaySec,
      totalDur: preset.totalDur,
      bpHz: preset.bpHz,
      peakGain: preset.peakGain,
      preempt: preempt,
      mode: usedMode,
      t: nowSec
    });
    if (playLog.length > 64) playLog.shift();
    return true;
  }

  function resetForMatch() {
    // 再戦時は再生中チャープのみ停止し、1.5秒最小間隔と直近60秒発音履歴は保持する
    stopActiveChirp(true);
  }

  function reset() {
    stopActiveChirp(true);
    clockSec = 0;
    lastPerfSec = getPerfSec();
    var ctx = getAudioCtx();
    lastCtxSec = ctx && typeof ctx.currentTime === "number" && isFinite(ctx.currentTime) ? ctx.currentTime : null;
    lastPlayedClockSec = -999;
    recentPlayTimesSec.length = 0;
    playedCount = 0;
    suppressedCount = 0;
    lastLineId = null;
    playLog.length = 0;
  }

  function getStats() {
    cleanupExpiredActiveChirp();
    var nowSec = readMonotonicClockSec();
    var cutoff = nowSec - WINDOW_SEC;
    var winCount = 0;
    for (var i = 0; i < recentPlayTimesSec.length; i++) {
      if (recentPlayTimesSec[i] > cutoff + 1e-6) winCount++;
    }
    return {
      playedCount: playedCount,
      suppressedCount: suppressedCount,
      activeCount: activeChirp ? 1 : 0,
      lastLineId: lastLineId,
      windowCount: winCount,
      mode: mode,
      maxActiveChirps: MAX_ACTIVE_CHIRPS,
      minIntervalSec: MIN_INTERVAL_SEC,
      hardCapPer60s: WINDOW_HARD_CAP,
      maxPeakGain: MAX_PEAK_GAIN
    };
  }

  Kaeru.JiuVoice = {
    play: play,
    stop: stopActiveChirp,
    resetForMatch: resetForMatch,
    reset: reset,
    resolvePreset: resolvePreset,
    getStats: getStats,
    getLog: function () { return playLog.slice(); },
    setMode: function (nextMode) {
      if (nextMode === "chirp" || nextMode === "sprite") mode = nextMode;
    },
    registerSprite: function (lineId, audioBuffer) {
      if (typeof lineId === "string" && audioBuffer) {
        spriteRegistry[lineId] = audioBuffer;
      }
    }
  };
})(window);
