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

    // 1球目の段階を露出上層玉と一致させ（内訳総数は不変）、その少し横から落とす
    if (dailyData && dailyData.queue && dailyData.queue.length > 0 && target) {
      if (dailyData.queue[0] !== target.stage) {
        for (var q = 1; q < dailyData.queue.length; q++) {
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
   * 共通の物理・出現・誘導・合体・こぼれルールで「今日の目安点」を分割計算できる決定論的ジョブ
   * - 常に LOGICAL_BOWL を使用するため端末サイズによらず完全一致する
   */
  function createDailyBenchmarkJob(Matter, dateKey, opts) {
    opts = opts || {};
    var ruleVersion = opts.ruleVersion || Kaeru.RULES.RULE_VERSION || "v2.1";
    var useCache = opts.useCache !== false;
    var cached = useCache ? Kaeru.Storage.getDailyBenchmark(dateKey, ruleVersion) : null;
    if (cached !== null) {
      return {
        done: true,
        score: cached,
        maxStage: 1,
        fromCache: true,
        stepChunk: function () { return true; },
        dispose: function () {}
      };
    }

    var Engine = Matter.Engine;
    var World = Matter.World;
    var Bodies = Matter.Bodies;
    var Body = Matter.Body;
    var Events = Matter.Events;

    var logicalBowl = getLogicalBowl();
    var runData = Kaeru.createDailyRunData(dateKey, opts.deckCountsOverride);
    var initInfo = generateInitialBoard(Matter, logicalBowl, runData);
    var engine = Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
    World.add(engine.world, createBowlWalls(Matter, logicalBowl));

    var STEP_MS = 1000 / 60;
    var STEP_SEC = STEP_MS / 1000;
    var simTime = 0;
    var simBalls = [];
    var collisionCandidates = [];
    var benchScore = 0;
    var maxStage = 1;
    var spillCount = 0;
    var spillPenaltyCount = 0;
    var spillCooldown = 0;
    var chainGroups = {};
    var nextChainGroupId = 1;

    var spawnedCount = 0;
    var guidedBall = null;
    var guidedVxPxSec = 0;
    var guidedFallElapsed = 0;
    var guidedTargetX = 187.5;
    var lastSpawnSimTime = -999;
    var afterglowUntil = 0;
    var settleElapsed = 0;
    var settleQuiet = 0;
    var settling = false;
    var disposed = false;

    var benchRnd = Kaeru.mulberry32((runData.seed ^ 0x9e3779b9) >>> 0);
    var maxTravel = logicalBowl.w * Kaeru.RULES.GUIDE_MAX_TRAVEL_RATIO;

    function addSimBall(stage, x, y, ballOpts) {
      ballOpts = ballOpts || {};
      var r = Kaeru.STAGES[stage].radius;
      var clampedX = Math.max(logicalBowl.x0 + r + 2, Math.min(logicalBowl.x1 - r - 2, x));
      var clampedY = Math.min(logicalBowl.y1 - r - 4, y);
      var b = Bodies.circle(clampedX, clampedY, r, {
        density: 0.0014 * (1 + stage * 0.14),
        friction: Kaeru.RULES.MOCHI_FRICTION,
        frictionStatic: Kaeru.RULES.MOCHI_FRICTION_STATIC,
        frictionAir: ballOpts.isGuided ? 0 : Kaeru.RULES.MOCHI_FRICTION_AIR,
        restitution: Kaeru.RULES.MOCHI_RESTITUTION,
        slop: 0.01,
        label: "ball"
      });
      if (ballOpts.angle) Body.setAngle(b, ballOpts.angle);
      b.stage = stage;
      b.landed = !!ballOpts.landed;
      b.isGuided = !!ballOpts.isGuided;
      b.spawnOriginX = clampedX;
      b.mergedFlag = false;
      b.overflowTimer = 0;
      b.causalChain = null;
      simBalls.push(b);
      World.add(engine.world, b);
      return b;
    }

    function endSimGuidance(ball) {
      if (!ball || !ball.isGuided) return;
      ball.isGuided = false;
      ball.landed = true;
      ball.frictionAir = Kaeru.RULES.MOCHI_FRICTION_AIR;
      Body.setVelocity(ball, {
        x: ball.velocity.x * Kaeru.RULES.GUIDE_END_VX_KEEP,
        y: Math.min(ball.velocity.y, 2.2)
      });
      if (guidedBall === ball) {
        guidedBall = null;
        guidedVxPxSec = 0;
        afterglowUntil = Math.max(afterglowUntil, simTime + Kaeru.RULES.AFTERGLOW_LAND_SEC);
      }
    }

    Events.on(engine, "collisionStart", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball") {
          if (a.isGuided) endSimGuidance(a);
          if (b.isGuided) endSimGuidance(b);
          if (a.stage === b.stage && !a.mergedFlag && !b.mergedFlag) {
            collisionCandidates.push({ bodyA: a, bodyB: b });
          }
        } else if (a.label === "ball" || b.label === "ball") {
          var ball = a.label === "ball" ? a : b;
          var wall = a.label === "ball" ? b : a;
          if (ball.isGuided && wall.label === "floor") {
            endSimGuidance(ball);
          }
        }
      }
    });

    Events.on(engine, "collisionActive", function (ev) {
      var pairs = ev.pairs;
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i].bodyA;
        var b = pairs[i].bodyB;
        if (a.label === "ball" && b.label === "ball" && a.stage === b.stage && !a.mergedFlag && !b.mergedFlag) {
          collisionCandidates.push({ bodyA: a, bodyB: b });
        }
      }
    });

    for (var i = 0; i < initInfo.balls.length; i++) {
      var ib = initInfo.balls[i];
      addSimBall(ib.stage, ib.x, ib.y, { landed: true, isGuided: false, angle: ib.angle || 0 });
    }

    function isChainActive(c) {
      return !!(c && simTime <= c.expiresAt);
    }

    function processSimMerges() {
      if (collisionCandidates.length === 0) return;
      var valid = [];
      var seen = {};
      for (var i = 0; i < collisionCandidates.length; i++) {
        var a = collisionCandidates[i].bodyA;
        var b = collisionCandidates[i].bodyB;
        if (!a || !b || a.mergedFlag || b.mergedFlag || a.stage !== b.stage) continue;
        if (simBalls.indexOf(a) === -1 || simBalls.indexOf(b) === -1) continue;
        var low = Math.min(a.id, b.id);
        var high = Math.max(a.id, b.id);
        var key = low + ":" + high;
        if (seen[key]) continue;
        seen[key] = true;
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

      var reserved = {};
      for (var k = 0; k < valid.length; k++) {
        var ba = valid[k].bodyA;
        var bb = valid[k].bodyB;
        if (reserved[ba.id] || reserved[bb.id] || ba.mergedFlag || bb.mergedFlag) continue;
        reserved[ba.id] = true;
        reserved[bb.id] = true;
        if (ba.isGuided) endSimGuidance(ba);
        if (bb.isGuided) endSimGuidance(bb);
        ba.mergedFlag = true;
        bb.mergedFlag = true;

        var gid = null;
        if (isChainActive(ba.causalChain)) gid = ba.causalChain.groupId;
        else if (isChainActive(bb.causalChain)) gid = bb.causalChain.groupId;
        var chain = 1;
        if (gid && chainGroups[gid]) {
          chainGroups[gid].count += 1;
          chain = chainGroups[gid].count;
        } else {
          gid = nextChainGroupId++;
          chainGroups[gid] = { count: 1 };
        }

        var cx = (ba.position.x + bb.position.x) * 0.5;
        var cy = (ba.position.y + bb.position.y) * 0.5;
        var st = ba.stage;
        World.remove(engine.world, ba);
        World.remove(engine.world, bb);
        var idxA = simBalls.indexOf(ba);
        if (idxA !== -1) simBalls.splice(idxA, 1);
        var idxB = simBalls.indexOf(bb);
        if (idxB !== -1) simBalls.splice(idxB, 1);

        var mult = Kaeru.RULES.CHAIN_MULTS[Math.min(Kaeru.RULES.CHAIN_MULTS.length - 1, chain)];
        var expAt = simTime + Kaeru.RULES.CHAIN_WINDOW_SEC;
        if (st >= 7) {
          benchScore += Math.round(Kaeru.RULES.STAGE7_PAIR_BONUS * mult);
        } else {
          var newSt = st + 1;
          benchScore += Math.round(Kaeru.STAGES[newSt].score * mult);
          if (newSt > maxStage) maxStage = newSt;
          var nb = addSimBall(newSt, cx, cy, { landed: true, isGuided: false });
          nb.causalChain = { groupId: gid, expiresAt: expAt };
          for (var oi = 0; oi < simBalls.length; oi++) {
            var other = simBalls[oi];
            if (other === nb || other.mergedFlag) continue;
            var dx = other.position.x - cx;
            var dy = other.position.y - cy;
            var dist2 = Math.hypot(dx, dy);
            var reach = Kaeru.STAGES[newSt].radius + other.circleRadius + 28;
            if (dist2 > 0.1 && dist2 < reach) {
              var forceMag = (1 - dist2 / reach) * (0.008 + newSt * 0.0025);
              Body.applyForce(other, other.position, { x: (dx / dist2) * forceMag, y: (dy / dist2) * forceMag - forceMag * 0.25 });
              other.causalChain = { groupId: gid, expiresAt: expAt };
            }
          }
        }
        afterglowUntil = Math.max(afterglowUntil, simTime + Kaeru.RULES.AFTERGLOW_MERGE_SEC);
        if (settling) settleQuiet = 0;
      }
    }

    function updateSimOverflow() {
      var effDt = STEP_SEC;
      if (spillCooldown > 0) {
        if (STEP_SEC <= spillCooldown) {
          spillCooldown = Math.max(0, spillCooldown - STEP_SEC);
          effDt = 0;
        } else {
          effDt = STEP_SEC - spillCooldown;
          spillCooldown = 0;
        }
      }
      if (effDt <= 0) {
        for (var r = 0; r < simBalls.length; r++) simBalls[r].overflowTimer = 0;
        return;
      }
      var cand = null;
      var bestTopY = Infinity;
      for (var i = 0; i < simBalls.length; i++) {
        var b = simBalls[i];
        if (b.mergedFlag || b.isGuided || !b.landed) {
          b.overflowTimer = 0;
          continue;
        }
        var topY = b.position.y - b.circleRadius;
        if (topY < logicalBowl.dangerY) {
          b.overflowTimer += effDt;
          if (b.overflowTimer >= Kaeru.RULES.OVERFLOW_GRACE_SEC) {
            if (!cand || topY < bestTopY || (topY === bestTopY && b.id < cand.id)) {
              cand = b;
              bestTopY = topY;
            }
          }
        } else {
          b.overflowTimer = 0;
        }
      }
      if (cand) {
        World.remove(engine.world, cand);
        var idx = simBalls.indexOf(cand);
        if (idx !== -1) simBalls.splice(idx, 1);
        spillCount++;
        if (spillPenaltyCount < Kaeru.RULES.OVERFLOW_PENALTY_MAX_COUNT) {
          spillPenaltyCount++;
          benchScore -= Kaeru.RULES.OVERFLOW_PENALTY;
        }
        spillCooldown = Kaeru.RULES.OVERFLOW_COOLDOWN_SEC;
        for (var j = 0; j < simBalls.length; j++) simBalls[j].overflowTimer = 0;
      }
    }

    function pickAverageTargetX(stage, sx) {
      var targetX = sx;
      var bestY = Infinity;
      for (var bi = 0; bi < simBalls.length; bi++) {
        var cand = simBalls[bi];
        if (!cand.mergedFlag && cand.stage === stage && Math.abs(cand.position.x - sx) <= maxTravel * 0.55) {
          if (cand.position.y < bestY) {
            bestY = cand.position.y;
            targetX = cand.position.x + (benchRnd() - 0.5) * 26;
          }
        }
      }
      return targetX;
    }

    function applySimGuidedMotion() {
      if (!guidedBall || !guidedBall.isGuided || guidedBall.mergedFlag) return;
      guidedFallElapsed += STEP_SEC;
      var gScale = typeof engine.gravity.scale === "number" ? engine.gravity.scale : 0.001;
      guidedBall.force.y -= guidedBall.mass * engine.gravity.y * gScale;

      var sinkRamp = Math.min(1.0, 0.72 + guidedFallElapsed * 1.6);
      var targetVyPxSec = Kaeru.RULES.SINK_SPEED_PX_SEC * sinkRamp;
      var maxVx = Kaeru.RULES.GUIDE_MAX_VX_PX_SEC;
      var minX = Math.max(logicalBowl.x0 + guidedBall.circleRadius + 2, guidedBall.spawnOriginX - maxTravel);
      var maxX = Math.min(logicalBowl.x1 - guidedBall.circleRadius - 2, guidedBall.spawnOriginX + maxTravel);
      var clampedTargetX = Math.max(minX, Math.min(maxX, guidedTargetX));
      var dx = clampedTargetX - guidedBall.position.x;
      var desiredVx = Math.abs(dx) < 1.5 ? 0 : Math.max(-maxVx, Math.min(maxVx, dx * Kaeru.RULES.GUIDE_FOLLOW_GAIN));
      guidedVxPxSec += (desiredVx - guidedVxPxSec) * 0.30;

      var minVxRange = guidedBall.position.x <= minX ? 0 : (minX - guidedBall.position.x) / STEP_SEC;
      var maxVxRange = guidedBall.position.x >= maxX ? 0 : (maxX - guidedBall.position.x) / STEP_SEC;
      guidedVxPxSec = Math.max(minVxRange, Math.min(maxVxRange, guidedVxPxSec));
      guidedVxPxSec = Math.max(-maxVx, Math.min(maxVx, guidedVxPxSec));

      Body.setVelocity(guidedBall, { x: guidedVxPxSec / 60, y: targetVyPxSec / 60 });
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
      maxStage: 1,
      fromCache: false,
      stepChunk: function (maxSteps) {
        if (job.done || disposed) return true;
        var limit = maxSteps || 240;
        for (var s = 0; s < limit; s++) {
          simTime += STEP_SEC;

          if (!settling) {
            if (guidedBall && (guidedBall.mergedFlag || !guidedBall.isGuided || simBalls.indexOf(guidedBall) === -1)) {
              guidedBall = null;
              guidedVxPxSec = 0;
            }
            if (!guidedBall) {
              if (spawnedCount >= runData.queue.length || simTime >= Kaeru.RULES.SAFETY_TIME_LIMIT_SEC) {
                settling = true;
                settleElapsed = 0;
                settleQuiet = 0;
              } else if (
                simTime >= afterglowUntil &&
                (spawnedCount === 0 || simTime - lastSpawnSimTime >= Kaeru.RULES.MIN_SPAWN_INTERVAL_SEC - 1e-4)
              ) {
                var st = runData.queue[spawnedCount];
                var sx = runData.spawnXs[spawnedCount];
                guidedTargetX = pickAverageTargetX(st, sx);
                guidedBall = addSimBall(st, sx, logicalBowl.spawnY, { landed: false, isGuided: true });
                guidedVxPxSec = 0;
                guidedFallElapsed = 0;
                spawnedCount++;
                lastSpawnSimTime = simTime;
              }
            }
          }

          applySimGuidedMotion();
          Engine.update(engine, STEP_MS);
          processSimMerges();
          updateSimOverflow();

          if (settling) {
            settleElapsed += STEP_SEC;
            var maxSpd = 0;
            for (var bi = 0; bi < simBalls.length; bi++) {
              var spd = Math.hypot(simBalls[bi].velocity.x, simBalls[bi].velocity.y);
              if (spd > maxSpd) maxSpd = spd;
            }
            if (maxSpd < 0.75) settleQuiet += STEP_SEC;
            else settleQuiet = 0;

            if (settleQuiet >= Kaeru.RULES.FINAL_SETTLE_QUIET_SEC || settleElapsed >= Kaeru.RULES.FINAL_SETTLE_MAX_WAIT_SEC) {
              job.done = true;
              job.score = Math.max(0, Math.round(benchScore));
              job.maxStage = maxStage;
              dispose();
              if (useCache) {
                try {
                  Kaeru.Storage.setDailyBenchmark(dateKey, job.score, ruleVersion);
                } catch (e) {}
              }
              return true;
            }
          }
        }
        return false;
      },
      dispose: dispose
    };

    return job;
  }

  function computeDailyBenchmarkScore(Matter, bowl, dateKey, opts) {
    var job = createDailyBenchmarkJob(Matter, dateKey, opts);
    while (!job.done) {
      job.stepChunk(500);
    }
    return job.score;
  }

  Kaeru.InitialBoard = {
    getLogicalBowl: getLogicalBowl,
    createBowlWalls: createBowlWalls,
    generate: generateInitialBoard,
    analyzeLayout: analyzeLayout,
    findExposedUpperTarget: findExposedUpperTarget,
    hasExpectedInitialCounts: hasExpectedInitialCounts,
    isCandidateAcceptable: isCandidateAcceptable,
    createDailyBenchmarkJob: createDailyBenchmarkJob,
    computeDailyBenchmarkScore: computeDailyBenchmarkScore
  };
  Kaeru.InitialBoard._defaultComputeDailyBenchmarkScore = computeDailyBenchmarkScore;
})(window);
