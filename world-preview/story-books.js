(() => {
  "use strict";

  /* ==========================================================================
     Per-resident rollout / rollback switch (02_INTEGRATION #1 & #8).
     Set any resident ID to false to revert that resident immediately to the
     conventional short-story view while keeping all other residents untouched.
     ========================================================================== */
  const STORY_BOOK_ENABLED = {
    amane: true,
    minawa: true,
    frosh: true,
    tsuyu: true,
    azuri: true,
    riu: true
  };

  /* Canonical beat definitions aligned with v4_spec/source/stories.json */
  const STORY_BEATS = {
    amane: [
      {
        action: "call",
        label: "泉にふれる",
        x: 66,
        y: 48,
        text: "昼間は、なんだかいつも眠そうな雨音。",
        mark: "けろ"
      },
      {
        action: "look",
        label: "あじさいをのぞく",
        x: 84,
        y: 60,
        text: "けれど、日が暮れて最初のカエルが鳴いたとき、いちばん先に顔を上げるのは、この子です。\nジウの膝を、指先でとん、とん。\n目だけで、あじさいのほうをちらり。",
        mark: ""
      },
      {
        action: "tap",
        label: "雨音に合図を返す",
        x: 23.8,
        y: 67.5,
        text: "ジウも葉っぱの間に光る目をふたつ見つけて、",
        mark: ""
      },
      {
        action: "tap",
        label: "もういちど、とん。",
        x: 23.8,
        y: 67.5,
        text: "雨音の膝に、とん、",
        mark: "とん"
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "雨音の膝に、とん、とん。",
        mark: "とん、とん。"
      }
    ],
    minawa: [
      {
        action: "catch",
        label: "しずくの下に手を出す",
        x: 50,
        y: 24,
        text: "葉っぱの先で、今にも落ちそうな雨のしずく。",
        mark: ""
      },
      {
        action: "drop",
        label: "しずくにふれる",
        x: 50,
        y: 34,
        text: "「見て」とジウが指さすと、水沫はその下に、そっと両手を差し出します。\nとなりでジウも、いつのまにか同じ格好。",
        mark: ""
      },
      {
        action: "circle",
        label: "水面をのぞく",
        x: 50,
        y: 79,
        text: "ぽとん。ふたりの手のすきまを抜けて、泉の中へ。",
        mark: "ぽとん"
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "「あ、まあるくなった」\n広がっていく輪っかを、ふたりで見送ります。",
        mark: ""
      }
    ],
    frosh: [
      {
        action: "arrive",
        label: "ジウを呼ぶ",
        x: 78,
        y: 50,
        text: "この葉っぱの上は、フロッシュのお気に入り。\n「やった、わたしが一番乗り！」\n両手を腰に当てて、今日も得意げです。",
        mark: ""
      },
      {
        action: "space",
        label: "あいたところに座る",
        x: 61,
        y: 70,
        text: "でも、ジウが来ると、ちょっとだけ端に寄ってくれます。",
        mark: ""
      },
      {
        action: "tomorrow",
        label: "次の朝をのぞく",
        x: 35,
        y: 16,
        text: "たまにジウが先に着いて、おんなじように端に寄って待っていると、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "向こうから「明日は負けないからねーっ！」",
        mark: ""
      }
    ],
    tsuyu: [
      {
        action: "rain",
        label: "葉っぱの音をきく",
        x: 52,
        y: 25,
        text: "大きな雨粒が、葉っぱをぽん、ぽん。",
        mark: ""
      },
      {
        action: "pause",
        label: "次のひとつぶを待つ",
        x: 52,
        y: 26,
        text: "梅雨は目を閉じて、その音を聞いています。\nそばにいると、ジウまでのんびりしてしまいます。",
        mark: "ぽん、ぽん。"
      },
      {
        action: "voice",
        label: "ジウと一緒に「ぽん」",
        x: 67,
        y: 50,
        text: "雨脚が弱まって、「ぽん」から次の「ぽん」までがずいぶん長くなりました。",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "待ちきれずにジウが小声で「ぽん」。\n梅雨の肩が、くすくす揺れました。",
        mark: "ぽん"
      }
    ],
    azuri: [
      {
        action: "triangle",
        label: "左の子の背中を見る",
        x: 41.5,
        y: 66,
        text: "よく似たカエルが、葉っぱの上に二匹。\n「この子、昨日もここにいたかしら？」\nアズリが首をかしげると、ジウも一緒に覗きこみます。",
        mark: ""
      },
      {
        action: "other",
        label: "もう一匹をのぞく",
        x: 58.5,
        y: 66,
        text: "背中に小さな点が三つ、三角に並んでいるのが昨日の子。\n「じゃあ、こっちは？」",
        mark: ""
      },
      {
        action: "stars",
        label: "星をつなぐ",
        x: 58.5,
        y: 66,
        text: "ふたりで点をつないでみたら、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "今度は小さなひしゃく星が見つかりました。",
        mark: ""
      }
    ],
    riu: [
      {
        action: "ready",
        label: "水たまりを見つける",
        x: 50,
        y: 79,
        text: "雨が降ってきた！　水たまりができた！\nリーウはもう、端っこに立って準備万端。",
        mark: ""
      },
      {
        action: "join",
        label: "リーウと手をつなぐ",
        x: 50,
        y: 52,
        text: "ジウが追いつくころには、次の遊びを見つけています。\n「ねえ、ジウもこっちに来て！」",
        mark: ""
      },
      {
        action: "jump",
        label: "せーの！",
        x: 50,
        y: 78,
        text: "水たまりを跳びこすつもりで走ってきたジウ。\n今度はリーウと手をつないで、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "せーので、ど真ん中へ！",
        mark: "ばしゃん！"
      }
    ]
  };

  /* Pixel-aligned patch geometry (% of 1200x800 3:2 canvas) */
  const AMANE_PATCHES = [
    { key: "amane_face_right", file: "stories/amane/amane_face_right.webp", left: 13, top: 28, width: 20, height: 21 },
    { key: "amane_face_smile", file: "stories/amane/amane_face_smile.webp", left: 13, top: 28, width: 20, height: 21 },
    { key: "jiu_face_right",   file: "stories/amane/jiu_face_right.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "jiu_face_happy",   file: "stories/amane/jiu_face_happy.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "jiu_face_smile",   file: "stories/amane/jiu_face_smile.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "amane_arm_tap",    file: "stories/amane/amane_arm_tap.webp",    left: 19, top: 53, width: 22, height: 20 },
    { key: "amane_arm_lift",   file: "stories/amane/amane_arm_lift.webp",   left: 19, top: 53, width: 22, height: 20 },
    { key: "jiu_arm_tap",      file: "stories/amane/jiu_arm_tap.webp",      left: 24, top: 47, width: 34, height: 25 },
    { key: "jiu_arm_hover",    file: "stories/amane/jiu_arm_hover.webp",    left: 24, top: 47, width: 34, height: 25 }
  ];

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function assetUrl(rel, resolver) {
    if (typeof resolver === "function") return resolver(rel);
    if (typeof images !== "undefined" && images && images[rel]) return images[rel];
    return "assets/" + rel;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function preloadOne(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(url);
      img.onerror = () => reject(new Error("Image load failed: " + url));
      img.src = url;
    });
  }

  function isEnabled(id) {
    return Boolean(STORY_BOOK_ENABLED[id] && STORY_BEATS[id]);
  }

  /* Bind tap/click cleanly without touchend+click double firing or scroll misfires */
  function bindSafeTap(el, onActivate) {
    let origin = null;
    let originScrollY = 0;
    let cancelled = false;

    const onPointerDown = e => {
      origin = [e.clientX, e.clientY];
      originScrollY = window.scrollY;
      cancelled = false;
    };
    const onPointerCancel = () => {
      origin = null;
      cancelled = true;
    };
    const onClick = e => {
      const start = origin;
      const wasCancelled = cancelled;
      origin = null;
      cancelled = false;
      if (e.detail && (
        wasCancelled ||
        (start && (
          Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10 ||
          Math.abs(window.scrollY - originScrollY) > 6
        ))
      )) {
        return;
      }
      onActivate(e);
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointercancel", onPointerCancel);
    el.addEventListener("click", onClick);

    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointercancel", onPointerCancel);
      el.removeEventListener("click", onClick);
    };
  }

  /* Run a Web Animation or settle immediately if reduced motion / unsupported */
  function runAnim(el, keyframes, options, tracker) {
    if (!el || reducedMotion.matches || typeof el.animate !== "function") {
      return Promise.resolve();
    }
    const anim = el.animate(keyframes, options);
    tracker.add(anim);
    return anim.finished.then(
      () => { tracker.delete(anim); },
      () => { tracker.delete(anim); }
    );
  }

  /* Build Amane stage markup and controller */
  function createAmaneController({ stageEl, artEl, fxEl, marksEl, resolveAsset, onNotify }) {
    const baseSrc = resolveAsset("stories/amane/base.webp");
    const fgLeafSrc = resolveAsset("stories/amane/fg_leaf.webp");

    artEl.innerHTML =
      '<img class="pb-base" src="' + baseSrc + '" alt="夕暮れの雨の泉。葉っぱの上で雨音とジウが並んで座っているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      AMANE_PATCHES.map(p =>
        '<img class="pb-patch pb-instant" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("") +
      '<div class="pb-frog-eyes" data-role="frog-eyes" aria-hidden="true">' +
        '<svg viewBox="0 0 72 24" aria-hidden="true">' +
          '<g transform="translate(17 12)">' +
            '<circle r="8.2" fill="#f3d86b" opacity="0.96"/>' +
            '<ellipse rx="4.4" ry="6.2" fill="#1d2d22"/>' +
            '<circle cx="-2.1" cy="-2.8" r="2.2" fill="#ffffff"/>' +
            '<circle cx="2.2" cy="2.1" r="0.9" fill="#fff4c4"/>' +
            '<rect class="pb-frog-lid" x="-9" y="-9" width="18" height="18" rx="4" fill="#2c3a2c"/>' +
          "</g>" +
          '<g transform="translate(55 12)">' +
            '<circle r="8.2" fill="#f3d86b" opacity="0.96"/>' +
            '<ellipse rx="4.4" ry="6.2" fill="#1d2d22"/>' +
            '<circle cx="-2.1" cy="-2.8" r="2.2" fill="#ffffff"/>' +
            '<circle cx="2.2" cy="2.1" r="0.9" fill="#fff4c4"/>' +
            '<rect class="pb-frog-lid" x="-9" y="-9" width="18" height="18" rx="4" fill="#2c3a2c"/>' +
          "</g>" +
        "</svg>" +
      "</div>" +
      '<img class="pb-leaf-fg" data-role="fg-leaf" src="' + fgLeafSrc + '" alt="" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<div class="pb-shimmer pb-water-glint" data-role="water-glint"><i></i><i></i></div>' +
      '<div class="pb-ripple-fx" data-role="water-ripple"><i></i><i></i></div>' +
      '<div class="pb-shimmer pb-knee-hint" data-role="knee-hint"><i></i></div>';

    const eggBtn = document.createElement("button");
    eggBtn.type = "button";
    eggBtn.className = "pb-egg";
    eggBtn.hidden = true;
    eggBtn.setAttribute("aria-label", "葉陰のカエルをのぞく");
    stageEl.appendChild(eggBtn);

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => {
      patchEls[el.dataset.patch] = el;
    });
    const frogEyesEl = artEl.querySelector('[data-role="frog-eyes"]');
    const frogLids = Array.from(artEl.querySelectorAll(".pb-frog-lid"));
    const waterGlintEl = fxEl.querySelector('[data-role="water-glint"]');
    const waterRippleEl = fxEl.querySelector('[data-role="water-ripple"]');
    const kneeHintEl = fxEl.querySelector('[data-role="knee-hint"]');

    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;
    let tap1InFlight = false;
    let queuedSecondTap = false;
    let eggBlinking = false;

    function clearTimersAndAnims() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
      tap1InFlight = false;
      queuedSecondTap = false;
      eggBlinking = false;
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => {
        activeTimers.delete(id);
        fn();
      }, ms);
      activeTimers.add(id);
      return id;
    }

    function setPatches(onList) {
      const set = new Set(onList);
      Object.keys(patchEls).forEach(k => {
        patchEls[k].classList.toggle("is-on", set.has(k));
      });
    }

    function wordHtml(x, y, text, cls) {
      return '<span class="pb-mark ' + cls + '" style="left:' + x + '%;top:' + y + '%">' + escapeHtml(text) + "</span>";
    }

    function blinkFrogTwice() {
      if (eggBlinking) return;
      eggBlinking = true;
      onNotify("葉陰の小さな目が、ぱちぱちと二度まばたきした。");
      if (reducedMotion.matches) {
        eggBlinking = false;
        return;
      }
      const runs = frogLids.map(lid =>
        runAnim(lid, [
          { transform: "scaleY(0)", offset: 0 },
          { transform: "scaleY(1)", offset: 0.14 },
          { transform: "scaleY(0)", offset: 0.28 },
          { transform: "scaleY(0)", offset: 0.56 },
          { transform: "scaleY(1)", offset: 0.72 },
          { transform: "scaleY(0)", offset: 0.88 },
          { transform: "scaleY(0)", offset: 1 }
        ], { duration: 760, easing: "ease-in-out" }, activeAnims)
      );
      Promise.all(runs).then(() => { eggBlinking = false; });
    }

    const unbindEgg = bindSafeTap(eggBtn, () => {
      blinkFrogTwice();
    });

    function enterBeat(beatIdx, { onComplete, onTriggerSecondTap }) {
      clearTimersAndAnims();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.leafOpen = beatIdx >= 2 ? "true" : "false";
      frogEyesEl.classList.toggle("is-on", beatIdx >= 2);
      eggBtn.hidden = beatIdx !== 4;

      waterGlintEl.classList.toggle("is-on", beatIdx === 0);
      kneeHintEl.classList.toggle("is-on", beatIdx === 2 || beatIdx === 3);
      waterRippleEl.classList.remove("is-playing");

      if (beatIdx === 0) {
        // Opening: sleepy Amane, calm Jiu, both hands resting cleanly
        setPatches([]);
        marksEl.innerHTML = wordHtml(68, 41, "けろ", "pb-mark-soft");
        return;
      }

      if (beatIdx === 1) {
        // Water ripple -> Amane raises eyes -> tap 1 -> wrist lift (~0.55s) -> tap 2 + gaze right
        marksEl.innerHTML =
          wordHtml(38, 61, "とん", "pb-mark-echo") +
          wordHtml(42.5, 57, "とん", "pb-mark-echo pb-mark-second");

        if (reducedMotion.matches) {
          setPatches(["amane_face_right", "amane_arm_tap", "jiu_face_right"]);
          return;
        }

        // Trigger twilight water ripple
        void waterRippleEl.offsetWidth;
        waterRippleEl.classList.add("is-playing");

        // Step 1a: Amane wakes up + lifts wrist slightly (0ms)
        setPatches(["amane_face_right", "amane_arm_lift"]);
        // Step 1b: First tap on Jiu's knee (140ms)
        later(140, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_tap"]);
        });
        // Step 1c: Lift wrist back up between taps (390ms)
        later(390, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_lift", "jiu_face_right"]);
        });
        // Step 1d: Second tap (~0.55s after first tap = 690ms), both glancing right
        later(690, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_tap", "jiu_face_right"]);
        });
        return;
      }

      if (beatIdx === 2) {
        // Hydrangea leaf tilts open, frog eyes appear, Amane withdraws hand back to rest (no hand overlap!)
        setPatches(["amane_face_right", "jiu_face_happy"]);
        marksEl.innerHTML = "";
        return;
      }

      if (beatIdx === 3) {
        // First reply tap by reader: Jiu taps Amane's knee ONCE, then lifts to wait patiently!
        // Never auto-advances; if a second tap arrives while tap1 is animating, buffer it ONCE.
        marksEl.innerHTML = wordHtml(25.5, 70.5, "とん", "pb-mark-soft");
        if (reducedMotion.matches) {
          setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);
          return;
        }

        tap1InFlight = true;
        queuedSecondTap = false;
        setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);

        // Animate crisp contact pulse via Web Animations API so timing is driven by animation .finished
        runAnim(patchEls.jiu_arm_tap, [
          { transform: "translateY(-1.6%)", offset: 0 },
          { transform: "translateY(0.4%)", offset: 0.42 },
          { transform: "translateY(0%)", offset: 1 }
        ], { duration: 360, easing: "ease-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          tap1InFlight = false;
          if (queuedSecondTap) {
            queuedSecondTap = false;
            onTriggerSecondTap();
          } else {
            // Lift Jiu's fingertip slightly above Amane's knee and wait patiently for reader's 2nd tap
            setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_hover"]);
          }
        });
        return;
      }

      if (beatIdx === 4) {
        // Second reply tap -> Jiu taps Amane's knee, withdraws hand cleanly, Amane smiles with just her eyes!
        marksEl.innerHTML = wordHtml(25, 70.5, "とん、とん。", "pb-mark-soft");

        if (reducedMotion.matches) {
          setPatches(["amane_face_smile", "jiu_face_smile"]);
          onComplete();
          return;
        }

        // First: Jiu touches Amane's knee for the 2nd "とん。"
        setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);
        runAnim(patchEls.jiu_arm_tap, [
          { transform: "translateY(-1.8%)", offset: 0 },
          { transform: "translateY(0.4%)", offset: 0.36 },
          { transform: "translateY(0%)", offset: 0.78 },
          { transform: "translateY(-1.2%)", offset: 1 }
        ], { duration: 420, easing: "ease-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          // Withdraw Jiu's hand cleanly back to clasped rest & reveal Amane's warm smiling eyes
          setPatches(["amane_face_smile", "jiu_face_smile"]);
          return runAnim(patchEls.amane_face_smile, [
            { opacity: 0.25 },
            { opacity: 1 }
          ], { duration: 320, easing: "ease-out" }, activeAnims);
        }).then(() => {
          if (mySeq !== seqId) return;
          // Final animation truly finished -> confirm story completion ONCE!
          onComplete();
        });
      }
    }

    return {
      baseAsset: "stories/amane/base.webp",
      preloadRest: () => {
        AMANE_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
        preloadOne(resolveAsset("stories/amane/fg_leaf.webp")).catch(() => {});
      },
      enterBeat,
      tryQueueDuringTap1() {
        if (tap1InFlight) {
          queuedSecondTap = true;
          return true;
        }
        return false;
      },
      destroy() {
        clearTimersAndAnims();
        unbindEgg();
      }
    };
  }

  /* ==========================================================================
     02. Minawa "しずくのゆくえ"
     ========================================================================== */
  const MINAWA_PATCHES = [
    { key: "minawa_hands",   file: "stories/minawa/minawa_hands.webp",   left: 14, top: 46, width: 28, height: 30 },
    { key: "jiu_hands",      file: "stories/minawa/jiu_hands.webp",      left: 58, top: 36, width: 32, height: 40 },
    { key: "lookdown_left",  file: "stories/minawa/lookdown_left.webp",  left: 15, top: 30, width: 21, height: 22 },
    { key: "lookdown_right", file: "stories/minawa/lookdown_right.webp", left: 64, top: 30, width: 21, height: 22 }
  ];

  function createMinawaController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/minawa/base.webp") + '" alt="朝の逆光の泉。垂れた葉先の下で水沫とジウが向かい合うしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      MINAWA_PATCHES.map(p =>
        '<img class="pb-patch" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("");

    fxEl.innerHTML =
      '<div class="pb-shimmer pb-drop-cue" data-role="drop-cue"><i></i></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        "<defs>" +
          '<radialGradient id="pb-minawa-drop" cx="38%" cy="32%" r="68%">' +
            '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>' +
            '<stop offset="48%" stop-color="#c4e6ec" stop-opacity="0.72"/>' +
            '<stop offset="86%" stop-color="#f7e2b6" stop-opacity="0.82"/>' +
            '<stop offset="100%" stop-color="#7fa49f" stop-opacity="0.58"/>' +
          "</radialGradient>" +
        "</defs>" +
        '<g data-role="drop-group" transform="translate(600 182)">' +
          '<path d="M0 -8 C4 2 18 22 18 36 C18 47 10 55 0 55 C-10 55 -18 47 -18 36 C-18 22 -4 2 0 -8 Z" fill="url(#pb-minawa-drop)" stroke="#62857f" stroke-width="1.4"/>' +
          '<ellipse cx="-5" cy="30" rx="4.2" ry="8.5" transform="rotate(-14 -5 30)" fill="#ffffff" opacity="0.86"/>' +
          '<circle cx="4" cy="43" r="2.2" fill="#fffdf2" opacity="0.76"/>' +
        "</g>" +
        '<g data-role="ripples-small" opacity="0">' +
          '<ellipse cx="600" cy="634" rx="46" ry="12" fill="none" stroke="#fffef4" stroke-width="2.6" opacity="0.9"/>' +
          '<ellipse cx="600" cy="634" rx="88" ry="22" fill="none" stroke="#fffef4" stroke-width="2" opacity="0.68"/>' +
        "</g>" +
        '<g data-role="ripples-wide" opacity="0">' +
          '<ellipse cx="600" cy="634" rx="92" ry="22" fill="none" stroke="#fffef6" stroke-width="2.4" opacity="0.82"/>' +
          '<ellipse cx="600" cy="634" rx="168" ry="38" fill="none" stroke="#fffef6" stroke-width="2.1" opacity="0.72"/>' +
          '<ellipse cx="600" cy="634" rx="258" ry="56" fill="none" stroke="#fffef6" stroke-width="1.8" opacity="0.58"/>' +
          '<ellipse cx="600" cy="634" rx="350" ry="74" fill="none" stroke="#fffef6" stroke-width="1.4" opacity="0.42"/>' +
        "</g>" +
      "</svg>";

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => { patchEls[el.dataset.patch] = el; });
    const dropGroup = fxEl.querySelector('[data-role="drop-group"]');
    const dropCue = fxEl.querySelector('[data-role="drop-cue"]');
    const ripplesSmall = fxEl.querySelector('[data-role="ripples-small"]');
    const ripplesWide = fxEl.querySelector('[data-role="ripples-wide"]');

    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => { activeTimers.delete(id); fn(); }, ms);
      activeTimers.add(id);
    }

    function setPatches(list) {
      const set = new Set(list);
      Object.keys(patchEls).forEach(k => patchEls[k].classList.toggle("is-on", set.has(k)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      dropCue.classList.toggle("is-on", beatIdx === 0 || beatIdx === 1);
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        setPatches([]);
        dropGroup.setAttribute("opacity", "1");
        dropGroup.style.transform = "";
        dropGroup.setAttribute("transform", "translate(600 180) scale(0.92)");
        ripplesSmall.setAttribute("opacity", "0");
        ripplesWide.setAttribute("opacity", "0");
        return;
      }

      if (beatIdx === 1) {
        // Minawa extends both hands first, Jiu mirrors half a beat (~280ms) later
        dropGroup.setAttribute("opacity", "1");
        dropGroup.setAttribute("transform", "translate(600 182) scale(1.06 1.14)");
        ripplesSmall.setAttribute("opacity", "0");
        ripplesWide.setAttribute("opacity", "0");
        if (reducedMotion.matches) {
          setPatches(["minawa_hands", "jiu_hands"]);
          return;
        }
        setPatches(["minawa_hands"]);
        later(280, () => {
          if (mySeq !== seqId) return;
          setPatches(["minawa_hands", "jiu_hands"]);
        });
        return;
      }

      if (beatIdx === 2) {
        // Droplet stretches and slips straight down x=600 through the gap between their hands into the water!
        marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:50%;top:72%">ぽとん</span>';
        ripplesWide.setAttribute("opacity", "0");
        if (reducedMotion.matches) {
          setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
          dropGroup.setAttribute("opacity", "0");
          ripplesSmall.setAttribute("opacity", "1");
          return;
        }
        setPatches(["minawa_hands", "jiu_hands"]);
        dropGroup.setAttribute("opacity", "1");
        runAnim(dropGroup, [
          { transform: "translate(600px, 182px) scale(0.95, 1.32)", opacity: 1, offset: 0 },
          { transform: "translate(600px, 240px) scale(0.86, 1.4)", opacity: 1, offset: 0.28 },
          { transform: "translate(600px, 608px) scale(0.84, 1.25)", opacity: 1, offset: 0.88 },
          { transform: "translate(600px, 634px) scale(1.15, 0.45)", opacity: 0, offset: 1 }
        ], { duration: 640, easing: "cubic-bezier(0.42, 0, 0.86, 0.65)", fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          dropGroup.setAttribute("opacity", "0");
          ripplesSmall.setAttribute("opacity", "1");
          setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
          runAnim(ripplesSmall, [
            { transform: "translate(600px, 634px) scale(0.35) translate(-600px, -634px)", opacity: 0.2 },
            { transform: "translate(600px, 634px) scale(1) translate(-600px, -634px)", opacity: 1 }
          ], { duration: 480, easing: "ease-out" }, activeAnims);
        });
        return;
      }

      if (beatIdx === 3) {
        // Ripples expand wider than their hands, rippling reflections softly, leaving calm rings at rest
        setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
        dropGroup.setAttribute("opacity", "0");
        ripplesSmall.setAttribute("opacity", "0.35");
        ripplesWide.setAttribute("opacity", "1");
        if (reducedMotion.matches) {
          onComplete();
          return;
        }
        runAnim(ripplesWide, [
          { transform: "translate(600px, 634px) scale(0.38) translate(-600px, -634px)", opacity: 0.15, offset: 0 },
          { transform: "translate(600px, 634px) scale(1.02) translate(-600px, -634px)", opacity: 0.96, offset: 0.72 },
          { transform: "translate(600px, 634px) scale(1.08) translate(-600px, -634px)", opacity: 0.82, offset: 1 }
        ], { duration: 920, easing: "cubic-bezier(0.18, 0.68, 0.34, 1)", fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        MINAWA_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     03. Frosh "いちばんいい場所"
     ========================================================================== */
  function createFroshController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/frosh/s0.webp") + '" alt="朝の泉。大きな蓮の葉の中央でフロッシュが両手を腰に当てて胸を張っているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-full-layer" data-scene="1" src="' + resolveAsset("stories/frosh/s1.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="2" src="' + resolveAsset("stories/frosh/s2.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="3" src="' + resolveAsset("stories/frosh/s3.webp") + '" alt="" decoding="async" draggable="false">' +
      '<div class="pb-turn-sheet" data-role="turn-sheet" aria-hidden="true"></div>';

    fxEl.innerHTML =
      '<div class="pb-soft-glow" data-role="cue" style="left:78%;top:50%"><i></i></div>';

    const scenes = {
      1: artEl.querySelector('[data-scene="1"]'),
      2: artEl.querySelector('[data-scene="2"]'),
      3: artEl.querySelector('[data-scene="3"]')
    };
    const turnSheet = artEl.querySelector('[data-role="turn-sheet"]');
    const cue = fxEl.querySelector('[data-role="cue"]');
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function showScene(idx) {
      Object.keys(scenes).forEach(k => scenes[k].classList.toggle("is-on", Number(k) === idx));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        showScene(0);
        cue.style.left = "78%"; cue.style.top = "50%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 1) {
        showScene(1);
        cue.style.left = "61%"; cue.style.top = "70%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 2) {
        showScene(2);
        cue.style.left = "35%"; cue.style.top = "16%";
        cue.classList.add("is-on");
        if (!reducedMotion.matches) {
          // Gentle dip as Jiu sits down on the shared lilypad
          runAnim(scenes[2], [
            { transform: "translateY(0%)" },
            { transform: "translateY(0.9%)" },
            { transform: "translateY(0%)" }
          ], { duration: 420, easing: "ease-out" }, activeAnims);
        }
        return;
      }

      if (beatIdx === 3) {
        cue.classList.remove("is-on");
        if (reducedMotion.matches) {
          showScene(3);
          onComplete();
          return;
        }
        // Page-turn wipe to next morning on the exact same V-notched lilypad!
        runAnim(turnSheet, [
          { opacity: 0.0, transform: "translateX(100%) skewX(-4deg)", offset: 0 },
          { opacity: 0.92, transform: "translateX(0%) skewX(-2deg)", offset: 0.48 },
          { opacity: 0.0, transform: "translateX(-100%) skewX(0deg)", offset: 1 }
        ], { duration: 640, easing: "cubic-bezier(0.32, 0.08, 0.24, 1)" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          showScene(3);
          onComplete();
        });
        // Switch underlying picture cleanly halfway through the page turn
        runAnim(scenes[3], [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: 0.45 },
          { opacity: 1, offset: 0.56 },
          { opacity: 1, offset: 1 }
        ], { duration: 640, fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          showScene(3);
        });
      }
    }

    return {
      preloadRest() {
        ["stories/frosh/s1.webp", "stories/frosh/s2.webp", "stories/frosh/s3.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     04. Tsuyu "ぽん、ぽん。"
     ========================================================================== */
  const TSUYU_PATCHES = [
    { key: "tsuyu_giggle", file: "stories/tsuyu/tsuyu_giggle.webp", left: 18, top: 25, width: 34, height: 55 },
    { key: "jiu_whisper",  file: "stories/tsuyu/jiu_whisper.webp",  left: 54, top: 34, width: 28, height: 30 }
  ];

  function createTsuyuController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/tsuyu/base.webp") + '" alt="大きな葉っぱの下で雨宿りする梅雨とジウ。梅雨は目を閉じて雨音を聞いているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      TSUYU_PATCHES.map(p =>
        '<img class="pb-patch" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("");

    fxEl.innerHTML =
      '<div class="pb-rain-sheen" aria-hidden="true"></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        '<g data-role="hit1" opacity="0">' +
          '<ellipse cx="620" cy="166" rx="44" ry="14" fill="none" stroke="#fffef2" stroke-width="2.5"/>' +
          '<ellipse cx="620" cy="166" rx="20" ry="7" fill="#fffdf2" opacity="0.5"/>' +
        "</g>" +
        '<g data-role="hit2" opacity="0">' +
          '<ellipse cx="520" cy="144" rx="40" ry="13" fill="none" stroke="#fffef2" stroke-width="2.3"/>' +
          '<ellipse cx="520" cy="144" rx="18" ry="6" fill="#fffdf2" opacity="0.45"/>' +
        "</g>" +
        '<g data-role="still-drop" opacity="0" transform="translate(642 232)">' +
          '<path d="M0 -6 C3 2 10 14 10 22 C10 29 5.5 34 0 34 C-5.5 34 -10 29 -10 22 C-10 14 -3 2 0 -6 Z" fill="#dff6fa" stroke="#5d8582" stroke-width="1.3" opacity="0.92"/>' +
          '<ellipse cx="-3" cy="19" rx="2.4" ry="4.8" fill="#ffffff" opacity="0.9"/>' +
        "</g>" +
      "</svg>";

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => { patchEls[el.dataset.patch] = el; });
    const hit1 = fxEl.querySelector('[data-role="hit1"]');
    const hit2 = fxEl.querySelector('[data-role="hit2"]');
    const stillDrop = fxEl.querySelector('[data-role="still-drop"]');
    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => { activeTimers.delete(id); fn(); }, ms);
      activeTimers.add(id);
    }

    function setPatches(list) {
      const set = new Set(list);
      Object.keys(patchEls).forEach(k => patchEls[k].classList.toggle("is-on", set.has(k)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.rain = beatIdx >= 2 ? "quiet" : "steady";
      hit1.setAttribute("opacity", "0");
      hit2.setAttribute("opacity", "0");
      stillDrop.setAttribute("opacity", beatIdx >= 2 ? "1" : "0");
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        setPatches([]);
        return;
      }

      if (beatIdx === 1) {
        // Two raindrops hit overhead leaf ~0.65s apart with tiny "ぽん" right at the leaf flex spots
        setPatches([]);
        if (reducedMotion.matches) {
          hit1.setAttribute("opacity", "0.85");
          hit2.setAttribute("opacity", "0.75");
          marksEl.innerHTML =
            '<span class="pb-mark" style="left:52%;top:21%">ぽん、</span>' +
            '<span class="pb-mark" style="left:44%;top:17%">ぽん。</span>';
          return;
        }
        marksEl.innerHTML =
          '<span class="pb-mark pb-mark-echo" style="left:52%;top:21%">ぽん</span>' +
          '<span class="pb-mark pb-mark-echo" style="left:44%;top:17%;animation-delay:.65s">ぽん</span>';
        runAnim(hit1, [
          { opacity: 0, transform: "translate(620px, 166px) scale(0.4) translate(-620px, -166px)" },
          { opacity: 0.95, transform: "translate(620px, 166px) scale(1) translate(-620px, -166px)", offset: 0.3 },
          { opacity: 0, transform: "translate(620px, 166px) scale(1.35) translate(-620px, -166px)" }
        ], { duration: 540, easing: "ease-out" }, activeAnims);
        later(650, () => {
          if (mySeq !== seqId) return;
          runAnim(hit2, [
            { opacity: 0, transform: "translate(520px, 144px) scale(0.4) translate(-520px, -144px)" },
            { opacity: 0.92, transform: "translate(520px, 144px) scale(1) translate(-520px, -144px)", offset: 0.3 },
            { opacity: 0, transform: "translate(520px, 144px) scale(1.35) translate(-520px, -144px)" }
          ], { duration: 540, easing: "ease-out" }, activeAnims);
        });
        return;
      }

      if (beatIdx === 2) {
        // Quiet still picture: one single crystal drop hangs on the leaf tip
        setPatches([]);
        return;
      }

      if (beatIdx === 3) {
        // Small "ぽん" comes unmistakably from Jiu's mouth (NOT the leaf!), Tsuyu's shoulders shake twice with eyes closed!
        setPatches(["jiu_whisper", "tsuyu_giggle"]);
        marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:55.8%;top:53.5%">ぽん</span>';
        if (reducedMotion.matches) {
          onComplete();
          return;
        }
        // Two gentle shoulder/ribbon chuckles on Tsuyu
        runAnim(patchEls.tsuyu_giggle, [
          { transform: "translateY(0%)", offset: 0 },
          { transform: "translateY(-1.5%)", offset: 0.18 },
          { transform: "translateY(0%)", offset: 0.36 },
          { transform: "translateY(-1.3%)", offset: 0.56 },
          { transform: "translateY(0%)", offset: 0.78 },
          { transform: "translateY(0%)", offset: 1 }
        ], { duration: 720, easing: "ease-in-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        TSUYU_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     05. Azuri "昨日のあの子"
     Exact 3 spots (triangle) on left frog + Exact 7 spots (Big Dipper) on right frog
     matching demo/book.js star topology + reflected ladle in twilight water!
     ========================================================================== */
  // Left frog back (centered around 496, 514 in 1200x800): EXACTLY 3 points forming a triangle
  const AZURI_TRI_PTS = [
    [498, 466],
    [468, 536],
    [526, 536]
  ];
  // Right frog back (centered around 704, 512 in 1200x800): EXACTLY 7 points matching demo/book.js frog()
  // demo points: [[-33,11],[-22,-1],[-11,-6],[1,-15],[25,-16],[27,4],[6,8]] -> 3 handle + 4 bowl closing to index 3!
  const AZURI_DIPPER_BASE = [[-33, 11], [-22, -1], [-11, -6], [1, -15], [25, -16], [27, 4], [6, 8]];
  const AZURI_RIGHT_PTS = AZURI_DIPPER_BASE.map(([dx, dy]) => [Math.round(704 + dx * 1.16), Math.round(516 + dy * 1.6)]);
  const AZURI_WATER_PTS = AZURI_DIPPER_BASE.map(([dx, dy]) => [Math.round(600 + dx * 3.15), Math.round(176 + dy * 2.9)]);

  function ptsAttr(pts, closeIdx) {
    const seq = closeIdx !== undefined ? [...pts, pts[closeIdx]] : pts;
    return seq.map(p => p[0] + "," + p[1]).join(" ");
  }

  function createAzuriController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/azuri/base.webp") + '" alt="青みのある薄暮。一枚の葉の上に並んだ二匹のカエルをアズリとジウが覗きこむしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-cutout" data-cut="azuri" src="' + resolveAsset("stories/azuri/azuri_fig.webp") + '" alt="" style="left:0%;top:2.5%;width:36.6667%;height:82.5%" decoding="async" draggable="false">' +
      '<img class="pb-cutout" data-cut="jiu" src="' + resolveAsset("stories/azuri/jiu_fig.webp") + '" alt="" style="left:63.3333%;top:2.5%;width:36.6667%;height:82.5%" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        "<defs>" +
          '<filter id="pb-star-glow" x="-60%" y="-60%" width="220%" height="220%">' +
            '<feGaussianBlur stdDeviation="2.6" result="b"/>' +
            '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
          "</filter>" +
        "</defs>" +
        // Left frog: 3 spots + triangle line
        '<g data-role="left-frog">' +
          '<polyline data-role="tri-line" points="' + ptsAttr(AZURI_TRI_PTS, 0) + '" fill="none" stroke="#fff6ae" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)" opacity="0"/>' +
          AZURI_TRI_PTS.map(([x, y]) =>
            '<circle class="pb-dot-left" cx="' + x + '" cy="' + y + '" r="4.6" fill="#234836" stroke="#dff0b0" stroke-width="1"/>'
          ).join("") +
        "</g>" +
        // Right frog: 7 spots + ladle line (3 handle + 4 bowl)
        '<g data-role="right-frog">' +
          '<polyline data-role="dip-line" points="' + ptsAttr(AZURI_RIGHT_PTS, 3) + '" fill="none" stroke="#fff6ae" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)" opacity="0"/>' +
          AZURI_RIGHT_PTS.map(([x, y]) =>
            '<circle class="pb-dot-right" cx="' + x + '" cy="' + y + '" r="4.2" fill="#234836" stroke="#dff0b0" stroke-width="1"/>'
          ).join("") +
        "</g>" +
        // Twilight water reflection of the exact 7-star ladle
        '<g data-role="water-stars" opacity="0">' +
          '<polyline data-role="water-line" points="' + ptsAttr(AZURI_WATER_PTS, 3) + '" fill="none" stroke="#fff5b4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)"/>' +
          AZURI_WATER_PTS.map(([x, y]) =>
            '<circle cx="' + x + '" cy="' + y + '" r="4.6" fill="#fffdf0" filter="url(#pb-star-glow)"/>'
          ).join("") +
        "</g>" +
      "</svg>";

    const triLine = fxEl.querySelector('[data-role="tri-line"]');
    const dipLine = fxEl.querySelector('[data-role="dip-line"]');
    const waterStars = fxEl.querySelector('[data-role="water-stars"]');
    const waterLine = fxEl.querySelector('[data-role="water-line"]');
    const leftDots = Array.from(fxEl.querySelectorAll(".pb-dot-left"));
    const rightDots = Array.from(fxEl.querySelectorAll(".pb-dot-right"));
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function setDotsGlow(dots, glow) {
      dots.forEach(c => {
        c.setAttribute("fill", glow ? "#fff7b2" : "#234836");
        c.setAttribute("filter", glow ? "url(#pb-star-glow)" : "");
      });
    }

    function animateLineDraw(poly, duration) {
      const len = typeof poly.getTotalLength === "function" ? Math.ceil(poly.getTotalLength()) : 320;
      poly.setAttribute("stroke-dasharray", String(len));
      poly.setAttribute("opacity", "1");
      if (reducedMotion.matches) {
        poly.setAttribute("stroke-dashoffset", "0");
        return Promise.resolve();
      }
      poly.setAttribute("stroke-dashoffset", String(len));
      return runAnim(poly, [
        { strokeDashoffset: len },
        { strokeDashoffset: 0 }
      ], { duration, easing: "ease-out", fill: "forwards" }, activeAnims).then(() => {
        poly.setAttribute("stroke-dashoffset", "0");
      });
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.tilt = beatIdx >= 2 ? "true" : "false";
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        triLine.setAttribute("opacity", "0");
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, false);
        setDotsGlow(rightDots, false);
        return;
      }

      if (beatIdx === 1) {
        // Connect the 3 triangle points on the left frog
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, false);
        animateLineDraw(triLine, 700);
        return;
      }

      if (beatIdx === 2) {
        // Azuri & Jiu tilt heads in the same direction; 7 spots on right frog stand out
        triLine.setAttribute("opacity", "1");
        triLine.setAttribute("stroke-dashoffset", "0");
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, true);
        return;
      }

      if (beatIdx === 3) {
        // Trace the 7-point Big Dipper (4 bowl + 3 handle) AND reflect the exact same stars on twilight pond water!
        triLine.setAttribute("opacity", "1");
        triLine.setAttribute("stroke-dashoffset", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, true);
        waterStars.setAttribute("opacity", "1");

        if (reducedMotion.matches) {
          dipLine.setAttribute("opacity", "1");
          dipLine.setAttribute("stroke-dashoffset", "0");
          waterLine.setAttribute("opacity", "1");
          waterLine.setAttribute("stroke-dashoffset", "0");
          onComplete();
          return;
        }

        Promise.all([
          animateLineDraw(dipLine, 920),
          animateLineDraw(waterLine, 1020),
          runAnim(waterStars, [{ opacity: 0 }, { opacity: 1 }], { duration: 860, easing: "ease-out", fill: "forwards" }, activeAnims)
        ]).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        ["stories/azuri/azuri_fig.webp", "stories/azuri/jiu_fig.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     06. Riu "よーい、どん！"
     ========================================================================== */
  function createRiuController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/riu/s0.webp") + '" alt="低い視点の大きな水たまり。端で準備万端のリーウと駆け寄るジウのしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-full-layer" data-scene="1" src="' + resolveAsset("stories/riu/s1.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="2" src="' + resolveAsset("stories/riu/s2.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="jump" src="' + resolveAsset("stories/riu/s3_jump.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="splash" src="' + resolveAsset("stories/riu/s3_splash.webp") + '" alt="" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<div class="pb-soft-glow" data-role="cue" style="left:50%;top:79%"><i></i></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        '<g data-role="splash-ripples" opacity="0">' +
          '<ellipse cx="600" cy="638" rx="185" ry="42" fill="none" stroke="#fffef6" stroke-width="3" opacity="0.86"/>' +
          '<ellipse cx="600" cy="642" rx="310" ry="64" fill="none" stroke="#fffef6" stroke-width="2.2" opacity="0.68"/>' +
          '<ellipse cx="600" cy="646" rx="430" ry="84" fill="none" stroke="#fffef6" stroke-width="1.6" opacity="0.48"/>' +
        "</g>" +
      "</svg>";

    const scenes = {
      1: artEl.querySelector('[data-scene="1"]'),
      2: artEl.querySelector('[data-scene="2"]'),
      jump: artEl.querySelector('[data-scene="jump"]'),
      splash: artEl.querySelector('[data-scene="splash"]')
    };
    const cue = fxEl.querySelector('[data-role="cue"]');
    const splashRipples = fxEl.querySelector('[data-role="splash-ripples"]');
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function showScene(key) {
      Object.keys(scenes).forEach(k => scenes[k].classList.toggle("is-on", k === String(key)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      marksEl.innerHTML = "";
      splashRipples.setAttribute("opacity", "0");

      if (beatIdx === 0) {
        showScene("");
        cue.style.left = "50%"; cue.style.top = "79%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 1) {
        showScene("1");
        cue.style.left = "50%"; cue.style.top = "52%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 2) {
        // Joined hands, knees bent together ready to jump!
        showScene("2");
        cue.style.left = "50%"; cue.style.top = "78%";
        cue.classList.add("is-on");
        if (!reducedMotion.matches) {
          runAnim(scenes[2], [
            { transform: "translateY(0%)" },
            { transform: "translateY(1.4%)" },
            { transform: "translateY(0.3%)" }
          ], { duration: 360, easing: "ease-out" }, activeAnims);
        }
        return;
      }

      if (beatIdx === 3) {
        cue.classList.remove("is-on");
        if (reducedMotion.matches) {
          showScene("splash");
          splashRipples.setAttribute("opacity", "0.85");
          marksEl.innerHTML = '<span class="pb-mark" style="left:50%;top:9.5%">ばしゃん！</span>';
          onComplete();
          return;
        }
        // Phase 1: Mid-air leap holding hands!
        showScene("jump");
        runAnim(scenes.jump, [
          { transform: "translateY(2.2%)", offset: 0 },
          { transform: "translateY(-1.8%)", offset: 0.55 },
          { transform: "translateY(0.6%)", offset: 1 }
        ], { duration: 380, easing: "cubic-bezier(0.24, 0.72, 0.36, 1)" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          // Phase 2: Splashdown right into the dead center of the puddle!
          showScene("splash");
          marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:50%;top:9.5%">ばしゃん！</span>';
          splashRipples.setAttribute("opacity", "1");
          return Promise.all([
            runAnim(scenes.splash, [
              { transform: "translateY(-1.2%) scale(1.01)" },
              { transform: "translateY(0.5%) scale(1)" },
              { transform: "translateY(0%) scale(1)" }
            ], { duration: 320, easing: "ease-out" }, activeAnims),
            runAnim(splashRipples, [
              { transform: "translate(600px, 640px) scale(0.55) translate(-600px, -640px)", opacity: 0.2 },
              { transform: "translate(600px, 640px) scale(1.06) translate(-600px, -640px)", opacity: 0.85 }
            ], { duration: 680, easing: "cubic-bezier(0.18, 0.65, 0.34, 1)", fill: "forwards" }, activeAnims)
          ]);
        }).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        ["stories/riu/s1.webp", "stories/riu/s2.webp", "stories/riu/s3_jump.webp", "stories/riu/s3_splash.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* Registry of per-story visual controllers */
  const STORY_CONTROLLERS = {
    amane: createAmaneController,
    minawa: createMinawaController,
    frosh: createFroshController,
    tsuyu: createTsuyuController,
    azuri: createAzuriController,
    riu: createRiuController
  };

  function mountStoryBook(hostEl, opts) {
    const {
      id,
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToProfile,
      onFallback
    } = opts || {};

    const beats = STORY_BEATS[id];
    const makeController = STORY_CONTROLLERS[id];
    if (!hostEl || !person || !beats || !makeController) {
      if (typeof onFallback === "function") onFallback("missing_controller");
      return null;
    }

    let destroyed = false;
    let step = 0;
    let finishedFired = false;

    hostEl.innerHTML =
      '<div class="pb-root" data-pb-story="' + id + '" style="--pb-accent-char:' + escapeHtml(person.color || "#355e52") + '">' +
        '<div class="pb-card">' +
          '<div class="pb-stage-wrap">' +
            '<div class="pb-stage" data-pb="stage" data-story="' + id + '" data-beat="0">' +
              '<div class="pb-art" data-pb="art" aria-hidden="true"></div>' +
              '<div class="pb-fx" data-pb="fx" aria-hidden="true"></div>' +
              '<div class="pb-marks" data-pb="marks" aria-hidden="true"></div>' +
              '<button type="button" class="pb-hot" data-pb="hot" aria-label="絵にふれて進む"></button>' +
            "</div>" +
          "</div>" +
          '<section class="pb-panel" aria-label="' + escapeHtml(person.name) + 'のお話">' +
            '<div class="pb-meta">' +
              "<span>" + escapeHtml(person.name + (person.reading ? "　" + person.reading : "")) + "</span>" +
              '<span data-pb="step-note">' + escapeHtml(person.motif && person.motif !== "—" ? person.motif : "") + "</span>" +
            "</div>" +
            '<h1 class="pb-title">' + escapeHtml(person.title) + "</h1>" +
            '<p class="pb-passage" data-pb="passage" aria-live="polite" aria-atomic="true"></p>' +
            '<div class="pb-controls">' +
              '<button type="button" class="pb-advance" data-pb="advance"></button>' +
              '<button type="button" class="pb-reset" data-pb="reset" aria-label="このお話をはじめから読む">↺　はじめから</button>' +
            "</div>" +
            '<span class="pb-sr" data-pb="status" role="status" aria-live="polite"></span>' +
          "</section>" +
        "</div>" +
      "</div>";

    const q = name => hostEl.querySelector('[data-pb="' + name + '"]');
    const stageEl = q("stage");
    const artEl = q("art");
    const fxEl = q("fx");
    const marksEl = q("marks");
    const hotBtn = q("hot");
    const passageEl = q("passage");
    const advanceBtn = q("advance");
    const resetBtn = q("reset");
    const statusEl = q("status");

    const controller = makeController({
      stageEl,
      artEl,
      fxEl,
      marksEl,
      resolveAsset,
      onNotify(msg) {
        if (!destroyed && statusEl) statusEl.textContent = msg;
      }
    });

    // Attach image error fallback on the primary base illustration
    const baseImg = artEl.querySelector(".pb-base");
    const onBaseError = () => {
      if (destroyed) return;
      if (typeof onFallback === "function") onFallback("image_error");
    };
    if (baseImg) {
      baseImg.addEventListener("error", onBaseError, { once: true });
      if (baseImg.complete && baseImg.naturalWidth === 0) {
        // Already failed synchronously
        onBaseError();
        return null;
      }
      baseImg.addEventListener("load", () => {
        if (!destroyed && typeof controller.preloadRest === "function") {
          controller.preloadRest();
        }
      }, { once: true });
      if (baseImg.complete && baseImg.naturalWidth > 0 && typeof controller.preloadRest === "function") {
        controller.preloadRest();
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired) return;
      finishedFired = true;
      stageEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function paintBeat() {
      if (destroyed) return;
      const b = beats[step];
      const isEnd = b.action === "end";

      passageEl.textContent = b.text;
      hotBtn.hidden = isEnd;
      if (!isEnd) {
        hotBtn.style.left = b.x + "%";
        hotBtn.style.top = b.y + "%";
        hotBtn.setAttribute("aria-label", b.label || "絵にふれて進む");
      }

      advanceBtn.textContent = isEnd ? person.name + "のこと　↓" : b.label;
      stageEl.dataset.finished = finishedFired ? "true" : "false";

      controller.enterBeat(step, {
        onComplete: confirmFinishedOnce,
        onTriggerSecondTap() {
          if (destroyed) return;
          if (step === 3 && beats[4]) {
            step = 4;
            paintBeat();
          }
        }
      });
    }

    function advance() {
      if (destroyed) return;
      const b = beats[step];
      if (b.action === "end") {
        if (typeof onScrollToProfile === "function") onScrollToProfile();
        return;
      }
      // If Amane's tap 1 is still animating, buffer a single second tap instead of skipping or double-counting
      if (step === 3 && typeof controller.tryQueueDuringTap1 === "function" && controller.tryQueueDuringTap1()) {
        return;
      }
      if (step < beats.length - 1) {
        step++;
        paintBeat();
      }
    }

    function reset() {
      if (destroyed) return;
      step = 0;
      finishedFired = false;
      stageEl.dataset.finished = "false";
      if (statusEl) statusEl.textContent = "";
      if (typeof onReset === "function") onReset(id);
      paintBeat();
    }

    const unbindHot = bindSafeTap(hotBtn, () => advance());
    const onAdvanceClick = () => advance();
    const onResetClick = () => reset();

    advanceBtn.addEventListener("click", onAdvanceClick);
    resetBtn.addEventListener("click", onResetClick);

    paintBeat();

    return {
      getState: () => ({ id, step, total: beats.length, finishedFired }),
      advance,
      reset,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        unbindHot();
        advanceBtn.removeEventListener("click", onAdvanceClick);
        resetBtn.removeEventListener("click", onResetClick);
        if (baseImg) baseImg.removeEventListener("error", onBaseError);
        if (controller && typeof controller.destroy === "function") {
          controller.destroy();
        }
      }
    };
  }

  window.__storyBooks = {
    enabled: STORY_BOOK_ENABLED,
    beats: STORY_BEATS,
    controllers: STORY_CONTROLLERS,
    isEnabled,
    mount: mountStoryBook
  };
})();
