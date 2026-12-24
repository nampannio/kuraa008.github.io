/* ЖЕЛЕЙКИ — сеть (PeerJS). window.NET
   Хост = общий экран, клиент = телефон. API см. SPEC.md */
(function () {
  'use strict';

  var PREFIX = 'zheleyki-v1-';
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // без I и O
  var MAX_STR = 200;       // максимум символов в строке входящего сообщения
  var MAX_T = 32;          // максимум символов в поле t
  var PING_EVERY = 2000;
  var PONG_TIMEOUT = 6000;
  var FORGET_AFTER = 60000;
  var HELLO_TIMEOUT = 8000;
  var CONNECT_TIMEOUT = 12000;
  var HOST_SILENCE = 10000; // клиент: хост молчит столько — считаем обрыв
  var RECONNECT_TRIES = 8;   // хватает, чтобы пережить обновление страницы на компьютере
  var RECONNECT_PAUSE = 2000;
  var PROFILE_KEY = 'zheleyki-profile';

  function now() { return Date.now(); }
  // метка этой страницы: по ней хост отличает переподключение от «открыли во второй вкладке»
  var SID = Math.random().toString(36).slice(2, 10);
  function noop() {}
  function fn(f) { return typeof f === 'function' ? f : noop; }
  function safe(f, a, b) { try { return f(a, b); } catch (e) { try { console.error(e); } catch (_) {} } }

  /* ---------- проверка входящих ---------- */
  function sanitize(v, depth) {
    if (typeof v === 'string') return v.length > MAX_STR ? v.slice(0, MAX_STR) : v;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (typeof v === 'boolean' || v === null) return v;
    if (depth > 4) return null;
    if (Array.isArray(v)) {
      var a = [];
      for (var i = 0; i < v.length && i < 32; i++) a.push(sanitize(v[i], depth + 1));
      return a;
    }
    if (typeof v === 'object') {
      var o = {}, n = 0;
      for (var k in v) {
        if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (++n > 40) break;
        o[k.length > 40 ? k.slice(0, 40) : k] = sanitize(v[k], depth + 1);
      }
      return o;
    }
    return undefined; // функции и пр. выбрасываем
  }
  function parseMsg(data) {
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return null; } }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (typeof data.t !== 'string' || !data.t || data.t.length > MAX_T) return null;
    var m = sanitize(data, 0);
    return m && typeof m.t === 'string' ? m : null;
  }
  function rawSend(conn, msg) {
    try { if (conn && conn.open) { conn.send(msg); return true; } } catch (e) {}
    return false;
  }
  function rawClose(conn) { try { if (conn) conn.close(); } catch (e) {} }

  /* ---------- коды, ссылки, профиль ---------- */
  function makeCode() {
    var s = '';
    for (var i = 0; i < 4; i++) s += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
    return s;
  }
  function joinUrl(code) {
    var c = encodeURIComponent(String(code || ''));
    try { return new URL('play.html?r=' + c, window.location.href).href; }
    catch (e) { return 'play.html?r=' + c; }
  }
  function randomPid() {
    var s = '';
    try {
      var a = new Uint8Array(9);
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) s += (a[i] + 256).toString(16).slice(1);
    } catch (e) {
      for (var j = 0; j < 18; j++) s += Math.floor(Math.random() * 16).toString(16);
    }
    return 'p' + s;
  }
  var memProfile = null;
  function storageGet() {
    try { return window.localStorage.getItem(PROFILE_KEY); } catch (e) { return null; }
  }
  function storageSet(str) {
    try { window.localStorage.setItem(PROFILE_KEY, str); return true; } catch (e) { return false; }
  }
  function defLook() {
    try { if (window.WARDROBE && WARDROBE.defaultLook) return WARDROBE.defaultLook(); } catch (e) {}
    return {};
  }
  function loadProfile() {
    var p = null;
    var raw = storageGet();
    if (raw) { try { p = JSON.parse(raw); } catch (e) { p = null; } }
    if (!p || typeof p !== 'object') p = memProfile;
    if (!p || typeof p !== 'object') p = {};
    var changed = false;
    if (typeof p.pid !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(p.pid)) { p.pid = randomPid(); changed = true; }
    if (typeof p.name !== 'string') { p.name = ''; changed = true; }
    if (!p.look || typeof p.look !== 'object') { p.look = defLook(); changed = true; }
    if (changed || !raw) saveProfile(p);
    memProfile = p;
    return { pid: p.pid, name: p.name, look: p.look };
  }
  function saveProfile(p) {
    if (!p || typeof p !== 'object') return;
    var cur = memProfile || {};
    var out = {
      pid: typeof p.pid === 'string' && p.pid ? p.pid : (cur.pid || randomPid()),
      name: typeof p.name === 'string' ? p.name : (cur.name || ''),
      look: p.look && typeof p.look === 'object' ? p.look : (cur.look || defLook())
    };
    memProfile = out;
    storageSet(JSON.stringify(out));
  }

  function cleanName(n) {
    n = typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
    if (n.length > 14) n = n.slice(0, 14).trim();
    return n || 'Гость';
  }
  function cleanLook(l) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) l = {};
    try { if (window.WARDROBE && WARDROBE.validateLook) return WARDROBE.validateLook(l); } catch (e) {}
    return l;
  }

  /* =====================================================================
     ХОСТ
     ===================================================================== */
  function createHost(opts) {
    opts = opts || {};
    // число или функция: за столом могут сидеть ещё и игроки с клавиатурой и геймпадом
    function seats() { var m = typeof opts.maxPlayers === 'function' ? opts.maxPlayers() : opts.maxPlayers; return m >= 0 ? m | 0 : 8; }
    var onOpen = fn(opts.onOpen), onJoin = fn(opts.onJoin), onLeave = fn(opts.onLeave);
    var onMessage = fn(opts.onMessage), onStatus = fn(opts.onStatus);

    var host = { code: null, players: new Map() };
    var peer = null;
    var meta = new Map();     // pid -> { conn, lastSeen, offlineAt }
    var banned = {};          // pid -> true (кикнутые, до перезапуска)
    var pending = [];         // соединения без hello
    var pingN = 0;
    var timer = null;
    var closed = false;
    var opened = false;
    var retryTimer = null;
    var sameTries = 0;

    function status(text, ok) { safe(onStatus, text, !!ok); }

    function startPeer(code) {
      if (closed) return;
      host.code = code || host.code || makeCode();
      status('Создаю комнату…', false);
      var p;
      try { p = new Peer(PREFIX + host.code, { debug: 0, serialization: 'json' }); }
      catch (e) { status('Не удалось запустить сеть', false); retryTimer = setTimeout(function () { startPeer(null); }, 3000); return; }
      peer = p;

      p.on('open', function () {
        if (peer !== p || closed) return;
        var first = !opened;
        opened = true;
        status('Комната ' + host.code + ' открыта', true);
        if (first) safe(onOpen, host.code);
      });
      p.on('connection', function (conn) { if (peer === p && !closed) acceptConn(conn); });
      p.on('disconnected', function () {
        if (peer !== p || closed) return;
        status('Связь с сервером потеряна, восстанавливаю…', false);
        setTimeout(function () {
          if (peer !== p || closed || p.destroyed) return;
          try { p.reconnect(); } catch (e) {}
        }, 1000);
      });
      p.on('close', function () {
        if (peer !== p || closed) return;
        status('Соединение закрыто', false);
        if (!opened) retryTimer = setTimeout(function () { startPeer(host.code); }, 3000);
      });
      p.on('error', function (err) {
        if (peer !== p || closed) return;
        var type = err && err.type;
        if (type === 'unavailable-id') {
          if (opened) { status('Код комнаты занят', false); return; }
          peer = null;   // чтобы 'close' этой попытки не запустил вторую
          try { p.destroy(); } catch (e) {}
          // свой прежний код после обновления страницы сервер отпускает не сразу
          if (opts.code && host.code === opts.code && sameTries++ < 5) { status('Возвращаю комнату ' + host.code + '…', false); retryTimer = setTimeout(function () { startPeer(host.code); }, 1500); return; }
          startPeer(makeCode());
          return;
        }
        if (type === 'peer-unavailable') return; // нас не касается
        if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
          status('Нет связи с сервером комнат…', false);
          if (!opened) {
            try { p.destroy(); } catch (e) {}
            retryTimer = setTimeout(function () { startPeer(host.code); }, 3000);
          }
          return;
        }
        if (type === 'browser-incompatible') { status('Этот браузер не поддерживает WebRTC', false); return; }
        status('Ошибка сети' + (type ? ' (' + type + ')' : ''), false);
      });
    }

    function acceptConn(conn) {
      var entry = { conn: conn, t: setTimeout(function () { rawClose(conn); }, HELLO_TIMEOUT) };
      pending.push(entry);
      var pid = null;
      conn.on('data', function (data) {
        var msg = parseMsg(data);
        if (!msg) return;
        if (pid === null) {
          if (msg.t !== 'hello') return;
          clearTimeout(entry.t);
          var i = pending.indexOf(entry); if (i >= 0) pending.splice(i, 1);
          pid = handleHello(conn, msg);
          return;
        }
        handleMsg(pid, conn, msg);
      });
      function gone() {
        clearTimeout(entry.t);
        var i = pending.indexOf(entry); if (i >= 0) pending.splice(i, 1);
        if (pid !== null) markOffline(pid, conn);
      }
      conn.on('close', gone);
      conn.on('error', gone);
    }

    function handleHello(conn, msg) {
      var pid = msg.pid;
      if (typeof pid !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(pid)) { rawClose(conn); return null; }
      if (banned[pid]) { rawSend(conn, { t: 'kicked' }); setTimeout(function () { rawClose(conn); }, 200); return null; }
      var p = host.players.get(pid);
      var isNew = !p;
      if (isNew || !p.online) {   // вернувшийся тоже ждёт, если его место уже заняли
        var online = 0;
        host.players.forEach(function (q) { if (q.online) online++; });
        if (online >= seats()) {
          rawSend(conn, { t: 'full' });
          setTimeout(function () { rawClose(conn); }, 300);
          return null;
        }
      }
      if (isNew) {
        p = { pid: pid, name: cleanName(msg.name), look: cleanLook(msg.look), online: false, joinedAt: now(), ping: 0 };
        host.players.set(pid, p);
        meta.set(pid, { conn: null, lastSeen: now(), offlineAt: 0 });
      } else {
        // вернулся: профиль можно обновить
        p.name = cleanName(msg.name);
        p.look = cleanLook(msg.look);
      }
      var m = meta.get(pid);
      if (!m) { m = { conn: null, lastSeen: now(), offlineAt: 0 }; meta.set(pid, m); }
      var old = m.conn;
      var otherTab = !!(m.sid && msg.sid && msg.sid !== m.sid);
      m.sid = typeof msg.sid === 'string' ? msg.sid : '';
      m.conn = conn;
      m.lastSeen = now();
      m.offlineAt = 0;
      if (old && old !== conn) {
        // старой вкладке говорим, что её заменили: иначе она переподключится и отберёт пульт обратно
        if (otherTab && rawSend(old, { t: 'replaced' })) setTimeout(function () { rawClose(old); }, 300);
        else rawClose(old);
      }
      var wasOnline = p.online;
      p.online = true;
      rawSend(conn, { t: 'welcome', pid: pid, name: p.name });
      // onJoin и для нового, и для вернувшегося; если старое соединение ещё считалось живым — тоже сообщаем
      safe(onJoin, p, isNew);
      return pid;
    }

    function handleMsg(pid, conn, msg) {
      var m = meta.get(pid), p = host.players.get(pid);
      if (!m || !p || m.conn !== conn) return;
      m.lastSeen = now();
      if (msg.t === 'pong') {
        if (typeof msg.n === 'number' && m.pings && m.pings[msg.n]) {
          p.ping = Math.max(0, now() - m.pings[msg.n]);
          delete m.pings[msg.n];
        }
        return;
      }
      if (msg.t === 'ping') { rawSend(conn, { t: 'pong', n: msg.n }); return; }
      if (msg.t === 'hello' || msg.t === 'welcome' || msg.t === 'full') return;
      if (!p.online) return;
      safe(onMessage, p, msg);
    }

    function markOffline(pid, conn) {
      var m = meta.get(pid), p = host.players.get(pid);
      if (!m || !p) return;
      if (conn && m.conn !== conn) return; // это было уже заменённое соединение
      m.conn = null;
      if (p.online) {
        p.online = false;
        m.offlineAt = now();
        safe(onLeave, p);
      }
    }

    function tick() {
      var t = now();
      pingN++;
      host.players.forEach(function (p, pid) {
        var m = meta.get(pid);
        if (!m) return;
        if (p.online) {
          if (t - m.lastSeen > PONG_TIMEOUT) {
            var c = m.conn;
            markOffline(pid, null);
            rawClose(c);
            return;
          }
          if (!m.pings) m.pings = {};
          m.pings[pingN] = t;
          // не копим старые метки
          for (var k in m.pings) if (t - m.pings[k] > 10000) delete m.pings[k];
          rawSend(m.conn, { t: 'ping', n: pingN });
        } else if (m.offlineAt && t - m.offlineAt > FORGET_AFTER) {
          host.players.delete(pid);
          meta.delete(pid);
        }
      });
    }

    host.send = function (p, msg) {
      var pid = p && typeof p === 'object' ? p.pid : p;
      var m = meta.get(pid);
      return !!(m && m.conn && rawSend(m.conn, msg));
    };
    host.broadcast = function (msg) {
      meta.forEach(function (m, pid) {
        var p = host.players.get(pid);
        if (p && p.online && m.conn) rawSend(m.conn, msg);
      });
    };
    host.vip = function () {
      var best = null;
      host.players.forEach(function (p) {
        if (p.online && (!best || p.joinedAt < best.joinedAt)) best = p;
      });
      return best;
    };
    host.kick = function (p) {
      var pid = p && typeof p === 'object' ? p.pid : p;
      var m = meta.get(pid), pl = host.players.get(pid);
      if (!pl) return;
      banned[pid] = true;
      var c = m && m.conn;
      if (c) {
        rawSend(c, { t: 'kicked' });
        markOffline(pid, null);
        setTimeout(function () { rawClose(c); }, 200);
      }
      host.players.delete(pid);
      meta.delete(pid);
    };
    host.close = function () {
      closed = true;
      clearInterval(timer); clearTimeout(retryTimer);
      meta.forEach(function (m) { rawClose(m.conn); });
      pending.forEach(function (e) { clearTimeout(e.t); rawClose(e.conn); });
      try { if (peer) peer.destroy(); } catch (e) {}
    };

    timer = setInterval(tick, PING_EVERY);
    startPeer(opts.code || null);
    return host;
  }

  /* =====================================================================
     КЛИЕНТ
     ===================================================================== */
  function createClient(opts) {
    opts = opts || {};
    var code = String(opts.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
    var profile = opts.profile || loadProfile();
    var onWelcome = fn(opts.onWelcome), onMessage = fn(opts.onMessage);
    var onStatus = fn(opts.onStatus), onClose = fn(opts.onClose);

    var cl = {};
    var peer = null, conn = null;
    var joined = false;       // хотя бы раз получили welcome
    var live = false;         // сейчас в комнате
    var finished = false;     // onClose уже вызван / закрыто нами
    var attempts = 0;
    var connTimer = null, retryTimer = null, watch = null, wakeTimer = null;
    var startedAt = 0;        // когда началась текущая попытка
    var lastRx = 0;
    var gen = 0;              // номер попытки, чтобы игнорировать события старых

    function status(text, kind) { safe(onStatus, text, kind); }
    function finish(reason) {
      if (finished) return;
      finished = true;
      live = false;
      clearTimeout(connTimer); clearTimeout(retryTimer); clearTimeout(wakeTimer); clearInterval(watch);
      teardown();
      safe(onClose, reason);
    }
    function teardown() {
      var c = conn, p = peer;
      conn = null; peer = null;
      rawClose(c);
      try { if (p) p.destroy(); } catch (e) {}
    }

    function connect() {
      if (finished) return;
      var my = ++gen;
      startedAt = now();
      clearTimeout(connTimer);
      teardown();
      status(joined ? 'Переподключаюсь…' : 'Подключаюсь к комнате ' + code + '…', 'connecting');
      var p;
      try { p = new Peer({ debug: 0, serialization: 'json' }); }
      catch (e) { status('Не удалось запустить сеть', 'error'); fail(); return; }
      peer = p;

      connTimer = setTimeout(function () {
        if (my !== gen || finished || live) return;
        if (!joined) {
          status('Не получается подключиться. Проверь код и интернет', 'error');
        }
        fail();
      }, CONNECT_TIMEOUT);

      p.on('open', function () {
        if (my !== gen || finished) return;
        var c;
        try { c = p.connect(PREFIX + code, { serialization: 'json', reliable: true }); }
        catch (e) { fail(); return; }
        conn = c;
        c.on('open', function () {
          if (my !== gen || finished) return;
          rawSend(c, { t: 'hello', sid: SID, pid: profile.pid, name: profile.name, look: profile.look });
        });
        c.on('data', function (data) { if (my === gen) onData(data); });
        c.on('close', function () { if (my === gen) lostConn(); });
        c.on('error', function () { if (my === gen) lostConn(); });
      });
      p.on('disconnected', function () {
        // связь с сервером сигнализации не нужна для уже открытого канала, но вернём её
        if (my !== gen || finished || p.destroyed) return;
        try { p.reconnect(); } catch (e) {}
      });
      p.on('error', function (err) {
        if (my !== gen || finished) return;
        var type = err && err.type;
        if (type === 'peer-unavailable') {
          if (!joined) { finish('not-found'); return; }
          status('Комната не найдена', 'lost');
          fail();
          return;
        }
        if (type === 'browser-incompatible') { status('Этот браузер не поддерживает WebRTC', 'error'); finish('lost'); return; }
        if (!live) {
          status('Ошибка сети' + (type ? ' (' + type + ')' : ''), 'error');
          if (joined) fail();
          // при первом подключении ждём таймаут/повтор
        }
      });
    }

    function onData(data) {
      var msg = parseMsg(data);
      if (!msg) return;
      lastRx = now();
      switch (msg.t) {
        case 'ping': rawSend(conn, { t: 'pong', n: msg.n }); return;
        case 'pong': return;
        case 'hello': return;
        case 'full': finish('full'); return;
        case 'kicked': finish('kicked'); return;
        case 'replaced': finish('replaced'); return;
        case 'welcome':
          clearTimeout(connTimer);
          var reconnected = joined;
          joined = true; live = true; attempts = 0;
          if (typeof msg.pid === 'string') profile.pid = msg.pid;
          if (typeof msg.name === 'string') profile.name = msg.name;
          status(reconnected ? 'Снова в комнате' : 'Вы в комнате', 'ok');
          safe(onWelcome, msg);
          return;
        default:
          if (!live) return;
          safe(onMessage, msg);
      }
    }

    function lostConn() {
      if (finished) return;
      if (!joined) {
        // не успели войти: соединение закрылось, а ответа full/kicked не было
        if (live) return;
        status('Соединение не удалось', 'error');
        return;
      }
      live = false;
      fail();
    }

    // неудачная попытка (после успешного входа): повторить или сдаться
    function fail() {
      if (finished) return;
      live = false;
      clearTimeout(connTimer);
      if (!joined) return;
      if (attempts >= RECONNECT_TRIES) { finish('lost'); return; }
      attempts++;
      gen++;
      teardown();
      status('Переподключаюсь…', 'connecting');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, RECONNECT_PAUSE);
    }

    cl.send = function (msg) { return live && rawSend(conn, msg); };
    // телефон разблокировали / вернулись на вкладку: мёртвую связь поднимаем сразу, не дожидаясь таймеров
    function redo() {
      attempts = 0; live = false;
      clearTimeout(retryTimer);
      status('Переподключаюсь…', 'connecting');
      connect();
    }
    cl.wake = function () {
      if (finished || !joined) return;
      if (live && conn && conn.open) {
        var seen = lastRx;
        rawSend(conn, { t: 'ping', n: 0 }); // хост отвечает pong сразу
        clearTimeout(wakeTimer);
        wakeTimer = setTimeout(function () { if (!finished && live && lastRx === seen) redo(); }, 1500);
      } else if (now() - startedAt > 3000) redo();
    };
    cl.close = function () {
      if (finished) return;
      finished = true; live = false;
      clearTimeout(connTimer); clearTimeout(retryTimer); clearTimeout(wakeTimer); clearInterval(watch);
      teardown();
    };

    // хост молчит слишком долго — обрыв
    watch = setInterval(function () {
      if (live && !finished && now() - lastRx > HOST_SILENCE) {
        status('Нет связи с экраном', 'lost');
        fail();
      }
    }, 1000);

    if (code.length < 1) { setTimeout(function () { finish('not-found'); }, 0); return cl; }
    lastRx = now();
    connect();
    return cl;
  }

  window.NET = {
    PREFIX: PREFIX,
    makeCode: makeCode,
    joinUrl: joinUrl,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    createHost: createHost,
    createClient: createClient
  };
})();
