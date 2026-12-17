(() => {
  'use strict';
  // Share discoveries only while this page is open.
  const found = new Set();
  const svg = body => '<svg aria-hidden="true" viewBox="0 0 64 48">' + body + '</svg>';
  const frog = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path fill="${fill}" stroke="#48532e" stroke-width="1.4" d="M-17 0Q-21 -10 -13 -13Q-7 -16 -4 -9Q0 -10 4 -9Q7 -16 13 -13Q21 -10 17 0C27 21 -27 21 -17 0Z"/>
    <ellipse cy="8" rx="13" ry="5" fill="#fff5d6"/>
    <g fill="#423426"><circle cx="-11" cy="-6.5" r="2.5"/><circle cx="11" cy="-6.5" r="2.5"/></g>
    <path d="M-5 1Q0 6 5 1" fill="none" stroke="#523529" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M-13 2h3M10 2h3" stroke="#e78976" stroke-width="3" stroke-linecap="round"/></g>`;
  const jump = svg('<g stroke="#546438" stroke-linecap="round"><path d="M5 40Q10 32 31 36L28 40L39 37Q54 36 58 40Q47 47 22 45Q6 44 5 40Z" fill="#9bbb68"/><path d="M17 32l-6 -7M24 32l-1 -4M51 24l6 -6" stroke-width="2"/></g>' + frog(33, 17, .94, '#a3c961'));
  const balls = svg(frog(32, 13, .77, '#edaa86') + frog(18, 31, .83, '#b7cf68') + frog(46, 31, .83, '#f5d16a'));
  function rainbow() {
    return svg(['#ea9188', '#f4b371', '#f7db86', '#a7cb87', '#83c9cc', '#98afd9', '#c5a2cc'].map((c, i) => {
      const r = 30 - i * 1.28;
      return `<path d="M${32 - r} 38 A${r} ${r} 0 0 1 ${32 + r} 38" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`;
    }).join(''));
  }
  function show(parent, cls, html, ms) {
    const e = document.createElement('span');
    e.className = 'pond-fx ' + cls;
    e.setAttribute('aria-hidden', 'true');
    e.innerHTML = html;
    parent.append(e);
    setTimeout(() => e.remove(), ms);
  }
  function resolveGames(opts) {
    const src = (opts && opts.games) || window.__springGames;
    if (src && src.jumper && src.kaerudama) return src;
    if (typeof catalog !== 'undefined' && catalog && catalog.characters) {
      const chars = catalog.characters;
      return {
        jumper: chars.amane && chars.amane.game,
        kaerudama: chars.jiu && chars.jiu.game
      };
    }
    return null;
  }
  window.mountSpringExtras = function (map, opts) {
    const pan = map?.querySelector('.pan'), print = pan?.querySelector('.print');
    if (!print || map.querySelector('.pond-games')) return;
    const games = resolveGames(opts);
    if (!games || !games.jumper || !games.kaerudama) return;

    const nav = document.createElement('nav');
    nav.className = 'pond-games';
    nav.setAttribute('aria-label', '泉のゲーム');
    nav.innerHTML =
      `<a href="${games.jumper}" target="_blank" rel="noopener" aria-label="かえるジャンパーで遊ぶ（新しいタブ）">${jump}<span>かえるジャンパー</span><b aria-hidden="true">↗</b></a>` +
      `<a href="${games.kaerudama}" target="_blank" rel="noopener" aria-label="ジウちゃんのカエル玉で遊ぶ（新しいタブ）">${balls}<span>カエル玉</span><b aria-hidden="true">↗</b></a>`;
    pan.after(nav);

    const sky = document.createElement('div');
    sky.className = 'pond-sky';
    pan.before(sky);

    const status = document.createElement('span');
    status.className = 'pond-status';
    status.setAttribute('role', 'status');
    map.append(status);

    // Suppress accidental activation during horizontal swipe/pan; keep Enter/Space working.
    function bindTap(el, onActivate) {
      let origin = null;
      let originScroll = 0;
      let cancelled = false;
      el.onpointerdown = e => {
        origin = [e.clientX, e.clientY];
        originScroll = pan.scrollLeft;
        cancelled = false;
      };
      el.onpointercancel = () => {
        origin = null;
        cancelled = true;
      };
      el.onclick = e => {
        const start = origin;
        const wasCancelled = cancelled;
        origin = null;
        cancelled = false;
        if (e.detail && (wasCancelled || (start && (
          Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10 ||
          Math.abs(pan.scrollLeft - originScroll) > 6
        )))) return;
        e.stopPropagation();
        onActivate(e);
      };
    }

    // Effect buttons live in the same coordinate system as the artwork.
    function point(key, label, x, y, w, h) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pond-point pond-' + key;
      b.setAttribute('aria-label', label);
      Object.assign(b.style, { left: x + '%', top: y + '%', width: w + '%', height: h + '%' });
      print.append(b);
      return b;
    }
    function effect(cls, x, y, ms, html = '') {
      const node = document.createElement('span');
      node.className = 'pond-effect ' + cls;
      node.setAttribute('aria-hidden', 'true');
      node.style.left = x + '%';
      node.style.top = y + '%';
      node.innerHTML = html;
      print.append(node);
      setTimeout(() => node.remove(), ms);
    }
    function ripple(x, y, falling = false) {
      if (print.querySelectorAll('.pond-wave').length >= 5) return;
      effect('pond-wave' + (falling ? ' after-drop' : ''), x, y, falling ? 2050 : 1450, '<i></i><i></i><i></i>');
    }

    const water = [[29.4, 64.4, 6.5, 10], [58.7, 86, 11, 7], [65.5, 54, 4.9, 9], [86.4, 66.4, 6, 7]];
    water.forEach(([x, y, w, h], i) => {
      const b = point('water', '水面にふれる ' + (i + 1), x, y, w, h);
      bindTap(b, e => {
        const r = print.getBoundingClientRect();
        ripple(e.detail ? (e.clientX - r.left) / r.width * 100 : x, e.detail ? (e.clientY - r.top) / r.height * 100 : y);
        status.textContent = '水面にまあるい波紋が広がった。';
      });
    });

    const bubble = point('bubble', '水沫のシャボン玉にふれる', 37.65, 37.95, 4.4, 9);
    const leaf = point('leaf', '梅雨の葉先にふれる', 66.8, 20.4, 4.2, 8);
    bindTap(bubble, () => {
      if (print.querySelector('.pond-orb')) return;
      effect('pond-orb', 37.65, 37.95, 1640, '<i></i><b></b><b></b><b></b><b></b>');
      status.textContent = 'シャボン玉が浮かんで、ぱちん。';
    });
    bindTap(leaf, () => {
      if (print.querySelector('.pond-fall')) return;
      effect('pond-fall', 66.8, 20.4, 840, '<i></i>');
      ripple(64, 47.6, true);
      status.textContent = '葉先からひとしずく。ぽちゃん。';
    });

    let until = 0;
    for (const [key, name] of [['white', '白い花'], ['blue', 'あじさい']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pond-flower pond-' + key;
      btn.setAttribute('aria-label', name + 'にふれる');
      print.append(btn);
      bindTap(btn, () => {
        const white = key === 'white';
        if (!btn.querySelector('.pond-fx')) {
          const pieces = white ? ['❀', '❀', '❀'] : ['●', '●', '●'];
          show(btn, 'pond-petals', pieces.map(x => '<i>' + x + '</i>').join(''), 1650);
        }
        if (performance.now() < until) return;
        found.add(key);
        status.textContent = white ? '白い花びらが、ふわり。' : 'あじさいから、しずくがきらり。';
        if (found.size === 2) {
          found.clear();
          until = performance.now() + 4700;
          show(sky, 'pond-rainbow', rainbow(), 4600);
          show(nav, 'pond-say', 'ねえ、見て。虹だよ。', 4600);
          status.textContent = 'ジウ「ねえ、見て。虹だよ。」';
        }
      });
    }
  };
})();
