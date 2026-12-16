(() => {
  'use strict';

  /* ==========================================================================
     Single-Source Layout & Artwork Anchor Configuration
     Measured directly on art/wide_before.png (1672x941) & art/tall_before.png (966x1628)
     ========================================================================== */
  const LAYOUTS = {
    wide: {
      vbW: 1672,
      vbH: 941,
      tip: { x: 579, y: 664 },
      land: { x: 579, y: 795 },
      dropScale: 1.12,
      rainbow: { rx: 248, ry: 40 },
      guideTextPath: 'M 352,612 Q 462,556 564,588',
      guideLinePath: 'M 526,608 Q 558,624 572,652',
      guideBtn: { x: 462, y: 584 },
      maskLilypad: { cx: 436, cy: 796, rx: 134, ry: 29 },
      maskFrog: '374,798 388,756 436,738 474,716 508,714 528,730 512,770 502,804 510,836 410,840',
    },
    tall: {
      vbW: 966,
      vbH: 1628,
      tip: { x: 333, y: 969 },
      land: { x: 333, y: 1254 },
      dropScale: 1.24,
      rainbow: { rx: 274, ry: 82 },
      guideTextPath: 'M 72,898 Q 198,832 320,874',
      guideLinePath: 'M 274,894 Q 308,914 325,954',
      guideBtn: { x: 202, y: 864 },
      maskLilypad: { cx: 106, cy: 1120, rx: 150, ry: 38 },
      maskFrog: '44,1126 52,1072 108,1012 162,972 204,978 214,1010 194,1084 206,1124 80,1138',
    },
  };

  /* Choreography Timeline (01_DIRECTION.md: 0 - 2600 ms) */
  const TIMELINE = {
    NECK_END: 160,
    SPLASH_AT: 480,
    SPLASH_END: 950,
    RAINBOW_START: 950,
    RAINBOW_END: 1600,
    GAZE_START: 1600,
    GAZE_END: 2100,
    LINE_START: 2100,
    TOTAL: 2600,
  };

  /* ==========================================================================
     DOM References
     ========================================================================== */
  const stageEl = document.getElementById('stage');
  const artFrameEl = document.getElementById('art-frame');
  const artAfterEl = document.getElementById('art-after');
  const fxSvg = document.getElementById('fx-svg');

  const dropBtn = document.getElementById('drop-btn');
  const guideBtn = document.getElementById('guide-btn');
  const audioBtn = document.getElementById('audio-btn');
  const audioStateText = document.getElementById('audio-state-text');
  const menuBtn = document.getElementById('menu-btn');
  const tocBtn = document.getElementById('toc-btn');
  const replayBtn = document.getElementById('replay-btn');
  const nextLink = document.getElementById('next-link');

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

  const splashBloomEl = document.getElementById('splash-bloom');
  const splashCoreEl = document.getElementById('splash-core');
  const splashBeadL = document.getElementById('splash-bead-l');
  const splashBeadC = document.getElementById('splash-bead-c');
  const splashBeadR = document.getElementById('splash-bead-r');

  const ripple1El = document.getElementById('ripple-1');
  const ripple2El = document.getElementById('ripple-2');
  const rainbowGroupEl = document.getElementById('rainbow-group');
  const rainbowAuraEl = document.getElementById('rainbow-aura');
  const rainbowRingEl = document.getElementById('rainbow-ring');
  const rainbowRimEl = document.getElementById('rainbow-rim');

  /* ==========================================================================
     Single State Machine & Runtime Flags
     ========================================================================== */
  const state = {
    phase: 'idle',        // 'idle' | 'falling' | 'splash' | 'discovery' | 'afterglow'
    playTimeMs: 0,        // Single canonical playback clock (0..2600)
    layout: 'wide',       // 'wide' | 'tall'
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

        // 3. Very subtle micro surface impact transient (filtered noise)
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
    // Ramanujan approximation for accurate stroke-dasharray reveal
    const h = Math.pow(rx - ry, 2) / Math.pow(rx + ry, 2);
    return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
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
    const projectedTallW = Math.min(vw, (vh - 132) * artAspect);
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

    // Set rainbow ellipse center & radii from the exact landing point
    const isTall = nextLayout === 'tall';
    rainbowAuraEl.setAttribute('stroke-width', isTall ? '22' : '18');
    rainbowRingEl.setAttribute('stroke-width', isTall ? '6.4' : '5.2');
    rainbowRimEl.setAttribute('stroke-width', isTall ? '2.2' : '1.8');
    [rainbowAuraEl, rainbowRingEl, rainbowRimEl].forEach((el) => {
      el.setAttribute('cx', String(cfg.land.x));
      el.setAttribute('cy', String(cfg.land.y));
      el.setAttribute('rx', String(cfg.rainbow.rx));
      el.setAttribute('ry', String(cfg.rainbow.ry));
    });
    const exactLen = typeof rainbowRingEl.getTotalLength === 'function'
      ? rainbowRingEl.getTotalLength()
      : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);
    state.rainbowCircumference = exactLen > 10 ? exactLen : ellipseCircumference(cfg.rainbow.rx, cfg.rainbow.ry);

    [ripple1El, ripple2El, splashCoreEl].forEach((el) => {
      el.setAttribute('cx', String(cfg.land.x));
      el.setAttribute('cy', String(cfg.land.y));
    });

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
      const sy = baseScale * (1 + 0.30 * p);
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
      const sy = baseScale * (1.26 + 0.16 * p);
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
        dropFilamentEl.setAttribute('opacity', ((1 - fp) * 0.72).toFixed(3));
      } else {
        dropFilamentEl.setAttribute('opacity', '0');
      }

      // Tiny residual dew bead fades softly on leaf tip
      const resAlpha = p < 0.65 ? (1 - p / 0.65) * 0.68 : 0;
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
      splashBloomEl.setAttribute('opacity', (arch * 0.92).toFixed(3));
      splashCoreEl.setAttribute('rx', (8 + 20 * spread).toFixed(1));
      splashCoreEl.setAttribute('ry', (2.5 + 4.5 * arch).toFixed(1));

      const lift = 18 * baseScale * arch;
      const dx = 16 * baseScale * spread;
      splashBeadL.setAttribute('cx', (cfg.land.x - dx).toFixed(1));
      splashBeadL.setAttribute('cy', (cfg.land.y - lift * 0.78).toFixed(1));
      splashBeadC.setAttribute('cx', String(cfg.land.x));
      splashBeadC.setAttribute('cy', (cfg.land.y - lift * 1.15).toFixed(1));
      splashBeadR.setAttribute('cx', (cfg.land.x + dx * 1.05).toFixed(1));
      splashBeadR.setAttribute('cy', (cfg.land.y - lift * 0.72).toFixed(1));
    } else {
      splashBloomEl.setAttribute('opacity', '0');
    }

    /* 4. Two Concentric Elliptical Ripples (480ms & 600ms) */
    // Ripple 1 (inner calm ring)
    if (t >= TIMELINE.SPLASH_AT) {
      const rp1 = clamp((t - TIMELINE.SPLASH_AT) / 960, 0, 1);
      const e1 = easeOutCubic(rp1);
      const r1x = 10 + (cfg.rainbow.rx * 0.66 - 10) * e1;
      const r1y = 3 + (cfg.rainbow.ry * 0.66 - 3) * e1;
      // Rises quickly, then softens into serene persistent pond ring
      const op1 = rp1 < 0.2 ? (rp1 / 0.2) * 0.82 : 0.82 - 0.36 * easeInOutSine((rp1 - 0.2) / 0.8);
      ripple1El.setAttribute('rx', r1x.toFixed(1));
      ripple1El.setAttribute('ry', r1y.toFixed(1));
      ripple1El.setAttribute('opacity', op1.toFixed(3));
    } else {
      ripple1El.setAttribute('opacity', '0');
    }

    // Ripple 2 (outer framing ring)
    if (t >= 600) {
      const rp2 = clamp((t - 600) / 1080, 0, 1);
      const e2 = easeOutCubic(rp2);
      const r2x = 12 + (cfg.rainbow.rx * 1.16 - 12) * e2;
      const r2y = 3.5 + (cfg.rainbow.ry * 1.16 - 3.5) * e2;
      const op2 = rp2 < 0.2 ? (rp2 / 0.2) * 0.74 : 0.74 - 0.36 * easeInOutSine((rp2 - 0.2) / 0.8);
      ripple2El.setAttribute('rx', r2x.toFixed(1));
      ripple2El.setAttribute('ry', r2y.toFixed(1));
      ripple2El.setAttribute('opacity', op2.toFixed(3));
    } else {
      ripple2El.setAttribute('opacity', '0');
    }

    /* 5. Seven-Color Iridescent Foil Rainbow Ring (950..1600ms, held softly after) */
    if (t >= TIMELINE.RAINBOW_START) {
      const rbP = clamp((t - TIMELINE.RAINBOW_START) / (TIMELINE.RAINBOW_END - TIMELINE.RAINBOW_START), 0, 1);
      const eased = easeInOutSine(rbP);
      const C = state.rainbowCircumference;

      if (rbP >= 0.999) {
        // Fully closed seamless luminous oval
        [rainbowRingEl, rainbowAuraEl, rainbowRimEl].forEach((el) => {
          el.removeAttribute('stroke-dasharray');
          el.removeAttribute('stroke-dashoffset');
        });
      } else {
        // Progressive sweep around the ring ("外側の一輪に淡い七色が順に差す")
        const offset = C * (1 - eased);
        [rainbowRingEl, rainbowAuraEl, rainbowRimEl].forEach((el) => {
          el.setAttribute('stroke-dasharray', `${C.toFixed(1)}`);
          el.setAttribute('stroke-dashoffset', `${offset.toFixed(1)}`);
        });
      }

      rainbowGroupEl.setAttribute('opacity', (0.96 * easeOutQuad(rbP)).toFixed(3));
    } else {
      rainbowGroupEl.setAttribute('opacity', '0');
    }

    /* 6. Jiu's Gaze & Smile Crossfade (1600..2100ms — AFTER rainbow appears!) */
    const gazeP = clamp((t - TIMELINE.GAZE_START) / (TIMELINE.GAZE_END - TIMELINE.GAZE_START), 0, 1);
    artAfterEl.style.opacity = easeInOutSine(gazeP).toFixed(4);

    /* 7. Dialogue Swap & Action Controls (2100..2600ms) */
    const isPortrait = state.layout === 'tall';
    if (t < TIMELINE.LINE_START) {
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
      // Fade out "ねえ、見て。" (2100..2280ms)
      const outP = clamp((t - TIMELINE.LINE_START) / 180, 0, 1);
      dialogueBeforeEl.style.opacity = (1 - easeOutQuad(outP)).toFixed(3);
      dialogueBeforeEl.style.transform = isPortrait
        ? `translateX(${(4 * outP).toFixed(1)}px)`
        : `translateY(${(-4 * outP).toFixed(1)}px)`;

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

      // Reveal "もういちど" and "つぎのお話 →" (2220..2600ms)
      if (t >= 2220) {
        stageEl.dataset.controls = 'post';
        replayBtn.hidden = false;
        nextLink.hidden = false;
        const ctrlP = clamp((t - 2220) / 380, 0, 1);
        const ctrlEase = easeOutCubic(ctrlP);
        const ty = (4 * (1 - ctrlEase)).toFixed(1);
        replayBtn.style.opacity = ctrlEase.toFixed(3);
        replayBtn.style.transform = `translateY(${ty}px)`;
        nextLink.style.opacity = ctrlEase.toFixed(3);
        nextLink.style.transform = `translateY(${ty}px)`;
      } else {
        stageEl.dataset.controls = 'pre';
        replayBtn.hidden = true;
        nextLink.hidden = true;
      }
    }
  }

  /* ==========================================================================
     Idle Subtle Droplet Glint (Calm, restrained, once every ~5.6s)
     ========================================================================== */
  function renderIdleGlint(clockMs) {
    if (state.phase !== 'idle' || state.reducedMotion) {
      dropletGlintEl.setAttribute('opacity', '0');
      return;
    }
    const cycle = 5600;
    const sweepDuration = 680;
    const pos = clockMs % cycle;
    // Glint runs once gently between 1200ms and 1880ms of each calm cycle
    if (pos >= 1200 && pos <= 1200 + sweepDuration) {
      const p = (pos - 1200) / sweepDuration;
      const x = -34 + 68 * easeInOutSine(p);
      const alpha = Math.sin(p * Math.PI) * 0.72;
      dropletGlintEl.setAttribute('x', x.toFixed(1));
      dropletGlintEl.setAttribute('opacity', alpha.toFixed(3));
    } else {
      dropletGlintEl.setAttribute('opacity', '0');
    }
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
      renderIdleGlint(state.idleClockMs);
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

    // Ensure WebAudio context is ready if user enabled sound
    if (state.audioEnabled) {
      audioEngine.resumeIfAllowed();
    }

    if (state.reducedMotion) {
      // Reduced motion: skip drop motion/sway; immediately present serene rainbow & smile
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

    renderAtTime(0);
    renderIdleGlint(0);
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

    // Pause animation & sound while TOC is open (03_BUILD.md)
    stopLoop();
    audioEngine.suspend();

    menuBtn.setAttribute('aria-expanded', 'true');
    tocBtn.setAttribute('aria-expanded', 'true');

    tocBackdrop.hidden = false;
    // Trigger CSS open transition on next frame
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

    // Restore focus to the button that opened the drawer
    if (state.lastFocusedBeforeToc && typeof state.lastFocusedBeforeToc.focus === 'function') {
      state.lastFocusedBeforeToc.focus();
    }
    state.lastFocusedBeforeToc = null;

    // Resume playback seamlessly from paused timestamp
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
    // Move focus back to the droplet when triggered via keyboard (detail === 0)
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
      if (state.phase === 'idle') stopLoop();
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
