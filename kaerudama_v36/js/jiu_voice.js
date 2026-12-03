(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウ応援ボイス＆チャープ音モジュール（v3.6・BUILD_V36_BRIEF 準拠）
   * - 起動時に assets/jiu_voices.json（15セリフの start/duration）と assets/jiu_voices.mp3 を非ブロッキング取得・デコード
   * - スプライト準備完了後は 15 セリフ ID を実音声（AudioBufferSourceNode → voiceBus）で再生
   * - リザルト専用 3 ID（result_cheer / result_smile / result_relief）およびスプライト未準備・失敗時は合成チャープへフォールバック
   * - 頻度ガード（最小間隔 1.5s・60秒最大 4回・単一排他・preempt 15ms フェード）と BGM ボイスダッキングは実音声・チャープ共通で適用
   * - say() からの呼び出し API（Kaeru.JiuVoice.play(lineId, opts)）は v3.5 から不変
   */

  var MAX_ACTIVE_CHIRPS = 1;
  var MIN_INTERVAL_SEC = 1.5;
  var WINDOW_SEC = 60.0;
  var WINDOW_HARD_CAP = 4;
  var MAX_PEAK_GAIN = 0.13;
  var PREEMPT_FADE_SEC = 0.015;

  var forceChirp = false;
  var spriteRegistry = {}; // 手動登録オーバーライド用: lineId -> AudioBuffer

  // 実音声スプライト管理
  var spritePreloadStarted = false;
  var spriteDecodeInFlight = false;
  var spriteStatus = "idle"; // "idle" | "fetching_manifest" | "fetching_audio" | "fetched" | "decoding" | "ready" | "error"
  var spriteSegments = null; // { [lineId]: { start, duration } }
  var spriteRawBuffer = null; // ArrayBuffer (デコード完了で解放)
  var spriteBuffer = null; // Decoded AudioBuffer

  var activeChirp = null; // { token, masterGain, oscs, baseStartCtxTime, endCtxTime, lineId, mode }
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

  function getSpriteConfig() {
    var cfg = Kaeru.JIU_VOICE_SPRITE || {};
    return {
      manifestSrc: cfg.manifestSrc || "assets/jiu_voices.json",
      audioSrc: cfg.audioSrc || "assets/jiu_voices.mp3",
      spriteGain: typeof cfg.spriteGain === "number" && isFinite(cfg.spriteGain) ? cfg.spriteGain : 0.35
    };
  }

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

  // =========================================================================
  // 実音声スプライトの非ブロッキング読み込み＆デコード
  // =========================================================================
  function parseSpriteSegments(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var keys = Object.keys(raw);
    var out = {};
    var count = 0;
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      var item = raw[id];
      if (
        item &&
        typeof item === "object" &&
        typeof item.start === "number" &&
        isFinite(item.start) &&
        item.start >= 0 &&
        typeof item.duration === "number" &&
        isFinite(item.duration) &&
        item.duration > 0
      ) {
        out[id] = { start: item.start, duration: item.duration };
        count++;
      }
    }
    return count > 0 ? out : null;
  }

  function failSpriteLoad() {
    spriteStatus = "error";
    spriteRawBuffer = null;
    spriteBuffer = null;
    spriteDecodeInFlight = false;
  }

  function decodeSprite() {
    if (spriteDecodeInFlight || spriteStatus !== "fetched" || !spriteRawBuffer) return;
    var ctx = getAudioCtx();
    if (!ctx || typeof ctx.decodeAudioData !== "function") return;

    spriteDecodeInFlight = true;
    spriteStatus = "decoding";
    var raw = spriteRawBuffer;
    var bufCopy = typeof raw.slice === "function" ? raw.slice(0) : raw;
    var settled = false;

    function finishDecode(decoded) {
      if (settled) return;
      settled = true;
      spriteDecodeInFlight = false;
      if (decoded && typeof decoded.duration === "number" && isFinite(decoded.duration) && decoded.duration > 0) {
        spriteBuffer = decoded;
        spriteRawBuffer = null;
        spriteStatus = "ready";
      } else {
        failSpriteLoad();
      }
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

  function startPreload() {
    if (spritePreloadStarted) return;
    spritePreloadStarted = true;
    if (typeof global.fetch !== "function") {
      failSpriteLoad();
      return;
    }

    var cfg = getSpriteConfig();
    spriteStatus = "fetching_manifest";

    try {
      var pm = global.fetch(cfg.manifestSrc);
      if (!pm || typeof pm.then !== "function") {
        failSpriteLoad();
        return;
      }
      pm.then(function (res) {
        if (!res || !res.ok || typeof res.json !== "function") {
          throw new Error("Voice manifest HTTP error");
        }
        return res.json();
      })
        .then(function (jsonData) {
          var parsed = parseSpriteSegments(jsonData);
          if (!parsed) {
            throw new Error("Voice manifest invalid");
          }
          spriteSegments = parsed;
          spriteStatus = "fetching_audio";
          var pa = global.fetch(cfg.audioSrc);
          if (!pa || typeof pa.then !== "function") {
            throw new Error("Voice audio fetch unsupported");
          }
          return pa;
        })
        .then(function (res) {
          if (!res || !res.ok || typeof res.arrayBuffer !== "function") {
            throw new Error("Voice audio HTTP error");
          }
          return res.arrayBuffer();
        })
        .then(
          function (ab) {
            if (!ab) {
              failSpriteLoad();
              return;
            }
            spriteRawBuffer = ab;
            spriteStatus = "fetched";
            decodeSprite();
          },
          function () {
            failSpriteLoad();
          }
        );
    } catch (e) {
      failSpriteLoad();
    }
  }

  function onAudioUnlocked() {
    if (!spritePreloadStarted && typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_VOICE_PRELOAD__) {
      startPreload();
    }
    decodeSprite();
  }

  function resolvePreset(lineId) {
    if (typeof lineId !== "string" || !lineId) return null;
    var presets = Kaeru.JIU_CHIRP_PRESETS;
    if (!presets || !Object.prototype.hasOwnProperty.call(presets, lineId)) return null;
    return presets[lineId] || null;
  }

  function scheduleVoiceDuckTimers(token, effectiveDelaySec, totalDur) {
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

      var mainOsc = ctx.createOscillator();
      mainOsc.type = "triangle";
      mainOsc.frequency.setValueAtTime(f0, t0);
      if (Math.abs(f1 - f0) > 0.5) {
        mainOsc.frequency.exponentialRampToValueAtTime(f1, t0 + bendDur);
      }

      var breathOsc = ctx.createOscillator();
      breathOsc.type = "sine";
      breathOsc.frequency.setValueAtTime(f0 * 2, t0);
      if (Math.abs(f1 - f0) > 0.5) {
        breathOsc.frequency.exponentialRampToValueAtTime(f1 * 2, t0 + bendDur);
      }

      var breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.20, t0);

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
      lineId: preset.id,
      mode: "chirp"
    };

    var effectiveDelaySec = Math.max(0, baseStart - now);
    scheduleVoiceDuckTimers(token, effectiveDelaySec, totalDur);

    return {
      ok: true,
      mode: "chirp",
      totalDur: totalDur,
      spriteOffset: null,
      spriteDuration: null,
      peakGain: preset.peakGain
    };
  }

  function playSpriteBuffer(ctx, voiceBus, preset, buffer, offsetSec, durSec, token, minStartCtxTime) {
    try {
      var now = ctx.currentTime;
      var requestedStart = now + (preset.startDelaySec || 0);
      var baseStart =
        typeof minStartCtxTime === "number" && isFinite(minStartCtxTime)
          ? Math.max(requestedStart, minStartCtxTime)
          : requestedStart;

      var bufDur = typeof buffer.duration === "number" && isFinite(buffer.duration) ? buffer.duration : offsetSec + durSec;
      var safeOffset = Math.max(0, offsetSec || 0);
      if (safeOffset >= bufDur - 0.01) return null;
      var dur = Math.max(0.02, Math.min(durSec, bufDur - safeOffset));

      var spriteGainVal = getSpriteConfig().spriteGain;

      // voiceMaster は preempt 15ms フェード専用（常に 1.0）、segGain でクリック防止エンベロープと音量調整を行う
      var voiceMaster = ctx.createGain();
      voiceMaster.gain.setValueAtTime(1.0, now);
      voiceMaster.connect(voiceBus);

      var segGain = ctx.createGain();
      var fadeIn = Math.min(0.006, dur * 0.15);
      var fadeOut = Math.min(0.012, dur * 0.25);
      segGain.gain.setValueAtTime(0.0001, baseStart);
      segGain.gain.linearRampToValueAtTime(spriteGainVal, baseStart + fadeIn);
      if (dur > fadeIn + fadeOut + 0.005) {
        segGain.gain.setValueAtTime(spriteGainVal, baseStart + dur - fadeOut);
      }
      segGain.gain.linearRampToValueAtTime(0.0001, baseStart + dur);
      segGain.connect(voiceMaster);

      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(segGain);
      src.start(baseStart, safeOffset, dur);

      activeChirp = {
        token: token,
        masterGain: voiceMaster,
        oscs: [src],
        baseStartCtxTime: baseStart,
        endCtxTime: baseStart + dur + 0.02,
        lineId: preset.id,
        mode: "sprite"
      };

      var effectiveDelaySec = Math.max(0, baseStart - now);
      scheduleVoiceDuckTimers(token, effectiveDelaySec, dur);

      return {
        ok: true,
        mode: "sprite",
        totalDur: dur,
        spriteOffset: safeOffset,
        spriteDuration: dur,
        peakGain: spriteGainVal
      };
    } catch (e) {
      return null;
    }
  }

  function tryPlaySprite(ctx, voiceBus, preset, token, minStartCtxTime) {
    if (forceChirp) return null;

    // 1. 個別登録スプライト（registerSprite API 互換）
    if (Object.prototype.hasOwnProperty.call(spriteRegistry, preset.id) && spriteRegistry[preset.id]) {
      var customBuf = spriteRegistry[preset.id];
      var customDur = typeof customBuf.duration === "number" && isFinite(customBuf.duration) ? customBuf.duration : 1.0;
      return playSpriteBuffer(ctx, voiceBus, preset, customBuf, 0, customDur, token, minStartCtxTime);
    }

    // 2. スプライトシート（jiu_voices.json + jiu_voices.mp3 の15 ID。リザルト3 IDは対象外）
    if (
      spriteStatus === "ready" &&
      spriteBuffer &&
      spriteSegments &&
      Object.prototype.hasOwnProperty.call(spriteSegments, preset.id)
    ) {
      var seg = spriteSegments[preset.id];
      if (seg && typeof seg.start === "number" && typeof seg.duration === "number" && seg.duration > 0) {
        return playSpriteBuffer(ctx, voiceBus, preset, spriteBuffer, seg.start, seg.duration, token, minStartCtxTime);
      }
    }

    return null;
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

    // 取得済み・未デコードなら非ブロッキングでデコード着手
    if (spriteStatus === "fetched") {
      decodeSprite();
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

    // 同時発音上限 1（既存発音があれば 15ms フェードアウト完了後に新規開始）
    var minStartCtxTime = null;
    if (activeChirp) {
      minStartCtxTime = stopActiveChirp(false);
    }

    var token = ++playTokenSeq;
    var result = null;
    try {
      result = tryPlaySprite(ctx, voiceBus, preset, token, minStartCtxTime);
      if (!result || !result.ok) {
        result = synthesizeChirp(ctx, voiceBus, preset, token, minStartCtxTime);
      }
    } catch (e) {
      result = null;
    }

    if (!result || !result.ok) {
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
      totalDur: result.totalDur,
      spriteOffset: result.spriteOffset,
      spriteDuration: result.spriteDuration,
      bpHz: preset.bpHz,
      peakGain: result.peakGain,
      preempt: preempt,
      mode: result.mode,
      t: nowSec
    });
    if (playLog.length > 64) playLog.shift();
    return true;
  }

  function resetForMatch() {
    // 再戦時は再生中ボイスのみ停止し、1.5秒最小間隔と直近60秒発音履歴は保持する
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

  function getEffectiveMode() {
    if (forceChirp) return "chirp";
    if (spriteStatus === "ready" && spriteBuffer && spriteSegments) return "sprite";
    if (Object.keys(spriteRegistry).length > 0) return "sprite";
    return "chirp";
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
      mode: getEffectiveMode(),
      spriteStatus: spriteStatus,
      spriteReady: spriteStatus === "ready",
      spriteLineCount: spriteSegments ? Object.keys(spriteSegments).length : 0,
      spriteDurationSec: spriteBuffer && typeof spriteBuffer.duration === "number" ? spriteBuffer.duration : 0,
      maxActiveChirps: MAX_ACTIVE_CHIRPS,
      minIntervalSec: MIN_INTERVAL_SEC,
      hardCapPer60s: WINDOW_HARD_CAP,
      maxPeakGain: MAX_PEAK_GAIN
    };
  }

  Kaeru.JiuVoice = {
    play: play,
    stop: stopActiveChirp,
    startPreload: startPreload,
    onAudioUnlocked: onAudioUnlocked,
    resetForMatch: resetForMatch,
    reset: reset,
    resolvePreset: resolvePreset,
    getStats: getStats,
    getSpriteManifest: function () {
      if (!spriteSegments) return null;
      var out = {};
      var keys = Object.keys(spriteSegments);
      for (var i = 0; i < keys.length; i++) {
        out[keys[i]] = {
          start: spriteSegments[keys[i]].start,
          duration: spriteSegments[keys[i]].duration
        };
      }
      return out;
    },
    getLog: function () { return playLog.slice(); },
    setMode: function (nextMode) {
      if (nextMode === "chirp") forceChirp = true;
      else if (nextMode === "sprite") forceChirp = false;
    },
    registerSprite: function (lineId, audioBuffer) {
      if (typeof lineId === "string" && audioBuffer) {
        spriteRegistry[lineId] = audioBuffer;
      }
    }
  };

  // ページ起動直後に非ブロッキングで応援ボイススプライトをプリロード開始（fetch 未実装環境では安全にスキップ）
  if (typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_VOICE_PRELOAD__) {
    startPreload();
  }
})(window);
