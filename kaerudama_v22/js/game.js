(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});
  var Engine = Matter.Engine;
  var World = Matter.World;
  var Bodies = Matter.Bodies;
  var Body = Matter.Body;
  var Events = Matter.Events;

  /**
   * メインゲームループ v2.0（SPEC_V2.md 正本準拠）
   * - 自動出現（予備動作0.45s）＋水中沈降（140px/s）＋左右誘導（上限180px/s、初回接触で終了）＋下スワイプ急ぎ落とし（2.6倍）
   * - もっちり物理（friction 0.42, restitution 0.07, frictionAir 0.032）＋波紋揺れ＋盤面タップぷるん
   * - 初期盤面11個事前セットル（同種接触ゼロ）＋開幕1.5秒演出
   * - 60球固定・タイマー表示なし・非表示安全上限300秒・こぼれ2.5秒/-75点（減点8回まで・再判定停止2.5秒）
   * - 慈雨：初合体後かつ20秒後解禁・段階1〜3のみ浮上・水位33%・慈雨中は次出現保留
   * - 終幕シーケンス（大合唱時カーテンコール約2秒スキップ可 → 全玉ぷるん0.6s → 惜しかったペア0.6s → ジウひと息0.55s → リザルト）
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
  var jiuRainBtn = document.getElementById("jiuRainBtn");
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
  var paradeRowEl = document.getElementById("paradeRow");
  var heroFrogBoxEl = document.getElementById("heroFrogBox");
  var heroSpeciesEl = document.getElementById("heroSpecies");
  var resultScoreEl = document.getElementById("resultScore");
  var resultBestEl = document.getElementById("resultBest");
  var resultBenchmarkEl = document.getElementById("resultBenchmark");
  var closenessMsgEl = document.getElementById("closenessMsg");
  var sharePreviewImg = document.getElementById("sharePreviewImg");
  var shareCaptionEl = document.getElementById("shareCaption");
  var copyShareBtn = document.getElementById("copyShareBtn");
  var saveImgBtn = document.getElementById("saveImgBtn");
  var shareFeedbackEl = document.getElementById("shareFeedback");
  var soundNudgeEl = document.getElementById("soundNudge");
  var retryBtn = document.getElementById("retryBtn");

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

  // 自動出現＆誘導状態（v2.2：guidedBall と windup を独立フラグに分離）
  var spawnedCount = 0; // 0..60（初期11個は数えない）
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
  var afterglowSeq = null; // { startedAt, untilAt, capAt, kind }
  var afterglowBaseSimTime = null;
  var afterglowUntilSimTime = 0;
  var spawnLog = [];
  var guidanceLog = [];
  var spillLog = [];
  var finishStep = null;
  var grandChorusStartedInStep = false;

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
  var elapsedMatchMs = 0; // 大合唱中も止まらない独立した実経過時計（300秒安全上限用）
  var prevWallMs = null;
  var safetyCapTriggered = false;
  var firstMergeDone = false;
  var firstMergeAtSec = null;

  var maxStageReached = 1;
  var matchFirstSeen = {};
  var seenCountInMatch = {};

  // こぼれ状態（SPEC_V2 §5）
  var spillCount = 0;
  var spillPenaltyCount = 0;
  var spillCooldown = 0;

  // 因果連鎖追跡・条件付き保留・物理健全性計測
  var simTime = 0;
  var physicsStepCount = 0;
  var chainState = { groups: {}, nextGroupId: 1 };
  var lastChainCount = 0;
  var collisionMergeCandidates = [];
  var mergeHolds = [];
  var mergeLog = [];
  var pairSquashHistory = {}; // "low:high" -> [simTime, ...]
  var physicsHealth = {
    abnormalVelocityCount: 0,
    tunnelCount: 0,
    tripleSquashPairCount: 0
  };

  // 慈雨・合唱状態
  var jiuUsed = false;
  var jiuUnlocked = false;
  var rainFirstBubbleEmitted = false;
  var encoreActive = false;
  var grandChorusOccurred = false;
  var grandChorusCurtainEligible = false;
  var chorusMemberIds = [];

  // フェーズ・終了・リザルト・撮影・非同期目安点状態
  // phase: opening | playing | settling | curtain_call | ending_jelly | ending_pair | ending_sigh | result
  var matchId = 0;
  var matchFinalized = false;
  var finalMatchStats = null;
  var dailyBenchmarkScore = null;
  var benchmarkJob = null;
  var benchmarkTimer = null;
  var benchmarkComputing = false;
  var benchmarkError = null;
  var phase = "opening";
  var settleState = { settleElapsed: 0, settleQuiet: 0, finalLandedObserved: false };
  var settleQuietTimer = 0;
  var settleElapsedTimer = 0;
  var finalLandedObserved = false;
  var endingPhaseTimer = 0;
  var finishReason = "";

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
    var st = Kaeru.STAGES[stage];
    var r = st.radius;
    var clampedX = Math.max(bowl.x0 + r + 2, Math.min(bowl.x1 - r - 2, x));
    var clampedY = Math.min(bowl.y1 - r - 4, y);

    var body = Bodies.circle(clampedX, clampedY, r, {
      density: 0.0014 * (1 + stage * 0.14),
      friction: Kaeru.RULES.MOCHI_FRICTION,
      frictionStatic: Kaeru.RULES.MOCHI_FRICTION_STATIC,
      // 誘導中だけ空気摩擦を外し、初回接触時に MOCHI_FRICTION_AIR(0.016) を適用
      frictionAir: opts.isGuided ? 0 : Kaeru.RULES.MOCHI_FRICTION_AIR,
      restitution: Kaeru.RULES.MOCHI_RESTITUTION,
      slop: 0.01,
      label: "ball"
    });
    if (opts.angle) Body.setAngle(body, opts.angle);
    body.stage = stage;
    // v2.2: 新玉の姿は物理生成の瞬間から等倍で描く（spawnBounceによる拡大をせず、必要なら面積保存のsquashでぷるん）
    body.jelly = Kaeru.Jelly.createState(stage, false);
    if (spawnBounce && body.jelly) {
      Kaeru.Jelly.triggerSquash(body.jelly, opts.spawnAxis || 0, 0.14);
    }
    body.overflowTimer = 0;
    body.visualOverflowTimer = 0;
    body.landed = !!opts.landed;
    body.isGuided = !!opts.isGuided;
    body.fastDrop = false;
    body.sinkSpeedPxSec = opts.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC;
    body.guideMaxVxPxSec = opts.guideMaxVxPxSec || Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
    body.lastGuidedVyStep = (body.sinkSpeedPxSec * Kaeru.RULES.SINK_RAMP_START_MULT) / 60;
    body.noChainInheritUntil = 0;
    body.spawnOrder = opts.spawnOrder || 0;
    body.spawnClockSec = opts.spawnClockSec !== undefined ? opts.spawnClockSec : playClockSec;
    body.spawnStackHeightRatio = opts.spawnStackHeightRatio || 0;
    body.bornStep = physicsStepCount;
    body.spawnOriginX = clampedX;
    body.mergedFlag = false;
    body.inMergeHold = false;
    body.causalChain = null;
    body.rainStartY = null;
    body.rainLiftedUntil = 0;
    body.rainRevealTarget = false;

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
      if (!b || b.mergedFlag || b.isGuided || !b.landed) continue;
      var ty = b.position.y - b.circleRadius;
      if (ty < minTopY) minTopY = ty;
    }
    var dangerSpan = Math.max(1, bowl.y1 - bowl.dangerY);
    return Math.max(0, (bowl.y1 - minTopY) / dangerSpan);
  }

  function endGuidance(ball, withRipple) {
    if (!ball || !ball.isGuided) return;
    ball.isGuided = false;
    ball.landed = true;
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
      // 急ぎ落とし着地後0.30秒間は連鎖タグを引き継がない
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
    if (!dailyData || !dailyData.queue) return out;
    var startIdx = windup.active ? spawnedCount + 1 : spawnedCount;
    for (var i = 0; i < count; i++) {
      if (startIdx + i < Kaeru.RULES.TOTAL_BALLS) {
        out.push(dailyData.queue[startIdx + i]);
      }
    }
    return out;
  }

  function updateHUD() {
    scoreEl.textContent = displayedScore.toLocaleString();

    // NEXT 2個先まで表示（SPEC_V2 §3, §10）
    var upcoming = getUpcomingStages(2);
    Kaeru.Sprites.drawNextTwoToCanvas(nextCanvas, upcoming[0] || null, upcoming[1] || null);

    // 慈雨ボタン状態（タイマー秒数・ゲージは一切表示しない SPEC_V2 §5, §8）
    jiuRainBtn.classList.remove("locked", "used", "nudge-ready");
    if (jiuUsed) {
      jiuRainBtn.classList.add("used");
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = "使用済";
    } else if (!jiuUnlocked) {
      jiuRainBtn.classList.add("locked");
      jiuRainBtn.disabled = true;
      jiuRainSub.textContent = "じゅんび中";
    } else {
      jiuRainBtn.disabled = false;
      jiuRainSub.textContent = "×1";
      var buriedSmall = false;
      for (var i = 0; i < balls.length; i++) {
        if (balls[i].stage <= 3 && !balls[i].isGuided && balls[i].position.y > bowl.y0 + bowl.h * 0.58) {
          buriedSmall = true;
          break;
        }
      }
      if (buriedSmall) jiuRainBtn.classList.add("nudge-ready");
    }
  }

  function showDiscoveryBanner(stage, isLifetimeNew) {
    var capturedMatchId = matchId;
    discoveryNameEl.textContent = Kaeru.STAGES[stage].name;
    discoveryBannerEl.classList.toggle("is-lifetime-new", !!isLifetimeNew);
    discoveryBannerEl.classList.add("visible");
    if (discoveryTimer) clearTimeout(discoveryTimer);
    discoveryTimer = setTimeout(function () {
      discoveryTimer = null;
      if (matchId === capturedMatchId) {
        discoveryBannerEl.classList.remove("visible");
      }
    }, 1050);
  }

  function showChorusBanner(isLifetimeNew) {
    var capturedMatchId = matchId;
    chorusBannerEl.classList.toggle("is-lifetime-new", !!isLifetimeNew);
    chorusBannerEl.classList.add("visible");
    if (bannerChorusTimer) clearTimeout(bannerChorusTimer);
    bannerChorusTimer = setTimeout(function () {
      bannerChorusTimer = null;
      if (matchId === capturedMatchId) {
        chorusBannerEl.classList.remove("visible");
      }
    }, 2000);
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
          var bSp = Kaeru.Sprites.getCircularBallSprite(bd.stage);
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
      c.fillText("ジウちゃんのカエル玉 v2.2 ・ " + caption, 26, 350);

      c.font = "900 22px sans-serif";
      c.fillText(score.toLocaleString() + " pts", 26, 376);

      c.font = "bold 12px sans-serif";
      c.textAlign = "right";
      c.fillStyle = isGrand ? "#a8f0b8" : "#3a6e66";
      c.fillText("最大: " + Kaeru.STAGES[maxStageReached].name, outW - 26, 375);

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
        sc.fillText("ジウちゃんのカエル玉 v2.2 ・ " + caption, outW * 0.5, 165);
        sc.font = "900 26px sans-serif";
        sc.fillText(score.toLocaleString() + " pts", outW * 0.5, 210);
        sc.font = "bold 14px sans-serif";
        sc.fillText("最大: " + Kaeru.STAGES[maxStageReached].name, outW * 0.5, 245);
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

  function tagCausalChain(body, groupId, expiresAt, rainCaused) {
    Kaeru.MergeCore.tagCausalChain(body, groupId, expiresAt, rainCaused, simTime);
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
    var inRain = Kaeru.Effects.isRainActive();
    lastChainCount = chain;
    if (phase === "settling") {
      settleState.settleQuiet = 0;
      settleQuietTimer = 0;
    }

    if (!firstMergeDone) {
      firstMergeDone = true;
      firstMergeAtSec = elapsedMatchMs / 1000;
      if (guideHintEl) guideHintEl.classList.add("hidden");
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

    // 描画専用の寄せ残像（白閃光は拍並べ再生項目へ分離）と 30〜80ms 波紋を即時予約
    Kaeru.Effects.addMergeAfterimage(info.bodiesSnapshot, info.cx, info.cy, oldStage, isLeapfrog);
    Kaeru.Effects.scheduleMergeRippleWave(info.cx, info.cy, info.newBody ? info.newBody.id : -1, balls, newStage);

    // 7+7 消滅特大ボーナス
    if (oldStage >= 7) {
      var pts7 = info.pts;
      score += pts7;
      if (inRain) rainWindowScore += pts7;
      if (info.rainCaused) rainAttributedScore += pts7;
      if (info.carryRainReveal && balls.length > 0) {
        balls[0].rainRevealTarget = true;
        balls[0].jelly.peekTimer = Math.max(balls[0].jelly.peekTimer, 0.85);
      }
      Kaeru.Effects.enqueueMergePresentation(
        info.groupId,
        { cx: info.cx, cy: info.cy, newStage: 7, chain: chain, pts: pts7, isLeapfrog: false, isFirstInMatch: false, seenCount: 99, inRain: inRain },
        {
          onFire: function (p) {
            Kaeru.Effects.addMergeFlash(p.cx, p.cy, false);
            Kaeru.Effects.addMergeBurst(p.cx, p.cy, 7, p.chain, false, 99, false);
            Kaeru.Effects.addScorePopup(p.cx, p.cy, p.pts, p.chain, false);
            Kaeru.Audio.playMerge(7, p.chain, false, p.inRain, false);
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
      Kaeru.JiuAnim.recordScore(score, pts7);
      Kaeru.JiuAnim.onChain(Math.max(chain, 3));
      afterglowSeq = Kaeru.MatchCore.applyMergeAfterglow(afterglowSeq, info, false, playClockSec);
      syncAfterglowMirrors();
      if (encoreActive) triggerEncoreMemberReaction();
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
    if (info.rainCaused) rainAttributedScore += pts;

    var isFirstInMatch = !matchFirstSeen[newStage];
    matchFirstSeen[newStage] = true;
    seenCountInMatch[newStage] = (seenCountInMatch[newStage] || 0) + 1;
    if (newStage > maxStageReached) maxStageReached = newStage;

    var isLifetimeNew = false;
    if (isFirstInMatch && newStage >= 3) {
      isLifetimeNew = Kaeru.Storage.markStageSeenLifetime(newStage);
    }

    updateEvoBar();

    // ジウ連動（スコア帯ギアアップ＋節目お祝い＋連鎖/初誕生受け止め）
    Kaeru.JiuAnim.recordScore(score, pts);
    var normX = (info.cx - W * 0.5) / (W * 0.5);
    var normY = ((info.cy - bowl.y0) / bowl.h) * 2 - 1;

    var suppressMergeAudio = newStage === 7 && isFirstInMatch;

    // 拍並べ演出キュー（大合唱発動時は即時破棄＋HUDスナップ・白閃光は破裂/打音と同一項目で発火）
    if (newStage === 7 && isFirstInMatch) {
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

    // v2.2 演出起動＆余韻ルール（本体・目安点共通）
    // - 段階6初誕生（プチ合唱）：本編演出0.65秒のみ（物理等速 timeScale=1.0、出現期限へ加算しない）
    // - 残す余韻：4連鎖以上グループ初回 0.35秒、段階5初誕生 0.50秒（同時成立時は最大値＋4連鎖フラグ設定）
    if (newStage === 7 && isFirstInMatch) {
      grandChorusOccurred = true;
      grandChorusStartedInStep = true;
      var unspawnedRemaining = Math.max(0, Kaeru.RULES.TOTAL_BALLS - spawnedCount);
      if (unspawnedRemaining <= Kaeru.RULES.CURTAIN_CALL_REMAINING_THRESHOLD) {
        grandChorusCurtainEligible = true;
      }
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
      Kaeru.JiuAnim.onGrandChorusStart();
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
          encoreActive = true;
          Kaeru.JiuAnim.setEncore(true);
          if (Kaeru.Effects.isRainActive()) Kaeru.Audio.resumeRainAfterChorus();
          updateHUD();
        }
      );
      if (newBody) newBody._grandIsLifetimeNew = isLifetimeNew;
    } else if (newStage === 6 && isFirstInMatch) {
      Kaeru.Audio.vibrate("milestone");
      var candidates = balls.filter(function (b) { return b !== newBody && !b.mergedFlag; });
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
      Kaeru.JiuAnim.onFirstBirth(newStage, normX, normY);
    } else if (isFirstInMatch && newStage >= 3) {
      if (newStage === 5) Kaeru.Audio.vibrate("milestone");
      showDiscoveryBanner(newStage, isLifetimeNew);
      Kaeru.JiuAnim.onFirstBirth(newStage, normX, normY);
    } else if (chain >= 2) {
      if (chain >= 3) Kaeru.Audio.vibrate("chain3");
      else Kaeru.Audio.vibrate("chain2");
      Kaeru.JiuAnim.onChain(chain);
    } else {
      Kaeru.JiuAnim.onChain(1);
    }

    afterglowSeq = Kaeru.MatchCore.applyMergeAfterglow(afterglowSeq, info, isFirstInMatch, playClockSec);
    syncAfterglowMirrors();

    if (encoreActive && !(newStage === 7 && isFirstInMatch)) {
      triggerEncoreMemberReaction();
    }

    updateHUD();
  }

  /** 慈雨発動（v2.2：初合体後かつ開始15秒後解禁、段階1〜3のみ浮上、水位33%、慈雨中は次出現保留、未再生演出キュー即破棄） */
  function triggerJiuRain() {
    if (phase !== "playing" || !jiuUnlocked || jiuUsed || Kaeru.Effects.isGrandChorusActive()) return false;
    Kaeru.Audio.unlock();
    jiuUsed = true;
    rainFirstBubbleEmitted = false;
    for (var i = 0; i < balls.length; i++) {
      balls[i].rainStartY = balls[i].position.y;
      balls[i].rainLiftedUntil = 0;
      balls[i].rainRevealTarget = false;
    }

    // 独立フラグ windup を保留に戻す（落下中の guidedBall はそのまま沈む）
    if (windup.active) {
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
    }

    // 慈雨発動時は未再生の拍並べ演出キューを即破棄しHUDスコアを同期
    Kaeru.Effects.clearPresentationQueue();
    syncDisplayedScore();

    Kaeru.JiuAnim.onRainStart();
    Kaeru.Audio.startRainLoop();
    Kaeru.Effects.addRing(322, bowl.y1 + 18, 240, "rgba(110, 196, 255, 0.85)", 3, 0.55);

    var rainMatchId = matchId;
    Kaeru.Effects.startRainSequence(function () {
      if (matchId !== rainMatchId || matchFinalized) return;
      var list = balls.filter(function (b) { return !b.mergedFlag; }).sort(function (a, b) {
        return b.stage - a.stage || a.id - b.id;
      });
      for (var k = 0; k < Math.min(3, list.length); k++) {
        list[k].rainRevealTarget = true;
        list[k].jelly.peekTimer = 0.85;
      }
    });
    updateHUD();
    return true;
  }

  function getDerivedSpawnState() {
    if (guidedBall && windup.active) return "falling+windup";
    if (windup.active) return "windup";
    if (guidedBall) return "falling";
    return "idle_wait";
  }

  /**
   * 自動出現・並行予備動作（0.30s）の進行（v2.2：本体・目安点共通 MatchCore.evaluateSpawnerStep 使用）
   * - 予備動作タイマーの満了を独立生成条件から外し、初球は0.30sを出現時刻に織り込み、2球目以降は出現予定時刻から進度を算出
   * - 実体生成の条件は「前球の誘導終了・出現期限到来・専用シーケンス（大合唱／慈雨）保留解除」のみ
   * - 慈雨・大合唱解除時に出現時刻を過ぎていれば新たな0.30秒待ちを作らず即生成
   */
  function updateAutoSpawner() {
    if (phase !== "playing") return;

    // 落下中の玉が消滅・合体などで抜けていたら復旧
    if (guidedBall && (guidedBall.mergedFlag || !guidedBall.isGuided || balls.indexOf(guidedBall) === -1)) {
      guidedBall = null;
      guidedVxPxSec = 0;
      Kaeru.JiuAnim.setGuideDirection(0);
      Kaeru.JiuAnim.setGazeTarget(0, 0);
    }

    var hardSequenceHold = Kaeru.Effects.isRainActive() || Kaeru.Effects.isGrandChorusActive();
    var evalRes = Kaeru.MatchCore.evaluateSpawnerStep({
      spawnedCount: spawnedCount,
      totalBalls: Kaeru.RULES.TOTAL_BALLS,
      safetyCapTriggered: safetyCapTriggered,
      hasGuidedBall: !!guidedBall,
      hardSequenceHold: hardSequenceHold,
      playClockSec: playClockSec,
      lastSpawnClockSec: lastSpawnClockSec,
      lastSpawnedUsedFastDrop: lastSpawnedUsedFastDrop,
      afterglowSeq: afterglowSeq
    });

    if (evalRes.action === "enter_settling") {
      phase = "settling";
      settleState.settleQuiet = 0;
      settleState.settleElapsed = 0;
      settleState.finalLandedObserved = false;
      settleQuietTimer = 0;
      settleElapsedTimer = 0;
      finalLandedObserved = false;
      finishReason = safetyCapTriggered ? "おつかれさま！（上限到達）" : "60球おつかれさま！";
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
      cancelActivePointer();
      return;
    }

    if (evalRes.action === "wait_guided_finish" || evalRes.action === "hold") {
      spawnReadySinceClockSec = null;
      if (windup.active) {
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
        Kaeru.JiuAnim.setWindup(false, 0);
      }
      return;
    }

    // 出現空白計測：前球の誘導終了・出現期限到来・専用保留解除がそろった時点を記録
    if (evalRes.allConditionsMet && spawnReadySinceClockSec === null) {
      spawnReadySinceClockSec = playClockSec;
    } else if (!evalRes.allConditionsMet) {
      spawnReadySinceClockSec = null;
    }

    if (evalRes.action === "spawn") {
      var nextBallNum = spawnedCount + 1;
      var stToSpawn = dailyData.queue[spawnedCount];
      var sx = dailyData.spawnXs[spawnedCount];
      var sinkSpd = Kaeru.Pacing.computeSpawnSinkSpeed(nextBallNum, stToSpawn, sx, bowl, balls);
      var guideVx = Kaeru.Pacing.getGuideMaxVx(nextBallNum);
      var stackRatio = getCurrentStackHeightRatio();
      var initVyStep = (sinkSpd * Kaeru.RULES.SINK_RAMP_START_MULT) / 60;

      var spawned = spawnBallBody(stToSpawn, sx, bowl.spawnY, false, 0, initVyStep, {
        landed: false,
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
      spawnLog.push({
        index: spawnedCount,
        step: physicsStepCount,
        stage: stToSpawn,
        spawnX: sx,
        sinkSpeedPxSec: sinkSpd,
        guideMaxVxPxSec: guideVx,
        clockSec: playClockSec,
        simTime: simTime,
        intervalSec: intervalSec,
        spawnGapMs: spawnGapMs,
        afterglow: seqSnap
      });

      afterglowSeq = null;
      syncAfterglowMirrors();
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      Kaeru.JiuAnim.setWindup(false, 0);
      Kaeru.JiuAnim.setRemainingBalls(Kaeru.RULES.TOTAL_BALLS - spawnedCount);
      Kaeru.Audio.playDrop();
      if (encoreActive) triggerEncoreMemberReaction();
      updateHUD();
      return;
    }

    // 待機中：出現予定時刻から予備動作進度を算出
    var wasWindupActive = windup.active;
    if (evalRes.windupActive) {
      windup.active = true;
      windup.progress = evalRes.windupProgress;
      windup.timer = evalRes.windupProgress * Kaeru.RULES.WINDUP_SEC;
      windup.stage = dailyData.queue[spawnedCount];
      windup.spawnX = dailyData.spawnXs[spawnedCount];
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
          // 他の玉への初回接触で誘導終了（SPEC_V2 §3, §4）
          if (a.isGuided) endGuidance(a, true);
          if (b.isGuided) endGuidance(b, true);

          var nAB = getPairNormalTowardOther(pair, a, b);
          var relVx = a.velocity.x - b.velocity.x;
          var relVy = a.velocity.y - b.velocity.y;
          var approach = relVx * nAB.x + relVy * nAB.y;
          var axis = Math.atan2(nAB.y, nAB.x);

          if (approach > 0.45) {
            var strength = Math.min(0.22, approach * 0.036);
            tryTriggerPairSquash(a, b, axis, strength);
          }

          if (approach > 0.35) {
            if (isChainActive(a.causalChain) && !isChainActive(b.causalChain)) {
              tagCausalChain(b, a.causalChain.groupId, a.causalChain.expiresAt, a.causalChain.rainCaused);
            } else if (isChainActive(b.causalChain) && !isChainActive(a.causalChain)) {
              tagCausalChain(a, b.causalChain.groupId, b.causalChain.expiresAt, b.causalChain.rainCaused);
            }
          }

          if (a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
            collisionMergeCandidates.push({ bodyA: a, bodyB: b });
          }
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          // 底（floor）への初回接触で誘導終了（左右の壁への接触は誘導継続）
          if (ball.isGuided && wall.label === "floor") {
            endGuidance(ball, true);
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
        if (a.label === "ball" && b.label === "ball" && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
          collisionMergeCandidates.push({ bodyA: a, bodyB: b });
        }
      }
    });
  }

  function monitorPhysicsHealth() {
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
      if (!b.isGuided && physicsStepCount - (b.bornStep || 0) <= 3) {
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
      STEP_MS: STEP_MS,
      spawnedCount: spawnedCount,
      collisionCandidates: collisionMergeCandidates,
      mergeHolds: mergeHolds,
      chainState: chainState,
      onEndGuidance: endGuidance,
      spawnNewBall: function (newStage, cx, cy, axis) {
        return spawnBallBody(newStage, cx, cy, true, 0, 0, {
          landed: true,
          isGuided: false,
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
          var dentA = Math.min(0.11, 0.026 + colDepth * 0.025 + (b.stage > a.stage ? 0.018 : 0));
          var dentB = Math.min(0.11, 0.026 + colDepth * 0.025 + (a.stage > b.stage ? 0.018 : 0));
          Kaeru.Jelly.addContactDent(a.jelly, ang, dentA);
          Kaeru.Jelly.addContactDent(b.jelly, ang + Math.PI, dentB);
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          if (ball.mergedFlag) continue;
          var nWall = getPairNormalTowardOther(pair, ball, wall);
          var wallAng = Math.atan2(nWall.y, nWall.x);
          var wallDent = Math.min(0.11, 0.030 + colDepth * 0.025 + ball.stage * 0.006);
          Kaeru.Jelly.addContactDent(ball.jelly, wallAng, wallDent);
        }
      }
    }

    for (var i = 0; i < balls.length; i++) {
      var ba = balls[i];
      if (ba.mergedFlag) continue;

      var penBottom = ba.position.y + ba.circleRadius - (bowl.y1 - 4);
      if (penBottom > -0.5) {
        var depthB = Math.max(0.024, Math.min(0.11, (penBottom + 0.5) * 0.025 + ba.stage * 0.007));
        Kaeru.Jelly.addContactDent(ba.jelly, Math.PI * 0.5, depthB);
      }
      var penLeft = bowl.x0 + ba.circleRadius - ba.position.x;
      if (penLeft > -0.5) Kaeru.Jelly.addContactDent(ba.jelly, Math.PI, 0.035);
      var penRight = ba.position.x - (bowl.x1 - ba.circleRadius);
      if (penRight > -0.5) Kaeru.Jelly.addContactDent(ba.jelly, 0, 0.035);

      for (var j = i + 1; j < balls.length; j++) {
        var bb = balls[j];
        if (bb.mergedFlag || ba.stage === bb.stage) continue;
        var dx = bb.position.x - ba.position.x;
        var dy = bb.position.y - ba.position.y;
        var sumR = ba.circleRadius + bb.circleRadius;
        if (Math.abs(dx) > sumR + 0.6 || Math.abs(dy) > sumR + 0.6) continue;
        var dist = Math.hypot(dx, dy);
        if (dist <= sumR + 0.5) {
          var overlap = Math.max(0, sumR + 0.5 - dist);
          var ang2 = Math.atan2(dy, dx);
          Kaeru.Jelly.addContactDent(ba.jelly, ang2, Math.min(0.11, 0.022 + overlap * 0.024 + (bb.stage > ba.stage ? 0.018 : 0)));
          Kaeru.Jelly.addContactDent(bb.jelly, ang2 + Math.PI, Math.min(0.11, 0.022 + overlap * 0.024 + (ba.stage > bb.stage ? 0.018 : 0)));
        }
      }
    }
  }

  /**
   * 慈雨中の浮力（SPEC_V2 §8：浮く段階は1〜3に限定、水位33%、横ランダムなし）
   */
  function applyRainBuoyancy() {
    var env = Kaeru.Effects.getEnvState();
    if (!env.rainActive || env.waterRatio <= 0.01) return;
    var waterTopY = Kaeru.Effects.getRainWaterY(bowl);

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.mergedFlag || b.isGuided) continue;
      if (b.stage > Kaeru.RULES.JIU_MAX_FLOAT_STAGE) continue; // 段階1〜3のみ浮く
      if (b.position.y + b.circleRadius > waterTopY) {
        var st = Kaeru.STAGES[b.stage];
        var submergedRatio = Math.min(1, (b.position.y + b.circleRadius - waterTopY) / (b.circleRadius * 1.6));
        var upForce = b.mass * 0.00105 * st.buoyancy * submergedRatio;
        Body.applyForce(b, b.position, { x: 0, y: -upForce });
        b.rainLiftedUntil = simTime + 0.85;

        if (!rainFirstBubbleEmitted) {
          rainFirstBubbleEmitted = true;
          Kaeru.Effects.addBubbleParticles(b.position.x, b.position.y + b.circleRadius * 0.6);
          Kaeru.Audio.playBubble();
        }
      }
    }
  }

  /**
   * こぼれ判定＆ピンチ度計算（SPEC_V2 §5）
   * - 警戒線を連続2.5秒超えたら最上部1個がこぼれて -75点（減点上限8回、9回目以降は減点なし）
   * - こぼれ直後2.5秒は再判定停止、クールダウン満了をまたぐフレームでは満了後の時間だけ超過へ加算
   * - 警戒線超過の小刻みな震え（visualOverflowTimer）は減点用タイマーと分離し、クールダウン中も維持
   * - 減点後の総得点をジウの持続層へ即反映
   */
  function updateOverflow(simDt) {
    var i;
    var hadCooldown = spillCooldown > 0;
    var effectiveOverflowDt = simDt;
    if (spillCooldown > 0) {
      if (simDt <= spillCooldown) {
        spillCooldown = Math.max(0, spillCooldown - simDt);
        effectiveOverflowDt = 0;
      } else {
        effectiveOverflowDt = simDt - spillCooldown;
        spillCooldown = 0;
      }
    }

    // 最高位置の計算（ピンチ表現用）＆見た目震えタイマーの独立更新
    var minTopY = bowl.y1;
    for (i = 0; i < balls.length; i++) {
      var bt = balls[i];
      if (bt.mergedFlag || bt.isGuided || !bt.landed) {
        bt.visualOverflowTimer = 0;
        continue;
      }
      var ty = bt.position.y - bt.circleRadius;
      if (ty < minTopY) minTopY = ty;
      if (ty < bowl.dangerY) {
        bt.visualOverflowTimer = Math.min(Kaeru.RULES.OVERFLOW_GRACE_SEC, (bt.visualOverflowTimer || 0) + simDt);
      } else {
        bt.visualOverflowTimer = 0;
      }
    }
    var dangerSpan = Math.max(1, bowl.y1 - bowl.dangerY);
    var heightRatio = Math.max(0, (bowl.y1 - minTopY) / dangerSpan);
    Kaeru.JiuAnim.setPinchState(heightRatio, jiuUnlocked && !jiuUsed);

    if (Kaeru.Effects.isRainActive() || Kaeru.Effects.isGrandChorusActive() || effectiveOverflowDt <= 0) {
      for (i = 0; i < balls.length; i++) {
        balls[i].overflowTimer = 0;
      }
      return { heightRatio: heightRatio, spilled: false };
    }

    // クールダウン満了をまたいだフレームでは一度超過をリセットしてから満了後の時間のみ加算
    if (hadCooldown) {
      for (i = 0; i < balls.length; i++) {
        balls[i].overflowTimer = 0;
      }
    }

    var candidateToSpill = null;
    var bestTopY = Infinity;

    for (i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.mergedFlag || b.inMergeHold || b.isGuided || !b.landed) {
        b.overflowTimer = 0;
        continue;
      }
      var topY = b.position.y - b.circleRadius;
      if (topY < bowl.dangerY) {
        b.overflowTimer += effectiveOverflowDt;
        if (b.overflowTimer >= Kaeru.RULES.OVERFLOW_GRACE_SEC - 1e-9) {
          if (!candidateToSpill || topY < bestTopY || (topY === bestTopY && b.id < candidateToSpill.id)) {
            candidateToSpill = b;
            bestTopY = topY;
          }
        }
      } else {
        b.overflowTimer = 0;
      }
    }

    if (candidateToSpill) {
      World.remove(engine.world, candidateToSpill);
      var idx = balls.indexOf(candidateToSpill);
      if (idx !== -1) balls.splice(idx, 1);

      spillCount++;
      var penalized = false;
      Kaeru.Effects.addSpilledBallVisual(candidateToSpill.position.x, candidateToSpill.position.y, candidateToSpill.stage, bowl);
      Kaeru.Audio.playSpill();
      Kaeru.JiuAnim.onSpill();

      if (spillPenaltyCount < Kaeru.RULES.OVERFLOW_PENALTY_MAX_COUNT) {
        spillPenaltyCount++;
        penalized = true;
        score -= Kaeru.RULES.OVERFLOW_PENALTY;
        displayedScore = Math.min(displayedScore, score);
        Kaeru.JiuAnim.recordScore(score, -Kaeru.RULES.OVERFLOW_PENALTY);
        Kaeru.Effects.addScorePopup(candidateToSpill.position.x, bowl.dangerY, -Kaeru.RULES.OVERFLOW_PENALTY, 1);
      }
      spillLog.push({
        step: physicsStepCount,
        simTime: simTime,
        stage: candidateToSpill.stage,
        penalized: penalized
      });

      // こぼれ後2.5秒は再判定停止（SPEC_V2 §5）
      spillCooldown = Kaeru.RULES.OVERFLOW_COOLDOWN_SEC;
      for (i = 0; i < balls.length; i++) {
        balls[i].overflowTimer = 0;
      }
      updateHUD();
      return { heightRatio: heightRatio, spilled: true };
    }
    return { heightRatio: heightRatio, spilled: false };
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
      if (a.mergedFlag) continue;
      for (var j = i + 1; j < balls.length; j++) {
        var b = balls[j];
        if (b.mergedFlag || a.stage !== b.stage) continue;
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
   * 試合結果確定＆終幕シーケンス開始（SPEC_V2 §5, §9）
   * - 大合唱があった場合：カーテンコール（約2秒・スキップ可）→ 終幕
   * - 終幕：全玉ぷるん(0.6s) → 惜しかったペア(0.6s) → ジウひと息(0.55s) → リザルト
   * - 再戦ボタンは全終幕中いつでも即押せる
   */
  function enterEndingJelly() {
    phase = "ending_jelly";
    endingPhaseTimer = Kaeru.RULES.ENDING_JELLY_SEC;
    if (Kaeru.JiuAnim && Kaeru.JiuAnim.endCurtainCall) {
      Kaeru.JiuAnim.endCurtainCall();
    }
    for (var i = 0; i < balls.length; i++) {
      if (balls[i].jelly) {
        Kaeru.Jelly.triggerPopBounce(balls[i].jelly, 0.20);
        Kaeru.Jelly.triggerSquash(balls[i].jelly, -Math.PI * 0.5, 0.14);
      }
    }
    Kaeru.Audio.playFinishChime();
  }

  function safeRecordMatchResult(dateKey, sc, maxSt) {
    try {
      return Kaeru.Storage.recordMatchResult(dateKey, sc, maxSt);
    } catch (e) {
      return {
        prevBestScore: 0,
        bestScore: Math.max(0, Math.round(sc || 0)),
        bestStage: maxSt || 1,
        isNewRecord: false,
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
      if (typeof dailyBenchmarkScore === "number") {
        resultBenchmarkEl.textContent = "今日の目安点: " + dailyBenchmarkScore.toLocaleString() + "点";
      } else if (benchmarkComputing) {
        resultBenchmarkEl.textContent = "今日の目安点: 計算中...";
      } else {
        resultBenchmarkEl.textContent = "今日の目安点: ---";
      }
    }

    if (!closenessMsgEl) return;
    closenessMsgEl.classList.remove("is-record");
    if (stats.isNewRecord && stats.prevBestScore > 0) {
      closenessMsgEl.classList.add("is-record");
      closenessMsgEl.textContent = "NEW RECORD! +" + (score - stats.prevBestScore).toLocaleString() + "点";
    } else if (stats.prevBestScore > 0 && score >= stats.prevBestScore * 0.85 && score < stats.prevBestScore) {
      closenessMsgEl.textContent = "自己ベストまで あと " + (stats.prevBestScore - score).toLocaleString() + "点！";
    } else if (maxStageReached === 7) {
      closenessMsgEl.classList.add("is-record");
      closenessMsgEl.textContent = "全7種制覇・大合唱達成！";
    } else if (typeof dailyBenchmarkScore === "number") {
      if (score >= dailyBenchmarkScore) {
        closenessMsgEl.classList.add("is-record");
        closenessMsgEl.textContent = "今日の目安点（" + dailyBenchmarkScore.toLocaleString() + "点）クリア！";
      } else {
        closenessMsgEl.textContent = "今日の目安点（" + dailyBenchmarkScore.toLocaleString() + "点）まで あと" + (dailyBenchmarkScore - score).toLocaleString() + "点！";
      }
    } else if (benchmarkComputing) {
      closenessMsgEl.textContent = "今日の目安点を計算中…（このまま再戦できます）";
    } else {
      closenessMsgEl.textContent = "60球のビオトープ完成！";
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
        // 外部テスト等で computeDailyBenchmarkScore が差し替えられている場合はそれを非同期実行
        if (
          Kaeru.InitialBoard.computeDailyBenchmarkScore !== Kaeru.InitialBoard._defaultComputeDailyBenchmarkScore
        ) {
          var customVal = Kaeru.InitialBoard.computeDailyBenchmarkScore(Matter, bowl, dateKey);
          dailyBenchmarkScore = typeof customVal === "number" && isFinite(customVal) ? Math.round(customVal) : null;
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
          dailyBenchmarkScore = benchmarkJob.score;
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
    collisionMergeCandidates.length = 0;
    for (var mh = 0; mh < mergeHolds.length; mh++) {
      if (mergeHolds[mh].bodyA) mergeHolds[mh].bodyA.inMergeHold = false;
      if (mergeHolds[mh].bodyB) mergeHolds[mh].bodyB.inMergeHold = false;
    }
    mergeHolds.length = 0;
    Kaeru.Effects.clearPresentationQueue();
    syncDisplayedScore();
    Kaeru.Effects.cancelPendingMerges();
    windup.active = false;
    windup.timer = 0;
    windup.progress = 0;
    windup.stage = null;
    Kaeru.JiuAnim.setWindup(false, 0);

    finalMatchStats = safeRecordMatchResult(dailyData.dateKey, score, maxStageReached);

    if (capturedFrameRank < SNAPSHOT_RANK.normal) {
      requestSnapshot("normal", "今日のビオトープ");
      try {
        render(performance.now() / 1000);
        captureCanvasFrameAfterRender();
      } catch (e) {}
    }

    if (quickRetryBtn) quickRetryBtn.classList.remove("hidden");
    scheduleFinalShareCardBuild(matchId);

    // 大合唱発生時に未出現3球以下だった試合のみ、大合唱完走後・終幕前にカーテンコールを再生
    if (grandChorusOccurred && grandChorusCurtainEligible) {
      phase = "curtain_call";
      Kaeru.JiuAnim.onCurtainCallStart();
      Kaeru.Audio.playCurtainCall();
      var ccMatchId = matchId;
      Kaeru.Effects.startCurtainCall(function () {
        if (matchId === ccMatchId && phase === "curtain_call") {
          enterEndingJelly();
        }
      });
    } else {
      enterEndingJelly();
    }
  }

  function showResultModal() {
    phase = "result";
    Kaeru.Effects.setNearPairGlow(null);
    if (quickRetryBtn) quickRetryBtn.classList.add("hidden");

    var stats = finalMatchStats || safeRecordMatchResult(dailyData.dateKey, score, maxStageReached);
    finalMatchStats = stats;

    // 成績と再戦ボタンを最優先で即座に表示する（目安点計算・画像生成の障害で絶対に塞がない）
    dailyRunBadgeEl.textContent = "今日 " + stats.todayRunNumber + "回目";
    resultReasonEl.textContent = finishReason || "60球おつかれさま！";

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
    resultBestEl.textContent = "自己ベスト: " + stats.bestScore.toLocaleString();

    if (shareSnapshot.dataUrl && sharePreviewImg) {
      sharePreviewImg.src = shareSnapshot.dataUrl;
    }
    shareCaptionEl.textContent = shareSnapshot.caption;
    shareFeedbackEl.textContent = "";

    soundNudgeEl.classList.toggle("hidden", Kaeru.Audio.isAudible());
    updateResultBenchmarkUI(stats);
    resultOverlay.classList.remove("hidden");

    // 目安点とシェア画像生成を独立した非同期・失敗隔離処理として走らせる
    var curMatchId = matchId;
    if (dailyBenchmarkScore === null) {
      try {
        var cachedBench = Kaeru.Storage.getDailyBenchmark(dailyData.dateKey, Kaeru.RULES.RULE_VERSION);
        if (cachedBench !== null) {
          dailyBenchmarkScore = cachedBench;
          updateResultBenchmarkUI(stats);
        } else {
          startAsyncDailyBenchmark(curMatchId, dailyData.dateKey, stats);
        }
      } catch (e) {
        startAsyncDailyBenchmark(curMatchId, dailyData.dateKey, stats);
      }
    }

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

  function startNewMatch(withWipe, customDateKey, deckCountsOverride) {
    matchId++;
    cancelActivePointer();
    cancelPendingBenchmarkJob();
    benchmarkError = null;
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

    resultOverlay.classList.add("hidden");
    if (quickRetryBtn) quickRetryBtn.classList.add("hidden");
    discoveryBannerEl.classList.remove("visible");
    chorusBannerEl.classList.remove("visible");
    chorusBannerEl.classList.remove("is-lifetime-new");

    Kaeru.Effects.reset();
    Kaeru.Audio.stopRainLoop();
    if (Kaeru.Audio.resetBeatClock) Kaeru.Audio.resetBeatClock(0);
    Kaeru.Jiu.reset(jiuSpeechEl);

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
      tripleSquashPairCount: 0
    };
    rebuildWalls();
    setupPhysicsCollisions();

    dailyData = Kaeru.createDailyRunData(customDateKey, deckCountsOverride);
    initialBoardInfo = Kaeru.InitialBoard.generate(Matter, bowl, dailyData);
    try {
      dailyBenchmarkScore = Kaeru.Storage.getDailyBenchmark(dailyData.dateKey, Kaeru.RULES.RULE_VERSION);
    } catch (e) {
      dailyBenchmarkScore = null;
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
    windup = { active: false, timer: 0, progress: 0, stage: null, spawnX: dailyData.spawnXs[0] };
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

    spillCount = 0;
    spillPenaltyCount = 0;
    spillCooldown = 0;

    // 初期盤面には段階1〜4が存在するため、進化バーは1から開始（合体で生まれた種で進行）
    maxStageReached = 1;
    matchFirstSeen = { 1: true };
    seenCountInMatch = { 1: 1 };

    if (guideHintEl) {
      guideHintEl.textContent = "沈む間に左右へそっと導いて合体！";
      guideHintEl.classList.remove("hidden");
    }

    jiuUsed = false;
    jiuUnlocked = false;
    rainFirstBubbleEmitted = false;
    encoreActive = false;
    grandChorusOccurred = false;
    grandChorusCurtainEligible = false;
    chorusMemberIds = [];

    matchFinalized = false;
    finalMatchStats = null;
    phase = "opening";
    settleState = { settleElapsed: 0, settleQuiet: 0, finalLandedObserved: false };
    settleQuietTimer = 0;
    settleElapsedTimer = 0;
    finalLandedObserved = false;
    endingPhaseTimer = 0;
    finishReason = "";

    capturedFrameCanvas = null;
    capturedFrameRank = 0;
    capturedFrameKind = "normal";
    capturedFrameCaption = "今日のビオトープ";
    pendingSnapshotRequest = null;
    shareSnapshot = { dataUrl: null, kind: "normal", caption: "今日のビオトープ", score: 0, maxStage: 1 };

    Kaeru.JiuAnim.setRemainingBalls(Kaeru.RULES.TOTAL_BALLS);
    Kaeru.JiuAnim.onOpeningCue();
    Kaeru.Audio.playOpeningCue();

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
      Kaeru.JiuAnim.update(realDt);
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

      render(nowMs / 1000, nowMs);
      requestAnimationFrame(tick);
      return;
    }

    // 2. 大合唱で停止する物理時計(simTime)から独立した300秒安全上限時計＆慈雨解禁（実時間監視）
    if (phase === "playing" || phase === "settling") {
      elapsedMatchMs += rawWallMs;

      if (!jiuUnlocked && firstMergeDone && elapsedMatchMs >= Kaeru.RULES.JIU_UNLOCK_SEC * 1000) {
        jiuUnlocked = true;
        Kaeru.Audio.playRainUnlock();
        if (jiuRainBtn) {
          jiuRainBtn.classList.remove("unlock-pop");
          void jiuRainBtn.offsetWidth;
          jiuRainBtn.classList.add("unlock-pop");
        }
        updateHUD();
      }

      if (!safetyCapTriggered && elapsedMatchMs >= Kaeru.RULES.SAFETY_TIME_LIMIT_SEC * 1000) {
        safetyCapTriggered = true;
        // 到達時に次球を即座に禁止（独立フラグ windup をキャンセル）。落下中の1球と進行中の必須演出だけは完了させる
        if (windup.active) {
          windup.active = false;
          windup.timer = 0;
          windup.progress = 0;
          windup.stage = null;
          Kaeru.JiuAnim.setWindup(false, 0);
        }
        if (phase === "playing") {
          phase = "settling";
          settleState.settleQuiet = 0;
          settleState.settleElapsed = 0;
          settleState.finalLandedObserved = false;
          settleQuietTimer = 0;
          settleElapsedTimer = 0;
          finalLandedObserved = false;
          finishReason = "おつかれさま！（上限到達）";
        }
      }
    }

    // 3. 固定物理ステップ（合体・因果タグ・0.30s保護・出現・こぼれ・終局静穏待ちをすべて同一ステップ時計で進める）
    var ranPhysicsDt = 0;
    var enteredEndingThisFrame = false;

    if (timeScale > 0 && (phase === "playing" || phase === "settling")) {
      accumMs += Math.min(rawWallMs, 80) * timeScale;
      var maxSub = 4;
      while (accumMs + 1e-6 >= STEP_MS && maxSub-- > 0 && (phase === "playing" || phase === "settling")) {
        physicsStepCount++;
        simTime += STEP_SEC;
        playClockSec += STEP_SEC;
        ranPhysicsDt += STEP_SEC;
        grandChorusStartedInStep = false;

        applyGuidedBallMotion();
        applyRainBuoyancy();
        Engine.update(engine, STEP_MS);
        monitorPhysicsHealth();
        processCollisionMergeCandidates();

        // 大合唱が物理ステップ内で始まった場合、そのステップの確定処理完了でサブステップループを抜け、
        // 同じ描画フレームの残りで盤面を進めない
        if (grandChorusStartedInStep || Kaeru.Effects.isGrandChorusActive()) {
          accumMs = 0;
          break;
        }

        if (phase === "playing") {
          updateAutoSpawner();
        }
        updateOverflow(STEP_SEC);

        if (phase === "settling") {
          var mandatoryBusy =
            Kaeru.Effects.isGrandChorusActive() ||
            Kaeru.Effects.isRainActive() ||
            Kaeru.Effects.isPetitChorusActive() ||
            mergeHolds.length > 0 ||
            collisionMergeCandidates.length > 0;
          var settleRes = Kaeru.MatchCore.stepSettlingState(settleState, STEP_SEC, {
            hasGuidedBall: !!(guidedBall && !guidedBall.mergedFlag && guidedBall.isGuided && balls.indexOf(guidedBall) !== -1),
            lastSpawnedBall: lastSpawnedBall,
            balls: balls,
            mandatoryBusy: mandatoryBusy
          });
          settleQuietTimer = settleState.settleQuiet;
          settleElapsedTimer = settleState.settleElapsed;
          finalLandedObserved = settleState.finalLandedObserved;
          if (settleRes.shouldFinalize) {
            finishStep = physicsStepCount;
            finalizeMatch();
            enteredEndingThisFrame = true;
            accumMs = 0;
            break;
          }
        }

        accumMs = Math.max(0, accumMs - STEP_MS);
      }
    } else {
      accumMs = 0;
      if ((phase === "playing" || phase === "settling") && Kaeru.Effects.isGrandChorusActive()) {
        // 大合唱中は物理を停止しつつ出現時計と最終着地後上限時計のみ進行（目安点と一致）
        playClockSec += realDt;
        if (phase === "settling") {
          Kaeru.MatchCore.stepSettlingState(settleState, realDt, {
            hasGuidedBall: !!(guidedBall && !guidedBall.mergedFlag && guidedBall.isGuided && balls.indexOf(guidedBall) !== -1),
            lastSpawnedBall: lastSpawnedBall,
            balls: balls,
            mandatoryBusy: true
          });
          settleQuietTimer = settleState.settleQuiet;
          settleElapsedTimer = settleState.settleElapsed;
          finalLandedObserved = settleState.finalLandedObserved;
        }
      }
    }

    // 4. プルン・演出・ジウ更新
    if (phase === "playing" || phase === "settling") {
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

      Kaeru.JiuAnim.update(realDt);
      Kaeru.Jelly.clearContacts(balls);
      updateContactDents();
    } else if (!enteredEndingThisFrame && (phase === "curtain_call" || phase === "ending_jelly" || phase === "ending_pair" || phase === "ending_sigh")) {
      Kaeru.Jelly.stepAll(balls, realDt);
      Kaeru.Effects.updateVisualOnly(realDt);
      Kaeru.JiuAnim.update(realDt);

      // 5. 終幕フェーズ進行
      if (phase === "ending_jelly") {
        endingPhaseTimer -= realDt;
        if (endingPhaseTimer <= 0) {
          phase = "ending_pair";
          endingPhaseTimer = Kaeru.RULES.ENDING_PAIR_SEC;
          Kaeru.Effects.setNearPairGlow(findNearSameStagePair());
        }
      } else if (phase === "ending_pair") {
        endingPhaseTimer -= realDt;
        if (endingPhaseTimer <= 0) {
          phase = "ending_sigh";
          endingPhaseTimer = Kaeru.RULES.ENDING_SIGH_SEC;
          Kaeru.Effects.setNearPairGlow(null);
          Kaeru.JiuAnim.onEndingSigh();
        }
      } else if (phase === "ending_sigh") {
        endingPhaseTimer -= realDt;
        if (endingPhaseTimer <= 0) {
          showResultModal();
        }
      }
    }

    render(nowMs / 1000, nowMs);
    captureCanvasFrameAfterRender();
    requestAnimationFrame(tick);
  }

  function render(nowSec, nowMs) {
    var rf0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
    Kaeru.Jelly.perfStats.resetFrame();
    var envState = Kaeru.Effects.getEnvState();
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

    // 2. 開幕演出の11玉描画
    if (phase === "opening") {
      for (var oi = 0; oi < openingVisualBalls.length; oi++) {
        var ob = openingVisualBalls[oi];
        var lt = Math.max(0, openingTimer - ob.delay);
        var u = Math.min(1, lt / 0.62);
        var ease = u < 1 ? 1 - Math.pow(1 - u, 3) : 1;
        var y = ob.startY + (ob.targetY - ob.startY) * ease;
        Kaeru.Jelly.drawBall(ctx, ob.targetX, y, ob.angle, ob.stage, ob.jelly, {});
      }
    }

    // 3. 盤面の玉（ぷるん＋接触へこみ＋光源固定ツヤ＋警戒超過時の独立した小刻み震え）
    var chorusBeatPhase = envState.grandBeatPhase || nowSec * 12;
    var isCurtain = phase === "curtain_call" || envState.curtainActive;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      var visTimer = b.visualOverflowTimer || 0;
      var trembleRatio = visTimer > 0.05 ? Math.min(1, visTimer / Kaeru.RULES.OVERFLOW_GRACE_SEC) : 0;
      Kaeru.Jelly.drawBall(ctx, b.position.x, b.position.y, b.angle, b.stage, b.jelly, {
        rainbowGlow: envState.rainbowGlow,
        trembleRatio: trembleRatio,
        nowSec: nowSec,
        bodyId: b.id,
        isGuided: b.isGuided,
        curtainCallReveal: isCurtain,
        chorusBeatPhase: chorusBeatPhase
      });
    }

    // 4. 合体中の2玉
    Kaeru.Effects.drawPendingMerges(ctx);

    // 5. 水鉢の外枠
    ctx.strokeStyle = envState.chorusDark > 0.2 ? "rgba(145, 220, 210, 0.85)" : "rgba(120, 170, 185, 0.95)";
    ctx.lineWidth = 3;
    Kaeru.Jiu.drawRoundedRectPath(ctx, bowl.x0, bowl.y0, bowl.w, bowl.h, bowl.radius);
    ctx.stroke();

    // 6. 各種演出（論理座標に一致させる）
    Kaeru.Effects.drawEffects(ctx, W, Kaeru.RULES.LOGICAL_HEIGHT, bowl, nowSec);

    ctx.restore();

    // 7. 表示座標系UI：ジウの玉かご（残り10〜1は実表示12.5 CSS px）＆予備動作玉
    ctx.save();
    ctx.translate(shake.x, shake.y);
    var remForBasket = Math.max(0, Kaeru.RULES.TOTAL_BALLS - spawnedCount);
    Kaeru.Jiu.drawBallBasket(
      ctx,
      displayBowl,
      remForBasket,
      Kaeru.RULES.TOTAL_BALLS,
      getUpcomingStages(11),
      pose,
      nowSec
    );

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

    // カーテンコール中はタップでスキップ可能（SPEC_V2 §9）
    if (phase === "curtain_call" && Kaeru.Effects.isCurtainCallActive()) {
      Kaeru.Effects.skipCurtainCall();
      return;
    }

    if (phase !== "playing" && phase !== "settling") return;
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
    });
  }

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

  if (quickRetryBtn) {
    quickRetryBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      Kaeru.Audio.unlock();
      startNewMatch(true);
    });
  }

  copyShareBtn.addEventListener("click", function () {
    var text = "『ジウちゃんのカエル玉』\nスコア: " + score.toLocaleString() + "点（最大: " + Kaeru.STAGES[maxStageReached].name + "）\n#" + dailyData.seedHex;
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
    a.download = "kaerudama_v2_" + dailyData.dateKey + ".png";
    a.click();
    shareFeedbackEl.textContent = "画像をダウンロードしました！";
  });

  // PCキーボード（左右キー誘導、↓キー急ぎ落とし、Rで慈雨 SPEC_V2 §3）
  global.addEventListener("keydown", function (e) {
    if (phase === "curtain_call" && Kaeru.Effects.isCurtainCallActive()) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        Kaeru.Effects.skipCurtainCall();
      }
      return;
    }
    if (phase !== "playing") return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keyLeft = true;
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keyRight = true;
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      if (!keyDown && guidedBall && guidedBall.isGuided && !guidedBall.fastDrop) {
        Kaeru.Audio.playFastDrop();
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
    var matchStarted = spawnedCount > 0 || score > 0 || (phase !== "opening" && phase !== "playing");
    if (!matchStarted && phase === "opening" && openingTimer < 0.2) {
      computeLayout(preferredLayoutH);
      startNewMatch(false);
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

  // テスト・自動検証用公開インターフェース
  Kaeru.Game = {
    getState: function () {
      return {
        H: H,
        W: W,
        preferredLayoutH: preferredLayoutH,
        phase: phase,
        spawnState: getDerivedSpawnState(),
        windupActive: windup.active,
        windup: Object.assign({}, windup),
        spawnedCount: spawnedCount,
        remainingBalls: Math.max(0, Kaeru.RULES.TOTAL_BALLS - spawnedCount),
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
        spillCount: spillCount,
        spillPenaltyCount: spillPenaltyCount,
        spillCooldown: spillCooldown,
        spillLog: spillLog.slice(),
        finishStep: finishStep,
        jiuUnlocked: jiuUnlocked,
        jiuUsed: jiuUsed,
        encoreActive: encoreActive,
        grandChorusOccurred: grandChorusOccurred,
        grandChorusCurtainEligible: grandChorusCurtainEligible,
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
        dailyBenchmarkScore: dailyBenchmarkScore,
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
    skipCurtainCall: function () { return Kaeru.Effects.skipCurtainCall(); },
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
        processCollisionMergeCandidates();
      }
    },
    findNearSameStagePair: findNearSameStagePair,
    buildFinalShareCard: buildFinalShareCard,
    setPreferredLayoutHeight: applyPreviewSizeSelection,
    updateViewportScale: updateViewportScale,
    updateOverflow: updateOverflow,
    finalizeMatch: finalizeMatch,
    forceGrandChorusFlag: function (flag, curtainEligible) {
      grandChorusOccurred = !!flag;
      grandChorusCurtainEligible = curtainEligible !== undefined ? !!curtainEligible : !!flag;
    },
    setSpawnedCountForTest: function (n) {
      spawnedCount = Math.max(0, Math.min(Kaeru.RULES.TOTAL_BALLS, n | 0));
      Kaeru.JiuAnim.setRemainingBalls(Math.max(0, Kaeru.RULES.TOTAL_BALLS - spawnedCount));
    }
  };

  function boot() {
    Kaeru.Sprites.initSync();
    var initH = global.innerHeight <= 590 ? 560 : 667;
    preferredLayoutH = initH;
    computeLayout(initH);
    updateSoundUI();
    startNewMatch(false);
    Kaeru.Sprites.preloadFrogs();
    if (!global.__KAERU_NO_AUTO_RAF__) {
      requestAnimationFrame(tick);
    }
  }

  boot();
})(window);
