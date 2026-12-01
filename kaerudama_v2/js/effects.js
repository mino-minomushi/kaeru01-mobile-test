(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 演出モジュール v2（SPEC_V2 §4, §5, §8, §9 / SPEC_FINAL §6 踏襲）
   * - 合体4拍・カエル跳躍・水しぶき・慈雨・プチ合唱・大合唱・惜しかったペア
   * - v2追加：合体地点からの時間差波紋揺れ（40〜120ms）、こぼれ演出、カーテンコール（約2秒・スキップ可）
   */
  var pendingMerges = [];
  var delayedRipples = []; // { delay, bodyId, axis, strength }
  var spilledVisuals = []; // { x, y, vx, vy, angle, stage, t, dur }
  var rings = [];
  var particles = [];
  var jumpingFrogs = [];
  var scorePopups = [];
  var rainDrops = [];
  var fireflies = [];
  var nearPairGlow = null;

  var bowlShakeTimer = 0;
  var rainSeq = null;
  var petitSeq = null;
  var grandSeq = null;
  var curtainSeq = null; // { t, duration, onEnd }

  var perfStats = {
    rainParticleDraws: 0,
    rainDrawMs: 0,
    chorusParticleDraws: 0,
    chorusDrawMs: 0,
    reset: function () {
      this.rainParticleDraws = 0;
      this.rainDrawMs = 0;
      this.chorusParticleDraws = 0;
      this.chorusDrawMs = 0;
    }
  };

  function reset() {
    pendingMerges = [];
    delayedRipples = [];
    spilledVisuals = [];
    rings = [];
    particles = [];
    jumpingFrogs = [];
    scorePopups = [];
    rainDrops = [];
    fireflies = [];
    nearPairGlow = null;
    bowlShakeTimer = 0;
    rainSeq = null;
    petitSeq = null;
    grandSeq = null;
    curtainSeq = null;
  }

  function addPendingMerge(bodyA, bodyB, meta, onRelease) {
    if (typeof meta === "function") {
      onRelease = meta;
      meta = {};
    }
    meta = meta || {};
    var stage = bodyA.stage;
    var hitStop = stage <= 3 ? 0.025 : stage <= 5 ? 0.04 : 0.065;
    var cx = (bodyA.position.x + bodyB.position.x) * 0.5;
    var cy = (bodyA.position.y + bodyB.position.y) * 0.5;
    var axis = Math.atan2(bodyB.position.y - bodyA.position.y, bodyB.position.x - bodyA.position.x);

    pendingMerges.push({
      stage: stage,
      ax: bodyA.position.x,
      ay: bodyA.position.y,
      aAngle: bodyA.angle,
      bx: bodyB.position.x,
      by: bodyB.position.y,
      bAngle: bodyB.angle,
      cx: cx,
      cy: cy,
      axis: axis,
      t: 0,
      gatherDur: 0.055,
      stopDur: hitStop,
      released: false,
      chainGroupId: meta.chainGroupId || null,
      rainCaused: !!meta.rainCaused,
      carryRainReveal: !!meta.carryRainReveal,
      carryPeekRemaining: meta.carryPeekRemaining || 0,
      affectedBodyIds: meta.affectedBodyIds || [],
      onRelease: onRelease
    });
  }

  function hasPendingMerges() {
    return pendingMerges.length > 0;
  }

  function cancelPendingMerges() {
    pendingMerges.length = 0;
  }

  /**
   * 合体地点から周囲の玉へ距離に応じた時間差（40〜120ms）で見た目だけの揺れを伝播（SPEC_V2 §4）
   */
  function scheduleMergeRippleWave(cx, cy, excludeBodyId, bodies, newStage) {
    var maxReach = 180 + newStage * 16;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b || b.id === excludeBodyId || b.mergedFlag || !b.jelly) continue;
      var dx = b.position.x - cx;
      var dy = b.position.y - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > 1 && dist <= maxReach) {
        var norm = dist / maxReach;
        var delay = 0.040 + norm * 0.080; // 40ms〜120ms
        var strength = (1 - norm * 0.65) * (0.11 + newStage * 0.012);
        delayedRipples.push({
          delay: delay,
          bodyId: b.id,
          axis: Math.atan2(dy, dx),
          strength: Math.min(0.18, strength)
        });
      }
    }
  }

  /** 縁からこぼれた玉の柔らかな転げ落ちアニメ（SPEC_V2 §5） */
  function addSpilledBallVisual(x, y, stage, bowl) {
    var centerX = (bowl.x0 + bowl.x1) * 0.5;
    var sideDir = x < centerX ? -1 : 1;
    spilledVisuals.push({
      x: x,
      y: y,
      vx: sideDir * 78,
      vy: -62,
      angle: 0,
      spin: sideDir * 3.8,
      stage: stage,
      t: 0,
      dur: 0.58
    });
    addRing(x, y, 30, "rgba(180, 224, 240, 0.75)", 2.0, 0.34);
  }

  function addRing(x, y, maxR, color, lineWidth, dur) {
    rings.push({
      x: x,
      y: y,
      r: 4,
      maxR: maxR,
      color: color || "rgba(255, 255, 255, 0.85)",
      lineWidth: lineWidth || 2.2,
      t: 0,
      dur: dur || 0.36
    });
  }

  function addLandingRipple(x, y, radius) {
    addRing(x, y + radius * 0.35, radius * 1.45, "rgba(180, 234, 248, 0.72)", 1.8, 0.28);
    for (var i = 0; i < 4; i++) {
      var ang = -Math.PI * (0.15 + Math.random() * 0.7);
      var spd = 35 + Math.random() * 45;
      particles.push({
        x: x + (Math.random() - 0.5) * radius * 0.6,
        y: y + radius * 0.2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2.0,
        color: "rgba(220, 248, 255, 0.85)",
        t: 0,
        dur: 0.26,
        gravity: 220,
        kind: "drop"
      });
    }
  }

  function addPokeRipple(x, y, radius) {
    addRing(x, y, radius * 1.35, "rgba(210, 245, 255, 0.72)", 1.6, 0.24);
  }

  function addMergeBurst(x, y, newStage, chain, isFirstInMatch, seenCount) {
    var st = Kaeru.STAGES[newStage];
    var r = st.radius;

    var ringColor = chain >= 3 ? "#ffd95e" : isFirstInMatch ? "#a6f0d8" : "rgba(255, 255, 255, 0.9)";
    addRing(x, y, r * 1.9 + chain * 10, ringColor, newStage >= 4 ? 3.0 : 2.0, 0.38);
    if (chain >= 2) {
      addRing(x, y, r * 2.4 + chain * 14, chain >= 3 ? "#7be3ff" : "rgba(195, 242, 255, 0.82)", 1.8, 0.46);
    }

    var count = newStage <= 2 ? 6 : 8;
    var rainbowColors = ["#ff7b7b", "#ffd659", "#7ee88f", "#6ed4ff", "#d49cff"];
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      var spd = 65 + Math.random() * 85 + chain * 18;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        r: newStage <= 2 ? 2.4 : 3.2,
        color: chain >= 3 ? rainbowColors[i % rainbowColors.length] : st.splashColor,
        t: 0,
        dur: 0.38 + Math.random() * 0.14,
        gravity: 260,
        kind: "drop"
      });
    }

    if (chain >= 3) {
      bowlShakeTimer = 0.16;
      for (var n = 0; n < 3; n++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 24,
          y: y - 10,
          vx: (Math.random() - 0.5) * 48,
          vy: -75 - Math.random() * 45,
          color: rainbowColors[(n + chain) % rainbowColors.length],
          symbol: n % 2 === 0 ? "♪" : "♫",
          t: 0,
          dur: 0.65,
          gravity: 40,
          kind: "note"
        });
      }
    }

    var keepHigherFrog = false;
    if (chain >= 2) {
      var maxExistingStage = 0;
      for (var k0 = 0; k0 < jumpingFrogs.length; k0++) {
        if (!jumpingFrogs[k0].isGrand && jumpingFrogs[k0].stage > maxExistingStage) {
          maxExistingStage = jumpingFrogs[k0].stage;
        }
      }
      if (maxExistingStage > newStage) {
        keepHigherFrog = true;
      } else {
        for (var k = jumpingFrogs.length - 1; k >= 0; k--) {
          if (!jumpingFrogs[k].isGrand) jumpingFrogs.splice(k, 1);
        }
      }
    }

    if (!keepHigherFrog) {
      var isTadpoleAlt = newStage <= 2;
      var targetX = isFirstInMatch ? 187.5 + (Math.random() - 0.5) * 32 : x + (187.5 - x) * 0.38;
      var targetY = isFirstInMatch ? 128 : Math.max(150, y - (seenCount > 1 ? 68 : 96));
      var baseScale = isTadpoleAlt ? 34 : isFirstInMatch ? 78 + newStage * 6 : seenCount > 1 ? 52 : 62;
      if (newStage === 6 && isFirstInMatch) baseScale = 108;
      if (newStage === 7) baseScale = 128;

      var poseVariant = (seenCount || 0) % 3;
      var flipX = poseVariant === 1 ? -1 : 1;
      var tiltBase = poseVariant === 2 ? -0.14 : poseVariant === 1 ? 0.1 : -0.06;

      jumpingFrogs.push({
        stage: newStage,
        startX: x,
        startY: y,
        targetX: targetX,
        targetY: targetY,
        peakBoost: isFirstInMatch ? 42 : 26 + chain * 8,
        size: baseScale,
        flipX: flipX,
        tiltBase: tiltBase,
        callLabel: st.callLabel,
        showNotes: newStage >= 3,
        t: 0,
        dur: isFirstInMatch ? 0.56 : 0.42,
        isGrand: false
      });
    }
  }

  function addScorePopup(x, y, pts, chain) {
    var isNeg = pts < 0;
    scorePopups.push({
      x: x,
      y: y - 10,
      text: isNeg ? "\u2212" + Math.abs(pts) : "+" + pts + (chain >= 2 ? " ×" + chain : ""),
      isGold: !isNeg && chain >= 2,
      isPenalty: isNeg,
      t: 0,
      dur: 0.72
    });
  }

  function addBubbleParticles(x, y) {
    for (var i = 0; i < 3; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + 6,
        vx: (Math.random() - 0.5) * 18,
        vy: -55 - Math.random() * 45,
        r: 2.2 + Math.random() * 2.2,
        color: "rgba(230, 248, 255, 0.85)",
        t: 0,
        dur: 0.55,
        gravity: -25,
        kind: "bubble"
      });
    }
  }

  function startRainSequence(onTriggerReveal) {
    rainSeq = {
      t: 0,
      duration: Kaeru.RULES.JIU_DURATION_SEC,
      revealTriggered: false,
      revealVisibleTime: 0,
      wasInterruptedByChorus: false,
      onTriggerReveal: onTriggerReveal
    };
    rainDrops = [];
    for (var i = 0; i < 28; i++) {
      rainDrops.push({
        x: Math.random() * 400,
        y: Math.random() * 640,
        len: 14 + Math.random() * 14,
        spd: 420 + Math.random() * 180
      });
    }
  }

  function startPetitChorus(onCaptureRequest) {
    petitSeq = {
      t: 0,
      duration: 0.65,
      captured: false,
      onCaptureRequest: onCaptureRequest || null
    };
  }

  function computeMaxDistFrom(cx, cy, bodies) {
    var maxD = 1;
    if (bodies) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        var d = Math.hypot(b.position.x - cx, b.position.y - cy);
        if (d > maxD) maxD = d;
      }
    }
    return maxD;
  }

  function startGrandChorus(heroBody, bodies, onCaptureRequest, onEnd) {
    var cx = heroBody ? heroBody.position.x : 187.5;
    var cy = heroBody ? heroBody.position.y : 340;
    grandSeq = {
      t: 0,
      cx: cx,
      cy: cy,
      heroBody: heroBody || null,
      maxDist: computeMaxDistFrom(cx, cy, bodies),
      lastWaveSlot: 0,
      phase: 1,
      waveLaunched: false,
      captured: false,
      onCaptureRequest: onCaptureRequest,
      onEnd: onEnd
    };
    fireflies = [];
    for (var i = 0; i < 20; i++) {
      fireflies.push({
        x: 24 + Math.random() * 327,
        y: 190 + Math.random() * 390,
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 14,
        r: 2 + Math.random() * 2
      });
    }
  }

  /** 大合唱時のカーテンコール（約2秒・全カエル弾む＋ジウ拍手・タップスキップ可 SPEC_V2 §9） */
  function startCurtainCall(onEnd) {
    curtainSeq = {
      t: 0,
      duration: Kaeru.RULES.CURTAIN_CALL_SEC,
      onEnd: onEnd || null
    };
  }

  function skipCurtainCall() {
    if (!curtainSeq) return false;
    var cb = curtainSeq.onEnd;
    curtainSeq = null;
    if (Kaeru.JiuAnim && Kaeru.JiuAnim.endCurtainCall) {
      Kaeru.JiuAnim.endCurtainCall();
    }
    if (cb) cb();
    return true;
  }

  function setNearPairGlow(pair) {
    nearPairGlow = pair;
  }

  function getTimeScale() {
    if (grandSeq || curtainSeq) return 0;
    if (petitSeq && petitSeq.t < 0.40) return 0.3;
    return 1.0;
  }

  function getEnvState() {
    var waterRatio = 0;
    var rainTint = 0;
    var rainbowGlow = false;
    var rainbowAlpha = 0;

    if (rainSeq) {
      var rt = rainSeq.t;
      var peak = Kaeru.RULES.JIU_WATER_RATIO;
      if (rt < 0.25) {
        var u0 = rt / 0.25;
        waterRatio = 0.08 * (u0 * u0 * (3 - 2 * u0));
        rainTint = u0;
      } else if (rt < 1.30) {
        var rise = (rt - 0.25) / 1.05;
        waterRatio = 0.08 + (peak - 0.08) * Math.sin(rise * Math.PI * 0.5);
        rainTint = 1.0;
      } else if (rt < 1.60) {
        waterRatio = peak;
        rainTint = 1.0;
      } else {
        var fall = Math.min(1, (rt - 1.60) / 0.60);
        waterRatio = peak * 0.5 * (1 + Math.cos(fall * Math.PI));
        rainTint = Math.max(0, 1 - fall);
        rainbowAlpha = Math.sin(fall * Math.PI);
        rainbowGlow = fall < 0.85;
      }
    }

    var chorusDark = 0;
    var cobaltDim = 0;
    var grandBeatPhase = 0;
    if (grandSeq) {
      var gt = grandSeq.t;
      if (gt < 0.18) chorusDark = gt / 0.18;
      else if (gt < 2.2) chorusDark = 1.0;
      else chorusDark = Math.max(0, 1 - (gt - 2.2) / 0.3);
      if (gt >= 0.75) {
        grandBeatPhase = ((gt - 0.75) / (0.70 / 4)) * Math.PI;
      }
    } else if (curtainSeq) {
      chorusDark = 0.55;
      grandBeatPhase = curtainSeq.t * 10.5;
    }
    if (petitSeq) {
      cobaltDim = Math.sin((petitSeq.t / petitSeq.duration) * Math.PI) * 0.36;
    }

    return {
      waterRatio: waterRatio,
      rainTint: rainTint,
      rainbowGlow: rainbowGlow,
      rainbowAlpha: rainbowAlpha,
      rainActive: !!rainSeq,
      rainTime: rainSeq ? rainSeq.t : 0,
      chorusDark: chorusDark,
      cobaltDim: cobaltDim,
      grandPhase: grandSeq ? grandSeq.phase : 0,
      grandBeatPhase: grandBeatPhase,
      curtainActive: !!curtainSeq,
      encore: fireflies.length > 0 && !grandSeq
    };
  }

  function getRainWaterY(bowl) {
    var env = getEnvState();
    return bowl.y1 - bowl.h * env.waterRatio;
  }

  function stepCosmetics(realDt) {
    for (var r = rings.length - 1; r >= 0; r--) {
      rings[r].t += realDt;
      if (rings[r].t >= rings[r].dur) rings.splice(r, 1);
    }
    for (var sv = spilledVisuals.length - 1; sv >= 0; sv--) {
      var spb = spilledVisuals[sv];
      spb.t += realDt;
      spb.x += spb.vx * realDt;
      spb.y += spb.vy * realDt;
      spb.vy += 320 * realDt;
      spb.angle += spb.spin * realDt;
      if (spb.t >= spb.dur) spilledVisuals.splice(sv, 1);
    }
    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.t += realDt;
      pt.x += pt.vx * realDt;
      pt.y += pt.vy * realDt;
      pt.vy += pt.gravity * realDt;
      if (pt.t >= pt.dur) particles.splice(p, 1);
    }
    for (var f = jumpingFrogs.length - 1; f >= 0; f--) {
      jumpingFrogs[f].t += realDt;
      if (jumpingFrogs[f].t >= jumpingFrogs[f].dur) jumpingFrogs.splice(f, 1);
    }
    for (var s = scorePopups.length - 1; s >= 0; s--) {
      scorePopups[s].t += realDt;
      scorePopups[s].y -= 28 * realDt;
      if (scorePopups[s].t >= scorePopups[s].dur) scorePopups.splice(s, 1);
    }
    if (bowlShakeTimer > 0) bowlShakeTimer = Math.max(0, bowlShakeTimer - realDt);
    for (var ff = 0; ff < fireflies.length; ff++) {
      var fly = fireflies[ff];
      fly.phase += realDt * 3.1;
      fly.x += (fly.vx + Math.sin(fly.phase) * 12) * realDt;
      fly.y += fly.vy * realDt;
      if (fly.y < 185) {
        fly.y = 580;
        fly.x = 24 + Math.random() * 327;
      }
    }
  }

  function updateVisualOnly(realDt) {
    stepCosmetics(realDt);
    if (curtainSeq) {
      curtainSeq.t += realDt;
      if (curtainSeq.t >= curtainSeq.duration) {
        var cb = curtainSeq.onEnd;
        curtainSeq = null;
        if (Kaeru.JiuAnim && Kaeru.JiuAnim.endCurtainCall) {
          Kaeru.JiuAnim.endCurtainCall();
        }
        if (cb) cb();
      }
    }
  }

  function update(realDt, simDt, bodies, callbacks) {
    // 1. Pending Merges
    for (var i = pendingMerges.length - 1; i >= 0; i--) {
      var m = pendingMerges[i];
      m.t += simDt;
      if (!m.released && m.t >= m.gatherDur + m.stopDur) {
        m.released = true;
        if (m.onRelease) m.onRelease(m);
        pendingMerges.splice(i, 1);
      }
    }

    // 1b. 時間差の見た目波紋揺れ（40〜120ms SPEC_V2 §4）
    for (var dr = delayedRipples.length - 1; dr >= 0; dr--) {
      var item = delayedRipples[dr];
      item.delay -= realDt;
      if (item.delay <= 0) {
        for (var bi = 0; bi < bodies.length; bi++) {
          if (bodies[bi].id === item.bodyId && !bodies[bi].mergedFlag && bodies[bi].jelly) {
            Kaeru.Jelly.triggerSquash(bodies[bi].jelly, item.axis, item.strength);
            break;
          }
        }
        delayedRipples.splice(dr, 1);
      }
    }

    // 2. 視覚パーティクル
    stepCosmetics(realDt);

    // 3. 慈雨シーケンス
    if (rainSeq) {
      if (grandSeq) {
        if (rainSeq.revealTriggered && rainSeq.revealVisibleTime < 0.5) {
          rainSeq.wasInterruptedByChorus = true;
        }
      } else {
        if (rainSeq.wasInterruptedByChorus) {
          rainSeq.wasInterruptedByChorus = false;
          if (rainSeq.onTriggerReveal) rainSeq.onTriggerReveal();
        }
        rainSeq.t += realDt;
        for (var d = 0; d < rainDrops.length; d++) {
          rainDrops[d].x -= 85 * realDt;
          rainDrops[d].y += rainDrops[d].spd * realDt;
          if (rainDrops[d].y > 650) {
            rainDrops[d].y = -20;
            rainDrops[d].x = Math.random() * 420;
          }
        }
        if (!rainSeq.revealTriggered && rainSeq.t >= 1.62) {
          rainSeq.revealTriggered = true;
          if (rainSeq.onTriggerReveal) rainSeq.onTriggerReveal();
        }
        if (rainSeq.revealTriggered) {
          rainSeq.revealVisibleTime += realDt;
        }
        if (rainSeq.t >= rainSeq.duration) {
          rainSeq = null;
          Kaeru.Audio.stopRainLoop();
        }
      }
    }

    // 4. プチ合唱
    if (petitSeq) {
      petitSeq.t += realDt;
      if (!petitSeq.captured && petitSeq.t >= 0.26) {
        petitSeq.captured = true;
        if (petitSeq.onCaptureRequest) petitSeq.onCaptureRequest();
      }
      if (petitSeq.t >= petitSeq.duration) {
        petitSeq = null;
      }
    }

    // 5. 大合唱 4相
    if (grandSeq) {
      grandSeq.t += realDt;
      var gt = grandSeq.t;
      if (grandSeq.phase === 1 && gt >= 0.18) {
        grandSeq.phase = 2;
        if (grandSeq.heroBody && grandSeq.heroBody.jelly) {
          grandSeq.heroBody.jelly.chorusReveal = true;
        }
        if (callbacks && callbacks.onGrandEyeOpen) callbacks.onGrandEyeOpen();
      }
      if (grandSeq.phase === 2 && gt >= 0.75) {
        grandSeq.phase = 3;
        grandSeq.maxDist = computeMaxDistFrom(grandSeq.cx, grandSeq.cy, bodies);
        if (callbacks && callbacks.onGrandChorusStart) callbacks.onGrandChorusStart();
      }
      if (grandSeq.phase === 3) {
        var waveElapsed = gt - 0.75;
        var waveDur = 0.70;
        var slot = Math.min(16, Math.floor((waveElapsed / waveDur) * 16) + 1);
        var thresholdDist = slot >= 16 ? Infinity : (slot / 16) * (grandSeq.maxDist + 1);
        var newlyRevealedStages = [];
        for (var b = 0; b < bodies.length; b++) {
          var bd = bodies[b];
          if (!bd.jelly || bd.jelly.chorusReveal) continue;
          var dist = Math.hypot(bd.position.x - grandSeq.cx, bd.position.y - grandSeq.cy);
          if (dist <= thresholdDist) {
            bd.jelly.chorusReveal = true;
            newlyRevealedStages.push(bd.stage);
          }
        }
        if (slot > grandSeq.lastWaveSlot) {
          if (newlyRevealedStages.length > 0 || slot % 4 === 1) {
            if (callbacks && callbacks.onGrandWaveBeat) {
              callbacks.onGrandWaveBeat(slot, newlyRevealedStages);
            }
          }
          grandSeq.lastWaveSlot = slot;
        }
        if (!grandSeq.captured && gt >= 1.68) {
          grandSeq.captured = true;
          if (grandSeq.onCaptureRequest) grandSeq.onCaptureRequest();
        }
      }
      if (gt >= 2.50) {
        for (var b2 = 0; b2 < bodies.length; b2++) {
          if (bodies[b2].jelly) bodies[b2].jelly.chorusReveal = false;
        }
        var endCb = grandSeq.onEnd;
        grandSeq = null;
        if (endCb) endCb();
      }
    }

    // 6. カーテンコール
    if (curtainSeq) {
      curtainSeq.t += realDt;
      if (curtainSeq.t >= curtainSeq.duration) {
        var ccb = curtainSeq.onEnd;
        curtainSeq = null;
        if (Kaeru.JiuAnim && Kaeru.JiuAnim.endCurtainCall) {
          Kaeru.JiuAnim.endCurtainCall();
        }
        if (ccb) ccb();
      }
    }
  }

  function drawPendingMerges(ctx) {
    for (var i = 0; i < pendingMerges.length; i++) {
      var m = pendingMerges[i];
      var gatherProg = Math.min(1, m.t / m.gatherDur);
      var pull = gatherProg * 0.42;
      var ax = m.ax + (m.cx - m.ax) * pull;
      var ay = m.ay + (m.cy - m.ay) * pull;
      var bx = m.bx + (m.cx - m.bx) * pull;
      var by = m.by + (m.cy - m.by) * pull;

      var sq = gatherProg * 0.22;
      var fakeJelly = {
        stage: m.stage,
        axisAngle: m.axis + Math.PI * 0.5,
        deform: sq,
        popScale: 0,
        contacts: [],
        peekAlpha: 0,
        chorusReveal: false
      };

      Kaeru.Jelly.drawBall(ctx, ax, ay, m.aAngle, m.stage, fakeJelly);
      Kaeru.Jelly.drawBall(ctx, bx, by, m.bAngle, m.stage, fakeJelly);

      if (m.t >= m.gatherDur) {
        ctx.save();
        ctx.translate(m.cx, m.cy);
        ctx.fillStyle = "rgba(255, 255, 240, 0.95)";
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawEffects(ctx, W, H, bowl, nowSec) {
    var env = getEnvState();

    if (env.cobaltDim > 0.01) {
      ctx.save();
      ctx.fillStyle = "rgba(26, 66, 156, " + env.cobaltDim + ")";
      ctx.fillRect(-120, -240, W + 240, H + 480);
      ctx.restore();
    }

    if (rainSeq && rainSeq.t < 1.65) {
      var rt0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
      ctx.save();
      Kaeru.Jiu.drawRoundedRectPath(ctx, bowl.x0, bowl.y0 - 40, bowl.w, bowl.h + 40, bowl.radius);
      ctx.clip();
      ctx.strokeStyle = "rgba(226, 246, 255, 0.65)";
      ctx.lineWidth = 1.4;
      for (var i = 0; i < rainDrops.length; i++) {
        var rd = rainDrops[i];
        ctx.beginPath();
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - 4, rd.y + rd.len);
        ctx.stroke();
      }
      ctx.restore();
      var rt1 = typeof performance !== "undefined" && performance.now ? performance.now() : rt0;
      perfStats.rainParticleDraws += rainDrops.length;
      perfStats.rainDrawMs += Math.max(0, rt1 - rt0);
    }

    if (env.rainbowAlpha > 0.02) {
      ctx.save();
      var grad = ctx.createLinearGradient(20, bowl.y0, 260, bowl.y1);
      grad.addColorStop(0, "rgba(255, 210, 180, " + (0.24 * env.rainbowAlpha) + ")");
      grad.addColorStop(0.35, "rgba(255, 252, 190, " + (0.22 * env.rainbowAlpha) + ")");
      grad.addColorStop(0.7, "rgba(180, 248, 220, " + (0.18 * env.rainbowAlpha) + ")");
      grad.addColorStop(1, "rgba(170, 220, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bowl.x0, bowl.y0);
      ctx.lineTo(bowl.x0 + 130, bowl.y0);
      ctx.lineTo(bowl.x1, bowl.y1);
      ctx.lineTo(bowl.x0 + 60, bowl.y1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (fireflies.length > 0) {
      var ct0 = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
      ctx.save();
      for (var ff = 0; ff < fireflies.length; ff++) {
        var fly = fireflies[ff];
        var alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(fly.phase * 1.4));
        ctx.fillStyle = ff % 2 === 0 ? "rgba(255, 232, 130, " + alpha + ")" : "rgba(176, 255, 165, " + alpha + ")";
        ctx.beginPath();
        ctx.arc(fly.x, fly.y, fly.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      var ct1 = typeof performance !== "undefined" && performance.now ? performance.now() : ct0;
      perfStats.chorusParticleDraws += fireflies.length;
      perfStats.chorusDrawMs += Math.max(0, ct1 - ct0);
    }

    // こぼれた玉の転げ落ちビジュアル
    for (var sv = 0; sv < spilledVisuals.length; sv++) {
      var spb = spilledVisuals[sv];
      var sa0 = Math.max(0, 1 - spb.t / spb.dur);
      ctx.save();
      ctx.globalAlpha = sa0;
      Kaeru.Jelly.drawBall(ctx, spb.x, spb.y, spb.angle, spb.stage, null, {});
      ctx.restore();
    }

    if (grandSeq) {
      var gt = grandSeq.t;
      if (gt >= 0.18 && gt < 0.95) {
        var p2 = Math.min(1, (gt - 0.18) / 0.55);
        ctx.save();
        ctx.strokeStyle = "rgba(225, 58, 52, " + (1 - p2 * 0.7) + ")";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(grandSeq.cx, grandSeq.cy, 12 + p2 * 64, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(120, 240, 145, " + (1 - p2) + ")";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(grandSeq.cx, grandSeq.cy, 6 + p2 * 96, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (gt >= 0.75 && gt < 1.55) {
        var wp = Math.min(1, (gt - 0.75) / 0.70);
        ctx.save();
        ctx.strokeStyle = "rgba(246, 224, 118, " + Math.max(0, 0.85 * (1 - wp * 0.8)) + ")";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(grandSeq.cx, grandSeq.cy, wp * Math.max(360, grandSeq.maxDist || 420), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // カーテンコール帯（タップでスキップ可）
    if (curtainSeq) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 46, 48, 0.86)";
      ctx.strokeStyle = "#f0cb69";
      ctx.lineWidth = 2;
      Kaeru.Jiu.drawRoundedRectPath(ctx, W * 0.5 - 115, bowl.y0 + 18, 230, 50, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffe48a";
      ctx.font = "900 15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("♪ カーテンコール ♪", W * 0.5, bowl.y0 + 40);
      ctx.fillStyle = "#c8f0df";
      ctx.font = "700 10px sans-serif";
      ctx.fillText("タップでスキップできます", W * 0.5, bowl.y0 + 57);
      ctx.restore();
    }

    for (var r = 0; r < rings.length; r++) {
      var rg = rings[r];
      var p = rg.t / rg.dur;
      var rad = rg.r + (rg.maxR - rg.r) * (1 - Math.pow(1 - p, 2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = rg.lineWidth * (1 - p * 0.4);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (var k = 0; k < particles.length; k++) {
      var pt = particles[k];
      var prog = pt.t / pt.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog);
      if (pt.kind === "note") {
        ctx.font = "bold 16px sans-serif";
        ctx.fillStyle = pt.color;
        ctx.fillText(pt.symbol, pt.x, pt.y);
      } else if (pt.kind === "bubble") {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (1 - prog * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (var f = 0; f < jumpingFrogs.length; f++) {
      var jf = jumpingFrogs[f];
      var total = jf.dur;
      var hang = 0.08;
      var half = (total - hang) * 0.5;
      var normU;
      var isHanging = false;
      if (jf.t < half) {
        normU = (jf.t / half) * 0.5;
      } else if (jf.t < half + hang) {
        normU = 0.5;
        isHanging = true;
      } else {
        normU = 0.5 + ((jf.t - half - hang) / half) * 0.5;
      }

      var curX = jf.startX + (jf.targetX - jf.startX) * normU;
      var linearY = jf.startY + (jf.targetY - jf.startY) * normU;
      var arcLift = Math.sin(normU * Math.PI) * jf.peakBoost;
      var curY = linearY - arcLift;

      var fadeAlpha = normU > 0.78 ? Math.max(0, 1 - (normU - 0.78) / 0.22) : 1;
      var popScale = normU < 0.16 ? 0.65 + (normU / 0.16) * 0.45 : isHanging ? 1.12 : 1.0;
      var drawable = Kaeru.Sprites.getCreatureDrawable(jf.stage);

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      ctx.translate(curX, curY);
      ctx.rotate(jf.tiltBase + (normU - 0.5) * 0.22);
      ctx.scale(jf.flipX * popScale, popScale);

      if (drawable) {
        var dw = drawable.width || 64;
        var dh = drawable.height || 64;
        var ratio = jf.size / Math.max(dw, dh);
        ctx.drawImage(drawable, -(dw * ratio) * 0.5, -(dh * ratio) * 0.5, dw * ratio, dh * ratio);
      }
      ctx.restore();

      if (jf.showNotes && normU > 0.2 && normU < 0.85) {
        ctx.save();
        ctx.globalAlpha = fadeAlpha * 0.92;
        ctx.font = "bold 14px sans-serif";
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "#31535c";
        ctx.lineWidth = 3;
        var noteText = isHanging ? "(( ♪ ))" : "♪";
        var nx = curX + jf.size * 0.34;
        var ny = curY - jf.size * 0.26;
        ctx.strokeText(noteText, nx, ny);
        ctx.fillText(noteText, nx, ny);
        ctx.restore();
      }
    }

    for (var sp = 0; sp < scorePopups.length; sp++) {
      var pop = scorePopups[sp];
      var sa = Math.max(0, 1 - pop.t / pop.dur);
      ctx.save();
      ctx.globalAlpha = sa;
      ctx.font = pop.isGold ? "900 15px sans-serif" : "800 12px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(32, 52, 60, 0.85)";
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.isPenalty ? "#ffd2c2" : pop.isGold ? "#ffe47a" : "#ffffff";
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    if (nearPairGlow) {
      var pulse = 0.55 + 0.45 * Math.sin(nowSec * 16);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 224, 96, " + pulse + ")";
      ctx.lineWidth = 3.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(nearPairGlow.ax, nearPairGlow.ay, nearPairGlow.r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(nearPairGlow.bx, nearPairGlow.by, nearPairGlow.r + 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(nearPairGlow.ax, nearPairGlow.ay);
      ctx.lineTo(nearPairGlow.bx, nearPairGlow.by);
      ctx.stroke();
      ctx.restore();
    }
  }

  function getBowlShakeOffset() {
    if (bowlShakeTimer <= 0) return { x: 0, y: 0 };
    return {
      x: Math.sin(bowlShakeTimer * 120) * 1.5,
      y: Math.cos(bowlShakeTimer * 105) * 1.2
    };
  }

  Kaeru.Effects = {
    reset: reset,
    addPendingMerge: addPendingMerge,
    hasPendingMerges: hasPendingMerges,
    cancelPendingMerges: cancelPendingMerges,
    scheduleMergeRippleWave: scheduleMergeRippleWave,
    addSpilledBallVisual: addSpilledBallVisual,
    addRing: addRing,
    addLandingRipple: addLandingRipple,
    addPokeRipple: addPokeRipple,
    addMergeBurst: addMergeBurst,
    addScorePopup: addScorePopup,
    addBubbleParticles: addBubbleParticles,
    startRainSequence: startRainSequence,
    startPetitChorus: startPetitChorus,
    startGrandChorus: startGrandChorus,
    startCurtainCall: startCurtainCall,
    skipCurtainCall: skipCurtainCall,
    setNearPairGlow: setNearPairGlow,
    getTimeScale: getTimeScale,
    getEnvState: getEnvState,
    getRainWaterY: getRainWaterY,
    getBowlShakeOffset: getBowlShakeOffset,
    isGrandChorusActive: function () { return !!grandSeq; },
    isPetitChorusActive: function () { return !!petitSeq; },
    isRainActive: function () { return !!rainSeq; },
    isCurtainCallActive: function () { return !!curtainSeq; },
    getRainDebugState: function () {
      return rainSeq
        ? {
            t: rainSeq.t,
            duration: rainSeq.duration,
            revealTriggered: rainSeq.revealTriggered,
            revealVisibleTime: rainSeq.revealVisibleTime,
            wasInterruptedByChorus: rainSeq.wasInterruptedByChorus
          }
        : null;
    },
    getDelayedRippleCount: function () { return delayedRipples.length; },
    perfStats: perfStats,
    update: update,
    updateVisualOnly: updateVisualOnly,
    drawPendingMerges: drawPendingMerges,
    drawEffects: drawEffects
  };
})(window);
