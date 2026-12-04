(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 初期盤面11個ジェネレーター＆事前セットル＆共通ルール基準の今日の目安点（SPEC_V2 §6, §11）
   * - 全画面サイズ共通の論理水鉢（Kaeru.RULES.LOGICAL_BOWL）上で生成・計算する
   * - 構成固定：たまご(1)×3, オタマ(2)×4, イチゴ(3)×3, キオビ(4)×1（計11個、価値31）
   * - 「同種非隣接」「あと一手ペア2〜3組」「上層露出の初球対象あり」をすべて満たす候補のみ採用し、
   *   全候補不成立時は検証済みの固定配置へ切り替える
   */

  var TEMPLATES = [
    // Template 0: キオビ中央やや左、左右にイチゴ＆オタマ
    [
      { dx: -136, dy: 28, stage: 3 },
      { dx: -86, dy: 22, stage: 2 },
      { dx: -26, dy: 35, stage: 4 },
      { dx: 36, dy: 22, stage: 2 },
      { dx: 88, dy: 28, stage: 3 },
      { dx: 134, dy: 17, stage: 1 },
      { dx: 148, dy: 54, stage: 2 },
      { dx: -112, dy: 64, stage: 1 },
      { dx: -58, dy: 72, stage: 3 },
      { dx: 16, dy: 74, stage: 1 },
      { dx: 76, dy: 76, stage: 2 }
    ],
    // Template 1: キオビ右寄り、左側にオタマ・たまごの層
    [
      { dx: -144, dy: 22, stage: 2 },
      { dx: -94, dy: 28, stage: 3 },
      { dx: -44, dy: 17, stage: 1 },
      { dx: 4, dy: 22, stage: 2 },
      { dx: 64, dy: 35, stage: 4 },
      { dx: 126, dy: 28, stage: 3 },
      { dx: -122, dy: 58, stage: 1 },
      { dx: -68, dy: 66, stage: 2 },
      { dx: -14, dy: 64, stage: 3 },
      { dx: 42, dy: 82, stage: 1 },
      { dx: 108, dy: 76, stage: 2 }
    ],
    // Template 2: キオビ中央の王冠型バランス配置
    [
      { dx: -140, dy: 17, stage: 1 },
      { dx: -98, dy: 28, stage: 3 },
      { dx: -48, dy: 22, stage: 2 },
      { dx: 10, dy: 35, stage: 4 },
      { dx: 72, dy: 22, stage: 2 },
      { dx: 124, dy: 28, stage: 3 },
      { dx: -124, dy: 56, stage: 2 },
      { dx: -66, dy: 70, stage: 1 },
      { dx: -22, dy: 82, stage: 3 },
      { dx: 46, dy: 76, stage: 1 },
      { dx: 104, dy: 74, stage: 2 }
    ],
    // Template 3: キオビ左寄り、右側にイチゴ・オタマ・たまごの緩やかな階段
    [
      { dx: -124, dy: 28, stage: 3 },
      { dx: -62, dy: 35, stage: 4 },
      { dx: -2, dy: 22, stage: 2 },
      { dx: 46, dy: 17, stage: 1 },
      { dx: 92, dy: 28, stage: 3 },
      { dx: 142, dy: 22, stage: 2 },
      { dx: -104, dy: 76, stage: 2 },
      { dx: -36, dy: 84, stage: 1 },
      { dx: 24, dy: 66, stage: 3 },
      { dx: 74, dy: 64, stage: 2 },
      { dx: 122, dy: 60, stage: 1 }
    ]
  ];

  // 候補探索を使い切った際に使用する検証済み固定配置（3/4/3/1・同種非隣接・あと一手ペア2〜3組・露出初球対象あり）
  var FALLBACK_TEMPLATE = [
    { dx: -136, dy: 28, stage: 3 },
    { dx: -86, dy: 22, stage: 2 },
    { dx: -26, dy: 35, stage: 4 },
    { dx: 36, dy: 22, stage: 2 },
    { dx: 88, dy: 28, stage: 3 },
    { dx: 134, dy: 17, stage: 1 },
    { dx: 148, dy: 54, stage: 2 },
    { dx: -112, dy: 64, stage: 1 },
    { dx: -58, dy: 72, stage: 3 },
    { dx: 16, dy: 74, stage: 1 },
    { dx: 76, dy: 76, stage: 2 }
  ];

  function getLogicalBowl() {
    var b = Kaeru.RULES.LOGICAL_BOWL;
    return {
      x0: b.x0,
      y0: b.y0,
      x1: b.x1,
      y1: b.y1,
      w: b.w,
      h: b.h,
      radius: b.radius,
      dangerY: b.dangerY,
      spawnY: b.spawnY
    };
  }

  function createBowlWalls(Matter, bowl) {
    var b = bowl || getLogicalBowl();
    var Bodies = Matter.Bodies;
    var thickness = 60;
    var cx = (b.x0 + b.x1) * 0.5;
    var cy = (b.y0 + b.y1) * 0.5;
    var opts = {
      isStatic: true,
      friction: Kaeru.RULES.WALL_FRICTION,
      frictionStatic: Kaeru.RULES.WALL_FRICTION_STATIC,
      restitution: Kaeru.RULES.WALL_RESTITUTION
    };
    return [
      Bodies.rectangle(b.x0 - thickness * 0.5, cy, thickness, b.h + 180, Object.assign({ label: "sidewall" }, opts)),
      Bodies.rectangle(b.x1 + thickness * 0.5, cy, thickness, b.h + 180, Object.assign({ label: "sidewall" }, opts)),
      Bodies.rectangle(cx, b.y1 + thickness * 0.5 - 4, b.w + 40, thickness, Object.assign({ label: "floor" }, opts)),
      Bodies.rectangle(b.x0 + 8, b.y1 - 8, 24, 24, Object.assign({ angle: Math.PI * 0.25, label: "floor" }, opts)),
      Bodies.rectangle(b.x1 - 8, b.y1 - 8, 24, 24, Object.assign({ angle: -Math.PI * 0.25, label: "floor" }, opts))
    ];
  }

  function simulateSettle(Matter, bowl, placements) {
    var Engine = Matter.Engine;
    var World = Matter.World;
    var Bodies = Matter.Bodies;

    var engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    var walls = createBowlWalls(Matter, bowl);
    World.add(engine.world, walls);

    var bodies = [];
    for (var i = 0; i < placements.length; i++) {
      var p = placements[i];
      var r = Kaeru.STAGES[p.stage].radius;
      var x = Math.max(bowl.x0 + r + 2, Math.min(bowl.x1 - r - 2, p.x));
      var y = Math.min(bowl.y1 - r - 5, p.y);
      var b = Bodies.circle(x, y, r, {
        density: 0.0014 * (1 + p.stage * 0.14),
        friction: Kaeru.RULES.MOCHI_FRICTION,
        frictionStatic: Kaeru.RULES.MOCHI_FRICTION_STATIC,
        frictionAir: Kaeru.RULES.MOCHI_FRICTION_AIR,
        restitution: Kaeru.RULES.MOCHI_RESTITUTION,
        slop: 0.01,
        label: "ball"
      });
      b.stage = p.stage;
      bodies.push(b);
    }
    World.add(engine.world, bodies);

    var stepMs = 1000 / 60;
    for (var s = 0; s < 180; s++) {
      Engine.update(engine, stepMs);
      if (s > 55) {
        var maxV = 0;
        for (var k = 0; k < bodies.length; k++) {
          var v = Math.hypot(bodies[k].velocity.x, bodies[k].velocity.y);
          if (v > maxV) maxV = v;
        }
        if (maxV < 0.04) break;
      }
    }

    var out = [];
    for (var m = 0; m < bodies.length; m++) {
      out.push({
        stage: bodies[m].stage,
        x: bodies[m].position.x,
        y: bodies[m].position.y,
        angle: bodies[m].angle,
        r: Kaeru.STAGES[bodies[m].stage].radius
      });
    }
    World.clear(engine.world, false);
    Engine.clear(engine);
    return out;
  }

  function hasExpectedInitialCounts(settled) {
    if (!settled || settled.length !== 11) return false;
    var counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (var i = 0; i < settled.length; i++) {
      var st = settled[i].stage;
      if (counts[st] === undefined) return false;
      counts[st]++;
    }
    var req = Kaeru.RULES.INITIAL_COUNTS;
    return counts[1] === req[1] && counts[2] === req[2] && counts[3] === req[3] && counts[4] === req[4];
  }

  function analyzeLayout(settled) {
    var n = settled.length;
    var adj = [];
    var i, j;
    for (i = 0; i < n; i++) adj.push([]);

    var sameContacts = [];
    for (i = 0; i < n; i++) {
      for (j = i + 1; j < n; j++) {
        var a = settled[i];
        var b = settled[j];
        var dist = Math.hypot(b.x - a.x, b.y - a.y);
        var gap = dist - (a.r + b.r);
        if (gap <= 3.5) {
          adj[i].push(j);
          adj[j].push(i);
          if (a.stage === b.stage) {
            sameContacts.push([i, j, gap]);
          }
        }
      }
    }

    // 「あと一手ペア」：非隣接の同種ペアで、共通の隣接玉が1個以上ある（1玉はさんで隣り合う）
    var oneMovePairs = [];
    for (i = 0; i < n; i++) {
      for (j = i + 1; j < n; j++) {
        if (settled[i].stage !== settled[j].stage) continue;
        if (adj[i].indexOf(j) !== -1) continue;
        var shared = false;
        for (var k = 0; k < adj[i].length; k++) {
          if (adj[j].indexOf(adj[i][k]) !== -1) {
            shared = true;
            break;
          }
        }
        if (shared) {
          oneMovePairs.push([i, j]);
        }
      }
    }

    return {
      adj: adj,
      sameContacts: sameContacts,
      oneMovePairs: oneMovePairs
    };
  }

  function tryFixSameStageContacts(Matter, bowl, settled, rnd) {
    var current = settled.slice();
    for (var attempt = 0; attempt < 16; attempt++) {
      var info = analyzeLayout(current);
      if (info.sameContacts.length === 0) {
        return { settled: current, info: info };
      }
      var badPair = info.sameContacts[0];
      var idxA = badPair[0];
      var swapped = false;
      var candidates = [];
      for (var c = 0; c < current.length; c++) {
        if (c === idxA || current[c].stage === current[idxA].stage) continue;
        candidates.push(c);
      }
      for (var s = candidates.length - 1; s > 0; s--) {
        var rIdx = Math.floor(rnd() * (s + 1));
        var tmp = candidates[s];
        candidates[s] = candidates[rIdx];
        candidates[rIdx] = tmp;
      }

      for (var k = 0; k < candidates.length; k++) {
        var idxB = candidates[k];
        var stA = current[idxA].stage;
        var stB = current[idxB].stage;

        var conflict = false;
        for (var na = 0; na < info.adj[idxA].length; na++) {
          var nb1 = info.adj[idxA][na];
          if (nb1 !== idxB && current[nb1].stage === stB) { conflict = true; break; }
        }
        if (!conflict) {
          for (var nb = 0; nb < info.adj[idxB].length; nb++) {
            var nb2 = info.adj[idxB][nb];
            if (nb2 !== idxA && current[nb2].stage === stA) { conflict = true; break; }
          }
        }
        if (!conflict || k === candidates.length - 1) {
          var nextPlacements = current.map(function (b, idx) {
            var st = idx === idxA ? stB : idx === idxB ? stA : b.stage;
            return { stage: st, x: b.x, y: b.y - 6 };
          });
          current = simulateSettle(Matter, bowl, nextPlacements);
          swapped = true;
          break;
        }
      }
      if (!swapped) break;
    }
    return { settled: current, info: analyzeLayout(current) };
  }

  /** 上層に露出している段階1〜3の玉を選ぶ（strictOnly=true なら真に露出している玉のみ返す） */
  function findExposedUpperTarget(settled, bowl, strictOnly) {
    var exposed = [];
    for (var i = 0; i < settled.length; i++) {
      var b = settled[i];
      if (b.stage > 3) continue;
      var blocked = false;
      for (var j = 0; j < settled.length; j++) {
        if (i === j) continue;
        var o = settled[j];
        if (o.y < b.y - 3 && Math.abs(o.x - b.x) < b.r + o.r * 0.72) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        exposed.push(b);
      }
    }
    if (exposed.length === 0) {
      if (strictOnly) return null;
      for (var k = 0; k < settled.length; k++) {
        if (settled[k].stage <= 3) exposed.push(settled[k]);
      }
    }
    var centerX = (bowl.x0 + bowl.x1) * 0.5;
    exposed.sort(function (a, b) {
      var aSafe = a.x >= bowl.x0 + 54 && a.x <= bowl.x1 - 54 ? 0 : 1;
      var bSafe = b.x >= bowl.x0 + 54 && b.x <= bowl.x1 - 54 ? 0 : 1;
      if (aSafe !== bSafe) return aSafe - bSafe;
      var aTop = a.y - a.r;
      var bTop = b.y - b.r;
      if (Math.abs(aTop - bTop) > 10) return aTop - bTop;
      return Math.abs(a.x - centerX) - Math.abs(b.x - centerX);
    });
    return exposed[0] || null;
  }

  function isCandidateAcceptable(settled, info, bowl) {
    if (!hasExpectedInitialCounts(settled)) return false;
    if (info.sameContacts.length !== 0) return false;
    if (info.oneMovePairs.length < 2 || info.oneMovePairs.length > 3) return false;
    var target = findExposedUpperTarget(settled, bowl, true);
    if (!target) return false;
    return true;
  }

  function buildVerifiedFallback(Matter, bowl) {
    var logicalBowl = getLogicalBowl();
    var centerX = (logicalBowl.x0 + logicalBowl.x1) * 0.5;
    var floorY = logicalBowl.y1 - 4;
    var placements = FALLBACK_TEMPLATE.map(function (item) {
      return {
        stage: item.stage,
        x: centerX + item.dx,
        y: floorY - item.dy
      };
    });
    var settled = simulateSettle(Matter, logicalBowl, placements);
    var rnd = Kaeru.mulberry32(0x12345678);
    var fixed = tryFixSameStageContacts(Matter, logicalBowl, settled, rnd);
    return {
      settled: fixed.settled,
      info: fixed.info,
      usedFallback: true
    };
  }

  /**
   * 初期盤面11個を生成＋事前セットル＋1球目整合
   * - 引数 bowl は互換のため受け取るが、常に共通論理座標（LOGICAL_BOWL）で生成する
   */
  function generateInitialBoard(Matter, bowl, dailyData, opts) {
    opts = opts || {};
    var logicalBowl = getLogicalBowl();
    var centerX = (logicalBowl.x0 + logicalBowl.x1) * 0.5;
    var floorY = logicalBowl.y1 - 4;
    var accepted = null;
    var usedFallback = false;

    if (!opts.forceFallback) {
      var baseMirror = dailyData.mirrorInitial ? -1 : 1;
      var maxAttempts = TEMPLATES.length * 4;
      for (var attempt = 0; attempt < maxAttempts; attempt++) {
        var tOffset = attempt % TEMPLATES.length;
        var pass = Math.floor(attempt / TEMPLATES.length);
        var tIdx = (dailyData.templateIndex + tOffset) % TEMPLATES.length;
        var tpl = TEMPLATES[tIdx];
        var mirror = pass % 2 === 0 ? baseMirror : -baseMirror;
        var jitterScale = pass >= 2 ? 9.0 : 6.0;
        var rnd = Kaeru.mulberry32((dailyData.initialSeed + attempt * 2654435761) >>> 0);

        var placements = [];
        for (var i = 0; i < tpl.length; i++) {
          var item = tpl[i];
          var jitterX = (rnd() - 0.5) * jitterScale;
          var jitterY = (rnd() - 0.5) * 2.0;
          placements.push({
            stage: item.stage,
            x: centerX + item.dx * mirror + jitterX,
            y: floorY - item.dy + jitterY
          });
        }

        var settled = simulateSettle(Matter, logicalBowl, placements);
        var fixed = tryFixSameStageContacts(Matter, logicalBowl, settled, rnd);
        if (isCandidateAcceptable(fixed.settled, fixed.info, logicalBowl)) {
          accepted = fixed;
          break;
        }
      }
    }

    if (!accepted) {
      accepted = buildVerifiedFallback(Matter, logicalBowl);
      usedFallback = true;
    }

    var finalBalls = accepted.settled;
    var finalInfo = accepted.info;
    var target = findExposedUpperTarget(finalBalls, logicalBowl, true) || findExposedUpperTarget(finalBalls, logicalBowl, false);

    // 1球目の段階を露出上層玉と一致させ（波1の20球内訳 7/7/6/0 は不変）、その少し横から落とす
    if (dailyData && dailyData.queue && dailyData.queue.length > 0 && target) {
      if (dailyData.queue[0] !== target.stage) {
        var wave1Limit = Math.min(Kaeru.RULES.BAG_SIZE || 20, dailyData.queue.length);
        for (var q = 1; q < wave1Limit; q++) {
          if (dailyData.queue[q] === target.stage) {
            var swapTmp = dailyData.queue[0];
            dailyData.queue[0] = dailyData.queue[q];
            dailyData.queue[q] = swapTmp;
            break;
          }
        }
      }
      var offsetDir = target.x > centerX ? -1 : 1;
      var offsetPx = target.r * 2 + 12;
      var spawnX0 = target.x + offsetDir * offsetPx;
      var r0 = Kaeru.STAGES[dailyData.queue[0]].radius;
      spawnX0 = Math.max(logicalBowl.x0 + r0 + 10, Math.min(logicalBowl.x1 - r0 - 10, spawnX0));
      dailyData.spawnXs[0] = Math.round(spawnX0);
    }

    var minTopY = logicalBowl.y1;
    for (var m = 0; m < finalBalls.length; m++) {
      var topY = finalBalls[m].y - finalBalls[m].r;
      if (topY < minTopY) minTopY = topY;
    }
    var heightRatio = (logicalBowl.y1 - minTopY) / logicalBowl.h;

    return {
      balls: finalBalls,
      sameStageContactCount: finalInfo.sameContacts.length,
      oneMovePairCount: finalInfo.oneMovePairs.length,
      heightRatio: heightRatio,
      usedFallback: usedFallback,
      firstTarget: target ? { x: target.x, y: target.y, stage: target.stage, r: target.r } : null
    };
  }

  /**
   * v2.2 共通合体確定エンジン（条件付き保留＋飛び級＋押し出し分離・1.5px/step合算上限）
   * - ゲーム本体(game.js)と目安点シミュ(initial_board.js)の双方から同一処理を呼び出し、判定・得点の完全一致を保証する
   */
  function isChainActiveAt(c, simTime) {
    return !!(c && simTime <= c.expiresAt);
  }

  function canInheritChainAt(body, simTime) {
    return !(body && body.noChainInheritUntil > 0 && simTime < body.noChainInheritUntil);
  }

  function tagCausalChainAt(body, groupId, expiresAt, rainCaused, simTime, rainScoreAttributed) {
    if (!body || body.mergedFlag || body.isMoss) return;
    if (!canInheritChainAt(body, simTime)) return;
    body.causalChain = {
      groupId: groupId,
      expiresAt: expiresAt,
      rainCaused: !!rainCaused,
      rainScoreAttributed: rainScoreAttributed !== undefined ? !!rainScoreAttributed : false
    };
  }

  function stepMerges(ctx) {
    var Matter = ctx.Matter;
    var World = Matter.World;
    var Body = Matter.Body;
    var engine = ctx.engine;
    var balls = ctx.balls;
    var simTime = ctx.simTime;
    var STEP_MS = ctx.STEP_MS || (1000 / 60);
    var dtSq = STEP_MS * STEP_MS;
    var collisionCandidates = ctx.collisionCandidates;
    var mergeHolds = ctx.mergeHolds;
    var chainState = ctx.chainState;
    var spawnedCount = ctx.spawnedCount || 0;

    var MAX_HOLD_STEPS = Kaeru.RULES.MERGE_HOLD_MAX_STEPS || 4;
    var GAP_RATIO = Kaeru.RULES.MERGE_LEAPFROG_GAP_RATIO || 0.15;
    var CAND_WIN_SEC = Kaeru.RULES.MERGE_CANDIDATE_WINDOW_SEC || 0.080;
    var LEAP_MULT = Kaeru.RULES.MERGE_LEAPFROG_SCORE_MULT || 1.5;
    var MAX_PUSH_DV = Kaeru.RULES.MERGE_PUSHOUT_MAX_DV_STEP || 1.5;

    var commits = [];
    var claimedIds = {};

    // ------------------------------------------------------------------
    // 1. 既存の条件付き保留（最大4物理ステップ）を1ステップ進める
    // ------------------------------------------------------------------
    var nextHolds = [];
    for (var hi = 0; hi < mergeHolds.length; hi++) {
      var hold = mergeHolds[hi];
      var hA = hold.bodyA;
      var hB = hold.bodyB;
      if (!hA || !hB || hA.mergedFlag || hB.mergedFlag || balls.indexOf(hA) === -1 || balls.indexOf(hB) === -1) {
        if (hA) hA.inMergeHold = false;
        if (hB) hB.inMergeHold = false;
        continue;
      }

      hold.stepsHeld += 1;
      var hStage = hold.stage;
      var hR = Kaeru.STAGES[hStage].radius;
      var triggerGap = GAP_RATIO * hR + 1e-6;

      var bestC = null;
      var bestCGap = Infinity;
      for (var ci = 0; ci < balls.length; ci++) {
        var cand = balls[ci];
        if (!cand || cand === hA || cand === hB || cand.mergedFlag || cand.inMergeHold || cand.isMoss || claimedIds[cand.id]) continue;
        if (cand.stage !== hStage) continue;
        var gA = Math.hypot(cand.position.x - hA.position.x, cand.position.y - hA.position.y) - 2 * hR;
        var gB = Math.hypot(cand.position.x - hB.position.x, cand.position.y - hB.position.y) - 2 * hR;
        var mg = Math.min(gA, gB);
        if (mg <= triggerGap) {
          if (!bestC || mg < bestCGap - 1e-6 || (Math.abs(mg - bestCGap) <= 1e-6 && cand.id < bestC.id)) {
            bestC = cand;
            bestCGap = mg;
          }
        }
      }

      if (bestC) {
        hA.inMergeHold = false;
        hB.inMergeHold = false;
        claimedIds[hA.id] = true;
        claimedIds[hB.id] = true;
        claimedIds[bestC.id] = true;
        commits.push({
          bodies: [hA, hB, bestC],
          stage: hStage,
          isLeapfrog: true,
          stepsHeld: hold.stepsHeld
        });
      } else if (hold.stepsHeld >= MAX_HOLD_STEPS) {
        hA.inMergeHold = false;
        hB.inMergeHold = false;
        claimedIds[hA.id] = true;
        claimedIds[hB.id] = true;
        commits.push({
          bodies: [hA, hB],
          stage: hStage,
          isLeapfrog: false,
          stepsHeld: hold.stepsHeld
        });
      } else {
        nextHolds.push(hold);
      }
    }
    mergeHolds.length = 0;
    for (var nh = 0; nh < nextHolds.length; nh++) {
      mergeHolds.push(nextHolds[nh]);
    }

    // ------------------------------------------------------------------
    // 2. 今ステップの新規接触ペアから連結成分を作り、即時確定 or 保留を振り分ける
    // ------------------------------------------------------------------
    var valid = [];
    var seenPairKey = {};
    for (var i = 0; i < collisionCandidates.length; i++) {
      var c = collisionCandidates[i];
      var a = c.bodyA;
      var b = c.bodyB;
      if (!a || !b || a.mergedFlag || b.mergedFlag || a.inMergeHold || b.inMergeHold) continue;
      if (a.isMoss || b.isMoss || Kaeru.isMossStage(a.stage) || Kaeru.isMossStage(b.stage)) continue;
      if (claimedIds[a.id] || claimedIds[b.id]) continue;
      if (a.stage !== b.stage) continue;
      // v3.8 慈雨中の7+7旅立ち保留：rainStep < 156 の間のみ段階7ペアを合体候補から除外
      if (ctx.isRainActive && a.stage >= 7 && b.stage >= 7) continue;
      if (balls.indexOf(a) === -1 || balls.indexOf(b) === -1) continue;

      var low = Math.min(a.id, b.id);
      var high = Math.max(a.id, b.id);
      var key = low + ":" + high;
      if (seenPairKey[key]) continue;
      seenPairKey[key] = true;

      var dist = Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y);
      var sumR = a.circleRadius + b.circleRadius;
      if (dist <= sumR + 0.08) {
        valid.push({ bodyA: a, bodyB: b, pen: dist - sumR, lowId: low, highId: high });
      }
    }
    collisionCandidates.length = 0;

    valid.sort(function (p1, p2) {
      if (Math.abs(p1.pen - p2.pen) > 1e-6) return p1.pen - p2.pen;
      if (p1.lowId !== p2.lowId) return p1.lowId - p2.lowId;
      return p1.highId - p2.highId;
    });

    // 同段階接触グラフの連結成分を構築
    var nodeMap = {};
    var adjMap = {};
    for (var ei = 0; ei < valid.length; ei++) {
      var e = valid[ei];
      nodeMap[e.bodyA.id] = e.bodyA;
      nodeMap[e.bodyB.id] = e.bodyB;
      if (!adjMap[e.bodyA.id]) adjMap[e.bodyA.id] = [];
      if (!adjMap[e.bodyB.id]) adjMap[e.bodyB.id] = [];
      adjMap[e.bodyA.id].push(e.bodyB.id);
      adjMap[e.bodyB.id].push(e.bodyA.id);
    }

    var visited = {};
    var components = [];
    var allNodeIds = Object.keys(nodeMap).map(Number).sort(function (x, y) { return x - y; });
    for (var ni = 0; ni < allNodeIds.length; ni++) {
      var startId = allNodeIds[ni];
      if (visited[startId]) continue;
      var compIds = [];
      var qIds = [startId];
      visited[startId] = true;
      while (qIds.length > 0) {
        var cur = qIds.shift();
        compIds.push(cur);
        var nbrs = adjMap[cur] || [];
        for (var k = 0; k < nbrs.length; k++) {
          if (!visited[nbrs[k]]) {
            visited[nbrs[k]] = true;
            qIds.push(nbrs[k]);
          }
        }
      }
      compIds.sort(function (x, y) { return x - y; });
      var compIdSet = {};
      for (var s = 0; s < compIds.length; s++) compIdSet[compIds[s]] = true;
      var compEdges = [];
      for (var ce = 0; ce < valid.length; ce++) {
        if (compIdSet[valid[ce].bodyA.id] && compIdSet[valid[ce].bodyB.id]) {
          compEdges.push(valid[ce]);
        }
      }
      components.push({
        minId: compIds[0],
        ids: compIds,
        idSet: compIdSet,
        bodies: compIds.map(function (id) { return nodeMap[id]; }),
        edges: compEdges,
        stage: nodeMap[compIds[0]].stage
      });
    }

    // 接触成分に属する全ID集合（2玉ペアの3玉目候補探索で別成分と干渉しないようにする）
    var inAnyComponent = {};
    for (var ci0 = 0; ci0 < components.length; ci0++) {
      var cIds0 = components[ci0].ids;
      for (var ci1 = 0; ci1 < cIds0.length; ci1++) inAnyComponent[cIds0[ci1]] = ci0;
    }

    function pickMinDegreeEdge(edgeList) {
      var deg = {};
      for (var de = 0; de < edgeList.length; de++) {
        var re = edgeList[de];
        deg[re.bodyA.id] = (deg[re.bodyA.id] || 0) + 1;
        deg[re.bodyB.id] = (deg[re.bodyB.id] || 0) + 1;
      }
      var bestIdx = 0;
      var bestScore = Infinity;
      for (var pe = 0; pe < edgeList.length; pe++) {
        var candE = edgeList[pe];
        var minDeg = Math.min(deg[candE.bodyA.id] || 99, deg[candE.bodyB.id] || 99);
        var sumDeg = (deg[candE.bodyA.id] || 99) + (deg[candE.bodyB.id] || 99);
        var sc = minDeg * 1000 + sumDeg;
        if (sc < bestScore) {
          bestScore = sc;
          bestIdx = pe;
        }
      }
      return edgeList[bestIdx];
    }

    function buildSubComponents(subBodies, subEdges) {
      var sNodeMap = {};
      var sAdjMap = {};
      for (var sb0 = 0; sb0 < subBodies.length; sb0++) {
        var b0 = subBodies[sb0];
        sNodeMap[b0.id] = b0;
        sAdjMap[b0.id] = [];
      }
      for (var se0 = 0; se0 < subEdges.length; se0++) {
        var ed0 = subEdges[se0];
        if (!sNodeMap[ed0.bodyA.id] || !sNodeMap[ed0.bodyB.id]) continue;
        sAdjMap[ed0.bodyA.id].push(ed0.bodyB.id);
        sAdjMap[ed0.bodyB.id].push(ed0.bodyA.id);
      }
      var sVisited = {};
      var sComps = [];
      var sIds = subBodies.map(function (b) { return b.id; }).sort(function (x, y) { return x - y; });
      for (var si = 0; si < sIds.length; si++) {
        var stId = sIds[si];
        if (sVisited[stId]) continue;
        var cIds = [];
        var q = [stId];
        sVisited[stId] = true;
        while (q.length > 0) {
          var curId = q.shift();
          cIds.push(curId);
          var nbrs0 = sAdjMap[curId] || [];
          for (var nb0 = 0; nb0 < nbrs0.length; nb0++) {
            if (!sVisited[nbrs0[nb0]]) {
              sVisited[nbrs0[nb0]] = true;
              q.push(nbrs0[nb0]);
            }
          }
        }
        cIds.sort(function (x, y) { return x - y; });
        var cSet = {};
        for (var k0 = 0; k0 < cIds.length; k0++) cSet[cIds[k0]] = true;
        var cEdges = subEdges.filter(function (ed) {
          return cSet[ed.bodyA.id] && cSet[ed.bodyB.id];
        });
        sComps.push({
          ids: cIds,
          bodies: cIds.map(function (id) { return sNodeMap[id]; }),
          edges: cEdges
        });
      }
      return sComps;
    }

    function scheduleStage1to5Component(subBodies, subEdges, stage) {
      if (subBodies.length >= 4) {
        // 段階1〜5の4玉以上連結成分：
        // 決定的な順序で4玉を選び、ペア合体2回＋生成玉同士の即合体を同一物理ステップで処理する
        // （直列4玉・星形4玉の双方で段階 s+2 の1玉・合体3件を実現）
        var edge1 = pickMinDegreeEdge(subEdges);
        var u1 = edge1.bodyA;
        var v1 = edge1.bodyB;
        var pickedSet = {};
        pickedSet[u1.id] = true;
        pickedSet[v1.id] = true;

        var restBodies = subBodies.filter(function (b) { return !pickedSet[b.id]; });
        var restEdges = subEdges.filter(function (ed) { return !pickedSet[ed.bodyA.id] && !pickedSet[ed.bodyB.id]; });

        var u2 = null;
        var v2 = null;
        if (restEdges.length > 0) {
          var edge2 = pickMinDegreeEdge(restEdges);
          u2 = edge2.bodyA;
          v2 = edge2.bodyB;
        } else {
          // 星形のように残り玉間に接触辺が無い場合：u1/v1 に接している玉を優先しID昇順で2玉を選ぶ
          var touchU1V1 = {};
          for (var te = 0; te < subEdges.length; te++) {
            var ted = subEdges[te];
            if (pickedSet[ted.bodyA.id] && !pickedSet[ted.bodyB.id]) touchU1V1[ted.bodyB.id] = true;
            if (pickedSet[ted.bodyB.id] && !pickedSet[ted.bodyA.id]) touchU1V1[ted.bodyA.id] = true;
          }
          var sortedRest = restBodies.slice().sort(function (a, b) {
            var ta = touchU1V1[a.id] ? 0 : 1;
            var tb = touchU1V1[b.id] ? 0 : 1;
            if (ta !== tb) return ta - tb;
            return a.id - b.id;
          });
          u2 = sortedRest[0];
          v2 = sortedRest[1];
        }

        claimedIds[u1.id] = true;
        claimedIds[v1.id] = true;
        claimedIds[u2.id] = true;
        claimedIds[v2.id] = true;
        pickedSet[u2.id] = true;
        pickedSet[v2.id] = true;

        commits.push({
          kind: "quad",
          pair1: [u1, v1],
          pair2: [u2, v2],
          bodies: [u1, v1, u2, v2],
          stage: stage,
          isLeapfrog: false,
          stepsHeld: 0
        });

        // 5玉以上の場合：残りの玉を接触辺で再分解し同じ順序規則を適用（二重消費ゼロ）
        var remBodies = subBodies.filter(function (b) { return !pickedSet[b.id]; });
        if (remBodies.length >= 2) {
          var remEdges = subEdges.filter(function (ed) { return !pickedSet[ed.bodyA.id] && !pickedSet[ed.bodyB.id]; });
          var remComps = buildSubComponents(remBodies, remEdges);
          for (var rc = 0; rc < remComps.length; rc++) {
            if (remComps[rc].bodies.length >= 2 && remComps[rc].edges.length > 0) {
              scheduleStage1to5Component(remComps[rc].bodies, remComps[rc].edges, stage);
            }
          }
        }
      } else if (subBodies.length === 3) {
        claimedIds[subBodies[0].id] = true;
        claimedIds[subBodies[1].id] = true;
        claimedIds[subBodies[2].id] = true;
        commits.push({
          bodies: subBodies.slice(),
          stage: stage,
          isLeapfrog: true,
          stepsHeld: 0
        });
      } else if (subBodies.length === 2 && subEdges.length > 0) {
        var eSingle = subEdges[0];
        claimedIds[eSingle.bodyA.id] = true;
        claimedIds[eSingle.bodyB.id] = true;
        commits.push({
          bodies: [eSingle.bodyA, eSingle.bodyB],
          stage: stage,
          isLeapfrog: false,
          stepsHeld: 0
        });
      }
    }

    for (var compIdx = 0; compIdx < components.length; compIdx++) {
      var comp = components[compIdx];
      var cStage = comp.stage;

      if (comp.bodies.length >= 4) {
        if (cStage <= 5) {
          scheduleStage1to5Component(comp.bodies, comp.edges, cStage);
        } else {
          // 段階6・7の上限処理（明文化）：
          // 段階8以上の生成を防ぐため、飛び級や同一ステップでの段階+2即合体は行わず、
          // 接触辺から互いに素な通常ペア（6+6→7、7+7→消滅特大ボーナス）のみを決定的に確定する
          var remainingEdges = comp.edges.slice();
          while (remainingEdges.length > 0) {
            var pickedEdge = pickMinDegreeEdge(remainingEdges);
            claimedIds[pickedEdge.bodyA.id] = true;
            claimedIds[pickedEdge.bodyB.id] = true;
            commits.push({
              bodies: [pickedEdge.bodyA, pickedEdge.bodyB],
              stage: cStage,
              isLeapfrog: false,
              stepsHeld: 0
            });
            remainingEdges = remainingEdges.filter(function (ed) {
              return !claimedIds[ed.bodyA.id] && !claimedIds[ed.bodyB.id];
            });
          }
        }
      } else if (comp.bodies.length === 3) {
        if (cStage <= 5) {
          claimedIds[comp.bodies[0].id] = true;
          claimedIds[comp.bodies[1].id] = true;
          claimedIds[comp.bodies[2].id] = true;
          commits.push({
            bodies: comp.bodies.slice(),
            stage: cStage,
            isLeapfrog: true,
            stepsHeld: 0
          });
        } else {
          // 段階6・7上限処理：飛び級先(段階8以上)が存在しないため通常ペア合体のみ（3玉目は盤面に残す）
          var topEdge = comp.edges[0];
          claimedIds[topEdge.bodyA.id] = true;
          claimedIds[topEdge.bodyB.id] = true;
          commits.push({
            bodies: [topEdge.bodyA, topEdge.bodyB],
            stage: cStage,
            isLeapfrog: false,
            stepsHeld: 0
          });
        }
      } else if (comp.bodies.length === 2) {
        var pA = comp.edges[0].bodyA;
        var pB = comp.edges[0].bodyB;
        if (claimedIds[pA.id] || claimedIds[pB.id]) continue;

        if (cStage >= 6) {
          claimedIds[pA.id] = true;
          claimedIds[pB.id] = true;
          commits.push({
            bodies: [pA, pB],
            stage: cStage,
            isLeapfrog: false,
            stepsHeld: 0
          });
        } else {
          // ペアの周りに3玉目候補（同段階、隙間 <= 0.15*R + 相対速度*80ms）がいるか調べる
          var pR = Kaeru.STAGES[cStage].radius;
          var immHits = [];
          var hasApproaching = false;

          for (var bi = 0; bi < balls.length; bi++) {
            var third = balls[bi];
            if (!third || third === pA || third === pB || third.mergedFlag || third.inMergeHold || third.isMoss || claimedIds[third.id]) continue;
            if (third.stage !== cStage) continue;
            if (inAnyComponent[third.id] !== undefined && inAnyComponent[third.id] !== compIdx) continue;

            var gapA = Math.hypot(third.position.x - pA.position.x, third.position.y - pA.position.y) - 2 * pR;
            var gapB = Math.hypot(third.position.x - pB.position.x, third.position.y - pB.position.y) - 2 * pR;
            var minGap = Math.min(gapA, gapB);

            if (minGap <= GAP_RATIO * pR + 1e-6) {
              immHits.push({ body: third, gap: minGap });
            } else {
              var relSpdA = Math.hypot(third.velocity.x - pA.velocity.x, third.velocity.y - pA.velocity.y) * 60;
              var relSpdB = Math.hypot(third.velocity.x - pB.velocity.x, third.velocity.y - pB.velocity.y) * 60;
              if (
                gapA <= GAP_RATIO * pR + relSpdA * CAND_WIN_SEC + 1e-6 ||
                gapB <= GAP_RATIO * pR + relSpdB * CAND_WIN_SEC + 1e-6
              ) {
                hasApproaching = true;
              }
            }
          }

          if (immHits.length === 1) {
            var hitBody = immHits[0].body;
            claimedIds[pA.id] = true;
            claimedIds[pB.id] = true;
            claimedIds[hitBody.id] = true;
            commits.push({
              bodies: [pA, pB, hitBody],
              stage: cStage,
              isLeapfrog: true,
              stepsHeld: 0
            });
          } else if (immHits.length >= 2) {
            // 4玉以上が近接 → ペア合体として即時確定
            claimedIds[pA.id] = true;
            claimedIds[pB.id] = true;
            commits.push({
              bodies: [pA, pB],
              stage: cStage,
              isLeapfrog: false,
              stepsHeld: 0
            });
          } else if (hasApproaching) {
            // 候補あり → 元の2玉をワールドに残したまま最大4物理ステップ保留
            if (pA.isGuided && ctx.onEndGuidance) ctx.onEndGuidance(pA, false);
            if (pB.isGuided && ctx.onEndGuidance) ctx.onEndGuidance(pB, false);
            if (pA.squallFalling && ctx.onEndSquallFall) ctx.onEndSquallFall(pA, false);
            if (pB.squallFalling && ctx.onEndSquallFall) ctx.onEndSquallFall(pB, false);
            pA.inMergeHold = true;
            pB.inMergeHold = true;
            claimedIds[pA.id] = true;
            claimedIds[pB.id] = true;
            mergeHolds.push({
              bodyA: pA,
              bodyB: pB,
              stage: cStage,
              stepsHeld: 0,
              maxSteps: MAX_HOLD_STEPS
            });
          } else {
            // 候補なし → このステップで即時確定（0ms）
            claimedIds[pA.id] = true;
            claimedIds[pB.id] = true;
            commits.push({
              bodies: [pA, pB],
              stage: cStage,
              isLeapfrog: false,
              stepsHeld: 0
            });
          }
        }
      }
    }

    if (commits.length === 0) return 0;

    // ------------------------------------------------------------------
    // 3. 確定リストを同一ステップで完了し、押し出し速度変化は1ステップ合算1.5px/stepで制限
    // ------------------------------------------------------------------
    var stepPushDv = {}; // bodyId -> { body, x, y }
    var executedCommits = 0;

    function executeSingleCommit(cBodies, oldStage, isLeapfrogFlag, stepsHeldVal) {
      for (var cb = 0; cb < cBodies.length; cb++) {
        if (!cBodies[cb] || cBodies[cb].mergedFlag || balls.indexOf(cBodies[cb]) === -1) {
          return null;
        }
      }

      var sumX = 0;
      var sumY = 0;
      var bodiesSnapshot = [];
      var sourcePositions = [];
      var anyFastDropBlocked = false;
      var activeGroupId = null;
      var rainCaused = false;
      var rainScoreAttributed = false;
      var carryRainReveal = false;
      var carryPeekRemaining = 0;

      for (var bIdx = 0; bIdx < cBodies.length; bIdx++) {
        var bd = cBodies[bIdx];
        if (bd.isGuided && ctx.onEndGuidance) ctx.onEndGuidance(bd, false);
        if (bd.squallFalling && ctx.onEndSquallFall) ctx.onEndSquallFall(bd, false);
        bd.squallFalling = false;
        bd.inMergeHold = false;
        bd.mergedFlag = true;
        sumX += bd.position.x;
        sumY += bd.position.y;
        bodiesSnapshot.push({ position: { x: bd.position.x, y: bd.position.y }, angle: bd.angle || 0 });
        sourcePositions.push({ x: bd.position.x, y: bd.position.y, r: bd.circleRadius });

        if (!canInheritChainAt(bd, simTime)) {
          anyFastDropBlocked = true;
        }
        if (isChainActiveAt(bd.causalChain, simTime) && activeGroupId === null) {
          activeGroupId = bd.causalChain.groupId;
        }
        if (
          (bd.rainLiftedUntil > 0 && simTime <= bd.rainLiftedUntil) ||
          (isChainActiveAt(bd.causalChain, simTime) && bd.causalChain.rainCaused)
        ) {
          rainCaused = true;
        }
        if (
          (bd.rainLiftedUntil > 0 && simTime <= bd.rainLiftedUntil && bd.rainMovedEnough) ||
          (isChainActiveAt(bd.causalChain, simTime) && bd.causalChain.rainScoreAttributed)
        ) {
          rainScoreAttributed = true;
        }
        if (bd.rainRevealTarget) carryRainReveal = true;
        if (bd.jelly && bd.jelly.peekTimer > carryPeekRemaining) {
          carryPeekRemaining = bd.jelly.peekTimer;
        }
      }

      if (anyFastDropBlocked) {
        activeGroupId = null;
      }

      var cx = sumX / cBodies.length;
      var cy = sumY / cBodies.length;
      var axis =
        cBodies.length >= 2
          ? Math.atan2(cBodies[1].position.y - cBodies[0].position.y, cBodies[1].position.x - cBodies[0].position.x)
          : 0;

      // 隣接玉（因果タグ引き継ぎ対象）を除去前に収集
      var affectedBodyIds = [];
      var affectedSeen = {};
      for (var oi = 0; oi < balls.length; oi++) {
        var other0 = balls[oi];
        if (!other0 || other0.mergedFlag) continue;
        for (var mb = 0; mb < cBodies.length; mb++) {
          var src = cBodies[mb];
          var d0 = Math.hypot(other0.position.x - src.position.x, other0.position.y - src.position.y);
          if (d0 <= src.circleRadius + 16 + other0.circleRadius) {
            if (!affectedSeen[other0.id]) {
              affectedSeen[other0.id] = true;
              affectedBodyIds.push(other0.id);
            }
            break;
          }
        }
      }

      // 連鎖グループ解決（飛び級でも実合体1回としてカウント、水増ししない）
      var grp = null;
      if (activeGroupId !== null && chainState.groups[activeGroupId]) {
        grp = chainState.groups[activeGroupId];
        grp.count += 1;
        var fromLaterGuided = false;
        for (var gi = 0; gi < cBodies.length; gi++) {
          if ((cBodies[gi].spawnOrder || 0) > grp.originSpawnedCount) {
            fromLaterGuided = true;
            break;
          }
        }
        grp.mergeTimes.push(simTime);
        if (!grp.mergeSpawnedCounts) grp.mergeSpawnedCounts = [];
        grp.mergeSpawnedCounts.push(spawnedCount);
        if (!fromLaterGuided) {
          grp.pureCount += 1;
          grp.pureMergeTimes.push(simTime);
          if (!grp.pureMergeSpawnedCounts) grp.pureMergeSpawnedCounts = [];
          grp.pureMergeSpawnedCounts.push(spawnedCount);
        }
      } else {
        var newGid = chainState.nextGroupId++;
        grp = {
          id: newGid,
          count: 1,
          pureCount: 1,
          originSpawnedCount: spawnedCount,
          afterglowApplied: false,
          mergeTimes: [simTime],
          pureMergeTimes: [simTime],
          mergeSpawnedCounts: [spawnedCount],
          pureMergeSpawnedCounts: [spawnedCount]
        };
        chainState.groups[newGid] = grp;
        activeGroupId = newGid;
      }

      // 元玉除去
      for (var rm = 0; rm < cBodies.length; rm++) {
        World.remove(engine.world, cBodies[rm]);
        var rmIdx = balls.indexOf(cBodies[rm]);
        if (rmIdx !== -1) balls.splice(rmIdx, 1);
      }

      // 段階8以上の生成を防ぐ上限ガードを明文化
      var safeLeapfrog = !!isLeapfrogFlag && oldStage <= 5;
      var chain = grp.count;
      var mult = Kaeru.RULES.CHAIN_MULTS[Math.min(Kaeru.RULES.CHAIN_MULTS.length - 1, chain)];
      // v3.8 慈雨由来合体の連鎖倍率上限（1.8倍）
      if (rainCaused && typeof Kaeru.RULES.JIU_CHAIN_MULT_CAP === "number") {
        mult = Math.min(mult, Kaeru.RULES.JIU_CHAIN_MULT_CAP);
      }
      var chainWinSec =
        Kaeru.Pacing && Kaeru.Pacing.getChainWindowSec
          ? Kaeru.Pacing.getChainWindowSec(ctx.playClockSec)
          : Kaeru.RULES.CHAIN_WINDOW_SEC;
      var expAt = simTime + chainWinSec;

      var newStage = oldStage >= 7 ? 7 : Math.min(7, safeLeapfrog ? oldStage + 2 : oldStage + 1);
      var pts =
        oldStage >= 7
          ? Math.round(Kaeru.RULES.STAGE7_PAIR_BONUS * mult)
          : Math.round(Kaeru.STAGES[newStage].score * mult * (safeLeapfrog ? LEAP_MULT : 1.0));

      // v3.1 苔玉 隣接合体ダメージ＆開花処理（本体・目安で完全共通）
      // - 合体元のいずれかの玉との中心間距離 <= r_frog + r_moss + 8px で耐久-1
      // - 2連鎖以上または飛び級なら耐久2消費で即開花
      // - 開花時は+120点（連鎖倍率・慈雨チャージ対象外）
      var mossMargin = Kaeru.RULES.MOSS_ADJACENT_MARGIN_PX !== undefined ? Kaeru.RULES.MOSS_ADJACENT_MARGIN_PX : 8;
      var mossBloomBonus = Kaeru.RULES.MOSS_BLOOM_SCORE !== undefined ? Kaeru.RULES.MOSS_BLOOM_SCORE : 120;
      var mossDmg = (chain >= 2 || safeLeapfrog) ? 2 : 1;
      var adjacentMoss = [];
      for (var mi = 0; mi < balls.length; mi++) {
        var mbBall = balls[mi];
        if (!mbBall || mbBall.mergedFlag || !mbBall.isMoss) continue;
        var isAdj = false;
        for (var si0 = 0; si0 < sourcePositions.length; si0++) {
          var sp = sourcePositions[si0];
          var dMoss = Math.hypot(mbBall.position.x - sp.x, mbBall.position.y - sp.y);
          if (dMoss <= sp.r + mbBall.circleRadius + mossMargin + 1e-6) {
            isAdj = true;
            break;
          }
        }
        if (isAdj) adjacentMoss.push(mbBall);
      }
      adjacentMoss.sort(function (a0, b0) { return a0.id - b0.id; });
      var mossEvents = [];
      var mossBloomPts = 0;
      for (var am = 0; am < adjacentMoss.length; am++) {
        var mossB = adjacentMoss[am];
        var prevHp = mossB.mossHp !== undefined ? mossB.mossHp : (Kaeru.RULES.MOSS_MAX_HP || 2);
        var nextHp = Math.max(0, prevHp - mossDmg);
        mossB.mossHp = nextHp;
        if (nextHp <= 0) {
          if (mossB.isGuided && ctx.onEndGuidance) ctx.onEndGuidance(mossB, false);
          mossB.mergedFlag = true;
          World.remove(engine.world, mossB);
          var mIdx = balls.indexOf(mossB);
          if (mIdx !== -1) balls.splice(mIdx, 1);
          mossBloomPts += mossBloomBonus;
          mossEvents.push({
            bodyId: mossB.id,
            x: mossB.position.x,
            y: mossB.position.y,
            prevHp: prevHp,
            nextHp: 0,
            bloomed: true,
            bySpecial: mossDmg >= 2,
            pts: mossBloomBonus
          });
        } else {
          mossEvents.push({
            bodyId: mossB.id,
            x: mossB.position.x,
            y: mossB.position.y,
            prevHp: prevHp,
            nextHp: nextHp,
            bloomed: false,
            bySpecial: false,
            pts: 0
          });
        }
      }

      var newBody = null;
      if (oldStage < 7) {
        newBody = ctx.spawnNewBall(newStage, cx, cy, axis);
        newBody.spawnOrder = grp.originSpawnedCount;
        tagCausalChainAt(newBody, activeGroupId, expAt, rainCaused, simTime, rainScoreAttributed);

        // 合体押し出し：力と連鎖タグ付けを分離
        // - 連鎖タグは従来どおり近傍へ付与（急ぎ落とし0.30s保護を除く）
        // - 力は「生成玉と同段階の玉」と「誘導中の玉」にかけない
        // - 速度変化上限 1.5 px/step は1物理ステップ内の合算で適用
        var newR = Kaeru.STAGES[newStage].radius;
        for (var pi = 0; pi < balls.length; pi++) {
          var other = balls[pi];
          if (!other || other === newBody || other.mergedFlag) continue;
          var dx = other.position.x - cx;
          var dy = other.position.y - cy;
          var dist2 = Math.hypot(dx, dy);
          var reach = newR + other.circleRadius + 28;
          if (dist2 > 0.1 && dist2 < reach) {
            tagCausalChainAt(other, activeGroupId, expAt, rainCaused, simTime, rainScoreAttributed);
            if (other.stage !== newStage && !other.isGuided) {
              var forceMag = (1 - dist2 / reach) * (0.008 + newStage * 0.0025);
              var fx = (dx / dist2) * forceMag;
              var fy = (dy / dist2) * forceMag - forceMag * 0.25;
              var dvx = (fx / other.mass) * dtSq;
              var dvy = (fy / other.mass) * dtSq;
              if (!stepPushDv[other.id]) {
                stepPushDv[other.id] = { body: other, x: 0, y: 0 };
              }
              stepPushDv[other.id].x += dvx;
              stepPushDv[other.id].y += dvy;
            }
          }
        }
      }

      for (var ai = 0; ai < affectedBodyIds.length; ai++) {
        for (var fi = 0; fi < balls.length; fi++) {
          if (balls[fi].id === affectedBodyIds[ai]) {
            tagCausalChainAt(balls[fi], activeGroupId, expAt, rainCaused, simTime, rainScoreAttributed);
            break;
          }
        }
      }

      executedCommits++;

      if (ctx.onCommitMerge) {
        ctx.onCommitMerge({
          oldStage: oldStage,
          newStage: newStage,
          isLeapfrog: safeLeapfrog,
          stepsHeld: stepsHeldVal || 0,
          spawnedCountAtMerge: spawnedCount,
          cx: cx,
          cy: cy,
          axis: axis,
          pts: pts,
          chain: chain,
          groupId: activeGroupId,
          group: grp,
          newBody: newBody,
          bodiesSnapshot: bodiesSnapshot,
          rainCaused: rainCaused,
          rainScoreAttributed: rainScoreAttributed,
          carryRainReveal: carryRainReveal,
          carryPeekRemaining: carryPeekRemaining,
          affectedBodyIds: affectedBodyIds,
          mossEvents: mossEvents,
          mossBloomPts: mossBloomPts
        });
      }

      return newBody;
    }

    for (var cm = 0; cm < commits.length; cm++) {
      var commit = commits[cm];
      if (commit.kind === "quad" && commit.stage <= 5) {
        // 段階1〜5の4玉連結：同一物理ステップでペア合体2回＋生成玉同士の即合体を処理（計3件・段階s+2の1玉）
        var mid1 = executeSingleCommit(commit.pair1, commit.stage, false, 0);
        var mid2 = executeSingleCommit(commit.pair2, commit.stage, false, 0);
        if (mid1 && mid2 && !mid1.mergedFlag && !mid2.mergedFlag && commit.stage + 1 < 7) {
          executeSingleCommit([mid1, mid2], commit.stage + 1, false, 0);
        }
      } else {
        executeSingleCommit(commit.bodies, commit.stage, commit.isLeapfrog, commit.stepsHeld);
      }
    }

    // 1物理ステップ内の押し出し速度変化合算に 1.5 px/step 上限を適用
    var pushKeys = Object.keys(stepPushDv);
    for (var pk = 0; pk < pushKeys.length; pk++) {
      var entry = stepPushDv[pushKeys[pk]];
      var pb = entry.body;
      if (!pb || pb.mergedFlag || balls.indexOf(pb) === -1) continue;
      var mag = Math.hypot(entry.x, entry.y);
      if (mag > MAX_PUSH_DV) {
        var sc = MAX_PUSH_DV / mag;
        entry.x *= sc;
        entry.y *= sc;
      }
      Body.applyForce(pb, pb.position, {
        x: (entry.x * pb.mass) / dtSq,
        y: (entry.y * pb.mass) / dtSq
      });
    }

    return executedCommits;
  }

  Kaeru.MergeCore = {
    isChainActive: isChainActiveAt,
    canInheritChain: canInheritChainAt,
    tagCausalChain: tagCausalChainAt,
    stepMerges: stepMerges
  };

  /**
   * 本体(game.js)と目安点シミュ(initial_board.js)で完全共有する
   * 余韻・出現条件・終局静穏待ちロジック（v2.2 review15 指示1・3）
   */
  var AFTERGLOW_KIND_RANK = { chain4: 1, first_birth_5: 2 };

  function applyMergeAfterglow(currentSeq, info, isFirstInMatch, playClockSec) {
    // 段階7初誕生（大合唱）：専用保留で大合唱本編を再生するため余韻期限は加算しない
    if (info.oldStage < 7 && info.newStage === 7 && isFirstInMatch) {
      if (info.chain >= 4 && info.group && !info.group.afterglowApplied) {
        info.group.afterglowApplied = true;
      }
      return currentSeq;
    }

    // 残す余韻は「4連鎖以上のグループ初回 0.35秒」と「段階5初誕生 0.50秒」のみ
    // 段階6初誕生（プチ合唱）は本編演出のみで出現期限へ加算しない
    // 同時成立時は期限の最大値を採用し、4連鎖の適用済みフラグも必ず立てる
    var waitSec = 0;
    var kind = null;
    if (info.oldStage < 7 && info.newStage === 5 && isFirstInMatch) {
      waitSec = Math.max(waitSec, Kaeru.RULES.AFTERGLOW_STAGE5_FIRST_SEC || 0.50);
      kind = "first_birth_5";
    }
    if (info.chain >= 4 && info.group && !info.group.afterglowApplied) {
      info.group.afterglowApplied = true;
      var c4Wait = Kaeru.RULES.AFTERGLOW_CHAIN4_SEC || 0.35;
      if (c4Wait > waitSec) {
        waitSec = c4Wait;
        kind = "chain4";
      }
    }
    if (waitSec <= 0) return currentSeq;

    var desiredUntil = playClockSec + waitSec;
    if (!currentSeq || playClockSec > currentSeq.untilAt + 0.01) {
      return {
        startedAt: playClockSec,
        untilAt: desiredUntil,
        capAt: desiredUntil,
        kind: kind
      };
    }
    currentSeq.untilAt = Math.max(currentSeq.untilAt, desiredUntil);
    currentSeq.capAt = Math.max(currentSeq.capAt, desiredUntil);
    if ((AFTERGLOW_KIND_RANK[kind] || 0) >= (AFTERGLOW_KIND_RANK[currentSeq.kind] || 0)) {
      currentSeq.kind = kind;
    }
    return currentSeq;
  }

  /**
   * 出現口ふさがり判定（本体・目安点共通・v3.1苔玉＆通り雨落下中対応）
   * - 生成時と同じ中心座標 (sx, sy) に対し、既存玉との中心距離が半径の和未満ならふさがりとして扱う
   */
  function findBlockingBallAtSpawn(balls, stage, spawnX, bowl) {
    var st = Kaeru.getBallSpec(stage);
    var r = st ? st.radius : 15;
    var sx = Math.max(bowl.x0 + r + 2, Math.min(bowl.x1 - r - 2, spawnX));
    var sy = Math.min(bowl.y1 - r - 4, bowl.spawnY);
    var best = null;
    var bestTopY = Infinity;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.isGuided || b.squallFalling) continue;
      var dist = Math.hypot(b.position.x - sx, b.position.y - sy);
      if (dist < b.circleRadius + r) {
        var topY = b.position.y - b.circleRadius;
        if (!best || topY < bestTopY || (topY === bestTopY && b.id < best.id)) {
          best = b;
          bestTopY = topY;
        }
      }
    }
    return best;
  }

  /**
   * 側壁の内面境界制約（本体・目安点共通）
   * - 物理更新で玉が側壁の内面（x0 + r .. x1 - r）を越える移動を内面接触位置までに制限し、
   *   壁外側へ向かう法線速度を解消する。
   */
  function enforceSideWallBounds(Matter, balls, bowl) {
    if (!Matter || !Matter.Body || !balls || !bowl) return 0;
    var Body = Matter.Body;
    var clampedCount = 0;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.isStatic) continue;
      var bSpec = Kaeru.getBallSpec(b.stage);
      var r = b.circleRadius || (bSpec ? bSpec.radius : 15);
      var minX = bowl.x0 + r;
      var maxX = bowl.x1 - r;
      if (b.position.x < minX) {
        Body.setPosition(b, { x: minX, y: b.position.y });
        if (b.velocity.x < 0) {
          Body.setVelocity(b, { x: 0, y: b.velocity.y });
        }
        clampedCount++;
      } else if (b.position.x > maxX) {
        Body.setPosition(b, { x: maxX, y: b.position.y });
        if (b.velocity.x > 0) {
          Body.setVelocity(b, { x: 0, y: b.velocity.y });
        }
        clampedCount++;
      }
    }
    return clampedCount;
  }

  /**
   * ライフ・こぼれ・緩和状態の共通初期化（本体・目安点共通・v3.1 旅立ち回復上限追跡付き）
   */
  function createLifeSpillState() {
    return {
      lives: Kaeru.RULES.MAX_LIVES,
      lifeRecoverCount: 0,
      spillCount: 0,
      spillCooldown: 0,
      spillBreatherUntilClockSec: 0,
      tempoRewindBalls: 0,
      spawnBlockedTimer: 0
    };
  }

  /**
   * 段階7+7「旅立ち」によるライフ回復（v3.1：1試合最大2回まで、満タン時は回数を消費しない・本体・目安点共通）
   */
  function recoverLifeOnDeparture(lifeState) {
    var maxRecover = Kaeru.RULES.DEPARTURE_LIFE_RECOVER_MAX;
    if (maxRecover !== undefined && (lifeState.lifeRecoverCount || 0) >= maxRecover) {
      return false;
    }
    if (lifeState.lives >= Kaeru.RULES.MAX_LIVES) {
      return false;
    }
    var prev = lifeState.lives;
    lifeState.lives = Math.min(Kaeru.RULES.MAX_LIVES, lifeState.lives + 1);
    if (lifeState.lives > prev) {
      lifeState.lifeRecoverCount = (lifeState.lifeRecoverCount || 0) + 1;
      return true;
    }
    return false;
  }

  /** v3.1 苔玉共通ロジック（本体・目安点共通） */
  function isMossBallWeatherTarget(ball, spawnedCount) {
    if (!ball || ball.mergedFlag || !ball.isMoss || ball.isGuided) return false;
    var limit = Kaeru.RULES.MOSS_WEATHER_BALLS || 45;
    return (ball.spawnOrder || 0) > 0 && ((spawnedCount || 0) - ball.spawnOrder) >= limit;
  }

  function countActiveMossBalls(balls, opts) {
    var count = 0;
    if (!balls) return 0;
    var excludeWeathering = !!(opts && opts.excludeWeathering);
    var spawnedCount = opts && opts.spawnedCount !== undefined ? opts.spawnedCount : 0;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || !b.isMoss) continue;
      if (excludeWeathering && isMossBallWeatherTarget(b, spawnedCount)) continue;
      count++;
    }
    return count;
  }

  function resolveNextSpawnStage(rawStage, nextBallNum1Based, balls, opts) {
    if (!Kaeru.isMossStage(rawStage)) {
      return { stage: rawStage, replacedFromMoss: false };
    }
    var cap = Kaeru.Pacing.getMossSimultaneousCap(nextBallNum1Based);
    var countOpts = opts && opts.excludeWeathering
      ? {
          excludeWeathering: true,
          spawnedCount: opts.spawnedCount !== undefined
            ? opts.spawnedCount
            : Math.max(0, (nextBallNum1Based || 1) - 1)
        }
      : null;
    if (countActiveMossBalls(balls, countOpts) >= cap) {
      return {
        stage: Kaeru.RULES.MOSS_CAP_REPLACEMENT_STAGE || 2,
        replacedFromMoss: true
      };
    }
    return { stage: Kaeru.MOSS_STAGE, replacedFromMoss: false };
  }

  function getMossRemainingWeatherBalls(ball, spawnedCount) {
    var limit = Kaeru.RULES.MOSS_WEATHER_BALLS || 45;
    var age = Math.max(0, (spawnedCount || 0) - (ball && ball.spawnOrder ? ball.spawnOrder : 0));
    return Math.max(0, limit - age);
  }

  function weatherExpiredMossBalls(Matter, engine, balls, spawnedCount, onWeather) {
    var expired = [];
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (isMossBallWeatherTarget(b, spawnedCount)) {
        expired.push(b);
      }
    }
    if (expired.length === 0) return [];
    expired.sort(function (a, b) { return a.id - b.id; });
    var World = Matter.World;
    var out = [];
    for (var k = 0; k < expired.length; k++) {
      var mb = expired[k];
      mb.mergedFlag = true;
      World.remove(engine.world, mb);
      var idx = balls.indexOf(mb);
      if (idx !== -1) balls.splice(idx, 1);
      var ev = {
        bodyId: mb.id,
        x: mb.position.x,
        y: mb.position.y,
        spawnOrder: mb.spawnOrder || 0,
        age: spawnedCount - (mb.spawnOrder || 0)
      };
      out.push(ev);
      if (onWeather) onWeather(ev, mb);
    }
    return out;
  }

  /** v3.1 通り雨ステートマシン（本体・目安点共通） */
  function createSquallState(dateKey) {
    var plan = Kaeru.createSquallWavePlan(dateKey, 1);
    return {
      dateKey: dateKey,
      nextSquallIndex: 1,
      nextTriggerBall: plan.triggerBall,
      plan: plan,
      phase: "idle", // "idle" | "pinch_wait" | "dropping" | "settling" | "post_wait"
      pinchWaitStartSpawned: 0,
      activeItems: [],
      waveStartSimTime: 0,
      nextDropIndex: 0,
      nextDropSimTime: 0,
      postWaitUntilSimTime: 0,
      squallResumeSpawnAtClockSec: 0,
      halved: false,
      triggerCount: 0,
      halvedCount: 0,
      pinchWaitCount: 0,
      totalBallsDropped: 0,
      log: []
    };
  }

  function isSquallActive(squallState) {
    return !!(
      squallState &&
      (squallState.phase === "dropping" ||
        squallState.phase === "settling" ||
        squallState.phase === "post_wait")
    );
  }

  function isOverflowGraceActive(balls, lifeState) {
    if (lifeState && lifeState.spawnBlockedTimer > 1e-9) return true;
    if (balls) {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (b && !b.mergedFlag && b.overflowTimer > 1e-9) return true;
      }
    }
    return false;
  }

  function getSquallWarningInfo(squallState, spawnedCount) {
    if (!Kaeru.RULES.SQUALL_ENABLED || !squallState) return null;
    if (isSquallActive(squallState)) {
      return {
        active: true,
        state: squallState.phase,
        ballsUntil: 0,
        isPinchWait: false,
        pinchWaitRemaining: 0,
        halved: !!squallState.halved,
        items: squallState.activeItems,
        squallIndex: squallState.nextSquallIndex,
        triggerBall: squallState.nextTriggerBall
      };
    }
    if (squallState.phase === "pinch_wait") {
      var waited = Math.max(0, spawnedCount - squallState.pinchWaitStartSpawned);
      var maxWait = Kaeru.RULES.SQUALL_PINCH_MAX_WAIT_BALLS || 3;
      return {
        active: true,
        state: "pinch_wait",
        ballsUntil: 0,
        isPinchWait: true,
        pinchWaitRemaining: Math.max(0, maxWait - waited),
        halved: false,
        items: squallState.plan ? squallState.plan.items : [],
        squallIndex: squallState.nextSquallIndex,
        triggerBall: squallState.nextTriggerBall
      };
    }
    var ballsUntil = squallState.nextTriggerBall - spawnedCount;
    var warnWindow = Kaeru.RULES.SQUALL_WARN_BALLS || 3;
    if (ballsUntil <= warnWindow && ballsUntil >= 1) {
      return {
        active: true,
        state: "warning",
        ballsUntil: ballsUntil,
        isPinchWait: false,
        pinchWaitRemaining: 0,
        halved: false,
        items: squallState.plan ? squallState.plan.items : [],
        squallIndex: squallState.nextSquallIndex,
        triggerBall: squallState.nextTriggerBall
      };
    }
    if (ballsUntil <= 0) {
      return {
        active: true,
        state: "pending",
        ballsUntil: 0,
        isPinchWait: false,
        pinchWaitRemaining: 0,
        halved: false,
        items: squallState.plan ? squallState.plan.items : [],
        squallIndex: squallState.nextSquallIndex,
        triggerBall: squallState.nextTriggerBall
      };
    }
    return null;
  }

  function computeSquallSafeSpawnY(balls, stage, spawnX, bowl) {
    var spec = Kaeru.getBallSpec(stage);
    var r = spec ? spec.radius : 15;
    var sx = Math.max(bowl.x0 + r + 2, Math.min(bowl.x1 - r - 2, spawnX));
    var sy = Math.min(bowl.y1 - r - 4, bowl.spawnY);
    if (!balls || balls.length === 0) return sy;
    for (var pass = 0; pass < 4; pass++) {
      var adjusted = false;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b || b.mergedFlag) continue;
        var dx = b.position.x - sx;
        var sumR = b.circleRadius + r + 1.5;
        if (Math.abs(dx) < sumR) {
          var dist = Math.hypot(dx, b.position.y - sy);
          if (dist < sumR) {
            var dyNeeded = Math.sqrt(Math.max(0, sumR * sumR - dx * dx));
            var candidateY = b.position.y - dyNeeded;
            if (candidateY < sy) {
              sy = candidateY;
              adjusted = true;
            }
          }
        }
      }
      if (!adjusted) break;
    }
    return sy;
  }

  function evaluateSquallBeforeNormalSpawn(params) {
    var st = params.squallState;
    if (!Kaeru.RULES.SQUALL_ENABLED || !st) return { action: "none" };
    if (isSquallActive(st)) return { action: "hold" };

    var balls = params.balls || [];
    var lifeState = params.lifeState;
    var spawnedCount = params.spawnedCount || 0;
    var stackHeightRatio = params.stackHeightRatio || 0;
    var simTime = params.simTime || 0;
    var playClockSec = params.playClockSec || 0;
    var step = params.physicsStepCount || 0;

    // 保留条件：慈雨中・フル大合唱中・こぼれ猶予中・こぼれ後ひと息中は解除まで保留
    var breatherActive = lifeState && lifeState.spillBreatherUntilClockSec > 0 && playClockSec < lifeState.spillBreatherUntilClockSec - 1e-6;
    if (params.isRainActive || params.isGrandChorusActive || breatherActive || isOverflowGraceActive(balls, lifeState)) {
      return { action: "hold_condition" };
    }

    var highRatio = Kaeru.RULES.SQUALL_PINCH_HIGH_RATIO !== undefined ? Kaeru.RULES.SQUALL_PINCH_HIGH_RATIO : 0.85;
    var reliefRatio = Kaeru.RULES.SQUALL_PINCH_RELIEF_RATIO !== undefined ? Kaeru.RULES.SQUALL_PINCH_RELIEF_RATIO : 0.72;
    var maxWaitBalls = Kaeru.RULES.SQUALL_PINCH_MAX_WAIT_BALLS !== undefined ? Kaeru.RULES.SQUALL_PINCH_MAX_WAIT_BALLS : 3;

    var shouldTrigger = false;
    var halved = false;

    if (st.phase === "idle") {
      if (spawnedCount < st.nextTriggerBall - 1) {
        return { action: "none" };
      }
      if (stackHeightRatio >= highRatio - 1e-9) {
        st.phase = "pinch_wait";
        st.pinchWaitStartSpawned = spawnedCount;
        st.pinchWaitCount++;
        return { action: "pinch_wait", waited: 0 };
      }
      shouldTrigger = true;
      halved = false;
    } else if (st.phase === "pinch_wait") {
      var waited = spawnedCount - st.pinchWaitStartSpawned;
      if (stackHeightRatio < reliefRatio - 1e-9) {
        shouldTrigger = true;
        halved = false;
      } else if (waited >= maxWaitBalls) {
        shouldTrigger = true;
        halved = true;
      } else {
        return { action: "pinch_wait", waited: waited };
      }
    }

    if (!shouldTrigger) return { action: "none" };

    var planItems = st.plan ? st.plan.items : [];
    var chosen = halved && planItems.length >= 2
      ? [planItems[0], planItems[planItems.length - 1]]
      : planItems.slice();

    st.phase = "dropping";
    st.halved = halved;
    st.activeItems = chosen.map(function (it) {
      return {
        laneIndex: it.laneIndex,
        x: it.x,
        stage: it.stage,
        spawned: false,
        bodyId: null
      };
    });
    st.waveStartSimTime = simTime;
    st.nextDropIndex = 0;
    st.nextDropSimTime = simTime;
    st.triggerCount++;
    if (halved) st.halvedCount++;
    st.log.push({
      squallIndex: st.nextSquallIndex,
      scheduledBall: st.nextTriggerBall,
      triggeredAtSpawnedCount: spawnedCount,
      step: step,
      simTime: simTime,
      playClockSec: playClockSec,
      stackHeightRatio: stackHeightRatio,
      halved: halved,
      items: chosen.map(function (it) { return { x: it.x, stage: it.stage }; })
    });
    return {
      action: halved ? "triggered_halved" : "triggered_full",
      halved: halved,
      squallIndex: st.nextSquallIndex
    };
  }

  function stepActiveSquall(params) {
    var st = params.squallState;
    if (!isSquallActive(st)) return { active: false, completed: false };

    var balls = params.balls || [];
    var bowl = params.bowl;
    var simTime = params.simTime || 0;
    var playClockSec = params.playClockSec || 0;
    var dropInt = Kaeru.RULES.SQUALL_DROP_INTERVAL_SEC || 0.18;
    var postWait = Kaeru.RULES.SQUALL_POST_WAIT_SEC || 0.50;

    if (st.phase === "dropping") {
      if (typeof st.waveStartSimTime !== "number" || !isFinite(st.waveStartSimTime)) {
        st.waveStartSimTime = typeof st.nextDropSimTime === "number" ? st.nextDropSimTime : simTime;
      }
      while (st.nextDropIndex < st.activeItems.length) {
        var dueSimTime = st.waveStartSimTime + st.nextDropIndex * dropInt;
        st.nextDropSimTime = dueSimTime;
        if (simTime < dueSimTime - 1e-6) break;
        var item = st.activeItems[st.nextDropIndex];
        var safeY = computeSquallSafeSpawnY(balls, item.stage, item.x, bowl);
        var spawnedBody = params.spawnSquallBall(item, safeY);
        item.spawned = true;
        item.bodyId = spawnedBody ? spawnedBody.id : null;
        st.totalBallsDropped++;
        st.nextDropIndex++;
      }
      if (st.nextDropIndex < st.activeItems.length) {
        st.nextDropSimTime = st.waveStartSimTime + st.nextDropIndex * dropInt;
      }
      if (st.nextDropIndex >= st.activeItems.length) {
        st.phase = "settling";
      }
    }

    if (st.phase === "settling") {
      var allSettled = true;
      for (var i = 0; i < st.activeItems.length; i++) {
        var bid = st.activeItems[i].bodyId;
        if (bid === null || bid === undefined) continue;
        var found = null;
        for (var j = 0; j < balls.length; j++) {
          if (balls[j].id === bid) {
            found = balls[j];
            break;
          }
        }
        if (found && !found.mergedFlag && (!found.landed || found.squallFalling)) {
          allSettled = false;
          break;
        }
      }
      if (allSettled) {
        st.phase = "post_wait";
        st.postWaitUntilSimTime = simTime + postWait;
      }
    }

    if (st.phase === "post_wait") {
      if (simTime >= st.postWaitUntilSimTime - 1e-6) {
        st.nextSquallIndex++;
        st.plan = Kaeru.createSquallWavePlan(st.dateKey, st.nextSquallIndex);
        st.nextTriggerBall = st.plan.triggerBall;
        st.phase = "idle";
        st.activeItems = [];
        st.halved = false;
        st.waveStartSimTime = 0;
        st.nextDropIndex = 0;
        st.nextDropSimTime = 0;
        st.postWaitUntilSimTime = 0;
        st.squallResumeSpawnAtClockSec = 0;
        return { active: false, completed: true };
      }
    }

    return { active: true, completed: false };
  }

  function applySquallBallsMotion(Matter, engine, balls) {
    if (!balls || balls.length === 0) return;
    var Body = Matter.Body;
    var gScale = typeof engine.gravity.scale === "number" ? engine.gravity.scale : 0.001;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || !b.squallFalling) continue;
      b.frictionAir = 0;
      b.force.y -= b.mass * engine.gravity.y * gScale;
      var vyStep = (b.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC) / 60;
      b.lastGuidedVyStep = vyStep;
      Body.setVelocity(b, { x: 0, y: vyStep });
      Body.setAngularVelocity(b, 0);
    }
  }

  /**
   * こぼれ発生時のライフ・ひと息2.0秒・巻き戻し10球・再判定クールダウン2.5秒の状態更新（本体・目安点共通）
   * - クールダウンは次のステップから数えるため、このステップでは減算しない
   */
  function applySpillStateUpdate(lifeState, balls, playClockSec) {
    lifeState.spillCount++;
    lifeState.lives = Math.max(0, lifeState.lives - 1);
    lifeState.spawnBlockedTimer = 0;
    if (balls) {
      for (var i = 0; i < balls.length; i++) {
        if (balls[i]) balls[i].overflowTimer = 0;
      }
    }
    if (lifeState.lives <= 0) {
      return { gameOver: true, livesAfter: 0 };
    }
    lifeState.tempoRewindBalls += Kaeru.RULES.SPILL_REWIND_BALLS;
    lifeState.spillBreatherUntilClockSec = playClockSec + Kaeru.RULES.SPILL_BREATHER_SEC;
    lifeState.spillCooldown = Kaeru.RULES.OVERFLOW_COOLDOWN_SEC;
    return { gameOver: false, livesAfter: lifeState.lives };
  }

  /**
   * 同一ステップ内のこぼれ裁定（通常こぼれ＋出現口ふさがり・本体・目安点共通）
   * - 警戒線の内側に戻った玉の超過時間は連鎖進行中も必ずリセットし、超え続けている玉の加算だけを止める
   * - 着地後 0.6秒未満の玉は通常判定から除外（overflowTimer = 0）
   * - 通常こぼれと出現口ふさがりを同一ステップで裁定し、同時成立時は出現口ふさがりを優先
   * - 1ステップあたり最大1回のみこぼれ候補を返し、クールダウン消費は前ステップ以前の設定分に対してのみ行う
   */
  function evaluateSpillStep(params) {
    var state = params.lifeState;
    var balls = params.balls || [];
    var bowl = params.bowl;
    var dt = params.dt;
    var simTime = params.simTime;
    var isRainActive = !!params.isRainActive;
    var isGrandChorusActive = !!params.isGrandChorusActive;
    var chainInProgress = !!params.chainInProgress;
    var spawnBlocker = params.spawnBlocker || null;

    var hadCooldown = state.spillCooldown > 1e-9;
    var effectiveDt = dt;
    if (state.spillCooldown > 1e-9) {
      if (dt <= state.spillCooldown + 1e-9) {
        state.spillCooldown = Math.max(0, state.spillCooldown - dt);
        if (state.spillCooldown <= 1e-9) state.spillCooldown = 0;
        effectiveDt = 0;
      } else {
        effectiveDt = dt - state.spillCooldown;
        state.spillCooldown = 0;
      }
    }

    if (isRainActive || isGrandChorusActive || effectiveDt <= 0) {
      for (var r = 0; r < balls.length; r++) {
        if (balls[r]) balls[r].overflowTimer = 0;
      }
      if (isRainActive || isGrandChorusActive || !spawnBlocker) {
        state.spawnBlockedTimer = 0;
      }
      return {
        spilled: false,
        reason: null,
        targetBall: null,
        pausedByChain: false
      };
    }

    if (hadCooldown) {
      for (var r2 = 0; r2 < balls.length; r2++) {
        if (balls[r2]) balls[r2].overflowTimer = 0;
      }
    }

    var graceSec = Kaeru.Pacing.getOverflowGraceSec(state.lives);
    var landExcl = Kaeru.RULES.OVERFLOW_LAND_EXCLUDE_SEC;
    var overflowCandidate = null;
    var bestTopY = Infinity;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.inMergeHold || b.isGuided || b.squallFalling || !b.landed) {
        if (b) b.overflowTimer = 0;
        continue;
      }
      if (b.landedAtSimTime !== null && simTime - b.landedAtSimTime < landExcl - 1e-9) {
        b.overflowTimer = 0;
        continue;
      }
      var topY = b.position.y - b.circleRadius;
      if (topY < bowl.dangerY) {
        if (!chainInProgress) {
          b.overflowTimer = (b.overflowTimer || 0) + effectiveDt;
          if (b.overflowTimer >= graceSec - 1e-9) {
            if (
              !overflowCandidate ||
              topY < bestTopY ||
              (topY === bestTopY && b.id < overflowCandidate.id)
            ) {
              overflowCandidate = b;
              bestTopY = topY;
            }
          }
        }
      } else {
        // 警戒線の内側に戻った玉は連鎖進行中もリセット
        b.overflowTimer = 0;
      }
    }

    var spawnBlockedTriggered = false;
    if (!spawnBlocker) {
      state.spawnBlockedTimer = 0;
    } else if (!chainInProgress) {
      state.spawnBlockedTimer += effectiveDt;
      if (state.spawnBlockedTimer >= Kaeru.RULES.SPAWN_BLOCKED_SEC - 1e-9) {
        spawnBlockedTriggered = true;
      }
    }

    // 同時成立時は出現口ふさがりを優先し、1ステップ1回のみ裁定
    if (spawnBlockedTriggered) {
      return {
        spilled: true,
        reason: "spawn_blocked",
        targetBall: spawnBlocker,
        pausedByChain: false
      };
    }
    if (overflowCandidate) {
      return {
        spilled: true,
        reason: "overflow",
        targetBall: overflowCandidate,
        pausedByChain: false
      };
    }
    return {
      spilled: false,
      reason: null,
      targetBall: null,
      pausedByChain: chainInProgress
    };
  }

  /**
   * 連鎖進行中判定（こぼれタイマー停止用・本体・目安点共通）
   * - 条件付き保留中／接触候補あり／2連鎖以上のアクティブ連鎖タグを持つ玉が存在する間は true
   */
  function isChainInProgress(balls, mergeHolds, collisionCandidates, chainState, simTime) {
    if ((mergeHolds && mergeHolds.length > 0) || (collisionCandidates && collisionCandidates.length > 0)) {
      return true;
    }
    if (!balls || !chainState || !chainState.groups) return false;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || !b.causalChain) continue;
      if (simTime <= b.causalChain.expiresAt) {
        var grp = chainState.groups[b.causalChain.groupId];
        if (grp && grp.count >= 2) return true;
      }
    }
    return false;
  }

  /**
   * 出現判定と予備動作進度算出（v3.0 エンドレス・本体・目安点共通）
   * - 1,000球（ボットは600球）の安全上限到達時のみ安全上限ゲームオーバーを返す
   * - こぼれ直後のひと息（2.0s）・慈雨・フル大合唱中は出現を保留
   * - 加速の参照球番号（出現済み球数−巻き戻し分、下限1）とジウのためらい（高積み90%以上で+0.35s、重ねがけなし）を反映
   */
  function evaluateSpawnerStep(p) {
    var maxBalls = p.maxBalls !== undefined ? p.maxBalls : Kaeru.RULES.SAFETY_MAX_BALLS;
    if (p.spawnedCount >= maxBalls) {
      return {
        action: "safety_cap_gameover",
        windupActive: false,
        windupProgress: 0,
        targetSpawnTime: 0,
        allConditionsMet: false
      };
    }

    var breatherActive = p.spillBreatherUntilClockSec > 0 && p.playClockSec < p.spillBreatherUntilClockSec - 1e-6;
    if (p.hardSequenceHold || breatherActive) {
      return {
        action: "hold",
        windupActive: false,
        windupProgress: 0,
        targetSpawnTime: 0,
        allConditionsMet: false
      };
    }

    var windupSec = Kaeru.RULES.WINDUP_SEC;
    var refBallNum = Kaeru.Pacing.getEffectiveBallNumber(p.spawnedCount, p.tempoRewindBalls);
    var isHighStack = (p.stackHeightRatio || 0) >= Kaeru.RULES.HESITATION_HEIGHT_RATIO;
    var minInterval =
      p.spawnedCount > 0
        ? Kaeru.Pacing.getMinSpawnInterval(refBallNum, p.lastSpawnedUsedFastDrop, isHighStack, p.playClockSec)
        : windupSec;
    var earliestSpawnTime = p.spawnedCount > 0 ? p.lastSpawnClockSec + minInterval : windupSec;
    var afterglowDeadline = p.afterglowSeq ? Math.min(p.afterglowSeq.untilAt, p.afterglowSeq.capAt) : 0;
    var breatherDeadline = p.spillBreatherUntilClockSec || 0;
    var squallPostWaitActive = !!p.squallPostWaitActive;
    var squallPostWaitDeadline = squallPostWaitActive
      ? p.playClockSec + Math.max(0, p.squallPostWaitRemainingSec || 0)
      : 0;
    var squallResumeDeadline = Math.max(p.squallResumeSpawnAtClockSec || 0, squallPostWaitDeadline);
    var targetSpawnTime = Math.max(earliestSpawnTime, afterglowDeadline, breatherDeadline, squallResumeDeadline);

    var allConditionsMet = !squallPostWaitActive && !p.hasGuidedBall && p.playClockSec >= targetSpawnTime - 1e-4;
    if (allConditionsMet) {
      return {
        action: "spawn",
        windupActive: false,
        windupProgress: 1,
        targetSpawnTime: targetSpawnTime,
        allConditionsMet: true,
        isHighStack: isHighStack,
        minInterval: minInterval
      };
    }

    var windupStartAt = targetSpawnTime - windupSec;
    if (p.playClockSec >= windupStartAt - 1e-4) {
      var prog = Math.max(0, Math.min(1, (p.playClockSec - windupStartAt) / Math.max(1e-6, windupSec)));
      return {
        action: "wait",
        windupActive: true,
        windupProgress: prog,
        targetSpawnTime: targetSpawnTime,
        allConditionsMet: false,
        isHighStack: isHighStack,
        minInterval: minInterval
      };
    }

    return {
      action: "wait",
      windupActive: false,
      windupProgress: 0,
      targetSpawnTime: targetSpawnTime,
      allConditionsMet: false,
      isHighStack: isHighStack,
      minInterval: minInterval
    };
  }

  // =========================================================================
  // v3.8 慈雨（MatchCore 固定60Hzステップ駆動・物理・タイマー持ち越し）
  // =========================================================================
  function clampVal(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep01(u) {
    var c = clampVal(u, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function evaluateRainEnvelopes(step) {
    var totalSteps = Kaeru.RULES.JIU_TOTAL_STEPS || 156;
    var peak = Kaeru.RULES.JIU_WATER_RATIO || 0.50;
    var normalAir = Kaeru.RULES.MOCHI_FRICTION_AIR || 0.016;
    var waterAir = Kaeru.RULES.JIU_AIR_FRICTION_WATER || 0.045;
    var s = Math.max(0, Math.floor(step || 0));

    if (s >= totalSteps) {
      return {
        active: false,
        step: totalSteps,
        waterRatio: 0,
        rainTint: 0,
        liftEnv: 0,
        swirlEnv: 0,
        frictionAir: normalAir,
        rainbowAlpha: 0,
        rainbowGlow: false
      };
    }

    var waterRatio = 0;
    var rainTint = 0;
    var liftEnv = 0;
    var swirlEnv = 0;
    var frictionAir = normalAir;
    var rainbowAlpha = 0;
    var rainbowGlow = false;

    if (s < 15) {
      var u0 = s / 15;
      waterRatio = 0.08 * smoothstep01(u0);
      rainTint = u0;
      liftEnv = 0;
      swirlEnv = 0;
      frictionAir = normalAir;
    } else if (s < 39) {
      var u1 = (s - 15) / 24;
      waterRatio = 0.08 + (peak - 0.08) * Math.sin(u1 * Math.PI * 0.5);
      rainTint = 1.0;
      liftEnv = smoothstep01(u1);
      swirlEnv = 0;
      frictionAir = waterAir;
    } else if (s < 99) {
      waterRatio = peak;
      rainTint = 1.0;
      liftEnv = 1.0;
      if (s < 48) {
        swirlEnv = (s - 39) / 9;
      } else if (s < 90) {
        swirlEnv = 1.0;
      } else {
        swirlEnv = (99 - s) / 9;
      }
      frictionAir = waterAir;
    } else if (s < 123) {
      var u3 = (s - 99) / 24;
      var cosFall = 0.5 * (1 + Math.cos(u3 * Math.PI));
      waterRatio = peak * cosFall;
      rainTint = Math.max(0, 1 - u3);
      liftEnv = cosFall;
      swirlEnv = 0;
      frictionAir = waterAir;
      rainbowAlpha = Math.sin(u3 * Math.PI);
      rainbowGlow = u3 < 0.85;
    } else {
      waterRatio = 0;
      rainTint = 0;
      liftEnv = 0;
      swirlEnv = 0;
      frictionAir = normalAir;
    }

    return {
      active: true,
      step: s,
      waterRatio: waterRatio,
      rainTint: rainTint,
      liftEnv: liftEnv,
      swirlEnv: swirlEnv,
      frictionAir: frictionAir,
      rainbowAlpha: rainbowAlpha,
      rainbowGlow: rainbowGlow
    };
  }

  function createRainState(opts) {
    opts = opts || {};
    var bowl = opts.bowl || getLogicalBowl();
    var balls = opts.balls || [];
    var useId = opts.useId || 1;
    var dir = opts.dir !== undefined ? opts.dir : (useId % 2 === 1 ? -1 : 1);
    var totalSteps = Kaeru.RULES.JIU_TOTAL_STEPS || 156;
    var topYAtStart = bowl.y1;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag || b.isGuided || b.squallFalling || !b.landed) continue;
      var ty = b.position.y - b.circleRadius;
      if (ty < topYAtStart) topYAtStart = ty;
    }
    var yMid = (bowl.y1 + topYAtStart) * 0.5;
    var halfSpan = Math.max(90, (bowl.y1 - topYAtStart) * 0.5);
    return {
      active: true,
      step: 0,
      totalSteps: totalSteps,
      duration: totalSteps / 60,
      useId: useId,
      dir: dir,
      topYAtStart: topYAtStart,
      yMid: yMid,
      halfSpan: halfSpan,
      waterRatio: 0,
      rainTint: 0,
      liftEnv: 0,
      swirlEnv: 0,
      frictionAir: Kaeru.RULES.MOCHI_FRICTION_AIR || 0.016,
      rainbowAlpha: 0,
      rainbowGlow: false,
      revealTriggered: false,
      revealVisibleTime: 0,
      wasInterruptedByChorus: false
    };
  }

  function isRainEligibleBall(b, useId) {
    if (!b || b.mergedFlag || b.isGuided || b.squallFalling || b.isMoss || !b.landed) return false;
    if (b.rainExcludedUseId !== undefined && b.rainExcludedUseId !== null && b.rainExcludedUseId === useId) return false;
    if (typeof b.stage !== "number" || b.stage < 1 || b.stage > (Kaeru.RULES.JIU_MAX_FLOAT_STAGE || 7)) return false;
    return true;
  }

  function restoreRainFrictionAir(balls, staticWalls) {
    if (balls) {
      var normalAir = Kaeru.RULES.MOCHI_FRICTION_AIR || 0.016;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b || b.mergedFlag || b.isGuided || b.squallFalling) continue;
        b.frictionAir = normalAir;
        if (!b.isMoss && b._rainContactFrictionReduced) {
          if (typeof b._rainOrigFriction === "number") {
            b.friction = b._rainOrigFriction;
          }
          if (typeof b._rainOrigFrictionStatic === "number") {
            b.frictionStatic = b._rainOrigFrictionStatic;
          }
          b._rainContactFrictionReduced = false;
          b._rainOrigFriction = null;
          b._rainOrigFrictionStatic = null;
        }
      }
    }
    if (staticWalls) {
      for (var wi = 0; wi < staticWalls.length; wi++) {
        var w = staticWalls[wi];
        if (!w || !w._rainWallFrictionReduced) continue;
        if (typeof w._rainOrigFrictionStatic === "number") {
          w.frictionStatic = w._rainOrigFrictionStatic;
        }
        w._rainWallFrictionReduced = false;
        w._rainOrigFrictionStatic = null;
      }
    }
  }

  function applyRainPhysicsPreStep(params) {
    var Matter = params.Matter;
    var Body = Matter.Body;
    var rainState = params.rainState;
    var balls = params.balls || [];
    var staticWalls = params.staticWalls || null;
    var bowl = params.bowl || getLogicalBowl();
    var simTime = params.simTime || 0;
    var physicsStepCount = params.physicsStepCount || 0;
    var onBubble = params.onBubble || null;

    if (!rainState || !rainState.active) return null;

    var s = rainState.step;
    var env = evaluateRainEnvelopes(s);
    rainState.waterRatio = env.waterRatio;
    rainState.rainTint = env.rainTint;
    rainState.liftEnv = env.liftEnv;
    rainState.swirlEnv = env.swirlEnv;
    rainState.frictionAir = env.frictionAir;
    rainState.rainbowAlpha = env.rainbowAlpha;
    rainState.rainbowGlow = env.rainbowGlow;

    if (s === 123) {
      restoreRainFrictionAir(balls, staticWalls);
    }

    var liftTable = Kaeru.RULES.JIU_LIFT_BY_STAGE || [0, 1.42, 1.28, 1.16, 1.10, 1.06, 1.02, 0.96];
    var swirlTable = Kaeru.RULES.JIU_SWIRL_SCALE_BY_STAGE || [0, 1.00, 1.00, 1.00, 0.75, 0.75, 0.55, 0.35];
    var S = Kaeru.RULES.JIU_SWIRL_S !== undefined ? Kaeru.RULES.JIU_SWIRL_S : 0.36;
    var waterAir = Kaeru.RULES.JIU_AIR_FRICTION_WATER || 0.045;
    var contactFrictionMult = Kaeru.RULES.JIU_CONTACT_FRICTION_MULT !== undefined ? Kaeru.RULES.JIU_CONTACT_FRICTION_MULT : 0.25;
    var liftCeilY = bowl.dangerY + (Kaeru.RULES.JIU_SOFT_CEILING_LIFT_MARGIN !== undefined ? Kaeru.RULES.JIU_SOFT_CEILING_LIFT_MARGIN : 24);
    var stopCeilY = bowl.y0 + (Kaeru.RULES.JIU_SOFT_CEILING_STOP_MARGIN !== undefined ? Kaeru.RULES.JIU_SOFT_CEILING_STOP_MARGIN : 8);
    var maxVx = Kaeru.RULES.JIU_VEL_CAP_VX || 4.0;
    var minVy = Kaeru.RULES.JIU_VEL_CAP_VY_UP !== undefined ? Kaeru.RULES.JIU_VEL_CAP_VY_UP : -4.0;
    var newbornSteps = Kaeru.RULES.JIU_NEWBORN_PROTECT_STEPS !== undefined ? Kaeru.RULES.JIU_NEWBORN_PROTECT_STEPS : 3;
    var attrWindow = Kaeru.RULES.JIU_ATTRIBUTION_WINDOW_SEC || 0.85;

    // Matter.js の Pair.update は frictionStatic = max(bodyA, bodyB) のため、
    // 慈雨対象玉（friction/frictionStatic を ×0.25）と床・壁の接触でも25%低減が効くよう
    // 壁・床の frictionStatic のみ ×0.25 に下げる（wall.friction は据え置きのため、
    // 苔玉・誘導中・通り雨落下中など対象外玉の床・壁接触摩擦は min/max とも通常と完全同一）。
    if (s >= 15 && s < 123 && staticWalls) {
      for (var wi = 0; wi < staticWalls.length; wi++) {
        var w = staticWalls[wi];
        if (!w) continue;
        if (!w._rainWallFrictionReduced) {
          w._rainOrigFrictionStatic = w.frictionStatic;
          w._rainWallFrictionReduced = true;
        }
        w.frictionStatic = w._rainOrigFrictionStatic * contactFrictionMult;
      }
    }

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isRainEligibleBall(b, rainState.useId)) continue;

      if (s >= 15 && s < 123) {
        b.frictionAir = waterAir;
        if (!b._rainContactFrictionReduced) {
          b._rainOrigFriction = b.friction;
          b._rainOrigFrictionStatic = b.frictionStatic;
          b._rainContactFrictionReduced = true;
        }
        b.friction = b._rainOrigFriction * contactFrictionMult;
        b.frictionStatic = b._rainOrigFrictionStatic * contactFrictionMult;
      }

      var topY = b.position.y - b.circleRadius;
      var vx = b.velocity.x;
      var vy = b.velocity.y;
      var velChanged = false;
      if (topY < stopCeilY && vy < 0) {
        vy = 0;
        velChanged = true;
      }
      if (vx > maxVx) {
        vx = maxVx;
        velChanged = true;
      } else if (vx < -maxVx) {
        vx = -maxVx;
        velChanged = true;
      }
      if (vy < minVy) {
        vy = minVy;
        velChanged = true;
      }
      if (velChanged) {
        Body.setVelocity(b, { x: vx, y: vy });
      }

      var newbornScale =
        b.isMergeBirth && (physicsStepCount - (b.bornStep || 0) <= newbornSteps) ? 0.5 : 1.0;

      var liftCoef = liftTable[b.stage] || 0;
      if (topY < liftCeilY) liftCoef = 0;
      var fy = env.liftEnv > 0 && liftCoef > 0
        ? -b.mass * 0.001 * liftCoef * env.liftEnv * newbornScale
        : 0;

      var swirlScale = swirlTable[b.stage] || 0;
      var yNorm = clampVal((b.position.y - rainState.yMid) / Math.max(90, rainState.halfSpan), -1, 1);
      var fx = env.swirlEnv > 0 && swirlScale > 0
        ? b.mass * 0.001 * S * swirlScale * env.swirlEnv * rainState.dir * yNorm * newbornScale
        : 0;

      if (fx !== 0 || fy !== 0) {
        Body.applyForce(b, b.position, { x: fx, y: fy });
        b.rainLiftedUntil = simTime + attrWindow;
        if (fy < 0 && b.stage <= 3 && !b.rainBubbleEmitted) {
          b.rainBubbleEmitted = true;
          if (onBubble) onBubble(b);
        }
      }
    }

    return env;
  }

  function applyRainPhysicsPostStep(params) {
    var Matter = params.Matter;
    var Body = Matter.Body;
    var rainState = params.rainState;
    var balls = params.balls || [];
    var staticWalls = params.staticWalls || null;
    var bowl = params.bowl || getLogicalBowl();
    if (!rainState || !rainState.active) return;

    var stopCeilY = bowl.y0 + (Kaeru.RULES.JIU_SOFT_CEILING_STOP_MARGIN !== undefined ? Kaeru.RULES.JIU_SOFT_CEILING_STOP_MARGIN : 8);
    var maxVx = Kaeru.RULES.JIU_VEL_CAP_VX || 4.0;
    var minVy = Kaeru.RULES.JIU_VEL_CAP_VY_UP !== undefined ? Kaeru.RULES.JIU_VEL_CAP_VY_UP : -4.0;
    var minMovePx = Kaeru.RULES.JIU_ATTRIBUTION_MIN_MOVE_PX !== undefined ? Kaeru.RULES.JIU_ATTRIBUTION_MIN_MOVE_PX : 8;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag) continue;

      if (!b.rainMovedEnough && b.rainStartX !== null && b.rainStartX !== undefined && b.rainStartY !== null && b.rainStartY !== undefined) {
        var moved = Math.hypot(b.position.x - b.rainStartX, b.position.y - b.rainStartY);
        if (moved >= minMovePx) {
          b.rainMovedEnough = true;
        }
      }

      if (!isRainEligibleBall(b, rainState.useId)) continue;

      var topY = b.position.y - b.circleRadius;
      var vx = b.velocity.x;
      var vy = b.velocity.y;
      var changed = false;
      if (topY < stopCeilY && vy < 0) {
        vy = 0;
        changed = true;
      }
      if (vx > maxVx) {
        vx = maxVx;
        changed = true;
      } else if (vx < -maxVx) {
        vx = -maxVx;
        changed = true;
      }
      if (vy < minVy) {
        vy = minVy;
        changed = true;
      }
      if (changed) {
        Body.setVelocity(b, { x: vx, y: vy });
      }
    }
  }

  function saveSpillTimersBeforeRain(lifeState, balls) {
    if (lifeState) {
      lifeState._preRainSpawnBlockedTimer = lifeState.spawnBlockedTimer || 0;
    }
    if (balls) {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b || b.mergedFlag) continue;
        b._preRainOverflowTimer = b.overflowTimer || 0;
      }
    }
  }

  function restoreSpillTimersAfterRain(params) {
    var lifeState = params.lifeState;
    var balls = params.balls || [];
    var bowl = params.bowl || getLogicalBowl();
    var stillSpawnBlocked = !!params.stillSpawnBlocked;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.mergedFlag) continue;
      var saved = b._preRainOverflowTimer || 0;
      b._preRainOverflowTimer = 0;
      if (!b.isGuided && !b.squallFalling && b.landed && b.position.y - b.circleRadius < bowl.dangerY) {
        b.overflowTimer = saved;
      } else {
        b.overflowTimer = 0;
      }
    }
    if (lifeState) {
      var savedSpawn = lifeState._preRainSpawnBlockedTimer || 0;
      lifeState._preRainSpawnBlockedTimer = 0;
      lifeState.spawnBlockedTimer = stillSpawnBlocked ? savedSpawn : 0;
    }
  }

  function isSquallBlockingRain(squallState) {
    return !!(squallState && (squallState.phase === "dropping" || squallState.phase === "settling"));
  }

  Kaeru.MatchCore = {
    applyMergeAfterglow: applyMergeAfterglow,
    evaluateSpawnerStep: evaluateSpawnerStep,
    findBlockingBallAtSpawn: findBlockingBallAtSpawn,
    enforceSideWallBounds: enforceSideWallBounds,
    createLifeSpillState: createLifeSpillState,
    recoverLifeOnDeparture: recoverLifeOnDeparture,
    applySpillStateUpdate: applySpillStateUpdate,
    evaluateSpillStep: evaluateSpillStep,
    isChainInProgress: isChainInProgress,
    isMossBallWeatherTarget: isMossBallWeatherTarget,
    countActiveMossBalls: countActiveMossBalls,
    resolveNextSpawnStage: resolveNextSpawnStage,
    getMossRemainingWeatherBalls: getMossRemainingWeatherBalls,
    weatherExpiredMossBalls: weatherExpiredMossBalls,
    createSquallState: createSquallState,
    isSquallActive: isSquallActive,
    isOverflowGraceActive: isOverflowGraceActive,
    getSquallWarningInfo: getSquallWarningInfo,
    computeSquallSafeSpawnY: computeSquallSafeSpawnY,
    evaluateSquallBeforeNormalSpawn: evaluateSquallBeforeNormalSpawn,
    stepActiveSquall: stepActiveSquall,
    applySquallBallsMotion: applySquallBallsMotion,
    evaluateRainEnvelopes: evaluateRainEnvelopes,
    createRainState: createRainState,
    isRainEligibleBall: isRainEligibleBall,
    restoreRainFrictionAir: restoreRainFrictionAir,
    applyRainPhysicsPreStep: applyRainPhysicsPreStep,
    applyRainPhysicsPostStep: applyRainPhysicsPostStep,
    saveSpillTimersBeforeRain: saveSpillTimersBeforeRain,
    restoreSpillTimersAfterRain: restoreSpillTimersAfterRain,
    isSquallBlockingRain: isSquallBlockingRain
  };

  function pickAverageTargetXFromBalls(balls, stage, sx, maxTravel, rnd) {
    var reach = maxTravel * 0.55;
    if (Kaeru.isMossStage(stage)) {
      // 苔玉は同種合体しないため、到達範囲内の低い場所へゆるく寄せる（誤差付き）
      var bowl = getLogicalBowl();
      var rMoss = Kaeru.MOSS_SPEC ? Kaeru.MOSS_SPEC.radius : 26;
      var minX = Math.max(bowl.x0 + rMoss + 4, sx - reach);
      var maxX = Math.min(bowl.x1 - rMoss - 4, sx + reach);
      var bestX = sx;
      var bestSurfaceY = -Infinity;
      var samples = 5;
      for (var si = 0; si < samples; si++) {
        var cx = samples === 1 ? sx : minX + ((maxX - minX) * si) / (samples - 1);
        var topY = bowl.y1;
        for (var bi0 = 0; bi0 < balls.length; bi0++) {
          var b0 = balls[bi0];
          if (!b0 || b0.mergedFlag || !b0.landed) continue;
          if (Math.abs(b0.position.x - cx) < b0.circleRadius + rMoss * 0.85) {
            var ty = b0.position.y - b0.circleRadius;
            if (ty < topY) topY = ty;
          }
        }
        if (topY > bestSurfaceY) {
          bestSurfaceY = topY;
          bestX = cx;
        }
      }
      return bestX + (rnd() - 0.5) * 26;
    }

    var targetX = sx;
    var bestY = Infinity;
    for (var bi = 0; bi < balls.length; bi++) {
      var cand = balls[bi];
      if (!cand.mergedFlag && cand.landed && !cand.isMoss && cand.stage === stage && Math.abs(cand.position.x - sx) <= reach) {
        if (cand.position.y < bestY) {
          bestY = cand.position.y;
          targetX = cand.position.x + (rnd() - 0.5) * 26;
        }
      }
    }
    return targetX;
  }

  /**
   * v3.0 共通の物理・出現・誘導・こぼれライフ制・無限20球バッグで「今日の目安（スコア＋生存球数）」を
   * 分割計算できる決定論的ジョブ（ボット安全上限600球）
   */
  function createDailyBenchmarkJob(Matter, dateKey, opts) {
    opts = opts || {};
    var ruleVersion = opts.ruleVersion || Kaeru.RULES.RULE_VERSION || "v3.2";
    var useCache = opts.useCache !== false;
    var cached = useCache ? Kaeru.Storage.getDailyBenchmark(dateKey, ruleVersion) : null;
    if (cached !== null) {
      return {
        done: true,
        score: cached.score,
        balls: cached.balls,
        maxStage: 1,
        fromCache: true,
        stepChunk: function () { return true; },
        getLogs: function () { return null; },
        dispose: function () {}
      };
    }

    var Engine = Matter.Engine;
    var World = Matter.World;
    var Bodies = Matter.Bodies;
    var Body = Matter.Body;
    var Events = Matter.Events;

    var logicalBowl = getLogicalBowl();
    var runData = Kaeru.createDailyRunData(dateKey, opts.waveBagsOverride);
    var engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    World.add(engine.world, createBowlWalls(Matter, logicalBowl));
    var initInfo = generateInitialBoard(Matter, logicalBowl, runData);
    if (opts.forceQueue && Array.isArray(opts.forceQueue)) {
      for (var fq = 0; fq < opts.forceQueue.length; fq++) {
        runData.ensureLength(fq + 1);
        runData.queue[fq] = opts.forceQueue[fq];
      }
    }
    if (opts.forceSpawnXs && Array.isArray(opts.forceSpawnXs)) {
      for (var fx = 0; fx < opts.forceSpawnXs.length; fx++) {
        runData.ensureLength(fx + 1);
        runData.spawnXs[fx] = opts.forceSpawnXs[fx];
      }
    }

    var maxBalls = opts.maxBalls !== undefined ? opts.maxBalls : Kaeru.RULES.BOT_SAFETY_MAX_BALLS;
    var STEP_MS = 1000 / 60;
    var STEP_SEC = STEP_MS / 1000;
    var simTime = 0;
    var playClockSec = 0;
    var physicsStepCount = 0;
    var simBalls = [];
    var collisionCandidates = [];
    var mergeHolds = [];
    var chainState = { groups: {}, nextGroupId: 1 };
    var benchScore = 0;
    var maxStage = 1;
    var matchFirstSeen = { 1: true };
    var lifeState = createLifeSpillState();
    if (opts.initialLives !== undefined) {
      lifeState.lives = Math.max(0, Math.min(Kaeru.RULES.MAX_LIVES, opts.initialLives | 0));
    }
    var grandChorusCount = 0;
    var squallState = createSquallState(runData.dateKey);
    var mossSpawnedCount = 0;
    var mossReplacedCount = 0;
    var mossBloomedCount = 0;
    var mossWeatheredCount = 0;
    var mossBloomScore = 0;
    var mossLog = [];

    var spawnedCount = 0;
    var guidedBall = null;
    var windup = { active: false, timer: 0, progress: 0, stage: null, spawnX: runData.getSpawnX(0) || 187.5 };
    var guidedVxPxSec = 0;
    var guidedFallElapsed = 0;
    var guidedTargetX = 187.5;
    var lastSpawnClockSec = -999;
    var lastSpawnedUsedFastDrop = false;
    var afterglowSeq = null;
    var grandChorusRemaining = 0;
    var grandChorusTargetPlayClockSec = null;
    var grandChorusHoldStartClock = null;
    var grandChorusHoldStartStep = null;
    var grandChorusHoldLog = [];
    var petitChorusRemaining = 0;
    var grandStartedInStep = false;
    var gameOver = false;
    var disposed = false;

    var spawnLog = [];
    var mergeLog = [];
    var spillLog = [];
    var finishStep = null;
    var finishCode = "";
    var finishReason = "";

    var benchRnd = Kaeru.mulberry32((runData.seed ^ 0x9e3779b9) >>> 0);
    var maxTravel = logicalBowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;

    function addSimBall(stage, x, y, ballOpts) {
      ballOpts = ballOpts || {};
      var isMoss = Kaeru.isMossStage(stage);
      var spec = Kaeru.getBallSpec(stage);
      var r = spec ? spec.radius : 15;
      var clampedX = Math.max(logicalBowl.x0 + r + 2, Math.min(logicalBowl.x1 - r - 2, x));
      var clampedY = ballOpts.allowAboveSpawnY ? y : Math.min(logicalBowl.y1 - r - 4, y);
      var isFalling = !!(ballOpts.isGuided || ballOpts.squallFalling);
      var b = Bodies.circle(clampedX, clampedY, r, {
        density: isMoss ? spec.density : 0.0014 * (1 + stage * 0.14),
        friction: isMoss ? spec.friction : Kaeru.RULES.MOCHI_FRICTION,
        frictionStatic: isMoss ? spec.frictionStatic : Kaeru.RULES.MOCHI_FRICTION_STATIC,
        frictionAir: isFalling ? 0 : Kaeru.RULES.MOCHI_FRICTION_AIR,
        restitution: isMoss ? spec.restitution : Kaeru.RULES.MOCHI_RESTITUTION,
        slop: 0.01,
        isStatic: !!ballOpts.isStatic,
        label: "ball"
      });
      if (ballOpts.angle) Body.setAngle(b, ballOpts.angle);
      b.stage = stage;
      b.isMoss = isMoss;
      b.mossHp = isMoss ? (ballOpts.mossHp !== undefined ? ballOpts.mossHp : (Kaeru.RULES.MOSS_MAX_HP || 2)) : 0;
      b.mossMaxHp = isMoss ? (Kaeru.RULES.MOSS_MAX_HP || 2) : 0;
      b.isSquallBall = !!ballOpts.isSquallBall;
      b.squallFalling = !!ballOpts.squallFalling;
      b.landed = !!ballOpts.landed;
      b.landedAtSimTime = ballOpts.landedAtSimTime !== undefined ? ballOpts.landedAtSimTime : (ballOpts.landed ? -999 : null);
      b.isGuided = !!ballOpts.isGuided;
      b.fastDrop = false;
      b.sinkSpeedPxSec = ballOpts.sinkSpeedPxSec || Kaeru.RULES.SINK_SPEED_PX_SEC;
      b.guideMaxVxPxSec = ballOpts.guideMaxVxPxSec || Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
      b.lastGuidedVyStep = (b.sinkSpeedPxSec * (b.squallFalling ? 1.0 : Kaeru.RULES.SINK_RAMP_START_MULT)) / 60;
      b.noChainInheritUntil = 0;
      b.spawnOrder = ballOpts.spawnOrder || 0;
      b.spawnOriginX = clampedX;
      b.mergedFlag = false;
      b.inMergeHold = false;
      b.overflowTimer = ballOpts.overflowTimer || 0;
      b.causalChain = null;
      b.rainLiftedUntil = 0;
      b.rainRevealTarget = false;
      if (ballOpts.vx || ballOpts.vy) {
        Body.setVelocity(b, { x: ballOpts.vx || 0, y: ballOpts.vy || 0 });
      }
      simBalls.push(b);
      World.add(engine.world, b);
      return b;
    }

    function getSimStackHeightRatio() {
      var minTopY = logicalBowl.y1;
      for (var i = 0; i < simBalls.length; i++) {
        var b = simBalls[i];
        if (!b || b.mergedFlag || b.isGuided || b.squallFalling || !b.landed) continue;
        var ty = b.position.y - b.circleRadius;
        if (ty < minTopY) minTopY = ty;
      }
      var dangerSpan = Math.max(1, logicalBowl.y1 - logicalBowl.dangerY);
      return Math.max(0, (logicalBowl.y1 - minTopY) / dangerSpan);
    }

    function endSimSquallFall(ball) {
      if (!ball || !ball.squallFalling) return;
      ball.squallFalling = false;
      ball.landed = true;
      ball.landedAtSimTime = simTime;
      ball.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
      var vyCap = Math.max(Kaeru.RULES.LAND_VY_CAP_MIN, ball.lastGuidedVyStep || 0);
      Body.setVelocity(ball, {
        x: ball.velocity.x * Kaeru.RULES.GUIDE_END_VX_KEEP,
        y: Math.min(ball.velocity.y, vyCap)
      });
    }

    function endSimGuidance(ball) {
      if (!ball || !ball.isGuided) return;
      ball.isGuided = false;
      ball.landed = true;
      ball.landedAtSimTime = simTime;
      ball.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
      var vyCap = ball.fastDrop
        ? Kaeru.RULES.LAND_VY_CAP_FAST_DROP
        : Math.max(Kaeru.RULES.LAND_VY_CAP_MIN, ball.lastGuidedVyStep || 0);
      Body.setVelocity(ball, {
        x: ball.velocity.x * Kaeru.RULES.GUIDE_END_VX_KEEP,
        y: Math.min(ball.velocity.y, vyCap)
      });
      if (ball.fastDrop) {
        ball.noChainInheritUntil = simTime + Kaeru.RULES.FAST_DROP_NO_CHAIN_SEC;
      }
      if (guidedBall === ball) {
        guidedBall = null;
        guidedVxPxSec = 0;
      }
    }

    function triggerSimSpill(targetBall, reason) {
      if (targetBall) {
        World.remove(engine.world, targetBall);
        var idx = simBalls.indexOf(targetBall);
        if (idx !== -1) simBalls.splice(idx, 1);
      }
      var spillRes = applySpillStateUpdate(lifeState, simBalls, playClockSec);
      spillLog.push({
        step: physicsStepCount,
        simTime: simTime,
        playClockSec: playClockSec,
        stage: targetBall ? targetBall.stage : 0,
        reason: reason || "overflow",
        livesAfter: spillRes.livesAfter
      });

      if (spillRes.gameOver) {
        gameOver = true;
        finishCode = "life_depleted";
        finishReason = "鉢がいっぱいになったよ！";
        finishStep = physicsStepCount;
        return true;
      }
      windup.active = false;
      windup.timer = 0;
      windup.progress = 0;
      windup.stage = null;
      return false;
    }

    Events.on(engine, "collisionStart", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball") {
          if (a.isGuided) endSimGuidance(a);
          if (b.isGuided) endSimGuidance(b);
          if (a.squallFalling) endSimSquallFall(a);
          if (b.squallFalling) endSimSquallFall(b);
          var dx = b.position.x - a.position.x;
          var dy = b.position.y - a.position.y;
          var len = Math.hypot(dx, dy) || 1;
          var approach = (a.velocity.x - b.velocity.x) * (dx / len) + (a.velocity.y - b.velocity.y) * (dy / len);
          if (approach > 0.35 && !a.isMoss && !b.isMoss) {
            if (isChainActiveAt(a.causalChain, simTime) && !isChainActiveAt(b.causalChain, simTime)) {
              tagCausalChainAt(b, a.causalChain.groupId, a.causalChain.expiresAt, a.causalChain.rainCaused, simTime);
            } else if (isChainActiveAt(b.causalChain, simTime) && !isChainActiveAt(a.causalChain, simTime)) {
              tagCausalChainAt(a, b.causalChain.groupId, b.causalChain.expiresAt, b.causalChain.rainCaused, simTime);
            }
          }
          if (!a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
            collisionCandidates.push({ bodyA: a, bodyB: b });
          }
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          if (ball.isGuided && wall.label === "floor") {
            endSimGuidance(ball);
          }
          if (ball.squallFalling && wall.label === "floor") {
            endSimSquallFall(ball);
          }
        }
      }
    });

    Events.on(engine, "collisionActive", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball" && !a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
          collisionCandidates.push({ bodyA: a, bodyB: b });
        }
      }
    });

    if (opts.initialBalls && Array.isArray(opts.initialBalls)) {
      for (var ic = 0; ic < opts.initialBalls.length; ic++) {
        var cb = opts.initialBalls[ic];
        addSimBall(cb.stage, cb.x, cb.y, {
          landed: cb.landed !== undefined ? cb.landed : true,
          landedAtSimTime: cb.landedAtSimTime !== undefined ? cb.landedAtSimTime : -999,
          isGuided: !!cb.isGuided,
          isStatic: !!cb.isStatic,
          angle: cb.angle || 0,
          vx: cb.vx || 0,
          vy: cb.vy || 0,
          overflowTimer: cb.overflowTimer || 0,
          spawnOrder: cb.spawnOrder || 0
        });
      }
    } else {
      for (var i = 0; i < initInfo.balls.length; i++) {
        var ib = initInfo.balls[i];
        addSimBall(ib.stage, ib.x, ib.y, { landed: true, landedAtSimTime: -999, isGuided: false, angle: ib.angle || 0, spawnOrder: 0 });
      }
    }

    function processSimMerges() {
      grandStartedInStep = false;
      stepMerges({
        Matter: Matter,
        engine: engine,
        balls: simBalls,
        bowl: logicalBowl,
        simTime: simTime,
        playClockSec: playClockSec,
        STEP_MS: STEP_MS,
        spawnedCount: spawnedCount,
        collisionCandidates: collisionCandidates,
        mergeHolds: mergeHolds,
        chainState: chainState,
        onEndGuidance: endSimGuidance,
        onEndSquallFall: endSimSquallFall,
        spawnNewBall: function (newSt, cx, cy) {
          return addSimBall(newSt, cx, cy, { landed: true, landedAtSimTime: -999, isGuided: false });
        },
        onCommitMerge: function (info) {
          benchScore += info.pts;
          if (info.mossBloomPts > 0) {
            benchScore += info.mossBloomPts;
            mossBloomScore += info.mossBloomPts;
          }
          if (info.mossEvents && info.mossEvents.length > 0) {
            for (var me = 0; me < info.mossEvents.length; me++) {
              var ev = info.mossEvents[me];
              if (ev.bloomed) mossBloomedCount++;
              mossLog.push({
                kind: ev.bloomed ? "bloom" : "crack",
                step: physicsStepCount,
                bodyId: ev.bodyId,
                prevHp: ev.prevHp,
                nextHp: ev.nextHp,
                pts: ev.pts
              });
            }
          }
          if (info.oldStage < 7 && info.newStage > maxStage) maxStage = info.newStage;
          var isFirstInMatch = info.oldStage < 7 && !matchFirstSeen[info.newStage];
          if (info.oldStage < 7) matchFirstSeen[info.newStage] = true;

          mergeLog.push({
            step: physicsStepCount,
            simTime: simTime,
            playClockSec: playClockSec,
            oldStage: info.oldStage,
            newStage: info.newStage,
            isLeapfrog: !!info.isLeapfrog,
            stepsHeld: info.stepsHeld || 0,
            chain: info.chain,
            groupId: info.groupId,
            pts: info.pts
          });

          if (info.oldStage >= 7) {
            recoverLifeOnDeparture(lifeState);
          } else if (info.oldStage < 7 && info.newStage === 7) {
            grandChorusCount++;
            if (grandChorusCount === 1) {
              var holdSec = Kaeru.RULES.GRAND_CHORUS_HOLD_SEC || 2.50;
              grandChorusRemaining = holdSec;
              grandChorusHoldStartClock = playClockSec;
              grandChorusHoldStartStep = physicsStepCount;
              grandChorusTargetPlayClockSec = playClockSec + holdSec;
              grandStartedInStep = true;
              windup.active = false;
              windup.timer = 0;
              windup.progress = 0;
              windup.stage = null;
            }
          } else if (info.oldStage < 7 && info.newStage === 6 && isFirstInMatch) {
            petitChorusRemaining = Kaeru.RULES.PETIT_CHORUS_DURATION_SEC || 0.65;
          }

          afterglowSeq = applyMergeAfterglow(afterglowSeq, info, isFirstInMatch, playClockSec);
        }
      });
    }

    function updateSimOverflow(spawnBlocker) {
      var res = evaluateSpillStep({
        lifeState: lifeState,
        balls: simBalls,
        bowl: logicalBowl,
        dt: STEP_SEC,
        simTime: simTime,
        isRainActive: false,
        isGrandChorusActive: grandChorusRemaining > 1e-6,
        chainInProgress: isChainInProgress(simBalls, mergeHolds, collisionCandidates, chainState, simTime),
        spawnBlocker: spawnBlocker || null
      });
      if (res.spilled) {
        triggerSimSpill(res.targetBall, res.reason);
      }
      return res;
    }

    function applySimGuidedMotion() {
      if (!guidedBall || !guidedBall.isGuided || guidedBall.mergedFlag) return;
      guidedFallElapsed += STEP_SEC;
      guidedBall.frictionAir = 0;
      var gScale = typeof engine.gravity.scale === "number" ? engine.gravity.scale : 0.001;
      guidedBall.force.y -= guidedBall.mass * engine.gravity.y * gScale;

      var sinkRamp = guidedBall.fastDrop
        ? 1.0
        : Math.min(1.0, Kaeru.RULES.SINK_RAMP_START_MULT + (guidedFallElapsed / Kaeru.RULES.SINK_RAMP_SEC) * (1.0 - Kaeru.RULES.SINK_RAMP_START_MULT));
      var targetVyPxSec = guidedBall.fastDrop
        ? Kaeru.Pacing.getFastDropSpeed(guidedBall.sinkSpeedPxSec)
        : guidedBall.sinkSpeedPxSec * sinkRamp;
      guidedBall.lastGuidedVyStep = targetVyPxSec / 60;

      var maxVx = guidedBall.guideMaxVxPxSec || Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
      var minX = Math.max(logicalBowl.x0 + guidedBall.circleRadius + 2, guidedBall.spawnOriginX - maxTravel);
      var maxX = Math.min(logicalBowl.x1 - guidedBall.circleRadius - 2, guidedBall.spawnOriginX + maxTravel);
      if (opts.noGuide) {
        guidedVxPxSec *= Kaeru.RULES.GUIDE_RELEASE_VX_DAMP;
        if (Math.abs(guidedVxPxSec) < 2) guidedVxPxSec = 0;
      } else {
        var clampedTargetX = Math.max(minX, Math.min(maxX, guidedTargetX));
        var dx = clampedTargetX - guidedBall.position.x;
        var desiredVx = Math.abs(dx) < 1.5 ? 0 : Math.max(-maxVx, Math.min(maxVx, dx * Kaeru.RULES.GUIDE_FOLLOW_GAIN));
        guidedVxPxSec += (desiredVx - guidedVxPxSec) * Kaeru.RULES.GUIDE_VX_SMOOTH;
      }

      var minVxRange = guidedBall.position.x <= minX ? 0 : (minX - guidedBall.position.x) / STEP_SEC;
      var maxVxRange = guidedBall.position.x >= maxX ? 0 : (maxX - guidedBall.position.x) / STEP_SEC;
      guidedVxPxSec = Math.max(minVxRange, Math.min(maxVxRange, guidedVxPxSec));
      guidedVxPxSec = Math.max(-maxVx, Math.min(maxVx, guidedVxPxSec));

      Body.setVelocity(guidedBall, { x: guidedVxPxSec / 60, y: targetVyPxSec / 60 });
      Body.setAngularVelocity(guidedBall, (guidedVxPxSec / maxVx) * 0.035);
    }

    function spawnSimSquallBall(item, safeY) {
      var refBallNum = Kaeru.Pacing.getEffectiveBallNumber(Math.max(1, spawnedCount), lifeState.tempoRewindBalls);
      var baseSink = Kaeru.Pacing.getBaseSinkSpeed(refBallNum, playClockSec);
      return addSimBall(item.stage, item.x, safeY, {
        landed: false,
        landedAtSimTime: null,
        isGuided: false,
        isSquallBall: true,
        squallFalling: true,
        allowAboveSpawnY: true,
        sinkSpeedPxSec: baseSink,
        vy: baseSink / 60,
        spawnOrder: 0
      });
    }

    function updateSimSpawner() {
      if (guidedBall && (guidedBall.mergedFlag || !guidedBall.isGuided || simBalls.indexOf(guidedBall) === -1)) {
        guidedBall = null;
        guidedVxPxSec = 0;
      }

      if (isSquallActive(squallState)) {
        stepActiveSquall({
          squallState: squallState,
          balls: simBalls,
          bowl: logicalBowl,
          simTime: simTime,
          playClockSec: playClockSec,
          spawnSquallBall: spawnSimSquallBall
        });
      }

      var squallBlockingHold = !!(
        squallState &&
        (squallState.phase === "dropping" || squallState.phase === "settling")
      );
      var squallPostWaitActive = !!(squallState && squallState.phase === "post_wait");
      var squallPostWaitRemainingSec = squallPostWaitActive
        ? Math.max(0, squallState.postWaitUntilSimTime - simTime)
        : 0;
      var stackRatio = getSimStackHeightRatio();
      var evalRes = evaluateSpawnerStep({
        spawnedCount: spawnedCount,
        maxBalls: maxBalls,
        hasGuidedBall: !!guidedBall,
        hardSequenceHold: grandChorusRemaining > 1e-6 || squallBlockingHold,
        squallPostWaitActive: squallPostWaitActive,
        squallPostWaitRemainingSec: squallPostWaitRemainingSec,
        spillBreatherUntilClockSec: lifeState.spillBreatherUntilClockSec,
        squallResumeSpawnAtClockSec: squallState.squallResumeSpawnAtClockSec,
        tempoRewindBalls: lifeState.tempoRewindBalls,
        stackHeightRatio: stackRatio,
        playClockSec: playClockSec,
        lastSpawnClockSec: lastSpawnClockSec,
        lastSpawnedUsedFastDrop: lastSpawnedUsedFastDrop,
        afterglowSeq: afterglowSeq
      });

      if (evalRes.action === "safety_cap_gameover") {
        gameOver = true;
        finishCode = "safety_cap";
        finishReason = "1,000球達成！おつかれさま！";
        finishStep = physicsStepCount;
        return null;
      }

      if (evalRes.action === "hold") {
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
        return null;
      }

      if (evalRes.action === "spawn") {
        // v3.1 通り雨発動／ピンチ待機判定（通常球出現直前）
        var sqRes = evaluateSquallBeforeNormalSpawn({
          squallState: squallState,
          balls: simBalls,
          lifeState: lifeState,
          spawnedCount: spawnedCount,
          stackHeightRatio: stackRatio,
          simTime: simTime,
          playClockSec: playClockSec,
          physicsStepCount: physicsStepCount,
          isRainActive: false,
          isGrandChorusActive: grandChorusRemaining > 1e-6
        });
        if (sqRes.action === "triggered_full" || sqRes.action === "triggered_halved") {
          windup.active = false;
          windup.timer = 0;
          windup.progress = 0;
          windup.stage = null;
          stepActiveSquall({
            squallState: squallState,
            balls: simBalls,
            bowl: logicalBowl,
            simTime: simTime,
            playClockSec: playClockSec,
            spawnSquallBall: spawnSimSquallBall
          });
          return null;
        }

        // v3.1 苔玉風化チェック（出現から45通常球経過した苔玉を次通常球出現直前に無得点消滅）
        var weathered = weatherExpiredMossBalls(Matter, engine, simBalls, spawnedCount);
        if (weathered.length > 0) {
          mossWeatheredCount += weathered.length;
          for (var wi = 0; wi < weathered.length; wi++) {
            mossLog.push({
              kind: "weather",
              step: physicsStepCount,
              bodyId: weathered[wi].bodyId,
              spawnOrder: weathered[wi].spawnOrder,
              age: weathered[wi].age
            });
          }
        }

        var nextBallNum = spawnedCount + 1;
        var rawSt = runData.getStage(spawnedCount);
        var resolved = resolveNextSpawnStage(rawSt, nextBallNum, simBalls);
        var st = resolved.stage;
        var sx = runData.getSpawnX(spawnedCount);

        // 出現口ふさがりチェック：同一ステップの共通こぼれ裁定へ渡す
        var blocker = findBlockingBallAtSpawn(simBalls, st, sx, logicalBowl);
        if (blocker) {
          return blocker;
        }

        if (resolved.replacedFromMoss) mossReplacedCount++;
        if (Kaeru.isMossStage(st)) mossSpawnedCount++;

        var refBallNum = Kaeru.Pacing.getEffectiveBallNumber(nextBallNum, lifeState.tempoRewindBalls);
        var sinkSpd = Kaeru.Pacing.computeSpawnSinkSpeed(refBallNum, st, sx, logicalBowl, simBalls, playClockSec);
        var guideVx = Kaeru.Pacing.getGuideMaxVx(refBallNum);
        guidedTargetX = opts.noGuide ? sx : pickAverageTargetXFromBalls(simBalls, st, sx, maxTravel, benchRnd);
        guidedBall = addSimBall(st, sx, logicalBowl.spawnY, {
          landed: false,
          landedAtSimTime: null,
          isGuided: true,
          sinkSpeedPxSec: sinkSpd,
          guideMaxVxPxSec: guideVx,
          vy: (sinkSpd * Kaeru.RULES.SINK_RAMP_START_MULT) / 60,
          spawnOrder: nextBallNum
        });
        guidedVxPxSec = 0;
        guidedFallElapsed = 0;
        spawnedCount++;
        lastSpawnClockSec = playClockSec;
        lastSpawnedUsedFastDrop = false;
        afterglowSeq = null;
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
        spawnLog.push({
          index: spawnedCount,
          refBallNum: refBallNum,
          step: physicsStepCount,
          stage: st,
          rawStage: rawSt,
          replacedFromMoss: !!resolved.replacedFromMoss,
          spawnX: sx,
          clockSec: playClockSec,
          simTime: simTime
        });
        if (spawnedCount >= maxBalls) {
          gameOver = true;
          finishCode = "safety_cap";
          finishReason = "1,000球達成！おつかれさま！";
          finishStep = physicsStepCount;
        }
        return null;
      }

      if (evalRes.windupActive) {
        windup.active = true;
        windup.progress = evalRes.windupProgress;
        windup.timer = evalRes.windupProgress * Kaeru.RULES.WINDUP_SEC;
        windup.stage = resolveNextSpawnStage(runData.getStage(spawnedCount), spawnedCount + 1, simBalls, {
          excludeWeathering: true,
          spawnedCount: spawnedCount
        }).stage;
        windup.spawnX = runData.getSpawnX(spawnedCount);
      } else {
        windup.active = false;
        windup.timer = 0;
        windup.progress = 0;
        windup.stage = null;
      }
      return null;
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      World.clear(engine.world, false);
      Engine.clear(engine);
    }

    var job = {
      done: false,
      score: 0,
      balls: 0,
      maxStage: 1,
      fromCache: false,
      getLogs: function () {
        return {
          dateKey: dateKey,
          score: Math.max(0, Math.round(benchScore)),
          rawScore: benchScore,
          balls: spawnedCount,
          maxStage: maxStage,
          spawnedCount: spawnedCount,
          lives: lifeState.lives,
          lifeRecoverCount: lifeState.lifeRecoverCount || 0,
          spillCount: lifeState.spillCount,
          spillCooldown: lifeState.spillCooldown,
          tempoRewindBalls: lifeState.tempoRewindBalls,
          spillBreatherUntilClockSec: lifeState.spillBreatherUntilClockSec,
          spawnBlockedTimer: lifeState.spawnBlockedTimer,
          grandChorusCount: grandChorusCount,
          grandChorusHoldLog: grandChorusHoldLog.slice(),
          mossSpawnedCount: mossSpawnedCount,
          mossReplacedCount: mossReplacedCount,
          mossBloomedCount: mossBloomedCount,
          mossWeatheredCount: mossWeatheredCount,
          mossBloomScore: mossBloomScore,
          mossLog: mossLog.slice(),
          squallTriggerCount: squallState.triggerCount,
          squallHalvedCount: squallState.halvedCount,
          squallPinchWaitCount: squallState.pinchWaitCount,
          squallBallsDropped: squallState.totalBallsDropped,
          squallLog: squallState.log.slice(),
          physicsStepCount: physicsStepCount,
          finishStep: finishStep,
          finishCode: finishCode,
          finishReason: finishReason,
          simTime: simTime,
          playClockSec: playClockSec,
          spawnLog: spawnLog.slice(),
          mergeLog: mergeLog.slice(),
          spillLog: spillLog.slice()
        };
      },
      getBalls: function () {
        return simBalls;
      },
      stepChunk: function (maxSteps) {
        if (job.done || disposed) return true;
        var limit = maxSteps || 240;
        for (var s = 0; s < limit; s++) {
          if (grandChorusRemaining > 1e-6) {
            playClockSec += STEP_SEC;
            grandChorusRemaining = Math.max(0, grandChorusRemaining - STEP_SEC);
            if (grandChorusRemaining <= 1e-6) {
              grandChorusRemaining = 0;
              if (grandChorusTargetPlayClockSec !== null) {
                playClockSec = grandChorusTargetPlayClockSec;
                grandChorusHoldLog.push({
                  holdSec: playClockSec - grandChorusHoldStartClock,
                  stepDelta: physicsStepCount - grandChorusHoldStartStep,
                  endClockSec: playClockSec,
                  stepAtEnd: physicsStepCount
                });
                grandChorusTargetPlayClockSec = null;
                grandChorusHoldStartClock = null;
                grandChorusHoldStartStep = null;
              }
            }
            if (petitChorusRemaining > 1e-6) {
              petitChorusRemaining = Math.max(0, petitChorusRemaining - STEP_SEC);
              if (petitChorusRemaining <= 1e-6) petitChorusRemaining = 0;
            }
            continue;
          }

          physicsStepCount++;
          simTime += STEP_SEC;
          playClockSec += STEP_SEC;
          if (petitChorusRemaining > 1e-6) {
            petitChorusRemaining = Math.max(0, petitChorusRemaining - STEP_SEC);
            if (petitChorusRemaining <= 1e-6) petitChorusRemaining = 0;
          }

          if (opts.onBeforeStep) {
            opts.onBeforeStep({
              physicsStepCount: physicsStepCount,
              simTime: simTime,
              playClockSec: playClockSec,
              balls: simBalls,
              lifeState: lifeState,
              chainState: chainState,
              engine: engine,
              Matter: Matter,
              addSimBall: addSimBall
            });
          }

          applySimGuidedMotion();
          applySquallBallsMotion(Matter, engine, simBalls);
          Engine.update(engine, STEP_MS);
          enforceSideWallBounds(Matter, simBalls, logicalBowl);
          processSimMerges();

          if (grandStartedInStep) {
            continue;
          }

          var stepSpawnBlocker = updateSimSpawner();
          if (!gameOver) {
            updateSimOverflow(stepSpawnBlocker);
          }

          if (opts.onAfterStep) {
            opts.onAfterStep({
              physicsStepCount: physicsStepCount,
              simTime: simTime,
              playClockSec: playClockSec,
              balls: simBalls,
              lifeState: lifeState,
              gameOver: gameOver
            });
          }

          if (gameOver) {
            job.done = true;
            job.score = Math.max(0, Math.round(benchScore));
            job.balls = spawnedCount;
            job.maxStage = maxStage;
            dispose();
            if (useCache) {
              try {
                Kaeru.Storage.setDailyBenchmark(dateKey, { score: job.score, balls: job.balls }, ruleVersion);
              } catch (e) {}
            }
            return true;
          }
        }
        return false;
      },
      dispose: dispose
    };

    return job;
  }

  /**
   * 固定盤面でのゲーム本体⇔目安点シミュ判定・得点一致検証用ハーネス
   */
  function runFixedBoardSim(Matter, placements, steps, opts) {
    opts = opts || {};
    var Engine = Matter.Engine;
    var World = Matter.World;
    var Bodies = Matter.Bodies;
    var Body = Matter.Body;
    var Events = Matter.Events;

    var logicalBowl = getLogicalBowl();
    var engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    World.add(engine.world, createBowlWalls(Matter, logicalBowl));

    var STEP_MS = 1000 / 60;
    var STEP_SEC = STEP_MS / 1000;
    var simTime = 0;
    var simBalls = [];
    var collisionCandidates = [];
    var mergeHolds = [];
    var chainState = { groups: {}, nextGroupId: 1 };
    var totalScore = 0;
    var mergeEvents = [];

    function addBall(spec) {
      var isMoss = Kaeru.isMossStage(spec.stage);
      var bSpec = Kaeru.getBallSpec(spec.stage);
      var r = bSpec ? bSpec.radius : 15;
      var cx = Math.max(logicalBowl.x0 + r + 2, Math.min(logicalBowl.x1 - r - 2, spec.x));
      var cy = Math.min(logicalBowl.y1 - r - 4, spec.y);
      var b = Bodies.circle(cx, cy, r, {
        density: isMoss ? bSpec.density : 0.0014 * (1 + spec.stage * 0.14),
        friction: isMoss ? bSpec.friction : Kaeru.RULES.MOCHI_FRICTION,
        frictionStatic: isMoss ? bSpec.frictionStatic : Kaeru.RULES.MOCHI_FRICTION_STATIC,
        frictionAir: Kaeru.RULES.MOCHI_FRICTION_AIR,
        restitution: isMoss ? bSpec.restitution : Kaeru.RULES.MOCHI_RESTITUTION,
        slop: 0.01,
        label: "ball"
      });
      b.stage = spec.stage;
      b.isMoss = isMoss;
      b.mossHp = isMoss ? (spec.mossHp !== undefined ? spec.mossHp : (Kaeru.RULES.MOSS_MAX_HP || 2)) : 0;
      b.mossMaxHp = isMoss ? (Kaeru.RULES.MOSS_MAX_HP || 2) : 0;
      b.landed = true;
      b.isGuided = false;
      b.fastDrop = false;
      b.noChainInheritUntil = 0;
      b.spawnOrder = 0;
      b.mergedFlag = false;
      b.inMergeHold = false;
      b.causalChain = null;
      b.rainLiftedUntil = 0;
      b.rainRevealTarget = false;
      if (spec.vx || spec.vy) Body.setVelocity(b, { x: spec.vx || 0, y: spec.vy || 0 });
      simBalls.push(b);
      World.add(engine.world, b);
      return b;
    }

    Events.on(engine, "collisionStart", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball") {
          var dx = b.position.x - a.position.x;
          var dy = b.position.y - a.position.y;
          var len = Math.hypot(dx, dy) || 1;
          var approach = (a.velocity.x - b.velocity.x) * (dx / len) + (a.velocity.y - b.velocity.y) * (dy / len);
          if (approach > 0.35 && !a.isMoss && !b.isMoss) {
            if (isChainActiveAt(a.causalChain, simTime) && !isChainActiveAt(b.causalChain, simTime)) {
              tagCausalChainAt(b, a.causalChain.groupId, a.causalChain.expiresAt, a.causalChain.rainCaused, simTime);
            } else if (isChainActiveAt(b.causalChain, simTime) && !isChainActiveAt(a.causalChain, simTime)) {
              tagCausalChainAt(a, b.causalChain.groupId, b.causalChain.expiresAt, b.causalChain.rainCaused, simTime);
            }
          }
          if (!a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
            collisionCandidates.push({ bodyA: a, bodyB: b });
          }
        }
      }
    });

    Events.on(engine, "collisionActive", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball" && !a.isMoss && !b.isMoss && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag && !a.inMergeHold && !b.inMergeHold) {
          collisionCandidates.push({ bodyA: a, bodyB: b });
        }
      }
    });

    for (var i = 0; i < placements.length; i++) {
      addBall(placements[i]);
    }

    var totalSteps = steps || 120;
    for (var s = 0; s < totalSteps; s++) {
      simTime += STEP_SEC;
      Engine.update(engine, STEP_MS);
      enforceSideWallBounds(Matter, simBalls, logicalBowl);
      stepMerges({
        Matter: Matter,
        engine: engine,
        balls: simBalls,
        bowl: logicalBowl,
        simTime: simTime,
        playClockSec: 0,
        STEP_MS: STEP_MS,
        spawnedCount: 0,
        collisionCandidates: collisionCandidates,
        mergeHolds: mergeHolds,
        chainState: chainState,
        spawnNewBall: function (newSt, cx, cy) {
          return addBall({ stage: newSt, x: cx, y: cy });
        },
        onCommitMerge: function (info) {
          totalScore += info.pts + (info.mossBloomPts || 0);
          mergeEvents.push({
            step: s,
            oldStage: info.oldStage,
            newStage: info.newStage,
            isLeapfrog: info.isLeapfrog,
            stepsHeld: info.stepsHeld,
            chain: info.chain,
            pts: info.pts,
            mossBloomPts: info.mossBloomPts || 0,
            mossEvents: info.mossEvents || []
          });
        }
      });
    }

    var finalBalls = simBalls.map(function (b) {
      return { stage: b.stage, x: b.position.x, y: b.position.y };
    });
    World.clear(engine.world, false);
    Engine.clear(engine);
    return {
      score: totalScore,
      balls: finalBalls,
      mergeEvents: mergeEvents
    };
  }

  function computeDailyBenchmark(Matter, bowl, dateKey, opts) {
    var job = createDailyBenchmarkJob(Matter, dateKey, opts);
    while (!job.done) {
      job.stepChunk(500);
    }
    return { score: job.score, balls: job.balls };
  }

  function computeDailyBenchmarkScore(Matter, bowl, dateKey, opts) {
    return computeDailyBenchmark(Matter, bowl, dateKey, opts);
  }

  Kaeru.InitialBoard = {
    getLogicalBowl: getLogicalBowl,
    createBowlWalls: createBowlWalls,
    generate: generateInitialBoard,
    analyzeLayout: analyzeLayout,
    findExposedUpperTarget: findExposedUpperTarget,
    hasExpectedInitialCounts: hasExpectedInitialCounts,
    isCandidateAcceptable: isCandidateAcceptable,
    pickAverageTargetX: pickAverageTargetXFromBalls,
    createDailyBenchmarkJob: createDailyBenchmarkJob,
    computeDailyBenchmark: computeDailyBenchmark,
    computeDailyBenchmarkScore: computeDailyBenchmarkScore,
    runFixedBoardSim: runFixedBoardSim
  };
  Kaeru.InitialBoard._defaultComputeDailyBenchmarkScore = computeDailyBenchmarkScore;
})(window);
