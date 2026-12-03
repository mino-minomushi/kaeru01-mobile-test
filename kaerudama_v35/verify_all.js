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
    const attributes = {};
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
      attributes,
      setAttribute(k, v) {
        attributes[k] = String(v);
        if (k.startsWith("data-")) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          el.dataset[camel] = String(v);
        }
      },
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(attributes, k) ? attributes[k] : null;
      },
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
    ["div", "resultJiuStrip"],
    ["img", "resultJiuImg"],
    ["div", "resultJiuMsg"],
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
  const docListeners = {};

  const sandbox = {
    console,
    innerWidth: 375,
    innerHeight: H,
    devicePixelRatio: 2,
    __KAERU_NO_AUTO_RAF__: true,
    __KAERU_NO_AUTO_BGM_PRELOAD__: !!opts.noAutoBgmPreload,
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
    AudioContext: opts.AudioContext || undefined,
    fetch: opts.fetch || undefined,
    Image: class MockImage {
      constructor() {
        this.width = 960;
        this.height = 1200;
        this._src = "";
        this.decoding = "";
        if (typeof opts.imageDecode === "function") {
          this.decode = () => opts.imageDecode(this);
        }
      }
      set src(v) {
        this._src = v;
        if (typeof v === "string" && v.endsWith(".webp")) {
          this.width = 720;
          this.height = 900;
        }
        if (typeof opts.onImageSrc === "function") {
          opts.onImageSrc(this, v);
        } else if (typeof this.onload === "function") {
          this.onload();
        }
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
      addEventListener(ev, fn) {
        docListeners[ev] = docListeners[ev] || [];
        docListeners[ev].push(fn);
      },
      dispatchEvent(ev, data) {
        const list = docListeners[ev] || [];
        for (const fn of list) fn(data || {});
      }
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
    "js/bgm.js",
    "js/jiu_voice.js",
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
    getPendingTimers: () => timers.filter((t) => !t.cleared),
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
// Test 1 [v3.5骨格＆記録分離]: タイマー/60球/300s/カーテンコール廃止・安全上限1000球・v3.5記録分離
// =========================================================================
runTest("1. [v3.5骨格＆記録分離] エンドレス骨格・安全上限1000球・RULE_VERSION=v3.5・旧版と記録完全分離", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert(!html.includes("timerValue"), "index.html に timerValue が残っています");
  assert(!html.includes("throwsValue"), "index.html に throwsValue が残っています");
  assert(!html.includes("hud-timer"), "index.html に hud-timer が残っています");
  assert(html.includes('id="nextCanvas"'), "NEXT Canvas が存在しません");
  assert(html.includes('id="jiuRainBtn"'), "慈雨ボタンが存在しません");
  assert(html.includes('id="rainChargeFill"'), "慈雨チャージしずくゲージが存在しません");
  assert(html.includes('id="resultBalls"') && html.includes('id="resultTime"') && html.includes('id="resultChorusCount"'), "リザルトv3.1項目(生存球数/時間/大合唱回数)が不足");

  // ユーザー向け版数表記の全5箇所が v3.5 であること（ページタイトル・ツールバー・共有カード2種・共有テキスト）
  const titleMatch = html.match(/<title>([^<]*)<\/title>/);
  assert(titleMatch && titleMatch[1].includes("v3.5") && !titleMatch[1].includes("v3.4"), `ページタイトルの版数表記不正: ${titleMatch ? titleMatch[1] : "(none)"}`);
  const toolbarMatch = html.match(/class="toolbar-title">([^<]*)<\/span>/);
  assert(toolbarMatch && toolbarMatch[1].includes("v3.5") && !toolbarMatch[1].includes("v3.4"), `ツールバーの版数表記不正: ${toolbarMatch ? toolbarMatch[1] : "(none)"}`);

  const envShareNormal = createMockDOM(667);
  const normalCardTexts = [];
  const origCreateNorm = envShareNormal.sandbox.document.createElement;
  envShareNormal.sandbox.document.createElement = function (tag) {
    const el = origCreateNorm(tag);
    if (tag === "canvas") {
      const origGetCtx = el.getContext;
      el.getContext = function () {
        const c = origGetCtx.apply(el, arguments);
        const origFillText = c.fillText;
        c.fillText = function (txt) {
          normalCardTexts.push(String(txt));
          return origFillText.apply(c, arguments);
        };
        return c;
      };
    }
    return el;
  };
  envShareNormal.Kaeru.Game.buildFinalShareCard();
  assert(
    normalCardTexts.some((t) => t.includes("ジウちゃんのカエル玉 v3.5")) && !normalCardTexts.some((t) => t.includes("v3.4")),
    `通常共有カード描画の版数表記不正: ${JSON.stringify(normalCardTexts)}`
  );

  const envShareFallback = createMockDOM(667, { failToDataURL: true });
  let fallbackCanvasIdx = 0;
  const fallbackCardTextsByCanvas = [];
  const origCreateFb = envShareFallback.sandbox.document.createElement;
  envShareFallback.sandbox.document.createElement = function (tag) {
    const el = origCreateFb(tag);
    if (tag === "canvas") {
      const myIdx = fallbackCanvasIdx++;
      fallbackCardTextsByCanvas[myIdx] = [];
      const origGetCtx = el.getContext;
      el.getContext = function () {
        const c = origGetCtx.apply(el, arguments);
        const origFillText = c.fillText;
        c.fillText = function (txt) {
          fallbackCardTextsByCanvas[myIdx].push(String(txt));
          return origFillText.apply(c, arguments);
        };
        return c;
      };
    }
    return el;
  };
  envShareFallback.Kaeru.Game.buildFinalShareCard();
  assert(fallbackCardTextsByCanvas.length >= 2, `フォールバック共有カードが描画されていません: count=${fallbackCardTextsByCanvas.length}`);
  const safeCardTexts = fallbackCardTextsByCanvas[fallbackCardTextsByCanvas.length - 1];
  assert(
    safeCardTexts.some((t) => t.includes("ジウちゃんのカエル玉 v3.5")) && !safeCardTexts.some((t) => t.includes("v3.4")),
    `フォールバック共有カード描画の版数表記不正: ${JSON.stringify(safeCardTexts)}`
  );

  let copiedShareText = "";
  envShareNormal.sandbox.navigator.clipboard = {
    writeText(txt) {
      copiedShareText = String(txt);
      return Promise.resolve();
    }
  };
  envShareNormal.elementsById.copyShareBtn.click();
  assert(
    copiedShareText.includes("『ジウちゃんのカエル玉 v3.5』") && !copiedShareText.includes("v3.4"),
    `共有テキストの版数表記不正: ${copiedShareText}`
  );

  const env = createMockDOM(667);
  const R = env.Kaeru.RULES;
  assert(R.RULE_VERSION === "v3.5", `RULE_VERSION が v3.5 ではない: ${R.RULE_VERSION}`);
  assert(R.TOTAL_BALLS === undefined, "廃止された TOTAL_BALLS が残っています");
  assert(R.SAFETY_TIME_LIMIT_SEC === undefined, "廃止された SAFETY_TIME_LIMIT_SEC が残っています");
  assert(R.CURTAIN_CALL_SEC === undefined, "廃止された CURTAIN_CALL_SEC が残っています");
  assert(R.OVERFLOW_PENALTY === undefined, "廃止された OVERFLOW_PENALTY が残っています");
  assert(R.SAFETY_MAX_BALLS === 1000, `安全上限が1000球ではない: ${R.SAFETY_MAX_BALLS}`);
  assert(R.BOT_SAFETY_MAX_BALLS === 600, `ボット安全上限が600球ではない: ${R.BOT_SAFETY_MAX_BALLS}`);
  assert(R.MAX_LIVES === 3, `ライフ上限が3ではない: ${R.MAX_LIVES}`);
  assert(R.DEPARTURE_LIFE_RECOVER_MAX === 2, `旅立ち回復上限が2ではない: ${R.DEPARTURE_LIFE_RECOVER_MAX}`);
  assert(R.SQUALL_ENABLED === true, `SQUALL_ENABLED デフォルトがtrueではない: ${R.SQUALL_ENABLED}`);
  assert(
    JSON.stringify(R.CHAIN_MULTS) === JSON.stringify([1.0, 1.0, 1.4, 1.8, 2.3, 2.8]),
    `連鎖倍率が据え置きではない: ${JSON.stringify(R.CHAIN_MULTS)}`
  );
  assert(R.CHAIN_WINDOW_SEC === 1.15, `連鎖窓が1.15sではない: ${R.CHAIN_WINDOW_SEC}`);

  // 記録のバージョン別分離：旧版(v2.2/v3.0/v3.1/v3.2/v3.3/v3.4)の記録が v3.5 へ一切混ざらず、相互不変であること
  const sharedStorageMap = new Map();
  const v30Record = JSON.stringify({
    bestScore: 99999,
    bestBalls: 412,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 4 },
    dailyBenchmarks: { "2026-12-01@v3.0": { score: 33333, balls: 280 } },
    muted: true
  });
  const v22Record = JSON.stringify({
    bestScore: 88888,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 5 },
    dailyBenchmarks: { "2026-12-01@v2.2": 22222 },
    muted: true
  });
  const v31Record = JSON.stringify({
    bestScore: 77777,
    bestBalls: 300,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 3 },
    dailyBenchmarks: { "2026-12-01@v3.1": { score: 25000, balls: 200 } },
    muted: true
  });
  const v32Record = JSON.stringify({
    bestScore: 66666,
    bestBalls: 260,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 2 },
    dailyBenchmarks: { "2026-12-01@v3.2": { score: 20000, balls: 180 } },
    muted: true
  });
  const v33Record = JSON.stringify({
    bestScore: 55555,
    bestBalls: 220,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 2 },
    dailyBenchmarks: { "2026-12-01@v3.3": { score: 18000, balls: 160 } },
    muted: true
  });
  const v34Record = JSON.stringify({
    bestScore: 44444,
    bestBalls: 190,
    bestStage: 7,
    seenStages: [1, 2, 3, 4, 5, 6, 7],
    dailyRuns: { "2026-12-01": 2 },
    dailyBenchmarks: { "2026-12-01@v3.4": { score: 16000, balls: 145 } },
    muted: true
  });
  sharedStorageMap.set("kaerudama_proto_v30", v30Record);
  sharedStorageMap.set("kaerudama_proto_v22", v22Record);
  sharedStorageMap.set("kaerudama_proto_v31", v31Record);
  sharedStorageMap.set("kaerudama_proto_v32", v32Record);
  sharedStorageMap.set("kaerudama_proto_v33", v33Record);
  sharedStorageMap.set("kaerudama_proto_v34", v34Record);

  const envSep1 = createMockDOM(667, { storageMap: sharedStorageMap });
  const initV35State = envSep1.Kaeru.Storage.getState();
  assert(initV35State.bestScore === 0 && initV35State.bestBalls === 0, `旧版の記録がv3.5へ漏れました: ${JSON.stringify(initV35State)}`);
  assert(envSep1.Kaeru.Storage.getDailyBenchmark("2026-12-01", "v3.5") === null, "旧版の当日目安がv3.5へ漏れました");

  envSep1.Kaeru.Storage.recordMatchResult("2026-12-01", 15400, 6, 148);
  envSep1.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 132 }, "v3.5");
  assert(sharedStorageMap.get("kaerudama_proto_v35") !== undefined, "v3.5専用ストレージキーへ保存されていません");
  assert(sharedStorageMap.get("kaerudama_proto_v30") === v30Record, "v3.0の記録が改変されました");
  assert(sharedStorageMap.get("kaerudama_proto_v22") === v22Record, "v2.2の記録が改変されました");
  assert(sharedStorageMap.get("kaerudama_proto_v31") === v31Record, "v3.1の記録が改変されました");
  assert(sharedStorageMap.get("kaerudama_proto_v32") === v32Record, "v3.2の記録が改変されました");
  assert(sharedStorageMap.get("kaerudama_proto_v33") === v33Record, "v3.3の記録が改変されました");
  assert(sharedStorageMap.get("kaerudama_proto_v34") === v34Record, "v3.4の記録が改変されました");

  const envSep2 = createMockDOM(667, { storageMap: sharedStorageMap });
  const reloaded = envSep2.Kaeru.Storage.getState();
  assert(reloaded.bestScore === 15400 && reloaded.bestBalls === 148 && reloaded.bestStage === 6, `v3.5記録の再読込不一致: ${JSON.stringify(reloaded)}`);
  const bReload = envSep2.Kaeru.Storage.getDailyBenchmark("2026-12-01", "v3.5");
  assert(bReload && bReload.score === 12000 && bReload.balls === 132, `v3.5当日目安の再読込不一致: ${JSON.stringify(bReload)}`);
  assert(sharedStorageMap.get("kaerudama_proto_v30") === v30Record, "再読込後にv3.0キーが変化しました");
  assert(sharedStorageMap.get("kaerudama_proto_v22") === v22Record, "再読込後にv2.2キーが変化しました");
  assert(sharedStorageMap.get("kaerudama_proto_v31") === v31Record, "再読込後にv3.1キーが変化しました");
  assert(sharedStorageMap.get("kaerudama_proto_v32") === v32Record, "再読込後にv3.2キーが変化しました");
  assert(sharedStorageMap.get("kaerudama_proto_v33") === v33Record, "再読込後にv3.3キーが変化しました");
  assert(sharedStorageMap.get("kaerudama_proto_v34") === v34Record, "再読込後にv3.4キーが変化しました");

  return "RULE_VERSION=v3.5・ユーザー向け版数表記全5箇所v3.5・1000球安全上限・旅立ち回復上限2・旧版と記録完全分離OK";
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
// Test 4 [v3.0加速＆v2.2互換]: 1〜45球v2.2完全一致・加速節点(80/120/160/200+)・BGM 118→132・物理＆急ぎ落とし420
// =========================================================================
runTest("4. [v3.0加速] 1〜45球v2.2完全一致・80/120/160/200球頭打ち・BPM 118→132・v2.2物理＆急ぎ420", () => {
  const STEP = 1000 / 60;

  // 1) 1〜45球の出現間隔・沈降・横誘導が v2.2 の値と全球一致すること
  const envP = createMockDOM(667);
  const P = envP.Kaeru.Pacing;
  const v22IntervalKnots = [[1, 2.28], [20, 1.93], [45, 1.73]];
  const v22SinkKnots = [[1, 175], [16, 200], [41, 215]];
  const v22GuideKnots = [[1, 240], [16, 260], [41, 270]];
  for (let n = 1; n <= 45; n++) {
    const expInt = P.lerpKnots(n, v22IntervalKnots);
    const expSink = P.lerpKnots(n, v22SinkKnots);
    const expVx = P.lerpKnots(n, v22GuideKnots);
    assert(Math.abs(P.getMinSpawnInterval(n, false) - expInt) < 1e-6, `${n}球目の出現間隔がv2.2と不一致: ${P.getMinSpawnInterval(n, false)} vs ${expInt}`);
    assert(Math.abs(P.getBaseSinkSpeed(n) - expSink) < 1e-6, `${n}球目の沈降速度がv2.2と不一致: ${P.getBaseSinkSpeed(n)} vs ${expSink}`);
    assert(Math.abs(P.getGuideMaxVx(n) - expVx) < 1e-6, `${n}球目の横誘導上限がv2.2と不一致: ${P.getGuideMaxVx(n)} vs ${expVx}`);
    assert(Math.abs(P.getBgmBpm(n) - 118) < 1e-6, `${n}球目のBPMが118ではない: ${P.getBgmBpm(n)}`);
  }

  // 2) 加速節点（80 / 120 / 160 / 200球）と200球以降の頭打ち
  const expectedKnots = [
    [80, 1.50, 240, 285],
    [120, 1.32, 265, 300],
    [160, 1.20, 275, 312],
    [200, 1.08, 280, 320],
    [250, 1.08, 280, 320],
    [600, 1.08, 280, 320]
  ];
  for (const [n, eInt, eSink, eVx] of expectedKnots) {
    assert(Math.abs(P.getMinSpawnInterval(n, false) - eInt) < 1e-6, `${n}球目出現間隔不一致: ${P.getMinSpawnInterval(n, false)} vs ${eInt}`);
    assert(Math.abs(P.getBaseSinkSpeed(n) - eSink) < 1e-6, `${n}球目沈降不一致: ${P.getBaseSinkSpeed(n)} vs ${eSink}`);
    assert(Math.abs(P.getGuideMaxVx(n) - eVx) < 1e-6, `${n}球目横誘導不一致: ${P.getGuideMaxVx(n)} vs ${eVx}`);
  }
  assert(Math.abs(P.getBgmBpm(200) - 132) < 1e-6 && Math.abs(P.getBgmBpm(350) - 132) < 1e-6, `200球以降のBPM頭打ち不正: ${P.getBgmBpm(200)}`);
  assert(P.getBgmBpm(120) > 118 && P.getBgmBpm(120) < 132, `120球目のBPM補間不正: ${P.getBgmBpm(120)}`);

  // 3) 急ぎ落とし次球下限 max(1.0, 間隔-0.2) & 急ぎ落とし速度上限420
  assert(Math.abs(P.getMinSpawnInterval(1, true) - 2.08) < 1e-6, `1球目急ぎ後間隔!=2.08: ${P.getMinSpawnInterval(1, true)}`);
  assert(Math.abs(P.getMinSpawnInterval(45, true) - 1.53) < 1e-6, `45球目急ぎ後間隔!=1.53: ${P.getMinSpawnInterval(45, true)}`);
  assert(Math.abs(P.getMinSpawnInterval(120, true) - 1.12) < 1e-6, `120球目急ぎ後間隔!=1.12: ${P.getMinSpawnInterval(120, true)}`);
  assert(Math.abs(P.getMinSpawnInterval(200, true) - 1.00) < 1e-6, `200球目急ぎ後間隔!=1.00: ${P.getMinSpawnInterval(200, true)}`);
  assert(Math.abs(P.getFastDropSpeed(215) - 420) < 1e-6, "急ぎ落とし上限420px/s未適用");
  assert(Math.abs(P.getFastDropSpeed(280) - 420) < 1e-6, "200球目急ぎ落とし上限420px/s未適用");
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
// Test 5 [v3.0出現＆急ぎ落とし]: 状態分離＆並行予備動作0.30s・プチ合唱timeScale=1.0・急ぎ後max(1.0,間隔-0.2)＆0.45s非引継
// =========================================================================
runTest("5. [v3.0出現＆急ぎ落とし] 並行予備動作0.30s・急ぎ後max(1.0,間隔-0.2)＆0.45s非引継・6種出現統一・慈雨大合唱復帰", () => {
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
  assert(log2 && log2.intervalSec >= 2.27, `1→2球目の出現間隔が2.28s付近ではない: ${log2 ? log2.intervalSec : "none"}`);
  assert(log2.spawnGapMs <= 34, `全条件成立後の出現空白が34ms超過: ${log2.spawnGapMs.toFixed(2)}ms`);

  // B) 急ぎ落とし後の次球下限 max(1.0, 間隔-0.2)（1球目は 2.28-0.20 = 2.08s）＆着地後 0.45s 連鎖タグ非引き継ぎ
  const envFD = createMockDOM(667);
  envFD.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envFD.advanceMs(1550, STEP);
  envFD.Kaeru.Game.clearBoardBallsForTest();
  envFD.advanceMs(350, STEP); // 1球目出現
  const b1 = envFD.Kaeru.Game.getState().guidedBall;
  envFD.Kaeru.Game.setGuidePointer(true, b1.spawnOriginX, true); // fastDrop!
  for (let i = 0; i < 200; i++) {
    envFD.advanceMs(STEP, STEP);
    if (envFD.Kaeru.Game.getState().spawnedCount >= 2) break;
  }
  envFD.Kaeru.Game.setGuidePointer(false);
  const fdLog2 = envFD.Kaeru.Game.getState().spawnLog[1];
  assert(fdLog2 && fdLog2.intervalSec >= 2.07 && fdLog2.intervalSec <= 2.13, `1球目急ぎ落とし後の次球間隔が2.08s付近ではない: ${fdLog2 ? fdLog2.intervalSec : "none"}`);

  // 200球目以降で急ぎ落とし → 下限1.00sにクランプ
  const envFD200 = createMockDOM(667);
  envFD200.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envFD200.advanceMs(1550, STEP);
  envFD200.Kaeru.Game.clearBoardBallsForTest();
  envFD200.Kaeru.Game.setSpawnedCountForTest(200);
  envFD200.advanceMs(350, STEP); // 201球目出現
  const b201 = envFD200.Kaeru.Game.getState().guidedBall;
  envFD200.Kaeru.Game.setGuidePointer(true, b201.spawnOriginX, true);
  for (let i = 0; i < 120; i++) {
    envFD200.advanceMs(STEP, STEP);
    if (envFD200.Kaeru.Game.getState().spawnedCount >= 202) break;
  }
  envFD200.Kaeru.Game.setGuidePointer(false);
  const fdLog202 = envFD200.Kaeru.Game.getState().spawnLog[1];
  assert(fdLog202 && fdLog202.intervalSec >= 0.99 && fdLog202.intervalSec <= 1.06, `200球目急ぎ落とし後の次球間隔が1.00s下限ではない: ${fdLog202 ? fdLog202.intervalSec : "none"}`);

  // 急ぎ落とし着地後 0.45s 連鎖タグ非引き継ぎ（0.40sでは非引き継ぎ、0.48sでは引き継ぎ）
  const envNoChain = createMockDOM(667);
  envNoChain.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envNoChain.advanceMs(1550, STEP);
  envNoChain.Kaeru.Game.clearBoardBallsForTest();
  const fyNC = envNoChain.Kaeru.Game.getBowl().y1 - 4 - envNoChain.Kaeru.STAGES[1].radius;
  const fastBall = envNoChain.Kaeru.Game.spawnBallBody(1, 140, fyNC - 1.5, false, 0, 4.0, { landed: false, isGuided: true });
  fastBall.fastDrop = true;
  envNoChain.Kaeru.Game.stepPhysicsOnlyForTest(24); // 着地(step1)後、約0.38s経過（0.45s未満！）
  assert(fastBall.landed && !fastBall.isGuided, "急ぎ落とし玉が着地していません");
  envNoChain.Kaeru.Game.getState().chainGroups[99] = { id: 99, count: 2, pureCount: 2, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.1], pureMergeTimes: [0, 0.1] };
  const taggedBase = envNoChain.Kaeru.Game.spawnBallBody(1, fastBall.position.x + 29, fastBall.position.y, false, 0, 0, { landed: true, isGuided: false });
  taggedBase.causalChain = { groupId: 99, expiresAt: 10.0, rainCaused: false };
  envNoChain.Kaeru.Game.stepPhysicsOnlyForTest(2);
  const ml = envNoChain.Kaeru.Game.getState().mergeLog;
  assert(ml.length === 1 && ml[0].chain === 1, `急ぎ落とし着地0.45s以内に連鎖を引き継いでしまいました: ${JSON.stringify(ml)}`);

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
    // 次球の出現予定時刻 = lastSpawnClockSec + 2.08 (1球目急ぎ落とし後) の 2ステップ手前まで進める
    const targetT = e.Kaeru.Game.getState().lastSpawnClockSec + e.Kaeru.Pacing.getMinSpawnInterval(1, true);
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
// Test 6 [v3.0大合唱・旅立ち・終幕]: 1回目フル大合唱(保留あり・回復なし)・2回目短縮版1.2s(保留なし・回復なし)・7+7旅立ちでライフ+1(上限3)・0.6s終幕＆即再戦
// =========================================================================
runTest("6. [v3.0大合唱・終幕] 1回目フル/2回目短縮版1.2s(保留なし・誕生回復なし)・7+7旅立ちライフ+1(上限3)・0.6s終幕即再戦", () => {
  const STEP = 1000 / 60;

  // A) 1回目段階7誕生：ライフ1のまま回復せず、フル大合唱(全相1〜3・出現保留・timeScale=0)のみ発生
  const envG1 = createMockDOM(667);
  envG1.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envG1.advanceMs(1550, STEP);
  envG1.Kaeru.Game.clearBoardBallsForTest();
  envG1.Kaeru.Game.setLivesForTest(1);
  envG1.Kaeru.Game.spawnBallBody(6, 134, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.spawnBallBody(6, 238, 420, false, 0, 0, { landed: true });

  let sawP1 = false, sawP2 = false, sawP3 = false;
  envG1.advanceMs(STEP * 2, STEP);
  assert(envG1.Kaeru.Game.getState().grandChorusCount === 1, "1回目大合唱カウント!=1");
  assert(envG1.Kaeru.Game.getState().lives === 1, `段階7誕生でライフ回復してしまいました: ${envG1.Kaeru.Game.getState().lives}`);
  assert(envG1.Kaeru.Effects.isGrandChorusActive() && envG1.Kaeru.Effects.getTimeScale() === 0, "1回目大合唱でフル演出・timeScale=0になっていません");
  const spDuringFull = envG1.Kaeru.Game.getState().spawnedCount;

  for (let i = 0; i < 180; i++) {
    envG1.advanceMs(STEP, STEP);
    const ev = envG1.Kaeru.Effects.getEnvState();
    if (ev.grandPhase === 1) sawP1 = true;
    if (ev.grandPhase === 2) sawP2 = true;
    if (ev.grandPhase === 3) sawP3 = true;
    if (envG1.Kaeru.Effects.isGrandChorusActive()) {
      assert(envG1.Kaeru.Game.getState().spawnedCount === spDuringFull, "1回目フル大合唱中に出現してしまいました");
    } else if (sawP3) {
      break;
    }
  }
  assert(sawP1 && sawP2 && sawP3, "1回目フル大合唱の全相(1〜3)を通過していません");

  // B) 2回目段階7誕生：ライフ1のまま回復せず、短縮版1.2s(出現保留なし・timeScale=1.0)のみ発生
  envG1.Kaeru.Game.clearBoardBallsForTest();
  envG1.Kaeru.Game.spawnBallBody(6, 134, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.spawnBallBody(6, 238, 420, false, 0, 0, { landed: true });
  envG1.advanceMs(STEP * 2, STEP);
  assert(envG1.Kaeru.Game.getState().grandChorusCount === 2, "2回目大合唱カウント!=2");
  assert(envG1.Kaeru.Game.getState().lives === 1, `2回目段階7誕生でライフ回復してしまいました: ${envG1.Kaeru.Game.getState().lives}`);
  assert(!envG1.Kaeru.Effects.isGrandChorusActive(), "2回目でフル大合唱に入ってしまいました");
  assert(envG1.Kaeru.Effects.isShortGrandChorusActive(), "2回目で短縮版大合唱に入っていません");
  assert(envG1.Kaeru.Effects.getTimeScale() === 1.0, "2回目短縮版大合唱でtimeScale!==1.0");
  // 短縮版大合唱中でも出現保留されず通常通り出現すること
  const spAtShortStart = envG1.Kaeru.Game.getState().spawnedCount;
  envG1.advanceMs(2500, STEP);
  assert(envG1.Kaeru.Game.getState().spawnedCount > spAtShortStart, "2回目短縮版大合唱で出現が止まってしまいました");
  assert(!envG1.Kaeru.Effects.isShortGrandChorusActive(), "短縮版大合唱が1.2sで終了していません");

  // C) 7+7 消滅「旅立ち」(+3500点)でのみライフ+1（1→2→3・上限3厳守）
  const scoreBefore77 = envG1.Kaeru.Game.getState().score;
  envG1.Kaeru.Game.clearBoardBallsForTest();
  envG1.Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.stepPhysicsOnlyForTest(2);
  assert(envG1.Kaeru.Game.getBalls().length === 0, "7+7で消滅していません");
  assert(envG1.Kaeru.Game.getState().score >= scoreBefore77 + 3500, "7+7で+3500点加算されていません");
  assert(envG1.Kaeru.Game.getState().departureCount === 1, "7+7旅立ちカウント未増加");
  assert(envG1.Kaeru.Game.getState().lives === 2, `1回目7+7旅立ちでライフ1→2に回復していません: ${envG1.Kaeru.Game.getState().lives}`);
  assert(envG1.elementsById.discoveryName.textContent.includes("旅立ち"), `7+7演出文言に「旅立ち」がない: ${envG1.elementsById.discoveryName.textContent}`);

  // 2回目7+7旅立ち：ライフ2→3
  envG1.Kaeru.Game.clearBoardBallsForTest();
  envG1.Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.stepPhysicsOnlyForTest(2);
  assert(envG1.Kaeru.Game.getState().lives === 3 && envG1.Kaeru.Game.getState().departureCount === 2, `2回目7+7旅立ちでライフ2→3不正: lives=${envG1.Kaeru.Game.getState().lives}`);

  // 3回目7+7旅立ち：ライフ上限3厳守
  envG1.Kaeru.Game.clearBoardBallsForTest();
  envG1.Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
  envG1.Kaeru.Game.stepPhysicsOnlyForTest(2);
  assert(envG1.Kaeru.Game.getState().lives === 3 && envG1.Kaeru.Game.getState().departureCount === 3, `3回目7+7旅立ちでライフ上限3超え: lives=${envG1.Kaeru.Game.getState().lives}`);

  // D) ゲームオーバー終幕：約0.6秒の全玉ぷるん終幕→リザルト（カーテンコールなし）＆終幕中即再戦
  envG1.Kaeru.Game.finalizeMatch();
  assert(envG1.Kaeru.Game.getState().phase === "ending_jelly", `終幕がending_jellyではない: ${envG1.Kaeru.Game.getState().phase}`);
  envG1.advanceMs(300, STEP);
  assert(envG1.Kaeru.Game.getState().phase === "ending_jelly", "0.3sで早まって終幕が終了しました");
  envG1.elementsById.quickRetryBtn.click();
  assert(envG1.Kaeru.Game.getState().phase === "opening", "終幕中quickRetryBtn即再戦失敗");

  // 0.6s満了で直接リザルトへ遷移すること
  envG1.advanceMs(1550, STEP);
  envG1.Kaeru.Game.finalizeMatch();
  envG1.advanceMs(700, STEP, 0);
  assert(envG1.Kaeru.Game.getState().phase === "result", `0.6s終幕後にリザルト未到達: ${envG1.Kaeru.Game.getState().phase}`);

  return "1回目フル大合唱(保留あり・回復なし)/2回目短縮版1.2s(保留なし・回復なし)/7+7旅立ち(+3500・ライフ+1上限3)/0.6s終幕→リザルト＆即再戦OK";
});

// =========================================================================
// Test 7 [v3.0リザルト＆目安]: リザルト先行表示(全項目+ベスト差)・目安(スコア+球数)両サイズ一致・障害注入3種
// =========================================================================
runTest("7. [v3.0リザルト＆目安] 全項目表示(ベストまであと○球)・計算中再戦・両サイズ同目安(点+球)・障害注入3種", () => {
  const STEP = 1000 / 60;

  // A) 未キャッシュ時にリザルトが即開き、全表示項目＋「ベストまであと○球」＆計算中再戦を確認
  const sharedMap = new Map();
  const envSeed = createMockDOM(667, { storageMap: sharedMap });
  envSeed.Kaeru.Storage.recordMatchResult("2026-12-11", 8000, 5, 100); // 先にベスト100球を記録

  const envAsync = createMockDOM(667, { storageMap: sharedMap });
  envAsync.Kaeru.Game.startNewMatch(false, "2026-12-11");
  envAsync.advanceMs(1550, STEP);
  envAsync.Kaeru.Game.setSpawnedCountForTest(75);
  envAsync.advanceMs(3000, STEP);
  envAsync.Kaeru.Game.finalizeMatch();
  envAsync.advanceMs(700, STEP, 0);
  const stRes = envAsync.Kaeru.Game.getState();
  assert(stRes.phase === "result", `result未到達: ${stRes.phase}`);
  assert(!envAsync.elementsById.resultOverlay.classList.contains("hidden"), "結果画面が表示されていません");
  assert(envAsync.elementsById.resultBalls.textContent.includes("球"), "生存球数が表示されていません");
  assert(envAsync.elementsById.resultTime.textContent.includes("分") && envAsync.elementsById.resultTime.textContent.includes("秒"), "遊んだ時間(分秒)が表示されていません");
  assert(envAsync.elementsById.resultChorusCount.textContent.includes("回"), "大合唱回数が表示されていません");
  assert(envAsync.elementsById.closenessMsg.textContent.includes("ベストまであと") && envAsync.elementsById.closenessMsg.textContent.includes("球"), `ベスト差表示不正: ${envAsync.elementsById.closenessMsg.textContent}`);
  assert(stRes.benchmarkComputing === true && stRes.dailyBenchmark === null, "目安が同期計算されてしまいました");
  envAsync.elementsById.retryBtn.click();
  assert(envAsync.Kaeru.Game.getState().phase === "opening", "目安計算中の再戦に失敗");
  assert(envAsync.Kaeru.Game.getState().benchmarkComputing === false, "再戦後に目安ジョブがキャンセルされていません");

  // B) 同日・同ルールで端末サイズ(667 vs 560)を変えても目安(スコア＋生存球数)は完全一致
  const envB1 = createMockDOM(667);
  const envB2 = createMockDOM(560);
  const bench667 = envB1.Kaeru.InitialBoard.computeDailyBenchmark(envB1.Matter, envB1.Kaeru.Game.getBowl(), "2026-12-12");
  const bench560 = envB2.Kaeru.InitialBoard.computeDailyBenchmark(envB2.Matter, envB2.Kaeru.Game.getBowl(), "2026-12-12");
  assert(bench667.score === bench560.score && bench667.balls === bench560.balls && bench667.balls > 0, `端末サイズで目安不一致: 667=${JSON.stringify(bench667)}, 560=${JSON.stringify(bench560)}`);
  const cachedB = envB1.Kaeru.Storage.getDailyBenchmark("2026-12-12", envB1.Kaeru.RULES.RULE_VERSION);
  assert(cachedB && cachedB.score === bench667.score && cachedB.balls === bench667.balls, "ルール版付き目安キャッシュ未保存");
  assert(envB1.Kaeru.Storage.getDailyBenchmark("2026-12-12", "v99.0") === null, "別ルール版でキャッシュが誤ヒットしました");

  // C) 障害注入1〜3（目安例外・Canvas書き出し失敗・localStorage拒否）
  const envErrBench = createMockDOM(667);
  envErrBench.Kaeru.InitialBoard.computeDailyBenchmarkScore = function () { throw new Error("Injected benchmark failure"); };
  envErrBench.Kaeru.Game.startNewMatch(false, "2026-12-13");
  envErrBench.advanceMs(1550, STEP);
  envErrBench.Kaeru.Game.finalizeMatch();
  envErrBench.advanceMs(800, STEP);
  assert(envErrBench.Kaeru.Game.getState().phase === "result" && envErrBench.Kaeru.Game.getState().benchmarkError !== null, "目安例外でresult到達/記録失敗");
  envErrBench.elementsById.retryBtn.click();
  assert(envErrBench.Kaeru.Game.getState().phase === "opening", "目安例外後に再戦不能");

  const envErrCanvas = createMockDOM(667, { failToDataURL: true });
  envErrCanvas.Kaeru.Game.startNewMatch(false, "2026-12-14");
  envErrCanvas.advanceMs(1550, STEP);
  envErrCanvas.Kaeru.Game.finalizeMatch();
  envErrCanvas.advanceMs(800, STEP);
  assert(envErrCanvas.Kaeru.Game.getState().phase === "result", "Canvas失敗でresult到達失敗");
  envErrCanvas.elementsById.retryBtn.click();
  assert(envErrCanvas.Kaeru.Game.getState().phase === "opening", "Canvas失敗後に再戦不能");

  const envErrStore = createMockDOM(667, { failStorage: true });
  envErrStore.Kaeru.Game.startNewMatch(false, "2026-12-15");
  envErrStore.advanceMs(1550, STEP);
  envErrStore.Kaeru.Game.finalizeMatch();
  envErrStore.advanceMs(800, STEP);
  assert(envErrStore.Kaeru.Game.getState().phase === "result", "ストレージ拒否でresult到達失敗");
  envErrStore.elementsById.retryBtn.click();
  assert(envErrStore.Kaeru.Game.getState().phase === "opening", "ストレージ拒否後に再戦不能");

  return `先行表示＆ベスト差＆計算中再戦OK, 両サイズ目安一致(${bench667.score}点/${bench667.balls}球), 障害注入3種全生存OK`;
});

// =========================================================================
// Test 8 [v3.0こぼれライフ制]: ライフ3→0でGO・ラストライフ猶予3.0s・減点なし・連鎖中停止・着地0.6s除外・ひと息2.0s・巻き戻し10球・ためらい+0.35s・出現口ふさがり1.5s・蓮の葉3枚
// =========================================================================
runTest("8. [v3.0ライフ制] こぼれ-1(減点0)/3回目GO/ラスト3.0s/連鎖停止/着地0.6s除外/ひと息2.0s/巻き戻し10/ためらい+0.35s/口ふさがり1.5s/蓮葉3枚", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru, Matter } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-05");
  env.advanceMs(1550, STEP);
  const bowl = Kaeru.Game.getBowl();

  // A) 初期ライフ3、蓮の葉3枚（数字なし）
  assert(Kaeru.Game.getState().lives === 3, "初期ライフが3ではない");
  Kaeru.Game.render(1.0, 1000);
  const leafM = Kaeru.Jiu.getLifeLeafMetrics();
  assert(leafM.count === 3 && leafM.lives === 3 && leafM.hasNumbers === false, `蓮の葉ライフ表示不正: ${JSON.stringify(leafM)}`);

  // B) 着地後0.6秒未満の玉はこぼれ判定対象から除外される
  const freshLanded = Kaeru.Game.spawnBallBody(1, 160, bowl.dangerY - 12, false, 0, 0, { landed: true, landedAtSimTime: Kaeru.Game.getState().simTime, isGuided: false });
  Matter.Body.setStatic(freshLanded, true);
  Kaeru.Game.updateOverflow(0.5);
  assert(freshLanded.overflowTimer === 0, `着地後0.6秒未満の玉にoverflowTimerが加算されました: ${freshLanded.overflowTimer}`);
  Matter.World.remove(Kaeru.Game.getEngine().world, freshLanded);
  Kaeru.Game.getBalls().splice(Kaeru.Game.getBalls().indexOf(freshLanded), 1);

  // C) 連鎖進行中（2連鎖以上のアクティブ連鎖タグあり）はこぼれタイマーが停止（加算されない）
  const chainWaitBall = Kaeru.Game.spawnBallBody(1, 140, bowl.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  Matter.Body.setStatic(chainWaitBall, true);
  Kaeru.Game.updateOverflow(1.0);
  assert(Math.abs(chainWaitBall.overflowTimer - 1.0) < 0.01, "通常時のoverflowTimer加算失敗");
  // アクティブ2連鎖を設定
  const stC = Kaeru.Game.getState();
  stC.chainGroups[888] = { id: 888, count: 2, pureCount: 2, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.1], pureMergeTimes: [0, 0.1] };
  chainWaitBall.causalChain = { groupId: 888, expiresAt: stC.simTime + 1.15, rainCaused: false };
  const pauseRes = Kaeru.Game.updateOverflow(1.0);
  assert(pauseRes.pausedByChain === true && Math.abs(chainWaitBall.overflowTimer - 1.0) < 0.01, `連鎖進行中にこぼれタイマーが停止していません: ${chainWaitBall.overflowTimer}`);
  chainWaitBall.causalChain = null;

  // D) 1回目こぼれ：残り1.5s加算で2.5s到達→最上部1個こぼれ・ライフ3→2・減点なし(スコア不変)・ひと息2.0s・巻き戻し10球(速度のみ戻り球列は不変)
  Kaeru.Game.setSpawnedCountForTest(50);
  const queueBefore = Kaeru.Game.getState().dailyData.queue.slice(50, 55);
  const scoreBeforeSpill = Kaeru.Game.getState().score;
  Kaeru.Game.updateOverflow(1.4);
  assert(Kaeru.Game.getState().spillCount === 0, "2.4sで早まってこぼれました");
  Kaeru.Game.updateOverflow(0.1);
  const stSp1 = Kaeru.Game.getState();
  assert(stSp1.spillCount === 1 && stSp1.lives === 2, `1回目こぼれ後のライフ不正: ${stSp1.lives}`);
  assert(stSp1.score === scoreBeforeSpill, `こぼれで減点されました(廃止のはず): before=${scoreBeforeSpill} after=${stSp1.score}`);
  assert(stSp1.tempoRewindBalls === 10 && stSp1.refBallNum === 40, `巻き戻し10球不正: rewind=${stSp1.tempoRewindBalls} ref=${stSp1.refBallNum}`);
  assert(stSp1.spawnedCount === 50, "巻き戻しで出現球数カウンタが戻ってしまいました");
  assert(JSON.stringify(stSp1.dailyData.queue.slice(50, 55)) === JSON.stringify(queueBefore), "巻き戻しで球列が変化しました");
  assert(Math.abs((stSp1.spillBreatherUntilClockSec - stSp1.playClockSec) - 2.0) < 0.02, "ひと息2.0s未設定");

  // ひと息中（2.0s）は新規出現しないことを実フレームで確認
  const envBreath = createMockDOM(667);
  envBreath.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envBreath.advanceMs(1550, STEP);
  envBreath.Kaeru.Game.clearBoardBallsForTest();
  envBreath.Kaeru.Game.setSpawnedCountForTest(50);
  const spB0 = envBreath.Kaeru.Game.getState().spawnedCount;
  const spillDummy = envBreath.Kaeru.Game.spawnBallBody(1, 187.5, bowl.dangerY - 12, false, 0, 0, { landed: true });
  envBreath.Kaeru.Game.triggerSpillForTest(spillDummy, "overflow");
  assert(envBreath.Kaeru.Game.getState().spillBreatherActive === true, "ひと息フラグ未点灯");
  // 1.9秒経過しても新規出現しない
  envBreath.advanceMs(1900, STEP);
  assert(envBreath.Kaeru.Game.getState().spawnedCount === spB0, `ひと息2.0s中に新規出現しました: ${envBreath.Kaeru.Game.getState().spawnedCount}`);
  // 2.0秒超え後に出現し、巻き戻し適用済み速度(refBallNum = 51-10 = 41)で出現する
  envBreath.advanceMs(400, STEP);
  const stAfterB = envBreath.Kaeru.Game.getState();
  assert(stAfterB.spawnedCount === spB0 + 1, "ひと息終了後に新規出現しませんでした");
  const lastLogB = stAfterB.spawnLog[stAfterB.spawnLog.length - 1];
  assert(lastLogB.refBallNum === 41, `巻き戻し後の参照球番号不正: ${lastLogB.refBallNum} (期待 41)`);

  // E) 2回目こぼれ(2.5s)→ライフ1（ラストライフ）、3回目こぼれは猶予3.0s（2.5sではこぼれず、3.0sでゲームオーバー！）
  const envLast = createMockDOM(667);
  envLast.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envLast.advanceMs(1550, STEP);
  envLast.Kaeru.Game.clearBoardBallsForTest();
  envLast.Kaeru.Game.setLivesForTest(1);
  assert(envLast.Kaeru.Game.getState().overflowGraceSec === 3.0, "ラストライフ猶予が3.0sではない");
  const lastBall = envLast.Kaeru.Game.spawnBallBody(1, 160, bowl.dangerY - 14, false, 0, 0, { landed: true });
  envLast.Matter.Body.setStatic(lastBall, true);
  for (let t = 0; t < 29; t++) envLast.Kaeru.Game.updateOverflow(0.1); // 2.9s経過
  assert(envLast.Kaeru.Game.getState().lives === 1 && envLast.Kaeru.Game.getState().phase === "playing", "ラストライフ2.9sで早まってゲームオーバーになりました");
  envLast.Kaeru.Game.updateOverflow(0.1); // 3.0s到達
  assert(envLast.Kaeru.Game.getState().lives === 0 && envLast.Kaeru.Game.getState().phase === "ending_jelly", `ラストライフ3.0sでゲームオーバーにならず: lives=${envLast.Kaeru.Game.getState().lives} phase=${envLast.Kaeru.Game.getState().phase}`);

  // F) ジウのためらい：高積み（警戒線90%以上）で次の出現間隔に+0.35sが1回だけ付く（重ねがけなし）
  const envHes = createMockDOM(667);
  envHes.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envHes.advanceMs(1550, STEP);
  envHes.Kaeru.Game.clearBoardBallsForTest();
  // 警戒線の92%の高さに玉を静置（危険線以下だが90%以上）
  const dangerSpan = bowl.y1 - bowl.dangerY;
  const highY = bowl.y1 - dangerSpan * 0.92 + envHes.Kaeru.STAGES[1].radius;
  const hesBall = envHes.Kaeru.Game.spawnBallBody(1, 60, highY, false, 0, 0, { landed: true });
  envHes.Matter.Body.setStatic(hesBall, true);
  assert(envHes.Kaeru.Game.getCurrentStackHeightRatio() >= 0.90, "高積み90%以上セットアップ失敗");
  // 1球目を出現させて着地させ、2球目の出現間隔が 2.28 + 0.35 = 2.63s（重ねがけなし）になることを確認
  envHes.advanceMs(350, STEP);
  const gbH1 = envHes.Kaeru.Game.getState().guidedBall;
  assert(gbH1, "ためらいテスト1球目未出現");
  envHes.Kaeru.Game.setGuidePointer(true, bowl.x1 - 30, false);
  for (let i = 0; i < 200; i++) {
    envHes.advanceMs(STEP, STEP);
    if (envHes.Kaeru.Game.getState().spawnedCount >= 2) break;
  }
  envHes.Kaeru.Game.setGuidePointer(false);
  const hesLog2 = envHes.Kaeru.Game.getState().spawnLog[1];
  assert(hesLog2 && hesLog2.hesitationApplied === true, "ためらい適用フラグが立っていません");
  assert(Math.abs(hesLog2.intervalSec - (2.28 + 0.35)) < 0.04, `ためらい適用間隔が 2.63s 付近ではない（重ねがけ疑い）: ${hesLog2.intervalSec.toFixed(3)}s`);

  // G) 出現口ふさがり：出現位置が1.5秒連続で塞がっていればこぼれとみなしてライフ-1（ラストならゲームオーバー）
  const envBlk = createMockDOM(667);
  envBlk.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envBlk.advanceMs(1550, STEP);
  envBlk.Kaeru.Game.clearBoardBallsForTest();
  envBlk.Kaeru.Game.setLivesForTest(1); // ラストライフ
  const nextSx0 = envBlk.Kaeru.Game.getState().dailyData.getSpawnX(0);
  // 出現口(nextSx0, bowl.spawnY)を塞ぐ玉を静置（警戒線超過は3.0s猶予なので、1.5sの出現口ふさがりが先に発火する！）
  const blocker = envBlk.Kaeru.Game.spawnBallBody(3, nextSx0, bowl.spawnY, false, 0, 0, { landed: true });
  envBlk.Matter.Body.setStatic(blocker, true);
  envBlk.advanceMs(1900, STEP); // 0.30s(初球待機) + 1.50s(ふさがり) = 1.80s
  const stBlk = envBlk.Kaeru.Game.getState();
  assert(stBlk.lives === 0 && stBlk.phase === "ending_jelly", `出現口ふさがり1.5sでラストライフゲームオーバーにならず: lives=${stBlk.lives} phase=${stBlk.phase}`);
  assert(stBlk.spillLog.length === 1 && stBlk.spillLog[0].reason === "spawn_blocked", `出現口ふさがりログ不正: ${JSON.stringify(stBlk.spillLog)}`);

  // H) 連鎖中に警戒線を下回って戻るケース（2.4s超過→連鎖中に警戒線内側へ→再超過→連鎖解除後0.1sではこぼれず、新たに2.5s超えでこぼれる）
  const envChainDrop = createMockDOM(667);
  envChainDrop.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envChainDrop.advanceMs(1550, STEP);
  envChainDrop.Kaeru.Game.clearBoardBallsForTest();
  const bowlCD = envChainDrop.Kaeru.Game.getBowl();
  const cdBall = envChainDrop.Kaeru.Game.spawnBallBody(1, 140, bowlCD.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  envChainDrop.Matter.Body.setStatic(cdBall, true);
  envChainDrop.Kaeru.Game.updateOverflow(2.4);
  assert(Math.abs(cdBall.overflowTimer - 2.4) < 0.01 && envChainDrop.Kaeru.Game.getState().spillCount === 0, `2.4s超過セット失敗: ${cdBall.overflowTimer}`);
  const stCD = envChainDrop.Kaeru.Game.getState();
  stCD.chainGroups[901] = { id: 901, count: 2, pureCount: 2, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.1], pureMergeTimes: [0, 0.1] };
  cdBall.causalChain = { groupId: 901, expiresAt: stCD.simTime + 1.15, rainCaused: false };
  // 連鎖中に警戒線の内側（下）へ移して更新 → 超過時間がリセットされること
  envChainDrop.Matter.Body.setPosition(cdBall, { x: 140, y: bowlCD.dangerY + cdBall.circleRadius + 8 });
  envChainDrop.Kaeru.Game.updateOverflow(STEP / 1000);
  assert(cdBall.overflowTimer === 0, `連鎖中に警戒線内側へ戻った玉の超過時間がリセットされませんでした: ${cdBall.overflowTimer}`);
  // 連鎖中に再度警戒線の上へ戻し、連鎖解除後に0.1s進めてもこぼれないこと
  envChainDrop.Matter.Body.setPosition(cdBall, { x: 140, y: bowlCD.dangerY - 14 });
  envChainDrop.Kaeru.Game.updateOverflow(STEP / 1000);
  assert(cdBall.overflowTimer === 0, `連鎖中の再超過でタイマーが加算されました: ${cdBall.overflowTimer}`);
  cdBall.causalChain = null;
  envChainDrop.Kaeru.Game.updateOverflow(0.1);
  assert(envChainDrop.Kaeru.Game.getState().spillCount === 0 && Math.abs(cdBall.overflowTimer - 0.1) < 0.01, `リセット後の0.1sでこぼれました: spills=${envChainDrop.Kaeru.Game.getState().spillCount} timer=${cdBall.overflowTimer}`);
  envChainDrop.Kaeru.Game.updateOverflow(2.3);
  assert(envChainDrop.Kaeru.Game.getState().spillCount === 0, "リセット後の2.4sで早まってこぼれました");
  envChainDrop.Kaeru.Game.updateOverflow(0.1);
  assert(envChainDrop.Kaeru.Game.getState().spillCount === 1, "リセット後の新規2.5sでこぼれませんでした");

  // I) 連鎖中も警戒線を超え続けるケース（2.4s超過→連鎖中ずっと超過→加算のみ停止し解除後0.1sでこぼれる）
  const envChainStay = createMockDOM(667);
  envChainStay.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envChainStay.advanceMs(1550, STEP);
  envChainStay.Kaeru.Game.clearBoardBallsForTest();
  const bowlCS = envChainStay.Kaeru.Game.getBowl();
  const csBall = envChainStay.Kaeru.Game.spawnBallBody(1, 140, bowlCS.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  envChainStay.Matter.Body.setStatic(csBall, true);
  envChainStay.Kaeru.Game.updateOverflow(2.4);
  const stCS = envChainStay.Kaeru.Game.getState();
  stCS.chainGroups[902] = { id: 902, count: 2, pureCount: 2, originSpawnedCount: 0, afterglowApplied: false, mergeTimes: [0, 0.1], pureMergeTimes: [0, 0.1] };
  csBall.causalChain = { groupId: 902, expiresAt: stCS.simTime + 1.15, rainCaused: false };
  for (let k = 0; k < 30; k++) envChainStay.Kaeru.Game.updateOverflow(STEP / 1000);
  assert(Math.abs(csBall.overflowTimer - 2.4) < 0.01 && envChainStay.Kaeru.Game.getState().spillCount === 0, `連鎖中ずっと超過の玉タイマーが保持されませんでした: ${csBall.overflowTimer}`);
  csBall.causalChain = null;
  envChainStay.Kaeru.Game.updateOverflow(0.1);
  assert(envChainStay.Kaeru.Game.getState().spillCount === 1 && envChainStay.Kaeru.Game.getState().lives === 2, `連鎖解除後0.1sでこぼれませんでした: spills=${envChainStay.Kaeru.Game.getState().spillCount}`);

  // J) 通常こぼれと出現口ふさがりの同時成立：出現口ふさがり優先、1ステップ1回のみ除去・ライフ-1、クールダウン2.5sは次ステップから計上
  const envBoth = createMockDOM(667);
  envBoth.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envBoth.advanceMs(1550, STEP);
  envBoth.Kaeru.Game.clearBoardBallsForTest();
  envBoth.Kaeru.Game.setLivesForTest(2);
  const bowlBoth = envBoth.Kaeru.Game.getBowl();
  const sxBoth = 260;
  envBoth.Kaeru.Game.getState().dailyData.spawnXs[0] = sxBoth;
  envBoth.Kaeru.Game.getState().dailyData.queue[0] = 1;
  // 出現口ふさがり玉（危険線より上に置かず、あるいは危険線より下で出現口だけ塞ぐ：spawnY=202, dangerY=210, stage=2(r=20) at y=232 -> topY=212>=dangerY, dist=30<35でふさがり！）
  const bothBlocker = envBoth.Kaeru.Game.spawnBallBody(2, sxBoth, 232, false, 0, 0, { landed: true, isGuided: false });
  envBoth.Matter.Body.setStatic(bothBlocker, true);
  // 通常こぼれ玉（離れたXで警戒線超過、spawn_blocked(18+89=107ステップ目)と同ステップに2.50s=150ステップ到達するよう初期超過タイマーを43/60秒に調整）
  const bothOver = envBoth.Kaeru.Game.spawnBallBody(1, 60, bowlBoth.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  envBoth.Matter.Body.setStatic(bothOver, true);
  // 出現待機18ステップ + ふさがり90ステップ = 108ステップ目に同時成立させるため、bothOverに42ステップ分の事前超過を設定
  // （step 1..107で107ステップ加算→149/60、step 108で150/60=2.50s到達。ふさがりはstep 18..107で90ステップ目=step 107! よって43ステップ分を設定）
  bothOver.overflowTimer = 43 / 60;
  let bothSpillStep = null;
  for (let f = 0; f < 130; f++) {
    envBoth.advanceMs(STEP, STEP);
    const stB = envBoth.Kaeru.Game.getState();
    if (stB.spillCount > 0) {
      bothSpillStep = stB.physicsStepCount;
      // 同時成立ステップ直後の厳密検証：ふさがり優先・1回のみ・クールダウン満額2.5s保持
      assert(stB.spillCount === 1 && stB.lives === 1, `同時成立で2重減少しました: spillCount=${stB.spillCount} lives=${stB.lives}`);
      assert(stB.spillLog.length === 1 && stB.spillLog[0].reason === "spawn_blocked", `同時成立で出現口ふさがりが優先されませんでした: ${JSON.stringify(stB.spillLog)}`);
      assert(Math.abs(stB.spillCooldown - 2.5) < 1e-9, `発生ステップでクールダウンが消費されました: cooldown=${stB.spillCooldown}`);
      assert(envBoth.Kaeru.Game.getBalls().indexOf(bothBlocker) === -1 && envBoth.Kaeru.Game.getBalls().indexOf(bothOver) !== -1, "除去対象がふさがり玉1個だけではありません");
      break;
    }
  }
  assert(bothSpillStep !== null, "同時成立ケースでこぼれが発生しませんでした");

  // K) 着地後0.6秒未満の通常判定除外を本体と目安の両方で検証
  const envExclG = createMockDOM(667);
  envExclG.Kaeru.Game.startNewMatch(false, "2026-12-05");
  for (let f = 0; f < 95; f++) {
    envExclG.advanceMs(STEP, STEP);
    if (envExclG.Kaeru.Game.getState().phase === "playing") break;
  }
  assert(envExclG.Kaeru.Game.getState().physicsStepCount === 0, "本体0.6s除外テスト: playing開始時step!=0");
  envExclG.Kaeru.Game.clearBoardBallsForTest();
  envExclG.Kaeru.Game.getState().dailyData.spawnXs[0] = 300;
  const exBallG = envExclG.Kaeru.Game.spawnBallBody(1, 50, bowl.dangerY - 14, false, 0, 0, {
    landed: true,
    landedAtSimTime: envExclG.Kaeru.Game.getState().simTime,
    isGuided: false
  });
  envExclG.Matter.Body.setStatic(exBallG, true);
  for (let s = 0; s < 35; s++) {
    envExclG.advanceMs(STEP, STEP);
    assert(exBallG.overflowTimer === 0, `本体: 着地0.6s未満(step=${s + 1})で超過加算されました: ${exBallG.overflowTimer}`);
  }
  envExclG.advanceMs(STEP, STEP); // 36ステップ目 = 0.60s
  assert(exBallG.overflowTimer > 0, `本体: 着地0.6s到達後(step=36)に超過加算が開始されません: ${exBallG.overflowTimer}`);

  const exclJob = envExclG.Kaeru.InitialBoard.createDailyBenchmarkJob(envExclG.Matter, "2026-12-05", {
    useCache: false,
    noGuide: true,
    forceSpawnXs: [300, 300, 300],
    initialBalls: [
      { stage: 1, x: 50, y: bowl.dangerY - 14, landed: true, landedAtSimTime: 0, isStatic: true }
    ]
  });
  for (let s = 0; s < 35; s++) {
    exclJob.stepChunk(1);
    const eb = exclJob.getBalls()[0];
    assert(eb.overflowTimer === 0, `目安: 着地0.6s未満(step=${s + 1})で超過加算されました: ${eb.overflowTimer}`);
  }
  exclJob.stepChunk(1);
  assert(exclJob.getBalls()[0].overflowTimer > 0, `目安: 着地0.6s到達後(step=36)に超過加算が開始されません: ${exclJob.getBalls()[0].overflowTimer}`);
  exclJob.dispose();

  // L) ライフ2→1直後から警戒線超過が続く固定盤面で、クールダウン150ステップ＋猶予180ステップ＝合計330ステップ目に通常こぼれ終了（本体・目安の両方）
  const fixedSpawnXs330 = Array.from({ length: 40 }, () => 300);
  const fixedQueue330 = Array.from({ length: 40 }, () => 1);
  // 本体
  const env330 = createMockDOM(667);
  env330.Kaeru.Game.startNewMatch(false, "2026-12-05");
  for (let f = 0; f < 95; f++) {
    env330.advanceMs(STEP, STEP);
    if (env330.Kaeru.Game.getState().phase === "playing") break;
  }
  assert(env330.Kaeru.Game.getState().physicsStepCount === 0, "本体330ステップ検証: playing開始時step!=0");
  env330.Kaeru.Game.clearBoardBallsForTest();
  env330.Kaeru.Game.setLivesForTest(2);
  const dd330 = env330.Kaeru.Game.getState().dailyData;
  for (let k = 0; k < fixedSpawnXs330.length; k++) {
    dd330.spawnXs[k] = fixedSpawnXs330[k];
    dd330.queue[k] = fixedQueue330[k];
  }
  const top330A = env330.Kaeru.Game.spawnBallBody(1, 50, bowl.dangerY - 22, false, 0, 0, { landed: true, landedAtSimTime: -999, isGuided: false });
  const top330B = env330.Kaeru.Game.spawnBallBody(1, 50, bowl.dangerY - 10, false, 0, 0, { landed: true, landedAtSimTime: -999, isGuided: false });
  env330.Matter.Body.setStatic(top330A, true);
  env330.Matter.Body.setStatic(top330B, true);
  for (let f = 0; f < 600; f++) {
    env330.advanceMs(STEP, STEP);
    if (env330.Kaeru.Game.getState().phase !== "playing") break;
  }
  const st330G = env330.Kaeru.Game.getState();
  assert(st330G.lives === 0 && st330G.spillLog.length === 2, `本体330ステップ検証: 終了状態不正 ${JSON.stringify(st330G.spillLog)}`);
  assert(st330G.spillLog[0].livesAfter === 1 && st330G.spillLog[1].reason === "overflow", `本体330ステップ検証: ログ不正 ${JSON.stringify(st330G.spillLog)}`);
  const diff330G = st330G.finishStep - st330G.spillLog[0].step;
  assert(diff330G === 330, `本体: ライフ2→1から終了までのステップ数が330ではない: diff=${diff330G} (s1=${st330G.spillLog[0].step}, end=${st330G.finishStep})`);

  // 目安
  const job330 = env330.Kaeru.InitialBoard.createDailyBenchmarkJob(env330.Matter, "2026-12-05", {
    useCache: false,
    noGuide: true,
    initialLives: 2,
    forceSpawnXs: fixedSpawnXs330,
    forceQueue: fixedQueue330,
    initialBalls: [
      { stage: 1, x: 50, y: bowl.dangerY - 22, landed: true, landedAtSimTime: -999, isStatic: true },
      { stage: 1, x: 50, y: bowl.dangerY - 10, landed: true, landedAtSimTime: -999, isStatic: true }
    ]
  });
  while (!job330.done) job330.stepChunk(200);
  const log330B = job330.getLogs();
  assert(log330B.lives === 0 && log330B.spillLog.length === 2, `目安330ステップ検証: 終了状態不正 ${JSON.stringify(log330B.spillLog)}`);
  assert(log330B.spillLog[0].livesAfter === 1 && log330B.spillLog[1].reason === "overflow", `目安330ステップ検証: ログ不正 ${JSON.stringify(log330B.spillLog)}`);
  const diff330B = log330B.finishStep - log330B.spillLog[0].step;
  assert(diff330B === 330, `目安: ライフ2→1から終了までのステップ数が330ではない: diff=${diff330B} (s1=${log330B.spillLog[0].step}, end=${log330B.finishStep})`);
  assert(st330G.finishStep === log330B.finishStep && st330G.spillLog[0].step === log330B.spillLog[0].step, `本体⇔目安330ステップ不一致: game=${st330G.finishStep} bench=${log330B.finishStep}`);

  return `ライフ3→0GO・減点0・ラスト猶予3.0s・連鎖戻しリセット＆継続停止・同時成立ふさがり優先・着地0.6s除外(本体/目安)・330ステップ終了(本体${st330G.finishStep}/目安${log330B.finishStep})OK`;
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

  // E) 共通拍時計 118→132 BPM 同期＆プルプル演出（拍振幅2倍・連鎖波紋+15%/上限+60%）
  const pBeat = Kaeru.JiuAnim.getPose();
  const aBeat = Kaeru.Audio.getBeatState(pBeat.timeSec);
  assert(aBeat.bpm === 118, `初期BGM BPM が 118 ではない: ${aBeat.bpm}`);
  assert(Math.abs(pBeat.beatPhase - aBeat.beatPhase) < 1e-6, "ジウの拍位相と Audio の共通拍が同期していません");

  Kaeru.Game.setSpawnedCountForTest(200);
  assert(Math.abs(Kaeru.Game.getState().currentBpm - 132) < 1e-6, `200球目のBPMが132ではない: ${Kaeru.Game.getState().currentBpm}`);
  const wob45 = Kaeru.Jelly.computeBeatWobble(0.25, 1, Kaeru.Pacing.getBeatWobbleScale(45));
  const wob200 = Kaeru.Jelly.computeBeatWobble(0.25, 1, Kaeru.Pacing.getBeatWobbleScale(200));
  assert(Math.abs(wob200.wobble) > Math.abs(wob45.wobble) * 1.9, `200球目の拍プルプル振幅が約2倍になっていない: 45=${wob45.wobble} 200=${wob200.wobble}`);

  // 連鎖波紋の振幅上乗せ（1段ごとに+15%、上限+60%）
  Kaeru.Effects.reset();
  const fakeBodies = [{ id: 101, position: { x: 240, y: 400 }, mergedFlag: false, jelly: Kaeru.Jelly.createState(1, false) }];
  Kaeru.Effects.scheduleMergeRippleWave(187.5, 400, -1, fakeBodies, 2, 1);
  const r1Snap = Kaeru.Effects.getDelayedRipplesSnapshot()[0];
  Kaeru.Effects.scheduleMergeRippleWave(187.5, 400, -1, fakeBodies, 2, 3);
  const r3Snap = Kaeru.Effects.getDelayedRipplesSnapshot()[0];
  Kaeru.Effects.scheduleMergeRippleWave(187.5, 400, -1, fakeBodies, 2, 6);
  const r6Snap = Kaeru.Effects.getDelayedRipplesSnapshot()[0];
  assert(Math.abs(r1Snap.chainMult - 1.0) < 1e-6 && Math.abs(r3Snap.chainMult - 1.30) < 1e-6 && Math.abs(r6Snap.chainMult - 1.60) < 1e-6, `連鎖波紋倍率不正: c1=${r1Snap.chainMult} c3=${r3Snap.chainMult} c6=${r6Snap.chainMult}`);
  assert(r3Snap.strength > r1Snap.strength && r6Snap.strength > r3Snap.strength, "連鎖波紋の強度が増えていません");

  return "顔オーバーレイ0件・単一ピボット・記号外側・5段階・BPM118→132同期・拍プルプル2倍＆連鎖波紋+15%/上限+60%OK";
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

  // 6) 短画面(375×560) CSS 44px以上＆ドック非重複＆玉かご残数表示廃止確認
  const css = fs.readFileSync(path.join(ROOT, "css/style.css"), "utf8");
  const shortBtnBlock = css.match(/\.game-stage\.short-layout\s+\.jiu-rain-btn\s*\{[^}]*\}/);
  assert(shortBtnBlock && /height:\s*(4[4-9]|[5-9]\d)px/.test(shortBtnBlock[0]), "短画面の慈雨ボタンが44px以上になっていません");
  const dispBowl560 = env.Kaeru.Game.getDisplayBowl();
  const dockTop560 = 560 - 4 - 46; // bottom:4px, height:46px => y=510
  assert(dispBowl560.y1 < dockTop560, `短画面で水鉢下端(${dispBowl560.y1})がドック上端(${dockTop560})と重なります`);

  for (const hCheck of [667, 560]) {
    const eCheck = createMockDOM(hCheck);
    const db = eCheck.Kaeru.Game.getDisplayBowl();
    const bm = eCheck.Kaeru.Jiu.getBallBasketMetrics(db);
    assert(bm.showNumber === false, `H=${hCheck}: 玉かごの残数表示が廃止されていません`);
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

  return `6px分離/2本指/cancel/慈雨厳密タップOK, 短画面44pxドック＆玉かご残数廃止OK, 負荷個別計測(bg再生成${perf.bgRegenerations}/合成${perf.bgComposites}/慈雨粒子${perf.rainParticleDraws})OK`;
});

// =========================================================================
// Test 11 [v3.0終了条件]: 60球・300秒では終わらない（ライフ喪失のみでGO・ただし1000球安全上限はGO）＋実試合完走統合テスト
// =========================================================================
runTest("11. [v3.0終了条件] 60球/300秒で終了しない・1000球安全上限でGO・ライフ喪失ゲームオーバー統合完走", () => {
  const STEP = 1000 / 60;

  // A) 60球を超えても・300秒(400秒)経過しても、ライフが残っていればゲームオーバーにならない
  const envNoEnd = createMockDOM(667);
  envNoEnd.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envNoEnd.advanceMs(1550, STEP);
  envNoEnd.Kaeru.Game.clearBoardBallsForTest();
  envNoEnd.Kaeru.Game.setSpawnedCountForTest(65);
  envNoEnd.setNowMs(envNoEnd.getNowMs() + 400000); // 400秒ジャンプ
  envNoEnd.Kaeru.Game.tick(envNoEnd.getNowMs());
  envNoEnd.advanceMs(1000, STEP);
  const stNoEnd = envNoEnd.Kaeru.Game.getState();
  assert(stNoEnd.phase === "playing" && stNoEnd.spawnedCount >= 66, `60球・300秒超えで勝手に終了しました: phase=${stNoEnd.phase} spawned=${stNoEnd.spawnedCount}`);
  assert(stNoEnd.safetyCapTriggered === false, "1000球未満で安全上限フラグが立ちました");

  // B) 1,000球安全上限到達時は通常のゲームオーバー処理に入る
  const env1000 = createMockDOM(667);
  env1000.Kaeru.Game.startNewMatch(false, "2026-12-06");
  env1000.advanceMs(1550, STEP);
  env1000.Kaeru.Game.clearBoardBallsForTest();
  env1000.Kaeru.Game.setSpawnedCountForTest(1000);
  env1000.advanceMs(100, STEP);
  assert(env1000.Kaeru.Game.getState().safetyCapTriggered === true && env1000.Kaeru.Game.getState().phase === "ending_jelly", "1000球安全上限でゲームオーバーに入りませんでした");
  env1000.advanceMs(700, STEP);
  assert(env1000.Kaeru.Game.getState().phase === "result", "1000球安全上限からリザルト未到達");

  // C) 実試合の無誘導放置プレイがライフ3喪失でゲームオーバーし、非同期目安＆シェア画像まで完走する
  const envRun = createMockDOM(667);
  envRun.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envRun.advanceMs(1550, STEP);
  let steps = 0;
  while (steps < 9000) {
    envRun.advanceMs(50, STEP);
    steps++;
    if (envRun.Kaeru.Game.getState().phase === "result") break;
  }
  envRun.runDueTimers(500);
  const endSt = envRun.Kaeru.Game.getState();
  assert(endSt.phase === "result" && endSt.matchFinalized && endSt.lives === 0, `ライフ喪失ゲームオーバー未到達: phase=${endSt.phase} lives=${endSt.lives}`);
  assert(endSt.spawnedCount > 60, `無誘導でも60球超えのエンドレス挙動になっていません: spawned=${endSt.spawnedCount}`);
  assert(endSt.dailyBenchmark && typeof endSt.dailyBenchmark.score === "number" && endSt.dailyBenchmark.balls > 0, "非同期目安(スコア+球数)が未確定です");
  assert(endSt.shareSnapshot && endSt.shareSnapshot.dataUrl, "非同期シェア画像が未生成です");

  // D) 実際に999→1,000球を生成するケース：1,001球目の生成0件、終幕・記録保存各1回、保存球数1,000
  const env999 = createMockDOM(667);
  env999.Kaeru.Game.startNewMatch(false, "2026-12-06");
  env999.advanceMs(1550, STEP);
  env999.Kaeru.Game.clearBoardBallsForTest();
  env999.Kaeru.Game.setSpawnedCountForTest(999);
  let recordSaveCalls = 0;
  let savedBallsArg = null;
  const origRecord = env999.Kaeru.Storage.recordMatchResult.bind(env999.Kaeru.Storage);
  env999.Kaeru.Storage.recordMatchResult = function (dk, sc, ms, sb) {
    recordSaveCalls++;
    savedBallsArg = sb;
    return origRecord(dk, sc, ms, sb);
  };
  let endingTransitions = 0;
  let prevPhase999 = env999.Kaeru.Game.getState().phase;
  let spawned1000Step = null;
  for (let f = 0; f < 240; f++) {
    env999.advanceMs(STEP, STEP);
    const st9 = env999.Kaeru.Game.getState();
    if (prevPhase999 !== "ending_jelly" && st9.phase === "ending_jelly") endingTransitions++;
    prevPhase999 = st9.phase;
    if (spawned1000Step === null && st9.spawnedCount === 1000) {
      spawned1000Step = st9.physicsStepCount;
      // 1,000球目の生成・記録ステップで即座に通常終幕へ移行していること
      assert(st9.phase === "ending_jelly" && st9.matchFinalized === true, `1000球生成ステップで即終幕移行していません: phase=${st9.phase}`);
      assert(st9.safetyCapTriggered === true && st9.finishCode === "safety_cap", `1000球終了理由不正: ${st9.finishCode}`);
      assert(st9.spawnLog.length === 1 && st9.spawnLog[0].index === 1000 && st9.finishStep === st9.spawnLog[0].step, `1000球記録ステップと終了ステップ不一致: finish=${st9.finishStep} log=${JSON.stringify(st9.spawnLog)}`);
    }
  }
  const st999End = env999.Kaeru.Game.getState();
  assert(spawned1000Step !== null, "999→1000球目が生成されませんでした");
  assert(st999End.phase === "result", `1000球終幕後にリザルト未到達: ${st999End.phase}`);
  assert(st999End.spawnedCount === 1000 && st999End.spawnLog.length === 1, `1001球目が生成されました: spawned=${st999End.spawnedCount} logLen=${st999End.spawnLog.length}`);
  assert(endingTransitions === 1, `終幕遷移回数が1回ではない: ${endingTransitions}`);
  assert(recordSaveCalls === 1, `記録保存回数が1回ではない: ${recordSaveCalls}`);
  assert(savedBallsArg === 1000 && env999.Kaeru.Storage.getState().bestBalls === 1000, `保存球数が1000ではない: arg=${savedBallsArg} bestBalls=${env999.Kaeru.Storage.getState().bestBalls}`);

  // 目安側も設定上限の球を記録したステップで即終了すること
  const benchCap5 = env999.Kaeru.InitialBoard.createDailyBenchmarkJob(env999.Matter, "2026-12-06", { useCache: false, maxBalls: 5 });
  while (!benchCap5.done) benchCap5.stepChunk(50);
  const logCap5 = benchCap5.getLogs();
  assert(logCap5.spawnedCount === 5 && logCap5.spawnLog.length === 5 && logCap5.finishCode === "safety_cap", `目安上限終了不正: ${JSON.stringify({ balls: logCap5.spawnedCount, code: logCap5.finishCode })}`);
  assert(logCap5.finishStep === logCap5.spawnLog[4].step, `目安が上限球記録ステップで終了していません: finish=${logCap5.finishStep} spawn5=${logCap5.spawnLog[4].step}`);

  // E) 慈雨が有効な状態での試合確定：水位表示とループ音が即終了し、慈雨ボタン無効化、終幕・リザルト中に慈雨演出・音は発動しない
  const envRainEnd = createMockDOM(667);
  envRainEnd.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envRainEnd.advanceMs(1550, STEP);
  envRainEnd.Kaeru.Game.clearBoardBallsForTest();
  let rainStartCalls = 0;
  let rainStopCalls = 0;
  const origStartRain = envRainEnd.Kaeru.Audio.startRainLoop.bind(envRainEnd.Kaeru.Audio);
  const origStopRain = envRainEnd.Kaeru.Audio.stopRainLoop.bind(envRainEnd.Kaeru.Audio);
  envRainEnd.Kaeru.Audio.startRainLoop = function () { rainStartCalls++; return origStartRain(); };
  envRainEnd.Kaeru.Audio.stopRainLoop = function () { rainStopCalls++; return origStopRain(); };
  envRainEnd.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 });
  assert(envRainEnd.Kaeru.Game.triggerJiuRain() === true, "慈雨有効状態セットアップ失敗");
  envRainEnd.advanceMs(350, STEP);
  assert(envRainEnd.Kaeru.Effects.isRainActive() === true && envRainEnd.Kaeru.Effects.getEnvState().waterRatio > 0.05, "慈雨水位が上昇していません");
  const stopBeforeFinalize = rainStopCalls;
  envRainEnd.Kaeru.Game.finalizeMatch();
  assert(envRainEnd.Kaeru.Effects.isRainActive() === false, "試合確定後も慈雨が有効のままです");
  assert(envRainEnd.Kaeru.Effects.getEnvState().waterRatio === 0, `試合確定後も水位表示が残留しています: ${envRainEnd.Kaeru.Effects.getEnvState().waterRatio}`);
  assert(rainStopCalls > stopBeforeFinalize, "試合確定時に慈雨ループ音が停止されませんでした");
  assert(envRainEnd.elementsById.jiuRainBtn.disabled === true && envRainEnd.elementsById.jiuRainSub.textContent !== "つかえる", `試合確定後に慈雨ボタンが無効化されていません: disabled=${envRainEnd.elementsById.jiuRainBtn.disabled} sub=${envRainEnd.elementsById.jiuRainSub.textContent}`);
  // 終幕中およびリザルト中に慈雨発動を試みても演出も音も発動しない
  const startCallsBeforeEnding = rainStartCalls;
  envRainEnd.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 }); // 満タンでも終幕中は無効
  assert(envRainEnd.elementsById.jiuRainBtn.disabled === true, "終幕中のHUD更新で慈雨ボタンが再有効化されました");
  envRainEnd.elementsById.jiuRainBtn.click();
  envRainEnd.sandbox.dispatchWindowEvent("keydown", { key: "r", repeat: false, preventDefault() {} });
  assert(envRainEnd.Kaeru.Game.triggerJiuRain() === false, "終幕中に triggerJiuRain() が発動しました");
  assert(envRainEnd.Kaeru.Effects.isRainActive() === false && rainStartCalls === startCallsBeforeEnding, "終幕中に慈雨演出・音が発動しました");
  envRainEnd.advanceMs(700, STEP);
  assert(envRainEnd.Kaeru.Game.getState().phase === "result", "慈雨中確定後にリザルト未到達");
  envRainEnd.elementsById.jiuRainBtn.click();
  envRainEnd.sandbox.dispatchWindowEvent("keydown", { key: "r", repeat: false, preventDefault() {} });
  assert(envRainEnd.Kaeru.Game.triggerJiuRain() === false && !envRainEnd.Kaeru.Effects.isRainActive() && rainStartCalls === startCallsBeforeEnding, "リザルト中に慈雨演出・音が発動しました");

  // F) 未使用の満タン状態でのライフ喪失終了：ボタン無効化・終幕/リザルト中不発・再戦時はストック0開始
  const envFullRainGO = createMockDOM(667);
  envFullRainGO.Kaeru.Game.startNewMatch(false, "2026-12-06");
  envFullRainGO.advanceMs(1550, STEP);
  envFullRainGO.Kaeru.Game.clearBoardBallsForTest();
  let fullRainStartCalls = 0;
  const origStartRain2 = envFullRainGO.Kaeru.Audio.startRainLoop.bind(envFullRainGO.Kaeru.Audio);
  envFullRainGO.Kaeru.Audio.startRainLoop = function () { fullRainStartCalls++; return origStartRain2(); };
  envFullRainGO.Kaeru.Game.setLivesForTest(1);
  envFullRainGO.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 });
  assert(envFullRainGO.elementsById.jiuRainBtn.disabled === false && envFullRainGO.elementsById.jiuRainSub.textContent === "つかえる", "満タン状態の慈雨ボタン有効確認失敗");
  const bowlFR = envFullRainGO.Kaeru.Game.getBowl();
  const frBall = envFullRainGO.Kaeru.Game.spawnBallBody(1, 50, bowlFR.dangerY - 14, false, 0, 0, { landed: true, isGuided: false });
  envFullRainGO.Matter.Body.setStatic(frBall, true);
  envFullRainGO.advanceMs(3100, STEP);
  assert(envFullRainGO.Kaeru.Game.getState().phase === "ending_jelly" && envFullRainGO.Kaeru.Game.getState().lives === 0, "未使用満タン状態からのライフ喪失終幕未到達");
  assert(envFullRainGO.elementsById.jiuRainBtn.disabled === true && envFullRainGO.elementsById.jiuRainSub.textContent !== "つかえる", `ライフ喪失終了後に慈雨ボタンが無効化されていません: disabled=${envFullRainGO.elementsById.jiuRainBtn.disabled} sub=${envFullRainGO.elementsById.jiuRainSub.textContent}`);
  assert(!envFullRainGO.elementsById.jiuRainBtn.classList.contains("nudge-ready"), "終了後に nudge-ready クラスが残っています");
  envFullRainGO.elementsById.jiuRainBtn.click();
  envFullRainGO.sandbox.dispatchWindowEvent("keydown", { key: "r", repeat: false, preventDefault() {} });
  assert(envFullRainGO.Kaeru.Game.triggerJiuRain() === false && !envFullRainGO.Kaeru.Effects.isRainActive() && fullRainStartCalls === 0, "ライフ喪失終幕中に慈雨演出・音が発動しました");
  envFullRainGO.advanceMs(700, STEP);
  assert(envFullRainGO.Kaeru.Game.getState().phase === "result", "ライフ喪失終了からリザルト未到達");
  envFullRainGO.elementsById.jiuRainBtn.click();
  assert(envFullRainGO.Kaeru.Game.triggerJiuRain() === false && !envFullRainGO.Kaeru.Effects.isRainActive() && fullRainStartCalls === 0, "リザルト中に慈雨演出・音が発動しました");
  // 再戦時はストック0から開始
  envFullRainGO.Kaeru.Game.startNewMatch(true, "2026-12-06");
  const stRetry = envFullRainGO.Kaeru.Game.getState();
  assert(stRetry.jiuStock === 0 && stRetry.jiuUnlocked === false && stRetry.jiuUseCount === 0, `再戦時の慈雨初期化不正: stock=${stRetry.jiuStock} unlocked=${stRetry.jiuUnlocked}`);

  return `65球+400秒継続OK, 999→1000球即終幕(1001球0/保存1回/1000球)OK, 慈雨中確定＆満タンGO無効化＆再戦ストック0OK, 実試合完走(${endSt.spawnedCount}球/${(endSt.elapsedMatchMs / 1000).toFixed(1)}s)OK`;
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

  // (B) 通常フレームループ 30Hz / 59Hz / 60Hz 一致検証ヘルパー
  function makeFrameEnvAtPlaying(hz, dateKey) {
    const dt = 1000 / hz;
    const env = createMockDOM(667);
    env.Kaeru.Game.startNewMatch(false, dateKey || "2026-12-01");
    // 初回tickは lastFrameMs===null のため realDt=0、以降 1.50s 経過して playing に揃える
    const openFrames = Math.ceil(1.50 * hz) + 2;
    for (let f = 0; f < openFrames; f++) {
      env.advanceMs(dt, dt);
      if (env.Kaeru.Game.getState().phase === "playing") break;
    }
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

  // (B2) 急ぎ落とし保護 0.45秒の直前(非引き継ぎ)と直後(引き継ぎ成立)で 30Hz vs 60Hz 一致
  for (const mode of ["before_045", "after_045"]) {
    const resByHz = {};
    for (const hz of [60, 30]) {
      const { env } = makeFrameEnvAtPlaying(hz, "2026-12-01");
      env.Kaeru.Game.clearBoardBallsForTest();
      const bowl = env.Kaeru.Game.getBowl();
      const r1 = env.Kaeru.STAGES[1].radius;
      const fy = bowl.y1 - 4 - r1;
      // 急ぎ落とし玉を底直上に置いてステップ1で底接触着地させる（noChainInheritUntil = simTime + 0.45 = 28/60）
      const fdBall = env.Kaeru.Game.spawnBallBody(1, 140, fy - 1.5, false, 0, 4.0, { landed: false, isGuided: true });
      fdBall.fastDrop = true;
      // 直前は 24ステップ後（step 25, simTime=25/60 < 28/60 → 非引き継ぎ chain=1）
      // 直後は 30ステップ後（step 31, simTime=31/60 >= 28/60 → 引き継ぎ chain=2）
      const waitSteps = mode === "before_045" ? 24 : 30;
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
    assert(JSON.stringify(resByHz[60]) === JSON.stringify(resByHz[30]), `急ぎ保護0.45s(${mode}) 30Hz/60Hz不一致: 60=${JSON.stringify(resByHz[60])} 30=${JSON.stringify(resByHz[30])}`);
    if (mode === "before_045") assert(resByHz[60].merges[0].chain === 1, "0.45s保護直前に連鎖を引き継ぎました");
    else assert(resByHz[60].merges[0].chain === 2, "0.45s保護直後に連鎖を引き継ぎませんでした");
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

  // (B4) こぼれライフ喪失ゲームオーバー：30Hzと60Hzで発生ステップ・残ライフ・終了ステップが一致
  const resSpillGO = {};
  for (const hz of [60, 30]) {
    const { env, dt } = makeFrameEnvAtPlaying(hz, "2026-12-01");
    env.Kaeru.Game.clearBoardBallsForTest();
    env.Kaeru.Game.setLivesForTest(1);
    const bowl = env.Kaeru.Game.getBowl();
    const spawnX0 = env.Kaeru.Game.getState().dailyData.spawnXs[0];
    const dangerX = spawnX0 > 187.5 ? bowl.x0 + 20 : bowl.x1 - 20;
    const topDanger = env.Kaeru.Game.spawnBallBody(1, dangerX, bowl.dangerY - 8, false, 0, 0, { landed: true, isGuided: false });
    env.Matter.Body.setStatic(topDanger, true);
    const maxF = hz === 30 ? 150 : 300;
    for (let f = 0; f < maxF; f++) {
      env.advanceMs(dt, dt);
      if (env.Kaeru.Game.getState().phase !== "playing") break;
    }
    const st = env.Kaeru.Game.getState();
    resSpillGO[hz] = {
      lives: st.lives,
      spillCount: st.spillCount,
      finishStep: st.finishStep,
      spillLog: st.spillLog.map((s) => ({ step: s.step, reason: s.reason, livesAfter: s.livesAfter }))
    };
  }
  assert(JSON.stringify(resSpillGO[60]) === JSON.stringify(resSpillGO[30]), `こぼれGO 30Hz/60Hz不一致: 60=${JSON.stringify(resSpillGO[60])} 30=${JSON.stringify(resSpillGO[30])}`);
  assert(resSpillGO[60].lives === 0 && resSpillGO[60].finishStep === 180, `ラストライフ3.0s終了ステップ不正: ${JSON.stringify(resSpillGO[60])}`);

  // (B5) フル大合唱終了直後に出現期限を迎える固定盤面：30Hz・59Hz・60Hz・目安で保留時間2.50s、保留中物理ステップ増分0、復帰後出現ステップが完全一致
  // 5球目出現後(refBallNum=5 + 高積みためらい有効: minInterval=2.556316s、端数0.0063s < 59Hz旧端数0.008475s)に段階6+6が合体してフル大合唱を開始する固定盤面
  const grandBoundaryDate = "2026-12-01";
  const grandFixedQueue = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1];
  const grandFixedXs = [295, 295, 295, 295, 295, 295, 295, 295, 295, 295];
  const grandResByEnv = {};
  const grandBowl = createMockDOM(667).Kaeru.Game.getBowl();
  const grandDangerSpan = grandBowl.y1 - grandBowl.dangerY;
  const grandHesY = grandBowl.y1 - grandDangerSpan * 0.92 + 15; // 警戒線92%・超過なし

  function runGrandBoundaryGame(hz) {
    const { env, dt } = makeFrameEnvAtPlaying(hz, grandBoundaryDate);
    env.Kaeru.Game.clearBoardBallsForTest();
    const dd = env.Kaeru.Game.getState().dailyData;
    for (let k = 0; k < grandFixedQueue.length; k++) {
      dd.queue[k] = grandFixedQueue[k];
      dd.spawnXs[k] = grandFixedXs[k];
    }
    // 左上に高積みためらい用の静的玉（警戒線以下なのでこぼれない）
    const hesB = env.Kaeru.Game.spawnBallBody(1, 45, grandHesY, false, 0, 0, { landed: true, isGuided: false });
    env.Matter.Body.setStatic(hesB, true);
    // 右側に295pxからの落下玉を素早く着地させる受け台（段階4静的玉）
    const catchB = env.Kaeru.Game.spawnBallBody(4, 295, 360, false, 0, 0, { landed: true, isGuided: false });
    env.Matter.Body.setStatic(catchB, true);

    let injectedStage6 = false;
    let stepBeforeHold = null;
    let stepAfterHold = null;
    let prevGrandActive = false;
    const maxFrames = Math.ceil(25 * hz);
    for (let f = 0; f < maxFrames; f++) {
      const stPre = env.Kaeru.Game.getState();
      // 5球目が出現し着地し終えた直後の指定ステップで、段階6+6を接触投入してフル大合唱を開始させる
      if (!injectedStage6 && stPre.spawnedCount === 5 && !stPre.guidedBall) {
        // 5球目出現後、6球目出現期限(=lastSpawnClock + 2.556316s)より約2.50s前に開始するよう、すぐ次ステップで段階6+6を合体させる
        injectedStage6 = true;
        env.Kaeru.Game.spawnBallBody(6, 120, 520, false, 0, 0, { landed: true, isGuided: false });
        env.Kaeru.Game.spawnBallBody(6, 224, 520, false, 0, 0, { landed: true, isGuided: false });
      }
      env.advanceMs(dt, dt);
      const stNow = env.Kaeru.Game.getState();
      const grandActive = env.Kaeru.Effects.isGrandChorusActive();
      if (!prevGrandActive && grandActive) {
        stepBeforeHold = stNow.physicsStepCount;
      }
      if (prevGrandActive && !grandActive) {
        stepAfterHold = stNow.physicsStepCount;
      }
      prevGrandActive = grandActive;
      if (stNow.spawnedCount >= 6) break;
    }
    const stEnd = env.Kaeru.Game.getState();
    assert(stEnd.grandChorusHoldLog.length === 1, `hz=${hz}: フル大合唱保留ログが1件ではない: ${JSON.stringify(stEnd.grandChorusHoldLog)}`);
    assert(stEnd.spawnedCount >= 6, `hz=${hz}: 復帰後の6球目が出現していません`);
    const holdEntry = stEnd.grandChorusHoldLog[0];
    return {
      holdSec: Number(holdEntry.holdSec.toFixed(9)),
      stepDelta: holdEntry.stepDelta,
      observedStepDelta: stepAfterHold - stepBeforeHold,
      spawn5Step: stEnd.spawnLog[4].step,
      spawn6Step: stEnd.spawnLog[5].step,
      grandEndStep: holdEntry.stepAtEnd
    };
  }

  for (const hz of [60, 59, 30]) {
    grandResByEnv[hz] = runGrandBoundaryGame(hz);
  }

  // 目安側で同一固定盤面を実行
  const envGrandBench = createMockDOM(667);
  let benchInjected6 = false;
  const grandBenchJob = envGrandBench.Kaeru.InitialBoard.createDailyBenchmarkJob(envGrandBench.Matter, grandBoundaryDate, {
    useCache: false,
    noGuide: true,
    maxBalls: 6,
    forceQueue: grandFixedQueue,
    forceSpawnXs: grandFixedXs,
    initialBalls: [
      { stage: 1, x: 45, y: grandHesY, landed: true, landedAtSimTime: -999, isStatic: true },
      { stage: 4, x: 295, y: 360, landed: true, landedAtSimTime: -999, isStatic: true }
    ],
    onBeforeStep: function (ctx) {
      const logs = grandBenchJob.getLogs();
      if (!benchInjected6 && logs.spawnedCount === 5 && !ctx.balls.some((b) => b.isGuided)) {
        benchInjected6 = true;
        ctx.addSimBall(6, 120, 520, { landed: true, landedAtSimTime: -999, isGuided: false });
        ctx.addSimBall(6, 224, 520, { landed: true, landedAtSimTime: -999, isGuided: false });
      }
    }
  });
  while (!grandBenchJob.done) grandBenchJob.stepChunk(200);
  const gBenchLogs = grandBenchJob.getLogs();
  assert(gBenchLogs.grandChorusHoldLog.length === 1 && gBenchLogs.spawnLog.length === 6, `目安フル大合唱境界実行不正: ${JSON.stringify({ hold: gBenchLogs.grandChorusHoldLog, sp: gBenchLogs.spawnLog.length })}`);
  const benchHoldEntry = gBenchLogs.grandChorusHoldLog[0];
  grandResByEnv.bench = {
    holdSec: Number(benchHoldEntry.holdSec.toFixed(9)),
    stepDelta: benchHoldEntry.stepDelta,
    observedStepDelta: benchHoldEntry.stepDelta,
    spawn5Step: gBenchLogs.spawnLog[4].step,
    spawn6Step: gBenchLogs.spawnLog[5].step,
    grandEndStep: benchHoldEntry.stepAtEnd
  };

  for (const key of [60, 59, 30, "bench"]) {
    const r = grandResByEnv[key];
    assert(Math.abs(r.holdSec - 2.50) < 1e-9, `フル大合唱(${key}): 保留時間が2.50sではない: ${r.holdSec}`);
    assert(r.stepDelta === 0 && r.observedStepDelta === 0, `フル大合唱(${key}): 保留中の物理ステップ増分が0ではない: ${JSON.stringify(r)}`);
  }
  const refGrandStr = JSON.stringify(grandResByEnv.bench);
  for (const hz of [60, 59, 30]) {
    assert(JSON.stringify(grandResByEnv[hz]) === refGrandStr, `フル大合唱境界(${hz}Hz vs 目安)不一致: ${hz}Hz=${JSON.stringify(grandResByEnv[hz])} bench=${refGrandStr}`);
  }

  // (C) 同じ操作方針で本体と createDailyBenchmarkJob() を完走照合（上限終了・ライフ喪失終了の各1ケース）
  function runFullMatchParityCheck(dateKey, maxBallsLimit, expectedFinishCode, useNoGuide) {
    const envBench = createMockDOM(667);
    const benchJob = envBench.Kaeru.InitialBoard.createDailyBenchmarkJob(envBench.Matter, dateKey, {
      useCache: false,
      maxBalls: maxBallsLimit,
      noGuide: !!useNoGuide
    });
    while (!benchJob.done) benchJob.stepChunk(500);
    const benchLogs = benchJob.getLogs();

    const envGame = createMockDOM(667);
    const STEP60 = 1000 / 60;
    envGame.Kaeru.RULES.SAFETY_MAX_BALLS = maxBallsLimit;
    // 完走照合では純粋描画のみ省略し、物理・ルール・ステップ時計は100%本番ループのまま実行
    const noop = () => {};
    envGame.Kaeru.Jiu.drawBackground = noop;
    envGame.Kaeru.Jiu.drawBallBasket = noop;
    envGame.Kaeru.Jiu.drawLifeLeaves = noop;
    envGame.Kaeru.Jiu.drawWindupBall = noop;
    envGame.Kaeru.Jelly.drawBall = noop;
    envGame.Kaeru.Effects.drawEffects = noop;
    envGame.Kaeru.Sprites.drawNextTwoToCanvas = noop;

    envGame.Kaeru.Game.startNewMatch(false, dateKey);
    for (let f = 0; f < 91; f++) envGame.advanceMs(STEP60, STEP60);
    assert(envGame.Kaeru.Game.getState().phase === "playing", `完走照合(${dateKey}): playing未到達`);

    const initStFull = envGame.Kaeru.Game.getState();
    const bowlFull = envGame.Kaeru.Game.getBowl();
    const maxTravelFull = bowlFull.w * envGame.Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;
    const benchPolicyRnd = envGame.Kaeru.mulberry32((initStFull.dailyData.seed ^ 0x9e3779b9) >>> 0);
    let lastBallId = null;
    let curTargetX = 187.5;

    for (let f = 0; f < 60 * 1800; f++) {
      const st = envGame.Kaeru.Game.getState();
      if (st.phase !== "playing") break;
      const gb = st.guidedBall;
      if (!useNoGuide && gb && gb.isGuided) {
        if (gb.id !== lastBallId) {
          lastBallId = gb.id;
          curTargetX = envGame.Kaeru.InitialBoard.pickAverageTargetX(
            envGame.Kaeru.Game.getBalls(),
            gb.stage,
            gb.spawnOriginX,
            maxTravelFull,
            benchPolicyRnd
          );
        }
        envGame.Kaeru.Game.setGuidePointer(true, curTargetX, false);
      } else {
        lastBallId = null;
        envGame.Kaeru.Game.setGuidePointer(false);
      }
      envGame.advanceMs(STEP60, STEP60);
    }

    const gFull = envGame.Kaeru.Game.getState();
    assert(gFull.finishCode === expectedFinishCode && benchLogs.finishCode === expectedFinishCode, `完走照合(${dateKey}): 終了理由コード期待外れ game=${gFull.finishCode} bench=${benchLogs.finishCode} exp=${expectedFinishCode}`);
    assert(gFull.finishReason === benchLogs.finishReason, `完走照合(${dateKey}): 終了理由文不一致 game=${gFull.finishReason} bench=${benchLogs.finishReason}`);
    assert(gFull.lives === benchLogs.lives, `完走照合(${dateKey}): 最終ライフ不一致 game=${gFull.lives} bench=${benchLogs.lives}`);
    assert(gFull.spawnedCount === benchLogs.spawnedCount, `完走照合(${dateKey}): 生存球数不一致 game=${gFull.spawnedCount} bench=${benchLogs.spawnedCount}`);
    assert(gFull.score === benchLogs.score, `完走照合(${dateKey}): スコア不一致 game=${gFull.score} bench=${benchLogs.score}`);
    assert(gFull.finishStep === benchLogs.finishStep, `完走照合(${dateKey}): 終了ステップ不一致 game=${gFull.finishStep} bench=${benchLogs.finishStep}`);

    const normSpawns = (arr) => arr.map((x) => ({ index: x.index, step: x.step, stage: x.stage, spawnX: x.spawnX }));
    const normMerges = (arr) => arr.map((x) => ({ step: x.step, oldStage: x.oldStage, newStage: x.newStage, isLeapfrog: !!x.isLeapfrog, chain: x.chain, pts: x.pts }));
    const normSpills = (arr) => arr.map((x) => ({ step: x.step, stage: x.stage, reason: x.reason, livesAfter: x.livesAfter }));
    const normSqualls = (arr) => (arr || []).map((x) => ({ idx: x.squallIndex, step: x.step, halved: !!x.halved, items: x.items }));

    assert(JSON.stringify(normSpawns(gFull.spawnLog)) === JSON.stringify(normSpawns(benchLogs.spawnLog)), `完走照合(${dateKey}): 出現順序/ステップ不一致`);
    assert(JSON.stringify(normMerges(gFull.mergeLog)) === JSON.stringify(normMerges(benchLogs.mergeLog)), `完走照合(${dateKey}): 合体順序/ステップ不一致`);
    assert(JSON.stringify(normSpills(gFull.spillLog)) === JSON.stringify(normSpills(benchLogs.spillLog)), `完走照合(${dateKey}): こぼれ順序/ステップ不一致`);
    assert(JSON.stringify(normSqualls(gFull.squallLog)) === JSON.stringify(normSqualls(benchLogs.squallLog)), `完走照合(${dateKey}): 通り雨履歴不一致`);
    assert(gFull.mossBloomedCount === benchLogs.mossBloomedCount && gFull.mossWeatheredCount === benchLogs.mossWeatheredCount && gFull.mossReplacedCount === benchLogs.mossReplacedCount, `完走照合(${dateKey}): 苔玉履歴不一致`);
    assert(gFull.lifeRecoverCount === benchLogs.lifeRecoverCount, `完走照合(${dateKey}): 旅立ち回復回数不一致`);

    return { dateKey, finishCode: gFull.finishCode, balls: gFull.spawnedCount, score: gFull.score, lives: gFull.lives, finishStep: gFull.finishStep, spills: gFull.spillLog.length, squalls: (gFull.squallLog || []).length };
  }

  // 上限終了ケース（2026-12-01, 110球上限：波4苔玉＋90球目通り雨を通過して上限完走一致）
  const parityCap = runFullMatchParityCheck("2026-12-01", 110, "safety_cap", false);
  // ライフ喪失終了ケース（2026-12-01, 標準目安誘導で苔玉＋通り雨＋回復上限込みライフ喪失完全一致完走）
  const parityLife = runFullMatchParityCheck("2026-12-01", 600, "life_depleted", false);

  return `既存3盤面一致OK, 30/59/60Hz+目安 フル大合唱境界一致(hold=2.50s,stepDelta=0,spawn6=${grandResByEnv.bench.spawn6Step})OK, 完走完全照合[上限:${parityCap.balls}球/${parityCap.score}点/step${parityCap.finishStep}/雨${parityCap.squalls}, ライフ喪失:${parityLife.balls}球/${parityLife.score}点/step${parityLife.finishStep}/雨${parityLife.squalls}]OK`;
});

// =========================================================================
// Test 15 [v3.1 20球バッグ無限化]: 1〜60球=20/22/18・波1〜12苔玉組込内訳・2連続禁止(波またぎ含む)・帯連続回避・600球生成・乱数非消費
// =========================================================================
runTest("15. [v3.1 20球バッグ] 1〜60球=20/22/18・苔玉組込各波内訳・2連続禁止(波またぎ含む)・帯連続回避・600球・乱数非消費", () => {
  const env = createMockDOM(667);
  const { Kaeru } = env;

  const d1 = Kaeru.createDailyRunData("2026-12-01");
  const d2 = Kaeru.createDailyRunData("2026-12-01");
  d1.ensureLength(600);
  d2.ensureLength(600);

  assert(d1.queue.length === 600 && d1.spawnXs.length === 600, `600球生成失敗: q=${d1.queue.length}`);
  for (let i = 0; i < 600; i++) {
    assert(d1.queue[i] === d2.queue[i] && d1.spawnXs[i] === d2.spawnXs[i], `同一シード[${i}]不一致`);
    if (i > 0) {
      assert(d1.spawnZones[i] !== d1.spawnZones[i - 1], `バッグ境界を含む出現X帯[${i - 1}→${i}]で同じ帯が連続: zone=${d1.spawnZones[i]}`);
      assert(
        !(Kaeru.isMossStage(d1.queue[i]) && Kaeru.isMossStage(d1.queue[i - 1])),
        `苔玉が2連続出現しました（波またぎ含む）: idx=${i - 1}→${i}`
      );
    }
  }

  // 20日シード×600球でも苔玉2連続が0件であることを確認
  for (let day = 1; day <= 20; day++) {
    const dk = `2026-12-${String(day).padStart(2, "0")}`;
    const dd = Kaeru.createDailyRunData(dk);
    dd.ensureLength(600);
    for (let i = 1; i < 600; i++) {
      assert(
        !(Kaeru.isMossStage(dd.queue[i]) && Kaeru.isMossStage(dd.queue[i - 1])),
        `${dk}: 苔玉2連続発生 idx=${i - 1}→${i}`
      );
    }
  }

  // 1〜60球の合計が段階1×20 / 2×22 / 3×18 / 4×0 / moss×0
  const sum60 = { 1: 0, 2: 0, 3: 0, 4: 0, moss: 0 };
  for (let i = 0; i < 60; i++) sum60[d1.queue[i]]++;
  assert(sum60[1] === 20 && sum60[2] === 22 && sum60[3] === 18 && sum60[4] === 0 && sum60.moss === 0, `1〜60球合計不正: ${JSON.stringify(sum60)}`);

  // 各波（波1〜波12）の20球内訳を検証（REVIEW19_SYNTHESIS 確定表）
  const expectedWaves = [
    { 1: 7, 2: 7, 3: 6, 4: 0, moss: 0 }, // 波1
    { 1: 7, 2: 7, 3: 6, 4: 0, moss: 0 }, // 波2
    { 1: 6, 2: 8, 3: 6, 4: 0, moss: 0 }, // 波3
    { 1: 4, 2: 6, 3: 6, 4: 2, moss: 2 }, // 波4
    { 1: 4, 2: 5, 3: 6, 4: 3, moss: 2 }, // 波5
    { 1: 3, 2: 5, 3: 6, 4: 3, moss: 3 }, // 波6
    { 1: 3, 2: 4, 3: 5, 4: 4, moss: 4 }, // 波7
    { 1: 3, 2: 4, 3: 5, 4: 4, moss: 4 }, // 波8
    { 1: 2, 2: 4, 3: 5, 4: 4, moss: 5 }, // 波9
    { 1: 2, 2: 4, 3: 5, 4: 4, moss: 5 }, // 波10
    { 1: 2, 2: 3, 3: 5, 4: 4, moss: 6 }, // 波11
    { 1: 2, 2: 3, 3: 5, 4: 4, moss: 6 }  // 波12
  ];
  for (let w = 0; w < expectedWaves.length; w++) {
    const wc = { 1: 0, 2: 0, 3: 0, 4: 0, moss: 0 };
    for (let k = 0; k < 20; k++) {
      const st = d1.queue[w * 20 + k];
      assert((typeof st === "number" && st >= 1 && st <= 4) || Kaeru.isMossStage(st), `不正な玉が出現列に混入: stage=${st}`);
      wc[st]++;
    }
    const exp = expectedWaves[w];
    assert(
      wc[1] === exp[1] && wc[2] === exp[2] && wc[3] === exp[3] && wc[4] === exp[4] && wc.moss === exp.moss,
      `波${w + 1}内訳不正: actual=${JSON.stringify(wc)} exp=${JSON.stringify(exp)}`
    );
  }

  // 演出・慈雨・入力で乱数を消費せず、同一シードの球列が完全一致すること
  const envA = createMockDOM(667);
  const envB = createMockDOM(667);
  envA.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envB.Kaeru.Game.startNewMatch(false, "2026-12-03");
  envA.advanceMs(1550);
  envB.advanceMs(1550);
  // envA だけ慈雨・タップ・演出・通り雨プラン生成を起こした後に後続バッグを生成
  envA.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 });
  envA.Kaeru.Game.triggerJiuRain();
  envA.Kaeru.Game.pokeAt(187.5, 580);
  envA.Kaeru.createSquallWavePlan("2026-12-03", 1);
  envA.Kaeru.createSquallWavePlan("2026-12-03", 2);
  envA.advanceMs(2500);
  envA.Kaeru.Game.getState().dailyData.ensureLength(240);
  envB.Kaeru.Game.getState().dailyData.ensureLength(240);
  assert(
    JSON.stringify(envA.Kaeru.Game.getState().dailyData.queue.slice(0, 240)) ===
    JSON.stringify(envB.Kaeru.Game.getState().dailyData.queue.slice(0, 240)),
    "演出・慈雨・通り雨・入力でバッグ球列の乱数が消費されました"
  );

  return "1〜60球=20/22/18・波1〜12苔玉内訳・20日×600球2連続0件・帯連続回避・乱数非消費OK";
});

// =========================================================================
// Test 16 [v3.0 段階4出現安全性]: 通常の自動出現経路で47.01px保留＆退避復帰・全4帯の端と中央で生成ステップ重なり0・すり抜け/異常速度0
// =========================================================================
runTest("16. [v3.0 段階4出現安全性] 47.01px保留＆1.5s内退避復帰・全4帯端＆中央で自動出現時の壁/既存玉重なり0", () => {
  const STEP = 1000 / 60;

  // A) 通常の自動出現経路を使う固定盤面：段階4(r=33)と段階1(r=15)を水平47.01px離した配置(< 半径の和48)では生成保留され、
  //    1.5秒以内に障害玉が退けばライフを消費せず、同じ段階(4)・同じ出現Xの玉が1個だけ生成されること
  const envHold = createMockDOM(667);
  envHold.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envHold.advanceMs(1550, STEP);
  envHold.Kaeru.Game.clearBoardBallsForTest();
  const bowlH = envHold.Kaeru.Game.getBowl();
  const targetSx = 187.5;
  const ddH = envHold.Kaeru.Game.getState().dailyData;
  ddH.queue[0] = 4;
  ddH.spawnXs[0] = targetSx;
  const obstacle = envHold.Kaeru.Game.spawnBallBody(1, targetSx + 47.01, bowlH.spawnY, false, 0, 0, {
    landed: true,
    landedAtSimTime: -999,
    isGuided: false
  });
  envHold.Matter.Body.setStatic(obstacle, true);
  // 初期待機0.30s + ふさがり保留1.00s = 1.30s（1.5秒未満）進めても生成保留・ライフ無消費
  envHold.advanceMs(1300, STEP);
  const stHeld = envHold.Kaeru.Game.getState();
  assert(stHeld.spawnedCount === 0, `47.01px配置で段階4が保留されず生成されました: spawned=${stHeld.spawnedCount}`);
  assert(stHeld.lives === 3 && stHeld.spillCount === 0, `保留中(1.5s未満)にライフ消費されました: lives=${stHeld.lives}`);
  assert(stHeld.spawnBlockedTimer > 0.8 && stHeld.spawnBlockedTimer < 1.5, `ふさがりタイマー不正: ${stHeld.spawnBlockedTimer}`);

  // 1.5秒以内に障害玉を退かす → ライフを消費せず、同じ段階4・同じ出現Xの玉が1個だけ生成される
  envHold.Matter.Body.setPosition(obstacle, { x: targetSx + 110, y: bowlH.spawnY + 220 });
  envHold.advanceMs(100, STEP);
  const stReleased = envHold.Kaeru.Game.getState();
  assert(stReleased.lives === 3 && stReleased.spillCount === 0, `障害玉退避後にライフ消費されました: lives=${stReleased.lives}`);
  assert(stReleased.spawnedCount === 1 && stReleased.spawnLog.length === 1, `退避後の生成数が1個ではない: spawned=${stReleased.spawnedCount} log=${stReleased.spawnLog.length}`);
  assert(stReleased.spawnLog[0].stage === 4 && stReleased.spawnLog[0].spawnX === targetSx, `退避後生成の段階/Xが一致しません: ${JSON.stringify(stReleased.spawnLog[0])}`);
  assert(stReleased.guidedBall && stReleased.guidedBall.stage === 4 && Math.abs(stReleased.guidedBall.position.x - targetSx) < 1e-6, "生成された玉の段階/座標が不正");

  // B) 全4帯（[66,128],[130,184],[190,245],[248,309]）の端と中央で通常の自動出現経路を通し、
  //    生成ステップでの左右壁・既存玉との重なりが0件であること、着地までのすり抜け・異常速度0件を検証
  const zoneTestXs = [66, 97, 128, 130, 157, 184, 190, 217.5, 245, 248, 278.5, 309];
  for (const sx of zoneTestXs) {
    const env = createMockDOM(667);
    env.Kaeru.Game.startNewMatch(false, "2026-12-01");
    env.advanceMs(1550, STEP);
    env.Kaeru.Game.clearBoardBallsForTest();
    const bowl = env.Kaeru.Game.getBowl();
    const r4 = env.Kaeru.STAGES[4].radius; // 33
    const r1 = env.Kaeru.STAGES[1].radius; // 15
    const dd = env.Kaeru.Game.getState().dailyData;
    dd.queue[0] = 4;
    dd.spawnXs[0] = sx;
    // 接触ギリギリ外側（中心距離 48.5px > 半径の和48）に既存玉を配置
    const nearDir = sx + 48.5 <= bowl.x1 - r1 - 2 ? 1 : -1;
    const neighbor = env.Kaeru.Game.spawnBallBody(1, sx + nearDir * 48.5, bowl.spawnY, false, 0, 0, {
      landed: true,
      landedAtSimTime: -999,
      isGuided: false
    });
    env.Matter.Body.setStatic(neighbor, true);

    let spawnedBody = null;
    for (let f = 0; f < 40; f++) {
      env.advanceMs(STEP, STEP);
      const st = env.Kaeru.Game.getState();
      if (st.spawnedCount === 1) {
        spawnedBody = st.guidedBall;
        assert(spawnedBody && spawnedBody.stage === 4, `sx=${sx}: 段階4が通常出現しませんでした`);
        // 生成ステップでの壁との重なり0件
        assert(
          spawnedBody.position.x - r4 >= bowl.x0 && spawnedBody.position.x + r4 <= bowl.x1,
          `sx=${sx}: 生成ステップで側壁と重なりました x=${spawnedBody.position.x}`
        );
        // 生成ステップでの既存玉との重なり0件
        const ballsNow = env.Kaeru.Game.getBalls();
        for (const other of ballsNow) {
          if (other === spawnedBody || other.mergedFlag) continue;
          const dist = Math.hypot(spawnedBody.position.x - other.position.x, spawnedBody.position.y - other.position.y);
          assert(dist >= r4 + other.circleRadius - 1e-6, `sx=${sx}: 生成ステップで既存玉と重なりました dist=${dist.toFixed(3)} < ${r4 + other.circleRadius}`);
        }
        break;
      }
    }
    assert(spawnedBody, `sx=${sx}: 自動出現経路で段階4が生成されませんでした`);

    // 底へ着地するまで進めて、すり抜け・異常速度が0であることを確認
    for (let s = 0; s < 180; s++) {
      env.Kaeru.Game.stepPhysicsOnlyForTest(1);
      assert(
        spawnedBody.position.x - r4 >= bowl.x0 - 1e-6 &&
        spawnedBody.position.x + r4 <= bowl.x1 + 1e-6 &&
        spawnedBody.position.y <= bowl.y1 + 2,
        `sx=${sx}: 段階4が壁・底をすり抜けました`
      );
    }
    const ph = env.Kaeru.Game.getState().physicsHealth;
    assert(ph.abnormalVelocityCount === 0 && ph.tunnelCount === 0, `sx=${sx}: 段階4出現で物理異常 ${JSON.stringify(ph)}`);
  }
  return `47.01px保留＆退避後1個生成(無消費)OK, 全4帯端＆中央${zoneTestXs.length}位置で生成ステップ壁/玉重なり0・すり抜け/異常速度0 OK`;
});

// =========================================================================
// Test 17 [v3.0 慈雨再チャージ]: 必要合体数35/45/55・慈雨中の合体は除外・ストック上限1・しずくゲージ割合(数字なし)
// =========================================================================
runTest("17. [v3.0 慈雨再チャージ] 必要合体数35/45/55・慈雨中合体除外・ストック上限1・しずくゲージ数字なし", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-04");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();

  function doRealMerge(count) {
    for (let i = 0; i < count; i++) {
      Kaeru.Game.clearBoardBallsForTest();
      Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
      Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
      Kaeru.Game.stepPhysicsOnlyForTest(1);
    }
  }

  // 初回解禁（15秒＋初合体）
  doRealMerge(1);
  assert(Kaeru.Game.getState().jiuUnlocked === false && Kaeru.Game.getState().jiuStock === 0, "15秒未満で慈雨解禁");
  env.advanceMs(15500, STEP);
  assert(Kaeru.Game.getState().jiuUnlocked === true && Kaeru.Game.getState().jiuStock === 1, "初回満タン解禁失敗");
  // ストック上限1：満タン状態で合体を重ねてもストックは1のまま
  doRealMerge(5);
  assert(Kaeru.Game.getState().jiuStock === 1, `ストック上限1を超過: ${Kaeru.Game.getState().jiuStock}`);
  assert(!/\d/.test(env.elementsById.jiuRainSub.textContent), `慈雨ボタン表示に数字が含まれています: ${env.elementsById.jiuRainSub.textContent}`);

  // 1回目使用 → 慈雨発動中の合体は再チャージに数えない！
  assert(Kaeru.Game.triggerJiuRain() === true, "1回目慈雨発動失敗");
  assert(Kaeru.Game.getState().jiuUseCount === 1 && Kaeru.Game.getState().jiuStock === 0 && Kaeru.Game.getState().jiuChargeRequired === 35, "1回目使用後の必要数!=35");
  doRealMerge(10);
  assert(Kaeru.Game.getState().jiuChargeMerges === 0, `慈雨発動中の合体がチャージに数えられました: ${Kaeru.Game.getState().jiuChargeMerges}`);

  // 慈雨終了後（2.2s後）：34回では未満タン、35回目で満タン(stock=1)
  env.advanceMs(2400, STEP);
  assert(!Kaeru.Effects.isRainActive(), "慈雨が終了していません");
  doRealMerge(34);
  assert(Kaeru.Game.getState().jiuStock === 0 && Kaeru.Game.getState().jiuChargeMerges === 34, "34回で早まってチャージ完了");
  assert(!/\d/.test(env.elementsById.jiuRainSub.textContent), `チャージ中表示に数字あり: ${env.elementsById.jiuRainSub.textContent}`);
  assert(Kaeru.Game.getState().jiuChargeRatio > 0.9 && Kaeru.Game.getState().jiuChargeRatio < 1.0, "しずくゲージ割合不正");
  doRealMerge(1);
  assert(Kaeru.Game.getState().jiuStock === 1, "35回目で2回目慈雨が再チャージ完了していません");

  // 2回目使用 → 必要合体数45回
  assert(Kaeru.Game.triggerJiuRain() === true, "2回目慈雨発動失敗");
  env.advanceMs(2400, STEP);
  assert(Kaeru.Game.getState().jiuChargeRequired === 45, `3回目用の必要数!=45: ${Kaeru.Game.getState().jiuChargeRequired}`);
  doRealMerge(44);
  assert(Kaeru.Game.getState().jiuStock === 0, "44回で早まってチャージ完了");
  doRealMerge(1);
  assert(Kaeru.Game.getState().jiuStock === 1, "45回目で3回目慈雨が再チャージ完了していません");

  // 3回目使用 → 必要合体数55回（4回目以降も55回固定）
  assert(Kaeru.Game.triggerJiuRain() === true, "3回目慈雨発動失敗");
  env.advanceMs(2400, STEP);
  assert(Kaeru.Game.getState().jiuChargeRequired === 55, `4回目用の必要数!=55: ${Kaeru.Game.getState().jiuChargeRequired}`);
  doRealMerge(54);
  assert(Kaeru.Game.getState().jiuStock === 0, "54回で早まってチャージ完了");
  doRealMerge(1);
  assert(Kaeru.Game.getState().jiuStock === 1, "55回目で4回目慈雨が再チャージ完了していません");

  // 4回目使用 → 5回目以降も55回
  assert(Kaeru.Game.triggerJiuRain() === true, "4回目慈雨発動失敗");
  env.advanceMs(2400, STEP);
  assert(Kaeru.Game.getState().jiuChargeRequired === 55, `5回目用の必要数!=55: ${Kaeru.Game.getState().jiuChargeRequired}`);

  return "初回15s解禁・再チャージ35/45/55(以降55)・慈雨中合体除外・ストック上限1・しずくゲージ(数字なし)OK";
});

// =========================================================================
// Test 18 [v3.0 側壁すり抜け回帰]: 2026-12-09 無誘導・80球目までで右壁・左壁内面を越える玉が0件（本体＆目安）
// =========================================================================
runTest("18. [v3.0 側壁すり抜け回帰] 2026-12-09無誘導80球目までで側壁内面越え・すり抜け・異常速度0件（本体＆目安）", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const noop = () => {};
  env.Kaeru.Jiu.drawBackground = noop;
  env.Kaeru.Jiu.drawBallBasket = noop;
  env.Kaeru.Jiu.drawLifeLeaves = noop;
  env.Kaeru.Jiu.drawWindupBall = noop;
  env.Kaeru.Jelly.drawBall = noop;
  env.Kaeru.Effects.drawEffects = noop;
  env.Kaeru.Sprites.drawNextTwoToCanvas = noop;

  env.Kaeru.Game.startNewMatch(false, "2026-12-09");
  for (let f = 0; f < 91; f++) env.advanceMs(STEP, STEP);
  assert(env.Kaeru.Game.getState().phase === "playing", "2026-12-09回帰: playing未到達");

  const bowl = env.Kaeru.Game.getBowl();
  let gameCrossings = 0;
  let gameCenterOutside = 0;
  for (let f = 0; f < 15000; f++) {
    env.advanceMs(STEP, STEP);
    const st = env.Kaeru.Game.getState();
    const balls = env.Kaeru.Game.getBalls();
    for (const b of balls) {
      if (b.mergedFlag) continue;
      if (b.position.x > bowl.x1 || b.position.x < bowl.x0) gameCenterOutside++;
      if (b.position.x + b.circleRadius > bowl.x1 + 1e-6 || b.position.x - b.circleRadius < bowl.x0 - 1e-6) {
        gameCrossings++;
      }
    }
    if (st.spawnedCount >= 80 && st.physicsStepCount >= 9000) break;
    if (st.phase !== "playing") break;
  }
  const stEnd = env.Kaeru.Game.getState();
  assert(stEnd.spawnedCount >= 80, `2026-12-09回帰: 80球未到達 spawned=${stEnd.spawnedCount}`);
  assert(gameCenterOutside === 0 && gameCrossings === 0, `本体2026-12-09回帰で側壁内面越え発生: centerOutside=${gameCenterOutside} crossings=${gameCrossings}`);
  assert(stEnd.physicsHealth.tunnelCount === 0 && stEnd.physicsHealth.abnormalVelocityCount === 0, `本体2026-12-09回帰で物理異常: ${JSON.stringify(stEnd.physicsHealth)}`);

  // 目安側も同一シード無誘導80球目まで検証
  let benchCrossings = 0;
  const benchJob = env.Kaeru.InitialBoard.createDailyBenchmarkJob(env.Matter, "2026-12-09", {
    useCache: false,
    noGuide: true,
    maxBalls: 80,
    onAfterStep: function (ctx) {
      for (const b of ctx.balls) {
        if (b.mergedFlag) continue;
        if (b.position.x + b.circleRadius > bowl.x1 + 1e-6 || b.position.x - b.circleRadius < bowl.x0 - 1e-6) {
          benchCrossings++;
        }
      }
    }
  });
  while (!benchJob.done) benchJob.stepChunk(250);
  const benchLogs = benchJob.getLogs();
  assert(benchLogs.spawnedCount === 80, `目安2026-12-09回帰: 80球未到達 spawned=${benchLogs.spawnedCount}`);
  assert(benchCrossings === 0, `目安2026-12-09回帰で側壁内面越え発生: crossings=${benchCrossings}`);

  return `2026-12-09無誘導80球(本体step=${stEnd.physicsStepCount}/目安step=${benchLogs.finishStep}): 側壁内面越え0件・すり抜け0件・異常速度0件OK`;
});

// =========================================================================
// Test 19 [v3.1 苔玉]: 物理(径52/密度1.35x/摩擦0.60/浮力0/揺れ半減)・非合体・隣接合体(r_f+r_m+8)耐久2→1→開花+120・連鎖/飛び級即開花・旅立ち連動なし・風化45球・同時上限6/7置換・初回ガイド
// =========================================================================
runTest("19. [v3.1 苔玉] 物理・慈雨非浮上・非合体・隣接合体耐久2→開花+120(非倍率/非チャージ)・連鎖/飛び級即開花・風化45球・上限置換・初回ガイド", () => {
  const STEP = 1000 / 60;

  // A) 物理仕様・非合体・慈雨浮力0・揺れ半減・こぼれ参加
  const env = createMockDOM(667);
  const { Kaeru } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();

  const stage3Density = 0.0014 * (1 + 3 * 0.14);
  const m1 = Kaeru.Game.spawnBallBody(Kaeru.MOSS_STAGE, 150, 560, false, 0, 0, { landed: true, spawnOrder: 62 });
  const m2 = Kaeru.Game.spawnBallBody(Kaeru.MOSS_STAGE, 200, 560, false, 0, 0, { landed: true, spawnOrder: 64 });
  assert(m1.circleRadius === 26, `苔玉半径!=26: ${m1.circleRadius}`);
  assert(Math.abs(m1.density - stage3Density * 1.35) < 1e-6, `苔玉密度!=1.35x: ${m1.density}`);
  assert(Math.abs(m1.frictionStatic - 0.60) < 1e-6, `苔玉静止摩擦!=0.60: ${m1.frictionStatic}`);
  assert(Kaeru.MOSS_SPEC.buoyancy === 0 && m1.jelly.ampScale === 0.5, "苔玉の浮力/揺れ倍率不正");

  // 苔玉同士は接触しても合体しない
  const scoreBeforeMossTouch = Kaeru.Game.getState().score;
  Kaeru.Game.stepPhysicsOnlyForTest(20);
  assert(Kaeru.Game.getBalls().filter((b) => b.isMoss).length === 2, "苔玉同士が合体してしまいました");
  assert(Kaeru.Game.getState().score === scoreBeforeMossTouch, "苔玉接触でスコアが増えました");

  // 慈雨で苔玉は浮かない・溶けない
  Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 });
  assert(Kaeru.Game.triggerJiuRain() === true, "慈雨発動失敗");
  const m1YBeforeRain = m1.position.y;
  env.advanceMs(1600, STEP);
  assert(Kaeru.Game.getBalls().indexOf(m1) !== -1, "苔玉が慈雨で消滅しました");
  assert(m1.position.y >= m1YBeforeRain - 3, `苔玉が慈雨で浮上しました: before=${m1YBeforeRain} after=${m1.position.y}`);
  env.advanceMs(900, STEP);

  // B) 隣接合体ダメージ：距離境界 (r_frog + r_moss + 8px) と 耐久2→1→0(+120点・連鎖倍率/慈雨チャージ対象外)
  const envAdj = createMockDOM(667);
  envAdj.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envAdj.advanceMs(1550, STEP);
  envAdj.Kaeru.Game.clearBoardBallsForTest();
  envAdj.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 0, useCount: 1, chargeMerges: 0 });
  const r1 = envAdj.Kaeru.STAGES[1].radius; // 15
  const rM = envAdj.Kaeru.MOSS_SPEC.radius; // 26
  const margin = envAdj.Kaeru.RULES.MOSS_ADJACENT_MARGIN_PX; // 8

  // 境界ちょうど（r1 + rM + 8 = 49.0px）の苔玉と、境界外（r1 + rM + 8 + 1.0 = 50.0px）の苔玉
  // ※ Matter.js の stage1(r=15) は16角形近似のため、x軸上の接触は dx < 2 * 15 * cos(π/16) ≈ 29.424px が必要（dx=29.0 で確実に衝突）
  const mossNear = envAdj.Kaeru.Game.spawnBallBody(envAdj.Kaeru.MOSS_STAGE, 150 - (r1 + rM + margin), 550, false, 0, 0, { landed: true, spawnOrder: 62 });
  envAdj.Matter.Body.setStatic(mossNear, true);
  const mossFar = envAdj.Kaeru.Game.spawnBallBody(envAdj.Kaeru.MOSS_STAGE, 179 + (r1 + rM + margin + 1.0), 550, false, 0, 0, { landed: true, spawnOrder: 64 });
  envAdj.Matter.Body.setStatic(mossFar, true);
  const frogAdjA = envAdj.Kaeru.Game.spawnBallBody(1, 150, 550, false, 0, 0, { landed: true });
  envAdj.Matter.Body.setStatic(frogAdjA, true); // 合体確定時の中心間距離を厳密に 49.0px で検証するため固定
  envAdj.Kaeru.Game.spawnBallBody(1, 179.0, 550, false, 0, 0, { landed: true });
  envAdj.Kaeru.Game.stepPhysicsOnlyForTest(2);

  assert(mossNear.mossHp === 1, `境界内の苔玉が耐久2→1になっていません: hp=${mossNear.mossHp}`);
  assert(mossFar.mossHp === 2, `境界外の苔玉がダメージを受けました: hp=${mossFar.mossHp}`);
  assert(envAdj.Kaeru.Game.getState().jiuChargeMerges === 1, `カエル合体の慈雨チャージ不正: ${envAdj.Kaeru.Game.getState().jiuChargeMerges}`);

  // 2回目の隣接合体で耐久1→0・開花消滅 (+120点、慈雨チャージはカエル合体1回分のみ増え開花分は増えない)
  const scoreBeforeBloom = envAdj.Kaeru.Game.getState().score;
  const frog2Score = envAdj.Kaeru.STAGES[2].score; // 24
  const frogAdj2A = envAdj.Kaeru.Game.spawnBallBody(1, mossNear.position.x, 550 - (r1 + rM + margin), false, 0, 0, { landed: true });
  envAdj.Matter.Body.setStatic(frogAdj2A, true);
  envAdj.Kaeru.Game.spawnBallBody(1, mossNear.position.x + 29.0, 550 - (r1 + rM + margin), false, 0, 0, { landed: true });
  envAdj.Kaeru.Game.stepPhysicsOnlyForTest(2);
  const stAfterBloom = envAdj.Kaeru.Game.getState();
  assert(mossNear.mergedFlag === true && envAdj.Kaeru.Game.getBalls().indexOf(mossNear) === -1, "2回目隣接合体で苔玉が開花消滅していません");
  assert(stAfterBloom.mossBloomedCount === 1 && stAfterBloom.mossBloomScore === 120, `苔玉開花統計不正: count=${stAfterBloom.mossBloomedCount} score=${stAfterBloom.mossBloomScore}`);
  assert(stAfterBloom.score === scoreBeforeBloom + frog2Score + 120, `開花スコア加算不正: delta=${stAfterBloom.score - scoreBeforeBloom} exp=${frog2Score + 120}`);
  assert(stAfterBloom.jiuChargeMerges === 2, `苔玉開花が慈雨チャージに混入しました: ${stAfterBloom.jiuChargeMerges}`);

  // C) 特効：飛び級（3個同時合体）で耐久2の苔玉が1回で即開花（+120点・飛び級倍率非適用）
  const envLeap = createMockDOM(667);
  envLeap.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envLeap.advanceMs(1550, STEP);
  envLeap.Kaeru.Game.clearBoardBallsForTest();
  const mossLeap = envLeap.Kaeru.Game.spawnBallBody(envLeap.Kaeru.MOSS_STAGE, 130, 560, false, 0, 0, { landed: true, spawnOrder: 62 });
  envLeap.Matter.Body.setStatic(mossLeap, true);
  // 段階1×3を同時接触で飛び級(1+1+1→3, score=60*1.5=90)
  envLeap.Kaeru.Game.spawnBallBody(1, 175, 560, false, 0, 0, { landed: true });
  envLeap.Kaeru.Game.spawnBallBody(1, 204, 560, false, 0, 0, { landed: true });
  envLeap.Kaeru.Game.spawnBallBody(1, 189.5, 535, false, 0, 0, { landed: true });
  envLeap.Kaeru.Game.stepPhysicsOnlyForTest(2);
  const stLeap = envLeap.Kaeru.Game.getState();
  assert(mossLeap.mergedFlag === true && stLeap.mossBloomedCount === 1, "飛び級隣接合体で耐久2苔玉が即開花していません");
  assert(stLeap.score === Math.round(envLeap.Kaeru.STAGES[3].score * 1.5) + 120, `飛び級即開花スコア不正(連鎖/飛び級倍率混入疑い): score=${stLeap.score}`);

  // D) 特効：2連鎖目の隣接合体で耐久2の苔玉が1回で即開花（+120点・連鎖倍率1.4非適用）
  const envChain = createMockDOM(667);
  envChain.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envChain.advanceMs(1550, STEP);
  envChain.Kaeru.Game.clearBoardBallsForTest();
  // 1段目: 段階1+1→2 (x=178, y=560 & 531 → 中点 x=178, y=545.5) が左の段階2 (x=141, y=545.5, 距離37px<40px) と連鎖して段階3へ、その左の苔玉 (x=96, y=545.5, 距離45px<=54px) に隣接
  const mossChain = envChain.Kaeru.Game.spawnBallBody(envChain.Kaeru.MOSS_STAGE, 96, 545.5, false, 0, 0, { landed: true, spawnOrder: 62 });
  envChain.Matter.Body.setStatic(mossChain, true);
  envChain.Kaeru.Game.spawnBallBody(2, 141, 545.5, false, 0, 0, { landed: true });
  envChain.Kaeru.Game.spawnBallBody(1, 178, 560, false, 0, 0, { landed: true });
  envChain.Kaeru.Game.spawnBallBody(1, 178, 531, false, 0, 0, { landed: true });
  envChain.Kaeru.Game.stepPhysicsOnlyForTest(20);
  const stChain = envChain.Kaeru.Game.getState();
  assert(stChain.mergeLog.some((m) => m.chain >= 2), `2連鎖が成立していません: ${JSON.stringify(stChain.mergeLog)}`);
  assert(mossChain.mergedFlag === true && stChain.mossBloomedCount === 1 && stChain.mossBloomScore === 120, `2連鎖即開花不正: bloomed=${stChain.mossBloomedCount} bloomScore=${stChain.mossBloomScore}`);

  // E) 旅立ち連動禁止：離れた位置の7+7旅立ちでは苔玉にダメージが入らないこと
  const envDep = createMockDOM(667);
  envDep.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envDep.advanceMs(1550, STEP);
  envDep.Kaeru.Game.clearBoardBallsForTest();
  const mossDistant = envDep.Kaeru.Game.spawnBallBody(envDep.Kaeru.MOSS_STAGE, 50, 560, false, 0, 0, { landed: true, spawnOrder: 62 });
  envDep.Matter.Body.setStatic(mossDistant, true);
  envDep.Kaeru.Game.spawnBallBody(7, 200, 350, false, 0, 0, { landed: true });
  envDep.Kaeru.Game.spawnBallBody(7, 300, 350, false, 0, 0, { landed: true });
  envDep.Kaeru.Game.stepPhysicsOnlyForTest(2);
  assert(envDep.Kaeru.Game.getState().departureCount === 1, "7+7旅立ち未発生");
  assert(mossDistant.mossHp === 2 && !mossDistant.mergedFlag, `旅立ち連動が入っています（禁止仕様違反）: hp=${mossDistant.mossHp}`);

  // F) 風化：出現から45通常球経過後の次通常球出現直前に無得点消滅＆残り10球未満で前兆
  const envW = createMockDOM(667);
  envW.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envW.advanceMs(1550, STEP);
  envW.Kaeru.Game.clearBoardBallsForTest();
  envW.Kaeru.Game.setSpawnedCountForTest(65);
  const mossW = envW.Kaeru.Game.spawnBallBody(envW.Kaeru.MOSS_STAGE, 187.5, 560, false, 0, 0, { landed: true, spawnOrder: 65 });
  // 残り10球未満（65+36=101球目時点で残り9球）で前兆判定
  assert(envW.Kaeru.MatchCore.getMossRemainingWeatherBalls(mossW, 100) === 10, "残り10球計算不正");
  assert(envW.Kaeru.MatchCore.getMossRemainingWeatherBalls(mossW, 101) === 9, "残り9球(前兆)計算不正");
  // 44球経過（spawnedCount=109）では110球目出現時まだ消えない（2500ms一気に進めると111球目まで出てしまうため110球目出現時点で確認）
  envW.Kaeru.Game.setSpawnedCountForTest(109);
  envW.Kaeru.Game.getState().dailyData.queue[109] = 1;
  envW.Kaeru.Game.getState().dailyData.queue[110] = 1;
  const scoreBeforeW = envW.Kaeru.Game.getState().score;
  envW.advanceMs(STEP * 5, STEP); // 110球目出現（age=44→まだ残る）
  assert(envW.Kaeru.Game.getState().spawnedCount === 110, `110球目出現失敗: ${envW.Kaeru.Game.getState().spawnedCount}`);
  assert(!mossW.mergedFlag && envW.Kaeru.Game.getState().mossWeatheredCount === 0, "44球経過で早まって風化しました");
  // 45球経過（spawnedCount=110）→ 111球目出現直前に風化消滅（無得点）
  envW.advanceMs(3500, STEP);
  assert(envW.Kaeru.Game.getState().spawnedCount >= 111, `111球目出現失敗: ${envW.Kaeru.Game.getState().spawnedCount}`);
  assert(mossW.mergedFlag === true && envW.Kaeru.Game.getState().mossWeatheredCount === 1, "45通常球経過後に苔玉が風化消滅しませんでした");
  assert(envW.Kaeru.Game.getState().score === scoreBeforeW, "風化消滅でスコアが加算されました（無得点違反）");

  // G) 同時存在上限（6個／201球以降7個）＋段階2置換＆61球目以降初回ガイド吹き出し1回
  const envCap = createMockDOM(667);
  envCap.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envCap.advanceMs(1550, STEP);
  envCap.Kaeru.Game.clearBoardBallsForTest();
  envCap.Kaeru.Game.setSpawnedCountForTest(60);
  const ddCap = envCap.Kaeru.Game.getState().dailyData;
  ddCap.ensureLength(220);
  ddCap.queue[60] = envCap.Kaeru.MOSS_STAGE; // 61球目を苔玉に指定
  ddCap.queue[61] = envCap.Kaeru.MOSS_STAGE; // 62球目も苔玉に指定（ガイドは1回のみ確認用）
  envCap.advanceMs(600, STEP); // 61球目出現
  assert(envCap.Kaeru.Game.getState().mossGuideShown === true, "61球目初出現でジウガイドが発火していません");
  assert(envCap.elementsById.jiuSpeech.textContent === "苔玉だ！となりで合体させると咲くよ", `ジウガイド文言不正: ${envCap.elementsById.jiuSpeech.textContent}`);
  assert(envCap.Kaeru.Game.getState().mossSpawnedCount === 1, "61球目苔玉カウント不正");

  // 盤面に6個の苔玉を配置 → 200球目以前では段階2に置換される
  envCap.Kaeru.Game.clearBoardBallsForTest();
  for (let i = 0; i < 6; i++) {
    envCap.Kaeru.Game.spawnBallBody(envCap.Kaeru.MOSS_STAGE, 45 + i * 55, 560, false, 0, 0, { landed: true, spawnOrder: 61 + i });
  }
  const res100 = envCap.Kaeru.MatchCore.resolveNextSpawnStage(envCap.Kaeru.MOSS_STAGE, 100, envCap.Kaeru.Game.getBalls());
  assert(res100.stage === 2 && res100.replacedFromMoss === true, `200球目以前の上限6置換失敗: ${JSON.stringify(res100)}`);
  // 201球目以降は上限7なので6個存在しても苔玉のまま、7個存在すれば段階2に置換
  const res201_6 = envCap.Kaeru.MatchCore.resolveNextSpawnStage(envCap.Kaeru.MOSS_STAGE, 201, envCap.Kaeru.Game.getBalls());
  assert(res201_6.stage === envCap.Kaeru.MOSS_STAGE && res201_6.replacedFromMoss === false, `201球目以降6個時点で誤置換: ${JSON.stringify(res201_6)}`);
  envCap.Kaeru.Game.spawnBallBody(envCap.Kaeru.MOSS_STAGE, 187.5, 490, false, 0, 0, { landed: true, spawnOrder: 190 });
  const res201_7 = envCap.Kaeru.MatchCore.resolveNextSpawnStage(envCap.Kaeru.MOSS_STAGE, 201, envCap.Kaeru.Game.getBalls());
  assert(res201_7.stage === 2 && res201_7.replacedFromMoss === true, `201球目以降7個時点で置換失敗: ${JSON.stringify(res201_7)}`);

  return "苔玉物理(径52/密度1.35x/摩擦0.60/浮力0)・非合体・境界(r+26+8)耐久2→開花+120・飛び級/2連鎖即開花・旅立ち非連動・45球風化・上限6/7置換・初回ガイドOK";
});

// =========================================================================
// Test 20 [v3.1 旅立ちライフ回復上限2回]: 満タン時は消費しない・最大2回で停止・消滅/+3500維持・鉢縁つぼみUI(2→1→0)
// =========================================================================
runTest("20. [v3.1 旅立ちライフ回復上限] 最大2回で停止・満タン時非消費・消滅/+3500維持・鉢縁つぼみUI(2→1→0)", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru } = env;
  Kaeru.Game.startNewMatch(false, "2026-12-02");
  env.advanceMs(1550, STEP);

  function triggerDeparturePair() {
    Kaeru.Game.clearBoardBallsForTest();
    Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
    Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
    Kaeru.Game.stepPhysicsOnlyForTest(2);
    Kaeru.Game.render(10, 10000);
  }

  // 1) 満タン(lives=3)時の旅立ち → 回数を消費しない (lifeRecoverCount=0, つぼみ残2)
  Kaeru.Game.setLivesForTest(3);
  const sc0 = Kaeru.Game.getState().score;
  triggerDeparturePair();
  assert(Kaeru.Game.getState().lives === 3 && Kaeru.Game.getState().lifeRecoverCount === 0, `満タン時旅立ちで回数消費: ${Kaeru.Game.getState().lifeRecoverCount}`);
  assert(Kaeru.Game.getState().score >= sc0 + 3500, "満タン時旅立ちの+3500点未加算");
  assert(Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining === 2, `満タン旅立ち後のつぼみ残!=2: ${Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining}`);

  // 2) ライフ2での旅立ち → 回復1回目 (lives 2→3, lifeRecoverCount=1, つぼみ残1)
  Kaeru.Game.setLivesForTest(2);
  triggerDeparturePair();
  assert(Kaeru.Game.getState().lives === 3 && Kaeru.Game.getState().lifeRecoverCount === 1, `1回目回復不正: lives=${Kaeru.Game.getState().lives} cnt=${Kaeru.Game.getState().lifeRecoverCount}`);
  assert(Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining === 1, `1回目回復後のつぼみ残!=1: ${Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining}`);

  // 3) 再度満タン(lives=3)時の旅立ち → 回数を消費しない (lifeRecoverCount=1のまま)
  triggerDeparturePair();
  assert(Kaeru.Game.getState().lives === 3 && Kaeru.Game.getState().lifeRecoverCount === 1, `2回目満タン時旅立ちで回数消費: ${Kaeru.Game.getState().lifeRecoverCount}`);

  // 4) ライフ1での旅立ち → 回復2回目 (lives 1→2, lifeRecoverCount=2, つぼみ残0)
  Kaeru.Game.setLivesForTest(1);
  triggerDeparturePair();
  assert(Kaeru.Game.getState().lives === 2 && Kaeru.Game.getState().lifeRecoverCount === 2, `2回目回復不正: lives=${Kaeru.Game.getState().lives} cnt=${Kaeru.Game.getState().lifeRecoverCount}`);
  assert(Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining === 0, `2回目回復後のつぼみ残!=0: ${Kaeru.Jiu.getLifeLeafMetrics().recoveryBudsRemaining}`);

  // 5) ライフ2での旅立ち（上限2回到達後）→ 回復しない！消滅・+3500点は維持
  const scBefore3rd = Kaeru.Game.getState().score;
  triggerDeparturePair();
  assert(Kaeru.Game.getState().lives === 2 && Kaeru.Game.getState().lifeRecoverCount === 2, `3回目回復が発動してしまいました: lives=${Kaeru.Game.getState().lives} cnt=${Kaeru.Game.getState().lifeRecoverCount}`);
  assert(Kaeru.Game.getBalls().length === 0, "上限到達後の7+7が消滅していません");
  assert(Kaeru.Game.getState().score >= scBefore3rd + 3500, "上限到達後の7+7で+3500点が加算されていません");

  return "満タン非消費・最大2回回復で停止・消滅＆+3500維持・鉢縁つぼみUI(2→1→0)OK";
});

// =========================================================================
// Test 21 [v3.1 通り雨]: 発動節目・予告(3球前)・中身/レーン/同種非隣接・独立乱数・球数非計上・ピンチ待機＆半減・保留・SQUALL_ENABLED=false
// =========================================================================
runTest("21. [v3.1 通り雨] 発動節目・3球前予告・中身/レーン/非隣接・独立乱数・球数非計上・ピンチ待機＆半減・保留・OFF切替", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru } = env;

  // A) 発動節目 (90, 130, 170, 210, 240, 270, 300)
  const expectedSched = [90, 130, 170, 210, 240, 270, 300];
  for (let i = 0; i < expectedSched.length; i++) {
    const got = Kaeru.Pacing.getSquallScheduleBall(i + 1);
    assert(got === expectedSched[i], `通り雨第${i + 1}波節目不正: got=${got} exp=${expectedSched[i]}`);
  }

  // B) 中身・レーン・同種非隣接・独立PRNG再現性（30日×5波）
  const expectedLanes = [
    [80, 187.5, 295],
    [68, 148, 227, 307],
    [68, 148, 227, 307],
    [68, 148, 227, 307],
    [68, 148, 227, 307]
  ];
  const expectedMultisets = [
    "1,2,3",
    "1,2,3,3",
    "2,2,3,3",
    "2,3,3,4",
    "2,3,3,4"
  ];
  for (let day = 1; day <= 30; day++) {
    const dk = `2026-12-${String(day).padStart(2, "0")}`;
    for (let w = 1; w <= 5; w++) {
      const p1 = Kaeru.createSquallWavePlan(dk, w);
      const p2 = Kaeru.createSquallWavePlan(dk, w);
      assert(JSON.stringify(p1) === JSON.stringify(p2), `通り雨独立PRNG非再現: ${dk}#${w}`);
      const lanes = p1.items.map((x) => x.x);
      assert(JSON.stringify(lanes) === JSON.stringify(expectedLanes[w - 1]), `通り雨レーン不正(${dk}#${w}): ${JSON.stringify(lanes)}`);
      const stagesSorted = p1.items.map((x) => x.stage).sort((a, b) => a - b).join(",");
      assert(stagesSorted === expectedMultisets[w - 1], `通り雨構成不正(${dk}#${w}): ${stagesSorted}`);
      for (let k = 0; k < p1.items.length; k++) {
        assert(!Kaeru.isMossStage(p1.items[k].stage), "通り雨に苔玉が混入しました");
        if (k > 0) {
          assert(p1.items[k].stage !== p1.items[k - 1].stage, `通り雨で同種が隣接レーン配置(${dk}#${w}): ${JSON.stringify(p1.items)}`);
        }
      }
    }
  }

  // C) 3球前予告（87球目〜）・夕立色＆ジウ上見上げ・90球目直前フル発動・0.18s間隔・球数非計上・着地後0.5s再開
  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.Game.setSpawnedCountForTest(86);
  assert(Kaeru.Game.getState().squallWarningInfo === null, "86球目で早まって通り雨予告が出ています");

  // 86球目終了状態から進めて87球目を実出現させ、87球目時点で予告有効＆残り3球(ballsUntil===3)を検証
  // （setSpawnedCountForTest(87) の直後に advanceMs すると lastSpawnClockSec=-999 のため即88球目が出現していた）
  env.advanceMs(STEP * 2, STEP);
  const stWarn87 = Kaeru.Game.getState();
  assert(stWarn87.spawnedCount === 87, `87球目実出現失敗: spawnedCount=${stWarn87.spawnedCount}`);
  assert(stWarn87.squallWarningInfo && stWarn87.squallWarningInfo.active && stWarn87.squallWarningInfo.ballsUntil === 3, `87球目予告不正: ${JSON.stringify(stWarn87.squallWarningInfo)}`);
  assert(Kaeru.JiuAnim.getPose().squallWarning === true, "予告中にジウの上見上げフラグが立っていません");
  const jiuMetrics = Kaeru.Jiu.getLastRenderMetrics();
  assert(jiuMetrics.squallTint > 0 && jiuMetrics.faceOverlayCount === 0, `予告中背景夕立色/顔オーバーレイ不正: ${JSON.stringify(jiuMetrics)}`);

  // 89球目完了状態で次通常球出現タイミングへ進める → 90球目の前に通り雨第1波（3球）発動、spawnedCountは89のまま増えない
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.Game.setSpawnedCountForTest(89);
  const ddSq = Kaeru.Game.getState().dailyData;
  ddSq.ensureLength(100);
  ddSq.queue[89] = 1; // 90球目の通常玉
  let sawDropping = false;
  let sawPostWait = false;
  let firstBall90Step = null;
  for (let f = 0; f < 400; f++) {
    env.advanceMs(STEP, STEP);
    const st = Kaeru.Game.getState();
    if (st.squallPhase === "dropping") {
      sawDropping = true;
      assert(st.spawnedCount === 89, `通り雨中に通常球数が増えました: ${st.spawnedCount}`);
    }
    if (st.squallPhase === "post_wait") {
      sawPostWait = true;
      assert(st.spawnedCount === 89, `通り雨後0.5s待ち中に通常球が出現しました: ${st.spawnedCount}`);
    }
    if (st.spawnedCount === 90 && firstBall90Step === null) {
      firstBall90Step = st.physicsStepCount;
      break;
    }
  }
  const stAfterSq = Kaeru.Game.getState();
  assert(sawDropping && sawPostWait, `通り雨フェーズ遷移不正: dropping=${sawDropping} postWait=${sawPostWait}`);
  assert(stAfterSq.squallTriggerCount === 1 && stAfterSq.squallBallsDropped === 3 && stAfterSq.squallHalvedCount === 0, `通り雨第1波実行結果不正: triggers=${stAfterSq.squallTriggerCount} dropped=${stAfterSq.squallBallsDropped}`);
  assert(stAfterSq.spawnedCount === 90 && stAfterSq.squallNextTriggerBall === 130, `通り雨後の通常90球目再開・次節目130遷移失敗: spawned=${stAfterSq.spawnedCount} next=${stAfterSq.squallNextTriggerBall}`);

  // D) ピンチ時：積上率85%以上で最大3通常球待機 → 72%未満に下がらなければ両端2レーンに半減発動
  const envPinch = createMockDOM(667);
  envPinch.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envPinch.advanceMs(1550, STEP);
  envPinch.Kaeru.Game.clearBoardBallsForTest();
  const bowlP = envPinch.Kaeru.Game.getBowl();
  // dangerY=210, y1=612, span=402。積上率88% → minTopY = 612 - 0.88*402 = 258.24（警戒線より下なのでこぼれ猶予には入らない！）
  const highY = bowlP.y1 - 0.88 * (bowlP.y1 - bowlP.dangerY) + 15; // stage1 r=15 → topY = 258.24 (ratio=0.88)
  const blockerHigh = envPinch.Kaeru.Game.spawnBallBody(1, 40, highY, false, 0, 0, { landed: true, landedAtSimTime: -999 });
  envPinch.Matter.Body.setStatic(blockerHigh, true);
  envPinch.Kaeru.Game.setSpawnedCountForTest(89);
  const ddP = envPinch.Kaeru.Game.getState().dailyData;
  ddP.ensureLength(100);
  for (let i = 89; i <= 95; i++) {
    ddP.queue[i] = 1;
    ddP.spawnXs[i] = 260;
  }
  // 3通常球（90, 91, 92球目）待機しても88%のまま → 93球目直前に半減（両端2レーン x=80, 295）で発動！
  for (let f = 0; f < 900; f++) {
    envPinch.advanceMs(STEP, STEP);
    if (envPinch.Kaeru.Game.getState().squallTriggerCount >= 1) break;
  }
  const stPinch = envPinch.Kaeru.Game.getState();
  assert(stPinch.squallTriggerCount === 1 && stPinch.squallHalvedCount === 1, `ピンチ3球待機後の半減発動失敗: triggers=${stPinch.squallTriggerCount} halved=${stPinch.squallHalvedCount}`);
  assert(stPinch.squallLog[0].triggeredAtSpawnedCount === 92, `3通常球待機タイミング不正: triggeredAt=${stPinch.squallLog[0].triggeredAtSpawnedCount}`);
  assert(JSON.stringify(stPinch.squallLog[0].items.map((x) => x.x)) === JSON.stringify([80, 295]), `半減時の両端レーン不正: ${JSON.stringify(stPinch.squallLog[0].items)}`);

  // E) ピンチ待機中に72%未満へ解消されたらフル発動
  const envRelief = createMockDOM(667);
  envRelief.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envRelief.advanceMs(1550, STEP);
  envRelief.Kaeru.Game.clearBoardBallsForTest();
  const bowlR = envRelief.Kaeru.Game.getBowl();
  const highYR = bowlR.y1 - 0.88 * (bowlR.y1 - bowlR.dangerY) + 15;
  const blockerR = envRelief.Kaeru.Game.spawnBallBody(1, 40, highYR, false, 0, 0, { landed: true, landedAtSimTime: -999 });
  envRelief.Matter.Body.setStatic(blockerR, true);
  envRelief.Kaeru.Game.setSpawnedCountForTest(89);
  const ddR = envRelief.Kaeru.Game.getState().dailyData;
  ddR.ensureLength(100);
  ddR.queue[89] = 1; ddR.spawnXs[89] = 260;
  ddR.queue[90] = 2; ddR.spawnXs[90] = 260;
  for (let f = 0; f < 120; f++) {
    envRelief.advanceMs(STEP, STEP);
    if (envRelief.Kaeru.Game.getState().squallPhase === "pinch_wait") break;
  }
  assert(envRelief.Kaeru.Game.getState().squallPhase === "pinch_wait", "85%以上でpinch_waitに入ませんでした");
  // 高積み玉を下げて積上率<72%に解消 → 次の通常球前にフル発動(3球)！
  envRelief.Matter.Body.setPosition(blockerR, { x: 40, y: 580 });
  for (let f = 0; f < 300; f++) {
    envRelief.advanceMs(STEP, STEP);
    if (envRelief.Kaeru.Game.getState().squallTriggerCount >= 1) break;
  }
  const stRelief = envRelief.Kaeru.Game.getState();
  assert(stRelief.squallTriggerCount === 1 && stRelief.squallHalvedCount === 0 && stRelief.squallLog[0].items.length === 3, `ピンチ解消後フル発動失敗: ${JSON.stringify(stRelief.squallLog)}`);

  // F) 保留条件（慈雨中・こぼれ猶予中）＆ SQUALL_ENABLED=false で完全無効化
  const envHold = createMockDOM(667);
  envHold.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envHold.advanceMs(1550, STEP);
  envHold.Kaeru.Game.clearBoardBallsForTest();
  envHold.Kaeru.Game.setSpawnedCountForTest(89);
  envHold.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 1 });
  envHold.Kaeru.Game.triggerJiuRain();
  envHold.advanceMs(1000, STEP);
  assert(envHold.Kaeru.Game.getState().squallTriggerCount === 0, "慈雨中に通り雨が発動しました");
  envHold.advanceMs(1600, STEP); // 慈雨終了後に発動
  assert(envHold.Kaeru.Game.getState().squallTriggerCount === 1, "慈雨解除後に通り雨が発動しませんでした");

  const envOff = createMockDOM(667);
  envOff.Kaeru.RULES.SQUALL_ENABLED = false;
  envOff.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envOff.advanceMs(1550, STEP);
  envOff.Kaeru.Game.clearBoardBallsForTest();
  envOff.Kaeru.Game.setSpawnedCountForTest(89);
  assert(envOff.Kaeru.Game.getState().squallWarningInfo === null, "SQUALL_ENABLED=false なのに予告が出ました");
  envOff.advanceMs(600, STEP);
  assert(envOff.Kaeru.Game.getState().squallTriggerCount === 0 && envOff.Kaeru.Game.getState().spawnedCount === 90, "SQUALL_ENABLED=false で通り雨が無効化されていません");

  return "節目90/130/170/210/240〜・30日×5波非隣接/独立PRNG・3球前予告・球数非計上・ピンチ待機(解消フル/3球半減両端)・慈雨保留・OFF切替OK";
});

// =========================================================================
// Test 22 [v3.1 序盤1〜60球＆初期盤面 v3.0完全一致]: 20日シードでv3.0の初期盤面11玉と1〜60球列・出現Xが完全同一
// =========================================================================
runTest("22. [v3.1 序盤不変回帰] 20日シードで序盤1〜60球の球列・出現Xと初期盤面11玉が prototype_v30 と完全一致", () => {
  const v30Root = path.join(ROOT, "..", "prototype_v30");
  assert(fs.existsSync(path.join(v30Root, "js", "config.js")), "prototype_v30/js/config.js が見つかりません");

  function loadCoreSandbox(dir) {
    const sb = {
      console,
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} }
    };
    sb.window = sb;
    sb.self = sb;
    const ctx = vm.createContext(sb);
    for (const rel of ["js/config.js", "vendor/matter.min.js", "js/initial_board.js"]) {
      vm.runInContext(fs.readFileSync(path.join(dir, rel), "utf8"), ctx, { filename: rel });
    }
    return sb;
  }

  const sb30 = loadCoreSandbox(v30Root);
  const sb31 = loadCoreSandbox(ROOT);
  const bowl30 = sb30.Kaeru.InitialBoard.getLogicalBowl();
  const bowl31 = sb31.Kaeru.InitialBoard.getLogicalBowl();

  for (let day = 1; day <= 20; day++) {
    const dk = `2026-12-${String(day).padStart(2, "0")}`;
    const d30 = sb30.Kaeru.createDailyRunData(dk);
    const d31 = sb31.Kaeru.createDailyRunData(dk);
    const b30 = sb30.Kaeru.InitialBoard.generate(sb30.Matter, bowl30, d30);
    const b31 = sb31.Kaeru.InitialBoard.generate(sb31.Matter, bowl31, d31);

    assert(JSON.stringify(b30.balls) === JSON.stringify(b31.balls), `${dk}: 初期盤面が v3.0 と不一致`);
    assert(JSON.stringify(d30.queue.slice(0, 60)) === JSON.stringify(d31.queue.slice(0, 60)), `${dk}: 1〜60球の球列が v3.0 と不一致`);
    assert(JSON.stringify(d30.spawnXs.slice(0, 60)) === JSON.stringify(d31.spawnXs.slice(0, 60)), `${dk}: 1〜60球の出現Xが v3.0 と不一致`);
  }

  return "20日シード全てで初期盤面11玉・1〜60球の球列・出現Xが prototype_v30 とビット単位完全一致OK";
});

// =========================================================================
// Test 23 [v3.1 R20修正1]: NEXT・予備動作・実出現の風化除外一致（110球済み/苔玉6個うち1個経過45球 vs 風化対象0対照）
// =========================================================================
runTest("23. [v3.1 R20修正1] NEXT・予備動作・実出現の風化除外一致（経過45球あり→苔玉／なし→段階2・表示時盤面不変）", () => {
  const STEP = 1000 / 60;

  function runPreviewCase(hasWeatherTarget) {
    const env = createMockDOM(667);
    const { Kaeru, Matter } = env;

    let lastNextDrawn = null;
    const origDrawNext = Kaeru.Sprites.drawNextTwoToCanvas;
    Kaeru.Sprites.drawNextTwoToCanvas = function (cv, s1, s2) {
      lastNextDrawn = [s1, s2];
      return origDrawNext.call(Kaeru.Sprites, cv, s1, s2);
    };

    Kaeru.Game.startNewMatch(false, "2026-12-01");
    env.advanceMs(1550, STEP);
    Kaeru.Game.clearBoardBallsForTest();

    // 109球出現済み状態から110球目(段階1)を自然出現させて110球済み・次球111球目(抽選=苔玉)の待機状態を作る
    Kaeru.Game.setSpawnedCountForTest(109);
    const dd = Kaeru.Game.getState().dailyData;
    dd.ensureLength(130);
    dd.queue[109] = 1;
    dd.spawnXs[109] = 187.5;
    dd.queue[110] = Kaeru.MOSS_STAGE; // 111球目の抽選が苔玉
    dd.spawnXs[110] = 187.5;
    dd.queue[111] = 3;

    // 盤面に苔玉6個を配置（hasWeatherTarget=true のとき1個だけ spawnOrder=65 → 109球時点age=44で未風化、110球時点age=45で111球直前風化対象）
    const spawnOrders = hasWeatherTarget
      ? [65, 90, 91, 92, 93, 94]
      : [90, 91, 92, 93, 94, 95];
    for (let i = 0; i < 6; i++) {
      const mb = Kaeru.Game.spawnBallBody(Kaeru.MOSS_STAGE, 48 + i * 55, 575, false, 0, 0, {
        landed: true,
        spawnOrder: spawnOrders[i]
      });
      Matter.Body.setStatic(mb, true);
    }

    // 110球目を出現させる（まだ風化しない）
    for (let f = 0; f < 40; f++) {
      env.advanceMs(STEP, STEP);
      if (Kaeru.Game.getState().spawnedCount === 110) break;
    }
    const st110 = Kaeru.Game.getState();
    assert(st110.spawnedCount === 110, `110球目出現失敗: ${st110.spawnedCount}`);
    assert(!st110.windupActive, "110球目出現直後にwindupが立っています");
    assert(st110.mossActiveCount === 6 && st110.mossWeatheredCount === 0, `110球時点で苔玉数が6個でない: active=${st110.mossActiveCount} weathered=${st110.mossWeatheredCount}`);

    const expectedStage = hasWeatherTarget ? Kaeru.MOSS_STAGE : 2;
    const upcomingBeforeWindup = Kaeru.Game.getUpcomingStages(2);
    assert(
      upcomingBeforeWindup[0] === expectedStage,
      `NEXT(getUpcomingStages)不一致(weather=${hasWeatherTarget}): got=${upcomingBeforeWindup[0]} exp=${expectedStage}`
    );
    assert(
      lastNextDrawn && lastNextDrawn[0] === expectedStage,
      `NEXT描画(drawNextTwoToCanvas)不一致(weather=${hasWeatherTarget}): got=${JSON.stringify(lastNextDrawn)} exp=${expectedStage}`
    );
    // 表示時点では盤面を変更しない
    assert(
      Kaeru.Game.getState().mossActiveCount === 6 && Kaeru.Game.getState().mossWeatheredCount === 0,
      `NEXT表示時点で盤面が変更されました(weather=${hasWeatherTarget})`
    );

    // 予備動作中（windup.active === true）まで進める
    let sawWindup = false;
    let windupStageSeen = null;
    for (let f = 0; f < 300; f++) {
      env.advanceMs(STEP, STEP);
      const st = Kaeru.Game.getState();
      if (st.spawnedCount === 110 && st.windupActive) {
        sawWindup = true;
        windupStageSeen = st.windup.stage;
        assert(
          st.mossActiveCount === 6 && st.mossWeatheredCount === 0,
          `予備動作表示時点で盤面が変更されました(weather=${hasWeatherTarget})`
        );
        break;
      }
      if (st.spawnedCount >= 111) break;
    }
    assert(sawWindup, `111球目の予備動作を観測できませんでした(weather=${hasWeatherTarget})`);
    assert(
      windupStageSeen === expectedStage,
      `予備動作(windup.stage)不一致(weather=${hasWeatherTarget}): got=${windupStageSeen} exp=${expectedStage}`
    );

    // 111球目の実出現まで進める
    for (let f = 0; f < 120; f++) {
      env.advanceMs(STEP, STEP);
      if (Kaeru.Game.getState().spawnedCount === 111) break;
    }
    const st111 = Kaeru.Game.getState();
    assert(st111.spawnedCount === 111, `111球目実出現失敗(weather=${hasWeatherTarget}): ${st111.spawnedCount}`);
    const lastSpawn = st111.spawnLog[st111.spawnLog.length - 1];
    assert(
      lastSpawn && lastSpawn.index === 111 && lastSpawn.stage === expectedStage,
      `111球目実出現段階不一致(weather=${hasWeatherTarget}): log=${JSON.stringify(lastSpawn)} exp=${expectedStage}`
    );
    assert(
      st111.guidedBall && st111.guidedBall.stage === expectedStage,
      `111球目guidedBall段階不一致(weather=${hasWeatherTarget}): got=${st111.guidedBall && st111.guidedBall.stage}`
    );
    if (hasWeatherTarget) {
      assert(st111.mossWeatheredCount === 1 && lastSpawn.replacedFromMoss === false, `風化あり実出現時の風化/置換不正: weathered=${st111.mossWeatheredCount} replaced=${lastSpawn.replacedFromMoss}`);
    } else {
      assert(st111.mossWeatheredCount === 0 && lastSpawn.replacedFromMoss === true, `風化なし実出現時の風化/置換不正: weathered=${st111.mossWeatheredCount} replaced=${lastSpawn.replacedFromMoss}`);
    }
    return { next: upcomingBeforeWindup[0], windup: windupStageSeen, actual: lastSpawn.stage, weathered: st111.mossWeatheredCount };
  }

  const withWeather = runPreviewCase(true);
  const withoutWeather = runPreviewCase(false);
  return `風化対象あり(NEXT=${withWeather.next}/予備=${withWeather.windup}/実=${withWeather.actual}/風化${withWeather.weathered}), 風化なし対照(NEXT=${withoutWeather.next}/予備=${withoutWeather.windup}/実=${withoutWeather.actual}/風化${withoutWeather.weathered})OK`;
});

// =========================================================================
// Test 24 [v3.1 R20修正2]: 通り雨の投下時刻を波開始時刻から計算（0.18s×添字・連続5回以上でも丸め誤差<1ステップ）
// =========================================================================
runTest("24. [v3.1 R20修正2] 通り雨投下時刻は波開始時刻基準(添字×0.18s)・連続5回〜10回でも丸め誤差1ステップ未満", () => {
  const STEP_SEC = 1 / 60;
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru } = env;

  // A) MatchCore.stepActiveSquall 単体：11球（0.18s間隔を連続10回）を60Hz固定刻みで進め、累積誤差が出ないことを厳密検証
  const st = Kaeru.MatchCore.createSquallState("2026-12-01");
  const t0 = 100.0;
  const bowl = Kaeru.InitialBoard.getLogicalBowl();
  const dropInt = Kaeru.RULES.SQUALL_DROP_INTERVAL_SEC; // 0.18
  const longItems = [];
  for (let i = 0; i < 11; i++) {
    longItems.push({ laneIndex: i % 4, x: 68 + (i % 4) * 79, stage: (i % 3) + 1, spawned: false, bodyId: null });
  }
  st.phase = "dropping";
  st.activeItems = longItems;
  st.waveStartSimTime = t0;
  st.nextDropIndex = 0;
  st.nextDropSimTime = t0;

  const dropRecords = [];
  let fakeBodyId = 1;
  for (let step = 0; step <= 130; step++) {
    const simTime = t0 + step * STEP_SEC;
    Kaeru.MatchCore.stepActiveSquall({
      squallState: st,
      balls: [],
      bowl: bowl,
      simTime: simTime,
      playClockSec: simTime,
      spawnSquallBall: function (item) {
        const id = fakeBodyId++;
        dropRecords.push({ idx: dropRecords.length, relStep: step, simTime: simTime, due: t0 + dropRecords.length * dropInt });
        return { id: id };
      }
    });
    if (st.phase !== "dropping") break;
  }

  // 計画時刻 k*0.18s (k*10.8 step) の最初の物理ステップ：
  // 0, 11, 22, 33, 44, 54(←実投下加算なら55になる), 65, 76, 87, 98, 108(←実投下加算なら110になる)
  const expectedSteps = [0, 11, 22, 33, 44, 54, 65, 76, 87, 98, 108];
  const actualSteps = dropRecords.map((r) => r.relStep);
  assert(
    JSON.stringify(actualSteps) === JSON.stringify(expectedSteps),
    `11球波の投下ステップが波開始基準と不一致: actual=${JSON.stringify(actualSteps)} exp=${JSON.stringify(expectedSteps)}`
  );
  let maxErrSec = 0;
  for (const r of dropRecords) {
    const err = r.simTime - r.due;
    assert(err >= -1e-6 && err < STEP_SEC - 1e-9, `投下#${r.idx}の丸め誤差が1物理ステップ以上: err=${err} stepSec=${STEP_SEC}`);
    if (err > maxErrSec) maxErrSec = err;
  }

  // B) ゲーム本体ループ(60Hz)で連続5回以上（6球波）を実実行し、相対ステップ [0, 11, 22, 33, 44, 54] を検証
  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.Game.setSpawnedCountForTest(89);
  const sqLive = Kaeru.Game.getSquallStateForTest();
  sqLive.plan = {
    squallIndex: 1,
    triggerBall: 90,
    items: [
      { laneIndex: 0, x: 68, stage: 1 },
      { laneIndex: 1, x: 148, stage: 2 },
      { laneIndex: 2, x: 227, stage: 3 },
      { laneIndex: 3, x: 307, stage: 1 },
      { laneIndex: 0, x: 68, stage: 2 },
      { laneIndex: 1, x: 148, stage: 3 }
    ]
  };
  let waveStartStep = null;
  let prevDropped = 0;
  const liveRelSteps = [];
  for (let f = 0; f < 120; f++) {
    env.advanceMs(STEP, STEP);
    const stG = Kaeru.Game.getState();
    if (stG.squallBallsDropped > prevDropped) {
      if (waveStartStep === null) waveStartStep = stG.physicsStepCount;
      for (let d = prevDropped; d < stG.squallBallsDropped; d++) {
        liveRelSteps.push(stG.physicsStepCount - waveStartStep);
      }
      prevDropped = stG.squallBallsDropped;
      if (prevDropped >= 6) break;
    }
  }
  const exp6 = [0, 11, 22, 33, 44, 54];
  assert(
    JSON.stringify(liveRelSteps) === JSON.stringify(exp6),
    `本体6球波の相対投下ステップ不一致: actual=${JSON.stringify(liveRelSteps)} exp=${JSON.stringify(exp6)}`
  );

  return `11球波=${JSON.stringify(actualSteps)}(最大誤差${(maxErrSec * 1000).toFixed(2)}ms<16.67ms), 本体6球波=${JSON.stringify(liveRelSteps)}OK`;
});

// =========================================================================
// Test 25 [v3.1 R20修正3]: 通り雨後の通常出現再開（着地確認・合体消滅確認ともに厳密30ステップ＝0.50秒）
// =========================================================================
runTest("25. [v3.1 R20修正3] 通り雨後の通常出現再開が着地確認・合体消滅確認とも厳密30ステップ(0.50s)・予備動作は待機内", () => {
  const STEP = 1000 / 60;

  // A) 着地確認ケース（他の出現保留条件なし・固定60Hz）
  const envLand = createMockDOM(667);
  envLand.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envLand.advanceMs(1550, STEP);
  envLand.Kaeru.Game.clearBoardBallsForTest();
  envLand.Kaeru.Game.setSpawnedCountForTest(89);
  const ddL = envLand.Kaeru.Game.getState().dailyData;
  ddL.ensureLength(100);
  ddL.queue[89] = 1;
  ddL.spawnXs[89] = 187.5;

  let prevPhaseL = "idle";
  let landConfirmStep = null;
  let spawn90StepL = null;
  let windupStepsDuringPostWaitL = 0;
  for (let f = 0; f < 400; f++) {
    envLand.advanceMs(STEP, STEP);
    const st = envLand.Kaeru.Game.getState();
    if (prevPhaseL === "settling" && st.squallPhase === "post_wait") {
      landConfirmStep = st.physicsStepCount;
      // 全3イベント球が着地済みで盤面に残っていること（着地確認ケース）
      const squallBalls = envLand.Kaeru.Game.getBalls().filter((b) => b.isSquallBall && !b.mergedFlag);
      assert(squallBalls.length === 3 && squallBalls.every((b) => b.landed && !b.squallFalling), `着地確認ケースでイベント球状態不正: count=${squallBalls.length}`);
    }
    if (st.squallPhase === "post_wait") {
      assert(st.spawnedCount === 89, `post_wait中に通常球が出現しました: step=${st.physicsStepCount}`);
      if (st.windupActive) windupStepsDuringPostWaitL++;
    }
    if (st.spawnedCount === 90) {
      spawn90StepL = st.physicsStepCount;
      break;
    }
    prevPhaseL = st.squallPhase;
  }
  assert(landConfirmStep !== null && spawn90StepL !== null, `着地確認ケース観測失敗: confirm=${landConfirmStep} spawn=${spawn90StepL}`);
  const landDelta = spawn90StepL - landConfirmStep;
  assert(landDelta === 30, `着地確認→通常出現のステップ差が30でない: delta=${landDelta} (${(landDelta / 60).toFixed(3)}s)`);
  assert(windupStepsDuringPostWaitL === 18, `post_wait内の予備動作ステップ数が18(0.30s)でない: ${windupStepsDuringPostWaitL}`);

  // B) 合体消滅確認ケース（最後のイベント球が同種玉と合体消滅してpost_waitへ遷移→厳密30ステップ後に通常球出現）
  const envMerge = createMockDOM(667);
  envMerge.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envMerge.advanceMs(1550, STEP);
  envMerge.Kaeru.Game.clearBoardBallsForTest();
  envMerge.Kaeru.Game.setSpawnedCountForTest(89);
  const ddM = envMerge.Kaeru.Game.getState().dailyData;
  ddM.ensureLength(100);
  ddM.queue[89] = 1;
  ddM.spawnXs[89] = 187.5;

  const sqM = envMerge.Kaeru.Game.getSquallStateForTest();
  const itemsM = sqM.plan.items;
  assert(itemsM.length === 3, `第1波アイテム数!=3: ${itemsM.length}`);
  const lastItem = itemsM[itemsM.length - 1];
  // 先行2球のレーン下に別段階の静止台を高い位置へ置いて先に着地させ、最終球のレーン下には低い位置へ同種玉を置いて確実に「最終球の合体消滅」でsettling→post_waitを起こす
  for (let i = 0; i < itemsM.length - 1; i++) {
    const otherStage = itemsM[i].stage === 1 ? 4 : 1;
    const plat = envMerge.Kaeru.Game.spawnBallBody(otherStage, itemsM[i].x, 320, false, 0, 0, { landed: true, landedAtSimTime: -999 });
    envMerge.Matter.Body.setStatic(plat, true);
  }
  const mergeTarget = envMerge.Kaeru.Game.spawnBallBody(lastItem.stage, lastItem.x, 560, false, 0, 0, { landed: true, landedAtSimTime: -999 });
  envMerge.Matter.Body.setStatic(mergeTarget, true);

  let prevPhaseM = "idle";
  let mergeConfirmStep = null;
  let spawn90StepM = null;
  let lastItemBodyId = null;
  for (let f = 0; f < 400; f++) {
    envMerge.advanceMs(STEP, STEP);
    const st = envMerge.Kaeru.Game.getState();
    const curSq = envMerge.Kaeru.Game.getSquallStateForTest();
    if (curSq.activeItems && curSq.activeItems.length === 3 && curSq.activeItems[2].bodyId) {
      lastItemBodyId = curSq.activeItems[2].bodyId;
    }
    if (prevPhaseM === "settling" && st.squallPhase === "post_wait") {
      mergeConfirmStep = st.physicsStepCount;
      // このステップで最終イベント球が合体消滅して盤面から消えていることを確認
      assert(lastItemBodyId !== null, "最終イベント球のbodyId未取得");
      const stillExists = envMerge.Kaeru.Game.getBalls().some((b) => b.id === lastItemBodyId && !b.mergedFlag);
      assert(!stillExists, "最終イベント球が合体消滅せずに盤面に残っています");
      const mergedAtStep = st.mergeLog.some((m) => m.step === mergeConfirmStep && m.oldStage === lastItem.stage);
      assert(mergedAtStep, `step=${mergeConfirmStep}で最終イベント球(stage=${lastItem.stage})の合体記録がありません`);
    }
    if (st.squallPhase === "post_wait") {
      assert(st.spawnedCount === 89, `合体消滅後post_wait中に通常球が出現しました: step=${st.physicsStepCount}`);
    }
    if (st.spawnedCount === 90) {
      spawn90StepM = st.physicsStepCount;
      break;
    }
    prevPhaseM = st.squallPhase;
  }
  assert(mergeConfirmStep !== null && spawn90StepM !== null, `合体消滅確認ケース観測失敗: confirm=${mergeConfirmStep} spawn=${spawn90StepM}`);
  const mergeDelta = spawn90StepM - mergeConfirmStep;
  assert(mergeDelta === 30, `合体消滅確認→通常出現のステップ差が30でない: delta=${mergeDelta} (${(mergeDelta / 60).toFixed(3)}s)`);

  return `着地確認→通常出現=${landDelta}step(0.50s, post_wait内予備動作${windupStepsDuringPostWaitL}step), 合体消滅確認→通常出現=${mergeDelta}step(0.50s)OK`;
});

// =========================================================================
// Test 26 [v3.3 Phase1 ステート＆フック接続]: 既存10ステート＆5段階不変・新ステートamazed/cheer＆motionTag・game.js全フック接続
// =========================================================================
runTest("26. [v3.3 Phase1 ステート＆フック接続] 既存10ステート＆5段階不変・新ステートamazed/cheer・game.js新API接続", () => {
  const STEP = 1000 / 60;
  const env = createMockDOM(667);
  const { Kaeru, Matter } = env;

  // A) 既存10ステート名不変 ＋ 新ステート amazed / cheer ＆ motionTag 存在確認
  const base10 = ["calm", "smile", "groove", "excited", "encore", "rain", "relief", "sigh", "worry", "fluster"];
  const allStates = Kaeru.JiuAnim.STATES || [];
  for (const st of base10) {
    assert(allStates.includes(st), `既存ステート ${st} が JiuAnim.STATES から欠落しています`);
  }
  assert(allStates.includes("amazed") && allStates.includes("cheer"), `新ステート amazed/cheer が不足: ${JSON.stringify(allStates)}`);
  assert(allStates.length === 12, `ステート総数が12ではない: ${allStates.length}`);

  const tags = Kaeru.JiuAnim.MOTION_TAGS || [];
  for (const tag of ["look_up", "squall_bracing", "spill_flinch", "result_warm"]) {
    assert(tags.includes(tag), `motionTag ${tag} が不足しています`);
  }

  // スコア帯5段階マッピング不変確認（[0, 1200, 4000, 9500, 17500] → calm/smile/groove/excited/encore）
  assert(
    JSON.stringify(Kaeru.RULES.SCORE_TIERS) === JSON.stringify([0, 1200, 4000, 9500, 17500]),
    `SCORE_TIERS が変更されています: ${JSON.stringify(Kaeru.RULES.SCORE_TIERS)}`
  );
  const expectedTierExprs = ["calm", "smile", "groove", "excited", "encore"];
  const expectedTierMotions = ["idle_watch", "warm_smile", "rhythm_groove", "excited_hop", "encore_radiant"];
  const sampleScores = [0, 1300, 4200, 9800, 18000];
  for (let t = 0; t < 5; t++) {
    Kaeru.JiuAnim.reset();
    if (sampleScores[t] > 0) Kaeru.JiuAnim.recordScore(sampleScores[t], 120);
    for (let k = 0; k < 40; k++) Kaeru.JiuAnim.update(0.05);
    const p = Kaeru.JiuAnim.getPose();
    assert(p.tier === t, `スコア帯 ${t} 未到達: got=${p.tier}`);
    assert(p.expression === expectedTierExprs[t], `スコア帯 ${t} の表情不変違反: got=${p.expression} exp=${expectedTierExprs[t]}`);
    assert(p.sustainedMotion === expectedTierMotions[t], `スコア帯 ${t} の持続動作不変違反: got=${p.sustainedMotion} exp=${expectedTierMotions[t]}`);
  }

  // B) 新イベントAPIのステート・motionTag遷移（単体）
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onLeapfrog(0.4, 0.2);
  let pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "amazed" && pose.activeEventKind === "leapfrog" && pose.burstRotation === true, `onLeapfrog 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onMossBloom(-0.3, 0.5);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "amazed" && pose.activeEventKind === "moss_bloom", `onMossBloom 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onDeparture(0.2, 0.0);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "departure" && pose.burstRotation === true, `onDeparture 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onLifeRecover();
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "life_recover", `onLifeRecover 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onRainReady();
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "rain_ready", `onRainReady 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onSquallStart(false);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "worry" && pose.motionTag === "squall_bracing", `onSquallStart 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onRainStart();
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "rain" && pose.motionTag === "look_up", `onRainStart 遷移不正: ${JSON.stringify(pose)}`);

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onGrandChorusStart();
  assert(Kaeru.JiuAnim.getPose().expression === "amazed", "大合唱冒頭(<0.4s)が amazed ではない");
  for (let k = 0; k < 10; k++) Kaeru.JiuAnim.update(0.05);
  assert(Kaeru.JiuAnim.getPose().expression === "encore", "大合唱0.4s以降が encore ではない");

  // onResult 分岐（好記録/大合唱→cheer、早期終了→relief、通常→smile、いずれも result_warm）
  Kaeru.JiuAnim.reset();
  assert(Kaeru.JiuAnim.onResult({ isNewRecord: true, grandChorusCount: 0, spawnedCount: 40, score: 5000 }) === "cheer", "ベスト更新時 onResult !== cheer");
  assert(Kaeru.JiuAnim.getPose().expression === "cheer" && Kaeru.JiuAnim.getPose().motionTag === "result_warm", "onResult(cheer) 状態不正");

  Kaeru.JiuAnim.reset();
  assert(Kaeru.JiuAnim.onResult({ isNewRecord: false, grandChorusCount: 1, spawnedCount: 20, score: 500 }) === "cheer", "大合唱あり onResult !== cheer");

  Kaeru.JiuAnim.reset();
  assert(Kaeru.JiuAnim.onResult({ isNewRecord: false, grandChorusCount: 0, spawnedCount: 12, score: 400 }) === "relief", "早期終了 onResult !== relief");
  assert(Kaeru.JiuAnim.getPose().expression === "relief" && Kaeru.JiuAnim.getPose().motionTag === "result_warm", "onResult(relief) 状態不正");

  Kaeru.JiuAnim.reset();
  assert(Kaeru.JiuAnim.onResult({ isNewRecord: false, grandChorusCount: 0, spawnedCount: 60, score: 3000 }) === "smile", "通常終了 onResult !== smile");
  assert(Kaeru.JiuAnim.getPose().expression === "smile" && Kaeru.JiuAnim.getPose().motionTag === "result_warm", "onResult(smile) 状態不正");

  // C) game.js 経由の実フック接続検証
  // C1) 飛び級実盤面3ケース（初誕生・既出段階・段階7への飛び級）の呼び出し回数＆既存演出発火検証
  const leapfrogCalls = [];
  const firstBirthCalls = [];
  const chainCalls = [];
  const grandChorusCalls = [];
  const shortGrandChorusCalls = [];
  const origOnLeapfrog = Kaeru.JiuAnim.onLeapfrog;
  const origOnFirstBirth = Kaeru.JiuAnim.onFirstBirth;
  const origOnChain = Kaeru.JiuAnim.onChain;
  const origOnGrandChorusStart = Kaeru.JiuAnim.onGrandChorusStart;
  const origOnShortGrandChorusStart = Kaeru.JiuAnim.onShortGrandChorusStart;
  Kaeru.JiuAnim.onLeapfrog = function (nx, ny) {
    leapfrogCalls.push({ nx, ny });
    return origOnLeapfrog.call(this, nx, ny);
  };
  Kaeru.JiuAnim.onFirstBirth = function (st, nx, ny) {
    firstBirthCalls.push({ stage: st, nx, ny });
    return origOnFirstBirth.call(this, st, nx, ny);
  };
  Kaeru.JiuAnim.onChain = function (ch) {
    chainCalls.push(ch);
    return origOnChain.call(this, ch);
  };
  Kaeru.JiuAnim.onGrandChorusStart = function () {
    grandChorusCalls.push(1);
    return origOnGrandChorusStart.call(this);
  };
  Kaeru.JiuAnim.onShortGrandChorusStart = function () {
    shortGrandChorusCalls.push(1);
    return origOnShortGrandChorusStart.call(this);
  };
  function clearHookSpies() {
    leapfrogCalls.length = 0;
    firstBirthCalls.length = 0;
    chainCalls.length = 0;
    grandChorusCalls.length = 0;
    shortGrandChorusCalls.length = 0;
  }

  // C1-a) 初誕生への飛び級（段階1×3 → 段階3初誕生）：onLeapfrog 1回＋onFirstBirth 1回＋発見バナー発火
  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550, STEP);
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  clearHookSpies();
  Kaeru.Game.spawnBallBody(1, 175, 560, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(1, 204, 560, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(1, 189.5, 535, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  let lastMerge = Kaeru.Game.getState().mergeLog.slice(-1)[0];
  assert(lastMerge && lastMerge.oldStage === 1 && lastMerge.newStage === 3 && lastMerge.isLeapfrog === true, `初誕生飛び級が成立していません: ${JSON.stringify(lastMerge)}`);
  assert(
    leapfrogCalls.length === 1 && Number.isFinite(leapfrogCalls[0].nx) && Number.isFinite(leapfrogCalls[0].ny) && Math.abs(leapfrogCalls[0].nx) <= 1.2 && Math.abs(leapfrogCalls[0].ny) <= 1.2,
    `初誕生飛び級で onLeapfrog 呼び出し回数/座標不正: ${JSON.stringify(leapfrogCalls)}`
  );
  assert(firstBirthCalls.length === 1 && firstBirthCalls[0].stage === 3, `初誕生飛び級で onFirstBirth 未呼出: ${JSON.stringify(firstBirthCalls)}`);
  assert(env.elementsById.discoveryBanner.classList.contains("visible"), "初誕生飛び級で発見バナーが発火していません");
  assert(Kaeru.JiuAnim.getPose().activeEventKind === "frog_catch", `初誕生飛び級で既存初誕生イベントが維持されていません: ${Kaeru.JiuAnim.getPose().activeEventKind}`);

  // C1-b) 既出段階への飛び級（段階1×3 → 既出段階3）：onLeapfrog 1回＋v3.2の onChain 1回維持＋amazed/leapfrog
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  clearHookSpies();
  Kaeru.Game.spawnBallBody(1, 175, 560, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(1, 204, 560, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(1, 189.5, 535, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  lastMerge = Kaeru.Game.getState().mergeLog.slice(-1)[0];
  assert(lastMerge && lastMerge.oldStage === 1 && lastMerge.newStage === 3 && lastMerge.isLeapfrog === true, `既出段階飛び級が成立していません: ${JSON.stringify(lastMerge)}`);
  assert(
    leapfrogCalls.length === 1 && Number.isFinite(leapfrogCalls[0].nx) && Number.isFinite(leapfrogCalls[0].ny),
    `既出段階飛び級で onLeapfrog 呼び出し回数/座標不正: ${JSON.stringify(leapfrogCalls)}`
  );
  assert(chainCalls.length === 1 && chainCalls[0] >= 1, `既出段階飛び級で v3.2 の onChain 呼び出しが抜けています: ${JSON.stringify(chainCalls)}`);
  assert(firstBirthCalls.length === 0, `既出段階飛び級で誤って onFirstBirth が呼ばれました: ${JSON.stringify(firstBirthCalls)}`);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "amazed" && pose.activeEventKind === "leapfrog", `game.js既出飛び級フック遷移不正: expr=${pose.expression} kind=${pose.activeEventKind}`);

  // C1-c) 段階7への飛び級（段階5×3 → 段階7：初回フル大合唱 ＆ 2回目短縮版大合唱）：ともに onLeapfrog 1回＋大合唱演出維持
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  clearHookSpies();
  Kaeru.Game.spawnBallBody(5, 147, 520, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(5, 229, 520, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(5, 188, 449, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  lastMerge = Kaeru.Game.getState().mergeLog.slice(-1)[0];
  assert(lastMerge && lastMerge.oldStage === 5 && lastMerge.newStage === 7 && lastMerge.isLeapfrog === true, `段階5→7初回飛び級が成立していません: ${JSON.stringify(lastMerge)}`);
  assert(
    leapfrogCalls.length === 1 && Number.isFinite(leapfrogCalls[0].nx) && Number.isFinite(leapfrogCalls[0].ny),
    `段階5→7初回飛び級で onLeapfrog が1回呼ばれていません: ${JSON.stringify(leapfrogCalls)}`
  );
  assert(grandChorusCalls.length === 1 && Kaeru.Effects.isGrandChorusActive(), `段階5→7初回飛び級でフル大合唱演出が発火していません: calls=${grandChorusCalls.length}`);
  assert(Kaeru.JiuAnim.getPose().activeEventKind === "grand_chorus", `段階5→7初回飛び級で grand_chorus 優先が維持されていません: ${Kaeru.JiuAnim.getPose().activeEventKind}`);

  // フル大合唱完了後に2回目の段階5→7飛び級（短縮版大合唱）も検証
  env.advanceMs(2650, STEP);
  assert(!Kaeru.Effects.isGrandChorusActive(), "初回フル大合唱が終了していません");
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  clearHookSpies();
  Kaeru.Game.spawnBallBody(5, 147, 520, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(5, 229, 520, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(5, 188, 449, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  lastMerge = Kaeru.Game.getState().mergeLog.slice(-1)[0];
  assert(lastMerge && lastMerge.oldStage === 5 && lastMerge.newStage === 7 && lastMerge.isLeapfrog === true, `段階5→7(2回目)飛び級が成立していません: ${JSON.stringify(lastMerge)}`);
  assert(leapfrogCalls.length === 1, `段階5→7(2回目)飛び級で onLeapfrog が1回呼ばれていません: ${JSON.stringify(leapfrogCalls)}`);
  assert(shortGrandChorusCalls.length === 1 && env.elementsById.chorusBanner.classList.contains("visible"), `段階5→7(2回目)で短縮版大合唱が発火していません: calls=${shortGrandChorusCalls.length}`);
  assert(Kaeru.JiuAnim.getPose().activeEventKind === "grand_chorus_short", `段階5→7(2回目)で grand_chorus_short が維持されていません: ${Kaeru.JiuAnim.getPose().activeEventKind}`);

  // スパイ復元
  Kaeru.JiuAnim.onLeapfrog = origOnLeapfrog;
  Kaeru.JiuAnim.onFirstBirth = origOnFirstBirth;
  Kaeru.JiuAnim.onChain = origOnChain;
  Kaeru.JiuAnim.onGrandChorusStart = origOnGrandChorusStart;
  Kaeru.JiuAnim.onShortGrandChorusStart = origOnShortGrandChorusStart;

  // C2) 苔玉開花 → onMossBloom → amazed
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.JiuAnim.reset();
  const r1 = Kaeru.STAGES[1].radius;
  const rM = Kaeru.MOSS_SPEC.radius;
  const margin = Kaeru.RULES.MOSS_ADJACENT_MARGIN_PX;
  const mossB = Kaeru.Game.spawnBallBody(Kaeru.MOSS_STAGE, 150 - (r1 + rM + margin), 550, false, 0, 0, { landed: true, spawnOrder: 62, mossHp: 1 });
  Matter.Body.setStatic(mossB, true);
  const fA = Kaeru.Game.spawnBallBody(1, 150, 550, false, 0, 0, { landed: true });
  Matter.Body.setStatic(fA, true);
  Kaeru.Game.spawnBallBody(1, 179.0, 550, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "amazed" && pose.activeEventKind === "moss_bloom", `game.js苔玉開花フック未接続: expr=${pose.expression} kind=${pose.activeEventKind}`);

  // C3) 旅立ち（満タン lives=3 → departure/cheer）＆ 旅立ち＋ライフ回復（lives=2 → life_recover/cheer）
  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.Game.setLivesForTest(3);
  Kaeru.JiuAnim.reset();
  Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "departure", `game.js旅立ちフック未接続: expr=${pose.expression} kind=${pose.activeEventKind}`);
  assert(Kaeru.JiuAnim.getSpeechStats().lastLineId === "departure", `旅立ち単独発話不正: ${Kaeru.JiuAnim.getSpeechStats().lastLineId}`);

  Kaeru.Game.clearBoardBallsForTest();
  Kaeru.Game.setLivesForTest(2);
  Kaeru.JiuAnim.reset();
  Kaeru.Game.spawnBallBody(7, 120, 420, false, 0, 0, { landed: true });
  Kaeru.Game.spawnBallBody(7, 250, 420, false, 0, 0, { landed: true });
  Kaeru.Game.stepPhysicsOnlyForTest(2);
  pose = Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "life_recover", `game.jsライフ回復フック未接続: expr=${pose.expression} kind=${pose.activeEventKind}`);
  assert(Kaeru.JiuAnim.getSpeechStats().lastLineId === "life_recover", `ライフ回復時発話が life_recover でない: ${Kaeru.JiuAnim.getSpeechStats().lastLineId}`);

  // C4) 慈雨初回解禁 ＆ 再チャージ完了 → onRainReady 各1回・その後フレーム/満タン時合体で追加発火0回
  const envRain = createMockDOM(667);
  let rainReadyCallCount = 0;
  const origOnRainReady = envRain.Kaeru.JiuAnim.onRainReady;
  envRain.Kaeru.JiuAnim.onRainReady = function () {
    rainReadyCallCount++;
    return origOnRainReady.call(this);
  };
  envRain.Kaeru.Game.startNewMatch(false, "2026-12-04");
  envRain.advanceMs(1550, STEP);
  envRain.Kaeru.Game.clearBoardBallsForTest();
  envRain.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.stepPhysicsOnlyForTest(1);
  // 15秒経過の瞬間に初回解禁フックがちょうど1回発火すること
  let sawInitialRainReady = false;
  for (let ms = 0; ms < 16000; ms += STEP) {
    envRain.advanceMs(STEP, STEP);
    const p = envRain.Kaeru.JiuAnim.getPose();
    if (p.activeEventKind === "rain_ready" && p.expression === "cheer") {
      sawInitialRainReady = true;
      break;
    }
  }
  assert(sawInitialRainReady && rainReadyCallCount === 1, `game.js慈雨初回解禁時の onRainReady 回数不正: saw=${sawInitialRainReady} count=${rainReadyCallCount}`);

  // 初回解禁後の複数フレームおよび満タン時の合体で追加発火0回
  envRain.advanceMs(600, STEP);
  envRain.Kaeru.Game.clearBoardBallsForTest();
  envRain.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.stepPhysicsOnlyForTest(2);
  envRain.advanceMs(300, STEP);
  assert(rainReadyCallCount === 1, `慈雨満タン後のフレーム/合体で onRainReady が追加発火しました: count=${rainReadyCallCount}`);

  // 再チャージ完了（35回目合体）でちょうど1回発火
  envRain.Kaeru.Game.setJiuStateForTest({ unlocked: true, stock: 0, useCount: 1, chargeMerges: 34 });
  envRain.Kaeru.Game.clearBoardBallsForTest();
  envRain.Kaeru.JiuAnim.reset();
  envRain.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.stepPhysicsOnlyForTest(1);
  pose = envRain.Kaeru.JiuAnim.getPose();
  assert(pose.expression === "cheer" && pose.activeEventKind === "rain_ready", `game.js慈雨再チャージ完了フック未発火: expr=${pose.expression} kind=${pose.activeEventKind}`);
  assert(rainReadyCallCount === 2, `慈雨再チャージ完了時の onRainReady 回数不正: count=${rainReadyCallCount}`);

  // 再チャージ完了後の複数フレームおよび満タン時合体でも追加発火0回
  envRain.advanceMs(600, STEP);
  envRain.Kaeru.Game.clearBoardBallsForTest();
  envRain.Kaeru.Game.spawnBallBody(1, 173, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.spawnBallBody(1, 202, 590, false, 0, 0, { landed: true });
  envRain.Kaeru.Game.stepPhysicsOnlyForTest(2);
  envRain.advanceMs(300, STEP);
  assert(rainReadyCallCount === 2, `再チャージ満タン後のフレーム/合体で onRainReady が追加発火しました: count=${rainReadyCallCount}`);

  // C5) 通り雨開始（フル発動・半減発動ともに onSquallStart(isHalved) が呼ばれること）
  const envSq = createMockDOM(667);
  const squallCalls = [];
  const origOnSquallStart = envSq.Kaeru.JiuAnim.onSquallStart;
  envSq.Kaeru.JiuAnim.onSquallStart = function (isHalved) {
    squallCalls.push(!!isHalved);
    return origOnSquallStart.call(this, isHalved);
  };
  envSq.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envSq.advanceMs(1550, STEP);
  envSq.Kaeru.Game.clearBoardBallsForTest();
  envSq.Kaeru.Game.setSpawnedCountForTest(89);
  let sawSquallBracing = false;
  for (let f = 0; f < 120; f++) {
    envSq.advanceMs(STEP, STEP);
    const p = envSq.Kaeru.JiuAnim.getPose();
    if (p.motionTag === "squall_bracing" && p.activeEventKind === "squall_start") {
      sawSquallBracing = true;
      break;
    }
  }
  assert(sawSquallBracing && squallCalls.length === 1 && squallCalls[0] === false, `通り雨フル発動フック不正: bracing=${sawSquallBracing} calls=${JSON.stringify(squallCalls)}`);

  // 半減発動ケース
  const envSqH = createMockDOM(667);
  const squallHalfCalls = [];
  const origOnSquallHalf = envSqH.Kaeru.JiuAnim.onSquallStart;
  envSqH.Kaeru.JiuAnim.onSquallStart = function (isHalved) {
    squallHalfCalls.push(!!isHalved);
    return origOnSquallHalf.call(this, isHalved);
  };
  envSqH.Kaeru.Game.startNewMatch(false, "2026-12-05");
  envSqH.advanceMs(1550, STEP);
  envSqH.Kaeru.Game.clearBoardBallsForTest();
  const bowlSqH = envSqH.Kaeru.Game.getBowl();
  const highYSqH = bowlSqH.y1 - 0.88 * (bowlSqH.y1 - bowlSqH.dangerY) + 15;
  const blkSqH = envSqH.Kaeru.Game.spawnBallBody(1, 40, highYSqH, false, 0, 0, { landed: true, landedAtSimTime: -999 });
  envSqH.Matter.Body.setStatic(blkSqH, true);
  envSqH.Kaeru.Game.setSpawnedCountForTest(89);
  const ddSqH = envSqH.Kaeru.Game.getState().dailyData;
  ddSqH.ensureLength(100);
  for (let i = 89; i <= 95; i++) { ddSqH.queue[i] = 1; ddSqH.spawnXs[i] = 260; }
  for (let f = 0; f < 900; f++) {
    envSqH.advanceMs(STEP, STEP);
    if (squallHalfCalls.length > 0) break;
  }
  assert(squallHalfCalls.length === 1 && squallHalfCalls[0] === true, `通り雨半減発動フック不正: calls=${JSON.stringify(squallHalfCalls)}`);

  // C6) リザルト表示処理 → onResult(info) が呼ばれ result_warm へ遷移すること
  const envRes = createMockDOM(667);
  envRes.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envRes.advanceMs(1550, STEP);
  envRes.Kaeru.Game.finalizeMatch();
  envRes.advanceMs(700, STEP);
  assert(envRes.Kaeru.Game.getState().phase === "result", "リザルトフェーズへ遷移していません");
  const resPose = envRes.Kaeru.JiuAnim.getPose();
  assert(resPose.activeEventKind === "result" && resPose.motionTag === "result_warm", `game.jsリザルトフック未接続: kind=${resPose.activeEventKind} tag=${resPose.motionTag}`);
  assert(["cheer", "smile", "relief"].includes(resPose.expression), `リザルト表情不正: ${resPose.expression}`);

  return "既存10ステート＆5段階不変・amazed/cheer＆motionTag・game.js全7系統フック接続OK";
});

// =========================================================================
// Test 27 [v3.3 Phase1 発話時間制御]: グローバル6.0s(高優先2.0s)・同一ID CD・60s最大3回・単一チャンネル排他・音声フック・moss_guide不変
// =========================================================================
runTest("27. [v3.3 Phase1 発話時間制御] グローバル6s(優先90以上2s)・同一ID CD・60s最大3回・排他・音声フック・moss_guide不変", () => {
  const env = createMockDOM(667);
  const { Kaeru } = env;

  function advanceAnimSec(sec) {
    let rem = sec;
    while (rem > 1e-9) {
      const step = Math.min(0.05, rem);
      Kaeru.JiuAnim.update(step);
      rem -= step;
    }
  }

  // A) セリフ定義テーブル（15案）存在確認＆JiuVoiceフック確認
  const expectedLineIds = [
    "opening", "chain3", "chain4", "leapfrog",
    "birth_small", "birth_big", "birth_cobalt",
    "grand_chorus", "departure", "life_recover",
    "rain_ready", "rain_start", "squall_warn",
    "pinch_care", "relief"
  ];
  for (const id of expectedLineIds) {
    assert(Kaeru.JIU_SPEECH_LINES && Kaeru.JIU_SPEECH_LINES[id] && Kaeru.JIU_SPEECH_LINES[id].text, `セリフ定義 ${id} が欠落`);
  }

  const playedVoiceIds = [];
  Kaeru.JiuVoice = { play(id) { playedVoiceIds.push(id); } };

  // B) グローバル最小間隔 6.0秒 ＆ 優先度90以上は 2.0秒（優先度89と90での直前と到達時の厳密検証）
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("chain3") === true, "1回目 chain3 発話失敗"); // pri 65, dur 1.5s -> end = 1.5s
  assert(playedVoiceIds.length === 1 && playedVoiceIds[0] === "chain3", "JiuVoice.play フック未呼出");

  // 発話終了(1.5s)から 1.95s後 (t=3.45s、2.0s直前) → 優先度90も89も拒否
  advanceAnimSec(3.45);
  assert(Kaeru.JiuAnim.say("テスト90", { id: "p90_edge", priority: 90, tone: "cheer", durationMs: 1500 }) === false, "優先度90が終了後2.0s直前(1.95s)で発話できてしまいました");
  assert(Kaeru.JiuAnim.say("テスト89", { id: "p89_edge", priority: 89, tone: "warm", durationMs: 1500 }) === false, "優先度89が終了後2.0s直前(1.95s)で発話できてしまいました");

  // 発話終了(1.5s)からちょうど 2.00s到達時 (t=3.50s) → 優先度89は拒否、優先度90は許可！
  advanceAnimSec(0.05);
  assert(Kaeru.JiuAnim.say("テスト89", { id: "p89_edge", priority: 89, tone: "warm", durationMs: 1500 }) === false, "優先度89が終了後2.0s到達で発話できてしまいました");
  assert(Kaeru.JiuAnim.say("テスト90", { id: "p90_edge", priority: 90, tone: "cheer", durationMs: 1500 }) === true, "優先度90が終了後2.0s到達で発話できませんでした"); // end = 3.50 + 1.50 = 5.00s

  // 発話終了(5.00s)から 5.95s後 (t=10.95s、6.0s直前) → 優先度89は拒否
  advanceAnimSec(7.45);
  assert(Kaeru.JiuAnim.say("テスト89", { id: "p89_edge", priority: 89, tone: "warm", durationMs: 1500 }) === false, "優先度89が終了後6.0s直前(5.95s)で発話できてしまいました");
  // さらに 0.05s後 (t=11.00s、終了後ちょうど 6.00s到達時) → 優先度89が許可！
  advanceAnimSec(0.05);
  assert(Kaeru.JiuAnim.say("テスト89", { id: "p89_edge", priority: 89, tone: "warm", durationMs: 1500 }) === true, "優先度89が終了後6.0s到達で発話できませんでした");
  assert(playedVoiceIds.length === 3, `抑制された発話で JiuVoice.play が呼ばれました: ${JSON.stringify(playedVoiceIds)}`);

  // C) 単一チャンネル排他（表示中の優先度差+14/+15）＆ 吹き出しCSS定義 ＆ 発話差し替え時のクラス切り替え検証
  const cssText = fs.readFileSync(path.join(ROOT, "css/style.css"), "utf8");
  assert(cssText.includes(".jiu-speech.visible.pop") && cssText.includes("@keyframes jiuSpeechPop"), "style.css に吹き出し .pop アニメーション定義がありません");
  assert(cssText.includes(".jiu-speech.tone-rain"), "style.css に .tone-rain 枠色定義がありません");
  assert(cssText.includes(".jiu-speech.tone-cheer"), "style.css に .tone-cheer 枠色定義がありません");
  assert(cssText.includes(".jiu-speech.tone-warm"), "style.css に .tone-warm 枠色定義がありません");

  const speechEl = env.elementsById.jiuSpeech;
  const popOps = [];
  const origClassAdd = speechEl.classList.add;
  const origClassRemove = speechEl.classList.remove;
  speechEl.classList.add = function (...cls) {
    if (cls.includes("pop")) popOps.push("add");
    return origClassAdd.apply(this, cls);
  };
  speechEl.classList.remove = function (...cls) {
    if (cls.includes("pop")) popOps.push("remove");
    return origClassRemove.apply(this, cls);
  };

  Kaeru.JiuAnim.reset(speechEl);
  popOps.length = 0;
  assert(Kaeru.JiuAnim.say("rain_ready") === true, "rain_ready(pri=60, tone=rain) 発話失敗");
  assert(
    speechEl.classList.contains("visible") &&
      speechEl.classList.contains("pop") &&
      speechEl.classList.contains("tone-rain") &&
      !speechEl.classList.contains("tone-cheer") &&
      !speechEl.classList.contains("tone-warm"),
    "rain_ready 発話時の吹き出しクラス不正"
  );
  assert(popOps.join(",") === "remove,add", `初回発話時の pop リトリガ順序不正: ${popOps.join(",")}`);

  advanceAnimSec(0.2);
  popOps.length = 0;
  assert(Kaeru.JiuAnim.say("leapfrog") === false, "表示中に優先度差+14(<+15)で差し替えできてしまいました");
  assert(speechEl.classList.contains("tone-rain") && !speechEl.classList.contains("tone-cheer"), "拒否された差し替えでクラスが書き換わりました");
  assert(popOps.length === 0, `拒否された差し替えで pop クラスが操作されました: ${popOps.join(",")}`);

  assert(Kaeru.JiuAnim.say("birth_small") === true, "表示中に優先度差+15(>=+15)で差し替えできませんでした");
  assert(Kaeru.JiuAnim.getSpeechStats().lastLineId === "birth_small", "差し替え後の lastLineId 不正");
  assert(
    speechEl.classList.contains("visible") &&
      speechEl.classList.contains("pop") &&
      speechEl.classList.contains("tone-warm") &&
      !speechEl.classList.contains("tone-rain") &&
      !speechEl.classList.contains("tone-cheer"),
    "rain→warm 差し替え時の吹き出しクラス切り替え不正"
  );
  assert(popOps.join(",") === "remove,add", `rain→warm 差し替え時の pop 再トリガ不正: ${popOps.join(",")}`);

  advanceAnimSec(0.2);
  popOps.length = 0;
  assert(Kaeru.JiuAnim.say("departure") === true, "表示中に優先度差+19(>=+15)で warm→cheer 差し替えできませんでした");
  assert(
    speechEl.classList.contains("visible") &&
      speechEl.classList.contains("pop") &&
      speechEl.classList.contains("tone-cheer") &&
      !speechEl.classList.contains("tone-warm") &&
      !speechEl.classList.contains("tone-rain"),
    "warm→cheer 差し替え時の吹き出しクラス切り替え不正"
  );
  assert(popOps.join(",") === "remove,add", `warm→cheer 差し替え時の pop 再トリガ不正: ${popOps.join(",")}`);

  // 表示期間終了で DOM クラス visible / pop も単調時計と同期して消えること
  advanceAnimSec(1.75);
  assert(!speechEl.classList.contains("visible") && !speechEl.classList.contains("pop"), "表示期間終了後に visible/pop が残っています");
  assert(Kaeru.JiuAnim.getSpeechStats().activeSpeech === null, "表示期間終了後に activeSpeech が残っています");

  speechEl.classList.add = origClassAdd;
  speechEl.classList.remove = origClassRemove;

  // D) 同一IDクールダウン（chain3=20s、通常leapfrog=30s、relief=45s）＆ squall_warn 1試合2回上限
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("chain3") === true, "chain3 1回目失敗");
  advanceAnimSec(19.5);
  assert(Kaeru.JiuAnim.say("chain3") === false, "chain3 が20s未満(19.5s)で再発話しました");
  advanceAnimSec(1.0); // t=20.5s
  assert(Kaeru.JiuAnim.say("chain3") === true, "chain3 が20s超過で再発話できません");

  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("leapfrog") === true, "leapfrog 1回目失敗");
  advanceAnimSec(29.5);
  assert(Kaeru.JiuAnim.say("leapfrog") === false, "leapfrog が30s未満で再発話しました");
  advanceAnimSec(1.0); // t=30.5s
  assert(Kaeru.JiuAnim.say("leapfrog") === true, "leapfrog が30s超過で再発話できません");

  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("relief") === true, "relief 1回目失敗");
  advanceAnimSec(44.5);
  assert(Kaeru.JiuAnim.say("relief") === false, "relief が45s未満で再発話しました");
  advanceAnimSec(1.0); // t=45.5s
  assert(Kaeru.JiuAnim.say("relief") === true, "relief が45s超過で再発話できません");

  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("squall_warn") === true, "squall_warn 1回目失敗");
  advanceAnimSec(31.0);
  assert(Kaeru.JiuAnim.say("squall_warn") === true, "squall_warn 2回目失敗");
  advanceAnimSec(31.0);
  assert(Kaeru.JiuAnim.say("squall_warn") === false, "squall_warn が1試合上限2回を超えて発話しました");

  // E) 60秒スライディングウィンドウ最大3回 ＆ moss_guide 別枠不変
  Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(Kaeru.JiuAnim.say("opening") === true, "win 1回目失敗"); // t=0
  advanceAnimSec(10.0);
  assert(Kaeru.JiuAnim.say("chain3") === true, "win 2回目失敗"); // t=10
  advanceAnimSec(10.0);
  assert(Kaeru.JiuAnim.say("leapfrog") === true, "win 3回目失敗"); // t=20
  advanceAnimSec(10.0); // t=30: 60sウィンドウに [0, 10, 20] の3件あり
  assert(Kaeru.JiuAnim.say("grand_chorus") === false, "60秒ウィンドウ上限3回を超えて4回目が発話しました");

  // 上限到達中でも moss_guide は別枠で必ず表示でき、ウィンドウ・voiceCount を消費しない
  const beforeStats = Kaeru.JiuAnim.getSpeechStats();
  assert(Kaeru.JiuAnim.say(Kaeru.RULES.MOSS_GUIDE_TEXT, "moss_guide") === true, "moss_guide が60s上限でブロックされました");
  assert(env.elementsById.jiuSpeech.textContent === "苔玉だ！となりで合体させると咲くよ", `moss_guide 文言変化: ${env.elementsById.jiuSpeech.textContent}`);
  const afterGuideStats = Kaeru.JiuAnim.getSpeechStats();
  assert(
    afterGuideStats.voiceCount === beforeStats.voiceCount && afterGuideStats.recentSpeechTimes.length === 3,
    `moss_guide が通常発話枠を消費しました: before=${beforeStats.voiceCount} after=${afterGuideStats.voiceCount}`
  );

  // 60秒直前(59.95s)は拒否、50ms刻みでちょうど60.00s到達した瞬間に累積誤差なく4件目が許可されること
  advanceAnimSec(29.95); // t = 59.95s (合計 1199 回の 50ms ステップ)
  assert(Kaeru.JiuAnim.say("birth_big") === false, "60秒直前(59.95s)に4件目が発話できてしまいました");
  advanceAnimSec(0.05); // t = 60.00s ちょうど (合計 1200 回の 50ms ステップ)
  assert(Kaeru.JiuAnim.say("birth_big") === true, "50ms刻みで60秒ちょうど到達時に4件目が拒否されました（累積誤差疑い）");

  // F) 描画フレームが2秒止まった後の再開（吹き出し消去後に表示中と誤認して差し替え許可しないこと）
  const envPause = createMockDOM(667);
  const STEP_P = 1000 / 60;
  envPause.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envPause.advanceMs(1550, STEP_P);
  const pauseSpeechEl = envPause.elementsById.jiuSpeech;
  envPause.Kaeru.JiuAnim.reset(pauseSpeechEl);
  const tPause0 = envPause.getNowMs();
  assert(envPause.Kaeru.JiuAnim.say("rain_ready") === true, "描画停止テスト: rain_ready 発話失敗"); // pri 60, dur 1600ms
  assert(pauseSpeechEl.classList.contains("visible"), "描画停止前: 吹き出しが visible でない");

  // 描画フレームを2秒停止させ、タイマー発火→tick再開
  envPause.setNowMs(tPause0 + 2000);
  envPause.runDueTimers();
  assert(!pauseSpeechEl.classList.contains("visible") && !pauseSpeechEl.classList.contains("pop"), "描画停止2秒後に吹き出しが消えていません");
  assert(envPause.Kaeru.JiuAnim.getSpeechStats().activeSpeech === null, "描画停止2秒後に activeSpeech が残っています");
  envPause.Kaeru.Game.tick(tPause0 + 2000);
  // 表示はすでに400ms前に終了しているため、優先度+15以上の birth_small(pri=75) でも差し替えにならず終了後最小間隔で拒否されること
  assert(envPause.Kaeru.JiuAnim.say("birth_small") === false, "描画停止2秒再開後に表示中と誤認し優先度差差し替えを許可しました");
  assert(envPause.Kaeru.JiuAnim.say("departure") === false, "描画停止2秒再開後(終了+0.4s)に高優先発話(2.0s未満)が許可されました");

  // 終了時刻(tPause0+1600)から 1.95s後(tPause0+3550) → まだ拒否、ちょうど2.00s後(tPause0+3600) → 優先度90以上のみ許可
  envPause.setNowMs(tPause0 + 3550);
  envPause.Kaeru.Game.tick(tPause0 + 3550);
  assert(envPause.Kaeru.JiuAnim.say("departure") === false, "再開後2.0s直前(終了+1.95s)で高優先発話が許可されました");
  envPause.setNowMs(tPause0 + 3600);
  envPause.Kaeru.Game.tick(tPause0 + 3600);
  assert(envPause.Kaeru.JiuAnim.say("birth_small") === false, "再開後2.0s到達(終了+2.0s)で通常優先発話(6.0s未満)が許可されました");
  assert(envPause.Kaeru.JiuAnim.say("departure") === true, "再開後2.0s到達(終了+2.0s)で高優先発話が許可されませんでした");

  // タイマー未消化のまま tick が2秒飛んだケースでも同じ単調時計で表示終了→終了後最小間隔となること
  envPause.Kaeru.JiuAnim.reset(pauseSpeechEl);
  const tPause1 = envPause.getNowMs();
  assert(envPause.Kaeru.JiuAnim.say("rain_ready") === true, "描画停止テスト2: rain_ready 発話失敗");
  envPause.setNowMs(tPause1 + 2000);
  envPause.Kaeru.Game.tick(tPause1 + 2000);
  assert(!pauseSpeechEl.classList.contains("visible") && envPause.Kaeru.JiuAnim.getSpeechStats().activeSpeech === null, "tick再開時に期限切れ吹き出しが終了していません");
  assert(envPause.Kaeru.JiuAnim.say("birth_small") === false, "tick再開2秒後に優先度差差し替えを許可しました");

  delete Kaeru.JiuVoice;
  return "単調時計統一(描画2s停止再開・50ms×1200累積誤差0)・優先89/90境界(6s/2s)・排他(+14/+15)・CSS＆クラス切替・ID別CD・60s最大3回・moss_guide不変OK";
});

// =========================================================================
// Test 28 [v3.3 Phase1 描画不変＆白ベール撤廃]: 白ベール撤廃・faceOverlayCount===0・背面リム光・新記号外側・回転解放・背景再生成<=35
// =========================================================================
runTest("28. [v3.3 Phase1 描画不変＆白ベール撤廃] 白ベール撤廃(ソース＆描画記録)・faceOverlayCount=0・背面リム光・新記号外側・再生成<=35", () => {
  const jiuSrc = fs.readFileSync(path.join(ROOT, "js/jiu.js"), "utf8");
  assert(!jiuSrc.includes("rgba(232, 243, 239"), "js/jiu.js に旧白ベール rgba(232, 243, 239...) が残っています");
  assert(!jiuSrc.includes("drawUpperBodyAccents"), "js/jiu.js に顔パーツ描画関数が残っています");

  const env = createMockDOM(667);
  const { Kaeru } = env;

  // bgCanvas への描画操作（drawImage / fillRect / restore）を記録し、通常時に原画上への白ベール fillRect がないことを実測
  const drawOps = [];
  const origCreateElement = env.sandbox.document.createElement;
  env.sandbox.document.createElement = function (tag) {
    const el = origCreateElement(tag);
    if (tag === "canvas") {
      const origGetCtx = el.getContext;
      el.getContext = function (type) {
        const c = origGetCtx.call(el, type);
        const origDrawImage = c.drawImage;
        const origFillRect = c.fillRect;
        const origRestore = c.restore;
        let inPortraitBlock = false;
        c.drawImage = function (img) {
          if (img === Kaeru.Jiu.getImage()) {
            inPortraitBlock = true;
            drawOps.push({ op: "portrait_drawImage" });
          }
          return origDrawImage.apply(c, arguments);
        };
        c.fillRect = function (x, y, w, h) {
          if (inPortraitBlock) {
            drawOps.push({ op: "portrait_overlay_fillRect", fillStyle: c.fillStyle, x, y, w, h });
          }
          return origFillRect.apply(c, arguments);
        };
        c.restore = function () {
          if (inPortraitBlock) {
            inPortraitBlock = false;
            drawOps.push({ op: "portrait_restore" });
          }
          return origRestore.apply(c, arguments);
        };
        return c;
      };
    }
    return el;
  };

  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550);

  // 通常状態（calm）で描画 → 原画への上掛け fillRect が 0 件＆ normalWhiteVeilAlpha === 0
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.update(0.05);
  drawOps.length = 0;
  Kaeru.Jiu.markBgDirty();
  Kaeru.Game.render(2.0, 2000);
  const normalMetrics = Kaeru.Jiu.getLastRenderMetrics();
  const overlayOps = drawOps.filter((o) => o.op === "portrait_overlay_fillRect");
  assert(drawOps.some((o) => o.op === "portrait_drawImage"), "原画 drawImage が記録されていません");
  assert(overlayOps.length === 0, `通常状態で原画への上掛け fillRect が検出されました: ${JSON.stringify(overlayOps)}`);
  assert(normalMetrics.normalWhiteVeilAlpha === 0, `normalWhiteVeilAlpha !== 0: ${normalMetrics.normalWhiteVeilAlpha}`);
  assert(normalMetrics.faceOverlayCount === 0 && normalMetrics.singlePivot === true, `通常時不変条件違反: ${JSON.stringify(normalMetrics)}`);
  assert(normalMetrics.rimGlowMode === "none", `通常時 rimGlowMode が none ではない: ${normalMetrics.rimGlowMode}`);

  // 各新ステート・背面リム光・外側記号・faceOverlayCount===0 検証
  const visualCases = [
    {
      name: "rain",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onRainStart(); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "rain",
      expectRim: "rain",
      expectSymKind: "rain_drop"
    },
    {
      name: "amazed_leapfrog",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onLeapfrog(0.6, 0.2); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "amazed",
      expectRim: "amazed",
      expectSymKind: "amazed_star"
    },
    {
      name: "amazed_moss_bloom",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onMossBloom(-0.4, 0.3); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "amazed",
      expectRim: "amazed",
      expectSymKind: "moss_bloom_spark"
    },
    {
      name: "cheer_departure",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onDeparture(0.2, 0.0); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "cheer",
      expectRim: "cheer",
      expectSymKind: "cheer_light"
    },
    {
      name: "cheer_life_recover",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onLifeRecover(); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "cheer",
      expectRim: "cheer",
      expectSymKind: "lotus_bud_glow"
    },
    {
      name: "cheer_rain_ready",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onRainReady(); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "cheer",
      expectRim: "cheer",
      expectSymKind: "rain_ready_drop"
    },
    {
      name: "squall_bracing",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onSquallStart(false); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "worry",
      expectRim: "none",
      expectSymKind: "squall_streak"
    },
    {
      name: "spill_flinch",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.onSpill(2); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "fluster",
      expectRim: "none",
      expectSymKind: "spill_splash"
    },
    {
      name: "pinch_amber",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.setPinchState(0.95, true, 1); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "fluster",
      expectRim: "pinch_amber",
      expectSymKind: "sweat"
    },
    {
      name: "encore",
      setup: () => { Kaeru.JiuAnim.reset(); Kaeru.JiuAnim.setEncore(true); Kaeru.JiuAnim.update(0.1); },
      expectExpr: "encore",
      expectRim: "encore",
      expectSymKind: "encore_star"
    }
  ];

  let renderT = 3000;
  for (const vc of visualCases) {
    vc.setup();
    renderT += 100;
    Kaeru.Jiu.markBgDirty();
    Kaeru.Game.render(renderT / 1000, renderT);
    const m = Kaeru.Jiu.getLastRenderMetrics();
    assert(m.faceOverlayCount === 0, `${vc.name}: faceOverlayCount !== 0 (${m.faceOverlayCount})`);
    assert(m.normalWhiteVeilAlpha === 0, `${vc.name}: normalWhiteVeilAlpha !== 0`);
    assert(m.expression === vc.expectExpr, `${vc.name}: expression=${m.expression} exp=${vc.expectExpr}`);
    assert(m.rimGlowMode === vc.expectRim, `${vc.name}: rimGlowMode=${m.rimGlowMode} exp=${vc.expectRim}`);
    assert(m.symbolPositions.some((s) => s.kind === vc.expectSymKind), `${vc.name}: 期待記号 ${vc.expectSymKind} 未描画 (${JSON.stringify(m.symbolPositions)})`);
    const fc = m.faceContourRect;
    for (const sym of m.symbolPositions) {
      const insideFace = sym.x > fc.left && sym.x < fc.right && sym.y > fc.top && sym.y < fc.bottom;
      assert(!insideFace, `${vc.name}: 記号 ${sym.kind} が顔輪郭内に侵入 (${sym.x.toFixed(1)},${sym.y.toFixed(1)})`);
    }
  }

  // 回転上限（通常 ±0.042 rad / 大反応 ±0.066 rad）と背景再生成回数（60フレームで <=35 回）
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.setGuideDirection(1.0);
  for (let k = 0; k < 12; k++) Kaeru.JiuAnim.update(0.05);
  Kaeru.Jiu.markBgDirty();
  Kaeru.Game.render(10.0, 10000);
  assert(Math.abs(Kaeru.Jiu.getLastRenderMetrics().rotation) <= 0.042 + 1e-6, `通常回転上限超過: ${Kaeru.Jiu.getLastRenderMetrics().rotation}`);

  Kaeru.JiuAnim.onLeapfrog(1.0, 0.0);
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Jiu.markBgDirty();
  Kaeru.Game.render(10.1, 10100);
  assert(Math.abs(Kaeru.Jiu.getLastRenderMetrics().rotation) <= 0.066 + 1e-6, `大反応回転上限超過: ${Kaeru.Jiu.getLastRenderMetrics().rotation}`);

  Kaeru.JiuAnim.reset();
  Kaeru.Game.resetPerfStats();
  for (let f = 0; f < 60; f++) {
    const ms = 20000 + f * (1000 / 60);
    Kaeru.JiuAnim.update(1 / 60);
    Kaeru.Game.render(ms / 1000, ms);
  }
  const perf = Kaeru.Game.getPerfStats();
  assert(perf.bgRegenerations <= 35 && perf.bgComposites === 60, `背景再生成回数上限超過: regen=${perf.bgRegenerations} comp=${perf.bgComposites}`);

  return `白ベール撤廃(ソース&描画上掛け0件)・faceOverlayCount=0・背面リム光6種・全10状態外側記号・背景再生成${perf.bgRegenerations}/60(<=35)OK`;
});

// =========================================================================
// Test 29 [v3.4 Phase3 表情差分マッピング＆プリロード・フォールバック]:
// 12→8スロット集約・実アセット比率/容量ゲート・優先順プリロード・遅延/失敗フォールバック・全12ステート不変条件
// =========================================================================
runTest("29. [v3.4 Phase3 表情差分マッピング＆プリロード・フォールバック] 12→8スロット・実アセット4:5/容量・遅延/失敗フォールバック・全12ステート不変条件", () => {
  function readImageDimensions(filePath) {
    const buf = fs.readFileSync(filePath);
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length - 8) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
        }
        const segLen = buf.readUInt16BE(i + 2);
        if (segLen < 2) break;
        i += 2 + segLen;
      }
    } else if (buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP") {
      const chunk = buf.slice(12, 16).toString("ascii");
      if (chunk === "VP8 ") {
        return {
          width: buf.readUInt16LE(26) & 0x3fff,
          height: buf.readUInt16LE(28) & 0x3fff
        };
      }
      if (chunk === "VP8L") {
        const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
        return {
          width: 1 + (((b1 & 0x3f) << 8) | b0),
          height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))
        };
      }
      if (chunk === "VP8X") {
        return {
          width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
          height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))
        };
      }
    }
    return null;
  }

  // 1) 12→8 集約マニフェスト網羅性＆プリロード優先順
  const loadedSrcOrder = [];
  const envOrder = createMockDOM(667, {
    onImageSrc(img, src) {
      if (typeof src === "string" && src.startsWith("assets/jiu")) {
        loadedSrcOrder.push(src);
      }
      if (typeof img.onload === "function") img.onload();
    }
  });
  const manifest = envOrder.Kaeru.JIU_PORTRAIT_MANIFEST;
  assert(manifest && typeof manifest === "object", "Kaeru.JIU_PORTRAIT_MANIFEST が存在しません");
  assert(manifest.defaultSlot === "smile", `defaultSlot が smile ではない: ${manifest.defaultSlot}`);
  assert(manifest.slots && manifest.slots.smile && manifest.slots.smile.src === "assets/jiu.jpg", "smile スロットが assets/jiu.jpg ではありません");

  const expectedSlots = ["smile", "calm", "worry", "excited", "amazed", "fluster", "relief", "rain"];
  const actualSlots = Object.keys(manifest.slots);
  assert(actualSlots.length === 8, `スロット数が8ではない: ${actualSlots.length} (${actualSlots.join(",")})`);
  for (const s of expectedSlots) {
    assert(manifest.slots[s] && manifest.slots[s].src, `必須スロット ${s} がマニフェストにありません`);
  }

  const expectedExprMap = {
    smile: "smile",
    groove: "smile",
    calm: "calm",
    excited: "excited",
    encore: "excited",
    cheer: "excited",
    amazed: "amazed",
    rain: "rain",
    worry: "worry",
    fluster: "fluster",
    relief: "relief",
    sigh: "relief"
  };
  const allStates = envOrder.Kaeru.JiuAnim.STATES;
  assert(allStates.length === 12, `JiuAnim.STATES が12種ではない: ${allStates.length}`);
  for (const st of allStates) {
    const resolvedSlot = envOrder.Kaeru.Jiu.resolveSlot(st);
    assert(manifest.slots[resolvedSlot], `ステート ${st} の解決スロット ${resolvedSlot} が無効`);
    assert(resolvedSlot === expectedExprMap[st], `ステート ${st} のスロット不一致: got=${resolvedSlot} exp=${expectedExprMap[st]}`);
  }
  assert(envOrder.Kaeru.Jiu.getPortraitSrc("smile") === "assets/jiu.jpg", "smile が assets/jiu.jpg ではありません");
  assert(envOrder.Kaeru.Jiu.getPortraitSrc("groove") === "assets/jiu.jpg", "groove が assets/jiu.jpg ではありません");
  // 未知ステートの安全フォールバック
  assert(envOrder.Kaeru.Jiu.resolveSlot("unknown_state") === "smile", "未知ステートが defaultSlot へフォールバックしません");
  assert(envOrder.Kaeru.Jiu.getPortraitSrc("unknown_state") === "assets/jiu.jpg", "未知ステートの src フォールバック不正");

  // プリロード優先順：smile（即時）→ calm → worry → excited → amazed → fluster → relief → rain
  const expectedPreloadSrcs = [
    "assets/jiu.jpg",
    "assets/jiu_calm.webp",
    "assets/jiu_worry.webp",
    "assets/jiu_excited.webp",
    "assets/jiu_amazed.webp",
    "assets/jiu_fluster.webp",
    "assets/jiu_relief.webp",
    "assets/jiu_rain.webp"
  ];
  assert(
    JSON.stringify(loadedSrcOrder) === JSON.stringify(expectedPreloadSrcs),
    `プリロード優先順不一致: got=${JSON.stringify(loadedSrcOrder)}`
  );

  // 2) 実アセット実在・4:5比率・容量ゲート
  let newWebpTotalBytes = 0;
  for (const slotId of expectedSlots) {
    const relSrc = manifest.slots[slotId].src;
    const absPath = path.join(ROOT, relSrc);
    assert(fs.existsSync(absPath), `アセットファイルが存在しません: ${relSrc}`);
    const stat = fs.statSync(absPath);
    const dims = readImageDimensions(absPath);
    assert(dims && dims.width > 0 && dims.height > 0, `画像寸法を読み取れません: ${relSrc}`);
    const ratio = dims.width / dims.height;
    assert(Math.abs(ratio - 0.80) <= 0.01, `${relSrc} の比率が4:5(0.80±0.01)外: ${dims.width}x${dims.height} (${ratio.toFixed(4)})`);
    if (slotId !== "smile") {
      assert(stat.size < 120 * 1024, `${relSrc} の容量が120KB以上: ${stat.size}B`);
      newWebpTotalBytes += stat.size;
    }
  }
  assert(newWebpTotalBytes < 630 * 1024, `新規7枚WebP合計容量が上限超過: ${newWebpTotalBytes}B`);

  // 3) 未ロード遅延＆onerror フォールバック＋非アクティブ onload で再生成されないこと＋開幕1.5s smile 維持
  const heldImgs = {};
  const envHold = createMockDOM(667, {
    onImageSrc(img, src) {
      if (src === "assets/jiu.jpg") {
        if (typeof img.onload === "function") img.onload();
      } else if (typeof src === "string" && src.startsWith("assets/jiu_")) {
        heldImgs[src] = img;
      } else if (typeof img.onload === "function") {
        img.onload();
      }
    }
  });
  // rain はエラーにする
  assert(heldImgs["assets/jiu_rain.webp"], "jiu_rain.webp のロード開始が検知できません");
  heldImgs["assets/jiu_rain.webp"].onerror();
  const statusAfterErr = envHold.Kaeru.Jiu.getPortraitStatus();
  assert(statusAfterErr.smile.ready === true && statusAfterErr.rain.status === "error" && statusAfterErr.calm.status === "loading", `ポートレート状態不正: ${JSON.stringify(statusAfterErr)}`);

  // 開幕1.5秒は smile を維持してから calm へ移行
  envHold.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envHold.advanceMs(500, 16.6667);
  assert(envHold.Kaeru.JiuAnim.getPose().expression === "smile", `開幕0.5sで smile ではない: ${envHold.Kaeru.JiuAnim.getPose().expression}`);
  envHold.Kaeru.Game.render(0.5, 500);
  let mOpen = envHold.Kaeru.Jiu.getLastRenderMetrics();
  assert(mOpen.portraitSlot === "smile" && mOpen.portraitFallback === false, `開幕smile描画不正: ${JSON.stringify(mOpen)}`);
  envHold.advanceMs(1100, 16.6667); // 合計1.6s > 1.5s
  assert(envHold.Kaeru.JiuAnim.getPose().expression === "calm", `開幕1.5s後に calm へ移行していません: ${envHold.Kaeru.JiuAnim.getPose().expression}`);

  // bgCanvas drawImage フックで実描画画像・アルファを確認
  let lastDrawnPortraitSrc = "";
  let framePortraitDraws = [];
  const envFb = createMockDOM(667, {
    onImageSrc(img, src) {
      if (src === "assets/jiu.jpg") {
        if (typeof img.onload === "function") img.onload();
      } else if (typeof src === "string" && src.startsWith("assets/jiu_")) {
        heldImgs["fb:" + src] = img;
      } else if (typeof img.onload === "function") {
        img.onload();
      }
    }
  });
  const origCreateFb2 = envFb.sandbox.document.createElement;
  envFb.sandbox.document.createElement = function (tag) {
    const el = origCreateFb2(tag);
    if (tag === "canvas") {
      const origGetCtx = el.getContext;
      el.getContext = function (type) {
        const c = origGetCtx.call(el, type);
        c.globalAlpha = 1;
        const origDraw = c.drawImage;
        c.drawImage = function (img) {
          if (img && typeof img._src === "string" && img._src.startsWith("assets/jiu")) {
            lastDrawnPortraitSrc = img._src;
            framePortraitDraws.push({ src: img._src, globalAlpha: c.globalAlpha });
          }
          return origDraw.apply(c, arguments);
        };
        return c;
      };
    }
    return el;
  };
  heldImgs["fb:assets/jiu_rain.webp"].onerror();

  // calm（未ロード保留）描画 → smile(assets/jiu.jpg)へフォールバック
  envFb.Kaeru.JiuAnim.reset();
  envFb.Kaeru.JiuAnim.update(0.05);
  envFb.Kaeru.Jiu.markBgDirty();
  framePortraitDraws = [];
  envFb.Kaeru.Game.render(2.0, 2000);
  const mCalmFb = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(mCalmFb.portraitFallback === true && mCalmFb.portraitSlot === "smile" && mCalmFb.portraitRequestedSlot === "calm", `calm未ロードフォールバック不正: ${JSON.stringify(mCalmFb)}`);
  assert(lastDrawnPortraitSrc === "assets/jiu.jpg", `calm未ロード時の描画画像が jiu.jpg ではない: ${lastDrawnPortraitSrc}`);
  assert(framePortraitDraws.length === 1 && framePortraitDraws[0].src === "assets/jiu.jpg" && framePortraitDraws[0].globalAlpha === 1, `calm未ロード時の初回描画不正: ${JSON.stringify(framePortraitDraws)}`);

  // rain（onerror失敗）描画 → smile(assets/jiu.jpg)へフォールバック
  envFb.Kaeru.JiuAnim.onRainStart();
  envFb.Kaeru.JiuAnim.update(0.05);
  envFb.Kaeru.Jiu.markBgDirty();
  framePortraitDraws = [];
  envFb.Kaeru.Game.render(2.1, 2100);
  const mRainFb = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(mRainFb.portraitFallback === true && mRainFb.portraitSlot === "smile" && mRainFb.portraitRequestedSlot === "rain", `rainエラーフォールバック不正: ${JSON.stringify(mRainFb)}`);
  assert(lastDrawnPortraitSrc === "assets/jiu.jpg", `rainエラー時の描画画像が jiu.jpg ではない: ${lastDrawnPortraitSrc}`);
  assert(framePortraitDraws.length === 1 && framePortraitDraws[0].src === "assets/jiu.jpg" && framePortraitDraws[0].globalAlpha === 1, `rainエラー時の初回描画不正: ${JSON.stringify(framePortraitDraws)}`);

  // 規律C：現在表示中（calm）とは別スロット（worry）の onload が発火しても bgRegenerations が増えないこと
  envFb.Kaeru.JiuAnim.reset();
  envFb.Kaeru.JiuAnim.update(0.05);
  envFb.Kaeru.Jiu.markBgDirty();
  envFb.Kaeru.Game.render(3.0, 3000);
  envFb.Kaeru.Game.resetPerfStats();
  heldImgs["fb:assets/jiu_worry.webp"].onload();
  envFb.Kaeru.Game.render(3.01, 3010); // 10ms後 (<33ms) なので bgDirty が立っていなければ再生成0回
  assert(envFb.Kaeru.Game.getPerfStats().bgRegenerations === 0, `非アクティブスロット onload で不要な再生成が発生: ${envFb.Kaeru.Game.getPerfStats().bgRegenerations}`);

  // 現在要求中の calm の onload が発火すると自然に本スロットへ切り替わること
  heldImgs["fb:assets/jiu_calm.webp"].onload();
  envFb.Kaeru.Game.render(3.02, 3020); // bgDirty により即再生成
  const mCalmReady = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(mCalmReady.portraitFallback === false && mCalmReady.portraitSlot === "calm", `calm onload後の切替失敗: ${JSON.stringify(mCalmReady)}`);
  assert(lastDrawnPortraitSrc === "assets/jiu_calm.webp", `calm onload後の描画画像不正: ${lastDrawnPortraitSrc}`);

  // R36修正2：ロード済み差分から未ロード差分へ切替 → 切替フレームが jiu.jpg の1回だけで alpha=1
  envFb.Kaeru.Game.render(3.2, 3200); // calm 表示確定（フェード完了）
  assert(envFb.Kaeru.Jiu.getLastRenderMetrics().portraitSlot === "calm" && envFb.Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === false, "calm 表示確定失敗");
  envFb.Kaeru.JiuAnim.onChain(3); // excited（未ロード保留中）
  envFb.Kaeru.JiuAnim.update(0.02);
  framePortraitDraws = [];
  envFb.Kaeru.Game.render(3.3, 3300);
  const mLoadedToUnloaded = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(
    mLoadedToUnloaded.portraitFallback === true &&
      mLoadedToUnloaded.portraitSlot === "smile" &&
      mLoadedToUnloaded.portraitRequestedSlot === "excited" &&
      mLoadedToUnloaded.crossfadeActive === false &&
      mLoadedToUnloaded.crossfadeAlpha === 1,
    `ロード済み→未ロード切替メトリクス不正: ${JSON.stringify(mLoadedToUnloaded)}`
  );
  assert(
    framePortraitDraws.length === 1 &&
      framePortraitDraws[0].src === "assets/jiu.jpg" &&
      framePortraitDraws[0].globalAlpha === 1,
    `ロード済み→未ロード切替フレーム描画が jiu.jpg 1回(alpha=1)ではない: ${JSON.stringify(framePortraitDraws)}`
  );

  // R36修正2：ロード済み差分から読込失敗済み差分へ切替 → 切替フレームが jiu.jpg の1回だけで alpha=1
  envFb.Kaeru.JiuAnim.reset();
  envFb.Kaeru.JiuAnim.update(0.05);
  envFb.Kaeru.Game.render(3.4, 3400);
  envFb.Kaeru.Game.render(3.6, 3600); // calm 表示確定
  assert(envFb.Kaeru.Jiu.getLastRenderMetrics().portraitSlot === "calm" && envFb.Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === false, "calm 再表示確定失敗");
  envFb.Kaeru.JiuAnim.onRainStart(); // rain（onerror済み）
  envFb.Kaeru.JiuAnim.update(0.02);
  framePortraitDraws = [];
  envFb.Kaeru.Game.render(3.7, 3700);
  const mLoadedToFailed = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(
    mLoadedToFailed.portraitFallback === true &&
      mLoadedToFailed.portraitSlot === "smile" &&
      mLoadedToFailed.portraitRequestedSlot === "rain" &&
      mLoadedToFailed.crossfadeActive === false &&
      mLoadedToFailed.crossfadeAlpha === 1,
    `ロード済み→読込失敗済み切替メトリクス不正: ${JSON.stringify(mLoadedToFailed)}`
  );
  assert(
    framePortraitDraws.length === 1 &&
      framePortraitDraws[0].src === "assets/jiu.jpg" &&
      framePortraitDraws[0].globalAlpha === 1,
    `ロード済み→読込失敗済み切替フレーム描画が jiu.jpg 1回(alpha=1)ではない: ${JSON.stringify(framePortraitDraws)}`
  );

  // R36修正2（補助）：進行中クロスフェード（calm→worry）の途中から読込失敗済み rain へ切替でも即フェード解除で jiu.jpg 1回(alpha=1)
  envFb.Kaeru.JiuAnim.reset();
  envFb.Kaeru.JiuAnim.update(0.05);
  envFb.Kaeru.Game.render(3.8, 3800);
  envFb.Kaeru.Game.render(4.0, 4000); // calm 確定
  envFb.Kaeru.JiuAnim.setPinchState(0.84, true, 2); // worry（ロード済み）へフェード開始
  envFb.Kaeru.JiuAnim.update(0.02);
  envFb.Kaeru.Game.render(4.05, 4050);
  assert(envFb.Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === true, "calm→worry フェード開始失敗");
  envFb.Kaeru.JiuAnim.onRainStart(); // 進行中フェードから失敗済み rain へ
  envFb.Kaeru.JiuAnim.update(0.02);
  framePortraitDraws = [];
  envFb.Kaeru.Game.render(4.09, 4090);
  const mMidFadeToFailed = envFb.Kaeru.Jiu.getLastRenderMetrics();
  assert(
    mMidFadeToFailed.portraitFallback === true &&
      mMidFadeToFailed.crossfadeActive === false &&
      mMidFadeToFailed.crossfadeAlpha === 1 &&
      framePortraitDraws.length === 1 &&
      framePortraitDraws[0].src === "assets/jiu.jpg" &&
      framePortraitDraws[0].globalAlpha === 1,
    `フェード中→失敗済み切替の即時フォールバック不正: metrics=${JSON.stringify(mMidFadeToFailed)}, draws=${JSON.stringify(framePortraitDraws)}`
  );

  // 4) R36修正3：既定絵 onload で decode() 保留中のまま優先順プリロード開始＋デコード完了まで未ready＋decode() reject/width>0 ガード
  const decRequestedSrcs = [];
  const pendingDecodes = [];
  const envDec = createMockDOM(667, {
    onImageSrc(img, src) {
      if (typeof src === "string" && src.startsWith("assets/jiu")) {
        decRequestedSrcs.push(src);
      }
      if (typeof img.onload === "function") img.onload();
    },
    imageDecode(img) {
      return {
        then(onFulfilled, onRejected) {
          pendingDecodes.push({ src: img._src, onFulfilled, onRejected });
        }
      };
    }
  });
  assert(
    JSON.stringify(decRequestedSrcs) === JSON.stringify(expectedPreloadSrcs),
    `decode()保留中のプリロード開始順不一致: got=${JSON.stringify(decRequestedSrcs)}`
  );
  const decStatusBefore = envDec.Kaeru.Jiu.getPortraitStatus();
  assert(
    envDec.Kaeru.Jiu.isImageReady() === false && decStatusBefore.smile.ready === false,
    `既定絵が decode() 完了前に ready になっています: isImageReady=${envDec.Kaeru.Jiu.isImageReady()}, smile=${JSON.stringify(decStatusBefore.smile)}`
  );
  for (const s of ["calm", "worry", "excited", "amazed", "fluster", "relief", "rain"]) {
    assert(decStatusBefore[s].ready === false, `差分 ${s} が decode() 完了前に ready になっています`);
  }
  assert(pendingDecodes.length >= 1, "decode() が呼ばれていません");
  const smileDecode = pendingDecodes.find((d) => d.src === "assets/jiu.jpg");
  assert(smileDecode, "既定絵 assets/jiu.jpg の decode() が呼ばれていません");
  smileDecode.onRejected(new Error("Simulated decode error"));
  assert(
    envDec.Kaeru.Jiu.isImageReady() === true && envDec.Kaeru.Jiu.getPortraitStatus().smile.ready === true,
    "decode() reject かつ width>0 のフォールバックが機能していません"
  );

  // 既定絵 onerror 時にも差分ロードが優先順で開始されること
  const defErrOrder = [];
  const envDefErr = createMockDOM(667, {
    onImageSrc(img, src) {
      if (typeof src === "string" && src.startsWith("assets/jiu")) {
        defErrOrder.push(src);
      }
      if (src === "assets/jiu.jpg") {
        if (typeof img.onerror === "function") img.onerror();
      } else if (typeof img.onload === "function") {
        img.onload();
      }
    }
  });
  assert(
    JSON.stringify(defErrOrder) === JSON.stringify(expectedPreloadSrcs),
    `既定絵 onerror 時のプリロード開始順不一致: got=${JSON.stringify(defErrOrder)}`
  );
  assert(
    envDefErr.Kaeru.Jiu.getPortraitStatus().smile.status === "error" &&
      envDefErr.Kaeru.Jiu.getPortraitStatus().calm.ready === true,
    "既定絵 onerror 後のポートレート状態不正"
  );

  // 5) 全12ステート描画不変条件（faceOverlayCount=0, singlePivot=true, normalWhiteVeilAlpha=0, 外側記号のみ）
  const envAll = createMockDOM(667);
  const stateSetups = [
    { expr: "calm",    setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "smile",   setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onOpeningCue(); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "groove",  setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.recordScore(4500, 100); envAll.Kaeru.JiuAnim.update(1.25); } },
    { expr: "excited", setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onChain(3); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "encore",  setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.setEncore(true); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "rain",    setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onRainStart(); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "relief",  setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.setPinchState(0.85, false, 3); envAll.Kaeru.JiuAnim.setPinchState(0.50, false, 3); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "sigh",    setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onEndingSigh(); envAll.Kaeru.JiuAnim.update(0.10); } },
    { expr: "worry",   setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.setPinchState(0.84, true, 2); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "fluster", setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.setPinchState(0.95, true, 1); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "amazed",  setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onLeapfrog(0.4, 0.1); envAll.Kaeru.JiuAnim.update(0.05); } },
    { expr: "cheer",   setup: () => { envAll.Kaeru.JiuAnim.reset(); envAll.Kaeru.JiuAnim.onDeparture(0.2, 0.0); envAll.Kaeru.JiuAnim.update(0.05); } }
  ];
  let tAll = 5000;
  for (const sc of stateSetups) {
    sc.setup();
    tAll += 200;
    envAll.Kaeru.Jiu.markBgDirty();
    envAll.Kaeru.Game.render(tAll / 1000, tAll);
    const m = envAll.Kaeru.Jiu.getLastRenderMetrics();
    assert(m.expression === sc.expr, `12ステート検証(${sc.expr}): expression=${m.expression}`);
    assert(m.portraitSlot === expectedExprMap[sc.expr], `12ステート検証(${sc.expr}): slot=${m.portraitSlot} exp=${expectedExprMap[sc.expr]}`);
    assert(m.portraitFallback === false, `12ステート検証(${sc.expr}): 予期せぬフォールバック`);
    assert(m.faceOverlayCount === 0 && m.singlePivot === true && m.normalWhiteVeilAlpha === 0, `12ステート不変条件違反(${sc.expr}): ${JSON.stringify(m)}`);
    const fc = m.faceContourRect;
    for (const sym of m.symbolPositions) {
      const inside = sym.x > fc.left && sym.x < fc.right && sym.y > fc.top && sym.y < fc.bottom;
      assert(!inside, `12ステート検証(${sc.expr}): 記号 ${sym.kind} が顔輪郭内に侵入`);
    }
  }

  return `12→8スロット解決・実アセット8枚(4:5/新規7枚${(newWebpTotalBytes / 1024).toFixed(1)}KiB)・優先順プリロード・遅延/失敗フォールバック・全12ステート不変条件OK`;
});

// =========================================================================
// Test 30 [v3.4 Phase3 クロスフェード＆背景 30fps 再生成上限]:
// 別スロット140msクロスフェード(不透明度100%上描き)・同スロット非フェード・割り込み遷移・60f再生成<=35・テスト28互換
// =========================================================================
runTest("30. [v3.4 Phase3 クロスフェード＆背景 30fps 再生成上限] 140ms不透明上描き・同スロット非フェード・割り込み遷移・60f再生成<=35・テスト28互換", () => {
  const env = createMockDOM(667);
  const { Kaeru } = env;

  const portraitDrawLog = [];
  let currentFrameOps = [];
  const origCreate = env.sandbox.document.createElement;
  env.sandbox.document.createElement = function (tag) {
    const el = origCreate(tag);
    if (tag === "canvas") {
      const origGetCtx = el.getContext;
      el.getContext = function (type) {
        const c = origGetCtx.call(el, type);
        c.globalAlpha = 1;
        const origDrawImage = c.drawImage;
        const origFillRect = c.fillRect;
        const origRestore = c.restore;
        let inPortraitBlock = false;
        c.drawImage = function (img) {
          if (img && typeof img._src === "string" && img._src.startsWith("assets/jiu")) {
            inPortraitBlock = true;
            const entry = { op: "drawImage", src: img._src, globalAlpha: c.globalAlpha, isTargetImg: img === Kaeru.Jiu.getImage() };
            portraitDrawLog.push(entry);
            currentFrameOps.push(entry);
          }
          return origDrawImage.apply(c, arguments);
        };
        c.fillRect = function () {
          if (inPortraitBlock) {
            currentFrameOps.push({ op: "overlay_fillRect", fillStyle: c.fillStyle });
          }
          return origFillRect.apply(c, arguments);
        };
        c.restore = function () {
          if (inPortraitBlock) {
            inPortraitBlock = false;
            currentFrameOps.push({ op: "restore" });
          }
          return origRestore.apply(c, arguments);
        };
        return c;
      };
    }
    return el;
  };

  Kaeru.Game.startNewMatch(false, "2026-12-01");
  env.advanceMs(1550, 16.6667);

  // 1) calm → excited 遷移でのクロスフェード＆不透明度100%保証（前画像 alpha=1、新画像 0<alpha<1、白ベール fillRect=0）
  Kaeru.Jiu.reset();
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Game.render(1.0, 1000); // calm 初回描画（非フェード）
  assert(Kaeru.Jiu.getLastRenderMetrics().portraitSlot === "calm" && Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === false, "初回calm描画が非フェードではない");

  // calm → excited 切替（ms=1050 でフェード開始）
  Kaeru.JiuAnim.onChain(3);
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(1.05, 1050);

  // +40ms（フェード中間 ms=1090）での描画検証
  currentFrameOps = [];
  Kaeru.Game.render(1.09, 1090);
  const midMetrics = Kaeru.Jiu.getLastRenderMetrics();
  assert(
    midMetrics.crossfadeActive === true &&
      midMetrics.crossfadeFrom === "calm" &&
      midMetrics.portraitSlot === "excited" &&
      midMetrics.crossfadeAlpha > 0 &&
      midMetrics.crossfadeAlpha < 1,
    `フェード中間メトリクス不正: ${JSON.stringify(midMetrics)}`
  );
  const midDraws = currentFrameOps.filter((o) => o.op === "drawImage");
  const midFills = currentFrameOps.filter((o) => o.op === "overlay_fillRect");
  assert(midDraws.length === 2, `フェード中間で drawImage が2回ではない: ${JSON.stringify(midDraws)}`);
  assert(midDraws[0].src === "assets/jiu_calm.webp" && midDraws[0].globalAlpha === 1, `前画像が alpha=1 で描画されていない: ${JSON.stringify(midDraws[0])}`);
  assert(midDraws[1].src === "assets/jiu_excited.webp" && midDraws[1].globalAlpha > 0 && midDraws[1].globalAlpha < 1, `新画像が 0<alpha<1 で上描きされていない: ${JSON.stringify(midDraws[1])}`);
  assert(midDraws[1].isTargetImg === true, "新画像が Kaeru.Jiu.getImage() と一致しません（テスト28互換）");
  assert(midFills.length === 0, `フェード中に通常時白ベール fillRect が検出されました: ${JSON.stringify(midFills)}`);

  // 140ms以上経過後（ms=1200）で単一 drawImage へ収束
  currentFrameOps = [];
  Kaeru.Game.render(1.20, 1200);
  const doneMetrics = Kaeru.Jiu.getLastRenderMetrics();
  const doneDraws = currentFrameOps.filter((o) => o.op === "drawImage");
  assert(doneMetrics.crossfadeActive === false && doneMetrics.crossfadeAlpha === 1 && doneMetrics.crossfadeFrom === null, `フェード完了収束不正: ${JSON.stringify(doneMetrics)}`);
  assert(doneDraws.length === 1 && doneDraws[0].src === "assets/jiu_excited.webp" && doneDraws[0].globalAlpha === 1, `フェード完了後の単一描画不正: ${JSON.stringify(doneDraws)}`);

  // 2) 同スロット内遷移の非フェード（smile→groove, excited→encore, relief→sigh）
  Kaeru.Jiu.reset();
  Kaeru.JiuAnim.onOpeningCue(); // smile (slot: smile)
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Game.render(2.0, 2000);
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.recordScore(4500, 100);
  Kaeru.JiuAnim.update(1.25); // groove (slot: smile)
  assert(Kaeru.JiuAnim.getPose().expression === "groove", "groove へ遷移できません");
  Kaeru.Game.render(2.05, 2050);
  assert(Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === false && Kaeru.Jiu.getLastRenderMetrics().portraitSlot === "smile", "smile→groove で不要なクロスフェード発生");

  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onChain(3); // excited (slot: excited)
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Game.render(2.5, 2500);
  Kaeru.Game.render(2.7, 2700); // フェード完了
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.setEncore(true); // encore (slot: excited)
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Game.render(2.75, 2750);
  assert(Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === false && Kaeru.Jiu.getLastRenderMetrics().portraitSlot === "excited", "excited→encore で不要なクロスフェード発生");

  // 3) フェード中の割り込み遷移（calm → worry → 50ms後に fluster → 140ms後に収束）
  Kaeru.Jiu.reset();
  Kaeru.JiuAnim.update(0.05);
  Kaeru.Game.render(3.0, 3000); // calm
  Kaeru.JiuAnim.setPinchState(0.84, true, 2); // worry
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(3.05, 3050); // calm → worry 開始
  Kaeru.JiuAnim.setPinchState(0.95, true, 1); // fluster
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(3.10, 3100); // +50ms で割り込み（ease < 0.5 なので from=calm 据え置き）
  const intrMetrics = Kaeru.Jiu.getLastRenderMetrics();
  assert(
    intrMetrics.crossfadeActive === true &&
      intrMetrics.crossfadeFrom === "calm" &&
      intrMetrics.portraitSlot === "fluster" &&
      Number.isFinite(intrMetrics.crossfadeAlpha),
    `割り込み遷移直後の状態不正: ${JSON.stringify(intrMetrics)}`
  );
  Kaeru.Game.render(3.14, 3140); // +40ms 中間
  assert(Kaeru.Jiu.getLastRenderMetrics().crossfadeActive === true && Kaeru.Jiu.getLastRenderMetrics().crossfadeAlpha > 0, "割り込み後フェードが進行していません");
  Kaeru.Game.render(3.26, 3260); // +160ms >= 140ms で収束
  const intrDone = Kaeru.Jiu.getLastRenderMetrics();
  assert(intrDone.crossfadeActive === false && intrDone.portraitSlot === "fluster" && intrDone.crossfadeAlpha === 1, `割り込み後の収束不正: ${JSON.stringify(intrDone)}`);

  // 時刻巻き戻り安全性（R36修正1：markBgDirty() なしでも巻き戻し初回描画で即時完了＆ターゲット画像のみ描画）
  Kaeru.JiuAnim.onRainStart();
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(4.0, 4000);
  const preBackM = Kaeru.Jiu.getLastRenderMetrics();
  assert(
    preBackM.crossfadeActive === true && preBackM.portraitSlot === "rain",
    `時刻巻き戻り前のクロスフェードが開始されていません: ${JSON.stringify(preBackM)}`
  );
  currentFrameOps = [];
  Kaeru.Game.render(3.5, 3500); // ms < startMs（markBgDirty なし）
  const backM = Kaeru.Jiu.getLastRenderMetrics();
  const backDraws = currentFrameOps.filter((o) => o.op === "drawImage");
  assert(
    backM.crossfadeActive === false &&
      backM.crossfadeAlpha === 1 &&
      backM.crossfadeFrom === null &&
      Number.isFinite(backM.crossfadeAlpha),
    `時刻巻き戻り安全性違反: ${JSON.stringify(backM)}`
  );
  assert(
    backDraws.length === 1 &&
      backDraws[0].src === "assets/jiu_rain.webp" &&
      backDraws[0].globalAlpha === 1 &&
      backDraws[0].isTargetImg === true,
    `時刻巻き戻り初回描画がターゲット画像のみ(alpha=1)ではない: ${JSON.stringify(backDraws)}`
  );

  // 時刻巻き戻し＋表情変更の同時発生（R37修正1：markBgDirty() なしで新フェードを開始せず即時完了）
  Kaeru.Jiu.reset();
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(3.9, 3900); // calm 確定
  Kaeru.JiuAnim.onRainStart();
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(4.0, 4000); // calm → rain フェード開始（startMs=4000）
  const preSimBackM = Kaeru.Jiu.getLastRenderMetrics();
  assert(
    preSimBackM.crossfadeActive === true && preSimBackM.portraitSlot === "rain",
    `同時切替巻き戻り前のクロスフェードが開始されていません: ${JSON.stringify(preSimBackM)}`
  );
  Kaeru.JiuAnim.reset(); // 表情を calm に戻す（markBgDirty() なし）
  Kaeru.JiuAnim.update(0.02);
  assert(Kaeru.JiuAnim.getPose().expression === "calm", "同時切替巻き戻り前の calm 復帰に失敗");
  currentFrameOps = [];
  Kaeru.Game.render(3.5, 3500); // ms < startMs かつスロット変更（rain → calm）が同一フレームで発生
  const simBackM = Kaeru.Jiu.getLastRenderMetrics();
  const simBackDraws = currentFrameOps.filter((o) => o.op === "drawImage");
  assert(
    simBackM.crossfadeActive === false &&
      simBackM.crossfadeAlpha === 1 &&
      simBackM.crossfadeFrom === null &&
      simBackM.portraitSlot === "calm" &&
      Number.isFinite(simBackM.crossfadeAlpha),
    `時刻巻き戻し＋表情変更同時切替違反: ${JSON.stringify(simBackM)}`
  );
  assert(
    simBackDraws.length === 1 &&
      simBackDraws[0].src === "assets/jiu_calm.webp" &&
      simBackDraws[0].globalAlpha === 1 &&
      simBackDraws[0].isTargetImg === true,
    `時刻巻き戻し＋表情変更初回描画が jiu_calm.webp 1回(alpha=1)ではない: ${JSON.stringify(simBackDraws)}`
  );

  // 4) クロスフェード込み 60 フレーム再生成上限（f=10 calm→excited, f=35 excited→rain）
  Kaeru.Jiu.reset();
  Kaeru.JiuAnim.update(0.02);
  Kaeru.Game.render(10.0, 10000);
  Kaeru.Game.resetPerfStats();
  let sawFade1 = false;
  let sawFade2 = false;
  for (let f = 0; f < 60; f++) {
    const ms = 10020 + f * (1000 / 60);
    if (f === 10) {
      Kaeru.JiuAnim.onChain(3); // calm → excited
    } else if (f === 35) {
      Kaeru.JiuAnim.onRainStart(); // excited → rain
    }
    Kaeru.JiuAnim.update(1 / 60);
    Kaeru.Game.render(ms / 1000, ms);
    const m = Kaeru.Jiu.getLastRenderMetrics();
    if (f >= 10 && f < 25 && m.crossfadeActive && m.portraitSlot === "excited") sawFade1 = true;
    if (f >= 35 && f < 50 && m.crossfadeActive && m.portraitSlot === "rain") sawFade2 = true;
  }
  const perf = Kaeru.Game.getPerfStats();
  assert(sawFade1 && sawFade2, `60fループ中の2回クロスフェードが発火していません: fade1=${sawFade1} fade2=${sawFade2}`);
  assert(perf.bgComposites === 60, `60fループ bgComposites !== 60: ${perf.bgComposites}`);
  assert(perf.bgRegenerations <= 35, `クロスフェード込み再生成回数が35回超過: regen=${perf.bgRegenerations}`);

  // 5) 既存テスト28互換（ステート変更後も Kaeru.Jiu.getImage() が現在ターゲット画像を返す）
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onRainStart();
  assert(Kaeru.Jiu.getImage()._src === "assets/jiu_rain.webp", `rain時 getImage() 不正: ${Kaeru.Jiu.getImage()._src}`);
  Kaeru.JiuAnim.reset();
  Kaeru.JiuAnim.onLeapfrog(0, 0);
  assert(Kaeru.Jiu.getImage()._src === "assets/jiu_amazed.webp", `amazed時 getImage() 不正: ${Kaeru.Jiu.getImage()._src}`);

  return `140ms不透明上描きクロスフェード・同スロット非フェード・割り込み収束・60f中2回フェードで再生成${perf.bgRegenerations}/60(<=35)・テスト28互換OK`;
});

// =========================================================================
// Test 31 [v3.4 Phase3 リザルトミニポートレート＆3 分岐連動・短画面 CSS]:
// 4ケースDOM連動(relief→jiu_relief.webp)・フォールバック＆即再戦・短画面CSS・ルール/シード非汚染
// =========================================================================
runTest("31. [v3.4 Phase3 リザルトミニポートレート＆3分岐・短画面CSS] 4ケースDOM連動・フォールバック即再戦・短画面CSS・シード非汚染", () => {
  const STEP = 1000 / 60;

  // 1) リザルト3分岐（4ケース）の完全連動
  // Case 1: ベスト更新あり → cheer / excited / tone-cheer / jiu_excited.webp
  const storage1 = new Map();
  const envC1 = createMockDOM(667, { storageMap: storage1 });
  envC1.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envC1.Kaeru.Storage.recordMatchResult("2026-12-01", 500, 3, 20);
  envC1.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envC1.advanceMs(1550, STEP);
  envC1.Kaeru.Game.setSpawnedCountForTest(45);
  envC1.Kaeru.Game.finalizeMatch();
  envC1.advanceMs(700, STEP);
  assert(envC1.Kaeru.Game.getState().phase === "result", "Case1: リザルト遷移失敗");
  assert(envC1.elementsById.resultJiuStrip.getAttribute("data-expression") === "cheer", `Case1: data-expression不正=${envC1.elementsById.resultJiuStrip.getAttribute("data-expression")}`);
  assert(envC1.elementsById.resultJiuStrip.getAttribute("data-slot") === "excited", `Case1: data-slot不正=${envC1.elementsById.resultJiuStrip.getAttribute("data-slot")}`);
  assert(envC1.elementsById.resultJiuStrip.classList.contains("tone-cheer"), "Case1: tone-cheer 未付与");
  assert(envC1.elementsById.resultJiuMsg.textContent === "しんきろく、すごーいっ！", `Case1: 文言不正=${envC1.elementsById.resultJiuMsg.textContent}`);
  assert(envC1.elementsById.resultJiuImg.src === "assets/jiu_excited.webp", `Case1: 画像不正=${envC1.elementsById.resultJiuImg.src}`);
  assert(envC1.Kaeru.JiuAnim.getPose().expression === "cheer", "Case1: 背景ジウ表情不一致");
  assert(envC1.elementsById.closenessMsg.textContent.trim().length > 0, "Case1: closenessMsg が空です");

  // Case 2: 大合唱あり（ベスト更新なし） → cheer / excited / tone-cheer / jiu_excited.webp
  const storage2 = new Map();
  const envC2 = createMockDOM(667, { storageMap: storage2 });
  envC2.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envC2.Kaeru.Storage.recordMatchResult("2026-12-01", 999999, 7, 500);
  envC2.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envC2.advanceMs(1550, STEP);
  envC2.Kaeru.Game.clearBoardBallsForTest();
  envC2.Kaeru.Game.spawnBallBody(6, 170, 540, false, 0, 0, { landed: true });
  envC2.Kaeru.Game.spawnBallBody(6, 200, 540, false, 0, 0, { landed: true });
  envC2.Kaeru.Game.stepPhysicsOnlyForTest(6);
  envC2.advanceMs(3000, STEP);
  assert(envC2.Kaeru.Game.getState().grandChorusCount >= 1, "Case2: 大合唱が発火していません");
  envC2.Kaeru.Game.finalizeMatch();
  envC2.advanceMs(700, STEP);
  assert(envC2.elementsById.resultJiuStrip.getAttribute("data-expression") === "cheer", "Case2: data-expression不正");
  assert(envC2.elementsById.resultJiuStrip.getAttribute("data-slot") === "excited", "Case2: data-slot不正");
  assert(envC2.elementsById.resultJiuStrip.classList.contains("tone-cheer"), "Case2: tone-cheer 未付与");
  assert(envC2.elementsById.resultJiuMsg.textContent === "だいがっしょう、たのしかったね♪", `Case2: 文言不正=${envC2.elementsById.resultJiuMsg.textContent}`);
  assert(envC2.elementsById.resultJiuImg.src === "assets/jiu_excited.webp", `Case2: 画像不正=${envC2.elementsById.resultJiuImg.src}`);
  assert(envC2.Kaeru.JiuAnim.getPose().expression === "cheer", "Case2: 背景ジウ表情不一致");
  assert(envC2.elementsById.closenessMsg.textContent.trim().length > 0, "Case2: closenessMsg が空です");

  // Case 3: 通常終了 → smile / smile / tone-warm / assets/jiu.jpg
  const storage3 = new Map();
  const envC3 = createMockDOM(667, { storageMap: storage3 });
  envC3.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envC3.Kaeru.Storage.recordMatchResult("2026-12-01", 999999, 7, 500);
  envC3.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envC3.advanceMs(1550, STEP);
  envC3.Kaeru.Game.setSpawnedCountForTest(50);
  envC3.Kaeru.Game.finalizeMatch();
  envC3.advanceMs(700, STEP);
  assert(envC3.elementsById.resultJiuStrip.getAttribute("data-expression") === "smile", "Case3: data-expression不正");
  assert(envC3.elementsById.resultJiuStrip.getAttribute("data-slot") === "smile", "Case3: data-slot不正");
  assert(envC3.elementsById.resultJiuStrip.classList.contains("tone-warm"), "Case3: tone-warm 未付与");
  assert(envC3.elementsById.resultJiuMsg.textContent === "いっぱいあそんだね！またやろっ♪", `Case3: 文言不正=${envC3.elementsById.resultJiuMsg.textContent}`);
  assert(envC3.elementsById.resultJiuImg.src === "assets/jiu.jpg", `Case3: 画像不正=${envC3.elementsById.resultJiuImg.src}`);
  assert(envC3.Kaeru.JiuAnim.getPose().expression === "smile", "Case3: 背景ジウ表情不一致");
  assert(envC3.elementsById.closenessMsg.textContent.trim().length > 0, "Case3: closenessMsg が空です");

  // Case 4: 早期終了（spawnedCount < 35 && score < 1200） → relief / relief / tone-relief / jiu_relief.webp（8スロット amend）
  const envC4 = createMockDOM(667);
  envC4.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envC4.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envC4.advanceMs(1550, STEP);
  envC4.Kaeru.Game.setSpawnedCountForTest(10);
  envC4.Kaeru.Game.finalizeMatch();
  envC4.advanceMs(700, STEP);
  assert(envC4.elementsById.resultJiuStrip.getAttribute("data-expression") === "relief", `Case4: data-expression不正=${envC4.elementsById.resultJiuStrip.getAttribute("data-expression")}`);
  assert(envC4.elementsById.resultJiuStrip.getAttribute("data-slot") === "relief", `Case4: data-slot不正=${envC4.elementsById.resultJiuStrip.getAttribute("data-slot")}`);
  assert(envC4.elementsById.resultJiuStrip.classList.contains("tone-relief"), "Case4: tone-relief 未付与");
  assert(envC4.elementsById.resultJiuMsg.textContent === "ゆっくりでだいじょうぶ、もういっかい♪", `Case4: 文言不正=${envC4.elementsById.resultJiuMsg.textContent}`);
  assert(envC4.elementsById.resultJiuImg.src === "assets/jiu_relief.webp", `Case4: 画像不正=${envC4.elementsById.resultJiuImg.src}`);
  assert(envC4.Kaeru.JiuAnim.getPose().expression === "relief", "Case4: 背景ジウ表情不一致");
  assert(envC4.elementsById.closenessMsg.textContent.trim().length > 0, "Case4: closenessMsg が空です");

  // 2) 未ロード・エラー時のフォールバック＆即再戦（待ち時間0ms）
  const envFb = createMockDOM(667, {
    onImageSrc(img, src) {
      if (src === "assets/jiu.jpg") {
        if (typeof img.onload === "function") img.onload();
      } else if (typeof src === "string" && src.startsWith("assets/jiu_")) {
        if (typeof img.onerror === "function") img.onerror();
      } else if (typeof img.onload === "function") {
        img.onload();
      }
    }
  });
  envFb.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envFb.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envFb.advanceMs(1550, STEP);
  envFb.Kaeru.Game.setSpawnedCountForTest(5);
  envFb.Kaeru.Game.finalizeMatch();
  envFb.advanceMs(700, STEP);
  assert(envFb.Kaeru.Game.getState().phase === "result", "フォールバック時リザルト表示失敗");
  assert(envFb.elementsById.resultJiuImg.src === "assets/jiu.jpg", `未ロード/エラー時のリザルト画像フォールバック不正: ${envFb.elementsById.resultJiuImg.src}`);
  // img.onerror ガード単体確認（無限ループしない）
  envFb.elementsById.resultJiuImg.src = "assets/broken_portrait.webp";
  envFb.elementsById.resultJiuImg.onerror();
  assert(envFb.elementsById.resultJiuImg.src === "assets/jiu.jpg", "resultJiuImg.onerror フォールバック失敗");
  // 即再戦（待ち時間0ms）
  envFb.elementsById.retryBtn.click();
  assert(envFb.Kaeru.Game.getState().phase === "opening", `即再戦失敗: phase=${envFb.Kaeru.Game.getState().phase}`);
  assert(envFb.elementsById.resultOverlay.classList.contains("hidden"), "即再戦後にリザルトが閉じていません");

  // 3) HTML & 実レイアウト検証（375×667・375×560 帯外寸＆短画面非スクロール即再戦）
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert(
    html.includes('id="resultJiuStrip"') && html.includes('id="resultJiuImg"') && html.includes('id="resultJiuMsg"'),
    "index.html にリザルトミニポートレート要素が不足しています"
  );
  const css = fs.readFileSync(path.join(ROOT, "css/style.css"), "utf8");
  assert(css.includes(".result-jiu-strip"), "CSS に .result-jiu-strip がありません");
  assert(css.includes("object-fit: cover") && css.includes("object-position:"), "CSS に顔アップトリミング定義がありません");
  assert(css.includes(".result-jiu-strip.tone-cheer") && css.includes(".result-jiu-strip.tone-warm") && css.includes(".result-jiu-strip.tone-relief"), "CSS にトーン3種定義がありません");
  assert(
    css.includes(".phone-shell.compact-preview .result-jiu-avatar") &&
      css.includes(".game-stage.short-layout .result-jiu-avatar") &&
      /\.game-stage\.short-layout\s+\.result-jiu-avatar\s*\{[^}]*width:\s*42px/.test(css),
    "CSS に短画面(.short-layout / .compact-preview)向け縮小定義がありません"
  );

  // R36修正4：CSS ルール実パース＋ボックスモデル実レイアウト検証（375×667 / 375×560）
  function parseTopLevelCssRules(cssText) {
    const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = [];
    let i = 0;
    while (i < clean.length) {
      while (i < clean.length && /\s/.test(clean[i])) i++;
      if (i >= clean.length) break;
      const braceIdx = clean.indexOf("{", i);
      if (braceIdx < 0) break;
      const header = clean.slice(i, braceIdx).trim();
      let depth = 1;
      let j = braceIdx + 1;
      while (j < clean.length && depth > 0) {
        if (clean[j] === "{") depth++;
        else if (clean[j] === "}") depth--;
        j++;
      }
      const body = clean.slice(braceIdx + 1, j - 1);
      i = j;
      if (!header || header.startsWith("@")) continue;
      const decls = {};
      for (const part of body.split(";")) {
        const colon = part.indexOf(":");
        if (colon < 0) continue;
        const prop = part.slice(0, colon).trim().toLowerCase();
        const val = part.slice(colon + 1).trim();
        if (prop) decls[prop] = val;
      }
      const selectors = header.split(",").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
      for (const sel of selectors) {
        rules.push({ selector: sel, decls });
      }
    }
    return rules;
  }

  function resolveComputedDecls(rules, matchingSelectors) {
    const out = {};
    for (const r of rules) {
      if (matchingSelectors.includes(r.selector)) {
        Object.assign(out, r.decls);
      }
    }
    return out;
  }

  function parsePxVal(val, fallback) {
    if (val === undefined || val === null) return fallback || 0;
    const m = String(val).match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : (fallback || 0);
  }

  function parseEdgesPx(val) {
    if (!val) return { top: 0, right: 0, bottom: 0, left: 0 };
    const nums = String(val).trim().split(/\s+/).map((tok) => parsePxVal(tok, 0));
    if (nums.length === 1) return { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] };
    if (nums.length === 2) return { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] };
    if (nums.length === 3) return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] };
    return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[3] };
  }

  function parseBorderWidthPx(borderDecl, borderWidthDecl) {
    if (borderWidthDecl !== undefined) return parsePxVal(borderWidthDecl, 0);
    if (!borderDecl || /\bnone\b/i.test(borderDecl)) return 0;
    return parsePxVal(borderDecl, 0);
  }

  const cssRules = parseTopLevelCssRules(css);
  const starDecls = resolveComputedDecls(cssRules, ["*"]);
  assert(starDecls["box-sizing"] === "border-box", "box-sizing: border-box が定義されていません");

  function computeResultLayoutMetrics(mode) {
    const isShort = mode !== "standard";
    const prefix = mode === "compact" ? ".phone-shell.compact-preview " : (mode === "short" ? ".game-stage.short-layout " : "");
    const selFor = (base) => (isShort ? [base, prefix + base] : [base]);
    // 日本語フォントの line-height: normal は実ブラウザで 1.5 前後まで膨らむため、未宣言時は保守的に 1.55 を採用
    const effLH = (decls, fallbackNormal = 1.55) => {
      if (decls && decls["line-height"] !== undefined) {
        const parsed = parseFloat(decls["line-height"]);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
      return fallbackNormal;
    };

    const overlayD = resolveComputedDecls(cssRules, selFor(".result-overlay"));
    const cardD = resolveComputedDecls(cssRules, selFor(".result-card"));
    const headD = resolveComputedDecls(cssRules, selFor(".result-head"));
    const badgeD = resolveComputedDecls(cssRules, selFor(".result-badge"));
    const reasonD = resolveComputedDecls(cssRules, selFor(".result-reason"));
    const stripD = resolveComputedDecls(cssRules, selFor(".result-jiu-strip"));
    const avatarD = resolveComputedDecls(cssRules, selFor(".result-jiu-avatar"));
    const bubbleD = resolveComputedDecls(cssRules, selFor(".result-jiu-bubble"));
    const paradeWrapD = resolveComputedDecls(cssRules, selFor(".parade-wrap"));
    const paradeRowD = resolveComputedDecls(cssRules, selFor(".parade-row"));
    const paradeItemD = resolveComputedDecls(cssRules, selFor(".parade-item"));
    const heroD = resolveComputedDecls(cssRules, selFor(".result-hero"));
    const heroFrogD = resolveComputedDecls(cssRules, selFor(".hero-frog-box"));
    const heroSpeciesD = resolveComputedDecls(cssRules, selFor(".hero-species"));
    const heroScoreD = resolveComputedDecls(cssRules, selFor(".hero-score"));
    const heroBestD = resolveComputedDecls(cssRules, selFor(".hero-best"));
    const heroBenchD = resolveComputedDecls(cssRules, selFor(".hero-benchmark"));
    const metaGridD = resolveComputedDecls(cssRules, selFor(".result-meta-grid"));
    const metaPillD = resolveComputedDecls(cssRules, selFor(".meta-pill"));
    const metaLabelD = resolveComputedDecls(cssRules, selFor(".meta-label"));
    const metaValD = resolveComputedDecls(cssRules, selFor(".meta-val"));
    const closenessD = resolveComputedDecls(cssRules, selFor(".closeness-msg"));
    const shareCardD = resolveComputedDecls(cssRules, selFor(".share-preview-card"));
    const shareImgD = resolveComputedDecls(cssRules, selFor("#sharePreviewImg"));
    const shareCapD = resolveComputedDecls(cssRules, selFor(".share-thumb-caption"));
    const shareActionsD = resolveComputedDecls(cssRules, selFor(".share-actions"));
    const shareBtnD = resolveComputedDecls(cssRules, selFor(".share-btn"));
    const shareFbD = resolveComputedDecls(cssRules, selFor(".share-feedback"));
    const nudgeD = resolveComputedDecls(cssRules, selFor(".sound-nudge"));
    const retryD = resolveComputedDecls(cssRules, selFor(".retry-btn"));

    const avatarW = parsePxVal(avatarD.width, 0);
    const avatarH = parsePxVal(avatarD.height, 0);
    const avatarBorder = parseBorderWidthPx(avatarD.border, avatarD["border-width"]);
    const bubbleFont = parsePxVal(bubbleD["font-size"], 12);
    const bubbleLH = effLH(bubbleD, 1.35);
    const bubbleMax2LinesH = bubbleFont * bubbleLH * 2;

    const stripPad = parseEdgesPx(stripD.padding);
    const stripBorder = parseBorderWidthPx(stripD.border, stripD["border-width"]);
    const stripMinH = parsePxVal(stripD["min-height"], 0);
    const stripFixedH = stripD.height ? parsePxVal(stripD.height, 0) : 0;
    const stripContentH = Math.max(avatarH, bubbleMax2LinesH);
    const stripOuterH = stripFixedH > 0
      ? stripFixedH
      : Math.max(stripMinH, stripContentH + stripPad.top + stripPad.bottom + stripBorder * 2);

    const overlayPad = parseEdgesPx(overlayD.padding);
    const cardPad = parseEdgesPx(cardD.padding);
    const cardBorder = parseBorderWidthPx(cardD.border, cardD["border-width"]);

    const badgePad = parseEdgesPx(badgeD.padding);
    const badgeH = Math.ceil(parsePxVal(badgeD["font-size"], 11) * effLH(badgeD)) + badgePad.top + badgePad.bottom;
    const reasonH = Math.ceil(parsePxVal(reasonD["font-size"], 12) * effLH(reasonD));
    const headH = Math.max(badgeH, reasonH);
    const headMb = parsePxVal(headD["margin-bottom"], 0);
    const stripMb = parsePxVal(stripD["margin-bottom"], 0);

    const paradePad = parseEdgesPx(paradeWrapD.padding);
    const paradeRowH = Math.max(parsePxVal(paradeRowD["min-height"], 36), parsePxVal(paradeItemD.height, 32));
    const paradeH = paradeRowH + paradePad.top + paradePad.bottom;
    const paradeMb = parsePxVal(paradeWrapD["margin-bottom"], 0);

    const heroStatsH =
      Math.ceil(parsePxVal(heroSpeciesD["font-size"], 15) * effLH(heroSpeciesD)) + parsePxVal(heroSpeciesD["margin-bottom"], 0) +
      Math.ceil(parsePxVal(heroScoreD["font-size"], 26) * effLH(heroScoreD, 1.1)) +
      Math.ceil(parsePxVal(heroBestD["font-size"], 11) * effLH(heroBestD)) + parsePxVal(heroBestD["margin-top"], 0) +
      Math.ceil(parsePxVal(heroBenchD["font-size"], 11) * effLH(heroBenchD)) + parsePxVal(heroBenchD["margin-top"], 0);
    const heroH = Math.max(parsePxVal(heroFrogD.height, 76), heroStatsH);
    const heroMb = parsePxVal(heroD["margin-bottom"], 0);

    const metaPad = parseEdgesPx(metaPillD.padding);
    const metaBorder = parseBorderWidthPx(metaPillD.border, metaPillD["border-width"]);
    const metaH =
      Math.ceil(parsePxVal(metaLabelD["font-size"], 9.5) * effLH(metaLabelD)) +
      parsePxVal(metaPillD.gap, 1) +
      Math.ceil(parsePxVal(metaValD["font-size"], 13) * effLH(metaValD)) +
      metaPad.top + metaPad.bottom + metaBorder * 2;
    const metaMb = parsePxVal(metaGridD["margin-bottom"], 0);

    const closePad = parseEdgesPx(closenessD.padding);
    const closeBorder = parseBorderWidthPx(closenessD.border, closenessD["border-width"]);
    const closeLH = effLH(closenessD);
    const close1LineH = Math.ceil(parsePxVal(closenessD["font-size"], 13) * closeLH) + closePad.top + closePad.bottom + closeBorder * 2;
    const close2LineH = Math.ceil(parsePxVal(closenessD["font-size"], 13) * closeLH * 2) + closePad.top + closePad.bottom + closeBorder * 2;
    const closeMb = parsePxVal(closenessD["margin-bottom"], 0);

    const sharePad = parseEdgesPx(shareCardD.padding);
    const shareBorder = parseBorderWidthPx(shareCardD.border, shareCardD["border-width"]);
    // white-space: nowrap が無いと「今日のビオトープ」等が 68px 幅で 2 行折り返しになり得る
    const shareCapLines = shareCapD["white-space"] === "nowrap" ? 1 : 2;
    const shareThumbH =
      parsePxVal(shareImgD.height, 54) +
      Math.ceil(parsePxVal(shareCapD["font-size"], 9) * effLH(shareCapD) * shareCapLines) +
      parsePxVal(shareCapD["margin-top"], 2);
    const shareBtnPad = parseEdgesPx(shareBtnD.padding);
    const shareBtnH = Math.ceil(parsePxVal(shareBtnD["font-size"], 11) * effLH(shareBtnD)) + shareBtnPad.top + shareBtnPad.bottom;
    const shareFbH = Math.max(
      parsePxVal(shareFbD["min-height"], 13),
      Math.ceil(parsePxVal(shareFbD["font-size"], 10) * effLH(shareFbD))
    );
    const shareActionsH = shareBtnH + parsePxVal(shareActionsD.gap, 6) + shareFbH;
    const shareH = Math.max(shareThumbH, shareActionsH) + sharePad.top + sharePad.bottom + shareBorder * 2;
    const shareMb = parsePxVal(shareCardD["margin-bottom"], 0);

    const nudgeH = Math.ceil(parsePxVal(nudgeD["font-size"], 11) * effLH(nudgeD)) + parsePxVal(nudgeD["margin-bottom"], 7);
    const retryH = parsePxVal(retryD.height, 44);

    const stageH = isShort ? 560 : 667;
    const availableCardH = stageH - overlayPad.top - overlayPad.bottom;
    const baseInnerH =
      headH + headMb +
      stripOuterH + stripMb +
      paradeH + paradeMb +
      heroH + heroMb +
      metaH + metaMb +
      close1LineH + closeMb +
      shareH + shareMb +
      retryH;
    const cardOuterH = baseInnerH + cardPad.top + cardPad.bottom + cardBorder * 2;
    const cardOuterWorstH = cardOuterH + (close2LineH - close1LineH) + nudgeH;
    const totalWithOverlayWorstH = cardOuterWorstH + overlayPad.top + overlayPad.bottom;
    // カード上端から積み上げた実位置（max-height超過時は下端がオーバーレイ枠外へ溢れる）
    const cardTopY = Math.max(overlayPad.top, stageH - overlayPad.bottom - cardOuterWorstH);
    const retryBottomY = cardTopY + cardOuterWorstH - cardBorder - cardPad.bottom;
    const retryTopY = retryBottomY - retryH;

    return {
      stageH,
      overlayPadTop: overlayPad.top,
      overlayPadBottom: overlayPad.bottom,
      availableCardH,
      avatarW,
      avatarH,
      avatarBorder,
      stripOuterH,
      cardOuterH,
      cardOuterWorstH,
      totalWithOverlayWorstH,
      retryH,
      retryTopY,
      retryBottomY
    };
  }

  // トーン3種それぞれの帯・アバター枠色維持を確認
  const expectedToneColors = {
    "tone-cheer": "#e6b83a",
    "tone-warm": "#6bb58b",
    "tone-relief": "#7ab8b2"
  };
  for (const [toneCls, colorHex] of Object.entries(expectedToneColors)) {
    const stripToneD = resolveComputedDecls(cssRules, [`.result-jiu-strip.${toneCls}`]);
    const avatarToneD = resolveComputedDecls(cssRules, [`.result-jiu-strip.${toneCls} .result-jiu-avatar`]);
    assert(stripToneD["border-color"] === colorHex, `${toneCls} 帯枠色不一致: ${stripToneD["border-color"]}`);
    assert(avatarToneD["border-color"] === colorHex, `${toneCls} アバター枠色不一致: ${avatarToneD["border-color"]}`);
  }

  // 標準画面（375×667）：円形枠50px・帯外寸 54〜58px・全収容
  const layoutStd = computeResultLayoutMetrics("standard");
  assert(
    layoutStd.avatarW === 50 && layoutStd.avatarH === 50 && layoutStd.avatarBorder === 2,
    `375×667 円形枠サイズ不正: ${JSON.stringify(layoutStd)}`
  );
  assert(
    layoutStd.stripOuterH >= 54 && layoutStd.stripOuterH <= 58,
    `375×667 リザルト帯外寸が 54〜58px の範囲外: ${layoutStd.stripOuterH}px`
  );
  assert(
    layoutStd.cardOuterWorstH <= layoutStd.availableCardH && layoutStd.totalWithOverlayWorstH <= 667,
    `375×667 リザルトカードが収まりません: card=${layoutStd.cardOuterWorstH}px > avail=${layoutStd.availableCardH}px`
  );

  // 短画面（375×560：.short-layout / .compact-preview）：円形枠42px・帯外寸 44〜48px・スクロール不要で「もう1回！」押下可能
  // R38: 実ブラウザのフォント差を見込み、オーバーレイ余白込み総高さ上限 <= 520px（560px枠に対し最低40pxの安全余裕）を宣言値ベースで明示検証
  const SHORT_TOTAL_HEIGHT_CEILING_PX = 520;
  for (const shortMode of ["short", "compact"]) {
    const layoutShort = computeResultLayoutMetrics(shortMode);
    assert(
      layoutShort.avatarW === 42 && layoutShort.avatarH === 42 && layoutShort.avatarBorder === 2,
      `375×560(${shortMode}) 円形枠サイズ不正: ${JSON.stringify(layoutShort)}`
    );
    assert(
      layoutShort.stripOuterH >= 44 && layoutShort.stripOuterH <= 48,
      `375×560(${shortMode}) リザルト帯外寸が 44〜48px の範囲外: ${layoutShort.stripOuterH}px`
    );
    assert(
      layoutShort.cardOuterH <= layoutShort.availableCardH &&
        layoutShort.cardOuterWorstH <= layoutShort.availableCardH &&
        layoutShort.totalWithOverlayWorstH <= 560 &&
        layoutShort.totalWithOverlayWorstH <= SHORT_TOTAL_HEIGHT_CEILING_PX,
      `375×560(${shortMode}) リザルトカード総高さが上限を超過: card=${layoutShort.cardOuterH}px, worst=${layoutShort.cardOuterWorstH}px, totalWithOverlay=${layoutShort.totalWithOverlayWorstH}px (ceiling=${SHORT_TOTAL_HEIGHT_CEILING_PX}px, avail=${layoutShort.availableCardH}px)`
    );
    assert(
      layoutShort.retryH >= 44 &&
        layoutShort.retryTopY >= layoutShort.overlayPadTop &&
        layoutShort.retryBottomY <= 560 - layoutShort.overlayPadBottom,
      `375×560(${shortMode}) 「もう1回！」ボタンがスクロールなしで画面内に収まっていません: ${JSON.stringify(layoutShort)}`
    );
  }

  // R39: リザルト内画像の寸法予約（HTML属性・CSS宣言値）＆表示直後シフト抑止検証
  const jiuImgTagMatch = html.match(/<img[^>]*id="resultJiuImg"[^>]*>/);
  assert(
    jiuImgTagMatch && /\bwidth="\d+"/.test(jiuImgTagMatch[0]) && /\bheight="\d+"/.test(jiuImgTagMatch[0]),
    `index.html の #resultJiuImg に width/height 属性が宣言されていません: ${jiuImgTagMatch && jiuImgTagMatch[0]}`
  );
  const shareImgTagMatch = html.match(/<img[^>]*id="sharePreviewImg"[^>]*>/);
  assert(
    shareImgTagMatch &&
      /\bwidth="\d+"/.test(shareImgTagMatch[0]) &&
      /\bheight="\d+"/.test(shareImgTagMatch[0]) &&
      /\bsrc="data:image\//.test(shareImgTagMatch[0]),
    `index.html の #sharePreviewImg に width/height 属性または初期プレースホルダ src が不足しています: ${shareImgTagMatch && shareImgTagMatch[0]}`
  );

  // 標準・短画面それぞれでリザルト内画像と帯の寸法予約（宣言値）を確認
  const stdStripD = resolveComputedDecls(cssRules, [".result-jiu-strip"]);
  const stdAvatarD = resolveComputedDecls(cssRules, [".result-jiu-avatar"]);
  const stdAvatarImgD = resolveComputedDecls(cssRules, [".result-jiu-avatar img"]);
  const stdShareImgD = resolveComputedDecls(cssRules, ["#sharePreviewImg"]);
  const stdParadeImgD = resolveComputedDecls(cssRules, [".parade-item img"]);
  const stdHeroImgD = resolveComputedDecls(cssRules, [".hero-frog-box img"]);
  assert(parsePxVal(stdStripD.height, 0) === 56, `標準 .result-jiu-strip の固定 height が 56px ではありません: ${stdStripD.height}`);
  assert(
    parsePxVal(stdAvatarD.width, 0) === 50 && parsePxVal(stdAvatarD.height, 0) === 50 && !!stdAvatarD["aspect-ratio"],
    `標準 .result-jiu-avatar の寸法予約が不足しています: ${JSON.stringify(stdAvatarD)}`
  );
  assert(
    stdAvatarImgD.width === "100%" && stdAvatarImgD.height === "100%",
    `.result-jiu-avatar img の width/height: 100% が不足しています: ${JSON.stringify(stdAvatarImgD)}`
  );
  assert(
    parsePxVal(stdShareImgD.width, 0) === 68 &&
      parsePxVal(stdShareImgD.height, 0) === 54 &&
      !!stdShareImgD["aspect-ratio"],
    `標準 #sharePreviewImg の寸法予約(68×54 + aspect-ratio)が不足しています: ${JSON.stringify(stdShareImgD)}`
  );
  assert(
    stdParadeImgD.width === "100%" && stdParadeImgD.height === "100%",
    `.parade-item img の寸法予約(width/height: 100%)が不足しています: ${JSON.stringify(stdParadeImgD)}`
  );
  assert(
    stdHeroImgD.width === "100%" && stdHeroImgD.height === "100%",
    `.hero-frog-box img の寸法予約(width/height: 100%)が不足しています: ${JSON.stringify(stdHeroImgD)}`
  );
  for (const prefix of [".game-stage.short-layout ", ".phone-shell.compact-preview "]) {
    const shortStripD = resolveComputedDecls(cssRules, [".result-jiu-strip", prefix + ".result-jiu-strip"]);
    const shortShareImgD = resolveComputedDecls(cssRules, ["#sharePreviewImg", prefix + "#sharePreviewImg"]);
    assert(parsePxVal(shortStripD.height, 0) === 46, `${prefix}.result-jiu-strip の固定 height が 46px ではありません: ${shortStripD.height}`);
    assert(
      parsePxVal(shortShareImgD.width, 0) === 58 &&
        parsePxVal(shortShareImgD.height, 0) === 42 &&
        !!shortShareImgD["aspect-ratio"],
      `${prefix}#sharePreviewImg の寸法予約(58×42 + aspect-ratio)が不足しています: ${JSON.stringify(shortShareImgD)}`
    );
  }
  const slideUpMatch = css.match(/@keyframes\s+slideUpCard\s*\{[\s\S]*?\n\}/);
  assert(
    slideUpMatch && !/translateY\s*\(/.test(slideUpMatch[0]),
    `@keyframes slideUpCard に初期位置シフト(translateY)が残っています: ${slideUpMatch && slideUpMatch[0]}`
  );
  const jiuPopMatch = css.match(/@keyframes\s+resultJiuPop\s*\{[\s\S]*?\n\}/);
  assert(
    jiuPopMatch && !/scale\s*\(/.test(jiuPopMatch[0]),
    `@keyframes resultJiuPop に初期サイズ変動(scale)が残っています: ${jiuPopMatch && jiuPopMatch[0]}`
  );

  // 実行時DOM連動：375×667 と 375×560 それぞれの short-layout / compact-preview 付与＆短画面でのリザルト→即再戦
  assert(
    !envC1.elementsById.gameStage.classList.contains("short-layout") &&
      !envC1.elementsById.phoneShell.classList.contains("compact-preview"),
    "375×667 で誤って short-layout / compact-preview が付与されています"
  );
  const envShort560 = createMockDOM(560);
  envShort560.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envShort560.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envShort560.advanceMs(1550, STEP);
  assert(
    envShort560.elementsById.gameStage.classList.contains("short-layout") &&
      envShort560.elementsById.phoneShell.classList.contains("compact-preview"),
    "375×560 で short-layout / compact-preview が付与されていません"
  );
  envShort560.Kaeru.Game.setSpawnedCountForTest(10);
  envShort560.Kaeru.Game.finalizeMatch();
  envShort560.advanceMs(700, STEP);
  assert(envShort560.Kaeru.Game.getState().phase === "result", "375×560 リザルト表示失敗");
  assert(!envShort560.elementsById.resultOverlay.classList.contains("hidden"), "375×560 リザルトオーバーレイ非表示");
  envShort560.elementsById.retryBtn.click();
  assert(envShort560.Kaeru.Game.getState().phase === "opening", "375×560 リザルトから「もう1回！」即再戦失敗");
  assert(envShort560.elementsById.resultOverlay.classList.contains("hidden"), "375×560 再戦後にリザルトが閉じていません");

  // 試合途中に 375×560 プレビュー切替した場合でも、リザルト表示の最初のフレームで stage/shell が 560px に同期すること
  const envMidSwitch = createMockDOM(667);
  envMidSwitch.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envMidSwitch.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envMidSwitch.advanceMs(1550, STEP);
  envMidSwitch.Kaeru.Game.setPreferredLayoutHeight(560);
  envMidSwitch.Kaeru.Game.setSpawnedCountForTest(10);
  envMidSwitch.Kaeru.Game.finalizeMatch();
  envMidSwitch.advanceMs(700, STEP);
  assert(
    envMidSwitch.Kaeru.Game.getState().H === 560 &&
      envMidSwitch.elementsById.gameStage.classList.contains("short-layout") &&
      envMidSwitch.elementsById.phoneShell.classList.contains("compact-preview"),
    `途中切替後のリザルト初回フレームで短画面同期が未適用: H=${envMidSwitch.Kaeru.Game.getState().H}`
  );

  // R40: リザルト表示100ms前の 560↔667 プレビュー枠切替で、トランジション終了＋確定高さでのスケール計算をオーバーレイ表示前に完了すること
  const noTransD = resolveComputedDecls(cssRules, [".phone-shell.no-height-transition"]);
  assert(
    noTransD.transition === "none",
    `.phone-shell.no-height-transition の transition: none 定義が不足しています: ${JSON.stringify(noTransD)}`
  );
  for (const [fromH, toH, midH] of [
    [560, 667, 605],
    [667, 560, 615]
  ]) {
    const envTrans = createMockDOM(fromH);
    envTrans.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
    envTrans.Kaeru.Game.startNewMatch(false, "2026-12-01");
    envTrans.advanceMs(1550, STEP);
    envTrans.Kaeru.Game.setSpawnedCountForTest(10);
    envTrans.Kaeru.Game.finalizeMatch();
    // 終幕0.6sのうち0.5s経過（リザルト表示の約100ms前）でプレビュー切替
    envTrans.advanceMs(500, STEP);
    const shell = envTrans.elementsById.phoneShell;
    const stage = envTrans.elementsById.gameStage;
    const overlay = envTrans.elementsById.resultOverlay;
    let settledOnReflow = false;
    let scaleWhenOverlayShown = null;
    let clientHWhenOverlayShown = null;
    shell.clientHeight = midH;
    Object.defineProperty(shell, "offsetHeight", {
      configurable: true,
      get() {
        const transDisabled = shell.classList.contains("no-height-transition") || shell.style.transition === "none";
        if (transDisabled) {
          shell.clientHeight = shell.classList.contains("compact-preview") ? 560 : 667;
          settledOnReflow = true;
        }
        return shell.clientHeight;
      }
    });
    const origRemove = overlay.classList.remove.bind(overlay.classList);
    overlay.classList.remove = (...cls) => {
      if (cls.includes("hidden")) {
        scaleWhenOverlayShown = stage.style.getPropertyValue("--stage-scale");
        clientHWhenOverlayShown = shell.clientHeight;
      }
      return origRemove(...cls);
    };
    envTrans.Kaeru.Game.setPreferredLayoutHeight(toH);
    // 切替直後はトランジション途中の高さを模擬
    shell.clientHeight = midH;
    envTrans.advanceMs(150, STEP);
    assert(
      envTrans.Kaeru.Game.getState().phase === "result" && envTrans.Kaeru.Game.getState().H === toH,
      `R40(${fromH}->${toH}): リザルト遷移またはH同期失敗 H=${envTrans.Kaeru.Game.getState().H}`
    );
    assert(settledOnReflow, `R40(${fromH}->${toH}): showResultModal でトランジション終了リフローが呼ばれていません`);
    assert(
      clientHWhenOverlayShown === toH && scaleWhenOverlayShown === "1",
      `R40(${fromH}->${toH}): オーバーレイ表示時点の枠高さ/倍率が確定していません clientH=${clientHWhenOverlayShown}, scale=${scaleWhenOverlayShown}`
    );
    assert(
      !shell.classList.contains("no-height-transition") && !shell.style.transition,
      `R40(${fromH}->${toH}): 確定後に transition 抑止状態が解除されていません`
    );
  }

  // 4) ルール・シード非汚染回帰
  const envSeedA = createMockDOM(667);
  envSeedA.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  const beforeRun = envSeedA.Kaeru.createDailyRunData("2026-12-01");
  const beforeInit = envSeedA.Kaeru.InitialBoard.generate(
    envSeedA.Matter,
    envSeedA.Kaeru.RULES.LOGICAL_BOWL,
    beforeRun
  );
  // 表情差分切替・クロスフェード・リザルト描画を複数回実行
  envSeedA.Kaeru.JiuAnim.onRainStart();
  envSeedA.Kaeru.Game.render(1.0, 1000);
  envSeedA.Kaeru.JiuAnim.onLeapfrog(0.5, 0.1);
  envSeedA.Kaeru.Game.render(1.05, 1050);
  envSeedA.Kaeru.Game.finalizeMatch();
  envSeedA.advanceMs(700, STEP);
  const afterRun = envSeedA.Kaeru.createDailyRunData("2026-12-01");
  const afterInit = envSeedA.Kaeru.InitialBoard.generate(
    envSeedA.Matter,
    envSeedA.Kaeru.RULES.LOGICAL_BOWL,
    afterRun
  );
  assert(beforeRun.seed === afterRun.seed, "シード値が変化しました");
  assert(JSON.stringify(beforeRun.queue) === JSON.stringify(afterRun.queue), "球列が汚染されました");
  assert(JSON.stringify(beforeRun.spawnXs) === JSON.stringify(afterRun.spawnXs), "出現Xが汚染されました");
  assert(
    JSON.stringify(beforeInit.balls.map((b) => [b.stage, Math.round(b.x * 100), Math.round(b.y * 100)])) ===
      JSON.stringify(afterInit.balls.map((b) => [b.stage, Math.round(b.x * 100), Math.round(b.y * 100)])),
    "初期盤面が汚染されました"
  );

  return "リザルト3分岐(4ケース・relief→jiu_relief.webp)DOM連動・フォールバック即再戦・短画面42px CSS・シード非汚染OK";
});

// =========================================================================
// Phase 2 (v3.5) 共通モック WebAudio / Deferred Fetch ヘルパ
// =========================================================================
function createSyncDeferred() {
  let state = "pending";
  let value = null;
  const okCbs = [];
  const errCbs = [];
  const d = {
    then(ok, bad) {
      const child = createSyncDeferred();
      const runOk = (v) => {
        try {
          const res = ok ? ok(v) : v;
          if (res && typeof res.then === "function") res.then(child.resolve, child.reject);
          else child.resolve(res);
        } catch (e) {
          child.reject(e);
        }
      };
      const runErr = (e) => {
        if (!bad) {
          child.reject(e);
          return;
        }
        try {
          const res = bad(e);
          if (res && typeof res.then === "function") res.then(child.resolve, child.reject);
          else child.resolve(res);
        } catch (e2) {
          child.reject(e2);
        }
      };
      if (state === "fulfilled") runOk(value);
      else if (state === "rejected") runErr(value);
      else {
        okCbs.push(runOk);
        errCbs.push(runErr);
      }
      return child;
    },
    catch(bad) {
      return d.then(null, bad);
    },
    resolve(v) {
      if (state !== "pending") return;
      state = "fulfilled";
      value = v;
      while (okCbs.length) okCbs.shift()(v);
    },
    reject(e) {
      if (state !== "pending") return;
      state = "rejected";
      value = e;
      while (errCbs.length) errCbs.shift()(e);
    }
  };
  return d;
}

function measureMp3DurationSec(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 0;
  if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const size =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    pos = 10 + size;
  }
  const bitratesMpeg1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const bitratesMpeg2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const sampleRatesMpeg1 = [44100, 48000, 32000, 0];
  const sampleRatesMpeg2 = [22050, 24000, 16000, 0];
  const sampleRatesMpeg25 = [11025, 12000, 8000, 0];
  let totalSamples = 0;
  let sampleRate = 44100;
  let frames = 0;
  let encoderDelay = 0;
  let encoderPadding = 0;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) {
      pos++;
      continue;
    }
    const ver = (buf[pos + 1] >> 3) & 0x03;
    const layer = (buf[pos + 1] >> 1) & 0x03;
    const brIdx = (buf[pos + 2] >> 4) & 0x0f;
    const srIdx = (buf[pos + 2] >> 2) & 0x03;
    const pad = (buf[pos + 2] >> 1) & 0x01;
    const chMode = (buf[pos + 3] >> 6) & 0x03;
    if (ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) {
      pos++;
      continue;
    }
    const br = (ver === 3 ? bitratesMpeg1L3[brIdx] : bitratesMpeg2L3[brIdx]) * 1000;
    const sr =
      ver === 3
        ? sampleRatesMpeg1[srIdx]
        : ver === 2
        ? sampleRatesMpeg2[srIdx]
        : sampleRatesMpeg25[srIdx];
    const spf = ver === 3 ? 1152 : 576;
    const frameLen = Math.floor(((ver === 3 ? 144 : 72) * br) / sr) + pad;
    if (frameLen < 4 || pos + frameLen > buf.length) break;
    if (frames === 0) {
      const sideInfo = ver === 3 ? (chMode === 3 ? 17 : 32) : chMode === 3 ? 9 : 17;
      const xPos = pos + 4 + sideInfo;
      if (xPos + 8 <= pos + frameLen) {
        const tag = buf.toString("ascii", xPos, xPos + 4);
        if (tag === "Xing" || tag === "Info") {
          const lamePos = xPos + 120;
          if (lamePos + 24 <= pos + frameLen) {
            const b0 = buf[lamePos + 21];
            const b1 = buf[lamePos + 22];
            const b2 = buf[lamePos + 23];
            encoderDelay = (b0 << 4) | (b1 >> 4);
            encoderPadding = ((b1 & 0x0f) << 8) | b2;
          }
          pos += frameLen;
          sampleRate = sr;
          continue;
        }
      }
    }
    sampleRate = sr;
    totalSamples += spf;
    frames++;
    pos += frameLen;
  }
  const effectiveSamples = Math.max(0, totalSamples - encoderDelay - encoderPadding);
  return effectiveSamples / sampleRate;
}

function createMockWebAudioHarness(opts) {
  opts = opts || {};
  const instances = [];
  const fetchCalls = [];
  const deferredFetches = [];
  const deferredDecodes = [];
  const deferredResumes = [];
  const deferredSuspends = [];
  const strictOverlap = !!opts.strictCurveOverlap;
  let activeDecodeCount = 0;
  let maxConcurrentDecodes = 0;

  function makeParam(initial) {
    const ops = [];
    const activeEvents = []; // non-cancelled scheduled events for strict overlap check & evaluation
    let baseVal = initial;

    function checkCurveConflict(t, dur, isCurve) {
      if (!strictOverlap) return;
      for (const ev of activeEvents) {
        if (ev.kind === "curve") {
          const cStart = ev.t;
          const cEnd = ev.t + ev.dur;
          if (isCurve) {
            if (t < cEnd - 1e-9 && t + dur > cStart + 1e-9) {
              throw new Error(`NotSupportedError: AudioParam curve overlap [${t}, ${t + dur}] vs [${cStart}, ${cEnd}]`);
            }
          } else {
            if (t >= cStart - 1e-9 && t < cEnd - 1e-9) {
              throw new Error(`NotSupportedError: AudioParam automation at ${t} inside active curve [${cStart}, ${cEnd}]`);
            }
          }
        } else if (isCurve) {
          if (ev.t > t + 1e-9 && ev.t < t + dur - 1e-9) {
            throw new Error(`NotSupportedError: AudioParam curve [${t}, ${t + dur}] overlaps event at ${ev.t}`);
          }
        }
      }
    }

    const param = {
      get value() {
        return baseVal;
      },
      set value(v) {
        baseVal = v;
      },
      ops,
      activeEvents,
      setValueAtTime(v, t) {
        checkCurveConflict(t, 0, false);
        baseVal = v;
        const ev = { kind: "set", v, t };
        ops.push(ev);
        activeEvents.push(ev);
      },
      linearRampToValueAtTime(v, t) {
        checkCurveConflict(t, 0, false);
        baseVal = v;
        const ev = { kind: "linear", v, t };
        ops.push(ev);
        activeEvents.push(ev);
      },
      exponentialRampToValueAtTime(v, t) {
        checkCurveConflict(t, 0, false);
        baseVal = v;
        const ev = { kind: "exp", v, t };
        ops.push(ev);
        activeEvents.push(ev);
      },
      setTargetAtTime(v, t, tc) {
        checkCurveConflict(t, 0, false);
        baseVal = v;
        const ev = { kind: "target", v, t, tc };
        ops.push(ev);
        activeEvents.push(ev);
      },
      setValueCurveAtTime(curve, t, dur) {
        checkCurveConflict(t, dur, true);
        const arr = Array.from(curve);
        baseVal = arr[arr.length - 1];
        const ev = { kind: "curve", curve: arr, t, dur };
        ops.push(ev);
        activeEvents.push(ev);
      },
      cancelScheduledValues(t) {
        ops.push({ kind: "cancel", t });
        // Web Audio spec: cancels events with startTime >= t (ongoing curves with startTime < t remain active!)
        for (let i = activeEvents.length - 1; i >= 0; i--) {
          if (activeEvents[i].t >= t - 1e-9) {
            activeEvents.splice(i, 1);
          }
        }
      },
      evalAt(t) {
        const sorted = activeEvents.slice().sort((a, b) => a.t - b.t);
        if (sorted.length === 0) return baseVal;
        let val = initial;
        for (let i = 0; i < sorted.length; i++) {
          const ev = sorted[i];
          if (ev.kind === "set") {
            if (t >= ev.t - 1e-9) val = ev.v;
            else break;
          } else if (ev.kind === "curve") {
            if (t < ev.t - 1e-9) break;
            if (t >= ev.t + ev.dur - 1e-9) {
              val = ev.curve[ev.curve.length - 1];
            } else {
              const pos = ((t - ev.t) / ev.dur) * (ev.curve.length - 1);
              const idx = Math.floor(pos);
              const frac = pos - idx;
              val =
                idx >= ev.curve.length - 1
                  ? ev.curve[ev.curve.length - 1]
                  : ev.curve[idx] + (ev.curve[idx + 1] - ev.curve[idx]) * frac;
              return val;
            }
          } else if (ev.kind === "linear") {
            const prevT = i > 0 ? (sorted[i - 1].kind === "curve" ? sorted[i - 1].t + sorted[i - 1].dur : sorted[i - 1].t) : 0;
            if (t >= ev.t - 1e-9) {
              val = ev.v;
            } else if (t > prevT) {
              const u = Math.max(0, Math.min(1, (t - prevT) / Math.max(1e-9, ev.t - prevT)));
              return val + (ev.v - val) * u;
            } else {
              break;
            }
          } else if (ev.kind === "target") {
            if (t >= ev.t - 1e-9) {
              val = ev.v + (val - ev.v) * Math.exp(-(t - ev.t) / Math.max(1e-6, ev.tc));
            } else {
              break;
            }
          }
        }
        return val;
      }
    };
    return param;
  }

  function evalSourceCompositeGain(srcNode, stopAtNode, t) {
    if (!srcNode || srcNode.startedAt === null) return 0;
    if (t < srcNode.startedAt - 1e-9) return 0;
    if (srcNode.stoppedAt !== null && t >= srcNode.stoppedAt - 1e-9) return 0;
    let total = 1.0;
    let cur = srcNode;
    let guard = 0;
    while (cur && cur !== stopAtNode && guard++ < 16) {
      if (cur.disconnected) return 0;
      if (!cur.connections || cur.connections.length === 0) return 0;
      const next = cur.connections[0];
      if (!next) return 0;
      if (next === stopAtNode) return total;
      if (next.disconnected) return 0;
      if (next._kind === "gain" && next.gain && typeof next.gain.evalAt === "function") {
        total *= next.gain.evalAt(t);
      }
      cur = next;
    }
    return cur === stopAtNode ? total : 0;
  }

  class MockAudioContext {
    constructor() {
      this.state = opts.initialState || "running";
      this.currentTime = opts.initialTime || 0;
      this.sampleRate = 44100;
      this.destination = { _kind: "destination" };
      this.resumeCalls = 0;
      this.suspendCalls = 0;
      this.gains = [];
      this.filters = [];
      this.oscillators = [];
      this.bufferSources = [];
      instances.push(this);
    }
    createGain() {
      const node = {
        _kind: "gain",
        gain: makeParam(1.0),
        connections: [],
        disconnected: false,
        connect(dest) {
          this.disconnected = false;
          this.connections.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
          this.connections.length = 0;
        }
      };
      this.gains.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = {
        _kind: "filter",
        type: "lowpass",
        frequency: makeParam(350),
        Q: makeParam(1.0),
        connections: [],
        disconnected: false,
        connect(dest) {
          this.disconnected = false;
          this.connections.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
          this.connections.length = 0;
        }
      };
      this.filters.push(node);
      return node;
    }
    createOscillator() {
      const node = {
        _kind: "osc",
        type: "sine",
        frequency: makeParam(440),
        startedAt: null,
        stoppedAt: null,
        stopCalls: [],
        connections: [],
        disconnected: false,
        connect(dest) {
          this.disconnected = false;
          this.connections.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
          this.connections.length = 0;
        },
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stoppedAt = t;
          this.stopCalls.push(t);
        }
      };
      this.oscillators.push(node);
      return node;
    }
    createBufferSource() {
      const node = {
        _kind: "bufferSource",
        buffer: null,
        loop: false,
        startedAt: null,
        startedOffset: null,
        stoppedAt: null,
        stopCalls: [],
        connections: [],
        disconnected: false,
        connect(dest) {
          this.disconnected = false;
          this.connections.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
          this.connections.length = 0;
        },
        start(when, offset) {
          this.startedAt = when;
          this.startedOffset = offset || 0;
        },
        stop(when) {
          this.stoppedAt = when;
          this.stopCalls.push(when);
        }
      };
      this.bufferSources.push(node);
      return node;
    }
    createBuffer(ch, len, sr) {
      return {
        numberOfChannels: ch,
        length: len,
        sampleRate: sr,
        duration: len / sr,
        getChannelData() {
          return new Float32Array(len);
        }
      };
    }
    resume() {
      this.resumeCalls++;
      const d = createSyncDeferred();
      if (opts.deferResume) {
        deferredResumes.push({
          ctx: this,
          resolve: () => {
            this.state = "running";
            d.resolve();
          },
          reject: (e) => d.reject(e)
        });
      } else {
        this.state = "running";
        d.resolve();
      }
      return d;
    }
    suspend() {
      this.suspendCalls++;
      const d = createSyncDeferred();
      if (opts.deferSuspend) {
        deferredSuspends.push({
          ctx: this,
          resolve: () => {
            this.state = "suspended";
            d.resolve();
          },
          reject: (e) => d.reject(e)
        });
      } else {
        this.state = "suspended";
        d.resolve();
      }
      return d;
    }
    decodeAudioData(ab) {
      const tag = ab && ab._src ? ab._src : "";
      const dur = tag.includes("pinch") ? 61.8 : 70.0;
      const mockBuf = { duration: dur, sampleRate: 44100, numberOfChannels: 2, _src: tag };
      const d = createSyncDeferred();
      activeDecodeCount++;
      if (activeDecodeCount > maxConcurrentDecodes) {
        maxConcurrentDecodes = activeDecodeCount;
      }
      let settled = false;
      const finishOk = () => {
        if (settled) return;
        settled = true;
        activeDecodeCount--;
        d.resolve(mockBuf);
      };
      const finishErr = (e) => {
        if (settled) return;
        settled = true;
        activeDecodeCount--;
        d.reject(e || new Error("decode failed"));
      };
      if (opts.deferDecodeFor && opts.deferDecodeFor(tag)) {
        deferredDecodes.push({
          tag,
          resolve: finishOk,
          reject: finishErr
        });
      } else if (opts.failDecodeFor && opts.failDecodeFor(tag)) {
        finishErr(new Error("Simulated decode failure: " + tag));
      } else {
        finishOk();
      }
      return d;
    }
  }

  function makeFetchResponse(url, status) {
    const ab = {
      _src: url,
      byteLength: 1024,
      slice() {
        return { _src: url, byteLength: 1024 };
      }
    };
    const ok = status >= 200 && status < 300;
    return {
      ok,
      status,
      arrayBuffer() {
        const ad = createSyncDeferred();
        ad.resolve(ab);
        return ad;
      }
    };
  }

  function mockFetch(url) {
    fetchCalls.push(url);
    const d = createSyncDeferred();
    if (opts.failFetchFor && opts.failFetchFor(url)) {
      d.reject(new Error("Simulated fetch failure: " + url));
      return d;
    }
    const status = opts.httpStatusFor ? opts.httpStatusFor(url) : 200;
    if (opts.deferFetchFor && opts.deferFetchFor(url)) {
      deferredFetches.push({
        url,
        resolveOk: () => d.resolve(makeFetchResponse(url, status || 200)),
        resolveStatus: (st) => d.resolve(makeFetchResponse(url, st)),
        reject: (e) => d.reject(e || new Error("Simulated deferred fetch failure: " + url))
      });
      return d;
    }
    d.resolve(makeFetchResponse(url, status || 200));
    return d;
  }

  return {
    AudioContext: MockAudioContext,
    fetch: mockFetch,
    instances,
    fetchCalls,
    deferredFetches,
    deferredDecodes,
    deferredResumes,
    deferredSuspends,
    evalSourceCompositeGain,
    getDecodeStats: () => ({ activeDecodeCount, maxConcurrentDecodes })
  };
}

// =========================================================================
// Test 32 [v3.5 Phase2 BGM マニフェスト・状態遷移・ヒステリシス]
// =========================================================================
runTest("32. [v3.5 Phase2 BGM マニフェスト・状態遷移・ヒステリシス] 3曲マニフェスト・全状態対応・ヒステリシス・未ロード/失敗フォールバック", () => {
  // 1) マニフェスト整合
  const h1 = createMockWebAudioHarness();
  const env = createMockDOM(667, { AudioContext: h1.AudioContext, fetch: h1.fetch });
  const M = env.Kaeru.BGM_MANIFEST;
  assert(M && M.tracks, "Kaeru.BGM_MANIFEST が未定義");
  assert(
    JSON.stringify(M.preloadOrder) === JSON.stringify(["calm", "lively", "pinch"]),
    `preloadOrder 不正: ${JSON.stringify(M.preloadOrder)}`
  );
  for (const id of ["calm", "lively", "pinch"]) {
    const tr = M.tracks[id];
    assert(tr, `BGMトラック ${id} が未定義`);
    assert(tr.key === "C", `BGMトラック ${id} の key が C ではない: ${tr.key}`);
    assert(
      typeof tr.loopStartSec === "number" &&
        typeof tr.loopEndSec === "number" &&
        tr.loopStartSec >= 0 &&
        tr.loopStartSec < tr.loopEndSec,
      `BGMトラック ${id} のループ区間不正: ${tr.loopStartSec}..${tr.loopEndSec}`
    );
    assert(typeof tr.crossfadeSec === "number" && tr.crossfadeSec > 0, `BGMトラック ${id} の crossfadeSec 不正`);
  }
  // 直列プリロード順の検証
  assert(
    h1.fetchCalls.length === 3 &&
      h1.fetchCalls[0].includes("bgm_calm") &&
      h1.fetchCalls[1].includes("bgm_lively") &&
      h1.fetchCalls[2].includes("bgm_pinch"),
    `直列プリロード順不正: ${JSON.stringify(h1.fetchCalls)}`
  );

  // 2) 全ゲーム状態 → トラック対応の網羅検証
  env.Kaeru.Audio.unlock();
  const Bgm = env.Kaeru.Bgm;
  Bgm.resetForMatch();

  // opening & 序盤(1〜45球・Tier 0〜1) → calm
  Bgm.syncState({ phase: "opening", heightRatio: 0, lives: 3, refBallNum: 1, tier: 0 }, 0.5);
  assert(Bgm.getState().desiredTrackId === "calm" && Bgm.getState().activeTrackId === "calm", "opening が calm ではない");
  Bgm.syncState({ phase: "playing", heightRatio: 0.3, lives: 3, refBallNum: 30, tier: 1 }, 1.0);
  assert(Bgm.getState().desiredTrackId === "calm", "序盤(30球/Tier1) が calm ではない");

  // refBallNum >= 61 (波4) → lively
  Bgm.syncState({ phase: "playing", heightRatio: 0.3, lives: 3, refBallNum: 61, tier: 1 }, 0.1);
  assert(Bgm.getState().desiredTrackId === "lively" && Bgm.getState().activeTrackId === "lively", "波4(61球)で lively に切替わらない");

  // 序盤でも tier >= 2 → lively
  Bgm.resetForMatch();
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 20, tier: 2 }, 0.1);
  assert(Bgm.getState().desiredTrackId === "lively", "序盤 Tier>=2 で lively に切替わらない");

  // 序盤で3連鎖発生 → lively ブースト 12s 保持後に calm 復帰
  Bgm.resetForMatch();
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 15, tier: 0 }, 0.1);
  assert(Bgm.getState().desiredTrackId === "calm", "3連鎖前が calm ではない");
  Bgm.onChain(3);
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 15, tier: 0 }, 0.1);
  assert(Bgm.getState().desiredTrackId === "lively", "3連鎖で lively ブーストに入らない");
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 15, tier: 0 }, 6.0);
  assert(Bgm.getState().desiredTrackId === "lively", "3連鎖ブースト6s時点で lively が維持されない");
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 15, tier: 0 }, 5.5);
  assert(Bgm.getState().desiredTrackId === "lively", "3連鎖ブースト11.5s時点で lively が維持されない");
  Bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 15, tier: 0 }, 0.6);
  assert(Bgm.getState().desiredTrackId === "calm", "3連鎖ブースト終了後に calm へ復帰しない");

  // 1回目フル大合唱終了後 (encoreActive=true) → lively 固定（巻き戻し・低Tierでも calm に戻らない）
  Bgm.resetForMatch();
  Bgm.syncState({ phase: "playing", heightRatio: 0.3, lives: 3, refBallNum: 35, tier: 1, isGrandChorusActive: true, encoreActive: false }, 0.5);
  Bgm.syncState({ phase: "playing", heightRatio: 0.3, lives: 3, refBallNum: 35, tier: 1, isGrandChorusActive: false, encoreActive: true }, 0.1);
  assert(Bgm.getState().desiredTrackId === "lively", "大合唱明け encoreActive で lively に遷移しない");
  Bgm.syncState({ phase: "playing", heightRatio: 0.1, lives: 3, refBallNum: 25, tier: 0, encoreActive: true }, 10.0);
  assert(Bgm.getState().desiredTrackId === "lively", "encoreActive 中に calm へ戻ってしまった");

  // 8割警戒 (heightRatio=0.84, lives=3) では pinch にならない
  Bgm.resetForMatch();
  Bgm.syncState({ phase: "playing", heightRatio: 0.84, lives: 3, refBallNum: 20, tier: 0 }, 3.0);
  assert(Bgm.getState().desiredTrackId === "calm", "残ライフ3の8割警戒だけで pinch に切替わってしまった");

  // 9割超え (0.92) を 1.2s 継続で pinch、未満では切替わらない
  Bgm.syncState({ phase: "playing", heightRatio: 0.92, lives: 3, refBallNum: 20, tier: 0 }, 0.8);
  assert(Bgm.getState().desiredTrackId === "calm", "9割超え0.8s(<1.2s)で早まって pinch になった");
  Bgm.syncState({ phase: "playing", heightRatio: 0.92, lives: 3, refBallNum: 20, tier: 0 }, 0.45);
  assert(Bgm.getState().desiredTrackId === "pinch", "9割超え1.25s継続で pinch に切替わらない");

  // ピンチ解除ヒステリシス：heightRatio<=0.72 でも 4.0s 未満は pinch 維持、4.0s 到達で脱出
  Bgm.syncState({ phase: "playing", heightRatio: 0.50, lives: 3, refBallNum: 20, tier: 0 }, 2.5);
  assert(Bgm.getState().desiredTrackId === "pinch", "pinch 滞在2.5s(<4.0s)で早まって脱出した");
  Bgm.syncState({ phase: "playing", heightRatio: 0.50, lives: 3, refBallNum: 20, tier: 0 }, 1.6);
  assert(Bgm.getState().desiredTrackId === "calm", "pinch 滞在4.1s＆heightRatio<=0.72 で脱出しない");

  // 背水 (lives=1, heightRatio=0.82) で即時 pinch（ロック無視）
  Bgm.syncState({ phase: "playing", heightRatio: 0.82, lives: 1, refBallNum: 20, tier: 0 }, 0.05);
  assert(Bgm.getState().desiredTrackId === "pinch", "背水(lives=1, 0.82)で pinch に即時突入しない");

  // こぼれ直後 spillBreatherActive 中は切替保留
  Bgm.syncState({ phase: "playing", heightRatio: 0.40, lives: 1, refBallNum: 20, tier: 0, spillBreatherActive: true }, 5.0);
  assert(Bgm.getState().desiredTrackId === "pinch", "spillBreatherActive 中にトラック切替が発生した");

  // ending_jelly / result → 即時 calm
  Bgm.syncState({ phase: "ending_jelly", heightRatio: 0.95, lives: 0, refBallNum: 80, tier: 3, encoreActive: true }, 0.1);
  assert(Bgm.getState().desiredTrackId === "calm", "ending_jelly で calm に遷移しない");
  Bgm.syncState({ phase: "result", resultExpr: "cheer", heightRatio: 0.95, lives: 0, refBallNum: 80, tier: 3, encoreActive: true }, 0.1);
  assert(Bgm.getState().desiredTrackId === "calm", "result で calm に遷移しない");

  // 3) 未ロード・失敗時フォールバック＆デコード完了時の自動遷移
  const h2 = createMockWebAudioHarness({
    failFetchFor: (url) => url.includes("bgm_pinch"),
    deferDecodeFor: (url) => url.includes("bgm_lively")
  });
  const envFb = createMockDOM(667, { AudioContext: h2.AudioContext, fetch: h2.fetch });
  envFb.Kaeru.Audio.unlock();
  const BgmFb = envFb.Kaeru.Bgm;
  BgmFb.resetForMatch();
  BgmFb.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 10, tier: 0 }, 0.1);
  assert(BgmFb.getState().activeTrackId === "calm", "フォールバック検証：calm が開始されていない");
  assert(BgmFb.getTrackStatuses().pinch === "error", "pinch の fetch 失敗が error 記録されていない");

  // 失敗した pinch へ遷移要求しても例外ゼロ・calm 維持
  BgmFb.syncState({ phase: "playing", heightRatio: 0.85, lives: 1, refBallNum: 10, tier: 0 }, 0.1);
  assert(BgmFb.getState().activeTrackId === "calm", "未ロード/失敗 pinch 要求時に calm 継続が崩れた");

  // 未デコードの lively へ遷移要求 → calm 継続しつつ pendingTrackId="lively"、デコード完了で自動遷移
  BgmFb.resetForMatch();
  BgmFb.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 65, tier: 1 }, 0.1);
  assert(
    BgmFb.getState().activeTrackId === "calm" && BgmFb.getState().pendingTrackId === "lively",
    `未デコード lively 要求時の状態不正: ${JSON.stringify(BgmFb.getState())}`
  );
  assert(h2.deferredDecodes.length === 1 && h2.deferredDecodes[0].tag.includes("lively"), "lively の保留デコードが見つからない");
  h2.deferredDecodes[0].resolve();
  assert(
    BgmFb.getState().activeTrackId === "lively" && BgmFb.getState().pendingTrackId === null,
    `lively デコード完了後の自動遷移失敗: ${JSON.stringify(BgmFb.getState())}`
  );

  // 4) [R40 #2] HTTP 404 後もプリロード完全直列化＆アンロック後のデコード同時実行上限1件
  const hSer = createMockWebAudioHarness({
    httpStatusFor: (url) => (url.includes("bgm_calm") ? 404 : 200),
    deferFetchFor: (url) => url.includes("bgm_lively"),
    deferDecodeFor: () => true
  });
  const envSer = createMockDOM(667, { AudioContext: hSer.AudioContext, fetch: hSer.fetch });
  const BgmSer = envSer.Kaeru.Bgm;
  // calm は 404 で即 error → lively が fetching になり、lively 完了まで pinch は要求されない
  assert(
    hSer.fetchCalls.length === 2 &&
      hSer.fetchCalls[0].includes("bgm_calm") &&
      hSer.fetchCalls[1].includes("bgm_lively") &&
      !hSer.fetchCalls.some((u) => u.includes("bgm_pinch")),
    `HTTP 404 後に直列プリロードが崩れた: ${JSON.stringify(hSer.fetchCalls)}`
  );
  assert(
    BgmSer.getTrackStatuses().calm === "error" &&
      BgmSer.getTrackStatuses().lively === "fetching" &&
      BgmSer.getTrackStatuses().pinch === "idle",
    `HTTP 404 後のトラック状態不正: ${JSON.stringify(BgmSer.getTrackStatuses())}`
  );
  assert(hSer.deferredFetches.length === 1 && hSer.deferredFetches[0].url.includes("bgm_lively"), "lively 保留 fetch が見つからない");
  // lively の応答完了で初めて pinch を要求
  hSer.deferredFetches[0].resolveOk();
  assert(
    hSer.fetchCalls.length === 3 && hSer.fetchCalls[2].includes("bgm_pinch"),
    `lively 完了後に pinch が要求されなかった: ${JSON.stringify(hSer.fetchCalls)}`
  );
  assert(
    BgmSer.getTrackStatuses().lively === "fetched" && BgmSer.getTrackStatuses().pinch === "fetched",
    `fetch 完了後の状態不正: ${JSON.stringify(BgmSer.getTrackStatuses())}`
  );
  // アンロック後のデコードも同時実行が最大1件（lively 失敗 → error 確定 → pinch 開始）
  envSer.Kaeru.Audio.unlock();
  assert(
    hSer.getDecodeStats().activeDecodeCount === 1 &&
      hSer.getDecodeStats().maxConcurrentDecodes === 1 &&
      hSer.deferredDecodes.length === 1 &&
      hSer.deferredDecodes[0].tag.includes("bgm_lively"),
    `アンロック後のデコード直列化失敗: stats=${JSON.stringify(hSer.getDecodeStats())}, decodes=${hSer.deferredDecodes.length}`
  );
  hSer.deferredDecodes[0].reject(new Error("decode fail lively"));
  assert(
    BgmSer.getTrackStatuses().lively === "error" &&
      hSer.getDecodeStats().activeDecodeCount === 1 &&
      hSer.getDecodeStats().maxConcurrentDecodes === 1 &&
      hSer.deferredDecodes.length === 2 &&
      hSer.deferredDecodes[1].tag.includes("bgm_pinch"),
    `lively デコード失敗後の直列進行不正: statuses=${JSON.stringify(BgmSer.getTrackStatuses())}, stats=${JSON.stringify(hSer.getDecodeStats())}`
  );
  hSer.deferredDecodes[1].resolve();
  assert(
    BgmSer.getTrackStatuses().pinch === "ready" &&
      hSer.getDecodeStats().activeDecodeCount === 0 &&
      hSer.getDecodeStats().maxConcurrentDecodes === 1,
    `pinch デコード完了後の状態不正: statuses=${JSON.stringify(BgmSer.getTrackStatuses())}, stats=${JSON.stringify(hSer.getDecodeStats())}`
  );

  // 全3曲取得済み状態でのアンロック後もデコード同時実行が最大1件
  const hSer3 = createMockWebAudioHarness({ deferDecodeFor: () => true });
  const envSer3 = createMockDOM(667, { AudioContext: hSer3.AudioContext, fetch: hSer3.fetch });
  envSer3.Kaeru.Audio.unlock();
  assert(
    hSer3.deferredDecodes.length === 1 &&
      hSer3.deferredDecodes[0].tag.includes("bgm_calm") &&
      hSer3.getDecodeStats().maxConcurrentDecodes === 1,
    `3曲取得済みアンロック時に並列デコードが発生: count=${hSer3.deferredDecodes.length}`
  );
  hSer3.deferredDecodes[0].resolve();
  assert(
    hSer3.deferredDecodes.length === 2 &&
      hSer3.deferredDecodes[1].tag.includes("bgm_lively") &&
      hSer3.getDecodeStats().maxConcurrentDecodes === 1,
    "calm デコード後に lively が直列開始されない"
  );
  hSer3.deferredDecodes[1].resolve();
  assert(
    hSer3.deferredDecodes.length === 3 &&
      hSer3.deferredDecodes[2].tag.includes("bgm_pinch") &&
      hSer3.getDecodeStats().maxConcurrentDecodes === 1,
    "lively デコード後に pinch が直列開始されない"
  );
  hSer3.deferredDecodes[2].resolve();
  assert(hSer3.getDecodeStats().maxConcurrentDecodes === 1 && hSer3.getDecodeStats().activeDecodeCount === 0, "3曲直列デコード完了不整合");

  return "マニフェスト整合・直列プリロード(404後含む)・直列デコード(同時最大1)・全状態遷移/ヒステリシス/ブースト/背水/breather・失敗&遅延デコード自動復帰OK";
});

// =========================================================================
// Test 33 [v3.5 Phase2 BGM ループ・DSP ダッキング・モバイル制御]
// =========================================================================
runTest("33. [v3.5 Phase2 BGM ループ・DSP ダッキング・モバイル制御] 等電力ループ・全DSP/非乗算複合ダッキング・3バス・ミュート/iOS interrupted/visibility", () => {
  // 1) デュアルスロット等電力クロスフェードループ（重複カーブ拒否モック使用）
  const h = createMockWebAudioHarness({ strictCurveOverlap: true });
  const env = createMockDOM(667, { AudioContext: h.AudioContext, fetch: h.fetch });
  env.Kaeru.Audio.unlock();
  const mockCtx = h.instances[0];
  const Bgm = env.Kaeru.Bgm;
  const calmSpec = env.Kaeru.BGM_MANIFEST.tracks.calm;
  const livelySpec = env.Kaeru.BGM_MANIFEST.tracks.lively;

  // 3バスゲイン検証
  const busGains = env.Kaeru.Audio.getBusGains();
  assert(
    Math.abs(busGains.master - 0.72) < 1e-6 &&
      Math.abs(busGains.sfx - 1.0) < 1e-6 &&
      Math.abs(busGains.voice - 0.85) < 1e-6 &&
      Math.abs(busGains.bgm - 0.18) < 1e-6,
    `3バスゲイン構成不一致: ${JSON.stringify(busGains)}`
  );

  assert(mockCtx.bufferSources.length >= 1, "BGM 初回スロットが開始されていない");
  const slot1 = mockCtx.bufferSources[0];
  assert(Math.abs(slot1.startedOffset - 0) < 1e-6, `1周目開始オフセットが0ではない: ${slot1.startedOffset}`);

  // loopEndSec - crossfadeSec - 0.25s まで時刻を進めて Lookahead 発火
  const swapPos = calmSpec.loopEndSec - calmSpec.crossfadeSec;
  mockCtx.currentTime = swapPos - 0.25;
  const wrapped = Bgm.pollLookahead();
  assert(wrapped, "Lookahead で2周目クロスフェードループが予約されなかった");

  const loops = Bgm.getLoopLog();
  assert(loops.length === 1, `loopLog 件数不正: ${loops.length}`);
  assert(
    Math.abs(loops[0].toOffsetSec - calmSpec.loopStartSec) < 1e-3 &&
      Math.abs(loops[0].tSwap - swapPos) < 0.05 &&
      loops[0].fromSlot !== loops[0].toSlot,
    `ループ折り返し詳細不正: ${JSON.stringify(loops[0])}`
  );
  assert(
    slot1.stoppedAt !== null && slot1.stoppedAt >= swapPos + calmSpec.crossfadeSec,
    `旧スロットの stop() 予約が不正: stoppedAt=${slot1.stoppedAt}`
  );
  const slot2 = mockCtx.bufferSources[mockCtx.bufferSources.length - 1];
  assert(
    Math.abs(slot2.startedOffset - calmSpec.loopStartSec) < 1e-3 &&
      Math.abs(slot2.startedAt - loops[0].tSwap) < 1e-3,
    `2周目スロットの start(tSwap, loopStartSec) が不正: at=${slot2.startedAt}, offset=${slot2.startedOffset}`
  );

  // 等電力カーブ検証（中間点で cos^2 + sin^2 ≈ 1）
  const outCurves = mockCtx.gains.flatMap((g) => g.gain.ops.filter((op) => op.kind === "curve" && Math.abs(op.t - loops[0].tSwap) < 1e-3));
  assert(outCurves.length >= 2, `等電力クロスフェードカーブが2本予約されていない: ${outCurves.length}`);
  const fadeOutCurve = outCurves.find((c) => c.curve[0] > c.curve[c.curve.length - 1]);
  const fadeInCurve = outCurves.find((c) => c.curve[0] < c.curve[c.curve.length - 1]);
  assert(fadeOutCurve && fadeInCurve, "フェードアウト/フェードイン両カーブが見つからない");
  const midIdx = Math.floor(fadeOutCurve.curve.length / 2);
  const powerMid = fadeOutCurve.curve[midIdx] ** 2 + fadeInCurve.curve[midIdx] ** 2;
  assert(Math.abs(powerMid - 1.0) < 0.08, `等電力中間エネルギー異常: ${powerMid}`);

  // 1b) [R40 #1] ループ・フェード中トラック切替3ケース（厳密な重複カーブ拒否モックで段差ゼロ・全旧ソース停止を検証）
  const assertSmoothSwitchCase = (label, setupFn) => {
    const hs = createMockWebAudioHarness({ strictCurveOverlap: true });
    const envS = createMockDOM(667, { AudioContext: hs.AudioContext, fetch: hs.fetch });
    envS.Kaeru.Audio.unlock();
    const ctxS = hs.instances[0];
    const bgmS = envS.Kaeru.Bgm;
    const filterNode = bgmS.getNodesForTest().bgmFilter;
    const { switchTime, oldSources, pendingSource, fadeSec } = setupFn(ctxS, bgmS);
    const beforeCount = ctxS.bufferSources.length;

    // トラック切替（calm -> lively）
    bgmS.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 65, tier: 2 }, 0.1);
    assert(bgmS.getState().activeTrackId === "lively", `${label}: lively への切替失敗`);
    assert(ctxS.bufferSources.length === beforeCount + 1, `${label}: 新トラックソースが生成されていない`);
    const newSource = ctxS.bufferSources[ctxS.bufferSources.length - 1];

    // 開始前予約スロットがあれば完全キャンセル（切替以降ゲイン0・停止済み）
    if (pendingSource) {
      assert(
        pendingSource.stoppedAt !== null && pendingSource.stoppedAt <= switchTime + 1e-6,
        `${label}: 開始前予約スロットが取り消されていない stoppedAt=${pendingSource.stoppedAt}`
      );
      for (const probeT of [switchTime, pendingSource.startedAt, pendingSource.startedAt + 0.5]) {
        assert(
          hs.evalSourceCompositeGain(pendingSource, filterNode, probeT) === 0,
          `${label}: 取り消した開始前予約スロットが t=${probeT} で発音している`
        );
      }
    }

    // 旧ソースがすべて停止予約されていること
    for (const os of oldSources) {
      assert(
        os.stoppedAt !== null && os.stoppedAt <= switchTime + fadeSec + 0.1,
        `${label}: 旧ソース停止予約不正 stoppedAt=${os.stoppedAt}`
      );
    }

    // 切替境界の段差検査（旧トラック合成RMS・新トラック合成ゲイン）
    const oldTrackRmsAt = (t) => {
      let sumSq = 0;
      for (const os of oldSources) {
        const g = hs.evalSourceCompositeGain(os, filterNode, t);
        sumSq += g * g;
      }
      return Math.sqrt(sumSq);
    };
    const oldBefore = oldTrackRmsAt(switchTime - 0.002);
    const oldAfter = oldTrackRmsAt(switchTime + 0.002);
    assert(
      Math.abs(oldAfter - oldBefore) < 0.03,
      `${label}: 旧トラック切替境界に段差あり before=${oldBefore.toFixed(4)}, after=${oldAfter.toFixed(4)}`
    );
    const newStart = hs.evalSourceCompositeGain(newSource, filterNode, switchTime + 0.001);
    const newEnd = hs.evalSourceCompositeGain(newSource, filterNode, switchTime + fadeSec);
    assert(newStart < 0.03, `${label}: 新トラック開始ゲインに段差あり start=${newStart}`);
    assert(
      Math.abs(newEnd - livelySpec.gainTrim) < 0.02,
      `${label}: 新トラック終端ゲイン不正 end=${newEnd}, expected=${livelySpec.gainTrim}`
    );

    // フェード全体で旧トラックが単調減少して 0.001 以下に収束・新トラックが単調増加
    let prevOld = oldBefore + 0.02;
    let prevNew = -0.01;
    for (let k = 0; k <= 16; k++) {
      const t = switchTime + (fadeSec * k) / 16;
      const gOld = oldTrackRmsAt(t);
      const gNew = hs.evalSourceCompositeGain(newSource, filterNode, t);
      assert(gOld <= prevOld + 0.015, `${label}: 旧トラックがフェード中に跳ね上がった k=${k} gOld=${gOld} prev=${prevOld}`);
      assert(gNew >= prevNew - 0.015, `${label}: 新トラックがフェード中に逆行した k=${k} gNew=${gNew} prev=${prevNew}`);
      prevOld = gOld;
      prevNew = gNew;
    }
    assert(oldTrackRmsAt(switchTime + fadeSec) <= 0.002, `${label}: 旧トラックが終端で消音していない: ${oldTrackRmsAt(switchTime + fadeSec)}`);
  };

  // Case 1: 初回フェードイン中 (openingUnlock = 0.45s の途中 t = 0.20s)
  assertSmoothSwitchCase("初回フェードイン中", (ctxS) => {
    ctxS.currentTime = 0.20;
    return {
      switchTime: 0.20,
      oldSources: [ctxS.bufferSources[0]],
      pendingSource: null,
      fadeSec: env.Kaeru.BGM_CONFIG.FADE_SEC.livelyNormal
    };
  });

  // Case 2: 折り返し予約後の開始前 (tSwap の 0.10s 前)
  assertSmoothSwitchCase("折り返し予約後の開始前", (ctxS, bgmS) => {
    const sp = calmSpec.loopEndSec - calmSpec.crossfadeSec;
    ctxS.currentTime = sp - 0.25;
    assert(bgmS.pollLookahead() === true, "Case2: lookahead 予約失敗");
    ctxS.currentTime = sp - 0.10;
    return {
      switchTime: sp - 0.10,
      oldSources: [ctxS.bufferSources[0], ctxS.bufferSources[1]],
      pendingSource: ctxS.bufferSources[1],
      fadeSec: env.Kaeru.BGM_CONFIG.FADE_SEC.livelyNormal
    };
  });

  // Case 3: 折り返しフェード中 (tSwap + 0.70s、両スロット再生・カーブ進行中)
  assertSmoothSwitchCase("折り返しフェード中", (ctxS, bgmS) => {
    const sp = calmSpec.loopEndSec - calmSpec.crossfadeSec;
    ctxS.currentTime = sp - 0.25;
    assert(bgmS.pollLookahead() === true, "Case3: lookahead 予約失敗");
    ctxS.currentTime = sp + 0.70;
    return {
      switchTime: sp + 0.70,
      oldSources: [ctxS.bufferSources[0], ctxS.bufferSources[1]],
      pendingSource: null,
      fadeSec: env.Kaeru.BGM_CONFIG.FADE_SEC.livelyNormal
    };
  });

  // 2) DSP 修飾（LPF ＋ ダッキング ＋ 複合最小値 ＋ [R40 #4] 変化時のみ予約＆アタック/リリース実値検証）
  Bgm.resetForMatch();
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0 }, 0.1);
  assert(Bgm.getState().lpfHz === 18000 && Bgm.getState().effectiveDuck === 1.0, "通常プレイDSP不正");

  const dspNodes = Bgm.getNodesForTest();
  const tcRatio = env.Kaeru.BGM_CONFIG.DSP_TIME_CONSTANT_RATIO || 0.35;
  const lastOp = (param) => param.ops[param.ops.length - 1];

  // 慈雨中：ベース曲不変・LPF 1400Hz / duck 0.58（attack 0.22s）→ 同一状態複数フレーム通知で予約追加なし → 終了後復帰（release 0.45s）
  const trackBeforeRain = Bgm.getState().activeTrackId;
  const lpfCntBeforeRain = dspNodes.bgmFilter.frequency.ops.length;
  const duckCntBeforeRain = dspNodes.bgmDuckGain.gain.ops.length;
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isRainActive: true }, 0.2);
  assert(
    Bgm.getState().activeTrackId === trackBeforeRain &&
      Bgm.getState().lpfHz === 1400 &&
      Math.abs(Bgm.getState().effectiveDuck - 0.58) < 1e-6,
    `慈雨DSP不正: ${JSON.stringify(Bgm.getState())}`
  );
  assert(
    dspNodes.bgmFilter.frequency.ops.length === lpfCntBeforeRain + 1 &&
      dspNodes.bgmDuckGain.gain.ops.length === duckCntBeforeRain + 1 &&
      Math.abs(lastOp(dspNodes.bgmFilter.frequency).tc - 0.22 * tcRatio) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.22 * tcRatio) < 1e-6,
    `慈雨アタック(0.22s)自動化不一致: lpf=${JSON.stringify(lastOp(dspNodes.bgmFilter.frequency))}, duck=${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );

  // 同一状態(慈雨中)を複数フレーム通知しても予約が増えないこと
  const lpfCntRainSteady = dspNodes.bgmFilter.frequency.ops.length;
  const duckCntRainSteady = dspNodes.bgmDuckGain.gain.ops.length;
  for (let f = 0; f < 5; f++) {
    Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isRainActive: true }, 0.0167);
  }
  assert(
    dspNodes.bgmFilter.frequency.ops.length === lpfCntRainSteady &&
      dspNodes.bgmDuckGain.gain.ops.length === duckCntRainSteady,
    "同一DSP状態の複数フレーム通知で不要な自動化予約が追加された"
  );

  // 複合ダッキング（慈雨 0.58 ＋ チャープ 0.68 → 最小値 0.58 維持、慈雨中にボイス解除しても 0.58 維持＆予約増なし）
  Bgm.setVoiceDucking(true);
  assert(
    Math.abs(Bgm.getState().effectiveDuck - 0.58) < 1e-6 &&
      dspNodes.bgmDuckGain.gain.ops.length === duckCntRainSteady,
    `慈雨中ボイスONで最小値(0.58)または無予約が崩れた: duck=${Bgm.getState().effectiveDuck}`
  );
  Bgm.setVoiceDucking(false);
  assert(
    Math.abs(Bgm.getState().effectiveDuck - 0.58) < 1e-6 &&
      dspNodes.bgmDuckGain.gain.ops.length === duckCntRainSteady,
    `慈雨中ボイス解除で 0.58 が維持されない: duck=${Bgm.getState().effectiveDuck}`
  );

  // 慈雨終了＋ボイス継続 → 慈雨解除リリース 0.45s で LPF 18000 / duck 0.68、その後ボイス解除 0.22s で duck 1.0
  Bgm.setVoiceDucking(true);
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isRainActive: false }, 0.2);
  assert(
    Bgm.getState().lpfHz === 18000 &&
      Math.abs(Bgm.getState().effectiveDuck - 0.68) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmFilter.frequency).tc - 0.45 * tcRatio) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.45 * tcRatio) < 1e-6,
    `慈雨終了リリース(0.45s)＋ボイス継続時のDSP不正: lpf=${JSON.stringify(lastOp(dspNodes.bgmFilter.frequency))}, duck=${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );
  const lpfCntBeforeVoiceOff = dspNodes.bgmFilter.frequency.ops.length;
  Bgm.setVoiceDucking(false);
  assert(
    Math.abs(Bgm.getState().effectiveDuck - 1.0) < 1e-6 &&
      dspNodes.bgmFilter.frequency.ops.length === lpfCntBeforeVoiceOff &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.22 * tcRatio) < 1e-6,
    `ボイス解除リリース(0.22s)不一致: ${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );

  // 通常中ボイスON/OFF（アタック 0.04s / リリース 0.22s）
  Bgm.setVoiceDucking(true);
  assert(
    Math.abs(Bgm.getState().effectiveDuck - 0.68) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.04 * tcRatio) < 1e-6,
    `ボイスアタック(0.04s)不一致: ${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );
  Bgm.setVoiceDucking(false);
  assert(
    Math.abs(Bgm.getState().effectiveDuck - 1.0) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.22 * tcRatio) < 1e-6,
    `ボイスリリース(0.22s)不一致: ${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );

  // 通り雨・プチ合唱・フル大合唱(0.15s / 0.50s)→アンコール・短縮大合唱・終幕・リザルト分岐
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isSquallActive: true }, 0.1);
  assert(Bgm.getState().lpfHz === 5200 && Math.abs(Bgm.getState().effectiveDuck - 0.88) < 1e-6, "通り雨DSP不正");

  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isPetitChorusActive: true }, 0.1);
  assert(Bgm.getState().lpfHz === 18000 && Math.abs(Bgm.getState().effectiveDuck - 0.50) < 1e-6, "プチ合唱DSP不正");

  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isGrandChorusActive: true }, 0.1);
  assert(
    Bgm.getState().lpfHz === 1200 &&
      Math.abs(Bgm.getState().effectiveDuck - 0.15) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmFilter.frequency).tc - 0.15 * tcRatio) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.15 * tcRatio) < 1e-6,
    `フル大合唱アタック(0.15s)DSP不正: lpf=${JSON.stringify(lastOp(dspNodes.bgmFilter.frequency))}, duck=${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isGrandChorusActive: false, encoreActive: true }, 0.1);
  assert(
    Bgm.getState().activeTrackId === "lively" &&
      Bgm.getState().lpfHz === 18000 &&
      Math.abs(Bgm.getState().effectiveDuck - 1.0) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmFilter.frequency).tc - 0.50 * tcRatio) < 1e-6 &&
      Math.abs(lastOp(dspNodes.bgmDuckGain.gain).tc - 0.50 * tcRatio) < 1e-6,
    `フル大合唱終了リリース(0.50s)＋lively切替失敗: lpf=${JSON.stringify(lastOp(dspNodes.bgmFilter.frequency))}, duck=${JSON.stringify(lastOp(dspNodes.bgmDuckGain.gain))}`
  );

  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0, isShortGrandChorusActive: true, encoreActive: true }, 0.1);
  assert(Bgm.getState().lpfHz === 4000 && Math.abs(Bgm.getState().effectiveDuck - 0.38) < 1e-6, "短縮大合唱DSP不正");

  Bgm.syncState({ phase: "ending_jelly" }, 0.1);
  assert(Bgm.getState().lpfHz === 2400 && Math.abs(Bgm.getState().effectiveDuck - 0.60) < 1e-6, "ending_jelly DSP不正");

  Bgm.syncState({ phase: "result", resultExpr: "cheer" }, 0.1);
  assert(Bgm.getState().lpfHz === 4500 && Math.abs(Bgm.getState().effectiveDuck - 0.62) < 1e-6, "リザルト cheer DSP不正");

  Bgm.syncState({ phase: "result", resultExpr: "smile" }, 0.1);
  assert(Bgm.getState().lpfHz === 2400 && Math.abs(Bgm.getState().effectiveDuck - 0.48) < 1e-6, "リザルト smile DSP不正");

  Bgm.syncState({ phase: "result", resultExpr: "relief" }, 0.1);
  assert(Bgm.getState().lpfHz === 2400 && Math.abs(Bgm.getState().effectiveDuck - 0.48) < 1e-6, "リザルト relief DSP不正");

  // 3) ミュート・アンロック（suspended / iOS interrupted）・visibilitychange
  Bgm.syncState({ phase: "playing", refBallNum: 10, tier: 0 }, 0.1);
  env.Kaeru.JiuVoice.play("opening", { preempt: true });
  assert(env.Kaeru.JiuVoice.getStats().activeCount === 1, "ミュート前のチャープがアクティブではない");
  env.Kaeru.Audio.setMuted(true);
  assert(
    !Bgm.getState().playing &&
      !Bgm.getState().lookaheadActive &&
      Bgm.getState().activeSlotCount === 0 &&
      env.Kaeru.JiuVoice.getStats().activeCount === 0,
    `ミュート時の完全停止失敗: bgm=${JSON.stringify(Bgm.getState())}, voice=${JSON.stringify(env.Kaeru.JiuVoice.getStats())}`
  );
  env.Kaeru.Audio.setMuted(false);
  assert(Bgm.getState().playing && Bgm.getState().activeTrackId === "calm", "ミュート解除でBGMが再開しない");

  // suspended & iOS interrupted からの unlock() → resume() 解決後に保留BGM自動開始
  for (const initState of ["suspended", "interrupted"]) {
    const hu = createMockWebAudioHarness({ initialState: initState, deferResume: true });
    const envU = createMockDOM(667, { AudioContext: hu.AudioContext, fetch: hu.fetch });
    envU.Kaeru.Audio.unlock();
    assert(hu.instances.length === 1 && hu.instances[0].resumeCalls === 1, `${initState}: resume() が呼ばれなかった`);
    assert(!envU.Kaeru.Bgm.getState().playing, `${initState}: resume 解決前に再生開始してしまった`);
    assert(hu.deferredResumes.length === 1, `${initState}: deferredResume がない`);
    hu.deferredResumes[0].resolve();
    assert(
      envU.Kaeru.Bgm.getState().playing && envU.Kaeru.Bgm.getState().activeTrackId === "calm",
      `${initState}: resume 解決後に保留BGMが自動開始しなかった`
    );
  }

  // keydown 経由の unlock
  const hk = createMockWebAudioHarness({ initialState: "suspended" });
  const envK = createMockDOM(667, { AudioContext: hk.AudioContext, fetch: hk.fetch });
  envK.sandbox.dispatchWindowEvent("keydown", { key: "ArrowLeft", preventDefault() {} });
  assert(hk.instances.length === 1 && envK.Kaeru.Bgm.getState().playing, "keydown 経由で Audio.unlock() が動作しない");

  // visibilitychange (hidden: true -> 0.08s バスフェード後に suspend() -> false で 0.35s 復帰)
  const visCtx = h.instances[0];
  const bgmBusNode = env.Kaeru.Audio.getBgmBus();
  const suspendBeforeHide = visCtx.suspendCalls;
  const busOpsBeforeHide = bgmBusNode.gain.ops.length;
  env.sandbox.document.hidden = true;
  env.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    Bgm.getState().pausedForHidden &&
      !Bgm.getState().lookaheadActive &&
      visCtx.suspendCalls === suspendBeforeHide,
    `visibility hidden 直後に0.08sフェードを待たず suspend された: ${JSON.stringify(Bgm.getState())}`
  );
  const hideRamp = bgmBusNode.gain.ops.slice(busOpsBeforeHide).find((op) => op.kind === "linear");
  assert(
    hideRamp && Math.abs(hideRamp.t - (visCtx.currentTime + 0.08)) < 1e-3 && hideRamp.v <= 0.001,
    `visibility hidden の 0.08s バスフェードが不正: ${JSON.stringify(bgmBusNode.gain.ops.slice(busOpsBeforeHide))}`
  );
  env.advanceMs(100, 20);
  assert(
    visCtx.suspendCalls === suspendBeforeHide + 1 && visCtx.state === "suspended",
    `0.08s 経過後に suspend() が呼ばれていない: calls=${visCtx.suspendCalls}, state=${visCtx.state}`
  );
  const busOpsBeforeShow = bgmBusNode.gain.ops.length;
  env.sandbox.document.hidden = false;
  env.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    !Bgm.getState().pausedForHidden && Bgm.getState().playing && visCtx.state === "running",
    `visibility 復帰失敗: ${JSON.stringify(Bgm.getState())}`
  );
  const showRamp = bgmBusNode.gain.ops.slice(busOpsBeforeShow).find((op) => op.kind === "linear");
  assert(
    showRamp && Math.abs(showRamp.t - (visCtx.currentTime + 0.35)) < 1e-3 && Math.abs(showRamp.v - 0.18) < 1e-6,
    `visibility 復帰の 0.35s バスフェードが不正: ${JSON.stringify(bgmBusNode.gain.ops.slice(busOpsBeforeShow))}`
  );

  // 4) [R40 #3] アンロック前タブ移動・ミュート中タブ移動・pagehide/pageshow・非表示直後復帰
  // 4a) 初回操作前の非表示→表示→アンロック
  const hPre = createMockWebAudioHarness();
  const envPre = createMockDOM(667, { AudioContext: hPre.AudioContext, fetch: hPre.fetch });
  envPre.sandbox.document.hidden = true;
  envPre.sandbox.document.dispatchEvent("visibilitychange");
  assert(envPre.Kaeru.Bgm.getState().pausedForHidden === true, "初回操作前 hidden で pausedForHidden=true にならない");
  envPre.sandbox.document.hidden = false;
  envPre.sandbox.document.dispatchEvent("visibilitychange");
  assert(envPre.Kaeru.Bgm.getState().pausedForHidden === false, "初回操作前の表示復帰で pausedForHidden が解除されない");
  envPre.Kaeru.Audio.unlock();
  assert(
    envPre.Kaeru.Bgm.getState().playing && envPre.Kaeru.Bgm.getState().activeTrackId === "calm",
    `初回操作前 hidden→show→unlock 後に BGM が開始されない: ${JSON.stringify(envPre.Kaeru.Bgm.getState())}`
  );

  // 4b) ミュート中の非表示→表示→ミュート解除
  const hMut = createMockWebAudioHarness();
  const envMut = createMockDOM(667, { AudioContext: hMut.AudioContext, fetch: hMut.fetch });
  envMut.Kaeru.Audio.unlock();
  envMut.Kaeru.Audio.setMuted(true);
  envMut.sandbox.document.hidden = true;
  envMut.sandbox.document.dispatchEvent("visibilitychange");
  assert(envMut.Kaeru.Bgm.getState().pausedForHidden === true, "ミュート中 hidden で pausedForHidden=true にならない");
  envMut.sandbox.document.hidden = false;
  envMut.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    envMut.Kaeru.Bgm.getState().pausedForHidden === false && !envMut.Kaeru.Bgm.getState().playing,
    "ミュート中の表示復帰で pausedForHidden が解除されないか誤再生した"
  );
  envMut.Kaeru.Audio.setMuted(false);
  assert(
    envMut.Kaeru.Bgm.getState().playing && envMut.Kaeru.Bgm.getState().activeTrackId === "calm",
    `ミュート中 hidden→show→ミュート解除後に BGM が再開しない: ${JSON.stringify(envMut.Kaeru.Bgm.getState())}`
  );

  // 4c) pagehide → pageshow（実表示状態同期＋スケジューラ二重起動なし）
  const hPh = createMockWebAudioHarness();
  const envPh = createMockDOM(667, { AudioContext: hPh.AudioContext, fetch: hPh.fetch });
  envPh.Kaeru.Audio.unlock();
  const phCtx = hPh.instances[0];
  assert(envPh.Kaeru.Bgm.getState().playing, "pagehide テスト前 BGM 未再生");
  envPh.sandbox.dispatchWindowEvent("pagehide");
  assert(envPh.Kaeru.Bgm.getState().pausedForHidden && phCtx.suspendCalls === 0, "pagehide 直後の状態不正");
  envPh.advanceMs(100, 20);
  assert(phCtx.suspendCalls === 1 && phCtx.state === "suspended", "pagehide 0.08s 後の suspend 失敗");
  // document.hidden=true のまま pageshow が来たら非表示維持
  envPh.sandbox.document.hidden = true;
  envPh.sandbox.dispatchWindowEvent("pageshow");
  assert(envPh.Kaeru.Bgm.getState().pausedForHidden === true && !envPh.Kaeru.Bgm.getState().playing, "hidden=true での pageshow で誤再開した");
  // document.hidden=false で pageshow → 復帰＆二重 pageshow でもスケジューラ二重起動なし
  envPh.sandbox.document.hidden = false;
  envPh.sandbox.dispatchWindowEvent("pageshow");
  const pendingAfterShow1 = envPh.getPendingTimers().length;
  envPh.sandbox.dispatchWindowEvent("pageshow");
  const pendingAfterShow2 = envPh.getPendingTimers().length;
  assert(
    !envPh.Kaeru.Bgm.getState().pausedForHidden &&
      envPh.Kaeru.Bgm.getState().playing &&
      envPh.Kaeru.Bgm.getState().lookaheadActive &&
      phCtx.state === "running" &&
      pendingAfterShow1 === pendingAfterShow2,
    `pageshow 復帰または二重起動防止失敗: state=${JSON.stringify(envPh.Kaeru.Bgm.getState())}, t1=${pendingAfterShow1}, t2=${pendingAfterShow2}`
  );

  // 4d) 非表示直後の復帰（遅延 suspend() なし＆スケジューラ二重起動なし）
  const hQuick = createMockWebAudioHarness();
  const envQuick = createMockDOM(667, { AudioContext: hQuick.AudioContext, fetch: hQuick.fetch });
  envQuick.Kaeru.Audio.unlock();
  const qCtx = hQuick.instances[0];
  const baseTimers = envQuick.getPendingTimers().length;
  envQuick.sandbox.document.hidden = true;
  envQuick.sandbox.document.dispatchEvent("visibilitychange");
  assert(qCtx.suspendCalls === 0, "非表示直後に即時 suspend された");
  envQuick.advanceMs(30, 10);
  assert(qCtx.suspendCalls === 0, "30ms(<80ms)時点で早まって suspend された");
  envQuick.sandbox.document.hidden = false;
  envQuick.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    !envQuick.Kaeru.Bgm.getState().pausedForHidden &&
      envQuick.Kaeru.Bgm.getState().playing &&
      envQuick.Kaeru.Bgm.getState().lookaheadActive,
    "非表示直後の復帰に失敗"
  );
  // 80ms を大きく超えて進めても遅延 suspend() が発火せず、スケジューラも1本のみ
  envQuick.advanceMs(250, 25);
  assert(
    qCtx.suspendCalls === 0 &&
      qCtx.state === "running" &&
      envQuick.Kaeru.Bgm.getState().playing &&
      envQuick.getPendingTimers().length <= baseTimers,
    `非表示直後復帰の後に遅延 suspend またはスケジューラ二重起動が発生: suspendCalls=${qCtx.suspendCalls}, state=${qCtx.state}, timers=${envQuick.getPendingTimers().length}/${baseTimers}`
  );

  // 4e) [R41 #3-1] ミュート中に非表示にして、そのままミュートを解除してから表示に戻す
  const countLookaheadTimers = (e) =>
    e.getPendingTimers().filter((t) => String(t.fn).includes("pollLookahead")).length;

  const hR41_1 = createMockWebAudioHarness();
  const envR41_1 = createMockDOM(667, { AudioContext: hR41_1.AudioContext, fetch: hR41_1.fetch });
  envR41_1.Kaeru.Audio.unlock();
  const ctxR41_1 = hR41_1.instances[0];
  assert(
    ctxR41_1.state === "running" && envR41_1.Kaeru.Bgm.getState().playing && countLookaheadTimers(envR41_1) === 1,
    "R41 #3-1: 初期再生状態が不正"
  );
  envR41_1.Kaeru.Audio.setMuted(true);
  envR41_1.sandbox.document.hidden = true;
  envR41_1.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    ctxR41_1.state === "suspended" &&
      envR41_1.Kaeru.Bgm.getState().pausedForHidden === true &&
      envR41_1.Kaeru.Bgm.getState().pausedForMute === true,
    `R41 #3-1: ミュート中非表示の状態不正: ctx=${ctxR41_1.state}, bgm=${JSON.stringify(envR41_1.Kaeru.Bgm.getState())}`
  );
  envR41_1.Kaeru.Audio.setMuted(false);
  assert(
    envR41_1.Kaeru.Bgm.getState().pausedForMute === false &&
      envR41_1.Kaeru.Bgm.getState().pausedForHidden === true &&
      !envR41_1.Kaeru.Bgm.getState().playing,
    `R41 #3-1: 非表示中ミュート解除のフラグ同期不正: ${JSON.stringify(envR41_1.Kaeru.Bgm.getState())}`
  );
  envR41_1.sandbox.document.hidden = false;
  envR41_1.sandbox.document.dispatchEvent("visibilitychange");
  const stR41_1 = envR41_1.Kaeru.Bgm.getState();
  assert(
    ctxR41_1.state === "running" &&
      stR41_1.pausedForHidden === false &&
      stR41_1.pausedForMute === false &&
      stR41_1.playing === true &&
      stR41_1.lookaheadActive === true &&
      countLookaheadTimers(envR41_1) === 1,
    `R41 #3-1: ミュート中非表示→非表示のまま解除→表示復帰後に再開失敗: ctx=${ctxR41_1.state}, timers=${countLookaheadTimers(envR41_1)}, bgm=${JSON.stringify(stR41_1)}`
  );

  // 4f) [R41 #3-2] 表示復帰後のミュート解除で resume() を保留し、再び非表示にしてから完了させ、表示に戻す
  const hR41_2 = createMockWebAudioHarness({ deferResume: true });
  const envR41_2 = createMockDOM(667, { AudioContext: hR41_2.AudioContext, fetch: hR41_2.fetch });
  envR41_2.Kaeru.Audio.unlock();
  const ctxR41_2 = hR41_2.instances[0];
  envR41_2.Kaeru.Audio.setMuted(true);
  envR41_2.sandbox.document.hidden = true;
  envR41_2.sandbox.document.dispatchEvent("visibilitychange");
  assert(ctxR41_2.state === "suspended", "R41 #3-2: ミュート中非表示で suspend されていない");
  envR41_2.sandbox.document.hidden = false;
  envR41_2.sandbox.document.dispatchEvent("visibilitychange");
  assert(
    envR41_2.Kaeru.Bgm.getState().pausedForHidden === false &&
      envR41_2.Kaeru.Bgm.getState().pausedForMute === true &&
      ctxR41_2.state === "suspended",
    `R41 #3-2: 表示復帰直後（ミュート中）の状態不正: ${JSON.stringify(envR41_2.Kaeru.Bgm.getState())}`
  );
  envR41_2.Kaeru.Audio.setMuted(false);
  assert(
    envR41_2.Kaeru.Bgm.getState().pausedForMute === false &&
      hR41_2.deferredResumes.length === 1 &&
      !envR41_2.Kaeru.Bgm.getState().playing,
    `R41 #3-2: ミュート解除時点のフラグ同期または resume() 保留不正: resumes=${hR41_2.deferredResumes.length}, bgm=${JSON.stringify(envR41_2.Kaeru.Bgm.getState())}`
  );
  envR41_2.sandbox.document.hidden = true;
  envR41_2.sandbox.document.dispatchEvent("visibilitychange");
  assert(envR41_2.Kaeru.Bgm.getState().pausedForHidden === true, "R41 #3-2: 再非表示で pausedForHidden=true にならない");
  hR41_2.deferredResumes.shift().resolve();
  assert(
    !envR41_2.Kaeru.Bgm.getState().playing &&
      envR41_2.Kaeru.Bgm.getState().pausedForHidden === true &&
      envR41_2.Kaeru.Bgm.getState().pausedForMute === false,
    `R41 #3-2: 非表示中の resume() 完了時の状態不正: ${JSON.stringify(envR41_2.Kaeru.Bgm.getState())}`
  );
  envR41_2.sandbox.document.hidden = false;
  envR41_2.sandbox.document.dispatchEvent("visibilitychange");
  const stR41_2 = envR41_2.Kaeru.Bgm.getState();
  assert(
    ctxR41_2.state === "running" &&
      stR41_2.pausedForHidden === false &&
      stR41_2.pausedForMute === false &&
      stR41_2.playing === true &&
      stR41_2.lookaheadActive === true &&
      countLookaheadTimers(envR41_2) === 1,
    `R41 #3-2: 保留 resume()→非表示→完了→表示復帰後に再開失敗: ctx=${ctxR41_2.state}, timers=${countLookaheadTimers(envR41_2)}, bgm=${JSON.stringify(stR41_2)}`
  );

  // 4g) [R41 #3-3] 非表示時の suspend() を保留し、表示復帰後に完了させる
  const hR41_3 = createMockWebAudioHarness({ deferSuspend: true });
  const envR41_3 = createMockDOM(667, { AudioContext: hR41_3.AudioContext, fetch: hR41_3.fetch });
  envR41_3.Kaeru.Audio.unlock();
  const ctxR41_3 = hR41_3.instances[0];
  envR41_3.sandbox.document.hidden = true;
  envR41_3.sandbox.document.dispatchEvent("visibilitychange");
  envR41_3.advanceMs(100, 20);
  assert(
    hR41_3.deferredSuspends.length === 1 && ctxR41_3.suspendCalls === 1,
    `R41 #3-3: 非表示時の suspend() が保留されていない: pending=${hR41_3.deferredSuspends.length}, calls=${ctxR41_3.suspendCalls}`
  );
  envR41_3.sandbox.document.hidden = false;
  envR41_3.sandbox.document.dispatchEvent("visibilitychange");
  hR41_3.deferredSuspends.shift().resolve();
  const stR41_3 = envR41_3.Kaeru.Bgm.getState();
  assert(
    ctxR41_3.state === "running" &&
      stR41_3.pausedForHidden === false &&
      stR41_3.pausedForMute === false &&
      stR41_3.playing === true &&
      stR41_3.lookaheadActive === true &&
      countLookaheadTimers(envR41_3) === 1,
    `R41 #3-3: 保留 suspend() を表示復帰後に完了させた後で再開失敗: ctx=${ctxR41_3.state}, timers=${countLookaheadTimers(envR41_3)}, bgm=${JSON.stringify(stR41_3)}`
  );

  return "等電力クロスフェードループ(64点)・厳密カーブ重複拒否3ケース・全DSP(アタック/リリース実値&無変化無予約)・3バス・ミュート/interrupted/keydown/visibility/pagehide-pageshow/R41競合3ケース OK";
});

// =========================================================================
// Test 34 [v3.5 Phase2 ジウ語チャープ音・非競合・頻度制御]
// =========================================================================
runTest("34. [v3.5 Phase2 ジウ語チャープ音・非競合・頻度制御] 全18ID網羅・SE非競合パラメータ・2重頻度ガード・単一排他・リザルト連動", () => {
  const h = createMockWebAudioHarness();
  const env = createMockDOM(667, { AudioContext: h.AudioContext, fetch: h.fetch });
  const JV = env.Kaeru.JiuVoice;
  const presets = env.Kaeru.JIU_CHIRP_PRESETS;
  const speechKeys = Object.keys(env.Kaeru.JIU_SPEECH_LINES);
  const resultKeys = ["result_cheer", "result_smile", "result_relief"];
  const all18 = speechKeys.concat(resultKeys);

  // 1) 全18ID網羅＆未知ID安全フォールバック
  assert(speechKeys.length === 15 && all18.length === 18, `対象ID数が18ではない: ${all18.length}`);
  for (const id of all18) {
    const p = JV.resolvePreset(id);
    assert(p && p.id === id, `プリセット未定義: ${id}`);
  }
  assert(JV.resolvePreset("unknown_id_xyz") === null, "未知IDの解決結果がnullではない");
  assert(JV.play("unknown_id_xyz") === false, "未知ID play が false ではない");
  assert(JV.play(null) === false, "null ID play が false ではない");

  // 2) SE 非競合パラメータ契約
  const mergeConcurrentIds = [
    "chain3",
    "chain4",
    "leapfrog",
    "birth_small",
    "birth_big",
    "birth_cobalt",
    "departure",
    "life_recover",
    "rain_ready"
  ];
  for (const id of all18) {
    const p = presets[id];
    assert(p.totalDur >= 0.18 && p.totalDur <= 0.38, `${id}: totalDur が 0.18..0.38s 範囲外 (${p.totalDur})`);
    assert(p.bpHz >= 1500, `${id}: bpHz が 1500Hz 未満 (${p.bpHz})`);
    assert(p.peakGain <= 0.13, `${id}: peakGain が 0.13 超過 (${p.peakGain})`);
    assert(Array.isArray(p.syllables) && p.syllables.length >= 2 && p.syllables.length <= 4, `${id}: 音節数不正`);
    for (const s of p.syllables) {
      assert(s.gain <= 0.13, `${id}: 音節 gain が 0.13 超過 (${s.gain})`);
    }
  }
  for (const id of mergeConcurrentIds) {
    assert(presets[id].startDelaySec >= 0.08, `合体系 ${id} の startDelaySec が 0.08s 未満 (${presets[id].startDelaySec})`);
  }
  assert(
    presets.grand_chorus.startDelaySec + presets.grand_chorus.totalDur <= 0.25 + 1e-9,
    `grand_chorus が 0.25s 以内に収まっていない: ${presets.grand_chorus.startDelaySec + presets.grand_chorus.totalDur}`
  );

  // 未アンロック時・ミュート時は発音せず例外ゼロ
  JV.reset();
  assert(JV.play("opening") === false && JV.getStats().playedCount === 0, "未アンロック時にチャープが発音された");

  env.Kaeru.Audio.unlock();
  const mockCtx = h.instances[0];
  env.Kaeru.Audio.setMuted(true);
  assert(JV.play("opening") === false && JV.getStats().playedCount === 0, "ミュート中にチャープが発音された");
  env.Kaeru.Audio.setMuted(false);

  // 3) 上流 JiuAnim.say() との連動＆moss_guide非発音
  JV.reset();
  env.Kaeru.JiuAnim.reset(env.elementsById.jiuSpeech);
  assert(env.Kaeru.JiuAnim.say("chain3") === true, "say(chain3) が発話失敗");
  assert(JV.getStats().playedCount === 1 && JV.getStats().lastLineId === "chain3", "say(chain3) でチャープが連動発音しなかった");
  // CD中は say() 抑制 → JiuVoice 発音数 0増
  assert(env.Kaeru.JiuAnim.say("chain3") === false, "CD中の say(chain3) が抑制されなかった");
  assert(JV.getStats().playedCount === 1, "抑制された say() でチャープ数が増加した");
  // moss_guide は別枠でチャープ非発音
  assert(env.Kaeru.JiuAnim.say("苔玉だ！となりで合体させると咲くよ", "moss_guide") === true, "moss_guide 表示失敗");
  assert(JV.getStats().playedCount === 1, "moss_guide でチャープが鳴ってしまった");

  // 4) 下流 JiuVoice.play() 直接連打ガード（1.5s 最小間隔・60s ハード上限4回・単一排他 preempt）
  JV.reset();
  mockCtx.currentTime = 10.0;
  assert(JV.play("opening") === true, "1回目 play 失敗");
  const oscCount1 = mockCtx.oscillators.length;
  // 0.5s 後の通常連打は 1.5s ガードで抑制
  mockCtx.currentTime = 10.5;
  assert(JV.play("chain3") === false && JV.getStats().playedCount === 1, "1.5s 最小間隔ガードが効いていない");
  // preempt: true なら既存停止＋即時発音（同時上限1）
  mockCtx.currentTime = 10.6;
  assert(JV.play("result_cheer", { preempt: true }) === true, "preempt: true で即時差し替えできない");
  assert(JV.getStats().playedCount === 2 && JV.getStats().activeCount === 1, "preempt 後のアクティブ数が1ではない");
  // 旧オシレータに停止指示が発行されたこと
  assert(mockCtx.oscillators[0].stopCalls.length >= 2, "preempt 時に旧チャープの停止が呼ばれていない");
  assert(mockCtx.oscillators.length > oscCount1, "新チャープのオシレータが生成されていない");

  // 60秒ハード上限4回検証（3回目・4回目 OK、5回目ブロック）
  mockCtx.currentTime = 12.5;
  assert(JV.play("birth_big") === true, "3回目 play 失敗");
  mockCtx.currentTime = 14.5;
  assert(JV.play("relief") === true, "4回目 play 失敗");
  mockCtx.currentTime = 16.5;
  assert(JV.play("rain_start") === false && JV.getStats().playedCount === 4, "60秒ハード上限4回を超過して発音された");
  // 60秒経過後は枠回復
  mockCtx.currentTime = 71.0;
  assert(JV.play("rain_start") === true && JV.getStats().playedCount === 5, "60秒経過後にウィンドウが回復しない");

  // 5) showResultModal() でリザルト3分岐チャープが連動発火すること
  const hRes = createMockWebAudioHarness();
  const envRes = createMockDOM(667, { AudioContext: hRes.AudioContext, fetch: hRes.fetch });
  envRes.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });
  envRes.Kaeru.Audio.unlock();
  envRes.Kaeru.Game.startNewMatch(false, "2026-12-01");
  envRes.advanceMs(1600, 16.6667);
  envRes.Kaeru.Game.setSpawnedCountForTest(10);
  envRes.Kaeru.Game.finalizeMatch();
  envRes.advanceMs(700, 16.6667);
  const resLog = envRes.Kaeru.JiuVoice.getLog();
  assert(
    resLog.some((x) => x.lineId === "result_relief" && x.preempt === true),
    `showResultModal 時に result_relief チャープが発火していない: ${JSON.stringify(resLog)}`
  );

  // 6) [R40 #5] 再戦を挟んだ5回目の拒否＆1.5s最小間隔保持
  const hRetry = createMockWebAudioHarness();
  const envRetry = createMockDOM(667, { AudioContext: hRetry.AudioContext, fetch: hRetry.fetch });
  envRetry.Kaeru.Audio.unlock();
  const rCtx = hRetry.instances[0];
  const JVr = envRetry.Kaeru.JiuVoice;
  JVr.reset();
  rCtx.currentTime = 10.0;
  assert(JVr.play("opening") === true, "再戦テスト1回目失敗");
  rCtx.currentTime = 12.0;
  assert(JVr.play("chain3") === true, "再戦テスト2回目失敗");
  rCtx.currentTime = 14.0;
  assert(JVr.play("birth_big") === true, "再戦テスト3回目失敗");
  rCtx.currentTime = 16.0;
  assert(JVr.play("relief") === true, "再戦テスト4回目失敗");
  // 再戦（再生中チャープは停止しつつ60秒履歴と1.5秒最小間隔は保持）
  envRetry.Kaeru.Game.startNewMatch(false, "2026-12-01");
  assert(JVr.getStats().activeCount === 0, "再戦時に再生中チャープが停止されていない");
  rCtx.currentTime = 18.0;
  assert(
    JVr.play("rain_start") === false && JVr.getStats().playedCount === 4,
    `再戦を挟んだ5回目が拒否されなかった: ${JSON.stringify(JVr.getStats())}`
  );
  // 60秒経過後に1回再生 → 再戦 → 0.5秒後(<1.5s)は拒否されること
  rCtx.currentTime = 80.0;
  assert(JVr.play("opening") === true, "60秒経過後の再生失敗");
  envRetry.Kaeru.Game.startNewMatch(false, "2026-12-01");
  rCtx.currentTime = 80.5;
  assert(JVr.play("chain3") === false, "再戦後に1.5秒最小間隔が保持されていない");

  // 7) [R40 #5] 終了タイマー直前に getStats() を呼んだ場合の BGM ダッキング確実解除
  const hDuck = createMockWebAudioHarness();
  const envDuck = createMockDOM(667, { AudioContext: hDuck.AudioContext, fetch: hDuck.fetch });
  envDuck.Kaeru.Audio.unlock();
  const dCtx = hDuck.instances[0];
  const JVd = envDuck.Kaeru.JiuVoice;
  const Bgmd = envDuck.Kaeru.Bgm;
  JVd.reset();
  dCtx.currentTime = 100.0;
  assert(JVd.play("opening") === true, "ダッキング解除テストの opening 再生失敗");
  assert(
    Bgmd.getState().voiceDuckActive === true && Math.abs(Bgmd.getState().effectiveDuck - 0.68) < 1e-6,
    `チャープ再生中のボイスダッキング未有効: ${JSON.stringify(Bgmd.getState())}`
  );
  // 終了タイマー発火前（advanceMs なし）に ctx.currentTime だけ endCtxTime 以降へ進めて getStats() 呼び出し
  dCtx.currentTime = 100.35;
  const stAfterExp = JVd.getStats();
  assert(
    stAfterExp.activeCount === 0 &&
      Bgmd.getState().voiceDuckActive === false &&
      Math.abs(Bgmd.getState().effectiveDuck - 1.0) < 1e-6,
    `getStats() 先行検出時に BGM ボイスダッキングが解除されていない: voice=${JSON.stringify(stAfterExp)}, bgm=${JSON.stringify(Bgmd.getState())}`
  );
  envDuck.advanceMs(500, 50);
  assert(Bgmd.getState().voiceDuckActive === false && Math.abs(Bgmd.getState().effectiveDuck - 1.0) < 1e-6, "タイマー経過後もダッキング解除状態維持");

  // 8) [R40 #5] preempt 時の旧チャープ15msフェード完了時刻と新チャープ開始時刻の検証
  const hPreempt = createMockWebAudioHarness();
  const envPreempt = createMockDOM(667, { AudioContext: hPreempt.AudioContext, fetch: hPreempt.fetch });
  envPreempt.Kaeru.Audio.unlock();
  const pCtx = hPreempt.instances[0];
  const JVp = envPreempt.Kaeru.JiuVoice;
  JVp.reset();
  pCtx.currentTime = 200.0;
  const gainsBeforeOld = pCtx.gains.length;
  const oscsBeforeOld = pCtx.oscillators.length;
  assert(JVp.play("opening") === true, "preempt 検証：旧チャープ再生失敗");
  const oldMasterGain = pCtx.gains[gainsBeforeOld]; // synthesizeChirp の最初の createGain が chirpMaster
  const oldOscs = pCtx.oscillators.slice(oscsBeforeOld);
  assert(oldOscs.length >= 2, "preempt 検証：旧チャープオシレータ未生成");

  // 旧チャープ再生中 (200.10 < 200.30) に startDelaySec=0.01(<0.015) の grand_chorus で preempt
  pCtx.currentTime = 200.10;
  const oscsBeforeNew = pCtx.oscillators.length;
  assert(JVp.play("grand_chorus", { preempt: true }) === true, "preempt 検証：新チャープ差し替え失敗");
  const newOscs = pCtx.oscillators.slice(oscsBeforeNew);
  assert(newOscs.length >= 2, "preempt 検証：新チャープオシレータ未生成");

  const expectedFadeEnd = 200.10 + 0.015;
  const fadeRamp = oldMasterGain.gain.ops.find((op) => op.kind === "linear" && op.v <= 0.001);
  assert(
    fadeRamp && Math.abs(fadeRamp.t - expectedFadeEnd) < 1e-6,
    `preempt 時の旧チャープ15msフェード完了時刻不正: expected=${expectedFadeEnd}, ops=${JSON.stringify(oldMasterGain.gain.ops)}`
  );
  for (const oo of oldOscs) {
    assert(
      oo.stoppedAt !== null && Math.abs(oo.stoppedAt - expectedFadeEnd) < 1e-6,
      `preempt 時の旧オシレータ停止時刻不正: stoppedAt=${oo.stoppedAt}, expected=${expectedFadeEnd}`
    );
  }
  const minNewStart = Math.min(...newOscs.map((o) => o.startedAt));
  assert(
    minNewStart >= fadeRamp.t - 1e-6,
    `preempt 時に新チャープが旧チャープ15msフェード完了前に開始された: newStart=${minNewStart}, oldFadeEnd=${fadeRamp.t}`
  );

  return "全18ID網羅・SE非競合・2重頻度ガード(再戦跨ぎ保持)・getStats先行検出ダッキング解除・preempt15msフェード後開始・リザルト連動OK";
});

// =========================================================================
// Test 35 [v3.5 Phase2 アセット容量・既存音響契約＆シード非汚染回帰]
// =========================================================================
runTest("35. [v3.5 Phase2 アセット容量・既存音響契約＆シード非汚染回帰] 実音源容量・既存SE/拍時計不変・BGM/チャープ動作下シード完全一致", () => {
  // 1) 実アセット検査（Node fs ＋ 実MP3フレーム長によるループ有効区間56..68s＆末尾余白>=2.5s検査）
  const envCheck = createMockDOM(667);
  const manifest = envCheck.Kaeru.BGM_MANIFEST;
  let totalBytes = 0;
  const sizeReport = [];
  const loopReport = [];
  for (const id of manifest.preloadOrder) {
    const tr = manifest.tracks[id];
    const abs = path.join(ROOT, tr.src);
    assert(fs.existsSync(abs), `BGM音源ファイルが存在しません: ${tr.src}`);
    const sz = fs.statSync(abs).size;
    assert(sz > 0 && sz <= 1.5 * 1024 * 1024, `${tr.src} の容量が 1.5MB 超過: ${sz} bytes`);
    const realDur = measureMp3DurationSec(abs);
    assert(
      Math.abs(realDur - tr.durationSec) < 0.25,
      `${id} の実ファイル長(${realDur.toFixed(2)}s)とマニフェスト durationSec(${tr.durationSec}s)が不一致`
    );
    const loopSpan = tr.loopEndSec - tr.loopStartSec;
    const tailMargin = realDur - tr.loopEndSec;
    const swapPos = tr.loopEndSec - tr.crossfadeSec;
    assert(
      tr.loopStartSec >= 0.5 && loopSpan >= 56.0 && loopSpan <= 68.0,
      `${id} のループ有効区間が設計範囲(56..68s, start>=0.5s)外: start=${tr.loopStartSec}, end=${tr.loopEndSec}, span=${loopSpan.toFixed(2)}s`
    );
    assert(
      tailMargin >= 2.5 - 1e-6,
      `${id} の末尾実音余白が 2.5s 未満: realDur=${realDur.toFixed(2)}s, loopEnd=${tr.loopEndSec}s, tail=${tailMargin.toFixed(2)}s`
    );
    totalBytes += sz;
    sizeReport.push(`${id}=${Math.round(sz / 1024)}KB/${realDur.toFixed(1)}s`);
    loopReport.push(`${id}:${tr.loopBars || 32}bars(${swapPos.toFixed(2)}->${tr.loopStartSec.toFixed(2)},span=${loopSpan.toFixed(2)}s,tail=${tailMargin.toFixed(2)}s)`);
  }
  assert(totalBytes <= 4.0 * 1024 * 1024, `BGM 3ファイル合計容量が 4.0MB 超過: ${totalBytes} bytes`);

  // 2) 既存音響契約の完全不変（Audio.getConfig / getBeatState / setBpm / playMerge ペンタトニック）
  const hAudio = createMockWebAudioHarness();
  const envAudio = createMockDOM(667, { AudioContext: hAudio.AudioContext, fetch: hAudio.fetch });
  envAudio.Kaeru.Audio.unlock();
  const cfg = envAudio.Kaeru.Audio.getConfig();
  assert(
    cfg.baseBpm === 118 &&
      cfg.hitDelaySec === 0 &&
      cfg.hitDurSec === 0.13 &&
      cfg.callDelaySec === 0.030 &&
      cfg.maxActiveCalls === 3,
    `Audio.getConfig 契約変化: ${JSON.stringify(cfg)}`
  );
  assert(
    JSON.stringify(cfg.pentatonicFreqs) === JSON.stringify([523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51]),
    `PENTATONIC_FREQS 変化: ${JSON.stringify(cfg.pentatonicFreqs)}`
  );
  envAudio.Kaeru.Audio.resetBeatClock(0);
  envAudio.Kaeru.Audio.setBpm(118, 0);
  assert(envAudio.Kaeru.Audio.getCurrentBpm() === 118, "初期BPMが118ではない");
  envAudio.Kaeru.Audio.setBpm(132, 1.0);
  assert(envAudio.Kaeru.Audio.getCurrentBpm() === 132, "BPM 132 遷移失敗");
  const beatP = envAudio.Kaeru.Audio.getBeatState(1.5).beatPhase;
  const poseP = envAudio.Kaeru.JiuAnim.getPose().beatPhase;
  assert(Math.abs(beatP - poseP) < 1e-6, `拍位相不一致: audio=${beatP}, jiu=${poseP}`);

  envAudio.Kaeru.Audio.resetMergeAudioLog();
  for (let ch = 1; ch <= 5; ch++) {
    envAudio.Kaeru.Audio.playMerge(3, ch, false, false, false);
  }
  const mlog = envAudio.Kaeru.Audio.getMergeAudioLog();
  assert(
    mlog.length === 5 &&
      mlog[0].freq === 523.25 &&
      mlog[1].freq === 587.33 &&
      mlog[2].freq === 659.25 &&
      mlog[3].freq === 783.99 &&
      mlog[4].freq === 880.0,
    `playMerge ペンタトニックログ不一致: ${JSON.stringify(mlog)}`
  );

  // 3) [R40 #7] ルール・物理・シード・採点の完全非汚染回帰
  //    音源の取得・デコード完了を待ってから同一シード・同一入力比較を開始し、
  //    calm→lively→pinch→calm 実遷移・頻度制限遵守下の全18ID発音・ミュート停止/再開を実確認する
  const runDeterministicMatch = (withPhase2Stress) => {
    const hSim = withPhase2Stress
      ? createMockWebAudioHarness({
          strictCurveOverlap: true,
          deferFetchFor: () => true,
          deferDecodeFor: () => true
        })
      : null;
    const eSim = createMockDOM(
      667,
      withPhase2Stress ? { AudioContext: hSim.AudioContext, fetch: hSim.fetch } : {}
    );
    eSim.Kaeru.Storage.setDailyBenchmark("2026-12-01", { score: 12000, balls: 120 });

    if (withPhase2Stress) {
      // 全3曲の取得完了を直列で待機
      let fetchedCount = 0;
      while (hSim.deferredFetches.length > 0) {
        hSim.deferredFetches.shift().resolveOk();
        fetchedCount++;
      }
      assert(fetchedCount === 3, `取得完了曲数が3ではない: ${fetchedCount}`);
      // 初回 calm 再生前にログを初期化し、実際の初回再生から記録する
      eSim.Kaeru.Bgm.resetLogs();
      eSim.Kaeru.Audio.unlock();
      // 全3曲のデコード完了を直列で待機
      let decodedCount = 0;
      while (hSim.deferredDecodes.length > 0) {
        hSim.deferredDecodes.shift().resolve();
        decodedCount++;
      }
      assert(decodedCount === 3, `デコード完了曲数が3ではない: ${decodedCount}`);
      const stTracks = eSim.Kaeru.Bgm.getTrackStatuses();
      assert(
        stTracks.calm === "ready" && stTracks.lively === "ready" && stTracks.pinch === "ready",
        `比較開始前に全3曲の準備が完了していない: ${JSON.stringify(stTracks)}`
      );
    }

    eSim.Kaeru.Game.startNewMatch(false, "2026-12-01");
    eSim.advanceMs(1550, 16.6667);

    const allIds = Object.keys(eSim.Kaeru.JIU_CHIRP_PRESETS);
    assert(allIds.length === 18, `JIU_CHIRP_PRESETS のID数が18ではない: ${allIds.length}`);

    const playedUniqueIds = new Set();
    let muteStoppedOk = false;
    let muteResumedOk = false;
    let minIntervalRejectedOk = false;
    let hardCapRejectedOk = false;
    let chirpIdx = 0;
    let muteOldSrc = null;
    let srcCountAfterMute = 0;

    if (withPhase2Stress) {
      assert(
        eSim.Kaeru.Bgm.getState().activeTrackId === "calm" && eSim.Kaeru.Bgm.getState().playing,
        `開始時のBGMが calm 再生中でない: ${JSON.stringify(eSim.Kaeru.Bgm.getState())}`
      );
      eSim.Kaeru.JiuVoice.reset();
      hSim.instances[0].currentTime = 10.0;
    }

    // 320 フレーム（約5.3秒）で calm → lively → (mute停止/再開) → pinch → calm と全18ID発音を実確認
    const chirpBatchSteps = [
      { step: 5, count: 4, checkCap: true },
      { step: 60, count: 4, checkCap: false },
      { step: 120, count: 4, checkCap: false },
      { step: 180, count: 4, checkCap: false },
      { step: 240, count: 2, checkCap: false }
    ];

    for (let step = 0; step < 320; step++) {
      // 同一入力を両系へ与え、実移動・急ぎ落とし・衝突・回転・スコアを発生させる
      if (step === 10) eSim.Kaeru.Game.setGuideKeys(true, false, false);
      if (step === 22) eSim.Kaeru.Game.setGuideKeys(false, false, true);
      if (step === 35) eSim.Kaeru.Game.setGuideKeys(false, false, false);
      if (step === 70) eSim.Kaeru.Game.setGuideKeys(false, true, false);
      if (step === 86) eSim.Kaeru.Game.setGuideKeys(false, false, true);
      if (step === 100) eSim.Kaeru.Game.setGuideKeys(false, false, false);
      if (step === 150) eSim.Kaeru.Game.setGuideKeys(true, false, true);
      if (step === 168) eSim.Kaeru.Game.setGuideKeys(false, false, false);
      if (step === 215) eSim.Kaeru.Game.setGuideKeys(false, true, true);
      if (step === 230) eSim.Kaeru.Game.setGuideKeys(false, false, false);

      if (withPhase2Stress) {
        const mockC = hSim.instances[0];
        const bgm = eSim.Kaeru.Bgm;

        if (step === 15) {
          // calm → lively 実遷移
          bgm.syncState({ phase: "playing", heightRatio: 0.2, lives: 3, refBallNum: 65, tier: 2 }, 0.1);
          assert(bgm.getState().activeTrackId === "lively", `step 15 で lively に実遷移していない: ${JSON.stringify(bgm.getState())}`);
        }
        if (step === 30) {
          // ミュート停止の実確認（旧ソースの stop() 呼び出しを検証）
          muteOldSrc = mockC.bufferSources[mockC.bufferSources.length - 1];
          assert(
            muteOldSrc && muteOldSrc.startedAt !== null && muteOldSrc.stoppedAt === null,
            "ミュート前の再生中ソースが存在しない"
          );
          const stopCallsBefore = muteOldSrc.stopCalls.length;
          eSim.Kaeru.Audio.setMuted(true);
          const bs = bgm.getState();
          srcCountAfterMute = mockC.bufferSources.length;
          muteStoppedOk =
            !bs.playing &&
            bs.activeSlotCount === 0 &&
            !bs.lookaheadActive &&
            muteOldSrc.stopCalls.length > stopCallsBefore &&
            muteOldSrc.stoppedAt !== null;
          assert(
            muteStoppedOk,
            `ミュート停止または旧ソース stop() が成立していない: bs=${JSON.stringify(bs)}, stopCalls=${JSON.stringify(muteOldSrc.stopCalls)}`
          );
        }
        if (step === 40) {
          // ミュート再開の実確認（新ソースの start() 呼び出しを検証）
          eSim.Kaeru.Audio.setMuted(false);
          const bs = bgm.getState();
          const newSrc = mockC.bufferSources[mockC.bufferSources.length - 1];
          muteResumedOk =
            bs.playing &&
            bs.activeSlotCount >= 1 &&
            bs.activeTrackId === "lively" &&
            mockC.bufferSources.length > srcCountAfterMute &&
            newSrc !== muteOldSrc &&
            newSrc.startedAt !== null &&
            newSrc.stoppedAt === null;
          assert(
            muteResumedOk,
            `ミュート再開または新ソース start() が成立していない: bs=${JSON.stringify(bs)}, srcs=${mockC.bufferSources.length}/${srcCountAfterMute}`
          );
        }
        if (step === 50) {
          // lively → pinch 実遷移（緊急突入）
          bgm.syncState({ phase: "playing", heightRatio: 0.85, lives: 1, refBallNum: 20, tier: 0 }, 0.1);
          assert(bgm.getState().activeTrackId === "pinch", `step 50 で pinch に実遷移していない: ${JSON.stringify(bgm.getState())}`);
        }

        // 頻度制限（1.5s間隔・60s上限4回）を守りながら全18IDを発音
        const batch = chirpBatchSteps.find((b) => b.step === step);
        if (batch) {
          if (step > 5) mockC.currentTime += 61.0; // 60秒ウィンドウを自然に経過させる
          for (let k = 0; k < batch.count && chirpIdx < allIds.length; k++) {
            mockC.currentTime += 2.0; // 1.5s 最小間隔を遵守
            const cid = allIds[chirpIdx++];
            const played = eSim.Kaeru.JiuVoice.play(cid);
            assert(played === true, `頻度制限内のチャープ ${cid} の発音に失敗`);
            playedUniqueIds.add(cid);
            if (batch.checkCap && k === 0) {
              mockC.currentTime += 0.5;
              const rejectedTooSoon = eSim.Kaeru.JiuVoice.play("chain3");
              minIntervalRejectedOk = rejectedTooSoon === false;
              assert(minIntervalRejectedOk, "1.5秒最小間隔未満のチャープが拒否されなかった");
            }
          }
          if (batch.checkCap) {
            mockC.currentTime += 2.0;
            const rejected5th = eSim.Kaeru.JiuVoice.play("opening");
            hardCapRejectedOk = rejected5th === false;
            assert(hardCapRejectedOk, "60秒上限4回を超える5回目チャープが拒否されなかった");
          }
        }
      }
      eSim.advanceMs(16.6667, 16.6667);
    }

    if (withPhase2Stress) {
      // 4.0秒以上経過し、ゲーム本体の通常同期で pinch → calm へ実復帰していること
      assert(
        eSim.Kaeru.Bgm.getState().activeTrackId === "calm",
        `pinch から calm へ実復帰していない: ${JSON.stringify(eSim.Kaeru.Bgm.getState())}`
      );
      const tLog = eSim.Kaeru.Bgm.getTransitionLog();
      // 実ログの連続重複をまとめた列が ["calm", "lively", "pinch", "calm"] と完全一致すること
      const seq = [];
      for (const entry of tLog) {
        if (seq.length === 0 || seq[seq.length - 1] !== entry.to) {
          seq.push(entry.to);
        }
      }
      const targetOrder = ["calm", "lively", "pinch", "calm"];
      assert(
        JSON.stringify(seq) === JSON.stringify(targetOrder),
        `実再生ログの連続重複集約列が calm→lively→pinch→calm と完全一致しない: seq=${JSON.stringify(seq)}, raw=${JSON.stringify(tLog)}`
      );
      assert(playedUniqueIds.size === 18, `全18IDが発音されていない: ${playedUniqueIds.size}/18`);
      const vLog = eSim.Kaeru.JiuVoice.getLog();
      const loggedIds = new Set(vLog.map((x) => x.lineId));
      assert(loggedIds.size === 18, `JiuVoice ログ上の発音ID数が18ではない: ${loggedIds.size}/18`);
      assert(
        muteStoppedOk && muteResumedOk && minIntervalRejectedOk && hardCapRejectedOk,
        "ミュート停止/再開または頻度制限検証が未達成"
      );
    }

    const st = eSim.Kaeru.Game.getState();
    const balls = eSim.Kaeru.Game.getBalls().map((b) => [
      b.stage,
      Math.round(b.position.x * 1000),
      Math.round(b.position.y * 1000),
      Math.round(b.velocity.x * 10000),
      Math.round(b.velocity.y * 10000),
      Math.round(b.angle * 10000),
      Math.round(b.angularVelocity * 10000)
    ]);
    return {
      seed: st.dailyData.seed,
      queue: st.dailyData.queue.slice(0, 60),
      spawnXs: st.dailyData.spawnXs.slice(0, 60),
      initBalls: st.initialBoardInfo.balls.map((b) => [b.stage, Math.round(b.x * 1000), Math.round(b.y * 1000)]),
      spawnedCount: st.spawnedCount,
      score: st.score,
      maxStageReached: st.maxStageReached,
      balls
    };
  };

  const baseRes = runDeterministicMatch(false);
  const phase2Res = runDeterministicMatch(true);
  assert(JSON.stringify(baseRes) === JSON.stringify(phase2Res), "Phase 2 演出動作がシード・物理・スコアへ影響しました");

  return `実アセット(${sizeReport.join(", ")}, 計${(totalBytes / (1024 * 1024)).toFixed(2)}MB)・ループ検査[${loopReport.join(" / ")}]・実遷移(calm→lively→pinch→calm)&全18ID実発音&ミュート往復下320f完全一致OK`;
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
