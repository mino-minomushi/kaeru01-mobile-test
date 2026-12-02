(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 確定7段階（v3.0 踏襲）
   * - プルンプルンは3〜4回たゆたう減衰
   * - 慈雨の浮力は段階1〜3のみ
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
   * v3.0 ルール＆調整パラメータ（REVIEW16_SYNTHESIS / BUILD_V30_BRIEF 準拠）
   * - エンドレス加速（球数駆動）＋こぼれライフ3制ゲームオーバー
   * - 1〜45球の速度・1〜60球の配分合計（20/22/18）は v2.2 と完全同一
   */
  Kaeru.RULES = {
    CANVAS_WIDTH: 375,
    LOGICAL_HEIGHT: 667,
    RULE_VERSION: "v3.0",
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

    // エンドレス骨格＆20球バッグ配分（REVIEW16_SYNTHESIS）
    SAFETY_MAX_BALLS: 1000, // 放置対策の裏側安全上限（ゲームオーバー扱い）
    BOT_SAFETY_MAX_BALLS: 600, // 目安点・ボット計測用安全上限
    BAG_SIZE: 20,
    INITIAL_COUNTS: { 1: 3, 2: 4, 3: 3, 4: 1 },
    // 波ごとの20球バッグ内訳（段階1 / 2 / 3 / 4）
    // 波1〜3合計: 段階1=20, 段階2=22, 段階3=18, 段階4=0（v2.2と同一）
    // 波4以降は段階4を各+1、段階1を同数減（合計20維持・FIX_V30_BRIEF調整）
    WAVE_BAGS: [
      { 1: 7, 2: 7, 3: 6, 4: 0 }, // 波1 (1〜20)
      { 1: 7, 2: 7, 3: 6, 4: 0 }, // 波2 (21〜40)
      { 1: 6, 2: 8, 3: 6, 4: 0 }, // 波3 (41〜60)
      { 1: 4, 2: 7, 3: 7, 4: 2 }, // 波4 (61〜80)
      { 1: 3, 2: 6, 3: 8, 4: 3 }, // 波5 (81〜100)
      { 1: 2, 2: 6, 3: 8, 4: 4 }, // 波6 (101〜120)
      { 1: 1, 2: 5, 3: 9, 4: 5 }, // 波7 (121〜140)
      { 1: 1, 2: 5, 3: 9, 4: 5 }, // 波8 (141〜160)
      { 1: 1, 2: 4, 3: 9, 4: 6 }, // 波9 (161〜180)
      { 1: 1, 2: 4, 3: 9, 4: 6 }, // 波10 (181〜200)
      { 1: 0, 2: 4, 3: 9, 4: 7 }  // 波11以降 (201〜・固定)
    ],

    // 水中沈降＆左右誘導（1〜45球はv2.2と完全同一、46〜200球で直線補間、200球以降頭打ち）
    SINK_SPEED_PX_SEC: 175,
    SINK_KNOTS: [
      [1, 175],
      [16, 200],
      [41, 215],
      [45, 215],
      [80, 240],
      [120, 265],
      [160, 275],
      [200, 280]
    ],
    SINK_MIN_GUIDED_SEC: 0.90,
    SINK_FLOOR_PX_SEC: 110,
    SINK_RAMP_START_MULT: 0.85,
    SINK_RAMP_SEC: 0.08,
    FAST_DROP_MULT: 2.6,
    FAST_DROP_MAX_PX_SEC: 420,
    FAST_DROP_MIN_INTERVAL_SEC: 1.0,
    FAST_DROP_INTERVAL_REDUCTION_SEC: 0.2, // 使用後の次球下限 = max(1.0, 現在の出現間隔 - 0.2)
    FAST_DROP_NO_CHAIN_SEC: 0.45, // v3.0: 0.30s -> 0.45s
    GUIDE_MAX_VX_PX_SEC: 240,
    GUIDE_VX_KNOTS: [
      [1, 240],
      [16, 260],
      [41, 270],
      [45, 270],
      [80, 285],
      [120, 300],
      [160, 312],
      [200, 320]
    ],
    GUIDE_FOLLOW_GAIN: 10.0,
    GUIDE_VX_SMOOTH: 0.40,
    GUIDE_MAX_TRAVEL_RATIO: 0.70,
    GUIDE_RELEASE_VX_DAMP: 0.78,
    GUIDE_END_VX_KEEP: 0.50,
    LAND_VY_CAP_MIN: 3.0,
    LAND_VY_CAP_FAST_DROP: 4.0,

    // v2.2 物理維持（重力1.0据え置き）
    MOCHI_FRICTION: 0.28,
    MOCHI_FRICTION_STATIC: 0.38,
    MOCHI_RESTITUTION: 0.10,
    MOCHI_FRICTION_AIR: 0.016,
    WALL_FRICTION: 0.28,
    WALL_FRICTION_STATIC: 0.38,
    WALL_RESTITUTION: 0.10,

    // 条件付き保留＆飛び級・合体押し出し（v2.2維持）
    MERGE_HOLD_MAX_STEPS: 4,
    MERGE_LEAPFROG_GAP_RATIO: 0.15,
    MERGE_CANDIDATE_WINDOW_SEC: 0.080,
    MERGE_LEAPFROG_SCORE_MULT: 1.5,
    MERGE_PUSHOUT_MAX_DV_STEP: 1.5,

    // 出現・余韻待ち・開幕・終幕（1〜45球はv2.2と同一、200球以降1.08s頭打ち）
    OPENING_DURATION_SEC: 1.50,
    WINDUP_SEC: 0.30,
    MIN_SPAWN_INTERVAL_SEC: 2.28,
    SPAWN_INTERVAL_KNOTS: [
      [1, 2.28],
      [20, 1.93],
      [45, 1.73],
      [80, 1.50],
      [120, 1.32],
      [160, 1.20],
      [200, 1.08]
    ],
    AFTERGLOW_LAND_SEC: 0,
    AFTERGLOW_MERGE_SEC: 0,
    AFTERGLOW_CHAIN4_SEC: 0.35,
    AFTERGLOW_STAGE5_FIRST_SEC: 0.50,
    AFTERGLOW_STAGE6_FIRST_SEC: 0,
    PETIT_CHORUS_DURATION_SEC: 0.65,
    GRAND_CHORUS_HOLD_SEC: 2.50,
    GRAND_CHORUS_SHORT_DURATION_SEC: 1.20,
    AFTERGLOW_GRAND_CHORUS_EXTRA_SEC: 0,
    ENDING_JELLY_SEC: 0.60,

    // 演出拍並べ・波紋・パーティクル上限・BGMテンポ
    PRESENT_MIN_INTERVAL_SEC: 0.10,
    PRESENT_MAX_DELAY_SEC: 0.35,
    RIPPLE_DELAY_MIN_SEC: 0.030,
    RIPPLE_DELAY_MAX_SEC: 0.080,
    RIPPLE_CHAIN_BONUS_PER_STEP: 0.15, // 連鎖1段ごとに+15%
    RIPPLE_CHAIN_BONUS_CAP: 0.60, // 上限+60%
    MAX_PARTICLES: 60,
    BGM_BPM: 118,
    BGM_BPM_KNOTS: [
      [1, 118],
      [45, 118],
      [200, 132]
    ],
    BEAT_WOBBLE_SCALE_KNOTS: [
      [1, 1.0],
      [45, 1.0],
      [200, 2.0]
    ],

    // こぼれライフ制（REVIEW16_SYNTHESIS）
    MAX_LIVES: 3,
    OVERFLOW_GRACE_SEC: 2.5,
    OVERFLOW_LAST_LIFE_GRACE_SEC: 3.0, // 残りライフ1（背水の間）
    OVERFLOW_COOLDOWN_SEC: 2.5,
    OVERFLOW_LAND_EXCLUDE_SEC: 0.60, // 着地後0.6秒未満は判定対象外
    SPILL_BREATHER_SEC: 2.0, // こぼれ直後のひと息（新規出現停止）
    SPILL_REWIND_BALLS: 10, // こぼれ1回ごとのテンポ巻き戻し球数
    HESITATION_HEIGHT_RATIO: 0.90, // ジウのためらい閾値（警戒線の90%以上）
    HESITATION_EXTRA_SEC: 0.35, // 次の出現間隔に+0.35s（重ねがけなし）
    SPAWN_BLOCKED_SEC: 1.5, // 出現口ふさがり連続1.5秒でこぼれ扱い
    PINCH_WARN_RATIO: 0.80,
    PINCH_FLUSTER_RATIO: 0.90,
    PINCH_RELIEF_RATIO: 0.72,

    // 慈雨（初回15秒＋初合体後解禁、使用後は実合体回数 35/45/55 で再チャージ・ストック上限1）
    JIU_UNLOCK_SEC: 15,
    JIU_DURATION_SEC: 2.2,
    JIU_WATER_RATIO: 0.33,
    JIU_MAX_FLOAT_STAGE: 3,
    JIU_MAX_STOCK: 1,
    JIU_RECHARGE_MERGES: [35, 45, 55],

    // 合体・連鎖・スコア帯（v2.2据え置き）
    CHAIN_WINDOW_SEC: 1.15,
    CHAIN_MULTS: [1.0, 1.0, 1.4, 1.8, 2.3, 2.8],
    STAGE7_PAIR_BONUS: 3500,
    SCORE_TIERS: [0, 1200, 4000, 9500, 17500]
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
   * v3.0 ペーシング共通計算（ゲーム本体・目安点シミュレータ共通）
   */
  Kaeru.Pacing = {
    lerpKnots: lerpKnots,
    getEffectiveBallNumber: function (ballNum1Based, tempoRewindBalls) {
      return Math.max(1, (ballNum1Based || 1) - Math.max(0, tempoRewindBalls || 0));
    },
    getMinSpawnInterval: function (refBallNum1Based, prevFastDrop, isHighStack) {
      var base = lerpKnots(refBallNum1Based, Kaeru.RULES.SPAWN_INTERVAL_KNOTS);
      var interval = prevFastDrop
        ? Math.max(
            Kaeru.RULES.FAST_DROP_MIN_INTERVAL_SEC,
            base - Kaeru.RULES.FAST_DROP_INTERVAL_REDUCTION_SEC
          )
        : base;
      if (isHighStack) {
        interval += Kaeru.RULES.HESITATION_EXTRA_SEC;
      }
      return interval;
    },
    getBaseSinkSpeed: function (refBallNum1Based) {
      return lerpKnots(refBallNum1Based, Kaeru.RULES.SINK_KNOTS);
    },
    getGuideMaxVx: function (refBallNum1Based) {
      return lerpKnots(refBallNum1Based, Kaeru.RULES.GUIDE_VX_KNOTS);
    },
    getBgmBpm: function (refBallNum1Based) {
      return lerpKnots(refBallNum1Based, Kaeru.RULES.BGM_BPM_KNOTS);
    },
    getBeatWobbleScale: function (refBallNum1Based) {
      return lerpKnots(refBallNum1Based, Kaeru.RULES.BEAT_WOBBLE_SCALE_KNOTS);
    },
    getOverflowGraceSec: function (lives) {
      return (lives !== undefined && lives <= 1)
        ? Kaeru.RULES.OVERFLOW_LAST_LIFE_GRACE_SEC
        : Kaeru.RULES.OVERFLOW_GRACE_SEC;
    },
    getJiuRechargeRequired: function (useCount) {
      var u = Math.max(0, useCount | 0);
      if (u <= 0) return 0;
      var table = Kaeru.RULES.JIU_RECHARGE_MERGES;
      return table[Math.min(table.length - 1, u - 1)];
    },
    getWaveBagCounts: function (waveIndex0Based, waveBagsOverride) {
      var bags = waveBagsOverride || Kaeru.RULES.WAVE_BAGS;
      var idx = Math.min(bags.length - 1, Math.max(0, waveIndex0Based | 0));
      return bags[idx];
    },
    /**
     * 出現時に1回だけ、出現X±移動範囲1/3以内の最高点から落下距離を見積もり、
     * 距離÷0.9秒を超える場合は速度を落とす（下限110px/s、落下中は固定）
     */
    computeSpawnSinkSpeed: function (refBallNum1Based, stage, spawnX, bowl, existingBalls) {
      var baseSink = lerpKnots(refBallNum1Based, Kaeru.RULES.SINK_KNOTS);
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
   * 日替わりシードから無限20球バッグ列＋4帯出現X＋初期盤面パラメータを決定論的に生成（v3.0）
   * - 初期盤面・バッグ生成・出現X生成を独立ストリームに分離し、演出・慈雨・入力で乱数を一切消費しない
   * - 出現Xはバッグをまたいで同じ帯の連続を避ける規則を維持
   */
  Kaeru.createDailyRunData = function (dateKey, waveBagsOverride) {
    var key = dateKey || Kaeru.getTodayKey();
    var seed = Kaeru.hashString("kaerudama-v3.0-" + key);
    var initRnd = Kaeru.mulberry32((seed ^ 0x13579bdf) >>> 0);
    var bagRnd = Kaeru.mulberry32((seed ^ 0x2468ace1) >>> 0);
    var spawnXRnd = Kaeru.mulberry32((seed ^ 0x9e3779b9) >>> 0);

    var templateIndex = Math.floor(initRnd() * 4);
    var mirrorInitial = initRnd() < 0.5;
    var initialSeed = Math.floor(initRnd() * 0xffffffff) >>> 0;

    var zones = [
      [66, 128],
      [130, 184],
      [190, 245],
      [248, 309]
    ];
    var prevZone = -1;
    var queue = [];
    var spawnXs = [];
    var spawnZones = [];
    var generatedWaves = 0;

    function generateNextWaveBag() {
      var counts = Kaeru.Pacing.getWaveBagCounts(generatedWaves, waveBagsOverride);
      var bag = [];
      var st, k;
      for (st = 1; st <= 4; st++) {
        var cnt = counts[st] || 0;
        for (k = 0; k < cnt; k++) bag.push(st);
      }
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(bagRnd() * (i + 1));
        var tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      for (var m = 0; m < bag.length; m++) {
        queue.push(bag[m]);
        var z = Math.floor(spawnXRnd() * zones.length);
        if (z === prevZone) z = (z + 1 + Math.floor(spawnXRnd() * (zones.length - 1))) % zones.length;
        prevZone = z;
        var range = zones[z];
        var sx = Math.round(range[0] + spawnXRnd() * (range[1] - range[0]));
        spawnXs.push(sx);
        spawnZones.push(z);
      }
      generatedWaves++;
    }

    function ensureLength(minLen) {
      var target = Math.max(0, minLen | 0);
      while (queue.length < target) {
        generateNextWaveBag();
      }
    }

    // 初期状態で波1〜3（60球分）を先行生成しておく
    ensureLength(60);

    return {
      dateKey: key,
      seed: seed,
      seedHex: seed.toString(16).toUpperCase().padStart(8, "0").slice(0, 6),
      queue: queue,
      spawnXs: spawnXs,
      spawnZones: spawnZones,
      templateIndex: templateIndex,
      mirrorInitial: mirrorInitial,
      initialSeed: initialSeed,
      ensureLength: ensureLength,
      getStage: function (idx) {
        ensureLength(idx + 1);
        return queue[idx];
      },
      getSpawnX: function (idx) {
        ensureLength(idx + 1);
        return spawnXs[idx];
      },
      getGeneratedWaveCount: function () {
        return generatedWaves;
      }
    };
  };

  /** localStorage ラッパー（安全フォールバック＋型検証付き・v3.0専用キーでv2.2と完全分離） */
  var STORAGE_KEY = "kaerudama_proto_v30";
  var memoryFallback = {
    bestScore: 0,
    bestBalls: 0,
    bestStage: 1,
    seenStages: [1],
    dailyRuns: {},
    dailyBenchmarks: {},
    muted: false
  };

  function defaultStore() {
    return {
      bestScore: 0,
      bestBalls: 0,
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
      out.bestScore = Math.max(0, Math.round(raw.bestScore));
    }
    if (typeof raw.bestBalls === "number" && isFinite(raw.bestBalls)) {
      out.bestBalls = Math.max(0, Math.floor(raw.bestBalls));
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
        if (typeof bkey === "string" && bval && typeof bval === "object" && !Array.isArray(bval)) {
          if (typeof bval.score === "number" && isFinite(bval.score) && bval.score >= 0) {
            db[bkey] = {
              score: Math.round(bval.score),
              balls: typeof bval.balls === "number" && isFinite(bval.balls) && bval.balls >= 0 ? Math.floor(bval.balls) : 0
            };
          }
        } else if (typeof bkey === "string" && typeof bval === "number" && isFinite(bval) && bval >= 0) {
          db[bkey] = { score: Math.round(bval), balls: 0 };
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
    STORAGE_KEY: STORAGE_KEY,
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
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v3.0";
      var cacheKey = dateKey + "@" + ver;
      if (s.dailyBenchmarks && s.dailyBenchmarks[cacheKey]) {
        var entry = s.dailyBenchmarks[cacheKey];
        return { score: entry.score, balls: entry.balls };
      }
      return null;
    },
    setDailyBenchmark: function (dateKey, benchVal, ruleVersion) {
      if (!dateKey || benchVal === null || benchVal === undefined) return;
      var sc = typeof benchVal === "object" ? benchVal.score : benchVal;
      var bl = typeof benchVal === "object" ? benchVal.balls : 0;
      if (typeof sc !== "number" || !isFinite(sc)) return;
      var s = loadStore();
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v3.0";
      var cacheKey = dateKey + "@" + ver;
      s.dailyBenchmarks = s.dailyBenchmarks || {};
      s.dailyBenchmarks[cacheKey] = {
        score: Math.max(0, Math.round(sc)),
        balls: typeof bl === "number" && isFinite(bl) ? Math.max(0, Math.floor(bl)) : 0
      };
      saveStore(s);
    },
    recordMatchResult: function (dateKey, score, maxStage, survivedBalls) {
      var s = loadStore();
      var safeScore = typeof score === "number" && isFinite(score) ? Math.max(0, Math.round(score)) : 0;
      var safeBalls = typeof survivedBalls === "number" && isFinite(survivedBalls) ? Math.max(0, Math.floor(survivedBalls)) : 0;
      var safeStage = typeof maxStage === "number" && isFinite(maxStage) ? Math.max(1, Math.min(7, Math.floor(maxStage))) : 1;
      var prevBestScore = s.bestScore || 0;
      var prevBestBalls = s.bestBalls || 0;
      var prevBestStage = s.bestStage || 1;
      var isNewRecord = safeScore > prevBestScore;
      var isNewBestBalls = safeBalls > prevBestBalls;
      if (isNewRecord) s.bestScore = safeScore;
      if (isNewBestBalls) s.bestBalls = safeBalls;
      if (safeStage > prevBestStage) s.bestStage = safeStage;
      s.dailyRuns = s.dailyRuns || {};
      s.dailyRuns[dateKey] = (s.dailyRuns[dateKey] || 0) + 1;
      saveStore(s);
      return {
        prevBestScore: prevBestScore,
        bestScore: s.bestScore,
        prevBestBalls: prevBestBalls,
        bestBalls: s.bestBalls,
        bestStage: s.bestStage,
        isNewRecord: isNewRecord,
        isNewBestBalls: isNewBestBalls,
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
