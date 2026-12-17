const app = document.getElementById("app"), light = document.getElementById("light");
const { characters: people, works, movies, episode } = catalog;
const ids = Object.keys(people);
const asset = f => images[f] || "https://img.ru-amayadori.com/world_preview/" + f;
const art = (src, alt = "", attrs = "") => '<img draggable="false" src="' + asset(src) + '" alt="' + alt + '"' + attrs + ">";
const paths = {
  leaf: "M3 20Q14 16 19 6M6 17C1 5 16 7 21 3Q21 23 6 17ZM11 14L11 10M11 14L16 15",
  book: "M2 5Q7 3 12 7Q17 3 22 5L22 20Q17 18 12 21Q7 18 2 20ZM12 7V21",
  pic: "M3 4H21V20H3ZM3 16L9 10L14 15L17 12L21 16M15 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0",
  music: "M9 17V5L20 3V15M9 9L20 7M9 17a3.5 2.5 0 1 1 -7 0a3.5 2.5 0 1 1 7 0M20 15a3.5 2.5 0 1 1 -7 0a3.5 2.5 0 1 1 7 0",
  game: "M8 6H16Q21 5 22 17Q22 23 16 16H8Q2 23 2 17Q3 5 8 6ZM6 11H10M8 9V13M15 12h.5M18 10h.5",
  menu: "M4 8H20M4 15H20",
  tag: "M3 3H12L22 13L13 22L3 12ZM7 7a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0"
};
const icon = k => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[k] + '"/></svg>';
const nav = [
  ["stories", "おはなし", "book"],
  ["album", "アルバム", "pic"],
  ["songs", "うたと動画", "music"],
  ["games", "あそびば", "game"]
];
const menus = nav.map(([k, n, i]) => '<a href="#' + k + '">' + icon(i) + n + "</a>").join("");
const ext = ' target="_blank" rel="noopener"';
const jump = "https://jumper.ru-amayadori.com/";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const POS_KEY = "jiu_spring_pos";

let pos = loadPos();
let labels = false;
let items = [];
let isVideo = false;
let view = 0;
let lastFocus = null;
let navigatingFromLight = false;
let onMapResize = null;

function loadPos() {
  try {
    const raw = sessionStorage.getItem(POS_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0 && n <= 1) return n;
    }
  } catch {}
  return 0.5;
}

function savePos() {
  try {
    sessionStorage.setItem(POS_KEY, String(pos));
  } catch {}
}

function stopMedia() {
  const v = light.querySelector("video");
  if (v) {
    try { v.pause(); } catch {}
    v.removeAttribute("src");
    try { v.load(); } catch {}
  }
}

const page = inside =>
  '<div class="bar"><a href="#spring">← 泉にもどる</a><a href="#index">' + icon("book") + " 目次</a></div>" +
  '<div class="page">' + inside + "</div>";

function renderMap() {
  const spots = ids.map(id => {
    const c = people[id], [x, y, w, h] = c.zone;
    return '<a aria-label="' + c.name + 'のページ" class="spot" href="#' + id + '" style="left:' + x + "%;top:" + y + "%;width:" + w + "%;height:" + h + '%"><span>' + c.name + "</span></a>";
  }).join("");

  app.innerHTML =
    '<div id="front">' +
      "<header>" +
        '<a class="brand" href="#index">' + icon("book") + "目次</a>" +
        '<button type="button" class="toggle" aria-pressed="' + labels + '">' + icon("tag") + "名前を" + (labels ? "かくす" : "見る") + "</button>" +
      "</header>" +
      '<div class="map">' +
        '<div class="pan">' +
          '<div class="print ' + (labels ? "labeled" : "") + '">' +
            art("spring.png", "七人が雨の泉を囲む飛び出す絵本", ' width="1672" height="941"') +
            '<div class="title"><h1>雨の泉</h1><p>雨が降ったら、会いにおいで。</p></div>' +
            spots +
            '<a class="skip" aria-label="小さなカエルと第一話をひらく" href="' + episode + '"' + ext + "></a>" +
          "</div>" +
        "</div>" +
        '<div class="panbar">' +
          '<button type="button" aria-label="左の岸へ">←</button>' +
          "<span>左右にめくって、住人にふれてみて</span>" +
          '<button type="button" aria-label="右の岸へ">→</button>' +
        "</div>" +
      "</div>" +
      "<footer>" + menus + "</footer>" +
    "</div>";

  const pan = app.querySelector(".pan");
  const print = app.querySelector(".print");
  const img = print.querySelector("img");
  const btn = app.querySelector(".toggle");
  const arrows = app.querySelectorAll(".panbar button");
  let syncing = false;

  function slide(x, quick) {
    const max = pan.scrollWidth - pan.clientWidth;
    if (max <= 0) return;
    const left = Math.round(x * max);
    if (quick || motion.matches) {
      syncing = true;
      pan.scrollLeft = left;
      requestAnimationFrame(() => { syncing = false; });
    } else {
      pan.scrollTo({ left, behavior: "smooth" });
    }
  }

  function track() {
    if (syncing) return;
    const max = pan.scrollWidth - pan.clientWidth;
    if (max > 0) {
      pos = Math.max(0, Math.min(1, pan.scrollLeft / max));
      savePos();
    }
  }

  slide(pos, true);
  requestAnimationFrame(() => slide(pos, true));
  if (img && !img.complete) img.addEventListener("load", () => slide(pos, true), { once: true });
  pan.addEventListener("scroll", track, { passive: true });

  onMapResize = () => {
    if (document.contains(pan)) slide(pos, true);
  };
  window.addEventListener("resize", onMapResize);

  arrows.forEach((b, i) => {
    b.onclick = () => {
      const target = i
        ? (pos > 0.97 ? 0 : pos < 0.48 ? 0.5 : 1)
        : (pos < 0.03 ? 1 : pos > 0.52 ? 0.5 : 0);
      pos = target;
      savePos();
      slide(target, false);
    };
  });

  btn.onclick = () => {
    labels = !labels;
    print.classList.toggle("labeled", labels);
    btn.setAttribute("aria-pressed", labels);
    btn.innerHTML = icon("tag") + "名前を" + (labels ? "かくす" : "見る");
  };
}

const heading = t => '<div class="head"><h1>' + t + "</h1></div>";
const feature = () =>
  '<a class="feature" href="' + episode + '"' + ext + ">" +
    art("jiu_rain_drop_t.webp") +
    '<div><span class="kicker">触れる絵本　第一話</span><h2>ねえ、見て。</h2><b>お話をひらく　↗</b></div>' +
  "</a>";

function stack(story) {
  return '<div class="stack">' + ids.map(id => {
    const c = people[id];
    return '<a class="chapter" href="#' + id + '">' +
      art(c.art) +
      "<div><small>" + (story ? c.name : c.title) + "</small><strong>" + (story ? c.title : c.name) + "</strong></div>→</a>";
  }).join("") + "</div>";
}

function gridClass(count, video) {
  if (count === 1) return "photos photos-1";
  if (count === 2) return "photos photos-2";
  if (count === 3 || (video && count <= 6)) return "photos photos-3";
  return "photos";
}

function castNames(v) {
  return v.people.map(id => people[id].name).join("・");
}

function renderPhotoGrid(list, offset = 0, video = false) {
  return '<div class="' + gridClass(list.length, video) + '">' + list.map((v, i) => {
    const cast = !video && v.people.length > 1 ? '<span class="cast">' + castNames(v) + "</span>" : "";
    return '<button type="button" data-photo="' + (offset + i) + '">' +
      art(v.thumb) +
      "<small>" + (video ? "▷　" : "") + v.caption + "</small>" +
      cast +
    "</button>";
  }).join("") + "</div>";
}

function photos(list, video = false) {
  items = list;
  isVideo = video;
  return renderPhotoGrid(list, 0, video);
}

function renderFeatured(list) {
  return list.map((v, i) =>
    '<button type="button" class="featured-card" data-photo="' + i + '">' +
      art(v.thumb) +
      '<span class="featured-body">' +
        '<span class="kicker">おすすめの一枚</span>' +
        "<strong>" + v.caption + "</strong>" +
        (v.people.length > 1 ? '<span class="featured-cast">登場：' + castNames(v) + "</span>" : "") +
        '<span class="featured-hint">ひらいて見る →</span>' +
      "</span>" +
    "</button>"
  ).join("");
}

function resident(k) {
  const c = people[k], i = ids.indexOf(k), prev = ids[(i + 6) % 7], next = ids[(i + 1) % 7], jiu = k === "jiu";
  const story = c.paragraphs.map(p => "<p>" + p + "</p>").join("");
  const selected = works.filter(a => a.people.includes(k));
  const isFeatured = a => Array.isArray(a.featuredFor) && a.featuredFor.includes(k);
  const featured = selected.filter(isFeatured);
  const rest = selected.filter(a => !isFeatured(a));

  items = [...featured, ...rest];
  isVideo = false;

  const worksHtml =
    (featured.length ? renderFeatured(featured) : "") +
    (rest.length ? renderPhotoGrid(rest, featured.length, false) : "");

  return (
    '<div class="volume" style="--color:' + c.color + '">' +
      '<div class="portrait">' +
        '<div class="portrait-art">' + art(c.art, c.name + "の立ち絵") + "</div>" +
        '<p class="lead">' + c.lead + "</p>" +
      "</div>" +
      '<div class="note">' +
        '<div class="identity">' +
          '<div class="kicker">泉の住人　0' + (i + 1) + (c.motif === "—" ? "" : "　/　" + c.motif) + "</div>" +
          "<h1>" + c.name + (c.reading ? " <small>" + c.reading + "</small>" : "") + "</h1>" +
        "</div>" +
        '<div class="story">' +
          "<h2>" + c.title + "</h2>" +
          story +
          (jiu
            ? '<a class="line" href="' + episode + '"' + ext + ">" + icon("book") + "第一話をひらく <span>↗</span></a>"
            : '<a class="line" href="#jiu">' + icon("leaf") + "ジウのページへ　→</a>") +
        "</div>" +
      "</div>" +
    "</div>" +
    '<div class="links">' +
      (jiu ? '<a href="#songs">うたと動画　→</a>' : "") +
      '<a href="' + c.game + '"' + ext + ">" + (jiu ? "ジウちゃんのカエル玉" : "かえるジャンパー") + "　↗</a>" +
    "</div>" +
    '<div class="head"><h2>' + c.name + 'の思い出</h2><a class="quiet" href="#album">全員の絵へ →</a></div>' +
    worksHtml +
    '<div class="turn">' +
      '<a href="#' + prev + '">← ' + people[prev].name + "</a>" +
      '<a href="#spring">泉にもどる</a>' +
      '<a href="#' + next + '">' + people[next].name + " →</a>" +
    "</div>"
  );
}

function renderAlbum(initialFilter = "") {
  const filtered = works.filter(a => !initialFilter || a.people.includes(initialFilter));
  return (
    '<div class="head">' +
      "<h1>アルバム</h1>" +
      '<select aria-label="住人で絞り込む" class="select">' +
        '<option value="">みんな</option>' +
        ids.map(id => '<option value="' + id + '"' + (id === initialFilter ? " selected" : "") + ">" + people[id].name + "</option>").join("") +
      "</select>" +
    "</div>" +
    '<div id="grid">' + photos(filtered) + "</div>"
  );
}

function display() {
  stopMedia();
  const v = items[view], url = v.url, single = items.length <= 1;
  light.innerHTML =
    '<div class="row">' +
      "<span>" + (view + 1) + " / " + items.length + "</span>" +
      '<a href="' + url + '"' + ext + ">" + (isVideo ? "動画" : "原画") + "をひらく ↗</a>" +
      '<button type="button" aria-label="閉じる" id="close">閉じる ×</button>' +
    "</div>" +
    (isVideo
      ? '<video controls playsinline preload="none" poster="' + asset(v.thumb) + '" src="' + url + '"></video>'
      : art(v.thumb, v.caption)) +
    '<div class="row">' +
      '<button type="button" class="arrow" aria-label="前の作品"' + (single ? " disabled" : "") + ">←</button>" +
      "<span>" + v.caption + "</span>" +
      '<button type="button" class="arrow" aria-label="次の作品"' + (single ? " disabled" : "") + ">→</button>" +
    "</div>" +
    '<div class="links">' + v.people.map(id => '<a href="#' + id + '">' + people[id].name + "のページ →</a>").join("") + "</div>";

  if (!isVideo) {
    const img = light.querySelector("img"), big = new Image();
    big.onload = () => { if (light.open && light.contains(img)) img.src = url; };
    big.src = url;
  }

  light.querySelector("#close").onclick = () => light.close();
  light.querySelectorAll(".arrow").forEach((a, i) => {
    a.onclick = () => { if (!single) advance(i ? 1 : -1); };
  });
  light.querySelectorAll(".links a").forEach(a => {
    a.onclick = () => { navigatingFromLight = true; light.close(); };
  });
  if (!light.open) light.showModal();
  light.querySelector("#close").focus();
}

function advance(n) {
  if (items.length <= 1) return;
  view = (view + n + items.length) % items.length;
  display();
}

light.onclose = () => {
  stopMedia();
  light.replaceChildren();
  const target = lastFocus;
  lastFocus = null;
  if (!navigatingFromLight && target && document.contains(target)) {
    target.focus();
  }
  navigatingFromLight = false;
};

light.addEventListener("click", e => {
  if (e.target !== light) return;
  const r = light.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
    light.close();
  }
});

light.onkeydown = e => {
  if (items.length > 1 && e.target.tagName !== "VIDEO" && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    advance(e.key === "ArrowLeft" ? -1 : 1);
  }
};

app.onclick = e => {
  const b = e.target.closest("[data-photo]");
  if (b) {
    lastFocus = b;
    view = Number(b.dataset.photo);
    display();
  }
};

function draw() {
  if (onMapResize) {
    window.removeEventListener("resize", onMapResize);
    onMapResize = null;
  }
  if (light.open) {
    navigatingFromLight = true;
    light.close();
  }
  const k = location.hash.slice(1);
  let out = "";

  if (ids.includes(k)) {
    out = resident(k);
  } else if (k === "index" || k === "residents") {
    out = heading("泉の目次") + '<div class="links">' + menus + "</div>" + stack(false);
  } else if (k === "stories") {
    out = heading("おはなし") + feature() + '<div class="head"><h2>七人の小さなお話</h2></div>' + stack(true);
  } else if (k === "songs" || k === "jiu-videos") {
    out = heading("うたと動画") + photos(movies, true);
  } else if (k === "games") {
    out = heading("あそびば") + [
      [people.jiu.game, "jiu_face_frogs_t.webp", "ジウちゃんのカエル玉", "カエル玉を重ねてあそぼう。"],
      [jump, "world_trio_jump_t.webp", "かえるジャンパー", "蓮の葉から、つぎの葉へ。"]
    ].map(([url, file, title, lead]) =>
      '<a class="feature" href="' + url + '"' + ext + ">" +
        art(file) +
        '<div><span class="kicker">' + lead + "</span><h2>" + title + "</h2><b>あそぶ　↗</b></div>" +
      "</a>"
    ).join("");
  } else if (k === "album" || k === "jiu-illust" || k === "jiu-ills") {
    out = renderAlbum(k === "album" ? "" : "jiu");
  }

  if (out) {
    app.innerHTML = page(out);
  } else {
    renderMap();
  }

  const select = app.querySelector("select");
  if (select) {
    select.onchange = () => {
      app.querySelector("#grid").innerHTML = photos(works.filter(a => !select.value || a.people.includes(select.value)));
    };
  }

  document.title = (app.querySelector("h1")?.textContent.trim() || "雨の泉") + " ｜ ジウと仲間たち";
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", draw);
draw();
