#!/usr/bin/env node
"use strict";

/**
 * 『ジウちゃんのカエル玉』v2試作 自動検証スイート（verify_all.js）
 * 同梱の vendor/matter.min.js を実ロードし、SPEC_V2.md および review11_codex.md 全8件の完了条件を検証する。
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = __dirname;

function createMockDOM(initialInnerHeight, opts) {
  opts = opts || {};
  const H = initialInnerHeight || 667;
  const elementsById = {};
  const classElements = { "size-btn": [] };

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

  function makeCtx() {
    return {
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() {},
      ellipse() {},
      rect() {},
      clip() {},
      fill() {},
      stroke() {},
      fillRect() {},
      clearRect() {},
      strokeRect() {},
      drawImage() {},
      translate() {},
      rotate() {},
      scale() {},
      setTransform() {},
      setLineDash() {},
      fillText() {},
      strokeText() {},
      createLinearGradient() {
        return { addColorStop() {} };
      },
      createRadialGradient() {
        return { addColorStop() {} };
      }
    };
  }

  const defaultRects = {
    gameCanvas: { left: 0, top: 0, width: 375, height: H, right: 375, bottom: H },
    jiuRainBtn: { left: 261, top: H - 48, width: 100, height: 44, right: 361, bottom: H - 4 },
    soundToggle: { left: 339, top: 62, width: 28, height: 24, right: 367, bottom: 86 },
    quickRetryBtn: { left: 14, top: H - 52, width: 347, height: 44, right: 361, bottom: H - 8 }
  };

  function makeElement(tag, id) {
    const children = [];
    const listeners = {};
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
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = v; },
        getPropertyValue(k) { return this._props[k] || ""; }
      },
      classList: makeClassList(),
      children,
      appendChild(child) { children.push(child); return child; },
      querySelectorAll(sel) {
        if (sel === ".evo-dot") return children;
        return [];
      },
      addEventListener(ev, fn) {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      },
      dispatchEvent(ev, data) {
        const list = listeners[ev] || [];
        const payload = Object.assign({ stopPropagation() {}, preventDefault() {}, detail: 0, pointerType: "" }, data || {});
        for (const fn of list) fn(payload);
      },
      getBoundingClientRect() {
        if (id && defaultRects[id]) return Object.assign({}, defaultRects[id]);
        return { left: 0, top: 0, width: 375, height: H, right: 375, bottom: H };
      },
      getContext() {
        return makeCtx();
      },
      toDataURL() {
        if (opts.failToDataURL) throw new Error("Simulated Canvas export failure");
        return "data:image/png;base64,MOCKV2";
      },
      click() {
        el.dispatchEvent("click", { detail: 0, pointerType: "" });
      }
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

  const storageMap = opts.storageMap || new Map();
  if (opts.initialStorage && !opts.storageMap) {
    for (const [k, v] of Object.entries(opts.initialStorage)) {
      storageMap.set(k, String(v));
    }
  }
  const localStorage = opts.failStorage
    ? {
        getItem() { throw new Error("Simulated localStorage getItem SecurityError"); },
        setItem() { throw new Error("Simulated localStorage setItem QuotaExceededError"); },
        removeItem() { throw new Error("Simulated localStorage removeItem error"); },
        clear() {}
      }
    : {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k),
        clear: () => storageMap.clear()
      };

  let fakeNowMs = 0;
  const timers = [];
  const winListeners = {};

  const sandbox = {
    console,
    innerWidth: 375,
    innerHeight: H,
    devicePixelRatio: 2,
    __KAERU_NO_AUTO_RAF__: true,
    navigator: { userAgent: "NodeVerify" },
    localStorage,
    performance: { now: () => fakeNowMs },
    requestAnimationFrame: () => 0,
    setTimeout: (fn, ms) => {
      const id = timers.length + 1;
      timers.push({ id, fn, at: fakeNowMs + (ms || 0), cleared: false });
      return id;
    },
    clearTimeout: (id) => {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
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
      querySelectorAll: (sel) => (sel === ".size-btn" ? classElements["size-btn"] : []),
      addEventListener() {}
    },
    addEventListener(ev, fn) {
      winListeners[ev] = winListeners[ev] || [];
      winListeners[ev].push(fn);
    },
    dispatchWindowEvent(ev, data) {
      const list = winListeners[ev] || [];
      for (const fn of list) fn(data || {});
    }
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

  function runDueTimers(maxCount) {
    let executed = 0;
    const limit = maxCount || 500;
    let progress = true;
    while (progress && executed < limit) {
      progress = false;
      const len = timers.length;
      for (let i = 0; i < len && executed < limit; i++) {
        const t = timers[i];
        if (!t.cleared && fakeNowMs >= t.at) {
          t.cleared = true;
          t.fn();
          executed++;
          progress = true;
        }
      }
    }
    return executed;
  }

  function advanceMs(ms, stepMs, timerLimitPerStep) {
    const dt = stepMs || 16.6667;
    const end = fakeNowMs + ms;
    while (fakeNowMs < end - 1e-6) {
      fakeNowMs = Math.min(end, fakeNowMs + dt);
      if (timerLimitPerStep !== 0) {
        runDueTimers(timerLimitPerStep || 500);
      }
      sandbox.Kaeru.Game.tick(fakeNowMs);
    }
  }

  return {
    sandbox,
    Kaeru: sandbox.Kaeru,
    Matter: sandbox.Matter,
    elementsById,
    advanceMs,
    runDueTimers,
    getNowMs: () => fakeNowMs,
    setNowMs: (v) => { fakeNowMs = v; },
    localStorage
  };
}

const results = [];
function runTest(name, fn) {
  try {
    const detail = fn();
    results.push({ name, pass: true, detail: detail || "OK" });
    console.log(`[PASS] ${name}${detail ? " — " + detail : ""}`);
  } catch (err) {
    results.push({ name, pass: false, detail: err.message || String(err) });
    console.error(`[FAIL] ${name} — ${err.message || err}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "Assertion failed");
}

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

// =========================================================================
// Test 1 [不変＋v2.2版]: HTML/DOM タイマー完全廃止 & HUD構成 & 骨格・総価値167・v2.2版分離確認
// =========================================================================
runTest("1. [不変＋v2.2版] タイマー廃止・HUD構成・骨格60球/300s・配分20/22/18(総価値167)・v2.2記録分離", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert(!html.includes("timerValue"), "index.html に timerValue が残っています");
  assert(!html.includes("throwsValue"), "index.html に throwsValue が残っています");
  assert(!html.includes("hud-timer"), "index.html に hud-timer が残っています");
  assert(html.includes('id="nextCanvas"'), "NEXT Canvas が存在しません");
  assert(html.includes('id="jiuRainBtn"'), "慈雨ボタンが存在しません");

  const env = createMockDOM(667);
  const R = env.Kaeru.RULES;
  assert(R.RULE_VERSION === "v2.2", `RULE_VERSION が v2.2 ではない: ${R.RULE_VERSION}`);
  assert(R.TOTAL_BALLS === 60, "総球数が60ではありません");
  assert(R.SAFETY_TIME_LIMIT_SEC === 300, "安全上限が300秒ではありません");
  assert(R.DECK_COUNTS[1] === 20 && R.DECK_COUNTS[2] === 22 && R.DECK_COUNTS[3] === 18, "現行配分20/22/18が維持されていません");
  const spawnVal = R.DECK_COUNTS[1] * 1 + R.DECK_COUNTS[2] * 2 + R.DECK_COUNTS[3] * 4;
  const initVal = R.INITIAL_COUNTS[1] * 1 + R.INITIAL_COUNTS[2] * 2 + R.INITIAL_COUNTS[3] * 4 + R.INITIAL_COUNTS[4] * 8;
  assert(spawnVal === 136 && initVal === 31 && spawnVal + initVal === 167, `総価値が167ではない: ${spawnVal}+${initVal}`);
  assert(
    JSON.stringify(R.CHAIN_MULTS) === JSON.stringify([1.0, 1.0, 1.4, 1.8, 2.3, 2.8]),
    `連鎖倍率が現行据え置きではない: ${JSON.stringify(R.CHAIN_MULTS)}`
  );
  assert(R.CHAIN_WINDOW_SEC === 1.15, `連鎖窓が1.15sではない: ${R.CHAIN_WINDOW_SEC}`);

  // 記録のバージョン別分離（指示8強化：旧キーに自己ベスト＆当日目安点を先に入れた状態で開始し、一字も不変＋v2.2再読込を検証）
  const sharedStorageMap = new Map();
  const oldSeedRecord = JSON.stringify({
    bestScore: 99999,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 5 },
    dailyBenchmarks: { "2026-12-01@v2.0": 18888, "2026-12-01@v2.2": 77777 },
    muted: true
  });
  sharedStorageMap.set("kaerudama_proto_v2", oldSeedRecord);

  const envSep1 = createMockDOM(667, { storageMap: sharedStorageMap });
  // 起動直後に旧キーの値が v2.2 側へ漏れていないこと
  const initV22State = envSep1.Kaeru.Storage.getState();
  assert(initV22State.bestScore === 0, `旧キーの自己ベストがv2.2へ漏れました: ${initV22State.bestScore}`);
  assert(envSep1.Kaeru.Storage.getDailyBenchmark("2026-12-01", "v2.2") === null, "旧キーの当日目安点がv2.2へ漏れました");

  // v2.2 専用キーへ自己ベストと当日目安点を書き込み
  envSep1.Kaeru.Storage.recordMatchResult("2026-12-01", 12345, 5);
  envSep1.Kaeru.Storage.setDailyBenchmark("2026-12-01", 21000, "v2.2");
  assert(sharedStorageMap.get("kaerudama_proto_v22") !== undefined, "v2.2専用ストレージキーへ保存されていません");
  assert(sharedStorageMap.get("kaerudama_proto_v2") === oldSeedRecord, "旧キーの内容が変更されました");

  // 新規VM（再読込）で専用キーから v2.2 の自己ベストと当日目安点が再読込でき、旧キーは一字も変わらないこと
  const envSep2 = createMockDOM(667, { storageMap: sharedStorageMap });
  const reloaded = envSep2.Kaeru.Storage.getState();
  assert(reloaded.bestScore === 12345 && reloaded.bestStage === 5, `v2.2自己ベストの再読込不一致: ${JSON.stringify(reloaded)}`);
  assert(envSep2.Kaeru.Storage.getDailyBenchmark("2026-12-01", "v2.2") === 21000, "v2.2当日目安点の再読込不一致");
  assert(sharedStorageMap.get("kaerudama_proto_v2") === oldSeedRecord, "再読込後に旧キーの内容が変化しました");

  return "タイマー0件・60球・300s・20/22/18(総価値167)・RULE_VERSION=v2.2・旧キー一字不変＆v2.2再読込OK";
});

// =========================================================================
// Test 2 [不変＋初期盤面回帰]: 100日シード×標準/短画面一致・全4テンプレート＋フォールバック回帰
// =========================================================================
runTest("2. [不変＋初期盤面回帰] 100日シード全画面一致・全テンプレート＋フォールバック回帰・途中切替維持", () => {
  const envStd = createMockDOM(667);
  const envShort = createMockDOM(560);
  let minPairs = Infinity;
  let maxPairs = 0;
  const seenTemplates = new Set();

  for (let d = 0; d < 100; d++) {
    const dt = new Date(Date.UTC(2026, 11, 1 + d));
    const dateKey = dt.toISOString().slice(0, 10);
    envStd.Kaeru.Game.startNewMatch(false, dateKey);
    envShort.Kaeru.Game.startNewMatch(false, dateKey);

    const stStd = envStd.Kaeru.Game.getState();
    const stShort = envShort.Kaeru.Game.getState();
    seenTemplates.add(stStd.dailyData.templateIndex);

    // 初期11玉の段階と論理座標が完全一致
    assert(stStd.initialBoardInfo.balls.length === 11 && stShort.initialBoardInfo.balls.length === 11, `${dateKey}: 初期玉数!=11`);
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (let i = 0; i < 11; i++) {
      const a = stStd.initialBoardInfo.balls[i];
      const b = stShort.initialBoardInfo.balls[i];
      counts[a.stage] = (counts[a.stage] || 0) + 1;
      assert(a.stage === b.stage, `${dateKey}: 初期玉[${i}]の段階不一致 std=${a.stage} short=${b.stage}`);
      assert(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6, `${dateKey}: 初期玉[${i}]の論理座標不一致`);
    }
    assert(counts[1] === 3 && counts[2] === 4 && counts[3] === 3 && counts[4] === 1, `${dateKey}: 初期内訳不正 ${JSON.stringify(counts)}`);
    assert(stStd.initialBoardInfo.sameStageContactCount === 0, `${dateKey}: 同種接触残存`);
    const op = stStd.initialBoardInfo.oneMovePairCount;
    assert(op >= 2 && op <= 3, `${dateKey}: あと一手ペアが2〜3組範囲外 (${op})`);
    assert(stStd.initialBoardInfo.firstTarget !== null, `${dateKey}: 初球対象なし`);
    assert(stStd.initialBoardInfo.heightRatio < 0.35, `${dateKey}: 初期盤面崩壊/高すぎ (${stStd.initialBoardInfo.heightRatio})`);
    if (op < minPairs) minPairs = op;
    if (op > maxPairs) maxPairs = op;

    // 確定後60球の順番と全出現Xが完全一致
    assert(stStd.dailyData.queue.length === 60 && stShort.dailyData.queue.length === 60, `${dateKey}: キュー長!=60`);
    for (let q = 0; q < 60; q++) {
      assert(stStd.dailyData.queue[q] === stShort.dailyData.queue[q], `${dateKey}: queue[${q}] 不一致`);
      assert(stStd.dailyData.spawnXs[q] === stShort.dailyData.spawnXs[q], `${dateKey}: spawnXs[${q}] 不一致`);
    }
  }
  assert(seenTemplates.size === 4, `全4テンプレートを網羅できていない: ${seenTemplates.size}`);

  // 候補全失敗時の検証済み固定配置にも同じ検査を通す
  const fbRun = envStd.Kaeru.createDailyRunData("2026-12-07");
  const fb = envStd.Kaeru.InitialBoard.generate(envStd.Matter, null, fbRun, { forceFallback: true });
  assert(fb.usedFallback === true, "強制フォールバックが作動していません");
  assert(envStd.Kaeru.InitialBoard.hasExpectedInitialCounts(fb.balls), "固定配置の内訳が3/4/3/1でない");
  assert(fb.sameStageContactCount === 0, "固定配置に同種隣接あり");
  assert(fb.oneMovePairCount >= 2 && fb.oneMovePairCount <= 3, `固定配置のあと一手ペア不正: ${fb.oneMovePairCount}`);
  assert(fb.firstTarget !== null, "固定配置に初球対象なし");

  // 試合途中のサイズ切替座標維持 & 両画面ジウ顔クリアランス確認
  for (const h of [667, 560]) {
    const env = createMockDOM(h);
    const dispBowl = env.Kaeru.Game.getDisplayBowl();
    const vt = env.Kaeru.Game.getViewTransform();
    const face = env.Kaeru.Jiu.getFaceBounds(375, h);
    const maxSpawnRDisp = env.Kaeru.STAGES[3].radius * vt.scale;
    assert(face.mouthBottomY < dispBowl.spawnY - maxSpawnRDisp, `H=${h}: ジウ口(${face.mouthBottomY.toFixed(1)})が出現玉上端(${(dispBowl.spawnY - maxSpawnRDisp).toFixed(1)})より下`);

    env.advanceMs(1550);
    env.advanceMs(1200);
    const beforeBalls = env.Kaeru.Game.getBalls().map((b) => ({ id: b.id, x: b.position.x, y: b.position.y }));
    const beforeBowl = Object.assign({}, env.Kaeru.Game.getBowl());
    env.Kaeru.Game.setPreferredLayoutHeight(h === 667 ? 560 : 667);
    const afterBalls = env.Kaeru.Game.getBalls().map((b) => ({ id: b.id, x: b.position.x, y: b.position.y }));
    const afterBowl = env.Kaeru.Game.getBowl();
    assert(afterBowl.y0 === beforeBowl.y0 && afterBowl.y1 === beforeBowl.y1, "試合中サイズ切替で論理水鉢が変化");
    assert(beforeBalls.length === afterBalls.length, "試合中サイズ切替で玉数変化");
    for (let i = 0; i < beforeBalls.length; i++) {
      assert(beforeBalls[i].x === afterBalls[i].x && beforeBalls[i].y === afterBalls[i].y, "試合中サイズ切替で玉論理座標が変化");
    }
  }

  return `100日全一致・全4テンプレート＋フォールバック崩壊0・あと一手${minPairs}〜${maxPairs}組・途中切替不変OK`;
});

// =========================================================================
// Test 3 [不変]: 初回初合体の到達可能性（10日シード・軽い誘導5秒以内）
// =========================================================================
runTest("3. [不変] 初回初合体の到達可能性（無誘導／軽い誘導・5秒以内）", () => {
  let lightMergedCount = 0;
  let maxLightSec = 0;
  let noGuideMergedCount = 0;

  for (let d = 1; d <= 10; d++) {
    const dateKey = `2026-12-${String(d).padStart(2, "0")}`;
    const envL = createMockDOM(667);
    envL.Kaeru.Game.startNewMatch(false, dateKey);
    envL.advanceMs(1550);
    const target = envL.Kaeru.Game.getState().initialBoardInfo.firstTarget;
    assert(target, "firstTarget が存在しません");

    for (let ms = 0; ms < 5000; ms += 50) {
      const st = envL.Kaeru.Game.getState();
      if (st.guidedBall) envL.Kaeru.Game.setGuidePointer(true, target.x, false);
      else envL.Kaeru.Game.setGuidePointer(false);
      envL.advanceMs(50);
      if (envL.Kaeru.Game.getState().firstMergeDone) break;
    }
    const stL = envL.Kaeru.Game.getState();
    assert(stL.firstMergeDone && stL.firstMergeAtSec <= 5.0, `${dateKey}: 初合体失敗 (${stL.firstMergeAtSec})`);
    lightMergedCount++;
    if (stL.firstMergeAtSec > maxLightSec) maxLightSec = stL.firstMergeAtSec;

    const envN = createMockDOM(667);
    envN.Kaeru.Game.startNewMatch(false, dateKey);
    envN.advanceMs(1550);
    envN.advanceMs(5000);
    if (envN.Kaeru.Game.getState().firstMergeDone) noGuideMergedCount++;
  }

  return `軽い誘導 ${lightMergedCount}/10日成功（最遅 ${maxLightSec.toFixed(2)}s <= 5.0s）, 無誘導自然合体 ${noGuideMergedCount}/10日`;
});

// =========================================================================
// Test 4 [v2.2値契約]: 補間沈降(175/200/215・0.9s保証下限110)・急ぎ落とし上限420・横誘導(240/260/270)・v2.2物理＆壁frictionStatic=0.38
// =========================================================================
runTest("4. [v2.2値契約] 補間沈降175→215・急ぎ420上限・横誘導240→270・v2.2物理(0.28/0.38/0.10/0.016)＆着地引継", () => {
  const STEP = 1000 / 60;

  // 補間テーブル値検証（節点・節点間の補間・45球目以降・急ぎ落とし後1.00秒）
  const envP = createMockDOM(667);
  const P = envP.Kaeru.Pacing;
  const k0 = envP.Kaeru.RULES.SPAWN_INTERVAL_KNOTS[0][1];
  const k1 = envP.Kaeru.RULES.SPAWN_INTERVAL_KNOTS[1][1];
  const k2 = envP.Kaeru.RULES.SPAWN_INTERVAL_KNOTS[2][1];
  assert(Math.abs(P.getMinSpawnInterval(1, false) - k0) < 1e-6, `1球目出現間隔不一致: ${P.getMinSpawnInterval(1, false)}`);
  assert(Math.abs(P.getMinSpawnInterval(20, false) - k1) < 1e-6, `20球目出現間隔不一致: ${P.getMinSpawnInterval(20, false)}`);
  assert(Math.abs(P.getMinSpawnInterval(45, false) - k2) < 1e-6, `45球目出現間隔不一致: ${P.getMinSpawnInterval(45, false)}`);
  assert(Math.abs(P.getMinSpawnInterval(60, false) - k2) < 1e-6, `60球目出現間隔不一致: ${P.getMinSpawnInterval(60, false)}`);
  // 節点間の直線補間（10球目と32球目）
  const exp10 = k0 + (k1 - k0) * ((10 - 1) / (20 - 1));
  const exp32 = k1 + (k2 - k1) * ((32 - 20) / (45 - 20));
  assert(Math.abs(P.getMinSpawnInterval(10, false) - exp10) < 1e-6, `10球目補間不正: ${P.getMinSpawnInterval(10, false)} vs ${exp10}`);
  assert(Math.abs(P.getMinSpawnInterval(32, false) - exp32) < 1e-6, `32球目補間不正: ${P.getMinSpawnInterval(32, false)} vs ${exp32}`);
  assert(Math.abs(P.getMinSpawnInterval(10, true) - 1.00) < 1e-6, "急ぎ落とし後出現間隔!=1.00");
  assert(Math.abs(P.getMinSpawnInterval(45, true) - 1.00) < 1e-6, "45球目急ぎ落とし後出現間隔!=1.00");
  assert(Math.abs(P.getBaseSinkSpeed(1) - 175) < 1e-6 && Math.abs(P.getBaseSinkSpeed(16) - 200) < 1e-6 && Math.abs(P.getBaseSinkSpeed(41) - 215) < 1e-6, "沈降補間節点不正");
  assert(Math.abs(P.getGuideMaxVx(1) - 240) < 1e-6 && Math.abs(P.getGuideMaxVx(16) - 260) < 1e-6 && Math.abs(P.getGuideMaxVx(41) - 270) < 1e-6, "横誘導補間節点不正");
  assert(Math.abs(P.getFastDropSpeed(215) - 420) < 1e-6, "急ぎ落とし上限420px/s未適用");
  assert(Math.abs(P.getFastDropSpeed(110) - 286) < 1e-6, "低速沈降時の急ぎ落とし2.6x不正");

  // 高スタック時の出現時沈降速度補正（距離÷0.9s、下限110px/s）
  const bowlP = envP.Kaeru.Game.getBowl();
  const highFake = [{ position: { x: 187.5, y: 260 }, circleRadius: 20, mergedFlag: false, isGuided: false }];
  const slowedSink = P.computeSpawnSinkSpeed(20, 2, 187.5, bowlP, highFake);
  assert(slowedSink === 110, `高スタック時の下限110px/sクランプ不正: ${slowedSink}`);
  const midFake = [{ position: { x: 187.5, y: 390 }, circleRadius: 20, mergedFlag: false, isGuided: false }];
  const midSink = P.computeSpawnSinkSpeed(20, 2, 187.5, bowlP, midFake);
  assert(midSink > 110 && midSink < P.getBaseSinkSpeed(20), `中スタック時の0.9s補正不正: ${midSink}`);

  // 壁の frictionStatic = 0.38 明示設定
  const walls = envP.Kaeru.Game.getEngine().world.bodies.filter((b) => b.isStatic);
  assert(walls.length === 5, `壁ボディ数不正: ${walls.length}`);
  for (const w of walls) {
    assert(Math.abs(w.frictionStatic - 0.38) < 1e-6, `壁の frictionStatic が 0.38 ではない: ${w.frictionStatic}`);
  }

  // A) 1球目自由沈降の終端速度(175px/s) & 急ぎ落とし(上限420px/s) & キーボード↓fastDropフラグ
  const env = createMockDOM(667);
  const { Kaeru, Matter } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-02");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();
  env.advanceMs(350, STEP);
  const ball = Kaeru.Game.getState().guidedBall;
  assert(ball && ball.isGuided, "誘導玉が出現していません");
  assert(ball.frictionAir === 0, `誘導中の frictionAir が0ではない: ${ball.frictionAir}`);

  // 立ち上がり(0.08s)後に12ステップ計測
  env.advanceMs(120, STEP);
  let vySum = 0;
  let vySteps = 0;
  for (let s = 0; s < 12; s++) {
    const py0 = ball.position.y;
    env.advanceMs(STEP, STEP);
    if (!ball.isGuided) break;
    vySum += (ball.position.y - py0) * 60;
    vySteps++;
  }
  const steadyVy = vySum / vySteps;
  assert(steadyVy >= 173 && steadyVy <= 177, `1球目沈降速度が175px/s付近ではない: ${steadyVy.toFixed(2)}`);

  // キーボード↓でも fastDrop フラグが立ち、速度が min(420, 175*2.6) = 420px/s になる
  Kaeru.Game.setGuideKeys(false, false, true);
  assert(ball.fastDrop === true, "キーボード↓で fastDrop フラグが立っていません");
  assert(Kaeru.Game.getState().lastSpawnedUsedFastDrop === true, "lastSpawnedUsedFastDrop 未記録");
  const pyF0 = ball.position.y;
  env.advanceMs(STEP * 3, STEP);
  const fastVy = ((ball.position.y - pyF0) / 3) * 60;
  assert(fastVy >= 415 && fastVy <= 425, `急ぎ落とし速度が420px/s上限付近ではない: ${fastVy.toFixed(1)}px/s`);
  Kaeru.Game.setGuideKeys(false, false, false);

  // B) 1球目横誘導：240px/sに近づき、全ステップで240px/sと移動範囲[minX, maxX]を超えない
  const envH = createMockDOM(667);
  envH.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envH.advanceMs(1550, STEP);
  envH.Kaeru.Game.clearBoardBallsForTest();
  envH.advanceMs(350, STEP);
  const gBall = envH.Kaeru.Game.getState().guidedBall;
  const bowl = envH.Kaeru.Game.getBowl();
  const maxTravel = bowl.w * envH.Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
  const minX = Math.max(bowl.x0 + gBall.circleRadius + 2, gBall.spawnOriginX - maxTravel);
  const maxX = Math.min(bowl.x1 - gBall.circleRadius - 2, gBall.spawnOriginX + maxTravel);
  const targetFarX = gBall.spawnOriginX > 187.5 ? 20 : 355;
  envH.Kaeru.Game.setGuidePointer(true, targetFarX, false);

  let maxStepVx = 0;
  for (let s = 0; s < 80; s++) {
    if (!gBall.isGuided) break;
    const px0 = gBall.position.x;
    envH.advanceMs(STEP, STEP);
    const stepVx = Math.abs(gBall.position.x - px0) * 60;
    if (stepVx > maxStepVx) maxStepVx = stepVx;
    assert(stepVx <= 240.5, `1ステップ横速度が240px/sを超過: ${stepVx.toFixed(2)}`);
    assert(gBall.position.x >= minX - 0.5 && gBall.position.x <= maxX + 0.5, `移動可能範囲超過: x=${gBall.position.x.toFixed(2)}`);
  }
  assert(maxStepVx >= 232, `十分な距離での横速度が240px/sに近づいていない: ${maxStepVx.toFixed(2)}`);

  // C) 左右側壁継続・底接触で誘導終了＆v2.2物理(frictionAir=0.016, friction=0.28, frictionStatic=0.38, restitution=0.10)
  const envW = createMockDOM(667);
  envW.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envW.advanceMs(1550, STEP);
  envW.Kaeru.Game.clearBoardBallsForTest();
  envW.advanceMs(350, STEP);
  const wBall = envW.Kaeru.Game.getState().guidedBall;
  envW.Matter.Body.setPosition(wBall, { x: bowl.x0 + wBall.circleRadius + 0.5, y: bowl.spawnY + 40 });
  wBall.spawnOriginX = wBall.position.x;
  envW.Kaeru.Game.setGuidePointer(true, bowl.x0, false);
  envW.advanceMs(STEP * 10, STEP);
  assert(wBall.isGuided === true, "左壁接触だけで誘導が終了しました");

  envW.Kaeru.Game.setGuidePointer(true, bowl.x0 + 10, true);
  for (let s = 0; s < 120; s++) {
    envW.advanceMs(STEP, STEP);
    if (!wBall.isGuided) break;
  }
  assert(!wBall.isGuided && wBall.landed, "底接触で誘導終了せず");
  assert(Math.abs(wBall.frictionAir - 0.016) < 1e-6, `着地後 frictionAir が 0.016 ではない: ${wBall.frictionAir}`);
  assert(Math.abs(wBall.friction - 0.28) < 1e-6 && Math.abs(wBall.frictionStatic - 0.38) < 1e-6 && Math.abs(wBall.restitution - 0.10) < 1e-6, "玉のv2.2物理係数不一致");

  return `1球目沈降${steadyVy.toFixed(1)}px/s, 急ぎ${fastVy.toFixed(1)}px/s(<=420), 横速${maxStepVx.toFixed(1)}px/s, 壁frictionStatic=0.38, 玉(0.28/0.38/0.10/0.016)OK`;
});

// =========================================================================
// Test 5 [v2.2値契約]: 独立状態(guidedBall/windup)・並行予備動作0.30s・余韻撤廃・プチ合唱スロー廃止・急ぎ落とし1.0s＆0.30s連鎖非引継
// =========================================================================
runTest("5. [v2.2値契約] 状態分離＆並行予備動作0.30s・余韻撤廃・プチ合唱timeScale=1.0・急ぎ後1.0s＆0.30s非引継", () => {
  const STEP = 1000 / 60;

  // A) 並行予備動作：前球の誘導中(falling)に windup が並行で true になり、着地直後に空白<=34msで次球が出る
  const envPar = createMockDOM(667);
  envPar.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envPar.advanceMs(1550, STEP);
  envPar.Kaeru.Game.clearBoardBallsForTest();
  envPar.advanceMs(350, STEP); // 1球目出現
  let sawParallelWindup = false;
  for (let i = 0; i < 160; i++) {
    envPar.advanceMs(STEP, STEP);
    const st = envPar.Kaeru.Game.getState();
    if (st.guidedBall && st.windupActive) {
      sawParallelWindup = true;
    }
    if (st.spawnedCount >= 2) break;
  }
  assert(sawParallelWindup, "前球誘導中に予備動作(windup)が並行進行していません");
  const log2 = envPar.Kaeru.Game.getState().spawnLog[1];
  assert(log2 && log2.intervalSec >= 2.19, `1→2球目の出現間隔が2.2s未満: ${log2 ? log2.intervalSec : "none"}`);
  assert(log2.spawnGapMs <= 34, `全条件成立後の出現空白が34ms超過: ${log2.spawnGapMs.toFixed(2)}ms`);

  // B) 急ぎ落とし後の次球下限 1.0s & 着地後 0.30s 連鎖タグ非引き継ぎ
  const envFD = createMockDOM(667);
  envFD.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envFD.advanceMs(1550, STEP);
  envFD.Kaeru.Game.clearBoardBallsForTest();
  envFD.advanceMs(350, STEP); // 1球目出現
  const b1 = envFD.Kaeru.Game.getState().guidedBall;
  envFD.Kaeru.Game.setGuidePointer(true, b1.spawnOriginX, true); // fastDrop!
  for (let i = 0; i < 120; i++) {
    envFD.advanceMs(STEP, STEP);
    if (envFD.Kaeru.Game.getState().spawnedCount >= 2) break;
  }
  envFD.Kaeru.Game.setGuidePointer(false);
  const fdLog2 = envFD.Kaeru.Game.getState().spawnLog[1];
  assert(fdLog2 && fdLog2.intervalSec >= 0.99 && fdLog2.intervalSec <= 1.15, `急ぎ落とし後の次球間隔が1.0s付近ではない: ${fdLog2 ? fdLog2.intervalSec : "none"}`);

  // 急ぎ落とし着地後 0.30s 連鎖タグ非引き継ぎ
  const envNoChain = createMockDOM(667);
  envNoChain.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envNoChain.advanceMs(1550, STEP);
  envNoChain.Kaeru.Game.clearBoardBallsForTest();
  // 既にアクティブな連鎖タグを持つ段階1玉を床に置く
  const taggedBase = envNoChain.Kaeru.Game.spawnBallBody(1, 187.5, 590, false, 0, 0, { landed: true, isGuided: false });
  taggedBase.causalChain = { groupId: 99, expiresAt: 10.0, rainCaused: false };
  envNoChain.Kaeru.Game.getState().chainGroups[99] = { id: 99, count: 2, pureCount: 2, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.1], pureMergeTimes: [0, 0.1] };
  // 急ぎ落としで着地させた玉を0.1s以内に taggedBase へ合体させる
  const fastBall = envNoChain.Kaeru.Game.spawnBallBody(1, 187.5, 558, false, 0, 4.0, { landed: false, isGuided: true });
  fastBall.fastDrop = true;
  envNoChain.Kaeru.Game.stepPhysicsOnlyForTest(3);
  const ml = envNoChain.Kaeru.Game.getState().mergeLog;
  assert(ml.length === 1 && ml[0].chain === 1, `急ぎ落とし着地0.30s以内に連鎖を引き継いでしまいました: ${JSON.stringify(ml)}`);

  // C) 段階6初誕生（プチ合唱）：演出0.65秒・物理等速(timeScale=1.0)・出現期限への加算なし
  const envPetit = createMockDOM(667);
  envPetit.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envPetit.advanceMs(1550, STEP);
  envPetit.Kaeru.Game.clearBoardBallsForTest();
  envPetit.Kaeru.Game.spawnBallBody(5, 145, 560, false, 0, 0, { landed: true });
  envPetit.Kaeru.Game.spawnBallBody(5, 228, 560, false, 0, 0, { landed: true });
  envPetit.advanceMs(STEP * 2, STEP);
  assert(envPetit.Kaeru.Effects.isPetitChorusActive(), "段階6初誕生でプチ合唱が開始していません");
  assert(envPetit.Kaeru.Effects.getTimeScale() === 1.0, `プチ合唱中に timeScale !== 1.0: ${envPetit.Kaeru.Effects.getTimeScale()}`);
  assert(envPetit.Kaeru.Game.getState().afterglowSeq === null, `段階6初誕生で出現期限が加算されました: ${JSON.stringify(envPetit.Kaeru.Game.getState().afterglowSeq)}`);
  // 演出は0.65秒持続し、その後終了すること
  envPetit.advanceMs(500, STEP);
  assert(envPetit.Kaeru.Effects.isPetitChorusActive(), "プチ合唱が0.65秒未満で終了しました");
  envPetit.advanceMs(200, STEP);
  assert(!envPetit.Kaeru.Effects.isPetitChorusActive(), "プチ合唱が0.65秒を超えて終了していません");

  // D) 出現条件統一テスト：通常合体・段階3/4/6初誕生・合体保留中・演出キュー滞留中の各ケースで、
  //    出現条件成立後の最初の物理ステップに次球が1個だけ生成されることを確認
  function verifyImmediateNextStepSpawn(label, setupFn) {
    const e = createMockDOM(667);
    e.Kaeru.Game.startNewMatch(false, "2026-12-04");
    e.advanceMs(1550, STEP);
    e.Kaeru.Game.clearBoardBallsForTest();
    // 1球目が出現して着地し、出現期限の1ステップ手前まで進める
    e.advanceMs(350, STEP);
    const bFirst = e.Kaeru.Game.getState().guidedBall;
    assert(bFirst && e.Kaeru.Game.getState().spawnedCount === 1, `${label}: 1球目未出現`);
    e.Kaeru.Game.setGuidePointer(true, bFirst.spawnOriginX, true); // 急ぎ落としで早期着地（次期限は +1.00s）
    for (let k = 0; k < 100; k++) {
      e.advanceMs(STEP, STEP);
      if (!e.Kaeru.Game.getState().guidedBall) break;
    }
    e.Kaeru.Game.setGuidePointer(false);
    e.Kaeru.Game.clearBoardBallsForTest();
    // 次球の出現予定時刻 = lastSpawnClockSec + 1.00 の 2ステップ手前まで進める
    const targetT = e.Kaeru.Game.getState().lastSpawnClockSec + 1.0;
    while (e.Kaeru.Game.getState().playClockSec < targetT - (2.5 / 60)) {
      e.advanceMs(STEP, STEP);
    }
    assert(e.Kaeru.Game.getState().spawnedCount === 1, `${label}: 期限前に2球目が出ました`);
    setupFn(e);
    // 期限到達前1ステップ進めた後、期限到達の最初の物理ステップでちょうど1個だけ生成されること
    const countBefore = e.Kaeru.Game.getState().spawnedCount;
    let spawnedOnStep = null;
    for (let s = 1; s <= 4; s++) {
      e.advanceMs(STEP, STEP);
      const stNow = e.Kaeru.Game.getState();
      if (stNow.playClockSec >= targetT - 1e-4) {
        assert(stNow.spawnedCount === countBefore + 1, `${label}: 出現条件成立後の最初の物理ステップで1個生成されませんでした (count=${stNow.spawnedCount}, expected=${countBefore + 1})`);
        spawnedOnStep = s;
        break;
      }
    }
    assert(spawnedOnStep !== null, `${label}: 出現時刻到達を確認できませんでした`);
  }

  // (D1) 通常合体（段階1+1→2）
  verifyImmediateNextStepSpawn("通常合体", (e) => {
    e.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
  });
  // (D2) 段階3初誕生（2+2→3）
  verifyImmediateNextStepSpawn("段階3初誕生", (e) => {
    e.Kaeru.Game.spawnBallBody(2, 168, 585, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(2, 207, 585, false, 0, 0, { landed: true });
  });
  // (D3) 段階4初誕生（3+3→4）
  verifyImmediateNextStepSpawn("段階4初誕生", (e) => {
    e.Kaeru.Game.spawnBallBody(3, 162, 580, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(3, 213, 580, false, 0, 0, { landed: true });
  });
  // (D4) 段階6初誕生（プチ合唱 5+5→6）
  verifyImmediateNextStepSpawn("段階6初誕生", (e) => {
    e.Kaeru.Game.spawnBallBody(5, 146, 565, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(5, 229, 565, false, 0, 0, { landed: true });
  });
  // (D5) 合体保留中（3玉目接近で4ステップ保留中）
  verifyImmediateNextStepSpawn("合体保留中", (e) => {
    const r1 = e.Kaeru.STAGES[1].radius;
    const fy = e.Kaeru.Game.getBowl().y1 - 4 - r1;
    e.Kaeru.Game.spawnBallBody(1, 160, fy, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(1, 160 + 2 * r1 - 1, fy, false, 0, 0, { landed: true });
    e.Kaeru.Game.spawnBallBody(1, 160 + 2 * r1 - 1, fy - 2 * r1 - 12, false, 0, 2.5, { landed: true });
    e.advanceMs(STEP, STEP);
    assert(e.Kaeru.Game.getState().mergeHoldsCount === 1, "合体保留中ケースで保留に入っていません");
  });
  // (D6) 演出キュー滞留中
  verifyImmediateNextStepSpawn("演出キュー滞留中", (e) => {
    e.Kaeru.Effects.enqueueMergePresentation(777, { chain: 1, newStage: 2, pts: 10 }, {});
    e.Kaeru.Effects.enqueueMergePresentation(777, { chain: 2, newStage: 3, pts: 20 }, {});
    e.Kaeru.Effects.enqueueMergePresentation(777, { chain: 3, newStage: 4, pts: 30 }, {});
    assert(e.Kaeru.Effects.getPendingPresentationCount() >= 2, "演出キュー滞留を作れていません");
  });

  // E) 4連鎖と段階5初誕生の同時成立：余韻は最大値0.50s、afterglowApplied=true が立ち同グループ5連鎖で再適用されない
  const envSimul = createMockDOM(667);
  envSimul.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envSimul.advanceMs(1550, STEP);
  envSimul.Kaeru.Game.clearBoardBallsForTest();
  // 既に3連鎖済みのグループ500を用意し、段階4+4→5（段階5初誕生＋4連鎖同時成立）を起こす
  const g500 = { id: 500, count: 3, pureCount: 3, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.05, 0.1], pureMergeTimes: [0, 0.05, 0.1], mergeSpawnedCounts: [0, 0, 0], pureMergeSpawnedCounts: [0, 0, 0] };
  envSimul.Kaeru.Game.getState().chainGroups[500] = g500;
  const s4a = envSimul.Kaeru.Game.spawnBallBody(4, 155, 570, false, 0, 0, { landed: true });
  const s4b = envSimul.Kaeru.Game.spawnBallBody(4, 220, 570, false, 0, 0, { landed: true });
  s4a.causalChain = { groupId: 500, expiresAt: 10.0, rainCaused: false };
  envSimul.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const agSimul = envSimul.Kaeru.Game.getState().afterglowSeq;
  assert(agSimul && Math.abs((agSimul.untilAt - agSimul.startedAt) - 0.50) < 1e-4, `同時成立の余韻が最大値0.50sではない: ${JSON.stringify(agSimul)}`);
  assert(g500.afterglowApplied === true, "同時成立時に4連鎖の afterglowApplied フラグが立っていません");
  // 余韻が経過した後に同グループ5連鎖目を起こしても余韻が再適用されないこと
  const untilBefore5 = agSimul.untilAt;
  envSimul.Kaeru.Game.stepPhysicsOnlyForTest(18); // 0.30s進める（余韻期限まで残り0.20s、5連鎖で0.35s再適用されたら期限が+0.15s延びてしまう）
  const s1a = envSimul.Kaeru.Game.spawnBallBody(1, 80, 590, false, 0, 0, { landed: true });
  const s1b = envSimul.Kaeru.Game.spawnBallBody(1, 109, 590, false, 0, 0, { landed: true });
  s1a.causalChain = { groupId: 500, expiresAt: 10.0, rainCaused: false };
  envSimul.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const agAfter5 = envSimul.Kaeru.Game.getState().afterglowSeq;
  assert(g500.count === 5, `5連鎖目に進んでいない: count=${g500.count}`);
  assert(Math.abs(agAfter5.untilAt - untilBefore5) < 1e-6, `同グループ5連鎖で余韻が再適用されました: before=${untilBefore5} after=${agAfter5.untilAt}`);

  // F) 慈雨→大合唱→慈雨復帰：両方の保留が解除されるまで出現せず、解除後の最初の物理ステップで新たな0.30s待ちなく出現
  const envRain = createMockDOM(667);
  envRain.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envRain.advanceMs(1550, STEP);
  const t1 = envRain.Kaeru.Game.getState().initialBoardInfo.firstTarget;
  for (let i = 0; i < 80; i++) {
    if (envRain.Kaeru.Game.getState().guidedBall) envRain.Kaeru.Game.setGuidePointer(true, t1.x, false);
    envRain.advanceMs(50, STEP);
    if (envRain.Kaeru.Game.getState().firstMergeDone) break;
  }
  envRain.Kaeru.Game.setGuidePointer(false);
  envRain.advanceMs(15500, STEP);
  // 落下中の玉がいなくなるまで進めてから慈雨を発動し、慈雨中に段階6+6→大合唱を割り込ませる
  for (let i = 0; i < 200; i++) {
    envRain.advanceMs(STEP, STEP);
    if (!envRain.Kaeru.Game.getState().guidedBall && envRain.Kaeru.Game.getState().windupActive) break;
  }
  const countBeforeRain = envRain.Kaeru.Game.getState().spawnedCount;
  assert(envRain.Kaeru.Game.triggerJiuRain() === true, "予備動作中の慈雨発動に失敗");
  assert(envRain.Kaeru.Game.getState().windupActive === false, "慈雨発動で windup が解除されていません");
  // 慈雨中に段階6+6で大合唱を割り込ませる
  envRain.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });
  let sawRainAndGrand = false;
  let sawRainResumed = false;
  let bothReleased = false;
  let stepsAfterReleaseToSpawn = 0;
  for (let i = 0; i < 500; i++) {
    envRain.advanceMs(STEP, STEP);
    const rAct = envRain.Kaeru.Effects.isRainActive();
    const gAct = envRain.Kaeru.Effects.isGrandChorusActive();
    const curSpawned = envRain.Kaeru.Game.getState().spawnedCount;
    if (rAct && gAct) sawRainAndGrand = true;
    if (sawRainAndGrand && !gAct && rAct) sawRainResumed = true;
    if (rAct || gAct) {
      assert(curSpawned === countBeforeRain, `慈雨/大合唱の保留中に出現しました (r=${rAct}, g=${gAct})`);
    } else if (sawRainResumed) {
      if (!bothReleased) {
        bothReleased = true;
      }
      stepsAfterReleaseToSpawn++;
      if (curSpawned === countBeforeRain + 1) break;
    }
  }
  assert(sawRainAndGrand && sawRainResumed && bothReleased, "慈雨→大合唱→慈雨復帰→両解除の遷移を確認できず");
  assert(stepsAfterReleaseToSpawn <= 2, `両解除後に新たな0.30s待ちが発生しました (steps=${stepsAfterReleaseToSpawn})`);
  const resumedSpawnEntry = envRain.Kaeru.Game.getState().spawnLog[countBeforeRain];
  assert(resumedSpawnEntry && resumedSpawnEntry.spawnGapMs <= 17, `両解除後の出現空白が大きすぎます: ${resumedSpawnEntry && resumedSpawnEntry.spawnGapMs}ms`);

  return `並行予備動作OK(空白${log2.spawnGapMs.toFixed(1)}ms), 急ぎ後${fdLog2.intervalSec.toFixed(2)}s＆0.30s非引継OK, 6種出現統一OK, 段階6演出0.65s/等速/余韻0OK, 4連鎖+段階5同時成立＆5連鎖非再適用OK, 慈雨→大合唱→慈雨復帰即出現OK`;
});

// =========================================================================
// Test 6: 指摘3 — 最終球実生成段階7・大合唱→カーテンコール(残3/4境界)・拍手終了・300秒独立時計4経路・即再戦
// =========================================================================
runTest("6. [不変] 実段階7生成・カーテンコール境界(3vs4)・拍手終了・300秒4経路・即再戦", () => {
  const STEP = 1000 / 60;

  // A) フラグ強制に頼らず、60球目付近で段階6+6→段階7を実生成し、大合唱全相＆撮影→カーテンコール→全玉ぷるん→ペア→ひと息→リザルトを確認
  const env60 = createMockDOM(667);
  env60.Kaeru.Game.startNewMatch(false, "2026-12-06");
  env60.advanceMs(1550, STEP);
  env60.Kaeru.Game.setSpawnedCountForTest(59); // 未出現1球（60球目が最後の1球）
  // 盤面に段階6を2個、わずかに離して置き、60球目の着地とほぼ同時に合体させて実段階7を生む
  env60.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  env60.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });

  // 60球目出現→着地→段階6+6実合体→大合唱全相＆撮影
  let sawGrandPhase1 = false;
  let sawGrandPhase2 = false;
  let sawGrandPhase3 = false;
  let sawCurtain = false;
  let sawJelly = false;
  let sawPair = false;
  let sawSigh = false;
  let sawSighExpression = false;
  let grandSnapCaptured = false;

  for (let i = 0; i < 850; i++) {
    env60.advanceMs(STEP, STEP);
    const st = env60.Kaeru.Game.getState();
    const ev = env60.Kaeru.Effects.getEnvState();
    if (ev.grandPhase === 1) sawGrandPhase1 = true;
    if (ev.grandPhase === 2) sawGrandPhase2 = true;
    if (ev.grandPhase === 3) sawGrandPhase3 = true;
    if (st.phase === "curtain_call") sawCurtain = true;
    if (st.phase === "ending_jelly") sawJelly = true;
    if (st.phase === "ending_pair") sawPair = true;
    if (st.phase === "ending_sigh") {
      sawSigh = true;
      if (env60.Kaeru.JiuAnim.getPose().expression === "sigh") sawSighExpression = true;
    }
    if (st.shareSnapshot && st.shareSnapshot.kind === "grand") grandSnapCaptured = true;
    if (st.phase === "result") break;
  }

  const end60 = env60.Kaeru.Game.getState();
  assert(sawGrandPhase1 && sawGrandPhase2 && sawGrandPhase3, "大合唱の全相(1〜3)を通過していません");
  assert(sawCurtain, "残り3球以下の実段階7でカーテンコールに入りませんでした");
  assert(sawJelly && sawPair && sawSigh, "終幕3段(全玉ぷるん→ペア→ひと息)を通過していません");
  assert(sawSighExpression, "通常カーテンコール終了後にジウのひと息表情が拍手に遮られました");
  assert(end60.phase === "result" && end60.spawnedCount === 60, `最終到達不正: phase=${end60.phase} spawned=${end60.spawnedCount}`);
  assert(end60.shareSnapshot.kind === "grand" || grandSnapCaptured, "大合唱スナップショットが優先撮影されていません");
  assert(env60.Kaeru.Storage.getDailyRunCount("2026-12-06") === 1, "成績記録が1回ではない");

  // B) 早期スキップ後も拍手(優先度99)が残り続けず、ひと息(優先度95)が勝つことを確認＋終幕中の即再戦
  const envSkip = createMockDOM(667);
  envSkip.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envSkip.advanceMs(1550, STEP);
  envSkip.Kaeru.Game.setSpawnedCountForTest(57); // 未出現3球ちょうど（境界: 3 <= 3 → 対象！）
  envSkip.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  envSkip.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });
  envSkip.advanceMs(2800, STEP);
  assert(envSkip.Kaeru.Game.getState().grandChorusCurtainEligible === true, "残り3球境界でカーテンコール対象になっていません");
  envSkip.Kaeru.Game.finalizeMatch();
  assert(envSkip.Kaeru.Game.getState().phase === "curtain_call", "curtain_call未遷移");
  envSkip.advanceMs(100, STEP); // 0.1秒で早期スキップ
  assert(envSkip.Kaeru.Game.skipCurtainCall() === true, "カーテンコール早期スキップ失敗");
  assert(envSkip.Kaeru.JiuAnim.getPose().activeEventKind !== "curtain_call", "早期スキップ後も拍手イベントが残っています");
  envSkip.advanceMs(650, STEP); // ending_jelly -> ending_pair
  envSkip.advanceMs(650, STEP); // ending_pair -> ending_sigh
  assert(envSkip.Kaeru.Game.getState().phase === "ending_sigh", "ending_sigh未遷移");
  assert(envSkip.Kaeru.JiuAnim.getPose().expression === "sigh", "早期スキップ後にジウひと息が表示されていません");

  // 終幕中(ending_sigh)に quickRetryBtn で即再戦できること
  envSkip.elementsById.quickRetryBtn.click();
  assert(envSkip.Kaeru.Game.getState().phase === "opening", "終幕中の即再戦で新規試合に戻れませんでした");

  // C) 残り4球境界（56球出現済み＝未出現4球）＆序盤大合唱ではカーテンコールに入らない
  const envRem4 = createMockDOM(667);
  envRem4.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envRem4.advanceMs(1550, STEP);
  envRem4.Kaeru.Game.setSpawnedCountForTest(56); // 未出現4球（境界: 4 > 3 → 非対象！）
  envRem4.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  envRem4.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });
  envRem4.advanceMs(2800, STEP);
  assert(envRem4.Kaeru.Game.getState().grandChorusOccurred === true, "大合唱未発生");
  assert(envRem4.Kaeru.Game.getState().grandChorusCurtainEligible === false, "残り4球境界でカーテンコール対象になってしまいました");
  envRem4.Kaeru.Game.finalizeMatch();
  assert(envRem4.Kaeru.Game.getState().phase === "ending_jelly", "残り4球境界でカーテンコールをスキップせず入ってしまいました");

  // D) 300秒安全上限の4経路（予備動作中／落下中／大合唱中／慈雨中）＋追加球ゼロ＋成績記録1回
  // D1: 予備動作中に300秒到達
  const env300W = createMockDOM(667);
  env300W.Kaeru.Game.startNewMatch(false, "2026-12-07");
  env300W.advanceMs(1550, STEP);
  env300W.advanceMs(100, STEP); // windup 中
  assert(env300W.Kaeru.Game.getState().windupActive === true, "D1: windup捕捉失敗");
  const spW0 = env300W.Kaeru.Game.getState().spawnedCount;
  env300W.setNowMs(env300W.getNowMs() + 300500);
  env300W.Kaeru.Game.tick(env300W.getNowMs());
  for (let i = 0; i < 300; i++) {
    env300W.advanceMs(50, STEP);
    if (env300W.Kaeru.Game.getState().phase === "result") break;
  }
  assert(env300W.Kaeru.Game.getState().phase === "result", "D1: リザルト未到達");
  assert(env300W.Kaeru.Game.getState().spawnedCount === spW0, "D1: 300秒後に予備動作玉が追加出現しました");
  assert(env300W.Kaeru.Storage.getDailyRunCount("2026-12-07") === 1, "D1: 成績記録が1回でない");

  // D2: 落下中に300秒到達
  const env300F = createMockDOM(667);
  env300F.Kaeru.Game.startNewMatch(false, "2026-12-08");
  env300F.advanceMs(1550, STEP);
  env300F.advanceMs(350, STEP); // 1球目落下中
  const spF0 = env300F.Kaeru.Game.getState().spawnedCount;
  assert(spF0 === 1 && env300F.Kaeru.Game.getState().guidedBall, "D2: 落下中捕捉失敗");
  env300F.setNowMs(env300F.getNowMs() + 300500);
  env300F.Kaeru.Game.tick(env300F.getNowMs());
  for (let i = 0; i < 300; i++) {
    env300F.advanceMs(50, STEP);
    if (env300F.Kaeru.Game.getState().phase === "result") break;
  }
  assert(env300F.Kaeru.Game.getState().phase === "result", "D2: リザルト未到達");
  assert(env300F.Kaeru.Game.getState().spawnedCount === spF0, "D2: 300秒後に追加球出現");

  // D3: 大合唱中に300秒到達（独立時計が止まらず発火し、大合唱完了後すぐ確定・追加球ゼロ）
  const env300G = createMockDOM(667);
  env300G.Kaeru.Game.startNewMatch(false, "2026-12-09");
  env300G.advanceMs(1550, STEP);
  env300G.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  env300G.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });
  env300G.advanceMs(250, STEP);
  assert(env300G.Kaeru.Effects.isGrandChorusActive(), "D3: 大合唱未開始");
  const spG0 = env300G.Kaeru.Game.getState().spawnedCount;
  const elapsedBefore = env300G.Kaeru.Game.getState().elapsedMatchMs;
  env300G.advanceMs(100, STEP);
  assert(env300G.Kaeru.Game.getState().elapsedMatchMs > elapsedBefore, "D3: 大合唱中に300秒時計が止まっています");
  env300G.setNowMs(env300G.getNowMs() + 300500);
  env300G.Kaeru.Game.tick(env300G.getNowMs());
  assert(env300G.Kaeru.Game.getState().safetyCapTriggered, "D3: 大合唱中の300秒到達が検知されず");
  assert(env300G.Kaeru.Effects.isGrandChorusActive(), "D3: 大合唱が途中で打ち切られました");
  for (let i = 0; i < 400; i++) {
    env300G.advanceMs(50, STEP);
    if (env300G.Kaeru.Game.getState().phase === "result") break;
  }
  assert(env300G.Kaeru.Game.getState().phase === "result", "D3: 大合唱後にリザルト未到達");
  assert(env300G.Kaeru.Game.getState().spawnedCount === spG0, "D3: 追加球が出現しました");

  // D4: 慈雨中に300秒到達
  const env300R = createMockDOM(667);
  env300R.Kaeru.Game.startNewMatch(false, "2026-12-10");
  env300R.advanceMs(1550, STEP);
  const tr = env300R.Kaeru.Game.getState().initialBoardInfo.firstTarget;
  for (let i = 0; i < 80; i++) {
    if (env300R.Kaeru.Game.getState().guidedBall) env300R.Kaeru.Game.setGuidePointer(true, tr.x, false);
    env300R.advanceMs(50, STEP);
    if (env300R.Kaeru.Game.getState().firstMergeDone) break;
  }
  env300R.Kaeru.Game.setGuidePointer(false);
  env300R.advanceMs(20500, STEP);
  assert(env300R.Kaeru.Game.triggerJiuRain(), "D4: 慈雨発動失敗");
  const spR0 = env300R.Kaeru.Game.getState().spawnedCount;
  env300R.setNowMs(env300R.getNowMs() + 285000);
  env300R.Kaeru.Game.tick(env300R.getNowMs());
  assert(env300R.Kaeru.Game.getState().safetyCapTriggered, "D4: 慈雨中の300秒到達未検知");
  for (let i = 0; i < 400; i++) {
    env300R.advanceMs(50, STEP);
    if (env300R.Kaeru.Game.getState().phase === "result") break;
  }
  assert(env300R.Kaeru.Game.getState().phase === "result", "D4: 慈雨後にリザルト未到達");
  assert(env300R.Kaeru.Game.getState().spawnedCount === spR0, "D4: 慈雨中300秒後に追加球出現");

  return "実段階7→大合唱→カーテンコール境界(3vs4)→拍手終了＆ひと息→300秒4経路(予備/落下/大合唱/慈雨)＆即再戦OK";
});

// =========================================================================
// Test 7: 指摘4 — リザルト先行表示・目安点計算中再戦・両サイズ一致・障害注入3種
// =========================================================================
runTest("7. [不変] リザルト先行表示・計算中再戦・両サイズ同目安点・障害注入3種", () => {
  const STEP = 1000 / 60;

  // A) 未キャッシュ時にリザルトが即開き、目安点計算中でも再戦できること
  const envAsync = createMockDOM(667);
  envAsync.Kaeru.Game.startNewMatch(false, "2026-12-11");
  envAsync.advanceMs(1550, STEP);
  envAsync.Kaeru.Game.finalizeMatch();
  // 終幕を進めるが、タイマーを消化せず result 遷移直後を観測する
  envAsync.advanceMs(2000, STEP, 0);
  const stRes = envAsync.Kaeru.Game.getState();
  assert(stRes.phase === "result", `result未到達: ${stRes.phase}`);
  assert(!envAsync.elementsById.resultOverlay.classList.contains("hidden"), "未キャッシュ時に結果画面が表示されていません");
  assert(stRes.benchmarkComputing === true && stRes.dailyBenchmarkScore === null, "目安点が同期計算されてしまいました");
  // 計算中に再戦ボタンが即動作
  envAsync.elementsById.retryBtn.click();
  assert(envAsync.Kaeru.Game.getState().phase === "opening", "目安点計算中の再戦に失敗");
  assert(envAsync.Kaeru.Game.getState().benchmarkComputing === false, "再戦後に目安点ジョブがキャンセルされていません");

  // B) 同日・同ルールで端末サイズ(667 vs 560)を変えても目安点は完全一致、ルール版キャッシュ管理
  const envB1 = createMockDOM(667);
  const envB2 = createMockDOM(560);
  const bench667 = envB1.Kaeru.InitialBoard.computeDailyBenchmarkScore(envB1.Matter, envB1.Kaeru.Game.getBowl(), "2026-12-12");
  const bench560 = envB2.Kaeru.InitialBoard.computeDailyBenchmarkScore(envB2.Matter, envB2.Kaeru.Game.getBowl(), "2026-12-12");
  assert(bench667 === bench560 && bench667 > 0, `端末サイズで目安点不一致: 667=${bench667}, 560=${bench560}`);
  assert(envB1.Kaeru.Storage.getDailyBenchmark("2026-12-12", envB1.Kaeru.RULES.RULE_VERSION) === bench667, "ルール版付きキャッシュ未保存");
  assert(envB1.Kaeru.Storage.getDailyBenchmark("2026-12-12", "v99.0") === null, "別ルール版でキャッシュが誤ヒットしました");

  // C) 障害注入1：目安点関数に例外を注入しても成績と再戦が生存
  const envErrBench = createMockDOM(667);
  envErrBench.Kaeru.InitialBoard.computeDailyBenchmarkScore = function () {
    throw new Error("Injected benchmark failure");
  };
  envErrBench.Kaeru.Game.startNewMatch(false, "2026-12-13");
  envErrBench.advanceMs(1550, STEP);
  envErrBench.Kaeru.Game.finalizeMatch();
  envErrBench.advanceMs(2200, STEP);
  assert(envErrBench.Kaeru.Game.getState().phase === "result", "目安点例外でresult到達失敗");
  assert(!envErrBench.elementsById.resultOverlay.classList.contains("hidden"), "目安点例外で結果画面が非表示");
  assert(envErrBench.Kaeru.Game.getState().benchmarkError !== null, "目安点例外が記録されていない");
  envErrBench.elementsById.retryBtn.click();
  assert(envErrBench.Kaeru.Game.getState().phase === "opening", "目安点例外後に再戦不能");

  // D) 障害注入2：Canvas書き出し(toDataURL)失敗を注入しても成績と再戦が生存
  const envErrCanvas = createMockDOM(667, { failToDataURL: true });
  envErrCanvas.Kaeru.Game.startNewMatch(false, "2026-12-14");
  envErrCanvas.advanceMs(1550, STEP);
  envErrCanvas.Kaeru.Game.finalizeMatch();
  envErrCanvas.advanceMs(2200, STEP);
  assert(envErrCanvas.Kaeru.Game.getState().phase === "result", "Canvas失敗でresult到達失敗");
  assert(!envErrCanvas.elementsById.resultOverlay.classList.contains("hidden"), "Canvas失敗で結果画面が非表示");
  envErrCanvas.elementsById.retryBtn.click();
  assert(envErrCanvas.Kaeru.Game.getState().phase === "opening", "Canvas失敗後に再戦不能");

  // E) 障害注入3：localStorage拒否を注入しても成績と再戦が生存
  const envErrStore = createMockDOM(667, { failStorage: true });
  envErrStore.Kaeru.Game.startNewMatch(false, "2026-12-15");
  envErrStore.advanceMs(1550, STEP);
  envErrStore.Kaeru.Game.finalizeMatch();
  envErrStore.advanceMs(2200, STEP);
  assert(envErrStore.Kaeru.Game.getState().phase === "result", "ストレージ拒否でresult到達失敗");
  assert(!envErrStore.elementsById.resultOverlay.classList.contains("hidden"), "ストレージ拒否で結果画面が非表示");
  envErrStore.elementsById.retryBtn.click();
  assert(envErrStore.Kaeru.Game.getState().phase === "opening", "ストレージ拒否後に再戦不能");

  return `先行表示＆計算中再戦OK, 両サイズ目安点一致(${bench667}), 例外/Canvas失敗/ストレージ拒否全生存OK`;
});

// =========================================================================
// Test 8: 指摘5 — こぼれ境界・クールダウンまたぎ・震え分離・減点のジウ反映・慈雨中断復帰＆顔出し
// =========================================================================
runTest("8. [不変＋v2.2値契約] こぼれ境界・クールダウン分割・震え分離・減点反映・慈雨(15s)中断復帰＆顔出し", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru, Matter } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-05");
  env.advanceMs(1550, STEP);
  const bowl = Kaeru.Game.getBowl();

  // A) 誘導中の球を警戒線上に2.5秒以上置いてもこぼれ対象外
  const guidedDummy = Kaeru.Game.spawnBallBody(1, 187, bowl.dangerY - 10, false, 0, 0, { landed: false, isGuided: true });
  Matter.Body.setStatic(guidedDummy, true);
  for (let t = 0; t < 30; t++) Kaeru.Game.updateOverflow(0.1);
  assert(Kaeru.Game.getState().spillCount === 0, "誘導中の球がこぼれ対象になりました");
  Matter.World.remove(Kaeru.Game.getEngine().world, guidedDummy);
  Kaeru.Game.getBalls().splice(Kaeru.Game.getBalls().indexOf(guidedDummy), 1);

  // B) 着地済み玉2個（高さ違い）→ 2.4秒ではこぼれず、2.5秒で最上部の1個だけこぼれる
  const highB = Kaeru.Game.spawnBallBody(1, 140, bowl.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  const lowB = Kaeru.Game.spawnBallBody(1, 220, bowl.dangerY - 4, false, 0, 0, { landed: true, isGuided: false });
  Matter.Body.setStatic(highB, true);
  Matter.Body.setStatic(lowB, true);

  // 減点のジウ持続層反映を確認するため、先にジウのスコアを1300(tier>=1)にしておく
  Kaeru.JiuAnim.recordScore(1300, 1300);
  for (let t = 0; t < 24; t++) Kaeru.Game.updateOverflow(0.1);
  assert(Kaeru.Game.getState().spillCount === 0, "2.4秒で早まってこぼれました");
  Kaeru.Game.updateOverflow(0.1);
  assert(Kaeru.Game.getState().spillCount === 1, "2.5秒到達でこぼれませんでした");
  assert(Kaeru.Game.getBalls().indexOf(highB) === -1 && Kaeru.Game.getBalls().indexOf(lowB) !== -1, "最上部の1個以外が除去されました");

  // 減点後の総得点がジウ持続層に反映されている
  assert(Kaeru.JiuAnim.getPose().cumulativeScore === Math.max(0, Kaeru.Game.getState().score), "減点後の総得点がジウ持続層に未反映");

  // C) クールダウン中も超過玉の見た目震え(visualOverflowTimer)は消えず、かつ満了またぎフレームでは満了後時間のみ加算
  assert(Kaeru.Game.getState().spillCooldown >= 2.49, "クールダウン2.5s未設定");
  for (let t = 0; t < 24; t++) Kaeru.Game.updateOverflow(0.1); // 2.4s 経過 → 残り0.1s
  assert(lowB.overflowTimer === 0, "クールダウン中に overflowTimer が増加しました");
  assert(lowB.visualOverflowTimer > 0.5, "クールダウン中に警戒超過玉の震えタイマーが消えました");

  // クールダウン残り 0.1s をまたいで 0.16s 進める → overflowTimer は 0.06s だけ加算されるべき
  Kaeru.Game.updateOverflow(0.16);
  assert(Math.abs(lowB.overflowTimer - 0.06) < 0.005, `クールダウン満了またぎ加算が不正確: ${lowB.overflowTimer.toFixed(4)} (期待 0.06)`);

  // D) 9回目以降も除去のみ継続（減点は8回=-600で打ち止め）
  const extraBalls = [];
  for (let i = 0; i < 10; i++) {
    const eb = Kaeru.Game.spawnBallBody(1, 55 + i * 24, bowl.dangerY - 8, false, 0, 0, { landed: true, isGuided: false });
    Matter.Body.setStatic(eb, true);
    extraBalls.push(eb);
  }
  const scoreBeforeRest = Kaeru.Game.getState().score;
  for (let rep = 0; rep < 9; rep++) {
    for (let t = 0; t < 55; t++) Kaeru.Game.updateOverflow(0.1);
  }
  const stSpillEnd = Kaeru.Game.getState();
  assert(stSpillEnd.spillCount >= 10, `10回以上のこぼれ未達: ${stSpillEnd.spillCount}`);
  assert(stSpillEnd.spillPenaltyCount === 8, `減点上限8超過: ${stSpillEnd.spillPenaltyCount}`);
  assert(stSpillEnd.score === scoreBeforeRest - 7 * 75, "9回目以降も減点されました");

  // E) 慈雨：初合体+15秒後1回限り・段階1〜3着地玉のみ浮力・落下中の玉は沈み続ける・大合唱中断復帰＆雨上がり顔出し
  const envR = createMockDOM(667);
  envR.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envR.advanceMs(1550, STEP);
  assert(!envR.Kaeru.Game.triggerJiuRain(), "初合体前に慈雨が発動しました");
  const ft = envR.Kaeru.Game.getState().initialBoardInfo.firstTarget;
  for (let i = 0; i < 80; i++) {
    if (envR.Kaeru.Game.getState().guidedBall) envR.Kaeru.Game.setGuidePointer(true, ft.x, false);
    envR.advanceMs(50, STEP);
    if (envR.Kaeru.Game.getState().firstMergeDone) break;
  }
  envR.Kaeru.Game.setGuidePointer(false);
  assert(!envR.Kaeru.Game.triggerJiuRain(), "15秒未満で慈雨が発動しました");
  envR.advanceMs(15500, STEP);

  // 落下中の玉が存在するタイミングで慈雨を発動し、落下中の玉が沈み続けることを確認
  for (let i = 0; i < 250; i++) {
    envR.advanceMs(STEP, STEP);
    if (envR.Kaeru.Game.getState().guidedBall) break;
  }
  const fallingInRain = envR.Kaeru.Game.getState().guidedBall;
  assert(fallingInRain, "慈雨テスト用の落下玉が見つかりません");
  const yFall0 = fallingInRain.position.y;
  assert(envR.Kaeru.Game.triggerJiuRain() === true, "慈雨発動失敗");
  assert(envR.Kaeru.Game.triggerJiuRain() === false, "慈雨が2回発動できてしまいました");
  envR.advanceMs(180, STEP);
  assert(fallingInRain.position.y > yFall0 + 10, "慈雨中に落下中の玉が沈んでいません");

  // 慈雨の途中で実段階7を発生させ大合唱で中断→大合唱終了後に慈雨が復帰し、雨上がりのカエル顔出しが実行されること
  envR.Kaeru.Game.spawnBallBody(6, 134, 300, false, 0, 0, { landed: true });
  envR.Kaeru.Game.spawnBallBody(6, 238, 300, false, 0, 0, { landed: true });
  let sawOverlap = false;
  let sawResumeAfterChorus = false;
  let sawRainPeekAfterResume = false;
  let chorusEnded = false;
  for (let i = 0; i < 420; i++) {
    envR.advanceMs(STEP, STEP);
    const rActive = envR.Kaeru.Effects.isRainActive();
    const gActive = envR.Kaeru.Effects.isGrandChorusActive();
    if (rActive && gActive) sawOverlap = true;
    if (sawOverlap && !gActive) chorusEnded = true;
    if (chorusEnded && rActive) sawResumeAfterChorus = true;
    if (chorusEnded && envR.Kaeru.Game.getBalls().some((b) => b.rainRevealTarget && b.jelly && b.jelly.peekTimer > 0)) {
      sawRainPeekAfterResume = true;
    }
    if (chorusEnded && !rActive && sawRainPeekAfterResume) break;
  }
  assert(sawOverlap, "慈雨と大合唱の重複が発生していません");
  assert(sawResumeAfterChorus, "大合唱終了後に慈雨が再開していません");
  assert(sawRainPeekAfterResume, "大合唱中断復帰後の雨上がりカエル顔出しが確認できませんでした");

  return "誘導除外・最上部1個・クールダウン分割(0.06s)・震え継続・減点ジウ反映・慈雨大合唱中断復帰＆顔出しOK";
});

// =========================================================================
// Test 9 [v2.2値契約]: ジウ論点1（顔オーバーレイ全撤去・単一ピボット・記号外側配置）・5段階識別・節目保留消費・ピンチ・118BPM同期
// =========================================================================
runTest("9. [v2.2値契約] ジウ顔オーバーレイ廃止＆単一ピボット・記号外側配置・5段階・節目保留・118BPM同期", () => {
  const env = createMockDOM(667);
  const { Kaeru } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-08");
  env.advanceMs(1550);

  // A) 単一ピボット全体変換 & 顔パーツ重ね描き 0 件 & ソースコードに顔パーツ関数なし
  const jiuSrc = fs.readFileSync(path.join(ROOT, "js/jiu.js"), "utf8");
  assert(!jiuSrc.includes("drawUpperBodyAccents"), "js/jiu.js に drawUpperBodyAccents が残っています");
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.setGuideDirection(0.8);
  Kaeru.JiuAnim.setPinchState(0.92, true);
  for (let i = 0; i < 12; i++) Kaeru.JiuAnim.update(0.05);
  Kaeru.Jiu.markBgDirty();
  Kaeru.Game.render(1.0, 1000);
  const m = Kaeru.Jiu.getLastRenderMetrics();
  assert(m.singlePivot === true, "単一ピボット描画フラグが true ではない");
  assert(m.faceOverlayCount === 0, `顔パーツオーバーレイ数が0ではない: ${m.faceOverlayCount}`);
  assert(Math.abs(m.offsetX) > 0.5 && Math.abs(m.rotation) > 0.005, `単一ピボット全体変換が動作していない: ${JSON.stringify(m)}`);
  // 全記号が顔輪郭(faceContourRect)の外側にあること
  for (const exprCase of [
    () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.setPinchState(0.95, true); },
    () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.recordScore(10000, 10000); for (let k = 0; k < 40; k++) Kaeru.JiuAnim.update(0.05); },
    () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.setEncore(true); },
    () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onEndingSigh(); Kaeru.JiuAnim.update(0.2); }
  ]) {
    exprCase();
    Kaeru.JiuAnim.update(0.05);
    Kaeru.Jiu.markBgDirty();
    Kaeru.Game.render(2.0, 2000);
    const mc = Kaeru.Jiu.getLastRenderMetrics();
    const fc = mc.faceContourRect;
    for (const sym of mc.symbolPositions) {
      const insideFace = sym.x > fc.left && sym.x < fc.right && sym.y > fc.top && sym.y < fc.bottom;
      assert(!insideFace, `記号(${sym.kind})が顔輪郭内(${sym.x.toFixed(1)},${sym.y.toFixed(1)})に重なっています rect=${JSON.stringify(fc)}`);
    }
  }

  // B) 5段階それぞれに固有の表情・持続動作が割り当てられている
  const tierExprs = new Set();
  const tierMotions = new Set();
  const sampleScores = [0, 1300, 4200, 9800, 18000];
  for (let t = 0; t < 5; t++) {
    Kaeru.JiuAnim.reset();
    if (sampleScores[t] > 0) Kaeru.JiuAnim.recordScore(sampleScores[t], 120);
    for (let k = 0; k < 40; k++) Kaeru.JiuAnim.update(0.05);
    const p = Kaeru.JiuAnim.getPose();
    assert(p.tier === t, `tier ${t} に到達せず: ${p.tier}`);
    tierExprs.add(p.expression);
    tierMotions.add(p.sustainedMotion);
  }
  assert(tierExprs.size === 5 && tierMotions.size === 5, "5段階の持続表現が重複");

  // C) 節目祝いと初誕生の優先度＆描画消費
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onFirstBirth(5, 0.6, 0.3);
  const rBlocked = Kaeru.JiuAnim.recordScore(1500, 1500);
  assert(rBlocked.deferred === true && Kaeru.JiuAnim.getPose().highestTierCelebrated === 0, "遮られた節目祝いが未描画消費");
  for (let k = 0; k < 35; k++) Kaeru.JiuAnim.update(0.05);
  assert(Kaeru.JiuAnim.getPose().activeEventKind === "tier_celebrate", "保留節目祝いが発火していません");
  Kaeru.Jiu.markBgDirty();
  Kaeru.Game.render(3.0, 3000);
  assert(Kaeru.JiuAnim.getPose().highestTierCelebrated === 1, "描画後に節目祝いが消費されていません");

  // D) ピンチ遷移（8割 → 9割 → 72%以下安堵）
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.setPinchState(0.84, true);
  for (let k = 0; k < 10; k++) Kaeru.JiuAnim.update(0.05);
  assert(Kaeru.JiuAnim.getPose().expression === "worry" && Kaeru.JiuAnim.getPose().pinchLean > 0.35, "8割前のめり未動作");
  Kaeru.JiuAnim.setPinchState(0.93, true);
  for (let k = 0; k < 10; k++) Kaeru.JiuAnim.update(0.05);
  assert(Kaeru.JiuAnim.getPose().expression === "fluster" && Kaeru.JiuAnim.getPose().pinchLean > 0.75, "9割慌て未動作");
  Kaeru.JiuAnim.setPinchState(0.68, true);
  Kaeru.JiuAnim.update(0.05);
  assert(Kaeru.JiuAnim.getPose().expression === "relief", "安堵遷移未動作");

  // E) 共通拍時計 118 BPM 同期確認
  const pBeat = Kaeru.JiuAnim.getPose();
  const aBeat = Kaeru.Audio.getBeatState(pBeat.timeSec);
  assert(aBeat.bpm === 118, `BGM BPM が 118 ではない: ${aBeat.bpm}`);
  assert(Math.abs(pBeat.beatPhase - aBeat.beatPhase) < 1e-6, "ジウの拍位相と Audio の共通拍が同期していません");

  return "顔オーバーレイ0件・単一ピボット全体変換・全記号顔輪郭外側・5段階/節目/ピンチ・118BPM同期OK";
});

// =========================================================================
// Test 10: 指摘7 — スマホジェスチャー分離・慈雨ボタン厳密判定・短画面44px＆12px玉かご非重複・負荷計測フック
// =========================================================================
runTest("10. [不変] ジェスチャー分離(6px/2本指/cancel/慈雨)・短画面44px＆12px玉かご・負荷計測", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(560);
  const { Kaeru, elementsById } = env;
  const canvas = elementsById.gameCanvas;
  const rainBtn = elementsById.jiuRainBtn;
  Kaeru.Game.startNewMatch(false, "2026-12-04");
  env.advanceMs(1550, STEP);
  env.advanceMs(350, STEP); // 1球目落下中

  // 座標変換ヘルパー：論理座標 → クライアント座標（短画面560での変換検証も兼ねる）
  const vt = Kaeru.Game.getViewTransform();
  function logicalToClient(lx, ly) {
    return { clientX: vt.tx + lx * vt.scale, clientY: vt.ty + ly * vt.scale };
  }

  const landedBall = Kaeru.Game.getBalls().find((b) => b.landed && !b.isGuided);
  assert(landedBall, "着地済み玉が見つかりません");
  const cBall = logicalToClient(landedBall.position.x, landedBall.position.y);

  // 1) 着地済み玉の上から開始し 6論理px 未満で離す → ぷるんのみ発動、誘導は開始しない
  landedBall.jelly.deform = 0;
  landedBall.jelly.deformVel = 0;
  canvas.dispatchEvent("pointerdown", { pointerId: 1, clientX: cBall.clientX, clientY: cBall.clientY });
  assert(Kaeru.Game.getState().pointerMode === "pending_tap", "着地済み玉ダウン直後に pending_tap になっていません");
  assert(Math.abs(landedBall.jelly.deform) === 0 && Math.abs(landedBall.jelly.deformVel) === 0, "pointerdown時点で即ぷるんが発火しています");
  canvas.dispatchEvent("pointermove", { pointerId: 1, clientX: cBall.clientX + 2, clientY: cBall.clientY + 1 });
  assert(Kaeru.Game.getState().pointerMode === "pending_tap", "6px未満の移動で誘導へ誤移行しました");
  canvas.dispatchEvent("pointerup", { pointerId: 1, clientX: cBall.clientX + 2, clientY: cBall.clientY + 1 });
  assert(Math.abs(landedBall.jelly.deform) > 0.05 || Math.abs(landedBall.jelly.deformVel) > 0.5, "6px未満タップ離しでぷるんが発火しませんでした");

  // 2) 着地済み玉の上から開始し 6論理px 以上ドラッグ → 誘導へ移行し、離してもぷるんしない
  landedBall.jelly.deform = 0;
  landedBall.jelly.deformVel = 0;
  canvas.dispatchEvent("pointerdown", { pointerId: 2, clientX: cBall.clientX, clientY: cBall.clientY });
  canvas.dispatchEvent("pointermove", { pointerId: 2, clientX: cBall.clientX + 16, clientY: cBall.clientY });
  assert(Kaeru.Game.getState().pointerMode === "guide", "6論理px以上の移動で誘導へ移行しませんでした");
  // 2本目の指で別の着地済み玉を押しても無視される（ぷるんも所有権奪取も起きない）
  const landedBall2 = Kaeru.Game.getBalls().find((b) => b.landed && !b.isGuided && b !== landedBall);
  landedBall2.jelly.deform = 0;
  landedBall2.jelly.deformVel = 0;
  const cBall2 = logicalToClient(landedBall2.position.x, landedBall2.position.y);
  canvas.dispatchEvent("pointerdown", { pointerId: 3, clientX: cBall2.clientX, clientY: cBall2.clientY });
  canvas.dispatchEvent("pointerup", { pointerId: 3, clientX: cBall2.clientX, clientY: cBall2.clientY });
  assert(Math.abs(landedBall2.jelly.deform) === 0 && Math.abs(landedBall2.jelly.deformVel) === 0, "2本目の指でぷるんが誤発火しました");
  assert(Kaeru.Game.getState().activePointerId === 2, "2本目の指が所有権を奪いました");
  canvas.dispatchEvent("pointerup", { pointerId: 2, clientX: cBall.clientX + 16, clientY: cBall.clientY });
  assert(Math.abs(landedBall.jelly.deform) === 0, "ドラッグ移行後にぷるんが誤発火しました");

  // 3) pointercancel ではぷるんも残留入力も起きない
  canvas.dispatchEvent("pointerdown", { pointerId: 4, clientX: cBall.clientX, clientY: cBall.clientY });
  canvas.dispatchEvent("pointercancel", { pointerId: 4, clientX: cBall.clientX, clientY: cBall.clientY });
  assert(Kaeru.Game.getState().activePointerId === null && Math.abs(landedBall.jelly.deform) === 0, "pointercancel処理不正");

  // 4) 下スワイプ急ぎ落とし
  const gb = Kaeru.Game.getState().guidedBall;
  assert(gb && !gb.fastDrop, "落下玉が見つかりません");
  canvas.dispatchEvent("pointerdown", { pointerId: 5, clientX: 180, clientY: 200 });
  canvas.dispatchEvent("pointermove", { pointerId: 5, clientX: 182, clientY: 260 });
  assert(gb.fastDrop === true, "下スワイプで急ぎ落としが発動しませんでした");
  canvas.dispatchEvent("pointerup", { pointerId: 5, clientX: 182, clientY: 260 });

  // 5) 慈雨ボタン：盤面からのドラッグ、ボタンからの指ずれでは発動せず、ボタン内開始＆終了の短いタップのみ発動（誘導・急ぎ落としゼロ）
  // まず慈雨解禁状態を作る
  const envRainG = createMockDOM(560);
  envRainG.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envRainG.advanceMs(1550, STEP);
  const ftr = envRainG.Kaeru.Game.getState().initialBoardInfo.firstTarget;
  for (let i = 0; i < 80; i++) {
    if (envRainG.Kaeru.Game.getState().guidedBall) envRainG.Kaeru.Game.setGuidePointer(true, ftr.x, false);
    envRainG.advanceMs(50, STEP);
    if (envRainG.Kaeru.Game.getState().firstMergeDone) break;
  }
  envRainG.Kaeru.Game.setGuidePointer(false);
  envRainG.advanceMs(15500, STEP);
  assert(envRainG.Kaeru.Game.getState().jiuUnlocked, "慈雨未解禁");
  const rRect = envRainG.elementsById.jiuRainBtn.getBoundingClientRect();

  // (5a) 盤面からボタンへのドラッグ → 慈雨発動しない
  envRainG.elementsById.gameCanvas.dispatchEvent("pointerdown", { pointerId: 10, clientX: 180, clientY: 260 });
  envRainG.elementsById.jiuRainBtn.dispatchEvent("pointerup", { pointerId: 10, clientX: rRect.left + 20, clientY: rRect.top + 20 });
  envRainG.elementsById.gameCanvas.dispatchEvent("pointerup", { pointerId: 10, clientX: rRect.left + 20, clientY: rRect.top + 20 });
  assert(!envRainG.Kaeru.Game.getState().jiuUsed, "盤面からボタンへのドラッグで慈雨が誤発動しました");

  // (5b) ボタン内開始 → ボタン外へ指ずれして離す → 慈雨発動しない＆誘導/急ぎ落としも起きない
  envRainG.elementsById.jiuRainBtn.dispatchEvent("pointerdown", { pointerId: 11, clientX: rRect.left + 20, clientY: rRect.top + 20 });
  envRainG.sandbox.dispatchWindowEvent("pointerup", { pointerId: 11, clientX: 50, clientY: 200 });
  assert(!envRainG.Kaeru.Game.getState().jiuUsed, "ボタンからの指ずれで慈雨が誤発動しました");
  assert(envRainG.Kaeru.Game.getState().activePointerId === null, "慈雨ボタン操作が盤面誘導へ漏れました");

  // (5c) ボタン内で始まり同じボタン内で終わった短いタップ → 慈雨発動＆誘導・急ぎ落としゼロ
  const gBeforeRainTap = envRainG.Kaeru.Game.getState().guidedBall;
  const fastBefore = gBeforeRainTap ? gBeforeRainTap.fastDrop : false;
  envRainG.elementsById.jiuRainBtn.dispatchEvent("pointerdown", { pointerId: 12, clientX: rRect.left + 20, clientY: rRect.top + 20 });
  envRainG.advanceMs(60, STEP);
  envRainG.elementsById.jiuRainBtn.dispatchEvent("pointerup", { pointerId: 12, clientX: rRect.left + 22, clientY: rRect.top + 20 });
  assert(envRainG.Kaeru.Game.getState().jiuUsed === true, "慈雨ボタンの正常タップで発動しませんでした");
  assert(envRainG.Kaeru.Game.getState().activePointerId === null, "慈雨タップで盤面誘導が発生しました");
  if (gBeforeRainTap) assert(gBeforeRainTap.fastDrop === fastBefore, "慈雨タップで急ぎ落としが誤発火しました");

  // 6) 短画面(375×560) CSS 44px以上＆ドック非重複＆玉かご12 CSS px以上＆予備動作玉非重複
  const css = fs.readFileSync(path.join(ROOT, "css/style.css"), "utf8");
  const shortBtnBlock = css.match(/\.game-stage\.short-layout\s+\.jiu-rain-btn\s*\{[^}]*\}/);
  assert(shortBtnBlock && /height:\s*(4[4-9]|[5-9]\d)px/.test(shortBtnBlock[0]), "短画面の慈雨ボタンが44px以上になっていません");
  const dispBowl560 = env.Kaeru.Game.getDisplayBowl();
  const dockTop560 = 560 - 4 - 46; // bottom:4px, height:46px => y=510
  assert(dispBowl560.y1 < dockTop560, `短画面で水鉢下端(${dispBowl560.y1})がドック上端(${dockTop560})と重なります`);

  for (const hCheck of [667, 560]) {
    const eCheck = createMockDOM(hCheck);
    const db = eCheck.Kaeru.Game.getDisplayBowl();
    const vtc = eCheck.Kaeru.Game.getViewTransform();
    const m10 = eCheck.Kaeru.Jiu.getBallBasketMetrics(db, 10);
    const m3 = eCheck.Kaeru.Jiu.getBallBasketMetrics(db, 3);
    assert(m10.fontSizePx >= 12, `H=${hCheck}: 玉かご残り数字が12px未満 (${m10.fontSizePx}px)`);
    assert(m10.pillText === "あと10" && m3.pillText === "あと3" && !m10.isSignal3 && m3.isSignal3, "残り10と3の判別情報が不正");

    // 予備動作の玉と数字ラベルが全出現X・全進行度で重ならないことを確認
    for (const sx of [66, 128, 187, 309]) {
      const dsx = vtc.tx + sx * vtc.scale;
      for (const prog of [0, 0.25, 0.5, 0.75, 1.0]) {
        const wb = eCheck.Kaeru.Jiu.getWindupBallBounds(db, 3, dsx, prog, vtc.scale);
        const pillBox = { left: m10.pillRect.x, right: m10.pillRect.right, top: m10.pillRect.y, bottom: m10.pillRect.bottom };
        assert(!rectsOverlap(pillBox, wb), `H=${hCheck} sx=${sx} prog=${prog}: 玉かご数字と予備動作玉が重複`);
      }
    }
  }

  // 7) 負荷計測フック：背景再生成 vs 毎フレーム合成・玉変形/クリップ・慈雨/合唱粒子の個別計測
  envRainG.Kaeru.Game.resetPerfStats();
  for (let f = 0; f < 60; f++) {
    envRainG.advanceMs(16.6667, 16.6667);
  }
  const perf = envRainG.Kaeru.Game.getPerfStats();
  assert(perf.bgComposites === 60, `毎フレーム合成回数が60ではない: ${perf.bgComposites}`);
  assert(perf.bgRegenerations <= 35 && perf.bgRegenerations >= 25, `背景30fps再生成回数が想定外: ${perf.bgRegenerations}`);
  assert(perf.ballRestingDraws + perf.ballDeformedDraws > 0, "玉描画計測が記録されていません");
  assert(perf.rainParticleDraws > 0, "慈雨粒子計測が記録されていません");

  return `6px分離/2本指/cancel/慈雨厳密タップOK, 短画面44pxドック＆12.5px玉かご非重複OK, 負荷個別計測(bg再生成${perf.bgRegenerations}/合成${perf.bgComposites}/慈雨粒子${perf.rainParticleDraws})OK`;
});

// =========================================================================
// Test 11: 60球フル完走統合テスト（追加球ゼロ・リザルト確定・目安点算出・シェア画像生成）
// =========================================================================
runTest("11. [不変] 60球固定フル完走統合テスト（追加球ゼロ・目安点＆シェア画像非同期確定）", () => {
  const env = createMockDOM(667);
  const { Kaeru } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-06");
  env.advanceMs(1550);

  let steps = 0;
  while (steps < 5200) {
    const st = Kaeru.Game.getState();
    if (st.guidedBall) Kaeru.Game.setGuidePointer(true, st.guidedBall.spawnOriginX, true);
    else Kaeru.Game.setGuidePointer(false);
    env.advanceMs(50);
    steps++;
    if (Kaeru.Game.getState().phase === "result") break;
  }

  // 非同期の目安点＆シェア画像タイマーを完走させる
  env.runDueTimers(500);
  const endSt = Kaeru.Game.getState();
  assert(endSt.spawnedCount === 60 && endSt.remainingBalls === 0, `60球完走失敗: spawned=${endSt.spawnedCount}`);
  assert(endSt.phase === "result" && endSt.matchFinalized, `リザルト未到達: ${endSt.phase}`);
  assert(typeof endSt.dailyBenchmarkScore === "number" && endSt.dailyBenchmarkScore >= 0, "非同期目安点が確定していません");
  assert(endSt.shareSnapshot && endSt.shareSnapshot.dataUrl, "非同期シェア画像が未生成です");

  return `60球完走(経過${(endSt.elapsedMatchMs / 1000).toFixed(1)}s, スコア${endSt.score}, 目安点${endSt.dailyBenchmarkScore})`;
});

// =========================================================================
// Test 12 [v2.2固定盤面テスト]: ①候補なし1ステップ確定 ②50ms/75ms遅れ飛び級 ③連鎖2段目以降でも②成立 ④保留中の穴落ち込み0px ⑤n>=4帰結
// =========================================================================
runTest("12. [v2.2固定盤面] ①1ステップ即時確定 ②50ms/75ms遅れ飛び級 ③連鎖2段目飛び級 ④保留中穴落ち込み0px ⑤n>=4", () => {
  // ① 候補なしペア合体が1物理ステップ以内に確定（元玉除去・新玉生成・加点・因果タグ同一ステップ完了）
  const env1 = createMockDOM(667);
  env1.Kaeru.Game.startNewMatch(false, "2026-12-01");
  env1.advanceMs(1550);
  env1.Kaeru.Game.clearBoardBallsForTest();
  env1.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
  env1.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true }); // dist=29 <= 30
  env1.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const st1 = env1.Kaeru.Game.getState();
  const balls1 = env1.Kaeru.Game.getBalls();
  assert(balls1.length === 1 && balls1[0].stage === 2, `① 1ステップで段階2が生成されていない: count=${balls1.length} stage=${balls1[0] && balls1[0].stage}`);
  assert(st1.score === env1.Kaeru.STAGES[2].score, `① 1ステップで加点されていない: ${st1.score}`);
  assert(balls1[0].causalChain && balls1[0].causalChain.groupId >= 1, "① 1ステップで因果タグが付与されていない");
  assert(balls1[0].jelly.popScale === 0, `① 新玉が等倍(popScale=0)で生成されていない: ${balls1[0].jelly.popScale}`);
  assert(st1.mergeLog.length === 1 && st1.mergeLog[0].stepsHeld === 0, `① 保留なしで確定していない: ${JSON.stringify(st1.mergeLog)}`);

  // ② 保留窓の境界（4ステップ目に0.15*R以内→飛び級、5ステップ目まで入らない→4ステップ目に通常確定）＋既存50ms/75ms相当ケースの実測記録
  function runHoldWindowCase(label, initGapPx, initVy) {
    const env = createMockDOM(667);
    env.Kaeru.Game.startNewMatch(false, "2026-12-01");
    env.advanceMs(1550);
    env.Kaeru.Game.clearBoardBallsForTest();
    const R = env.Kaeru.STAGES[1].radius; // 15
    const triggerGap = env.Kaeru.RULES.MERGE_LEAPFROG_GAP_RATIO * R; // 2.25px
    const floorY = env.Kaeru.Game.getBowl().y1 - 4 - R;
    const bA = env.Kaeru.Game.spawnBallBody(1, 160, floorY, false, 0, 0, { landed: true });
    const bB = env.Kaeru.Game.spawnBallBody(1, 160 + 2 * R - 1.0, floorY, false, 0, 0, { landed: true });
    const bC = env.Kaeru.Game.spawnBallBody(1, 160 + 2 * R - 1.0, floorY - 2 * R - initGapPx, false, 0, initVy, { landed: true });

    // ステップ0（起点：ペアの接触検出ステップ）で保留に入ることを確認
    env.Kaeru.Game.stepPhysicsOnlyForTest(1);
    const originStep = env.Kaeru.Game.getState().physicsStepCount;
    assert(env.Kaeru.Game.getState().mergeHoldsCount === 1, `${label}: 起点ステップで条件付き保留に入っていません`);

    let proximityReachedStep = null;
    let proximityReachedMs = null;
    for (let k = 1; k <= 6; k++) {
      env.Kaeru.Game.stepPhysicsOnlyForTest(1);
      const stNow = env.Kaeru.Game.getState();
      if (proximityReachedStep === null && !bA.mergedFlag && !bB.mergedFlag && !bC.mergedFlag) {
        const gA = Math.hypot(bC.position.x - bA.position.x, bC.position.y - bA.position.y) - 2 * R;
        const gB = Math.hypot(bC.position.x - bB.position.x, bC.position.y - bB.position.y) - 2 * R;
        if (Math.min(gA, gB) <= triggerGap + 1e-6) {
          proximityReachedStep = k;
          proximityReachedMs = (k * 1000) / 60;
        }
      }
      if (stNow.mergeLog.length > 0) {
        if (proximityReachedStep === null && stNow.mergeLog[0].isLeapfrog) {
          proximityReachedStep = k;
          proximityReachedMs = (k * 1000) / 60;
        }
        return {
          originStep,
          commitStepOffset: stNow.physicsStepCount - originStep,
          proximityReachedStep,
          proximityReachedMs,
          merge: stNow.mergeLog[0],
          score: stNow.score,
          balls: env.Kaeru.Game.getBalls().map((b) => b.stage)
        };
      }
    }
    throw new Error(`${label}: 6ステップ以内に確定しませんでした`);
  }

  // (②a) 4ステップ目ちょうどに 0.15*R (=2.25px) 以内へ入る境界 → 飛び級確定(stepsHeld=4)
  const bound4 = runHoldWindowCase("4ステップ目境界", 17.0, 2.6);
  assert(bound4.merge.isLeapfrog === true, `4ステップ目境界で飛び級になっていません: ${JSON.stringify(bound4)}`);
  assert(bound4.merge.stepsHeld === 4 && bound4.commitStepOffset === 4, `4ステップ目境界の stepsHeld!=4: ${JSON.stringify(bound4)}`);
  assert(bound4.balls.length === 1 && bound4.balls[0] === 3, `4ステップ目境界の生成段階!=3: ${JSON.stringify(bound4.balls)}`);

  // (②b) 5ステップ目まで 0.15*R に入らない境界 → 4ステップ目に通常確定(isLeapfrog=false, stepsHeld=4)
  // 横向き接近（重力加速の影響なし）で step0 保留成立・step4 終了時 > 0.15*R・step5 で <= 0.15*R となる境界を検証
  const envB5 = createMockDOM(667);
  envB5.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envB5.advanceMs(1550);
  envB5.Kaeru.Game.clearBoardBallsForTest();
  const rB5 = envB5.Kaeru.STAGES[1].radius; // 15, 0.15*R = 2.25
  const fyB5 = envB5.Kaeru.Game.getBowl().y1 - 4 - rB5;
  const b5A = envB5.Kaeru.Game.spawnBallBody(1, 140, fyB5, false, 0, 0, { landed: true });
  const b5B = envB5.Kaeru.Game.spawnBallBody(1, 140 + 2 * rB5 - 1.0, fyB5, false, 0, 0, { landed: true });
  const b5C = envB5.Kaeru.Game.spawnBallBody(1, 140 + 2 * rB5 - 1.0 + 2 * rB5 + 14.5, fyB5, false, -2.5, 0, { landed: true });
  envB5.Kaeru.Game.stepPhysicsOnlyForTest(1); // 起点 step 0
  const originB5 = envB5.Kaeru.Game.getState().physicsStepCount;
  assert(envB5.Kaeru.Game.getState().mergeHoldsCount === 1, "5ステップ目境界: 起点ステップで条件付き保留に入っていません");
  for (let k = 1; k <= 3; k++) {
    envB5.Kaeru.Game.stepPhysicsOnlyForTest(1);
    assert(envB5.Kaeru.Game.getState().mergeLog.length === 0, `5ステップ目境界: ${k}ステップ目で早まって確定しました`);
  }
  envB5.Kaeru.Game.stepPhysicsOnlyForTest(1); // 4ステップ目：まだ 0.15*R 未到達のため通常確定
  const stB5 = envB5.Kaeru.Game.getState();
  const bsB5 = envB5.Kaeru.Game.getBalls().map((b) => b.stage);
  assert(stB5.mergeLog.length === 1 && stB5.mergeLog[0].isLeapfrog === false, `5ステップ目境界で誤って飛び級になりました: ${JSON.stringify(stB5.mergeLog)}`);
  assert(stB5.mergeLog[0].stepsHeld === 4 && stB5.physicsStepCount - originB5 === 4, `5ステップ目境界の通常確定タイミング!=4: ${JSON.stringify(stB5.mergeLog)}`);
  assert(bsB5.length === 2 && bsB5.includes(2) && bsB5.includes(1), `5ステップ目境界の残玉不正: ${JSON.stringify(bsB5)}`);
  // b5C はまだ未到達だった（5ステップ目まで入らなかった）ことを確認
  assert(!b5C.mergedFlag, "5ステップ目境界で3玉目が消費されています");

  // (②c) 既存50ms・75ms相当ケース（起点固定・実測近接成立時刻と stepsHeld を記録）
  const gStepEst = 0.2778;
  const gap50 = 2.6 * (50 / (1000 / 60)) + 0.5 * gStepEst * Math.pow(50 / (1000 / 60), 2);
  const gap75 = 2.6 * (75 / (1000 / 60)) + 0.5 * gStepEst * Math.pow(75 / (1000 / 60), 2);
  const leap50Res = runHoldWindowCase("50ms相当", gap50, 2.6);
  const leap75Res = runHoldWindowCase("75ms相当", gap75, 2.6);
  assert(leap50Res.merge.isLeapfrog && leap50Res.merge.chain === 1 && leap50Res.score === Math.round(env1.Kaeru.STAGES[3].score * 1.5), "50ms相当飛び級不正");
  assert(leap75Res.merge.isLeapfrog && leap75Res.merge.chain === 1 && leap75Res.score === Math.round(env1.Kaeru.STAGES[3].score * 1.5), "75ms相当飛び級不正");
  const leap50 = leap50Res.merge;
  const leap75 = leap75Res.merge;

  // ③ 連鎖2段目以降でも ②（50ms・75ms遅れ飛び級）が成立し、連鎖段数2のまま水増ししない
  function runChain2DelayedLeapfrog(delayMs) {
    const env = createMockDOM(667);
    env.Kaeru.Game.startNewMatch(false, "2026-12-01");
    env.advanceMs(1550);
    env.Kaeru.Game.clearBoardBallsForTest();
    const R1 = env.Kaeru.STAGES[1].radius; // 15
    const R2 = env.Kaeru.STAGES[2].radius; // 20
    const floorY1 = env.Kaeru.Game.getBowl().y1 - 4 - R1;
    const floorY2 = env.Kaeru.Game.getBowl().y1 - 4 - R2;
    // ステップ1で縦に重ねた段階1+1が即時合体し、(170, 578.5) に段階2を生成（連鎖1段目・既存段階2と初期重複ゼロ）
    env.Kaeru.Game.spawnBallBody(1, 170, floorY1, false, 0, 0, { landed: true });
    env.Kaeru.Game.spawnBallBody(1, 170, floorY1 - 2 * R1 + 1.0, false, 0, 0, { landed: true });
    // x=207 に既存の段階2を配置 → ステップ2で生成段階2と既存段階2が接触（連鎖2段目）
    env.Kaeru.Game.spawnBallBody(2, 207, floorY2, false, 0, 0, { landed: true });
    // 3玉目の段階2を直上から落下させ、連鎖2段目の接触(ステップ2)から delayMs 遅れで触れるよう配置
    const vStep = 2.6;
    const gStep = 0.2778;
    const delaySteps = delayMs / (1000 / 60) + 1;
    const gapPx = vStep * delaySteps + 0.5 * gStep * delaySteps * delaySteps;
    env.Kaeru.Game.spawnBallBody(2, 207, floorY2 - 2 * R2 - gapPx, false, 0, vStep, { landed: true });

    env.Kaeru.Game.stepPhysicsOnlyForTest(2);
    assert(env.Kaeru.Game.getState().mergeHoldsCount === 1, `③(${delayMs}ms) 連鎖2段目で条件付き保留に入っていない`);
    env.Kaeru.Game.stepPhysicsOnlyForTest(5);
    const st = env.Kaeru.Game.getState();
    const bs = env.Kaeru.Game.getBalls();
    assert(bs.length === 1 && bs[0].stage === 4, `③(${delayMs}ms) 連鎖2段目で段階2→4飛び級にならなかった: stages=${bs.map((b) => b.stage)}`);
    const leapEv = st.mergeLog.find((e) => e.isLeapfrog);
    assert(leapEv && leapEv.oldStage === 2 && leapEv.newStage === 4 && leapEv.chain === 2, `③(${delayMs}ms) 連鎖2段目飛び級イベント不正: ${JSON.stringify(st.mergeLog)}`);
    const expectedTotal = env.Kaeru.STAGES[2].score + Math.round(env.Kaeru.STAGES[4].score * env.Kaeru.RULES.CHAIN_MULTS[2] * 1.5);
    assert(st.score === expectedTotal, `③(${delayMs}ms) 連鎖2段目飛び級スコア不正: ${st.score} (期待 ${expectedTotal})`);
    return leapEv;
  }
  runChain2DelayedLeapfrog(50);
  runChain2DelayedLeapfrog(75);

  // ④ 保留中に穴への落ち込みが 0px（保留中の2玉の上に載せた別段階玉が保留ステップ中に下へ落ちない）
  const envHole = createMockDOM(667);
  envHole.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envHole.advanceMs(1550);
  envHole.Kaeru.Game.clearBoardBallsForTest();
  const R2h = envHole.Kaeru.STAGES[2].radius; // 20
  const floorY2h = envHole.Kaeru.Game.getBowl().y1 - 4 - R2h;
  // 下に段階2を2個並べて安定させた上に、異段階(段階3)の玉を載せてセットルする
  const hLeft = envHole.Kaeru.Game.spawnBallBody(2, 167, floorY2h, false, 0, 0, { landed: true });
  const hRight = envHole.Kaeru.Game.spawnBallBody(2, 208, floorY2h, false, 0, 0, { landed: true }); // gap=1px
  const topR = envHole.Kaeru.STAGES[3].radius; // 26
  const supportDy = Math.sqrt(Math.pow(R2h + topR, 2) - Math.pow(20.5, 2));
  const rider = envHole.Kaeru.Game.spawnBallBody(3, 187.5, floorY2h - supportDy, false, 0, 0, { landed: true });
  // 安定させてから、下2玉を接触＆3玉目候補を近づけて4ステップ保留を発生させる
  envHole.Kaeru.Game.stepPhysicsOnlyForTest(30);
  const yBeforeHold = rider.position.y;
  envHole.Matter.Body.setPosition(hLeft, { x: 168, y: floorY2h });
  envHole.Matter.Body.setPosition(hRight, { x: 207, y: floorY2h });
  // 3玉目候補（到達はしないが 0.15*R + relSpeed*80ms 内に入る速度を持たせて4ステップ保留させる）
  envHole.Kaeru.Game.spawnBallBody(2, 207 + 2 * R2h + 12, floorY2h, false, -2.5, 0, { landed: true });

  envHole.Kaeru.Game.stepPhysicsOnlyForTest(1);
  assert(envHole.Kaeru.Game.getState().mergeHoldsCount === 1, "④ 保留状態に入れませんでした");
  let maxDropPx = 0;
  for (let s = 0; s < 3; s++) {
    envHole.Kaeru.Game.stepPhysicsOnlyForTest(1);
    const drop = Math.max(0, rider.position.y - yBeforeHold);
    if (drop > maxDropPx) maxDropPx = drop;
  }
  assert(maxDropPx <= 0.25, `④ 保留中に穴へ落ち込みました: ${maxDropPx.toFixed(3)}px`);

  // ⑤ 4玉以上の連結成分（直列4玉・星形4玉・5玉以上・段階6/7上限処理）
  function stageValue(st) { return Math.pow(2, st - 1); }

  // (⑤a) 直列4玉（段階1×4）：同一ステップで段階 s+2 (=3) の1玉、合体3件、各合体に対応する加点
  const envLine4 = createMockDOM(667);
  envLine4.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envLine4.advanceMs(1550);
  envLine4.Kaeru.Game.clearBoardBallsForTest();
  const r1 = envLine4.Kaeru.STAGES[1].radius;
  const fy = envLine4.Kaeru.Game.getBowl().y1 - 4 - r1;
  envLine4.Kaeru.Game.spawnBallBody(1, 140, fy, false, 0, 0, { landed: true });
  envLine4.Kaeru.Game.spawnBallBody(1, 140 + (2 * r1 - 1.0), fy, false, 0, 0, { landed: true });
  envLine4.Kaeru.Game.spawnBallBody(1, 140 + 2 * (2 * r1 - 1.0), fy, false, 0, 0, { landed: true });
  envLine4.Kaeru.Game.spawnBallBody(1, 140 + 3 * (2 * r1 - 1.0), fy, false, 0, 0, { landed: true });
  envLine4.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const stLine4 = envLine4.Kaeru.Game.getState();
  const bsLine4 = envLine4.Kaeru.Game.getBalls();
  assert(bsLine4.length === 1 && bsLine4[0].stage === 3, `⑤a 直列4玉の残玉が段階3×1ではない: stages=${bsLine4.map((b) => b.stage)}`);
  assert(stLine4.mergeLog.length === 3, `⑤a 直列4玉の合体件数!=3: ${stLine4.mergeLog.length}`);
  assert(stLine4.mergeLog.every((e) => !e.isLeapfrog && e.step === stLine4.mergeLog[0].step), `⑤a 直列4玉が同一ステップ非飛び級3件ではない: ${JSON.stringify(stLine4.mergeLog)}`);
  const sumLine4Pts = stLine4.mergeLog.reduce((a, e) => a + e.pts, 0);
  assert(stLine4.score === sumLine4Pts && sumLine4Pts > 0, `⑤a 直列4玉の加点不一致: score=${stLine4.score} sum=${sumLine4Pts}`);

  // (⑤b) 星形4玉（中央1玉に周囲3玉が接触・互いに素な辺が1本しかない構造）：同一ステップで段階3×1、合体3件、各合体に対応する加点
  const envStar4 = createMockDOM(667);
  envStar4.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envStar4.advanceMs(1550);
  envStar4.Kaeru.Game.clearBoardBallsForTest();
  const scx = 187.5;
  const scy = 480;
  const sd = 2 * r1 - 0.8; // 中心と葉3玉は接触、葉同士は距離 sd*sqrt(3) > 2*r1 で非接触
  envStar4.Kaeru.Game.spawnBallBody(1, scx, scy, false, 0, 0, { landed: true });
  for (let a = 0; a < 3; a++) {
    const ang = -Math.PI / 2 + (a * 2 * Math.PI) / 3;
    envStar4.Kaeru.Game.spawnBallBody(1, scx + Math.cos(ang) * sd, scy + Math.sin(ang) * sd, false, 0, 0, { landed: true });
  }
  envStar4.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const stStar4 = envStar4.Kaeru.Game.getState();
  const bsStar4 = envStar4.Kaeru.Game.getBalls();
  assert(bsStar4.length === 1 && bsStar4[0].stage === 3, `⑤b 星形4玉の残玉が段階3×1ではない: stages=${bsStar4.map((b) => b.stage)}`);
  assert(stStar4.mergeLog.length === 3, `⑤b 星形4玉の合体件数!=3: ${stStar4.mergeLog.length}`);
  assert(stStar4.mergeLog.every((e) => !e.isLeapfrog && e.step === stStar4.mergeLog[0].step), `⑤b 星形4玉が同一ステップ非飛び級3件ではない: ${JSON.stringify(stStar4.mergeLog)}`);
  const sumStar4Pts = stStar4.mergeLog.reduce((a, e) => a + e.pts, 0);
  assert(stStar4.score === sumStar4Pts && sumStar4Pts > 0, `⑤b 星形4玉の加点不一致: score=${stStar4.score} sum=${sumStar4Pts}`);

  // (⑤c) 5玉以上（直列5玉・星形5玉・直列6玉）：残玉数と二重消費ゼロ（価値保存）
  // 直列5玉：4玉クアッド→段階3×1 + 残り1玉(段階1) => 残玉2個（段階1, 3）、価値合計5保存
  const envLine5 = createMockDOM(667);
  envLine5.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envLine5.advanceMs(1550);
  envLine5.Kaeru.Game.clearBoardBallsForTest();
  for (let i = 0; i < 5; i++) {
    envLine5.Kaeru.Game.spawnBallBody(1, 120 + i * (2 * r1 - 1.0), fy, false, 0, 0, { landed: true });
  }
  envLine5.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const bsLine5 = envLine5.Kaeru.Game.getBalls().map((b) => b.stage).sort((a, b) => a - b);
  const valLine5 = bsLine5.reduce((acc, s) => acc + stageValue(s), 0);
  assert(JSON.stringify(bsLine5) === JSON.stringify([1, 3]) && valLine5 === 5, `⑤c 直列5玉の残玉/価値不正: stages=${JSON.stringify(bsLine5)} val=${valLine5}`);

  // 星形5玉（中心＋上下左右4葉）：4玉クアッド→段階3×1 + 残り1葉(段階1) => 残玉2個（段階1, 3）、価値合計5保存
  const envStar5 = createMockDOM(667);
  envStar5.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envStar5.advanceMs(1550);
  envStar5.Kaeru.Game.clearBoardBallsForTest();
  envStar5.Kaeru.Game.spawnBallBody(1, scx, scy, false, 0, 0, { landed: true });
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2;
    envStar5.Kaeru.Game.spawnBallBody(1, scx + Math.cos(ang) * sd, scy + Math.sin(ang) * sd, false, 0, 0, { landed: true });
  }
  envStar5.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const bsStar5 = envStar5.Kaeru.Game.getBalls().map((b) => b.stage).sort((a, b) => a - b);
  const valStar5 = bsStar5.reduce((acc, s) => acc + stageValue(s), 0);
  assert(JSON.stringify(bsStar5) === JSON.stringify([1, 3]) && valStar5 === 5, `⑤c 星形5玉の残玉/価値不正: stages=${JSON.stringify(bsStar5)} val=${valStar5}`);

  // 直列6玉：4玉クアッド(段階3×1) + 残り2玉ペア合体(段階2×1) => 残玉2個（段階2, 3）、価値合計6保存
  const envLine6 = createMockDOM(667);
  envLine6.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envLine6.advanceMs(1550);
  envLine6.Kaeru.Game.clearBoardBallsForTest();
  for (let i = 0; i < 6; i++) {
    envLine6.Kaeru.Game.spawnBallBody(1, 100 + i * (2 * r1 - 1.0), fy, false, 0, 0, { landed: true });
  }
  envLine6.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const bsLine6 = envLine6.Kaeru.Game.getBalls().map((b) => b.stage).sort((a, b) => a - b);
  const valLine6 = bsLine6.reduce((acc, s) => acc + stageValue(s), 0);
  assert(JSON.stringify(bsLine6) === JSON.stringify([2, 3]) && valLine6 === 6, `⑤c 直列6玉の残玉/価値不正: stages=${JSON.stringify(bsLine6)} val=${valLine6}`);

  // (⑤d) 段階6・7の上限処理：4玉連結でも段階8以上を生成しない
  const envCap6 = createMockDOM(667);
  envCap6.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envCap6.advanceMs(1550);
  envCap6.Kaeru.Game.clearBoardBallsForTest();
  const r6 = envCap6.Kaeru.STAGES[6].radius;
  envCap6.Kaeru.Game.spawnBallBody(6, 120, 500, false, 0, 0, { landed: true });
  envCap6.Kaeru.Game.spawnBallBody(6, 120 + 2 * r6 - 1.5, 500, false, 0, 0, { landed: true });
  envCap6.Kaeru.Game.spawnBallBody(6, 120, 500 - (2 * r6 - 1.5), false, 0, 0, { landed: true });
  envCap6.Kaeru.Game.spawnBallBody(6, 120 + 2 * r6 - 1.5, 500 - (2 * r6 - 1.5), false, 0, 0, { landed: true });
  envCap6.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const bsCap6 = envCap6.Kaeru.Game.getBalls();
  assert(bsCap6.every((b) => b.stage <= 7), `⑤d 段階6×4で段階8以上が生成されました: ${bsCap6.map((b) => b.stage)}`);
  assert(envCap6.Kaeru.Game.getState().mergeLog.every((e) => e.newStage <= 7), "⑤d 段階6×4ログに段階8以上あり");

  const envCap7 = createMockDOM(667);
  envCap7.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envCap7.advanceMs(1550);
  envCap7.Kaeru.Game.clearBoardBallsForTest();
  const r7 = envCap7.Kaeru.STAGES[7].radius;
  envCap7.Kaeru.Game.spawnBallBody(7, 110, 520, false, 0, 0, { landed: true });
  envCap7.Kaeru.Game.spawnBallBody(7, 110 + 2 * r7 - 1.5, 520, false, 0, 0, { landed: true });
  envCap7.Kaeru.Game.spawnBallBody(7, 110, 520 - (2 * r7 - 1.5), false, 0, 0, { landed: true });
  envCap7.Kaeru.Game.spawnBallBody(7, 110 + 2 * r7 - 1.5, 520 - (2 * r7 - 1.5), false, 0, 0, { landed: true });
  envCap7.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const bsCap7 = envCap7.Kaeru.Game.getBalls();
  assert(bsCap7.length === 0, `⑤d 段階7×4が消滅していません: stages=${bsCap7.map((b) => b.stage)}`);
  assert(envCap7.Kaeru.Game.getState().mergeLog.every((e) => e.newStage <= 7), "⑤d 段階7×4ログに段階8以上あり");

  return `①起点step0即時確定OK, ②4step境界飛び級(stepsHeld=4)/5step境界通常確定(stepsHeld=4)/50ms(近接${leap50Res.proximityReachedMs.toFixed(1)}ms,held=${leap50.stepsHeld})/75ms(近接${leap75Res.proximityReachedMs.toFixed(1)}ms,held=${leap75.stepsHeld})OK, ③連鎖2段目OK, ④落ち込み${maxDropPx.toFixed(3)}pxOK, ⑤直列4/星形4(3件→段階3)/5玉6玉二重消費0/段階6・7上限OK`;
});

// =========================================================================
// Test 13 [v2.2物理＆演出契約]: 押し出し合算上限1.5/相殺/除外・3秒静止・慈雨中＆遅延時拍並べ/白閃光分離・音・波紋/粒子60
// =========================================================================
runTest("13. [v2.2物理＆演出] 押し出し合算上限1.5/相殺/除外・3秒静止・慈雨中/遅延時拍並べ＆白閃光分離・音・波紋/粒子60", () => {
  const STEP = 1000 / 60;
  const dtSq = STEP * STEP;

  // A1) 押し出し合算上限：複数合体が同方向で同じ玉を押し、上限適用前の合算が1.5を超える固定盤面で厳密に1.5px/stepになる
  const envCap = createMockDOM(667);
  envCap.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envCap.advanceMs(1550);
  envCap.Kaeru.Game.clearBoardBallsForTest();
  // 合体1（段階2+2→3, 中心(160, 382)）＋合体2（段階3+3→4, 中心(156, 462)）が段階1玉(187.5, 420)を同方向(右)へ押す
  envCap.Kaeru.Game.spawnBallBody(2, 140.5, 382, false, 0, 0, { landed: true });
  envCap.Kaeru.Game.spawnBallBody(2, 179.5, 382, false, 0, 0, { landed: true });
  envCap.Kaeru.Game.spawnBallBody(3, 130.5, 462, false, 0, 0, { landed: true });
  envCap.Kaeru.Game.spawnBallBody(3, 181.5, 462, false, 0, 0, { landed: true });
  const targetSameDir = envCap.Kaeru.Game.spawnBallBody(1, 187.5, 420, false, 0, 0, { landed: true });
  envCap.Kaeru.Game.stepPhysicsOnlyForTest(1);
  // 上限適用前の理論合算が 1.5 を超えていることを確認したうえで、適用済み押し出し速度変化の大きさが厳密に 1.5 であることを検証
  const rawDv1 = (() => {
    const dx = targetSameDir.position.x - 160;
    const dy = targetSameDir.position.y - 382;
    const d = Math.hypot(dx, dy);
    const reach = envCap.Kaeru.STAGES[3].radius + targetSameDir.circleRadius + 28;
    const fm = (1 - d / reach) * (0.008 + 3 * 0.0025);
    return { x: ((dx / d) * fm / targetSameDir.mass) * dtSq, y: (((dy / d) * fm - fm * 0.25) / targetSameDir.mass) * dtSq };
  })();
  const rawDv2 = (() => {
    const dx = targetSameDir.position.x - 156;
    const dy = targetSameDir.position.y - 462;
    const d = Math.hypot(dx, dy);
    const reach = envCap.Kaeru.STAGES[4].radius + targetSameDir.circleRadius + 28;
    const fm = (1 - d / reach) * (0.008 + 4 * 0.0025);
    return { x: ((dx / d) * fm / targetSameDir.mass) * dtSq, y: (((dy / d) * fm - fm * 0.25) / targetSameDir.mass) * dtSq };
  })();
  const rawCombinedMag = Math.hypot(rawDv1.x + rawDv2.x, rawDv1.y + rawDv2.y);
  assert(rawCombinedMag > 1.5, `上限超過の前提盤面になっていません: raw=${rawCombinedMag.toFixed(3)}`);
  const clampedDv = Math.hypot((targetSameDir.force.x / targetSameDir.mass) * dtSq, (targetSameDir.force.y / targetSameDir.mass) * dtSq);
  assert(Math.abs(clampedDv - 1.5) < 1e-3, `合算上限1.5px/stepにクランプされていません: actual=${clampedDv.toFixed(4)} (raw=${rawCombinedMag.toFixed(3)})`);

  // A2) 逆方向の押し出し成分が相殺される場合：ベクトル和どおりになること（左右対称2合体 → dvx=0, dvy=ベクトル和）
  const envCancel = createMockDOM(667);
  envCancel.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envCancel.advanceMs(1550);
  envCancel.Kaeru.Game.clearBoardBallsForTest();
  // 左合体(中心140,420)と右合体(中心235,420)が中央玉(187.5,420)を左右対称に押す
  envCancel.Kaeru.Game.spawnBallBody(2, 140, 400.5, false, 0, 0, { landed: true });
  envCancel.Kaeru.Game.spawnBallBody(2, 140, 439.5, false, 0, 0, { landed: true });
  envCancel.Kaeru.Game.spawnBallBody(2, 235, 400.5, false, 0, 0, { landed: true });
  envCancel.Kaeru.Game.spawnBallBody(2, 235, 439.5, false, 0, 0, { landed: true });
  const targetCancel = envCancel.Kaeru.Game.spawnBallBody(1, 187.5, 420, false, 0, 0, { landed: true });
  envCancel.Kaeru.Game.stepPhysicsOnlyForTest(1);
  const cancelDvx = (targetCancel.force.x / targetCancel.mass) * dtSq;
  const cancelDvy = (targetCancel.force.y / targetCancel.mass) * dtSq;
  const reach2 = envCancel.Kaeru.STAGES[3].radius + targetCancel.circleRadius + 28;
  const distSym = 47.5;
  const fmSym = (1 - distSym / reach2) * (0.008 + 3 * 0.0025);
  const expCancelDvy = 2 * ((-fmSym * 0.25) / targetCancel.mass) * dtSq;
  assert(Math.abs(cancelDvx) < 1e-3, `逆方向成分が相殺されていません: dvx=${cancelDvx.toFixed(5)}`);
  assert(Math.abs(cancelDvy - expCancelDvy) < 0.02, `ベクトル和の縦成分が不一致: actual=${cancelDvy.toFixed(4)} expected=${expCancelDvy.toFixed(4)}`);

  // A3) 生成玉と同段階の玉・誘導中の玉は押し出しゼロ（力・押し出し由来速度変化0）かつ急ぎ落とし保護対象外なら因果タグ付与
  const envPush = createMockDOM(667);
  envPush.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envPush.advanceMs(1550);
  envPush.Kaeru.Game.clearBoardBallsForTest();
  const cx = 187.5;
  const cy = 500;
  envPush.Kaeru.Game.spawnBallBody(1, cx - 14.5, cy, false, 0, 0, { landed: true });
  envPush.Kaeru.Game.spawnBallBody(1, cx + 14.5, cy, false, 0, 0, { landed: true });
  const sameStageNbr = envPush.Kaeru.Game.spawnBallBody(2, cx - 56, cy, false, 0, 0, { landed: true });
  const guidedNbr = envPush.Kaeru.Game.spawnBallBody(3, cx + 62, cy, false, 0, 0, { landed: false, isGuided: true });
  const protectedNbr = envPush.Kaeru.Game.spawnBallBody(3, cx, cy - 58, false, 0, 0, { landed: true });
  protectedNbr.noChainInheritUntil = 10.0; // 急ぎ落とし保護中
  const vxSame0 = sameStageNbr.velocity.x;
  const vxGuided0 = guidedNbr.velocity.x;
  envPush.Kaeru.Game.stepPhysicsOnlyForTest(1);
  assert(Math.abs(sameStageNbr.force.x) < 1e-9 && Math.abs(sameStageNbr.force.y) < 1e-9, `生成玉と同段階の玉に押し出し力が掛かりました: fx=${sameStageNbr.force.x}`);
  assert(Math.abs(guidedNbr.force.x) < 1e-9 && Math.abs(guidedNbr.force.y) < 1e-9, `誘導中の玉に押し出し力が掛かりました: fx=${guidedNbr.force.x}`);
  assert(sameStageNbr.causalChain !== null, "同段階玉への因果タグ付けが抜けています");
  assert(guidedNbr.causalChain !== null, "誘導中玉（保護対象外）への因果タグ付けが抜けています");
  assert(protectedNbr.causalChain === null, "急ぎ落とし保護中の玉へ因果タグが付いてしまいました");
  // 次ステップでも押し出し由来の横速度変化が 0 であることを確認
  envPush.Kaeru.Game.stepPhysicsOnlyForTest(1);
  assert(Math.abs(sameStageNbr.velocity.x - vxSame0) < 1e-4, `同段階玉に横速度変化発生: ${sameStageNbr.velocity.x}`);
  assert(Math.abs(guidedNbr.velocity.x - vxGuided0) < 1e-4, `誘導中玉に横速度変化発生: ${guidedNbr.velocity.x}`);

  // B) 静止判定：出現を止めた固定盤面で3秒(180ステップ)後に平均速度 0.05 px/step 未満
  const envRest = createMockDOM(667);
  envRest.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envRest.advanceMs(1550);
  envRest.Kaeru.Game.stepPhysicsOnlyForTest(180);
  const restBalls = envRest.Kaeru.Game.getBalls();
  const avgSpd = restBalls.reduce((acc, b) => acc + Math.hypot(b.velocity.x, b.velocity.y), 0) / Math.max(1, restBalls.length);
  assert(avgSpd < 0.05, `3秒後の固定盤面平均速度が 0.05px/step 以上: ${avgSpd.toFixed(5)}`);

  // C) 演出の拍並べ（指示5）：白閃光分離・慈雨中の固定3連鎖・フレーム遅延時・キュー滞留中の大合唱発動
  // (C1) 慈雨中の固定3連鎖：既存キュー破棄（再生0）＋慈雨中新規3連鎖がその場で0.10s間隔拍並べ＋白閃光が再生項目に載る
  const envRainPres = createMockDOM(667);
  envRainPres.Kaeru.Effects.reset();
  let hudScoreRain = 0;
  let internalScoreRain = 0;
  let discardedFiredCount = 0;
  // 慈雨前の既存キューに未再生項目を積む
  internalScoreRain += 10;
  envRainPres.Kaeru.Effects.enqueueMergePresentation(1, { chain: 1, newStage: 2, pts: 10 }, {
    onFire: (p) => { hudScoreRain += p.pts; }
  });
  internalScoreRain += 20;
  envRainPres.Kaeru.Effects.enqueueMergePresentation(1, { chain: 2, newStage: 3, pts: 20 }, {
    onFire: () => { discardedFiredCount++; },
    onDiscard: () => { hudScoreRain = internalScoreRain; }
  });
  assert(envRainPres.Kaeru.Effects.getPendingPresentationCount() === 1, "C1: 慈雨前キュー積み上げ失敗");
  // 慈雨発動 → 既存キュー即破棄
  envRainPres.Kaeru.Effects.startRainSequence(() => {});
  assert(envRainPres.Kaeru.Effects.getPendingPresentationCount() === 0, "C1: 慈雨発動時に既存キューが破棄されていません");
  assert(hudScoreRain === internalScoreRain, "C1: 慈雨破棄後のHUD不一致");

  // 慈雨中に固定3連鎖を連続投入（確定直後はキュー待ちで白閃光が出ず、onFire で白閃光・破裂・打音と同時発火）
  const rainFiredTimes = [];
  for (let c = 1; c <= 3; c++) {
    const pts = c * 100;
    internalScoreRain += pts;
    envRainPres.Kaeru.Effects.enqueueMergePresentation(2, { chain: c, newStage: c + 1, pts, cx: 187, cy: 400 }, {
      onFire: (p) => {
        envRainPres.Kaeru.Effects.addMergeFlash(p.cx, p.cy, false);
        rainFiredTimes.push(envRainPres.Kaeru.Effects.getPresentClockSec());
        hudScoreRain += p.pts;
      },
      onThin: (p) => { hudScoreRain += p.pts; },
      onDiscard: () => { hudScoreRain = internalScoreRain; }
    });
  }
  // 1打目のみ即発火、2・3打目はキュー待ちなので白閃光ログもまだ1件（寄せ残像から分離済み）
  assert(rainFiredTimes.length === 1 && envRainPres.Kaeru.Effects.getMergeFlashLog().length === 1, "C1: 白閃光が拍並べ再生項目に分離されていません");
  assert(envRainPres.Kaeru.Effects.getPendingPresentationCount() === 2, "C1: 慈雨中3連鎖の2・3打目がキューに載っていません");
  // 慈雨中（0.50秒 < 慈雨2.20秒）にそのまま消化されること
  for (let s = 0; s < 30; s++) envRainPres.Kaeru.Effects.update(1 / 60, 1 / 60, [], {});
  assert(envRainPres.Kaeru.Effects.isRainActive(), "C1: まだ慈雨中のはずです");
  assert(rainFiredTimes.length === 3, `C1: 慈雨中に固定3連鎖が消化されていません: fired=${rainFiredTimes.length}`);
  assert(envRainPres.Kaeru.Effects.getMergeFlashLog().length === 3, "C1: 白閃光の発火回数が3打と一致しません");
  assert(rainFiredTimes[1] - rainFiredTimes[0] >= 0.099 && rainFiredTimes[2] - rainFiredTimes[1] >= 0.099, `C1: 慈雨中3連鎖の実時刻差が0.10s未満: ${JSON.stringify(rainFiredTimes)}`);
  assert(discardedFiredCount === 0, "C1: 破棄項目が再生されました");
  assert(hudScoreRain === internalScoreRain, `C1: 最終HUDと内部得点不一致: hud=${hudScoreRain} internal=${internalScoreRain}`);

  // (C2) フレーム更新が大きく遅れて複数項目が期限を迎えるケース（実時刻差>=0.10s、全再生の遅れ<=0.35s、間引き時もHUD一度だけ反映）
  const envDelay = createMockDOM(667);
  envDelay.Kaeru.Effects.reset();
  let hudDelay = 0;
  let internalDelay = 0;
  const delayHitCounts = {};
  for (let i = 1; i <= 4; i++) {
    const pts = i * 50;
    internalDelay += pts;
    delayHitCounts[i] = 0;
    envDelay.Kaeru.Effects.enqueueMergePresentation(30, { chain: i, newStage: i + 1, pts }, {
      onFire: (p) => { delayHitCounts[p.chain]++; hudDelay += p.pts; },
      onThin: (p) => { delayHitCounts[p.chain]++; hudDelay += p.pts; },
      onDiscard: () => { hudDelay = internalDelay; }
    });
  }
  // t=0.00 で1打目再生済み、2・3・4打目(0.10, 0.20, 0.30)がキュー滞留中に 0.25s フレーム遅延が到来
  envDelay.Kaeru.Effects.update(0.25, 0.25, [], {});
  // さらに 0.10s 後に更新、さらに 0.20s 後に更新（0.35s 超過分は間引かれる）
  envDelay.Kaeru.Effects.update(0.10, 0.10, [], {});
  envDelay.Kaeru.Effects.update(0.20, 0.20, [], {});
  const dLog = envDelay.Kaeru.Effects.getPresentationLog().filter((e) => e.groupId === 30);
  for (let i = 0; i < dLog.length; i++) {
    assert(dLog[i].delaySec <= 0.3501, `C2: フレーム遅延時に0.35s超の演出が再生されました: ${dLog[i].delaySec.toFixed(4)}`);
    if (i > 0) {
      assert(dLog[i].firedAt - dLog[i - 1].firedAt >= 0.0999, `C2: フレーム遅延時に同グループ実時刻差が0.10s未満: ${(dLog[i].firedAt - dLog[i - 1].firedAt).toFixed(4)}`);
    }
  }
  for (let i = 1; i <= 4; i++) {
    assert(delayHitCounts[i] === 1, `C2: chain=${i} のHUD反映回数が1回ではない: ${delayHitCounts[i]}`);
  }
  assert(hudDelay === internalDelay, `C2: 遅延・間引き後の最終HUD不一致: hud=${hudDelay} internal=${internalDelay}`);

  // (C3) キュー滞留中の大合唱発動：破棄項目の再生ゼロ、最終HUDと内部得点の一致
  const envGrandQ = createMockDOM(667);
  envGrandQ.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envGrandQ.advanceMs(1550, STEP);
  envGrandQ.Kaeru.Game.clearBoardBallsForTest();
  // キュー滞留を作ってから段階6+6→段階7で大合唱を発動させる
  let queuedGrandDiscardFired = 0;
  envGrandQ.Kaeru.Effects.enqueueMergePresentation(88, { chain: 1, newStage: 2, pts: 0 }, {});
  envGrandQ.Kaeru.Effects.enqueueMergePresentation(88, { chain: 2, newStage: 3, pts: 0 }, {
    onFire: () => { queuedGrandDiscardFired++; }
  });
  assert(envGrandQ.Kaeru.Effects.getPendingPresentationCount() === 1, "C3: 大合唱前キュー滞留作成失敗");
  envGrandQ.Kaeru.Game.spawnBallBody(6, 134, 480, false, 0, 0, { landed: true });
  envGrandQ.Kaeru.Game.spawnBallBody(6, 238, 480, false, 0, 0, { landed: true });
  envGrandQ.advanceMs(STEP * 3, STEP);
  assert(envGrandQ.Kaeru.Effects.isGrandChorusActive(), "C3: 大合唱未発動");
  assert(envGrandQ.Kaeru.Effects.getPendingPresentationCount() === 0, "C3: 大合唱発動でキューが破棄されていません");
  envGrandQ.advanceMs(2700, STEP); // 大合唱終了後まで進める
  assert(queuedGrandDiscardFired === 0, "C3: 大合唱で破棄された項目が終了後に再生されました");
  const stGrandQ = envGrandQ.Kaeru.Game.getState();
  assert(stGrandQ.displayedScore === stGrandQ.score, `C3: 大合唱後のHUDと内部得点不一致: hud=${stGrandQ.displayedScore} score=${stGrandQ.score}`);

  // D) 音響契約：Cメジャーペンタトニック・打音0ms/0.13s・鳴き声30ms・118 BPM
  const audioCfg = envRainPres.Kaeru.Audio.getConfig();
  assert(audioCfg.bpm === 118, `BPM!=118: ${audioCfg.bpm}`);
  assert(audioCfg.hitDelaySec === 0 && audioCfg.hitDurSec === 0.13 && audioCfg.callDelaySec === 0.030, `音遅延/長さ契約違反: ${JSON.stringify(audioCfg)}`);
  envRainPres.Kaeru.Audio.resetMergeAudioLog();
  envRainPres.Kaeru.Audio.playMerge(2, 1, false, false, false);
  envRainPres.Kaeru.Audio.playMerge(3, 2, false, false, false);
  envRainPres.Kaeru.Audio.playMerge(4, 3, false, false, false);
  const aLog = envRainPres.Kaeru.Audio.getMergeAudioLog();
  assert(aLog.length === 3 && aLog[0].freq < aLog[1].freq && aLog[1].freq < aLog[2].freq, "ペンタトニック上昇していない");
  assert(Math.abs(aLog[1].freq / aLog[0].freq - 587.33 / 523.25) < 0.01, "Cメジャーペンタトニック(D5/C5)ではない");

  // E) 波紋30〜80ms・同一bodyId上書き・パーティクル上限60個
  const fakeBalls = [{ id: 101, position: { x: 220, y: 500 }, mergedFlag: false, jelly: { stage: 2 } }];
  envRainPres.Kaeru.Effects.reset();
  envRainPres.Kaeru.Effects.scheduleMergeRippleWave(180, 500, -1, fakeBalls, 3);
  envRainPres.Kaeru.Effects.scheduleMergeRippleWave(190, 500, -1, fakeBalls, 3);
  const rips = envRainPres.Kaeru.Effects.getDelayedRipplesSnapshot();
  assert(rips.length === 1, `同一 bodyId の波紋が上書きされていません: count=${rips.length}`);
  assert(rips[0].delay >= 0.030 && rips[0].delay <= 0.080, `波紋遅延が30〜80ms範囲外: ${rips[0].delay}`);
  for (let p = 0; p < 20; p++) envRainPres.Kaeru.Effects.addMergeBurst(187, 400, 4, 3, false, 1, false);
  assert(envRainPres.Kaeru.Effects.getParticleCount() <= 60, `パーティクル同時上限60超過: ${envRainPres.Kaeru.Effects.getParticleCount()}`);

  return `押し出し合算クランプ${clampedDv.toFixed(2)}(raw=${rawCombinedMag.toFixed(2)})/相殺dvx=${cancelDvx.toFixed(4)}/除外＆タグOK, 3秒静止=${avgSpd.toFixed(4)}, 慈雨中3連鎖＆遅延拍並べ＆白閃光分離＆大合唱破棄OK, 音/波紋/粒子60OK`;
});

// =========================================================================
// Test 14 [v2.2固定ステップ時計＆目安点シミュ完全一致]:
//   (A) 既存3盤面一致
//   (B) 通常フレームループ 30Hz vs 60Hz 完全一致（連鎖窓1.15s直前/直後・急ぎ保護0.30s直前/直後・保留中大合唱・最終球着地後こぼれ）
//   (C) 同一操作方針で本体と実際の createDailyBenchmarkJob() を60球完走完全照合
// =========================================================================
runTest("14. [v2.2時計統一＆目安点一致] 既存3盤面＋30Hz/60Hz(連鎖窓/0.30s保護/保留中大合唱/最終球後こぼれ)＋60球完走照合", () => {
  // (A) 既存3盤面（stepPhysicsOnlyForTest）
  const scenarios = [
    {
      name: "通常ペア合体",
      steps: 20,
      placements: [
        { stage: 1, x: 173, y: 590 },
        { stage: 1, x: 202, y: 590 }
      ]
    },
    {
      name: "3玉50ms遅れ飛び級",
      steps: 10,
      placements: [
        { stage: 1, x: 160, y: 593 },
        { stage: 1, x: 189, y: 593 },
        { stage: 1, x: 189, y: 593 - 30 - 9.05, vx: 0, vy: 2.6 }
      ]
    },
    {
      name: "連鎖2段目飛び級＋異段階押し出し",
      steps: 15,
      placements: [
        { stage: 1, x: 170, y: 593 },
        { stage: 1, x: 170, y: 564 },
        { stage: 2, x: 207, y: 588 },
        { stage: 2, x: 207, y: 588 - 40 - 12.6, vx: 0, vy: 2.6 },
        { stage: 3, x: 120, y: 582 }
      ]
    }
  ];

  for (const sc of scenarios) {
    const envG = createMockDOM(667);
    envG.Kaeru.Game.startNewMatch(false, "2026-12-01");
    envG.advanceMs(1550);
    envG.Kaeru.Game.clearBoardBallsForTest();
    for (const p of sc.placements) {
      envG.Kaeru.Game.spawnBallBody(p.stage, p.x, p.y, false, p.vx || 0, p.vy || 0, { landed: true, isGuided: false });
    }
    envG.Kaeru.Game.stepPhysicsOnlyForTest(sc.steps);
    const gState = envG.Kaeru.Game.getState();
    const gStages = envG.Kaeru.Game.getBalls().map((b) => b.stage).sort((a, b) => a - b);

    const simRes = envG.Kaeru.InitialBoard.runFixedBoardSim(envG.Matter, sc.placements, sc.steps);
    const sStages = simRes.balls.map((b) => b.stage).sort((a, b) => a - b);

    assert(gState.score === simRes.score, `${sc.name}: 得点不一致 game=${gState.score} sim=${simRes.score}`);
    assert(JSON.stringify(gStages) === JSON.stringify(sStages), `${sc.name}: 残玉段階不一致`);
    assert(gState.mergeLog.length === simRes.mergeEvents.length, `${sc.name}: 合体回数不一致`);
    for (let i = 0; i < gState.mergeLog.length; i++) {
      assert(
        gState.mergeLog[i].isLeapfrog === simRes.mergeEvents[i].isLeapfrog &&
        gState.mergeLog[i].chain === simRes.mergeEvents[i].chain &&
        gState.mergeLog[i].pts === simRes.mergeEvents[i].pts,
        `${sc.name}: merge[${i}] 不一致`
      );
    }
  }

  // (B) 通常フレームループ 30Hz vs 60Hz 一致検証ヘルパー
  function makeFrameEnvAtPlaying(hz, dateKey) {
    const dt = 1000 / hz;
    const env = createMockDOM(667);
    env.Kaeru.Game.startNewMatch(false, dateKey || "2026-12-01");
    // 初回tickは lastFrameMs===null のため realDt=0、以降 1.50s (60Hzで90フレーム / 30Hzで45フレーム) で playing に揃える
    const openFrames = (hz === 30 ? 45 : 90) + 1;
    for (let f = 0; f < openFrames; f++) env.advanceMs(dt, dt);
    assert(env.Kaeru.Game.getState().phase === "playing", `hz=${hz}: playing未到達`);
    assert(env.Kaeru.Game.getState().physicsStepCount === 0, `hz=${hz}: playing開始時step!=0`);
    return { env, dt };
  }

  function advancePhysicsStepsViaFrames(env, hz, steps) {
    assert(steps % (hz === 30 ? 2 : 1) === 0, `hz=${hz} では偶数ステップ単位で駆動してください: ${steps}`);
    const dt = 1000 / hz;
    const frames = hz === 30 ? steps / 2 : steps;
    for (let f = 0; f < frames; f++) env.advanceMs(dt, dt);
  }

  function normalizeMergeSummary(st) {
    return st.mergeLog.map((m) => ({
      step: m.step,
      oldStage: m.oldStage,
      newStage: m.newStage,
      isLeapfrog: m.isLeapfrog,
      chain: m.chain,
      pts: m.pts
    }));
  }

  // (B1) 連鎖窓 1.15秒の直前(連鎖成立)と直後(連鎖切れ)で 30Hz vs 60Hz 一致
  for (const mode of ["before_window", "after_window"]) {
    const resByHz = {};
    for (const hz of [60, 30]) {
      const { env } = makeFrameEnvAtPlaying(hz, "2026-12-01");
      env.Kaeru.Game.clearBoardBallsForTest();
      // ステップ1で段階1+1→2 を確定（simTime = 1/60, expiresAt = 1/60 + 1.15 = 70/60）
      env.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
      env.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
      // 直前は 68ステップ（投入後 step=69, simTime=69/60 <= 70/60 → 連鎖2段目）
      // 直後は 70ステップ（投入後 step=71, simTime=71/60 > 70/60 → 連鎖切れ1段目）
      const waitSteps = mode === "before_window" ? 68 : 70;
      advancePhysicsStepsViaFrames(env, hz, waitSteps);
      const mergedBall = env.Kaeru.Game.getBalls().find((b) => b.stage === 2);
      assert(mergedBall, `${mode}(hz=${hz}): 段階2玉が見つかりません`);
      env.Kaeru.Game.spawnBallBody(2, mergedBall.position.x + 39, mergedBall.position.y, false, 0, 0, { landed: true });
      advancePhysicsStepsViaFrames(env, hz, 6);
      const st = env.Kaeru.Game.getState();
      resByHz[hz] = { score: st.score, merges: normalizeMergeSummary(st), spillCount: st.spillCount };
    }
    assert(JSON.stringify(resByHz[60]) === JSON.stringify(resByHz[30]), `連鎖窓(${mode}) 30Hz/60Hz不一致: 60=${JSON.stringify(resByHz[60])} 30=${JSON.stringify(resByHz[30])}`);
    assert(resByHz[60].merges.length === 2, `連鎖窓(${mode}) 合体数!=2`);
    if (mode === "before_window") assert(resByHz[60].merges[1].chain === 2, "連鎖窓直前で連鎖2段目にならず");
    else assert(resByHz[60].merges[1].chain === 1, "連鎖窓直後で連鎖が切れていません");
  }

  // (B2) 急ぎ落とし保護 0.30秒の直前(非引き継ぎ)と直後(引き継ぎ成立)で 30Hz vs 60Hz 一致
  for (const mode of ["before_030", "after_030"]) {
    const resByHz = {};
    for (const hz of [60, 30]) {
      const { env } = makeFrameEnvAtPlaying(hz, "2026-12-01");
      env.Kaeru.Game.clearBoardBallsForTest();
      const bowl = env.Kaeru.Game.getBowl();
      const r1 = env.Kaeru.STAGES[1].radius;
      const fy = bowl.y1 - 4 - r1;
      // 急ぎ落とし玉を底直上に置いてステップ1で底接触着地させる（noChainInheritUntil = simTime + 0.30 = 19/60）
      const fdBall = env.Kaeru.Game.spawnBallBody(1, 140, fy - 1.5, false, 0, 4.0, { landed: false, isGuided: true });
      fdBall.fastDrop = true;
      // 直前は 12ステップ後（step 13, simTime=13/60 < 19/60 → 非引き継ぎ chain=1）
      // 直後は 20ステップ後（step 21, simTime=21/60 >= 19/60 → 引き継ぎ chain=2）
      const waitSteps = mode === "before_030" ? 12 : 20;
      advancePhysicsStepsViaFrames(env, hz, waitSteps);
      assert(fdBall.landed && !fdBall.isGuided, `${mode}(hz=${hz}): 急ぎ玉が着地していません`);
      // アクティブ連鎖タグを持つ段階1玉を接触させて合体
      const g99 = { id: 99, count: 1, pureCount: 1, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0], pureMergeTimes: [0], mergeSpawnedCounts: [0], pureMergeSpawnedCounts: [0] };
      env.Kaeru.Game.getState().chainGroups[99] = g99;
      const tagged = env.Kaeru.Game.spawnBallBody(1, fdBall.position.x + 29, fdBall.position.y, false, 0, 0, { landed: true });
      tagged.causalChain = { groupId: 99, expiresAt: 10.0, rainCaused: false };
      advancePhysicsStepsViaFrames(env, hz, 4);
      const st = env.Kaeru.Game.getState();
      resByHz[hz] = { score: st.score, merges: normalizeMergeSummary(st), spillCount: st.spillCount };
    }
    assert(JSON.stringify(resByHz[60]) === JSON.stringify(resByHz[30]), `急ぎ保護0.30s(${mode}) 30Hz/60Hz不一致: 60=${JSON.stringify(resByHz[60])} 30=${JSON.stringify(resByHz[30])}`);
    if (mode === "before_030") assert(resByHz[60].merges[0].chain === 1, "0.30s保護直前に連鎖を引き継ぎました");
    else assert(resByHz[60].merges[0].chain === 2, "0.30s保護直後に連鎖を引き継ぎませんでした");
  }

  // (B3) 保留中の大合唱開始：大合唱開始ステップでサブステップを抜け、30Hzと60Hzで保留確定ステップ・連鎖・得点が一致
  const resGrandHold = {};
  for (const hz of [60, 30]) {
    const { env, dt } = makeFrameEnvAtPlaying(hz, "2026-12-01");
    env.Kaeru.Game.clearBoardBallsForTest();
    const r1 = env.Kaeru.STAGES[1].radius;
    const fy = env.Kaeru.Game.getBowl().y1 - 4 - r1;
    // 左側：ステップ1で保留に入る段階1ペア＋接近中の3玉目
    env.Kaeru.Game.spawnBallBody(1, 70, fy, false, 0, 0, { landed: true });
    env.Kaeru.Game.spawnBallBody(1, 70 + 2 * r1 - 1.0, fy, false, 0, 0, { landed: true });
    env.Kaeru.Game.spawnBallBody(1, 70 + 2 * r1 - 1.0, fy - 2 * r1 - 9.0, false, 0, 2.6, { landed: true });
    // 右側：ステップ1で即合体して大合唱を開始する段階6+6
    env.Kaeru.Game.spawnBallBody(6, 220, 420, false, 0, 0, { landed: true });
    env.Kaeru.Game.spawnBallBody(6, 324, 420, false, 0, 0, { landed: true });

    // 1フレームだけ進める（30Hzでもステップ1の大合唱開始時点で抜け、physicsStepCount===1 のまま止まること！）
    env.advanceMs(dt, dt);
    assert(env.Kaeru.Effects.isGrandChorusActive(), `B3(hz=${hz}): 大合唱未開始`);
    assert(env.Kaeru.Game.getState().physicsStepCount === 1, `B3(hz=${hz}): 大合唱開始フレームでサブステップが余計に進みました: step=${env.Kaeru.Game.getState().physicsStepCount}`);
    assert(env.Kaeru.Game.getState().mergeHoldsCount === 1, `B3(hz=${hz}): 保留ペアが消えました`);

    // 大合唱2.50s＋再開後20ステップ分をフレーム駆動
    const totalFrames = hz === 30 ? 90 : 180;
    for (let f = 0; f < totalFrames; f++) env.advanceMs(dt, dt);
    const st = env.Kaeru.Game.getState();
    resGrandHold[hz] = { score: st.score, merges: normalizeMergeSummary(st), spillCount: st.spillCount };
  }
  assert(
    JSON.stringify(resGrandHold[60]) === JSON.stringify(resGrandHold[30]),
    `保留中大合唱 30Hz/60Hz不一致: 60=${JSON.stringify(resGrandHold[60])} 30=${JSON.stringify(resGrandHold[30])}`
  );
  assert(resGrandHold[60].merges.some((m) => m.isLeapfrog), "B3: 大合唱復帰後の保留ペアが飛び級確定していません");

  // (B4) 最終球着地後のこぼれ：30Hzと60Hzでこぼれ発生ステップ・確定ステップ・得点が一致
  const resFinalSpill = {};
  for (const hz of [60, 30]) {
    const { env, dt } = makeFrameEnvAtPlaying(hz, "2026-12-01");
    env.Kaeru.Game.clearBoardBallsForTest();
    const bowl = env.Kaeru.Game.getBowl();
    // 1球目の出現位置から離れた端に警戒線超過玉を静置
    const spawnX0 = env.Kaeru.Game.getState().dailyData.spawnXs[0];
    const dangerX = spawnX0 > 187.5 ? bowl.x0 + 20 : bowl.x1 - 20;
    const topDanger = env.Kaeru.Game.spawnBallBody(1, dangerX, bowl.dangerY - 8, false, 0, 0, { landed: true, isGuided: false });
    env.Matter.Body.setStatic(topDanger, true);

    // 30ステップ（0.50s）進めて1球目を落下中状態にし、その球を最終球(60球目)扱いに切り替える
    // → 最終球が約 step 130 付近で底へ着地して settling に入り、その直後の step 150 (2.50s) で最終球着地後こぼれが発生する
    advancePhysicsStepsViaFrames(env, hz, 30);
    assert(env.Kaeru.Game.getState().guidedBall !== null, `B4(hz=${hz}): 落下中玉が取得できません`);
    env.Kaeru.Game.setSpawnedCountForTest(60);

    let enteredSettlingStep = null;
    const maxF = hz === 30 ? 260 : 520;
    for (let f = 0; f < maxF; f++) {
      env.advanceMs(dt, dt);
      const stNow = env.Kaeru.Game.getState();
      if (enteredSettlingStep === null && stNow.phase === "settling") {
        enteredSettlingStep = stNow.physicsStepCount;
      }
      if (stNow.phase !== "playing" && stNow.phase !== "settling") break;
    }
    const st = env.Kaeru.Game.getState();
    resFinalSpill[hz] = {
      score: st.score,
      spillCount: st.spillCount,
      spillLog: st.spillLog,
      finishStep: st.finishStep,
      merges: normalizeMergeSummary(st)
    };
    if (hz === 60) {
      assert(
        st.spillCount >= 1 && enteredSettlingStep !== null && st.spillLog[0].step >= enteredSettlingStep,
        `B4: 最終球着地後(settling中)のこぼれ未発生: enteredSettlingStep=${enteredSettlingStep} spillLog=${JSON.stringify(st.spillLog)}`
      );
    }
  }
  assert(
    JSON.stringify(resFinalSpill[60]) === JSON.stringify(resFinalSpill[30]),
    `最終球着地後こぼれ 30Hz/60Hz不一致: 60=${JSON.stringify(resFinalSpill[60])} 30=${JSON.stringify(resFinalSpill[30])}`
  );

  // (C) 同じ操作方針で本体と実際の createDailyBenchmarkJob() を60球完走させて完全照合
  const benchDateKey = "2026-12-01";
  const envFull = createMockDOM(667);
  const benchJob = envFull.Kaeru.InitialBoard.createDailyBenchmarkJob(envFull.Matter, benchDateKey, { useCache: false });
  while (!benchJob.done) benchJob.stepChunk(500);
  const benchLogs = benchJob.getLogs();

  const envGameFull = createMockDOM(667);
  const STEP60 = 1000 / 60;
  envGameFull.Kaeru.Game.startNewMatch(false, benchDateKey);
  for (let f = 0; f < 91; f++) envGameFull.advanceMs(STEP60, STEP60); // 初回0 + 開幕1.50s(90フレーム)消化
  assert(envGameFull.Kaeru.Game.getState().phase === "playing", "60球照合: playing未到達");

  const initStFull = envGameFull.Kaeru.Game.getState();
  const bowlFull = envGameFull.Kaeru.Game.getBowl();
  const maxTravelFull = bowlFull.w * envGameFull.Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
  const benchPolicyRnd = envGameFull.Kaeru.mulberry32((initStFull.dailyData.seed ^ 0x9e3779b9) >>> 0);
  let lastBallId = null;
  let curTargetX = 187.5;

  for (let f = 0; f < 60 * 240; f++) {
    const st = envGameFull.Kaeru.Game.getState();
    if (st.phase !== "playing" && st.phase !== "settling") break;
    const gb = st.guidedBall;
    if (gb && gb.isGuided) {
      if (gb.id !== lastBallId) {
        lastBallId = gb.id;
        curTargetX = envGameFull.Kaeru.InitialBoard.pickAverageTargetX(
          envGameFull.Kaeru.Game.getBalls(),
          gb.stage,
          gb.spawnOriginX,
          maxTravelFull,
          benchPolicyRnd
        );
      }
      envGameFull.Kaeru.Game.setGuidePointer(true, curTargetX, false);
    } else {
      lastBallId = null;
      envGameFull.Kaeru.Game.setGuidePointer(false);
    }
    envGameFull.advanceMs(STEP60, STEP60);
  }

  const gFull = envGameFull.Kaeru.Game.getState();
  assert(gFull.spawnedCount === 60 && benchLogs.spawnedCount === 60, `60球未完走: game=${gFull.spawnedCount} bench=${benchLogs.spawnedCount}`);
  assert(gFull.score === benchLogs.score, `60球完走スコア不一致: game=${gFull.score} bench=${benchLogs.score}`);
  assert(gFull.finishStep === benchLogs.finishStep, `60球終了ステップ不一致: game=${gFull.finishStep} bench=${benchLogs.finishStep}`);
  assert(gFull.spawnLog.length === benchLogs.spawnLog.length, `出現件数不一致: game=${gFull.spawnLog.length} bench=${benchLogs.spawnLog.length}`);
  for (let i = 0; i < benchLogs.spawnLog.length; i++) {
    const gs = gFull.spawnLog[i];
    const bs = benchLogs.spawnLog[i];
    assert(gs.step === bs.step && gs.stage === bs.stage && gs.spawnX === bs.spawnX, `出現[${i}]不一致: game=${JSON.stringify(gs)} bench=${JSON.stringify(bs)}`);
  }
  assert(gFull.mergeLog.length === benchLogs.mergeLog.length, `合体件数不一致: game=${gFull.mergeLog.length} bench=${benchLogs.mergeLog.length}`);
  for (let i = 0; i < benchLogs.mergeLog.length; i++) {
    const gm = gFull.mergeLog[i];
    const bm = benchLogs.mergeLog[i];
    assert(
      gm.step === bm.step && gm.oldStage === bm.oldStage && gm.newStage === bm.newStage && gm.isLeapfrog === bm.isLeapfrog && gm.chain === bm.chain && gm.pts === bm.pts,
      `合体[${i}]不一致: game=${JSON.stringify(gm)} bench=${JSON.stringify(bm)}`
    );
  }
  assert(JSON.stringify(gFull.spillLog) === JSON.stringify(benchLogs.spillLog), `こぼれログ不一致: game=${JSON.stringify(gFull.spillLog)} bench=${JSON.stringify(benchLogs.spillLog)}`);

  return `既存3盤面一致OK, 30Hz/60Hz全4境界(連鎖窓/0.30s保護/保留中大合唱/最終球後こぼれ)一致OK, 本体⇔createDailyBenchmarkJob 60球完走完全一致(score=${gFull.score}, merges=${gFull.mergeLog.length}, finishStep=${gFull.finishStep})OK`;
});

// =========================================================================
// Test 15 [指示7 スキル差集計＆30球目境界テスト]:
//   20/20対20/20(差0pt・未達・飽和) / 18/20対14/20(差+20pt・合格) / 30球目境界以降の合体除外
// =========================================================================
runTest("15. [指示7集計] スキル差判定(20/20vs20/20未達・18/20vs14/20合格)＆30球目境界以降除外テスト", () => {
  const bc = require(path.join(ROOT, "balance_compare.js"));

  function makeDummyRows(countWithChain3, total, before30Values) {
    const rows = [];
    for (let i = 0; i < total; i++) {
      rows.push({
        dateKey: `2026-12-${String(i + 1).padStart(2, "0")}`,
        pureChain3Groups: i < countWithChain3 ? 3 : 0,
        totalChain3Groups: i < countWithChain3 ? 3 : 0,
        pureChain3Before30: before30Values ? before30Values[i] : 1,
        totalChain3Before30: before30Values ? before30Values[i] : 1
      });
    }
    return rows;
  }

  // A) 20/20 対 20/20 → 差0ポイント・ゲート未達（双方100%飽和）
  const res20 = bc.evaluateSkillDiff(makeDummyRows(20, 20), makeDummyRows(20, 20));
  assert(res20.pureRate.diffPt === 0, `20/20対20/20の差が0ではない: ${res20.pureRate.diffPt}`);
  assert(res20.pureRate.rateDiffPass === false, "20/20対20/20が誤って合格になりました");
  assert(res20.pureRate.saturatedAt100 === true, "20/20対20/20で100%飽和フラグが立っていません");
  assert(res20.pureRate.verdict.includes("差0ポイント") && res20.pureRate.verdict.includes("ゲート未達"), `20/20対20/20の判定文言不正: ${res20.pureRate.verdict}`);

  // B) 18/20 対 14/20 → 差+20ポイント・差の条件合格
  const res18 = bc.evaluateSkillDiff(makeDummyRows(18, 20), makeDummyRows(14, 20));
  assert(res18.pureRate.diffPt === 20, `18/20対14/20の差が+20ではない: ${res18.pureRate.diffPt}`);
  assert(res18.pureRate.rateDiffPass === true, "18/20対14/20が差の条件合格になっていません");
  assert(res18.pureRate.verdict.includes("差+20ポイント") && res18.pureRate.verdict.includes("差の条件合格"), `18/20対14/20の判定文言不正: ${res18.pureRate.verdict}`);

  // C) 30球目の境界以降の合体（spawnedCountAtMerge >= 30）が補助指標に入らないこと
  const boundaryGroups = {
    // グループ1: 29球目までで3連鎖完了（< 30 が3件 → カウント対象！）
    1: { pureMergeSpawnedCounts: [27, 28, 29], mergeSpawnedCounts: [27, 28, 29] },
    // グループ2: 29球目までで2連鎖、3段目が30球目出現時（=== 30）→ 30球目境界以降なので除外！
    2: { pureMergeSpawnedCounts: [28, 29, 30], mergeSpawnedCounts: [28, 29, 30] },
    // グループ3: すべて30球目以降（30, 31, 32）→ 除外！
    3: { pureMergeSpawnedCounts: [30, 31, 32], mergeSpawnedCounts: [30, 31, 32] },
    // グループ4: 誘導玉引き継ぎ込みなら29球目までに3連鎖、純粋は2連鎖＋30球目で3段目 → 純粋除外・込みカウント！
    4: { pureMergeSpawnedCounts: [25, 29, 30], mergeSpawnedCounts: [25, 29, 29, 30] }
  };
  const b30 = bc.countChain3BeforeBall30(boundaryGroups);
  assert(b30.pureBefore30 === 1, `30球目境界[純粋]カウント不正: ${b30.pureBefore30} (期待 1)`);
  assert(b30.totalBefore30 === 2, `30球目境界[込]カウント不正: ${b30.totalBefore30} (期待 2)`);

  // シード別差の中央値・正差・同数・負差の集計確認
  const avgVals = [3, 2, 1, 2, 4];
  const noVals = [1, 2, 2, 0, 1];
  const diffRes = bc.evaluateSkillDiff(makeDummyRows(5, 5, avgVals), makeDummyRows(5, 5, noVals));
  // diffs = [+2, 0, -1, +2, +3] => median=2, pos=3, tie=1, neg=1
  assert(diffRes.pureBefore30.medianDiff === 2, `補助指標中央値不正: ${diffRes.pureBefore30.medianDiff}`);
  assert(
    diffRes.pureBefore30.positiveCount === 3 && diffRes.pureBefore30.tieCount === 1 && diffRes.pureBefore30.negativeCount === 1,
    `正差/同数/負差件数不正: ${JSON.stringify(diffRes.pureBefore30)}`
  );

  return "20/20vs20/20(差0pt未達・飽和)OK, 18/20vs14/20(差+20pt合格)OK, 30球目境界(>=30)除外＆シード別差集計OK";
});

// =========================================================================
// Summary
// =========================================================================
const passed = results.filter((r) => r.pass).length;
console.log("\n==========================================");
console.log(`VERIFY SUMMARY: ${passed}/${results.length} PASSED`);
console.log("==========================================");
if (passed !== results.length) {
  process.exit(1);
}
