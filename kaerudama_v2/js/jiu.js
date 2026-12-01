(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 背景ジウ軽量リグ描画＋玉かご描画（SPEC_V2 §5, §7, §10）
   * - ステートマシン Kaeru.JiuAnim の pose を消費してオフスクリーン30fps目安で描画
   * - gazeX/Y を瞳描画へ、headLagY を頭の上下追従へ、hairSpring/hoodSpring を輪郭可動部へ接続
   * - 5段階それぞれに読み分けられる持続動作・8割前のめり／9割慌て／脱出安堵の遷移を描画
   * - 玉かごの あと10〜あと1 は実表示 12.5 CSS px（>=12 CSS px）で予備動作玉と重ならない位置に描画
   * - 背景再生成と毎フレーム合成を別々に計測
   */
  var jiuImg = new Image();
  var jiuReady = false;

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
    headOffsetX: 0,
    headOffsetY: 0,
    pupilOffsetX: 0,
    pupilOffsetY: 0,
    hairOffsetX: 0,
    hoodOffsetX: 0,
    upperScale: 1,
    clipBottomY: 0,
    expression: "calm",
    tier: 0,
    sustainedMotion: "idle_watch",
    pinchLean: 0,
    peekRainBtn: false
  };

  function markBgDirty() {
    bgDirty = true;
  }

  jiuImg.onload = function () {
    jiuReady = true;
    markBgDirty();
  };
  jiuImg.src = "assets/jiu.jpg";

  function getLayoutParams(W, H) {
    var aspect = jiuReady && jiuImg.width > 0 ? jiuImg.height / jiuImg.width : 1200 / 960;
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
   * 顔・上体の軽量アニメーションオーバーレイ
   * - 瞳（gazeX/Y）、頭上下追従（headLagY）、側髪・フード輪郭の減衰バネ、5段階持続動作、ピンチ遷移、お祝い・拍手・ひと息
   * - すべて水鉢上縁より上だけにクリップし、盤面の玉の識別性を保護
   */
  function drawUpperBodyAccents(bctx, W, H, layout, pose, nowSec, displayBowl) {
    var headOffX = pose.headLagX * 5.2 + pose.bodyTurnX * 3.8 + pose.beatSway * 2.2 + pose.flusterJitter;
    var headOffY = pose.headLagY * 3.8 + pose.breath * 1.4 + pose.bounceY * 0.65 + pose.pinchLean * 3.2;
    var cx = W * 0.5 + headOffX;
    var eyeY = layout.baseTop + layout.drawH * 0.305 + headOffY;
    var eyeSpan = layout.drawW * 0.115;
    var pupilOffX = pose.gazeX * 3.4;
    var pupilOffY = pose.gazeY * 2.5;
    var clipBottomY = displayBowl.y0 + 2;

    bctx.save();
    bctx.beginPath();
    bctx.rect(0, 0, W, clipBottomY);
    bctx.clip();

    // 1. 瞳の視線追従（左右・上下の沈降、初誕生、慈雨ボタンちら見を描画へ接続）
    if (pose.blink < 0.65) {
      bctx.save();
      var eyeOpenAlpha = Math.max(0, 1 - pose.blink * 1.4);
      for (var es = -1; es <= 1; es += 2) {
        var ex = cx + es * eyeSpan;
        bctx.save();
        bctx.beginPath();
        bctx.ellipse(ex, eyeY, 6.2, 5.2, 0, 0, Math.PI * 2);
        bctx.clip();

        // 虹彩＆瞳孔（gazeX/Y で明確に動く）
        var px = ex + pupilOffX;
        var py = eyeY + pupilOffY;
        bctx.fillStyle = "rgba(56, 72, 48, " + (0.62 * eyeOpenAlpha) + ")";
        bctx.beginPath();
        bctx.arc(px, py, 3.2, 0, Math.PI * 2);
        bctx.fill();

        // 瞳ハイライト（大はしゃぎ・アンコール時は星きらめき風）
        bctx.fillStyle = "rgba(255, 255, 255, " + (0.90 * eyeOpenAlpha) + ")";
        bctx.beginPath();
        bctx.arc(px - 1.1, py - 1.2, pose.expression === "excited" || pose.expression === "encore" ? 1.55 : 1.15, 0, Math.PI * 2);
        bctx.fill();
        bctx.restore();
      }
      bctx.restore();
    }

    // 2. まばたき（自然なまぶたライン）
    if (pose.blink > 0.12) {
      bctx.save();
      bctx.strokeStyle = "rgba(74, 62, 54, " + (0.72 * pose.blink) + ")";
      bctx.fillStyle = "rgba(248, 232, 214, " + (0.78 * pose.blink) + ")";
      bctx.lineWidth = 2.0;
      for (var s = -1; s <= 1; s += 2) {
        var bxEye = cx + s * eyeSpan;
        bctx.beginPath();
        bctx.ellipse(bxEye, eyeY, 10.5, 6.2 * pose.blink, 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.beginPath();
        bctx.arc(bxEye, eyeY + 1, 9.5, 0.18, Math.PI - 0.18);
        bctx.stroke();
      }
      bctx.restore();
    }

    // 3. 髪・フード輪郭の小さな可動部（hairSpring = 頬横の後れ毛、hoodSpring = フード縁・耳先）
    var hairSwing = pose.hairSpring * 7.2;
    var hoodSwing = pose.hoodSpring * 8.4;
    bctx.save();
    // 3a. 頬輪郭に沿う側髪（hairSpring）
    bctx.strokeStyle = "rgba(92, 74, 62, 0.42)";
    bctx.lineWidth = 2.6;
    bctx.lineCap = "round";
    for (var hs = -1; hs <= 1; hs += 2) {
      var hBaseX = cx + hs * layout.drawW * 0.175;
      var hBaseY = eyeY + 2;
      bctx.beginPath();
      bctx.moveTo(hBaseX, hBaseY);
      bctx.quadraticCurveTo(
        hBaseX + hs * 3 + hairSwing * 0.65,
        hBaseY + 13,
        hBaseX + hs * 1.5 + hairSwing,
        hBaseY + 24
      );
      bctx.stroke();
    }

    // 3b. フード輪郭の耳先・縁パーツ（hoodSpring）
    bctx.fillStyle = "rgba(128, 178, 112, 0.46)";
    bctx.strokeStyle = "rgba(86, 128, 76, 0.36)";
    bctx.lineWidth = 1.3;
    for (var ds = -1; ds <= 1; ds += 2) {
      var hoodX = cx + ds * layout.drawW * 0.225 + hoodSwing * 0.55;
      var hoodY = eyeY - 24;
      bctx.beginPath();
      bctx.moveTo(hoodX - ds * 7, hoodY + 10);
      bctx.quadraticCurveTo(hoodX + hoodSwing * 0.45, hoodY - 11, hoodX + ds * 9 + hoodSwing * 0.6, hoodY + 6);
      bctx.quadraticCurveTo(hoodX + ds * 1, hoodY + 12, hoodX - ds * 7, hoodY + 10);
      bctx.fill();
      bctx.stroke();
    }
    bctx.restore();

    // 4. 表情・5段階持続動作・ピンチ遷移の視覚表現
    if (pose.expression === "worry" || pose.expression === "fluster") {
      bctx.save();
      var isFluster = pose.expression === "fluster";
      // 困り眉（8割＝少し下がり、9割＝はっきり困り眉）
      bctx.strokeStyle = "rgba(88, 68, 56, 0.72)";
      bctx.lineWidth = isFluster ? 2.2 : 1.7;
      bctx.lineCap = "round";
      for (var wb = -1; wb <= 1; wb += 2) {
        var bx0 = cx + wb * (eyeSpan - 5);
        var bx1 = cx + wb * (eyeSpan + 7);
        bctx.beginPath();
        bctx.moveTo(bx0, eyeY - 12 - (isFluster ? 1.5 : 0));
        bctx.lineTo(bx1, eyeY - 9 + (isFluster ? 2.0 : 0.8));
        bctx.stroke();
      }

      // 汗粒（9割慌て時は大小2粒＋速い揺れ）
      var dropBob = Math.sin(nowSec * (isFluster ? 14 : 6)) * 2.2;
      bctx.fillStyle = "rgba(132, 206, 245, 0.90)";
      bctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      bctx.lineWidth = 1.4;
      var sx = cx + layout.drawW * 0.20;
      var sy = eyeY - 12 + dropBob;
      bctx.beginPath();
      bctx.moveTo(sx, sy - 7);
      bctx.quadraticCurveTo(sx + 6, sy + 2, sx, sy + 6);
      bctx.quadraticCurveTo(sx - 6, sy + 2, sx, sy - 7);
      bctx.fill();
      bctx.stroke();

      if (isFluster) {
        var sx2 = cx - layout.drawW * 0.20;
        var sy2 = eyeY - 8 - dropBob;
        bctx.beginPath();
        bctx.moveTo(sx2, sy2 - 5);
        bctx.quadraticCurveTo(sx2 + 4.5, sy2 + 1.5, sx2, sy2 + 4.5);
        bctx.quadraticCurveTo(sx2 - 4.5, sy2 + 1.5, sx2, sy2 - 5);
        bctx.fill();
        bctx.stroke();
      }

      if (pose.peekRainBtn) {
        bctx.fillStyle = "rgba(75, 160, 238, 0.88)";
        bctx.font = "bold 11px sans-serif";
        bctx.fillText("💧↘", cx + layout.drawW * 0.22, eyeY + 14);
      }
      bctx.restore();
    } else if (pose.expression === "relief") {
      // ピンチ脱出の安堵ふぅ〜（下がり笑顔眉＋白い息）
      bctx.save();
      bctx.strokeStyle = "rgba(88, 128, 118, 0.72)";
      bctx.lineWidth = 1.8;
      for (var rb = -1; rb <= 1; rb += 2) {
        bctx.beginPath();
        bctx.arc(cx + rb * eyeSpan, eyeY - 9, 6, Math.PI * 1.15, Math.PI * 1.85);
        bctx.stroke();
      }
      bctx.fillStyle = "rgba(255, 255, 255, 0.90)";
      bctx.strokeStyle = "rgba(120, 188, 178, 0.85)";
      bctx.lineWidth = 1.6;
      var rx = cx + layout.drawW * 0.19;
      var ry = eyeY + 10 - Math.sin(nowSec * 4) * 2;
      bctx.beginPath();
      bctx.arc(rx, ry, 5, 0, Math.PI * 2);
      bctx.arc(rx + 8, ry - 4, 3.5, 0, Math.PI * 2);
      bctx.fill();
      bctx.stroke();
      bctx.restore();
    } else if (pose.expression === "sigh") {
      bctx.save();
      var sp = pose.sighProgress;
      var alpha = Math.sin(sp * Math.PI) * 0.85;
      bctx.fillStyle = "rgba(255, 255, 255, " + alpha + ")";
      bctx.font = "bold 12px sans-serif";
      bctx.fillText("ふぅ〜", cx + layout.drawW * 0.18 + sp * 10, eyeY + 10 - sp * 12);
      bctx.restore();
    } else if (pose.expression === "smile") {
      // 段階1（にこにこ）：柔らかな頬紅＋小キラ2粒
      bctx.save();
      bctx.fillStyle = "rgba(248, 152, 150, 0.34)";
      bctx.beginPath();
      bctx.ellipse(cx - eyeSpan * 1.22, eyeY + 12, 7.5, 4.2, 0, 0, Math.PI * 2);
      bctx.ellipse(cx + eyeSpan * 1.22, eyeY + 12, 7.5, 4.2, 0, 0, Math.PI * 2);
      bctx.fill();

      bctx.fillStyle = "rgba(255, 224, 118, 0.68)";
      var sr1 = 2.6 + Math.sin(nowSec * 5.2) * 1.1;
      bctx.beginPath();
      bctx.arc(cx - layout.drawW * 0.27, eyeY - 10, Math.max(1.4, sr1), 0, Math.PI * 2);
      bctx.arc(cx + layout.drawW * 0.27, eyeY - 8, Math.max(1.4, sr1), 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    } else if (pose.expression === "groove") {
      // 段階2（ノリノリ）：拍同期のリズム音符♪＋ほほえみ弧線
      bctx.save();
      bctx.fillStyle = "rgba(248, 152, 150, 0.36)";
      bctx.beginPath();
      bctx.ellipse(cx - eyeSpan * 1.22, eyeY + 12, 8.0, 4.4, 0, 0, Math.PI * 2);
      bctx.ellipse(cx + eyeSpan * 1.22, eyeY + 12, 8.0, 4.4, 0, 0, Math.PI * 2);
      bctx.fill();

      var grooveLift = Math.sin(pose.beatPhase * Math.PI) * 5;
      bctx.fillStyle = "rgba(72, 166, 146, 0.90)";
      bctx.font = "bold 14px sans-serif";
      bctx.fillText("♪", cx + layout.drawW * 0.27 + pose.beatSway * 3, eyeY - 14 - grooveLift);
      bctx.restore();
    } else if (pose.expression === "excited") {
      // 段階3（大はしゃぎ）：両側の♪♫＋応援の小さな挙手＋輝き3点
      bctx.save();
      bctx.fillStyle = "rgba(255, 138, 136, 0.44)";
      bctx.beginPath();
      bctx.ellipse(cx - eyeSpan * 1.24, eyeY + 12, 8.8, 4.8, 0, 0, Math.PI * 2);
      bctx.ellipse(cx + eyeSpan * 1.24, eyeY + 12, 8.8, 4.8, 0, 0, Math.PI * 2);
      bctx.fill();

      var hopLift = Math.sin(pose.beatPhase * Math.PI) * 7;
      bctx.fillStyle = "rgba(255, 212, 86, 0.88)";
      var ePts = [
        [cx - layout.drawW * 0.30, eyeY - 14 - hopLift * 0.4],
        [cx + layout.drawW * 0.30, eyeY - 10 - hopLift * 0.4],
        [cx + pose.beatSway * 7, layout.baseTop + 42]
      ];
      for (var ep = 0; ep < ePts.length; ep++) {
        bctx.beginPath();
        bctx.arc(ePts[ep][0], ePts[ep][1], 3.0, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.fillStyle = "rgba(62, 162, 140, 0.94)";
      bctx.font = "bold 14px sans-serif";
      bctx.fillText("♪", cx + layout.drawW * 0.28, eyeY - 18 - hopLift);
      bctx.fillText("♫", cx - layout.drawW * 0.34, eyeY - 12 - hopLift * 0.8);

      // 小さく弾む両手（鉢より上に収まる）
      var cheerHandY = Math.min(clipBottomY - 10, eyeY + 34 - hopLift * 0.7);
      bctx.fillStyle = "rgba(252, 232, 206, 0.88)";
      bctx.strokeStyle = "rgba(128, 98, 76, 0.65)";
      bctx.lineWidth = 1.4;
      bctx.beginPath();
      bctx.arc(cx - layout.drawW * 0.24, cheerHandY, 6.2, 0, Math.PI * 2);
      bctx.arc(cx + layout.drawW * 0.24, cheerHandY, 6.2, 0, Math.PI * 2);
      bctx.fill();
      bctx.stroke();
      bctx.restore();
    } else if (pose.expression === "encore") {
      // 段階4（アンコール／大合唱）：黄金の光輪きらめき＋黄金の♪♫
      bctx.save();
      var encLift = Math.sin(pose.beatPhase * Math.PI) * 6;
      bctx.fillStyle = "rgba(255, 234, 128, 0.94)";
      for (var ai = 0; ai < 5; ai++) {
        var ang = -Math.PI * 0.85 + (ai / 4) * Math.PI * 0.7;
        var ax = cx + Math.cos(ang) * (layout.drawW * 0.29);
        var ay = eyeY - 8 + Math.sin(ang) * 32 - encLift * 0.35;
        bctx.beginPath();
        bctx.arc(ax, ay, 2.8 + (ai % 2) * 1.1, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.font = "bold 15px sans-serif";
      bctx.fillText("♪", cx + layout.drawW * 0.29, eyeY - 16 - encLift);
      bctx.fillText("♫", cx - layout.drawW * 0.35, eyeY - 12 - encLift);
      bctx.restore();
    }

    // 5. 節目のお祝いアクション（拍手 / 両手上げ / 喜びホップ）＆カーテンコール拍手
    if (pose.celebrateAction) {
      if (pose.celebrateTier > 0 && Kaeru.JiuAnim && Kaeru.JiuAnim.markTierCelebrationDrawn) {
        Kaeru.JiuAnim.markTierCelebrationDrawn(pose.celebrateTier);
      }
      bctx.save();
      var cp = pose.celebrateProgress;
      var envAlpha = Math.sin(Math.min(1, cp) * Math.PI);
      if (pose.celebrateAction === "applause" || pose.celebrateAction === "clap") {
        var clapBeat = Math.abs(Math.sin(pose.applausePhase || nowSec * 13));
        var handY = Math.min(clipBottomY - 10, eyeY + 42 - clapBeat * 5);
        var spread = 16 - clapBeat * 10;
        bctx.fillStyle = "rgba(252, 232, 206, 0.95)";
        bctx.strokeStyle = "rgba(128, 98, 76, 0.78)";
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.arc(cx - spread, handY, 7.2, 0, Math.PI * 2);
        bctx.arc(cx + spread, handY, 7.2, 0, Math.PI * 2);
        bctx.fill();
        bctx.stroke();
        if (clapBeat > 0.72) {
          bctx.strokeStyle = "rgba(255, 224, 110, 0.9)";
          bctx.lineWidth = 2;
          bctx.beginPath();
          bctx.moveTo(cx - 10, handY - 12);
          bctx.lineTo(cx - 16, handY - 20);
          bctx.moveTo(cx + 10, handY - 12);
          bctx.lineTo(cx + 16, handY - 20);
          bctx.moveTo(cx, handY - 14);
          bctx.lineTo(cx, handY - 23);
          bctx.stroke();
        }
      } else {
        var lift = Math.sin(cp * Math.PI) * 18;
        bctx.fillStyle = "rgba(252, 232, 206, " + (0.92 * envAlpha) + ")";
        bctx.strokeStyle = "rgba(130, 98, 76, " + (0.75 * envAlpha) + ")";
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.arc(cx - layout.drawW * 0.25, Math.min(clipBottomY - 10, eyeY + 26 - lift), 7.2, 0, Math.PI * 2);
        bctx.arc(cx + layout.drawW * 0.25, Math.min(clipBottomY - 10, eyeY + 26 - lift), 7.2, 0, Math.PI * 2);
        bctx.fill();
        bctx.stroke();
      }
      bctx.restore();
    }

    bctx.restore();

    lastRenderMetrics = {
      headOffsetX: headOffX,
      headOffsetY: headOffY,
      pupilOffsetX: pupilOffX,
      pupilOffsetY: pupilOffY,
      hairOffsetX: hairSwing,
      hoodOffsetX: hoodSwing,
      upperScale: 1.0 + pose.pinchLean * 0.028 + (pose.expression === "rain" ? 0.02 : 0),
      clipBottomY: clipBottomY,
      expression: pose.expression,
      tier: pose.tier,
      sustainedMotion: pose.sustainedMotion,
      pinchLean: pose.pinchLean,
      peekRainBtn: pose.peekRainBtn
    };
  }

  /**
   * 玉かご＆残り数字のレイアウト計算（実表示12.5 CSS px、予備動作の玉と非重複）
   */
  function getBallBasketMetrics(displayBowl, remainingBalls) {
    var bx = Math.max(42, displayBowl.x0 + 30);
    var by = displayBowl.y0 - 28;
    var pillW = 60;
    var pillH = 20;
    var pillX = bx - pillW * 0.5;
    var pillY = by - 4;
    return {
      bx: bx,
      by: by,
      fontSizePx: 12.5,
      showNumber: remainingBalls <= Kaeru.RULES.REMAINING_NUMBER_THRESHOLD,
      isSignal3: remainingBalls > 0 && remainingBalls <= Kaeru.RULES.REMAINING_SIGNAL_THRESHOLD,
      pillText: remainingBalls > 0 ? "あと" + remainingBalls : "おわり",
      pillRect: { x: pillX, y: pillY, w: pillW, h: pillH, right: pillX + pillW, bottom: pillY + pillH }
    };
  }

  /**
   * ジウの「玉かご」（残り球数を視覚表示・残り10から12.5 CSS px数字併記 SPEC_V2 §5, §10）
   */
  function drawBallBasket(ctx, displayBowl, remainingBalls, totalBalls, upcomingStages, pose, nowSec) {
    var m = getBallBasketMetrics(displayBowl, remainingBalls);
    var bw = 56;
    var bh = 22;

    ctx.save();
    var waveOffset = pose && pose.isRemaining3Signal ? Math.sin(nowSec * 6.5) * 2.2 : 0;
    ctx.translate(m.bx, m.by + waveOffset);

    // 1. かごの中のミニ玉
    var ratio = Math.max(0, Math.min(1, remainingBalls / Math.max(1, totalBalls)));
    var visibleCount = remainingBalls <= 0 ? 0 : Math.max(1, Math.ceil(ratio * 11));
    var ballColors = ["#e9f4e0", "#b2e0ec", "#e43e30"];
    var slots = [
      [-15, -4], [-7, -5], [1, -5], [9, -5], [16, -4],
      [-12, -11], [-4, -12], [4, -12], [12, -11],
      [-7, -18], [4, -18]
    ];
    for (var i = 0; i < visibleCount && i < slots.length; i++) {
      var stStage = upcomingStages && upcomingStages[i] ? upcomingStages[i] : ((i % 3) + 1);
      var col = ballColors[(stStage - 1) % 3];
      ctx.fillStyle = col;
      ctx.strokeStyle = "rgba(65, 88, 95, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(slots[i][0], slots[i][1], 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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

    // 3. 残り10球から実表示 12.5 CSS px で数字併記（残り3球以下は強調配色）
    if (m.showNumber) {
      var isLow3 = remainingBalls <= 3;
      ctx.fillStyle = isLow3 ? "rgba(255, 240, 206, 0.98)" : "rgba(255, 255, 255, 0.96)";
      ctx.strokeStyle = isLow3 ? "#cf741d" : "#5e8f9a";
      ctx.lineWidth = isLow3 ? 2.0 : 1.5;
      drawRoundedRectPath(ctx, -m.pillRect.w * 0.5, -4, m.pillRect.w, m.pillRect.h, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isLow3 ? "#7a3b08" : "#1f343e";
      ctx.font = "800 " + m.fontSizePx + "px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(m.pillText, 0, 6.2);
    }

    ctx.restore();
  }

  /**
   * 投下予備動作（0.45秒）の玉の描画座標を計算（玉かごの数字ラベルと重ならない軌道）
   */
  function getWindupBallBounds(displayBowl, stage, displaySpawnX, windupProgress, bowlScale) {
    var s = bowlScale || 1;
    var r = Kaeru.STAGES[stage].radius * s;
    var startX = Math.max(displayBowl.x0 + r + 4, 86);
    var startY = displayBowl.y0 + Math.max(16, r * 0.85);
    var t = Math.min(1, Math.max(0, windupProgress));
    var ease = 1 - Math.pow(1 - t, 3);
    var cx = startX + (displaySpawnX - startX) * ease;
    var arcLift = Math.sin(ease * Math.PI) * 4;
    var cy = startY + (displayBowl.spawnY - startY) * ease - arcLift;
    var scale = (0.78 + 0.22 * ease) * s;
    var effR = Kaeru.STAGES[stage].radius * scale;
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
   * 投下予備動作（0.45秒）中にジウが玉を鉢の上端へそっと構える演出（表示座標系）
   */
  function drawWindupBall(ctx, displayBowl, stage, displaySpawnX, windupProgress, bowlScale) {
    if (!stage) return;
    var wb = getWindupBallBounds(displayBowl, stage, displaySpawnX, windupProgress, bowlScale);

    ctx.save();
    ctx.fillStyle = "rgba(252, 232, 206, 0.86)";
    ctx.strokeStyle = "rgba(128, 98, 76, 0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(wb.cx - wb.effR * 0.42, wb.cy - wb.effR * 0.55, 5.5, 4.2, -0.35, 0, Math.PI * 2);
    ctx.ellipse(wb.cx + wb.effR * 0.42, wb.cy - wb.effR * 0.55, 5.5, 4.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.translate(wb.cx, wb.cy);
    ctx.scale(wb.scale, wb.scale);
    Kaeru.Jelly.drawBall(ctx, 0, 0, 0, stage, null, {});
    ctx.restore();
  }

  function renderBackgroundLayer(bctx, W, H, displayBowl, envState, nowSec, pose) {
    // 1. ベース背景グラデーション
    var bgGrad = bctx.createLinearGradient(0, 0, 0, H);
    if (envState.chorusDark > 0.01) {
      bgGrad.addColorStop(0, "#1c3638");
      bgGrad.addColorStop(1, "#0f2428");
    } else {
      bgGrad.addColorStop(0, "#e9f3ee");
      bgGrad.addColorStop(1, "#d5e5de");
    }
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, W, H);

    // 2. ジウ全面配置（鉢越しの胴＝ゆっくり大きく／鉢より上の顔・肩＝機敏に連動 SPEC_V2 §7）
    if (jiuReady) {
      var layout = getLayoutParams(W, H);
      var drawW = layout.drawW;
      var drawH = layout.drawH;
      var baseTop = layout.baseTop;

      // 2a. 鉢越し領域（胴体：大きくゆっくり動くのみ → 玉の識別性を保護）
      bctx.save();
      bctx.beginPath();
      bctx.rect(0, displayBowl.y0 - 4, W, H - (displayBowl.y0 - 4));
      bctx.clip();
      var slowX = pose.bodyTurnX * 2.2 + Math.sin(nowSec * 0.9) * 1.1;
      var slowY = pose.breath * 1.3;
      bctx.translate(W * 0.5 + slowX, baseTop + drawH * 0.35 + slowY);
      bctx.drawImage(jiuImg, -drawW * 0.5, -drawH * 0.35, drawW, drawH);
      bctx.fillStyle =
        envState.chorusDark > 0.01
          ? "rgba(12, 34, 38, " + (0.45 * envState.chorusDark) + ")"
          : "rgba(232, 243, 239, 0.24)";
      bctx.fillRect(-drawW * 0.5, -drawH * 0.35, drawW, drawH);
      bctx.restore();

      // 2b. 水鉢より上（顔・肩・頭：視線・頭遅れ上下左右・拍揺れ・傾き・ピンチ前のめり）
      bctx.save();
      bctx.beginPath();
      bctx.rect(0, 0, W, displayBowl.y0 + 2);
      bctx.clip();
      var upperX = pose.headLagX * 5.0 + pose.bodyTurnX * 3.8 + pose.beatSway * 2.2 + pose.flusterJitter;
      var upperY = pose.headLagY * 3.8 + pose.breath * 1.6 + pose.bounceY * 0.7 + pose.pinchLean * 3.2;
      var upperScale = 1.0 + pose.pinchLean * 0.028 + (pose.expression === "rain" ? 0.02 : 0);
      bctx.translate(W * 0.5 + upperX, baseTop + drawH * 0.35 + upperY);
      bctx.rotate(pose.headRot);
      bctx.scale(upperScale, upperScale);
      bctx.drawImage(jiuImg, -drawW * 0.5, -drawH * 0.35, drawW, drawH);
      bctx.fillStyle =
        envState.chorusDark > 0.01
          ? "rgba(12, 34, 38, " + (0.42 * envState.chorusDark) + ")"
          : "rgba(232, 243, 239, 0.16)";
      bctx.fillRect(-drawW * 0.5, -drawH * 0.35, drawW, drawH);
      bctx.restore();

      // 2c. 顔・肩のアニメーションアクセント
      drawUpperBodyAccents(bctx, W, H, layout, pose, nowSec, displayBowl);
    }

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
      bctx.fillStyle = "rgba(110, 192, 242, " + (0.18 + 0.18 * envState.rainTint) + ")";
      bctx.beginPath();
      bctx.moveTo(displayBowl.x0, displayBowl.y1);
      bctx.lineTo(displayBowl.x0, waterY);
      for (var wx = displayBowl.x0; wx <= displayBowl.x1; wx += 16) {
        var wave = Math.sin(wx * 0.045 + nowSec * 5.2) * 3.0;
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
          var rw = Math.sin(rx * 0.05 + nowSec * 5.2) * 3.0;
          if (rx === displayBowl.x0) bctx.moveTo(rx, waterY + rw);
          else bctx.lineTo(rx, waterY + rw);
        }
        bctx.stroke();
      }
    }

    bctx.restore();
  }

  function drawBackground(ctx, W, H, displayBowl, envState, nowSec, nowMs) {
    var ms = typeof nowMs === "number" ? nowMs : nowSec * 1000;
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

    var bgKey =
      (jiuReady ? "1" : "0") +
      "|" +
      (envState.chorusDark > 0.01 ? "C" : envState.encore ? "E" : envState.rainActive ? "R" : "N") +
      "|" +
      pose.expression +
      "|" +
      pose.tier +
      "|" +
      W +
      "x" +
      H;

    // オフスクリーン30fps目安（33ms間隔）で背景ジウを再生成（再生成と毎フレーム合成を別計測）
    if (bgDirty || bgKey !== lastBgKey || ms - lastBgRenderMs >= 33) {
      var t0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, W, H);
      renderBackgroundLayer(bgCtx, W, H, displayBowl, envState, nowSec, pose);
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

  Kaeru.Jiu = {
    reset: function (speechEl) {
      Kaeru.JiuAnim.reset(speechEl);
      markBgDirty();
    },
    drawBackground: drawBackground,
    drawBallBasket: drawBallBasket,
    drawWindupBall: drawWindupBall,
    getBallBasketMetrics: getBallBasketMetrics,
    getWindupBallBounds: getWindupBallBounds,
    drawRoundedRectPath: drawRoundedRectPath,
    getFaceBounds: getFaceBounds,
    getLastRenderMetrics: function () { return Object.assign({}, lastRenderMetrics); },
    markBgDirty: markBgDirty,
    getBgRenderCount: function () { return bgRenderCount; },
    perfStats: perfStats,
    isImageReady: function () { return jiuReady; },
    getImage: function () { return jiuImg; }
  };
})(window);
