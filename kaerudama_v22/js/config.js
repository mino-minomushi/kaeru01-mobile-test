(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 確定7段階（SPEC_V2 §2 / SPEC_FINAL v1.1 §2 踏襲）
   * - プルンプルンは3〜4回たゆたう減衰（REVIEW9 §1.5）
   * - 慈雨の浮力は段階1〜3のみ（SPEC_V2 §8）
   */
  Kaeru.STAGES = [
    null,
    {
      stage: 1,
      name: "たまご",
      shortName: "たまご",
      diameter: 30,
      radius: 15,
      score: 10,
      color: "#e9f4e0",
      splashColor: "#f5eed0",
      buoyancy: 1.62,
      springK: 480,
      springDamp: 7.4,
      frogSrc: null,
      callLabel: "ぴちゃっ"
    },
    {
      stage: 2,
      name: "オタマジャクシ",
      shortName: "オタマ",
      diameter: 40,
      radius: 20,
      score: 24,
      color: "#b2e0ec",
      splashColor: "#9bd7ea",
      buoyancy: 1.42,
      springK: 400,
      springDamp: 6.7,
      frogSrc: null,
      callLabel: "ぽちゃん"
    },
    {
      stage: 3,
      name: "イチゴヤドクガエル",
      shortName: "イチゴ",
      diameter: 52,
      radius: 26,
      score: 60,
      color: "#e43e30",
      splashColor: "#f05c4a",
      buoyancy: 1.18,
      springK: 330,
      springDamp: 6.1,
      frogSrc: "assets/frog_3_strawberry.png",
      callLabel: "ピッ！"
    },
    {
      stage: 4,
      name: "キオビヤドクガエル",
      shortName: "キオビ",
      diameter: 66,
      radius: 33,
      score: 160,
      color: "#f5c81e",
      splashColor: "#ffd84a",
      buoyancy: 0,
      springK: 270,
      springDamp: 5.5,
      frogSrc: "assets/frog_4_leuco.png",
      callLabel: "コロロッ"
    },
    {
      stage: 5,
      name: "ミルクガエル",
      shortName: "ミルク",
      diameter: 84,
      radius: 42,
      score: 400,
      color: "#eee4cd",
      splashColor: "#c8a47a",
      buoyancy: 0,
      springK: 220,
      springDamp: 4.9,
      frogSrc: "assets/frog_5_milky.png",
      callLabel: "ケロッ！"
    },
    {
      stage: 6,
      name: "コバルトヤドクガエル",
      shortName: "コバルト",
      diameter: 106,
      radius: 53,
      score: 1000,
      color: "#2e6fe8",
      splashColor: "#5895ff",
      buoyancy: 0,
      springK: 175,
      springDamp: 4.4,
      frogSrc: "assets/frog_6_cobalt.png",
      callLabel: "グゥワッ！"
    },
    {
      stage: 7,
      name: "アカメアマガエル",
      shortName: "アカメ",
      diameter: 132,
      radius: 66,
      score: 2500,
      color: "#58b13c",
      splashColor: "#75d858",
      buoyancy: 0,
      springK: 140,
      springDamp: 3.9,
      frogSrc: "assets/frog_7_redeye.png",
      callLabel: "コォォーッ！"
    }
  ];

  /**
   * v2.2 ルール＆調整パラメータ（REVIEW14_SYNTHESIS / REVIEW12_SYNTHESIS / SPEC_V2 準拠）
   */
  Kaeru.RULES = {
    CANVAS_WIDTH: 375,
    LOGICAL_HEIGHT: 667,
    RULE_VERSION: "v2.2",
    // 全画面サイズ共通の物理論理座標（日替わり条件を端末サイズによらず完全一致させる）
    LOGICAL_BOWL: {
      x0: 14,
      y0: 174,
      x1: 361,
      y1: 612,
      w: 347,
      h: 438,
      radius: 26,
      dangerY: 210,
      spawnY: 202
    },
    // 骨格固定パラメータ
    TOTAL_BALLS: 60,
    SAFETY_TIME_LIMIT_SEC: 300, // 非表示の安全上限
    DECK_COUNTS: { 1: 20, 2: 22, 3: 18 },
    INITIAL_COUNTS: { 1: 3, 2: 4, 3: 3, 4: 1 },

    // 水中沈降＆左右誘導（v2.2 直線補間ペーシング・REVIEW14_SYNTHESIS）
    SINK_SPEED_PX_SEC: 175, // 1球目基準（175 -> 200 -> 215 直線補間）
    SINK_KNOTS: [
      [1, 175],
      [16, 200],
      [41, 215]
    ],
    SINK_MIN_GUIDED_SEC: 0.90,
    SINK_FLOOR_PX_SEC: 110,
    SINK_RAMP_START_MULT: 0.85,
    SINK_RAMP_SEC: 0.08,
    FAST_DROP_MULT: 2.6,
    FAST_DROP_MAX_PX_SEC: 420,
    FAST_DROP_MIN_INTERVAL_SEC: 1.0,
    FAST_DROP_NO_CHAIN_SEC: 0.30,
    GUIDE_MAX_VX_PX_SEC: 240, // 1球目基準（240 -> 260 -> 270 直線補間）
    GUIDE_VX_KNOTS: [
      [1, 240],
      [16, 260],
      [41, 270]
    ],
    GUIDE_FOLLOW_GAIN: 10.0,
    GUIDE_VX_SMOOTH: 0.40,
    GUIDE_MAX_TRAVEL_RATIO: 0.70, // 盤面幅の70%維持
    GUIDE_RELEASE_VX_DAMP: 0.78, // 指を離した際の横減衰（1ステップ60Hzあたり）
    GUIDE_END_VX_KEEP: 0.50, // 初回接触時に横速度を半分に落として物理へ渡す
    LAND_VY_CAP_MIN: 3.0, // 着地縦速度上限の下限（px/step）
    LAND_VY_CAP_FAST_DROP: 4.0, // 急ぎ落とし着地縦速度上限（px/step）

    // v2.2 物理（REVIEW14_SYNTHESIS：重力1.0据え置き、軽快化）
    MOCHI_FRICTION: 0.28,
    MOCHI_FRICTION_STATIC: 0.38,
    MOCHI_RESTITUTION: 0.10,
    MOCHI_FRICTION_AIR: 0.016,
    WALL_FRICTION: 0.28,
    WALL_FRICTION_STATIC: 0.38,
    WALL_RESTITUTION: 0.10,

    // 条件付き保留＆飛び級・合体押し出し（REVIEW14 / REVIEW12）
    MERGE_HOLD_MAX_STEPS: 4,
    MERGE_LEAPFROG_GAP_RATIO: 0.15,
    MERGE_CANDIDATE_WINDOW_SEC: 0.080,
    MERGE_LEAPFROG_SCORE_MULT: 1.5,
    MERGE_PUSHOUT_MAX_DV_STEP: 1.5,

    // 出現・余韻待ち・開幕・終幕（v2.2 余韻撤廃＆並行予備動作0.30s）
    OPENING_DURATION_SEC: 1.50,
    WINDUP_SEC: 0.30,
    MIN_SPAWN_INTERVAL_SEC: 2.28, // 1球目基準（1->2.28, 20->1.93, 45+->1.73 直線補間。第15ラウンド指示6：再計測112.1秒が115秒未満のため統合役承認のうえ各+0.08秒）
    SPAWN_INTERVAL_KNOTS: [
      [1, 2.28],
      [20, 1.93],
      [45, 1.73]
    ],
    AFTERGLOW_LAND_SEC: 0,
    AFTERGLOW_MERGE_SEC: 0,
    AFTERGLOW_CHAIN4_SEC: 0.35,
    AFTERGLOW_STAGE5_FIRST_SEC: 0.50,
    AFTERGLOW_STAGE6_FIRST_SEC: 0, // プチ合唱は本編演出のみ（出現期限へ加算しない）
    PETIT_CHORUS_DURATION_SEC: 0.65,
    AFTERGLOW_GRAND_CHORUS_EXTRA_SEC: 0,
    FINAL_SETTLE_QUIET_SEC: 0.50,
    FINAL_SETTLE_MAX_WAIT_SEC: 2.00,
    ENDING_JELLY_SEC: 0.60,
    ENDING_PAIR_SEC: 0.60,
    ENDING_SIGH_SEC: 0.55,
    CURTAIN_CALL_SEC: 2.00,
    CURTAIN_CALL_REMAINING_THRESHOLD: 3, // 大合唱発生時に未出現3球以下ならカーテンコール対象

    // 演出拍並べ・波紋・パーティクル上限
    PRESENT_MIN_INTERVAL_SEC: 0.10,
    PRESENT_MAX_DELAY_SEC: 0.35,
    RIPPLE_DELAY_MIN_SEC: 0.030,
    RIPPLE_DELAY_MAX_SEC: 0.080,
    MAX_PARTICLES: 60,
    BGM_BPM: 118,

    // こぼれ（溢れ処理・SPEC_V2 §5）
    OVERFLOW_GRACE_SEC: 2.5,
    OVERFLOW_COOLDOWN_SEC: 2.5,
    OVERFLOW_PENALTY: 75,
    OVERFLOW_PENALTY_MAX_COUNT: 8,
    PINCH_WARN_RATIO: 0.80,
    PINCH_FLUSTER_RATIO: 0.90,
    PINCH_RELIEF_RATIO: 0.72,

    // 慈雨（v2.2：15秒＋初合体後解禁、段階1〜3浮上、水位33%）
    JIU_UNLOCK_SEC: 15,
    JIU_DURATION_SEC: 2.2,
    JIU_WATER_RATIO: 0.33, // 30〜35%
    JIU_MAX_FLOAT_STAGE: 3,

    // 合体・連鎖・スコア帯（v2.2 計測フェーズは現行倍率据え置き）
    CHAIN_WINDOW_SEC: 1.15,
    CHAIN_MULTS: [1.0, 1.0, 1.4, 1.8, 2.3, 2.8],
    STAGE7_PAIR_BONUS: 3500,
    SCORE_TIERS: [0, 1200, 4000, 9500, 17500],
    REMAINING_NUMBER_THRESHOLD: 10,
    REMAINING_SIGNAL_THRESHOLD: 3
  };

  /** 節点テーブルによる1-indexed球番号の直線補間 */
  function lerpKnots(ballNum, knots) {
    var n = Math.max(1, ballNum || 1);
    if (!knots || knots.length === 0) return 0;
    if (n <= knots[0][0]) return knots[0][1];
    for (var i = 1; i < knots.length; i++) {
      if (n <= knots[i][0]) {
        var x0 = knots[i - 1][0];
        var y0 = knots[i - 1][1];
        var x1 = knots[i][0];
        var y1 = knots[i][1];
        var t = (n - x0) / Math.max(1, x1 - x0);
        return y0 + (y1 - y0) * t;
      }
    }
    return knots[knots.length - 1][1];
  }

  /**
   * v2.2 ペーシング共通計算（ゲーム本体・目安点シミュレータ共通）
   */
  Kaeru.Pacing = {
    lerpKnots: lerpKnots,
    getMinSpawnInterval: function (ballNum1Based, prevFastDrop) {
      if (prevFastDrop) return Kaeru.RULES.FAST_DROP_MIN_INTERVAL_SEC;
      return lerpKnots(ballNum1Based, Kaeru.RULES.SPAWN_INTERVAL_KNOTS);
    },
    getBaseSinkSpeed: function (ballNum1Based) {
      return lerpKnots(ballNum1Based, Kaeru.RULES.SINK_KNOTS);
    },
    getGuideMaxVx: function (ballNum1Based) {
      return lerpKnots(ballNum1Based, Kaeru.RULES.GUIDE_VX_KNOTS);
    },
    /**
     * 出現時に1回だけ、出現X±移動範囲1/3以内の最高点から落下距離を見積もり、
     * 距離÷0.9秒を超える場合は速度を落とす（下限110px/s、落下中は固定）
     */
    computeSpawnSinkSpeed: function (ballNum1Based, stage, spawnX, bowl, existingBalls) {
      var baseSink = lerpKnots(ballNum1Based, Kaeru.RULES.SINK_KNOTS);
      var r = Kaeru.STAGES[stage] ? Kaeru.STAGES[stage].radius : 15;
      var maxTravel = bowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
      var bandHalf = maxTravel / 3;
      var highestY = bowl.y1 - 4;
      if (existingBalls && existingBalls.length > 0) {
        for (var i = 0; i < existingBalls.length; i++) {
          var b = existingBalls[i];
          if (!b || b.mergedFlag || b.isGuided) continue;
          if (Math.abs(b.position.x - spawnX) <= bandHalf) {
            var topY = b.position.y - b.circleRadius;
            if (topY < highestY) highestY = topY;
          }
        }
      }
      var fallDist = Math.max(0, highestY - (bowl.spawnY + r));
      var maxAllowed = fallDist / Kaeru.RULES.SINK_MIN_GUIDED_SEC;
      if (baseSink > maxAllowed) {
        return Math.max(Kaeru.RULES.SINK_FLOOR_PX_SEC, maxAllowed);
      }
      return baseSink;
    },
    getFastDropSpeed: function (sinkSpeedPxSec) {
      return Math.min(Kaeru.RULES.FAST_DROP_MAX_PX_SEC, sinkSpeedPxSec * Kaeru.RULES.FAST_DROP_MULT);
    }
  };

  /** 日本時間（UTC+9）0時境界の日付 YYYY-MM-DD を取得 */
  Kaeru.getTodayKey = function (dateObj) {
    var d = dateObj !== undefined && dateObj !== null ? (dateObj instanceof Date ? dateObj : new Date(dateObj)) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
    var y = jst.getUTCFullYear();
    var m = String(jst.getUTCMonth() + 1).padStart(2, "0");
    var day = String(jst.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  };

  Kaeru.hashString = function (str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  Kaeru.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /**
   * 日替わりシードの60球デッキ＋出現X座標＋初期盤面パラメータを生成（SPEC_V2 §5, §6, §11）
   * - 合計60球：段階1×20、段階2×22、段階3×18（出現分136＋初期盤面31＝総価値167）
   * - 各球の出現X座標もシードで決定論的に固定
   */
  Kaeru.createDailyRunData = function (dateKey, deckCountsOverride) {
    var key = dateKey || Kaeru.getTodayKey();
    var seed = Kaeru.hashString("kaerudama-v2.0-" + key);
    var rnd = Kaeru.mulberry32(seed);
    var counts = deckCountsOverride || Kaeru.RULES.DECK_COUNTS;

    var queue = [];
    var i;
    for (i = 0; i < (counts[1] || 0); i++) queue.push(1);
    for (i = 0; i < (counts[2] || 0); i++) queue.push(2);
    for (i = 0; i < (counts[3] || 0); i++) queue.push(3);

    for (i = queue.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }

    // 出現X座標（水鉢幅 14..361 の中で端すぎない 62..313 を帯状に分散させつつ偏りを抑える）
    var spawnXs = [];
    var prevZone = -1;
    var zones = [
      [66, 128],
      [130, 184],
      [190, 245],
      [248, 309]
    ];
    for (i = 0; i < queue.length; i++) {
      var z = Math.floor(rnd() * zones.length);
      if (z === prevZone) z = (z + 1 + Math.floor(rnd() * (zones.length - 1))) % zones.length;
      prevZone = z;
      var range = zones[z];
      var sx = Math.round(range[0] + rnd() * (range[1] - range[0]));
      spawnXs.push(sx);
    }

    // 初期盤面用パラメータ（テンプレート選択、左右反転、微小ずらし用シード）
    var templateIndex = Math.floor(rnd() * 4);
    var mirrorInitial = rnd() < 0.5;
    var initialSeed = Math.floor(rnd() * 0xffffffff) >>> 0;

    return {
      dateKey: key,
      seed: seed,
      seedHex: seed.toString(16).toUpperCase().padStart(8, "0").slice(0, 6),
      queue: queue,
      spawnXs: spawnXs,
      templateIndex: templateIndex,
      mirrorInitial: mirrorInitial,
      initialSeed: initialSeed
    };
  };

  /** localStorage ラッパー（安全フォールバック＋型検証付き・v2.2専用キーで記録をバージョン別分離） */
  var STORAGE_KEY = "kaerudama_proto_v22";
  var memoryFallback = {
    bestScore: 0,
    bestStage: 1,
    seenStages: [1],
    dailyRuns: {},
    dailyBenchmarks: {},
    muted: false
  };

  function defaultStore() {
    return {
      bestScore: 0,
      bestStage: 1,
      seenStages: [1],
      dailyRuns: {},
      dailyBenchmarks: {},
      muted: false
    };
  }

  function sanitizeStore(raw) {
    var out = defaultStore();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;

    if (typeof raw.bestScore === "number" && isFinite(raw.bestScore)) {
      out.bestScore = Math.round(raw.bestScore);
    }
    if (typeof raw.bestStage === "number" && isFinite(raw.bestStage)) {
      var bs = Math.floor(raw.bestStage);
      if (bs >= 1 && bs <= 7) out.bestStage = bs;
    }
    if (Array.isArray(raw.seenStages)) {
      var seen = [1];
      for (var i = 0; i < raw.seenStages.length; i++) {
        var st = raw.seenStages[i];
        if (typeof st === "number" && isFinite(st) && Math.floor(st) === st && st >= 1 && st <= 7) {
          if (seen.indexOf(st) === -1) seen.push(st);
        }
      }
      out.seenStages = seen;
    }
    if (raw.dailyRuns && typeof raw.dailyRuns === "object" && !Array.isArray(raw.dailyRuns)) {
      var dr = {};
      var keys = Object.keys(raw.dailyRuns);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var val = raw.dailyRuns[key];
        if (typeof key === "string" && typeof val === "number" && isFinite(val) && val >= 0) {
          dr[key] = Math.floor(val);
        }
      }
      out.dailyRuns = dr;
    }
    if (raw.dailyBenchmarks && typeof raw.dailyBenchmarks === "object" && !Array.isArray(raw.dailyBenchmarks)) {
      var db = {};
      var bkeys = Object.keys(raw.dailyBenchmarks);
      for (var bk = 0; bk < bkeys.length; bk++) {
        var bkey = bkeys[bk];
        var bval = raw.dailyBenchmarks[bkey];
        if (typeof bkey === "string" && typeof bval === "number" && isFinite(bval) && bval >= 0) {
          db[bkey] = Math.round(bval);
        }
      }
      out.dailyBenchmarks = db;
    }
    out.muted = Boolean(raw.muted);
    return out;
  }

  function loadStore() {
    try {
      var ls = global.localStorage;
      if (!ls) return sanitizeStore(memoryFallback);
      var raw = ls.getItem(STORAGE_KEY);
      if (!raw || typeof raw !== "string") return sanitizeStore(memoryFallback);
      var parsed = JSON.parse(raw);
      return sanitizeStore(parsed);
    } catch (e) {
      return sanitizeStore(memoryFallback);
    }
  }

  function saveStore(data) {
    var clean = sanitizeStore(data);
    memoryFallback = clean;
    try {
      var ls = global.localStorage;
      if (ls) {
        ls.setItem(STORAGE_KEY, JSON.stringify(clean));
      }
    } catch (e) {}
  }

  Kaeru.Storage = {
    getState: function () {
      return loadStore();
    },
    isStageSeenLifetime: function (stage) {
      var s = loadStore();
      return s.seenStages.indexOf(stage) !== -1;
    },
    markStageSeenLifetime: function (stage) {
      var st = Math.floor(Number(stage));
      if (!isFinite(st) || st < 1 || st > 7) return false;
      var s = loadStore();
      if (s.seenStages.indexOf(st) === -1) {
        s.seenStages.push(st);
        saveStore(s);
        return true;
      }
      return false;
    },
    getDailyRunCount: function (dateKey) {
      var s = loadStore();
      return (s.dailyRuns && s.dailyRuns[dateKey]) || 0;
    },
    getDailyBenchmark: function (dateKey, ruleVersion) {
      var s = loadStore();
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v2.2";
      var cacheKey = dateKey + "@" + ver;
      if (s.dailyBenchmarks && typeof s.dailyBenchmarks[cacheKey] === "number") {
        return s.dailyBenchmarks[cacheKey];
      }
      return null;
    },
    setDailyBenchmark: function (dateKey, benchScore, ruleVersion) {
      if (!dateKey || typeof benchScore !== "number" || !isFinite(benchScore)) return;
      var s = loadStore();
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v2.2";
      var cacheKey = dateKey + "@" + ver;
      s.dailyBenchmarks = s.dailyBenchmarks || {};
      s.dailyBenchmarks[cacheKey] = Math.max(0, Math.round(benchScore));
      saveStore(s);
    },
    recordMatchResult: function (dateKey, score, maxStage) {
      var s = loadStore();
      var safeScore = typeof score === "number" && isFinite(score) ? Math.round(score) : 0;
      var safeStage = typeof maxStage === "number" && isFinite(maxStage) ? Math.max(1, Math.min(7, Math.floor(maxStage))) : 1;
      var prevBestScore = s.bestScore || 0;
      var prevBestStage = s.bestStage || 1;
      var isNewRecord = safeScore > prevBestScore;
      if (isNewRecord) s.bestScore = safeScore;
      if (safeStage > prevBestStage) s.bestStage = safeStage;
      s.dailyRuns = s.dailyRuns || {};
      s.dailyRuns[dateKey] = (s.dailyRuns[dateKey] || 0) + 1;
      saveStore(s);
      return {
        prevBestScore: prevBestScore,
        bestScore: s.bestScore,
        bestStage: s.bestStage,
        isNewRecord: isNewRecord,
        todayRunNumber: s.dailyRuns[dateKey]
      };
    },
    getMuted: function () {
      return !!loadStore().muted;
    },
    setMuted: function (muted) {
      var s = loadStore();
      s.muted = !!muted;
      saveStore(s);
    }
  };
})(window);
