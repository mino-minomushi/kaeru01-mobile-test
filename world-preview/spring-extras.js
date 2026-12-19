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

  /* ==========================================================================
     Spring Time-of-Day (Visual + BGM) & Drizzle Rain (Visual Only)
     ========================================================================== */
  const PERIODS = Object.freeze(['morning', 'day', 'evening', 'night']);
  const BGM_FILES = Object.freeze({
    morning: 'bgm/bgm_morning.mp3',
    day: 'bgm/bgm_day.mp3',
    evening: 'bgm/bgm_evening.mp3',
    night: 'bgm/bgm_night.mp3'
  });
  const BGM_VOLUME = 0.42;
  const VISUAL_FADE_MS = 8000;
  const AUTHOR_CHECK_TOKEN = 'jiu-spring-author-check-v1';

  // Silhouettes excluded from sky, water, and rain overlays (1672x941 artwork coordinates).
  // Keeps all 7 characters, foliage, title/subtitle margin, small frog, and open book pages untouched.
  const TITLE_EXCLUSION_RAIN =
    '<rect x="572" y="34" width="528" height="196" rx="92" ry="74" fill="#000"/>';

  const BOOK_PAGES_EXCLUSION =
    '<path fill="#000" d="M-20,836 L200,842 L450,845 L650,852 L775,868 L836,896 L897,868 L1022,852 L1250,845 L1500,842 L1692,836 L1692,960 L-20,960 Z"/>';

  const UPPER_CHARACTER_EXCLUSIONS =
    // Left overhanging vine/leaves
    '<path fill="#000" d="M-10,66 C58,64 106,82 148,122 L148,255 L-10,255 Z"/>' +
    // Amane + hood
    '<path fill="#000" d="M96,258 C100,164 134,120 185,120 C212,113 246,106 284,117 C320,129 340,185 346,268 C350,318 312,368 235,368 C144,368 92,332 96,258 Z"/>' +
    // Minawa + hood (upper edge reaches near distant mountain)
    '<path fill="#000" d="M380,360 C384,268 404,234 450,236 C482,226 526,220 556,240 C586,264 596,344 600,425 L370,425 Z"/>' +
    // Jiu top hood
    '<path fill="#000" d="M652,425 C656,340 686,282 752,280 C788,270 820,273 842,263 C886,250 944,266 970,314 C1012,356 1030,400 1036,425 Z"/>' +
    // Tsuyu leaf umbrella + stem
    '<path fill="#000" d="M1102,174 C1122,110 1204,76 1286,82 C1348,90 1382,126 1394,164 C1420,144 1448,148 1450,176 C1436,206 1396,214 1382,256 L1374,335 L1342,335 L1342,202 C1274,166 1176,166 1110,204 Z"/>' +
    // Tsuyu head
    '<path fill="#000" d="M1072,360 C1078,270 1116,170 1175,154 C1225,144 1286,154 1322,192 C1346,232 1356,305 1374,360 Z"/>';

  const WATER_CHARACTER_EXCLUSIONS =
    // Left rocks, hydrangea, waterfall edge
    '<path fill="#000" d="M-10,200 L404,268 L416,442 L-10,468 Z"/>' +
    // Minawa full body + leaf + bubbles
    '<path fill="#000" d="M376,360 C380,268 404,234 450,236 C482,226 526,220 556,240 C586,264 596,344 600,425 C608,476 614,518 590,552 L522,578 L392,554 L364,515 L376,450 Z"/>' +
    '<ellipse cx="615" cy="382" rx="48" ry="46" fill="#000"/>' +
    // Frosh + strawberry + leaf + left white flowers
    '<path fill="#000" d="M-10,442 L222,442 C298,430 345,464 378,524 C408,586 415,676 432,730 L500,792 L448,864 L-10,878 Z"/>' +
    // Jiu full body + twin tails + large lotus boat leaf
    '<path fill="#000" d="M648,480 C654,344 685,282 752,280 C788,270 820,273 842,263 C886,250 944,266 970,314 C1018,360 1038,445 1040,515 C1088,520 1126,556 1115,614 C1104,652 1056,668 1018,652 L992,688 L668,688 L640,646 C616,616 614,556 648,480 Z"/>' +
    '<path fill="#000" d="M492,726 C512,648 584,608 660,602 L1062,602 C1122,616 1154,650 1152,694 L1092,778 C1016,792 896,786 790,764 C680,752 574,770 502,746 Z"/>' +
    // Small frog + small lily pad (kept untouched; surrounding water remains tintable)
    '<path fill="#000" d="M604,796 C614,748 672,716 726,704 C766,700 796,728 814,768 C828,798 816,828 736,832 C654,834 596,818 604,796 Z"/>' +
    // Tsuyu + leaf
    '<path fill="#000" d="M1062,376 C1074,274 1114,170 1175,154 C1225,144 1286,154 1322,192 C1346,235 1356,316 1380,372 C1390,414 1346,444 1266,450 L1144,450 L1042,414 Z"/>' +
    // Riu + splash + leaf
    '<path fill="#000" d="M1136,565 C1150,480 1188,428 1245,430 C1286,428 1330,440 1370,474 C1400,510 1410,586 1390,656 L1458,756 L1468,808 L1346,850 L1164,844 L1096,796 L1144,705 C1130,650 1130,605 1136,565 Z"/>' +
    // Azuri + leaf + right hydrangea & rocks
    '<path fill="#000" d="M1374,415 C1384,318 1418,266 1475,266 C1516,264 1566,278 1596,324 C1626,374 1656,444 1682,494 L1682,874 L1422,868 L1444,766 L1514,696 L1498,636 L1388,562 L1384,495 Z"/>';

  // Night-only pixel-fitted character silhouettes (traced tightly to actual character contours in 1672x941 artwork)
  // Excludes lily-pad boats & surrounding foliage/water so there are no bright cutout halos.
  const NIGHT_CHAR_SILHOUETTES =
    // Amane (top-left)
    '<path d="M124,180 C126,142 152,130 184,136 L204,152 C222,126 254,118 282,128 C296,138 298,158 296,168 L312,178 C328,202 334,240 328,266 L296,288 L300,324 C280,340 232,342 200,336 L178,326 C144,336 94,334 74,312 C68,300 76,284 108,268 C108,240 114,206 124,180 Z"/>' +
    // Minawa (mid-left) + luminous soap bubbles
    '<path d="M410,290 C404,254 432,240 468,252 L488,260 C504,232 540,228 558,250 C564,260 564,272 570,280 C592,310 600,344 596,378 L594,420 L604,464 C602,492 586,516 550,528 C514,538 462,536 426,520 C404,508 400,486 410,462 L442,420 C416,404 400,386 398,356 C398,330 404,308 410,290 Z"/>' +
    '<circle cx="566" cy="405" r="27"/><circle cx="630" cy="364" r="18"/><circle cx="605" cy="306" r="12"/>' +
    // Frosh (bottom-left — tightly hugging flowing red hair curls)
    '<path d="M118,522 C114,474 148,454 192,474 L216,466 C238,432 282,428 310,458 L346,486 L348,520 C374,548 382,584 368,612 C406,626 430,656 426,690 C420,714 398,728 372,726 L412,774 C414,794 382,808 342,798 L328,758 C282,776 216,776 168,762 C122,754 88,740 72,712 C60,692 60,670 76,656 C92,642 108,628 122,616 C112,586 114,554 118,522 Z"/>' +
    // Jiu (center hero — tight around hood, white flower leaves, twin-tails, hands & boots)
    '<path d="M686,374 C684,316 724,284 778,298 L804,322 L844,314 C866,268 918,260 956,296 L964,332 L1006,326 L1002,356 L1020,380 L1004,394 C1026,422 1038,472 1028,516 C1074,514 1112,542 1116,584 C1114,622 1082,648 1044,638 L1048,668 C1046,690 1018,698 992,694 L952,716 L922,728 L878,726 L874,698 L844,692 L834,720 L790,718 L788,690 L770,658 L768,618 L794,596 L758,610 C730,648 684,662 652,642 C630,622 628,580 658,544 C652,494 656,432 686,374 Z"/>' +
    // Small green frog (tight sitting silhouette ONLY; feet sit seamlessly on night lily pad)
    '<path d="M682,768 C692,746 716,720 742,708 C758,706 768,718 764,736 L748,758 L764,782 C752,788 738,786 726,782 C712,788 690,784 682,768 Z"/>' +
    // Tsuyu (top-right, under leaf umbrella)
    '<path d="M1164,196 C1170,160 1204,150 1236,174 L1254,176 C1276,162 1306,174 1310,208 C1316,238 1316,270 1306,292 C1344,316 1366,348 1362,378 C1348,400 1304,414 1252,418 L1196,430 C1162,428 1142,416 1136,400 C1098,392 1078,378 1078,356 C1084,332 1110,308 1134,290 C1122,258 1132,222 1164,196 Z"/>' +
    // Riu (bottom-right-center — tightly hugging narrow waist, hood & legs so night water surrounds splash)
    '<path d="M1190,482 C1186,444 1222,428 1264,452 L1300,454 C1330,440 1370,452 1374,492 C1386,528 1392,568 1380,594 L1352,612 L1344,638 L1328,650 C1356,664 1372,688 1362,710 L1322,726 L1300,766 L1292,800 L1266,800 L1262,768 L1270,736 L1248,764 L1224,772 L1218,742 L1232,716 C1202,710 1188,694 1192,676 L1220,646 L1204,618 L1198,596 C1164,586 1150,566 1154,544 C1162,518 1176,502 1190,482 Z"/>' +
    // Azuri (far right — tightly hugging spotted hood, blue hair & dress)
    '<path d="M1426,312 C1422,272 1462,258 1504,284 L1528,286 C1556,274 1594,292 1596,334 C1612,364 1614,390 1606,412 C1626,442 1646,478 1646,518 C1632,542 1574,558 1500,556 C1444,550 1402,528 1388,504 C1384,476 1396,442 1410,412 C1388,394 1388,368 1402,338 Z"/>';

  // Character skin & face protection zones (kept 100% warm & bright; non-skin clothing gets gentle night ambient harmony)
  const NIGHT_SKIN_PROTECT =
    // Amane face + hands
    '<ellipse cx="226" cy="252" rx="58" ry="48"/><ellipse cx="252" cy="326" rx="34" ry="18"/>' +
    // Minawa face + hands/legs
    '<ellipse cx="500" cy="346" rx="52" ry="44"/><ellipse cx="512" cy="458" rx="46" ry="44"/>' +
    // Frosh face + hands/knees
    '<ellipse cx="226" cy="568" rx="64" ry="50"/><ellipse cx="282" cy="698" rx="46" ry="44"/>' +
    // Jiu face + left/right hands + knees
    '<ellipse cx="844" cy="496" rx="108" ry="82"/>' +
    '<ellipse cx="812" cy="706" rx="30" ry="22"/><ellipse cx="900" cy="712" rx="30" ry="22"/><ellipse cx="934" cy="690" rx="28" ry="22"/>' +
    // Small frog body (gentle protection)
    '<ellipse cx="726" cy="754" rx="42" ry="34"/>' +
    // Tsuyu face + hands/knees
    '<ellipse cx="1216" cy="256" rx="50" ry="40"/><ellipse cx="1218" cy="336" rx="44" ry="44"/>' +
    // Riu face + arms/legs
    '<ellipse cx="1266" cy="558" rx="54" ry="46"/><ellipse cx="1264" cy="688" rx="44" ry="64"/>' +
    // Azuri face + hand/knees
    '<ellipse cx="1492" cy="396" rx="54" ry="46"/><ellipse cx="1492" cy="508" rx="44" ry="42"/>';

  // Exact mountain ridge & tree line paths measured directly from spring.png (1672x941)
  const NIGHT_MOUNTAIN_RIDGE_D =
    'M-20,175 L150,185 L350,187 L384,179 L416,188 L480,214 L544,223 L608,224 L672,247 L736,261 L832,273 L928,259 L1024,230 L1088,233 L1160,218 L1280,206 L1408,210 L1456,199 L1504,186 L1568,144 L1616,115 L1692,124';

  const NIGHT_MOUNTAIN_POLY =
    NIGHT_MOUNTAIN_RIDGE_D +
    ' L1692,315 L-20,315 Z';

  // Midground trees + shoreline rocks/hydrangeas (painted cleanly over mountain & water edges)
  const NIGHT_MIDGROUND_TREES_POLY =
    'M-20,224 L150,212 L346,230 L404,234 L580,256 L660,268 L740,295 L960,278 L1060,258 L1140,250 L1320,254 L1420,248 L1480,224 L1540,198 L1602,150 L1692,152 ' +
    'L1692,486 L1560,468 L1388,434 L1356,392 L1162,364 L1000,358 L700,358 L552,374 L404,368 L404,336 L318,336 L318,452 L-20,472 Z';

  // Tsuyu overhanging leaf umbrella + stem (exact contour from spring.png)
  const NIGHT_TSUYU_LEAF_UMBRELLA =
    '<path d="M1110,168 C1132,122 1196,86 1266,86 C1314,88 1354,114 1372,154 C1398,142 1428,146 1446,162 C1424,188 1396,194 1372,196 L1366,326 L1340,326 L1346,194 C1288,158 1184,154 1110,196 Z"/>';

  // Foreground lily pads, white flowers, right hydrangeas & rocks (including bottom corner leaves overlapping the book edge)
  const NIGHT_FOREGROUND_PLANTS =
    // Left rock, white flowers & Frosh lily-pad boat (extends over left book corner to y=874)
    '<path d="M-20,446 L140,452 L176,668 L442,724 L504,792 L448,844 L260,852 L192,866 L-20,876 Z"/>' +
    // Minawa lily-pad boat
    '<path d="M366,514 L412,494 L592,496 L640,534 L584,568 L522,588 L392,562 Z"/>' +
    // Jiu large lotus boat leaf
    '<path d="M494,724 C514,648 584,608 660,602 L1062,602 C1122,616 1152,650 1150,694 L1092,776 C1016,790 896,784 790,762 C680,750 574,768 504,744 Z"/>' +
    // Small frog lily pad
    '<ellipse cx="716" cy="802" rx="112" ry="30"/>' +
    // Tsuyu lily-pad boat
    '<path d="M1044,412 L1120,388 L1360,388 L1388,412 L1328,448 L1144,450 Z"/>' +
    // Riu lily-pad boat (keep splash water above y=745 inside pond water, shade the leaf itself)
    '<path d="M1098,796 L1164,752 L1396,752 L1462,806 L1346,850 L1164,844 Z"/>' +
    // Azuri lily-pad boat + right hydrangeas, rocks & corner leaves (extends over right book corner to y=874)
    '<path d="M1388,554 L1472,522 L1692,506 L1692,874 L1510,874 L1422,850 L1446,766 L1514,696 L1496,634 Z"/>';

  // Open book pages exclusion for night (carved cleanly BELOW the bottom-left and bottom-right overhanging leaves)
  const NIGHT_BOOK_EXCLUSION =
    '<path fill="#000" d="M-20,876 L192,866 L266,846 L450,844 L650,852 L775,868 L836,896 L897,868 L1022,852 L1250,844 L1422,848 L1512,874 L1692,872 L1692,960 L-20,960 Z"/>';

  // Precise moonlight rim contours hugging ONLY the real outer hair & frog-hood crowns (measured from 20px zoomed crops)
  const NIGHT_MOON_RIM_PATHS =
    // Amane frog eyes & hood sides
    'M126,176 C126,142 152,128 184,136 ' +
    'M194,152 Q212,148 226,146 ' +
    'M230,136 C246,118 278,120 294,148 ' +
    'M118,214 Q112,246 116,272 M320,192 Q334,224 332,256 ' +
    // Minawa frog eyes & hood sides
    'M408,284 C406,252 432,238 462,248 ' +
    'M476,262 Q492,256 506,256 ' +
    'M512,244 C526,226 554,230 564,258 ' +
    'M404,312 Q396,348 402,380 M574,284 Q594,316 598,354 ' +
    // Frosh frog eyes & hood sides
    'M116,518 C114,476 144,454 184,464 ' +
    'M198,476 Q216,468 232,464 ' +
    'M242,448 C258,426 292,428 312,456 ' +
    'M120,548 Q112,584 116,612 M354,522 Q378,554 380,592 ' +
    // Jiu frog eyes, hood sides & twin-tails (center hero)
    'M684,368 C684,312 722,284 770,294 ' +
    'M794,322 Q822,312 850,312 ' +
    'M866,288 C886,258 936,260 958,302 ' +
    'M664,412 Q652,462 658,504 M1020,382 Q1038,432 1036,486 ' +
    'M630,572 Q646,536 680,536 M1044,518 Q1084,512 1114,544 ' +
    // Tsuyu frog eyes & hood sides
    'M1166,188 C1168,162 1196,152 1222,162 ' +
    'M1270,170 C1288,162 1310,176 1312,202 ' +
    'M1134,218 Q1120,248 1126,274 M1310,224 Q1320,256 1316,282 ' +
    // Riu frog eyes & hood sides
    'M1188,476 C1188,442 1218,428 1252,440 ' +
    'M1270,454 Q1292,450 1314,454 ' +
    'M1324,448 C1346,438 1374,452 1376,482 ' +
    'M1168,510 Q1148,542 1154,574 M1380,516 Q1392,550 1390,584 ' +
    // Azuri frog eyes & hood sides
    'M1424,306 C1424,272 1456,258 1490,270 ' +
    'M1508,284 Q1526,282 1542,284 ' +
    'M1552,278 C1574,274 1598,292 1598,324 ' +
    'M1398,342 Q1384,376 1392,404 M1604,352 Q1616,384 1612,412';

  // Slender, organic shimmering moonlight reflection slivers on the night water (clipped strictly to open pond water)
  // [cx, cy, rx, ry, alpha, dxPx, durSec, delaySec]
  const NIGHT_MOON_SHIMMERS = Object.freeze([
    // Center-right open water corridor (between Jiu & Tsuyu/Riu — visible on mobile & PC)
    [1046, 388, 22, 1.3, 0.56, 4.0, 6.2, -1.1],
    [1066, 404, 38, 1.6, 0.68, 5.5, 7.1, -3.0],
    [1042, 422, 26, 1.4, 0.52, 4.5, 5.7, -0.5],
    [1078, 442, 46, 1.8, 0.66, 6.0, 7.5, -4.2],
    [1058, 464, 30, 1.5, 0.54, 4.5, 6.4, -2.1],
    [1092, 488, 48, 1.9, 0.62, 6.5, 7.8, -5.0],
    [1068, 514, 32, 1.6, 0.50, 5.0, 6.0, -1.7],
    // Foreground pond right of small frog (hero shimmer on mobile portrait & PC)
    [956,  782, 46, 1.6, 0.58, 6.0, 6.7, -0.8],
    [1024, 792, 74, 2.0, 0.72, 7.5, 7.7, -3.5],
    [926,  804, 52, 1.7, 0.58, 5.5, 6.0, -2.3],
    [1054, 814, 62, 1.9, 0.66, 7.0, 8.1, -5.1],
    [974,  824, 48, 1.6, 0.54, 5.5, 6.5, -1.6],
    [886,  812, 28, 1.4, 0.46, 4.0, 7.0, -3.9],
    [1018, 836, 42, 1.5, 0.46, 5.0, 6.9, -0.3],
    // Center-left & mid-left water pockets (desktop & mobile left edge)
    [618,  436, 26, 1.4, 0.46, 4.5, 6.8, -2.7],
    [602,  468, 34, 1.6, 0.50, 5.0, 7.4, -0.4],
    [522,  604, 44, 1.7, 0.48, 6.0, 7.2, -3.2],
    [490,  634, 34, 1.5, 0.42, 5.0, 6.4, -1.4],
    // Right water pocket (between Riu & Azuri — desktop)
    [1438, 608, 36, 1.6, 0.48, 5.5, 6.9, -2.0],
    [1460, 638, 42, 1.7, 0.44, 6.0, 7.8, -4.6]
  ]);

  // 5 gentle night fireflies (spec: 3-6, irregular slow wandering paths, soft gentle blinking, restrained glow)
  // [x, y, coreR, haloR, fxPx, fyPx, fxDur, fyDur, fbDur, fxDelay, fyDelay, fbDelay]
  const NIGHT_FIREFLIES = Object.freeze([
    // 1. Center-right above water (between Jiu & Tsuyu — visible on mobile & PC)
    [1062, 434, 2.8, 17.5, 24, 16, 19.3, 13.7, 5.9, -2.4, -4.6, -2.2],
    // 2. Center-left above water (clear of Minawa's bubbles — visible on mobile & PC)
    [624,  458, 2.6, 16.0, 22, 15, 22.1, 15.3, 6.7, -8.8, -2.3, -1.9],
    // 3. Foreground pond right of small frog (visible on mobile & PC)
    [972,  764, 2.9, 18.0, 26, 13, 17.7, 12.9, 5.3, -5.8, -7.9, -2.4],
    // 4. Left shore near Amane / hydrangeas / waterfall (PC & mobile left pan)
    [352,  356, 2.7, 16.5, 20, 16, 23.7, 16.1, 6.5, -11.4, -4.5, -2.1],
    // 5. Right pond near Riu & Azuri (PC & mobile right pan)
    [1438, 566, 2.6, 16.0, 23, 15, 20.9, 14.3, 7.3, -7.2, -9.6, -2.9]
  ]);

  // Sparse drizzle streaks placed only in front of distant trees and in water gaps between characters.
  // [x, y, length, dx, dy, durationSec, delaySec, alpha, staticShow]
  const DRIZZLE_STREAKS = Object.freeze([
    // Distant trees: left gap (Amane - Minawa)
    [356, 178, 13, -2, 48, 3.1, -0.7, 0.44, 1],
    [388, 206, 15, -3, 52, 2.8, -1.9, 0.42, 0],
    // Distant trees: center-left (Minawa - Jiu, visible in portrait)
    [594, 242, 14, -2, 54, 3.3, -0.4, 0.48, 1],
    [626, 266, 17, -3, 58, 2.7, -1.5, 0.46, 0],
    [662, 248, 12, -2, 48, 3.6, -2.6, 0.44, 1],
    // Distant trees: center-right (Jiu - Tsuyu, visible in portrait)
    [1014, 250, 15, -3, 54, 3.0, -1.1, 0.48, 1],
    [1052, 236, 13, -2, 50, 3.5, -2.3, 0.44, 0],
    [1086, 262, 16, -3, 56, 2.9, -0.3, 0.46, 1],
    // Distant trees: right gap (Tsuyu stem - Azuri)
    [1432, 186, 14, -2, 50, 3.2, -1.4, 0.44, 1],
    [1484, 168, 16, -3, 54, 2.8, -2.4, 0.42, 0],
    [1540, 156, 13, -2, 46, 3.7, -0.8, 0.40, 0],
    // Water gaps between characters
    // Left water (Minawa / Frosh / Jiu gap)
    [474, 574, 15, -2, 52, 3.1, -1.8, 0.48, 0],
    [532, 592, 18, -3, 56, 2.6, -0.6, 0.50, 1],
    [568, 548, 13, -2, 46, 3.4, -2.5, 0.46, 0],
    // Center-right water (Jiu / Tsuyu / Riu gap, visible in portrait)
    [1058, 434, 16, -3, 54, 2.9, -1.2, 0.52, 1],
    [1104, 466, 14, -2, 50, 3.5, -2.8, 0.48, 0],
    [1128, 514, 17, -3, 52, 2.7, -0.5, 0.50, 0],
    // Right water (Riu / Azuri gap)
    [1428, 586, 15, -2, 50, 3.2, -1.6, 0.48, 1],
    [1472, 608, 13, -2, 46, 3.6, -2.2, 0.44, 0]
  ]);

  // Water ripple candidates: strictly on open water, avoiding the small frog's painted white rings
  // (x: 500..910, y: 765..855) and well above the open book page edge (y >= 836).
  const RAIN_RIPPLE_SPOTS = Object.freeze([
    { x: 1088, y: 492, rx: 44, ry: 12.5, dash: '48 14 34 12 42 18' },
    { x: 1002, y: 794, rx: 48, ry: 13.5, dash: '52 16 36 14 44 18' },
    { x: 1118, y: 760, rx: 42, ry: 12.0, dash: '44 14 32 12 40 16' },
    { x: 618,  y: 486, rx: 40, ry: 11.5, dash: '42 14 30 12 36 16' },
    { x: 1054, y: 816, rx: 44, ry: 12.5, dash: '46 15 34 12 40 18' },
    { x: 505,  y: 620, rx: 48, ry: 13.5, dash: '50 15 36 13 44 18' },
    { x: 454,  y: 796, rx: 44, ry: 12.5, dash: '46 14 32 13 42 16' },
    { x: 1456, y: 636, rx: 46, ry: 13.0, dash: '48 16 34 12 42 18' }
  ]);

  function getPeriodForDate(date) {
    const h = date.getHours();
    if (h >= 5 && h < 10) return 'morning';
    if (h >= 10 && h < 16) return 'day';
    if (h >= 16 && h < 19) return 'evening';
    return 'night';
  }

  function msUntilNextBoundary(now) {
    const boundaries = [5, 10, 16, 19];
    const h = now.getHours();
    const next = new Date(now.getTime());
    let targetHour = boundaries.find(b => b > h);
    if (targetHour === undefined) {
      next.setDate(next.getDate() + 1);
      targetHour = boundaries[0];
    }
    next.setHours(targetHour, 0, 0, 120);
    return Math.max(500, next.getTime() - now.getTime());
  }

  function buildAtmosphereMarkup() {
    const streaks = DRIZZLE_STREAKS.map(([x, y, len, dx, dy, dur, delay, alpha, isStatic]) =>
      `<line class="pond-drizzle-line" x1="${x}" y1="${y}" x2="${(x - 0.8).toFixed(1)}" y2="${y + len}" ` +
      `stroke="#fffef8" stroke-width="1.25" stroke-linecap="round" ` +
      `${isStatic ? 'data-static="1" ' : ''}` +
      `style="--dx:${dx}px;--dy:${dy}px;--dur:${dur}s;--delay:${delay}s;--alpha:${alpha}"/>`
    ).join('');

    const moonShimmers = NIGHT_MOON_SHIMMERS.map(([cx, cy, rx, ry, alpha, dx, dur, delay]) =>
      `<ellipse class="pond-moon-shimmer" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ` +
      `fill="#eef5ff" style="--moon-a:${alpha};--moon-dx:${dx}px;--moon-dur:${dur}s;--moon-delay:${delay}s"/>`
    ).join('');

    const fireflies = NIGHT_FIREFLIES.map(([x, y, coreR, haloR, fx, fy, fxDur, fyDur, fbDur, fxDel, fyDel, fbDel]) =>
      `<g class="pond-firefly" transform="translate(${x} ${y})">` +
        `<g class="pond-ff-x" style="--fx:${fx}px;--fx-dur:${fxDur}s;--fx-delay:${fxDel}s">` +
          `<g class="pond-ff-y" style="--fy:${fy}px;--fy-dur:${fyDur}s;--fy-delay:${fyDel}s">` +
            `<g class="pond-ff-glow" style="--fb-dur:${fbDur}s;--fb-delay:${fbDel}s">` +
              `<circle r="${haloR}" fill="url(#pond-firefly-halo)"/>` +
              `<circle r="${coreR}" fill="#fbf8c8"/>` +
            '</g>' +
          '</g>' +
        '</g>' +
      '</g>'
    ).join('');

    const initRipple = RAIN_RIPPLE_SPOTS[0];
    return (
      // Morning & Evening time-of-day SVG (untouched baseline masks & effects)
      '<svg class="pond-time-svg" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<filter id="pond-mask-blur" x="-6%" y="-6%" width="112%" height="112%">' +
            '<feGaussianBlur stdDeviation="7"/>' +
          '</filter>' +
          '<filter id="pond-sky-edge-blur" x="-8%" y="-8%" width="116%" height="116%">' +
            '<feGaussianBlur stdDeviation="14"/>' +
          '</filter>' +
          '<filter id="pond-light-soft" x="-15%" y="-15%" width="130%" height="130%">' +
            '<feGaussianBlur stdDeviation="16"/>' +
          '</filter>' +
          '<filter id="pond-light-wide" x="-20%" y="-20%" width="140%" height="140%">' +
            '<feGaussianBlur stdDeviation="28"/>' +
          '</filter>' +
          // Ultra-soft feathered mask for title/subtitle paper margin (used by morning & evening only)
          '<radialGradient id="pond-title-feather" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#000" stop-opacity="1"/>' +
            '<stop offset="56%" stop-color="#000" stop-opacity="1"/>' +
            '<stop offset="78%" stop-color="#000" stop-opacity="0.58"/>' +
            '<stop offset="100%" stop-color="#000" stop-opacity="0"/>' +
          '</radialGradient>' +

          // Morning gradients: pale egg-yellow sunlight from top-left + pale blue-white light on water
          '<radialGradient id="pond-morning-sun-glow" cx="12%" cy="6%" r="46%" fx="6%" fy="2%">' +
            '<stop offset="0%" stop-color="#FFF0B8" stop-opacity="0.44"/>' +
            '<stop offset="46%" stop-color="#FFF1C4" stop-opacity="0.24"/>' +
            '<stop offset="100%" stop-color="#FFF1C4" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<linearGradient id="pond-morning-ray-grad" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFF0B8" stop-opacity="0.34"/>' +
            '<stop offset="60%" stop-color="#FFF1C4" stop-opacity="0.16"/>' +
            '<stop offset="100%" stop-color="#FFF1C4" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<linearGradient id="pond-morning-water-grad" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#D9F5F7" stop-opacity="0.18"/>' +
            '<stop offset="55%" stop-color="#D6F4F6" stop-opacity="0.28"/>' +
            '<stop offset="100%" stop-color="#D9F3F1" stop-opacity="0.16"/>' +
          '</linearGradient>' +
          '<radialGradient id="pond-morning-frog-water" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#E8FCFF" stop-opacity="0.38"/>' +
            '<stop offset="60%" stop-color="#D9F5F7" stop-opacity="0.22"/>' +
            '<stop offset="100%" stop-color="#D9F3F1" stop-opacity="0"/>' +
          '</radialGradient>' +

          // Evening gradients: pale apricot at mountain ridge + horizontal golden streak on water
          '<linearGradient id="pond-evening-sky-grad" x1="0%" y1="100%" x2="0%" y2="0%">' +
            '<stop offset="0%" stop-color="#F59B5E" stop-opacity="0.30"/>' +
            '<stop offset="44%" stop-color="#F5A268" stop-opacity="0.16"/>' +
            '<stop offset="100%" stop-color="#F5A268" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<linearGradient id="pond-evening-streak-grad" x1="0%" y1="50%" x2="100%" y2="50%">' +
            '<stop offset="0%" stop-color="#F6B259" stop-opacity="0"/>' +
            '<stop offset="16%" stop-color="#F6B45D" stop-opacity="0.30"/>' +
            '<stop offset="52%" stop-color="#F7BF68" stop-opacity="0.40"/>' +
            '<stop offset="84%" stop-color="#F6B45D" stop-opacity="0.28"/>' +
            '<stop offset="100%" stop-color="#F6B259" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<linearGradient id="pond-evening-water-wash" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#F5AE63" stop-opacity="0.08"/>' +
            '<stop offset="65%" stop-color="#F6BA67" stop-opacity="0.14"/>' +
            '<stop offset="100%" stop-color="#F6BA67" stop-opacity="0.05"/>' +
          '</linearGradient>' +

          // Morning & Evening sky-only mask (kept untouched)
          '<mask id="pond-sky-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#000"/>' +
            '<path fill="#fff" filter="url(#pond-sky-edge-blur)" d="M-20,-20 L1692,-20 L1692,118 C1612,130 1545,168 1474,206 C1412,216 1360,218 1310,215 C1220,210 1126,218 1044,236 C974,250 910,264 840,268 C760,266 680,248 604,228 C520,214 440,194 360,185 C274,178 184,174 -20,144 Z"/>' +
            '<ellipse cx="836" cy="134" rx="345" ry="118" fill="url(#pond-title-feather)"/>' +
            '<g filter="url(#pond-mask-blur)">' +
              UPPER_CHARACTER_EXCLUSIONS +
            '</g>' +
          '</mask>' +

          // Morning & Evening water-only mask (kept untouched)
          '<mask id="pond-water-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#000"/>' +
            '<path fill="#fff" filter="url(#pond-mask-blur)" d="M-10,438 L382,438 L552,376 L700,360 L1000,360 L1162,366 L1382,430 L1682,444 L1682,834 L1500,840 L1250,843 L1022,850 L897,866 L836,892 L775,866 L650,850 L450,843 L200,840 L-10,834 Z"/>' +
            '<g filter="url(#pond-mask-blur)">' +
              WATER_CHARACTER_EXCLUSIONS +
              BOOK_PAGES_EXCLUSION +
            '</g>' +
          '</mask>' +
        '</defs>' +

        // Morning (5-10): pale egg-yellow komorebi top-left + pale blue-white light on water (incl. right of small frog)
        '<g class="pond-time-group pond-time-morning">' +
          '<g mask="url(#pond-sky-mask)">' +
            '<rect x="0" y="0" width="840" height="285" fill="url(#pond-morning-sun-glow)"/>' +
            '<polygon points="65,-10 230,-10 595,248 430,256" fill="url(#pond-morning-ray-grad)" filter="url(#pond-light-wide)"/>' +
            '<ellipse cx="520" cy="116" rx="195" ry="76" fill="#FFF0B8" opacity="0.14" filter="url(#pond-light-wide)"/>' +
            '<ellipse cx="1095" cy="112" rx="155" ry="70" fill="#FFF1C4" opacity="0.11" filter="url(#pond-light-wide)"/>' +
          '</g>' +
          '<g mask="url(#pond-water-mask)">' +
            '<rect x="0" y="360" width="1672" height="535" fill="url(#pond-morning-water-grad)"/>' +
            '<ellipse cx="1008" cy="804" rx="195" ry="54" fill="url(#pond-morning-frog-water)" filter="url(#pond-light-soft)"/>' +
            '<ellipse cx="1088" cy="525" rx="105" ry="112" fill="url(#pond-morning-frog-water)" filter="url(#pond-light-soft)"/>' +
          '</g>' +
        '</g>' +

        // Evening (16-19): pale apricot along mountain ridge + horizontal golden reflection streak on water
        '<g class="pond-time-group pond-time-evening">' +
          '<g mask="url(#pond-sky-mask)">' +
            '<path fill="url(#pond-evening-sky-grad)" filter="url(#pond-light-soft)" d="M-20,70 L1692,70 L1692,285 L-20,285 Z"/>' +
            '<ellipse cx="515" cy="206" rx="185" ry="54" fill="#F59B5E" opacity="0.20" filter="url(#pond-light-wide)"/>' +
            '<ellipse cx="1082" cy="218" rx="175" ry="52" fill="#F59B5E" opacity="0.20" filter="url(#pond-light-wide)"/>' +
          '</g>' +
          '<g mask="url(#pond-water-mask)">' +
            '<rect x="0" y="360" width="1672" height="535" fill="url(#pond-evening-water-wash)"/>' +
            '<rect x="780" y="782" width="445" height="42" rx="21" fill="url(#pond-evening-streak-grad)" filter="url(#pond-light-soft)"/>' +
            '<ellipse cx="1015" cy="803" rx="182" ry="17" fill="#F8C268" opacity="0.28" filter="url(#pond-light-soft)"/>' +
            '<rect x="370" y="616" width="275" height="32" rx="16" fill="url(#pond-evening-streak-grad)" opacity="0.78" filter="url(#pond-light-soft)"/>' +
            '<rect x="1020" y="504" width="190" height="28" rx="14" fill="url(#pond-evening-streak-grad)" opacity="0.80" filter="url(#pond-light-soft)"/>' +
            '<rect x="1350" y="618" width="210" height="30" rx="15" fill="url(#pond-evening-streak-grad)" opacity="0.72" filter="url(#pond-light-soft)"/>' +
          '</g>' +
        '</g>' +
      '</svg>' +

      // Night Layer A ("ひみつの雨の泉"): Region-masked multiply toning (preserves paper grain, zero inter-region bright seams, smooth 8s fade)
      '<svg class="pond-night-svg pond-night-mult pond-time-group pond-time-night" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<filter id="pond-night-edge-crisp" x="-3%" y="-3%" width="106%" height="106%">' +
            '<feGaussianBlur stdDeviation="1.6"/>' +
          '</filter>' +
          '<filter id="pond-night-skin-feather" x="-12%" y="-12%" width="124%" height="124%">' +
            '<feGaussianBlur stdDeviation="14"/>' +
          '</filter>' +
          // 1) Sky multiply gradient: muted indigo -> blue-violet
          '<linearGradient id="pond-night-sky-mult" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#22305c"/>' +
            '<stop offset="56%" stop-color="#383e74"/>' +
            '<stop offset="100%" stop-color="#564e8c"/>' +
          '</linearGradient>' +
          // 2) Distant mountain silhouette: cool blue-violet
          '<linearGradient id="pond-night-mountain-mult" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#43407e"/>' +
            '<stop offset="100%" stop-color="#4f4c8a"/>' +
          '</linearGradient>' +
          // 3) Foliage & plants: muted cool nocturnal green-slate (lowered saturation & brightness, retains botanical richness)
          '<linearGradient id="pond-night-foliage-mult" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#455b78"/>' +
            '<stop offset="48%" stop-color="#4c647e"/>' +
            '<stop offset="100%" stop-color="#546d82"/>' +
          '</linearGradient>' +
          // 4) Water surface: deep nocturnal blue-green
          '<linearGradient id="pond-night-water-mult" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#1c5c6e"/>' +
            '<stop offset="52%" stop-color="#144b5e"/>' +
            '<stop offset="100%" stop-color="#0f3e52"/>' +
          '</linearGradient>' +
          // Background scene mask: full artwork above open book pages, tightly excluding all 7 characters & small frog
          '<mask id="pond-night-scene-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#fff"/>' +
            '<g fill="#000" filter="url(#pond-night-edge-crisp)">' +
              NIGHT_CHAR_SILHOUETTES +
              NIGHT_BOOK_EXCLUSION +
            '</g>' +
          '</mask>' +
          // Character ambient harmony mask: tight character silhouettes MINUS softly feathered skin/faces (keeps skin 100% bright & warm)
          '<mask id="pond-night-char-ambient-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#000"/>' +
            '<g fill="#fff" filter="url(#pond-night-edge-crisp)">' +
              NIGHT_CHAR_SILHOUETTES +
            '</g>' +
            '<g fill="#000" filter="url(#pond-night-skin-feather)">' +
              NIGHT_SKIN_PROTECT +
            '</g>' +
          '</mask>' +
        '</defs>' +
        // Single-pass region map inside multiply SVG (adjacent regions replace cleanly with zero bright seam)
        '<g mask="url(#pond-night-scene-mask)">' +
          // Region 1: Sky (extends slightly under mountain ridge so zero seam)
          '<rect x="0" y="0" width="1672" height="305" fill="url(#pond-night-sky-mult)"/>' +
          // Region 2: Distant mountains (blue-violet silhouette painted cleanly from exact ridge)
          `<path d="${NIGHT_MOUNTAIN_POLY}" fill="url(#pond-night-mountain-mult)"/>` +
          // Region 4 (base): Deep blue-green pond water & left waterfall
          '<rect x="0" y="330" width="1672" height="575" fill="url(#pond-night-water-mult)"/>' +
          // Region 3: Midground trees, Tsuyu umbrella leaf, shore hydrangeas/flowers & foreground lily pads
          `<path d="${NIGHT_MIDGROUND_TREES_POLY}" fill="url(#pond-night-foliage-mult)"/>` +
          '<g fill="url(#pond-night-foliage-mult)">' +
            NIGHT_TSUYU_LEAF_UMBRELLA +
            NIGHT_FOREGROUND_PLANTS +
          '</g>' +
        '</g>' +
        // Region 5: Subtle cool night ambient integration on characters' hoods/clothes ONLY (faces & skin excluded -> warm & bright)
        '<g mask="url(#pond-night-char-ambient-mask)">' +
          '<rect x="0" y="100" width="1672" height="750" fill="#c4cee8" opacity="0.64"/>' +
        '</g>' +
      '</svg>' +

      // Night Layer B: Soft atmospheric depth & foliage desaturation veil (normal blend, self-contained defs for Safari safety)
      '<svg class="pond-night-svg pond-night-veil pond-time-group pond-time-night" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<filter id="pond-night-edge-crisp-v" x="-3%" y="-3%" width="106%" height="106%">' +
            '<feGaussianBlur stdDeviation="1.6"/>' +
          '</filter>' +
          '<mask id="pond-night-scene-mask-v" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#fff"/>' +
            '<g fill="#000" filter="url(#pond-night-edge-crisp-v)">' +
              NIGHT_CHAR_SILHOUETTES +
              NIGHT_BOOK_EXCLUSION +
            '</g>' +
          '</mask>' +
          '<linearGradient id="pond-night-sky-veil" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#1a254c" stop-opacity="0.30"/>' +
            '<stop offset="60%" stop-color="#313569" stop-opacity="0.20"/>' +
            '<stop offset="100%" stop-color="#4e4680" stop-opacity="0.12"/>' +
          '</linearGradient>' +
          '<linearGradient id="pond-night-mountain-veil" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#3a3772" stop-opacity="0.32"/>' +
            '<stop offset="100%" stop-color="#46427d" stop-opacity="0.20"/>' +
          '</linearGradient>' +
          '<linearGradient id="pond-night-water-veil" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#0d3b4c" stop-opacity="0.20"/>' +
            '<stop offset="60%" stop-color="#0a3142" stop-opacity="0.26"/>' +
            '<stop offset="100%" stop-color="#092b3d" stop-opacity="0.22"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<g mask="url(#pond-night-scene-mask-v)">' +
          '<rect x="0" y="0" width="1672" height="305" fill="url(#pond-night-sky-veil)"/>' +
          `<path d="${NIGHT_MOUNTAIN_POLY}" fill="url(#pond-night-mountain-veil)"/>` +
          '<rect x="0" y="330" width="1672" height="575" fill="url(#pond-night-water-veil)"/>' +
          // Gentle desaturated cool haze on foliage (reduces daytime green vibrancy cleanly)
          `<path d="${NIGHT_MIDGROUND_TREES_POLY}" fill="#26354f" opacity="0.22"/>` +
          '<g fill="#26354f" opacity="0.20">' +
            NIGHT_TSUYU_LEAF_UMBRELLA +
            NIGHT_FOREGROUND_PLANTS +
          '</g>' +
        '</g>' +
      '</svg>' +

      // Night Layer C: Moonlight water shimmer, pale moonlight hair/hood rims & subtle face warmth (screen blend, self-contained defs)
      '<svg class="pond-night-svg pond-night-glow pond-time-group pond-time-night" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<filter id="pond-night-edge-crisp-g" x="-3%" y="-3%" width="106%" height="106%">' +
            '<feGaussianBlur stdDeviation="1.6"/>' +
          '</filter>' +
          '<filter id="pond-rim-soft" x="-10%" y="-10%" width="120%" height="120%">' +
            '<feGaussianBlur stdDeviation="2.8"/>' +
          '</filter>' +
          '<filter id="pond-rim-crisp" x="-6%" y="-6%" width="112%" height="112%">' +
            '<feGaussianBlur stdDeviation="0.9"/>' +
          '</filter>' +
          '<filter id="pond-moon-blur" x="-15%" y="-40%" width="130%" height="180%">' +
            '<feGaussianBlur stdDeviation="1.3"/>' +
          '</filter>' +
          '<filter id="pond-skin-warmth-blur" x="-15%" y="-15%" width="130%" height="130%">' +
            '<feGaussianBlur stdDeviation="16"/>' +
          '</filter>' +
          '<radialGradient id="pond-night-sky-moonhaze" cx="50%" cy="16%" r="42%">' +
            '<stop offset="0%" stop-color="#b8c4ec" stop-opacity="0.11"/>' +
            '<stop offset="65%" stop-color="#8c98cc" stop-opacity="0.04"/>' +
            '<stop offset="100%" stop-color="#8c98cc" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<radialGradient id="pond-night-moon-pool" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#cfe8f6" stop-opacity="0.22"/>' +
            '<stop offset="55%" stop-color="#9ec6dc" stop-opacity="0.09"/>' +
            '<stop offset="100%" stop-color="#9ec6dc" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<mask id="pond-night-scene-mask-g" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#fff"/>' +
            '<g fill="#000" filter="url(#pond-night-edge-crisp-g)">' +
              NIGHT_CHAR_SILHOUETTES +
              NIGHT_BOOK_EXCLUSION +
            '</g>' +
          '</mask>' +
          // Open pond water ONLY mask for moonlight shimmers (excludes characters, foreground plants, trees & book pages)
          '<mask id="pond-night-water-only-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#000"/>' +
            '<rect x="0" y="340" width="1672" height="560" fill="#fff"/>' +
            '<g fill="#000" filter="url(#pond-night-edge-crisp-g)">' +
              `<path d="${NIGHT_MIDGROUND_TREES_POLY}"/>` +
              NIGHT_FOREGROUND_PLANTS +
              NIGHT_CHAR_SILHOUETTES +
              NIGHT_BOOK_EXCLUSION +
            '</g>' +
          '</mask>' +
        '</defs>' +
        // Subtle moonlit sky glow behind title
        '<g mask="url(#pond-night-scene-mask-g)">' +
          '<rect x="0" y="0" width="1672" height="275" fill="url(#pond-night-sky-moonhaze)"/>' +
        '</g>' +
        // Slender shimmering moonlight reflections on open water
        '<g mask="url(#pond-night-water-only-mask)">' +
          '<ellipse cx="1064" cy="456" rx="88" ry="116" fill="url(#pond-night-moon-pool)"/>' +
          '<ellipse cx="988" cy="808" rx="190" ry="46" fill="url(#pond-night-moon-pool)"/>' +
          '<g class="pond-moon-reflections" filter="url(#pond-moon-blur)">' +
            moonShimmers +
          '</g>' +
        '</g>' +
        // Delicate warm presence on characters' faces/skin so skin stays bright and warm
        '<g fill="#ffeed2" opacity="0.08" filter="url(#pond-skin-warmth-blur)">' +
          NIGHT_SKIN_PROTECT +
        '</g>' +
        // Pale moonlight rim highlights hugging hair & frog-hood contours (overlay only; no redrawing)
        '<g class="pond-night-moonrim" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
          `<path d="${NIGHT_MOON_RIM_PATHS}" stroke="#d6e6ff" stroke-width="5.4" opacity="0.36" filter="url(#pond-rim-soft)"/>` +
          `<path d="${NIGHT_MOON_RIM_PATHS}" stroke="#f7faff" stroke-width="2.1" opacity="0.68" filter="url(#pond-rim-crisp)"/>` +
        '</g>' +
      '</svg>' +

      '<svg class="pond-rain-svg" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<filter id="pond-rain-mask-blur" x="-4%" y="-4%" width="108%" height="108%">' +
            '<feGaussianBlur stdDeviation="2"/>' +
          '</filter>' +
          '<mask id="pond-rain-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">' +
            '<rect width="1672" height="941" fill="#000"/>' +
            // Keep drizzle strictly inside the artwork above the open book pages and below the upper sky edge
            '<rect x="16" y="135" width="1640" height="710" fill="#fff"/>' +
            '<g filter="url(#pond-rain-mask-blur)">' +
              TITLE_EXCLUSION_RAIN +
              UPPER_CHARACTER_EXCLUSIONS +
              WATER_CHARACTER_EXCLUSIONS +
              BOOK_PAGES_EXCLUSION +
            '</g>' +
          '</mask>' +
        '</defs>' +
        '<g class="pond-drizzle-layer" mask="url(#pond-rain-mask)">' +
          streaks +
        '</g>' +
        '<g class="pond-rain-ripple-wrap" mask="url(#pond-water-mask)">' +
          `<ellipse class="pond-rain-ripple" cx="${initRipple.x}" cy="${initRipple.y}" rx="${initRipple.rx}" ry="${initRipple.ry}" fill="none" stroke="#fcfff6" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="${initRipple.dash}"/>` +
        '</g>' +
      '</svg>' +

      // Night-only gentle fireflies (5 fireflies, irregular slow drift, soft blink, restrained glow, fades with 8s transition)
      '<svg class="pond-fireflies-svg pond-time-group pond-time-night" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<radialGradient id="pond-firefly-halo" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#f7f9be" stop-opacity="0.72"/>' +
            '<stop offset="32%" stop-color="#dbf082" stop-opacity="0.34"/>' +
            '<stop offset="68%" stop-color="#b8dc6a" stop-opacity="0.10"/>' +
            '<stop offset="100%" stop-color="#b8dc6a" stop-opacity="0"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<g class="pond-fireflies-layer">' +
          fireflies +
        '</g>' +
      '</svg>'
    );
  }

  window.mountSpringExtras = function (map, opts) {
    const pan = map?.querySelector('.pan'), print = pan?.querySelector('.print');
    if (!print || map.querySelector('.pond-games')) return null;
    const games = resolveGames(opts);
    if (!games || !games.jumper || !games.kaerudama) return null;

    const resolveAsset = (opts && typeof opts.resolveAsset === 'function')
      ? opts.resolveAsset
      : f => (typeof images !== 'undefined' && images && images[f]) ? images[f] : ('assets/' + f);

    const reducedMotionMQ = matchMedia('(prefers-reduced-motion: reduce)');
    let destroyed = false;

    /* ------------------------------------------------------------------------
       1. Mount Time-of-Day + Drizzle Atmosphere Layer inside .print (z-index: 1)
       ------------------------------------------------------------------------ */
    const atmosphere = document.createElement('div');
    atmosphere.className = 'pond-atmosphere is-instant';
    atmosphere.setAttribute('aria-hidden', 'true');
    atmosphere.innerHTML = buildAtmosphereMarkup();
    const baseArt = print.querySelector('picture') || print.querySelector('img');
    if (baseArt) baseArt.after(atmosphere);
    else print.prepend(atmosphere);

    const rainSvg = atmosphere.querySelector('.pond-rain-svg');
    const firefliesSvg = atmosphere.querySelector('.pond-fireflies-svg');
    const rainRippleEl = atmosphere.querySelector('.pond-rain-ripple');

    /* ------------------------------------------------------------------------
       2. Time-of-Day State Machine & BGM Integration
       ------------------------------------------------------------------------ */
    let authorOverride = null; // Only mutable via dedicated author check page iframe bridge
    let displayedPeriod = 'day';
    let targetPeriod = 'day';
    let pendingPeriod = null;
    let visualTransitioning = false;
    let audioEnabled = Boolean(
      window.__springUI &&
      typeof window.__springUI.isAudioEnabled === 'function' &&
      window.__springUI.isAudioEnabled()
    );
    let bgmAudio = null;
    let bgmPeriod = null;
    let preloadAudio = null;
    let preloadPeriod = null;
    let nextBoundaryTimer = 0;
    let fallbackCheckTimer = 0;
    let transitionEndTimer = 0;
    let rafInstant1 = 0;
    let rafInstant2 = 0;

    function getEffectivePeriod() {
      return authorOverride || getPeriodForDate(new Date());
    }

    function isBgmActivelyPlaying() {
      return Boolean(
        audioEnabled &&
        bgmAudio &&
        !bgmAudio.paused &&
        !bgmAudio.ended &&
        bgmPeriod
      );
    }

    function notifyAuthorFrame() {
      if (window.parent === window) return;
      try {
        const targetOrigin = location.protocol === 'file:' ? '*' : location.origin;
        window.parent.postMessage({
          type: 'jiu-author-time-state',
          token: AUTHOR_CHECK_TOKEN,
          displayedPeriod,
          targetPeriod,
          pendingPeriod,
          authorOverride,
          audioEnabled,
          bgmPeriod,
          bgmPlaying: isBgmActivelyPlaying(),
          visualTransitioning,
          reducedMotion: reducedMotionMQ.matches
        }, targetOrigin);
      } catch {}
    }

    function clearVisualTimers() {
      if (transitionEndTimer) {
        clearTimeout(transitionEndTimer);
        transitionEndTimer = 0;
      }
      if (rafInstant1) {
        cancelAnimationFrame(rafInstant1);
        rafInstant1 = 0;
      }
      if (rafInstant2) {
        cancelAnimationFrame(rafInstant2);
        rafInstant2 = 0;
      }
    }

    function applyVisualPeriod(period, { instant = false } = {}) {
      if (destroyed) return;
      const valid = PERIODS.includes(period) ? period : 'day';
      const immediate = Boolean(instant || reducedMotionMQ.matches);
      clearVisualTimers();

      if (immediate) {
        atmosphere.classList.add('is-instant');
        atmosphere.dataset.period = valid;
        print.classList.add('is-period-instant');
        print.dataset.period = valid;
        // Force style commit while transition is disabled, then re-enable transitions for future fades
        void atmosphere.offsetWidth;
        displayedPeriod = valid;
        targetPeriod = valid;
        visualTransitioning = false;
        rafInstant1 = requestAnimationFrame(() => {
          rafInstant1 = 0;
          if (!destroyed) {
            atmosphere.classList.remove('is-instant');
            print.classList.remove('is-period-instant');
          }
        });
      } else {
        atmosphere.classList.remove('is-instant');
        print.classList.remove('is-period-instant');
        const changed = valid !== displayedPeriod;
        targetPeriod = valid;
        if (!changed) {
          visualTransitioning = false;
          notifyAuthorFrame();
          return;
        }
        visualTransitioning = true;
        rafInstant1 = requestAnimationFrame(() => {
          rafInstant1 = 0;
          if (destroyed) return;
          atmosphere.dataset.period = valid;
          print.dataset.period = valid;
          displayedPeriod = valid;
          transitionEndTimer = setTimeout(() => {
            transitionEndTimer = 0;
            visualTransitioning = false;
            notifyAuthorFrame();
          }, VISUAL_FADE_MS + 120);
          notifyAuthorFrame();
        });
      }
      notifyAuthorFrame();
    }

    function clearPreload() {
      if (preloadAudio) {
        try {
          preloadAudio.pause();
          preloadAudio.removeAttribute('src');
          preloadAudio.load();
        } catch {}
        preloadAudio = null;
        preloadPeriod = null;
      }
    }

    function preloadBgm(period) {
      if (!audioEnabled || destroyed || !BGM_FILES[period] || preloadPeriod === period) return;
      clearPreload();
      try {
        const a = new Audio();
        a.preload = 'auto';
        a.src = resolveAsset(BGM_FILES[period]);
        a.load();
        preloadAudio = a;
        preloadPeriod = period;
      } catch {}
    }

    function onBgmEnded() {
      if (destroyed) return;
      if (pendingPeriod) {
        const nextP = pendingPeriod;
        pendingPeriod = null;
        if (audioEnabled) {
          startBgm(nextP);
        }
        applyVisualPeriod(nextP, { instant: false });
        notifyAuthorFrame();
        return;
      }
      // Safety loop recovery if ended without pending switch while still enabled
      if (audioEnabled && bgmAudio && bgmPeriod) {
        bgmAudio.loop = true;
        try {
          bgmAudio.currentTime = 0;
          const p = bgmAudio.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    }

    function stopBgm() {
      clearPreload();
      if (!bgmAudio) {
        bgmPeriod = null;
        return;
      }
      try {
        bgmAudio.removeEventListener('ended', onBgmEnded);
        bgmAudio.pause();
        bgmAudio.removeAttribute('src');
        bgmAudio.load();
      } catch {}
      bgmAudio = null;
      bgmPeriod = null;
    }

    function startBgm(period) {
      if (destroyed || !audioEnabled) return;
      const valid = PERIODS.includes(period) ? period : 'day';
      const src = resolveAsset(BGM_FILES[valid]);
      if (!src) return;

      if (bgmAudio && bgmPeriod === valid && !bgmAudio.paused && !bgmAudio.ended) {
        bgmAudio.loop = true;
        notifyAuthorFrame();
        return;
      }

      let nextAudio = null;
      if (preloadAudio && preloadPeriod === valid) {
        nextAudio = preloadAudio;
        preloadAudio = null;
        preloadPeriod = null;
      }
      stopBgm();

      const a = nextAudio || new Audio();
      a.loop = true;
      a.preload = 'auto';
      a.volume = BGM_VOLUME;
      if (a.getAttribute('src') !== src && a.src !== src) {
        a.src = src;
      }
      a.currentTime = 0;
      a.addEventListener('ended', onBgmEnded);
      bgmAudio = a;
      bgmPeriod = valid;

      const playPromise = a.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          if (!destroyed) notifyAuthorFrame();
        }, () => {
          // Autoplay blocked or unavailable; keep silent without throwing.
          if (!destroyed) notifyAuthorFrame();
        });
      }
      notifyAuthorFrame();
    }

    function triggerBoundaryTransition(nextPeriod) {
      if (destroyed) return;
      const valid = PERIODS.includes(nextPeriod) ? nextPeriod : 'day';
      if (valid === targetPeriod && !pendingPeriod) return;

      if (isBgmActivelyPlaying()) {
        // Keep current track until loop end; switch song & begin 8s visual fade at next loop start
        pendingPeriod = valid;
        bgmAudio.loop = false;
        preloadBgm(valid);
        notifyAuthorFrame();
      } else {
        // Audio off or stopped: switch visuals over ~8s immediately from boundary
        pendingPeriod = null;
        applyVisualPeriod(valid, { instant: false });
      }
    }

    function scheduleNextBoundary() {
      if (nextBoundaryTimer) {
        clearTimeout(nextBoundaryTimer);
        nextBoundaryTimer = 0;
      }
      if (destroyed || authorOverride) return;
      const wait = msUntilNextBoundary(new Date());
      nextBoundaryTimer = setTimeout(() => {
        nextBoundaryTimer = 0;
        if (destroyed || authorOverride) return;
        handleClockCheck();
        scheduleNextBoundary();
      }, wait);
    }

    function handleClockCheck() {
      if (destroyed || authorOverride) return;
      const nowPeriod = getPeriodForDate(new Date());
      if (nowPeriod !== targetPeriod && nowPeriod !== pendingPeriod) {
        triggerBoundaryTransition(nowPeriod);
      } else if (pendingPeriod && nowPeriod !== pendingPeriod) {
        // In case multiple boundaries passed while waiting
        pendingPeriod = nowPeriod;
        preloadBgm(nowPeriod);
        notifyAuthorFrame();
      }
    }

    function syncImmediatelyToCurrentTime() {
      if (destroyed) return;
      const nowPeriod = getEffectivePeriod();
      const needsVisualSync = nowPeriod !== displayedPeriod || nowPeriod !== targetPeriod || pendingPeriod !== null || visualTransitioning;
      const needsAudioSync = audioEnabled && bgmPeriod !== nowPeriod;
      if (needsVisualSync || needsAudioSync) {
        pendingPeriod = null;
        applyVisualPeriod(nowPeriod, { instant: true });
        if (audioEnabled) {
          startBgm(nowPeriod);
        }
      }
      scheduleNextBoundary();
      notifyAuthorFrame();
    }

    function onAudioChange(nextEnabled) {
      if (destroyed) return;
      const next = Boolean(nextEnabled);
      if (next === audioEnabled) {
        // Still ensure audio starts if user explicitly pressed on after autoplay block
        if (next && !isBgmActivelyPlaying()) {
          startBgm(getEffectivePeriod());
        }
        return;
      }
      audioEnabled = next;
      if (!audioEnabled) {
        stopBgm();
        if (pendingPeriod) {
          // Audio turned off while waiting for loop end -> start visual transition now
          const target = pendingPeriod;
          pendingPeriod = null;
          applyVisualPeriod(target, { instant: false });
        }
      } else {
        // Audio turned on (including during a visual transition) -> play the new/current period's track
        const target = pendingPeriod || getEffectivePeriod();
        pendingPeriod = null;
        if (target !== targetPeriod) {
          applyVisualPeriod(target, { instant: false });
        }
        startBgm(target);
      }
      notifyAuthorFrame();
    }

    function onVisibilityChange() {
      if (destroyed) return;
      if (!document.hidden) {
        syncImmediatelyToCurrentTime();
      }
    }

    function onPageShow() {
      if (destroyed) return;
      syncImmediatelyToCurrentTime();
    }

    function isAuthorizedCheckMessage(e) {
      if (window.parent === window || e.source !== window.parent) return false;
      const d = e.data;
      if (!d || typeof d !== 'object') return false;
      if (location.protocol === 'file:') {
        return d.token === AUTHOR_CHECK_TOKEN;
      }
      if (e.origin !== location.origin) return false;
      try {
        return Boolean(
          window.frameElement &&
          window.frameElement.getAttribute('data-author-time-check') === 'jiu-spring-author-check'
        );
      } catch {
        return false;
      }
    }

    function onAuthorMessage(e) {
      if (destroyed || !isAuthorizedCheckMessage(e)) return;
      const d = e.data;
      if (d.type === 'jiu-author-time-ping') {
        notifyAuthorFrame();
        return;
      }
      if (d.type !== 'jiu-author-time') return;
      const requested = d.period === null ? null : (PERIODS.includes(d.period) ? d.period : null);
      const mode = d.mode === 'boundary' ? 'boundary' : 'instant';
      authorOverride = requested;
      const eff = getEffectivePeriod();
      if (mode === 'boundary') {
        scheduleNextBoundary();
        triggerBoundaryTransition(eff);
      } else {
        pendingPeriod = null;
        applyVisualPeriod(eff, { instant: true });
        if (audioEnabled) {
          startBgm(eff);
        }
        scheduleNextBoundary();
      }
      notifyAuthorFrame();
    }

    // Initial immediate sync (no daytime flash, no sound auto-start)
    applyVisualPeriod(getEffectivePeriod(), { instant: true });
    if (audioEnabled) {
      startBgm(displayedPeriod);
    }
    scheduleNextBoundary();
    fallbackCheckTimer = setInterval(handleClockCheck, 15000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('message', onAuthorMessage);

    /* ------------------------------------------------------------------------
       3. Single Broken Rain Ripple on Water (resting near active touch reactions)
       ------------------------------------------------------------------------ */
    let rippleTimer = 0;
    let rippleEndTimer = 0;
    let lastRippleIndex = -1;
    let currentRippleSpot = null;
    let rippleActive = false;

    function clearRippleTimers() {
      if (rippleTimer) {
        clearTimeout(rippleTimer);
        rippleTimer = 0;
      }
      if (rippleEndTimer) {
        clearTimeout(rippleEndTimer);
        rippleEndTimer = 0;
      }
    }

    function isNearTouchPoint(spot, xPct, yPct) {
      const tx = (xPct / 100) * 1672;
      const ty = (yPct / 100) * 941;
      return Math.abs(spot.x - tx) < 230 && Math.abs(spot.y - ty) < 150;
    }

    function isNearActiveTouchEffect(spot) {
      const activeNodes = print.querySelectorAll('.pond-wave, .pond-fall, .pond-orb');
      for (const node of activeNodes) {
        const lx = parseFloat(node.style.left);
        const ty = parseFloat(node.style.top);
        if (Number.isFinite(lx) && Number.isFinite(ty) && isNearTouchPoint(spot, lx, ty)) {
          return true;
        }
      }
      return false;
    }

    function notifyTouchEffect(xPct, yPct) {
      if (destroyed || reducedMotionMQ.matches || !rippleActive || !currentRippleSpot || !rainRippleEl) return;
      if (isNearTouchPoint(currentRippleSpot, xPct, yPct)) {
        // Quietly rest the rain ripple near the touch reaction
        rainRippleEl.classList.remove('is-active');
        rainRippleEl.classList.add('is-resting');
        rippleActive = false;
        if (rippleEndTimer) {
          clearTimeout(rippleEndTimer);
          rippleEndTimer = 0;
        }
        scheduleNextRipple(2800);
      }
    }

    function getVisibleArtworkXRange() {
      const sw = pan.scrollWidth;
      const cw = pan.clientWidth;
      if (!sw || !cw || sw <= cw + 12) return [0, 1672];
      const leftRatio = pan.scrollLeft / sw;
      const rightRatio = (pan.scrollLeft + cw) / sw;
      const margin = 56;
      return [leftRatio * 1672 + margin, rightRatio * 1672 - margin];
    }

    function pickNextRippleIndex() {
      const [minX, maxX] = getVisibleArtworkXRange();
      const visibleCandidates = [];
      const fallbackCandidates = [];
      for (let i = 0; i < RAIN_RIPPLE_SPOTS.length; i++) {
        const spot = RAIN_RIPPLE_SPOTS[i];
        if (isNearActiveTouchEffect(spot)) continue;
        if (spot.x >= minX && spot.x <= maxX) {
          visibleCandidates.push(i);
        } else {
          fallbackCandidates.push(i);
        }
      }
      const pool = visibleCandidates.length ? visibleCandidates : fallbackCandidates;
      if (!pool.length) return -1;
      const filtered = pool.length > 1 ? pool.filter(i => i !== lastRippleIndex) : pool;
      return filtered[Math.floor(Math.random() * filtered.length)];
    }

    function runRainRippleOnce() {
      if (destroyed || !rainRippleEl) return;
      if (reducedMotionMQ.matches) {
        // Static subtle broken ripple in reduced-motion mode
        const staticSpot = RAIN_RIPPLE_SPOTS[0];
        rainRippleEl.setAttribute('cx', String(staticSpot.x));
        rainRippleEl.setAttribute('cy', String(staticSpot.y));
        rainRippleEl.setAttribute('rx', String(staticSpot.rx));
        rainRippleEl.setAttribute('ry', String(staticSpot.ry));
        rainRippleEl.setAttribute('stroke-dasharray', staticSpot.dash);
        rainRippleEl.classList.remove('is-active', 'is-resting');
        currentRippleSpot = staticSpot;
        rippleActive = false;
        return;
      }
      if (document.hidden) {
        scheduleNextRipple(2400);
        return;
      }

      const idx = pickNextRippleIndex();
      if (idx < 0) {
        scheduleNextRipple(2200);
        return;
      }

      const spot = RAIN_RIPPLE_SPOTS[idx];
      lastRippleIndex = idx;
      currentRippleSpot = spot;
      rippleActive = true;

      const durMs = 2350 + Math.floor(Math.random() * 450);
      rainRippleEl.classList.remove('is-active', 'is-resting');
      rainRippleEl.setAttribute('cx', String(spot.x));
      rainRippleEl.setAttribute('cy', String(spot.y));
      rainRippleEl.setAttribute('rx', String(spot.rx));
      rainRippleEl.setAttribute('ry', String(spot.ry));
      rainRippleEl.setAttribute('stroke-dasharray', spot.dash);
      rainRippleEl.style.setProperty('--ripple-dur', (durMs / 1000).toFixed(2) + 's');
      // Restart CSS animation cleanly
      void rainRippleEl.getBoundingClientRect();
      rainRippleEl.classList.add('is-active');

      rippleEndTimer = setTimeout(() => {
        rippleEndTimer = 0;
        if (destroyed || !rainRippleEl) return;
        rainRippleEl.classList.remove('is-active');
        rippleActive = false;
        const quietGap = 1900 + Math.floor(Math.random() * 1500);
        scheduleNextRipple(quietGap);
      }, durMs + 60);
    }

    function scheduleNextRipple(delayMs) {
      if (destroyed || reducedMotionMQ.matches) return;
      if (rippleTimer) clearTimeout(rippleTimer);
      rippleTimer = setTimeout(() => {
        rippleTimer = 0;
        runRainRippleOnce();
      }, delayMs);
    }

    function onReducedMotionChange() {
      if (destroyed) return;
      clearRippleTimers();
      if (reducedMotionMQ.matches) {
        runRainRippleOnce();
      } else {
        if (rainRippleEl) rainRippleEl.classList.remove('is-active', 'is-resting');
        rippleActive = false;
        scheduleNextRipple(900);
      }
      notifyAuthorFrame();
    }

    if (typeof reducedMotionMQ.addEventListener === 'function') {
      reducedMotionMQ.addEventListener('change', onReducedMotionChange);
    }
    if (reducedMotionMQ.matches) {
      runRainRippleOnce();
    } else {
      scheduleNextRipple(1100);
    }

    /* ------------------------------------------------------------------------
       4. Existing Spring Interactive Extras (Games, Water/Bubble/Leaf/Flowers)
       ------------------------------------------------------------------------ */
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
      notifyTouchEffect(x, y);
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

    /* ------------------------------------------------------------------------
       5. Lifecycle Cleanup & Read-Only State Inspector
       ------------------------------------------------------------------------ */
    function stopForStoryTransition() {
      pendingPeriod = null;
      if (nextBoundaryTimer) {
        clearTimeout(nextBoundaryTimer);
        nextBoundaryTimer = 0;
      }
      if (fallbackCheckTimer) {
        clearInterval(fallbackCheckTimer);
        fallbackCheckTimer = 0;
      }
      clearVisualTimers();
      clearRippleTimers();
      stopBgm();
      if (atmosphere) atmosphere.classList.add('is-frozen');
      if (rainSvg) rainSvg.remove();
      if (firefliesSvg) firefliesSvg.remove();
      notifyAuthorFrame();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stopForStoryTransition();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('message', onAuthorMessage);
      if (typeof reducedMotionMQ.removeEventListener === 'function') {
        reducedMotionMQ.removeEventListener('change', onReducedMotionChange);
      }
      if (atmosphere && atmosphere.parentNode) {
        atmosphere.remove();
      }
      if (print) {
        delete print.dataset.period;
        print.classList.remove('is-period-instant');
      }
      if (window.__springAtmosphere && window.__springAtmosphere._instance === controller) {
        window.__springAtmosphere = { active: false, getState: () => ({ active: false }) };
      }
    }

    const controller = {
      onAudioChange,
      stopForStoryTransition,
      destroy,
      getState: () => ({
        active: !destroyed,
        displayedPeriod,
        targetPeriod,
        pendingPeriod,
        authorOverride,
        audioEnabled,
        bgmPeriod,
        bgmPlaying: isBgmActivelyPlaying(),
        bgmLoop: bgmAudio ? bgmAudio.loop : null,
        visualTransitioning,
        rainMounted: Boolean(rainSvg && document.contains(rainSvg)),
        firefliesMounted: Boolean(firefliesSvg && document.contains(firefliesSvg)),
        fireflyCount: firefliesSvg ? firefliesSvg.querySelectorAll('.pond-firefly').length : 0,
        rippleActive,
        currentRippleSpot,
        hasBoundaryTimer: Boolean(nextBoundaryTimer),
        hasFallbackTimer: Boolean(fallbackCheckTimer),
        hasRippleTimer: Boolean(rippleTimer || rippleEndTimer),
        reducedMotion: reducedMotionMQ.matches
      })
    };

    window.__springAtmosphere = {
      active: true,
      _instance: controller,
      getState: controller.getState
    };
    notifyAuthorFrame();

    return controller;
  };
})();
