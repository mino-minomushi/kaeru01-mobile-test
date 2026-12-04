(function (global) {
  "use strict";

  var Kaeru = (global.Kaeru = global.Kaeru || {});

  /**
   * 全員ランキングモジュール v3.9（Firebase Firestore 直接読み書き・失敗完全隔離）
   * - プロジェクト kaeru-jumper 再利用 / コレクション kaerudama_scores
   * - Firebase modular SDK (10.12.2) を初回利用時まで遅延動的 import
   * - ドキュメント ID は <category>__<SHA-256全64桁16進小文字>
   * - 資格判定の事前取得はカテゴリごとに1回、サーバーソース（getDocsFromServer）で実行
   * - SDK読込失敗・ネットワーク失敗・権限エラー・正規化例外・タイムアウトのいずれも reject を外へ漏らさない
   */
  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyDbzV3nRODhF1hg1P9a6sGPhsl1EkEXKd0",
    appId: "1:673842695742:web:2312f739518af9b6e1cb6f",
    authDomain: "kaeru-jumper.firebaseapp.com",
    measurementId: "G-J2F5P6FHGH",
    messagingSenderId: "673842695742",
    projectId: "kaeru-jumper",
    storageBucket: "kaeru-jumper.firebasestorage.app"
  };

  var SDK_BASE = "https://www.gstatic.com/firebasejs/10.12.2/";
  var COLLECTION_NAME = "kaerudama_scores";
  var TOP_LIMIT = 10;
  var SCORE_MAX = 2000000;
  var TIMEOUT_MS = 5000;
  var CLIENT_ID_KEY = "kaerudama_client_id";
  var PLAYER_NAME_KEY = "kaerudama_player_name";
  var CLIENT_ID_LEN = 24;
  var CLIENT_ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  var CLIENT_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
  var DAILY_CATEGORY_RE = /^daily_[0-9]{8}$/;
  var DATE_KEY_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  var CTRL_CHAR_RE = /[\u0000-\u001F\u007F]/g;

  var cachedClientId = null;
  var memoryPlayerName = "";
  var customTransport = null;
  var customSdkLoader = null;
  var defaultTransportInstance = null;

  function isPlainObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function isValidCategory(category) {
    return typeof category === "string" && (category === "alltime" || DAILY_CATEGORY_RE.test(category));
  }

  function makeDailyCategory(dateKey) {
    if (typeof dateKey !== "string" || !DATE_KEY_RE.test(dateKey)) return null;
    return "daily_" + dateKey.replace(/-/g, "");
  }

  /** 制御文字除去・前後空白除去（半角/全角含む）・24文字制限（サロゲート片割れ保護） */
  function cleanName(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.replace(CTRL_CHAR_RE, "").trim();
    if (s.length > 24) {
      s = s.slice(0, 24);
    }
    if (/[\uD800-\uDBFF]$/.test(s)) {
      s = s.slice(0, -1);
    }
    return s.trim();
  }

  /** 共有ランキング送信に有効な名前か（空・空白のみ・ゲストは送信不可） */
  function isValidSubmitName(raw) {
    var n = cleanName(raw);
    return n.length >= 1 && n !== "ゲスト";
  }

  /** 送信スコアがルールと一致する正の整数かつ上限以内か */
  function isValidSubmitScore(rawValue) {
    return (
      typeof rawValue === "number" &&
      isFinite(rawValue) &&
      Math.floor(rawValue) === rawValue &&
      rawValue > 0 &&
      rawValue <= SCORE_MAX
    );
  }

  function generateRandomClientId() {
    var bytes = new Uint8Array(CLIENT_ID_LEN);
    var filled = false;
    try {
      var c = global.crypto;
      if (c && typeof c.getRandomValues === "function") {
        c.getRandomValues(bytes);
        filled = true;
      }
    } catch (e) {}
    if (!filled) {
      for (var i = 0; i < CLIENT_ID_LEN; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    var out = "";
    for (var j = 0; j < CLIENT_ID_LEN; j++) {
      out += CLIENT_ID_CHARS.charAt(bytes[j] & 63);
    }
    return out;
  }

  function getClientId() {
    if (cachedClientId && CLIENT_ID_RE.test(cachedClientId)) {
      return cachedClientId;
    }
    try {
      var ls = global.localStorage;
      if (ls) {
        var stored = ls.getItem(CLIENT_ID_KEY);
        if (typeof stored === "string" && CLIENT_ID_RE.test(stored)) {
          cachedClientId = stored;
          return cachedClientId;
        }
      }
    } catch (e) {}

    cachedClientId = generateRandomClientId();
    try {
      var ls2 = global.localStorage;
      if (ls2) {
        ls2.setItem(CLIENT_ID_KEY, cachedClientId);
      }
    } catch (e) {}
    return cachedClientId;
  }

  function getPlayerName() {
    try {
      var ls = global.localStorage;
      if (ls) {
        var stored = ls.getItem(PLAYER_NAME_KEY);
        if (typeof stored === "string") {
          memoryPlayerName = cleanName(stored);
          return memoryPlayerName;
        }
      }
    } catch (e) {}
    return memoryPlayerName;
  }

  function setPlayerName(raw) {
    var cleaned = cleanName(raw);
    memoryPlayerName = cleaned;
    try {
      var ls = global.localStorage;
      if (ls) {
        if (cleaned) {
          ls.setItem(PLAYER_NAME_KEY, cleaned);
        } else {
          ls.removeItem(PLAYER_NAME_KEY);
        }
      }
    } catch (e) {}
    return cleaned;
  }

  /** UTF-8 バイト列変換（TextEncoder 非対応環境フォールバック込み） */
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      try {
        return new TextEncoder().encode(str);
      } catch (e) {}
    }
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        var low = str.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i++;
        }
      }
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 0x10000) {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      }
    }
    return new Uint8Array(bytes);
  }

  /** 純JS FIPS 180-4 SHA-256（非HTTPS / Node vm 環境でも Web Crypto と完全一致） */
  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256HexSync(str) {
    var msg = utf8Bytes(str);
    var msgLen = msg.length;
    var bitLenHi = Math.floor((msgLen * 8) / 0x100000000);
    var bitLenLo = (msgLen * 8) >>> 0;
    var totalLen = (((msgLen + 9) + 63) & ~63);
    var buf = new Uint8Array(totalLen);
    buf.set(msg, 0);
    buf[msgLen] = 0x80;
    buf[totalLen - 8] = (bitLenHi >>> 24) & 0xff;
    buf[totalLen - 7] = (bitLenHi >>> 16) & 0xff;
    buf[totalLen - 6] = (bitLenHi >>> 8) & 0xff;
    buf[totalLen - 5] = bitLenHi & 0xff;
    buf[totalLen - 4] = (bitLenLo >>> 24) & 0xff;
    buf[totalLen - 3] = (bitLenLo >>> 16) & 0xff;
    buf[totalLen - 2] = (bitLenLo >>> 8) & 0xff;
    buf[totalLen - 1] = bitLenLo & 0xff;

    var h0 = 0x6a09e667;
    var h1 = 0xbb67ae85;
    var h2 = 0x3c6ef372;
    var h3 = 0xa54ff53a;
    var h4 = 0x510e527f;
    var h5 = 0x9b05688c;
    var h6 = 0x1f83d9ab;
    var h7 = 0x5be0cd19;

    var w = new Uint32Array(64);
    for (var offset = 0; offset < totalLen; offset += 64) {
      for (var i = 0; i < 16; i++) {
        var idx = offset + i * 4;
        w[i] = ((buf[idx] << 24) | (buf[idx + 1] << 16) | (buf[idx + 2] << 8) | buf[idx + 3]) >>> 0;
      }
      for (var j = 16; j < 64; j++) {
        var s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3);
        var s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var k = 0; k < 64; k++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + SHA256_K[k] + w[k]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    var words = [h0, h1, h2, h3, h4, h5, h6, h7];
    var hex = "";
    for (var m = 0; m < words.length; m++) {
      hex += words[m].toString(16).padStart(8, "0");
    }
    return hex;
  }

  /** 名前の SHA-256 全64文字（16進小文字） */
  function hashName(name) {
    var str = String(name || "");
    try {
      var c = global.crypto;
      if (c && c.subtle && typeof c.subtle.digest === "function") {
        var bytes = utf8Bytes(str);
        return c.subtle.digest("SHA-256", bytes).then(function (buf) {
          var arr = new Uint8Array(buf);
          var out = "";
          for (var i = 0; i < arr.length; i++) {
            out += arr[i].toString(16).padStart(2, "0");
          }
          return out.toLowerCase();
        }).catch(function () {
          return sha256HexSync(str);
        });
      }
    } catch (e) {}
    return Promise.resolve(sha256HexSync(str));
  }

  function makeDocId(category, name) {
    return hashName(name).then(function (h) {
      return category + "__" + h;
    });
  }

  /** タイムアウト付き実行（未処理 reject を抑止しタイマーを確実に解放） */
  function withTimeout(fn, ms) {
    var timeoutMs = typeof ms === "number" && ms > 0 ? ms : TIMEOUT_MS;
    var work;
    try {
      work = Promise.resolve(fn());
    } catch (e) {
      work = Promise.reject(e);
    }
    work.catch(function () {});

    var timer = null;
    var timeoutPromise = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        reject(new Error("ranking_timeout"));
      }, timeoutMs);
    });

    function clear() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }

    return Promise.race([work, timeoutPromise]).then(
      function (val) {
        clear();
        return val;
      },
      function (err) {
        clear();
        throw err;
      }
    );
  }

  function defaultSdkLoader() {
    return Promise.all([
      import(SDK_BASE + "firebase-app.js"),
      import(SDK_BASE + "firebase-firestore.js")
    ]);
  }

  /** 既定の Firestore 通信層（初回利用時まで遅延動的 import、失敗時は次回再試行可能） */
  function createFirestoreTransport() {
    var sdkPromise = null;

    function loadSdk() {
      if (!sdkPromise) {
        var loader = typeof customSdkLoader === "function" ? customSdkLoader : defaultSdkLoader;
        var p;
        try {
          p = Promise.resolve(loader()).then(function (mods) {
            var appMod = mods && mods[0];
            var fsMod = mods && mods[1];
            if (!appMod || !fsMod) {
              throw new Error("firebase_sdk_invalid");
            }
            var apps = typeof appMod.getApps === "function" ? appMod.getApps() : [];
            var app = apps.length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
            var db = fsMod.getFirestore(app);
            return { fs: fsMod, db: db };
          });
        } catch (e) {
          p = Promise.reject(e);
        }
        sdkPromise = p;
        p.catch(function () {
          if (sdkPromise === p) {
            sdkPromise = null;
          }
        });
      }
      return sdkPromise;
    }

    function queryTopFromServer(category) {
      return loadSdk().then(function (ctx) {
        var fs = ctx.fs;
        var db = ctx.db;
        if (typeof fs.getDocsFromServer !== "function") {
          throw new Error("getDocsFromServer_unavailable");
        }
        var q = fs.query(
          fs.collection(db, COLLECTION_NAME),
          fs.where("category", "==", category),
          fs.orderBy("value", "desc"),
          fs.limit(TOP_LIMIT)
        );
        return fs.getDocsFromServer(q).then(function (snap) {
          var list = [];
          snap.docs.forEach(function (docSnap) {
            var d = docSnap.data();
            if (d) list.push(d);
          });
          return list;
        });
      });
    }

    return {
      fetchTopFromServer: queryTopFromServer,
      fetchTop: function (category) {
        return queryTopFromServer(category);
      },
      submit: function (docId, record, meta) {
        return loadSdk().then(function (ctx) {
          var fs = ctx.fs;
          var db = ctx.db;
          var ref = fs.doc(db, COLLECTION_NAME, docId);
          var payload = {
            category: record.category,
            value: record.value,
            name: record.name,
            dateKey: record.dateKey,
            createdAt: fs.serverTimestamp(),
            gameVersion: record.gameVersion,
            clientId: record.clientId
          };
          var isUpdate = !!(meta && meta.isUpdate);
          if (isUpdate && typeof fs.updateDoc === "function") {
            return fs.updateDoc(ref, { value: record.value }).catch(function (err) {
              if (err && err.code === "not-found") {
                return fs.setDoc(ref, payload);
              }
              throw err;
            });
          }
          return fs.setDoc(ref, payload).catch(function (err) {
            if (err && err.code === "permission-denied" && typeof fs.updateDoc === "function") {
              return fs.updateDoc(ref, { value: record.value });
            }
            throw err;
          });
        });
      }
    };
  }

  function getTransport() {
    if (customTransport) return customTransport;
    if (!defaultTransportInstance) {
      defaultTransportInstance = createFirestoreTransport();
    }
    return defaultTransportInstance;
  }

  function normalizeEntry(raw) {
    if (!isPlainObject(raw)) return null;
    if (typeof raw.value !== "number" || !isFinite(raw.value) || raw.value <= 0) return null;
    var n = cleanName(raw.name);
    if (!n) return null;
    return {
      name: n,
      value: Math.round(raw.value),
      dateKey: typeof raw.dateKey === "string" ? raw.dateKey : "",
      clientId: typeof raw.clientId === "string" ? raw.clientId : ""
    };
  }

  function fetchTopInternal(category, requireServer) {
    try {
      if (!isValidCategory(category)) {
        return Promise.resolve(null);
      }
      var tr = getTransport();
      if (!tr) {
        return Promise.resolve(null);
      }
      var fetcher;
      if (requireServer) {
        if (typeof tr.fetchTopFromServer === "function") {
          fetcher = function () {
            return tr.fetchTopFromServer(category);
          };
        } else if (typeof tr.fetchTop === "function") {
          fetcher = function () {
            return tr.fetchTop(category, { source: "server" });
          };
        } else {
          return Promise.resolve(null);
        }
      } else {
        if (typeof tr.fetchTop === "function") {
          fetcher = function () {
            return tr.fetchTop(category, { source: "default" });
          };
        } else if (typeof tr.fetchTopFromServer === "function") {
          fetcher = function () {
            return tr.fetchTopFromServer(category);
          };
        } else {
          return Promise.resolve(null);
        }
      }

      return withTimeout(fetcher)
        .then(function (list) {
          if (!Array.isArray(list)) return null;
          var entries = [];
          for (var i = 0; i < list.length; i++) {
            var item = normalizeEntry(list[i]);
            if (item) entries.push(item);
          }
          entries.sort(function (a, b) {
            return b.value - a.value;
          });
          return entries.slice(0, TOP_LIMIT);
        })
        .catch(function () {
          return null;
        });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  /**
   * カテゴリごとのトップ10取得（正規化を含む全経路で reject せず失敗時は null を返す）
   * 成功時: Array<{name, value, dateKey, clientId}>（0件なら []）
   * 失敗時: null（呼び出し側が空と失敗を判別できる）
   */
  function fetchTop(category, options) {
    try {
      var requireServer = !!(options && options.source === "server");
      return fetchTopInternal(category, requireServer);
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  /**
   * 資格判定つきスコア送信（全経路で reject せず失敗・未送信時は false を返す）
   * - 名前未設定（空・空白のみ・ゲスト）は送信しない（送信前に trim）
   * - スコアは 1〜2,000,000 の整数のみ許可（小数は送信しない）
   * - daily カテゴリは数字部分と dateKey の一致を必須とする
   * - 送信前にカテゴリごと1回だけサーバー取得（getDocsFromServer）を行い、失敗したら送信しない
   * - トップ10内に自分の名前の行があればそのスコアを上回るときのみ送信
   * - トップ10内に行がなければ、10件未満または10位のスコアを上回るときのみ送信
   */
  function submitScore(params) {
    try {
      if (!isPlainObject(params)) return Promise.resolve(false);
      var category = params.category;
      var rawValue = params.value;
      var rawName = params.name;
      var dateKey = params.dateKey;

      if (!isValidCategory(category)) return Promise.resolve(false);
      if (!isValidSubmitScore(rawValue)) return Promise.resolve(false);
      var intValue = rawValue;

      var name = cleanName(rawName);
      if (!isValidSubmitName(name)) return Promise.resolve(false);

      if (typeof dateKey !== "string" || !DATE_KEY_RE.test(dateKey)) return Promise.resolve(false);
      if (category !== "alltime" && category !== makeDailyCategory(dateKey)) {
        return Promise.resolve(false);
      }

      var tr = getTransport();
      var submitFn = tr && (typeof tr.submit === "function" ? tr.submit : (typeof tr.set === "function" ? tr.set : null));
      if (!tr || !submitFn) return Promise.resolve(false);

      var gameVersion =
        Kaeru.RULES && typeof Kaeru.RULES.RULE_VERSION === "string"
          ? Kaeru.RULES.RULE_VERSION.slice(0, 16)
          : "v3.9";
      var cid = getClientId();

      return fetchTopInternal(category, true)
        .then(function (topList) {
          // サーバー取得失敗時はキャッシュや推測で送信しない
          if (topList === null) return false;

          // トップ10内に自分の名前の行があればそのスコアと比較し、上回るときだけ送信
          var existingInTop = null;
          for (var i = 0; i < topList.length; i++) {
            if (topList[i].name === name) {
              existingInTop = topList[i];
              break;
            }
          }
          if (existingInTop !== null) {
            if (intValue <= existingInTop.value) return false;
          } else {
            // 行がなければ、10件未満または10位のスコアを上回るときだけ送信
            if (topList.length >= TOP_LIMIT && intValue <= topList[TOP_LIMIT - 1].value) {
              return false;
            }
          }

          return makeDocId(category, name).then(function (docId) {
            var record = {
              category: category,
              value: intValue,
              name: name,
              dateKey: dateKey,
              gameVersion: gameVersion,
              clientId: cid
            };
            return withTimeout(function () {
              return submitFn.call(tr, docId, record, {
                isUpdate: existingInTop !== null,
                topList: topList
              });
            }).then(
              function () {
                return true;
              },
              function () {
                return false;
              }
            );
          });
        })
        .catch(function () {
          return false;
        });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function __setTransportForTest(fakeTransport) {
    customTransport = fakeTransport || null;
  }

  function __setSdkLoaderForTest(fakeLoader) {
    customSdkLoader = typeof fakeLoader === "function" ? fakeLoader : null;
    defaultTransportInstance = null;
  }

  function __resetForTest() {
    cachedClientId = null;
    memoryPlayerName = "";
    customTransport = null;
    customSdkLoader = null;
    defaultTransportInstance = null;
  }

  Kaeru.Ranking = {
    COLLECTION_NAME: COLLECTION_NAME,
    TOP_LIMIT: TOP_LIMIT,
    SCORE_MAX: SCORE_MAX,
    CLIENT_ID_KEY: CLIENT_ID_KEY,
    PLAYER_NAME_KEY: PLAYER_NAME_KEY,
    fetchTop: fetchTop,
    submitScore: submitScore,
    getClientId: getClientId,
    getPlayerName: getPlayerName,
    setPlayerName: setPlayerName,
    cleanName: cleanName,
    isValidSubmitName: isValidSubmitName,
    isValidSubmitScore: isValidSubmitScore,
    makeDailyCategory: makeDailyCategory,
    hashName: hashName,
    makeDocId: makeDocId,
    __setTransportForTest: __setTransportForTest,
    __setSdkLoaderForTest: __setSdkLoaderForTest,
    __resetForTest: __resetForTest
  };
})(window);
