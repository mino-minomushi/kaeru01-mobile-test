(() => {
  "use strict";

  const app = document.getElementById("app");
  const light = document.getElementById("light");
  const { characters: people, works, movies, episode } = catalog;

  /* ==========================================================================
     Canonical Routing (mirrors v2_spec/routes.mjs)
     ========================================================================== */
  const ids = Object.freeze(["jiu", "amane", "minawa", "frosh", "tsuyu", "azuri", "riu"]);
  const otherIds = Object.freeze(["amane", "minawa", "frosh", "tsuyu", "azuri", "riu"]);

  function checked(id) {
    if (!ids.includes(id)) throw new RangeError("Unknown resident ID");
    return id;
  }

  const storyHash = id => "#story/" + checked(id);
  const profileHash = id => "#" + checked(id);

  function resolveResident(hash) {
    if (typeof hash !== "string") return null;
    const story = hash.startsWith("#story/");
    const id = hash.slice(story ? "#story/".length : 1);
    if (!hash.startsWith("#") || !ids.includes(id)) return null;
    return {
      id,
      start: story ? "story" : "profile",
      storyType: story ? (id === "jiu" ? "episode1" : "short") : null
    };
  }

  window.__springRoutes = { ids, storyHash, profileHash, resolveResident };

  const isPublicEdition = document.documentElement.dataset.edition === "public";
  const storyIdSet = isPublicEdition
    ? new Set(Array.isArray(catalog.storyIds) ? catalog.storyIds.filter(id => ids.includes(id)) : [])
    : new Set(ids);
  const canOpenStory = id => ids.includes(id) && storyIdSet.has(checked(id));
  const COMPACT_GAME_IDS = Object.freeze(["frosh", "azuri", "riu"]);
  let previewCompanionHandlers = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ==========================================================================
     Assets, Icons & Constants
     ========================================================================== */
  const asset = f => images[f] || "https://img.ru-amayadori.com/world_preview/" + f;
  const art = (src, alt = "", attrs = "") =>
    '<img draggable="false" src="' + asset(src) + '" alt="' + alt + '"' + attrs + ">";
  function springPicture(alt = "", attrs = "") {
    const forceOriginal = new URLSearchParams(location.search).has("original");
    const webpSrc = asset("spring.webp");
    const pngSrc = images["spring.png"] || (images["spring.webp"] ? images["spring.webp"] : asset("spring.png"));
    if (forceOriginal) {
      return '<img draggable="false" src="' + pngSrc + '" alt="' + alt + '"' + attrs + ">";
    }
    return (
      '<picture class="print-art">' +
        '<source srcset="' + webpSrc + '" type="image/webp">' +
        '<img draggable="false" src="' + pngSrc + '" alt="' + alt + '"' + attrs + ">" +
      "</picture>"
    );
  }

  const EP1_BASE = (typeof window.EP1_ASSET_BASE === "string" && window.EP1_ASSET_BASE)
    ? window.EP1_ASSET_BASE
    : "https://img.ru-amayadori.com/jiu_ep1/";

  const ep1Url = name => EP1_BASE + name;

  const paths = {
    leaf: "M3 20Q14 16 19 6M6 17C1 5 16 7 21 3Q21 23 6 17ZM11 14L11 10M11 14L16 15",
    book: "M2 5Q7 3 12 7Q17 3 22 5L22 20Q17 18 12 21Q7 18 2 20ZM12 7V21",
    pic: "M3 4H21V20H3ZM3 16L9 10L14 15L17 12L21 16M15 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0",
    music: "M9 17V5L20 3V15M9 9L20 7M9 17a3.5 2.5 0 1 1 -7 0a3.5 2.5 0 1 1 7 0M20 15a3.5 2.5 0 1 1 -7 0a3.5 2.5 0 1 1 7 0",
    game: "M8 6H16Q21 5 22 17Q22 23 16 16H8Q2 23 2 17Q3 5 8 6ZM6 11H10M8 9V13M15 12h.5M18 10h.5",
    menu: "M4 8H20M4 15H20",
    tag: "M3 3H12L22 13L13 22L3 12ZM7 7a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0",
    replay: "M3.5 12a8.5 8.5 0 1 1 2.2 5.7M3.5 6.5V12h5.5"
  };
  const icon = k => '<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[k] + '"/></svg>';

  const nav = [
    ["stories", "おはなし"],
    ["album", "アルバム"],
    ["songs", "うたと動画"],
    ["games", "あそびば"]
  ];
  const menus = nav.map(([k, n]) => '<a href="#' + k + '">' + n + "</a>").join("");
  const ext = ' target="_blank" rel="noopener"';
  const MENU_ICON_SVG =
    '<svg class="menu-icon" viewBox="0 0 24 14" width="24" height="14" aria-hidden="true" focusable="false">' +
      '<line x1="1" y1="3" x2="23" y2="3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
      '<line x1="1" y1="11" x2="23" y2="11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
    "</svg>";
  const GAME_URLS = Object.freeze({
    jumper: people.amane.game,
    kaerudama: people.jiu.game
  });
  window.__springGames = GAME_URLS;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  const POS_KEY = "jiu_spring_pos";
  const LABELS_KEY = "jiu_spring_labels";
  const TARGET_KEY = "jiu_spring_target";

  /* ==========================================================================
     Application State
     ========================================================================== */
  let pos = loadPos();
  let labels = loadLabels();
  let lastSpringTarget = loadTarget();
  let visitedSpring = false;
  let globalAudioEnabled = false;
  let sharedTocBackdrop = null;
  let sharedTocDialog = null;
  let sharedTocCloseBtn = null;
  let sharedTocOpen = false;
  let sharedTocTrigger = null;
  let sharedTocCloseTimer = null;

  let galleries = {};
  let items = [];
  let isVideo = false;
  let view = 0;
  let lastFocus = null;
  let navigatingFromLight = false;

  let onMapResize = null;
  let ep1Instance = null;
  let storyBookInstance = null;
  let springExtrasInstance = null;
  let routeToken = 0;
  let ep1TransitionInFlight = false;
  let lastRenderedHash = null;

  const ep1PreloadCache = new Map();
  const debugStats = {
    ep1ActiveCount: 0,
    ep1TotalMounts: 0,
    ep1AudioContextsCreated: 0,
    lastEp1Phase: null
  };
  window.__ep1Debug = debugStats;

  function loadPos() {
    try {
      const raw = sessionStorage.getItem(POS_KEY);
      if (raw !== null) {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 0 && n <= 1) return n;
      }
    } catch {}
    return 0.5;
  }

  function savePos() {
    try { sessionStorage.setItem(POS_KEY, String(pos)); } catch {}
  }

  function loadLabels() {
    try { return sessionStorage.getItem(LABELS_KEY) === "1"; } catch {}
    return false;
  }

  function saveLabels() {
    try { sessionStorage.setItem(LABELS_KEY, labels ? "1" : "0"); } catch {}
  }

  function loadTarget() {
    try { return sessionStorage.getItem(TARGET_KEY) || ""; } catch {}
    return "";
  }

  function saveTarget(t) {
    lastSpringTarget = t || "";
    try {
      if (lastSpringTarget) sessionStorage.setItem(TARGET_KEY, lastSpringTarget);
      else sessionStorage.removeItem(TARGET_KEY);
    } catch {}
  }

  function waitMs(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
  }

  function currentEp1Layout() {
    return window.innerWidth / Math.max(window.innerHeight, 1) <= 1.0 ? "tall" : "wide";
  }

  function preloadImage(url) {
    if (ep1PreloadCache.has(url)) return ep1PreloadCache.get(url);
    const p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(() => resolve(url), () => resolve(url));
        } else {
          resolve(url);
        }
      };
      img.onerror = () => {
        ep1PreloadCache.delete(url);
        reject(new Error("Failed to load " + url));
      };
      img.src = url;
    });
    ep1PreloadCache.set(url, p);
    return p;
  }

  function preloadEp1(layout) {
    const baseFile = layout === "tall" ? "tall_before_v2.webp" : "wide_before_v2.webp";
    const faceFiles = layout === "tall"
      ? ["tall_face_down_v2.webp", "tall_face_blink_v2.webp", "tall_face_viewer_v2.webp"]
      : ["wide_face_down.webp", "wide_face_blink.webp", "wide_face_viewer.webp"];
    // Kick off face parts in background immediately (non-blocking for first paint)
    faceFiles.forEach(f => preloadImage(ep1Url(f)).catch(() => {}));
    return preloadImage(ep1Url(baseFile));
  }

  function stopMedia() {
    const v = light.querySelector("video");
    if (v) {
      try { v.pause(); } catch {}
      v.removeAttribute("src");
      try { v.load(); } catch {}
    }
  }

  function removePageTurnVeils() {
    document.querySelectorAll(".page-turn-veil").forEach(el => el.remove());
  }

  function syncAudioButton(btn, stateEl, enabled) {
    if (!btn) return;
    const on = Boolean(enabled);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute(
      "aria-label",
      on ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます"
    );
    if (stateEl) stateEl.textContent = on ? "on" : "off";
  }

  function renderTopBar() {
    return (
      '<header class="ui-topbar">' +
        '<a class="brand-link" href="#spring">Ama Yadori</a>' +
        '<div class="top-actions">' +
          '<button type="button" class="text-btn audio-btn" data-ui="audio-btn" aria-pressed="' + String(globalAudioEnabled) + '" aria-label="' + (globalAudioEnabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます") + '">' +
            '<span class="audio-label-ja">音</span>' +
            '<span class="audio-state" data-ui="audio-state">' + (globalAudioEnabled ? "on" : "off") + "</span>" +
          "</button>" +
          '<button type="button" class="icon-btn menu-btn" data-ui="menu-btn" aria-expanded="false" aria-controls="spring-toc-dialog" aria-label="目次を開く">' +
            MENU_ICON_SVG +
          "</button>" +
        "</div>" +
      "</header>"
    );
  }

  function ensureSharedToc() {
    if (sharedTocBackdrop) return;
    const wrap = document.createElement("div");
    wrap.className = "ui-toc-backdrop";
    wrap.id = "spring-toc-backdrop";
    wrap.hidden = true;
    wrap.innerHTML =
      '<div id="spring-toc-dialog" class="ui-toc-dialog" role="dialog" aria-modal="true" aria-labelledby="spring-toc-heading">' +
        '<div class="ui-toc-header">' +
          '<h2 id="spring-toc-heading" class="ui-toc-heading">目次</h2>' +
          '<button type="button" class="icon-btn ui-toc-close-btn" id="spring-toc-close-btn" aria-label="目次を閉じる">' +
            '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">' +
              '<line x1="3" y1="3" x2="17" y2="17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
              '<line x1="17" y1="3" x2="3" y2="17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
            "</svg>" +
          "</button>" +
        "</div>" +
        '<p class="ui-toc-sub">雨の泉に暮らす、ジウと仲間たち</p>' +
        '<nav aria-label="雨の泉の目次">' +
          '<ul class="ui-toc-list">' +
            '<li><a href="#spring">泉にもどる</a></li>' +
            '<li><a href="#index">泉の目次（住人の紹介）</a></li>' +
            '<li><a href="#stories">おはなし</a></li>' +
            '<li><a href="#album">アルバム</a></li>' +
            '<li><a href="#songs">うたと動画</a></li>' +
            '<li><a href="#games">あそびば</a></li>' +
            '<li class="ui-toc-divider" aria-hidden="true"></li>' +
            '<li><a href="' + GAME_URLS.kaerudama + '"' + ext + ">ジウちゃんのカエル玉</a></li>" +
            '<li><a href="' + GAME_URLS.jumper + '"' + ext + ">かえるジャンパー</a></li>" +
            '<li class="ui-toc-divider" aria-hidden="true"></li>' +
            '<li><a href="https://ru-amayadori.com/"' + ext + ">Ama Yadori へ</a></li>" +
          "</ul>" +
        "</nav>" +
      "</div>";
    document.body.appendChild(wrap);
    sharedTocBackdrop = wrap;
    sharedTocDialog = wrap.querySelector("#spring-toc-dialog");
    sharedTocCloseBtn = wrap.querySelector("#spring-toc-close-btn");

    sharedTocCloseBtn.addEventListener("click", () => closeSharedToc(true));
    sharedTocBackdrop.addEventListener("click", e => {
      if (e.target === sharedTocBackdrop) closeSharedToc(true);
    });
    sharedTocDialog.querySelectorAll("a[href]").forEach(a => {
      a.addEventListener("click", () => closeSharedToc(false));
    });
    document.addEventListener("keydown", e => {
      if (!sharedTocOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeSharedToc(true);
        return;
      }
      if (e.key === "Tab") {
        const focusables = Array.from(sharedTocDialog.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !sharedTocDialog.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !sharedTocDialog.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  function openSharedToc(triggerEl) {
    ensureSharedToc();
    if (sharedTocOpen) return;
    sharedTocOpen = true;
    sharedTocTrigger = triggerEl || document.activeElement;
    if (sharedTocTrigger && typeof sharedTocTrigger.setAttribute === "function") {
      sharedTocTrigger.setAttribute("aria-expanded", "true");
    }
    if (sharedTocCloseTimer) {
      window.clearTimeout(sharedTocCloseTimer);
      sharedTocCloseTimer = null;
    }
    sharedTocBackdrop.hidden = false;
    requestAnimationFrame(() => {
      if (sharedTocOpen) sharedTocBackdrop.classList.add("is-open");
    });
    sharedTocCloseBtn.focus();
  }

  function closeSharedToc(restoreFocus) {
    if (!sharedTocOpen || !sharedTocBackdrop) return;
    sharedTocOpen = false;
    const trigger = sharedTocTrigger;
    sharedTocTrigger = null;
    if (trigger && typeof trigger.setAttribute === "function") {
      trigger.setAttribute("aria-expanded", "false");
    }
    sharedTocBackdrop.classList.remove("is-open");
    const finish = () => {
      if (!sharedTocOpen && sharedTocBackdrop) sharedTocBackdrop.hidden = true;
    };
    if (motion.matches) {
      finish();
    } else {
      if (sharedTocCloseTimer) window.clearTimeout(sharedTocCloseTimer);
      sharedTocCloseTimer = window.setTimeout(finish, 220);
    }
    if (restoreFocus && trigger && document.contains(trigger) && typeof trigger.focus === "function") {
      trigger.focus();
    }
  }

  function bindTopBar(root) {
    if (!root) return;
    const audioBtn = root.querySelector('[data-ui="audio-btn"]');
    const audioState = root.querySelector('[data-ui="audio-state"]');
    const menuBtn = root.querySelector('[data-ui="menu-btn"]');
    if (audioBtn) {
      syncAudioButton(audioBtn, audioState, globalAudioEnabled);
      audioBtn.onclick = () => {
        globalAudioEnabled = !globalAudioEnabled;
        syncAudioButton(audioBtn, audioState, globalAudioEnabled);
        if (springExtrasInstance && typeof springExtrasInstance.onAudioChange === "function") {
          springExtrasInstance.onAudioChange(globalAudioEnabled);
        }
      };
    }
    if (menuBtn) {
      menuBtn.onclick = () => openSharedToc(menuBtn);
    }
  }

  window.__springUI = {
    openToc: openSharedToc,
    closeToc: closeSharedToc,
    isAudioEnabled: () => globalAudioEnabled,
    setAudioEnabled(val) {
      globalAudioEnabled = Boolean(val);
      if (springExtrasInstance && typeof springExtrasInstance.onAudioChange === "function") {
        springExtrasInstance.onAudioChange(globalAudioEnabled);
      }
    },
    syncAudioButton
  };

  function teardownActiveView({ keepVeil = false } = {}) {
    closeSharedToc(false);
    if (springExtrasInstance) {
      try { springExtrasInstance.destroy(); } catch {}
      springExtrasInstance = null;
    }
    if (ep1Instance) {
      try { ep1Instance.destroy(); } catch {}
      ep1Instance = null;
    }
    if (storyBookInstance) {
      try { storyBookInstance.destroy(); } catch {}
      storyBookInstance = null;
    }
    if (onMapResize) {
      window.removeEventListener("resize", onMapResize);
      onMapResize = null;
    }
    if (!keepVeil) removePageTurnVeils();
    if (light.open) {
      navigatingFromLight = true;
      light.close();
    }
    stopMedia();
  }

  /* ==========================================================================
     Embedded Episode 1 Picture-Book Controller (Scoped from jiu-episode/preview)
     Preserves artwork, copy, interactions, audio, timing, and state machine.
     ========================================================================== */
  const EP1_LAYOUTS = {
    wide: {
      vbW: 1672,
      vbH: 941,
      tip: { x: 669, y: 670 },
      land: { x: 669, y: 772 },
      dropScale: 1.48,
      rainbow: { rx: 215, ry: 36 },
      preRipples: [
        { rx: 42, ry: 7.0, sw: 1.4 },
        { rx: 74, ry: 12.2, sw: 1.15 },
        { rx: 106, ry: 17.5, sw: 0.95 }
      ],
      rippleWidths: [1.65, 1.25, 1.55, 0.95],
      maskLilypad: { cx: 296, cy: 795, rx: 133, ry: 27 },
      maskFrog: "236,792 254,744 292,718 332,682 385,692 385,704 362,744 372,796 280,800",
      rainbowGrad: "url(#ep1-rainbow-foil-wide)",
      rainbowAuraWidth: 11,
      rainbowAuraOpacity: 0.44,
      rainbowRingWidth: 4.8,
      rainbowRingOpacity: 0.94,
      rainbowVar1Width: 6.4,
      rainbowVar1Opacity: 0.48,
      rainbowVar2Width: 1.85,
      rainbowVar2Opacity: 0.78,
      rainbowGroupMaxOpacity: 1.0,
      glintScale: 1.38
    },
    tall: {
      vbW: 966,
      vbH: 1628,
      tip: { x: 445, y: 964 },
      land: { x: 445, y: 1221 },
      dropScale: 1.64,
      rainbow: { rx: 256, ry: 72 },
      preRipples: [
        { rx: 58, ry: 16.5, sw: 2.2 },
        { rx: 100, ry: 28.5, sw: 1.8 },
        { rx: 142, ry: 40.5, sw: 1.4 }
      ],
      rippleWidths: [2.2, 1.65, 2.1, 1.3],
      maskLilypad: { cx: 108, cy: 1112, rx: 146, ry: 37 },
      maskFrog: "44,1112 52,1076 92,1022 146,984 176,974 208,982 212,1004 190,1046 184,1084 208,1110 120,1124",
      rainbowGrad: "url(#ep1-rainbow-foil-tall)",
      rainbowAuraWidth: 13,
      rainbowAuraOpacity: 0.34,
      rainbowRingWidth: 5.4,
      rainbowRingOpacity: 0.88,
      rainbowVar1Width: 7.4,
      rainbowVar1Opacity: 0.38,
      rainbowVar2Width: 2.0,
      rainbowVar2Opacity: 0.70,
      rainbowGroupMaxOpacity: 0.94,
      glintScale: 1.62
    }
  };

  const EP1_CONTROLS_START = isPublicEdition ? 2800 : 2220;
  const EP1_CONTROLS_FADE = isPublicEdition ? 200 : 380;
  const EP1_TIMELINE = {
    NECK_END: 160,
    SPLASH_AT: 480,
    SPLASH_END: 950,
    RAINBOW_START: 950,
    RAINBOW_END: 1600,
    BLINK_START: 1740,
    BLINK_END: 1890,
    GAZE_END: 2100,
    LINE_START: 2100,
    CONTROLS_START: EP1_CONTROLS_START,
    CONTROLS_FADE: EP1_CONTROLS_FADE,
    TOTAL: EP1_CONTROLS_START + EP1_CONTROLS_FADE
  };

  function getEp1NavigationData() {
    const target = people.amane;
    if (isPublicEdition && !canOpenStory("amane")) {
      const href = profileHash("amane");
      const label = target.name + "に会う";
      const ariaLabel = label + "（" + target.name + "の紹介）";
      return {
        nextHref: href,
        nextLabel: label,
        nextAriaLabel: ariaLabel,
        tocIndexLabel: "泉のみんなに会う",
        tocNextLabel: label,
        tocNextAriaLabel: ariaLabel
      };
    }
    return {
      nextHref: storyHash("amane"),
      nextLabel: "つぎのお話",
      nextAriaLabel: "つぎのお話　" + target.name,
      tocIndexLabel: "泉の目次（住人の紹介）",
      tocNextLabel: "つぎのお話　" + target.name,
      tocNextAriaLabel: ""
    };
  }

  function ep1Markup() {
    const navData = getEp1NavigationData();
    const tocNextAriaAttr = navData.tocNextAriaLabel
      ? ' aria-label="' + escapeHtml(navData.tocNextAriaLabel) + '"'
      : "";
    return (
      '<div class="ep1-root">' +
        '<div class="ep1-stage" data-ep1="stage" data-state="idle" data-layout="wide" data-face="base" data-controls="pre">' +
          '<header class="top-bar">' +
            '<a class="brand-link" href="#spring">Ama Yadori</a>' +
            '<div class="top-actions">' +
              '<button type="button" class="text-btn audio-btn" data-ep1="audio-btn" aria-pressed="false" aria-label="効果音：オフ。押すとオンに切り替えます">' +
                '<span class="audio-label-ja">音</span>' +
                '<span class="audio-state" data-ep1="audio-state">off</span>' +
              "</button>" +
              '<button type="button" class="icon-btn menu-btn" data-ep1="menu-btn" aria-expanded="false" aria-controls="ep1-toc-dialog" aria-label="目次を開く">' +
                '<svg class="menu-icon" viewBox="0 0 24 14" width="24" height="14" aria-hidden="true" focusable="false">' +
                  '<line x1="1" y1="3" x2="23" y2="3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
                  '<line x1="1" y1="11" x2="23" y2="11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
                "</svg>" +
              "</button>" +
            "</div>" +
          "</header>" +

          '<section class="scene-wrap" aria-label="ジウ第一話「雨の泉」の場面">' +
            '<div class="art-frame" data-ep1="art-frame">' +
              '<picture class="art-picture art-base" data-ep1="art-base">' +
                '<source media="(max-aspect-ratio: 1/1)" srcset="' + ep1Url("tall_before_v2.webp") + '" type="image/webp">' +
                '<img src="' + ep1Url("wide_before_v2.webp") + '" alt="雨上がりの泉。大きな葉の上でジウが両手をつき、小さなアマガエルと一緒に葉先を見つめている飛び出す絵本" width="1672" height="941" decoding="async" fetchpriority="high" draggable="false">' +
              "</picture>" +

              '<div class="face-stage" data-ep1="face-stage" aria-hidden="true">' +
                '<picture class="face-part" data-ep1="face-down">' +
                  '<source media="(max-aspect-ratio: 1/1)" srcset="' + ep1Url("tall_face_down_v2.webp") + '" type="image/webp">' +
                  '<img src="' + ep1Url("wide_face_down.webp") + '" alt="" decoding="async" draggable="false">' +
                "</picture>" +
                '<picture class="face-part" data-ep1="face-blink">' +
                  '<source media="(max-aspect-ratio: 1/1)" srcset="' + ep1Url("tall_face_blink_v2.webp") + '" type="image/webp">' +
                  '<img src="' + ep1Url("wide_face_blink.webp") + '" alt="" decoding="async" draggable="false">' +
                "</picture>" +
                '<picture class="face-part" data-ep1="face-viewer">' +
                  '<source media="(max-aspect-ratio: 1/1)" srcset="' + ep1Url("tall_face_viewer_v2.webp") + '" type="image/webp">' +
                  '<img src="' + ep1Url("wide_face_viewer.webp") + '" alt="" decoding="async" draggable="false">' +
                "</picture>" +
              "</div>" +

              '<svg class="fx-svg" data-ep1="fx-svg" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
                "<defs>" +
                  '<radialGradient id="ep1-drop-body-grad" cx="42%" cy="32%" r="68%" fx="34%" fy="26%">' +
                    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>' +
                    '<stop offset="32%" stop-color="#eef7f9" stop-opacity="0.14"/>' +
                    '<stop offset="58%" stop-color="#b4d9e2" stop-opacity="0.26"/>' +
                    '<stop offset="78%" stop-color="#f6dec0" stop-opacity="0.54"/>' +
                    '<stop offset="93%" stop-color="#e8c39b" stop-opacity="0.62"/>' +
                    '<stop offset="100%" stop-color="#7c8f7d" stop-opacity="0.48"/>' +
                  "</radialGradient>" +
                  '<linearGradient id="ep1-drop-upper-refract" x1="18%" y1="8%" x2="82%" y2="72%">' +
                    '<stop offset="0%" stop-color="#699da8" stop-opacity="0.42"/>' +
                    '<stop offset="36%" stop-color="#a6d2dc" stop-opacity="0.22"/>' +
                    '<stop offset="62%" stop-color="#ffffff" stop-opacity="0.04"/>' +
                    '<stop offset="86%" stop-color="#f4c58e" stop-opacity="0.46"/>' +
                    '<stop offset="100%" stop-color="#c49a76" stop-opacity="0.34"/>' +
                  "</linearGradient>" +
                  '<radialGradient id="ep1-drop-warm-belly" cx="52%" cy="84%" r="44%">' +
                    '<stop offset="0%" stop-color="#fff8e3" stop-opacity="0.88"/>' +
                    '<stop offset="46%" stop-color="#f9d8a9" stop-opacity="0.64"/>' +
                    '<stop offset="82%" stop-color="#d5e9ef" stop-opacity="0.22"/>' +
                    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
                  "</radialGradient>" +
                  '<linearGradient id="ep1-drop-rim-stroke" x1="15%" y1="0%" x2="85%" y2="100%">' +
                    '<stop offset="0%" stop-color="#5d7854" stop-opacity="0.52"/>' +
                    '<stop offset="35%" stop-color="#5a7f86" stop-opacity="0.44"/>' +
                    '<stop offset="72%" stop-color="#8b7a5e" stop-opacity="0.54"/>' +
                    '<stop offset="100%" stop-color="#6b8075" stop-opacity="0.42"/>' +
                  "</linearGradient>" +
                  '<linearGradient id="ep1-drop-glint-grad" x1="0%" y1="0%" x2="100%" y2="100%">' +
                    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>' +
                    '<stop offset="44%" stop-color="#ffffff" stop-opacity="0.88"/>' +
                    '<stop offset="56%" stop-color="#fffdf4" stop-opacity="0.92"/>' +
                    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
                  "</linearGradient>" +
                  '<linearGradient id="ep1-pre-reflect-grad" x1="0%" y1="0%" x2="0%" y2="100%">' +
                    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.58"/>' +
                    '<stop offset="55%" stop-color="#fff9eb" stop-opacity="0.30"/>' +
                    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
                  "</linearGradient>" +
                  '<clipPath id="ep1-drop-clip"><path d="M 0,-2 C 1.4,0.5 7.4,12.5 12.8,22.2 C 16.4,28.8 15.6,38.4 9.8,43.2 C 4.2,47.4 -4.2,47.4 -9.8,43.2 C -15.6,38.4 -16.4,28.8 -12.8,22.2 C -7.4,12.5 -1.4,0.5 0,-2 Z"/></clipPath>' +
                  '<linearGradient id="ep1-rainbow-foil-tall" x1="2%" y1="44%" x2="98%" y2="56%">' +
                    '<stop offset="0%" stop-color="#f8aac2" stop-opacity="0.72"/>' +
                    '<stop offset="15%" stop-color="#ffd09b" stop-opacity="0.86"/>' +
                    '<stop offset="32%" stop-color="#fff6ae" stop-opacity="0.96"/>' +
                    '<stop offset="50%" stop-color="#9cf2d2" stop-opacity="0.92"/>' +
                    '<stop offset="68%" stop-color="#96daff" stop-opacity="0.86"/>' +
                    '<stop offset="84%" stop-color="#c8b6f8" stop-opacity="0.78"/>' +
                    '<stop offset="100%" stop-color="#f6aecb" stop-opacity="0.70"/>' +
                  "</linearGradient>" +
                  '<linearGradient id="ep1-rainbow-foil-wide" x1="2%" y1="42%" x2="98%" y2="58%">' +
                    '<stop offset="0%" stop-color="#faa8c4" stop-opacity="0.86"/>' +
                    '<stop offset="15%" stop-color="#ffd396" stop-opacity="0.95"/>' +
                    '<stop offset="32%" stop-color="#fff9b8" stop-opacity="1.0"/>' +
                    '<stop offset="50%" stop-color="#9ff8d8" stop-opacity="0.98"/>' +
                    '<stop offset="68%" stop-color="#9ce2ff" stop-opacity="0.94"/>' +
                    '<stop offset="84%" stop-color="#ccbaf9" stop-opacity="0.88"/>' +
                    '<stop offset="100%" stop-color="#f8b0d0" stop-opacity="0.84"/>' +
                  "</linearGradient>" +
                  '<linearGradient id="ep1-rainbow-rim-grad" x1="6%" y1="10%" x2="94%" y2="90%">' +
                    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.08"/>' +
                    '<stop offset="22%" stop-color="#fffdf2" stop-opacity="0.82"/>' +
                    '<stop offset="42%" stop-color="#ffffff" stop-opacity="0.92"/>' +
                    '<stop offset="62%" stop-color="#f2fffb" stop-opacity="0.76"/>' +
                    '<stop offset="84%" stop-color="#fff5fa" stop-opacity="0.54"/>' +
                    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0.10"/>' +
                  "</linearGradient>" +
                  '<filter id="ep1-rainbow-sheen-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.6"/></filter>' +
                  '<filter id="ep1-rainbow-paper-grain" x="-15%" y="-35%" width="130%" height="170%">' +
                    '<feTurbulence type="fractalNoise" baseFrequency="0.085" numOctaves="2" seed="7" result="grain"/>' +
                    '<feDisplacementMap in="SourceGraphic" in2="grain" scale="2.0" xChannelSelector="R" yChannelSelector="G" result="warped"/>' +
                    '<feGaussianBlur in="warped" stdDeviation="0.45"/>' +
                  "</filter>" +
                  '<filter id="ep1-glint-soft" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="1.1"/></filter>' +
                  '<filter id="ep1-drop-shadow" x="-50%" y="-30%" width="200%" height="200%"><feDropShadow dx="1.2" dy="3.2" stdDeviation="2.2" flood-color="#48635f" flood-opacity="0.18"/></filter>' +
                  '<mask id="ep1-water-occlude-mask" maskUnits="userSpaceOnUse">' +
                    '<rect data-ep1="mask-bg" x="0" y="0" width="1672" height="941" fill="#ffffff"/>' +
                    '<ellipse data-ep1="mask-lilypad" cx="296" cy="795" rx="133" ry="27" fill="#000000"/>' +
                    '<polygon data-ep1="mask-frog" points="236,792 254,744 292,718 332,682 385,692 385,704 362,744 372,796 280,800" fill="#000000"/>' +
                  "</mask>" +
                "</defs>" +

                '<g data-ep1="water-group" mask="url(#ep1-water-occlude-mask)">' +
                  '<g data-ep1="pre-ripples" opacity="1">' +
                    '<line data-ep1="pre-reflect-line" x1="669" y1="736" x2="669" y2="770" stroke="url(#ep1-pre-reflect-grad)" stroke-width="1.45" stroke-linecap="round" stroke-dasharray="2 3" opacity="0.58"/>' +
                    '<ellipse data-ep1="pre-ripple-1" cx="669" cy="772" rx="44" ry="7.2" fill="none" stroke="#fffef9" stroke-width="1.4" opacity="0.78"/>' +
                    '<ellipse data-ep1="pre-ripple-2" cx="669" cy="772" rx="76" ry="12.2" fill="none" stroke="#fffef9" stroke-width="1.15" opacity="0.58"/>' +
                    '<ellipse data-ep1="pre-ripple-3" cx="669" cy="772" rx="108" ry="17.2" fill="none" stroke="#fffef9" stroke-width="0.95" opacity="0.36"/>' +
                  "</g>" +
                  '<g data-ep1="splash-bloom" opacity="0">' +
                    '<ellipse data-ep1="splash-core" cx="669" cy="772" rx="8" ry="2.5" fill="#ffffff" opacity="0.85"/>' +
                    '<circle data-ep1="splash-bead-l" cx="664" cy="765" r="2.6" fill="#f7fdff" opacity="0.82"/>' +
                    '<circle data-ep1="splash-bead-c" cx="669" cy="759" r="3.4" fill="#ffffff" opacity="0.88"/>' +
                    '<circle data-ep1="splash-bead-r" cx="675" cy="766" r="2.3" fill="#f7fdff" opacity="0.78"/>' +
                  "</g>" +
                  '<ellipse data-ep1="ripple-1" cx="669" cy="772" rx="12" ry="3.5" fill="none" stroke="#fffef8" stroke-width="1.65" opacity="0"/>' +
                  '<ellipse data-ep1="ripple-2" cx="669" cy="772" rx="12" ry="3.5" fill="none" stroke="#fffef8" stroke-width="1.25" opacity="0"/>' +
                  '<ellipse data-ep1="ripple-3" cx="669" cy="772" rx="12" ry="3.5" fill="none" stroke="#fffef8" stroke-width="1.55" opacity="0"/>' +
                  '<ellipse data-ep1="ripple-4" cx="669" cy="772" rx="12" ry="3.5" fill="none" stroke="#fffef8" stroke-width="0.95" opacity="0"/>' +
                  '<g data-ep1="rainbow-group" opacity="0">' +
                    '<ellipse data-ep1="rainbow-aura" cx="669" cy="772" rx="215" ry="36" fill="none" stroke="url(#ep1-rainbow-foil-wide)" stroke-width="10" filter="url(#ep1-rainbow-sheen-blur)" opacity="0.36"/>' +
                    '<ellipse data-ep1="rainbow-ring" cx="669" cy="772" rx="215" ry="36" fill="none" stroke="url(#ep1-rainbow-foil-wide)" stroke-width="4.4" stroke-linecap="round" filter="url(#ep1-rainbow-paper-grain)" opacity="0.88"/>' +
                    '<ellipse data-ep1="rainbow-var-1" cx="669" cy="772" rx="215" ry="36" fill="none" stroke="url(#ep1-rainbow-foil-wide)" stroke-width="6.2" stroke-linecap="round" filter="url(#ep1-rainbow-paper-grain)" opacity="0.44"/>' +
                    '<ellipse data-ep1="rainbow-var-2" cx="669" cy="772" rx="215" ry="36" fill="none" stroke="url(#ep1-rainbow-rim-grad)" stroke-width="1.7" stroke-linecap="round" opacity="0.72"/>' +
                    '<g data-ep1="rainbow-glints" opacity="0">' +
                      '<g data-ep1="glint-yellow">' +
                        '<ellipse cx="0" cy="0" rx="22" ry="2.6" fill="#fffef4" filter="url(#ep1-glint-soft)" opacity="0.88"/>' +
                        '<path d="M -10,0 L -1.4,-1.1 L 0,-6.8 L 1.4,-1.1 L 10,0 L 1.4,1.1 L 0,6.8 L -1.4,1.1 Z" fill="#ffffff" opacity="0.96"/>' +
                      "</g>" +
                      '<g data-ep1="glint-cyan">' +
                        '<ellipse cx="0" cy="0" rx="18" ry="2.2" fill="#f4fffe" filter="url(#ep1-glint-soft)" opacity="0.84"/>' +
                        '<path d="M -8,0 L -1.2,-1.0 L 0,-5.4 L 1.2,-1.0 L 8,0 L 1.2,1.0 L 0,5.4 L -1.2,1.0 Z" fill="#ffffff" opacity="0.94"/>' +
                      "</g>" +
                      '<g data-ep1="glint-pink">' +
                        '<ellipse cx="0" cy="0" rx="13" ry="1.9" fill="#fff7fa" filter="url(#ep1-glint-soft)" opacity="0.74"/>' +
                        '<path d="M -6.2,0 L -0.9,-0.8 L 0,-4.4 L 0.9,-0.8 L 6.2,0 L 0.9,0.8 L 0,4.4 L -0.9,0.8 Z" fill="#fffdf9" opacity="0.88"/>' +
                      "</g>" +
                      '<circle data-ep1="glint-dot-1" cx="0" cy="0" r="1.7" fill="#ffffff" opacity="0.92"/>' +
                      '<circle data-ep1="glint-dot-2" cx="0" cy="0" r="1.5" fill="#fffdf4" opacity="0.86"/>' +
                      '<circle data-ep1="glint-dot-3" cx="0" cy="0" r="1.4" fill="#f7ffff" opacity="0.82"/>' +
                    "</g>" +
                  "</g>" +
                "</g>" +

                '<circle data-ep1="tip-residue" cx="669" cy="670" r="3.4" fill="#f6fbfa" opacity="0"/>' +
                '<line data-ep1="drop-filament" x1="669" y1="670" x2="669" y2="682" stroke="#f2f9f9" stroke-width="1.7" stroke-linecap="round" opacity="0"/>' +

                '<g data-ep1="droplet-group" transform="translate(669, 670)" filter="url(#ep1-drop-shadow)">' +
                  '<g data-ep1="droplet-shape">' +
                    '<path d="M 0,-2 C 1.4,0.5 7.4,12.5 12.8,22.2 C 16.4,28.8 15.6,38.4 9.8,43.2 C 4.2,47.4 -4.2,47.4 -9.8,43.2 C -15.6,38.4 -16.4,28.8 -12.8,22.2 C -7.4,12.5 -1.4,0.5 0,-2 Z" fill="url(#ep1-drop-body-grad)" stroke="url(#ep1-drop-rim-stroke)" stroke-width="1.05"/>' +
                    '<path d="M 0,1 C 1.2,3 6.2,13.5 11.0,22.2 C 14.2,28 13.4,36.6 8.4,40.8 C 3.4,44.4 -3.4,44.4 -8.4,40.8 C -13.4,36.6 -14.2,28 -11.0,22.2 C -6.2,13.5 -1.2,3 0,1 Z" fill="url(#ep1-drop-upper-refract)"/>' +
                    '<ellipse cx="0.6" cy="36.2" rx="10.2" ry="7.4" fill="url(#ep1-drop-warm-belly)"/>' +
                    '<path d="M -9.2,34.5 C -5.5,43.2 5.8,43.4 9.8,34.8 C 6.2,40.2 -5.2,40.2 -9.2,34.5 Z" fill="#fff9e8" opacity="0.78"/>' +
                    '<path d="M -10.8,24 C -12.4,29.5 -11.2,35.2 -7.4,38.4 C -9.6,34.4 -10.0,29.0 -8.4,24.4 Z" fill="#c7e6ef" opacity="0.48"/>' +
                    '<path d="M -4.2,15.8 C -7.6,20.2 -9.4,25.6 -8.4,29.6 C -7.4,31.2 -5.2,30.2 -4.8,27.6 C -4.2,23.8 -2.8,19.4 -2.4,16.6 C -2.2,15.2 -3.4,14.8 -4.2,15.8 Z" fill="#ffffff" opacity="0.88"/>' +
                    '<circle cx="-1.6" cy="10.4" r="1.35" fill="#ffffff" opacity="0.74"/>' +
                    '<path d="M 5.6,15.4 C 8.8,20.2 11.4,25.6 11.8,30.6" fill="none" stroke="#fffdf8" stroke-width="1.0" stroke-linecap="round" opacity="0.62"/>' +
                    '<g clip-path="url(#ep1-drop-clip)"><rect data-ep1="droplet-glint" x="-36" y="-8" width="15" height="64" transform="rotate(24)" fill="url(#ep1-drop-glint-grad)" opacity="0"/></g>' +
                  "</g>" +
                "</g>" +
              "</svg>" +

              '<button type="button" class="drop-btn" data-ep1="drop-btn" aria-label="葉先のしずくにふれる"></button>' +

              '<div class="story-copy" data-ep1="story-copy">' +
                '<h1 class="story-title" data-ep1="story-title">雨の泉</h1>' +
                '<div class="dialogue-slot" data-ep1="dialogue-slot">' +
                  '<p class="dialogue-line dialogue-before" data-ep1="dialogue-before">ねえ<span class="punct">、</span>見て<span class="punct">。</span></p>' +
                  '<p class="dialogue-line dialogue-after" data-ep1="dialogue-after" aria-hidden="true">ほら<span class="punct">、</span>にじ<span class="punct">。</span></p>' +
                "</div>" +
                '<p class="sr-only" data-ep1="dialogue-live" aria-live="polite" aria-atomic="true"></p>' +
              "</div>" +
            "</div>" +
          "</section>" +

          '<nav class="bottom-bar" aria-label="お話の操作と目次">' +
            '<div class="bottom-inner">' +
              '<button type="button" class="text-btn toc-btn" data-ep1="toc-btn" aria-expanded="false" aria-controls="ep1-toc-dialog">' +
                '<svg class="book-icon" viewBox="0 0 26 20" width="24" height="18" aria-hidden="true" focusable="false">' +
                  '<path d="M13 4.2C10.4 2.4 6.2 2 2.4 3.2L1.5 16.2C5.4 15 9.8 15.4 13 17.6M13 4.2C15.6 2.4 19.8 2 23.6 3.2L24.5 16.2C20.6 15 16.2 15.4 13 17.6M13 4.2V17.6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
                "</svg>" +
                "<span>目次</span>" +
              "</button>" +
              '<a class="text-btn next-link" data-ep1="next-link" href="' + navData.nextHref + '" aria-label="' + escapeHtml(navData.nextAriaLabel) + '" hidden>' +
                "<span>" + escapeHtml(navData.nextLabel) + "</span>" +
                '<span class="next-arrow" aria-hidden="true">→</span>' +
              "</a>" +
              '<button type="button" class="text-btn replay-btn" data-ep1="replay-btn" hidden aria-label="もういちど最初から見る">' +
                '<svg class="ctrl-icon" viewBox="0 0 18 18" width="13" height="13" aria-hidden="true" focusable="false">' +
                  '<path d="M3.5 9a5.5 5.5 0 1 1 1.4 3.7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>' +
                  '<path d="M3.5 5.3V9h3.7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
                "</svg>" +
                "<span>もういちど</span>" +
              "</button>" +
            "</div>" +
          "</nav>" +
        "</div>" +

        '<div class="toc-backdrop" data-ep1="toc-backdrop" hidden>' +
          '<div id="ep1-toc-dialog" class="toc-dialog" data-ep1="toc-dialog" role="dialog" aria-modal="true" aria-labelledby="ep1-toc-heading">' +
            '<div class="toc-header">' +
              '<h2 id="ep1-toc-heading" class="toc-heading">' +
                "<span>目次</span>" +
              "</h2>" +
              '<button type="button" class="icon-btn toc-close-btn" data-ep1="toc-close-btn" aria-label="目次を閉じる">' +
                '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">' +
                  '<line x1="3" y1="3" x2="17" y2="17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
                  '<line x1="17" y1="3" x2="3" y2="17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
                "</svg>" +
              "</button>" +
            "</div>" +
            '<p class="toc-sub">雨の泉に暮らす、ジウと仲間たち</p>' +
            '<nav aria-label="雨の泉の目次">' +
              '<ul class="toc-list">' +
                '<li><a href="#spring">泉にもどる</a></li>' +
                '<li><a href="#index">' + escapeHtml(navData.tocIndexLabel) + "</a></li>" +
                '<li><a href="' + profileHash("jiu") + '">ジウのこと</a></li>' +
                '<li><a href="#album">アルバム</a></li>' +
                '<li><a href="#songs">うたと動画</a></li>' +
                '<li><a href="' + navData.nextHref + '"' + tocNextAriaAttr + ">" + escapeHtml(navData.tocNextLabel) + "</a></li>" +
                '<li class="toc-divider" aria-hidden="true"></li>' +
                '<li><a href="' + GAME_URLS.kaerudama + '"' + ext + ">ジウちゃんのカエル玉</a></li>" +
                '<li><a href="' + GAME_URLS.jumper + '"' + ext + ">かえるジャンパー</a></li>" +
                '<li class="toc-divider" aria-hidden="true"></li>' +
                '<li><a href="https://ru-amayadori.com/"' + ext + ">Ama Yadori へ</a></li>" +
              "</ul>" +
            "</nav>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function mountEpisode1(hostEl, { onPhaseChange } = {}) {
    hostEl.innerHTML = ep1Markup();
    const q = sel => hostEl.querySelector('[data-ep1="' + sel + '"]');

    const stageEl = q("stage");
    const artFrameEl = q("art-frame");
    const fxSvg = q("fx-svg");

    const faceDownEl = q("face-down");
    const faceBlinkEl = q("face-blink");
    const faceViewerEl = q("face-viewer");

    const dropBtn = q("drop-btn");
    const audioBtn = q("audio-btn");
    const audioStateText = q("audio-state");
    const menuBtn = q("menu-btn");
    const tocBtn = q("toc-btn");
    const replayBtn = q("replay-btn");
    const nextLink = q("next-link");

    const storyTitleEl = q("story-title");
    const dialogueBeforeEl = q("dialogue-before");
    const dialogueAfterEl = q("dialogue-after");
    const dialogueLiveEl = q("dialogue-live");

    const tocBackdrop = q("toc-backdrop");
    const tocDialog = q("toc-dialog");
    const tocCloseBtn = q("toc-close-btn");

    const maskBg = q("mask-bg");
    const maskLilypad = q("mask-lilypad");
    const maskFrog = q("mask-frog");
    const tipResidueEl = q("tip-residue");
    const dropFilamentEl = q("drop-filament");
    const dropletGroupEl = q("droplet-group");
    const dropletShapeEl = q("droplet-shape");
    const dropletGlintEl = q("droplet-glint");

    const preRipplesEl = q("pre-ripples");
    const preReflectLineEl = q("pre-reflect-line");
    const preRippleEls = [q("pre-ripple-1"), q("pre-ripple-2"), q("pre-ripple-3")];

    const splashBloomEl = q("splash-bloom");
    const splashCoreEl = q("splash-core");
    const splashBeadL = q("splash-bead-l");
    const splashBeadC = q("splash-bead-c");
    const splashBeadR = q("splash-bead-r");

    const ripple1El = q("ripple-1");
    const ripple2El = q("ripple-2");
    const ripple3El = q("ripple-3");
    const ripple4El = q("ripple-4");

    const rainbowGroupEl = q("rainbow-group");
    const rainbowAuraEl = q("rainbow-aura");
    const rainbowRingEl = q("rainbow-ring");
    const rainbowVar1El = q("rainbow-var-1");
    const rainbowVar2El = q("rainbow-var-2");
    const rainbowGlintsEl = q("rainbow-glints");
    const glintYellowEl = q("glint-yellow");
    const glintCyanEl = q("glint-cyan");
    const glintPinkEl = q("glint-pink");
    const glintDot1El = q("glint-dot-1");
    const glintDot2El = q("glint-dot-2");
    const glintDot3El = q("glint-dot-3");

    let destroyed = false;
    let resizeTimer = null;
    let tocCloseTimer = null;
    let io = null;

    debugStats.ep1ActiveCount++;
    debugStats.ep1TotalMounts++;

    const state = {
      phase: "idle",
      playTimeMs: 0,
      layout: "wide",
      activeFace: "base",
      audioEnabled: false,
      tocOpen: false,
      tabHidden: document.hidden,
      inViewport: true,
      reducedMotion: motion.matches,
      splashSoundPlayed: false,
      dialogueAnnounced: false,
      rafId: null,
      lastFrameTime: 0,
      idleClockMs: 0,
      lastFocusedBeforeToc: null,
      rainbowCircumference: 1000
    };

    const audioEngine = {
      ctx: null,
      masterGain: null,
      activeNodes: [],

      ensureContext() {
        if (destroyed) return null;
        if (this.ctx) return this.ctx;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
          debugStats.ep1AudioContextsCreated++;
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = state.audioEnabled ? 1.0 : 0.0;
          this.masterGain.connect(this.ctx.destination);
        } catch {
          this.ctx = null;
        }
        return this.ctx;
      },

      setEnabled(enabled) {
        if (destroyed) return;
        if (enabled) {
          const ctx = this.ensureContext();
          if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
          if (this.masterGain && ctx) this.masterGain.gain.setValueAtTime(1.0, ctx.currentTime);
        } else {
          this.stopAllImmediate();
        }
      },

      stopAllImmediate() {
        if (this.masterGain && this.ctx) {
          try {
            this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
            this.masterGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
          } catch {}
        }
        while (this.activeNodes.length > 0) {
          const node = this.activeNodes.pop();
          try { node.stop(); } catch {}
        }
      },

      suspend() {
        if (this.ctx && this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        }
      },

      resumeIfAllowed() {
        if (!destroyed && state.audioEnabled && !state.tocOpen && !state.tabHidden && state.inViewport) {
          if (this.ctx && this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
          }
        }
      },

      close() {
        this.stopAllImmediate();
        if (this.ctx) {
          const c = this.ctx;
          this.ctx = null;
          this.masterGain = null;
          try { c.close().catch(() => {}); } catch {}
        }
      },

      playDropletSplash() {
        if (destroyed || !state.audioEnabled || state.tocOpen || state.tabHidden || !state.inViewport) return;
        try {
          const ctx = this.ensureContext();
          if (!ctx || !this.masterGain) return;
          if (ctx.state === "suspended") ctx.resume().catch(() => {});

          const now = ctx.currentTime + 0.004;
          this.masterGain.gain.setValueAtTime(1.0, now);

          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(510, now);
          osc.frequency.exponentialRampToValueAtTime(1140, now + 0.095);
          osc.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.17, now + 0.012);
          env.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
          osc.connect(env);
          env.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 0.2);

          const osc2 = ctx.createOscillator();
          const env2 = ctx.createGain();
          osc2.type = "sine";
          osc2.frequency.setValueAtTime(1420, now + 0.018);
          osc2.frequency.exponentialRampToValueAtTime(1960, now + 0.11);
          env2.gain.setValueAtTime(0.0001, now + 0.018);
          env2.gain.linearRampToValueAtTime(0.045, now + 0.032);
          env2.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
          osc2.connect(env2);
          env2.connect(this.masterGain);
          osc2.start(now + 0.018);
          osc2.stop(now + 0.18);

          const noiseLen = Math.floor(ctx.sampleRate * 0.03);
          const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
          const data = noiseBuf.getChannelData(0);
          for (let i = 0; i < noiseLen; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.28));
          }
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuf;
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = 1750;
          filter.Q.value = 2.4;
          const nEnv = ctx.createGain();
          nEnv.gain.setValueAtTime(0.04, now);
          nEnv.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
          noise.connect(filter);
          filter.connect(nEnv);
          nEnv.connect(this.masterGain);
          noise.start(now);
          noise.stop(now + 0.032);

          this.activeNodes.push(osc, osc2, noise);
          osc.onended = () => {
            this.activeNodes = this.activeNodes.filter(n => n !== osc && n !== osc2 && n !== noise);
          };
        } catch {}
      }
    };

    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const easeOutQuad = t => 1 - (1 - t) * (1 - t);
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;

    function ellipseCircumference(rx, ry) {
      const h = Math.pow(rx - ry, 2) / Math.pow(rx + ry, 2);
      return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
    }

    function ellipsePoint(cx, cy, rx, ry, deg) {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + rx * Math.cos(rad), y: cy + ry * Math.sin(rad) };
    }

    function setFacePart(mode) {
      if (state.activeFace === mode) return;
      state.activeFace = mode;
      stageEl.dataset.face = mode;
      faceDownEl.style.opacity = mode === "down" ? "1" : "0";
      faceBlinkEl.style.opacity = mode === "blink" ? "1" : "0";
      faceViewerEl.style.opacity = mode === "viewer" ? "1" : "0";
    }

    function getPhaseForTime(t) {
      if (t <= 0) return "idle";
      if (t < EP1_TIMELINE.SPLASH_AT) return "falling";
      if (t < EP1_TIMELINE.SPLASH_END) return "splash";
      if (t < EP1_TIMELINE.TOTAL) return "discovery";
      return "afterglow";
    }

    function isIdleBlinkActive(clockMs) {
      if (state.phase !== "idle" || state.reducedMotion) return false;
      const cycle = 5600;
      const p = clockMs % cycle;
      return p >= 3900 && p < 4030;
    }

    function updateLayoutAndAnchors() {
      if (destroyed) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const aspect = vw / Math.max(vh, 1);
      const nextLayout = aspect <= 1.0 ? "tall" : "wide";
      state.layout = nextLayout;
      stageEl.dataset.layout = nextLayout;

      const cfg = EP1_LAYOUTS[nextLayout];
      const isShortLandscape = nextLayout === "wide" && vh <= 520;
      const artNativeW = nextLayout === "wide" ? 1672 : 966;
      const artNativeH = nextLayout === "wide" ? 941 : 1628;
      const artAspect = artNativeW / artNativeH;

      const hasVerticalSpace = nextLayout === "wide" && !isShortLandscape && aspect < artAspect - 0.06;
      stageEl.classList.toggle("has-vertical-space", hasVerticalSpace);

      const isPhonePortrait = nextLayout === "tall" && vw <= 599;
      const projectedTallW = Math.min(vw, (vh - 170) * artAspect);
      const hasHorizontalMargins = nextLayout === "tall" && !isPhonePortrait && vw - projectedTallW > 36;

      artFrameEl.classList.toggle("feather-top", hasVerticalSpace);
      artFrameEl.classList.toggle("feather-both", nextLayout === "tall" && (isPhonePortrait || !hasHorizontalMargins));
      artFrameEl.classList.toggle("book-plate", hasHorizontalMargins);

      fxSvg.setAttribute("viewBox", "0 0 " + cfg.vbW + " " + cfg.vbH);
      maskBg.setAttribute("width", String(cfg.vbW));
      maskBg.setAttribute("height", String(cfg.vbH));
      maskLilypad.setAttribute("cx", String(cfg.maskLilypad.cx));
      maskLilypad.setAttribute("cy", String(cfg.maskLilypad.cy));
      maskLilypad.setAttribute("rx", String(cfg.maskLilypad.rx));
      maskLilypad.setAttribute("ry", String(cfg.maskLilypad.ry));
      maskFrog.setAttribute("points", cfg.maskFrog);

      tipResidueEl.setAttribute("cx", String(cfg.tip.x));
      tipResidueEl.setAttribute("cy", String(cfg.tip.y));

      const dropBottomY = cfg.tip.y + 46 * cfg.dropScale;
      preReflectLineEl.setAttribute("x1", String(cfg.land.x));
      preReflectLineEl.setAttribute("x2", String(cfg.land.x));
      preReflectLineEl.setAttribute("y1", (dropBottomY + 4).toFixed(1));
      preReflectLineEl.setAttribute("y2", (cfg.land.y - 2).toFixed(1));

      preRippleEls.forEach((el, idx) => {
        const pr = cfg.preRipples[idx];
        el.setAttribute("cx", String(cfg.land.x));
        el.setAttribute("cy", String(cfg.land.y));
        el.setAttribute("rx", String(pr.rx));
        el.setAttribute("ry", String(pr.ry));
        el.setAttribute("stroke-width", String(pr.sw));
      });

      rainbowAuraEl.setAttribute("stroke", cfg.rainbowGrad);
      rainbowAuraEl.setAttribute("stroke-width", String(cfg.rainbowAuraWidth));
      rainbowAuraEl.setAttribute("opacity", String(cfg.rainbowAuraOpacity));

      rainbowRingEl.setAttribute("stroke", cfg.rainbowGrad);
      rainbowRingEl.setAttribute("stroke-width", String(cfg.rainbowRingWidth));
      rainbowRingEl.setAttribute("opacity", String(cfg.rainbowRingOpacity));

      rainbowVar1El.setAttribute("stroke", cfg.rainbowGrad);
      rainbowVar1El.setAttribute("stroke-width", String(cfg.rainbowVar1Width));
      rainbowVar1El.setAttribute("opacity", String(cfg.rainbowVar1Opacity));

      rainbowVar2El.setAttribute("stroke-width", String(cfg.rainbowVar2Width));
      rainbowVar2El.setAttribute("opacity", String(cfg.rainbowVar2Opacity));

      [rainbowAuraEl, rainbowRingEl, rainbowVar1El, rainbowVar2El].forEach(el => {
        el.setAttribute("cx", String(cfg.land.x));
        el.setAttribute("cy", String(cfg.land.y));
        el.setAttribute("rx", String(cfg.rainbow.rx));
        el.setAttribute("ry", String(cfg.rainbow.ry));
      });

      const exactLen = typeof rainbowRingEl.getTotalLength === "function"
        ? rainbowRingEl.getTotalLength()
        : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);
      state.rainbowCircumference = exactLen > 10 ? exactLen : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);

      const gs = cfg.glintScale;
      const pYellow = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 246);
      const pCyan = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 302);
      const pPink = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 166);
      glintYellowEl.setAttribute("transform", "translate(" + pYellow.x.toFixed(1) + ", " + pYellow.y.toFixed(1) + ") scale(" + gs + ")");
      glintCyanEl.setAttribute("transform", "translate(" + pCyan.x.toFixed(1) + ", " + pCyan.y.toFixed(1) + ") scale(" + gs + ")");
      glintPinkEl.setAttribute("transform", "translate(" + pPink.x.toFixed(1) + ", " + pPink.y.toFixed(1) + ") scale(" + gs + ")");

      const pDot1 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 224);
      const pDot2 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 336);
      const pDot3 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 20);
      glintDot1El.setAttribute("cx", pDot1.x.toFixed(1));
      glintDot1El.setAttribute("cy", pDot1.y.toFixed(1));
      glintDot2El.setAttribute("cx", pDot2.x.toFixed(1));
      glintDot2El.setAttribute("cy", pDot2.y.toFixed(1));
      glintDot3El.setAttribute("cx", pDot3.x.toFixed(1));
      glintDot3El.setAttribute("cy", pDot3.y.toFixed(1));

      [ripple1El, ripple2El, ripple3El, ripple4El].forEach((el, idx) => {
        el.setAttribute("cx", String(cfg.land.x));
        el.setAttribute("cy", String(cfg.land.y));
        el.setAttribute("stroke-width", String(cfg.rippleWidths[idx]));
      });
      splashCoreEl.setAttribute("cx", String(cfg.land.x));
      splashCoreEl.setAttribute("cy", String(cfg.land.y));

      const dropCenterY = cfg.tip.y + 24 * cfg.dropScale;
      dropBtn.style.left = (cfg.tip.x / cfg.vbW) * 100 + "%";
      dropBtn.style.top = (dropCenterY / cfg.vbH) * 100 + "%";

      renderAtTime(state.playTimeMs);
    }

    function renderAtTime(t) {
      if (destroyed) return;
      const cfg = EP1_LAYOUTS[state.layout];
      const prevPhase = state.phase;
      const phase = getPhaseForTime(t);
      state.phase = phase;
      stageEl.dataset.state = phase;
      stageEl.dataset.timeMs = String(Math.round(t));
      debugStats.lastEp1Phase = phase;

      if (phase !== prevPhase && typeof onPhaseChange === "function") {
        onPhaseChange(phase);
      }

      const isIdle = phase === "idle";
      dropBtn.disabled = !isIdle;

      if (t <= 0) {
        preRipplesEl.setAttribute("opacity", "1");
      } else if (t < EP1_TIMELINE.SPLASH_AT) {
        preRipplesEl.setAttribute("opacity", (1 - easeOutQuad(clamp(t / EP1_TIMELINE.SPLASH_AT, 0, 1))).toFixed(3));
      } else {
        preRipplesEl.setAttribute("opacity", "0");
      }

      const baseScale = cfg.dropScale;
      if (t <= 0) {
        dropletGroupEl.setAttribute("opacity", "1");
        dropletGroupEl.setAttribute("transform", "translate(" + cfg.tip.x + ", " + cfg.tip.y + ")");
        dropletShapeEl.setAttribute("transform", "scale(" + baseScale + ")");
        dropFilamentEl.setAttribute("opacity", "0");
        tipResidueEl.setAttribute("opacity", "0");
      } else if (t < EP1_TIMELINE.NECK_END) {
        const p = easeInOutSine(t / EP1_TIMELINE.NECK_END);
        const sx = baseScale * (1 - 0.14 * p);
        const sy = baseScale * (1 + 0.28 * p);
        dropletGroupEl.setAttribute("opacity", "1");
        dropletGroupEl.setAttribute("transform", "translate(" + cfg.tip.x + ", " + cfg.tip.y + ")");
        dropletShapeEl.setAttribute("transform", "scale(" + sx.toFixed(3) + ", " + sy.toFixed(3) + ")");
        dropFilamentEl.setAttribute("opacity", "0");
        tipResidueEl.setAttribute("opacity", "0");
      } else if (t < EP1_TIMELINE.SPLASH_AT) {
        const p = (t - EP1_TIMELINE.NECK_END) / (EP1_TIMELINE.SPLASH_AT - EP1_TIMELINE.NECK_END);
        const fallY = cfg.tip.y + (cfg.land.y - cfg.tip.y - 16 * baseScale) * Math.pow(p, 2.05);
        const sx = baseScale * (0.86 - 0.08 * p);
        const sy = baseScale * (1.24 + 0.16 * p);
        const fadeEnd = p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1;

        dropletGroupEl.setAttribute("opacity", clamp(fadeEnd, 0, 1).toFixed(3));
        dropletGroupEl.setAttribute("transform", "translate(" + cfg.tip.x + ", " + fallY.toFixed(2) + ")");
        dropletShapeEl.setAttribute("transform", "scale(" + sx.toFixed(3) + ", " + sy.toFixed(3) + ")");

        if (p < 0.25) {
          const fp = p / 0.25;
          dropFilamentEl.setAttribute("x1", String(cfg.tip.x));
          dropFilamentEl.setAttribute("y1", String(cfg.tip.y));
          dropFilamentEl.setAttribute("x2", String(cfg.tip.x));
          dropFilamentEl.setAttribute("y2", (cfg.tip.y + (fallY - cfg.tip.y) * 0.72).toFixed(1));
          dropFilamentEl.setAttribute("opacity", ((1 - fp) * 0.70).toFixed(3));
        } else {
          dropFilamentEl.setAttribute("opacity", "0");
        }
        const resAlpha = p < 0.65 ? (1 - p / 0.65) * 0.66 : 0;
        tipResidueEl.setAttribute("opacity", resAlpha.toFixed(3));
      } else {
        dropletGroupEl.setAttribute("opacity", "0");
        dropFilamentEl.setAttribute("opacity", "0");
        tipResidueEl.setAttribute("opacity", "0");
        dropletGlintEl.setAttribute("opacity", "0");
      }

      if (t >= EP1_TIMELINE.SPLASH_AT && t < 740) {
        const sp = (t - EP1_TIMELINE.SPLASH_AT) / (740 - EP1_TIMELINE.SPLASH_AT);
        const arch = Math.sin(sp * Math.PI);
        const spread = easeOutQuad(sp);
        splashBloomEl.setAttribute("opacity", (arch * 0.90).toFixed(3));
        splashCoreEl.setAttribute("rx", (8 + 20 * spread).toFixed(1));
        splashCoreEl.setAttribute("ry", (2.5 + 4.5 * arch).toFixed(1));

        const lift = 16 * baseScale * arch;
        const dx = 14 * baseScale * spread;
        splashBeadL.setAttribute("cx", (cfg.land.x - dx).toFixed(1));
        splashBeadL.setAttribute("cy", (cfg.land.y - lift * 0.78).toFixed(1));
        splashBeadC.setAttribute("cx", String(cfg.land.x));
        splashBeadC.setAttribute("cy", (cfg.land.y - lift * 1.15).toFixed(1));
        splashBeadR.setAttribute("cx", (cfg.land.x + dx * 1.05).toFixed(1));
        splashBeadR.setAttribute("cy", (cfg.land.y - lift * 0.72).toFixed(1));
      } else {
        splashBloomEl.setAttribute("opacity", "0");
      }

      if (t >= EP1_TIMELINE.SPLASH_AT) {
        const rp = clamp((t - EP1_TIMELINE.SPLASH_AT) / 920, 0, 1);
        const e = easeOutCubic(rp);
        ripple1El.setAttribute("rx", (10 + (cfg.rainbow.rx * 0.50 - 10) * e).toFixed(1));
        ripple1El.setAttribute("ry", (3 + (cfg.rainbow.ry * 0.50 - 3) * e).toFixed(1));
        ripple1El.setAttribute("opacity", (rp < 0.18 ? (rp / 0.18) * 0.78 : 0.78 - 0.24 * easeInOutSine((rp - 0.18) / 0.82)).toFixed(3));
      } else {
        ripple1El.setAttribute("opacity", "0");
      }

      if (t >= 560) {
        const rp = clamp((t - 560) / 1000, 0, 1);
        const e = easeOutCubic(rp);
        ripple2El.setAttribute("rx", (12 + (cfg.rainbow.rx * 0.78 - 12) * e).toFixed(1));
        ripple2El.setAttribute("ry", (3.5 + (cfg.rainbow.ry * 0.78 - 3.5) * e).toFixed(1));
        ripple2El.setAttribute("opacity", (rp < 0.20 ? (rp / 0.20) * 0.60 : 0.60 - 0.18 * easeInOutSine((rp - 0.20) / 0.80)).toFixed(3));
      } else {
        ripple2El.setAttribute("opacity", "0");
      }

      if (t >= 640) {
        const rp = clamp((t - 640) / 1100, 0, 1);
        const e = easeOutCubic(rp);
        ripple3El.setAttribute("rx", (14 + (cfg.rainbow.rx * 1.17 - 14) * e).toFixed(1));
        ripple3El.setAttribute("ry", (4 + (cfg.rainbow.ry * 1.17 - 4) * e).toFixed(1));
        ripple3El.setAttribute("opacity", (rp < 0.20 ? (rp / 0.20) * 0.72 : 0.72 - 0.16 * easeInOutSine((rp - 0.20) / 0.80)).toFixed(3));
      } else {
        ripple3El.setAttribute("opacity", "0");
      }

      if (t >= 760) {
        const rp = clamp((t - 760) / 1220, 0, 1);
        const e = easeOutCubic(rp);
        ripple4El.setAttribute("rx", (18 + (cfg.rainbow.rx * 1.32 - 18) * e).toFixed(1));
        ripple4El.setAttribute("ry", (5 + (cfg.rainbow.ry * 1.32 - 5) * e).toFixed(1));
        ripple4El.setAttribute("opacity", (rp < 0.22 ? (rp / 0.22) * 0.36 : 0.36 - 0.10 * easeInOutSine((rp - 0.22) / 0.78)).toFixed(3));
      } else {
        ripple4El.setAttribute("opacity", "0");
      }

      if (t >= EP1_TIMELINE.RAINBOW_START) {
        const rbP = clamp((t - EP1_TIMELINE.RAINBOW_START) / (EP1_TIMELINE.RAINBOW_END - EP1_TIMELINE.RAINBOW_START), 0, 1);
        const eased = easeInOutSine(rbP);
        const C = state.rainbowCircumference;

        if (rbP >= 0.999) {
          [rainbowRingEl, rainbowAuraEl].forEach(el => {
            el.removeAttribute("stroke-dasharray");
            el.removeAttribute("stroke-dashoffset");
          });
          rainbowVar1El.setAttribute("stroke-dasharray", (C * 0.16).toFixed(1) + " " + (C * 0.09).toFixed(1) + " " + (C * 0.11).toFixed(1) + " " + (C * 0.14).toFixed(1) + " " + (C * 0.22).toFixed(1) + " " + (C * 0.28).toFixed(1));
          rainbowVar1El.setAttribute("stroke-dashoffset", (C * 0.12).toFixed(1));
          rainbowVar2El.setAttribute("stroke-dasharray", (C * 0.19).toFixed(1) + " " + (C * 0.13).toFixed(1) + " " + (C * 0.14).toFixed(1) + " " + (C * 0.22).toFixed(1) + " " + (C * 0.08).toFixed(1) + " " + (C * 0.24).toFixed(1));
          rainbowVar2El.setAttribute("stroke-dashoffset", (C * 0.31).toFixed(1));
        } else {
          const offset = C * (1 - eased);
          [rainbowRingEl, rainbowAuraEl, rainbowVar1El, rainbowVar2El].forEach(el => {
            el.setAttribute("stroke-dasharray", C.toFixed(1));
            el.setAttribute("stroke-dashoffset", offset.toFixed(1));
          });
        }
        rainbowGroupEl.setAttribute("opacity", (cfg.rainbowGroupMaxOpacity * easeOutQuad(rbP)).toFixed(3));
        const glintP = clamp((rbP - 0.52) / 0.48, 0, 1);
        rainbowGlintsEl.setAttribute("opacity", easeOutCubic(glintP).toFixed(3));
      } else {
        rainbowGroupEl.setAttribute("opacity", "0");
        rainbowGlintsEl.setAttribute("opacity", "0");
      }

      if (t <= 0) {
        if (!isIdleBlinkActive(state.idleClockMs)) setFacePart("base");
      } else if (t < EP1_TIMELINE.NECK_END) {
        setFacePart("base");
      } else if (t < EP1_TIMELINE.BLINK_START) {
        setFacePart("down");
      } else if (t < EP1_TIMELINE.BLINK_END) {
        setFacePart("blink");
      } else {
        setFacePart("viewer");
      }

      const isPortrait = state.layout === "tall";
      if (t < EP1_TIMELINE.LINE_START) {
        storyTitleEl.style.opacity = "1";
        dialogueBeforeEl.style.opacity = "1";
        dialogueBeforeEl.style.transform = "none";
        dialogueBeforeEl.setAttribute("aria-hidden", "false");

        dialogueAfterEl.style.opacity = "0";
        dialogueAfterEl.style.transform = isPortrait ? "translateX(-4px)" : "translateY(6px)";
        dialogueAfterEl.setAttribute("aria-hidden", "true");

        replayBtn.hidden = true;
        nextLink.hidden = true;
        stageEl.dataset.controls = "pre";
        replayBtn.style.opacity = "0";
        nextLink.style.opacity = "0";
      } else {
        const outP = clamp((t - EP1_TIMELINE.LINE_START) / 180, 0, 1);
        const outAlpha = (1 - easeOutQuad(outP)).toFixed(3);
        dialogueBeforeEl.style.opacity = outAlpha;
        dialogueBeforeEl.style.transform = isPortrait
          ? "translateX(" + (4 * outP).toFixed(1) + "px)"
          : "translateY(" + (-4 * outP).toFixed(1) + "px)";
        storyTitleEl.style.opacity = isPortrait ? outAlpha : "1";

        const inP = clamp((t - 2240) / 300, 0, 1);
        const inEase = easeOutCubic(inP);
        dialogueAfterEl.style.opacity = inEase.toFixed(3);
        dialogueAfterEl.style.transform = isPortrait
          ? "translateX(" + (-5 * (1 - inEase)).toFixed(1) + "px)"
          : "translateY(" + (6 * (1 - inEase)).toFixed(1) + "px)";

        if (t >= 2240) {
          dialogueBeforeEl.setAttribute("aria-hidden", "true");
          dialogueAfterEl.setAttribute("aria-hidden", "false");
          if (!state.dialogueAnnounced) {
            state.dialogueAnnounced = true;
            dialogueLiveEl.textContent = "ほら、にじ。";
          }
        }

        if (t >= EP1_TIMELINE.CONTROLS_START) {
          stageEl.dataset.controls = "post";
          replayBtn.hidden = false;
          nextLink.hidden = false;
          const ctrlP = clamp((t - EP1_TIMELINE.CONTROLS_START) / EP1_TIMELINE.CONTROLS_FADE, 0, 1);
          const ctrlEase = easeOutCubic(ctrlP);
          const ty = (4 * (1 - ctrlEase)).toFixed(1);
          nextLink.style.opacity = ctrlEase.toFixed(3);
          nextLink.style.transform = "translateY(" + ty + "px)";
          replayBtn.style.opacity = (ctrlEase * 0.84).toFixed(3);
          replayBtn.style.transform = "translateY(" + ty + "px)";
        } else {
          stageEl.dataset.controls = "pre";
          replayBtn.hidden = true;
          nextLink.hidden = true;
          replayBtn.style.opacity = "0";
          nextLink.style.opacity = "0";
        }
      }
    }

    function renderIdleClock(clockMs) {
      if (destroyed) return;
      if (state.phase !== "idle" || state.reducedMotion) {
        dropletGlintEl.setAttribute("opacity", "0");
        return;
      }
      const cycle = 5600;
      const sweepDuration = 680;
      const p = clockMs % cycle;

      if (p >= 1200 && p <= 1200 + sweepDuration) {
        const t = (p - 1200) / sweepDuration;
        const x = -34 + 68 * easeInOutSine(t);
        const alpha = Math.sin(t * Math.PI) * 0.68;
        dropletGlintEl.setAttribute("x", x.toFixed(1));
        dropletGlintEl.setAttribute("opacity", alpha.toFixed(3));
      } else {
        dropletGlintEl.setAttribute("opacity", "0");
      }

      setFacePart(isIdleBlinkActive(clockMs) ? "blink" : "base");
    }

    function shouldRunLoop() {
      if (destroyed || state.tocOpen || state.tabHidden || !state.inViewport) return false;
      if (state.phase === "falling" || state.phase === "splash" || state.phase === "discovery") return true;
      if (state.phase === "idle" && !state.reducedMotion) return true;
      return false;
    }

    function stopLoop() {
      if (state.rafId !== null) {
        cancelAnimationFrame(state.rafId);
        state.rafId = null;
      }
    }

    function startLoop() {
      if (state.rafId !== null || !shouldRunLoop()) return;
      state.lastFrameTime = performance.now();
      state.rafId = requestAnimationFrame(tick);
    }

    function tick(now) {
      state.rafId = null;
      if (!shouldRunLoop()) return;
      const dt = Math.min(Math.max(now - state.lastFrameTime, 0), 50);
      state.lastFrameTime = now;

      if (state.phase === "idle") {
        state.idleClockMs += dt;
        renderIdleClock(state.idleClockMs);
      } else if (state.phase !== "afterglow") {
        state.playTimeMs = Math.min(state.playTimeMs + dt, EP1_TIMELINE.TOTAL);
        if (state.playTimeMs >= EP1_TIMELINE.SPLASH_AT && !state.splashSoundPlayed) {
          state.splashSoundPlayed = true;
          audioEngine.playDropletSplash();
        }
        renderAtTime(state.playTimeMs);
      }

      if (shouldRunLoop()) {
        state.rafId = requestAnimationFrame(tick);
      }
    }

    function triggerDrop() {
      if (destroyed || state.phase !== "idle" || state.tocOpen) return;
      if (state.audioEnabled) audioEngine.resumeIfAllowed();

      if (state.reducedMotion) {
        stopLoop();
        state.playTimeMs = EP1_TIMELINE.TOTAL;
        state.splashSoundPlayed = true;
        audioEngine.playDropletSplash();
        renderAtTime(EP1_TIMELINE.TOTAL);
        return;
      }

      state.playTimeMs = 1;
      state.splashSoundPlayed = false;
      state.dialogueAnnounced = false;
      renderAtTime(state.playTimeMs);
      startLoop();
    }

    function resetToIdle(moveFocusToDrop) {
      if (destroyed) return;
      stopLoop();
      audioEngine.stopAllImmediate();
      state.playTimeMs = 0;
      state.idleClockMs = 0;
      state.splashSoundPlayed = false;
      state.dialogueAnnounced = false;
      dialogueLiveEl.textContent = "";
      setFacePart("base");
      renderAtTime(0);
      renderIdleClock(0);
      startLoop();
      if (moveFocusToDrop) dropBtn.focus();
    }

    function toggleAudio() {
      if (destroyed) return;
      state.audioEnabled = !state.audioEnabled;
      audioBtn.setAttribute("aria-pressed", String(state.audioEnabled));
      audioStateText.textContent = state.audioEnabled ? "on" : "off";
      audioBtn.setAttribute(
        "aria-label",
        state.audioEnabled
          ? "効果音：オン。押すとオフに切り替えます"
          : "効果音：オフ。押すとオンに切り替えます"
      );
      audioEngine.setEnabled(state.audioEnabled);
    }

    function getFocusableInDialog() {
      return Array.from(tocDialog.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    }

    function openToc(triggerEl) {
      if (destroyed || state.tocOpen) return;
      state.tocOpen = true;
      state.lastFocusedBeforeToc = triggerEl || document.activeElement;
      stopLoop();
      audioEngine.suspend();
      menuBtn.setAttribute("aria-expanded", "true");
      tocBtn.setAttribute("aria-expanded", "true");
      tocBackdrop.hidden = false;
      requestAnimationFrame(() => {
        if (!destroyed && state.tocOpen) tocBackdrop.classList.add("is-open");
      });
      tocCloseBtn.focus();
    }

    function closeToc(restoreFocus = true) {
      if (!state.tocOpen) return;
      state.tocOpen = false;
      menuBtn.setAttribute("aria-expanded", "false");
      tocBtn.setAttribute("aria-expanded", "false");
      tocBackdrop.classList.remove("is-open");
      const finishClose = () => {
        if (!state.tocOpen) tocBackdrop.hidden = true;
      };
      if (state.reducedMotion) {
        finishClose();
      } else {
        if (tocCloseTimer) window.clearTimeout(tocCloseTimer);
        tocCloseTimer = window.setTimeout(finishClose, 220);
      }
      if (restoreFocus && state.lastFocusedBeforeToc && typeof state.lastFocusedBeforeToc.focus === "function") {
        state.lastFocusedBeforeToc.focus();
      }
      state.lastFocusedBeforeToc = null;
      audioEngine.resumeIfAllowed();
      startLoop();
    }

    function handleTocKeydown(e) {
      if (destroyed || !state.tocOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeToc(true);
        return;
      }
      if (e.key === "Tab") {
        const focusables = getFocusableInDialog();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    const onReplayClick = e => resetToIdle(e.detail === 0);
    const onMenuClick = () => openToc(menuBtn);
    const onTocBtnClick = () => openToc(tocBtn);
    const onTocCloseClick = () => closeToc(true);
    const onBackdropClick = e => { if (e.target === tocBackdrop) closeToc(true); };
    const onTocLinkClick = () => closeToc(false);

    const scheduleLayoutSync = () => {
      if (destroyed) return;
      updateLayoutAndAnchors();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(updateLayoutAndAnchors, 120);
    };

    const onRmChange = e => {
      if (destroyed) return;
      state.reducedMotion = e.matches;
      if (state.reducedMotion) {
        dropletGlintEl.setAttribute("opacity", "0");
        if (state.phase === "idle") {
          setFacePart("base");
          stopLoop();
        }
      } else {
        startLoop();
      }
    };

    const onVisibilityChange = () => {
      if (destroyed) return;
      state.tabHidden = document.hidden;
      if (state.tabHidden) {
        stopLoop();
        audioEngine.suspend();
      } else {
        audioEngine.resumeIfAllowed();
        startLoop();
      }
    };

    dropBtn.addEventListener("click", triggerDrop);
    audioBtn.addEventListener("click", toggleAudio);
    replayBtn.addEventListener("click", onReplayClick);
    menuBtn.addEventListener("click", onMenuClick);
    tocBtn.addEventListener("click", onTocBtnClick);
    tocCloseBtn.addEventListener("click", onTocCloseClick);
    tocBackdrop.addEventListener("click", onBackdropClick);
    tocDialog.querySelectorAll("a[href]").forEach(a => a.addEventListener("click", onTocLinkClick));

    document.addEventListener("keydown", handleTocKeydown);
    window.addEventListener("resize", scheduleLayoutSync, { passive: true });
    window.addEventListener("orientationchange", scheduleLayoutSync);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (motion.addEventListener) motion.addEventListener("change", onRmChange);
    else if (motion.addListener) motion.addListener(onRmChange);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (!destroyed) updateLayoutAndAnchors(); }).catch(() => {});
    }

    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        entries => {
          if (destroyed) return;
          const entry = entries[0];
          if (!entry) return;
          state.inViewport = entry.isIntersecting;
          if (!state.inViewport) {
            stopLoop();
            audioEngine.suspend();
          } else {
            audioEngine.resumeIfAllowed();
            startLoop();
          }
        },
        { threshold: 0.02 }
      );
      io.observe(stageEl);
    }

    updateLayoutAndAnchors();
    renderAtTime(0);
    if (typeof onPhaseChange === "function") onPhaseChange(state.phase);
    startLoop();

    return {
      getPhase: () => state.phase,
      replay: () => resetToIdle(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        debugStats.ep1ActiveCount = Math.max(0, debugStats.ep1ActiveCount - 1);
        stopLoop();
        audioEngine.close();
        if (resizeTimer) { window.clearTimeout(resizeTimer); resizeTimer = null; }
        if (tocCloseTimer) { window.clearTimeout(tocCloseTimer); tocCloseTimer = null; }
        document.removeEventListener("keydown", handleTocKeydown);
        window.removeEventListener("resize", scheduleLayoutSync);
        window.removeEventListener("orientationchange", scheduleLayoutSync);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        if (motion.removeEventListener) motion.removeEventListener("change", onRmChange);
        else if (motion.removeListener) motion.removeListener(onRmChange);
        if (io) { io.disconnect(); io = null; }
      }
    };
  }

  /* ==========================================================================
     Reusable UI Components
     ========================================================================== */
  const pageShell = inside =>
    renderTopBar() +
    '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="#index">目次</a></div>' +
    '<div class="page">' + inside + "</div>";

  const heading = t => '<div class="head"><h1>' + t + "</h1></div>";

  function renderPublicStoriesPage() {
    const jiuCard = canOpenStory("jiu")
      ? '<a class="feature" href="' + storyHash("jiu") + '">' +
          art("jiu_rain_drop_t.webp") +
          '<div>' +
            '<span class="kicker">触れる絵本　ジウ第一話</span>' +
            '<h2>ねえ、見て。</h2>' +
            '<p class="feature-copy">葉っぱの先に、ひとつぶ。</p>' +
            '<b>お話をひらく　→</b>' +
          "</div>" +
        "</a>"
      : "";
    return (
      heading("おはなし") +
      jiuCard +
      '<div class="links"><a href="#index">泉のみんなに会う　→</a></div>'
    );
  }

  function indexResidentStack() {
    return '<div class="stack">' + ids.map(id => {
      const c = people[id];
      const sub = c.motif && c.motif !== "—" ? c.motif : "雨の泉のほとり";
      return '<a class="chapter" href="' + profileHash(id) + '">' +
        art(c.art) +
        "<div><small>" + sub + "</small><strong>" + c.name + (c.reading ? "（" + c.reading + "）" : "") + "</strong></div>→</a>";
    }).join("") + "</div>";
  }

  function gridClass(count, video) {
    if (count === 1) return "photos photos-1";
    if (count === 2) return "photos photos-2";
    if (count === 3 || (video && count <= 6)) return "photos photos-3";
    return "photos";
  }

  function castNames(v) {
    return v.people.map(id => people[id].name).join("・");
  }

  function renderPhotoGrid(list, galleryKey, offset = 0, video = false, residentId = "") {
    const note = (isPublicEdition && !video && residentId && people[residentId] && people[residentId].memoryNote)
      ? people[residentId].memoryNote
      : null;
    return '<div class="' + gridClass(list.length, video) + '">' + list.map((v, i) => {
      const cast = !video && v.people.length > 1 ? '<span class="cast">' + castNames(v) + "</span>" : "";
      const memoryNote = (note && note.thumb === v.thumb && note.text)
        ? '<span class="memory-note">' + escapeHtml(note.text) + "</span>"
        : "";
      return '<button type="button" data-gallery="' + galleryKey + '" data-photo="' + (offset + i) + '">' +
        art(v.thumb) +
        "<small>" + (video ? "▷　" : "") + v.caption + "</small>" +
        cast +
        memoryNote +
      "</button>";
    }).join("") + "</div>";
  }

  function registerGallery(key, list, video = false) {
    galleries[key] = { list, isVideo: video };
    return key;
  }

  function photos(list, video = false, galleryKey = video ? "movies" : "works") {
    registerGallery(galleryKey, list, video);
    return renderPhotoGrid(list, galleryKey, 0, video);
  }

  function renderFeatured(list, galleryKey) {
    return list.map((v, i) =>
      '<button type="button" class="featured-card" data-gallery="' + galleryKey + '" data-photo="' + i + '">' +
        art(v.thumb) +
        '<span class="featured-body">' +
          '<span class="kicker">おすすめの一枚</span>' +
          "<strong>" + v.caption + "</strong>" +
          (v.people.length > 1 ? '<span class="featured-cast">登場：' + castNames(v) + "</span>" : "") +
          '<span class="featured-hint">ひらいて見る →</span>' +
        "</span>" +
      "</button>"
    ).join("");
  }

  function renderWorksSection(k) {
    const c = people[k];
    const selected = works.filter(a => a.people.includes(k));
    const isFeatured = a => Array.isArray(a.featuredFor) && a.featuredFor.includes(k);
    const featured = selected.filter(isFeatured);
    const rest = selected.filter(a => !isFeatured(a));
    const combined = [...featured, ...rest];
    registerGallery("works", combined, false);

    return (
      '<section class="resident-works">' +
        '<div class="head"><h2>' + c.name + 'の思い出</h2><a class="quiet" href="#album">全員の絵へ →</a></div>' +
        (featured.length ? renderFeatured(featured, "works") : "") +
        (rest.length ? renderPhotoGrid(rest, "works", featured.length, false, k) : "") +
      "</section>"
    );
  }

  function renderJiuMoviesSection() {
    registerGallery("movies", movies, true);
    return (
      '<section class="resident-movies">' +
        '<div class="head"><h2>うたと動画</h2><a class="quiet" href="#songs">一覧で見る →</a></div>' +
        renderPhotoGrid(movies, "movies", 0, true) +
      "</section>"
    );
  }

  function renderGameSection(k) {
    const c = people[k];
    if (isPublicEdition && COMPACT_GAME_IDS.includes(k)) {
      return (
        '<section class="resident-games">' +
          '<div class="head"><h2>あそびば</h2><a class="quiet" href="#games">あそびばへ →</a></div>' +
          '<div class="links">' +
            '<a class="game-inline-link" href="' + c.game + '"' + ext + ' aria-label="かえるジャンパーであそぶ　新しいタブで開く">' +
              'かえるジャンパーであそぶ <span aria-hidden="true">↗</span>' +
            "</a>" +
          "</div>" +
        "</section>"
      );
    }
    const isJiu = k === "jiu";
    const file = isJiu ? "jiu_face_frogs_t.webp" : "world_trio_jump_t.webp";
    const title = isJiu ? "ジウちゃんのカエル玉" : "かえるジャンパー";
    const lead = isJiu ? "カエル玉を重ねてあそぼう。" : "蓮の葉から、つぎの葉へ。";
    return (
      '<section class="resident-games">' +
        '<div class="head"><h2>あそびば</h2><a class="quiet" href="#games">あそびばへ →</a></div>' +
        '<a class="feature" href="' + c.game + '"' + ext + ">" +
          art(file) +
          '<div><span class="kicker">' + lead + "</span><h2>" + title + "</h2><b>あそぶ　↗</b></div>" +
        "</a>" +
      "</section>"
    );
  }

  function renderProfileSpread(k, { isPrimaryHeading, includeStoryLink }) {
    const c = people[k];
    const i = ids.indexOf(k);
    const jiu = k === "jiu";
    const hTag = isPrimaryHeading ? "h1" : "h2";
    const identityName = "<" + hTag + ">" + c.name + (c.reading ? " <small>" + c.reading + "</small>" : "") + "</" + hTag + ">";

    if (jiu) {
      const introParagraphs = c.paragraphs.map(p => "<p>" + p + "</p>").join("");
      return (
        '<div class="volume" style="--color:' + c.color + '">' +
          '<div class="portrait">' +
            '<div class="portrait-art">' + art(c.art, c.name + "の立ち絵") + "</div>" +
            '<p class="lead">' + c.lead + "</p>" +
          "</div>" +
          '<div class="note">' +
            '<div class="identity">' +
              '<div class="kicker">泉の住人　0' + (i + 1) + "</div>" +
              identityName +
            "</div>" +
            '<div class="story">' +
              introParagraphs +
              (includeStoryLink
                ? '<a class="line" href="' + storyHash("jiu") + '">' + icon("book") + "第一話を読む <span>→</span></a>"
                : "") +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    if (isPublicEdition) {
      const lines = Array.isArray(c.profileLines) ? c.profileLines.filter(Boolean) : [];
      const linesHtml = lines.length
        ? '<div class="profile-lines">' + lines.map(line => "<p>" + escapeHtml(line) + "</p>").join("") + "</div>"
        : "";
      return (
        '<div class="volume profile-only" style="--color:' + c.color + '">' +
          '<div class="portrait">' +
            '<div class="portrait-art">' + art(c.art, c.name + "の立ち絵") + "</div>" +
          "</div>" +
          '<div class="note">' +
            '<div class="identity">' +
              '<div class="kicker">泉の住人　0' + (i + 1) + (c.motif === "—" ? "" : "　/　" + escapeHtml(c.motif)) + "</div>" +
              identityName +
            "</div>" +
            linesHtml +
            '<p class="profile-lead-body">' + escapeHtml(c.lead) + "</p>" +
            '<button type="button" class="line" data-action="jump-works">' +
              "<span>" + escapeHtml(c.name) + "の思い出へ</span> " +
              '<span aria-hidden="true">↓</span>' +
            "</button>" +
          "</div>" +
        "</div>"
      );
    }

    // Other 6 residents: profile spread has standing art, name, reading, motif, appearance — NO duplicate story body
    return (
      '<div class="volume profile-only" style="--color:' + c.color + '">' +
        '<div class="portrait">' +
          '<div class="portrait-art">' + art(c.art, c.name + "の立ち絵") + "</div>" +
        "</div>" +
        '<div class="note">' +
          '<div class="identity">' +
            '<div class="kicker">泉の住人　0' + (i + 1) + (c.motif === "—" ? "" : "　/　" + c.motif) + "</div>" +
            identityName +
          "</div>" +
          '<p class="profile-lead-body">' + c.lead + "</p>" +
          '<a class="line" href="' + profileHash("jiu") + '">' + icon("leaf") + "ジウの紹介へ　→</a>" +
        "</div>" +
      "</div>"
    );
  }

  function renderTurnNav(k, mode) {
    const i = ids.indexOf(k);
    const prev = ids[(i + 6) % 7];
    const next = ids[(i + 1) % 7];
    if (isPublicEdition && mode === "story" && storyIdSet.size <= 1) {
      return (
        '<nav class="turn" aria-label="ほかの住人と泉への案内">' +
          '<a href="' + profileHash(prev) + '">← ' + people[prev].name + "の紹介</a>" +
          '<a href="#index">ほかの住人に会う</a>' +
          '<a href="#spring">泉にもどる</a>' +
          '<a href="' + profileHash(next) + '">' + people[next].name + "の紹介 →</a>" +
        "</nav>"
      );
    }
    const hashFn = mode === "story" ? storyHash : profileHash;
    return (
      '<nav class="turn" aria-label="ほかの住人と泉への案内">' +
        '<a href="' + hashFn(prev) + '">← ' + people[prev].name + "</a>" +
        '<a href="#index">ほかの住人に会う</a>' +
        '<a href="#spring">泉にもどる</a>' +
        '<a href="' + hashFn(next) + '">' + people[next].name + " →</a>" +
      "</nav>"
    );
  }

  /* ==========================================================================
     Resident Reading & Profile Views (main > article)
     ========================================================================== */
  function renderJiuStoryContinuationHtml() {
    return (
      '<div class="ep1-bridge">' +
        '<span class="ep1-bridge-cue" aria-hidden="true"><span>↓</span><span>ジウのこと</span></span>' +
      "</div>" +
      '<div class="page page-below">' +
        '<section class="resident-profile" id="jiu-profile">' +
          '<div class="head"><h2>ジウのこと</h2></div>' +
          renderProfileSpread("jiu", { isPrimaryHeading: false, includeStoryLink: false }) +
        "</section>" +
        renderWorksSection("jiu") +
        renderJiuMoviesSection() +
        renderGameSection("jiu") +
        '<div class="turn-replay">' +
          '<button type="button" class="replay-quiet" id="jiu-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
        "</div>" +
        renderTurnNav("jiu", "story") +
      "</div>"
    );
  }

  function renderJiuStoryReady({ keepVeil = false } = {}) {
    teardownActiveView({ keepVeil });
    galleries = {};
    app.innerHTML =
      '<article class="resident-article" data-resident="jiu" data-mode="story" data-story-ended="false">' +
        '<section class="ep1-section" id="ep1-host" aria-label="第一話　ねえ、見て。"></section>' +
        renderJiuStoryContinuationHtml() +
      "</article>";

    const articleEl = app.querySelector("article.resident-article");
    const hostEl = document.getElementById("ep1-host");
    ep1Instance = mountEpisode1(hostEl, {
      onPhaseChange(phase) {
        if (articleEl) {
          articleEl.dataset.storyEnded = phase === "afterglow" ? "true" : "false";
        }
      }
    });

    const bottomReplay = document.getElementById("jiu-bottom-replay");
    if (bottomReplay) {
      bottomReplay.onclick = () => {
        if (ep1Instance) ep1Instance.replay();
        window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
      };
    }

    document.title = "雨の泉　ジウ第一話 ｜ ジウと仲間たち";
    window.scrollTo(0, 0);
  }

  function renderJiuStoryError() {
    teardownActiveView();
    galleries = {};
    app.innerHTML =
      '<article class="resident-article" data-resident="jiu" data-mode="story-error">' +
        '<section class="ep1-error" role="alert">' +
          "<h1>お話を読み込めませんでした</h1>" +
          "<p>通信がうまく届かなかったようです。時間をおいてもう一度試すか、泉へ戻れます。</p>" +
          '<div class="ep1-error-actions">' +
            '<button type="button" class="ep1-btn-primary" id="ep1-retry-btn">もう一度読み込む</button>' +
            '<a class="ep1-btn-secondary" href="#spring">泉にもどる</a>' +
          "</div>" +
          '<a class="ep1-error-direct" href="' + episode + '">第一話のページを直接ひらく →</a>' +
        "</section>" +
      "</article>";

    const retryBtn = document.getElementById("ep1-retry-btn");
    if (retryBtn) {
      retryBtn.onclick = () => {
        ep1PreloadCache.clear();
        openJiuStoryDirect(routeToken);
      };
    }

    document.title = "雨の泉　読み込みエラー ｜ ジウと仲間たち";
    window.scrollTo(0, 0);
  }

  function openJiuStoryDirect(token) {
    teardownActiveView();
    app.innerHTML =
      '<article class="resident-article" data-resident="jiu" data-mode="story-loading">' +
        '<section class="ep1-loading" aria-live="polite"><p>雨の泉をひらいています…</p></section>' +
      "</article>";
    document.title = "雨の泉　ジウ第一話 ｜ ジウと仲間たち";
    window.scrollTo(0, 0);

    preloadEp1(currentEp1Layout()).then(
      () => {
        if (token !== routeToken) return;
        renderJiuStoryReady();
      },
      () => {
        if (token !== routeToken) return;
        renderJiuStoryError();
      }
    );
  }

  function renderJiuProfile() {
    galleries = {};
    app.innerHTML =
      renderTopBar() +
      '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="#index">目次</a></div>' +
      '<article class="resident-article page" data-resident="jiu" data-mode="profile">' +
        '<section class="resident-profile">' +
          renderProfileSpread("jiu", { isPrimaryHeading: true, includeStoryLink: canOpenStory("jiu") }) +
        "</section>" +
        renderWorksSection("jiu") +
        renderJiuMoviesSection() +
        renderGameSection("jiu") +
        renderTurnNav("jiu", "profile") +
      "</article>";
    bindTopBar(app);
  }

  function bindProfileMemoryJump(root) {
    const btn = root.querySelector('[data-action="jump-works"]');
    if (!btn) return;
    btn.onclick = () => {
      const article = btn.closest("article.resident-article") || root;
      const headingEl = article.querySelector(".resident-works h2");
      if (!headingEl) return;
      headingEl.setAttribute("tabindex", "-1");
      try {
        headingEl.focus({ preventScroll: true });
      } catch {
        headingEl.focus();
      }
      if (typeof headingEl.scrollIntoView === "function") {
        headingEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
      }
    };
  }

  // The /world/ page was retired, so the 図鑑 link is no longer rendered.
  // Callers are kept as-is; content.json's worldHeading data is left untouched.
  function renderWorldLinkSection(k) {
    return "";
  }

  function renderCompanionProfile(k) {
    galleries = {};
    app.innerHTML =
      renderTopBar() +
      '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="#index">目次</a></div>' +
      '<article class="resident-article page" data-resident="' + k + '" data-mode="profile">' +
        '<section class="resident-profile">' +
          renderProfileSpread(k, { isPrimaryHeading: true, includeStoryLink: false }) +
        "</section>" +
        renderWorksSection(k) +
        renderWorldLinkSection(k) +
        renderGameSection(k) +
        renderTurnNav(k, "profile") +
      "</article>";
    bindTopBar(app);
    bindProfileMemoryJump(app);
  }

  /* === PREVIEW_ONLY_COMPANION_STORIES_START === */
  const feature = () =>
    '<a class="feature" href="' + storyHash("jiu") + '">' +
      art("jiu_rain_drop_t.webp") +
      '<div><span class="kicker">触れる絵本　第一話</span><h2>ねえ、見て。</h2><b>お話をひらく　→</b></div>' +
    "</a>";

  function storyPerson(k) {
    if (window.__storyBooks && typeof window.__storyBooks.getStoryData === "function") {
      return window.__storyBooks.getStoryData(k, people[k]);
    }
    return people[k];
  }

  function shortStoryStack() {
    return '<div class="stack">' + otherIds.map(id => {
      const c = storyPerson(id);
      return '<a class="chapter" href="' + storyHash(id) + '">' +
        art(c.art) +
        "<div><small>" + c.name + "</small><strong>" + c.title + "</strong></div>→</a>";
    }).join("") + "</div>";
  }

  function renderPreviewStoriesPage() {
    return (
      heading("おはなし") +
      feature() +
      '<div class="head"><h2>六人の小さなお話</h2></div>' +
      shortStoryStack()
    );
  }

  function renderShortStoryFallback(k) {
    galleries = {};
    const c = storyPerson(k);
    const paragraphsHtml = c.paragraphs.map(p => "<p>" + p + "</p>").join("");
    app.innerHTML =
      renderTopBar() +
      '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="' + profileHash(k) + '">' + c.name + 'の紹介</a><a href="#index">目次</a></div>' +
      '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-fallback="true">' +
        '<section class="short-story-stage" style="--color:' + c.color + '">' +
          '<div class="short-story-card">' +
            '<div class="short-story-art">' + art(c.art, c.name) + "</div>" +
            '<div class="short-story-text">' +
              '<span class="kicker">' + c.name + (c.reading ? "　" + c.reading : "") + "</span>" +
              "<h1>" + c.title + "</h1>" +
              paragraphsHtml +
            "</div>" +
          "</div>" +
        "</section>" +
        '<div class="page page-below">' +
          '<section class="resident-profile">' +
            '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
            renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
          "</section>" +
          renderWorksSection(k) +
          renderGameSection(k) +
          renderTurnNav(k, "story") +
        "</div>" +
      "</article>";
    bindTopBar(app);
  }

  function renderShortResident(k, startMode) {
    galleries = {};
    const c = storyPerson(k);
    const paragraphsHtml = c.paragraphs.map(p => "<p>" + p + "</p>").join("");

    if (startMode === "story") {
      const mode = (window.__storyBooks && typeof window.__storyBooks.getMode === "function")
        ? window.__storyBooks.getMode(k)
        : (window.__storyBooks && typeof window.__storyBooks.isEnabled === "function" && window.__storyBooks.isEnabled(k) ? "v4" : false);

      if (mode === "v12") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v12" data-story-ended="false">' +
            '<section class="amane12-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="amane12-bridge">' +
              '<span class="amane12-bridge-cue" aria-hidden="true"><span>↓</span><span>お話と' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<article class="short-story-below amane12-book" id="amane12-book" tabindex="-1">' +
                '<span class="kicker">' + c.name + (c.reading ? "（" + c.reading + "）" : "") + "のお話</span>" +
                "<h2>" + c.title + "</h2>" +
                paragraphsHtml +
                '<div class="amane12-book-back">' +
                  '<button type="button" class="replay-quiet" id="amane12-back-stage">絵本へ戻る ↑</button>' +
                "</div>" +
              "</article>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="amane12-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const bookEl = document.getElementById("amane12-book");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountAmaneV12.
          },
          onScrollToBook() {
            if (bookEl && typeof bookEl.scrollIntoView === "function") {
              bookEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const backStageBtn = document.getElementById("amane12-back-stage");
        if (backStageBtn) {
          backStageBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }

        const bottomReplay = document.getElementById("amane12-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v5") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v5" data-story-ended="false">' +
            '<section class="amane5-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="amane5-bridge">' +
              '<span class="amane5-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<details class="pb-full-details amane5-manuscript" id="pb-full-details"><summary>お話を通して読む　「' + c.title + '」</summary><div class="pb-full-body">' + paragraphsHtml + "</div></details>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="amane5-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const detailsEl = document.getElementById("pb-full-details");

        // Automatically open the full manuscript below for users with enlarged root font settings
        const rootFontPx = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
        if (detailsEl && rootFontPx >= 22) detailsEl.open = true;

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            if (articleEl) articleEl.dataset.storyEnded = "false";
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("amane5-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v13") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v13" data-story-ended="false">' +
            '<section class="minawa13-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="minawa13-bridge">' +
              '<span class="minawa13-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="minawa13-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountMinawaV13 via minawa:end.
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("minawa13-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v6") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v6" data-story-ended="false">' +
            '<section class="minawa6-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="minawa6-bridge">' +
              '<span class="minawa6-bridge-cue" aria-hidden="true"><span>↓</span><span>お話と' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<article class="short-story-below minawa6-book" id="minawa6-book" tabindex="-1">' +
                '<span class="kicker"><ruby>水沫<rt>みなわ</rt></ruby> の お話</span>' +
                "<h2>" + c.title + "</h2>" +
                paragraphsHtml +
                '<div class="minawa6-book-back">' +
                  '<button type="button" class="replay-quiet" id="minawa6-back-stage">絵本へ戻る ↑</button>' +
                "</div>" +
              "</article>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="minawa6-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const bookEl = document.getElementById("minawa6-book");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Preserve finished indicator only if already read? No, keep visual cue aligned cleanly;
            // completion event itself is guarded to fire once inside mountMinawaV6.
          },
          onScrollToBook() {
            if (bookEl && typeof bookEl.scrollIntoView === "function") {
              bookEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const backStageBtn = document.getElementById("minawa6-back-stage");
        if (backStageBtn) {
          backStageBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }

        const bottomReplay = document.getElementById("minawa6-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v14") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v14" data-story-ended="false">' +
            '<section class="frosh14-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="frosh14-bridge">' +
              '<span class="frosh14-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="frosh14-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountFroshV14 via frosh:end.
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("frosh14-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v7" || mode === "v7.1") {
        const isV71 = mode === "v7.1";
        const p0 = c.paragraphs[0] ? "<p>" + c.paragraphs[0] + "</p>" : "";
        const leftRest = c.paragraphs.slice(1, 3).map(p => "<p>" + p + "</p>").join("");
        const rightCol = c.paragraphs.slice(3).map(p => "<p>" + p + "</p>").join("");
        const rawHillSrc = asset("stories/frosh_v7/hill.webp");
        const hillSrc = (isV71 && typeof rawHillSrc === "string" && !/^data:/i.test(rawHillSrc))
          ? rawHillSrc + (rawHillSrc.includes("?") ? "&" : "?") + "v=7.1"
          : rawHillSrc;
        const hillAlt = isV71
          ? "三日月の下、星がまだ光るころ、フロッシュが岩をひとつ、よじのぼります。草むらから、小さな物音がしました。"
          : "三日月の下、星がまだ光るころ、フロッシュが岩をひとつ、よじのぼります。草の上には細い銀色の筋。";
        const hillHtml =
          '<figure class="frosh7-hill-fig">' +
            '<img loading="lazy" decoding="async" src="' + hillSrc + '" alt="' + hillAlt + '">' +
          "</figure>";

        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="' + mode + '" data-story-ended="false">' +
            '<section class="frosh7-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="frosh7-bridge">' +
              '<span class="frosh7-bridge-cue" aria-hidden="true"><span>↓</span><span>お話と' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<article class="short-story-below frosh7-book" id="frosh7-book" tabindex="-1">' +
                '<span class="kicker">' + c.name + " の お話</span>" +
                "<h2>" + c.title + "</h2>" +
                '<div class="frosh7-fold">' +
                  "<div>" + p0 + hillHtml + leftRest + "</div>" +
                  "<div>" + rightCol + "</div>" +
                "</div>" +
                '<div class="frosh7-book-back">' +
                  '<button type="button" class="replay-quiet" id="frosh7-back-stage">絵本へ戻る ↑</button>' +
                "</div>" +
              "</article>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="frosh7-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const bookEl = document.getElementById("frosh7-book");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountFroshV7.
          },
          onScrollToBook() {
            if (bookEl && typeof bookEl.scrollIntoView === "function") {
              bookEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const backStageBtn = document.getElementById("frosh7-back-stage");
        if (backStageBtn) {
          backStageBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }

        const bottomReplay = document.getElementById("frosh7-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v15") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v15" data-story-ended="false">' +
            '<section class="tsuyu15-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="tsuyu15-bridge">' +
              '<span class="tsuyu15-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="tsuyu15-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountTsuyuV15 via tsuyu:end.
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("tsuyu15-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v8") {
        const leftCol = c.paragraphs.slice(0, 4).map(p => "<p>" + p + "</p>").join("");
        const rightCol = c.paragraphs.slice(4).map(p => "<p>" + p + "</p>").join("");

        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v8" data-story-ended="false">' +
            '<section class="tsuyu8-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="tsuyu8-bridge">' +
              '<span class="tsuyu8-bridge-cue" aria-hidden="true"><span>↓</span><span>お話と' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<article class="short-story-below tsuyu8-book" id="tsuyu8-book" tabindex="-1">' +
                '<span class="kicker">' + c.name + (c.reading ? "（" + c.reading + "）" : "") + "のお話</span>" +
                "<h2>" + c.title + "</h2>" +
                '<div class="tsuyu8-fold">' +
                  "<div>" + leftCol + "</div>" +
                  "<div>" + rightCol + "</div>" +
                "</div>" +
                '<div class="tsuyu8-book-back">' +
                  '<button type="button" class="replay-quiet" id="tsuyu8-back-stage">絵本へ戻る ↑</button>' +
                "</div>" +
              "</article>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="tsuyu8-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const bookEl = document.getElementById("tsuyu8-book");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountTsuyuV8.
          },
          onScrollToBook() {
            if (bookEl && typeof bookEl.scrollIntoView === "function") {
              bookEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const backStageBtn = document.getElementById("tsuyu8-back-stage");
        if (backStageBtn) {
          backStageBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }

        const bottomReplay = document.getElementById("tsuyu8-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v16.1" || mode === "v16") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="' + mode + '" data-story-ended="false">' +
            '<section class="azuri16-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="azuri16-bridge">' +
              '<span class="azuri16-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="azuri16-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountAzuriV16 via azuri:end.
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("azuri16-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v9") {
        const leftCol = c.paragraphs.slice(0, 4).map(p => "<p>" + p + "</p>").join("");
        const rightCol = c.paragraphs.slice(4).map(p => "<p>" + p + "</p>").join("");

        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v9" data-story-ended="false">' +
            '<section class="azuri9-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="azuri9-bridge">' +
              '<span class="azuri9-bridge-cue" aria-hidden="true"><span>↓</span><span>お話と' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<article class="short-story-below azuri9-book" id="azuri9-book" tabindex="-1">' +
                '<span class="kicker">' + c.name + (c.reading ? "（" + c.reading + "）" : "") + "のお話</span>" +
                "<h2>" + c.title + "</h2>" +
                '<div class="azuri9-fold">' +
                  "<div>" + leftCol + "</div>" +
                  "<div>" + rightCol + "</div>" +
                "</div>" +
                '<div class="azuri9-book-back">' +
                  '<button type="button" class="replay-quiet" id="azuri9-back-stage">絵本へ戻る ↑</button>' +
                "</div>" +
              "</article>" +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="azuri9-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const bookEl = document.getElementById("azuri9-book");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountAzuriV9.
          },
          onScrollToBook() {
            if (bookEl && typeof bookEl.scrollIntoView === "function") {
              bookEl.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const backStageBtn = document.getElementById("azuri9-back-stage");
        if (backStageBtn) {
          backStageBtn.onclick = () => {
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }

        const bottomReplay = document.getElementById("azuri9-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode === "v17.1") {
        app.innerHTML =
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-edition="v17.1" data-story-ended="false">' +
            '<section class="riu17-host" id="pb-host" aria-label="' + c.name + "の絵本　" + c.title + '"></section>' +
            '<div class="riu17-bridge">' +
              '<span class="riu17-bridge-cue" aria-hidden="true"><span>↓</span><span>' + c.name + "のこと</span></span>" +
            "</div>" +
            '<div class="page page-below">' +
              '<section class="resident-profile" id="resident-profile-' + k + '">' +
                '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
              "</section>" +
              renderWorksSection(k) +
              renderGameSection(k) +
              '<div class="turn-replay">' +
                '<button type="button" class="replay-quiet" id="riu17-bottom-replay">' + icon("replay") + "もう一度読む</button>" +
              "</div>" +
              renderTurnNav(k, "story") +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
          },
          onReset() {
            // Completion event is guarded to fire strictly once inside mountRiuV17_1 via riu:end.
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });

        const bottomReplay = document.getElementById("riu17-bottom-replay");
        if (bottomReplay) {
          bottomReplay.onclick = () => {
            if (storyBookInstance && typeof storyBookInstance.reset === "function") {
              storyBookInstance.reset();
            }
            window.scrollTo({ top: 0, behavior: motion.matches ? "auto" : "smooth" });
          };
        }
        return;
      }

      if (mode) {
        app.innerHTML =
          renderTopBar() +
          '<article class="resident-article" data-resident="' + k + '" data-mode="story" data-story-ended="false">' +
            '<section class="pb-host" id="pb-host" aria-label="' + c.name + 'の小さな絵本"></section>' +
            '<div class="pb-continuation" id="pb-continuation" hidden>' +
              '<div class="pb-bridge" aria-hidden="true">↓　' + c.name + "のこと</div>" +
              '<div class="page page-below">' +
                '<section class="resident-profile" id="resident-profile-' + k + '">' +
                  '<div class="head"><h2>' + c.name + "のこと</h2></div>" +
                  renderProfileSpread(k, { isPrimaryHeading: false, includeStoryLink: false }) +
                "</section>" +
                '<details class="pb-full-details" id="pb-full-details"><summary>お話を通して読む</summary><div class="pb-full-body">' + paragraphsHtml + "</div></details>" +
                renderWorksSection(k) +
                renderGameSection(k) +
                renderTurnNav(k, "story") +
              "</div>" +
            "</div>" +
          "</article>";

        const articleEl = app.querySelector("article.resident-article");
        const hostEl = document.getElementById("pb-host");
        const contEl = document.getElementById("pb-continuation");
        const detailsEl = document.getElementById("pb-full-details");

        storyBookInstance = window.__storyBooks.mount(hostEl, {
          id: k,
          person: c,
          resolveAsset: asset,
          onFinished() {
            if (articleEl) articleEl.dataset.storyEnded = "true";
            if (contEl) contEl.hidden = false;
          },
          onReset() {
            if (articleEl) articleEl.dataset.storyEnded = "false";
            if (contEl) contEl.hidden = true;
            if (detailsEl) detailsEl.open = false;
          },
          onScrollToProfile() {
            if (contEl) contEl.hidden = false;
            const prof = document.getElementById("resident-profile-" + k);
            if (prof && typeof prof.scrollIntoView === "function") {
              prof.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
            }
          },
          onFallback() {
            if (storyBookInstance) {
              try { storyBookInstance.destroy(); } catch {}
              storyBookInstance = null;
            }
            renderShortStoryFallback(k);
          }
        });
        bindTopBar(app);
        return;
      }

      // Conventional short story fallback (for disabled/in-progress residents)
      renderShortStoryFallback(k);
      return;
    }

    // Entered from Index, Co-star name, or #<id>: Profile FIRST, Short story ONCE below (not duplicated in profile)
    app.innerHTML =
      renderTopBar() +
      '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="#index">目次</a></div>' +
      '<article class="resident-article page" data-resident="' + k + '" data-mode="profile">' +
        '<section class="resident-profile">' +
          renderProfileSpread(k, { isPrimaryHeading: true, includeStoryLink: false }) +
        "</section>" +
        '<section class="short-story-below">' +
          '<span class="kicker">小さな掌編</span>' +
          "<h2>" + c.title + "</h2>" +
          paragraphsHtml +
        "</section>" +
        renderWorksSection(k) +
        renderGameSection(k) +
        renderTurnNav(k, "profile") +
      "</article>";
    bindTopBar(app);
  }

  previewCompanionHandlers = {
    renderStoriesPage: renderPreviewStoriesPage,
    renderResident: renderShortResident
  };
  /* === PREVIEW_ONLY_COMPANION_STORIES_END === */

  /* ==========================================================================
     Spring Frontispiece Map & Leaf-to-Episode1 Transition (~0.5s)
     ========================================================================== */
  function startSpringToEpisode1Transition(frontEl, panEl, triggerTarget) {
    if (ep1TransitionInFlight) return;
    ep1TransitionInFlight = true;

    if (springExtrasInstance && typeof springExtrasInstance.stopForStoryTransition === "function") {
      try { springExtrasInstance.stopForStoryTransition(); } catch {}
    }

    // Save current spring state immediately
    if (panEl) {
      const max = panEl.scrollWidth - panEl.clientWidth;
      if (max > 0) {
        pos = Math.max(0, Math.min(1, panEl.scrollLeft / max));
        savePos();
      }
    }
    saveLabels();
    saveTarget(triggerTarget);

    const myToken = ++routeToken;
    const layout = currentEp1Layout();
    const loadPromise = preloadEp1(layout);

    if (motion.matches) {
      // Reduced motion: keep Spring picture visible until ready, then instant switch
      loadPromise.then(
        () => {
          if (myToken !== routeToken) return;
          ep1TransitionInFlight = false;
          if (location.hash !== storyHash("jiu")) {
            history.pushState(null, "", storyHash("jiu"));
          }
          lastRenderedHash = storyHash("jiu");
          renderJiuStoryReady();
        },
        () => {
          if (myToken !== routeToken) return;
          ep1TransitionInFlight = false;
          if (location.hash !== storyHash("jiu")) {
            history.pushState(null, "", storyHash("jiu"));
          }
          lastRenderedHash = storyHash("jiu");
          renderJiuStoryError();
        }
      );
      return;
    }

    // Normal motion: Phase A (~220ms) desaturate surroundings centered on Jiu's leaf
    const printEl = frontEl.querySelector(".print");
    if (printEl) {
      printEl.style.setProperty("--leaf-x", people.jiu.zone[0] + "%");
      printEl.style.setProperty("--leaf-y", people.jiu.zone[1] + "%");
    }
    frontEl.classList.add("is-leaf-dim");

    Promise.all([loadPromise, waitMs(220)]).then(
      () => {
        if (myToken !== routeToken) return;

        // Build frozen visual page-turn overlay matching current viewport & scroll position
        const savedPanLeft = panEl ? panEl.scrollLeft : 0;
        const veil = document.createElement("div");
        veil.className = "page-turn-veil";
        veil.setAttribute("aria-hidden", "true");
        const sheet = document.createElement("div");
        sheet.className = "page-turn-sheet";
        const clone = frontEl.cloneNode(true);
        clone.removeAttribute("id");
        sheet.appendChild(clone);
        veil.appendChild(sheet);
        document.body.appendChild(veil);

        const clonePan = clone.querySelector(".pan");
        if (clonePan) clonePan.scrollLeft = savedPanLeft;

        // Update URL & mount Episode 1 EXACTLY ONCE underneath the turning page
        if (location.hash !== storyHash("jiu")) {
          history.pushState(null, "", storyHash("jiu"));
        }
        lastRenderedHash = storyHash("jiu");
        renderJiuStoryReady({ keepVeil: true });

        // Phase B (~280ms): page turns away to reveal Episode 1's opening picture
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (myToken !== routeToken) { veil.remove(); return; }
            veil.classList.add("is-turning");
          });
        });

        window.setTimeout(() => {
          veil.remove();
          if (myToken === routeToken) ep1TransitionInFlight = false;
        }, 300);
      },
      () => {
        if (myToken !== routeToken) return;
        frontEl.classList.remove("is-leaf-dim");
        ep1TransitionInFlight = false;
        if (location.hash !== storyHash("jiu")) {
          history.pushState(null, "", storyHash("jiu"));
        }
        lastRenderedHash = storyHash("jiu");
        renderJiuStoryError();
      }
    );
  }

  function renderMap() {
    const isReturning = visitedSpring || Boolean(lastSpringTarget);
    visitedSpring = true;

    const spots = ids.map(id => {
      const c = people[id], [x, y, w, h] = c.zone;
      const openable = canOpenStory(id);
      const href = openable ? storyHash(id) : profileHash(id);
      const ariaLabel = isPublicEdition
        ? (openable ? (id === "jiu" ? "ジウの絵本をひらく" : c.name + "のお話へ") : c.name + "の紹介へ")
        : c.name + "のお話へ";
      return '<a aria-label="' + ariaLabel + '" class="spot" data-id="' + id + '" href="' + href + '" style="left:' + x + "%;top:" + y + "%;width:" + w + "%;height:" + h + '%"><span>' + c.name + "</span></a>";
    }).join("");

    app.innerHTML =
      '<div id="front">' +
        renderTopBar() +
        '<div class="map">' +
          '<div class="pan">' +
            '<div class="print ' + (labels ? "labeled" : "") + '">' +
              springPicture("七人が雨の泉を囲む飛び出す絵本", ' width="1672" height="941" fetchpriority="high"') +
              '<div class="leaf-focus-veil" aria-hidden="true"></div>' +
              '<div class="title"><h1>雨の泉</h1><p>雨が降ったら、会いにおいで。</p></div>' +
              spots +
              '<a class="skip" data-id="frog" aria-label="小さなカエルと第一話をひらく" href="' + storyHash("jiu") + '"></a>' +
            "</div>" +
          "</div>" +
          (isPublicEdition
            ? '<div class="pond-entry">' +
                '<a class="pond-book" data-id="book" href="' + storyHash("jiu") + '">ジウの絵本『ねえ、見て。』をひらく <span class="pond-book-arrow" aria-hidden="true">→</span></a>' +
                '<p class="pond-hint">ジウは絵本へ。仲間を選ぶと、その子の絵本が開きます。</p>' +
              "</div>"
            : "") +
          '<div class="panbar">' +
            '<button type="button" aria-label="左の岸へ">←</button>' +
            "<span>" + (isPublicEdition ? "左右にめくって、仲間に会う" : "左右にめくって、住人にふれてみて") + "</span>" +
            '<button type="button" aria-label="右の岸へ">→</button>' +
          "</div>" +
          '<div class="front-labels-wrap">' +
            '<button type="button" class="toggle" aria-pressed="' + labels + '">名前を' + (labels ? "かくす" : "見る") + "</button>" +
          "</div>" +
        "</div>" +
        "<footer>" + menus + "</footer>" +
      "</div>";

    bindTopBar(app);

    const front = app.querySelector("#front");
    const pan = app.querySelector(".pan");
    const print = app.querySelector(".print");
    const img = print.querySelector("img");
    const btn = app.querySelector(".toggle");
    const arrows = app.querySelectorAll(".panbar button");
    let syncing = false;

    function slide(x, quick) {
      const max = pan.scrollWidth - pan.clientWidth;
      if (max <= 0) return;
      const left = Math.round(x * max);
      if (quick || motion.matches) {
        syncing = true;
        pan.scrollLeft = left;
        requestAnimationFrame(() => { syncing = false; });
      } else {
        pan.scrollTo({ left, behavior: "smooth" });
      }
    }

    function track() {
      if (syncing) return;
      const max = pan.scrollWidth - pan.clientWidth;
      if (max > 0) {
        pos = Math.max(0, Math.min(1, pan.scrollLeft / max));
        savePos();
      }
    }

    function restoreFocusAndPosition() {
      slide(pos, true);
      if (isReturning && lastSpringTarget) {
        const target = lastSpringTarget === "frog"
          ? app.querySelector(".skip")
          : lastSpringTarget === "book"
            ? app.querySelector(".pond-book")
            : app.querySelector('.spot[data-id="' + lastSpringTarget + '"]');
        if (target && typeof target.focus === "function") {
          try { target.focus({ preventScroll: true }); } catch { target.focus(); }
          slide(pos, true);
        }
      }
    }

    if (typeof window.mountSpringExtras === "function") {
      springExtrasInstance = window.mountSpringExtras(app.querySelector("#front .map"), {
        games: GAME_URLS,
        resolveAsset: asset,
        publicEdition: isPublicEdition
      }) || null;
    }

    // Ensure vertical scroll is top BEFORE restoring horizontal pan & focus
    window.scrollTo(0, 0);
    restoreFocusAndPosition();
    requestAnimationFrame(() => restoreFocusAndPosition());
    if (img && !img.complete) {
      img.addEventListener("load", () => restoreFocusAndPosition(), { once: true });
    }
    pan.addEventListener("scroll", track, { passive: true });

    onMapResize = () => {
      if (document.contains(pan)) slide(pos, true);
    };
    window.addEventListener("resize", onMapResize);

    // Save state & intercept Jiu / frog clicks for leaf-to-Episode1 transition
    print.querySelectorAll(".spot, .skip").forEach(link => {
      link.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        const id = link.dataset.id || "";
        const max = pan.scrollWidth - pan.clientWidth;
        if (max > 0) {
          pos = Math.max(0, Math.min(1, pan.scrollLeft / max));
          savePos();
        }
        saveLabels();
        saveTarget(id);

        if ((id === "jiu" || id === "frog") && canOpenStory("jiu")) {
          e.preventDefault();
          startSpringToEpisode1Transition(front, pan, id);
        }
      });
    });

    const bookLink = app.querySelector(".pond-book");
    if (bookLink && canOpenStory("jiu")) {
      bookLink.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        const max = pan.scrollWidth - pan.clientWidth;
        if (max > 0) {
          pos = Math.max(0, Math.min(1, pan.scrollLeft / max));
          savePos();
        }
        saveLabels();
        saveTarget("book");
        e.preventDefault();
        startSpringToEpisode1Transition(front, pan, "book");
      });
    }

    arrows.forEach((b, i) => {
      b.onclick = () => {
        const target = i
          ? (pos > 0.97 ? 0 : pos < 0.48 ? 0.5 : 1)
          : (pos < 0.03 ? 1 : pos > 0.52 ? 0.5 : 0);
        pos = target;
        savePos();
        slide(target, false);
      };
    });

    btn.onclick = () => {
      labels = !labels;
      saveLabels();
      print.classList.toggle("labeled", labels);
      btn.setAttribute("aria-pressed", String(labels));
      btn.textContent = "名前を" + (labels ? "かくす" : "見る");
    };
  }

  /* ==========================================================================
     Album & Lightbox Dialog
     ========================================================================== */
  function renderAlbum(initialFilter = "") {
    galleries = {};
    const filtered = works.filter(a => !initialFilter || a.people.includes(initialFilter));
    return (
      '<div class="head">' +
        "<h1>アルバム</h1>" +
        '<select aria-label="住人で絞り込む" class="select">' +
          '<option value="">みんな</option>' +
          ids.map(id => '<option value="' + id + '"' + (id === initialFilter ? " selected" : "") + ">" + people[id].name + "</option>").join("") +
        "</select>" +
      "</div>" +
      '<div id="grid">' + photos(filtered, false, "works") + "</div>"
    );
  }

  function display() {
    stopMedia();
    const v = items[view], url = v.url, single = items.length <= 1;
    light.innerHTML =
      '<div class="row">' +
        "<span>" + (view + 1) + " / " + items.length + "</span>" +
        '<a href="' + url + '"' + ext + ">" + (isVideo ? "動画" : "原画") + "をひらく ↗</a>" +
        '<button type="button" aria-label="閉じる" id="close">閉じる ×</button>' +
      "</div>" +
      (isVideo
        ? '<video controls playsinline preload="none" poster="' + asset(v.thumb) + '" src="' + url + '"></video>'
        : art(v.thumb, v.caption)) +
      '<div class="row">' +
        '<button type="button" class="arrow" aria-label="前の作品"' + (single ? " disabled" : "") + ">←</button>" +
        "<span>" + v.caption + "</span>" +
        '<button type="button" class="arrow" aria-label="次の作品"' + (single ? " disabled" : "") + ">→</button>" +
      "</div>" +
      '<div class="links">' + v.people.map(id => '<a href="' + profileHash(id) + '">' + people[id].name + "の紹介 →</a>").join("") + "</div>";

    if (!isVideo) {
      const img = light.querySelector("img"), big = new Image();
      big.onload = () => { if (light.open && light.contains(img)) img.src = url; };
      big.src = url;
    }

    light.querySelector("#close").onclick = () => light.close();
    light.querySelectorAll(".arrow").forEach((a, i) => {
      a.onclick = () => { if (!single) advance(i ? 1 : -1); };
    });
    light.querySelectorAll(".links a").forEach(a => {
      a.onclick = () => { navigatingFromLight = true; light.close(); };
    });
    if (!light.open) light.showModal();
    light.querySelector("#close").focus();
  }

  function advance(n) {
    if (items.length <= 1) return;
    view = (view + n + items.length) % items.length;
    display();
  }

  light.onclose = () => {
    stopMedia();
    light.replaceChildren();
    const target = lastFocus;
    lastFocus = null;
    if (!navigatingFromLight && target && document.contains(target)) {
      target.focus();
    }
    navigatingFromLight = false;
  };

  light.addEventListener("click", e => {
    if (e.target !== light) return;
    const r = light.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      light.close();
    }
  });

  light.onkeydown = e => {
    if (items.length > 1 && e.target.tagName !== "VIDEO" && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      advance(e.key === "ArrowLeft" ? -1 : 1);
    }
  };

  app.onclick = e => {
    const b = e.target.closest("[data-photo]");
    if (b) {
      const gKey = b.dataset.gallery || "works";
      const g = galleries[gKey];
      if (!g) return;
      items = g.list;
      isVideo = g.isVideo;
      lastFocus = b;
      view = Number(b.dataset.photo);
      display();
    }
  };

  /* ==========================================================================
     Main Router
     ========================================================================== */
  function draw(force = false) {
    let hash = location.hash || "";
    const initialResolved = resolveResident(hash);
    if (initialResolved && initialResolved.start === "story" && !canOpenStory(initialResolved.id)) {
      const nextHash = profileHash(initialResolved.id);
      history.replaceState(history.state, "", location.pathname + location.search + nextHash);
      hash = nextHash;
    }
    if (!force && hash === lastRenderedHash) return;
    lastRenderedHash = hash;

    const myToken = ++routeToken;
    ep1TransitionInFlight = false;
    teardownActiveView();

    const resolved = resolveResident(hash);
    if (resolved) {
      if (resolved.start === "story" && resolved.storyType === "episode1") {
        openJiuStoryDirect(myToken);
        return;
      }
      if (resolved.id === "jiu") {
        renderJiuProfile();
      } else if (!previewCompanionHandlers || (isPublicEdition && resolved.start !== "story")) {
        // Public profile pages keep the public-only profile layout (profileLines / memory notes).
        renderCompanionProfile(resolved.id);
      } else {
        // Companion picture books: same handler as the author-check (preview) edition.
        previewCompanionHandlers.renderResident(resolved.id, resolved.start);
        // Public profile spread inside the story page carries the "jump-works" button.
        if (isPublicEdition) bindProfileMemoryJump(app);
      }
      document.title = (app.querySelector("h1")?.textContent.trim() || people[resolved.id].name) + " ｜ ジウと仲間たち";
      window.scrollTo(0, 0);
      return;
    }

    const k = hash.slice(1);
    let out = "";
    galleries = {};

    if (k === "index" || k === "residents") {
      out =
        heading("泉の目次") +
        '<div class="links">' + menus + "</div>" +
        '<h2 class="subhead">住人の紹介</h2>' +
        indexResidentStack();
    } else if (k === "stories") {
      out = previewCompanionHandlers
        ? previewCompanionHandlers.renderStoriesPage()
        : renderPublicStoriesPage();
    } else if (k === "songs" || k === "jiu-videos") {
      out = heading("うたと動画") + photos(movies, true, "movies");
    } else if (k === "games") {
      const getGameIcon = (id) =>
        isPublicEdition && typeof window.getSpringGameIcon === "function"
          ? window.getSpringGameIcon(id)
          : "";
      out = heading("あそびば") + [
        ["kaerudama", GAME_URLS.kaerudama, "jiu_face_frogs_t.webp", "ジウちゃんのカエル玉", "カエル玉を重ねてあそぼう。"],
        ["jumper", GAME_URLS.jumper, "world_trio_jump_t.webp", "かえるジャンパー", "蓮の葉から、つぎの葉へ。"]
      ].map(([gameId, url, file, title, lead]) => {
        const iconSvg = getGameIcon(gameId);
        return '<a class="feature" href="' + url + '"' + ext + ">" +
          art(file) +
          '<div><span class="kicker">' + lead + "</span><h2>" + title + '</h2><b class="game-play-cta"><span>あそぶ　↗</span>' +
          (iconSvg ? '<span class="game-play-icon" aria-hidden="true">' + iconSvg + "</span>" : "") +
          "</b></div>" +
        "</a>";
      }).join("");
    } else if (k === "album" || k === "jiu-illust" || k === "jiu-ills") {
      out = renderAlbum(k === "album" ? "" : "jiu");
    }

    if (out) {
      app.innerHTML = pageShell(out);
      bindTopBar(app);
      const select = app.querySelector("select");
      if (select) {
        select.onchange = () => {
          app.querySelector("#grid").innerHTML = photos(
            works.filter(a => !select.value || a.people.includes(select.value)),
            false,
            "works"
          );
        };
      }
      document.title = (app.querySelector("h1")?.textContent.trim() || "雨の泉") + " ｜ ジウと仲間たち";
      window.scrollTo(0, 0);
    } else {
      renderMap();
      document.title = "雨の泉 ｜ ジウと仲間たち";
    }
  }

  window.addEventListener("hashchange", () => draw(false));
  window.addEventListener("popstate", () => draw(false));
  draw(true);
})();
