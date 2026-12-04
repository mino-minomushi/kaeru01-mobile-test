(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 背景ジウ描画（v3.4 Phase 3：8スロット表情差分＋bgCanvas内140msクロスフェード＋単一ピボット全体変換）＆玉かご描画
   * - 原画上への顔パーツ重ね描き・通常時白ベールを禁止し、単一ピボット全体変換と外側記号のみを維持
   * - 表情差分は defaultSlot(smile: assets/jiu.jpg) を即時ロードし、残りを優先順で非同期プリロード（decode()ガード付き）
   * - 未ロード／エラー時は defaultSlot へ即フォールバック。非アクティブ差分の onload では bgDirty を立てない
   * - クロスフェードは既存30fps再生成枠（33ms間隔）に相乗りし、前画像を alpha=1、新画像を alpha=ease(t) で上描きして不透明度100%を維持
   */
  var manifest = Kaeru.JIU_PORTRAIT_MANIFEST || {
    defaultSlot: "smile",
    preloadOrder: [],
    slots: { smile: { src: "assets/jiu.jpg", preload: "immediate" } },
    expressionToSlot: {}
  };
  var defaultSlot = manifest.defaultSlot || "smile";
  var slotDefs = manifest.slots || { smile: { src: "assets/jiu.jpg", preload: "immediate" } };
  var expressionToSlot = manifest.expressionToSlot || {};

  var portraitEntries = {};
  var bgPreloadStarted = false;
  var jiuReady = false;

  var activePortraitSlot = null;
  var activePortraitImg = null;
  var crossfade = {
    active: false,
    fromSlot: null,
    fromImg: null,
    toSlot: null,
    toImg: null,
    startMs: 0,
    alpha: 1
  };

  var bgCanvas = null;
  var bgCtx = null;
  var bgDirty = true;
  var lastBgRenderMs = -9999;
  var lastBgKey = "";
  var bgRenderCount = 0;

  var perfStats = {
    bgRegenerations: 0,
    bgRegenMs: 0,
    bgComposites: 0,
    bgCompositeMs: 0,
    reset: function () {
      this.bgRegenerations = 0;
      this.bgRegenMs = 0;
      this.bgComposites = 0;
      this.bgCompositeMs = 0;
    }
  };

  var lastRenderMetrics = {
    singlePivot: true,
    faceOverlayCount: 0,
    normalWhiteVeilAlpha: 0,
    rimGlowMode: "none",
    pivotX: 0,
    pivotY: 0,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    clipBottomY: 0,
    expression: "calm",
    motionTag: null,
    burstRotation: false,
    squash: 0,
    tier: 0,
    sustainedMotion: "idle_watch",
    pinchLean: 0,
    peekRainBtn: false,
    portraitSlot: defaultSlot,
    portraitRequestedSlot: "calm",
    portraitFallback: false,
    crossfadeActive: false,
    crossfadeFrom: null,
    crossfadeAlpha: 1,
    faceContourRect: { left: 0, right: 0, top: 0, bottom: 0 },
    symbolPositions: []
  };

  function markBgDirty() {
    bgDirty = true;
  }

  function clearCrossfade() {
    crossfade.active = false;
    crossfade.fromSlot = null;
    crossfade.fromImg = null;
    crossfade.toSlot = null;
    crossfade.toImg = null;
    crossfade.startMs = 0;
    crossfade.alpha = 1;
  }

  function smoothstep(t) {
    var c = t <= 0 ? 0 : t >= 1 ? 1 : t;
    return c * c * (3 - 2 * c);
  }

  function getCrossfadeDurationMs() {
    var cfg = Kaeru.JIU_PRESENTATION || {};
    var v = cfg.PORTRAIT_CROSSFADE_MS;
    return typeof v === "number" && isFinite(v) && v >= 0 ? v : 140;
  }

  function resolveRequestedSlot(exprOrSlot) {
    if (typeof exprOrSlot === "string") {
      if (expressionToSlot[exprOrSlot] && slotDefs[expressionToSlot[exprOrSlot]]) {
        return expressionToSlot[exprOrSlot];
      }
      if (slotDefs[exprOrSlot]) {
        return exprOrSlot;
      }
    }
    return defaultSlot;
  }

  function resolveDrawableSlot(exprOrSlot) {
    var requestedSlot = resolveRequestedSlot(exprOrSlot);
    var reqEntry = portraitEntries[requestedSlot];
    if (reqEntry && reqEntry.ready && reqEntry.img) {
      return {
        requestedSlot: requestedSlot,
        slot: requestedSlot,
        img: reqEntry.img,
        fallback: false,
        ready: true
      };
    }
    var defEntry = portraitEntries[defaultSlot];
    if (defEntry && defEntry.ready && defEntry.img) {
      return {
        requestedSlot: requestedSlot,
        slot: defaultSlot,
        img: defEntry.img,
        fallback: requestedSlot !== defaultSlot,
        ready: true
      };
    }
    return {
      requestedSlot: requestedSlot,
      slot: defaultSlot,
      img: defEntry ? defEntry.img : null,
      fallback: requestedSlot !== defaultSlot,
      ready: false
    };
  }

  function stepCrossfade(resolved, ms) {
    if (!resolved || !resolved.ready || !resolved.img) {
      clearCrossfade();
      return;
    }

    var dur = getCrossfadeDurationMs();
    var safeMs = typeof ms === "number" && isFinite(ms) ? ms : 0;

    if (resolved.fallback) {
      activePortraitSlot = resolved.slot;
      activePortraitImg = resolved.img;
      clearCrossfade();
      return;
    }

    if (activePortraitSlot === null || !activePortraitImg) {
      activePortraitSlot = resolved.slot;
      activePortraitImg = resolved.img;
      clearCrossfade();
      return;
    }

    if (crossfade.active && safeMs < crossfade.startMs) {
      activePortraitSlot = resolved.slot;
      activePortraitImg = resolved.img;
      clearCrossfade();
      return;
    }

    if (resolved.slot !== activePortraitSlot) {
      var fromSlot = activePortraitSlot;
      var fromImg = activePortraitImg;

      if (crossfade.active && crossfade.fromImg && crossfade.toImg) {
        var prevT = dur <= 0
          ? 1
          : Math.max(0, Math.min(1, (safeMs - crossfade.startMs) / dur));
        var prevEase = smoothstep(prevT);
        if (prevEase >= 0.5) {
          fromSlot = crossfade.toSlot;
          fromImg = crossfade.toImg;
        } else {
          fromSlot = crossfade.fromSlot;
          fromImg = crossfade.fromImg;
        }
      }

      activePortraitSlot = resolved.slot;
      activePortraitImg = resolved.img;

      if (dur > 0 && fromSlot && fromSlot !== resolved.slot && fromImg && fromImg !== resolved.img) {
        crossfade.active = true;
        crossfade.fromSlot = fromSlot;
        crossfade.fromImg = fromImg;
        crossfade.toSlot = resolved.slot;
        crossfade.toImg = resolved.img;
        crossfade.startMs = safeMs;
        crossfade.alpha = 0;
      } else {
        clearCrossfade();
      }
      return;
    }

    activePortraitImg = resolved.img;
    if (crossfade.active) {
      if (dur <= 0) {
        clearCrossfade();
      } else {
        var elapsed = safeMs - crossfade.startMs;
        if (elapsed >= dur) {
          clearCrossfade();
        } else {
          crossfade.alpha = smoothstep(Math.max(0, Math.min(1, elapsed / dur)));
        }
      }
    }
  }

  function initPortraitEntries() {
    var keys = Object.keys(slotDefs);
    for (var i = 0; i < keys.length; i++) {
      var slotId = keys[i];
      var def = slotDefs[slotId] || {};
      portraitEntries[slotId] = {
        slot: slotId,
        src: def.src || "assets/jiu.jpg",
        preload: def.preload || "normal",
        img: null,
        status: "idle",
        ready: false
      };
    }
    if (!portraitEntries[defaultSlot]) {
      portraitEntries[defaultSlot] = {
        slot: defaultSlot,
        src: "assets/jiu.jpg",
        preload: "immediate",
        img: null,
        status: "idle",
        ready: false
      };
    }
  }

  function startBackgroundPreload() {
    if (bgPreloadStarted) return;
    bgPreloadStarted = true;
    var ordered = [];
    var seen = {};
    seen[defaultSlot] = true;
    if (Array.isArray(manifest.preloadOrder)) {
      for (var i = 0; i < manifest.preloadOrder.length; i++) {
        var s = manifest.preloadOrder[i];
        if (portraitEntries[s] && !seen[s]) {
          ordered.push(s);
          seen[s] = true;
        }
      }
    }
    var allKeys = Object.keys(portraitEntries);
    for (var j = 0; j < allKeys.length; j++) {
      var k = allKeys[j];
      if (!seen[k]) {
        ordered.push(k);
        seen[k] = true;
      }
    }
    for (var m = 0; m < ordered.length; m++) {
      loadSlot(ordered[m]);
    }
  }

  function loadSlot(slotId) {
    var entry = portraitEntries[slotId];
    if (!entry || entry.status !== "idle") return;
    entry.status = "loading";

    var img = new Image();
    img.decoding = "async";
    entry.img = img;

    function markReady() {
      if (entry.status === "ready") return;
      entry.status = "ready";
      entry.ready = true;
      if (slotId === defaultSlot) {
        jiuReady = true;
        markBgDirty();
      } else {
        // 規律C：非アクティブ差分の onload では bgDirty を立てない
        var curPose = Kaeru.JiuAnim && Kaeru.JiuAnim.getPose ? Kaeru.JiuAnim.getPose() : null;
        var wantedSlot = curPose ? resolveRequestedSlot(curPose.expression) : null;
        if (wantedSlot === slotId) {
          markBgDirty();
        }
      }
    }

    function markError() {
      if (entry.status === "error") return;
      entry.status = "error";
      entry.ready = false;
    }

    img.onload = function () {
      var deferred = false;
      if (typeof img.decode === "function") {
        try {
          var dec = img.decode();
          if (dec && typeof dec.then === "function") {
            deferred = true;
            dec.then(
              function () { markReady(); },
              function () {
                if ((img.width && img.width > 0) || (img.naturalWidth && img.naturalWidth > 0)) {
                  markReady();
                } else {
                  markError();
                }
              }
            );
          }
        } catch (e) {
          deferred = true;
          if ((img.width && img.width > 0) || (img.naturalWidth && img.naturalWidth > 0)) {
            markReady();
          } else {
            markError();
          }
        }
      }
      if (!deferred) {
        markReady();
      }
      if (slotId === defaultSlot) {
        startBackgroundPreload();
      }
    };

    img.onerror = function () {
      markError();
      if (slotId === defaultSlot) {
        startBackgroundPreload();
      }
    };

    img.src = entry.src;
  }

  initPortraitEntries();
  loadSlot(defaultSlot);

  function getLayoutParams(W, H) {
    var defEntry = portraitEntries[defaultSlot];
    var refImg = defEntry && defEntry.ready && defEntry.img && defEntry.img.width > 0 ? defEntry.img : null;
    var aspect = refImg ? refImg.height / refImg.width : 1200 / 960;
    var jiuScale = H < 600 ? 0.76 : 0.90;
    var baseTop = -16;
    var drawW = W * jiuScale;
    var drawH = drawW * aspect;
    return {
      jiuScale: jiuScale,
      baseTop: baseTop,
      drawW: drawW,
      drawH: drawH
    };
  }

  function getFaceBounds(W, H) {
    var p = getLayoutParams(W, H);
    return {
      eyeTopY: p.baseTop + p.drawH * 0.22,
      eyeCenterY: p.baseTop + p.drawH * 0.295,
      mouthBottomY: p.baseTop + p.drawH * 0.4192,
      chinBottomY: p.baseTop + p.drawH * 0.44,
      faceHalfW: p.drawW * 0.26,
      drawW: p.drawW,
      drawH: p.drawH,
      baseTop: p.baseTop
    };
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * 顔の輪郭の十分外側に出す記号演出のみを描画（顔パーツ重ね描きは一切行わない）
   */
  function drawOuterSymbols(bctx, W, H, layout, pose, nowSec, displayBowl, faceContourRect) {
    var symbols = [];
    var cx = W * 0.5;
    var eyeY = layout.baseTop + layout.drawH * 0.295;
    var clipBottomY = displayBowl.y0 - 2;
    // 顔輪郭（cx ± drawW*0.26）より十分外側の左右マージン
    var outerHalfX = Math.max(layout.drawW * 0.38, (faceContourRect.right - cx) + 28);
    var leftX = Math.max(18, cx - outerHalfX);
    var rightX = Math.min(W - 18, cx + outerHalfX);
    var safeTopY = Math.max(54, eyeY - 20);
    var safeMidY = Math.min(clipBottomY - 14, Math.max(safeTopY + 8, eyeY));

    function recordSym(kind, x, y) {
      symbols.push({ kind: kind, x: x, y: y });
    }

    bctx.save();
    bctx.beginPath();
    bctx.rect(0, 0, W, clipBottomY);
    bctx.clip();

    if (pose.expression === "worry" || pose.expression === "fluster") {
      var isFluster = pose.expression === "fluster";
      var dropBob = Math.sin(nowSec * (isFluster ? 14 : 6)) * 2.2;
      bctx.fillStyle = "rgba(132, 206, 245, 0.90)";
      bctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      bctx.lineWidth = 1.4;
      var sx = rightX;
      var sy = Math.min(clipBottomY - 14, safeTopY + 8 + dropBob);
      bctx.beginPath();
      bctx.moveTo(sx, sy - 7);
      bctx.quadraticCurveTo(sx + 6, sy + 2, sx, sy + 6);
      bctx.quadraticCurveTo(sx - 6, sy + 2, sx, sy - 7);
      bctx.fill();
      bctx.stroke();
      recordSym("sweat", sx, sy);

      if (isFluster) {
        var sx2 = leftX;
        var sy2 = Math.min(clipBottomY - 14, safeTopY + 12 - dropBob);
        bctx.beginPath();
        bctx.moveTo(sx2, sy2 - 5);
        bctx.quadraticCurveTo(sx2 + 4.5, sy2 + 1.5, sx2, sy2 + 4.5);
        bctx.quadraticCurveTo(sx2 - 4.5, sy2 + 1.5, sx2, sy2 - 5);
        bctx.fill();
        bctx.stroke();
        recordSym("sweat", sx2, sy2);
      }

      if (pose.peekRainBtn) {
        var hintX = Math.min(W - 26, rightX - 4);
        var hintY = Math.min(clipBottomY - 8, safeMidY + 14);
        bctx.fillStyle = "rgba(75, 160, 238, 0.88)";
        bctx.font = "bold 11px sans-serif";
        bctx.fillText("💧↘", hintX, hintY);
        recordSym("rain_hint", hintX, hintY);
      }
    } else if (pose.expression === "relief") {
      bctx.fillStyle = "rgba(255, 255, 255, 0.90)";
      bctx.strokeStyle = "rgba(120, 188, 178, 0.85)";
      bctx.lineWidth = 1.6;
      var rx = rightX;
      var ry = safeMidY - Math.sin(nowSec * 4) * 2;
      bctx.beginPath();
      bctx.arc(rx, ry, 4.8, 0, Math.PI * 2);
      bctx.arc(Math.min(W - 10, rx + 7), ry - 4, 3.2, 0, Math.PI * 2);
      bctx.fill();
      bctx.stroke();
      recordSym("relief_puff", rx, ry);
    } else if (pose.expression === "sigh") {
      var sp = pose.sighProgress;
      var alpha = Math.sin(sp * Math.PI) * 0.85;
      var sighX = Math.min(W - 38, rightX - 10 + sp * 6);
      var sighY = safeMidY - sp * 10;
      bctx.fillStyle = "rgba(255, 255, 255, " + alpha + ")";
      bctx.font = "bold 12px sans-serif";
      bctx.fillText("ふぅ〜", sighX, sighY);
      recordSym("sigh", sighX, sighY);
    } else if (pose.expression === "smile") {
      bctx.fillStyle = "rgba(255, 224, 118, 0.78)";
      var sr1 = 2.6 + Math.sin(nowSec * 5.2) * 1.1;
      bctx.beginPath();
      bctx.arc(leftX, safeTopY + 8, Math.max(1.4, sr1), 0, Math.PI * 2);
      bctx.arc(rightX, safeTopY + 10, Math.max(1.4, sr1), 0, Math.PI * 2);
      bctx.fill();
      recordSym("sparkle", leftX, safeTopY + 8);
      recordSym("sparkle", rightX, safeTopY + 10);
    } else if (pose.expression === "groove") {
      var groovePulse = typeof pose.beatPulse === "number" ? pose.beatPulse : Math.sin(pose.beatPhase * Math.PI);
      var grooveLift = groovePulse * 5;
      var gx = rightX;
      var gy = Math.max(46, safeTopY + 6 - grooveLift);
      bctx.fillStyle = "rgba(72, 166, 146, 0.90)";
      bctx.font = "bold 14px sans-serif";
      bctx.fillText("♪", gx, gy);
      recordSym("note", gx, gy);
    } else if (pose.expression === "excited") {
      var hopPulse = typeof pose.beatPulse === "number" ? pose.beatPulse : Math.sin(pose.beatPhase * Math.PI);
      var hopLift = hopPulse * 7;
      bctx.fillStyle = "rgba(255, 212, 86, 0.88)";
      var p1x = leftX;
      var p1y = safeTopY + 6 - hopLift * 0.4;
      var p2x = rightX;
      var p2y = safeTopY + 10 - hopLift * 0.4;
      bctx.beginPath();
      bctx.arc(p1x, p1y, 3.0, 0, Math.PI * 2);
      bctx.arc(p2x, p2y, 3.0, 0, Math.PI * 2);
      bctx.fill();
      recordSym("sparkle", p1x, p1y);
      recordSym("sparkle", p2x, p2y);

      bctx.fillStyle = "rgba(62, 162, 140, 0.94)";
      bctx.font = "bold 14px sans-serif";
      var n1x = rightX - 2;
      var n1y = Math.max(46, safeMidY - 8 - hopLift * 0.7);
      var n2x = leftX - 4;
      var n2y = Math.max(46, safeMidY - 4 - hopLift * 0.5);
      bctx.fillText("♪", n1x, n1y);
      bctx.fillText("♫", n2x, n2y);
      recordSym("note", n1x, n1y);
      recordSym("note", n2x, n2y);
    } else if (pose.expression === "rain") {
      // 慈雨（発動中 2.2s）：両外側にゆったり揺れる水滴記号（新規追加）
      var rainBob = Math.sin(nowSec * 4.2) * 3.2;
      bctx.fillStyle = "rgba(86, 178, 244, 0.92)";
      bctx.font = "bold 13px sans-serif";
      var rLx = Math.max(14, leftX - 4);
      var rRx = Math.min(W - 22, rightX - 4);
      var rLy = Math.max(48, safeTopY + 8 + rainBob);
      var rRy = Math.max(48, safeTopY + 12 - rainBob);
      bctx.fillText("💧", rLx, rLy);
      bctx.fillText("💧", rRx, rRy);
      recordSym("rain_drop", rLx, rLy);
      recordSym("rain_drop", rRx, rRy);

      // 外側の小さな水滴粒
      bctx.fillStyle = "rgba(148, 220, 255, 0.85)";
      var dLy = Math.min(clipBottomY - 10, safeMidY + 8 - rainBob * 0.7);
      var dRy = Math.min(clipBottomY - 10, safeMidY + 6 + rainBob * 0.7);
      bctx.beginPath();
      bctx.arc(leftX + 2, dLy, 2.8, 0, Math.PI * 2);
      bctx.arc(rightX - 2, dRy, 2.8, 0, Math.PI * 2);
      bctx.fill();
      recordSym("rain_drop", leftX + 2, dLy);
      recordSym("rain_drop", rightX - 2, dRy);
    } else if (pose.expression === "amazed") {
      // びっくり喜び（飛び級・初誕生・大合唱冒頭・苔玉開花）：外側に二重星✦✦＋上向き光粒
      var amProg = pose.eventProgress || 0;
      var amLift = Math.sin(Math.min(1, amProg) * Math.PI) * 8;
      bctx.fillStyle = "rgba(255, 214, 72, 0.94)";
      bctx.font = "bold 13px sans-serif";
      var aLx = Math.max(14, leftX - 6);
      var aRx = Math.min(W - 26, rightX - 6);
      var aY = Math.max(48, safeTopY + 8 - amLift * 0.6);
      bctx.fillText("✦✦", aLx, aY);
      bctx.fillText("✦✦", aRx, aY + 2);
      recordSym("amazed_star", aLx, aY);
      recordSym("amazed_star", aRx, aY + 2);

      // 上向き光粒（苔玉開花時は若草色の光粒も添える）
      var sparkCol = pose.activeEventKind === "moss_bloom" ? "rgba(138, 216, 108, 0.92)" : "rgba(255, 236, 138, 0.90)";
      var sparkKind = pose.activeEventKind === "moss_bloom" ? "moss_bloom_spark" : "amazed_spark";
      bctx.fillStyle = sparkCol;
      var spLy = Math.max(46, safeMidY - amProg * 14);
      var spRy = Math.max(46, safeMidY + 4 - amProg * 14);
      bctx.beginPath();
      bctx.arc(leftX, spLy, 3.0, 0, Math.PI * 2);
      bctx.arc(rightX, spRy, 3.0, 0, Math.PI * 2);
      bctx.fill();
      recordSym(sparkKind, leftX, spLy);
      recordSym(sparkKind, rightX, spRy);
    } else if (pose.expression === "cheer") {
      // 全力エール（旅立ち・ライフ回復・慈雨チャージ完了・リザルト好記録）：上昇光粒＋祝福キラ
      var chProg = pose.eventProgress || 0;
      var chRise = (chProg % 1) * 14;
      bctx.fillStyle = "rgba(255, 224, 114, 0.92)";
      var chL1y = Math.max(46, safeMidY + 6 - chRise);
      var chR1y = Math.max(46, safeMidY + 8 - chRise);
      bctx.beginPath();
      bctx.arc(leftX, chL1y, 3.1, 0, Math.PI * 2);
      bctx.arc(rightX, chR1y, 3.1, 0, Math.PI * 2);
      bctx.fill();
      recordSym("cheer_light", leftX, chL1y);
      recordSym("cheer_light", rightX, chR1y);

      bctx.fillStyle = "rgba(255, 168, 196, 0.90)";
      bctx.font = "bold 12px sans-serif";
      var chL2x = Math.max(14, leftX - 4);
      var chR2x = Math.min(W - 22, rightX - 4);
      var chTopY = Math.max(46, safeTopY + 8 - Math.sin(nowSec * 5.0) * 3.0);
      bctx.fillText("✦", chL2x, chTopY);
      bctx.fillText("✦", chR2x, chTopY + 2);
      recordSym("cheer_spark", chL2x, chTopY);
      recordSym("cheer_spark", chR2x, chTopY + 2);

      // ライフ回復時：蓮の葉と同じ薄桃のつぼみ光を外側に2粒
      if (pose.activeEventKind === "life_recover") {
        bctx.fillStyle = "rgba(247, 168, 192, 0.94)";
        bctx.strokeStyle = "rgba(255, 245, 248, 0.92)";
        bctx.lineWidth = 1.2;
        var budLy = Math.min(clipBottomY - 12, safeMidY + 12 - chRise * 0.4);
        var budRy = Math.min(clipBottomY - 12, safeMidY + 10 - chRise * 0.4);
        bctx.beginPath();
        bctx.arc(leftX + 2, budLy, 4.0, 0, Math.PI * 2);
        bctx.arc(rightX - 2, budRy, 4.0, 0, Math.PI * 2);
        bctx.fill();
        bctx.stroke();
        recordSym("lotus_bud_glow", leftX + 2, budLy);
        recordSym("lotus_bud_glow", rightX - 2, budRy);
      } else if (pose.activeEventKind === "rain_ready") {
        bctx.fillStyle = "rgba(86, 178, 244, 0.92)";
        bctx.font = "bold 12px sans-serif";
        var rrY = Math.min(clipBottomY - 10, safeMidY + 10);
        bctx.fillText("💧", rightX - 4, rrY);
        recordSym("rain_ready_drop", rightX - 4, rrY);
      }
    } else if (pose.expression === "encore") {
      var encPulse = typeof pose.beatPulse === "number" ? pose.beatPulse : Math.sin(pose.beatPhase * Math.PI);
      var encLift = encPulse * 6;
      bctx.fillStyle = "rgba(255, 234, 128, 0.94)";
      var encPts = [
        [leftX, safeTopY + 6 - encLift * 0.3],
        [leftX + 8, safeMidY + 4 - encLift * 0.25],
        [rightX, safeTopY + 8 - encLift * 0.3],
        [rightX - 8, safeMidY + 4 - encLift * 0.25]
      ];
      for (var ai = 0; ai < encPts.length; ai++) {
        bctx.beginPath();
        bctx.arc(encPts[ai][0], encPts[ai][1], 2.8 + (ai % 2) * 0.9, 0, Math.PI * 2);
        bctx.fill();
        recordSym("encore_star", encPts[ai][0], encPts[ai][1]);
      }
      bctx.font = "bold 15px sans-serif";
      bctx.fillText("♪", rightX - 4, Math.max(46, safeTopY + 18 - encLift));
      bctx.fillText("♫", leftX - 4, Math.max(46, safeTopY + 20 - encLift));
      recordSym("note", rightX - 4, Math.max(46, safeTopY + 18 - encLift));
      recordSym("note", leftX - 4, Math.max(46, safeTopY + 20 - encLift));
    }

    // 節目お祝い・カーテンコールも顔輪郭の外側の記号演出（キラキラ・音符）のみで表現
    if (pose.celebrateAction) {
      if (pose.celebrateTier > 0 && Kaeru.JiuAnim && Kaeru.JiuAnim.markTierCelebrationDrawn) {
        Kaeru.JiuAnim.markTierCelebrationDrawn(pose.celebrateTier);
      }
      var cp = pose.celebrateProgress;
      var envAlpha = Math.sin(Math.min(1, cp) * Math.PI);
      var lift = Math.sin(cp * Math.PI) * 10;
      bctx.fillStyle = "rgba(255, 224, 110, " + (0.92 * envAlpha) + ")";
      bctx.font = "bold 14px sans-serif";
      var cLx = leftX;
      var cRx = rightX - 6;
      var cY = Math.max(48, safeMidY - lift);
      bctx.fillText("✦", cLx, cY);
      bctx.fillText("✦", cRx, cY);
      recordSym("celebrate_star", cLx, cY);
      recordSym("celebrate_star", cRx, cY);
    }

    // 通り雨予告・発動中：顔輪郭の外側に夕立の雲・斜め雨線記号を描画
    if (pose.squallWarning) {
      var sqBob = Math.sin(nowSec * 5.4) * 2.0;
      bctx.fillStyle = "rgba(116, 168, 224, 0.88)";
      bctx.font = "bold 12px sans-serif";
      var qx = leftX;
      var qy = Math.max(46, safeTopY + 4 + sqBob);
      bctx.fillText("☁", qx - 4, qy);
      recordSym("squall_cloud", qx, qy);
    }

    // 通り雨発動（squall_bracing）：両外側に斜め雨線記号
    if (pose.motionTag === "squall_bracing") {
      bctx.strokeStyle = "rgba(104, 162, 224, 0.82)";
      bctx.lineWidth = 1.6;
      var streakShift = (nowSec * 42) % 10;
      var stPts = [
        [leftX - 2, safeTopY + 12 + streakShift],
        [leftX + 4, safeMidY + 2 + streakShift * 0.7],
        [rightX + 2, safeTopY + 14 + streakShift],
        [rightX - 4, safeMidY + 4 + streakShift * 0.7]
      ];
      for (var si = 0; si < stPts.length; si++) {
        var stx = stPts[si][0];
        var sty = Math.min(clipBottomY - 10, stPts[si][1]);
        bctx.beginPath();
        bctx.moveTo(stx + 2, sty - 6);
        bctx.lineTo(stx - 2, sty + 4);
        bctx.stroke();
        recordSym("squall_streak", stx, sty);
      }
    }

    // こぼれ発生（spill_flinch）：外側に飛び散る水しぶき記号
    if (pose.motionTag === "spill_flinch") {
      var flProg = pose.eventProgress || 0;
      var spAlpha = Math.max(0, 0.90 * (1 - flProg));
      if (spAlpha > 0.05) {
        bctx.fillStyle = "rgba(120, 198, 242, " + spAlpha + ")";
        var spread = flProg * 8;
        var spLx = Math.max(10, leftX - spread);
        var spRx = Math.min(W - 10, rightX + spread);
        var spY = Math.min(clipBottomY - 12, safeMidY + 6 - Math.sin(flProg * Math.PI) * 8);
        bctx.beginPath();
        bctx.arc(spLx, spY, 3.0, 0, Math.PI * 2);
        bctx.arc(spRx, spY, 3.0, 0, Math.PI * 2);
        bctx.fill();
        recordSym("spill_splash", spLx, spY);
        recordSym("spill_splash", spRx, spY);
      }
    }

    bctx.restore();
    return symbols;
  }

  var lastLifeLeafMetrics = {
    count: 3,
    lives: 3,
    hasNumbers: false,
    leaves: [],
    recoveryBudsMax: 2,
    recoveryBudsRemaining: 2,
    lifeRecoverCount: 0,
    buds: []
  };

  /**
   * 玉かごのレイアウト計算（v3.0：残数数字を廃止し、ジウの手元の見た目だけ残す）
   */
  function getBallBasketMetrics(displayBowl) {
    var bx = Math.max(42, displayBowl.x0 + 30);
    var by = displayBowl.y0 - 28;
    return {
      bx: bx,
      by: by,
      showNumber: false
    };
  }

  /**
   * ジウの「玉かご」（v3.0：残数表示廃止・手元の編みかごと次玉の見た目のみ）
   */
  function drawBallBasket(ctx, displayBowl, upcomingStages, pose, nowSec) {
    var m = getBallBasketMetrics(displayBowl);
    var bw = 56;
    var bh = 22;

    ctx.save();
    var gentleBob = Math.sin((nowSec || 0) * 2.2) * 0.8;
    ctx.translate(m.bx, m.by + gentleBob);

    // 1. かごの中のミニ玉（段階1〜4色＋v3.1苔玉に対応・常に賑やかに手元を演出）
    var ballColors = ["#e9f4e0", "#b2e0ec", "#e43e30", "#f5c81e"];
    var slots = [
      [-15, -4], [-7, -5], [1, -5], [9, -5], [16, -4],
      [-12, -11], [-4, -12], [4, -12], [12, -11],
      [-7, -18], [4, -18]
    ];
    for (var i = 0; i < slots.length; i++) {
      var stStage = upcomingStages && upcomingStages[i] ? upcomingStages[i] : ((i % 3) + 1);
      var isMossSlot = Kaeru.isMossStage && Kaeru.isMossStage(stStage);
      var col = isMossSlot ? "#4a6f3d" : ballColors[(Math.max(1, Math.min(4, stStage)) - 1)];
      ctx.fillStyle = col;
      ctx.strokeStyle = isMossSlot ? "rgba(38, 64, 34, 0.9)" : "rgba(65, 88, 95, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(slots[i][0], slots[i][1], 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (isMossSlot) {
        ctx.fillStyle = "#9fd85b";
        ctx.beginPath();
        ctx.arc(slots[i][0], slots[i][1] - 2.2, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. 編みかご本体
    ctx.fillStyle = "#d9b47a";
    ctx.strokeStyle = "#8a6639";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.5, -2);
    ctx.lineTo(bw * 0.5, -2);
    ctx.quadraticCurveTo(bw * 0.44, bh * 0.72, bw * 0.30, bh * 0.72);
    ctx.lineTo(-bw * 0.30, bh * 0.72);
    ctx.quadraticCurveTo(-bw * 0.44, bh * 0.72, -bw * 0.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(138, 102, 57, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.42, 4);
    ctx.lineTo(bw * 0.42, 4);
    ctx.moveTo(-bw * 0.36, 10);
    ctx.lineTo(bw * 0.36, 10);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * こぼれライフ表示：鉢の縁に浮かぶ蓮の葉っぱ3枚＋旅立ち回復のつぼみ（最大2つ・数字なし）
   */
  function drawLifeLeaves(ctx, displayBowl, lives, leafStates, nowSec, lifeRecoverCount) {
    var maxLives = (Kaeru.RULES && Kaeru.RULES.MAX_LIVES) || 3;
    var maxRecover = (Kaeru.RULES && Kaeru.RULES.DEPARTURE_LIFE_RECOVER_MAX !== undefined)
      ? Kaeru.RULES.DEPARTURE_LIFE_RECOVER_MAX
      : 2;
    var usedRecover = Math.max(0, Math.min(maxRecover, lifeRecoverCount || 0));
    var remRecover = Math.max(0, maxRecover - usedRecover);
    var baseY = displayBowl.y0 - 4;
    var startX = displayBowl.x1 - 74;
    var spacing = 24;
    var t = nowSec || 0;
    var recorded = [];
    var recordedBuds = [];

    ctx.save();
    // 鉢縁の旅立ち回復のつぼみ（最大2つ・蓮の葉のすぐ左に配置）
    var budStartX = startX - 38;
    var budSpacing = 15;
    for (var b = 0; b < maxRecover; b++) {
      var budAvailable = b < remRecover;
      var bx = budStartX + b * budSpacing;
      var budBob = budAvailable ? Math.sin(t * 3.1 + b * 1.7) * 1.0 : 0;
      var by = baseY - 1 + budBob;
      recordedBuds.push({ index: b, x: bx, y: by, available: budAvailable });

      ctx.save();
      ctx.translate(bx, by);
      ctx.globalAlpha = budAvailable ? 0.96 : 0.34;
      // 小さながく
      ctx.fillStyle = budAvailable ? "#559457" : "#7c9488";
      ctx.beginPath();
      ctx.ellipse(0, 3.2, 5.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // つぼみ本体（残りあり＝薄桃の睡蓮つぼみ／消費済み＝閉じた灰緑）
      ctx.fillStyle = budAvailable ? "#f7a8c0" : "#9db0a8";
      ctx.strokeStyle = budAvailable ? "#b85f7c" : "#667b72";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -6.4);
      ctx.quadraticCurveTo(5.2, -1.2, 3.2, 3.2);
      ctx.lineTo(-3.2, 3.2);
      ctx.quadraticCurveTo(-5.2, -1.2, 0, -6.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (budAvailable) {
        ctx.fillStyle = "#fff2f6";
        ctx.beginPath();
        ctx.ellipse(-0.8, -1.6, 1.5, 3.0, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (var i = 0; i < maxLives; i++) {
      var fl = leafStates && typeof leafStates[i] === "number" ? leafStates[i] : (i < lives ? 1 : 0);
      var alive = i < lives;
      var lx = startX + i * spacing;
      var bob = alive ? Math.sin(t * 2.8 + i * 1.4) * 1.3 : 0;
      var sinkOffset = (1 - fl) * 10;
      var ly = baseY + sinkOffset + bob;
      var scale = 0.76 + fl * 0.24;
      var alpha = 0.28 + fl * 0.72;
      var rot = (1 - fl) * 0.32 + Math.sin(t * 1.9 + i) * 0.05 * fl;

      recorded.push({ index: i, x: lx, y: ly, floatRatio: fl, alive: alive });

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      // 水面波紋（沈み中・回復中）
      if (fl > 0.05 && fl < 0.95) {
        ctx.strokeStyle = "rgba(180, 232, 245, 0.7)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 2, 12 + (1 - fl) * 5, 5 + (1 - fl) * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 蓮の葉っぱ本体（切り込み付きの丸葉）
      ctx.fillStyle = alive ? "#6bc26d" : "#7fa496";
      ctx.strokeStyle = alive ? "#356f42" : "#517066";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 9.2, 0.28, Math.PI * 2 - 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 葉脈（放射3本）
      ctx.strokeStyle = alive ? "rgba(218, 248, 198, 0.78)" : "rgba(210, 230, 224, 0.35)";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-6.5, -2.5);
      ctx.moveTo(0, 0);
      ctx.lineTo(-4.5, 5.2);
      ctx.moveTo(0, 0);
      ctx.lineTo(1.2, -7.0);
      ctx.stroke();

      // 浮かんでいる葉の小さな朝露
      if (alive && fl > 0.6) {
        ctx.fillStyle = "rgba(240, 252, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(-2.5, -2.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    lastLifeLeafMetrics = {
      count: maxLives,
      lives: lives,
      hasNumbers: false,
      leaves: recorded,
      recoveryBudsMax: maxRecover,
      recoveryBudsRemaining: remRecover,
      lifeRecoverCount: usedRecover,
      buds: recordedBuds
    };
  }

  /**
   * 投下予備動作（0.30秒）の玉の描画座標を計算（玉かごの数字ラベルと重ならない軌道）
   */
  function getWindupBallBounds(displayBowl, stage, displaySpawnX, windupProgress, bowlScale) {
    var s = bowlScale || 1;
    var spec = Kaeru.getBallSpec(stage);
    var baseR = spec ? spec.radius : 15;
    var r = baseR * s;
    var startX = Math.max(displayBowl.x0 + r + 4, 86);
    var startY = displayBowl.y0 + Math.max(16, r * 0.85);
    var t = Math.min(1, Math.max(0, windupProgress));
    var ease = 1 - Math.pow(1 - t, 3);
    var cx = startX + (displaySpawnX - startX) * ease;
    var arcLift = Math.sin(ease * Math.PI) * 4;
    var cy = startY + (displayBowl.spawnY - startY) * ease - arcLift;
    var scale = (0.78 + 0.22 * ease) * s;
    var effR = baseR * scale;
    return {
      cx: cx,
      cy: cy,
      scale: scale,
      effR: effR,
      left: cx - effR,
      right: cx + effR,
      top: cy - effR,
      bottom: cy + effR
    };
  }

  /**
   * 投下予備動作（0.30秒）中に次玉を水鉢上端へ構える演出（表示座標系）
   */
  function drawWindupBall(ctx, displayBowl, stage, displaySpawnX, windupProgress, bowlScale) {
    if (!stage) return;
    var wb = getWindupBallBounds(displayBowl, stage, displaySpawnX, windupProgress, bowlScale);

    ctx.save();
    ctx.strokeStyle = "rgba(180, 236, 248, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(wb.cx, wb.cy, wb.effR + 3.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(wb.cx, wb.cy);
    ctx.scale(wb.scale, wb.scale);
    Kaeru.Jelly.drawBall(ctx, 0, 0, 0, stage, null, {});
    ctx.restore();
  }

  /**
   * 背面リム光：ジウの背後レイヤーに状態色の淡い光輪を敷く（ジウ本体へのベールではない）
   */
  function drawBackRimGlow(bctx, W, H, layout, envState, pose, nowSec) {
    var mode = "none";
    var innerCol = null;
    var midCol = null;
    if (pose.expression === "rain" || envState.rainActive) {
      mode = "rain";
      innerCol = "rgba(116, 212, 255, 0.36)";
      midCol = "rgba(148, 224, 255, 0.14)";
    } else if (pose.expression === "encore" || envState.encore) {
      mode = "encore";
      innerCol = "rgba(255, 228, 118, 0.34)";
      midCol = "rgba(156, 224, 152, 0.16)";
    } else if (pose.expression === "cheer") {
      mode = "cheer";
      innerCol = "rgba(255, 232, 134, 0.32)";
      midCol = "rgba(168, 228, 178, 0.14)";
    } else if (pose.expression === "amazed") {
      mode = "amazed";
      innerCol = "rgba(255, 236, 148, 0.28)";
      midCol = "rgba(176, 236, 198, 0.12)";
    } else if (pose.pinchLevel >= 2) {
      mode = "pinch_amber";
      var pulse = 0.5 + 0.5 * Math.sin(nowSec * 6.5);
      var a1 = (0.18 + 0.14 * pulse).toFixed(3);
      var a2 = (0.08 + 0.06 * pulse).toFixed(3);
      innerCol = "rgba(245, 178, 86, " + a1 + ")";
      midCol = "rgba(245, 196, 112, " + a2 + ")";
    }

    if (mode === "none") return mode;

    var gx = W * 0.5;
    var gy = layout.baseTop + layout.drawH * 0.31;
    var gr = Math.max(layout.drawW * 0.58, 150);
    bctx.save();
    var rad = bctx.createRadialGradient(gx, gy, gr * 0.14, gx, gy, gr);
    rad.addColorStop(0, innerCol);
    rad.addColorStop(0.55, midCol);
    rad.addColorStop(1, "rgba(255, 255, 255, 0)");
    bctx.fillStyle = rad;
    bctx.fillRect(0, 0, W, H);
    bctx.restore();
    return mode;
  }

  function renderBackgroundLayer(bctx, W, H, displayBowl, envState, nowSec, pose, ms, resolvedPortrait) {
    var resolved = resolvedPortrait || resolveDrawableSlot(pose.expression);
    stepCrossfade(resolved, ms);

    // 1. ベース背景グラデーション（白ベール撤廃に伴い、背景側でジウがくっきり映える明暗コントラストを調整）
    var squallTint = envState.squallTint || 0;
    var bgGrad = bctx.createLinearGradient(0, 0, 0, H);
    if (envState.chorusDark > 0.01) {
      bgGrad.addColorStop(0, "#1c3638");
      bgGrad.addColorStop(1, "#0f2428");
    } else if (squallTint > 0.01) {
      bgGrad.addColorStop(0, "#b4c7da");
      bgGrad.addColorStop(1, "#97aec6");
    } else {
      bgGrad.addColorStop(0, "#e2f0e9");
      bgGrad.addColorStop(0.52, "#d4e6de");
      bgGrad.addColorStop(1, "#c4dad1");
    }
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, W, H);

    // 2. ジウ全面配置（単一ピボットの原画全体変換のみ・通常時白ベール撤廃・顔パーツ重ね描き禁止）
    var layout = getLayoutParams(W, H);
    var drawW = layout.drawW;
    var drawH = layout.drawH;
    var baseTop = layout.baseTop;
    var pivotX = W * 0.5;
    var pivotY = Math.min(H, displayBowl.y1 - 24);

    // 2a. 背面リム光（ジウの背後レイヤー）
    var rimGlowMode = drawBackRimGlow(bctx, W, H, layout, envState, pose, nowSec);

    var presCfg = Kaeru.JIU_PRESENTATION || {};
    var sqYAmp = presCfg.SQUASH_SCALE_Y_AMP !== undefined ? presCfg.SQUASH_SCALE_Y_AMP : 0.025;
    var sqXAmp = presCfg.SQUASH_SCALE_X_AMP !== undefined ? presCfg.SQUASH_SCALE_X_AMP : 0.015;
    var rotNormLimit = presCfg.ROTATION_NORMAL_LIMIT_RAD !== undefined ? presCfg.ROTATION_NORMAL_LIMIT_RAD : 0.042;
    var rotBurstLimit = presCfg.ROTATION_BURST_LIMIT_RAD !== undefined ? presCfg.ROTATION_BURST_LIMIT_RAD : 0.066;

    var breathScaleY = 1.0 + pose.breath * 0.008;
    var breathScaleX = 1.0 - pose.breath * 0.004;
    var squashVal = pose.squash || 0;
    var squashScaleY = 1.0 + squashVal * sqYAmp;
    var squashScaleX = 1.0 - squashVal * sqXAmp;

    var evProg = pose.eventProgress || 0;
    var extraScaleX = 0;
    var extraScaleY = 0;
    var extraOffsetY = 0;
    var extraTilt = 0;

    if (pose.expression === "rain") {
      // 見上げ＋ゆったり大きく上へ広がる
      extraScaleX += 0.022;
      extraScaleY += 0.022;
      extraOffsetY -= 3.0;
    } else if (pose.expression === "amazed") {
      // 瞬間ピョンッ縦ストレッチ＋軽い頭傾げ
      extraScaleY += 0.018;
      extraScaleX -= 0.010;
      extraOffsetY -= 2.5;
      extraTilt += Math.sin(Math.min(1, evProg) * Math.PI) * 0.024;
    } else if (pose.expression === "cheer") {
      // ゆっくり大きく伸び上がる見送り／祝福モーション
      var cheerArc = Math.sin(Math.min(1, evProg) * Math.PI);
      extraScaleX += 0.016 * cheerArc + 0.006;
      extraScaleY += 0.022 * cheerArc + 0.008;
      extraOffsetY -= 4.5 * cheerArc;
      extraTilt += Math.sin(nowSec * 3.6) * 0.018;
    } else if (pose.expression === "encore") {
      extraScaleX += 0.022;
      extraScaleY += 0.022;
    } else if (pose.expression === "sigh") {
      extraScaleY -= 0.020 * (pose.sighProgress || 0);
      extraOffsetY += 3.0 * (pose.sighProgress || 0);
    }

    if (pose.motionTag === "squall_bracing") {
      var brace = Math.sin(Math.min(1, evProg) * Math.PI);
      extraScaleY -= 0.018 * brace;
      extraScaleX += 0.010 * brace;
      extraOffsetY += 2.0 * brace;
    } else if (pose.motionTag === "spill_flinch") {
      var flinch = Math.max(0, 1 - evProg * 1.8);
      extraScaleY -= 0.035 * flinch;
      extraScaleX += 0.020 * flinch;
      extraOffsetY += 4.0 * flinch;
    } else if (pose.motionTag === "result_warm") {
      extraOffsetY -= 1.2;
    } else if (pose.motionTag === "look_up" && pose.squallWarning) {
      extraOffsetY -= 2.5;
      extraTilt += Math.sin(nowSec * 2.8) * 0.014;
    }

    var leanScale = 1.0 + pose.pinchLean * 0.024;
    var scaleX = breathScaleX * squashScaleX * (leanScale + extraScaleX);
    var scaleY = breathScaleY * squashScaleY * (leanScale + extraScaleY);
    var offsetX = pose.bodyTurnX * 3.0 + pose.beatSway * 1.8 + pose.flusterJitter * 0.7;
    var offsetY = pose.bounceY * 0.65 + pose.pinchLean * 2.4 + extraOffsetY;

    var rotLimit = pose.burstRotation ? rotBurstLimit : rotNormLimit;
    var rotGain = pose.burstRotation ? 0.78 : 0.55;
    var rotation = Math.max(-rotLimit, Math.min(rotLimit, pose.headRot * rotGain + extraTilt));

    var faceContourRect = {
      left: W * 0.5 - drawW * 0.26,
      right: W * 0.5 + drawW * 0.26,
      top: baseTop + drawH * 0.14,
      bottom: baseTop + drawH * 0.44
    };

    var symbols = [];
    if (resolved.ready && resolved.img) {
      bctx.save();
      bctx.translate(pivotX + offsetX, pivotY + offsetY);
      bctx.rotate(rotation);
      bctx.scale(scaleX, scaleY);
      if (crossfade.active && crossfade.fromImg && crossfade.fromImg !== resolved.img) {
        // 不透明度100%維持の上描きクロスフェード（前画像 alpha=1 → 新画像 alpha=ease）
        bctx.globalAlpha = 1.0;
        bctx.drawImage(crossfade.fromImg, -drawW * 0.5, baseTop - pivotY, drawW, drawH);
        bctx.globalAlpha = crossfade.alpha;
        bctx.drawImage(resolved.img, -drawW * 0.5, baseTop - pivotY, drawW, drawH);
        bctx.globalAlpha = 1.0;
      } else {
        bctx.globalAlpha = 1.0;
        bctx.drawImage(resolved.img, -drawW * 0.5, baseTop - pivotY, drawW, drawH);
      }
      // 通常時の白ベールは撤廃（大合唱暗転・通り雨の環境色のみ適用）
      if (envState.chorusDark > 0.01) {
        bctx.fillStyle = "rgba(12, 34, 38, " + (0.43 * envState.chorusDark) + ")";
        bctx.fillRect(-drawW * 0.5, baseTop - pivotY, drawW, drawH);
      } else if (squallTint > 0.01) {
        bctx.fillStyle = "rgba(92, 118, 152, " + (0.24 * squallTint) + ")";
        bctx.fillRect(-drawW * 0.5, baseTop - pivotY, drawW, drawH);
      }
      bctx.restore();

      // 顔輪郭の十分外側のみに記号演出を描画
      symbols = drawOuterSymbols(bctx, W, H, layout, pose, nowSec, displayBowl, faceContourRect);
    }

    lastRenderMetrics = {
      singlePivot: true,
      faceOverlayCount: 0,
      normalWhiteVeilAlpha: 0,
      rimGlowMode: rimGlowMode,
      pivotX: pivotX,
      pivotY: pivotY,
      offsetX: offsetX,
      offsetY: offsetY,
      rotation: rotation,
      scaleX: scaleX,
      scaleY: scaleY,
      clipBottomY: displayBowl.y0 - 2,
      expression: pose.expression,
      motionTag: pose.motionTag || null,
      burstRotation: !!pose.burstRotation,
      squash: squashVal,
      tier: pose.tier,
      sustainedMotion: pose.sustainedMotion,
      pinchLean: pose.pinchLean,
      peekRainBtn: pose.peekRainBtn,
      squallWarning: !!pose.squallWarning,
      squallTint: squallTint,
      portraitSlot: resolved.slot,
      portraitRequestedSlot: resolved.requestedSlot,
      portraitFallback: !!resolved.fallback,
      crossfadeActive: !!crossfade.active,
      crossfadeFrom: crossfade.active ? crossfade.fromSlot : null,
      crossfadeAlpha: crossfade.active ? crossfade.alpha : 1,
      faceContourRect: faceContourRect,
      symbolPositions: symbols
    };

    // 3. 水鉢背景（霞みは弱めない SPEC_V2 §7）
    bctx.save();
    drawRoundedRectPath(bctx, displayBowl.x0, displayBowl.y0, displayBowl.w, displayBowl.h, displayBowl.radius);
    bctx.clip();

    var bowlGrad = bctx.createLinearGradient(0, displayBowl.y0, 0, displayBowl.y1);
    if (envState.chorusDark > 0.01) {
      bowlGrad.addColorStop(0, "rgba(18, 52, 58, " + (0.35 + 0.38 * envState.chorusDark) + ")");
      bowlGrad.addColorStop(1, "rgba(10, 32, 42, " + (0.62 + 0.28 * envState.chorusDark) + ")");
    } else if (envState.encore) {
      bowlGrad.addColorStop(0, "rgba(255, 244, 214, 0.22)");
      bowlGrad.addColorStop(0.55, "rgba(196, 232, 232, 0.36)");
      bowlGrad.addColorStop(1, "rgba(132, 194, 206, 0.58)");
    } else if (envState.rainTint > 0.01) {
      bowlGrad.addColorStop(0, "rgba(170, 214, 245, " + (0.26 + 0.20 * envState.rainTint) + ")");
      bowlGrad.addColorStop(1, "rgba(75, 148, 205, " + (0.50 + 0.25 * envState.rainTint) + ")");
    } else {
      bowlGrad.addColorStop(0, "rgba(218, 240, 246, 0.20)");
      bowlGrad.addColorStop(0.58, "rgba(175, 218, 232, 0.34)");
      bowlGrad.addColorStop(1, "rgba(116, 178, 204, 0.56)");
    }
    bctx.fillStyle = bowlGrad;
    bctx.fillRect(displayBowl.x0, displayBowl.y0, displayBowl.w, displayBowl.h);

    var ambientWaterY = displayBowl.y1 - displayBowl.h * 0.16;
    bctx.fillStyle = "rgba(175, 224, 240, 0.20)";
    bctx.beginPath();
    bctx.moveTo(displayBowl.x0, displayBowl.y1);
    bctx.lineTo(displayBowl.x0, ambientWaterY);
    for (var ax = displayBowl.x0; ax <= displayBowl.x1; ax += 18) {
      var awave = Math.sin(ax * 0.045 + nowSec * 1.8) * 1.4;
      bctx.lineTo(ax, ambientWaterY + awave);
    }
    bctx.lineTo(displayBowl.x1, displayBowl.y1);
    bctx.closePath();
    bctx.fill();

    if (envState.rainActive && envState.waterRatio > 0.005) {
      var waterY = displayBowl.y1 - displayBowl.h * envState.waterRatio;
      var waveDir = envState.rainDir || -1;
      var waveAmp = 3.0 + 1.6 * (envState.rainSwirlW || 0);
      var waveSpeed = 5.2 * (-waveDir);
      bctx.fillStyle = "rgba(110, 192, 242, " + (0.18 + 0.18 * envState.rainTint) + ")";
      bctx.beginPath();
      bctx.moveTo(displayBowl.x0, displayBowl.y1);
      bctx.lineTo(displayBowl.x0, waterY);
      for (var wx = displayBowl.x0; wx <= displayBowl.x1; wx += 16) {
        var wave = Math.sin(wx * 0.045 + nowSec * waveSpeed) * waveAmp;
        bctx.lineTo(wx, waterY + wave);
      }
      bctx.lineTo(displayBowl.x1, displayBowl.y1);
      bctx.closePath();
      bctx.fill();

      if (envState.rainTint > 0.05) {
        bctx.strokeStyle = "rgba(255, 255, 255, " + Math.min(0.75, 0.2 + envState.rainTint * 0.6) + ")";
        bctx.lineWidth = 2;
        bctx.beginPath();
        for (var rx = displayBowl.x0; rx <= displayBowl.x1; rx += 14) {
          var rw = Math.sin(rx * 0.05 + nowSec * waveSpeed) * waveAmp;
          if (rx === displayBowl.x0) bctx.moveTo(rx, waterY + rw);
          else bctx.lineTo(rx, waterY + rw);
        }
        bctx.stroke();
      }
    }

    bctx.restore();
  }

  function drawBackground(ctx, W, H, displayBowl, envState, nowSec, nowMs) {
    var ms = typeof nowMs === "number" && isFinite(nowMs)
      ? nowMs
      : (typeof nowSec === "number" && isFinite(nowSec) ? nowSec * 1000 : 0);
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var targetW = Math.round(W * dpr);
    var targetH = Math.round(H * dpr);
    var pose = Kaeru.JiuAnim.getPose();

    if (!bgCanvas) {
      bgCanvas = document.createElement("canvas");
      bgCtx = bgCanvas.getContext("2d");
      bgDirty = true;
    }
    if (bgCanvas.width !== targetW || bgCanvas.height !== targetH) {
      bgCanvas.width = targetW;
      bgCanvas.height = targetH;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgDirty = true;
    }

    var resolved = resolveDrawableSlot(pose.expression);

    // 規律A：bgKey には離散値のみ（クロスフェード進捗 alpha や残時間は絶対に入れない）
    var bgKey =
      (resolved.ready ? "1" : "0") +
      "|" +
      resolved.slot +
      "|" +
      (envState.chorusDark > 0.01 ? "C" : envState.encore ? "E" : envState.rainActive ? "R" : (envState.squallTint || 0) > 0.01 ? "S" : "N") +
      "|" +
      pose.expression +
      "|" +
      (pose.motionTag || "") +
      "|" +
      pose.tier +
      "|" +
      (pose.squallWarning ? "W" : "") +
      "|" +
      W +
      "x" +
      H;

    var crossfadeRewound = crossfade.active && ms < crossfade.startMs;

    // オフスクリーン30fps目安（33ms間隔）で背景ジウを再生成（再生成と毎フレーム合成を別計測）
    if (bgDirty || bgKey !== lastBgKey || crossfadeRewound || ms - lastBgRenderMs >= 33) {
      var t0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, W, H);
      renderBackgroundLayer(bgCtx, W, H, displayBowl, envState, nowSec, pose, ms, resolved);
      var t1 = typeof performance !== "undefined" && performance.now ? performance.now() : t0;
      perfStats.bgRegenerations++;
      perfStats.bgRegenMs += Math.max(0, t1 - t0);
      lastBgRenderMs = ms;
      lastBgKey = bgKey;
      bgDirty = false;
      bgRenderCount++;
    }

    var c0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
    ctx.drawImage(bgCanvas, 0, 0, W, H);
    var c1 = typeof performance !== "undefined" && performance.now ? performance.now() : c0;
    perfStats.bgComposites++;
    perfStats.bgCompositeMs += Math.max(0, c1 - c0);
  }

  function getImage(slotOrExpr) {
    if (slotOrExpr !== undefined && slotOrExpr !== null) {
      var slotId = portraitEntries[slotOrExpr] ? slotOrExpr : resolveRequestedSlot(slotOrExpr);
      var e = portraitEntries[slotId];
      if (e && e.img) return e.img;
      var defE = portraitEntries[defaultSlot];
      return defE ? defE.img : null;
    }
    var curPose = Kaeru.JiuAnim && Kaeru.JiuAnim.getPose ? Kaeru.JiuAnim.getPose() : null;
    var resolved = resolveDrawableSlot(curPose ? curPose.expression : defaultSlot);
    if (resolved && resolved.img) return resolved.img;
    var defEntry = portraitEntries[defaultSlot];
    return defEntry ? defEntry.img : null;
  }

  function getPortraitSrc(exprOrSlot) {
    var resolved = resolveDrawableSlot(exprOrSlot);
    var entry = portraitEntries[resolved.slot];
    if (entry && entry.src) return entry.src;
    var defEntry = portraitEntries[defaultSlot];
    return (defEntry && defEntry.src) || "assets/jiu.jpg";
  }

  function getPortraitStatus() {
    var out = {};
    var keys = Object.keys(portraitEntries);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var e = portraitEntries[k];
      out[k] = {
        slot: e.slot,
        src: e.src,
        preload: e.preload,
        status: e.status,
        ready: e.ready
      };
    }
    return out;
  }

  Kaeru.Jiu = {
    reset: function (speechEl) {
      Kaeru.JiuAnim.reset(speechEl);
      activePortraitSlot = null;
      activePortraitImg = null;
      clearCrossfade();
      markBgDirty();
    },
    resetForMatch: function (speechEl) {
      if (typeof Kaeru.JiuAnim.resetForMatch === "function") {
        Kaeru.JiuAnim.resetForMatch(speechEl);
      } else {
        Kaeru.JiuAnim.reset(speechEl);
      }
      activePortraitSlot = null;
      activePortraitImg = null;
      clearCrossfade();
      markBgDirty();
    },
    drawBackground: drawBackground,
    drawBallBasket: drawBallBasket,
    drawLifeLeaves: drawLifeLeaves,
    drawWindupBall: drawWindupBall,
    getBallBasketMetrics: getBallBasketMetrics,
    getLifeLeafMetrics: function () { return Object.assign({}, lastLifeLeafMetrics); },
    getWindupBallBounds: getWindupBallBounds,
    drawRoundedRectPath: drawRoundedRectPath,
    getFaceBounds: getFaceBounds,
    getLastRenderMetrics: function () { return Object.assign({}, lastRenderMetrics); },
    markBgDirty: markBgDirty,
    getBgRenderCount: function () { return bgRenderCount; },
    perfStats: perfStats,
    isImageReady: function () { return jiuReady; },
    getImage: getImage,
    resolveSlot: resolveRequestedSlot,
    getPortraitSrc: getPortraitSrc,
    getPortraitStatus: getPortraitStatus
  };
})(window);
