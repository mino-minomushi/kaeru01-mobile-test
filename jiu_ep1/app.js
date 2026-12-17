(() => {
  'use strict';

  /* ==========================================================================
     Single-Source Layout & Artwork Anchor Configuration (v2 Artwork)
     Measured directly on art/wide_before_v2.png (1672x941) & art/tall_before_v2.png (966x1628)
     ========================================================================== */
  const LAYOUTS = {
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
        { rx: 106, ry: 17.5, sw: 0.95 },
      ],
      rippleWidths: [1.65, 1.25, 1.55, 0.95],
      guideTextPath: 'M 438,604 Q 550,552 646,584',
      guideLinePath: 'M 608,596 Q 642,616 658,652',
      guideBtn: { x: 544, y: 582 },
      maskLilypad: { cx: 296, cy: 795, rx: 133, ry: 27 },
      maskFrog: '236,792 254,744 292,718 332,682 385,692 385,704 362,744 372,796 280,800',
      rainbowGrad: 'url(#rainbow-foil-wide)',
      rainbowAuraWidth: 11,
      rainbowAuraOpacity: 0.44,
      rainbowRingWidth: 4.8,
      rainbowRingOpacity: 0.94,
      rainbowVar1Width: 6.4,
      rainbowVar1Opacity: 0.48,
      rainbowVar2Width: 1.85,
      rainbowVar2Opacity: 0.78,
      rainbowGroupMaxOpacity: 1.0,
      glintScale: 1.38,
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
        { rx: 142, ry: 40.5, sw: 1.4 },
      ],
      rippleWidths: [2.2, 1.65, 2.1, 1.3],
      guideTextPath: 'M 48,826 Q 202,750 356,812',
      guideLinePath: 'M 342,830 Q 396,872 428,944',
      guideBtn: { x: 204, y: 792 },
      maskLilypad: { cx: 108, cy: 1112, rx: 146, ry: 37 },
      maskFrog: '44,1112 52,1076 92,1022 146,984 176,974 208,982 212,1004 190,1046 184,1084 208,1110 120,1124',
      rainbowGrad: 'url(#rainbow-foil-tall)',
      rainbowAuraWidth: 13,
      rainbowAuraOpacity: 0.34,
      rainbowRingWidth: 5.4,
      rainbowRingOpacity: 0.88,
      rainbowVar1Width: 7.4,
      rainbowVar1Opacity: 0.38,
      rainbowVar2Width: 2.0,
      rainbowVar2Opacity: 0.70,
      rainbowGroupMaxOpacity: 0.94,
      glintScale: 1.62,
    },
  };

  /* Choreography Timeline (0 - 2600 ms)
     Face gaze uses hard cel cuts (no crossfade overlap => zero double outlines!):
       0..159ms       : base (looking at droplet on leaf tip)
       160..1739ms    : down (follows falling drop & watches water/rainbow emerge)
       1740..1889ms   : blink (brief natural blink; gaze switches behind closed eyelids)
       1890..2600ms   : viewer (opens looking directly at reader with gentle smile)
  */
  const TIMELINE = {
    NECK_END: 160,
    SPLASH_AT: 480,
    SPLASH_END: 950,
    RAINBOW_START: 950,
    RAINBOW_END: 1600,
    BLINK_START: 1740,
    BLINK_END: 1890,
    GAZE_END: 2100,
    LINE_START: 2100,
    TOTAL: 2600,
  };

  /* ==========================================================================
     DOM References
     ========================================================================== */
  const stageEl = document.getElementById('stage');
  const artFrameEl = document.getElementById('art-frame');
  const fxSvg = document.getElementById('fx-svg');

  const faceDownEl = document.getElementById('face-down');
  const faceBlinkEl = document.getElementById('face-blink');
  const faceViewerEl = document.getElementById('face-viewer');

  const dropBtn = document.getElementById('drop-btn');
  const guideBtn = document.getElementById('guide-btn');
  const audioBtn = document.getElementById('audio-btn');
  const audioStateText = document.getElementById('audio-state-text');
  const menuBtn = document.getElementById('menu-btn');
  const tocBtn = document.getElementById('toc-btn');
  const replayBtn = document.getElementById('replay-btn');
  const nextLink = document.getElementById('next-link');

  const storyTitleEl = document.getElementById('story-title');
  const dialogueBeforeEl = document.getElementById('dialogue-before');
  const dialogueAfterEl = document.getElementById('dialogue-after');
  const dialogueLiveEl = document.getElementById('dialogue-live');

  const tocBackdrop = document.getElementById('toc-backdrop');
  const tocDialog = document.getElementById('toc-dialog');
  const tocCloseBtn = document.getElementById('toc-close-btn');

  /* SVG Elements */
  const maskBg = document.getElementById('mask-bg');
  const maskLilypad = document.getElementById('mask-lilypad');
  const maskFrog = document.getElementById('mask-frog');
  const guideTextPathEl = document.getElementById('guide-text-path');
  const guideGroupEl = document.getElementById('guide-group');
  const guideLineEl = document.getElementById('guide-line');
  const tipResidueEl = document.getElementById('tip-residue');
  const dropFilamentEl = document.getElementById('drop-filament');
  const dropletGroupEl = document.getElementById('droplet-group');
  const dropletShapeEl = document.getElementById('droplet-shape');
  const dropletGlintEl = document.getElementById('droplet-glint');

  const preRipplesEl = document.getElementById('pre-ripples');
  const preReflectLineEl = document.getElementById('pre-reflect-line');
  const preRippleEls = [
    document.getElementById('pre-ripple-1'),
    document.getElementById('pre-ripple-2'),
    document.getElementById('pre-ripple-3'),
  ];

  const splashBloomEl = document.getElementById('splash-bloom');
  const splashCoreEl = document.getElementById('splash-core');
  const splashBeadL = document.getElementById('splash-bead-l');
  const splashBeadC = document.getElementById('splash-bead-c');
  const splashBeadR = document.getElementById('splash-bead-r');

  const ripple1El = document.getElementById('ripple-1');
  const ripple2El = document.getElementById('ripple-2');
  const ripple3El = document.getElementById('ripple-3');
  const ripple4El = document.getElementById('ripple-4');

  const rainbowGroupEl = document.getElementById('rainbow-group');
  const rainbowAuraEl = document.getElementById('rainbow-aura');
  const rainbowRingEl = document.getElementById('rainbow-ring');
  const rainbowVar1El = document.getElementById('rainbow-var-1');
  const rainbowVar2El = document.getElementById('rainbow-var-2');
  const rainbowGlintsEl = document.getElementById('rainbow-glints');
  const glintYellowEl = document.getElementById('glint-yellow');
  const glintCyanEl = document.getElementById('glint-cyan');
  const glintPinkEl = document.getElementById('glint-pink');
  const glintDot1El = document.getElementById('glint-dot-1');
  const glintDot2El = document.getElementById('glint-dot-2');
  const glintDot3El = document.getElementById('glint-dot-3');

  /* ==========================================================================
     Single State Machine & Runtime Flags
     ========================================================================== */
  const state = {
    phase: 'idle',        // 'idle' | 'falling' | 'splash' | 'discovery' | 'afterglow'
    playTimeMs: 0,        // Single canonical playback clock (0..2600)
    layout: 'wide',       // 'wide' | 'tall'
    activeFace: 'base',   // 'base' | 'down' | 'blink' | 'viewer'
    audioEnabled: false,
    tocOpen: false,
    tabHidden: document.hidden,
    inViewport: true,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    splashSoundPlayed: false,
    dialogueAnnounced: false,
    rafId: null,
    lastFrameTime: 0,
    idleClockMs: 0,
    lastFocusedBeforeToc: null,
    rainbowCircumference: 1000,
  };

  /* ==========================================================================
     Gentle WebAudio Synthesized Water Droplet ("ぽちゃん")
     Starts muted; only plays when audioEnabled === true. Never blocks animation.
     ========================================================================== */
  const audioEngine = {
    ctx: null,
    masterGain: null,
    activeNodes: [],

    ensureContext() {
      if (this.ctx) return this.ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = state.audioEnabled ? 1.0 : 0.0;
        this.masterGain.connect(this.ctx.destination);
      } catch (_err) {
        this.ctx = null;
      }
      return this.ctx;
    },

    setEnabled(enabled) {
      if (enabled) {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        if (this.masterGain && ctx) {
          this.masterGain.gain.setValueAtTime(1.0, ctx.currentTime);
        }
      } else {
        this.stopAllImmediate();
      }
    },

    stopAllImmediate() {
      if (this.masterGain && this.ctx) {
        try {
          this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.masterGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
        } catch (_err) {}
      }
      while (this.activeNodes.length > 0) {
        const node = this.activeNodes.pop();
        try {
          node.stop();
        } catch (_err) {}
      }
    },

    suspend() {
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    },

    resumeIfAllowed() {
      if (state.audioEnabled && !state.tocOpen && !state.tabHidden && state.inViewport) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      }
    },

    playDropletSplash() {
      if (!state.audioEnabled || state.tocOpen || state.tabHidden || !state.inViewport) {
        return;
      }
      try {
        const ctx = this.ensureContext();
        if (!ctx || !this.masterGain) return;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime + 0.004;
        this.masterGain.gain.setValueAtTime(1.0, now);

        // 1. Primary Minnaert water-bubble resonance ("ぽちゃん")
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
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

        // 2. Soft harmonic water shimmer
        const osc2 = ctx.createOscillator();
        const env2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1420, now + 0.018);
        osc2.frequency.exponentialRampToValueAtTime(1960, now + 0.11);

        env2.gain.setValueAtTime(0.0001, now + 0.018);
        env2.gain.linearRampToValueAtTime(0.045, now + 0.032);
        env2.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);

        osc2.connect(env2);
        env2.connect(this.masterGain);
        osc2.start(now + 0.018);
        osc2.stop(now + 0.18);

        // 3. Subtle micro surface impact transient (filtered noise)
        const noiseLen = Math.floor(ctx.sampleRate * 0.03);
        const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.28));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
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
          this.activeNodes = this.activeNodes.filter((n) => n !== osc && n !== osc2 && n !== noise);
        };
      } catch (_err) {
        // Sound failure must never interrupt visual choreography
      }
    },
  };

  /* ==========================================================================
     Math & Easing Utilities
     ========================================================================== */
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

  function ellipseCircumference(rx, ry) {
    const h = Math.pow(rx - ry, 2) / Math.pow(rx + ry, 2);
    return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  }

  function ellipsePoint(cx, cy, rx, ry, deg) {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + rx * Math.cos(rad),
      y: cy + ry * Math.sin(rad),
    };
  }

  /* ==========================================================================
     Hard Cel Face Switcher (Zero Partial-Opacity Overlap => Zero Double Outlines)
     ========================================================================== */
  function setFacePart(mode) {
    if (state.activeFace === mode) return;
    state.activeFace = mode;
    stageEl.dataset.face = mode;
    faceDownEl.style.opacity = mode === 'down' ? '1' : '0';
    faceBlinkEl.style.opacity = mode === 'blink' ? '1' : '0';
    faceViewerEl.style.opacity = mode === 'viewer' ? '1' : '0';
  }

  /* ==========================================================================
     Layout & Anchor Synchronization
     Re-runs on init, resize, orientation change, and fonts.ready.
     Preserves current playback time & state without restarting.
     ========================================================================== */
  function updateLayoutAndAnchors() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const aspect = vw / Math.max(vh, 1);
    const nextLayout = aspect <= 1.0 ? 'tall' : 'wide';
    state.layout = nextLayout;
    stageEl.dataset.layout = nextLayout;

    const cfg = LAYOUTS[nextLayout];

    // Apply vertical space & feathering classes cleanly for each viewport shape
    const isShortLandscape = nextLayout === 'wide' && vh <= 520;
    const artNativeW = nextLayout === 'wide' ? 1672 : 966;
    const artNativeH = nextLayout === 'wide' ? 941 : 1628;
    const artAspect = artNativeW / artNativeH;

    // Wide desktop with extra vertical height (e.g. 1440x900)
    const hasVerticalSpace = nextLayout === 'wide' && !isShortLandscape && aspect < artAspect - 0.06;
    stageEl.classList.toggle('has-vertical-space', hasVerticalSpace);

    // Measure rendered frame vs viewport to apply subtle edge feathering / plate shadow
    const projectedTallW = Math.min(vw, (vh - 170) * artAspect);
    const hasHorizontalMargins = nextLayout === 'tall' && vw - projectedTallW > 36;

    artFrameEl.classList.toggle('feather-top', hasVerticalSpace);
    artFrameEl.classList.toggle('feather-both', nextLayout === 'tall' && !hasHorizontalMargins);
    artFrameEl.classList.toggle('book-plate', hasHorizontalMargins);

    // Synchronize SVG viewBox and mask coordinates to exact artwork pixel space
    fxSvg.setAttribute('viewBox', `0 0 ${cfg.vbW} ${cfg.vbH}`);
    maskBg.setAttribute('width', String(cfg.vbW));
    maskBg.setAttribute('height', String(cfg.vbH));
    maskLilypad.setAttribute('cx', String(cfg.maskLilypad.cx));
    maskLilypad.setAttribute('cy', String(cfg.maskLilypad.cy));
    maskLilypad.setAttribute('rx', String(cfg.maskLilypad.rx));
    maskLilypad.setAttribute('ry', String(cfg.maskLilypad.ry));
    maskFrog.setAttribute('points', cfg.maskFrog);

    guideTextPathEl.setAttribute('d', cfg.guideTextPath);
    guideLineEl.setAttribute('d', cfg.guideLinePath);

    tipResidueEl.setAttribute('cx', String(cfg.tip.x));
    tipResidueEl.setAttribute('cy', String(cfg.tip.y));

    // Position idle premonition ripples directly below the droplet at landing point
    const dropBottomY = cfg.tip.y + 46 * cfg.dropScale;
    preReflectLineEl.setAttribute('x1', String(cfg.land.x));
    preReflectLineEl.setAttribute('x2', String(cfg.land.x));
    preReflectLineEl.setAttribute('y1', (dropBottomY + 4).toFixed(1));
    preReflectLineEl.setAttribute('y2', (cfg.land.y - 2).toFixed(1));

    preRippleEls.forEach((el, idx) => {
      const pr = cfg.preRipples[idx];
      el.setAttribute('cx', String(cfg.land.x));
      el.setAttribute('cy', String(cfg.land.y));
      el.setAttribute('rx', String(pr.rx));
      el.setAttribute('ry', String(pr.ry));
      el.setAttribute('stroke-width', String(pr.sw));
    });

    // Set rainbow ellipse center, radii, and layout-calibrated paper-foil appearance
    rainbowAuraEl.setAttribute('stroke', cfg.rainbowGrad);
    rainbowAuraEl.setAttribute('stroke-width', String(cfg.rainbowAuraWidth));
    rainbowAuraEl.setAttribute('opacity', String(cfg.rainbowAuraOpacity));

    rainbowRingEl.setAttribute('stroke', cfg.rainbowGrad);
    rainbowRingEl.setAttribute('stroke-width', String(cfg.rainbowRingWidth));
    rainbowRingEl.setAttribute('opacity', String(cfg.rainbowRingOpacity));

    rainbowVar1El.setAttribute('stroke', cfg.rainbowGrad);
    rainbowVar1El.setAttribute('stroke-width', String(cfg.rainbowVar1Width));
    rainbowVar1El.setAttribute('opacity', String(cfg.rainbowVar1Opacity));

    rainbowVar2El.setAttribute('stroke-width', String(cfg.rainbowVar2Width));
    rainbowVar2El.setAttribute('opacity', String(cfg.rainbowVar2Opacity));

    [rainbowAuraEl, rainbowRingEl, rainbowVar1El, rainbowVar2El].forEach((el) => {
      el.setAttribute('cx', String(cfg.land.x));
      el.setAttribute('cy', String(cfg.land.y));
      el.setAttribute('rx', String(cfg.rainbow.rx));
      el.setAttribute('ry', String(cfg.rainbow.ry));
    });

    const exactLen = typeof rainbowRingEl.getTotalLength === 'function'
      ? rainbowRingEl.getTotalLength()
      : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);
    state.rainbowCircumference = exactLen > 10 ? exactLen : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);

    // Position micro specular foil glints on yellow (~248°), cyan-green (~300°), and peach-pink (~168°)
    const gs = cfg.glintScale;
    const pYellow = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 246);
    const pCyan = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 302);
    const pPink = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 166);
    glintYellowEl.setAttribute('transform', `translate(${pYellow.x.toFixed(1)}, ${pYellow.y.toFixed(1)}) scale(${gs})`);
    glintCyanEl.setAttribute('transform', `translate(${pCyan.x.toFixed(1)}, ${pCyan.y.toFixed(1)}) scale(${gs})`);
    glintPinkEl.setAttribute('transform', `translate(${pPink.x.toFixed(1)}, ${pPink.y.toFixed(1)}) scale(${gs})`);

    const pDot1 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 224);
    const pDot2 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 336);
    const pDot3 = ellipsePoint(cfg.land.x, cfg.land.y, cfg.rainbow.rx, cfg.rainbow.ry, 20);
    glintDot1El.setAttribute('cx', pDot1.x.toFixed(1));
    glintDot1El.setAttribute('cy', pDot1.y.toFixed(1));
    glintDot2El.setAttribute('cx', pDot2.x.toFixed(1));
    glintDot2El.setAttribute('cy', pDot2.y.toFixed(1));
    glintDot3El.setAttribute('cx', pDot3.x.toFixed(1));
    glintDot3El.setAttribute('cy', pDot3.y.toFixed(1));

    [ripple1El, ripple2El, ripple3El, ripple4El].forEach((el, idx) => {
      el.setAttribute('cx', String(cfg.land.x));
      el.setAttribute('cy', String(cfg.land.y));
      el.setAttribute('stroke-width', String(cfg.rippleWidths[idx]));
    });
    splashCoreEl.setAttribute('cx', String(cfg.land.x));
    splashCoreEl.setAttribute('cy', String(cfg.land.y));

    // Position interactive DOM buttons directly from the SAME leaf-tip anchor
    const dropCenterY = cfg.tip.y + 24 * cfg.dropScale;
    dropBtn.style.left = `${(cfg.tip.x / cfg.vbW) * 100}%`;
    dropBtn.style.top = `${(dropCenterY / cfg.vbH) * 100}%`;

    guideBtn.style.left = `${(cfg.guideBtn.x / cfg.vbW) * 100}%`;
    guideBtn.style.top = `${(cfg.guideBtn.y / cfg.vbH) * 100}%`;

    // Re-render current frame immediately so mid-playback resize/rotation never drifts
    renderAtTime(state.playTimeMs);
  }

  /* ==========================================================================
     Deterministic Frame Renderer (Single Playback Clock -> All Visuals)
     ========================================================================== */
  function getPhaseForTime(t) {
    if (t <= 0) return 'idle';
    if (t < TIMELINE.SPLASH_AT) return 'falling';
    if (t < TIMELINE.SPLASH_END) return 'splash';
    if (t < TIMELINE.TOTAL) return 'discovery';
    return 'afterglow';
  }

  function renderAtTime(t) {
    const cfg = LAYOUTS[state.layout];
    const phase = getPhaseForTime(t);
    state.phase = phase;
    stageEl.dataset.state = phase;
    stageEl.dataset.timeMs = String(Math.round(t));

    // Enable/disable droplet buttons strictly by idle state
    const isIdle = phase === 'idle';
    dropBtn.disabled = !isIdle;
    guideBtn.disabled = !isIdle;

    /* 1. Guide label + curved pointer line (fades 0..160ms) */
    const guideAlpha = t <= 0 ? 1 : 1 - easeOutQuad(clamp(t / TIMELINE.NECK_END, 0, 1));
    guideGroupEl.setAttribute('opacity', guideAlpha.toFixed(3));

    /* 1b. Idle premonition ripples below the hanging droplet (fade out gently as drop falls 0..480ms) */
    if (t <= 0) {
      preRipplesEl.setAttribute('opacity', '1');
    } else if (t < TIMELINE.SPLASH_AT) {
      const preFade = 1 - easeOutQuad(clamp(t / TIMELINE.SPLASH_AT, 0, 1));
      preRipplesEl.setAttribute('opacity', preFade.toFixed(3));
    } else {
      preRipplesEl.setAttribute('opacity', '0');
    }

    /* 2. Droplet position, stretch, filament, and tip residue */
    const baseScale = cfg.dropScale;
    if (t <= 0) {
      dropletGroupEl.setAttribute('opacity', '1');
      dropletGroupEl.setAttribute('transform', `translate(${cfg.tip.x}, ${cfg.tip.y})`);
      dropletShapeEl.setAttribute('transform', `scale(${baseScale})`);
      dropFilamentEl.setAttribute('opacity', '0');
      tipResidueEl.setAttribute('opacity', '0');
    } else if (t < TIMELINE.NECK_END) {
      // 0..160ms: surface tension stretches the neck slightly before release
      const p = easeInOutSine(t / TIMELINE.NECK_END);
      const sx = baseScale * (1 - 0.14 * p);
      const sy = baseScale * (1 + 0.28 * p);
      dropletGroupEl.setAttribute('opacity', '1');
      dropletGroupEl.setAttribute('transform', `translate(${cfg.tip.x}, ${cfg.tip.y})`);
      dropletShapeEl.setAttribute('transform', `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);
      dropFilamentEl.setAttribute('opacity', '0');
      tipResidueEl.setAttribute('opacity', '0');
    } else if (t < TIMELINE.SPLASH_AT) {
      // 160..480ms: detaches and accelerates cleanly straight down to water surface
      const p = (t - TIMELINE.NECK_END) / (TIMELINE.SPLASH_AT - TIMELINE.NECK_END);
      const fallY = cfg.tip.y + (cfg.land.y - cfg.tip.y - 16 * baseScale) * Math.pow(p, 2.05);
      const sx = baseScale * (0.86 - 0.08 * p);
      const sy = baseScale * (1.24 + 0.16 * p);
      const fadeEnd = p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1;

      dropletGroupEl.setAttribute('opacity', clamp(fadeEnd, 0, 1).toFixed(3));
      dropletGroupEl.setAttribute('transform', `translate(${cfg.tip.x}, ${fallY.toFixed(2)})`);
      dropletShapeEl.setAttribute('transform', `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);

      // Brief translucent filament during detachment
      if (p < 0.25) {
        const fp = p / 0.25;
        dropFilamentEl.setAttribute('x1', String(cfg.tip.x));
        dropFilamentEl.setAttribute('y1', String(cfg.tip.y));
        dropFilamentEl.setAttribute('x2', String(cfg.tip.x));
        dropFilamentEl.setAttribute('y2', (cfg.tip.y + (fallY - cfg.tip.y) * 0.72).toFixed(1));
        dropFilamentEl.setAttribute('opacity', ((1 - fp) * 0.70).toFixed(3));
      } else {
        dropFilamentEl.setAttribute('opacity', '0');
      }

      // Tiny residual dew bead fades softly on leaf tip
      const resAlpha = p < 0.65 ? (1 - p / 0.65) * 0.66 : 0;
      tipResidueEl.setAttribute('opacity', resAlpha.toFixed(3));
    } else {
      dropletGroupEl.setAttribute('opacity', '0');
      dropFilamentEl.setAttribute('opacity', '0');
      tipResidueEl.setAttribute('opacity', '0');
      dropletGlintEl.setAttribute('opacity', '0');
    }

    /* 3. Water impact splash bloom (480..740ms) */
    if (t >= TIMELINE.SPLASH_AT && t < 740) {
      const sp = (t - TIMELINE.SPLASH_AT) / (740 - TIMELINE.SPLASH_AT);
      const arch = Math.sin(sp * Math.PI);
      const spread = easeOutQuad(sp);
      splashBloomEl.setAttribute('opacity', (arch * 0.90).toFixed(3));
      splashCoreEl.setAttribute('rx', (8 + 20 * spread).toFixed(1));
      splashCoreEl.setAttribute('ry', (2.5 + 4.5 * arch).toFixed(1));

      const lift = 16 * baseScale * arch;
      const dx = 14 * baseScale * spread;
      splashBeadL.setAttribute('cx', (cfg.land.x - dx).toFixed(1));
      splashBeadL.setAttribute('cy', (cfg.land.y - lift * 0.78).toFixed(1));
      splashBeadC.setAttribute('cx', String(cfg.land.x));
      splashBeadC.setAttribute('cy', (cfg.land.y - lift * 1.15).toFixed(1));
      splashBeadR.setAttribute('cx', (cfg.land.x + dx * 1.05).toFixed(1));
      splashBeadR.setAttribute('cy', (cfg.land.y - lift * 0.72).toFixed(1));
    } else {
      splashBloomEl.setAttribute('opacity', '0');
    }

    /* 4. Concentric Elliptical White Ripples (varied opacity & spacing around the rainbow) */
    // Ripple 1: innermost calm ring
    if (t >= TIMELINE.SPLASH_AT) {
      const rp = clamp((t - TIMELINE.SPLASH_AT) / 920, 0, 1);
      const e = easeOutCubic(rp);
      const rx = 10 + (cfg.rainbow.rx * 0.50 - 10) * e;
      const ry = 3 + (cfg.rainbow.ry * 0.50 - 3) * e;
      const op = rp < 0.18 ? (rp / 0.18) * 0.78 : 0.78 - 0.24 * easeInOutSine((rp - 0.18) / 0.82);
      ripple1El.setAttribute('rx', rx.toFixed(1));
      ripple1El.setAttribute('ry', ry.toFixed(1));
      ripple1El.setAttribute('opacity', op.toFixed(3));
    } else {
      ripple1El.setAttribute('opacity', '0');
    }

    // Ripple 2: delicate mid-inner ring
    if (t >= 560) {
      const rp = clamp((t - 560) / 1000, 0, 1);
      const e = easeOutCubic(rp);
      const rx = 12 + (cfg.rainbow.rx * 0.78 - 12) * e;
      const ry = 3.5 + (cfg.rainbow.ry * 0.78 - 3.5) * e;
      const op = rp < 0.20 ? (rp / 0.20) * 0.60 : 0.60 - 0.18 * easeInOutSine((rp - 0.20) / 0.80);
      ripple2El.setAttribute('rx', rx.toFixed(1));
      ripple2El.setAttribute('ry', ry.toFixed(1));
      ripple2El.setAttribute('opacity', op.toFixed(3));
    } else {
      ripple2El.setAttribute('opacity', '0');
    }

    // Ripple 3: outer framing white ripple
    if (t >= 640) {
      const rp = clamp((t - 640) / 1100, 0, 1);
      const e = easeOutCubic(rp);
      const rx = 14 + (cfg.rainbow.rx * 1.17 - 14) * e;
      const ry = 4 + (cfg.rainbow.ry * 1.17 - 4) * e;
      const op = rp < 0.20 ? (rp / 0.20) * 0.72 : 0.72 - 0.16 * easeInOutSine((rp - 0.20) / 0.80);
      ripple3El.setAttribute('rx', rx.toFixed(1));
      ripple3El.setAttribute('ry', ry.toFixed(1));
      ripple3El.setAttribute('opacity', op.toFixed(3));
    } else {
      ripple3El.setAttribute('opacity', '0');
    }

    // Ripple 4: softest outermost whisper ring
    if (t >= 760) {
      const rp = clamp((t - 760) / 1220, 0, 1);
      const e = easeOutCubic(rp);
      const rx = 18 + (cfg.rainbow.rx * 1.32 - 18) * e;
      const ry = 5 + (cfg.rainbow.ry * 1.32 - 5) * e;
      const op = rp < 0.22 ? (rp / 0.22) * 0.36 : 0.36 - 0.10 * easeInOutSine((rp - 0.22) / 0.78);
      ripple4El.setAttribute('rx', rx.toFixed(1));
      ripple4El.setAttribute('ry', ry.toFixed(1));
      ripple4El.setAttribute('opacity', op.toFixed(3));
    } else {
      ripple4El.setAttribute('opacity', '0');
    }

    /* 5. Seven-Color Paper-Foil Rainbow Ring (950..1600ms, organic irregularity + glints) */
    if (t >= TIMELINE.RAINBOW_START) {
      const rbP = clamp((t - TIMELINE.RAINBOW_START) / (TIMELINE.RAINBOW_END - TIMELINE.RAINBOW_START), 0, 1);
      const eased = easeInOutSine(rbP);
      const C = state.rainbowCircumference;

      if (rbP >= 0.999) {
        // Fully revealed ring + organic irregular foil thickness/opacity segments
        [rainbowRingEl, rainbowAuraEl].forEach((el) => {
          el.removeAttribute('stroke-dasharray');
          el.removeAttribute('stroke-dashoffset');
        });
        // Irregular organic dash accents so line width & opacity subtly vary around the ring
        rainbowVar1El.setAttribute('stroke-dasharray', `${(C * 0.16).toFixed(1)} ${(C * 0.09).toFixed(1)} ${(C * 0.11).toFixed(1)} ${(C * 0.14).toFixed(1)} ${(C * 0.22).toFixed(1)} ${(C * 0.28).toFixed(1)}`);
        rainbowVar1El.setAttribute('stroke-dashoffset', `${(C * 0.12).toFixed(1)}`);

        rainbowVar2El.setAttribute('stroke-dasharray', `${(C * 0.19).toFixed(1)} ${(C * 0.13).toFixed(1)} ${(C * 0.14).toFixed(1)} ${(C * 0.22).toFixed(1)} ${(C * 0.08).toFixed(1)} ${(C * 0.24).toFixed(1)}`);
        rainbowVar2El.setAttribute('stroke-dashoffset', `${(C * 0.31).toFixed(1)}`);
      } else {
        // Progressive sweep around the ring
        const offset = C * (1 - eased);
        [rainbowRingEl, rainbowAuraEl, rainbowVar1El, rainbowVar2El].forEach((el) => {
          el.setAttribute('stroke-dasharray', `${C.toFixed(1)}`);
          el.setAttribute('stroke-dashoffset', `${offset.toFixed(1)}`);
        });
      }

      rainbowGroupEl.setAttribute('opacity', (cfg.rainbowGroupMaxOpacity * easeOutQuad(rbP)).toFixed(3));

      // Micro near-white foil reflections bloom softly near the end of the rainbow reveal
      const glintP = clamp((rbP - 0.52) / 0.48, 0, 1);
      rainbowGlintsEl.setAttribute('opacity', easeOutCubic(glintP).toFixed(3));
    } else {
      rainbowGroupEl.setAttribute('opacity', '0');
      rainbowGlintsEl.setAttribute('opacity', '0');
    }

    /* 6. Jiu's Gaze & Expression via Hard Cel Face-Part Switching (Zero Double Outlines!)
          - Idle (t = 0): base (with optional brief idle blink handled by idle clock)
          - 0..159ms: base (still watching drop stretch at leaf tip)
          - 160..1739ms: down (follows falling drop & watches rainbow bloom on water)
          - 1740..1889ms: blink (brief closed-eyelid blink; gaze shifts behind closed lid)
          - 1890..2600ms: viewer (opens looking directly at reader + warmer smile)
    */
    if (t <= 0) {
      // Idle face (base unless mid idle-blink handled in renderIdleClock)
      if (!isIdleBlinkActive(state.idleClockMs)) {
        setFacePart('base');
      }
    } else if (t < TIMELINE.NECK_END) {
      setFacePart('base');
    } else if (t < TIMELINE.BLINK_START) {
      setFacePart('down');
    } else if (t < TIMELINE.BLINK_END) {
      setFacePart('blink');
    } else {
      setFacePart('viewer');
    }

    /* 7. Dialogue Swap, Portrait Title Fade, & Action Controls (2100..2600ms) */
    const isPortrait = state.layout === 'tall';
    if (t < TIMELINE.LINE_START) {
      storyTitleEl.style.opacity = '1';
      dialogueBeforeEl.style.opacity = '1';
      dialogueBeforeEl.style.transform = 'none';
      dialogueBeforeEl.setAttribute('aria-hidden', 'false');

      dialogueAfterEl.style.opacity = '0';
      dialogueAfterEl.style.transform = isPortrait ? 'translateX(-4px)' : 'translateY(6px)';
      dialogueAfterEl.setAttribute('aria-hidden', 'true');

      replayBtn.hidden = true;
      nextLink.hidden = true;
      stageEl.dataset.controls = 'pre';
      replayBtn.style.opacity = '0';
      nextLink.style.opacity = '0';
    } else {
      // Fade out "ねえ、見て。" (2100..2280ms); on portrait, also visually hide small "雨の泉" subtitle
      const outP = clamp((t - TIMELINE.LINE_START) / 180, 0, 1);
      const outAlpha = (1 - easeOutQuad(outP)).toFixed(3);
      dialogueBeforeEl.style.opacity = outAlpha;
      dialogueBeforeEl.style.transform = isPortrait
        ? `translateX(${(4 * outP).toFixed(1)}px)`
        : `translateY(${(-4 * outP).toFixed(1)}px)`;

      storyTitleEl.style.opacity = isPortrait ? outAlpha : '1';

      // Fade in "ほら、にじ。" (2240..2540ms)
      const inP = clamp((t - 2240) / 300, 0, 1);
      const inEase = easeOutCubic(inP);
      dialogueAfterEl.style.opacity = inEase.toFixed(3);
      dialogueAfterEl.style.transform = isPortrait
        ? `translateX(${(-5 * (1 - inEase)).toFixed(1)}px)`
        : `translateY(${(6 * (1 - inEase)).toFixed(1)}px)`;

      if (t >= 2240) {
        dialogueBeforeEl.setAttribute('aria-hidden', 'true');
        dialogueAfterEl.setAttribute('aria-hidden', 'false');
        if (!state.dialogueAnnounced) {
          state.dialogueAnnounced = true;
          dialogueLiveEl.textContent = 'ほら、にじ。';
        }
      }

      // Reveal "つぎのお話 →" (primary) and quiet "もういちど" (2220..2600ms)
      if (t >= 2220) {
        stageEl.dataset.controls = 'post';
        replayBtn.hidden = false;
        nextLink.hidden = false;
        const ctrlP = clamp((t - 2220) / 380, 0, 1);
        const ctrlEase = easeOutCubic(ctrlP);
        const ty = (4 * (1 - ctrlEase)).toFixed(1);
        nextLink.style.opacity = ctrlEase.toFixed(3);
        nextLink.style.transform = `translateY(${ty}px)`;
        // Keep "もういちど" softly restrained yet cleanly legible
        replayBtn.style.opacity = (ctrlEase * 0.84).toFixed(3);
        replayBtn.style.transform = `translateY(${ty}px)`;
      } else {
        stageEl.dataset.controls = 'pre';
        replayBtn.hidden = true;
        nextLink.hidden = true;
      }
    }
  }

  /* ==========================================================================
     Idle Subtle Droplet Glint & Calm Natural Blink (restrained, non-competing)
     ========================================================================== */
  function isIdleBlinkActive(clockMs) {
    if (state.phase !== 'idle' || state.reducedMotion) return false;
    // Brief 130ms natural blink once every 5.6s (at 3900..4030ms, well offset from glint at 1200..1880ms)
    const cycle = 5600;
    const pos = clockMs % cycle;
    return pos >= 3900 && pos < 4030;
  }

  function renderIdleClock(clockMs) {
    if (state.phase !== 'idle' || state.reducedMotion) {
      dropletGlintEl.setAttribute('opacity', '0');
      return;
    }
    const cycle = 5600;
    const sweepDuration = 680;
    const pos = clockMs % cycle;

    // Gentle droplet glint once per cycle (1200..1880ms)
    if (pos >= 1200 && pos <= 1200 + sweepDuration) {
      const p = (pos - 1200) / sweepDuration;
      const x = -34 + 68 * easeInOutSine(p);
      const alpha = Math.sin(p * Math.PI) * 0.68;
      dropletGlintEl.setAttribute('x', x.toFixed(1));
      dropletGlintEl.setAttribute('opacity', alpha.toFixed(3));
    } else {
      dropletGlintEl.setAttribute('opacity', '0');
    }

    // Natural brief blink once per cycle (3900..4030ms), hard cel swap
    setFacePart(isIdleBlinkActive(clockMs) ? 'blink' : 'base');
  }

  /* ==========================================================================
     Animation Loop Control (Pauses cleanly on TOC open / Hidden Tab / Off-screen)
     ========================================================================== */
  function shouldRunLoop() {
    if (state.tocOpen || state.tabHidden || !state.inViewport) return false;
    if (state.phase === 'falling' || state.phase === 'splash' || state.phase === 'discovery') {
      return true;
    }
    if (state.phase === 'idle' && !state.reducedMotion) {
      return true;
    }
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

    if (state.phase === 'idle') {
      state.idleClockMs += dt;
      renderIdleClock(state.idleClockMs);
    } else if (state.phase !== 'afterglow') {
      state.playTimeMs = Math.min(state.playTimeMs + dt, TIMELINE.TOTAL);

      // Fire water splash sound exactly once upon crossing 480ms
      if (state.playTimeMs >= TIMELINE.SPLASH_AT && !state.splashSoundPlayed) {
        state.splashSoundPlayed = true;
        audioEngine.playDropletSplash();
      }

      renderAtTime(state.playTimeMs);
    }

    if (shouldRunLoop()) {
      state.rafId = requestAnimationFrame(tick);
    }
  }

  /* ==========================================================================
     Story Actions: Trigger Drop & Replay Reset
     ========================================================================== */
  function triggerDrop() {
    // Strictly ignore input if not idle or if TOC modal is open (spam-click safe)
    if (state.phase !== 'idle' || state.tocOpen) return;

    if (state.audioEnabled) {
      audioEngine.resumeIfAllowed();
    }

    if (state.reducedMotion) {
      // Reduced motion: skip drop motion; immediately present serene rainbow, viewer gaze & line
      stopLoop();
      state.playTimeMs = TIMELINE.TOTAL;
      state.splashSoundPlayed = true;
      audioEngine.playDropletSplash();
      renderAtTime(TIMELINE.TOTAL);
      return;
    }

    // Begin single-clock playback from 1ms (exits idle immediately)
    state.playTimeMs = 1;
    state.splashSoundPlayed = false;
    state.dialogueAnnounced = false;
    renderAtTime(state.playTimeMs);
    startLoop();
  }

  function resetToIdle(moveFocusToDrop) {
    stopLoop();
    audioEngine.stopAllImmediate();

    state.playTimeMs = 0;
    state.idleClockMs = 0;
    state.splashSoundPlayed = false;
    state.dialogueAnnounced = false;
    dialogueLiveEl.textContent = '';

    setFacePart('base');
    renderAtTime(0);
    renderIdleClock(0);
    startLoop();

    if (moveFocusToDrop) {
      dropBtn.focus();
    }
  }

  /* ==========================================================================
     Audio Toggle
     ========================================================================== */
  function toggleAudio() {
    state.audioEnabled = !state.audioEnabled;
    audioBtn.setAttribute('aria-pressed', String(state.audioEnabled));
    audioStateText.textContent = state.audioEnabled ? 'on' : 'off';
    audioBtn.setAttribute(
      'aria-label',
      state.audioEnabled
        ? '効果音：オン。押すとオフに切り替えます'
        : '効果音：オフ。押すとオンに切り替えます'
    );
    audioEngine.setEnabled(state.audioEnabled);
  }

  /* ==========================================================================
     Table of Contents Modal Drawer (Focus Trap, Esc, Animation Pause/Resume)
     ========================================================================== */
  function getFocusableInDialog() {
    return Array.from(
      tocDialog.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
    );
  }

  function openToc(triggerEl) {
    if (state.tocOpen) return;
    state.tocOpen = true;
    state.lastFocusedBeforeToc = triggerEl || document.activeElement;

    // Pause animation & sound while TOC is open
    stopLoop();
    audioEngine.suspend();

    menuBtn.setAttribute('aria-expanded', 'true');
    tocBtn.setAttribute('aria-expanded', 'true');

    tocBackdrop.hidden = false;
    requestAnimationFrame(() => {
      tocBackdrop.classList.add('is-open');
    });

    tocCloseBtn.focus();
  }

  function closeToc() {
    if (!state.tocOpen) return;
    state.tocOpen = false;

    menuBtn.setAttribute('aria-expanded', 'false');
    tocBtn.setAttribute('aria-expanded', 'false');

    tocBackdrop.classList.remove('is-open');
    const finishClose = () => {
      if (!state.tocOpen) {
        tocBackdrop.hidden = true;
      }
    };
    if (state.reducedMotion) {
      finishClose();
    } else {
      window.setTimeout(finishClose, 220);
    }

    if (state.lastFocusedBeforeToc && typeof state.lastFocusedBeforeToc.focus === 'function') {
      state.lastFocusedBeforeToc.focus();
    }
    state.lastFocusedBeforeToc = null;

    audioEngine.resumeIfAllowed();
    startLoop();
  }

  function handleTocKeydown(e) {
    if (!state.tocOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeToc();
      return;
    }
    if (e.key === 'Tab') {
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

  /* ==========================================================================
     Event Bindings & Lifecycle Observers
     ========================================================================== */
  dropBtn.addEventListener('click', triggerDrop);
  guideBtn.addEventListener('click', triggerDrop);
  audioBtn.addEventListener('click', toggleAudio);

  replayBtn.addEventListener('click', (e) => {
    resetToIdle(e.detail === 0);
  });

  menuBtn.addEventListener('click', () => openToc(menuBtn));
  tocBtn.addEventListener('click', () => openToc(tocBtn));
  tocCloseBtn.addEventListener('click', closeToc);
  tocBackdrop.addEventListener('click', (e) => {
    if (e.target === tocBackdrop) closeToc();
  });
  document.addEventListener('keydown', handleTocKeydown);

  // Viewport resize & rotation: keep single timeline & realign anchors
  let resizeTimer = null;
  const scheduleLayoutSync = () => {
    updateLayoutAndAnchors();
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(updateLayoutAndAnchors, 120);
  };
  window.addEventListener('resize', scheduleLayoutSync, { passive: true });
  window.addEventListener('orientationchange', scheduleLayoutSync);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateLayoutAndAnchors).catch(() => {});
  }

  // Respect live changes to prefers-reduced-motion
  const rmMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onRmChange = (e) => {
    state.reducedMotion = e.matches;
    if (state.reducedMotion) {
      dropletGlintEl.setAttribute('opacity', '0');
      if (state.phase === 'idle') {
        setFacePart('base');
        stopLoop();
      }
    } else {
      startLoop();
    }
  };
  if (rmMedia.addEventListener) {
    rmMedia.addEventListener('change', onRmChange);
  } else if (rmMedia.addListener) {
    rmMedia.addListener(onRmChange);
  }

  // Pause rendering & audio when tab is hidden
  document.addEventListener('visibilitychange', () => {
    state.tabHidden = document.hidden;
    if (state.tabHidden) {
      stopLoop();
      audioEngine.suspend();
    } else {
      audioEngine.resumeIfAllowed();
      startLoop();
    }
  });

  // Pause rendering & audio when stage is scrolled completely off-screen
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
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

  /* ==========================================================================
     Initialize
     ========================================================================== */
  updateLayoutAndAnchors();
  renderAtTime(0);
  startLoop();
})();
