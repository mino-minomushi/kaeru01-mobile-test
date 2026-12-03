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
   * v3.1 苔玉定義（REVIEW19_SYNTHESIS / BUILD_V31_BRIEF 準拠）
   * - 直径52px（段階3と同寸）、密度は通常段階3の1.35倍、静止摩擦0.60、揺れ振幅は通常の半分、慈雨で浮かない
   */
  Kaeru.MOSS_STAGE = "moss";
  Kaeru.MOSS_SPEC = {
    stage: Kaeru.MOSS_STAGE,
    isMoss: true,
    name: "苔玉",
    shortName: "苔玉",
    diameter: 52,
    radius: 26,
    score: 0,
    bloomScore: 120,
    color: "#4a6f3d",
    splashColor: "#78a962",
    buoyancy: 0,
    density: 0.0014 * (1 + 3 * 0.14) * 1.35,
    friction: 0.40,
    frictionStatic: 0.60,
    restitution: 0.08,
    springK: 420,
    springDamp: 8.5,
    wobbleAmpScale: 0.5,
    frogSrc: null,
    callLabel: "ぽん"
  };

  Kaeru.isMossStage = function (stage) {
    return stage === Kaeru.MOSS_STAGE;
  };

  Kaeru.getBallSpec = function (stage) {
    if (stage === Kaeru.MOSS_STAGE) return Kaeru.MOSS_SPEC;
    return Kaeru.STAGES[stage] || null;
  };

  /**
   * v3.1 ルール＆調整パラメータ（REVIEW19_SYNTHESIS / BUILD_V31_BRIEF 準拠）
   * - 苔玉＋通り雨＋最小土台2点（旅立ちライフ回復上限2回、後半バッグ適正化）
   * - 1〜60球の配分・球列・初期盤面および速度・物理・安全弁・慈雨再チャージは v3.0 据え置き
   */
  Kaeru.RULES = {
    CANVAS_WIDTH: 375,
    LOGICAL_HEIGHT: 667,
    RULE_VERSION: "v3.5",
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
    // 波ごとの20球バッグ内訳（段階1 / 2 / 3 / 4 / 苔玉・REVIEW19_SYNTHESIS 確定仕様）
    // 波1〜3合計: 段階1=20, 段階2=22, 段階3=18, 段階4=0, 苔玉=0（v3.0/v2.2と完全同一）
    // 波4以降は段階4上限4・段階1最低2を維持しつつ苔玉を組み込み（合計20維持）
    WAVE_BAGS: [
      { 1: 7, 2: 7, 3: 6, 4: 0, moss: 0 }, // 波1 (1〜20)
      { 1: 7, 2: 7, 3: 6, 4: 0, moss: 0 }, // 波2 (21〜40)
      { 1: 6, 2: 8, 3: 6, 4: 0, moss: 0 }, // 波3 (41〜60)
      { 1: 4, 2: 6, 3: 6, 4: 2, moss: 2 }, // 波4 (61〜80)
      { 1: 4, 2: 5, 3: 6, 4: 3, moss: 2 }, // 波5 (81〜100)
      { 1: 3, 2: 5, 3: 6, 4: 3, moss: 3 }, // 波6 (101〜120)
      { 1: 3, 2: 4, 3: 5, 4: 4, moss: 4 }, // 波7 (121〜140)
      { 1: 3, 2: 4, 3: 5, 4: 4, moss: 4 }, // 波8 (141〜160)
      { 1: 2, 2: 4, 3: 5, 4: 4, moss: 5 }, // 波9 (161〜180)
      { 1: 2, 2: 4, 3: 5, 4: 4, moss: 5 }, // 波10 (181〜200)
      { 1: 2, 2: 3, 3: 5, 4: 4, moss: 6 }  // 波11以降 (201〜・固定)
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
    DEPARTURE_LIFE_RECOVER_MAX: 2, // v3.1: 旅立ちによるライフ回復は1試合最大2回まで（満タン時は消費しない）
    SCORE_TIERS: [0, 1200, 4000, 9500, 17500],

    // 苔玉パラメータ（v3.1・REVIEW19_SYNTHESIS 確定仕様）
    MOSS_MAX_HP: 2,
    MOSS_ADJACENT_MARGIN_PX: 8,
    MOSS_BLOOM_SCORE: 120,
    MOSS_WEATHER_BALLS: 45, // 出現から45通常球経過後の次通常球出現直前に風化消滅（無得点）
    MOSS_WEATHER_OMEN_REMAINING: 10, // 残り10球未満で前兆微揺れ
    MOSS_SIMULTANEOUS_CAP: 6, // 1〜200球目の同時存在上限
    MOSS_SIMULTANEOUS_CAP_LATE: 7, // 201球目以降の同時存在上限
    MOSS_SIMULTANEOUS_CAP_LATE_BALL: 201,
    MOSS_CAP_REPLACEMENT_STAGE: 2, // 上限到達時の置換段階（決定論的）
    MOSS_GUIDE_MIN_BALL: 61,
    MOSS_GUIDE_TEXT: "苔玉だ！となりで合体させると咲くよ",

    // 通り雨パラメータ（v3.1・REVIEW19_SYNTHESIS 確定仕様）
    SQUALL_ENABLED: true, // Step 1(false) / Step 2(true) の計測切り分け用
    SQUALL_FIRST_BALL: 90,
    SQUALL_EARLY_INTERVAL: 40, // 90 -> 130 -> 170 -> 210
    SQUALL_LATE_START_BALL: 210,
    SQUALL_LATE_INTERVAL: 30, // 210 -> 240 -> 270 -> ...
    SQUALL_WARN_BALLS: 3, // 3通常球前から予告
    SQUALL_DROP_INTERVAL_SEC: 0.18,
    SQUALL_POST_WAIT_SEC: 0.50,
    SQUALL_PINCH_HIGH_RATIO: 0.85, // 85%以上で最大3通常球待機
    SQUALL_PINCH_RELIEF_RATIO: 0.72, // 72%未満でフル発動
    SQUALL_PINCH_MAX_WAIT_BALLS: 3, // 3球待機しても72%未満に下がらなければ両端2球に半減発動
    SQUALL_WAVES: [
      { lanes: [80, 187.5, 295], stages: [1, 2, 3] },        // 90球目（第1波）
      { lanes: [68, 148, 227, 307], stages: [1, 2, 3, 3] },  // 130球目（第2波）
      { lanes: [68, 148, 227, 307], stages: [2, 3, 2, 3] },  // 170球目（第3波）
      { lanes: [68, 148, 227, 307], stages: [2, 3, 3, 4] }   // 210球目以降（30球毎）
    ]
  };

  /**
   * v3.4 ジウ演出定義（Phase 1 + Phase 3 表情差分・演出専用）
   * - ルール・物理・シードには一切影響しない
   */
  Kaeru.JIU_PRESENTATION = {
    SPEECH_GLOBAL_MIN_INTERVAL_SEC: 6.0,
    SPEECH_HIGH_PRIORITY_THRESHOLD: 90,
    SPEECH_HIGH_PRIORITY_MIN_INTERVAL_SEC: 2.0,
    SPEECH_DEFAULT_ID_COOLDOWN_SEC: 30.0,
    SPEECH_WINDOW_SEC: 60.0,
    SPEECH_WINDOW_MAX_COUNT: 3,
    SPEECH_PREEMPT_PRIORITY_DIFF: 15,
    ROTATION_NORMAL_LIMIT_RAD: 0.042, // 通常 ±2.4°
    ROTATION_BURST_LIMIT_RAD: 0.066,  // 大反応時 ±3.8°
    SQUASH_SCALE_Y_AMP: 0.025,
    SQUASH_SCALE_X_AMP: 0.015,
    BREATH_PERIOD_NORMAL_SEC: 4.0,
    BREATH_PERIOD_LAST_LIFE_SEC: 2.6,
    PORTRAIT_CROSSFADE_MS: 140
  };

  /**
   * v3.4 ジウ表情差分マニフェスト（8スロット amend 準拠・演出専用）
   * - プリロード優先順：smile（即時）→ calm（high）→ worry → excited → amazed → fluster → relief → rain
   */
  Kaeru.JIU_PORTRAIT_MANIFEST = {
    defaultSlot: "smile",
    preloadOrder: ["calm", "worry", "excited", "amazed", "fluster", "relief", "rain"],
    slots: {
      smile:   { src: "assets/jiu.jpg",          preload: "immediate" },
      calm:    { src: "assets/jiu_calm.webp",    preload: "high" },
      worry:   { src: "assets/jiu_worry.webp",   preload: "normal" },
      excited: { src: "assets/jiu_excited.webp", preload: "normal" },
      amazed:  { src: "assets/jiu_amazed.webp",  preload: "normal" },
      fluster: { src: "assets/jiu_fluster.webp", preload: "low" },
      relief:  { src: "assets/jiu_relief.webp",  preload: "low" },
      rain:    { src: "assets/jiu_rain.webp",    preload: "low" }
    },
    expressionToSlot: {
      smile:   "smile",
      groove:  "smile",
      calm:    "calm",
      excited: "excited",
      encore:  "excited",
      cheer:   "excited",
      amazed:  "amazed",
      rain:    "rain",
      worry:   "worry",
      fluster: "fluster",
      relief:  "relief",
      sigh:    "relief"
    }
  };

  /**
   * v3.4 リザルト画面ミニポートレート労いひとことテーブル（JIU_PHASE3_DESIGN §4-3 準拠）
   */
  Kaeru.JIU_RESULT_LINES = {
    cheer_record: { expression: "cheer",  tone: "tone-cheer",  text: "しんきろく、すごーいっ！" },
    cheer_chorus: { expression: "cheer",  tone: "tone-cheer",  text: "だいがっしょう、たのしかったね♪" },
    smile:        { expression: "smile",  tone: "tone-warm",   text: "いっぱいあそんだね！またやろっ♪" },
    relief:       { expression: "relief", tone: "tone-relief", text: "ゆっくりでだいじょうぶ、もういっかい♪" }
  };

  Kaeru.JIU_SPEECH_LINES = {
    opening:      { id: "opening",      text: "せーのっ！",               priority: 80, cooldownSec: 30, tone: "warm",  durationMs: 1500 },
    chain3:       { id: "chain3",       text: "すごーい！",               priority: 65, cooldownSec: 20, tone: "cheer", durationMs: 1500 },
    chain4:       { id: "chain4",       text: "つづいたっ！",             priority: 70, cooldownSec: 20, tone: "cheer", durationMs: 1500 },
    leapfrog:     { id: "leapfrog",     text: "わっ、とびきゅう！",       priority: 74, cooldownSec: 30, tone: "cheer", durationMs: 1600 },
    birth_small:  { id: "birth_small",  text: "ちっちゃいね♪",           priority: 75, cooldownSec: 30, tone: "warm",  durationMs: 1500 },
    birth_big:    { id: "birth_big",    text: "おおきいねっ！",           priority: 78, cooldownSec: 30, tone: "cheer", durationMs: 1500 },
    birth_cobalt: { id: "birth_cobalt", text: "あおいこ、きたっ！",       priority: 82, cooldownSec: 30, tone: "cheer", durationMs: 1650 },
    grand_chorus: { id: "grand_chorus", text: "みんな、うたってる！",     priority: 98, cooldownSec: 30, tone: "cheer", durationMs: 1900 },
    departure:    { id: "departure",    text: "いってらっしゃい♪",       priority: 94, cooldownSec: 30, tone: "cheer", durationMs: 1750 },
    life_recover: { id: "life_recover", text: "はっぱ、もどったよ！",     priority: 95, cooldownSec: 30, tone: "warm",  durationMs: 1750 },
    rain_ready:   { id: "rain_ready",   text: "じう、つかえるよ！",       priority: 60, cooldownSec: 30, tone: "rain",  durationMs: 1600 },
    rain_start:   { id: "rain_start",   text: "ふって、じう！",           priority: 88, cooldownSec: 30, tone: "rain",  durationMs: 1550 },
    squall_warn:  { id: "squall_warn",  text: "あ、とおりあめ！",         priority: 68, cooldownSec: 30, maxPerMatch: 2, tone: "rain", durationMs: 1600 },
    pinch_care:   { id: "pinch_care",   text: "ゆっくりで だいじょうぶ！", priority: 72, cooldownSec: 30, tone: "warm",  durationMs: 1800 },
    relief:       { id: "relief",       text: "ふぅ、よかったぁ",         priority: 55, cooldownSec: 45, tone: "warm",  durationMs: 1550 }
  };

  /**
   * v3.5 進行連動 BGM マニフェスト（Phase 2・演出専用・ルール/物理/シード不変）
   * - loopStartSec / loopEndSec は配置済み実音源（44.1kHz stereo -16 LUFS 112kbps MP3）の
   *   実測BPM・小節境界・クロマ/RMS一致点から決定
   *   - bgm_calm.mp3   (実長 70.00s / 実測 120.34 BPM): 32小節周期 63.82s + cf 2.0s / 末尾余白 2.54s
   *   - bgm_lively.mp3 (実長 70.00s / 実測 130.75 BPM): 32小節周期 58.74s + cf 2.0s / 末尾余白 3.47s
   *   - bgm_pinch.mp3  (実長 61.80s / 実測 136.00 BPM): 32小節周期 56.47s (折り返し 57.07s → 0.60s) + cf 1.8s / 有効区間 58.27s / 末尾余白 2.93s
   */
  Kaeru.BGM_MANIFEST = {
    defaultTrack: "calm",
    preloadOrder: ["calm", "lively", "pinch"],
    tracks: {
      calm: {
        src: "assets/bgm_calm.mp3",
        bpm: 120,
        measuredBpm: 120.34,
        loopBars: 32,
        key: "C",
        durationSec: 70.0,
        introSec: 0.0,
        loopStartSec: 1.64,
        loopEndSec: 67.46,
        crossfadeSec: 2.0,
        gainTrim: 1.00,
        preload: "high"
      },
      lively: {
        src: "assets/bgm_lively.mp3",
        bpm: 128,
        measuredBpm: 130.75,
        loopBars: 32,
        key: "C",
        durationSec: 70.0,
        introSec: 0.0,
        loopStartSec: 5.79,
        loopEndSec: 66.53,
        crossfadeSec: 2.0,
        gainTrim: 0.95,
        preload: "normal"
      },
      pinch: {
        src: "assets/bgm_pinch.mp3",
        bpm: 132,
        measuredBpm: 136.00,
        loopBars: 32,
        key: "C",
        durationSec: 61.8,
        introSec: 0.0,
        loopStartSec: 0.60,
        loopEndSec: 58.87,
        crossfadeSec: 1.8,
        gainTrim: 0.95,
        preload: "low"
      }
    }
  };

  /**
   * v3.5 BGM 状態遷移・ヒステリシス・3バス・DSP 修飾定数（JIU_PHASE2_DESIGN §1, §2, §5 準拠）
   */
  Kaeru.BGM_CONFIG = {
    MASTER_GAIN: 0.72,
    SFX_BUS_GAIN: 1.00,
    VOICE_BUS_GAIN: 0.85,
    BGM_BUS_GAIN: 0.18,
    LOOKAHEAD_INTERVAL_MS: 200,
    LOOKAHEAD_MARGIN_SEC: 0.5,
    CURVE_STEPS: 64,
    DSP_TIME_CONSTANT_RATIO: 0.35,
    MIN_STAY_SEC: 4.0,
    PINCH_HIGH_RATIO: 0.90,
    PINCH_HIGH_HOLD_SEC: 1.2,
    PINCH_LAST_LIFE_RATIO: 0.80,
    PINCH_RELIEF_RATIO: 0.72,
    LIVELY_ENTER_REF_BALL: 61,
    LIVELY_EXIT_REF_BALL: 55,
    LIVELY_ENTER_TIER: 2,
    LIVELY_EXIT_TIER: 1,
    LIVELY_BOOST_SEC: 12.0,
    FADE_SEC: {
      openingUnlock: 0.45,
      phaseEnd: 1.2,
      pinchEnter: 0.9,
      pinchExit: 1.4,
      livelyNormal: 1.8,
      livelyEncore: 0.6,
      calmNormal: 1.8,
      unmuteResume: 0.6,
      visibilityHide: 0.08,
      visibilityShow: 0.35
    },
    DSP: {
      normal:       { lpfHz: 18000, duck: 1.00, attackSec: 0.20, releaseSec: 0.40 },
      chain3:       { lpfHz: 18000, duck: 0.85, holdSec: 0.35, attackSec: 0.03, releaseSec: 0.30 },
      squall:       { lpfHz: 5200,  duck: 0.88, attackSec: 0.25, releaseSec: 0.50 },
      rain:         { lpfHz: 1400,  duck: 0.58, attackSec: 0.22, releaseSec: 0.45 },
      petit_chorus: { lpfHz: 18000, duck: 0.50, attackSec: 0.08, releaseSec: 0.35 },
      grand_chorus: { lpfHz: 1200,  duck: 0.15, attackSec: 0.15, releaseSec: 0.50 },
      short_chorus: { lpfHz: 4000,  duck: 0.38, attackSec: 0.10, releaseSec: 0.40 },
      voice_duck:   { duck: 0.68,   attackSec: 0.04, releaseSec: 0.22 },
      ending_jelly: { lpfHz: 2400,  duck: 0.60, attackSec: 0.20, releaseSec: 0.40 },
      result_cheer: { lpfHz: 4500,  duck: 0.62, attackSec: 0.60, releaseSec: 0.40 },
      result_calm:  { lpfHz: 2400,  duck: 0.48, attackSec: 0.60, releaseSec: 0.40 }
    }
  };

  /**
   * v3.5 ジウ語チャープ音プリセット（18 ID：セリフ15種＋リザルト3分岐・JIU_PHASE2_DESIGN §4 準拠）
   * - 波形：triangle 基音 ＋ sine +1oct (20%) 息成分 → HP 480Hz ＋ BP 1650〜2300Hz (Q=3.2)
   * - 全18種で 0.18s <= totalDur <= 0.38s、peakGain <= 0.13、Cメジャーペンタトニック高域寄り
   */
  Kaeru.JIU_CHIRP_PRESETS = {
    opening: {
      id: "opening",
      archetype: "cheer_up",
      startDelaySec: 0.02,
      totalDur: 0.26,
      hpHz: 480,
      bpHz: 2050,
      bpQ: 3.2,
      peakGain: 0.115,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 659.25, f1: 710.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.085, dur: 0.075, f0: 783.99, f1: 830.00, bendSec: 0.030, gain: 0.110 },
        { start: 0.175, dur: 0.085, f0: 1046.50, f1: 1174.66, bendSec: 0.040, gain: 0.115 }
      ]
    },
    chain3: {
      id: "chain3",
      archetype: "cheer_up",
      startDelaySec: 0.11,
      totalDur: 0.26,
      hpHz: 480,
      bpHz: 2100,
      bpQ: 3.2,
      peakGain: 0.120,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 783.99, f1: 830.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.085, dur: 0.075, f0: 880.00, f1: 932.33, bendSec: 0.030, gain: 0.112 },
        { start: 0.175, dur: 0.085, f0: 1046.50, f1: 1174.66, bendSec: 0.040, gain: 0.120 }
      ]
    },
    chain4: {
      id: "chain4",
      archetype: "cheer_up",
      startDelaySec: 0.11,
      totalDur: 0.32,
      hpHz: 480,
      bpHz: 2150,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.065, f0: 783.99, f1: 830.00, bendSec: 0.028, gain: 0.105 },
        { start: 0.080, dur: 0.065, f0: 880.00, f1: 940.00, bendSec: 0.028, gain: 0.112 },
        { start: 0.160, dur: 0.065, f0: 1046.50, f1: 1108.73, bendSec: 0.028, gain: 0.118 },
        { start: 0.235, dur: 0.085, f0: 1174.66, f1: 1318.51, bendSec: 0.042, gain: 0.125 }
      ]
    },
    birth_big: {
      id: "birth_big",
      archetype: "cheer_up",
      startDelaySec: 0.12,
      totalDur: 0.27,
      hpHz: 480,
      bpHz: 2000,
      bpQ: 3.2,
      peakGain: 0.120,
      syllables: [
        { start: 0.00, dur: 0.075, f0: 659.25, f1: 720.00, bendSec: 0.032, gain: 0.105 },
        { start: 0.090, dur: 0.075, f0: 880.00, f1: 932.33, bendSec: 0.032, gain: 0.112 },
        { start: 0.185, dur: 0.085, f0: 1046.50, f1: 1174.66, bendSec: 0.040, gain: 0.120 }
      ]
    },
    birth_cobalt: {
      id: "birth_cobalt",
      archetype: "cheer_up",
      startDelaySec: 0.12,
      totalDur: 0.34,
      hpHz: 480,
      bpHz: 2200,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.065, f0: 783.99, f1: 880.00, bendSec: 0.030, gain: 0.108 },
        { start: 0.085, dur: 0.070, f0: 1046.50, f1: 987.77, bendSec: 0.030, gain: 0.115 },
        { start: 0.170, dur: 0.070, f0: 880.00, f1: 960.00, bendSec: 0.030, gain: 0.112 },
        { start: 0.255, dur: 0.085, f0: 1174.66, f1: 1318.51, bendSec: 0.042, gain: 0.125 }
      ]
    },
    departure: {
      id: "departure",
      archetype: "cheer_up",
      startDelaySec: 0.12,
      totalDur: 0.36,
      hpHz: 480,
      bpHz: 2200,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 783.99, f1: 825.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.090, dur: 0.070, f0: 880.00, f1: 932.33, bendSec: 0.030, gain: 0.112 },
        { start: 0.180, dur: 0.075, f0: 1046.50, f1: 1174.66, bendSec: 0.035, gain: 0.118 },
        { start: 0.275, dur: 0.085, f0: 1174.66, f1: 1318.51, bendSec: 0.045, gain: 0.125 }
      ]
    },
    life_recover: {
      id: "life_recover",
      archetype: "cheer_up",
      startDelaySec: 0.12,
      totalDur: 0.34,
      hpHz: 480,
      bpHz: 2050,
      bpQ: 3.2,
      peakGain: 0.120,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 659.25, f1: 710.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.085, dur: 0.070, f0: 783.99, f1: 840.00, bendSec: 0.030, gain: 0.110 },
        { start: 0.170, dur: 0.070, f0: 1046.50, f1: 1108.73, bendSec: 0.030, gain: 0.115 },
        { start: 0.255, dur: 0.085, f0: 1174.66, f1: 1318.51, bendSec: 0.042, gain: 0.120 }
      ]
    },
    leapfrog: {
      id: "leapfrog",
      archetype: "amaze_pop",
      startDelaySec: 0.10,
      totalDur: 0.28,
      hpHz: 480,
      bpHz: 2250,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.080, f0: 783.99, f1: 1174.66, bendSec: 0.040, gain: 0.118 },
        { start: 0.100, dur: 0.075, f0: 1046.50, f1: 1174.66, bendSec: 0.035, gain: 0.115 },
        { start: 0.195, dur: 0.085, f0: 1046.50, f1: 1318.51, bendSec: 0.042, gain: 0.125 }
      ]
    },
    grand_chorus: {
      id: "grand_chorus",
      archetype: "amaze_pop",
      startDelaySec: 0.01,
      totalDur: 0.22,
      hpHz: 480,
      bpHz: 2300,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.060, f0: 880.00, f1: 960.00, bendSec: 0.025, gain: 0.110 },
        { start: 0.075, dur: 0.060, f0: 1046.50, f1: 1140.00, bendSec: 0.025, gain: 0.118 },
        { start: 0.145, dur: 0.075, f0: 1174.66, f1: 1318.51, bendSec: 0.035, gain: 0.125 }
      ]
    },
    birth_small: {
      id: "birth_small",
      archetype: "warm_cute",
      startDelaySec: 0.10,
      totalDur: 0.26,
      hpHz: 480,
      bpHz: 1950,
      bpQ: 3.0,
      peakGain: 0.110,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 783.99, f1: 740.00, bendSec: 0.030, gain: 0.102 },
        { start: 0.085, dur: 0.075, f0: 659.25, f1: 710.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.175, dur: 0.085, f0: 880.00, f1: 1046.50, bendSec: 0.040, gain: 0.110 }
      ]
    },
    rain_ready: {
      id: "rain_ready",
      archetype: "rain_shimmer",
      startDelaySec: 0.10,
      totalDur: 0.26,
      hpHz: 480,
      bpHz: 2200,
      bpQ: 2.8,
      peakGain: 0.110,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 880.00, f1: 920.00, bendSec: 0.028, gain: 0.100 },
        { start: 0.085, dur: 0.075, f0: 1046.50, f1: 1090.00, bendSec: 0.030, gain: 0.106 },
        { start: 0.175, dur: 0.085, f0: 1174.66, f1: 1210.00, bendSec: 0.035, gain: 0.110 }
      ]
    },
    rain_start: {
      id: "rain_start",
      archetype: "rain_shimmer",
      startDelaySec: 0.02,
      totalDur: 0.28,
      hpHz: 480,
      bpHz: 2250,
      bpQ: 2.8,
      peakGain: 0.115,
      syllables: [
        { start: 0.00, dur: 0.075, f0: 783.99, f1: 860.00, bendSec: 0.030, gain: 0.105 },
        { start: 0.095, dur: 0.075, f0: 1046.50, f1: 1120.00, bendSec: 0.030, gain: 0.110 },
        { start: 0.195, dur: 0.085, f0: 1046.50, f1: 1318.51, bendSec: 0.042, gain: 0.115 }
      ]
    },
    squall_warn: {
      id: "squall_warn",
      archetype: "rain_shimmer",
      startDelaySec: 0.02,
      totalDur: 0.25,
      hpHz: 480,
      bpHz: 2150,
      bpQ: 3.0,
      peakGain: 0.112,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 1046.50, f1: 880.00, bendSec: 0.035, gain: 0.112 },
        { start: 0.085, dur: 0.070, f0: 880.00, f1: 932.33, bendSec: 0.030, gain: 0.104 },
        { start: 0.170, dur: 0.080, f0: 987.77, f1: 1046.50, bendSec: 0.035, gain: 0.108 }
      ]
    },
    pinch_care: {
      id: "pinch_care",
      archetype: "gentle_care",
      startDelaySec: 0.03,
      totalDur: 0.30,
      hpHz: 480,
      bpHz: 1650,
      bpQ: 2.8,
      peakGain: 0.108,
      syllables: [
        { start: 0.00, dur: 0.080, f0: 783.99, f1: 720.00, bendSec: 0.035, gain: 0.105 },
        { start: 0.100, dur: 0.080, f0: 659.25, f1: 587.33, bendSec: 0.035, gain: 0.102 },
        { start: 0.215, dur: 0.085, f0: 587.33, f1: 659.25, bendSec: 0.040, gain: 0.108 }
      ]
    },
    relief: {
      id: "relief",
      archetype: "gentle_care",
      startDelaySec: 0.02,
      totalDur: 0.24,
      hpHz: 480,
      bpHz: 1750,
      bpQ: 2.8,
      peakGain: 0.105,
      syllables: [
        { start: 0.00, dur: 0.085, f0: 783.99, f1: 659.25, bendSec: 0.042, gain: 0.105 },
        { start: 0.155, dur: 0.085, f0: 587.33, f1: 523.25, bendSec: 0.045, gain: 0.100 }
      ]
    },
    result_cheer: {
      id: "result_cheer",
      archetype: "cheer_up",
      startDelaySec: 0.04,
      totalDur: 0.36,
      hpHz: 480,
      bpHz: 2200,
      bpQ: 3.2,
      peakGain: 0.125,
      syllables: [
        { start: 0.00, dur: 0.070, f0: 783.99, f1: 860.00, bendSec: 0.030, gain: 0.108 },
        { start: 0.090, dur: 0.070, f0: 1046.50, f1: 1108.73, bendSec: 0.030, gain: 0.115 },
        { start: 0.180, dur: 0.075, f0: 1174.66, f1: 1244.51, bendSec: 0.032, gain: 0.120 },
        { start: 0.275, dur: 0.085, f0: 1174.66, f1: 1318.51, bendSec: 0.045, gain: 0.125 }
      ]
    },
    result_smile: {
      id: "result_smile",
      archetype: "warm_cute",
      startDelaySec: 0.04,
      totalDur: 0.28,
      hpHz: 480,
      bpHz: 1950,
      bpQ: 3.0,
      peakGain: 0.112,
      syllables: [
        { start: 0.00, dur: 0.075, f0: 659.25, f1: 710.00, bendSec: 0.032, gain: 0.102 },
        { start: 0.095, dur: 0.075, f0: 783.99, f1: 840.00, bendSec: 0.032, gain: 0.108 },
        { start: 0.195, dur: 0.085, f0: 880.00, f1: 1046.50, bendSec: 0.042, gain: 0.112 }
      ]
    },
    result_relief: {
      id: "result_relief",
      archetype: "gentle_care",
      startDelaySec: 0.04,
      totalDur: 0.28,
      hpHz: 480,
      bpHz: 1750,
      bpQ: 2.8,
      peakGain: 0.108,
      syllables: [
        { start: 0.00, dur: 0.075, f0: 659.25, f1: 622.25, bendSec: 0.032, gain: 0.102 },
        { start: 0.095, dur: 0.075, f0: 587.33, f1: 554.37, bendSec: 0.032, gain: 0.100 },
        { start: 0.195, dur: 0.085, f0: 587.33, f1: 659.25, bendSec: 0.040, gain: 0.108 }
      ]
    }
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
    getMossSimultaneousCap: function (ballNum1Based) {
      var n = Math.max(1, ballNum1Based || 1);
      return n >= (Kaeru.RULES.MOSS_SIMULTANEOUS_CAP_LATE_BALL || 201)
        ? (Kaeru.RULES.MOSS_SIMULTANEOUS_CAP_LATE || 7)
        : (Kaeru.RULES.MOSS_SIMULTANEOUS_CAP || 6);
    },
    getSquallScheduleBall: function (squallIndex1Based) {
      var idx = Math.max(1, squallIndex1Based | 0);
      var first = Kaeru.RULES.SQUALL_FIRST_BALL || 90;
      var earlyInt = Kaeru.RULES.SQUALL_EARLY_INTERVAL || 40;
      var lateStart = Kaeru.RULES.SQUALL_LATE_START_BALL || 210;
      var lateInt = Kaeru.RULES.SQUALL_LATE_INTERVAL || 30;
      var earlySteps = Math.max(0, Math.floor((lateStart - first) / Math.max(1, earlyInt)));
      if (idx - 1 <= earlySteps) {
        return first + (idx - 1) * earlyInt;
      }
      return lateStart + (idx - 1 - earlySteps) * lateInt;
    },
    /**
     * 出現時に1回だけ、出現X±移動範囲1/3以内の最高点から落下距離を見積もり、
     * 距離÷0.9秒を超える場合は速度を落とす（下限110px/s、落下中は固定）
     */
    computeSpawnSinkSpeed: function (refBallNum1Based, stage, spawnX, bowl, existingBalls) {
      var baseSink = lerpKnots(refBallNum1Based, Kaeru.RULES.SINK_KNOTS);
      var spec = Kaeru.getBallSpec(stage);
      var r = spec ? spec.radius : 15;
      var maxTravel = bowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
      var bandHalf = maxTravel / 3;
      var highestY = bowl.y1 - 4;
      if (existingBalls && existingBalls.length > 0) {
        for (var i = 0; i < existingBalls.length; i++) {
          var b = existingBalls[i];
          if (!b || b.mergedFlag || b.isGuided || b.squallFalling) continue;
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
   * 通り雨の1回分の落下プランを独立PRNGストリーム（日付シード＋回番号）で決定論的に生成（v3.1）
   * - 通常バッグ・出現Xの乱数ストリームを一切消費しない
   * - 同種カエル玉が隣接レーンにならない配置のみから均等選択する
   */
  function listNonAdjacentStagePermutations(stages) {
    var sorted = stages.slice().sort(function (a, b) { return a - b; });
    var used = new Array(sorted.length);
    var cur = [];
    var out = [];
    function backtrack() {
      if (cur.length === sorted.length) {
        out.push(cur.slice());
        return;
      }
      for (var i = 0; i < sorted.length; i++) {
        if (used[i]) continue;
        if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
        if (cur.length > 0 && cur[cur.length - 1] === sorted[i]) continue;
        used[i] = true;
        cur.push(sorted[i]);
        backtrack();
        cur.pop();
        used[i] = false;
      }
    }
    backtrack();
    if (out.length === 0) out.push(stages.slice());
    return out;
  }

  Kaeru.createSquallWavePlan = function (dateKey, squallIndex1Based) {
    var key = dateKey || Kaeru.getTodayKey();
    var idx = Math.max(1, squallIndex1Based | 0);
    var waves = Kaeru.RULES.SQUALL_WAVES;
    var waveDef = waves[Math.min(waves.length - 1, idx - 1)];
    var sSeed = Kaeru.hashString("kaerudama-v3.1-squall-" + key + "-" + idx);
    var sRnd = Kaeru.mulberry32(sSeed);

    var perms = listNonAdjacentStagePermutations(waveDef.stages);
    var chosen = perms[Math.floor(sRnd() * perms.length)];
    var items = [];
    for (var i = 0; i < waveDef.lanes.length; i++) {
      items.push({
        laneIndex: i,
        x: waveDef.lanes[i],
        stage: chosen[i]
      });
    }
    return {
      dateKey: key,
      squallIndex: idx,
      triggerBall: Kaeru.Pacing.getSquallScheduleBall(idx),
      seed: sSeed,
      items: items
    };
  };

  /**
   * 日替わりシードから無限20球バッグ列＋4帯出現X＋初期盤面パラメータを決定論的に生成（v3.1）
   * - 初期盤面・波1〜3（1〜60球）は v3.0 と完全同一（同一シード文字列・同一乱数消費順）
   * - 波4以降は苔玉を組み込み、シャッフル時に苔玉の2連続（波またぎ含む）を構造的に禁止
   * - 初期盤面・バッグ生成・出現X生成・通り雨を独立ストリームに分離し、演出・慈雨・入力で乱数を一切消費しない
   */
  Kaeru.createDailyRunData = function (dateKey, waveBagsOverride) {
    var key = dateKey || Kaeru.getTodayKey();
    // 序盤1〜60球の球列・初期盤面を v3.0 と完全一致させるためベースシード文字列を維持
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
      var mossCount = Math.max(0, counts.moss || 0);
      var bag = [];
      var st, k;

      if (mossCount === 0) {
        // 苔玉を含まない波（波1〜3）は v3.0 と完全同一のシャッフル・乱数消費順を維持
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
      } else {
        // 苔玉を含む波：非苔玉をシャッフルし、隙間スロットから重複なしで苔玉位置を選んで2連続（波またぎ含む）を構造的に禁止
        var frogs = [];
        for (st = 1; st <= 4; st++) {
          var fCnt = counts[st] || 0;
          for (k = 0; k < fCnt; k++) frogs.push(st);
        }
        for (var fi = frogs.length - 1; fi > 0; fi--) {
          var fj = Math.floor(bagRnd() * (fi + 1));
          var fTmp = frogs[fi];
          frogs[fi] = frogs[fj];
          frogs[fj] = fTmp;
        }
        var prevWasMoss = queue.length > 0 && queue[queue.length - 1] === Kaeru.MOSS_STAGE;
        var slotStart = prevWasMoss ? 1 : 0;
        var slots = [];
        for (var s = slotStart; s <= frogs.length; s++) slots.push(s);
        for (var si = slots.length - 1; si > 0; si--) {
          var sj = Math.floor(bagRnd() * (si + 1));
          var sTmp = slots[si];
          slots[si] = slots[sj];
          slots[sj] = sTmp;
        }
        var chosenSlotSet = {};
        var placeable = Math.min(mossCount, slots.length);
        for (var ci = 0; ci < placeable; ci++) {
          chosenSlotSet[slots[ci]] = true;
        }
        for (var pos = 0; pos <= frogs.length; pos++) {
          if (chosenSlotSet[pos]) bag.push(Kaeru.MOSS_STAGE);
          if (pos < frogs.length) bag.push(frogs[pos]);
        }
        for (var ex = placeable; ex < mossCount; ex++) {
          bag.push(Kaeru.MOSS_STAGE);
        }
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

  /** localStorage ラッパー（安全フォールバック＋型検証付き・v3.5専用キーで旧版と完全分離） */
  var STORAGE_KEY = "kaerudama_proto_v35";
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
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v3.5";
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
      var ver = ruleVersion || Kaeru.RULES.RULE_VERSION || "v3.5";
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
