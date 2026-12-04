(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * WebAudio 合成サウンド & Android 限定引き算振動（SPEC_V2 / SPEC_FINAL §6.2, §6.4, §6.5）
   */
  var AudioCtx = global.AudioContext || global.webkitAudioContext;
  var ctx = null;
  var masterGain = null;
  var masterLimiter = null;
  var sfxBus = null;
  var sfxLimiter = null;
  var bgmBus = null;
  var voiceBus = null;
  var rainGainNode = null;
  var rainEnvGainNode = null;
  var rainSourceNode = null;
  var rainPausedForChorus = false;
  var rainVoiceDuckActive = false;
  var rainVoiceDuckWindow = null; // { startCtxTime, endCtxTime }
  var audioFailed = false;
  var isHidden = false;
  var audioUnlocked = false;
  var hideSuspendTimer = null;
  var visibilitySeq = 0;
  var muted = Kaeru.Storage.getMuted();
  var MAX_ACTIVE_CALLS = 3;
  var activeCallEntries = []; // { osc, gain, endTime }
  var isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent || "");

  var BEAT_BPM = (Kaeru.RULES && Kaeru.RULES.BGM_BPM) || 99.4;
  var currentBpm = BEAT_BPM;
  var accumBeats = 0;
  var lastBeatClockSec = 0;
  var beatAnchorAudioSec = null;
  var beatAnchorFallbackSec = 0;
  var lastAudioEventBeatPhase = 0;

  var HIT_DELAY_SEC = 0;
  var HIT_DUR_SEC = 0.13;
  var CALL_DELAY_SEC = 0.030;

  var CHORD_FREQS = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
  // Cメジャー系ペンタトニック上昇（C5, D5, E5, G5, A5, C6, D6, E6）
  var PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
  var mergeAudioLog = [];

  function resolveBeatTime(fallbackTimeSec) {
    var fb = typeof fallbackTimeSec === "number" && isFinite(fallbackTimeSec) ? fallbackTimeSec : 0;
    var beatTimeSec = 0;
    var source = "fallback";
    if (!audioFailed && ctx && ctx.state === "running" && typeof ctx.currentTime === "number") {
      if (beatAnchorAudioSec === null) {
        beatAnchorAudioSec = ctx.currentTime - Math.max(0, fb - beatAnchorFallbackSec);
      }
      beatTimeSec = Math.max(0, ctx.currentTime - beatAnchorAudioSec);
      source = "audio";
    } else {
      beatTimeSec = Math.max(0, fb - beatAnchorFallbackSec);
    }
    return { beatTimeSec: beatTimeSec, source: source };
  }

  function setBpm(newBpm, fallbackTimeSec) {
    if (typeof newBpm !== "number" || !isFinite(newBpm)) return;
    var clamped = Math.max(60, Math.min(240, newBpm));
    if (Math.abs(clamped - currentBpm) < 1e-4) return;
    var info = resolveBeatTime(fallbackTimeSec);
    var dt = Math.max(0, info.beatTimeSec - lastBeatClockSec);
    accumBeats += dt * (currentBpm / 60);
    lastBeatClockSec = info.beatTimeSec;
    currentBpm = clamped;
  }

  function getBeatState(fallbackTimeSec) {
    if (!audioFailed && ctx && ctx.state === "running" && typeof ctx.currentTime === "number") {
      if (Kaeru.Bgm && typeof Kaeru.Bgm.getBeatStateAt === "function") {
        var bgmBeat = Kaeru.Bgm.getBeatStateAt(ctx.currentTime);
        if (bgmBeat) {
          return bgmBeat;
        }
      }
    }
    var info = resolveBeatTime(fallbackTimeSec);
    var dt = Math.max(0, info.beatTimeSec - lastBeatClockSec);
    var totalBeats = accumBeats + dt * (currentBpm / 60);
    var beatIndex = Math.floor(totalBeats);
    var beatPhase = totalBeats - beatIndex;
    return {
      bpm: currentBpm,
      beatPeriodSec: 60 / currentBpm,
      beatTimeSec: info.beatTimeSec,
      beatIndex: beatIndex,
      beatPhase: beatPhase,
      beatAmp: 1.0,
      crossfading: false,
      source: info.source
    };
  }

  function resetBeatClock(fallbackSec) {
    beatAnchorFallbackSec = typeof fallbackSec === "number" && isFinite(fallbackSec) ? fallbackSec : 0;
    beatAnchorAudioSec = (!audioFailed && ctx && ctx.state === "running") ? ctx.currentTime : null;
    currentBpm = (Kaeru.RULES && Kaeru.RULES.BGM_BPM) || 99.4;
    accumBeats = 0;
    lastBeatClockSec = 0;
    lastAudioEventBeatPhase = 0;
  }

  function getBusConfig() {
    var cfg = Kaeru.BGM_CONFIG || {};
    return {
      master: typeof cfg.MASTER_GAIN === "number" ? cfg.MASTER_GAIN : 0.85,
      sfx: typeof cfg.SFX_BUS_GAIN === "number" ? cfg.SFX_BUS_GAIN : 2.00,
      voice: typeof cfg.VOICE_BUS_GAIN === "number" ? cfg.VOICE_BUS_GAIN : 1.00,
      bgm: typeof cfg.BGM_BUS_GAIN === "number" ? cfg.BGM_BUS_GAIN : 0.38
    };
  }

  function getLimiterConfigs() {
    var cfg = Kaeru.BGM_CONFIG || {};
    var ml = cfg.MASTER_LIMITER || {};
    var sl = cfg.SFX_LIMITER || {};
    return {
      master: {
        threshold: typeof ml.threshold === "number" ? ml.threshold : -2.0,
        knee: typeof ml.knee === "number" ? ml.knee : 4.0,
        ratio: typeof ml.ratio === "number" ? ml.ratio : 12,
        attack: typeof ml.attack === "number" ? ml.attack : 0.003,
        release: typeof ml.release === "number" ? ml.release : 0.080
      },
      sfx: {
        threshold: typeof sl.threshold === "number" ? sl.threshold : -3.0,
        knee: typeof sl.knee === "number" ? sl.knee : 6.0,
        ratio: typeof sl.ratio === "number" ? sl.ratio : 8,
        attack: typeof sl.attack === "number" ? sl.attack : 0.003,
        release: typeof sl.release === "number" ? sl.release : 0.080
      }
    };
  }

  function getRainGainConfig() {
    var cfg = Kaeru.BGM_CONFIG || {};
    return {
      base: typeof cfg.RAIN_BASE_GAIN === "number" ? cfg.RAIN_BASE_GAIN : 0.055,
      duck: typeof cfg.RAIN_VOICE_DUCK_GAIN === "number" ? cfg.RAIN_VOICE_DUCK_GAIN : 0.035,
      attackSec: typeof cfg.RAIN_VOICE_DUCK_ATTACK_SEC === "number" ? cfg.RAIN_VOICE_DUCK_ATTACK_SEC : 0.030,
      releaseSec: typeof cfg.RAIN_VOICE_DUCK_RELEASE_SEC === "number" ? cfg.RAIN_VOICE_DUCK_RELEASE_SEC : 0.250,
      tcRatio: typeof cfg.DSP_TIME_CONSTANT_RATIO === "number" ? cfg.DSP_TIME_CONSTANT_RATIO : 0.35
    };
  }

  function createConfiguredLimiter(audioCtx, spec) {
    if (!audioCtx || typeof audioCtx.createDynamicsCompressor !== "function") return null;
    try {
      var comp = audioCtx.createDynamicsCompressor();
      if (comp.threshold) comp.threshold.value = spec.threshold;
      if (comp.knee) comp.knee.value = spec.knee;
      if (comp.ratio) comp.ratio.value = spec.ratio;
      if (comp.attack) comp.attack.value = spec.attack;
      if (comp.release) comp.release.value = spec.release;
      return comp;
    } catch (e) {
      return null;
    }
  }

  function handleContextStateChange() {
    if (!ctx) return;
    if (ctx.state === "running") {
      audioUnlocked = true;
      if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioResumed === "function") {
        Kaeru.JiuVoice.onAudioResumed();
      }
    } else if (ctx.state === "suspended" || ctx.state === "interrupted") {
      if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioSuspended === "function") {
        Kaeru.JiuVoice.onAudioSuspended();
      }
    }
  }

  function ensureContext() {
    if (audioFailed || !AudioCtx) return null;
    if (!ctx) {
      try {
        var busCfg = getBusConfig();
        var limCfg = getLimiterConfigs();
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0.0 : busCfg.master;

        masterLimiter = createConfiguredLimiter(ctx, limCfg.master);
        if (masterLimiter) {
          masterGain.connect(masterLimiter);
          masterLimiter.connect(ctx.destination);
        } else {
          masterGain.connect(ctx.destination);
        }

        sfxBus = ctx.createGain();
        sfxBus.gain.value = busCfg.sfx;
        sfxLimiter = createConfiguredLimiter(ctx, limCfg.sfx);
        if (sfxLimiter) {
          sfxBus.connect(sfxLimiter);
          sfxLimiter.connect(masterGain);
        } else {
          sfxBus.connect(masterGain);
        }

        voiceBus = ctx.createGain();
        voiceBus.gain.value = busCfg.voice;
        voiceBus.connect(masterGain);

        bgmBus = ctx.createGain();
        bgmBus.gain.value = busCfg.bgm;
        bgmBus.connect(masterGain);

        if (typeof ctx.addEventListener === "function") {
          ctx.addEventListener("statechange", handleContextStateChange);
        } else {
          ctx.onstatechange = handleContextStateChange;
        }
      } catch (e) {
        audioFailed = true;
        ctx = null;
        masterGain = null;
        masterLimiter = null;
        sfxBus = null;
        sfxLimiter = null;
        voiceBus = null;
        bgmBus = null;
        return null;
      }
    }
    return ctx;
  }

  function isAudible() {
    return !!(!audioFailed && ctx && ctx.state === "running" && !muted && !isHidden);
  }

  function playTone(freq, startOffset, dur, type, vol, endFreq, destNode) {
    if (!isAudible()) return;
    try {
      var now = ctx.currentTime + (startOffset || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(destNode || sfxBus || masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) {}
  }

  function fadeOutOldestCall(now) {
    if (activeCallEntries.length === 0) return;
    var oldest = activeCallEntries.shift();
    if (!oldest) return;
    try {
      if (oldest.gain && oldest.gain.gain) {
        oldest.gain.gain.cancelScheduledValues(now);
        oldest.gain.gain.setTargetAtTime(0.0001, now, 0.006);
      }
      if (oldest.osc) {
        oldest.osc.stop(now + 0.025);
      }
    } catch (e) {}
  }

  function playFrogCall(stage, chainPitchMult, startOffset, inRain) {
    if (!isAudible()) return;
    try {
      var now = ctx.currentTime + (startOffset || 0);
      // 期限切れエントリを掃除
      for (var i = activeCallEntries.length - 1; i >= 0; i--) {
        if (activeCallEntries[i].endTime <= ctx.currentTime) {
          activeCallEntries.splice(i, 1);
        }
      }
      // 同時上限に達したら古い鳴き声をフェードアウトして最新段を優先
      while (activeCallEntries.length >= MAX_ACTIVE_CALLS) {
        fadeOutOldestCall(ctx.currentTime);
      }

      var mult = chainPitchMult || 1.0;

      var dur = stage <= 2 ? 0.08 : stage <= 4 ? 0.12 : stage <= 6 ? 0.18 : 0.42;
      var osc = ctx.createOscillator();
      var filter = ctx.createBiquadFilter();
      var gain = ctx.createGain();

      if (stage === 1 || stage === 2) {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520 * mult, now);
        osc.frequency.exponentialRampToValueAtTime(920 * mult, now + dur);
      } else if (stage === 3) {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(860 * mult, now);
        osc.frequency.exponentialRampToValueAtTime(1180 * mult, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(760 * mult, now + dur);
      } else if (stage === 4) {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520 * mult, now);
        osc.frequency.setValueAtTime(660 * mult, now + 0.055);
        osc.frequency.exponentialRampToValueAtTime(590 * mult, now + dur);
      } else if (stage === 5) {
        osc.type = "sawtooth";
        filter.type = "bandpass";
        filter.frequency.value = 650 * mult;
        filter.Q.value = 2.4;
        osc.frequency.setValueAtTime(280 * mult, now);
        osc.frequency.exponentialRampToValueAtTime(410 * mult, now + 0.07);
        osc.frequency.exponentialRampToValueAtTime(250 * mult, now + dur);
      } else if (stage === 6) {
        osc.type = "sawtooth";
        filter.type = "lowpass";
        filter.frequency.value = 980 * mult;
        osc.frequency.setValueAtTime(220 * mult, now);
        osc.frequency.exponentialRampToValueAtTime(340 * mult, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(190 * mult, now + dur);
      } else {
        osc.type = "triangle";
        filter.type = "bandpass";
        filter.frequency.value = 920;
        filter.Q.value = 1.6;
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(523.25, now + dur);
      }

      var peak = (stage >= 5 ? 0.17 : 0.14) * (inRain ? 1.15 : 1.0);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      if (stage >= 5) {
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(sfxBus || masterGain);

      var entry = { osc: osc, gain: gain, endTime: now + dur + 0.03 };
      activeCallEntries.push(entry);

      osc.start(now);
      osc.stop(now + dur + 0.03);
      osc.onended = function () {
        var idx = activeCallEntries.indexOf(entry);
        if (idx !== -1) activeCallEntries.splice(idx, 1);
      };
    } catch (e) {}
  }

  function clearHideSuspendTimer() {
    if (hideSuspendTimer !== null) {
      clearTimeout(hideSuspendTimer);
      hideSuspendTimer = null;
    }
  }

  function notifyUnlockedReady() {
    if (ctx && ctx.state === "running") {
      audioUnlocked = true;
    }
    var busCfg = getBusConfig();
    try {
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : busCfg.master, ctx.currentTime);
      }
    } catch (e) {}
    if (ctx && ctx.state === "running") {
      if (Kaeru.Bgm && typeof Kaeru.Bgm.onAudioUnlocked === "function") {
        Kaeru.Bgm.onAudioUnlocked();
      }
      if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioUnlocked === "function") {
        Kaeru.JiuVoice.onAudioUnlocked();
      }
    }
  }

  function resumeBgmIfAudible(reason) {
    if (!ctx || ctx.state !== "running") return;
    audioUnlocked = true;
    if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioUnlocked === "function") {
      Kaeru.JiuVoice.onAudioUnlocked();
    }
    if (!Kaeru.Bgm) return;
    var bgmState = typeof Kaeru.Bgm.getState === "function" ? Kaeru.Bgm.getState() : null;
    if (!bgmState || !bgmState.unlocked) {
      if (typeof Kaeru.Bgm.onAudioUnlocked === "function") {
        Kaeru.Bgm.onAudioUnlocked();
      }
    }
    if (muted || isHidden) return;
    if (reason === "unmute") {
      if (typeof Kaeru.Bgm.resumeFromMute === "function") {
        Kaeru.Bgm.resumeFromMute();
      }
    } else {
      if (typeof Kaeru.Bgm.onVisibilityChange === "function") {
        Kaeru.Bgm.onVisibilityChange(false);
      }
    }
  }

  function ensureRunningForPlayback(reason) {
    if (muted || isHidden || !ctx) return;
    if (ctx.state === "running") {
      resumeBgmIfAudible(reason);
      return;
    }
    if ((ctx.state === "suspended" || ctx.state === "interrupted") && typeof ctx.resume === "function") {
      try {
        var rp = ctx.resume();
        if (rp && typeof rp.then === "function") {
          rp.then(function () {
            if (ctx && ctx.state === "running") {
              audioUnlocked = true;
            }
            if (!muted && !isHidden && ctx && ctx.state === "running") {
              resumeBgmIfAudible(reason);
            }
          }, function () {});
        } else if (ctx.state === "running") {
          resumeBgmIfAudible(reason);
        }
      } catch (e) {}
    }
  }

  Kaeru.Audio = {
    unlock: function () {
      var c = ensureContext();
      if (!c) return;
      var busCfg = getBusConfig();
      try {
        if (masterGain && ctx) {
          masterGain.gain.setValueAtTime(muted ? 0 : busCfg.master, ctx.currentTime);
        }
        if ((c.state === "suspended" || c.state === "interrupted") && typeof c.resume === "function") {
          var p = c.resume();
          if (p && typeof p.then === "function") {
            p.then(function () {
              notifyUnlockedReady();
            }, function () {});
          } else if (c.state === "running") {
            notifyUnlockedReady();
          }
        } else if (c.state === "running") {
          notifyUnlockedReady();
        }
      } catch (e) {}
    },
    getContext: function () {
      return ctx;
    },
    ensureContext: ensureContext,
    getMasterGain: function () {
      return masterGain;
    },
    getMasterLimiter: function () {
      return masterLimiter;
    },
    getSfxBus: function () {
      return sfxBus;
    },
    getSfxLimiter: function () {
      return sfxLimiter;
    },
    getBgmBus: function () {
      return bgmBus;
    },
    getVoiceBus: function () {
      return voiceBus;
    },
    getLimitersForTest: function () {
      return {
        masterLimiter: masterLimiter,
        sfxLimiter: sfxLimiter
      };
    },
    getBusGains: function () {
      var busCfg = getBusConfig();
      return {
        master: masterGain ? masterGain.gain.value : (muted ? 0 : busCfg.master),
        sfx: sfxBus ? sfxBus.gain.value : busCfg.sfx,
        voice: voiceBus ? voiceBus.gain.value : busCfg.voice,
        bgm: bgmBus ? bgmBus.gain.value : busCfg.bgm
      };
    },
    isMuted: function () {
      return muted;
    },
    setMuted: function (m) {
      muted = !!m;
      Kaeru.Storage.setMuted(muted);
      var busCfg = getBusConfig();
      try {
        if (masterGain && ctx) {
          masterGain.gain.setTargetAtTime(muted ? 0 : busCfg.master, ctx.currentTime, 0.02);
        }
      } catch (e) {}
      if (muted) {
        this.stopRainLoop();
        if (Kaeru.Bgm && typeof Kaeru.Bgm.pauseForMute === "function") {
          Kaeru.Bgm.pauseForMute();
        }
        if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.stop === "function") {
          Kaeru.JiuVoice.stop(true);
        }
      } else {
        // ミュート解除時点で BGM 側のミュートフラグを即座に同期する
        if (Kaeru.Bgm && typeof Kaeru.Bgm.resumeFromMute === "function") {
          Kaeru.Bgm.resumeFromMute();
        }
        if (!isHidden && ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
          ensureRunningForPlayback("unmute");
        } else if (isAudible() && Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioResumed === "function") {
          Kaeru.JiuVoice.onAudioResumed();
        }
      }
    },
    handleVisibilityChange: function (hidden) {
      var nextHidden = !!hidden;
      if (nextHidden) {
        if (isHidden) return;
        visibilitySeq++;
        var hideSeq = visibilitySeq;
        clearHideSuspendTimer();
        var wasPlayingBgm = !!(Kaeru.Bgm && typeof Kaeru.Bgm.getState === "function" && Kaeru.Bgm.getState().playing);
        if (ctx && ctx.state === "running") {
          audioUnlocked = true;
        }
        isHidden = true;
        if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.stop === "function") {
          Kaeru.JiuVoice.stop(true);
        }
        if (Kaeru.Bgm && typeof Kaeru.Bgm.onVisibilityChange === "function") {
          Kaeru.Bgm.onVisibilityChange(true);
        }
        if (ctx && typeof ctx.suspend === "function" && ctx.state === "running") {
          var hideSec =
            Kaeru.BGM_CONFIG &&
            Kaeru.BGM_CONFIG.FADE_SEC &&
            typeof Kaeru.BGM_CONFIG.FADE_SEC.visibilityHide === "number"
              ? Kaeru.BGM_CONFIG.FADE_SEC.visibilityHide
              : 0.08;
          var doSuspend = function () {
            if (hideSeq !== visibilitySeq || !isHidden) return;
            if (ctx && typeof ctx.suspend === "function" && ctx.state === "running") {
              try {
                var sp = ctx.suspend();
                if (sp && typeof sp.then === "function") {
                  sp.then(function () {
                    if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioSuspended === "function") {
                      Kaeru.JiuVoice.onAudioSuspended();
                    }
                    if (!isHidden && !muted && audioUnlocked) {
                      ensureRunningForPlayback("visibility");
                    }
                  }, function () {});
                } else if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioSuspended === "function") {
                  Kaeru.JiuVoice.onAudioSuspended();
                }
              } catch (e) {}
            }
          };
          if (wasPlayingBgm && hideSec > 0) {
            hideSuspendTimer = setTimeout(function () {
              hideSuspendTimer = null;
              doSuspend();
            }, Math.ceil(hideSec * 1000));
          } else {
            doSuspend();
          }
        }
      } else {
        visibilitySeq++;
        clearHideSuspendTimer();
        isHidden = false;
        // AudioContext の再開可否にかかわらず BGM の非表示フラグを必ず解除する
        if (Kaeru.Bgm && typeof Kaeru.Bgm.onVisibilityChange === "function") {
          Kaeru.Bgm.onVisibilityChange(false);
        }
        if (!muted && audioUnlocked && ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
          ensureRunningForPlayback("visibility");
        } else if (isAudible() && Kaeru.JiuVoice && typeof Kaeru.JiuVoice.onAudioResumed === "function") {
          Kaeru.JiuVoice.onAudioResumed();
        }
      }
    },
    isHidden: function () {
      return isHidden;
    },
    isAudible: isAudible,
    setBpm: setBpm,
    getCurrentBpm: function () { return currentBpm; },
    getBeatState: getBeatState,
    resetBeatClock: resetBeatClock,
    getLastAudioEventBeatPhase: function () { return lastAudioEventBeatPhase; },
    getConfig: function () {
      return {
        bpm: currentBpm,
        baseBpm: BEAT_BPM,
        hitDelaySec: HIT_DELAY_SEC,
        hitDurSec: HIT_DUR_SEC,
        callDelaySec: CALL_DELAY_SEC,
        maxActiveCalls: MAX_ACTIVE_CALLS,
        pentatonicFreqs: PENTATONIC_FREQS.slice()
      };
    },
    getMergeAudioLog: function () { return mergeAudioLog.slice(); },
    resetMergeAudioLog: function () { mergeAudioLog.length = 0; },
    playOpeningCue: function () {
      playTone(440, 0, 0.12, "sine", 0.07, 523.25);
      playTone(659.25, 0.08, 0.18, "sine", 0.07, 783.99);
    },
    playDrop: function () {
      // 水面へぽとん
      playTone(430, 0, 0.085, "sine", 0.08, 250);
    },
    playFastDrop: function () {
      playTone(540, 0, 0.07, "sine", 0.06, 300);
    },
    playLand: function (stage) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
        playTone(135, 0, 0.075, "sine", 0.08, 92);
        return;
      }
      var base = 185 - stage * 14;
      playTone(base, 0, 0.065, "sine", 0.075, base * 0.72);
    },
    playPoke: function (stage) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
        playTone(230, 0, 0.065, "sine", 0.055, 290);
        return;
      }
      // 盤面玉つつき用のぷにっ音
      var f = 360 - stage * 22;
      playTone(f, 0, 0.07, "sine", 0.065, f * 1.38);
    },
    playMossCrack: function () {
      // 苔玉耐久2→1：小さな水滴音
      playTone(620, 0, 0.075, "sine", 0.09, 880);
    },
    playMossBloom: function () {
      // 苔玉開花消滅（+120）：柔らかな睡蓮開花チャイム
      playTone(659.25, 0, 0.14, "sine", 0.11, 880);
      playTone(987.77, 0.05, 0.18, "triangle", 0.09, 1318.51);
    },
    playSquallDrop: function () {
      // 通り雨の玉の軽い雨粒音
      playTone(540, 0, 0.065, "sine", 0.07, 360);
    },
    playSpill: function () {
      // こぼれ（責めない柔らかな水音）
      playTone(340, 0, 0.14, "sine", 0.09, 175);
      playTone(230, 0.07, 0.14, "sine", 0.07, 140);
    },
    playTierUp: function (tier) {
      var base = CHORD_FREQS[Math.min(CHORD_FREQS.length - 1, Math.max(0, tier))];
      playTone(base, 0, 0.18, "sine", 0.09);
      playTone(base * 1.25, 0.07, 0.24, "triangle", 0.07);
    },
    playMerge: function (stage, chain, isFirstInMatch, inRain, isLeapfrog) {
      lastAudioEventBeatPhase = getBeatState().beatPhase;
      var idx = Math.min(PENTATONIC_FREQS.length - 1, Math.max(0, (chain || 1) - 1));
      var marimbaFreq = PENTATONIC_FREQS[idx];
      mergeAudioLog.push({
        stage: stage,
        chain: chain || 1,
        freq: marimbaFreq,
        hitDelaySec: HIT_DELAY_SEC,
        hitDurSec: HIT_DUR_SEC,
        callDelaySec: CALL_DELAY_SEC,
        isLeapfrog: !!isLeapfrog
      });
      if (mergeAudioLog.length > 64) mergeAudioLog.shift();
      if (!isAudible()) return;
      playTone(marimbaFreq, HIT_DELAY_SEC, HIT_DUR_SEC, "sine", 0.2, marimbaFreq * 1.015);
      playTone(marimbaFreq * 2, HIT_DELAY_SEC, 0.08, "triangle", 0.06);
      if (isLeapfrog) {
        playTone(marimbaFreq * 1.5, 0.02, 0.16, "triangle", 0.11);
      }

      var pitchMult = marimbaFreq / PENTATONIC_FREQS[0];
      playFrogCall(stage, pitchMult, CALL_DELAY_SEC, inRain);

      if (isFirstInMatch && stage >= 3) {
        playTone(marimbaFreq * 1.25, 0.05, 0.22, "sine", 0.1);
      }
      if (inRain) {
        this.duckRain(0.13);
      }
    },
    playRainUnlock: function () {
      playTone(740, 0, 0.16, "sine", 0.14, 1180);
      playTone(1180, 0.05, 0.18, "sine", 0.1);
    },
    startRainLoop: function () {
      if (!isAudible() || rainSourceNode) return;
      try {
        rainPausedForChorus = false;
        var bufSize = ctx.sampleRate * 2;
        var buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        var data = buffer.getChannelData(0);
        for (var i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * 0.6;
        }
        var src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        var bandpass = ctx.createBiquadFilter();
        bandpass.type = "bandpass";
        bandpass.frequency.value = 1850;
        bandpass.Q.value = 0.7;

        var rainCfg = getRainGainConfig();
        var now = ctx.currentTime;
        var g = ctx.createGain();
        g.gain.value = rainCfg.base;

        // 発話ダッキング用 rainGainNode と、フェードイン／合体SEダック／大合唱一時停止用 rainEnvGainNode を分離
        var envG = ctx.createGain();
        envG.gain.setValueAtTime(0.001, now);
        envG.gain.linearRampToValueAtTime(1.0, now + 0.22);

        src.connect(bandpass);
        bandpass.connect(g);
        g.connect(envG);
        envG.connect(sfxBus || masterGain);
        src.start();

        rainSourceNode = src;
        rainGainNode = g;
        rainEnvGainNode = envG;

        // onRainStart() で startRainLoop() より先に発話ダッキング予約が入っていた場合は即座に反映
        var atkTc = Math.max(0.005, rainCfg.attackSec * rainCfg.tcRatio);
        var relTc = Math.max(0.005, rainCfg.releaseSec * rainCfg.tcRatio);
        if (rainVoiceDuckWindow && now < rainVoiceDuckWindow.endCtxTime - 1e-6) {
          var tStart = Math.max(now, rainVoiceDuckWindow.startCtxTime);
          var tEnd = Math.max(tStart, rainVoiceDuckWindow.endCtxTime);
          g.gain.setValueAtTime(rainCfg.base, now);
          if (typeof g.gain.setTargetAtTime === "function") {
            g.gain.setTargetAtTime(rainCfg.duck, tStart, atkTc);
            g.gain.setTargetAtTime(rainCfg.base, tEnd, relTc);
          } else {
            g.gain.value = rainCfg.duck;
          }
        } else if (rainVoiceDuckActive) {
          g.gain.setValueAtTime(rainCfg.duck, now);
        }
      } catch (e) {}
    },
    duckRain: function (sec) {
      if (!rainEnvGainNode || !ctx || rainPausedForChorus) return;
      try {
        var rainCfg = getRainGainConfig();
        var duckRatio = Math.max(0.01, Math.min(1.0, 0.012 / Math.max(0.001, rainCfg.base)));
        var now = ctx.currentTime;
        rainEnvGainNode.gain.cancelScheduledValues(now);
        rainEnvGainNode.gain.setTargetAtTime(duckRatio, now, 0.015);
        rainEnvGainNode.gain.setTargetAtTime(1.0, now + (sec || 0.12), 0.04);
      } catch (e) {}
    },
    scheduleRainVoiceDucking: function (startCtxTime, endCtxTime) {
      var now = ctx ? ctx.currentTime : 0;
      var tStart = typeof startCtxTime === "number" && isFinite(startCtxTime) ? Math.max(now, startCtxTime) : now;
      var tEnd = typeof endCtxTime === "number" && isFinite(endCtxTime) ? Math.max(tStart, endCtxTime) : tStart;
      rainVoiceDuckActive = false;
      rainVoiceDuckWindow = { startCtxTime: tStart, endCtxTime: tEnd };
      if (!rainGainNode || !ctx) return;
      try {
        var rainCfg = getRainGainConfig();
        var atkTc = Math.max(0.005, rainCfg.attackSec * rainCfg.tcRatio);
        var relTc = Math.max(0.005, rainCfg.releaseSec * rainCfg.tcRatio);
        if (typeof rainGainNode.gain.cancelScheduledValues === "function") {
          rainGainNode.gain.cancelScheduledValues(now);
        }
        if (typeof rainGainNode.gain.setTargetAtTime === "function") {
          rainGainNode.gain.setTargetAtTime(rainCfg.duck, tStart, atkTc);
          rainGainNode.gain.setTargetAtTime(rainCfg.base, tEnd, relTc);
        } else {
          rainGainNode.gain.value = rainCfg.duck;
        }
      } catch (e) {}
    },
    cancelRainVoiceDucking: function (atCtxTime) {
      var hadDuck = !!(rainVoiceDuckActive || rainVoiceDuckWindow);
      rainVoiceDuckActive = false;
      rainVoiceDuckWindow = null;
      if (!hadDuck || !rainGainNode || !ctx) return;
      try {
        var rainCfg = getRainGainConfig();
        var relTc = Math.max(0.005, rainCfg.releaseSec * rainCfg.tcRatio);
        var now = typeof atCtxTime === "number" && isFinite(atCtxTime) ? atCtxTime : ctx.currentTime;
        if (typeof rainGainNode.gain.cancelScheduledValues === "function") {
          rainGainNode.gain.cancelScheduledValues(now);
        }
        if (typeof rainGainNode.gain.setTargetAtTime === "function") {
          rainGainNode.gain.setTargetAtTime(rainCfg.base, now, relTc);
        } else {
          rainGainNode.gain.value = rainCfg.base;
        }
      } catch (e) {}
    },
    setRainVoiceDucking: function (active) {
      var next = !!active;
      if (!next) {
        this.cancelRainVoiceDucking();
        return;
      }
      if (rainVoiceDuckActive && !rainVoiceDuckWindow) return;
      rainVoiceDuckActive = true;
      rainVoiceDuckWindow = null;
      if (!rainGainNode || !ctx) return;
      try {
        var rainCfg = getRainGainConfig();
        var now = ctx.currentTime;
        if (typeof rainGainNode.gain.cancelScheduledValues === "function") {
          rainGainNode.gain.cancelScheduledValues(now);
        }
        if (typeof rainGainNode.gain.setTargetAtTime === "function") {
          rainGainNode.gain.setTargetAtTime(rainCfg.duck, now, Math.max(0.005, rainCfg.attackSec * rainCfg.tcRatio));
        } else {
          rainGainNode.gain.value = rainCfg.duck;
        }
      } catch (e) {}
    },
    getRainVoiceDuckState: function () {
      var rainCfg = getRainGainConfig();
      var now = ctx ? ctx.currentTime : null;
      var winActive = false;
      if (rainVoiceDuckWindow) {
        if (now === null || now < rainVoiceDuckWindow.endCtxTime - 1e-6) {
          winActive = true;
        } else {
          rainVoiceDuckWindow = null;
        }
      }
      var effActive = winActive || rainVoiceDuckActive;
      return {
        active: effActive,
        rainLoopActive: !!rainSourceNode,
        baseGain: rainCfg.base,
        duckGain: rainCfg.duck,
        targetGain: effActive ? rainCfg.duck : rainCfg.base,
        attackSec: rainCfg.attackSec,
        releaseSec: rainCfg.releaseSec,
        rainGainNode: rainGainNode,
        rainEnvGainNode: rainEnvGainNode,
        rainSourceNode: rainSourceNode,
        window: rainVoiceDuckWindow ? { startCtxTime: rainVoiceDuckWindow.startCtxTime, endCtxTime: rainVoiceDuckWindow.endCtxTime } : null
      };
    },
    pauseRainForChorus: function () {
      rainPausedForChorus = true;
      if (!rainEnvGainNode || !ctx) return;
      try {
        var now = ctx.currentTime;
        rainEnvGainNode.gain.cancelScheduledValues(now);
        rainEnvGainNode.gain.setTargetAtTime(0.0001, now, 0.012);
      } catch (e) {}
    },
    resumeRainAfterChorus: function () {
      rainPausedForChorus = false;
      if (!rainEnvGainNode || !ctx || muted) return;
      try {
        var now = ctx.currentTime;
        rainEnvGainNode.gain.cancelScheduledValues(now);
        rainEnvGainNode.gain.setTargetAtTime(1.0, now, 0.05);
      } catch (e) {}
    },
    stopRainLoop: function () {
      rainPausedForChorus = false;
      try {
        if (rainEnvGainNode && ctx) {
          var now = ctx.currentTime;
          rainEnvGainNode.gain.setTargetAtTime(0.0001, now, 0.08);
        }
        if (rainSourceNode) {
          var s = rainSourceNode;
          setTimeout(function () {
            try { s.stop(); } catch (e) {}
          }, 220);
        }
      } catch (e) {}
      rainSourceNode = null;
      rainGainNode = null;
      rainEnvGainNode = null;
    },
    isRainLoopActive: function () {
      return !!rainSourceNode;
    },
    playBubble: function () {
      playTone(420 + Math.random() * 260, 0, 0.075, "sine", 0.06, 980);
    },
    playPetitChorus: function (stages) {
      if (!isAudible()) return;
      var list = Array.isArray(stages) && stages.length > 0 ? stages : [3, 4, 5];
      var offsets = [0.18, 0.32, 0.46];
      var mults = [1.0, 1.15, 1.25];
      for (var i = 0; i < Math.min(3, list.length); i++) {
        playFrogCall(list[i], mults[i], offsets[i], false);
      }
    },
    playGrandChorusSolo: function () {
      if (!isAudible()) return;
      playTone(261.63, 0.02, 0.48, "sine", 0.14);
      playFrogCall(7, 1.0, 0.04, false);
    },
    playGrandChorusBeatNote: function (stage, beatIndex) {
      if (!isAudible()) return;
      var notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
      var st = Math.max(1, Math.min(7, stage || 1));
      var freq = notes[(st - 1) % notes.length];
      playTone(freq, 0, 0.28, "sine", 0.09);
      if (beatIndex % 2 === 0 || st >= 5) {
        playFrogCall(st, 1.0 + ((beatIndex % 3) * 0.1), 0.01, false);
      }
    },
    playShortGrandChorus: function () {
      if (!isAudible()) return;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        playTone(notes[i], i * 0.09, 0.34, "triangle", 0.09);
      }
      playFrogCall(7, 1.0, 0.03, false);
      playFrogCall(5, 1.12, 0.24, false);
      playFrogCall(3, 1.2, 0.42, false);
    },
    playDeparture: function () {
      if (!isAudible()) return;
      playTone(523.25, 0, 0.22, "sine", 0.13);
      playTone(659.25, 0.07, 0.24, "sine", 0.12);
      playTone(783.99, 0.14, 0.28, "triangle", 0.11);
      playTone(1046.5, 0.22, 0.45, "sine", 0.12);
    },
    playLifeRecover: function () {
      if (!isAudible()) return;
      playTone(587.33, 0, 0.16, "sine", 0.11, 783.99);
      playTone(880.0, 0.08, 0.22, "sine", 0.10, 1046.5);
    },
    playFinishChime: function () {
      playTone(659.25, 0, 0.32, "sine", 0.13);
      playTone(987.77, 0.09, 0.42, "sine", 0.11);
      playTone(1318.51, 0.18, 0.55, "sine", 0.09);
    },
    vibrate: function (kind) {
      if (!isAndroid || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
      try {
        if (kind === "chain2") navigator.vibrate(20);
        else if (kind === "chain3") navigator.vibrate([20, 30, 25]);
        else if (kind === "milestone") navigator.vibrate(30);
        else if (kind === "grand") navigator.vibrate([45, 110, 20, 40, 20, 40, 20]);
      } catch (e) {}
    }
  };
})(window);
