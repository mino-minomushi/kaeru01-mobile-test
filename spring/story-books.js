(() => {
  "use strict";

  /* ==========================================================================
     Per-resident rollout / rollback switch (03_AMANE.md, 02_MINAWA.md, 02_FROSH.md, 02_INTEGRATION).
     - amane:  "v12" = v12 canvas chorus edition ("かえると合唱")
               "v5"  = v5.1 portrait/landscape edition ("とん、とん。だあれ？")
               "v4"  = legacy v4 edition ("ふたりだけの合図")
               false = conventional short-story fallback
     - minawa: "v13" = v13 canvas bubble edition ("シャボン玉")
               "v6"  = v6 portrait/landscape edition ("ひとつぶのお花見")
               "v4"  = legacy v4 edition ("しずくのゆくえ")
               false = conventional short-story fallback
     - frosh:  "v14"  = v14 canvas frog-leap edition ("ひとっとび")
               "v7.1" = v7.1 portrait/landscape edition ("わたしが、いちばん？" / アマガエル)
               "v7"   = v7 portrait/landscape edition ("わたしが、いちばん？" / かたつむり)
               "v4"   = legacy v4 edition ("いちばんいい場所")
               false  = conventional short-story fallback
     - tsuyu:  "v15"  = v15 canvas leaf-piano edition ("ぽん、ぽん。")
               "v8"   = v8 portrait/landscape edition ("雨がやんだのは、どこ？")
               "v4"   = legacy v4 edition ("ぽん、ぽん。")
               false  = conventional short-story fallback
     - azuri:  "v16.1" = v16.1 canvas firefly edition ("ほたるび" / 正座版)
               "v16"   = v16 canvas firefly edition ("ほたるび")
               "v9"    = v9 portrait/landscape edition ("地図にかけない星")
               "v4"    = legacy v4 edition ("昨日のあの子")
               false   = conventional short-story fallback
     - riu:    "v17.1" = v17.1 canvas puddle-jump edition ("よーい、どん！")
               "v4"    = legacy v4 edition ("よーい、どん！")
               false   = conventional short-story fallback
     ========================================================================== */
  const STORY_BOOK_ENABLED = {
    amane: "v12",
    minawa: "v13",
    frosh: "v14",
    tsuyu: "v15",
    azuri: "v16.1",
    riu: "v17.1"
  };

  /* Preserved v5 Amane manuscript for instant one-flag rollback (amane: "v5") */
  const AMANE_V5_LEGACY = Object.freeze({
    title: "とん、とん。だあれ？",
    paragraphs: Object.freeze([
      "雨音には、まだ一度も顔を見たことのない友だちがいます。",
      "夕方、いつもの葉っぱを、指の先で、とん、とん。\nすると、どこかで、とん、とん。",
      "きのうは、あじさいの花をひとふさずつ、のぞきました。\nおとといは、日が暮れるまで、石のすきまを。",
      "「きょうこそ、みつける」\n雨音は葉っぱをたたくと、すぐに、ぺたん。\nほっぺをくっつけて、耳をすませました。",
      "とん。\nほっぺに、ひとつ。",
      "とん。\nもう、ひとつ。",
      "「……そこ、くすぐったい」",
      "雨音は、ほっぺをくっつけたまま、\n指の先で、もういちど。"
    ])
  });

  /* Preserved v4 Amane manuscript for instant one-flag rollback (amane: "v4") */
  const AMANE_V4_LEGACY = Object.freeze({
    title: "ふたりだけの合図",
    paragraphs: Object.freeze([
      "昼間は、なんだかいつも眠そうな雨音。\nけれど、日が暮れて最初のカエルが鳴いたとき、いちばん先に顔を上げるのは、この子です。",
      "ジウの膝を、指先でとん、とん。\n目だけで、あじさいのほうをちらり。\nジウも葉っぱの間に光る目をふたつ見つけて、雨音の膝に、とん、とん。"
    ])
  });

  /* Canonical v13 Minawa metadata (keeps content.json untouched for instant v6/false rollback) */
  const MINAWA_V13_DATA = Object.freeze({
    title: "シャボン玉",
    paragraphs: Object.freeze([
      "「ひとつ、あげる。」",
      "泉のほとりで、水沫がシャボン玉の輪を見つめている。",
      "水沫がふうっと吹くと、透明なシャボン玉が輪を離れ、ひとつだけこちらへ近づいてくる。",
      "シャボン玉が目の前ではじけて、水沫がこちらを見てほほえむ。",
      "「……とどいた？」"
    ])
  });

  /* Preserved v4 Minawa manuscript for instant one-flag rollback (minawa: "v4") */
  const MINAWA_V4_LEGACY = Object.freeze({
    title: "しずくのゆくえ",
    paragraphs: Object.freeze([
      "葉っぱの先で、今にも落ちそうな雨のしずく。\n「見て」とジウが指さすと、水沫はその下に、そっと両手を差し出します。\nとなりでジウも、いつのまにか同じ格好。",
      "ぽとん。ふたりの手のすきまを抜けて、泉の中へ。",
      "「あ、まあるくなった」",
      "広がっていく輪っかを、ふたりで見送ります。"
    ])
  });

  /* Canonical v14 Frosh metadata (keeps content.json untouched for instant v7.1/v7/v4/false rollback) */
  const FROSH_V14_DATA = Object.freeze({
    title: "ひとっとび",
    paragraphs: Object.freeze([
      "「ここに、おいで！」",
      "いちごの丘で、フロッシュが葉っぱの上のアマガエルに手を差し出している。",
      "アマガエルが、葉っぱからぴょん！",
      "アマガエルは手を飛び越して、フードのてっぺんにちょこん。フロッシュがこちらを見て笑う。",
      "「……そっち！？」"
    ])
  });

  /* Preserved v4 Frosh manuscript for instant one-flag rollback (frosh: "v4") */
  const FROSH_V4_LEGACY = Object.freeze({
    title: "いちばんいい場所",
    paragraphs: Object.freeze([
      "この葉っぱの上は、フロッシュのお気に入り。\n「やった、わたしが一番乗り！」\n両手を腰に当てて、今日も得意げです。",
      "でも、ジウが来ると、ちょっとだけ端に寄ってくれます。",
      "たまにジウが先に着いて、おんなじように端に寄って待っていると、向こうから「明日は負けないからねーっ！」"
    ])
  });

  /* Preserved v7 Frosh manuscript for instant one-flag rollback (frosh: "v7") */
  const FROSH_V7_LEGACY = Object.freeze({
    title: "わたしが、いちばん？",
    paragraphs: Object.freeze([
      "「きょうこそ、朝日にいちばんのり！」",
      "フロッシュは、まだ星の出ているうちに、丘をのぼりはじめました。\n草をくぐって、石をよじのぼって。\nさいごの坂は、うしろむき。足が、ちょっぴり、くたびれたので。",
      "てっぺんには、だあれもいません。\n両手を腰に、おひさまがのぞくのを待ちました。",
      "山のむこうが、ぽっ、と金色になって。\nフロッシュのおでこは、まだ、ひんやり。",
      "なのに、頭のてっぺんで、ちいさなつのがふたつ、\nもう、朝日に光っているのです。",
      "「えっ。いつから、そこにいたの？」",
      "かたつむりが、ゆっくり、ゆっくり、\nフードの上から、フロッシュの鼻の先まで、おりてきました。",
      "「……あしたは、ここからいっしょにスタートだからね」"
    ])
  });

  /* Canonical v15 Tsuyu metadata (keeps content.json untouched for instant v8/v4/false rollback) */
  const TSUYU_V15_DATA = Object.freeze({
    title: "ぽん、ぽん。",
    paragraphs: Object.freeze([
      "「しっ。きいてて。」",
      "葉の傘の下で、梅雨が水に浮かぶ三枚の葉っぱを見つめ、耳に手をあてている。",
      "三枚の葉っぱに雨が落ちて、ぽん、ぽん。梅雨は目を閉じて聴いている。",
      "梅雨が目を開けて、こちらを見てほほえむ。三枚の葉っぱにふれると、ひとつずつ音が鳴る。",
      "「ね、雨のピアノ。」"
    ])
  });

  /* Preserved v4 Tsuyu manuscript for instant one-flag rollback (tsuyu: "v4") */
  const TSUYU_V4_LEGACY = Object.freeze({
    title: "ぽん、ぽん。",
    paragraphs: Object.freeze([
      "大きな雨粒が、葉っぱをぽん、ぽん。\n梅雨は目を閉じて、その音を聞いています。\nそばにいると、ジウまでのんびりしてしまいます。",
      "雨脚が弱まって、「ぽん」から次の「ぽん」までがずいぶん長くなりました。",
      "待ちきれずにジウが小声で「ぽん」。\n梅雨の肩が、くすくす揺れました。"
    ])
  });

  /* Canonical v16 Azuri metadata (keeps content.json untouched for instant v9/v4/false rollback) */
  const AZURI_V16_DATA = Object.freeze({
    title: "ほたるび",
    paragraphs: Object.freeze([
      "「……おいで。」",
      "夜の泉。アズリが、ほたるにそっと指をさしだしている。",
      "ほたるが、アズリの指先へ。",
      "指先のほたるが、ふわっと光る。アズリと目が合う。",
      "「……ちいさな、お星さま。」"
    ])
  });

  /* Preserved v4 Azuri manuscript for instant one-flag rollback (azuri: "v4") */
  const AZURI_V4_LEGACY = Object.freeze({
    title: "昨日のあの子",
    paragraphs: Object.freeze([
      "よく似たカエルが、葉っぱの上に二匹。\n「この子、昨日もここにいたかしら？」\nアズリが首をかしげると、ジウも一緒に覗きこみます。",
      "背中に小さな点が三つ、三角に並んでいるのが昨日の子。\n「じゃあ、こっちは？」",
      "ふたりで点をつないでみたら、今度は小さなひしゃく星が見つかりました。"
    ])
  });

  /* Canonical v17.1 Riu metadata (keeps content.json untouched for instant v4/false rollback) */
  const RIU_V17_1_DATA = Object.freeze({
    title: "よーい、どん！",
    paragraphs: Object.freeze([
      "「せーのっ！」",
      "リーウが水たまりのふちで、両手を広げている。",
      "リーウが水たまりに向かって、ぴょん！",
      "ぱしゃん！　水たまりの真ん中で、リーウがこっちを見て笑う。",
      "「つぎは、いっしょに！」"
    ])
  });

  /* Canonical beat definitions aligned with v4_spec/source/stories.json */
  const STORY_BEATS = {
    amane: [
      {
        action: "call",
        label: "泉にふれる",
        x: 66,
        y: 48,
        text: "昼間は、なんだかいつも眠そうな雨音。",
        mark: "けろ"
      },
      {
        action: "look",
        label: "あじさいをのぞく",
        x: 84,
        y: 60,
        text: "けれど、日が暮れて最初のカエルが鳴いたとき、いちばん先に顔を上げるのは、この子です。\nジウの膝を、指先でとん、とん。\n目だけで、あじさいのほうをちらり。",
        mark: ""
      },
      {
        action: "tap",
        label: "雨音に合図を返す",
        x: 23.8,
        y: 67.5,
        text: "ジウも葉っぱの間に光る目をふたつ見つけて、",
        mark: ""
      },
      {
        action: "tap",
        label: "もういちど、とん。",
        x: 23.8,
        y: 67.5,
        text: "雨音の膝に、とん、",
        mark: "とん"
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "雨音の膝に、とん、とん。",
        mark: "とん、とん。"
      }
    ],
    minawa: [
      {
        action: "catch",
        label: "しずくの下に手を出す",
        x: 50,
        y: 24,
        text: "葉っぱの先で、今にも落ちそうな雨のしずく。",
        mark: ""
      },
      {
        action: "drop",
        label: "しずくにふれる",
        x: 50,
        y: 34,
        text: "「見て」とジウが指さすと、水沫はその下に、そっと両手を差し出します。\nとなりでジウも、いつのまにか同じ格好。",
        mark: ""
      },
      {
        action: "circle",
        label: "水面をのぞく",
        x: 50,
        y: 79,
        text: "ぽとん。ふたりの手のすきまを抜けて、泉の中へ。",
        mark: "ぽとん"
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "「あ、まあるくなった」\n広がっていく輪っかを、ふたりで見送ります。",
        mark: ""
      }
    ],
    frosh: [
      {
        action: "arrive",
        label: "ジウを呼ぶ",
        x: 78,
        y: 50,
        text: "この葉っぱの上は、フロッシュのお気に入り。\n「やった、わたしが一番乗り！」\n両手を腰に当てて、今日も得意げです。",
        mark: ""
      },
      {
        action: "space",
        label: "あいたところに座る",
        x: 61,
        y: 70,
        text: "でも、ジウが来ると、ちょっとだけ端に寄ってくれます。",
        mark: ""
      },
      {
        action: "tomorrow",
        label: "次の朝をのぞく",
        x: 35,
        y: 16,
        text: "たまにジウが先に着いて、おんなじように端に寄って待っていると、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "向こうから「明日は負けないからねーっ！」",
        mark: ""
      }
    ],
    tsuyu: [
      {
        action: "rain",
        label: "葉っぱの音をきく",
        x: 52,
        y: 25,
        text: "大きな雨粒が、葉っぱをぽん、ぽん。",
        mark: ""
      },
      {
        action: "pause",
        label: "次のひとつぶを待つ",
        x: 52,
        y: 26,
        text: "梅雨は目を閉じて、その音を聞いています。\nそばにいると、ジウまでのんびりしてしまいます。",
        mark: "ぽん、ぽん。"
      },
      {
        action: "voice",
        label: "ジウと一緒に「ぽん」",
        x: 67,
        y: 50,
        text: "雨脚が弱まって、「ぽん」から次の「ぽん」までがずいぶん長くなりました。",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "待ちきれずにジウが小声で「ぽん」。\n梅雨の肩が、くすくす揺れました。",
        mark: "ぽん"
      }
    ],
    azuri: [
      {
        action: "triangle",
        label: "左の子の背中を見る",
        x: 41.5,
        y: 66,
        text: "よく似たカエルが、葉っぱの上に二匹。\n「この子、昨日もここにいたかしら？」\nアズリが首をかしげると、ジウも一緒に覗きこみます。",
        mark: ""
      },
      {
        action: "other",
        label: "もう一匹をのぞく",
        x: 58.5,
        y: 66,
        text: "背中に小さな点が三つ、三角に並んでいるのが昨日の子。\n「じゃあ、こっちは？」",
        mark: ""
      },
      {
        action: "stars",
        label: "星をつなぐ",
        x: 58.5,
        y: 66,
        text: "ふたりで点をつないでみたら、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "今度は小さなひしゃく星が見つかりました。",
        mark: ""
      }
    ],
    riu: [
      {
        action: "ready",
        label: "水たまりを見つける",
        x: 50,
        y: 79,
        text: "雨が降ってきた！　水たまりができた！\nリーウはもう、端っこに立って準備万端。",
        mark: ""
      },
      {
        action: "join",
        label: "リーウと手をつなぐ",
        x: 50,
        y: 52,
        text: "ジウが追いつくころには、次の遊びを見つけています。\n「ねえ、ジウもこっちに来て！」",
        mark: ""
      },
      {
        action: "jump",
        label: "せーの！",
        x: 50,
        y: 78,
        text: "水たまりを跳びこすつもりで走ってきたジウ。\n今度はリーウと手をつないで、",
        mark: ""
      },
      {
        action: "end",
        label: "",
        x: 0,
        y: 0,
        text: "せーので、ど真ん中へ！",
        mark: "ばしゃん！"
      }
    ]
  };

  /* Pixel-aligned patch geometry (% of 1200x800 3:2 canvas) */
  const AMANE_PATCHES = [
    { key: "amane_face_right", file: "stories/amane/amane_face_right.webp", left: 13, top: 28, width: 20, height: 21 },
    { key: "amane_face_smile", file: "stories/amane/amane_face_smile.webp", left: 13, top: 28, width: 20, height: 21 },
    { key: "jiu_face_right",   file: "stories/amane/jiu_face_right.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "jiu_face_happy",   file: "stories/amane/jiu_face_happy.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "jiu_face_smile",   file: "stories/amane/jiu_face_smile.webp",   left: 36, top: 28, width: 20, height: 22 },
    { key: "amane_arm_tap",    file: "stories/amane/amane_arm_tap.webp",    left: 19, top: 53, width: 22, height: 20 },
    { key: "amane_arm_lift",   file: "stories/amane/amane_arm_lift.webp",   left: 19, top: 53, width: 22, height: 20 },
    { key: "jiu_arm_tap",      file: "stories/amane/jiu_arm_tap.webp",      left: 24, top: 47, width: 34, height: 25 },
    { key: "jiu_arm_hover",    file: "stories/amane/jiu_arm_hover.webp",    left: 24, top: 47, width: 34, height: 25 }
  ];

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const SB_MENU_SVG =
    '<svg class="sb-menu-icon" viewBox="0 0 24 14" width="24" height="14" aria-hidden="true" focusable="false">' +
      '<line x1="1" y1="3" x2="23" y2="3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
      '<line x1="1" y1="11" x2="23" y2="11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
    "</svg>";

  function sbTopBarMarkup({ soundAttr = "", soundLabelAttr = "", dark = false } = {}) {
    const cls = dark ? "sb-topbar sb-on-dark" : "sb-topbar";
    const audioOn = !soundAttr && window.__springUI && typeof window.__springUI.isAudioEnabled === "function"
      ? window.__springUI.isAudioEnabled()
      : false;
    const btnAttr = soundAttr ? soundAttr : 'data-sb-audio="true"';
    const lblAttr = soundLabelAttr ? soundLabelAttr : 'data-sb-audio-label="true"';
    return (
      '<header class="' + cls + '">' +
        '<a class="sb-brand" href="#spring">Ama Yadori</a>' +
        '<div class="sb-top-actions">' +
          '<button type="button" class="sb-text-btn sb-audio-btn" ' + btnAttr + ' aria-pressed="' + String(audioOn) + '" aria-label="' + (audioOn ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます") + '">' +
            '<span class="sb-audio-ja">音</span>' +
            '<span class="sb-audio-state" ' + lblAttr + '>' + (audioOn ? "on" : "off") + "</span>" +
          "</button>" +
          '<button type="button" class="sb-icon-btn sb-menu-btn" data-sb-menu="true" aria-expanded="false" aria-controls="spring-toc-dialog" aria-label="目次を開く">' +
            SB_MENU_SVG +
          "</button>" +
        "</div>" +
      "</header>"
    );
  }

  const STORY_ORDER = Object.freeze(["jiu", "amane", "minawa", "frosh", "tsuyu", "azuri", "riu"]);
  const STORY_NAMES = Object.freeze({
    jiu: "ジウ",
    amane: "雨音",
    minawa: "水沫",
    frosh: "フロッシュ",
    tsuyu: "梅雨",
    azuri: "アズリ",
    riu: "リーウ"
  });

  function getNextStory(id) {
    const idx = STORY_ORDER.indexOf(id);
    const nextId = STORY_ORDER[(idx >= 0 ? idx + 1 : 0) % STORY_ORDER.length];
    const name =
      (typeof catalog !== "undefined" && catalog && catalog.characters && catalog.characters[nextId] && catalog.characters[nextId].name) ||
      STORY_NAMES[nextId] ||
      "ジウ";
    return {
      id: nextId,
      name,
      href: "#story/" + nextId,
      ariaLabel: "つぎのお話　" + name
    };
  }

  const SB_BOOK_SVG =
    '<svg class="sb-book-icon" viewBox="0 0 26 20" width="24" height="18" aria-hidden="true" focusable="false">' +
      '<path d="M13 4.2C10.4 2.4 6.2 2 2.4 3.2L1.5 16.2C5.4 15 9.8 15.4 13 17.6M13 4.2C15.6 2.4 19.8 2 23.6 3.2L24.5 16.2C20.6 15 16.2 15.4 13 17.6M13 4.2V17.6" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</svg>";

  const SB_REPLAY_SVG =
    '<svg class="sb-ctrl-icon" viewBox="0 0 18 18" width="13" height="13" aria-hidden="true" focusable="false">' +
      '<path d="M3.5 9a5.5 5.5 0 1 1 1.4 3.7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>' +
      '<path d="M3.5 5.3V9h3.7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</svg>";

  function sbBottomBarMarkup({ id, dark = false, flow = false } = {}) {
    const next = getNextStory(id);
    const cls = "sb-bottombar" + (dark ? " sb-on-dark" : "") + (flow ? " sb-bottombar-flow" : "");
    return (
      '<nav class="' + cls + '" data-sb-bottom="true" data-sb-ended="false" aria-label="お話の操作と目次">' +
        '<div class="sb-bottom-inner">' +
          '<button type="button" class="sb-text-btn sb-toc-btn" data-sb-toc="true" aria-expanded="false" aria-controls="spring-toc-dialog">' +
            SB_BOOK_SVG +
            "<span>目次</span>" +
          "</button>" +
          '<a class="sb-text-btn sb-next-link" data-sb-next="true" href="' + escapeHtml(next.href) + '" aria-label="' + escapeHtml(next.ariaLabel) + '" hidden>' +
            "<span>つぎのお話</span>" +
            '<span class="sb-next-arrow" aria-hidden="true">→</span>' +
          "</a>" +
          '<button type="button" class="sb-text-btn sb-replay-btn" data-sb-replay="true" aria-label="もういちど最初から見る" hidden>' +
            SB_REPLAY_SVG +
            "<span>もういちど</span>" +
          "</button>" +
        "</div>" +
      "</nav>"
    );
  }

  function sbStageViewportSize(stageEl) {
    const w = stageEl.clientWidth;
    if (window.innerWidth / Math.max(window.innerHeight, 1) <= 1.0) {
      const vh = window.innerHeight || stageEl.clientHeight;
      const h = w <= 599 ? Math.max(vh, w * 2) : Math.max(360, vh - 184);
      return { w, h };
    }
    return { w, h: stageEl.clientHeight };
  }

  function bindStoryChrome(root, { onReplay } = {}) {
    if (!root) {
      return {
        bottomBar: null,
        tocBtn: null,
        nextLink: null,
        replayBtn: null,
        setEnded() {},
        setReplayVisible() {},
        destroy() {}
      };
    }
    const bottomBar = root.querySelector('[data-sb-bottom="true"]');
    const stage = bottomBar && !bottomBar.classList.contains("sb-bottombar-flow")
      ? bottomBar.parentElement
      : null;
    if (stage) {
      stage.classList.add("sb-stage");
    }

    const openTocFrom = trigger => {
      if (window.__springUI && typeof window.__springUI.openToc === "function") {
        window.__springUI.openToc(trigger);
      } else {
        location.hash = "#index";
      }
    };

    const menuBtn = root.querySelector('[data-sb-menu="true"]');
    if (menuBtn) {
      menuBtn.onclick = () => openTocFrom(menuBtn);
    }

    const tocBtn = root.querySelector('[data-sb-toc="true"]');
    if (tocBtn) {
      tocBtn.onclick = () => openTocFrom(tocBtn);
    }

    const nextLink = root.querySelector('[data-sb-next="true"]');
    const replayBtn = root.querySelector('[data-sb-replay="true"]');
    if (replayBtn && typeof onReplay === "function") {
      replayBtn.onclick = e => onReplay(e);
    }

    const fallbackAudioBtn = root.querySelector('[data-sb-audio="true"]');
    if (fallbackAudioBtn) {
      const lbl = root.querySelector('[data-sb-audio-label="true"]');
      fallbackAudioBtn.onclick = () => {
        const ui = window.__springUI;
        const next = ui && typeof ui.isAudioEnabled === "function"
          ? !ui.isAudioEnabled()
          : fallbackAudioBtn.getAttribute("aria-pressed") !== "true";
        if (ui && typeof ui.setAudioEnabled === "function") ui.setAudioEnabled(next);
        fallbackAudioBtn.setAttribute("aria-pressed", String(next));
        fallbackAudioBtn.setAttribute(
          "aria-label",
          next ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます"
        );
        if (lbl) lbl.textContent = next ? "on" : "off";
      };
    }

    function setEnded(ended) {
      const isEnd = Boolean(ended);
      if (bottomBar) bottomBar.dataset.sbEnded = isEnd ? "true" : "false";
      if (nextLink) nextLink.hidden = !isEnd;
      if (replayBtn) replayBtn.hidden = !isEnd;
    }

    function setReplayVisible(visible) {
      if (replayBtn) replayBtn.hidden = !visible;
    }

    return {
      bottomBar,
      tocBtn,
      nextLink,
      replayBtn,
      setEnded,
      setReplayVisible,
      destroy() {
        if (menuBtn) menuBtn.onclick = null;
        if (tocBtn) tocBtn.onclick = null;
        if (replayBtn) replayBtn.onclick = null;
        if (fallbackAudioBtn) fallbackAudioBtn.onclick = null;
      }
    };
  }

  function assetUrl(rel, resolver) {
    if (typeof resolver === "function") return resolver(rel);
    if (typeof images !== "undefined" && images && images[rel]) return images[rel];
    return "assets/" + rel;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function preloadOne(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(url);
      img.onerror = () => reject(new Error("Image load failed: " + url));
      img.src = url;
    });
  }

  function getMode(id) {
    const v = STORY_BOOK_ENABLED[id];
    if (!v) return false;
    if (id === "amane" && v === "v12") return "v12";
    if (id === "amane" && v === "v5") return "v5";
    if (id === "minawa" && v === "v13") return "v13";
    if (id === "minawa" && v === "v6") return "v6";
    if (id === "frosh" && v === "v14") return "v14";
    if (id === "frosh" && v === "v7.1") return "v7.1";
    if (id === "frosh" && v === "v7") return "v7";
    if (id === "tsuyu" && v === "v15") return "v15";
    if (id === "tsuyu" && v === "v8") return "v8";
    if (id === "azuri" && v === "v16.1") return "v16.1";
    if (id === "azuri" && v === "v16") return "v16";
    if (id === "azuri" && v === "v9") return "v9";
    if (id === "riu" && v === "v17.1") return "v17.1";
    return STORY_BEATS[id] ? "v4" : false;
  }

  function isEnabled(id) {
    return Boolean(getMode(id));
  }

  function getStoryData(id, person) {
    if (!person) return person;
    if (id === "amane" && STORY_BOOK_ENABLED.amane === "v5") {
      return Object.assign({}, person, {
        title: AMANE_V5_LEGACY.title,
        paragraphs: AMANE_V5_LEGACY.paragraphs
      });
    }
    if (id === "amane" && STORY_BOOK_ENABLED.amane === "v4") {
      return Object.assign({}, person, {
        title: AMANE_V4_LEGACY.title,
        paragraphs: AMANE_V4_LEGACY.paragraphs
      });
    }
    if (id === "minawa" && STORY_BOOK_ENABLED.minawa === "v13") {
      return Object.assign({}, person, {
        title: MINAWA_V13_DATA.title,
        paragraphs: MINAWA_V13_DATA.paragraphs
      });
    }
    if (id === "minawa" && STORY_BOOK_ENABLED.minawa === "v4") {
      return Object.assign({}, person, {
        title: MINAWA_V4_LEGACY.title,
        paragraphs: MINAWA_V4_LEGACY.paragraphs
      });
    }
    if (id === "frosh" && STORY_BOOK_ENABLED.frosh === "v14") {
      return Object.assign({}, person, {
        title: FROSH_V14_DATA.title,
        paragraphs: FROSH_V14_DATA.paragraphs
      });
    }
    if (id === "frosh" && STORY_BOOK_ENABLED.frosh === "v7") {
      return Object.assign({}, person, {
        title: FROSH_V7_LEGACY.title,
        paragraphs: FROSH_V7_LEGACY.paragraphs
      });
    }
    if (id === "frosh" && STORY_BOOK_ENABLED.frosh === "v4") {
      return Object.assign({}, person, {
        title: FROSH_V4_LEGACY.title,
        paragraphs: FROSH_V4_LEGACY.paragraphs
      });
    }
    if (id === "tsuyu" && STORY_BOOK_ENABLED.tsuyu === "v15") {
      return Object.assign({}, person, {
        title: TSUYU_V15_DATA.title,
        paragraphs: TSUYU_V15_DATA.paragraphs
      });
    }
    if (id === "tsuyu" && (STORY_BOOK_ENABLED.tsuyu === "v4" || STORY_BOOK_ENABLED.tsuyu === true)) {
      return Object.assign({}, person, {
        title: TSUYU_V4_LEGACY.title,
        paragraphs: TSUYU_V4_LEGACY.paragraphs
      });
    }
    if (id === "azuri" && (STORY_BOOK_ENABLED.azuri === "v16.1" || STORY_BOOK_ENABLED.azuri === "v16")) {
      return Object.assign({}, person, {
        title: AZURI_V16_DATA.title,
        paragraphs: AZURI_V16_DATA.paragraphs
      });
    }
    if (id === "azuri" && (STORY_BOOK_ENABLED.azuri === "v4" || STORY_BOOK_ENABLED.azuri === true)) {
      return Object.assign({}, person, {
        title: AZURI_V4_LEGACY.title,
        paragraphs: AZURI_V4_LEGACY.paragraphs
      });
    }
    if (id === "riu" && STORY_BOOK_ENABLED.riu === "v17.1") {
      return Object.assign({}, person, {
        title: RIU_V17_1_DATA.title,
        paragraphs: RIU_V17_1_DATA.paragraphs
      });
    }
    return person;
  }

  /* Bind tap/click cleanly without touchend+click double firing or scroll misfires */
  function bindSafeTap(el, onActivate) {
    let origin = null;
    let originScrollY = 0;
    let cancelled = false;

    const onPointerDown = e => {
      origin = [e.clientX, e.clientY];
      originScrollY = window.scrollY;
      cancelled = false;
    };
    const onPointerCancel = () => {
      origin = null;
      cancelled = true;
    };
    const onClick = e => {
      const start = origin;
      const wasCancelled = cancelled;
      origin = null;
      cancelled = false;
      if (e.detail && (
        wasCancelled ||
        (start && (
          Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10 ||
          Math.abs(window.scrollY - originScrollY) > 6
        ))
      )) {
        return;
      }
      onActivate(e);
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointercancel", onPointerCancel);
    el.addEventListener("click", onClick);

    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointercancel", onPointerCancel);
      el.removeEventListener("click", onClick);
    };
  }

  /* Run a Web Animation or settle immediately if reduced motion / unsupported */
  function runAnim(el, keyframes, options, tracker) {
    if (!el || reducedMotion.matches || typeof el.animate !== "function") {
      return Promise.resolve();
    }
    const anim = el.animate(keyframes, options);
    tracker.add(anim);
    return anim.finished.then(
      () => { tracker.delete(anim); },
      () => { tracker.delete(anim); }
    );
  }

  /* Build Amane stage markup and controller */
  function createAmaneController({ stageEl, artEl, fxEl, marksEl, resolveAsset, onNotify }) {
    const baseSrc = resolveAsset("stories/amane/base.webp");
    const fgLeafSrc = resolveAsset("stories/amane/fg_leaf.webp");

    artEl.innerHTML =
      '<img class="pb-base" src="' + baseSrc + '" alt="夕暮れの雨の泉。葉っぱの上で雨音とジウが並んで座っているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      AMANE_PATCHES.map(p =>
        '<img class="pb-patch pb-instant" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("") +
      '<div class="pb-frog-eyes" data-role="frog-eyes" aria-hidden="true">' +
        '<svg viewBox="0 0 72 24" aria-hidden="true">' +
          '<g transform="translate(17 12)">' +
            '<circle r="8.2" fill="#f3d86b" opacity="0.96"/>' +
            '<ellipse rx="4.4" ry="6.2" fill="#1d2d22"/>' +
            '<circle cx="-2.1" cy="-2.8" r="2.2" fill="#ffffff"/>' +
            '<circle cx="2.2" cy="2.1" r="0.9" fill="#fff4c4"/>' +
            '<rect class="pb-frog-lid" x="-9" y="-9" width="18" height="18" rx="4" fill="#2c3a2c"/>' +
          "</g>" +
          '<g transform="translate(55 12)">' +
            '<circle r="8.2" fill="#f3d86b" opacity="0.96"/>' +
            '<ellipse rx="4.4" ry="6.2" fill="#1d2d22"/>' +
            '<circle cx="-2.1" cy="-2.8" r="2.2" fill="#ffffff"/>' +
            '<circle cx="2.2" cy="2.1" r="0.9" fill="#fff4c4"/>' +
            '<rect class="pb-frog-lid" x="-9" y="-9" width="18" height="18" rx="4" fill="#2c3a2c"/>' +
          "</g>" +
        "</svg>" +
      "</div>" +
      '<img class="pb-leaf-fg" data-role="fg-leaf" src="' + fgLeafSrc + '" alt="" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<div class="pb-shimmer pb-water-glint" data-role="water-glint"><i></i><i></i></div>' +
      '<div class="pb-ripple-fx" data-role="water-ripple"><i></i><i></i></div>' +
      '<div class="pb-shimmer pb-knee-hint" data-role="knee-hint"><i></i></div>';

    const eggBtn = document.createElement("button");
    eggBtn.type = "button";
    eggBtn.className = "pb-egg";
    eggBtn.hidden = true;
    eggBtn.setAttribute("aria-label", "葉陰のカエルをのぞく");
    stageEl.appendChild(eggBtn);

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => {
      patchEls[el.dataset.patch] = el;
    });
    const frogEyesEl = artEl.querySelector('[data-role="frog-eyes"]');
    const frogLids = Array.from(artEl.querySelectorAll(".pb-frog-lid"));
    const waterGlintEl = fxEl.querySelector('[data-role="water-glint"]');
    const waterRippleEl = fxEl.querySelector('[data-role="water-ripple"]');
    const kneeHintEl = fxEl.querySelector('[data-role="knee-hint"]');

    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;
    let tap1InFlight = false;
    let queuedSecondTap = false;
    let eggBlinking = false;

    function clearTimersAndAnims() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
      tap1InFlight = false;
      queuedSecondTap = false;
      eggBlinking = false;
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => {
        activeTimers.delete(id);
        fn();
      }, ms);
      activeTimers.add(id);
      return id;
    }

    function setPatches(onList) {
      const set = new Set(onList);
      Object.keys(patchEls).forEach(k => {
        patchEls[k].classList.toggle("is-on", set.has(k));
      });
    }

    function wordHtml(x, y, text, cls) {
      return '<span class="pb-mark ' + cls + '" style="left:' + x + '%;top:' + y + '%">' + escapeHtml(text) + "</span>";
    }

    function blinkFrogTwice() {
      if (eggBlinking) return;
      eggBlinking = true;
      onNotify("葉陰の小さな目が、ぱちぱちと二度まばたきした。");
      if (reducedMotion.matches) {
        eggBlinking = false;
        return;
      }
      const runs = frogLids.map(lid =>
        runAnim(lid, [
          { transform: "scaleY(0)", offset: 0 },
          { transform: "scaleY(1)", offset: 0.14 },
          { transform: "scaleY(0)", offset: 0.28 },
          { transform: "scaleY(0)", offset: 0.56 },
          { transform: "scaleY(1)", offset: 0.72 },
          { transform: "scaleY(0)", offset: 0.88 },
          { transform: "scaleY(0)", offset: 1 }
        ], { duration: 760, easing: "ease-in-out" }, activeAnims)
      );
      Promise.all(runs).then(() => { eggBlinking = false; });
    }

    const unbindEgg = bindSafeTap(eggBtn, () => {
      blinkFrogTwice();
    });

    function enterBeat(beatIdx, { onComplete, onTriggerSecondTap }) {
      clearTimersAndAnims();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.leafOpen = beatIdx >= 2 ? "true" : "false";
      frogEyesEl.classList.toggle("is-on", beatIdx >= 2);
      eggBtn.hidden = beatIdx !== 4;

      waterGlintEl.classList.toggle("is-on", beatIdx === 0);
      kneeHintEl.classList.toggle("is-on", beatIdx === 2 || beatIdx === 3);
      waterRippleEl.classList.remove("is-playing");

      if (beatIdx === 0) {
        // Opening: sleepy Amane, calm Jiu, both hands resting cleanly
        setPatches([]);
        marksEl.innerHTML = wordHtml(68, 41, "けろ", "pb-mark-soft");
        return;
      }

      if (beatIdx === 1) {
        // Water ripple -> Amane raises eyes -> tap 1 -> wrist lift (~0.55s) -> tap 2 + gaze right
        marksEl.innerHTML =
          wordHtml(38, 61, "とん", "pb-mark-echo") +
          wordHtml(42.5, 57, "とん", "pb-mark-echo pb-mark-second");

        if (reducedMotion.matches) {
          setPatches(["amane_face_right", "amane_arm_tap", "jiu_face_right"]);
          return;
        }

        // Trigger twilight water ripple
        void waterRippleEl.offsetWidth;
        waterRippleEl.classList.add("is-playing");

        // Step 1a: Amane wakes up + lifts wrist slightly (0ms)
        setPatches(["amane_face_right", "amane_arm_lift"]);
        // Step 1b: First tap on Jiu's knee (140ms)
        later(140, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_tap"]);
        });
        // Step 1c: Lift wrist back up between taps (390ms)
        later(390, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_lift", "jiu_face_right"]);
        });
        // Step 1d: Second tap (~0.55s after first tap = 690ms), both glancing right
        later(690, () => {
          if (mySeq !== seqId) return;
          setPatches(["amane_face_right", "amane_arm_tap", "jiu_face_right"]);
        });
        return;
      }

      if (beatIdx === 2) {
        // Hydrangea leaf tilts open, frog eyes appear, Amane withdraws hand back to rest (no hand overlap!)
        setPatches(["amane_face_right", "jiu_face_happy"]);
        marksEl.innerHTML = "";
        return;
      }

      if (beatIdx === 3) {
        // First reply tap by reader: Jiu taps Amane's knee ONCE, then lifts to wait patiently!
        // Never auto-advances; if a second tap arrives while tap1 is animating, buffer it ONCE.
        marksEl.innerHTML = wordHtml(25.5, 70.5, "とん", "pb-mark-soft");
        if (reducedMotion.matches) {
          setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);
          return;
        }

        tap1InFlight = true;
        queuedSecondTap = false;
        setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);

        // Animate crisp contact pulse via Web Animations API so timing is driven by animation .finished
        runAnim(patchEls.jiu_arm_tap, [
          { transform: "translateY(-1.6%)", offset: 0 },
          { transform: "translateY(0.4%)", offset: 0.42 },
          { transform: "translateY(0%)", offset: 1 }
        ], { duration: 360, easing: "ease-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          tap1InFlight = false;
          if (queuedSecondTap) {
            queuedSecondTap = false;
            onTriggerSecondTap();
          } else {
            // Lift Jiu's fingertip slightly above Amane's knee and wait patiently for reader's 2nd tap
            setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_hover"]);
          }
        });
        return;
      }

      if (beatIdx === 4) {
        // Second reply tap -> Jiu taps Amane's knee, withdraws hand cleanly, Amane smiles with just her eyes!
        marksEl.innerHTML = wordHtml(25, 70.5, "とん、とん。", "pb-mark-soft");

        if (reducedMotion.matches) {
          setPatches(["amane_face_smile", "jiu_face_smile"]);
          onComplete();
          return;
        }

        // First: Jiu touches Amane's knee for the 2nd "とん。"
        setPatches(["amane_face_right", "jiu_face_happy", "jiu_arm_tap"]);
        runAnim(patchEls.jiu_arm_tap, [
          { transform: "translateY(-1.8%)", offset: 0 },
          { transform: "translateY(0.4%)", offset: 0.36 },
          { transform: "translateY(0%)", offset: 0.78 },
          { transform: "translateY(-1.2%)", offset: 1 }
        ], { duration: 420, easing: "ease-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          // Withdraw Jiu's hand cleanly back to clasped rest & reveal Amane's warm smiling eyes
          setPatches(["amane_face_smile", "jiu_face_smile"]);
          return runAnim(patchEls.amane_face_smile, [
            { opacity: 0.25 },
            { opacity: 1 }
          ], { duration: 320, easing: "ease-out" }, activeAnims);
        }).then(() => {
          if (mySeq !== seqId) return;
          // Final animation truly finished -> confirm story completion ONCE!
          onComplete();
        });
      }
    }

    return {
      baseAsset: "stories/amane/base.webp",
      preloadRest: () => {
        AMANE_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
        preloadOne(resolveAsset("stories/amane/fg_leaf.webp")).catch(() => {});
      },
      enterBeat,
      tryQueueDuringTap1() {
        if (tap1InFlight) {
          queuedSecondTap = true;
          return true;
        }
        return false;
      },
      destroy() {
        clearTimersAndAnims();
        unbindEgg();
      }
    };
  }

  /* ==========================================================================
     02. Minawa "しずくのゆくえ"
     ========================================================================== */
  const MINAWA_PATCHES = [
    { key: "minawa_hands",   file: "stories/minawa/minawa_hands.webp",   left: 14, top: 46, width: 28, height: 30 },
    { key: "jiu_hands",      file: "stories/minawa/jiu_hands.webp",      left: 58, top: 36, width: 32, height: 40 },
    { key: "lookdown_left",  file: "stories/minawa/lookdown_left.webp",  left: 15, top: 30, width: 21, height: 22 },
    { key: "lookdown_right", file: "stories/minawa/lookdown_right.webp", left: 64, top: 30, width: 21, height: 22 }
  ];

  function createMinawaController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/minawa/base.webp") + '" alt="朝の逆光の泉。垂れた葉先の下で水沫とジウが向かい合うしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      MINAWA_PATCHES.map(p =>
        '<img class="pb-patch" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("");

    fxEl.innerHTML =
      '<div class="pb-shimmer pb-drop-cue" data-role="drop-cue"><i></i></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        "<defs>" +
          '<radialGradient id="pb-minawa-drop" cx="38%" cy="32%" r="68%">' +
            '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>' +
            '<stop offset="48%" stop-color="#c4e6ec" stop-opacity="0.72"/>' +
            '<stop offset="86%" stop-color="#f7e2b6" stop-opacity="0.82"/>' +
            '<stop offset="100%" stop-color="#7fa49f" stop-opacity="0.58"/>' +
          "</radialGradient>" +
        "</defs>" +
        '<g data-role="drop-group" transform="translate(600 182)">' +
          '<path d="M0 -8 C4 2 18 22 18 36 C18 47 10 55 0 55 C-10 55 -18 47 -18 36 C-18 22 -4 2 0 -8 Z" fill="url(#pb-minawa-drop)" stroke="#62857f" stroke-width="1.4"/>' +
          '<ellipse cx="-5" cy="30" rx="4.2" ry="8.5" transform="rotate(-14 -5 30)" fill="#ffffff" opacity="0.86"/>' +
          '<circle cx="4" cy="43" r="2.2" fill="#fffdf2" opacity="0.76"/>' +
        "</g>" +
        '<g data-role="ripples-small" opacity="0">' +
          '<ellipse cx="600" cy="634" rx="46" ry="12" fill="none" stroke="#fffef4" stroke-width="2.6" opacity="0.9"/>' +
          '<ellipse cx="600" cy="634" rx="88" ry="22" fill="none" stroke="#fffef4" stroke-width="2" opacity="0.68"/>' +
        "</g>" +
        '<g data-role="ripples-wide" opacity="0">' +
          '<ellipse cx="600" cy="634" rx="92" ry="22" fill="none" stroke="#fffef6" stroke-width="2.4" opacity="0.82"/>' +
          '<ellipse cx="600" cy="634" rx="168" ry="38" fill="none" stroke="#fffef6" stroke-width="2.1" opacity="0.72"/>' +
          '<ellipse cx="600" cy="634" rx="258" ry="56" fill="none" stroke="#fffef6" stroke-width="1.8" opacity="0.58"/>' +
          '<ellipse cx="600" cy="634" rx="350" ry="74" fill="none" stroke="#fffef6" stroke-width="1.4" opacity="0.42"/>' +
        "</g>" +
      "</svg>";

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => { patchEls[el.dataset.patch] = el; });
    const dropGroup = fxEl.querySelector('[data-role="drop-group"]');
    const dropCue = fxEl.querySelector('[data-role="drop-cue"]');
    const ripplesSmall = fxEl.querySelector('[data-role="ripples-small"]');
    const ripplesWide = fxEl.querySelector('[data-role="ripples-wide"]');

    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => { activeTimers.delete(id); fn(); }, ms);
      activeTimers.add(id);
    }

    function setPatches(list) {
      const set = new Set(list);
      Object.keys(patchEls).forEach(k => patchEls[k].classList.toggle("is-on", set.has(k)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      dropCue.classList.toggle("is-on", beatIdx === 0 || beatIdx === 1);
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        setPatches([]);
        dropGroup.setAttribute("opacity", "1");
        dropGroup.style.transform = "";
        dropGroup.setAttribute("transform", "translate(600 180) scale(0.92)");
        ripplesSmall.setAttribute("opacity", "0");
        ripplesWide.setAttribute("opacity", "0");
        return;
      }

      if (beatIdx === 1) {
        // Minawa extends both hands first, Jiu mirrors half a beat (~280ms) later
        dropGroup.setAttribute("opacity", "1");
        dropGroup.setAttribute("transform", "translate(600 182) scale(1.06 1.14)");
        ripplesSmall.setAttribute("opacity", "0");
        ripplesWide.setAttribute("opacity", "0");
        if (reducedMotion.matches) {
          setPatches(["minawa_hands", "jiu_hands"]);
          return;
        }
        setPatches(["minawa_hands"]);
        later(280, () => {
          if (mySeq !== seqId) return;
          setPatches(["minawa_hands", "jiu_hands"]);
        });
        return;
      }

      if (beatIdx === 2) {
        // Droplet stretches and slips straight down x=600 through the gap between their hands into the water!
        marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:50%;top:72%">ぽとん</span>';
        ripplesWide.setAttribute("opacity", "0");
        if (reducedMotion.matches) {
          setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
          dropGroup.setAttribute("opacity", "0");
          ripplesSmall.setAttribute("opacity", "1");
          return;
        }
        setPatches(["minawa_hands", "jiu_hands"]);
        dropGroup.setAttribute("opacity", "1");
        runAnim(dropGroup, [
          { transform: "translate(600px, 182px) scale(0.95, 1.32)", opacity: 1, offset: 0 },
          { transform: "translate(600px, 240px) scale(0.86, 1.4)", opacity: 1, offset: 0.28 },
          { transform: "translate(600px, 608px) scale(0.84, 1.25)", opacity: 1, offset: 0.88 },
          { transform: "translate(600px, 634px) scale(1.15, 0.45)", opacity: 0, offset: 1 }
        ], { duration: 640, easing: "cubic-bezier(0.42, 0, 0.86, 0.65)", fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          dropGroup.setAttribute("opacity", "0");
          ripplesSmall.setAttribute("opacity", "1");
          setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
          runAnim(ripplesSmall, [
            { transform: "translate(600px, 634px) scale(0.35) translate(-600px, -634px)", opacity: 0.2 },
            { transform: "translate(600px, 634px) scale(1) translate(-600px, -634px)", opacity: 1 }
          ], { duration: 480, easing: "ease-out" }, activeAnims);
        });
        return;
      }

      if (beatIdx === 3) {
        // Ripples expand wider than their hands, rippling reflections softly, leaving calm rings at rest
        setPatches(["minawa_hands", "jiu_hands", "lookdown_left", "lookdown_right"]);
        dropGroup.setAttribute("opacity", "0");
        ripplesSmall.setAttribute("opacity", "0.35");
        ripplesWide.setAttribute("opacity", "1");
        if (reducedMotion.matches) {
          onComplete();
          return;
        }
        runAnim(ripplesWide, [
          { transform: "translate(600px, 634px) scale(0.38) translate(-600px, -634px)", opacity: 0.15, offset: 0 },
          { transform: "translate(600px, 634px) scale(1.02) translate(-600px, -634px)", opacity: 0.96, offset: 0.72 },
          { transform: "translate(600px, 634px) scale(1.08) translate(-600px, -634px)", opacity: 0.82, offset: 1 }
        ], { duration: 920, easing: "cubic-bezier(0.18, 0.68, 0.34, 1)", fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        MINAWA_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     03. Frosh "いちばんいい場所"
     ========================================================================== */
  function createFroshController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/frosh/s0.webp") + '" alt="朝の泉。大きな蓮の葉の中央でフロッシュが両手を腰に当てて胸を張っているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-full-layer" data-scene="1" src="' + resolveAsset("stories/frosh/s1.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="2" src="' + resolveAsset("stories/frosh/s2.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="3" src="' + resolveAsset("stories/frosh/s3.webp") + '" alt="" decoding="async" draggable="false">' +
      '<div class="pb-turn-sheet" data-role="turn-sheet" aria-hidden="true"></div>';

    fxEl.innerHTML =
      '<div class="pb-soft-glow" data-role="cue" style="left:78%;top:50%"><i></i></div>';

    const scenes = {
      1: artEl.querySelector('[data-scene="1"]'),
      2: artEl.querySelector('[data-scene="2"]'),
      3: artEl.querySelector('[data-scene="3"]')
    };
    const turnSheet = artEl.querySelector('[data-role="turn-sheet"]');
    const cue = fxEl.querySelector('[data-role="cue"]');
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function showScene(idx) {
      Object.keys(scenes).forEach(k => scenes[k].classList.toggle("is-on", Number(k) === idx));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        showScene(0);
        cue.style.left = "78%"; cue.style.top = "50%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 1) {
        showScene(1);
        cue.style.left = "61%"; cue.style.top = "70%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 2) {
        showScene(2);
        cue.style.left = "35%"; cue.style.top = "16%";
        cue.classList.add("is-on");
        if (!reducedMotion.matches) {
          // Gentle dip as Jiu sits down on the shared lilypad
          runAnim(scenes[2], [
            { transform: "translateY(0%)" },
            { transform: "translateY(0.9%)" },
            { transform: "translateY(0%)" }
          ], { duration: 420, easing: "ease-out" }, activeAnims);
        }
        return;
      }

      if (beatIdx === 3) {
        cue.classList.remove("is-on");
        if (reducedMotion.matches) {
          showScene(3);
          onComplete();
          return;
        }
        // Page-turn wipe to next morning on the exact same V-notched lilypad!
        runAnim(turnSheet, [
          { opacity: 0.0, transform: "translateX(100%) skewX(-4deg)", offset: 0 },
          { opacity: 0.92, transform: "translateX(0%) skewX(-2deg)", offset: 0.48 },
          { opacity: 0.0, transform: "translateX(-100%) skewX(0deg)", offset: 1 }
        ], { duration: 640, easing: "cubic-bezier(0.32, 0.08, 0.24, 1)" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          showScene(3);
          onComplete();
        });
        // Switch underlying picture cleanly halfway through the page turn
        runAnim(scenes[3], [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: 0.45 },
          { opacity: 1, offset: 0.56 },
          { opacity: 1, offset: 1 }
        ], { duration: 640, fill: "forwards" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          showScene(3);
        });
      }
    }

    return {
      preloadRest() {
        ["stories/frosh/s1.webp", "stories/frosh/s2.webp", "stories/frosh/s3.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     04. Tsuyu "ぽん、ぽん。"
     ========================================================================== */
  const TSUYU_PATCHES = [
    { key: "tsuyu_giggle", file: "stories/tsuyu/tsuyu_giggle.webp", left: 18, top: 25, width: 34, height: 55 },
    { key: "jiu_whisper",  file: "stories/tsuyu/jiu_whisper.webp",  left: 54, top: 34, width: 28, height: 30 }
  ];

  function createTsuyuController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/tsuyu/base.webp") + '" alt="大きな葉っぱの下で雨宿りする梅雨とジウ。梅雨は目を閉じて雨音を聞いているしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      TSUYU_PATCHES.map(p =>
        '<img class="pb-patch" data-patch="' + p.key + '" src="' + resolveAsset(p.file) + '" alt="" style="left:' + p.left + '%;top:' + p.top + '%;width:' + p.width + '%;height:' + p.height + '%" decoding="async" draggable="false">'
      ).join("");

    fxEl.innerHTML =
      '<div class="pb-rain-sheen" aria-hidden="true"></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        '<g data-role="hit1" opacity="0">' +
          '<ellipse cx="620" cy="166" rx="44" ry="14" fill="none" stroke="#fffef2" stroke-width="2.5"/>' +
          '<ellipse cx="620" cy="166" rx="20" ry="7" fill="#fffdf2" opacity="0.5"/>' +
        "</g>" +
        '<g data-role="hit2" opacity="0">' +
          '<ellipse cx="520" cy="144" rx="40" ry="13" fill="none" stroke="#fffef2" stroke-width="2.3"/>' +
          '<ellipse cx="520" cy="144" rx="18" ry="6" fill="#fffdf2" opacity="0.45"/>' +
        "</g>" +
        '<g data-role="still-drop" opacity="0" transform="translate(642 232)">' +
          '<path d="M0 -6 C3 2 10 14 10 22 C10 29 5.5 34 0 34 C-5.5 34 -10 29 -10 22 C-10 14 -3 2 0 -6 Z" fill="#dff6fa" stroke="#5d8582" stroke-width="1.3" opacity="0.92"/>' +
          '<ellipse cx="-3" cy="19" rx="2.4" ry="4.8" fill="#ffffff" opacity="0.9"/>' +
        "</g>" +
      "</svg>";

    const patchEls = {};
    artEl.querySelectorAll("[data-patch]").forEach(el => { patchEls[el.dataset.patch] = el; });
    const hit1 = fxEl.querySelector('[data-role="hit1"]');
    const hit2 = fxEl.querySelector('[data-role="hit2"]');
    const stillDrop = fxEl.querySelector('[data-role="still-drop"]');
    const activeAnims = new Set();
    const activeTimers = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function later(ms, fn) {
      const id = window.setTimeout(() => { activeTimers.delete(id); fn(); }, ms);
      activeTimers.add(id);
    }

    function setPatches(list) {
      const set = new Set(list);
      Object.keys(patchEls).forEach(k => patchEls[k].classList.toggle("is-on", set.has(k)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.rain = beatIdx >= 2 ? "quiet" : "steady";
      hit1.setAttribute("opacity", "0");
      hit2.setAttribute("opacity", "0");
      stillDrop.setAttribute("opacity", beatIdx >= 2 ? "1" : "0");
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        setPatches([]);
        return;
      }

      if (beatIdx === 1) {
        // Two raindrops hit overhead leaf ~0.65s apart with tiny "ぽん" right at the leaf flex spots
        setPatches([]);
        if (reducedMotion.matches) {
          hit1.setAttribute("opacity", "0.85");
          hit2.setAttribute("opacity", "0.75");
          marksEl.innerHTML =
            '<span class="pb-mark" style="left:52%;top:21%">ぽん、</span>' +
            '<span class="pb-mark" style="left:44%;top:17%">ぽん。</span>';
          return;
        }
        marksEl.innerHTML =
          '<span class="pb-mark pb-mark-echo" style="left:52%;top:21%">ぽん</span>' +
          '<span class="pb-mark pb-mark-echo" style="left:44%;top:17%;animation-delay:.65s">ぽん</span>';
        runAnim(hit1, [
          { opacity: 0, transform: "translate(620px, 166px) scale(0.4) translate(-620px, -166px)" },
          { opacity: 0.95, transform: "translate(620px, 166px) scale(1) translate(-620px, -166px)", offset: 0.3 },
          { opacity: 0, transform: "translate(620px, 166px) scale(1.35) translate(-620px, -166px)" }
        ], { duration: 540, easing: "ease-out" }, activeAnims);
        later(650, () => {
          if (mySeq !== seqId) return;
          runAnim(hit2, [
            { opacity: 0, transform: "translate(520px, 144px) scale(0.4) translate(-520px, -144px)" },
            { opacity: 0.92, transform: "translate(520px, 144px) scale(1) translate(-520px, -144px)", offset: 0.3 },
            { opacity: 0, transform: "translate(520px, 144px) scale(1.35) translate(-520px, -144px)" }
          ], { duration: 540, easing: "ease-out" }, activeAnims);
        });
        return;
      }

      if (beatIdx === 2) {
        // Quiet still picture: one single crystal drop hangs on the leaf tip
        setPatches([]);
        return;
      }

      if (beatIdx === 3) {
        // Small "ぽん" comes unmistakably from Jiu's mouth (NOT the leaf!), Tsuyu's shoulders shake twice with eyes closed!
        setPatches(["jiu_whisper", "tsuyu_giggle"]);
        marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:55.8%;top:53.5%">ぽん</span>';
        if (reducedMotion.matches) {
          onComplete();
          return;
        }
        // Two gentle shoulder/ribbon chuckles on Tsuyu
        runAnim(patchEls.tsuyu_giggle, [
          { transform: "translateY(0%)", offset: 0 },
          { transform: "translateY(-1.5%)", offset: 0.18 },
          { transform: "translateY(0%)", offset: 0.36 },
          { transform: "translateY(-1.3%)", offset: 0.56 },
          { transform: "translateY(0%)", offset: 0.78 },
          { transform: "translateY(0%)", offset: 1 }
        ], { duration: 720, easing: "ease-in-out" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        TSUYU_PATCHES.forEach(p => preloadOne(resolveAsset(p.file)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     05. Azuri "昨日のあの子"
     Exact 3 spots (triangle) on left frog + Exact 7 spots (Big Dipper) on right frog
     matching demo/book.js star topology + reflected ladle in twilight water!
     ========================================================================== */
  // Left frog back (centered around 496, 514 in 1200x800): EXACTLY 3 points forming a triangle
  const AZURI_TRI_PTS = [
    [498, 466],
    [468, 536],
    [526, 536]
  ];
  // Right frog back (centered around 704, 512 in 1200x800): EXACTLY 7 points matching demo/book.js frog()
  // demo points: [[-33,11],[-22,-1],[-11,-6],[1,-15],[25,-16],[27,4],[6,8]] -> 3 handle + 4 bowl closing to index 3!
  const AZURI_DIPPER_BASE = [[-33, 11], [-22, -1], [-11, -6], [1, -15], [25, -16], [27, 4], [6, 8]];
  const AZURI_RIGHT_PTS = AZURI_DIPPER_BASE.map(([dx, dy]) => [Math.round(704 + dx * 1.16), Math.round(516 + dy * 1.6)]);
  const AZURI_WATER_PTS = AZURI_DIPPER_BASE.map(([dx, dy]) => [Math.round(600 + dx * 3.15), Math.round(176 + dy * 2.9)]);

  function ptsAttr(pts, closeIdx) {
    const seq = closeIdx !== undefined ? [...pts, pts[closeIdx]] : pts;
    return seq.map(p => p[0] + "," + p[1]).join(" ");
  }

  function createAzuriController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/azuri/base.webp") + '" alt="青みのある薄暮。一枚の葉の上に並んだ二匹のカエルをアズリとジウが覗きこむしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-cutout" data-cut="azuri" src="' + resolveAsset("stories/azuri/azuri_fig.webp") + '" alt="" style="left:0%;top:2.5%;width:36.6667%;height:82.5%" decoding="async" draggable="false">' +
      '<img class="pb-cutout" data-cut="jiu" src="' + resolveAsset("stories/azuri/jiu_fig.webp") + '" alt="" style="left:63.3333%;top:2.5%;width:36.6667%;height:82.5%" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        "<defs>" +
          '<filter id="pb-star-glow" x="-60%" y="-60%" width="220%" height="220%">' +
            '<feGaussianBlur stdDeviation="2.6" result="b"/>' +
            '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
          "</filter>" +
        "</defs>" +
        // Left frog: 3 spots + triangle line
        '<g data-role="left-frog">' +
          '<polyline data-role="tri-line" points="' + ptsAttr(AZURI_TRI_PTS, 0) + '" fill="none" stroke="#fff6ae" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)" opacity="0"/>' +
          AZURI_TRI_PTS.map(([x, y]) =>
            '<circle class="pb-dot-left" cx="' + x + '" cy="' + y + '" r="4.6" fill="#234836" stroke="#dff0b0" stroke-width="1"/>'
          ).join("") +
        "</g>" +
        // Right frog: 7 spots + ladle line (3 handle + 4 bowl)
        '<g data-role="right-frog">' +
          '<polyline data-role="dip-line" points="' + ptsAttr(AZURI_RIGHT_PTS, 3) + '" fill="none" stroke="#fff6ae" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)" opacity="0"/>' +
          AZURI_RIGHT_PTS.map(([x, y]) =>
            '<circle class="pb-dot-right" cx="' + x + '" cy="' + y + '" r="4.2" fill="#234836" stroke="#dff0b0" stroke-width="1"/>'
          ).join("") +
        "</g>" +
        // Twilight water reflection of the exact 7-star ladle
        '<g data-role="water-stars" opacity="0">' +
          '<polyline data-role="water-line" points="' + ptsAttr(AZURI_WATER_PTS, 3) + '" fill="none" stroke="#fff5b4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" filter="url(#pb-star-glow)"/>' +
          AZURI_WATER_PTS.map(([x, y]) =>
            '<circle cx="' + x + '" cy="' + y + '" r="4.6" fill="#fffdf0" filter="url(#pb-star-glow)"/>'
          ).join("") +
        "</g>" +
      "</svg>";

    const triLine = fxEl.querySelector('[data-role="tri-line"]');
    const dipLine = fxEl.querySelector('[data-role="dip-line"]');
    const waterStars = fxEl.querySelector('[data-role="water-stars"]');
    const waterLine = fxEl.querySelector('[data-role="water-line"]');
    const leftDots = Array.from(fxEl.querySelectorAll(".pb-dot-left"));
    const rightDots = Array.from(fxEl.querySelectorAll(".pb-dot-right"));
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function setDotsGlow(dots, glow) {
      dots.forEach(c => {
        c.setAttribute("fill", glow ? "#fff7b2" : "#234836");
        c.setAttribute("filter", glow ? "url(#pb-star-glow)" : "");
      });
    }

    function animateLineDraw(poly, duration) {
      const len = typeof poly.getTotalLength === "function" ? Math.ceil(poly.getTotalLength()) : 320;
      poly.setAttribute("stroke-dasharray", String(len));
      poly.setAttribute("opacity", "1");
      if (reducedMotion.matches) {
        poly.setAttribute("stroke-dashoffset", "0");
        return Promise.resolve();
      }
      poly.setAttribute("stroke-dashoffset", String(len));
      return runAnim(poly, [
        { strokeDashoffset: len },
        { strokeDashoffset: 0 }
      ], { duration, easing: "ease-out", fill: "forwards" }, activeAnims).then(() => {
        poly.setAttribute("stroke-dashoffset", "0");
      });
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      stageEl.dataset.tilt = beatIdx >= 2 ? "true" : "false";
      marksEl.innerHTML = "";

      if (beatIdx === 0) {
        triLine.setAttribute("opacity", "0");
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, false);
        setDotsGlow(rightDots, false);
        return;
      }

      if (beatIdx === 1) {
        // Connect the 3 triangle points on the left frog
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, false);
        animateLineDraw(triLine, 700);
        return;
      }

      if (beatIdx === 2) {
        // Azuri & Jiu tilt heads in the same direction; 7 spots on right frog stand out
        triLine.setAttribute("opacity", "1");
        triLine.setAttribute("stroke-dashoffset", "0");
        dipLine.setAttribute("opacity", "0");
        waterStars.setAttribute("opacity", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, true);
        return;
      }

      if (beatIdx === 3) {
        // Trace the 7-point Big Dipper (4 bowl + 3 handle) AND reflect the exact same stars on twilight pond water!
        triLine.setAttribute("opacity", "1");
        triLine.setAttribute("stroke-dashoffset", "0");
        setDotsGlow(leftDots, true);
        setDotsGlow(rightDots, true);
        waterStars.setAttribute("opacity", "1");

        if (reducedMotion.matches) {
          dipLine.setAttribute("opacity", "1");
          dipLine.setAttribute("stroke-dashoffset", "0");
          waterLine.setAttribute("opacity", "1");
          waterLine.setAttribute("stroke-dashoffset", "0");
          onComplete();
          return;
        }

        Promise.all([
          animateLineDraw(dipLine, 920),
          animateLineDraw(waterLine, 1020),
          runAnim(waterStars, [{ opacity: 0 }, { opacity: 1 }], { duration: 860, easing: "ease-out", fill: "forwards" }, activeAnims)
        ]).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        ["stories/azuri/azuri_fig.webp", "stories/azuri/jiu_fig.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* ==========================================================================
     06. Riu "よーい、どん！"
     ========================================================================== */
  function createRiuController({ stageEl, artEl, fxEl, marksEl, resolveAsset }) {
    artEl.innerHTML =
      '<img class="pb-base" src="' + resolveAsset("stories/riu/s0.webp") + '" alt="低い視点の大きな水たまり。端で準備万端のリーウと駆け寄るジウのしかけ絵本" width="1200" height="800" decoding="async" fetchpriority="high" draggable="false">' +
      '<img class="pb-full-layer" data-scene="1" src="' + resolveAsset("stories/riu/s1.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="2" src="' + resolveAsset("stories/riu/s2.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="jump" src="' + resolveAsset("stories/riu/s3_jump.webp") + '" alt="" decoding="async" draggable="false">' +
      '<img class="pb-full-layer" data-scene="splash" src="' + resolveAsset("stories/riu/s3_splash.webp") + '" alt="" decoding="async" draggable="false">';

    fxEl.innerHTML =
      '<div class="pb-soft-glow" data-role="cue" style="left:50%;top:79%"><i></i></div>' +
      '<svg class="pb-fx-svg" viewBox="0 0 1200 800" aria-hidden="true">' +
        '<g data-role="splash-ripples" opacity="0">' +
          '<ellipse cx="600" cy="638" rx="185" ry="42" fill="none" stroke="#fffef6" stroke-width="3" opacity="0.86"/>' +
          '<ellipse cx="600" cy="642" rx="310" ry="64" fill="none" stroke="#fffef6" stroke-width="2.2" opacity="0.68"/>' +
          '<ellipse cx="600" cy="646" rx="430" ry="84" fill="none" stroke="#fffef6" stroke-width="1.6" opacity="0.48"/>' +
        "</g>" +
      "</svg>";

    const scenes = {
      1: artEl.querySelector('[data-scene="1"]'),
      2: artEl.querySelector('[data-scene="2"]'),
      jump: artEl.querySelector('[data-scene="jump"]'),
      splash: artEl.querySelector('[data-scene="splash"]')
    };
    const cue = fxEl.querySelector('[data-role="cue"]');
    const splashRipples = fxEl.querySelector('[data-role="splash-ripples"]');
    const activeAnims = new Set();
    let seqId = 0;

    function clearAll() {
      seqId++;
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function showScene(key) {
      Object.keys(scenes).forEach(k => scenes[k].classList.toggle("is-on", k === String(key)));
    }

    function enterBeat(beatIdx, { onComplete }) {
      clearAll();
      const mySeq = seqId;
      stageEl.dataset.beat = String(beatIdx);
      marksEl.innerHTML = "";
      splashRipples.setAttribute("opacity", "0");

      if (beatIdx === 0) {
        showScene("");
        cue.style.left = "50%"; cue.style.top = "79%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 1) {
        showScene("1");
        cue.style.left = "50%"; cue.style.top = "52%";
        cue.classList.add("is-on");
        return;
      }

      if (beatIdx === 2) {
        // Joined hands, knees bent together ready to jump!
        showScene("2");
        cue.style.left = "50%"; cue.style.top = "78%";
        cue.classList.add("is-on");
        if (!reducedMotion.matches) {
          runAnim(scenes[2], [
            { transform: "translateY(0%)" },
            { transform: "translateY(1.4%)" },
            { transform: "translateY(0.3%)" }
          ], { duration: 360, easing: "ease-out" }, activeAnims);
        }
        return;
      }

      if (beatIdx === 3) {
        cue.classList.remove("is-on");
        if (reducedMotion.matches) {
          showScene("splash");
          splashRipples.setAttribute("opacity", "0.85");
          marksEl.innerHTML = '<span class="pb-mark" style="left:50%;top:9.5%">ばしゃん！</span>';
          onComplete();
          return;
        }
        // Phase 1: Mid-air leap holding hands!
        showScene("jump");
        runAnim(scenes.jump, [
          { transform: "translateY(2.2%)", offset: 0 },
          { transform: "translateY(-1.8%)", offset: 0.55 },
          { transform: "translateY(0.6%)", offset: 1 }
        ], { duration: 380, easing: "cubic-bezier(0.24, 0.72, 0.36, 1)" }, activeAnims).then(() => {
          if (mySeq !== seqId) return;
          // Phase 2: Splashdown right into the dead center of the puddle!
          showScene("splash");
          marksEl.innerHTML = '<span class="pb-mark pb-mark-soft" style="left:50%;top:9.5%">ばしゃん！</span>';
          splashRipples.setAttribute("opacity", "1");
          return Promise.all([
            runAnim(scenes.splash, [
              { transform: "translateY(-1.2%) scale(1.01)" },
              { transform: "translateY(0.5%) scale(1)" },
              { transform: "translateY(0%) scale(1)" }
            ], { duration: 320, easing: "ease-out" }, activeAnims),
            runAnim(splashRipples, [
              { transform: "translate(600px, 640px) scale(0.55) translate(-600px, -640px)", opacity: 0.2 },
              { transform: "translate(600px, 640px) scale(1.06) translate(-600px, -640px)", opacity: 0.85 }
            ], { duration: 680, easing: "cubic-bezier(0.18, 0.65, 0.34, 1)", fill: "forwards" }, activeAnims)
          ]);
        }).then(() => {
          if (mySeq !== seqId) return;
          onComplete();
        });
      }
    }

    return {
      preloadRest() {
        ["stories/riu/s1.webp", "stories/riu/s2.webp", "stories/riu/s3_jump.webp", "stories/riu/s3_splash.webp"]
          .forEach(f => preloadOne(resolveAsset(f)).catch(() => {}));
      },
      enterBeat,
      destroy: clearAll
    };
  }

  /* Registry of per-story visual controllers */
  const STORY_CONTROLLERS = {
    amane: createAmaneController,
    minawa: createMinawaController,
    frosh: createFroshController,
    tsuyu: createTsuyuController,
    azuri: createAzuriController,
    riu: createRiuController
  };

  /* ==========================================================================
     Amane v5.1 Full-Stage Portrait/Landscape Picture Book ("とん、とん。だあれ？")
     Canonical spec: v5_spec/Muse_Jiu_World_v5_1/03_AMANE.md
     ========================================================================== */
  function mountAmaneV5(hostEl, opts) {
    const {
      id = "amane",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onFallback
    } = opts || {};

    if (!hostEl) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const portraitMQ = matchMedia("(max-aspect-ratio: 1/1)");
    const isPortrait = () => portraitMQ.matches;

    const ASSET_BASE = "stories/amane_v5/";
    const srcFor = name => resolveAsset(ASSET_BASE + name);

    function picMarkup(cls, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      return (
        '<picture class="' + cls + '">' +
          '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor(vFile) + '">' +
          '<img src="' + srcFor(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    hostEl.innerHTML =
      '<div class="amane5-root" data-amane-v5="true">' +
        '<section class="amane5-stage" aria-label="雨音の絵本　とん、とん。だあれ？">' +
          sbTopBarMarkup() +
          '<div class="amane5-page" data-am5="page" data-n="0">' +
            '<div class="amane5-sheet is-active" data-am5="sheet-0" aria-hidden="false">' +
              picMarkup("amane5-base-pic", "amane-01.webp", "amane-01-v.webp", "夕暮れの葉っぱに、雨音が人差し指を近づけています。", 'fetchpriority="high" decoding="async" data-am5-img="s0"') +
              '<picture class="amane5-patch amane5-patch-01-tap" data-am5="patch-01-tap" hidden aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("amane-01-v-tap.webp") + '">' +
                '<img src="' + srcFor("amane-01-tap.webp") + '" alt="" decoding="async" draggable="false">' +
              "</picture>" +
            "</div>" +
            '<div class="amane5-sheet" data-am5="sheet-1" aria-hidden="true">' +
              picMarkup("amane5-base-pic", "amane-02.webp", "amane-02-v.webp", "雨音は目を閉じて、葉っぱにほっぺをくっつけて耳をすませています。", 'loading="lazy" decoding="async" data-am5-img="s1"') +
              '<div class="amane5-cheek-pulse" data-am5="cheek-pulse" aria-hidden="true"></div>' +
            "</div>" +
            '<div class="amane5-sheet" data-am5="sheet-2" aria-hidden="true">' +
              picMarkup("amane5-base-pic", "amane-03.webp", "amane-03-v.webp", "視点が水面の高さに降り、葉っぱの裏で小さなアマガエルが雨音の頬のすぐ下に指を当てています。", 'loading="lazy" decoding="async" data-am5-img="s2"') +
              '<picture class="amane5-patch amane5-patch-03-face" data-am5="face-closed" hidden aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("amane-03-v-face-closed.webp") + '">' +
                '<img src="' + srcFor("amane-03-face-closed.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-am5-img="fc">' +
              "</picture>" +
              '<picture class="amane5-patch amane5-patch-03-face" data-am5="face-smile" hidden aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("amane-03-v-face-smile.webp") + '">' +
                '<img src="' + srcFor("amane-03-face-smile.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-am5-img="fs">' +
              "</picture>" +
              '<picture class="amane5-patch amane5-patch-03-finger" data-am5="patch-03-finger" hidden aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("amane-03-v-finger-lift.webp") + '">' +
                '<img src="' + srcFor("amane-03-finger-lift.webp") + '" alt="" loading="lazy" decoding="async" draggable="false">' +
              "</picture>" +
              '<div id="leafguest" data-am5="frog" hidden aria-hidden="true">' +
                '<div class="amane5-frog-motion" data-am5="frog-motion">' +
                  '<img src="' + srcFor("frog.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-am5-img="frog">' +
                "</div>" +
              "</div>" +
              '<div class="amane5-frog-tap-cue" data-am5="frog-cue" aria-hidden="true"></div>' +
            "</div>" +
            '<div class="amane5-paper-seam" data-am5="paper-seam" aria-hidden="true"></div>' +
            '<div class="amane5-text" aria-live="polite" aria-atomic="true">' +
              '<h1 class="amane5-title" data-am5="title">とん、とん。<br>だあれ？</h1>' +
              '<p class="amane5-lines" data-am5="lines">いつも、おへんじだけ。\nきょうこそ、みつける。</p>' +
            "</div>" +
            '<div class="amane5-voice" data-am5="voice" aria-hidden="true"></div>' +
            '<button type="button" class="amane5-touch" data-am5="touch" aria-label="雨音の指先の下の葉をたたく"></button>' +
            '<span class="amane5-sr" data-am5="sr" role="status" aria-live="polite"></span>' +
          "</div>" +
          sbBottomBarMarkup({ id }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = k => hostEl.querySelector('[data-am5="' + k + '"]');
    const pageEl = q("page");
    const sheets = [q("sheet-0"), q("sheet-1"), q("sheet-2")];
    const patch01Tap = q("patch-01-tap");
    const cheekPulse = q("cheek-pulse");
    const faceClosed = q("face-closed");
    const faceSmile = q("face-smile");
    const patch03Finger = q("patch-03-finger");
    const frogEl = q("frog");
    const frogMotion = q("frog-motion");
    const frogCue = q("frog-cue");
    const paperSeam = q("paper-seam");
    const titleEl = q("title");
    const linesEl = q("lines");
    const voiceEl = q("voice");
    const touchBtn = q("touch");
    const srEl = q("sr");

    let destroyed = false;
    let fallbackTriggered = false;
    let finishedFired = false;
    let inFlight = false;
    let seqId = 0;
    let currentScene = 0;
    let currentFace = "none";

    const activeTimers = new Set();
    const activeAnims = new Set();
    const assetCache = new Map();

    function clearPending() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
    }

    function waitMs(ms, mySeq) {
      return new Promise(resolve => {
        const t = window.setTimeout(() => {
          activeTimers.delete(t);
          resolve(!destroyed && mySeq === seqId);
        }, ms);
        activeTimers.add(t);
      });
    }

    function loadAssetOnce(file) {
      const url = srcFor(file);
      if (assetCache.has(url)) return assetCache.get(url);
      const p = preloadOne(url);
      assetCache.set(url, p);
      return p;
    }

    function filesForScene(sceneIdx, portrait) {
      const suf = portrait ? "-v" : "";
      if (sceneIdx === 0) return ["amane-01" + suf + ".webp", "amane-01" + suf + "-tap.webp"];
      if (sceneIdx === 1) return ["amane-02" + suf + ".webp"];
      return [
        "amane-03" + suf + ".webp",
        "amane-03" + suf + "-face-closed.webp",
        "amane-03" + suf + "-face-smile.webp",
        "amane-03" + suf + "-finger-lift.webp",
        "frog.webp"
      ];
    }

    function preloadOrientation(portrait) {
      const list = [
        ...filesForScene(0, portrait),
        ...filesForScene(1, portrait),
        ...filesForScene(2, portrait)
      ];
      list.forEach(f => loadAssetOnce(f).catch(() => {}));
    }

    function ensureSceneReady(sceneIdx) {
      const portrait = isPortrait();
      const essential = sceneIdx === 1
        ? ["amane-02" + (portrait ? "-v" : "") + ".webp"]
        : [
            "amane-03" + (portrait ? "-v" : "") + ".webp",
            "amane-03" + (portrait ? "-v" : "") + "-face-closed.webp",
            "amane-03" + (portrait ? "-v" : "") + "-face-smile.webp",
            "frog.webp"
          ];
      return Promise.all(essential.map(f => loadAssetOnce(f)));
    }

    function triggerFallback(reason) {
      if (destroyed || fallbackTriggered) return;
      fallbackTriggered = true;
      clearPending();
      if (typeof onFallback === "function") onFallback(reason || "image_error");
    }

    // Monitor essential scene images for load errors -> readable manuscript fallback
    const essentialImgs = Array.from(hostEl.querySelectorAll("[data-am5-img]"));
    const imgErrorHandlers = [];
    essentialImgs.forEach(img => {
      const onErr = () => triggerFallback("image_error");
      img.addEventListener("error", onErr, { once: true });
      imgErrorHandlers.push([img, onErr]);
      if (img.complete && img.naturalWidth === 0 && img.currentSrc) {
        triggerFallback("image_error");
      }
    });

    const s0Img = hostEl.querySelector('[data-am5-img="s0"]');
    const startPreload = () => {
      if (!destroyed) preloadOrientation(isPortrait());
    };
    if (s0Img) {
      if (s0Img.complete && s0Img.naturalWidth > 0) startPreload();
      else s0Img.addEventListener("load", startPreload, { once: true });
    }

    // Keep story state intact across portrait <-> landscape rotation; preload newly active orientation
    const onOrientationChange = () => {
      if (destroyed) return;
      preloadOrientation(isPortrait());
    };
    if (typeof portraitMQ.addEventListener === "function") {
      portraitMQ.addEventListener("change", onOrientationChange);
    }

    // Strictly mutually-exclusive eye/mouth state in Scene 03 (always at most ONE pair of eyes!)
    function setScene3Face(mode) {
      currentFace = mode;
      faceClosed.hidden = mode !== "closed";
      faceSmile.hidden = mode !== "smile";
      pageEl.dataset.face = mode;
    }

    function setActiveScene(n) {
      currentScene = n;
      pageEl.dataset.n = String(n);
      titleEl.hidden = n !== 0;
      sheets.forEach((sh, i) => {
        sh.classList.toggle("is-active", i === n);
        sh.classList.remove("is-under");
        sh.setAttribute("aria-hidden", i !== n ? "true" : "false");
      });
      // Frog is hidden at load & in 01/02; visible ONLY in 03!
      frogEl.hidden = n !== 2;
      if (n !== 2) {
        setScene3Face("none");
        patch03Finger.hidden = true;
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired) return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function playCheekPulse() {
      if (reducedMotion.matches) return;
      runAnim(cheekPulse, [
        { opacity: 0, transform: "translate(-50%,-50%) scale(0.55)" },
        { opacity: 0.92, transform: "translate(-50%,-50%) scale(1.08)", offset: 0.35 },
        { opacity: 0, transform: "translate(-50%,-50%) scale(1.45)" }
      ], { duration: 760, easing: "cubic-bezier(0.2, 0.72, 0.32, 1)" }, activeAnims);
    }

    function playFrogPushBack() {
      if (reducedMotion.matches) return;
      // Suction cups stay pinned at transform-origin (34% 14%); subtle upward press against leaf underside
      runAnim(frogMotion, [
        { transform: "scaleY(1) rotate(0deg)" },
        { transform: "scaleY(0.94) rotate(-1.3deg)", offset: 0.38 },
        { transform: "scaleY(1) rotate(0deg)" }
      ], { duration: 360, easing: "cubic-bezier(0.26, 0.78, 0.36, 1)" }, activeAnims);
      runAnim(frogCue, [
        { opacity: 0, transform: "translate(-50%,-50%) scale(0.5)" },
        { opacity: 0.9, transform: "translate(-50%,-50%) scale(1.06)", offset: 0.36 },
        { opacity: 0, transform: "translate(-50%,-50%) scale(1.4)" }
      ], { duration: 540, easing: "ease-out" }, activeAnims);
    }

    function transitionLeafRimToScene3() {
      // Paper-edge scene wipe along leaf rim (NO long crossfade / NO double faces or hoods!)
      currentScene = 2;
      pageEl.dataset.n = "2";
      titleEl.hidden = true;
      setScene3Face("closed");
      frogEl.hidden = false;
      patch03Finger.hidden = true;

      if (reducedMotion.matches) {
        setActiveScene(2);
        setScene3Face("closed");
        return Promise.resolve();
      }

      sheets[0].classList.remove("is-active", "is-under");
      sheets[0].setAttribute("aria-hidden", "true");
      sheets[1].classList.remove("is-active");
      sheets[1].classList.add("is-under");
      sheets[1].setAttribute("aria-hidden", "true");
      sheets[2].classList.add("is-active");
      sheets[2].setAttribute("aria-hidden", "false");

      const clipAnim = runAnim(sheets[2], [
        { clipPath: "inset(0 0 100% 0)" },
        { clipPath: "inset(0 0 0% 0)" }
      ], { duration: 420, easing: "cubic-bezier(0.24, 0.78, 0.32, 1)" }, activeAnims);

      const seamAnim = runAnim(paperSeam, [
        { opacity: 0.95, top: "0%" },
        { opacity: 0.92, top: "68%", offset: 0.72 },
        { opacity: 0, top: "100%" }
      ], { duration: 420, easing: "cubic-bezier(0.24, 0.78, 0.32, 1)" }, activeAnims);

      return Promise.all([clipAnim, seamAnim]).then(() => {
        if (!destroyed) sheets[1].classList.remove("is-under");
      });
    }

    async function runFirstSequence() {
      if (destroyed || inFlight) return;
      inFlight = true;
      const mySeq = seqId;
      touchBtn.disabled = true;

      // Prioritize Scene 02 readiness first so slow networks transition cleanly without bandwidth contention,
      // then immediately start Scene 03 + frog readiness as soon as Scene 02 is ready.
      const ready1 = ensureSceneReady(1).then(() => true, () => false);
      let ready2 = null;
      ready1.then(ok => {
        if (ok && !destroyed && mySeq === seqId) {
          ready2 = ensureSceneReady(2).then(() => true, () => false);
        }
      });

      // 01 合図: two taps (~530ms apart) using separate hand-tap patch
      voiceEl.dataset.side = "top";
      voiceEl.textContent = "とん。";
      if (!reducedMotion.matches) patch01Tap.hidden = false;

      if (!(await waitMs(260, mySeq))) return;
      patch01Tap.hidden = true;

      if (!(await waitMs(270, mySeq))) return;
      voiceEl.textContent = "とん、とん。";
      if (!reducedMotion.matches) patch01Tap.hidden = false;

      if (!(await waitMs(320, mySeq))) return;
      patch01Tap.hidden = true;

      // Wait remaining pause (~1210ms total) AND Scene 02 image readiness
      const [okWait1, okImg1] = await Promise.all([waitMs(360, mySeq), ready1]);
      if (!okWait1 || destroyed || mySeq !== seqId) return;
      if (!okImg1) { triggerFallback("scene1_load_failed"); return; }

      // 02 耳をすます (hands unfurled, eyes closed, cheek on leaf; NO frog yet!)
      voiceEl.textContent = "";
      setActiveScene(1);
      linesEl.textContent = "ぺたん。";
      srEl.textContent = "雨音は目を閉じて、葉っぱにほっぺをくっつけて耳をすませています。ぺたん。";

      // Pause to listen (~1640ms -> ~2850ms total), then first reply without showing frog
      if (!(await waitMs(1640, mySeq))) return;
      linesEl.textContent = "とん。\nほっぺに、ひとつ。";
      playCheekPulse();
      srEl.textContent = "とん。ほっぺに、ひとつ。";

      // Wait ~2100ms (~4950ms total) AND Scene 03 + frog + face patches readiness
      if (!ready2) ready2 = ensureSceneReady(2).then(() => true, () => false);
      const [okWait2, okImg2] = await Promise.all([waitMs(2100, mySeq), ready2]);
      if (!okWait2 || destroyed || mySeq !== seqId) return;
      if (!okImg2) { triggerFallback("scene2_load_failed"); return; }

      // 03 返事 (leaf-rim paper transition; eyes still closed; frog appears under leaf & presses once)
      linesEl.textContent = "とん。\nもう、ひとつ。";
      await transitionLeafRimToScene3();
      if (destroyed || mySeq !== seqId) return;
      playFrogPushBack();
      srEl.textContent = "視点が水面の高さに降り、葉っぱの裏で小さなアマガエルが雨音の頬のすぐ下に指を当てています。とん。もう、ひとつ。";

      // Pause ~1730ms after transition (~7100ms total), then 03 微笑む (one eye opens & smiles)
      if (!(await waitMs(1730, mySeq))) return;
      setScene3Face("smile");
      linesEl.textContent = "……そこ、\nくすぐったい。";
      srEl.textContent = "雨音が片目を開けて微笑んでいます。……そこ、くすぐったい。";
      touchBtn.setAttribute("aria-label", "もう一度、葉っぱに合図する");
      touchBtn.disabled = false;
      chrome.setEnded(true);
      inFlight = false;

      // Confirm final scene painted, then fire completion ONCE
      requestAnimationFrame(() => {
        if (destroyed || mySeq !== seqId) return;
        requestAnimationFrame(() => {
          if (destroyed || mySeq !== seqId) return;
          confirmFinishedOnce();
        });
      });
    }

    async function runReplayTapSequence() {
      if (destroyed || inFlight) return;
      inFlight = true;
      const mySeq = seqId;
      touchBtn.disabled = true;

      // Upper leaf: Amane taps twice with her resting index finger (no stretching)
      voiceEl.dataset.side = "top";
      if (!reducedMotion.matches) patch03Finger.hidden = false;
      if (!(await waitMs(130, mySeq))) return;
      patch03Finger.hidden = true;
      voiceEl.textContent = "とん。";

      if (!(await waitMs(270, mySeq))) return;
      if (!reducedMotion.matches) patch03Finger.hidden = false;
      if (!(await waitMs(130, mySeq))) return;
      patch03Finger.hidden = true;
      voiceEl.textContent = "とん、とん。";

      if (!(await waitMs(590, mySeq))) return;
      voiceEl.textContent = "";

      // Underside of leaf: frog replies twice without shifting suction cups
      if (!(await waitMs(580, mySeq))) return;
      voiceEl.dataset.side = "bottom";
      voiceEl.textContent = "とん。";
      playFrogPushBack();

      if (!(await waitMs(540, mySeq))) return;
      voiceEl.textContent = "とん、とん。";
      playFrogPushBack();

      if (!(await waitMs(960, mySeq))) return;
      voiceEl.textContent = "";
      inFlight = false;
      touchBtn.disabled = false;
    }

    function reset(focusTouch) {
      if (destroyed) return;
      clearPending();
      inFlight = false;
      finishedFired = false;
      pageEl.dataset.finished = "false";
      patch01Tap.hidden = true;
      patch03Finger.hidden = true;
      setActiveScene(0);
      linesEl.textContent = "いつも、おへんじだけ。\nきょうこそ、みつける。";
      voiceEl.textContent = "";
      srEl.textContent = "夕暮れの葉っぱに、雨音が人差し指を近づけています。";
      touchBtn.disabled = false;
      touchBtn.setAttribute("aria-label", "雨音の指先の下の葉をたたく");
      chrome.setEnded(false);
      if (typeof onReset === "function") onReset(id);
      if (focusTouch) touchBtn.focus({ preventScroll: true });
    }

    const unbindTouch = bindSafeTap(touchBtn, () => {
      if (destroyed || inFlight) return;
      if (currentScene === 2) runReplayTapSequence();
      else runFirstSequence();
    });

    reset(false);

    return {
      getState: () => ({
        id,
        mode: "v5",
        scene: currentScene,
        face: currentFace,
        frogVisible: !frogEl.hidden,
        inFlight,
        finishedFired
      }),
      triggerTouch() {
        if (destroyed || inFlight) return;
        if (currentScene === 2) runReplayTapSequence();
        else runFirstSequence();
      },
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearPending();
        unbindTouch();
        chrome.destroy();
        imgErrorHandlers.forEach(([img, fn]) => img.removeEventListener("error", fn));
        if (typeof portraitMQ.removeEventListener === "function") {
          portraitMQ.removeEventListener("change", onOrientationChange);
        }
      }
    };
  }

  /* ==========================================================================
     Minawa v6 Full-Stage Portrait/Landscape Picture Book ("ひとつぶのお花見")
     Canonical spec: v6_spec/Muse_Jiu_World_v6/02_MINAWA.md & preview/index.html
     ========================================================================== */
  function mountMinawaV6(hostEl, opts) {
    const {
      id = "minawa",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToBook,
      onFallback
    } = opts || {};

    if (!hostEl) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const portraitMQ = matchMedia("(max-aspect-ratio: 1/1)");
    const isPortrait = () => portraitMQ.matches;

    const ASSET_BASE = "stories/minawa_v6/";
    const srcFor = name => resolveAsset(ASSET_BASE + name);

    function picMarkup(cls, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      return (
        '<picture class="' + cls + '">' +
          '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor(vFile) + '">' +
          '<img src="' + srcFor(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    const INITIAL_VERSE = "残ったのは、たった一輪。\n敷物を、半分。もう半分。";
    const END_VERSE = "敷物を、ひろげよう。\nはしから、はしまで。";

    hostEl.innerHTML =
      '<div class="minawa6-root" data-minawa-v6="true">' +
        '<section class="minawa6-stage" aria-label="水沫の絵本　ひとつぶのお花見">' +
          sbTopBarMarkup() +
          '<div class="minawa6-page" data-m6="page" data-n="0" data-step="wait">' +
            '<div class="minawa6-sheet" data-m6="sheet-0" aria-hidden="false">' +
              picMarkup("minawa6-base-pic", "minawa-01.webp", "minawa-01-v.webp", "たった一輪の桜を見上げる水沫。小さくたたんだ敷物から、おしりがはみ出ている。", 'fetchpriority="high" decoding="async" data-m6-img="s0"') +
              '<picture class="minawa6-part minawa6-part-branch-01" aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("minawa-01-v-branch.webp") + '">' +
                '<img src="' + srcFor("minawa-01-branch.webp") + '" alt="" fetchpriority="high" decoding="async" draggable="false" data-m6-img="b0">' +
              "</picture>" +
            "</div>" +
            '<div class="minawa6-sheet" data-m6="sheet-1" aria-hidden="true">' +
              picMarkup("minawa6-base-pic", "minawa-02.webp", "minawa-02-v.webp", "水沫が泉の水をすくう。手のひらの泡にも一輪の桜。", 'loading="lazy" decoding="async" data-m6-img="s1"') +
              '<picture class="minawa6-part minawa6-part-drop-02" data-m6="drop-02" aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("minawa-02-v-drop.webp") + '">' +
                '<img src="' + srcFor("minawa-02-drop.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-m6-img="d1">' +
              "</picture>" +
              '<div class="minawa6-drop-ripple" data-m6="drop-ripple" aria-hidden="true"></div>' +
            "</div>" +
            '<div class="minawa6-sheet" data-m6="sheet-2" aria-hidden="true">' +
              picMarkup("minawa6-base-pic", "minawa-03.webp", "minawa-03-v.webp", "大きくひろげた敷物の上で、足を伸ばして笑う水沫。枝に残った一輪が、たくさんの泡に映る。", 'loading="lazy" decoding="async" data-m6-img="s2"') +
              '<picture class="minawa6-part minawa6-part-branch-03" aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("minawa-03-v-branch.webp") + '">' +
                '<img src="' + srcFor("minawa-03-branch.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-m6-img="b2">' +
              "</picture>" +
            "</div>" +
            '<div class="minawa6-sky" data-m6="sky" aria-hidden="true"></div>' +
            '<div class="minawa6-poem">' +
              '<h1 class="minawa6-title" data-m6="title">ひとつぶの<br>お花見</h1>' +
              '<p class="minawa6-verse" data-m6="verse" aria-live="polite" aria-atomic="true">' + INITIAL_VERSE + "</p>" +
            "</div>" +
            '<button type="button" class="minawa6-bubble" data-m6="bubble" aria-label="桜のうつった泡にふれる">' +
              '<img src="' + srcFor("bubble.webp") + '" alt="" fetchpriority="high" decoding="async" draggable="false" data-m6-img="bubble">' +
            "</button>" +
            '<div class="minawa6-notice" data-m6="notice" role="status" hidden></div>' +
            '<span class="minawa6-sr" data-m6="sr" role="status" aria-live="polite"></span>' +
          "</div>" +
          sbBottomBarMarkup({ id }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = k => hostEl.querySelector('[data-m6="' + k + '"]');
    const pageEl = q("page");
    const sheets = [q("sheet-0"), q("sheet-1"), q("sheet-2")];
    const drop02El = q("drop-02");
    const dropRippleEl = q("drop-ripple");
    const skyEl = q("sky");
    const titleEl = q("title");
    const verseEl = q("verse");
    const bubbleBtn = q("bubble");
    const noticeEl = q("notice");
    const srEl = q("sr");

    // Populate floating wind (3) and garden (12) bubbles using exact preview/index.html coordinates & delays
    function addBubble(type, coords, i) {
      const s = document.createElement("span");
      s.className = "minawa6-float " + type;
      ["x", "y", "w", "vx", "vy", "vw"].forEach((key, j) => {
        s.style.setProperty("--" + key, coords[j] + "%");
      });
      s.style.setProperty("--wait", (i * (type === "garden" ? 105 : 160)) + "ms");
      s.style.setProperty("--phase", (-0.65 * i) + "s");
      s.style.setProperty("--time", (2.6 + (i % 5) * 0.57) + "s");
      const img = bubbleBtn.firstElementChild.cloneNode();
      img.removeAttribute("data-m6-img");
      img.removeAttribute("fetchpriority");
      s.append(img);
      skyEl.append(s);
    }

    [[31, 51, 4, 14, 57, 9], [39, 46, 2.6, 25, 53, 6], [24, 33, 3.4, 12, 43, 8]]
      .forEach((c, i) => addBubble("wind", c, i));

    [
      [41, 43, 7.5, 14, 51, 13], [33, 24, 4, 38, 29, 8], [10, 58, 4.8, 9, 31, 8],
      [52, 18, 3.5, 67, 21, 6], [16, 80, 7, 8, 74, 10], [52, 56, 3.5, 30, 68, 6],
      [94, 29, 6, 88, 25, 14], [37, 72, 3, 34, 87, 7], [92, 64, 8, 91, 73, 13],
      [25, 13, 2.5, 55, 31, 4.5], [7, 23, 3.2, 6, 55, 5], [84, 89, 4.2, 81, 87, 8]
    ].forEach((c, i) => addBubble("garden", c, i));

    let destroyed = false;
    let running = false;
    let finishedFired = false;
    let seqId = 0;
    let currentScene = 0;
    let currentStep = "wait";
    let extraBubble = null;
    let visibilityWaitCleanup = null;

    const activeTimers = new Set();
    const activeAnims = new Set();
    const decodeCache = new Map();

    function clearPending() {
      seqId++;
      activeTimers.forEach(t => window.clearTimeout(t));
      activeTimers.clear();
      activeAnims.forEach(a => { try { a.cancel(); } catch {} });
      activeAnims.clear();
      if (visibilityWaitCleanup) {
        visibilityWaitCleanup();
        visibilityWaitCleanup = null;
      }
    }

    function waitMs(ms, mySeq) {
      return new Promise(resolve => {
        const t = window.setTimeout(() => {
          activeTimers.delete(t);
          resolve(!destroyed && mySeq === seqId);
        }, ms);
        activeTimers.add(t);
      });
    }

    function waitUntilVisible(mySeq) {
      if (destroyed || mySeq !== seqId) return Promise.resolve(false);
      if (document.visibilityState !== "hidden") return Promise.resolve(true);
      return new Promise(resolve => {
        const onVis = () => {
          if (document.visibilityState !== "hidden") {
            document.removeEventListener("visibilitychange", onVis);
            visibilityWaitCleanup = null;
            resolve(!destroyed && mySeq === seqId);
          }
        };
        visibilityWaitCleanup = () => {
          document.removeEventListener("visibilitychange", onVis);
          resolve(false);
        };
        document.addEventListener("visibilitychange", onVis);
      });
    }

    // Load AND decode image before displaying a scene; evict rejected entries so retry works when back online
    function decodeAssetOnce(file) {
      const url = srcFor(file);
      if (decodeCache.has(url)) return decodeCache.get(url);
      const p = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (typeof img.decode === "function") {
            img.decode().then(() => resolve(url), () => resolve(url));
          } else {
            resolve(url);
          }
        };
        img.onerror = () => {
          decodeCache.delete(url);
          reject(new Error("Image load failed: " + url));
        };
        img.src = url;
      });
      decodeCache.set(url, p);
      return p;
    }

    function filesForScene(sceneIdx, portrait) {
      const suf = portrait ? "-v" : "";
      if (sceneIdx === 0) return ["minawa-01" + suf + ".webp", "minawa-01" + suf + "-branch.webp", "bubble.webp"];
      if (sceneIdx === 1) return ["minawa-02" + suf + ".webp", "minawa-02" + suf + "-drop.webp"];
      return ["minawa-03" + suf + ".webp", "minawa-03" + suf + "-branch.webp"];
    }

    function ensureSceneReady(sceneIdx) {
      const list = filesForScene(sceneIdx, isPortrait());
      return Promise.all(list.map(f => decodeAssetOnce(f)));
    }

    function preloadActiveOrientation() {
      const portrait = isPortrait();
      [...filesForScene(0, portrait), ...filesForScene(1, portrait), ...filesForScene(2, portrait)]
        .forEach(f => decodeAssetOnce(f).catch(() => {}));
    }

    function showNotice(msg) {
      if (!noticeEl) return;
      if (!msg) {
        noticeEl.textContent = "";
        noticeEl.hidden = true;
      } else {
        noticeEl.textContent = msg;
        noticeEl.hidden = false;
      }
    }

    function resetDropVisual() {
      drop02El.style.opacity = "";
      drop02El.style.transform = "";
      dropRippleEl.style.opacity = "";
      dropRippleEl.style.transform = "";
    }

    function playScene2DropOnce(mySeq) {
      resetDropVisual();
      if (reducedMotion.matches) return;
      const t = window.setTimeout(() => {
        activeTimers.delete(t);
        if (destroyed || mySeq !== seqId || currentScene !== 1) return;
        const fallY = isPortrait() ? "148%" : "112%";
        const dropAnim = runAnim(drop02El, [
          { transform: "translateY(0%) scaleY(1)", opacity: 1 },
          { transform: "translateY(14%) scaleY(1.12)", opacity: 1, offset: 0.28 },
          { transform: "translateY(" + fallY + ") scaleY(0.92)", opacity: 0.92, offset: 0.88 },
          { transform: "translateY(" + fallY + ") scaleY(0.65)", opacity: 0 }
        ], { duration: 540, easing: "cubic-bezier(0.32, 0.04, 0.72, 0.25)", fill: "forwards" }, activeAnims);
        dropAnim.then(() => {
          if (destroyed || mySeq !== seqId || currentScene !== 1) return;
          runAnim(dropRippleEl, [
            { opacity: 0, transform: "translate(-50%,-50%) scale(0.28)" },
            { opacity: 0.9, transform: "translate(-50%,-50%) scale(0.75)", offset: 0.28 },
            { opacity: 0, transform: "translate(-50%,-50%) scale(1.42)" }
          ], { duration: 920, easing: "cubic-bezier(0.18, 0.72, 0.3, 1)" }, activeAnims);
        });
      }, 340);
      activeTimers.add(t);
    }

    function setScene(n, step, words, srText) {
      currentScene = n;
      currentStep = step;
      pageEl.dataset.n = String(n);
      pageEl.dataset.step = step;
      sheets.forEach((el, i) => el.setAttribute("aria-hidden", String(i !== n)));
      titleEl.hidden = n !== 0;
      verseEl.textContent = words;
      if (srText) srEl.textContent = srText;
    }

    function confirmFinishedOnce(mySeq) {
      if (destroyed || finishedFired || mySeq !== seqId) return;
      if (currentScene !== 2 || currentStep !== "end") return;
      if (document.visibilityState === "hidden") return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function enterEndState(mySeq, shouldConfirmFinish) {
      setScene(
        2,
        "end",
        END_VERSE,
        "大きくひろげた敷物の上で、足を伸ばして笑う水沫。敷物を、ひろげよう。はしから、はしまで。"
      );
      bubbleBtn.setAttribute("aria-label", "もうひとつ、花を咲かせる");
      bubbleBtn.removeAttribute("aria-disabled");
      chrome.setEnded(true);
      running = false;
      showNotice("");

      if (shouldConfirmFinish && !finishedFired) {
        waitUntilVisible(mySeq).then(visOk => {
          if (!visOk || destroyed || mySeq !== seqId || currentScene !== 2 || currentStep !== "end") return;
          requestAnimationFrame(() => {
            if (destroyed || mySeq !== seqId) return;
            requestAnimationFrame(() => {
              if (destroyed || mySeq !== seqId) return;
              confirmFinishedOnce(mySeq);
            });
          });
        });
      }
    }

    // Handle network failure gracefully: KEEP currently displayed scene artwork & text intact (02_MINAWA.md)
    function handleNetworkHold() {
      running = false;
      bubbleBtn.removeAttribute("aria-disabled");
      if (currentScene === 0) {
        setScene(0, "wait", INITIAL_VERSE);
        bubbleBtn.setAttribute("aria-label", "桜のうつった泡にふれる");
      } else if (currentScene === 1) {
        setScene(1, "cup", "……あれ？\nここにも、咲いてる。");
        bubbleBtn.setAttribute("aria-label", "桜のうつった泡にふれる");
      }
      showNotice("絵の読み込みが途中です。下の本文はそのまま読めます。");
      srEl.textContent = "通信が不安定なため次の絵を表示できませんでした。下の本文はそのままお読みいただけます。";
    }

    async function runStorySequence() {
      if (destroyed || running) return;
      running = true;
      showNotice("");
      bubbleBtn.setAttribute("aria-disabled", "true");
      const mySeq = seqId;

      // Prioritize Scene 02 decode first, then Scene 03 decode
      const ready1 = ensureSceneReady(1).then(() => true, () => false);
      let ready2 = null;
      ready1.then(ok => {
        if (ok && !destroyed && mySeq === seqId) {
          ready2 = ensureSceneReady(2).then(() => true, () => false);
        }
      });

      // 01 notice (t = 0)
      setScene(
        0,
        "notice",
        "あっ。おしりが、はみだした。\nそこへ、泡が、ふわり。",
        "あっ。おしりが、はみだした。そこへ、泡が、ふわり。"
      );

      // Wait ~2.4s AND Scene 02 decode readiness
      const [okWait1, okImg1] = await Promise.all([waitMs(2400, mySeq), ready1]);
      if (!okWait1 || destroyed || mySeq !== seqId) return;
      if (!okImg1) { handleNetworkHold(); return; }

      // 02 cup (t ~ 2.4s)
      setScene(
        1,
        "cup",
        "……あれ？\nここにも、咲いてる。",
        "水沫が両手で水をすくいます。……あれ？ここにも、咲いてる。"
      );
      playScene2DropOnce(mySeq);

      // Wait +3.2s (~5.6s total) -> 02 blow
      if (!(await waitMs(3200, mySeq))) return;
      setScene(1, "blow", "ふうっ。", "ふうっ。小さな泡が少しずつ離れて浮かびます。");

      // Wait +1.75s (~7.35s total) AND Scene 03 decode readiness
      if (!ready2) ready2 = ensureSceneReady(2).then(() => true, () => false);
      const [okWait2, okImg2] = await Promise.all([waitMs(1750, mySeq), ready2]);
      if (!okWait2 || destroyed || mySeq !== seqId) return;
      if (!okImg2) { handleNetworkHold(); return; }

      // 03 open (t ~ 7.35s)
      setScene(
        2,
        "open",
        "見上げても、見下ろしても、\n桜、桜、桜。",
        "水沫が大きな敷物に足を投げ出しています。見上げても、見下ろしても、桜、桜、桜。"
      );

      // Wait +3.45s (~10.8s total) -> 03 end
      if (!(await waitMs(3450, mySeq))) return;
      enterEndState(mySeq, true);
    }

    function runSurprise() {
      if (destroyed || running || extraBubble) return;
      const mySeq = seqId;
      const extra = document.createElement("span");
      extra.className = "minawa6-float";
      extra.style.cssText = "--x:30%;--y:86%;--w:8%;--vx:51%;--vy:83%;--vw:14%;opacity:1";
      const img = bubbleBtn.firstElementChild.cloneNode();
      img.removeAttribute("data-m6-img");
      img.removeAttribute("fetchpriority");
      extra.append(img);
      skyEl.append(extra);
      extraBubble = extra;

      if (!reducedMotion.matches) {
        runAnim(extra, [
          { opacity: 0, transform: "translate(-50%,-10%) scale(0.25)" },
          { opacity: 1, transform: "translate(-50%,-50%) scale(1)" }
        ], { duration: 850, easing: "ease-out" }, activeAnims);
      }
      verseEl.textContent = "……おしりのぶんも、ひとつ。";
      srEl.textContent = "敷物の上にもう一粒の泡が浮かびました。……おしりのぶんも、ひとつ。";

      // Return to end verse after 3.2s; NEVER revoke or double-count finishedFired
      waitMs(3200, mySeq).then(ok => {
        if (!ok || destroyed || mySeq !== seqId) return;
        if (extraBubble) {
          extraBubble.remove();
          extraBubble = null;
        }
        enterEndState(mySeq, false);
      });
    }

    function reset(focusBubble) {
      if (destroyed) return;
      clearPending();
      if (extraBubble) {
        extraBubble.remove();
        extraBubble = null;
      }
      running = false;
      resetDropVisual();
      showNotice("");
      chrome.setEnded(false);
      bubbleBtn.removeAttribute("aria-disabled");
      bubbleBtn.setAttribute("aria-label", "桜のうつった泡にふれる");
      setScene(
        0,
        "wait",
        INITIAL_VERSE,
        "たった一輪の桜を見上げる水沫。桜のうつった泡がひとつ浮かんでいます。"
      );
      if (typeof onReset === "function") onReset(id);
      if (focusBubble) bubbleBtn.focus({ preventScroll: true });
    }

    // Monitor initial Scene 01 image load -> kick off remaining preloads only while inside story
    const s0Img = hostEl.querySelector('[data-m6-img="s0"]');
    const onS0Load = () => {
      if (!destroyed) preloadActiveOrientation();
    };
    const onS0Err = () => {
      if (!destroyed) {
        showNotice("絵を読み込めませんでした。下の本文はそのまま読めます。");
      }
    };
    if (s0Img) {
      if (s0Img.complete && s0Img.naturalWidth > 0) onS0Load();
      else {
        s0Img.addEventListener("load", onS0Load, { once: true });
        s0Img.addEventListener("error", onS0Err, { once: true });
      }
    }

    // Preserve state across portrait <-> landscape rotation; preload newly active orientation
    const onOrientationChange = () => {
      if (destroyed) return;
      preloadActiveOrientation();
    };
    if (typeof portraitMQ.addEventListener === "function") {
      portraitMQ.addEventListener("change", onOrientationChange);
    }

    const unbindBubble = bindSafeTap(bubbleBtn, () => {
      if (destroyed || running) return;
      if (currentStep === "end") {
        runSurprise();
        return;
      }
      runStorySequence();
    });

    // Initialize clean scene 0 without firing onReset
    setScene(
      0,
      "wait",
      INITIAL_VERSE,
      "たった一輪の桜を見上げる水沫。桜のうつった泡がひとつ浮かんでいます。"
    );

    return {
      getState: () => ({
        id,
        mode: "v6",
        scene: currentScene,
        step: currentStep,
        running,
        finishedFired,
        hasExtra: Boolean(extraBubble)
      }),
      triggerBubble() {
        if (destroyed || running) return;
        if (currentStep === "end") runSurprise();
        else runStorySequence();
      },
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearPending();
        unbindBubble();
        chrome.destroy();
        if (s0Img) {
          s0Img.removeEventListener("load", onS0Load);
          s0Img.removeEventListener("error", onS0Err);
        }
        if (typeof portraitMQ.removeEventListener === "function") {
          portraitMQ.removeEventListener("change", onOrientationChange);
        }
      }
    };
  }

  /* ==========================================================================
     Frosh v7 Full-Stage Portrait/Landscape Picture Book ("わたしが、いちばん？")
     Canonical spec: v7_spec/Muse_Jiu_World_v7/02_FROSH.md & preview/index.html
     ========================================================================== */
  function mountFroshV7(hostEl, opts) {
    const {
      id = "frosh",
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToBook,
      onFallback
    } = opts || {};

    if (!hostEl || !person) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const portraitMQ = matchMedia("(max-aspect-ratio: 1/1)");
    const isPortrait = () => portraitMQ.matches;

    const ASSET_BASE = "stories/frosh_v7/";
    const srcFor = name => resolveAsset(ASSET_BASE + name);

    function picMarkup(cls, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      return (
        '<picture class="' + cls + '">' +
          '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor(vFile) + '">' +
          '<img src="' + srcFor(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    const INITIAL_VERSE = "「きょうこそ、朝日に\n　いちばんのり！」";
    const ENDING_VERSE = "「……あしたは、ここから\n　いっしょに\n　スタートだからね」";

    hostEl.innerHTML =
      '<div class="frosh7-root" data-frosh-v7="true">' +
        '<section class="frosh7-stage" data-f7="stage" aria-label="フロッシュの触れる絵本　わたしが、いちばん？">' +
          sbTopBarMarkup() +
          '<div class="frosh7-page" data-f7="page" data-page="1" data-step="start">' +
            '<div class="frosh7-sheet" data-f7="sheet-1" aria-hidden="false">' +
              picMarkup("frosh7-base-pic", "frosh-01.webp", "frosh-01-v.webp", "山の端に光がひとすじ。丘の上でフロッシュは両手を腰に当て、得意げに笑っています。", 'fetchpriority="high" decoding="async" data-f7-img="s1"') +
              '<picture class="frosh7-part-hair-01" aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + srcFor("frosh-01-v-hair.webp") + '">' +
                '<img src="' + srcFor("frosh-01-hair.webp") + '" alt="" fetchpriority="high" decoding="async" draggable="false" data-f7-img="h1">' +
              "</picture>" +
            "</div>" +
            '<div class="frosh7-sheet" data-f7="sheet-2" aria-hidden="true">' +
              picMarkup("frosh7-base-pic", "frosh-02.webp", "frosh-02-v.webp", "フロッシュが目をまんまるにして見上げます。フードの上で、かたつむりの角が朝日にきらり。", 'loading="lazy" decoding="async" data-f7-img="s2"') +
            "</div>" +
            '<div class="frosh7-sheet" data-f7="sheet-3" aria-hidden="true">' +
              picMarkup("frosh7-base-pic", "frosh-03.webp", "frosh-03-v.webp", "鼻先にかたつむりを乗せたまま、フロッシュはにやり。", 'loading="lazy" decoding="async" data-f7-img="s3"') +
            "</div>" +
            '<svg class="frosh7-ridge" viewBox="0 0 360 66" preserveAspectRatio="none" aria-hidden="true">' +
              '<path pathLength="1" d="M5 54Q30 36 56 46T109 55Q158 46 177 49T218 47Q243 30 268 38T308 32Q326 8 355 18"/>' +
            "</svg>" +
            '<div class="frosh7-poem">' +
              '<h1 class="frosh7-title" data-f7="title">わたしが、<br>いちばん？</h1>' +
              '<p class="frosh7-lines" data-f7="lines" aria-live="polite" aria-atomic="true">' + INITIAL_VERSE + "</p>" +
            "</div>" +
            '<button type="button" class="frosh7-glint" data-f7="glint" aria-label="山の端の光にふれる"></button>' +
            '<button type="button" class="frosh7-guest" data-f7="guest" hidden disabled aria-label="かたつむりに、よーい、と声をかける">' +
              '<span class="frosh7-contact-shadow" aria-hidden="true"></span>' +
              '<img src="' + srcFor("snail.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-f7-img="snail">' +
              '<span class="frosh7-ant-gleam" aria-hidden="true"></span>' +
            "</button>" +
            '<div class="frosh7-notice" data-f7="notice" role="status" hidden></div>' +
            '<span class="frosh7-sr" data-f7="sr" role="status" aria-live="polite"></span>' +
          "</div>" +
          sbBottomBarMarkup({ id }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = k => hostEl.querySelector('[data-f7="' + k + '"]');
    const stageEl = q("stage");
    const pageEl = q("page");
    const sheets = [q("sheet-1"), q("sheet-2"), q("sheet-3")];
    const titleEl = q("title");
    const linesEl = q("lines");
    const glintBtn = q("glint");
    const guestBtn = q("guest");
    const noticeEl = q("notice");
    const srEl = q("sr");
    const s1Img = hostEl.querySelector('[data-f7-img="s1"]');
    const s3Img = hostEl.querySelector('[data-f7-img="s3"]');

    let destroyed = false;
    let playing = false;
    let shown = true;
    let finishedFired = false;
    let hintShown = false;
    let seqId = 0;
    let currentPage = 1;
    let currentStep = "start";
    let hintTimer = 0;
    let stageObserver = null;

    // Pausable waiters (pause automatically when scrolled off-stage or tab hidden)
    const pausableWaiters = new Set();
    const visibleWaiters = new Set();
    const decodeCache = new Map();

    function isActiveView() {
      return !destroyed && shown && document.visibilityState !== "hidden";
    }

    function pauseAllWaiters() {
      const now = performance.now();
      pausableWaiters.forEach(w => {
        if (w.timer) {
          window.clearTimeout(w.timer);
          w.timer = 0;
          w.remaining = Math.max(0, w.remaining - (now - w.since));
        }
      });
    }

    function syncWaiters() {
      if (destroyed) return;
      const active = isActiveView();
      if (!active) {
        pauseAllWaiters();
        return;
      }
      const now = performance.now();
      pausableWaiters.forEach(w => {
        if (!w.timer) {
          w.since = now;
          w.timer = window.setTimeout(() => {
            w.timer = 0;
            pausableWaiters.delete(w);
            w.resolve(!destroyed && w.mySeq === seqId);
          }, w.remaining);
        }
      });
      if (visibleWaiters.size > 0) {
        const list = Array.from(visibleWaiters);
        visibleWaiters.clear();
        list.forEach(fn => fn(true));
      }
    }

    function clearPending() {
      seqId++;
      if (hintTimer) {
        window.clearTimeout(hintTimer);
        hintTimer = 0;
      }
      pausableWaiters.forEach(w => {
        if (w.timer) window.clearTimeout(w.timer);
        w.resolve(false);
      });
      pausableWaiters.clear();
      if (visibleWaiters.size > 0) {
        const list = Array.from(visibleWaiters);
        visibleWaiters.clear();
        list.forEach(fn => fn(false));
      }
    }

    function waitPausable(ms, mySeq) {
      if (destroyed || mySeq !== seqId) return Promise.resolve(false);
      return new Promise(resolve => {
        const waiter = { remaining: ms, since: 0, timer: 0, mySeq, resolve };
        pausableWaiters.add(waiter);
        syncWaiters();
      });
    }

    function waitUntilActiveView(mySeq) {
      if (destroyed || mySeq !== seqId) return Promise.resolve(false);
      if (isActiveView()) return Promise.resolve(true);
      return new Promise(resolve => {
        const cb = ok => resolve(ok && !destroyed && mySeq === seqId);
        visibleWaiters.add(cb);
      });
    }

    function decodeAssetOnce(file) {
      const url = srcFor(file);
      if (decodeCache.has(url)) return decodeCache.get(url);
      const p = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (typeof img.decode === "function") {
            img.decode().then(() => resolve(url), () => resolve(url));
          } else {
            resolve(url);
          }
        };
        img.onerror = () => {
          decodeCache.delete(url);
          reject(new Error("Image load failed: " + url));
        };
        img.src = url;
      });
      decodeCache.set(url, p);
      return p;
    }

    function filesForPage(pageNum, portrait) {
      const suf = portrait ? "-v" : "";
      if (pageNum === 1) return ["frosh-01" + suf + ".webp", "frosh-01" + suf + "-hair.webp"];
      if (pageNum === 2) return ["frosh-02" + suf + ".webp", "snail.webp"];
      return ["frosh-03" + suf + ".webp", "snail.webp"];
    }

    function ensurePageReady(pageNum) {
      const list = filesForPage(pageNum, isPortrait());
      return Promise.all(list.map(f => decodeAssetOnce(f)));
    }

    function preloadActiveOrientation() {
      const portrait = isPortrait();
      [...filesForPage(1, portrait), ...filesForPage(2, portrait), ...filesForPage(3, portrait)]
        .forEach(f => decodeAssetOnce(f).catch(() => {}));
    }

    function showNotice(msg) {
      if (!noticeEl) return;
      if (!msg) {
        noticeEl.textContent = "";
        noticeEl.hidden = true;
      } else {
        noticeEl.textContent = msg;
        noticeEl.hidden = false;
      }
    }

    function scheduleOneTimeHint() {
      if (hintShown || destroyed || reducedMotion.matches) return;
      if (hintTimer) window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => {
        hintTimer = 0;
        if (destroyed || hintShown || playing || currentStep !== "start") return;
        if (!isActiveView()) {
          scheduleOneTimeHint();
          return;
        }
        hintShown = true;
        glintBtn.dataset.hint = "pulse";
      }, 4500);
    }

    function show(n, step, words, srText) {
      currentPage = n;
      currentStep = step;
      pageEl.dataset.page = String(n);
      pageEl.dataset.step = step;
      stageEl.classList.toggle("is-day", n !== 1);
      sheets.forEach((el, i) => el.setAttribute("aria-hidden", String(i + 1 !== n)));
      titleEl.hidden = step !== "start";
      glintBtn.disabled = step !== "start";
      glintBtn.hidden = n !== 1;
      guestBtn.hidden = n === 1;
      guestBtn.disabled = step !== "end";
      chrome.setEnded(step === "end" || step === "secret");
      linesEl.textContent = words;
      if (srText) srEl.textContent = srText;
    }

    function confirmFinishedOnce(mySeq) {
      if (destroyed || finishedFired || mySeq !== seqId) return;
      if (currentPage !== 3 || currentStep !== "end") return;
      if (!isActiveView()) return;
      // Confirm Scene 03 image is actually decoded in DOM (not just elapsed time)
      if (s3Img && !(s3Img.complete && s3Img.naturalWidth > 0)) return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
      pageEl.dispatchEvent(new CustomEvent("frosh:complete", { bubbles: true }));
    }

    function enterEndState(mySeq, shouldConfirmFinish) {
      show(
        3,
        "end",
        ENDING_VERSE,
        "鼻先にかたつむりを乗せたまま、フロッシュはにやり。あしたは、ここからいっしょにスタートだからね。"
      );
      playing = false;
      showNotice("");

      if (shouldConfirmFinish && !finishedFired) {
        // Ensure DOM img for Scene 03 has decoded and painted while stage is visible
        const imgReady = (s3Img && s3Img.complete && s3Img.naturalWidth > 0)
          ? Promise.resolve(true)
          : ensurePageReady(3).then(() => true, () => false);

        Promise.all([imgReady, waitUntilActiveView(mySeq)]).then(([imgOk, visOk]) => {
          if (!imgOk || !visOk || destroyed || mySeq !== seqId || currentPage !== 3 || currentStep !== "end") return;
          requestAnimationFrame(() => {
            if (destroyed || mySeq !== seqId) return;
            requestAnimationFrame(() => {
              if (destroyed || mySeq !== seqId) return;
              confirmFinishedOnce(mySeq);
            });
          });
        });
      }
    }

    function handleNetworkHold() {
      playing = false;
      if (currentPage === 1) {
        show(1, "start", INITIAL_VERSE);
      } else if (currentPage === 2) {
        show(2, "found", "「えっ。いつから、\n　そこにいたの？」");
        chrome.setReplayVisible(true);
      }
      showNotice("絵の読み込みが途中です。下の全文はそのまま読めます。");
      srEl.textContent = "通信が不安定なため次の絵を表示できませんでした。下の全文はそのままお読みいただけます。";
    }

    async function runStorySequence() {
      if (destroyed || playing || currentStep !== "start") return;
      playing = true;
      showNotice("");
      if (hintTimer) {
        window.clearTimeout(hintTimer);
        hintTimer = 0;
      }
      delete glintBtn.dataset.hint;
      const mySeq = seqId;

      // Prioritize Scene 02 decode first, then Scene 03 decode
      const ready2 = ensurePageReady(2).then(() => true, () => false);
      let ready3 = null;
      ready2.then(ok => {
        if (ok && !destroyed && mySeq === seqId) {
          ready3 = ensurePageReady(3).then(() => true, () => false);
        }
      });

      // 0s: 01 dawn
      show(
        1,
        "dawn",
        "山のむこうが、ぽっ。\nおでこは、まだ、ひんやり。",
        "山のむこうが、ぽっ。朝の光が広がります。おでこは、まだ、ひんやり。"
      );

      // 3.0s: 02 first (wait BOTH pausable timer AND Scene 02 decode)
      const [ok1, img2Ok] = await Promise.all([waitPausable(3000, mySeq), ready2]);
      if (!ok1 || destroyed || mySeq !== seqId) return;
      if (!img2Ok) { handleNetworkHold(); return; }
      show(2, "first", "……おや？\nつのが、ふたつ。", "……おや？フードの上から、かたつむりのつのがふたつ。");

      // 5.8s (+2.8s): 02 found
      if (!(await waitPausable(2800, mySeq))) return;
      show(2, "found", "「えっ。いつから、\n　そこにいたの？」", "えっ。いつから、そこにいたの？フロッシュが上を見上げます。");

      // 8.6s (+2.8s): 02 crawl
      if (!(await waitPausable(2800, mySeq))) return;
      show(2, "crawl", "ゆっくり、\nゆっくり。", "かたつむりがフードの縫い目まで、ゆっくりおりてきます。");

      // 11.8s (+3.2s): 03 nose (wait BOTH pausable timer AND Scene 03 decode)
      if (!ready3) ready3 = ensurePageReady(3).then(() => true, () => false);
      const [ok4, img3Ok] = await Promise.all([waitPausable(3200, mySeq), ready3]);
      if (!ok4 || destroyed || mySeq !== seqId) return;
      if (!img3Ok) { handleNetworkHold(); return; }
      show(3, "nose", "……鼻の先まで。", "横顔に切り替わります。かたつむりが、鼻の先まで。");

      // 14.0s (+2.2s): 03 end
      if (!(await waitPausable(2200, mySeq))) return;
      enterEndState(mySeq, true);
    }

    async function runSecret() {
      if (destroyed || playing || currentStep !== "end") return;
      const mySeq = seqId;
      show(3, "secret", "よーい……", "かたつむりが殻ごと少し前へ。よーい……");

      if (!(await waitPausable(1250, mySeq))) return;
      linesEl.textContent = "「こらっ。\n　あした、だってば！」";
      srEl.textContent = "こらっ。あした、だってば！";

      if (!(await waitPausable(2600, mySeq))) return;
      enterEndState(mySeq, false);
    }

    function reset(focusGlint) {
      if (destroyed) return;
      clearPending();
      playing = false;
      showNotice("");
      pageEl.dataset.repeat = "yes";
      delete glintBtn.dataset.hint;
      show(
        1,
        "start",
        INITIAL_VERSE,
        "星空の丘の上。草には細い銀の筋が浮かんでいます。きょうこそ、朝日にいちばんのり！"
      );
      if (typeof onReset === "function") onReset(id);
      if (focusGlint) glintBtn.focus({ preventScroll: true });
    }

    // Monitor initial Scene 01 image load -> preload remaining active-orientation scenes only while inside story
    const onS1Load = () => {
      if (!destroyed) preloadActiveOrientation();
    };
    const onS1Err = () => {
      if (!destroyed) {
        showNotice("絵を読み込めませんでした。下の全文はそのまま読めます。");
      }
    };
    if (s1Img) {
      if (s1Img.complete && s1Img.naturalWidth > 0) onS1Load();
      else {
        s1Img.addEventListener("load", onS1Load, { once: true });
        s1Img.addEventListener("error", onS1Err, { once: true });
      }
    }

    // Pause when scrolled away to full text, resume cleanly when scrolled back to stage
    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const e = entries[0];
        shown = e.isIntersecting && e.intersectionRatio >= 0.35;
        syncWaiters();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    const onVisChange = () => syncWaiters();
    const onPageHide = () => pauseAllWaiters();
    const onPageShow = () => syncWaiters();
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    // Preserve state across portrait <-> landscape rotation; preload newly active orientation
    const onOrientationChange = () => {
      if (destroyed) return;
      preloadActiveOrientation();
    };
    if (typeof portraitMQ.addEventListener === "function") {
      portraitMQ.addEventListener("change", onOrientationChange);
    }

    const unbindGlint = bindSafeTap(glintBtn, () => runStorySequence());
    const unbindGuest = bindSafeTap(guestBtn, () => runSecret());

    // Initialize clean Scene 01 without firing onReset
    show(
      1,
      "start",
      INITIAL_VERSE,
      "星空の丘の上。左の山の端に細い光が瞬いています。きょうこそ、朝日にいちばんのり！"
    );
    scheduleOneTimeHint();

    return {
      getState: () => ({
        id,
        mode: "v7",
        page: currentPage,
        step: currentStep,
        playing,
        shown,
        repeat: pageEl.dataset.repeat === "yes",
        finishedFired
      }),
      triggerGlint() {
        runStorySequence();
      },
      triggerGuest() {
        runSecret();
      },
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearPending();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        if (typeof portraitMQ.removeEventListener === "function") {
          portraitMQ.removeEventListener("change", onOrientationChange);
        }
        unbindGlint();
        unbindGuest();
        chrome.destroy();
        if (s1Img) {
          s1Img.removeEventListener("load", onS1Load);
          s1Img.removeEventListener("error", onS1Err);
        }
      }
    };
  }

  /* ==========================================================================
     Frosh v7.1 Full-Stage Portrait/Landscape Picture Book ("わたしが、いちばん？")
     Partner replaced with a single small green Japanese tree frog (アマガエル).
     Canonical spec: v7_1_spec/Muse_Jiu_World_v7_1/02_UPDATE.md, source/cues.json & preview/index.html
     ========================================================================== */
  function mountFroshV7_1(hostEl, opts) {
    const {
      id = "frosh",
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToBook,
      onFallback
    } = opts || {};

    if (!hostEl || !person) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const portraitMQ = matchMedia("(max-aspect-ratio: 1/1)");
    const isPortrait = () => portraitMQ.matches;

    const SCENE_BASE = "stories/frosh_v7/";
    const FROG_BASE = "stories/frosh_v7_1/";
    const VERSION_TAG = "v=7.1";
    const withVersion = url => (typeof url === "string" && !/^data:/i.test(url))
      ? url + (url.includes("?") ? "&" : "?") + VERSION_TAG
      : url;
    const sceneSrc = name => withVersion(resolveAsset(SCENE_BASE + name));
    const frogSrc = name => withVersion(resolveAsset(FROG_BASE + name));

    function picMarkup(cls, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      return (
        '<picture class="' + cls + '">' +
          '<source media="(max-aspect-ratio:1/1)" srcset="' + sceneSrc(vFile) + '">' +
          '<img src="' + sceneSrc(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    const INITIAL_VERSE = "「きょうこそ、朝日に\n　いちばんのり！」";
    const ENDING_VERSE = "「……あしたは、\n　よこに並んでね。\n　うえは、だめだよ」";

    hostEl.innerHTML =
      '<div class="frosh71-root" data-frosh-v71="true">' +
        '<section class="frosh71-stage" data-f71="stage" aria-label="フロッシュの触れる絵本　わたしが、いちばん？">' +
          sbTopBarMarkup() +
          '<div class="frosh71-page" data-f71="page" data-page="1" data-step="start">' +
            '<div class="frosh71-sheet" data-f71="sheet-1" aria-hidden="false">' +
              picMarkup("frosh71-base-pic", "frosh-01.webp", "frosh-01-v.webp", "山の端に光がひとすじ。丘の上でフロッシュは両手を腰に当て、得意げに笑っています。", 'fetchpriority="high" decoding="async" data-f71-img="s1"') +
              '<picture class="frosh71-part-hair-01" aria-hidden="true">' +
                '<source media="(max-aspect-ratio:1/1)" srcset="' + sceneSrc("frosh-01-v-hair.webp") + '">' +
                '<img src="' + sceneSrc("frosh-01-hair.webp") + '" alt="" fetchpriority="high" decoding="async" draggable="false" data-f71-img="h1">' +
              "</picture>" +
            "</div>" +
            '<div class="frosh71-sheet" data-f71="sheet-2" aria-hidden="true">' +
              picMarkup("frosh71-base-pic", "frosh-02.webp", "frosh-02-v.webp", "フロッシュが目をまんまるにして見上げます。フードの上で、小さなアマガエルの背中が朝日にきらり。", 'loading="lazy" decoding="async" data-f71-img="s2"') +
            "</div>" +
            '<div class="frosh71-sheet" data-f71="sheet-3" aria-hidden="true">' +
              picMarkup("frosh71-base-pic", "frosh-03.webp", "frosh-03-v.webp", "鼻先のアマガエルと目を合わせて、フロッシュはにやり。", 'loading="lazy" decoding="async" data-f71-img="s3"') +
            "</div>" +
            '<div class="frosh71-poem">' +
              '<h1 class="frosh71-title" data-f71="title">わたしが、<br>いちばん？</h1>' +
              '<p class="frosh71-lines" data-f71="lines">' + INITIAL_VERSE + "</p>" +
            "</div>" +
            '<button type="button" class="frosh71-glint" data-f71="glint" aria-label="山の端の光にふれる"></button>' +
            '<button type="button" class="frosh71-guest" data-f71="guest" data-pose="sit" hidden disabled aria-label="鼻先のアマガエルと、もう一度おはなしする">' +
              '<img class="sit" src="' + frogSrc("frog-rest.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-f71-img="frog-rest">' +
              '<img class="leap" src="' + frogSrc("frog-jump.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-f71-img="frog-jump">' +
              '<img class="call" src="' + frogSrc("frog-call.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-f71-img="frog-call">' +
            "</button>" +
            '<div class="frosh71-notice" data-f71="notice" hidden></div>' +
            '<span class="frosh71-sr" data-f71="sr" aria-live="polite" aria-atomic="true"></span>' +
          "</div>" +
          sbBottomBarMarkup({ id }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = k => hostEl.querySelector('[data-f71="' + k + '"]');
    const stageEl = q("stage");
    const pageEl = q("page");
    const sheets = [q("sheet-1"), q("sheet-2"), q("sheet-3")];
    const titleEl = q("title");
    const linesEl = q("lines");
    const glintBtn = q("glint");
    const guestBtn = q("guest");
    const noticeEl = q("notice");
    const srEl = q("sr");
    const s1Img = hostEl.querySelector('[data-f71-img="s1"]');
    const s3Img = hostEl.querySelector('[data-f71-img="s3"]');

    let destroyed = false;
    let playing = false;
    let shown = true;
    let finishedFired = false;
    let hintShown = false;
    let seqId = 0;
    let currentPage = 1;
    let currentStep = "start";
    let hintTimer = 0;
    let stageObserver = null;

    const pausableWaiters = new Set();
    const visibleWaiters = new Set();
    const decodeCache = new Map();

    function isActiveView() {
      return !destroyed && shown && document.visibilityState !== "hidden";
    }

    function pauseAllWaiters() {
      const now = performance.now();
      pausableWaiters.forEach(w => {
        if (w.timer) {
          window.clearTimeout(w.timer);
          w.timer = 0;
          w.remaining = Math.max(0, w.remaining - (now - w.since));
        }
      });
    }

    function syncWaiters() {
      if (destroyed) return;
      const active = isActiveView();
      if (!active) {
        pauseAllWaiters();
        return;
      }
      const now = performance.now();
      pausableWaiters.forEach(w => {
        if (!w.timer) {
          w.since = now;
          w.timer = window.setTimeout(() => {
            w.timer = 0;
            pausableWaiters.delete(w);
            w.resolve(!destroyed && w.mySeq === seqId);
          }, w.remaining);
        }
      });
      if (visibleWaiters.size > 0) {
        const list = Array.from(visibleWaiters);
        visibleWaiters.clear();
        list.forEach(fn => fn(true));
      }
    }

    function clearPending() {
      seqId++;
      if (hintTimer) {
        window.clearTimeout(hintTimer);
        hintTimer = 0;
      }
      pausableWaiters.forEach(w => {
        if (w.timer) window.clearTimeout(w.timer);
        w.resolve(false);
      });
      pausableWaiters.clear();
      if (visibleWaiters.size > 0) {
        const list = Array.from(visibleWaiters);
        visibleWaiters.clear();
        list.forEach(fn => fn(false));
      }
    }

    function waitPausable(ms, mySeq) {
      if (destroyed || mySeq !== seqId) return Promise.resolve(false);
      return new Promise(resolve => {
        const waiter = { remaining: ms, since: 0, timer: 0, mySeq, resolve };
        pausableWaiters.add(waiter);
        syncWaiters();
      });
    }

    function waitUntilActiveView(mySeq) {
      if (destroyed || mySeq !== seqId) return Promise.resolve(false);
      if (isActiveView()) return Promise.resolve(true);
      return new Promise(resolve => {
        const cb = ok => resolve(ok && !destroyed && mySeq === seqId);
        visibleWaiters.add(cb);
      });
    }

    function decodeUrlOnce(url) {
      if (decodeCache.has(url)) return decodeCache.get(url);
      const p = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (typeof img.decode === "function") {
            img.decode().then(() => resolve(url), () => resolve(url));
          } else {
            resolve(url);
          }
        };
        img.onerror = () => {
          decodeCache.delete(url);
          reject(new Error("Image load failed: " + url));
        };
        img.src = url;
      });
      decodeCache.set(url, p);
      return p;
    }

    function urlsForPage(pageNum, portrait) {
      const suf = portrait ? "-v" : "";
      if (pageNum === 1) {
        return [sceneSrc("frosh-01" + suf + ".webp"), sceneSrc("frosh-01" + suf + "-hair.webp")];
      }
      if (pageNum === 2) {
        return [
          sceneSrc("frosh-02" + suf + ".webp"),
          frogSrc("frog-rest.webp"),
          frogSrc("frog-call.webp"),
          frogSrc("frog-jump.webp")
        ];
      }
      return [
        sceneSrc("frosh-03" + suf + ".webp"),
        frogSrc("frog-rest.webp"),
        frogSrc("frog-call.webp")
      ];
    }

    function ensurePageReady(pageNum) {
      const list = urlsForPage(pageNum, isPortrait());
      return Promise.all(list.map(u => decodeUrlOnce(u)));
    }

    function preloadActiveOrientation() {
      const portrait = isPortrait();
      const all = new Set([
        ...urlsForPage(1, portrait),
        ...urlsForPage(2, portrait),
        ...urlsForPage(3, portrait)
      ]);
      all.forEach(u => decodeUrlOnce(u).catch(() => {}));
    }

    function announce(text) {
      if (!srEl || !text) return;
      srEl.textContent = text;
    }

    function showNotice(msg) {
      if (!noticeEl) return;
      if (!msg) {
        noticeEl.textContent = "";
        noticeEl.hidden = true;
      } else {
        noticeEl.textContent = msg;
        noticeEl.hidden = false;
      }
    }

    function scheduleOneTimeHint() {
      if (hintShown || destroyed || reducedMotion.matches) return;
      if (hintTimer) window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => {
        hintTimer = 0;
        if (destroyed || hintShown || playing || currentStep !== "start") return;
        if (!isActiveView()) {
          scheduleOneTimeHint();
          return;
        }
        hintShown = true;
        glintBtn.dataset.hint = "pulse";
      }, 4500);
    }

    function show(n, step, words, srText) {
      currentPage = n;
      currentStep = step;
      pageEl.dataset.page = String(n);
      pageEl.dataset.step = step;
      stageEl.classList.toggle("is-day", n !== 1);
      sheets.forEach((el, i) => el.setAttribute("aria-hidden", String(i + 1 !== n)));
      titleEl.hidden = step !== "start";
      glintBtn.disabled = step !== "start";
      glintBtn.hidden = n !== 1;
      guestBtn.hidden = (n === 1 && pageEl.dataset.repeat !== "yes");
      guestBtn.dataset.pose = step === "leap" ? "leap" : (step === "first" || step === "reply") ? "call" : "sit";
      guestBtn.disabled = step !== "end";
      chrome.setEnded(["end", "secret", "reply", "retort"].includes(step));
      linesEl.textContent = words;
      if (srText) announce(srText);
    }

    function confirmFinishedOnce(mySeq) {
      if (destroyed || finishedFired || mySeq !== seqId) return;
      if (currentPage !== 3 || currentStep !== "end") return;
      if (!isActiveView()) return;
      if (s3Img && !(s3Img.complete && s3Img.naturalWidth > 0)) return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      // Fire existing completion handler strictly once; do NOT also dispatch frosh:complete (02_UPDATE.md).
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function enterEndState(mySeq, shouldConfirmFinish, srOverride) {
      show(
        3,
        "end",
        ENDING_VERSE,
        srOverride || "「……あしたは、よこに並んでね。うえは、だめだよ」鼻先のアマガエルと目を合わせて、フロッシュはにやり。"
      );
      playing = false;
      showNotice("");

      if (shouldConfirmFinish && !finishedFired) {
        const imgReady = (s3Img && s3Img.complete && s3Img.naturalWidth > 0)
          ? Promise.resolve(true)
          : ensurePageReady(3).then(() => true, () => false);

        Promise.all([imgReady, waitUntilActiveView(mySeq)]).then(([imgOk, visOk]) => {
          if (!imgOk || !visOk || destroyed || mySeq !== seqId || currentPage !== 3 || currentStep !== "end") return;
          requestAnimationFrame(() => {
            if (destroyed || mySeq !== seqId) return;
            requestAnimationFrame(() => {
              if (destroyed || mySeq !== seqId) return;
              confirmFinishedOnce(mySeq);
            });
          });
        });
      }
    }

    function handleNetworkHold() {
      playing = false;
      if (currentPage === 1) {
        show(1, "start", INITIAL_VERSE);
      } else if (currentPage === 2) {
        show(2, "found", "「えっ。きみ、いつから\n　乗ってたの？」");
        chrome.setReplayVisible(true);
      }
      showNotice("絵の読み込みが途中です。下の全文はそのまま読めます。");
      announce("通信が不安定なため次の絵を表示できませんでした。下の全文はそのままお読みいただけます。");
    }

    async function runStorySequence() {
      if (destroyed || playing || currentStep !== "start") return;
      playing = true;
      showNotice("");
      if (hintTimer) {
        window.clearTimeout(hintTimer);
        hintTimer = 0;
      }
      delete glintBtn.dataset.hint;
      const mySeq = seqId;

      const ready2 = ensurePageReady(2).then(() => true, () => false);
      let ready3 = null;
      ready2.then(ok => {
        if (ok && !destroyed && mySeq === seqId) {
          ready3 = ensurePageReady(3).then(() => true, () => false);
        }
      });

      // 0ms: 01 dawn
      show(
        1,
        "dawn",
        "山のむこうが、ぽっ。\nおでこは、まだ、ひんやり。",
        "山のむこうが、ぽっ。おでこは、まだ、ひんやり。"
      );

      // 2400ms: 01 boast
      if (!(await waitPausable(2400, mySeq))) return;
      show(1, "boast", "「いっちばー……」", "「いっちばー……」");

      // 3500ms (+1100ms): 02 first (wait BOTH pausable timer AND Scene 02 + frog assets decode)
      const [ok2, img2Ok] = await Promise.all([waitPausable(1100, mySeq), ready2]);
      if (!ok2 || destroyed || mySeq !== seqId) return;
      if (!img2Ok) { handleNetworkHold(); return; }
      show(2, "first", "「けろっ」", "「けろっ」。フードの上から、小さなアマガエルの声。");

      // 4700ms (+1200ms): 02 lit
      if (!(await waitPausable(1200, mySeq))) return;
      show(2, "lit", "頭の上で、\nみどりの背中が、きらり。", "頭の上で、みどりの背中が、きらり。");

      // 7500ms (+2800ms): 02 found
      if (!(await waitPausable(2800, mySeq))) return;
      show(2, "found", "「えっ。きみ、いつから\n　乗ってたの？」", "「えっ。きみ、いつから乗ってたの？」");

      // 10000ms (+2500ms): 02 leap (or skip mid-air leap directly to landing scene under reduced motion)
      if (!(await waitPausable(2500, mySeq))) return;
      if (!ready3) ready3 = ensurePageReady(3).then(() => true, () => false);

      if (reducedMotion.matches) {
        const img3Ok = await ready3;
        if (destroyed || mySeq !== seqId) return;
        if (!img3Ok) { handleNetworkHold(); return; }
      } else {
        show(2, "leap", "ぴょん。", "ぴょん。");
        // 10520ms (+520ms): 03 nose (wait BOTH 520ms leap duration AND Scene 03 decode)
        const [ok3, img3Ok] = await Promise.all([waitPausable(520, mySeq), ready3]);
        if (!ok3 || destroyed || mySeq !== seqId) return;
        if (!img3Ok) { handleNetworkHold(); return; }
      }

      show(3, "nose", "鼻の先に、ぴとっ。", "鼻の先に、ぴとっ。横顔に切り替わります。");

      // 12700ms (+2180ms): 03 end
      if (!(await waitPausable(2180, mySeq))) return;
      enterEndState(mySeq, true);
    }

    async function runSecret() {
      if (destroyed || playing || currentStep !== "end") return;
      const mySeq = seqId;
      show(3, "secret", "「よーい……」", "「よーい……」");

      if (!(await waitPausable(950, mySeq))) return;
      show(3, "reply", "「けろっ！」", "のどがふくらんで、「けろっ！」");

      if (!(await waitPausable(850, mySeq))) return;
      show(3, "retort", "「まだ、どんって\n　言ってないよ！」", "「まだ、どんって言ってないよ！」");

      if (!(await waitPausable(2450, mySeq))) return;
      enterEndState(mySeq, false, "「……あしたは、よこに並んでね。うえは、だめだよ」");
    }

    function reset(focusGlint) {
      if (destroyed) return;
      clearPending();
      playing = false;
      showNotice("");
      pageEl.dataset.repeat = "yes";
      delete glintBtn.dataset.hint;
      show(
        1,
        "start",
        INITIAL_VERSE,
        "星空の丘の上。フードの後ろから小さな緑色が少しだけのぞいています。「きょうこそ、朝日にいちばんのり！」"
      );
      if (typeof onReset === "function") onReset(id);
      if (focusGlint) glintBtn.focus({ preventScroll: true });
    }

    const onS1Load = () => {
      if (!destroyed) preloadActiveOrientation();
    };
    const onS1Err = () => {
      if (!destroyed) {
        showNotice("絵を読み込めませんでした。下の全文はそのまま読めます。");
        announce("絵を読み込めませんでした。下の全文はそのままお読みいただけます。");
      }
    };
    if (s1Img) {
      if (s1Img.complete && s1Img.naturalWidth > 0) onS1Load();
      else {
        s1Img.addEventListener("load", onS1Load, { once: true });
        s1Img.addEventListener("error", onS1Err, { once: true });
      }
    }

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const e = entries[0];
        shown = e.isIntersecting && e.intersectionRatio >= 0.35;
        syncWaiters();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    const onVisChange = () => syncWaiters();
    const onPageHide = () => pauseAllWaiters();
    const onPageShow = () => syncWaiters();
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    const onOrientationChange = () => {
      if (destroyed) return;
      preloadActiveOrientation();
    };
    if (typeof portraitMQ.addEventListener === "function") {
      portraitMQ.addEventListener("change", onOrientationChange);
    }

    const unbindGlint = bindSafeTap(glintBtn, () => runStorySequence());
    const unbindGuest = bindSafeTap(guestBtn, () => runSecret());

    show(
      1,
      "start",
      INITIAL_VERSE,
      "星空の丘の上。左の山の端に細い光が瞬いています。「きょうこそ、朝日にいちばんのり！」"
    );
    scheduleOneTimeHint();

    return {
      getState: () => ({
        id,
        mode: "v7.1",
        page: currentPage,
        step: currentStep,
        pose: guestBtn.dataset.pose,
        playing,
        shown,
        repeat: pageEl.dataset.repeat === "yes",
        finishedFired
      }),
      triggerGlint() {
        runStorySequence();
      },
      triggerGuest() {
        runSecret();
      },
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearPending();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        if (typeof portraitMQ.removeEventListener === "function") {
          portraitMQ.removeEventListener("change", onOrientationChange);
        }
        unbindGlint();
        unbindGuest();
        chrome.destroy();
        if (s1Img) {
          s1Img.removeEventListener("load", onS1Load);
          s1Img.removeEventListener("error", onS1Err);
        }
      }
    };
  }

  /* ==========================================================================
     Tsuyu v8 Full-Stage Portrait/Landscape Picture Book ("雨がやんだのは、どこ？")
     Canonical spec: v8_spec/Muse_Jiu_World_v8/02_IMPLEMENTATION.md, source/cues.json & preview/index.html
     ========================================================================== */
  function mountTsuyuV8(hostEl, opts) {
    const {
      id = "tsuyu",
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToBook,
      onFallback
    } = opts || {};

    if (!hostEl || !person) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const tall = matchMedia("(max-aspect-ratio: 1/1)");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const BASE = "stories/tsuyu_v8/";
    const VERSION_TAG = "v=8";
    const withVersion = url => (typeof url === "string" && !/^data:/i.test(url))
      ? url + (url.includes("?") ? "&" : "?") + VERSION_TAG
      : url;
    const t8Src = name => withVersion(resolveAsset(BASE + name));

    function picMarkup(pageNum, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      const defer = pageNum > 1;
      const srcsetAttr = defer ? "data-srcset" : "srcset";
      const srcAttr = defer ? "data-src" : "src";
      return (
        '<picture class="tsuyu8-pic" data-t8="pic-' + pageNum + '" aria-hidden="' + (pageNum === 1 ? "false" : "true") + '">' +
          '<source media="(max-aspect-ratio:1/1)" ' + srcsetAttr + '="' + t8Src(vFile) + '">' +
          '<img ' + srcAttr + '="' + t8Src(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    const dropletSvg =
      '<svg viewBox="0 0 40 56" aria-hidden="true" focusable="false">' +
        '<defs><linearGradient id="tsuyu8-water-grad" x2=".35" y2="1">' +
          '<stop stop-color="#fff9d3"/>' +
          '<stop offset=".56" stop-color="#78c0c8"/>' +
          '<stop offset=".8" stop-color="#c7e6e1"/>' +
          '<stop offset="1" stop-color="#fff5c8"/>' +
        "</linearGradient></defs>" +
        '<path fill="url(#tsuyu8-water-grad)" stroke="#fffeee" stroke-width="1.5" d="M20 1C18 13 2 23 2 35a18 18 0 0 0 36 0C38 23 22 13 20 1Z"/>' +
        '<path d="M9 35Q9 30 15 24" stroke="#fffefa" stroke-width="4" stroke-linecap="round" fill="none"/>' +
        '<circle cx="28" cy="43" r="3" fill="white"/>' +
      "</svg>";

    const INITIAL_VERSE = "梅雨が歌うのは、\nどしゃぶりの日だけ。";
    const BOAT_END_LABEL = "紙舟にふれて、四番をもう一度きく";

    // Canonical cues from v8_spec/Muse_Jiu_World_v8/source/cues.json
    const SCRIPT = [
      [0, 1, "roof", "葉っぱの屋根に、ざああああ。\nこれなら、だいじょうぶ。"],
      [3300, 1, "breath", "すうっ。"],
      [5100, 2, "row", "一番は、舟をこぐ歌。"],
      [7500, 2, "sea", "二番は、舟で、\n海へ出る歌。"],
      [10200, 2, "crest", "三番の、大きな波を、\nぐうんとこえたところで。"],
      [13600, 2, "drop", "ぱた。"],
      [15100, 2, "voice", "青い空に、梅雨の声が、\nひとりで、ながあく。"],
      [18300, 3, "blush", "「……歌のどこから、\n　雨、やんでたの？」"],
      [22100, 3, "again", "もう一度、すうっと\n息をすって。"],
      [24800, 4, "home", "四番は、舟で、\nおうちへ帰る歌。"],
      [28400, 4, "end", "四番は、舟で、\nおうちへ帰る歌。"]
    ];

    const FOURTH = [
      [0, 76, 520],
      [520, 74, 510],
      [1040, 71, 520],
      [1560, 69, 420],
      [1980, 67, 1480]
    ];
    const SONG = [
      [5100, 67, 550],
      [5670, 69, 490],
      [6170, 71, 1120],
      [7500, 71, 580],
      [8100, 74, 520],
      [8640, 76, 1230],
      [10200, 74, 550],
      [10750, 76, 570],
      [11320, 79, 800],
      [12120, 81, 650],
      [12770, 79, 4300],
      [13600, 91, 260, 0.038],
      ...FOURTH.map(([a, b, c]) => [24800 + a, b, c])
    ];

    hostEl.innerHTML =
      '<div class="tsuyu8-root" data-tsuyu-v8="true">' +
        '<section class="tsuyu8-stage" data-t8="stage" aria-label="梅雨の触れる絵本　雨がやんだのは、どこ？">' +
          sbTopBarMarkup({ soundAttr: 'data-t8="sound"', soundLabelAttr: 'data-t8="sound-label"' }) +
          '<div class="tsuyu8-page" data-t8="page" data-page="1" data-step="start">' +
            picMarkup(1, "tsuyu-01.webp", "tsuyu-01-v.webp", "大きな葉の屋根の下。金色のふち飾りをつけた梅雨が、胸に両手を寄せて空をうかがっています。", 'fetchpriority="high" decoding="async" data-t8-img="s1"') +
            picMarkup(2, "tsuyu-02.webp", "tsuyu-02-v.webp", "目を閉じて、波を越える舟の歌を歌う梅雨。", 'loading="lazy" decoding="async" data-t8-img="s2"') +
            picMarkup(3, "tsuyu-03.webp", "tsuyu-03-v.webp", "青空の下、梅雨は目をまるくして、赤くなったほっぺに両手を当てます。", 'loading="lazy" decoding="async" data-t8-img="s3"') +
            picMarkup(4, "tsuyu-04.webp", "tsuyu-04-v.webp", "梅雨は晴れた空に向かって、もう一度、歌い出しました。", 'loading="lazy" decoding="async" data-t8-img="s4"') +
            '<canvas class="tsuyu8-canvas" data-t8="canvas" aria-hidden="true"></canvas>' +
            '<div class="tsuyu8-poem">' +
              '<h1 class="tsuyu8-title" data-t8="title">雨がやんだのは、<br>どこ？</h1>' +
              '<p class="tsuyu8-lines" data-t8="lines" aria-live="polite" aria-atomic="true">' + INITIAL_VERSE + "</p>" +
            "</div>" +
            '<button type="button" class="tsuyu8-tip" data-t8="tip" aria-label="葉のしずくにふれて、お話をはじめる">' +
              dropletSvg +
              '<span class="tsuyu8-hint">ここから</span>' +
            "</button>" +
            '<button type="button" class="tsuyu8-boat" data-t8="boat" hidden disabled aria-hidden="true">' +
              '<img src="' + t8Src("boat.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-t8-img="boat">' +
            "</button>" +
            '<div class="tsuyu8-notice" data-t8="notice" hidden></div>' +
          "</div>" +
          sbBottomBarMarkup({ id }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });
    const q = k => hostEl.querySelector('[data-t8="' + k + '"]');
    const stageEl = q("stage");
    const pageEl = q("page");
    const pictures = [q("pic-1"), q("pic-2"), q("pic-3"), q("pic-4")];
    const canvas = q("canvas");
    const ctx = canvas.getContext("2d");
    const titleEl = q("title");
    const verseEl = q("lines");
    const tipBtn = q("tip");
    const boatBtn = q("boat");
    const soundBtn = q("sound");
    const soundLabel = q("sound-label");
    const noticeEl = q("notice");
    const s1Img = hostEl.querySelector('[data-t8-img="s1"]');
    const s4Img = hostEl.querySelector('[data-t8-img="s4"]');

    let destroyed = false;
    let shown = true;
    let t = -1;
    let echo = -1;
    let step = "start";
    let currentPage = 1;
    let frame = 0;
    let previous = null;
    let lastPaint = -100;
    let finishedFired = false;
    let holdForError = false;
    let boatPlayCount = 0;

    let ac = null;
    let gain = null;
    let rain = null;
    let audible = false;

    let stageObserver = null;
    let pageResizeObserver = null;

    const urlState = new Map();
    const decodeCache = new Map();

    const clamp = n => Math.min(1, Math.max(0, n));
    const mix = (a, b, z) => a + (b - a) * clamp(z);
    const weather = () => 1 - clamp((t - 7700) / 5100);
    const isActiveView = () => !destroyed && shown && !document.hidden;

    const rainSeeds = Array.from({ length: 280 }, () => [Math.random(), Math.random(), Math.random()]);

    function showNotice(msg) {
      if (!noticeEl) return;
      if (!msg) {
        noticeEl.textContent = "";
        noticeEl.hidden = true;
      } else {
        noticeEl.textContent = msg;
        noticeEl.hidden = false;
      }
    }

    function urlsForPage(pageNum, portrait) {
      const suf = portrait ? "-v" : "";
      const list = [t8Src("tsuyu-0" + pageNum + suf + ".webp")];
      if (pageNum === 2 || pageNum === 4) {
        list.push(t8Src("boat.webp"));
      }
      return list;
    }

    function decodeUrlOnce(url) {
      if (decodeCache.has(url)) return decodeCache.get(url);
      urlState.set(url, "loading");
      const p = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          const done = () => {
            urlState.set(url, "ok");
            resolve(url);
          };
          if (typeof img.decode === "function") {
            img.decode().then(done, done);
          } else {
            done();
          }
        };
        img.onerror = () => {
          urlState.set(url, "err");
          decodeCache.delete(url);
          reject(new Error("Image load failed: " + url));
        };
        img.src = url;
      });
      decodeCache.set(url, p);
      return p;
    }

    function attachPagePicture(pageNum) {
      const pic = pictures[pageNum - 1];
      if (!pic) return;
      const srcEl = pic.querySelector("source[data-srcset]");
      if (srcEl) {
        srcEl.setAttribute("srcset", srcEl.getAttribute("data-srcset"));
        srcEl.removeAttribute("data-srcset");
      }
      const imgEl = pic.querySelector("img[data-src]");
      if (imgEl) {
        imgEl.setAttribute("src", imgEl.getAttribute("data-src"));
        imgEl.removeAttribute("data-src");
      }
    }

    function pageLoadStatus(pageNum) {
      attachPagePicture(pageNum);
      const urls = urlsForPage(pageNum, tall.matches);
      let anyLoading = false;
      for (const u of urls) {
        const st = urlState.get(u);
        if (st === "err") return "err";
        if (st !== "ok") {
          anyLoading = true;
          if (!decodeCache.has(u)) {
            decodeUrlOnce(u).catch(() => {});
          }
        }
      }
      return anyLoading ? "loading" : "ok";
    }

    let preloadToken = 0;
    function preloadActiveOrientation() {
      const myToken = ++preloadToken;
      const portrait = tall.matches;
      const order = [2, 3, 4];
      const stepNext = idx => {
        if (destroyed || myToken !== preloadToken || idx >= order.length) return;
        const pageNum = order[idx];
        attachPagePicture(pageNum);
        const urls = urlsForPage(pageNum, portrait);
        Promise.all(urls.map(u => (urlState.get(u) === "ok" ? Promise.resolve(u) : decodeUrlOnce(u).catch(() => null))))
          .then(() => stepNext(idx + 1));
      };
      stepNext(0);
    }

    function initSound() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("No AudioContext");
      ac = new AudioCtx();
      gain = ac.createGain();
      gain.gain.value = 0;
      gain.connect(ac.destination);
      const buffer = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      const filter = ac.createBiquadFilter();
      src.buffer = buffer;
      src.loop = true;
      filter.type = "lowpass";
      filter.frequency.value = 2250;
      rain = ac.createGain();
      rain.gain.value = 0.13 * weather();
      src.connect(filter).connect(rain).connect(gain);
      src.start();
    }

    function closeSound() {
      if (!ac) return;
      const prev = ac;
      ac = null;
      gain = null;
      rain = null;
      try {
        prev.close().catch(() => {});
      } catch {}
    }

    function note(midi, ms, vol = 0.076) {
      if (!audible || !ac || !gain || destroyed || !isActiveView()) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      const now = ac.currentTime;
      const len = ms / 1000;
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.00001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.055);
      g.gain.exponentialRampToValueAtTime(vol * 0.63, now + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.00001, now + len);
      o.connect(g).connect(gain);
      o.start();
      o.stop(now + len + 0.01);
    }

    function playBetween(score, a, b) {
      for (const [time, m, d, v] of score) {
        if (a < time && time <= b && b - time < d) {
          note(m, Math.max(110, d - (b - time)), v);
        }
      }
    }

    function ripple(x, y, z, w) {
      if (z < 0 || z > 1 || !ctx) return;
      ctx.save();
      ctx.strokeStyle = "rgba(255,254,226," + (1 - z) + ")";
      ctx.lineWidth = Math.max(1, w * 0.017);
      ctx.beginPath();
      ctx.ellipse(x, y, (0.15 + z) * w, (0.15 + z) * w * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function paint(now) {
      if (destroyed || !ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const v = tall.matches;
      const still = reduce.matches;
      const time = still ? 0 : now;
      if (!w || !h) return;

      ctx.clearRect(0, 0, w, h);

      // 1. Rain (outside leaf shelter only; fades from 7.7s to 12.8s, gone at 12.8s+)
      const density = weather();
      if (density > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h * 0.95);
        ctx.clip();
        const tint = ctx.createLinearGradient(0, 0, w * 0.8, 0);
        tint.addColorStop(0, "rgba(75,130,156," + (0.15 * density) + ")");
        tint.addColorStop(1, "rgba(60,92,118,0)");
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, w, h);
        for (const [a, b, c] of rainSeeds) {
          const y = (b + time * (0.0007 + c * 0.00055)) % 1;
          const x = (a - y * 0.19 + 1) % 1;
          if (v ? (x > 0.22 && y > 0.36 && y < 0.86) : (x > 0.31 && y < 0.86)) continue;
          const length = (0.016 + c * 0.033) * h;
          ctx.strokeStyle = "rgba(255,255,249," + (density * (0.32 + c * 0.49)) + ")";
          ctx.lineWidth = Math.max(1, 0.0011 * w);
          ctx.beginPath();
          ctx.moveTo(x * w, y * h);
          ctx.lineTo(x * w - length * 0.27, y * h + length);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Voice ribbon from Tsuyu's mouth (02: 5.1s - 18.3s; landscape 66.2/41.4, portrait 53.9/66)
      if (t >= 5100 && t < 18300) {
        ctx.save();
        const u = clamp((t - 5100) / 7100);
        const length = still ? 1 : 0.06 + 0.94 * u;
        ctx.beginPath();
        ctx.moveTo(w * (v ? 0.539 : 0.662), h * (v ? 0.66 : 0.414));
        if (v) {
          ctx.bezierCurveTo(0.35 * w, 0.67 * h, 0.24 * w, 0.56 * h, 0.01 * w, 0.605 * h);
        } else {
          ctx.bezierCurveTo(0.5 * w, 0.355 * h, 0.4 * w, 0.73 * h, 0.012 * w, 0.53 * h);
        }
        ctx.setLineDash([length * w * 1.1, w * 2]);
        ctx.lineCap = "round";
        ctx.shadowColor = "#9c612073";
        ctx.shadowBlur = 1;
        ctx.shadowOffsetY = 2;
        ctx.strokeStyle = "#ffdf98";
        ctx.lineWidth = w * (v ? 0.007 : 0.0038);
        ctx.stroke();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = "#fffde9";
        ctx.lineWidth = w * (v ? 0.004 : 0.002);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Single last droplet from leaf tip (02: falls 13.08s - 13.6s, ripple 13.6s - 15.0s)
      if (t >= 5100 && t < 15000) {
        const s = clamp((t - 13080) / 520);
        const x = v ? 0.0478 : 0.301;
        const y = v ? 0.6945 : 0.46;
        const target = v ? 0.931 : 0.901;
        if (t < 13600 && !still) {
          tipBtn.style.top = (100 * mix(y, target - (v ? 0.041 : 0.051), s * s)) + "%";
        } else {
          tipBtn.style.top = "";
        }
        if (t >= 13600) {
          ripple(x * w, target * h, still ? 0.48 : (t - 13600) / 1400, w * (v ? 0.14 : 0.096));
        }
      } else {
        tipBtn.style.top = "";
      }

      // 4. Paper boat (02 outbound over wave crest; 04 reversed return to shore; 4 ripples on post-end press)
      if (!boatBtn.hidden) {
        const home = t >= 24800;
        const progress = home ? clamp((t - 24800) / 3600) : clamp((t - 5100) / 8100);
        const z = still ? (home ? 1 : (t < 10200 ? 0.19 : 0.52)) : progress;
        const crest = (home || still) ? 0 : Math.pow(Math.sin(clamp((z - 0.6) / 0.4) * Math.PI), 2);
        let x = home ? mix(v ? 0.11 : 0.065, v ? 0.18 : 0.29, z) : mix(v ? 0.39 : 0.322, v ? 0.117 : 0.08, z / 0.8);
        if (!home && z > 0.8) x = mix(x, v ? -0.09 : -0.045, (z - 0.8) / 0.2);
        let y = home ? (v ? 0.867 : 0.889) : mix(v ? 0.931 : 0.907, v ? 0.895 : 0.864, z) - crest * (v ? 0.124 : 0.18);
        const a = still ? 0 : Math.sin(time / 310);
        y += a * 0.0022;
        boatBtn.style.left = (x * 100) + "%";
        boatBtn.style.top = (y * 100) + "%";
        boatBtn.style.setProperty("--tilt", (a * 2 + crest * (0.815 - z) * 150) + "deg");
        if (echo >= 0) {
          for (let i = 0; i < 4; i++) {
            ripple(w * x, h * y, still ? 0.47 : (echo - i * 550) / 1860, w * (v ? 0.158 : 0.105));
          }
        }
      }
    }

    function resize() {
      if (destroyed) return;
      const cw = pageEl.clientWidth;
      const ch = pageEl.clientHeight;
      if (!cw || !ch) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2, 1900 / Math.max(cw, ch));
      canvas.width = Math.round(cw * scale);
      canvas.height = Math.round(ch * scale);
      paint(performance.now());
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || step !== "end" || !isActiveView()) return;
      const s4Ready = (s4Img && s4Img.complete && s4Img.naturalWidth > 0) || pageLoadStatus(4) === "ok";
      if (!s4Ready) return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      // Fire existing site completion strictly once; do NOT also dispatch tsuyu:complete (02_IMPLEMENTATION.md).
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function show(n, key, words) {
      attachPagePicture(n);
      const changed = step !== key;
      step = key;
      currentPage = n;
      pageEl.dataset.page = String(n);
      pageEl.dataset.step = key;
      pictures.forEach((p, i) => p.setAttribute("aria-hidden", String(i + 1 !== n)));
      titleEl.hidden = key !== "start";

      tipBtn.disabled = key !== "start";
      tipBtn.setAttribute("aria-hidden", String(tipBtn.disabled));
      tipBtn.hidden = n > 2 || t >= 13600;

      boatBtn.hidden = n !== 2 && n !== 4;
      boatBtn.disabled = key !== "end";
      boatBtn.setAttribute("aria-hidden", String(boatBtn.disabled));
      // Hide the 4th-verse interactive action name from screen readers until the very end (02_IMPLEMENTATION.md)
      if (key === "end") {
        boatBtn.setAttribute("aria-label", BOAT_END_LABEL);
      } else {
        boatBtn.removeAttribute("aria-label");
      }

      chrome.setEnded(key === "end");
      if (holdForError) chrome.setReplayVisible(true);
      if (verseEl.textContent !== words) verseEl.textContent = words;

      if (changed && key === "end") {
        confirmFinishedOnce();
      }
    }

    function animate(now) {
      frame = 0;
      if (destroyed || !isActiveView()) {
        previous = null;
        return;
      }

      const rawDt = previous === null ? 0 : Math.max(0, now - previous);
      const dt = Math.min(rawDt, 100);
      previous = now;

      if (t >= 0 && step !== "end" && !holdForError) {
        const old = t;
        let nextT = t + dt;

        // Gate scene transitions on active-orientation image decode (smooth Slow 3G & error hold)
        let blocked = false;
        let gateBoundary = 0;
        let targetPage = 0;
        if (old < 5100 && nextT >= 5100) {
          gateBoundary = 5100;
          targetPage = 2;
        } else if (old < 18300 && nextT >= 18300) {
          gateBoundary = 18300;
          targetPage = 3;
        } else if (old < 24800 && nextT >= 24800) {
          gateBoundary = 24800;
          targetPage = 4;
        }

        if (targetPage) {
          const st = pageLoadStatus(targetPage);
          if (st === "err") {
            holdForError = true;
            blocked = true;
            nextT = gateBoundary - 1;
            chrome.setReplayVisible(true);
            showNotice("絵の読み込みが途中です。下の全文はそのまま読めます。");
            if (ac && rain) rain.gain.setTargetAtTime(0, ac.currentTime, 0.08);
          } else if (st !== "ok") {
            blocked = true;
            nextT = gateBoundary - 1;
          }
        }

        t = nextT;
        if (!blocked) {
          playBetween(SONG, old, t);
          let activeCue = SCRIPT[0];
          for (const c of SCRIPT) {
            if (c[0] <= t) activeCue = c;
          }
          const [, n, key, words] = activeCue;
          if (step !== key) show(n, key, words);
          else if (key === "end" && !finishedFired) confirmFinishedOnce();
          if (ac && rain) rain.gain.setTargetAtTime(weather() * 0.13, ac.currentTime, 0.06);
        }
      }

      if (echo >= 0) {
        const oldEcho = echo;
        echo += dt;
        playBetween(FOURTH, oldEcho, echo);
        if (echo >= 3600) echo = -1;
      }

      if (now - lastPaint >= 32 || step === "end") {
        paint(now);
        lastPaint = now;
      }

      const needsLoop = !holdForError && (
        (t >= 0 && step !== "end") ||
        echo >= 0 ||
        (!reduce.matches && step === "start")
      );
      if (needsLoop) {
        frame = window.setTimeout(() => animate(performance.now()), 33);
      } else {
        paint(now);
        previous = null;
      }
    }

    function sync() {
      if (destroyed) return;
      if (frame) {
        window.clearTimeout(frame);
        frame = 0;
      }
      if (!isActiveView()) {
        previous = null;
        if (ac) ac.suspend().catch(() => {});
        return;
      }
      if (audible) {
        if (!ac) {
          try {
            initSound();
            gain.gain.setTargetAtTime(1, ac.currentTime, 0.03);
          } catch {}
        }
        if (ac) ac.resume().catch(() => {});
      }
      if (step === "end" && !finishedFired) {
        confirmFinishedOnce();
      }
      previous = performance.now();
      frame = window.setTimeout(() => animate(performance.now()), 33);
    }

    async function onSoundClick() {
      if (destroyed) return;
      try {
        if (!ac) initSound();
        audible = !audible;
        gain.gain.setTargetAtTime(audible ? 1 : 0, ac.currentTime, 0.025);
        soundBtn.setAttribute("aria-pressed", String(audible));
        soundBtn.setAttribute("aria-label", audible ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます");
        if (soundLabel) soundLabel.textContent = audible ? "on" : "off";
        if (audible && isActiveView()) {
          await ac.resume();
        }
      } catch {
        audible = false;
        soundBtn.setAttribute("aria-pressed", "false");
        soundBtn.hidden = true;
      }
    }

    function startStory() {
      if (destroyed || step !== "start") return;
      holdForError = false;
      showNotice("");
      preloadActiveOrientation();
      t = 0;
      show(SCRIPT[0][1], SCRIPT[0][2], SCRIPT[0][3]);
      sync();
    }

    function triggerBoat() {
      if (destroyed || step !== "end" || echo >= 0) return;
      boatPlayCount++;
      echo = 0;
      note(76, 520);
      sync();
    }

    function reset(focusTip) {
      if (destroyed) return;
      if (frame) {
        window.clearTimeout(frame);
        frame = 0;
      }
      t = -1;
      echo = -1;
      holdForError = false;
      previous = null;
      showNotice("");
      // Stop any in-progress notes/rain cleanly before restarting (02_IMPLEMENTATION.md)
      closeSound();
      if (audible && isActiveView()) {
        try {
          initSound();
          gain.gain.setTargetAtTime(1, ac.currentTime, 0.03);
        } catch {}
      }
      show(1, "start", INITIAL_VERSE);
      if (typeof onReset === "function") onReset(id);
      if (focusTip) tipBtn.focus({ preventScroll: true });
      paint(performance.now());
      sync();
    }

    const onS1Load = () => {
      if (destroyed) return;
      const u = t8Src("tsuyu-01" + (tall.matches ? "-v" : "") + ".webp");
      urlState.set(u, "ok");
      preloadActiveOrientation();
    };
    const onS1Err = () => {
      if (destroyed) return;
      showNotice("絵を読み込めませんでした。下の全文はそのまま読めます。");
    };
    if (s1Img) {
      if (s1Img.complete && s1Img.naturalWidth > 0) {
        onS1Load();
      } else {
        s1Img.addEventListener("load", onS1Load, { once: true });
        s1Img.addEventListener("error", onS1Err, { once: true });
      }
    }

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const e = entries[0];
        shown = e.isIntersecting && e.intersectionRatio >= 0.35;
        sync();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      pageResizeObserver = new ResizeObserver(() => resize());
      pageResizeObserver.observe(pageEl);
    }

    const onVisChange = () => sync();
    const onPageHide = () => { shown = false; sync(); };
    const onPageShow = () => { shown = true; sync(); };
    const onResize = () => resize();
    const onTallChange = () => {
      if (destroyed) return;
      preloadActiveOrientation();
      resize();
    };
    const onReduceChange = () => sync();

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof tall.addEventListener === "function") tall.addEventListener("change", onTallChange);
    if (typeof reduce.addEventListener === "function") reduce.addEventListener("change", onReduceChange);

    const unbindTip = bindSafeTap(tipBtn, () => startStory());
    const unbindBoat = bindSafeTap(boatBtn, () => triggerBoat());

    soundBtn.addEventListener("click", onSoundClick);

    show(1, "start", INITIAL_VERSE);
    resize();
    sync();

    return {
      getState: () => ({
        id,
        mode: "v8",
        page: currentPage,
        step,
        t,
        echo,
        weather: weather(),
        audible,
        hasAudioContext: Boolean(ac),
        audioState: ac ? ac.state : "none",
        shown,
        finishedFired,
        boatPlayCount,
        holdForError
      }),
      startStory,
      triggerBoat,
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (frame) {
          window.clearTimeout(frame);
          frame = 0;
        }
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (pageResizeObserver) {
          pageResizeObserver.disconnect();
          pageResizeObserver = null;
        }
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof tall.removeEventListener === "function") tall.removeEventListener("change", onTallChange);
        if (typeof reduce.removeEventListener === "function") reduce.removeEventListener("change", onReduceChange);
        unbindTip();
        unbindBoat();
        chrome.destroy();
        soundBtn.removeEventListener("click", onSoundClick);
        if (s1Img) {
          s1Img.removeEventListener("load", onS1Load);
          s1Img.removeEventListener("error", onS1Err);
        }
      }
    };
  }

  /* ==========================================================================
     Azuri v9 Full-Stage Portrait/Landscape Picture Book ("地図にかけない星")
     Canonical spec: v9_spec/Muse_Jiu_World_v9/02_IMPLEMENTATION.md, source/cues.json & preview/index.html
     ========================================================================== */
  function mountAzuriV9(hostEl, opts) {
    const {
      id = "azuri",
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToBook,
      onFallback
    } = opts || {};

    if (!hostEl || !person) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const tall = matchMedia("(max-aspect-ratio: 1/1)");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const BASE = "stories/azuri_v9/";
    const VERSION_TAG = "v=9";
    const withVersion = url => (typeof url === "string" && !/^data:/i.test(url))
      ? url + (url.includes("?") ? "&" : "?") + VERSION_TAG
      : url;
    const a9Src = name => withVersion(resolveAsset(BASE + name));

    function picMarkup(pageNum, hFile, vFile, alt, extraImgAttrs) {
      const attrs = extraImgAttrs ? " " + extraImgAttrs : "";
      const defer = pageNum > 1;
      const srcsetAttr = defer ? "data-srcset" : "srcset";
      const srcAttr = defer ? "data-src" : "src";
      return (
        '<picture class="azuri9-pic" data-a9="pic-' + pageNum + '" aria-hidden="' + (pageNum === 1 ? "false" : "true") + '">' +
          '<source media="(max-aspect-ratio:1/1)" ' + srcsetAttr + '="' + a9Src(vFile) + '">' +
          '<img ' + srcAttr + '="' + a9Src(hFile) + '" alt="' + escapeHtml(alt) + '" draggable="false"' + attrs + ">" +
        "</picture>"
      );
    }

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    const INITIAL_VERSE = "アズリは、泉にうつる星の\n地図をかいています。";
    const START_STAR_LABEL = "花の右で光る星にふれて、お話をはじめる";
    const MAP_STAR_LABEL = "地図の星にふれる";
    const BONUS_NOTE_TEXT = "……地図にも、あがりました。";

    // Canonical cues from v9_spec/Muse_Jiu_World_v9/source/cues.json
    const SCRIPT = [
      [0, 1, "reed", "あしの葉を一本、\nペンにして。"],
      [2300, 1, "stone", "大きな石のそばに、三つ。"],
      [4700, 1, "branch", "まがった枝の先に、四つ。"],
      [7100, 1, "right", "すいれんの花の右に、ひとつ。"],
      [9750, 2, "gone", "右に、ひとつ。\n……さっき、右に、いたのに。"],
      [12500, 2, "left", "こんどは、花の左。"],
      [14600, 2, "leaf", "かきなおすと、もう、\nとなりの葉っぱです。"],
      [17500, 2, "please", "「ちょっと、そこで\n　じっとしていてくださる？」"],
      [21000, 2, "jump", "ぴょん。"],
      [21900, 3, "frog", "星は、岸にあがりました。"],
      [24200, 3, "drop", "小さなカエルの、鼻のあたまに、\n水の玉が、ひとつ。"],
      [27500, 3, "flash", "その玉の中で、星が、ちかっ。"],
      [30200, 3, "write", "アズリは、点をかくのをやめて、\n地図のすみっこに、"],
      [32700, 4, "line", "この星は、ときどき、\nりくにあがります。"],
      [34800, 4, "end", "この星は、ときどき、\nりくにあがります。"]
    ];

    const SONG = [
      [100, 64, 1500],
      [2310, 71, 460],
      [2580, 74, 460],
      [2850, 78, 840],
      [4700, 71, 400],
      [4950, 74, 420],
      [5200, 78, 500],
      [5450, 81, 950],
      [7170, 83, 1300],
      [12100, 78, 670],
      [14400, 76, 690],
      [21040, 69, 260],
      [21160, 76, 300],
      [21270, 83, 540],
      [22000, 64, 1300],
      [27500, 90, 1580],
      [27700, 83, 1540],
      [32700, 71, 1250],
      [34800, 76, 1960]
    ];

    const BONUS_SONG = [
      [210, 78, 330],
      [640, 83, 1100]
    ];

    // Canonical coordinates from v9_spec/Muse_Jiu_World_v9/02_IMPLEMENTATION.md & preview/index.html
    const LAYOUT = {
      wide: {
        points: [[11.8, 86.7], [14.2, 89], [16.5, 87.4], [12.8, 67.4], [15, 65.5], [17.6, 68.1], [20, 66.5]],
        right: [36, 80],
        left: [14.9, 81.7],
        pad: [11.5, 75.8],
        land: [46, 84],
        guest: [30, 87],
        seal: [48.65, 37.7],
        margin: [64, 83]
      },
      tall: {
        points: [[16, 89], [20, 91.5], [24, 89.6], [13, 74.5], [17.4, 73], [20.6, 75.7], [24.6, 74.7]],
        right: [46, 87.6],
        left: [12, 84.4],
        pad: [9.5, 80.6],
        land: [67, 82],
        guest: [29, 87],
        seal: [64, 64.4],
        margin: [75, 73]
      }
    };

    hostEl.innerHTML =
      '<div class="azuri9-root" data-azuri-v9="true">' +
        '<section class="azuri9-stage" data-a9="stage" aria-label="アズリの触れる絵本　地図にかけない星">' +
          sbTopBarMarkup({ soundAttr: 'data-a9="sound"', soundLabelAttr: 'data-a9="sound-label"', dark: true }) +
          '<div class="azuri9-page" data-a9="page" data-page="1" data-step="start">' +
            picMarkup(1, "azuri-01.webp", "azuri-01-v.webp", "星が映る泉で、アズリがあしの葉のペンを地図に当てています。白いすいれんの右に光がひとつ。", 'fetchpriority="high" decoding="async" data-a9-img="s1"') +
            picMarkup(2, "azuri-02.webp", "azuri-02-v.webp", "アズリはペンを止めて首をかしげ、花のそばをじっと見ています。", 'loading="lazy" decoding="async" data-a9-img="s2"') +
            picMarkup(3, "azuri-03.webp", "azuri-03-v.webp", "岸をのぞきこむアズリの前に、小さなアマガエル。鼻先の水の玉に星が映っています。", 'loading="lazy" decoding="async" data-a9-img="s3"') +
            picMarkup(4, "azuri-04.webp", "azuri-04-v.webp", "アズリが地図のすみっこにペンを走らせ、にっこりしています。", 'loading="lazy" decoding="async" data-a9-img="s4"') +
            '<div class="azuri9-sky" data-a9="sky" aria-hidden="true"></div>' +
            '<div class="azuri9-poem">' +
              '<h1 class="azuri9-title" data-a9="title">地図にかけない星</h1>' +
              '<p class="azuri9-lines" data-a9="lines" aria-live="polite" aria-atomic="true">' + INITIAL_VERSE + "</p>" +
              '<p class="azuri9-extra" data-a9="extra" aria-live="polite" aria-atomic="true"></p>' +
            "</div>" +
            '<button type="button" class="azuri9-glow" data-a9="glow" aria-label="' + START_STAR_LABEL + '">' +
              "<i></i><span>この星にふれる</span>" +
            "</button>" +
            '<div class="azuri9-frog" data-a9="frog" hidden aria-hidden="true">' +
              '<img data-src="' + a9Src("frog-rest.webp") + '" alt="" loading="lazy" decoding="async" draggable="false" data-a9-img="frog">' +
              '<span class="azuri9-bead" data-a9="bead"><i class="azuri9-gleam"></i></span>' +
            "</div>" +
            '<div class="azuri9-notice" data-a9="notice" hidden></div>' +
          "</div>" +
          sbBottomBarMarkup({ id, dark: true }) +
        "</section>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });
    const q = k => hostEl.querySelector('[data-a9="' + k + '"]');
    const stageEl = q("stage");
    const pageEl = q("page");
    const pictures = [q("pic-1"), q("pic-2"), q("pic-3"), q("pic-4")];
    const skyEl = q("sky");
    const titleEl = q("title");
    const verseEl = q("lines");
    const extraEl = q("extra");
    const starBtn = q("glow");
    const frogEl = q("frog");
    const soundBtn = q("sound");
    const soundLabel = q("sound-label");
    const noticeEl = q("notice");
    const s1Img = hostEl.querySelector('[data-a9-img="s1"]');
    const s4Img = hostEl.querySelector('[data-a9-img="s4"]');
    const frogImg = hostEl.querySelector('[data-a9-img="frog"]');

    const dots = Array.from({ length: 7 }, () => {
      const dot = document.createElement("i");
      dot.className = "azuri9-fixed";
      skyEl.appendChild(dot);
      return dot;
    });

    let destroyed = false;
    let shown = true;
    let t = -1;
    let echo = -1;
    let step = "start";
    let currentPage = 1;
    let frame = 0;
    let previous = null;
    let finishedFired = false;
    let holdForError = false;
    let bonusCount = 0;

    let ac = null;
    let gain = null;
    let audible = false;

    let stageObserver = null;
    let pageResizeObserver = null;

    const urlState = new Map();
    const decodeCache = new Map();

    const clamp = n => Math.min(1, Math.max(0, n));
    const mix = (a, b, z) => a + (b - a) * clamp(z);
    const put = (el, [x, y]) => {
      el.style.left = x + "%";
      el.style.top = y + "%";
    };
    const arc = (a, b, qVal, h) => [
      mix(a[0], b[0], qVal),
      mix(a[1], b[1], qVal) - 4 * qVal * (1 - qVal) * h
    ];
    const phase = (x, d) => (reduce.matches ? Number(t >= x + d * 0.5) : clamp((t - x) / d));
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function showNotice(msg) {
      if (!noticeEl) return;
      if (!msg) {
        noticeEl.textContent = "";
        noticeEl.hidden = true;
      } else {
        noticeEl.textContent = msg;
        noticeEl.hidden = false;
      }
    }

    function urlsForPage(pageNum, portrait) {
      const suf = portrait ? "-v" : "";
      const list = [a9Src("azuri-0" + pageNum + suf + ".webp")];
      if (pageNum === 3 || pageNum === 4) {
        list.push(a9Src("frog-rest.webp"));
      }
      return list;
    }

    function decodeUrlOnce(url) {
      if (decodeCache.has(url)) return decodeCache.get(url);
      urlState.set(url, "loading");
      const p = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          const done = () => {
            urlState.set(url, "ok");
            resolve(url);
          };
          if (typeof img.decode === "function") {
            img.decode().then(done, done);
          } else {
            done();
          }
        };
        img.onerror = () => {
          urlState.set(url, "err");
          decodeCache.delete(url);
          reject(new Error("Image load failed: " + url));
        };
        img.src = url;
      });
      decodeCache.set(url, p);
      return p;
    }

    function attachFrogImage() {
      if (frogImg && frogImg.hasAttribute("data-src")) {
        frogImg.setAttribute("src", frogImg.getAttribute("data-src"));
        frogImg.removeAttribute("data-src");
      }
    }

    function attachPagePicture(pageNum) {
      const pic = pictures[pageNum - 1];
      if (!pic) return;
      const srcEl = pic.querySelector("source[data-srcset]");
      if (srcEl) {
        srcEl.setAttribute("srcset", srcEl.getAttribute("data-srcset"));
        srcEl.removeAttribute("data-srcset");
      }
      const imgEl = pic.querySelector("img[data-src]");
      if (imgEl) {
        imgEl.setAttribute("src", imgEl.getAttribute("data-src"));
        imgEl.removeAttribute("data-src");
      }
      if (pageNum >= 3) {
        attachFrogImage();
      }
    }

    function pageLoadStatus(pageNum) {
      attachPagePicture(pageNum);
      const urls = urlsForPage(pageNum, tall.matches);
      let anyLoading = false;
      for (const u of urls) {
        const st = urlState.get(u);
        if (st === "err") return "err";
        if (st !== "ok") {
          anyLoading = true;
          if (!decodeCache.has(u)) {
            decodeUrlOnce(u).catch(() => {});
          }
        }
      }
      return anyLoading ? "loading" : "ok";
    }

    let preloadToken = 0;
    function preloadActiveOrientation() {
      const myToken = ++preloadToken;
      const portrait = tall.matches;
      const order = [2, 3, 4];
      const stepNext = idx => {
        if (destroyed || myToken !== preloadToken || idx >= order.length) return;
        const pageNum = order[idx];
        attachPagePicture(pageNum);
        const urls = urlsForPage(pageNum, portrait);
        Promise.all(urls.map(u => (urlState.get(u) === "ok" ? Promise.resolve(u) : decodeUrlOnce(u).catch(() => null))))
          .then(() => stepNext(idx + 1));
      };
      stepNext(0);
    }

    function initSound() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("No AudioContext");
      ac = new AudioCtx();
      gain = ac.createGain();
      gain.gain.value = 0;
      gain.connect(ac.destination);
    }

    function closeSound() {
      if (!ac) return;
      const prev = ac;
      ac = null;
      gain = null;
      try {
        prev.close().catch(() => {});
      } catch {}
    }

    function note(midi, ms, vol = 0.076) {
      if (!audible || !ac || !gain || destroyed || !isActiveView()) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      const now = ac.currentTime;
      const len = ms / 1000;
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.00001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.055);
      g.gain.exponentialRampToValueAtTime(vol * 0.63, now + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.00001, now + len);
      o.connect(g).connect(gain);
      o.start();
      o.stop(now + len + 0.01);
    }

    function playBetween(score, a, b) {
      for (const [time, m, d, v] of score) {
        if (a < time && time <= b && b - time < d) {
          note(m, Math.max(110, d - (b - time)), v);
        }
      }
    }

    function updateStarA11y() {
      if (step === "start") {
        starBtn.disabled = false;
        starBtn.setAttribute("aria-hidden", "false");
        starBtn.setAttribute("aria-label", START_STAR_LABEL);
      } else if (step === "end" && echo < 0) {
        starBtn.disabled = false;
        starBtn.setAttribute("aria-hidden", "false");
        starBtn.setAttribute("aria-label", MAP_STAR_LABEL);
      } else {
        // Keep hidden bonus action inaccessible to screen readers before end or during playback
        starBtn.disabled = true;
        starBtn.setAttribute("aria-hidden", "true");
        starBtn.removeAttribute("aria-label");
      }
    }

    function paint() {
      if (destroyed) return;
      const v = tall.matches;
      const L = v ? LAYOUT.tall : LAYOUT.wide;
      const n = currentPage;
      const count = t < 0
        ? 7
        : t < 2300
          ? 0
          : t < 4700
            ? Math.min(3, 1 + Math.floor((t - 2300) / 270))
            : Math.min(7, 4 + Math.floor((t - 4700) / 250));
      dots.forEach((d, i) => {
        d.hidden = n > 2 || i >= count;
        put(d, L.points[i]);
      });

      starBtn.hidden = (t >= 0 && t < 7100) || n === 3 || (n === 4 && step !== "end") || echo >= 0;
      frogEl.hidden = n !== 3 && echo < 0;
      updateStarA11y();

      let p = L.right;
      if (n === 2) {
        if (t >= 21000) p = arc(L.pad, L.land, phase(21000, 860), v ? 16 : 25);
        else if (t >= 13900) p = arc(L.left, L.pad, phase(13900, 680), v ? 1.2 : 2);
        else if (t >= 10500) p = arc(L.right, L.left, phase(10500, 1250), v ? -3 : -8);
      }
      if (n === 3) {
        attachFrogImage();
        put(frogEl, L.guest);
      }
      if (n === 4) {
        p = L.seal;
        if (echo >= 0) {
          attachFrogImage();
          const qVal = reduce.matches ? 1 : clamp(echo / 640);
          put(frogEl, arc(L.seal, L.margin, qVal, v ? 5 : 11));
          if (echo > 680 && !extraEl.textContent) {
            extraEl.textContent = BONUS_NOTE_TEXT;
          }
        }
      }
      put(starBtn, p);
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || step !== "end" || !isActiveView()) return;
      const s4Ready = (s4Img && s4Img.complete && s4Img.naturalWidth > 0) || pageLoadStatus(4) === "ok";
      if (!s4Ready) return;
      finishedFired = true;
      pageEl.dataset.finished = "true";
      // Fire existing site completion strictly once; do NOT also dispatch azuri:complete (02_IMPLEMENTATION.md).
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function show(n, key, words) {
      attachPagePicture(n);
      const changed = step !== key;
      step = key;
      currentPage = n;
      pageEl.dataset.page = String(n);
      pageEl.dataset.step = key;
      pictures.forEach((p, i) => p.setAttribute("aria-hidden", String(i + 1 !== n)));
      titleEl.hidden = key !== "start";
      chrome.setEnded(key === "end");
      if (holdForError) chrome.setReplayVisible(true);
      if (verseEl.textContent !== words) verseEl.textContent = words;
      paint();
      if (changed && key === "end") {
        confirmFinishedOnce();
      }
    }

    function animate(now) {
      frame = 0;
      if (destroyed || !isActiveView()) {
        previous = null;
        return;
      }

      const rawDt = previous === null ? 0 : Math.max(0, now - previous);
      const dt = Math.min(rawDt, 100);
      previous = now;

      if (t >= 0 && step !== "end" && !holdForError) {
        const old = t;
        let nextT = t + dt;

        // Gate scene transitions on active-orientation image decode (smooth Slow 3G & error hold)
        let blocked = false;
        let gateBoundary = 0;
        let targetPage = 0;
        if (old < 9750 && nextT >= 9750) {
          gateBoundary = 9750;
          targetPage = 2;
        } else if (old < 21900 && nextT >= 21900) {
          gateBoundary = 21900;
          targetPage = 3;
        } else if (old < 32700 && nextT >= 32700) {
          gateBoundary = 32700;
          targetPage = 4;
        }

        if (targetPage) {
          const st = pageLoadStatus(targetPage);
          if (st === "err") {
            holdForError = true;
            blocked = true;
            nextT = gateBoundary - 1;
            chrome.setReplayVisible(true);
            showNotice("絵の読み込みが途中です。下の全文はそのまま読めます。");
          } else if (st !== "ok") {
            blocked = true;
            nextT = gateBoundary - 1;
          }
        }

        t = nextT;
        if (!blocked) {
          playBetween(SONG, old, t);
          let activeCue = SCRIPT[0];
          for (const c of SCRIPT) {
            if (c[0] <= t) activeCue = c;
          }
          const [, n, key, words] = activeCue;
          if (step !== key) show(n, key, words);
          else if (key === "end" && !finishedFired) confirmFinishedOnce();
        }
      }

      if (echo >= 0) {
        const oldEcho = echo;
        echo += dt;
        playBetween(BONUS_SONG, oldEcho, echo);
        if (echo > 5300) {
          echo = -1;
          extraEl.textContent = "";
        }
      }

      paint();

      const needsLoop = !holdForError && ((t >= 0 && step !== "end") || echo >= 0);
      if (needsLoop) {
        frame = window.setTimeout(() => animate(performance.now()), 33);
      } else {
        previous = null;
      }
    }

    function sync() {
      if (destroyed) return;
      if (frame) {
        window.clearTimeout(frame);
        frame = 0;
      }
      if (!isActiveView()) {
        previous = null;
        if (ac) ac.suspend().catch(() => {});
        return;
      }
      if (audible) {
        if (!ac) {
          try {
            initSound();
            gain.gain.setTargetAtTime(1, ac.currentTime, 0.03);
          } catch {}
        }
        if (ac) ac.resume().catch(() => {});
      }
      if (step === "end" && !finishedFired) {
        confirmFinishedOnce();
      }
      if (!holdForError && ((t >= 0 && step !== "end") || echo >= 0)) {
        previous = performance.now();
        frame = window.setTimeout(() => animate(performance.now()), 33);
      } else {
        previous = null;
        paint();
      }
    }

    async function onSoundClick() {
      if (destroyed) return;
      try {
        if (!ac) initSound();
        audible = !audible;
        gain.gain.setTargetAtTime(audible ? 1 : 0, ac.currentTime, 0.025);
        soundBtn.setAttribute("aria-pressed", String(audible));
        soundBtn.setAttribute("aria-label", audible ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます");
        if (soundLabel) soundLabel.textContent = audible ? "on" : "off";
        if (audible && isActiveView()) {
          await ac.resume();
        }
      } catch {
        audible = false;
        soundBtn.setAttribute("aria-pressed", "false");
        soundBtn.hidden = true;
      }
    }

    function startStory() {
      if (destroyed || step !== "start") return;
      holdForError = false;
      showNotice("");
      preloadActiveOrientation();
      t = 0;
      show(SCRIPT[0][1], SCRIPT[0][2], SCRIPT[0][3]);
      sync();
    }

    function triggerBonus() {
      if (destroyed || step !== "end" || echo >= 0) return;
      bonusCount++;
      echo = 0;
      note(71, 350);
      paint();
      sync();
    }

    function onStarActivate() {
      if (destroyed) return;
      if (step === "start") startStory();
      else if (step === "end" && echo < 0) triggerBonus();
    }

    function reset(focusStar) {
      if (destroyed) return;
      if (frame) {
        window.clearTimeout(frame);
        frame = 0;
      }
      t = -1;
      echo = -1;
      holdForError = false;
      previous = null;
      extraEl.textContent = "";
      showNotice("");
      // Stop any in-progress notes cleanly before restarting (02_IMPLEMENTATION.md)
      closeSound();
      if (audible && isActiveView()) {
        try {
          initSound();
          gain.gain.setTargetAtTime(1, ac.currentTime, 0.03);
        } catch {}
      }
      show(1, "start", INITIAL_VERSE);
      if (typeof onReset === "function") onReset(id);
      if (focusStar) starBtn.focus({ preventScroll: true });
      sync();
    }

    const onS1Load = () => {
      if (destroyed) return;
      const u = a9Src("azuri-01" + (tall.matches ? "-v" : "") + ".webp");
      urlState.set(u, "ok");
      preloadActiveOrientation();
    };
    const onS1Err = () => {
      if (destroyed) return;
      showNotice("絵を読み込めませんでした。下の全文はそのまま読めます。");
    };
    if (s1Img) {
      if (s1Img.complete && s1Img.naturalWidth > 0) {
        onS1Load();
      } else {
        s1Img.addEventListener("load", onS1Load, { once: true });
        s1Img.addEventListener("error", onS1Err, { once: true });
      }
    }

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const e = entries[0];
        shown = e.isIntersecting && e.intersectionRatio >= 0.35;
        sync();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      pageResizeObserver = new ResizeObserver(() => paint());
      pageResizeObserver.observe(pageEl);
    }

    const onVisChange = () => sync();
    const onPageHide = () => { shown = false; sync(); };
    const onPageShow = () => { shown = true; sync(); };
    const onResize = () => paint();
    const onTallChange = () => {
      if (destroyed) return;
      preloadActiveOrientation();
      paint();
    };
    const onReduceChange = () => {
      paint();
      sync();
    };

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof tall.addEventListener === "function") tall.addEventListener("change", onTallChange);
    if (typeof reduce.addEventListener === "function") reduce.addEventListener("change", onReduceChange);

    const unbindStar = bindSafeTap(starBtn, onStarActivate);

    soundBtn.addEventListener("click", onSoundClick);

    show(1, "start", INITIAL_VERSE);
    sync();

    return {
      getState: () => ({
        id,
        mode: "v9",
        page: currentPage,
        step,
        t,
        echo,
        audible,
        hasAudioContext: Boolean(ac),
        audioState: ac ? ac.state : "none",
        shown,
        finishedFired,
        bonusCount,
        extraText: extraEl.textContent,
        holdForError
      }),
      startStory,
      triggerBonus,
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (frame) {
          window.clearTimeout(frame);
          frame = 0;
        }
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (pageResizeObserver) {
          pageResizeObserver.disconnect();
          pageResizeObserver = null;
        }
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof tall.removeEventListener === "function") tall.removeEventListener("change", onTallChange);
        if (typeof reduce.removeEventListener === "function") reduce.removeEventListener("change", onReduceChange);
        unbindStar();
        chrome.destroy();
        soundBtn.removeEventListener("click", onSoundClick);
        if (s1Img) {
          s1Img.removeEventListener("load", onS1Load);
          s1Img.removeEventListener("error", onS1Err);
        }
      }
    };
  }

  /* ==========================================================================
     Amane v12 Full-Stage Canvas Picture Book ("かえると合唱")
     Canonical spec: v12_spec/Muse_Jiu_World_v12/02_IMPLEMENTATION.md, cues.json & preview/index.html
     ========================================================================== */
  function mountAmaneV12(hostEl, opts) {
    const {
      id = "amane",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onFallback
    } = opts || {};

    if (!hostEl) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const ASSET_BASE = "stories/amane_v12/";
    const a12Src = name => {
      const raw = resolveAsset(ASSET_BASE + name);
      if (typeof raw === "string" && !/^data:/i.test(raw)) {
        return raw + (raw.includes("?") ? "&" : "?") + "v=12.1";
      }
      return raw;
    };

    const CFG = {
      w: {
        size: [1672, 941],
        images: ["w.webp", "w-side.webp", "w-sing.webp"],
        xy: [320, 257],
        frog: [1020, 650, 246],
        voice: [792, 494]
      },
      v: {
        size: [1024, 1536],
        images: ["v.webp", "v-side.webp", "v-sing.webp"],
        xy: [172, 658],
        frog: [773, 1052, 247],
        voice: [646, 868]
      },
      guest: ["frog-rest.webp", "frog-call.webp"],
      notes: [
        [80, 175, "f", 330],
        [270, 225, "f", 392],
        [1000, 175, "g", 495],
        [1190, 225, "g", 588],
        [2260, 180, "b", 330],
        [2460, 215, "b", 392],
        [2780, 175, "b", 330],
        [2980, 215, "b", 392],
        [3290, 180, "b", 440],
        [3490, 200, "b", 392],
        [3710, 500, "b", 349.23]
      ],
      lines: [
        [0, "けろっ。"],
        [960, "「けろっ。」"],
        [1700, "「せーのっ」"],
        [2260, "けろ、けろ、けろろん。"],
        [4430, ""],
        [5470, "「こんどは、さんにんで。」"]
      ],
      end: 7600,
      chorus: 2260,
      rest: 4210,
      hush: 4430,
      meet: 4890,
      invite: 5470
    };

    const WAIT_SAY = "「ふたりで、うたお。」";
    const WAIT_DESC = "あじさいの下で、胸に手を当てた雨音が、小さな葉の上のかえるを見ています。";
    const END_DESC = "ふたりの歌が終わると、雨音がそっと目を開けて、こちらを見てほほえみます。";
    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    hostEl.innerHTML =
      '<div class="amane12-root" data-amane-v12="true">' +
        '<div class="amane12-stage" data-a12="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-a12="sound"', soundLabelAttr: 'data-a12="sound-label"' }) +
          '<div class="amane12-status" data-a12="note" role="status">雨の泉　　雨音</div>' +
          '<section class="amane12-book-plate" data-a12="book" aria-labelledby="amane12-title">' +
            '<canvas class="amane12-art" data-a12="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="amane12-notes" data-a12="noteLayer" aria-hidden="true"></div>' +
            '<div class="amane12-caption">' +
              '<div class="amane12-name">雨の泉　雨音</div>' +
              '<h1 class="amane12-title" id="amane12-title">かえると合唱</h1>' +
              '<p class="amane12-say" data-a12="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="amane12-hit" data-a12="hit" aria-label="かえるにふれて歌う"><i></i></button>' +
            '<button type="button" class="amane12-again" data-a12="again" title="もう一度" hidden>' +
              '<svg class="amane12-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-a12="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const noteLayer = q("noteLayer");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundWaves = q("waves");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const noteNodes = ["frog", "girl"].map(c => {
      const node = document.createElement("span");
      node.className = "amane12-tone " + c;
      node.innerHTML =
        '<svg viewBox="0 0 44 56"><path d="M25 4 Q28 15 38 19 Q46 25 40 35 Q38 25 27 24 L25 44 C24 55 2 57 3 46 Q4 36 20 37L22 4 Z"/></svg>';
      noteLayer.appendChild(node);
      return node;
    });

    let destroyed = false;
    let shown = true;
    let ac = null;
    let enabled = false;
    let sources = [];
    let p = null;
    let currentKey = "";
    let imgs = null;
    let pose = "";
    let lastFace = 1;
    let lastFrogCall = false;
    let phase = "wait";
    let t = 0;
    let last = 0;
    let raf = 0;
    let rev = 0;
    let accessible = false;
    let sounded = -1;
    let finishedFired = false;
    let stageObserver = null;
    let stageResizeObserver = null;
    const cache = {};
    const clamp = x => Math.max(0, Math.min(x, 1));
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function unlock() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!ac) ac = new AudioCtx();
        ac.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      if (!ac) return;
      const prev = ac;
      ac = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function syllable(who, f, len) {
      if (!enabled || !ac || destroyed || !isActiveView()) return;
      const start = ac.currentTime + 0.01;
      const frog = who === "f";
      const vol = ac.createGain();
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = frog ? 1500 : 1900;
      filter.Q.value = 0.35;
      osc.type = frog ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f * (frog ? 1.36 : 0.94), start);
      osc.frequency.exponentialRampToValueAtTime(f, start + 0.038);
      osc.frequency.exponentialRampToValueAtTime(f * (frog ? 0.81 : 0.985), start + len);
      const v = frog ? 0.095 : 0.085;
      vol.gain.setValueAtTime(0.0001, start);
      vol.gain.exponentialRampToValueAtTime(v, start + 0.022);
      if (frog) {
        for (let i = 0.04; i < len - 0.07; i += 0.035) {
          vol.gain.linearRampToValueAtTime(v * 0.37, start + i);
          vol.gain.linearRampToValueAtTime(v, start + i + 0.014);
        }
      }
      vol.gain.linearRampToValueAtTime(v * 0.74, start + len * 0.94);
      vol.gain.exponentialRampToValueAtTime(0.0001, start + len + 0.065);
      osc.connect(filter).connect(vol).connect(ac.destination);
      osc.start(start);
      osc.stop(start + len + 0.09);
      sources.push(osc);
    }

    function imageAt(name) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (typeof img.decode === "function") {
            img.decode().then(() => resolve(img), () => resolve(img));
          } else {
            resolve(img);
          }
        };
        img.onerror = () => reject(new Error("Image load failed: " + name));
        img.src = a12Src(name);
      });
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !imgs) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function render(face, f) {
      if (!p || !imgs || !ctx) return;
      const state = face + 4 * Number(f);
      if (pose === state) return;
      pose = state;
      lastFace = face;
      lastFrogCall = Boolean(f);
      ctx.drawImage(imgs[0], 0, 0);
      if (face === 3) {
        // Reuse the closed eyelids while returning to the original smiling mouth (no open-eye crossfade).
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.xy[0], p.xy[1], 448, 166);
        ctx.rect(p.xy[0], p.xy[1] + 166, 210, 22);
        ctx.clip();
        ctx.drawImage(imgs[2], p.xy[0], p.xy[1]);
        ctx.restore();
      } else if (face) {
        ctx.drawImage(imgs[face], p.xy[0], p.xy[1]);
      }
      const [x, y, d] = p.frog;
      ctx.fillStyle = "#52471d49";
      ctx.beginPath();
      ctx.ellipse(x, y - d * 0.013, d * 0.385, d * 0.042, 0, 0, 2 * Math.PI);
      ctx.fill();
      const spr = imgs[f ? 4 : 3];
      const h = (d * spr.height) / spr.width;
      ctx.drawImage(spr, x - d / 2, y - h * 0.883, d, h);
    }

    function setLine(s) {
      if (sayEl.textContent !== s) sayEl.textContent = s;
    }

    function draw(curT) {
      if (!p || !imgs) return;
      const idle = phase === "wait";
      const still = reduce.matches;
      const end = curT >= CFG.end && !idle;
      bookEl.classList.toggle("hush", !idle && curT >= CFG.hush);
      bookEl.classList.toggle("invite", !idle && curT >= CFG.invite);
      if (idle) {
        render(1, false);
        setLine(WAIT_SAY);
        for (const n of noteNodes) n.style.opacity = "0";
        return;
      }
      let which = "";
      let i = 0;
      let age = 0;
      while (i + 1 < CFG.notes.length && CFG.notes[i + 1][0] <= curT) i++;
      if (curT < CFG.notes[0][0]) i = -1;
      if (i >= 0) {
        const [at, len, role, pitch] = CFG.notes[i];
        age = curT - at;
        if (age < len) {
          which = role;
          if (sounded !== i) {
            if (role !== "g") syllable("f", pitch, len / 1000);
            if (role !== "f") syllable("g", pitch * (role === "g" ? 1 : 1.5), len / 1000);
            sounded = i;
          }
        } else if (age < len + 100 && curT < CFG.rest) {
          which = role;
        }
      }
      const both = which === "b";
      const frog = which === "f" || both;
      // Keep her eyes closed through the last phrase. Reopen only when looking at the reader.
      const face = curT >= CFG.meet ? 0 : curT >= CFG.rest ? 3 : (curT >= CFG.chorus || which === "g") ? 2 : 1;
      render(face, frog && i >= 0 && age < CFG.notes[i][1]);

      let lyric = "";
      for (const a of CFG.lines) {
        if (curT >= a[0]) lyric = a[1];
      }
      setLine(lyric);

      const [W, H] = p.size;
      const [cx, cy, d] = p.frog;
      const [gx, gy] = p.voice;
      const tall = H > W;
      for (let j = 0; j < noteNodes.length; j++) {
        const node = noteNodes[j];
        const who = j ? "g" : "f";
        let lastNote = null;
        for (const n of CFG.notes) {
          if (
            curT >= n[0] &&
            n[0] !== 270 &&
            n[0] !== 1190 &&
            n[0] !== 2460 &&
            n[0] !== 2980 &&
            n[0] !== 3490 &&
            (n[2] === "b" || n[2] === who)
          ) {
            lastNote = n;
          }
        }
        if (!lastNote || still || end || curT >= CFG.hush) {
          node.style.opacity = "0";
          continue;
        }
        const u = clamp((curT - lastNote[0]) / 690);
        const x = j ? gx + d * (0.08 + 0.22 * u) : cx - d * (tall ? 0.08 + 0.12 * u : 0.38 + 0.13 * u);
        const y = (j ? gy : cy - 0.4 * d) - d * (0.08 + 0.4 * u);
        node.style.left = (x * 100) / W + "%";
        node.style.top = (y * 100) / H + "%";
        node.style.opacity = String(Math.pow(Math.sin(u * Math.PI), 0.62));
        node.style.transform =
          "translate(-50%,-50%) rotate(" + (j ? 10 : -12) + "deg) scale(" + (0.75 + 0.22 * u) + ")";
      }
      if (end) {
        phase = "end";
        againBtn.hidden = false;
        chrome.setEnded(true);
        artEl.setAttribute("aria-label", END_DESC);
        confirmFinishedOnce();
        if (accessible) {
          againBtn.focus({ preventScroll: true });
          accessible = false;
        }
      }
    }

    function loop() {
      cancelAnimationFrame(raf);
      raf = 0;
      if (destroyed || !p || !isActiveView()) return;
      const time = performance.now();
      if (last && phase === "play") {
        const dt = Math.min(Math.max(0, time - last), 100);
        const next = t + dt;
        // Even at a low frame rate, reserve a silent beat before the invitation.
        const edge = [CFG.chorus, CFG.hush, CFG.meet, CFG.invite].find(x => t < x && next >= x);
        t = edge !== undefined ? edge : next;
      }
      last = time;
      draw(reduce.matches && phase !== "wait" ? CFG.end : t);
      if (phase === "play") {
        raf = requestAnimationFrame(loop);
      }
    }

    async function resize() {
      if (destroyed) return;
      const idRev = ++rev;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = w < h ? "v" : "w";
      const s = CFG[key];
      try {
        if (!cache[key]) {
          cache[key] = Promise.all(s.images.concat(CFG.guest).map(imageAt)).catch(err => {
            delete cache[key];
            throw err;
          });
        }
        const group = await cache[key];
        if (idRev !== rev || destroyed) return;
        p = s;
        currentKey = key;
        imgs = group;
        pose = "";
        const [W, H] = p.size;
        const scale = Math.min(w / W, h / H);
        const [x, y, d] = p.frog;
        bookEl.classList.toggle("tall", key === "v");
        bookEl.style.width = W * scale + "px";
        bookEl.style.height = H * scale + "px";
        artEl.width = W;
        artEl.height = H;
        Object.assign(hitBtn.style, {
          left: (x * 100) / W + "%",
          top: ((y - d * 0.27) * 100) / H + "%",
          width: (d * 114) / W + "%",
          height: (d * 81) / H + "%"
        });
        noteEl.hidden = true;
        bookEl.style.visibility = "visible";
        last = 0;
        if (isActiveView()) {
          loop();
        } else {
          draw(reduce.matches && phase !== "wait" ? CFG.end : t);
        }
      } catch {
        if (idRev !== rev || destroyed) return;
        noteEl.hidden = false;
        noteEl.textContent = "絵を読み込めませんでした。下の全文はそのまま読めます。";
      }
    }

    function play(e) {
      if (destroyed || !p || phase === "play") return;
      if (enabled) unlock();
      stopSound();
      artEl.setAttribute("aria-label", WAIT_DESC);
      accessible = Boolean(e && e.detail === 0);
      phase = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      t = 0;
      last = 0;
      pose = "";
      sounded = -1;
      loop();
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      phase = "wait";
      t = 0;
      last = 0;
      pose = "";
      sounded = -1;
      accessible = false;
      hitBtn.hidden = false;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.remove("hush", "invite");
      artEl.setAttribute("aria-label", WAIT_DESC);
      if (p && imgs) draw(0);
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(e) {
      if (destroyed || !p || phase === "play") return;
      if (reduce.matches) {
        reset(Boolean(e && e.detail === 0));
      } else {
        play(e);
      }
    }

    function onSoundClick() {
      if (destroyed) return;
      if (!unlock()) {
        soundBtn.hidden = true;
        return;
      }
      enabled = !enabled;
      if (!enabled) stopSound();
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute("aria-label", enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます");
      if (soundWaves) {
        soundWaves.setAttribute("d", enabled ? "M16 8q4 4 0 8m2-11q7 7 0 14" : "M16 10l5 5m0-5-5 5");
      }
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (ac) ac.suspend().catch(() => {});
        return;
      }
      if (enabled && ac) ac.resume().catch(() => {});
      last = 0;
      if (p && imgs) loop();
    }

    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => resize();
    const onReduceChange = () => {
      if (destroyed) return;
      last = 0;
      if (p && imgs) loop();
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => resize());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof reduce.addEventListener === "function") reduce.addEventListener("change", onReduceChange);

    resize();

    return {
      getState: () => ({
        id,
        mode: "v12",
        phase,
        t,
        face: lastFace,
        frogCalling: lastFrogCall,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(ac),
        audioState: ac ? ac.state : "none",
        shown,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        ready: Boolean(p && imgs)
      }),
      play: () => play({ detail: 1 }),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        chrome.destroy();
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof reduce.removeEventListener === "function") reduce.removeEventListener("change", onReduceChange);
      }
    };
  }

  /* ==========================================================================
     Minawa v13 Full-Stage Canvas Picture Book ("シャボン玉")
     Canonical spec: v13_spec/Muse_Jiu_World_v13/00_START_HERE.md, cues.json & preview/index.html
     ========================================================================== */
  function mountMinawaV13(hostEl, opts) {
    const {
      id = "minawa",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onFallback
    } = opts || {};

    if (!hostEl) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const ASSET_BASE = "stories/minawa_v13/";
    const m13Src = name => {
      const raw = resolveAsset(ASSET_BASE + name);
      if (typeof raw === "string" && !/^data:/i.test(raw)) {
        return raw + (raw.includes("?") ? "&" : "?") + "v=13";
      }
      return raw;
    };

    const C = {
      bubble: "bubble.webp",
      w: {
        base: "w.webp",
        look: "w-side.webp",
        blow: "w-blow.webp",
        at: [1054, 258],
        ring: [972, 433],
        lip: 406,
        trails: [
          [0.22, 3.03, 115, 442, 420, 170, 362, -90, 95],
          [0.6, 3.67, 67, 650, 130, 520, 150, -55, -50],
          [0.94, 4.08, 148, 325, 354, 275, 30, 485, -99]
        ],
        gift: [96, 410, 423, 519, 330, 677, 407, 700]
      },
      v: {
        base: "v.webp",
        look: "v-side.webp",
        blow: "v-blow.webp",
        at: [376, 746],
        ring: [280, 941],
        lip: 905,
        trails: [
          [0.22, 3.57, 120, 18, 465, 190, 112, 306, -100],
          [0.6, 3.89, 77, 47, 682, -35, 428, -92, 374],
          [0.94, 4.31, 147, 92, 560, 300, 135, 557, -107]
        ],
        gift: [104, 72, 732, 152, 545, 358, 465, 669]
      }
    };

    const WAIT_SAY = "「ひとつ、あげる。」";
    const END_SAY = "「……とどいた？」";
    const WAIT_DESC = "泉のほとりで、水沫がシャボン玉の輪を見つめている。";
    const PLAY_DESC = "水沫がふうっと吹くと、透明なシャボン玉が輪を離れ、ひとつだけこちらへ近づいてくる。";
    const END_DESC = "シャボン玉が目の前ではじけて、水沫がこちらを見てほほえむ。";
    const POP_T = 4.54;
    const BLINK_START = 4.52;
    const BLINK_END = 4.69;
    const INVITE_T = 5.02;
    const END_T = 6.65;

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    hostEl.innerHTML =
      '<div class="minawa13-root" data-minawa-v13="true">' +
        '<div class="minawa13-stage" data-m13="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-m13="sound"', soundLabelAttr: 'data-m13="sound-label"' }) +
          '<div class="minawa13-status" data-m13="note" role="status">雨の泉　　水沫</div>' +
          '<section class="minawa13-book-plate" data-m13="book" aria-labelledby="minawa13-title">' +
            '<canvas class="minawa13-art" data-m13="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="minawa13-caption">' +
              '<div class="minawa13-name">雨の泉　水沫</div>' +
              '<h1 class="minawa13-title" id="minawa13-title">シャボン玉</h1>' +
              '<p class="minawa13-say" data-m13="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="minawa13-hit" data-m13="hit" aria-label="輪にふれてシャボン玉を吹く"><i></i></button>' +
            '<button type="button" class="minawa13-again" data-m13="again" title="もう一度" hidden>' +
              '<svg class="minawa13-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-m13="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundWaves = q("waves");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const cap = x => Math.min(1, Math.max(0, x));
    const smooth = x => cap(x) ** 2 * (3 - 2 * cap(x));
    const curve = (a, b, c, d, t) =>
      a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * (1 - t) * t * t + d * t ** 3;

    const files = {};
    function loadImage(name) {
      if (files[name]) return files[name];
      const promise = new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => {
          if (typeof im.decode === "function") {
            im.decode().then(() => resolve(im), () => resolve(im));
          } else {
            resolve(im);
          }
        };
        im.onerror = () => {
          delete files[name];
          reject(new Error("Image load failed: " + name));
        };
        im.src = m13Src(name);
      });
      files[name] = promise;
      return promise;
    }

    let destroyed = false;
    let shown = true;
    let state = "ready";
    let scene = null;
    let currentKey = "";
    let generation = 0;
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let speaker = null;
    let enabled = false;
    let sources = [];
    let popped = false;
    let finished = false;
    let finishedFired = false;
    let keyboard = false;
    let lastFace = "side";
    let stageObserver = null;
    let stageResizeObserver = null;
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function unlockAudio() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!speaker) speaker = new AudioCtx();
        speaker.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      if (!speaker) return;
      const prev = speaker;
      speaker = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function voice(pop) {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      const a = speaker;
      const t = a.currentTime;
      const g = a.createGain();
      g.connect(a.destination);
      g.gain.value = 0.0001;
      if (pop) {
        const o = a.createOscillator();
        o.frequency.setValueAtTime(530, t);
        o.frequency.exponentialRampToValueAtTime(1060, t + 0.075);
        g.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g);
        o.onended = () => { sources = sources.filter(x => x !== o); };
        sources.push(o);
        o.start(t);
        o.stop(t + 0.19);
      } else {
        const n = a.createBufferSource();
        const f = a.createBiquadFilter();
        n.buffer = a.createBuffer(1, Math.floor(1.8 * a.sampleRate), a.sampleRate);
        const v = n.buffer.getChannelData(0);
        for (let i = 0; i < v.length; i++) v[i] = Math.random() * 2 - 1;
        f.type = "bandpass";
        f.frequency.value = 870;
        f.Q.value = 1.8;
        n.connect(f);
        f.connect(g);
        g.gain.linearRampToValueAtTime(0.13, t + 0.42);
        g.gain.linearRampToValueAtTime(0, t + 1.75);
        n.onended = () => { sources = sources.filter(x => x !== n); };
        sources.push(n);
        n.start();
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !scene) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function soap(t) {
      const { p, bubble } = scene;
      const [x0, y0] = p.ring;
      function drawBubble(start, stop, points, gift = false) {
        if (t <= start || t >= stop + 0.22) return;
        const [diam, bx, by, cx, cy, dx, dy, final] = points;
        const age = t - start;
        const u = cap((age - 0.19) / (stop - start - 0.19));
        const born = smooth(age / 0.27);
        const x = curve(x0 - diam * 0.34 * born, bx, cx, dx, u);
        const y = curve(y0, by, cy, dy, u);
        const d = born * (diam + (gift ? (final - diam) * (0.44 * u + 0.56 * u ** 3) : diam * 0.25 * u));
        const opacity = cap(age * 10);
        if (!gift || t < stop) {
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.translate(x, y);
          ctx.rotate(Math.sin(age * 1.54 + start * 7) * 0.14);
          ctx.drawImage(bubble, -d / 2, -d / 2, d, d);
          ctx.restore();
        } else {
          const qPop = cap((t - stop) / 0.22);
          ctx.save();
          ctx.globalAlpha = (1 - qPop) ** 2;
          ctx.lineCap = "round";
          ctx.lineWidth = 4;
          for (let j = 0; j < 9; j++) {
            const theta = j * 0.698;
            ctx.strokeStyle = ["#fffef2", "#97d9d9", "#fff8c9"][j % 3];
            ctx.beginPath();
            ctx.arc(x, y, d * (0.47 + qPop * 0.054), theta + qPop * 0.18, theta + 0.35 - qPop * 0.16);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      for (const [from, to, ...points] of p.trails) drawBubble(from, to, points, false);
      drawBubble(1.27, POP_T, p.gift, true);
    }

    function paint() {
      if (!scene || !ctx) return;
      const { p, bg, side, blow, clean } = scene;
      const t = elapsed;
      const blink = t >= BLINK_START && t < BLINK_END;
      ctx.drawImage(blink ? clean : bg, 0, 0);
      if (!blink && t < BLINK_START) {
        const blowing = t >= 0.105 && t < 2.04;
        ctx.drawImage(blowing ? blow : side, p.at[0], p.at[1]);
        lastFace = blowing ? "blow" : "side";
      } else if (blink) {
        lastFace = "blink";
      } else {
        lastFace = "reader";
      }
      if (t > 0 && t < 4.78) soap(t);
    }

    function finishImmediate() {
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = END_T;
      popped = true;
      finished = true;
      state = "done";
      hitBtn.hidden = true;
      againBtn.hidden = false;
      bookEl.classList.add("hush", "invite");
      sayEl.textContent = END_SAY;
      artEl.setAttribute("aria-label", END_DESC);
      paint();
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("minawa:end", { bubbles: true }));
    }

    function frame(now) {
      if (destroyed || state !== "play" || !isActiveView()) {
        raf = 0;
        return;
      }
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (last) {
        elapsed += Math.min(0.1, Math.max(0, (now - last) / 1000));
      }
      last = now;
      paint();
      if (elapsed >= POP_T && !popped) {
        popped = true;
        voice(true);
      }
      if (elapsed >= INVITE_T && !finished) {
        finished = true;
        bookEl.classList.add("invite");
        artEl.setAttribute("aria-label", END_DESC);
        sayEl.textContent = END_SAY;
      }
      if (elapsed < END_T) {
        raf = requestAnimationFrame(frame);
        return;
      }
      raf = 0;
      state = "done";
      againBtn.hidden = false;
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("minawa:end", { bubbles: true }));
    }

    async function fit() {
      if (destroyed) return;
      const token = ++generation;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = h > w ? "v" : "w";
      const p = C[key];
      try {
        const [bg, side, blow, bubble] = await Promise.all([p.base, p.look, p.blow, C.bubble].map(loadImage));
        if (token !== generation || destroyed) return;
        const clean = document.createElement("canvas");
        clean.width = bg.width;
        clean.height = bg.height;
        const g = clean.getContext("2d");
        g.drawImage(bg, 0, 0);
        g.drawImage(blow, p.at[0], p.at[1]);
        // Use only the eyes from the closed expression when blinking.
        g.drawImage(bg, 0, p.lip, bg.width, bg.height - p.lip, 0, p.lip, bg.width, bg.height - p.lip);
        scene = { p, bg, side, blow, bubble, clean };
        currentKey = key;
        const scale = Math.min(w / bg.width, h / bg.height);
        artEl.width = bg.width;
        artEl.height = bg.height;
        bookEl.style.width = scale * bg.width + "px";
        bookEl.style.height = scale * bg.height + "px";
        bookEl.classList.toggle("tall", key === "v");
        hitBtn.style.left = (100 * p.ring[0]) / bg.width + "%";
        hitBtn.style.top = (100 * p.ring[1]) / bg.height + "%";
        paint();
        bookEl.style.visibility = "visible";
        noteEl.hidden = true;
      } catch {
        if (token === generation && !destroyed) {
          noteEl.hidden = false;
          noteEl.textContent = "絵を読み込めませんでした。もう一度開いてください。";
        }
      }
    }

    function play(ev) {
      if (destroyed || !scene || state !== "ready") return;
      keyboard = Boolean(ev && ev.detail === 0);
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (enabled) unlockAudio();
      stopSound();
      state = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.add("hush");
      sayEl.textContent = "";
      artEl.setAttribute("aria-label", PLAY_DESC);
      voice(false);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = 0;
      finished = false;
      popped = false;
      state = "ready";
      keyboard = false;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.remove("hush", "invite");
      hitBtn.hidden = false;
      sayEl.textContent = WAIT_SAY;
      artEl.setAttribute("aria-label", WAIT_DESC);
      paint();
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(ev) {
      if (destroyed || state === "play") return;
      reset(Boolean(ev && ev.detail === 0));
    }

    function onBookClick(ev) {
      if (ev.target === bookEl) play(ev);
    }

    function onSoundClick() {
      if (destroyed) return;
      if (!unlockAudio()) {
        soundBtn.hidden = true;
        return;
      }
      enabled = !enabled;
      if (enabled) {
        speaker.resume().catch(() => {});
      } else {
        stopSound();
        speaker.suspend().catch(() => {});
      }
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute("aria-label", enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます");
      if (soundWaves) {
        soundWaves.setAttribute("d", enabled ? "M16 8q4 4 0 8M19 5q7 7 0 14" : "M16 10l5 5m0-5-5 5");
      }
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
        return;
      }
      if (enabled && speaker) speaker.resume().catch(() => {});
      if (state === "play" && scene) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }

    const onMinawaEnd = () => {
      chrome.setEnded(true);
      confirmFinishedOnce();
    };
    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => fit();
    const onCalmChange = () => {
      if (destroyed) return;
      if (calm.matches && state === "play" && scene) {
        finishImmediate();
      }
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => fit());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    bookEl.addEventListener("click", onBookClick);
    bookEl.addEventListener("minawa:end", onMinawaEnd);
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof calm.addEventListener === "function") calm.addEventListener("change", onCalmChange);

    fit();

    return {
      getState: () => ({
        id,
        mode: "v13",
        state,
        elapsed,
        face: lastFace,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(speaker),
        audioState: speaker ? speaker.state : "none",
        shown,
        popped,
        finished,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        ready: Boolean(scene)
      }),
      play: () => play({ detail: 1 }),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        chrome.destroy();
        bookEl.removeEventListener("click", onBookClick);
        bookEl.removeEventListener("minawa:end", onMinawaEnd);
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof calm.removeEventListener === "function") calm.removeEventListener("change", onCalmChange);
      }
    };
  }

  /* ==========================================================================
     Frosh v14 Full-Stage Canvas Picture Book ("ひとっとび")
     Canonical spec: v14_spec/Muse_Jiu_World_v14/00_START_HERE.md, source/cues.json & preview/index.html
     Flip STORY_BOOK_ENABLED.frosh to "v7.1", "v7", "v4" or false to roll back immediately.
     ========================================================================== */
  function mountFroshV14(hostEl, opts) {
    const {
      id = "frosh",
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onFallback
    } = opts || {};

    if (!hostEl || !person) {
      if (typeof onFallback === "function") onFallback("missing_host");
      return null;
    }

    const f14Src = file => resolveAsset("stories/frosh_v14/" + file);

    // Exact canonical coordinates & assets from v14_spec/Muse_Jiu_World_v14/source/cues.json & preview/index.html
    const C = {
      rest: "frog-rest.webp",
      jump: "frog-jump.webp",
      w: {
        base: "w.webp",
        look: "w-side.webp",
        blink: "w-blink.webp",
        at: [288, 321],
        leaf: [1296, 654],
        hood: [489, 159],
        size: 158,
        apex: 66
      },
      v: {
        base: "v.webp",
        look: "v-side.webp",
        blink: "v-blink.webp",
        at: [168, 834],
        leaf: [783, 1115],
        hood: [328, 696],
        size: 137,
        apex: 443
      }
    };

    const WAIT_SAY = "「ここに、おいで！」";
    const END_SAY = "「……そっち！？」";
    const WAIT_DESC = "いちごの丘で、フロッシュが葉っぱの上のアマガエルに手を差し出している。";
    const PLAY_DESC = "アマガエルが、葉っぱからぴょん！";
    const END_DESC = "アマガエルは手を飛び越して、フードのてっぺんにちょこん。フロッシュがこちらを見て笑う。";
    const TAKEOFF_T = 0.58;
    const BLINK_START = 1.01;
    const LANDING_T = 1.45;
    const BLINK_END = 1.62;
    const REVEAL_T = 1.98;
    const COMPLETE_T = 3.92;

    const bookIconSvg =
      '<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
        '<path d="M12 6C9.5 4.2 5.8 4 3 5.2v12.8c2.8-1.2 6.5-1 9 .8m0-12.8c2.5-1.8 6.2-2 9-.8v12.8c-2.8-1.2-6.5-1-9 .8M12 6v12.8"/>' +
      "</svg>";

    hostEl.innerHTML =
      '<div class="frosh14-root" data-frosh-v14="true">' +
        '<div class="frosh14-stage" data-f14="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-f14="sound"', soundLabelAttr: 'data-f14="sound-label"' }) +
          '<div class="frosh14-status" data-f14="note" role="status">雨の泉　　フロッシュ</div>' +
          '<section class="frosh14-book-plate" data-f14="book" aria-labelledby="frosh14-title">' +
            '<canvas class="frosh14-art" data-f14="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="frosh14-caption">' +
              '<div class="frosh14-name">雨の泉　フロッシュ</div>' +
              '<h1 class="frosh14-title" id="frosh14-title">ひとっとび</h1>' +
              '<p class="frosh14-say" data-f14="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="frosh14-hit" data-f14="hit" aria-label="アマガエルにふれて跳ばせる"><i></i></button>' +
            '<button type="button" class="frosh14-again" data-f14="again" title="もう一度" hidden>' +
              '<svg class="frosh14-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-f14="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundWaves = q("waves");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const cap = x => Math.min(1, Math.max(0, x));
    const smooth = x => cap(x) ** 2 * (3 - 2 * cap(x));

    const files = {};
    function loadImage(name) {
      if (files[name]) return files[name];
      const promise = new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => {
          if (typeof im.decode === "function") {
            im.decode().then(() => resolve(im), () => resolve(im));
          } else {
            resolve(im);
          }
        };
        im.onerror = () => {
          delete files[name];
          reject(new Error("Image load failed: " + name));
        };
        im.src = f14Src(name);
      });
      files[name] = promise;
      return promise;
    }

    let destroyed = false;
    let shown = true;
    let state = "ready";
    let scene = null;
    let currentKey = "";
    let generation = 0;
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let speaker = null;
    let enabled = false;
    let sources = [];
    let leapSound = false;
    let landSound = false;
    let finished = false;
    let finishedFired = false;
    let keyboard = false;
    let lastFace = "side";
    let lastFrogPos = "leaf";
    let stageObserver = null;
    let stageResizeObserver = null;
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function unlockAudio() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!speaker) speaker = new AudioCtx();
        speaker.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      if (!speaker) return;
      const prev = speaker;
      speaker = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function note(f1, f2, len, vol, offset = 0) {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      const a = speaker;
      const t = a.currentTime + offset;
      const g = a.createGain();
      const osc = a.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f2, t + len * 0.62);
      g.gain.setValueAtTime(0.00001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.00001, t + len);
      osc.connect(g);
      g.connect(a.destination);
      osc.onended = () => { sources = sources.filter(x => x !== osc); };
      sources.push(osc);
      osc.start(t);
      osc.stop(t + len + 0.01);
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !scene) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function drawFrog(t) {
      const { p, frog, jump } = scene;
      const { leaf, hood, size, apex } = p;
      const u = cap((t - TAKEOFF_T) / (LANDING_T - TAKEOFF_T));
      const quiet = calm.matches;
      let air = u > 0 && u < 1;
      let onTop = u >= 1;
      if (quiet) {
        air = false;
        onTop = t > 1.18;
      }
      const shadow = (pt, alpha) => {
        if (alpha <= 0) return;
        ctx.save();
        ctx.translate(pt[0], pt[1]);
        ctx.scale(size * 0.47, size * 0.076);
        const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        sh.addColorStop(0, "rgba(77,35,12,.54)");
        sh.addColorStop(1, "rgba(76,25,8,0)");
        ctx.globalAlpha = cap(alpha);
        ctx.fillStyle = sh;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      };
      if (air) {
        lastFrogPos = "air";
        // A parabola constrained by the launch, crest and landing heights.
        const x = leaf[0] + (hood[0] - leaf[0]) * u;
        const a = Math.sqrt(leaf[1] - 0.24 * size - apex);
        const b = Math.sqrt(hood[1] - 0.24 * size - apex);
        const y = apex + (a - (a + b) * u) ** 2;
        const slope = (2 * (a + b) * (a - (a + b) * u)) / (leaf[0] - hood[0]);
        const fold = p === C.v ? 0.63 : 0.71;
        const stretch = u < fold;
        const w = stretch ? size * 1.34 : size;
        const theta = stretch
          ? Math.max(-0.52, Math.atan(slope) - 0.51)
          : -0.25 * Math.sin(((u - fold) / (1 - fold)) * Math.PI);
        shadow(leaf, 1 - u * 14);
        shadow(hood, (u - 0.86) / 0.14);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(theta);
        if (stretch) {
          ctx.drawImage(jump, -0.355 * w, -0.32 * w, w, (w * jump.height) / jump.width);
        } else {
          ctx.drawImage(frog, -0.5 * w, -0.335 * w, w, (w * frog.height) / frog.width);
        }
        ctx.restore();
        return;
      }
      lastFrogPos = onTop ? "hood" : "leaf";
      const pt = onTop ? hood : leaf;
      let qSquash = 0;
      if (!quiet) {
        if (!onTop) {
          qSquash = 0.105 * smooth((t - 0.18) / 0.27) * (1 - smooth((t - 0.47) / 0.11));
        } else {
          const h = t - LANDING_T;
          qSquash = 0.135 * Math.sin(h * 22) * Math.exp(-h * 9);
        }
      }
      shadow(pt, 1);
      ctx.save();
      ctx.translate(pt[0], pt[1]);
      ctx.scale(1 + qSquash * 0.48, 1 - qSquash);
      ctx.drawImage(frog, -0.5 * size, -0.574 * size, size, (size * frog.height) / frog.width);
      ctx.restore();
    }

    function paint() {
      if (!scene || !ctx) return;
      const { p, bg, side, blink } = scene;
      const t = elapsed;
      ctx.drawImage(bg, 0, 0);
      if (t < BLINK_START) {
        ctx.drawImage(side, p.at[0], p.at[1]);
        lastFace = "side";
      } else if (t < BLINK_END) {
        ctx.drawImage(blink, p.at[0], p.at[1]);
        lastFace = "blink";
      } else {
        lastFace = "reader";
      }
      drawFrog(t);
    }

    function finishImmediate() {
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = COMPLETE_T;
      leapSound = true;
      landSound = true;
      finished = true;
      state = "done";
      hitBtn.hidden = true;
      againBtn.hidden = false;
      bookEl.classList.add("hush", "invite");
      sayEl.textContent = END_SAY;
      artEl.setAttribute("aria-label", END_DESC);
      paint();
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("frosh:end", { bubbles: true }));
    }

    function frame(now) {
      if (destroyed || state !== "play" || !isActiveView()) {
        raf = 0;
        return;
      }
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (last) {
        elapsed += Math.min(0.085, Math.max(0, (now - last) / 1000));
      }
      last = now;
      paint();
      if (elapsed >= TAKEOFF_T && !leapSound) {
        leapSound = true;
        note(390, 1090, 0.25, 0.064);
      }
      if (elapsed >= LANDING_T && !landSound) {
        landSound = true;
        note(300, 140, 0.18, 0.091);
        note(760, 520, 0.18, 0.031, 0.025);
      }
      if (elapsed >= REVEAL_T && !finished) {
        finished = true;
        bookEl.classList.add("invite");
        artEl.setAttribute("aria-label", END_DESC);
        sayEl.textContent = END_SAY;
      }
      if (elapsed < COMPLETE_T) {
        raf = requestAnimationFrame(frame);
        return;
      }
      raf = 0;
      state = "done";
      againBtn.hidden = false;
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("frosh:end", { bubbles: true }));
    }

    async function fit() {
      if (destroyed) return;
      const token = ++generation;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = h > w ? "v" : "w";
      const p = C[key];
      try {
        const [bg, side, blink, frog, jump] = await Promise.all(
          [p.base, p.look, p.blink, C.rest, C.jump].map(loadImage)
        );
        if (token !== generation || destroyed) return;
        scene = { p, bg, side, blink, frog, jump };
        currentKey = key;
        const scale = Math.min(w / bg.width, h / bg.height);
        artEl.width = bg.width;
        artEl.height = bg.height;
        bookEl.style.width = scale * bg.width + "px";
        bookEl.style.height = scale * bg.height + "px";
        bookEl.classList.toggle("tall", key === "v");
        hitBtn.style.left = (100 * p.leaf[0]) / bg.width + "%";
        hitBtn.style.top = (100 * (p.leaf[1] - p.size * 0.23)) / bg.height + "%";
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        paint();
        bookEl.style.visibility = "visible";
        noteEl.hidden = true;
      } catch {
        if (token === generation && !destroyed) {
          noteEl.hidden = false;
          noteEl.textContent = "絵を読み込めませんでした。もう一度開いてください。";
        }
      }
    }

    function play(ev) {
      if (destroyed || !scene || state !== "ready") return;
      keyboard = Boolean(ev && ev.detail === 0);
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (enabled) unlockAudio();
      stopSound();
      state = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.add("hush");
      sayEl.textContent = "";
      artEl.setAttribute("aria-label", PLAY_DESC);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = 0;
      finished = false;
      leapSound = false;
      landSound = false;
      state = "ready";
      keyboard = false;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.remove("hush", "invite");
      hitBtn.hidden = false;
      sayEl.textContent = WAIT_SAY;
      artEl.setAttribute("aria-label", WAIT_DESC);
      paint();
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(ev) {
      if (destroyed || state === "play") return;
      reset(Boolean(ev && ev.detail === 0));
    }

    function onBookClick(ev) {
      if (ev.target === bookEl) play(ev);
    }

    function onSoundClick() {
      if (destroyed) return;
      if (!unlockAudio()) {
        soundBtn.hidden = true;
        return;
      }
      enabled = !enabled;
      if (enabled) {
        speaker.resume().catch(() => {});
      } else {
        stopSound();
        speaker.suspend().catch(() => {});
      }
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute("aria-label", enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます");
      if (soundWaves) {
        soundWaves.setAttribute("d", enabled ? "M16 8q4 4 0 8M19 5q7 7 0 14" : "M16 10l5 5m0-5-5 5");
      }
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
        return;
      }
      if (enabled && speaker) speaker.resume().catch(() => {});
      if (state === "play" && scene) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }

    const onFroshEnd = () => {
      chrome.setEnded(true);
      confirmFinishedOnce();
    };
    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => fit();
    const onCalmChange = () => {
      if (destroyed) return;
      if (calm.matches && state === "play" && scene) {
        finishImmediate();
      }
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => fit());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    bookEl.addEventListener("click", onBookClick);
    bookEl.addEventListener("frosh:end", onFroshEnd);
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof calm.addEventListener === "function") calm.addEventListener("change", onCalmChange);

    fit();

    return {
      getState: () => ({
        id,
        mode: "v14",
        state,
        elapsed,
        face: lastFace,
        frogPos: lastFrogPos,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(speaker),
        audioState: speaker ? speaker.state : "none",
        shown,
        leapSound,
        landSound,
        finished,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        ready: Boolean(scene)
      }),
      play: () => play({ detail: 1 }),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        chrome.destroy();
        bookEl.removeEventListener("click", onBookClick);
        bookEl.removeEventListener("frosh:end", onFroshEnd);
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof calm.removeEventListener === "function") calm.removeEventListener("change", onCalmChange);
      }
    };
  }

  /* ==========================================================================
     Tsuyu v15 Full-Stage Canvas Picture Book ("ぽん、ぽん。")
     Canonical spec: v15_spec/Muse_Jiu_World_v15/00_START_HERE.md, source/cues.json & preview/index.html
     ========================================================================== */
  function mountTsuyuV15(hostEl, opts) {
    const {
      id = "tsuyu",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset
    } = opts || {};

    if (!hostEl) return null;

    const BASE = "stories/tsuyu_v15/";
    const t15Src = name => resolveAsset(BASE + name);

    // Exact canonical coordinates, assets, pitches and cues from v15_spec/Muse_Jiu_World_v15/source/cues.json & preview/index.html
    const C = {
      leaves: ["leaf2.webp", "leaf1.webp", "leaf0.webp"],
      samples: ["leaf_c5.mp3", "leaf_e5.mp3", "leaf_g5.mp3"],
      look: "eyes-side.webp",
      blink: "eyes-blink.webp",
      hz: [523.251, 659.255, 783.991],
      notes: [[0.72, 0], [1.32, 1], [1.92, 2], [2.82, 1], [3.12, 0]],
      w: {
        base: "w.webp",
        at: [1064, 277],
        pads: [[216, 789, 267], [425, 709, 219], [592, 780, 176]],
        fall: 398
      },
      v: {
        base: "v.webp",
        at: [422, 562],
        pads: [[188, 1401, 307], [446, 1329, 256], [702, 1424, 215]],
        fall: 376
      }
    };

    const WAIT_SAY = "「しっ。きいてて。」";
    const END_SAY = "「ね、雨のピアノ。」";
    const WAIT_DESC = "葉の傘の下で、梅雨が水に浮かぶ三枚の葉っぱを見つめ、耳に手をあてている。";
    const PLAY_DESC = "三枚の葉っぱに雨が落ちて、ぽん、ぽん。梅雨は目を閉じて聴いている。";
    const END_DESC = "梅雨が目を開けて、こちらを見てほほえむ。三枚の葉っぱにふれると、ひとつずつ音が鳴る。";
    const CLOSE_EYES_T = 1.00;
    const LOOK_UP_T = 3.68;
    const ANSWER_T = 4.02;
    const COMPLETE_T = 5.44;

    hostEl.innerHTML =
      '<div class="tsuyu15-root" data-tsuyu-v15="true">' +
        '<div class="tsuyu15-stage" data-t15="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-t15="sound"', soundLabelAttr: 'data-t15="sound-label"' }) +
          '<div class="tsuyu15-status" data-t15="note" role="status">雨の泉　　梅雨</div>' +
          '<section class="tsuyu15-book-plate" data-t15="book" aria-labelledby="tsuyu15-title">' +
            '<canvas class="tsuyu15-art" data-t15="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="tsuyu15-caption">' +
              '<div class="tsuyu15-name">雨の泉　梅雨</div>' +
              '<h1 class="tsuyu15-title" id="tsuyu15-title">ぽん、ぽん。</h1>' +
              '<p class="tsuyu15-say" data-t15="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="tsuyu15-hit" data-t15="hit" aria-label="葉っぱにふれて雨の音をきく"><i></i></button>' +
            '<button type="button" class="tsuyu15-again" data-t15="again" title="もう一度" hidden>' +
              '<svg class="tsuyu15-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-t15="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const keys = ["ド", "ミ", "ソ"].map((pitch, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.hidden = true;
      key.className = "tsuyu15-key";
      key.dataset.t15Key = String(i);
      key.setAttribute("aria-label", "葉っぱを鳴らす　" + pitch);
      bookEl.insertBefore(key, againBtn);
      return key;
    });

    const cap = x => Math.min(1, Math.max(0, x));
    const smooth = x => cap(x) ** 2 * (3 - 2 * cap(x));

    const files = {};
    function loadImage(name) {
      if (files[name]) return files[name];
      const promise = new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => {
          if (typeof im.decode === "function") {
            im.decode().then(() => resolve(im), () => resolve(im));
          } else {
            resolve(im);
          }
        };
        im.onerror = () => {
          delete files[name];
          reject(new Error("Image load failed: " + name));
        };
        im.src = t15Src(name);
      });
      files[name] = promise;
      return promise;
    }

    let destroyed = false;
    let shown = true;
    let state = "ready";
    let scene = null;
    let currentKey = "";
    let generation = 0;
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let speaker = null;
    let enabled = Boolean(
      window.__springUI &&
      typeof window.__springUI.isAudioEnabled === "function" &&
      window.__springUI.isAudioEnabled()
    );
    const LEAF_SAMPLE_GAIN = 0.6;
    const sampleBytes = [null, null, null];
    const sampleBytesPromises = [null, null, null];
    let sampleBuffers = [null, null, null];
    let sampleDecodeInFlight = [false, false, false];
    let sources = [];
    let index = 0;
    let finished = false;
    let finishedFired = false;
    let keyboard = false;
    let pulses = [];
    let strikeCount = 0;
    let audiblePingCount = 0;
    let samplePingCount = 0;
    let fallbackPingCount = 0;
    let lastFace = "side";
    let stageObserver = null;
    let stageResizeObserver = null;
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function syncSoundUI() {
      if (!soundBtn) return;
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute(
        "aria-label",
        enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます"
      );
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }
    syncSoundUI();

    function dataUrlToArrayBuffer(url) {
      const comma = url.indexOf(",");
      if (comma < 0) throw new Error("Invalid data URL");
      const bin = atob(url.slice(comma + 1));
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      return bytes.buffer;
    }

    function decodeAudio(audioCtx, arrayBuffer) {
      const copy = arrayBuffer.slice(0);
      return new Promise((resolve, reject) => {
        try {
          const res = audioCtx.decodeAudioData(copy, resolve, reject);
          if (res && typeof res.then === "function") {
            res.then(resolve, reject);
          }
        } catch (err) {
          reject(err);
        }
      });
    }

    function fetchSampleBytes(i) {
      if (sampleBytes[i]) return Promise.resolve(sampleBytes[i]);
      if (sampleBytesPromises[i]) return sampleBytesPromises[i];
      const name = C.samples[i];
      if (!name) return Promise.resolve(null);
      const url = t15Src(name);
      const p = (
        typeof url === "string" && url.startsWith("data:")
          ? Promise.resolve().then(() => dataUrlToArrayBuffer(url))
          : fetch(url).then(res => {
              if (!res.ok) throw new Error("Sample HTTP " + res.status);
              return res.arrayBuffer();
            })
      ).then(buf => {
        sampleBytes[i] = buf;
        return buf;
      }).catch(() => {
        sampleBytesPromises[i] = null;
        return null;
      });
      sampleBytesPromises[i] = p;
      return p;
    }

    function preloadSampleBytes() {
      for (let i = 0; i < C.samples.length; i++) {
        fetchSampleBytes(i);
      }
    }

    function ensureSamplesDecoded(audioCtx) {
      if (!audioCtx || destroyed) return;
      for (let i = 0; i < C.samples.length; i++) {
        if (sampleBuffers[i] || sampleDecodeInFlight[i]) continue;
        sampleDecodeInFlight[i] = true;
        fetchSampleBytes(i).then(raw => {
          if (!raw || destroyed || speaker !== audioCtx) return null;
          return decodeAudio(audioCtx, raw);
        }).then(decoded => {
          if (decoded && !destroyed && speaker === audioCtx) {
            sampleBuffers[i] = decoded;
          }
        }).catch(() => {
          // Decode failure falls back to synth ping automatically
        }).finally(() => {
          sampleDecodeInFlight[i] = false;
        });
      }
    }

    function unlockAudio() {
      if (!enabled) return false;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!speaker) speaker = new AudioCtx();
        if (speaker.state === "suspended") speaker.resume().catch(() => {});
        ensureSamplesDecoded(speaker);
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
        try { s.disconnect(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      sampleBuffers = [null, null, null];
      sampleDecodeInFlight = [false, false, false];
      if (!speaker) return;
      const prev = speaker;
      speaker = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function pingSynth(a, t, i) {
      const base = C.hz[i];
      if (!base) return false;
      for (const [ratio, vol, decay] of [
        [1, 0.103, 1.23],
        [2.004, 0.042, 0.68],
        [3.011, 0.015, 0.28],
        [4.031, 0.008, 0.15],
        [0.5, 0.027, 0.58]
      ]) {
        const g = a.createGain();
        const o = a.createOscillator();
        o.frequency.setValueAtTime(base * ratio, t);
        g.gain.setValueAtTime(0.00001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(vol * 0.26, t + 0.087);
        g.gain.exponentialRampToValueAtTime(0.00001, t + decay);
        o.connect(g);
        g.connect(a.destination);
        o.onended = () => {
          sources = sources.filter(x => x !== o);
          try { o.disconnect(); g.disconnect(); } catch {}
        };
        sources.push(o);
        o.start(t);
        o.stop(t + decay + 0.015);
      }
      fallbackPingCount++;
      return true;
    }

    function ping(i) {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      if (i < 0 || i >= C.hz.length) return;
      const a = speaker;
      const t = a.currentTime;
      const buf = sampleBuffers[i];
      if (buf) {
        try {
          const g = a.createGain();
          g.gain.setValueAtTime(LEAF_SAMPLE_GAIN, t);
          const src = a.createBufferSource();
          src.buffer = buf;
          src.connect(g);
          g.connect(a.destination);
          src.onended = () => {
            sources = sources.filter(x => x !== src);
            try { src.disconnect(); g.disconnect(); } catch {}
          };
          sources.push(src);
          src.start(t);
          samplePingCount++;
          audiblePingCount++;
          return;
        } catch {
          // Fall through to synth ping if sample playback fails
        }
      } else {
        ensureSamplesDecoded(a);
      }
      if (pingSynth(a, t, i)) {
        audiblePingCount++;
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !scene) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function oval(x, y, w, h) {
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    }

    function ripple(x, y, w, t) {
      if (t < 0 || t > 1.2) return;
      ctx.save();
      ctx.translate(x, y);
      for (let j = 0; j < 2; j++) {
        const age = (t - j * 0.15) / 1.03;
        if (age <= 0 || age >= 1) continue;
        const radius = w * (0.32 + 0.5 * (1 - (1 - age) ** 2));
        ctx.globalAlpha = 0.74 * (1 - age);
        ctx.strokeStyle = "#426c70";
        ctx.lineWidth = 2.5;
        oval(0, 1, radius, radius * 0.265);
        ctx.stroke();
        ctx.strokeStyle = "#ffffec";
        ctx.lineWidth = 3;
        oval(0, 4, radius, radius * 0.265);
        ctx.stroke();
      }
      ctx.restore();
    }

    function rain(x, y, r, a) {
      ctx.save();
      ctx.globalAlpha = cap(a);
      ctx.translate(x, y);
      ctx.scale(r, r);
      const g = ctx.createLinearGradient(-1, -0.5, 0.7, 0.5);
      g.addColorStop(0, "#fffffa");
      g.addColorStop(0.3, "#c2f3ee");
      g.addColorStop(0.73, "#77b6cb");
      g.addColorStop(1, "#efffff");
      ctx.fillStyle = g;
      ctx.lineWidth = 0.13;
      ctx.strokeStyle = "#5b8994";
      ctx.beginPath();
      ctx.moveTo(0, -2.4);
      ctx.bezierCurveTo(-0.6, -1.18, -1, -0.6, -1, 0);
      ctx.bezierCurveTo(-1, 1.4, 1, 1.4, 1, 0);
      ctx.bezierCurveTo(1, -0.6, 0.6, -1.18, 0, -2.4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      oval(-0.38, -0.32, 0.215, 0.46);
      ctx.fill();
      ctx.restore();
    }

    function music(x, y, unit, i, t) {
      if (t < 0 || t > 0.94) return;
      const qVal = t / 0.94;
      const little = calm.matches;
      ctx.save();
      ctx.globalAlpha = cap(9 * qVal) * smooth((1 - qVal) * 2.25);
      ctx.translate(
        x + (little ? 0 : Math.sin(qVal * 4 + i * 2) * unit * 0.37),
        y - unit * (little ? 1.45 : 0.74 + 2.38 * (1 - (1 - qVal) ** 2))
      );
      ctx.rotate(little ? 0 : Math.sin(qVal * 5 + i) * 0.135 + 0.12);
      ctx.scale(unit / 54, unit / 54);
      ctx.beginPath();
      ctx.moveTo(5, 5);
      ctx.lineTo(5, -37);
      ctx.quadraticCurveTo(8, -40, 11, -35);
      ctx.bezierCurveTo(15, -24, 38, -22, 24, -2);
      ctx.quadraticCurveTo(24, -15, 11, -17);
      ctx.lineTo(11, 7);
      ctx.bezierCurveTo(11, 20, -16, 25, -15, 12);
      ctx.quadraticCurveTo(-14, 2, 5, 5);
      ctx.closePath();
      ctx.shadowColor = "#3344326e";
      ctx.shadowOffsetY = 2.2;
      ctx.shadowBlur = 2.8;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#fff7d8";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = ["#337d79", "#ac6553", "#71699a"][i];
      ctx.fill();
      ctx.restore();
    }

    function paint() {
      if (!scene || !ctx) return;
      const { p, bg, side, blink, leaves } = scene;
      const t = elapsed;
      const quiet = calm.matches;
      ctx.drawImage(bg, 0, 0);
      if (t < CLOSE_EYES_T) {
        ctx.drawImage(side, p.at[0], p.at[1]);
        lastFace = "side";
      } else if (t < LOOK_UP_T) {
        ctx.drawImage(blink, p.at[0], p.at[1]);
        lastFace = "blink";
      } else {
        lastFace = "reader";
      }

      const events = C.notes.concat(pulses);
      const unit = p === C.v ? 61 : 50;
      const ages = [100, 100, 100];
      for (const [when, i] of events) {
        const a = t - when;
        if (a < 0 || a > 1.24) continue;
        const [x, y, w] = p.pads[i];
        ages[i] = Math.min(ages[i], a);
        if (!quiet) ripple(x, y + w * 0.07, w, a);
      }
      for (const i of [1, 2, 0]) {
        const [x, y, w] = p.pads[i];
        const a = ages[i];
        const h = (w * leaves[i].height) / leaves[i].width;
        const z = quiet || a > 1 ? 0 : Math.sin(19 * a) * Math.exp(-a * 4.8);
        ctx.save();
        ctx.translate(x, y + 0.07 * w);
        ctx.scale(w * 0.53, w * 0.12);
        const shade = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
        shade.addColorStop(0, "#1b493aba");
        shade.addColorStop(1, "#1b493a00");
        ctx.fillStyle = shade;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();

        ctx.save();
        ctx.translate(x, y + 0.074 * w * z);
        ctx.rotate(z * 0.123 * (i === 1 ? -1 : 1));
        if (i === 1) ctx.scale(-1, 1);
        ctx.drawImage(leaves[i], -w / 2, -h / 2, w, h);
        if (a < 0.26) {
          ctx.globalCompositeOperation = "source-atop";
          ctx.globalAlpha = 0.6 * (1 - a / 0.26);
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.25);
          glow.addColorStop(0, "#fffea7");
          glow.addColorStop(1, "#fff7be00");
          ctx.fillStyle = glow;
          ctx.fillRect(-w * 0.25, -w * 0.25, w * 0.5, w * 0.5);
        }
        ctx.restore();
      }
      for (const [when, i] of events) {
        const a = t - when;
        const [x, y] = p.pads[i];
        const s = unit / 4.9;
        if (!quiet && a < 0 && a > -0.51) {
          const qVal = 1 + a / 0.51;
          rain(x, y - s - p.fall * (1 - qVal * qVal), s, smooth(qVal * 4));
        }
        if (!quiet && a >= 0 && a < 0.24) {
          const qVal = a / 0.24;
          for (const d of [-1, 1]) {
            ctx.save();
            ctx.globalAlpha = 1 - qVal * qVal;
            ctx.fillStyle = "#efffff";
            ctx.strokeStyle = "#69adad";
            ctx.lineWidth = 1.6;
            oval(x + d * s * (0.3 + 4.4 * qVal), y - s * (0.3 + 10 * qVal * (1 - qVal)), s * 0.38, s * 0.46);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
        music(x, y, unit, i, a);
      }
    }

    function finishImmediate() {
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = COMPLETE_T;
      index = C.notes.length;
      pulses = [];
      finished = true;
      state = "done";
      hitBtn.hidden = true;
      againBtn.hidden = false;
      keys.forEach(k => { k.hidden = false; });
      bookEl.classList.add("hush", "invite");
      sayEl.textContent = END_SAY;
      artEl.setAttribute("aria-label", END_DESC);
      paint();
      if (keyboard) {
        keys[0].focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("tsuyu:end", { bubbles: true }));
    }

    function frame(now) {
      if (destroyed || (state !== "play" && state !== "done") || !isActiveView()) {
        raf = 0;
        return;
      }
      if (state === "play" && calm.matches) {
        finishImmediate();
        return;
      }
      if (last) {
        elapsed += Math.max(0, Math.min(0.09, (now - last) / 1000));
      }
      last = now;
      while (index < C.notes.length && C.notes[index][0] <= elapsed) {
        ping(C.notes[index++][1]);
      }
      pulses = pulses.filter(([t]) => elapsed - t < 1.3);
      paint();
      if (elapsed >= ANSWER_T && !finished) {
        finished = true;
        bookEl.classList.add("invite");
        artEl.setAttribute("aria-label", END_DESC);
        sayEl.textContent = END_SAY;
      }
      if (elapsed >= COMPLETE_T && state === "play") {
        state = "done";
        againBtn.hidden = false;
        keys.forEach(k => { k.hidden = false; });
        if (keyboard) {
          keys[0].focus({ preventScroll: true });
          keyboard = false;
        }
        bookEl.dispatchEvent(new CustomEvent("tsuyu:end", { bubbles: true }));
      }
      raf = (state === "play" || pulses.length) ? requestAnimationFrame(frame) : 0;
    }

    async function fit() {
      if (destroyed) return;
      const token = ++generation;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = h > w ? "v" : "w";
      const p = C[key];
      try {
        const [bg, side, blink, ...leaves] = await Promise.all(
          [p.base, C.look, C.blink, ...C.leaves].map(loadImage)
        );
        if (token !== generation || destroyed) return;
        scene = { p, bg, side, blink, leaves };
        currentKey = key;
        const scale = Math.min(w / bg.width, h / bg.height);
        artEl.width = bg.width;
        artEl.height = bg.height;
        bookEl.style.width = scale * bg.width + "px";
        bookEl.style.height = scale * bg.height + "px";
        bookEl.classList.toggle("tall", key === "v");
        function place(node, i) {
          const [x, y, padW] = p.pads[i];
          node.style.left = (100 * x) / bg.width + "%";
          node.style.top = (100 * y) / bg.height + "%";
          node.style.width = (100 * padW) / bg.width + "%";
        }
        place(hitBtn, 0);
        keys.forEach(place);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        paint();
        bookEl.style.visibility = "visible";
        noteEl.hidden = true;
      } catch {
        if (token === generation && !destroyed) {
          noteEl.hidden = false;
          noteEl.textContent = "絵を読み込めませんでした。もう一度開いてください。";
        }
      }
    }

    function strike(i) {
      if (destroyed || !scene || state !== "done") return;
      if (enabled) unlockAudio();
      ping(i);
      strikeCount++;
      pulses = pulses.filter(e => e[1] !== i);
      pulses.push([elapsed, i]);
      paint();
      if (!raf && isActiveView()) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    function play(ev) {
      if (destroyed || !scene || state !== "ready") return;
      keyboard = Boolean(ev && ev.detail === 0);
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (enabled) unlockAudio();
      stopSound();
      state = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      keys.forEach(k => { k.hidden = true; });
      bookEl.classList.add("hush");
      sayEl.textContent = "";
      artEl.setAttribute("aria-label", PLAY_DESC);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = 0;
      index = 0;
      finished = false;
      state = "ready";
      keyboard = false;
      pulses = [];
      againBtn.hidden = true;
      chrome.setEnded(false);
      keys.forEach(k => { k.hidden = true; });
      bookEl.classList.remove("hush", "invite");
      hitBtn.hidden = false;
      sayEl.textContent = WAIT_SAY;
      artEl.setAttribute("aria-label", WAIT_DESC);
      paint();
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(ev) {
      if (destroyed || state === "play") return;
      reset(Boolean(ev && ev.detail === 0));
    }

    function onBookClick(ev) {
      if (ev.target === bookEl) play(ev);
    }

    function onSoundClick() {
      if (destroyed) return;
      const next = !enabled;
      if (next) {
        enabled = true;
        if (!unlockAudio()) {
          enabled = false;
          if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
            window.__springUI.setAudioEnabled(false);
          }
          soundBtn.hidden = true;
          return;
        }
      } else {
        enabled = false;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
      }
      if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
        window.__springUI.setAudioEnabled(enabled);
      }
      syncSoundUI();
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
        return;
      }
      if (enabled && speaker) speaker.resume().catch(() => {});
      if ((state === "play" || (state === "done" && pulses.length > 0)) && scene) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }

    const onTsuyuEnd = () => {
      chrome.setEnded(true);
      confirmFinishedOnce();
    };
    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => fit();
    const onCalmChange = () => {
      if (destroyed) return;
      if (calm.matches && state === "play" && scene) {
        finishImmediate();
      }
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => fit());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    const unbindKeys = keys.map((key, i) => bindSafeTap(key, () => strike(i)));
    bookEl.addEventListener("click", onBookClick);
    bookEl.addEventListener("tsuyu:end", onTsuyuEnd);
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof calm.addEventListener === "function") calm.addEventListener("change", onCalmChange);

    if (enabled) preloadSampleBytes();
    fit();

    return {
      getState: () => ({
        id,
        mode: "v15",
        state,
        elapsed,
        face: lastFace,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(speaker),
        audioState: speaker ? speaker.state : "none",
        shown,
        noteIndex: index,
        pulsesCount: pulses.length,
        strikeCount,
        audiblePingCount,
        samplePingCount,
        fallbackPingCount,
        samplesLoaded: sampleBuffers.map(b => Boolean(b)),
        sampleGain: LEAF_SAMPLE_GAIN,
        finished,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        keysHidden: keys.map(k => k.hidden),
        ready: Boolean(scene)
      }),
      play: () => play({ detail: 1 }),
      strike: i => strike(i),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        unbindKeys.forEach(fn => fn());
        chrome.destroy();
        bookEl.removeEventListener("click", onBookClick);
        bookEl.removeEventListener("tsuyu:end", onTsuyuEnd);
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof calm.removeEventListener === "function") calm.removeEventListener("change", onCalmChange);
      }
    };
  }

  /* ==========================================================================
     Azuri v16 / v16.1 Full-Stage Canvas Picture Book ("ほたるび")
     Canonical spec: alt_spec/Muse_Jiu_World_v16_1/ (v16.1) & v16_spec/Muse_Jiu_World_v16/ (v16)
     ========================================================================== */
  function mountAzuriV16(hostEl, opts) {
    const {
      id = "azuri",
      edition = "v16",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset
    } = opts || {};

    if (!hostEl) return null;

    const activeEdition = edition === "v16.1" ? "v16.1" : "v16";
    const BASE = activeEdition === "v16.1" ? "stories/azuri_v16_1/" : "stories/azuri_v16/";
    const a16Src = name => resolveAsset(BASE + name);

    // Exact canonical coordinates, assets and cues from v16_spec/Muse_Jiu_World_v16/source/cues.json & preview/index.html
    const C = {
      w: {
        base: "w.webp",
        look: "w-side.webp",
        blink: "w-blink.webp",
        at: [266, 250],
        start: [1271, 485],
        tip: [901, 387],
        size: 1.39,
        water: 690
      },
      v: {
        base: "v.webp",
        look: "v-side.webp",
        blink: "v-blink.webp",
        at: [182, 770],
        start: [787, 655],
        tip: [760, 885],
        size: 1.34,
        water: 1152
      }
    };

    const WAIT_SAY = "「……おいで。」";
    const END_SAY = "「……ちいさな、お星さま。」";
    const WAIT_DESC = "夜の泉。アズリが、ほたるにそっと指をさしだしている。";
    const PLAY_DESC = "ほたるが、アズリの指先へ。";
    const END_DESC = "指先のほたるが、ふわっと光る。アズリと目が合う。";
    const LANDING_T = 2.48;
    const CLOSE_EYES_T = 3.47;
    const OPEN_EYES_T = 3.68;
    const REVEAL_T = 3.96;
    const COMPLETE_T = 5.84;

    hostEl.innerHTML =
      '<div class="azuri16-root" data-azuri-v16="true" data-azuri-edition="' + activeEdition + '">' +
        '<div class="azuri16-stage" data-a16="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-a16="sound"', soundLabelAttr: 'data-a16="sound-label"', dark: true }) +
          '<div class="azuri16-status" data-a16="note" role="status">雨の泉　　アズリ</div>' +
          '<section class="azuri16-book-plate" data-a16="book" aria-labelledby="azuri16-title">' +
            '<canvas class="azuri16-art" data-a16="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="azuri16-caption">' +
              '<div class="azuri16-name">雨の泉　アズリ</div>' +
              '<h1 class="azuri16-title" id="azuri16-title">ほたるび</h1>' +
              '<p class="azuri16-say" data-a16="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="azuri16-hit" data-a16="hit" aria-label="ほたるにふれる"><i></i></button>' +
            '<button type="button" class="azuri16-again" data-a16="again" title="もう一度" hidden>' +
              '<svg class="azuri16-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id, dark: true }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-a16="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const cap = x => Math.min(1, Math.max(0, x));
    const smooth = x => cap(x) ** 2 * (3 - 2 * cap(x));

    const files = {};
    function loadImage(name) {
      if (files[name]) return files[name];
      const promise = new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => {
          if (typeof im.decode === "function") {
            im.decode().then(() => resolve(im), () => resolve(im));
          } else {
            resolve(im);
          }
        };
        im.onerror = () => {
          delete files[name];
          reject(new Error("Image load failed: " + name));
        };
        im.src = a16Src(name);
      });
      files[name] = promise;
      return promise;
    }

    let destroyed = false;
    let shown = true;
    let state = "ready";
    let scene = null;
    let currentKey = "";
    let generation = 0;
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let speaker = null;
    let enabled = Boolean(
      window.__springUI &&
      typeof window.__springUI.isAudioEnabled === "function" &&
      window.__springUI.isAudioEnabled()
    );
    let sources = [];
    let lit = false;
    let finished = false;
    let finishedFired = false;
    let keyboard = false;
    let audibleNoteCount = 0;
    let lastFace = "side";
    let stageObserver = null;
    let stageResizeObserver = null;
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function syncSoundUI() {
      if (!soundBtn) return;
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute(
        "aria-label",
        enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます"
      );
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }
    syncSoundUI();

    function unlockAudio() {
      if (!enabled) return false;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!speaker) speaker = new AudioCtx();
        if (speaker.state === "suspended") speaker.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      if (!speaker) return;
      const prev = speaker;
      speaker = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function note(f1, f2, len, vol, offset = 0) {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      const a = speaker;
      const t = a.currentTime + offset;
      const g = a.createGain();
      const osc = a.createOscillator();
      audibleNoteCount++;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f2, t + len * 0.62);
      g.gain.setValueAtTime(0.00001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.00001, t + len);
      osc.connect(g);
      g.connect(a.destination);
      osc.onended = () => { sources = sources.filter(x => x !== osc); };
      sources.push(osc);
      osc.start(t);
      osc.stop(t + len + 0.01);
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !scene) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function glow(x, y, r, a, squash = 1) {
      if (a <= 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, squash);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = cap(a);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      for (const [n, c] of [
        [0, "#fffeca"],
        [0.12, "#fff983ec"],
        [0.3, "#ffe947a6"],
        [0.55, "#ffc73747"],
        [1, "#ffad2400"]
      ]) {
        g.addColorStop(n, c);
      }
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.restore();
    }

    function leafOval(x, y, w, h, a, fill, edge, weight = 0.7) {
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, a, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = weight;
        ctx.stroke();
      }
    }

    function firefly(t) {
      const { p } = scene;
      const { tip, start } = p;
      const quiet = calm.matches;
      const f = quiet ? Number(t >= LANDING_T) : smooth((t - 0.14) / (LANDING_T - 0.14));
      const arc = Math.sin(f * Math.PI);
      const s = p.size;
      const x = start[0] + (tip[0] - start[0]) * f + arc * s * 18;
      const y = start[1] + (tip[1] - start[1]) * f - arc * s * (54 + 30 * f) + s * 18 * Math.sin(f * Math.PI * 2);
      const wings = quiet ? 1 - f : 1 - smooth((t - LANDING_T + 0.12) / 0.27);
      const pulse = quiet ? 0.86 : 0.78 + 0.17 * Math.cos(t * 5.8);
      const light =
        (1 - smooth((t - 1.83) / 0.67)) * pulse +
        smooth((t - LANDING_T - 0.02) / 0.72) * (1 - 0.38 * smooth((t - 3.36) / 1.48));
      const size = s * (0.87 + 0.13 * f);

      if (f < 0.48) glow(x, p.water, 58 * s, 0.34 * light * (1 - f / 0.48), 0.12);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.rotate((-0.28 + 0.16 * Math.sin(f * Math.PI * 3)) * (1 - f) - 0.36 * f);
      // The six feet meet the pad of the finger at y=0.
      ctx.translate(0, -10);
      glow(11, -1, 111, light * 0.88);
      if (f > 0.94) glow(-1, 9, 49, light * 0.33);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      function pen(col, width, pts) {
        ctx.strokeStyle = col;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      }
      for (let i = -1; i <= 1; i++) {
        pen("#514341", 1.05, [[i * 5 - 1, 3], [i * 7 + 1, 7], [i * 9 + 2, 9]]);
        pen("#312432", 1.2, [[i * 5 - 2, 3], [i * 7 - 3, 8], [i * 9 - 4, 10]]);
      }
      pen("#493343", 1, [[-12, -3], [-16, -8], [-20, -9]]);
      pen("#493343", 1, [[-12, -2], [-19, -5], [-21, -4]]);
      leafOval(4, 0, 13, 5.9, -0.04, "#423447", "#ffebae");
      leafOval(13, 0, 8.7, 5.7, -0.07, "#fff4a0", "#ffdd54", 1.3);
      leafOval(-11, 0, 4.8, 4.3, 0, "#211e32", "#edc794");
      leafOval(-12.5, -1.6, 1, 1, 0, "#fff2da");
      leafOval(-6, -1, 5.2, 5.7, 0.12, "#c35032", "#ffdf98");
      leafOval(-6, -3, 2.8, 2.1, 0.1, "#482c39");
      if (wings > 0) {
        const fl = quiet ? 0.6 : 0.5 + 0.49 * Math.cos(50 * t);
        for (const h of [0.62, 1]) {
          ctx.save();
          ctx.translate(-4, -2);
          ctx.rotate(-wings * (0.42 + 0.82 * fl) * h);
          leafOval(12, -1, 12.7, 3.7, 0, "#ffefbaaf", "#fff8d4", 0.85);
          pen("#fff8d0", 0.7, [[0, 0], [11, -1], [20, -1]]);
          ctx.restore();
        }
      }
      leafOval(3, -3, 10.7, 4.6, -0.04 - 0.34 * wings, "#252945", "#ffedbd", 0.83);
      leafOval(2, -5, 5.1, 0.67, -0.05 - 0.34 * wings, "#797994");
      glow(15, 0, 32, light);
      glow(15, 0, 13, light);
      ctx.restore();
    }

    function paint() {
      if (!scene || !ctx) return;
      const { p, bg, side, blink } = scene;
      const t = elapsed;
      ctx.drawImage(bg, 0, 0);
      if (t < CLOSE_EYES_T) {
        ctx.drawImage(side, p.at[0], p.at[1]);
        lastFace = "side";
      } else if (t < OPEN_EYES_T) {
        ctx.drawImage(blink, p.at[0], p.at[1]);
        lastFace = "blink";
      } else {
        lastFace = "reader";
      }
      firefly(t);
    }

    function finishImmediate() {
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = COMPLETE_T;
      lit = true;
      finished = true;
      state = "done";
      hitBtn.hidden = true;
      againBtn.hidden = false;
      bookEl.classList.add("hush", "invite");
      sayEl.textContent = END_SAY;
      artEl.setAttribute("aria-label", END_DESC);
      paint();
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("azuri:end", { bubbles: true }));
    }

    function frame(now) {
      if (destroyed || state !== "play" || !isActiveView()) {
        raf = 0;
        return;
      }
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (last) {
        elapsed += Math.max(0, Math.min(0.085, (now - last) / 1000));
      }
      last = now;
      paint();
      if (elapsed >= LANDING_T + 0.21 && !lit) {
        lit = true;
        note(987.77, 987.77, 1.75, 0.043);
        note(1480, 1480, 1.5, 0.016, 0.07);
        note(1975.53, 1975.53, 1.1, 0.014, 0.15);
      }
      if (elapsed >= REVEAL_T && !finished) {
        finished = true;
        bookEl.classList.add("invite");
        artEl.setAttribute("aria-label", END_DESC);
        sayEl.textContent = END_SAY;
      }
      if (elapsed < COMPLETE_T) {
        raf = requestAnimationFrame(frame);
        return;
      }
      raf = 0;
      state = "done";
      againBtn.hidden = false;
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("azuri:end", { bubbles: true }));
    }

    async function fit() {
      if (destroyed) return;
      const token = ++generation;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = h > w ? "v" : "w";
      const p = C[key];
      try {
        const [bg, side, blink] = await Promise.all(
          [p.base, p.look, p.blink].map(loadImage)
        );
        if (token !== generation || destroyed) return;
        scene = { p, bg, side, blink };
        currentKey = key;
        const scale = Math.min(w / bg.width, h / bg.height);
        artEl.width = bg.width;
        artEl.height = bg.height;
        bookEl.style.width = scale * bg.width + "px";
        bookEl.style.height = scale * bg.height + "px";
        bookEl.classList.toggle("tall", key === "v");
        hitBtn.style.left = (100 * p.start[0]) / bg.width + "%";
        hitBtn.style.top = (100 * p.start[1]) / bg.height + "%";
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        paint();
        bookEl.style.visibility = "visible";
        noteEl.hidden = true;
      } catch {
        if (token === generation && !destroyed) {
          noteEl.hidden = false;
          noteEl.textContent = "絵を読み込めませんでした。もう一度開いてください。";
        }
      }
    }

    function play(ev) {
      if (destroyed || !scene || state !== "ready") return;
      keyboard = Boolean(ev && ev.detail === 0);
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (enabled) unlockAudio();
      stopSound();
      state = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.add("hush");
      sayEl.textContent = "";
      artEl.setAttribute("aria-label", PLAY_DESC);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = 0;
      lit = false;
      finished = false;
      state = "ready";
      keyboard = false;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.remove("hush", "invite");
      hitBtn.hidden = false;
      sayEl.textContent = WAIT_SAY;
      artEl.setAttribute("aria-label", WAIT_DESC);
      paint();
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(ev) {
      if (destroyed || state === "play") return;
      reset(Boolean(ev && ev.detail === 0));
    }

    function onBookClick(ev) {
      if (ev.target === bookEl) play(ev);
    }

    function onSoundClick() {
      if (destroyed) return;
      const next = !enabled;
      if (next) {
        enabled = true;
        if (!unlockAudio()) {
          enabled = false;
          if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
            window.__springUI.setAudioEnabled(false);
          }
          soundBtn.hidden = true;
          return;
        }
      } else {
        enabled = false;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
      }
      if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
        window.__springUI.setAudioEnabled(enabled);
      }
      syncSoundUI();
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
        return;
      }
      if (enabled && speaker) speaker.resume().catch(() => {});
      if (state === "play" && scene) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }

    const onAzuriEnd = () => {
      chrome.setEnded(true);
      confirmFinishedOnce();
    };
    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => fit();
    const onCalmChange = () => {
      if (destroyed) return;
      if (calm.matches && state === "play" && scene) {
        finishImmediate();
      }
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => fit());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    bookEl.addEventListener("click", onBookClick);
    bookEl.addEventListener("azuri:end", onAzuriEnd);
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof calm.addEventListener === "function") calm.addEventListener("change", onCalmChange);

    fit();

    return {
      getState: () => ({
        id,
        mode: activeEdition,
        state,
        elapsed,
        face: lastFace,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(speaker),
        audioState: speaker ? speaker.state : "none",
        shown,
        lit,
        audibleNoteCount,
        finished,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        ready: Boolean(scene)
      }),
      play: () => play({ detail: 1 }),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        chrome.destroy();
        bookEl.removeEventListener("click", onBookClick);
        bookEl.removeEventListener("azuri:end", onAzuriEnd);
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof calm.removeEventListener === "function") calm.removeEventListener("change", onCalmChange);
      }
    };
  }

  /* ==========================================================================
     Riu v17.1 Full-Stage Canvas Picture Book ("よーい、どん！")
     Canonical spec: v17_spec/Muse_Jiu_World_v17_1/00_START_HERE.md, source/cues.json & preview/index.html
     - Tap the puddle to watch Riu jump in with a splash ("よーい、どん！").
     - Riu is animated by translating/scaling the bundled paper-cutout layer (riu.webp)
       with leg pieces sliding behind the petticoat during knee bend.
     - Eyes swap strictly via bundled eye patches at (300, 310) (448x252px):
       down.webp (t < 0.43) -> blink.webp (0.43 <= t < 2.04) -> base riu.webp (t >= 2.04).
       Zero whole-face regeneration or open-eye crossfade.
     - Dispatches riu:end on completion; bridges strictly once to onFinished + pond-story-finished.
     - Respects site-wide sound setting, prefers-reduced-motion, >=44px hit targets,
       ignores rapid taps during playback, and releases audio/rAF/listeners on leave.
     ========================================================================== */
  function mountRiuV17_1(hostEl, opts) {
    const {
      id = "riu",
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset
    } = opts || {};

    if (!hostEl) return null;

    const BASE = "stories/riu_v17_1/";
    const r17Src = name => resolveAsset(BASE + name);

    // Exact canonical coordinates, assets and cues from v17_spec/Muse_Jiu_World_v17_1/source/cues.json & preview/index.html
    const C = {
      girl: "riu.webp",
      look: "down.webp",
      blink: "blink.webp",
      w: {
        base: "w.webp",
        start: [1080, 609],
        tip: [1035, 763],
        scale: [0.323, 0.46],
        lift: 121
      },
      v: {
        base: "v.webp",
        start: [470, 1206],
        tip: [470, 1380],
        scale: [0.557, 0.718],
        lift: 286
      }
    };

    const WAIT_SAY = "「せーのっ！」";
    const END_SAY = "「つぎは、いっしょに！」";
    const WAIT_DESC = "リーウが水たまりのふちで、両手を広げている。";
    const PLAY_DESC = "リーウが水たまりに向かって、ぴょん！";
    const END_DESC = "ぱしゃん！　水たまりの真ん中で、リーウがこっちを見て笑う。";
    const LANDING_T = 1.23;
    const REVEAL_T = 2.29;
    const COMPLETE_T = 4.22;

    hostEl.innerHTML =
      '<div class="riu17-root" data-riu-v17="true" data-riu-edition="v17.1">' +
        '<div class="riu17-stage" data-r17="stage">' +
          sbTopBarMarkup({ soundAttr: 'data-r17="sound"', soundLabelAttr: 'data-r17="sound-label"', dark: false }) +
          '<div class="riu17-status" data-r17="note" role="status">雨の泉　　リーウ</div>' +
          '<section class="riu17-book-plate" data-r17="book" aria-labelledby="riu17-title">' +
            '<canvas class="riu17-art" data-r17="art" role="img" aria-label="' + WAIT_DESC + '"></canvas>' +
            '<div class="riu17-caption">' +
              '<div class="riu17-name">雨の泉　リーウ</div>' +
              '<h1 class="riu17-title" id="riu17-title">よーい、どん！</h1>' +
              '<p class="riu17-say" data-r17="say" aria-live="polite">' + WAIT_SAY + "</p>" +
            "</div>" +
            '<button type="button" class="riu17-hit" data-r17="hit" aria-label="水たまりにふれてジャンプ"><i></i></button>' +
            '<button type="button" class="riu17-again" data-r17="again" title="もう一度" hidden>' +
              '<svg class="riu17-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></svg>' +
              "<span>もう一度</span>" +
            "</button>" +
          "</section>" +
          sbBottomBarMarkup({ id, dark: false }) +
        "</div>" +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset(true) });

    const q = key => hostEl.querySelector('[data-r17="' + key + '"]');
    const stageEl = q("stage");
    const bookEl = q("book");
    const artEl = q("art");
    const ctx = artEl.getContext("2d");
    const sayEl = q("say");
    const hitBtn = q("hit");
    const againBtn = q("again");
    const soundBtn = q("sound");
    const soundLabel = q("sound-label");
    const noteEl = q("note");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const cap = x => Math.min(1, Math.max(0, x));
    const smooth = x => cap(x) ** 2 * (3 - 2 * cap(x));

    const files = {};
    function loadImage(name) {
      if (files[name]) return files[name];
      const promise = new Promise((resolve, reject) => {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => {
          if (typeof im.decode === "function") {
            im.decode().then(() => resolve(im), () => resolve(im));
          } else {
            resolve(im);
          }
        };
        im.onerror = () => {
          delete files[name];
          reject(new Error("Image load failed: " + name));
        };
        im.src = r17Src(name);
      });
      files[name] = promise;
      return promise;
    }

    let destroyed = false;
    let shown = true;
    let state = "ready";
    let scene = null;
    let currentKey = "";
    let generation = 0;
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let speaker = null;
    let enabled = Boolean(
      window.__springUI &&
      typeof window.__springUI.isAudioEnabled === "function" &&
      window.__springUI.isAudioEnabled()
    );
    let sources = [];
    let lit = false;
    let finished = false;
    let finishedFired = false;
    let keyboard = false;
    let audibleSoundCount = 0;
    let lastFace = "down";
    let stageObserver = null;
    let stageResizeObserver = null;
    const isActiveView = () => !destroyed && shown && !document.hidden;

    function syncSoundUI() {
      if (!soundBtn) return;
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.setAttribute(
        "aria-label",
        enabled ? "効果音：オン。押すとオフに切り替えます" : "効果音：オフ。押すとオンに切り替えます"
      );
      if (soundLabel) {
        soundLabel.textContent = enabled ? "on" : "off";
      }
    }
    syncSoundUI();

    function unlockAudio() {
      if (!enabled) return false;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!speaker) speaker = new AudioCtx();
        if (speaker.state === "suspended") speaker.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    function stopSound() {
      for (const s of sources) {
        try { s.stop(); } catch {}
      }
      sources = [];
    }

    function closeSound() {
      stopSound();
      if (!speaker) return;
      const prev = speaker;
      speaker = null;
      try { prev.close().catch(() => {}); } catch {}
    }

    function note(f1, f2, len, vol, offset = 0) {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      const a = speaker;
      const t = a.currentTime + offset;
      const g = a.createGain();
      const osc = a.createOscillator();
      audibleSoundCount++;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f2, t + len * 0.62);
      g.gain.setValueAtTime(0.00001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.00001, t + len);
      osc.connect(g);
      g.connect(a.destination);
      osc.onended = () => { sources = sources.filter(x => x !== osc); };
      sources.push(osc);
      osc.start(t);
      osc.stop(t + len + 0.01);
    }

    function splashSound() {
      if (!enabled || !speaker || destroyed || !isActiveView()) return;
      const a = speaker;
      const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.55), a.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / a.sampleRate;
        d[i] = (Math.random() * 2 - 1) * Math.min(1, t * 155) * Math.exp(-t * 9) * 0.29;
      }
      const n = a.createBufferSource();
      const filter = a.createBiquadFilter();
      audibleSoundCount++;
      n.buffer = b;
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(620, a.currentTime);
      filter.frequency.exponentialRampToValueAtTime(4250, a.currentTime + 0.37);
      filter.Q.value = 0.55;
      n.connect(filter);
      filter.connect(a.destination);
      n.onended = () => { sources = sources.filter(x => x !== n); };
      sources.push(n);
      n.start();
      note(155, 72, 0.18, 0.14);
      for (let i = 0; i < 9; i++) {
        const f = 395 + ((i * 287) % 860);
        note(f, f * 1.72, 0.115, 0.032, 0.055 * i + 0.05);
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired || !scene) return;
      finishedFired = true;
      bookEl.dataset.finished = "true";
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function oval(x, y, a, b, col, edge, w = 1, angle = 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, a, b, angle, 0, 2 * Math.PI);
      if (col) {
        ctx.fillStyle = col;
        ctx.fill();
      }
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = w;
        ctx.stroke();
      }
    }

    function rings(x, y, w, t) {
      if (t < 0 || t > 1.6) return;
      ctx.save();
      ctx.globalAlpha = 0.88 * (1 - smooth(t / 1.6));
      const r = w * (0.15 + 0.84 * (1 - (1 - t / 1.6) ** 2));
      oval(x, y + 4, r, r * 0.19, null, "#508c9370", 3);
      oval(x, y, r, r * 0.19, null, "#fffef4", 4);
      ctx.restore();
    }

    function splash(z, t) {
      if (t < 0 || t > 1.14 || calm.matches) return;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, 1);
        ctx.translate(65 * z, 0);
        ctx.scale(z, z);
        const u = cap(t / 0.51);
        const h = 4 * u * (1 - u);
        if (h > 0) {
          ctx.save();
          ctx.scale(0.38 + u, h);
          ctx.globalAlpha = 1 - smooth((u - 0.64) / 0.36);
          ctx.beginPath();
          ctx.moveTo(-82, 0);
          ctx.bezierCurveTo(5, -14, 28, -44, 37, -113);
          ctx.bezierCurveTo(45, -157, 51, -40, 93, -77);
          ctx.bezierCurveTo(130, -107, 197, -205, 210, -165);
          ctx.bezierCurveTo(220, -135, 76, -34, 191, -61);
          ctx.bezierCurveTo(279, -87, 221, -26, 289, -17);
          ctx.quadraticCurveTo(181, 53, -82, 0);
          const g = ctx.createLinearGradient(0, -145, 0, 13);
          g.addColorStop(0, "#fffef4");
          g.addColorStop(0.32, "#a1eff5");
          g.addColorStop(0.85, "#65bfd9");
          g.addColorStop(1, "#c6faff");
          ctx.fillStyle = g;
          ctx.fill();
          ctx.lineWidth = 5;
          ctx.strokeStyle = "#fffff5";
          ctx.stroke();
          oval(97, -26, 55, 6, "#fbffff", null, 0, -0.16);
          oval(202, -16, 11, 6, "#fff");
          ctx.restore();
        }
        for (let i = 0; i < 10; i++) {
          const seed = ((i * 79 + sign * 7 + 11) % 47) / 47;
          const b = ((i * 17 + sign * 9 + 19) % 31) / 31;
          const life = 0.39 + seed * 0.48;
          const tt = t - 0.015 - (i % 4) * 0.026;
          if (tt < 0) continue;
          const f = tt / life;
          const reach = 135 + 216 * b;
          const level = ((i % 3) - 1) * 22;
          if (f >= 1) {
            rings(reach, level, 39, (tt - life) * 4);
            continue;
          }
          const x = reach * f;
          const y = level * f - 4 * (life * life * 340) * f * (1 - f);
          const r = 5 + ((i * 11) % 10);
          const a = Math.atan2(4 * 340 * life * life * (2 * f - 1) + level, reach);
          oval(x, y, r * 1.56, r, "#84d8ee", "#fffff7", 2.8, a);
          oval(x - r * 0.24, y - r * 0.36, r * 0.44, r * 0.28, "white");
        }
        ctx.restore();
      }
    }

    function paint() {
      if (!scene || !ctx) return;
      const { p, bg, girl, blink, side } = scene;
      const t = elapsed;
      const quiet = calm.matches;
      const u = quiet ? Number(t >= LANDING_T) : cap((t - 0.47) / (LANDING_T - 0.47));
      const arc = 4 * u * (1 - u);
      const dt = t - LANDING_T;
      const x = p.start[0] + (p.tip[0] - p.start[0]) * u;
      const y = p.start[1] + (p.tip[1] - p.start[1]) * u;
      const s = p.scale[0] + (p.scale[1] - p.scale[0]) * u * u;
      const bend = quiet
        ? 0
        : smooth((t - 0.1) / 0.27) * (1 - smooth((t - 0.37) / 0.1)) * 0.75 +
          smooth(dt / 0.085) * (1 - smooth((dt - 0.085) / 0.28));

      ctx.drawImage(bg, 0, 0);
      ctx.save();
      ctx.translate(x, y);
      const z = p.scale[1] / 0.45;
      oval(0, 0, 218 * s * (1 - 0.25 * arc), 27 * s, "rgba(77,55,25," + (0.21 - 0.16 * arc) + ")");
      if (dt >= 0) {
        rings(0, 0, Math.min(z * 382, 385), dt);
        rings(0, 0, Math.min(z * 305, 325), dt - 0.18);
      }
      ctx.save();
      ctx.translate(0, -arc * p.lift + (dt >= 0 ? 5 * z : 0));
      ctx.scale(s, s);
      const soles = 1511;
      const split = 1161;
      // Two paper pieces slide behind the petticoat when the knees bend.
      for (let i = 0; i < 2; i++) {
        const a = i ? 530 : 477;
        ctx.save();
        ctx.translate(a - 512, split - soles - 1 - 11 * arc);
        ctx.rotate((i ? -1 : 1) * (0.19 * arc + 0.05 * bend));
        ctx.drawImage(girl, i * 512, split, 512, 1536 - split, i * 512 - a, 0, 512, 1536 - split);
        ctx.restore();
      }
      ctx.translate(-512, -soles + 92 * bend);
      ctx.drawImage(girl, 0, 0, 1024, split + 2, 0, 0, 1024, split + 2);
      if (t < 0.43) {
        ctx.drawImage(side, 300, 310);
        lastFace = "down";
      } else if (t < 2.04) {
        ctx.drawImage(blink, 300, 310);
        lastFace = "blink";
      } else {
        lastFace = "reader";
      }
      ctx.restore();
      if (dt >= 0) {
        for (const a of [-1, 1]) {
          oval(a * 83 * s, 0, 74 * s, 7 * s, "#b6edee", "#fffdee", 2.2);
        }
        splash(Math.min(z, 1.25), dt);
      }
      ctx.restore();
    }

    function finishImmediate() {
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = COMPLETE_T;
      lit = true;
      finished = true;
      state = "done";
      hitBtn.hidden = true;
      againBtn.hidden = false;
      bookEl.classList.add("hush", "invite");
      sayEl.textContent = END_SAY;
      artEl.setAttribute("aria-label", END_DESC);
      paint();
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("riu:end", { bubbles: true }));
    }

    function frame(now) {
      if (destroyed || state !== "play" || !isActiveView()) {
        raf = 0;
        return;
      }
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (last) {
        elapsed += Math.max(0, Math.min(0.085, (now - last) / 1000));
      }
      last = now;
      paint();
      if (elapsed >= LANDING_T && !lit) {
        lit = true;
        splashSound();
      }
      if (elapsed >= REVEAL_T && !finished) {
        finished = true;
        bookEl.classList.add("invite");
        artEl.setAttribute("aria-label", END_DESC);
        sayEl.textContent = END_SAY;
      }
      if (elapsed < COMPLETE_T) {
        raf = requestAnimationFrame(frame);
        return;
      }
      raf = 0;
      state = "done";
      againBtn.hidden = false;
      if (keyboard) {
        againBtn.focus({ preventScroll: true });
        keyboard = false;
      }
      bookEl.dispatchEvent(new CustomEvent("riu:end", { bubbles: true }));
    }

    async function fit() {
      if (destroyed) return;
      const token = ++generation;
      const { w, h } = sbStageViewportSize(stageEl);
      if (!w || !h) return;
      const key = h > w ? "v" : "w";
      const p = C[key];
      try {
        const [bg, girl, side, blink] = await Promise.all(
          [p.base, C.girl, C.look, C.blink].map(loadImage)
        );
        if (token !== generation || destroyed) return;
        scene = { p, bg, girl, side, blink };
        currentKey = key;
        const scale = Math.min(w / bg.width, h / bg.height);
        artEl.width = bg.width;
        artEl.height = bg.height;
        bookEl.style.width = scale * bg.width + "px";
        bookEl.style.height = scale * bg.height + "px";
        bookEl.classList.toggle("tall", key === "v");
        hitBtn.style.left = (100 * p.tip[0]) / bg.width + "%";
        hitBtn.style.top = (100 * p.tip[1]) / bg.height + "%";
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        paint();
        bookEl.style.visibility = "visible";
        noteEl.hidden = true;
      } catch {
        if (token === generation && !destroyed) {
          noteEl.hidden = false;
          noteEl.textContent = "絵を読み込めませんでした。もう一度開いてください。";
        }
      }
    }

    function play(ev) {
      if (destroyed || !scene || state !== "ready") return;
      keyboard = Boolean(ev && ev.detail === 0);
      if (calm.matches) {
        finishImmediate();
        return;
      }
      if (enabled) unlockAudio();
      stopSound();
      state = "play";
      hitBtn.hidden = true;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.add("hush");
      sayEl.textContent = "";
      artEl.setAttribute("aria-label", PLAY_DESC);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function reset(focusHit) {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      stopSound();
      elapsed = 0;
      lit = false;
      finished = false;
      state = "ready";
      keyboard = false;
      againBtn.hidden = true;
      chrome.setEnded(false);
      bookEl.classList.remove("hush", "invite");
      hitBtn.hidden = false;
      sayEl.textContent = WAIT_SAY;
      artEl.setAttribute("aria-label", WAIT_DESC);
      paint();
      if (typeof onReset === "function") onReset(id);
      if (focusHit) hitBtn.focus({ preventScroll: true });
    }

    function onAgainActivate(ev) {
      if (destroyed || state === "play") return;
      reset(Boolean(ev && ev.detail === 0));
    }

    function onBookClick(ev) {
      if (ev.target === bookEl) play(ev);
    }

    function onSoundClick() {
      if (destroyed) return;
      const next = !enabled;
      if (next) {
        enabled = true;
        if (!unlockAudio()) {
          enabled = false;
          if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
            window.__springUI.setAudioEnabled(false);
          }
          soundBtn.hidden = true;
          return;
        }
      } else {
        enabled = false;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
      }
      if (window.__springUI && typeof window.__springUI.setAudioEnabled === "function") {
        window.__springUI.setAudioEnabled(enabled);
      }
      syncSoundUI();
    }

    function syncVisibility() {
      if (destroyed) return;
      if (!isActiveView()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        stopSound();
        if (speaker) speaker.suspend().catch(() => {});
        return;
      }
      if (enabled && speaker) speaker.resume().catch(() => {});
      if (state === "play" && scene) {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }

    const onRiuEnd = () => {
      chrome.setEnded(true);
      confirmFinishedOnce();
    };
    const onVisChange = () => syncVisibility();
    const onPageHide = () => { shown = false; syncVisibility(); };
    const onPageShow = () => { shown = true; syncVisibility(); };
    const onResize = () => fit();
    const onCalmChange = () => {
      if (destroyed) return;
      if (calm.matches && state === "play" && scene) {
        finishImmediate();
      }
    };

    if ("IntersectionObserver" in window) {
      stageObserver = new IntersectionObserver(entries => {
        if (destroyed || !entries || !entries[0]) return;
        const entry = entries[0];
        shown = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        syncVisibility();
      }, { threshold: [0, 0.35] });
      stageObserver.observe(stageEl);
    }

    if (window.ResizeObserver) {
      stageResizeObserver = new ResizeObserver(() => fit());
      stageResizeObserver.observe(stageEl);
    }

    const unbindHit = bindSafeTap(hitBtn, e => play(e));
    const unbindAgain = bindSafeTap(againBtn, e => onAgainActivate(e));
    bookEl.addEventListener("click", onBookClick);
    bookEl.addEventListener("riu:end", onRiuEnd);
    soundBtn.addEventListener("click", onSoundClick);
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("resize", onResize);
    if (typeof calm.addEventListener === "function") calm.addEventListener("change", onCalmChange);

    fit();

    return {
      getState: () => ({
        id,
        mode: "v17.1",
        state,
        elapsed,
        face: lastFace,
        orientation: currentKey,
        enabled,
        hasAudioContext: Boolean(speaker),
        audioState: speaker ? speaker.state : "none",
        shown,
        lit,
        audibleSoundCount,
        finished,
        finishedFired,
        say: sayEl.textContent,
        hush: bookEl.classList.contains("hush"),
        invite: bookEl.classList.contains("invite"),
        hitHidden: hitBtn.hidden,
        againHidden: againBtn.hidden,
        ready: Boolean(scene)
      }),
      play: () => play({ detail: 1 }),
      reset: () => reset(false),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        closeSound();
        if (stageObserver) {
          stageObserver.disconnect();
          stageObserver = null;
        }
        if (stageResizeObserver) {
          stageResizeObserver.disconnect();
          stageResizeObserver = null;
        }
        unbindHit();
        unbindAgain();
        chrome.destroy();
        bookEl.removeEventListener("click", onBookClick);
        bookEl.removeEventListener("riu:end", onRiuEnd);
        soundBtn.removeEventListener("click", onSoundClick);
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        window.removeEventListener("resize", onResize);
        if (typeof calm.removeEventListener === "function") calm.removeEventListener("change", onCalmChange);
      }
    };
  }

  function mountStoryBook(hostEl, opts) {
    const {
      id,
      person,
      resolveAsset = rel => assetUrl(rel),
      onFinished,
      onReset,
      onScrollToProfile,
      onFallback
    } = opts || {};

    // Route Amane to v12 edition when enabled; flip STORY_BOOK_ENABLED.amane to "v5", "v4" or false to roll back
    if (id === "amane" && getMode(id) === "v12") {
      return mountAmaneV12(hostEl, opts);
    }

    // Route Amane to v5.1 edition when enabled; flip STORY_BOOK_ENABLED.amane to "v4" or false to roll back
    if (id === "amane" && getMode(id) === "v5") {
      return mountAmaneV5(hostEl, opts);
    }

    // Route Minawa to v13 edition when enabled; flip STORY_BOOK_ENABLED.minawa to "v6", "v4" or false to roll back
    if (id === "minawa" && getMode(id) === "v13") {
      return mountMinawaV13(hostEl, opts);
    }

    // Route Minawa to v6 edition when enabled; flip STORY_BOOK_ENABLED.minawa to "v4" or false to roll back
    if (id === "minawa" && getMode(id) === "v6") {
      return mountMinawaV6(hostEl, opts);
    }

    // Route Frosh to v14, v7.1 (tree frog) or v7 (snail) edition; flip STORY_BOOK_ENABLED.frosh to "v7.1", "v7", "v4" or false to roll back
    if (id === "frosh" && getMode(id) === "v14") {
      return mountFroshV14(hostEl, opts);
    }
    if (id === "frosh" && getMode(id) === "v7.1") {
      return mountFroshV7_1(hostEl, opts);
    }
    if (id === "frosh" && getMode(id) === "v7") {
      return mountFroshV7(hostEl, opts);
    }

    // Route Tsuyu to v15 or v8 edition; flip STORY_BOOK_ENABLED.tsuyu to "v8", "v4" or false to roll back
    if (id === "tsuyu" && getMode(id) === "v15") {
      return mountTsuyuV15(hostEl, opts);
    }
    if (id === "tsuyu" && getMode(id) === "v8") {
      return mountTsuyuV8(hostEl, opts);
    }

    // Route Azuri to v16.1, v16 or v9 edition; flip STORY_BOOK_ENABLED.azuri to "v16", "v9", "v4" or false to roll back
    if (id === "azuri" && getMode(id) === "v16.1") {
      return mountAzuriV16(hostEl, Object.assign({}, opts, { edition: "v16.1" }));
    }
    if (id === "azuri" && getMode(id) === "v16") {
      return mountAzuriV16(hostEl, Object.assign({}, opts, { edition: "v16" }));
    }
    if (id === "azuri" && getMode(id) === "v9") {
      return mountAzuriV9(hostEl, opts);
    }

    // Route Riu to v17.1 edition; flip STORY_BOOK_ENABLED.riu to "v4" or false to roll back
    if (id === "riu" && getMode(id) === "v17.1") {
      return mountRiuV17_1(hostEl, opts);
    }

    const beats = STORY_BEATS[id];
    const makeController = STORY_CONTROLLERS[id];
    if (!hostEl || !person || !beats || !makeController) {
      if (typeof onFallback === "function") onFallback("missing_controller");
      return null;
    }

    let destroyed = false;
    let step = 0;
    let finishedFired = false;

    hostEl.innerHTML =
      '<div class="pb-root" data-pb-story="' + id + '" style="--pb-accent-char:' + escapeHtml(person.color || "#355e52") + '">' +
        '<div class="pb-card">' +
          '<div class="pb-stage-wrap">' +
            '<div class="pb-stage" data-pb="stage" data-story="' + id + '" data-beat="0">' +
              '<div class="pb-art" data-pb="art" aria-hidden="true"></div>' +
              '<div class="pb-fx" data-pb="fx" aria-hidden="true"></div>' +
              '<div class="pb-marks" data-pb="marks" aria-hidden="true"></div>' +
              '<button type="button" class="pb-hot" data-pb="hot" aria-label="絵にふれて進む"></button>' +
            "</div>" +
          "</div>" +
          '<section class="pb-panel" aria-label="' + escapeHtml(person.name) + 'のお話">' +
            '<div class="pb-meta">' +
              "<span>" + escapeHtml(person.name + (person.reading ? "　" + person.reading : "")) + "</span>" +
              '<span data-pb="step-note">' + escapeHtml(person.motif && person.motif !== "—" ? person.motif : "") + "</span>" +
            "</div>" +
            '<h1 class="pb-title">' + escapeHtml(person.title) + "</h1>" +
            '<p class="pb-passage" data-pb="passage" aria-live="polite" aria-atomic="true"></p>' +
            '<div class="pb-controls">' +
              '<button type="button" class="pb-advance" data-pb="advance"></button>' +
              '<button type="button" class="pb-reset" data-pb="reset" aria-label="このお話をはじめから読む">↺　はじめから</button>' +
            "</div>" +
            '<span class="pb-sr" data-pb="status" role="status" aria-live="polite"></span>' +
          "</section>" +
        "</div>" +
        sbBottomBarMarkup({ id, flow: true }) +
      "</div>";

    const chrome = bindStoryChrome(hostEl, { onReplay: () => reset() });

    const q = name => hostEl.querySelector('[data-pb="' + name + '"]');
    const stageEl = q("stage");
    const artEl = q("art");
    const fxEl = q("fx");
    const marksEl = q("marks");
    const hotBtn = q("hot");
    const passageEl = q("passage");
    const advanceBtn = q("advance");
    const resetBtn = q("reset");
    const statusEl = q("status");

    const controller = makeController({
      stageEl,
      artEl,
      fxEl,
      marksEl,
      resolveAsset,
      onNotify(msg) {
        if (!destroyed && statusEl) statusEl.textContent = msg;
      }
    });

    // Attach image error fallback on the primary base illustration
    const baseImg = artEl.querySelector(".pb-base");
    const onBaseError = () => {
      if (destroyed) return;
      if (typeof onFallback === "function") onFallback("image_error");
    };
    if (baseImg) {
      baseImg.addEventListener("error", onBaseError, { once: true });
      if (baseImg.complete && baseImg.naturalWidth === 0) {
        // Already failed synchronously
        onBaseError();
        return null;
      }
      baseImg.addEventListener("load", () => {
        if (!destroyed && typeof controller.preloadRest === "function") {
          controller.preloadRest();
        }
      }, { once: true });
      if (baseImg.complete && baseImg.naturalWidth > 0 && typeof controller.preloadRest === "function") {
        controller.preloadRest();
      }
    }

    function confirmFinishedOnce() {
      if (destroyed || finishedFired) return;
      finishedFired = true;
      stageEl.dataset.finished = "true";
      chrome.setEnded(true);
      if (typeof onFinished === "function") onFinished(id);
      document.dispatchEvent(new CustomEvent("pond-story-finished", { detail: { id } }));
    }

    function paintBeat() {
      if (destroyed) return;
      const b = beats[step];
      const isEnd = b.action === "end";

      passageEl.textContent = b.text;
      hotBtn.hidden = isEnd;
      if (!isEnd) {
        hotBtn.style.left = b.x + "%";
        hotBtn.style.top = b.y + "%";
        hotBtn.setAttribute("aria-label", b.label || "絵にふれて進む");
      }

      advanceBtn.textContent = isEnd ? person.name + "のこと　↓" : b.label;
      stageEl.dataset.finished = finishedFired ? "true" : "false";

      controller.enterBeat(step, {
        onComplete: confirmFinishedOnce,
        onTriggerSecondTap() {
          if (destroyed) return;
          if (step === 3 && beats[4]) {
            step = 4;
            paintBeat();
          }
        }
      });
    }

    function advance() {
      if (destroyed) return;
      const b = beats[step];
      if (b.action === "end") {
        if (typeof onScrollToProfile === "function") onScrollToProfile();
        return;
      }
      // If Amane's tap 1 is still animating, buffer a single second tap instead of skipping or double-counting
      if (step === 3 && typeof controller.tryQueueDuringTap1 === "function" && controller.tryQueueDuringTap1()) {
        return;
      }
      if (step < beats.length - 1) {
        step++;
        paintBeat();
      }
    }

    function reset() {
      if (destroyed) return;
      step = 0;
      finishedFired = false;
      stageEl.dataset.finished = "false";
      chrome.setEnded(false);
      if (statusEl) statusEl.textContent = "";
      if (typeof onReset === "function") onReset(id);
      paintBeat();
    }

    const unbindHot = bindSafeTap(hotBtn, () => advance());
    const onAdvanceClick = () => advance();
    const onResetClick = () => reset();

    advanceBtn.addEventListener("click", onAdvanceClick);
    resetBtn.addEventListener("click", onResetClick);

    paintBeat();

    return {
      getState: () => ({ id, step, total: beats.length, finishedFired }),
      advance,
      reset,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        unbindHot();
        chrome.destroy();
        advanceBtn.removeEventListener("click", onAdvanceClick);
        resetBtn.removeEventListener("click", onResetClick);
        if (baseImg) baseImg.removeEventListener("error", onBaseError);
        if (controller && typeof controller.destroy === "function") {
          controller.destroy();
        }
      }
    };
  }

  window.__storyBooks = {
    enabled: STORY_BOOK_ENABLED,
    beats: STORY_BEATS,
    controllers: STORY_CONTROLLERS,
    getMode,
    getStoryData,
    isEnabled,
    mount: mountStoryBook
  };
})();
