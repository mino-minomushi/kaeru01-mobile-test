#!/usr/bin/env node
"use strict";

/**
 * 『ジウちゃんのカエル玉』v3.1 エンドレス・バランス計測スクリプト（balance_compare.js）
 *
 * BUILD_V31_BRIEF.md および REVIEW19_SYNTHESIS.md の計測・合格ゲート照合用。
 * 同一20日シード（2026-12-01 〜 2026-12-20）で以下を実行する（安全上限600球）：
 *   1. no_guide      : 無誘導（急ぎ落とし 0%、慈雨なし）
 *   2. average       : 平均（誤差つき標準誘導、急ぎ落とし 15%、慈雨あり）
 *   3. greedy        : 貪欲（高精度誘導、急ぎ落とし 30%、慈雨あり）
 *   4. all_fast_drop : 全球急ぎ落とし（平均誘導＋急ぎ落とし 100%、慈雨あり）
 *
 * 実行方法:
 *   node prototype_v31/balance_compare.js --step1   (SQUALL_ENABLED=false)
 *   node prototype_v31/balance_compare.js --step2   (SQUALL_ENABLED=true・デフォルト)
 *   node prototype_v31/balance_compare.js --json
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const vm = require("vm");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");

const ROOT = __dirname;
const STEP_MS = 1000 / 60;

// 同一の20日シード（2026-12-01 〜 2026-12-20）
const DATE_KEYS = Array.from({ length: 20 }, (_, i) => {
  const dt = new Date(Date.UTC(2026, 11, 1 + i));
  return dt.toISOString().slice(0, 10);
});

const STYLES = [
  {
    id: "no_guide",
    label: "無誘導 (急ぎ落とし 0%)",
    guideMode: "no_guide",
    fastDropRate: 0.0,
    immediateFastDrop: false,
    useRain: false
  },
  {
    id: "average",
    label: "平均 (誤差つき標準誘導・FD15%・慈雨あり)",
    guideMode: "average",
    fastDropRate: 0.15,
    immediateFastDrop: false,
    useRain: true
  },
  {
    id: "greedy",
    label: "貪欲 (高精度誘導・FD30%・慈雨あり)",
    guideMode: "greedy",
    fastDropRate: 0.30,
    immediateFastDrop: false,
    useRain: true
  },
  {
    id: "all_fast_drop",
    label: "全球急ぎ落とし (平均誘導＋FD100%・慈雨あり)",
    guideMode: "average",
    fastDropRate: 1.0,
    immediateFastDrop: true,
    useRain: true
  }
];

function createHeadlessEnv(squallEnabled) {
  const H = 667;
  const elementsById = {};

  function makeClassList() {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) set.delete(c);
          else set.add(c);
        } else if (force) set.add(c);
        else set.delete(c);
      },
      contains: (c) => set.has(c)
    };
  }

  const noop = () => {};
  const grad = { addColorStop: noop };
  const sharedCtx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    clearRect: noop,
    strokeRect: noop,
    drawImage: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setTransform: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad
  };

  function makeElement(tag, id) {
    const children = [];
    const el = {
      tagName: String(tag || "DIV").toUpperCase(),
      id: id || "",
      width: tag === "canvas" ? 375 : 0,
      height: tag === "canvas" ? H : 0,
      clientWidth: 375,
      clientHeight: H,
      offsetWidth: 100,
      textContent: "",
      innerHTML: "",
      src: "",
      disabled: false,
      dataset: {},
      style: { setProperty: noop, getPropertyValue: () => "" },
      classList: makeClassList(),
      children,
      appendChild(child) { children.push(child); return child; },
      querySelectorAll: (sel) => (sel === ".evo-dot" ? children : []),
      addEventListener: noop,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: H, right: 375, bottom: H }),
      getContext: () => sharedCtx,
      toDataURL: () => "data:image/png;base64,MOCK"
    };
    if (id) elementsById[id] = el;
    return el;
  }

  const ids = [
    ["canvas", "gameCanvas"],
    ["canvas", "nextCanvas"],
    ["main", "phoneShell"],
    ["div", "gameStage"],
    ["div", "waterWipe"],
    ["div", "scoreValue"],
    ["div", "evoBar"],
    ["div", "jiuSpeech"],
    ["div", "discoveryBanner"],
    ["span", "discoveryName"],
    ["div", "chorusBanner"],
    ["div", "rainBtnWrap"],
    ["span", "rainChargeRing"],
    ["span", "rainChargeFill"],
    ["span", "rainDropIcon"],
    ["button", "jiuRainBtn"],
    ["span", "jiuRainSub"],
    ["div", "guideHint"],
    ["button", "soundToggle"],
    ["span", "soundIcon"],
    ["span", "seedLabel"],
    ["button", "quickRetryBtn"],
    ["section", "resultOverlay"],
    ["span", "dailyRunBadge"],
    ["span", "resultReason"],
    ["div", "paradeRow"],
    ["div", "heroFrogBox"],
    ["div", "heroSpecies"],
    ["span", "resultScore"],
    ["div", "resultBest"],
    ["div", "resultBenchmark"],
    ["span", "resultBalls"],
    ["span", "resultTime"],
    ["span", "resultChorusCount"],
    ["div", "closenessMsg"],
    ["img", "sharePreviewImg"],
    ["div", "shareCaption"],
    ["button", "copyShareBtn"],
    ["button", "saveImgBtn"],
    ["div", "shareFeedback"],
    ["div", "soundNudge"],
    ["button", "retryBtn"]
  ];
  for (const [tag, id] of ids) makeElement(tag, id);

  let fakeNowMs = 0;
  const storageMap = new Map();

  const sandbox = {
    console,
    innerWidth: 375,
    innerHeight: H,
    devicePixelRatio: 1,
    __KAERU_NO_AUTO_RAF__: true,
    navigator: { userAgent: "BalanceCompareV30" },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
      clear: () => storageMap.clear()
    },
    performance: { now: () => fakeNowMs },
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    clearTimeout: noop,
    Image: class MockImage {
      constructor() {
        this.width = 960;
        this.height = 1200;
        this._src = "";
      }
      set src(v) {
        this._src = v;
        if (typeof this.onload === "function") this.onload();
      }
      get src() { return this._src; }
    },
    HTMLImageElement: function MockHTMLImageElement() {},
    document: {
      hidden: false,
      activeElement: null,
      getElementById: (id) => elementsById[id] || null,
      createElement: (tag) => makeElement(tag, ""),
      querySelectorAll: () => [],
      addEventListener: noop
    },
    addEventListener: noop
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;

  const ctx = vm.createContext(sandbox);
  const scripts = [
    "js/config.js",
    "js/sprites.js",
    "vendor/matter.min.js",
    "js/initial_board.js",
    "js/audio.js",
    "js/jelly.js",
    "js/jiu_anim.js",
    "js/jiu.js",
    "js/effects.js",
    "js/game.js"
  ];
  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(ROOT, rel), "utf8");
    vm.runInContext(code, ctx, { filename: rel });
  }

  // ボット計測の安全上限は600球（REVIEW16_SYNTHESIS / REVIEW19_SYNTHESIS）
  sandbox.Kaeru.RULES.SAFETY_MAX_BALLS = sandbox.Kaeru.RULES.BOT_SAFETY_MAX_BALLS || 600;
  if (squallEnabled !== undefined) {
    sandbox.Kaeru.RULES.SQUALL_ENABLED = !!squallEnabled;
  }

  // 描画を無効化して物理・ルールを厳密に高速実行
  sandbox.Kaeru.Jiu.drawBackground = noop;
  sandbox.Kaeru.Jiu.drawBallBasket = noop;
  sandbox.Kaeru.Jiu.drawLifeLeaves = noop;
  sandbox.Kaeru.Jiu.drawWindupBall = noop;
  sandbox.Kaeru.Jiu.drawRoundedRectPath = noop;
  sandbox.Kaeru.Jelly.drawBall = noop;
  if (sandbox.Kaeru.Effects.drawPendingMerges) sandbox.Kaeru.Effects.drawPendingMerges = noop;
  if (sandbox.Kaeru.Effects.drawMergeAfterimages) sandbox.Kaeru.Effects.drawMergeAfterimages = noop;
  if (sandbox.Kaeru.Effects.drawSquallOverlay) sandbox.Kaeru.Effects.drawSquallOverlay = noop;
  sandbox.Kaeru.Effects.drawEffects = noop;
  sandbox.Kaeru.Sprites.drawNextTwoToCanvas = noop;

  return {
    Kaeru: sandbox.Kaeru,
    resetClock() {
      fakeNowMs = 0;
    },
    step(ms) {
      fakeNowMs += ms;
      sandbox.Kaeru.Game.tick(fakeNowMs);
    }
  };
}

function pickTargetX(Kaeru, guideMode, guidedBall, balls, bowl, maxTravel, rnd) {
  if (guideMode === "no_guide") return null;

  const reach = guideMode === "average" ? maxTravel * 0.55 : maxTravel;
  const sx = guidedBall.spawnOriginX;
  const stage = guidedBall.stage;

  // 苔玉は同種合体しないため、到達範囲内の低い谷へ逃がす（平均は誤差つき・貪欲は高精度）
  if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
    const rMoss = Kaeru.MOSS_SPEC ? Kaeru.MOSS_SPEC.radius : 26;
    const minX = Math.max(bowl.x0 + rMoss + 4, sx - reach);
    const maxX = Math.min(bowl.x1 - rMoss - 4, sx + reach);
    const samples = guideMode === "average" ? 5 : 9;
    let bestX = sx;
    let bestSurfaceY = -Infinity;
    for (let si = 0; si < samples; si++) {
      const cx = samples === 1 ? sx : minX + ((maxX - minX) * si) / (samples - 1);
      let topY = bowl.y1;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b || b === guidedBall || b.mergedFlag || !b.landed) continue;
        if (Math.abs(b.position.x - cx) < b.circleRadius + rMoss * 0.85) {
          const ty = b.position.y - b.circleRadius;
          if (ty < topY) topY = ty;
        }
      }
      if (topY > bestSurfaceY) {
        bestSurfaceY = topY;
        bestX = cx;
      }
    }
    return guideMode === "average" ? bestX + (rnd() - 0.5) * 26 : bestX;
  }

  let best = null;
  let bestY = Infinity;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b === guidedBall || b.mergedFlag || !b.landed || b.isMoss) continue;
    if (b.stage !== stage) continue;
    if (Math.abs(b.position.x - sx) <= reach) {
      if (b.position.y < bestY) {
        bestY = b.position.y;
        best = b;
      }
    }
  }

  if (!best) return null;
  if (guideMode === "average") {
    return best.position.x + (rnd() - 0.5) * 26;
  }
  return best.position.x;
}

function shouldBotTriggerRain(Kaeru, st, bowl) {
  if (!st.jiuUnlocked || st.jiuStock < 1) return false;
  if (Kaeru.Effects.isRainActive() || Kaeru.Effects.isGrandChorusActive()) return false;
  const heightRatio = Kaeru.Game.getCurrentStackHeightRatio();
  if (heightRatio >= 0.72) return true;
  const balls = Kaeru.Game.getBalls();
  let buriedSmall = 0;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (!b.mergedFlag && !b.isGuided && !b.isMoss && b.stage <= 3 && b.position.y > bowl.y0 + bowl.h * 0.58) {
      buriedSmall++;
    }
  }
  return buriedSmall >= 4 && heightRatio >= 0.55;
}

function runSingleMatch(env, dateKey, style) {
  const { Kaeru } = env;
  env.resetClock();
  Kaeru.Game.startNewMatch(false, dateKey);

  const initSt = Kaeru.Game.getState();
  const bowl = Kaeru.Game.getBowl();
  const maxTravel = bowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
  const styleRnd = Kaeru.mulberry32((initSt.dailyData.seed ^ 0x9e3779b9) >>> 0);
  const fdRnd = Kaeru.mulberry32((initSt.dailyData.seed ^ 0x517cc1b7) >>> 0);

  // 開幕演出（1.5s）を60Hzで消化
  for (let i = 0; i < 95; i++) {
    env.step(STEP_MS);
    if (Kaeru.Game.getState().phase === "playing") break;
  }

  let trackedBallId = null;
  let trackedTargetX = null;
  let trackedWantFastDrop = false;
  let trackedFastDropSent = false;
  let trackedSpawnClock = 0;
  let fastDropUsedCount = 0;

  // 最大1,200秒相当（安全上限600球到達またはゲームオーバーで終了）
  const maxFrames = 60 * 1200;
  for (let f = 0; f < maxFrames; f++) {
    const st = Kaeru.Game.getState();
    if (st.phase === "result") break;

    if (st.phase === "playing") {
      if (style.useRain && f % 15 === 0 && shouldBotTriggerRain(Kaeru, st, bowl)) {
        Kaeru.Game.triggerJiuRain();
      }
      const gb = st.guidedBall;
      if (gb && gb.isGuided) {
        if (gb.id !== trackedBallId) {
          trackedBallId = gb.id;
          trackedTargetX = pickTargetX(Kaeru, style.guideMode, gb, Kaeru.Game.getBalls(), bowl, maxTravel, styleRnd);
          trackedWantFastDrop = style.fastDropRate >= 1.0 ? true : style.fastDropRate > 0 ? fdRnd() < style.fastDropRate : false;
          trackedFastDropSent = false;
          trackedSpawnClock = st.playClockSec;
        }
        let triggerFD = false;
        if (trackedWantFastDrop && !trackedFastDropSent) {
          const elapsed = st.playClockSec - trackedSpawnClock;
          const aligned = trackedTargetX === null || Math.abs(gb.position.x - trackedTargetX) <= 16;
          if (style.immediateFastDrop || (aligned && elapsed >= 0.15) || elapsed >= 0.45) {
            triggerFD = true;
            trackedFastDropSent = true;
            fastDropUsedCount++;
          }
        }
        if (trackedTargetX !== null) {
          Kaeru.Game.setGuidePointer(true, trackedTargetX, triggerFD);
        } else if (triggerFD) {
          Kaeru.Game.setGuidePointer(true, gb.position.x, true);
        } else {
          Kaeru.Game.setGuidePointer(false);
        }
      } else {
        trackedBallId = null;
        trackedTargetX = null;
        trackedWantFastDrop = false;
        trackedFastDropSent = false;
        Kaeru.Game.setGuidePointer(false);
      }
    } else {
      Kaeru.Game.setGuidePointer(false);
    }

    env.step(STEP_MS);
  }

  const endSt = Kaeru.Game.getState();
  const rainScoreRatioPct = endSt.score > 0 ? (endSt.rainAttributedScore / endSt.score) * 100 : 0;
  const finishCode = endSt.finishCode || (endSt.safetyCapTriggered ? "safety_cap" : (endSt.lives <= 0 ? "life_depleted" : "unfinished"));

  return {
    dateKey,
    styleId: style.id,
    phase: endSt.phase,
    ended: endSt.phase === "result",
    finishCode,
    finishReason: endSt.finishReason || "",
    spawnedCount: endSt.spawnedCount,
    maxStage: endSt.maxStageReached,
    grandChorusCount: endSt.grandChorusCount || 0,
    departureCount: endSt.departureCount || 0,
    lifeRecoverCount: endSt.lifeRecoverCount || 0,
    mossSpawnedCount: endSt.mossSpawnedCount || 0,
    mossReplacedCount: endSt.mossReplacedCount || 0,
    mossBloomedCount: endSt.mossBloomedCount || 0,
    mossWeatheredCount: endSt.mossWeatheredCount || 0,
    mossBloomScore: endSt.mossBloomScore || 0,
    squallTriggerCount: endSt.squallTriggerCount || 0,
    squallHalvedCount: endSt.squallHalvedCount || 0,
    squallBallsDropped: endSt.squallBallsDropped || 0,
    score: endSt.score,
    rainAttributedScore: endSt.rainAttributedScore || 0,
    rainScoreRatioPct,
    jiuUseCount: endSt.jiuUseCount || 0,
    playTimeSec: endSt.elapsedMatchMs / 1000,
    lives: endSt.lives,
    spillCount: endSt.spillCount,
    safetyCapTriggered: endSt.safetyCapTriggered,
    fastDropUsedCount,
    physicsHealth: endSt.physicsHealth || { abnormalVelocityCount: 0, tunnelCount: 0, tripleSquashPairCount: 0 }
  };
}

function percentile(values, p) {
  if (!values || values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function median(values) {
  return percentile(values, 0.5);
}

function summarizeGroup(rows) {
  const stageDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  for (const r of rows) {
    stageDist[r.maxStage] = (stageDist[r.maxStage] || 0) + 1;
  }
  const scores = rows.map((r) => r.score);
  const balls = rows.map((r) => r.spawnedCount);
  const times = rows.map((r) => r.playTimeSec);
  const spills = rows.map((r) => r.spillCount);
  const chorusCounts = rows.map((r) => r.grandChorusCount);
  const rainUses = rows.map((r) => r.jiuUseCount);
  const rainRatios = rows.map((r) => r.rainScoreRatioPct);

  const totalScoreSum = scores.reduce((a, b) => a + b, 0);
  const totalRainScoreSum = rows.reduce((a, r) => a + (r.rainAttributedScore || 0), 0);
  const aggregateRainScorePct = totalScoreSum > 0 ? (totalRainScoreSum / totalScoreSum) * 100 : 0;

  let abnormalVelTotal = 0;
  let tunnelTotal = 0;
  let tripleSquashTotal = 0;
  let endedCount = 0;
  let under150Count = 0;

  for (const r of rows) {
    abnormalVelTotal += r.physicsHealth.abnormalVelocityCount || 0;
    tunnelTotal += r.physicsHealth.tunnelCount || 0;
    tripleSquashTotal += r.physicsHealth.tripleSquashPairCount || 0;
    if (r.ended) endedCount++;
    if (r.playTimeSec < 150) under150Count++;
  }

  const safetyCapDays = rows.filter((r) => r.finishCode === "safety_cap" || r.safetyCapTriggered).length;
  const lifeDepletedDays = rows.filter((r) => r.finishCode === "life_depleted").length;
  const unfinishedDays = rows.length - safetyCapDays - lifeDepletedDays;
  const finishReasonCounts = {
    life_depleted: lifeDepletedDays,
    safety_cap: safetyCapDays,
    unfinished: unfinishedDays
  };

  return {
    days: rows.length,
    endedCount,
    lifeDepletedDays,
    safetyCapDays,
    unfinishedDays,
    finishReasonCounts,
    under150Count,
    stageDist,
    grandDays: rows.filter((r) => r.grandChorusCount > 0).length,
    grandRatePct: (rows.filter((r) => r.grandChorusCount > 0).length / rows.length) * 100,
    grandCountMean: chorusCounts.reduce((a, b) => a + b, 0) / rows.length,
    scoreMedian: median(scores),
    scoreMean: totalScoreSum / rows.length,
    scoreP10: percentile(scores, 0.10),
    scoreP90: percentile(scores, 0.90),
    ballsMedian: median(balls),
    ballsMean: balls.reduce((a, b) => a + b, 0) / rows.length,
    ballsMin: Math.min(...balls),
    ballsMax: Math.max(...balls),
    ballsP10: percentile(balls, 0.10),
    ballsP90: percentile(balls, 0.90),
    timeMedianSec: median(times),
    timeMeanSec: times.reduce((a, b) => a + b, 0) / rows.length,
    timeMinSec: Math.min(...times),
    timeMaxSec: Math.max(...times),
    timeP10Sec: percentile(times, 0.10),
    timeP90Sec: percentile(times, 0.90),
    spillMedian: median(spills),
    jiuUseMean: rainUses.reduce((a, b) => a + b, 0) / rows.length,
    departureMean: rows.reduce((a, r) => a + (r.departureCount || 0), 0) / rows.length,
    lifeRecoverMean: rows.reduce((a, r) => a + (r.lifeRecoverCount || 0), 0) / rows.length,
    mossSpawnedMean: rows.reduce((a, r) => a + (r.mossSpawnedCount || 0), 0) / rows.length,
    mossReplacedMean: rows.reduce((a, r) => a + (r.mossReplacedCount || 0), 0) / rows.length,
    mossBloomedMean: rows.reduce((a, r) => a + (r.mossBloomedCount || 0), 0) / rows.length,
    mossWeatheredMean: rows.reduce((a, r) => a + (r.mossWeatheredCount || 0), 0) / rows.length,
    squallTriggerMean: rows.reduce((a, r) => a + (r.squallTriggerCount || 0), 0) / rows.length,
    squallHalvedMean: rows.reduce((a, r) => a + (r.squallHalvedCount || 0), 0) / rows.length,
    rainScorePctMedian: median(rainRatios),
    rainScorePctMax: Math.max(...rainRatios),
    rainScorePctAggregate: aggregateRainScorePct,
    physicsHealth: {
      abnormalVelTotal,
      tunnelTotal,
      tripleSquashTotal
    }
  };
}

function formatStageDist(dist) {
  const parts = [];
  for (let s = 1; s <= 7; s++) {
    if (dist[s] > 0) parts.push(`段階${s}:${dist[s]}日`);
  }
  return parts.join(" / ");
}

async function runTasks(allTasks, singleThread, squallEnabled) {
  let results = [];
  const cpuCount = Math.max(1, Math.min(os.cpus().length || 1, 4));
  if (singleThread || cpuCount === 1) {
    const env = createHeadlessEnv(squallEnabled);
    for (const task of allTasks) {
      results.push(runSingleMatch(env, task.dateKey, task.style));
    }
  } else {
    const buckets = Array.from({ length: cpuCount }, () => []);
    allTasks.forEach((task, idx) => buckets[idx % cpuCount].push(task));
    const workerPromises = buckets.filter((b) => b.length > 0).map((tasks) => {
      return new Promise((resolve, reject) => {
        const w = new Worker(__filename, { workerData: { tasks, squallEnabled } });
        w.on("message", resolve);
        w.on("error", reject);
        w.on("exit", (code) => {
          if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
        });
      });
    });
    const chunks = await Promise.all(workerPromises);
    for (const c of chunks) results = results.concat(c);
  }
  return results;
}

if (!isMainThread) {
  const env = createHeadlessEnv(workerData.squallEnabled);
  const out = [];
  for (const task of workerData.tasks) {
    out.push(runSingleMatch(env, task.dateKey, task.style));
  }
  parentPort.postMessage(out);
} else if (require.main === module) {
  (async function main() {
    const t0 = Date.now();
    const showJson = process.argv.includes("--json");
    const singleThread = process.argv.includes("--single");
    const noSave = process.argv.includes("--no-save");
    const squallOffArg =
      process.argv.includes("--step1") ||
      process.argv.includes("--squall=off") ||
      process.argv.includes("--squall=false");
    const squallOnArg =
      process.argv.includes("--step2") ||
      process.argv.includes("--squall=on") ||
      process.argv.includes("--squall=true");
    const squallEnabled = squallOffArg ? false : squallOnArg ? true : true;
    const stepLabel = squallEnabled ? "Step 2 (SQUALL_ENABLED=true)" : "Step 1 (SQUALL_ENABLED=false)";

    const allTasks = [];
    for (const style of STYLES) {
      for (const dateKey of DATE_KEYS) {
        allTasks.push({ dateKey, style });
      }
    }

    const results = await runTasks(allTasks, singleThread, squallEnabled);
    results.sort((a, b) => {
      if (a.styleId !== b.styleId) return a.styleId.localeCompare(b.styleId);
      return a.dateKey.localeCompare(b.dateKey);
    });

    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    const probeEnv = createHeadlessEnv(squallEnabled);
    const knots = probeEnv.Kaeru.RULES.SPAWN_INTERVAL_KNOTS;
    const sinkKnots = probeEnv.Kaeru.RULES.SINK_KNOTS;
    const guideVxKnots = probeEnv.Kaeru.RULES.GUIDE_VX_KNOTS;
    const knotLabel = knots.map((k) => `${k[0]}球${k[1].toFixed(2)}s`).join(" → ");
    const sinkLabel = sinkKnots.map((k) => `${k[0]}球${k[1]}`).join(" → ");

    console.log("======================================================================");
    console.log(`『ジウちゃんのカエル玉』v3.1 自動プレイ計測 [${stepLabel}]（20日シード×4スタイル）`);
    console.log(`対象シード: ${DATE_KEYS[0]} 〜 ${DATE_KEYS[DATE_KEYS.length - 1]}（計${DATE_KEYS.length}日・固定60Hz物理・安全上限600球）`);
    console.log(`RULE_VERSION=${probeEnv.Kaeru.RULES.RULE_VERSION} / SQUALL_ENABLED=${probeEnv.Kaeru.RULES.SQUALL_ENABLED} / 旅立ち回復上限=${probeEnv.Kaeru.RULES.DEPARTURE_LIFE_RECOVER_MAX}`);
    console.log(`出現間隔節点: ${knotLabel}`);
    console.log(`沈降速度節点: ${sinkLabel} px/s`);
    console.log(`実行試合数: ${results.length}試合（所要 ${elapsedSec}秒）`);
    console.log("======================================================================\n");

    const summary = {};
    for (const style of STYLES) {
      const rows = results.filter((r) => r.styleId === style.id);
      const s = summarizeGroup(rows);
      summary[style.id] = s;
      console.log(`■ ${style.label}`);
      console.log(`    終了内訳         : ライフ喪失完走 ${s.lifeDepletedDays}/${s.days}戦 / 600球上限到達 ${s.safetyCapDays}/${s.days}戦 / 未終了 ${s.unfinishedDays}戦 / 150秒未満終了 ${s.under150Count}件`);
      console.log(`    生存時間         : 中央値 ${s.timeMedianSec.toFixed(1)}秒 (平均 ${s.timeMeanSec.toFixed(1)}秒 / P10 ${s.timeP10Sec.toFixed(1)}s / P90 ${s.timeP90Sec.toFixed(1)}s / 範囲 ${s.timeMinSec.toFixed(1)}〜${s.timeMaxSec.toFixed(1)}秒)`);
      console.log(`    生存球数         : 中央値 ${s.ballsMedian.toFixed(1)}球 (平均 ${s.ballsMean.toFixed(1)}球 / P10 ${s.ballsP10.toFixed(1)} / P90 ${s.ballsP90.toFixed(1)} / 範囲 ${s.ballsMin}〜${s.ballsMax}球)`);
      console.log(`    得点             : 中央値 ${Math.round(s.scoreMedian).toLocaleString()}点 (平均 ${Math.round(s.scoreMean).toLocaleString()}点 / P10 ${Math.round(s.scoreP10).toLocaleString()} / P90 ${Math.round(s.scoreP90).toLocaleString()})`);
      console.log(`    到達段階・大合唱 : ${formatStageDist(s.stageDist)}（大合唱 ${s.grandDays}/${s.days}日=${s.grandRatePct.toFixed(0)}%, 平均${s.grandCountMean.toFixed(2)}回, 旅立ち平均${s.departureMean.toFixed(2)}回, ライフ回復平均${s.lifeRecoverMean.toFixed(2)}回）`);
      console.log(`    苔玉・通り雨     : 苔玉出現平均 ${s.mossSpawnedMean.toFixed(1)}個 (置換${s.mossReplacedMean.toFixed(1)} / 開花${s.mossBloomedMean.toFixed(1)} / 風化${s.mossWeatheredMean.toFixed(1)}) / 通り雨発動平均 ${s.squallTriggerMean.toFixed(2)}回 (半減${s.squallHalvedMean.toFixed(2)})`);
      console.log(`    慈雨             : 平均使用 ${s.jiuUseMean.toFixed(2)}回 / 慈雨由来得点比 中央値 ${s.rainScorePctMedian.toFixed(1)}% (全体比 ${s.rainScorePctAggregate.toFixed(1)}%, 最大 ${s.rainScorePctMax.toFixed(1)}%)`);
      console.log(`    物理健全性       : 異常速度 ${s.physicsHealth.abnormalVelTotal}件 / すり抜け ${s.physicsHealth.tunnelTotal}件 / 3回潰れ ${s.physicsHealth.tripleSquashTotal}件\n`);
    }

    const sNo = summary.no_guide;
    const sAvg = summary.average;
    const sGreedy = summary.greedy;
    const sAllFd = summary.all_fast_drop;

    const skillRatio = sNo.ballsMedian > 0 ? sAvg.ballsMedian / sNo.ballsMedian : 0;
    const allHealthAbnormal = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.abnormalVelTotal, 0);
    const allHealthTunnel = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.tunnelTotal, 0);
    const allHealthTriple = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.tripleSquashTotal, 0);

    const rainStyles = [sAvg, sGreedy, sAllFd];
    const maxAggRainPct = Math.max(...rainStyles.map((s) => s.rainScorePctAggregate));
    const maxMedRainPct = Math.max(...rainStyles.map((s) => s.rainScorePctMedian));

    const gates = [
      {
        name: "平均ボットの生存時間中央値 210〜300秒",
        pass: sAvg.timeMedianSec >= 210 && sAvg.timeMedianSec <= 300,
        actual: `${sAvg.timeMedianSec.toFixed(1)}秒`
      },
      {
        name: "無誘導ボット：150秒未満の終了0件、かつ全試合が終了する",
        pass: sNo.under150Count === 0 && sNo.endedCount === sNo.days && sNo.safetyCapDays === 0,
        actual: `150秒未満 ${sNo.under150Count}件, 終了 ${sNo.endedCount}/${sNo.days}, 600球上限 ${sNo.safetyCapDays}件 (最短 ${sNo.timeMinSec.toFixed(1)}秒)`
      },
      {
        name: "貪欲ボット：600球以内に全試合が終了する",
        pass: sGreedy.endedCount === sGreedy.days && sGreedy.safetyCapDays === 0 && sGreedy.ballsMax <= 600,
        actual: `終了 ${sGreedy.endedCount}/${sGreedy.days}, 600球上限 ${sGreedy.safetyCapDays}件, 最大 ${sGreedy.ballsMax}球 (中央値 ${sGreedy.ballsMedian.toFixed(1)}球)`
      },
      {
        name: "スキル差：平均ボットの生存球数中央値が無誘導の1.4倍以上",
        pass: skillRatio >= 1.4,
        actual: `平均 ${sAvg.ballsMedian.toFixed(1)}球 / 無誘導 ${sNo.ballsMedian.toFixed(1)}球 = ${skillRatio.toFixed(2)}倍`
      },
      {
        name: "急ぎ落とし濫用：全球急ぎ落としの生存球数・得点中央値が平均スタイルを上回らない",
        pass: sAllFd.ballsMedian <= sAvg.ballsMedian && sAllFd.scoreMedian <= sAvg.scoreMedian,
        actual: `全球FD (${sAllFd.ballsMedian.toFixed(1)}球, ${Math.round(sAllFd.scoreMedian).toLocaleString()}点) vs 平均 (${sAvg.ballsMedian.toFixed(1)}球, ${Math.round(sAvg.scoreMedian).toLocaleString()}点)`
      },
      {
        name: "慈雨由来の得点が総得点の30%以下",
        pass: maxAggRainPct <= 30.0 && maxMedRainPct <= 30.0,
        actual: `全体比最大 ${maxAggRainPct.toFixed(1)}% / 中央値最大 ${maxMedRainPct.toFixed(1)}% (平均=${sAvg.rainScorePctAggregate.toFixed(1)}%, 貪欲=${sGreedy.rainScorePctAggregate.toFixed(1)}%, 全球FD=${sAllFd.rainScorePctAggregate.toFixed(1)}%)`
      },
      {
        name: "物理の健全性（異常速度0・すり抜け0・潰れ連発0）",
        pass: allHealthAbnormal === 0 && allHealthTunnel === 0 && allHealthTriple === 0,
        actual: `異常速度 ${allHealthAbnormal}件 / すり抜け ${allHealthTunnel}件 / 3回潰れ ${allHealthTriple}件`
      }
    ];

    console.log("======================================================================");
    console.log(`REVIEW19_SYNTHESIS 合格ゲート照合結果 [${stepLabel}]`);
    console.log("======================================================================");
    let passCount = 0;
    for (const g of gates) {
      if (g.pass) passCount++;
      console.log(`[${g.pass ? "PASS" : "FAIL"}] ${g.name}`);
      console.log(`       実測: ${g.actual}`);
    }
    console.log(`\nゲート合計: ${passCount}/${gates.length} PASS`);

    const payload = {
      ruleVersion: probeEnv.Kaeru.RULES.RULE_VERSION,
      squallEnabled,
      stepLabel,
      dateKeys: DATE_KEYS,
      spawnIntervalKnots: knots,
      sinkKnots,
      guideVxKnots,
      summary,
      skillRatio,
      gates,
      rawRows: results
    };
    if (!noSave) {
      const jsonFile = squallEnabled ? "balance_v31_step2_result.json" : "balance_v31_step1_result.json";
      const jsonPath = path.join(ROOT, jsonFile);
      fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), "utf8");
      console.log(`生データ保存: ${jsonPath}`);
    }

    if (showJson) {
      console.log("\n--- JSON SUMMARY ---");
      console.log(JSON.stringify({ dateKeys: DATE_KEYS, summary, skillRatio, gates }, null, 2));
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  DATE_KEYS,
  STYLES,
  summarizeGroup,
  createHeadlessEnv,
  runSingleMatch
};
