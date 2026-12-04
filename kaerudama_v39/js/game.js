(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});
  var Engine = Matter.Engine;
  var World = Matter.World;
  var Bodies = Matter.Bodies;
  var Body = Matter.Body;
  var Events = Matter.Events;

  /**
   * メインゲームループ v3.0（REVIEW16_SYNTHESIS / BUILD_V30_BRIEF 準拠）
   * - エンドレス加速（球数駆動・20球バッグ無限生成・1〜45球はv2.2と同一・200球頭打ち）
   * - こぼれライフ3制（ラストライフ猶予3.0s・連鎖進行中タイマー停止・着地後0.6s除外・ひと息2.0s・巻き戻し10球・ためらい+0.35s・出現口ふさがり1.5s）
   * - 段階7誕生で1回目はフル大合唱、2回目以降は短縮版1.2s（出現保留なし）。7+7の「旅立ち」消滅でのみライフ+1（上限3）
   * - 慈雨：初回15s+初合体後解禁、使用後は実合体回数 35/45/55 で再チャージ（ストック上限1・慈雨中の合体は除外）
   * - v2.2の物理・確定方式（条件付き保留・押し出しとタグ分離・拍並べ・固定ステップ時計統一・顔オーバーレイなし）を完全維持
   */
  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");
  var nextCanvas = document.getElementById("nextCanvas");
  var phoneShell = document.getElementById("phoneShell");
  var gameStage = document.getElementById("gameStage");
  var waterWipe = document.getElementById("waterWipe");

  // HUD / UI Elements
  var scoreEl = document.getElementById("scoreValue");
  var evoBarEl = document.getElementById("evoBar");
  var jiuSpeechEl = document.getElementById("jiuSpeech");
  var discoveryBannerEl = document.getElementById("discoveryBanner");
  var discoveryNameEl = document.getElementById("discoveryName");
  var chorusBannerEl = document.getElementById("chorusBanner");
  var rainBtnWrap = document.getElementById("rainBtnWrap");
  var rainChargeFill = document.getElementById("rainChargeFill");
  var jiuRainBtn = document.getElementById("jiuRainBtn");
  var rainDirArrow = document.getElementById("rainDirArrow");
  var jiuRainSub = document.getElementById("jiuRainSub");
  var guideHintEl = document.getElementById("guideHint");
  var soundToggleBtn = document.getElementById("soundToggle");
  var soundIconEl = document.getElementById("soundIcon");
  var seedLabelEl = document.getElementById("seedLabel");
  var quickRetryBtn = document.getElementById("quickRetryBtn");

  // Result Elements
  var resultOverlay = document.getElementById("resultOverlay");
  var dailyRunBadgeEl = document.getElementById("dailyRunBadge");
  var resultReasonEl = document.getElementById("resultReason");
  var resultJiuStripEl = document.getElementById("resultJiuStrip");
  var resultJiuImgEl = document.getElementById("resultJiuImg");
  var resultJiuMsgEl = document.getElementById("resultJiuMsg");
  var paradeRowEl = document.getElementById("paradeRow");
  var heroFrogBoxEl = document.getElementById("heroFrogBox");
  var heroSpeciesEl = document.getElementById("heroSpecies");
  var resultScoreEl = document.getElementById("resultScore");
  var resultBestEl = document.getElementById("resultBest");
  var resultBenchmarkEl = document.getElementById("resultBenchmark");
  var resultBallsEl = document.getElementById("resultBalls");
  var resultTimeEl = document.getElementById("resultTime");
  var resultChorusCountEl = document.getElementById("resultChorusCount");
  var closenessMsgEl = document.getElementById("closenessMsg");
  var sharePreviewImg = document.getElementById("sharePreviewImg");
  var shareCaptionEl = document.getElementById("shareCaption");
  var copyShareBtn = document.getElementById("copyShareBtn");
  var saveImgBtn = document.getElementById("saveImgBtn");
  var shareFeedbackEl = document.getElementById("shareFeedback");
  var soundNudgeEl = document.getElementById("soundNudge");
  var retryBtn = document.getElementById("retryBtn");

  // v3.9 トップ画面・ランキング・リザルト追記要素
  var titleOverlay = document.getElementById("titleOverlay");
  var titleSeedLabelEl = document.getElementById("titleSeedLabel");
  var titleBestScoreEl = document.getElementById("titleBestScore");
  var titleNameInput = document.getElementById("titleNameInput");
  var playBtn = document.getElementById("playBtn");
  var titleRankingBtn = document.getElementById("titleRankingBtn");

  var rankingOverlay = document.getElementById("rankingOverlay");
  var rankingCloseBtn = document.getElementById("rankingCloseBtn");
  var rankTabDaily = document.getElementById("rankTabDaily");
  var rankTabAlltime = document.getElementById("rankTabAlltime");
  var rankingSubLabelEl = document.getElementById("rankingSubLabel");
  var rankingStatusEl = document.getElementById("rankingStatus");
  var rankingStatusMsgEl = document.getElementById("rankingStatusMsg");
  var rankingRetryBtn = document.getElementById("rankingRetryBtn");
  var rankingListEl = document.getElementById("rankingList");

  var resultNameSavedWrap = document.getElementById("resultNameSavedWrap");
  var resultNameDisplayEl = document.getElementById("resultNameDisplay");
  var resultNameEditBtn = document.getElementById("resultNameEditBtn");
  var resultNameInputWrap = document.getElementById("resultNameInputWrap");
  var resultNameInput = document.getElementById("resultNameInput");
  var resultRankingStatusEl = document.getElementById("resultRankingStatus");
  var resultRankingBtn = document.getElementById("resultRankingBtn");

  // 状態変数
  var W = Kaeru.RULES.CANVAS_WIDTH;
  var H = 667;
  var preferredLayoutH = 667;
  var bowl = Kaeru.InitialBoard.getLogicalBowl();
  var displayBowl = Object.assign({}, bowl);
  var viewTransform = { scale: 1, tx: 0, ty: 0 };
  var engine = null;
  var balls = [];
  var staticWalls = [];

  var dailyData = null;
  var initialBoardInfo = null;
  var openingVisualBalls = [];
  var openingTimer = 0;

  // 自動出現＆誘導状態（v3.0：エンドレス20球バッグ・巻き戻し・ひと息・ためらい）
  var spawnedCount = 0; // 初期11個は数えない（安全上限1,000球）
  var windup = { active: false, timer: 0, progress: 0, stage: null, spawnX: 187.5 };
  var guidedBall = null;
  var guidedVxPxSec = 0;
  var guidedFallElapsed = 0;
  var lastSpawnedBall = null;
  var lastSpawnSimTime = -999;
  var lastSpawnClockSec = -999;
  var lastSpawnedUsedFastDrop = false;
  var spawnReadySinceClockSec = null;
  var playClockSec = 0;
  var afterglowSeq = null;
  var afterglowBaseSimTime = null;
  var afterglowUntilSimTime = 0;
  var spawnLog = [];
  var guidanceLog = [];
  var spillLog = [];
  var finishStep = null;
  var grandChorusStartedInStep = false;
  var grandChorusClockRemaining = 0;
  var grandChorusTargetPlayClockSec = null;
  var grandChorusHoldStartClock = null;
  var grandChorusHoldStartStep = null;
  var grandChorusHoldLog = [];

  // 入力状態（左右誘導＋下スワイプ急ぎ落とし＋盤面玉タップ分離＋慈雨ボタン厳密判定）
  var POINTER_TAP_SLOP_PX = 6.0;
  var RAIN_TAP_MAX_MS = 500;
  var activePointerId = null;
  var pointerMode = null; // null | "pending_tap" | "guide"
  var pointerDownBallId = null;
  var pointerLogicalX = 187.5;
  var pointerDownX = 0;
  var pointerDownY = 0;
  var pointerSwipedDown = false;
  var rainBtnPointerId = null;
  var rainBtnDownTime = 0;
  var rainBtnTriggeredByPointer = false;
  var keyLeft = false;
  var keyRight = false;
  var keyDown = false;

  // スコア・時間・ルール状態
  var score = 0;
  var displayedScore = 0;
  var rainAttributedScore = 0;
  var rainWindowScore = 0;
  var elapsedMatchMs = 0; // 遊んだ時間＆初回慈雨解禁(15s)用の実経過時計（時間制限は廃止）
  var prevWallMs = null;
  var safetyCapTriggered = false;
  var firstMergeDone = false;
  var firstMergeAtSec = null;

  var maxStageReached = 1;
  var matchFirstSeen = {};
  var seenCountInMatch = {};

  // こぼれライフ制（v3.1・本体と目安で共通の MatchCore 状態を使用）
  var lifeState = Kaeru.MatchCore.createLifeSpillState();
  var lifeLeafStates = [1, 1, 1];

  // v3.1 苔玉・通り雨状態（本体と目安で共通の MatchCore を使用）
  var squallState = null;
  var mossSpawnedCount = 0;
  var mossReplacedCount = 0;
  var mossBloomedCount = 0;
  var mossWeatheredCount = 0;
  var mossBloomScore = 0;
  var mossLog = [];
  var mossGuideShown = false;

  // 因果連鎖追跡・条件付き保留・物理健全性計測
  var simTime = 0;
  var physicsStepCount = 0;
  var chainState = { groups: {}, nextGroupId: 1 };
  var lastChainCount = 0;
  var collisionMergeCandidates = [];
  var mergeHolds = [];
  var mergeLog = [];
  var pairSquashHistory = {};
  var physicsHealth = {
    abnormalVelocityCount: 0,
    tunnelCount: 0,
    topEscapeCount: 0,
    tripleSquashPairCount: 0
  };

  // 慈雨・合唱状態（v3.8：固定60Hz 156ステップ駆動・再チャージ45/55/65・ストック上限1・大合唱回数）
  var jiuUnlocked = false;
  var jiuStock = 0;
  var jiuUseCount = 0;
  var jiuChargeMerges = 0;
  var rainState = null;
  var rainFirstBubbleEmitted = false;
  var rainDepartureCount = 0;
  var rainEventLog = [];
  var activeRainLogEntry = null;
  var lastRainLogEntry = null;
  var encoreActive = false;
  var grandChorusOccurred = false;
  var grandChorusCount = 0;
  var departureCount = 0;
  var chorusMemberIds = [];

  // フェーズ・終了・リザルト・撮影・非同期目安点・ランキング状態
  // phase: title | opening | playing | ending_jelly | result
  var matchId = 0;
  var matchFinalized = false;
  var finalMatchStats = null;
  var dailyBenchmark = null; // { score, balls }
  var benchmarkJob = null;
  var benchmarkTimer = null;
  var benchmarkComputing = false;
  var benchmarkError = null;
  var phase = "opening";
  var rankingReturnTo = "title";
  var rankingActiveTab = "daily";
  var rankingFetchSeq = 0;
  var rankingSubmitText = "";
  var lastRankingSubmitPromise = null;
  var lastRankingFetchPromise = null;
  var currentResultExpr = "smile";
  var endingPhaseTimer = 0;
  var finishReason = "";
  var finishCode = "";

  var discoveryTimer = null;
  var bannerChorusTimer = null;
  var shareEncodeTimer = null;

  var capturedFrameCanvas = null;
  var capturedFrameRank = 0;
  var capturedFrameKind = "normal";
  var capturedFrameCaption = "今日のビオトープ";
  var pendingSnapshotRequest = null;
  var shareSnapshot = { dataUrl: null, kind: "normal", caption: "今日のビオトープ", score: 0, maxStage: 1 };

  var renderPerf = {
    frameCount: 0,
    totalRenderMs: 0,
    maxRenderMs: 0
  };

  var dpr = Math.min(2, global.devicePixelRatio || 1);
  var lastFrameMs = null;
  var accumMs = 0;
  var STEP_MS = 1000 / 60;

  var SNAPSHOT_RANK = { normal: 1, petit: 2, grand: 3 };

  function computeLayout(targetH) {
    H = targetH < 600 ? 560 : 667;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (gameStage) gameStage.classList.toggle("short-layout", H < 600);
    if (phoneShell) phoneShell.classList.toggle("compact-preview", H < 600);

    // 物理水鉢・出現Y・警戒線・初期盤面は全画面サイズ共通の論理座標に固定
    bowl = Kaeru.InitialBoard.getLogicalBowl();

    if (H < 600) {
      // 375×560用：下部ドック(y=510..556, 慈雨ボタン44px以上)と重ならず、ジウ顔より下に等比縮小配置
      var dispY0 = 148;
      var dispY1 = 504;
      var dispH = dispY1 - dispY0;
      var scale = dispH / bowl.h;
      var dispW = bowl.w * scale;
      var dispX0 = (W - dispW) * 0.5;
      var tx = dispX0 - bowl.x0 * scale;
      var ty = dispY0 - bowl.y0 * scale;
      viewTransform = { scale: scale, tx: tx, ty: ty };
      displayBowl = {
        x0: dispX0,
        y0: dispY0,
        x1: dispX0 + dispW,
        y1: dispY1,
        w: dispW,
        h: dispH,
        radius: bowl.radius * scale,
        dangerY: ty + bowl.dangerY * scale,
        spawnY: ty + bowl.spawnY * scale,
        scale: scale
      };
    } else {
      viewTransform = { scale: 1, tx: 0, ty: 0 };
      displayBowl = Object.assign({ scale: 1 }, bowl);
    }

    Kaeru.Jiu.markBgDirty();
  }

  function updateViewportScale() {
    if (!gameStage || !phoneShell) return;
    var availW = phoneShell.clientWidth || global.innerWidth || W;
    var availH = phoneShell.clientHeight || global.innerHeight || H;
    if (phoneShell.classList && phoneShell.classList.contains("compact-preview") && H >= 600 && availH > 560) {
      availH = 560;
    }
    if (availW <= 0 || availH <= 0) return;
    var scale = Math.min(availW / W, availH / H);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    gameStage.style.setProperty("--stage-scale", String(scale));
  }

  function rebuildWalls() {
    if (!engine) return;
    for (var i = 0; i < staticWalls.length; i++) {
      World.remove(engine.world, staticWalls[i]);
    }
    staticWalls = [];

    var thickness = 60;
    var cx = (bowl.x0 + bowl.x1) * 0.5;
    var cy = (bowl.y0 + bowl.y1) * 0.5;
    var baseOpts = {
      isStatic: true,
      friction: Kaeru.RULES.WALL_FRICTION,
      frictionStatic: Kaeru.RULES.WALL_FRICTION_STATIC,
      restitution: Kaeru.RULES.WALL_RESTITUTION
    };

    // 左右壁は "sidewall"（誘導中に擦っても誘導終了しない）、底と隅面取りは "floor"（初回接触で誘導終了）
    var leftWall = Bodies.rectangle(bowl.x0 - thickness * 0.5, cy, thickness, bowl.h + 180, Object.assign({ label: "sidewall" }, baseOpts));
    var rightWall = Bodies.rectangle(bowl.x1 + thickness * 0.5, cy, thickness, bowl.h + 180, Object.assign({ label: "sidewall" }, baseOpts));
    var floor = Bodies.rectangle(cx, bowl.y1 + thickness * 0.5 - 4, bowl.w + 40, thickness, Object.assign({ label: "floor" }, baseOpts));
    var chamferL = Bodies.rectangle(bowl.x0 + 8, bowl.y1 - 8, 24, 24, Object.assign({ angle: Math.PI * 0.25, label: "floor" }, baseOpts));
    var chamferR = Bodies.rectangle(bowl.x1 - 8, bowl.y1 - 8, 24, 24, Object.assign({ angle: -Math.PI * 0.25, label: "floor" }, baseOpts));

    staticWalls.push(leftWall, rightWall, floor, chamferL, chamferR);
    World.add(engine.world, staticWalls);
  }

  function spawnBallBody(stage, x, y, spawnBounce, vx, vy, opts) {
    opts = opts || {};
    var isMoss = Kaeru.isMossStage(stage);
    var st = Kaeru.getBallSpec(stage);
    var r = st.radius;
    var clampedX = Math.max(bowl.x0 + r + 2, Math.min(bowl.x1 - r - 2, x));
    var clampedY = opts.allowAboveSpawnY ? y : Math.min(bowl.y1 - r - 4, y);
    var isFalling = !!(opts.isGuided || opts.squallFalling);

    var body = Bodies.circle(clampedX, clampedY, r, {
      density: isMoss ? st.density : 0.0014 * (1 + stage * 0.14),
      friction: isMoss ? st.friction : Kaeru.RULES.MOCHI_FRICTION,
      frictionStatic: isMoss ? st.frictionStatic : Kaeru.RULES.MOCHI_FRICTION_STATIC,
      // 誘導中・通り雨落下中だけ空気摩擦を外し、初回接触時に MOCHI_FRICTION_AIR(0.016) を適用
      frictionAir: isFalling ? 0 : Kaeru.RULES.MOCHI_FRICTION_AIR,
      restitution: isMoss ? st.restitution : Kaeru.RULES.MOCHI_RESTITUTION,
      slop: 0.01,
      label: "ball"
    });
    if (opts.angle) Body.setAngle(body, opts.angle);
    body.stage = stage;
    body.isMoss = isMoss;
    body.mossHp = isMoss ? (opts.mossHp !== undefined ? opts.mossHp : (Kaeru.RULES.MOSS_MAX_HP || 2)) : 0;
    body.mossMaxHp = isMoss ? (Kaeru.RULES.MOSS_MAX_HP || 2) : 0;
    body.isSquallBall = !!opts.isSquallBall;
    body.squallFalling = !!opts.squallFalling;
    // v2.2: 新玉の姿は物理生成の瞬間から等倍で描く（spawnBounceによる拡大をせず、必要なら面積保存のsquashでぷるん）
    body.jelly = Kaeru.Jelly.createState(stage, false);
    if (spawnBounce && body.jelly) {
      Kaeru.Jelly.triggerSquash(body.jelly, opts.spawnAxis || 0, 0.14);
    }
    body.overflowTimer = 0;
    body.visualOverflowTimer = 0;
    body.landed = !!opts.landed;
    body.landedAtSimTime = opts.landedAtSimTime !== undefined ? opts.landedAtSimTime : (opts.landed ? -999 : null);
    body.isGuided = !!opts.isGuided;
    body.fastDrop = false;
    body.sinkSpeedPxSec = opts.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC;
    body.guideMaxVxPxSec = opts.guideMaxVxPxSec || Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
    body.lastGuidedVyStep = (body.sinkSpeedPxSec * (body.squallFalling ? 1.0 : Kaeru.RULES.SINK_RAMP_START_MULT)) / 60;
    body.noChainInheritUntil = 0;
    body.spawnOrder = opts.spawnOrder || 0;
    body.spawnClockSec = opts.spawnClockSec !== undefined ? opts.spawnClockSec : playClockSec;
    body.spawnStackHeightRatio = opts.spawnStackHeightRatio || 0;
    body.bornStep = physicsStepCount;
    body.isMergeBirth = !!opts.isMergeBirth;
    body.spawnOriginX = clampedX;
    body.mergedFlag = false;
    body.inMergeHold = false;
    body.causalChain = null;
    body.rainStartX = rainState && rainState.active ? clampedX : null;
    body.rainStartY = rainState && rainState.active ? clampedY : null;
    body.rainStartTopY = rainState && rainState.active ? clampedY - r : null;
    body.rainMovedEnough = false;
    body.rainMaxDisp = 0;
    body.rainBubbleEmitted = false;
    body.rainExcludedUseId = null;
    body.rainLiftedUntil = 0;
    body.rainRevealTarget = false;
    body._preRainOverflowTimer = 0;

    if (vx || vy) {
      Body.setVelocity(body, { x: vx || 0, y: vy || 0 });
    }
    balls.push(body);
    World.add(engine.world, body);
    return body;
  }

  function findBallById(id) {
    for (var i = 0; i < balls.length; i++) {
      if (balls[i].id === id) return balls[i];
    }
    return null;
  }

  function isChainActive(c) {
    if (!c) return false;
    return simTime <= c.expiresAt;
  }

  /**
   * 共通時間基準（playClockSec）での余韻管理（v2.2：本体・目安点共通の MatchCore.applyMergeAfterglow を使用）
   * - 残すのは「4連鎖以上：グループに1回だけ0.35秒」「段階5初誕生：0.50秒」のみ
   * - 段階6初誕生（プチ合唱）は本編演出0.65秒のみ再生し、出現期限へは加算しない
   * - 同時成立時は期限の最大値を採用し、4連鎖の適用済みフラグも立てる
   */
  function syncAfterglowMirrors() {
    afterglowBaseSimTime = afterglowSeq ? afterglowSeq.startedAt : null;
    afterglowUntilSimTime = afterglowSeq ? afterglowSeq.untilAt : 0;
  }

  function getCurrentStackHeightRatio() {
    var minTopY = bowl.y1;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.isGuided || b.squallFalling || !b.landed) continue;
      var ty = b.position.y - b.circleRadius;
      if (ty < minTopY) minTopY = ty;
    }
    var dangerSpan = Math.max(1, bowl.y1 - bowl.dangerY);
    return Math.max(0, (bowl.y1 - minTopY) / dangerSpan);
  }

  function getCurrentRefBallNum() {
    return Kaeru.Pacing.getEffectiveBallNumber(Math.max(1, spawnedCount), lifeState.tempoRewindBalls);
  }

  function syncBgmTempo() {
    if (Kaeru.Audio && Kaeru.Audio.setBpm) {
      var trackBpm =
        Kaeru.Bgm && typeof Kaeru.Bgm.getCurrentTrackBpm === "function"
          ? Kaeru.Bgm.getCurrentTrackBpm()
          : (Kaeru.RULES && Kaeru.RULES.BGM_BPM) || 99.4;
      Kaeru.Audio.setBpm(trackBpm, playClockSec);
    }
  }

  function syncBgmMood(dtSec) {
    if (!Kaeru.Bgm || typeof Kaeru.Bgm.syncState !== "function") return;
    var pose = Kaeru.JiuAnim && typeof Kaeru.JiuAnim.getPose === "function" ? Kaeru.JiuAnim.getPose() : { tier: 0 };
    var heightRatio = phase === "playing" ? getCurrentStackHeightRatio() : 0;
    var spillBreatherActive = !!(
      lifeState &&
      lifeState.spillBreatherUntilClockSec > 0 &&
      playClockSec < lifeState.spillBreatherUntilClockSec - 1e-6
    );
    Kaeru.Bgm.syncState(
      {
        phase: phase,
        heightRatio: heightRatio,
        lives: lifeState ? lifeState.lives : Kaeru.RULES.MAX_LIVES,
        refBallNum: getCurrentRefBallNum(),
        tier: pose && typeof pose.tier === "number" ? pose.tier : 0,
        encoreActive: encoreActive,
        spillBreatherActive: spillBreatherActive,
        isRainActive: isRainActive(),
        isSquallActive: !!(squallState && Kaeru.MatchCore.isSquallActive(squallState)),
        isPetitChorusActive: Kaeru.Effects.isPetitChorusActive ? Kaeru.Effects.isPetitChorusActive() : false,
        isGrandChorusActive: Kaeru.Effects.isGrandChorusActive(),
        isShortGrandChorusActive: Kaeru.Effects.isShortGrandChorusActive ? Kaeru.Effects.isShortGrandChorusActive() : false,
        resultExpr: currentResultExpr
      },
      dtSec || 0
    );
  }

  function isRainActive() {
    return !!(rainState && rainState.active) || Kaeru.Effects.isRainActive();
  }

  function getNextRainDir() {
    return ((jiuUseCount + 1) % 2 === 1) ? -1 : 1;
  }

  function getJiuChargeRequired() {
    return Kaeru.Pacing.getJiuRechargeRequired(jiuUseCount);
  }

  function getJiuChargeRatio() {
    if (!jiuUnlocked) {
      var timeRatio = Math.min(1, playClockSec / Math.max(1, Kaeru.RULES.JIU_UNLOCK_SEC));
      return firstMergeDone ? Math.min(0.98, timeRatio) : Math.min(0.75, timeRatio * 0.75);
    }
    if (jiuStock >= Kaeru.RULES.JIU_MAX_STOCK) return 1.0;
    var req = getJiuChargeRequired();
    if (req <= 0) return 0;
    return Math.max(0, Math.min(1, jiuChargeMerges / req));
  }

  function formatPlayTime(sec) {
    var total = Math.max(0, Math.floor(sec || 0));
    var mins = Math.floor(total / 60);
    var rem = total % 60;
    return mins + "分" + String(rem).padStart(2, "0") + "秒";
  }

  function endGuidance(ball, withRipple) {
    if (!ball || !ball.isGuided) return;
    ball.isGuided = false;
    ball.landed = true;
    ball.landedAtSimTime = simTime;
    // 初回接触時に空気摩擦(0.016)と横速度半減・縦速度上限(max(3.0, 直前沈降) / 急ぎ落とし4.0)を適用
    ball.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
    var vyCap = ball.fastDrop
      ? Kaeru.RULES.LAND_VY_CAP_FAST_DROP
      : Math.max(Kaeru.RULES.LAND_VY_CAP_MIN, ball.lastGuidedVyStep || 0);
    Body.setVelocity(ball, {
      x: ball.velocity.x * Kaeru.RULES.GUIDE_END_VX_KEEP,
      y: Math.min(ball.velocity.y, vyCap)
    });
    if (ball.fastDrop) {
      // v3.0: 急ぎ落とし着地後0.45秒間は連鎖タグを引き継がない
      ball.noChainInheritUntil = simTime + Kaeru.RULES.FAST_DROP_NO_CHAIN_SEC;
    }
    if (guidedBall === ball) {
      var guideDur = Math.max(0, playClockSec - (ball.spawnClockSec || playClockSec));
      guidanceLog.push({
        index: ball.spawnOrder || spawnedCount,
        stage: ball.stage,
        fastDrop: !!ball.fastDrop,
        guideDurSec: guideDur,
        stackHeightRatioAtSpawn: ball.spawnStackHeightRatio || 0,
        sinkSpeedPxSec: ball.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC
      });
      guidedBall = null;
      guidedVxPxSec = 0;
      // v2.2: 着地による余韻待ちは0秒（extendAfterglowを呼ばない）
      Kaeru.JiuAnim.setGuideDirection(0);
      Kaeru.JiuAnim.setGazeTarget(0, 0);
    }
    if (withRipple) {
      Kaeru.Effects.addLandingRipple(ball.position.x, ball.position.y, ball.circleRadius);
      Kaeru.Audio.playLand(ball.stage);
      if (Kaeru.JiuAnim.onLand) Kaeru.JiuAnim.onLand();
    }
  }

  function endSquallFall(ball, withRipple) {
    if (!ball || !ball.squallFalling) return;
    ball.squallFalling = false;
    ball.landed = true;
    ball.landedAtSimTime = simTime;
    ball.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
    var vyCap = Math.max(Kaeru.RULES.LAND_VY_CAP_MIN, ball.lastGuidedVyStep || 0);
    Body.setVelocity(ball, {
      x: ball.velocity.x * Kaeru.RULES.GUIDE_END_VX_KEEP,
      y: Math.min(ball.velocity.y, vyCap)
    });
    if (withRipple) {
      Kaeru.Effects.addLandingRipple(ball.position.x, ball.position.y, ball.circleRadius);
      Kaeru.Audio.playLand(ball.stage);
      if (Kaeru.JiuAnim.onLand) Kaeru.JiuAnim.onLand();
    }
  }

  function buildEvoBar() {
    evoBarEl.innerHTML = "";
    for (var s = 1; s <= 7; s++) {
      var dot = document.createElement("span");
      dot.className = "evo-dot";
      dot.dataset.stage = String(s);
      dot.title = Kaeru.STAGES[s].name;
      evoBarEl.appendChild(dot);
    }
    updateEvoBar();
  }

  function updateEvoBar() {
    var dots = evoBarEl.querySelectorAll(".evo-dot");
    for (var i = 0; i < dots.length; i++) {
      var s = Number(dots[i].dataset.stage);
      var st = Kaeru.STAGES[s];
      dots[i].classList.remove("reached", "next-target");
      if (s <= maxStageReached) {
        dots[i].classList.add("reached");
        dots[i].style.backgroundColor = st.color;
      } else {
        dots[i].style.backgroundColor = "rgba(220, 232, 236, 0.72)";
        if (s === maxStageReached + 1) {
          dots[i].classList.add("next-target");
        }
      }
    }
  }

  function updateSoundUI() {
    var m = Kaeru.Audio.isMuted();
    soundIconEl.textContent = m ? "🔇" : "🔊";
    soundToggleBtn.classList.toggle("muted", m);
  }

  function getUpcomingStages(count) {
    var out = [];
    if (!dailyData || !dailyData.getStage) return out;
    var startIdx = windup.active ? spawnedCount + 1 : spawnedCount;
    dailyData.ensureLength(startIdx + count);
    for (var i = 0; i < count; i++) {
      var idx = startIdx + i;
      if (idx < Kaeru.RULES.SAFETY_MAX_BALLS) {
        var rawSt = dailyData.getStage(idx);
        if (i === 0 && !windup.active) {
          out.push(Kaeru.MatchCore.resolveNextSpawnStage(rawSt, idx + 1, balls, {
            excludeWeathering: true,
            spawnedCount: spawnedCount
          }).stage);
        } else {
          out.push(rawSt);
        }
      }
    }
    return out;
  }

  function updateHUD() {
    scoreEl.textContent = displayedScore.toLocaleString();

    // NEXT 2個先まで表示
    var upcoming = getUpcomingStages(2);
    Kaeru.Sprites.drawNextTwoToCanvas(nextCanvas, upcoming[0] || null, upcoming[1] || null);

    // 慈雨ボタン状態＆しずくチャージゲージ（割合表示・数字なし）
    var chargeRatio = getJiuChargeRatio();
    if (rainBtnWrap && rainBtnWrap.style) {
      rainBtnWrap.style.setProperty("--charge-deg", (chargeRatio * 360).toFixed(1) + "deg");
    }
    if (rainChargeFill && rainChargeFill.style) {
      rainChargeFill.style.setProperty("--charge-pct", Math.round(chargeRatio * 100) + "%");
    }

    if (rainDirArrow) {
      rainDirArrow.textContent = getNextRainDir() < 0 ? "↻" : "↺";
    }

    jiuRainBtn.classList.remove("locked", "charging", "used", "nudge-ready");
    var squallBlocksRain = Kaeru.MatchCore.isSquallBlockingRain(squallState);
    if (matchFinalized || phase === "ending_jelly" || phase === "result") {
      jiuRainBtn.classList.add("used");
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = "おしまい";
    } else if (!jiuUnlocked) {
      jiuRainBtn.classList.add("locked");
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = "じゅんび中";
    } else if (jiuStock < 1) {
      jiuRainBtn.classList.add("charging");
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = "チャージ中";
    } else if (squallBlocksRain || isRainActive() || Kaeru.Effects.isGrandChorusActive()) {
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = squallBlocksRain ? "とおり雨中" : (isRainActive() ? "ふってるよ" : "つかえる");
    } else {
      jiuRainBtn.disabled = false;
      jiuRainSub.textContent = "つかえる";
      var buriedSmall = false;
      for (var i = 0; i < balls.length; i++) {
        if (!balls[i].isMoss && balls[i].stage <= 3 && !balls[i].isGuided && balls[i].position.y > bowl.y0 + bowl.h * 0.58) {
          buriedSmall = true;
          break;
        }
      }
      var stackRatioForNudge = getCurrentStackHeightRatio();
      if (buriedSmall || stackRatioForNudge >= (Kaeru.RULES.JIU_NUDGE_HEIGHT_RATIO || 0.70)) {
        jiuRainBtn.classList.add("nudge-ready");
      }
    }
  }

  function showDiscoveryBanner(stage, isLifetimeNew, customText) {
    var capturedMatchId = matchId;
    discoveryNameEl.textContent = customText || Kaeru.STAGES[stage].name;
    discoveryBannerEl.classList.toggle("is-lifetime-new", !!isLifetimeNew && !customText);
    discoveryBannerEl.classList.add("visible");
    if (discoveryTimer) clearTimeout(discoveryTimer);
    discoveryTimer = setTimeout(function () {
      discoveryTimer = null;
      if (matchId === capturedMatchId) {
        discoveryBannerEl.classList.remove("visible");
      }
    }, 1050);
  }

  function showChorusBanner(isLifetimeNew, durationMs) {
    var capturedMatchId = matchId;
    chorusBannerEl.classList.toggle("is-lifetime-new", !!isLifetimeNew);
    chorusBannerEl.classList.add("visible");
    if (bannerChorusTimer) clearTimeout(bannerChorusTimer);
    bannerChorusTimer = setTimeout(function () {
      bannerChorusTimer = null;
      if (matchId === capturedMatchId) {
        chorusBannerEl.classList.remove("visible");
      }
    }, durationMs || 2000);
  }

  function requestSnapshot(kind, caption) {
    var rank = SNAPSHOT_RANK[kind] || 1;
    if (rank < capturedFrameRank) return;
    if (!pendingSnapshotRequest || rank >= pendingSnapshotRequest.rank) {
      pendingSnapshotRequest = { kind: kind, caption: caption, rank: rank };
    }
  }

  function captureCanvasFrameAfterRender() {
    if (!pendingSnapshotRequest) return;
    var req = pendingSnapshotRequest;
    pendingSnapshotRequest = null;
    if (req.rank < capturedFrameRank) return;

    try {
      if (!capturedFrameCanvas) {
        capturedFrameCanvas = document.createElement("canvas");
      }
      capturedFrameCanvas.width = canvas.width;
      capturedFrameCanvas.height = canvas.height;
      var cctx = capturedFrameCanvas.getContext("2d");
      cctx.clearRect(0, 0, capturedFrameCanvas.width, capturedFrameCanvas.height);
      cctx.drawImage(canvas, 0, 0);
      capturedFrameRank = req.rank;
      capturedFrameKind = req.kind;
      capturedFrameCaption = req.caption;
    } catch (e) {}
  }

  function drawProceduralJiuPortrait(c, x, y, size) {
    c.save();
    c.translate(x + size * 0.5, y + size * 0.5);
    var r = size * 0.48;
    c.fillStyle = "#b7d387";
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#f9edd7";
    c.beginPath();
    c.arc(0, r * 0.14, r * 0.66, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#4b5a3a";
    c.beginPath();
    c.arc(-r * 0.25, r * 0.08, r * 0.10, 0, Math.PI * 2);
    c.arc(r * 0.25, r * 0.08, r * 0.10, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d46f6a";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, r * 0.24, r * 0.18, 0.15, Math.PI - 0.15);
    c.stroke();
    c.restore();
  }

  function drawSpeciesStripOnCard(c, startX, centerY, maxW, iconSize) {
    var stages = [];
    for (var s = 1; s <= 7; s++) {
      if (matchFirstSeen[s] || s === 1) stages.push(s);
    }
    var gap = Math.min(28, Math.floor(maxW / Math.max(1, stages.length)));
    var totalW = stages.length * gap;
    var x0 = startX + (maxW - totalW) * 0.5 + gap * 0.5;
    for (var i = 0; i < stages.length; i++) {
      var st = stages[i];
      var ix = x0 + i * gap;
      var drawable = Kaeru.Sprites.getCreatureDrawable(st);
      var drew = false;
      if (drawable) {
        try {
          var dw = drawable.width || iconSize;
          var dh = drawable.height || iconSize;
          var fit = iconSize / Math.max(dw, dh);
          c.drawImage(drawable, ix - (dw * fit) * 0.5, centerY - (dh * fit) * 0.5, dw * fit, dh * fit);
          drew = true;
        } catch (e) {
          drew = false;
        }
      }
      if (!drew) {
        var sprite = Kaeru.Sprites.getCircularBallSprite(st) || Kaeru.Sprites.getBallSprite(st);
        if (sprite) {
          c.drawImage(sprite, ix - iconSize * 0.5, centerY - iconSize * 0.5, iconSize, iconSize);
        }
      }
    }
  }

  function buildFinalShareCard() {
    var kind = capturedFrameKind || "normal";
    var caption = capturedFrameCaption || "今日のビオトープ";
    var outW = 375;
    var outH = 440;
    var finalUrl = null;
    try {
      var card = document.createElement("canvas");
      card.width = outW;
      card.height = outH;
      var c = card.getContext("2d");

      var isGrand = kind === "grand";
      var grad = c.createLinearGradient(0, 0, 0, outH);
      grad.addColorStop(0, isGrand ? "#133235" : "#e8f4ee");
      grad.addColorStop(1, isGrand ? "#0a1e24" : "#cde3da");
      c.fillStyle = grad;
      c.fillRect(0, 0, outW, outH);

      var frameX = 14;
      var frameY = 12;
      var frameW = outW - 28;
      var frameH = 310;
      c.save();
      Kaeru.Jiu.drawRoundedRectPath(c, frameX, frameY, frameW, frameH, 16);
      c.clip();

      var frameDrawn = false;
      if (capturedFrameCanvas && capturedFrameCanvas.width > 0) {
        try {
          c.drawImage(capturedFrameCanvas, 0, 0, capturedFrameCanvas.width, capturedFrameCanvas.height, frameX, frameY, frameW, frameH);
          card.toDataURL("image/png");
          frameDrawn = true;
        } catch (taintErr) {
          frameDrawn = false;
        }
      }

      if (!frameDrawn) {
        var fGrad = c.createLinearGradient(0, frameY, 0, frameY + frameH);
        fGrad.addColorStop(0, isGrand ? "#173c3e" : "#eef7f3");
        fGrad.addColorStop(1, isGrand ? "#0d252b" : "#bddae2");
        c.fillStyle = fGrad;
        c.fillRect(frameX, frameY, frameW, frameH);
        drawProceduralJiuPortrait(c, frameX + frameW * 0.5 - 42, frameY + 12, 84);
        for (var bi = 0; bi < balls.length; bi++) {
          var bd = balls[bi];
          var bx = frameX + (bd.position.x / W) * frameW;
          var by = frameY + (bd.position.y / Kaeru.RULES.LOGICAL_HEIGHT) * frameH;
          var br = Math.max(5, (bd.circleRadius / W) * frameW * 0.9);
          var bSp = Kaeru.Sprites.getCircularBallSprite(bd.stage, bd.mossHp);
          if (bSp) c.drawImage(bSp, bx - br, by - br, br * 2, br * 2);
        }
      }
      c.restore();

      c.strokeStyle = isGrand ? "rgba(240, 203, 105, 0.85)" : "rgba(120, 170, 185, 0.85)";
      c.lineWidth = 2;
      Kaeru.Jiu.drawRoundedRectPath(c, frameX, frameY, frameW, frameH, 16);
      c.stroke();

      c.fillStyle = isGrand ? "rgba(18, 44, 48, 0.92)" : "rgba(255, 255, 255, 0.92)";
      Kaeru.Jiu.drawRoundedRectPath(c, 14, 330, outW - 28, 98, 14);
      c.fill();

      c.fillStyle = isGrand ? "#ffe48a" : "#283c46";
      c.font = "bold 12px sans-serif";
      c.textAlign = "left";
      c.fillText("ジウちゃんのカエル玉 v3.9 ・ " + caption, 26, 350);

      c.font = "900 22px sans-serif";
      c.fillText(score.toLocaleString() + " pts", 26, 376);

      c.font = "bold 12px sans-serif";
      c.textAlign = "right";
      c.fillStyle = isGrand ? "#a8f0b8" : "#3a6e66";
      c.fillText(spawnedCount + "球 ・ " + Kaeru.STAGES[maxStageReached].shortName, outW - 26, 375);

      drawSpeciesStripOnCard(c, 22, 405, outW - 44, 24);

      try {
        finalUrl = card.toDataURL("image/png");
      } catch (e2) {
        var safeCard = document.createElement("canvas");
        safeCard.width = outW;
        safeCard.height = outH;
        var sc = safeCard.getContext("2d");
        sc.fillStyle = isGrand ? "#133235" : "#e8f4ee";
        sc.fillRect(0, 0, outW, outH);
        drawProceduralJiuPortrait(sc, outW * 0.5 - 48, 28, 96);
        sc.fillStyle = isGrand ? "#ffe48a" : "#283c46";
        sc.font = "bold 14px sans-serif";
        sc.textAlign = "center";
        sc.fillText("ジウちゃんのカエル玉 v3.9 ・ " + caption, outW * 0.5, 165);
        sc.font = "900 26px sans-serif";
        sc.fillText(score.toLocaleString() + " pts", outW * 0.5, 210);
        sc.font = "bold 14px sans-serif";
        sc.fillText(spawnedCount + "球 ・ 最大: " + Kaeru.STAGES[maxStageReached].name, outW * 0.5, 245);
        try {
          finalUrl = safeCard.toDataURL("image/png");
        } catch (e3) {
          finalUrl = null;
        }
      }
    } catch (outerErr) {
      finalUrl = null;
    }

    shareSnapshot = {
      dataUrl: finalUrl,
      kind: kind,
      caption: caption,
      score: score,
      maxStage: maxStageReached
    };
    return shareSnapshot;
  }

  function scheduleFinalShareCardBuild(expectedMatchId) {
    if (shareEncodeTimer) clearTimeout(shareEncodeTimer);
    shareEncodeTimer = setTimeout(function () {
      shareEncodeTimer = null;
      if (matchId !== expectedMatchId) return;
      try {
        buildFinalShareCard();
        if (phase === "result") {
          if (shareSnapshot.dataUrl && sharePreviewImg) {
            sharePreviewImg.src = shareSnapshot.dataUrl;
          } else if (shareFeedbackEl && !shareSnapshot.dataUrl) {
            shareFeedbackEl.textContent = "画像の書き出しを省略しました";
          }
        }
      } catch (e) {
        shareSnapshot.dataUrl = null;
        if (phase === "result" && shareFeedbackEl) {
          shareFeedbackEl.textContent = "画像の書き出しを省略しました";
        }
      }
    }, 0);
  }

  function tagCausalChain(body, groupId, expiresAt, rainCaused, rainScoreAttributed) {
    Kaeru.MergeCore.tagCausalChain(body, groupId, expiresAt, rainCaused, simTime, rainScoreAttributed);
  }

  function triggerEncoreMemberReaction() {
    if (!encoreActive || balls.length === 0) return;
    var triggered = 0;
    for (var i = 0; i < chorusMemberIds.length && triggered < 3; i++) {
      var b = findBallById(chorusMemberIds[i]);
      if (b && !b.mergedFlag && b.jelly) {
        b.jelly.peekTimer = Math.max(b.jelly.peekTimer, 0.36);
        Kaeru.Jelly.triggerSquash(b.jelly, -Math.PI * 0.5, 0.11);
        triggered++;
      }
    }
    if (triggered === 0) {
      for (var k = 0; k < Math.min(3, balls.length); k++) {
        var fb = balls[k];
        if (fb && fb.jelly) {
          fb.jelly.peekTimer = Math.max(fb.jelly.peekTimer, 0.36);
          Kaeru.Jelly.triggerSquash(fb.jelly, -Math.PI * 0.5, 0.11);
        }
      }
    }
  }

  function syncDisplayedScore() {
    displayedScore = score;
    updateHUD();
  }

  function countMergeForJiuRecharge(inRain) {
    // 慈雨の発動中に起きた合体は再チャージに数えない。ストック上限1
    if (inRain || !jiuUnlocked || jiuStock >= Kaeru.RULES.JIU_MAX_STOCK) return;
    jiuChargeMerges++;
    var req = getJiuChargeRequired();
    if (req > 0 && jiuChargeMerges >= req) {
      jiuStock = Kaeru.RULES.JIU_MAX_STOCK;
      jiuChargeMerges = 0;
      Kaeru.Audio.playRainUnlock();
      Kaeru.JiuAnim.onRainReady();
      if (jiuRainBtn) {
        jiuRainBtn.classList.remove("unlock-pop");
        void jiuRainBtn.offsetWidth;
        jiuRainBtn.classList.add("unlock-pop");
      }
    }
  }

  /**
   * 物理ステップ内で即時確定（または最大4ステップ保留後確定）された合体の後処理
   * - スコア・因果・進化・物理生成は即座に完了し、見た目と音・HUD加算は拍並べキューへ委譲する
   */
  function onMergeCommit(info) {
    if (matchFinalized) return;
    var oldStage = info.oldStage;
    var newStage = info.newStage;
    var isLeapfrog = !!info.isLeapfrog;
    var chain = info.chain;
    var inRain = isRainActive();
    lastChainCount = chain;

    if (!firstMergeDone) {
      firstMergeDone = true;
      firstMergeAtSec = playClockSec;
      if (guideHintEl) guideHintEl.classList.add("hidden");
    }

    // 実合体回数で慈雨を再チャージ（慈雨発動中および rainCaused 合体は数えない）
    countMergeForJiuRecharge(inRain || !!info.rainCaused);
    if (inRain && activeRainLogEntry) {
      activeRainLogEntry.mergesDuringRain++;
    }

    mergeLog.push({
      step: physicsStepCount,
      simTime: simTime,
      playClockSec: playClockSec,
      oldStage: oldStage,
      newStage: newStage,
      isLeapfrog: isLeapfrog,
      stepsHeld: info.stepsHeld || 0,
      spawnedCountAtMerge: info.spawnedCountAtMerge !== undefined ? info.spawnedCountAtMerge : spawnedCount,
      chain: chain,
      groupId: info.groupId,
      pts: info.pts
    });

    // 描画専用の寄せ残像と 30〜80ms 波紋（連鎖段数に応じた振幅上乗せ）を即時予約
    Kaeru.Effects.addMergeAfterimage(info.bodiesSnapshot, info.cx, info.cy, oldStage, isLeapfrog);
    Kaeru.Effects.scheduleMergeRippleWave(info.cx, info.cy, info.newBody ? info.newBody.id : -1, balls, newStage, chain);

    // v3.1 隣接合体による苔玉の耐久減少・開花処理（連鎖倍率・慈雨チャージ対象外）
    if (info.mossEvents && info.mossEvents.length > 0) {
      if (info.mossBloomPts > 0) {
        score += info.mossBloomPts;
        displayedScore = Math.min(score, displayedScore + info.mossBloomPts);
        mossBloomScore += info.mossBloomPts;
        if (inRain) rainWindowScore += info.mossBloomPts;
        if (info.rainScoreAttributed) rainAttributedScore += info.mossBloomPts;
        Kaeru.JiuAnim.recordScore(score, info.mossBloomPts);
      }
      var bloomedMossPos = null;
      for (var me = 0; me < info.mossEvents.length; me++) {
        var mev = info.mossEvents[me];
        mossLog.push({
          kind: mev.bloomed ? "bloom" : "crack",
          step: physicsStepCount,
          bodyId: mev.bodyId,
          prevHp: mev.prevHp,
          nextHp: mev.nextHp,
          pts: mev.pts
        });
        if (mev.bloomed) {
          if (!bloomedMossPos) bloomedMossPos = { x: mev.x, y: mev.y };
          mossBloomedCount++;
          Kaeru.Effects.addMossBloomBurst(mev.x, mev.y);
          Kaeru.Effects.scheduleMossBloomRipple(mev.x, mev.y, balls);
          Kaeru.Effects.addScorePopup(mev.x, mev.y, mev.pts, 1, false, "開花!");
          if (Kaeru.Audio && Kaeru.Audio.playMossBloom) Kaeru.Audio.playMossBloom();
        } else {
          Kaeru.Effects.addMossCrackBurst(mev.x, mev.y);
          var damagedMoss = findBallById(mev.bodyId);
          if (damagedMoss && damagedMoss.jelly) {
            Kaeru.Jelly.triggerSquash(damagedMoss.jelly, -Math.PI * 0.5, 0.14);
          }
          if (Kaeru.Audio && Kaeru.Audio.playMossCrack) Kaeru.Audio.playMossCrack();
          if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onMossCrack === "function") Kaeru.JiuAnim.onMossCrack();
        }
      }
      if (info.mossBloomPts > 0) {
        var mbx = bloomedMossPos ? bloomedMossPos.x : info.cx;
        var mby = bloomedMossPos ? bloomedMossPos.y : info.cy;
        var mossNormX = (mbx - W * 0.5) / (W * 0.5);
        var mossNormY = ((mby - bowl.y0) / bowl.h) * 2 - 1;
        Kaeru.JiuAnim.onMossBloom(mossNormX, mossNormY);
      }
    }

    // 7+7 消滅特大ボーナス（「旅立ち」演出・ライフ+1、上限3・1試合最大2回まで）
    if (oldStage >= 7) {
      var pts7 = info.pts;
      score += pts7;
      departureCount++;
      var lifeRecovered = Kaeru.MatchCore.recoverLifeOnDeparture(lifeState);
      if (lifeRecovered && Kaeru.Audio && Kaeru.Audio.playLifeRecover) {
        Kaeru.Audio.playLifeRecover();
      }
      if (inRain) rainWindowScore += pts7;
      if (info.rainScoreAttributed) rainAttributedScore += pts7;
      if (info.rainCaused) {
        rainDepartureCount++;
        if (lastRainLogEntry) lastRainLogEntry.departuresCaused++;
      }
      if (info.carryRainReveal && balls.length > 0) {
        balls[0].rainRevealTarget = true;
        balls[0].jelly.peekTimer = Math.max(balls[0].jelly.peekTimer, 0.85);
      }
      showDiscoveryBanner(7, false, "アカメ 旅立ち！");
      Kaeru.Effects.enqueueMergePresentation(
        info.groupId,
        { cx: info.cx, cy: info.cy, newStage: 7, chain: chain, pts: pts7, isLeapfrog: false, isFirstInMatch: false, seenCount: 99, inRain: inRain },
        {
          onFire: function (p) {
            Kaeru.Effects.addMergeFlash(p.cx, p.cy, false);
            Kaeru.Effects.addMergeBurst(p.cx, p.cy, 7, p.chain, false, 99, false);
            Kaeru.Effects.addScorePopup(p.cx, p.cy, p.pts, p.chain, false, "旅立ち");
            Kaeru.Audio.playDeparture();
            displayedScore = Math.min(score, displayedScore + p.pts);
            updateHUD();
          },
          onThin: function (p) {
            displayedScore = Math.min(score, displayedScore + p.pts);
            updateHUD();
          },
          onDiscard: function () {
            syncDisplayedScore();
          }
        }
      );
      var depNormX = (info.cx - W * 0.5) / (W * 0.5);
      var depNormY = ((info.cy - bowl.y0) / bowl.h) * 2 - 1;
      Kaeru.JiuAnim.recordScore(score, pts7);
      Kaeru.JiuAnim.onDeparture(depNormX, depNormY, { skipSpeech: lifeRecovered });
      if (lifeRecovered) {
        Kaeru.JiuAnim.onLifeRecover();
      }
      Kaeru.JiuAnim.onChain(Math.max(chain, 3));
      if (Kaeru.Bgm && typeof Kaeru.Bgm.onChain === "function") {
        Kaeru.Bgm.onChain(Math.max(chain, 3));
      }
      afterglowSeq = Kaeru.MatchCore.applyMergeAfterglow(afterglowSeq, info, false, playClockSec);
      syncAfterglowMirrors();
      if (encoreActive) triggerEncoreMemberReaction();
      updateHUD();
      return;
    }

    var newBody = info.newBody;
    if (info.carryRainReveal && newBody) {
      newBody.rainRevealTarget = true;
      newBody.jelly.peekTimer = Math.max(0.85, info.carryPeekRemaining || 0);
    }

    var pts = info.pts;
    score += pts;
    if (inRain) rainWindowScore += pts;
    if (info.rainScoreAttributed) rainAttributedScore += pts;

    var isFirstInMatch = !matchFirstSeen[newStage];
    matchFirstSeen[newStage] = true;
    seenCountInMatch[newStage] = (seenCountInMatch[newStage] || 0) + 1;
    if (newStage > maxStageReached) maxStageReached = newStage;

    var isLifetimeNew = false;
    if (isFirstInMatch && newStage >= 3) {
      isLifetimeNew = Kaeru.Storage.markStageSeenLifetime(newStage);
    }

    // 段階7誕生：大合唱カウント加算（ライフ回復は7+7「旅立ち」消滅のみ）
    var isStage7Birth = newStage === 7;
    var isFirstGrandChorus = false;
    if (isStage7Birth) {
      grandChorusCount++;
      grandChorusOccurred = true;
      isFirstGrandChorus = grandChorusCount === 1;
    }

    updateEvoBar();

    // ジウ連動（スコア帯ギアアップ＋節目お祝い＋連鎖/初誕生受け止め）
    var scoreTierRes = Kaeru.JiuAnim.recordScore(score, pts, { skipSpeech: true });
    if (chain >= 3 && Kaeru.Bgm && typeof Kaeru.Bgm.onChain === "function") {
      Kaeru.Bgm.onChain(chain);
    }
    var normX = (info.cx - W * 0.5) / (W * 0.5);
    var normY = ((info.cy - bowl.y0) / bowl.h) * 2 - 1;

    var suppressMergeAudio = isFirstGrandChorus;

    // 拍並べ演出キュー（1回目のフル大合唱発動時は即時破棄＋HUDスナップ）
    if (isFirstGrandChorus) {
      Kaeru.Effects.clearPresentationQueue();
      syncDisplayedScore();
      Kaeru.Effects.addMergeFlash(info.cx, info.cy, isLeapfrog);
      Kaeru.Effects.addMergeBurst(info.cx, info.cy, newStage, chain, isFirstInMatch, seenCountInMatch[newStage], isLeapfrog);
      Kaeru.Effects.addScorePopup(info.cx, info.cy, pts, chain, isLeapfrog);
    } else {
      Kaeru.Effects.enqueueMergePresentation(
        info.groupId,
        {
          cx: info.cx,
          cy: info.cy,
          newStage: newStage,
          chain: chain,
          pts: pts,
          isLeapfrog: isLeapfrog,
          isFirstInMatch: isFirstInMatch,
          seenCount: seenCountInMatch[newStage],
          inRain: inRain,
          suppressAudio: suppressMergeAudio
        },
        {
          onFire: function (p) {
            Kaeru.Effects.addMergeFlash(p.cx, p.cy, p.isLeapfrog);
            if (!p.suppressAudio) {
              Kaeru.Audio.playMerge(p.newStage, p.chain, p.isFirstInMatch, p.inRain, p.isLeapfrog);
            }
            Kaeru.Effects.addMergeBurst(p.cx, p.cy, p.newStage, p.chain, p.isFirstInMatch, p.seenCount, p.isLeapfrog);
            Kaeru.Effects.addScorePopup(p.cx, p.cy, p.pts, p.chain, p.isLeapfrog);
            displayedScore = Math.min(score, displayedScore + p.pts);
            updateHUD();
          },
          onThin: function (p) {
            displayedScore = Math.min(score, displayedScore + p.pts);
            updateHUD();
          },
          onDiscard: function () {
            syncDisplayedScore();
          }
        }
      );
    }

    // 演出起動＆余韻ルール（誕生・合唱・スコア節目・連鎖・飛び級は台詞ID確定後に共通優先度で整列・判定）
    var speechCandidates = [];
    if (scoreTierRes && scoreTierRes.tierSpeechId) {
      speechCandidates.push({ id: scoreTierRes.tierSpeechId });
    }
    if (isFirstGrandChorus) {
      var grandHoldSec = (Kaeru.RULES && Kaeru.RULES.GRAND_CHORUS_HOLD_SEC) || 2.50;
      grandChorusStartedInStep = true;
      grandChorusClockRemaining = grandHoldSec;
      grandChorusHoldStartClock = playClockSec;
      grandChorusHoldStartStep = physicsStepCount;
      grandChorusTargetPlayClockSec = playClockSec + grandHoldSec;
      cancelActivePointer();
      if (windup.active) {
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
        Kaeru.JiuAnim.setWindup(false, 0);
      }
      if (inRain) Kaeru.Audio.pauseRainForChorus();
      Kaeru.Audio.vibrate("grand");
      Kaeru.JiuAnim.onGrandChorusStart({ skipSpeech: true });
      speechCandidates.push({ id: "grand_chorus", priority: 98 });
      if (isFirstInMatch) {
        Kaeru.JiuAnim.onFirstBirth(7, normX, normY, { skipSpeech: true });
        speechCandidates.push({ id: "birth_akame", priority: 88 });
      }
      chorusMemberIds = balls.map(function (b) { return b.id; });
      var grandMatchId = matchId;
      Kaeru.Effects.startGrandChorus(
        newBody,
        balls,
        function () {
          if (matchId === grandMatchId) requestSnapshot("grand", "大合唱フィナーレ");
        },
        function () {
          if (matchId !== grandMatchId) return;
          if (grandChorusTargetPlayClockSec !== null) {
            playClockSec = grandChorusTargetPlayClockSec;
            grandChorusHoldLog.push({
              holdSec: playClockSec - grandChorusHoldStartClock,
              stepDelta: physicsStepCount - grandChorusHoldStartStep,
              endClockSec: playClockSec,
              stepAtEnd: physicsStepCount
            });
            grandChorusTargetPlayClockSec = null;
            grandChorusHoldStartClock = null;
            grandChorusHoldStartStep = null;
          }
          grandChorusClockRemaining = 0;
          encoreActive = true;
          Kaeru.JiuAnim.setEncore(true);
          if (Kaeru.Effects.isRainActive()) Kaeru.Audio.resumeRainAfterChorus();
          updateHUD();
        }
      );
      if (newBody) newBody._grandIsLifetimeNew = isLifetimeNew;
    } else if (isStage7Birth) {
      // 2回目以降の段階7誕生：短縮版大合唱（約1.2秒・出現保留なし・全玉小さい跳ね＋合唱音）
      Kaeru.Audio.vibrate("milestone");
      Kaeru.Audio.playShortGrandChorus();
      Kaeru.JiuAnim.onShortGrandChorusStart({ skipSpeech: true });
      speechCandidates.push({ id: "short_chorus", priority: 92 });
      if (isFirstInMatch) {
        Kaeru.JiuAnim.onFirstBirth(7, normX, normY, { skipSpeech: true });
        speechCandidates.push({ id: "birth_akame" });
      } else {
        speechCandidates.push({ id: "birth_akame", chance: 0.40 });
      }
      showChorusBanner(false, 1200);
      Kaeru.Effects.startShortGrandChorus(newBody, balls, null);
    } else if (newStage === 6 && isFirstInMatch) {
      Kaeru.Audio.vibrate("milestone");
      var candidates = balls.filter(function (b) { return b !== newBody && !b.mergedFlag && !b.isMoss; });
      var pool = candidates.slice();
      var selected = [];
      var targetCount = Math.min(4, pool.length);
      for (var p = 0; p < targetCount; p++) {
        var idx = (p * 7 + 1) % pool.length;
        var picked = pool.splice(idx, 1)[0];
        selected.push(picked);
        picked.jelly.peekTimer = 0.68;
      }
      var selectedStages = selected.map(function (b) { return b.stage; });
      var petitMatchId = matchId;
      Kaeru.Effects.startPetitChorus(function () {
        if (matchId === petitMatchId) requestSnapshot("petit", "コバルト・プチ合唱");
      });
      Kaeru.Audio.playPetitChorus(selectedStages);
      showDiscoveryBanner(newStage, isLifetimeNew);
      Kaeru.JiuAnim.onFirstBirth(newStage, normX, normY, { skipSpeech: true });
      speechCandidates.push({ id: "birth_cobalt", priority: 82 });
    } else if (isFirstInMatch && newStage >= 3) {
      if (newStage === 5) Kaeru.Audio.vibrate("milestone");
      showDiscoveryBanner(newStage, isLifetimeNew);
      Kaeru.JiuAnim.onFirstBirth(newStage, normX, normY, { skipSpeech: true });
      var firstBirthId = newStage === 3 ? "birth_small" : newStage === 4 ? "birth_kiobi" : "birth_big";
      speechCandidates.push({ id: firstBirthId });
    } else if (isFirstInMatch && newStage === 2) {
      Kaeru.JiuAnim.onFirstBirth(2, normX, normY, { skipSpeech: true });
      speechCandidates.push({ id: "birth_tadpole", priority: 72 });
    } else if (chain >= 2) {
      if (chain >= 3) Kaeru.Audio.vibrate("chain3");
      else Kaeru.Audio.vibrate("chain2");
      Kaeru.JiuAnim.onChain(chain, { skipSpeech: true });
      if (chain >= 5) {
        speechCandidates.push({ id: "chain5_plus", priority: 78 });
      } else if (chain === 4) {
        speechCandidates.push({ category: "chain4", ids: ["chain4", "chain4_2"], priority: 70 });
      } else if (chain === 3) {
        speechCandidates.push({ category: "chain3", ids: ["chain3", "chain3_2"], priority: 65 });
      } else {
        speechCandidates.push({ category: "chain2", ids: ["chain2_1", "chain2_2"], priority: 35, chance: 0.70 });
      }
      if (!isFirstInMatch && newStage === 6) {
        speechCandidates.push({ id: "birth_cobalt", chance: 0.40 });
      } else if (!isFirstInMatch && newStage === 5) {
        speechCandidates.push({ category: "birth_big", ids: ["birth_big_2", "birth_big"], chance: 0.40 });
      }
    } else {
      Kaeru.JiuAnim.onChain(1, { skipSpeech: true });
      speechCandidates.push({ category: "merge", ids: ["merge_1", "merge_2", "merge_3", "merge_4"], chance: 0.35 });
      if (!isFirstInMatch && newStage === 6) {
        speechCandidates.push({ id: "birth_cobalt", chance: 0.40 });
      } else if (!isFirstInMatch && newStage === 5) {
        speechCandidates.push({ category: "birth_big", ids: ["birth_big_2", "birth_big"], chance: 0.40 });
      }
    }

    if (isLeapfrog) {
      Kaeru.JiuAnim.onLeapfrog(normX, normY, { skipSpeech: true });
      speechCandidates.push({ id: "leapfrog", priority: 74 });
    }

    if (speechCandidates.length > 0 && Kaeru.JiuAnim.sayBestCandidate) {
      Kaeru.JiuAnim.sayBestCandidate(speechCandidates);
    }

    afterglowSeq = Kaeru.MatchCore.applyMergeAfterglow(afterglowSeq, info, isFirstInMatch, playClockSec);
    syncAfterglowMirrors();

    if (encoreActive && !isFirstGrandChorus) {
      triggerEncoreMemberReaction();
    }

    updateHUD();
  }

  /** 慈雨発動（v3.8：固定60Hz 156ステップ・再チャージ 45/55/65・通り雨排他・タイマー保存持ち越し） */
  function triggerJiuRain() {
    if (
      matchFinalized ||
      phase !== "playing" ||
      !jiuUnlocked ||
      jiuStock < 1 ||
      isRainActive() ||
      Kaeru.Effects.isGrandChorusActive() ||
      Kaeru.MatchCore.isSquallBlockingRain(squallState)
    ) {
      return false;
    }
    Kaeru.Audio.unlock();
    jiuStock = Math.max(0, jiuStock - 1);
    jiuUseCount++;
    jiuChargeMerges = 0;
    rainFirstBubbleEmitted = false;

    var dir = jiuUseCount % 2 === 1 ? -1 : 1;
    rainState = Kaeru.MatchCore.createRainState({
      useId: jiuUseCount,
      dir: dir,
      balls: balls,
      bowl: bowl
    });

    // 発動時の座標・上端・落下中 guidedBall 除外・こぼれタイマー保存
    Kaeru.MatchCore.saveSpillTimersBeforeRain(lifeState, balls);
    var startLargePositions = {};
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      b.rainStartX = b.position.x;
      b.rainStartY = b.position.y;
      b.rainStartTopY = b.position.y - b.circleRadius;
      b.rainMovedEnough = false;
      b.rainMaxDisp = 0;
      b.rainBubbleEmitted = false;
      b.rainLiftedUntil = 0;
      b.rainRevealTarget = false;
      if (b.isGuided) {
        b.rainExcludedUseId = jiuUseCount;
      }
      if (!b.mergedFlag && !b.isGuided && !b.squallFalling && b.landed && !b.isMoss && b.stage >= 4 && b.stage <= 7) {
        startLargePositions[b.id] = { x: b.position.x, y: b.position.y, stage: b.stage };
      }
    }

    activeRainLogEntry = {
      useId: jiuUseCount,
      dir: dir,
      startStep: physicsStepCount,
      startHeightRatio: getCurrentStackHeightRatio(),
      startLargePositions: startLargePositions,
      mergesDuringRain: 0,
      departuresCaused: 0,
      avgLargeEndDispPx: null,
      avgLargeMaxDispPx: null,
      largeCount: 0
    };

    if (windup.active) {
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
    }

    Kaeru.Effects.clearPresentationQueue();
    syncDisplayedScore();

    Kaeru.JiuAnim.onRainStart();
    Kaeru.Audio.startRainLoop();
    Kaeru.Effects.addRing(322, bowl.y1 + 18, 240, "rgba(110, 196, 255, 0.85)", 3, 0.55);

    var rainMatchId = matchId;
    Kaeru.Effects.startRainSequence(function () {
      if (matchId !== rainMatchId || matchFinalized) return;
      var list = balls.filter(function (b) { return !b.mergedFlag && !b.isMoss; }).sort(function (a, b) {
        return b.stage - a.stage || a.id - b.id;
      });
      for (var k = 0; k < Math.min(3, list.length); k++) {
        list[k].rainRevealTarget = true;
        list[k].jelly.peekTimer = 0.85;
      }
    }, rainState);
    updateHUD();
    return true;
  }

  /** 慈雨終了（rainStep === 156 での即時解除・水中抵抗復元・こぼれタイマー持ち越し復元） */
  function finishRainSequence() {
    Kaeru.MatchCore.restoreRainFrictionAir(balls, staticWalls);

    // 出現口ふさがり継続判定（乱数非消費・風化非実行）
    var stillSpawnBlocked = false;
    if (dailyData && spawnedCount < Kaeru.RULES.SAFETY_MAX_BALLS) {
      var nextBallNum = spawnedCount + 1;
      var rawStage = dailyData.getStage(spawnedCount);
      var resolved = Kaeru.MatchCore.resolveNextSpawnStage(rawStage, nextBallNum, balls, {
        excludeWeathering: true,
        spawnedCount: spawnedCount
      });
      var sx = dailyData.getSpawnX(spawnedCount);
      stillSpawnBlocked = !!Kaeru.MatchCore.findBlockingBallAtSpawn(balls, resolved.stage, sx, bowl);
    }
    Kaeru.MatchCore.restoreSpillTimersAfterRain({
      lifeState: lifeState,
      balls: balls,
      bowl: bowl,
      stillSpawnBlocked: stillSpawnBlocked
    });

    if (activeRainLogEntry) {
      var sumEndDisp = 0;
      var sumMaxDisp = 0;
      var cntLarge = 0;
      var startMap = activeRainLogEntry.startLargePositions || {};
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b || b.mergedFlag || !startMap[b.id]) continue;
        var stPos = startMap[b.id];
        var endD = Math.hypot(b.position.x - stPos.x, b.position.y - stPos.y);
        var maxD = Math.max(endD, b.rainMaxDisp || 0);
        sumEndDisp += endD;
        sumMaxDisp += maxD;
        cntLarge++;
      }
      activeRainLogEntry.largeCount = cntLarge;
      activeRainLogEntry.avgLargeEndDispPx = cntLarge > 0 ? sumEndDisp / cntLarge : null;
      activeRainLogEntry.avgLargeMaxDispPx = cntLarge > 0 ? sumMaxDisp / cntLarge : null;
      delete activeRainLogEntry.startLargePositions;
      rainEventLog.push(activeRainLogEntry);
      lastRainLogEntry = activeRainLogEntry;
      activeRainLogEntry = null;
    }

    if (rainState) {
      rainState.active = false;
    }
    rainState = null;
    Kaeru.Effects.stopRainSequence();
    Kaeru.Audio.stopRainLoop();
    if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onRainEnd === "function") {
      Kaeru.JiuAnim.onRainEnd();
    }
    updateHUD();
  }

  /**
   * こぼれ発生処理（警戒線超過 or 出現口ふさがり1.5s）
   * - ライフ-1、減点なし、鉢のぷるん揺れ
   * - ライフ0でゲームオーバー、残っていればひと息2.0s・テンポ巻き戻し10球・再判定クールダウン2.5s
   */
  function triggerSpill(targetBall, reason) {
    if (matchFinalized || phase !== "playing") return false;
    if (targetBall) {
      World.remove(engine.world, targetBall);
      var idx = balls.indexOf(targetBall);
      if (idx !== -1) balls.splice(idx, 1);
      Kaeru.Effects.addSpilledBallVisual(targetBall.position.x, targetBall.position.y, targetBall.stage, bowl);
    }

    Kaeru.Audio.playSpill();
    Kaeru.JiuAnim.onSpill(Math.max(0, lifeState.lives - 1));
    Kaeru.Effects.triggerBowlShake(0.32);
    for (var bi = 0; bi < balls.length; bi++) {
      if (balls[bi] && !balls[bi].mergedFlag && balls[bi].jelly) {
        Kaeru.Jelly.triggerSquash(balls[bi].jelly, -Math.PI * 0.5, 0.13);
      }
    }

    var spillRes = Kaeru.MatchCore.applySpillStateUpdate(lifeState, balls, playClockSec);
    spillLog.push({
      step: physicsStepCount,
      simTime: simTime,
      playClockSec: playClockSec,
      stage: targetBall ? targetBall.stage : 0,
      reason: reason || "overflow",
      livesAfter: spillRes.livesAfter
    });

    if (spillRes.gameOver) {
      finishCode = "life_depleted";
      finishReason = "鉢がいっぱいになったよ！";
      finishStep = physicsStepCount;
      finalizeMatch();
      return true;
    }

    syncBgmTempo();

    if (windup.active) {
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
    }
    updateHUD();
    return false;
  }

  function getDerivedSpawnState() {
    if (guidedBall && windup.active) return "falling+windup";
    if (windup.active) return "windup";
    if (guidedBall) return "falling";
    return "idle_wait";
  }

  function spawnSquallBall(item, safeY) {
    var refBallNum = Kaeru.Pacing.getEffectiveBallNumber(Math.max(1, spawnedCount), lifeState.tempoRewindBalls);
    var baseSink = Kaeru.Pacing.getBaseSinkSpeed(refBallNum, playClockSec);
    var b = spawnBallBody(item.stage, item.x, safeY, false, 0, baseSink / 60, {
      landed: false,
      landedAtSimTime: null,
      isGuided: false,
      isSquallBall: true,
      squallFalling: true,
      allowAboveSpawnY: true,
      sinkSpeedPxSec: baseSink,
      spawnOrder: 0,
      spawnClockSec: playClockSec
    });
    if (Kaeru.Audio && Kaeru.Audio.playSquallDrop) {
      Kaeru.Audio.playSquallDrop();
    }
    return b;
  }

  /**
   * 自動出現・並行予備動作（0.30s）の進行（v3.1：苔玉風化・同時上限置換・通り雨統合）
   */
  function updateAutoSpawner() {
    if (phase !== "playing") return null;

    if (guidedBall && (guidedBall.mergedFlag || !guidedBall.isGuided || balls.indexOf(guidedBall) === -1)) {
      guidedBall = null;
      guidedVxPxSec = 0;
      Kaeru.JiuAnim.setGuideDirection(0);
      Kaeru.JiuAnim.setGazeTarget(0, 0);
    }

    if (squallState && Kaeru.MatchCore.isSquallActive(squallState)) {
      Kaeru.MatchCore.stepActiveSquall({
        squallState: squallState,
        balls: balls,
        bowl: bowl,
        simTime: simTime,
        playClockSec: playClockSec,
        spawnSquallBall: spawnSquallBall
      });
    }

    var squallBlockingHold = !!(
      squallState &&
      (squallState.phase === "dropping" || squallState.phase === "settling")
    );
    var squallPostWaitActive = !!(squallState && squallState.phase === "post_wait");
    var squallPostWaitRemainingSec = squallPostWaitActive
      ? Math.max(0, squallState.postWaitUntilSimTime - simTime)
      : 0;
    var hardSequenceHold =
      isRainActive() ||
      Kaeru.Effects.isGrandChorusActive() ||
      squallBlockingHold;
    var stackRatio = getCurrentStackHeightRatio();
    var evalRes = Kaeru.MatchCore.evaluateSpawnerStep({
      spawnedCount: spawnedCount,
      maxBalls: Kaeru.RULES.SAFETY_MAX_BALLS,
      hasGuidedBall: !!guidedBall,
      hardSequenceHold: hardSequenceHold,
      squallPostWaitActive: squallPostWaitActive,
      squallPostWaitRemainingSec: squallPostWaitRemainingSec,
      spillBreatherUntilClockSec: lifeState.spillBreatherUntilClockSec,
      squallResumeSpawnAtClockSec: squallState ? squallState.squallResumeSpawnAtClockSec : 0,
      tempoRewindBalls: lifeState.tempoRewindBalls,
      stackHeightRatio: stackRatio,
      playClockSec: playClockSec,
      lastSpawnClockSec: lastSpawnClockSec,
      lastSpawnedUsedFastDrop: lastSpawnedUsedFastDrop,
      afterglowSeq: afterglowSeq
    });

    if (evalRes.action === "safety_cap_gameover") {
      safetyCapTriggered = true;
      finishCode = "safety_cap";
      finishReason = "1,000球達成！おつかれさま！";
      finishStep = physicsStepCount;
      finalizeMatch();
      return null;
    }

    if (evalRes.action === "hold") {
      spawnReadySinceClockSec = null;
      if (windup.active) {
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
        Kaeru.JiuAnim.setWindup(false, 0);
      }
      return null;
    }

    if (evalRes.allConditionsMet && spawnReadySinceClockSec === null) {
      spawnReadySinceClockSec = playClockSec;
    } else if (!evalRes.allConditionsMet) {
      spawnReadySinceClockSec = null;
    }

    if (evalRes.action === "spawn") {
      // v3.1 通り雨発動／ピンチ待機判定（通常球出現直前・本体と目安で完全共通）
      var sqRes = Kaeru.MatchCore.evaluateSquallBeforeNormalSpawn({
        squallState: squallState,
        balls: balls,
        lifeState: lifeState,
        spawnedCount: spawnedCount,
        stackHeightRatio: stackRatio,
        simTime: simTime,
        playClockSec: playClockSec,
        physicsStepCount: physicsStepCount,
        isRainActive: isRainActive(),
        isGrandChorusActive: Kaeru.Effects.isGrandChorusActive()
      });
      if (sqRes.action === "triggered_full" || sqRes.action === "triggered_halved") {
        spawnReadySinceClockSec = null;
        if (windup.active) {
          windup.active = false;
          windup.timer = 0;
          windup.progress = 0;
          windup.stage = null;
          Kaeru.JiuAnim.setWindup(false, 0);
        }
        Kaeru.JiuAnim.onSquallStart(sqRes.action === "triggered_halved");
        Kaeru.MatchCore.stepActiveSquall({
          squallState: squallState,
          balls: balls,
          bowl: bowl,
          simTime: simTime,
          playClockSec: playClockSec,
          spawnSquallBall: spawnSquallBall
        });
        updateHUD();
        return null;
      }

      // v3.1 苔玉風化チェック（出現から45通常球経過した苔玉を次通常球出現直前に無得点消滅）
      var weathered = Kaeru.MatchCore.weatherExpiredMossBalls(
        Matter,
        engine,
        balls,
        spawnedCount,
        function (wev) {
          Kaeru.Effects.addMossWeatherBurst(wev.x, wev.y);
        }
      );
      if (weathered.length > 0) {
        mossWeatheredCount += weathered.length;
        for (var wi = 0; wi < weathered.length; wi++) {
          mossLog.push({
            kind: "weather",
            step: physicsStepCount,
            bodyId: weathered[wi].bodyId,
            spawnOrder: weathered[wi].spawnOrder,
            age: weathered[wi].age
          });
        }
      }

      var nextBallNum = spawnedCount + 1;
      var rawStage = dailyData.getStage(spawnedCount);
      var resolved = Kaeru.MatchCore.resolveNextSpawnStage(rawStage, nextBallNum, balls);
      var stToSpawn = resolved.stage;
      var sx = dailyData.getSpawnX(spawnedCount);

      // 出現口ふさがり判定：同一ステップのこぼれ裁定へ渡す（通常こぼれと同時成立時はふさがり優先）
      var blocker = Kaeru.MatchCore.findBlockingBallAtSpawn(balls, stToSpawn, sx, bowl);
      if (blocker) {
        return blocker;
      }

      if (resolved.replacedFromMoss) mossReplacedCount++;
      if (Kaeru.isMossStage(stToSpawn)) {
        mossSpawnedCount++;
        if (!mossGuideShown && nextBallNum >= (Kaeru.RULES.MOSS_GUIDE_MIN_BALL || 61)) {
          mossGuideShown = true;
          Kaeru.JiuAnim.say(Kaeru.RULES.MOSS_GUIDE_TEXT || "苔玉だ！となりで合体させると咲くよ", "moss_guide");
        }
      }

      var refBallNum = Kaeru.Pacing.getEffectiveBallNumber(nextBallNum, lifeState.tempoRewindBalls);
      var sinkSpd = Kaeru.Pacing.computeSpawnSinkSpeed(refBallNum, stToSpawn, sx, bowl, balls, playClockSec);
      var guideVx = Kaeru.Pacing.getGuideMaxVx(refBallNum);
      var initVyStep = (sinkSpd * Kaeru.RULES.SINK_RAMP_START_MULT) / 60;

      var spawned = spawnBallBody(stToSpawn, sx, bowl.spawnY, false, 0, initVyStep, {
        landed: false,
        landedAtSimTime: null,
        isGuided: true,
        sinkSpeedPxSec: sinkSpd,
        guideMaxVxPxSec: guideVx,
        spawnOrder: nextBallNum,
        spawnClockSec: playClockSec,
        spawnStackHeightRatio: stackRatio
      });
      guidedBall = spawned;
      lastSpawnedBall = spawned;
      guidedVxPxSec = 0;
      guidedFallElapsed = 0;

      var prevClock = lastSpawnClockSec;
      var intervalSec = spawnedCount > 0 ? playClockSec - prevClock : null;
      var spawnGapMs = spawnReadySinceClockSec !== null ? Math.max(0, (playClockSec - spawnReadySinceClockSec) * 1000) : 0;
      var seqSnap = afterglowSeq
        ? {
            kind: afterglowSeq.kind,
            startedAt: afterglowSeq.startedAt,
            capAt: afterglowSeq.capAt,
            waitSec: playClockSec - afterglowSeq.startedAt,
            capSec: afterglowSeq.capAt - afterglowSeq.startedAt
          }
        : null;

      spawnedCount++;
      lastSpawnSimTime = simTime;
      lastSpawnClockSec = playClockSec;
      lastSpawnedUsedFastDrop = false;
      spawnReadySinceClockSec = null;
      syncBgmTempo();
      spawnLog.push({
        index: spawnedCount,
        refBallNum: refBallNum,
        step: physicsStepCount,
        stage: stToSpawn,
        rawStage: rawStage,
        replacedFromMoss: !!resolved.replacedFromMoss,
        spawnX: sx,
        sinkSpeedPxSec: sinkSpd,
        guideMaxVxPxSec: guideVx,
        clockSec: playClockSec,
        simTime: simTime,
        intervalSec: intervalSec,
        spawnGapMs: spawnGapMs,
        hesitationApplied: !!evalRes.isHighStack,
        afterglow: seqSnap
      });

      afterglowSeq = null;
      syncAfterglowMirrors();
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
      Kaeru.Audio.playDrop();
      if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onDrop === "function") Kaeru.JiuAnim.onDrop(false);
      if (encoreActive) triggerEncoreMemberReaction();
      updateHUD();

      // 安全上限（1,000球）の生成と記録が完了したステップで通常の終幕へ移行
      if (spawnedCount >= Kaeru.RULES.SAFETY_MAX_BALLS) {
        safetyCapTriggered = true;
        finishCode = "safety_cap";
        finishReason = "1,000球達成！おつかれさま！";
        finishStep = physicsStepCount;
        finalizeMatch();
      }
      return null;
    }

    var wasWindupActive = windup.active;
    if (evalRes.windupActive) {
      windup.active = true;
      windup.progress = evalRes.windupProgress;
      windup.timer = evalRes.windupProgress * Kaeru.RULES.WINDUP_SEC;
      windup.stage = Kaeru.MatchCore.resolveNextSpawnStage(dailyData.getStage(spawnedCount), spawnedCount + 1, balls, {
        excludeWeathering: true,
        spawnedCount: spawnedCount
      }).stage;
      windup.spawnX = dailyData.getSpawnX(spawnedCount);
      var wNormX = (windup.spawnX - W * 0.5) / (W * 0.5);
      Kaeru.JiuAnim.setWindup(true, evalRes.windupProgress, wNormX);
      if (!wasWindupActive) updateHUD();
    } else if (wasWindupActive) {
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
      updateHUD();
    }
    return null;
  }

  /**
   * 誘導中の玉の水中沈降＆左右誘導制御（v2.2 直線補間ペーシング）
   * - 立ち上がり 0.85倍・0.08秒、急ぎ落とし min(420, 沈降×2.6) px/s
   * - 横誘導上限 240/260/270 直線補間、追従ゲイン 10.0、平滑化 0.40
   */
  function applyGuidedBallMotion() {
    if (!guidedBall || !guidedBall.isGuided || guidedBall.mergedFlag) return;
    var stepSec = STEP_MS / 1000;
    guidedFallElapsed += stepSec;
    guidedBall.frictionAir = 0;

    // 段階によらず同じ操作感にするため、誘導中は重力を打ち消して速度を直接ならす
    var gScale = typeof engine.gravity.scale === "number" ? engine.gravity.scale : 0.001;
    var gravityForceY = guidedBall.mass * engine.gravity.y * gScale;
    guidedBall.force.y -= gravityForceY;

    // 急ぎ落とし（下スワイプまたは↓キー：min(420, 沈降×2.6) px/s、↓キーでも fastDrop フラグを立てる）
    if (keyDown && !guidedBall.fastDrop) {
      guidedBall.fastDrop = true;
      lastSpawnedUsedFastDrop = true;
    }
    var fastActive = !!guidedBall.fastDrop;
    var baseSink = guidedBall.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC;
    var sinkRamp = fastActive
      ? 1.0
      : Math.min(1.0, Kaeru.RULES.SINK_RAMP_START_MULT + (guidedFallElapsed / Kaeru.RULES.SINK_RAMP_SEC) * (1.0 - Kaeru.RULES.SINK_RAMP_START_MULT));
    var targetVyPxSec = fastActive
      ? Kaeru.Pacing.getFastDropSpeed(baseSink)
      : baseSink * sinkRamp;
    guidedBall.lastGuidedVyStep = targetVyPxSec / 60;

    // 左右誘導（横速度上限 240/260/270、ゲイン10.0、平滑化0.40、移動範囲70%維持）
    var maxVx = guidedBall.guideMaxVxPxSec || Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
    var maxTravel = bowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
    var minX = Math.max(bowl.x0 + guidedBall.circleRadius + 2, guidedBall.spawnOriginX - maxTravel);
    var maxX = Math.min(bowl.x1 - guidedBall.circleRadius - 2, guidedBall.spawnOriginX + maxTravel);

    var desiredVxPxSec = 0;
    var isActivelyGuiding = false;
    if (activePointerId !== null && pointerMode === "guide") {
      isActivelyGuiding = true;
      var clampedTargetX = Math.max(minX, Math.min(maxX, pointerLogicalX));
      var dx = clampedTargetX - guidedBall.position.x;
      desiredVxPxSec = Math.max(-maxVx, Math.min(maxVx, dx * Kaeru.RULES.GUIDE_FOLLOW_GAIN));
      if (Math.abs(dx) < 1.5) desiredVxPxSec = 0;
    } else if (keyLeft !== keyRight) {
      isActivelyGuiding = true;
      desiredVxPxSec = (keyRight ? 1 : -1) * maxVx;
    }

    if (isActivelyGuiding) {
      guidedVxPxSec += (desiredVxPxSec - guidedVxPxSec) * Kaeru.RULES.GUIDE_VX_SMOOTH;
    } else {
      guidedVxPxSec *= Kaeru.RULES.GUIDE_RELEASE_VX_DAMP;
      if (Math.abs(guidedVxPxSec) < 2) guidedVxPxSec = 0;
    }

    // 次の物理ステップで移動可能範囲 [minX, maxX] と最大横速度を超えないよう制限
    var minVxForRange = guidedBall.position.x <= minX ? 0 : (minX - guidedBall.position.x) / stepSec;
    var maxVxForRange = guidedBall.position.x >= maxX ? 0 : (maxX - guidedBall.position.x) / stepSec;
    guidedVxPxSec = Math.max(minVxForRange, Math.min(maxVxForRange, guidedVxPxSec));
    guidedVxPxSec = Math.max(-maxVx, Math.min(maxVx, guidedVxPxSec));

    Body.setVelocity(guidedBall, {
      x: guidedVxPxSec / 60,
      y: targetVyPxSec / 60
    });
    Body.setAngularVelocity(guidedBall, (guidedVxPxSec / maxVx) * 0.035);

    var leanNorm = Math.max(-1, Math.min(1, guidedVxPxSec / maxVx));
    if (guidedBall.jelly) {
      guidedBall.jelly.guideLean = leanNorm;
    }
    Kaeru.JiuAnim.setGuideDirection(leanNorm);
    Kaeru.JiuAnim.setGazeTarget(
      (guidedBall.position.x - W * 0.5) / (W * 0.5),
      ((guidedBall.position.y - bowl.y0) / bowl.h) * 2 - 1
    );
  }

  function getPairNormalTowardOther(pair, ball, other) {
    var col = pair.collision;
    if (other.label === "ball") {
      var dx = other.position.x - ball.position.x;
      var dy = other.position.y - ball.position.y;
      var len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    var nx = col && col.normal ? col.normal.x : 0;
    var ny = col && col.normal ? col.normal.y : 1;
    if (col && col.supports && col.supports.length > 0) {
      var s = col.supports[0];
      var sx = s.x - ball.position.x;
      var sy = s.y - ball.position.y;
      if (nx * sx + ny * sy < 0) {
        nx = -nx;
        ny = -ny;
      }
    } else {
      var wx = other.position.x - ball.position.x;
      var wy = other.position.y - ball.position.y;
      if (nx * wx + ny * wy < 0) {
        nx = -nx;
        ny = -ny;
      }
    }
    var nLen = Math.hypot(nx, ny) || 1;
    return { x: nx / nLen, y: ny / nLen };
  }

  function tryTriggerPairSquash(a, b, axis, strength) {
    var low = Math.min(a.id, b.id);
    var high = Math.max(a.id, b.id);
    var key = low + ":" + high;
    var hist = pairSquashHistory[key];
    if (!hist) {
      hist = [];
      pairSquashHistory[key] = hist;
    }
    while (hist.length > 0 && simTime - hist[0] > 0.50) {
      hist.shift();
    }
    // 同一ペアの連続ジッター潰れを防止（0.26sクールダウンにより0.5s内3回発火を構造的に防止）
    if (hist.length > 0 && simTime - hist[hist.length - 1] < 0.26) {
      return false;
    }
    hist.push(simTime);
    if (hist.length >= 3) {
      physicsHealth.tripleSquashPairCount++;
    }
    Kaeru.Jelly.triggerSquash(a.jelly, axis, strength);
    Kaeru.Jelly.triggerSquash(b.jelly, axis + Math.PI, strength);
    return true;
  }

  function setupPhysicsCollisions() {
    Events.on(engine, "collisionStart", function (ev) {
      if (phase === "opening") return;
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var pair = pairs[i];
        var a = pair.bodyA;
        var b = pair.bodyB;

        if (a.label === "ball" && b.label === "ball") {
          // 他の玉への初回接触で誘導終了・通り雨落下終了
          if (a.isGuided) endGuidance(a, true);
          if (b.isGuided) endGuidance(b, true);
          if (a.squallFalling) endSquallFall(a, true);
          if (b.squallFalling) endSquallFall(b, true);

          var nAB = getPairNormalTowardOther(pair, a, b);
          var relVx = a.velocity.x - b.velocity.x;
          var relVy = a.velocity.y - b.velocity.y;
          var approach = relVx * nAB.x + relVy * nAB.y;
          var axis = Math.atan2(nAB.y, nAB.x);

          if (approach > 0.45) {
            var strength = Math.min(0.22, approach * 0.036);
            tryTriggerPairSquash(a, b, axis, strength);
          }

          if (approach > 0.35 && !a.isMoss && !b.isMoss) {
            if (isChainActive(a.causalChain) && !isChainActive(b.causalChain)) {
              tagCausalChain(b, a.causalChain.groupId, a.causalChain.expiresAt, a.causalChain.rainCaused, a.causalChain.rainScoreAttributed);
            } else if (isChainActive(b.causalChain) && !isChainActive(a.causalChain)) {
              tagCausalChain(a, b.causalChain.groupId, b.causalChain.expiresAt, b.causalChain.rainCaused, b.causalChain.rainScoreAttributed);
            }
          }

          if (!a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
            collisionMergeCandidates.push({ bodyA: a, bodyB: b });
          }
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          // 底（floor）への初回接触で誘導終了・通り雨落下終了（左右の壁への接触は誘導継続）
          if (ball.isGuided && wall.label === "floor") {
            endGuidance(ball, true);
          }
          if (ball.squallFalling && wall.label === "floor") {
            endSquallFall(ball, true);
          }
          var nWall = getPairNormalTowardOther(pair, ball, wall);
          var wallApproach = ball.velocity.x * nWall.x + ball.velocity.y * nWall.y;
          if (wallApproach > 0.55) {
            Kaeru.Jelly.triggerSquash(ball.jelly, Math.atan2(nWall.y, nWall.x), Math.min(0.20, wallApproach * 0.034));
          }
        }
      }
    });

    Events.on(engine, "collisionActive", function (ev) {
      if (phase === "opening") return;
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball" && !a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
          collisionMergeCandidates.push({ bodyA: a, bodyB: b });
        }
      }
    });
  }

  function monitorPhysicsHealth() {
    var rainNow = isRainActive();
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag) continue;
      if (
        b.position.x < bowl.x0 - 6 ||
        b.position.x > bowl.x1 + 6 ||
        b.position.y > bowl.y1 + 10
      ) {
        physicsHealth.tunnelCount++;
      }
      if (rainNow && !b.isGuided && !b.squallFalling && b.landed) {
        var topY = b.position.y - b.circleRadius;
        if (topY < bowl.y0) {
          var alreadyAbove = b.rainStartTopY !== null && b.rainStartTopY !== undefined && b.rainStartTopY < bowl.y0;
          if (!alreadyAbove || topY < b.rainStartTopY - 1.0) {
            physicsHealth.topEscapeCount++;
          }
        }
      }
      if (!b.isGuided && (physicsStepCount - (b.bornStep || 0) <= 3 || rainNow)) {
        var spd = Math.hypot(b.velocity.x, b.velocity.y);
        if (spd > 10.0) {
          physicsHealth.abnormalVelocityCount++;
        }
      }
    }
  }

  function processCollisionMergeCandidates() {
    if (phase === "opening") {
      collisionMergeCandidates.length = 0;
      return;
    }
    if (collisionMergeCandidates.length === 0 && mergeHolds.length === 0) {
      return;
    }

    Kaeru.MergeCore.stepMerges({
      Matter: Matter,
      engine: engine,
      balls: balls,
      bowl: bowl,
      simTime: simTime,
      playClockSec: playClockSec,
      STEP_MS: STEP_MS,
      spawnedCount: spawnedCount,
      isRainActive: isRainActive(),
      collisionCandidates: collisionMergeCandidates,
      mergeHolds: mergeHolds,
      chainState: chainState,
      onEndGuidance: endGuidance,
      onEndSquallFall: endSquallFall,
      spawnNewBall: function (newStage, cx, cy, axis) {
        return spawnBallBody(newStage, cx, cy, true, 0, 0, {
          landed: true,
          isGuided: false,
          isMergeBirth: true,
          spawnAxis: axis
        });
      },
      onCommitMerge: onMergeCommit
    });
  }

  function updateContactDents() {
    if (engine && engine.pairs && engine.pairs.list) {
      var pairs = engine.pairs.list;
      for (var p = 0; p < pairs.length; p++) {
        var pair = pairs[p];
        if (!pair.isActive) continue;
        var a = pair.bodyA;
        var b = pair.bodyB;
        var colDepth = pair.collision ? pair.collision.depth || 0 : 0;

        if (a.label === "ball" && b.label === "ball") {
          if (a.mergedFlag || b.mergedFlag) continue;
          var ang = Math.atan2(b.position.y - a.position.y, b.position.x - a.position.x);
          var aRank = a.isMoss ? 3 : a.stage;
          var bRank = b.isMoss ? 3 : b.stage;
          var dentA = Math.min(0.11, 0.026 + colDepth * 0.025 + (bRank > aRank ? 0.018 : 0));
          var dentB = Math.min(0.11, 0.026 + colDepth * 0.025 + (aRank > bRank ? 0.018 : 0));
          Kaeru.Jelly.addContactDent(a.jelly, ang, dentA);
          Kaeru.Jelly.addContactDent(b.jelly, ang + Math.PI, dentB);
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          if (ball.mergedFlag) continue;
          var nWall = getPairNormalTowardOther(pair, ball, wall);
          var wallAng = Math.atan2(nWall.y, nWall.x);
          var wallRank = ball.isMoss ? 3 : ball.stage;
          var wallDent = Math.min(0.11, 0.030 + colDepth * 0.025 + wallRank * 0.006);
          Kaeru.Jelly.addContactDent(ball.jelly, wallAng, wallDent);
        }
      }
    }

    for (var i = 0; i < balls.length; i++) {
      var ba = balls[i];
      if (ba.mergedFlag) continue;
      var baRank = ba.isMoss ? 3 : ba.stage;

      var penBottom = ba.position.y + ba.circleRadius - (bowl.y1 - 4);
      if (penBottom > -0.5) {
        var depthB = Math.max(0.024, Math.min(0.11, (penBottom + 0.5) * 0.025 + baRank * 0.007));
        Kaeru.Jelly.addContactDent(ba.jelly, Math.PI * 0.5, depthB);
      }
      var penLeft = bowl.x0 + ba.circleRadius - ba.position.x;
      if (penLeft > -0.5) Kaeru.Jelly.addContactDent(ba.jelly, Math.PI, 0.035);
      var penRight = ba.position.x - (bowl.x1 - ba.circleRadius);
      if (penRight > -0.5) Kaeru.Jelly.addContactDent(ba.jelly, 0, 0.035);

      for (var j = i + 1; j < balls.length; j++) {
        var bb = balls[j];
        if (bb.mergedFlag || (!ba.isMoss && !bb.isMoss && ba.stage === bb.stage)) continue;
        var dx = bb.position.x - ba.position.x;
        var dy = bb.position.y - ba.position.y;
        var sumR = ba.circleRadius + bb.circleRadius;
        if (Math.abs(dx) > sumR + 0.6 || Math.abs(dy) > sumR + 0.6) continue;
        var dist = Math.hypot(dx, dy);
        if (dist <= sumR + 0.5) {
          var overlap = Math.max(0, sumR + 0.5 - dist);
          var ang2 = Math.atan2(dy, dx);
          var bbRank = bb.isMoss ? 3 : bb.stage;
          Kaeru.Jelly.addContactDent(ba.jelly, ang2, Math.min(0.11, 0.022 + overlap * 0.024 + (bbRank > baRank ? 0.018 : 0)));
          Kaeru.Jelly.addContactDent(bb.jelly, ang2 + Math.PI, Math.min(0.11, 0.022 + overlap * 0.024 + (baRank > bbRank ? 0.018 : 0)));
        }
      }
    }
  }

  /**
   * 慈雨中の物理力適用（v3.8：MatchCore 固定60Hzステップ駆動・段階1〜7揚力＋対流・苔玉直接力0）
   */
  function applyRainBuoyancy() {
    if (!rainState || !rainState.active) return;
    if (rainState.step === 99 && !rainState.revealTriggered) {
      rainState.revealTriggered = true;
    }
    Kaeru.MatchCore.applyRainPhysicsPreStep({
      Matter: Matter,
      rainState: rainState,
      balls: balls,
      staticWalls: staticWalls,
      bowl: bowl,
      simTime: simTime,
      physicsStepCount: physicsStepCount,
      onBubble: function (b) {
        Kaeru.Effects.addBubbleParticles(b.position.x, b.position.y + b.circleRadius * 0.6);
        if (!rainFirstBubbleEmitted) {
          rainFirstBubbleEmitted = true;
          Kaeru.Audio.playBubble();
        }
      }
    });
    Kaeru.Effects.syncRainStep(rainState);
  }

  function applyRainPostStep() {
    if (!rainState || !rainState.active) return;
    Kaeru.MatchCore.applyRainPhysicsPostStep({
      Matter: Matter,
      rainState: rainState,
      balls: balls,
      bowl: bowl
    });
    // 段階4〜7の最大移動距離追跡（balance_compare 計測用）
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.rainStartX === null || b.rainStartY === null) continue;
      var disp = Math.hypot(b.position.x - b.rainStartX, b.position.y - b.rainStartY);
      if (disp > (b.rainMaxDisp || 0)) b.rainMaxDisp = disp;
    }
  }

  /**
   * こぼれ判定＆ピンチ度計算（v3.8：慈雨中は偽ピンチ抑止として visualOverflowTimer=0 固定＆JiuAnim.setPinchState 高さ反映凍結）
   */
  function updateOverflow(simDt, spawnBlocker) {
    var i;
    var graceSec = Kaeru.Pacing.getOverflowGraceSec(lifeState.lives);
    var rainNow = isRainActive();

    // 最高位置の計算（ピンチ表現用）＆見た目震えタイマーの独立更新
    var minTopY = bowl.y1;
    for (i = 0; i < balls.length; i++) {
      var bt = balls[i];
      if (rainNow || bt.mergedFlag || bt.isGuided || bt.squallFalling || !bt.landed) {
        bt.visualOverflowTimer = 0;
        if (!bt.mergedFlag && !bt.isGuided && !bt.squallFalling && bt.landed) {
          var ty0 = bt.position.y - bt.circleRadius;
          if (ty0 < minTopY) minTopY = ty0;
        }
        continue;
      }
      var ty = bt.position.y - bt.circleRadius;
      if (ty < minTopY) minTopY = ty;
      if (ty < bowl.dangerY) {
        bt.visualOverflowTimer = Math.min(graceSec, (bt.visualOverflowTimer || 0) + simDt);
      } else {
        bt.visualOverflowTimer = 0;
      }
    }
    var dangerSpan = Math.max(1, bowl.y1 - bowl.dangerY);
    var heightRatio = Math.max(0, (bowl.y1 - minTopY) / dangerSpan);
    if (!rainNow) {
      Kaeru.JiuAnim.setPinchState(heightRatio, jiuUnlocked && jiuStock >= 1, lifeState.lives);
    }

    var chainInProgress = Kaeru.MatchCore.isChainInProgress(
      balls,
      mergeHolds,
      collisionMergeCandidates,
      chainState,
      simTime
    );
    var res = Kaeru.MatchCore.evaluateSpillStep({
      lifeState: lifeState,
      balls: balls,
      bowl: bowl,
      dt: simDt,
      simTime: simTime,
      isRainActive: rainNow,
      isGrandChorusActive: Kaeru.Effects.isGrandChorusActive(),
      chainInProgress: chainInProgress,
      spawnBlocker: spawnBlocker || null
    });

    if (res.spilled) {
      triggerSpill(res.targetBall, res.reason);
      return { heightRatio: heightRatio, spilled: true, reason: res.reason };
    }
    return { heightRatio: heightRatio, spilled: false, pausedByChain: !!res.pausedByChain };
  }

  function isPairObstructed(a, b) {
    var ax = a.position.x;
    var ay = a.position.y;
    var bx = b.position.x;
    var by = b.position.y;
    var abx = bx - ax;
    var aby = by - ay;
    var abLenSq = abx * abx + aby * aby;
    if (abLenSq < 1e-6) return false;
    var r = a.circleRadius;

    for (var k = 0; k < balls.length; k++) {
      var c = balls[k];
      if (c === a || c === b || c.mergedFlag) continue;
      var acx = c.position.x - ax;
      var acy = c.position.y - ay;
      var t = (acx * abx + acy * aby) / abLenSq;
      if (t <= 0 || t >= 1) continue;
      var projX = ax + abx * t;
      var projY = ay + aby * t;
      var perpDist = Math.hypot(c.position.x - projX, c.position.y - projY);
      if (perpDist < c.circleRadius + r * 0.65) return true;
    }
    return false;
  }

  function findNearSameStagePair() {
    var best = null;
    for (var i = 0; i < balls.length; i++) {
      var a = balls[i];
      if (a.mergedFlag || a.isMoss) continue;
      for (var j = i + 1; j < balls.length; j++) {
        var b = balls[j];
        if (b.mergedFlag || b.isMoss || a.stage !== b.stage) continue;
        var dist = Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y);
        var gap = dist - (a.circleRadius + b.circleRadius);
        if (gap <= 32 && !isPairObstructed(a, b)) {
          if (!best || a.stage > best.stage || (a.stage === best.stage && gap < best.gap)) {
            best = {
              stage: a.stage,
              gap: gap,
              r: a.circleRadius,
              ax: a.position.x,
              ay: a.position.y,
              bx: b.position.x,
              by: b.position.y
            };
          }
        }
      }
    }
    return best;
  }

  /**
   * 試合結果確定＆ゲームオーバー終幕（v3.0：盤面全玉が大きく1回ぷるん 0.6s → リザルト）
   * - カーテンコールは廃止し、終幕演出へ統合
   * - 再戦ボタンは終幕中も即押せる
   */
  function enterEndingJelly() {
    phase = "ending_jelly";
    endingPhaseTimer = Kaeru.RULES.ENDING_JELLY_SEC;
    for (var i = 0; i < balls.length; i++) {
      if (balls[i].jelly) {
        Kaeru.Jelly.triggerPopBounce(balls[i].jelly, 0.26);
        Kaeru.Jelly.triggerSquash(balls[i].jelly, -Math.PI * 0.5, 0.20);
      }
    }
    Kaeru.Effects.triggerBowlShake(0.28);
    Kaeru.JiuAnim.onEndingSigh();
    Kaeru.Audio.playFinishChime();
    syncBgmMood(0);
  }

  function safeRecordMatchResult(dateKey, sc, maxSt, survivedBalls) {
    try {
      return Kaeru.Storage.recordMatchResult(dateKey, sc, maxSt, survivedBalls);
    } catch (e) {
      return {
        prevBestScore: 0,
        bestScore: Math.max(0, Math.round(sc || 0)),
        prevBestBalls: 0,
        bestBalls: Math.max(0, Math.floor(survivedBalls || 0)),
        bestStage: maxSt || 1,
        isNewRecord: false,
        isNewBestBalls: false,
        todayRunNumber: 1
      };
    }
  }

  function cancelPendingBenchmarkJob() {
    if (benchmarkTimer) {
      clearTimeout(benchmarkTimer);
      benchmarkTimer = null;
    }
    if (benchmarkJob && typeof benchmarkJob.dispose === "function") {
      try { benchmarkJob.dispose(); } catch (e) {}
    }
    benchmarkJob = null;
    benchmarkComputing = false;
  }

  function updateResultBenchmarkUI(stats) {
    if (resultBenchmarkEl) {
      if (dailyBenchmark && typeof dailyBenchmark.score === "number") {
        resultBenchmarkEl.textContent =
          "今日の目安: " +
          dailyBenchmark.score.toLocaleString() +
          "点 / " +
          (dailyBenchmark.balls || 0) +
          "球";
      } else if (benchmarkComputing) {
        resultBenchmarkEl.textContent = "今日の目安: 計算中...";
      } else {
        resultBenchmarkEl.textContent = "今日の目安: ---";
      }
    }

    if (!closenessMsgEl) return;
    closenessMsgEl.classList.remove("is-record");
    var survived = spawnedCount;
    if (stats.isNewBestBalls && stats.prevBestBalls > 0) {
      closenessMsgEl.classList.add("is-record");
      closenessMsgEl.textContent = "ベスト更新！ +" + (survived - stats.prevBestBalls) + "球（" + survived + "球）";
    } else if (stats.isNewRecord && stats.prevBestScore > 0) {
      closenessMsgEl.classList.add("is-record");
      closenessMsgEl.textContent = "スコアベスト更新！ +" + (score - stats.prevBestScore).toLocaleString() + "点";
    } else if (stats.prevBestBalls > 0 && survived < stats.prevBestBalls) {
      closenessMsgEl.textContent = "ベストまであと" + (stats.prevBestBalls - survived) + "球！";
    } else if (stats.prevBestBalls > 0 && survived === stats.prevBestBalls) {
      closenessMsgEl.classList.add("is-record");
      closenessMsgEl.textContent = "自己ベストタイ（" + survived + "球）！";
    } else if (dailyBenchmark && typeof dailyBenchmark.score === "number") {
      if (survived >= (dailyBenchmark.balls || 0) && score >= dailyBenchmark.score) {
        closenessMsgEl.classList.add("is-record");
        closenessMsgEl.textContent = "今日の目安（" + dailyBenchmark.balls + "球）クリア！";
      } else if ((dailyBenchmark.balls || 0) > survived) {
        closenessMsgEl.textContent = "今日の目安まであと" + (dailyBenchmark.balls - survived) + "球！";
      } else {
        closenessMsgEl.textContent = "ベスト記録！" + survived + "球";
      }
    } else if (benchmarkComputing) {
      closenessMsgEl.textContent = "ベスト記録！" + survived + "球（目安を計算中…）";
    } else {
      closenessMsgEl.textContent = "ベスト記録！" + survived + "球";
    }
  }

  function startAsyncDailyBenchmark(expectedMatchId, dateKey, stats) {
    cancelPendingBenchmarkJob();
    benchmarkError = null;
    benchmarkComputing = true;
    updateResultBenchmarkUI(stats);

    benchmarkTimer = setTimeout(function runSlice() {
      benchmarkTimer = null;
      if (matchId !== expectedMatchId || phase !== "result") {
        cancelPendingBenchmarkJob();
        return;
      }
      try {
        if (
          Kaeru.InitialBoard.computeDailyBenchmarkScore !== Kaeru.InitialBoard._defaultComputeDailyBenchmarkScore
        ) {
          var customVal = Kaeru.InitialBoard.computeDailyBenchmarkScore(Matter, bowl, dateKey);
          if (customVal && typeof customVal === "object" && typeof customVal.score === "number") {
            dailyBenchmark = {
              score: Math.round(customVal.score),
              balls: Math.max(0, Math.floor(customVal.balls || 0))
            };
          } else if (typeof customVal === "number" && isFinite(customVal)) {
            dailyBenchmark = { score: Math.round(customVal), balls: 0 };
          } else {
            dailyBenchmark = null;
          }
          benchmarkComputing = false;
          updateResultBenchmarkUI(stats);
          return;
        }

        if (!benchmarkJob) {
          benchmarkJob = Kaeru.InitialBoard.createDailyBenchmarkJob(Matter, dateKey, {
            ruleVersion: Kaeru.RULES.RULE_VERSION
          });
        }
        var finished = benchmarkJob.stepChunk(320);
        if (finished || benchmarkJob.done) {
          dailyBenchmark = { score: benchmarkJob.score, balls: benchmarkJob.balls || 0 };
          benchmarkJob = null;
          benchmarkComputing = false;
          updateResultBenchmarkUI(stats);
        } else {
          benchmarkTimer = setTimeout(runSlice, 0);
        }
      } catch (err) {
        benchmarkError = err ? String(err.message || err) : "benchmark_error";
        cancelPendingBenchmarkJob();
        updateResultBenchmarkUI(stats);
      }
    }, 0);
  }

  function finalizeMatch() {
    if (matchFinalized) return;
    matchFinalized = true;
    cancelActivePointer();
    rainBtnPointerId = null;
    rainBtnTriggeredByPointer = false;
    collisionMergeCandidates.length = 0;
    for (var mh = 0; mh < mergeHolds.length; mh++) {
      if (mergeHolds[mh].bodyA) mergeHolds[mh].bodyA.inMergeHold = false;
      if (mergeHolds[mh].bodyB) mergeHolds[mh].bodyB.inMergeHold = false;
    }
    mergeHolds.length = 0;
    // 慈雨の水中抵抗復元・水位表示・ループ音を終了し、慈雨ボタンを無効化（共通の試合確定処理）
    Kaeru.MatchCore.restoreRainFrictionAir(balls, staticWalls);
    if (rainState) rainState.active = false;
    rainState = null;
    activeRainLogEntry = null;
    Kaeru.Effects.stopRainSequence();
    Kaeru.Audio.stopRainLoop();
    Kaeru.Effects.clearPresentationQueue();
    syncDisplayedScore();
    Kaeru.Effects.cancelPendingMerges();
    windup.active = false;
    windup.timer = 0;
    windup.progress = 0;
    windup.stage = null;
    Kaeru.JiuAnim.setWindup(false, 0);

    finalMatchStats = safeRecordMatchResult(dailyData.dateKey, score, maxStageReached, spawnedCount);
    triggerRankingSubmission(matchId, dailyData.dateKey, score);

    if (capturedFrameRank < SNAPSHOT_RANK.normal) {
      requestSnapshot("normal", "今日のビオトープ");
      try {
        render(performance.now() / 1000);
        captureCanvasFrameAfterRender();
      } catch (e) {}
    }

    if (quickRetryBtn) quickRetryBtn.classList.remove("hidden");
    scheduleFinalShareCardBuild(matchId);

    enterEndingJelly();
    updateHUD();
  }

  var RESULT_JIU_TONE_CLASSES = ["tone-cheer", "tone-warm", "tone-relief"];

  if (resultJiuImgEl) {
    resultJiuImgEl.onerror = function () {
      var manifest = Kaeru.JIU_PORTRAIT_MANIFEST;
      var defSlot = (manifest && manifest.defaultSlot) || "smile";
      var defaultSrc =
        (manifest && manifest.slots && manifest.slots[defSlot] && manifest.slots[defSlot].src) ||
        "assets/jiu.jpg";
      if (resultJiuImgEl.dataset && resultJiuImgEl.dataset.fallbackApplied === "1") return;
      if (resultJiuImgEl.dataset) resultJiuImgEl.dataset.fallbackApplied = "1";
      if (resultJiuImgEl.src !== defaultSrc) {
        resultJiuImgEl.src = defaultSrc;
      }
    };
  }

  function updateResultJiuStrip(resultExpr, isBestUpdated) {
    if (!resultJiuStripEl && !resultJiuImgEl && !resultJiuMsgEl) return;
    var expr = resultExpr || "smile";
    var lines = Kaeru.JIU_RESULT_LINES || {};
    var lineEntry;
    if (expr === "cheer") {
      lineEntry = isBestUpdated
        ? (lines.cheer_record || { tone: "tone-cheer", text: "しんきろく、すごーいっ！" })
        : (lines.cheer_chorus || { tone: "tone-cheer", text: "だいがっしょう、たのしかったね♪" });
    } else if (expr === "relief") {
      lineEntry = lines.relief || { tone: "tone-relief", text: "ゆっくりでだいじょうぶ、もういっかい♪" };
    } else {
      lineEntry = lines.smile || { tone: "tone-warm", text: "いっぱいあそんだね！またやろっ♪" };
    }

    var slotId =
      Kaeru.Jiu && typeof Kaeru.Jiu.resolveSlot === "function"
        ? Kaeru.Jiu.resolveSlot(expr)
        : expr === "cheer"
        ? "excited"
        : expr === "relief"
        ? "relief"
        : "smile";
    var portraitSrc =
      Kaeru.Jiu && typeof Kaeru.Jiu.getPortraitSrc === "function"
        ? Kaeru.Jiu.getPortraitSrc(expr)
        : "assets/jiu.jpg";

    if (resultJiuStripEl) {
      for (var i = 0; i < RESULT_JIU_TONE_CLASSES.length; i++) {
        resultJiuStripEl.classList.remove(RESULT_JIU_TONE_CLASSES[i]);
      }
      if (lineEntry.tone) {
        resultJiuStripEl.classList.add(lineEntry.tone);
      }
      if (resultJiuStripEl.dataset) {
        resultJiuStripEl.dataset.expression = expr;
        resultJiuStripEl.dataset.slot = slotId;
      }
      if (typeof resultJiuStripEl.setAttribute === "function") {
        resultJiuStripEl.setAttribute("data-expression", expr);
        resultJiuStripEl.setAttribute("data-slot", slotId);
      }
    }
    if (resultJiuImgEl) {
      if (resultJiuImgEl.dataset) resultJiuImgEl.dataset.fallbackApplied = "";
      resultJiuImgEl.src = portraitSrc;
    }
    if (resultJiuMsgEl) {
      resultJiuMsgEl.textContent = lineEntry.text || "";
    }
  }

  var SHARE_PLACEHOLDER_SRC = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  function settlePreviewShellHeight() {
    if (!phoneShell) {
      updateViewportScale();
      return;
    }
    if (phoneShell.classList) {
      phoneShell.classList.add("no-height-transition");
    }
    if (phoneShell.style) {
      phoneShell.style.transition = "none";
    }
    // トランジションを即時終了させ、切替先レイアウトの確定後 clientHeight で倍率を再計算する
    void phoneShell.offsetHeight;
    if (typeof global.getComputedStyle === "function") {
      try { void global.getComputedStyle(phoneShell).height; } catch (e) {}
    }
    updateViewportScale();
    if (phoneShell.style) {
      phoneShell.style.transition = "";
    }
    if (phoneShell.classList) {
      phoneShell.classList.remove("no-height-transition");
    }
  }

  function showResultModal() {
    phase = "result";
    Kaeru.Effects.setNearPairGlow(null);
    if (quickRetryBtn) quickRetryBtn.classList.add("hidden");
    var layoutChanged = !!(preferredLayoutH && H !== preferredLayoutH);
    if (phoneShell && phoneShell.classList) {
      phoneShell.classList.add("no-height-transition");
    }
    if (phoneShell && phoneShell.style) {
      phoneShell.style.transition = "none";
    }
    if (layoutChanged) {
      computeLayout(preferredLayoutH);
    } else if (phoneShell && phoneShell.classList) {
      phoneShell.classList.toggle("compact-preview", H < 600);
    }
    settlePreviewShellHeight();
    if (layoutChanged) {
      try { render(performance.now() / 1000); } catch (e) {}
    }

    var stats = finalMatchStats || safeRecordMatchResult(dailyData.dateKey, score, maxStageReached, spawnedCount);
    finalMatchStats = stats;

    var isBestUpdated = !!((stats.isNewRecord && stats.prevBestScore > 0) || (stats.isNewBestBalls && stats.prevBestBalls > 0));
    var resultExpr = Kaeru.JiuAnim.onResult({
      isNewRecord: isBestUpdated,
      grandChorusCount: grandChorusCount,
      spawnedCount: spawnedCount,
      score: score,
      maxStageReached: maxStageReached
    });
    updateResultJiuStrip(resultExpr, isBestUpdated);
    currentResultExpr = resultExpr || "smile";
    syncBgmMood(0);
    var resultVoiceId =
      currentResultExpr === "cheer"
        ? (isBestUpdated ? "result_record" : "result_chorus")
        : currentResultExpr === "relief"
        ? "result_relief"
        : "result_smile";
    var resultMatchId = matchId;
    if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.playResult === "function") {
      Kaeru.JiuVoice.playResult(resultVoiceId, {
        isStillShowing: function () {
          return phase === "result" && matchId === resultMatchId;
        }
      });
    } else if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.play === "function") {
      Kaeru.JiuVoice.play(resultVoiceId);
    }

    dailyRunBadgeEl.textContent = "今日 " + stats.todayRunNumber + "回目";
    resultReasonEl.textContent = finishReason || "鉢がいっぱいになったよ！";

    paradeRowEl.innerHTML = "";
    var delayIdx = 0;
    for (var s = 1; s <= 7; s++) {
      if (!matchFirstSeen[s] && s !== 1) continue;
      var item = document.createElement("div");
      item.className = "parade-item";
      item.style.animationDelay = (delayIdx * 55) + "ms";
      delayIdx++;

      var drawable = Kaeru.Sprites.getCreatureDrawable(s);
      if (typeof HTMLImageElement !== "undefined" && drawable instanceof HTMLImageElement) {
        var im = document.createElement("img");
        im.width = 32;
        im.height = 32;
        im.decoding = "async";
        im.src = drawable.src;
        im.alt = Kaeru.STAGES[s].shortName;
        item.appendChild(im);
      } else if (drawable) {
        var mc = document.createElement("canvas");
        mc.width = 48;
        mc.height = 48;
        try { mc.getContext("2d").drawImage(drawable, 0, 0, 48, 48); } catch (e) {}
        item.appendChild(mc);
      }
      paradeRowEl.appendChild(item);
    }

    if (maxStageReached < 7) {
      var nextBox = document.createElement("div");
      nextBox.className = "parade-item";
      nextBox.style.animationDelay = (delayIdx * 55) + "ms";
      var q = document.createElement("div");
      q.className = "parade-next-silhouette";
      q.textContent = "?";
      q.title = "次は " + Kaeru.STAGES[maxStageReached + 1].name;
      nextBox.appendChild(q);
      paradeRowEl.appendChild(nextBox);
    }

    heroFrogBoxEl.innerHTML = "";
    var heroDraw = Kaeru.Sprites.getCreatureDrawable(maxStageReached);
    if (typeof HTMLImageElement !== "undefined" && heroDraw instanceof HTMLImageElement) {
      var him = document.createElement("img");
      him.width = 72;
      him.height = 72;
      him.decoding = "async";
      him.src = heroDraw.src;
      him.alt = Kaeru.STAGES[maxStageReached].name;
      heroFrogBoxEl.appendChild(him);
    } else if (heroDraw) {
      var hc = document.createElement("canvas");
      hc.width = 72;
      hc.height = 72;
      try { hc.getContext("2d").drawImage(heroDraw, 0, 0, 72, 72); } catch (e) {}
      heroFrogBoxEl.appendChild(hc);
    }
    heroSpeciesEl.textContent = Kaeru.STAGES[maxStageReached].name;
    resultScoreEl.textContent = score.toLocaleString();
    resultBestEl.textContent = "自己ベスト: " + stats.bestScore.toLocaleString() + "点 / " + stats.bestBalls + "球";
    if (resultBallsEl) resultBallsEl.textContent = spawnedCount + "球";
    if (resultTimeEl) resultTimeEl.textContent = formatPlayTime(elapsedMatchMs / 1000);
    if (resultChorusCountEl) resultChorusCountEl.textContent = grandChorusCount + "回";

    if (sharePreviewImg) {
      sharePreviewImg.src = shareSnapshot.dataUrl || SHARE_PLACEHOLDER_SRC;
    }
    shareCaptionEl.textContent = shareSnapshot.caption;
    shareFeedbackEl.textContent = "";

    soundNudgeEl.classList.toggle("hidden", Kaeru.Audio.isAudible());
    updateResultNameUI(false);
    if (resultRankingStatusEl) {
      resultRankingStatusEl.textContent = rankingSubmitText || "";
    }
    updateResultBenchmarkUI(stats);

    // 目安とシェア画像生成を独立した非同期・失敗隔離処理として走らせる
    var curMatchId = matchId;
    if (dailyBenchmark === null) {
      try {
        var cachedBench = Kaeru.Storage.getDailyBenchmark(dailyData.dateKey, Kaeru.RULES.RULE_VERSION);
        if (cachedBench !== null) {
          dailyBenchmark = cachedBench;
          updateResultBenchmarkUI(stats);
        } else {
          startAsyncDailyBenchmark(curMatchId, dailyData.dateKey, stats);
        }
      } catch (e) {
        startAsyncDailyBenchmark(curMatchId, dailyData.dateKey, stats);
      }
    }

    resultOverlay.classList.remove("hidden");

    if (!shareSnapshot.dataUrl || shareSnapshot.score !== score || shareSnapshot.maxStage !== maxStageReached) {
      scheduleFinalShareCardBuild(curMatchId);
    }
  }

  /**
   * 初期盤面11個の物理ボディ確定（開幕1.5秒演出の完了時に事前計算配置へ収める SPEC_V2 §6）
   */
  function commitInitialBoardBodies() {
    if (!initialBoardInfo || !initialBoardInfo.balls) return;
    for (var i = 0; i < initialBoardInfo.balls.length; i++) {
      var spec = initialBoardInfo.balls[i];
      var b = spawnBallBody(spec.stage, spec.x, spec.y, false, 0, 0, {
        landed: true,
        isGuided: false,
        angle: spec.angle || 0
      });
      // 収まった余韻の小さなぷるん
      Kaeru.Jelly.triggerSquash(b.jelly, Math.PI * 0.5, 0.10);
    }
    openingVisualBalls = [];
  }

  // ===== v3.9 プレイヤー名・トップ画面・全員ランキング制御 =====
  function getStoredPlayerName() {
    try {
      if (Kaeru.Ranking && typeof Kaeru.Ranking.getPlayerName === "function") {
        return Kaeru.Ranking.getPlayerName();
      }
      var ls = global.localStorage;
      if (ls) {
        var raw = ls.getItem("kaerudama_player_name");
        return typeof raw === "string" ? raw.trim().slice(0, 24) : "";
      }
    } catch (e) {}
    return "";
  }

  function savePlayerName(raw, sourceEl) {
    var cleaned = "";
    try {
      if (Kaeru.Ranking && typeof Kaeru.Ranking.setPlayerName === "function") {
        cleaned = Kaeru.Ranking.setPlayerName(raw);
      } else {
        cleaned = typeof raw === "string" ? raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24) : "";
        if (global.localStorage) {
          if (cleaned) global.localStorage.setItem("kaerudama_player_name", cleaned);
          else global.localStorage.removeItem("kaerudama_player_name");
        }
      }
    } catch (e) {}
    syncNameInputs(cleaned, sourceEl);
    return cleaned;
  }

  function syncNameInputs(name, sourceEl) {
    var val = typeof name === "string" ? name : "";
    if (titleNameInput && sourceEl !== titleNameInput) {
      titleNameInput.value = val;
    }
    if (resultNameInput && sourceEl !== resultNameInput) {
      resultNameInput.value = val;
    }
  }

  function updateResultNameUI(forceEdit) {
    var name = getStoredPlayerName();
    var hasValidName = !!(name && name !== "ゲスト");
    if (!forceEdit && hasValidName) {
      if (resultNameSavedWrap) resultNameSavedWrap.classList.remove("hidden");
      if (resultNameInputWrap) resultNameInputWrap.classList.add("hidden");
      if (resultNameDisplayEl) resultNameDisplayEl.textContent = "なまえ: " + name;
    } else {
      if (resultNameSavedWrap) resultNameSavedWrap.classList.add("hidden");
      if (resultNameInputWrap) resultNameInputWrap.classList.remove("hidden");
      if (resultNameInput) resultNameInput.value = name;
    }
  }

  function updateTitleScreenUI() {
    if (titleSeedLabelEl && dailyData) {
      titleSeedLabelEl.textContent = "SEED: " + dailyData.dateKey + " #" + dailyData.seedHex;
    }
    if (titleBestScoreEl) {
      var st = null;
      try {
        st = Kaeru.Storage.getState();
      } catch (e) {}
      if (st && st.bestScore > 0) {
        var dateSuffix = st.bestScoreDate ? "（" + st.bestScoreDate + "）" : "";
        titleBestScoreEl.textContent = "自己ベスト: " + st.bestScore.toLocaleString() + "点" + dateSuffix;
      } else {
        titleBestScoreEl.textContent = "自己ベスト: まだ記録なし";
      }
    }
    syncNameInputs(getStoredPlayerName(), null);
  }

  function triggerRankingSubmission(expectedMatchId, dateKey, matchScore) {
    rankingSubmitText = "";
    if (resultRankingStatusEl) resultRankingStatusEl.textContent = "";
    lastRankingSubmitPromise = null;
    try {
      if (!Kaeru.Ranking || typeof Kaeru.Ranking.submitScore !== "function") {
        lastRankingSubmitPromise = Promise.resolve({ daily: false, alltime: false });
        return;
      }
      var playerName = getStoredPlayerName();
      if (typeof Kaeru.Ranking.isValidSubmitName === "function" && !Kaeru.Ranking.isValidSubmitName(playerName)) {
        lastRankingSubmitPromise = Promise.resolve({ daily: false, alltime: false });
        return;
      }
      var dailyCat =
        typeof Kaeru.Ranking.makeDailyCategory === "function"
          ? Kaeru.Ranking.makeDailyCategory(dateKey)
          : null;
      var pDaily = dailyCat
        ? Kaeru.Ranking.submitScore({
            category: dailyCat,
            value: matchScore,
            name: playerName,
            dateKey: dateKey
          }).catch(function () { return false; })
        : Promise.resolve(false);
      var pAlltime = Kaeru.Ranking.submitScore({
        category: "alltime",
        value: matchScore,
        name: playerName,
        dateKey: dateKey
      }).catch(function () { return false; });

      lastRankingSubmitPromise = Promise.all([pDaily, pAlltime]).then(function (res) {
        if (matchId !== expectedMatchId) return { daily: false, alltime: false };
        var dailyOk = !!(res && res[0]);
        var alltimeOk = !!(res && res[1]);
        rankingSubmitText = dailyOk || alltimeOk ? "ランキングに登録したよ" : "";
        if (resultRankingStatusEl) {
          resultRankingStatusEl.textContent = rankingSubmitText;
        }
        return { daily: dailyOk, alltime: alltimeOk };
      }).catch(function () {
        return { daily: false, alltime: false };
      });
    } catch (e) {
      lastRankingSubmitPromise = Promise.resolve({ daily: false, alltime: false });
    }
  }

  function clearRankingList() {
    if (!rankingListEl) return;
    rankingListEl.innerHTML = "";
    if (rankingListEl.children && rankingListEl.children.length > 0 && typeof rankingListEl.removeChild === "function") {
      while (rankingListEl.firstChild) {
        rankingListEl.removeChild(rankingListEl.firstChild);
      }
    }
  }

  function setRankingStatus(state, msg, showRetry) {
    if (!rankingStatusEl) return;
    if (typeof rankingStatusEl.setAttribute === "function") {
      rankingStatusEl.setAttribute("data-state", state);
    }
    if (rankingStatusEl.dataset) {
      rankingStatusEl.dataset.state = state;
    }
    if (state === "ready") {
      rankingStatusEl.classList.add("hidden");
    } else {
      rankingStatusEl.classList.remove("hidden");
    }
    if (rankingStatusMsgEl) {
      rankingStatusMsgEl.textContent = msg || "";
    }
    if (rankingRetryBtn) {
      if (showRetry) rankingRetryBtn.classList.remove("hidden");
      else rankingRetryBtn.classList.add("hidden");
    }
  }

  function renderRankingRows(entries, tab) {
    if (!rankingListEl) return;
    clearRankingList();
    var myClientId = "";
    try {
      if (Kaeru.Ranking && typeof Kaeru.Ranking.getClientId === "function") {
        myClientId = Kaeru.Ranking.getClientId();
      }
    } catch (e) {}

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var li = document.createElement("li");
      li.className = "ranking-row";
      if (li.classList) {
        li.classList.add("ranking-row");
        if (i < 3) li.classList.add("rank-top3");
      }
      var isSelf = !!(myClientId && entry.clientId && entry.clientId === myClientId);
      if (isSelf) {
        if (li.classList) li.classList.add("is-self");
        if (typeof li.setAttribute === "function") li.setAttribute("data-self", "1");
      }
      if (typeof li.setAttribute === "function") {
        li.setAttribute("data-rank", String(i + 1));
      }

      var rankSpan = document.createElement("span");
      rankSpan.className = "ranking-rank";
      rankSpan.textContent = (i + 1) + "位";

      var nameCol = document.createElement("div");
      nameCol.className = "ranking-name-col";
      var nameSpan = document.createElement("span");
      nameSpan.className = "ranking-name";
      nameSpan.textContent = entry.name || "";
      nameCol.appendChild(nameSpan);

      if (tab === "alltime" && entry.dateKey) {
        var dateSpan = document.createElement("span");
        dateSpan.className = "ranking-date";
        dateSpan.textContent = entry.dateKey;
        nameCol.appendChild(dateSpan);
      }

      var scoreSpan = document.createElement("span");
      scoreSpan.className = "ranking-score";
      scoreSpan.textContent = Number(entry.value || 0).toLocaleString() + "点";

      li.appendChild(rankSpan);
      li.appendChild(nameCol);
      li.appendChild(scoreSpan);
      rankingListEl.appendChild(li);
    }
  }

  function loadRankingTab(tab) {
    var seq = ++rankingFetchSeq;
    var activeTab = tab === "alltime" ? "alltime" : "daily";
    var dateKey =
      typeof Kaeru.getTodayKey === "function"
        ? Kaeru.getTodayKey()
        : (dailyData && dailyData.dateKey ? dailyData.dateKey : "");
    var category =
      activeTab === "alltime"
        ? "alltime"
        : (Kaeru.Ranking && typeof Kaeru.Ranking.makeDailyCategory === "function"
            ? Kaeru.Ranking.makeDailyCategory(dateKey)
            : "daily_" + dateKey.replace(/-/g, ""));

    if (rankingSubLabelEl) {
      rankingSubLabelEl.textContent = activeTab === "alltime" ? "通算ベスト トップ10" : dateKey + " のトップ10";
    }
    clearRankingList();
    setRankingStatus("loading", "読み込み中...", false);

    try {
      if (!Kaeru.Ranking || typeof Kaeru.Ranking.fetchTop !== "function") {
        setRankingStatus("error", "つながらなかったみたい。また後で見てね", true);
        lastRankingFetchPromise = Promise.resolve(null);
        return lastRankingFetchPromise;
      }
      lastRankingFetchPromise = Kaeru.Ranking.fetchTop(category).then(function (entries) {
        if (seq !== rankingFetchSeq) return entries;
        if (entries === null) {
          clearRankingList();
          setRankingStatus("error", "つながらなかったみたい。また後で見てね", true);
          return null;
        }
        if (entries.length === 0) {
          clearRankingList();
          setRankingStatus("empty", "まだ記録がありません", false);
          return [];
        }
        setRankingStatus("ready", "", false);
        renderRankingRows(entries, activeTab);
        return entries;
      }).catch(function () {
        if (seq !== rankingFetchSeq) return null;
        clearRankingList();
        setRankingStatus("error", "つながらなかったみたい。また後で見てね", true);
        return null;
      });
      return lastRankingFetchPromise;
    } catch (e) {
      clearRankingList();
      setRankingStatus("error", "つながらなかったみたい。また後で見てね", true);
      lastRankingFetchPromise = Promise.resolve(null);
      return lastRankingFetchPromise;
    }
  }

  function switchRankingTab(tab) {
    rankingActiveTab = tab === "alltime" ? "alltime" : "daily";
    if (rankTabDaily) {
      rankTabDaily.classList.toggle("active", rankingActiveTab === "daily");
      if (typeof rankTabDaily.setAttribute === "function") {
        rankTabDaily.setAttribute("aria-selected", rankingActiveTab === "daily" ? "true" : "false");
      }
    }
    if (rankTabAlltime) {
      rankTabAlltime.classList.toggle("active", rankingActiveTab === "alltime");
      if (typeof rankTabAlltime.setAttribute === "function") {
        rankTabAlltime.setAttribute("aria-selected", rankingActiveTab === "alltime" ? "true" : "false");
      }
    }
    return loadRankingTab(rankingActiveTab);
  }

  function openRankingOverlay(returnTo) {
    rankingReturnTo = returnTo === "result" ? "result" : "title";
    if (rankingOverlay) rankingOverlay.classList.remove("hidden");
    return switchRankingTab("daily");
  }

  function closeRankingOverlay() {
    rankingFetchSeq++;
    if (rankingOverlay) rankingOverlay.classList.add("hidden");
    if (rankingReturnTo === "result") {
      if (resultOverlay) resultOverlay.classList.remove("hidden");
    } else {
      if (titleOverlay) titleOverlay.classList.remove("hidden");
      updateTitleScreenUI();
    }
  }

  function enterTitleScreen(customDateKey) {
    matchId++;
    cancelActivePointer();
    cancelPendingBenchmarkJob();
    benchmarkError = null;
    keyLeft = false;
    keyRight = false;
    keyDown = false;

    if (discoveryTimer) { clearTimeout(discoveryTimer); discoveryTimer = null; }
    if (bannerChorusTimer) { clearTimeout(bannerChorusTimer); bannerChorusTimer = null; }
    if (shareEncodeTimer) { clearTimeout(shareEncodeTimer); shareEncodeTimer = null; }

    if (resultOverlay) resultOverlay.classList.add("hidden");
    if (rankingOverlay) rankingOverlay.classList.add("hidden");
    if (quickRetryBtn) quickRetryBtn.classList.add("hidden");
    if (guideHintEl) guideHintEl.classList.add("hidden");
    if (discoveryBannerEl) discoveryBannerEl.classList.remove("visible");
    if (chorusBannerEl) {
      chorusBannerEl.classList.remove("visible");
      chorusBannerEl.classList.remove("is-lifetime-new");
    }

    Kaeru.Effects.reset();
    Kaeru.Audio.stopRainLoop();
    if (Kaeru.Jiu && typeof Kaeru.Jiu.resetForMatch === "function") {
      Kaeru.Jiu.resetForMatch(jiuSpeechEl);
    } else {
      Kaeru.Jiu.reset(jiuSpeechEl);
    }

    if (engine) {
      World.clear(engine.world, false);
      Engine.clear(engine);
    }
    engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    balls = [];
    staticWalls = [];
    collisionMergeCandidates = [];
    mergeHolds = [];
    chainState = { groups: {}, nextGroupId: 1 };
    lastChainCount = 0;
    mergeLog = [];
    guidanceLog = [];
    pairSquashHistory = {};
    physicsStepCount = 0;
    physicsHealth = {
      abnormalVelocityCount: 0,
      tunnelCount: 0,
      topEscapeCount: 0,
      tripleSquashPairCount: 0
    };
    rebuildWalls();
    setupPhysicsCollisions();

    dailyData = Kaeru.createDailyRunData(customDateKey);
    initialBoardInfo = Kaeru.InitialBoard.generate(Matter, bowl, dailyData);
    try {
      dailyBenchmark = Kaeru.Storage.getDailyBenchmark(dailyData.dateKey, Kaeru.RULES.RULE_VERSION);
    } catch (e) {
      dailyBenchmark = null;
    }
    seedLabelEl.textContent = "SEED: " + dailyData.dateKey + " #" + dailyData.seedHex;

    openingTimer = 0;
    openingVisualBalls = initialBoardInfo.balls.map(function (b, idx) {
      return {
        stage: b.stage,
        targetX: b.x,
        targetY: b.y,
        startY: bowl.y0 - 40 - idx * 14,
        delay: idx * 0.032,
        angle: b.angle || 0,
        jelly: Kaeru.Jelly.createState(b.stage, false),
        bounced: true
      };
    });

    spawnedCount = 0;
    lifeState = Kaeru.MatchCore.createLifeSpillState();
    squallState = Kaeru.MatchCore.createSquallState(dailyData.dateKey);
    windup = { active: false, timer: 0, progress: 0, stage: null, spawnX: dailyData.getSpawnX(0) };
    guidedBall = null;
    score = 0;
    displayedScore = 0;
    elapsedMatchMs = 0;
    prevWallMs = null;
    lastFrameMs = null;
    accumMs = 0;
    simTime = 0;
    playClockSec = 0;
    maxStageReached = 1;
    matchFirstSeen = { 1: true };
    seenCountInMatch = { 1: 1 };
    matchFinalized = false;
    finalMatchStats = null;
    rankingSubmitText = "";
    lastRankingSubmitPromise = null;

    phase = "title";
    updateTitleScreenUI();
    if (titleOverlay) titleOverlay.classList.remove("hidden");

    buildEvoBar();
    updateHUD();
    updateViewportScale();
  }

  function startNewMatch(withWipe, customDateKey, waveBagsOverride) {
    matchId++;
    cancelActivePointer();
    cancelPendingBenchmarkJob();
    benchmarkError = null;
    rankingSubmitText = "";
    lastRankingSubmitPromise = null;
    if (resultRankingStatusEl) resultRankingStatusEl.textContent = "";
    rainBtnPointerId = null;
    rainBtnDownTime = 0;
    rainBtnTriggeredByPointer = false;
    keyLeft = false;
    keyRight = false;
    keyDown = false;

    if (discoveryTimer) { clearTimeout(discoveryTimer); discoveryTimer = null; }
    if (bannerChorusTimer) { clearTimeout(bannerChorusTimer); bannerChorusTimer = null; }
    if (shareEncodeTimer) { clearTimeout(shareEncodeTimer); shareEncodeTimer = null; }

    if (preferredLayoutH && H !== preferredLayoutH) {
      computeLayout(preferredLayoutH);
    }

    if (withWipe && waterWipe) {
      waterWipe.classList.remove("active");
      void waterWipe.offsetWidth;
      waterWipe.classList.add("active");
    }

    if (titleOverlay) titleOverlay.classList.add("hidden");
    if (rankingOverlay) rankingOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    if (quickRetryBtn) quickRetryBtn.classList.add("hidden");
    discoveryBannerEl.classList.remove("visible");
    chorusBannerEl.classList.remove("visible");
    chorusBannerEl.classList.remove("is-lifetime-new");

    Kaeru.Effects.reset();
    Kaeru.Audio.stopRainLoop();
    if (Kaeru.Audio.resetBeatClock) Kaeru.Audio.resetBeatClock(0);
    if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.resetForMatch === "function") {
      Kaeru.JiuVoice.resetForMatch();
    } else if (Kaeru.JiuVoice && typeof Kaeru.JiuVoice.stop === "function") {
      Kaeru.JiuVoice.stop(true);
    }
    if (Kaeru.Bgm && typeof Kaeru.Bgm.resetForMatch === "function") Kaeru.Bgm.resetForMatch();
    currentResultExpr = "smile";
    if (Kaeru.Jiu && typeof Kaeru.Jiu.resetForMatch === "function") {
      Kaeru.Jiu.resetForMatch(jiuSpeechEl);
    } else {
      Kaeru.Jiu.reset(jiuSpeechEl);
    }

    if (engine) {
      World.clear(engine.world, false);
      Engine.clear(engine);
    }
    engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    balls = [];
    staticWalls = [];
    collisionMergeCandidates = [];
    mergeHolds = [];
    chainState = { groups: {}, nextGroupId: 1 };
    lastChainCount = 0;
    mergeLog = [];
    guidanceLog = [];
    pairSquashHistory = {};
    physicsStepCount = 0;
    physicsHealth = {
      abnormalVelocityCount: 0,
      tunnelCount: 0,
      topEscapeCount: 0,
      tripleSquashPairCount: 0
    };
    rebuildWalls();
    setupPhysicsCollisions();

    dailyData = Kaeru.createDailyRunData(customDateKey, waveBagsOverride);
    initialBoardInfo = Kaeru.InitialBoard.generate(Matter, bowl, dailyData);
    try {
      dailyBenchmark = Kaeru.Storage.getDailyBenchmark(dailyData.dateKey, Kaeru.RULES.RULE_VERSION);
    } catch (e) {
      dailyBenchmark = null;
    }
    seedLabelEl.textContent = "SEED: " + dailyData.dateKey + " #" + dailyData.seedHex;

    // 開幕演出（約1.5秒）用の11玉ビジュアルデータ（事前計算の最終配置へ収まる）
    openingTimer = 0;
    openingVisualBalls = initialBoardInfo.balls.map(function (b, idx) {
      return {
        stage: b.stage,
        targetX: b.x,
        targetY: b.y,
        startY: bowl.y0 - 40 - idx * 14,
        delay: idx * 0.032,
        angle: b.angle || 0,
        jelly: Kaeru.Jelly.createState(b.stage, false),
        bounced: false
      };
    });

    spawnedCount = 0;
    lifeState = Kaeru.MatchCore.createLifeSpillState();
    squallState = Kaeru.MatchCore.createSquallState(dailyData.dateKey);
    mossSpawnedCount = 0;
    mossReplacedCount = 0;
    mossBloomedCount = 0;
    mossWeatheredCount = 0;
    mossBloomScore = 0;
    mossLog = [];
    mossGuideShown = false;
    windup = { active: false, timer: 0, progress: 0, stage: null, spawnX: dailyData.getSpawnX(0) };
    guidedBall = null;
    guidedVxPxSec = 0;
    guidedFallElapsed = 0;
    lastSpawnedBall = null;
    lastSpawnSimTime = -999;
    lastSpawnClockSec = -999;
    lastSpawnedUsedFastDrop = false;
    spawnReadySinceClockSec = null;
    playClockSec = 0;
    afterglowSeq = null;
    afterglowBaseSimTime = null;
    afterglowUntilSimTime = 0;
    spawnLog = [];
    spillLog = [];
    finishStep = null;
    grandChorusStartedInStep = false;
    grandChorusClockRemaining = 0;
    grandChorusTargetPlayClockSec = null;
    grandChorusHoldStartClock = null;
    grandChorusHoldStartStep = null;
    grandChorusHoldLog = [];

    score = 0;
    displayedScore = 0;
    rainAttributedScore = 0;
    rainWindowScore = 0;
    elapsedMatchMs = 0;
    prevWallMs = null;
    lastFrameMs = null;
    accumMs = 0;
    simTime = 0;
    safetyCapTriggered = false;
    firstMergeDone = false;
    firstMergeAtSec = null;

    lifeLeafStates = [1, 1, 1];

    maxStageReached = 1;
    matchFirstSeen = { 1: true };
    seenCountInMatch = { 1: 1 };

    if (guideHintEl) {
      guideHintEl.textContent = "沈む間に左右へそっと導いて合体！";
      guideHintEl.classList.remove("hidden");
    }

    jiuUnlocked = false;
    jiuStock = 0;
    jiuUseCount = 0;
    jiuChargeMerges = 0;
    rainState = null;
    rainFirstBubbleEmitted = false;
    rainDepartureCount = 0;
    rainEventLog = [];
    activeRainLogEntry = null;
    lastRainLogEntry = null;
    encoreActive = false;
    grandChorusOccurred = false;
    grandChorusCount = 0;
    departureCount = 0;
    chorusMemberIds = [];

    matchFinalized = false;
    finalMatchStats = null;
    phase = "opening";
    endingPhaseTimer = 0;
    finishReason = "";
    finishCode = "";

    capturedFrameCanvas = null;
    capturedFrameRank = 0;
    capturedFrameKind = "normal";
    capturedFrameCaption = "今日のビオトープ";
    pendingSnapshotRequest = null;
    shareSnapshot = { dataUrl: null, kind: "normal", caption: "今日のビオトープ", score: 0, maxStage: 1 };

    syncBgmTempo();
    Kaeru.JiuAnim.onOpeningCue();
    Kaeru.Audio.playOpeningCue();
    syncBgmMood(0);

    buildEvoBar();
    updateHUD();
    updateViewportScale();
  }

  function getMaxBallSpeed() {
    var maxSpd = 0;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.mergedFlag) continue;
      var s = Math.hypot(b.velocity.x, b.velocity.y);
      if (s > maxSpd) maxSpd = s;
    }
    return maxSpd;
  }

  /** メインフレームループ */
  function tick(nowMs) {
    var rawWallMs = prevWallMs === null ? 0 : Math.max(0, nowMs - prevWallMs);
    prevWallMs = nowMs;

    var realDt = lastFrameMs === null ? 0 : Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    var timeScale = Kaeru.Effects.getTimeScale();
    var STEP_SEC = STEP_MS / 1000;

    // 0. トップ画面表示中（背後に今日の初期盤面を描画したまま待機、試合は開始しない）
    if (phase === "title") {
      Kaeru.JiuAnim.setSquallWarning(false);
      if (Kaeru.JiuAnim.setIdleEnabled) Kaeru.JiuAnim.setIdleEnabled(false);
      Kaeru.JiuAnim.update(realDt, nowMs);
      Kaeru.Effects.updateVisualOnly(realDt);
      render(nowMs / 1000, nowMs);
      requestAnimationFrame(tick);
      return;
    }

    // 1. 開幕演出（約1.5秒、合体無効、11玉が一斉に降ってぷるんと収まる SPEC_V2 §6）
    if (phase === "opening") {
      openingTimer += realDt;
      for (var oi = 0; oi < openingVisualBalls.length; oi++) {
        var ob = openingVisualBalls[oi];
        var localT = Math.max(0, openingTimer - ob.delay);
        var fallDur = 0.62;
        if (localT >= fallDur && !ob.bounced) {
          ob.bounced = true;
          Kaeru.Jelly.triggerSquash(ob.jelly, Math.PI * 0.5, 0.20);
        }
      }
      Kaeru.Jelly.stepAll(openingVisualBalls, realDt);
      Kaeru.JiuAnim.setSquallWarning(false);
      if (Kaeru.JiuAnim.setIdleEnabled) Kaeru.JiuAnim.setIdleEnabled(false);
      Kaeru.JiuAnim.update(realDt, nowMs);
      Kaeru.Effects.updateVisualOnly(realDt);

      if (openingTimer >= Kaeru.RULES.OPENING_DURATION_SEC - 1e-6) {
        commitInitialBoardBodies();
        phase = "playing";
        simTime = 0;
        playClockSec = 0;
        physicsStepCount = 0;
        accumMs = 0;
        lastSpawnSimTime = -999;
        lastSpawnClockSec = -999;
        afterglowSeq = null;
        syncAfterglowMirrors();
      }

      syncBgmMood(realDt);
      render(nowMs / 1000, nowMs);
      requestAnimationFrame(tick);
      return;
    }

    // 2. 遊んだ時間（初回慈雨解禁は固定物理ステップ時計 playClockSec 基準で固定ステップ内にて判定）
    if (phase === "playing") {
      elapsedMatchMs += rawWallMs;

      if (!jiuUnlocked && rawWallMs > 0) {
        // 初回解禁までのしずくゲージ割合をなめらかに更新
        var initRatio = getJiuChargeRatio();
        if (rainBtnWrap && rainBtnWrap.style) {
          rainBtnWrap.style.setProperty("--charge-deg", (initRatio * 360).toFixed(1) + "deg");
        }
        if (rainChargeFill && rainChargeFill.style) {
          rainChargeFill.style.setProperty("--charge-pct", Math.round(initRatio * 100) + "%");
        }
      }
    }

    // 蓮の葉っぱ3枚の浮沈アニメーション更新
    for (var li = 0; li < lifeLeafStates.length; li++) {
      var targetFloat = li < lifeState.lives ? 1 : 0;
      var diff = targetFloat - lifeLeafStates[li];
      if (Math.abs(diff) < 0.01) {
        lifeLeafStates[li] = targetFloat;
      } else {
        lifeLeafStates[li] += diff * Math.min(1, realDt * 6.5);
      }
    }

    // 3. 固定物理ステップ（合体・因果タグ・0.45s保護・慈雨156ステップ・出現・こぼれをすべて同一ステップ時計で進める）
    var ranPhysicsDt = 0;
    var enteredEndingThisFrame = false;

    if (timeScale > 0 && phase === "playing") {
      accumMs += Math.min(rawWallMs, 80) * timeScale;
      var maxSub = 4;
      while (accumMs + 1e-6 >= STEP_MS && maxSub-- > 0 && phase === "playing") {
        physicsStepCount++;
        simTime += STEP_SEC;
        playClockSec += STEP_SEC;
        ranPhysicsDt += STEP_SEC;
        grandChorusStartedInStep = false;

        // 初回慈雨解禁：固定物理ステップ時計 playClockSec >= 15.0 かつ初合体済み
        if (!jiuUnlocked && firstMergeDone && playClockSec >= Kaeru.RULES.JIU_UNLOCK_SEC - 1e-6) {
          jiuUnlocked = true;
          jiuStock = Kaeru.RULES.JIU_MAX_STOCK;
          jiuChargeMerges = 0;
          Kaeru.Audio.playRainUnlock();
          Kaeru.JiuAnim.onRainReady();
          if (jiuRainBtn) {
            jiuRainBtn.classList.remove("unlock-pop");
            void jiuRainBtn.offsetWidth;
            jiuRainBtn.classList.add("unlock-pop");
          }
          updateHUD();
        }

        // 大合唱割り込み明けで rainStep が既に上限到達していた場合は即時終了
        if (rainState && rainState.active && rainState.step >= rainState.totalSteps) {
          finishRainSequence();
        }

        applyRainBuoyancy();
        applyGuidedBallMotion();
        Kaeru.MatchCore.applySquallBallsMotion(Matter, engine, balls);
        Engine.update(engine, STEP_MS);
        monitorPhysicsHealth();
        Kaeru.MatchCore.enforceSideWallBounds(Matter, balls, bowl);
        applyRainPostStep();
        processCollisionMergeCandidates();

        // 1回目フル大合唱が物理ステップ内で始まった場合、そのステップの確定処理完了でサブステップループを抜ける
        // （慈雨の step 進行は大合唱中停止。このステップ分の物理更新は済んだため step++ のみ行い終了判定は大合唱明けへ保留）
        if (grandChorusStartedInStep || Kaeru.Effects.isGrandChorusActive()) {
          if (rainState && rainState.active) {
            rainState.step++;
            if (rainState.step === 123) {
              Kaeru.MatchCore.restoreRainFrictionAir(balls, staticWalls);
              rainState.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
            }
            Kaeru.Effects.syncRainStep(rainState);
          }
          accumMs = 0;
          break;
        }

        if (rainState && rainState.active) {
          rainState.step++;
          if (rainState.step === 123) {
            Kaeru.MatchCore.restoreRainFrictionAir(balls, staticWalls);
            rainState.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
          }
          if (rainState.step >= rainState.totalSteps) {
            finishRainSequence();
          } else {
            Kaeru.Effects.syncRainStep(rainState);
          }
        }

        var stepSpawnBlocker = null;
        if (phase === "playing") {
          stepSpawnBlocker = updateAutoSpawner();
        }
        if (phase === "playing") {
          updateOverflow(STEP_SEC, stepSpawnBlocker);
        }
        if (phase !== "playing") {
          enteredEndingThisFrame = true;
          accumMs = 0;
          break;
        }

        accumMs = Math.max(0, accumMs - STEP_MS);
      }
    } else {
      accumMs = 0;
      if (phase === "playing" && Kaeru.Effects.isGrandChorusActive()) {
        // フル大合唱のルール保留時間を共通定数 2.50 秒で厳密に打ち止め（描画フレーム端数を持ち込まない）
        if (grandChorusClockRemaining > 0) {
          var clockAdvance = Math.min(grandChorusClockRemaining, realDt);
          grandChorusClockRemaining -= clockAdvance;
          if (grandChorusClockRemaining <= 1e-9) {
            grandChorusClockRemaining = 0;
            if (grandChorusTargetPlayClockSec !== null) {
              playClockSec = grandChorusTargetPlayClockSec;
            }
          } else {
            playClockSec += clockAdvance;
          }
        }
      }
    }

    // 4. プルン・演出・ジウ更新
    if (phase === "playing") {
      Kaeru.Jelly.stepAll(balls, ranPhysicsDt);

      var curMatchId = matchId;
      Kaeru.Effects.update(realDt, ranPhysicsDt, balls, {
        onGrandEyeOpen: function () {
          if (matchId !== curMatchId || matchFinalized) return;
          var hero = null;
          for (var bi = 0; bi < balls.length; bi++) {
            if (balls[bi].stage === 7) { hero = balls[bi]; break; }
          }
          showChorusBanner(hero ? !!hero._grandIsLifetimeNew : false);
          Kaeru.Audio.playGrandChorusSolo();
        },
        onGrandChorusStart: function () {},
        onGrandWaveBeat: function (slot, revealedStages) {
          if (matchId !== curMatchId || matchFinalized) return;
          var st = revealedStages && revealedStages.length > 0 ? revealedStages[0] : (balls[0] ? balls[0].stage : 7);
          Kaeru.Audio.playGrandChorusBeatNote(st, slot);
        }
      });

      var curSqWarn = Kaeru.MatchCore.getSquallWarningInfo(squallState, spawnedCount);
      Kaeru.JiuAnim.setSquallWarning(!!(curSqWarn && curSqWarn.active));
      if (Kaeru.JiuAnim.setIdleEnabled) {
        Kaeru.JiuAnim.setIdleEnabled(!Kaeru.Effects.isGrandChorusActive() && !isRainActive());
      }
      Kaeru.JiuAnim.update(realDt, nowMs);
      Kaeru.Jelly.clearContacts(balls);
      updateContactDents();
    } else if (!enteredEndingThisFrame && phase === "ending_jelly") {
      Kaeru.Jelly.stepAll(balls, realDt);
      Kaeru.Effects.updateVisualOnly(realDt);
      Kaeru.JiuAnim.setSquallWarning(false);
      if (Kaeru.JiuAnim.setIdleEnabled) Kaeru.JiuAnim.setIdleEnabled(false);
      Kaeru.JiuAnim.update(realDt, nowMs);

      // 5. ゲームオーバー終幕（盤面全玉が大きく1回ぷるん 0.6s → リザルト）
      endingPhaseTimer -= realDt;
      if (endingPhaseTimer <= 0) {
        showResultModal();
      }
    } else {
      if (Kaeru.JiuAnim.setIdleEnabled) Kaeru.JiuAnim.setIdleEnabled(false);
      Kaeru.JiuAnim.update(0, nowMs);
    }

    syncBgmMood(realDt);
    render(nowMs / 1000, nowMs);
    captureCanvasFrameAfterRender();
    requestAnimationFrame(tick);
  }

  function render(nowSec, nowMs) {
    var rf0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
    Kaeru.Jelly.perfStats.resetFrame();
    var envState = Kaeru.Effects.getEnvState();
    var squallWarnInfo = phase === "playing" ? Kaeru.MatchCore.getSquallWarningInfo(squallState, spawnedCount) : null;
    envState.squallTint =
      squallWarnInfo && squallWarnInfo.active
        ? (Kaeru.MatchCore.isSquallActive(squallState) ? 1.0 : 0.65)
        : 0;
    var shake = Kaeru.Effects.getBowlShakeOffset();
    var pose = Kaeru.JiuAnim.getPose();

    ctx.clearRect(0, 0, W, H);
    Kaeru.Jiu.drawBackground(ctx, W, H, displayBowl, envState, nowSec, nowMs);

    // 盤面内（論理座標系 → 表示座標系へ等比変換）
    ctx.save();
    ctx.translate(shake.x + viewTransform.tx, shake.y + viewTransform.ty);
    ctx.scale(viewTransform.scale, viewTransform.scale);

    // 1. 警戒線（柔らかな点線・責めない配色）
    ctx.save();
    ctx.strokeStyle = "rgba(185, 130, 128, 0.62)";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(bowl.x0 + 12, bowl.dangerY);
    ctx.lineTo(bowl.x1 - 12, bowl.dangerY);
    ctx.stroke();
    ctx.restore();

    // 2. トップ画面の初期盤面（定位置表示）または開幕演出の11玉描画
    if (phase === "title") {
      for (var ti = 0; ti < openingVisualBalls.length; ti++) {
        var tb = openingVisualBalls[ti];
        Kaeru.Jelly.drawBall(ctx, tb.targetX, tb.targetY, tb.angle, tb.stage, tb.jelly, {});
      }
    } else if (phase === "opening") {
      for (var oi = 0; oi < openingVisualBalls.length; oi++) {
        var ob = openingVisualBalls[oi];
        var lt = Math.max(0, openingTimer - ob.delay);
        var u = Math.min(1, lt / 0.62);
        var ease = u < 1 ? 1 - Math.pow(1 - u, 3) : 1;
        var y = ob.startY + (ob.targetY - ob.startY) * ease;
        Kaeru.Jelly.drawBall(ctx, ob.targetX, y, ob.angle, ob.stage, ob.jelly, {});
      }
    }

    // 3. 盤面の玉（ぷるん＋接触へこみ＋光源固定ツヤ＋BGM拍プルプル＋警戒超過震え）
    var chorusBeatPhase = envState.grandBeatPhase || nowSec * 12;
    var graceSecForVis = Kaeru.Pacing.getOverflowGraceSec(lifeState.lives);
    var beatWobbleScale = phase === "playing" ? Kaeru.Pacing.getBeatWobbleScale(getCurrentRefBallNum()) : 0;
    var mossOmenLimit = Kaeru.RULES.MOSS_WEATHER_OMEN_REMAINING || 10;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      var visTimer = b.visualOverflowTimer || 0;
      var trembleRatio = visTimer > 0.05 ? Math.min(1, visTimer / graceSecForVis) : 0;
      var mossWeatherOmen = !!(b.isMoss && !b.isGuided && Kaeru.MatchCore.getMossRemainingWeatherBalls(b, spawnedCount) < mossOmenLimit);
      Kaeru.Jelly.drawBall(ctx, b.position.x, b.position.y, b.angle, b.stage, b.jelly, {
        rainbowGlow: envState.rainbowGlow,
        trembleRatio: trembleRatio,
        nowSec: nowSec,
        bodyId: b.id,
        isGuided: b.isGuided,
        mossHp: b.mossHp,
        mossWeatherOmen: mossWeatherOmen,
        chorusBeatPhase: chorusBeatPhase,
        shortChorusActive: envState.shortChorusActive,
        shortChorusPhase: envState.shortChorusPhase,
        beatPhase: pose.beatPhase,
        beatAmp: pose.beatAmp,
        beatWobbleScale: beatWobbleScale
      });
    }

    // 4. 合体中の2玉＆通り雨予告レーン（しずく影＋段階アイコン）
    Kaeru.Effects.drawPendingMerges(ctx);
    if (squallWarnInfo && squallWarnInfo.active && Kaeru.Effects.drawSquallOverlay) {
      Kaeru.Effects.drawSquallOverlay(ctx, bowl, squallWarnInfo, nowSec);
    }

    // 5. 水鉢の外枠
    ctx.strokeStyle = envState.chorusDark > 0.2 ? "rgba(145, 220, 210, 0.85)" : "rgba(120, 170, 185, 0.95)";
    ctx.lineWidth = 3;
    Kaeru.Jiu.drawRoundedRectPath(ctx, bowl.x0, bowl.y0, bowl.w, bowl.h, bowl.radius);
    ctx.stroke();

    // 6. 各種演出（論理座標に一致させる）
    Kaeru.Effects.drawEffects(ctx, W, Kaeru.RULES.LOGICAL_HEIGHT, bowl, nowSec);

    ctx.restore();

    // 7. 表示座標系UI：ジウの玉かご（残数表示なし）＆蓮の葉っぱライフ3枚＆予備動作玉
    ctx.save();
    ctx.translate(shake.x, shake.y);
    Kaeru.Jiu.drawBallBasket(
      ctx,
      displayBowl,
      getUpcomingStages(11),
      pose,
      nowSec
    );
    Kaeru.Jiu.drawLifeLeaves(ctx, displayBowl, lifeState.lives, lifeLeafStates, nowSec, lifeState.lifeRecoverCount || 0);

    if (phase === "playing" && windup.active && windup.stage && !envState.rainActive && !envState.chorusDark) {
      var dispSpawnX = viewTransform.tx + windup.spawnX * viewTransform.scale;
      Kaeru.Jiu.drawWindupBall(ctx, displayBowl, windup.stage, dispSpawnX, windup.progress, viewTransform.scale);
    }
    ctx.restore();

    var rf1 = typeof performance !== "undefined" && performance.now ? performance.now() : rf0;
    var elapsedRenderMs = Math.max(0, rf1 - rf0);
    renderPerf.frameCount++;
    renderPerf.totalRenderMs += elapsedRenderMs;
    if (elapsedRenderMs > renderPerf.maxRenderMs) renderPerf.maxRenderMs = elapsedRenderMs;
  }

  /**
   * 盤面の着地済み玉を論理座標で検索
   */
  function findBoardBallAt(lx, ly) {
    if (phase !== "playing" && phase !== "settling") return null;
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.mergedFlag || b.isGuided) continue;
      var d = Math.hypot(lx - b.position.x, ly - b.position.y);
      if (d <= b.circleRadius + 5 && d < bestDist) {
        best = b;
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * 盤面の玉タップで見た目だけぷるんと揺らす（物理・公平性に影響なし SPEC_V2 §4）
   */
  function tryPokeBoardBall(lx, ly) {
    var best = findBoardBallAt(lx, ly);
    if (!best || !best.jelly) return false;
    var ang = Math.atan2(ly - best.position.y, lx - best.position.x);
    Kaeru.Jelly.triggerSquash(best.jelly, ang, 0.17);
    Kaeru.Effects.addPokeRipple(best.position.x, best.position.y, best.circleRadius);
    Kaeru.Audio.playPoke(best.stage);
    if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onPoke === "function") Kaeru.JiuAnim.onPoke();
    return true;
  }

  // 入力ハンドラ（所有権先判定・6論理pxタップ/誘導分離・下スワイプ急ぎ落とし・慈雨ボタン厳密タップ）
  function cancelActivePointer() {
    if (activePointerId !== null && canvas.releasePointerCapture) {
      try {
        if (!canvas.hasPointerCapture || canvas.hasPointerCapture(activePointerId)) {
          canvas.releasePointerCapture(activePointerId);
        }
      } catch (e) {}
    }
    activePointerId = null;
    pointerMode = null;
    pointerDownBallId = null;
    pointerSwipedDown = false;
  }

  function isPointInElement(el, clientX, clientY) {
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  function isPointOverExcludedUI(clientX, clientY) {
    return (
      isPointInElement(jiuRainBtn, clientX, clientY) ||
      isPointInElement(soundToggleBtn, clientX, clientY) ||
      (quickRetryBtn && !quickRetryBtn.classList.contains("hidden") && isPointInElement(quickRetryBtn, clientX, clientY))
    );
  }

  function clientToLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: W * 0.5, y: Kaeru.RULES.LOGICAL_HEIGHT * 0.5 };
    var dispX = ((clientX - rect.left) / rect.width) * W;
    var dispY = ((clientY - rect.top) / rect.height) * H;
    var sc = viewTransform.scale || 1;
    return {
      x: (dispX - viewTransform.tx) / sc,
      y: (dispY - viewTransform.ty) / sc
    };
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (isPointOverExcludedUI(e.clientX, e.clientY)) return;
    Kaeru.Audio.unlock();

    if (phase !== "playing") return;
    if (Kaeru.Effects.isGrandChorusActive()) return;

    // 2本目の指は所有権判定で即無視（ぷるんも誘導も起こさない）
    if (activePointerId !== null || rainBtnPointerId !== null) return;

    var pt = clientToLogical(e.clientX, e.clientY);
    activePointerId = e.pointerId !== undefined ? e.pointerId : 0;
    pointerDownX = pt.x;
    pointerDownY = pt.y;
    pointerLogicalX = pt.x;
    pointerSwipedDown = false;

    // 着地済み玉の上から始まる入力は移動6論理px未満で離した時だけぷるん、閾値超えで誘導へ移行
    var hitBall = findBoardBallAt(pt.x, pt.y);
    if (hitBall) {
      pointerMode = "pending_tap";
      pointerDownBallId = hitBall.id;
    } else {
      pointerMode = "guide";
      pointerDownBallId = null;
    }

    if (canvas.setPointerCapture && e.pointerId !== undefined) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });

  canvas.addEventListener("pointermove", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (activePointerId === null || pid !== activePointerId) return;
    var pt = clientToLogical(e.clientX, e.clientY);

    if (pointerMode === "pending_tap") {
      var moveDist = Math.hypot(pt.x - pointerDownX, pt.y - pointerDownY);
      if (moveDist < POINTER_TAP_SLOP_PX) {
        return;
      }
      pointerMode = "guide";
      pointerDownBallId = null;
    }

    pointerLogicalX = pt.x;

    // 下スワイプで急ぎ落とし（min(420, 沈降×2.6)）
    if (pointerMode === "guide" && !pointerSwipedDown && guidedBall && guidedBall.isGuided) {
      var dy = pt.y - pointerDownY;
      var dx = Math.abs(pt.x - pointerDownX);
      if (dy >= 28 && dy > dx * 1.1) {
        pointerSwipedDown = true;
        if (!guidedBall.fastDrop) {
          guidedBall.fastDrop = true;
          lastSpawnedUsedFastDrop = true;
          Kaeru.Audio.playFastDrop();
          if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onDrop === "function") Kaeru.JiuAnim.onDrop(true);
        }
      }
    }
  });

  canvas.addEventListener("pointerup", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (activePointerId !== null && pid === activePointerId) {
      if (pointerMode === "pending_tap") {
        var pt = clientToLogical(e.clientX, e.clientY);
        var upDist = Math.hypot(pt.x - pointerDownX, pt.y - pointerDownY);
        if (upDist < POINTER_TAP_SLOP_PX) {
          tryPokeBoardBall(pointerDownX, pointerDownY);
        }
      }
      cancelActivePointer();
    }
  });

  canvas.addEventListener("pointercancel", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (activePointerId !== null && pid === activePointerId) {
      cancelActivePointer();
    }
  });

  canvas.addEventListener("lostpointercapture", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (activePointerId !== null && pid === activePointerId) {
      activePointerId = null;
      pointerMode = null;
      pointerDownBallId = null;
      pointerSwipedDown = false;
    }
  });

  global.addEventListener("blur", function () {
    cancelActivePointer();
    rainBtnPointerId = null;
    keyLeft = false;
    keyRight = false;
    keyDown = false;
  });
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        cancelActivePointer();
        rainBtnPointerId = null;
        keyLeft = false;
        keyRight = false;
        keyDown = false;
      }
      if (Kaeru.Audio && typeof Kaeru.Audio.handleVisibilityChange === "function") {
        Kaeru.Audio.handleVisibilityChange(!!document.hidden);
      }
    });
  }
  global.addEventListener("pagehide", function () {
    if (Kaeru.Audio && typeof Kaeru.Audio.handleVisibilityChange === "function") {
      Kaeru.Audio.handleVisibilityChange(true);
    }
  });
  global.addEventListener("pageshow", function () {
    if (Kaeru.Audio && typeof Kaeru.Audio.handleVisibilityChange === "function") {
      var isDocHidden = typeof document !== "undefined" && !!document.hidden;
      Kaeru.Audio.handleVisibilityChange(isDocHidden);
    }
  });

  // 慈雨ボタン：ボタン内で始まり同じボタン内で終わった短いタップだけを慈雨に使う（誘導・急ぎ落とし干渉ゼロ）
  jiuRainBtn.addEventListener("pointerdown", function (e) {
    e.stopPropagation();
    if (activePointerId !== null || rainBtnPointerId !== null) return;
    if (!isPointInElement(jiuRainBtn, e.clientX, e.clientY)) return;
    rainBtnPointerId = e.pointerId !== undefined ? e.pointerId : 0;
    rainBtnDownTime = performance.now();
    rainBtnTriggeredByPointer = false;
  });

  jiuRainBtn.addEventListener("pointerup", function (e) {
    e.stopPropagation();
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (rainBtnPointerId === null || pid !== rainBtnPointerId) return;
    var elapsed = performance.now() - rainBtnDownTime;
    var inside = isPointInElement(jiuRainBtn, e.clientX, e.clientY);
    rainBtnPointerId = null;
    if (inside && elapsed <= RAIN_TAP_MAX_MS) {
      rainBtnTriggeredByPointer = true;
      triggerJiuRain();
    }
  });

  jiuRainBtn.addEventListener("pointercancel", function (e) {
    e.stopPropagation();
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (rainBtnPointerId !== null && pid === rainBtnPointerId) {
      rainBtnPointerId = null;
    }
  });

  global.addEventListener("pointerup", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (rainBtnPointerId !== null && pid === rainBtnPointerId) {
      // ボタン外へ指ずれして離された場合は発動せず解除のみ
      rainBtnPointerId = null;
    }
  });

  global.addEventListener("pointercancel", function (e) {
    var pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (rainBtnPointerId !== null && pid === rainBtnPointerId) {
      rainBtnPointerId = null;
    }
  });

  ["touchstart", "touchend"].forEach(function (evName) {
    jiuRainBtn.addEventListener(evName, function (e) { e.stopPropagation(); });
  });

  ["pointerdown", "pointerup", "touchstart", "touchend"].forEach(function (evName) {
    soundToggleBtn.addEventListener(evName, function (e) { e.stopPropagation(); });
    if (quickRetryBtn) {
      quickRetryBtn.addEventListener(evName, function (e) { e.stopPropagation(); });
    }
  });

  jiuRainBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (rainBtnTriggeredByPointer) {
      rainBtnTriggeredByPointer = false;
      return;
    }
    // キーボード操作（Enter/Space）またはテストからの直接クリック（pointer非経由）のみ許可
    if (!e || e.detail === 0 || e.pointerType === "") {
      triggerJiuRain();
    }
  });

  soundToggleBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    Kaeru.Audio.unlock();
    Kaeru.Audio.setMuted(!Kaeru.Audio.isMuted());
    updateSoundUI();
  });

  retryBtn.addEventListener("click", function () {
    Kaeru.Audio.unlock();
    startNewMatch(true);
  });

  if (playBtn) {
    playBtn.addEventListener("click", function () {
      Kaeru.Audio.unlock();
      startNewMatch(false);
    });
  }

  if (titleRankingBtn) {
    titleRankingBtn.addEventListener("click", function () {
      openRankingOverlay("title");
    });
  }

  if (resultRankingBtn) {
    resultRankingBtn.addEventListener("click", function () {
      openRankingOverlay("result");
    });
  }

  if (rankingCloseBtn) {
    rankingCloseBtn.addEventListener("click", function () {
      closeRankingOverlay();
    });
  }

  if (rankTabDaily) {
    rankTabDaily.addEventListener("click", function () {
      switchRankingTab("daily");
    });
  }

  if (rankTabAlltime) {
    rankTabAlltime.addEventListener("click", function () {
      switchRankingTab("alltime");
    });
  }

  if (rankingRetryBtn) {
    rankingRetryBtn.addEventListener("click", function () {
      loadRankingTab(rankingActiveTab);
    });
  }

  if (titleNameInput) {
    titleNameInput.addEventListener("input", function () {
      savePlayerName(titleNameInput.value, titleNameInput);
    });
    titleNameInput.addEventListener("change", function () {
      var saved = savePlayerName(titleNameInput.value, null);
      titleNameInput.value = saved;
    });
  }

  if (resultNameInput) {
    resultNameInput.addEventListener("input", function () {
      savePlayerName(resultNameInput.value, resultNameInput);
    });
    resultNameInput.addEventListener("change", function () {
      var saved = savePlayerName(resultNameInput.value, null);
      resultNameInput.value = saved;
    });
    resultNameInput.addEventListener("blur", function () {
      savePlayerName(resultNameInput.value, null);
      updateResultNameUI(false);
    });
  }

  if (resultNameEditBtn) {
    resultNameEditBtn.addEventListener("click", function () {
      updateResultNameUI(true);
      if (resultNameInput && typeof resultNameInput.focus === "function") {
        try { resultNameInput.focus(); } catch (e) {}
      }
    });
  }

  if (quickRetryBtn) {
    quickRetryBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      Kaeru.Audio.unlock();
      startNewMatch(true);
    });
  }

  copyShareBtn.addEventListener("click", function () {
    var text =
      "『ジウちゃんのカエル玉 v3.9』\nスコア: " +
      score.toLocaleString() +
      "点 / " +
      spawnedCount +
      "球（最大: " +
      Kaeru.STAGES[maxStageReached].name +
      "）\n#" +
      dailyData.seedHex;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        shareFeedbackEl.textContent = "シェア用テキストをコピーしました！";
      }).catch(function () {
        shareFeedbackEl.textContent = "コピー準備OK（試作ローカル表示）";
      });
    } else {
      shareFeedbackEl.textContent = text.replace(/\n/g, " / ");
    }
  });

  saveImgBtn.addEventListener("click", function () {
    if (!shareSnapshot.dataUrl) return;
    var a = document.createElement("a");
    a.href = shareSnapshot.dataUrl;
    a.download = "kaerudama_v39_" + dailyData.dateKey + ".png";
    a.click();
    shareFeedbackEl.textContent = "画像をダウンロードしました！";
  });

  // PCキーボード（左右キー誘導、↓キー急ぎ落とし、Rで慈雨）
  global.addEventListener("keydown", function (e) {
    Kaeru.Audio.unlock();
    if (phase !== "playing") return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keyLeft = true;
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keyRight = true;
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      if (!keyDown && guidedBall && guidedBall.isGuided && !guidedBall.fastDrop) {
        Kaeru.Audio.playFastDrop();
        if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onDrop === "function") Kaeru.JiuAnim.onDrop(true);
      }
      keyDown = true;
      if (guidedBall && guidedBall.isGuided) {
        guidedBall.fastDrop = true;
        lastSpawnedUsedFastDrop = true;
      }
    } else if ((e.key === "r" || e.key === "R") && !e.repeat) {
      triggerJiuRain();
    }
  });

  global.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keyLeft = false;
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keyRight = false;
    else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") keyDown = false;
  });

  function applyPreviewSizeSelection(targetH) {
    preferredLayoutH = targetH < 600 ? 560 : 667;
    if (phase === "title") {
      computeLayout(preferredLayoutH);
      updateViewportScale();
      try { render(performance.now() / 1000); } catch (e) {}
      return;
    }
    var matchStarted = spawnedCount > 0 || score > 0 || (phase !== "opening" && phase !== "playing");
    if (!matchStarted && phase === "opening" && openingTimer < 0.2) {
      computeLayout(preferredLayoutH);
      updateViewportScale();
      startNewMatch(false);
    } else if (phase === "result") {
      if (phoneShell && phoneShell.classList) {
        phoneShell.classList.add("no-height-transition");
      }
      if (phoneShell && phoneShell.style) {
        phoneShell.style.transition = "none";
      }
      computeLayout(preferredLayoutH);
      settlePreviewShellHeight();
      try { render(performance.now() / 1000); } catch (e) {}
    } else {
      // 試合中は物理座標・玉位置を変えず、表示枠スケールのみ追従
      if (phoneShell) {
        phoneShell.classList.toggle("compact-preview", preferredLayoutH < 600);
      }
      updateViewportScale();
    }
  }

  var sizeBtns = document.querySelectorAll(".size-btn");
  for (var sb = 0; sb < sizeBtns.length; sb++) {
    sizeBtns[sb].addEventListener("click", function () {
      var targetH = Number(this.dataset.height) || 667;
      for (var k = 0; k < sizeBtns.length; k++) sizeBtns[k].classList.remove("active");
      this.classList.add("active");
      applyPreviewSizeSelection(targetH);
    });
  }

  global.addEventListener("resize", updateViewportScale);
  if (global.visualViewport && typeof global.visualViewport.addEventListener === "function") {
    global.visualViewport.addEventListener("resize", updateViewportScale);
  }
  if (phoneShell && typeof phoneShell.addEventListener === "function") {
    phoneShell.addEventListener("transitionend", updateViewportScale);
  }

  // テスト・自動検証用公開インターフェース
  Kaeru.Game = {
    getState: function () {
      var refBallNum = getCurrentRefBallNum();
      return {
        H: H,
        W: W,
        preferredLayoutH: preferredLayoutH,
        phase: phase,
        spawnState: getDerivedSpawnState(),
        windupActive: windup.active,
        windup: Object.assign({}, windup),
        spawnedCount: spawnedCount,
        survivedBalls: spawnedCount,
        tempoRewindBalls: lifeState.tempoRewindBalls,
        refBallNum: refBallNum,
        currentBpm: Kaeru.Audio.getCurrentBpm ? Kaeru.Audio.getCurrentBpm() : Kaeru.RULES.BGM_BPM,
        beatWobbleScale: Kaeru.Pacing.getBeatWobbleScale(refBallNum),
        spillBreatherUntilClockSec: lifeState.spillBreatherUntilClockSec,
        spillBreatherActive: lifeState.spillBreatherUntilClockSec > 0 && playClockSec < lifeState.spillBreatherUntilClockSec - 1e-6,
        spawnBlockedTimer: lifeState.spawnBlockedTimer,
        lives: lifeState.lives,
        maxLives: Kaeru.RULES.MAX_LIVES,
        lifeRecoverCount: lifeState.lifeRecoverCount || 0,
        departureLifeRecoverMax: Kaeru.RULES.DEPARTURE_LIFE_RECOVER_MAX,
        lifeLeafStates: lifeLeafStates.slice(),
        mossSpawnedCount: mossSpawnedCount,
        mossReplacedCount: mossReplacedCount,
        mossBloomedCount: mossBloomedCount,
        mossWeatheredCount: mossWeatheredCount,
        mossBloomScore: mossBloomScore,
        mossActiveCount: Kaeru.MatchCore.countActiveMossBalls(balls),
        mossLog: mossLog.slice(),
        mossGuideShown: mossGuideShown,
        squallPhase: squallState ? squallState.phase : "idle",
        squallNextIndex: squallState ? squallState.nextSquallIndex : 1,
        squallNextTriggerBall: squallState ? squallState.nextTriggerBall : 90,
        squallTriggerCount: squallState ? squallState.triggerCount : 0,
        squallHalvedCount: squallState ? squallState.halvedCount : 0,
        squallPinchWaitCount: squallState ? squallState.pinchWaitCount : 0,
        squallBallsDropped: squallState ? squallState.totalBallsDropped : 0,
        squallWarningInfo: Kaeru.MatchCore.getSquallWarningInfo(squallState, spawnedCount),
        squallLog: squallState ? squallState.log.slice() : [],
        overflowGraceSec: Kaeru.Pacing.getOverflowGraceSec(lifeState.lives),
        score: score,
        displayedScore: displayedScore,
        rainAttributedScore: rainAttributedScore,
        rainWindowScore: rainWindowScore,
        elapsedMatchMs: elapsedMatchMs,
        simTime: simTime,
        playClockSec: playClockSec,
        physicsStepCount: physicsStepCount,
        safetyCapTriggered: safetyCapTriggered,
        firstMergeDone: firstMergeDone,
        firstMergeAtSec: firstMergeAtSec,
        maxStageReached: maxStageReached,
        matchFirstSeen: Object.assign({}, matchFirstSeen),
        spillCount: lifeState.spillCount,
        spillCooldown: lifeState.spillCooldown,
        spillLog: spillLog.slice(),
        finishStep: finishStep,
        finishCode: finishCode,
        finishReason: finishReason,
        jiuUnlocked: jiuUnlocked,
        jiuStock: jiuStock,
        jiuUseCount: jiuUseCount,
        jiuChargeMerges: jiuChargeMerges,
        jiuChargeRequired: getJiuChargeRequired(),
        jiuChargeRatio: getJiuChargeRatio(),
        jiuUsed: jiuUseCount > 0 && jiuStock < 1,
        rainActive: isRainActive(),
        rainStep: rainState ? rainState.step : 0,
        rainDir: rainState ? rainState.dir : null,
        nextRainDir: getNextRainDir(),
        rainDepartureCount: rainDepartureCount,
        rainEventLog: rainEventLog.slice(),
        encoreActive: encoreActive,
        grandChorusOccurred: grandChorusOccurred,
        grandChorusCount: grandChorusCount,
        grandChorusHoldLog: grandChorusHoldLog.slice(),
        departureCount: departureCount,
        matchId: matchId,
        matchFinalized: matchFinalized,
        lastChainCount: lastChainCount,
        guidedBall: guidedBall,
        lastSpawnedUsedFastDrop: lastSpawnedUsedFastDrop,
        mergeHoldsCount: mergeHolds.length,
        mergeLog: mergeLog.slice(),
        guidanceLog: guidanceLog.slice(),
        chainGroups: chainState.groups,
        physicsHealth: Object.assign({}, physicsHealth),
        pointerMode: pointerMode,
        activePointerId: activePointerId,
        afterglowSeq: afterglowSeq ? Object.assign({}, afterglowSeq) : null,
        afterglowUntilSimTime: afterglowUntilSimTime,
        lastSpawnSimTime: lastSpawnSimTime,
        lastSpawnClockSec: lastSpawnClockSec,
        spawnLog: spawnLog.slice(),
        initialBoardInfo: initialBoardInfo,
        dailyData: dailyData,
        dailyBenchmark: dailyBenchmark ? Object.assign({}, dailyBenchmark) : null,
        dailyBenchmarkScore: dailyBenchmark ? dailyBenchmark.score : null,
        benchmarkComputing: benchmarkComputing,
        benchmarkError: benchmarkError,
        shareSnapshot: Object.assign({}, shareSnapshot)
      };
    },
    getBalls: function () { return balls; },
    getBowl: function () { return bowl; },
    getDisplayBowl: function () { return Object.assign({}, displayBowl); },
    getViewTransform: function () { return Object.assign({}, viewTransform); },
    getEngine: function () { return engine; },
    getPerfStats: function () {
      return {
        frames: renderPerf.frameCount,
        totalRenderMs: renderPerf.totalRenderMs,
        maxRenderMs: renderPerf.maxRenderMs,
        bgRegenerations: Kaeru.Jiu.perfStats.bgRegenerations,
        bgRegenMs: Kaeru.Jiu.perfStats.bgRegenMs,
        bgComposites: Kaeru.Jiu.perfStats.bgComposites,
        bgCompositeMs: Kaeru.Jiu.perfStats.bgCompositeMs,
        ballRestingDraws: Kaeru.Jelly.perfStats.totalRestingDraws,
        ballDeformedDraws: Kaeru.Jelly.perfStats.totalDeformedDraws,
        ballClipOps: Kaeru.Jelly.perfStats.totalClipOps,
        ballDrawMs: Kaeru.Jelly.perfStats.totalBallDrawMs,
        rainParticleDraws: Kaeru.Effects.perfStats.rainParticleDraws,
        rainDrawMs: Kaeru.Effects.perfStats.rainDrawMs,
        chorusParticleDraws: Kaeru.Effects.perfStats.chorusParticleDraws,
        chorusDrawMs: Kaeru.Effects.perfStats.chorusDrawMs
      };
    },
    resetPerfStats: function () {
      renderPerf.frameCount = 0;
      renderPerf.totalRenderMs = 0;
      renderPerf.maxRenderMs = 0;
      Kaeru.Jiu.perfStats.reset();
      Kaeru.Jelly.perfStats.resetTotals();
      Kaeru.Effects.perfStats.reset();
    },
    tick: tick,
    render: render,
    startNewMatch: startNewMatch,
    triggerJiuRain: triggerJiuRain,
    setGuidePointer: function (active, x, fastDrop) {
      activePointerId = active ? 1 : null;
      pointerMode = active ? "guide" : null;
      if (x !== undefined) pointerLogicalX = x;
      if (fastDrop && guidedBall && guidedBall.isGuided) {
        guidedBall.fastDrop = true;
        lastSpawnedUsedFastDrop = true;
      }
    },
    setGuideKeys: function (left, right, down) {
      keyLeft = !!left;
      keyRight = !!right;
      keyDown = !!down;
      if (down && guidedBall && guidedBall.isGuided) {
        guidedBall.fastDrop = true;
        lastSpawnedUsedFastDrop = true;
      }
    },
    pokeAt: tryPokeBoardBall,
    clientToLogical: clientToLogical,
    spawnBallBody: spawnBallBody,
    clearBoardBallsForTest: function () {
      for (var i = balls.length - 1; i >= 0; i--) {
        World.remove(engine.world, balls[i]);
      }
      balls.length = 0;
      guidedBall = null;
      mergeHolds.length = 0;
      collisionMergeCandidates.length = 0;
    },
    stepPhysicsOnlyForTest: function (steps) {
      var n = steps || 1;
      for (var s = 0; s < n; s++) {
        simTime += STEP_MS / 1000;
        playClockSec += STEP_MS / 1000;
        physicsStepCount++;
        Engine.update(engine, STEP_MS);
        monitorPhysicsHealth();
        Kaeru.MatchCore.enforceSideWallBounds(Matter, balls, bowl);
        processCollisionMergeCandidates();
      }
    },
    findNearSameStagePair: findNearSameStagePair,
    buildFinalShareCard: buildFinalShareCard,
    setPreferredLayoutHeight: applyPreviewSizeSelection,
    updateViewportScale: updateViewportScale,
    updateOverflow: updateOverflow,
    triggerSpillForTest: triggerSpill,
    finalizeMatch: finalizeMatch,
    setLivesForTest: function (n) {
      lifeState.lives = Math.max(0, Math.min(Kaeru.RULES.MAX_LIVES, n | 0));
      for (var i = 0; i < lifeLeafStates.length; i++) lifeLeafStates[i] = i < lifeState.lives ? 1 : 0;
      updateHUD();
    },
    setLifeRecoverCountForTest: function (n) {
      lifeState.lifeRecoverCount = Math.max(0, n | 0);
      updateHUD();
    },
    getSquallStateForTest: function () {
      return squallState;
    },
    getUpcomingStages: getUpcomingStages,
    setTempoRewindForTest: function (n) {
      lifeState.tempoRewindBalls = Math.max(0, n | 0);
      syncBgmTempo();
    },
    setSpawnedCountForTest: function (n) {
      spawnedCount = Math.max(0, Math.min(Kaeru.RULES.SAFETY_MAX_BALLS, n | 0));
      dailyData.ensureLength(spawnedCount + 20);
      if (squallState) {
        var idx = 1;
        while (Kaeru.Pacing.getSquallScheduleBall(idx) <= spawnedCount) {
          idx++;
        }
        squallState.nextSquallIndex = idx;
        squallState.plan = Kaeru.createSquallWavePlan(squallState.dateKey, idx);
        squallState.nextTriggerBall = squallState.plan.triggerBall;
        squallState.phase = "idle";
        squallState.activeItems = [];
        squallState.halved = false;
        squallState.waveStartSimTime = 0;
        squallState.nextDropIndex = 0;
        squallState.nextDropSimTime = 0;
        squallState.postWaitUntilSimTime = 0;
        squallState.squallResumeSpawnAtClockSec = 0;
      }
      syncBgmTempo();
    },
    setJiuStateForTest: function (opts) {
      opts = opts || {};
      if (opts.unlocked !== undefined) jiuUnlocked = !!opts.unlocked;
      if (opts.stock !== undefined) jiuStock = Math.max(0, Math.min(Kaeru.RULES.JIU_MAX_STOCK, opts.stock | 0));
      if (opts.useCount !== undefined) jiuUseCount = Math.max(0, opts.useCount | 0);
      if (opts.chargeMerges !== undefined) jiuChargeMerges = Math.max(0, opts.chargeMerges | 0);
      updateHUD();
    },
    getCurrentStackHeightRatio: getCurrentStackHeightRatio,
    enterTitleScreen: enterTitleScreen,
    openRankingOverlay: openRankingOverlay,
    closeRankingOverlay: closeRankingOverlay,
    switchRankingTab: switchRankingTab,
    getLastRankingSubmitPromise: function () { return lastRankingSubmitPromise; },
    getLastRankingFetchPromise: function () { return lastRankingFetchPromise; },
    setScoreForTest: function (v) {
      score = Math.max(0, Math.round(Number(v) || 0));
      displayedScore = score;
      updateHUD();
    },
    setPlayClockSecForTest: function (sec) {
      var s = typeof sec === "number" && isFinite(sec) ? Math.max(0, sec) : 0;
      playClockSec = s;
    }
  };

  function boot() {
    Kaeru.Sprites.initSync();
    var initH = global.innerHeight <= 590 ? 560 : 667;
    preferredLayoutH = initH;
    computeLayout(initH);
    updateSoundUI();
    if (titleOverlay) {
      enterTitleScreen();
    } else {
      startNewMatch(false);
    }
    Kaeru.Sprites.preloadFrogs();
    if (!global.__KAERU_NO_AUTO_RAF__) {
      requestAnimationFrame(tick);
    }
  }

  boot();
})(window);
