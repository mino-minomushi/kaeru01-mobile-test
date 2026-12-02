(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 模様玉スプライト＋カエル透過PNGローダー（SPEC_V2 §2 / SPEC_FINAL §9 踏襲）
   * - 模様玉は同期で即生成し、カエル絵の読み込みを1手目の前提にしない
   * - NEXT 2個表示用ヘルパー（drawNextTwoToCanvas）を追加
   */
  var ballSprites = {};
  var circularBallSprites = {};
  var mossSprites = {}; // hp (2 or 1) -> full canvas
  var circularMossSprites = {}; // hp (2 or 1) -> circular canvas
  var simpleIcons = {};
  var frogImages = {};
  var frogLoaded = {};

  function makeCanvas(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  /** 段階ごとの模様玉（@2x 解像度、1.26倍変形時も端が透けないフルブリード模様） */
  function buildPatternBallSprite(stage, d) {
    var scale = 2;
    var size = d * scale;
    var c = makeCanvas(size, size);
    var ctx = c.getContext("2d");
    var rnd = Kaeru.mulberry32(stage * 977 + d * 31);

    ctx.save();

    if (stage === 1) {
      ctx.fillStyle = "#e9f4e0";
      ctx.fillRect(0, 0, size, size);
      var eggs = [
        [0.34, 0.40, 0.15],
        [0.59, 0.34, 0.13],
        [0.48, 0.62, 0.16],
        [0.70, 0.58, 0.11]
      ];
      for (var i = 0; i < eggs.length; i++) {
        var cx = eggs[i][0] * size;
        var cy = eggs[i][1] * size;
        var rr = eggs[i][2] * size;
        ctx.fillStyle = "#faf6dc";
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#5a5a50";
        ctx.beginPath();
        ctx.arc(cx, cy, rr * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage === 2) {
      ctx.fillStyle = "#b2e0ec";
      ctx.fillRect(0, 0, size, size);
      var tx = size * 0.40;
      var ty = size * 0.47;
      ctx.fillStyle = "#42524c";
      ctx.beginPath();
      ctx.ellipse(tx, ty, size * 0.21, size * 0.16, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#42524c";
      ctx.lineWidth = Math.max(4, size * 0.075);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tx + size * 0.15, ty);
      for (var k = 1; k <= 12; k++) {
        var t = k / 12;
        var px = tx + size * 0.15 + t * size * 0.35;
        var py = ty + Math.sin(t * 5.4) * size * 0.08 + t * size * 0.08;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (stage === 3) {
      ctx.fillStyle = "#e43e30";
      ctx.fillRect(0, 0, size, size);
      var count3 = Math.max(5, Math.floor(d / 8));
      for (var s3 = 0; s3 < count3; s3++) {
        var x3 = (0.16 + rnd() * 0.68) * size;
        var y3 = (0.16 + rnd() * 0.68) * size;
        var r3 = (0.055 + rnd() * 0.05) * size;
        ctx.fillStyle = "#8f1b24";
        ctx.beginPath();
        ctx.arc(x3, y3, r3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage === 4) {
      ctx.fillStyle = "#f5c81e";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#1e1e1e";
      var bands = [-0.22, 0.18, 0.56];
      for (var b = 0; b < bands.length; b++) {
        var y0 = bands[b] * size;
        ctx.beginPath();
        ctx.moveTo(0, y0 + size * 0.18);
        ctx.lineTo(size, y0);
        ctx.lineTo(size, y0 + size * 0.22);
        ctx.lineTo(0, y0 + size * 0.40);
        ctx.closePath();
        ctx.fill();
      }
    } else if (stage === 5) {
      ctx.fillStyle = "#eee4cd";
      ctx.fillRect(0, 0, size, size);
      var spots5 = [
        [0.29, 0.31, 0.24],
        [0.68, 0.54, 0.28],
        [0.37, 0.74, 0.21],
        [0.78, 0.21, 0.16]
      ];
      ctx.fillStyle = "#8a6642";
      for (var m = 0; m < spots5.length; m++) {
        ctx.beginPath();
        ctx.ellipse(
          spots5[m][0] * size,
          spots5[m][1] * size,
          spots5[m][2] * size,
          spots5[m][2] * size * 0.8,
          0.2 * m,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else if (stage === 6) {
      ctx.fillStyle = "#2e6fe8";
      ctx.fillRect(0, 0, size, size);
      var spots6 = [
        [0.26, 0.28, 0.11],
        [0.45, 0.34, 0.13],
        [0.34, 0.49, 0.12],
        [0.64, 0.24, 0.08],
        [0.72, 0.52, 0.11],
        [0.54, 0.72, 0.10],
        [0.24, 0.74, 0.09],
        [0.78, 0.76, 0.07]
      ];
      ctx.fillStyle = "#141a30";
      for (var c6 = 0; c6 < spots6.length; c6++) {
        ctx.beginPath();
        ctx.arc(spots6[c6][0] * size, spots6[c6][1] * size, spots6[c6][2] * size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage === 7) {
      ctx.fillStyle = "#58b13c";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "#f5f0d2";
      ctx.lineWidth = Math.max(4, size * 0.065);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(size * 0.15, size * 0.42, size * 0.38, -0.75, 0.95);
      ctx.stroke();

      var ex = size * 0.61;
      var ey = size * 0.35;
      var er = size * 0.18;
      ctx.fillStyle = "#d63028";
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#191919";
      ctx.beginPath();
      ctx.ellipse(ex, ey, er * 0.36, er * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return c;
  }

  /** v3.1 苔玉スプライト（コード描画・目なし・苔の質感＋小さな芽／耐久1で睡蓮のつぼみ） */
  function buildMossBallSprite(d, hp) {
    var scale = 2;
    var size = d * scale;
    var c = makeCanvas(size, size);
    var ctx = c.getContext("2d");
    var rnd = Kaeru.mulberry32(hp === 1 ? 314159 : 271828);

    ctx.save();
    // 深い苔緑ベース
    var grad = ctx.createRadialGradient(size * 0.38, size * 0.36, size * 0.08, size * 0.5, size * 0.5, size * 0.62);
    grad.addColorStop(0, hp === 1 ? "#678e4e" : "#5e8645");
    grad.addColorStop(0.55, "#426835");
    grad.addColorStop(1, "#2a4723");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 苔の繊維・粒質感（色覚非依存の質感対比）
    var tuftColors = ["#325229", "#557d40", "#6f9952", "#2b4523", "#7aa65a"];
    for (var i = 0; i < 42; i++) {
      var tx = (0.08 + rnd() * 0.84) * size;
      var ty = (0.08 + rnd() * 0.84) * size;
      var tr = (0.032 + rnd() * 0.058) * size;
      ctx.fillStyle = tuftColors[i % tuftColors.length];
      ctx.globalAlpha = 0.55 + rnd() * 0.35;
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 細かい苔糸の筋
    ctx.strokeStyle = "rgba(150, 198, 112, 0.36)";
    ctx.lineWidth = Math.max(1.5, size * 0.02);
    for (var s = 0; s < 14; s++) {
      var sx = (0.15 + rnd() * 0.7) * size;
      var sy = (0.15 + rnd() * 0.7) * size;
      var ang = rnd() * Math.PI * 2;
      var len = size * (0.06 + rnd() * 0.06);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctx.stroke();
    }

    if (hp === 1) {
      // 耐久1（ほころび）：ほころびの裂け目から白〜薄桃色の睡蓮のつぼみがのぞく
      ctx.fillStyle = "rgba(38, 60, 30, 0.55)";
      ctx.beginPath();
      ctx.ellipse(size * 0.5, size * 0.52, size * 0.24, size * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();

      // 外側がく片
      ctx.fillStyle = "#5c8c42";
      ctx.beginPath();
      ctx.ellipse(size * 0.40, size * 0.54, size * 0.12, size * 0.07, -0.45, 0, Math.PI * 2);
      ctx.ellipse(size * 0.60, size * 0.54, size * 0.12, size * 0.07, 0.45, 0, Math.PI * 2);
      ctx.fill();

      // 薄桃色のつぼみ花びら（左・右・中央）
      ctx.fillStyle = "#f9c6d4";
      ctx.beginPath();
      ctx.ellipse(size * 0.44, size * 0.45, size * 0.095, size * 0.16, -0.28, 0, Math.PI * 2);
      ctx.ellipse(size * 0.56, size * 0.45, size * 0.095, size * 0.16, 0.28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fff4f7";
      ctx.beginPath();
      ctx.ellipse(size * 0.5, size * 0.42, size * 0.095, size * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(218, 128, 152, 0.72)";
      ctx.lineWidth = Math.max(1.6, size * 0.022);
      ctx.beginPath();
      ctx.ellipse(size * 0.5, size * 0.42, size * 0.095, size * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // 耐久2（通常）：小さな若葉の芽（目なし）
      ctx.strokeStyle = "#8bc34a";
      ctx.lineWidth = Math.max(2.6, size * 0.036);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.58);
      ctx.quadraticCurveTo(size * 0.5, size * 0.44, size * 0.48, size * 0.38);
      ctx.stroke();

      ctx.fillStyle = "#9fd85b";
      ctx.beginPath();
      ctx.ellipse(size * 0.41, size * 0.37, size * 0.11, size * 0.06, -0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#84c445";
      ctx.beginPath();
      ctx.ellipse(size * 0.58, size * 0.40, size * 0.10, size * 0.055, 0.48, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return c;
  }

  function buildCircularBallSprite(fullSprite) {
    var size = fullSprite.width;
    var r = size / 2;
    var c = makeCanvas(size, size);
    var ctx = c.getContext("2d");
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(fullSprite, 0, 0, size, size);
    ctx.restore();
    return c;
  }

  function buildSimpleCreatureIcon(stage) {
    var size = 96;
    var c = makeCanvas(size, size);
    var ctx = c.getContext("2d");

    if (stage === 1) {
      ctx.fillStyle = "rgba(236, 248, 226, 0.96)";
      ctx.strokeStyle = "#6c877a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(48, 48, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff8cf";
      ctx.beginPath();
      ctx.arc(48, 48, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#485247";
      ctx.beginPath();
      ctx.arc(48, 48, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage === 2) {
      ctx.strokeStyle = "#435852";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(52, 48);
      ctx.quadraticCurveTo(70, 36, 84, 52);
      ctx.stroke();

      ctx.fillStyle = "#526a63";
      ctx.beginPath();
      ctx.ellipse(38, 48, 20, 15, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(29, 43, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c2422";
      ctx.beginPath();
      ctx.arc(28, 43, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  function drawSingleMiniBall(ctx, cx, cy, d, stage, alpha) {
    var isMoss = Kaeru.isMossStage && Kaeru.isMossStage(stage);
    var sprite = isMoss
      ? (circularMossSprites[2] || mossSprites[2])
      : (circularBallSprites[stage] || ballSprites[stage]);
    if (!sprite) return;
    ctx.save();
    ctx.globalAlpha = alpha !== undefined ? alpha : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, d * 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sprite, cx - d * 0.5, cy - d * 0.5, d, d);
    ctx.fillStyle = isMoss ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 255, 255, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cx - d * 0.16, cy - d * 0.24, d * 0.17, d * 0.1, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha !== undefined ? alpha : 1;
    ctx.strokeStyle = isMoss ? "rgba(38, 64, 34, 0.94)" : stage <= 2 ? "rgba(46, 66, 72, 0.94)" : "rgba(65, 88, 95, 0.88)";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(cx, cy, d * 0.5 + 0.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isMoss ? "rgba(218, 240, 195, 0.88)" : "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, d * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  Kaeru.Sprites = {
    initSync: function () {
      for (var s = 1; s <= 7; s++) {
        ballSprites[s] = buildPatternBallSprite(s, Kaeru.STAGES[s].diameter);
        circularBallSprites[s] = buildCircularBallSprite(ballSprites[s]);
      }
      var mossD = (Kaeru.MOSS_SPEC && Kaeru.MOSS_SPEC.diameter) || 52;
      mossSprites[2] = buildMossBallSprite(mossD, 2);
      mossSprites[1] = buildMossBallSprite(mossD, 1);
      circularMossSprites[2] = buildCircularBallSprite(mossSprites[2]);
      circularMossSprites[1] = buildCircularBallSprite(mossSprites[1]);
      ballSprites[Kaeru.MOSS_STAGE] = mossSprites[2];
      circularBallSprites[Kaeru.MOSS_STAGE] = circularMossSprites[2];
      simpleIcons[1] = buildSimpleCreatureIcon(1);
      simpleIcons[2] = buildSimpleCreatureIcon(2);
    },
    preloadFrogs: function () {
      for (var s = 3; s <= 7; s++) {
        (function (stage) {
          var src = Kaeru.STAGES[stage].frogSrc;
          if (!src) return;
          var img = new Image();
          img.onload = function () {
            frogLoaded[stage] = true;
          };
          img.src = src;
          frogImages[stage] = img;
        })(s);
      }
    },
    getBallSprite: function (stage, mossHp) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
        var hpKey = mossHp === 1 ? 1 : 2;
        return mossSprites[hpKey] || mossSprites[2] || null;
      }
      return ballSprites[stage] || null;
    },
    getCircularBallSprite: function (stage, mossHp) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
        var hpKey = mossHp === 1 ? 1 : 2;
        return circularMossSprites[hpKey] || circularMossSprites[2] || null;
      }
      return circularBallSprites[stage] || null;
    },
    getCreatureDrawable: function (stage) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) {
        return circularMossSprites[2] || mossSprites[2];
      }
      if (stage <= 2) return simpleIcons[stage];
      if (frogLoaded[stage] && frogImages[stage]) return frogImages[stage];
      return circularBallSprites[stage] || ballSprites[stage];
    },
    isFrogImageReady: function (stage) {
      if (Kaeru.isMossStage && Kaeru.isMossStage(stage)) return true;
      if (stage <= 2) return true;
      return !!frogLoaded[stage];
    },
    drawSingleMiniBall: drawSingleMiniBall,
    drawMiniBallToCanvas: function (canvas, stage) {
      if (!canvas) return;
      var ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!stage) return;
      var d = Math.min(canvas.width, canvas.height) - 6;
      drawSingleMiniBall(ctx, canvas.width * 0.5, canvas.height * 0.5, d, stage, 1);
    },
    /** NEXT 2個先表示（SPEC_V2 §3, §10 / v3.1苔玉対応） */
    drawNextTwoToCanvas: function (canvas, stage1, stage2) {
      if (!canvas) return;
      var ctx = canvas.getContext("2d");
      var w = canvas.width;
      var h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (stage1) {
        var d1 = stage1 === 1 ? 20 : stage1 === 2 ? 23 : 26;
        drawSingleMiniBall(ctx, w * 0.32, h * 0.52, d1, stage1, 1.0);
      }
      if (stage2) {
        // 小さな矢印ドット
        ctx.fillStyle = "rgba(110, 145, 155, 0.55)";
        ctx.beginPath();
        ctx.arc(w * 0.56, h * 0.52, 1.8, 0, Math.PI * 2);
        ctx.fill();

        var d2 = stage2 === 1 ? 15 : stage2 === 2 ? 18 : 20;
        drawSingleMiniBall(ctx, w * 0.78, h * 0.54, d2, stage2, 0.88);
      }
    }
  };
})(window);
