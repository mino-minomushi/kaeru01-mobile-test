#!/usr/bin/env node
"use strict";

/**
 * 『ジウちゃんのカエル玉』v2.2 バランス・テンポ計測スクリプト（balance_compare.js）
 *
 * BUILD_V22_BRIEF.md および REVIEW14_SYNTHESIS.md の計測・合格ライン照合用。
 * 同一20日シード（2026-12-01 〜 2026-12-20）で以下を実行する：
 *   1. no_guide        : 無誘導（急ぎ落とし 0%）
 *   2. average_no_fd   : 平均誘導・急ぎ落としなし（0%：試合時間ゲート判定用）
 *   3. average         : 平均誘導（急ぎ落とし 15%固定）
 *   4. greedy          : 貪欲誘導（急ぎ落とし 30%固定）
 *   5. all_fast_drop   : 全球急ぎ落とし（平均誘導＋急ぎ落とし 100%：濫用ゲート判定用）
 *
 * 再実行方法:
 *   node prototype_v22/balance_compare.js
 *   node prototype_v22/balance_compare.js --json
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

const ALLOCATION = {
  id: "v22_current",
  label: "v2.2 現行配分 (20/22/18)",
  counts: { 1: 20, 2: 22, 3: 18 },
  spawnValue: 136,
  totalValue: 167
};

const STYLES = [
  {
    id: "no_guide",
    label: "無誘導 (急ぎ落とし 0%)",
    guideMode: "no_guide",
    fastDropRate: 0.0,
    immediateFastDrop: false
  },
  {
    id: "average_no_fd",
    label: "平均・急ぎ落としなし (0%・試合時間基準)",
    guideMode: "average",
    fastDropRate: 0.0,
    immediateFastDrop: false
  },
  {
    id: "average",
    label: "平均 (急ぎ落とし 15%)",
    guideMode: "average",
    fastDropRate: 0.15,
    immediateFastDrop: false
  },
  {
    id: "greedy",
    label: "貪欲 (急ぎ落とし 30%)",
    guideMode: "greedy",
    fastDropRate: 0.30,
    immediateFastDrop: false
  },
  {
    id: "all_fast_drop",
    label: "全球急ぎ落とし (平均誘導＋100%)",
    guideMode: "average",
    fastDropRate: 1.0,
    immediateFastDrop: true
  }
];

function createHeadlessEnv(variant) {
  variant = variant || "final";
  const targetRoot = variant === "legacy_v2" ? path.resolve(ROOT, "..", "prototype_v2") : ROOT;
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
    navigator: { userAgent: "BalanceCompareV22" },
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
    const code = fs.readFileSync(path.join(targetRoot, rel), "utf8");
    vm.runInContext(code, ctx, { filename: rel });
  }

  // 「待ち構造だけ外した版」：v2.2 の構造改修（状態分離・並行予備動作・条件付き保留・余韻撤廃）のみ適用し、
  // 物理パラメータとペーシングを現行 v2 値へ固定する
  if (variant === "no_wait") {
    const R = sandbox.Kaeru.RULES;
    R.SPAWN_INTERVAL_KNOTS = [[1, 2.80]];
    R.MIN_SPAWN_INTERVAL_SEC = 2.80;
    R.FAST_DROP_MIN_INTERVAL_SEC = 2.80;
    R.SINK_KNOTS = [[1, 140]];
    R.SINK_SPEED_PX_SEC = 140;
    R.SINK_FLOOR_PX_SEC = 140;
    R.SINK_MIN_GUIDED_SEC = 0.01; // 現行v2は出現時0.9s補正なし（140固定）
    R.SINK_RAMP_START_MULT = 0.72;
    R.SINK_RAMP_SEC = 0.175;
    R.FAST_DROP_MAX_PX_SEC = 1000;
    R.GUIDE_VX_KNOTS = [[1, 180]];
    R.GUIDE_MAX_VX_PX_SEC = 180;
    R.GUIDE_FOLLOW_GAIN = 7.5;
    R.GUIDE_VX_SMOOTH = 0.30;
    R.MOCHI_FRICTION = 0.42;
    R.MOCHI_FRICTION_STATIC = 0.55;
    R.MOCHI_RESTITUTION = 0.07;
    R.MOCHI_FRICTION_AIR = 0.032;
    R.WALL_FRICTION = 0.40;
    R.WALL_FRICTION_STATIC = 0.55;
    R.WALL_RESTITUTION = 0.07;
    R.LAND_VY_CAP_MIN = 2.2;
    R.LAND_VY_CAP_FAST_DROP = 2.2;
  }

  sandbox.Kaeru.Jiu.drawBackground = noop;
  sandbox.Kaeru.Jiu.drawBallBasket = noop;
  sandbox.Kaeru.Jiu.drawWindupBall = noop;
  sandbox.Kaeru.Jiu.drawRoundedRectPath = noop;
  sandbox.Kaeru.Jelly.drawBall = noop;
  if (sandbox.Kaeru.Effects.drawPendingMerges) sandbox.Kaeru.Effects.drawPendingMerges = noop;
  if (sandbox.Kaeru.Effects.drawMergeAfterimages) sandbox.Kaeru.Effects.drawMergeAfterimages = noop;
  sandbox.Kaeru.Effects.drawEffects = noop;
  sandbox.Kaeru.Sprites.drawNextTwoToCanvas = noop;

  return {
    variant,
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

function pickTargetX(guideMode, guidedBall, balls, bowl, maxTravel, rnd) {
  if (guideMode === "no_guide") return null;

  const reach = guideMode === "average" ? maxTravel * 0.55 : maxTravel;
  const sx = guidedBall.spawnOriginX;
  const stage = guidedBall.stage;

  let best = null;
  let bestY = Infinity;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b === guidedBall || b.mergedFlag || !b.landed) continue;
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

function countChain3BeforeBall30(chainGroups) {
  const groups = Array.isArray(chainGroups) ? chainGroups : Object.values(chainGroups || {});
  let pureBefore30 = 0;
  let totalBefore30 = 0;
  for (const g of groups) {
    if (!g) continue;
    if (Array.isArray(g.pureMergeSpawnedCounts)) {
      let pCnt = 0;
      for (let i = 0; i < g.pureMergeSpawnedCounts.length; i++) {
        if (g.pureMergeSpawnedCounts[i] < 30) pCnt++;
      }
      if (pCnt >= 3) pureBefore30++;
    }
    if (Array.isArray(g.mergeSpawnedCounts)) {
      let tCnt = 0;
      for (let i = 0; i < g.mergeSpawnedCounts.length; i++) {
        if (g.mergeSpawnedCounts[i] < 30) tCnt++;
      }
      if (tCnt >= 3) totalBefore30++;
    }
  }
  return { pureBefore30, totalBefore30 };
}

function evaluateRateMetric(avgRows, noGuideRows, flagFn) {
  const n = Math.min(avgRows.length, noGuideRows.length);
  let avgDays = 0;
  let noDays = 0;
  for (let i = 0; i < avgRows.length; i++) {
    if (flagFn(avgRows[i])) avgDays++;
  }
  for (let i = 0; i < noGuideRows.length; i++) {
    if (flagFn(noGuideRows[i])) noDays++;
  }
  const avgRatePct = n > 0 ? (avgDays / n) * 100 : 0;
  const noRatePct = n > 0 ? (noDays / n) * 100 : 0;
  const diffPt = avgRatePct - noRatePct;
  const saturatedAt100 = avgDays === n && noDays === n && n > 0;
  const rateDiffPass = diffPt >= 20 - 1e-9;
  const diffStr = diffPt === 0 ? "差0ポイント" : `差${diffPt > 0 ? "+" : ""}${Math.round(diffPt)}ポイント`;
  const verdict = rateDiffPass
    ? `${diffStr}・差の条件合格`
    : `${diffStr}・ゲート未達${saturatedAt100 ? "（双方100%飽和）" : ""}`;
  return {
    days: n,
    avgDays,
    noDays,
    avgRatePct,
    noRatePct,
    diffPt,
    saturatedAt100,
    rateDiffPass,
    verdict
  };
}

function evaluateBefore30Diff(avgRows, noGuideRows, getter) {
  const noByDate = new Map();
  for (const r of noGuideRows) noByDate.set(r.dateKey, r);
  const dailyDiffs = [];
  let positiveCount = 0;
  let tieCount = 0;
  let negativeCount = 0;

  for (const a of avgRows) {
    const b = noByDate.get(a.dateKey);
    if (!b) continue;
    const av = getter(a);
    const bv = getter(b);
    const diff = av - bv;
    dailyDiffs.push({ dateKey: a.dateKey, avg: av, noGuide: bv, diff });
    if (diff > 0) positiveCount++;
    else if (diff < 0) negativeCount++;
    else tieCount++;
  }
  const diffs = dailyDiffs.map((d) => d.diff);
  return {
    dailyDiffs,
    diffs,
    medianDiff: median(diffs),
    meanDiff: diffs.length > 0 ? diffs.reduce((x, y) => x + y, 0) / diffs.length : 0,
    positiveCount,
    tieCount,
    negativeCount
  };
}

/**
 * スキル差評価（review15 指示7）：
 * - 速度条件をそろえた「標準誘導0%（average_no_fd）対 無誘導0%（no_guide）」を同一日シードで対応づけて算出
 * - 確定ゲート（発生率差 >= +20pt）自体は変更せず、未達・100%飽和を明記
 * - 補助指標「30球目出現直前までに確定した3連鎖以上のグループ数のシード別差」を純粋・込み双方で算出
 */
function evaluateSkillDiff(avgNoFdRows, noGuideRows) {
  const pureRate = evaluateRateMetric(avgNoFdRows, noGuideRows, (r) => (r.pureChain3Groups || 0) > 0);
  const totalRate = evaluateRateMetric(avgNoFdRows, noGuideRows, (r) => (r.totalChain3Groups || 0) > 0);
  const pureBefore30 = evaluateBefore30Diff(avgNoFdRows, noGuideRows, (r) => r.pureChain3Before30 || 0);
  const totalBefore30 = evaluateBefore30Diff(avgNoFdRows, noGuideRows, (r) => r.totalChain3Before30 || 0);
  return {
    pairLabel: "標準誘導0% (average_no_fd) 対 無誘導0% (no_guide)",
    pureRate,
    totalRate,
    pureBefore30,
    totalBefore30
  };
}

function runSingleMatch(env, dateKey, style) {
  const { Kaeru } = env;
  env.resetClock();
  Kaeru.Game.startNewMatch(false, dateKey, ALLOCATION.counts);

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

  const maxFrames = 60 * 330;
  for (let f = 0; f < maxFrames; f++) {
    const st = Kaeru.Game.getState();
    if (st.phase === "result") break;

    if (st.phase === "playing") {
      const gb = st.guidedBall;
      if (gb && gb.isGuided) {
        if (gb.id !== trackedBallId) {
          trackedBallId = gb.id;
          trackedTargetX = pickTargetX(style.guideMode, gb, Kaeru.Game.getBalls(), bowl, maxTravel, styleRnd);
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

  // 連鎖集計（主指標：誘導玉引き継ぎ除外 pureCount / 併記：引き継ぎ込み count）
  const groups = Object.values(endSt.chainGroups || {});
  let pureChain3Groups = 0;
  let totalChain3Groups = 0;
  let pureChain2Groups = 0;
  let totalChain2Groups = 0;
  const pureLinkIntervals = [];
  const totalLinkIntervals = [];

  for (const g of groups) {
    const pCnt = g.pureCount !== undefined ? g.pureCount : g.count || 0;
    const tCnt = g.count || 0;
    if (pCnt >= 3) pureChain3Groups++;
    if (tCnt >= 3) totalChain3Groups++;
    if (pCnt >= 2) pureChain2Groups++;
    if (tCnt >= 2) totalChain2Groups++;
    if (g.pureMergeTimes && g.pureMergeTimes.length >= 2) {
      for (let i = 1; i < g.pureMergeTimes.length; i++) {
        pureLinkIntervals.push(Math.max(0, g.pureMergeTimes[i] - g.pureMergeTimes[i - 1]));
      }
    }
    if (g.mergeTimes && g.mergeTimes.length >= 2) {
      for (let i = 1; i < g.mergeTimes.length; i++) {
        totalLinkIntervals.push(Math.max(0, g.mergeTimes[i] - g.mergeTimes[i - 1]));
      }
    }
  }

  const before30 = countChain3BeforeBall30(endSt.chainGroups);
  const leapfrogCount = (endSt.mergeLog || []).filter((m) => m.isLeapfrog).length;

  // 出現空白（全出現条件の成立から実体生成まで・全60球）
  const spawnGapsMs = (endSt.spawnLog || []).map((s) => s.spawnGapMs || 0);

  // 山高60%未満・急ぎ落とし除外の誘導時間
  const lowStackGuideDurs = (endSt.guidanceLog || [])
    .filter((g) => !g.fastDrop && g.stackHeightRatioAtSpawn < 0.60)
    .map((g) => g.guideDurSec);

  return {
    variant: env.variant || "final",
    dateKey,
    styleId: style.id,
    phase: endSt.phase,
    spawnedCount: endSt.spawnedCount,
    maxStage: endSt.maxStageReached,
    grandChorus: Boolean(endSt.grandChorusOccurred || endSt.maxStageReached >= 7),
    score: endSt.score,
    playTimeSec: endSt.elapsedMatchMs / 1000,
    spillCount: endSt.spillCount,
    spillPenaltyCount: endSt.spillPenaltyCount,
    safetyCapTriggered: endSt.safetyCapTriggered,
    fastDropUsedCount,
    leapfrogCount,
    pureChain3Groups,
    totalChain3Groups,
    pureChain3Before30: before30.pureBefore30,
    totalChain3Before30: before30.totalBefore30,
    pureChain2Groups,
    totalChain2Groups,
    pureLinkIntervals,
    totalLinkIntervals,
    spawnGapsMs,
    lowStackGuideDurs,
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
  const times = rows.map((r) => r.playTimeSec);
  const spills = rows.map((r) => r.spillCount);
  const pureC3 = rows.map((r) => r.pureChain3Groups);
  const totC3 = rows.map((r) => r.totalChain3Groups);
  const pureC2 = rows.map((r) => r.pureChain2Groups);
  const totC2 = rows.map((r) => r.totalChain2Groups);
  const leaps = rows.map((r) => r.leapfrogCount);

  const allPureIntervals = [];
  const allTotalIntervals = [];
  const allSpawnGapsMs = [];
  const allLowGuideDurs = [];
  let abnormalVelTotal = 0;
  let tunnelTotal = 0;
  let tripleSquashTotal = 0;
  let all60Count = 0;
  let fastDropTotal = 0;

  for (const r of rows) {
    for (const v of r.pureLinkIntervals) allPureIntervals.push(v);
    for (const v of r.totalLinkIntervals) allTotalIntervals.push(v);
    for (const v of r.spawnGapsMs) allSpawnGapsMs.push(v);
    for (const v of r.lowStackGuideDurs) allLowGuideDurs.push(v);
    abnormalVelTotal += r.physicsHealth.abnormalVelocityCount || 0;
    tunnelTotal += r.physicsHealth.tunnelCount || 0;
    tripleSquashTotal += r.physicsHealth.tripleSquashPairCount || 0;
    if (r.spawnedCount === 60) all60Count++;
    fastDropTotal += r.fastDropUsedCount || 0;
  }

  const pureOver06Pct = allPureIntervals.length > 0
    ? (allPureIntervals.filter((v) => v > 0.6).length / allPureIntervals.length) * 100
    : 0;
  const totalOver06Pct = allTotalIntervals.length > 0
    ? (allTotalIntervals.filter((v) => v > 0.6).length / allTotalIntervals.length) * 100
    : 0;

  const scoreP10 = percentile(scores, 0.10);
  const scoreP90 = percentile(scores, 0.90);

  return {
    days: rows.length,
    all60Count,
    safetyCapDays: rows.filter((r) => r.safetyCapTriggered).length,
    stageDist,
    grandDays: rows.filter((r) => r.grandChorus).length,
    grandRatePct: (rows.filter((r) => r.grandChorus).length / rows.length) * 100,
    scoreMedian: median(scores),
    scoreMean: scores.reduce((a, b) => a + b, 0) / rows.length,
    scoreP10,
    scoreP90,
    scoreP90P10Ratio: scoreP10 > 0 ? scoreP90 / scoreP10 : Infinity,
    scoreMin: Math.min(...scores),
    scoreMax: Math.max(...scores),
    timeMedianSec: median(times),
    timeP90Sec: percentile(times, 0.90),
    timeMinSec: Math.min(...times),
    timeMaxSec: Math.max(...times),
    spillTotal: spills.reduce((a, b) => a + b, 0),
    spillDays: rows.filter((r) => r.spillCount > 0).length,
    spillMedian: median(spills),
    spillP90: percentile(spills, 0.90),
    spillMax: Math.max(...spills),
    fastDropMeanPerMatch: fastDropTotal / rows.length,
    leapfrogTotal: leaps.reduce((a, b) => a + b, 0),
    leapfrogMean: leaps.reduce((a, b) => a + b, 0) / rows.length,
    pureChain3Median: median(pureC3),
    pureChain3Mean: pureC3.reduce((a, b) => a + b, 0) / rows.length,
    pureChain3Days: rows.filter((r) => r.pureChain3Groups > 0).length,
    pureChain3RatePct: (rows.filter((r) => r.pureChain3Groups > 0).length / rows.length) * 100,
    pureChain2Median: median(pureC2),
    totalChain3Median: median(totC3),
    totalChain3Mean: totC3.reduce((a, b) => a + b, 0) / rows.length,
    totalChain3Days: rows.filter((r) => r.totalChain3Groups > 0).length,
    totalChain3RatePct: (rows.filter((r) => r.totalChain3Groups > 0).length / rows.length) * 100,
    totalChain2Median: median(totC2),
    pureLinkCount: allPureIntervals.length,
    pureLinkMedianSec: median(allPureIntervals),
    pureLinkOver06Pct: pureOver06Pct,
    totalLinkCount: allTotalIntervals.length,
    totalLinkMedianSec: median(allTotalIntervals),
    totalLinkOver06Pct: totalOver06Pct,
    spawnGapMedianMs: median(allSpawnGapsMs),
    spawnGapP95Ms: percentile(allSpawnGapsMs, 0.95),
    spawnGapMaxMs: allSpawnGapsMs.length > 0 ? Math.max(...allSpawnGapsMs) : 0,
    lowStackGuideCount: allLowGuideDurs.length,
    lowStackGuideMedianSec: median(allLowGuideDurs),
    lowStackGuideP05Sec: percentile(allLowGuideDurs, 0.05),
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

async function runTasks(allTasks, singleThread) {
  let results = [];
  const cpuCount = Math.max(1, Math.min(os.cpus().length || 1, 4));
  if (singleThread || cpuCount === 1) {
    const envByVariant = {};
    for (const task of allTasks) {
      const v = task.variant || "final";
      if (!envByVariant[v]) envByVariant[v] = createHeadlessEnv(v);
      results.push(runSingleMatch(envByVariant[v], task.dateKey, task.style));
    }
  } else {
    const buckets = Array.from({ length: cpuCount }, () => []);
    allTasks.forEach((task, idx) => buckets[idx % cpuCount].push(task));
    const workerPromises = buckets.filter((b) => b.length > 0).map((tasks) => {
      return new Promise((resolve, reject) => {
        const w = new Worker(__filename, { workerData: { tasks } });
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
  const envByVariant = {};
  const out = [];
  for (const task of workerData.tasks) {
    const v = task.variant || "final";
    if (!envByVariant[v]) envByVariant[v] = createHeadlessEnv(v);
    out.push(runSingleMatch(envByVariant[v], task.dateKey, task.style));
  }
  parentPort.postMessage(out);
} else if (require.main === module) {
  (async function main() {
    const t0 = Date.now();
    const showJson = process.argv.includes("--json");
    const singleThread = process.argv.includes("--single");
    const compare3 = process.argv.includes("--compare3");
    const noSave = process.argv.includes("--no-save");

    if (compare3) {
      const variants = [
        { id: "legacy_v2", label: "①現行版 (prototype_v2)" },
        { id: "no_wait", label: "②待ち構造だけ外した版 (v2.2構造＋v2物理/ペーシング)" },
        { id: "final", label: "③最終版 (prototype_v22)" }
      ];
      const compareStyles = STYLES.filter((s) => ["no_guide", "average_no_fd", "average"].includes(s.id));
      const tasks = [];
      for (const v of variants) {
        for (const style of compareStyles) {
          for (const dateKey of DATE_KEYS) {
            tasks.push({ variant: v.id, dateKey, style });
          }
        }
      }
      const results = await runTasks(tasks, singleThread);
      results.sort((a, b) => {
        if (a.variant !== b.variant) return a.variant.localeCompare(b.variant);
        if (a.styleId !== b.styleId) return a.styleId.localeCompare(b.styleId);
        return a.dateKey.localeCompare(b.dateKey);
      });

      const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log("======================================================================");
      console.log("『ジウちゃんのカエル玉』3点比較計測（現行版 / 待ち構造だけ外した版 / 最終版）");
      console.log(`対象シード: ${DATE_KEYS[0]} 〜 ${DATE_KEYS[DATE_KEYS.length - 1]}（計${DATE_KEYS.length}日・同一操作方針）`);
      console.log(`実行試合数: ${results.length}試合（所要 ${elapsedSec}秒）`);
      console.log("======================================================================\n");

      const report = {};
      for (const v of variants) {
        report[v.id] = { label: v.label, styles: {} };
        console.log(`◆ ${v.label}`);
        for (const style of compareStyles) {
          const rows = results.filter((r) => r.variant === v.id && r.styleId === style.id);
          const s = summarizeGroup(rows);
          report[v.id].styles[style.id] = s;
          console.log(
            `  - ${style.id}: 時間中央値 ${s.timeMedianSec.toFixed(1)}s (P90 ${s.timeP90Sec.toFixed(1)}s), 60球 ${s.all60Count}/${s.days}, 上限 ${s.safetyCapDays}, スコア中央値 ${Math.round(s.scoreMedian).toLocaleString()}, 3連鎖+[純粋] ${s.pureChain3Median.toFixed(1)}G(${s.pureChain3Days}/${s.days}), 空白P95 ${s.spawnGapP95Ms.toFixed(1)}ms(最大${s.spawnGapMaxMs.toFixed(1)}ms), こぼれ中央値 ${s.spillMedian.toFixed(1)}`
          );
        }
        const avg0Rows = results.filter((r) => r.variant === v.id && r.styleId === "average_no_fd");
        const noRows = results.filter((r) => r.variant === v.id && r.styleId === "no_guide");
        report[v.id].skillDiff = evaluateSkillDiff(avg0Rows, noRows);
        console.log("");
      }

      if (!noSave) {
        const outPath = path.join(ROOT, "balance_v22_compare3.json");
        fs.writeFileSync(outPath, JSON.stringify({ dateKeys: DATE_KEYS, report, rawRows: results }, null, 2), "utf8");
        console.log(`生データ保存: ${outPath}`);
      }
      return;
    }

    const allTasks = [];
    for (const style of STYLES) {
      for (const dateKey of DATE_KEYS) {
        allTasks.push({ variant: "final", dateKey, style });
      }
    }

    const results = await runTasks(allTasks, singleThread);
    results.sort((a, b) => {
      if (a.styleId !== b.styleId) return a.styleId.localeCompare(b.styleId);
      return a.dateKey.localeCompare(b.dateKey);
    });

    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    const probeEnv = createHeadlessEnv("final");
    const knots = probeEnv.Kaeru.RULES.SPAWN_INTERVAL_KNOTS;
    const knotLabel = knots.map((k) => `${k[0]}球目${k[1].toFixed(2)}s`).join(" → ");

    console.log("======================================================================");
    console.log("『ジウちゃんのカエル玉』v2.2 自動プレイ計測（20日シード×5スタイル）");
    console.log(`対象シード: ${DATE_KEYS[0]} 〜 ${DATE_KEYS[DATE_KEYS.length - 1]}（計${DATE_KEYS.length}日・固定60Hz物理）`);
    console.log(`出現間隔節点: ${knotLabel}（急ぎ落とし後 ${probeEnv.Kaeru.RULES.FAST_DROP_MIN_INTERVAL_SEC.toFixed(2)}s）`);
    console.log(`実行試合数: ${results.length}試合（所要 ${elapsedSec}秒）`);
    console.log("======================================================================\n");

    const summary = {};
    for (const style of STYLES) {
      const rows = results.filter((r) => r.styleId === style.id);
      const s = summarizeGroup(rows);
      summary[style.id] = s;
      console.log(`■ ${style.label}`);
      console.log(`    完走/安全上限     : 60球消化 ${s.all60Count}/${s.days}戦 / 300秒上限到達 ${s.safetyCapDays}件 / 急ぎ落とし平均 ${s.fastDropMeanPerMatch.toFixed(1)}回`);
      console.log(`    試合時間          : 中央値 ${s.timeMedianSec.toFixed(1)}秒 / P90 ${s.timeP90Sec.toFixed(1)}秒 / 範囲 ${s.timeMinSec.toFixed(1)}〜${s.timeMaxSec.toFixed(1)}秒`);
      console.log(`    到達段階・大合唱  : ${formatStageDist(s.stageDist)}（大合唱 ${s.grandDays}/${s.days}日 = ${s.grandRatePct.toFixed(0)}%）`);
      console.log(`    スコア            : 中央値 ${Math.round(s.scoreMedian).toLocaleString()}点 / 平均 ${Math.round(s.scoreMean).toLocaleString()}点 / P10 ${Math.round(s.scoreP10).toLocaleString()} / P90 ${Math.round(s.scoreP90).toLocaleString()} (P90/P10=${s.scoreP90P10Ratio.toFixed(2)})`);
      console.log(`    連鎖つなぎ[純粋]  : 中央値 ${s.pureLinkMedianSec.toFixed(3)}秒 / >0.6s割合 ${s.pureLinkOver06Pct.toFixed(1)}% (n=${s.pureLinkCount})`);
      console.log(`    連鎖つなぎ[込]    : 中央値 ${s.totalLinkMedianSec.toFixed(3)}秒 / >0.6s割合 ${s.totalLinkOver06Pct.toFixed(1)}% (n=${s.totalLinkCount})`);
      console.log(`    3連鎖以上[純粋]   : 中央値 ${s.pureChain3Median.toFixed(1)}G (平均${s.pureChain3Mean.toFixed(2)}G) / 発生 ${s.pureChain3Days}/${s.days}戦 (${s.pureChain3RatePct.toFixed(0)}%) / 2連鎖+中央値 ${s.pureChain2Median.toFixed(1)}G`);
      console.log(`    3連鎖以上[込]     : 中央値 ${s.totalChain3Median.toFixed(1)}G (平均${s.totalChain3Mean.toFixed(2)}G) / 発生 ${s.totalChain3Days}/${s.days}戦 (${s.totalChain3RatePct.toFixed(0)}%) / 飛び級計 ${s.leapfrogTotal}回(平均${s.leapfrogMean.toFixed(2)})`);
      console.log(`    出現の空白        : 中央値 ${s.spawnGapMedianMs.toFixed(1)}ms / P95 ${s.spawnGapP95Ms.toFixed(1)}ms / 最大 ${s.spawnGapMaxMs.toFixed(1)}ms`);
      console.log(`    誘導時間(<60%山)  : 中央値 ${s.lowStackGuideMedianSec.toFixed(2)}秒 / P05 ${s.lowStackGuideP05Sec.toFixed(2)}秒 (n=${s.lowStackGuideCount})`);
      console.log(`    こぼれ            : 中央値 ${s.spillMedian.toFixed(1)}回 / P90 ${s.spillP90.toFixed(1)}回 / 合計 ${s.spillTotal}回 (発生${s.spillDays}/${s.days}戦)`);
      console.log(`    物理健全性        : 異常速度(>10px/step) ${s.physicsHealth.abnormalVelTotal}件 / すり抜け ${s.physicsHealth.tunnelTotal}件 / 0.5s内3回潰れ ${s.physicsHealth.tripleSquashTotal}件\n`);
    }

    // 速度条件をそろえたスキル差評価（標準誘導0% average_no_fd 対 無誘導0% no_guide）
    const avgNoFdRows = results.filter((r) => r.styleId === "average_no_fd");
    const noGuideRows = results.filter((r) => r.styleId === "no_guide");
    const skillDiff = evaluateSkillDiff(avgNoFdRows, noGuideRows);

    console.log("======================================================================");
    console.log(`スキル差評価（速度条件統一：${skillDiff.pairLabel}）`);
    console.log("======================================================================");
    console.log(
      `[純粋・誘導玉引継除外] 発生率: ${skillDiff.pureRate.avgDays}/${skillDiff.pureRate.days}(${skillDiff.pureRate.avgRatePct.toFixed(0)}%) 対 ${skillDiff.pureRate.noDays}/${skillDiff.pureRate.days}(${skillDiff.pureRate.noRatePct.toFixed(0)}%) → ${skillDiff.pureRate.verdict}`
    );
    console.log(
      `[込み・誘導玉引継込み] 発生率: ${skillDiff.totalRate.avgDays}/${skillDiff.totalRate.days}(${skillDiff.totalRate.avgRatePct.toFixed(0)}%) 対 ${skillDiff.totalRate.noDays}/${skillDiff.totalRate.days}(${skillDiff.totalRate.noRatePct.toFixed(0)}%) → ${skillDiff.totalRate.verdict}`
    );
    console.log(
      `補助指標（30球目出現直前までの3連鎖以上グループ数シード別差）[純粋]: 中央値 ${skillDiff.pureBefore30.medianDiff.toFixed(1)}G / 正差 ${skillDiff.pureBefore30.positiveCount}日・同数 ${skillDiff.pureBefore30.tieCount}日・負差 ${skillDiff.pureBefore30.negativeCount}日`
    );
    console.log(`  20日分の差[純粋]: [${skillDiff.pureBefore30.diffs.map((d) => (d > 0 ? "+" + d : String(d))).join(", ")}]`);
    console.log(
      `補助指標（30球目出現直前までの3連鎖以上グループ数シード別差）[込]:   中央値 ${skillDiff.totalBefore30.medianDiff.toFixed(1)}G / 正差 ${skillDiff.totalBefore30.positiveCount}日・同数 ${skillDiff.totalBefore30.tieCount}日・負差 ${skillDiff.totalBefore30.negativeCount}日`
    );
    console.log(`  20日分の差[込]  : [${skillDiff.totalBefore30.diffs.map((d) => (d > 0 ? "+" + d : String(d))).join(", ")}]\n`);

    // REVIEW14_SYNTHESIS 合格ライン照合（確定ゲート自体は変更しない）
    const sAvgNoFd = summary.average_no_fd;
    const sAvg = summary.average;
    const sAllFd = summary.all_fast_drop;

    const allHealthAbnormal = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.abnormalVelTotal, 0);
    const allHealthTunnel = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.tunnelTotal, 0);
    const allHealthTriple = STYLES.reduce((acc, st) => acc + summary[st.id].physicsHealth.tripleSquashTotal, 0);
    const all60Total = STYLES.reduce((acc, st) => acc + summary[st.id].all60Count, 0);
    const allCapTotal = STYLES.reduce((acc, st) => acc + summary[st.id].safetyCapDays, 0);
    const maxSpawnGapP95 = Math.max(...STYLES.map((st) => summary[st.id].spawnGapP95Ms));

    const fdAbusePct = sAvg.scoreMedian > 0 ? ((sAllFd.scoreMedian - sAvg.scoreMedian) / sAvg.scoreMedian) * 100 : 0;

    const gates = [
      {
        name: "試合時間（急ぎ落としなし標準誘導）中央値 115〜140s & P90 <= 150s",
        pass: sAvgNoFd.timeMedianSec >= 115 && sAvgNoFd.timeMedianSec <= 140 && sAvgNoFd.timeP90Sec <= 150 && all60Total === results.length && allCapTotal === 0,
        actual: `中央値 ${sAvgNoFd.timeMedianSec.toFixed(1)}s, P90 ${sAvgNoFd.timeP90Sec.toFixed(1)}s, 60球消化 ${all60Total}/${results.length}, 上限到達 ${allCapTotal}件`
      },
      {
        name: "連鎖つなぎ間隔[純粋]（平均）中央値 <= 0.30s & >0.6s <= 15%",
        pass: sAvg.pureLinkMedianSec <= 0.30 && sAvg.pureLinkOver06Pct <= 15.0,
        actual: `純粋: 中央値 ${sAvg.pureLinkMedianSec.toFixed(3)}s, >0.6s ${sAvg.pureLinkOver06Pct.toFixed(1)}%（込: 中央値 ${sAvg.totalLinkMedianSec.toFixed(3)}s, >0.6s ${sAvg.totalLinkOver06Pct.toFixed(1)}%）`
      },
      {
        name: "3連鎖以上[純粋] 中央値 3〜6G & 発生 >= 14/20戦 & 発生率差(標準誘導0%対無誘導0%) >= +20pt",
        pass: sAvgNoFd.pureChain3Median >= 3 && sAvgNoFd.pureChain3Median <= 6 && sAvgNoFd.pureChain3Days >= 14 && skillDiff.pureRate.rateDiffPass,
        actual: `純粋: 中央値 ${sAvgNoFd.pureChain3Median.toFixed(1)}G, 発生 ${skillDiff.pureRate.avgDays}/20対${skillDiff.pureRate.noDays}/20 → ${skillDiff.pureRate.verdict}（込: 中央値 ${sAvgNoFd.totalChain3Median.toFixed(1)}G, ${skillDiff.totalRate.avgDays}/20対${skillDiff.totalRate.noDays}/20 → ${skillDiff.totalRate.verdict}）`
      },
      {
        name: "出現の空白 P95 <= 34ms",
        pass: maxSpawnGapP95 <= 34.0,
        actual: `平均 ${sAvg.spawnGapP95Ms.toFixed(1)}ms / 全スタイル最大P95 ${maxSpawnGapP95.toFixed(1)}ms (全スタイル最大値 ${Math.max(...STYLES.map((st) => summary[st.id].spawnGapMaxMs)).toFixed(1)}ms)`
      },
      {
        name: "誘導時間（山高60%未満・急ぎ落とし除く）中央値 >= 1.1s",
        pass: sAvg.lowStackGuideMedianSec >= 1.1 && sAvgNoFd.lowStackGuideMedianSec >= 1.1,
        actual: `平均(15%FD) ${sAvg.lowStackGuideMedianSec.toFixed(2)}s / 平均(0%FD) ${sAvgNoFd.lowStackGuideMedianSec.toFixed(2)}s`
      },
      {
        name: "こぼれ（平均）中央値 <= 2回 & P90 <= 4回",
        pass: sAvg.spillMedian <= 2 && sAvg.spillP90 <= 4,
        actual: `中央値 ${sAvg.spillMedian.toFixed(1)}回, P90 ${sAvg.spillP90.toFixed(1)}回`
      },
      {
        name: "急ぎ落とし濫用ゲート（全球急ぎ落とし得点中央値 <= 平均の+5%以内）",
        pass: fdAbusePct <= 5.0,
        actual: `全球FD ${Math.round(sAllFd.scoreMedian).toLocaleString()}点 vs 平均 ${Math.round(sAvg.scoreMedian).toLocaleString()}点 (${fdAbusePct >= 0 ? "+" : ""}${fdAbusePct.toFixed(1)}%)`
      },
      {
        name: "物理の健全性（異常速度0・すり抜け0・0.5s内3回潰れ0）",
        pass: allHealthAbnormal === 0 && allHealthTunnel === 0 && allHealthTriple === 0,
        actual: `異常速度 ${allHealthAbnormal}件 / すり抜け ${allHealthTunnel}件 / 3回潰れ ${allHealthTriple}件`
      }
    ];

    console.log("======================================================================");
    console.log("REVIEW14_SYNTHESIS 合格ライン照合結果");
    console.log("======================================================================");
    for (const g of gates) {
      console.log(`[${g.pass ? "PASS" : "FAIL"}] ${g.name}`);
      console.log(`       実測: ${g.actual}`);
    }

    const payload = { dateKeys: DATE_KEYS, spawnIntervalKnots: knots, summary, skillDiff, gates, rawRows: results };
    if (!noSave) {
      const jsonPath = path.join(ROOT, "balance_v22_result.json");
      fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), "utf8");
      console.log(`\n生データ保存: ${jsonPath}`);
    }

    if (showJson) {
      console.log("\n--- JSON SUMMARY ---");
      console.log(JSON.stringify({ dateKeys: DATE_KEYS, summary, skillDiff, gates }, null, 2));
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  DATE_KEYS,
  STYLES,
  countChain3BeforeBall30,
  evaluateSkillDiff,
  summarizeGroup,
  createHeadlessEnv,
  runSingleMatch
};
