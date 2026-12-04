(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 玉のプルンプルン感と光沢（SPEC_V2 §4 / SPEC_FINAL §6.8）
   * - 物理は止まる、見た目は3〜4回たゆたって揺れる
   * - 同時バネ揺れ上限 MAX_ACTIVE_JELLY = 20
   * - 誘導中の進行方向つぶれ、警戒線超過時の責めない小刻み震えに対応
   */
  var NUM_PTS = 24;
  var COS_TABLE = new Float32Array(NUM_PTS);
  var SIN_TABLE = new Float32Array(NUM_PTS);
  var ANGLE_TABLE = new Float32Array(NUM_PTS);
  for (var i = 0; i < NUM_PTS; i++) {
    var a = (i / NUM_PTS) * Math.PI * 2;
    ANGLE_TABLE[i] = a;
    COS_TABLE[i] = Math.cos(a);
    SIN_TABLE[i] = Math.sin(a);
  }

  var MAX_ACTIVE_JELLY = 20;
  var MAX_DEFORM_VEL = 5.2;
  var SUB_DT = 1 / 120;
  var pxBuf = new Float32Array(NUM_PTS);
  var pyBuf = new Float32Array(NUM_PTS);

  var backCaches = {};
  var frontCaches = {};
  var perfStats = {
    restingDraws: 0,
    deformedDraws: 0,
    clipOps: 0,
    lastActiveSpringCount: 0,
    totalRestingDraws: 0,
    totalDeformedDraws: 0,
    totalClipOps: 0,
    totalBallDrawMs: 0,
    resetFrame: function () {
      this.restingDraws = 0;
      this.deformedDraws = 0;
      this.clipOps = 0;
    },
    resetTotals: function () {
      this.totalRestingDraws = 0;
      this.totalDeformedDraws = 0;
      this.totalClipOps = 0;
      this.totalBallDrawMs = 0;
    }
  };

  function makeOffscreen(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function ensureStageCaches(stage) {
    var cacheKey = String(stage);
    if (backCaches[cacheKey] && frontCaches[cacheKey]) return;
    var st = Kaeru.getBallSpec(stage);
    var isMoss = !!(st && st.isMoss);
    var r = st.radius;
    var d = st.diameter;
    var scale = 2;

    var pad = 8;
    var bw = (d + pad * 2) * scale;
    var bc = makeOffscreen(bw, bw);
    var bctx = bc.getContext("2d");
    var bcx = bw * 0.5;
    bctx.scale(scale, scale);
    var bcenter = bcx / scale;

    bctx.fillStyle = "rgba(50, 82, 92, 0.22)";
    bctx.beginPath();
    bctx.ellipse(bcenter + 2, bcenter + 4, r * 0.92, r * 0.88, 0, 0, Math.PI * 2);
    bctx.fill();

    bctx.strokeStyle = isMoss ? "rgba(38, 64, 34, 0.94)" : stage <= 2 ? "rgba(46, 66, 72, 0.96)" : "rgba(68, 92, 98, 0.85)";
    bctx.lineWidth = isMoss ? 5.8 : stage <= 2 ? 7.0 : 5.4;
    bctx.beginPath();
    bctx.arc(bcenter, bcenter, r, 0, Math.PI * 2);
    bctx.stroke();

    bctx.strokeStyle = isMoss ? "rgba(218, 240, 195, 0.86)" : "rgba(255, 255, 255, 0.94)";
    bctx.lineWidth = 3.0;
    bctx.beginPath();
    bctx.arc(bcenter, bcenter, r, 0, Math.PI * 2);
    bctx.stroke();

    bctx.fillStyle = st.color;
    bctx.beginPath();
    bctx.arc(bcenter, bcenter, r, 0, Math.PI * 2);
    bctx.fill();
    backCaches[cacheKey] = { canvas: bc, pad: pad, size: d + pad * 2 };

    var fpad = 2;
    var fw = (d + fpad * 2) * scale;
    var fc = makeOffscreen(fw, fw);
    var fctx = fc.getContext("2d");
    fctx.scale(scale, scale);
    var fcenter = (d + fpad * 2) * 0.5;
    fctx.beginPath();
    fctx.arc(fcenter, fcenter, r, 0, Math.PI * 2);
    fctx.clip();

    var rimShade = fctx.createRadialGradient(
      fcenter - r * 0.28,
      fcenter - r * 0.3,
      r * 0.25,
      fcenter,
      fcenter,
      r * 1.08
    );
    rimShade.addColorStop(0, "rgba(255, 255, 255, 0.0)");
    rimShade.addColorStop(0.72, "rgba(0, 20, 35, 0.03)");
    rimShade.addColorStop(1, isMoss ? "rgba(18, 36, 16, 0.28)" : "rgba(18, 42, 54, 0.20)");
    fctx.fillStyle = rimShade;
    fctx.fillRect(fcenter - r * 1.2, fcenter - r * 1.2, r * 2.4, r * 2.4);

    fctx.fillStyle = isMoss ? "rgba(245, 255, 232, 0.22)" : "rgba(255, 255, 255, 0.46)";
    fctx.beginPath();
    fctx.ellipse(fcenter - r * 0.3, fcenter - r * 0.42, r * 0.36, r * 0.19, -0.45, 0, Math.PI * 2);
    fctx.fill();

    fctx.fillStyle = isMoss ? "rgba(245, 255, 232, 0.38)" : "rgba(255, 255, 255, 0.72)";
    fctx.beginPath();
    fctx.arc(fcenter - r * 0.52, fcenter - r * 0.2, Math.max(1.6, r * 0.09), 0, Math.PI * 2);
    fctx.fill();

    frontCaches[cacheKey] = { canvas: fc, pad: fpad, size: d + fpad * 2 };
  }

  function createJellyState(stage, spawnBounce) {
    var spec = Kaeru.getBallSpec(stage);
    var ampScale = (spec && spec.wobbleAmpScale) || 1.0;
    return {
      stage: stage,
      isMoss: !!(spec && spec.isMoss),
      ampScale: ampScale,
      axisAngle: 0,
      deform: 0,
      deformVel: 0,
      popScale: spawnBounce ? 0.24 * ampScale : 0,
      popVel: 0,
      guideLean: 0, // -1..+1 誘導中の進行方向への軽いつぶれ
      contacts: [],
      peekAlpha: 0,
      peekTimer: 0,
      chorusReveal: false,
      chorusPhaseOffset: Math.random() * Math.PI * 2,
      chorusBounceAmp: 0
    };
  }

  function triggerSquash(jelly, axisAngle, strength) {
    if (!jelly) return;
    var scaled = strength * (jelly.ampScale || 1.0);
    if (Math.abs(scaled) >= Math.abs(jelly.deform) * 0.45) {
      jelly.axisAngle = axisAngle;
    }
    var maxDef = 0.24 * (jelly.ampScale || 1.0);
    var clamped = Math.max(-maxDef, Math.min(maxDef, scaled));
    jelly.deform = Math.max(-maxDef, Math.min(maxDef, jelly.deform - clamped * 0.65));
    jelly.deformVel = Math.max(-MAX_DEFORM_VEL, Math.min(MAX_DEFORM_VEL, jelly.deformVel - clamped * 9.0));
  }

  function triggerPopBounce(jelly, amp) {
    if (!jelly) return;
    var scaled = (amp || 0.18) * (jelly.ampScale || 1.0);
    jelly.popScale = Math.max(jelly.popScale, scaled);
  }

  function isSpringActive(j) {
    return (
      Math.abs(j.deform) > 0.0015 ||
      Math.abs(j.deformVel) > 0.01 ||
      Math.abs(j.popScale) > 0.0015 ||
      Math.abs(j.popVel) > 0.01
    );
  }

  function stepSingleSpring(j, st, h) {
    var acc = -st.springK * j.deform - st.springDamp * j.deformVel;
    j.deformVel += acc * h;
    if (j.deformVel > MAX_DEFORM_VEL) j.deformVel = MAX_DEFORM_VEL;
    else if (j.deformVel < -MAX_DEFORM_VEL) j.deformVel = -MAX_DEFORM_VEL;
    j.deform += j.deformVel * h;
    if (j.deform > 0.26) j.deform = 0.26;
    else if (j.deform < -0.26) j.deform = -0.26;

    if (Math.abs(j.popScale) > 0.0005 || Math.abs(j.popVel) > 0.002) {
      var popK = st.springK * 1.15;
      var popD = 2 * 0.24 * Math.sqrt(popK);
      var pAcc = -popK * j.popScale - popD * j.popVel;
      j.popVel += pAcc * h;
      j.popScale += j.popVel * h;
    }
  }

  function clearContacts(bodies) {
    for (var i = 0; i < bodies.length; i++) {
      var j = bodies[i].jelly;
      if (j && j.contacts.length > 0) {
        j.contacts.length = 0;
      }
    }
  }

  function stepJellyList(bodies, dt) {
    var activeList = [];
    for (var i = 0; i < bodies.length; i++) {
      var j = bodies[i].jelly;
      if (!j) continue;

      if (j.peekTimer > 0) {
        j.peekTimer = Math.max(0, j.peekTimer - dt);
        j.peekAlpha = Math.min(1, j.peekTimer / 0.16);
      } else if (j.peekAlpha > 0) {
        j.peekAlpha = Math.max(0, j.peekAlpha - dt * 4);
      }

      if (Math.abs(j.guideLean) > 0.002 && !bodies[i].isGuided) {
        j.guideLean *= Math.pow(0.04, dt);
        if (Math.abs(j.guideLean) < 0.004) j.guideLean = 0;
      }

      if (isSpringActive(j)) {
        var energy = Math.abs(j.deform) + Math.abs(j.popScale) + Math.abs(j.deformVel) * 0.04;
        activeList.push({ jelly: j, energy: energy });
      }
    }

    if (activeList.length > MAX_ACTIVE_JELLY) {
      activeList.sort(function (a, b) { return b.energy - a.energy; });
      for (var s = MAX_ACTIVE_JELLY; s < activeList.length; s++) {
        var stopped = activeList[s].jelly;
        stopped.deform = 0;
        stopped.deformVel = 0;
        stopped.popScale = 0;
        stopped.popVel = 0;
      }
      activeList.length = MAX_ACTIVE_JELLY;
    }

    perfStats.lastActiveSpringCount = activeList.length;
    if (dt <= 0 || activeList.length === 0) return;

    var subSteps = Math.max(1, Math.min(12, Math.round(dt / SUB_DT)));
    var h = dt / subSteps;

    for (var k = 0; k < activeList.length; k++) {
      var jActive = activeList[k].jelly;
      var st = Kaeru.getBallSpec(jActive.stage);
      if (!st) continue;
      for (var step = 0; step < subSteps; step++) {
        stepSingleSpring(jActive, st, h);
      }
      if (Math.abs(jActive.deform) < 0.001 && Math.abs(jActive.deformVel) < 0.008) {
        jActive.deform = 0;
        jActive.deformVel = 0;
      }
      if (Math.abs(jActive.popScale) < 0.001 && Math.abs(jActive.popVel) < 0.008) {
        jActive.popScale = 0;
        jActive.popVel = 0;
      }
    }
  }

  function addContactDent(jelly, worldAngle, depthRatio) {
    if (!jelly) return;
    var scaledDepth = depthRatio * (jelly.ampScale || 1.0);
    var d = Math.max(0, Math.min(0.13, scaledDepth));
    if (d < 0.012) return;
    for (var i = 0; i < jelly.contacts.length; i++) {
      if (Math.abs(angleDiff(jelly.contacts[i].angle, worldAngle)) < 0.35) {
        if (d > jelly.contacts[i].depth) {
          jelly.contacts[i].depth = d;
          jelly.contacts[i].angle = worldAngle;
        }
        return;
      }
    }
    if (jelly.contacts.length >= 4) {
      var minIdx = 0;
      for (var k = 1; k < jelly.contacts.length; k++) {
        if (jelly.contacts[k].depth < jelly.contacts[minIdx].depth) minIdx = k;
      }
      if (d > jelly.contacts[minIdx].depth) {
        jelly.contacts[minIdx] = { angle: worldAngle, depth: d };
      }
      return;
    }
    jelly.contacts.push({ angle: worldAngle, depth: d });
  }

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function computeDeformedVertices(r, jelly) {
    var contacts = jelly ? jelly.contacts : null;
    var deform = jelly ? jelly.deform : 0;
    var axisAngle = jelly ? jelly.axisAngle : 0;
    var pop = jelly ? jelly.popScale : 0;
    var lean = jelly ? jelly.guideLean || 0 : 0;

    // 誘導中は進行方向に少しつぶれる（REVIEW9 §2）
    if (Math.abs(lean) > 0.02 && Math.abs(deform) < 0.02) {
      axisAngle = lean > 0 ? 0.18 : Math.PI - 0.18;
      deform = -Math.min(0.085, Math.abs(lean) * 0.085);
    }

    var scaleAlong = Math.max(0.76, Math.min(1.26, 1 + deform + pop));
    var scalePerp = Math.max(0.76, Math.min(1.26, 1 - deform + pop * 0.9));
    var cosAxis = Math.cos(axisAngle);
    var sinAxis = Math.sin(axisAngle);

    for (var i = 0; i < NUM_PTS; i++) {
      var ux = COS_TABLE[i];
      var uy = SIN_TABLE[i];

      var lx = ux * cosAxis + uy * sinAxis;
      var ly = -ux * sinAxis + uy * cosAxis;
      lx *= scaleAlong;
      ly *= scalePerp;
      var wx = lx * cosAxis - ly * sinAxis;
      var wy = lx * sinAxis + ly * cosAxis;

      var dent = 0;
      if (contacts && contacts.length > 0) {
        var ang = ANGLE_TABLE[i];
        for (var c = 0; c < contacts.length; c++) {
          var diff = angleDiff(ang, contacts[c].angle);
          if (Math.abs(diff) < 0.85) {
            var w = Math.cos((diff / 0.85) * (Math.PI * 0.5));
            dent += contacts[c].depth * w * w;
          }
        }
      }
      var rad = r * (1 - Math.min(0.16, dent));
      pxBuf[i] = wx * rad;
      pyBuf[i] = wy * rad;
    }
  }

  function tracePathFromBuf(target) {
    target.moveTo((pxBuf[NUM_PTS - 1] + pxBuf[0]) * 0.5, (pyBuf[NUM_PTS - 1] + pyBuf[0]) * 0.5);
    for (var p = 0; p < NUM_PTS; p++) {
      var next = (p + 1) % NUM_PTS;
      var mx = (pxBuf[p] + pxBuf[next]) * 0.5;
      var my = (pyBuf[p] + pyBuf[next]) * 0.5;
      target.quadraticCurveTo(pxBuf[p], pyBuf[p], mx, my);
    }
    target.closePath();
  }

  function buildDeformedPath(r, jelly) {
    computeDeformedVertices(r, jelly);
    if (typeof Path2D === "function") {
      var path = new Path2D();
      tracePathFromBuf(path);
      return path;
    }
    return null;
  }

  function computeBeatWobble(beatPhase, bodyId, beatWobbleScale, beatAmp) {
    if (!beatWobbleScale || beatWobbleScale <= 0 || beatPhase === undefined || beatPhase === null) {
      return { scaleX: 1, scaleY: 1, wobble: 0 };
    }
    var amp = typeof beatAmp === "number" && isFinite(beatAmp) ? Math.max(0, beatAmp) : 1.0;
    var bPhase = beatPhase * Math.PI * 2 + ((bodyId || 1) * 0.55);
    var baseAmp = 0.014;
    var w = Math.sin(bPhase) * baseAmp * beatWobbleScale * amp;
    return {
      scaleX: 1 + w,
      scaleY: 1 - w,
      wobble: w
    };
  }

  function drawBall(ctx, x, y, angle, stage, jelly, opts) {
    var st = Kaeru.getBallSpec(stage);
    if (!st) return;
    var isMoss = !!st.isMoss;
    var mossHp = isMoss ? (opts && opts.mossHp === 1 ? 1 : 2) : 0;
    var r = st.radius;
    var d = st.diameter;
    var ampScale = (jelly && jelly.ampScale) || st.wobbleAmpScale || 1.0;
    var isChorus = !isMoss && !!(jelly && jelly.chorusReveal);
    var bounceY = 0;
    if (isChorus && opts && opts.chorusBeatPhase !== undefined) {
      bounceY = -Math.abs(Math.sin(opts.chorusBeatPhase)) * Math.min(12, r * 0.26);
    } else if (opts && opts.shortChorusActive && opts.shortChorusPhase !== undefined) {
      bounceY = -Math.abs(Math.sin(opts.shortChorusPhase + ((opts.bodyId || 1) * 0.4))) * Math.min(7, r * 0.16) * ampScale;
    }

    // 警戒線超過時の小刻みな震え（責める色は使わない）＋苔玉風化前兆（残り10球未満）の微揺れ
    var trembleX = 0;
    var trembleY = 0;
    if (opts && opts.trembleRatio > 0) {
      var tPhase = (opts.nowSec || 0) * 44 + (opts.bodyId || 1) * 2.7;
      var amp = 0.8 + Math.min(1, opts.trembleRatio) * 1.4;
      trembleX = Math.sin(tPhase) * amp;
      trembleY = Math.cos(tPhase * 1.3) * amp * 0.5;
    } else if (isMoss && opts && opts.mossWeatherOmen) {
      var wPhase = (opts.nowSec || 0) * 18 + (opts.bodyId || 1) * 3.1;
      trembleX = Math.sin(wPhase) * 0.75;
      trembleY = Math.cos(wPhase * 1.2) * 0.45;
    }

    ctx.save();
    ctx.translate(x + trembleX, y + bounceY + trembleY);

    // BGMの拍に合わせた見た目だけの揺れ（苔玉は通常比0.5倍に控えめ・曲切替中はbeatAmpで連続補間）
    if (!isChorus && opts && opts.beatWobbleScale > 0 && opts.beatPhase !== undefined) {
      var bw = computeBeatWobble(opts.beatPhase, opts.bodyId, opts.beatWobbleScale * ampScale, opts.beatAmp);
      if (Math.abs(bw.wobble) > 1e-5) {
        ctx.scale(bw.scaleX, bw.scaleY);
      }
    }

    // 1. 大合唱／カーテンコール時の正体開示（苔玉は対象外）
    if (isChorus) {
      var drawable = Kaeru.Sprites.getCreatureDrawable(stage);
      ctx.fillStyle = "rgba(255, 250, 220, 0.25)";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.fill();

      if (drawable) {
        var cw = drawable.width || d;
        var ch = drawable.height || d;
        var fit = (d * 1.18) / Math.max(cw, ch);
        var dw = cw * fit;
        var dh = ch * fit;
        ctx.drawImage(drawable, -dw * 0.5, -dh * 0.5, dw, dh);
      }
      ctx.restore();
      return;
    }

    ensureStageCaches(stage);
    var cacheKey = String(stage);
    var backCache = backCaches[cacheKey];
    var frontCache = frontCaches[cacheKey];
    var circSprite = Kaeru.Sprites.getCircularBallSprite(stage, mossHp);
    var fullSprite = Kaeru.Sprites.getBallSprite(stage, mossHp);

    var isDeformed =
      jelly &&
      (Math.abs(jelly.deform) >= 0.002 ||
        Math.abs(jelly.popScale) >= 0.002 ||
        Math.abs(jelly.guideLean || 0) >= 0.02 ||
        (jelly.contacts && jelly.contacts.length > 0));
    var hasPeek = !isMoss && jelly && jelly.peekAlpha > 0.02;
    var hasRainGlow = !isMoss && opts && opts.rainbowGlow;
    var isGuidedHighlight = opts && opts.isGuided;
    var hasMossOmen = isMoss && opts && opts.mossWeatherOmen;

    // 2. 静止玉の高速キャッシュ経路
    if (!isDeformed && !hasPeek && !hasRainGlow && !isGuidedHighlight && !hasMossOmen && circSprite) {
      var bt0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
      perfStats.restingDraws++;
      perfStats.totalRestingDraws++;
      var bOff = backCache.size * 0.5;
      ctx.drawImage(backCache.canvas, -bOff, -bOff, backCache.size, backCache.size);
      ctx.save();
      ctx.rotate(angle || 0);
      ctx.drawImage(circSprite, -r, -r, d, d);
      ctx.restore();
      var fOff = frontCache.size * 0.5;
      ctx.drawImage(frontCache.canvas, -fOff, -fOff, frontCache.size, frontCache.size);
      ctx.restore();
      var bt1 = typeof performance !== "undefined" && performance.now ? performance.now() : bt0;
      perfStats.totalBallDrawMs += Math.max(0, bt1 - bt0);
      return;
    }

    var dt0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
    perfStats.deformedDraws++;
    perfStats.totalDeformedDraws++;

    // 誘導中の玉には柔らかな水色の後光
    if (isGuidedHighlight) {
      ctx.fillStyle = "rgba(180, 238, 250, 0.28)";
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasMossOmen) {
      ctx.globalAlpha = 0.84 + Math.sin((opts.nowSec || 0) * 10) * 0.12;
    }

    ctx.fillStyle = "rgba(50, 82, 92, 0.22)";
    ctx.beginPath();
    ctx.ellipse(2, 4, r * 0.92, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    var path = buildDeformedPath(r, jelly);
    if (!path) {
      ctx.beginPath();
      tracePathFromBuf(ctx);
    }

    ctx.strokeStyle = isMoss ? "rgba(38, 64, 34, 0.94)" : stage <= 2 ? "rgba(46, 66, 72, 0.96)" : "rgba(68, 92, 98, 0.85)";
    ctx.lineWidth = isMoss ? 6.0 : stage <= 2 ? 7.2 : 5.6;
    if (path) ctx.stroke(path);
    else ctx.stroke();

    ctx.strokeStyle = isMoss ? "rgba(218, 240, 195, 0.86)" : "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 3.2;
    if (path) ctx.stroke(path);
    else ctx.stroke();

    ctx.save();
    perfStats.clipOps++;
    perfStats.totalClipOps++;
    if (path) ctx.clip(path);
    else ctx.clip();

    ctx.fillStyle = st.color;
    if (path) ctx.fill(path);
    else ctx.fill();

    if (fullSprite) {
      ctx.save();
      ctx.rotate(angle || 0);
      var drawD = d * 1.28;
      ctx.drawImage(fullSprite, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
      ctx.restore();
    }

    if (hasPeek) {
      var peekImg = Kaeru.Sprites.getCreatureDrawable(stage);
      if (peekImg) {
        ctx.save();
        ctx.globalAlpha = jelly.peekAlpha * 0.88;
        ctx.fillStyle = "rgba(248, 255, 252, 0.72)";
        ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
        var pw = peekImg.width || d;
        var ph = peekImg.height || d;
        var pFit = (d * 0.96) / Math.max(pw, ph);
        ctx.drawImage(peekImg, -(pw * pFit) * 0.5, -(ph * pFit) * 0.5, pw * pFit, ph * pFit);
        ctx.restore();
      }
    }

    var fPadOff = frontCache.size * 0.5;
    ctx.drawImage(frontCache.canvas, -fPadOff * 1.15, -fPadOff * 1.15, frontCache.size * 1.15, frontCache.size * 1.15);

    if (hasRainGlow) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.42, r * 0.36, r * 0.19, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();
    var dt1 = typeof performance !== "undefined" && performance.now ? performance.now() : dt0;
    perfStats.totalBallDrawMs += Math.max(0, dt1 - dt0);
  }

  Kaeru.Jelly = {
    createState: createJellyState,
    triggerSquash: triggerSquash,
    triggerPopBounce: triggerPopBounce,
    clearContacts: clearContacts,
    stepAll: stepJellyList,
    addContactDent: addContactDent,
    computeBeatWobble: computeBeatWobble,
    drawBall: drawBall,
    perfStats: perfStats
  };
})(window);
