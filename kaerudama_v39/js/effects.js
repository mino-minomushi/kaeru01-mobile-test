(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 演出モジュール v2.2（REVIEW14_SYNTHESIS / SPEC_V2 準拠）
   * - 寄せ・白閃光は描画専用の残像演出に分離（物理確定を一切待たせない）
   * - 演出の拍並べキュー（同一連鎖グループ最短0.10秒間隔・遅れ上限0.35秒・超過時は古い破裂/ポップから間引く・大合唱/慈雨で即破棄）
   * - プチ合唱の物理スロー(timeScale=0.3)廃止（常時1.0、大合唱/カーテンコールのみ0）
   * - 波紋伝播 30〜80ms・同一 bodyId 上書き・パーティクル同時上限60個
   */
  var mergeAfterimages = []; // 描画専用の寄せ残像 { stage, items:[{x,y,angle}], cx, cy, t, dur, isLeapfrog }
  var mergeFlashes = []; // 拍並べ再生項目に載せる白閃光 { x, y, t, dur, isLeapfrog }
  var mergeFlashLog = []; // 検証用白閃光発火ログ { x, y, emittedAt, isLeapfrog }
  var presentationQueue = []; // { groupId, enqueuedAt, scheduledAt, payload, onFire, onThin, onDiscard, settled }
  var lastPresentedByGroup = {}; // groupId -> presentClockSec
  var presentClockSec = 0;
  var presentationLog = [];
  var thinnedLog = [];
  var discardedLog = [];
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
  var shortGrandSeq = null; // 2回目以降の大合唱（約1.2秒・出現保留なし・timeScale=1.0）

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

  function getMaxParticles() {
    return (Kaeru.RULES && Kaeru.RULES.MAX_PARTICLES) || 60;
  }

  function pushParticle(p) {
    var cap = getMaxParticles();
    while (particles.length >= cap) {
      particles.shift();
    }
    particles.push(p);
  }

  function reset() {
    mergeAfterimages = [];
    mergeFlashes = [];
    mergeFlashLog = [];
    presentationQueue = [];
    lastPresentedByGroup = {};
    presentClockSec = 0;
    presentationLog = [];
    thinnedLog = [];
    discardedLog = [];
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
    shortGrandSeq = null;
  }

  /**
   * 描画専用の寄せ残像を追加（物理確定とは完全分離・白閃光は拍並べ再生項目へ分離）
   */
  function addMergeAfterimage(bodies, cx, cy, stage, isLeapfrog) {
    var items = [];
    if (Array.isArray(bodies)) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (!b || !b.position) continue;
        items.push({ x: b.position.x, y: b.position.y, angle: b.angle || 0 });
      }
    }
    mergeAfterimages.push({
      stage: stage,
      items: items,
      cx: cx,
      cy: cy,
      t: 0,
      dur: isLeapfrog ? 0.11 : 0.075,
      isLeapfrog: !!isLeapfrog
    });
  }

  /**
   * 白閃光（破裂・打音と同じ拍並べ再生項目に載せて発火）
   */
  function addMergeFlash(x, y, isLeapfrog) {
    mergeFlashes.push({
      x: x,
      y: y,
      t: 0,
      dur: isLeapfrog ? 0.11 : 0.075,
      isLeapfrog: !!isLeapfrog
    });
    mergeFlashLog.push({
      x: x,
      y: y,
      emittedAt: presentClockSec,
      isLeapfrog: !!isLeapfrog
    });
    if (mergeFlashLog.length > 128) mergeFlashLog.shift();
  }

  function hasPendingMerges() {
    return false;
  }

  function cancelPendingMerges() {
    mergeAfterimages.length = 0;
    mergeFlashes.length = 0;
  }

  function firePresentationItem(entry) {
    if (!entry || entry.settled) return;
    entry.settled = true;
    lastPresentedByGroup[entry.groupId] = presentClockSec;
    presentationLog.push({
      groupId: entry.groupId,
      enqueuedAt: entry.enqueuedAt,
      firedAt: presentClockSec,
      delaySec: Math.max(0, presentClockSec - entry.enqueuedAt),
      chain: entry.payload ? entry.payload.chain : 1,
      stage: entry.payload ? entry.payload.newStage : 1,
      isLeapfrog: entry.payload ? !!entry.payload.isLeapfrog : false
    });
    if (presentationLog.length > 128) presentationLog.shift();
    if (entry.onFire) entry.onFire(entry.payload);
  }

  function thinPresentationItem(entry) {
    if (!entry || entry.settled) return;
    entry.settled = true;
    thinnedLog.push({
      groupId: entry.groupId,
      enqueuedAt: entry.enqueuedAt,
      thinnedAt: presentClockSec,
      chain: entry.payload ? entry.payload.chain : 1,
      pts: entry.payload ? entry.payload.pts : 0
    });
    if (thinnedLog.length > 128) thinnedLog.shift();
    if (entry.onThin) entry.onThin(entry.payload);
  }

  function discardPresentationItem(entry) {
    if (!entry || entry.settled) return;
    entry.settled = true;
    discardedLog.push({
      groupId: entry.groupId,
      enqueuedAt: entry.enqueuedAt,
      discardedAt: presentClockSec,
      chain: entry.payload ? entry.payload.chain : 1,
      pts: entry.payload ? entry.payload.pts : 0
    });
    if (discardedLog.length > 128) discardedLog.shift();
    if (entry.onDiscard) entry.onDiscard(entry.payload);
  }

  function repackAndThinGroup(groupId) {
    var minInt = (Kaeru.RULES && Kaeru.RULES.PRESENT_MIN_INTERVAL_SEC) || 0.10;
    var maxDelay = (Kaeru.RULES && Kaeru.RULES.PRESENT_MAX_DELAY_SEC) || 0.35;

    // 1. 現在時刻の時点で既に遅延上限0.35秒を超えている古い項目を間引く
    for (var i = presentationQueue.length - 1; i >= 0; i--) {
      var it = presentationQueue[i];
      if (it.groupId === groupId && presentClockSec - it.enqueuedAt > maxDelay + 1e-6) {
        presentationQueue.splice(i, 1);
        thinPresentationItem(it);
      }
    }

    // 2. 実再生時刻を基準に0.10秒以上空けて再配置し、予定遅延が0.35秒を超える限り最古の項目から間引いて詰める
    while (true) {
      var lastT = lastPresentedByGroup[groupId];
      var cursor = lastT !== undefined ? Math.max(presentClockSec, lastT + minInt) : presentClockSec;
      var groupIndices = [];
      var anyOverDelay = false;
      for (var j = 0; j < presentationQueue.length; j++) {
        if (presentationQueue[j].groupId === groupId) {
          presentationQueue[j].scheduledAt = cursor;
          if (cursor - presentationQueue[j].enqueuedAt > maxDelay + 1e-6) {
            anyOverDelay = true;
          }
          groupIndices.push(j);
          cursor += minInt;
        }
      }
      if (!anyOverDelay || groupIndices.length === 0) break;
      var oldestIdx = groupIndices[0];
      var thinned = presentationQueue.splice(oldestIdx, 1)[0];
      thinPresentationItem(thinned);
    }
  }

  /**
   * 同一連鎖グループの白閃光・破裂・打音・スコア表示・HUD加算を最短0.10s間隔で拍並べする
   * - 慈雨中でもそのまま拍並べ対象とする（大合唱中のみキュー消化停止・破棄）
   * - 各グループの実再生時刻から0.10秒以上空け、遅れ上限0.35秒を超える古い演出は間引く（HUD加点は onThin で一度だけ反映）
   */
  function enqueueMergePresentation(groupId, payload, callbacks) {
    callbacks = callbacks || {};
    var minInt = (Kaeru.RULES && Kaeru.RULES.PRESENT_MIN_INTERVAL_SEC) || 0.10;

    var entry = {
      groupId: groupId,
      enqueuedAt: presentClockSec,
      scheduledAt: presentClockSec,
      payload: payload,
      onFire: callbacks.onFire || null,
      onThin: callbacks.onThin || null,
      onDiscard: callbacks.onDiscard || null,
      settled: false
    };

    if (grandSeq) {
      discardPresentationItem(entry);
      return;
    }

    var hasQueuedInGroup = false;
    for (var i = 0; i < presentationQueue.length; i++) {
      if (presentationQueue[i].groupId === groupId) {
        hasQueuedInGroup = true;
        break;
      }
    }

    var lastT = lastPresentedByGroup[groupId];
    if (!hasQueuedInGroup && (lastT === undefined || presentClockSec - lastT >= minInt - 1e-6)) {
      firePresentationItem(entry);
      return;
    }

    presentationQueue.push(entry);
    repackAndThinGroup(groupId);
  }

  /** 大合唱・慈雨の発動時・終局時に未再生キューを即破棄 */
  function clearPresentationQueue() {
    if (presentationQueue.length === 0) return;
    var discarded = presentationQueue.splice(0, presentationQueue.length);
    for (var i = 0; i < discarded.length; i++) {
      discardPresentationItem(discarded[i]);
    }
  }

  /**
   * 合体地点から周囲の玉へ距離に応じた時間差（30〜80ms）で見た目だけの揺れを伝播
   * - 同一 bodyId の未消化波紋は上書き（配列肥大防止）
   * - v3.0: 連鎖段数に応じて振幅を上乗せ（1段ごとに+15%、上限+60%）
   */
  function scheduleMergeRippleWave(cx, cy, excludeBodyId, bodies, newStage, chain) {
    var minDelay = (Kaeru.RULES && Kaeru.RULES.RIPPLE_DELAY_MIN_SEC) || 0.030;
    var maxDelay = (Kaeru.RULES && Kaeru.RULES.RIPPLE_DELAY_MAX_SEC) || 0.080;
    var span = Math.max(0.001, maxDelay - minDelay);
    var maxReach = 180 + newStage * 16;
    var c = Math.max(1, chain || 1);
    var bonusPer = (Kaeru.RULES && Kaeru.RULES.RIPPLE_CHAIN_BONUS_PER_STEP) || 0.15;
    var bonusCap = (Kaeru.RULES && Kaeru.RULES.RIPPLE_CHAIN_BONUS_CAP) || 0.60;
    var chainMult = 1 + Math.min(bonusCap, (c - 1) * bonusPer);

    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b || b.id === excludeBodyId || b.mergedFlag || !b.jelly) continue;
      var dx = b.position.x - cx;
      var dy = b.position.y - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > 1 && dist <= maxReach) {
        var norm = dist / maxReach;
        var delay = minDelay + norm * span; // 30ms〜80ms
        var baseStrength = (1 - norm * 0.65) * (0.11 + newStage * 0.012);
        var strength = Math.min(0.24, baseStrength * chainMult);
        var axis = Math.atan2(dy, dx);
        var updated = false;
        for (var j = 0; j < delayedRipples.length; j++) {
          if (delayedRipples[j].bodyId === b.id) {
            delayedRipples[j].delay = delay;
            delayedRipples[j].axis = axis;
            delayedRipples[j].strength = strength;
            delayedRipples[j].chain = c;
            delayedRipples[j].chainMult = chainMult;
            updated = true;
            break;
          }
        }
        if (!updated) {
          delayedRipples.push({
            delay: delay,
            bodyId: b.id,
            axis: axis,
            strength: strength,
            chain: c,
            chainMult: chainMult
          });
        }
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
      pushParticle({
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

  /** v3.1 苔玉 耐久2→1 ほころび演出 */
  function addMossCrackBurst(x, y) {
    addRing(x, y, 40, "rgba(248, 206, 222, 0.85)", 2.2, 0.30);
    for (var i = 0; i < 5; i++) {
      var ang = (i / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      var spd = 42 + Math.random() * 44;
      pushParticle({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        r: 2.3,
        color: i % 2 === 0 ? "#8dc45b" : "#f9c6d4",
        t: 0,
        dur: 0.34,
        gravity: 200,
        kind: "drop"
      });
    }
  }

  /** v3.1 苔玉 開花消滅演出（睡蓮の花びら＋控えめ波紋） */
  function addMossBloomBurst(x, y) {
    addRing(x, y, 64, "rgba(255, 212, 228, 0.92)", 3.0, 0.44);
    addRing(x, y, 48, "rgba(180, 232, 165, 0.85)", 2.0, 0.34);
    var petalColors = ["#fff4f7", "#ffd2e0", "#f9b4c9", "#9fd85b"];
    for (var i = 0; i < 10; i++) {
      var ang = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      var spd = 55 + Math.random() * 68;
      pushParticle({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 36,
        r: 3.1,
        color: petalColors[i % petalColors.length],
        t: 0,
        dur: 0.46 + Math.random() * 0.14,
        gravity: 165,
        kind: "drop"
      });
    }
  }

  /** v3.1 苔玉 風化消滅演出（無得点・ほどける苔粒） */
  function addMossWeatherBurst(x, y) {
    addRing(x, y, 36, "rgba(148, 178, 130, 0.55)", 1.6, 0.32);
    for (var i = 0; i < 6; i++) {
      var ang = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      var spd = 24 + Math.random() * 28;
      pushParticle({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        r: 2.2,
        color: "rgba(126, 158, 106, 0.85)",
        t: 0,
        dur: 0.38,
        gravity: 110,
        kind: "drop"
      });
    }
  }

  /** v3.1 苔玉開花時の周囲玉への控えめなプルプル揺れ波及（見た目専用） */
  function scheduleMossBloomRipple(cx, cy, bodies) {
    if (!bodies || bodies.length === 0) return;
    var minDelay = (Kaeru.RULES && Kaeru.RULES.RIPPLE_DELAY_MIN_SEC) || 0.030;
    var maxDelay = (Kaeru.RULES && Kaeru.RULES.RIPPLE_DELAY_MAX_SEC) || 0.080;
    var span = Math.max(0.001, maxDelay - minDelay);
    var maxReach = 150;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b || b.mergedFlag || !b.jelly) continue;
      var dx = b.position.x - cx;
      var dy = b.position.y - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > 1 && dist <= maxReach) {
        var norm = dist / maxReach;
        var delay = minDelay + norm * span;
        var strength = Math.min(0.11, (1 - norm * 0.65) * 0.09);
        var axis = Math.atan2(dy, dx);
        delayedRipples.push({
          delay: delay,
          bodyId: b.id,
          axis: axis,
          strength: strength,
          chain: 1,
          chainMult: 1
        });
      }
    }
  }

  /** v3.1 通り雨の予告レーン表示（しずくの影＋段階アイコン）＆通り雨スジ描画 */
  function drawSquallOverlay(ctx, bowl, squallInfo, nowSec) {
    if (!squallInfo || !squallInfo.active || !squallInfo.items || squallInfo.items.length === 0) return;
    var t = nowSec || 0;
    var isDropping = squallInfo.state === "dropping" || squallInfo.state === "settling" || squallInfo.state === "post_wait";
    var items = squallInfo.items;

    ctx.save();
    // 通り雨中／予告中の淡い夕立雨スジ
    if (isDropping || squallInfo.state === "warning" || squallInfo.state === "pinch_wait") {
      Kaeru.Jiu.drawRoundedRectPath(ctx, bowl.x0, bowl.y0 - 24, bowl.w, bowl.h + 24, bowl.radius);
      ctx.clip();
      var streakCount = isDropping ? 18 : 8;
      ctx.strokeStyle = isDropping ? "rgba(182, 212, 242, 0.44)" : "rgba(162, 188, 218, 0.24)";
      ctx.lineWidth = isDropping ? 1.4 : 1.0;
      for (var s = 0; s < streakCount; s++) {
        var sx = bowl.x0 + ((s * 43 + t * 55) % bowl.w);
        var sy = bowl.y0 - 20 + (((s * 97) + t * (isDropping ? 340 : 180)) % (bowl.h + 20));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3, sy + (isDropping ? 16 : 10));
        ctx.stroke();
      }
    }
    ctx.restore();

    // 各落下予定レーンのしずく影＋段階アイコン
    ctx.save();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (isDropping && it.spawned) continue;
      var lx = it.x;
      var ly = bowl.y0 + 18;
      var bob = Math.sin(t * 5.2 + i * 1.1) * 2.2;

      // レーン縦の淡いガイド影
      ctx.strokeStyle = squallInfo.isPinchWait
        ? "rgba(116, 138, 178, 0.28)"
        : "rgba(92, 136, 182, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(lx, ly + 12);
      ctx.lineTo(lx, bowl.dangerY + 34);
      ctx.stroke();
      ctx.setLineDash([]);

      // しずくの影
      ctx.fillStyle = "rgba(86, 126, 172, 0.36)";
      ctx.beginPath();
      ctx.moveTo(lx, ly - 15 + bob);
      ctx.quadraticCurveTo(lx + 11, ly + 1 + bob, lx, ly + 11 + bob);
      ctx.quadraticCurveTo(lx - 11, ly + 1 + bob, lx, ly - 15 + bob);
      ctx.fill();

      // 落下予定段階の小丸アイコン
      if (Kaeru.Sprites && Kaeru.Sprites.drawSingleMiniBall) {
        Kaeru.Sprites.drawSingleMiniBall(ctx, lx, ly + 1 + bob, 16, it.stage, 0.92);
      }
    }

    // 予告残り球数ドット（3→2→1の控えめ合図・数字なし）
    if (!isDropping && squallInfo.ballsUntil >= 1) {
      var dots = Math.min(3, squallInfo.ballsUntil);
      var cx = (bowl.x0 + bowl.x1) * 0.5;
      var dy = bowl.y0 + 5;
      for (var d = 0; d < dots; d++) {
        var dx = cx + (d - (dots - 1) * 0.5) * 9;
        ctx.fillStyle = "rgba(95, 138, 186, 0.78)";
        ctx.beginPath();
        ctx.arc(dx, dy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function addMergeBurst(x, y, newStage, chain, isFirstInMatch, seenCount, isLeapfrog) {
    var st = Kaeru.STAGES[newStage];
    var r = st.radius;

    var ringColor = isLeapfrog ? "#ffe066" : chain >= 3 ? "#ffd95e" : isFirstInMatch ? "#a6f0d8" : "rgba(255, 255, 255, 0.9)";
    addRing(x, y, r * 1.9 + chain * 10 + (isLeapfrog ? 18 : 0), ringColor, newStage >= 4 || isLeapfrog ? 3.2 : 2.0, 0.38);
    if (chain >= 2 || isLeapfrog) {
      addRing(x, y, r * 2.4 + chain * 14, isLeapfrog ? "#ff9ef2" : chain >= 3 ? "#7be3ff" : "rgba(195, 242, 255, 0.82)", 2.0, 0.44);
    }

    var count = isLeapfrog ? 10 : newStage <= 2 ? 6 : 8;
    var rainbowColors = ["#ff7b7b", "#ffd659", "#7ee88f", "#6ed4ff", "#d49cff"];
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      var spd = 65 + Math.random() * 85 + chain * 18;
      pushParticle({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        r: newStage <= 2 ? 2.4 : 3.2,
        color: chain >= 3 || isLeapfrog ? rainbowColors[i % rainbowColors.length] : st.splashColor,
        t: 0,
        dur: 0.38 + Math.random() * 0.14,
        gravity: 260,
        kind: "drop"
      });
    }

    if (chain >= 3 || isLeapfrog) {
      bowlShakeTimer = 0.16;
      for (var n = 0; n < 3; n++) {
        pushParticle({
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

  function addScorePopup(x, y, pts, chain, isLeapfrog, customLabel) {
    var isNeg = pts < 0;
    var suffix = customLabel ? " " + customLabel : isLeapfrog ? " 飛び級!" : chain >= 2 ? " ×" + chain : "";
    scorePopups.push({
      x: x,
      y: y - 10,
      text: isNeg ? "\u2212" + Math.abs(pts) : "+" + pts + suffix,
      isGold: !isNeg && (chain >= 2 || !!isLeapfrog || !!customLabel),
      isPenalty: isNeg,
      t: 0,
      dur: customLabel ? 1.05 : 0.72
    });
  }

  function triggerBowlShake(durSec) {
    bowlShakeTimer = Math.max(bowlShakeTimer, durSec || 0.28);
  }

  function addBubbleParticles(x, y) {
    for (var i = 0; i < 3; i++) {
      pushParticle({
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

  function startRainSequence(onTriggerReveal, rainStateRef) {
    clearPresentationQueue();
    var totalSteps = (Kaeru.RULES && Kaeru.RULES.JIU_TOTAL_STEPS) || 156;
    rainSeq = {
      t: 0,
      step: 0,
      totalSteps: totalSteps,
      duration: Kaeru.RULES.JIU_DURATION_SEC,
      dir: rainStateRef ? rainStateRef.dir : -1,
      rainState: rainStateRef || null,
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

  function syncRainStep(rainStateRef) {
    if (!rainSeq) return;
    if (!rainStateRef || !rainStateRef.active) {
      rainSeq = null;
      rainDrops = [];
      return;
    }
    rainSeq.rainState = rainStateRef;
    rainSeq.step = rainStateRef.step;
    rainSeq.t = rainStateRef.step / 60;
    rainSeq.dir = rainStateRef.dir;
    if (rainStateRef.revealTriggered && !rainSeq.revealTriggered) {
      rainSeq.revealTriggered = true;
      if (rainSeq.onTriggerReveal) rainSeq.onTriggerReveal();
    }
  }

  function stopRainSequence() {
    rainSeq = null;
    rainDrops = [];
  }

  function startPetitChorus(onCaptureRequest) {
    petitSeq = {
      t: 0,
      duration: (Kaeru.RULES && Kaeru.RULES.PETIT_CHORUS_DURATION_SEC) || 0.65,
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
    clearPresentationQueue();
    var cx = heroBody ? heroBody.position.x : 187.5;
    var cy = heroBody ? heroBody.position.y : 340;
    grandSeq = {
      t: 0,
      justStarted: true,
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

  /** 2回目以降の段階7誕生：短縮版大合唱（約1.2秒・出現保留なし・物理等速・全玉の小さい跳ね＋合唱音） */
  function startShortGrandChorus(heroBody, bodies, onEnd) {
    var cx = heroBody ? heroBody.position.x : 187.5;
    var cy = heroBody ? heroBody.position.y : 340;
    shortGrandSeq = {
      t: 0,
      duration: (Kaeru.RULES && Kaeru.RULES.GRAND_CHORUS_SHORT_DURATION_SEC) || 1.20,
      cx: cx,
      cy: cy,
      onEnd: onEnd || null
    };
    addRing(cx, cy, 240, "rgba(255, 224, 118, 0.90)", 3.5, 0.55);
    if (bodies) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (b && !b.mergedFlag && b.jelly) {
          Kaeru.Jelly.triggerPopBounce(b.jelly, 0.14);
          Kaeru.Jelly.triggerSquash(b.jelly, -Math.PI * 0.5, 0.10);
        }
      }
    }
  }

  function setNearPairGlow(pair) {
    nearPairGlow = pair;
  }

  function getTimeScale() {
    if (grandSeq) return 0;
    // 段階6初誕生（プチ合唱）および2回目以降の大合唱（短縮版）は常時1.0
    return 1.0;
  }

  function getEnvState() {
    var waterRatio = 0;
    var rainTint = 0;
    var rainbowGlow = false;
    var rainbowAlpha = 0;
    var rainDir = -1;
    var rainSwirlW = 0;

    if (rainSeq) {
      var rs = rainSeq.rainState;
      if (rs) {
        var env = Kaeru.MatchCore && typeof Kaeru.MatchCore.evaluateRainEnvelopes === "function"
          ? Kaeru.MatchCore.evaluateRainEnvelopes(rs.step)
          : null;
        if (env) {
          waterRatio = env.waterRatio;
          rainTint = env.rainTint;
          rainbowAlpha = env.rainbowAlpha;
          rainbowGlow = env.rainbowGlow;
          rainSwirlW = env.swirlEnv;
        } else {
          waterRatio = rs.waterRatio || 0;
          rainTint = rs.rainTint || 0;
          rainbowAlpha = rs.rainbowAlpha || 0;
          rainbowGlow = !!rs.rainbowGlow;
          rainSwirlW = rs.swirlEnv || 0;
        }
        rainDir = rs.dir !== undefined ? rs.dir : -1;
      } else {
        var fallbackStep = Math.floor((rainSeq.t || 0) * 60);
        var envF = Kaeru.MatchCore && typeof Kaeru.MatchCore.evaluateRainEnvelopes === "function"
          ? Kaeru.MatchCore.evaluateRainEnvelopes(fallbackStep)
          : null;
        if (envF) {
          waterRatio = envF.waterRatio;
          rainTint = envF.rainTint;
          rainbowAlpha = envF.rainbowAlpha;
          rainbowGlow = envF.rainbowGlow;
          rainSwirlW = envF.swirlEnv;
        }
        rainDir = rainSeq.dir !== undefined ? rainSeq.dir : -1;
      }
    }

    var chorusDark = 0;
    var cobaltDim = 0;
    var grandBeatPhase = 0;
    var shortChorusPhase = 0;
    if (grandSeq) {
      var gt = grandSeq.t;
      if (gt < 0.18) chorusDark = gt / 0.18;
      else if (gt < 2.2) chorusDark = 1.0;
      else chorusDark = Math.max(0, 1 - (gt - 2.2) / 0.3);
      if (gt >= 0.75) {
        grandBeatPhase = ((gt - 0.75) / (0.70 / 4)) * Math.PI;
      }
    }
    if (shortGrandSeq) {
      shortChorusPhase = shortGrandSeq.t * 11.0;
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
      rainTime: rainSeq ? (rainSeq.rainState ? rainSeq.rainState.step / 60 : rainSeq.t) : 0,
      rainStep: rainSeq ? (rainSeq.rainState ? rainSeq.rainState.step : rainSeq.step) : 0,
      rainDir: rainDir,
      rainSwirlW: rainSwirlW,
      chorusDark: chorusDark,
      cobaltDim: cobaltDim,
      grandPhase: grandSeq ? grandSeq.phase : 0,
      grandBeatPhase: grandBeatPhase,
      shortChorusActive: !!shortGrandSeq,
      shortChorusPhase: shortChorusPhase,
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
  }

  function update(realDt, simDt, bodies, callbacks) {
    presentClockSec += realDt;

    // 1. 描画専用の合体寄せ残像＆拍並べ白閃光
    for (var i = mergeAfterimages.length - 1; i >= 0; i--) {
      var m = mergeAfterimages[i];
      m.t += realDt;
      if (m.t >= m.dur) {
        mergeAfterimages.splice(i, 1);
      }
    }
    for (var fi = mergeFlashes.length - 1; fi >= 0; fi--) {
      var fl = mergeFlashes[fi];
      fl.t += realDt;
      if (fl.t >= fl.dur) {
        mergeFlashes.splice(fi, 1);
      }
    }

    // 1a. 演出の拍並べキュー（慈雨中も消化・実再生時刻基準0.10秒以上・遅延上限0.35秒超は間引き）
    if (presentationQueue.length > 0 && !grandSeq) {
      var minInt = (Kaeru.RULES && Kaeru.RULES.PRESENT_MIN_INTERVAL_SEC) || 0.10;
      var maxDelay = (Kaeru.RULES && Kaeru.RULES.PRESENT_MAX_DELAY_SEC) || 0.35;
      var seenGroups = {};
      var groupIds = [];
      for (var gq = 0; gq < presentationQueue.length; gq++) {
        var gid0 = presentationQueue[gq].groupId;
        if (!seenGroups[gid0]) {
          seenGroups[gid0] = true;
          groupIds.push(gid0);
        }
      }
      for (var gi = 0; gi < groupIds.length; gi++) {
        var gid = groupIds[gi];
        repackAndThinGroup(gid);
        var headIdx = -1;
        for (var q = 0; q < presentationQueue.length; q++) {
          if (presentationQueue[q].groupId === gid) {
            headIdx = q;
            break;
          }
        }
        if (headIdx !== -1) {
          var head = presentationQueue[headIdx];
          var lastT = lastPresentedByGroup[gid];
          var gapOk = lastT === undefined || presentClockSec - lastT >= minInt - 1e-6;
          var dueOk = head.scheduledAt <= presentClockSec + 1e-6;
          var delayOk = presentClockSec - head.enqueuedAt <= maxDelay + 1e-6;
          if (gapOk && dueOk && delayOk) {
            presentationQueue.splice(headIdx, 1);
            firePresentationItem(head);
            repackAndThinGroup(gid);
          }
        }
      }
    }

    // 1b. 時間差の見た目波紋揺れ（30〜80ms・同一bodyId上書き）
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

    // 3. 慈雨シーケンス（v3.8：ステップ進行は MatchCore の固定60Hz物理ステップが唯一の正本、effects.js は雨粒の見た目と大合唱復帰のみ更新）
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
        if (!rainSeq.rainState) {
          // スタンドアロン呼び出しフォールバック（固定ステップ外テスト用）
          rainSeq.t += realDt;
          rainSeq.step = Math.floor(rainSeq.t * 60);
          if (!rainSeq.revealTriggered && rainSeq.step >= 99) {
            rainSeq.revealTriggered = true;
            if (rainSeq.onTriggerReveal) rainSeq.onTriggerReveal();
          }
          if (rainSeq.t >= rainSeq.duration - 1e-6) {
            rainSeq = null;
            Kaeru.Audio.stopRainLoop();
            if (Kaeru.JiuAnim && typeof Kaeru.JiuAnim.onRainEnd === "function") {
              Kaeru.JiuAnim.onRainEnd();
            }
          }
        }
        if (rainSeq) {
          for (var d = 0; d < rainDrops.length; d++) {
            rainDrops[d].x -= 85 * realDt;
            rainDrops[d].y += rainDrops[d].spd * realDt;
            if (rainDrops[d].y > 650) {
              rainDrops[d].y = -20;
              rainDrops[d].x = Math.random() * 420;
            }
          }
          if (rainSeq.revealTriggered) {
            rainSeq.revealVisibleTime += realDt;
          }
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
      if (petitSeq.t >= petitSeq.duration - 1e-6) {
        petitSeq = null;
      }
    }

    // 5. 大合唱 4相
    if (grandSeq) {
      if (grandSeq.justStarted) {
        grandSeq.justStarted = false;
      } else {
        grandSeq.t += realDt;
      }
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
      var grandHoldSec = (Kaeru.RULES && Kaeru.RULES.GRAND_CHORUS_HOLD_SEC) || 2.50;
      if (gt >= grandHoldSec - 1e-6) {
        for (var b2 = 0; b2 < bodies.length; b2++) {
          if (bodies[b2].jelly) bodies[b2].jelly.chorusReveal = false;
        }
        var endCb = grandSeq.onEnd;
        grandSeq = null;
        if (endCb) endCb();
      }
    }

    // 6. 短縮版大合唱（2回目以降の段階7誕生・出現保留なし）
    if (shortGrandSeq) {
      shortGrandSeq.t += realDt;
      if (shortGrandSeq.t >= shortGrandSeq.duration - 1e-6) {
        var scb = shortGrandSeq.onEnd;
        shortGrandSeq = null;
        if (scb) scb();
      }
    }
  }

  function drawMergeAfterimages(ctx) {
    for (var i = 0; i < mergeAfterimages.length; i++) {
      var m = mergeAfterimages[i];
      var prog = Math.min(1, m.t / Math.max(0.001, m.dur));
      var alpha = Math.max(0, (1 - prog) * 0.72);
      var pull = prog * 0.65;

      ctx.save();
      ctx.globalAlpha = alpha;
      for (var k = 0; k < m.items.length; k++) {
        var it = m.items[k];
        var px = it.x + (m.cx - it.x) * pull;
        var py = it.y + (m.cy - it.y) * pull;
        var r = Kaeru.STAGES[m.stage] ? Kaeru.STAGES[m.stage].radius * (1 - prog * 0.25) : 14;
        ctx.fillStyle = m.isLeapfrog ? "rgba(255, 240, 160, 0.55)" : "rgba(255, 255, 255, 0.52)";
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMergeFlashes(ctx) {
    for (var i = 0; i < mergeFlashes.length; i++) {
      var fl = mergeFlashes[i];
      var prog = Math.min(1, fl.t / Math.max(0.001, fl.dur));
      var alpha = Math.max(0, (1 - prog) * 0.95);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(fl.x, fl.y);
      var flashR = (fl.isLeapfrog ? 14 : 9) * (1 - prog * 0.45);
      ctx.fillStyle = fl.isLeapfrog ? "rgba(255, 246, 175, 0.96)" : "rgba(255, 255, 245, 0.92)";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, flashR), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = fl.isLeapfrog ? 2.6 : 2.0;
      var arm = (fl.isLeapfrog ? 20 : 13) * (1 - prog * 0.3);
      ctx.beginPath();
      ctx.moveTo(-arm, 0);
      ctx.lineTo(arm, 0);
      ctx.moveTo(0, -arm);
      ctx.lineTo(0, arm);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPendingMerges(ctx) {
    drawMergeAfterimages(ctx);
  }

  function drawEffects(ctx, W, H, bowl, nowSec) {
    var env = getEnvState();

    if (env.cobaltDim > 0.01) {
      ctx.save();
      ctx.fillStyle = "rgba(26, 66, 156, " + env.cobaltDim + ")";
      ctx.fillRect(-120, -240, W + 240, H + 480);
      ctx.restore();
    }

    if (rainSeq && (rainSeq.rainState ? rainSeq.rainState.step < 99 : rainSeq.t < 1.65)) {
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

    // v3.8 対流かき混ぜ区間（0.65〜1.65s）の水流光筋（回転方向 dir に連動）
    if (env.rainActive && env.rainSwirlW > 0.02) {
      ctx.save();
      Kaeru.Jiu.drawRoundedRectPath(ctx, bowl.x0, bowl.y0, bowl.w, bowl.h, bowl.radius);
      ctx.clip();
      var sDir = env.rainDir || -1;
      var sAlpha = 0.28 * env.rainSwirlW;
      ctx.strokeStyle = "rgba(220, 248, 255, " + sAlpha.toFixed(3) + ")";
      ctx.lineWidth = 2.0;
      for (var sl = 0; sl < 4; sl++) {
        var isUpper = sl < 2;
        var flowSign = isUpper ? -sDir : sDir;
        var baseY = isUpper ? bowl.y0 + bowl.h * (0.36 + sl * 0.12) : bowl.y0 + bowl.h * (0.66 + (sl - 2) * 0.14);
        var phase = ((nowSec * 1.45 * flowSign + sl * 0.37) % 1 + 1) % 1;
        var sx0 = bowl.x0 + 18 + phase * (bowl.w - 86);
        var sx1 = sx0 + 50;
        var curve = (isUpper ? -6 : 6) * Math.sin(phase * Math.PI);
        ctx.beginPath();
        ctx.moveTo(sx0, baseY);
        ctx.quadraticCurveTo((sx0 + sx1) * 0.5, baseY + curve, sx1, baseY);
        ctx.stroke();
      }
      ctx.restore();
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

    // 短縮版大合唱の柔らかい光の輪
    if (shortGrandSeq) {
      var sp0 = Math.min(1, shortGrandSeq.t / Math.max(0.01, shortGrandSeq.duration));
      ctx.save();
      ctx.strokeStyle = "rgba(255, 228, 128, " + (0.75 * (1 - sp0)) + ")";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(shortGrandSeq.cx, shortGrandSeq.cy, 24 + sp0 * 240, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawMergeFlashes(ctx);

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
    addMergeAfterimage: addMergeAfterimage,
    addMergeFlash: addMergeFlash,
    enqueueMergePresentation: enqueueMergePresentation,
    clearPresentationQueue: clearPresentationQueue,
    getPresentationLog: function () { return presentationLog.slice(); },
    getThinnedLog: function () { return thinnedLog.slice(); },
    getDiscardedLog: function () { return discardedLog.slice(); },
    getMergeFlashLog: function () { return mergeFlashLog.slice(); },
    getActiveMergeFlashCount: function () { return mergeFlashes.length; },
    getPresentClockSec: function () { return presentClockSec; },
    getPendingPresentationCount: function () { return presentationQueue.length; },
    getParticleCount: function () { return particles.length; },
    hasPendingMerges: hasPendingMerges,
    cancelPendingMerges: cancelPendingMerges,
    scheduleMergeRippleWave: scheduleMergeRippleWave,
    addSpilledBallVisual: addSpilledBallVisual,
    addRing: addRing,
    addLandingRipple: addLandingRipple,
    addPokeRipple: addPokeRipple,
    addMossCrackBurst: addMossCrackBurst,
    addMossBloomBurst: addMossBloomBurst,
    addMossWeatherBurst: addMossWeatherBurst,
    scheduleMossBloomRipple: scheduleMossBloomRipple,
    drawSquallOverlay: drawSquallOverlay,
    addMergeBurst: addMergeBurst,
    addScorePopup: addScorePopup,
    triggerBowlShake: triggerBowlShake,
    addBubbleParticles: addBubbleParticles,
    startRainSequence: startRainSequence,
    syncRainStep: syncRainStep,
    stopRainSequence: stopRainSequence,
    startPetitChorus: startPetitChorus,
    startGrandChorus: startGrandChorus,
    startShortGrandChorus: startShortGrandChorus,
    setNearPairGlow: setNearPairGlow,
    getTimeScale: getTimeScale,
    getEnvState: getEnvState,
    getRainWaterY: getRainWaterY,
    getBowlShakeOffset: getBowlShakeOffset,
    isGrandChorusActive: function () { return !!grandSeq; },
    isShortGrandChorusActive: function () { return !!shortGrandSeq; },
    isPetitChorusActive: function () { return !!petitSeq; },
    isRainActive: function () { return !!rainSeq; },
    getRainDebugState: function () {
      return rainSeq
        ? {
            t: rainSeq.rainState ? rainSeq.rainState.step / 60 : rainSeq.t,
            step: rainSeq.rainState ? rainSeq.rainState.step : rainSeq.step,
            totalSteps: rainSeq.totalSteps,
            dir: rainSeq.rainState ? rainSeq.rainState.dir : rainSeq.dir,
            duration: rainSeq.duration,
            revealTriggered: rainSeq.revealTriggered,
            revealVisibleTime: rainSeq.revealVisibleTime,
            wasInterruptedByChorus: rainSeq.wasInterruptedByChorus
          }
        : null;
    },
    getDelayedRippleCount: function () { return delayedRipples.length; },
    getDelayedRipplesSnapshot: function () { return delayedRipples.map(function (r) { return Object.assign({}, r); }); },
    perfStats: perfStats,
    update: update,
    updateVisualOnly: updateVisualOnly,
    drawMergeAfterimages: drawMergeAfterimages,
    drawPendingMerges: drawPendingMerges,
    drawEffects: drawEffects
  };
})(window);
