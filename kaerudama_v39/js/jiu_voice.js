(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * ジウ応援ボイス＆チャープ音モジュール ＋ 全経路共通発話ポリシー（v3.7・MUSIC_VOICE_AGY.md B-2 / B-3 / C-2 / C-3 / C-4 準拠）
   * - 起動時に assets/jiu_voices.json（全60本）と assets/jiu_voices.mp3 を非ブロッキング取得・デコード
   * - 全経路（JiuAnim.say / JiuVoice.play / 再戦またぎ）で単一の発話ポリシー（Kaeru.SpeechPolicy）を共有
   * - 実音声の開始・終了時刻を基準に、4種の最小間隔・単一排他・BGM/ノッチ/雨音の AudioParam オートメーションを予約
   * - リザルト音声は取得・デコード中に保留し、成功時は同一リザルト表示中なら1回だけ実音声再生、失敗確定時は1回だけチャープ再生、再戦時は破棄
   */

  var MAX_ACTIVE_CHIRPS = 1;
  var MAX_PEAK_GAIN = 0.13;
  var PREEMPT_FADE_SEC = 0.015;
  var POLICY_EPS = 1e-6;
  var RESULT_FORCE_TOKEN = {};
  var RESULT_LINE_IDS = {
    result_record: true,
    result_chorus: true,
    result_smile: true,
    result_relief: true
  };

  var forceChirp = false;
  var spriteRegistry = {}; // 手動登録オーバーライド用: lineId -> AudioBuffer

  // 実音声スプライト管理
  var spritePreloadStarted = false;
  var spriteDecodeInFlight = false;
  var spriteStatus = "idle"; // "idle" | "fetching_manifest" | "fetching_audio" | "fetched" | "decoding" | "ready" | "error"
  var spriteSegments = null; // { [lineId]: { start, duration } }
  var spriteRawBuffer = null; // ArrayBuffer (デコード完了で解放)
  var spriteBuffer = null; // Decoded AudioBuffer

  // リザルト音声ロード待ち保留（指示6）
  var pendingResultVoice = null; // { lineId, opts, consumed }

  var activeChirp = null; // { token, masterGain, oscs, baseStartCtxTime, endCtxTime, lineId, layer, priority, mode }
  var playTokenSeq = 0;

  var playedCount = 0;
  var suppressedCount = 0;
  var lastLineId = null;
  var playLog = [];

  function getPolicyConfig() {
    var cfg = Kaeru.JIU_PRESENTATION || {};
    return {
      windowSec: typeof cfg.SPEECH_WINDOW_SEC === "number" ? cfg.SPEECH_WINDOW_SEC : 60.0,
      fullWindowMax: typeof cfg.SPEECH_FULL_WINDOW_MAX === "number" ? cfg.SPEECH_FULL_WINDOW_MAX : 10,
      shortWindowMax: typeof cfg.SPEECH_SHORT_WINDOW_MAX === "number" ? cfg.SPEECH_SHORT_WINDOW_MAX : 10,
      totalWindowMax: typeof cfg.SPEECH_TOTAL_WINDOW_MAX === "number" ? cfg.SPEECH_TOTAL_WINDOW_MAX : 18,
      highPriorityThreshold: typeof cfg.SPEECH_HIGH_PRIORITY_THRESHOLD === "number" ? cfg.SPEECH_HIGH_PRIORITY_THRESHOLD : 90,
      fullToFullMinSec: typeof cfg.SPEECH_FULL_TO_FULL_MIN_SEC === "number" ? cfg.SPEECH_FULL_TO_FULL_MIN_SEC : 2.5,
      highPriorityMinSec: typeof cfg.SPEECH_HIGH_PRIORITY_MIN_INTERVAL_SEC === "number" ? cfg.SPEECH_HIGH_PRIORITY_MIN_INTERVAL_SEC : 0.8,
      shortToShortMinSec: typeof cfg.SPEECH_SHORT_TO_SHORT_MIN_SEC === "number" ? cfg.SPEECH_SHORT_TO_SHORT_MIN_SEC : 2.8,
      fullToShortMinSec: typeof cfg.SPEECH_FULL_TO_SHORT_MIN_SEC === "number" ? cfg.SPEECH_FULL_TO_SHORT_MIN_SEC : 2.0,
      shortToFullMinSec: typeof cfg.SPEECH_SHORT_TO_FULL_MIN_SEC === "number" ? cfg.SPEECH_SHORT_TO_FULL_MIN_SEC : 0.8,
      preemptPriorityDiff: typeof cfg.SPEECH_PREEMPT_PRIORITY_DIFF === "number" ? cfg.SPEECH_PREEMPT_PRIORITY_DIFF : 15,
      defaultIdCooldownSec: typeof cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC === "number" ? cfg.SPEECH_DEFAULT_ID_COOLDOWN_SEC : 14.0,
      categoryRecentExclude: typeof cfg.SPEECH_CATEGORY_RECENT_EXCLUDE === "number" ? cfg.SPEECH_CATEGORY_RECENT_EXCLUDE : 2
    };
  }

  function getSpriteConfig() {
    var cfg = Kaeru.JIU_VOICE_SPRITE || {};
    return {
      manifestSrc: cfg.manifestSrc || "assets/jiu_voices.json",
      audioSrc: cfg.audioSrc || "assets/jiu_voices.mp3",
      spriteGain: typeof cfg.spriteGain === "number" && isFinite(cfg.spriteGain) ? cfg.spriteGain : 0.90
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

  function isAudioReadyForPlayback() {
    if (!Kaeru.Audio || typeof Kaeru.Audio.isAudible !== "function" || !Kaeru.Audio.isAudible()) {
      return false;
    }
    var ctx = getAudioCtx();
    var voiceBus = typeof Kaeru.Audio.getVoiceBus === "function" ? Kaeru.Audio.getVoiceBus() : null;
    return !!(ctx && voiceBus);
  }

  function shuffleArray(arr) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  // =========================================================================
  // 全経路共通発話ポリシー（Kaeru.SpeechPolicy：単一基準時計・枠・4種間隔・ID CD・カテゴリ履歴）
  // =========================================================================
  var policyState = {
    clockSec: 0,
    clockBaseSec: 0,
    clockAnchorSec: null,
    activeSpeech: null, // { id, layer, category, priority, startSec, endSec, startCtxTime, endCtxTime, isAudio }
    lastFullStartSec: -999,
    lastFullEndSec: -999,
    lastShortStartSec: -999,
    lastShortEndSec: -999,
    lastAnySpeechEndSec: -999,
    lastIdleSaidAtSec: -999,
    lastSaidAtSec: {},
    saidCounts: {},
    recentPlayTimesSec: [],
    recentFullTimesSec: [],
    recentShortTimesSec: [],
    categoryRecentIds: {},
    categoryBags: {},
    totalCommitted: 0,
    lastLineId: null,
    lastLayer: null,
    listeners: []
  };

  function syncPolicyClock() {
    var perfSec = getPerfSec();
    if (policyState.clockAnchorSec === null) {
      policyState.clockBaseSec = policyState.clockSec;
      policyState.clockAnchorSec = perfSec;
      return policyState.clockSec;
    }
    if (perfSec < policyState.clockAnchorSec) {
      policyState.clockBaseSec = policyState.clockSec;
      policyState.clockAnchorSec = perfSec;
      return policyState.clockSec;
    }
    policyState.clockSec = policyState.clockBaseSec + (perfSec - policyState.clockAnchorSec);
    return policyState.clockSec;
  }

  function pruneWindow(arr, cutoff) {
    while (arr.length > 0 && arr[0] <= cutoff + POLICY_EPS) {
      arr.shift();
    }
  }

  function expirePolicyActiveIfNeeded(nowSec) {
    if (!policyState.activeSpeech) return false;
    var act = policyState.activeSpeech;
    if (act.isAudio && typeof act.endCtxTime === "number" && isFinite(act.endCtxTime)) {
      var ctx = getAudioCtx();
      if (ctx && typeof ctx.currentTime === "number" && isFinite(ctx.currentTime)) {
        if (ctx.currentTime + POLICY_EPS >= act.endCtxTime) {
          policyState.activeSpeech = null;
          return true;
        }
        return false;
      }
    }
    if (nowSec + POLICY_EPS >= act.endSec) {
      policyState.activeSpeech = null;
      return true;
    }
    return false;
  }

  function getCategoryMemberIds(category) {
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var keys = Object.keys(lines);
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var def = lines[keys[i]];
      if (def && def.category === category) {
        out.push(keys[i]);
      }
    }
    return out;
  }

  function getCategorySize(category, candidateIds) {
    if (Array.isArray(candidateIds) && candidateIds.length > 0) {
      var uniq = {};
      var cnt = 0;
      for (var i = 0; i < candidateIds.length; i++) {
        if (!uniq[candidateIds[i]]) {
          uniq[candidateIds[i]] = true;
          cnt++;
        }
      }
      return cnt;
    }
    var members = getCategoryMemberIds(category);
    return Math.max(1, members.length);
  }

  function getLineCooldownSec(lineId, overrideSec) {
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var lineDef = lines[lineId];
    if (lineDef) {
      return typeof lineDef.cooldownSec === "number" ? lineDef.cooldownSec : getPolicyConfig().defaultIdCooldownSec;
    }
    if (typeof overrideSec === "number" && isFinite(overrideSec)) return overrideSec;
    return getPolicyConfig().defaultIdCooldownSec;
  }

  function getLineMaxPerMatch(lineId, overrideMax) {
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var lineDef = lines[lineId];
    if (lineDef) {
      return typeof lineDef.maxPerMatch === "number" ? lineDef.maxPerMatch : 0;
    }
    if (typeof overrideMax === "number" && isFinite(overrideMax)) return overrideMax;
    return 0;
  }

  function resolveCanonicalLineSpec(lineId, fallbackOpts) {
    fallbackOpts = fallbackOpts || {};
    var lines = Kaeru.JIU_SPEECH_LINES || {};
    var lineDef = typeof lineId === "string" && Object.prototype.hasOwnProperty.call(lines, lineId) ? lines[lineId] : null;
    if (lineDef) {
      return {
        lineId: lineDef.id || lineId,
        layer: lineDef.layer || "full",
        category: lineDef.category || lineId,
        priority: typeof lineDef.priority === "number" ? lineDef.priority : (lineDef.layer === "short" ? 25 : 60),
        cooldownSec: typeof lineDef.cooldownSec === "number" ? lineDef.cooldownSec : getPolicyConfig().defaultIdCooldownSec,
        maxPerMatch: typeof lineDef.maxPerMatch === "number" ? lineDef.maxPerMatch : 0,
        defined: true
      };
    }
    var layer = typeof fallbackOpts.layer === "string" ? fallbackOpts.layer : "full";
    return {
      lineId: lineId,
      layer: layer,
      category: typeof fallbackOpts.category === "string" ? fallbackOpts.category : lineId,
      priority: typeof fallbackOpts.priority === "number" ? fallbackOpts.priority : (layer === "short" ? 25 : 60),
      cooldownSec: typeof fallbackOpts.cooldownSec === "number" ? fallbackOpts.cooldownSec : getPolicyConfig().defaultIdCooldownSec,
      maxPerMatch: typeof fallbackOpts.maxPerMatch === "number" ? fallbackOpts.maxPerMatch : 0,
      defined: false
    };
  }

  function isLineOnCooldown(lineId, nowSec, overrideCdSec) {
    var lastAt = policyState.lastSaidAtSec[lineId];
    if (lastAt === undefined) return false;
    var cdSec = getLineCooldownSec(lineId, overrideCdSec);
    return nowSec - lastAt + POLICY_EPS < cdSec;
  }

  function isLineMaxedOut(lineId, overrideMax) {
    var maxPer = getLineMaxPerMatch(lineId, overrideMax);
    if (maxPer <= 0) return false;
    return (policyState.saidCounts[lineId] || 0) >= maxPer;
  }

  function recordCategoryHistory(category, lineId) {
    if (!category || !lineId) return;
    var keep = getPolicyConfig().categoryRecentExclude;
    var hist = policyState.categoryRecentIds[category] || [];
    hist.push(lineId);
    while (hist.length > keep) {
      hist.shift();
    }
    policyState.categoryRecentIds[category] = hist;
  }

  /**
   * カテゴリ選出（指示4・MUSIC_VOICE_AGY.md C-2 例外準拠）
   * - 候補3以上：直近2回禁止＋同一ID CD(14s)＋試合上限を厳守。許可候補が尽きたら null（抑止、禁止IDへフォールバックしない）
   * - 候補2以下（rebirth5plus 等）：同一ID CD(14s) と試合上限を満たす場合に限り直近2回禁止を緩和（直前と異なる候補を優先し、両方CD中なら null で抑止）
   */
  function pickCategoryLine(category, candidateIds, nowSecOpt) {
    if (!Array.isArray(candidateIds) || candidateIds.length === 0) return null;
    var nowSec = typeof nowSecOpt === "number" && isFinite(nowSecOpt) ? nowSecOpt : syncPolicyClock(0);

    var uniqueIds = [];
    for (var u = 0; u < candidateIds.length; u++) {
      if (uniqueIds.indexOf(candidateIds[u]) === -1) uniqueIds.push(candidateIds[u]);
    }
    if (uniqueIds.length === 0) return null;

    var hist = policyState.categoryRecentIds[category] || [];

    // 候補1つ：CD と試合上限を満たせば許可、それ以外は抑止
    if (uniqueIds.length === 1) {
      var solo = uniqueIds[0];
      if (isLineOnCooldown(solo, nowSec) || isLineMaxedOut(solo)) return null;
      return solo;
    }

    // 候補2つ（C-2 例外）：CDと上限を満たす候補のみ対象とし、直前ID以外を優先。全滅なら抑止
    if (uniqueIds.length === 2) {
      var eligible2 = [];
      for (var e = 0; e < uniqueIds.length; e++) {
        if (!isLineOnCooldown(uniqueIds[e], nowSec) && !isLineMaxedOut(uniqueIds[e])) {
          eligible2.push(uniqueIds[e]);
        }
      }
      if (eligible2.length === 0) return null;
      if (eligible2.length === 1) return eligible2[0];
      var lastId = hist.length > 0 ? hist[hist.length - 1] : null;
      var nonLast = eligible2.filter(function (id) { return id !== lastId; });
      if (nonLast.length > 0) {
        return nonLast[Math.floor(Math.random() * nonLast.length)];
      }
      return eligible2[Math.floor(Math.random() * eligible2.length)];
    }

    // 候補3つ以上：直近2回禁止＋同一ID CD＋試合上限を厳守。尽きたら null（禁止IDへのフォールバック禁止）
    var pol = getPolicyConfig();
    var forbidden = pol.categoryRecentExclude > 0 ? hist.slice(-pol.categoryRecentExclude) : [];

    var bag = policyState.categoryBags[category];
    if (!Array.isArray(bag) || bag.length === 0) {
      bag = shuffleArray(uniqueIds);
      policyState.categoryBags[category] = bag;
    }

    var pickIdx = -1;
    var i;
    for (i = 0; i < bag.length; i++) {
      var cid = bag[i];
      if (uniqueIds.indexOf(cid) === -1) continue;
      if (forbidden.indexOf(cid) !== -1) continue;
      if (isLineOnCooldown(cid, nowSec) || isLineMaxedOut(cid)) continue;
      pickIdx = i;
      break;
    }

    if (pickIdx === -1) {
      bag = shuffleArray(uniqueIds);
      policyState.categoryBags[category] = bag;
      for (i = 0; i < bag.length; i++) {
        var cid2 = bag[i];
        if (forbidden.indexOf(cid2) !== -1) continue;
        if (isLineOnCooldown(cid2, nowSec) || isLineMaxedOut(cid2)) continue;
        pickIdx = i;
        break;
      }
    }

    if (pickIdx === -1) return null;
    return bag[pickIdx];
  }

  function evaluateSpeechInternal(req, nowSecOpt, forceToken) {
    var pol = getPolicyConfig();
    var nowSec = typeof nowSecOpt === "number" && isFinite(nowSecOpt) ? nowSecOpt : syncPolicyClock(0);
    expirePolicyActiveIfNeeded(nowSec);

    var spec = resolveCanonicalLineSpec(req.lineId, req);
    var lineId = spec.lineId;
    var layer = spec.layer;
    var isShort = layer === "short";
    var category = spec.category;
    var priority = spec.priority;

    // 通常経路のオプションによる CD・直近ID・枠・割込み条件の解除を全面禁止し、リザルト専用経路のみ許可
    var isResultForced = forceToken === RESULT_FORCE_TOKEN && !!RESULT_LINE_IDS[lineId];
    var forcePreempt = isResultForced;
    var bypassCap = priority >= pol.highPriorityThreshold || isResultForced;
    var bypassCooldown = isResultForced;
    var bypassRecent = isResultForced;

    // 1. 同一ID試合上限
    if (isLineMaxedOut(lineId, spec.maxPerMatch)) {
      return { ok: false, reason: "max_per_match", nowSec: nowSec };
    }

    // 2. 同一IDクールダウン（標準14s / pinch=25s）
    if (!bypassCooldown && isLineOnCooldown(lineId, nowSec, spec.cooldownSec)) {
      return { ok: false, reason: "id_cooldown", nowSec: nowSec };
    }

    // 3. カテゴリ内直近2回禁止（候補3つ以上のみ厳格適用。候補2つ以下はC-2例外により14s CD＋最小間隔で許可）
    var catSize = getCategorySize(category);
    if (!bypassRecent && !forcePreempt && catSize >= 3 && pol.categoryRecentExclude > 0) {
      var hist = policyState.categoryRecentIds[category] || [];
      var recent = hist.slice(-pol.categoryRecentExclude);
      if (recent.indexOf(lineId) !== -1) {
        return { ok: false, reason: "category_recent", nowSec: nowSec };
      }
    }

    // 4. 60秒スライディング2枠クォータ（フル10 / ショート10 / 合算18、優先度90以上バイパス）
    var cutoff = nowSec - pol.windowSec;
    pruneWindow(policyState.recentPlayTimesSec, cutoff);
    pruneWindow(policyState.recentFullTimesSec, cutoff);
    pruneWindow(policyState.recentShortTimesSec, cutoff);

    if (!bypassCap) {
      if (policyState.recentPlayTimesSec.length >= pol.totalWindowMax) {
        return { ok: false, reason: "total_cap", nowSec: nowSec };
      }
      if (isShort && policyState.recentShortTimesSec.length >= pol.shortWindowMax) {
        return { ok: false, reason: "short_cap", nowSec: nowSec };
      }
      if (!isShort && policyState.recentFullTimesSec.length >= pol.fullWindowMax) {
        return { ok: false, reason: "full_cap", nowSec: nowSec };
      }
    }

    // 5. 単一チャンネル排他 & 4種の最小間隔（実音声の開始・終了時刻基準）
    var didPreempt = false;
    if (policyState.activeSpeech) {
      if (!forcePreempt && priority < policyState.activeSpeech.priority + pol.preemptPriorityDiff) {
        return { ok: false, reason: "active_busy", nowSec: nowSec };
      }
      didPreempt = true;
    } else if (!forcePreempt) {
      if (isShort) {
        if (policyState.lastShortStartSec > -900 && nowSec - policyState.lastShortStartSec + POLICY_EPS < pol.shortToShortMinSec) {
          return { ok: false, reason: "short_to_short", nowSec: nowSec };
        }
        if (policyState.lastFullEndSec > -900 && nowSec - policyState.lastFullEndSec + POLICY_EPS < pol.fullToShortMinSec) {
          return { ok: false, reason: "full_to_short", nowSec: nowSec };
        }
      } else {
        var minFullGap = priority >= pol.highPriorityThreshold ? pol.highPriorityMinSec : pol.fullToFullMinSec;
        if (policyState.lastFullEndSec > -900 && nowSec - policyState.lastFullEndSec + POLICY_EPS < minFullGap) {
          return { ok: false, reason: "full_to_full", nowSec: nowSec };
        }
        if (policyState.lastShortEndSec > -900 && nowSec - policyState.lastShortEndSec + POLICY_EPS < pol.shortToFullMinSec) {
          return { ok: false, reason: "short_to_full", nowSec: nowSec };
        }
      }
    }

    return {
      ok: true,
      didPreempt: didPreempt,
      forcePreempt: forcePreempt,
      bypassCap: bypassCap,
      priority: priority,
      layer: layer,
      category: category,
      nowSec: nowSec
    };
  }

  function evaluateSpeech(req, nowSecOpt) {
    return evaluateSpeechInternal(req, nowSecOpt, null);
  }

  function commitSpeech(req, timing) {
    var spec = resolveCanonicalLineSpec(req.lineId, req);
    var lineId = spec.lineId;
    var layer = spec.layer;
    var isShort = layer === "short";
    var category = spec.category;
    var priority = spec.priority;
    var nowSec = timing.nowSec;
    var startSec = typeof timing.startSec === "number" ? timing.startSec : nowSec;
    var endSec = typeof timing.endSec === "number" ? timing.endSec : startSec;

    policyState.totalCommitted++;
    policyState.lastSaidAtSec[lineId] = nowSec;
    policyState.saidCounts[lineId] = (policyState.saidCounts[lineId] || 0) + 1;
    policyState.recentPlayTimesSec.push(nowSec);
    if (isShort) {
      policyState.recentShortTimesSec.push(nowSec);
      policyState.lastShortStartSec = startSec;
      policyState.lastShortEndSec = endSec;
    } else {
      policyState.recentFullTimesSec.push(nowSec);
      policyState.lastFullStartSec = startSec;
      policyState.lastFullEndSec = endSec;
    }
    if (layer === "idle") {
      policyState.lastIdleSaidAtSec = nowSec;
    }
    policyState.lastAnySpeechEndSec = endSec;
    policyState.lastLineId = lineId;
    policyState.lastLayer = layer;
    recordCategoryHistory(category, lineId);

    // 選出バッグからコミットされたIDを消費（候補解決時の副作用をなくす）
    var bag = policyState.categoryBags[category];
    if (Array.isArray(bag) && bag.length > 0) {
      var bIdx = bag.indexOf(lineId);
      if (bIdx !== -1) bag.splice(bIdx, 1);
    }

    policyState.activeSpeech = {
      id: lineId,
      layer: layer,
      category: category,
      priority: priority,
      startSec: startSec,
      endSec: endSec,
      startCtxTime: typeof timing.startCtxTime === "number" ? timing.startCtxTime : null,
      endCtxTime: typeof timing.endCtxTime === "number" ? timing.endCtxTime : null,
      isAudio: !!timing.isAudio
    };

    for (var i = 0; i < policyState.listeners.length; i++) {
      try {
        policyState.listeners[i]({
          lineId: lineId,
          layer: layer,
          category: category,
          priority: priority,
          nowSec: nowSec,
          startSec: startSec,
          endSec: endSec,
          isAudio: !!timing.isAudio,
          source: timing.source || "voice"
        });
      } catch (e) {}
    }
  }

  function onAudioStoppedEarly(atSec) {
    if (!policyState.activeSpeech) return;
    var stopped = policyState.activeSpeech;
    policyState.activeSpeech = null;
    if (typeof atSec === "number" && isFinite(atSec)) {
      if (stopped.layer === "short" && policyState.lastShortEndSec > atSec) {
        policyState.lastShortEndSec = atSec;
      } else if (stopped.layer !== "short" && policyState.lastFullEndSec > atSec) {
        policyState.lastFullEndSec = atSec;
      }
      if (policyState.lastAnySpeechEndSec > atSec) {
        policyState.lastAnySpeechEndSec = atSec;
      }
    }
  }

  function resetPolicyForMatch() {
    var nowSec = syncPolicyClock(0);
    onAudioStoppedEarly(nowSec);
    // 試合固有カウントのみリセット。60秒枠・14秒CD・カテゴリ直近2回履歴・実音声終了時刻は再戦をまたいで共有保持
    policyState.saidCounts = {};
  }

  function resetPolicyAll() {
    policyState.clockSec = 0;
    policyState.clockBaseSec = 0;
    policyState.clockAnchorSec = getPerfSec();
    policyState.activeSpeech = null;
    policyState.lastFullStartSec = -999;
    policyState.lastFullEndSec = -999;
    policyState.lastShortStartSec = -999;
    policyState.lastShortEndSec = -999;
    policyState.lastAnySpeechEndSec = -999;
    policyState.lastIdleSaidAtSec = -999;
    policyState.lastSaidAtSec = {};
    policyState.saidCounts = {};
    policyState.recentPlayTimesSec.length = 0;
    policyState.recentFullTimesSec.length = 0;
    policyState.recentShortTimesSec.length = 0;
    policyState.categoryRecentIds = {};
    policyState.categoryBags = {};
    policyState.totalCommitted = 0;
    policyState.lastLineId = null;
    policyState.lastLayer = null;
  }

  function getPolicySnapshot() {
    var nowSec = syncPolicyClock(0);
    expirePolicyActiveIfNeeded(nowSec);
    var pol = getPolicyConfig();
    var cutoff = nowSec - pol.windowSec;
    pruneWindow(policyState.recentPlayTimesSec, cutoff);
    pruneWindow(policyState.recentFullTimesSec, cutoff);
    pruneWindow(policyState.recentShortTimesSec, cutoff);
    return {
      nowSec: nowSec,
      activeSpeech: policyState.activeSpeech ? Object.assign({}, policyState.activeSpeech) : null,
      lastFullStartSec: policyState.lastFullStartSec,
      lastFullEndSec: policyState.lastFullEndSec,
      lastShortStartSec: policyState.lastShortStartSec,
      lastShortEndSec: policyState.lastShortEndSec,
      lastAnySpeechEndSec: policyState.lastAnySpeechEndSec,
      lastIdleSaidAtSec: policyState.lastIdleSaidAtSec,
      recentPlayTimesSec: policyState.recentPlayTimesSec.slice(),
      recentFullTimesSec: policyState.recentFullTimesSec.slice(),
      recentShortTimesSec: policyState.recentShortTimesSec.slice(),
      categoryRecentIds: Object.assign({}, policyState.categoryRecentIds),
      saidCounts: Object.assign({}, policyState.saidCounts),
      lastLineId: policyState.lastLineId,
      lastLayer: policyState.lastLayer,
      totalCommitted: policyState.totalCommitted
    };
  }

  Kaeru.SpeechPolicy = {
    syncClock: syncPolicyClock,
    evaluate: evaluateSpeech,
    commit: commitSpeech,
    resolveLineSpec: resolveCanonicalLineSpec,
    pickCategoryLine: pickCategoryLine,
    isLineOnCooldown: isLineOnCooldown,
    isLineMaxedOut: isLineMaxedOut,
    onAudioStoppedEarly: onAudioStoppedEarly,
    resetForMatch: resetPolicyForMatch,
    resetAll: resetPolicyAll,
    getSnapshot: getPolicySnapshot,
    subscribe: function (fn) {
      if (typeof fn === "function" && policyState.listeners.indexOf(fn) === -1) {
        policyState.listeners.push(fn);
      }
    }
  };

  // =========================================================================
  // AudioContext 時刻予約による BGM/ノッチ/雨音ダッキング連動（指示3）
  // =========================================================================
  function scheduleDuckingForAudioWindow(startCtxTime, endCtxTime, layer) {
    if (Kaeru.Bgm && typeof Kaeru.Bgm.scheduleVoiceDucking === "function") {
      try {
        Kaeru.Bgm.scheduleVoiceDucking(startCtxTime, endCtxTime, layer || "full");
      } catch (e) {}
    } else if (Kaeru.Bgm && typeof Kaeru.Bgm.setVoiceDucking === "function") {
      try {
        Kaeru.Bgm.setVoiceDucking(true, layer || "full");
      } catch (e1) {}
    }
    if (Kaeru.Audio && typeof Kaeru.Audio.scheduleRainVoiceDucking === "function") {
      try {
        Kaeru.Audio.scheduleRainVoiceDucking(startCtxTime, endCtxTime);
      } catch (e2) {}
    } else if (Kaeru.Audio && typeof Kaeru.Audio.setRainVoiceDucking === "function") {
      try {
        Kaeru.Audio.setRainVoiceDucking(true);
      } catch (e3) {}
    }
  }

  function cancelDuckingNow(atCtxTime, immediate) {
    if (Kaeru.Bgm && typeof Kaeru.Bgm.cancelVoiceDucking === "function") {
      try {
        Kaeru.Bgm.cancelVoiceDucking(atCtxTime, { immediate: !!immediate });
      } catch (e) {}
    } else if (Kaeru.Bgm && typeof Kaeru.Bgm.setVoiceDucking === "function") {
      try {
        Kaeru.Bgm.setVoiceDucking(false, { immediate: !!immediate });
      } catch (e1) {}
    }
    if (Kaeru.Audio && typeof Kaeru.Audio.cancelRainVoiceDucking === "function") {
      try {
        Kaeru.Audio.cancelRainVoiceDucking(atCtxTime);
      } catch (e2) {}
    } else if (Kaeru.Audio && typeof Kaeru.Audio.setRainVoiceDucking === "function") {
      try {
        Kaeru.Audio.setRainVoiceDucking(false);
      } catch (e3) {}
    }
  }

  function cleanupExpiredActiveChirp() {
    if (!activeChirp) return;
    var ctx = getAudioCtx();
    if (!ctx || ctx.currentTime >= activeChirp.endCtxTime - POLICY_EPS) {
      activeChirp = null;
    }
  }

  function stopActiveChirp(immediate, opts) {
    opts = opts || {};
    var cur = activeChirp;
    activeChirp = null;
    var ctx = getAudioCtx();
    var now = ctx ? ctx.currentTime : 0;
    if (!opts.keepDuck) {
      cancelDuckingNow(now, !!immediate);
    }
    if (!cur) return null;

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
    if (!opts.keepPolicyActive) {
      var polNow = syncPolicyClock(0);
      onAudioStoppedEarly(polNow + fadeSec);
    }
    return fadeEndCtxTime;
  }

  // =========================================================================
  // 実音声スプライトの非ブロッキング読み込み＆デコード（全60本・リザルト保留対応）
  // =========================================================================
  function isSpriteLoading() {
    if (forceChirp) return false;
    return (
      spriteStatus === "fetching_manifest" ||
      spriteStatus === "fetching_audio" ||
      spriteStatus === "fetched" ||
      spriteStatus === "decoding"
    );
  }

  function isPendingResultStillShowing(pending) {
    if (!pending) return false;
    if (pending.opts && typeof pending.opts.isStillShowing === "function") {
      return !!pending.opts.isStillShowing();
    }
    return true;
  }

  function flushPendingResultVoice() {
    if (!pendingResultVoice || pendingResultVoice.consumed || pendingResultVoice.flushing) return false;
    var pending = pendingResultVoice;
    // 別画面・再戦へ移っていれば破棄
    if (!isPendingResultStillShowing(pending)) {
      pending.consumed = true;
      pendingResultVoice = null;
      return false;
    }
    pending.flushing = true;
    try {
      if (spriteStatus === "fetched") {
        decodeSprite();
      }
      if (pending.consumed || pendingResultVoice !== pending) return false;
      if (!isPendingResultStillShowing(pending)) {
        pending.consumed = true;
        pendingResultVoice = null;
        return false;
      }
      // ロード完了（ready / error / forceChirp / idle）と再生可能の両方が揃うまで保持する
      if (isSpriteLoading()) return false;
      if (!isAudioReadyForPlayback()) return false;

      var res = executeAuthorizedPlay(pending.lineId, pending.opts, "result", RESULT_FORCE_TOKEN);
      if (res && res.ok) {
        pending.consumed = true;
        pendingResultVoice = null;
        return true;
      }
      return false;
    } finally {
      pending.flushing = false;
    }
  }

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
    flushPendingResultVoice();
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
        flushPendingResultVoice();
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
    syncPolicyClock();
    if (!spritePreloadStarted && typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_VOICE_PRELOAD__) {
      startPreload();
    }
    decodeSprite();
    flushPendingResultVoice();
  }

  function onAudioResumed() {
    syncPolicyClock();
    if (!spritePreloadStarted && typeof global.fetch === "function" && !global.__KAERU_NO_AUTO_VOICE_PRELOAD__) {
      startPreload();
    }
    decodeSprite();
    flushPendingResultVoice();
  }

  function onAudioSuspended() {
    syncPolicyClock();
  }

  function buildFallbackChirpFromLine(lineDef) {
    var layer = lineDef.layer || "full";
    var tone = lineDef.tone || "warm";
    var delay = typeof lineDef.startDelaySec === "number" ? lineDef.startDelaySec : (layer === "short" ? 0.01 : 0.02);
    if (layer === "short") {
      return {
        id: lineDef.id,
        layer: "short",
        category: lineDef.category || lineDef.id,
        priority: typeof lineDef.priority === "number" ? lineDef.priority : 20,
        archetype: "short_pop",
        startDelaySec: delay,
        totalDur: 0.20,
        hpHz: 480,
        bpHz: tone === "cheer" ? 2150 : 1950,
        bpQ: 3.0,
        peakGain: 0.105,
        syllables: [
          { start: 0.00, dur: 0.070, f0: 659.25, f1: 783.99, bendSec: 0.028, gain: 0.095 },
          { start: 0.090, dur: 0.085, f0: 880.00, f1: 1046.50, bendSec: 0.035, gain: 0.105 }
        ]
      };
    }
    if (tone === "rain") {
      return {
        id: lineDef.id,
        layer: layer,
        category: lineDef.category || lineDef.id,
        priority: typeof lineDef.priority === "number" ? lineDef.priority : 68,
        archetype: "rain_shimmer",
        startDelaySec: delay,
        totalDur: 0.26,
        hpHz: 480,
        bpHz: 2200,
        bpQ: 2.8,
        peakGain: 0.112,
        syllables: [
          { start: 0.00, dur: 0.070, f0: 880.00, f1: 932.33, bendSec: 0.028, gain: 0.102 },
          { start: 0.085, dur: 0.075, f0: 1046.50, f1: 1108.73, bendSec: 0.030, gain: 0.108 },
          { start: 0.175, dur: 0.085, f0: 1174.66, f1: 1244.51, bendSec: 0.035, gain: 0.112 }
        ]
      };
    }
    if (tone === "cheer") {
      return {
        id: lineDef.id,
        layer: layer,
        category: lineDef.category || lineDef.id,
        priority: typeof lineDef.priority === "number" ? lineDef.priority : 70,
        archetype: "cheer_up",
        startDelaySec: delay,
        totalDur: 0.28,
        hpHz: 480,
        bpHz: 2150,
        bpQ: 3.2,
        peakGain: 0.120,
        syllables: [
          { start: 0.00, dur: 0.070, f0: 783.99, f1: 880.00, bendSec: 0.030, gain: 0.108 },
          { start: 0.090, dur: 0.075, f0: 880.00, f1: 1046.50, bendSec: 0.030, gain: 0.114 },
          { start: 0.185, dur: 0.090, f0: 1046.50, f1: 1318.51, bendSec: 0.040, gain: 0.120 }
        ]
      };
    }
    return {
      id: lineDef.id,
      layer: layer,
      category: lineDef.category || lineDef.id,
      priority: typeof lineDef.priority === "number" ? lineDef.priority : 60,
      archetype: "warm_cute",
      startDelaySec: delay,
      totalDur: 0.26,
      hpHz: 480,
      bpHz: 1950,
      bpQ: 3.0,
      peakGain: 0.110,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 659.25, f1: 710.00, bendSec: 0.030, gain: 0.102 },
        { start: 0.085, dur: 0.075, f0: 783.99, f1: 840.00, bendSec: 0.030, gain: 0.106 },
        { start: 0.175, dur: 0.085, f0: 880.00, f1: 1046.50, bendSec: 0.040, gain: 0.110 }
      ]
    };
  }

  function resolvePreset(lineId) {
    if (typeof lineId !== "string" || !lineId) return null;
    var presets = Kaeru.JIU_CHIRP_PRESETS;
    var lines = Kaeru.JIU_SPEECH_LINES;
    var lineDef = lines && Object.prototype.hasOwnProperty.call(lines, lineId) ? lines[lineId] : null;
    if (presets && Object.prototype.hasOwnProperty.call(presets, lineId) && presets[lineId]) {
      var base = presets[lineId];
      if (!lineDef) return base;
      return Object.assign({}, base, {
        layer: lineDef.layer || base.layer || "full",
        category: lineDef.category || base.category || lineId,
        priority: typeof lineDef.priority === "number" ? lineDef.priority : (typeof base.priority === "number" ? base.priority : 60),
        startDelaySec: typeof lineDef.startDelaySec === "number" ? lineDef.startDelaySec : (base.startDelaySec || 0)
      });
    }
    if (lineDef) {
      return buildFallbackChirpFromLine(lineDef);
    }
    return null;
  }

  function synthesizeChirp(ctx, voiceBus, preset, layer, priority, token, minStartCtxTime) {
    var now = ctx.currentTime;
    var requestedStart = now + (preset.startDelaySec || 0);
    var baseStart =
      typeof minStartCtxTime === "number" && isFinite(minStartCtxTime)
        ? Math.max(requestedStart, minStartCtxTime)
        : requestedStart;
    var totalDur = preset.totalDur || 0.25;
    var endCtxTime = baseStart + totalDur;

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
      endCtxTime: endCtxTime,
      lineId: preset.id,
      layer: layer,
      priority: priority,
      mode: "chirp"
    };

    scheduleDuckingForAudioWindow(baseStart, endCtxTime, layer);

    return {
      ok: true,
      mode: "chirp",
      baseStartCtxTime: baseStart,
      endCtxTime: endCtxTime,
      totalDur: totalDur,
      spriteOffset: null,
      spriteDuration: null,
      peakGain: preset.peakGain
    };
  }

  function playSpriteBuffer(ctx, voiceBus, preset, layer, priority, buffer, offsetSec, durSec, token, minStartCtxTime) {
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
      var endCtxTime = baseStart + dur;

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
      segGain.gain.linearRampToValueAtTime(0.0001, endCtxTime);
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
        endCtxTime: endCtxTime,
        lineId: preset.id,
        layer: layer,
        priority: priority,
        mode: "sprite"
      };

      scheduleDuckingForAudioWindow(baseStart, endCtxTime, layer);

      return {
        ok: true,
        mode: "sprite",
        baseStartCtxTime: baseStart,
        endCtxTime: endCtxTime,
        totalDur: dur,
        spriteOffset: safeOffset,
        spriteDuration: dur,
        peakGain: spriteGainVal
      };
    } catch (e) {
      return null;
    }
  }

  function tryPlaySprite(ctx, voiceBus, preset, layer, priority, token, minStartCtxTime) {
    if (forceChirp) return null;

    // 1. 個別登録スプライト（registerSprite API 互換）
    if (Object.prototype.hasOwnProperty.call(spriteRegistry, preset.id) && spriteRegistry[preset.id]) {
      var customBuf = spriteRegistry[preset.id];
      var customDur = typeof customBuf.duration === "number" && isFinite(customBuf.duration) ? customBuf.duration : 1.0;
      return playSpriteBuffer(ctx, voiceBus, preset, layer, priority, customBuf, 0, customDur, token, minStartCtxTime);
    }

    // 2. スプライトシート（jiu_voices.json + jiu_voices.mp3 の全60 ID）
    if (
      spriteStatus === "ready" &&
      spriteBuffer &&
      spriteSegments &&
      Object.prototype.hasOwnProperty.call(spriteSegments, preset.id)
    ) {
      var seg = spriteSegments[preset.id];
      if (seg && typeof seg.start === "number" && typeof seg.duration === "number" && seg.duration > 0) {
        return playSpriteBuffer(ctx, voiceBus, preset, layer, priority, spriteBuffer, seg.start, seg.duration, token, minStartCtxTime);
      }
    }

    return null;
  }

  function executeAuthorizedPlay(lineId, opts, sourceTag, forceToken) {
    opts = opts || {};
    var preset = resolvePreset(lineId);
    if (!preset) {
      suppressedCount++;
      return { ok: false, reason: "unknown_id" };
    }
    if (!Kaeru.Audio || typeof Kaeru.Audio.isAudible !== "function" || !Kaeru.Audio.isAudible()) {
      suppressedCount++;
      return { ok: false, reason: "inaudible" };
    }

    var ctx = getAudioCtx();
    var voiceBus = Kaeru.Audio.getVoiceBus ? Kaeru.Audio.getVoiceBus() : null;
    if (!ctx || !voiceBus) {
      suppressedCount++;
      return { ok: false, reason: "no_audio_ctx" };
    }

    if (spriteStatus === "fetched") {
      decodeSprite();
    }

    var spec = resolveCanonicalLineSpec(preset.id, {
      layer: opts.layer || preset.layer || "full",
      category: opts.category || preset.category || preset.id,
      priority: typeof opts.priority === "number" ? opts.priority : (typeof preset.priority === "number" ? preset.priority : 60),
      cooldownSec: opts.cooldownSec,
      maxPerMatch: opts.maxPerMatch
    });
    var layer = spec.layer;
    var category = spec.category;
    var priority = spec.priority;

    var nowSec = syncPolicyClock(0);
    cleanupExpiredActiveChirp();

    var req = {
      lineId: preset.id,
      layer: layer,
      category: category,
      priority: priority,
      cooldownSec: spec.cooldownSec,
      maxPerMatch: spec.maxPerMatch
    };

    var evalRes = evaluateSpeechInternal(req, nowSec, forceToken);
    if (!evalRes.ok) {
      suppressedCount++;
      return { ok: false, reason: evalRes.reason };
    }

    // 同時発音上限 1（既存発音があれば 15ms フェードアウト完了後に新規開始）
    var minStartCtxTime = null;
    if (activeChirp) {
      minStartCtxTime = stopActiveChirp(false, { keepDuck: true, keepPolicyActive: true });
    }

    var ctxNowBefore = ctx.currentTime;
    var token = ++playTokenSeq;
    var result = null;
    try {
      result = tryPlaySprite(ctx, voiceBus, preset, layer, priority, token, minStartCtxTime);
      if (!result || !result.ok) {
        result = synthesizeChirp(ctx, voiceBus, preset, layer, priority, token, minStartCtxTime);
      }
    } catch (e) {
      result = null;
    }

    if (!result || !result.ok) {
      cancelDuckingNow(ctx.currentTime, true);
      suppressedCount++;
      return { ok: false, reason: "playback_error" };
    }

    var actualDelaySec = Math.max(0, result.baseStartCtxTime - ctxNowBefore);
    var actualStartSec = nowSec + actualDelaySec;
    var actualDurSec =
      typeof result.endCtxTime === "number" &&
      isFinite(result.endCtxTime) &&
      typeof result.baseStartCtxTime === "number" &&
      isFinite(result.baseStartCtxTime)
        ? Math.max(0, result.endCtxTime - result.baseStartCtxTime)
        : result.totalDur || 0;
    var actualEndSec = actualStartSec + actualDurSec;

    commitSpeech(req, {
      nowSec: nowSec,
      startSec: actualStartSec,
      endSec: actualEndSec,
      startCtxTime: result.baseStartCtxTime,
      endCtxTime: result.endCtxTime,
      isAudio: true,
      source: sourceTag || "voice"
    });

    playedCount++;
    lastLineId = preset.id;

    var didPreemptFlag = !!(evalRes.didPreempt || evalRes.forcePreempt);
    playLog.push({
      lineId: preset.id,
      layer: layer,
      priority: priority,
      archetype: preset.archetype,
      startDelaySec: actualDelaySec,
      startCtxTime: result.baseStartCtxTime,
      endCtxTime: result.endCtxTime,
      totalDur: result.totalDur,
      spriteOffset: result.spriteOffset,
      spriteDuration: result.spriteDuration,
      bpHz: preset.bpHz,
      peakGain: result.peakGain,
      preempt: didPreemptFlag,
      forcePreempt: !!evalRes.forcePreempt,
      bypassCap: evalRes.bypassCap,
      mode: result.mode,
      t: nowSec
    });
    if (playLog.length > 128) playLog.shift();

    return {
      ok: true,
      didPreempt: didPreemptFlag,
      mode: result.mode,
      startSec: actualStartSec,
      endSec: actualEndSec,
      totalDur: result.totalDur
    };
  }

  function play(lineId, opts) {
    return executeAuthorizedPlay(lineId, opts, "voice", null).ok;
  }

  function playForAnim(lineId, opts) {
    return executeAuthorizedPlay(lineId, opts, "anim", null);
  }

  /**
   * リザルト音声専用経路（指示4・指示5）：
   * - リザルトの強制割込みは本経路のみに閉じる
   * - 取得・デコード中または再生不可（ミュート/非表示/AudioContext未再開）時は同一リザルト表示中まで保留し、
   *   ロード完了かつ再生可能になった時点で一度だけ再生・消費する。再戦時は破棄。
   */
  function playResult(lineId, opts) {
    pendingResultVoice = null;
    opts = opts || {};
    var preset = resolvePreset(lineId);
    if (!preset || !RESULT_LINE_IDS[preset.id]) {
      suppressedCount++;
      return false;
    }
    var normalizedOpts = Object.assign({}, opts, {
      layer: "full",
      priority: 96
    });

    if (spriteStatus === "fetched") {
      decodeSprite();
    }

    if (isSpriteLoading() || !isAudioReadyForPlayback()) {
      // ロード待ち中・再生不可中は前試合の発話を止め、チャープを鳴らさずに保留する
      stopActiveChirp(false);
      pendingResultVoice = {
        lineId: preset.id,
        opts: normalizedOpts,
        consumed: false
      };
      return true;
    }

    return executeAuthorizedPlay(preset.id, normalizedOpts, "result", RESULT_FORCE_TOKEN).ok;
  }

  function cancelPendingResult() {
    pendingResultVoice = null;
  }

  function resetForMatch() {
    pendingResultVoice = null;
    stopActiveChirp(true);
    resetPolicyForMatch();
  }

  function reset() {
    pendingResultVoice = null;
    stopActiveChirp(true);
    resetPolicyAll();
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
    var pol = getPolicyConfig();
    var snap = getPolicySnapshot();
    return {
      playedCount: playedCount,
      suppressedCount: suppressedCount,
      activeCount: activeChirp ? 1 : 0,
      activeLayer: activeChirp ? activeChirp.layer : null,
      lastLineId: lastLineId,
      windowCount: snap.recentPlayTimesSec.length,
      fullWindowCount: snap.recentFullTimesSec.length,
      shortWindowCount: snap.recentShortTimesSec.length,
      mode: getEffectiveMode(),
      spriteStatus: spriteStatus,
      spriteReady: spriteStatus === "ready",
      spriteLineCount: spriteSegments ? Object.keys(spriteSegments).length : 0,
      spriteDurationSec: spriteBuffer && typeof spriteBuffer.duration === "number" ? spriteBuffer.duration : 0,
      spriteGain: getSpriteConfig().spriteGain,
      pendingResultLineId: pendingResultVoice && !pendingResultVoice.consumed ? pendingResultVoice.lineId : null,
      maxActiveChirps: MAX_ACTIVE_CHIRPS,
      fullCapPer60s: pol.fullWindowMax,
      shortCapPer60s: pol.shortWindowMax,
      hardCapPer60s: pol.totalWindowMax,
      maxPeakGain: MAX_PEAK_GAIN
    };
  }

  Kaeru.JiuVoice = {
    play: play,
    playForAnim: playForAnim,
    playResult: playResult,
    cancelPendingResult: cancelPendingResult,
    stop: stopActiveChirp,
    startPreload: startPreload,
    onAudioUnlocked: onAudioUnlocked,
    onAudioResumed: onAudioResumed,
    onAudioSuspended: onAudioSuspended,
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
